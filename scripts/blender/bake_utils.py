"""
Shared utilities for Franchise Manager headless Blender 4.x CLI asset generation,
procedural PBR shading, 1.80m scale mannequin verification renders, Cycles lightmap
baking (2K WebP, auto-GPU with CPU fallback), and mobile-ready GLB export.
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


def _configure_cycles_device(scene):
    """Enable GPU rendering (OPTIX/CUDA/HIP/METAL) automatically when available, else CPU."""
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpu_found = False
                for dev in prefs.devices:
                    if dev.type == backend:
                        dev.use = True
                        gpu_found = True
                    else:
                        dev.use = False
                if gpu_found:
                    scene.cycles.device = "GPU"
                    print(f"[FM Blender] Cycles GPU enabled: {backend}")
                    return
            except Exception:
                continue
    except Exception:
        pass
    print("[FM Blender] Cycles using CPU + OpenImageDenoise")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    _configure_cycles_device(scene)
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("FMWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.014, 0.024, 0.052, 1.0)
        bg.inputs[1].default_value = 0.75


def make_pbr_mat(
    name,
    base_color,
    roughness=0.5,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    noise_scale=0.0,
    noise_color_var=0.08,
    bump_strength=0.0,
    pattern="NOISE",
):
    """
    Creates a rich procedural PBR material with optional micro-variation (marble, brushed metal,
    concrete, wood grain, acoustic fabric, tile) so Cycles bakes carry real surface grain.
    """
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

    if noise_scale > 0.0:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        if pattern == "BRUSHED":
            mapping.inputs["Scale"].default_value = (noise_scale * 0.25, noise_scale * 4.5, noise_scale)
        elif pattern == "WOOD":
            mapping.inputs["Scale"].default_value = (noise_scale * 0.35, noise_scale * 3.2, noise_scale * 0.5)
        else:
            mapping.inputs["Scale"].default_value = (noise_scale, noise_scale, noise_scale)
        nt.links.new(tex_coord.outputs["Object"], mapping.inputs["Vector"])

        if pattern == "WOOD":
            tex = nt.nodes.new("ShaderNodeTexWave")
            tex.wave_type = "BANDS"
            tex.bands_direction = "X"
            tex.inputs["Scale"].default_value = 3.2
            tex.inputs["Distortion"].default_value = 4.5
            tex.inputs["Detail"].default_value = 4.0
        elif pattern == "TILE":
            tex = nt.nodes.new("ShaderNodeTexBrick")
            tex.inputs["Scale"].default_value = 1.0
            tex.inputs["Mortar Size"].default_value = 0.025
            tex.inputs["Mortar Smooth"].default_value = 0.1
            tex.inputs["Color1"].default_value = (*base_color, 1.0)
            darker = tuple(max(0.0, c * 0.86) for c in base_color)
            tex.inputs["Color2"].default_value = (*darker, 1.0)
            mortar = tuple(max(0.0, c * 0.48) for c in base_color)
            tex.inputs["Mortar"].default_value = (*mortar, 1.0)
        else:
            tex = nt.nodes.new("ShaderNodeTexNoise")
            tex.inputs["Scale"].default_value = 1.0
            tex.inputs["Detail"].default_value = 7.0
            tex.inputs["Roughness"].default_value = 0.6

        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])

        if pattern == "TILE":
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            fac_out = tex.outputs["Fac"]
        else:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MIX"
            c_dark = tuple(max(0.0, c * (1.0 - noise_color_var)) for c in base_color)
            c_light = tuple(min(1.0, c * (1.0 + noise_color_var * 1.15)) for c in base_color)
            mix.inputs["A"].default_value = (*c_dark, 1.0)
            mix.inputs["B"].default_value = (*c_light, 1.0)
            nt.links.new(tex.outputs["Fac"], mix.inputs["Factor"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
            fac_out = tex.outputs["Fac"]

        # Subtle roughness variation
        rough_map = nt.nodes.new("ShaderNodeMapRange")
        rough_map.inputs["To Min"].default_value = max(0.04, roughness - 0.09)
        rough_map.inputs["To Max"].default_value = min(0.98, roughness + 0.09)
        nt.links.new(fac_out, rough_map.inputs["Value"])
        nt.links.new(rough_map.outputs["Result"], bsdf.inputs["Roughness"])

        if bump_strength > 0.0:
            bump = nt.nodes.new("ShaderNodeBump")
            bump.inputs["Strength"].default_value = bump_strength
            bump.inputs["Distance"].default_value = 0.02
            nt.links.new(fac_out, bump.inputs["Height"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def apply_scale(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def add_bevel(obj, width=0.015, segments=3):
    apply_scale(obj)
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


def add_spot_light(name, location, target, energy, spot_deg=42.0, blend=0.45, color=(1.0, 0.96, 0.88)):
    from mathutils import Vector

    light_data = bpy.data.lights.new(name=name, type="SPOT")
    light_data.energy = energy
    light_data.color = color
    light_data.spot_size = math.radians(spot_deg)
    light_data.spot_blend = blend
    light_data.shadow_soft_size = 0.25
    light_obj = bpy.data.objects.new(name=name, object_data=light_data)
    light_obj.location = location
    direction = Vector((target[0] - location[0], target[1] - location[1], target[2] - location[2]))
    light_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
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
        part("Pelvis", (x, y, z + 0.54), (0.19, 0.14, 0.12))
        part("Torso", (x, y, z + 0.88), (0.22, 0.13, 0.27))
        part("Head", (x, y, z + 1.26), (0.11, 0.12, 0.13))
        part("ArmL", (x - 0.24, y + 0.16, z + 0.82), (0.06, 0.20, 0.06))
        part("ArmR", (x + 0.24, y + 0.16, z + 0.82), (0.06, 0.20, 0.06))
    else:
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
    from mathutils import Vector

    cam_data = bpy.data.cameras.new(camera_name)
    cam_data.lens = lens_mm
    cam_obj = bpy.data.objects.new(camera_name, cam_data)
    cam_obj.location = location
    bpy.context.collection.objects.link(cam_obj)

    direction = Vector((target[0] - location[0], target[1] - location[1], target[2] - location[2]))
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    bpy.context.scene.camera = cam_obj
    bpy.context.scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam_obj, do_unlink=True)


def bake_and_export_glb(
    baked_objects,
    keep_unbaked_objects,
    output_glb_path,
    tex_size=2048,
    baked_roughness=0.48,
    baked_metallic=0.14,
    mesh_name="BakedArchitecture",
):
    """
    Applies transforms & modifiers, joins static architecture into a clean Smart-UV-projected
    mesh, bakes Cycles Combined lighting + GI + AO into a crisp WebP texture (using Standard view
    transform so Three.js ACESFilmicToneMapping never double-darkens the lightmap), preserves
    named dynamic/emissive unbaked meshes, and exports an optimized `.glb`.
    """
    ensure_dirs()
    scene = bpy.context.scene

    for obj in list(baked_objects) + list(keep_unbaked_objects):
        if obj.type != "MESH":
            continue
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        for mod in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    if baked_objects:
        bpy.ops.object.select_all(action="DESELECT")
        for o in baked_objects:
            o.select_set(True)
        bpy.context.view_layer.objects.active = baked_objects[0]
        if len(baked_objects) > 1:
            bpy.ops.object.join()
        merged = bpy.context.active_object
        merged.name = mesh_name

        # Clean Smart UV Project with safe margin
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015)
        bpy.ops.object.mode_set(mode="OBJECT")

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

        # Bake with Standard transform so Three.js ACES tone-mapping receives clean sRGB lightmaps
        prev_view = scene.view_settings.view_transform
        try:
            scene.view_settings.view_transform = "Standard"
        except Exception:
            pass
        scene.cycles.samples = 48
        scene.render.bake.use_pass_direct = True
        scene.render.bake.use_pass_indirect = True
        scene.render.bake.use_pass_diffuse = True
        scene.render.bake.use_pass_glossy = True
        scene.render.bake.use_pass_emit = True
        bpy.ops.object.bake(type="COMBINED", margin=6)

        webp_path = output_glb_path.replace(".glb", "_lightmap.webp")
        bake_img.filepath_raw = webp_path
        bake_img.file_format = "WEBP"
        bake_img.save()

        try:
            scene.view_settings.view_transform = prev_view
        except Exception:
            pass

        baked_mat = bpy.data.materials.new(name="BakedSurfaceMat")
        baked_mat.use_nodes = True
        nt = baked_mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = bpy.data.images.load(webp_path)
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = baked_roughness
        bsdf.inputs["Metallic"].default_value = baked_metallic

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
        export_image_quality=85,
    )
    print(f"[FM Blender] Exported ({tex_size}px Cycles WebP): {output_glb_path}")
