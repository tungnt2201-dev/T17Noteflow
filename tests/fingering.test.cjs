const test = require("node:test"), assert = require("node:assert"), F = require("../app/ui/fingering.js");
test("every key used by a fingering exists in the drawing, for every note from low B flat to high F sharp", () => {
  for (let m = F.LOW; m <= F.HIGH; m++) { const l = F.of(m); assert.ok(l.length, `no fingering for ${m}`); for (const x of l) for (const k of x.keys) assert.ok(F.KEYS.includes(k), `${m}: ${k}`); }
  const s = F.svg("1"); for (const k of F.KEYS) assert.ok(s.includes(`data-k="${k}"`));
});
