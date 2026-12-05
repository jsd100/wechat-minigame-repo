#!/usr/bin/env python3
"""Prepare the Task 0 visual-spike art.

Raw AI sources live in docs/superpowers/specs/assets/one-cut/spike-src/ and are
never shipped. This script only writes cleaned, named assets under
games/one-cut/assets/resources/spike/ (spike-only; excluded from the product build).

Run from the repository root:
  python3 games/one-cut/tools/prepare_spike_art.py
"""
from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[3]
SRC = ROOT / "docs/superpowers/specs/assets/one-cut/spike-src"
CONCEPT = ROOT / "docs/superpowers/specs/assets/one-cut/concepts"
OUT = ROOT / "games/one-cut/assets/resources/spike"
PAPER = (243, 235, 221)
INK = (16, 16, 16)
GOLD = (216, 162, 74)
CINNABAR = (184, 58, 42)
random.seed(20261204)


def ensure() -> None:
    for d in ["hero", "enemy", "background", "vfx", "ui"]:
        (OUT / d).mkdir(parents=True, exist_ok=True)


def remove_white(im: Image.Image, thresh: int = 28) -> Image.Image:
    """Cut a light studio background from an AI render, preserving interior whites."""
    im = im.convert("RGBA")
    a = im.getchannel("A")
    if a.getextrema() == (255, 255):
        sentinel = (255, 0, 255, 255)
        w, h = im.size
        for seed in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
            ImageDraw.floodfill(im, seed, sentinel, thresh=thresh)
        px = im.load()
        for y in range(h):
            for x in range(w):
                if px[x, y] == sentinel:
                    px[x, y] = (0, 0, 0, 0)
    # one-pixel alpha erosion removes the light matte fringe; then soften by 0.5px
    alpha = im.getchannel("A").filter(ImageFilter.MinFilter(3))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.45))
    im.putalpha(alpha)
    # decontaminate remaining light fringe against white
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, aa = px[x, y]
            if 0 < aa < 255:
                k = aa / 255.0
                r = max(0, min(255, int((r - (1 - k) * 255) / max(k, 0.02))))
                g = max(0, min(255, int((g - (1 - k) * 255) / max(k, 0.02))))
                b = max(0, min(255, int((b - (1 - k) * 255) / max(k, 0.02))))
                px[x, y] = (r, g, b, aa)
    return clean_edge(im)


def clean_edge(im: Image.Image) -> Image.Image:
    """Kill the 1-2px light halo left by a white studio matte, but keep warm gold."""
    a = im.getchannel("A")
    inner = a.filter(ImageFilter.MinFilter(11))
    band = ImageChops.subtract(a, inner)
    px = im.load()
    bp = band.load()
    for y in range(im.height):
        for x in range(im.width):
            if bp[x, y] > 4:
                r, g, b, aa = px[x, y]
                lo, hi = min(r, g, b), max(r, g, b)
                if hi - lo < 40 and (r + g + b) / 3 > 58:
                    px[x, y] = (11, 10, 9, aa)
    return im


def crop_alpha(im: Image.Image, pad: int = 10) -> Image.Image:
    a = im.getchannel("A").point(lambda v: 255 if v > 8 else 0)
    box = a.getbbox()
    if not box:
        return im
    l, t, r, b = box
    l, t = max(0, l - pad), max(0, t - pad)
    r, b = min(im.width, r + pad), min(im.height, b + pad)
    return im.crop((l, t, r, b))


def kill_highlights(im: Image.Image) -> Image.Image:
    """Make the hero a true ink silhouette: remove white/grey rim-light and cloth highlights."""
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a > 0:
                lo, hi = min(r, g, b), max(r, g, b)
                if hi - lo < 42 and (r + g + b) / 3 > 96:
                    px[x, y] = (14, 13, 12, a)
    return im


