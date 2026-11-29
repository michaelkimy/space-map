"""Fetch CelesTrak's SATCAT and write a cleaned copy to pipeline/out/satcat.csv.

SATCAT lists every cataloged object (including decayed ones) with its type,
owner, launch date, and launch site. We keep only objects still in orbit.
It changes daily, so the cache is reused for 24 hours.

    .venv/bin/python fetch_catalog.py
"""

from __future__ import annotations

import io
import sys
from datetime import timedelta

import pandas as pd

import common

log = common.get_logger("catalog")

SATCAT_URL = "https://celestrak.org/pub/satcat.csv"
CACHE_NAME = "celestrak_satcat.csv"
OUTPUT = common.OUT_DIR / "satcat.csv"
MAX_AGE = timedelta(hours=24)
MIN_RECORDS = 20_000  # on-orbit objects; a healthy file has ~30k+

COLUMNS = [
    "NORAD_CAT_ID",
    "OBJECT_NAME",
    "OBJECT_ID",
    "OBJECT_TYPE",
    "OWNER",
    "LAUNCH_DATE",
    "LAUNCH_SITE",
    "DECAY_DATE",
]


def clean_satcat(raw: bytes) -> pd.DataFrame:
    df = pd.read_csv(io.BytesIO(raw), dtype=str, keep_default_na=False)
    df.columns = [c.strip().upper() for c in df.columns]
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"SATCAT missing columns {missing}")
    df = df[COLUMNS].copy()
    df = df[df["DECAY_DATE"].str.strip() == ""]  # still in orbit
    df["NORAD_CAT_ID"] = pd.to_numeric(df["NORAD_CAT_ID"], errors="coerce")
    df = df[df["NORAD_CAT_ID"].notna()].copy()
    df["NORAD_CAT_ID"] = df["NORAD_CAT_ID"].astype("int64")
    return df.drop(columns="DECAY_DATE")


def main() -> int:
    try:
        path = common.fetch_cached(SATCAT_URL, CACHE_NAME, max_age=MAX_AGE)
        df = clean_satcat(path.read_bytes())
    except (common.SourceError, ValueError) as error:
        log.warning("SATCAT unavailable (%s); keeping last good %s", error, OUTPUT.name)
        return 0 if OUTPUT.exists() else 1

    log.info("SATCAT: %d objects in orbit, by type %s", len(df), df["OBJECT_TYPE"].value_counts().to_dict())
    if len(df) < MIN_RECORDS:
        log.warning("SATCAT: only %d on-orbit objects; keeping last good %s", len(df), OUTPUT.name)
        return 0 if OUTPUT.exists() else 1
    common.atomic_write_bytes(OUTPUT, df.to_csv(index=False).encode())
    log.info("SATCAT: wrote %s", OUTPUT.relative_to(common.PIPELINE_DIR))
    return 0


if __name__ == "__main__":
    sys.exit(main())
