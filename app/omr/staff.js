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
    if (best[1] / n < 1) { // no single size stands out: a page seen at an angle has a range of them
      let top = [0, 0]; for (let i = 0; i + 9 <= all.length; i++) { let t = 0, u = 0; for (let k = i; k < i + 9; k++) { t += all[k][1]; u += all[k][1] * all[k][0]; } if (t > top[1]) top = [u / t, t]; }
      return { space: top[0] / f, strength: Math.max(best[1], Math.min(top[1] / 3, .99 * n)) / n };
    }
    return { space: best[0] / f, strength: best[1] / n };
  }

  /* All staves of the page. The result keeps centre line and staff space every STEP pixels of the working page. */
  function findStaves(ink) {
    const w = ink.width, h = ink.height, step = 24, cols = Math.floor(w / step), cand = [], profs = [];
    for (let i = 0; i < cols; i++) {
      const p = profs[i] = profile(ink, i * step, (i + 1) * step), res = new Float32Array(h), sp = new Float32Array(h), list = [];
      for (let c = 20; c < h - 20; c++) for (let s = SPACE * .82; s <= SPACE * 1.2; s += SPACE * .038) { const v = comb(p, c, s); if (v > res[c]) { res[c] = v; sp[c] = s; } }
      for (let c = 20; c < h - 20; c++) { const v = res[c]; if (v < .09) continue; let top = true; for (let k = -8; k <= 8; k++) if (k && (res[c + k] > v || (res[c + k] === v && k < 0))) { top = false; break; } if (top) list.push({ i, y: c, s: sp[c], v, used: null }); }
      cand.push(list);
    }
    // thick beams next to a staff can pull a chain one or two lines off: look whether the whole chain fits better there
    const settleChain = chain => {
      const m = Math.max(1, Math.round(chain.length / 24)), few = chain.filter((c, i) => i % m === 0), rate = k => few.reduce((a, c) => { // ink on five lines, few strong columns must not outvote the rest
        const x0 = c.i * step, q = c.k || 0; let n = 0, v = 0; for (let l = -2; l <= 2; l++) { const y = c.y + (k + l) * c.s; let b = 0; for (let d = -1.5; d <= 1.5; d += .5) { let t = 0; for (let x = x0; x < x0 + step && x < w; x += 2) { const r = Math.round(y + d + (x - x0 - step / 2) * q); if (r >= 0 && r < h) t += ID[r * w + x]; } b = Math.max(b, t / (step / 2 * 255)); } if (b > .35) n++; v += Math.min(b, .6); } return a + n * .2 + v * .2 + (n === 5 ? .5 : 0); }, 0);
      let best = [rate(0) * 1.03, 0]; for (const k of [-3, -2, -1, 1, 2, 3]) { const t = rate(k); if (t > best[0]) best = [t, k]; }
      return best[1] ? chain.map(c => Object.assign({}, c, { y: c.y + best[1] * c.s })) : chain;
    };
    /* One column further along a staff: the lines are looked for along the slope the staff has there, so a bent page stays sharp. */
    const win = new Float32Array(SPACE * 8 | 0), { data: ID } = ink;
    function follow(i, y, s, slope, ds, reach, soft) {
      const x0 = i * step, x1 = Math.min(w, x0 + step), n = win.length, top = Math.round(y - n / 2), mid = x0 + step / 2 - .5; let b = null, bv = soft ? .04 : .08;
      for (const q of [slope, slope - .09, slope + .09]) {
        win.fill(0); for (let x = x0; x < x1; x++) { const o = top + Math.round((x - mid) * q); for (let k = Math.max(0, -o), e = Math.min(n, h - o); k < e; k++) win[k] += ID[(k + o) * w + x]; }
        for (let k = 0; k < n; k++) win[k] /= (x1 - x0) * 255;
        for (let d = -reach; d <= reach; d += .5) for (let z = s * (1 - ds); z <= s * (1 + ds) + 1e-6; z += s * ds / 3) { const v = comb(win, y + d - top, z) - Math.abs(d) * .015 - (q === slope ? 0 : .01); if (v > bv) { bv = v; b = { i, y: y + d, s: z, v, k: q, used: null }; } }
      }
      return b;
    }
    const seeds = cand.flat().sort((a, b) => b.v - a.v), chains = [];
    const grow = (seed, soft) => {
      const chain = [seed];
      for (const dir of [1, -1]) {
        let miss = 0, i = seed.i;
        while (miss < 7) {
          i += dir; if (i < 0 || i >= cols) break;
          const near = (dir > 0 ? chain.slice(-6) : chain.slice(0, 6)), end = dir > 0 ? near[near.length - 1] : near[0], far = dir > 0 ? near[0] : near[near.length - 1];
          const slope = near.length > 2 ? clamp((end.y - far.y) / (end.i - far.i), -10, 10) : 0, y = end.y + slope * (i - end.i), ms = near.reduce((a, b) => a + b.s, 0) / near.length;
          const b = follow(i, y, ms, slope / step, near.length < 4 ? .16 : .07, SPACE * (near.length < 4 ? .45 : .26 + .05 * miss), soft);
          if (b && !cand[i].some(c => c.used && c.used !== "inside" && Math.abs(c.y - b.y) < SPACE)) { miss = 0; if (dir > 0) chain.push(b); else chain.unshift(b); } else miss++;
        }
      }
      const len = chain[chain.length - 1].i - chain[0].i + 1; if (chain.length < 6 || chain.length < len * .5 || (soft && !soft(chain))) { seed.used = "alone"; if (soft) for (const c of chain) for (const o of cand[c.i]) if (!o.used && Math.abs(o.y - c.y) < 4) o.used = "alone"; return; }
      const fixed = settleChain(chain); for (const c of chain) c.used = chain; // nothing else may start inside this staff
      for (const c of fixed) for (const o of cand[c.i]) if (Math.abs(o.y - c.y) < SPACE * 3.4) o.used = o.used || "inside";
      chains.push({ chain: fixed, mean: fixed.reduce((a, c) => a + c.v, 0) / fixed.length });
    };
    for (const seed of seeds) if (!seed.used && seed.v >= .2) grow(seed);
    // faint or blurred staves: accepted only where they line up with the clear ones
    if (chains.length > 1) {
      const mid = l => l.sort((a, b) => a - b)[l.length >> 1], from = mid(chains.map(c => c.chain[0].i)), to = mid(chains.map(c => c.chain[c.chain.length - 1].i)), size = mid(chains.map(c => c.chain[c.chain.length >> 1].s)), slack = Math.max(4, (to - from) * .14);
      const like = l => Math.abs(l[l.length - 1].i - to) < slack && Math.abs(l[0].i - from) < slack * 1.4 && Math.abs(l[l.length >> 1].s - size) < size * .14;
      let tries = 0; for (const seed of seeds) if (!seed.used && seed.v < .2 && seed.v > .1 && seed.i > from && seed.i < to && tries < 60) { let n0 = 0; for (let i = Math.max(0, seed.i - 9); i < Math.min(cols, seed.i + 10); i++) for (const o of cand[i]) if (!o.used && o.v > .08 && Math.abs(o.y - seed.y) < 3 + Math.abs(i - seed.i)) { n0++; break; } if (n0 < 9) continue; tries++; const n = chains.length; grow(seed, like); if (chains.length > n) chains[n].soft = true; }
    }
    const med = chains.map(c => c.mean).sort((a, b) => b - a)[Math.floor(chains.length / 3)] || 0, staves = [];
    for (const { chain, mean, soft } of chains) if (soft || mean > med * .4) { const s = refine(ink, chain, step); if (s) staves.push(s); }
    return apart(joinPieces(apart(staves)));
  }
  /* Two staves never share the same place: the better one stays. In reading order. */
  function apart(staves) {
    staves.sort((a, b) => b.score * Math.sqrt(b.right - b.left) - a.score * Math.sqrt(a.right - a.left));
    for (let i = 0; i < staves.length; i++) for (let j = staves.length - 1; j > i; j--) { const a = staves[i], b = staves[j], l = Math.max(a.left, b.left), r = Math.min(a.right, b.right); if (r - l > (b.right - b.left) * .3 && Math.abs(yAt(a, (l + r) / 2) - yAt(b, (l + r) / 2)) < (sAt(a, l) + sAt(b, l)) * 2.2) staves.splice(j, 1); }
    return staves.sort((a, b) => yAt(a, (a.left + a.right) / 2) - yAt(b, (b.left + b.right) / 2));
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
  /* Faint staves at the blurred end of a photo: the clear ones show where the others must run and how they bend. Each place is only
     accepted when the ink there shows five even lines along most of the width. */
  function besideNeighbours(ink, staves) {
    const { width: w, height: h } = ink, mid = l => l.slice().sort((a, b) => a - b)[l.length >> 1], cy = s => yAt(s, (s.left + s.right) / 2), wide = s => s.right - s.left;
    const top = Math.max(0, ...staves.map(s => s.score)), W = mid(staves.map(wide)), good = staves.filter(s => wide(s) > W * .93 && s.score > top * .3); if (good.length < 3) return staves;
    const line = f => { let n = 0, X = 0, Y = 0, XX = 0, XY = 0; for (const s of good) { const x = cy(s), y = f(s); n++; X += x; Y += y; XX += x * x; XY += x * y; } const k = (n * XY - X * Y) / Math.max(1, n * XX - X * X), m = (Y - k * X) / n; return y => m + k * y; };
    const L = line(s => s.left), R = line(s => s.right), Z = line(s => sAt(s, (s.left + s.right) / 2)), out = staves.slice(), step = 24, pitch = mid(good.slice(1).map((s, i) => (cy(s) - cy(good[i])) / Z((cy(s) + cy(good[i])) / 2)).filter(v => v > 6)) || 12;
    // the bend of a staff: how far it leaves the straight line between its ends
    const bend = s => { const a = yAt(s, s.left), b = yAt(s, s.right); return t => yAt(s, s.left + t * wide(s)) - a - (b - a) * t; }, tilt = s => yAt(s, s.right) - yAt(s, s.left);
    function look(y0, reach) {
      const z = Z(y0), l = L(y0), r = R(y0), near = good.slice().sort((a, b) => Math.abs(cy(a) - y0) - Math.abs(cy(b) - y0)).slice(0, 2), b = bend(near[0]), n = Math.round((r - l) / step); if (!(z > 5) || n < 12 || y0 < 3 * z || y0 > h - 3 * z) return null;
      const b2 = near[1] && cy(near[1]) !== cy(near[0]) ? bend(near[1]) : b, far = near[1] && cy(near[1]) !== cy(near[0]) ? (y0 - cy(near[0])) / (cy(near[0]) - cy(near[1])) : 0, B = t => b(t) + clamp(far, 0, 1.6) * (b(t) - b2(t)), T0 = tilt(near[0]) + (near[1] ? clamp(far, 0, 1.6) * (tilt(near[0]) - tilt(near[1])) : 0);
      const span = Math.ceil(reach + 3 * z), cols = []; for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = l + t * (r - l), x0 = Math.round(x - step / 2), d = 1 / n, k = (B(Math.min(1, t + d)) - B(Math.max(0, t - d)) + T0 * 2 * d) / (2 * d * (r - l)), p = profile(ink, x0, x0 + step, k), res = new Float32Array(2 * span + 1), base = y0 + B(t) - B(.5); for (let o = -span; o <= span; o++) res[o + span] = clamp(Math.max(comb(p, base + o, z), comb(p, base + o, z * 1.04), comb(p, base + o, z * .96)), -.05, .14); cols.push({ t, x, x0, k, res, base }); }
      let best = null; const at = (c, o) => { const i = Math.round(o) + span; return i >= 0 && i < c.res.length ? c.res[i] : -.05; };
      for (let o = -reach; o <= reach; o += 1) for (let q = -1.6 * z; q <= 1.6 * z; q += z * .16) for (let u = -.3; u <= .31; u += .15) { let v = 0; for (const c of cols) v += at(c, o + (T0 + q) * (c.t - .5) + u * (B(c.t) - B(.5))); v = v / n - Math.abs(q) / z * .002; if (!best || v > best.v) best = { v, o, q, u }; }
      const y = c => c.base + best.o + (T0 + best.q) * (c.t - .5) + best.u * (B(c.t) - B(.5)), v = c => at(c, y(c) - c.base); let a = 0, e = n - 1; while (a < n - 3 && (v(cols[a]) < .02 || v(cols[a + 1]) < .02)) a++; while (e > a + 3 && (v(cols[e]) < .02 || v(cols[e - 1]) < .02)) e--;
      if (e > n * .85 || y0 < cy(good[good.length - 1])) e = n - 1; if (a < n * .06) a = 0; // blur at the edge of the picture, not the end of the staff
      const part = cols.slice(a, e + 1), yes = part.filter(c => v(c) > .015).length / part.length; if (part.length < n * .6 || yes < .66 || best.v < .022) return null;
      const st = refine(ink, part.map(c => ({ i: c.x0 / step, y: y(c), s: z, v: Math.max(.01, v(c)), k: c.k })), step); if (!st || st.score < near[0].score * .3 || part.some(c => y(c) < 2.2 * z || y(c) > h - 2.2 * z)) return null; st.left = Math.min(st.left, Math.max(0, a ? part[0].x : l)); st.right = Math.max(st.right, Math.min(w, e < n - 1 ? part[part.length - 1].x : r)); st.guided = true; return st;
    }
    const free = (st, skip) => !out.some(o => o !== skip && Math.abs(cy(o) - cy(st)) < 4.5 * Z(cy(st)));
    for (const s of staves) { const y = yAt(s, (L(cy(s)) + R(cy(s))) / 2); if (wide(s) > (R(y) - L(y)) * .9) continue; // a piece of a staff
      const mids = (s.left + s.right) / 2, st = look(cy(s) + (cy(good[0]) !== cy(s) ? 0 : 0), 3 * Z(cy(s))); if (st && wide(st) > wide(s) * 1.12 && Math.abs(yAt(st, mids) - cy(s)) < 1.2 * Z(cy(s)) && free(st, s)) out[out.indexOf(s)] = st; }
    const sorted = () => out.sort((a, b) => cy(a) - cy(b));
    for (let k = 0, l = sorted(); k + 1 < l.length && k < 40; k++) { const a = cy(l[k]), b = cy(l[k + 1]), d = pitch * Z((a + b) / 2); if (b - a > d * 1.6) { const st = look(a + (b - a) / Math.round((b - a) / d), d * .3); if (st && free(st)) { out.push(st); l = sorted(); } } }
    for (const dir of [-1, 1]) for (let k = 0; k < 6; k++) { const l = sorted(), e = dir < 0 ? cy(l[0]) : cy(l[l.length - 1]), st = look(e + dir * pitch * Z(e), pitch * Z(e) * .3); if (!st || !free(st)) break; out.push(st); }
    return sorted();
  }
  /* The staff as a straight picture. map(u, v) leads from strip pixels back to the working page. */
  function strip(ink, st, form = STRIP) {
    const { data: d, width: w, height: h } = ink, S = form.space, H = form.height, xs = [];
    let x = st.left - form.margin * sAt(st, st.left); const end = st.right + form.margin * sAt(st, st.right);
    while (x < end) { xs.push(x); x += sAt(st, x) / S; }
    const W = Math.ceil(xs.length / 16) * 16, out = new Float32Array(W * H), hist = new Uint32Array(256);
    // across the staff goes at right angles to the staff as a whole: on a bent page the lines rise and fall, the bar lines stay upright
    const lean = (yAt(st, st.right) - yAt(st, st.left)) / Math.max(1, st.right - st.left), cols = xs.map(x => [x, yAt(st, x), sAt(st, x) / S, lean]);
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
  /* The same staff one line lower (1) or higher (-1). */
  const shifted = (st, by) => Object.assign({}, st, { y: Array.from(st.y, (y, i) => y + by * st.s[Math.min(i, st.s.length - 1)]) });
  /* From a picture to its strips. scale leads from working pixels to picture pixels. */
  function analyse(img, opt = {}) {
    const g = grayOf(img), m = opt.space ? { space: opt.space, strength: 1 } : staffSpace(g), f = SPACE / m.space;
    if (!(m.strength > .04)) return { staves: [], space: m.space, strength: m.strength, scale: 1, ink: null };
    let ink = inkMap(resize(g, g.width * f, g.height * f), SPACE * 4), staves = findStaves(ink), scale = 1 / f;
    // seen at an angle, far staves are smaller than near ones: look again at other sizes and keep the best of all
    const top = Math.max(0, ...staves.map(t => t.score)), l = staves.filter(t => t.score > top * .5).map(t => sAt(t, (t.left + t.right) / 2)).sort((a, b) => a - b), bent = !opt.single && (m.strength < 1 || !l.length || l[l.length - 1] / l[0] > 1.09);
    if (bent) {
      const at = (st, k) => ({ x0: st.x0 * k, step: st.step * k, y: st.y.map(v => v * k), s: st.s.map(v => v * k), left: st.left * k, right: st.right * k, score: st.score }), K = 1.4, all = staves.map(t => at(t, K));
      for (const k of [K, .77]) { const i2 = inkMap(resize(g, g.width * f * k, g.height * f * k), SPACE * 4); for (const t of findStaves(i2)) all.push(at(t, K / k)); if (k === K) ink = i2; }
      staves = apart(all); scale = 1 / (f * K);
    }
    if (m.strength <= .25) staves = staves.filter(t => t.score > .12 && t.right - t.left > 20 * sAt(t, t.left)); // little on the page speaks for music: only clear staves count
    if (!opt.single) staves = besideNeighbours(ink, staves);
    return { ink, staves, space: m.space, strength: m.strength, scale };
  }
  return { SPACE, STRIP, grayOf, resize, inkMap, profile, comb, staffSpace, findStaves, strip, shifted, analyse, yAt, sAt, boxBlur };
});
