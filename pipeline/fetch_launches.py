"""Fetch launches from Launch Library 2 (The Space Devs) and write
web/public/data/launches.json (history) and upcoming.json.

Launch Library 2 allows 15 requests per hour per IP without a key
(CLAUDE.md "Data source rules"). So:
- Before every request, ask /api-throttle/ (free: doesn't count) how many
  calls are left, and keep RESERVE_CALLS spare. Never retry in a loop; on
  HTTP 429, record a back-off time and stop.
- The full history (~7,000+ launches, 100 per page) is downloaded once,
  a few pages per run, resuming where the last run stopped
  (pipeline/out/cache/ll2_state.json). After that, only recent results
  (daily) and upcoming launches (hourly) are fetched.
- Flight details (booster landings and the event timeline, for launch
  replays) only come in mode=detailed. A second resumable pass fetches
  them for launches since DETAILS_SINCE (landings began in late 2015;
  timelines exist mostly for recent flights). Recent results and upcoming
  launches are fetched in detailed mode, so new launches arrive with them.

    .venv/bin/python fetch_launches.py              # one scheduled run
    .venv/bin/python fetch_launches.py --backfill   # keep going (waits for quota) until history and details are complete
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from datetime import timedelta

import requests

import common

log = common.get_logger("launches")

API = "https://ll.thespacedevs.com/2.3.0"
THROTTLE_URL = f"{API}/api-throttle/"
PAGE_SIZE = 100  # LL2 maximum

STATE = common.CACHE_DIR / "ll2_state.json"  # history progress, fetch times, back-off
HISTORY_CACHE = common.CACHE_DIR / "ll2_history.json"  # raw launches by id
UPCOMING_CACHE = common.CACHE_DIR / "ll2_upcoming.json"
LAUNCHES_OUT = common.WEB_DATA_DIR / "launches.json"
UPCOMING_OUT = common.WEB_DATA_DIR / "upcoming.json"

RESERVE_CALLS = 1  # always leave this many calls unused
HISTORY_PAGES_PER_RUN = 8  # backfill pace for scheduled runs (history and details pages together)
DETAILS_SINCE = "2015-01-01T00:00:00Z"  # flight details are fetched for launches from here on
UPCOMING_EVERY = timedelta(hours=1)
RECENT_EVERY = timedelta(hours=24)
RECENT_WINDOW = timedelta(days=14)  # re-fetch results this far back (outcomes get updated)
DEFAULT_BACKOFF = timedelta(hours=1)


class OutOfQuota(Exception):
    """No calls left this hour (or backing off after a 429)."""


# ---- State ----


def load_json(path, default):
    try:
        return json.loads(path.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path, data):
    common.atomic_write_bytes(path, json.dumps(data).encode())


# ---- Rate-limited requests ----


class LL2Client:
    def __init__(self, state):
        self.state = state
        self.session = requests.Session()
        self.session.headers["User-Agent"] = common.USER_AGENT
        self.calls = 0

    def remaining(self) -> tuple[int, int]:
        """(calls left this hour, seconds until more are available).
        /api-throttle/ doesn't count against the limit. Its "ident" field
        (our IP address) is deliberately never logged."""
        response = self.session.get(THROTTLE_URL, timeout=common.REQUEST_TIMEOUT_S)
        response.raise_for_status()
        data = response.json()
        return data["your_request_limit"] - data["current_use"], int(data.get("next_use_secs") or 0)

    def get(self, url: str, params: dict) -> dict:
        now = common.utc_now()
        not_before = self.state.get("not_before")
        if not_before and now.isoformat() < not_before:
            raise OutOfQuota(f"backing off until {not_before}")
        left, _ = self.remaining()
        if left <= RESERVE_CALLS:
            raise OutOfQuota(f"{left} call(s) left this hour")

        response = self.session.get(url, params=params, timeout=common.REQUEST_TIMEOUT_S)
        self.calls += 1
        if response.status_code == 429:
            retry = response.headers.get("Retry-After", "")
            wait = timedelta(seconds=int(retry)) if retry.isdigit() else DEFAULT_BACKOFF
            self.state["not_before"] = (now + wait).isoformat()
            raise OutOfQuota(f"HTTP 429, backing off for {wait}")
        response.raise_for_status()
        return response.json()


def pick(obj, *path):
    for key in path:
        obj = obj.get(key) if isinstance(obj, dict) else None
    return obj


# ---- Slim records ----
# LL2 sends a lot per launch (images, statistics, descriptions). The cached
# history keeps only what launch_row() and pads_of() read: ~0.4 kB per
# launch instead of ~7 kB (the cache is saved every scheduled run).


# ISO 8601 durations as Launch Library writes them: "P0D", "PT8M20S",
# "PT1H1M59S", "-PT38M" (before liftoff).
DURATION = re.compile(r"^(-)?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$")


def duration_seconds(text):
    """Seconds for an ISO 8601 duration, or None if it can't be read."""
    match = DURATION.match(text or "")
    if not match or text in ("P", "-P", "PT", "-PT"):
        return None
    sign, days, hours, minutes, seconds = match.groups()
    total = int(days or 0) * 86400 + int(hours or 0) * 3600 + int(minutes or 0) * 60 + float(seconds or 0)
    return -total if sign else total


