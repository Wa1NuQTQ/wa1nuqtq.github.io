"""Optional offline check. Pass one or more trusted OneCap GLB test fixtures."""

import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
import zstandard
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


EXPORTER = Path(__file__).resolve().parents[1] / "blender_export.py"


def meshes():
    return {obj.name for obj in bpy.context.scene.objects if obj.type == "MESH"}


def skin():
    obj = bpy.data.objects["Skin"]
    mesh = obj.data
    positions = np.array([obj.matrix_world @ vertex.co for vertex in mesh.vertices])
    corners = positions[[loop.vertex_index for loop in mesh.loops]]
    uv = np.array([corner.uv[:] for corner in mesh.uv_layers[0].data])
    normals = np.array([n.vector[:] for n in mesh.corner_normals])
    return corners, uv, normals


def images(*labels):
    return {
        (material.name, node.image.packed_file.data)
        for material in bpy.data.materials if material.use_nodes
        for node in material.node_tree.nodes if node.type == "TEX_IMAGE"
        if not labels or node.label in labels
    }


def check_view(hdr):
    scene = bpy.context.scene
    assert scene.render.engine == "CYCLES" and scene.render.film_transparent
    assert scene.camera.data.type == "ORTHO"
    studio = scene.collection.children["Studio"].objects
    assert scene.camera.name in studio
    assert sum(o.type == "LIGHT" and o.data.type == "AREA" for o in studio) == 4
    env = [n.image for n in scene.world.node_tree.nodes if n.type == "TEX_ENVIRONMENT"]
    expected = [("//head.hdr", hdr.read_bytes())] if hdr.is_file() else []
    assert [(img.filepath, img.packed_file.data) for img in env] == expected
    view = next(a.spaces.active for a in bpy.context.screen.areas if a.type == "VIEW_3D")
    frame = view.region_3d
    assert frame.view_perspective == "ORTHO" and view.shading.type == "MATERIAL"
    assert view.shading.use_scene_lights and view.shading.use_scene_world
    assert (frame.view_rotation @ Vector((0, 0, -1))).y > 0.99
    for obj in scene.objects:
        if obj.type == "MESH":
            for point in obj.bound_box:
                position = obj.matrix_world @ Vector(point)
                delta = position - frame.view_location
                assert max(abs(delta.x), abs(delta.z)) < frame.view_distance * 0.4
                x, y, depth = world_to_camera_view(scene, scene.camera, position)
                assert 0.01 < x < 0.99 and 0.01 < y < 0.99
                assert scene.camera.data.clip_start < depth < scene.camera.data.clip_end


def check(source, directory):
    glb = directory / "source.glb"
    shutil.copyfile(source, glb)
    hdr = Path(source).with_suffix(".hdr")
    if hdr.is_file():
        shutil.copyfile(hdr, glb.with_suffix(".hdr"))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    parts, textures = meshes(), images()
    game_textures = images("BASE COLOR", "NORMAL MAP")
    corners, uv, normals = skin()
    for ext in ("blend", "fbx"):
        dest = directory / f"export.{ext}"
        subprocess.run(
            [sys.executable, "-I", "-B", EXPORTER, glb, dest], check=True, cwd=directory,
            env=dict(os.environ, HOME=str(directory), TMPDIR=str(directory)),
        )
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if ext == "blend":
            with zstandard.ZstdDecompressor().stream_reader(dest.open("rb")) as stream:
                assert directory.name.encode() not in stream.read()
            bpy.ops.wm.open_mainfile(filepath=str(dest), load_ui=True)
            check_view(hdr)
            assert meshes() == parts and images() == textures
            assert len(bpy.data.objects["Skin"].data.vertices) == len(np.unique(corners, axis=0))
        else:
            assert directory.name.encode() not in dest.read_bytes()
            bpy.ops.import_scene.fbx(filepath=str(dest))
            assert meshes() == parts - {"Hair", "Tearline", "left_eye_cornea", "right_eye_cornea"}
            # FBX retains the eye maps and skin color/normal. Packed ORM is separate.
            assert images() == game_textures
        points, coords, directions = skin()
        np.testing.assert_allclose(points, corners, atol=1e-6)
        np.testing.assert_allclose(coords, uv, atol=1e-6)
        assert np.min(np.sum(directions * normals, axis=1)) > 0.9999


if __name__ == "__main__":
    if not sys.argv[1:]:
        sys.exit("Usage: blender_check.py fixture.glb [additional.glb ...]")
    for i, fixture in enumerate(sys.argv[1:], 1):
        with TemporaryDirectory() as folder:
            check(fixture, Path(folder).resolve())
        print(f"Fixture {i} passed")
