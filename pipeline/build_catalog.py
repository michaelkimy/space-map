"""Build web/public/data/catalog.json: one record per object in orbits.json.

Each object gets:
- basics from SATCAT: type, owner, launch date, launch ID
- spacecraft bus and official names from GCAT (pipeline/out/gcat.csv)
- an orbit class (LEO / MEO / GEO / HEO) computed from its orbital elements
- a constellation, version, and model from variants.csv (the version lookup)

Version lookup rules (PLAN.md section 6), in priority order:
  1. norad_id    exact catalog number (one-of-a-kind spacecraft, e.g. ISS)
  2. launch      COSPAR launch IDs, "|"-separated (e.g. 2023-028|2023-035)
  3. name_regex  name pattern, checked against every name we have: the
                 orbit data's, SATCAT's, and GCAT's name and payload name
                 (e.g. "Starlink V1.0-L1-02", "Galileo FOC FM23")
  4. object_type generic fallback by type
Then a second pass, generic models: objects whose model is still a
placeholder (no .glb, e.g. "generic_payload") get the first matching
`generic` row, whose match_value is a ";"-separated list of conditions:
type=PAYLOAD, orbit=GEO, mass<25 (kg, from GCAT), idmod2=0 (catalog number
parity, to vary debris shapes). It only sets model_id; constellation and
version are kept.
Within a match type, the first matching row in variants.csv wins. Any row
can also be narrowed by object_type, a launch date range, and bus_regex
(GCAT bus, e.g. "^A2100$" so GPS III isn't confused with comsats on the
same bus).

Also prints a coverage report per constellation and writes
pipeline/out/unmatched.csv (objects that only got a generic fallback).

    .venv/bin/python build_catalog.py
"""

from __future__ import annotations

import json
import math
import re
import sys

import pandas as pd

import common

log = common.get_logger("build")

ORBITS = common.WEB_DATA_DIR / "orbits.json"
SATCAT = common.OUT_DIR / "satcat.csv"
GCAT = common.OUT_DIR / "gcat.csv"
NAME_COLUMNS = ["OBJECT_NAME", "SATCAT_NAME", "GCAT_NAME", "GCAT_PLNAME"]
VARIANTS = common.PIPELINE_DIR / "variants.csv"
OUTPUT = common.WEB_DATA_DIR / "catalog.json"
UNMATCHED = common.OUT_DIR / "unmatched.csv"
MIN_RECORDS = 5_000

MATCH_PRIORITY = ["norad_id", "launch", "name_regex", "object_type"]
GENERIC = "generic"  # second-pass match type (see module docstring)

# SATCAT's short type codes -> the names used in catalog.json and the UI.
OBJECT_TYPES = {"PAY": "PAYLOAD", "R/B": "ROCKET BODY", "DEB": "DEBRIS", "UNK": "UNKNOWN"}

# ---- Orbit classification ----
EARTH_RADIUS_KM = 6378.137
MU_KM3_S2 = 398_600.4418  # Earth's gravitational parameter
LEO_MAX_APOGEE_KM = 2_000
HEO_MIN_ECCENTRICITY = 0.25
GEO_MEAN_MOTION = (0.9, 1.1)  # revolutions per day (~1 = geosynchronous)


def orbit_class(mean_motion: float, eccentricity: float) -> str:
    """Classify an orbit from mean motion (rev/day) and eccentricity.

    Semi-major axis from Kepler's third law: a = (mu / n^2)^(1/3), with n in
    rad/s. Apogee altitude = a(1 + e) - Earth radius.
      HEO: highly elliptical (e >= 0.25), e.g. Molniya, GTO
      LEO: apogee below 2,000 km
      GEO: about one revolution per day (geosynchronous, incl. inclined)
      MEO: everything between, e.g. GPS at ~20,200 km
    Rare near-circular orbits beyond GEO are grouped with HEO.
    """
    if eccentricity >= HEO_MIN_ECCENTRICITY:
        return "HEO"
    n_rad_s = mean_motion * 2 * math.pi / 86_400
    a_km = (MU_KM3_S2 / n_rad_s**2) ** (1 / 3)
    apogee_km = a_km * (1 + eccentricity) - EARTH_RADIUS_KM
    if apogee_km < LEO_MAX_APOGEE_KM:
        return "LEO"
    if GEO_MEAN_MOTION[0] <= mean_motion <= GEO_MEAN_MOTION[1]:
        return "GEO"
    return "MEO" if mean_motion > GEO_MEAN_MOTION[1] else "HEO"


