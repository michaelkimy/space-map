"""Calibration model (dev only, not committed): checks scale and axes.

A 4 x 2 x 1 m white box with colored arms along each axis:
  red   = +X (should point east in the dev viewer)
  green = +Y (north)
  blue  = +Z (up, away from Earth)
Each arm is 3 m long, so the whole model spans 7 m along X.

    blender --background --python models/build__calibration.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402


def build():
    shapes.box("body", (4, 2, 1), material=materials.white_paint())
    red = materials.color("axis_x", (0.8, 0.05, 0.05))
    green = materials.color("axis_y", (0.05, 0.6, 0.05))
    blue = materials.color("axis_z", (0.05, 0.15, 0.8))
    shapes.box("arm_x", (3, 0.2, 0.2), location=(3.5, 0, 0), material=red)
    shapes.box("arm_y", (0.2, 3, 0.2), location=(0, 2.5, 0), material=green)
    shapes.box("arm_z", (0.2, 0.2, 3), location=(0, 0, 2), material=blue)


# Center of the body (not of the lopsided bounding box), so the axes
# meet at the origin.
lib.run("_calibration", build, center_of_mass=(0, 0, 0))
