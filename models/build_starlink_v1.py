"""Starlink v1.0 / v1.5 satellite (SpaceX). One model for both versions:
they share the flat-panel design and single solar array (v1.5 added laser
links, too small to matter at this scale).

Approximate, from public figures and reference photos:
- flat chassis ~3.2 x 1.6 m, ~0.2 m thick
- one solar array ~8.1 x 2.8 m, extending to one side on a short boom
- four flat phased-array antennas on the Earth-facing side

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth, the
solar array along +Y, +X in the direction of travel.

    blender --background --python models/build_starlink_v1.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

BUS = (3.2, 1.6, 0.2)  # x (travel), y (array side), z (Earth-facing thickness)
ARRAY = (2.8, 8.1)  # width (x), length (y)
ARRAY_SEGMENTS = 4
SEGMENT_GAP = 0.04
BOOM_LENGTH = 0.5


def build():
    silver = materials.silver_foil()
    dark = materials.dark_metal()
    antenna = materials.color("phased_array", (0.55, 0.56, 0.58), roughness=0.6)

    shapes.box("chassis", BUS, material=silver)
    shapes.box("top_cover", (BUS[0] * 0.96, BUS[1] * 0.94, 0.02), location=(0, 0, BUS[2] / 2 + 0.01), material=dark)

    # Four phased-array antennas in a row on the Earth-facing side.
    tile_x = BUS[0] / 4 - 0.08
    for i in range(4):
        x = -BUS[0] / 2 + BUS[0] / 8 + i * BUS[0] / 4
        shapes.box(f"antenna_{i}", (tile_x, BUS[1] - 0.15, 0.03), location=(x, 0, -BUS[2] / 2 - 0.015), material=antenna)

    # Single solar array on the +Y side.
    start = BUS[1] / 2
    shapes.box("boom", (0.1, BOOM_LENGTH, 0.1), location=(0, start + BOOM_LENGTH / 2, 0), material=dark)
    array_start = start + BOOM_LENGTH
    segment = (ARRAY[1] - SEGMENT_GAP * (ARRAY_SEGMENTS - 1)) / ARRAY_SEGMENTS
    for i in range(ARRAY_SEGMENTS):
        center = array_start + segment / 2 + i * (segment + SEGMENT_GAP)
        shapes.panel(f"array_{i}", ARRAY[0], segment, thickness=0.03, location=(0, center, 0),
                     material=materials.solar_cell())


# Center of mass: the chassis holds nearly all the mass, so its middle,
# not the middle of the lopsided bounding box (which the array stretches).
lib.run("starlink_v1", build, center_of_mass=(0, 0, 0))
