"""Tianzhou cargo spacecraft (supplies Tiangong).

Approximate, from published figures (~10.6 m long, 3.35 m wide, solar
wings ~15 m tip to tip) and reference photos:
- cargo module at the front, 3.35 m wide, with the docking port
- narrower propulsion module at the back with the engines
- two solar wings of three panels on the propulsion module

Axes (shared convention, see CLAUDE.md): +X in the direction of travel
(front: the docking port), solar wings along +/-Y, -Z toward Earth.

    blender --background --python models/build_tianzhou.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

SMOOTH = 48


def build():
    white = materials.white_paint()
    grey = materials.color("tianzhou_grey", (0.55, 0.55, 0.55), roughness=0.6)
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()

    # Propulsion module (x = 0 .. 3.6), 2.8 m wide, engines at the back.
    shapes.cylinder("propulsion_module", 1.4, 3.6, location=(1.8, 0, 0), rotation=(0, 90, 0), material=grey, segments=SMOOTH)
    for k, (y, z) in enumerate([(0.5, 0.5), (-0.5, 0.5), (0.5, -0.5), (-0.5, -0.5)]):
        shapes.bell_nozzle(f"engine_{k}", 0.08, 0.22, 0.45, location=(-0.2, y, z), rotation=(0, -90, 0),
                           material=nozzle, segments=16)
    # Taper up to the cargo module.
    shapes.cone("taper", 1.4, 1.675, 0.6, location=(3.9, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH,
                cap_ends=True)
    # Cargo module (x = 4.2 .. 10.2), 3.35 m wide, rounded front with the docking port.
    shapes.cylinder("cargo_module", 1.675, 5.4, location=(6.9, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    shapes.cone("cargo_front", 1.675, 0.7, 0.6, location=(9.9, 0, 0), rotation=(0, 90, 0), material=white,
                segments=SMOOTH, cap_ends=True)
    shapes.cylinder("docking_port", 0.5, 0.4, location=(10.4, 0, 0), rotation=(0, 90, 0), material=metal, segments=24)

    # Two solar wings of three panels on the propulsion module.
    panel_len, panel_w = 2.0, 1.6  # along the wing (y), across (x)
    for side in (1, -1):
        shapes.cylinder(f"wing_yoke_{side}", 0.04, 0.5, location=(1.8, side * 1.65, 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(3):
            y = 1.9 + panel_len / 2 + i * (panel_len + 0.04)
            shapes.box(f"wing_{'plus' if side > 0 else 'minus'}_y_{i}", (panel_w, panel_len, 0.04),
                       location=(1.8, side * y, 0), material=materials.solar_cell())


# Center of mass: roughly mid-length (full cargo module forward, propellant aft).
lib.run("tianzhou", build, center_of_mass=(5.0, 0, 0))
