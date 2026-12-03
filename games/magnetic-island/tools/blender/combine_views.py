"""把三张 Blender 预览拼成一张横向三视图。仅系统 Python + PIL 使用。"""
import sys
from PIL import Image

if len(sys.argv) != 5:
    raise SystemExit("usage: combine_views.py FRONT THREEQ TOP OUT")

paths = sys.argv[1:4]
out = sys.argv[4]
images = [Image.open(path).convert("RGB") for path in paths]
w, h = images[0].size
canvas = Image.new("RGB", (w * len(images), h), (245, 247, 235))
for index, image in enumerate(images):
    canvas.paste(image, (index * w, 0))
canvas.save(out)
print(f"[combine_views] wrote {out} {canvas.size}")
