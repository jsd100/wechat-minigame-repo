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
# 岛体专用草色：参考图的草是偏灰的橄榄绿，不是荧光黄绿。
GRASS_LIT = "#A9CA52"
GRASS_MID = "#95B843"
GRASS_SHADE = "#7C9A38"
GRASS_DEEP = "#5E7A2E"
ROCK_LIT = "#E3C48F"
ROCK_MID = "#CDA56C"
ROCK_SHADE = "#A87E4B"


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
    """草顶：一个几乎全平的 n-gon 台面 + 草唇；平面不产生放射状明暗。"""
    rnd = random.Random(101)
    phase = rnd.random() * math.tau
    outer = [(x, y, 0.0) for x, y, _ in ring_points(SEG, R - 0.03, 0.0, phase, rnd, 0.018)]
    verts: list[tuple[float, float, float]] = [(0.0, 0.0, 0.0)]
    verts.extend(outer)
    lip_start = len(verts)
    for x, y, _ in outer:
        verts.append((x * 1.028, y * 1.028, -0.28))

    faces = []
    for i in range(SEG):
        faces.append((0, 1 + i, 1 + (i + 1) % SEG))
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append((1 + i, lip_start + i, lip_start + j, 1 + j))

    obj = make_object("grass-top", verts, faces)
    attr = kit.ensure_color_attr(obj)
    for v in obj.data.vertices:
        color = GRASS_MID if v.index <= SEG else GRASS_SHADE
        r, g, b, a = kit.hex_to_rgba(color)
        attr.data[v.index].color = (r, g, b, a)
    kit.shade_flat(obj)
    recalc_normals(obj)
    return obj


def build_patch(name: str, x: float, y: float, radius: float, color: str, segments: int = 8) -> bpy.types.Object:
    """草面上的扁平色斑：没有厚度，不参与立体明暗。"""
    verts = [(x, y, 0.012)]
    for i in range(segments):
        a = (i / segments) * math.tau
        r = radius * (0.82 + 0.18 * math.sin(i * 2.7))
        verts.append((x + math.cos(a) * r, y + math.sin(a) * r * 0.78, 0.012))
    faces = [(0, 1 + i, 1 + (i + 1) % segments) for i in range(segments)]
    obj = make_object(name, verts, faces)
    return finish(obj, color)


def ring_points(count: int, radius: float, z: float, phase: float, rnd: random.Random, jitter: float):
    pts = []
    for i in range(count):
        a = phase + (i / count) * math.tau
        rr = radius * (1.0 + (rnd.random() * 2.0 - 1.0) * jitter)
        pts.append((math.cos(a) * rr, math.sin(a) * rr, z + (rnd.random() * 2.0 - 1.0) * 0.025))
    return pts


def build_boulder(name: str, x: float, y: float, z: float, sx: float, sy: float, sz: float, color: str, rot: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1.0, location=(x, y, z))
    obj = bpy.context.object
    obj.name = name
    obj.scale = (sx, sy, sz)
    obj.rotation_euler[2] = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(obj, color)


def build_flower(name: str, x: float, y: float, color: str) -> bpy.types.Object:
    """小花：六边形花盘 + 细茎，远看是草面上的白/黄点。"""
    petals = 6
    verts = [(x, y, 0.155)]
    for i in range(petals):
        a = (i / petals) * math.tau
        verts.append((x + math.cos(a) * 0.050, y + math.sin(a) * 0.050, 0.155))
    faces = [(0, 1 + i, 1 + (i + 1) % petals) for i in range(petals)]
    disk = make_object(f"{name}-disk", verts, faces)
    finish(disk, color)
    stem = build_slab(f"{name}-stem", (x, y, 0.07), (0.014, 0.014, 0.14), 0.0, GRASS_DEEP)
    return kit.join_objects([disk, stem], name)


def build_tuft(name: str, x: float, y: float, h: float, rot: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.035, radius2=0.0, depth=h,
                                    location=(x, y, 0.18 + h / 2))
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler[2] = rot
    return finish(obj, GRASS_DEEP)


