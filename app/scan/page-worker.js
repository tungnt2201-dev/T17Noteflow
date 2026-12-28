/* Worker around page-jobs.js: keeps the interface responsive while a page is processed. */
"use strict";
importScripts("../ui/compat.js", "../core.js", "../score/score-model.js", "scan-core.js", "../omr/kernels.js", "../omr/model.js", "../omr/staff.js", "../omr/sheet.js", "../omr/net.js", "../omr/decode.js", "../omr/classic.js", "../omr/smart.js", "page-jobs.js");
const jobs = self.NFPageJobs.create();
self.onmessage = async e => {
  const m = e.data;
  try { const r = await jobs.run(m, p => self.postMessage({ id: m.id, progress: p })); self.postMessage({ id: m.id, result: r }, r.buffer ? [r.buffer] : []); }
  catch (err) { self.postMessage({ id: m.id, error: String(err && err.message || err), code: err && (err.code || err.name) }); }
};
