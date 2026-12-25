"""
Builds & Cycles-bakes `public/models/baked/trophy-podium-baked.glb` for the Championship Trophy Lift.
Dimensions match `TrophyCeremony3DStage.tsx` 1:1:
  - Lower tier radius 3.85m, height 0.22m
  - Upper tier radius 2.70m, top y = 0.40m
  - Central trophy pedestal radius 0.46m, top y = 1.02m
Preserves unbaked `RingClub` and `RingGold` toruses for live club emissive & bloom tinting.

Run locally:
  blender --background --python scripts/blender/build_trophy_podium.py
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from bake_utils import (
    BAKED_DIR,
    PREVIEW_DIR,
    add_area_light,
    add_bevel,
    bake_and_export_glb,
    ensure_dirs,
    make_pbr_mat,
    remove_objects,
    render_preview,
    reset_scene,
    spawn_scale_mannequin,
)


def build():
    ensure_dirs()
    reset_scene()

    baked = []
    unbaked = []

    mat_dark_metal = make_pbr_mat("BrushedDarkMetal", (0.06, 0.08, 0.12), roughness=0.28, metallic=0.78)
    mat_slate = make_pbr_mat("DarkSlateStage", (0.05, 0.07, 0.11), roughness=0.44, metallic=0.35)
    mat_housing = make_pbr_mat("UplightHousing", (0.09, 0.11, 0.15), roughness=0.32, metallic=0.82)

    # Lower circular tier (r=3.85m, h=0.22m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=3.85, depth=0.22, location=(0, 0, 0.11))
    lower = bpy.context.active_object
    lower.name = "LowerTier"
    add_bevel(lower, 0.018, 3)
    lower.data.materials.append(mat_dark_metal)
    baked.append(lower)

    # Upper circular tier (r=2.70m, z from 0.22m to 0.40m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=2.70, depth=0.18, location=(0, 0, 0.31))
    upper = bpy.context.active_object
    upper.name = "UpperTier"
    add_bevel(upper, 0.016, 3)
    upper.data.materials.append(mat_slate)
    baked.append(upper)

    # Central trophy pedestal (r=0.46m, z from 0.40m to 1.02m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.46, depth=0.62, location=(0, 0, 0.71))
    pedestal = bpy.context.active_object
    pedestal.name = "TrophyPedestal"
    add_bevel(pedestal, 0.018, 3)
    pedestal.data.materials.append(mat_dark_metal)
    baked.append(pedestal)

    # 4 sleek rim uplight housings around lower edge
    for idx, ang_deg in enumerate((-130, -50, 50, 130)):
        rad = math.radians(ang_deg)
        ux = math.cos(rad) * 3.55
        uy = math.sin(rad) * 3.55
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.14, depth=0.14, location=(ux, uy, 0.26))
        housing = bpy.context.active_object
        housing.name = f"UplightHousing_{idx}"
        add_bevel(housing, 0.01, 2)
        housing.data.materials.append(mat_housing)
        baked.append(housing)

    # UNBAKED RUNTIME EMISSIVE RINGS (`RingClub` + `RingGold`)
    mat_club = make_pbr_mat("RingClubMat", (0.15, 0.65, 1.0), roughness=0.2, emission=(0.15, 0.65, 1.0), emission_strength=2.2)
    mat_gold = make_pbr_mat("RingGoldMat", (1.0, 0.76, 0.16), roughness=0.18, metallic=0.88, emission=(1.0, 0.72, 0.12), emission_strength=1.8)

    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=14, major_radius=3.86, minor_radius=0.036, location=(0, 0, 0.22))
    ring_club = bpy.context.active_object
    ring_club.name = "RingClub"
    ring_club.data.materials.append(mat_club)
    unbaked.append(ring_club)

    bpy.ops.mesh.primitive_torus_add(major_segments=64, minor_segments=14, major_radius=2.71, minor_radius=0.028, location=(0, 0, 0.40))
    ring_gold_upper = bpy.context.active_object
    ring_gold_upper.name = "RingGoldUpper"
    ring_gold_upper.data.materials.append(mat_gold)
    unbaked.append(ring_gold_upper)

    bpy.ops.mesh.primitive_torus_add(major_segments=48, minor_segments=12, major_radius=0.47, minor_radius=0.022, location=(0, 0, 1.02))
    ring_gold_ped = bpy.context.active_object
    ring_gold_ped.name = "RingGoldPedestal"
    ring_gold_ped.data.materials.append(mat_gold)
    unbaked.append(ring_gold_ped)

    # Studio championship lighting for bake
    add_area_light("TopWarm", (2.5, -3.5, 6.2), (35, 0, 35), energy=900, size_x=3.5, size_y=3.5, color=(1.0, 0.94, 0.82))
    add_area_light("RimCool", (-4.0, 4.0, 4.8), (-42, 0, -45), energy=650, size_x=4.0, size_y=2.0, color=(0.55, 0.82, 1.0))

    # 1.80m Scale Mannequin Verification Renders BEFORE baking
    mannequins = []
    mannequins.extend(spawn_scale_mannequin(location=(-1.2, 1.1, 0.40), seated=False))
    mannequins.extend(spawn_scale_mannequin(location=(1.2, 1.1, 0.40), seated=False))
    render_preview("CamPrimary", (0, -8.4, 2.0), (0, 0, 1.35), os.path.join(PREVIEW_DIR, "trophy_podium_primary.png"), lens_mm=48)
    render_preview("CamWide", (6.5, -7.2, 4.8), (0, 0, 0.85), os.path.join(PREVIEW_DIR, "trophy_podium_wide.png"), lens_mm=34)
    remove_objects(mannequins)

    bake_and_export_glb(baked, unbaked, os.path.join(BAKED_DIR, "trophy-podium-baked.glb"), tex_size=1024)


if __name__ == "__main__":
    build()
