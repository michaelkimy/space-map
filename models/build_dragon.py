"""SpaceX Dragon 2 (Crew Dragon; Cargo Dragon looks much the same), as
docked to the ISS.

Approximate, from published figures (capsule ~4 m wide, ~8.1 m long with
the trunk) and reference photos:
- the capsule: a blunt cone with its nose cone hinged open (it covers the
  docking port during launch and reentry)
- the trunk behind it: a cylinder, half solar cells, half white radiator,
  with four small fins at the back

Axes (shared convention, see CLAUDE.md): +X in the direction of travel
(front: the docking port), -Z toward Earth. (No wings: the trunk carries
the solar cells.)

    blender --background --python models/build_dragon.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

SMOOTH = 64


def build():
    white = materials.white_paint()
    black = materials.color("dragon_black", (0.04, 0.04, 0.045), roughness=0.5)
    metal = materials.dark_metal()

    # ---- Trunk (x = 0 .. 3.7): half solar cells (top), half radiator ----
    shapes.cylinder("trunk", 1.85, 3.7, location=(1.85, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    # Solar cells: thin curved strips over the upper half, built as boxes
    # placed around the trunk.
    strips = 12
    for k in range(strips):
        a = math.pi * (k + 0.5) / strips  # 0..pi over the top half
        y, z = 1.87 * math.cos(a), 1.87 * math.sin(a)
        shapes.box(f"trunk_cells_{k}", (3.3, 0.5, 0.02), location=(1.85, y, z), rotation=(math.degrees(a) - 90, 0, 0),
                   material=materials.solar_cell())
    for k in range(4):  # small fins at the back
        a = math.pi / 4 + k * math.pi / 2
        shapes.box(f"fin_{k}", (1.0, 0.08, 0.6), location=(0.5, 2.0 * math.cos(a), 2.0 * math.sin(a)),
                   rotation=(math.degrees(a), 0, 0), material=white)

    # ---- Capsule (x = 3.7 .. ~7.8): blunt cone, black heat-shield edge ----
    profile = [(1.95, 0.0), (1.95, 0.25), (1.6, 1.6), (1.05, 3.2), (0.75, 3.9)]
    shapes.lathe("capsule", profile, location=(3.7, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    shapes.cylinder("heat_shield_edge", 1.97, 0.18, location=(3.75, 0, 0), rotation=(0, 90, 0), material=black,
                    segments=SMOOTH)
    # Docking port at the front and the nose cone hinged open above it.
    shapes.cylinder("docking_port", 0.55, 0.3, location=(7.75, 0, 0), rotation=(0, 90, 0), material=metal, segments=24)
    # Nose cone: a shallow dome, hinged up above the port and tilted forward.
    dome = [(0.85, 0.0), (0.78, 0.22), (0.5, 0.45), (0.01, 0.55)]
    shapes.lathe("nose_cone", dome, location=(7.15, 0, 1.2), rotation=(0, 35, 0), material=white, segments=32)


# Center of mass: in the capsule's lower part (the trunk is light).
lib.run("dragon", build, center_of_mass=(4.6, 0, 0))
