"""GPS III satellite (Lockheed Martin LM2100M platform).

Approximate, from public specifications and reference photos:
- box-shaped bus ~1.9 x 2.2 x 3.4 m, wrapped in gold insulation, with
  silver radiator panels
- two solar wings of three panels each, ~17.8 m tip to tip
- Earth-facing antenna deck with the ring of L-band helix antennas that
  broadcast the navigation signal

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_gps_iii.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import math  # noqa: E402

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (1.9, 2.2, 3.4)  # x, y, z in meters
PANEL = (0.05, 2.2, 1.8)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 3
PANEL_GAP = 0.06
YOKE_LENGTH = 1.2  # boom from the bus to the first panel


def build():
    gold = materials.gold_foil()
    silver = materials.silver_foil()
    white = materials.white_paint()
    metal = materials.dark_metal()

    # ---- Bus ----
    shapes.box("bus", BUS, material=gold)
    # Silver radiators on the front and back faces (they shed heat to space).
    for side in (1, -1):
        shapes.box(f"radiator_{'front' if side > 0 else 'back'}", (0.03, BUS[1] * 0.85, BUS[2] * 0.75),
                   location=(side * (BUS[0] / 2 + 0.015), 0, 0.2), material=silver)

    # ---- Earth-facing antenna deck (-Z) ----
    deck_z = -BUS[2] / 2 - 0.08
    shapes.box("antenna_deck", (1.7, 2.0, 0.16), location=(0, 0, deck_z), material=white)
    # L-band navigation antenna: a ring of 12 helix elements plus one in the middle.
    helix_length = 0.55
    helix_z = deck_z - 0.08 - helix_length / 2
    for k in range(12):
        angle = 2 * math.pi * k / 12
        shapes.cylinder(f"helix_{k}", 0.07, helix_length,
                        location=(0.62 * math.cos(angle), 0.62 * math.sin(angle), helix_z), material=white, segments=12)
    shapes.cylinder("helix_center", 0.07, helix_length, location=(0, 0, helix_z), material=white, segments=12)
    # UHF crosslink antenna (satellite-to-satellite links), off to one side.
    shapes.dish("crosslink_antenna", 0.35, 0.15, location=(0, 0.75, deck_z - 0.15),
                rotation=(180, 0, 0), material=white, segments=24)

    # ---- Solar wings (+Y and -Y) ----
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        yoke_start = BUS[1] / 2
        # Yoke: thin boom from the bus out to the panels.
        shapes.cylinder(f"yoke_{name}", 0.05, YOKE_LENGTH,
                        location=(0, side * (yoke_start + YOKE_LENGTH / 2), 0), rotation=(90, 0, 0), material=metal,
                        segments=12)
        for i in range(PANELS_PER_WING):
            center_y = yoke_start + YOKE_LENGTH + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, 0), material=materials.solar_cell())


# Center of mass: middle of the bus (antennas and wings are light and
# roughly balanced around it).
lib.run("gps_iii", build, center_of_mass=(0, 0, 0))
