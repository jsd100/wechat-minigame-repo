"""生成《磁力浮岛》低模粉彩岛体：草顶、岩层崖壁、碎岩、黄铜岛缘。

尺寸：直径 6.4（半径 3.2），草顶 z=0，岛底 z≈-2.5。
颜色只写顶点色 COLOR_0；AO 写 alpha；无材质、无贴图。
"""
from __future__ import annotations

import math
import os
import random
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy
import bmesh
from mathutils import Vector

import style_kit as kit

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
GLB_PATH = os.path.join(ROOT, "assets", "magnetic", "art", "heroes", "island.glb")
PREVIEW_DIR = os.path.join(REPO_ROOT, "docs", "superpowers", "specs", "assets", "magnetic-island", "asset-previews")
PREVIEW_PATH = os.path.join(PREVIEW_DIR, "island.png")

R = 3.2
SEG = 28
P = kit.PALETTE


def make_object(name: str, verts, faces) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}-mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def recalc_normals(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def finish(obj: bpy.types.Object, color: str) -> bpy.types.Object:
    kit.shade_flat(obj)
    kit.assign_color(obj, color)
    recalc_normals(obj)
    return obj


def ring(count: int, radius: float, z: float, rnd: random.Random, r_jitter: float, z_jitter: float, phase: float = 0.0):
    pts = []
    for i in range(count):
        a = phase + (i / count) * math.tau
        rr = radius * (1.0 + (rnd.random() * 2.0 - 1.0) * r_jitter)
        zz = z + (rnd.random() * 2.0 - 1.0) * z_jitter
        pts.append((math.cos(a) * rr, math.sin(a) * rr, zz))
    return pts


def build_top() -> bpy.types.Object:
    """草顶：中心平台 + 两圈台面 + 草唇；顶点色从草亮到草暗。"""
    rnd = random.Random(101)
    phase = rnd.random() * math.tau
    rings = [
        (1.25, 0.025, "grassLit"),
        (2.35, 0.01, "grassMid"),
        (2.95, 0.005, "grassShade"),
        (R - 0.04, 0.0, "grassMid"),
    ]
    verts = [(0.0, 0.0, 0.02)]
    ring_starts = []
    for radius, z, _ in rings:
        pts = ring(SEG, radius, z, rnd, 0.012, 0.012, phase)
        ring_starts.append(len(verts))
        verts.extend(pts)

    # 草唇底环：直接复用草顶外环的 x/y，只向下压，避免两套顶点错位产生黑三角。
    top_start = ring_starts[-1]
    lip_start = len(verts)
    for i in range(SEG):
        x, y, _ = verts[top_start + i]
        verts.append((x * 0.985, y * 0.985, -0.55))

    faces = []
    first = ring_starts[0]
    for i in range(SEG):
        faces.append((0, first + i, first + (i + 1) % SEG))
    for k in range(len(ring_starts) - 1):
        a = ring_starts[k]
        b = ring_starts[k + 1]
        for i in range(SEG):
            j = (i + 1) % SEG
            faces.append((a + i, b + i, b + j, a + j))
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append((top_start + i, lip_start + i, lip_start + j, top_start + j))

    obj = make_object("grass-top", verts, faces)
    attr = kit.ensure_color_attr(obj)
    for v in obj.data.vertices:
        if v.index == 0 or v.index < ring_starts[1]:
            color = P["grassLit"]
        elif v.index < top_start:
            color = P["grassMid"]
        elif v.index < lip_start:
            color = P["grassMid"]
        else:
            color = P["grassShade"]
        r, g, b, a = kit.hex_to_rgba(color)
        attr.data[v.index].color = (r, g, b, a)
    kit.shade_flat(obj)
    recalc_normals(obj)
    return obj


def build_cliff() -> bpy.types.Object:
    """一整块连续岩壁：环与环共享顶点，避免分层错位和黑缝。"""
    rnd = random.Random(303)
    phase = rnd.random() * math.tau
    specs = [
        (3.04, -0.34, "#D8BA82"),
        (3.02, -0.64, "#C9A56A"),
        (2.96, -0.98, "#A98048"),
        (2.78, -1.32, "#D2AE72"),
        (2.52, -1.66, "#B88F53"),
        (2.18, -2.00, "#8E6A3C"),
        (1.80, -2.36, "#C7A066"),
        (1.36, -2.72, "#A17B45"),
        (0.86, -3.08, "#7F5C35"),
        (0.30, -3.42, "#6B4C2D"),
    ]
    verts = []
    starts = []
    colors = []
    for idx, (radius, z, color) in enumerate(specs):
        starts.append(len(verts))
        pts = ring(SEG, radius, z, rnd, 0.035 if idx < 6 else 0.09, 0.03, phase)
        shift = (idx % 2) * 0.012
        ca, sa = math.cos(shift), math.sin(shift)
        for x, y, zz in pts:
            verts.append((x * ca - y * sa, x * sa + y * ca, zz))
            colors.append(color)

    apex = len(verts)
    verts.append((0.0, 0.0, -3.52))
    colors.append("rockShade")

    faces = []
    for k in range(len(starts) - 1):
        a = starts[k]
        b = starts[k + 1]
        for i in range(SEG):
            j = (i + 1) % SEG
            faces.append((a + i, b + i, b + j, a + j))
    last = starts[-1]
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append((last + i, apex, last + j))

    obj = make_object("cliff", verts, faces)
    attr = kit.ensure_color_attr(obj)
    for i, color in enumerate(colors):
        r, g, b, a = kit.hex_to_rgba(P.get(color, color))
        attr.data[i].color = (r, g, b, a)
    kit.shade_flat(obj)
    recalc_normals(obj)
    return obj


def build_torus(name: str, major_r: float, minor_r: float, z: float, color: str, major_seg: int = 32, minor_seg: int = 4) -> bpy.types.Object:
    verts = []
    for i in range(major_seg):
        u = (i / major_seg) * math.tau
        for j in range(minor_seg):
            v = (j / minor_seg) * math.tau
            rr = major_r + minor_r * math.cos(v)
            verts.append((math.cos(u) * rr, math.sin(u) * rr, z + minor_r * math.sin(v)))
    faces = []
    for i in range(major_seg):
        ni = (i + 1) % major_seg
        for j in range(minor_seg):
            nj = (j + 1) % minor_seg
            faces.append((i * minor_seg + j, ni * minor_seg + j, ni * minor_seg + nj, i * minor_seg + nj))
    obj = make_object(name, verts, faces)
    return finish(obj, color)


def build_ico(name: str, location, scale, rotation, color: str, subdiv: int = 1) -> bpy.types.Object:
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    mesh = bpy.data.meshes.new(f"{name}-mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.scale = Vector(scale)
    obj.rotation_euler = rotation
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    return finish(obj, color)



def build_root(points, color: str, radius: float = 0.052) -> bpy.types.Object:
    """沿折线摆一串短圆柱，做从岛底垂下来的青绿色根须。"""
    objs = []
    prev = Vector(points[0])
    for i, point in enumerate(points[1:]):
        cur = Vector(point)
        vec = cur - prev
        length = vec.length
        if length < 1e-4:
            continue
        mid = (prev + cur) * 0.5
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=radius, depth=length, location=mid)
        obj = bpy.context.active_object
        obj.name = f"root-{i}"
        obj.rotation_mode = "QUATERNION"
        obj.rotation_quaternion = vec.to_track_quat("Z", "Y")
        kit.assign_color(obj, color)
        kit.shade_flat(obj)
        objs.append(obj)
        prev = cur
    return kit.join_objects(objs, "roots")



def main() -> None:
    kit.reset_scene()
    parts = [build_top(), build_cliff(), build_torus("brass-rim", R - 0.07, 0.035, -0.34, P["brassGold"])]

    rnd = random.Random(77)
    # 崖壁碎岩：嵌进岩层，打断“蛋糕”轮廓；颜色只在岩中/岩暗里选。
    for i in range(12):
        a = (i / 12) * math.tau + (rnd.random() - 0.5) * 0.18
        rr = R * (0.76 + rnd.random() * 0.18)
        z = -1.15 - rnd.random() * 1.75
        s = 0.18 + rnd.random() * 0.26
        color = P["rockMid"] if i % 3 else P["rockShade"]
        parts.append(build_ico(
            f"crag-{i}",
            (math.cos(a) * rr, math.sin(a) * rr, z),
            (s * (1.0 + rnd.random() * 0.5), s * (0.55 + rnd.random() * 0.35), s * (0.8 + rnd.random() * 0.4)),
            (rnd.random() * 0.8, rnd.random() * math.tau, rnd.random() * 0.6),
            color,
        ))

    # 草顶边缘的几块露头岩，给俯视角度一点“可读的硬边”。
    for i in range(5):
        a = (i / 5) * math.tau + 0.4
        rr = R * (0.74 + rnd.random() * 0.12)
        s = 0.18 + rnd.random() * 0.16
        parts.append(build_ico(
            f"top-rock-{i}",
            (math.cos(a) * rr, math.sin(a) * rr, 0.03),
            (s * 1.2, s * 0.7, s),
            (0.0, rnd.random() * math.tau, 0.0),
            P["rockLit"] if i % 2 else P["rockMid"],
        ))

    # 根须暂时关闭：直线圆柱在实机里读成水管，等有弯曲管状资产再开。

    island = kit.join_objects(parts, "island")
    # 对齐 Cocos 的 GRASS_TOP_Y=0.18：GLB 原点留在世界原点，草顶正好落在岛面高度。
    for v in island.data.vertices:
        v.co.z += 0.18
    kit.shade_flat(island)
    recalc_normals(island)
    kit.bake_ao(island, samples=24, distance=0.45)
    kit.print_stats(island, "island")

    kit.export_glb(island, GLB_PATH)
    print(f"[gen_island] wrote {GLB_PATH} ({os.path.getsize(GLB_PATH)} bytes)")

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    kit.setup_preview_material(island)
    views = [
        ("front", (0.0, -10.0, 2.0), 8.0),
        ("3q", (7.0, -8.0, 5.0), 8.2),
        ("top", (0.0, -0.6, 10.0), 7.2),
    ]
    outputs = []
    for name, pos, scale in views:
        out = os.path.join(PREVIEW_DIR, f"island-{name}.png")
        kit.render_view(island, out, pos, scale)
        outputs.append(out)
    combine = os.path.join(HERE, "combine_views.py")
    python = shutil.which("python3") or "/usr/bin/python3"
    try:
        subprocess.run([python, combine, *outputs, PREVIEW_PATH], check=True)
    except Exception as exc:
        print(f"[gen_island] combine failed ({exc}); fallback to 3/4 view")
        shutil.copyfile(outputs[1], PREVIEW_PATH)
    print(f"[gen_island] preview {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
