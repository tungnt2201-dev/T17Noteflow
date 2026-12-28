/* What happens to one page: find the sheet, straighten, clean, read the notes. The same code runs in the worker and, where a worker
   cannot start, in the page. Only one source picture is kept at a time, so that a phone with little memory can follow. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./scan-core.js"), require("../omr/classic.js"), require("../omr/sheet.js"));
  else root.NFPageJobs = factory(root.T17Scan, root.NFClassicOmr, root.NFOmrSheet);
})(typeof self !== "undefined" ? self : this, function (Scan, Omr, Sheet) {
  "use strict";
  function create() {
    let src = null, engine = null;
    const need = m => { if (!src || src.key !== m.key) { const e = new Error("need-source"); e.code = "need"; throw e; } return src.img; };
    const straight = (img, job, limit) => Scan.geometryOnly(img, Object.assign(Scan.defaultJob("sheet"), job), { limit });
    const ops = {
      source(m) { src = { key: m.key, img: { width: m.width, height: m.height, data: new Uint8ClampedArray(m.buffer) } }; return {}; },
      drop() { src = null; if (engine) engine.release(); return {}; },
      detect(m) { return Sheet.detect(need(m)); },
      view(m) { // kind: straight | clean
        const img = need(m); let out;
        if (m.kind === "clean") { const base = Scan.defaultJob("sheet"); out = Scan.processPage(img, Object.assign(base, m.job, { params: Object.assign(base.params, m.job.params), autoCrop: false, deskew: false }), { limit: m.limit }).image; }
        else out = straight(img, m.job, m.limit);
        return { width: out.width, height: out.height, buffer: out.data.buffer };
      },
      async read(m, progress) {
        engine = engine || Omr.create(); const img = need(m), limit = m.lowMemory ? 2500 : 3400; let page = straight(img, m.job, limit); const w = page.width, h = page.height;
        const r = await engine.readPage(page, m.page || 0, progress, m.options || {}); page = null;
        if (m.lowMemory) engine.release(); r.width = w; r.height = h; return { page: r };
      },
      cancel() { if (engine) engine.cancel(); return {}; }
    };
    return { run: async (m, progress = () => {}) => { if (!ops[m.op]) throw new Error("unknown " + m.op); return ops[m.op](m, progress); } };
  }
  return { create };
});
