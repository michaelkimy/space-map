"""Generic debris fragment B: a bent strut with a scrap of solar panel and
a small chunk (~1.5 m). Fragments tumble on the globe (no fixed attitude).

    blender --background --python models/build_generic_debris_b.py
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
    cells = materials.solar_cell()
    cells.use_backface_culling = False
    shapes.box("strut_a", (0.9, 0.06, 0.06), location=(-0.35, 0, 0), rotation=(0, 0, 12), material=materials.aluminum())
    shapes.box("strut_b", (0.6, 0.06, 0.06), location=(0.38, 0.12, 0.05), rotation=(0, 18, -25), material=materials.aluminum())
    crumpled_sheet("panel_scrap", 0.6, 0.5, 0.04, seed=23, material=cells, location=(0.45, 0.35, 0.1), rotation=(20, 10, 30))
    shapes.box("chunk", (0.22, 0.18, 0.15), location=(-0.75, -0.08, -0.02), rotation=(15, 30, 5), material=materials.dark_metal())


lib.run("generic_debris_b", build)
