/* T17 Classic OMR: the built-in music reader. Everything runs on this device; no picture ever leaves it.
   Engine interface: recognize(input, options, onProgress), cancel(), getCapabilities(), getVersion(). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./staff.js"), require("./net.js"), require("./decode.js"));
  else root.NFClassicOmr = factory(root.NFOmrStaff, root.NFOmrNet, root.NFOmrDecode);
})(typeof self !== "undefined" ? self : this, function (Staff, Net, Decode) {
  "use strict";
  const VERSION = "1.0.0", NAME = "T17 Classic OMR";
  function create(opt = {}) {
    let net = null, stop = false; const pause = () => new Promise(r => setTimeout(r, 0));
    const check = () => { if (stop) { const e = new Error("cancelled"); e.name = "AbortError"; throw e; } };
    /* One picture -> its staves with everything read from them (plain data, can be stored with the project). */
    async function readPage(img, page = 0, onProgress = () => {}, options = {}) {
      stop = false; const w = img.width, h = img.height; onProgress({ stage: "staves", page, value: 0 }); await pause();
      const a = Staff.analyse(img, options), out = { page, width: w, height: h, space: a.space, strength: a.strength, staves: [], warnings: [] };
      if (!a.staves.length) { out.warnings.push("no-staff"); return out; }
      if (a.space < 6.5) out.warnings.push("low-resolution");
      net = net || Net.create({ wasm: options.wasm });
      for (let i = 0; i < a.staves.length; i++) {
        check(); onProgress({ stage: "symbols", page, value: i / a.staves.length, staff: i + 1, staves: a.staves.length }); await pause();
        const a0 = a.scale, st = Staff.strip(a.ink, a.staves[i]), peaks = net.run(st), r3 = v => Math.round(v * 1e5) / 1e5;
        st.box = (u0, v0, u1, v1) => { const p = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]].map(([u, v]) => st.map(u, v)), X = p.map(q => q[0] * a.scale / w), Y = p.map(q => q[1] * a.scale / h), x = Math.max(0, Math.min(...X)), y = Math.max(0, Math.min(...Y)); return [r3(x), r3(y), r3(Math.min(1, Math.max(...X)) - x), r3(Math.min(1, Math.max(...Y)) - y)]; };
        let s = Decode.readStaff(peaks, st); if (options.smart) { const t = Staff.strip(a.ink, a.staves[i], options.smart.FORM), own = s; s = options.smart.toStaff(options.smart.reader.read(t), own, st); s.own = options.debug ? own : undefined; }
        s.page = page; s.region = st.box(0, 40, st.used, 120); s.contrast = st.contrast; s.grid = []; for (let u = 0; ; u = Math.min(st.used, u + 60)) { const a = st.map(u, 40), b = st.map(u, 120); s.grid.push([u, r3(a[0] * a0 / w), r3(a[1] * a0 / h), r3(b[0] * a0 / w), r3(b[1] * a0 / h)]); if (u >= st.used) break; } delete s.box;
        if (options.debug) { s.peaks = peaks; s.strip = st; }
        if (s.clef || (s.events.length > 1 && !a.staves[i].guided)) out.staves.push(s); // a staff only guessed from its neighbours must at least show a clef
      }
      if (!out.staves.length) out.warnings.push("no-staff");
      onProgress({ stage: "symbols", page, value: 1 }); return out;
    }
    const assemble = (pages, name) => { const list = pages.flatMap(p => p.staves), s = Decode.assemble(list, { engine: name || `${NAME} ${VERSION}` }); s.pages = pages.map(p => ({ index: p.page, width: p.width, height: p.height, space: p.space, warnings: p.warnings })); return s; };
    return {
      async recognize(input, options = {}, onProgress = () => {}) { const list = Array.isArray(input) ? input : [input], pages = []; for (let i = 0; i < list.length; i++) pages.push(await readPage(list[i], i, p => onProgress(Object.assign({ pages: list.length }, p)), options)); const score = assemble(pages); return { score, pages }; },
      readPage, assemble, cancel() { stop = true; }, getVersion: () => VERSION, release() { if (net) net.free(); net = null; },
      getCapabilities: () => ({ id: "t17-classic", name: NAME, offline: true, platforms: ["windows", "android", "web"], voices: 1, clefs: ["treble"], simd: Net.simd() })
    };
  }
  return { create, VERSION, NAME };
});
