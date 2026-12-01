"""Sentinel-6 Michael Freilich (Jason Continuity of Service), from NASA 3D Resources ("Jason Continuity of Service (Sentinel-6)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Source is already in meters (5.1 x 4.4 x 2.3 m, matching the
published size).

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_sentinel6.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Jason Continuity of Service (Sentinel-6)/Jason Continuity of Service (Sentinel-6).glb",
        "nasa_sentinel6.glb",
        factor=1.0, max_texture_px=1024,
    )


lib.run("sentinel6", build, image_format="JPEG")
