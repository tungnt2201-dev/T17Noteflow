/* PDF pages as pictures, one at a time. Android draws them with its own PdfRenderer; elsewhere pdf.js from vendor/ does it. Nothing is loaded from the network. */
(function () {
  "use strict";
  const UI = window.NFUI, native = UI.native && UI.native.pickPdf ? UI.native : null; let waiting = null;
  async function open(pick) {
    if (native) {
      const p = await new Promise(res => { waiting = res; native.pickPdf(); }); if (!p || !p.pages) { if (p && p.error) throw new Error(p.error); return null; }
      return { count: p.pages, name: p.name || "PDF", async render(n, width) { const r = await fetch(`pdf/${p.token}/${n - 1}?w=${width}`); if (!r.ok) throw new Error("pdf"); return new Blob([await r.arrayBuffer()], { type: "image/jpeg" }); }, close() { native.closePdf(); } };
    }
    const f = (await pick("application/pdf,.pdf"))[0]; if (!f) return null; return fromFile(f);
  }
  async function fromFile(f) {
    const base = new URL("vendor/pdfjs/", location.href).href, lib = await import(base + "pdf.min.js"); lib.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.js";
    const task = lib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, enableXfa: false, standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/", disableAutoFetch: true, stopAtErrors: false }), doc = await task.promise;
    return { count: doc.numPages, name: f.name.replace(/\.pdf$/i, "") || "PDF", close() { task.destroy(); }, async render(n, width) {
      const page = await doc.getPage(n), v1 = page.getViewport({ scale: 1 }), k = width / Math.max(v1.width, v1.height * .7), v = page.getViewport({ scale: k }), c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
      await page.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: v, background: "#fff" }).promise; page.cleanup(); const b = await new Promise(r => c.toBlob(r, "image/jpeg", .92)); c.width = c.height = 0; return b; } };
  }
  window.NFPdf = { open, fromFile, picked(p) { const w = waiting; waiting = null; if (w) w(p); } };
})();
