"""Convert a private, server-built OneCap scene with Blender's Python module."""

import math
import sys
from contextlib import chdir
from pathlib import Path
from unittest.mock import patch

import bpy
import bmesh
from io_scene_fbx import export_fbx_bin
from mathutils import Quaternion, Vector


def name_textures():
    # GLB images arrive packed but with empty paths. Blender's FBX writer
    # deduplicates by path, so unnamed eye and normal maps become skin color.
    roles = {"BASE COLOR": "BaseColor", "NORMAL MAP": "Normal", "METALLIC ROUGHNESS": "ORM_Specular"}
    names = {}
    for material in bpy.data.materials:
        if not material.use_nodes:
            continue
        for node in material.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.label in roles:
                names[node.image] = f"{material.name}_{roles[node.label]}"
    # Renaming a data-block reorders the live Blender collection.
    for i, image in enumerate(list(bpy.data.images), 1):
        suffix = "jpg" if image.file_format == "JPEG" else "png"
        image.name = f"{names.get(image, 'Image')}_{i}.{suffix}"
        image.filepath_raw = f"//textures/{image.name}"
        data = image.packed_file.data
        image.pack(data=data, data_len=len(data))


def embedded_path(image, _scene_data):
    # Blender 4.5 emits both an absolute server path and a relative path.
    # Both records can point at the portable name of the embedded image.
    filename = image.filepath.removeprefix("//")
    return filename, filename


def prepare_game_eyes(scene):
    # Early OneCap heads use glTF's unlit extension for the eyes. FBX only
    # follows texture links to the Principled shader, not to Emission.
    for obj in scene.objects:
        if obj.name not in {"left_eye", "right_eye"}:
            continue
        tree = obj.active_material.node_tree
        if any(n.type == "BSDF_PRINCIPLED" for n in tree.nodes):
            continue
        texture = next(n for n in tree.nodes if n.type == "TEX_IMAGE")
        output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
        shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
        tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
        tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])


def weld_skin(mesh):
    # glTF splits positions on UV seams. Blender stores UVs per face corner,
    # so the skin can be sculpted continuously without changing its UV map.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    first, duplicates = {}, {}
    for vertex in bm.verts:
        original = first.setdefault(tuple(vertex.co), vertex)
        if vertex != original:
            duplicates[vertex] = original
    if duplicates:
        bmesh.ops.weld_verts(bm, targetmap=duplicates)
        if len(bm.faces) == len(mesh.polygons):
            normals = [n.vector[:] for n in mesh.corner_normals]
            bm.to_mesh(mesh)
            mesh.update()
            mesh.normals_split_custom_set(normals)
    bm.free()


def group_for(obj):
    if obj.type == "LIGHT":
        return "Lighting"
    if obj.name == "Hair":
        return "Hair"
    if obj.name in {"teeth", "gums", "tongue"}:
        return "Mouth"
    if (obj.name.startswith(("left_eye", "right_eye")) or obj.name.endswith("_lashes")
            or obj.name in {"Tearline", "Eyelashes"}):
        return "Eyes"
    if obj.parent and obj.parent.name == "Body":
        return "Body" if obj.name == "Hands" else "Clothing"
    return "Head"


def organize(scene):
    # The GLB has placement nodes above the actual parts. Keep the world
    # transforms while moving each part into an editable collection.
    collections = {}
    for obj in list(scene.objects):
        if obj.type not in {"MESH", "LIGHT"}:
            continue
        group = group_for(obj)
        if group not in collections:
            collection = bpy.data.collections.new(group)
            scene.collection.children.link(collection)
            collections[group] = collection
        world = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = world
        for collection in list(obj.users_collection):
            collection.objects.unlink(obj)
        collections[group].objects.link(obj)
        obj.select_set(False)
    for obj in list(scene.objects):
        if obj.type == "EMPTY":
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.context.view_layer.update()
    skin = scene.objects["Skin"]
    weld_skin(skin.data)
    skin.select_set(True)
    bpy.context.view_layer.objects.active = skin


def skin_material(scene):
    # glTF stores occlusion for re-export, but leaves it outside Blender's
    # surface shader. Keep the albedo intact and add subtle, editable cavity
    # shading. Cycles already traces much of the larger-scale occlusion.
    tree = scene.objects["Skin"].active_material.node_tree
    shader = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    base = shader.inputs["Base Color"]
    occlusion = next((node.inputs["Occlusion"] for node in tree.nodes
                      if node.type == "GROUP" and "Occlusion" in node.inputs), None)
    if occlusion and occlusion.is_linked and base.is_linked:
        color = base.links[0].from_socket
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.label = "Cavity"
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 0.28
        mix.location = (shader.location.x - 225, color.node.location.y)
        tree.links.new(color, mix.inputs[1])
        tree.links.new(occlusion.links[0].from_socket, mix.inputs[2])
        tree.links.new(mix.outputs[0], base)


