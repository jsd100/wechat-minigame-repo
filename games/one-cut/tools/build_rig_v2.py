#!/usr/bin/env python3
"""Re-cut the Task 0R-B 8-node paper puppet from the original parts sheet.

The old rig reused semantically wrong components:
  arm_l.png  = back cape + boot
  arm_r.png  = one sleeve with two hands
  leg_*_half = two complete trouser legs
This script builds clean, isolated parts with the exact node semantics from
spec 6.15.2. It does not upscale AI renders; every part is cropped from the
original 1881x1254 sheet and resized with LANCZOS.

Run from repository root:
  python3 games/one-cut/tools/build_rig_v2.py
"""
from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "docs/superpowers/specs/assets/one-cut/spike-src/rig/hero_parts_src.png"
OUT = ROOT / "games/one-cut/assets/resources/spike/hero/rig_v2"
PREVIEW = ROOT / "docs/superpowers/verification/2026-12-04-one-cut-visual/0R/rig-v2-parts-preview.png"
PAPER = (243, 235, 221)

def foreground_mask(src: Image.Image) -> Image.Image:
    """Flood the outside white sheet only; preserve enclosed paper-white panels."""
    rgb = src.convert("RGB").copy()
    marker = (255, 0, 255)
    w, h = rgb.size
    for xy in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        ImageDraw.floodfill(rgb, xy, marker, thresh=18)
    px = rgb.load()
    mask = Image.new("L", (w, h), 0)
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            if px[x, y] != marker:
                mp[x, y] = 255
    # close 1-2px anti-aliased matte holes, then soften
    mask = mask.filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(0.4))
    return mask

def fit_part(rgb: Image.Image, mask: Image.Image, box, target, polygon=None, darken=0.0, flip=False):
    l, t, r, b = box
    part = rgb.crop((l, t, r, b)).convert("RGBA")
    pm = mask.crop((l, t, r, b))
    if polygon is not None:
        pmask = Image.new("L", part.size, 0)
        ImageDraw.Draw(pmask).polygon(polygon, fill=255)
        pm = Image.composite(pm, Image.new("L", part.size, 0), pmask)
    part.putalpha(pm)
    if darken:
        px = part.load()
        for y in range(part.height):
            for x in range(part.width):
                rr, gg, bb, aa = px[x, y]
                if aa:
                    px[x, y] = (int(rr * (1 - darken)), int(gg * (1 - darken)), int(bb * (1 - darken)), aa)
    if flip:
        part = ImageOps.mirror(part)
    bbox = part.getchannel("A").getbbox()
    if bbox:
        part = part.crop(bbox)
    tw, th = target
    part.thumbnail((tw, th), Image.LANCZOS)
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    out.alpha_composite(part, ((tw - part.width) // 2, (th - part.height) // 2))
    return out

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB")
    mask = foreground_mask(src)
    parts = {}

    # Head includes the hat; the old Hat node is no longer allowed.
    hat = fit_part(src, mask, (284, 142, 732, 289), (460, 158))
    head = fit_part(src, mask, (849, 120, 1010, 325), (160, 204))
    head_hat = Image.new("RGBA", (480, 360), (0, 0, 0, 0))
    # Hat brim sits just above the eyes; head chin points at the neck pivot.
    head_hat.alpha_composite(head, (160, 128))
    head_hat.alpha_composite(hat, (10, 30))
    parts["head_hat"] = head_hat

    # Torso: central robe only. The big sleeves are deliberately masked away;
    # ArmFront/ArmBack are separate nodes and must carry the sleeves.
    torso_poly = [
        (80, 0), (160, 0), (172, 60), (172, 210),
        (200, 250), (234, 260), (234, 409), (0, 409),
        (0, 260), (34, 250), (62, 210), (62, 60),
    ]
    parts["torso"] = fit_part(src, mask, (1258, 113, 1492, 522), (300, 560), torso_poly)

    # Arm: one sleeve + exactly one hand. The source part contains a second
    # floating hand at lower-right; mask it out, keep the cuff hand.
    arm_poly = [(0, 0), (159, 0), (159, 205), (135, 225), (100, 240), (80, 250), (80, 290), (0, 290)]
    arm_front = fit_part(src, mask, (741, 378, 900, 668), (220, 360), polygon=arm_poly)
    parts["arm_front"] = arm_front
    parts["arm_back"] = ImageOps.mirror(arm_front)

    # Skirts: long single panel, no boots, no trousers. Front is brighter and
    # keeps the gold edge; back is 10% darker per the spec.
    cape = fit_part(src, mask, (360, 378, 573, 575), (240, 320))
    parts["skirt_front"] = cape
    parts["skirt_back"] = fit_part(src, mask, (360, 378, 573, 575), (240, 320), darken=0.10)

    parts["blade"] = fit_part(src, mask, (986, 399, 1059, 1097), (64, 680))

    # Static feet: two small patches cut from the front pair of boots.
    parts["foot_l"] = fit_part(src, mask, (438, 1080, 570, 1185), (80, 60))
    parts["foot_r"] = fit_part(src, mask, (680, 1080, 812, 1185), (80, 60))

    order = ["head_hat", "torso", "arm_front", "arm_back", "skirt_front", "skirt_back", "blade", "foot_l", "foot_r"]
    for name in order:
        parts[name].save(OUT / f"{name}.png", optimize=True)
        print(name, parts[name].size, "alpha bbox", parts[name].getchannel("A").getbbox())

    # Contact sheet on paper, with labels. This is review evidence, not game art.
    cell_w, cell_h = 520, 760
    sheet = Image.new("RGBA", (cell_w * 3, cell_h * 3), PAPER + (255,))
    d = ImageDraw.Draw(sheet)
    for i, name in enumerate(order):
        x = (i % 3) * cell_w
        y = (i // 3) * cell_h
        im = parts[name]
        im.thumbnail((cell_w - 40, cell_h - 80), Image.LANCZOS)
        sheet.alpha_composite(im, (x + (cell_w - im.width) // 2, y + 48 + (cell_h - 80 - im.height) // 2))
        d.text((x + 16, y + 14), name, fill=(20, 18, 16, 255))
        d.rectangle((x, y, x + cell_w - 1, y + cell_h - 1), outline=(120, 105, 85, 160), width=1)
    sheet.convert("RGB").save(PREVIEW, quality=90)
    print("preview", PREVIEW)

if __name__ == "__main__":
    main()
