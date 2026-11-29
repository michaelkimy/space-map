"""Tests for GeoNames parsing (no network)."""

import fetch_cities as fc

ADMIN1 = "US.CA\tCalifornia\tCalifornia\t5332921\nUS.OR\tOregon\tOregon\t5744337\nCH.25\tZurich\tZurich\t2657895\n"


def city_line(name, ascii_name, lat, lon, country, admin1, population):
    cols = [""] * 19
    cols[0], cols[1], cols[2] = "1", name, ascii_name
    cols[4], cols[5], cols[8], cols[10], cols[14] = str(lat), str(lon), country, admin1, str(population)
    return "\t".join(cols)


def test_parse_cities_sorts_by_population_and_adds_region():
    text = "\n".join(
        [
            city_line("Portland", "Portland", 45.52345, -122.67621, "US", "OR", 652503),
            city_line("San Francisco", "San Francisco", 37.77493, -122.41942, "US", "CA", 827526),
        ]
    )
    rows = fc.parse_cities(text, fc.parse_admin1(ADMIN1))
    assert [r[0] for r in rows] == ["San Francisco", "Portland"]
    assert rows[0][:5] == ["San Francisco", "California", "US", 37.775, -122.419]


def test_accent_free_search_name_only_when_different():
    text = "\n".join(
        [
            city_line("Zürich", "Zurich", 47.36667, 8.55, "CH", "25", 415367),
            city_line("Portland", "Portland", 45.5, -122.7, "US", "OR", 652503),
        ]
    )
    rows = {r[0]: r for r in fc.parse_cities(text, fc.parse_admin1(ADMIN1))}
    assert rows["Zürich"][6] == "zurich"
    assert rows["Portland"][6] == ""


def test_bad_rows_are_skipped():
    text = "\n".join(["too\tshort", city_line("X", "X", "not-a-number", 0, "US", "CA", 1)])
    assert fc.parse_cities(text, {}) == []


def test_region_code_only_for_us_ca_au():
    text = "\n".join(
        [
            city_line("Portland", "Portland", 45.5, -122.7, "US", "OR", 652503),
            city_line("Zürich", "Zurich", 47.4, 8.5, "CH", "25", 415367),
        ]
    )
    rows = {r[0]: r for r in fc.parse_cities(text, fc.parse_admin1(ADMIN1))}
    assert rows["Portland"][7] == "OR"
    assert rows["Zürich"][7] == ""
