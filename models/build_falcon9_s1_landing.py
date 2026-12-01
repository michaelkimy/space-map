"""Falcon 9 Block 5 first stage with landing legs and grid fins deployed
(the booster's last seconds before touchdown, in launch replays).

Same stage as build_falcon9_s1.py (models/lib/falcon9.py, landing=True).
Rocket axes (shared convention, see CLAUDE.md): long axis Z, engines at -Z.

    blender --background --python models/build_falcon9_s1_landing.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import falcon9  # noqa: E402


def build():
    falcon9.first_stage(landing=True)


# Same pivot as the booster in flight (build_falcon9_s1.py), so swapping
# models just before touchdown doesn't make it jump.
lib.run("falcon9_s1_landing", build, center_of_mass=(0, 0, 15.0))