def process_hero(name: str, out_name: str, scale: float = 0.34) -> None:
    im = remove_white(Image.open(SRC / f"{name}_src.png"))
    im = kill_highlights(im)
    im = crop_alpha(im, 12)
    w, h = max(1, int(im.width * scale)), max(1, int(im.height * scale))
    im.resize((w, h), Image.LANCZOS).save(OUT / "hero" / out_name, optimize=True)
    print("hero", out_name, (w, h))


def process_enemy() -> None:
    im = remove_white(Image.open(SRC / "enemy_src.png"))
    im = crop_alpha(im, 18)
    w, h = int(im.width * 0.34), int(im.height * 0.34)
    body = im.resize((w, h), Image.LANCZOS)
    body.save(OUT / "enemy" / "enemy_body.png", optimize=True)
    print("enemy body", (w, h))

    # cinnabar core: locate the red cluster of the baked core (the largest central cluster)
    src = im
    px = src.load()
    xs, ys = [], []
    for y in range(src.height):
        for x in range(src.width):
            r, g, b, a = px[x, y]
            if a > 120 and r > 80 and r > g * 1.4 and r > b * 1.4 and src.width * 0.30 < x < src.width * 0.70 and src.height * 0.35 < y < src.height * 0.75:
                xs.append(x); ys.append(y)
    if xs:
        cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
    else:
        cx, cy = src.width * 0.50, src.height * 0.53
    # clean red core sprite with rough ink edge
    core = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
    d = ImageDraw.Draw(core)
    for i in range(24):
        ang = i / 24 * math.tau
        rr = 57 + random.randint(-5, 5)
        x = 80 + math.cos(ang) * rr
        y = 80 + math.sin(ang) * rr
        r = random.randint(7, 12)
        d.ellipse((x - r, y - r, x + r, y + r), fill=CINNABAR + (235,))
    d.ellipse((16, 16, 144, 144), fill=(22, 19, 16, 245))
    d.ellipse((28, 28, 132, 132), fill=CINNABAR + (255,))
    d.ellipse((42, 36, 118, 112), fill=(206, 72, 48, 255))
    d.arc((29, 29, 131, 131), 210, 330, fill=(247, 197, 105, 210), width=2)
    core.save(OUT / "enemy" / "enemy_core.png", optimize=True)

    # Body copy without the baked-in core, used for the two kill halves. Otherwise the
    # red core survives on the left half after the core itself has already been cut.
    coreless = body.copy()
    bx, by = (cx / src.width) * body.width, (cy / src.height) * body.height
    blot = Image.new("RGBA", body.size, (0, 0, 0, 0))
    bd = ImageDraw.Draw(blot)
    for i in range(26):
        ang = i / 26 * math.tau
        rr = 34 + random.randint(-8, 8)
        x = bx + math.cos(ang) * rr
        y = by + math.sin(ang) * rr
        r = random.randint(10, 18)
        bd.ellipse((x - r, y - r, x + r, y + r), fill=(25, 21, 18, 255))
    bd.ellipse((bx - 36, by - 36, bx + 36, by + 36), fill=(25, 21, 18, 255))
    blot = blot.filter(ImageFilter.GaussianBlur(3))
    coreless.alpha_composite(blot)
    coreless.save(OUT / "enemy" / "enemy_body_coreless.png", optimize=True)

    # split halves: a rough diagonal tear through the body, transparent outside each half
    def half(left: bool) -> Image.Image:
        hw, hh = body.size
        mask = Image.new("L", (hw, hh), 0)
        md = ImageDraw.Draw(mask)
        pts_top = hw * 0.48 + random.randint(-12, 12)
        pts_bot = hw * 0.54 + random.randint(-12, 12)
        pts = [(0, 0), (pts_top, 0)]
        steps = 18
        for i in range(1, steps):
            k = i / steps
            pts.append((pts_top + (pts_bot - pts_top) * k + random.randint(-8, 8), hh * k))
        pts += [(pts_bot, hh), (0, hh)]
        if left:
            md.polygon(pts, fill=255)
        else:
            md.polygon(pts, fill=0)
            md.rectangle((0, 0, hw, hh), fill=255)
            md.polygon(pts, fill=0)
        out = coreless.copy()
        out.putalpha(Image.composite(coreless.getchannel("A"), Image.new("L", (hw, hh), 0), mask))
        return out
    half(True).save(OUT / "enemy" / "enemy_half_l.png", optimize=True)
    half(False).save(OUT / "enemy" / "enemy_half_r.png", optimize=True)
    coreless_path = OUT / "enemy" / "enemy_body_coreless.png"
    if coreless_path.exists():
        coreless_path.unlink()
    # metadata for the controller: core center in cropped-body coordinates
    (OUT / "enemy" / "enemy_core.json").write_text(
        '{"cx": %.4f, "cy": %.4f, "w": %d, "h": %d}\n' % (cx / src.width, cy / src.height, w, h),
        encoding="utf-8",
    )
    print("enemy core rel", round(cx / src.width, 3), round(cy / src.height, 3))


