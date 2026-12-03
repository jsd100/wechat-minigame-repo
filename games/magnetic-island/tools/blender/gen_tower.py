"""生成《磁力浮岛》低模粉彩灯塔塔：宽墩身、青/奶油横带、金四坡顶。

参考图里塔是“矮胖机器塔”，不是细高格构塔：
- 基座 1.5×1.5，塔身约 1.15×1.15×2.3，总高约 3.0；
- 下段青、中段奶油、上段青，奶油转角柱；
- 金四坡顶带出檐，正面拱门、上段拱窗。
坐标 z=0 为草地；导出 heroes/tower/tower；颜色只写 COLOR_0，AO 写 alpha。
"""
from __future__ import annotations

import math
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
GLB_PATH = os.path.join(ROOT, "assets", "magnetic", "art", "heroes", "tower.glb")
PREVIEW_DIR = os.path.join(REPO_ROOT, "docs", "superpowers", "specs", "assets", "magnetic-island", "asset-previews")
PREVIEW_PATH = os.path.join(PREVIEW_DIR, "tower.png")

P = kit.PALETTE
BODY = 0.74
BODY_H = 3.15
PLINTH_H = 0.18
TOP_Z = PLINTH_H + BODY_H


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


def add_arch(name, width, height, depth, loc, color):
    """矩形门洞 + 半圆顶；只在 -Y 正面用。"""
    x, y, z = loc
    parts = [add_box(f"{name}-rect", (width, depth, height), (x, y, z + height / 2), color)]
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=10, radius=width / 2, depth=depth,
        location=(x, y, z + height), rotation=(math.pi / 2, 0.0, 0.0),
    )
    cap = bpy.context.active_object
    cap.name = f"{name}-cap"
    kit.assign_color(cap, color)
    parts.append(cap)
    return parts


