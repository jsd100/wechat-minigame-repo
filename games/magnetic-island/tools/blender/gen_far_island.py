"""生成远景浮岛：宽矮台地 + 草帽，不做高塔，避免远看像烟囱。"""
from __future__ import annotations
import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import style_kit as kit
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
ART = os.path.join(ROOT, "assets", "magnetic", "art", "heroes")

def main() -> None:
    kit.reset_scene()
    parts = []
    # 宽矮的七棱台：底窄顶宽，高度只有宽度的一半，读成“台地”而不是柱子。
    bpy.ops.mesh.primitive_cone_add(vertices=7, radius1=0.52, radius2=1.05, depth=1.45, location=(0, 0, 0.72), rotation=(0, 0, math.pi / 7))
    body = bpy.context.object
    body.name = "far-mesa"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    kit.assign_color(body, "#C9A96E")
    parts.append(body)
    # 草帽下的岩檐
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=1.16, depth=0.20, location=(0, 0, 1.52))
    rim = bpy.context.object
    rim.name = "far-rim"
    kit.assign_color(rim, "#D8BE91")
    parts.append(rim)
    # 草顶
    bpy.ops.mesh.primitive_cylinder_add(vertices=7, radius=1.20, depth=0.16, location=(0, 0, 1.69))
    grass = bpy.context.object
    grass.name = "far-grass"
    kit.assign_color(grass, "#AFC24F")
    parts.append(grass)
    # 一块断掉的矮石柱，给远景一点建筑线索，但不做高塔
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.38, 0.05, 1.96))
    ruin = bpy.context.object
    ruin.name = "far-ruin"
    ruin.scale = (0.20, 0.16, 0.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kit.assign_color(ruin, "#E8D6B6")
    parts.append(ruin)
    island = kit.join_objects(parts, "far-island")
    kit.shade_flat(island)
    tris = kit.tri_count(island)
    path = os.path.join(ART, "far-island.glb")
    kit.export_glb(island, path)
    print(f"[gen_far_island] TRIS={tris} -> {path}")

if __name__ == "__main__":
    main()
