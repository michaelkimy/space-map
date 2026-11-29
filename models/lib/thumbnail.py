"""Render a catalog thumbnail: transparent background, same camera angle
and lighting for every model, framed to fit the model's size."""

import math
from pathlib import Path

import bpy
from mathutils import Vector

from .export import world_bounds
from .scene import mesh_objects

REPO = Path(__file__).resolve().parents[2]
THUMBS_DIR = REPO / "web" / "public" / "thumbs"

# Shared camera angle: from the front-right, slightly above.
VIEW_DIRECTION = Vector((1.0, -1.35, 0.75)).normalized()
LENS_MM = 50
SENSOR_MM = 36
PIXELS = 512


def _add_lights(scene):
    world = bpy.data.worlds.new("thumb_world")
    world.use_nodes = True
    background = world.node_tree.nodes["Background"]
    background.inputs["Color"].default_value = (0.05, 0.06, 0.08, 1.0)  # soft fill light
    background.inputs["Strength"].default_value = 1.0
    scene.world = world

    key = bpy.data.objects.new("key_light", bpy.data.lights.new("key_light", "SUN"))
    key.data.energy = 4.0
    key.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
    rim = bpy.data.objects.new("rim_light", bpy.data.lights.new("rim_light", "SUN"))
    rim.data.energy = 1.5
    rim.rotation_euler = (math.radians(-60), math.radians(0), math.radians(200))
    for light in (key, rim):
        scene.collection.objects.link(light)


def _add_camera(scene, objects):
    low, high = world_bounds(objects)
    center = (low + high) / 2
    radius = (high - low).length / 2  # bounding sphere
    fov = 2 * math.atan(SENSOR_MM / (2 * LENS_MM))
    distance = radius / math.sin(fov / 2) * 1.05  # fit the sphere with a small margin

    camera = bpy.data.objects.new("thumb_camera", bpy.data.cameras.new("thumb_camera"))
    camera.data.lens = LENS_MM
    camera.data.sensor_width = SENSOR_MM
    camera.data.clip_end = distance * 4
    camera.location = center + VIEW_DIRECTION * distance
    # Point the camera's -Z axis (its viewing direction) at the model.
    camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    scene.camera = camera


def render_thumbnail(model_id, log=print):
    scene = bpy.context.scene
    objects = mesh_objects()
    _add_lights(scene)
    _add_camera(scene, objects)

    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = PIXELS
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    THUMBS_DIR.mkdir(parents=True, exist_ok=True)
    path = THUMBS_DIR / f"{model_id}.png"
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    log(f"[{model_id}] thumbnail: {path.relative_to(REPO)}")
    return path
