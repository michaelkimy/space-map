"""Falcon 9 Block 5 first stage on its own (the booster after stage
separation, in launch replays).

Same geometry as the full stack's first stage (models/lib/falcon9.py):
~45.5 m from engine exits to the top of the black interstage. Legs and grid
fins are stowed (they deploy only for landing).

Rocket axes (shared convention, see CLAUDE.md): long axis Z, engines at -Z.

    blender --background --python models/build_falcon9_s1.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import falcon9  # noqa: E402


def build():
    falcon9.first_stage()


# Empty booster after separation: the nine engines and the thrust structure
# are most of its mass, so the center of mass sits low, about a third of the
# way up.
lib.run("falcon9_s1", build, center_of_mass=(0, 0, 15.0))
