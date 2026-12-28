/* MusicXML and compressed MusicXML (.mxl) -> Score Model.
   The XML reader below is deliberately small: it skips DOCTYPE without reading it, knows only the five built-in
   entities and character codes, and never opens a network or file address, so external DTDs and entity tricks
   have nothing to act on. Archives are checked for size and names before anything is unpacked. */
(function (root, make) {
  if (typeof module !== "undefined" && module.exports) module.exports = make(require("../core.js"), require("./score-model.js"), () => require("../vendor/fflate.min.js"));
  else root.NoteFlowMusicXML = make(root.NoteFlowCore, root.NoteFlowScore, () => root.fflate);
})(typeof self !== "undefined" ? self : globalThis, function (Core, Score, fflate) {
  "use strict";
  const { TPQ } = Score;
  const LIMIT = { file: 20e6, entry: 40e6, total: 60e6, entries: 200, ratio: 200, depth: 60, nodes: 2e6 };
  class ImportError extends Error { constructor(code, data) { super(code); this.code = code; this.data = data || {}; } }
  const fail = (code, data) => { throw new ImportError(code, data); };

  // ---------- XML ----------
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  const decode = s => s.indexOf("&") < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, k) => {
    if (k[0] !== "#") return k in ENT ? ENT[k] : ""; // unknown entities are dropped, never expanded
    const c = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1);
    return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : "";
  });
  class Node {
    constructor(name, attrs) { this.name = name; this.attrs = attrs; this.children = []; this.text = ""; }
    all(n) { return this.children.filter(c => c.name === n); }
    one(n) { for (const c of this.children) if (c.name === n) return c; return null; }
    path(p) { let n = this; for (const k of p.split("/")) { n = n && n.one(k); } return n; }
    val(p) { const n = this.path(p); return n ? n.text.trim() : null; }
    num(p) { const v = this.val(p); return v == null || v === "" || isNaN(+v) ? null : +v; }
    has(p) { return !!this.path(p); }
    find(n) { if (this.name === n) return this; for (const c of this.children) { const r = c.find(n); if (r) return r; } return null; }
  }
  function parseXML(src) {
    if (src.charCodeAt(0) === 0xFEFF) src = src.slice(1);
    const root = new Node("#", {}), stack = [root]; let i = 0, count = 0; const n = src.length;
    while (i < n) {
      const lt = src.indexOf("<", i);
      if (lt < 0) break;
      if (lt > i) stack[stack.length - 1].text += decode(src.slice(i, lt));
      if (src.startsWith("<!--", lt)) { const e = src.indexOf("-->", lt + 4); if (e < 0) fail("xml"); i = e + 3; continue; }
      if (src.startsWith("<![CDATA[", lt)) { const e = src.indexOf("]]>", lt + 9); if (e < 0) fail("xml"); stack[stack.length - 1].text += src.slice(lt + 9, e); i = e + 3; continue; }
      if (src[lt + 1] === "?") { const e = src.indexOf("?>", lt); if (e < 0) fail("xml"); i = e + 2; continue; }
      if (src[lt + 1] === "!") { // DOCTYPE, possibly with an internal subset: skipped whole
        let k = lt + 2, sq = 0, quote = "";
        for (; k < n; k++) { const c = src[k]; if (quote) { if (c === quote) quote = ""; } else if (c === '"' || c === "'") quote = c; else if (c === "[") sq++; else if (c === "]") sq--; else if (c === ">" && sq <= 0) break; }
        if (k >= n) fail("xml"); i = k + 1; continue;
      }
      let k = lt + 1, quote = "";
      for (; k < n; k++) { const c = src[k]; if (quote) { if (c === quote) quote = ""; } else if (c === '"' || c === "'") quote = c; else if (c === ">") break; }
      if (k >= n) fail("xml");
      let tag = src.slice(lt + 1, k); i = k + 1;
      if (tag[0] === "/") { const name = tag.slice(1).trim(); if (stack.length < 2 || stack.pop().name !== name) fail("xml"); continue; }
      const empty = tag.endsWith("/"); if (empty) tag = tag.slice(0, -1);
      const m = tag.match(/^[^\s]+/); if (!m) fail("xml");
      const attrs = {}; let a; const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g; re.lastIndex = m[0].length;
      while ((a = re.exec(tag))) attrs[a[1]] = decode(a[3] != null ? a[3] : a[4]);
      const node = new Node(m[0], attrs); stack[stack.length - 1].children.push(node);
      if (++count > LIMIT.nodes) fail("too-big");
      if (!empty) { stack.push(node); if (stack.length > LIMIT.depth) fail("xml"); }
    }
    if (stack.length !== 1) fail("xml");
    return root;
  }

  // ---------- .mxl ----------
  const bytesToText = b => {
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder("utf-16be").decode(b);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder("utf-16le").decode(b);
    return new TextDecoder("utf-8").decode(b);
  };
  const safeName = s => !!s && s.length < 300 && !/^[\\/]|^[a-z]:|\\|\0/i.test(s) && !s.split("/").includes("..");
  function unpack(bytes) {
    let entries = 0, total = 0;
    const ok = f => {
      if (++entries > LIMIT.entries) fail("zip-bomb");
      if (f.originalSize > LIMIT.entry || (f.originalSize > 1e6 && f.originalSize > f.size * LIMIT.ratio)) fail("zip-bomb");
      total += f.originalSize; if (total > LIMIT.total) fail("zip-bomb");
      if (!safeName(f.name)) fail("zip-path");
      return /\.(xml|musicxml)$/i.test(f.name);
    };
    let files; try { files = fflate().unzipSync(bytes, { filter: ok }); } catch (e) { if (e.code && e instanceof ImportError) throw e; fail("zip"); }
    for (const k in files) if (files[k].length > LIMIT.entry) fail("zip-bomb");
    let name = null;
    const con = files["META-INF/container.xml"];
    if (con) { const rf = parseXML(bytesToText(con)).find("rootfile"); name = rf && rf.attrs["full-path"]; }
    if (!name || !files[name]) name = Object.keys(files).find(k => !/^META-INF\//i.test(k));
    if (!name) fail("no-score");
    return bytesToText(files[name]);
  }
  // Uint8Array or string -> XML text
  function readFile(data) {
    if (typeof data === "string") { if (data.length > LIMIT.entry) fail("too-big"); return data; }
    if (data.length > LIMIT.file) fail("too-big");
    return data[0] === 0x50 && data[1] === 0x4B ? unpack(data) : bytesToText(data);
  }

  // ---------- parts ----------
  const isAlto = p => /alto\s*sax|sax(ophone)?[\s.,-]*alto|a\.?\s*sax|sax.*(mi\s*b|e\s*b|e♭|e flat)/i.test(`${p.name} ${p.instrument}`);
  function open(data) {
    const doc = parseXML(readFile(data)), root = doc.one("score-partwise");
    if (doc.one("score-timewise")) return fail("timewise");
    if (!root) fail("no-score");
    const list = root.one("part-list"), info = {};
    if (list) for (const p of list.all("score-part")) info[p.attrs.id] = { id: p.attrs.id, name: p.val("part-name") || "", instrument: p.val("score-instrument/instrument-name") || p.val("score-instrument/instrument-sound") || "" };
    const parts = root.all("part").map((node, i) => {
      const p = Object.assign({ id: node.attrs.id, name: "", instrument: "" }, info[node.attrs.id]), tr = node.find("transpose");
      p.transpose = tr ? (tr.num("chromatic") || 0) + 12 * (tr.num("octave-change") || 0) : 0;
      p.bars = node.all("measure").length; p.notes = node.all("measure").reduce((a, m) => a + m.all("note").filter(x => x.has("pitch")).length, 0);
      p.index = i; p.node = node; p.alto = isAlto(p) || p.transpose === -9;
      return p;
    });
    if (!parts.length) fail("no-score");
    return { root, parts, suggested: (parts.find(p => p.alto) || parts[0]).index };
  }

  const ART = { staccato: "staccato", accent: "accent", "strong-accent": "marcato", tenuto: "tenuto", scoop: "scoop", falloff: "fall", doit: "doit" };
  const ACC = { sharp: 1, flat: -1, natural: 0, "double-sharp": 2, "sharp-sharp": 2, "flat-flat": -2, "double-flat": -2 };
  const DYN = /^(ppp|pp|p|mp|mf|f|ff|fff|sfz|fp)$/;

  // one part -> Score Model, exactly as written in the file (no transposition)
  function toScore(file, index) {
    const part = file.parts[index], root = file.root, score = Score.create({ clef: "treble" });
    const notices = [], notice = (kind, measure) => { if (!notices.some(x => x.kind === kind && x.measure === measure)) notices.push({ kind, measure }); };
    score.metadata.title = root.val("work/work-title") || root.val("movement-title") || "";
    const ident = root.one("identification");
    if (ident) for (const c of ident.all("creator")) if (c.attrs.type === "composer" || (!c.attrs.type && !score.metadata.composer)) score.metadata.composer = c.text.trim(); else if (c.attrs.type === "lyricist") score.metadata.lyricist = c.text.trim();
    let divisions = 1, volta = null, tupId = 0, tupNow = null, tupLeft = 0, slurs = new Set(), firstKey = true, firstTime = true;
    const measures = part.node.all("measure");
    // the melody is read from the first voice of the first staff that has notes
    const firstNote = part.node.all("measure").flatMap(m => m.all("note")).find(x => x.has("pitch"));
    const voice = firstNote ? firstNote.val("voice") || "1" : "1", staff = firstNote ? firstNote.val("staff") || "1" : "1";
    measures.forEach((mx, mi) => {
      const m = Score.makeMeasure({ index: mi, pickup: mx.attrs.implicit === "yes" && mi === 0, status: "confirmed" });
      score.measures.push(m);
      let dyn = null, last = null;
      for (const el of mx.children) {
        if (el.name === "print" && mi > 0 && (el.attrs["new-system"] === "yes" || el.attrs["new-page"] === "yes")) score.measures[mi - 1].breakAfter = true;
        else if (el.name === "attributes") {
          divisions = el.num("divisions") || divisions;
          const k = el.one("key"), t = el.one("time"), c = el.all("clef").find(x => (x.attrs.number || "1") === staff);
          if (k && k.has("fifths")) {
            const key = { fifths: Math.max(-7, Math.min(7, k.num("fifths") || 0)), mode: k.val("mode") === "minor" ? "minor" : "major", status: "confirmed" };
            if (firstKey) { score.keySignature = key; firstKey = false; } else m.key = key;
          }
          if (t && t.has("beats")) {
            const b = String(t.val("beats")).split("+").reduce((a, x) => a + (+x || 0), 0), u = t.num("beat-type") || 4;
            const time = { beats: b, unit: u, symbol: b === 4 && u === 4 && t.attrs.symbol === "common" ? "common" : b === 2 && u === 2 && t.attrs.symbol === "cut" ? "cut" : null, status: "confirmed" };
            if (![1, 2, 4, 8, 16].includes(u) || !b) notice("time", mi);
            else if (firstTime) { score.timeSignature = time; firstTime = false; } else m.time = time;
          }
          if (c) { const sign = c.val("sign"), line = c.num("line"); const kind = sign === "G" && (line == null || line === 2) ? "treble" : sign === "F" ? "bass" : "other"; if (mi === 0 && !Score.eventsOf(score, 0).length) score.clef = kind; else if (kind !== score.clef) notice("clef-change", mi); }
        } else if (el.name === "barline") {
          const rep = el.one("repeat"), end = el.one("ending"), left = el.attrs.location === "left";
          if (rep && rep.attrs.direction === "forward") m.repeatStart = true;
          if (rep && rep.attrs.direction === "backward") m.repeatEnd = Math.max(2, +rep.attrs.times || 2);
          if (end && end.attrs.type === "start") volta = String(end.attrs.number || "1").split(/[,\s]+/).map(Number).filter(Boolean);
          if (volta) m.volta = volta;
          if (end && end.attrs.type !== "start") volta = null;
          if (!left && el.val("bar-style") === "light-light") m.double = true;
        } else if (el.name === "direction" || el.name === "sound") {
          const s = el.name === "sound" ? el : el.one("sound"), metro = el.find("metronome");
          let bpm = s && s.attrs.tempo ? +s.attrs.tempo : null;
          if (!bpm && metro && metro.has("per-minute")) { const pm = parseFloat(metro.val("per-minute").replace(/[^\d.]/g, "")), u = { half: 2, quarter: 1, eighth: .5, whole: 4 }[metro.val("beat-unit")] || 1; if (pm) bpm = pm * u * (metro.has("beat-unit-dot") ? 1.5 : 1); }
          if (bpm) { if (score.tempo.bpm == null) score.tempo = { bpm: Math.round(bpm), status: "confirmed" }; else if (Math.round(bpm) !== score.tempo.bpm) notice("tempo-change", mi); }
          for (const dt of el.all("direction-type")) { const d = dt.one("dynamics"); if (d && d.children[0] && DYN.test(d.children[0].name)) dyn = d.children[0].name; if (dt.one("segno") || dt.one("coda")) notice("jump", mi); if (dt.one("wedge")) notice("wedge", mi); }
        } else if (el.name === "note") {
          if ((el.val("voice") || "1") !== voice || (el.val("staff") || "1") !== staff) { if (el.has("pitch")) notice("voices", mi); continue; }
          if (el.has("chord")) { notice("chord", mi); continue; }
          if (el.has("cue")) continue;
          const rest = el.has("rest"), pitch = el.one("pitch");
          if (!rest && !pitch) { notice("unpitched", mi); continue; }
          const grace = el.has("grace"), dots = el.all("dot").length, tm = el.one("time-modification");
          let ticks = grace ? 0 : Math.round((el.num("duration") || 0) * TPQ / divisions);
          let type = el.val("type"), tuplet = null;
          if (tm && !grace) {
            const actual = tm.num("actual-notes"), normal = tm.num("normal-notes");
            if (Score.TUPLET_NORMAL[actual] === normal && Score.TYPE_TICKS[type]) {
              if (!tupNow || tupLeft <= 0) { tupNow = { id: "x" + ++tupId, actual, normal }; tupLeft = actual; }
              tuplet = tupNow; tupLeft--; ticks = Score.ticksOf(type, dots, tuplet);
            } else notice("tuplet", mi);
          } else tupNow = null;
          if (!tuplet && !grace) { const t = Score.typeOfTicks(ticks); if (t) type = t.type; }
          const e = Score.makeEvent({ kind: rest ? "rest" : "note", measure: mi, type: type || "quarter", dots, tuplet, duration: ticks || 0, status: "confirmed", engine: "musicxml" });
          if (grace) { e.grace = true; e.duration = 0; }
          if (pitch) {
            e.step = (pitch.val("step") || "C").toUpperCase(); e.octave = pitch.num("octave") ?? 4; e.alter = Math.round(pitch.num("alter") || 0);
            const a = el.val("accidental"); if (a in ACC) e.accidental = ACC[a];
          }
          for (const t of el.all("tie")) if (t.attrs.type === "start") e.tieStart = true; else if (t.attrs.type === "stop") e.tieStop = true;
          for (const nt of el.all("notations")) {
            for (const s of nt.all("slur")) { const k = s.attrs.number || "1"; if (s.attrs.type === "start") { slurs.add(k); e.slurStart++; } else if (s.attrs.type === "stop" && slurs.delete(k)) e.slurStop++; }
            for (const g of nt.all("articulations")) for (const c of g.children) if (ART[c.name]) e.articulation.push(ART[c.name]); else if (c.name === "breath-mark") e.breath = true;
            if (nt.has("ornaments/trill-mark")) e.articulation.push("trill");
            if (nt.has("fermata")) e.articulation.push("fermata");
          }
          if (dyn) { e.dynamics = dyn; dyn = null; }
          score.events.push(e); last = e;
        }
      }
    });
    // a slur whose end is missing or that starts and ends on one note cannot be written with ( )
    let depth = score.events.reduce((a, e) => a + e.slurStart - e.slurStop, 0);
    for (let i = score.events.length - 1; i >= 0 && depth > 0; i--) while (score.events[i].slurStart && depth > 0) { score.events[i].slurStart--; depth--; }
    if (firstKey) score.keySignature = { fifths: 0, mode: "major", status: "confirmed" }; // the format's own default is no signature
    if (firstTime) score.timeSignature.status = "unresolved";
    score.notices = notices;
    score.sourcePitch = null;
    score.instrument = { id: "alto sax", range: "standard" };
    // what the file itself says about its pitch: -9 semitones is alto sax written pitch, no transposition is concert pitch
    score.importInfo = { part: part.name || part.instrument || part.id, transpose: part.transpose, suggestedPitch: part.transpose === -9 || (part.transpose === 0 && part.alto) ? "written" : part.transpose === 0 ? "concert" : "preserve" };
    return Score.refresh(score);
  }
  return { open, toScore, parseXML, ImportError, LIMIT, safeName };
});
