"""Globalstar second-generation satellite (Thales Alenia Space), launched
2010-2013.

Approximate, from published figures (~700 kg) and reference photos:
- box-shaped body, gold and silver insulation
- flat S- and L-band phased-array antennas facing Earth
- two solar wings of two panels each (~9 m tip to tip here)

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_globalstar_gen2.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (1.6, 1.2, 1.4)


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    array = materials.color("globalstar2_array", (0.7, 0.7, 0.68), roughness=0.5)
    metal = materials.dark_metal()

    shapes.box("bus", BUS, material=gold)
    for side in (1, -1):
        shapes.box(f"radiator_{side}", (BUS[0] * 0.8, 0.02, BUS[2] * 0.7), location=(0, side * (BUS[1] / 2 + 0.01), 0),
                   material=silver)
    bottom = -BUS[2] / 2
    for side in (1, -1):  # two flat arrays (S-band, L-band) side by side
        shapes.box(f"array_{side}", (0.7, 1.0, 0.08), location=(side * 0.4, 0, bottom - 0.04), material=array)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.035, 0.4, location=(0, side * (BUS[1] / 2 + 0.2), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(2):
            y = BUS[1] / 2 + 0.4 + 0.85 + i * 1.73
            shapes.box(f"panel_{'plus' if side > 0 else 'minus'}_y_{i}", (0.04, 1.7, 1.3), location=(0, side * y, 0),
                       material=materials.solar_cell())


lib.run("globalstar_gen2", build, center_of_mass=(0, 0, 0))
