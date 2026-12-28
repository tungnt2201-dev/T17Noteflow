/* NoteFlow core: text notation -> score model -> MusicXML.
   Works in the browser (window.NoteFlowCore) and in Node (module.exports). */
(function (root) {
  "use strict";

  const DIV = 1680; // divisions per quarter note (divisible by 16, 3, 5, 7)

  // ---------- keys ----------
  const MAJOR = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, "F#": 6, "C#": 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7 };
  const MINOR = { A: 0, E: 1, B: 2, "F#": 3, "C#": 4, "G#": 5, "D#": 6, "A#": 7, D: -1, G: -2, C: -3, F: -4, Bb: -5, Eb: -6, Ab: -7 };
  const SHARP_ORDER = "FCGDAEB", FLAT_ORDER = "BEADGCF";

  function parseKey(str) {
    const m = String(str || "C major").trim().match(/^([A-Ga-g])([#b]?)\s*(major|minor|maj|min|m|trưởng|thứ)?$/i);
    if (!m) throw new Error(`Không hiểu hóa biểu "${str}" (ví dụ: D major, F# minor, Bb major)`);
    const tonic = m[1].toUpperCase() + (m[2] || "");
    const mode = /^(minor|min|m|thứ)$/i.test(m[3] || "") ? "minor" : "major";
    const table = mode === "major" ? MAJOR : MINOR;
    if (!(tonic in table)) throw new Error(`Hóa biểu "${str}" không có trong hệ thống giọng chuẩn`);
    const fifths = table[tonic];
    const alters = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
    if (fifths > 0) for (let i = 0; i < fifths; i++) alters[SHARP_ORDER[i]] = 1;
    if (fifths < 0) for (let i = 0; i < -fifths; i++) alters[FLAT_ORDER[i]] = -1;
    return { label: `${tonic} ${mode}`, tonic, mode, fifths, alters };
  }

  function parseTime(str) {
    const s = String(str || "4/4").trim();
    if (/^c$/i.test(s)) return { beats: 4, unit: 4, symbol: "common" };
    if (/^c\|$/i.test(s)) return { beats: 2, unit: 2, symbol: "cut" };
    const m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (!m || ![1, 2, 4, 8, 16].includes(+m[2])) throw new Error(`Chỉ số nhịp không hợp lệ: "${str}"`);
    return { beats: +m[1], unit: +m[2] };
  }

  // ---------- durations ----------
  // value in quarter notes -> engraved type
  const TYPES = [
    [6, "whole", 1], [4, "whole", 0], [3.5, "half", 2], [3, "half", 1], [2, "half", 0],
    [1.75, "quarter", 2], [1.5, "quarter", 1], [1, "quarter", 0], [0.75, "eighth", 1], [0.5, "eighth", 0],
    [0.375, "16th", 1], [0.25, "16th", 0], [0.1875, "32nd", 1], [0.125, "32nd", 0], [0.0625, "64th", 0]
  ];
  const TUPLET_NORMAL = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 6, 9: 8 };
  const BEAMS = { eighth: 1, "16th": 2, "32nd": 3, "64th": 4 };
  const eq = (a, b) => Math.abs(a - b) < 1e-6;

  function typeOf(d) { const t = TYPES.find(t => eq(t[0], d)); return t ? { type: t[1], dots: t[2] } : null; }
  // split an arbitrary duration into engraveable pieces (largest first)
  function decompose(d) {
    const out = []; let rem = d, guard = 0;
    while (rem > 1e-6 && guard++ < 20) {
      const t = TYPES.find(t => t[0] <= rem + 1e-6 && t[2] === 0) || TYPES[TYPES.length - 1];
      const exact = TYPES.find(t => eq(t[0], rem));
      const pick = exact || t;
      out.push(pick[0]); rem -= pick[0];
    }
    return out;
  }

  // ---------- tokenizer ----------
  const HEADER_RE = /^\s*(key|time|title|composer|tempo|clef|subtitle|lyricist|arranger|instrument|pitch|range)\s*=\s*(.*)$/i;

  function tokenize(text) {
    const meta = {}, tokens = [];
    let pos = 0;
    for (const line of String(text).split("\n")) {
      const h = line.match(HEADER_RE);
      if (h) meta[h[1].toLowerCase()] = h[2].trim();
      else if (!(/^\s*#/.test(line) || (/^\s*%/.test(line) && !/^[\s%|:x\d]*$/.test(line)))) {
        const re = /\/\/|\|\||\|:|:\|(?:x\d+)?|\||"[^"]*"|(?:(?!:\|)[^\s|])+/g; let m;
        while ((m = re.exec(line))) tokens.push({ t: m[0], start: pos + m.index, end: pos + m.index + m[0].length });
      }
      pos += line.length + 1;
    }
    return { meta, tokens };
  }

  const ACC = { "#": 1, "##": 2, x: 2, b: -1, bb: -2, n: 0 };
  const REST_CODES = { r: 1, rest: 1, rw: 4, rh: 2, rq: 1, re: 0.5, rs: 0.25 };
  const num = s => parseFloat(String(s).replace(",", "."));

  const ART_KEYS = { ".": "stac", ">": "accent", "^": "marcato", "=": "tenuto", "^/": "doit", fer: "fer", tr: "trill", gl: "gliss", "/": "scoop", "\\": "fall" };
  function parseEvent(raw) {
    let s = raw, tie = false;
    if (s.endsWith("~")) { tie = true; s = s.slice(0, -1); }
    // articulation / ornament suffixes: B4. B4> B4^ B4= B4fer B4tr B4gl B4/ B4\ B4^/
    let art = null;
    const at = s.match(/([\dA-Za-z])((?:\^\/|\.|>|\^|=|fer|tr|gl|\/|\\)+)$/), sm = at && { index: at.index + 1, 1: at[2] }; // no look-behind: old web engines do not know it
    if (sm && sm.index > 0 && !/^\d+(?:[.,]\d+)?$/.test(s.slice(0, sm.index)) || (sm && /[A-Ga-g](?:##|bb|#|b|x|n)?\d$/.test(s.slice(0, sm.index)))) {
      art = {};
      for (const k of sm[1].match(/\^\/|\.|>|\^|=|fer|tr|gl|\/|\\/g)) art[ART_KEYS[k]] = true;
      s = s.slice(0, sm.index);
    }
    let m = s.match(/^(\d+(?:[.,]\d+)?)?(rest|rw|rh|rq|re|rs|r)$/i);
    if (m) return { kind: "rest", dur: m[1] ? num(m[1]) : REST_CODES[m[2].toLowerCase()], ...(art && art.fer ? { art: { fer: true } } : {}) };
    if (/^\d+(?:[.,]\d+)?$/.test(s) && !art) return { kind: "rest", dur: num(s) };
    m = s.match(/^(\d+(?:[.,]\d+)?)?([A-Ga-g])(##|bb|#|b|x|n|N|B)?(\d)$/);
    if (!m) throw new Error(`Ký hiệu không hợp lệ: "${raw}"`);
    let acc = m[3] || null;
    if (acc === "N") acc = "n"; if (acc === "B") acc = "b";
    const ev = { kind: "note", dur: m[1] ? num(m[1]) : 1, step: m[2].toUpperCase(), acc, octave: +m[4], tie };
    if (art) ev.art = art;
    return ev;
  }

  // ---------- parse to score model ----------
  function parse(text, opts = {}) {
    const { meta, tokens } = tokenize(text);
    const warnings = [];
    const key = parseKey(meta.key || "C major");
    const time = parseTime(meta.time || "4/4");
    const cap = time.beats * 4 / time.unit;
    const tempo = meta.tempo ? parseInt(meta.tempo, 10) : null;
    const clef = /^(bass|f|khóa fa)$/i.test(meta.clef || "") ? "bass" : "treble";
    const instr = parseInstrument(meta.instrument, meta.pitch, meta.range, warnings);
    let keyW = key;
    if (instr && instr.concert) { keyW = transposeKey(key, warnings); }

    // 1) source bars
    const newBar = () => ({ events: [], end: null, style: null, breakAfter: false, marks: [], endMarks: [], repeatStart: false, repeatEnd: 0, volta: null });
    const bars = []; let cur = newBar();
    let capNow = cap, groupId = 0, voltaNow = null, pendingDirs = [], lastEv = null;
    const closeBar = (tok, style) => {
      if (cur.events.length) {
        cur.end = tok ? tok.end : null; cur.style = style; cur.volta = voltaNow; bars.push(cur);
        if (cur.repeatEnd || style === "light-light") voltaNow = null;
        cur = newBar();
      } else { const { key, time } = cur; cur = newBar(); cur.key = key; cur.time = time; } // "@key=G |" still counts for the next bar
    };
    const slurStack = []; let pendingSlur = 0, lastNote = null;
    const closeSlurs = n => {
      for (let i = 0; i < n; i++) {
        if (!slurStack.length) { warnings.push('Có dấu ")" đóng dấu luyến nhưng chưa có "(" mở'); continue; }
        const num = slurStack.pop();
        if (lastNote) (lastNote.slurStop ||= []).push(num);
      }
    };
    const DYN = /^(ppp|pp|p|mp|mf|f|ff|fff|sfz|fp)$/i;
    for (let ti = 0; ti < tokens.length; ti++) {
      let tok = tokens[ti];
      if (tok.t === "|") { closeBar(tok, null); continue; }
      if (tok.t === "||") { closeBar(tok, "light-light"); continue; }
      if (tok.t === "|:") { const keep = cur.events.length ? null : cur; closeBar(tok, null); voltaNow = null; if (keep) { cur.marks = keep.marks; cur.endMarks = keep.endMarks; cur.key = keep.key; cur.time = keep.time; } cur.repeatStart = true; continue; }
      let rm = tok.t.match(/^:\|(?:x(\d+))?$/);
      if (rm) {
        const n = rm[1] ? +rm[1] : 2, tgt = cur.events.length ? cur : bars[bars.length - 1];
        if (!tgt) { warnings.push('Dấu ":|" đứng trước mọi ô nhịp nên bị bỏ qua'); continue; }
        if (n < 2) warnings.push(`":|x${n}" không có nghĩa (cần từ 2 lần trở lên)`);
        tgt.repeatEnd = Math.max(2, n); closeBar(tok, null); voltaNow = null; continue;
      }
      if ((rm = tok.t.match(/^\[(\d+(?:,\d+)*)$/))) { voltaNow = rm[1].split(",").map(Number); continue; }
      if (/^r(?:w)?\*\d+$/i.test(tok.t)) {
        const n = +tok.t.split("*")[1];
        if (cur.events.length) closeBar(tok, null);
        for (let k = 0; k < n; k++) {
          cur.events.push({ kind: "rest", dur: capNow, group: null, src: [tok.start, tok.end], raw: tok.t });
          closeBar(tok, null);
        }
        continue;
      }
      if (tok.t === "%") {
        const prev = cur.events.length ? null : bars[bars.length - 1];
        if (!prev) { warnings.push('Dấu "%" chép lại ô nhịp trước, nhưng chưa có ô nhịp nào trước đó'); continue; }
        cur.events = prev.events.filter(e => !e.grace).map(e => { const c = { ...e, tie: false, src: [tok.start, tok.end] }; delete c.tieIn; delete c.slurStart; delete c.slurStop; delete c.dirsBefore; delete c.dirsAfter; return c; });
        continue;
      }
      if (tok.t === "'" || tok.t === "’") { if (lastNote) lastNote.breath = true; else warnings.push("Dấu lấy hơi ' không đứng sau nốt nào"); continue; }
      if (tok.t[0] === "@") {
        const name = tok.t.slice(1).toLowerCase();
        const endMark = o => { const t = cur.events.length ? cur : bars[bars.length - 1] || cur; t.endMarks.push(o); };
        let dm;
        if (DYN.test(name)) pendingDirs.push({ k: "dyn", v: name });
        else if (name === "cresc(" || name === "dim(") pendingDirs.push({ k: "wedge", v: name === "cresc(" ? "crescendo" : "diminuendo" });
        else if (name === ")") { if (lastEv) (lastEv.dirsAfter ||= []).push({ k: "wedge", v: "stop" }); else warnings.push('"@)" không đứng sau nốt nào'); }
        else if (name === "text") {
          const nx = tokens[ti + 1];
          if (nx && nx.t[0] === '"') { pendingDirs.push({ k: "words", v: nx.t.replace(/^"|"$/g, "") }); ti++; }
          else warnings.push('@text cần chữ đặt trong dấu nháy kép, ví dụ @text "growl"');
        }
        else if (name === "rit") pendingDirs.push({ k: "words", v: "rit.", italic: true });
        else if (name === "atempo") pendingDirs.push({ k: "words", v: "a tempo", italic: true });
        else if ((dm = tok.t.match(/^@(key|time)=(.+)$/i))) { // new key / time signature from this bar on
          const what = dm[1].toLowerCase();
          if (cur.events.length) warnings.push(`"${tok.t}" phải đứng đầu ô nhịp nên bị bỏ qua`);
          else try {
            cur[what] = what === "key" ? parseKey(dm[2]) : parseTime(dm[2]);
            if (what === "time") capNow = cur.time.beats * 4 / cur.time.unit;
          } catch (e) { warnings.push(e.message); }
        }
        else if (name === "segno") cur.marks.push({ k: "segno" });
        else if (name === "coda") cur.marks.push({ k: "coda" });
        else if (name === "fine") endMark({ k: "fine" });
        else if (name === "tocoda") endMark({ k: "tocoda" });
        else if ((dm = name.match(/^(dc|ds)(?:-(fine|coda))?$/))) endMark({ k: dm[1], to: dm[2] || null });
        else warnings.push(`Lệnh "${tok.t}" chưa được hỗ trợ (xem tab Cú pháp)`);
        continue;
      }
      if (tok.t === "//") {
        if (cur.events.length) cur.breakAfter = true; else if (bars.length) bars[bars.length - 1].breakAfter = true;
        continue;
      }
      // ( and ) around notes open and close a slur: (b4 c4 d4)
      const pm = tok.t.match(/^(\(*)(.*?)(\)*)$/);
      const slurOpen = pm[1].length, slurClose = pm[3].length;
      tok = { ...tok, t: pm[2] };
      pendingSlur += slurOpen;
      // {A4}B4 : grace note(s) before the next note
      const gm = tok.t.match(/^\{([^}]*)\}(.*)$/);
      if (gm) {
        gm[1].split("-").filter(Boolean).forEach(gp => {
          const g = parseEvent(gp);
          if (g.kind !== "note") throw new Error(`Nốt hoa mỹ "${gp}" phải là nốt, không phải dấu lặng`);
          g.grace = true; g.gdur = g.dur; g.dur = 0; g.src = [tok.start, tok.end]; g.raw = gp; g.group = null;
          cur.events.push(g);
        });
        tok = { ...tok, t: gm[2] };
      }
      if (!tok.t) { closeSlurs(slurClose); continue; }
      // `_` joins notes into a tuplet (bracket + number); `-` joins them under one beam
      const isTuplet = /_(?=\(*(?:\d|[A-Ga-gRr]))/.test(tok.t);
      const parts = tok.t.split(isTuplet ? /[-_](?=\(*(?:\d|[A-Ga-gRr]))/ : /-(?=\(*(?:\d|[A-Ga-gRr]))/).filter(Boolean);
      const gid = parts.length > 1 ? ++groupId : null;
      const n = parts.length, normal = TUPLET_NORMAL[n];
      if (isTuplet && !normal) throw new Error(`Nhóm "${tok.t}" có ${n} nốt, chỉ hỗ trợ nhóm 2 đến 9 nốt nối bằng _`);
      parts.forEach((part, pi) => {
        // a slur may also begin or end inside the group: 0.5C5_(0.5D5_0.5E5 F5)
        const [, open, p, close] = part.match(/^(\(*)(.*?)(\)*)$/);
        pendingSlur += open.length;
        const ev = parseEvent(p);
        if (!(ev.dur > 0)) throw new Error(`Trường độ không hợp lệ: "${p}"`);
        ev.group = gid; ev.src = [tok.start, tok.end]; ev.raw = p;
        if (isTuplet) {
          if (!typeOf(ev.dur)) throw new Error(`Trường độ "${p}" trong nhóm _ phải là nốt chuẩn (4, 2, 1, 0.5, 0.25, có thể chấm dôi)`);
          ev.tup = { actual: n, normal, first: pi === 0, last: pi === n - 1, id: gid };
          ev.nom = ev.dur; ev.dur = ev.dur * normal / n;
        }
        if (ev.kind === "note") {
          while (pendingSlur > 0) {
            let num = 1; while (slurStack.includes(num)) num++;
            slurStack.push(num); (ev.slurStart ||= []).push(num); pendingSlur--;
          }
          lastNote = ev;
        }
        if (pendingDirs.length) { ev.dirsBefore = pendingDirs; pendingDirs = []; }
        lastEv = ev;
        cur.events.push(ev);
        closeSlurs(close.length);
      });
      closeSlurs(slurClose);
    }
    closeBar(null, null);
    if (slurStack.length) warnings.push('Có dấu "(" mở dấu luyến nhưng chưa được đóng bằng ")"');
    if (pendingSlur > 0) warnings.push('Dấu "(" ở cuối bài không có nốt phía sau');
    if (!bars.length) return { meta, key, time, tempo, clef, measures: [], warnings, cap, instr };

    // 2) fit bars to the time signature (pickup, overflow split with ties)
    const measures = [];
    let keyNow = key, timeNow = time, barCap = cap;
    bars.forEach((bar, bi) => {
      const keyChange = !!bar.key && bar.key.fifths !== keyNow.fifths, timeChange = !!bar.time && (bar.time.beats !== timeNow.beats || bar.time.unit !== timeNow.unit);
      if (bar.key) keyNow = bar.key;
      if (bar.time) { timeNow = bar.time; barCap = timeNow.beats * 4 / timeNow.unit; }
      const from = measures.length;
      fitBar(bar, bi, barCap, timeNow);
      for (let k = from; k < measures.length; k++) { measures[k].key = keyNow; measures[k].time = timeNow; measures[k].cap = barCap; }
      if (keyChange && measures[from]) measures[from].keyChange = true;
      if (timeChange && measures[from]) measures[from].timeChange = true;
    });
    function fitBar(bar, bi, cap, time) {
      const total = bar.events.reduce((a, e) => a + e.dur, 0);
      if (eq(total, cap) || total < cap) {
        if (total < cap - 1e-6) {
          if (bi === 0) bar.pickup = true;
          else if (bi < bars.length - 1) warnings.push(`Ô nhịp ${bi + 1} thiếu ${+(cap - total).toFixed(3)} phách`);
        }
        measures.push({ events: bar.events.map(e => ({ ...e })), srcEnd: bar.end, style: bar.style, breakAfter: bar.breakAfter, pickup: !!bar.pickup,
          repeatStart: bar.repeatStart, repeatEnd: bar.repeatEnd, marks: bar.marks, endMarks: bar.endMarks, volta: bar.volta });
        return;
      }
      warnings.push(`Ô nhịp ${bi + 1} có ${+total.toFixed(3)} phách (nhịp ${time.beats}/${time.unit} cần ${cap}) → đã tự chia ô nhịp và nối bằng dấu nối`);
      const firstIdx = measures.length;
      let m = { events: [], srcEnd: null, style: null, breakAfter: false }, fill = 0;
      for (const e of bar.events) {
        if (e.grace) { m.events.push({ ...e }); continue; }
        if (e.tup) { // tuplets are never cut at a barline
          m.events.push({ ...e }); fill += e.dur;
          if (e.tup.last && fill >= cap - 1e-6) { measures.push(m); m = { events: [], srcEnd: null, style: null, breakAfter: false }; fill = 0; }
          continue;
        }
        let rem = e.dur, first = true;
        while (rem > 1e-6) {
          const room = cap - fill, take = Math.min(room, rem);
          const piece = { ...e, dur: take };
          if (e.kind === "note") { piece.tieIn = !first || e.tieIn; piece.tie = rem - take > 1e-6 ? true : e.tie; }
          if (!first) { delete piece.slurStart; delete piece.dirsBefore; delete piece.art; }
          if (rem - take > 1e-6) { delete piece.slurStop; delete piece.dirsAfter; delete piece.breath; }
          m.events.push(piece); fill += take; rem -= take; first = false;
          if (eq(fill, cap)) { measures.push(m); m = { events: [], srcEnd: null, style: null, breakAfter: false }; fill = 0; }
        }
      }
      if (m.events.length) measures.push(m);
      const last = measures[measures.length - 1];
      last.srcEnd = bar.end; last.style = bar.style; last.breakAfter = bar.breakAfter;
      for (let k = firstIdx; k < measures.length; k++) measures[k].volta = bar.volta;
      measures[firstIdx].repeatStart = bar.repeatStart; measures[firstIdx].marks = bar.marks;
      last.repeatEnd = bar.repeatEnd; last.endMarks = bar.endMarks;
    }

    // 3) ties between consecutive notes (tie flag -> tieIn on next note of same pitch)
    const flat = measures.flatMap(m => m.events);
    flat.forEach((e, i) => {
      if (e.kind === "note" && e.tie) {
        const n = flat.slice(i + 1).find(q => !q.grace);
        if (n && n.kind === "note" && n.step === e.step && n.octave === e.octave) n.tieIn = true;
        else { e.tie = false; warnings.push(`Dấu nối "~" sau ${e.step}${e.octave} không có nốt cùng cao độ phía sau`); }
      }
    });

    // 4) per measure: pitch spelling, engraveable pieces, beams
    let carryAlter = null;
    measures.forEach((m, mi) => {
      const state = {}; // `${step}${oct}` -> alter in force
      const kAlt = (s) => m.key.alters[s], cap = m.cap;
      const pieces = [];
      let off = 0;
      for (const e of m.events) {
        let alter = null, showAcc = null;
        if (e.grace) {
          const k = e.step + e.octave, inForce = k in state ? state[k] : kAlt(e.step);
          alter = e.acc != null ? ACC[e.acc] : inForce;
          if (alter !== inForce) showAcc = alter;
          state[k] = alter;
          const gt = typeOf(e.gdur) || { type: "eighth", dots: 0 };
          pieces.push({ ...e, off, alter, showAcc, type: gt.type, dots: 0 });
          continue;
        }
        if (e.kind === "note") {
          const k = e.step + e.octave;
          const inForce = k in state ? state[k] : kAlt(e.step);
          if (e.tieIn && carryAlter != null) alter = carryAlter;
          else alter = e.acc != null ? ACC[e.acc] : inForce;
          // a tied continuation never repeats its accidental
          if (!e.tieIn) { if (alter !== inForce) showAcc = alter; state[k] = alter; }
          carryAlter = alter;
        }
        const ds = e.tup || typeOf(e.dur) ? [e.dur] : decompose(e.dur);
        ds.forEach((d, j) => {
          const p = { ...e, dur: d, off, alter, showAcc: j === 0 ? showAcc : null };
          if (j > 0) { delete p.slurStart; delete p.dirsBefore; delete p.art; }
          if (j < ds.length - 1) { delete p.slurStop; delete p.dirsAfter; delete p.breath; }
          if (e.kind === "note") {
            p.tieIn = j > 0 || e.tieIn;
            p.tieOut = j < ds.length - 1 || e.tie;
          }
          const t = typeOf(e.tup ? e.nom : d); p.type = t.type; p.dots = t.dots;
          pieces.push(p); off += d;
        });
      }
      // whole-measure rest
      if (pieces.length === 1 && pieces[0].kind === "rest" && eq(pieces[0].dur, cap) && !m.pickup) pieces[0].measureRest = true;
      assignBeams(pieces, m.time, cap, opts.autoBeam !== false);
      m.pieces = pieces;
    });
    // 5) instrument: concert pitch -> written pitch (alto sax = major 6th up), range check, glissando links
    let keyOut = key;
    if (instr) {
      if (instr.concert) {
        keyOut = keyW;
        const written = new Map([[key, keyW]]); // the same concert key always gets the same written key
        for (const m of measures) { if (!written.has(m.key)) written.set(m.key, transposeKey(m.key, warnings)); m.key = written.get(m.key); }
        applyTranspose(measures);
      }
      const bad = new Set();
      for (const m of measures) for (const p of m.pieces) if (p.kind === "note" && !p.grace) {
        const md = midiOf(p.step, p.alter || 0, p.octave);
        if (md < instr.low || md > instr.high) bad.add(`${p.step}${ACC_TXT[String(p.alter || 0)] || ""}${p.octave}`);
      }
      if (bad.size) warnings.push(`Ngoài âm vực ${instr.name} (${instr.rangeText}): ${[...bad].slice(0, 8).join(", ")} (nốt viết trên bản nhạc)`);
    }
    const fp = measures.flatMap(m => m.pieces).filter(p => p.kind === "note" && !p.grace);
    fp.forEach((p, i) => { if (p.art && p.art.gliss) { const n = fp[i + 1]; if (n) n.glissStop = true; else { warnings.push("Dấu gl ở nốt cuối bài không có nốt phía sau"); delete p.art.gliss; } } });
    return { meta, key: keyOut, time, tempo, clef, measures, warnings, cap, instr };
  }

  // ---------- instrument / transposition ----------
  const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, LETTERS = "CDEFGAB";
  const midiOf = (step, alter, oct) => 12 * (oct + 1) + BASE[step] + alter;
  // written range of the alto sax, lowest and highest MIDI note on the page
  const SAX_RANGES = {
    standard: { low: 58, high: 90, text: "Sib3 đến Fa#6" },
    "no-high-f#": { low: 58, high: 89, text: "Sib3 đến Fa6, kèn không có phím Fa# cao" },
    altissimo: { low: 58, high: 96, text: "Sib3 đến Đô7, gồm altissimo" }
  };
  function parseInstrument(name, pitch, range, warnings) {
    if (!name) return null;
    if (!/^(alto|asax|sax alto|alto sax|alto saxophone|saxophone alto|sax)$/i.test(name.trim()))
      throw new Error(`Instrument="${name}" chưa hỗ trợ (hiện có: alto sax)`);
    const id = (range || "standard").trim().toLowerCase(), R = SAX_RANGES[id];
    if (!R && warnings) warnings.push(`Range="${range}" chưa hỗ trợ (hiện có: ${Object.keys(SAX_RANGES).join(", ")})`);
    const { low, high, text } = R || SAX_RANGES.standard;
    return { name: "alto sax", semis: -9, dia: -5, low, high, rangeText: text,
      concert: /^(concert|c|âm thật|thực)$/i.test((pitch || "").trim()) };
  }
  function keyFromFifths(f, mode) {
    const t = mode === "minor" ? MINOR : MAJOR;
    const tonic = Object.keys(t).find(k => t[k] === f);
    return parseKey(`${tonic} ${mode}`);
  }
  function transposeKey(key, warnings) {
    let f = key.fifths + 3;
    const respelled = f > 7;
    if (respelled) { f -= 12; warnings.push(`Giọng ${key.label} khi chuyển lên cho alto sax thành giọng có quá nhiều dấu hóa, đã đổi sang tên đồng âm`); }
    const k = keyFromFifths(f, key.mode);
    k.letters = respelled ? 6 : 5; // letters up from concert to written: a sixth, or a (diminished) seventh when the key is respelled with flats
    return k;
  }
  function applyTranspose(measures) {
    for (const m of measures) {
      const state = {}, newKey = m.key;
      for (const p of m.pieces) {
        if (p.kind !== "note") continue;
        const idx = LETTERS.indexOf(p.step), up = newKey.letters, ni = (idx + up) % 7, no = p.octave + Math.floor((idx + up) / 7);
        const target = midiOf(p.step, p.alter || 0, p.octave) + 9;
        const na = target - midiOf(LETTERS[ni], 0, no);
        p.step = LETTERS[ni]; p.octave = no; p.alter = na; delete p.acc;
        const k = p.step + p.octave, inForce = k in state ? state[k] : newKey.alters[p.step];
        p.showAcc = !p.tieIn && na !== inForce ? na : null;
        if (!p.tieIn || !(k in state)) state[k] = na;
      }
    }
  }

  // ---------- playback order: repeats, voltas, D.C./D.S., coda ----------
  function playOrder(ms, from, to) {
    from = Math.max(0, from | 0); to = to == null ? ms.length - 1 : Math.min(ms.length - 1, to);
    const hasMark = (m, k) => [...(m.marks || []), ...(m.endMarks || [])].some(x => x.k === k);
    const out = []; const done = {}; let i = from, pass = 1, jumped = false, inVolta = false, vmax = -1, lastPass = 0, guard = 0;
    const secStart = j0 => { for (let j = j0; j >= from; j--) if (ms[j].repeatStart) return j; return from; };
    while (i >= 0 && i <= to && guard++ < 20000) {
      const m = ms[i];
      if (m.volta) { vmax = Math.max(vmax, i); if (!m.volta.includes(pass)) { i++; continue; } inVolta = true; }
      else if (inVolta && i > vmax) { inVolta = false; lastPass = pass; pass = 1; }
      out.push(i);
      const ends = m.endMarks || [];
      if (jumped) {
        if (ends.some(x => x.k === "fine")) break;
        if (ends.some(x => x.k === "tocoda")) { const c = ms.findIndex((q, j) => j > i && (q.marks || []).some(x => x.k === "coda")); if (c >= 0) { i = c; continue; } }
      } else {
        if (m.repeatEnd) {
          const c = (done[i] || 0) + 1;
          if (c < m.repeatEnd) { done[i] = c; pass = c + 1; i = secStart(i); continue; }
          done[i] = 0; pass = 1;
        }
        const j = ends.find(x => x.k === "dc" || x.k === "ds");
        if (j) { const t = j.k === "dc" ? from : ms.findIndex(q => hasMark(q, "segno")); if (t >= 0) { jumped = true; if (lastPass) pass = lastPass; i = t; continue; } }
      }
      i++;
    }
    return out;
  }

  function beamUnit(time) {
    if (time.unit === 8 && time.beats % 3 === 0) return 1.5;
    if (time.unit === 2) return 2;
    if (time.unit === 8) return 1;
    return 1;
  }

  function assignBeams(pieces, time, cap, auto) {
    const beamable = p => p.kind === "note" && !p.grace && BEAMS[p.type];
    const runs = []; let run = [];
    const flush = () => { if (run.length > 1) runs.push(run); run = []; };
    const unit = beamUnit(time);
    let lastKey = null;
    for (const p of pieces) {
      if (p.grace) continue;
      if (!beamable(p)) { flush(); lastKey = null; continue; }
      let k;
      if (p.group != null) k = "g" + p.group;
      else if (auto) k = "b" + Math.floor((p.off + 1e-6) / unit);
      else { flush(); lastKey = null; continue; }
      if (k !== lastKey) flush();
      run.push(p); lastKey = k;
    }
    flush();
    // 4/4: join two beat-groups of plain eighths into a half-bar beam
    if (auto && time.beats === 4 && time.unit === 4) {
      for (let i = 0; i < runs.length - 1; i++) {
        const a = runs[i], b = runs[i + 1];
        const plain = r => r.length === 2 && r.every(p => p.type === "eighth" && !p.dots && p.group == null);
        if (plain(a) && plain(b) && eq(a[0].off % 2, 0) && eq(b[0].off, a[0].off + 1)) { runs.splice(i, 2, a.concat(b)); }
      }
    }
    for (const r of runs) {
      r.forEach((p, i) => {
        p.beams = [];
        const n = BEAMS[p.type];
        for (let lvl = 1; lvl <= n; lvl++) {
          const has = q => q && BEAMS[q.type] >= lvl;
          const prev = has(r[i - 1]), next = has(r[i + 1]);
          let v;
          if (lvl === 1) v = i === 0 ? "begin" : i === r.length - 1 ? "end" : "continue";
          else if (prev && next) v = "continue";
          else if (!prev && next) v = "begin";
          else if (prev && !next) v = "end";
          else v = i === 0 ? "forward hook" : "backward hook";
          p.beams.push([lvl, v]);
        }
      });
    }
  }

  // ---------- line breaks ----------
  function computeBreaks(score, mode, n) {
    const ms = score.measures;
    const brk = ms.map(m => !!m.breakAfter);
    if (mode === "bars" && n > 0) {
      let c = 0;
      ms.forEach((m, i) => { if (!m.pickup) c++; if (brk[i]) c = 0; else if (c >= n) { brk[i] = true; c = 0; } });
    } else if (mode === "notes" && n > 0) {
      let c = 0;
      ms.forEach((m, i) => {
        const k = m.pieces.length;
        if (c > 0 && c + k > n && i > 0 && !brk[i - 1]) { brk[i - 1] = true; c = 0; }
        c += k;
        if (brk[i]) c = 0;
      });
    }
    return brk;
  }

  // ---------- MusicXML ----------
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const ACC_NAME = { "1": "sharp", "-1": "flat", "0": "natural", "2": "double-sharp", "-2": "flat-flat" };

  const SOLF = { C: "Đô", D: "Rê", E: "Mi", F: "Fa", G: "Son", A: "La", B: "Si" };
  const ACC_TXT = { "1": "#", "-1": "b", "2": "##", "-2": "bb", "0": "" };
  // text printed under a note: letter name, Vietnamese solfège, or the typed token
  function noteLabel(p, kind) {
    const acc = ACC_TXT[String(p.alter || 0)] || "";
    if (kind === "name") return p.step + acc + p.octave;
    if (kind === "solf") return SOLF[p.step] + acc;
    if (kind === "solf8") return SOLF[p.step] + acc + p.octave;
    if (kind === "raw") return (p.raw || "").replace(/~$/, "");
    return "";
  }

  const tupMod = p => p.tup ? `<time-modification><actual-notes>${p.tup.actual}</actual-notes><normal-notes>${p.tup.normal}</normal-notes></time-modification>` : "";
  const tupBrackets = p => !p.tup ? "" : (p.tup.first ? '<tuplet type="start" bracket="yes" show-number="actual"/>' : "") + (p.tup.last ? '<tuplet type="stop"/>' : "");
  const tupNote = p => p.tup ? `<notations>${tupBrackets(p)}</notations>` : "";
  // articulations, ornaments, fermata, breath, glissando (shared by notes and rests)
  function artXML(p) {
    const a = p.art || {}, out = [];
    const ar = [];
    if (a.stac) ar.push("<staccato/>"); if (a.accent) ar.push("<accent/>"); if (a.marcato) ar.push("<strong-accent/>"); if (a.tenuto) ar.push("<tenuto/>");
    if (a.scoop) ar.push("<scoop/>"); if (a.doit) ar.push("<doit/>"); if (a.fall) ar.push("<falloff/>"); if (p.breath) ar.push("<breath-mark/>");
    if (ar.length) out.push(`<articulations>${ar.join("")}</articulations>`);
    if (a.trill) out.push("<ornaments><trill-mark/></ornaments>");
    if (a.fer) out.push('<fermata type="upright"/>');
    if (a.gliss) out.push('<glissando type="start" number="1" line-type="solid"/>');
    if (p.glissStop) out.push('<glissando type="stop" number="1"/>');
    return out.join("");
  }
  const dirXML = d => {
    const wrap = (pl, inner) => `<direction placement="${pl}"><direction-type>${inner}</direction-type></direction>`;
    if (d.k === "dyn") return wrap("below", `<dynamics><${d.v.toLowerCase()}/></dynamics>`);
    if (d.k === "wedge") return wrap("below", d.v === "stop" ? '<wedge type="stop" number="1"/>' : `<wedge type="${d.v}" number="1"/>`);
    if (d.k === "words") return wrap("above", `<words${d.italic ? ' font-style="italic"' : ""}>${esc(d.v)}</words>`);
    return "";
  };
  const MARK_TXT = { fine: "Fine", tocoda: "To Coda", dc: "D.C.", ds: "D.S." };
  const markXML = (k, o) => {
    if (k === "segno") return '<direction placement="above"><direction-type><segno/></direction-type><sound segno="s1"/></direction>';
    if (k === "coda") return '<direction placement="above"><direction-type><coda/></direction-type><sound coda="c1"/></direction>';
    let t = MARK_TXT[k] + (o && o.to ? ` al ${o.to === "fine" ? "Fine" : "Coda"}` : "");
    return `<direction placement="above"><direction-type><words font-weight="bold" justify="right">${t}</words></direction-type></direction>`;
  };

  function toMusicXML(score, opts = {}) {
    const { key, time, tempo, clef, meta } = score;
    const labels = opts.labels || [];
    const brk = opts.breaks || score.measures.map(() => false);
    const x = [];
    x.push('<?xml version="1.0" encoding="UTF-8"?>');
    x.push('<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">');
    x.push('<score-partwise version="4.0">');
    if (meta.title) x.push(`<work><work-title>${esc(meta.title)}</work-title></work>`);
    x.push("<identification>");
    if (meta.composer) x.push(`<creator type="composer">${esc(meta.composer)}</creator>`);
    if (meta.lyricist) x.push(`<creator type="lyricist">${esc(meta.lyricist)}</creator>`);
    if (meta.arranger) x.push(`<creator type="arranger">${esc(meta.arranger)}</creator>`);
    x.push("<encoding><software>T17 NoteFlow</software></encoding></identification>");
    const credit = (type, text, just, valign, size) => x.push(`<credit page="1"><credit-type>${type}</credit-type><credit-words justify="${just}" halign="${just}" valign="${valign}" font-size="${size}">${esc(text)}</credit-words></credit>`);
    if (meta.title) credit("title", meta.title, "center", "top", opts.titleSize || 22);
    if (meta.subtitle) credit("subtitle", meta.subtitle, "center", "top", 13);
    if (meta.composer) credit("composer", meta.composer, "right", "bottom", 11);
    if (meta.lyricist) credit("lyricist", meta.lyricist, "left", "bottom", 11);
    x.push('<part-list><score-part id="P1"><part-name print-object="no">Melody</part-name></score-part></part-list>');
    x.push('<part id="P1">');
    let number = score.measures[0] && score.measures[0].pickup ? 0 : 1;
    score.measures.forEach((m, i) => {
      x.push(`<measure number="${number}"${m.pickup ? ' implicit="yes"' : ""}>`);
      number++;
      if (i > 0 && brk[i - 1]) x.push('<print new-system="yes"/>');
      const vk = m.volta ? m.volta.join(",") : null, pk = i > 0 && score.measures[i - 1].volta ? score.measures[i - 1].volta.join(",") : null;
      const nk = i < score.measures.length - 1 && score.measures[i + 1].volta ? score.measures[i + 1].volta.join(",") : null;
      if (m.repeatStart || (vk && vk !== pk)) {
        x.push(`<barline location="left">${m.repeatStart ? "<bar-style>heavy-light</bar-style>" : ""}${vk && vk !== pk ? `<ending number="${vk}" type="start"/>` : ""}${m.repeatStart ? '<repeat direction="forward"/>' : ""}</barline>`);
      }
      if (i === 0) {
        x.push(`<attributes><divisions>${DIV}</divisions><key><fifths>${key.fifths}</fifths><mode>${key.mode}</mode></key>`);
        x.push(`<time${time.symbol ? ` symbol="${time.symbol}"` : ""}><beats>${time.beats}</beats><beat-type>${time.unit}</beat-type></time>`);
        x.push(clef === "bass" ? "<clef><sign>F</sign><line>4</line></clef>" : "<clef><sign>G</sign><line>2</line></clef>");
        if (score.instr) x.push(`<transpose><diatonic>${score.instr.dia}</diatonic><chromatic>${score.instr.semis}</chromatic></transpose>`);
        x.push("</attributes>");
      } else if (m.keyChange || m.timeChange) {
        x.push(`<attributes>${m.keyChange ? `<key><fifths>${m.key.fifths}</fifths><mode>${m.key.mode}</mode></key>` : ""}${m.timeChange ? `<time><beats>${m.time.beats}</beats><beat-type>${m.time.unit}</beat-type></time>` : ""}</attributes>`);
      }
      if (i === 0) {
        if (tempo) x.push(`<direction placement="above"><direction-type><metronome parentheses="no"><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>`);
      }
      (m.marks || []).forEach(mk => x.push(markXML(mk.k, mk)));
      for (const p of m.pieces) {
        const d = Math.round(p.dur * DIV);
        (p.dirsBefore || []).forEach(dr => x.push(dirXML(dr)));
        if (p.kind === "rest") {
          const rn = artXML(p);
          if (p.measureRest) { x.push(`<note><rest measure="yes"/><duration>${d}</duration><voice>1</voice>${rn ? `<notations>${rn}</notations>` : ""}</note>`); (p.dirsAfter || []).forEach(dr => x.push(dirXML(dr))); continue; }
          x.push(`<note><rest/><duration>${d}</duration><voice>1</voice><type>${p.type}</type>${"<dot/>".repeat(p.dots)}${tupMod(p)}${p.tup || rn ? `<notations>${p.tup ? tupBrackets(p) : ""}${rn}</notations>` : ""}</note>`);
          (p.dirsAfter || []).forEach(dr => x.push(dirXML(dr)));
          continue;
        }
        if (p.grace) {
          x.push(`<note><grace slash="yes"/><pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ""}<octave>${p.octave}</octave></pitch><voice>1</voice><type>${p.type}</type>${p.showAcc != null ? `<accidental>${ACC_NAME[String(p.showAcc)]}</accidental>` : ""}</note>`);
          continue;
        }
        let s = `<note><pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ""}<octave>${p.octave}</octave></pitch><duration>${d}</duration>`;
        if (p.tieIn) s += '<tie type="stop"/>';
        if (p.tieOut) s += '<tie type="start"/>';
        s += `<voice>1</voice><type>${p.type}</type>${"<dot/>".repeat(p.dots)}`;
        if (p.showAcc != null) s += `<accidental>${ACC_NAME[String(p.showAcc)]}</accidental>`;
        s += tupMod(p);
        if (p.beams) for (const [l, v] of p.beams) s += `<beam number="${l}">${v}</beam>`;
        const slurs = (p.slurStop || []).map(n => `<slur type="stop" number="${n}"/>`).join("") + (p.slurStart || []).map(n => `<slur type="start" number="${n}" placement="above"/>`).join("");
        const an = artXML(p);
        if (p.tieIn || p.tieOut || p.tup || slurs || an) s += `<notations>${p.tieIn ? '<tied type="stop"/>' : ""}${p.tieOut ? '<tied type="start"/>' : ""}${slurs}${tupBrackets(p)}${an}</notations>`;
        if (labels.length && !p.tieIn) labels.forEach((kind, li) => {
          const t = noteLabel(p, kind);
          if (t) s += `<lyric number="${li + 1}" placement="below"><syllabic>single</syllabic><text>${esc(t)}</text></lyric>`;
        });
        s += "</note>";
        x.push(s);
        (p.dirsAfter || []).forEach(dr => x.push(dirXML(dr)));
      }
      (m.endMarks || []).forEach(mk => { if (mk.k !== "fine" || true) x.push(markXML(mk.k, mk)); });
      const last = i === score.measures.length - 1;
      const endVolta = vk && vk !== nk;
      if (last || m.style || m.repeatEnd || endVolta) {
        const bs = m.repeatEnd || last ? "light-heavy" : m.style;
        x.push(`<barline location="right">${bs ? `<bar-style>${bs}</bar-style>` : ""}${endVolta ? `<ending number="${vk}" type="${m.repeatEnd ? "stop" : "discontinue"}"/>` : ""}${m.repeatEnd ? '<repeat direction="backward"/>' : ""}</barline>`);
      }
      x.push("</measure>");
    });
    x.push("</part></score-partwise>");
    return x.join("\n");
  }

  const VERSION = "2.0.0";
  const api = { version: VERSION, SAX_RANGES, noteLabel, parse, toMusicXML, computeBreaks, parseKey, parseTime, keyFromFifths, tokenize, playOrder, midiOf };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NoteFlowCore = api;
})(typeof window !== "undefined" ? window : globalThis);
