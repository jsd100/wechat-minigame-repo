from PIL import Image, ImageDraw, ImageFilter
import os
SRC = '../../docs/superpowers/specs/assets/one-cut/spike-src/rig/hero_parts_src.png'
OUT = 'assets/resources/spike/hero/rig'
os.makedirs(OUT, exist_ok=True)
im = Image.open(SRC).convert('RGB')
W, H = im.size
# Flood the outside paper sheet; enclosed white robe panels stay unmarked.
bg = im.copy()
marker = (255, 0, 255)
for xy in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
    ImageDraw.floodfill(bg, xy, marker, thresh=18)
p = bg.load()
fg = [[p[x, y] != marker for x in range(W)] for y in range(H)]
seen = [[False] * W for _ in range(H)]
comps = []
for y in range(H):
    for x in range(W):
        if fg[y][x] and not seen[y][x]:
            q = [(x, y)]; seen[y][x] = True; pts = []
            while q:
                cx, cy = q.pop(); pts.append((cx, cy))
                for nx, ny in ((cx-1, cy), (cx+1, cy), (cx, cy-1), (cx, cy+1)):
                    if 0 <= nx < W and 0 <= ny < H and fg[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True; q.append((nx, ny))
            if len(pts) > 5000:
                xs = [a for a, b in pts]; ys = [b for a, b in pts]
                comps.append((len(pts), min(xs), min(ys), max(xs)+1, max(ys)+1, pts))
comps.sort(reverse=True)
assert len(comps) == 8, f'expected 8 parts, got {len(comps)}'
names = ['torso', 'leg_r', 'leg_l', 'arm_l', 'hat', 'arm_r', 'head', 'sword']
for name, (_, x0, y0, x1, y1, pts) in zip(names, comps):
    part = im.crop((x0, y0, x1, y1)).convert('RGBA')
    local = set((x - x0, y - y0) for x, y in pts)
    mask = Image.new('L', part.size, 0); mp = mask.load()
    for x, y in local: mp[x, y] = 255
    # keep enclosed paper-coloured panels (the torso's white inner robe)
    # fill holes by flood-filling the inverse from the border
    inv = Image.new('L', part.size, 255)
    ip = inv.load()
    for x, y in local: ip[x, y] = 0
    for xy in [(0, 0), (part.width-1, 0), (0, part.height-1), (part.width-1, part.height-1)]:
        if ip[xy[0], xy[1]] == 255:
            ImageDraw.floodfill(inv, xy, 0, thresh=0)
    ip = inv.load(); src = part.load()
    for y in range(part.height):
        for x in range(part.width):
            if ip[x, y] == 255:  # enclosed hole
                r, g, b, a = src[x, y]
                if r > 170 and g > 160 and b > 145:
                    mp[x, y] = 255
    mask = mask.filter(ImageFilter.GaussianBlur(0.5))
    part.putalpha(mask)
    bbox = mask.getbbox()
    if bbox: part = part.crop(bbox)
    part.save(os.path.join(OUT, name + '.png'), optimize=True)
    print(name, part.size)
