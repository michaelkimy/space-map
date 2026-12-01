"""Shenzhou orbital module on its own: left in orbit when the crew returns
(e.g. "SZ-22 MODULE"), it stays up for months as a separate object.
Geometry: models/lib/shenzhou.py (approximate).

Axes (shared convention, see CLAUDE.md): long axis along X, docking port
at +X, -Z toward Earth.

    blender --background --python models/build_shenzhou_om.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import shenzhou  # noqa: E402


def build():
    shenzhou.orbital_module(0.0)


# Center of mass: middle of the module.
lib.run("shenzhou_om", build, center_of_mass=(1.5, 0, 0))
