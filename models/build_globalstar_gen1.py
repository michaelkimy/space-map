"""Globalstar first-generation satellite (Space Systems/Loral LS-400),
launched 1998-2008; many retired ones are still in orbit.

Approximate, from published figures (~450 kg) and reference photos:
- a compact trapezoidal body (wider at the Earth-facing end)
- flat phased-array antennas for the phone links on the Earth-facing side
  and the slanted sides
- two solar wings of one large panel each (~7 m tip to tip here)

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_globalstar_gen1.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402


def build():
    gold = materials.gold_foil()
    array = materials.color("globalstar_array", (0.7, 0.7, 0.68), roughness=0.5)
    metal = materials.dark_metal()

    # Trapezoidal body: a 4-sided "cone" (wider at the Earth end), turned
    # 45° so its flat faces line up with the axes.
    shapes.cone("body", 1.0, 0.7, 1.4, rotation=(0, 0, 45), material=gold, segments=4, cap_ends=True)
    shapes.box("earth_array", (1.2, 1.2, 0.08), location=(0, 0, -0.74), material=array)
    for side in (1, -1):  # arrays on the fore and aft slanted faces
        shapes.box(f"side_array_{side}", (0.05, 0.9, 1.0), location=(side * 0.6, 0, -0.05), rotation=(0, side * -12, 0),
                   material=array)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.035, 0.5, location=(0, side * 0.8, 0.3), rotation=(90, 0, 0), material=metal,
                        segments=12)
        shapes.box(f"wing_{'plus' if side > 0 else 'minus'}_y", (0.04, 2.6, 1.3), location=(0, side * (1.05 + 1.3), 0.3),
                   material=materials.solar_cell())


lib.run("globalstar_gen1", build, center_of_mass=(0, 0, 0))
