"""Generic CubeSat (3U) for small payloads without a specific model (< 25 kg).

10 x 10 x 34 cm body with body-mounted cells and two deployed solar panels.
Satellite axes: -Z faces Earth, panels along +/-Y, +X along travel.

    blender --background --python models/build_generic_cubesat.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

def build():
    frame = materials.aluminum()
    cells = materials.solar_cell()
    shapes.box("body", (0.1, 0.1, 0.34), material=frame)
    for side in (1, -1):
        shapes.box(f"body_cells_{side}", (0.002, 0.09, 0.32), location=(side * 0.051, 0, 0), material=cells)
        shapes.panel(f"wing_{side}", 0.1, 0.3, thickness=0.004, location=(0, side * 0.2, 0.1), material=cells)
    shapes.cylinder("antenna", 0.003, 0.25, location=(0.03, 0.03, -0.29), material=frame, segments=8)


lib.run("generic_cubesat", build, center_of_mass=(0, 0, 0))
