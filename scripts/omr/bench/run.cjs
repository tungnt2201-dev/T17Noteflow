/* Reads pictures with the built-in engine and compares with the known music.
   Usage: node run.cjs <set> [--js] [--verbose] [--json file]   set = JSON file [{name, image, truth, photo, group}], truth = .musicxml or NoteFlow text (.txt) */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const A = path.join(__dirname, "../../../app"), S = require(A + "/score/score-model.js"), X = require(A + "/score/musicxml-importer.js"), E = require(A + "/omr/classic.js"), Scan = require(A + "/scan/scan-core.js"), Sheet = require(A + "/omr/sheet.js"), C = require("./compare.cjs");
const arg = n => process.argv.includes("--" + n), val = n => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const LIMIT = +(val("limit") || 3400);
function load(file) { // Pillow only decodes the picture and turns it the way the camera says
  const raw = execFileSync("python3", ["-I", "-c", "import sys\nfrom PIL import Image,ImageOps\nim=ImageOps.exif_transpose(Image.open(sys.argv[1])).convert('RGBA')\nm=max(im.size)\nif m>4096: im=im.resize((round(im.width*4096/m),round(im.height*4096/m)),Image.BOX)\nsys.stdout.buffer.write(im.width.to_bytes(4,'little')+im.height.to_bytes(4,'little')+im.tobytes())", file], { maxBuffer: 1e9 });
  return { width: raw.readUInt32LE(0), height: raw.readUInt32LE(4), data: new Uint8ClampedArray(raw.buffer, raw.byteOffset + 8, raw.length - 8) };
}
let smart = null; if (val("model")) { const M = require(A + "/omr/smart.js"); smart = { FORM: M.FORM, toStaff: M.toStaff, reader: M.create(new Uint8Array(fs.readFileSync(val("model")))) }; }
async function main() {
  const set = JSON.parse(fs.readFileSync(process.argv[2])), eng = E.create(), tot = {}, groups = {}, rows = []; let ms = 0;
  for (const it of set) {
    let img = load(it.image); const t0 = Date.now(); let crop = "";
    if (it.photo) { const d = Sheet.detect(img); crop = ` page ${d.method} ${d.confidence.toFixed(2)}`; img = Scan.geometryOnly(img, Object.assign(Scan.defaultJob(), { quad: d.quad, deskew: false }), { limit: LIMIT }); }
    const { score, pages } = await eng.recognize(img, { wasm: !arg("js"), smart }), dt = Date.now() - t0; ms += dt;
    const truth = /\.txt$/.test(it.truth) ? S.fromNoteFlow(fs.readFileSync(it.truth, "utf8")) : X.toScore(X.open(fs.readFileSync(it.truth)), 0), r = C.compare(truth, score);
    C.add(tot, r); C.add(groups[it.group || "all"] = groups[it.group || "all"] || {}, r); rows.push(Object.assign({ name: it.name, ms: dt, space: pages[0].space, staves: pages[0].staves.length }, r, { wrong: undefined }));
    if (!arg("quiet")) console.log(`${it.name.padEnd(24)}${crop} staves ${pages[0].staves.length} ${dt} ms ${C.line(r)}`);
    if (arg("verbose")) { const f = e => e ? (e.kind === "rest" ? "R" : e.step + ({ 1: "#", "-1": "b", 2: "##", "-2": "bb" }[e.alter] || "") + e.octave) + ":" + e.duration / 1680 + "@" + (e.measure + 1) + (e.reasons && e.reasons.length ? "?" : "") : "-"; console.log("   " + r.wrong.slice(0, 40).map(([a, b]) => f(a) + ">" + f(b)).join("  ")); }
  }
  for (const g in groups) console.log(("== " + g).padEnd(26), C.line(groups[g])); console.log("== all".padEnd(26), C.line(tot), `| ${(ms / set.length / 1000).toFixed(1)} s per page`);
  if (val("json")) fs.writeFileSync(val("json"), JSON.stringify({ total: tot, groups, rows }, null, 1));
}
main();
