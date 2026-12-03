"""磁力浮岛 · Blender 低模粉彩风格工具。

所有生成脚本共用这一套单位、倒角、平面着色、色板和导出参数。
不导出相机/灯光/贴图；颜色只走 Color Attribute（COLOR_0）。
"""
from __future__ import annotations

import math
import os
import random
from typing import Iterable, List, Sequence, Tuple

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# 与 assets/magnetic/core/visual-palette.ts 完全一致；测试会逐项比对。
PALETTE = {
    "skyTop": "#9DD2DD",
    "skyHorizon": "#EBF1E3",
    "cloudLit": "#F7F5E5",
    "cloudShade": "#DCE8DD",
    "grassLit": "#B6CF62",
    "grassMid": "#A7B74A",
    "grassShade": "#86965C",
    "grassDeep": "#575A32",
    "rockLit": "#C9A96E",
    "rockMid": "#AC8D59",
    "rockShade": "#987443",
    "tealLit": "#79CEC0",
    "tealDeep": "#1B6565",
    "creamGold": "#FAE3A2",
    "brassGold": "#E9B85C",
    "woodBrown": "#AB7C35",
    "fog": "#F5F7EB",
    "ink": "#2E3A38",
    "coral": "#E07A5F",
}

UNIT = 1.0
BEVEL_WIDTH = 0.03
BEVEL_SEGMENTS = 1
AO_RADIUS = 0.25
AO_SAMPLES = 64
COLOR_ATTR = "Col"


def srgb_to_linear(channel: float) -> float:
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hex_color: str, alpha: float = 1.0) -> Tuple[float, float, float, float]:
    # Cocos 输出端会做 LinearToSRGB；这里用 gamma 2.0 近似写入线性分量，
    # 让最终显示色贴近色板。与 runtime/visual/diorama/material.ts 的 hexToSrgb 必须同步。
    h = hex_color.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (r ** 2.0, g ** 2.0, b ** 2.0, alpha)


def reset_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = UNIT


def ensure_color_attr(obj: bpy.types.Object):
    mesh = obj.data
    if COLOR_ATTR in mesh.color_attributes:
        return mesh.color_attributes[COLOR_ATTR]
    return mesh.color_attributes.new(name=COLOR_ATTR, type="FLOAT_COLOR", domain="POINT")


def assign_color(obj: bpy.types.Object, hex_color: str) -> None:
    attr = ensure_color_attr(obj)
    rgba = hex_to_rgba(hex_color)
    for item in attr.data:
        item.color = rgba


def shade_flat(obj: bpy.types.Object) -> None:
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_flat()
    obj.select_set(False)


def apply_bevel(obj: bpy.types.Object, width: float = BEVEL_WIDTH, segments: int = BEVEL_SEGMENTS) -> None:
    mod = obj.modifiers.new("bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)


def bevel_edges(obj: bpy.types.Object, edge_indices: Sequence[int], width: float = 0.02, segments: int = 1) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table()
    edges = [bm.edges[i] for i in edge_indices if i < len(bm.edges)]
    if edges:
        bmesh.ops.bevel(bm, geom=edges, offset=width, segments=segments, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def join_objects(objs: Iterable[bpy.types.Object], name: str) -> bpy.types.Object:
    objs = list(objs)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    joined = bpy.context.active_object
    joined.name = name
    joined.data.name = f"{name}-mesh"
    return joined


def tri_count(obj: bpy.types.Object) -> int:
    mesh = obj.data
    mesh.calc_loop_triangles()
    return len(mesh.loop_triangles)


def bake_ao(obj: bpy.types.Object, samples: int = AO_SAMPLES, distance: float = AO_RADIUS) -> None:
    """顶点色 A 写入 AO：固定种子、余弦半球采样、BVH 射线。"""
    mesh = obj.data
    mesh.update()
    attr = ensure_color_attr(obj)
    verts = [obj.matrix_world @ v.co for v in mesh.vertices]
    polys = [tuple(p.vertices) for p in mesh.polygons]
    bvh = BVHTree.FromPolygons(verts, polys, all_triangles=False)
    rng = random.Random(7)

    for v in mesh.vertices:
        normal = (obj.matrix_world.to_3x3() @ v.normal).normalized()
        if normal.length < 0.5:
            normal = Vector((0.0, 0.0, 1.0))
        tangent = normal.cross(Vector((0.31, 0.71, 0.63)))
        if tangent.length < 1e-4:
            tangent = normal.cross(Vector((1.0, 0.0, 0.0)))
        tangent.normalize()
        bitangent = normal.cross(tangent).normalized()
        origin = obj.matrix_world @ v.co + normal * 0.002
        hits = 0
        for _ in range(samples):
            u1, u2 = rng.random(), rng.random()
            r = math.sqrt(u1)
            phi = 2.0 * math.pi * u2
            direction = tangent * (r * math.cos(phi)) + bitangent * (r * math.sin(phi)) + normal * math.sqrt(max(0.0, 1.0 - u1))
            if bvh.ray_cast(origin, direction, distance)[0] is not None:
                hits += 1
        ao = max(0.45, min(1.0, 1.0 - hits / max(1, samples)))
        color = attr.data[v.index].color
        attr.data[v.index].color = (color[0], color[1], color[2], ao)


def export_glb(obj: bpy.types.Object, filepath: str) -> None:
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_materials="NONE",
        export_vertex_color="ACTIVE",
        export_all_vertex_colors=True,
        export_active_vertex_color_when_no_material=True,
        export_normals=True,
    )


def setup_preview_material(obj: bpy.types.Object) -> None:
    mat = bpy.data.materials.new("preview-vertex-color")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    attr = nodes.new("ShaderNodeVertexColor")
    attr.layer_name = COLOR_ATTR
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 0.0
    links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    obj.data.materials.append(mat)


def render_view(obj: bpy.types.Object, filepath: str, camera_pos: Tuple[float, float, float], ortho_scale: float = 1.15, target_z: float = 0.0) -> None:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "VERTEX"
    scene.display.shading.show_shadows = True
    scene.display.shading.show_cavity = True
    scene.display.shading.cavity_type = "BOTH"
    scene.display.shading.background_type = "VIEWPORT"
    scene.display.shading.background_color = (0.961, 0.969, 0.922)

    cam_data = bpy.data.cameras.new("preview-camera")
    cam = bpy.data.objects.new("preview-camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = camera_pos
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = ortho_scale
    target = bpy.data.objects.new("preview-target", None)
    scene.collection.objects.link(target)
    target.location = (0.0, 0.0, target_z)
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    scene.camera = cam
    scene.render.filepath = filepath
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(target, do_unlink=True)


def print_stats(obj: bpy.types.Object, label: str) -> None:
    print(f"[style_kit] {label}: verts={len(obj.data.vertices)} tris={tri_count(obj)}")
