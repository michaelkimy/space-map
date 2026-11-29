"""Fetch GCAT (Jonathan McDowell's General Catalog of Artificial Space
Objects) and write pipeline/out/gcat.csv: spacecraft bus, names, and size
per catalog number. build_catalog.py uses it for version rules (e.g.
Starlink V2M vs V1.0, GPS IIF vs III).

Source: https://planet4589.org/space/gcat, CC BY 4.0. Citation (see
CREDITS.md): "data from GCAT (J. McDowell, planet4589.org/space/gcat)".
GCAT updates irregularly (about weekly at most), so downloads are cached
for 7 days.

Files: satcat.tsv covers catalog numbers 1-69999; satcat070k.tsv and
satcat100k.tsv cover 70000-99999 and 100000+ (newer objects).

    .venv/bin/python fetch_gcat.py
"""

from __future__ import annotations

import io
import sys
from datetime import timedelta

import pandas as pd

import common

log = common.get_logger("gcat")

BASE = "https://planet4589.org/space/gcat/tsv/cat"
FILES = ["satcat.tsv", "satcat070k.tsv", "satcat100k.tsv"]
MAX_AGE = timedelta(days=7)
OUTPUT = common.OUT_DIR / "gcat.csv"
MIN_RECORDS = 50_000

COLUMNS = {  # GCAT column -> our column
    "Satcat": "NORAD_CAT_ID",
    "Name": "GCAT_NAME",
    "PLName": "GCAT_PLNAME",  # official payload name, e.g. "Starlink V1.0-L1-02"
    "Bus": "BUS",
    "Manufacturer": "MANUFACTURER",
    "Mass": "MASS_KG",
    "Length": "LENGTH_M",
    "Diameter": "DIAMETER_M",
    "Span": "SPAN_M",
}


def read_gcat_tsv(raw: bytes) -> pd.DataFrame:
    """GCAT TSVs: header starts with '#', comment lines start with '#',
    values are space-padded, '-' means unknown."""
    df = pd.read_csv(io.BytesIO(raw), sep="\t", dtype=str, keep_default_na=False)
    df.columns = [c.lstrip("#").strip() for c in df.columns]
    df = df.apply(lambda column: column.str.strip())
    df = df[~df[df.columns[0]].str.startswith("#")]
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"GCAT missing columns {missing}")
    df = df[list(COLUMNS)].rename(columns=COLUMNS).replace("-", "")
    df["NORAD_CAT_ID"] = pd.to_numeric(df["NORAD_CAT_ID"], errors="coerce")
    df = df.dropna(subset=["NORAD_CAT_ID"])
    df["NORAD_CAT_ID"] = df["NORAD_CAT_ID"].astype("int64")
    return df


def main() -> int:
    frames = []
    for name in FILES:
        try:
            path = common.fetch_cached(f"{BASE}/{name}", f"gcat_{name}", max_age=MAX_AGE)
            frames.append(read_gcat_tsv(path.read_bytes()))
        except (common.SourceError, ValueError) as error:
            log.warning("GCAT %s unavailable (%s)", name, error)
    if not frames:
        log.warning("GCAT unavailable; keeping last good %s", OUTPUT.name)
        return 0 if OUTPUT.exists() else 1

    df = pd.concat(frames).drop_duplicates("NORAD_CAT_ID", keep="first")
    log.info("GCAT: %d objects, %d with a known bus", len(df), (df["BUS"] != "").sum())
    if len(df) < MIN_RECORDS:
        log.warning("GCAT: only %d objects; keeping last good %s", len(df), OUTPUT.name)
        return 0 if OUTPUT.exists() else 1
    common.atomic_write_bytes(OUTPUT, df.to_csv(index=False).encode())
    log.info("GCAT: wrote %s", OUTPUT.relative_to(common.PIPELINE_DIR))
    return 0


if __name__ == "__main__":
    sys.exit(main())
