"""Run the whole pipeline in order: orbits -> SATCAT -> GCAT -> catalog -> cities -> launches.

Each step also runs on its own. A step that fails keeps its last good output
and logs a warning; later steps still run with whatever data exists.
Exit code is non-zero only if a step had no usable output at all.

    .venv/bin/python build_all.py
"""

import json
import sys

import build_catalog
import common
import fetch_catalog
import fetch_cities
import fetch_gcat
import fetch_launches
import fetch_orbits

log = common.get_logger("build_all")

STEPS = [
    ("orbits", fetch_orbits.main),
    ("satcat", fetch_catalog.main),
    ("gcat", fetch_gcat.main),  # cached 7 days
    ("catalog", build_catalog.main),
    ("cities", fetch_cities.main),  # cached 30 days
    ("launches", lambda: fetch_launches.main([])),  # LL2: <=10 calls per run, history fills in over ~20 h
]


def main() -> int:
    common.load_env()  # Space-Track login (used from Phase 2 step 6)
    failed = []
    for name, step in STEPS:
        log.info("=== %s ===", name)
        if step() != 0:
            failed.append(name)
    write_version()
    if failed:
        log.warning("finished with no usable output for: %s", ", ".join(failed))
        return 1
    log.info("pipeline finished OK")
    return 0


def write_version() -> None:
    """Write data/version.json: a tiny file the site polls to spot new data."""
    version = {}
    for name, path in (("orbits", fetch_orbits.OUTPUT), ("catalog", build_catalog.OUTPUT)):
        if path.exists():
            version[f"{name}_generated"] = json.loads(path.read_text())["generated"]
            version[f"{name}_bytes"] = path.stat().st_size  # the site's loader shows progress against this
    if version:
        common.atomic_write_bytes(common.WEB_DATA_DIR / "version.json", json.dumps(version).encode())


if __name__ == "__main__":
    sys.exit(main())
