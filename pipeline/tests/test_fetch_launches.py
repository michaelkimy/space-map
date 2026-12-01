"""Tests for the Launch Library 2 fetcher: quota guard, 429 back-off,
resumable history, and output rows. No network."""

import pytest

import fetch_launches as fl

SAMPLE = {
    "id": "abc",
    "name": "Falcon 9 Block 5 | Starlink Group 11-1",
    "net": "2026-11-20T12:00:00Z",
    "status": {"abbrev": "Success", "name": "Launch Successful"},
    "launch_service_provider": {"name": "SpaceX"},
    "rocket": {"configuration": {"full_name": "Falcon 9 Block 5"}},
    "mission": {"name": "Starlink Group 11-1", "type": "Communications", "orbit": {"abbrev": "LEO", "name": "Low Earth Orbit"}},
    "pad": {"id": 16, "name": "Space Launch Complex 4E", "latitude": "34.632", "longitude": "-120.611",
            "location": {"name": "Vandenberg SFB, CA, USA"}, "country": {"alpha_2_code": "US"}},
    "launch_designator": "2026-250",
}


class FakeResponse:
    def __init__(self, status_code=200, payload=None, headers=None):
        self.status_code = status_code
        self._payload = payload or {}
        self.headers = headers or {}

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400 and self.status_code != 429:
            raise fl.requests.HTTPError(str(self.status_code))


class FakeSession:
    """Answers /api-throttle/ with `left` calls; other URLs from `pages`."""

    def __init__(self, left=10, pages=None, status=200):
        self.left, self.pages, self.status = left, list(pages or []), status
        self.headers = {}
        self.data_calls = 0

    def get(self, url, params=None, timeout=None):
        if url == fl.THROTTLE_URL:
            return FakeResponse(payload={"your_request_limit": 15, "current_use": 15 - self.left, "next_use_secs": 0})
        self.data_calls += 1
        self.left -= 1
        if self.status == 429:
            return FakeResponse(429, headers={"Retry-After": "600"})
        return FakeResponse(payload=self.pages.pop(0))


def client_with(session, state=None):
    client = fl.LL2Client(state if state is not None else {})
    client.session = session
    return client


def test_refuses_to_call_when_only_the_reserve_is_left():
    session = FakeSession(left=fl.RESERVE_CALLS)
    with pytest.raises(fl.OutOfQuota):
        client_with(session).get("https://example/launches/", {})
    assert session.data_calls == 0


def test_429_records_backoff_and_stops_future_calls():
    state = {}
    session = FakeSession(left=10, status=429)
    client = client_with(session, state)
    with pytest.raises(fl.OutOfQuota):
        client.get("https://example/launches/", {})
    assert "not_before" in state
    with pytest.raises(fl.OutOfQuota):  # still backing off: no second request
        client.get("https://example/launches/", {})
    assert session.data_calls == 1


def test_history_resumes_at_saved_offset_and_completes():
    pages = [
        {"count": 3, "next": "more", "results": [dict(SAMPLE, id="c")]},
        {"count": 3, "next": None, "results": [dict(SAMPLE, id="d")]},
    ]
    state = {"history_offset": 1}
    history = {"a": SAMPLE}
    session = FakeSession(left=10, pages=pages)
    fl.backfill_history(client_with(session, state), state, history, max_pages=5)
    assert state["history_offset"] == 3
    assert state["history_complete"] is True
    assert set(history) == {"a", "c", "d"}


def test_backfill_stops_after_max_pages():
    pages = [{"count": 999, "next": "more", "results": [dict(SAMPLE, id=str(k))]} for k in range(5)]
    state = {}
    session = FakeSession(left=14, pages=pages)
    fl.backfill_history(client_with(session, state), state, {}, max_pages=2)
    assert session.data_calls == 2
    assert not state.get("history_complete")


def test_launch_row_and_pads():
    row = dict(zip(fl.LAUNCH_FIELDS, fl.launch_row(SAMPLE)))
    assert row["rocket"] == "Falcon 9 Block 5"
    assert row["orbit"] == "LEO"
    assert row["pad_id"] == 16
    assert row["designator"] == "2026-250"
    pads = fl.pads_of([SAMPLE])
    assert pads["16"] == ["Space Launch Complex 4E", "Vandenberg SFB, CA, USA", 34.632, -120.611, "US"]


def test_slim_keeps_everything_the_outputs_need():
    big = dict(SAMPLE, image={"url": "x" * 1000}, mission=dict(SAMPLE["mission"], description="long " * 200))
    small = fl.slim(big)
    assert fl.launch_row(small) == fl.launch_row(SAMPLE)
    assert fl.pads_of([small]) == fl.pads_of([SAMPLE])
    assert "image" not in small


