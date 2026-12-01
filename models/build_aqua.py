"""Aqua (NASA Earth Observing System), from NASA 3D Resources ("Aqua (A)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Scaled to Aqua's published deployed span, 16.7 m along Y. 115k
triangles thinned to ~40k.

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_aqua.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Aqua (A)/Aqua (A).glb",
        "nasa_aqua_a.glb",
        length_m=16.7, axis="y", max_triangles=40_000,
    )


lib.run("aqua", build)
