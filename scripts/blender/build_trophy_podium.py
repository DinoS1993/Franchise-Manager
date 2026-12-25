"""
Builds & Cycles-bakes `public/models/baked/trophy-podium-baked.glb` (2K WebP lightmap)
for the Championship Trophy Lift Ceremony.

Architectural upgrade (replaces plain stacked cylinders with a broadcast finals stage):
  - Multi-tier beveled dark slate & brushed-titanium stage deck (lower r=3.95m @ y=0.22m,
    upper r=2.75m @ y=0.40m) with flanking 3-step entrance staircases & chrome handrails
  - Sculpted fluted trophy plinth (center, top at y = 1.02m) with dark obsidian base & glass cap
  - Soaring curved aluminum overhead championship truss arch behind the squad with 8 stage
    spotlight cans & glowing lenses + 6 rim floor uplight canisters
  - Preserves unbaked `RingClub`, `RingGoldUpper`, `RingGoldPedestal`, and `StageLED` fascia
    meshes for live club color, sponsor graphics, and bloom tinting in Three.js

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
    add_spot_light,
    bake_and_export_glb,
    ensure_dirs,
    make_pbr_mat,
    remove_objects,
    render_preview,
    reset_scene,
    spawn_scale_mannequin,
)


def create_arch_tube(name, radius, y_offset, tube_r, start_deg, end_deg, steps, mat):
    curve_data = bpy.data.curves.new(f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = tube_r
    curve_data.bevel_resolution = 5
    spline = curve_data.splines.new("POLY")
    spline.points.add(steps)
    for i in range(steps + 1):
        t = i / steps
        ang = math.radians(start_deg + (end_deg - start_deg) * t)
        x = math.cos(ang) * radius
        z = 0.22 + math.sin(ang) * radius * 0.92
        spline.points[i].co = (x, y_offset, z, 1.0)
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    mesh_obj.data.materials.append(mat)
    return mesh_obj


def build():
    ensure_dirs()
    reset_scene()

    baked = []
    unbaked = []

    mat_dark_metal = make_pbr_mat(
        "BrushedTitaniumDark", (0.075, 0.095, 0.135), roughness=0.28, metallic=0.80,
        noise_scale=6.0, noise_color_var=0.14, bump_strength=0.03, pattern="BRUSHED"
    )
    mat_slate = make_pbr_mat(
        "StageMarbleSlate", (0.045, 0.062, 0.098), roughness=0.32, metallic=0.28,
        noise_scale=2.5, noise_color_var=0.20, bump_strength=0.04
    )
    mat_chrome = make_pbr_mat(
        "StageChrome", (0.58, 0.62, 0.68), roughness=0.20, metallic=0.92,
        noise_scale=8.0, noise_color_var=0.08, pattern="BRUSHED"
    )
    mat_housing = make_pbr_mat(
        "SpotHousing", (0.06, 0.07, 0.09), roughness=0.34, metallic=0.78
    )
    mat_spot_lens = make_pbr_mat(
        "StageSpotLens", (1.0, 0.94, 0.80), emission=(1.0, 0.92, 0.74), emission_strength=7.5
    )

    # Lower circular stage deck (r=3.95m, h=0.22m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=3.95, depth=0.22, location=(0, 0, 0.11))
    lower = bpy.context.active_object
    lower.name = "LowerTier"
    add_bevel(lower, 0.022, 3)
    lower.data.materials.append(mat_dark_metal)
    baked.append(lower)

    # Architectural radial rib fins around lower stage skirt (breaks up cylinder silhouette)
    for ri in range(16):
        ang = ri * (math.pi * 2 / 16)
        rx = math.cos(ang) * 3.94
        ry = math.sin(ang) * 3.94
        bpy.ops.mesh.primitive_cube_add(size=1, location=(rx, ry, 0.11), rotation=(0, 0, ang))
        rib = bpy.context.active_object
        rib.scale = (0.14, 0.08, 0.22)
        add_bevel(rib, 0.008, 2)
        rib.data.materials.append(mat_chrome)
        baked.append(rib)

    # Upper winner's stage deck (r=2.75m, z=0.22..0.40m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=2.75, depth=0.18, location=(0, 0, 0.31))
    upper = bpy.context.active_object
    upper.name = "UpperTier"
    add_bevel(upper, 0.02, 3)
    upper.data.materials.append(mat_slate)
    baked.append(upper)

    # Flanking 2-step championship entrance staircases (left & right sides)
    for side in (-1, 1):
        for step_idx in range(2):
            sx = side * (4.10 + step_idx * 0.36)
            sz = 0.075 + (1 - step_idx) * 0.075
            bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, 0.15, sz))
            st = bpy.context.active_object
            st.scale = (0.42, 1.35, 0.15)
            add_bevel(st, 0.01, 2)
            st.data.materials.append(mat_dark_metal)
            baked.append(st)

    # Sculpted Fluted Championship Trophy Plinth (center, top at z = 1.02m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.62, depth=0.10, location=(0, 0, 0.45))
    ped_base = bpy.context.active_object
    add_bevel(ped_base, 0.015, 3)
    ped_base.data.materials.append(mat_slate)
    baked.append(ped_base)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.44, depth=0.48, location=(0, 0, 0.74))
    ped_core = bpy.context.active_object
    ped_core.name = "TrophyPedestal"
    add_bevel(ped_core, 0.014, 3)
    ped_core.data.materials.append(mat_dark_metal)
    baked.append(ped_core)

    # 8 brushed-chrome vertical flutes around trophy pedestal
    for fi in range(8):
        ang = fi * (math.pi * 2 / 8)
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(math.cos(ang) * 0.45, math.sin(ang) * 0.45, 0.74),
            rotation=(0, 0, ang),
        )
        flute = bpy.context.active_object
        flute.scale = (0.04, 0.055, 0.46)
        add_bevel(flute, 0.006, 2)
        flute.data.materials.append(mat_chrome)
        baked.append(flute)

    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.50, depth=0.045, location=(0, 0, 0.998))
    ped_cap = bpy.context.active_object
    add_bevel(ped_cap, 0.01, 3)
    ped_cap.data.materials.append(mat_chrome)
    baked.append(ped_cap)

    # Soaring Curved Overhead Championship Truss Arch (behind squad at Blender +Y = Three.js -Z)
    arch_y = 2.45
    baked.append(create_arch_tube("ArchOuterFront", 4.35, arch_y - 0.16, 0.055, 8, 172, 28, mat_chrome))
    baked.append(create_arch_tube("ArchOuterBack", 4.35, arch_y + 0.16, 0.055, 8, 172, 28, mat_chrome))
    baked.append(create_arch_tube("ArchInnerFront", 3.92, arch_y - 0.16, 0.042, 8, 172, 28, mat_dark_metal))
    baked.append(create_arch_tube("ArchInnerBack", 3.92, arch_y + 0.16, 0.042, 8, 172, 28, mat_dark_metal))

    # Cross struts + 8 angled stage spotlight cans along the overhead arch
    for ti in range(13):
        ang = math.radians(16 + ti * (148 / 12))
        mid_r = 4.13
        cx = math.cos(ang) * mid_r
        cz = 0.22 + math.sin(ang) * mid_r * 0.92
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, arch_y, cz), rotation=(0, -ang + math.pi / 2, 0))
        strut = bpy.context.active_object
        strut.scale = (0.045, 0.36, 0.44)
        strut.data.materials.append(mat_dark_metal)
        baked.append(strut)

        if ti in (1, 3, 5, 6, 7, 9, 11):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16,
                radius=0.10,
                depth=0.25,
                location=(cx * 0.94, arch_y - 0.28, cz - 0.12),
                rotation=(math.radians(32), 0, 0),
            )
            can = bpy.context.active_object
            add_bevel(can, 0.008, 2)
            can.data.materials.append(mat_housing)
            baked.append(can)

            bpy.ops.mesh.primitive_cylinder_add(
                vertices=16,
                radius=0.075,
                depth=0.02,
                location=(cx * 0.94, arch_y - 0.35, cz - 0.22),
                rotation=(math.radians(32), 0, 0),
            )
            lens = bpy.context.active_object
            lens.data.materials.append(mat_spot_lens)
            baked.append(lens)

    # 6 rim floor uplight canisters around stage edge
    for idx, ang_deg in enumerate((-145, -100, -45, 45, 100, 145)):
        rad = math.radians(ang_deg)
        ux = math.cos(rad) * 3.60
        uy = math.sin(rad) * 3.60
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.13, depth=0.14, location=(ux, uy, 0.27))
        housing = bpy.context.active_object
        housing.name = f"UplightHousing_{idx}"
        add_bevel(housing, 0.01, 2)
        housing.data.materials.append(mat_housing)
        baked.append(housing)

    # UNBAKED RUNTIME EMISSIVE RINGS & FRONT LED FASCIA
    mat_club = make_pbr_mat(
        "RingClubMat", (0.15, 0.65, 1.0), roughness=0.2, emission=(0.15, 0.65, 1.0), emission_strength=2.4
    )
    mat_gold = make_pbr_mat(
        "RingGoldMat", (1.0, 0.76, 0.16), roughness=0.18, metallic=0.88, emission=(1.0, 0.72, 0.12), emission_strength=2.0
    )

    bpy.ops.mesh.primitive_torus_add(
        major_segments=72, minor_segments=14, major_radius=3.96, minor_radius=0.038, location=(0, 0, 0.22)
    )
    ring_club = bpy.context.active_object
    ring_club.name = "RingClub"
    ring_club.data.materials.append(mat_club)
    unbaked.append(ring_club)

    bpy.ops.mesh.primitive_torus_add(
        major_segments=72, minor_segments=14, major_radius=2.76, minor_radius=0.03, location=(0, 0, 0.40)
    )
    ring_gold_upper = bpy.context.active_object
    ring_gold_upper.name = "RingGoldUpper"
    ring_gold_upper.data.materials.append(mat_gold)
    unbaked.append(ring_gold_upper)

    bpy.ops.mesh.primitive_torus_add(
        major_segments=48, minor_segments=12, major_radius=0.505, minor_radius=0.022, location=(0, 0, 1.02)
    )
    ring_gold_ped = bpy.context.active_object
    ring_gold_ped.name = "RingGoldPedestal"
    ring_gold_ped.data.materials.append(mat_gold)
    unbaked.append(ring_gold_ped)

    # Curved front LED banner mounted on lower front arc (Blender -Y = Three.js +Z facing camera)
    bpy.ops.mesh.primitive_plane_add(
        size=1, location=(0, -3.99, 0.12), rotation=(math.radians(90), 0, 0)
    )
    stage_led = bpy.context.active_object
    stage_led.name = "StageLED"
    stage_led.scale = (3.4, 0.18, 1.0)
    stage_led.data.materials.append(mat_club)
    unbaked.append(stage_led)

    # Balanced championship Cycles stage lighting (preserves dark slate & brushed titanium contrast)
    bg = bpy.context.scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.012, 0.018, 0.036, 1.0)
        bg.inputs[1].default_value = 0.25
    add_area_light("TopWarm", (2.8, -3.5, 6.8), (35, 0, 35), energy=360, size_x=3.8, size_y=3.8, color=(1.0, 0.94, 0.82))
    add_area_light("RimCool", (-4.2, 4.2, 5.2), (-42, 0, -45), energy=280, size_x=4.5, size_y=2.2, color=(0.55, 0.82, 1.0))
    add_spot_light("TrophyCenterSpot", (0, -0.5, 5.2), (0, 0, 1.0), energy=460, spot_deg=34, color=(1.0, 0.93, 0.78))

    # 1.80m Scale Mannequin Verification Renders BEFORE baking
    mannequins = []
    mannequins.extend(spawn_scale_mannequin(location=(-1.2, 1.1, 0.40), seated=False))
    mannequins.extend(spawn_scale_mannequin(location=(1.2, 1.1, 0.40), seated=False))
    render_preview("CamPrimary", (0, -8.8, 1.85), (0, 0, 1.4), os.path.join(PREVIEW_DIR, "trophy_podium_primary.png"), lens_mm=50)
    render_preview("CamWide", (6.8, -7.6, 4.8), (0, 0, 1.1), os.path.join(PREVIEW_DIR, "trophy_podium_wide.png"), lens_mm=34)
    remove_objects(mannequins)

    bake_and_export_glb(
        baked,
        unbaked,
        os.path.join(BAKED_DIR, "trophy-podium-baked.glb"),
        tex_size=2048,
        baked_roughness=0.44,
        baked_metallic=0.28,
        mesh_name="BakedArchitecture_Night",
    )


if __name__ == "__main__":
    build()
