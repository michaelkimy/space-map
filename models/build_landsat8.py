"""Landsat 8 (Landsat 9 is nearly identical), from NASA 3D Resources ("Landsat 8").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Source units are unclear; scaled so the span along Y is ~9.75 m
(approximate). 85k triangles thinned to ~30k.

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_landsat8.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Landsat 8/Landsat 8.glb",
        "nasa_landsat8.glb",
        length_m=9.75, axis="y", max_triangles=30_000,
    )


lib.run("landsat8", build)
