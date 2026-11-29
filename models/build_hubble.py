"""Hubble Space Telescope, from NASA 3D Resources ("Hubble Space Telescope (A)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

The source model uses arbitrary units, so it's scaled to Hubble's real
length of 13.2 m (diameter 4.2 m). Its long axis is Z with the aperture
(the open end) at +Z; Hubble points at the sky, not at Earth, so the
satellite "-Z faces Earth" convention doesn't apply.

    blender --background --python models/build_hubble.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402

SOURCE_URL = (
    "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/"
    "Hubble%20Space%20Telescope%20(A)/Hubble%20Space%20Telescope%20(A).glb"
)
LENGTH_M = 13.2


def build():
    path = sources.download(SOURCE_URL, "nasa_hubble_a.glb")
    sources.import_glb(path)
    factor = sources.scale_to_length(LENGTH_M, axis="z")
    print(f"[hubble] scaled by {factor:.5f} to {LENGTH_M} m")
    sources.limit_textures(2048)


# Center of mass: middle of the bounding box is a fair estimate for Hubble.
# JPEG textures: 0.33 MB instead of 1.61 MB with the source PNGs.
lib.run("hubble", build, image_format="JPEG")
