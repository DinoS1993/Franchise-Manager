"""
Generates 3 lightweight (~450-triangle), real 3D human spectator `.glb` meshes directly
from your own `public/models/players/*.glb` athlete models for 3-draw-call InstancedMesh
crowds in Live 3D Match, Star Signing Act 3, and Championship Trophy Lift:

  - `public/models/baked/crowd-fan-1.glb` (Watching / Relaxed arms)
  - `public/models/baked/crowd-fan-2.glb` (Clapping / Hands raised mid-chest)
  - `public/models/baked/crowd-fan-3.glb` (Cheering / Both arms raised high)

Compatible with Blender 4.x and 5.x. Also saves `blender_previews/crowd_fans_preview.png`.

Run locally:
  blender --background --python scripts/blender/build_3d_crowd_fans.py
"""

import glob
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Euler, Vector
from bake_utils import (
    BAKED_DIR,
    PREVIEW_DIR,
    REPO_ROOT,
    add_area_light,
    ensure_dirs,
    render_preview,
    reset_scene,
)

PLAYERS_DIR = os.path.join(REPO_ROOT, "public", "models", "players")
TARGET_TRIS = 950


def is_bone_widget_mesh(obj):
    """Detects Blender glTF importer's hidden Icosphere / Sphere bone-display proxy meshes."""
    name = obj.name.lower()
    if any(tok in name for tok in ("icosphere", "sphere", "widget", "bone_shape", "boneshape", "proxy")):
        return True
    if not obj.visible_get():
        return True
    # Also reject spherical untextured helper meshes
    if obj.data and len(obj.data.materials) == 0:
        dims = obj.dimensions
        if dims.z > 0.01 and dims.x > 0.01 and dims.y > 0.01:
            if 0.85 <= (dims.z / dims.x) <= 1.18 and 0.85 <= (dims.z / dims.y) <= 1.18:
                return True
    return False


def apply_spectator_pose(armature_obj, pose_idx):
    """Applies a clean procedural spectator upper-body pose to Mixamo / standard humanoid rigs."""
    if not armature_obj or armature_obj.type != "ARMATURE":
        return
    bpy.context.view_layer.objects.active = armature_obj
    try:
        bpy.ops.object.mode_set(mode="POSE")
    except Exception:
        return

    for pb in armature_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        n = pb.name.lower()
        is_left = "left" in n or n.endswith("_l") or n.endswith(".l")
        is_right = "right" in n or n.endswith("_r") or n.endswith(".r")
        sign = 1.0 if is_left else (-1.0 if is_right else 0.0)

        if pose_idx == 0:
            # Relaxed standing / watching match
            if ("arm" in n and "fore" not in n and "hand" not in n) and sign != 0:
                pb.rotation_euler = Euler((math.radians(8), 0, math.radians(-sign * 52)), "XYZ")
            elif "forearm" in n and sign != 0:
                pb.rotation_euler = Euler((math.radians(18), 0, 0), "XYZ")
        elif pose_idx == 1:
            # Clapping hands in front of chest
            if ("arm" in n and "fore" not in n and "hand" not in n) and sign != 0:
                pb.rotation_euler = Euler((math.radians(-42), math.radians(sign * 25), math.radians(-sign * 25)), "XYZ")
            elif "forearm" in n and sign != 0:
                pb.rotation_euler = Euler((math.radians(-68), 0, math.radians(sign * 30)), "XYZ")
        else:
            # Cheering with both arms raised overhead
            if ("arm" in n and "fore" not in n and "hand" not in n) and sign != 0:
                pb.rotation_euler = Euler((math.radians(-22), 0, math.radians(sign * 55)), "XYZ")
            elif "forearm" in n and sign != 0:
                pb.rotation_euler = Euler((math.radians(-18), 0, math.radians(sign * 15)), "XYZ")

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


