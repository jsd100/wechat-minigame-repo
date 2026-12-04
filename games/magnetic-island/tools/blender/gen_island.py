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
GRASS_LIT = "#C4D361"
GRASS_MID = "#AFC24F"
GRASS_SHADE = "#8CA03E"
GRASS_DEEP = "#6F8330"
ROCK_LIT = "#E8CFA0"
ROCK_MID = "#D2B27A"
ROCK_SHADE = "#B08A58"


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
        verts.append((x * 1.022, y * 1.022, -0.14))
    under_start = len(verts)
    for x, y, _ in outer:
        verts.append((x * 1.008, y * 1.008, -0.23))

    faces = []
    for i in range(SEG):
        faces.append((0, 1 + i, 1 + (i + 1) % SEG))
    for i in range(SEG):
        j = (i + 1) % SEG
        faces.append((1 + i, lip_start + i, lip_start + j, 1 + j))
        faces.append((lip_start + i, under_start + i, under_start + j, lip_start + j))

    obj = make_object("grass-top", verts, faces)
    attr = kit.ensure_color_attr(obj)
    for v in obj.data.vertices:
        if v.index <= SEG:
            color = GRASS_MID
        elif v.index < under_start:
            color = GRASS_SHADE
        else:
            color = "#64713F"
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
        verts.append((x + math.cos(a) * 0.070, y + math.sin(a) * 0.070, 0.155))
    faces = [(0, 1 + i, 1 + (i + 1) % petals) for i in range(petals)]
    disk = make_object(f"{name}-disk", verts, faces)
    finish(disk, color)
    stem = build_slab(f"{name}-stem", (x, y, 0.07), (0.018, 0.018, 0.14), 0.0, GRASS_DEEP)
    return kit.join_objects([disk, stem], name)


def build_tuft(name: str, x: float, y: float, h: float, rot: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cone_add(vertices=3, radius1=0.040, radius2=0.0, depth=h,
                                    location=(x, y, 0.18 + h / 2))
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler[2] = rot
    return finish(obj, GRASS_DEEP)


def build_cliff() -> bpy.types.Object:
    """连续多面崖壁：大竖面 + 少量水平岩棚 + 半埋巨石。

    不做整圈退台，避免读成蛋糕；层高不等，侧面用大三角面，靠少量岩棚
    和凸岩提供参考图里的“砌块感”。
    """
    rnd = random.Random(303)
    count = 12
    phase = 0.08
    # (z, radius, palette)
    levels = [
        (-0.05, 3.16, ["#EBD6AE", "#E0C79C", "#D4B98C"]),
        (-1.05, 3.12, ["#DCC094", "#D0B284", "#C4A476"]),
        (-2.20, 3.02, ["#CCAA78", "#BE9C69", "#B18E5C"]),
        (-3.40, 2.82, ["#B48D58", "#A67F4C", "#987241"]),
        (-4.50, 2.35, ["#946C3C", "#865F34", "#79542C"]),
        (-5.40, 1.55, ["#74502A", "#674622", "#5A3C1D"]),
    ]

    # 层半径微调：一进一出形成岩阶/小悬挑，但幅度小于 4%，避免整圈退台读成蛋糕。
    ledge = [1.0, 1.035, 0.965, 1.015, 0.925, 0.84]
    rings = []
    for li, (_z, radius, _palette) in enumerate(levels):
        pts = []
        for i in range(count):
            a = phase + li * 0.035 + (i / count) * math.tau + (rnd.random() - 0.5) * 0.085
            # 同一角度跨层共用竖肋因子：形成从顶到底的岩柱/扶壁，而不是随机三角。
            if li == 0:
                # 顶环保持规整，交给草唇盖住；轮廓起伏只放在草线以下。
                rr = 3.10 * (1.0 + (rnd.random() - 0.5) * 0.008)
            else:
                rib = 1.0 + 0.11 * math.sin(i * 2.1 + 0.4) + 0.05 * math.cos(i * 1.7 - 0.8)
                rr = radius * ledge[li] * rib * (1.0 + (rnd.random() - 0.5) * 0.035)
                if i in (3, 7) and li <= 3:
                    rr -= 0.24
                elif i == 10 and li in (1, 2, 3):
                    rr -= 0.32
            zz = levels[li][0] + (rnd.random() - 0.5) * 0.10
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
            p1, p2, p3, p4 = top[i], bot[i], bot[j], top[j]
            col = palette[(i // 2) % len(palette)]
            add_tri(p1, p2, p3, col)
            add_tri(p1, p3, p4, col)

    apex = (0.18, -0.12, -6.20)
    last = rings[-1]
    for i in range(count):
        j = (i + 1) % count
        add_tri(last[i], last[j], apex, ["#5A3C1D", "#4C3218"][i % 2])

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


def build_rope(name: str, angle: float, radius: float, z0: float, length: float, phase: float) -> bpy.types.Object:
    """从岛底垂下的弯曲青绳：六段短圆柱，避免读成直水管。"""
    pts = []
    for k in range(7):
        t = k / 6
        a = angle + math.sin(t * math.pi * 2 + phase) * 0.10
        rr = radius + math.sin(t * math.pi) * 0.12
        pts.append(Vector((math.cos(a) * rr, math.sin(a) * rr, z0 - t * length + math.sin(t * math.pi * 2 + phase) * 0.07)))
    parts = []
    for k in range(6):
        p1, p2 = pts[k], pts[k + 1]
        mid = (p1 + p2) * 0.5
        direction = p2 - p1
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.028, depth=direction.length, location=mid)
        obj = bpy.context.object
        obj.name = f"{name}-{k}"
        obj.rotation_euler = direction.to_track_quat('Z', 'Y').to_euler()
        kit.assign_color(obj, "#2F8F89")
        parts.append(obj)
    return kit.join_objects(parts, name)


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
        (0.55, 0.9, 1.18, GRASS_LIT),
        (-1.15, -0.35, 0.95, GRASS_SHADE),
        (1.35, -1.05, 0.80, "#7E9546"),
        (-0.55, 1.55, 0.68, GRASS_LIT),
        (1.75, 1.35, 0.62, GRASS_SHADE),
        (0.15, -1.85, 0.55, "#D7E37A"),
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
    for ti in range(12):
        a = (ti / 14) * math.tau + tuft_rnd.random() * 0.12
        rad = 2.55 + tuft_rnd.random() * 0.25
        h = 0.10 + tuft_rnd.random() * 0.06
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
