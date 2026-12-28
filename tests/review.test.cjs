const test = require("node:test"), assert = require("node:assert");
const S = require("../app/score/score-model.js"), R = require("../app/score/review.js"), V = require("../app/score/score-validator.js");
const make = t => S.fromNoteFlow(`Key=G major\nTime=4/4\n| ${t} |`);
const text = s => S.toNoteFlow(s).text.trim().split("\n").pop();
test("moving a note follows the key signature and marks it as edited", () => { const s = make("E4 F4 G4 A4"), r = R.apply(s, "move", s.events[0].id, 1).score; assert.equal(r.events[0].step, "F"); assert.equal(r.events[0].alter, 1); assert.equal(r.events[0].status, "edited"); assert.equal(s.events[0].step, "E"); });
test("a printed accidental set by hand holds to the end of the bar", () => { const s = make("F4 G4 F4 A4"), r = R.apply(s, "pitch", s.events[0].id, { accidental: 0 }).score; assert.equal(r.events[2].alter, 0); });
test("changing a length does not touch the other notes", () => { const s = make("E4 F4 G4 A4"), r = R.apply(s, "length", s.events[1].id, { type: "half" }).score; assert.equal(r.events.length, 4); assert.equal(V.validate(r).some(x => x.code === "pickup" || x.code === "bar-long"), true); });
test("insert, remove and undo by keeping the old score", () => { const s = make("E4 F4 G4 A4"), a = R.apply(s, "insert", { after: s.events[1].id, kind: "rest" }); assert.equal(a.score.events[2].id, a.result); assert.equal(a.score.events[2].kind, "rest"); const b = R.apply(a.score, "remove", a.result); assert.equal(text(b.score), text(s)); });
test("cutting a bar and joining it again gives the same bar", () => { const s = make("E4 F4 G4 A4 | B4 C5 D5 E5"), a = R.apply(s, "split", s.events[1].id).score; assert.equal(a.measures.length, 3); assert.deepEqual(a.events.map(e => e.measure), [0, 0, 1, 1, 2, 2, 2, 2]); const b = R.apply(a, "join", 0).score; assert.equal(text(b), text(s)); });
test("three eighths become a triplet and back", () => { const s = make("0.5E4 0.5F4 0.5G4 A4 B4 C5"), ids = s.events.slice(0, 3).map(e => e.id), a = R.apply(s, "tuplet", ids, 3).score; assert.equal(a.events[0].duration, 560); assert.equal(V.validate(a).filter(x => x.level === "error").length, 0); assert.equal(R.apply(a, "tuplet", ids, 3).score.events[0].duration, 840); });
test("deleting a note of a triplet dissolves the group", () => { const s = make("0.5E4_0.5F4_0.5G4 A4 B4 C5"), a = R.apply(s, "remove", s.events[0].id).score; assert.equal(a.events.some(e => e.tuplet), false); });
test("ties need two equal notes", () => { const s = make("E4 E4 G4 A4"), a = R.apply(s, "tie", s.events[0].id).score; assert.equal(a.events[1].tieStop, true); assert.equal(R.apply(s, "tie", s.events[1].id).score.events[1].tieStart, false); const m = R.apply(a, "move", s.events[1].id, 1).score; assert.equal(m.events[0].tieStart, false); });
test("a new metre stretches bars that hold one whole rest", () => { const s = make("4R"), a = R.apply(s, "time", 0, 3, 4).score; assert.equal(a.events[0].duration, 5040); });
test("reading a page again keeps what a person decided", () => {
  const box = s => { s.events.forEach((e, i) => { e.page = 0; e.bbox = [.1 * i + .05, .2, .02, .01]; e.status = "auto"; }); return s; };
  let s = box(make("E4 F4 G4 A4 | B4 C5 D5 E5")); s = R.apply(s, "move", s.events[1].id, 2).score; s = R.apply(s, "confirm", s.events[2].id).score; s = R.apply(s, "remove", s.events[5].id).score; const added = R.apply(s, "insert", { after: s.events[0].id }); s = added.score;
  const fresh = box(make("E4 F4 G4 0.5A4 | B4 C5 D5 E5")), r = R.carryOver(s, fresh);
  assert.deepEqual(r.events.map(e => e.kind === "note" ? e.step + e.octave : "R"), ["E4", "E4", "A4", "G4", "A4", "B4", "D5", "E5"]); assert.equal(r.events[3].status, "confirmed"); assert.equal(r.events[4].type, "eighth"); assert.equal(r.events[4].status, "auto");
});
