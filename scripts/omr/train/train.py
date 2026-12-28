"""Trains net.py. Usage: train.py <strips prefix,...> <minutes> <out.pt> [start.pt]"""
import sys, time, math, copy
import numpy as np, torch, torch.nn.functional as F
from net import Net, SPLIT, HEAT
W, H, SP, HALF = 480, 160, 16, 11
class Data:
    def __init__(s, names, seed):
        s.d = [(np.memmap(n + ".bin", np.uint8, "r"), dict(np.load(n + ".npz"))) for n in names]; s.all = [(k, i) for k, (b, d) in enumerate(s.d) for i in range(len(d["index"]))]; s.R = np.random.default_rng(seed)
        s.sets = [[j for j, (k, i) in enumerate(s.all) if k == q] for q in range(len(names))]; s.rare = [[j for j in l if s.israre(*s.all[j])] or l for l in s.sets]
    def israre(s, k, i):
        o, w, p, n = s.d[k][1]["index"][i]; q = s.d[k][1]["pts"][p:p + n, 0]; return np.isin(q, [1, 2, 3, 7, 8, 11, 17, 19, 20, 24, 26, 28, 30, 36, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49]).any()
    def batch(s, B):
        R = s.R; q = R.choice([5, 6, 7, 8, 9, 10, 10, 12]); q = float(q); u = lambda a, b: R.uniform(a, b, (B, 1, 1)).astype(np.float32)
        PW = 900; src = np.zeros((B, 1, 2 * HALF * SP, PW), np.uint8); par = []; P = []; A = []; N = []
        sx, sy, off, slope, amp, per, ph, sh = u(.93, 1.07), u(.96, 1.04), u(-.17, .17), u(-.12, .12), u(0, .12), u(12, 50), u(0, 6.28), u(-.04, .04)
        for b in range(B):
            z = min(int(R.exponential(1.6)), len(s.sets) - 1); l = (s.rare if R.random() < .35 else s.sets)[z]; k, i = s.all[l[R.integers(len(l))]]; m, d = s.d[k]; o, w, p, n = d["index"][i]   # the first set is used most
            x0 = 0 if R.random() < .3 else int(R.integers(0, max(1, w - 700))); c = m[o:o + w * 2 * HALF * SP].reshape(-1, w)[:, x0:x0 + PW]; src[b, 0, :, :c.shape[1]] = c
            pt = d["pts"][p:p + n]; X = pt[:, 1] + 2 - x0 / SP; Y = pt[:, 2]
            dy = off[b, 0, 0] + slope[b, 0, 0] * (X / 24 - 1) + amp[b, 0, 0] * np.sin(X * 6.283 / per[b, 0, 0] + ph[b, 0, 0])
            yo = sy[b, 0, 0] * (Y - dy); xo = sx[b, 0, 0] * (X - 1 - sh[b, 0, 0] * yo); ok = (xo > .2) & (xo < W / 10 - .2) & (abs(yo) < 7.95)
            P.append(np.stack([pt[ok, 0], xo[ok] * 5, (yo[ok] + 8) * 5], 1)); A.append(d["att"][p:p + n][ok]); N += [b] * int(ok.sum())
        x = torch.from_numpy(src).float().div_(255)
        f = torch.from_numpy(R.random(B)).float()[:, None, None, None]
        if R.random() < .5: x = torch.where(f < .3, F.max_pool2d(x, 3, 1, 1), x)   # heavy printing
        if q < 12: x = F.avg_pool2d(x, 2 if q >= 7 else 3, 1, 1)[:, :, :352, :900]
        hh, ww = int(16 * q), int(W / 10 * q); yo = ((np.arange(hh, dtype=np.float32) + .5) / q - 8)[None, :, None]; xo = ((np.arange(ww, dtype=np.float32) + .5) / q)[None, None, :]
        X = xo / sx + 1 + sh * yo; dy = off + slope * (X / 24 - 1) + amp * np.sin(X * 6.283 / per + ph); Y = yo / sy + dy + HALF
        g = np.stack([X * SP / x.shape[3] * 2 - 1, (Y * SP + 0) / x.shape[2] * 2 - 1], -1); x = F.grid_sample(x, torch.from_numpy(g), align_corners=False)
        # neighbouring staves and other things that belong to somebody else
        if R.random() < .6:
            z = x[torch.randperm(B)]; k = int(R.uniform(9.5, 14) * q); z2 = torch.zeros_like(z)
            if k < hh:
                if R.random() < .5: z2[:, :, k:] = z[:, :, :hh - k]
                else: z2[:, :, :hh - k] = z[:, :, k:]
                x = torch.where(torch.rand(B, 1, 1, 1) < .5, torch.maximum(x, z2), x)
        t = lambda a, b, *k: torch.from_numpy(R.uniform(a, b, (B, 1, 1, 1)).astype(np.float32))
        sg = float(R.choice([0, 0, .5, .8, 1.1])) * q / 10
        if sg:
            k = torch.exp(-torch.arange(-3, 4).float() ** 2 / 2 / sg ** 2); k /= k.sum(); x = F.conv2d(F.conv2d(x, k[None, None, None], padding=(0, 3)), k[None, None, :, None], padding=(3, 0))
        x = x * t(.6, 1.15); m = float(R.random())
        if m < .5: x = x + F.interpolate(torch.rand(B, 1, 5, 12) - .5, size=x.shape[2:], mode="bicubic") * t(0, .25)
        if m > .3: x = x + torch.randn_like(x) * t(0, .1)
        if m > .7: x = x * (1 - (F.interpolate(torch.rand(B, 1, hh // 3, ww // 3), size=x.shape[2:]) < .02).float() * t(0, .8))
        if R.random() < .15: x = torch.sigmoid((x - t(.3, .55)) * 14)
        if q != 10: x = F.interpolate(x, size=(H, W), mode="bilinear", align_corners=False)
        x = x.clamp(0, 1.2)
        P = np.concatenate(P); n = torch.tensor(N); c = torch.from_numpy(P[:, 0]).long(); px = torch.from_numpy(P[:, 1]).float(); py = torch.from_numpy(P[:, 2]).float()
        T = torch.zeros(B, HEAT, H // 2, W // 2); cx, cy = px.long().clamp(0, W // 2 - 1), py.long().clamp(0, H // 2 - 1); D = torch.arange(-3, 4)
        for ddy in range(-3, 4):
            for ddx in range(-3, 4):
                yy, xx = cy + ddy, cx + ddx; ok = (yy >= 0) & (yy < H // 2) & (xx >= 0) & (xx < W // 2); v = math.exp(-(ddx ** 2 + ddy ** 2) / 2 / 1.1 ** 2)
                idx = (n[ok], c[ok], yy[ok], xx[ok]); T[idx] = torch.maximum(T[idx], torch.tensor(v))
        return x, T, (n, cy, cx), torch.from_numpy(np.concatenate(A)).long()
def losses(h, T, a, A):
    p = torch.sigmoid(h).clamp(1e-5, 1 - 1e-5); pos = T >= .999; l = -torch.where(pos, (1 - p) ** 2 * torch.log(p), (1 - T) ** 4 * p ** 2 * torch.log(1 - p)); lh = l.sum() / pos.sum()
    s = torch.split(a, SPLIT, 1); la = 0
    for k in range(3):
        ok = A[:, k] >= 0; la = la + F.cross_entropy(s[k][ok], A[ok, k])
    b = torch.cat(s[3:], 1); t = A[:, 3:]; ok = t >= 0; la = la + 3 * F.binary_cross_entropy_with_logits(b[ok], t[ok].float())
    return lh, la
def worker(names, seed, q):
    torch.set_num_threads(1); d = Data(names, seed)
    while True: q.put(d.batch(16))
def main():
    names, minutes, out = sys.argv[1].split(","), float(sys.argv[2]), sys.argv[3]; import torch.multiprocessing as mp; mp.set_sharing_strategy("file_system")
    q = mp.Queue(6); [mp.Process(target=worker, args=(names, i, q), daemon=True).start() for i in range(1)]; torch.set_num_threads(3)
    net = Net().to(memory_format=torch.channels_last); 
    if len(sys.argv) > 4: net.load_state_dict(torch.load(sys.argv[4]))
    ema = copy.deepcopy(net); lr = 4e-3 if len(sys.argv) < 5 else 2e-3; opt = torch.optim.AdamW(net.parameters(), lr, weight_decay=1e-3); t0 = time.time(); k = 0; acc = [0, 0]
    while True:
        f = (time.time() - t0) / 60 / minutes
        if f >= 1: break
        for g in opt.param_groups: g["lr"] = lr * min(1, (k + 1) / 200) * (.5 + .5 * math.cos(math.pi * f)) + 1e-5
        x, T, at, A = q.get(); j = torch.randint(-1, 2, (2, len(at[0]))); at = (at[0], (at[1] + j[0]).clamp(0, 79), (at[2] + j[1]).clamp(0, 239))
        with torch.autocast("cpu", dtype=torch.bfloat16, enabled=BF): h, a = net(x.to(memory_format=torch.channels_last), at)
        lh, la = losses(h.float(), T, a.float(), A); loss = lh + la; opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(), 5); opt.step(); k += 1
        d = min(.998, k / (k + 20))
        with torch.no_grad():
            for e, p in zip(ema.state_dict().values(), net.state_dict().values()):
                if e.dtype.is_floating_point: e.lerp_(p, 1 - d)
                else: e.copy_(p)
        acc[0] += lh.item(); acc[1] += la.item()
        if k % 100 == 0: print(k, round((time.time() - t0) / 60, 1), "heat %.3f attr %.3f" % (acc[0] / 100, acc[1] / 100), flush=True); acc = [0, 0]
        if k % 1000 == 0: torch.save(ema.state_dict(), out)
    torch.save(ema.state_dict(), out)
BF = "avx512_bf16" in open("/proc/cpuinfo").read() or "amx_bf16" in open("/proc/cpuinfo").read()
if __name__ == "__main__": print("bf16", BF); main()
