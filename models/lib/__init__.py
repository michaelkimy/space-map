"""Shared helpers for Space Map's Blender model scripts.

Each models/build_<model_id>.py builds one spacecraft from these pieces and
calls lib.run(), which exports web/public/models/<model_id>.glb and renders
web/public/thumbs/<model_id>.png. Run headless:

    blender --background --python models/build_<model_id>.py

Conventions (CLAUDE.md "3D model conventions"): real-world scale in meters,
origin at the center of mass, under ~2 MB per model.
"""

from .run import run  # noqa: F401
