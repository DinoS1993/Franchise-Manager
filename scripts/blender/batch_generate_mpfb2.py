"""
Franchise-Manager — Blender 5.3.1 MPFB2 Batch Diverse Athlete Generator
=======================================================================
Automatically generates a full cast of unique, realistic 3D athletes in a single
headless Blender 5.3.1 run using the free CC0 MPFB2 extension, remaps every rig
to Mixamo bones, exports BOTH a crisp Hero GLB (Star Signing / Trophy Lift) and
a fast Mobile Match LOD GLB (3D Match Engine), and writes
`public/models/players/mpfb2/manifest.json` so Franchise-Manager auto-discovers
every generated athlete with ZERO code edits!

Default cast (tuned for 7 male sports + Women's Football = 0 duplicate faces):
  - 36 unique Male athletes   (`mpfb2-male-01` .. `mpfb2-male-36`)
  - 24 unique Female athletes (`mpfb2-female-01` .. `mpfb2-female-24`)

Prerequisites (one-time in Blender 5.3.1):
  1. Edit -> Preferences -> Get Extensions -> install "MPFB" (free CC0).
  2. (Recommended) Download the free MPFB2 System Assets / MakeHuman CC0 Asset Packs
     (hair, eyes, teeth, eyebrows, sports clothes) from the MPFB2 panel -> Apply Assets ->
     "Download asset packs" so every athlete automatically gets diverse hair & athletic kits!

Usage (from repo root on Windows):
  blender --background --python scripts/blender/batch_generate_mpfb2.py

Custom counts / options:
  blender --background --python scripts/blender/batch_generate_mpfb2.py -- --male 36 --female 24
  blender --background --python scripts/blender/batch_generate_mpfb2.py -- --male 48 --female 24 --skip-existing
  blender --background --python scripts/blender/batch_generate_mpfb2.py -- --male 12 --female 8 --skip-lod
"""

import argparse
import importlib
import json
import os
import random
import re
import sys

import bpy
from mathutils import Vector

