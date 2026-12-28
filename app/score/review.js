/* Corrections a person makes while comparing a reading with the page. Pure functions on a Score Model, no DOM.
   Every changed event becomes "edited", every approved one "confirmed"; both survive when the page is read again. */
(function (root, make) {
  if (typeof module !== "undefined" && module.exports) module.exports = make(require("./score-model.js"));
  else root.NoteFlowReview = make(root.NoteFlowScore);
})(typeof self !== "undefined" ? self : globalThis, function (S) {
  "use strict";
  const LETTERS = "CDEFGAB", clone = x => JSON.parse(JSON.stringify(x));
  const find = (s, id) => s.events.find(e => e.id === id), at = (s, id) => s.events.findIndex(e => e.id === id);
  const done = s => S.refresh(s, { pitches: true });
  const touch = e => { e.status = "edited"; e.reasons = []; return e; };
  const len = e => { e.duration = e.grace ? 0 : S.ticksOf(e.type, e.dots, e.tuplet); };
  // the tie or the group a note belonged to is only valid while its neighbours stay what they were
  const cutTies = (s, e) => { const i = s.events.indexOf(e), p = s.events[i - 1], n = s.events[i + 1]; if (e.tieStop && p) p.tieStart = false; if (e.tieStart && n) n.tieStop = false; e.tieStart = e.tieStop = false; };
  const cutTuplet = (s, e) => { if (!e.tuplet) return; const id = e.tuplet.id; for (const x of s.events) if (x.tuplet && x.tuplet.id === id) { x.tuplet = null; len(x); } };

  const ops = {
    pitch(s, id, { step, octave, accidental }) { const e = find(s, id); if (!e || e.kind !== "note") return; if (step) e.step = step; if (octave != null) e.octave = Math.max(0, Math.min(8, octave)); if (accidental !== undefined) e.accidental = accidental; cutTies(s, e); touch(e); },
    move(s, id, d) { const e = find(s, id); if (!e || e.kind !== "note") return; const n = e.octave * 7 + LETTERS.indexOf(e.step) + d; if (n < 0 || n > 62) return; e.step = LETTERS[n % 7]; e.octave = Math.floor(n / 7); cutTies(s, e); touch(e); },
    length(s, id, { type, dots }) { const e = find(s, id); if (!e) return; if (type) e.type = type; if (dots != null) e.dots = dots; len(e); touch(e); },
    rest(s, id) { const e = find(s, id); if (!e) return; if (e.kind === "note") { cutTies(s, e); Object.assign(e, { kind: "rest", step: null, octave: null, accidental: null, alter: 0, slurStart: 0, slurStop: 0 }); } else Object.assign(e, { kind: "note", step: "B", octave: 4, accidental: null }); if (!S.TYPE_TICKS[e.type]) e.type = "quarter"; len(e); touch(e); },
    insert(s, { after, measure, kind = "note" }) {
      const p = after && find(s, after), m = p ? p.measure : measure || 0, prev = p || null;
      const e = S.makeEvent({ kind, type: prev && !prev.grace ? prev.type : "quarter", step: kind === "note" ? prev && prev.step || "B" : null, octave: kind === "note" ? prev && prev.octave != null ? prev.octave : 4 : null, measure: m, page: prev ? prev.page : null, status: "edited" });
      let i = p ? at(s, after) + 1 : s.events.findIndex(x => x.measure >= m); if (i < 0) i = s.events.length; if (p && p.tieStart) cutTies(s, p); s.events.splice(i, 0, e); return e.id;
    },
    remove(s, id) { const e = find(s, id); if (!e) return; cutTies(s, e); cutTuplet(s, e); if (e.bbox) (s.removed = s.removed || []).push({ page: e.page, bbox: e.bbox }); const i = at(s, id); s.events.splice(i, 1); return (s.events[i] || s.events[i - 1] || {}).id || null; },
    confirm(s, id) { const e = find(s, id); if (e) { e.status = "confirmed"; e.reasons = []; } },
    confirmBar(s, i) { for (const e of s.events) if (e.measure === i) { e.status = "confirmed"; e.reasons = []; } if (s.measures[i]) s.measures[i].status = "confirmed"; s.notices = (s.notices || []).filter(n => n.measure !== i); },
    tie(s, id) { const i = at(s, id), e = s.events[i], n = s.events[i + 1]; if (!e || e.kind !== "note") return; if (e.tieStart) { e.tieStart = false; if (n) n.tieStop = false; } else { if (!n || n.kind !== "note" || n.step !== e.step || n.octave !== e.octave) return; e.tieStart = true; n.tieStop = true; n.accidental = null; } touch(e); },
    slur(s, from, to) { let a = at(s, from), b = at(s, to); if (a < 0 || b < 0 || a === b) return; if (a > b) [a, b] = [b, a]; const x = s.events[a], y = s.events[b]; if (x.slurStart && y.slurStop) { x.slurStart = 0; y.slurStop = 0; } else { x.slurStart = 1; y.slurStop = 1; } touch(x); touch(y); },
    articulation(s, id, k) { const e = find(s, id); if (!e) return; e.articulation = e.articulation.includes(k) ? e.articulation.filter(x => x !== k) : e.articulation.concat(k); touch(e); },
    breath(s, id) { const e = find(s, id); if (e) { e.breath = !e.breath; touch(e); } },
    tuplet(s, ids, n) {
      const l = s.events.filter(e => ids.includes(e.id)); if (!l.length) return;
      if (l.every(e => e.tuplet)) { l.forEach(e => cutTuplet(s, e)); l.forEach(touch); return; }
      if (l.length < 2 || l.some(e => e.measure !== l[0].measure)) return; const g = { id: S.newId("t"), actual: n || l.length, normal: S.TUPLET_NORMAL[n || l.length] || 2 }; l.forEach(e => { cutTuplet(s, e); e.tuplet = Object.assign({}, g); len(e); touch(e); });
    },
    // bar line behind an event: cut the bar there, or join it with the next one
    split(s, id) { const i = at(s, id), e = s.events[i]; if (!e) return; const m = e.measure, k = s.events.findIndex((x, j) => j > i && x.measure === m); if (k < 0) return; s.events.forEach((x, j) => { if (x.measure > m || (x.measure === m && j > i)) x.measure++; }); const old = s.measures[m], neu = S.makeMeasure({ page: old.page, repeatEnd: old.repeatEnd, double: old.double, breakAfter: old.breakAfter, status: "edited" }); old.repeatEnd = 0; old.double = false; old.breakAfter = false; old.status = "edited"; if (old.bbox && e.bbox) { const [x, y, w, h] = old.bbox, c = e.bbox[0] + e.bbox[2] * 1.4; if (c > x && c < x + w) { neu.bbox = [c, y, x + w - c, h]; old.bbox = [x, y, c - x, h]; } } s.measures.splice(m + 1, 0, neu); shiftNotices(s, m, 1); },
    join(s, i) { const a = s.measures[i], b = s.measures[i + 1]; if (!a || !b) return; s.events.forEach(x => { if (x.measure > i) x.measure--; }); a.repeatEnd = b.repeatEnd; a.double = b.double; a.breakAfter = b.breakAfter; a.status = "edited"; if (a.bbox && b.bbox && a.page === b.page && Math.abs(a.bbox[1] - b.bbox[1]) < a.bbox[3] / 2) a.bbox = [a.bbox[0], a.bbox[1], b.bbox[0] + b.bbox[2] - a.bbox[0], a.bbox[3]]; s.measures.splice(i + 1, 1); shiftNotices(s, i, -1); },
    removeBar(s, i) { if (s.measures.length < 2) return; s.events = s.events.filter(e => e.measure !== i); s.events.forEach(e => { if (e.measure > i) e.measure--; }); s.measures.splice(i, 1); s.notices = (s.notices || []).filter(n => n.measure !== i); shiftNotices(s, i, -1); },
    bar(s, i, o) { Object.assign(s.measures[i], o, { status: "edited" }); },
    key(s, i, fifths, mode = "major") { const k = { fifths, mode, status: "confirmed" }; if (i <= 0) s.keySignature = k; else s.measures[i].key = k; },
    time(s, i, beats, unit, symbol = null) { const v = { beats, unit, symbol, status: "confirmed" }; if (i <= 0) s.timeSignature = v; else s.measures[i].time = v; wholeRests(s); },
    clearChange(s, i, what) { s.measures[i][what] = null; if (what === "time") wholeRests(s); },
    tempo(s, bpm) { s.tempo = { bpm, status: "confirmed" }; },
    ignore(s, k) { s.notices.splice(k, 1); }
  };
  function shiftNotices(s, i, d) { for (const n of s.notices || []) if (n.measure != null && n.measure > i) n.measure += d; }
  // a whole rest alone fills its bar, whatever the metre
  function wholeRests(s) { s.measures.forEach((m, i) => { const l = S.eventsOf(s, i); if (l.length === 1 && l[0].kind === "rest" && l[0].type === "whole") l[0].duration = S.barTicks(S.contextAt(s, i).time); }); }

  /* apply(score, "pitch", ...args) -> {score, result}: the given score is left as it was. */
  function apply(score, name, ...args) { const s = clone(score), result = ops[name](s, ...args); done(s); return { score: s, result }; }

  /* A page was read again: what a person had corrected or approved is put back into the new reading. */
  function carryOver(old, neu) {
    if (!old) return neu; const mid = b => [b[0] + b[2] / 2, b[1] + b[3] / 2], close = (a, b) => { const p = mid(a.bbox), q = mid(b.bbox); return Math.abs(p[0] - q[0]) < Math.max(a.bbox[2], b.bbox[2]) * .6 && Math.abs(p[1] - q[1]) < Math.max(a.bbox[3], b.bbox[3]) * 1.6; };
    const s = neu, map = new Map(); let kept = 0, lost = 0;
    for (const r of old.removed || []) { const i = s.events.findIndex(e => e.bbox && e.page === r.page && close(e, r)); if (i >= 0) s.events.splice(i, 1); }
    s.removed = old.removed || [];
    const FIELDS = ["kind", "step", "octave", "accidental", "type", "dots", "articulation", "breath", "dynamics", "status"];
    old.events.forEach((o, i) => {
      if (o.bbox) { const e = s.events.find(e => e.bbox && e.page === o.page && close(e, o) && !map.has(e)); if (e) map.set(e, o); if (o.status !== "confirmed" && o.status !== "edited") return; if (!e) { lost++; return; } for (const f of FIELDS) e[f] = clone(o[f] === undefined ? null : o[f]); e.articulation = e.articulation || []; e.reasons = []; e.tieStart = o.tieStart; e.tieStop = o.tieStop; e.slurStart = o.slurStart; e.slurStop = o.slurStop; if (!e.tuplet !== !o.tuplet) e.tuplet = clone(o.tuplet); if (e.kind === "rest" && e.type === "whole" && o.duration !== S.ticksOf("whole")) e.duration = o.duration; else len(e); e.id = o.id; kept++; return; }
      if (o.status !== "edited" && o.status !== "confirmed") return; // added by hand: goes behind the same neighbour as before
      const prev = old.events.slice(0, i).reverse().find(x => x.measure === o.measure && s.events.some(e => e.id === x.id || map.get(e) === x)), t = prev && s.events.find(e => e.id === prev.id || map.get(e) === prev), n = Object.assign(clone(o), { measure: t ? t.measure : Math.min(o.measure, s.measures.length - 1) });
      const k = t ? s.events.indexOf(t) + 1 : s.events.findIndex(e => e.measure >= n.measure); s.events.splice(k < 0 ? s.events.length : k, 0, n); kept++;
    });
    if (old.keySignature.status === "confirmed") s.keySignature = old.keySignature; if (old.timeSignature.status === "confirmed") s.timeSignature = old.timeSignature; if (old.tempo.status === "confirmed") s.tempo = old.tempo;
    s.metadata = clone(old.metadata); s.instrument = clone(old.instrument); done(s); s.carried = { kept, lost }; return s;
  }
  return { apply, carryOver, ops: Object.keys(ops) };
});
