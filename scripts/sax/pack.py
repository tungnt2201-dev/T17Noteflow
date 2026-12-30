#!/usr/bin/env python3
"""Shrinks the pictures of render.mjs, puts the pressed keys side by side in one file writes their places into fingering.js and measures how much of every key can be seen."""
import json, re, sys
from pathlib import Path
from PIL import Image, ImageChops
src, out = Path(sys.argv[1]), Path(sys.argv[2]); S, K = 8, 4  # rendered and delivered pixels per unit of the drawing
hands = json.loads((src / "hands.json").read_text()); pic = lambda n: Image.open(src / (n + ".png"))
small = lambda im: im.resize((im.width * K // S, im.height * K // S), Image.LANCZOS)
base = small(pic("base").convert("RGBA")); base.save(out / "sax.webp", quality=86, alpha_quality=90, method=6)
cells, table, x = [], {}, 0
for k, hand in hands.items():
    n = k.replace("#", "s"); a = pic("all-" + n).convert("L").point(lambda v: 255 if v > 127 else 0); s = pic("seen-" + n).convert("L").point(lambda v: 255 if v > 127 else 0)
    share = s.histogram()[255] / a.histogram()[255]; box = [v // S for v in s.getbbox()[:2]] + [-(-v // S) for v in s.getbbox()[2:]]
    m = small(s); im = small(pic("on-" + n).convert("RGBA")); im.putalpha(ImageChops.multiply(im.getchannel("A"), m))
    cut = im.crop([v * K for v in box]); w, h = box[2] - box[0], box[3] - box[1]; cells.append((cut, x)); table[k] = [box[0], box[1], w, h, x, round((s.getbbox()[0] + s.getbbox()[2]) / 2 / S, 1), round((s.getbbox()[1] + s.getbbox()[3]) / 2 / S, 1)]; x += w + 1
    print(f"{k:4} {hand} seen {share:6.1%}  {w} x {h}")
hgt = max(c.height for c, _ in cells); atlas = Image.new("RGBA", (x * K, hgt))
for c, at in cells: atlas.paste(c, (at * K, 0))
atlas.save(out / "sax-keys.webp", quality=88, alpha_quality=95, method=6)
print("atlas", x, hgt // K)
js = out / "fingering.js"; text = js.read_text(); js.write_text(re.sub(r"/\*AT\*/.*?/\*AT\*/", lambda _: "/*AT*/" + json.dumps(table) + "/*AT*/", re.sub(r"WIDE = \d+, HIGH_ROW = \d+", f"WIDE = {x}, HIGH_ROW = {hgt // K}", text), flags=re.S))
