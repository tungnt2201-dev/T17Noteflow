/* Shared by the new screens: language, small DOM helpers, storage of scan projects, and the page worker. */
(function () {
  "use strict";
  const UI = window.NFUI = {};
  const V = (document.querySelector('meta[name="nf-version"]') || {}).content || "";
  let lang = "vi"; try { lang = localStorage.getItem("nf-lang") || "vi"; } catch (e) {}
  UI.lang = () => lang; UI.t = (vi, en) => lang === "en" ? en : vi;
  const langHooks = []; UI.onLang = f => langHooks.push(f);
  UI.setLang = l => { lang = l === "en" ? "en" : "vi"; document.documentElement.lang = lang; try { localStorage.setItem("nf-lang", lang); } catch (e) {} langHooks.forEach(f => f()); };
  UI.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  UI.el = html => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  UI.native = window.NFAndroid || null; UI.mobile = document.documentElement.classList.contains("mobile");
  UI.icon = (d, fill) => `<svg class="nf-i" viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  UI.dl = (blob, name) => window.NFApp.saveFile(name, blob);

  // ---------- memory: a phone with 4 GB or less, or one the person marked as slow ----------
  UI.lowMemory = () => { let s = null; try { s = localStorage.getItem("nf-lowmem"); } catch (e) {} if (s === "1" || s === "0") return s === "1"; let mb = 0; try { mb = UI.native && UI.native.memoryMb ? UI.native.memoryMb() : 0; } catch (e) {} return mb ? mb < 4600 : (navigator.deviceMemory || 8) <= 3; };

  // ---------- storage: IndexedDB in browsers and on Android, files next to the user's data in the Windows app ----------
  const NL = !!(window.NL_OS && window.Neutralino); let dbp = null, dirp = null;
  const db = () => dbp = dbp || new Promise((res, rej) => { const r = indexedDB.open("noteflow-scan", 1); r.onupgradeneeded = () => { r.result.createObjectStore("projects", { keyPath: "id" }); r.result.createObjectStore("blobs"); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = async (store, mode, f) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error("storage")); }); };
  const dir = () => dirp = dirp || (async () => { const N = window.Neutralino, base = (await N.os.getPath("data")).replace(/\\/g, "/") + "/T17NoteFlow"; for (const p of [base, base + "/scans"]) try { await N.filesystem.createDirectory(p); } catch (e) {} return base + "/scans/"; })();
  UI.store = NL ? {
    async projects() { const d = await dir(), out = []; for (const f of await Neutralino.filesystem.readDirectory(d)) if (/\.json$/.test(f.entry)) try { out.push(JSON.parse(await Neutralino.filesystem.readFile(d + f.entry))); } catch (e) {} return out; },
    async save(p) { await Neutralino.filesystem.writeFile(await dir() + p.id + ".json", JSON.stringify(p)); },
    async putBlob(k, b) { await Neutralino.filesystem.writeBinaryFile(await dir() + k + ".bin", await b.arrayBuffer()); },
    async getBlob(k) { try { return new Blob([await Neutralino.filesystem.readBinaryFile(await dir() + k + ".bin")]); } catch (e) { return null; } },
    async delBlob(k) { try { await Neutralino.filesystem.remove(await dir() + k + ".bin"); } catch (e) {} },
    async remove(id) { try { await Neutralino.filesystem.remove(await dir() + id + ".json"); } catch (e) {} }
  } : {
    projects: () => tx("projects", "readonly", s => s.getAll()), save: p => tx("projects", "readwrite", s => s.put(p)),
    putBlob: (k, b) => tx("blobs", "readwrite", s => s.put(b, k)), getBlob: k => tx("blobs", "readonly", s => s.get(k)), delBlob: k => tx("blobs", "readwrite", s => s.delete(k)), remove: id => tx("projects", "readwrite", s => s.delete(id))
  };

  // The Windows app gets a new address at every start, so what the browser remembers is gone each time: the settings are kept in a file as well.
  const KEPT = ["nf-lang", "nf-theme", "nf-calm", "nf-lowmem", "nf-smart", "nf-reader", "nf-practice", "nf-practice-help", "nf-review-w", "nf-area"], prefHooks = []; let keepT = 0;
  UI.onPrefs = f => prefHooks.push(f);
  UI.loadPrefs = async () => {
    if (!NL) return; let had = null; try { had = JSON.parse(await window.Neutralino.storage.getData("prefs")); } catch (e) {}
    const save = () => { clearTimeout(keepT); keepT = setTimeout(() => { const o = {}; for (const k of KEPT) { const v = localStorage.getItem(k); if (v != null) o[k] = v; } window.Neutralino.storage.setData("prefs", JSON.stringify(o)).catch(() => {}); }, 200); };
    if (had) for (const k of KEPT) if (typeof had[k] === "string") localStorage.setItem(k, had[k]);
    for (const n of ["setItem", "removeItem"]) { const f = Storage.prototype[n]; Storage.prototype[n] = function (k) { f.apply(this, arguments); if (KEPT.includes(k)) save(); }; }
    if (had) { if (had["nf-lang"]) UI.setLang(had["nf-lang"]); prefHooks.forEach(f => f()); }
  };

  // ---------- page worker ----------
  const FILES = ["score/score-model.js", "scan/scan-core.js", "omr/kernels.js", "omr/model.js", "omr/staff.js", "omr/sheet.js", "omr/net.js", "omr/decode.js", "omr/classic.js", "omr/smart.js", "scan/page-jobs.js"];
  const loaded = {}; UI.load = src => loaded[src] = loaded[src] || new Promise((res, rej) => { const s = document.createElement("script"); s.src = src + "?v=" + V; s.onload = res; s.onerror = () => rej(new Error("load " + src)); document.head.appendChild(s); });
  let worker = null, local = null, n = 0; const wait = new Map();
  function start() {
    if (worker || local) return;
    try { worker = new Worker("scan/page-worker.js?v=" + V); }
    catch (e) { return fallback(); }
    worker.onmessage = e => { const m = e.data, w = wait.get(m.id); if (!w) return; if (m.progress) { w.progress(m.progress); return; } wait.delete(m.id); if (m.error) { const x = new Error(m.error); x.code = m.code; w.rej(x); } else w.res(m.result); };
    worker.onerror = e => { e.preventDefault && e.preventDefault(); const all = [...wait.values()]; wait.clear(); worker.terminate(); worker = null; if (!start.ok) fallback(); all.forEach(w => { const x = new Error(e.message || "worker"); x.code = start.ok ? "crash" : "retry"; w.rej(x); }); };
  }
  function fallback() { local = (async () => { for (const f of FILES) await UI.load(f); return window.NFPageJobs.create(); })(); }
  /* call({op, key, ...}, progress) -> result. getSource() is asked for the picture when the worker does not hold it. */
  UI.job = async function (m, { progress = () => {}, getSource = null } = {}) {
    const once = (msg, transfer) => { start(); if (local) return local.then(j => j.run(msg, progress)); return new Promise((res, rej) => { const id = ++n; wait.set(id, { res: r => { start.ok = true; res(r); }, rej, progress }); worker.postMessage(Object.assign({ id }, msg), transfer || []); }); };
    for (let k = 0; ; k++) {
      try { return await once(m); }
      catch (e) {
        if (e.code === "model" && k < 3) { const b = await UI.store.getBlob(UI.reader.KEY); if (!b) throw e; await once({ op: "model", buffer: await b.arrayBuffer() }); continue; }
        if (k > 2 || !(e.code === "need" || e.code === "retry") || !getSource) throw e;
        const s = await getSource(); await once({ op: "source", key: m.key, width: s.width, height: s.height, buffer: s.data.buffer }, [s.data.buffer]);
      }
    }
  };
  /* The optional reader, installed from a file on this device. "nf-reader" remembers what was installed, "nf-smart" whether to use it. */
  UI.reader = {
    KEY: "reader-model", info() { try { return JSON.parse(localStorage.getItem("nf-reader")); } catch (e) { return null; } },
    get on() { try { return !!this.info() && localStorage.getItem("nf-smart") === "1"; } catch (e) { return false; } }, set on(v) { try { localStorage.setItem("nf-smart", v ? "1" : "0"); } catch (e) {} },
    async install(file) {
      if (file.size > 64e6) throw new Error("unknown-model"); const buffer = await file.arrayBuffer(), r = await UI.job({ op: "checkModel", buffer });
      await UI.store.putBlob(this.KEY, new Blob([buffer])); localStorage.setItem("nf-reader", JSON.stringify(r)); this.on = !UI.lowMemory(); return r; // a slow device keeps it off until the person turns it on
    },
    async remove() { localStorage.removeItem("nf-reader"); this.on = false; await UI.store.delBlob(this.KEY); UI.freeWorker(); }
  };
  UI.freeWorker = () => { if (worker && !wait.size) { worker.terminate(); worker = null; } };

  /* A picture file, turned the way the camera says and no larger than limit, as pixels. */
  let decoding = Promise.resolve(); // one at a time: a photo of a modern phone takes up to 200 MB while it is opened
  UI.decode = (blob, limit) => { const r = decoding.then(() => decode(blob, limit)); decoding = r.catch(() => {}); return r; };
  async function decode(blob, limit) {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image(); img.decoding = "async"; img.src = url; await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error("image")); });
      const w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, limit / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, c.width, c.height); img.src = "";
      const d = g.getImageData(0, 0, c.width, c.height); c.width = c.height = 0; return { width: d.width, height: d.height, data: d.data, natural: [w, h] };
    } finally { URL.revokeObjectURL(url); }
  }
  UI.toBlob = (img, type = "image/jpeg", q = .85) => new Promise((res, rej) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.buffer || img.data), img.width, img.height), 0, 0); c.toBlob(b => { c.width = c.height = 0; b ? res(b) : rej(new Error("image")); }, type, q); });
})();
