/* Counts what a reading got right. Both sides are Score Models; bars and notes are matched by edit distance, so one lost note does not spoil the rest. */
"use strict";
const S = require("../../../app/score/score-model.js");
const seq = score => score.measures.map((m, i) => S.eventsOf(score, i).filter(e => !e.grace));
const cost = (a, b) => { if (!a || !b) return 1; if (a.kind !== b.kind) return 1.9; let c = 0; if (a.kind === "note") { if (a.step !== b.step || a.octave !== b.octave) c += .7; if (a.alter !== b.alter) c += .15; } if (a.duration !== b.duration) c += .4; return c; };
function align(A, B, f, gap) {
  const n = A.length, m = B.length, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  for (let i = 1; i <= n; i++) D[i][0] = D[i - 1][0] + gap(A[i - 1]); for (let j = 1; j <= m; j++) D[0][j] = D[0][j - 1] + gap(B[j - 1]);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j - 1] + f(A[i - 1], B[j - 1]), D[i - 1][j] + gap(A[i - 1]), D[i][j - 1] + gap(B[j - 1]));
  const out = []; let i = n, j = m; while (i || j) { if (i && j && Math.abs(D[i][j] - D[i - 1][j - 1] - f(A[i - 1], B[j - 1])) < 1e-9) out.push([A[--i], B[--j]]); else if (i && Math.abs(D[i][j] - D[i - 1][j] - gap(A[i - 1])) < 1e-9) out.push([A[--i], null]); else out.push([null, B[--j]]); }
  return { cost: D[n][m], pairs: out.reverse() };
}
const same = (a, b) => a.length === b.length && a.every((e, i) => e.kind === b[i].kind && e.duration === b[i].duration && (e.kind !== "note" || (e.step === b[i].step && e.octave === b[i].octave && e.alter === b[i].alter)));
function compare(truth, got) {
  const A = truth.events.filter(e => !e.grace), B = got.events.filter(e => !e.grace), p = align(A, B, cost, () => 1).pairs, r = { notes: 0, found: 0, extra: 0, step: 0, octave: 0, accidental: 0, duration: 0, rests: 0, restsFound: 0, restsExtra: 0, bars: 0, barsRight: 0, barsGot: got.measures.length, ties: 0, tiesFound: 0 }, wrong = [];
  for (const [a, b] of p) {
    if (a && a.kind === "note") { r.notes++; if (a.tieStart) { r.ties++; if (b && b.tieStart) r.tiesFound++; } }
    if (a && a.kind === "rest") { r.rests++; if (b && b.kind === "rest" && b.duration === a.duration) r.restsFound++; }
    if (b && !a) b.kind === "note" ? r.extra++ : r.restsExtra++;
    if (a && b && a.kind === "note" && b.kind === "note") { r.found++; if (a.step === b.step) r.step++; if (a.step === b.step && a.octave === b.octave) { r.octave++; if (a.alter === b.alter) r.accidental++; } if (a.duration === b.duration) r.duration++; }
    if (!a || !b || cost(a, b) > 0) wrong.push([a, b]);
  }
  const x = seq(truth).filter(l => l.length), y = seq(got), q = align(x, y, (a, b) => same(a, b) ? 0 : Math.min(1.99, .2 + align(a, b, cost, () => 1).cost / Math.max(a.length, b.length, 1)), () => 1).pairs; r.bars = x.length; r.barsRight = q.filter(([a, b]) => a && b && same(a, b)).length;
  r.key = truth.keySignature.fifths === got.keySignature.fifths ? 1 : 0; r.time = truth.timeSignature.beats === got.timeSignature.beats && truth.timeSignature.unit === got.timeSignature.unit ? 1 : 0; r.sheets = 1; r.wrong = wrong; return r;
}
const add = (t, r) => { for (const k in r) if (typeof r[k] === "number") t[k] = (t[k] || 0) + r[k]; return t; };
const pc = (a, b) => b ? (100 * a / b).toFixed(1) + "%" : "-";
const line = r => `recall ${pc(r.found, r.notes)} precision ${pc(r.found, r.found + r.extra)} | of found: pitch ${pc(r.octave, r.found)} accidental ${pc(r.accidental, r.octave)} duration ${pc(r.duration, r.found)} | rests ${pc(r.restsFound, r.rests)} | bars right ${pc(r.barsRight, r.bars)} (${r.barsRight}/${r.bars}) | key ${r.key}/${r.sheets} time ${r.time}/${r.sheets}`;
module.exports = { compare, add, line, align };
