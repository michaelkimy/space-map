"""Generic small satellite (Earth observation / small LEO bus, ~100-500 kg)
for low-orbit payloads without a specific model.

~1 x 1 x 1.2 m bus, two solar wings, camera barrel facing Earth.
Satellite axes: -Z faces Earth, wings along +/-Y, +X along travel.

    blender --background --python models/build_generic_smallsat.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

def build():
    shapes.box("bus", (1.0, 1.0, 1.2), material=materials.gold_foil())
    shapes.box("radiator", (0.02, 0.8, 0.9), location=(0.51, 0, 0.1), material=materials.silver_foil())
    shapes.cylinder("camera", 0.25, 0.45, location=(0, 0, -0.82), material=materials.dark_metal(), segments=32)
    for side in (1, -1):
        shapes.cylinder(f"boom_{side}", 0.03, 0.3, location=(0, side * 0.65, 0), rotation=(90, 0, 0),
                        material=materials.dark_metal(), segments=8)
        shapes.panel(f"wing_{side}", 1.0, 2.0, thickness=0.03, location=(0, side * 1.8, 0), material=materials.solar_cell())


lib.run("generic_smallsat", build, center_of_mass=(0, 0, 0))
