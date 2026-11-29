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
    background.inputs["Color"].default_value = (0.12, 0.13, 0.16, 1.0)  # soft fill light + something to reflect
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


def _fit_distance(low, high, center):
    """Closest camera distance (along VIEW_DIRECTION) that keeps all 8
    corners of the bounding box inside the square frame.

    For a corner at sideways offset s and depth z (toward the camera), it
    fits when |s| / (distance - z) <= tan(fov / 2).
    """
    tan_half = SENSOR_MM / (2 * LENS_MM)
    right = VIEW_DIRECTION.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(VIEW_DIRECTION).normalized()
    needed = 0.0
    for x in (low.x, high.x):
        for y in (low.y, high.y):
            for z in (low.z, high.z):
                offset = Vector((x, y, z)) - center
                depth = offset.dot(VIEW_DIRECTION)
                side = max(abs(offset.dot(right)), abs(offset.dot(up)))
                needed = max(needed, depth + side / tan_half)
    return needed * 1.08  # small margin


def _add_camera(scene, objects):
    low, high = world_bounds(objects)
    center = (low + high) / 2
    distance = _fit_distance(low, high, center)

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
