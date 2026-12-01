"""BeiDou navigation satellite on China's DFH-3 / DFH-3B platform (the
satellites in geostationary and inclined geosynchronous orbits, all
BeiDou generations).

Approximate, from published figures (DFH-3B class: ~4,000 kg+ at launch;
long solar wings, ~17 m tip to tip here) and reference photos:
- box-shaped communications-satellite body, gold insulation
- on the Earth-facing side: the navigation antenna array and a dish for
  the short-message service links
- two solar wings of three panels

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_beidou_dfh3.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (2.2, 2.0, 2.4)


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    white = materials.white_paint()
    metal = materials.dark_metal()

    shapes.box("bus", BUS, material=gold)
    for side in (1, -1):
        shapes.box(f"radiator_{side}", (BUS[0] * 0.85, 0.02, BUS[2] * 0.75), location=(0, side * (BUS[1] / 2 + 0.01), 0),
                   material=silver)
    bottom = -BUS[2] / 2
    shapes.box("nav_antenna", (1.3, 1.3, 0.12), location=(0.3, 0, bottom - 0.06), material=white)
    shapes.dish("message_dish", 0.7, 0.25, location=(-0.6, 0, bottom - 0.3), rotation=(180, 0, 0), material=white,
                segments=32)
    shapes.cylinder("dish_mount", 0.05, 0.3, location=(-0.6, 0, bottom - 0.12), material=metal, segments=12)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.05, 1.0, location=(0, side * (BUS[1] / 2 + 0.5), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(3):
            y = BUS[1] / 2 + 1.0 + 1.1 + i * 2.23
            shapes.box(f"panel_{'plus' if side > 0 else 'minus'}_y_{i}", (0.04, 2.2, 2.0), location=(0, side * y, 0),
                       material=materials.solar_cell())


lib.run("beidou_dfh3", build, center_of_mass=(0, 0, 0))
