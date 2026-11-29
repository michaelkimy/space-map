"""Run the whole pipeline in order: orbits -> SATCAT -> catalog.

Each step also runs on its own. A step that fails keeps its last good output
and logs a warning; later steps still run with whatever data exists.
Exit code is non-zero only if a step had no usable output at all.

    .venv/bin/python build_all.py
"""

import sys

import build_catalog
import common
import fetch_catalog
import fetch_orbits

log = common.get_logger("build_all")

STEPS = [
    ("orbits", fetch_orbits.main),
    ("satcat", fetch_catalog.main),
    ("catalog", build_catalog.main),
]


def main() -> int:
    common.load_env()  # Space-Track login (used from Phase 2 step 6)
    failed = []
    for name, step in STEPS:
        log.info("=== %s ===", name)
        if step() != 0:
            failed.append(name)
    if failed:
        log.warning("finished with no usable output for: %s", ", ".join(failed))
        return 1
    log.info("pipeline finished OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
