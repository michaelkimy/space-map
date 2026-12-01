"""Original Iridium satellite (Block 1, Lockheed Martin LM700 platform),
launched 1997-2002. The working ones were replaced by Iridium NEXT; 25
retired ones are still in orbit.

Approximate, from published figures and reference photos:
- a long triangular-prism body, ~4 m, with its long axis pointing at
  Earth
- three flat main mission antennas (~1.9 x 0.9 m, silver), one on each
  face of the prism's lower part, tilted out a little: sunlight glinting
  off them made the famous "Iridium flares"
- two solar wings on a short arm near the top, ~8 m tip to tip

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_iridium_block1.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

LENGTH = 4.0  # prism length along Z
RADIUS = 0.62  # prism's corner radius (a 3-sided "cylinder")
ANTENNA = (0.05, 0.86, 1.88)  # thickness, width, length
PANEL = (0.04, 1.6, 1.1)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 2
PANEL_GAP = 0.05


def build():
    gold = materials.gold_foil()
    mirror = materials.silver_foil()
    metal = materials.dark_metal()

    # ---- Body: a triangular prism (a cylinder with 3 sides) ----
    shapes.cylinder("body", RADIUS, LENGTH, material=gold, segments=3)

    # ---- Three main mission antennas on the lower half, tilted out 8° ----
    face_distance = RADIUS * math.cos(math.pi / 3)  # center to a flat face of the prism
    for k in range(3):
        # Face normals point between the prism's corners (corner 0 is on +X).
        angle = math.pi / 3 + k * 2 * math.pi / 3
        r = face_distance + 0.12
        shapes.box(f"main_antenna_{k}", ANTENNA,
                   location=(r * math.cos(angle), r * math.sin(angle), -LENGTH / 2 + ANTENNA[2] / 2 + 0.15),
                   rotation=(0, -8, math.degrees(angle)), material=mirror)

    # ---- Solar wings on an arm near the top (+Z) ----
    arm_z = LENGTH / 2 - 0.5
    shapes.cylinder("wing_arm", 0.04, 1.6, location=(0, 0, arm_z), rotation=(90, 0, 0), material=metal, segments=12)
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        for i in range(PANELS_PER_WING):
            center_y = 0.8 + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, arm_z), material=materials.solar_cell())


# Center of mass: a little below the middle (the antennas are low on the body).
lib.run("iridium_block1", build, center_of_mass=(0, 0, -0.3))
