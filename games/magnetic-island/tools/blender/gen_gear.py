"""生成 10 齿低模齿轮：倒角、平面着色、顶点色、AO、GLB 与三视图。"""
from __future__ import annotations

import math
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy
import bmesh

import style_kit as kit

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
GLB_PATH = os.path.join(ROOT, "assets", "magnetic", "art", "heroes", "gear.glb")
PREVIEW_DIR = os.path.join(REPO_ROOT, "docs", "superpowers", "specs", "assets", "magnetic-island", "asset-previews")
PREVIEW_PATH = os.path.join(PREVIEW_DIR, "gear.png")

TEETH = 10
R_TIP = 0.45
R_ROOT = 0.34
THICK = 0.10


def make_mesh_object(name: str, verts, faces) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(f"{name}-mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_body() -> bpy.types.Object:
    """齿圈 + 内孔；不是实心圆盘，正面要能读出辐条和透空。"""
    profile = []
    for i in range(TEETH * 2):
        angle = 2.0 * math.pi * i / (TEETH * 2) + math.pi / (TEETH * 2)
        radius = R_TIP if i % 2 == 0 else R_ROOT
        profile.append((radius * math.cos(angle), radius * math.sin(angle)))

    inner = []
    r_inner = 0.24
    for i in range(TEETH * 2):
        angle = 2.0 * math.pi * i / (TEETH * 2) + math.pi / (TEETH * 2)
        inner.append((r_inner * math.cos(angle), r_inner * math.sin(angle)))

    bm = bmesh.new()
    bottom_outer = [bm.verts.new((x, y, -THICK / 2.0)) for x, y in profile]
    top_outer = [bm.verts.new((x, y, THICK / 2.0)) for x, y in profile]
    bottom_inner = [bm.verts.new((x, y, -THICK / 2.0)) for x, y in inner]
    top_inner = [bm.verts.new((x, y, THICK / 2.0)) for x, y in inner]
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((top_outer[i], top_outer[j], top_inner[j], top_inner[i]))
        bm.faces.new((bottom_outer[j], bottom_outer[i], bottom_inner[i], bottom_inner[j]))
        bm.faces.new((bottom_outer[i], bottom_outer[j], top_outer[j], top_outer[i]))
        bm.faces.new((bottom_inner[j], bottom_inner[i], top_inner[i], top_inner[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("gear-body-mesh")
    bm.to_mesh(mesh)
    bm.free()
    body = bpy.data.objects.new("gear-body", mesh)
    bpy.context.scene.collection.objects.link(body)

    # 只在 10 个齿尖的竖边上做 0.02 倒角，避免整圈倒角把 140 tri 预算吃光。
    tip_edges = []
    for edge in body.data.edges:
        a = body.data.vertices[edge.vertices[0]].co
        b = body.data.vertices[edge.vertices[1]].co
        if abs(a.z - b.z) < THICK * 0.5:
            continue
        if math.hypot(a.x, a.y) > (R_ROOT + R_TIP) * 0.5 and math.hypot(b.x, b.y) > (R_ROOT + R_TIP) * 0.5:
            tip_edges.append(edge.index)
    kit.bevel_edges(body, tip_edges, width=0.02, segments=1)
    return body


def build_hub() -> bpy.types.Object:
    segments = 12
    radius = 0.11
    z = THICK / 2.0 + 0.0025
    verts = [(0.0, 0.0, z)]
    for i in range(segments):
        angle = 2.0 * math.pi * i / segments
        verts.append((radius * math.cos(angle), radius * math.sin(angle), z))
    faces = [(0, i + 1, (i + 1) % segments + 1) for i in range(segments)]
    return make_mesh_object("gear-hub", verts, faces)


def build_spokes() -> bpy.types.Object:
    verts = []
    faces = []
    z = THICK / 2.0 + 0.0015
    for i in range(4):
        angle = math.pi / 2.0 * i + math.pi / 4.0
        half = 0.055
        r0, r1 = 0.11, 0.24
        points = [
            (r0 * math.cos(angle - half), r0 * math.sin(angle - half), z),
            (r1 * math.cos(angle - half), r1 * math.sin(angle - half), z),
            (r1 * math.cos(angle + half), r1 * math.sin(angle + half), z),
            (r0 * math.cos(angle + half), r0 * math.sin(angle + half), z),
        ]
        base = len(verts)
        verts.extend(points)
        faces.append((base, base + 1, base + 2, base + 3))
    return make_mesh_object("gear-spokes", verts, faces)


def main() -> None:
    kit.reset_scene()
    body = build_body()
    kit.assign_color(body, kit.PALETTE["brassGold"])

    hub = build_hub()
    kit.assign_color(hub, kit.PALETTE["creamGold"])

    spokes = build_spokes()
    kit.assign_color(spokes, kit.PALETTE["brassGold"])

    gear = kit.join_objects([body, hub, spokes], "gear")
    kit.shade_flat(gear)
    kit.bake_ao(gear, samples=48, distance=0.25)

    tris = kit.tri_count(gear)
    print(f"[gen_gear] GEAR_TRIS={tris} verts={len(gear.data.vertices)}")
    if not (140 <= tris <= 280):
        raise SystemExit(f"gear tri budget violated: {tris} not in 140..280")

    kit.export_glb(gear, GLB_PATH)
    print(f"[gen_gear] wrote {GLB_PATH}")

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    kit.setup_preview_material(gear)
    front = os.path.join(PREVIEW_DIR, "gear-front.png")
    threeq = os.path.join(PREVIEW_DIR, "gear-3q.png")
    top = os.path.join(PREVIEW_DIR, "gear-top.png")
    kit.render_view(gear, front, (0.0, -2.2, 0.2))
    kit.render_view(gear, threeq, (1.6, -1.6, 1.2))
    kit.render_view(gear, top, (0.0, 0.0, 2.2))

    combine = os.path.join(HERE, "combine_views.py")
    python = shutil.which("python3") or "/usr/bin/python3"
    try:
        subprocess.run([python, combine, front, threeq, top, PREVIEW_PATH], check=True)
    except Exception as exc:  # PIL 缺失时至少留下 3/4 视图
        print(f"[gen_gear] combine failed ({exc}); fallback to 3/4 view")
        shutil.copyfile(threeq, PREVIEW_PATH)
    print(f"[gen_gear] wrote {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
