"""The clean pages of engrave.cjs as they come from a phone or a bad scanner. Usage: python3 distort.py <dir>; writes <dir>/all.json for run.cjs"""
import sys, json, os, random
import numpy as np
from PIL import Image, ImageFilter
d = sys.argv[1]; pages = json.load(open(d + "/clean.json")); out = []
def coeffs(dst, src): # perspective: where each corner of the result comes from
    A = []; [A.extend([[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]) for (x, y), (u, v) in zip(dst, src)]; return np.linalg.solve(np.array(A, float), np.array(src, float).ravel())
def save(im, p, kind, photo, q=88): f = f"{d}/{p['name']}-{kind}.jpg"; im.convert("RGB").save(f, quality=q); out.append(dict(p, name=f"{p['name']}-{kind}", image=f, group=kind, photo=photo))
def on_desk(im, r, quad=None, desk=None):
    w, h = im.size; W, H = int(w * 1.3), int(h * 1.24); n = r.integers(60, 150, (H // 40 + 1, W // 8 + 1, 3)).astype(np.uint8); desk = desk or Image.fromarray(n).resize((W, H), Image.BICUBIC)
    q = quad or [(W * .1, H * .08), (W * .89, H * .1), (W * .92, H * .93), (W * .07, H * .91)]; c = coeffs(q, [(0, 0), (w, 0), (w, h), (0, h)]); m = Image.new("L", im.size, 255).transform((W, H), Image.PERSPECTIVE, c, Image.BICUBIC); desk = desk.copy(); desk.paste(im.transform((W, H), Image.PERSPECTIVE, c, Image.BICUBIC), (0, 0), m); return desk
for i, p in enumerate(pages):
    im = Image.open(p["image"]).convert("RGBA"); im = Image.alpha_composite(Image.new("RGBA", im.size, "white"), im).convert("RGB"); w, h = im.size; r = np.random.default_rng(100 + i)
    f = p["image"]; out.append(dict(p, group="clean", photo=False))
    save(im.rotate(r.uniform(2, 4) * r.choice([-1, 1]), Image.BICUBIC, True, fillcolor="white"), p, "tilted", False)
    a = np.asarray(im, np.float32)
    dim = a * .33 + 12 + r.normal(0, 7, a.shape); save(Image.fromarray(np.clip(dim, 0, 255).astype(np.uint8)), p, "dim", False)
    x, y = np.meshgrid(np.arange(w), np.arange(h)); edge = 1 / (1 + np.exp(-((x * .8 + y * .6) - (w * .8 + h * .6) * r.uniform(.35, .6)) / 40)); save(Image.fromarray((a * (.42 + .5 * edge)[..., None]).astype(np.uint8)), p, "shadow", False)
    save(on_desk(im, r), p, "background", True)
    k = 900 / w; save(im.resize((900, int(h * k)), Image.BOX).filter(ImageFilter.GaussianBlur(.7)), p, "low-quality", False, 28)
    # slightly curved paper: columns move up and down along an arc
    amp = h * .016; u = np.arange(w); s = (amp * (1 - ((u - w / 2) / (w / 2)) ** 2)).astype(np.float32); yy = np.clip(np.arange(h)[:, None] + s[None, :], 0, h - 1.01); j = yy.astype(int); t = (yy - j)[..., None]; c = a[j, u[None, :]] * (1 - t) + a[np.minimum(j + 1, h - 1), u[None, :]] * t; save(on_desk(Image.fromarray(c.astype(np.uint8)), r, [(w * .1, h * .08), (w * 1.18, h * .08), (w * 1.19, h * 1.14), (w * .09, h * 1.14)]), p, "curved", True)
json.dump(out, open(d + "/all.json", "w")); print(len(out), "pictures")