# ---- Flight details (Phase 9: landings and timeline, mode=detailed) ----

DETAILED = dict(
    SAMPLE,
    id="det",
    rocket={
        "configuration": {"full_name": "Falcon 9 Block 5"},
        "launcher_stage": [{
            "type": "Core",
            "launcher": {"serial_number": "B1093", "image": {"url": "x" * 500}},
            "landing": {
                "attempt": True, "success": True, "downrange_distance": 574.0,
                "landing_location": {"name": "Of Course I Still Love You", "abbrev": "OCISLY", "latitude": None},
                "type": {"name": "Autonomous Spaceport Drone Ship", "abbrev": "ASDS"},
            },
        }],
    },
    timeline=[
        {"type": {"abbrev": "Stage 1 Landing"}, "relative_time": "PT8M20S"},
        {"type": {"abbrev": "GO for Prop Load"}, "relative_time": "-PT38M"},  # countdown: dropped
        {"type": {"abbrev": "Liftoff"}, "relative_time": "P0D"},
        {"type": {"abbrev": "Starlink Deployment"}, "relative_time": "PT1H1M59S"},
        {"type": {"abbrev": "Broken"}, "relative_time": "soon"},  # unreadable: dropped
    ],
)


def test_duration_seconds():
    assert fl.duration_seconds("P0D") == 0
    assert fl.duration_seconds("PT8M20S") == 500
    assert fl.duration_seconds("PT1H1M59S") == 3719
    assert fl.duration_seconds("-PT38M") == -2280
    assert fl.duration_seconds("PT2M29.5S") == 149.5
    assert fl.duration_seconds("soon") is None
    assert fl.duration_seconds("PT") is None
    assert fl.duration_seconds(None) is None


def test_slim_keeps_landings_and_in_flight_timeline():
    flight = fl.slim(DETAILED)["flight"]
    assert flight["landings"] == [{"stage": "Core", "attempt": True, "success": True, "type": "ASDS",
                                   "downrange_km": 574.0, "location": "OCISLY"}]
    assert flight["timeline"] == [[0, "Liftoff"], [500, "Stage 1 Landing"], [3719, "Starlink Deployment"]]
    assert "launcher_stage" not in str(fl.slim(DETAILED))  # the bulky raw stage data is gone


def test_normal_mode_record_has_no_flight_and_does_not_erase_one():
    assert "flight" not in fl.slim(SAMPLE)
    history = {}
    fl.remember(history, DETAILED)
    fl.remember(history, dict(SAMPLE, id="det"))  # later normal-mode copy of the same launch
    assert history["det"]["flight"]["timeline"][0] == [0, "Liftoff"]


def test_cached_slim_record_keeps_its_flight():
    cached = fl.slim(DETAILED)
    assert fl.slim(cached)["flight"] == cached["flight"]


def test_detailed_record_without_details_is_marked_fetched():
    flight = fl.slim(dict(SAMPLE, rocket={"configuration": {}, "launcher_stage": []}, timeline=[]))["flight"]
    assert flight == {"landings": [], "timeline": []}


def test_flight_column():
    row = dict(zip(fl.LAUNCH_FIELDS, fl.launch_row(fl.slim(DETAILED))))
    landings, timeline = row["flight"]
    assert landings == [["Core", True, True, "ASDS", 574.0, "OCISLY"]]
    assert timeline[-1] == [3719, "Starlink Deployment"]
    assert dict(zip(fl.LAUNCH_FIELDS, fl.launch_row(SAMPLE)))["flight"] is None


class RecordingSession(FakeSession):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.params = []

    def get(self, url, params=None, timeout=None):
        if url != fl.THROTTLE_URL:
            self.params.append(params)
        return super().get(url, params, timeout)


def test_details_pass_resumes_uses_detailed_mode_and_completes():
    pages = [
        {"count": 2, "next": "more", "results": [DETAILED]},
        {"count": 2, "next": None, "results": [dict(DETAILED, id="det2")]},
    ]
    state = {}
    history = {"det": fl.slim(SAMPLE)}  # known from the normal-mode history, no flight yet
    session = RecordingSession(left=10, pages=pages)
    used = fl.backfill_details(client_with(session, state), state, history, max_pages=5)
    assert used == 2
    assert state["details_offset"] == 2 and state["details_complete"] is True
    assert session.params[0]["mode"] == "detailed" and session.params[0]["net__gte"] == fl.DETAILS_SINCE
    assert session.params[1]["offset"] == 1
    assert history["det"]["flight"]["landings"][0]["type"] == "ASDS"
