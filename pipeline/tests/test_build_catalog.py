"""Tests for orbit classification and the version-lookup rules (PLAN.md section 6)."""

import io

import pandas as pd
import pytest

import build_catalog as bc

HEADER = (
    "model_id,constellation,version,match_type,match_value,object_type,"
    "launch_date_from,launch_date_to,glb_path,thumb_path,color,display_name,category\n"
)


def rules(*rows):
    return bc.load_variants(io.StringIO(HEADER + "\n".join(rows) + "\n"))


def obj(norad_id, name, object_type="PAYLOAD", launch_date="2024-01-01", launch_id="2024-001", satcat_name=""):
    return {
        "NORAD_CAT_ID": norad_id,
        "OBJECT_NAME": name,
        "SATCAT_NAME": satcat_name,
        "OBJECT_TYPE": object_type,
        "LAUNCH_DATE": launch_date,
        "LAUNCH_ID": launch_id,
    }


def assign(objects, rule_table):
    out = bc.assign_variants(pd.DataFrame(objects), rule_table)
    return out.set_index("NORAD_CAT_ID")


GENERIC = [
    "generic_payload,,,object_type,PAYLOAD,,,,,,,Satellite,generic",
    "generic_debris,,,object_type,DEBRIS,,,,,,,Debris,generic",
]


# ---- Orbit classes ----


@pytest.mark.parametrize(
    ("mean_motion", "eccentricity", "expected"),
    [
        (15.5, 0.0007, "LEO"),  # ISS, ~420 km
        (2.0056, 0.005, "MEO"),  # GPS, ~20,200 km
        (1.0027, 0.0002, "GEO"),  # geostationary
        (2.006, 0.72, "HEO"),  # Molniya
        (12.0, 0.01, "LEO"),  # ~1,300 km
        (11.0, 0.08, "MEO"),  # apogee above 2,000 km
    ],
)
def test_orbit_class(mean_motion, eccentricity, expected):
    assert bc.orbit_class(mean_motion, eccentricity) == expected


def test_launch_id():
    assert bc.launch_id("1998-067A") == "1998-067"
    assert bc.launch_id("2026-123BZ") == "2026-123"
    assert bc.launch_id("") == ""


# ---- Version lookup priority ----


def test_norad_id_beats_name_and_type():
    table = rules(
        "iss,,,norad_id,25544,,,,,,,ISS,crewed",
        "generic_payload,Fake,,name_regex,^ISS,PAYLOAD,,,,,,Fake,constellation",
        *GENERIC,
    )
    out = assign([obj(25544, "ISS (ZARYA)")], table)
    assert out.loc[25544, "model_id"] == "iss"
    assert out.loc[25544, "matched_by"] == "norad_id"


def test_launch_beats_name_pattern():
    table = rules(
        "starlink_v1_5,Starlink,v1.5,name_regex,^STARLINK,PAYLOAD,,,,,,Starlink,constellation",
        "starlink_v2_mini,Starlink,v2 Mini,launch,2023-028|2023-035,,,,,,,Starlink,constellation",
        *GENERIC,
    )
    out = assign(
        [obj(1, "STARLINK-5001", launch_id="2023-028"), obj(2, "STARLINK-3001", launch_id="2021-099")],
        table,
    )
    assert out.loc[1, "version"] == "v2 Mini"
    assert out.loc[2, "version"] == "v1.5"


def test_name_pattern_with_launch_date_range():
    table = rules(
        "gps_iii,GPS,III,name_regex,^GPS ,PAYLOAD,2018-01-01,,,,,GPS,navigation",
        "gps_iif,GPS,IIF,name_regex,^GPS ,PAYLOAD,2010-01-01,2017-12-31,,,,GPS,navigation",
        *GENERIC,
    )
    out = assign(
        [obj(1, "GPS III-1 (PRN 04)", launch_date="2018-12-23"), obj(2, "GPS BIIF-1 (PRN 25)", launch_date="2010-05-28")],
        table,
    )
    assert out.loc[1, "version"] == "III"
    assert out.loc[2, "version"] == "IIF"


