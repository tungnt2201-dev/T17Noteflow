/* T17 Classic OMR, step 1: ink map, staff size, staff lines, and one straightened strip per staff. No DOM: runs in a page, a worker and Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.NFOmrStaff = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const SPACE = 12;                      // pixels per staff space on the working page
  const STRIP = { space: 10, height: 160, margin: 1 }; // the strips handed to the symbol reader: 16 spaces high, centred on the middle line
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function grayOf(img) { // {data: RGBA or gray, width, height}
    const { data, width: w, height: h } = img, n = w * h;
    if (data.length === n) return { data, width: w, height: h };
    const g = new Uint8Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) { const a = data[j + 3]; const v = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8; g[i] = a === 255 ? v : 255 + (((v - 255) * a) / 255 | 0); }
    return { data: g, width: w, height: h };
  }
  /* Area average when shrinking, bilinear when enlarging. */
  function resize(img, w2, h2) {
    const { data: s, width: w, height: h } = img; w2 = Math.max(1, Math.round(w2)); h2 = Math.max(1, Math.round(h2));
    if (w2 === w && h2 === h) return img;
    const span = (n, m) => { // for every target pixel: first source pixel and weights
      const r = n / m, out = new Array(m);
      for (let i = 0; i < m; i++) {
        if (r > 1) { const a = i * r, b = Math.min(n, a + r), f = Math.floor(a), l = Math.min(n, Math.ceil(b - 1e-9)), ws = new Float32Array(l - f); for (let k = f; k < l; k++) ws[k - f] = (Math.min(b, k + 1) - Math.max(a, k)) / (b - a); out[i] = [f, ws]; }
        else { const c = clamp((i + .5) * r - .5, 0, n - 1), f = Math.min(n - 1, Math.floor(c)), t = c - f; out[i] = f + 1 < n ? [f, Float32Array.of(1 - t, t)] : [f, Float32Array.of(1)]; }
      }
      return out;
    };
    const X = span(w, w2), Y = span(h, h2), out = new Uint8Array(w2 * h2), rows = new Map();
    const row = y => {
      let r = rows.get(y); if (r) return r; r = new Float32Array(w2); const o = y * w;
      for (let x = 0; x < w2; x++) { const f = X[x][0] + o, ws = X[x][1]; let v = 0; for (let k = 0; k < ws.length; k++) v += s[f + k] * ws[k]; r[x] = v; }
      rows.set(y, r); return r;
    };
    const acc = new Float32Array(w2);
    for (let y = 0; y < h2; y++) {
      acc.fill(0); const [f, ws] = Y[y];
      for (let k = 0; k < ws.length; k++) { const r = row(f + k), q = ws[k]; for (let x = 0; x < w2; x++) acc[x] += r[x] * q; }
      for (const k of rows.keys()) if (k < f) rows.delete(k);
      for (let x = 0, o = y * w2; x < w2; x++) out[o + x] = acc[x] + .5;
    }
    return { data: out, width: w2, height: h2 };
  }
  function boxBlur(a, w, h, r) { // float, two passes
    const t = new Float32Array(w * h), o = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let s = 0, n = 0; const q = y * w; for (let x = 0; x < Math.min(r, w); x++) { s += a[q + x]; n++; } for (let x = 0; x < w; x++) { if (x + r < w) { s += a[q + x + r]; n++; } if (x - r > 0) { s -= a[q + x - r - 1]; n--; } t[q + x] = s / n; } }
    const s = new Float32Array(w); let n = 0;
    for (let y = 0; y < Math.min(r, h); y++) { n++; for (let x = 0; x < w; x++) s[x] += t[y * w + x]; }
    for (let y = 0; y < h; y++) { if (y + r < h) { n++; for (let x = 0; x < w; x++) s[x] += t[(y + r) * w + x]; } if (y - r > 0) { n--; for (let x = 0; x < w; x++) s[x] -= t[(y - r - 1) * w + x]; } for (let x = 0; x < w; x++) o[y * w + x] = s[x] / n; }
    return o;
  }
  /* Paper brightness is taken from the brightest quarter of every tile; what is darker than the paper is ink, 0..255. */
  function inkMap(g, tile) {
    const { data: d, width: w, height: h } = g, tw = Math.max(1, Math.round(w / tile)), th = Math.max(1, Math.round(h / tile)), bg = new Float32Array(tw * th), hist = new Uint32Array(256);
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      hist.fill(0); let n = 0; const x0 = Math.floor(i * w / tw), x1 = Math.floor((i + 1) * w / tw), y0 = Math.floor(j * h / th), y1 = Math.floor((j + 1) * h / th);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hist[d[y * w + x]]++; n++; }
      let k = 255, c = 0; while (k > 0 && (c += hist[k]) < n * .3) k--; bg[j * tw + i] = Math.max(k, 24);
    }
    // a tile that is full of ink borrows its brightness from its neighbours
    const b1 = bg.slice(); for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { const l = []; for (let y = Math.max(0, j - 1); y <= Math.min(th - 1, j + 1); y++) for (let x = Math.max(0, i - 1); x <= Math.min(tw - 1, i + 1); x++) l.push(bg[y * tw + x]); l.sort((a, b) => a - b); const m = l[l.length >> 1]; if (b1[j * tw + i] < m * .85) b1[j * tw + i] = m; }
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const fy = clamp((y + .5) * th / h - .5, 0, th - 1), j = Math.min(th - 1, Math.floor(fy)), v = fy - j, j2 = Math.min(th - 1, j + 1);
      for (let x = 0; x < w; x++) {
        const fx = clamp((x + .5) * tw / w - .5, 0, tw - 1), i = Math.floor(fx), u = fx - i, i2 = Math.min(tw - 1, i + 1);
        const b = (b1[j * tw + i] * (1 - u) + b1[j * tw + i2] * u) * (1 - v) + (b1[j2 * tw + i] * (1 - u) + b1[j2 * tw + i2] * u) * v;
        out[y * w + x] = clamp((1 - d[y * w + x] / b) * 255, 0, 255);
      }
    }
    return { data: out, width: w, height: h };
  }
  /* Mean ink per row between x0 and x1, following a slope. */
  function profile(ink, x0, x1, slope = 0, step = 1) {
    const { data: d, width: w, height: h } = ink, p = new Float32Array(h), c = (x0 + x1) / 2; let n = 0;
    for (let x = Math.max(0, x0); x < Math.min(w, x1); x += step) { n++; const o = Math.round((x - c) * slope); for (let y = Math.max(0, -o), e = Math.min(h, h - o); y < e; y++) p[y] += d[(y + o) * w + x]; }
    if (n) for (let y = 0; y < h; y++) p[y] /= n * 255; return p;
  }
  /* How much five lines at distance s around c look like a staff: ink on the lines, paper between them. */
  function comb(p, c, s) {
    const at = y => { if (y < 0 || y >= p.length - 1) return 0; const i = y | 0, f = y - i; return p[i] * (1 - f) + p[i + 1] * f; };
    let on = 0, mn = 9, off = 0;
    for (let k = -2; k <= 2; k++) { const v = at(c + k * s); on += v; if (v < mn) mn = v; }
    for (let k = -2.5; k <= 2.5; k++) off += at(c + k * s);
    return on / 10 + mn / 2 - off / 6;
  }
  /* The same, but the lines must also be thin: used while the size is still unknown. */
  function combThin(p, c, s) { let v = comb(p, c, s), near = 0; if (v < .1) return v; for (let k = -2; k <= 2; k++) for (const q of [-.3, .3]) { const y = c + (k + q) * s; if (y >= 0 && y < p.length) near += p[Math.round(y)]; } return v - near / 10; }
  /* Size of a staff space in pixels, from the whole page. */
  function staffSpace(gray) {
    const f = Math.min(1, 2400 / Math.max(gray.width, gray.height)), g = f < 1 ? resize(gray, gray.width * f, gray.height * f) : gray, ink = inkMap(g, 48), n = 22, w = ink.width, half = Math.max(3, Math.round(w / 180));
    const profs = []; for (let i = 0; i < n; i++) { const c = Math.round(w * (i + 1) / (n + 1)); profs.push(profile(ink, c - half, c + half)); }
    let best = [0, 0]; const all = [];
    for (let s = 4; s < Math.min(70, ink.height / 6); s *= 1.035) {
      let tot = 0;
      for (const p of profs) { // up to 12 best places of every column strip
        const peaks = []; let prev = 0, cur = 0;
        for (let c = 2.5 * s + 1; c < p.length - 2.5 * s; c++) { const nx = combThin(p, c, s); if (cur > .1 && cur >= prev && cur > nx) peaks.push(cur); prev = cur; cur = nx; }
        peaks.sort((a, b) => b - a); for (let i = 0; i < Math.min(12, peaks.length); i++) tot += peaks[i];
      }
      all.push([s, tot]); if (tot > best[1]) best = [s, tot];
    }
    return { space: best[0] / f, strength: best[1] / n };
  }

  /* All staves of the page. The result keeps centre line and staff space every STEP pixels of the working page. */
  function findStaves(ink) {
    const w = ink.width, h = ink.height, step = 24, cols = Math.floor(w / step), cand = [];
    for (let i = 0; i < cols; i++) {
      const p = profile(ink, i * step, (i + 1) * step), res = new Float32Array(h), sp = new Float32Array(h), list = [];
      for (let c = 20; c < h - 20; c++) for (let s = SPACE * .82; s <= SPACE * 1.2; s += SPACE * .038) { const v = comb(p, c, s); if (v > res[c]) { res[c] = v; sp[c] = s; } }
      for (let c = 20; c < h - 20; c++) { const v = res[c]; if (v < .09) continue; let top = true; for (let k = -8; k <= 8; k++) if (k && (res[c + k] > v || (res[c + k] === v && k < 0))) { top = false; break; } if (top) list.push({ i, y: c, s: sp[c], v, used: null }); }
      cand.push(list);
    }
    const seeds = cand.flat().sort((a, b) => b.v - a.v), chains = [];
    for (const seed of seeds) {
      if (seed.used || seed.v < .2) continue;
      const chain = [seed];
      for (const dir of [1, -1]) {
        let miss = 0, i = seed.i;
        while (miss < 7) {
          i += dir; if (i < 0 || i >= cols) break;
          const near = (dir > 0 ? chain.slice(-6) : chain.slice(0, 6)), end = dir > 0 ? near[near.length - 1] : near[0], far = dir > 0 ? near[0] : near[near.length - 1];
          const slope = near.length > 2 ? clamp((end.y - far.y) / (end.i - far.i), -5, 5) : 0, y = end.y + slope * (i - end.i), ms = near.reduce((a, b) => a + b.s, 0) / near.length; let b = null, bv = 0;
          for (const c of cand[i]) { const d = Math.abs(c.y - y); if (c.used || d > SPACE * (.45 + .08 * miss) || Math.abs(c.s - ms) > SPACE * .16) continue; const v = c.v - d * .015; if (v > bv) { bv = v; b = c; } }
          if (b) { miss = 0; if (dir > 0) chain.push(b); else chain.unshift(b); } else miss++;
        }
      }
      const len = chain[chain.length - 1].i - chain[0].i + 1, mean = chain.reduce((a, c) => a + c.v, 0) / chain.length;
      if (chain.length < 6 || chain.length < len * .5) { seed.used = "alone"; continue; }
      for (const c of chain) { c.used = chain; } // nothing else may start inside this staff
      for (const c of chain) for (const o of cand[c.i]) if (Math.abs(o.y - c.y) < SPACE * 3.4) o.used = o.used || "inside";
      chains.push({ chain, mean });
    }
    const med = chains.map(c => c.mean).sort((a, b) => b - a)[Math.floor(chains.length / 3)] || 0, staves = [];
    for (const { chain, mean } of chains) if (mean > med * .4) { const s = refine(ink, chain, step); if (s) staves.push(s); }
    staves.sort((a, b) => a.y[a.y.length >> 1] - b.y[b.y.length >> 1]);
    return joinPieces(staves);
  }
  function refine(ink, chain, step) {
    const pts = [];
    for (let k = 0; k < chain.length; k++) {
      const c = chain[k], a = chain[Math.max(0, k - 2)], b = chain[Math.min(chain.length - 1, k + 2)], slope = b.i > a.i ? (b.y - a.y) / (b.i - a.i) / step : 0;
      const p = profile(ink, c.i * step, (c.i + 1) * step, slope); let best = [0, c.y, c.s];
      for (let dy = -3; dy <= 3; dy += .25) for (let s = c.s * .93; s <= c.s * 1.07; s += c.s * .01) { const v = comb(p, c.y + dy, s); if (v > best[0]) best = [v, c.y + dy, s]; }
      pts.push({ x: (c.i + .5) * step, y: best[1] + .5, s: best[2], v: best[0] });
    }
    // local straight-line fits: the lines are smooth, single columns are not
    const x0 = pts[0].x, x1 = pts[pts.length - 1].x, n = Math.round((x1 - x0) / step) + 1, y = new Float32Array(n), s = new Float32Array(n);
    const fit = (x, key, half) => {
      let ws = pts.map(p => { const d = Math.abs(p.x - x) / half; return d < 1 ? p.v * (1 - d * d) : 0; }), r = null;
      for (let it = 0; it < 3; it++) {
        let W = 0, X = 0, Y = 0, XX = 0, XY = 0; for (let i = 0; i < pts.length; i++) { const q = ws[i], dx = pts[i].x - x, v = pts[i][key]; W += q; X += q * dx; Y += q * v; XX += q * dx * dx; XY += q * dx * v; }
        if (!W) return null; const D = W * XX - X * X, k = D > 1e-3 * W * W ? (W * XY - X * Y) / D : 0, m = (Y - k * X) / W; r = m;
        ws = ws.map((q, i) => q && Math.abs(pts[i][key] - m - k * (pts[i].x - x)) > (key === "y" ? 1.6 : .8) ? q * .1 : q);
      }
      return r;
    };
    for (let i = 0; i < n; i++) { const x = x0 + i * step; y[i] = fit(x, "y", 110) ?? fit(x, "y", 400); s[i] = fit(x, "s", 300) ?? fit(x, "s", 900); if (!(s[i] > 4)) return null; }
    const st = { x0, step, y, s, left: x0, right: x1, score: pts.reduce((a, p) => a + p.v, 0) / pts.length };
    st.left = edge(ink, st, -1); st.right = edge(ink, st, 1); return st;
  }
  const yAt = (st, x) => { const f = (x - st.x0) / st.step, n = st.y.length; if (n < 2) return st.y[0]; const i = clamp(Math.floor(f), 0, n - 2), d = i + clamp(f - i, -2.5, 3.5) - i; return st.y[i] + (st.y[i + 1] - st.y[i]) * d; };
  const sAt = (st, x) => { const f = clamp((x - st.x0) / st.step, 0, st.s.length - 1), i = Math.floor(f), j = Math.min(st.s.length - 1, i + 1); return st.s[i] + (st.s[j] - st.s[i]) * (f - i); };
  /* Follow the five lines to where they really stop. */
  function edge(ink, st, dir) {
    const { data: d, width: w, height: h } = ink; let x = dir > 0 ? st.x0 + (st.y.length - 1) * st.step : st.x0, last = x, gap = 0;
    const lim = st.step * 3;
    for (let k = 0; k < lim && gap < SPACE * 1.2; k++) {
      x += dir; if (x < 0 || x >= w) break; const c = yAt(st, x), s = sAt(st, x); let n = 0;
      for (let l = -2; l <= 2; l++) { const y = Math.round(c + l * s - .5); let v = 0; for (let q = -1; q <= 1; q++) if (y + q >= 0 && y + q < h) v = Math.max(v, d[(y + q) * w + Math.round(x)]); const m1 = Math.round(c + (l + .5) * s - .5); if (v > 50 && v > (m1 >= 0 && m1 < h ? d[m1 * w + Math.round(x)] * .5 : 0)) n++; }
      if (n >= 4) { last = x; gap = 0; } else gap++;
    }
    return last;
  }
  /* A staff broken in two by a fold or a glare spot is one staff. */
  function joinPieces(list) {
    const out = [];
    for (const s of list) {
      const o = out.find(q => { const [a, b] = q.right < s.left ? [q, s] : [s, q]; if (a.right > b.left + 24 || b.left - a.right > SPACE * 22) return false; const x = (a.right + b.left) / 2; return Math.abs(yAt(a, x) - yAt(b, x)) < SPACE * .9; });
      if (!o) { out.push(s); continue; }
      const [a, b] = o.right < s.left + 24 && o.x0 < s.x0 ? [o, s] : [s, o], n = Math.round((b.x0 + (b.y.length - 1) * b.step - a.x0) / a.step) + 1, y = new Float32Array(n), sp = new Float32Array(n), ea = a.x0 + (a.y.length - 1) * a.step;
      for (let i = 0; i < n; i++) { const x = a.x0 + i * a.step, t = x <= ea ? 0 : x >= b.x0 ? 1 : (x - ea) / (b.x0 - ea); y[i] = (t < 1 ? yAt(a, Math.min(x, ea)) * (1 - t) : 0) + (t > 0 ? yAt(b, Math.max(x, b.x0)) * t : 0); sp[i] = sAt(a, x) * (1 - t) + sAt(b, x) * t; }
      out[out.indexOf(o)] = { x0: a.x0, step: a.step, y, s: sp, left: a.left, right: b.right, score: (a.score + b.score) / 2 };
    }
    return out;
  }
  /* The staff as a straight picture. map(u, v) leads from strip pixels back to the working page. */
  function strip(ink, st) {
    const { data: d, width: w, height: h } = ink, S = STRIP.space, H = STRIP.height, xs = [];
    let x = st.left - STRIP.margin * sAt(st, st.left); const end = st.right + STRIP.margin * sAt(st, st.right);
    while (x < end) { xs.push(x); x += sAt(st, x) / S; }
    const W = Math.ceil(xs.length / 16) * 16, out = new Float32Array(W * H), hist = new Uint32Array(256);
    const cols = xs.map(x => { const s = sAt(st, x), k = (yAt(st, x + 12) - yAt(st, x - 12)) / 24; return [x, yAt(st, x), s / S, k]; });
    for (let u = 0; u < xs.length; u++) {
      const [cx, cy, z, k] = cols[u];
      for (let v = 0; v < H; v++) {
        const t = (v + .5 - H / 2) * z, py = cy + t - .5, px = cx - t * k - .5; if (py < 0 || px < 0 || py >= h - 1 || px >= w - 1) continue;
        const i = px | 0, j = py | 0, a = px - i, b = py - j, o = j * w + i, q = (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + w] * (1 - a) + d[o + w + 1] * a) * b;
        out[v * W + u] = q; hist[q | 0]++;
      }
    }
    // the darkest printed parts become 1
    let n = 0, k = 255; const want = Math.max(40, xs.length * H * .012); while (k > 60 && (n += hist[k]) < want) k--; const m = 1 / Math.max(90, k);
    for (let i = 0; i < out.length; i++) out[i] = Math.min(1.2, out[i] * m);
    const map = (u, v) => { const c = cols[clamp(Math.round(u), 0, cols.length - 1)], t = (v - H / 2) * c[2]; return [c[0] + (u - clamp(u, 0, cols.length - 1)) * c[2] - t * c[3], c[1] + t]; };
    return { data: out, width: W, height: H, used: xs.length, map, contrast: k / 255 };
  }
  /* From a picture to its strips. scale leads from working pixels to picture pixels. */
  function analyse(img, opt = {}) {
    const g = grayOf(img), m = opt.space ? { space: opt.space, strength: 1 } : staffSpace(g), f = SPACE / m.space;
    if (!(m.strength > .25)) return { staves: [], space: m.space, strength: m.strength, scale: 1, ink: null };
    let ink = inkMap(resize(g, g.width * f, g.height * f), SPACE * 4), staves = findStaves(ink);
    return { ink, staves, space: m.space, strength: m.strength, scale: 1 / f };
  }
  return { SPACE, STRIP, grayOf, resize, inkMap, profile, comb, staffSpace, findStaves, strip, analyse, yAt, sAt, boxBlur };
});
