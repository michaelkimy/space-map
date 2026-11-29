"""Tests for the download cache and output safety rules in common.py.

No network: a FakeSession stands in for requests.Session and records calls.
"""

import json
import os
from datetime import datetime, timedelta, timezone

import pytest

import common

URL = "https://example.test/data.csv"
T0 = datetime(2026, 11, 29, 12, 0, tzinfo=timezone.utc)


class FakeResponse:
    def __init__(self, status_code=200, content=b"a,b\n1,2\n", headers=None):
        self.status_code = status_code
        self.content = content
        self.headers = headers or {}


class FakeSession:
    """Returns queued responses in order and counts requests."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = 0

    def get(self, url, **kwargs):
        self.calls += 1
        return self.responses.pop(0)


def fetch(session, now, tmp_path):
    return common.fetch_cached(URL, "data.csv", session=session, cache_dir=tmp_path, now=now)


# ---- Caching ----


def test_first_fetch_downloads_and_writes_cache(tmp_path):
    session = FakeSession(FakeResponse(content=b"hello"))
    path = fetch(session, T0, tmp_path)
    assert path.read_bytes() == b"hello"
    meta = json.loads((tmp_path / "data.csv.meta.json").read_text())
    assert meta["url"] == URL
    assert meta["fetched_at"] == T0.isoformat()


def test_cache_younger_than_two_hours_is_reused_without_a_request(tmp_path):
    fetch(FakeSession(FakeResponse()), T0, tmp_path)
    session = FakeSession()  # no responses queued: any request would fail
    fetch(session, T0 + timedelta(hours=1, minutes=59), tmp_path)
    assert session.calls == 0


def test_cache_older_than_two_hours_is_refreshed(tmp_path):
    fetch(FakeSession(FakeResponse(content=b"old")), T0, tmp_path)
    session = FakeSession(FakeResponse(content=b"new"))
    path = fetch(session, T0 + timedelta(hours=2, minutes=1), tmp_path)
    assert session.calls == 1
    assert path.read_bytes() == b"new"


def test_changed_url_does_not_use_old_cache(tmp_path):
    fetch(FakeSession(FakeResponse(content=b"old")), T0, tmp_path)
    session = FakeSession(FakeResponse(content=b"other"))
    path = common.fetch_cached(
        URL + "?x=1", "data.csv", session=session, cache_dir=tmp_path, now=T0
    )
    assert session.calls == 1
    assert path.read_bytes() == b"other"


# ---- 403 / 429: back off, never loop ----


def test_403_falls_back_to_cache_and_does_not_retry(tmp_path):
    fetch(FakeSession(FakeResponse(content=b"good")), T0, tmp_path)
    later = T0 + timedelta(hours=3)
    session = FakeSession(FakeResponse(status_code=403))
    path = fetch(session, later, tmp_path)
    assert session.calls == 1  # exactly one attempt
    assert path.read_bytes() == b"good"  # last good copy

    # Asking again soon after must not hit the server.
    quiet = FakeSession()
    fetch(quiet, later + timedelta(minutes=30), tmp_path)
    assert quiet.calls == 0


def test_403_without_cache_raises(tmp_path):
    with pytest.raises(common.SourceError):
        fetch(FakeSession(FakeResponse(status_code=403)), T0, tmp_path)


def test_429_respects_retry_after(tmp_path):
    fetch(FakeSession(FakeResponse()), T0, tmp_path)
    later = T0 + timedelta(hours=3)
    fetch(FakeSession(FakeResponse(status_code=429, headers={"Retry-After": "600"})), later, tmp_path)

    within = FakeSession()
    fetch(within, later + timedelta(minutes=9), tmp_path)
    assert within.calls == 0  # still backing off

    after = FakeSession(FakeResponse(content=b"fresh"))
    path = fetch(after, later + timedelta(minutes=11), tmp_path)
    assert after.calls == 1
    assert path.read_bytes() == b"fresh"


def test_server_error_falls_back_to_cache(tmp_path):
    fetch(FakeSession(FakeResponse(content=b"good")), T0, tmp_path)
    path = fetch(FakeSession(FakeResponse(status_code=500)), T0 + timedelta(hours=3), tmp_path)
    assert path.read_bytes() == b"good"


def test_empty_200_response_is_not_cached(tmp_path):
    fetch(FakeSession(FakeResponse(content=b"good")), T0, tmp_path)
    path = fetch(FakeSession(FakeResponse(content=b"")), T0 + timedelta(hours=3), tmp_path)
    assert path.read_bytes() == b"good"


# ---- Output safety ----


def test_write_output_refuses_too_few_records_and_keeps_last_good(tmp_path):
    out = tmp_path / "orbits.json"
    assert common.write_output_if_valid(out, [1, 2, 3], count=3, min_count=2, label="t")
    assert not common.write_output_if_valid(out, [], count=0, min_count=2, label="t")
    assert json.loads(out.read_text()) == [1, 2, 3]


def test_write_output_leaves_no_temp_files(tmp_path):
    out = tmp_path / "x.json"
    common.write_output_if_valid(out, {"a": 1}, count=1, min_count=1, label="t")
    assert [p.name for p in tmp_path.iterdir()] == ["x.json"]


# ---- .env loading ----


def test_load_env_reads_values_but_does_not_override(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text('# comment\nSM_TEST_A="one"\nSM_TEST_B=two\n\nnot a pair\n')
    monkeypatch.setenv("SM_TEST_B", "already-set")
    monkeypatch.delenv("SM_TEST_A", raising=False)
    common.load_env(env)
    assert os.environ["SM_TEST_A"] == "one"
    assert os.environ["SM_TEST_B"] == "already-set"
