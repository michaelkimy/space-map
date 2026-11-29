"""Build web/public/data/cities.json from GeoNames (cities with 15,000+ people).

The site looks up a typed city in this file inside the browser, so the
user's location is never sent anywhere (CLAUDE.md "User location").

Source: GeoNames (https://www.geonames.org), CC BY 4.0, credited in CREDITS.md.
Cities rarely change, so downloads are cached for 30 days.

    .venv/bin/python fetch_cities.py
"""

from __future__ import annotations

import csv
import io
import sys
import unicodedata
import zipfile
from datetime import timedelta

import common

log = common.get_logger("cities")

GEONAMES = "https://download.geonames.org/export/dump"
CITIES_URL = f"{GEONAMES}/cities15000.zip"
ADMIN1_URL = f"{GEONAMES}/admin1CodesASCII.txt"
MAX_AGE = timedelta(days=30)
OUTPUT = common.WEB_DATA_DIR / "cities.json"
MIN_RECORDS = 10_000

# Countries whose GeoNames region codes are the postal abbreviations people
# type ("Portland, ME"). Kept for these only, to keep the file small.
REGION_CODE_COUNTRIES = {"US", "CA", "AU"}

# Columns in GeoNames' tab-separated city files (no header row).
COL = {"name": 1, "ascii": 2, "lat": 4, "lon": 5, "country": 8, "admin1": 10, "population": 14}


def parse_admin1(text: str) -> dict[str, str]:
    """'US.CA<TAB>California<TAB>...' -> {'US.CA': 'California'}"""
    names = {}
    for line in text.splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            names[parts[0]] = parts[1]
    return names


def strip_accents(text: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c) != "Mn")


def parse_cities(text: str, admin1: dict[str, str]) -> list[list]:
    """Rows of [name, region, country, lat, lon, population, search_name, region_code], biggest first.

    search_name is a lowercase, accent-free name for matching ("Zürich" ->
    "zurich"), stored only when it differs from the lowercase name.
    region_code is e.g. "ME" for Maine (US, Canada, Australia only).
    """
    rows = []
    for parts in csv.reader(io.StringIO(text), delimiter="\t", quoting=csv.QUOTE_NONE):
        if len(parts) <= COL["population"]:
            continue
        try:
            lat = round(float(parts[COL["lat"]]), 3)  # ~100 m: plenty for pass predictions
            lon = round(float(parts[COL["lon"]]), 3)
            population = int(parts[COL["population"]] or 0)
        except ValueError:
            continue
        name = parts[COL["name"]]
        country = parts[COL["country"]]
        admin1_code = parts[COL["admin1"]]
        region = admin1.get(f"{country}.{admin1_code}", "")
        region_code = admin1_code if country in REGION_CODE_COUNTRIES and admin1_code.isalpha() else ""
        search = strip_accents(name).lower()
        rows.append([name, region, country, lat, lon, population, search if search != name.lower() else "", region_code])
    rows.sort(key=lambda r: r[5], reverse=True)
    return rows


def main() -> int:
    try:
        zipped = common.fetch_cached(CITIES_URL, "geonames_cities15000.zip", max_age=MAX_AGE)
        admin1_path = common.fetch_cached(ADMIN1_URL, "geonames_admin1.txt", max_age=MAX_AGE)
        with zipfile.ZipFile(zipped) as archive:
            text = archive.read("cities15000.txt").decode("utf-8")
        rows = parse_cities(text, parse_admin1(admin1_path.read_text(encoding="utf-8")))
    except (common.SourceError, zipfile.BadZipFile, KeyError) as error:
        log.warning("GeoNames unavailable (%s); keeping last good %s", error, OUTPUT.name)
        return 0 if OUTPUT.exists() else 1

    payload = {
        "source": "GeoNames (geonames.org), CC BY 4.0",
        "fields": ["name", "region", "country", "lat", "lon", "population", "search", "region_code"],
        "records": rows,
    }
    written = common.write_output_if_valid(OUTPUT, payload, count=len(rows), min_count=MIN_RECORDS, label="cities")
    return 0 if written or OUTPUT.exists() else 1


if __name__ == "__main__":
    sys.exit(main())
