// The 1.8.0 parser and MusicXML output must stay byte for byte the same for every song written before the scan feature.
"use strict";
const test = require("node:test"), assert = require("node:assert"), crypto = require("node:crypto");
const Core = require("../app/core.js"), golden = require("./golden/core-1.8.0.json");
const xml = s => Core.toMusicXML(s, { breaks: Core.computeBreaks(s, "bars", 4), labels: ["raw", "name", "solf8"] });

for (const [name, g] of Object.entries(golden)) test(`unchanged since 1.8.0: ${name}`, () => {
  const s = Core.parse(g.text);
  assert.deepEqual(s.warnings, g.warnings);
  assert.equal(s.measures.length, g.bars);
  assert.equal(crypto.createHash("sha256").update(xml(s)).digest("hex"), g.sha);
});

test("@key and @time change key and time signature from their bar on", () => {
  const s = Core.parse("Key=C major\nTime=4/4\n| C4 D4 E4 F4 | @time=3/4 @key=D F4 G4 A4 | 3F4 | @key=Em @time=4/4 4F4 |");
  assert.deepEqual(s.warnings, []);
  assert.deepEqual(s.measures.map(m => m.pieces.map(p => p.alter)), [[0, 0, 0, 0], [1, 0, 0], [1], [1]]);
  const x = xml(s);
  assert.equal((x.match(/<fifths>/g) || []).length, 3);
  assert.equal((x.match(/<beats>/g) || []).length, 3);
  assert.match(x, /<measure number="2">[\s\S]{0,80}<attributes><key><fifths>2<\/fifths>/);
});

test("a key change is transposed too when the song is typed at concert pitch", () => {
  const s = Core.parse("Instrument=alto sax\nPitch=concert\nKey=C major\nTime=4/4\n| 4C4 | @key=F 4B4 |");
  assert.deepEqual(s.measures.map(m => m.pieces.map(p => p.step + p.alter + p.octave).join()), ["A04", "G05"]);
  assert.match(xml(s), /<fifths>3<\/fifths>[\s\S]*<fifths>2<\/fifths>/);
});

test("a bad @key or @time is reported, not fatal", () => {
  const s = Core.parse("Time=4/4\n| @key=H C4 D4 E4 F4 | @time=4/5 4C4 |");
  assert.equal(s.measures.length, 2); assert.equal(s.warnings.length, 2);
});

test("a concert key that would need more than 7 sharps is respelled, notes included", () => {
  const s = Core.parse("Instrument=alto sax\nPitch=concert\nKey=B major\nTime=4/4\n| B4 C4 D4 E4 |");
  assert.equal(s.key.label, "Ab major"); // 1.8.0 printed G# A# B# C# under a signature of four flats
  assert.deepEqual(s.measures[0].pieces.map(p => p.step + p.alter + p.octave), ["A-15", "B-14", "C05", "D-15"]);
  assert.ok(s.measures[0].pieces.every(p => p.showAcc == null));
});

test("R*n fills bars of the current time signature", () => {
  const s = Core.parse("Time=4/4\n| 4C4 | @time=3/4 | R*2 |");
  assert.deepEqual(s.measures.map(m => m.pieces[0].dur), [4, 3, 3]); assert.deepEqual(s.warnings, []);
});

test("a slur may begin or end inside a tuplet or a beamed group", () => {
  const s = Core.parse("Time=4/4\n| 0.5C5_(0.5D5_0.5E5 F5) (0.5G5-0.5A5)-0.5B5 0.5C6 |"), p = s.measures[0].pieces;
  assert.deepEqual(s.warnings, []);
  assert.deepEqual(p.map(n => (n.slurStart || []).length - (n.slurStop || []).length), [0, 1, 0, -1, 1, -1, 0, 0]);
});
