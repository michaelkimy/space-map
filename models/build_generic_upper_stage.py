"""Generic rocket upper stage for rocket bodies without a specific model.

~3 m diameter, ~9 m long cylinder with a bell nozzle.
Rocket axes: long axis Z, engine at -Z.

    blender --background --python models/build_generic_upper_stage.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

def build():
    shapes.bell_nozzle("nozzle", 0.3, 1.0, 1.8, location=(0, 0, 0.9), material=materials.engine_metal(), segments=48)
    shapes.cone("thrust_cone", 0.6, 1.5, 0.6, location=(0, 0, 2.1), material=materials.dark_metal(), segments=48, cap_ends=True)
    shapes.cylinder("tank", 1.5, 6.0, location=(0, 0, 5.4), material=materials.white_paint(), segments=64)
    shapes.cylinder("band", 1.51, 0.15, location=(0, 0, 4.0), material=materials.color("stage_grey", (0.2, 0.21, 0.23)), segments=64)
    shapes.cone("forward_dome", 1.5, 0.9, 0.5, location=(0, 0, 8.65), material=materials.aluminum(), segments=64, cap_ends=True)


lib.run("generic_upper_stage", build, center_of_mass=(0, 0, 4.5))
