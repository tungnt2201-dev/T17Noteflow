/* Scan to Score: take pages in, straighten them, read the notes, and check the result against the picture. */
(function () {
  "use strict";
  const UI = window.NFUI, { t, el, esc, icon } = UI, Sc = () => window.NoteFlowScore, A = () => window.NFApp;
  const I = {
    camera: icon('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>'), image: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 17 5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9.5" r="1.2"/>'),
    pdf: icon('<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>'), xml: icon('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13 6l-2 12"/>'), left: icon('<path d="m14 6-6 6 6 6"/>'), right: icon('<path d="m10 6 6 6-6 6"/>'), up: icon('<path d="m6 14 6-6 6 6"/>'), down: icon('<path d="m6 10 6 6 6-6"/>'),
    turn: icon('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'), crop: icon('<path d="M6 2v16h16M2 6h16v16"/>'), trash: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>'), swap: icon('<path d="M7 4v13m0 0-3-3m3 3 3-3M17 20V7m0 0-3 3m3-3 3 3"/>'), redo: icon('<path d="M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5"/>'),
    check: icon('<path d="m5 13 4 4L19 7"/>'), next: icon('<path d="M5 12h12M13 7l5 5-5 5"/>'), undo: icon('<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>'), redoA: icon('<path d="m16 5 4 4-4 4"/><path d="M20 9H10a5 5 0 0 0 0 10h4"/>'), more: icon('<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>', 1),
    plus: icon('<path d="M12 5v14M5 12h14"/>'), close: icon('<path d="M6 6l12 12M18 6 6 18"/>'), back: icon('<path d="M19 12H5m6-6-6 6 6 6"/>')
  };
  const MIDDLE = 1900, uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  let root = null, P = null, projects = [], cur = 0, view = "corners", busy = null, urls = new Map(), saveT = 0, blobs = new Map();
  const R = { score: null, sel: null, sel2: null, issues: [], past: [], future: [], tab: "image", page: 0, tk: null, map: null, shown: null, zoom: null };

  // ---------- dialogs ----------
  UI.dialog = function (title, body, buttons, { wide = false } = {}) {
    return new Promise(res => {
      const d = el(`<div class="nf-dlg"><div class="nf-dlgbox${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3><div class="nf-dlgbody"></div><div class="nf-dlgbtns"></div></div></div>`), b = d.querySelector(".nf-dlgbody");
      if (typeof body === "string") b.innerHTML = body; else b.append(body);
      const done = v => { if (!d.isConnected) return; d.remove(); UI.dialog.open = null; document.removeEventListener("keydown", key, true); res(v); }, key = e => { if (e.key === "Escape") { e.stopPropagation(); done(null); } };
      buttons.forEach(([label, v, main]) => { const x = el(`<button class="${main ? "main" : ""}">${esc(label)}</button>`); x.onclick = () => { const r = typeof v === "function" ? v(b) : v; if (r !== undefined) done(r); }; d.querySelector(".nf-dlgbtns").append(x); });
      d.onpointerdown = e => { if (e.target === d) done(null); }; document.addEventListener("keydown", key, true); document.body.append(d); UI.dialog.open = done; const f = b.querySelector("input,select") || d.querySelector("button.main"); if (f && !UI.mobile) f.focus();
    });
  };
  const say = m => A().toast(m), sure = (title, text, ok) => UI.dialog(title, `<p>${esc(text)}</p>`, [[t("Hủy", "Cancel"), null], [ok, true, 1]]);

  // ---------- project ----------
  const srcKey = (pg, k) => `${P.id}-${pg.id}-${k}`;
  function changed() { if (!P) return; P.updated = Date.now(); clearTimeout(saveT); saveT = setTimeout(flush, 500); }
  async function flush() { clearTimeout(saveT); if (!P) return; if (R.score) P.score = R.score; try { await UI.store.save(JSON.parse(JSON.stringify(P))); } catch (e) { say(t("Không lưu được dự án scan: bộ nhớ đầy?", "Could not save the scan project: storage full?")); } }
  async function newProject(name) { P = { schema: "t17.scan/1", id: uid("s"), name: name || t("Bản scan ", "Scan ") + new Date().toLocaleDateString(UI.lang() === "en" ? "en-GB" : "vi-VN"), created: Date.now(), updated: Date.now(), stage: "pages", pages: [], score: null, pitch: null }; R.score = null; reset(); }
  function reset() { R.past = []; R.future = []; R.sel = R.sel2 = null; R.map = null; R.shown = null; R.page = 0; cur = 0; urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); blobs.clear(); }
  async function openProject(id) { const p = projects.find(x => x.id === id); if (!p) return; await flush(); reset(); P = p; R.score = p.score || null; for (const pg of P.pages) if (pg.status === "reading") pg.status = pg.result ? "done" : "new"; render(); }
  async function deleteProject(id) { const p = projects.find(x => x.id === id); if (!p || !(await sure(t("Xóa bản scan?", "Delete this scan?"), p.name, t("Xóa", "Delete")))) return; for (const pg of p.pages) for (const k of ["src", "show", "fix"]) await UI.store.delBlob(`${p.id}-${pg.id}-${k}`); await UI.store.remove(id); render(); }
  /* For the screen a small copy is enough ("show"): opening a 48 megapixel original for every thumbnail takes 200 MB each time. The original stays as it is. */
  const making = new Map();
  function smallCopy(pg, key) {
    if (!making.has(key)) making.set(key, (async () => { const src = await blobOf(pg, "src"); if (!src) return null; const b = await UI.toBlob(await UI.decode(src, UI.lowMemory() ? 1300 : 1900)); await UI.store.putBlob(key, b); return b; })().catch(() => null).then(b => { making.delete(key); return b; }));
    return making.get(key);
  }
  async function blobOf(pg, k) { const key = srcKey(pg, k); if (blobs.has(key)) return blobs.get(key); const b = await UI.store.getBlob(key) || (k === "show" ? await smallCopy(pg, key) : null); if (b && !UI.lowMemory()) blobs.set(key, b); return b; }
  async function urlOf(pg, k) { const key = srcKey(pg, k); if (urls.has(key)) return urls.get(key); const b = await blobOf(pg, k); if (!b) return ""; const u = URL.createObjectURL(b); urls.set(key, u); return u; }
  function forget(pg, k) { const key = srcKey(pg, k); if (urls.has(key)) { URL.revokeObjectURL(urls.get(key)); urls.delete(key); } blobs.delete(key); }

  // ---------- input ----------
  const pick = (accept, { multiple = false, capture = false } = {}) => new Promise(res => { const i = el(`<input type="file" accept="${accept}" ${multiple ? "multiple" : ""} ${capture ? 'capture="environment"' : ""} hidden>`); document.body.append(i); i.onchange = () => { res([...i.files]); i.remove(); }; i.oncancel = () => { res([]); i.remove(); }; i.click(); });
  async function addImages(files) {
    files = files.filter(f => f && f.size); if (!files.length) return; if (!P) await newProject();
    for (const f of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name || "")) { say(t("Chỉ nhận ảnh JPG, PNG hoặc WEBP", "Only JPG, PNG or WEBP pictures")); continue; }
      const pg = { id: uid("p"), name: f.name || "", job: { quad: null, rotate: 0, params: {} }, status: "new", clean: !!f.fromPdf }; await UI.store.putBlob(srcKey(pg, "src"), f); if (!UI.lowMemory()) blobs.set(srcKey(pg, "src"), f); P.pages.push(pg); cur = P.pages.length - 1;
    }
    P.stage = "pages"; changed(); render(); const mine = P; for (const pg of P.pages) if (pg.status === "new" && !pg.found && P === mine) await findPage(pg);
  }
  const sourceOf = pg => async () => UI.decode(await blobOf(pg, "src"), UI.lowMemory() ? 3000 : 4096);
  async function findPage(pg) {
    try { if (pg.clean) { pg.found = "full"; } else { const d = await UI.job({ op: "detect", key: pg.id }, { getSource: sourceOf(pg) }); pg.job.quad = d.quad; pg.found = d.quad ? "auto" : d.level ? "full" : "none"; } } catch (e) { pg.found = "none"; if (e.message === "image") { pg.status = "error"; pg.error = "image"; } }
    changed(); if (P && P.pages[cur] === pg) renderPages();
  }
  async function importPdf() {
    const pdf = await window.NFPdf.open(pick); if (!pdf) return; const n = pdf.count, low = UI.lowMemory();
    const box = el(`<div><p>${t(`File có ${n} trang. Chọn trang cần scan:`, `The file has ${n} pages. Choose the ones to scan:`)}</p><div class="nf-row"><input class="nf-range" value="${n > 1 ? "1-" + Math.min(n, low ? 4 : 10) : "1"}" inputmode="numeric" aria-label="${t("Các trang", "Pages")}"><button data-all>${t("Tất cả", "All")}</button></div><div class="nf-pdfgrid"></div></div>`), grid = box.querySelector(".nf-pdfgrid"), inp = box.querySelector("input");
    const parse = () => { const s = new Set(); for (const p of inp.value.split(/[,; ]+/)) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (m) for (let i = +m[1]; i <= Math.min(n, +(m[2] || m[1])); i++) if (i) s.add(i); } return s; };
    const mark = () => { const s = parse(); grid.querySelectorAll("button").forEach(b => b.classList.toggle("on", s.has(+b.dataset.n))); }; const write = s => { const l = [...s].sort((a, b) => a - b), o = []; for (let i = 0; i < l.length; i++) { let j = i; while (l[j + 1] === l[j] + 1) j++; o.push(j > i ? `${l[i]}-${l[j]}` : l[i]); i = j; } inp.value = o.join(", "); mark(); };
    for (let i = 1; i <= Math.min(n, 60); i++) grid.append(el(`<button data-n="${i}"><span></span><small>${i}</small></button>`)); inp.oninput = mark; box.querySelector("[data-all]").onclick = () => { inp.value = `1-${n}`; mark(); }; grid.onclick = e => { const b = e.target.closest("button"); if (!b) return; const s = parse(), k = +b.dataset.n; s.has(k) ? s.delete(k) : s.add(k); write(s); }; mark();
    let live = true; (async () => { for (const b of [...grid.children]) { if (!live) break; try { const u = URL.createObjectURL(await pdf.render(+b.dataset.n, 150)); b.querySelector("span").innerHTML = `<img src="${u}" alt="">`; } catch (e) { break; } } })();
    const ok = await UI.dialog("PDF", box, [[t("Hủy", "Cancel"), null], [t("Lấy các trang này", "Use these pages"), () => parse().size ? parse() : undefined, 1]], { wide: true }); live = false;
    if (ok) { const l = [...ok].sort((a, b) => a - b), bar = progress(t("Đang lấy trang PDF", "Reading PDF pages")); const files = []; try { for (let i = 0; i < l.length && !bar.stopped; i++) { bar.set(i / l.length, `${i + 1}/${l.length}`); const b = await pdf.render(l[i], low ? 2300 : 2900); b.name = `${pdf.name} · ${l[i]}`; b.fromPdf = true; files.push(b); } } catch (e) { say(t("Không đọc được trang PDF này", "This PDF page could not be read")); } bar.close(); if (files.length) { if (!P) await newProject(pdf.name.replace(/\.pdf$/i, "")); await addImages(files); } }
    pdf.close();
  }
  async function importXml(file) {
    try {
      const X = window.NoteFlowMusicXML, f = file || (await pick(UI.native ? "*/*" : ".musicxml,.xml,.mxl"))[0]; if (!f) return; const data = new Uint8Array(await f.arrayBuffer()); if (data[0] === 0x50) await UI.load("vendor/fflate.min.js"); const doc = X.open(data); let i = doc.suggested || 0;
      if (doc.parts.length > 1) { i = await UI.dialog(t("Chọn bè nhạc", "Choose a part"), `<label class="nf-f">${t("Bè", "Part")}<select>${doc.parts.map((p, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${esc(p.name || p.id || k + 1)}</option>`).join("")}</select></label>`, [[t("Hủy", "Cancel"), null], [t("Mở", "Open"), b => +b.querySelector("select").value, 1]]); if (i == null) return; }
      const s = X.toScore(doc, i); await flush(); await newProject(s.metadata.title || f.name.replace(/\.[^.]+$/, "")); P.source = "musicxml"; P.stage = "review"; R.score = s; P.score = s; s.suggestedMode = s.importInfo && s.importInfo.suggestedPitch; changed(); goto("scan"); if (await askPitch()) render(); else { P = null; R.score = null; render(); }
    } catch (e) { console.warn(e); await UI.dialog(t("Không mở được file này", "This file cannot be opened"), `<p>${esc(e.message)}</p>`, [["OK", true, 1]]); }
  }

  function progress(title, cancel) {
    const d = el(`<div class="nf-dlg"><div class="nf-dlgbox" role="dialog" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p class="nf-pt" aria-live="polite"></p><div class="nf-bar"><i></i></div><div class="nf-dlgbtns"><button>${t("Hủy", "Cancel")}</button></div></div></div>`), o = { stopped: false, set(v, text) { d.querySelector("i").style.width = Math.round(v * 100) + "%"; if (text != null) d.querySelector(".nf-pt").textContent = text; }, close() { d.remove(); } };
    d.querySelector("button").onclick = () => { o.stopped = true; if (cancel) cancel(); d.querySelector(".nf-pt").textContent = t("Đang dừng…", "Stopping…"); }; document.body.append(d); return o;
  }

  // ---------- reading ----------
  async function readPages(which) {
    const list = P.pages.filter(p => which ? which.includes(p) : p.status !== "done"); if (!list.length) return true; await flush(); // whatever happens now, nothing is lost
    const bar = progress(t("Đang nhận dạng nốt nhạc", "Reading the notes"), () => UI.job({ op: "cancel" })), mine = P, t0 = performance.now(); let ok = 0;
    try {
      for (let i = 0; i < list.length && !bar.stopped; i++) {
        const pg = list[i], no = P.pages.indexOf(pg) + 1; pg.status = "reading"; bar.set(i / list.length, t(`Trang ${no}: tìm khuông nhạc…`, `Page ${no}: finding the staves…`));
        try {
          const low = UI.lowMemory(), src = { getSource: sourceOf(pg), progress: p => { if (!bar.stopped && p.staves) bar.set((i + p.value) / list.length, t(`Trang ${no}: khuông ${p.staff}/${p.staves}`, `Page ${no}: staff ${p.staff} of ${p.staves}`)); } };
          const r = (await UI.job({ op: "read", key: pg.id, job: pg.job, page: 0, lowMemory: low, smart: UI.reader.on }, src)).page; pg.result = r; pg.readJob = JSON.stringify(pg.job); pg.status = r.staves.length ? "done" : "error"; pg.error = r.staves.length ? null : "no-staff"; if (r.staves.length) ok++;
          const v = await UI.job({ op: "view", key: pg.id, job: pg.job, kind: "straight", limit: low ? 1500 : MIDDLE }, src); forget(pg, "fix"); await UI.store.putBlob(srcKey(pg, "fix"), await UI.toBlob(v));
        } catch (e) { if (e.code === "AbortError") { pg.status = pg.result ? "done" : "new"; break; } console.warn(e); pg.status = "error"; pg.error = e.message === "image" ? "image" : "failed"; }
        P.updated = Date.now(); await flush();
      }
    } finally { bar.close(); if (UI.lowMemory()) UI.freeWorker(); }
    if (P !== mine) return false; P.ms = Math.round(performance.now() - t0); if (bar.stopped && !ok) { render(); return false; }
    build(); return !bar.stopped;
  }
  function build() {
    const pages = P.pages.filter(p => p.result && p.result.staves.length); if (!pages.length) return; const D = window.NFOmrDecode;
    const list = pages.flatMap(p => { const k = P.pages.indexOf(p); return JSON.parse(JSON.stringify(p.result.staves)).map(s => { s.page = k; return s; }); });
    for (const s of list) s.box = boxFrom(s); const s = D.assemble(list, { engine: pages.some(p => p.result.reader === "smart") ? (UI.reader.info() || { name: "sheet-music-scanner 1.0" }).name + " + T17 Classic OMR" : "T17 Classic OMR " + (window.NFClassicOmr ? window.NFClassicOmr.VERSION : "1") }); s.instrument = { id: "alto sax", range: "standard" }; s.metadata.title = P.name;
    s.pages = P.pages.map((p, i) => ({ index: i, width: p.result ? p.result.width : 0, height: p.result ? p.result.height : 0, space: p.result ? p.result.space : 0, warnings: p.result ? p.result.warnings : [] }));
    R.score = P.score ? window.NoteFlowReview.carryOver(R.score || P.score, s) : s; P.score = R.score; changed();
  }
  // places on the staff, from the grid the reader left behind
  function boxFrom(s) {
    const g = s.grid, at = (u, v) => { let i = 0; while (i < g.length - 2 && g[i + 1][0] < u) i++; const a = g[i], b = g[i + 1] || a, k = b[0] > a[0] ? (u - a[0]) / (b[0] - a[0]) : 0, p = n => a[n] + (b[n] - a[n]) * k, q = (v - 40) / 80; return [p(1) + (p(3) - p(1)) * q, p(2) + (p(4) - p(2)) * q]; };
    return (u0, v0, u1, v1) => { const l = [at(u0, v0), at(u1, v0), at(u0, v1), at(u1, v1)], X = l.map(p => p[0]), Y = l.map(p => p[1]), x = Math.min(...X), y = Math.min(...Y); return [x, y, Math.max(...X) - x, Math.max(...Y) - y]; };
  }

  // ---------- questions before the notes are used ----------
  const KEYS = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7], NAMES = ["Cb", "Gb", "Db", "Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#"], MIN = ["Ab", "Eb", "Bb", "F", "C", "G", "D", "A", "E", "B", "F#", "C#", "G#", "D#", "A#"];
  const keyName = f => t(`${NAMES[f + 7]} trưởng / ${MIN[f + 7]} thứ`, `${NAMES[f + 7]} major / ${MIN[f + 7]} minor`) + (f ? ` (${Math.abs(f)}${f > 0 ? "♯" : "♭"})` : "");
  const TIMES = ["4/4", "3/4", "2/4", "6/8", "2/2", "3/8", "9/8", "12/8", "5/4", "6/4", "3/2", "C", "C|"], timeOf = v => v === "C" ? [4, 4, "common"] : v === "C|" ? [2, 2, "cut"] : [...v.split("/").map(Number), null];
  async function askPitch() {
    const s = R.score, k = s.keySignature, m = s.timeSignature, g = s.suggestedTime, unkey = k.status === "unresolved", untime = m.status === "unresolved", now = untime ? g ? `${g.beats}/${g.unit}` : "4/4" : Sc().timeText(m), mode = P.pitch || s.suggestedMode || "written", bpm = s.tempo.bpm;
    const note = (bad, a, b) => `<small class="${bad ? "bad" : ""}">${bad ? a : b}</small>`, seen = t("đọc được từ bản nhạc", "read from the page");
    const box = `<fieldset><legend>${t("Bản nhạc này viết cho", "This page is written for")}</legend>
      ${[["written", t("Sax alto (nốt viết)", "Alto sax (written pitch)"), t("Giữ nguyên nốt như trên giấy. Thường dùng nhất.", "Notes stay as printed. The usual choice.")], ["concert", t("Nhạc cụ cao độ thật: piano, hát, guitar", "Concert pitch: piano, voice, guitar"), t("Chuyển lên 9 bán âm cho sax alto, cả hóa biểu và dấu hóa.", "Moved up 9 semitones for alto sax, with key and accidentals.")], ["preserve", t("Giữ nguyên, không coi là sax", "Keep as is, not for sax"), t("Không chuyển giọng khi hiện và khi phát.", "Never transposed, neither shown nor played.")]].map(([v, a, b]) => `<label class="nf-radio"><input type="radio" name="pm" value="${v}" ${v === mode ? "checked" : ""}><span><b>${a}</b><small>${b}</small></span></label>`).join("")}</fieldset>
      <div class="nf-grid2"><label class="nf-f">${t("Hóa biểu trên giấy", "Key on the page")}<select name="key">${unkey ? `<option value="">${t("Chọn…", "Choose…")}</option>` : ""}${KEYS.map(f => `<option value="${f}" ${!unkey && f === k.fifths ? "selected" : ""}>${keyName(f)}</option>`).join("")}</select>${note(unkey || k.status === "uncertain", t("Không đọc được chắc chắn, hãy so với bản nhạc", "Not read with certainty, please check"), seen)}</label>
      <label class="nf-f">${t("Nhịp", "Metre")}<select name="time">${[...new Set([now, ...TIMES])].map(v => `<option ${v === now ? "selected" : ""}>${v}</option>`).join("")}</select>${note(untime || m.status === "uncertain", untime ? t("Không đọc được, đang để mặc định hoặc suy từ các ô nhịp", "Not found: a default, or guessed from the bars") : t("Không chắc chắn, hãy kiểm tra", "Uncertain, please check"), seen)}</label>
      <label class="nf-f">Tempo<input name="bpm" type="number" inputmode="numeric" min="20" max="300" value="${bpm || 80}">${bpm ? note(0, "", seen) : `<small>${t("Chưa đọc số tempo, 80 là mặc định", "Tempo is not read, 80 is a default")}</small>`}</label>
      <label class="nf-f">${t("Âm vực kèn", "Range of the sax")}<select name="range"><option value="standard">Bb3 – F#6</option><option value="no-high-f#">${t("Bb3 – F6 (kèn không có F# cao)", "Bb3 – F6 (no high F# key)")}</option><option value="altissimo">${t("Có altissimo", "With altissimo")}</option></select></label></div>`;
    const r = await UI.dialog(t("Trước khi dùng các nốt này", "Before these notes are used"), box, [[t("Để sau", "Later"), null], [t("Tiếp tục", "Continue"), b => { const q = n => b.querySelector(`[name=${n}]`); if (q("key").value === "") { q("key").focus(); q("key").classList.add("bad"); return undefined; } return { mode: b.querySelector("[name=pm]:checked").value, key: +q("key").value, time: q("time").value, bpm: Math.min(300, Math.max(20, +q("bpm").value || 80)), range: q("range").value }; }, 1]], { wide: true });
    if (!r) return false; const V = window.NoteFlowReview; let x = R.score; const kmode = !unkey && r.key === k.fifths ? k.mode : "major"; x = V.apply(x, "key", 0, r.key, kmode).score; const [a, b, c] = timeOf(r.time); x = V.apply(x, "time", 0, a, b, c).score; if (bpm !== r.bpm) x = V.apply(x, "tempo", r.bpm).score; x.instrument = { id: "alto sax", range: r.range }; x.sourcePitch = null; R.score = x; P.score = x; P.pitch = r.mode; P.stage = "review"; changed(); return true;
  }
  /* The score as the player gets it: moved to written pitch when the page was in concert pitch. The reading itself keeps the notes of the page. */
  function finalScore() { const s = JSON.parse(JSON.stringify(R.score)); s.metadata.title = s.metadata.title || P.name; return Sc().setPitchMode(s, P.pitch || "written"); }

  // ---------- screens ----------
  function goto(area) { window.NFAreas.go(area); }
  function render() { if (!root) return; root.dataset.stage = P ? P.stage === "review" && R.score ? "review" : "pages" : "home"; if (!P) return renderHome(); if (P.stage === "review" && R.score) return renderReview(); renderPages(); }
  const head = (title, ...btns) => `<header class="nf-head"><button class="nf-ib" data-a="home" aria-label="${t("Quay lại", "Back")}">${I.back}</button><b>${esc(title)}</b><span class="nf-sp"></span>${btns.join("")}</header>`;

  async function renderHome() {
    root.innerHTML = `<div class="nf-home"><h2>${t("Scan bản nhạc", "Scan to Score")}</h2><p class="nf-lead">${t("Chụp hoặc chọn bản nhạc in một bè, khóa Sol. Ảnh được xử lý ngay trên máy này và không gửi đi đâu.", "Photograph or choose printed music: one voice, treble clef. Pictures are processed on this device and never sent anywhere.")}</p>
      <div class="nf-inputs">${[["camera", I.camera, t("Chụp ảnh", "Take a photo"), t("Có thể chụp nhiều trang", "One or more pages")], ["image", I.image, t("Chọn ảnh", "Choose pictures"), "JPG, PNG, WEBP"], ["pdf", I.pdf, t("Mở PDF", "Open a PDF"), t("Chọn trang cần dùng", "Choose the pages")], ["xml", I.xml, "MusicXML", ".musicxml, .xml, .mxl"]].map(([k, i, a, b]) => `<button data-in="${k}">${i}<span><b>${a}</b><small>${b}</small></span></button>`).join("")}</div>
      <h3>${t("Bản scan đang làm", "Scans in progress")}</h3><div class="nf-projects"><p class="nf-hint">…</p></div></div>`;
    root.querySelectorAll("[data-in]").forEach(b => b.onclick = () => input(b.dataset.in));
    try { projects = await UI.store.projects(); } catch (e) { projects = []; } const box = root.querySelector(".nf-projects"); if (!box) return; projects.sort((a, b) => b.updated - a.updated);
    box.innerHTML = projects.length ? projects.map(p => `<div class="nf-proj"><button data-open="${p.id}"><b>${esc(p.name)}</b><small>${p.pages.length ? p.pages.length + t(" trang · ", p.pages.length > 1 ? " pages · " : " page · ") : "MusicXML · "}${p.stage === "review" ? t("đang kiểm tra", "in review") : t("chưa nhận dạng", "not read yet")} · ${new Date(p.updated).toLocaleString(UI.lang() === "en" ? "en-GB" : "vi-VN")}</small></button><button class="nf-ib" data-del="${p.id}" aria-label="${t("Xóa", "Delete")}">${I.trash}</button></div>`).join("") : `<p class="nf-hint">${t("Chưa có bản scan nào.", "No scans yet.")}</p>`;
    box.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openProject(b.dataset.open)); box.querySelectorAll("[data-del]").forEach(b => b.onclick = () => deleteProject(b.dataset.del));
  }
  async function input(k) { if (k === "camera") addImages(await pick("image/*", { capture: true })); else if (k === "image") addImages(await pick("image/jpeg,image/png,image/webp", { multiple: true })); else if (k === "pdf") importPdf().catch(e => { console.warn(e); say(/password/i.test(String(e && (e.name + e.message))) ? t("PDF này có mật khẩu nên không mở được", "This PDF has a password and cannot be opened") : t("Không mở được file PDF này, có thể file bị hỏng", "This PDF cannot be opened, it may be damaged")); }); else importXml(); }

  const STATUS = p => ({ new: [t("Chưa đọc", "Not read"), ""], reading: [t("Đang đọc", "Reading"), ""], done: [t("Đã đọc", "Read"), "ok"], error: [p.error === "no-staff" ? t("Không thấy khuông nhạc", "No staff found") : t("Lỗi", "Error"), "err"] })[p.status] || ["", ""];
  let stage = null, viewToken = 0;
  function renderPages() {
    if (!P || P.stage === "review") return; const pg = P.pages[cur = Math.max(0, Math.min(cur, P.pages.length - 1))], todo = P.pages.filter(p => p.status !== "done").length;
    root.innerHTML = head(P.name, R.score ? `<button data-a="review">${t("Về phần kiểm tra", "Back to review")}</button>` : "", `<button class="main" data-a="read" ${P.pages.length ? "" : "disabled"}>${todo ? t("Nhận dạng nốt", "Read the notes") : t("Tiếp tục", "Continue")}</button>`) + `<div class="nf-pages"><div class="nf-thumbs">${P.pages.map((p, i) => `<button class="nf-thumb${i === cur ? " on" : ""}" data-i="${i}"><img alt="" data-p="${i}"><small>${i + 1} <em class="${STATUS(p)[1]}">${STATUS(p)[0]}</em></small></button>`).join("")}<button class="nf-thumb add" data-a="add" aria-label="${t("Thêm trang", "Add pages")}">${I.plus}<small>${t("Thêm trang", "Add pages")}</small></button></div>
      <div class="nf-stagewrap"><div class="nf-stage"></div>${pg ? `<div class="nf-tools">
        <div class="nf-seg">${[["corners", t("4 góc", "Corners")], ["straight", t("Đã nắn", "Straight")], ["clean", t("Đã làm rõ", "Cleaned")]].map(([k, n]) => `<button data-v="${k}" class="${view === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <button class="nf-ib" data-a="turn" title="${t("Xoay 90°", "Turn 90°")}" aria-label="${t("Xoay 90 độ", "Turn 90 degrees")}">${I.turn}</button><button class="nf-ib" data-a="whole" title="${t("Dùng cả ảnh", "Use the whole picture")}" aria-label="${t("Dùng cả ảnh", "Use the whole picture")}">${I.crop}</button>
        <button class="nf-ib" data-a="earlier" ${cur ? "" : "disabled"} title="${t("Đưa lên trước", "Move earlier")}" aria-label="${t("Đưa lên trước", "Move earlier")}">${I.left}</button><button class="nf-ib" data-a="later" ${cur < P.pages.length - 1 ? "" : "disabled"} title="${t("Đưa ra sau", "Move later")}" aria-label="${t("Đưa ra sau", "Move later")}">${I.right}</button>
        <button class="nf-ib" data-a="replace" title="${t("Thay ảnh khác", "Replace")}" aria-label="${t("Thay ảnh khác", "Replace")}">${I.swap}</button><button class="nf-ib" data-a="delete" title="${t("Xóa trang", "Delete page")}" aria-label="${t("Xóa trang", "Delete page")}">${I.trash}</button>
        ${pg.status === "done" || pg.status === "error" ? `<button data-a="again">${t("Đọc lại trang này", "Read this page again")}</button>` : ""}</div>${view === "clean" ? `<div class="nf-sliders">${[["clean", t("Làm trắng giấy", "Whiten paper")], ["boost", t("Đậm nét", "Darken ink")], ["sharpen", t("Độ nét", "Sharpen")]].map(([k, n]) => `<label>${n}<input type="range" min="0" max="1" step=".05" data-k="${k}" value="${pg.job.params[k] != null ? pg.job.params[k] : { clean: .5, boost: .35, sharpen: .35 }[k]}"></label>`).join("")}<small>${t("Chỉ để xem và xuất ảnh. Bộ đọc nốt luôn dùng ảnh đã nắn, tự cân sáng, nên không mất nét mảnh.", "For viewing and export. The reader always works on the straightened picture with its own light correction, so thin lines are never lost.")}</small></div>` : ""}${pg.status === "error" ? `<p class="nf-msg err">${errText(pg)}</p>` : pg.found === "none" && view === "corners" ? `<p class="nf-msg">${t("Chưa thấy rõ mép giấy. Kéo 4 góc về mép bản nhạc nếu ảnh bị nghiêng, hoặc để nguyên nếu ảnh thẳng.", "The edge of the paper is not clear. Drag the 4 corners to it if the photo is tilted, or leave them if it is straight.")}</p>` : ""}` : `<p class="nf-hint">${t("Chưa có trang nào.", "No pages yet.")}</p>`}</div></div>`;
    root.querySelectorAll("[data-a]").forEach(b => b.onclick = () => pageAction(b.dataset.a)); root.querySelectorAll("[data-i]").forEach(b => b.onclick = () => { cur = +b.dataset.i; renderPages(); }); root.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { view = b.dataset.v; renderPages(); });
    root.querySelectorAll("[data-k]").forEach(r => r.onchange = () => { pg.job.params[r.dataset.k] = +r.value; changed(); show(pg); });
    root.querySelectorAll("img[data-p]").forEach(async im => { const u = await urlOf(P.pages[+im.dataset.p], "show"); if (im.isConnected) im.src = u; }); const on = root.querySelector(".nf-thumb.on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    stage = pg ? panZoom(root.querySelector(".nf-stage")) : null; if (pg) show(pg);
  }
  const errText = p => p.error === "no-staff" ? t("Không tìm thấy khuông nhạc 5 dòng trên trang này. Hãy chụp gần hơn, đủ sáng, và đặt 4 góc sát bản nhạc.", "No five-line staff was found on this page. Move closer, use more light, and set the 4 corners around the music.") : p.error === "image" ? t("Không đọc được file ảnh này.", "This picture file cannot be read.") : t("Trang này bị lỗi khi xử lý, có thể do thiếu bộ nhớ. Hãy bật Tiết kiệm bộ nhớ trong Cài đặt rồi đọc lại.", "This page failed, perhaps for lack of memory. Turn on Save memory in Settings and read it again.");
  async function show(pg) {
    const my = ++viewToken, s = stage; if (view === "corners") {
      const u = await urlOf(pg, "show"); if (my !== viewToken || s !== stage) return; const im = new Image(); im.onload = () => { if (my !== viewToken) return; const w = im.naturalWidth, h = im.naturalHeight; s.set(im, w, h); corners(pg, s, w, h); }; im.src = u; return;
    }
    s.box.classList.add("wait");
    try { const v = await UI.job({ op: "view", key: pg.id, job: pg.job, kind: view, limit: UI.lowMemory() ? 1300 : MIDDLE }, { getSource: sourceOf(pg) }); if (my !== viewToken || s !== stage) return; const c = document.createElement("canvas"); c.width = v.width; c.height = v.height; c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(v.buffer), v.width, v.height), 0, 0); s.set(c, v.width, v.height); } catch (e) { console.warn(e); } finally { s.box.classList.remove("wait"); }
  }
  function corners(pg, s, w, h) {
    const q = (pg.job.quad || [[0, 0], [1, 0], [1, 1], [0, 1]]).map(p => p.slice()), NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", `0 0 ${w} ${h}`); svg.setAttribute("class", "nf-over"); const poly = document.createElementNS(NS, "polygon"); poly.setAttribute("class", "nf-quad"); svg.append(poly); s.inner.append(svg);
    const hs = q.map((p, i) => { const d = el(`<button class="nf-corner" aria-label="${t("Góc", "Corner")} ${i + 1}"></button>`); s.inner.append(d); return d; }), draw = () => { poly.setAttribute("points", q.map(p => `${p[0] * w},${p[1] * h}`).join(" ")); hs.forEach((d, i) => { d.style.left = q[i][0] * 100 + "%"; d.style.top = q[i][1] * 100 + "%"; }); }; draw();
    const done = () => { const full = q.every(([x, y], i) => Math.abs(x - [0, 1, 1, 0][i]) < .004 && Math.abs(y - [0, 0, 1, 1][i]) < .004); pg.job.quad = full ? null : q.map(p => p.slice()); pg.found = "hand"; stale(pg); };
    hs.forEach((d, i) => { d.onpointerdown = e => { e.stopPropagation(); e.preventDefault(); d.setPointerCapture(e.pointerId); d.classList.add("drag"); const r = s.inner.getBoundingClientRect(), dx = q[i][0] - (e.clientX - r.left) / r.width, dy = q[i][1] - (e.clientY - r.top) / r.height; d.onpointermove = m => { q[i] = [Math.min(1, Math.max(0, (m.clientX - r.left) / r.width + dx)), Math.min(1, Math.max(0, (m.clientY - r.top) / r.height + dy))]; draw(); }; }; d.onlostpointercapture = () => { d.onpointermove = null; d.classList.remove("drag"); done(); }; d.onkeydown = e => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return; e.preventDefault(); q[i] = [Math.min(1, Math.max(0, q[i][0] + m[0] * .003)), Math.min(1, Math.max(0, q[i][1] + m[1] * .003))]; draw(); done(); }; });
  }
  function stale(pg) { if (pg.result && pg.readJob !== JSON.stringify(pg.job)) pg.status = "new"; changed(); const b = root.querySelector("[data-a=read]"); if (b && P.pages.some(p => p.status !== "done")) b.textContent = t("Nhận dạng nốt", "Read the notes"); }
  async function pageAction(a) {
    const pg = P.pages[cur];
    if (a === "home") return leave(); if (a === "review") { P.stage = "review"; return render(); }
    if (a === "add") { const k = await UI.dialog(t("Thêm trang từ", "Add pages from"), "", [[t("Máy ảnh", "Camera"), "camera"], [t("Ảnh", "Pictures"), "image"], ["PDF", "pdf"]]); if (k) input(k); return; }
    if (a === "read") { if (await readPages()) await afterRead(); return; }
    if (a === "again") { if (await readPages([pg])) await afterRead(); return; }
    if (a === "turn") { pg.job.rotate = ((pg.job.rotate || 0) + 90) % 360; if (view === "corners") view = "straight"; stale(pg); }
    if (a === "whole") { pg.job.quad = null; pg.found = "hand"; stale(pg); }
    if (a === "earlier" || a === "later") { const j = cur + (a === "later" ? 1 : -1);[P.pages[cur], P.pages[j]] = [P.pages[j], P.pages[cur]]; cur = j; reorder(); }
    if (a === "delete") { if (!(await sure(t("Xóa trang này?", "Delete this page?"), t("Ảnh gốc của trang trong bản scan sẽ bị xóa.", "The picture kept in this scan is deleted."), t("Xóa", "Delete")))) return; P.pages.splice(cur, 1); for (const k of ["src", "show", "fix"]) { forget(pg, k); await UI.store.delBlob(srcKey(pg, k)); } reorder(); }
    if (a === "replace") { const f = (await pick("image/jpeg,image/png,image/webp"))[0]; if (!f) return; for (const k of ["src", "show", "fix"]) { forget(pg, k); await UI.store.delBlob(srcKey(pg, k)); } UI.job({ op: "drop" }).catch(() => {}); pg.id = uid("p"); pg.name = f.name; pg.job = { quad: null, rotate: 0, params: {} }; pg.status = "new"; pg.result = null; pg.found = null; await UI.store.putBlob(srcKey(pg, "src"), f); changed(); renderPages(); await findPage(pg); return; }
    renderPages();
  }
  function reorder() { P.reordered = true; changed(); if (R.score) build(); }
  async function afterRead() {
    if (!R.score || !P.pages.some(p => p.status === "done")) { render(); say(t("Chưa đọc được trang nào", "No page could be read")); return; }
    const low = P.pages.some(p => p.result && p.result.warnings.includes("low-resolution")); if (low) await UI.dialog(t("Ảnh hơi nhỏ", "Low resolution"), `<p>${t("Khoảng cách giữa hai dòng kẻ dưới 7 điểm ảnh, nốt dễ bị đọc sai. Nên chụp gần hơn hoặc scan 300 dpi.", "The lines of the staff are less than 7 pixels apart, so notes are easily misread. Move closer or scan at 300 dpi.")}</p>`, [["OK", true, 1]]);
    if (P.pitch && P.score && P.score.carried) { P.stage = "review"; render(); const c = P.score.carried; if (c.kept) say(t(`Đã giữ ${c.kept} chỗ bạn sửa hoặc xác nhận`, `Kept ${c.kept} notes you corrected or confirmed`)); return; }
    await askPitch(); render();
  }
  async function leave() { await flush(); P = null; R.score = null; reset(); UI.freeWorker(); render(); }

  /* Zoom with the wheel or two fingers, move by dragging. */
  function panZoom(box) {
    const inner = el('<div class="nf-inner"></div>'); box.replaceChildren(inner); const o = { box, inner, w: 1, h: 1, z: 1, x: 0, y: 0, fit: 1 }; const put = () => { inner.style.transform = `translate(${o.x}px,${o.y}px) scale(${o.z})`; inner.style.setProperty("--iz", 1 / o.z); };
    const limit = () => { const r = box.getBoundingClientRect(), W = o.w * o.z, H = o.h * o.z; o.x = W < r.width ? (r.width - W) / 2 : Math.min(40, Math.max(r.width - W - 40, o.x)); o.y = H < r.height ? (r.height - H) / 2 : Math.min(40, Math.max(r.height - H - 40, o.y)); };
    o.set = (node, w, h, mode = "page") => { inner.replaceChildren(node); node.classList.add("nf-pic"); inner.style.width = w + "px"; inner.style.height = h + "px"; const same = o.w === w && o.h === h && o.ready; o.w = w; o.h = h; o.ready = true; const r = box.getBoundingClientRect(); o.fit = mode === "width" ? (r.width - 8) / w : Math.min((r.width - 16) / w, (r.height - 16) / h); if (!same) { o.z = o.fit; o.x = 0; o.y = 0; } limit(); put(); };
    o.zoom = (z, cx, cy) => { const r = box.getBoundingClientRect(); cx = cx == null ? r.width / 2 : cx - r.left; cy = cy == null ? r.height / 2 : cy - r.top; z = Math.min(8, Math.max(o.fit * .6, z)); o.x = cx - (cx - o.x) * z / o.z; o.y = cy - (cy - o.y) * z / o.z; o.z = z; limit(); put(); };
    o.reveal = (x, y, w, h) => { const r = box.getBoundingClientRect(), a = o.x + x * o.z, b = o.y + y * o.z, c = a + w * o.z, d = b + h * o.z, m = 40; if (a < m || c > r.width - m) o.x += r.width / 2 - (a + c) / 2; if (b < m || d > r.height - m) o.y += r.height / 2 - (b + d) / 2; limit(); put(); };
    const pts = new Map(); let last = null, moved = false;
    box.addEventListener("wheel", e => { e.preventDefault(); if (e.ctrlKey || !o.scrolls) o.zoom(o.z * Math.exp(-e.deltaY * .0015), e.clientX, e.clientY); else { o.y -= e.deltaY; o.x -= e.deltaX; limit(); put(); } }, { passive: false });
    box.addEventListener("pointerdown", e => { pts.set(e.pointerId, e); moved = false; last = null; });
    box.addEventListener("pointermove", e => { if (!pts.has(e.pointerId)) return; const old = pts.get(e.pointerId), l = [...pts.values()]; if (pts.size === 1) { const dx = e.clientX - old.clientX, dy = e.clientY - old.clientY; if (!moved && Math.hypot(dx, dy) < 6) return; if (!moved) { try { box.setPointerCapture(e.pointerId); } catch (x) {} } moved = true; o.x += dx; o.y += dy; limit(); put(); pts.set(e.pointerId, e); return; }
      pts.set(e.pointerId, e); const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2; if (last) { o.x += cx - last.cx; o.y += cy - last.cy; o.zoom(o.z * d / last.d, cx, cy); } last = { d, cx, cy }; moved = true; });
    const up = e => { pts.delete(e.pointerId); last = null; }; box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up); box.addEventListener("click", e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    return o;
  }

  window.NFScan = { mount(node) { root = node; render(); UI.onLang(() => render()); }, input, importXml, addImages, flush, get project() { return P; }, get R() { return R; }, I, panZoom, finalScore, askPitch, urlOf, render, changed, head, keyName, KEYS, TIMES, timeOf, sure, say, leave, readPages, pick, afterRead, openProject, newProject, async openById(id) { projects = await UI.store.projects(); await openProject(id); },
    adopt(p, score) { P = p; reset(); R.score = score; }, setReview(f) { renderReview = f; },
    back() { if (UI.dialog.open) { UI.dialog.open(null); return true; } if (!P) return false; if (P.stage === "review" && P.pages.length && window.NFReview && window.NFReview.back()) return true; leave(); return true; }, toPages() { P.stage = "pages"; render(); }, get root() { return root; } };
  let renderReview = () => {};
})();
