"""Galileo navigation satellite (Full Operational Capability, OHB; the four
In-Orbit Validation satellites look much the same).

Approximate, from published figures (~730 kg, body ~2.5 x 1.2 x 1.1 m,
solar wings ~14.8 m tip to tip) and reference photos:
- box-shaped body, mostly gold and silver insulation
- on the Earth-facing side: the large square L-band navigation antenna
  (it broadcasts the positioning signals), the search-and-rescue antenna
  (a short rod array) and a laser retroreflector (for precise ranging from
  the ground)
- two solar wings of two panels each

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_galileo.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (2.5, 1.2, 1.1)  # x (long), y, z in meters
PANEL = (0.04, 2.9, 1.1)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 2
PANEL_GAP = 0.05
YOKE_LENGTH = 0.9


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    white = materials.white_paint()
    metal = materials.dark_metal()

    # ---- Body ----
    shapes.box("bus", BUS, material=gold)
    for side in (1, -1):  # silver radiators on the long sides
        shapes.box(f"radiator_{side}", (BUS[0] * 0.8, 0.02, BUS[2] * 0.75),
                   location=(0, side * (BUS[1] / 2 + 0.01), 0), material=silver)

    # ---- Earth-facing side (-Z) ----
    bottom = -BUS[2] / 2
    # Navigation antenna: a large square panel with a raised rim.
    shapes.box("nav_antenna", (1.2, 1.1, 0.1), location=(0.35, 0, bottom - 0.05), material=white)
    shapes.box("nav_antenna_face", (1.1, 1.0, 0.04), location=(0.35, 0, bottom - 0.12), material=silver)
    # Search-and-rescue antenna: a short array of rods.
    for k in range(4):
        shapes.cylinder(f"sar_rod_{k}", 0.03, 0.4, location=(-0.75 + (k % 2) * 0.2, -0.15 + (k // 2) * 0.3, bottom - 0.2),
                        material=white, segments=8)
    # Laser retroreflector: a small dark disc.
    shapes.cylinder("retroreflector", 0.1, 0.06, location=(-1.0, 0.35, bottom - 0.03), material=metal, segments=16)

    # ---- Solar wings (+Y and -Y) ----
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        yoke_start = BUS[1] / 2
        shapes.cylinder(f"yoke_{name}", 0.04, YOKE_LENGTH,
                        location=(0, side * (yoke_start + YOKE_LENGTH / 2), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(PANELS_PER_WING):
            center_y = yoke_start + YOKE_LENGTH + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, 0), material=materials.solar_cell())


# Center of mass: middle of the body.
lib.run("galileo", build, center_of_mass=(0, 0, 0))
