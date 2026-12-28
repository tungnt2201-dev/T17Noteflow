/* T17 Classic OMR, step 3: from symbols on straightened staves to a Score Model.
   Only what was seen on the page is used. Doubt is written down (status, reasons, confidence), never hidden, and nothing is added to make a bar fit. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../score/score-model.js"));
  else root.NFOmrDecode = factory(root.NoteFlowScore);
})(typeof self !== "undefined" ? self : this, function (Score) {
  "use strict";
  const { TPQ, ticksOf, barTicks, TUPLET_NORMAL } = Score;
  const SP = 10, MID = 80, SURE = .75, LETTERS = "CDEFGAB";
  const HEADS = ["head", "half", "whole", "grace"], RESTS = { r1: "whole", r2: "half", r4: "quarter", r8: "eighth", r16: "16th", r32: "32nd" };
  const FLAG = ["quarter", "eighth", "16th", "32nd"], BARS = ["bar", "dbl", "final", "rstart", "rend", "rboth"], ACC = { "#": 1, b: -1, n: 0, "##": 2, bb: -2 }, ACC_AT = [null, 1, -1, 0, 2, -2];
  const ART = ["staccato", "accent", "tenuto", "marcato", "fermata", "trill"], DYN = ["p", "pp", "mp", "mf", "f", "ff"];
  // where the signs of a key signature stand in treble clef, in steps above the middle line
  const SHARP_AT = [4, 1, 5, 2, -1, 3, 0], FLAT_AT = [0, 3, -1, 2, -2, 1, -3];
  const top = a => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; };

  /* Of several names for the same spot the most likely one stays; the others are remembered. */
  function settle(list, du, dv) {
    const l = list.slice().sort((a, b) => b.p - a.p), out = [];
    for (const s of l) { const o = out.find(t => Math.abs(t.u - s.u) < du && Math.abs(t.v - s.v) < dv); if (o) { (o.other = o.other || []).push(s); } else out.push(s); }
    return out.sort((a, b) => a.u - b.u);
  }
  function stepOf(s, line) { // steps above the middle line
    const x = (MID - s.v) / (SP / 2); let k = Math.round(x), p = Math.abs(k % 2) === 0 ? line : 1 - line;
    if (p < .35) { const o = x > k ? k + 1 : k - 1; if (Math.abs(x - o) < 1.15) { k = o; p = 1 - p; } }
    return { step: k, p: Math.max(.05, Math.min(p, 1.35 - Math.abs(x - k) * .7)) };
  }

  /* How well each key from 7 flats to 7 sharps explains the signs at the start of a line. On soft pictures single signs are unsure,
     but signs of the right kind that stand in the right order and height are rarely there by chance. */
  function keyFit(peaks, first) {
    const l = settle(peaks.filter(s => (s.k === "k#" || s.k === "kb") && s.p > .15 && s.u < 140), 3, 3), miss = first ? Math.min(.5, Math.max(.05, 1 - first.p)) : .7;
    return Array.from({ length: 15 }, (x, i) => {
      const f = i - 7, at = f > 0 ? SHARP_AT : FLAT_AT, kind = f > 0 ? "k#" : "kb", rise = f > 0 ? .1 : 1.1, used = new Set(); let v = 0, u = -9; // the middle of a flat lies above its own place
      for (let j = 0; j < Math.abs(f); j++) {
        let b = null; for (const s of l) for (const c of [s, ...(s.other || [])]) if (c.k === kind && c.u > u + 3 && (u < 0 || c.u < u + 16 * (j - (used.last || 0))) && Math.abs((MID - c.v) / 5 - at[j] - rise) < .9 && !used.has(s)) { const fit = c.p * (1 - Math.abs((MID - c.v) / 5 - at[j] - rise)); if (!b || fit > b.fit) b = { s, c, fit }; }
        if (b) { used.add(b.s); used.last = j; u = b.c.u; v += Math.log(10 * b.c.p); } else v += Math.log(miss);
      }
      for (const s of l) if (!used.has(s)) v += Math.log(1 - Math.min(.98, s.p)); return v;
    });
  }

  /* One staff: raw reading, still without key, metre or bar numbers of the piece. */
  function readStaff(peaks, strip) {
    const at = (...k) => peaks.filter(s => k.includes(s.k)), end = strip.used, box = (u0, v0, u1, v1) => strip.box ? strip.box(u0, v0, u1, v1) : null, notices = [];
    const clefs = settle(at("clefG", "clefF").filter(s => s.p > .35), 25, 99), first = clefs[0] && clefs[0].u < 80 ? clefs[0] : null;
    let heads = settle(at(...HEADS).filter(s => s.p > .3), 6, 4.5);
    const bars = settle(at(...BARS).filter(s => s.p > .35), 9, 200), accs = settle(at(...Object.keys(ACC)).filter(s => s.p > .3), 5, 5);
    const rests = settle(at(...Object.keys(RESTS)).filter(s => s.p > .35 && Math.abs(s.v - MID) < 42), 8, 25).filter(r => !heads.some(h => Math.abs(h.u - r.u) < 7 && Math.abs(h.v - r.v) < 12 && h.p > r.p));
    // signature: signs in the order of the circle of fifths, close together
    const keys = []; { const l = settle(at("k#", "kb", "kn").filter(s => s.p > .35), 5, 5); let g = null; for (const s of l) { if (g && s.u - g[g.length - 1].u < 18) g.push(s); else keys.push(g = [s]); } }
    const keyOf = g => { const real = g.filter(s => s.k !== "kn"), sharp = real.filter(s => s.k === "k#").length >= real.length / 2; let fit = 0; real.forEach((s, i) => { const want = (sharp ? SHARP_AT : FLAT_AT)[i]; if (want != null && Math.abs((MID - s.v) / 5 - want) < 1.3) fit++; }); return { u: g[0].u, end: g[g.length - 1].u, fifths: Math.min(7, real.length) * (sharp ? 1 : -1), naturals: g.length - real.length, p: Math.min(...g.map(s => s.p)) * (real.length ? fit / real.length : 1) }; };
    const keySigs = keys.map(keyOf);
    const digits = settle(at("t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "tC", "tcut").filter(s => s.p > .35), 5, 8), times = [];
    for (let i = 0; i < digits.length;) {
      const g = [digits[i++]]; while (i < digits.length && digits[i].u - g[0].u < 16) g.push(digits[i++]);
      const s = g.find(x => x.k.length > 2 || x.k === "tC"), p = Math.min(...g.map(x => x.p));
      if (s) { times.push({ u: s.u, p: s.p, beats: s.k === "tC" ? 4 : 2, unit: s.k === "tC" ? 4 : 2, symbol: s.k === "tC" ? "common" : "cut" }); continue; }
      const num = +g.filter(x => x.v < MID).map(x => x.k[1]).join(""), den = +g.filter(x => x.v >= MID).map(x => x.k[1]).join("");
      if (num && [2, 4, 8, 16].includes(den)) times.push({ u: g[0].u, p, beats: num, unit: den, symbol: null }); else notices.push({ code: "time-partial", bbox: box(g[0].u - 8, 55, g[0].u + 8, 105) });
    }
    const lead = Math.max(first ? first.u + 12 : 0, ...keySigs.filter(k => first && k.u < first.u + 45).map(k => k.end + 4), ...times.filter(t => t.u < 160).map(t => t.u + 6), 0);
    heads = heads.filter(h => h.u > lead - 4 || h.p > .8);

    // chords: one player, one note. The upper note stays, the rest is reported
    const notes = [];
    for (const h of heads) {
      const m = notes[notes.length - 1];
      if (m && h.k !== "grace" && m.k !== "grace" && Math.abs(m.u - h.u) < 7.5 && Math.abs(m.v - h.v) > 4.5) { const up = h.v < m.v ? h : m; up.chord = (m.chord || h.chord || 1) + 1; if (up !== m) notes[notes.length - 1] = up; continue; }
      notes.push(h);
    }
    const events = [];
    for (const h of notes) {
      const a = h.a, f = top(a.flags), d = top(a.dots), st = stepOf(h, a.line), type = h.k === "half" ? "half" : h.k === "whole" ? "whole" : FLAG[f], reasons = [], parts = { head: h.p, pitch: st.p, dots: a.dots[d] };
      if (h.k === "head" || h.k === "grace") parts.flags = a.flags[f];
      let k = top(a.acc), pa = a.acc[k], acc = ACC_AT[k]; const sign = accs.filter(s => s.u < h.u - 6 && s.u > h.u - (h.k === "grace" ? 24 : 40) && Math.abs(s.v - h.v) < 5.5 && !s.taken).pop();
      if (sign) { sign.taken = true; if (acc !== ACC[sign.k]) { if (sign.p > pa || acc == null && sign.p > .6) { acc = ACC[sign.k]; pa = sign.p * (1 - pa) + .3; } else pa *= .7; } }
      parts.accidental = pa; const names = { head: "head", pitch: "pitch", dots: "dots", flags: "duration", accidental: "accidental" };
      for (const n in parts) if (parts[n] < SURE) reasons.push(names[n]); if (h.chord) reasons.push("chord");
      events.push({ kind: "note", u: h.u, v: h.v, pos: st.step, type, dots: h.k === "grace" ? 0 : d, grace: h.k === "grace", acc, art: ART.filter((x, i) => a.art[i] > .5), arc: a.arc, tup: a.tup, reasons,
        conf: Object.values(parts).reduce((x, y) => x * y, 1), alt: { flags: a.flags, dots: a.dots, p: h.p }, head: h.k, bbox: box(h.u - 7, h.v - 5.5, h.u + 7, h.v + 5.5) });
      if (h.chord) notices.push({ code: "chord", u: h.u, bbox: box(h.u - 8, h.v - 6, h.u + 8, h.v + 30) });
    }
    for (const r of rests) {
      const d = top(r.a.dots), tall = { r1: 4, r2: 4, r4: 14, r8: 9, r16: 13, r32: 17 }[r.k], reasons = []; if (r.p < SURE) reasons.push("rest"); if (r.a.dots[d] < SURE) reasons.push("dots");
      events.push({ kind: "rest", u: r.u, v: r.v, type: RESTS[r.k], dots: d, art: [], arc: [0, 0], tup: r.a.tup, reasons, conf: r.p * r.a.dots[d], alt: { flags: null, dots: r.a.dots, p: r.p }, head: r.k, bbox: box(r.u - 7, r.v - tall, r.u + 7, r.v + tall) });
    }
    for (const m of longRests(strip, peaks)) { // the bar through the middle covers whatever was read there
      for (let i = events.length - 1; i >= 0; i--) if (events[i].u > m.u0 - 6 && events[i].u < m.u1 + 6) events.splice(i, 1);
      events.push({ kind: "rest", u: (m.u0 + m.u1) / 2, v: MID, type: "whole", dots: 0, art: [], arc: [0, 0], tup: [0, 0, 0], reasons: m.n ? m.p < SURE ? ["multirest"] : [] : ["multirest"], conf: m.p, alt: { flags: null, dots: [1, 0, 0], p: 1 }, head: "r1", multi: m.n || 1, unread: !m.n, bbox: box(m.u0 - 3, m.n ? 38 : 62, m.u1 + 3, 98) });
    }
    events.sort((a, b) => a.u - b.u);
    for (const s of settle(at(...DYN).filter(s => s.p > .45), 12, 12)) { const e = events.filter(e => !e.grace).sort((a, b) => Math.abs(a.u - s.u - 2) - Math.abs(b.u - s.u - 2))[0]; if (e && Math.abs(e.u - s.u) < 45) e.dyn = s.k; }
    for (const s of at("breath").filter(s => s.p > .5)) { const e = events.filter(e => e.u < s.u && e.kind === "note").pop(); if (e) e.breath = true; }
    tuplets(events, bars, settle(at("tup3", "tup5", "tup6", "tup7").filter(s => s.p > .4), 10, 14));
    return { clef: first && first.k, clefP: first ? first.p : 0, keyFit: keyFit(peaks, first), events, bars: bars.filter(b => b.u > lead || b.k === "rstart"), keys: keySigs.filter(k => k.p > .3), times, voltas: settle(at("volta1", "volta2").filter(s => s.p > .45), 10, 30), notices, end, lead, box: strip.box };
  }

  /* A thick bar along the middle line with a number above it: several bars of rest. */
  function longRests(strip, peaks) {
    const { data: d, width: w, used } = strip, out = []; if (!d) return out; const at = (u, v) => d[(v | 0) * w + u]; let from = -1;
    for (let u = 0; u <= used; u++) {
      const on = u < used && (at(u, 78) + at(u, 79) + at(u, 80) + at(u, 81)) / 4 > .62 && at(u, 75) + at(u, 84) < 1.1 * (at(u, 79) + at(u, 80)) * .75; if (on && from < 0) from = u;
      if (!on && from >= 0) {
        const len = u - from, end = x => { let n = 0; for (let v = 72; v < 88; v++) { let t = 0; for (let k = Math.max(0, x - 3); k <= Math.min(w - 1, x + 3); k++) t = Math.max(t, at(k, v)); if (t > .5) n++; } return n; };
        let near = 0; for (let x = from + 5; x < u - 5; x++) near += at(x, 65) + at(x, 95) + at(x, 74) + at(x, 86); near /= Math.max(1, len - 10) * 4; // nothing hangs on it, unlike a beam
        if (len > 22 && near < .2 && end(from) > 13 && end(u) > 13) {
          const heads = peaks.some(s => HEADS.includes(s.k) && s.k !== "whole" && s.p > .5 && s.u > from - 6 && s.u < u + 6), c = (from + u) / 2, l = settle(peaks.filter(s => /^t\d$/.test(s.k) && s.v > 25 && s.v < 62 && Math.abs(s.u - c) < 18 && s.p > .15), 5, 14); if (l.length || !heads) out.push({ u0: from, u1: u, n: l.length ? +l.map(s => s.k[1]).join("") : 0, p: l.length ? Math.min(...l.map(s => s.p)) : 0 });
        }
        from = -1;
      }
    }
    return out;
  }

  /* The key is printed again on every line, and a change is announced at the end of the line before. The most likely course of keys
     over all lines is taken, so that one badly printed or blurred line cannot change the key on its own. */
  function keyCourse(lines) {
    const F = 15, see = (r, f) => { if (!r) return 0; if (r.fit) return r.fit[f + 7]; const d = Math.abs(r.fifths - f), p = Math.min(.98, Math.max(.3, r.p)); return Math.log(d === 0 ? p : d === 1 ? (1 - p) * .5 + .02 : (1 - p) * .12 + .004); }; let cost = new Float64Array(F), back = [];
    for (let f = 0; f < F; f++) cost[f] = see(lines[0] && lines[0].key, f - 7) - (f === 7 ? 0 : 1);
    for (let i = 1; i < lines.length; i++) {
      const next = new Float64Array(F).fill(-1e9), from = new Int8Array(F), said = lines[i - 1].end;
      for (let a = 0; a < F; a++) for (let b = 0; b < F; b++) { const now = said ? said.fifths + 7 : a, t = now === b ? 0 : said ? -3 : -5, v = cost[a] + t; if (v > next[b]) { next[b] = v; from[b] = a; } }
      for (let b = 0; b < F; b++) next[b] += see(lines[i].key, b - 7); back.push(from); cost = next;
    }
    let f = top(cost); const out = [f]; for (let i = back.length - 1; i >= 0; i--) out.unshift(f = back[i][f]); const l = Array.from(cost).sort((a, b) => b - a), r = out.map(v => v - 7); r.close = l[0] - l[1] < 2.5; return r;
  }

  /* A bracket number belongs to the group of notes around it whose lengths add up. */
  function tuplets(events, bars, numbers) {
    const lg = p => Math.max(-3, Math.min(3, Math.log((p + 1e-4) / (1 - p + 1e-4)))); let id = 0;
    const place = (n, u, sure) => {
      let best = null; const l = events.filter(e => !e.grace && !e.tuplet);
      for (let i = 0; i < l.length; i++) { let sum = 0, small = 1e9, sc = 0;
        for (let j = i; j < Math.min(l.length, i + n); j++) {
          if (j > i && bars.some(b => b.u > l[j - 1].u && b.u < l[j].u)) break;
          const t = ticksOf(l[j].type, l[j].dots); sum += t; small = Math.min(small, ticksOf(l[j].type)); sc += lg(l[j].tup[0]); if (j === i) continue;
          const units = sum / small; if (units !== n && units !== n / 2) continue;
          const mid = (l[i].u + l[j].u) / 2, s = sc / (j - i + 1) * 2 + lg(l[i].tup[1]) + lg(l[j].tup[2]) - (u == null ? 0 : Math.abs(mid - u) * .18) - (units === n ? 0 : 1);
          if (!best || s > best.s) best = { s, i, j };
        } }
      if (!best || best.s < (u == null ? 5 : -2)) return false;
      const g = { id: `t${++id}`, actual: n, normal: TUPLET_NORMAL[n] }; for (let k = best.i; k <= best.j; k++) { l[k].tuplet = g; if (!sure || best.s < 2) l[k].reasons.push("tuplet"); } return true;
    };
    for (const s of numbers) place(+s.k[3], s.u, s.p > .6);
    while (place(3, null, false)) ; // later groups are often printed without the number
  }

  /* All staves of all pages, in reading order. */
  function assemble(staves, { pageOf = s => s.page || 0, engine = "T17 Classic OMR" } = {}) {
    const score = Score.create({ sourcePitch: null }), M = [], used = staves.filter(s => s.clef !== "clefF" && (s.events.length || s.clef)); let arcs = [];
    score.engine = engine;
    for (const s of staves) { if (s.clef === "clefF") score.notices.push({ code: "bass-staff", page: pageOf(s), bbox: s.box && s.box(0, 40, s.end, 120) }); }
    const lastAt = s => Math.max(-1, ...s.events.map(e => e.u));
    const seen = used.map(s => { const k = s.keys.find(k => k.u < (s.lead || 0) + 2 && k.u < 140); return k ? k : s.clef ? { fifths: 0, p: s.clefP } : null; });
    const course = keyCourse(used.map((s, i) => { const l = s.keys.filter(k => k !== seen[i] && k.u >= Math.min(140, s.lead || 0) && k.p > .45); return { key: s.keyFit ? { fit: s.keyFit } : seen[i], end: l.length ? l[l.length - 1] : null }; }));
    const lineKey = used.map((s, i) => { const k = seen[i], f = course[i]; if (k && k.fifths === f) return course.close ? Object.assign({}, k, { p: Math.min(.5, k.p) }) : k; return i && !used.some((x, j) => seen[j] && seen[j].fifths === f) ? null : { fifths: f, p: .5, u: 0 }; });
    let key = null, time = null, curTime = null, pendingStart = false;
    const setKey = (m, k) => { const v = { fifths: k.fifths, mode: "major", status: k.p > SURE ? "auto" : "uncertain" }; if (!key) { key = v; score.keySignature = v; } else if (v.fifths !== key.fifths) { key = v; m.key = v; } };
    const setTime = (m, t) => { const v = { beats: t.beats, unit: t.unit, symbol: t.symbol, status: t.p > SURE ? "auto" : "uncertain" }; if (!curTime && !M.some(x => x !== m && x.ev.length)) { score.timeSignature = v; curTime = v; } else if (!curTime || v.beats !== curTime.beats || v.unit !== curTime.unit) { curTime = v; m.time = v; } };
    used.forEach((s, li) => {
      const page = pageOf(s); let cur = null, u0 = s.lead ? s.lead : 0;
      const open = () => { cur = Object.assign(Score.makeMeasure({ page }), { ev: [], u0 }); if (pendingStart) { cur.repeatStart = true; pendingStart = false; } M.push(cur); };
      const close = (b, u1) => { cur.u1 = u1; cur.bbox = s.box && s.box(cur.u0, MID - 38, u1, MID + 38); u0 = u1; cur = null; };
      const items = [...s.events.map(e => ({ u: e.u, e })), ...s.bars.map(b => ({ u: b.u, b })), ...s.keys.filter(k => k.u >= (s.lead || 0) || k.u >= 140).map(k => ({ u: k.u, k })), ...s.times.map(t => ({ u: t.u, t })), ...s.voltas.map(v => ({ u: v.u - 4, volta: +v.k[5] }))].sort((a, b) => a.u - b.u);
      open(); if (lineKey[li]) setKey(cur, lineKey[li]);
      const lastEvent = Math.max(-1, ...s.events.map(e => e.u));
      for (const it of items) {
        if (it.u > lastEvent && !it.b) { if (it.t || it.k) continue; } // courtesy signs at the end of a line are repeated on the next one
        if (!cur && !(it.b)) open();
        if (it.e) { cur.ev.push(it.e); it.e.page = page; }
        else if (it.k) setKey(cur, it.k); else if (it.t) setTime(cur, it.t); else if (it.volta) cur.volta = [it.volta];
        else {
          const b = it.b, start = b.k === "rstart" || b.k === "rboth", stop = b.k === "rend" || b.k === "rboth", prev = cur && cur.ev.length ? cur : null;
          if (b.p < SURE && prev) cur.doubt = true;
          if (stop) { const t = prev || (cur ? M[M.length - 2] : M[M.length - 1]); if (t) t.repeatEnd = 2; }
          if (b.k === "dbl" || b.k === "final") { const t = prev || (cur ? M[M.length - 2] : M[M.length - 1]); if (t) t.double = true; }
          if (prev) close(b, b.u); else if (cur) { cur.u0 = u0 = b.u; }
          if (start) { if (cur && !cur.ev.length) cur.repeatStart = true; else pendingStart = true; }
        }
      }
      if (cur) { if (cur.ev.length) { cur.doubt = true; close(null, s.end - 8); } else { M.pop(); if (cur.repeatStart) pendingStart = true; if (cur.key || cur.time) carry(cur, used[li + 1]); } }
      if (M.length) M[M.length - 1].breakAfter = true;
      s.notices.forEach(n => score.notices.push(Object.assign({ page, measure: noticeBar(n, s) }, n)));
      function noticeBar(n) { if (n.u == null) return null; const i = M.findIndex(m => m.page === page && m.ev.some(e => s.events.includes(e) && Math.abs(e.u - n.u) < 9)); return i < 0 ? null : i; }
    });
    function carry(m) { if (m.key) { key = null; score.keySignature = score.keySignature.status === "unresolved" ? m.key : score.keySignature; } if (m.time) curTime = null; }
    if (M.length) { M[M.length - 1].breakAfter = false; if (!M[M.length - 1].repeatEnd) M[M.length - 1].double = false; }

    for (let i = M.length - 1; i >= 0; i--) { // several bars of rest written as one
      const m = M[i], e = m.ev.length === 1 && m.ev[0].multi > 1 ? m.ev[0] : null; if (!e) continue; const l = Array.from({ length: Math.min(e.multi, 99) }, (x, k) => Object.assign({}, m, { ev: [Object.assign({}, e, { reasons: e.reasons.slice() })], repeatStart: !k && m.repeatStart, key: k ? null : m.key, time: k ? null : m.time, repeatEnd: 0, double: false, breakAfter: false }));
      Object.assign(l[l.length - 1], { repeatEnd: m.repeatEnd, double: m.double, breakAfter: m.breakAfter }); M.splice(i, 1, ...l);
    }

    // lengths, one bar at a time, with the metre that holds there
    let t = score.timeSignature; if (t.status === "unresolved") { const g = guessTime(M); score.suggestedTime = g; if (g) t = g; }
    M.forEach((m, i) => { if (m.time) t = m.time; const cap = barTicks(t); fitBar(m, cap, i === 0 || i === M.length - 1 || m.repeatEnd || m.repeatStart || m.volta); });
    M.forEach((m, i) => {
      const { ev, u0, u1, doubt } = m; delete m.ev; delete m.u0; delete m.u1; delete m.doubt; m.index = i; score.measures.push(m);
      if (doubt) { m.status = "uncertain"; score.notices.push({ code: "barline", measure: i, page: m.page, bbox: m.bbox }); }
      for (const e of ev) {
        const d = 34 + (e.pos || 0), o = { kind: e.kind, type: e.type, dots: e.dots, tuplet: e.tuplet ? Object.assign({}, e.tuplet, { id: `${i}-${li(e)}-${e.tuplet.id}` }) : null, measure: i, page: e.page, bbox: e.bbox, engine, confidence: Math.round(e.conf * 1000) / 1000,
          articulation: e.art, dynamics: e.dyn || null, breath: !!e.breath, reasons: e.reasons, status: e.unread ? "unresolved" : e.reasons.length ? "uncertain" : "auto" };
        if (e.full) o.duration = e.full;
        if (e.kind === "note") { o.step = LETTERS[d % 7]; o.octave = Math.floor(d / 7); o.accidental = e.acc; }
        const x = Score.makeEvent(o); if (e.grace) { x.grace = true; x.duration = 0; } score.events.push(x); arcs.push([x, e.arc]);
      }
    });
    function li(e) { return used.findIndex(s => s.events.includes(e)); }
    joinArcs(score, arcs.filter(a => !a[0].grace)); if (!score.clef) score.clef = "treble";
    if (!used.some(s => s.clef === "clefG") && used.length) score.notices.push({ code: "no-clef" });
    return Score.refresh(score, { pitches: true });
  }

  const lengthOf = e => e.full || (e.grace ? 0 : ticksOf(e.type, e.dots, e.tuplet));
  /* When a bar does not add up, look at what the reader itself was unsure about. One change of reading at most two places, always marked. */
  function fitBar(m, cap, loose) {
    const ev = m.ev; if (!ev.length) return;
    const real = ev.filter(e => !e.grace);
    if (real.length === 1 && real[0].kind === "rest" && real[0].type === "whole") { real[0].full = cap; return; } // a whole rest alone fills any bar
    const sum = () => ev.reduce((a, e) => a + lengthOf(e), 0); const has = sum(); if (has === cap || (loose && has < cap)) return;
    const opts = [];
    real.forEach(e => {
      const now = lengthOf(e), p0 = e.alt, set = (o, p) => { const q = Object.assign({}, e, o), d = lengthOf(q) - now; if (d) opts.push({ e, o, d, p }); };
      const pd = p0.dots[e.dots] || .01; [0, 1, 2].forEach(k => { if (k !== e.dots) set({ dots: k }, p0.dots[k] / pd); });
      if (p0.flags && e.head === "head") { const f = FLAG.indexOf(e.type); FLAG.forEach((x, k) => { if (k !== f) { set({ type: x }, p0.flags[k] / p0.flags[f]); [0, 1].forEach(q => q !== e.dots && set({ type: x, dots: q }, p0.flags[k] / p0.flags[f] * p0.dots[q] / pd)); } }); }
      if (p0.p < .7) opts.push({ e, drop: true, d: -now, p: (1 - p0.p) / p0.p });
    });
    const good = opts.filter(o => o.p > .02).sort((a, b) => b.p - a.p).slice(0, 40); let best = null;
    for (const a of good) { if (has + a.d === cap && (!best || a.p > best.p)) best = { p: a.p, l: [a] }; for (const b of good) if (b.e !== a.e && has + a.d + b.d === cap && a.p * b.p > .02 && (!best || a.p * b.p > best.p)) best = { p: a.p * b.p, l: [a, b] }; }
    // three equal notes too long for the bar are often a triplet printed without its number: only when one place fits, or one clearly better than the others
    if (has > cap && !(best && best.p > .3)) { const g = bareTriplets(ev, has - cap); if (g) { g.forEach((e, i) => { e.tuplet = { id: `m${(i / 3) | 0}`, actual: 3, normal: 2 }; if (!e.reasons.includes("tuplet")) e.reasons.push("tuplet"); }); return; } }
    if (!best) return;
    for (const c of best.l) { if (c.drop) ev.splice(ev.indexOf(c.e), 1); else { Object.assign(c.e, c.o); if (!c.e.reasons.includes("duration")) c.e.reasons.push("duration"); } }
  }
  function bareTriplets(ev, over) {
    const l = ev.filter(e => !e.grace), fits = [], lg = e => { const p = e.tup ? e.tup[0] : .1; return Math.max(-3, Math.min(3, Math.log((p + 1e-4) / (1 - p + 1e-4)))); };
    // groups start on a beat of their own size, counted with the groups before them already shortened
    (function walk(i, at, left, got, s) {
      if (!left) { fits.push({ got, s }); return; } if (i >= l.length || fits.length > 60) return;
      const u = ticksOf(l[i].type), g = l.slice(i, i + 3);
      if (u <= 1680 && u <= left && at % (2 * u) === 0 && g.length === 3 && g.every(e => e.type === l[i].type && !e.dots && !e.tuplet && e.kind === "note")) walk(i + 3, at + 2 * u, left - u, got.concat(g), s + g.reduce((a, e) => a + lg(e), 0) / 3);
      walk(i + 1, at + lengthOf(l[i]), left, got, s);
    })(0, 0, over, [], 0);
    fits.sort((a, b) => b.s - a.s); return fits.length && (fits.length === 1 || fits[0].s - fits[1].s > .7) ? fits[0].got : null;
  }
  /* Only a suggestion for the person: the metre most bars agree on. */
  function guessTime(M) {
    const c = new Map(); for (const m of M) { const l = m.ev.filter(e => !(e.kind === "rest" && e.type === "whole")); if (l.length) { const s = l.reduce((a, e) => a + lengthOf(e), 0); c.set(s, (c.get(s) || 0) + 1); } }
    const [t, n] = [...c].sort((a, b) => b[1] - a[1])[0] || [0, 0], r = { 6720: [4, 4], 5040: [3, 4], 3360: [2, 4], 2520: [3, 8], 7560: [9, 8], 10080: [6, 4], 8400: [5, 4] }[t]; if (!r || n < Math.max(2, M.length * .3)) return null;
    return { beats: r[0], unit: r[1], symbol: null, status: "unresolved" };
  }
  /* An arc between neighbours of the same pitch is a tie, any other arc is a slur. Half arcs are left out and reported. */
  function joinArcs(score, list) {
    const notes = list; let open = null;
    for (let i = 0; i < notes.length; i++) {
      const [e, a] = notes[i], n = notes[i + 1]; if (e.kind !== "note") continue; let start = a[0] > .5, stop = a[1] > .5 && !e.tieStop;
      if (stop && open) { open.slurStart = 1; e.slurStop = 1; open = null; } 
      if (start && n && n[0].kind === "note" && n[1][1] > .4 && n[0].step === e.step && n[0].octave === e.octave && (n[0].accidental == null || n[0].accidental === e.accidental)) { e.tieStart = true; n[0].tieStop = true; start = false; }
      if (start) { if (open) score.notices.push({ code: "arc", measure: open.measure, page: open.page, bbox: open.bbox }); open = e; }
    }
    if (open) score.notices.push({ code: "arc", measure: open.measure, page: open.page, bbox: open.bbox });
  }
  return { readStaff, assemble, stepOf };
});
