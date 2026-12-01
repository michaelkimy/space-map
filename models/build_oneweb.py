"""OneWeb satellite (first generation, built by Airbus OneWeb Satellites).

Approximate, from public descriptions and reference photos (dimensions are
estimates; the operator publishes few):
- small box-shaped bus, ~1.0 x 1.0 x 1.3 m, ~150 kg, silver and dark
  insulation
- two solar wings, each two panels, about 5.5 m tip to tip
- on the Earth-facing side: two large Ku-band user antennas (wide, shallow
  horn-like blocks) and two small steerable Ka-band gateway dishes
- an electric (plasma) thruster on the back

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_oneweb.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (1.0, 1.0, 1.3)  # x, y, z in meters
PANEL = (0.04, 1.0, 0.95)  # thickness (x), length along the wing (y), width (z)
PANELS_PER_WING = 2
PANEL_GAP = 0.04
YOKE_LENGTH = 0.25  # short arm from the bus to the first panel


def build():
    silver = materials.silver_foil()
    dark = materials.color("oneweb_dark", (0.06, 0.06, 0.07), roughness=0.6)
    white = materials.white_paint()
    metal = materials.dark_metal()

    # ---- Bus ----
    shapes.box("bus", BUS, material=silver)
    # Dark radiator panels on the front and back faces.
    for side in (1, -1):
        shapes.box(f"radiator_{'front' if side > 0 else 'back'}", (0.02, BUS[1] * 0.8, BUS[2] * 0.7),
                   location=(side * (BUS[0] / 2 + 0.01), 0, 0.05), material=dark)

    # ---- Earth-facing side (-Z) ----
    bottom = -BUS[2] / 2
    # Two Ku-band user antennas: wide, shallow blocks splayed slightly
    # forward and back (each covers part of the ground below).
    for side, tilt in ((1, 12), (-1, -12)):
        shapes.box(f"ku_antenna_{'fore' if side > 0 else 'aft'}", (0.42, 0.85, 0.22),
                   location=(side * 0.24, 0, bottom - 0.12), rotation=(0, tilt, 0), material=white)
    # Two Ka-band gateway dishes on short posts, near the wing sides.
    for side in (1, -1):
        shapes.cylinder(f"ka_post_{side}", 0.03, 0.18, location=(0, side * 0.38, bottom - 0.09), material=metal,
                        segments=12)
        shapes.dish(f"ka_dish_{side}", 0.14, 0.06, location=(0, side * 0.38, bottom - 0.2),
                    rotation=(180, 0, 0), material=white, segments=24)

    # ---- Plasma thruster on the back (-X) ----
    shapes.cylinder("thruster", 0.07, 0.12, location=(-BUS[0] / 2 - 0.06, 0, -0.2), rotation=(0, 90, 0),
                    material=metal, segments=16)

    # ---- Solar wings (+Y and -Y) ----
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        yoke_start = BUS[1] / 2
        shapes.cylinder(f"yoke_{name}", 0.025, YOKE_LENGTH,
                        location=(0, side * (yoke_start + YOKE_LENGTH / 2), 0.2), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(PANELS_PER_WING):
            center_y = yoke_start + YOKE_LENGTH + PANEL[1] / 2 + i * (PANEL[1] + PANEL_GAP)
            shapes.box(f"panel_{name}_{i}", PANEL, location=(0, side * center_y, 0.2), material=materials.solar_cell())


# Center of mass: middle of the bus (the wings and antennas are light and
# roughly balanced around it).
lib.run("oneweb", build, center_of_mass=(0, 0, 0))
