"""Shenzhou crew spacecraft (as docked at Tiangong): orbital module at the
front, descent capsule, service module with two solar wings (~17 m).
Parts and sources: models/lib/shenzhou.py (approximate).

Axes (shared convention, see CLAUDE.md): +X in the direction of travel
(front: the orbital module's docking port), solar wings along +/-Y, -Z
toward Earth.

    blender --background --python models/build_shenzhou.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import shenzhou  # noqa: E402


def build():
    x = shenzhou.service_module(0.0)
    x = shenzhou.descent_module(x)
    shenzhou.orbital_module(x)


# Center of mass: around the descent capsule's back (the service module's
# propellant and the capsule are the heavy parts).
lib.run("shenzhou", build, center_of_mass=(3.3, 0, 0))
