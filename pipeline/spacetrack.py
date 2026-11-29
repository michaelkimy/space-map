"""Space-Track.org client: login session + the full-catalog GP query.

Rules (CLAUDE.md "Data source rules"):
- GP data at most once per hour; our 2-hour cache keeps us well under that.
- Under 30 requests/minute and 300/hour: we make 3 per run (login, query,
  logout), and only when the cache is stale.
- Login from SPACETRACK_USER / SPACETRACK_PASS (pipeline/.env or CI secrets).
  The password is never logged or written anywhere.
- Redistribution requires crediting Space-Track (shown on the site).
"""

from __future__ import annotations

import os

import requests

import common

log = common.get_logger("spacetrack")

BASE = "https://www.space-track.org"
LOGIN_URL = f"{BASE}/ajaxauth/login"
LOGOUT_URL = f"{BASE}/ajaxauth/logout"

# Only the OMM fields SGP4 needs (smaller download than every GP column).
GP_FIELDS = [
    "NORAD_CAT_ID",
    "OBJECT_NAME",
    "OBJECT_ID",
    "EPOCH",
    "MEAN_MOTION",
    "ECCENTRICITY",
    "INCLINATION",
    "RA_OF_ASC_NODE",
    "ARG_OF_PERICENTER",
    "MEAN_ANOMALY",
    "BSTAR",
    "MEAN_MOTION_DOT",
    "MEAN_MOTION_DDOT",
]

# Every object not yet decayed whose elements are from the last 10 days
# (Space-Track's documented full-catalog query), as OMM CSV.
GP_URL = (
    f"{BASE}/basicspacedata/query/class/gp"
    "/decay_date/null-val/epoch/%3Enow-10"
    f"/predicates/{','.join(GP_FIELDS)}"
    "/orderby/norad_cat_id/format/csv"
)


class LoginError(requests.RequestException):
    """Space-Track rejected the login (wrong user/password or account issue)."""


def has_credentials() -> bool:
    return bool(os.environ.get("SPACETRACK_USER") and os.environ.get("SPACETRACK_PASS"))


class SpaceTrackSession(requests.Session):
    """A requests.Session that logs in to Space-Track on first use.

    Logging in lazily means a run that's served from the cache never
    contacts Space-Track at all. Use it as a context manager so it logs
    out at the end:  with SpaceTrackSession() as session: ...
    """

    def __init__(self) -> None:
        super().__init__()
        self._logged_in = False

    def _login(self) -> None:
        response = self.post(
            LOGIN_URL,
            data={"identity": os.environ["SPACETRACK_USER"], "password": os.environ["SPACETRACK_PASS"]},
            headers={"User-Agent": common.USER_AGENT},
            timeout=common.REQUEST_TIMEOUT_S,
        )
        # A failed login can still return HTTP 200 with {"Login":"Failed"}.
        if response.status_code != 200 or "Failed" in response.text:
            log.warning("Space-Track login failed (HTTP %s); check SPACETRACK_USER/PASS", response.status_code)
            raise LoginError("login failed")
        self._logged_in = True
        log.info("logged in to Space-Track")

    def get(self, url, **kwargs):  # type: ignore[override]
        if not self._logged_in:
            self._login()
        return super().get(url, **kwargs)

    def close(self) -> None:
        if self._logged_in:
            try:
                super().get(LOGOUT_URL, timeout=common.REQUEST_TIMEOUT_S)
            except requests.RequestException:
                pass  # logging out is a courtesy; never fail the run over it
            self._logged_in = False
        super().close()
