"""生成远景浮岛：六棱锥岩体 + 草帽 + 小塔，实体封口，避免远看像带洞木桶。"""
from __future__ import annotations

import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy

import style_kit as kit

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ART = os.path.join(ROOT, "assets", "magnetic", "art", "heroes")


def main() -> None:
    kit.reset_scene()
    parts = []

    bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.52, radius2=1.02, depth=2.6, location=(0, 0, 0), rotation=(0, 0, math.pi / 6))
    body = bpy.context.object
    body.name = "far-rock"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    kit.assign_color(body, "#C9A96E")
    parts.append(body)

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1.08, depth=0.24, location=(0, 0, 1.28))
    rim = bpy.context.object
    rim.name = "far-rim"
    kit.assign_color(rim, "#D8BE91")
    parts.append(rim)

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1.12, depth=0.14, location=(0, 0, 1.44))
    grass = bpy.context.object
    grass.name = "far-grass"
    kit.assign_color(grass, "#AFC24F")
    parts.append(grass)

    # 小塔：只给远岛一个竖向剪影，不追求细节。
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.34, 0.05, 1.74))
    tower = bpy.context.object
    tower.name = "far-tower"
    tower.scale = (0.18, 0.18, 0.46)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kit.assign_color(tower, "#F5EAD2")
    parts.append(tower)

    bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.30, radius2=0.0, depth=0.26, location=(0.34, 0.05, 2.10), rotation=(0, 0, math.pi / 4))
    roof = bpy.context.object
    roof.name = "far-roof"
    kit.assign_color(roof, "#EFC56E")
    parts.append(roof)

    island = kit.join_objects(parts, "far-island")
    kit.shade_flat(island)
    tris = kit.tri_count(island)
    path = os.path.join(ART, "far-island.glb")
    kit.export_glb(island, path)
    print(f"[gen_far_island] TRIS={tris} -> {path}")


if __name__ == "__main__":
    main()
