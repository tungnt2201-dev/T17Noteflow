/* NoteFlow Studio UI: editor, engraving with Verovio, line breaks, playback, export. */
{
  const $ = id => document.getElementById(id);
  const Core = window.NoteFlowCore;
  const APP_VERSION = "1.4.0";
  { // make a mixed-up (cached) install obvious instead of failing in strange ways
    const html = document.querySelector('meta[name="nf-version"]')?.content;
    if (html !== APP_VERSION || Core.version !== APP_VERSION) {
      const v = $("ver"); v.classList.add("stale");
      v.textContent = `v${APP_VERSION} · tệp lẫn phiên bản cũ (trang ${html}, bộ đọc ${Core.version}), nhấn Ctrl+F5`;
    }
  }

  const SAMPLES = {
    "Bài 1 — D major cơ bản": `Title=Bài 1 — D major cơ bản
Composer=T17
Tempo=80
Key=D major
Time=4/4

| 0.5D4 E4 F4 G4 |
| A4 B4 C5 D5 |
| 2Rq 2Rh |
| 0.5E4-0.5F4-0.5G4-0.5A4 B4 C5 D5 |`,
    "Bài 2 — dấu hóa bất thường": `Title=Bài 2 — Dấu hóa bất thường
Composer=T17
Tempo=72
Key=D major
Time=4/4

| D4 E4 F4 G4 |
| Bb4 Bn4 C5 C#5 |
| 1.5R 0.5E4 2Rest |
| F4 Fn4 F#4 G4 | //
| 0.5A4 0.5G#4 0.5A4 0.5B4 C5 Cn5 |
| 3D5~ 0.5D5 0.5Rs |
| 4D5 |`,
    "Bài 3 — Valse 3/4": `Title=Bài 3 — Valse nhỏ
Subtitle=Luyện nhịp 3/4
Composer=T17
Tempo=132
Key=F major
Time=3/4

| A4 Bb4 C5 | D5 C5 Bb4 | 2A4 R | 0.5A4-0.5Bb4-0.5C5 1.5D5 |
| 2E5 F5 | 0.5G5 0.5F5 0.5E5 0.5D5 C5 | 2Bb4 A4 | 3G4 |
| C5 0.5D5 0.5E5 F5 | 2G5 F5 | 0.25E5 0.25F5 0.5E5 D5 C5 | 3F5 |`,
    "Bài 4 — Gam D major 6/8": `Title=Bài 4 — Gam Rê trưởng
Subtitle=Nhịp 6/8, nối đuôi tự động theo phách
Tempo=96
Key=D major
Time=6/8

| 0.5D4 0.5E4 0.5F4 0.5G4 0.5A4 0.5B4 | 0.5C5 0.5D5 0.5E5 0.5F5 0.5E5 0.5D5 |
| 0.5C5 0.5B4 0.5A4 0.5G4 0.5F4 0.5E4 | 1.5D4 1.5R |
| 0.75F4 0.25G4 0.5A4 1.5D5 | 1A5 0.5F5 1.5D5 | 1E5 0.5C5 1A4 0.5G4 | 3D4 |`
  };

  const PAPER = { a4: [2100, 2970], a4l: [2970, 2100], letter: [2159, 2794] };
  const UNIT = { 35: 7.5, 42: 9, 50: 10.5, 60: 12 };

  // ---------- state ----------
  const S = {
    name: Object.keys(SAMPLES)[0], text: SAMPLES[Object.keys(SAMPLES)[0]],
    mode: "bars", n: 4, paper: "a4", staff: "42", font: "Leipzig", autoBeam: true, bpm: 80, zoom: 0, labels: []
  };
  try { Object.assign(S, JSON.parse(localStorage.getItem("nf-studio") || "{}")); } catch (e) {}
  S.zoom = 0; // always fit the page to the window on open
  // desktop (.exe) build: Neutralino injects NL_* globals
  const NL = !!(window.NL_OS && window.Neutralino);
  if (NL) { try { Neutralino.init(); Neutralino.events.on("windowClose", () => Neutralino.app.exit()); } catch (e) {} }
  let persistT;
  const persist = () => {
    try { localStorage.setItem("nf-studio", JSON.stringify(S)); } catch (e) {}
    if (NL) { clearTimeout(persistT); persistT = setTimeout(() => Neutralino.storage.setData("state", JSON.stringify(S)).catch(() => {}), 600); }
  };

  let tk = null, score = null, xml = "", svgs = [], measureEls = [], breaks = [];

  // ---------- small UI helpers ----------
  const toastEl = $("toast"); let toastT;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2600); }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- controls ----------
  const src = $("src");
  const sample = $("sample");
  sample.innerHTML = Object.keys(SAMPLES).map(k => `<option>${esc(k)}</option>`).join("") + `<option value="">— Bài của tôi —</option>`;
  function applyState() {
    sample.value = SAMPLES[S.name] && SAMPLES[S.name] === S.text ? S.name : "";
    src.value = S.text;
    setDocName(S.name);
    $("nPer").value = S.n; $("paper").value = S.paper; $("staff").value = S.staff; $("font").value = S.font;
    $("autoBeam").checked = S.autoBeam; $("bpm").value = S.bpm;
  }
  function setDocName(n) {
    $("docName").textContent = n || "Bài chưa đặt tên";
    if (NL) Neutralino.window.setTitle(`${n || "Bài chưa đặt tên"} — T17 NoteFlow Studio`).catch(() => {});
  }
  applyState();

  const LABEL_ORDER = ["raw", "name", "solf", "solf8"];
  function syncLabels() {
    if (!Array.isArray(S.labels)) S.labels = [];
    document.querySelectorAll("#labelSeg button").forEach(b => { const on = S.labels.includes(b.dataset.l); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  }
  document.querySelectorAll("#labelSeg button").forEach(b => b.onclick = () => {
    const k = b.dataset.l;
    S.labels = S.labels.includes(k) ? S.labels.filter(x => x !== k) : LABEL_ORDER.filter(x => x === k || S.labels.includes(x));
    syncLabels(); schedule(0);
  });
  syncLabels();

  function syncMode() {
    document.querySelectorAll("#modeSeg button").forEach(b => b.classList.toggle("on", b.dataset.m === S.mode));
    $("nWrap").style.display = S.mode === "bars" || S.mode === "notes" ? "" : "none";
    $("fTip").textContent = S.mode === "auto"
      ? "Tự động: Verovio tự chia dòng vừa khổ giấy"
      : "Bấm vào một ô nhịp để xuống dòng (hoặc bỏ xuống dòng) sau ô đó";
  }
  syncMode();

  document.querySelectorAll("#modeSeg button").forEach(b => b.onclick = () => { S.mode = b.dataset.m; syncMode(); schedule(0); });
  $("nPer").oninput = e => { S.n = Math.max(1, +e.target.value || 1); schedule(); };
  $("paper").onchange = e => { S.paper = e.target.value; schedule(0); };
  $("staff").onchange = e => { S.staff = e.target.value; schedule(0); };
  $("font").onchange = e => { S.font = e.target.value; schedule(0); };
  $("autoBeam").onchange = e => { S.autoBeam = e.target.checked; schedule(0); };
  $("bpm").oninput = e => { S.bpm = Math.min(300, Math.max(20, +e.target.value || 80)); schedule(); };
  src.oninput = () => { S.text = src.value; if (sample.value && SAMPLES[sample.value] !== src.value) { sample.value = ""; S.name = titleOf(src.value); setDocName(S.name); } schedule(); };
  sample.onchange = () => { if (!sample.value) return; S.name = sample.value; src.value = S.text = SAMPLES[sample.value]; setDocName(S.name); schedule(0); };

  function insertAtCursor(str) {
    const a = src.selectionStart, b = src.selectionEnd;
    src.setRangeText(str, a, b, "end"); src.focus(); src.dispatchEvent(new Event("input"));
  }
  $("btnBreakHelp").onclick = () => insertAtCursor(" // ");
  $("btnBar").onclick = () => insertAtCursor(" | ");

  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
    document.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("on", x === b));
    document.querySelectorAll(".pane").forEach(p => p.classList.toggle("on", p.id === "tab-" + b.dataset.tab));
  });

  const titleOf = t => (t.match(/^\s*title\s*=\s*(.+)$/im) || [, "Bài chưa đặt tên"])[1].trim();

  // ---------- engrave ----------
  let timer;
  function schedule(ms = 250) { clearTimeout(timer); timer = setTimeout(render, ms); persist(); }

  function setStatus(kind, html) { const st = $("status"); st.className = "msg" + (kind ? " " + kind : ""); st.innerHTML = html; }

  function render() {
    if (!tk) return;
    stop();
    try {
      score = Core.parse(src.value, { autoBeam: S.autoBeam });
    } catch (e) { setStatus("err", "<b>Lỗi cú pháp:</b> " + esc(e.message)); return; }
    if (!score.tempo) score.tempo = S.bpm;
    if (!score.measures.length) { $("pages").innerHTML = '<div class="loading">Chưa có nốt nào. Gõ thử: <code>| C4 D4 E4 F4 |</code></div>'; setStatus("", "Trống"); return; }
    breaks = Core.computeBreaks(score, S.mode, S.n);
    xml = Core.toMusicXML(score, { breaks, labels: S.labels || [] });
    const [pw, ph] = PAPER[S.paper];
    tk.setOptions({
      pageWidth: pw, pageHeight: ph, scale: 100, unit: UNIT[S.staff] || 9,
      pageMarginTop: 120, pageMarginBottom: 120, pageMarginLeft: 140, pageMarginRight: 140,
      breaks: S.mode === "auto" ? "auto" : "smart", breaksSmartSb: 0, adjustPageHeight: false, svgViewBox: true,
      footer: "none", header: "auto", font: S.font, fontTextLiberation: true,
      spacingSystem: 14, spacingLinear: 0.25, spacingNonLinear: 0.6, minLastJustification: 0.6,
      justifyVertically: false, mnumInterval: 0, svgHtml5: true, lyricSize: 3.4, lyricTopMinMargin: 3
    });
    const ok = tk.loadData(xml);
    if (!ok) { setStatus("err", "Bộ khắc nhạc không đọc được dữ liệu. " + esc(tk.getLog())); return; }
    const n = tk.getPageCount();
    svgs = [];
    for (let p = 1; p <= n; p++) svgs.push(tk.renderToSVG(p));
    const box = $("pages");
    box.innerHTML = svgs.map((s, i) => `<div class="page" style="--pw:${Math.round(pw / 2100 * 820 * S.zoom)}px">${s}<div class="pno">${n > 1 ? i + 1 : ""}</div></div>`).join("");
    measureEls = [...box.querySelectorAll("g.measure")];
    measureEls.forEach((g, i) => { g.dataset.i = i; g.classList.toggle("brk", !!breaks[i]); });

    $("fKey").textContent = score.key.label; $("fTime").textContent = `${score.time.beats}/${score.time.unit}`;
    $("fBars").textContent = score.measures.length; $("fPages").textContent = n;
    const notes = [];
    if (score.measures[0].pickup) notes.push("Ô đầu thiếu phách nên được khắc là nhịp lấy đà.");
    if (score.warnings.length) setStatus("warn", `<b>Đã khắc, có ${score.warnings.length} lưu ý nhạc lý:</b><ul>${score.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>${notes.map(esc).join(" ")}`);
    else setStatus("", `Hợp lệ · ${score.measures.length} ô nhịp · ${n} trang. ${notes.map(esc).join(" ")}`);
  }

  // click a measure to toggle a line break after it
  function measureAt(x, y) {
    for (const g of measureEls) {
      const r = g.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top - 12 && y <= r.bottom + 12) return g;
    }
    return null;
  }
  let hov = null;
  $("pages").addEventListener("mousemove", e => {
    const g = measureAt(e.clientX, e.clientY);
    if (g !== hov) { hov?.classList.remove("hov"); g?.classList.add("hov"); hov = g; }
  });
  $("pages").addEventListener("mouseleave", () => { hov?.classList.remove("hov"); hov = null; });
  $("pages").addEventListener("click", e => {
    const g = e.target.closest("g.measure") || measureAt(e.clientX, e.clientY); if (!g || !score) return;
    const i = +g.dataset.i, m = score.measures[i];
    if (S.mode === "auto") { S.mode = "manual"; syncMode(); toast("Đã chuyển sang chế độ xuống dòng theo //"); }
    if (i === score.measures.length - 1) { toast("Đây là ô nhịp cuối bài"); return; }
    if (m.srcEnd == null) { toast("Ô này do app tự chia từ một ô thừa phách. Thêm | vào nguồn để đặt điểm xuống dòng."); return; }
    const t = src.value, after = t.slice(m.srcEnd), mm = after.match(/^[ \t]*\/\/[ \t]?/);
    if (mm) { src.value = t.slice(0, m.srcEnd) + after.slice(mm[0].length); toast(`Bỏ xuống dòng sau ô nhịp ${i + 1}`); }
    else if (breaks[i] && !m.breakAfter) { toast(`Ô ${i + 1} đang xuống dòng do chế độ "${S.mode === "bars" ? "số ô nhịp" : "số nốt"}". Chọn "Theo //" để tự đặt từng chỗ.`); return; }
    else { src.value = t.slice(0, m.srcEnd) + " //" + after; toast(`Xuống dòng sau ô nhịp ${i + 1}`); }
    S.text = src.value; schedule(0);
  });

  // ---------- zoom ----------
  function applyZoom() {
    $("zVal").textContent = Math.round(S.zoom * 100) + "%";
    const pw = PAPER[S.paper][0];
    document.querySelectorAll(".page").forEach(p => p.style.setProperty("--pw", Math.round(pw / 2100 * 820 * S.zoom) + "px"));
    persist();
  }
  $("zIn").onclick = () => { S.zoom = Math.min(2.5, +(S.zoom + 0.1).toFixed(2)); applyZoom(); };
  $("zOut").onclick = () => { S.zoom = Math.max(0.4, +(S.zoom - 0.1).toFixed(2)); applyZoom(); };
  $("zFit").onclick = () => { const w = $("desk").clientWidth - 40, pw = PAPER[S.paper][0]; S.zoom = +(w / (pw / 2100 * 820)).toFixed(2); applyZoom(); };
  if (!S.zoom) { S.zoom = 1; requestAnimationFrame(() => $("zFit").onclick()); }
  applyZoom();

  // ---------- playback ----------
  let ac = null, playing = false, raf = 0, events = [], startAt = 0, lit = new Set();
  const byId = id => document.querySelector(`#pages [data-id="${id}"]`) || document.getElementById(id);
  function midiFreq(m) { return 440 * 2 ** ((m - 69) / 12); }
  function voice(t, f, dur) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o1.type = "triangle"; o2.type = "sine"; o1.frequency.value = f; o2.frequency.value = f * 2;
    lp.type = "lowpass"; lp.frequency.value = 2400;
    const g2 = ac.createGain(); g2.gain.value = 0.25;
    o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(ac.destination);
    const end = t + Math.max(0.08, dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.25); g.gain.setValueAtTime(0.12, end - 0.03);
    g.gain.linearRampToValueAtTime(0, end + 0.05);
    o1.start(t); o2.start(t); o1.stop(end + 0.1); o2.stop(end + 0.1);
  }
  function play() {
    if (!tk || !score) return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { toast("Trình duyệt không cho phát âm thanh"); return; }
    const tm = tk.renderToTimemap({ includeMeasures: false });
    events = [];
    const t0 = ac.currentTime + 0.15;
    for (const ev of tm) {
      for (const id of ev.on || []) {
        const v = tk.getMIDIValuesForElement(id);
        if (v && v.pitch > 0 && v.duration > 0) voice(t0 + ev.tstamp / 1000, midiFreq(v.pitch), v.duration / 1000);
      }
      events.push({ t: ev.tstamp / 1000, on: ev.on || [], off: ev.off || [] });
    }
    startAt = t0; playing = true; $("btnPlay").textContent = "■ Dừng";
    let idx = 0;
    const tick = () => {
      if (!playing) return;
      const now = ac.currentTime - startAt;
      while (idx < events.length && events[idx].t <= now) {
        const ev = events[idx++];
        ev.off.forEach(id => { byId(id)?.classList.remove("playing"); lit.delete(id); });
        ev.on.forEach(id => { const el = byId(id); if (el) { el.classList.add("playing"); lit.add(id); if (el.closest("g.note")) scrollIntoViewIfNeeded(el); } });
      }
      if (idx >= events.length) { stop(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function scrollIntoViewIfNeeded(el) {
    const r = el.getBoundingClientRect(), d = $("desk").getBoundingClientRect();
    if (r.top < d.top + 40 || r.bottom > d.bottom - 40) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function stop() {
    playing = false; cancelAnimationFrame(raf); $("btnPlay").textContent = "▶ Phát";
    lit.forEach(id => byId(id)?.classList.remove("playing")); lit.clear();
    if (ac) { ac.close(); ac = null; }
  }
  $("btnPlay").onclick = () => playing ? stop() : play();
  document.addEventListener("keydown", e => {
    if (e.code === "Space" && document.activeElement !== src && !/INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); playing ? stop() : play(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); saveSource(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "o") { e.preventDefault(); $("btnOpen").click(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "p" && !$("btnPrint").hidden) { e.preventDefault(); window.print(); }
  });

  // ---------- files ----------
  let downloads = null, lastDir = "";
  (async () => { try { downloads = await window.claude?.use?.("downloads"); } catch (e) {} })();
  const inClaude = !!window.claude;

  const FILTERS = { pdf: "PDF", svg: "SVG", png: "Ảnh PNG", musicxml: "MusicXML", mid: "MIDI", zip: "ZIP", txt: "Văn bản NoteFlow" };
  async function saveFile(name, data) {
    if (NL) {
      const ext = name.split(".").pop().toLowerCase();
      try {
        let path = await Neutralino.os.showSaveDialog("Lưu file", { defaultPath: (lastDir ? lastDir + "/" : "") + name, filters: [{ name: FILTERS[ext] || ext.toUpperCase(), extensions: [ext] }] });
        if (!path) return false;
        if (!path.toLowerCase().endsWith("." + ext)) path += "." + ext;
        lastDir = path.replace(/[\\/][^\\/]*$/, "");
        if (typeof data === "string") await Neutralino.filesystem.writeFile(path, data);
        else {
          const buf = data instanceof Blob ? await data.arrayBuffer() : data instanceof Uint8Array ? data.slice().buffer : data;
          await Neutralino.filesystem.writeBinaryFile(path, buf);
        }
        toast("Đã lưu " + path);
        return true;
      } catch (e) { toast("Không lưu được: " + (e && (e.message || e.code) || e)); return false; }
    }
    if (downloads) {
      try { await downloads.save({ filename: name, data }); toast("Đã lưu " + name); return true; }
      catch (e) {
        if (e && e.code === "declined") return false;
        if (e && e.code === "rejected_extension") return "ext";
        toast("Không lưu được: " + (e && e.message || e)); return false;
      }
    }
    if (inClaude) { toast("Trang xem trước này không cho tải file. Bản .exe lưu trực tiếp được."); return false; }
    const blob = data instanceof Blob ? data : new Blob([data]);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }
  const baseName = () => (titleOf(src.value) || "ban-nhac").replace(/[\\/:*?"<>|]+/g, "").trim() || "ban-nhac";

  function saveSource() { saveFile(baseName() + ".txt", src.value); }
  $("btnSave").onclick = saveSource;
  $("btnNew").onclick = () => { sample.value = ""; S.name = "Bài mới"; src.value = S.text = "Title=Bài mới\nKey=C major\nTime=4/4\nTempo=90\n\n| C4 D4 E4 F4 | G4 A4 B4 C5 |\n"; setDocName(S.name); src.focus(); schedule(0); };
  function openText(t) {
    if (/<score-partwise|<score-timewise/.test(t)) { toast("Chưa hỗ trợ mở MusicXML: hãy mở file .txt nguồn NoteFlow"); return; }
    sample.value = ""; src.value = S.text = t; S.name = titleOf(t); setDocName(S.name); schedule(0);
  }
  $("btnOpen").onclick = async () => {
    if (!NL) return $("fileIn").click();
    try {
      const r = await Neutralino.os.showOpenDialog("Mở bài", { filters: [{ name: "NoteFlow", extensions: ["txt", "nfl"] }, { name: "Tất cả", extensions: ["*"] }] });
      if (r && r[0]) { lastDir = r[0].replace(/[\\/][^\\/]*$/, ""); openText(await Neutralino.filesystem.readFile(r[0])); }
    } catch (e) { toast("Không mở được: " + (e && (e.message || e.code) || e)); }
  };
  if (NL || !inClaude) { $("btnPrint").hidden = false; $("btnPrint").onclick = () => window.print(); }
  $("fileIn").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    openText(await f.text());
    e.target.value = "";
  };

  // ---------- export ----------
  const menu = $("exportMenu");
  $("btnExport").onclick = e => { e.stopPropagation(); const o = !menu.classList.contains("open"); menu.classList.toggle("open", o); $("btnExport").setAttribute("aria-expanded", o); };
  document.addEventListener("click", () => { menu.classList.remove("open"); $("btnExport").setAttribute("aria-expanded", false); });
  menu.querySelectorAll("button").forEach(b => b.onclick = () => doExport(b.dataset.x));

  const loaded = {};
  function loadScript(url) {
    return loaded[url] ||= new Promise((res, rej) => { const s = document.createElement("script"); s.src = url; s.onload = res; s.onerror = () => rej(new Error("Không tải được " + url)); document.head.appendChild(s); });
  }
  const b64ToBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const midiBytes = () => b64ToBytes(tk.renderToMIDI());

  async function doExport(kind) {
    if (!tk || !svgs.length) return;
    const name = baseName();
    try {
      if (kind === "svg") {
        if (svgs.length === 1) await saveFile(name + ".svg", svgs[0]);
        else await zipAndSave(name + "-svg.zip", Object.fromEntries(svgs.map((s, i) => [`${name}-trang-${i + 1}.svg`, s])));
      } else if (kind === "png") {
        toast("Đang dựng PNG 300 dpi…");
        const files = {};
        for (let i = 0; i < svgs.length; i++) files[`${name}-trang-${i + 1}.png`] = await svgToPng(svgs[i]);
        const keys = Object.keys(files);
        if (keys.length === 1) await saveFile(keys[0], new Blob([files[keys[0]]], { type: "image/png" }));
        else await zipAndSave(name + "-png.zip", files);
      } else if (kind === "pdf") {
        toast("Đang dựng PDF vector…");
        const bytes = await buildPdf();
        await saveFile(name + ".pdf", new Blob([bytes], { type: "application/pdf" }));
      } else if (kind === "musicxml") {
        const r = await saveFile(name + ".musicxml", xml);
        if (r === "ext") await zipAndSave(name + "-musicxml.zip", { [name + ".musicxml"]: xml });
      } else if (kind === "midi") {
        const r = await saveFile(name + ".mid", new Blob([midiBytes()]));
        if (r === "ext") await zipAndSave(name + "-midi.zip", { [name + ".mid"]: midiBytes() });
      } else if (kind === "zip") {
        toast("Đang đóng gói…");
        const files = { [name + ".pdf"]: await buildPdf(), [name + ".musicxml"]: xml, [name + ".mid"]: midiBytes(), [name + ".txt"]: src.value };
        svgs.forEach((s, i) => files[`svg/${name}-trang-${i + 1}.svg`] = s);
        await zipAndSave(name + ".zip", files);
      }
    } catch (e) { console.error(e); toast("Xuất bị lỗi: " + e.message); }
  }

  async function zipAndSave(zipName, files) {
    await loadScript("vendor/fflate.min.js");
    const enc = new TextEncoder(), input = {};
    for (const [k, v] of Object.entries(files)) input[k] = typeof v === "string" ? enc.encode(v) : v instanceof Uint8Array ? v : new Uint8Array(v);
    const out = window.fflate.zipSync(input, { level: 6 });
    return saveFile(zipName, new Blob([out], { type: "application/zip" }));
  }

  function svgToPng(svg) {
    return new Promise((res, rej) => {
      const [pw, ph] = PAPER[S.paper];
      const mm = pw / 10, px = Math.round(mm / 25.4 * 300), py = Math.round(ph / 10 / 25.4 * 300);
      const doc = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
      doc.setAttribute("width", px); doc.setAttribute("height", py);
      const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: "image/svg+xml" }));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = px; c.height = py;
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, px, py); g.drawImage(img, 0, 0, px, py);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? b.arrayBuffer().then(a => res(new Uint8Array(a))) : rej(new Error("PNG lỗi")), "image/png");
      };
      img.onerror = () => rej(new Error("Không dựng được ảnh"));
      img.src = url;
    });
  }

  let fontsB64 = null;
  async function loadFonts() {
    if (fontsB64) return fontsB64;
    const files = { normal: "LiberationSerif-Regular.ttf", bold: "LiberationSerif-Bold.ttf", italic: "LiberationSerif-Italic.ttf", bolditalic: "LiberationSerif-BoldItalic.ttf" };
    fontsB64 = {};
    for (const [st, f] of Object.entries(files)) {
      const buf = new Uint8Array(await (await fetch("fonts/" + f)).arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      fontsB64[st] = btoa(s);
    }
    return fontsB64;
  }

  async function buildPdf() {
    await loadScript("vendor/jspdf.umd.min.js");
    await loadScript("vendor/svg2pdf.umd.min.js");
    const fonts = await loadFonts();
    const { jsPDF } = window.jspdf;
    const [pw, ph] = PAPER[S.paper];
    const W = pw / 10, H = ph / 10; // mm
    const pdf = new jsPDF({ unit: "mm", format: [W, H], orientation: W > H ? "landscape" : "portrait", compress: true });
    for (const [st, b64] of Object.entries(fonts)) { pdf.addFileToVFS(`LS-${st}.ttf`, b64); pdf.addFont(`LS-${st}.ttf`, "Liberation Serif", st); }
    pdf.setProperties({ title: titleOf(src.value), creator: "T17 NoteFlow Studio" });
    const host = document.createElement("div"); host.style.cssText = "position:fixed;left:-99999px;top:0;width:1000px"; document.body.appendChild(host);
    try {
      for (let i = 0; i < svgs.length; i++) {
        if (i) pdf.addPage([W, H], W > H ? "landscape" : "portrait");
        host.innerHTML = svgs[i];
        const el = host.querySelector("svg");
        // svg2pdf does not scale nested <svg viewBox>: flatten into a scaled <g>
        const ow = el.viewBox.baseVal.width;
        el.querySelectorAll("svg").forEach(inner => {
          const r = ow / (inner.viewBox.baseVal.width || ow), g = document.createElementNS("http://www.w3.org/2000/svg", "g");
          for (const a of inner.attributes) if (!/^(viewBox|x|y|width|height)$/.test(a.name)) g.setAttribute(a.name, a.value);
          g.setAttribute("transform", `translate(${inner.x.baseVal.value || 0},${inner.y.baseVal.value || 0}) scale(${r})`);
          while (inner.firstChild) g.appendChild(inner.firstChild);
          inner.replaceWith(g);
        });
        // music-font text (metronome mark) cannot be embedded by svg2pdf: draw the note as paths
        el.querySelectorAll("tspan[font-family]").forEach(t => {
          if (!/leipzig|bravura|leland|petaluma|gootville/i.test(t.getAttribute("font-family"))) return;
          const txt = t.closest("text"), fs = parseFloat(t.getAttribute("font-size")) || 720, sp = fs / 4;
          const x = parseFloat(txt.getAttribute("x")), y = parseFloat(txt.getAttribute("y"));
          if (t.textContent.includes("\uECA5")) {
            const NS = "http://www.w3.org/2000/svg", g = document.createElementNS(NS, "g");
            g.innerHTML = `<ellipse cx="${x + 0.59 * sp}" cy="${y - 0.05 * sp}" rx="${0.6 * sp}" ry="${0.4 * sp}" transform="rotate(-20 ${x + 0.59 * sp} ${y - 0.05 * sp})" fill="#000"/><rect x="${x + 1.07 * sp}" y="${y - 3.5 * sp}" width="${0.13 * sp}" height="${3.4 * sp}" fill="#000"/>`;
            txt.parentNode.insertBefore(g, txt);
          }
          t.setAttribute("font-family", "Liberation Serif"); t.setAttribute("font-size", (1.5 * sp * 2) + "px"); t.textContent = "\u2002";
        });
        el.querySelectorAll("[font-family]").forEach(n => n.setAttribute("font-family", "Liberation Serif"));
        el.querySelectorAll("[style*='font-family']").forEach(n => n.style.fontFamily = "Liberation Serif");
        await pdf.svg(el, { x: 0, y: 0, width: W, height: H });
        if (svgs.length > 1) { pdf.setFont("Liberation Serif", "normal"); pdf.setFontSize(9); pdf.text(String(i + 1), W / 2, H - 7, { align: "center" }); }
      }
    } finally { host.remove(); }
    return new Uint8Array(pdf.output("arraybuffer"));
  }

  // ---------- boot: load Verovio with real progress ----------
  async function boot() {
    const url = "vendor/verovio-toolkit-wasm.js";
    try {
      const r = await fetch(url);
      const total = +r.headers.get("Content-Length") || 7426207;
      const reader = r.body.getReader(); let got = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        got += value.length;
        $("loadBar").style.width = Math.min(100, got / total * 100) + "%";
        $("loadTxt").textContent = `${(got / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`;
      }
    } catch (e) { /* fall through to script tag */ }
    $("loadTxt").textContent = "Đang khởi động…";
    await loadScript(url);
    await new Promise(res => {
      const m = window.verovio.module;
      if (m.calledRun) res(); else m.onRuntimeInitialized = res;
    });
    tk = new window.verovio.toolkit();
    if (NL) {
      try { const d = JSON.parse(await Neutralino.storage.getData("state")); Object.assign(S, d, { zoom: S.zoom }); applyState(); syncMode(); syncLabels(); } catch (e) {}
    }
    render();
  }
  boot().catch(e => { $("pages").innerHTML = `<div class="loading">Không khởi động được bộ khắc nhạc: ${esc(e.message)}</div>`; });

  window.claude?.hot?.snapshot?.(() => ({ text: src.value }));
  window.claude?.hot?.ready?.(d => { if (d && typeof d.text === "string" && d.text !== src.value) { src.value = S.text = d.text; schedule(0); } });
}
