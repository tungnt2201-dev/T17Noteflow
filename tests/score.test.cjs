"use strict";
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const Core = require("../app/core.js"), Score = require("../app/score/score-model.js"), Val = require("../app/score/score-validator.js"), Mx = require("../app/score/musicxml-importer.js");
const fflate = require("../app/vendor/fflate.min.js"), golden = require("./golden/core-1.8.0.json");
const notes = s => s.events.map(e => e.kind === "rest" ? `r${e.duration}` : `${e.step}${e.alter}${e.octave}:${e.duration}`);
const xmlOf = t => Core.toMusicXML(Core.parse(t));
const codes = s => Val.validate(s).map(x => x.code);

test("alto sax: written A4 sounds C4, written C5 sounds Eb4", () => {
  const s = Score.fromNoteFlow("Instrument=alto sax\nPitch=written\nTime=2/4\n| A4 C5 |");
  assert.deepEqual(s.events.map(e => e.sounding), [60, 63]);
});
test("concert C4 becomes written A4, concert C major becomes written A major", () => {
  const s = Score.fromNoteFlow("Time=4/4\nKey=C major\n| C4 E4 F4 2G4 |".replace("2G4", "G4"));
  Score.setPitchMode(s, "concert");
  assert.equal(s.keySignature.fifths, 3);
  assert.deepEqual(s.events.map(e => e.step + e.alter + e.octave), ["A04", "C15", "D05", "E05"]);
  assert.deepEqual(s.events.map(e => e.sounding), [60, 64, 65, 67]); // it still sounds the same
  Score.setPitchMode(s, "written"); Score.concertToWritten(s); // asking again must not move it again
  assert.equal(s.keySignature.fifths, 3); assert.equal(s.events[0].octave, 4);
});
test("the three source pitch modes give the same sound through text, MusicXML and playback pitch", () => {
  const src = "Time=4/4\nKey=C major\n| C4 E4 F4 G4 |", s = Score.fromNoteFlow(src); Score.setPitchMode(s, "concert");
  const text = Score.toNoteFlow(s).text, p = Core.parse(text);
  assert.match(text, /Pitch=written/); assert.equal(p.instr.concert, false);
  const played = p.measures[0].pieces.map(n => Core.midiOf(n.step, n.alter, n.octave) + p.instr.semis);
  assert.deepEqual(played, [60, 64, 65, 67]);
  const f = Mx.open(Core.toMusicXML(p)), back = Mx.toScore(f, 0);
  assert.equal(back.importInfo.suggestedPitch, "written");
  Score.setPitchMode(back, "written"); assert.deepEqual(back.events.map(e => e.sounding), played);
});
test("preserve keeps the notes and does not transpose the sound", () => {
  const s = Score.fromNoteFlow("Time=4/4\n| 4C4 |"); Score.setPitchMode(s, "preserve");
  assert.equal(s.events[0].sounding, 60); assert.doesNotMatch(Score.toNoteFlow(s).text, /Instrument/);
});

for (const [name, g] of Object.entries(golden)) if (!/repeats|bass/.test(name)) test(`text -> score -> text -> score: ${name}`, () => {
  const a = Score.fromNoteFlow(g.text), { text, spans } = Score.toNoteFlow(a), b = Score.fromNoteFlow(text);
  assert.deepEqual(notes(b), notes(a)); assert.equal(b.keySignature.fifths, a.keySignature.fifths);
  assert.deepEqual(b.events.map(e => [e.tieStart, e.slurStart, e.slurStop, e.articulation]), a.events.map(e => [e.tieStart, e.slurStart, e.slurStop, e.articulation]));
  a.events.forEach(e => { const [x, y] = spans[e.id]; assert.ok(text.slice(x, y).includes(e.kind === "rest" ? "R" : e.step)); });
});
for (const [name, g] of Object.entries(golden)) test(`text -> MusicXML -> score: ${name}`, () => {
  const a = Score.fromNoteFlow(g.text), b = Mx.toScore(Mx.open(xmlOf(g.text)), 0);
  assert.deepEqual(notes(b), notes(a)); assert.equal(b.clef, a.clef); assert.equal(b.keySignature.fifths, a.keySignature.fifths);
  assert.deepEqual(b.events.map(e => [e.tieStart, e.tieStop, e.slurStart, e.slurStop, e.breath, e.dynamics]), a.events.map(e => [e.tieStart, e.tieStop, e.slurStart, e.slurStop, e.breath, e.dynamics]));
  assert.deepEqual(b.measures.map(m => [m.repeatStart, m.repeatEnd, m.volta]), a.measures.map(m => [m.repeatStart, m.repeatEnd, m.volta]));
});

