"""Progress MS cargo spacecraft (supplies the ISS): cargo module at the
front, refueling module, the same service module and wings as Soyuz.
Parts and sources: models/lib/soyuz.py (approximate).

Axes (shared convention, see CLAUDE.md): +X in the direction of travel
(front: the docking probe), solar wings along +/-Y, -Z toward Earth.

    blender --background --python models/build_progress.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import soyuz  # noqa: E402


def build():
    x = soyuz.service_module(0.0)
    x = soyuz.refueling_module(x)
    soyuz.front_module(x, "cargo_module")


# Center of mass: roughly mid-length (cargo forward, propellant aft).
lib.run("progress", build, center_of_mass=(3.3, 0, 0))
