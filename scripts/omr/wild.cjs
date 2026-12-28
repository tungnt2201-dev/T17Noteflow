// Training music: every symbol the recogniser knows, in random but well-formed bars, with settings that vary from page to page.
"use strict";
const { rng } = require("./songs.cjs");
const NAMES = "CDEFGAB".split("");
const KEYS = ["C", "G", "D", "A", "E", "B", "F#", "F", "Bb", "Eb", "Ab", "Db", "Gb", "C#", "Cb"];
function wild(seed) {
  const R = rng(seed + 100000), r = (a, b) => a + R() * (b - a), int = (a, b) => Math.floor(r(a, b + 1)), P = p => R() < p, one = l => l[Math.floor(R() * l.length)];
  const time = one(["4/4", "4/4", "4/4", "3/4", "3/4", "2/4", "6/8", "6/8", "C", "C|", "2/2", "3/8", "9/8", "12/8", "5/4", "3/2", "7/8", "5/8", "6/4", "C", "C|"]);
  let t = time; const capOf = s => s === "C" ? 4 : s === "C|" ? 4 : +s.split("/")[0] * 4 / +s.split("/")[1], comp = s => /^(6|9|12|3)\/8$/.test(s);
  const st = { acc: one([0, .05, .1, .3]), rest: one([.03, .1, .25]), slur: one([0, 0, .1, .25]), tie: one([0, .05, .12]), art: one([0, 0, .1, .4]), dyn: one([0, .1, .4]), trip: one([0, 0, .08, .25]),
    fast: one([.1, .3, .6]), slow: one([.05, .2, .5]), dot: one([.05, .15, .3]), grace: one([0, 0, .06]), leap: one([.1, .3, .6]), text: one([0, .1, .3]), rep: one([0, .15]), chg: one([0, 0, .1]), xs: one([0, .1]) };
  if (seed % 10000 >= 5000) { st.slow = one([1, 2, 3]); st.fast = one([.02, .1, .2]); st.trip *= .3; st.rest = one([.05, .15, .35]); st.grace = 0; }   // half of the pages are songs and slow pieces
  const center = one([30, 32, 34, 34, 36, 39]), spread = one([4, 6, 9]), lo = 26, hi = 49; // diatonic: 28 = C4, G3..C7
  let p = center;
  const pitch = () => { let d = P(st.leap) ? int(2, 7) * (P(.5) ? 1 : -1) : one([-1, 1, 1, -1, 0, 2, -2]); if (p + d > center + spread) d = -Math.abs(d); if (p + d < center - spread) d = Math.abs(d); p = Math.max(lo, Math.min(hi, p + d)); return p; };
  const note = (d, o = {}) => {
    const q = pitch(), n = NAMES[q % 7], acc = P(st.acc) ? one(["#", "b", "n", "n", "#", "b", P(.3) ? "##" : "#", P(.3) ? "bb" : "b"]) : "";
    let a = ""; if (!o.tup && P(st.art)) a = one([".", ".", ".", ">", ">", "=", "^", "fer", "tr", ".>"]);
    const g = !o.tup && P(st.grace) ? `{${one(["0.5", "0.5", "0.25"])}${NAMES[(q + 1) % 7]}${Math.floor((q + 1) / 7)}${P(.3) ? "-0.25" + NAMES[(q + 2) % 7] + Math.floor((q + 2) / 7) : ""}}` : "";
    return `${g}${d === 1 ? "" : d}${n}${acc}${Math.floor(q / 7)}${a}`;
  };
  const cell = left => { // -> [text, beats]
    const c = comp(t), v = R();
    if (P(st.trip) && left >= 1) { if (left >= 2 && P(.25)) return [[1, 1, 1].map(d => note(d, { tup: 1 })).join("_"), 2]; const m = P(.12) ? one([5, 6]) : 3, d = m === 3 ? .5 : .25; return [Array(m).fill(0).map(() => P(.08) ? `${d}R` : note(d, { tup: 1 })).join("_"), 1]; }
    if (c && left >= 1.5) {
      if (v < st.fast * .6) return [Array(6).fill(0).map(() => note(.25)).join(" "), 1.5];
      if (v < st.fast) return [[.75, .25, .5].map(d => note(d)).join(" "), 1.5];
      if (v < .75) return [[.5, .5, .5].map(d => note(d)).join(" "), 1.5];
      if (v < .9) return [note(1) + " " + note(.5), 1.5];
      return [note(1.5), 1.5];
    }
    const opts = [];
    const add = (w, d) => { if (d.reduce((a, b) => a + b, 0) <= left + 1e-9) opts.push([w, d]); };
    add(2, [1]); add(2, [.5, .5]); add(.6, [.5]); add(st.slow * 3, [2]); add(st.slow * 1.5, [4]); add(st.slow * 2, [3]); add(st.dot * 5, [1.5, .5]); add(st.dot * 5, [.75, .25]); add(st.dot, [.25, .75]);
    add(st.fast * 5, [.25, .25, .25, .25]); add(st.fast * 2, [.5, .25, .25]); add(st.fast * 2, [.25, .25, .5]); add(st.fast, [.25, .5, .25]); add(st.fast * .5, [.25]); add(st.fast * st.xs * 8, Array(8).fill(.125)); add(st.fast * st.xs * 5, [.5, .125, .125, .125, .125]); add(st.fast * .5, [.375, .125, .5]); add(.3, [.5, 1, .5]); add(st.dot * .4, [1.75, .25]);
    if (!opts.length) return [`${left}R`, left];
    let k = R() * opts.reduce((a, x) => a + x[0], 0), o = opts[0]; for (const x of opts) if ((k -= x[0]) <= 0) { o = x; break; }
    return [o[1].map(d => P(st.rest * (o[1].length > 3 ? .3 : 1)) ? `${d}R` : note(d)).join(" "), o[1].reduce((a, b) => a + b, 0)];
  };
  const bars = [], nb = int(20, 40); let open = false; const volta = P(.5);
  for (let b = 0; b < nb; b++) {
    let s = "";
    if (b && P(st.chg)) s += `@key=${one(KEYS)} `;
    if (b && P(st.chg)) { t = one(["4/4", "3/4", "2/4", "6/8", "C", "3/8"]); s += `@time=${t} `; }
    const cap = capOf(t); let left = cap;
    if (P(.04)) { s += `${cap}R `; left = 0; }
    while (left > 1e-6) { const [x, d] = cell(left); s += x + " "; left -= d; }
    if (P(st.dyn)) s = s.replace(/^((?:@\w+=\S+ )*)/, `$1@${one(["p", "p", "f", "f", "mf", "mp", "pp", "ff"])} `);
    if (P(st.dyn * .4)) s = "@cresc( " + s + "@) ";
    if (P(st.text)) s = `@text "${one(["dolce", "a tempo", "espr.", "legato", "simile", "A", "B", "solo", "rit.", "poco a poco"])}" ` + s;
    if (P(.03)) s += "' ";
    bars.push(s.trim());
  }
  // slurs over 2 to 6 notes, ties between equal neighbours
  const toks = bars.map(b => b.split(" "));
  const flat = []; toks.forEach((b, i) => b.forEach((x, j) => { if (/^[\d.]*(\{|[A-G])/.test(x) || x[0] === "{") flat.push([i, j]); }));
  for (let k = 0; k < flat.length - 1; k++) {
    const [i, j] = flat[k];
    if (P(st.slur)) { const e = Math.min(flat.length - 1, k + int(1, 6)); const [i2, j2] = flat[e]; toks[i][j] = "(" + toks[i][j]; toks[i2][j2] += ")"; k = e; }
    else if (P(st.tie)) { const [i2, j2] = flat[k + 1], a = toks[i][j], m = a.match(/^([\d.]*)([A-G](?:##|#|bb|b|n)?)(\d)$/), n = toks[i2][j2].match(/^([\d.]*)([A-G](?:##|#|bb|b|n)?)(\d)$/); if (m && n) { toks[i][j] += "~"; toks[i2][j2] = `${n[1]}${m[2]}${m[3]}`; } }
  }
  let out = "", second = false;
  toks.forEach((b, i) => {
    let s = b.join(" ");
    let end = "|"; if (second) { s = "[2 " + s; second = false; }
     if (P(st.rep)) { if (!open && i > 0) { if (/ \| $/.test(out)) { out = out.slice(0, -2) + "|: "; open = true; } } else if (open) { end = ":|"; open = false; if (volta && i < toks.length - 1) { s = "[1 " + s; second = true; } } } else if (P(.03)) end = "||";
    out += s + ` ${end} `;
  });
  return { text: `Key=${one(KEYS.slice(0, 13))}\nTime=${time}\nTempo=${int(50, 180)}\nClef=${P(.06) ? "bass" : "treble"}\n| ` + out, seed, R };
}
module.exports = { wild };
