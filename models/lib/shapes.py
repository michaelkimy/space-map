"""Basic shapes, built with bmesh (Blender's mesh-editing API).

All sizes in meters; `location` is the shape's center; `rotation` is in
degrees (X, Y, Z). Blender is Z-up: +Z is "up" in every build script.
The glTF export converts to glTF's Y-up automatically.
"""

import math

import bmesh
import bpy


def _object(name, bm, material, location, rotation):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    if material:
        obj.data.materials.append(material)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rotation)
    return obj


def box(name, size, location=(0, 0, 0), rotation=(0, 0, 0), material=None):
    """Rectangular block, `size` = (x, y, z) edge lengths."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    return _object(name, bm, material, location, rotation)


def cylinder(name, radius, length, location=(0, 0, 0), rotation=(0, 0, 0), material=None, segments=32):
    """Closed cylinder along the local Z axis."""
    return cone(name, radius, radius, length, location, rotation, material, segments, cap_ends=True)


def cone(name, radius_bottom, radius_top, length, location=(0, 0, 0), rotation=(0, 0, 0), material=None,
         segments=32, cap_ends=False):
    """Cone or truncated cone along local Z (bottom at -length/2).

    Open-ended by default, e.g. for rocket nozzles; give it a double-sided
    material so the inside renders.
    """
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=cap_ends, cap_tris=False, segments=segments,
        radius1=radius_bottom, radius2=radius_top, depth=length,
    )
    obj = _object(name, bm, material, location, rotation)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True  # round shading instead of visible facets
    return obj


def panel(name, width, height, thickness=0.04, location=(0, 0, 0), rotation=(0, 0, 0), material=None):
    """Flat panel (e.g. a solar array), `width` along X, `height` along Y."""
    return box(name, (width, height, thickness), location, rotation, material)


def dish(name, radius, depth, location=(0, 0, 0), rotation=(0, 0, 0), material=None, segments=32):
    """Shallow dish antenna opening toward +Z."""
    return cone(name, 0.02 * radius, radius, depth, location, rotation, material, segments)
