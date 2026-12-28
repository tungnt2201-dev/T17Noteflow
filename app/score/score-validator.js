/* Checks a Score Model and reports what a person should look at. It never changes the score:
   a bar that does not add up is reported, no note or rest is ever invented to fill it. */
(function (root, make) {
  if (typeof module !== "undefined" && module.exports) module.exports = make(require("../core.js"), require("./score-model.js"));
  else root.NoteFlowValidator = make(root.NoteFlowCore, root.NoteFlowScore);
})(typeof self !== "undefined" ? self : globalThis, function (Core, Score) {
  "use strict";
  const { TPQ } = Score;
  const beats = t => String(+(t / TPQ).toFixed(3));

  // -> [{code, level: "error" | "warn" | "info", measure, event, data}]; the wording lives in the user interface
  function validate(score) {
    const out = [], add = (code, level, measure, event, data) => out.push({ code, level, measure, event: event || null, data: data || {} });
    if (score.clef && score.clef !== "treble") add("clef", "error", null, null, { clef: score.clef });
    if (score.keySignature.status === "unresolved") add("key-unresolved", "error", null, null);
    if (score.timeSignature.status === "unresolved") add("time-unresolved", "error", null, null);
    if (!score.tempo.bpm) add("no-tempo", "info", null, null);
    const range = Core.SAX_RANGES[(score.instrument && score.instrument.range) || "standard"] || Core.SAX_RANGES.standard, n = score.measures.length;
    const sax = score.instrument && score.instrument.id === "alto sax";
    const byBar = score.measures.map(() => []); score.events.forEach(e => byBar[e.measure] && byBar[e.measure].push(e));
    const sum = i => byBar[i].reduce((a, e) => a + (e.grace ? 0 : e.duration), 0);

    let open = 0;
    const notes = score.events.filter(e => !e.grace);
    score.measures.forEach((m, i) => {
      const { time } = Score.contextAt(score, i), cap = Score.barTicks(time), total = sum(i), evs = byBar[i];
      if (!evs.length) add("empty-bar", "error", i);
      else if (total > cap) add("bar-long", "error", i, null, { has: beats(total), needs: beats(cap) });
      else if (total < cap) {
        // a short first bar is a pickup; a repeat or the last bar may complete it
        const first = i === 0, last = i === n - 1;
        if (first) add("pickup", "info", i, null, { has: beats(total) });
        else if (last && sum(0) < cap && total + sum(0) === cap) add("pickup-end", "info", i);
        else if ((m.repeatEnd || (score.measures[i + 1] && score.measures[i + 1].repeatStart) || m.repeatStart) && evs.length) add("bar-split", "warn", i, null, { has: beats(total), needs: beats(cap) });
        else add("bar-short", "error", i, null, { has: beats(total), needs: beats(cap) });
      }
      for (const e of evs) {
        if (e.status === "unresolved") add("unresolved", "error", i, e.id, { reasons: e.reasons });
        else if (e.status === "uncertain") add("uncertain", "warn", i, e.id, { reasons: e.reasons });
        if (!(e.duration > 0) && !e.grace) add("duration", "error", i, e.id);
        if (e.kind !== "note") continue;
        if (!e.step || e.octave == null) { add("pitch", "error", i, e.id); continue; }
        if (Math.abs(e.alter) > 2) add("accidental", "error", i, e.id);
        if (sax && e.written != null && (e.written < range.low || e.written > range.high)) add("range", "warn", i, e.id, { note: `${e.step}${{ "1": "#", "-1": "b", "2": "##", "-2": "bb" }[e.alter] || ""}${e.octave}`, range: range.text });
      }
    });
    notes.forEach((e, k) => {
      if (e.tieStart) {
        const x = notes[k + 1];
        if (!x || x.kind !== "note" || x.step !== e.step || x.octave !== e.octave || x.alter !== e.alter) add("tie", "error", e.measure, e.id);
      }
      open += e.slurStart || 0;
      for (let q = 0; q < (e.slurStop || 0); q++) { if (open > 0) open--; else add("slur", "warn", e.measure, e.id); }
    });
    if (open > 0) add("slur-open", "warn", null, null);
    // tuplets must be complete groups
    const groups = new Map(); score.events.forEach(e => { if (e.tuplet) groups.set(e.tuplet.id, (groups.get(e.tuplet.id) || []).concat(e)); });
    groups.forEach(g => { if (g.length !== g[0].tuplet.actual) add("tuplet", "warn", g[0].measure, g[0].id); });
    // things seen on the page that this version cannot turn into notes
    (score.notices || []).forEach(x => add("notice", "warn", x.measure ?? null, null, x));
    return out;
  }
  const barStatus = (score, i, issues) => {
    const evs = Score.eventsOf(score, i), mine = issues.filter(x => x.measure === i);
    if (mine.some(x => x.level === "error")) return "error";
    if (evs.length && evs.every(e => e.status === "confirmed" || e.status === "edited")) return "confirmed";
    if (mine.some(x => x.level === "warn")) return "uncertain";
    return "auto";
  };
  return { validate, barStatus };
});
