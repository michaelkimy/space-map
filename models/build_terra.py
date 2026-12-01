"""Terra (NASA Earth Observing System), from NASA 3D Resources ("Terra").

Source: https://github.com/nasa/NASA-3D-Resources ("free and without
copyright"; NASA media usage guidelines apply). Credited in CREDITS.md.

The source's units make it about twice real size, so it's scaled by
the body: 7.1 m along X (Terra's 6.8 m bus plus instruments). That makes
the solar array ~5.2 x 9 m, matching Terra's real ~5 x 9 m array. Its
textures aren't in the repository, so it uses the source's plain
material colors. 117k triangles thinned to ~40k.

Satellite axes (shared convention, see CLAUDE.md): -Z faces Earth,
solar wings along +/-Y, +X in the direction of travel.

    blender --background --python models/build_terra.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import sources  # noqa: E402


def build():
    sources.nasa_model(
        "Terra/Terra.glb",
        "nasa_terra.glb",
        length_m=7.1, axis="x", max_triangles=40_000,
    )


lib.run("terra", build)
