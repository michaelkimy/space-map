"""Generic geostationary communications satellite (Boeing 702 / SSL 1300
class) for GEO and HEO payloads without a specific model.

~2.4 x 2.4 x 4 m bus in gold insulation, two 4-panel solar wings (~26 m
span), two large deployable reflectors and an Earth-deck antenna.
Satellite axes: -Z faces Earth, wings along +/-Y (north-south in GEO),
+X along travel.

    blender --background --python models/build_generic_comsat.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

def build():
    gold = materials.gold_foil()
    white = materials.white_paint()
    shapes.box("bus", (2.4, 2.4, 4.0), material=gold)
    for side in (1, -1):
        shapes.box(f"radiator_{side}", (0.03, 2.2, 3.4), location=(0, side * 1.215, 0), rotation=(0, 0, 90),
                   material=materials.silver_foil())
        # Wings on the north/south faces, four panels each.
        shapes.cylinder(f"yoke_{side}", 0.05, 1.5, location=(0, side * 1.95, 0), rotation=(90, 0, 0),
                        material=materials.dark_metal(), segments=8)
        for k in range(4):
            shapes.panel(f"wing_{side}_{k}", 2.2, 2.6, thickness=0.04,
                         location=(0, side * (2.7 + 1.3 + k * 2.65), 0), material=materials.solar_cell())
        # Large reflectors on the east/west faces, angled toward Earth.
        shapes.dish(f"reflector_{side}", 1.3, 0.35, location=(side * 2.2, 0, -0.8), rotation=(0, side * -120, 0),
                    material=white, segments=40)
    shapes.dish("earth_deck_antenna", 0.6, 0.2, location=(0.6, 0, -2.15), rotation=(180, 0, 0), material=white)


lib.run("generic_comsat", build, center_of_mass=(0, 0, 0))
