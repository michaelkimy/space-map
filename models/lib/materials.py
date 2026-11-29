"""Physically based materials for spacecraft.

Each function returns the same material on repeat calls (reused by name),
so a model with 20 solar panels still has just one "solar cell" material.
Colors are linear RGB (what Blender's shader expects).

Foils are only partly metallic on purpose: a fully metallic surface shows
almost nothing but reflections, and in space (in Cesium too) there is
little to reflect, so it renders nearly black.
"""

import bpy


def _make(name, color, metallic=0.0, roughness=0.5, double_sided=False):
    material = bpy.data.materials.get(name)
    if material:
        return material
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    # Exported to glTF as doubleSided (needed for open shapes like nozzles).
    material.use_backface_culling = not double_sided
    return material


def gold_foil():
    """Multi-layer insulation (the crinkly gold blankets)."""
    return _make("gold_foil", (0.78, 0.52, 0.16), metallic=0.55, roughness=0.4)


def silver_foil():
    return _make("silver_foil", (0.8, 0.8, 0.82), metallic=0.5, roughness=0.35)


def solar_cell():
    """Dark blue photovoltaic cells."""
    return _make("solar_cell", (0.02, 0.04, 0.12), metallic=0.4, roughness=0.18)


def white_paint():
    return _make("white_paint", (0.8, 0.8, 0.78), roughness=0.55)


def aluminum():
    return _make("aluminum", (0.75, 0.75, 0.77), metallic=0.6, roughness=0.35)


def dark_metal():
    return _make("dark_metal", (0.06, 0.06, 0.07), metallic=0.8, roughness=0.4)


def engine_metal():
    """Rocket nozzle: dark, heat-tinted, visible from inside (double-sided)."""
    return _make("engine_metal", (0.18, 0.15, 0.13), metallic=0.9, roughness=0.45, double_sided=True)


def color(name, rgb, metallic=0.0, roughness=0.5):
    """A plain colored material (e.g. axis markers on the calibration model)."""
    return _make(name, rgb, metallic=metallic, roughness=roughness)
