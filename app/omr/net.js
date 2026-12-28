/* T17 Classic OMR, step 2: the small network that names the symbols on one straightened staff.
   Runs on this device only, with WebAssembly SIMD where the browser has it and with plain JavaScript everywhere else (same results). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./kernels.js"), require("./model.js"));
  else root.NFOmrNet = factory(root.NFOmrKernels, root.NFOmrModel);
})(typeof self !== "undefined" ? self : this, function (KERNELS, MODEL) {
  "use strict";
  const SYM = ["head", "half", "whole", "grace", "#", "b", "n", "##", "bb", "k#", "kb", "kn", "r1", "r2", "r4", "r8", "r16", "r32", "clefG", "clefF",
    "t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "tC", "tcut", "bar", "dbl", "final", "rstart", "rend", "rboth",
    "tup3", "tup5", "tup6", "tup7", "p", "pp", "mp", "mf", "f", "ff", "breath", "volta1", "volta2"];
  const SPLIT = [4, 3, 6, 1, 6, 2, 3];
  const bytes = b64 => { if (typeof atob === "function") { const s = atob(b64), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; } return new Uint8Array(Buffer.from(b64, "base64")); };
  const six = v => v > 0 ? v < 6 ? v : 6 : 0;

  /* The same loops as kernels.c, for engines without SIMD. H is the shared heap, the rest are float offsets. */
  const plain = H => ({
    pw(x, y, n, ci, co, w, b, relu) {
      for (let o = 0; o < co; o += 8, w += ci * 8, b += 8) for (let i = 0; i < n; i++) {
        let a0 = H[b], a1 = H[b + 1], a2 = H[b + 2], a3 = H[b + 3], a4 = H[b + 4], a5 = H[b + 5], a6 = H[b + 6], a7 = H[b + 7], k = w, p = x + i * ci;
        for (let c = 0; c < ci; c++, k += 8) { const s = H[p + c]; if (s === 0) continue; a0 += s * H[k]; a1 += s * H[k + 1]; a2 += s * H[k + 2]; a3 += s * H[k + 3]; a4 += s * H[k + 4]; a5 += s * H[k + 5]; a6 += s * H[k + 6]; a7 += s * H[k + 7]; }
        const z = y + i * co + o;
        if (relu) { H[z] = six(a0); H[z + 1] = six(a1); H[z + 2] = six(a2); H[z + 3] = six(a3); H[z + 4] = six(a4); H[z + 5] = six(a5); H[z + 6] = six(a6); H[z + 7] = six(a7); }
        else { H[z] = a0; H[z + 1] = a1; H[z + 2] = a2; H[z + 3] = a3; H[z + 4] = a4; H[z + 5] = a5; H[z + 6] = a6; H[z + 7] = a7; }
      }
    },
    dw(x, y, w, h, c, k, s, f) {
      const r = k >> 1, w2 = Math.ceil(w / s), h2 = Math.ceil(h / s); H.fill(0, y, y + w2 * h2 * c);
      for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) { const z = y + (j * w2 + i) * c;
        for (let v = 0; v < k; v++) { const yy = j * s + v - r; if (yy < 0 || yy >= h) continue; for (let u = 0; u < k; u++) { const xx = i * s + u - r; if (xx < 0 || xx >= w) continue; const p = x + (yy * w + xx) * c, g = f + (v * k + u) * c; for (let q = 0; q < c; q++) H[z + q] += H[p + q] * H[g + q]; } } }
    },
    first(x, y, w, h, co, k, f, b) {
      const r = k >> 1, w2 = w / 2, h2 = h / 2;
      for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) { const z = y + (j * w2 + i) * co; for (let q = 0; q < co; q++) H[z + q] = H[b + q];
        for (let v = 0; v < k; v++) { const yy = j * 2 + v - r; if (yy < 0 || yy >= h) continue; for (let u = 0; u < k; u++) { const xx = i * 2 + u - r; if (xx < 0 || xx >= w) continue; const s = H[x + yy * w + xx], g = f + (v * k + u) * co; if (s !== 0) for (let q = 0; q < co; q++) H[z + q] += s * H[g + q]; } }
        for (let q = 0; q < co; q++) H[z + q] = six(H[z + q]); }
    },
    add(y, x, n) { for (let i = 0; i < n; i++) H[y + i] += H[x + i]; },
    up(y, x, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const z = y + (j * w + i) * c, p = x + ((j >> 1) * (w >> 1) + (i >> 1)) * c; for (let q = 0; q < c; q++) H[z + q] += H[p + q]; } }
  });

  /* Weights: every tensor is int8 with one scale per output channel. */
  function unpack(model) {
    const raw = bytes(model.data), dv = new DataView(raw.buffer, raw.byteOffset), out = {}; let o = 0;
    for (const [name, kind, a, b, k] of model.tensors) { // kind: first | dw | pw | att; a in, b out, k size
      const n = b, per = kind === "dw" || kind === "first" ? k * k : a, w = new Float32Array(kind === "pw" ? Math.ceil(b / 8) * 8 * a : per * b), bias = new Float32Array(Math.ceil(b / 8) * 8);
      for (let c = 0; c < n; c++) { const s = dv.getFloat32(o, true); if (kind !== "dw") bias[c] = dv.getFloat32(o + 4, true); o += kind === "dw" ? 4 : 8;
        for (let i = 0; i < per; i++) { const v = dv.getInt8(o++) * s; if (kind === "pw") w[(c >> 3) * a * 8 + i * 8 + (c & 7)] = v; else w[i * b + c] = v; } }
      out[name] = { kind, a, b, k, w, bias };
    }
    return out;
  }
  function simd() { try { return typeof WebAssembly === "object" && WebAssembly.validate(bytes(KERNELS)); } catch (e) { return false; } }

  function create(opt = {}) {
    const T = unpack(opt.model || MODEL), useWasm = opt.wasm !== false && simd(), at = {}; let size = 4, mem = null, H = null, K = null, base;
    for (const n in T) { if (T[n].kind === "att") continue; at[n] = [size, size + T[n].w.length]; size += T[n].w.length + T[n].bias.length; } base = size;
    const ensure = floats => {
      if (H && H.length >= floats) return;
      if (useWasm) { const pages = Math.ceil(floats * 4 / 65536) + 1; if (!mem) { mem = new WebAssembly.Memory({ initial: pages }); const e = new WebAssembly.Instance(new WebAssembly.Module(bytes(KERNELS)), { env: { memory: mem } }).exports; K = {}; for (const f of ["pw", "dw", "first", "add", "up"]) { const n = { pw: 0b1100011, dw: 0b10000011, first: 0b11000011, add: 0b11, up: 0b11 }[f]; K[f] = (...a) => e[f](...a.map((v, i) => n >> i & 1 ? v * 4 : v)); } } else mem.grow(pages - mem.buffer.byteLength / 65536); H = new Float32Array(mem.buffer); }
      else { H = new Float32Array(floats); K = plain(H); }
      for (const n in at) { H.set(T[n].w, at[n][0]); H.set(T[n].bias, at[n][1]); }
    };
    function run(img, o = {}) { // {data: Float32Array 0..1.2, width, height}: width and height are multiples of 16
      const W = img.width, h = img.height, px = W * h / 4, need = base + W * h + px * (16 + 24 * 3 + 32 + 56) + px / 4 * 40 * 5 + px / 16 * 72 * 6 + px / 64 * 112 * 6 + 64; ensure(need);
      let top = base; const get = n => { const r = top; top += n; return r; }, w = [W / 2, W / 4, W / 8, W / 16], q = [h / 2, h / 4, h / 8, h / 16], tmp = get(px * 24 + 8);
      const DS = (name, x, l, st) => { const a = T[name + ".a"], b = T[name + ".b"], l2 = st === 2 ? l + 1 : l, n = w[l2] * q[l2], y = get(n * b.b); K.dw(x, tmp, w[l], q[l], a.b, a.k, st || 1, at[name + ".a"][0]); K.pw(tmp, y, n, b.a, b.b, at[name + ".b"][0], at[name + ".b"][1], 1); if (b.a === b.b && st !== 2) K.add(y, x, n * b.b); return y; };
      const PW = (name, x, l, relu = 1) => { const b = T[name], co = Math.ceil(b.b / 8) * 8, n = w[l] * q[l], y = get(n * co); K.pw(x, y, n, b.a, co, at[name][0], at[name][1], relu); return y; };
      const inp = get(W * h); H.set(img.data, inp); const f = T["e0.0"], s0 = get(px * f.b); K.first(inp, s0, W, h, f.b, f.k, at["e0.0"][0], at["e0.0"][1]);
      const x0 = DS("e0.1", s0, 0), x1 = DS("e1.1", DS("e1.0", x0, 0, 2), 1), x2 = DS("e2.2", DS("e2.1", DS("e2.0", x1, 1, 2), 2), 2), x3 = DS("e3.3", DS("e3.2", DS("e3.1", DS("e3.0", x2, 2, 2), 3), 3), 3);
      const merge = (l, u, d, x, below, lev) => { const y = PW(l, x, lev), z = PW(u, below, lev + 1); K.up(y, z, w[lev], q[lev], T[l].b); return DS(d, y, lev); };
      const y2 = merge("l2", "u2", "d2", x2, x3, 2), y1 = merge("l1", "u1", "d1", x1, y2, 1), y0 = merge("l0", "u0", "d0", x0, y1, 0), heat = PW("heat", y0, 0, 0);
      if (o.probe) return o.probe.map(([y, x]) => ({ heat: Array.from(H.subarray(heat + (y * w[0] + x) * 56, heat + (y * w[0] + x) * 56 + SYM.length)), att: attributes([[y0, 0, "p0"], [y1, 1, "p1"], [y2, 2, "p2"], [x3, 3, "p3"]], x, y, w) })); // for the tests
      return peaks(heat, [[y0, 0, "p0"], [y1, 1, "p1"], [y2, 2, "p2"], [x3, 3, "p3"]], w, q, o.threshold || .2);
    }
    function peaks(heat, feats, w, q, thr) {
      const W = w[0], Hh = q[0], C = 56, lim = Math.log(thr / (1 - thr)), out = [], sg = v => 1 / (1 + Math.exp(-v));
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const o = heat + (y * W + x) * C;
        for (let c = 0; c < SYM.length; c++) { const v = H[o + c]; if (v < lim) continue; let top = true;
          for (let j = -2; j <= 2 && top; j++) for (let i = -2; i <= 2; i++) { if ((!i && !j) || y + j < 0 || y + j >= Hh || x + i < 0 || x + i >= W) continue; const n = H[o + (j * W + i) * C + c]; if (n > v || (n === v && (j < 0 || (j === 0 && i < 0)))) { top = false; break; } }
          if (!top) continue;
          // centre of gravity of the 3 x 3 around the top: finer than the grid
          let sx = 0, sy = 0, sw = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (y + j >= 0 && y + j < Hh && x + i >= 0 && x + i < W) { const p = sg(H[o + (j * W + i) * C + c]); sx += p * i; sy += p * j; sw += p; }
          const r = { k: SYM[c], p: sg(v), u: (x + sx / sw + .5) * 2, v: (y + sy / sw + .5) * 2 }; if (c < 4 || (c > 11 && c < 18)) r.a = attributes(feats, x, y, w); out.push(r); } }
      return out;
    }
    function attributes(feats, x, y, w) {
      const h = new Float64Array(T.att.a);
      for (const [f, l, n] of feats) { const t = T[n], o = f + ((y >> l) * w[l] + (x >> l)) * t.a; for (let j = 0; j < t.b; j++) { let v = t.bias[j]; for (let i = 0; i < t.a; i++) v += H[o + i] * t.w[i * t.b + j]; h[j] += v; } }
      const t = T.att, r = new Array(t.b); for (let j = 0; j < t.b; j++) { let v = t.bias[j]; for (let i = 0; i < t.a; i++) v += six(h[i]) * t.w[i * t.b + j]; r[j] = v; }
      const res = []; let o = 0; SPLIT.forEach((n, i) => { const s = r.slice(o, o + n); o += n; if (i < 3) { const m = Math.max(...s), e = s.map(v => Math.exp(v - m)), z = e.reduce((a, b) => a + b, 0); res.push(e.map(v => v / z)); } else res.push(s.map(v => 1 / (1 + Math.exp(-v)))); });
      return { flags: res[0], dots: res[1], acc: res[2], line: res[3][0], art: res[4], arc: res[5], tup: res[6] };
    }
    return { run, backend: useWasm ? "wasm-simd" : "js", free() { H = K = mem = null; } };
  }
  return { SYM, create, simd };
});
