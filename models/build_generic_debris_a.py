"""Generic debris fragment A: a torn, crumpled piece of insulation-covered
panel (~1.2 m). Fragments tumble on the globe (no fixed attitude).

    blender --background --python models/build_generic_debris_a.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # lets us `import lib`

import lib  # noqa: E402
from lib import materials, shapes  # noqa: E402

import math  # noqa: E402
import random  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402


def crumpled_sheet(name, size_x, size_y, crumple, seed, material, location=(0, 0, 0), rotation=(0, 0, 0)):
    """A torn, bent sheet: a subdivided grid with random dents (fixed seed)."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=8, y_segments=6, size=0.5)
    for v in bm.verts:
        v.co.x *= size_x
        v.co.y *= size_y
        v.co.z += rng.uniform(-crumple, crumple) + 0.15 * size_x * math.sin(v.co.x * 3)
    # Tear off a corner so the outline isn't a clean rectangle.
    doomed = [v for v in bm.verts if v.co.x > size_x * 0.25 and v.co.y > size_y * 0.2]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rotation)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build():
    foil = materials.gold_foil()
    foil.use_backface_culling = False  # thin sheet: visible from both sides
    crumpled_sheet("panel", 1.2, 0.8, 0.06, seed=11, material=foil)
    shapes.box("frame_piece", (0.9, 0.04, 0.04), location=(-0.1, -0.38, 0.02), rotation=(0, 0, 4), material=materials.aluminum())


lib.run("generic_debris_a", build)
