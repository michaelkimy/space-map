"""Falcon 9 Block 5, full stack (for launch replays).

Approximate, from published dimensions (SpaceX Falcon User's Guide):
- 3.66 m diameter, ~70 m tall with the payload fairing
- first stage ~41 m (white, black interstage on top), nine Merlin engines
  under the octaweb, four grid fins and four landing legs (stowed)
- second stage ~12.6 m inside/under the interstage, fairing 5.2 m wide
  and 13.1 m tall

Rocket axes (shared convention, see CLAUDE.md): long axis Z, engines at -Z.

    blender --background --python models/build_falcon9.py
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

RADIUS = 3.66 / 2
FAIRING_RADIUS = 5.2 / 2
SMOOTH = 64


def build():
    white = materials.white_paint()
    black = materials.color("f9_black", (0.03, 0.03, 0.035), roughness=0.5)
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()

    # ---- First stage: z = 0 (engine exits) to ~41 m ----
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

    # ---- Second stage (visible part above the interstage) ----
    shapes.cylinder("second_stage", RADIUS, 9.0, location=(0, 0, 50.0), material=white, segments=SMOOTH)

    # ---- Payload fairing: cylinder + ogive nose (a lathe profile) ----
    base = 54.5
    shapes.cone("fairing_adapter", RADIUS, FAIRING_RADIUS, 1.0, location=(0, 0, base + 0.5), material=white,
                segments=SMOOTH, cap_ends=True)
    shapes.cylinder("fairing_body", FAIRING_RADIUS, 6.0, location=(0, 0, base + 4.0), material=white, segments=SMOOTH)
    nose_length = 6.1
    profile = []
    for i in range(13):
        t = i / 12  # 0 at the base of the nose, 1 at the tip
        radius = FAIRING_RADIUS * math.cos(t * math.pi / 2) ** 0.75
        profile.append((max(radius, 0.05), t * nose_length))
    shapes.lathe("fairing_nose", profile, location=(0, 0, base + 7.0), material=white, segments=SMOOTH)


# Fueled-but-whatever: the replay just needs a sensible pivot. Center of
# mass of a fueled Falcon 9 sits around a third of the way up.
lib.run("falcon9", build, center_of_mass=(0, 0, 24.0))
