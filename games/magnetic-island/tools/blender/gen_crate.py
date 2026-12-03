"""生成三色低模木箱：倒角箱体 + 黄铜包角/箍 + 盖板。

导出 heroes/crate-cream|teal|coral/crate-*.glb；颜色只写顶点色 COLOR_0，AO 写 alpha。
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy

import style_kit as kit

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
PREVIEW_DIR = os.path.join(REPO_ROOT, "docs", "superpowers", "specs", "assets", "magnetic-island", "asset-previews")

VARIANTS = {
    "cream": kit.PALETTE["creamGold"],
    "teal": kit.PALETTE["tealLit"],
    "coral": kit.PALETTE["coral"],
}
P = kit.PALETTE
W, H, L = 0.52, 0.42, 0.52


def add_box(name, size, loc, color, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    kit.assign_color(obj, color)
    if bevel > 0.0:
        kit.apply_bevel(obj, width=bevel, segments=1)
    return obj


def build_box(body_color: str, name: str):
    parts = []
    parts.append(add_box(f"{name}-body", (W, L, H), (0.0, 0.0, H / 2), body_color, bevel=0.030))
    parts.append(add_box(f"{name}-lid", (W + 0.045, L + 0.045, 0.055), (0.0, 0.0, H + 0.022), P["brassGold"], bevel=0.012))
    # 四条竖包角。
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(add_box(
                f"{name}-corner-{sx}-{sy}",
                (0.055, 0.055, H * 0.94),
                (sx * (W / 2 - 0.012), sy * (L / 2 - 0.012), H / 2),
                P["woodBrown"],
            ))
    # 上下两道横箍。
    for z in (0.075, H - 0.075):
        for sy in (-1, 1):
            parts.append(add_box(f"{name}-band-y-{sy}-{z}", (W + 0.01, 0.040, 0.050), (0.0, sy * (L / 2 + 0.005), z), P["woodBrown"]))
        for sx in (-1, 1):
            parts.append(add_box(f"{name}-band-x-{sx}-{z}", (0.040, L + 0.01, 0.050), (sx * (W / 2 + 0.005), 0.0, z), P["woodBrown"]))
    # 正面小铭牌，读成“可吸件”而不是纯色方块。
    parts.append(add_box(f"{name}-plate", (0.18, 0.018, 0.10), (0.0, -L / 2 - 0.014, H * 0.52), P["creamGold"]))
    obj = kit.join_objects(parts, name)
    kit.shade_flat(obj)
    kit.bake_ao(obj, samples=32, distance=0.25)
    return obj


def main() -> None:
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    previews = []
    for variant, color in VARIANTS.items():
        kit.reset_scene()
        obj = build_box(color, f"crate-{variant}")
        tris = kit.tri_count(obj)
        print(f"[gen_crate] {variant} TRIS={tris} verts={len(obj.data.vertices)}")
        glb = os.path.join(ROOT, "assets", "magnetic", "art", "heroes", f"crate-{variant}.glb")
        kit.export_glb(obj, glb)
        print(f"[gen_crate] wrote {glb}")
        kit.setup_preview_material(obj)
        preview = os.path.join(PREVIEW_DIR, f"crate-{variant}-3q.png")
        kit.render_view(obj, preview, (1.35, -1.55, 1.15), ortho_scale=1.25, target_z=0.25)
        previews.append(preview)
    combined = os.path.join(PREVIEW_DIR, "crate.png")
    python = shutil.which("python3") or "/usr/bin/python3"
    try:
        subprocess.run([python, os.path.join(HERE, "combine_views.py"), *previews, combined], check=True)
        print(f"[gen_crate] wrote {combined}")
    except Exception as exc:
        print(f"[gen_crate] combine failed ({exc})")


if __name__ == "__main__":
    main()
