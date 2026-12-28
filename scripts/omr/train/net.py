"""The small network that names the symbols on one straightened staff."""
import torch, torch.nn as nn, torch.nn.functional as F
HEAT, ATTR = 50, 22  # attribute scores: 4 flags, 3 dots, 6 accidentals, on line, 6 articulations, arc start, arc end ... see split()
SPLIT = [4, 3, 6, 1, 6, 2, 3]
ATTR = sum(SPLIT)
def cbr(i, o, k=3, s=1, g=1): return nn.Sequential(nn.Conv2d(i, o, k, s, k // 2, groups=g, bias=False), nn.BatchNorm2d(o), nn.ReLU6())
class DS(nn.Module):
    def __init__(s, i, o, k=3, st=1):
        super().__init__(); s.a = nn.Conv2d(i, i, k, st, k // 2, groups=i, bias=False); s.b = cbr(i, o, 1); s.res = i == o and st == 1
    def forward(s, x): y = s.b(s.a(x)); return x + y if s.res else y
class Net(nn.Module):
    def __init__(s, c=(16, 24, 40, 72, 112)):
        super().__init__(); a, b, d, e, f = c
        s.e0 = nn.Sequential(cbr(1, a, 5, 2), DS(a, b))
        s.e1 = nn.Sequential(DS(b, d, 3, 2), DS(d, d))
        s.e2 = nn.Sequential(DS(d, e, 3, 2), DS(e, e, 5), DS(e, e))
        s.e3 = nn.Sequential(DS(e, f, 3, 2), DS(f, f, 5), DS(f, f, 5), DS(f, f, 5))
        s.u2, s.l2, s.d2 = cbr(f, e, 1), cbr(e, e, 1), DS(e, e)
        s.u1, s.l1, s.d1 = cbr(e, d, 1), cbr(d, d, 1), DS(d, d)
        s.u0, s.l0, s.d0 = cbr(d, b, 1), cbr(b, b, 1), DS(b, b + 8)
        s.heat = nn.Conv2d(b + 8, HEAT, 1); nn.init.constant_(s.heat.bias, -5)
        s.p0, s.p1, s.p2, s.p3 = (nn.Linear(n, 96) for n in (b + 8, d, e, f)); s.att = nn.Linear(96, ATTR)   # read only at the symbols found
    def forward(s, x, at=None):
        x0 = s.e0(x); x1 = s.e1(x0); x2 = s.e2(x1); x3 = s.e3(x2); up = lambda t: F.interpolate(t, scale_factor=2, mode="nearest")
        y2 = s.d2(s.l2(x2) + up(s.u2(x3))); y1 = s.d1(s.l1(x1) + up(s.u1(y2))); y0 = s.d0(s.l0(x0) + up(s.u0(y1))); h = s.heat(y0)
        if at is None: return h, (y0, y1, y2, x3)
        n, r, c = at; g = lambda t, k: t[n, :, r // k, c // k]
        return h, s.att(F.relu6(s.p0(g(y0, 1)) + s.p1(g(y1, 2)) + s.p2(g(y2, 4)) + s.p3(g(x3, 8))))
if __name__ == "__main__":
    n = Net(); print("params", sum(p.numel() for p in n.parameters())); mac = [0]
    def hook(m, i, o): mac[0] += o[0, 0].numel() * o.shape[1] * m.kernel_size[0] ** 2 * m.in_channels // m.groups
    for m in n.modules():
        if isinstance(m, nn.Conv2d): m.register_forward_hook(hook)
    n(torch.zeros(1, 1, 160, 1712)); print("MMAC per strip of 171 spaces", mac[0] / 1e6)
