"""SpaceX autonomous droneship (generic: Of Course I Still Love You, A
Shortfall of Gravitas and Just Read the Instructions look alike), where
boosters land in launch replays.

Approximate, from public photos and published size: deck ~91 x 52 m, a
dark deck with a white landing ring and X, a low hull below, and tall
blast walls along the two short ends. Long side along X.

Layout (Blender, Z up): z = 0 is the deck surface (where the booster's
feet stand), hull below.

    blender --background --python models/build_droneship.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

LENGTH, WIDTH = 91.0, 52.0
HULL_DEPTH = 6.0


def build():
    hull = materials.color("droneship_hull", (0.05, 0.05, 0.06), roughness=0.7)
    deck = materials.color("droneship_deck", (0.16, 0.16, 0.17), roughness=0.85)
    white = materials.white_paint()
    wall = materials.color("droneship_wall", (0.35, 0.35, 0.36), roughness=0.6)

    shapes.box("hull", (LENGTH, WIDTH, HULL_DEPTH), location=(0, 0, -HULL_DEPTH / 2 - 0.05), material=hull)
    shapes.box("deck", (LENGTH - 1, WIDTH - 1, 0.1), location=(0, 0, -0.05), material=deck)

    # Landing target: a white ring with an X inside (thin, just above the deck).
    shapes.cylinder("ring_outer", 13.0, 0.04, location=(0, 0, 0.02), material=white, segments=64)
    shapes.cylinder("ring_inner", 12.0, 0.06, location=(0, 0, 0.03), material=deck, segments=64)
    for k in (45, -45):
        shapes.box(f"x_{k}", (22.0, 1.4, 0.08), location=(0, 0, 0.04), rotation=(0, 0, k), material=white)

    # Blast walls along the two short ends, and low bulwarks along the sides.
    for sign in (-1, 1):
        shapes.box(f"blast_wall_{sign}", (2.0, WIDTH - 6, 7.0), location=(sign * (LENGTH / 2 - 2.5), 0, 3.5), material=wall)
        shapes.box(f"bulwark_{sign}", (LENGTH - 8, 0.6, 1.2), location=(0, sign * (WIDTH / 2 - 0.4), 0.6), material=wall)
    # Thruster pods at the four corners (the ship holds position with them).
    for sx in (-1, 1):
        for sy in (-1, 1):
            shapes.box(f"thruster_{sx}_{sy}", (6.0, 5.0, 2.5),
                       location=(sx * (LENGTH / 2 - 7), sy * (WIDTH / 2 - 4), 1.25), material=wall)


# Pivot on the deck at the landing target, so the booster lands at the
# droneship's position exactly.
lib.run("droneship", build, center_of_mass=(0, 0, 0))
