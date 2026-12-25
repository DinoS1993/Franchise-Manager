"""
Builds & Cycles-bakes all 3 Live 3D Match Venue shells matched 1:1 to `Match3DScene.tsx` bounds:
  1. `public/models/baked/match-stadium-outdoor.glb` (ref footprint 56x36 — Football, Women's Football, Tennis)
     * Nearside roof cutaway verified from High Sideline Broadcast camera so pitch is NEVER blocked!
  2. `public/models/baked/match-arena-indoor.glb` (ref footprint 34x20 — Basketball, Handball, Volleyball, Ice Hockey)
     * Includes unbaked `ArenaRibbon` LED perimeter strip for dynamic club tinting.
  3. `public/models/baked/match-aquatic-hall.glb` (ref footprint 30x20 — Water Polo)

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


def build_outdoor_stadium():
    reset_scene()
    baked = []
    unbaked = []

    half_l, half_w = 28.0, 18.0  # 56 x 36 reference footprint
    mat_concrete = make_pbr_mat("Concrete", (0.14, 0.17, 0.23), roughness=0.86)
    mat_seat = make_pbr_mat("SeatTier", (0.09, 0.14, 0.24), roughness=0.72)
    mat_roof = make_pbr_mat("RoofSteel", (0.20, 0.25, 0.34), roughness=0.38, metallic=0.65)
    mat_pylon = make_pbr_mat("FloodlightPylon", (0.25, 0.28, 0.34), roughness=0.35, metallic=0.75)

    # 4 tiered grandstands on Far (+Y in Blender = -Z in Three.js), Left (-X), Right (+X)
    # Nearside (-Y in Blender = +Z broadcast camera side) stays low & open so camera NEVER clips!
    for tier in range(5):
        z_h = 0.75 + tier * 1.35
        y_far = half_w + 3.2 + tier * 1.55
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y_far, z_h))
        far_step = bpy.context.active_object
        far_step.scale = (half_l * 2 + 12, 1.65, 1.30)
        far_step.data.materials.append(mat_seat if tier % 2 else mat_concrete)
        baked.append(far_step)

        x_side = half_l + 3.2 + tier * 1.55
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * x_side, 1.5, z_h))
            side_step = bpy.context.active_object
            side_step.scale = (1.65, half_w * 2 + 6, 1.30)
            side_step.data.materials.append(mat_seat if tier % 2 else mat_concrete)
            baked.append(side_step)

    # Cantilevered roof canopy ONLY on far stand + end stands (nearside kept open for broadcast camera)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 7.5, 11.4), rotation=(math.radians(-8), 0, 0))
    far_roof = bpy.context.active_object
    far_roof.scale = (half_l * 2 + 16, 10.5, 0.45)
    add_bevel(far_roof, 0.06, 2)
    far_roof.data.materials.append(mat_roof)
    baked.append(far_roof)

    # 4 corner floodlight pylons
    for sx in (-1, 1):
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(
                vertices=12, radius=0.45, depth=22.0,
                location=(sx * (half_l + 10.5), sy * (half_w + 9.5), 11.0)
            )
            pylon = bpy.context.active_object
            pylon.data.materials.append(mat_pylon)
            baked.append(pylon)

    add_area_light("StadiumSun", (18, -24, 38), (38, 0, 28), energy=42000, size_x=18, size_y=18)
    add_area_light("StadiumFill", (-22, 22, 30), (-38, 0, -40), energy=18000, size_x=16, size_y=16, color=(0.75, 0.88, 1.0))

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -44.6, 35.8), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_outdoor_broadcast.png"), lens_mm=34)
    render_preview("CamOverview", (46, -42, 42), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_outdoor_wide.png"), lens_mm=28)
    remove_objects(mannequin)

    bake_and_export_glb(baked, unbaked, os.path.join(BAKED_DIR, "match-stadium-outdoor.glb"), tex_size=1024)


def build_indoor_arena():
    reset_scene()
    baked = []
    unbaked = []

    half_l, half_w = 17.0, 10.0  # 34 x 20 reference footprint
    mat_bowl = make_pbr_mat("ArenaBowl", (0.10, 0.13, 0.20), roughness=0.78)
    mat_rafter = make_pbr_mat("SteelRafter", (0.16, 0.19, 0.26), roughness=0.40, metallic=0.72)

    for tier in range(4):
        z_h = 0.65 + tier * 1.25
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 2.6 + tier * 1.4, z_h))
        far_step = bpy.context.active_object
        far_step.scale = (half_l * 2 + 8, 1.45, 1.2)
        far_step.data.materials.append(mat_bowl)
        baked.append(far_step)

        for side in (-1, 1):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(side * (half_l + 2.6 + tier * 1.4), 1.0, z_h))
            side_step = bpy.context.active_object
            side_step.scale = (1.45, half_w * 2 + 5, 1.2)
            side_step.data.materials.append(mat_bowl)
            baked.append(side_step)

    # High ceiling rafters (z=16.5m — clears high sideline broadcast camera cleanly)
    for rx in (-14, -7, 0, 7, 14):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(rx, 2.0, 16.5))
        beam = bpy.context.active_object
        beam.scale = (0.45, half_w * 2 + 12, 0.55)
        beam.data.materials.append(mat_rafter)
        baked.append(beam)

    # Unbaked dynamic LED perimeter ribbon (`ArenaRibbon`)
    mat_ribbon = make_pbr_mat("ArenaRibbonMat", (0.2, 0.7, 1.0), emission=(0.2, 0.7, 1.0), emission_strength=2.0)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 1.85, 0.95))
    ribbon = bpy.context.active_object
    ribbon.name = "ArenaRibbon"
    ribbon.scale = (half_l * 2 + 2, 0.14, 0.55)
    ribbon.data.materials.append(mat_ribbon)
    unbaked.append(ribbon)

    add_area_light("ArenaCeiling", (0, 0, 14.5), (0, 0, 0), energy=18000, size_x=22, size_y=12)

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -24.8, 21.8), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_indoor_broadcast.png"), lens_mm=34)
    remove_objects(mannequin)

    bake_and_export_glb(baked, unbaked, os.path.join(BAKED_DIR, "match-arena-indoor.glb"), tex_size=1024)


def build_aquatic_hall():
    reset_scene()
    baked = []
    unbaked = []

    half_l, half_w = 15.0, 10.0  # 30 x 20 reference footprint
    mat_tile = make_pbr_mat("WetTileDeck", (0.76, 0.84, 0.90), roughness=0.22, metallic=0.05)
    mat_balcony = make_pbr_mat("NatatoriumStand", (0.12, 0.18, 0.28), roughness=0.65)

    # Wet tiled pool surround deck
    for loc, scl in [
        ((0, half_w + 1.8, -0.05), (half_l * 2 + 7.2, 3.6, 0.2)),
        ((0, -(half_w + 1.8), -0.05), (half_l * 2 + 7.2, 3.6, 0.2)),
        ((-(half_l + 1.8), 0, -0.05), (3.6, half_w * 2, 0.2)),
        ((half_l + 1.8, 0, -0.05), (3.6, half_w * 2, 0.2)),
    ]:
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        deck = bpy.context.active_object
        deck.scale = scl
        deck.data.materials.append(mat_tile)
        baked.append(deck)

    # Far spectator gallery stands
    for tier in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, half_w + 4.4 + tier * 1.4, 1.0 + tier * 1.2))
        stand = bpy.context.active_object
        stand.scale = (half_l * 2 + 6, 1.4, 1.1)
        stand.data.materials.append(mat_balcony)
        baked.append(stand)

    add_area_light("AquaticDaylight", (0, 0, 14.0), (0, 0, 0), energy=16000, size_x=20, size_y=10, color=(0.82, 0.96, 1.0))

    mannequin = spawn_scale_mannequin(location=(0, 0, 0), seated=False)
    render_preview("CamBroadcast", (0, -24.8, 19.2), (0, 0, 0), os.path.join(PREVIEW_DIR, "match_aquatic_broadcast.png"), lens_mm=34)
    remove_objects(mannequin)

    bake_and_export_glb(baked, unbaked, os.path.join(BAKED_DIR, "match-aquatic-hall.glb"), tex_size=1024)


def build():
    ensure_dirs()
    build_outdoor_stadium()
    build_indoor_arena()
    build_aquatic_hall()


if __name__ == "__main__":
    build()
