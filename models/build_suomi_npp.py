"""Suomi NPP (also used for NOAA-20/21, same bus family; approximate for those), from NASA 3D Resources ("Suomi National Polar-orbiting Partnership (Suomi NPP)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Source is already in meters (4.18 m tall, matching the published
4.2 m).

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_suomi_npp.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Suomi National Polar-orbiting Partnership (Suomi NPP)/Suomi National Polar-orbiting Partnership (Suomi NPP).glb",
        "nasa_suomi_npp.glb",
        factor=1.0,
    )


lib.run("suomi_npp", build, image_format="JPEG")
