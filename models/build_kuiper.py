"""Amazon Kuiper (Amazon Leo) production satellite.

Approximate: Amazon has published few details, so this is an interpretation
of its renders and public descriptions, not a measured model:
- rectangular bus (~2.0 x 1.2 x 1.0 m here), dark and silver
- on the Earth-facing side: flat phased-array antennas for customers and
  two small dishes for the ground gateways
- an optical (laser) inter-satellite link terminal on the zenith side
- two solar wings of three panels each

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_kuiper.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (2.0, 1.2, 1.0)  # x, y, z in meters
PANEL = (0.04, 1.6, 1.0)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 3
PANEL_GAP = 0.05
YOKE_LENGTH = 0.4


def build():
    silver = materials.silver_foil()
    dark = materials.color("kuiper_dark", (0.05, 0.05, 0.06), roughness=0.55)
    array = materials.color("kuiper_array", (0.12, 0.13, 0.15), metallic=0.3, roughness=0.45)
    white = materials.white_paint()
    metal = materials.dark_metal()

    # ---- Bus ----
    shapes.box("bus", BUS, material=dark)
    # Silver insulation bands on the front and back faces.
    for side in (1, -1):
        shapes.box(f"insulation_{'front' if side > 0 else 'back'}", (0.02, BUS[1] * 0.9, BUS[2] * 0.85),
                   location=(side * (BUS[0] / 2 + 0.01), 0, 0), material=silver)

    # ---- Earth-facing side (-Z) ----
    bottom = -BUS[2] / 2
    # Two flat phased-array antennas (customers) side by side along the bus.
    for side in (1, -1):
        shapes.box(f"user_array_{'fore' if side > 0 else 'aft'}", (0.85, 1.0, 0.06),
                   location=(side * 0.48, 0, bottom - 0.03), material=array)
    # Two small gateway dishes on posts, at the ends.
    for side in (1, -1):
        shapes.cylinder(f"gateway_post_{side}", 0.035, 0.2, location=(side * 0.85, 0, bottom - 0.16), material=metal,
                        segments=12)
        shapes.dish(f"gateway_dish_{side}", 0.18, 0.07, location=(side * 0.85, 0, bottom - 0.3),
                    rotation=(180, 0, 0), material=white, segments=24)

    # ---- Zenith side (+Z): optical inter-satellite link terminal ----
    top = BUS[2] / 2
    shapes.cylinder("laser_terminal_base", 0.16, 0.14, location=(0.5, 0, top + 0.07), material=metal, segments=24)
    shapes.dish("laser_terminal", 0.12, 0.05, location=(0.5, 0, top + 0.17), material=white, segments=24)

    # ---- Solar wings (+Y and -Y) ----
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        yoke_start = BUS[1] / 2
        shapes.cylinder(f"yoke_{name}", 0.03, YOKE_LENGTH,
                        location=(0, side * (yoke_start + YOKE_LENGTH / 2), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(PANELS_PER_WING):
            center_y = yoke_start + YOKE_LENGTH + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, 0), material=materials.solar_cell())


# Center of mass: middle of the bus (wings and antennas roughly balanced).
lib.run("kuiper", build, center_of_mass=(0, 0, 0))
