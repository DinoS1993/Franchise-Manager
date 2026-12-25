"""
Builds & Cycles-bakes `public/models/baked/press-studio-baked.glb` for the Star Signing cutscene.
Preserves named unbaked meshes: `SponsorWall`, `HeaderLED`, `DeskAccentStrip` for live club branding.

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
    bake_and_export_glb,
    ensure_dirs,
    make_pbr_mat,
    remove_objects,
    render_preview,
    reset_scene,
    spawn_scale_mannequin,
)


def create_gooseneck_mic(name, base_x, base_y, desk_top_z, mat_metal, mat_foam):
    objs = []
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.048, depth=0.024, location=(base_x, base_y, desk_top_z + 0.012))
    base = bpy.context.active_object
    base.name = f"{name}_Base"
    add_bevel(base, 0.005, 2)
    base.data.materials.append(mat_metal)
    objs.append(base)

    # Smooth Bezier gooseneck stem
    curve_data = bpy.data.curves.new(f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = 0.007
    curve_data.bevel_resolution = 4
    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(2)
    pts = [
        (base_x, base_y, desk_top_z + 0.02),
        (base_x, base_y - 0.04, desk_top_z + 0.17),
        (base_x * 0.85, base_y - 0.13, desk_top_z + 0.25),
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

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.025, location=(base_x * 0.85, base_y - 0.145, desk_top_z + 0.255))
    foam = bpy.context.active_object
    foam.name = f"{name}_Foam"
    foam.scale = (0.85, 1.35, 0.85)
    foam.data.materials.append(mat_foam)
    objs.append(foam)
    return objs


def build():
    ensure_dirs()
    reset_scene()

    baked = []
    unbaked = []

    mat_floor = make_pbr_mat("StudioFloor", (0.04, 0.06, 0.10), roughness=0.26, metallic=0.25)
    mat_desk_top = make_pbr_mat("DeskTop", (0.11, 0.15, 0.22), roughness=0.28, metallic=0.30)
    mat_desk_body = make_pbr_mat("DeskBody", (0.06, 0.09, 0.14), roughness=0.45, metallic=0.20)
    mat_leather = make_pbr_mat("ChairLeather", (0.05, 0.06, 0.08), roughness=0.42, metallic=0.10)
    mat_curtain = make_pbr_mat("AcousticCurtain", (0.04, 0.06, 0.11), roughness=0.92, metallic=0.02)
    mat_metal = make_pbr_mat("DarkMetal", (0.12, 0.14, 0.18), roughness=0.30, metallic=0.80)
    mat_foam = make_pbr_mat("MicFoam", (0.03, 0.03, 0.04), roughness=0.95, metallic=0.0)

    # Note: Blender Z-up -> glTF exporter automatically converts to Three.js Y-up (Blender +Y becomes -Z in Three.js)
    # Floor
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "StudioFloor"
    floor.data.materials.append(mat_floor)
    baked.append(floor)

    # Beveled Press Desk (height 0.76m, depth 0.75m, front at Blender -Y = +0.48m in Three.js)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.15, 0.74))
    desk_top = bpy.context.active_object
    desk_top.name = "DeskTop"
    desk_top.scale = (2.80, 0.75, 0.05)
    add_bevel(desk_top, 0.012, 3)
    desk_top.data.materials.append(mat_desk_top)
    baked.append(desk_top)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.46, 0.365))
    desk_front = bpy.context.active_object
    desk_front.name = "DeskModestyPanel"
    desk_front.scale = (2.70, 0.10, 0.73)
    add_bevel(desk_front, 0.012, 2)
    desk_front.data.materials.append(mat_desk_body)
    baked.append(desk_front)

    for sx in (-1.28, 1.28):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, -0.15, 0.365))
        leg = bpy.context.active_object
        leg.name = f"DeskLeg_{sx}"
        leg.scale = (0.08, 0.68, 0.73)
        add_bevel(leg, 0.008, 2)
        leg.data.materials.append(mat_desk_body)
        baked.append(leg)

    # Dual curved gooseneck microphones
    baked.extend(create_gooseneck_mic("MicLeft", -0.26, -0.26, 0.765, mat_metal, mat_foam))
    baked.extend(create_gooseneck_mic("MicRight", 0.26, -0.26, 0.765, mat_metal, mat_foam))

    # Leather studio chair behind desk (seated player sits at Blender y=+0.45 -> Three.js z=-0.45)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.52, 0.45))
    seat = bpy.context.active_object
    seat.scale = (0.54, 0.48, 0.08)
    add_bevel(seat, 0.025, 3)
    seat.data.materials.append(mat_leather)
    baked.append(seat)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.76, 0.88))
    back = bpy.context.active_object
    back.scale = (0.52, 0.09, 0.78)
    add_bevel(back, 0.028, 3)
    back.data.materials.append(mat_leather)
    baked.append(back)

    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.035, depth=0.42, location=(0, 0.54, 0.21))
    stem = bpy.context.active_object
    stem.data.materials.append(mat_metal)
    baked.append(stem)

    # Flanking pleated acoustic curtains + overhead studio truss
    for side in (-1, 1):
        for p in range(5):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=14,
                radius=0.22,
                depth=4.0,
                location=(side * (3.75 + p * 0.34), 1.72 + (p % 2) * 0.08, 2.0),
            )
            pleat = bpy.context.active_object
            pleat.data.materials.append(mat_curtain)
            baked.append(pleat)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.3, 3.85))
    truss = bpy.context.active_object
    truss.scale = (8.2, 0.22, 0.22)
    truss.data.materials.append(mat_metal)
    baked.append(truss)

    # UNBAKED RUNTIME DYNAMIC MESHES (cleanly UV-mapped for CanvasTexture swap in Three.js)
    mat_dynamic = make_pbr_mat("DynamicPlaceholder", (0.08, 0.14, 0.25), roughness=0.45)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.85, 1.70), rotation=(math.radians(90), 0, 0))
    sponsor_wall = bpy.context.active_object
    sponsor_wall.name = "SponsorWall"
    sponsor_wall.scale = (7.0, 3.1, 1.0)
    sponsor_wall.data.materials.append(mat_dynamic)
    unbaked.append(sponsor_wall)

    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 1.82, 3.44), rotation=(math.radians(90), 0, 0))
    header_led = bpy.context.active_object
    header_led.name = "HeaderLED"
    header_led.scale = (7.0, 0.38, 1.0)
    header_led.data.materials.append(make_pbr_mat("HeaderLEDMat", (0.2, 0.65, 1.0), emission=(0.2, 0.65, 1.0), emission_strength=2.0))
    unbaked.append(header_led)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.525, 0.64))
    accent_strip = bpy.context.active_object
    accent_strip.name = "DeskAccentStrip"
    accent_strip.scale = (2.74, 0.03, 0.05)
    accent_strip.data.materials.append(make_pbr_mat("DeskAccentMat", (0.2, 0.7, 1.0), emission=(0.2, 0.7, 1.0), emission_strength=2.5))
    unbaked.append(accent_strip)

    # Soft studio Cycles lighting
    add_area_light("KeyLight", (2.2, -2.6, 3.4), (52, 0, 34), energy=360, size_x=2.2, size_y=1.4)
    add_area_light("FillLight", (-2.6, -2.2, 2.8), (58, 0, -40), energy=180, size_x=2.4, size_y=1.6, color=(0.78, 0.90, 1.0))
    add_area_light("BackRim", (0.0, 1.2, 3.6), (-35, 0, 0), energy=220, size_x=3.5, size_y=0.6, color=(0.95, 0.92, 1.0))

    # 1.80m Scale Mannequin Verification Renders BEFORE baking
    mannequin = spawn_scale_mannequin(location=(0, 0.45, 0), seated=True)
    render_preview("CamPrimary", (0.35, -3.55, 1.48), (0, 0.35, 1.12), os.path.join(PREVIEW_DIR, "press_studio_primary.png"), lens_mm=42)
    render_preview("CamWide", (3.8, -4.4, 2.7), (0, 0.2, 1.0), os.path.join(PREVIEW_DIR, "press_studio_wide.png"), lens_mm=30)
    remove_objects(mannequin)

    bake_and_export_glb(baked, unbaked, os.path.join(BAKED_DIR, "press-studio-baked.glb"), tex_size=1024)


if __name__ == "__main__":
    build()
