"""Iridium NEXT satellite (Thales Alenia Space, ELiTeBus platform).

Approximate, from published figures (~860 kg, bus roughly 3 m long) and
reference photos:
- elongated bus, mostly dark with silver insulation
- the main mission antenna: a large flat L-band phased array facing Earth
  (it makes the beams for satellite phones)
- Ka-band crosslink antennas at the front and back (each satellite talks
  to its neighbours ahead and behind in the same orbital plane)
- two Ka-band feeder-link dishes for the ground gateways
- a hosted payload box on top (Aireon, which tracks aircraft)
- two solar wings of two panels each, ~9.4 m tip to tip

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_iridium_next.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (3.0, 1.4, 1.3)  # x (long, along travel), y, z in meters
PANEL = (0.04, 1.8, 1.3)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 2
PANEL_GAP = 0.05
YOKE_LENGTH = 0.4


def build():
    silver = materials.silver_foil()
    dark = materials.color("iridium_dark", (0.05, 0.05, 0.06), roughness=0.55)
    array = materials.color("iridium_array", (0.75, 0.75, 0.72), roughness=0.5)
    white = materials.white_paint()
    metal = materials.dark_metal()

    # ---- Bus ----
    shapes.box("bus", BUS, material=dark)
    for side in (1, -1):  # silver insulation on the two long sides
        shapes.box(f"insulation_{side}", (BUS[0] * 0.85, 0.02, BUS[2] * 0.8),
                   location=(0, side * (BUS[1] / 2 + 0.01), 0), material=silver)

    # ---- Main mission antenna (-Z): large flat L-band phased array ----
    bottom = -BUS[2] / 2
    shapes.box("main_mission_antenna", (2.4, 1.3, 0.12), location=(0, 0, bottom - 0.06), material=array)
    # Feeder-link dishes at the two ends, just below the array.
    for side in (1, -1):
        shapes.dish(f"feeder_dish_{side}", 0.2, 0.08, location=(side * 1.35, 0, bottom - 0.12),
                    rotation=(180, 0, 0), material=white, segments=24)

    # ---- Crosslink antennas, front (+X) and back (-X) ----
    for side in (1, -1):
        shapes.dish(f"crosslink_{'fore' if side > 0 else 'aft'}", 0.28, 0.1,
                    location=(side * (BUS[0] / 2 + 0.06), 0, 0.15), rotation=(0, side * 90, 0), material=white,
                    segments=24)

    # ---- Hosted payload box on top (+Z) ----
    shapes.box("hosted_payload", (0.9, 0.7, 0.35), location=(-0.6, 0, BUS[2] / 2 + 0.175), material=silver)

    # ---- Solar wings (+Y and -Y) ----
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        yoke_start = BUS[1] / 2
        shapes.cylinder(f"yoke_{name}", 0.04, YOKE_LENGTH,
                        location=(0, side * (yoke_start + YOKE_LENGTH / 2), 0.1), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(PANELS_PER_WING):
            center_y = yoke_start + YOKE_LENGTH + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, 0.1), material=materials.solar_cell())


# Center of mass: middle of the bus.
lib.run("iridium_next", build, center_of_mass=(0, 0, 0))
