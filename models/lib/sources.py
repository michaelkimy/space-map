"""Third-party model sources: download once, import, scale to real size.

Downloads go to models/cache/ (git-ignored), so the repo only holds our
build scripts and the final .glb. Every source must be credited in
CREDITS.md with its license before the model is committed.
"""

import urllib.request
from pathlib import Path

import bpy
from mathutils import Vector

from .export import world_bounds
from .scene import mesh_objects

CACHE = Path(__file__).resolve().parents[1] / "cache"
USER_AGENT = "space-map-models/0.1"  # generic client name, no personal details


def download(url, name, log=print):
    """Return a local path for `url`, downloading only if not cached yet."""
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if path.exists():
        log(f"using cached {path.name}")
        return path
    log(f"downloading {url}")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=120) as response:
        data = response.read()
    path.write_bytes(data)
    log(f"saved {path.name} ({len(data) / 1e6:.1f} MB)")
    return path


def import_glb(path):
    """Import a .glb/.gltf into the current scene; returns its mesh objects."""
    bpy.ops.import_scene.gltf(filepath=str(path))
    return mesh_objects()


def scale_to_length(length_m, axis="z"):
    """Scale the whole model uniformly so its size along `axis` is length_m.

    Many published models use arbitrary units; this fixes real-world scale.
    """
    objects = mesh_objects()
    low, high = world_bounds(objects)
    current = (high - low)["xyz".index(axis)]
    factor = length_m / current
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.scale = obj.scale * factor
            obj.location = obj.location * factor
    bpy.context.view_layer.update()
    return factor


def limit_textures(max_px=2048, log=print):
    """Shrink any texture larger than max_px on a side (CLAUDE.md: 1024-2048 px)."""
    for image in bpy.data.images:
        width, height = image.size
        if max(width, height) > max_px:
            scale = max_px / max(width, height)
            image.scale(int(width * scale), int(height * scale))
            log(f"texture {image.name}: {width}x{height} -> {image.size[0]}x{image.size[1]}")


def center_of_bounds():
    low, high = world_bounds(mesh_objects())
    return tuple((low + high) / 2)


__all__ = ["download", "import_glb", "scale_to_length", "limit_textures", "center_of_bounds", "Vector"]
