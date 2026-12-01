"""GLONASS-M (Uragan-M) navigation satellite; the first-generation Uragan
satellites (many retired ones still in orbit) share the layout.

Approximate, from published figures (~1,400 kg; pressurized cylindrical
body ~2.35 m wide; solar wings ~7.2 m tip to tip) and reference photos:
- a pressurized cylinder with its axis pointing at Earth
- the navigation antenna array on the Earth-facing end: a ring of helix
  elements on a round deck
- two solar wings (they turn to follow the Sun)

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_glonass_m.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

SMOOTH = 48


def build():
    body = materials.color("glonass_body", (0.55, 0.55, 0.52), metallic=0.3, roughness=0.5)
    white = materials.white_paint()
    metal = materials.dark_metal()
    gold = materials.gold_foil()

    length, radius = 3.2, 1.175
    shapes.cylinder("body", radius, length, material=body, segments=SMOOTH)
    shapes.cylinder("top_dome", radius * 0.8, 0.3, location=(0, 0, length / 2 + 0.15), material=gold, segments=SMOOTH)
    # Navigation antenna deck and helix array (Earth-facing end).
    deck_z = -length / 2 - 0.08
    shapes.cylinder("antenna_deck", radius, 0.16, location=(0, 0, deck_z), material=white, segments=SMOOTH)
    for k in range(12):
        a = 2 * math.pi * k / 12
        shapes.cylinder(f"helix_{k}", 0.06, 0.5, location=(0.8 * math.cos(a), 0.8 * math.sin(a), deck_z - 0.33),
                        material=white, segments=10)
    shapes.cylinder("helix_center", 0.06, 0.5, location=(0, 0, deck_z - 0.33), material=white, segments=10)
    # Two solar wings of two panels, ~7.2 m tip to tip.
    for side in (1, -1):
        shapes.cylinder(f"yoke_{side}", 0.04, 0.35, location=(0, side * (radius + 0.17), 0.4), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(2):
            y = radius + 0.35 + 0.6 + i * 1.23
            shapes.box(f"panel_{'plus' if side > 0 else 'minus'}_y_{i}", (0.04, 1.2, 2.2), location=(0, side * y, 0.4),
                       material=materials.solar_cell())


lib.run("glonass_m", build, center_of_mass=(0, 0, 0))