def bake_single_fan(model_path, pose_idx, output_glb):
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=model_path)
    all_objs = list(bpy.context.scene.objects)
    armatures = [o for o in all_objs if o.type == "ARMATURE"]
    meshes = [o for o in all_objs if o.type == "MESH" and not is_bone_widget_mesh(o)]
    if not meshes:
        print(f"[FM Crowd] No valid human meshes in {model_path}")
        return False

    if armatures:
        apply_spectator_pose(armatures[0], pose_idx)

    # Bake posed meshes cleanly into static meshes via depsgraph
    depsgraph = bpy.context.evaluated_depsgraph_get()
    static_objs = []
    for m in meshes:
        eval_obj = m.evaluated_get(depsgraph)
        new_mesh = bpy.data.meshes.new_from_object(eval_obj)
        new_obj = bpy.data.objects.new(f"FanPart_{m.name}", new_mesh)
        new_obj.matrix_world = m.matrix_world.copy()
        bpy.context.collection.objects.link(new_obj)
        static_objs.append(new_obj)

    # Remove original rigged hierarchy
    for o in all_objs:
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)

    # Join into one clean mesh per fan
    bpy.ops.object.select_all(action="DESELECT")
    for o in static_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = static_objs[0]
    if len(static_objs) > 1:
        bpy.ops.object.join()
    fan = bpy.context.active_object
    fan.name = f"CrowdFan_{pose_idx + 1}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize height to 1.75m, centered at X=0, Y=0, grounded at Z=0
    verts_world = [fan.matrix_world @ v.co for v in fan.data.vertices]
    if not verts_world:
        return False
    min_z = min(v.z for v in verts_world)
    max_z = max(v.z for v in verts_world)
    cx = (min(v.x for v in verts_world) + max(v.x for v in verts_world)) * 0.5
    cy = (min(v.y for v in verts_world) + max(v.y for v in verts_world)) * 0.5
    h = max(0.05, max_z - min_z)
    scale = 1.75 / h
    fan.location = (-cx * scale, -cy * scale, -min_z * scale)
    fan.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Decimate cleanly to mobile-friendly ~520 triangles while preserving real human silhouette
    cur_tris = sum(max(1, len(p.vertices) - 2) for p in fan.data.polygons)
    if cur_tris > TARGET_TRIS:
        mod = fan.modifiers.new(name="CrowdDecimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.02, min(1.0, TARGET_TRIS / float(cur_tris)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    bpy.ops.object.shade_smooth()
    final_tris = sum(max(1, len(p.vertices) - 2) for p in fan.data.polygons)

    bpy.ops.object.select_all(action="DESELECT")
    fan.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=output_glb,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=72,
    )
    print(f"[FM Crowd] Exported {output_glb} ({cur_tris} -> {final_tris} tris)")
    return True


def build_all():
    ensure_dirs()
    candidates = sorted(
        p for p in glob.glob(os.path.join(PLAYERS_DIR, "*-soccer-*.glb"))
        if os.path.isfile(p)
    )
    if not candidates:
        candidates = sorted(
            p for p in glob.glob(os.path.join(PLAYERS_DIR, "*.glb"))
            if "animation" not in os.path.basename(p).lower()
        )
    if not candidates:
        print("[FM Crowd] No player .glb models found in public/models/players/ — skipping.")
        return

    outputs = []
    for idx in range(3):
        src = candidates[(idx * 2) % len(candidates)]
        out = os.path.join(BAKED_DIR, f"crowd-fan-{idx + 1}.glb")
        if bake_single_fan(src, idx, out):
            outputs.append(out)

    # Render side-by-side 720p verification preview of all 3 decimated 3D fans
    if outputs:
        reset_scene()
        add_area_light("Key", (2.0, -3.5, 3.0), (55, 0, 28), energy=320, size_x=2.5, size_y=2.0)
        add_area_light("Fill", (-2.5, -2.5, 2.2), (62, 0, -35), energy=160, size_x=2.5, size_y=2.0, color=(0.78, 0.90, 1.0))
        for i, glb_path in enumerate(outputs):
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=glb_path)
            for o in bpy.data.objects:
                if o not in before and o.parent is None:
                    o.location.x = (i - 1) * 1.15
        render_preview(
            "CrowdPreviewCam",
            (0.0, -4.0, 1.25),
            (0.0, 0.0, 0.95),
            os.path.join(PREVIEW_DIR, "crowd_fans_preview.png"),
            lens_mm=45,
        )


if __name__ == "__main__":
    build_all()