def colorize_bg(black, white, blur: float, contrast: float = 1.0) -> Image.Image:
    src = Image.open(CONCEPT / "ink-background.jpg").convert("RGB")
    src = ImageOps.fit(src, (750, 1334), method=Image.LANCZOS)
    g = ImageOps.grayscale(src)
    g = ImageEnhance.Contrast(g).enhance(contrast)
    if blur:
        g = g.filter(ImageFilter.GaussianBlur(blur))
    return ImageOps.colorize(g, black=black, white=white).convert("RGBA")


def ellipse_mask(size, center, radius, feather, max_alpha):
    w, h = size
    m = Image.new("L", size, 0)
    d = ImageDraw.Draw(m)
    cx, cy = center
    rx, ry = radius
    d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=max_alpha)
    return m.filter(ImageFilter.GaussianBlur(feather))


def save_bg(im: Image.Image, name: str) -> None:
    # 600x1067 is enough for the 750x1334 design canvas; 128-colour palette keeps
    # the three-layer watercolour under control in the mini-game package.
    q = im.resize((600, 1067), Image.LANCZOS).quantize(colors=128, method=Image.Quantize.FASTOCTREE)
    q.save(OUT / "background" / f"{name}.png", optimize=True)


def process_background() -> None:
    far = colorize_bg((104, 99, 90), (245, 239, 228), 1.0, 0.92)
    save_bg(far, "bg_far")

    mid = colorize_bg((40, 36, 31), (243, 235, 221), 0.55, 1.0)
    # central veil: adds gate contrast but fades to zero at all four edges
    w, h = mid.size
    m = ellipse_mask((w, h), (w * 0.54, h * 0.46), (w * 0.50, h * 0.44), 70, 210)
    edge = Image.new("L", (w, h), 0)
    ed = ImageDraw.Draw(edge)
    ed.rectangle((0, 0, w, h), fill=255)
    ed.rectangle((14, 14, w - 14, h - 14), fill=0)
    edge = edge.filter(ImageFilter.GaussianBlur(20))
    m = Image.composite(m, Image.new("L", (w, h), 0), ImageOps.invert(edge))
    mid.putalpha(m)
    save_bg(mid, "bg_mid")

    near = colorize_bg((18, 16, 14), (236, 229, 216), 0.0, 1.08)
    # edge vignette only; the center stays transparent so the gate remains readable
    m = Image.new("L", (w, h), 150)
    d = ImageDraw.Draw(m)
    d.ellipse((28, 58, w - 28, h - 86), fill=0)
    m = m.filter(ImageFilter.GaussianBlur(48))
    near.putalpha(m)

    save_bg(near, "bg_near")
    print("backgrounds ok")


