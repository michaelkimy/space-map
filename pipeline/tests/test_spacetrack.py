"""Tests for the Space-Track session: lazy login, failed login, logout.

No network: requests.Session.post/get are replaced with fakes.
"""

import pytest
import requests

import spacetrack


class FakeResponse:
    def __init__(self, status_code=200, text="", content=b"data"):
        self.status_code = status_code
        self.text = text
        self.content = content
        self.headers = {}


@pytest.fixture
def calls(monkeypatch):
    """Record every POST/GET URL; login result controlled via calls['login']."""
    record = {"urls": [], "login": FakeResponse(text='""')}

    def fake_post(self, url, **kwargs):
        record["urls"].append(("POST", url))
        record["login_data"] = kwargs.get("data")
        return record["login"]

    def fake_get(self, url, **kwargs):
        record["urls"].append(("GET", url))
        return FakeResponse()

    monkeypatch.setattr(requests.Session, "post", fake_post)
    monkeypatch.setattr(requests.Session, "get", fake_get)
    monkeypatch.setenv("SPACETRACK_USER", "user@example.test")
    monkeypatch.setenv("SPACETRACK_PASS", "secret")
    return record


def test_no_login_until_first_request(calls):
    with spacetrack.SpaceTrackSession():
        pass
    assert calls["urls"] == []  # cache-served runs never contact Space-Track


def test_logs_in_once_then_queries_then_logs_out(calls):
    with spacetrack.SpaceTrackSession() as session:
        session.get(spacetrack.GP_URL)
        session.get(spacetrack.GP_URL)
    assert calls["urls"] == [
        ("POST", spacetrack.LOGIN_URL),
        ("GET", spacetrack.GP_URL),
        ("GET", spacetrack.GP_URL),
        ("GET", spacetrack.LOGOUT_URL),
    ]
    assert calls["login_data"] == {"identity": "user@example.test", "password": "secret"}


def test_failed_login_raises_without_leaking_password(calls):
    calls["login"] = FakeResponse(text='{"Login":"Failed"}')
    with pytest.raises(spacetrack.LoginError) as error:
        with spacetrack.SpaceTrackSession() as session:
            session.get(spacetrack.GP_URL)
    assert "secret" not in str(error.value)
    assert ("GET", spacetrack.GP_URL) not in calls["urls"]


def test_login_error_is_a_request_exception():
    # fetch_cached catches RequestException and falls back to the cache.
    assert issubclass(spacetrack.LoginError, requests.RequestException)


def test_gp_query_uses_omm_csv_not_tle():
    assert spacetrack.GP_URL.endswith("/format/csv")
    assert "decay_date/null-val" in spacetrack.GP_URL


def test_has_credentials(monkeypatch):
    monkeypatch.delenv("SPACETRACK_USER", raising=False)
    monkeypatch.delenv("SPACETRACK_PASS", raising=False)
    assert not spacetrack.has_credentials()
    monkeypatch.setenv("SPACETRACK_USER", "u")
    monkeypatch.setenv("SPACETRACK_PASS", "p")
    assert spacetrack.has_credentials()
