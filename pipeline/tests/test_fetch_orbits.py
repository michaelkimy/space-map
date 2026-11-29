"""Tests for OMM cleaning and the standard/supplemental merge rules."""

import pandas as pd

import fetch_orbits as fo


def omm(norad_id, epoch, name="SAT", **overrides):
    row = {
        "NORAD_CAT_ID": str(norad_id),
        "OBJECT_NAME": name,
        "OBJECT_ID": "2026-001A",
        "EPOCH": epoch,
        "MEAN_MOTION": "15.5",
        "ECCENTRICITY": "0.001",
        "INCLINATION": "51.6",
        "RA_OF_ASC_NODE": "200",
        "ARG_OF_PERICENTER": "80",
        "MEAN_ANOMALY": "280",
        "BSTAR": "0.0001",
        "MEAN_MOTION_DOT": "0.00001",
        "MEAN_MOTION_DDOT": "0",
    }
    row.update(overrides)
    return row


def frame(rows, source):
    return fo.clean(pd.DataFrame(rows, dtype=str), source)


def test_clean_drops_invalid_rows():
    df = frame(
        [
            omm(1, "2026-11-28T00:00:00"),
            omm(2, "not a date"),
            omm(3, "2026-11-28T00:00:00", MEAN_MOTION="0"),
            omm(4, "2026-11-28T00:00:00", ECCENTRICITY="1.2"),
            omm("", "2026-11-28T00:00:00"),
        ],
        "gp",
    )
    assert df["NORAD_CAT_ID"].tolist() == [1]


def test_clean_keeps_six_digit_catalog_numbers():
    df = frame([omm(101520, "2026-11-28T00:00:00")], "gp")
    assert df["NORAD_CAT_ID"].tolist() == [101520]


def test_clean_keeps_newest_duplicate():
    df = frame([omm(1, "2026-11-28T00:00:00", name="old"), omm(1, "2026-11-28T06:00:00", name="new")], "gp")
    assert df["OBJECT_NAME"].tolist() == ["new"]


def test_merge_prefers_supplemental():
    std = frame([omm(1, "2026-11-28T00:00:00"), omm(2, "2026-11-28T00:00:00")], "gp")
    sup = frame([omm(1, "2026-11-28T03:00:00")], "sup:starlink")
    merged = fo.merge(std, [sup])
    assert merged.set_index("NORAD_CAT_ID")["SOURCE"].to_dict() == {1: "sup:starlink", 2: "gp"}


def test_merge_ignores_stale_supplemental():
    std = frame([omm(1, "2026-11-28T00:00:00")], "gp")
    sup = frame([omm(1, "2026-11-25T00:00:00")], "sup:starlink")  # 3 days older
    assert fo.merge(std, [sup])["SOURCE"].tolist() == ["gp"]


def test_merge_adds_supplemental_only_objects():
    std = frame([omm(1, "2026-11-28T00:00:00")], "gp")
    sup = frame([omm(2, "2026-11-28T00:00:00")], "sup:kuiper")
    assert sorted(fo.merge(std, [sup])["NORAD_CAT_ID"]) == [1, 2]


def test_payload_records_match_fields():
    std = frame([omm(25544, "2026-11-28T21:05:16.896192", name="ISS (ZARYA)")], "gp")
    payload = fo.to_payload(fo.merge(std, []), ["test"])
    record = dict(zip(payload["fields"], payload["records"][0]))
    assert record["NORAD_CAT_ID"] == 25544
    assert record["EPOCH"] == "2026-11-28T21:05:16.896192"
    assert record["MEAN_MOTION"] == 15.5
    assert record["SOURCE"] == "gp"
