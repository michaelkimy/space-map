"""Scene setup: start every build from an empty scene in meters."""

import bpy


def reset_scene():
    """Empty scene, metric units, 1 Blender unit = 1 meter."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


def mesh_objects():
    return [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
