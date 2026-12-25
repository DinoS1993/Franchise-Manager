"""
Builds & Cycles-bakes all 3 Full-3D Sport Venue shells (2K WebP lightmaps) matched 1:1
to `Match3DScene.tsx`, `TrophyCeremony3DStage.tsx`, and `StarSigning3DStage.tsx` (Act 3):

  1. `public/models/baked/match-stadium-outdoor.glb` (ref footprint 56x36 — Football, Women's Football, Tennis)
     * 2-tier concrete/seating grandstands + illuminated VIP executive suite concourse + cantilevered
       ribbed steel roof canopy + 4 towering corner LED floodlight banks + dynamic `ArenaRibbon`.
     * Nearside roof stays cutaway so High Sideline Broadcast camera NEVER clips the pitch!

  2. `public/models/baked/match-arena-indoor.glb` (ref footprint 34x20 — Basketball, Handball, Volleyball, Hockey)
     * Enclosed 2-tier NBA/EuroLeague seating bowl + glass suite fascia + steel ceiling trusses +
       4-sided hanging Jumbotron + dynamic `ArenaRibbon` LED perimeter & suite fascia.

  3. `public/models/baked/match-aquatic-hall.glb` (ref footprint 30x20 — Water Polo)
     * Ceramic-tiled wet pool deck + beveled pool coping + 8 Olympic starting blocks + elevated
       spectator gallery + soaring arched steel natatorium roof ribs + overhead LED light banks.

Run locally:
  blender --background --python scripts/blender/build_match_venues.py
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


def add_stands_architectural_breakup(baked, half_l, half_w, num_tiers, tier_h, tier_d, y_start, z_base):
    """Adds vertical concrete stair aisles (~12m), recessed dark vomitory portals & front tier railing."""
    mat_stair = make_pbr_mat("ConcreteAisle", (0.12, 0.14, 0.18), roughness=0.80, noise_scale=5.0, noise_color_var=0.14)
    mat_vom = make_pbr_mat("VomitoryVoid", (0.012, 0.016, 0.026), roughness=0.95)
    mat_rail = make_pbr_mat("TierRailing", (0.35, 0.40, 0.48), roughness=0.28, metallic=0.88)

    aisle_step = max(10.0, (half_l * 2) / 4.5)
    x = -half_l
    while x <= half_l + 0.1:
        for tier in range(num_tiers):
            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(x, y_start + tier * tier_d - 0.12, z_base + tier * tier_h + 0.08),
            )
            st = bpy.context.active_object
            st.scale = (1.15, tier_d * 0.96, tier_h * 0.94)
            st.data.materials.append(mat_stair)
            baked.append(st)

        # Dark recessed vomitory entrance mid-stand
        if abs(x) < half_l - 2.0:
            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(x, y_start + 2.2 * tier_d, z_base + 2.5 * tier_h),
            )
            vom = bpy.context.active_object
            vom.scale = (2.2, 1.4, 2.0)
            vom.data.materials.append(mat_vom)
            baked.append(vom)
        x += aisle_step

    # Front-edge metallic safety railing along the lower stand lip
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y_start - 0.78, z_base + 0.45))
    rail = bpy.context.active_object
    rail.scale = (half_l * 2 + 8, 0.06, 0.08)
    rail.data.materials.append(mat_rail)
    baked.append(rail)


def build_outdoor_stadium():
    reset_scene()
    bg = bpy.context.scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.008, 0.015, 0.036, 1.0)
        bg.inputs[1].default_value = 0.16
    baked = []
    unbaked = []

    half_l, half_w = 28.0, 18.0  # 56 x 36 reference footprint
    mat_concrete = make_pbr_mat(
        "StadiumConcrete", (0.055, 0.072, 0.105), roughness=0.86,
        noise_scale=2.5, noise_color_var=0.16, bump_strength=0.06
    )
    mat_seat = make_pbr_mat(
        "StadiumSeats", (0.03, 0.052, 0.108), roughness=0.74,
        noise_scale=9.0, noise_color_var=0.20, bump_strength=0.05
    )
    mat_suite_glass = make_pbr_mat(
        "SuiteGlass", (0.95, 0.82, 0.55), roughness=0.16, metallic=0.35,
        emission=(0.95, 0.78, 0.48), emission_strength=1.15
    )
    mat_roof = make_pbr_mat(
        "RoofSteel", (0.08, 0.11, 0.16), roughness=0.40, metallic=0.72,
        noise_scale=5.0, noise_color_var=0.12, pattern="BRUSHED"
    )
    mat_pylon = make_pbr_mat(
        "FloodlightPylon", (0.10, 0.13, 0.18), roughness=0.35, metallic=0.80
    )
    mat_flood_emit = make_pbr_mat(
        "FloodlightBank", (1.0, 0.96, 0.88), emission=(1.0, 0.96, 0.86), emission_strength=3.6
    )
    mat_wall_dark = make_pbr_mat("ConcourseDark", (0.018, 0.028, 0.052), roughness=0.90)

    # Lower Bowl (5 tiers) + Upper Bowl (4 tiers) on Far (+Y), Left (-X), Right (+X)
    for tier in range(5):
        z_h = 0.70 + tier * 1.18
        y_far = half_w + 3.0 + tier * 1.48
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y_far, z_h))
        s = bpy.context.active_object
        s.scale = (half_l * 2 + 12, 1.56, 1.14)
        s.data.materials.append(mat_seat if tier % 2 else mat_concrete)
        baked.append(s)

        x_side = half_l + 3.0 + tier * 1.48
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * x_side, 1.5, z_h))
            ss = bpy.context.active_object
            ss.scale = (1.56, half_w * 2 + 6, 1.14)
            ss.data.materials.append(mat_seat if tier % 2 else mat_concrete)
            baked.append(ss)

    add_stands_architectural_breakup(baked, half_l, half_w, 5, 1.18, 1.48, half_w + 3.0, 0.70)

    # Illuminated VIP Executive Suite Concourse Ring separating Lower & Upper Bowls
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 10.6, 6.9))
    vip_far = bpy.context.active_object
    vip_far.scale = (half_l * 2 + 14, 1.2, 1.5)
    vip_far.data.materials.append(mat_suite_glass)
    baked.append(vip_far)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 10.6), 1.5, 6.9))
        vip_s = bpy.context.active_object
        vip_s.scale = (1.2, half_w * 2 + 8, 1.5)
        vip_s.data.materials.append(mat_suite_glass)
        baked.append(vip_s)

    # Upper Bowl (4 steep tiers)
    for tier in range(4):
        z_h = 8.4 + tier * 1.42
        y_far = half_w + 11.4 + tier * 1.50
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y_far, z_h))
        u = bpy.context.active_object
        u.scale = (half_l * 2 + 18, 1.58, 1.38)
        u.data.materials.append(mat_seat if tier % 2 == 0 else mat_concrete)
        baked.append(u)

        x_side = half_l + 11.4 + tier * 1.50
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * x_side, 1.5, z_h))
            us = bpy.context.active_object
            us.scale = (1.58, half_w * 2 + 10, 1.38)
            us.data.materials.append(mat_seat if tier % 2 == 0 else mat_concrete)
            baked.append(us)

    # Back stadium enclosure wall behind upper bowl so sky never leaks under stands
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 17.5, 7.6))
    bw = bpy.context.active_object
    bw.scale = (half_l * 2 + 34, 0.8, 15.2)
    bw.data.materials.append(mat_wall_dark)
    baked.append(bw)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 17.5), 1.5, 7.6))
        sw = bpy.context.active_object
        sw.scale = (0.8, half_w * 2 + 34, 15.2)
        sw.data.materials.append(mat_wall_dark)
        baked.append(sw)

    # Cantilevered ribbed steel roof canopy (Far + Left + Right; nearside open for match camera)
    bpy.ops.mesh.primitive_cube_add(
        size=1, location=(0, half_w + 11.5, 15.6), rotation=(math.radians(-7), 0, 0)
    )
    far_roof = bpy.context.active_object
    far_roof.scale = (half_l * 2 + 24, 13.5, 0.55)
    add_bevel(far_roof, 0.08, 2)
    far_roof.data.materials.append(mat_roof)
    baked.append(far_roof)

    # Roof underside glowing stadium light strip along far fascia
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 5.2, 14.5))
    roof_light = bpy.context.active_object
    roof_light.scale = (half_l * 2 + 12, 0.55, 0.35)
    roof_light.data.materials.append(mat_flood_emit)
    baked.append(roof_light)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(
            size=1,
            location=(side * (half_l + 11.5), 1.5, 15.6),
            rotation=(0, math.radians(side * 7), 0),
        )
        side_roof = bpy.context.active_object
        side_roof.scale = (13.5, half_w * 2 + 16, 0.55)
        add_bevel(side_roof, 0.08, 2)
        side_roof.data.materials.append(mat_roof)
        baked.append(side_roof)

    # 4 corner floodlight towers + glowing angled LED floodlight banks
    for sx in (-1, 1):
        for sy in (-1, 1):
            px = sx * (half_l + 14.5)
            py = sy * (half_w + 13.5)
            bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.52, depth=26.0, location=(px, py, 13.0))
            pylon = bpy.context.active_object
            pylon.data.materials.append(mat_pylon)
            baked.append(pylon)

            bpy.ops.mesh.primitive_cube_add(
                size=1,
                location=(px - sx * 1.1, py - sy * 1.1, 25.5),
                rotation=(math.radians(sy * 28), math.radians(-sx * 24), 0),
            )
            bank = bpy.context.active_object
            bank.scale = (4.2, 1.2, 2.4)
            bank.data.materials.append(mat_flood_emit)
            baked.append(bank)

    # Unbaked dynamic LED perimeter ad-boards (`ArenaRibbon`)
    mat_ribbon = make_pbr_mat(
        "OutdoorRibbonMat", (0.18, 0.72, 1.0), emission=(0.18, 0.72, 1.0), emission_strength=2.2
    )
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 2.0, 0.55))
    r_far = bpy.context.active_object
    r_far.name = "ArenaRibbon_Far"
    r_far.scale = (half_l * 2 + 4, 0.16, 0.95)
    r_far.data.materials.append(mat_ribbon)
    unbaked.append(r_far)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 2.0), 1.0, 0.55))
        r_s = bpy.context.active_object
        r_s.name = f"ArenaRibbon_Side_{side}"
        r_s.scale = (0.16, half_w * 2 + 2, 0.95)
        r_s.data.materials.append(mat_ribbon)
        unbaked.append(r_s)

    add_area_light("StadiumSun", (18, -24, 38), (38, 0, 28), energy=4800, size_x=20, size_y=20, color=(0.82, 0.90, 1.0))
    add_area_light("StadiumFill", (-22, 22, 30), (-38, 0, -40), energy=2600, size_x=18, size_y=18, color=(0.62, 0.78, 1.0))

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -44.6, 35.8), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_outdoor_broadcast.png"), lens_mm=34)
    render_preview("CamTrophy", (0, -10.0, 2.1), (0, 6.0, 3.2), os.path.join(PREVIEW_DIR, "match_outdoor_eyelevel.png"), lens_mm=42)
    remove_objects(mannequin)

    bake_and_export_glb(
        baked, unbaked, os.path.join(BAKED_DIR, "match-stadium-outdoor.glb"),
        tex_size=2048, baked_roughness=0.72, baked_metallic=0.12, mesh_name="BakedArchitecture_Night"
    )


def build_indoor_arena():
    reset_scene()
    bg = bpy.context.scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.008, 0.012, 0.028, 1.0)
        bg.inputs[1].default_value = 0.14
    baked = []
    unbaked = []

    half_l, half_w = 17.0, 10.0  # 34 x 20 reference footprint
    mat_bowl = make_pbr_mat(
        "ArenaBowl", (0.035, 0.052, 0.095), roughness=0.78,
        noise_scale=3.0, noise_color_var=0.18, bump_strength=0.05
    )
    mat_concrete = make_pbr_mat(
        "ArenaConcrete", (0.055, 0.072, 0.108), roughness=0.84, noise_scale=4.0, noise_color_var=0.14
    )
    mat_rafter = make_pbr_mat(
        "SteelRafter", (0.075, 0.095, 0.135), roughness=0.38, metallic=0.78
    )
    mat_suite = make_pbr_mat(
        "ArenaSuiteGlass", (0.95, 0.82, 0.56), roughness=0.18, metallic=0.3,
        emission=(0.95, 0.78, 0.48), emission_strength=1.05
    )
    mat_ceil_light = make_pbr_mat(
        "ArenaSpotLight", (1.0, 0.96, 0.88), emission=(1.0, 0.94, 0.84), emission_strength=3.2
    )

    # Lower Bowl (5 tiers) + Suite Ring + Upper Bowl (3 steep tiers)
    for tier in range(5):
        z_h = 0.62 + tier * 1.10
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 2.5 + tier * 1.35, z_h))
        f = bpy.context.active_object
        f.scale = (half_l * 2 + 8, 1.42, 1.06)
        f.data.materials.append(mat_bowl if tier % 2 else mat_concrete)
        baked.append(f)

        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 2.5 + tier * 1.35), 1.0, z_h))
            ss = bpy.context.active_object
            ss.scale = (1.42, half_w * 2 + 5, 1.06)
            ss.data.materials.append(mat_bowl if tier % 2 else mat_concrete)
            baked.append(ss)

    add_stands_architectural_breakup(baked, half_l, half_w, 5, 1.10, 1.35, half_w + 2.5, 0.62)

    # Luxury glass suite level
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 9.4, 6.4))
    sf = bpy.context.active_object
    sf.scale = (half_l * 2 + 12, 1.0, 1.35)
    sf.data.materials.append(mat_suite)
    baked.append(sf)

    for side in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 9.4), 1.0, 6.4))
        ssu = bpy.context.active_object
        ssu.scale = (1.0, half_w * 2 + 7, 1.35)
        ssu.data.materials.append(mat_suite)
        baked.append(ssu)

    # Upper Bowl (3 tiers)
    for tier in range(3):
        z_h = 7.8 + tier * 1.30
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 10.2 + tier * 1.40, z_h))
        u = bpy.context.active_object
        u.scale = (half_l * 2 + 16, 1.45, 1.25)
        u.data.materials.append(mat_bowl)
        baked.append(u)

        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 10.2 + tier * 1.40), 1.0, z_h))
            us = bpy.context.active_object
            us.scale = (1.45, half_w * 2 + 9, 1.25)
            us.data.materials.append(mat_bowl)
            baked.append(us)

    # Far-side upper roof beams ONLY (strictly behind far bowl so broadcast match camera NEVER clips!)
    bpy.ops.mesh.primitive_cube_add(
        size=1, location=(0, half_w + 9.5, 13.8), rotation=(math.radians(-6), 0, 0)
    )
    far_canopy = bpy.context.active_object
    far_canopy.scale = (half_l * 2 + 18, 9.5, 0.5)
    far_canopy.data.materials.append(mat_rafter)
    baked.append(far_canopy)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 5.2, 13.1))
    lb = bpy.context.active_object
    lb.scale = (half_l * 2 + 10, 0.45, 0.25)
    lb.data.materials.append(mat_ceil_light)
    baked.append(lb)

    # Dynamic glowing LED ribbons (`ArenaRibbon`) at court perimeter & suite fascia
    mat_ribbon = make_pbr_mat(
        "ArenaRibbonMat", (0.2, 0.72, 1.0), emission=(0.2, 0.72, 1.0), emission_strength=1.8
    )
    for idx, (loc, scl) in enumerate([
        ((0, half_w + 1.85, 0.75), (half_l * 2 + 3, 0.14, 0.65)),
        ((0, half_w + 8.8, 5.55), (half_l * 2 + 12, 0.14, 0.45)),
    ]):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        rib = bpy.context.active_object
        rib.name = f"ArenaRibbon_{idx}"
        rib.scale = scl
        rib.data.materials.append(mat_ribbon)
        unbaked.append(rib)

    add_area_light("ArenaCeiling", (0, 0, 14.8), (0, 0, 0), energy=2200, size_x=24, size_y=14, color=(0.86, 0.92, 1.0))
    add_area_light("ArenaBowlFill", (0, -8, 11.0), (42, 0, 0), energy=1400, size_x=18, size_y=6, color=(0.74, 0.85, 1.0))

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -24.8, 21.8), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_indoor_broadcast.png"), lens_mm=34)
    render_preview("CamTrophy", (0, -8.8, 1.9), (0, 4.0, 2.8), os.path.join(PREVIEW_DIR, "match_indoor_eyelevel.png"), lens_mm=40)
    remove_objects(mannequin)

    bake_and_export_glb(
        baked, unbaked, os.path.join(BAKED_DIR, "match-arena-indoor.glb"),
        tex_size=2048, baked_roughness=0.68, baked_metallic=0.16, mesh_name="BakedArchitecture_Night"
    )


def build_aquatic_hall():
    reset_scene()
    bg = bpy.context.scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.010, 0.022, 0.044, 1.0)
        bg.inputs[1].default_value = 0.16
    baked = []
    unbaked = []

    half_l, half_w = 15.0, 10.0  # 30 x 20 reference footprint
    mat_tile = make_pbr_mat(
        "WetTileDeck", (0.24, 0.31, 0.38), roughness=0.22, metallic=0.08,
        noise_scale=2.5, noise_color_var=0.12, bump_strength=0.05, pattern="TILE"
    )
    mat_coping = make_pbr_mat("PoolCoping", (0.48, 0.54, 0.60), roughness=0.30)
    mat_balcony = make_pbr_mat(
        "NatatoriumStand", (0.045, 0.075, 0.13), roughness=0.72,
        noise_scale=4.0, noise_color_var=0.16
    )
    mat_arch = make_pbr_mat("NatatoriumArch", (0.28, 0.34, 0.42), roughness=0.34, metallic=0.65)
    mat_block = make_pbr_mat("StartingBlock", (0.08, 0.11, 0.16), roughness=0.35, metallic=0.55)
    mat_sky_led = make_pbr_mat(
        "NatatoriumLight", (0.86, 0.96, 1.0), emission=(0.82, 0.94, 1.0), emission_strength=3.2
    )

    # Ceramic-tiled wet pool surround deck + coping edge
    for loc, scl in [
        ((0, half_w + 2.2, -0.04), (half_l * 2 + 8.8, 4.4, 0.22)),
        ((0, -(half_w + 2.2), -0.04), (half_l * 2 + 8.8, 4.4, 0.22)),
        ((-(half_l + 2.2), 0, -0.04), (4.4, half_w * 2, 0.22)),
        ((half_l + 2.2, 0, -0.04), (4.4, half_w * 2, 0.22)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        d = bpy.context.active_object
        d.scale = scl
        add_bevel(d, 0.02, 2)
        d.data.materials.append(mat_tile)
        baked.append(d)

    # Beveled pool edge coping + 6 Olympic starting blocks along far edge
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 0.18, 0.09))
    cope = bpy.context.active_object
    cope.scale = (half_l * 2 + 0.8, 0.36, 0.08)
    add_bevel(cope, 0.015, 2)
    cope.data.materials.append(mat_coping)
    baked.append(cope)

    for bi in range(6):
        bx = -10.0 + bi * 4.0
        bpy.ops.mesh.primitive_cube_add(size=1, location=(bx, half_w + 0.72, 0.36))
        blk = bpy.context.active_object
        blk.scale = (0.55, 0.65, 0.56)
        add_bevel(blk, 0.02, 2)
        blk.data.materials.append(mat_block)
        baked.append(blk)

        bpy.ops.mesh.primitive_cube_add(
            size=1, location=(bx, half_w + 0.62, 0.68), rotation=(math.radians(10), 0, 0)
        )
        top = bpy.context.active_object
        top.scale = (0.62, 0.72, 0.07)
        add_bevel(top, 0.012, 2)
        top.data.materials.append(mat_coping)
        baked.append(top)

    # Elevated spectator balcony gallery (Far + Left + Right)
    for tier in range(4):
        z_h = 1.15 + tier * 1.18
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 4.8 + tier * 1.40, z_h))
        g = bpy.context.active_object
        g.scale = (half_l * 2 + 10, 1.45, 1.12)
        g.data.materials.append(mat_balcony)
        baked.append(g)

        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 4.8 + tier * 1.40), 1.0, z_h))
            gs = bpy.context.active_object
            gs.scale = (1.45, half_w * 2 + 8, 1.12)
            gs.data.materials.append(mat_balcony)
            baked.append(gs)

    add_stands_architectural_breakup(baked, half_l, half_w, 4, 1.18, 1.40, half_w + 4.8, 1.15)

    # Far-side roof overhang ONLY (never crosses over the pool between broadcast camera and water!)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 8.5, 12.2))
    rib = bpy.context.active_object
    rib.scale = (half_l * 2 + 12, 8.5, 0.60)
    add_bevel(rib, 0.04, 2)
    rib.data.materials.append(mat_arch)
    baked.append(rib)

    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 5.0, 11.7))
    lt = bpy.context.active_object
    lt.scale = (half_l * 2 + 10, 0.35, 0.16)
    lt.data.materials.append(mat_sky_led)
    baked.append(lt)

    # Dynamic aquatic scoreboard ribbon (`ArenaRibbon`)
    mat_ribbon = make_pbr_mat(
        "AquaticRibbonMat", (0.08, 0.78, 0.96), emission=(0.08, 0.78, 0.96), emission_strength=1.8
    )
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 4.0, 0.92))
    rib_aq = bpy.context.active_object
    rib_aq.name = "ArenaRibbon_Aquatic"
    rib_aq.scale = (half_l * 2 + 4, 0.16, 0.58)
    rib_aq.data.materials.append(mat_ribbon)
    unbaked.append(rib_aq)

    add_area_light("PoolSky", (0, 0, 13.5), (0, 0, 0), energy=2600, size_x=22, size_y=14, color=(0.78, 0.92, 1.0))

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -24.5, 20.5), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_aquatic_broadcast.png"), lens_mm=34)
    render_preview("CamTrophy", (0, -8.8, 1.9), (0, 4.0, 2.4), os.path.join(PREVIEW_DIR, "match_aquatic_eyelevel.png"), lens_mm=40)
    remove_objects(mannequin)

    bake_and_export_glb(
        baked, unbaked, os.path.join(BAKED_DIR, "match-aquatic-hall.glb"),
        tex_size=2048, baked_roughness=0.52, baked_metallic=0.14, mesh_name="BakedArchitecture_Night"
    )


def build_all():
    ensure_dirs()
    build_outdoor_stadium()
    build_indoor_arena()
    build_aquatic_hall()


if __name__ == "__main__":
    build_all()