test("compressed .mxl opens, and dangerous archives are refused", () => {
  const xml = xmlOf(golden["alto written"].text), enc = new TextEncoder();
  const con = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>';
  const zip = o => fflate.zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? enc.encode(v) : v])));
  assert.equal(Mx.toScore(Mx.open(zip({ "META-INF/container.xml": con, "score.xml": xml })), 0).events.length, 8);
  const code = f => { try { f(); } catch (e) { return e.code; } return null; };
  assert.equal(code(() => Mx.open(zip({ "../evil.xml": xml }))), "zip-path");
  assert.equal(code(() => Mx.open(zip({ "bomb.xml": new Uint8Array(30e6) }))), "zip-bomb");
  assert.equal(code(() => Mx.open(zip({ "a.txt": "x" }))), "no-score");
  assert.equal(code(() => Mx.open(new Uint8Array(21e6))), "too-big");
  assert.equal(code(() => Mx.open("<score-partwise><part>")), "xml");
});
test("DTD and entities are never read", () => {
  const x = '<!DOCTYPE score-partwise [<!ENTITY a "aaaa"><!ENTITY x SYSTEM "file:///etc/passwd">]><score-partwise><work><work-title>A&x;&a;&amp;B</work-title></work><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1"><measure number="1"><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>';
  assert.equal(Mx.toScore(Mx.open(x), 0).metadata.title, "A&B");
});
test("parts are listed and never mixed; the alto sax part is suggested", () => {
  const part = (id, step) => `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions>${id === "P2" ? "<transpose><chromatic>-9</chromatic></transpose>" : ""}</attributes><note><pitch><step>${step}</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note></measure></part>`;
  const f = Mx.open(`<score-partwise><part-list><score-part id="P1"><part-name>Flute</part-name></score-part><score-part id="P2"><part-name>Alto Saxophone</part-name></score-part></part-list>${part("P1", "C")}${part("P2", "A")}</score-partwise>`);
  assert.equal(f.parts.length, 2); assert.equal(f.suggested, 1);
  const s = Mx.toScore(f, 1); assert.deepEqual(notes(s), ["A04:6720"]); assert.equal(s.importInfo.suggestedPitch, "written");
  assert.equal(Mx.toScore(f, 0).importInfo.suggestedPitch, "concert");
});

test("bars are checked against the time signature, a pickup is not an error", () => {
  const mk = (time, bars) => { const s = Score.fromNoteFlow(`Instrument=alto sax\nTempo=80\nTime=${time}\n| ${bars} |`); return s; };
  for (const [t, ok, short] of [["4/4", "2C5 2D5", "2C5"], ["3/4", "3C5", "2C5"], ["6/8", "1.5C5 1.5D5", "1.5C5"], ["2/4", "2C5", "C5"]]) {
    assert.deepEqual(codes(mk(t, `${ok} | ${ok}`)), []);
    assert.deepEqual(codes(mk(t, `${ok} | ${short} | ${ok}`)), ["bar-short"]);
    assert.deepEqual(codes(mk(t, `${short} | ${ok} | ${ok}`)), ["pickup"]);
  }
  const s = mk("4/4", "4C5"); s.events[0].duration = 8400; const before = s.events.length;
  assert.deepEqual(codes(s), ["bar-long"]); assert.equal(s.events.length, before);
});
test("range of the three alto sax settings", () => {
  const warn = (range, n) => Core.parse(`Instrument=alto sax\nRange=${range}\nTime=4/4\n| 4${n} |`).warnings.length;
  assert.deepEqual(["Bb3", "A3", "F#6", "G6"].map(n => warn("standard", n)), [0, 1, 0, 1]);
  assert.equal(warn("no-high-F#", "F#6"), 1); assert.equal(warn("altissimo", "G6"), 0);
  const s = Score.fromNoteFlow("Instrument=alto sax\nTempo=80\nTime=4/4\n| 4G6 |"); assert.deepEqual(codes(s), ["range"]); assert.equal(s.events[0].octave, 6);
});
test("a printed accidental holds to the end of its bar when pitches are recomputed", () => {
  const s = Score.fromNoteFlow("Key=G major\nTime=4/4\n| F4 Fn4 F4 F5 | F4 G4 A4 B4 |");
  s.events.forEach(e => e.alter = 0); Score.refresh(s, { pitches: true });
  assert.deepEqual(s.events.slice(0, 5).map(e => e.alter), [1, 0, 0, 1, 1]);
});
