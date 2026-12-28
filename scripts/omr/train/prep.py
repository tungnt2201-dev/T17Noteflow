"""Cuts the pages of render.cjs into one strip per staff and turns the labels into points.
Usage: prep.py <page dir> <out prefix>"""
import glob, json, sys
import numpy as np
from PIL import Image
SP, HALF = 16, 11                       # pixels per space in the pages; spaces kept above and below the staff centre
SYM = ["head", "half", "whole", "grace", "#", "b", "n", "##", "bb", "k#", "kb", "kn", "r1", "r2", "r4", "r8", "r16", "r32", "clefG", "clefF",
       "t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "tC", "tcut", "bar", "dbl", "final", "rstart", "rend", "rboth",
       "tup3", "tup5", "tup6", "tup7", "p", "pp", "mp", "mf", "f", "ff", "breath", "volta1", "volta2"]
ID = {k: i for i, k in enumerate(SYM)}
ACC = {"E262": "#", "E260": "b", "E261": "n", "E263": "##", "E264": "bb"}
DYN = {"E520": "p", "E52B": "pp", "E52C": "mp", "E52D": "mf", "E522": "f", "E52F": "ff"}
ART = {"stacc": 0, "acc": 1, "ten": 2, "marc": 3}
# attributes: flags, dots, accidental, on a line, staccato accent tenuto marcato fermata trill, arc start, arc end, in tuplet, first, last
NA = 15

def labels(s):
    ys = s["ys"]; cy, sp = ys[2], (ys[4] - ys[0]) / 4; X = lambda x: (x - s["x0"]) / sp; Y = lambda y: (y - cy) / sp
    pts, att, ref = [], [], {}
    def add(k, x, y, a=None): pts.append((ID[k], X(x), Y(y))); att.append(a or [-1] * NA); return len(att) - 1
    mid = lambda b: ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
    chordx = {}
    for n in s["notes"]:
        d = str(n.get("dur") or (n.get("cdur") or {}).get("dur") or 4); dots = int(n.get("dots") or (n.get("cdur") or {}).get("dots") or 0)
        x, y = mid(n["b"]); g = bool(n.get("grace") or (n.get("cdur") or {}).get("grace")); v = int(d) if d.isdigit() else 1
        flags = {8: 1, 16: 2, 32: 3, 64: 3}.get(v, 0); a = [0] * NA
        a[0] = flags; a[1] = min(dots, 2); a[3] = 1 if round(Y(y) * 2) % 2 == 0 else 0
        if n.get("acc"):
            c = ACC.get(n.get("acc")[0])
            if c: a[2] = ["#", "b", "n", "##", "bb"].index(c) + 1; ax, ay = mid(n.get("acc")[1:]); add(c, ax, y)
        for t in n["artic"]:
            if t in ART: a[4 + ART[t]] = 1
        if n.get("tup"): a[12] = 1; a[13] = int(n.get("tup")[0] == 0); a[14] = int(n.get("tup")[0] == n.get("tup")[1] - 1)
        ref[n["id"]] = a; 
        if n.get("chord"): ref.setdefault(n.get("chord"), a)
        add("grace" if g else "whole" if v == 1 else "half" if v == 2 else "head", x, y, a)
    for r in s["rests"]:
        x, y = mid(r["b"]); d = "1" if r["m"] else str(r.get("dur")); a = [-1] * NA; a[1] = min(int(r.get("dots") or 0), 2)
        a[12] = a[13] = a[14] = 0
        if r.get("tup"): a[12] = 1; a[13] = int(r.get("tup")[0] == 0); a[14] = int(r.get("tup")[0] == r.get("tup")[1] - 1)
        ref[r["id"]] = a; k = "r" + d
        if k in ID: add(k, x, y, a)
    for y in s["sym"]:
        x, yy = mid(y["b"]); k, v = y["k"], y["v"]; t = ref.get((y.get("at") or "").lstrip("#"))
        if k == "clef": add("clefG" if v in ("E050", "E052", "E053") else "clefF", x, cy)
        elif k == "key" and v in ACC and "k" + ACC[v] in ID: add("k" + ACC[v], x, yy)
        elif k == "time":
            if v == "E08A": add("tC", x, yy)
            elif v == "E08B": add("tcut", x, yy)
            elif "E081" <= v <= "E089": add("t" + v[-1], x, yy)
        elif k == "tup":
            q = v.split("+")[-1][-1]
            if "tup" + q in ID: add("tup" + q, x, yy)
        elif k == "dyn" and v in DYN: add(DYN[v], x, yy)
        elif k == "breath": add("breath", x, yy)
        elif k == "volta" and v[:1] in "12" and v: add("volta" + v[0], y["b"][0] + sp * .8, y["b"][1] + sp * .8)
        elif k == "fermata" and t and t[8] >= 0: t[8] = 1
        elif k == "trill" and t and t[9] >= 0: t[9] = 1
    for a in s["arcs"]:
        i, j = ref.get((a.get("s") or "").lstrip("#")), ref.get((a.get("e") or "").lstrip("#"))
        if i and i[10] >= 0: i[10] = 1
        if j and j[11] >= 0: j[11] = 1
    bars = []
    for b in sorted(s["bars"], key=lambda b: b["b"][0]):
        w = [q for q in b["w"]]; m = max(q[1] for q in w); thick = m > 60
        dl = any(d < min(q[0] for q in w) for d in b["dots"]); dr = any(d > max(q[0] for q in w) for d in b["dots"])
        k = "rboth" if dl and dr else "rend" if dl else "rstart" if dr else "final" if thick and len(w) > 1 else "dbl" if len(w) > 1 else "bar"
        x0, x1 = min(q[0] for q in w), max(q[0] for q in w)
        if bars and x0 - bars[-1][2] < 1.3 * sp and {k, bars[-1][0]} == {"rstart", "rend"}: bars[-1] = ("rboth", bars[-1][1], x1); continue
        bars.append((k, x0, x1))
    for k, x0, x1 in bars: add(k, (x0 + x1) / 2, cy)
    return np.array(pts, np.float32), np.array(att, np.int8)
def main():
    files = sorted(glob.glob(sys.argv[1] + "/*.json")); blobs, index, P, A, off, pos = [], [], [], [], 0, 0
    f = open(sys.argv[2] + ".bin", "wb")
    for q in files:
        d = json.load(open(q)); im = np.array(Image.open(q[:-5] + ".png").convert("L"))
        for s in d["systems"]:
            cy = int(round(s["ys"][2])); x0 = int(round(s["x0"])) - 2 * SP; x1 = int(round(s["x1"])) + 2 * SP; h = HALF * SP
            c = np.full((2 * h, x1 - x0), 255, np.uint8); t, b = max(0, cy - h), min(im.shape[0], cy + h); l, r = max(0, x0), min(im.shape[1], x1)
            c[t - cy + h:b - cy + h, l - x0:r - x0] = im[t:b, l:r]
            p, a = labels(s); f.write((255 - c).tobytes()); index.append((off, c.shape[1], pos, len(p))); off += c.size; pos += len(p); P.append(p); A.append(a)
    np.savez(sys.argv[2] + ".npz", index=np.array(index), pts=np.concatenate(P), att=np.concatenate(A)); p = np.concatenate(P)
    print("strips", len(index), "bytes", off); print({k: int((p[:, 0] == i).sum()) for k, i in ID.items()}); print("attr", (np.concatenate(A) > 0).sum(0))
if __name__ == "__main__": main()
