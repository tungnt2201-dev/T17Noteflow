// Draws training pages with Verovio in Chromium and writes, next to each page image, where every symbol is.
// Usage: node scripts/omr/render.cjs <out dir> <first seed> <count>
"use strict";
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const { wild } = require("./wild.cjs");
const C = require("../../app/core.js");
const verovio = require("../../app/vendor/verovio-toolkit-wasm.js");
const [out, first, count] = [process.argv[2], +process.argv[3], +process.argv[4]];
const SPACE = 16; // pixels per staff space
const WORDS = "la sol mi re do fa si love me true day A4 B4 Eb5 trời mưa a- ma- zing grace".split(" ");
const CHORDS = [["C", "major", ""], ["G", "dominant", "7"], ["A", "minor", "m"], ["D", "minor-seventh", "m7"], ["F", "major-seventh", "maj7"], ["B", "major", ""]];

function options(R, P, one, r) {
  return { svgHtml5: true, adjustPageHeight: true, breaks: "auto", header: P(.25) ? "auto" : "none", footer: "none", scale: 100,
    font: one(["Leipzig", "Bravura", "Leland", "Petaluma", "Gootville", "Leland", "Bravura"]), pageWidth: Math.round(r(1400, 2700)), pageHeight: 6000,
    pageMarginLeft: 90, pageMarginRight: 90, pageMarginTop: 160, pageMarginBottom: 120, spacingSystem: Math.round(r(8, 14)),
    spacingLinear: r(.18, .4), spacingNonLinear: r(.5, .68), staffLineWidth: r(.1, .26), stemWidth: r(.14, .34), barLineWidth: r(.2, .5), ledgerLineThickness: r(.18, .42),
    slurMidpointThickness: r(.4, .9), tieMidpointThickness: r(.4, .8), beamMaxSlope: one([0, 5, 10, 10, 20]), graceFactor: r(.62, .78), thickBarlineThickness: r(.7, 1.2),
    mnumInterval: one([0, 0, 1, 5]), lyricSize: r(3, 6), slurCurveFactor: r(.7, 1.6), tupletBracketThickness: r(.15, .35), tupletNumHead: P(.4) };
}
function decorate(xml, R, P, one) {
  const lyr = P(.25), har = P(.25), fin = P(.12), chord = P(.06);
  return xml.replace(/<note( [^>]*)?>[\s\S]*?<\/note>/g, n => {
    if (/<rest|<grace/.test(n)) return n;
    if (fin && P(.5)) { const f = `<technical><fingering>${one([1, 2, 3, 4])}</fingering></technical>`; n = /<notations>/.test(n) ? n.replace("</notations>", f + "</notations>") : n.replace("</note>", `<notations>${f}</notations></note>`); }
    if (lyr && P(.85) && !/<lyric/.test(n)) n = n.replace("</note>", `<lyric><syllabic>single</syllabic><text>${one(WORDS)}</text></lyric></note>`);
    if (har && P(.25)) { const [s, k, t] = one(CHORDS); n = `<harmony><root><root-step>${s}</root-step></root><kind text="${t}">${k}</kind></harmony>` + n; }
    return n;
  });
}
/* runs in the page: one record per system */
function collect(attrs) {
  const box = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(v => Math.round(v * 100) / 100); };
  const id = e => e.getAttribute("data-id"), all = (s, r) => [...r.querySelectorAll(s)];
  const code = u => (u.getAttribute("xlink:href") || u.getAttribute("href") || "").replace(/^#/, "").split("-")[0];
  return all("g.system", document).map(sys => {
    const staves = all("g.staff", sys); if (!staves.length) return null;
    const lines = staves.map(s => [...s.children].filter(x => x.tagName === "path").slice(0, 5).map(box));
    const ys = lines[0].map(b => (b[1] + b[3]) / 2), x0 = Math.min(...lines.map(l => l[0][0])), x1 = Math.max(...lines.map(l => l[0][2]));
    const o = { ys, x0, x1, notes: [], rests: [], bars: [], sym: [], arcs: [] };
    for (const n of all("g.note", sys)) {
      const h = n.querySelector(":scope > g.notehead"), a = attrs[id(n)] || {}; if (!h) continue;
      const beam = n.closest("g.tuplet"), st = n.querySelector(":scope > g.stem > path") || (n.closest("g.chord") || n).querySelector("g.stem > path");
      const ac = n.querySelector(":scope > g.accid"), acu = ac && ac.querySelector("use");
      const ar = all("g.artic", n.closest("g.chord") || n).filter(x => x.querySelector("use")).flatMap(x => String((attrs[id(x)] || {}).artic || "").split(" "));
      let tup = null; if (beam) { const l = all("g.note, g.rest", beam); tup = [l.indexOf(n), l.length]; }
      o.notes.push({ id: id(n), b: box(h), dur: a.dur, dots: a.dots, grace: a.grace, cdur: n.closest("g.chord") ? attrs[id(n.closest("g.chord"))] : null, chord: n.closest("g.chord") ? id(n.closest("g.chord")) : null, stem: st ? box(st) : null, acc: acu ? [code(acu), ...box(ac)] : null, artic: ar, tup });
    }
    for (const n of all("g.rest, g.mRest", sys)) { const u = n.querySelector("use"); if (!u) continue; const beam = n.closest("g.tuplet"), a = attrs[id(n)] || {}; let tup = null; if (beam) { const l = all("g.note, g.rest", beam); tup = [l.indexOf(n), l.length]; } o.rests.push({ id: id(n), b: box(u), m: n.classList.contains("mRest"), dur: a.dur, dots: a.dots, tup }); }
    for (const n of all("g.barLine", sys)) { const p = all("path, line, rect", n); if (!p.length) continue; o.bars.push({ b: box(n), w: p.map(x => [box(x)[0], +x.getAttribute("stroke-width") || 0]), dots: all("use, ellipse, circle", n).map(x => { const b = box(x); return (b[0] + b[2]) / 2; }) }); }
    const add = (sel, k, f) => all(sel, sys).forEach(n => { const v = f(n); if (v) o.sym.push({ k, v, b: box(n), at: (attrs[id(n)] || {}).startid }); });
    add("g.clef use", "clef", code); add("g.keyAccid use", "key", code); add("g.meterSig use", "time", code); add("g.tupletNum", "tup", n => all("use", n).map(code).join("+"));
    add("g.dynam", "dyn", n => all("use", n).map(code).join("+")); add("g.breath use", "breath", code); add("g.ending", "volta", n => n.textContent.trim()); add("g.fermata", "fermata", n => "x"); add("g.trill", "trill", n => "x"); add("g.dir use, g.repeatMark use", "mark", code); add("g.hairpin", "hairpin", () => "x");
    for (const [s, k] of [["g.tie", "tie"], ["g.slur", "slur"]]) for (const n of all(s, sys)) { const a = attrs[id(n)] || {}; o.arcs.push({ k, b: box(n), s: a.startid, e: a.endid }); }
    return o;
  }).filter(Boolean);
}
async function main() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(), page = await browser.newPage({ deviceScaleFactor: 1, viewport: { width: 1600, height: 1200 } });
  const tk = new verovio.toolkit(); let done = 0;
  for (let seed = first; seed < first + count; seed++) {
    const { text, R } = wild(seed), P = p => R() < p, one = l => l[Math.floor(R() * l.length)], r = (a, b) => a + R() * (b - a);
    try {
      tk.resetOptions(); tk.setOptions(options(R, P, one, r));
      if (!tk.loadData(decorate(C.toMusicXML(C.parse(text)), R, P, one))) throw new Error("verovio");
      const svg = tk.renderToSVG(1), attrs = {};
      for (const m of svg.matchAll(/data-id="([^"]+)" data-class="(note|chord|rest|mRest|artic|tie|slur|fermata|trill)"/g)) attrs[m[1]] = tk.getElementAttr(m[1]);
      // 9 units per staff half space and 10 px per unit in the inner drawing: 180 per space
      const vb = svg.match(/<svg[^>]*?width="([\d.]+)px" height="([\d.]+)px"/); const k = SPACE / 18, w = Math.ceil(vb[1] * k), h = Math.ceil(vb[2] * k);
      await page.setViewportSize({ width: w, height: Math.min(h, 9000) });
      await page.setContent(`<body style="margin:0;background:#fff">${svg.replace(/<svg([^>]*?)width="[\d.]+px" height="[\d.]+px"/, `<svg$1width="${w}" height="${h}" viewBox="0 0 ${vb[1]} ${vb[2]}"`)}</body>`);
      const systems = await page.evaluate(collect, attrs), name = path.join(out, String(seed).padStart(6, "0"));
      await page.screenshot({ path: name + ".png", clip: { x: 0, y: 0, width: w, height: Math.min(h, 9000) } });
      fs.writeFileSync(name + ".json", JSON.stringify({ seed, text, space: SPACE, systems })); done++;
    } catch (e) { console.log(seed, e.message); }
  }
  console.log("pages", done); await browser.close();
}
const start = () => main().catch(e => { console.error(e); process.exit(1); });
verovio.module.calledRun ? start() : (verovio.module.onRuntimeInitialized = start);
