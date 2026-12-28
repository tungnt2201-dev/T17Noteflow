/* Pages with known music for the benchmark: public tunes and generated alto sax studies, engraved by Verovio, MuseScore and LilyPond.
   Usage: node engrave.cjs <out dir> [songs]. Then: python3 distort.py <out dir> */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"); const { chromium } = require("playwright");
const A = path.join(__dirname, "../../../app"), C = require(A + "/core.js"), Songs = require("../songs.cjs"), verovio = require(A + "/vendor/verovio-toolkit-wasm.js"); const [out, count] = [process.argv[2], +(process.argv[3] || 12)];
async function main() {
  fs.mkdirSync(out, { recursive: true }); const tunes = Object.entries(Songs.TUNES).map(([n, t]) => [n, `Title=${n}\n${t}`]).slice(0, count / 3 | 0), list = tunes.concat(Array.from({ length: count - tunes.length }, (x, i) => ["study" + (5000 + i), Songs.random(5000 + i, "rich")])), set = [];
  const b = await chromium.launch(), pg = await b.newPage(), tk = new verovio.toolkit(); let i = 0;
  for (const [name, text] of list) {
    const id = name.toLowerCase().replace(/\W+/g, "-"), f = path.join(out, id), xml = C.toMusicXML(C.parse(text)), by = ["verovio", "musescore", "lilypond"][i++ % 3]; fs.writeFileSync(f + ".txt", text); fs.writeFileSync(f + ".musicxml", xml);
    try {
      if (by === "verovio") { tk.setOptions({ svgHtml5: true, pageWidth: 2100, pageHeight: 2970, adjustPageHeight: false, scale: 100, footer: "none", breaks: "auto" }); tk.loadData(xml); if (tk.getPageCount() > 1) tk.setOptions({ scale: 70 }), tk.loadData(xml); await pg.setViewportSize({ width: 1654, height: 2339 }); await pg.setContent(`<body style="margin:0;background:#fff">${tk.renderToSVG(1).replace(/<svg([^>]*?)width="([\d.]+)px" height="([\d.]+)px"/, '<svg$1width="1654" height="2339" viewBox="0 0 $2 $3"')}</body>`); await pg.screenshot({ path: f + ".png" }); }
      else if (by === "musescore") { execFileSync("mscore3", ["-r", "200", "-o", f + ".png", f + ".musicxml"], { stdio: "ignore", env: Object.assign({}, process.env, { QT_QPA_PLATFORM: "offscreen" }) }); fs.renameSync(f + "-1.png", f + ".png"); }
      else { execFileSync("musicxml2ly", ["-o", f + ".ly", f + ".musicxml"], { stdio: "ignore" }); execFileSync("lilypond", ["-dno-point-and-click", "--png", "-dresolution=200", "-o", f, f + ".ly"], { stdio: "ignore" }); if (!fs.existsSync(f + ".png")) fs.renameSync(f + "-page1.png", f + ".png"); }
      set.push({ name: id, image: f + ".png", truth: f + ".txt", by });
    } catch (e) { console.log(id, by, String(e.message).slice(0, 200)); }
  }
  await b.close(); fs.writeFileSync(path.join(out, "clean.json"), JSON.stringify(set, null, 1)); console.log(set.length, "pages");
}
const start = () => main().catch(e => { console.error(e); process.exit(1); });
verovio.module.calledRun ? start() : (verovio.module.onRuntimeInitialized = start);
