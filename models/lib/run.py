"""One call per build script: reset, build, export, render the thumbnail."""

from .export import export_glb
from .scene import reset_scene
from .thumbnail import render_thumbnail


def run(model_id, build, center_of_mass=None):
    """build(): a function that adds the model's parts to the scene."""
    reset_scene()
    build()
    export_glb(model_id, center_of_mass=center_of_mass)
    render_thumbnail(model_id)
