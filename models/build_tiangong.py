"""Tiangong, the Chinese space station (its T shape since late 2022).

Approximate, from published dimensions and reference photos:
- Tianhe core module, ~16.6 m: the spherical node at the front (where the
  others dock), a 2.8 m wide section, the 4.2 m wide living section, and
  the narrower aft resource module with a docking port
- the Wentian and Mengtian laboratory modules, ~17.9 m long and 4.2 m
  wide, one on each side of the node
- each lab's two large solar wings, at its outer end (~55 m tip to tip
  across both labs' wings here; the real arrays rotate to follow the Sun)
Visiting spacecraft (Shenzhou, Tianzhou) are left out: they come and go.

Axes (shared convention, see CLAUDE.md): -Z faces Earth, +X in the
direction of travel (Tianhe's long axis, node forward), the labs along
+/-Y.

    blender --background --python models/build_tiangong.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

SMOOTH = 48
NODE_X = 8.0  # node sphere center, along +X from Tianhe's aft end
LAB_LENGTH = 17.9
LAB_RADIUS = 2.1
WING = (26.0, 4.2, 0.05)  # length (x), width (y), thickness (z)


def build():
    white = materials.white_paint()
    metal = materials.dark_metal()
    grey = materials.color("tiangong_grey", (0.55, 0.55, 0.55), roughness=0.6)

    # ---- Tianhe core module, along X (aft end at x = -8.6) ----
    # Aft resource module with the docking port.
    shapes.cylinder("tianhe_aft", 1.45, 4.0, location=(-6.6, 0, 0), rotation=(0, 90, 0), material=grey, segments=SMOOTH)
    shapes.cylinder("tianhe_aft_port", 0.6, 0.6, location=(-8.9, 0, 0), rotation=(0, 90, 0), material=metal, segments=24)
    # Large living section (4.2 m) and the cone up to the small section.
    shapes.cylinder("tianhe_large", 2.1, 5.6, location=(-1.8, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    shapes.cone("tianhe_taper", 2.1, 1.4, 1.2, location=(1.6, 0, 0), rotation=(0, 90, 0), material=white,
                segments=SMOOTH, cap_ends=True)
    # Small section (2.8 m) up to the node.
    shapes.cylinder("tianhe_small", 1.4, 3.6, location=(4.0, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    # Node: a sphere-like hub (lathe profile) with a forward docking port.
    profile = [(0.01, -1.4), (0.9, -1.1), (1.35, -0.4), (1.4, 0.0), (1.35, 0.4), (0.9, 1.1), (0.01, 1.4)]
    shapes.lathe("node", profile, location=(NODE_X, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    shapes.cylinder("node_forward_port", 0.6, 0.6, location=(NODE_X + 1.6, 0, 0), rotation=(0, 90, 0), material=metal,
                    segments=24)

    # ---- Wentian (+Y) and Mengtian (-Y) laboratory modules ----
    for side, name in ((1, "wentian"), (-1, "mengtian")):
        center_y = side * (1.4 + LAB_LENGTH / 2)
        shapes.cylinder(name, LAB_RADIUS, LAB_LENGTH, location=(NODE_X, center_y, 0), rotation=(90, 0, 0),
                        material=white, segments=SMOOTH)
        # Grey radiator band around the middle.
        shapes.cylinder(f"{name}_band", LAB_RADIUS + 0.03, 3.0, location=(NODE_X, center_y, 0), rotation=(90, 0, 0),
                        material=grey, segments=SMOOTH)
        # Two big solar wings at the outer end, one forward, one aft.
        tip_y = side * (1.4 + LAB_LENGTH - 1.5)
        shapes.cylinder(f"{name}_array_mast", 0.12, 2.4, location=(NODE_X, tip_y, 0), rotation=(0, 90, 0),
                        material=metal, segments=12)
        for fore in (1, -1):
            shapes.box(f"{name}_wing_{'fore' if fore > 0 else 'aft'}", WING,
                       location=(NODE_X + fore * (1.2 + WING[0] / 2), tip_y, 0), material=materials.solar_cell())


# Center of mass: near the node (the two heavy labs balance each other
# across it), a little aft toward Tianhe's bulk.
lib.run("tiangong", build, center_of_mass=(NODE_X - 2.0, 0, 0))
