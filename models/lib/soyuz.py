"""Soyuz MS and Progress MS parts, shared by build_soyuz.py and
build_progress.py (both use the same service module and solar wings).

Approximate, from published figures (Soyuz MS ~7.5 m long, up to 2.7 m
wide, wings ~10.7 m tip to tip) and reference photos. Built along X,
front (docking end) at +X.
"""

from . import materials, shapes

SMOOTH = 48


def service_module(x0, name="service_module"):
    """Instrument and propulsion section from x0 (engine end) forward, with
    two solar wings along +/-Y. Returns its front x."""
    green = materials.color("soyuz_green", (0.32, 0.36, 0.3), roughness=0.75)  # the familiar olive insulation
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()
    length = 2.95
    # Wider aft (propulsion), narrower forward (instruments): a lathe profile.
    profile = [(1.36, 0.0), (1.36, 1.3), (1.1, 1.6), (1.1, length)]
    shapes.lathe(name, profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=green, segments=SMOOTH)
    shapes.bell_nozzle(f"{name}_engine", 0.1, 0.3, 0.5, location=(x0 - 0.25, 0, 0), rotation=(0, -90, 0),
                       material=nozzle, segments=24)
    # Two wings of four panels each, ~10.7 m tip to tip.
    panel_len, panel_w = 0.9, 1.2
    for side in (1, -1):
        shapes.cylinder(f"{name}_wing_yoke_{side}", 0.035, 0.3, location=(x0 + 0.7, side * 1.5, 0), rotation=(90, 0, 0),
                        material=metal, segments=12)
        for i in range(4):
            y = 1.65 + panel_len / 2 + i * (panel_len + 0.03)
            shapes.box(f"{name}_wing_{'plus' if side > 0 else 'minus'}_y_{i}", (panel_w, panel_len, 0.03),
                       location=(x0 + 0.7, side * y, 0), material=materials.solar_cell())
    return x0 + length


def descent_module(x0):
    """Soyuz's bell-shaped crew capsule from x0 (heat shield) forward."""
    green = materials.color("soyuz_green", (0.32, 0.36, 0.3), roughness=0.75)
    profile = [(0.01, 0.0), (1.08, 0.05), (1.08, 0.3), (0.95, 1.0), (0.65, 1.8), (0.45, 2.1)]
    shapes.lathe("descent_module", profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=green, segments=SMOOTH)
    return x0 + 2.1


def refueling_module(x0):
    """Progress's tanks section (in place of the capsule) from x0 forward."""
    white = materials.white_paint()
    profile = [(1.08, 0.0), (1.08, 0.4), (0.95, 1.4), (0.75, 1.9)]
    shapes.lathe("refueling_module", profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=white, segments=SMOOTH)
    return x0 + 1.9


def front_module(x0, name):
    """The rounded front module (Soyuz's orbital module, Progress's cargo
    module) from x0 forward, with the docking probe. Returns its front x."""
    green = materials.color("soyuz_green", (0.32, 0.36, 0.3), roughness=0.75)
    metal = materials.dark_metal()
    length, radius = 2.6, 1.13
    profile = [(0.55, 0.0), (0.95, 0.2), (radius, 0.7), (radius, length - 0.8), (0.85, length - 0.2), (0.45, length)]
    shapes.lathe(name, profile, location=(x0, 0, 0), rotation=(0, 90, 0), material=green, segments=SMOOTH)
    shapes.cylinder(f"{name}_docking_probe", 0.35, 0.3, location=(x0 + length + 0.15, 0, 0), rotation=(0, 90, 0),
                    material=metal, segments=24)
    return x0 + length + 0.3