def slim_flight(launch):
    """Booster landings and in-flight timeline events from a detailed record.

    Returns None when the record has no details (mode=normal), so callers
    can tell "not fetched yet" from "fetched, nothing there" ({..: []}).
    Already-slim records (from the cache) keep theirs."""
    if "flight" in launch:
        return launch["flight"]
    stages = pick(launch, "rocket", "launcher_stage")
    timeline = launch.get("timeline")
    if stages is None and timeline is None:
        return None
    landings = []
    for stage in stages or []:
        landing = stage.get("landing")
        if not landing:
            continue
        location = landing.get("landing_location") or {}
        landings.append({
            "stage": stage.get("type"),  # "Core", "Strap-on Booster", ...
            "attempt": landing.get("attempt"),
            "success": landing.get("success"),
            "type": pick(landing, "type", "abbrev"),  # "ASDS" (droneship), "RTLS", "Ocean", "EXP" (expended), ...
            "downrange_km": landing.get("downrange_distance"),
            "location": location.get("abbrev") or location.get("name"),
        })
    events = []
    for event in timeline or []:
        seconds = duration_seconds(event.get("relative_time"))
        name = pick(event, "type", "abbrev")
        if seconds is not None and seconds >= 0 and name:  # in flight only (not the countdown)
            events.append([round(seconds), name])
    events.sort(key=lambda e: e[0])
    return {"landings": landings, "timeline": events}


def remember(history, launch):
    """Store a launch in the history, without losing flight details an
    earlier detailed fetch found (a later normal-mode copy has none)."""
    record = slim(launch)
    old = history.get(record["id"])
    if record.get("flight") is None and old and old.get("flight") is not None:
        record["flight"] = old["flight"]
    history[record["id"]] = record


def slim(launch):
    pad = launch.get("pad") or {}
    mission = launch.get("mission") or {}
    record = {
        "id": launch["id"],
        "name": launch.get("name"),
        "net": launch.get("net"),
        "status": {k: pick(launch, "status", k) for k in ("abbrev", "name")},
        "launch_service_provider": {"name": pick(launch, "launch_service_provider", "name")},
        "rocket": {"configuration": {"full_name": pick(launch, "rocket", "configuration", "full_name")}},
        "mission": {
            "name": mission.get("name"),
            "type": mission.get("type"),
            "orbit": {k: pick(mission, "orbit", k) for k in ("abbrev", "name")},
        },
        "pad": {
            "id": pad.get("id"),
            "name": pad.get("name"),
            "latitude": pad.get("latitude"),
            "longitude": pad.get("longitude"),
            "location": {"name": pick(pad, "location", "name")},
            "country": {"alpha_2_code": pick(pad, "country", "alpha_2_code")},
        },
        "launch_designator": launch.get("launch_designator"),
    }
    flight = slim_flight(launch)
    if flight is not None:
        record["flight"] = flight
    return record


# ---- Fetch steps ----


def backfill_history(client, state, history, max_pages):
    """Download history pages oldest-first, resuming at state['history_offset']."""
    pages = 0
    while not state.get("history_complete") and pages < max_pages:
        offset = state.get("history_offset", 0)
        data = client.get(
            f"{API}/launches/previous/",
            {"mode": "normal", "limit": PAGE_SIZE, "ordering": "net", "offset": offset},
        )
        for launch in data["results"]:
            remember(history, launch)
        state["history_offset"] = offset + len(data["results"])
        state["history_total"] = data["count"]
        pages += 1
        log.info("history: page at offset %d -> %d/%d launches", offset, state["history_offset"], data["count"])
        if not data.get("next"):
            state["history_complete"] = True
            log.info("history: complete (%d launches)", len(history))


