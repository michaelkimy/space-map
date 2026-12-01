"""Aura (NASA Earth Observing System), from NASA 3D Resources ("Aura (A)").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

Scaled to Aura's published deployed span, 17.37 m along Y.

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_aura.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Aura (A)/Aura (A).glb",
        "nasa_aura_a.glb",
        length_m=17.37, axis="y",
    )


lib.run("aura", build, image_format="JPEG")
