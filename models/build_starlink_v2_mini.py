"""Starlink v2 Mini satellite (SpaceX).

Approximate, from public figures and reference photos:
- flat chassis ~4.1 x 2.7 m, ~0.35 m thick
- two solar arrays, ~116 m^2 in total, ~30 m tip to tip
- Earth-facing side covered by flat phased-array antennas
- laser terminals at the edges for satellite-to-satellite links

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar arrays along +/-Y, +X in the direction of travel.

    blender --background --python models/build_starlink_v2_mini.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (4.1, 2.7, 0.35)  # x (travel), y (array axis), z (Earth-facing thickness)
ARRAY_LENGTH = 13.5  # each wing, along Y
ARRAY_WIDTH = 4.1  # across, along X (13.5 x 4.1 x 2 = ~111 m^2 + spine)
ARRAY_SEGMENTS = 6
SEGMENT_GAP = 0.05
BOOM_LENGTH = 0.8


def build():
    silver = materials.silver_foil()
    dark = materials.dark_metal()
    antenna = materials.color("phased_array", (0.55, 0.56, 0.58), roughness=0.6)
    cells = materials.solar_cell()

    # ---- Chassis ----
    shapes.box("chassis", BUS, material=silver)
    # Anti-Earth side (+Z): dark cover.
    shapes.box("top_cover", (BUS[0] * 0.96, BUS[1] * 0.96, 0.02), location=(0, 0, BUS[2] / 2 + 0.01), material=dark)

    # ---- Earth-facing phased-array antennas (-Z): a 2 x 2 grid of panels ----
    tile = (BUS[0] / 2 - 0.15, BUS[1] / 2 - 0.15, 0.04)
    for ix, x in enumerate((-BUS[0] / 4, BUS[0] / 4)):
        for iy, y in enumerate((-BUS[1] / 4, BUS[1] / 4)):
            shapes.box(f"antenna_{ix}{iy}", tile, location=(x, y, -BUS[2] / 2 - 0.02), material=antenna)

    # ---- Laser terminals: short cylinders on the front and back edges ----
    for i, x in enumerate((BUS[0] / 2 + 0.12, -BUS[0] / 2 - 0.12)):
        shapes.cylinder(f"laser_terminal_{i}", 0.12, 0.24, location=(x, 0.6, 0), rotation=(0, 90, 0),
                        material=dark, segments=16)
    shapes.cylinder("laser_terminal_2", 0.12, 0.24, location=(BUS[0] / 2 + 0.12, -0.6, 0), rotation=(0, 90, 0),
                    material=dark, segments=16)

    # ---- Solar arrays (+Y and -Y) ----
    segment_length = (ARRAY_LENGTH - SEGMENT_GAP * (ARRAY_SEGMENTS - 1)) / ARRAY_SEGMENTS
    for side in (1, -1):
        name = "plus_y" if side > 0 else "minus_y"
        start = BUS[1] / 2
        shapes.box(f"boom_{name}", (0.12, BOOM_LENGTH, 0.12),
                   location=(0, side * (start + BOOM_LENGTH / 2), 0), material=dark)
        array_start = start + BOOM_LENGTH
        # Spine along the middle of the wing, holding the segments.
        shapes.box(f"spine_{name}", (0.1, ARRAY_LENGTH, 0.1),
                   location=(0, side * (array_start + ARRAY_LENGTH / 2), 0.06), material=dark)
        for i in range(ARRAY_SEGMENTS):
            center = array_start + segment_length / 2 + i * (segment_length + SEGMENT_GAP)
            shapes.panel(f"array_{name}_{i}", ARRAY_WIDTH, segment_length, thickness=0.04,
                         location=(0, side * center, 0), material=cells)


lib.run("starlink_v2_mini", build, center_of_mass=(0, 0, 0))
