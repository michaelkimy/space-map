"""International Space Station, from NASA 3D Resources ("ISS (D) (IGOAL)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

The source is a detailed training model (2.7 million triangles, 110
textures, 96 MB). To fit the ~2 MB budget while keeping the shape you
recognize from a distance:
  1. remove the small detail meshes (bolts, handrails: names with
     "Details"/"Misc") and small external payloads and robot arms
  2. keep only color textures, shrunk to 256 px (JPEG on export)
  3. decimate what's left to ~120k triangles
  4. scale to the real truss length, 109 m

Axes match the satellite convention: modules along X (direction of
travel), truss along Y, Z up (away from Earth).

    blender --background --python models/build_iss.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402

SOURCE_URL = (
    "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/"
    "International%20Space%20Station%20(ISS)%20(D)%20(IGOAL)/International%20Space%20Station%20(ISS).glb"
)
TRUSS_LENGTH_M = 109.0
TARGET_TRIANGLES = 120_000

# Small parts that are invisible at the scale of the whole station.
SMALL_PART_PREFIXES = ("Payload_", "GITAI", "STP-H", "SPDM", "AWE", "m-NLP", "ColKa", "SAGE")


def is_small_part(name):
    lowered = name.lower()
    return "detail" in lowered or "misc" in lowered or name.startswith(SMALL_PART_PREFIXES)


def build():
    path = sources.download(SOURCE_URL, "nasa_iss_d.glb")
    sources.import_glb(path)
    print(f"[iss] source: {sources.triangles():,} triangles")
    sources.remove_objects(is_small_part)
    # All opaque: the source's transparent cut-outs made the solar arrays
    # render patchy, and the radiators look the same either way (they're
    # dark under our thumbnail lighting even in the untouched source).
    sources.color_textures_only(max_px=256)
    sources.limit_textures(256)  # also catch textures behind intermediate nodes
    sources.decimate_to(TARGET_TRIANGLES)
    factor = sources.scale_to_length(TRUSS_LENGTH_M, axis="y")
    print(f"[iss] scaled by {factor:.3f} to a {TRUSS_LENGTH_M} m truss")


lib.run("iss", build, image_format="JPEG")
