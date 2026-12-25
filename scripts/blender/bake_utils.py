"""
Shared utilities for Franchise Manager headless Blender CLI asset generation,
1.80m scale mannequin verification renders, Cycles lightmap baking (WebP), and GLB export.
Compatible with Blender 4.0+.
"""

import math
import os
import bpy


REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PREVIEW_DIR = os.path.join(REPO_ROOT, "blender_previews")
BAKED_DIR = os.path.join(REPO_ROOT, "public", "models", "baked")


def ensure_dirs():
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    os.makedirs(BAKED_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("FMWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.015, 0.025, 0.05, 1.0)
        bg.inputs[1].default_value = 0.65


def make_pbr_mat(name, base_color, roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_bevel(obj, width=0.015, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth()


def add_area_light(name, location, rotation_deg, energy, size_x, size_y=None, color=(1.0, 0.98, 0.95)):
    light_data = bpy.data.lights.new(name=name, type="AREA")
    light_data.energy = energy
    light_data.color = color
    light_data.shape = "RECTANGLE" if size_y else "SQUARE"
    light_data.size = size_x
    if size_y:
        light_data.size_y = size_y
    light_obj = bpy.data.objects.new(name=name, object_data=light_data)
    light_obj.location = location
    light_obj.rotation_euler = tuple(math.radians(a) for a in rotation_deg)
    bpy.context.collection.objects.link(light_obj)
    return light_obj


def spawn_scale_mannequin(location=(0, 0, 0), seated=False):
    """Spawns a temporary 1.80m human scale reference mannequin for visual verification renders."""
    created = []
    mat = make_pbr_mat("_TempMannequinMat", (0.18, 0.72, 0.95), roughness=0.45)

    def part(name, loc, scale):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=loc)
        o = bpy.context.active_object
        o.name = f"_TempMannequin_{name}"
        o.scale = scale
        o.data.materials.append(mat)
        created.append(o)

    x, y, z = location
    if seated:
        # Seated torso + head (~1.38m crown height) behind 0.76m desk
        part("Pelvis", (x, y, z + 0.54), (0.19, 0.14, 0.12))
        part("Torso", (x, y, z + 0.88), (0.22, 0.13, 0.27))
        part("Head", (x, y, z + 1.26), (0.11, 0.12, 0.13))
        part("ArmL", (x - 0.24, y + 0.16, z + 0.82), (0.06, 0.20, 0.06))
        part("ArmR", (x + 0.24, y + 0.16, z + 0.82), (0.06, 0.20, 0.06))
    else:
        # Standing 1.80m human
        part("LegL", (x - 0.11, y, z + 0.45), (0.08, 0.08, 0.45))
        part("LegR", (x + 0.11, y, z + 0.45), (0.08, 0.08, 0.45))
        part("Torso", (x, y, z + 1.20), (0.22, 0.13, 0.30))
        part("Head", (x, y, z + 1.66), (0.11, 0.12, 0.14))
    return created


def remove_objects(objs):
    for o in objs:
        if o and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)


def render_preview(camera_name, location, target, filepath, lens_mm=38.0):
    cam_data = bpy.data.cameras.new(camera_name)
    cam_data.lens = lens_mm
    cam_obj = bpy.data.objects.new(camera_name, cam_data)
    cam_obj.location = location
    bpy.context.collection.objects.link(cam_obj)

    direction = (
        target[0] - location[0],
        target[1] - location[1],
        target[2] - location[2],
    )
    from mathutils import Vector

    rot_quat = Vector(direction).to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()

    bpy.context.scene.camera = cam_obj
    bpy.context.scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)


def bake_and_export_glb(baked_objects, keep_unbaked_objects, output_glb_path, tex_size=1024):
    """
    Applies modifiers, joins static baked objects into a single UV-unwrapped Cycles lightmapped mesh
    (1024px WebP packed into GLB), preserves named unbaked dynamic meshes, and exports `.glb`.
    """
    ensure_dirs()

    # Apply modifiers on all exported meshes
    for obj in list(baked_objects) + list(keep_unbaked_objects):
        if obj.type != "MESH":
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)

    if baked_objects:
        bpy.ops.object.select_all(action="DESELECT")
        for o in baked_objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = baked_objects[0]
        if len(baked_objects) > 1:
            bpy.ops.object.join()
        merged = bpy.context.active_object
        merged.name = "BakedArchitecture"

        # Clean Smart UV Project with margin
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode="OBJECT")

        # Create bake target image
        bake_img = bpy.data.images.new(
            name="BakedLightmap", width=tex_size, height=tex_size, alpha=False
        )
        for mat in merged.data.materials:
            if not mat or not mat.use_nodes:
                continue
            nt = mat.node_tree
            tex_node = nt.nodes.new("ShaderNodeTexImage")
            tex_node.image = bake_img
            nt.nodes.active = tex_node

        bpy.context.scene.cycles.samples = 48
        bpy.ops.object.bake(type="COMBINED", margin=4)

        # Save baked lightmap as WebP and re-assign clean single baked material
        webp_path = output_glb_path.replace(".glb", "_lightmap.webp")
        bake_img.filepath_raw = webp_path
        bake_img.file_format = "WEBP"
        bake_img.save()

        baked_mat = bpy.data.materials.new(name="BakedSurfaceMat")
        baked_mat.use_nodes = True
        nt = baked_mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = bpy.data.images.load(webp_path)
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.58
        bsdf.inputs["Metallic"].default_value = 0.08

        merged.data.materials.clear()
        merged.data.materials.append(baked_mat)
        export_list = [merged] + list(keep_unbaked_objects)
    else:
        export_list = list(keep_unbaked_objects)

    bpy.ops.object.select_all(action="DESELECT")
    for o in export_list:
        o.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=output_glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_image_format="WEBP",
        export_image_quality=82,
    )
    print(f"[FM Blender] Exported: {output_glb_path}")
