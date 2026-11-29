"""Center the model and export it as a Draco-compressed .glb.

Also records each model in web/public/models/manifest.json (file size,
dimensions, triangle count) for the dev model viewer and size checks.
"""

import json
from pathlib import Path

import bpy
from mathutils import Vector

from .scene import mesh_objects

REPO = Path(__file__).resolve().parents[2]
MODELS_DIR = REPO / "web" / "public" / "models"
MANIFEST = MODELS_DIR / "manifest.json"
# Dev-only models (ids starting with "_", e.g. _calibration) go in a separate,
# git-ignored manifest so the committed one never points at missing files.
DEV_MANIFEST = MODELS_DIR / "manifest.dev.json"
SIZE_TARGET_BYTES = 2_000_000  # CLAUDE.md: under ~2 MB per model


def world_bounds(objects):
    """(min corner, max corner) of all objects' bounding boxes, in world space."""
    corners = [obj.matrix_world @ Vector(corner) for obj in objects for corner in obj.bound_box]
    low = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    high = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    return low, high


def center_on(point):
    """Move every top-level object so `point` becomes the origin."""
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.location -= point
    bpy.context.view_layer.update()


def triangle_count(objects):
    """Triangles as exported, i.e. after modifiers such as Decimate."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in objects:
        mesh = obj.evaluated_get(depsgraph).to_mesh()
        total += sum(len(p.vertices) - 2 for p in mesh.polygons)
        obj.evaluated_get(depsgraph).to_mesh_clear()
    return total


def export_glb(model_id, center_of_mass=None, image_format="AUTO", log=print):
    """Center the model and write web/public/models/<model_id>.glb.

    center_of_mass: (x, y, z) in the build's coordinates. Defaults to the
    middle of the bounding box, which is close enough for symmetric
    spacecraft; pass the real value when known.
    image_format: "AUTO" keeps textures as they are; "JPEG" makes textured
    models much smaller (fine for textures without transparency).
    """
    objects = mesh_objects()
    low, high = world_bounds(objects)
    center_on(Vector(center_of_mass) if center_of_mass else (low + high) / 2)
    bpy.context.view_layer.update()
    low, high = world_bounds(objects)

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    path = MODELS_DIR / f"{model_id}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_yup=True,  # glTF convention; Cesium converts back to Z-up
        export_apply=True,  # apply modifiers
        export_cameras=False,
        export_lights=False,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        # Precision Draco keeps (bits). 12-bit positions = model size / 4096:
        # 2.7 cm on the 109 m ISS, under 1 cm on everything else; plenty.
        export_draco_position_quantization=12,
        export_draco_normal_quantization=8,
        export_draco_texcoord_quantization=10,
        export_image_format=image_format,
    )

    size = path.stat().st_size
    dimensions = [round(v, 2) for v in (high - low)]
    triangles = triangle_count(objects)
    log(f"[{model_id}] {path.relative_to(REPO)}: {size / 1e6:.2f} MB, {triangles:,} triangles, "
        f"{dimensions[0]} x {dimensions[1]} x {dimensions[2]} m")
    if size > SIZE_TARGET_BYTES:
        log(f"[{model_id}] WARNING: over the {SIZE_TARGET_BYTES / 1e6:.0f} MB target")

    manifest_path = DEV_MANIFEST if model_id.startswith("_") else MANIFEST
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    manifest[model_id] = {
        "file": f"{model_id}.glb",
        "bytes": size,
        "triangles": triangles,
        "size_m": dimensions,  # Blender axes: x, y, z (z = up)
    }
    manifest_path.write_text(json.dumps(dict(sorted(manifest.items())), indent=2) + "\n")
    return path
