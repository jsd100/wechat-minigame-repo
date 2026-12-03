"""生成低模云：三到五个二十面体球拼成团，平面着色，顶点色白/浅蓝。

导出 heroes/cloud-a/cloud-a.glb 与 heroes/cloud-b/cloud-b.glb。
"""
from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy

import style_kit as kit

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ART = os.path.join(ROOT, "assets", "magnetic", "art", "heroes")


def ico(name: str, loc, scale, color: str):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.0, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kit.assign_color(obj, color)
    return obj


def build(name: str, spheres, filename: str) -> None:
    kit.reset_scene()
    parts = []
    for i, (loc, scale, color) in enumerate(spheres):
        parts.append(ico(f"{name}-{i}", loc, scale, color))
    cloud = kit.join_objects(parts, name)
    kit.shade_flat(cloud)
    tris = kit.tri_count(cloud)
    path = os.path.join(ART, filename, filename.replace(".glb", ".glb"))
    # ART/<name>/<name>.glb
    path = os.path.join(ART, filename.replace(".glb", ""), filename)
    kit.export_glb(cloud, path)
    print(f"[gen_cloud] {name} TRIS={tris} -> {path}")


def main() -> None:
    # 大云：中心厚团 + 顶部团 + 左右肩 + 浅蓝底，20 面一球，切面明显。
    build("cloud-a", [
        ((0.0, 0.0, 0.0), (1.45, 0.72, 1.00), "#FFFDF2"),
        ((0.0, 0.42, 0.10), (0.92, 0.58, 0.78), "#FFFDF2"),
        ((-1.08, -0.08, 0.02), (0.78, 0.52, 0.70), "#E8F1F2"),
        ((1.06, -0.05, 0.00), (0.86, 0.55, 0.74), "#E8F1F2"),
        ((0.02, -0.52, 0.00), (1.16, 0.42, 0.86), "#D5E4E6"),
    ], "cloud-a.glb")

    # 小云：更扁，三团，用作远处点缀。
    build("cloud-b", [
        ((0.0, 0.0, 0.0), (1.15, 0.56, 0.82), "#FFFDF2"),
        ((-0.78, -0.04, 0.05), (0.65, 0.44, 0.58), "#E8F1F2"),
        ((0.78, -0.02, 0.00), (0.72, 0.46, 0.62), "#E8F1F2"),
        ((0.0, -0.38, 0.0), (0.90, 0.34, 0.68), "#D5E4E6"),
    ], "cloud-b.glb")


if __name__ == "__main__":
    main()