def backfill_details(client, state, history, max_pages):
    """Fetch flight details (mode=detailed) for launches since DETAILS_SINCE,
    oldest first, resuming at state['details_offset']. Returns pages used."""
    pages = 0
    while not state.get("details_complete") and pages < max_pages:
        offset = state.get("details_offset", 0)
        data = client.get(
            f"{API}/launches/previous/",
            {"mode": "detailed", "limit": PAGE_SIZE, "ordering": "net", "net__gte": DETAILS_SINCE, "offset": offset},
        )
        for launch in data["results"]:
            remember(history, launch)
        state["details_offset"] = offset + len(data["results"])
        state["details_total"] = data["count"]
        pages += 1
        log.info("details: page at offset %d -> %d/%d launches", offset, state["details_offset"], data["count"])
        if not data.get("next"):
            state["details_complete"] = True
            with_flight = sum(1 for launch in history.values() if launch.get("flight") and launch["flight"]["timeline"])
            log.info("details: complete (%d launches have a timeline)", with_flight)
    return pages


def due(state, key, every):
    last = state.get(key)
    return last is None or common.utc_now() - common._parse_time(last) >= every


def fetch_recent(client, state, history):
    """Recent results (outcomes are updated after launch), once a day."""
    if not due(state, "recent_fetched_at", RECENT_EVERY):
        return
    since = (common.utc_now() - RECENT_WINDOW).strftime("%Y-%m-%dT%H:%M:%SZ")
    # Detailed, so new launches arrive with their landings and timeline.
    data = client.get(f"{API}/launches/previous/", {"mode": "detailed", "limit": PAGE_SIZE, "net__gte": since, "ordering": "-net"})
    for launch in data["results"]:
        remember(history, launch)
    state["recent_fetched_at"] = common.utc_now().isoformat()
    log.info("recent: %d launches since %s", len(data["results"]), since)


def fetch_upcoming(client, state):
    """Next launches, hourly. mode=detailed adds webcast links (Phase 7)."""
    if not due(state, "upcoming_fetched_at", UPCOMING_EVERY):
        return None
    data = client.get(f"{API}/launches/upcoming/", {"mode": "detailed", "limit": 50, "hide_recent_previous": "true"})
    state["upcoming_fetched_at"] = common.utc_now().isoformat()
    log.info("upcoming: %d launches", len(data["results"]))
    # Slim like the history, plus the fields only upcoming launches need.
    return [
        dict(
            slim(launch),
            window_start=launch.get("window_start"),
            window_end=launch.get("window_end"),
            net_precision={"name": pick(launch, "net_precision", "name")},
            probability=launch.get("probability"),
            vid_urls=[{"url": v.get("url")} for v in launch.get("vid_urls") or [] if v.get("url")],
        )
        for launch in data["results"]
    ]


# ---- Output ----

LAUNCH_FIELDS = [
    "id", "name", "net", "status", "status_name", "provider", "rocket", "mission",
    "mission_type", "orbit", "orbit_name", "pad_id", "designator", "flight",
]


def launch_row(launch):
    return [
        launch["id"],
        launch.get("name"),
        launch.get("net"),
        pick(launch, "status", "abbrev"),
        pick(launch, "status", "name"),
        pick(launch, "launch_service_provider", "name"),
        pick(launch, "rocket", "configuration", "full_name"),
        pick(launch, "mission", "name"),
        pick(launch, "mission", "type"),
        pick(launch, "mission", "orbit", "abbrev"),
        pick(launch, "mission", "orbit", "name"),
        pick(launch, "pad", "id"),
        launch.get("launch_designator"),  # COSPAR launch ID, e.g. "2024-047"
        flight_row(launch.get("flight")),
    ]


def flight_row(flight):
    """Compact flight details for the site, or None if not fetched:
    [landings, timeline], landings = [[stage, attempt, success, type,
    downrange_km, location], ...], timeline = [[seconds, event], ...]."""
    if flight is None:
        return None
    landings = [[l["stage"], l["attempt"], l["success"], l["type"], l["downrange_km"], l["location"]]
                for l in flight["landings"]]
    return [landings, flight["timeline"]]