def test_object_type_restriction_keeps_debris_out_of_constellations():
    table = rules("generic_payload,Starlink,,name_regex,^STARLINK,PAYLOAD,,,,,,Starlink,constellation", *GENERIC)
    out = assign([obj(1, "STARLINK-1007 DEB", object_type="DEBRIS")], table)
    assert out.loc[1, "constellation"] == ""
    assert out.loc[1, "model_id"] == "generic_debris"


def test_name_pattern_matches_satcat_name_too():
    table = rules("generic_payload,Guowang,,name_regex,^HULIANWANG,PAYLOAD,,,,,,Guowang,constellation", *GENERIC)
    out = assign([obj(1, "", satcat_name="HULIANWANG DIGUI-01")], table)
    assert out.loc[1, "constellation"] == "Guowang"


def test_first_row_wins_within_a_match_type():
    table = rules(
        "a,A,,name_regex,^SAT,PAYLOAD,,,,,,A,constellation",
        "b,B,,name_regex,^SAT,PAYLOAD,,,,,,B,constellation",
        *GENERIC,
    )
    assert assign([obj(1, "SAT-1")], table).loc[1, "constellation"] == "A"


def test_unknown_match_type_is_rejected():
    with pytest.raises(ValueError):
        rules("x,,,typo,FOO,,,,,,,X,generic")


def test_real_variants_csv_loads_and_has_generic_fallbacks():
    table = bc.load_variants()
    fallbacks = set(table.loc[table["match_type"] == "object_type", "match_value"])
    assert fallbacks == {"PAYLOAD", "ROCKET BODY", "DEBRIS", "UNKNOWN"}


def test_constellation_display_name_comes_from_versionless_row():
    table = rules(
        "starlink_v2_mini,Starlink,v2 Mini,name_regex,^STARLINK,PAYLOAD,2023-02-27,,,,,Starlink v2 Mini,constellation",
        "generic_payload,Starlink,,name_regex,^STARLINK,PAYLOAD,,,,,,Starlink,constellation",
        *GENERIC,
    )
    df = bc.assign_variants(pd.DataFrame([obj(1, "STARLINK-1")]), table)
    for col, value in {"NAME": "STARLINK-1", "OWNER": "", "ORBIT_CLASS": "LEO", "BUS": ""}.items():
        df[col] = value
    payload = bc.to_payload(df, table)
    assert payload["constellations"]["Starlink"]["display_name"] == "Starlink"


# ---- GCAT bus and names (Phase 5) ----

HEADER_BUS = (
    "model_id,constellation,version,match_type,match_value,object_type,bus_regex,"
    "launch_date_from,launch_date_to,glb_path,thumb_path,color,display_name,category\n"
)


def bus_rules(*rows):
    return bc.load_variants(io.StringIO(HEADER_BUS + "\n".join(rows) + "\n"))


def test_bus_regex_narrows_a_rule():
    table = bus_rules(
        "gps_iii,GPS,III,name_regex,^NAVSTAR,PAYLOAD,^A2100$,,,,,,GPS III,navigation",
        "generic_payload,GPS,,name_regex,^NAVSTAR,PAYLOAD,,,,,,,GPS,navigation",
        "generic_payload,,,object_type,PAYLOAD,,,,,,,,Satellite,generic",
    )
    objects = [obj(1, "NAVSTAR 77"), obj(2, "NAVSTAR 66")]
    objects[0]["BUS"], objects[1]["BUS"] = "A2100", "GPS IIF"
    out = assign(objects, table)
    assert out.loc[1, "version"] == "III"
    assert out.loc[2, "version"] == ""  # falls through to the plain GPS row
    assert out.loc[2, "constellation"] == "GPS"


def test_name_regex_matches_gcat_payload_name():
    table = bus_rules(
        "starlink_v1,Starlink,v1.0,name_regex,^Starlink V1\\.0,PAYLOAD,,,,,,,Starlink v1.0,constellation",
        "generic_payload,,,object_type,PAYLOAD,,,,,,,,Satellite,generic",
    )
    o = obj(1, "STARLINK-1007")
    o["GCAT_PLNAME"] = "Starlink V1.0-L1-02"
    assert assign([o], table).loc[1, "version"] == "v1.0"


