"""Turns the published Sheet Music Scanner reader (MIT, github.com/gregology/sheet-music-scanner-model) into a .t17model file for the optional reader:
int8 weights with one scale per output, batch norm folded in, names of the tokens inside.
Usage: python -I pack.py <folder with reader.safetensors, vocabulary.json, config.json> <out.t17model>"""
import sys, json, struct, hashlib
import numpy as np
folder, out = sys.argv[1:3]
raw = open(folder + "/reader.safetensors", "rb").read(); n = struct.unpack("<Q", raw[:8])[0]; head = json.loads(raw[8:8 + n]); body = raw[8 + n:]
def t(name): h = head[name]; a, b = h["data_offsets"]; return np.frombuffer(body[a:b], "<f4").reshape(h["shape"]).astype(np.float64)
T, B = [], []
def put(name, w, b, shape): # outputs first
    w = w.reshape(w.shape[0], -1); s = np.maximum(np.abs(w).max(1), 1e-9) / 127
    B.append(s.astype("<f4").tobytes()); B.append((b if b is not None else np.zeros(len(w))).astype("<f4").tobytes()); B.append(np.round(w / s[:, None]).astype(np.int8).tobytes()); T.append([name, "w", *shape])
def plain(name, a): B.append(a.astype("<f4").tobytes()); T.append([name, "f", a.size])
def conv(name, c, bn): v = t(bn + ".weight") / np.sqrt(t(bn + ".running_var") + 1e-5); w = t(c + ".weight") * v[:, None, None, None]; o, i, kh, kw = w.shape; put(name, w.transpose(0, 2, 3, 1), t(bn + ".bias") - t(bn + ".running_mean") * v, [i, o, kh, kw]) # order: row, column, channel
for k in range(5): conv(f"c{k}a", f"picture.{k}.0", f"picture.{k}.1"); conv(f"c{k}b", f"picture.{k}.3", f"picture.{k}.4")
conv("fold", "picture.5", "picture.6"); plain("place", t("place"))
for k in range(4):
    p = f"line.layers.{k}."
    for i in "12": plain(f"n{k}{i}w", t(p + f"norm{i}.weight")); plain(f"n{k}{i}b", t(p + f"norm{i}.bias"))
    put(f"qkv{k}", t(p + "self_attn.in_proj_weight"), t(p + "self_attn.in_proj_bias"), [256, 768, 1, 1])
    for a, b in (("o", "self_attn.out_proj"), ("f", "linear1"), ("g", "linear2")): w = t(p + b + ".weight"); put(a + str(k), w, t(p + b + ".bias"), [w.shape[1], w.shape[0], 1, 1])
plain("onw", t("out.0.weight")); plain("onb", t("out.0.bias")); w = t("out.1.weight"); put("out", w, t("out.1.bias"), [256, w.shape[0], 1, 1])
tokens = ["<blank>", "<unknown>"] + sorted(set(json.load(open(folder + "/vocabulary.json"))))
h = json.dumps({"id": "sheet-music-scanner", "name": "Sheet Music Scanner reader", "version": "1.0", "license": "MIT, Copyright (c) 2026 Greg Clarke", "source": "https://github.com/gregology/sheet-music-scanner-model", "note": "int8 copy made for T17 NoteFlow Studio", "tokens": tokens, "tensors": T}).encode()
h += b" " * (-len(h) % 4); data = b"T17MODEL" + struct.pack("<I", len(h)) + h + b"".join(B); open(out, "wb").write(data); print(len(data), hashlib.sha256(data).hexdigest())
