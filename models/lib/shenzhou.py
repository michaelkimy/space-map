"""Shenzhou crew spacecraft parts, shared by build_shenzhou.py (the whole
spacecraft) and build_shenzhou_om.py (the orbital module on its own: it's
left in orbit when the crew returns, and stays a separate object).

Approximate, from published figures (total ~9.3 m, up to 2.8 m wide) and
reference photos. Built along X, front (orbital module, docking end) at +X:
- orbital module: ~2.8 m long, 2.25 m wide, rounded ends, docking port
- descent module: the bell-shaped capsule the crew returns in, ~2.5 m wide
- service module: 2.8 m wide cylinder with the engines and two solar wings
"""

from . import materials, shapes

SMOOTH = 48


def orbital_module(x0):
    """Orbital module from x0 (its back) forward: returns its front x."""
    white = materials.white_paint()
    metal = materials.dark_metal()
    length, radius = 2.8, 1.125
    # A lathe profile (radius, position along the axis): rounded both ends.
    profile = [(0.6, 0.0), (1.0, 0.15), (radius, 0.45), (radius, length - 0.5), (0.9, length - 0.15), (0.55, length)]
    shapes.lathe("orbital_module", profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    shapes.cylinder("docking_port", 0.5, 0.35, location=(x0 + length + 0.17, 0, 0), rotation=(0, 90, 0), material=metal,
                    segments=24)
    return x0 + length + 0.35


def descent_module(x0):
    """Bell-shaped capsule from x0 (heat shield) forward: returns its front x."""
    shield = materials.color("shenzhou_shield", (0.25, 0.2, 0.15), roughness=0.8)
    body = materials.color("shenzhou_capsule", (0.6, 0.6, 0.58), roughness=0.6)
    length = 2.1
    profile = [(0.01, 0.0), (1.25, 0.05), (1.25, 0.25), (1.05, 1.0), (0.75, 1.8), (0.5, length)]
    shapes.lathe("descent_module", profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=body, segments=SMOOTH)
    shapes.cylinder("heat_shield", 1.26, 0.08, location=(x0 + 0.02, 0, 0), rotation=(0, 90, 0), material=shield,
                    segments=SMOOTH)
    return x0 + length


def service_module(x0):
    """Service module from x0 (engine end) forward, with its two solar
    wings along +/-Y: returns its front x."""
    white = materials.white_paint()
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()
    length, radius = 2.9, 1.4
    shapes.cylinder("service_module", radius, length, location=(x0 + length / 2, 0, 0), rotation=(0, 90, 0),
                    material=white, segments=SMOOTH)
    shapes.cylinder("service_skirt", radius + 0.05, 0.3, location=(x0 + 0.15, 0, 0), rotation=(0, 90, 0), material=metal,
                    segments=SMOOTH)
    for k, (y, z) in enumerate([(0.45, 0.45), (-0.45, 0.45), (0.45, -0.45), (-0.45, -0.45)]):
        shapes.bell_nozzle(f"main_engine_{k}", 0.08, 0.22, 0.45, location=(x0 - 0.2, y, z), rotation=(0, -90, 0),
                           material=nozzle, segments=16)
    # Two wings of four panels, ~17 m tip to tip.
    panel = (0.04, 1.75, 1.9)  # thickness, length along the wing (Y), width (along X); panels lie flat
    for side in (1, -1):
        shapes.cylinder(f"wing_yoke_{side}", 0.04, 0.6, location=(x0 + 1.6, side * (radius + 0.3), 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(4):
            y = radius + 0.6 + panel[1] / 2 + i * (panel[1] + 0.04)
            shapes.box(f"wing_{'plus' if side > 0 else 'minus'}_y_{i}", (panel[2], panel[1], panel[0]),
                       location=(x0 + 1.6, side * y, 0), material=materials.solar_cell())
    return x0 + length
