"""GLONASS-K (K1 and K2) navigation satellite: unpressurized, box-shaped
(unlike the cylindrical GLONASS-M).

Approximate, from published figures (K1 ~935 kg, K2 ~1,600 kg; wings
~8 m tip to tip here) and reference photos:
- box-shaped body, gold insulation
- the navigation antenna array (helix elements) on the Earth-facing side
- two solar wings of two panels

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_glonass_k.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (1.6, 1.6, 2.4)


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    white = materials.white_paint()
    metal = materials.dark_metal()

    shapes.box("bus", BUS, material=gold)
    for side in (1, -1):
        shapes.box(f"radiator_{side}", (0.02, BUS[1] * 0.8, BUS[2] * 0.7), location=(side * (BUS[0] / 2 + 0.01), 0, 0),
                   material=silver)
    deck_z = -BUS[2] / 2 - 0.06
    shapes.box("antenna_deck", (1.4, 1.4, 0.12), location=(0, 0, deck_z), material=white)
    for ix in range(3):
        for iy in range(3):
            shapes.cylinder(f"helix_{ix}_{iy}", 0.06, 0.45, location=(-0.45 + 0.45 * ix, -0.45 + 0.45 * iy, deck_z - 0.28),
                            material=white, segments=10)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.04, 0.4, location=(0, side * (BUS[1] / 2 + 0.2), 0.2), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(2):
            y = BUS[1] / 2 + 0.4 + 0.75 + i * 1.53
            shapes.box(f"panel_{'plus' if side > 0 else 'minus'}_y_{i}", (0.04, 1.5, 1.9), location=(0, side * y, 0.2),
                       material=materials.solar_cell())


lib.run("glonass_k", build, center_of_mass=(0, 0, 0))
