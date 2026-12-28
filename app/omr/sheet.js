/* Where is the music on the photo? The outline of the paper is found by Smart Scan. On a busy table that outline can be wrong, so it is
   checked against the staves: on a straightened page they are level and of one size. When they are not, the corners are taken from the
   ends of the staves instead. The person can always move the corners. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../scan/scan-core.js"), require("./staff.js"));
  else root.NFOmrSheet = factory(root.T17Scan, root.NFOmrStaff);
})(typeof self !== "undefined" ? self : this, function (Scan, Staff) {
  "use strict";
  function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-12) return null; for (let r = 0; r < n; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= k * A[i][c]; b[r] -= k * b[i]; } } return b.map((v, i) => v / A[i][i]); }
  function homography(src, dst) { const A = [], b = []; src.forEach(([x, y], i) => { const [u, v] = dst[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }); return solve(A, b); }
  const apply = (H, x, y) => { const z = H[6] * x + H[7] * y + 1; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z, z]; };
  const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]], median = l => l.slice().sort((a, b) => a - b)[l.length >> 1];

  /* x = m y + c through most of the points. */
  function margin(pts, tol) {
    let best = null;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const [x1, y1] = pts[i], [x2, y2] = pts[j]; if (Math.abs(y2 - y1) < tol * 3) continue; const m = (x2 - x1) / (y2 - y1), c = x1 - m * y1, l = pts.filter(p => Math.abs(p[0] - m * p[1] - c) < tol); if (!best || l.length > best.l.length) best = { m, c, l }; }
    if (!best || best.l.length < 3) return null; const n = best.l.length, my = best.l.reduce((a, p) => a + p[1], 0) / n, mx = best.l.reduce((a, p) => a + p[0], 0) / n; let a = 0, b = 0; for (const [x, y] of best.l) { a += (y - my) * (x - mx); b += (y - my) ** 2; } return { m: a / b, c: mx - a / b * my, n };
  }
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), tallOf = (q, w, h) => { const r = Scan.rectAspect(q, w, h); return r ? 1 / r : Math.max(len(q[0], q[3]), len(q[1], q[2])) / Math.max(len(q[0], q[1]), len(q[3], q[2])); };
  /* How level and even the staves are once the quad is stretched to a rectangle of the given height / width. 1 is the limit. */
  function unevenness(ends, quad, w, h) {
    const px = quad.map(p => [p[0] * w, p[1] * h]), H = homography(px, UNIT); if (!H) return 9; const asp = tallOf(px, w, h), tilt = [], size = [];
    for (const e of ends) { const a = apply(H, e.L[0], e.L[1]), b = apply(H, e.R[0], e.R[1]); tilt.push(Math.abs((b[1] - a[1]) * asp / (b[0] - a[0] || 1e-6))); const t = apply(H, e.M[0], e.M[1] - e.s * 2), u = apply(H, e.M[0], e.M[1] + e.s * 2); size.push(Math.abs(u[1] - t[1])); }
    const s = size.slice().sort((a, b) => a - b); return Math.max(median(tilt) / .035, (s[s.length - 1] / s[0] - 1) / .16);
  }
  function detect(img) {
    const w = img.width, h = img.height, d = Scan.detectPage(img), use = d.method !== "full" && d.confidence >= Scan.AUTO_CONF, paper = { quad: use ? d.quad : null, proposed: d.quad, confidence: d.confidence, method: d.method };
    let g = Staff.grayOf(img); const f = Math.min(1, 2800 / Math.max(w, h)); if (f < 1) g = Staff.resize(g, w * f, h * f);
    const a = Staff.analyse(g), k = a.scale / (g.width / w); if (a.staves.length < 3) return paper;
    const wide = Math.max(...a.staves.map(s => s.right - s.left)), ends = a.staves.filter(s => s.right - s.left > wide * .55).map(s => { const x = (s.left + s.right) / 2; return { L: [s.left * k, Staff.yAt(s, s.left) * k], R: [s.right * k, Staff.yAt(s, s.right) * k], M: [x * k, Staff.yAt(s, x) * k], s: Staff.sAt(s, x) * k }; });
    if (ends.length < 3) return paper; const full = [[0, 0], [1, 0], [1, 1], [0, 1]], bad = unevenness(ends, paper.quad || full, w, h); if (bad < 1) return Object.assign(paper, { level: true });
    const tol = median(ends.map(e => e.s)) * 1.3, l = margin(ends.map(e => e.L), tol), r = margin(ends.map(e => e.R), tol); if (!l || !r) return paper;
    const on = ends.filter(e => Math.abs(e.L[0] - l.m * e.L[1] - l.c) < tol && Math.abs(e.R[0] - r.m * e.R[1] - r.c) < tol); if (on.length < 3) return paper;
    const t = on[0], b = on[on.length - 1], q = [t.L, t.R, b.R, b.L], back = homography(UNIT, q); if (!back) return paper; const tall = tallOf(q, w, h), side = .06;
    // grow from the staves to the page: no further than a sheet of paper, and not out of the photo
    const inside = (u, v) => { const [x, y, z] = apply(back, u, v); return z > .15 && x > -.01 * w && x < 1.01 * w && y > -.005 * h && y < 1.005 * h; }, room = Math.max(.1 / tall, 1.4 / tall - 1); let up = 0, down = 0, m = side; while (m > 0 && !(inside(-m, 0) && inside(1 + m, 0) && inside(-m, 1) && inside(1 + m, 1))) m -= .01; m = Math.max(m, 0);
    while (up < room && inside(-m, -up - .02) && inside(1 + m, -up - .02)) up += .02; while (down < room && inside(-m, 1 + down + .02) && inside(1 + m, 1 + down + .02)) down += .02;
    const quad = [[-m, -up], [1 + m, -up], [1 + m, 1 + down], [-m, 1 + down]].map(([u, v]) => { const p = apply(back, u, v); return [Math.min(1, Math.max(0, p[0] / w)), Math.min(1, Math.max(0, p[1] / h))]; });
    return unevenness(ends, quad, w, h) < bad ? { quad, proposed: quad, confidence: .8, method: "staves" } : paper;
  }
  return { detect };
});
