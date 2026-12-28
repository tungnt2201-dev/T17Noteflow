const test = require("node:test"), assert = require("node:assert"), F = require("../app/vendor/fflate.min.js");
const P = require("../app/score/project-format.js"), S = require("../app/score/score-model.js"), X = require("../app/score/musicxml-importer.js"), C = require("../app/core.js");
const score = S.fromNoteFlow("Title=Thử\nKey=D major\nTime=3/4\nInstrument=alto sax\n| F4 A4 D5 | 3D5 |"), jpg = Uint8Array.of(0xFF, 0xD8, 1, 2, 3);
const project = { id: "s1", name: "Thử", stage: "review", pitch: "written", pages: [{ id: "p1", name: "a.jpg", job: { quad: null, rotate: 90, params: { clean: .7 } }, status: "done", result: { staves: [1] } }] };
test("a project survives saving and opening", () => { const u = P.unpack(P.pack({ project, score, text: S.toNoteFlow(score).text, pictures: [jpg], issues: [], app: "x" })); assert.deepEqual([...u.project.pages[0].picture], [...jpg]); assert.equal(u.project.pages[0].job.rotate, 90); assert.equal(u.project.pitch, "written"); assert.equal(u.score.events.length, score.events.length); assert.match(u.text, /Key=D major/); });
const raw = (o) => F.zipSync(o), j = o => new TextEncoder().encode(JSON.stringify(o));
test("files of a newer version, foreign files and unsafe names are refused", () => {
  assert.throws(() => P.unpack(raw({ "project.json": j({ schema: "t17.project", version: 99 }) })), /newer/); assert.throws(() => P.unpack(raw({ "a.txt": j(1) })), /not-project/); assert.throws(() => P.unpack(Uint8Array.of(1, 2, 3)), /not-zip/);
  assert.throws(() => P.unpack(raw({ "../x.json": j(1), "project.json": j({ schema: "t17.project", version: 1 }) })), /unsafe-name/); assert.throws(() => P.unpack(raw({ "pages/1.jpg": new Uint8Array(3e6), "project.json": j({ schema: "t17.project", version: 1 }) })), /zip-bomb/);
  assert.throws(() => P.unpack(raw({ "score.json": j({ a: 1 }), "project.json": j({ schema: "t17.project", version: 1, pages: [] }) })), /damaged/);
});
test("compressed MusicXML can be read back", () => { const s = X.toScore(X.open(P.mxl(C.toMusicXML(C.parse(S.toNoteFlow(score).text)))), 0); assert.equal(s.events.length, score.events.length); assert.equal(s.keySignature.fifths, 2); });
