/* The optional reader ("Engine C"): runs a small note-reading network that the person installs from a file on this device.
   Nothing is downloaded and nothing is sent. The app reads music without it. Finding and straightening the staves stays the work of staff.js,
   and marks around the notes (articulation, slurs, dynamics) stay the work of the built-in reader. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./kernels.js"), require("../score/score-model.js"));
  else root.NFSmartOmr = factory(root.NFOmrKernels, root.NoteFlowScore);
})(typeof self !== "undefined" ? self : this, function (KERNELS, Score) {
  "use strict";
  const { ticksOf } = Score, FORM = { space: 160 / 14, height: 160, margin: 2 }, W = 1600, STEPS = 200, D = 256;
  /* The only files this version accepts: SHA-256 of the whole file. A file that is not on the list is never opened. */
  const KNOWN = { "72f3412d16d76277ed171d640e5a0f651812525d00c66ae062b3b996f7270c09": "sheet-music-scanner 1.0" };

  function sha256(data) {
    const K = [], H = []; { const f = x => (x - Math.floor(x)) * 4294967296 | 0; for (let n = 2; K.length < 64; n++) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H.length < 8) H.push(f(Math.sqrt(n))); K.push(f(Math.cbrt(n))); } } }
    const n = data.length, w = new Int32Array(64), tail = new Uint8Array((n % 64 < 56 ? 64 : 128)), rest = n - n % 64; tail.set(data.subarray(rest)); tail[n % 64] = 128; const tv = new DataView(tail.buffer); tv.setUint32(tail.length - 8, Math.floor(n / 536870912)); tv.setUint32(tail.length - 4, n * 8 >>> 0);
    const eat = (b, o) => { for (let i = 0; i < 16; i++, o += 4) w[i] = b[o] << 24 | b[o + 1] << 16 | b[o + 2] << 8 | b[o + 3];
      for (let i = 16; i < 64; i++) { const a = w[i - 15], c = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + ((a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ a >>> 3) + ((c >>> 17 | c << 15) ^ (c >>> 19 | c << 13) ^ c >>> 10) | 0; }
      let [a, b2, c, d, e, f, g, h] = H; for (let i = 0; i < 64; i++) { const x = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + w[i] | 0, y = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b2 ^ a & c ^ b2 & c) | 0; h = g; g = f; f = e; e = d + x | 0; d = c; c = b2; b2 = a; a = x + y | 0; }
      [a, b2, c, d, e, f, g, h].forEach((v, i) => { H[i] = H[i] + v | 0; }); };
    for (let o = 0; o < rest; o += 64) eat(data, o); for (let o = 0; o < tail.length; o += 64) eat(tail, o); return H.map(v => (v >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const raw = b64 => { if (typeof atob === "function") { const s = atob(b64), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; } return new Uint8Array(Buffer.from(b64, "base64")); };
  const supported = () => { try { return typeof WebAssembly === "object" && WebAssembly.validate(raw(KERNELS)); } catch (e) { return false; } };
  /* Checks the file before anything in it is used. */
  function check(data) { const sum = sha256(data); if (!Object.prototype.hasOwnProperty.call(KNOWN, sum)) { const e = new Error("unknown-model"); e.sha256 = sum; throw e; } return { sha256: sum, name: KNOWN[sum], size: data.length }; }

  function create(data, { trusted = false } = {}) {
    if (!trusted) check(data);
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), hl = dv.getUint32(8, true), info = JSON.parse(new TextDecoder().decode(data.subarray(12, 12 + hl))), T = {}; let o = 12 + hl, size = 4;
    for (const t of info.tensors) { // [name, "w", in, out, rows, columns] or [name, "f", length]
      if (t[1] === "f") { T[t[0]] = { at: size, from: o, n: t[2] }; o += t[2] * 4; size += t[2]; continue; }
      const [name, , a, b, kh, kw] = t, per = a * kh * kw, co = Math.ceil(b / 8) * 8; T[name] = { at: size, bias: size + co * per, from: o, a, b, co, kh, kw, per }; o += b * 8 + b * per; size += co * per + co; }
    if (o !== data.length) throw new Error("bad-model");
    const base = size, need = base + 40 * 800 * 2 * 64 + 40 * 800 * 33 + 200 * 1536 * 3 + 200 * 9 * 256 + 4e5 + 160 * 1600, mem = new WebAssembly.Memory({ initial: Math.ceil(need * 4 / 65536) + 1 }), H = new Float32Array(mem.buffer), ker = new WebAssembly.Instance(new WebAssembly.Module(raw(KERNELS)), { env: { memory: mem } }).exports;
    for (const k in T) { const t = T[k]; if (t.n) { for (let i = 0; i < t.n; i++) H[t.at + i] = dv.getFloat32(t.from + i * 4, true); continue; }
      const w0 = t.from + t.b * 8; for (let c = 0; c < t.b; c++) { const s = dv.getFloat32(t.from + c * 4, true); H[t.bias + c] = dv.getFloat32(t.from + t.b * 4 + c * 4, true); let q = w0 + c * t.per; const z = t.at + (c >> 3) * t.per * 8 + (c & 7); for (let i = 0; i < t.per; i++) H[z + i * 8] = dv.getInt8(q++) * s; } }
    let top = base; const get = n => { const r = top; top += n + 3 & ~3; if (top > H.length) throw new Error("model-memory"); return r; };
    const mul = (x, y, n, t) => ker.pw(x * 4, y * 4, n, t.per, t.co, t.at * 4, t.bias * 4, 0);
    const silu = (y, n) => { for (let i = y; i < y + n; i++) { const v = H[i]; H[i] = v / (1 + Math.exp(-v)); } };
    // exact GELU, with a close fit of the error function (error below 2e-7)
    const gelu = (y, n) => { for (let i = y; i < y + n; i++) { const v = H[i], x = Math.abs(v) * Math.SQRT1_2, t = 1 / (1 + .5 * x), e = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277))))))))); H[i] = v * (v >= 0 ? 1 - e / 2 : e / 2); } };
    const norm = (x, y, w, b) => { for (let r = 0; r < STEPS; r++) { let m = 0, s = 0; const p = x + r * D, z = y + r * D; for (let i = 0; i < D; i++) m += H[p + i]; m /= D; for (let i = 0; i < D; i++) { const d = H[p + i] - m; s += d * d; } s = 1 / Math.sqrt(s / D + 1e-5); for (let i = 0; i < D; i++) H[z + i] = (H[p + i] - m) * s * H[w.at + i] + H[b.at + i]; } };
    /* 3 x 3 filters: the nine neighbours of every place are laid side by side, then multiplied */
    function conv(x, w, h, t, sy, sx) {
      const w2 = Math.ceil(w / sx), h2 = Math.ceil(h / sy), c = t.a, y = get(w2 * h2 * t.co), keep = top, line = get(w2 * t.per);
      for (let j = 0; j < h2; j++) {
        for (let v = 0; v < 3; v++) { const yy = j * sy + v - 1, dead = yy < 0 || yy >= h, row = x + yy * w * c;
          for (let i = 0; i < w2; i++) for (let u = 0; u < 3; u++) { const xx = i * sx + u - 1; let z = line + i * t.per + (v * 3 + u) * c; if (dead || xx < 0 || xx >= w) { for (const e = z + c; z < e;) H[z++] = 0; continue; } let p = row + xx * c; for (const e = z + c; z < e;) H[z++] = H[p++]; } }
        mul(line, y + j * w2 * t.co, w2, t);
      }
      top = keep; silu(y, w2 * h2 * t.co); return y;
    }
    /* One straightened staff, W x 160, paper near +1 and ink near -1 -> what is most likely at each of the 200 steps. */
    function scores(pic) {
      top = base; let x = get(W * 160), w = W, h = 160; H.set(pic, x);
      // two buffers in turn would save memory; the largest pair is the first one, so the rest is packed behind it
      for (let k = 0; k < 5; k++) { const sx = k < 3 ? 2 : 1; const a = conv(x, w, h, T[`c${k}a`], 2, sx); w = Math.ceil(w / sx); h = Math.ceil(h / 2); const b = conv(a, w, h, T[`c${k}b`], 1, 1), n = w * h * T[`c${k}b`].co; H.copyWithin(base, b, b + n); x = base; top = base + n; }
      const f = T.fold, col = get(STEPS * f.per), y = get(STEPS * D); for (let i = 0; i < STEPS; i++) for (let v = 0; v < 5; v++) H.copyWithin(col + (i * 5 + v) * D, x + (v * STEPS + i) * D, x + (v * STEPS + i + 1) * D); mul(col, y, STEPS, f); silu(y, STEPS * D); for (let i = 0; i < STEPS * D; i++) H[y + i] += H[T.place.at + i];
      const q = get(STEPS * D), v3 = get(STEPS * 768), tmp = get(STEPS * 1024), out = get(STEPS * D), hd = 64, Q = get(STEPS * hd), K = get(STEPS * hd), V = get(STEPS * hd), A = get(STEPS * STEPS), R = get(STEPS * hd), zero = get(208); H.fill(0, zero, zero + 208);
      for (let k = 0; k < 4; k++) {
        norm(y, q, T[`n${k}1w`], T[`n${k}1b`]); mul(q, v3, STEPS, T["qkv" + k]);
        for (let g = 0; g < 4; g++) {
          for (let r = 0; r < STEPS; r++) for (let i = 0; i < hd; i++) { const p = v3 + r * 768 + g * hd + i; H[Q + r * hd + i] = H[p] / 8; H[K + (r >> 3) * hd * 8 + i * 8 + (r & 7)] = H[p + 256]; H[V + (i >> 3) * STEPS * 8 + r * 8 + (i & 7)] = H[p + 512]; }
          ker.pw(Q * 4, A * 4, STEPS, hd, STEPS, K * 4, zero * 4, 0);
          for (let r = 0; r < STEPS; r++) { const p = A + r * STEPS; let m = -1e9, s = 0; for (let i = 0; i < STEPS; i++) if (H[p + i] > m) m = H[p + i]; for (let i = 0; i < STEPS; i++) s += H[p + i] = Math.exp(H[p + i] - m); s = 1 / s; for (let i = 0; i < STEPS; i++) H[p + i] *= s; }
          ker.pw(A * 4, R * 4, STEPS, STEPS, hd, V * 4, zero * 4, 0); for (let r = 0; r < STEPS; r++) H.copyWithin(out + r * D + g * hd, R + r * hd, R + r * hd + hd);
        }
        mul(out, q, STEPS, T["o" + k]); ker.add(y * 4, q * 4, STEPS * D);
        norm(y, q, T[`n${k}2w`], T[`n${k}2b`]); mul(q, tmp, STEPS, T["f" + k]); gelu(tmp, STEPS * 1024); mul(tmp, q, STEPS, T["g" + k]); ker.add(y * 4, q * 4, STEPS * D);
      }
      norm(y, q, T.onw, T.onb); const s = get(STEPS * T.out.co); mul(q, s, STEPS, T.out); return { H, at: s, row: T.out.co, n: T.out.b };
    }
    /* From a strip of staff.js (ink 0..1.2, any width) to tokens with their place. */
    function read(strip) {
      const used = Math.min(strip.used, strip.width), k = Math.max(1, used / W), pic = new Float32Array(W * 160).fill(PAPER), w = strip.width;
      for (let v = 0; v < 160; v++) for (let u = 0; u * k < used && u < W; u++) { const a = u * k, i = a | 0, t = a - i, d = strip.data; pic[v * W + u] = PAPER - GAIN * (d[v * w + i] * (1 - t) + d[v * w + Math.min(w - 1, i + 1)] * t); }
      const s = scores(pic), out = []; let last = 0;
      for (let r = 0; r < STEPS; r++) {
        const p = s.at + r * s.row; let b = 0, sum = 0; for (let i = 1; i < s.n; i++) if (H[p + i] > H[p + b]) b = i; const m = H[p + b]; for (let i = 0; i < s.n; i++) sum += Math.exp(H[p + i] - m); const pr = 1 / sum;
        if (b && b === last) { const t = out[out.length - 1]; t.r1 = r; if (pr > t.p) { t.p = pr; t.r = r; t.alt = b > 1 && /^note|^rest/.test(t.k) ? others(p, s.n, sum, m) : null; } }
        else if (b) out.push({ k: info.tokens[b], p: pr, r, r0: r, r1: r, alt: /^note|^rest/.test(info.tokens[b]) ? others(p, s.n, sum, m) : null });
        last = b;
      }
      for (const t of out) t.u = ((t.r + .5) * 8 * k / FORM.space - FORM.margin + 1) * 10; // in the units of the built-in reader's strip
      return out;
    }
    /* What else the length of a note could be, for bars that do not add up. */
    const KIND = info.tokens.map(t => { const m = /^(?:note-[LS]-?\d+_|rest-)(\d+)(\.*)$/.exec(t); return m ? [["4", "8", "16", "32"].indexOf(m[1]), m[2].length] : null; });
    function others(p, n, sum, m) { const flags = [0, 0, 0, 0], dots = [0, 0, 0]; let all = 1e-9; for (let i = 0; i < n; i++) { const k = KIND[i]; if (!k) continue; const v = Math.exp(H[p + i] - m) / sum; all += v; if (k[0] >= 0) flags[k[0]] += v; dots[k[1]] += v; } return { flags: flags.map(v => v / all), dots: dots.map(v => v / all) }; }
    return { read, scores, info };
  }

  const TYPE = { 1: "whole", 2: "half", 4: "quarter", 8: "eighth", 16: "16th", 32: "32nd" }, ACC = { "#": 1, b: -1, n: 0, "##": 2, bb: -2 }, BAR = { barline: "bar", "barline-double": "dbl", "barline-end": "final", "repeat-start": "rstart", "repeat-end": "rend" }, SURE = .8, NEAR = 24;
  const length = s => { const m = /^(\d+)(\.*)(?::(\d+)(?:\/(\d+))?)?$/.exec(s); if (!m || !TYPE[m[1]]) return null; const a = +m[3] || 0; return { type: TYPE[m[1]], dots: m[2].length, ratio: a ? [a, +m[4] || 1 << 31 - Math.clz32(a)] : null }; };
  /* The tokens of a line in the form the built-in reader gives (decode.js, readStaff), together with what that reader saw on the same staff (`own`).
     Notes and lengths come from the tokens. Places on the picture, articulation, slurs and dynamics come from `own`. Where the two disagree the note is marked for a look. */
  function toStaff(tokens, own, strip) {
    const ev = [], bars = [], keys = [], times = [], notices = [], box = (a, b, c, d) => strip.box ? strip.box(a, b, c, d) : null; let clef = null, clefP = 0, acc = null, stack = false, trem = false, lead = 0, multi = null, last = null;
    const add = e => { ev.push(Object.assign({ reasons: [], art: [], arc: [0, 0], tup: [0, 0, 0], dots: 0 }, e)); return ev[ev.length - 1]; };
    for (const t of tokens) {
      const i = t.k.indexOf("-"), kind = i < 0 ? t.k : t.k.slice(0, i), rest = i < 0 ? "" : t.k.slice(i + 1), alt = t.alt ? { flags: t.alt.flags, dots: t.alt.dots, p: t.p } : { flags: null, dots: [1, 0, 0], p: t.p };
      if (multi && kind !== "count") { finish(multi); multi = null; }
      if (kind === "clef") { const c = /^G2/.test(rest) ? "clefG" : "clefF"; if (!clef && !ev.length) { clef = c; clefP = t.p; lead = t.u + 12; } else if (c !== clef) notices.push({ code: "clef-change", u: t.u, bbox: box(t.u - 10, 50, t.u + 14, 110) }); }
      else if (kind === "key") { keys.push({ u: t.u, end: t.u, fifths: rest === "0" ? 0 : parseInt(rest, 10) * (rest.slice(-1) === "#" ? 1 : -1), naturals: 0, p: t.p }); if (!ev.length) lead = Math.max(lead, t.u + 6); }
      else if (kind === "time") { const m = /^(\d+)\/(\d+)$/.exec(rest); times.push(m ? { u: t.u, p: t.p, beats: +m[1], unit: +m[2], symbol: null } : { u: t.u, p: t.p, beats: rest === "C" ? 4 : 2, unit: rest === "C" ? 4 : 2, symbol: rest === "C" ? "common" : "cut" }); if (!ev.length) lead = Math.max(lead, t.u + 6); }
      else if (BAR[t.k]) bars.push({ u: t.u, v: 80, k: BAR[t.k], p: t.p });
      else if (kind === "acc") { acc = { v: ACC[rest], p: t.p }; continue; }
      else if (kind === "note" || kind === "grace") {
        const c = rest.lastIndexOf("_"), l = length(rest.slice(c + 1)), pl = rest.slice(0, c), n = +pl.slice(1), pos = (pl[0] === "L" ? 2 * (n - 1) : 2 * n - 1) - 4, e = { kind: "note", u: t.u, v: 80 - pos * 5, pos, type: l ? l.type : "quarter", dots: l && kind === "note" ? l.dots : 0, grace: kind === "grace", acc: acc ? acc.v : null, conf: t.p * (acc ? acc.p : 1), alt, head: kind === "grace" ? "grace" : !l ? "head" : l.type === "whole" ? "whole" : l.type === "half" ? "half" : "head", ratio: l && l.ratio };
        if (stack && last && !last.grace) { notices.push({ code: "chord", u: last.u, bbox: box(last.u - 8, Math.min(last.v, e.v) - 6, last.u + 8, Math.max(last.v, e.v) + 6) }); if (!last.reasons.includes("chord")) last.reasons.push("chord"); if (pos > last.pos) Object.assign(last, { pos, v: e.v, acc: e.acc, conf: Math.min(last.conf, e.conf) }); }
        else { last = add(e); if (!l) last.reasons.push("duration"); if (trem) halve(last); trem = false; }
      }
      else if (kind === "rest") { const l = rest === "measure" ? { type: "whole", dots: 0 } : length(rest) || { type: "quarter", dots: 0, bad: true }; last = null; const e = add({ kind: "rest", u: t.u, v: 80, type: l.type, dots: l.dots, conf: t.p, alt, head: "r" + { whole: 1, half: 2, quarter: 4, eighth: 8, "16th": 16, "32nd": 32 }[l.type], ratio: l.ratio }); if (l.bad) e.reasons.push("rest"); }
      else if (kind === "multirest") { last = null; multi = add({ kind: "rest", u: t.u, v: 80, type: "whole", conf: t.p, alt, head: "r1", n: "" }); }
      else if (kind === "count" && multi) { multi.n += rest; multi.conf = Math.min(multi.conf, t.p); }
      else if (kind === "tie" && last) last.tie = true;
      else if (kind === "tremolo" && last) { halve(last); trem = true; notices.push({ code: "tremolo", u: last.u, bbox: box(last.u - 8, 50, last.u + 30, 110) }); }
      stack = kind === "chord"; acc = null;
    }
    if (multi) finish(multi);
    function finish(m) { const n = +m.n; if (n > 0 && n < 100) m.multi = n; else { m.multi = 1; m.unread = true; m.reasons.push("multirest"); } }
    function halve(e) { const o = Object.keys(TYPE).map(k => TYPE[k]), i = o.indexOf(e.type); if (i < o.length - 1) { e.type = o[i + 1]; e.head = "head"; } e.reasons.push("tremolo"); }
    // tuplets: notes in a row with the same ratio, one group after another
    let id = 0; for (let i = 0; i < ev.length;) { const r = ev[i].ratio; if (!r) { i++; continue; } let j = i, sum = 0, small = 1e9; const same = e => e.ratio && e.ratio[0] === r[0] && e.ratio[1] === r[1];
      for (; j < ev.length; j++) { if (ev[j].grace) continue; if (!same(ev[j]) || bars.some(b => b.u > ev[i].u && b.u < ev[j].u)) break; sum += ticksOf(ev[j].type, ev[j].dots); small = Math.min(small, ticksOf(ev[j].type)); if (sum / small === r[0] || sum / small === r[0] * 2) { j++; break; } }
      const g = { id: `s${++id}`, actual: r[0], normal: r[1] }; for (let k = i; k < j; k++) if (!ev[k].grace) ev[k].tuplet = g; i = Math.max(j, i + 1); }
    // the same notes as the built-in reader found them: in order, near by, at the same height first
    if (own) {
      const A = ev, B = own.events, n = A.length, m = B.length, C = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), cost = (a, b) => { const d = Math.abs(a.u - b.u); if (d > NEAR || a.kind !== b.kind || !!a.grace !== !!b.grace) return 9; return d / NEAR * .6 + (a.kind === "note" ? Math.min(1, Math.abs(a.pos - b.pos) * .5) : a.type === b.type ? 0 : .4); };
      for (let i = n; i >= 0; i--) for (let j = m; j >= 0; j--) if (i < n || j < m) C[i][j] = Math.min(i < n ? C[i + 1][j] + 1 : 1e9, j < m ? C[i][j + 1] + 1 : 1e9, i < n && j < m ? C[i + 1][j + 1] + cost(A[i], B[j]) : 1e9);
      for (let i = 0, j = 0; i < n || j < m;) {
        if (i < n && j < m && C[i][j] === C[i + 1][j + 1] + cost(A[i], B[j])) { const a = A[i++], b = B[j++]; a.pair = b; Object.assign(a, { u: b.u, art: b.art, arc: b.arc.slice(), dyn: b.dyn, breath: b.breath, bbox: b.bbox }); if (a.kind === "note" && a.pos !== b.pos) a.bbox = null; }
        else if (i < n && C[i][j] === C[i + 1][j] + 1) i++; else j++; }
    }
    for (const e of ev) {
      const b = e.pair; delete e.pair; delete e.ratio; if (!e.bbox) e.bbox = e.kind === "note" ? box(e.u - 8, e.v - 6, e.u + 8, e.v + 6) : box(e.u - 8, 62, e.u + 8, 98);
      const agree = b && (e.kind === "rest" || e.pos === b.pos && (e.acc == null ? null : e.acc) === (b.acc == null ? null : b.acc)) && e.type === b.type && e.dots === b.dots;
      if (e.conf < SURE && !agree || e.conf < .5) { if (!e.reasons.length) e.reasons.push(!b ? e.kind === "note" ? "head" : "rest" : e.kind === "note" && e.pos !== b.pos ? "pitch" : e.type !== b.type || e.dots !== b.dots ? "duration" : "accidental"); }
      e.agree = !!agree;
    }
    for (let i = 0; i < ev.length; i++) if (ev[i].tie) { ev[i].arc[0] = 1; const n = ev.slice(i + 1).find(e => !e.grace); if (n && n.kind === "note") { n.arc[1] = 1; } }
    ev.sort((a, b) => a.u - b.u); return { clef, clefP, events: ev, bars: bars.filter(b => b.u > lead || b.k === "rstart"), keys, times, voltas: own ? own.voltas : [], notices, end: own ? own.end : strip.used, lead, box: strip.box, reader: "smart" };
  }
  const PAPER = .75, GAIN = 1.35;
  return { create, toStaff, check, sha256, supported, FORM, KNOWN };
});