def main() -> None:
    kit.reset_scene()
    parts = []

    # 石基与一级台阶。
    parts.append(add_box("石基", (0.98, 0.98, PLINTH_H), (0.0, 0.0, PLINTH_H / 2), "#C7A46D", bevel=0.018))
    parts.append(add_box("台阶", (1.12, 0.30, 0.08), (0.0, -0.84, 0.04), "#A98655", bevel=0.012))

    # 奶油主体。
    parts.append(add_box("塔身", (BODY, BODY, BODY_H), (0.0, 0.0, PLINTH_H + BODY_H / 2), "#FFFDF2"))

    # 下段/上段青色搪瓷带，留出中段奶油。
    parts.append(add_box("下青带", (BODY + 0.06, BODY + 0.06, 0.70), (0.0, 0.0, PLINTH_H + 0.35), "#63C0CE"))
    parts.append(add_box("上青带", (BODY + 0.06, BODY + 0.06, 0.64), (0.0, 0.0, PLINTH_H + BODY_H - 0.32), "#63C0CE"))
    # 腰线与檐口。
    for z in (PLINTH_H + 0.03, PLINTH_H + 0.72, PLINTH_H + BODY_H - 0.64, PLINTH_H + BODY_H - 0.03):
        parts.append(add_box("腰线", (BODY + 0.10, BODY + 0.10, 0.055), (0.0, 0.0, z), "#EFC56E"))

    # 四角奶油转角柱，稍微出挑。
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(add_box(
                f"转角柱-{sx}-{sy}",
                (0.115, 0.115, BODY_H + 0.02),
                (sx * (BODY / 2 - 0.020), sy * (BODY / 2 - 0.020), PLINTH_H + BODY_H / 2),
                "#FFFDF2",
                bevel=0.010,
            ))

    # 正面拱门（墨绿），门套 + 门洞。
    parts.append(add_box("门套", (0.50, 0.020, 0.60), (0.0, -BODY / 2 - 0.008, PLINTH_H + 0.34), "#EFC56E"))
    parts.extend(add_arch("门洞", 0.34, 0.48, 0.040, (0.0, -BODY / 2 - 0.026, PLINTH_H + 0.08), "#2E6F72"))

    # 中段一扇高拱窗：参考图正面最显眼的蓝色长窗。
    for sy in (-1, 1):
        y = sy * (BODY / 2 + 0.020)
        parts.append(add_box("中窗套", (0.280, 0.018, 0.58),
                             (0.0, sy * (BODY / 2 + 0.008), PLINTH_H + 1.34), "#FFFDF2"))
        parts.extend(add_arch("中拱窗", 0.210, 0.46, 0.030,
                              (0.0, y, PLINTH_H + 1.12), "#2E6F72"))

    # 上段两扇拱窗：正面与背面。
    for sy in (-1, 1):
        y = sy * (BODY / 2 + 0.020)
        parts.append(add_box("窗套", (0.30, 0.018, 0.36),
                             (0.0, sy * (BODY / 2 + 0.008), PLINTH_H + BODY_H - 0.38), "#FFFDF2"))
        parts.extend(add_arch("拱窗", 0.22, 0.30, 0.035,
                              (0.0, y, PLINTH_H + BODY_H - 0.56), "#2E6F72"))
    # 侧面窄窗：上段一扇小窗 + 中段一扇高窗，保证 90/270 视角塔身不空。
    for sx in (-1, 1):
        x = sx * (BODY / 2 + 0.012)
        parts.append(add_box("侧窗", (0.020, 0.20, 0.28),
                             (x, 0.0, PLINTH_H + BODY_H - 0.48), "#2E6F72"))
        parts.append(add_box("侧中窗套", (0.018, 0.26, 0.66),
                             (sx * (BODY / 2 + 0.006), 0.0, PLINTH_H + 1.28), "#FFFDF2"))
        parts.append(add_box("侧中窗", (0.022, 0.17, 0.52),
                             (sx * (BODY / 2 + 0.018), 0.0, PLINTH_H + 1.22), "#2E6F72"))

    # 出檐 + 金四坡顶 + 尖饰。
    parts.append(add_box("出檐", (1.18, 1.18, 0.07), (0.0, 0.0, TOP_Z + 0.035), "#EFC56E", bevel=0.015))
    bpy.ops.mesh.primitive_cone_add(
        vertices=4, radius1=0.86, radius2=0.0, depth=0.50,
        location=(0.0, 0.0, TOP_Z + 0.33), rotation=(0.0, 0.0, math.pi / 4),
    )
    roof = bpy.context.active_object
    roof.name = "四坡顶"
    kit.assign_color(roof, "#EFC56E")
    parts.append(roof)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.065,
                                        location=(0.0, 0.0, TOP_Z + 0.62))
    finial = bpy.context.active_object
    finial.name = "尖饰"
    kit.assign_color(finial, "#FFFDF2")
    parts.append(finial)

    tower = kit.join_objects(parts, "tower")
    kit.shade_flat(tower)
    kit.bake_ao(tower, samples=32, distance=0.30)

    tris = kit.tri_count(tower)
    print(f"[gen_tower] TOWER_TRIS={tris} verts={len(tower.data.vertices)}")
    kit.export_glb(tower, GLB_PATH)
    print(f"[gen_tower] wrote {GLB_PATH}")

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    kit.setup_preview_material(tower)
    front = os.path.join(PREVIEW_DIR, "tower-front.png")
    threeq = os.path.join(PREVIEW_DIR, "tower-3q.png")
    side = os.path.join(PREVIEW_DIR, "tower-side.png")
    kit.render_view(tower, front, (0.0, -5.6, 1.9), ortho_scale=3.9, target_z=1.5)
    kit.render_view(tower, threeq, (3.9, -3.9, 2.5), ortho_scale=3.9, target_z=1.5)
    kit.render_view(tower, side, (5.4, 0.0, 1.9), ortho_scale=3.9, target_z=1.5)

    combine = os.path.join(HERE, "combine_views.py")
    python = shutil.which("python3") or "/usr/bin/python3"
    try:
        subprocess.run([python, combine, front, threeq, side, PREVIEW_PATH], check=True)
    except Exception as exc:
        print(f"[gen_tower] combine failed ({exc}); fallback to 3/4 view")
        shutil.copyfile(threeq, PREVIEW_PATH)
    print(f"[gen_tower] wrote {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
