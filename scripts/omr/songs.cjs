// Test music with known answers: public domain melodies written for this project in NoteFlow text, and random but
// playable alto sax lines. Seeds 1-999 were used while tuning the recogniser, seeds from 5000 only for the benchmark.
"use strict";
const TUNES = {
  "Ode to Joy": "Key=D major\nTime=4/4\nTempo=100\n| F4 F4 G4 A4 | A4 G4 F4 E4 | D4 D4 E4 F4 | 1.5F4 0.5E4 2E4 | F4 F4 G4 A4 | A4 G4 F4 E4 | D4 D4 E4 F4 | 1.5E4 0.5D4 2D4 | E4 E4 F4 D4 | E4 0.5F4 0.5G4 F4 D4 | E4 0.5F4 0.5G4 F4 E4 | D4 E4 2A4 | F4 F4 G4 A4 | A4 G4 F4 E4 | D4 D4 E4 F4 | 1.5E4 0.5D4 2D4 |",
  "Amazing Grace": "Key=G major\nTime=3/4\nTempo=80\n| D4 | 2G4 0.5B4 0.5G4 | 2B4 A4 | 2G4 E4 | 2D4 D4 | 2G4 0.5B4 0.5G4 | 2B4 0.5A4 0.5B4 | 3D5~ | 2D5 B4 | 2D5 0.5B4 0.5G4 | 2B4 A4 | 2G4 E4 | 2D4 D4 | 2G4 0.5B4 0.5G4 | 2B4 A4 | 3G4~ | 2G4 |",
  "Greensleeves": "Key=E minor\nTime=6/8\nTempo=70\n| 0.5E4 | G4 0.5A4 0.75B4 0.25C#5 0.5B4 | A4 0.5F4 0.75D4 0.25E4 0.5F4 | G4 0.5E4 0.75E4 0.25D#4 0.5E4 | F4 0.5D#4 B3 0.5E4 | G4 0.5A4 0.75B4 0.25C#5 0.5B4 | A4 0.5F4 0.75D4 0.25E4 0.5F4 | 0.75G4 0.25F4 0.5E4 0.75D#4 0.25C#4 0.5D#4 | 1.5E4 1.5E4 | 1.5D5 0.75D5 0.25C#5 0.5B4 | A4 0.5F4 0.75D4 0.25E4 0.5F4 | G4 0.5E4 0.75E4 0.25D#4 0.5E4 | F4 0.5D#4 B3 0.5R |",
  "Auld Lang Syne": "Key=F major\nTime=4/4\nTempo=92\n| C4 | 1.5F4 0.5F4 F4 A4 | 1.5G4 0.5F4 G4 A4 | 1.5F4 0.5F4 A4 C5 | 3D5 D5 | 1.5C5 0.5A4 A4 F4 | 1.5G4 0.5F4 G4 A4 | 1.5F4 0.5D4 D4 C4 | 3F4 D5 | 1.5C5 0.5A4 A4 F4 | 1.5G4 0.5F4 G4 D5 | 1.5C5 0.5A4 A4 C5 | 3D5 R |",
  "Jingle Bells": "Key=G major\nTime=2/4\nTempo=110\n| 0.5B4 0.5B4 B4 | 0.5B4 0.5B4 B4 | 0.5B4 0.5D5 0.75G4 0.25A4 | 2B4 | 0.5C5 0.5C5 0.75C5 0.25C5 | 0.5C5 0.5B4 0.5B4 0.25B4 0.25B4 | 0.5B4 0.5A4 0.5A4 0.5B4 | A4 D5 | 0.5B4 0.5B4 B4 | 0.5B4 0.5B4 B4 | 0.5B4 0.5D5 0.75G4 0.25A4 | 2B4 | 0.5C5 0.5C5 0.5C5 0.5C5 | 0.5C5 0.5B4 0.5B4 0.25B4 0.25B4 | 0.5D5 0.5D5 0.5C5 0.5A4 | 2G4 |",
  "Sakura": "Key=C major\nTime=4/4\nTempo=66\n| A4 A4 2B4 | A4 A4 2B4 | A4 B4 C5 B4 | A4 0.5B4 0.5A4 2F4 | E4 C4 E4 F4 | E4 0.5E4 0.5C4 2B3 | A4 A4 2B4 | A4 A4 2B4 | E4 F4 0.5B4 0.5A4 F4 | 4E4 |",
  "Minuet": "Key=G major\nTime=3/4\nTempo=116\n| D5 0.5G4 0.5A4 0.5B4 0.5C5 | D5 G4 G4 | E5 0.5C5 0.5D5 0.5E5 0.5F5 | G5 G4 G4 | C5 0.5D5 0.5C5 0.5B4 0.5A4 | B4 0.5C5 0.5B4 0.5A4 0.5G4 | F4 0.5G4 0.5A4 0.5B4 0.5G4 | 3A4 | D5 0.5G4 0.5A4 0.5B4 0.5C5 | D5 G4 G4 | E5 0.5C5 0.5D5 0.5E5 0.5F5 | G5 G4 G4 | C5 0.5D5 0.5C5 0.5B4 0.5A4 | B4 0.5C5 0.5B4 0.5A4 0.5G4 | A4 0.5B4 0.5A4 0.5G4 0.5F4 | 3G4 |"
};
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const NAMES = "CDEFGAB".split("");
const KEYS = ["C major", "G major", "D major", "A major", "E major", "F major", "Bb major", "Eb major", "Ab major", "B major"];
// rhythm cells by length in beats; weights favour what beginner and intermediate books contain
const CELLS = { 1: [["1", 8], ["0.5 0.5", 8], ["0.75 0.25", 2], ["0.25 0.25 0.25 0.25", 2], ["0.5 0.25 0.25", 2], ["0.25 0.25 0.5", 1], ["R1", 2], ["0.5 R0.5", 1], ["R0.5 0.5", 1]], 2: [["2", 6], ["1.5 0.5", 5], ["0.5 1 0.5", 1], ["R2", 1]], 3: [["3", 3]], 4: [["4", 2], ["R4", 1]], 1.5: [["1.5", 4], ["0.5 0.5 0.5", 8], ["1 0.5", 6], ["0.75 0.25 0.5", 1], ["R0.5 0.5 0.5", 1], ["0.5 0.25 0.25 0.5", 1]] };
const TRIPLET = "0.5_0.5_0.5";
/* level "basic": the P0 symbols. "rich" adds ties, slurs, articulation, dynamics, triplets and repeats. */
function random(seed, level = "basic", bars = 24) {
  const R = rng(seed), pick = (l, tot = l.reduce((a, x) => a + x[1], 0)) => { let v = R() * tot; for (const [x, w] of l) if ((v -= w) <= 0) return x; return l[0][0]; };
  const key = KEYS[R() * KEYS.length | 0], time = ["4/4", "4/4", "3/4", "2/4", "6/8"][R() * 5 | 0], rich = level === "rich";
  const cap = { "4/4": 4, "3/4": 3, "2/4": 2, "6/8": 3 }[time];
  let p = 7 * 4 + 6 + (R() * 5 | 0); const lo = 7 * 3 + 6, hi = 7 * 6 + 3; // diatonic positions B3..F6
  const step = () => { const r = R(); let d = r < .62 ? (R() < .5 ? 1 : -1) : r < .72 ? 0 : (R() < .5 ? 1 : -1) * (2 + (R() * 4 | 0)); if (p > 40) d -= 1; if (p < 30) d += 1; p = Math.max(lo, Math.min(hi, p + d)); return p; };
  const out = []; let slur = 0, tieTo = null;
  for (let b = 0; b < bars; b++) {
    const cells = []; let left = cap;
    while (left > 0) {
      let len;
      if (time === "6/8") len = left === 3 && R() < .12 ? 3 : 1.5;
      else { const ch = [1, 1, 1, 2, 2]; if (left >= 3 && time === "3/4") ch.push(3); if (left === 4) ch.push(4); len = ch[R() * ch.length | 0]; if (len > left) len = left >= 2 && R() < .4 ? 2 : 1; }
      if (rich && len === 1 && time !== "6/8" && R() < .07) cells.push(TRIPLET); else cells.push(pick(CELLS[len]));
      left -= len;
    }
    const toks = [];
    for (const c of cells) {
      const tup = c.includes("_"), parts = c.split(tup ? "_" : " ").map(x => {
        if (x[0] === "R") return x.slice(1) === "1" ? "Rq" : `${x.slice(1)}R`;
        let q = step(), acc = R() < .07 ? ["#", "b", "n"][R() * 3 | 0] : "";
        if (tieTo != null) { q = p = tieTo; acc = ""; tieTo = null; }
        const n = NAMES[q % 7] , o = Math.floor(q / 7);
        if (q === lo && acc !== "b" ) acc = acc === "#" ? "" : acc; // B3 is still on the page even if Bb3 is the lowest key
        if (/[EB]/.test(n) && acc === "#" || /[CF]/.test(n) && acc === "b") acc = "";
        return { d: x === "1" ? "" : x, n: n + acc + o, q };
      });
      parts.forEach((x, i) => { if (typeof x === "string") toks.push(x); else {
        let art = "", tail = "";
        if (rich && !tup && R() < .08) art = [".", ">", "=", "fer"][R() < .9 ? R() * 3 | 0 : 3];
        let head = "";
        if (rich && !slur && R() < .1) { head = "("; slur = 2 + (R() * 3 | 0); } else if (slur) { slur--; if (!slur) tail = ")"; }
        toks.push((i && tup ? "_" : "") + head + x.d + x.n + art + tail);
      } });
    }
    let bar = toks.join(" ").replace(/ _/g, "_");
    if (rich && R() < .1) bar = `@${["p", "mf", "f", "mp"][R() * 4 | 0]} ` + bar;
    out.push(bar);
  }
  if (slur) for (let i = out.length - 1; i >= 0; i--) { const k = out[i].lastIndexOf("("); if (k >= 0) { out[i] = out[i].slice(0, k) + out[i].slice(k + 1); break; } }
  // ties between equal neighbours
  let body = "| " + out.join(" | ") + " |";
  if (rich) body = body.replace(/(\s)([\d.]*)([A-G]\d) (\| )?([\d.]*)\3(?=\s)/g, (m, a, d, n, bar, d2) => `${a}${d}${n}~ ${bar || ""}${d2}${n}`);
  if (rich && bars >= 12) { const s = body.split(" | "); s[2] = s[2].replace(/^/, "") ; body = s.join(" | "); }
  return `Title=Study ${seed}\nComposer=T17 test\nKey=${key}\nTime=${time}\nTempo=${60 + (R() * 80 | 0)}\n${body}`;
}
module.exports = { TUNES, random, rng };
