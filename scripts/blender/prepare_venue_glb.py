"""
Inspects all existing `.glb` assets in `public/models/stadiums/` (printing triangle counts,
dimensions, and rendering 720p inspection PNGs into `blender_previews/inspect_*.png`) AND
auto-normalizes any external Sketchfab/Fab `.glb`/`.fbx` venues dropped into
`public/models/venues/raw/{outdoor,indoor,aquatic}.{glb,fbx}` into mobile-optimized,
camera-cleared `public/models/venues/venue-{outdoor,indoor,aquatic}.glb`.

Run locally (Blender 4.x / 5.x):
  blender --background --python scripts/blender/prepare_venue_glb.py
"""

import glob
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
from bake_utils import (
    PREVIEW_DIR,
    REPO_ROOT,
    add_area_light,
    ensure_dirs,
    render_preview,
    reset_scene,
)

STADIUMS_DIR = os.path.join(REPO_ROOT, "public", "models", "stadiums")
VENUES_DIR = os.path.join(REPO_ROOT, "public", "models", "venues")
RAW_VENUES_DIR = os.path.join(VENUES_DIR, "raw")


def measure_scene_bounds(meshes):
    min_v = Vector((1e9, 1e9, 1e9))
    max_v = Vector((-1e9, -1e9, -1e9))
    total_tris = 0
    for m in meshes:
        total_tris += sum(max(1, len(p.vertices) - 2) for p in m.data.polygons)
        for corner in m.bound_box:
            w = m.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, w.x)
            min_v.y = min(min_v.y, w.y)
            min_v.z = min(min_v.z, w.z)
            max_v.x = max(max_v.x, w.x)
            max_v.y = max(max_v.y, w.y)
            max_v.z = max(max_v.z, w.z)
    return min_v, max_v, total_tris


def import_any(filepath):
    ext = os.path.splitext(filepath)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=filepath)
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=filepath)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=filepath)
    else:
        return False
    return True


def inspect_existing_stadiums():
    """Renders quick 720p inspection previews of existing GLBs in public/models/stadiums/."""
    targets = [
        "stadium-grandstand.glb",
        "indoor-grandstand.glb",
        "soccer-stadium.glb",
        "multipurpose-arena.glb",
        "aquatic-center.glb",
        "press-conference.glb",
    ]
    for fname in targets:
        fpath = os.path.join(STADIUMS_DIR, fname)
        if not os.path.isfile(fpath):
            continue
        reset_scene()
        import_any(fpath)
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        if not meshes:
            continue
        min_v, max_v, tris = measure_scene_bounds(meshes)
        size = max_v - min_v
        center = (min_v + max_v) * 0.5
        span = max(size.x, size.y, size.z, 1.0)
        print(
            f"[FM Inspect] {fname}: {tris:,} tris | size=({size.x:.2f}m, {size.y:.2f}m, {size.z:.2f}m)"
        )
        add_area_light("InspectKey", (center.x + span, center.y - span * 1.4, center.z + span * 1.2), (48, 0, 32), energy=span * span * 28, size_x=span, size_y=span)
        add_area_light("InspectFill", (center.x - span, center.y - span, center.z + span * 0.8), (55, 0, -35), energy=span * span * 12, size_x=span, size_y=span, color=(0.76, 0.88, 1.0))

        slug = os.path.splitext(fname)[0]
        render_preview(
            "InspectCam",
            (center.x + span * 0.65, center.y - span * 1.45, center.z + span * 0.72),
            (center.x, center.y, center.z),
            os.path.join(PREVIEW_DIR, f"inspect_{slug}.png"),
            lens_mm=36,
        )


def prepare_raw_venues():
    """Normalizes any external Sketchfab/Fab venues placed in public/models/venues/raw/."""
    os.makedirs(VENUES_DIR, exist_ok=True)
    os.makedirs(RAW_VENUES_DIR, exist_ok=True)

    specs = [
        ("outdoor", 72.0, 65000),
        ("indoor", 46.0, 55000),
        ("aquatic", 42.0, 55000),
    ]
    for slug, target_span, max_tris in specs:
        matches = []
        for ext in ("glb", "gltf", "fbx", "obj"):
            matches.extend(glob.glob(os.path.join(RAW_VENUES_DIR, f"*{slug}*.{ext}")))
        if not matches:
            continue

        src_path = sorted(matches)[0]
        reset_scene()
        if not import_any(src_path):
            continue

        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        if not meshes:
            continue

        # Create root empty to center & scale uniformly
        root = bpy.data.objects.new("VenueRoot", None)
        bpy.context.collection.objects.link(root)
        for o in list(bpy.context.scene.objects):
            if o != root and o.parent is None:
                o.parent = root
        bpy.context.view_layer.update()

        min_v, max_v, total_tris = measure_scene_bounds(meshes)
        size = max_v - min_v
        horiz = max(size.x, size.y, 0.1)
        scale = target_span / horiz
        root.scale = (scale, scale, scale)
        bpy.context.view_layer.update()

        min_v2, max_v2, _ = measure_scene_bounds(meshes)
        center2 = (min_v2 + max_v2) * 0.5
        root.location = (-center2.x, -center2.y, -min_v2.z)
        bpy.context.view_layer.update()

        # Optimize polycount cleanly if exceeding Android WebView budget
        if total_tris > max_tris:
            ratio = max(0.08, max_tris / float(total_tris))
            for m in meshes:
                bpy.ops.object.select_all(action="DESELECT")
                m.select_set(True)
                bpy.context.view_layer.objects.active = m
                mod = m.modifiers.new(name="MobileDecimate", type="DECIMATE")
                mod.ratio = ratio
                bpy.ops.object.modifier_apply(modifier=mod.name)

        out_glb = os.path.join(VENUES_DIR, f"venue-{slug}.glb")
        bpy.ops.object.select_all(action="SELECT")
        bpy.ops.export_scene.gltf(
            filepath=out_glb,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_image_format="WEBP",
            export_image_quality=80,
        )
        print(f"[FM Venue] Prepared {out_glb} from {os.path.basename(src_path)} ({total_tris:,} source tris)")


def run():
    ensure_dirs()
    inspect_existing_stadiums()
    prepare_raw_venues()


if __name__ == "__main__":
    run()
