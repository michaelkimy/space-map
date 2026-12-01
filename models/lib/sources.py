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



# ---- Slimming down detailed models ----


def triangles(objects=None):
    objects = objects if objects is not None else mesh_objects()
    return sum(sum(len(p.vertices) - 2 for p in obj.data.polygons) for obj in objects)


def remove_objects(should_remove, log=print):
    """Delete every mesh object for which should_remove(name) is True."""
    doomed = [obj for obj in mesh_objects() if should_remove(obj.name)]
    removed_tris = triangles(doomed)
    for obj in doomed:
        # Children of a deleted object would lose its transform (scale,
        # rotation, position) and jump; re-attach them to the scene at
        # exactly where they are now.
        for child in obj.children:
            world = child.matrix_world.copy()
            child.parent = None
            child.matrix_world = world
        bpy.data.objects.remove(obj, do_unlink=True)
    log(f"removed {len(doomed)} objects ({removed_tris:,} triangles)")


def color_textures_only(max_px=256, metallic=0.25, roughness=0.55, keep_alpha=(), log=print):
    """Keep each material's color texture (shrunk to max_px); drop its
    normal and metal/roughness maps, which are invisible at a distance,
    and its transparency (the exporter keeps any texture with transparency
    as PNG, which is much bigger than JPEG).

    keep_alpha: material names whose transparency is part of the shape
    (e.g. cut-outs in a texture sheet); those keep it, and stay PNG.

    Unused images aren't exported, so this is where most of the size goes.
    """
    shrunk = 0
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        tree = material.node_tree
        bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        drop = {"Normal", "Metallic", "Roughness"}
        if material.name not in keep_alpha:
            drop.add("Alpha")
            bsdf.inputs["Alpha"].default_value = 1.0
        for link in list(tree.links):
            if link.to_node == bsdf and link.to_socket.name in drop:
                tree.links.remove(link)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        for link in tree.links:
            image_node = link.from_node
            if link.to_node == bsdf and link.to_socket.name == "Base Color" and image_node.type == "TEX_IMAGE":
                image = image_node.image
                if image and max(image.size) > max_px:
                    image.scale(max_px, max_px)
                    shrunk += 1
    log(f"color textures only, {shrunk} shrunk to {max_px} px")


def decimate_to(target_triangles, min_object_triangles=300, log=print):
    """Reduce triangles evenly across the model (Blender's Decimate
    modifier, applied on export). Small objects are left alone so simple
    shapes (panels, boxes) keep their edges.
    """
    objects = [obj for obj in mesh_objects() if triangles([obj]) >= min_object_triangles]
    current = triangles()
    if current <= target_triangles:
        return
    small = current - triangles(objects)
    ratio = max(0.02, (target_triangles - small) / max(1, current - small))
    for obj in objects:
        modifier = obj.modifiers.new("decimate", "DECIMATE")
        modifier.decimate_type = "COLLAPSE"
        modifier.ratio = ratio
    log(f"decimating {len(objects)} objects to {ratio:.1%} ({current:,} -> ~{target_triangles:,} triangles)")


def rotate_model(x=0.0, y=0.0, z=0.0):
    """Turn the whole imported model about the origin (degrees; applied X,
    then Y, then Z, about the global axes), e.g. to put a source model's
    Earth-facing side on -Z (CLAUDE.md axis convention)."""
    from math import radians

    from mathutils import Euler

    turn = Euler((radians(x), radians(y), radians(z)), "XYZ").to_matrix().to_4x4()
    for obj in bpy.context.scene.objects:
        if obj.parent is None:
            obj.matrix_world = turn @ obj.matrix_world
    bpy.context.view_layer.update()


NASA_BASE = "https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/"


def nasa_model(path_in_repo, cache_name, *, length_m=None, axis="y", factor=None, rotate=(0, 0, 0),
               max_triangles=None, max_texture_px=2048, log=print):
    """Import a NASA 3D Resources model ("free and without copyright"):
    download once (models/cache/), scale to real size (length_m along
    `axis`, or a fixed `factor` for models already in known units), turn
    it, thin it out to max_triangles, and cap texture sizes."""
    from urllib.parse import quote

    import_glb(download(NASA_BASE + quote(path_in_repo), cache_name, log=log))
    if factor is not None:
        for obj in bpy.context.scene.objects:
            if obj.parent is None:
                obj.scale = obj.scale * factor
                obj.location = obj.location * factor
        bpy.context.view_layer.update()
    if length_m is not None:
        log(f"scaled by {scale_to_length(length_m, axis=axis):.5f} to {length_m} m along {axis}")
    rotate_model(*rotate)
    if max_triangles:
        decimate_to(max_triangles, log=log)
    limit_textures(max_texture_px, log=log)


__all__ = [
    "download", "import_glb", "scale_to_length", "limit_textures", "center_of_bounds",
    "triangles", "remove_objects", "color_textures_only", "decimate_to", "Vector", "rotate_model", "nasa_model",
]
