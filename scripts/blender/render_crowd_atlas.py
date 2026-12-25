"""
Renders a 4x2 transparent spectator sprite-sheet atlas (`public/assets/venues/crowd_atlas.png`,
1024x512 RGBA) directly from your real `.glb` human models in `public/models/players/`.

Each cell renders a distinct spectator angle/variation with bright grayscale/neutral shirt
lighting so Three.js `InstancedMesh` can dynamically tint 65% Home / 15% Away / 20% Neutral
in a single draw call with custom vertex-shader idle sway and goal reaction bounces!

Run locally (Blender 4.x / 5.x):
  blender --background --python scripts/blender/render_crowd_atlas.py
"""

import glob
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
from bake_utils import REPO_ROOT, add_area_light, reset_scene

PLAYERS_DIR = os.path.join(REPO_ROOT, "public", "models", "players")
OUTPUT_ATLAS = os.path.join(REPO_ROOT, "public", "assets", "venues", "crowd_atlas.png")


def normalize_imported_objects(objs):
    """Normalizes an imported GLB character to 1.80m tall grounded at (0,0,0)."""
    meshes = [o for o in objs if o.type == "MESH"]
    if not meshes:
        return None
    parent = bpy.data.objects.new("SpectatorRoot", None)
    bpy.context.collection.objects.link(parent)
    for o in objs:
        if o.parent is None:
            o.parent = parent
    bpy.context.view_layer.update()

    min_z, max_z = 1e9, -1e9
    cx_sum, cy_sum, count = 0.0, 0.0, 0
    for m in meshes:
        for corner in m.bound_box:
            w = m.matrix_world @ Vector(corner)
            min_z = min(min_z, w.z)
            max_z = max(max_z, w.z)
            cx_sum += w.x
            cy_sum += w.y
            count += 1
    height = max(0.01, max_z - min_z)
    scale = 1.80 / height
    parent.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    # Re-center X/Y and ground Z=0
    min_z2 = 1e9
    cx2, cy2, c2 = 0.0, 0.0, 0
    for m in meshes:
        for corner in m.bound_box:
            w = m.matrix_world @ Vector(corner)
            min_z2 = min(min_z2, w.z)
            cx2 += w.x
            cy2 += w.y
            c2 += 1
    if c2 > 0:
        parent.location.x -= cx2 / c2
        parent.location.y -= cy2 / c2
    parent.location.z -= min_z2
    return parent


def render_atlas():
    candidates = sorted(
        p for p in glob.glob(os.path.join(PLAYERS_DIR, "*-soccer-*.glb"))
        if os.path.isfile(p)
    )
    if not candidates:
        candidates = sorted(
            p for p in glob.glob(os.path.join(PLAYERS_DIR, "*-basketball-*.glb"))
            if os.path.isfile(p)
        )
    if not candidates:
        print("[FM Blender] No soccer/basketball player GLBs found in public/models/players/ — skipping crowd_atlas.png.")
        return

    reset_scene()
    scene = bpy.context.scene
    scene.render.film_transparent = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 512
    scene.cycles.samples = 24
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    # Orthographic camera framing an exact 4x2 grid (width 4.8m, height 2.4m -> 1.2m x 1.2m per cell)
    cam_data = bpy.data.cameras.new("AtlasCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 4.8
    cam_obj = bpy.data.objects.new("AtlasCam", cam_data)
    cam_obj.location = (0.0, -5.0, 1.2)
    cam_obj.rotation_euler = (math.radians(90), 0.0, 0.0)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    add_area_light("AtlasKey", (2.0, -4.5, 3.2), (62, 0, 22), energy=420, size_x=4.0, size_y=3.0)
    add_area_light("AtlasFill", (-2.2, -4.0, 2.2), (70, 0, -25), energy=220, size_x=4.0, size_y=2.5, color=(0.82, 0.92, 1.0))

    # Populate 8 cells (4 columns x 2 rows) using up to 4 distinct player models with yaw/scale variety
    yaw_angles = (-14, 8, -6, 15, 10, -12, 5, -16)
    for cell_idx in range(8):
        col = cell_idx % 4
        row = cell_idx // 4
        model_path = candidates[cell_idx % len(candidates)]

        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=model_path)
        imported = [o for o in bpy.data.objects if o not in before]
        root = normalize_imported_objects(imported)
        if not root:
            continue

        cx = -1.8 + col * 1.2
        # Row 0 (bottom) sits z=0.0..1.2; Row 1 (top) sits z=1.2..2.4; frame upper body/hips cleanly
        cz = 0.02 + row * 1.2 - 0.56
        root.location.x += cx
        root.location.z += cz
        root.rotation_euler.z = math.radians(yaw_angles[cell_idx])

    os.makedirs(os.path.dirname(OUTPUT_ATLAS), exist_ok=True)
    scene.render.filepath = OUTPUT_ATLAS
    bpy.ops.render.render(write_still=True)
    print(f"[FM Blender] Rendered 4x2 spectator atlas: {OUTPUT_ATLAS}")


if __name__ == "__main__":
    render_atlas()
