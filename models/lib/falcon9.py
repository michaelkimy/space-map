"""Falcon 9 first stage, shared by the full stack (build_falcon9.py) and the
booster on its own (build_falcon9_s1.py).

Approximate, from published dimensions (SpaceX Falcon User's Guide):
3.66 m diameter; first stage ~41 m (white, black interstage on top), nine
Merlin engines under the octaweb, four grid fins and four landing legs
(stowed). Built from z = 0 (engine exits) up to the top of the interstage
at z = 45.5. Rocket axes: long axis Z, engines at -Z.
"""

import math

from . import materials, shapes

RADIUS = 3.66 / 2
SMOOTH = 64
TOP_Z = 45.5  # top of the interstage


def first_stage():
    white = materials.white_paint()
    black = materials.color("f9_black", (0.03, 0.03, 0.035), roughness=0.5)
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()

    # Nine Merlin engines: one in the middle, eight around it.
    for k in range(9):
        if k == 0:
            x = y = 0.0
        else:
            angle = 2 * math.pi * (k - 1) / 8
            x, y = 1.2 * math.cos(angle), 1.2 * math.sin(angle)
        shapes.bell_nozzle(f"merlin_{k}", 0.15, 0.45, 1.0, location=(x, y, 0.5), material=nozzle, segments=24)
    shapes.cylinder("octaweb", RADIUS, 1.0, location=(0, 0, 1.5), material=metal, segments=SMOOTH)
    shapes.cylinder("first_stage", RADIUS, 37.0, location=(0, 0, 20.5), material=white, segments=SMOOTH)
    # Stowed landing legs: four dark strips along the bottom of the stage.
    for k in range(4):
        angle = math.pi / 4 + k * math.pi / 2
        shapes.box(f"leg_{k}", (0.5, 0.25, 9.0),
                   location=(RADIUS * math.cos(angle), RADIUS * math.sin(angle), 6.5),
                   rotation=(0, 0, math.degrees(angle)), material=black)
    # Black interstage with four grid fins near its top.
    shapes.cylinder("interstage", RADIUS + 0.01, 6.5, location=(0, 0, 42.25), material=black, segments=SMOOTH)
    for k in range(4):
        angle = k * math.pi / 2
        shapes.box(f"grid_fin_{k}", (0.15, 1.2, 1.0),
                   location=((RADIUS + 0.35) * math.cos(angle), (RADIUS + 0.35) * math.sin(angle), 44.5),
                   rotation=(0, 0, math.degrees(angle)), material=metal)
