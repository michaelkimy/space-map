"""Generic navigation satellite (MEO: GPS / Galileo / GLONASS / BeiDou class)
for MEO payloads without a specific model.

~1.6 x 1.6 x 2.4 m bus, two 3-panel solar wings (~13 m span), an
Earth-facing antenna array.
Satellite axes: -Z faces Earth, wings along +/-Y, +X along travel.

    blender --background --python models/build_generic_navsat.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

def build():
    shapes.box("bus", (1.6, 1.6, 2.4), material=materials.silver_foil())
    shapes.box("antenna_panel", (1.3, 1.3, 0.12), location=(0, 0, -1.26), material=materials.white_paint())
    for k in range(9):
        x, y = (k % 3 - 1) * 0.38, (k // 3 - 1) * 0.38
        shapes.cylinder(f"element_{k}", 0.06, 0.3, location=(x, y, -1.47), material=materials.white_paint(), segments=10)
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.04, 0.8, location=(0, side * 1.2, 0), rotation=(90, 0, 0),
                        material=materials.dark_metal(), segments=8)
        for k in range(3):
            shapes.panel(f"wing_{side}_{k}", 1.5, 1.6, thickness=0.04,
                         location=(0, side * (1.6 + 0.8 + k * 1.65), 0), material=materials.solar_cell())


lib.run("generic_navsat", build, center_of_mass=(0, 0, 0))
