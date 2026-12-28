const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");
const A = path.join(__dirname, "../app"), S = require(A + "/score/score-model.js"), Staff = require(A + "/omr/staff.js"), Net = require(A + "/omr/net.js"), Omr = require(A + "/omr/classic.js"), Decode = require(A + "/omr/decode.js"), Smart = require(A + "/omr/smart.js"), Sheet = require(A + "/omr/sheet.js");
const { compare } = require("../scripts/omr/bench/compare.cjs");
const page = () => { const b = zlib.gunzipSync(fs.readFileSync(__dirname + "/omr/ode.gray.gz")), w = b.readUInt32LE(0), h = b.readUInt32LE(4), d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = b[8 + i]; d[i * 4 + 3] = 255; } return { width: w, height: h, data: d }; };
const truth = S.fromNoteFlow(fs.readFileSync(__dirname + "/omr/ode.txt", "utf8"));

test("a printed page is read from its pixels", async () => {
  const seen = [], { score } = await Omr.create().recognize(page(), {}, p => seen.push(p.stage)), r = compare(truth, score);
  assert.equal(r.found, r.notes); assert.equal(r.extra, 0); assert.ok(r.octave / r.notes > .97, "pitch " + r.octave); assert.ok(r.barsRight / r.bars > .9, "bars " + r.barsRight); assert.equal(r.key, 1); assert.equal(r.time, 1); assert.ok(seen.includes("staves") && seen.includes("symbols"));
  assert.ok(score.events.every(e => e.bbox && e.bbox[2] > 0 && e.confidence > 0 && e.confidence <= 1), "every note has its place on the picture and a measured confidence");
});
test("nothing is read from an empty page or from noise", async () => {
  const blank = { width: 900, height: 700, data: new Uint8ClampedArray(900 * 700 * 4).fill(255) }, noise = { width: 900, height: 700, data: new Uint8ClampedArray(crypto.randomBytes(900 * 700 * 4)) };
  for (const img of [blank, noise]) { const { score, pages } = await Omr.create().recognize(img); assert.equal(score.events.length, 0); assert.ok(pages[0].warnings.includes("no-staff")); }
});
test("reading can be cancelled", async () => { const e = Omr.create(); await assert.rejects(e.recognize(page(), {}, p => { if (p.stage === "symbols") e.cancel(); }), { name: "AbortError" }); });
test("engines without SIMD give the same symbols", () => {
  const a = Staff.analyse(page()), st = Staff.strip(a.ink, a.staves[0]), cut = { data: new Float32Array(160 * 256), width: 256, height: 160 }; for (let y = 0; y < 160; y++) for (let x = 0; x < 256; x++) cut.data[y * 256 + x] = st.data[y * st.width + x];
  const x = Net.create().run(cut), y = Net.create({ wasm: false }).run(cut); assert.equal(x.length, y.length); assert.ok(x.length > 5); x.forEach((p, i) => { assert.equal(p.k, y[i].k); assert.ok(Math.abs(p.p - y[i].p) < 1e-3 && Math.abs(p.u - y[i].u) < .01); });
});
test("a turned page keeps all its staves", () => { // 3 degrees
  const p = page(), g = Staff.grayOf(p), w = g.width, h = g.height + 80, d = new Uint8ClampedArray(w * h * 4).fill(255), k = Math.tan(3 * Math.PI / 180); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.round(y - x * k); if (v >= 0 && v < g.height) { const c = g.data[v * w + x], o = (y * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = c; } }
  assert.equal(Staff.analyse({ width: w, height: h, data: d }).staves.length, Staff.analyse(p).staves.length);
});

test("the optional reader only accepts files it knows", () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 1000]) { const b = crypto.randomBytes(n); assert.equal(Smart.sha256(b), crypto.createHash("sha256").update(b).digest("hex")); }
  assert.throws(() => Smart.create(new Uint8Array(500)), /unknown-model/); for (const k of Object.keys(Smart.KNOWN)) assert.match(k, /^[0-9a-f]{64}$/);
});
const tok = (...l) => l.map((k, i) => { const [a, p] = k.split("?"); return { k: a, p: p ? +p : .99, u: 20 + i * 20, r: i, alt: null }; }), strip = { used: 900, box: (a, b, c, d) => ({ x: a, y: b, w: c - a, h: d - b }) };
const score = l => Decode.assemble([Object.assign(Smart.toStaff(l, null, strip), { page: 0 })]);
test("tokens become notes: places, signs, dots, ties, rests", () => {
  const s = score(tok("clef-G2", "key-2#", "time-4/4", "note-L1_4.", "acc-n", "note-S3_8", "tie", "note-S3_4", "rest-4", "barline", "note-L0_1", "barline-end")), e = s.events;
  assert.equal(s.keySignature.fifths, 2); assert.equal(s.timeSignature.beats, 4); assert.deepEqual(e.map(x => x.kind === "rest" ? "R" : x.step + x.octave), ["E4", "C5", "C5", "R", "C4"]); assert.equal(e[0].duration, 2520); assert.equal(e[1].alter, 0); assert.ok(e[1].tieStart && e[2].tieStop); assert.equal(e[4].alter, 1); assert.equal(s.measures.length, 2);
});
test("tuplets and several bars of rest", () => {
  const s = score(tok("clef-G2", "key-0", "time-2/4", "note-L2_8:3", "note-S2_8:3", "note-L3_8:3", "note-L2_4", "barline", "multirest", "count-1", "count-2", "barline", "note-L2_2", "barline-end")); assert.equal(s.events[0].duration, 560); assert.equal(s.events[2].tuplet.actual, 3); assert.equal(s.measures.length, 14);
});
test("a number that cannot be read stays unresolved, a weak note is marked", () => {
  const s = score(tok("clef-G2", "key-0", "time-4/4", "multirest", "barline", "note-L2_4?0.4", "note-L2_4", "note-L2_2", "barline-end")); assert.equal(s.events[0].status, "unresolved"); assert.equal(s.events[1].status, "uncertain"); assert.equal(s.events[2].status, "auto");
});
test("a triplet without its number is only proposed where one place fits, and is marked", () => {
  const one = score(tok("clef-G2", "key-0", "time-2/4", "note-L2_4", "note-L2_8", "note-S2_8", "note-L3_8", "barline-end")); assert.deepEqual(one.events.map(e => e.duration), [1680, 560, 560, 560]); assert.equal(one.events[1].status, "uncertain");
  const two = score(tok("clef-G2", "key-0", "time-4/4", "note-L2_4", "note-L2_8", "note-S2_8", "note-L3_8", "note-L2_4", "note-L2_8", "note-S2_8", "note-L3_8", "note-L3_8", "barline-end")); assert.ok(two.events.every(e => !e.tuplet), "more than one reading fits: left alone for the person");
});
test("a chord keeps its top note and says so", () => { const s = score(tok("clef-G2", "key-0", "time-4/4", "note-L1_4", "chord", "note-L3_4", "note-L2_4", "note-L2_2", "barline-end")); assert.equal(s.events.length, 3); assert.equal(s.events[0].step + s.events[0].octave, "B4"); assert.ok(s.notices.some(n => n.code === "chord")); });
