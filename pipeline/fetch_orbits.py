"""Fetch orbital elements (OMM CSV) and write web/public/data/orbits.json.

Sources (CLAUDE.md "Data source rules"):
- Standard GP: Space-Track's full catalog (~30k objects: payloads, rocket
  bodies, debris). Falls back to CelesTrak GROUP=active (~17k working
  satellites) if there's no Space-Track login or Space-Track fails.
- Supplemental GP: operator-provided orbits for Starlink, OneWeb, Kuiper, and
  Planet. Preferred over standard GP for the same object.

Every download goes through common.fetch_cached (2-hour cache, no retry
loops, falls back to the last good copy). Run on its own:
    .venv/bin/python fetch_orbits.py
"""

from __future__ import annotations

import io
import sys
from datetime import timedelta
from pathlib import Path

import pandas as pd

import common
import spacetrack

log = common.get_logger("orbits")

CELESTRAK = "https://celestrak.org/NORAD/elements"
CELESTRAK_ACTIVE = ("celestrak_gp_active.csv", f"{CELESTRAK}/gp.php?GROUP=active&FORMAT=csv")
SPACETRACK_CACHE = "spacetrack_gp.csv"
SUPPLEMENTAL_FILES = ["starlink", "oneweb", "kuiper", "planet"]

OUTPUT = common.WEB_DATA_DIR / "orbits.json"
MIN_RECORDS = 5_000  # far below a healthy run; anything less means a broken source

# A supplemental orbit wins unless it's this much older than the standard one
# (guards against a stale operator file overriding fresh data).
SUPPLEMENTAL_MAX_LAG = timedelta(days=1)

