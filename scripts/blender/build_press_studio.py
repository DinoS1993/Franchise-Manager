"""
Builds & Cycles-bakes `public/models/baked/press-studio-baked.glb` (2K WebP lightmap)
for the Star Signing Broadcast Press Conference.

Features:
  - Architectural beveled dark-walnut & brushed-titanium broadcast desk + leather contract folder
  - Dual curved Bezier gooseneck broadcast microphones with glowing red LIVE collars
  - Executive curved leather chair with chrome 5-star base
  - Warm vertical oak/walnut acoustic slat walls flanking the press backdrop
  - Overhead aluminum lighting truss with 6 angled spotlight housings
  - Preserves unbaked `SponsorWall`, `HeaderLED`, and `DeskAccentStrip` for live club branding

Run locally:
  blender --background --python scripts/blender/build_press_studio.py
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


def create_gooseneck_mic(name, base_x, base_y, desk_top_z, mat_metal, mat_foam, mat_red_led):
    objs = []
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=0.052, depth=0.022, location=(base_x, base_y, desk_top_z + 0.011)
    )
    base = bpy.context.active_object
    base.name = f"{name}_Base"
    add_bevel(base, 0.004, 2)
    base.data.materials.append(mat_metal)
    objs.append(base)

    # Red ON-AIR collar ring
    bpy.ops.mesh.primitive_torus_add(
        major_segments=20,
        minor_segments=8,
        major_radius=0.036,
        minor_radius=0.004,
        location=(base_x, base_y, desk_top_z + 0.024),
    )
    ring = bpy.context.active_object
    ring.name = f"{name}_LiveRing"
    ring.data.materials.append(mat_red_led)
    objs.append(ring)

    # Smooth Bezier gooseneck stem
    curve_data = bpy.data.curves.new(f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.0065
    curve_data.bevel_resolution = 5
    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(2)
    pts = [
        (base_x, base_y, desk_top_z + 0.022),
        (base_x * 0.96, base_y - 0.03, desk_top_z + 0.18),
        (base_x * 0.78, base_y + 0.11, desk_top_z + 0.27),
    ]
    for i, co in enumerate(pts):
        bp = spline.bezier_points[i]
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"

    curve_obj = bpy.data.objects.new(f"{name}_Stem", curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.ops.object.select_all(action="DESELECT")
    curve_obj.select_set(True)
    bpy.context.view_layer.objects.active = curve_obj
    bpy.ops.object.convert(target="MESH")
    stem = bpy.context.active_object
    stem.data.materials.append(mat_metal)
    objs.append(stem)

    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=16,
        ring_count=12,
        radius=0.024,
        location=(base_x * 0.78, base_y + 0.125, desk_top_z + 0.275),
    )
    foam = bpy.context.active_object
    foam.name = f"{name}_Foam"
    foam.scale = (0.85, 1.4, 0.85)
    foam.data.materials.append(mat_foam)
    objs.append(foam)
    return objs


def create_spotlight_can(name, loc, aim_tilt_deg, mat_metal, mat_lens):
    objs = []
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=18,
        radius=0.095,
        depth=0.24,
        location=loc,
        rotation=(math.radians(aim_tilt_deg), 0, 0),
    )
    can = bpy.context.active_object
    can.name = f"{name}_Can"
    add_bevel(can, 0.008, 2)
    can.data.materials.append(mat_metal)
    objs.append(can)

    bpy.ops.mesh.primitive_cylinder_add(
        vertices=18,
        radius=0.075,
        depth=0.02,
        location=(loc[0], loc[1] + math.sin(math.radians(aim_tilt_deg)) * 0.11, loc[2] - math.cos(math.radians(aim_tilt_deg)) * 0.11),
        rotation=(math.radians(aim_tilt_deg), 0, 0),
    )
    lens = bpy.context.active_object
    lens.name = f"{name}_Lens"
    lens.data.materials.append(mat_lens)
    objs.append(lens)
    return objs


def build():
    ensure_dirs()
    reset_scene()

    baked = []
    unbaked = []

    mat_floor = make_pbr_mat(
        "StudioSlateFloor", (0.045, 0.06, 0.095), roughness=0.24, metallic=0.22,
        noise_scale=2.2, noise_color_var=0.14, bump_strength=0.05, pattern="TILE"
    )
    mat_walnut = make_pbr_mat(
        "LuxuryWalnut", (0.14, 0.085, 0.05), roughness=0.34, metallic=0.04,
        noise_scale=2.8, noise_color_var=0.22, bump_strength=0.06, pattern="WOOD"
    )
    mat_desk_body = make_pbr_mat(
        "DeskObsidian", (0.055, 0.075, 0.115), roughness=0.36, metallic=0.32,
        noise_scale=6.0, noise_color_var=0.10, bump_strength=0.03, pattern="BRUSHED"
    )
    mat_chrome = make_pbr_mat(
        "BrushedTitanium", (0.48, 0.52, 0.58), roughness=0.22, metallic=0.88,
        noise_scale=9.0, noise_color_var=0.08, bump_strength=0.02, pattern="BRUSHED"
    )
    mat_leather = make_pbr_mat(
        "ExecutiveLeather", (0.045, 0.05, 0.065), roughness=0.38, metallic=0.06,
        noise_scale=18.0, noise_color_var=0.10, bump_strength=0.05
    )
    mat_wall_dark = make_pbr_mat(
        "StudioBackWall", (0.03, 0.045, 0.08), roughness=0.85, metallic=0.04,
        noise_scale=5.0, noise_color_var=0.12
    )
    mat_metal_dark = make_pbr_mat(
        "AnodizedMetal", (0.09, 0.11, 0.14), roughness=0.30, metallic=0.82,
        noise_scale=8.0, noise_color_var=0.08, pattern="BRUSHED"
    )
    mat_foam = make_pbr_mat("MicFoam", (0.025, 0.028, 0.035), roughness=0.95)
    mat_paper = make_pbr_mat("ContractPaper", (0.88, 0.89, 0.90), roughness=0.75)
    mat_red_led = make_pbr_mat("MicRedLED", (1.0, 0.12, 0.12), emission=(1.0, 0.12, 0.12), emission_strength=4.0)
    mat_spot_lens = make_pbr_mat("SpotLens", (1.0, 0.95, 0.85), emission=(1.0, 0.94, 0.82), emission_strength=6.0)
    mat_warm_cove = make_pbr_mat("WarmCove", (1.0, 0.78, 0.42), emission=(1.0, 0.78, 0.42), emission_strength=2.6)

    # Note: Blender Z-up -> glTF auto-converts to Three.js Y-up (Blender +Y becomes Three.js -Z)
    # Glossy tiled studio floor + subtle chrome stage border strips
    bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    floor.data.materials.append(mat_floor)
    baked.append(floor)

    for fy in (-1.35, 1.55):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, fy, 0.004))
        inlay = bpy.context.active_object
        inlay.scale = (9.6, 0.04, 0.008)
        inlay.data.materials.append(mat_chrome)
        baked.append(inlay)

    # Raised 6cm broadcast presenter dais under desk & chair
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.35, 0.025))
    dais = bpy.context.active_object
    dais.name = "StudioDais"
    dais.scale = (4.6, 2.35, 0.05)
    add_bevel(dais, 0.015, 3)
    dais.data.materials.append(mat_desk_body)
    baked.append(dais)

    # Luxury Beveled Broadcast Desk (height 0.76m, hides seated knees)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.15, 0.745))
    desk_top = bpy.context.active_object
    desk_top.name = "DeskTop"
    desk_top.scale = (2.95, 0.80, 0.055)
    add_bevel(desk_top, 0.014, 4)
    desk_top.data.materials.append(mat_walnut)
    baked.append(desk_top)

    # Chrome bevel edge trim under desk top
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.15, 0.708))
    desk_trim = bpy.context.active_object
    desk_trim.scale = (2.88, 0.76, 0.018)
    add_bevel(desk_trim, 0.005, 2)
    desk_trim.data.materials.append(mat_chrome)
    baked.append(desk_trim)

    # Slanted architectural modesty apron front panel
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.45, 0.37), rotation=(math.radians(-6), 0, 0))
    desk_front = bpy.context.active_object
    desk_front.name = "DeskModestyPanel"
    desk_front.scale = (2.78, 0.11, 0.70)
    add_bevel(desk_front, 0.016, 3)
    desk_front.data.materials.append(mat_desk_body)
    baked.append(desk_front)

    # Sculpted side cheek panels
    for sx in (-1.36, 1.36):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, -0.15, 0.37))
        leg = bpy.context.active_object
        leg.scale = (0.10, 0.72, 0.70)
        add_bevel(leg, 0.014, 3)
        leg.data.materials.append(mat_desk_body)
        baked.append(leg)

    # Leather contract folder + signed pages on desk
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.02, -0.02, 0.78))
    folder = bpy.context.active_object
    folder.scale = (0.44, 0.30, 0.012)
    add_bevel(folder, 0.003, 2)
    folder.data.materials.append(mat_leather)
    baked.append(folder)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.02, -0.02, 0.788))
    paper = bpy.context.active_object
    paper.scale = (0.38, 0.25, 0.004)
    paper.data.materials.append(mat_paper)
    baked.append(paper)

    # Dual curved gooseneck broadcast microphones
    baked.extend(create_gooseneck_mic("MicLeft", -0.30, -0.26, 0.772, mat_metal_dark, mat_foam, mat_red_led))
    baked.extend(create_gooseneck_mic("MicRight", 0.30, -0.26, 0.772, mat_metal_dark, mat_foam, mat_red_led))

    # Executive Leather Studio Chair (seated player sits at Blender y=+0.44 -> Three.js z=-0.44)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.52, 0.45))
    seat = bpy.context.active_object
    seat.scale = (0.56, 0.50, 0.09)
    add_bevel(seat, 0.03, 4)
    seat.data.materials.append(mat_leather)
    baked.append(seat)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.77, 0.90), rotation=(math.radians(-7), 0, 0))
    back = bpy.context.active_object
    back.scale = (0.52, 0.10, 0.82)
    add_bevel(back, 0.034, 4)
    back.data.materials.append(mat_leather)
    baked.append(back)

    for ax in (-0.30, 0.30):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(ax, 0.56, 0.64))
        arm = bpy.context.active_object
        arm.scale = (0.06, 0.34, 0.05)
        add_bevel(arm, 0.015, 2)
        arm.data.materials.append(mat_leather)
        baked.append(arm)

    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.036, depth=0.38, location=(0, 0.54, 0.24))
    stem = bpy.context.active_object
    stem.data.materials.append(mat_chrome)
    baked.append(stem)

    for bi in range(5):
        ang = bi * (math.pi * 2 / 5)
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(math.cos(ang) * 0.16, 0.54 + math.sin(ang) * 0.16, 0.07),
            rotation=(0, 0, ang),
        )
        foot = bpy.context.active_object
        foot.scale = (0.30, 0.04, 0.03)
        add_bevel(foot, 0.006, 2)
        foot.data.materials.append(mat_chrome)
        baked.append(foot)

    # Full architectural studio back wall + warm vertical walnut acoustic slat wings
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 2.02, 2.15))
    back_wall = bpy.context.active_object
    back_wall.scale = (14.5, 0.18, 4.4)
    back_wall.data.materials.append(mat_wall_dark)
    baked.append(back_wall)

    for side in (-1, 1):
        # Warm vertical cove light strip separating SponsorWall from acoustic wood slats
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * 3.62, 1.88, 1.82))
        cove = bpy.context.active_object
        cove.scale = (0.04, 0.04, 3.35)
        cove.data.materials.append(mat_warm_cove)
        baked.append(cove)

        # 14 crisp beveled vertical walnut acoustic slats per side
        for s in range(14):
            sx = side * (3.78 + s * 0.16)
            bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, 1.88, 2.0))
            slat = bpy.context.active_object
            slat.scale = (0.075, 0.09, 3.95)
            add_bevel(slat, 0.008, 2)
            slat.data.materials.append(mat_walnut)
            baked.append(slat)

    # Overhead triangulated aluminum lighting truss + 6 spotlight cans
    for tz in (3.78, 4.02):
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=12, radius=0.028, depth=9.2, location=(0, -0.35, tz), rotation=(0, math.radians(90), 0)
        )
        rail = bpy.context.active_object
        rail.data.materials.append(mat_chrome)
        baked.append(rail)

    for sx in (-3.2, -1.9, -0.65, 0.65, 1.9, 3.2):
        baked.extend(create_spotlight_can(f"StudioSpot_{sx}", (sx, -0.35, 3.60), -28, mat_metal_dark, mat_spot_lens))

    # UNBAKED RUNTIME DYNAMIC MESHES (cleanly UV-mapped for CanvasTexture swap in Three.js)
    mat_dynamic = make_pbr_mat("DynamicPlaceholder", (0.08, 0.14, 0.25), roughness=0.45)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.84, 1.72), rotation=(math.radians(90), 0, 0))
    sponsor_wall = bpy.context.active_object
    sponsor_wall.name = "SponsorWall"
    sponsor_wall.scale = (7.0, 3.16, 1.0)
    sponsor_wall.data.materials.append(mat_dynamic)
    unbaked.append(sponsor_wall)

    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.81, 3.48), rotation=(math.radians(90), 0, 0))
    header_led = bpy.context.active_object
    header_led.name = "HeaderLED"
    header_led.scale = (7.0, 0.36, 1.0)
    header_led.data.materials.append(
        make_pbr_mat("HeaderLEDMat", (0.2, 0.65, 1.0), emission=(0.2, 0.65, 1.0), emission_strength=2.0)
    )
    unbaked.append(header_led)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.52, 0.63))
    accent_strip = bpy.context.active_object
    accent_strip.name = "DeskAccentStrip"
    accent_strip.scale = (2.74, 0.032, 0.052)
    accent_strip.data.materials.append(
        make_pbr_mat("DeskAccentMat", (0.2, 0.7, 1.0), emission=(0.2, 0.7, 1.0), emission_strength=2.5)
    )
    unbaked.append(accent_strip)

    # Studio Cycles broadcast lighting
    add_area_light("KeyLight", (2.4, -2.8, 3.5), (52, 0, 36), energy=420, size_x=2.4, size_y=1.4, color=(1.0, 0.96, 0.90))
    add_area_light("FillLight", (-2.8, -2.2, 2.9), (58, 0, -40), energy=220, size_x=2.4, size_y=1.6, color=(0.76, 0.88, 1.0))
    add_spot_light("DeskHeroSpot", (0.0, -0.35, 3.55), (0.0, -0.05, 0.75), energy=520, spot_deg=48, color=(1.0, 0.95, 0.86))
    add_area_light("BackWallWash", (0.0, 1.15, 3.6), (-32, 0, 0), energy=280, size_x=5.0, size_y=0.6, color=(0.90, 0.94, 1.0))

    # 1.80m Scale Mannequin Verification Renders BEFORE baking
    mannequin = spawn_scale_mannequin(location=(0, 0.44, 0), seated=True)
    render_preview("CamPrimary", (0.35, -3.55, 1.48), (0, 0.35, 1.12), os.path.join(PREVIEW_DIR, "press_studio_primary.png"), lens_mm=42)
    render_preview("CamWide", (4.1, -4.5, 2.7), (0, 0.2, 1.0), os.path.join(PREVIEW_DIR, "press_studio_wide.png"), lens_mm=30)
    remove_objects(mannequin)

    bake_and_export_glb(
        baked,
        unbaked,
        os.path.join(BAKED_DIR, "press-studio-baked.glb"),
        tex_size=2048,
        baked_roughness=0.40,
        baked_metallic=0.18,
    )


if __name__ == "__main__":
    build()
