"""Soyuz MS crew spacecraft (flies crews to the ISS): orbital module at the
front, descent capsule, service module with two solar wings (~10.7 m).
Parts and sources: models/lib/soyuz.py (approximate).

Axes (shared convention, see CLAUDE.md): +X in the direction of travel
(front: the docking probe), solar wings along +/-Y, -Z toward Earth.

    blender --background --python models/build_soyuz.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import soyuz  # noqa: E402


def build():
    x = soyuz.service_module(0.0)
    x = soyuz.descent_module(x)
    soyuz.front_module(x, "orbital_module")


# Center of mass: near the capsule's base (propellant aft, capsule mid).
lib.run("soyuz", build, center_of_mass=(3.2, 0, 0))