def launch_id(object_id: str) -> str:
    """'1998-067A' -> '1998-067' (the launch part of the international designator)."""
    return object_id[:8] if len(object_id) >= 8 and object_id[4] == "-" else ""


# ---- Version lookup ----


def load_variants(path=VARIANTS) -> pd.DataFrame:
    rules = pd.read_csv(path, dtype=str, keep_default_na=False)
    unknown = set(rules["match_type"]) - set(MATCH_PRIORITY) - {GENERIC}
    if unknown:
        raise ValueError(f"variants.csv: unknown match_type {sorted(unknown)}")
    rules["priority"] = rules["match_type"].map(lambda t: MATCH_PRIORITY.index(t) if t in MATCH_PRIORITY else len(MATCH_PRIORITY))
    # Stable sort: priority first, then file order within a priority.
    return rules.sort_values("priority", kind="stable").reset_index(drop=True)


def assign_variants(objects: pd.DataFrame, rules: pd.DataFrame) -> pd.DataFrame:
    """Add constellation, version, model_id, matched_by columns.

    `objects` needs: NORAD_CAT_ID, OBJECT_TYPE, LAUNCH_ID, LAUNCH_DATE and
    any of the NAME_COLUMNS; BUS (GCAT) is optional.
    """
    out = objects.copy()
    names = [c for c in NAME_COLUMNS if c in out.columns]
    for column in names:
        out[column] = out[column].fillna("")  # missing names/buses are blank, not NaN
    bus = out["BUS"].fillna("") if "BUS" in out.columns else pd.Series("", index=out.index)
    for col in ("constellation", "version", "model_id", "matched_by"):
        out[col] = ""
    unassigned = pd.Series(True, index=out.index)

    for rule in rules.itertuples(index=False):
        value = rule.match_value
        if rule.match_type == GENERIC:
            continue  # second pass, below
        if rule.match_type == "norad_id":
            hit = out["NORAD_CAT_ID"].astype(str) == value
        elif rule.match_type == "launch":
            hit = out["LAUNCH_ID"].isin(value.split("|"))
        elif rule.match_type == "name_regex":
            pattern = re.compile(value, re.IGNORECASE)
            # Match each name separately, so "^STARLINK" works on any of them.
            def matches(name: str) -> bool:
                return pattern.search(name) is not None

            hit = pd.Series(False, index=out.index)
            for column in names:
                hit |= out[column].map(matches)
        else:  # object_type
            hit = out["OBJECT_TYPE"] == value

        if rule.object_type:
            hit &= out["OBJECT_TYPE"] == rule.object_type
        if rule.launch_date_from:
            hit &= out["LAUNCH_DATE"] >= rule.launch_date_from
        if rule.launch_date_to:
            hit &= out["LAUNCH_DATE"] <= rule.launch_date_to
        bus_regex = getattr(rule, "bus_regex", "")
        if bus_regex:
            bus_pattern = re.compile(bus_regex, re.IGNORECASE)
            hit &= bus.map(lambda b: bus_pattern.search(b) is not None)

        hit &= unassigned
        if hit.any():
            out.loc[hit, "constellation"] = rule.constellation
            out.loc[hit, "version"] = rule.version
            out.loc[hit, "model_id"] = rule.model_id
            out.loc[hit, "matched_by"] = rule.match_type
            unassigned &= ~hit
    return apply_generic_models(out, rules)


def generic_condition(out: pd.DataFrame, condition: str) -> pd.Series:
    """One condition of a `generic` row, e.g. 'orbit=GEO' or 'mass<25'."""
    condition = condition.strip()
    if condition.startswith("type="):
        return out["OBJECT_TYPE"] == condition[5:]
    if condition.startswith("orbit="):
        return out["ORBIT_CLASS"] == condition[6:] if "ORBIT_CLASS" in out.columns else pd.Series(False, index=out.index)
    if condition.startswith("mass<"):
        mass = pd.to_numeric(out["MASS_KG"], errors="coerce") if "MASS_KG" in out.columns else pd.Series(float("nan"), index=out.index)
        return mass < float(condition[5:])  # unknown mass never matches
    if condition.startswith("idmod2="):
        return out["NORAD_CAT_ID"].astype(int) % 2 == int(condition[7:])
    raise ValueError(f"variants.csv: unknown generic condition {condition!r}")


