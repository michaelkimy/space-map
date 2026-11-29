"""Falcon 9 second stage (Block 5), as left in orbit after a mission.

Built from published dimensions (approximate, simplified):
- body diameter 3.66 m, overall length ~12.6 m including the engine
- Merlin Vacuum (MVac) engine with its large radiatively cooled nozzle
  extension, ~3.2 m across at the exit
- white tanks, grey aft section, payload attach fitting on top

Layout (Blender, Z up): z = 0 at the nozzle exit, top of the stage at
z = 12.6. Sources: SpaceX Falcon User's Guide; public reference photos.

    blender --background --python models/build_falcon9_s2.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

RADIUS = 3.66 / 2  # body radius, m
SMOOTH = 64  # segments for the large round parts


def build():
    white = materials.white_paint()
    grey = materials.color("f9_grey", (0.22, 0.23, 0.25), roughness=0.5)
    metal = materials.dark_metal()
    nozzle = materials.engine_metal()

    # ---- Engine (bottom) ----
    # Nozzle extension: a bell, exit radius 1.6 m, 2.8 m long.
    shapes.bell_nozzle("mvac_nozzle", 0.42, 1.6, 2.8, location=(0, 0, 1.4), material=nozzle, segments=SMOOTH)
    # Combustion chamber + turbopump, a compact block above the nozzle.
    shapes.cylinder("mvac_chamber", 0.42, 0.5, location=(0, 0, 3.05), material=metal)
    shapes.box("mvac_turbopump", (0.5, 0.4, 0.5), location=(0.35, 0.0, 3.4), material=metal)
    # Turbine exhaust pipe running down beside the nozzle.
    shapes.cylinder("mvac_exhaust", 0.08, 1.2, location=(0.62, 0.0, 2.75), material=metal, segments=16)

    # ---- Aft section ----
    # Thrust structure / aft dome: narrows from the body down to the engine.
    shapes.cone("aft_dome", 0.95, RADIUS, 0.5, location=(0, 0, 3.85), material=grey, segments=SMOOTH, cap_ends=True)
    # Grey aft skirt at the bottom of the tanks.
    shapes.cylinder("aft_skirt", RADIUS + 0.01, 0.7, location=(0, 0, 4.45), material=grey, segments=SMOOTH)

    # ---- Tanks ----
    # Liquid oxygen (lower) and RP-1 fuel (upper) share one 3.66 m tube.
    shapes.cylinder("tanks", RADIUS, 7.3, location=(0, 0, 8.45), material=white, segments=SMOOTH)
    # Thin grey band at the common dome between the two tanks.
    shapes.cylinder("dome_band", RADIUS + 0.01, 0.12, location=(0, 0, 8.9), material=grey, segments=SMOOTH)

    # ---- Top ----
    # Forward dome and payload attach fitting (where the satellite sat).
    shapes.cone("forward_dome", RADIUS, 1.2, 0.35, location=(0, 0, 12.275), material=grey, segments=SMOOTH, cap_ends=True)
    shapes.cylinder("payload_adapter", 0.8, 0.15, location=(0, 0, 12.525), material=materials.aluminum())

    # Cold-gas attitude thruster pods, four around the top of the tanks.
    for i, (x, y) in enumerate([(1, 0), (0, 1), (-1, 0), (0, -1)]):
        shapes.box(f"thruster_pod_{i}", (0.25, 0.25, 0.35),
                   location=(x * (RADIUS + 0.1), y * (RADIUS + 0.1), 11.6), material=metal)


# Spent stage: most of the mass is the engine and tank structure, so the
# center of mass sits a little below the middle of the stage.
lib.run("falcon9_s2", build, center_of_mass=(0, 0, 5.8))
