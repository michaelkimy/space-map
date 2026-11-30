"""Render the site's link-preview image: web/public/og-image.jpg (1200 x 630).

A dark Earth with shells of orbiting objects (colored like the site:
payloads blue, rocket bodies amber, debris red) and the title on the left.
Not a spacecraft model, so it doesn't use lib.run().

    blender --background --python models/render_og_image.py
"""

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib.scene import reset_scene  # noqa: E402

OUTPUT = Path(__file__).resolve().parents[1] / "web" / "public" / "og-image.jpg"
random.seed(7)  # same image every run


def emissive(name, rgb, strength):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Strength"].default_value = strength
    return material


def dots(name, count, radius_min, radius_max, material, size, max_lat=90):
    """One mesh holding many tiny spheres scattered in a shell."""
    bm = bmesh.new()
    for _ in range(count):
        lat = math.radians(random.uniform(-max_lat, max_lat))
        lon = random.uniform(0, 2 * math.pi)
        r = random.uniform(radius_min, radius_max)
        center = Vector((r * math.cos(lat) * math.cos(lon), r * math.cos(lat) * math.sin(lon), r * math.sin(lat)))
        result = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=size)
        bmesh.ops.translate(bm, vec=center, verts=result["verts"])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def text(body, size, location, rgb, bold=False):
    curve = bpy.data.curves.new(body[:10], "FONT")
    curve.body = body
    curve.size = size
    obj = bpy.data.objects.new(body[:10], curve)
    obj.location = location
    obj.data.materials.append(emissive(f"text_{body[:6]}", rgb, 1.0 if bold else 0.6))
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build():
    scene = reset_scene()
    world = bpy.data.worlds.new("og_world")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.006, 0.012, 1)
    scene.world = world

    # Earth: a dark blue sphere lit from the upper left.
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=48, radius=1.0)
    mesh = bpy.data.meshes.new("earth")
    bm.to_mesh(mesh)
    bm.free()
    earth = bpy.data.objects.new("earth", mesh)
    for polygon in earth.data.polygons:
        polygon.use_smooth = True
    earth_material = bpy.data.materials.new("earth")
    earth_material.use_nodes = True
    bsdf = earth_material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (0.02, 0.06, 0.16, 1)
    bsdf.inputs["Roughness"].default_value = 0.6
    earth.data.materials.append(earth_material)
    earth.location = (1.25, 0, 0)
    scene.collection.objects.link(earth)

    # Orbiting objects (site colors, in linear RGB).
    payload = emissive("payload", (0.11, 0.58, 1.0), 6)
    rocket = emissive("rocket", (1.0, 0.46, 0.06), 6)
    debris = emissive("debris", (1.0, 0.15, 0.15), 5)
    for obj in (
        dots("leo_payloads", 1400, 1.05, 1.13, payload, 0.006),
        dots("leo_debris", 700, 1.06, 1.16, debris, 0.005),
        dots("rocket_bodies", 160, 1.05, 1.5, rocket, 0.007),
        dots("meo", 120, 1.5, 1.65, payload, 0.006, max_lat=60),
        dots("geo_ring", 260, 1.98, 2.02, payload, 0.007, max_lat=1.5),
    ):
        obj.location = earth.location

    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(40), math.radians(-35), math.radians(-30))
    scene.collection.objects.link(sun)

    # Title on the left.
    text("Space Map", 0.34, (-2.55, 0.15, 0.25), (0.92, 0.94, 0.97), bold=True)
    text("Everything in orbit, live", 0.13, (-2.55, 0.15, -0.05), (0.45, 0.52, 0.62))
    for t in bpy.data.objects:
        if t.type == "FONT":
            t.rotation_euler = (math.radians(90), 0, 0)  # face the camera (looking along +Y)

    # Orthographic camera looking along +Y, framing 1200 x 630.
    camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 6.0
    camera.location = (0, -10, 0)
    camera.rotation_euler = (math.radians(90), 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera

    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x, scene.render.resolution_y = 1200, 630
    scene.render.image_settings.file_format = "JPEG"  # ~140 kB instead of ~700 kB as PNG
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.quality = 85
    scene.view_settings.look = "AgX - Medium High Contrast" if "AgX - Medium High Contrast" in [
        item.identifier for item in bpy.types.ColorManagedViewSettings.bl_rna.properties["look"].enum_items
    ] else "None"
    scene.render.filepath = str(OUTPUT)
    bpy.ops.render.render(write_still=True)
    print(f"[og-image] {OUTPUT}")


build()