def build_cliff() -> bpy.types.Object:
    """不规则多面岩体：大三角面 + 竖向石板，读成巨岩而不是一层层蛋糕。

    每个三角面独立顶点、独立颜色、手动朝外法线；单面 culling 下必须闭合。
    """
    rnd = random.Random(303)
    count = 9
    phase = 0.08
    levels = [
        (3.16, -0.28, ["#F1DDB4", "#E4C892", "#D4B477"]),
        (3.02, -0.72, ["#EBD2A2", "#DCBE84", "#C9A96C"]),
        (2.80, -1.18, ["#E2C48E", "#D2B077", "#BE9A60"]),
        (2.52, -1.60, ["#D6B47C", "#C4A066", "#B08A52"]),
        (2.08, -2.02, ["#C6A268", "#B38C55", "#9C7644"]),
        (1.48, -2.40, ["#B28A52", "#9C7444", "#866037"]),
        (0.62, -2.68, ["#9C7444", "#855F38", "#6F4C2D"]),
    ]
    rings = []
    for li, (radius, z, palette) in enumerate(levels):
        pts = []
        for i in range(count):
            a = phase + (i / count) * math.tau + (rnd.random() - 0.5) * 0.10
            rr = radius * (1.0 + (rnd.random() - 0.5) * 0.10)
            zz = z + (rnd.random() - 0.5) * 0.07
            pts.append((math.cos(a) * rr, math.sin(a) * rr, zz))
        rings.append(pts)

    verts: list[tuple[float, float, float]] = []
    faces: list[tuple[int, int, int]] = []
    colors: list[tuple[float, float, float, float]] = []

    def add_tri(p1, p2, p3, color: str) -> None:
        n = (
            (p2[1] - p1[1]) * (p3[2] - p1[2]) - (p2[2] - p1[2]) * (p3[1] - p1[1]),
            (p2[2] - p1[2]) * (p3[0] - p1[0]) - (p2[0] - p1[0]) * (p3[2] - p1[2]),
            (p2[0] - p1[0]) * (p3[1] - p1[1]) - (p2[1] - p1[1]) * (p3[0] - p1[0]),
        )
        cx = (p1[0] + p2[0] + p3[0]) / 3
        cy = (p1[1] + p2[1] + p3[1]) / 3
        if n[0] * cx + n[1] * cy < 0:
            p2, p3 = p3, p2
        base = len(verts)
        verts.extend([p1, p2, p3])
        faces.append((base, base + 1, base + 2))
        r, g, b, a = kit.hex_to_rgba(color)
        for _ in range(3):
            colors.append((r, g, b, a))

    for li in range(len(rings) - 1):
        top = rings[li]
        bot = rings[li + 1]
        palette = levels[li][2]
        for i in range(count):
            j = (i + 1) % count
            # 每个格子拆成两个大三角，随机对角线，避免规则网格感。
            if rnd.random() < 0.5:
                tris = ((top[i], bot[i], bot[j]), (top[i], bot[j], top[j]))
            else:
                tris = ((top[i], bot[i], top[j]), (bot[i], bot[j], top[j]))
            for tri in tris:
                col = palette[rnd.randrange(len(palette))]
                add_tri(tri[0], tri[1], tri[2], col)

    apex = (0.0, 0.0, -3.02)
    last = rings[-1]
    for i in range(count):
        j = (i + 1) % count
        add_tri(last[i], last[j], apex, levels[-1][2][rnd.randrange(3)])

    mesh = bpy.data.meshes.new("cliff-rock-mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("cliff-rock", mesh)
    bpy.context.scene.collection.objects.link(obj)
    attr = kit.ensure_color_attr(obj)
    for i, c in enumerate(colors):
        attr.data[i].color = c
    kit.shade_flat(obj)
    return obj


def build_slab(name: str, location, size, rot_z: float, color: str) -> bpy.types.Object:
    """一块薄方石：贴在崖壁上或摆在草面上，读成“砌块”而不是卵石。"""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = Vector(size)
    obj.rotation_euler = (0.0, 0.0, rot_z)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(obj, color)


def main() -> None:
    kit.reset_scene()
    parts = [build_top(), build_cliff()]

    rnd = random.Random(77)

    # 草顶色斑：扁平的黄绿/深绿色块，模仿参考图草面的补丁。
    patch_specs = [
        (0.55, 0.9, 0.92, GRASS_LIT),
        (-1.15, -0.35, 0.70, GRASS_SHADE),
        (1.35, -1.05, 0.58, "#7E9546"),
        (-0.55, 1.55, 0.48, GRASS_LIT),
        (1.75, 1.35, 0.42, GRASS_SHADE),
    ]
    for i, (x, y, radius, color) in enumerate(patch_specs):
        parts.append(build_patch(f"grass-patch-{i}", x, y, radius, color))

    # 草顶边缘的几块露头石板，给俯视角度一点“可读的硬边”。
    for i in range(5):
        a = (i / 5) * math.tau + 0.4
        rr = R * (0.74 + rnd.random() * 0.12)
        s = 0.20 + rnd.random() * 0.14
        parts.append(build_slab(
            f"top-rock-{i}",
            (math.cos(a) * rr, math.sin(a) * rr, 0.03),
            (s * 1.4, s * 0.9, 0.07),
            a + math.pi * 0.5 + (rnd.random() - 0.5) * 0.4,
            ROCK_LIT if i % 2 else ROCK_MID,
        ))

    # 根须暂时关闭：直线圆柱在实机里读成水管，等有弯曲管状资产再开。

    # 草缘草簇：只放在外圈，形成毛边剪影，不挡塔和齿轮。
    tuft_rnd = random.Random(808)
    for ti in range(14):
        a = (ti / 14) * math.tau + tuft_rnd.random() * 0.12
        rad = 2.62 + tuft_rnd.random() * 0.34
        h = 0.12 + tuft_rnd.random() * 0.10
        for k in range(3):
            parts.append(build_tuft(f"草簇-{ti}-{k}", math.cos(a) * rad + (k - 1) * 0.045,
                                    math.sin(a) * rad + (k % 2) * 0.035, h * (0.8 + 0.2 * k),
                                    tuft_rnd.random() * math.tau))

    # 草面小花：白/黄两色，沿外圈和塔基散点。
    flower_specs = [
        (-2.42, 0.55, "#FFF6DE"), (-1.95, 1.85, "#F2C94C"), (-0.95, 2.55, "#FFF6DE"),
        (0.45, 2.75, "#FFF6DE"), (1.85, 2.10, "#F2C94C"), (2.55, 1.05, "#FFF6DE"),
        (-2.55, -0.65, "#F2C94C"), (2.35, -1.55, "#FFF6DE"), (0.95, -2.45, "#FFF6DE"),
        (-1.35, -2.10, "#F2C94C"), (-2.10, 0.20, "#FFF6DE"), (1.25, 1.95, "#FFF6DE"),
    ]
    for fi, (fx, fy, fc) in enumerate(flower_specs):
        parts.append(build_flower(f"小花-{fi}", fx, fy, fc))

    # 草面两块半埋砂岩，打破草顶的纯平面。
    parts.append(build_boulder("草面岩-0", 2.45, 0.35, 0.10, 0.34, 0.28, 0.28, "#D8BE8E", 0.6))
    parts.append(build_boulder("草面岩-1", -2.25, -1.30, 0.08, 0.28, 0.24, 0.24, "#C9AC7C", 2.1))

    island = kit.join_objects(parts, "island")
    # 对齐 Cocos 的 GRASS_TOP_Y=0.18：GLB 原点留在世界原点，草顶正好落在岛面高度。
    for v in island.data.vertices:
        v.co.z += 0.18
    kit.shade_flat(island)
    kit.bake_ao(island, samples=24, distance=0.45)
    # 草顶是平面：AO 的中心顶点会把平顶染成放射状扇面，这里把顶面 alpha 拉回 1。
    color_attr = island.data.color_attributes.active_color
    if color_attr:
        for v in island.data.vertices:
            if v.co.z > 0.10:
                c = color_attr.data[v.index].color
                color_attr.data[v.index].color = (c[0], c[1], c[2], 1.0)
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
