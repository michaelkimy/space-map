"""BeiDou-3 navigation satellite in medium Earth orbit (the CAST and SECM
designs look broadly alike).

Approximate, from published figures (~1,000 kg) and reference photos:
- box-shaped body, gold and silver insulation
- on the Earth-facing side: a flat square navigation antenna array and a
  laser retroreflector (for precise ranging from the ground)
- two solar wings of two panels (~10 m tip to tip here)

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_beidou3_meo.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (1.8, 1.4, 1.5)


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    white = materials.white_paint()
    metal = materials.dark_metal()

    shapes.box("bus", BUS, material=gold)
    for side in (1, -1):
        shapes.box(f"radiator_{side}", (BUS[0] * 0.8, 0.02, BUS[2] * 0.7), location=(0, side * (BUS[1] / 2 + 0.01), 0),
                   material=silver)
    bottom = -BUS[2] / 2
    shapes.box("nav_antenna", (1.3, 1.2, 0.1), location=(0.15, 0, bottom - 0.05), material=white)
    shapes.box("nav_antenna_face", (1.2, 1.1, 0.03), location=(0.15, 0, bottom - 0.115), material=silver)
    shapes.cylinder("retroreflector", 0.09, 0.06, location=(-0.75, 0.4, bottom - 0.03), material=metal, segments=16)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.04, 0.6, location=(0, side * (BUS[1] / 2 + 0.3), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(2):
            y = BUS[1] / 2 + 0.6 + 0.9 + i * 1.83
            shapes.box(f"panel_{'plus' if side > 0 else 'minus'}_y_{i}", (0.04, 1.8, 1.4), location=(0, side * y, 0),
                       material=materials.solar_cell())


lib.run("beidou3_meo", build, center_of_mass=(0, 0, 0))