def apply_generic_models(out: pd.DataFrame, rules: pd.DataFrame) -> pd.DataFrame:
    """Give objects with a placeholder model (no .glb) a generic model."""
    generic_rows = rules[rules["match_type"] == GENERIC]
    if generic_rows.empty:
        return out
    placeholders = set(rules.loc[(rules["glb_path"] == "") & (rules["match_type"] != GENERIC), "model_id"])
    pending = out["model_id"].isin(placeholders)
    for rule in generic_rows.itertuples(index=False):
        hit = pending.copy()
        for condition in rule.match_value.split(";"):
            hit &= generic_condition(out, condition)
        if hit.any():
            out.loc[hit, "model_id"] = rule.model_id
            pending &= ~hit
    return out


# ---- Assemble ----


def load_orbits() -> pd.DataFrame:
    data = json.loads(ORBITS.read_text())
    return pd.DataFrame(data["records"], columns=data["fields"])


def build(orbits: pd.DataFrame, satcat: pd.DataFrame, rules: pd.DataFrame, gcat: pd.DataFrame | None = None) -> pd.DataFrame:
    df = orbits[["NORAD_CAT_ID", "OBJECT_NAME", "OBJECT_ID", "MEAN_MOTION", "ECCENTRICITY"]].merge(
        satcat.rename(columns={"OBJECT_NAME": "SATCAT_NAME", "OBJECT_ID": "SATCAT_ID"}),
        on="NORAD_CAT_ID",
        how="left",
    )
    if gcat is not None:
        df = df.merge(gcat[["NORAD_CAT_ID", "GCAT_NAME", "GCAT_PLNAME", "BUS", "MASS_KG"]], on="NORAD_CAT_ID", how="left")
    missing = df["OBJECT_TYPE"].isna().sum()
    if missing:
        log.info("%d objects with orbits are not in SATCAT (typed UNKNOWN)", missing)
    df = df.fillna("")

    df["OBJECT_TYPE"] = df["OBJECT_TYPE"].map(OBJECT_TYPES).fillna("UNKNOWN").replace("", "UNKNOWN")
    df["NAME"] = df["OBJECT_NAME"].where(df["OBJECT_NAME"] != "", df["SATCAT_NAME"])
    intl = df["OBJECT_ID"].where(df["OBJECT_ID"] != "", df["SATCAT_ID"])
    df["LAUNCH_ID"] = intl.map(launch_id)
    df["ORBIT_CLASS"] = [orbit_class(n, e) for n, e in zip(df["MEAN_MOTION"], df["ECCENTRICITY"])]
    return assign_variants(df, rules)


CATALOG_FIELDS = [
    ("norad_id", "NORAD_CAT_ID"),
    ("name", "NAME"),
    ("object_type", "OBJECT_TYPE"),
    ("owner", "OWNER"),
    ("launch_date", "LAUNCH_DATE"),
    ("launch_id", "LAUNCH_ID"),
    ("orbit_class", "ORBIT_CLASS"),
    ("constellation", "constellation"),
    ("version", "version"),
    ("model_id", "model_id"),
    ("bus", "BUS"),  # spacecraft platform from GCAT, e.g. "A2100"
]


def to_payload(df: pd.DataFrame, rules: pd.DataFrame) -> dict:
    cols = [src for _, src in CATALOG_FIELDS]
    records = [
        [int(r[0])] + [v if v != "" else None for v in r[1:]]
        for r in df[cols].itertuples(index=False, name=None)
    ]
    # Display info per constellation (name, category, color) for the UI,
    # from the constellation-wide rows (no version), e.g. "Starlink" rather
    # than "Starlink v2 Mini".
    groups = (
        rules[(rules["constellation"] != "") & (rules["version"] == "")]
        .drop_duplicates("constellation")
        .set_index("constellation")[["display_name", "category", "color"]]
        .to_dict("index")
    )
    return {
        "generated": common.utc_now().isoformat(timespec="seconds"),
        "fields": [name for name, _ in CATALOG_FIELDS],
        "constellations": groups,
        "catalog_groups": catalog_groups(rules),
        "records": records,
    }


CATEGORY_ORDER = ["crewed", "constellation", "navigation", "earth", "science", "rocket_body"]