# Reuse bone remapping & grounding conventions from export_mpfb2_glb.py
MPFB2_TO_MIXAMO = {
    "pelvis": "mixamorig:Hips",
    "hips": "mixamorig:Hips",
    "root": "mixamorig:Hips",
    "spine_01": "mixamorig:Spine",
    "spine_02": "mixamorig:Spine1",
    "spine_03": "mixamorig:Spine2",
    "neck_01": "mixamorig:Neck",
    "neck": "mixamorig:Neck",
    "head": "mixamorig:Head",
    "clavicle_l": "mixamorig:LeftShoulder",
    "shoulder_l": "mixamorig:LeftShoulder",
    "upperarm_l": "mixamorig:LeftArm",
    "lowerarm_l": "mixamorig:LeftForeArm",
    "hand_l": "mixamorig:LeftHand",
    "clavicle_r": "mixamorig:RightShoulder",
    "shoulder_r": "mixamorig:RightShoulder",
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

# Stratified ethnicity bands matching `AppearanceBand` in `src/three/playerAssetManager.ts`
APPEARANCE_BANDS = [
    ("white", {"caucasian": (0.72, 1.0), "african": (0.0, 0.12), "asian": (0.0, 0.14)}),
    ("black", {"african": (0.72, 1.0), "caucasian": (0.0, 0.18), "asian": (0.0, 0.08)}),
    ("asian", {"asian": (0.72, 1.0), "caucasian": (0.0, 0.16), "african": (0.0, 0.06)}),
    ("north_african", {"caucasian": (0.45, 0.68), "african": (0.22, 0.45), "asian": (0.05, 0.22)}),
]

# Weighted band schedule so casts have rich international variety
BAND_CYCLE = [
    "white", "black", "white", "north_african", "asian", "white",
    "black", "white", "asian", "north_african", "black", "white",
]

# MPFB2 facial & athletic morph targets (safely skipped if a target name isn't present in a given MPFB2 version)
FACIAL_TARGETS = [
    ("head/head-age-less", -0.15, 0.25),
    ("head/head-oval", -0.45, 0.45),
    ("head/head-round", -0.35, 0.35),
    ("head/head-rectangular", -0.35, 0.4),
    ("head/head-invertedtriangular", -0.3, 0.35),
    ("head/head-fat-decr-incr", -0.35, 0.22),
    ("chin/chin-width-decr-incr", -0.45, 0.45),
    ("chin/chin-height-decr-incr", -0.35, 0.4),
    ("chin/chin-prominent-decr-incr", -0.35, 0.45),
    ("chin/chin-jaw-drop", -0.25, 0.3),
    ("cheek/l-cheek-bones-decr-incr", -0.35, 0.45),
    ("cheek/r-cheek-bones-decr-incr", -0.35, 0.45),
    ("nose/nose-width1-decr-incr", -0.45, 0.45),
    ("nose/nose-width2-decr-incr", -0.45, 0.45),
    ("nose/nose-width3-decr-incr", -0.4, 0.4),
    ("nose/nose-scale-vert-decr-incr", -0.35, 0.35),
    ("nose/nose-scale-depth-decr-incr", -0.35, 0.4),
    ("nose/nose-point-up-down", -0.35, 0.35),
    ("nose/nose-hump-decr-incr", -0.25, 0.45),
    ("eyes/l-eye-scale-decr-incr", -0.28, 0.32),
    ("eyes/r-eye-scale-decr-incr", -0.28, 0.32),
    ("eyes/l-eye-move-in-out", -0.25, 0.25),
    ("eyes/r-eye-move-in-out", -0.25, 0.25),
    ("forehead/forehead-scale-vert-decr-incr", -0.3, 0.3),
    ("mouth/mouth-scale-horiz-decr-incr", -0.35, 0.35),
    ("mouth/mouth-upperlip-height-decr-incr", -0.3, 0.35),
    ("mouth/mouth-lowerlip-height-decr-incr", -0.3, 0.35),
    ("ears/l-ear-scale-decr-incr", -0.3, 0.3),
    ("ears/r-ear-scale-decr-incr", -0.3, 0.3),
]

SKIN_COLORS_BY_BAND = {
    "white": [(0.88, 0.72, 0.62, 1.0), (0.84, 0.66, 0.55, 1.0), (0.91, 0.77, 0.68, 1.0), (0.78, 0.60, 0.49, 1.0)],
    "black": [(0.26, 0.16, 0.11, 1.0), (0.34, 0.21, 0.14, 1.0), (0.42, 0.27, 0.18, 1.0), (0.20, 0.12, 0.08, 1.0)],
    "asian": [(0.86, 0.72, 0.58, 1.0), (0.81, 0.66, 0.52, 1.0), (0.89, 0.77, 0.64, 1.0), (0.74, 0.58, 0.44, 1.0)],
    "north_african": [(0.68, 0.49, 0.37, 1.0), (0.60, 0.42, 0.31, 1.0), (0.74, 0.56, 0.44, 1.0), (0.54, 0.37, 0.26, 1.0)],
}

HAIR_COLORS_BY_BAND = {
    "white": [(0.08, 0.06, 0.05, 1.0), (0.24, 0.15, 0.09, 1.0), (0.45, 0.31, 0.16, 1.0), (0.68, 0.54, 0.28, 1.0), (0.46, 0.17, 0.08, 1.0)],
    "black": [(0.04, 0.035, 0.03, 1.0), (0.07, 0.055, 0.045, 1.0), (0.12, 0.09, 0.07, 1.0)],
    "asian": [(0.04, 0.04, 0.045, 1.0), (0.08, 0.065, 0.055, 1.0), (0.15, 0.10, 0.08, 1.0)],
    "north_african": [(0.05, 0.04, 0.035, 1.0), (0.12, 0.08, 0.06, 1.0), (0.20, 0.13, 0.09, 1.0)],
}


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Batch-generate diverse MPFB2 athletes for Franchise-Manager.")
    parser.add_argument("--male", type=int, default=36, help="Number of unique Male athletes (default: 36)")
    parser.add_argument("--female", type=int, default=24, help="Number of unique Female athletes (default: 24)")
    parser.add_argument("--seed", type=int, default=2026, help="Deterministic RNG seed")
    parser.add_argument("--out-dir", default="public/models/players/mpfb2", help="Output directory for GLBs + manifest.json")
    parser.add_argument("--hero-tris", type=int, default=16000, help="Max tris for Hero GLB (0 = keep full)")
    parser.add_argument("--lod-tris", type=int, default=3800, help="Target tris for Mobile Match LOD GLB")
    parser.add_argument("--skip-lod", action="store_true", help="Skip exporting -lod.glb files")
    parser.add_argument("--skip-existing", action="store_true", help="Skip already exported GLB files")
    parser.add_argument("--draco", action="store_true", help="Enable Draco compression (off by default for zero-WASM GLTFLoader compatibility)")
    return parser.parse_args(argv)


def import_mpfb_services():
    """Locates MPFB2 across Blender 4.2+/5.x Extension namespaces or legacy addon install."""
    prefixes = [
        "bl_ext.blender_org.mpfb",
        "bl_ext.user_default.mpfb",
        "mpfb",
    ]
    # Also scan loaded modules in case user installed MPFB2 from a custom repo name
    for mod_name in list(sys.modules.keys()):
        if mod_name.endswith(".mpfb") or mod_name == "mpfb":
            if mod_name not in prefixes:
                prefixes.insert(0, mod_name)

    last_err = None
    for prefix in prefixes:
        try:
            human_mod = importlib.import_module(f"{prefix}.services.humanservice")
            target_mod = importlib.import_module(f"{prefix}.services.targetservice")
            rig_mod = importlib.import_module(f"{prefix}.services.rigservice")
            asset_mod = importlib.import_module(f"{prefix}.services.assetservice")
            print(f"[MPFB2] Loaded extension from `{prefix}`")
            return {
                "prefix": prefix,
                "HumanService": human_mod.HumanService,
                "TargetService": target_mod.TargetService,
                "RigService": rig_mod.RigService,
                "AssetService": asset_mod.AssetService,
            }
        except Exception as exc:
            last_err = exc

    raise RuntimeError(
        "MPFB2 extension not found in Blender! Please install it once via:\n"
        "  Blender -> Edit -> Preferences -> Get Extensions -> search 'MPFB' -> Install\n"
        f"Last import error: {last_err}"
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def list_mpfb_assets(asset_service, section: str):
    """Safely lists installed MPFB2 assets (hair, eyes, eyebrows, clothes, shoes, etc.)."""
    try:
        items = asset_service.list_mhclo_assets(section)
        if items:
            return list(items.values()) if isinstance(items, dict) else list(items)
    except Exception:
        pass
    try:
        items = asset_service.find_asset_files_matching_pattern(section, "*.mhclo")
        if items:
            return list(items)
    except Exception:
        pass
    return []


def filter_sport_clothes(paths, keywords):
    matched = [p for p in paths if any(k in os.path.basename(str(p)).lower() for k in keywords)]
    return matched if matched else paths


def try_load_mhclo(human_service, basemesh, path, asset_type):
    if not path:
        return None
    try:
        return human_service.add_mhclo_asset(str(path), basemesh, asset_type=asset_type, subdiv_levels=0)
    except Exception:
        try:
            return human_service.add_mhclo_asset(str(path), basemesh)
        except Exception:
            return None


def apply_pbr_tint(obj, rgba, roughness=0.52, metallic=0.04, name_hint=None):
    if not obj or obj.type != "MESH":
        return
    mat = bpy.data.materials.new(name=name_hint or f"Mat_{obj.name}")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def add_procedural_sport_kit_if_needed(basemesh, armature_obj, rng: random.Random):
    """
    If MPFB2's optional MakeHuman clothes pack isn't installed yet, adds clean
    vertex-weighted jersey & shorts proxy materials on torso/pelvis faces so
    `playerAssetManager.ts` can tint home/away club kits cleanly in 3D matches!
    """
    existing_clothes = [
        o for o in bpy.data.objects
        if o.type == "MESH" and o != basemesh and any(
            k in o.name.lower() for k in ("shirt", "jersey", "top", "short", "pant", "clothes", "tshirt", "tank")
        )
    ]
    if existing_clothes:
        # Ensure clean material names so Three.js jersey/shorts tinting finds them immediately
        for idx, c in enumerate(existing_clothes):
            lname = c.name.lower()
            is_bottom = any(k in lname for k in ("short", "pant", "trouser", "bottom", "legging"))
            mat_name = "AthleticShorts_Mat" if is_bottom else f"AthleticJersey_{idx}_Mat"
            rgba = (0.12, 0.14, 0.20, 1.0) if is_bottom else (0.18, 0.42, 0.85, 1.0)
            apply_pbr_tint(c, rgba, roughness=0.62 if is_bottom else 0.56, name_hint=mat_name)
        return

    # Fallback: assign dedicated Shirt & Shorts material slots directly on torso & upper-thigh polygons of basemesh
    if not basemesh or basemesh.type != "MESH":
        return
    me = basemesh.data
    bbox = [basemesh.matrix_world @ Vector(c) for c in basemesh.bound_box]
    min_z = min(v.z for v in bbox)
    max_z = max(v.z for v in bbox)
    h = max(0.5, max_z - min_z)

    # Ensure skin material is slot 0
    if len(me.materials) == 0:
        skin_mat = bpy.data.materials.new("SkinBody_Mat")
        skin_mat.use_nodes = True
        me.materials.append(skin_mat)

    jersey_mat = bpy.data.materials.new("AthleticJersey_Mat")
    jersey_mat.use_nodes = True
    bsdf_j = jersey_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf_j:
        bsdf_j.inputs["Base Color"].default_value = (0.18, 0.42, 0.85, 1.0)
        bsdf_j.inputs["Roughness"].default_value = 0.58
    me.materials.append(jersey_mat)
    jersey_idx = len(me.materials) - 1

    shorts_mat = bpy.data.materials.new("AthleticShorts_Mat")
    shorts_mat.use_nodes = True
    bsdf_s = shorts_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf_s:
        bsdf_s.inputs["Base Color"].default_value = (0.10, 0.13, 0.20, 1.0)
        bsdf_s.inputs["Roughness"].default_value = 0.64
    me.materials.append(shorts_mat)
    shorts_idx = len(me.materials) - 1

    boots_mat = bpy.data.materials.new("AthleticBoots_Mat")
    boots_mat.use_nodes = True
    bsdf_b = boots_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf_b:
        boot_col = rng.choice([(0.08, 0.09, 0.12, 1.0), (0.90, 0.92, 0.95, 1.0), (0.12, 0.55, 0.95, 1.0)])
        bsdf_b.inputs["Base Color"].default_value = boot_col
        bsdf_b.inputs["Roughness"].default_value = 0.36
    me.materials.append(boots_mat)
    boots_idx = len(me.materials) - 1

    for poly in me.polygons:
        c = basemesh.matrix_world @ poly.center
        rel_z = (c.z - min_z) / h
        abs_x = abs(c.x)
        # Torso & short-sleeve jersey zone
        if 0.53 <= rel_z <= 0.81 and abs_x <= 0.28:
            poly.material_index = jersey_idx
        # Athletic shorts zone
        elif 0.34 <= rel_z < 0.53:
            poly.material_index = shorts_idx
        # Cleats / sneakers zone
        elif rel_z <= 0.075:
            poly.material_index = boots_idx

    _ = armature_obj


def remap_armature_to_mixamo(armature_obj):
    if not armature_obj or armature_obj.type != "ARMATURE":
        return
    for pb in armature_obj.pose.bones:
        pb.custom_shape = None
    for bone in armature_obj.data.bones:
        key = bone.name.lower().strip()
        if key in MPFB2_TO_MIXAMO:
            bone.name = MPFB2_TO_MIXAMO[key]


def strip_widgets():
    for obj in list(bpy.data.objects):
        if obj.type in {"CAMERA", "LIGHT", "EMPTY"} and obj.parent is None:
            bpy.data.objects.remove(obj, do_unlink=True)
        elif obj.type == "MESH" and (obj.hide_render or obj.hide_viewport or WIDGET_RE.search(obj.name)):
            bpy.data.objects.remove(obj, do_unlink=True)


def normalize_height_and_ground(armature_obj, meshes, target_height: float):
    bpy.context.view_layer.update()
    min_z = 1e9
    max_z = -1e9
    xs = []
    ys = []
    for obj in meshes:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            min_z = min(min_z, w.z)
            max_z = max(max_z, w.z)
            xs.append(w.x)
            ys.append(w.y)
    cur_h = max(0.01, max_z - min_z)
    scale_f = target_height / cur_h
    cx = (min(xs) + max(xs)) * 0.5 if xs else 0.0
    cy = (min(ys) + max(ys)) * 0.5 if ys else 0.0

    roots = [armature_obj] if armature_obj else [o for o in meshes if o.parent is None]
    for r in roots:
        r.scale = (r.scale.x * scale_f, r.scale.y * scale_f, r.scale.z * scale_f)
        r.location.x -= cx * scale_f
        r.location.y -= cy * scale_f
        r.location.z -= min_z * scale_f
    bpy.context.view_layer.update()


def total_tris(meshes) -> int:
    deps = bpy.context.evaluated_depsgraph_get()
    total = 0
    for obj in meshes:
        ev = obj.evaluated_get(deps)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        ev.to_mesh_clear()
    return total


def bake_shape_keys_and_mask(meshes):
    """Bakes MPFB2 facial/body morph targets into static mesh vertices and clears shape-key
    buffers (eliminating 4–5 MB of unused morph-target bloat and allowing Decimate to apply)."""
    for obj in meshes:
        if obj.type != "MESH" or not obj.data:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

        if obj.data.shape_keys and len(obj.data.shape_keys.key_blocks) > 0:
            mod_states = [(m, m.show_viewport) for m in obj.modifiers]
            for m, _ in mod_states:
                m.show_viewport = False
            try:
                depsgraph = bpy.context.evaluated_depsgraph_get()
                eval_obj = obj.evaluated_get(depsgraph)
                eval_me = eval_obj.to_mesh()
                if len(eval_me.vertices) == len(obj.data.vertices):
                    coords = [0.0] * (len(eval_me.vertices) * 3)
                    eval_me.vertices.foreach_get("co", coords)
                    obj.shape_key_clear()
                    obj.data.vertices.foreach_set("co", coords)
                    obj.data.update()
                eval_obj.to_mesh_clear()
            except Exception as e:
                print(f"[MPFB2] Warning baking shape keys on {obj.name}: {e}")
            finally:
                for m, prev in mod_states:
                    m.show_viewport = prev

        # Apply MASK modifiers (hides helper geometry cleanly) while keeping ARMATURE live
        for mod in list(obj.modifiers):
            if mod.type == "MASK":
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception:
                    pass


def cap_texture_resolution(max_dim: int):
    """Downscales large MPFB2 textures so Hero (<=1024px) and Match LOD (<=512px) stay fast on phones."""
    for img in bpy.data.images:
        if img.source not in {"FILE", "GENERATED"}:
            continue
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0 or max(w, h) <= max_dim:
            continue
        scale = max_dim / float(max(w, h))
        new_w = max(64, int(round(w * scale)))
        new_h = max(64, int(round(h * scale)))
        try:
            img.scale(new_w, new_h)
        except Exception:
            pass


def decimate_meshes(meshes, target_tris: int):
    if target_tris <= 0:
        return
    cur = total_tris(meshes)
    if cur <= target_tris:
        return
    ratio = max(0.14, min(0.95, target_tris / float(cur)))
    for obj in meshes:
        if obj.type != "MESH" or not obj.data or len(obj.data.polygons) < 60:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        mod = obj.modifiers.new(name="FM_MobileLOD", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        try:
            bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
        except Exception:
            pass
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            pass


def export_glb(filepath: str, use_draco: bool):
    os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
    kwargs = dict(
        filepath=filepath,
        export_format="GLB",
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_all_influences=False,
        export_animations=False,
        export_morph=False,
        export_yup=True,
        export_apply=False,
        export_image_format="WEBP",
        export_image_quality=76,
    )
    if use_draco:
        kwargs["export_draco_mesh_compression_enable"] = True
        kwargs["export_draco_mesh_compression_level"] = 6
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError:
        # Fallback if a Blender build omits export_image_format/quality kwargs
        kwargs.pop("export_image_format", None)
        kwargs.pop("export_image_quality", None)
        bpy.ops.export_scene.gltf(**kwargs)


def generate_single_athlete(mpfb, gender: str, band: str, idx: int, rng: random.Random, args, asset_pools):
    clear_scene()
    HumanService = mpfb["HumanService"]
    TargetService = mpfb["TargetService"]
    RigService = mpfb["RigService"]

    # 1. Create base MPFB2 human with clean athletic macro parameters
    basemesh = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
    )

    macro = {
        "gender": 1.0 if gender == "male" else 0.0,
        "age": rng.uniform(0.20, 0.42),       # prime athletic age ~19–33
        "muscle": rng.uniform(0.58, 0.88) if gender == "male" else rng.uniform(0.45, 0.72),
        "weight": rng.uniform(0.32, 0.56),    # lean-to-sturdy athlete
        "height": rng.uniform(0.42, 0.78),
        "proportions": rng.uniform(0.42, 0.68),
    }

    band_ranges = dict(APPEARANCE_BANDS).get(band, dict(APPEARANCE_BANDS)["white"])
    raw_eth = {k: rng.uniform(lo, hi) for k, (lo, hi) in band_ranges.items()}
    eth_sum = sum(raw_eth.values()) or 1.0
    for k, v in raw_eth.items():
        macro[k] = v / eth_sum

    try:
        TargetService.set_macro_info_dict(basemesh, macro)
    except Exception:
        for k, v in macro.items():
            try:
                TargetService.set_macro_detail(basemesh, k, v)
            except Exception:
                pass

    # 2. Randomize 25+ facial bone targets so NO two faces look alike!
    for target_name, lo, hi in FACIAL_TARGETS:
        val = rng.uniform(lo, hi)
        try:
            TargetService.load_target(basemesh, target_name, weight=val)
        except Exception:
            try:
                TargetService.set_target_value(basemesh, target_name, val)
            except Exception:
                pass

    try:
        TargetService.reapply_all_details(basemesh)
    except Exception:
        pass

    # Apply realistic skin base color + natural roughness (0.50–0.58)
    skin_rgba = rng.choice(SKIN_COLORS_BY_BAND[band])
    skin_jitter = tuple(
        max(0.04, min(0.96, skin_rgba[c] + rng.uniform(-0.04, 0.04))) if c < 3 else 1.0
        for c in range(4)
    )
    apply_pbr_tint(basemesh, skin_jitter, roughness=rng.uniform(0.48, 0.58), metallic=0.02, name_hint="SkinBody_Mat")

    # 3. Attach MPFB2 GameEngine rig (clean Mixamo-compatible hierarchy!)
    armature_obj = None
    for rig_name in ("game_engine", "mixamo", "default"):
        try:
            armature_obj = HumanService.add_builtin_rig(basemesh, rig_name, import_weights=True)
            if armature_obj:
                break
        except Exception:
            pass
    if armature_obj is None:
        try:
            armature_obj = RigService.add_rig(basemesh, "game_engine")
        except Exception:
            pass

    # 4. Equip randomized eyes, eyebrows, hair, optional beard & athletic clothes (if MPFB2 asset packs installed)
    hair_rgba = rng.choice(HAIR_COLORS_BY_BAND[band])
    for section, asset_type in [("eyes", "Eyes"), ("eyebrows", "Eyebrows"), ("eyelashes", "Eyelashes"), ("teeth", "Teeth")]:
        pool = asset_pools.get(section, [])
        if pool:
            obj = try_load_mhclo(HumanService, basemesh, rng.choice(pool), asset_type)
            if obj and section == "eyebrows":
                apply_pbr_tint(obj, hair_rgba, roughness=0.68, name_hint="Eyebrow_Mat")

    hair_pool = asset_pools.get("hair", [])
    if hair_pool:
        hair_obj = try_load_mhclo(HumanService, basemesh, rng.choice(hair_pool), "Hair")
        if hair_obj:
            apply_pbr_tint(hair_obj, hair_rgba, roughness=0.58, name_hint="Hair_Mat")

    if gender == "male" and asset_pools.get("beard") and rng.random() < 0.35:
        beard_obj = try_load_mhclo(HumanService, basemesh, rng.choice(asset_pools["beard"]), "Clothes")
        if beard_obj:
            apply_pbr_tint(beard_obj, hair_rgba, roughness=0.65, name_hint="Beard_Mat")

    top_pool = filter_sport_clothes(asset_pools.get("clothes", []), ["shirt", "tshirt", "jersey", "tank", "polo", "top"])
    bot_pool = filter_sport_clothes(asset_pools.get("clothes", []), ["short", "pant", "trouser", "sport"])
    shoe_pool = asset_pools.get("shoes", [])
    if top_pool:
        try_load_mhclo(HumanService, basemesh, rng.choice(top_pool), "Clothes")
    if bot_pool:
        try_load_mhclo(HumanService, basemesh, rng.choice(bot_pool), "Clothes")
    if shoe_pool:
        try_load_mhclo(HumanService, basemesh, rng.choice(shoe_pool), "Shoes")

    add_procedural_sport_kit_if_needed(basemesh, armature_obj, rng)

    # 5. Clean widgets, remap bones to Mixamo, bake shape keys/mask, normalize height & ground boots flush on z=0
    strip_widgets()
    remap_armature_to_mixamo(armature_obj)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bake_shape_keys_and_mask(meshes)
    target_h = rng.uniform(1.76, 1.94) if gender == "male" else rng.uniform(1.64, 1.80)
    normalize_height_and_ground(armature_obj, meshes, target_h)

    key = f"mpfb2-{gender}-{idx:02d}"
    hero_path = os.path.join(args.out_dir, f"{key}.glb")
    lod_path = os.path.join(args.out_dir, f"{key}-lod.glb")

    cap_texture_resolution(1024)
    if args.hero_tris > 0:
        decimate_meshes(meshes, args.hero_tris)
    export_glb(hero_path, args.draco)

    if not args.skip_lod:
        cap_texture_resolution(512)
        decimate_meshes(meshes, args.lod_tris)
        export_glb(lod_path, args.draco)

    rel_hero = hero_path.replace("\\", "/")
    rel_lod = lod_path.replace("\\", "/")
    if rel_hero.startswith("public/"):
        rel_hero = rel_hero[len("public/") :]
    if rel_lod.startswith("public/"):
        rel_lod = rel_lod[len("public/") :]

    return {
        "key": key,
        "path": rel_hero,
        "lodPath": rel_lod if not args.skip_lod else rel_hero,
        "band": band,
        "gender": gender,
    }


def main():
    args = parse_args()
    mpfb = import_mpfb_services()
    rng = random.Random(args.seed)
    os.makedirs(args.out_dir, exist_ok=True)

    # Discover installed MPFB2 asset packs once before looping
    asset_svc = mpfb["AssetService"]
    asset_pools = {
        sec: list_mpfb_assets(asset_svc, sec)
        for sec in ("hair", "eyes", "eyebrows", "eyelashes", "teeth", "clothes", "shoes", "beard")
    }
    print("[MPFB2] Discovered asset counts:", {k: len(v) for k, v in asset_pools.items()})

    manifest = {"version": 1, "male": [], "female": []}

    plan = [("male", args.male), ("female", args.female)]
    for gender, count in plan:
        for i in range(1, count + 1):
            band = BAND_CYCLE[(i - 1) % len(BAND_CYCLE)]
            key = f"mpfb2-{gender}-{i:02d}"
            hero_path = os.path.join(args.out_dir, f"{key}.glb")
            lod_path = os.path.join(args.out_dir, f"{key}-lod.glb")

            if args.skip_existing and os.path.exists(hero_path) and (args.skip_lod or os.path.exists(lod_path)):
                rel_hero = hero_path.replace("\\", "/")
                rel_lod = lod_path.replace("\\", "/")
                if rel_hero.startswith("public/"):
                    rel_hero = rel_hero[len("public/") :]
                if rel_lod.startswith("public/"):
                    rel_lod = rel_lod[len("public/") :]
                manifest[gender].append({
                    "key": key,
                    "path": rel_hero,
                    "lodPath": rel_lod if not args.skip_lod else rel_hero,
                    "band": band,
                    "gender": gender,
                })
                print(f"[MPFB2] Skipped existing {key}")
                continue

            print(f"[MPFB2] Generating {gender} {i}/{count}: {key} (band={band})...")
            entry = generate_single_athlete(mpfb, gender, band, i, rng, args, asset_pools)
            manifest[gender].append(entry)

    manifest_path = os.path.join(args.out_dir, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"[MPFB2] Done! Wrote {len(manifest['male'])} male + {len(manifest['female'])} female entries to {manifest_path}")


if __name__ == "__main__":
    main()