def studio_world(scene, hdr):
    world = scene.world = bpy.data.worlds.new("OneCap Studio")
    world.use_nodes = True
    tree = world.node_tree
    background = tree.nodes.get("Background")
    if not hdr.is_file():
        background.inputs["Color"].default_value = (0.25, 0.26, 0.30, 1)
        return
    # Blender retains the original load path in the .blend even after packing.
    # Stage only a plain file name, never the private job directory.
    with chdir(hdr.parent):
        image = bpy.data.images.load(hdr.name)
    image.name = "head.hdr"
    image.filepath_raw = "//head.hdr"
    data = hdr.read_bytes()
    image.pack(data=data, data_len=len(data))
    # OneCap's panorama looks along +Z in the middle and +X on the right.
    # After glTF import these are -Y and +X. Convert the lookup to (-y,-x,z).
    tex = tree.nodes.new("ShaderNodeTexEnvironment")
    tex.location = (-600, 300)
    tex.image = image
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.location = (-850, 300)
    mapping.vector_type = "VECTOR"
    mapping.inputs["Scale"].default_value[1] = -1
    mapping.inputs["Rotation"].default_value[2] = -math.pi / 2
    coords = tree.nodes.new("ShaderNodeTexCoord")
    coords.location = (-1070, 300)
    tree.links.new(coords.outputs["Generated"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    tree.links.new(tex.outputs["Color"], background.inputs["Color"])
    background.inputs["Strength"].default_value = 0.3


def setup_portrait(scene, lo, hi, hdr):
    skin_material(scene)
    center = (lo + hi) * 0.5
    span = hi - lo
    size = max(span)
    full_body = span.z > 1
    collection = bpy.data.collections.new("Studio")
    scene.collection.children.link(collection)
    camera = bpy.data.cameras.new("Portrait")
    camera.type = "ORTHO"
    camera.ortho_scale = max(span.x * (4 / 3 if full_body else 1), span.z) * 1.14
    camera.clip_start = 0.001
    scene.camera = bpy.data.objects.new("Portrait", camera)
    scene.camera.location = center + Vector((0, -4 * size, 0))
    scene.camera.rotation_euler = (math.pi / 2, 0, 0)
    collection.objects.link(scene.camera)

    def softbox(name, direction, width, power, color):
        lamp = bpy.data.lights.new(name, "AREA")
        lamp.shape = "DISK"
        lamp.size = width * size
        lamp.energy = power * (size * 3) ** 2
        lamp.color = color
        obj = bpy.data.objects.new(name, lamp)
        obj.location = center + Vector(direction).normalized() * (3 * size)
        obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()
        collection.objects.link(obj)

    softbox("Key", (-0.52, -1, 0.55), 1.65, 11.6, (1.0, 0.94, 0.88))
    softbox("Fill", (0.9, -1, 0.24), 2.4, 3.1, (0.82, 0.91, 1.0))
    softbox("Rim", (0.65, 1, 0.65), 1.8, 16.0, (0.84, 0.91, 1.0))
    softbox("Catchlight", (0.20, -1, 0.19), 0.25, 0.52, (1.0, 0.98, 0.96))
    studio_world(scene, hdr)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1536 if full_body else 2048
    scene.render.resolution_y = 2048
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = "//OneCap.png"


def frame_model(scene, hdr):
    # The factory Shading workspace otherwise stores the account's home path.
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                if space.type == "FILE_BROWSER" and space.params:
                    # DNA serializes the entire buffer past the terminating NUL.
                    space.params.directory = b"/" * len(space.params.directory)
                    space.params.directory = b"//"
    corners = [obj.matrix_world @ Vector(v) for obj in scene.objects
               if obj.type == "MESH" for v in obj.bound_box]
    lo = Vector(map(min, zip(*corners)))
    hi = Vector(map(max, zip(*corners)))
    setup_portrait(scene, lo, hi, hdr)
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        space = area.spaces.active
        space.overlay.show_overlays = False
        space.shading.type = "MATERIAL"
        space.shading.use_scene_lights = True
        space.shading.use_scene_world = True
        space.clip_start = 0.001
        view = space.region_3d
        view.view_location = (lo + hi) * 0.5
        view.view_rotation = Quaternion((1, 0, 0), math.pi / 2)
        view.view_perspective = "ORTHO"
        view.view_distance = max(hi - lo) * 1.5


def export(source, destination):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = "OneCap"
    scene.unit_settings.system = "METRIC"
    bpy.ops.import_scene.gltf(filepath=str(source), import_pack_images=True)
    name_textures()
    if destination.suffix == ".blend":
        organize(scene)
        frame_model(scene, source.with_suffix(".hdr"))
        bpy.ops.wm.save_as_mainfile(filepath=str(destination), compress=True, relative_remap=False)
    elif destination.suffix == ".fbx":
        # The glass layers require a dedicated eye shader. Keep the opaque
        # eyeballs, and omit the dense individual hair strands.
        for obj in list(scene.objects):
            if obj.name in {"Hair", "Tearline"} or obj.name.endswith("_cornea"):
                bpy.data.objects.remove(obj, do_unlink=True)
        prepare_game_eyes(scene)
        with patch.object(export_fbx_bin, "_gen_vid_path", embedded_path):
            bpy.ops.export_scene.fbx(
                filepath=str(destination),
                object_types={"MESH"},
                path_mode="COPY",
                embed_textures=True,
                bake_anim=False,
                use_mesh_modifiers=False,
                apply_scale_options="FBX_SCALE_UNITS",
            )


if __name__ == "__main__":
    export(*(Path(arg).resolve() for arg in sys.argv[1:]))