def pads_of(launches):
    """Pad id -> [name, location, latitude, longitude, country code]."""
    pads = {}
    for launch in launches:
        pad = launch.get("pad") or {}
        if pad.get("id") is None or pad.get("latitude") is None:
            continue
        pads[str(pad["id"])] = [
            pad.get("name"),
            pick(pad, "location", "name"),
            round(float(pad["latitude"]), 5),
            round(float(pad["longitude"]), 5),
            pick(pad, "country", "alpha_2_code"),
        ]
    return pads


def write_outputs(history, upcoming):
    launches = sorted(history.values(), key=lambda launch: launch.get("net") or "")
    generated = common.utc_now().isoformat(timespec="seconds")
    common.write_output_if_valid(
        LAUNCHES_OUT,
        {"generated": generated, "source": "Launch Library 2 (thespacedevs.com)", "fields": LAUNCH_FIELDS,
         "pads": pads_of(launches), "records": [launch_row(launch) for launch in launches]},
        count=len(launches), min_count=1, label="launches",
    )
    if upcoming is not None:
        rows = []
        for launch in upcoming:
            row = launch_row(launch)
            rows.append(row + [
                launch.get("window_start"),
                launch.get("window_end"),
                pick(launch, "net_precision", "name"),
                launch.get("probability"),
                [v.get("url") for v in launch.get("vid_urls") or [] if v.get("url")],
            ])
        common.write_output_if_valid(
            UPCOMING_OUT,
            {"generated": generated, "source": "Launch Library 2 (thespacedevs.com)",
             "fields": LAUNCH_FIELDS + ["window_start", "window_end", "net_precision", "probability", "webcasts"],
             "pads": pads_of(upcoming), "records": rows},
            count=len(rows), min_count=1, label="upcoming",
        )


QUOTA_POLL = timedelta(minutes=5)  # --backfill: how often to re-check the quota while waiting


def run_once(state, history):
    """One pass: upcoming, recent, then as much history as the quota allows.
    Returns the upcoming launches if fetched this pass (else None)."""
    client = LL2Client(state)
    upcoming = None
    try:
        # Upcoming first (most time-sensitive), then recent results, then history.
        upcoming = fetch_upcoming(client, state)
        if upcoming is not None:
            save_json(UPCOMING_CACHE, upcoming)
        fetch_recent(client, state, history)
        backfill_history(client, state, history, max_pages=HISTORY_PAGES_PER_RUN)
        used = client.calls  # pages left for details: the same per-run budget
        backfill_details(client, state, history, max_pages=max(0, HISTORY_PAGES_PER_RUN + 2 - used))
    except OutOfQuota as reason:
        log.info("stopping for now: %s", reason)
    except requests.RequestException as error:
        log.warning("Launch Library 2 request failed (%s); keeping last good data", error.__class__.__name__)
    finally:
        save_json(HISTORY_CACHE, history)
        save_json(STATE, state)
    log.info("used %d Launch Library calls; history %d/%s launches%s; details %s/%s%s", client.calls, len(history),
             state.get("history_total", "?"), " (complete)" if state.get("history_complete") else "",
             state.get("details_offset", 0), state.get("details_total", "?"),
             " (complete)" if state.get("details_complete") else "")
    return upcoming


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backfill", action="store_true", help="keep downloading history (waiting for quota) until complete")
    args = parser.parse_args(argv)

    state = load_json(STATE, {})
    history = {key: slim(launch) for key, launch in load_json(HISTORY_CACHE, {}).items()}  # slim older caches too
    upcoming = run_once(state, history)

    # Local backfill: wait for quota and keep going, re-checking every few
    # minutes (the quota frees up as calls from an hour ago age out).
    while args.backfill and not (state.get("history_complete") and state.get("details_complete")):
        if history or upcoming:
            write_outputs(history, upcoming if upcoming is not None else load_json(UPCOMING_CACHE, None))
        log.info("backfill: waiting %d min for more quota", QUOTA_POLL.seconds // 60)
        time.sleep(QUOTA_POLL.total_seconds())
        upcoming = run_once(state, history) or upcoming

    if upcoming is None and UPCOMING_CACHE.exists():
        upcoming = load_json(UPCOMING_CACHE, None)
    if history or upcoming:
        write_outputs(history, upcoming)
    return 0 if (LAUNCHES_OUT.exists() or UPCOMING_OUT.exists()) else 1


if __name__ == "__main__":
    sys.exit(main())