# OMM fields satellite.js needs for SGP4, in the order written to orbits.json.
# (Each record is a plain array in this order: about half the size of
# repeating the field names in every record.)
FIELDS = [
    "NORAD_CAT_ID",
    "OBJECT_NAME",
    "OBJECT_ID",  # international designator, e.g. 1998-067A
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
NUMERIC = FIELDS[4:]


def read_omm_csv(path: Path, source: str) -> pd.DataFrame:
    """Read an OMM CSV file, keep the fields we need, drop invalid rows."""
    df = pd.read_csv(io.BytesIO(path.read_bytes()), dtype=str)
    df.columns = [c.strip().upper() for c in df.columns]
    missing = [f for f in FIELDS if f not in df.columns]
    if missing:
        raise ValueError(f"{path.name}: missing columns {missing}")
    return clean(df[FIELDS].copy(), source)


def clean(df: pd.DataFrame, source: str) -> pd.DataFrame:
    """Convert types and drop rows SGP4 can't use."""
    before = len(df)
    df["NORAD_CAT_ID"] = pd.to_numeric(df["NORAD_CAT_ID"], errors="coerce")
    for col in NUMERIC:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df["EPOCH_DT"] = pd.to_datetime(df["EPOCH"], errors="coerce", utc=True)

    valid = (
        df["NORAD_CAT_ID"].notna()
        & df["EPOCH_DT"].notna()
        & df[NUMERIC].notna().all(axis=1)
        & (df["MEAN_MOTION"] > 0)
        & df["ECCENTRICITY"].between(0, 1, inclusive="left")
    )
    df = df[valid].copy()
    df["NORAD_CAT_ID"] = df["NORAD_CAT_ID"].astype("int64")
    df["OBJECT_NAME"] = df["OBJECT_NAME"].fillna("").str.strip()
    df["OBJECT_ID"] = df["OBJECT_ID"].fillna("").str.strip()
    df["SOURCE"] = source

    # Within one file, keep only the newest element set per object.
    df = df.sort_values("EPOCH_DT").drop_duplicates("NORAD_CAT_ID", keep="last")
    if dropped := before - len(df):
        log.info("%s: dropped %d invalid or duplicate rows", source, dropped)
    return df


def merge(standard: pd.DataFrame, supplemental: list[pd.DataFrame]) -> pd.DataFrame:
    """Combine sources: one row per object, supplemental preferred.

    A supplemental row replaces the standard row for the same object unless
    it's more than SUPPLEMENTAL_MAX_LAG older. Supplemental-only objects are
    added (e.g. brand-new launches not yet in the standard set).
    """
    if not supplemental:
        return standard.reset_index(drop=True)

    sup = pd.concat(supplemental, ignore_index=True)
    sup = sup.sort_values("EPOCH_DT").drop_duplicates("NORAD_CAT_ID", keep="last")

    std_epoch = standard.set_index("NORAD_CAT_ID")["EPOCH_DT"]
    sup_std_epoch = sup["NORAD_CAT_ID"].map(std_epoch)  # NaT when not in standard
    sup_wins = sup_std_epoch.isna() | (sup["EPOCH_DT"] >= sup_std_epoch - SUPPLEMENTAL_MAX_LAG)
    sup = sup[sup_wins]

    rest = standard[~standard["NORAD_CAT_ID"].isin(sup["NORAD_CAT_ID"])]
    merged = pd.concat([rest, sup], ignore_index=True)
    return merged.sort_values("NORAD_CAT_ID").reset_index(drop=True)


def to_payload(df: pd.DataFrame, sources: list[str]) -> dict:
    """Shape orbits.json: field list + one array per object."""
    generated = common.utc_now().isoformat(timespec="seconds")
    records = []
    for row in df.itertuples(index=False):
        records.append(
            [
                int(row.NORAD_CAT_ID),
                row.OBJECT_NAME,
                row.OBJECT_ID,
                # EPOCH as ISO UTC with microseconds (SGP4 is sensitive to epoch precision).
                row.EPOCH_DT.strftime("%Y-%m-%dT%H:%M:%S.%f"),
            ]
            + [float(getattr(row, col)) for col in NUMERIC]
            + [row.SOURCE]
        )
    return {
        "generated": generated,
        "sources": sources,
        "fields": FIELDS + ["SOURCE"],
        "records": records,
    }


def load_standard() -> tuple[pd.DataFrame, str]:
    """Full catalog from Space-Track, or CelesTrak's active group as a fallback."""
    if spacetrack.has_credentials():
        try:
            with spacetrack.SpaceTrackSession() as session:
                path = common.fetch_cached(spacetrack.GP_URL, SPACETRACK_CACHE, session=session)
            return read_omm_csv(path, "spacetrack"), spacetrack.GP_URL
        except (common.SourceError, ValueError) as error:
            log.warning("Space-Track unavailable (%s); falling back to CelesTrak active", error)
    else:
        log.warning("No Space-Track login (SPACETRACK_USER/PASS); using CelesTrak active only")

    name, url = CELESTRAK_ACTIVE
    return read_omm_csv(common.fetch_cached(url, name), "gp"), url


def main() -> int:
    common.load_env()  # Space-Track login from pipeline/.env (CI uses secrets)
    try:
        standard, standard_url = load_standard()
    except (common.SourceError, ValueError) as error:
        log.warning("Standard GP unavailable (%s); keeping last good %s", error, OUTPUT.name)
        return 0 if OUTPUT.exists() else 1
    log.info("standard GP: %d objects from %s", len(standard), standard["SOURCE"].iat[0])

    supplemental, sources = [], [standard_url]
    for file in SUPPLEMENTAL_FILES:
        name = f"celestrak_sup_{file}.csv"
        url = f"{CELESTRAK}/supplemental/sup-gp.php?FILE={file}&FORMAT=csv"
        try:
            df = read_omm_csv(common.fetch_cached(url, name), f"sup:{file}")
        except (common.SourceError, ValueError) as error:
            log.warning("Supplemental %s skipped: %s", file, error)
            continue
        log.info("supplemental %s: %d objects", file, len(df))
        supplemental.append(df)
        sources.append(url)

    merged = merge(standard, supplemental)
    counts = merged["SOURCE"].value_counts().to_dict()
    log.info("merged: %d objects by source %s", len(merged), counts)

    written = common.write_output_if_valid(
        OUTPUT, to_payload(merged, sources), count=len(merged), min_count=MIN_RECORDS, label="orbits"
    )
    return 0 if written or OUTPUT.exists() else 1


if __name__ == "__main__":
    sys.exit(main())
