"""
Franchise-Manager — Blender 5.3.1 MPFB2 Hero + Mobile LOD GLB Exporter
======================================================================
Converts any athlete or civilian spectator created with the free CC0 MPFB2
extension (Blender: Edit -> Preferences -> Get Extensions -> "MPFB") into
two ready-to-use GLBs for Franchise-Manager:

  1. Hero GLB  (<out_dir>/<name>.glb)     ~14k–18k tris (Star Signing / Trophy Lift)
  2. Mobile LOD (<out_dir>/<name>-lod.glb) ~3.8k tris   (22-player 3D Match / Crowd)

Usage (from repo root on Windows with Blender 5.3.1):
  blender --background my_mpfb2_athlete.blend --python scripts/blender/export_mpfb2_glb.py -- --name white4-soccer-male-model

Optional flags:
  --out-dir public/models/players   (default)
  --height 1.80                     (target height in meters, default 1.80)
  --hero-tris 16000                 (optional cap for hero GLB, 0 = keep full)
  --lod-tris 3800                   (target triangles for mobile LOD GLB)
  --skip-lod                        (only export the hero GLB)
"""

import argparse
import os
import re
import sys

import bpy
from mathutils import Vector

# Maps MPFB2 GameEngine / MakeHuman bone names -> Mixamo names expected by `playerAssetManager.ts`
MPFB2_TO_MIXAMO = {
    "pelvis": "mixamorig:Hips",
    "hips": "mixamorig:Hips",
    "spine_01": "mixamorig:Spine",
    "spine_02": "mixamorig:Spine1",
    "spine_03": "mixamorig:Spine2",
    "neck_01": "mixamorig:Neck",
    "head": "mixamorig:Head",
    "clavicle_l": "mixamorig:LeftShoulder",
    "upperarm_l": "mixamorig:LeftArm",
    "lowerarm_l": "mixamorig:LeftForeArm",
    "hand_l": "mixamorig:LeftHand",
    "clavicle_r": "mixamorig:RightShoulder",
    "upperarm_r": "mixamorig:RightArm",
    "lowerarm_r": "mixamorig:RightForeArm",
    "hand_r": "mixamorig:RightHand",
    "thigh_l": "mixamorig:LeftUpLeg",
    "calf_l": "mixamorig:LeftLeg",
    "foot_l": "mixamorig:LeftFoot",
    "ball_l": "mixamorig:LeftToeBase",
    "thigh_r": "mixamorig:RightUpLeg",
    "calf_r": "mixamorig:RightLeg",
    "foot_r": "mixamorig:RightFoot",
    "ball_r": "mixamorig:RightToeBase",
}

WIDGET_RE = re.compile(r"icosphere|widget|bone_?shape|wgt_|cs_|collider|proxy|helper|custom_shape", re.I)


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Export MPFB2 character to Hero + Mobile LOD GLBs.")
    parser.add_argument("--name", required=True, help="Output base name (without .glb)")
    parser.add_argument("--out-dir", default="public/models/players", help="Output directory")
    parser.add_argument("--height", type=float, default=1.80, help="Target stature in meters")
    parser.add_argument("--hero-tris", type=int, default=16000, help="Max tris for Hero GLB (0=no cap)")
    parser.add_argument("--lod-tris", type=int, default=3800, help="Target tris for Mobile LOD GLB")
    parser.add_argument("--skip-lod", action="store_true", help="Only export Hero GLB")
    return parser.parse_args(argv)


def is_widget_mesh(obj) -> bool:
    if obj.type != "MESH":
        return False
    if obj.hide_render or obj.hide_viewport:
        return True
    name = f"{obj.name} {obj.data.name if obj.data else ''}"
    return bool(WIDGET_RE.search(name))


def strip_widgets_and_extras():
    to_remove = []
    for obj in list(bpy.data.objects):
        if obj.type in {"CAMERA", "LIGHT", "EMPTY"} and obj.parent is None:
            to_remove.append(obj)
        elif is_widget_mesh(obj):
            to_remove.append(obj)
    for obj in to_remove:
        bpy.data.objects.remove(obj, do_unlink=True)


def remap_armature_bones_to_mixamo(armature_obj):
    if not armature_obj or armature_obj.type != "ARMATURE":
        return
    # Clear custom bone display shapes so glTF never embeds Icosphere balloons
    for pb in armature_obj.pose.bones:
        pb.custom_shape = None
    for bone in armature_obj.data.bones:
        key = bone.name.lower().strip()
        if key in MPFB2_TO_MIXAMO:
            bone.name = MPFB2_TO_MIXAMO[key]


def total_mesh_tris(meshes) -> int:
    depsgraph = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        me = eval_obj.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        eval_obj.to_mesh_clear()
    return total


def normalize_character_scale_and_origin(root_objs, meshes, target_height: float):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_z = 1e9
    max_z = -1e9
    min_x, max_x = 1e9, -1e9
    min_y, max_y = 1e9, -1e9

    for obj in meshes:
        eval_obj = obj.evaluated_get(depsgraph)
        for corner in eval_obj.bound_box:
            w = eval_obj.matrix_world @ Vector(corner)
            min_x, max_x = min(min_x, w.x), max(max_x, w.x)
            min_y, max_y = min(min_y, w.y), max(max_y, w.y)
            min_z, max_z = min(min_z, w.z), max(max_z, w.z)

    raw_h = max(0.05, max_z - min_z)
    scale_factor = target_height / raw_h
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    for obj in root_objs:
        obj.location.x -= cx
        obj.location.y -= cy
        obj.location.z -= min_z
        obj.scale *= scale_factor

    bpy.context.view_layer.update()


def decimate_meshes_to_budget(meshes, target_tris: int):
    if target_tris <= 0:
        return
    current = total_mesh_tris(meshes)
    if current <= target_tris:
        print(f"[MPFB2 Export] Mesh count already within budget ({current} <= {target_tris} tris)")
        return
    ratio = max(0.08, min(0.98, target_tris / float(current)))
    print(f"[MPFB2 Export] Decimating {current} -> ~{target_tris} tris (ratio={ratio:.3f})")
    for obj in meshes:
        mod = obj.modifiers.new(name="FM_Decimate", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True


def export_glb(filepath: str):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.type in {"MESH", "ARMATURE"}:
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_skins=True,
        export_animations=False,
        export_yup=True,
    )
    print(f"[MPFB2 Export] Saved: {filepath}")


def main():
    args = parse_args()
    strip_widgets_and_extras()

    armatures = [o for o in bpy.data.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No visible character meshes found in .blend file.")

    for arm in armatures:
        remap_armature_bones_to_mixamo(arm)

    root_objs = [o for o in bpy.data.objects if o.parent is None and o.type in {"ARMATURE", "MESH"}]
    normalize_character_scale_and_origin(root_objs, meshes, args.height)

    # 1. Export Hero GLB (high detail for Star Signing / Trophy Lift)
    if args.hero_tris > 0:
        decimate_meshes_to_budget(meshes, args.hero_tris)
    hero_path = os.path.join(args.out_dir, f"{args.name}.glb")
    export_glb(hero_path)

    # 2. Export Mobile Match/Crowd LOD GLB (~3.8k tris)
    if not args.skip_lod:
        for obj in meshes:
            for mod in list(obj.modifiers):
                if mod.name == "FM_Decimate":
                    obj.modifiers.remove(mod)
        decimate_meshes_to_budget(meshes, args.lod_tris)
        lod_path = os.path.join(args.out_dir, f"{args.name}-lod.glb")
        export_glb(lod_path)


if __name__ == "__main__":
    main()
