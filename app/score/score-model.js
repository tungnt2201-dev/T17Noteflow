/* Score Model (t17.score/1): the one structure shared by music scanning, MusicXML import, review and practice.
   Durations are whole ticks (1680 per quarter, the same unit core.js writes to MusicXML), never rounded decimals.
   Works in the browser (window.NoteFlowScore), in a worker and in Node. */
(function (root, make) {
  if (typeof module !== "undefined" && module.exports) module.exports = make(require("../core.js"));
  else root.NoteFlowScore = make(root.NoteFlowCore);
})(typeof self !== "undefined" ? self : globalThis, function (Core) {
  "use strict";

  const SCHEMA = "t17.score/1", TPQ = 1680;
  const LETTERS = "CDEFGAB", BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SHARPS = "FCGDAEB", FLATS = "BEADGCF";
  const STATUS = ["auto", "uncertain", "edited", "confirmed", "unresolved"];
  // written length of a note head: ticks without dots
  const TYPE_TICKS = { whole: 6720, half: 3360, quarter: 1680, eighth: 840, "16th": 420, "32nd": 210, "64th": 105 };
  const TUPLET_NORMAL = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 6, 9: 8 };
  const REST_NAME = { 6720: "Rw", 3360: "Rh", 1680: "Rq", 840: "Re", 420: "Rs" };
  const ACC_TEXT = { "1": "#", "2": "##", "-1": "b", "-2": "bb", "0": "n" };
  const ARTIC = { staccato: ".", accent: ">", marcato: "^", tenuto: "=", fermata: "fer", trill: "tr", scoop: "/", fall: "\\", doit: "^/", gliss: "gl" };

  const midiOf = (step, alter, octave) => 12 * (octave + 1) + BASE[step] + (alter || 0);
  const keyAlter = (fifths, step) => fifths > 0 ? (SHARPS.indexOf(step) < fifths ? 1 : 0) : (FLATS.indexOf(step) < -fifths ? -1 : 0);
  const barTicks = time => time.beats * 4 * TPQ / time.unit;

  let seq = 0;
  const newId = p => p + Date.now().toString(36) + (seq++).toString(36);

  function create(init = {}) {
    return Object.assign({
      schema: SCHEMA,
      metadata: { title: "", subtitle: "", composer: "" },
      instrument: { id: "alto sax", range: "standard" },
      sourcePitch: null, // written | concert | preserve: chosen by the user before the notes are used
      keySignature: { fifths: 0, mode: "major", status: "unresolved" },
      timeSignature: { beats: 4, unit: 4, symbol: null, status: "unresolved" },
      tempo: { bpm: null, status: "unresolved" },
      clef: "treble",
      pages: [], measures: [], events: [], notices: []
    }, init);
  }

  function makeMeasure(o = {}) {
    return Object.assign({ id: newId("m"), index: 0, page: null, bbox: null, key: null, time: null, repeatStart: false, repeatEnd: 0,
      volta: null, double: false, breakAfter: false, pickup: false, status: "auto" }, o);
  }

  // type + dots + tuplet -> ticks
  function ticksOf(type, dots = 0, tuplet = null) {
    const base = TYPE_TICKS[type]; if (!base) return 0;
    const t = base * (2 - 1 / 2 ** dots);
    return tuplet ? t * tuplet.normal / tuplet.actual : t;
  }
  function typeOfTicks(t) {
    for (const [type, base] of Object.entries(TYPE_TICKS)) for (const dots of [0, 1, 2]) if (base * (2 - 1 / 2 ** dots) === t) return { type, dots };
    return null;
  }

  function makeEvent(o) {
    const e = Object.assign({
      id: newId("e"), kind: "note", step: null, alter: 0, octave: null, accidental: null, // accidental: the sign printed in front of the note, if any
      type: "quarter", dots: 0, tuplet: null, duration: 0, onset: 0, measure: 0,
      articulation: [], tieStart: false, tieStop: false, slurStart: 0, slurStop: 0, breath: false, dynamics: null,
      page: null, bbox: null, engine: null, confidence: null, status: "auto", reasons: []
    }, o);
    if (!e.duration) e.duration = ticksOf(e.type, e.dots, e.tuplet);
    return e;
  }

  const eventsOf = (score, i) => score.events.filter(e => e.measure === i);
  // key and time signature in force at bar i
  function contextAt(score, i) {
    let key = score.keySignature, time = score.timeSignature;
    for (let k = 0; k <= i && k < score.measures.length; k++) { const m = score.measures[k]; if (m.key) key = m.key; if (m.time) time = m.time; }
    return { key, time };
  }

  // Recompute everything that follows from the order of events: bar numbers, onsets and sounding pitches.
  // Accidentals: a printed sign holds to the end of the bar for its line or space; ties carry it over the bar line.
  function refresh(score, { pitches = false } = {}) {
    score.measures.forEach((m, i) => { m.index = i; });
    score.events.sort((a, b) => a.measure - b.measure); // stable: keeps the order inside a bar
    const shift = score.instrument && score.instrument.id === "alto sax" && score.sourcePitch !== "preserve" ? -9 : 0;
    let bar = -1, onset = 0, state = {}, key = score.keySignature, prev = null;
    for (const e of score.events) {
      if (e.measure !== bar) { bar = e.measure; onset = 0; state = {}; key = contextAt(score, bar).key; }
      e.onset = onset;
      if (!e.grace) onset += e.duration;
      if (e.kind === "note") {
        const at = e.step + e.octave;
        if (pitches) {
          if (e.accidental != null) e.alter = e.accidental;
          else if (e.tieStop && prev && prev.step === e.step && prev.octave === e.octave) e.alter = prev.alter;
          else e.alter = at in state ? state[at] : keyAlter(key.fifths, e.step);
          if (!(e.tieStop && e.accidental == null)) state[at] = e.alter;
        }
        e.written = score.sourcePitch === "concert" ? null : midiOf(e.step, e.alter, e.octave);
        e.sounding = score.sourcePitch === "concert" ? midiOf(e.step, e.alter, e.octave) : e.written + shift;
        prev = e;
      } else prev = null;
    }
    return score;
  }

  // ---------- score -> NoteFlow text ----------
  const beatText = ticks => { const b = ticks / TPQ; return b === 1 ? "" : String(+b.toFixed(6)); };
  const KEY_NAMES = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"], MINOR_NAMES = ["Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#", "G#", "D#", "A#"];
  const keyText = k => `${(k.mode === "minor" ? MINOR_NAMES : KEY_NAMES)[k.fifths + 7]} ${k.mode === "minor" ? "minor" : "major"}`;
  const timeText = t => t.symbol === "common" ? "C" : t.symbol === "cut" ? "C|" : `${t.beats}/${t.unit}`;

  function eventText(e, needAcc) {
    const d = e.tuplet ? ticksOf(e.type, e.dots) : e.duration;
    let s;
    if (e.kind === "rest") s = !e.tuplet && REST_NAME[d] || `${beatText(d)}R`;
    else s = `${beatText(d)}${e.step}${needAcc ? ACC_TEXT[String(e.alter)] : ""}${e.octave}`;
    s += (e.articulation || []).map(a => ARTIC[a] || "").join("");
    if (e.tieStart) s += "~";
    return "(".repeat(e.slurStart || 0) + s + ")".repeat(e.slurStop || 0);
  }

  /* Returns {text, spans}: spans[id] = [start, end] of every event in the text, so a note can be selected
     on the photo, in the text and on the engraved score at the same time. */
  function toNoteFlow(score, opts = {}) {
    const md = score.metadata || {}, head = [];
    if (md.title) head.push(`Title=${md.title}`);
    if (md.subtitle) head.push(`Subtitle=${md.subtitle}`);
    if (md.composer) head.push(`Composer=${md.composer}`);
    if (md.lyricist) head.push(`Lyricist=${md.lyricist}`);
    if (score.instrument && score.instrument.id === "alto sax" && score.sourcePitch !== "preserve") {
      head.push("Instrument=alto sax", `Pitch=${score.sourcePitch === "concert" ? "concert" : "written"}`);
      if (score.instrument.range && score.instrument.range !== "standard") head.push(`Range=${score.instrument.range}`);
    }
    if (score.clef === "bass") head.push("Clef=bass"); else head.push("Clef=treble");
    head.push(`Time=${timeText(score.timeSignature)}`, `Key=${keyText(score.keySignature)}`, `Tempo=${(score.tempo && score.tempo.bpm) || 80}`);
    let text = head.join("\n") + "\n\n"; const spans = {}, bars = [];
    let line = text.length;
    score.measures.forEach((m, i) => {
      const { key } = contextAt(score, i), state = {}, evs = eventsOf(score, i);
      if (text.length === line && !m.repeatStart) text += "| ";
      if (m.repeatStart) text += "|: ";
      const from = text.length;
      if (m.volta) text += `[${m.volta.join(",")} `;
      if (m.key) text += `@key=${keyText(m.key).replace(" ", "")} `;
      if (m.time) text += `@time=${timeText(m.time)} `;
      evs.forEach((e, k) => {
        const next = evs[k + 1];
        if (e.dynamics) text += `@${e.dynamics} `;
        let need = false;
        if (e.kind === "note") {
          const at = e.step + e.octave, inForce = at in state ? state[at] : keyAlter(key.fifths, e.step);
          need = !e.tieStop && (e.alter !== inForce || e.accidental != null);
          if (!e.tieStop) state[at] = e.alter;
        }
        const s = e.grace ? `{${eventText(e, need)}}` : eventText(e, need);
        spans[e.id] = [text.length, text.length + s.length];
        text += s;
        if (e.breath) text += " '";
        const joined = e.tuplet && next && next.tuplet && next.tuplet.id === e.tuplet.id;
        text += joined ? "_" : e.grace ? "" : " ";
      });
      if (!evs.length) text += "";
      bars.push([from, text.length]);
      const nextStart = score.measures[i + 1] && score.measures[i + 1].repeatStart;
      if (m.repeatEnd) text += m.repeatEnd > 2 ? `:|x${m.repeatEnd}` : ":|"; else if (m.double) text += "||"; else if (!nextStart || m.breakAfter) text += "|";
      if (m.breakAfter && i < score.measures.length - 1) { text += opts.keepLines === false ? "\n" : " //\n"; line = text.length; } else text += " ";
    });
    return { text: text.replace(/ +$/, "") + "\n", spans, bars };
  }

  // ---------- NoteFlow text -> score ----------
  const TYPE_ART = { stac: "staccato", accent: "accent", marcato: "marcato", tenuto: "tenuto", fer: "fermata", trill: "trill", scoop: "scoop", fall: "fall", doit: "doit", gliss: "gliss" };
  function fromParsed(p) {
    const score = create({ metadata: { title: p.meta.title || "", subtitle: p.meta.subtitle || "", composer: p.meta.composer || "", lyricist: p.meta.lyricist || "" }, clef: p.clef });
    const sig = k => ({ fifths: k.fifths, mode: k.mode, status: "confirmed" }), tim = t => ({ beats: t.beats, unit: t.unit, symbol: t.symbol || null, status: "confirmed" });
    score.instrument = { id: p.instr ? "alto sax" : null, range: (p.meta.range || "standard").toLowerCase() };
    score.sourcePitch = p.instr ? "written" : "preserve"; // the parser has already moved concert pitch to written pitch
    score.keySignature = sig(p.key); score.timeSignature = tim(p.time); score.tempo = { bpm: p.tempo || null, status: p.tempo ? "confirmed" : "unresolved" };
    p.measures.forEach((m, i) => {
      score.measures.push(makeMeasure({ index: i, key: m.keyChange ? sig(m.key) : null, time: m.timeChange ? tim(m.time) : null, repeatStart: !!m.repeatStart,
        repeatEnd: m.repeatEnd || 0, volta: m.volta || null, double: m.style === "light-light", breakAfter: !!m.breakAfter, pickup: !!m.pickup, status: "confirmed" }));
      for (const q of m.pieces) {
        const e = makeEvent({ kind: q.kind, type: q.type, dots: q.dots, measure: i, status: "confirmed", duration: Math.round(q.dur * TPQ),
          tuplet: q.tup ? { id: q.tup.id, actual: q.tup.actual, normal: q.tup.normal } : null, breath: !!q.breath });
        if (q.grace) { e.grace = true; e.duration = 0; }
        if (q.kind === "note") Object.assign(e, { step: q.step, alter: q.alter || 0, octave: q.octave, accidental: q.showAcc, tieStart: !!q.tieOut, tieStop: !!q.tieIn,
          slurStart: (q.slurStart || []).length, slurStop: (q.slurStop || []).length });
        if (q.art) e.articulation = Object.keys(q.art).map(k => TYPE_ART[k]);
        const dyn = (q.dirsBefore || []).find(d => d.k === "dyn"); if (dyn) e.dynamics = dyn.v;
        e.src = q.src;
        score.events.push(e);
      }
    });
    return refresh(score);
  }
  const fromNoteFlow = text => fromParsed(Core.parse(text));

  // ---------- pitch modes ----------
  // Concert pitch to alto sax written pitch: a major sixth up (+9 semitones), keeping the spelling correct.
  function concertToWritten(score) {
    if (score.sourcePitch === "written") return score; // never transpose twice
    let letters = 5;
    const move = k => { let f = k.fifths + 3; letters = 5; if (f > 7) { f -= 12; letters = 6; } return Object.assign({}, k, { fifths: f }); };
    const lettersOf = k => k.fifths + 3 > 7 ? 6 : 5;
    const per = score.measures.map((m, i) => lettersOf(contextAt(score, i).key));
    score.keySignature = move(score.keySignature);
    for (const m of score.measures) if (m.key) m.key = move(m.key);
    for (const e of score.events) {
      if (e.kind !== "note") continue;
      const up = per[e.measure] || letters, target = midiOf(e.step, e.alter, e.octave) + 9, i = LETTERS.indexOf(e.step) + up;
      e.step = LETTERS[i % 7]; e.octave += Math.floor(i / 7);
      e.alter = target - midiOf(e.step, 0, e.octave);
      if (e.accidental != null) e.accidental = e.alter;
    }
    score.sourcePitch = "written";
    return refresh(score);
  }
  function setPitchMode(score, mode) {
    if (mode !== "preserve") score.instrument = Object.assign({ range: "standard" }, score.instrument, { id: "alto sax" });
    if (mode === "concert") { score.sourcePitch = "concert"; return concertToWritten(score); }
    score.sourcePitch = mode; return refresh(score);
  }

  return { SCHEMA, TPQ, STATUS, TYPE_TICKS, TUPLET_NORMAL, LETTERS, create, makeMeasure, makeEvent, eventsOf, contextAt, refresh, toNoteFlow, eventText, fromParsed, fromNoteFlow,
    concertToWritten, setPitchMode, midiOf, keyAlter, barTicks, ticksOf, typeOfTicks, keyText, timeText, newId };
});