def brush_line(draw, pts, color, width):
    for i in range(len(pts) - 1):
        x1, y1 = pts[i]; x2, y2 = pts[i + 1]
        for j in range(6):
            k = j / 5
            x = x1 + (x2 - x1) * k; y = y1 + (y2 - y1) * k
            r = width * (0.35 + 0.65 * math.sin(math.pi * (i + k) / max(1, len(pts) - 1)))
            r *= random.uniform(0.65, 1.15)
            draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def process_vfx() -> None:
    # gold draw stroke: a dry, tapered horizontal line
    im = Image.new("RGBA", (512, 72), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pts = [(14 + i * 12, 36 + random.randint(-2, 2)) for i in range(41)]
    brush_line(d, pts, GOLD + (255,), 8)
    d.line(pts, fill=(255, 220, 142, 255), width=4)
    im.save(OUT / "vfx" / "gold_stroke.png", optimize=True)

    # slash arc: 120-degree tapered gold stroke
    im = Image.new("RGBA", (512, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for layer, (rad, wid, alpha) in enumerate([(176, 14, 255), (176, 7, 255), (170, 3, 255)]):
        prev = None
        for i in range(61):
            a = math.radians(200 + 140 * i / 60)
            x = 256 + math.cos(a) * rad
            y = 300 + math.sin(a) * rad
            if prev:
                d.line((prev[0], prev[1], x, y), fill=GOLD + (alpha,), width=wid if 10 < i < 50 else max(2, wid // 2))
            prev = (x, y)
    for i in range(18):
        a = math.radians(200 + 140 * random.random())
        x = 256 + math.cos(a) * 176; y = 300 + math.sin(a) * 176
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(255, 224, 155, 210))
    im.save(OUT / "vfx" / "gold_arc.png", optimize=True)

    im = Image.new("RGBA", (48, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.polygon([(24, 2), (38, 24), (24, 46), (10, 24)], fill=GOLD + (255,))
    d.polygon([(24, 9), (32, 24), (24, 39), (16, 24)], fill=(255, 231, 165, 255))
    im.save(OUT / "vfx" / "gold_particle.png", optimize=True)

    # ink burst: irregular central blot + radial droplets
    im = Image.new("RGBA", (512, 512), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(30):
        a = i / 30 * math.tau
        rr = 95 + random.randint(-20, 22)
        x = 256 + math.cos(a) * rr; y = 256 + math.sin(a) * rr
        r = random.randint(22, 42)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(10, 10, 10, 240))
    d.ellipse((164, 164, 348, 348), fill=(8, 8, 8, 255))
    for i in range(38):
        a = random.random() * math.tau; dist = 150 + random.random() * 105
        x = 256 + math.cos(a) * dist; y = 256 + math.sin(a) * dist
        r = random.randint(2, 11)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(10, 10, 10, random.randint(150, 240)))
    im.save(OUT / "vfx" / "ink_splat.png", optimize=True)

    im = Image.new("RGBA", (80, 80), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.polygon([(10, 18), (58, 8), (72, 52), (24, 70)], fill=PAPER + (235,))
    d.line([(10, 18), (58, 8), (72, 52), (24, 70), (10, 18)], fill=(36, 32, 27, 230), width=3)
    im.save(OUT / "vfx" / "paper_shard.png", optimize=True)
    print("vfx ok")


def process_crack() -> None:
    """Paper tear for the perfect kill: a wide torn fibre band, not a wireframe."""
    w, h = 750, 1334
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ox, oy = 537, 1006
    random.seed(918)

    def jagged(a, b, step=34, jitter=13):
        pts = [a]
        ax, ay = a; bx, by = b
        dist = math.hypot(bx - ax, by - ay)
        n = max(1, int(dist / step))
        for i in range(1, n + 1):
            k = i / n
            x = ax + (bx - ax) * k + random.uniform(-jitter, jitter)
            y = ay + (by - ay) * k + random.uniform(-jitter, jitter)
            pts.append((x, y))
        return pts

    # Keep the tear on the impact side: it must never draw a white line across the hero.
    main = jagged((ox, oy), (786, 1076), 30, 11)
    branch_a = jagged((ox, oy), (596, 716), 26, 9)
    branch_b = jagged((ox, oy), (286, 1216), 26, 9)
    paths = [main, branch_a, branch_b]

    # soft ink shadow underneath the torn paper, deliberately offset so the tear
    # reads as a lifted paper edge rather than a black cable.
    shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    for pts in paths:
        off = [(x + 2, y + 7) for x, y in pts]
        sd.line(off, fill=(18, 15, 12, 90), width=30, joint="curve")
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    im.alpha_composite(shadow)

    def offset_path(pts, side, dist):
        out = []
        for i, (x, y) in enumerate(pts):
            p0 = pts[max(0, i - 1)]
            p1 = pts[min(len(pts) - 1, i + 1)]
            dx, dy = p1[0] - p0[0], p1[1] - p0[1]
            ln = math.hypot(dx, dy) or 1
            out.append((x - dy / ln * side * dist, y + dx / ln * side * dist))
        return out

    # exposed paper fibres along both sides of the tear
    for pts in paths:
        d = ImageDraw.Draw(im)
        # dark torn gap, with exposed paper fibres on both lips
        d.line(pts, fill=(38, 32, 26, 205), width=11, joint="curve")
        for side in (-1, 1):
            edge = offset_path(pts, side, 7)
            d.line(edge, fill=(250, 244, 232, 230), width=3, joint="curve")
            # irregular dry-brush bites on the paper edge
            for i in range(len(edge) - 1):
                if random.random() < 0.55:
                    x1, y1 = edge[i]
                    d.ellipse((x1 - random.uniform(1, 4), y1 - random.uniform(1, 4),
                               x1 + random.uniform(1, 4), y1 + random.uniform(1, 4)),
                              fill=(252, 247, 238, random.randint(160, 230)))
        # a few broken highlights inside the gap keep it from reading as a cable
        for i in range(len(pts) - 1):
            if random.random() < 0.45:
                t = random.random()
                x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t
                y = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t
                d.line((x - random.randint(1, 4), y - random.randint(1, 3), x + random.randint(1, 4), y + random.randint(1, 3)),
                       fill=(245, 237, 222, random.randint(90, 160)), width=1)

    # torn fibres sticking out of the gash
    for pts in paths:
        for i in range(2, len(pts) - 2):
            if random.random() > 0.55:
                continue
            x, y = pts[i]
            dx, dy = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
            ln = math.hypot(dx, dy) or 1
            nx, ny = -dy / ln, dx / ln
            for side in (-1, 1):
                r = random.randint(5, 16)
                ex, ey = x + nx * side * r, y + ny * side * r
                d.line((x, y, ex, ey), fill=(247, 239, 224, random.randint(130, 220)), width=random.choice([1, 1, 2]))

    # a few curled paper chips near the main impact
    for _ in range(14):
        ang = random.uniform(0, math.tau)
        rr = random.uniform(18, 92)
        cx = ox + math.cos(ang) * rr * 1.4
        cy = oy + math.sin(ang) * rr * 0.8
        s = random.uniform(4, 12)
        pts = [(cx + random.uniform(-s, s), cy + random.uniform(-s, s)) for _ in range(3)]
        d.polygon(pts, fill=(247, 239, 224, random.randint(170, 235)), outline=(38, 32, 26, 170))

    im.save(OUT / "vfx" / "paper_crack.png", optimize=True)
    print("crack ok")

def font(size: int, index: int = 0) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype("/System/Library/Fonts/Supplemental/Songti.ttc", size, index=index)


def process_ui() -> None:
    # vertical title, black ink with sparse gold flecks
    im = Image.new("RGBA", (260, 560), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font(82)
    chars = "一刀两断"
    for i, ch in enumerate(chars):
        bbox = d.textbbox((0, 0), ch, font=f)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        d.text(((260 - tw) / 2 - bbox[0], 12 + i * 102 - bbox[1]), ch, font=f, fill=(22, 19, 16, 255))
    # red seal under the title
    seal = Image.new("RGBA", (116, 116), (0, 0, 0, 0)); sd = ImageDraw.Draw(seal)
    sd.rounded_rectangle((5, 5, 111, 111), radius=5, fill=(164, 43, 33, 235))
    sd.rectangle((14, 14, 102, 102), outline=(224, 183, 121, 210), width=3)
    sf = font(64)
    b = sd.textbbox((0, 0), "斩", font=sf)
    sd.text(((116 - (b[2] - b[0])) / 2 - b[0], (116 - (b[3] - b[1])) / 2 - b[1]), "斩", font=sf, fill=(244, 233, 211, 255))
    im.alpha_composite(seal, (72, 438))
    im.save(OUT / "ui" / "title.png", optimize=True)

    # plain cinnabar seal used by the perfect-kill stamp; the title seal above already
    # has its own 斩 character baked in, so the two must never share one texture.
    seal = Image.new("RGBA", (128, 128), (0, 0, 0, 0)); sd = ImageDraw.Draw(seal)
    pts = []
    for i in range(28):
        ang = i / 28 * math.tau
        rr = 58 + random.randint(-5, 5)
        pts.append((64 + math.cos(ang) * rr, 64 + math.sin(ang) * rr))
    sd.polygon(pts, fill=(166, 43, 33, 240))
    sd.line(pts + [pts[0]], fill=(120, 28, 22, 220), width=2)
    sd.rectangle((17, 17, 111, 111), outline=(222, 180, 118, 205), width=3)
    for _ in range(40):
        x = random.randint(16, 112); y = random.randint(16, 112)
        sd.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(140, 33, 26, random.randint(20, 70)))
    seal.save(OUT / "ui" / "seal_plain.png", optimize=True)

    # ink bar: vertical dry-brush track, gold fill is a runtime scale of the inner sprite
    im = Image.new("RGBA", (72, 320), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((20, 8, 52, 312), radius=16, outline=(38, 32, 26, 210), width=4)
    for i in range(30):
        y = random.randint(20, 300); x = random.randint(26, 46)
        d.ellipse((x - 3, y - 5, x + 3, y + 5), fill=(216, 162, 74, random.randint(80, 170)))
    im.save(OUT / "ui" / "ink_bar.png", optimize=True)

    im = Image.new("RGBA", (180, 132), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    # rough paper card
    d.polygon([(10, 12), (166, 8), (172, 118), (16, 126)], fill=PAPER + (238,))
    d.line([(10, 12), (166, 8), (172, 118), (16, 126), (10, 12)], fill=(84, 74, 62, 150), width=3)
    d.line([(16, 24), (158, 20)], fill=(216, 162, 74, 150), width=2)
    im.save(OUT / "ui" / "paper_card.png", optimize=True)

    # hint: bitmap text (manual layout, not AI text)
    im = Image.new("RGBA", (560, 76), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    f = font(30)
    text = "画线 · 突进 · 斩"
    b = d.textbbox((0, 0), text, font=f)
    d.text(((560 - (b[2] - b[0])) / 2 - b[0], (76 - (b[3] - b[1])) / 2 - b[1]), text, font=f, fill=(56, 49, 41, 230))
    im.save(OUT / "ui" / "hint.png", optimize=True)
    print("ui ok")


def write_manifest() -> None:
    entries = []
    for p in sorted((OUT).rglob("*.png")):
        rel = p.relative_to(OUT).with_suffix("").as_posix()
        entries.append({
            "id": "spike-" + rel.replace("/", "-"),
            "path": rel,
            "type": "sprite",
            "source": "generated-clean" if rel.startswith(("hero/", "enemy/")) else "manual-clean",
            "tags": ["spike", "not-for-product"],
        })
    import json
    (OUT / "manifest.json").write_text(json.dumps({"assets": entries}, ensure_ascii=False, indent=2), encoding="utf-8")
    print("manifest", len(entries))


def main() -> None:
    ensure()
    process_hero("hero_idle", "hero_idle.png")
    process_hero("hero_dash", "hero_dash.png")
    process_hero("hero_slash", "hero_slash.png")
    process_enemy()
    process_background()
    process_vfx()
    process_crack()
    process_ui()
    write_manifest()


if __name__ == "__main__":
    main()
