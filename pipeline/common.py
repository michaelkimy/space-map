"""Shared helpers for the data pipeline.

- Paths: where caches and outputs live.
- Logging: one consistent format for every script.
- load_env(): reads pipeline/.env (Space-Track login) without extra packages.
- fetch_cached(): polite downloads that respect the sources' rules
  (CLAUDE.md "Data source rules"):
    * reuse a cached copy younger than 1h 50m instead of downloading again
    * never retry HTTP 403/429 in a loop; remember a "not before" time instead
    * if a download fails, fall back to the last good cached copy
- write_output_if_valid(): never publish empty or suspiciously small data;
  keep the last good file instead.
"""

from __future__ import annotations

import json
import logging
import os
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import requests

# ---- Paths ----
PIPELINE_DIR = Path(__file__).resolve().parent
REPO_DIR = PIPELINE_DIR.parent
OUT_DIR = PIPELINE_DIR / "out"  # git-ignored
CACHE_DIR = OUT_DIR / "cache"  # raw downloads + their metadata
WEB_DATA_DIR = REPO_DIR / "web" / "public" / "data"  # JSON the site loads (git-ignored)

# ---- Download policy ----
# Sources update every 2 hours and the scheduled run is every 2 hours, but
# GitHub starts runs a few minutes late by varying amounts. A strict 2-hour
# window would then often skip a refresh (data every 4 h), so reuse the
# cache only below 1h 50m. Still one download per source update.
DEFAULT_MAX_AGE = timedelta(hours=1, minutes=50)
DEFAULT_BACKOFF = timedelta(hours=1)  # wait after a 429 with no Retry-After header
REQUEST_TIMEOUT_S = 60
# Generic client name: no personal or project details sent to sources.
USER_AGENT = "space-map-pipeline/0.1"


class SourceError(RuntimeError):
    """A source couldn't be downloaded and there's no cached copy to fall back on."""


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_logger(name: str) -> logging.Logger:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
        datefmt="%H:%M:%S",
    )
    return logging.getLogger(name)


def load_env(path: Path = PIPELINE_DIR / ".env") -> None:
    """Load KEY=value lines from a .env file into os.environ.

    Variables that are already set (e.g. GitHub Actions secrets) win, so the
    same code works locally and in CI.
    """
    if not path.exists():
        return
    for raw in path.read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


# ---- Small file helpers ----


def atomic_write_bytes(path: Path, data: bytes) -> None:
    """Write a file so readers never see a half-written version.

    Writes to a temp file in the same folder, then renames it into place
    (a rename is all-or-nothing on the same disk).
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        # mkstemp creates owner-only files (0600); make outputs normally readable.
        os.chmod(tmp_name, 0o644)
        os.replace(tmp_name, path)
    except BaseException:
        Path(tmp_name).unlink(missing_ok=True)
        raise


def _parse_time(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _read_meta(meta_path: Path) -> dict[str, Any]:
    try:
        return json.loads(meta_path.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def _retry_after(response: requests.Response) -> timedelta | None:
    """Seconds from a Retry-After header, if present and numeric."""
    value = response.headers.get("Retry-After", "")
    return timedelta(seconds=int(value)) if value.isdigit() else None


# ---- Cached download ----


def fetch_cached(
    url: str,
    name: str,
    *,
    max_age: timedelta = DEFAULT_MAX_AGE,
    session: requests.Session | None = None,
    cache_dir: Path = CACHE_DIR,
    now: datetime | None = None,
    log: logging.Logger | None = None,
) -> Path:
    """Return a local path to the data at `url`, downloading only if needed.

    `name` is the cache file name (e.g. "celestrak_active.csv"). Next to it,
    `<name>.meta.json` records the URL, when it was fetched, and any
    "not before" time after a 403/429.

    Raises SourceError only if the download fails AND there's no cached copy.
    """
    log = log or get_logger("fetch")
    now = now or utc_now()
    session = session or requests.Session()

    data_path = cache_dir / name
    meta_path = cache_dir / f"{name}.meta.json"
    meta = _read_meta(meta_path)
    fetched_at = _parse_time(meta.get("fetched_at"))
    not_before = _parse_time(meta.get("not_before"))
    have_cache = data_path.exists() and meta.get("url") == url

    def fall_back(reason: str) -> Path:
        if have_cache:
            log.warning("%s: %s; using last good copy from %s", name, reason, fetched_at)
            return data_path
        raise SourceError(f"{name}: {reason}, and no cached copy to fall back on")

    # 1. Fresh enough? Don't touch the network.
    if have_cache and fetched_at and now - fetched_at < max_age:
        log.info("%s: using cache (%s old)", name, _fmt_age(now - fetched_at))
        return data_path

    # 2. Told to wait (after a 403/429)? Respect it.
    if not_before and now < not_before:
        return fall_back(f"backing off until {not_before:%Y-%m-%d %H:%M} UTC")

    # 3. Download.
    log.info("%s: downloading %s", name, url)
    try:
        response = session.get(url, timeout=REQUEST_TIMEOUT_S, headers={"User-Agent": USER_AGENT})
    except requests.RequestException as error:
        return fall_back(f"network error ({error.__class__.__name__})")

    if response.status_code == 200 and response.content:
        atomic_write_bytes(data_path, response.content)
        meta = {"url": url, "fetched_at": now.isoformat(), "bytes": len(response.content)}
        atomic_write_bytes(meta_path, json.dumps(meta, indent=2).encode())
        log.info("%s: downloaded %s", name, _fmt_bytes(len(response.content)))
        return data_path

    if response.status_code in (403, 429):
        # 403 from CelesTrak = "already downloaded this update": wait for the next one.
        # 429 = rate limited: wait as long as the server asks (or an hour).
        default_wait = max_age if response.status_code == 403 else DEFAULT_BACKOFF
        wait = _retry_after(response) or default_wait
        meta.update(
            {
                "url": meta.get("url", url),
                "not_before": (now + wait).isoformat(),
                "last_status": response.status_code,
            }
        )
        atomic_write_bytes(meta_path, json.dumps(meta, indent=2).encode())
        return fall_back(f"HTTP {response.status_code}, not retrying for {_fmt_age(wait)}")

    if response.status_code == 200:
        return fall_back("empty response")
    return fall_back(f"HTTP {response.status_code}")


def _fmt_age(delta: timedelta) -> str:
    minutes = int(delta.total_seconds() // 60)
    return f"{minutes // 60}h {minutes % 60:02d}m" if minutes >= 60 else f"{minutes}m"


def _fmt_bytes(n: int) -> str:
    return f"{n / 1_000_000:.1f} MB" if n >= 1_000_000 else f"{n / 1000:.0f} kB"


# ---- Safe output ----


def write_output_if_valid(
    path: Path,
    payload: Any,
    *,
    count: int,
    min_count: int,
    label: str,
    log: logging.Logger | None = None,
) -> bool:
    """Write `payload` as compact JSON, unless it looks broken.

    If `count` (records in payload) is below `min_count`, keep whatever good
    file is already there and return False. This is the "don't publish empty
    data" rule: a bad source run must never blank out the site.
    """
    log = log or get_logger("output")
    if count < min_count:
        log.warning(
            "%s: only %d records (expected at least %d); keeping the last good %s",
            label,
            count,
            min_count,
            path.name,
        )
        return False
    data = json.dumps(payload, separators=(",", ":")).encode()
    atomic_write_bytes(path, data)
    log.info("%s: wrote %d records to %s (%s)", label, count, path.name, _fmt_bytes(len(data)))
    return True
