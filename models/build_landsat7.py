"""Landsat 7, from NASA 3D Resources ("Landsat 7").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Source units aren't meters; scaled so the body's length along X is
Landsat 7's 4.04 m. 41k triangles thinned to ~20k.

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_landsat7.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Landsat 7/Landsat 7.glb",
        "nasa_landsat7.glb",
        length_m=4.04, axis="x", max_triangles=20_000,
    )


lib.run("landsat7", build)