def test_real_variants_csv_has_bus_column_and_versions():
    table = bc.load_variants()
    assert "bus_regex" in table.columns
    starlink = set(table.loc[table["constellation"] == "Starlink", "version"])
    assert {"v1.0", "v1.5", "v2 Mini"} <= starlink


def test_catalog_groups_from_real_variants():
    groups = bc.catalog_groups(bc.load_variants())
    by_id = {g["id"]: g for g in groups}
    assert by_id["Starlink"]["kind"] == "constellation"
    assert [v["version"] for v in by_id["Starlink"]["versions"]][:3] == ["v1.0", "v1.5", "v2 Mini"]
    assert by_id["iss"]["kind"] == "model" and by_id["iss"]["category"] == "crewed"
    assert by_id["iss"]["unique"] is True  # matched by catalog number
    assert by_id["falcon9_s2"]["unique"] is False  # every Falcon 9 second stage
    assert by_id["OneWeb"]["kind"] == "constellation"  # has a model since 2026-12-01
    assert by_id["Kuiper"]["kind"] == "constellation"
    assert "Qianfan" not in by_id  # no model yet: no catalog card
    assert groups[0]["category"] == "crewed"  # sorted by category


# ---- Generic models (second pass) ----


def test_generic_models_replace_placeholders_only():
    table = bus_rules(
        "starlink_v2_mini,Starlink,v2 Mini,name_regex,^STARLINK,PAYLOAD,^Starlink V2M$,,,models/s.glb,,,Starlink v2 Mini,constellation",
        "generic_payload,OneWeb,,name_regex,^ONEWEB,PAYLOAD,,,,,,,OneWeb,constellation",
        "generic_payload,,,object_type,PAYLOAD,,,,,,,,Satellite,generic",
        "generic_debris,,,object_type,DEBRIS,,,,,,,,Debris,generic",
        "generic_cubesat,,,generic,type=PAYLOAD;mass<25,,,,,models/c.glb,,,CubeSat,generic",
        "generic_comsat,,,generic,type=PAYLOAD;orbit=GEO,,,,,models/g.glb,,,Comsat,generic",
        "generic_smallsat,,,generic,type=PAYLOAD,,,,,models/m.glb,,,Satellite,generic",
        "generic_debris_a,,,generic,type=DEBRIS;idmod2=0,,,,,models/a.glb,,,Debris,generic",
        "generic_debris_b,,,generic,type=DEBRIS,,,,,models/b.glb,,,Debris,generic",
    )
    rows = [
        dict(obj(1, "STARLINK-1"), BUS="Starlink V2M", ORBIT_CLASS="LEO", MASS_KG="800"),  # real model kept
        dict(obj(2, "ONEWEB-0012"), BUS="ARROW", ORBIT_CLASS="LEO", MASS_KG="150"),  # constellation kept, smallsat
        dict(obj(3, "SOMESAT"), ORBIT_CLASS="GEO", MASS_KG="5000"),
        dict(obj(4, "TINYSAT"), ORBIT_CLASS="LEO", MASS_KG="4"),
        dict(obj(6, "FRAG", object_type="DEBRIS"), ORBIT_CLASS="LEO", MASS_KG=""),
        dict(obj(7, "FRAG", object_type="DEBRIS"), ORBIT_CLASS="LEO", MASS_KG=""),
    ]
    out = assign(rows, table)
    assert out.loc[1, "model_id"] == "starlink_v2_mini"
    assert out.loc[2, "model_id"] == "generic_smallsat" and out.loc[2, "constellation"] == "OneWeb"
    assert out.loc[3, "model_id"] == "generic_comsat"
    assert out.loc[4, "model_id"] == "generic_cubesat"
    assert {out.loc[6, "model_id"], out.loc[7, "model_id"]} == {"generic_debris_a", "generic_debris_b"}


def test_generic_rows_get_no_catalog_cards():
    groups = bc.catalog_groups(bc.load_variants())
    assert not any(g["id"].startswith("generic_") for g in groups)