def catalog_groups(rules: pd.DataFrame) -> list[dict]:
    """Cards for the site's Spacecraft catalog: modeled spacecraft only.

    - a constellation with at least one modeled version, with all its
      versions in variants.csv order (the version chips)
    - every other modeled spacecraft (ISS, Hubble, Falcon 9 second stage)
    Member counts are computed in the browser from the records.
    """
    modeled = rules[(rules["glb_path"] != "") & (rules["match_type"] != GENERIC)]  # no cards for generic models
    groups = []
    for name in modeled.loc[modeled["constellation"] != "", "constellation"].drop_duplicates():
        rows = rules[rules["constellation"] == name]
        catch_all = rows[rows["version"] == ""]
        versions = rows[rows["version"] != ""].drop_duplicates("version")
        groups.append({
            "kind": "constellation",
            "id": name,
            "name": catch_all["display_name"].iloc[0] if len(catch_all) else name,
            "category": rows["category"].iloc[0],
            # The browser orders versions by launch date and shows the newest
            # modeled version's thumbnail on the card.
            "versions": [
                {"version": r.version, "name": r.display_name, "model_id": r.model_id, "thumb": r.thumb_path or None}
                for r in versions.itertuples(index=False)
            ],
        })
    singles = modeled[modeled["constellation"] == ""]
    for r in singles.drop_duplicates("model_id").itertuples(index=False):
        rows = singles[singles["model_id"] == r.model_id]
        groups.append({
            "kind": "model",
            "id": r.model_id,
            "name": r.display_name,
            "category": r.category,
            "thumb": r.thumb_path or None,
            # One-of-a-kind (matched only by exact catalog numbers, e.g. the
            # ISS, Tiangong's modules): the site draws it at most once near
            # the camera. Not for e.g. Shenzhou (two can be docked at once).
            "unique": bool((rows["match_type"] == "norad_id").all()),
        })
    rank = {c: i for i, c in enumerate(CATEGORY_ORDER)}
    return sorted(groups, key=lambda g: rank.get(g["category"], len(rank)))


def coverage_report(df: pd.DataFrame) -> None:
    log.info("coverage by match rule: %s", df["matched_by"].value_counts().to_dict())
    members = df[df["constellation"] != ""]
    log.info("%-12s %8s %10s %9s", "constellation", "objects", "versioned", "pct")
    for name, group in members.groupby("constellation"):
        versioned = (group["version"] != "").sum()
        log.info("%-12s %8d %10d %8.0f%%", name, len(group), versioned, 100 * versioned / len(group))


def main() -> int:
    try:
        orbits = load_orbits()
        satcat = pd.read_csv(SATCAT, dtype=str, keep_default_na=False)
    except FileNotFoundError as error:
        log.warning("Missing input (%s); run fetch_orbits.py and fetch_catalog.py first", error)
        return 0 if OUTPUT.exists() else 1
    satcat["NORAD_CAT_ID"] = satcat["NORAD_CAT_ID"].astype("int64")

    gcat = None
    if GCAT.exists():
        gcat = pd.read_csv(GCAT, dtype=str, keep_default_na=False)
        gcat["NORAD_CAT_ID"] = gcat["NORAD_CAT_ID"].astype("int64")
    else:
        log.warning("No %s (run fetch_gcat.py); version rules that need GCAT won't match", GCAT.name)

    rules = load_variants()
    df = build(orbits, satcat, rules, gcat)
    if "BUS" not in df.columns:
        df["BUS"] = ""
    log.info("objects by type: %s", df["OBJECT_TYPE"].value_counts().to_dict())
    log.info("objects by orbit class: %s", df["ORBIT_CLASS"].value_counts().to_dict())
    coverage_report(df)

    unmatched = df[df["matched_by"] == "object_type"]
    cols = ["NORAD_CAT_ID", "NAME", "OBJECT_TYPE", "OWNER", "LAUNCH_DATE", "LAUNCH_ID", "ORBIT_CLASS"]
    common.atomic_write_bytes(UNMATCHED, unmatched[cols].to_csv(index=False).encode())
    log.info("unmatched (generic fallback only): %d objects -> %s", len(unmatched), UNMATCHED.name)

    written = common.write_output_if_valid(
        OUTPUT, to_payload(df, rules), count=len(df), min_count=MIN_RECORDS, label="catalog"
    )
    return 0 if written or OUTPUT.exists() else 1


if __name__ == "__main__":
    sys.exit(main())
