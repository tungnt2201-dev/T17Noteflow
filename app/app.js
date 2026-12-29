/* NoteFlow Studio UI: editor, engraving with Verovio, line breaks, playback, export. */
{
  const $ = id => document.getElementById(id);
  const Core = window.NoteFlowCore;
  // touch build (Android, or ?mobile in a browser): mobile.js lays the same controls out for a small screen
  // and sets window.NFMobile, whose hooks are called from here
  const MOBILE = document.documentElement.classList.contains("mobile");
  const M = () => window.NFMobile || {};
  const APP_VERSION = "2.2.0";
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
    mode: "bars", n: 4, paper: "a4", staff: "42", font: "Leipzig", autoBeam: true, bpm: 80, zoom: 0, labels: [],
    labelPct: 100, titlePt: 9, // text sizes: labels under notes (% of default, follows the staff size) and song title (pt on paper)
    gap: "7", fit: "fixed", fitMin: 60, fitMax: 120, sound: "saxC", prog: "off", speed: 1, loop: 0, loopN: 2, range: null, libId: null,
    view: "screen", noteScale: 1, // touch build only: reflow to the screen or show paper pages, and size of the reflowed notes
    loopGap: 0, sideW: 400, srcFont: "", srcSize: 14 // rest before each repeat (seconds), left panel width (px), editor font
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

  let tk = null, score = null, xml = "", mei = "", svgs = [], measureEls = [], breaks = [], scoreInstr = null;

  // ---------- small UI helpers ----------
  const toastEl = $("toast"); let toastT;
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2600); }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- controls ----------
  const src = $("src");
  // editor fonts: all ship with Windows, with fallbacks for other systems
  const SRC_FONTS = {
    "": ["Cascadia Code", '"Cascadia Code",Consolas,"SFMono-Regular",monospace'], consolas: ["Consolas", "Consolas,monospace"],
    courier: ["Courier New", '"Courier New",Courier,monospace'], lucida: ["Lucida Console", '"Lucida Console",Monaco,monospace'],
    segoe: ["Segoe UI", '"Segoe UI",system-ui,sans-serif'], arial: ["Arial", "Arial,Helvetica,sans-serif"],
    verdana: ["Verdana", "Verdana,Geneva,sans-serif"], tahoma: ["Tahoma", "Tahoma,Geneva,sans-serif"], times: ["Times New Roman", '"Times New Roman",Times,serif']
  };
  $("srcFont").innerHTML = Object.entries(SRC_FONTS).map(([k, [name]]) => `<option value="${k}">${name}</option>`).join("");
  function syncEditorFont() {
    if (!SRC_FONTS[S.srcFont]) S.srcFont = "";
    $("srcFont").value = S.srcFont; $("srcSize").value = S.srcSize;
    src.style.setProperty("--src-font", SRC_FONTS[S.srcFont][1]); src.style.setProperty("--src-size", S.srcSize + "px");
  }
  const sample = $("sample");
  sample.innerHTML = Object.keys(SAMPLES).map(k => `<option>${esc(k)}</option>`).join("") + `<option value="">— Đang soạn —</option>`;
  function applyState() {
    sample.value = SAMPLES[S.name] && SAMPLES[S.name] === S.text ? S.name : "";
    src.value = S.text;
    setDocName(S.name);
    $("nPer").value = S.n; $("paper").value = S.paper; $("staff").value = S.staff; $("font").value = S.font;
    $("autoBeam").checked = S.autoBeam; $("bpm").value = S.bpm;
    $("gap").value = S.gap; $("fitMin").value = S.fitMin; $("fitMax").value = S.fitMax; $("sound").value = S.sound; $("loopN").value = S.loopN;
    $("labelPct").value = S.labelPct; $("titlePt").value = S.titlePt;
    $("loopGap").value = S.loopGap;
    syncFit(); syncTransport(); syncEditorFont(); syncSide();
  }
  function setDocName(n) {
    $("docName").textContent = n || "Bài chưa đặt tên";
    if (NL) Neutralino.window.setTitle(`${n || "Bài chưa đặt tên"} — T17 NoteFlow Studio`).catch(() => {});
  }

  // ---------- left panel width ----------
  const SIDE_MIN = 240, DESK_MIN = 320, SIDE_DEFAULT = 400; // same limits as the grid in index.html
  const split = $("split");
  function syncSide() {
    split.parentElement.style.setProperty("--side", S.sideW + "px");
    split.setAttribute("aria-valuemin", SIDE_MIN); split.setAttribute("aria-valuenow", S.sideW);
  }
  function setSide(w) {
    S.sideW = Math.round(Math.max(SIDE_MIN, Math.min(split.parentElement.clientWidth - DESK_MIN, w)));
    syncSide(); persist();
  }
  split.onpointerdown = e => {
    if (e.button) return;
    const dx = e.clientX - split.getBoundingClientRect().left;
    split.setPointerCapture(e.pointerId); split.classList.add("drag");
    split.onpointermove = ev => setSide(ev.clientX - dx - split.parentElement.getBoundingClientRect().left);
  };
  split.onlostpointercapture = () => { split.onpointermove = null; split.classList.remove("drag"); };
  split.ondblclick = () => setSide(SIDE_DEFAULT);
  split.onkeydown = e => {
    const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (!d) return;
    e.preventDefault(); setSide(split.getBoundingClientRect().left - split.parentElement.getBoundingClientRect().left + d);
  };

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
  $("gap").onchange = e => { S.gap = e.target.value; schedule(0); };
  function syncFit() {
    document.querySelectorAll("#fitSeg button").forEach(b => b.classList.toggle("on", b.dataset.f === S.fit));
    $("fixedWrap").style.display = S.fit === "fixed" ? "" : "none";
    $("fitWrap").style.display = S.fit === "fixed" ? "none" : "";
  }
  document.querySelectorAll("#fitSeg button").forEach(b => b.onclick = () => { S.fit = b.dataset.f; syncFit(); schedule(0); });
  $("fitMin").onchange = e => { S.fitMin = Math.min(200, Math.max(30, +e.target.value || 60)); if (S.fitMin > S.fitMax) S.fitMax = S.fitMin; $("fitMin").value = S.fitMin; $("fitMax").value = S.fitMax; schedule(0); };
  $("fitMax").onchange = e => { S.fitMax = Math.min(250, Math.max(30, +e.target.value || 120)); if (S.fitMax < S.fitMin) S.fitMin = S.fitMax; $("fitMin").value = S.fitMin; $("fitMax").value = S.fitMax; schedule(0); };
  $("font").onchange = e => { S.font = e.target.value; schedule(0); };
  const sizeInput = (id, lo, hi, def) => {
    const el = $(id), clamp = v => Math.min(hi, Math.max(lo, +v || def));
    el.oninput = () => { if (+el.value >= lo && +el.value <= hi) { S[id] = +el.value; schedule(); } };
    el.onchange = () => { S[id] = clamp(el.value); el.value = S[id]; schedule(0); };
  };
  sizeInput("labelPct", 60, 230, 100);
  sizeInput("titlePt", 6, 60, 9);
  $("autoBeam").onchange = e => { S.autoBeam = e.target.checked; schedule(0); };
  $("bpm").oninput = e => { S.bpm = Math.min(300, Math.max(20, +e.target.value || 80)); schedule(); };
  $("srcFont").onchange = e => { S.srcFont = e.target.value; syncEditorFont(); persist(); };
  $("srcSize").oninput = e => { const v = +e.target.value; if (v >= 10 && v <= 40) { S.srcSize = v; src.style.setProperty("--src-size", v + "px"); persist(); } };
  $("srcSize").onchange = e => { S.srcSize = Math.min(40, Math.max(10, +e.target.value || 14)); syncEditorFont(); persist(); };

  // ---------- editing history ----------
  // The browser's own undo is lost whenever the app writes to the text box (line break clicks, opening a song),
  // so every change goes through here. A snapshot also knows which song it belongs to: undoing past
  // "open another song" brings back that song, and Ctrl+S then still saves to the right library entry.
  const UNDO_MAX = 100, TYPING_PAUSE = 700;
  let doc = {}, past = [], future = [], cur, lastType = 0;
  const snap = () => ({ text: src.value, a: src.selectionStart, b: src.selectionEnd, doc });
  function syncHistory() {
    for (const [id, n] of [["btnUndo", past.length], ["btnRedo", future.length]]) {
      const b = $(id), name = id === "btnUndo" ? "↶ Undo" : "↷ Redo"; b.disabled = !n; b.textContent = n ? `${name} (${n})` : name;
    }
  }
  function resetHistory() { past = []; future = []; cur = snap(); lastType = 0; syncHistory(); }
  function record(merge) {
    if (src.value === cur.text && doc === cur.doc) return;
    if (!merge) { past.push(cur); if (past.length > UNDO_MAX) past.shift(); }
    future = []; cur = snap(); syncHistory();
  }
  const markCaret = () => { if (src.value === cur.text) { cur.a = src.selectionStart; cur.b = src.selectionEnd; } };
  function syncSample() { sample.value = !S.libId && SAMPLES[S.name] === src.value ? S.name : ""; }
  // the app edits the current song
  function editText(text) {
    markCaret(); const top = src.scrollTop, { a, b } = cur;
    src.value = text; src.setSelectionRange(a, b); src.scrollTop = top;
    lastType = 0; record(false); textChanged(0);
  }
  // another song replaces the current one
  function openSong(text, name, libId = null) {
    markCaret(); doc.name = S.name; doc.libId = S.libId; doc = {};
    S.libId = libId; S.name = name; src.value = S.text = text; src.setSelectionRange(0, 0); src.scrollTop = 0;
    lastType = 0; record(false);
    $("lib").value = libId || ""; syncSample(); setDocName(name); schedule(0);
  }
  function textChanged(ms) {
    S.text = src.value;
    if (sample.value && SAMPLES[sample.value] !== src.value) { S.name = titleOf(src.value); setDocName(S.name); }
    syncSample(); schedule(ms);
  }
  function travel(from, to) {
    if (!from.length) return;
    markCaret(); to.push(cur); cur = from.pop(); lastType = 0;
    src.value = S.text = cur.text; src.setSelectionRange(cur.a, cur.b);
    if (document.activeElement === src) { src.blur(); src.focus(); } // scrolls to the caret
    if (cur.doc !== doc) {
      doc.name = S.name; doc.libId = S.libId; doc = cur.doc;
      const it = lib.find(x => x.id === doc.libId);
      S.libId = it ? it.id : null; S.name = it ? it.name : doc.name;
      $("lib").value = S.libId || ""; setDocName(S.name); setRange(null);
    }
    syncSample(); syncHistory(); schedule(80);
  }
  const undo = () => travel(past, future), redo = () => travel(future, past);
  for (const [id, fn] of [["btnUndo", undo], ["btnRedo", redo]]) { $(id).onmousedown = e => e.preventDefault(); $(id).onclick = fn; } // keep the caret in the text box
  src.addEventListener("beforeinput", e => {
    if (e.inputType === "historyUndo" || e.inputType === "historyRedo") { e.preventDefault(); e.inputType === "historyUndo" ? undo() : redo(); } // from the right-click menu
    else markCaret();
  });
  // typing without a pause is one step, up to the end of each word
  src.oninput = e => {
    const typing = /^(insertText|insertCompositionText|deleteContent(Back|For)ward)$/.test(e.inputType || ""), now = Date.now();
    record(typing && now - lastType < TYPING_PAUSE);
    lastType = typing && !/\s$/.test(e.data || "") ? now : 0;
    textChanged();
  };
  resetHistory();
  sample.onchange = () => { if (sample.value) openSong(SAMPLES[sample.value], sample.value); };

  function insertAtCursor(str) {
    markCaret(); src.setRangeText(str, src.selectionStart, src.selectionEnd, "end"); src.focus();
    lastType = 0; record(false); textChanged();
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

  // Verovio drops the font sizes of MusicXML credits and prints the whole header at the lyric size,
  // so sizes are written into the MEI page header instead (first <rend> is the title when there is one).
  const PT = 25.4 / 72 * 10; // 1 pt in Verovio page units (0.1 mm)
  const TEXT_SIZE = 3.4;     // default text size in staff units
  function setHeaderSizes(mei, titlePt, otherPt) {
    let first = !!score.meta.title;
    return mei.replace(/<pgHead[\s\S]*?<\/pgHead>/, h => h.replace(/<rend /g, () => {
      const pt = first ? titlePt : otherPt; first = false;
      return `<rend fontsize="${pt.toFixed(2)}pt" `;
    }));
  }
  // lyricSize also drives tempo, directions, endings and bar numbers. Keep those at their own size
  // so that only the labels under the notes change.
  const keepTextSize = (mei, pt) => {
    const wrap = t => t.trim() ? `<rend fontsize="${pt.toFixed(2)}pt">${t.trim()}</rend>` : t;
    return mei
      .replace(/(<dir\b[^>]*[^\/]>)([\s\S]*?)(<\/dir>)/g, (m, a, t, c) => a + wrap(t) + c)
      .replace(/(<tempo\b[^>]*[^\/]>\s*(?:<rend\b[^>]*glyph\.auth[^>]*>[^<]*<\/rend>)?)([^<]*)(<\/tempo>)/g, (m, a, t, c) => a + wrap(t).replace(">= ", ">\u00a0= ") + c);
  };
  // endings and bar numbers have no text element in MEI: set their size in the engraved SVG
  const keepNumberSize = (svg, k) => svg.replace(/(class="(?:voltaBracket|mNum)\b[^"]*"(?:(?!<\/g>)[\s\S])*?font-size=")(?!0px)([\d.]+)px/g, (m, a, v) => `${a}${Math.round(v / k)}px`);
  // largest title size, up to the chosen one, that still fits on one line between the margins
  function fitTitle(title, pt, width) {
    const c = document.createElement("canvas").getContext("2d");
    c.font = '100px Liberation, "Liberation Serif", "Times New Roman", Times, serif';
    return Math.min(pt, width / (c.measureText(title).width / 100 * PT));
  }

  function render() {
    if (!tk) return;
    stop();
    try {
      score = Core.parse(src.value, { autoBeam: S.autoBeam });
    } catch (e) { setStatus("err", "<b>Lỗi cú pháp:</b> " + esc(e.message)); return; }
    if (!score.tempo) score.tempo = S.bpm;
    if (!score.measures.length) { $("pages").innerHTML = '<div class="loading">Chưa có nốt nào. Gõ thử: <code>| C4 D4 E4 F4 |</code></div>'; setStatus("", "Trống"); measureEls = []; if (MOBILE) $("pages").innerHTML = '<div class="loading">Chưa có nốt nào. Bấm Soạn rồi chạm các phím nốt nhạc.</div>'; M().rendered?.(); return; }
    breaks = Core.computeBreaks(score, S.mode, S.n);
    xml = Core.toMusicXML(score, { breaks, labels: S.labels || [], titleSize: S.titlePt });
    scoreInstr = score.instr || null; mei = "";
    if (!layout()) return;

    const n = tk.getPageCount();
    $("fKey").textContent = score.key.label; $("fTime").textContent = `${score.time.beats}/${score.time.unit}`;
    $("fBars").textContent = score.measures.length; $("fPages").textContent = n;
    const notes = [];
    if (score.measures[0].pickup) notes.push("Ô đầu thiếu phách nên được khắc là nhịp lấy đà.");
    if (score.warnings.length) setStatus("warn", `<b>Đã khắc, có ${score.warnings.length} lưu ý nhạc lý:</b><ul>${score.warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>${notes.map(esc).join(" ")}`);
    else setStatus("", `Hợp lệ · ${score.measures.length} ô nhịp${screenView() ? "" : ` · ${n} trang`}. ${notes.map(esc).join(" ")}`);
    M().rendered?.(); hooks.rendered?.();
  }

  // Touch build: the score is reflowed to the width of the screen instead of shrinking an A4 page.
  // Paper pages stay available as a view, and are always what gets exported and printed.
  let practice = false;
  const screenView = () => practice || (MOBILE && S.view !== "page");
  const noteScale = () => practice ? S.practiceSize || 1.15 : S.noteScale;
  const PX = 820 / 2100; // screen px per page unit at zoom 1
  const deskPad = () => MOBILE ? 12 : 40;
  const SCREEN_MAX_H = 60000;
  const screenSize = () => [Math.round(Math.max(200, $("desk").clientWidth - deskPad()) / PX / noteScale()), SCREEN_MAX_H];

  // engrave the current score for paper or for the screen and return one SVG per page
  function engraveScore(screen) {
    const paper = PAPER[S.paper], [pw, ph] = screen ? screenSize() : paper;
    const optsFor = (pct, screen) => ({
      pageWidth: screen ? pw : paper[0], pageHeight: screen ? ph : paper[1], scale: 100, unit: 9 * pct / 100,
      pageMarginTop: screen ? 50 : 120, pageMarginBottom: screen ? 50 : 120, pageMarginLeft: screen ? 30 : 140, pageMarginRight: screen ? 30 : 140,
      // the line breaks chosen for paper only make sense on a screen about as wide as the paper
      breaks: S.mode === "auto" || (screen && pw < 1600) ? "auto" : "smart", breaksSmartSb: 0, adjustPageHeight: !!screen, svgViewBox: true,
      footer: "none", header: "auto", font: S.font, fontTextLiberation: true,
      spacingSystem: +S.gap || 7, spacingLinear: 0.25, spacingNonLinear: 0.6, minLastJustification: 0.6,
      justifyVertically: false, mnumInterval: 0, svgHtml5: true, lyricSize: TEXT_SIZE * S.labelPct / 100, lyricTopMinMargin: Math.min(8, 3 * Math.max(1, S.labelPct / 100))
    });
    const countSys = () => { let c = 0; for (let p = 1; p <= tk.getPageCount(); p++) c += new DOMParser().parseFromString(tk.renderToSVG(p), "image/svg+xml").querySelectorAll("g.system").length; return c; };
    let lastPct = null;
    const titlePt = score.meta.title ? fitTitle(score.meta.title, S.titlePt, pw - (screen ? 60 : 280)) : S.titlePt;
    $("titleUsed").textContent = titlePt < S.titlePt ? `→ tên dài, đang dùng ${Math.floor(titlePt)}` : "";
    // the MEI is kept until the text changes, so note ids survive a change of layout (rotating the device while playing)
    if (!mei) { tk.setOptions(optsFor(100)); mei = tk.loadData(xml) ? tk.getMEI() : ""; }
    const engrave = pct => {
      lastPct = pct; tk.setOptions(optsFor(pct, screen));
      if (!mei) return tk.loadData(xml);
      const pt = TEXT_SIZE * 9 * pct / 100 / PT, sized = setHeaderSizes(mei, titlePt, pt);
      return tk.loadData(S.labelPct === 100 ? sized : keepTextSize(sized, pt));
    };
    // largest whole-percent size in [lo, hi] for which ok() holds (ok is monotone: smaller size always fits better)
    const largest = (lo, hi, ok) => {
      engrave(hi); if (ok()) return { pct: hi, fits: true };
      engrave(lo); if (!ok()) return { pct: lo, fits: false };
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; engrave(mid); if (ok()) lo = mid; else hi = mid; }
      return { pct: lo, fits: true };
    };
    let pct = { 35: 100 * 7.5 / 9, 42: 100, 50: 100 * 10.5 / 9, 60: 100 * 12 / 9 }[S.staff] || 100, fitNote = "";
    if (screen) pct = 100;
    else if (S.fit === "page" || (S.fit === "width" && S.mode !== "auto")) {
      const lo = Math.min(S.fitMin, S.fitMax), hi = Math.max(S.fitMin, S.fitMax);
      let r;
      if (S.fit === "page") {
        r = largest(lo, hi, () => tk.getPageCount() <= 1);
        fitNote = r.fits ? `đang dùng ${r.pct}%` : `đã co tối thiểu ${r.pct}% mà vẫn cần ${(engrave(r.pct), tk.getPageCount())} trang`;
      } else {
        const want = breaks.slice(0, -1).filter(Boolean).length + 1;
        r = largest(lo, hi, () => countSys() <= want);
        fitNote = r.fits ? `đang dùng ${r.pct}%` : `dòng còn quá dài ở mức ${r.pct}%, nên giảm số ô nhịp mỗi dòng`;
      }
      pct = r.pct;
    } else if (S.fit === "width") fitNote = "chế độ Tự động đã tự vừa chiều rộng";
    $("fitUsed").textContent = fitNote ? "→ " + fitNote : "";
    if (lastPct !== pct || true) engrave(pct);
    let list = [];
    for (let p = 1; p <= tk.getPageCount(); p++) list.push(tk.renderToSVG(p));
    if (S.labelPct !== 100) list = list.map(s => keepNumberSize(s, S.labelPct / 100));
    try { list = decorateJazz(list); } catch (e) { console.warn("jazz marks", e); }
    return list;
  }
  // pages on paper, whatever is on screen
  const paperSvgs = () => screenView() ? engraveScore(false) : svgs;

  // put the engraved score on the desk; playback, if any, carries on
  function layout() {
    try { svgs = engraveScore(screenView()); }
    catch (e) {
      if (!compat || !(e instanceof WebAssembly.RuntimeError)) throw e;
      setStatus("err", "Bộ khắc nhạc không vẽ được bài này, đang khởi động lại."); mei = ""; newEngine().catch(() => {}); return false;
    }
    const n = svgs.length;
    if (!n) { setStatus("err", "Bộ khắc nhạc không đọc được dữ liệu. " + esc(tk.getLog())); return false; }
    const box = $("pages");
    if (fitWidth) zoomToFit(); // the paper size may have changed
    els = null; box.innerHTML = svgs.map((s, i) => `<div class="page" style="--pw:${pageWidth()}">${s}<div class="pno">${n > 1 ? i + 1 : ""}</div></div>`).join("");
    measureEls = [...box.querySelectorAll("g.measure")]; if (!playing) { timeline = null; prepare(); }
    measureEls.forEach((g, i) => { g.dataset.i = i; g.classList.toggle("brk", !!breaks[i]); });
    clampRange(); drawRange();
    if (playing) { buildProg(); lit.forEach(id => byId(id)?.classList.add("playing")); }
    M().laidOut?.();
    return true;
  }

  // scoop / fall / doit: the engraver reads them but draws nothing, so draw the small curves ourselves (also in exports)
  function decorateJazz(list) {
    const mei = new DOMParser().parseFromString(tk.getMEI(), "application/xml"), marks = new Map();
    mei.querySelectorAll("artic").forEach(a => {
      const k = a.getAttribute("artic"), n = a.parentElement;
      if (/^(scoop|fall|doit)$/.test(k) && n && n.localName === "note") marks.set(n.getAttribute("xml:id"), k);
    });
    if (!marks.size) return list;
    const host = document.createElement("div"); host.style.cssText = "position:fixed;left:-99999px;top:0;width:1000px"; document.body.appendChild(host);
    try {
      return list.map(svg => {
        host.innerHTML = svg; const root = host.querySelector("svg"); let touched = false;
        marks.forEach((kind, id) => {
          const g = [...root.querySelectorAll("g.note")].find(x => x.getAttribute("data-id") === id || x.id === id); if (!g) return;
          const nh = g.querySelector(".notehead use") || g.querySelector(".notehead"); if (!nh) return;
          const r0 = nh.getBBox(), tl = nh.transform && nh.transform.baseVal && nh.transform.baseVal.numberOfItems ? nh.transform.baseVal.consolidate().matrix : null;
          const T = (x, y) => tl ? { x: tl.a * x + tl.c * y + tl.e, y: tl.b * x + tl.d * y + tl.f } : { x, y };
          const p1 = T(r0.x, r0.y), p2 = T(r0.x + r0.width, r0.y + r0.height);
          const b = { x: Math.min(p1.x, p2.x), y: Math.min(p1.y, p2.y), width: Math.abs(p2.x - p1.x), height: Math.abs(p2.y - p1.y) };
          const u = b.height || 180, yc = b.y + b.height / 2, xl = b.x, xr = b.x + b.width, f = v => v.toFixed(1);
          const d = kind === "scoop" ? `M${f(xl - 1.8 * u)} ${f(yc + 1.1 * u)} Q${f(xl - .8 * u)} ${f(yc + .95 * u)} ${f(xl - .15 * u)} ${f(yc + .05 * u)}`
            : kind === "fall" ? `M${f(xr + .25 * u)} ${f(yc + .1 * u)} Q${f(xr + 1.0 * u)} ${f(yc + .15 * u)} ${f(xr + 1.9 * u)} ${f(yc + 1.25 * u)}`
            : `M${f(xr + .25 * u)} ${f(yc - .1 * u)} Q${f(xr + 1.0 * u)} ${f(yc - .15 * u)} ${f(xr + 1.9 * u)} ${f(yc - 1.25 * u)}`;
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", d); path.setAttribute("fill", "none"); path.setAttribute("stroke", "#000"); path.setAttribute("stroke-width", f(.17 * u)); path.setAttribute("stroke-linecap", "round");
          g.appendChild(path); touched = true;
        });
        return touched ? new XMLSerializer().serializeToString(root) : svg;
      });
    } finally { host.remove(); }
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
    if (hooks.tap && practice) return hooks.tap(+g.dataset.i, e);
    if (MOBILE) M().tapBar?.(+g.dataset.i); else toggleBreak(+g.dataset.i);
  });
  function toggleBreak(i) {
    const m = score.measures[i];
    if (S.mode === "auto") { S.mode = "manual"; syncMode(); toast("Đã chuyển sang chế độ xuống dòng theo //"); }
    if (i === score.measures.length - 1) { toast("Đây là ô nhịp cuối bài"); return; }
    if (m.srcEnd == null) { toast("Ô này do app tự chia từ một ô thừa phách. Thêm | vào nguồn để đặt điểm xuống dòng."); return; }
    const t = src.value, after = t.slice(m.srcEnd), mm = after.match(/^[ \t]*\/\/[ \t]?/);
    if (mm) { editText(t.slice(0, m.srcEnd) + after.slice(mm[0].length)); toast(`Bỏ xuống dòng sau ô nhịp ${i + 1}`); }
    else if (breaks[i] && !m.breakAfter) { toast(`Ô ${i + 1} đang xuống dòng do chế độ "${S.mode === "bars" ? "số ô nhịp" : "số nốt"}". Chọn "Theo //" để tự đặt từng chỗ.`); return; }
    else { editText(t.slice(0, m.srcEnd) + " //" + after); toast(`Xuống dòng sau ô nhịp ${i + 1}`); }
  }

  // ---------- zoom ----------
  const ZOOM_MIN = 0.25, ZOOM_MAX = 4;
  const pageWidth = () => screenView() ? Math.max(200, $("desk").clientWidth - deskPad()) + "px" : Math.round(PAPER[S.paper][0] * PX * S.zoom) + "px";
  let fitWidth = true; // keep the page as wide as the desk until a zoom is chosen
  function applyZoom() {
    $("zVal").textContent = Math.round(S.zoom * 100) + "%";
    document.querySelectorAll(".page").forEach(p => p.style.setProperty("--pw", pageWidth()));
  }
  // zoom to z, keeping the point of the score at (x, y) in place (default: middle of the desk)
  function zoomTo(z, x, y) {
    const desk = $("desk"), d = desk.getBoundingClientRect();
    if (x == null) { x = d.left + desk.clientWidth / 2; y = d.top + desk.clientHeight / 2; }
    const gap = p => { const r = p.getBoundingClientRect(); return Math.max(r.top - y, y - r.bottom, 0); };
    const page = [...document.querySelectorAll(".page")].reduce((m, p) => !m || gap(p) < gap(m) ? p : m, null);
    const r0 = page && page.getBoundingClientRect();
    S.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)); fitWidth = false; applyZoom();
    if (!page) return;
    const r = page.getBoundingClientRect(), k = r.width / r0.width;
    desk.scrollBy({ left: r.left + (x - r0.left) * k - x, top: r.top + (y - r0.top) * k - y, behavior: "instant" });
  }
  function zoomToFit() { fitWidth = true; S.zoom = Math.max(ZOOM_MIN, ($("desk").clientWidth - deskPad()) / (PAPER[S.paper][0] * PX)); applyZoom(); }
  $("zIn").onclick = () => zoomTo(Math.round(S.zoom * 10 + 1) / 10);
  $("zOut").onclick = () => zoomTo(Math.round(S.zoom * 10 - 1) / 10);
  $("zFit").onclick = zoomToFit;
  let deskW = 0, reflowT;
  new ResizeObserver(() => {
    if (fitWidth) zoomToFit();
    const w = $("desk").clientWidth;
    if (screenView() && w !== deskW) { deskW = w; clearTimeout(reflowT); reflowT = setTimeout(() => { if (tk && score && score.measures.length) layout(); }, 120); }
  }).observe($("desk"));
  // Ctrl + wheel (or a trackpad pinch) anywhere zooms the score only, never the whole window
  let wheel = null;
  document.addEventListener("wheel", e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode ? 33 : 1), over = $("desk").contains(e.target);
    if (!wheel) requestAnimationFrame(() => { const w = wheel; wheel = null; zoomTo(S.zoom * Math.exp(w.step), w.x, w.y); });
    wheel = { step: (wheel ? wheel.step : 0) + Math.max(-.1, Math.min(.1, -dy * .01)), x: over ? e.clientX : null, y: over ? e.clientY : null };
  }, { passive: false, capture: true });
  zoomToFit();

  // ---------- sound ----------
  const SAX = {
    saxC: { lvl: .27, att: .06, h: [.7, 1, .75, .35, .3, .2, .12, .08, .05, .03], det: [[0, .8], [4, .3]], scoop: .985, vr: 5.6, vd: .25, vd2: .016, lp0: 1100, lp1: 2000, lp2: 1700, f1: 650, g1: 9, f2: 1300, g2: 5, nf: 2000, nb: .05, ns: .008 },
    saxB: { lvl: .30, att: .05, h: [1, .8, .9, .5, .45, .3, .22, .15, .1, .07, .05, .03], det: [[0, .8], [5, .35]], scoop: .97, vr: 5.2, vd: .4, vd2: .012, lp0: 1500, lp1: 2800, lp2: 2300, f1: 800, g1: 7, f2: 1700, g2: 4, nf: 2500, nb: .07, ns: .01 }
  };
  let ac = null, master = null, playing = false, raf = 0, queue = [], lit = new Set(), prog = null, runId = 0;
  // looked up once per engraving: searching the whole page for every note is slow on a phone
  let els = null;
  const byId = id => {
    if (!els) { els = new Map(); document.querySelectorAll("#pages g[id], #pages g[data-id]").forEach(g => { const k = g.dataset.id || g.id; if (!els.has(k)) els.set(k, g); }); }
    const g = els.get(id); return g && g.isConnected ? g : null;
  };
  const midiFreq = m => 440 * 2 ** ((m - 69) / 12);
  function ensureAC() {
    clearTimeout(idleT); if (ac && ac.state !== "closed") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ac = new AC({ latencyHint: MOBILE ? "playback" : "interactive" }); } catch (e) { ac = new AC(); } // a phone gets the larger buffer: no gaps when it is busy
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
    out = comp; newBus();
  }
  // everything of one playback goes through its own bus, so stopping is one cut and the audio device can stay open
  let out = null, idleT = 0;
  function newBus() { if (master) { try { master.disconnect(); } catch (e) {} } master = ac.createGain(); master.gain.value = .9; master.connect(out); }
  function hush() { if (!ac) return; newBus(); clearTimeout(idleT); idleT = setTimeout(() => { if (!playing && ac) ac.suspend(); }, 8000); }
  // what the voices need once per audio context: a second of noise and the wave of the sound
  const kits = new WeakMap();
  function kitOf(ac) {
    let k = kits.get(ac); if (k) return k;
    const noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = noise.getChannelData(0); let r = 1;
    for (let i = 0; i < d.length; i++) { r = r * 16807 % 2147483647; d[i] = r / 1073741824 - 1; }
    kits.set(ac, k = { noise, waves: new Map() }); return k;
  }
  function waveOf(ac, P) { const w = kitOf(ac).waves; if (!w.has(P)) w.set(P, ac.createPeriodicWave(new Float32Array(P.h.length + 1), new Float32Array([0, ...P.h]))); return w.get(P); }
  function voiceSax(ac, master, P, t, fr, dur) {
    const end = t + Math.max(.1, dur * 0.97);
    const amp = ac.createGain(); amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(P.lvl, t + P.att); amp.gain.linearRampToValueAtTime(P.lvl * .8, t + .25);
    amp.gain.setValueAtTime(P.lvl * .8, Math.max(t + .26, end - .05)); amp.gain.linearRampToValueAtTime(0, end + .06);
    const mix = ac.createGain();
    const wave = waveOf(ac, P);
    for (const [det, gn] of P.det) {
      const o = ac.createOscillator(); o.setPeriodicWave(wave); o.detune.value = det;
      o.frequency.setValueAtTime(fr * P.scoop, t); o.frequency.exponentialRampToValueAtTime(fr, t + .07);
      const og = ac.createGain(); og.gain.value = gn; o.connect(og); og.connect(mix); o.start(t); o.stop(end + .12);
      const lfo = ac.createOscillator(); lfo.frequency.value = P.vr; const lg = ac.createGain();
      lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + P.vd); lg.gain.linearRampToValueAtTime(fr * P.vd2, t + P.vd + .5);
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end + .12);
    }
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(P.lp0, t); lp.frequency.linearRampToValueAtTime(P.lp1, t + .08); lp.frequency.linearRampToValueAtTime(P.lp2, t + .4); lp.Q.value = .7;
    const f1 = ac.createBiquadFilter(); f1.type = "peaking"; f1.frequency.value = P.f1; f1.Q.value = 2; f1.gain.value = P.g1;
    const f2 = ac.createBiquadFilter(); f2.type = "peaking"; f2.frequency.value = P.f2; f2.Q.value = 1.8; f2.gain.value = P.g2;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 140;
    mix.connect(lp); lp.connect(f1); f1.connect(f2); f2.connect(hp); hp.connect(amp); amp.connect(master);
    const ns = ac.createBufferSource(); ns.buffer = kitOf(ac).noise; ns.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = P.nf; bp.Q.value = .8;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(P.nb, t + .02); ng.gain.exponentialRampToValueAtTime(P.ns, t + .18);
    ng.gain.setValueAtTime(P.ns, Math.max(t + .19, end - .04)); ng.gain.linearRampToValueAtTime(0, end + .05);
    ns.connect(bp); bp.connect(ng); ng.connect(master); ns.start(t); ns.stop(end + .1);
  }
  function voicePiano(ac, master, t, f, dur) {
    const amps = [1, .55, .38, .24, .15, .1, .07, .045], base = Math.min(3, Math.max(.7, 2.6 * (261 / f) ** .6));
    const end = t + Math.max(.12, dur), rel = .22;
    const out = ac.createGain(); out.gain.setValueAtTime(.2, t); out.gain.setValueAtTime(.2, end); out.gain.linearRampToValueAtTime(0, end + rel);
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = Math.min(9000, f * 9); out.connect(lp); lp.connect(master);
    amps.forEach((a, i) => {
      const k = i + 1, o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = f * k * (1 + 0.0003 * k * k);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .004); g.gain.exponentialRampToValueAtTime(a * .0008, t + base / (k ** .6) + .05);
      o.connect(g); g.connect(out); o.start(t); o.stop(end + rel + .05);
    });
    const ns = ac.createBufferSource(); ns.buffer = kitOf(ac).noise; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = Math.min(6000, f * 4);
    const ng = ac.createGain(); ng.gain.setValueAtTime(.12, t); ng.gain.exponentialRampToValueAtTime(.001, t + .03);
    ns.connect(bp); bp.connect(ng); ng.connect(out); ns.start(t); ns.stop(t + .05);
  }
  // Metronome: struck wood or sticks as a few quickly fading tones with a touch of noise, or a soft beep. [frequency, level, fade in seconds], first beat of the bar and the others.
  const CLICKS = {
    wood: { hit: .25, on: [[1080, 1, .034], [2760, .42, .013], [4650, .2, .006]], off: [[810, 1, .03], [2070, .38, .012], [3490, .18, .006]] },
    stick: { hit: .55, on: [[2250, 1, .013], [3420, .7, .009], [5300, .45, .006]], off: [[1700, 1, .012], [2580, .65, .008], [4000, .4, .005]] },
    beep: { hit: 0, soft: 1, on: [[1319, 1, .045]], off: [[880, 1, .045]] }
  };
  function clickBuf(ac, strong) {
    const kind = CLICKS[S.clickSound] ? S.clickSound : "wood", kit = kitOf(ac), all = kit.clicks = kit.clicks || {}, key = kind + strong; if (all[key]) return all[key];
    const C = CLICKS[kind], rate = ac.sampleRate, b = ac.createBuffer(1, Math.ceil(rate * .25), rate), d = b.getChannelData(0), noise = kit.noise.getChannelData(0), up = C.soft ? .006 : .0007; let top = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate; let v = C.hit * noise[i] * Math.exp(-t / .0022);
      for (const [f, a, fade] of strong ? C.on : C.off) if (f < rate / 2) v += a * Math.exp(-t / fade) * Math.sin(2 * Math.PI * f * t);
      d[i] = v * Math.min(1, t / up); top = Math.max(top, Math.abs(d[i]));
    }
    const lvl = (strong ? .8 : .58) * (C.soft ? .6 : 1) / top; for (let i = 0; i < d.length; i++) d[i] *= lvl; return all[key] = b;
  }
  function click(t, strong) { const s = ac.createBufferSource(); s.buffer = clickBuf(ac, strong); s.connect(master); s.start(t); }
  // one bar of the chosen click, to hear it
  function clickSample() {
    if (playing) return; try { ensureAC(); ac.resume(); } catch (e) { return; }
    newBus(); for (let i = 0; i < 4; i++) click(ac.currentTime + .08 + i * .5, !i); idleT = setTimeout(() => { if (!playing && ac) ac.suspend(); }, 4000);
  }
  const voice = (ac, master, t, f, dur) => S.sound === "piano" ? voicePiano(ac, master, t, f, dur) : voiceSax(ac, master, SAX[S.sound] || SAX.saxC, t, f, dur);

  // ---------- ready-made notes ----------
  // One note takes some twenty audio nodes. Made live, a slow phone (or one saving power) cannot keep up and the sound stalls.
  // So every different note of a song is worked out once, in the background, and then played like a small recording.
  const TAIL = .35, NOTE_MB = 48, made = new Map(); let madeBytes = 0, making = null; const wanted = new Map();
  const noteKey = (f, dur) => `${S.sound} ${f.toFixed(2)} ${dur.toFixed(3)} ${ac.sampleRate}`;
  function noteBuf(f, dur) {
    const k = noteKey(f, dur), b = made.get(k); if (b) { made.delete(k); made.set(k, b); return b; }
    if (!wanted.has(k)) wanted.set(k, { sound: S.sound, f, dur }); return null;
  }
  function makeNotes() { return making = making || makeSome().catch(e => { console.warn("notes", e); wanted.clear(); }).then(() => { making = null; }); }
  async function makeSome() {
    while (wanted.size && ac) {
      const rate = ac.sampleRate, job = []; let n = 0;
      for (const [k, w] of wanted) { if (job.length && (job.length >= 6 || n > rate * 6)) break; wanted.delete(k); if (w.sound !== S.sound) continue; const len = Math.ceil((w.dur + TAIL) * rate); job.push({ k, w, at: n, len }); n += len; }
      if (!job.length) continue;
      const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, n, rate);
      for (const j of job) voice(off, off.destination, j.at / rate, j.w.f, j.w.dur);
      const all = (await off.startRendering()).getChannelData(0);
      for (const j of job) { const b = off.createBuffer(1, j.len, rate); b.getChannelData(0).set(all.subarray(j.at, j.at + j.len)); made.set(j.k, b); madeBytes += j.len * 4; }
      for (const [k, b] of made) { if (madeBytes < NOTE_MB * 1e6) break; made.delete(k); madeBytes -= b.length * 4; }
      if (playing) feedVoices();
    }
  }

  // ---------- playback range ----------
  const hasPickup = () => !!(score && score.measures[0] && score.measures[0].pickup);
  const barNo = i => i + (hasPickup() ? 0 : 1);
  const barIdx = no => no - (hasPickup() ? 0 : 1);
  function clampRange() {
    const n = score ? score.measures.length : 0;
    if (S.range && n) {
      let { from, to } = S.range;
      from = Math.min(Math.max(0, from), n - 1); to = Math.min(Math.max(from, to), n - 1);
      S.range = from === 0 && to === n - 1 ? null : { from, to };
    }
    $("rFrom").min = $("rTo").min = barNo(0); $("rFrom").max = $("rTo").max = n ? barNo(n - 1) : 1;
    $("rFrom").value = S.range ? barNo(S.range.from) : ""; $("rTo").value = S.range ? barNo(S.range.to) : "";
  }
  function layerOf(page) { let l = page.querySelector(":scope > .pf-layer.r"); if (!l) { l = document.createElement("div"); l.className = "pf-layer r"; page.appendChild(l); } return l; }
  function staffBox(m) {
    const ls = [...m.querySelectorAll("g.staff > path")]; const f = ls[0].getBoundingClientRect(), l = ls[ls.length - 1].getBoundingClientRect();
    return { l: f.left, r: f.right, t: f.top, b: l.bottom };
  }
  function drawRange() {
    document.querySelectorAll("#pages .pf-layer.r").forEach(x => x.remove());
    measureEls.forEach(g => g.classList.remove("out"));
    if (!S.range || !measureEls.length) return;
    measureEls.forEach((g, i) => g.classList.toggle("out", i < S.range.from || i > S.range.to));
    const mk = (idx, kind) => {
      const g = measureEls[idx]; if (!g) return; const page = g.closest(".page"), pr = page.getBoundingClientRect(), b = staffBox(g), lay = layerOf(page);
      const pct = (v, tot) => (v / tot * 100) + "%";
      const x = (kind === "s" ? b.l : b.r) - pr.left;
      const line = document.createElement("div"); line.className = "rline";
      line.style.cssText = `left:calc(${pct(x, pr.width)} - 1.5px);top:${pct(b.t - pr.top - 22, pr.height)};height:${pct(b.b - b.t + 44, pr.height)}`;
      const fl = document.createElement("div"); fl.className = "rflag" + (kind === "e" ? " e" : ""); fl.textContent = kind === "s" ? "▶ Bắt đầu" : "Kết thúc ■";
      fl.style.cssText = `left:${pct(x, pr.width)};top:${pct(b.t - pr.top - 22, pr.height)}`;
      lay.append(line, fl);
    };
    mk(S.range.from, "s"); mk(S.range.to, "e");
  }
  function setRange(from, to) { S.range = from == null ? null : { from, to }; clampRange(); drawRange(); persist(); M().rangeChanged?.(); }
  $("rFrom").onchange = () => { const f = $("rFrom").value === "" ? null : barIdx(+$("rFrom").value), t = $("rTo").value === "" ? null : barIdx(+$("rTo").value); const n = score.measures.length; setRange(f == null && t == null ? null : f ?? 0, t ?? n - 1); };
  $("rTo").onchange = $("rFrom").onchange;
  $("rClear").onclick = () => setRange(null);
  // right click a measure: set start / end of playback
  const ctx = $("ctx");
  function hideCtx() { ctx.hidden = true; }
  $("pages").addEventListener("contextmenu", e => {
    const g = e.target.closest("g.measure") || measureAt(e.clientX, e.clientY); if (!g || !score) return;
    e.preventDefault(); const i = +g.dataset.i, n = score.measures.length, cur = S.range || { from: 0, to: n - 1 };
    ctx.innerHTML = `<div class="t">Ô nhịp ${barNo(i)}</div><button data-a="s">▶ Bắt đầu phát từ ô nhịp ${barNo(i)}</button><button data-a="e">■ Kết thúc phát ở ô nhịp ${barNo(i)}</button><button data-a="c">✕ Phát cả bài</button>${MOBILE ? '<button data-a="b">↵ Xuống dòng / bỏ xuống dòng sau ô này</button><button data-a="t">✎ Sửa ô nhịp này</button>' : ""}`;
    ctx.hidden = false; ctx.style.left = Math.min(e.clientX, innerWidth - 280) + "px"; ctx.style.top = Math.max(4, Math.min(e.clientY, innerHeight - ctx.offsetHeight - 8)) + "px";
    ctx.onclick = ev => {
      const a = ev.target.dataset.a; if (!a) return; hideCtx();
      if (a === "s") setRange(i, Math.max(i, cur.to)); else if (a === "e") setRange(Math.min(i, cur.from), i); else if (a === "b") toggleBreak(i); else if (a === "t") M().editBar?.(i); else setRange(null);
    };
  });
  document.addEventListener("click", hideCtx); document.addEventListener("keydown", e => { if (e.key === "Escape") hideCtx(); });

  // ---------- transport controls ----------
  function syncTransport() {
    document.querySelectorAll("#loopSeg button").forEach(b => b.classList.toggle("on", (b.dataset.lp === "n" ? S.loop > 1 : +b.dataset.lp === S.loop)));
    document.querySelectorAll("#speedSeg button").forEach(b => b.classList.toggle("on", +b.dataset.sp === S.speed));
    document.querySelectorAll("#progSeg button").forEach(b => b.classList.toggle("on", b.dataset.pg === S.prog));
    M().syncTransport?.();
  }
  document.querySelectorAll("#loopSeg button").forEach(b => b.onclick = () => { S.loop = b.dataset.lp === "n" ? Math.max(2, S.loopN | 0) : +b.dataset.lp; syncTransport(); persist(); });
  $("loopN").onchange = e => { S.loopN = Math.min(99, Math.max(2, +e.target.value || 2)); e.target.value = S.loopN; if (S.loop > 1) S.loop = S.loopN; syncTransport(); persist(); };
  $("loopGap").onchange = e => { S.loopGap = Math.min(60, Math.max(0, +e.target.value || 0)); e.target.value = S.loopGap; persist(); };
  document.querySelectorAll("#speedSeg button").forEach(b => b.onclick = () => { S.speed = +b.dataset.sp; syncTransport(); persist(); prepare(); });
  document.querySelectorAll("#progSeg button").forEach(b => b.onclick = () => { S.prog = b.dataset.pg; syncTransport(); persist(); if (playing) { clearProg(); buildProg(); } });
  $("sound").onchange = e => { S.sound = e.target.value; persist(); if (!playing) preview(); };
  $("tStop").onclick = () => stop();
  $("tRew").onclick = () => { const r = S.range; if (r) { const g = measureEls[r.from]; g && g.scrollIntoView({ block: "center" }); } else $("desk").scrollTo({ top: 0 }); };
  // short audition of the chosen sound
  function preview() {
    try { ensureAC(); ac.resume(); } catch (e) { return; }
    const t = ac.currentTime + .05; [64, 67, 71].forEach((m, i) => voice(ac, master, t + i * .42, midiFreq(m), .38));
    clearTimeout(idleT); idleT = setTimeout(() => { if (!playing && ac) ac.suspend(); }, 4000); prepare();
  }

  // ---------- note progress fill ----------
  function clearProg() { document.querySelectorAll("#pages .pf-layer.p").forEach(x => x.remove()); prog = null; }
  function buildProg() {
    clearProg(); if (S.prog === "off" || !timeline) return;
    prog = new Map();
    const items = [];
    timeline.forEach(m => m.notes.forEach(n => {
      const el = byId(n.id); if (!el) return; const r = el.getBoundingClientRect(), sys = el.closest("g.system"), page = el.closest(".page");
      if (!sys || !page) return; items.push({ id: n.id, x: r.left, sys, page });
    }));
    const bySys = new Map(); items.forEach(it => { (bySys.get(it.sys) || bySys.set(it.sys, []).get(it.sys)).push(it); });
    bySys.forEach((arr, sys) => {
      arr.sort((a, b) => a.x - b.x);
      const page = arr[0].page, pr = page.getBoundingClientRect(), lay = (() => { let l = page.querySelector(":scope > .pf-layer.p"); if (!l) { l = document.createElement("div"); l.className = "pf-layer p"; page.appendChild(l); } return l; })();
      const ms = [...sys.querySelectorAll("g.measure")], first = staffBox(ms[0]), last = staffBox(ms[ms.length - 1]), sb = sys.getBoundingClientRect();
      const pct = (v, tot) => (v / tot * 100) + "%";
      arr.forEach((it, i) => {
        const x0 = it.x - 4, x1 = (arr[i + 1] ? arr[i + 1].x - 8 : last.r - 2), w = Math.max(x1 - x0, 8);
        const box = document.createElement("div"), fill = document.createElement("i");
        if (S.prog === "under") { box.className = "pfA"; box.style.cssText = `left:${pct(x0 - pr.left, pr.width)};width:${pct(w, pr.width)};top:${pct(sb.bottom - pr.top + 4, pr.height)}`; }
        else { box.className = "pfB"; box.style.cssText = `left:${pct(x0 - pr.left, pr.width)};width:${pct(w, pr.width)};top:${pct(first.t - pr.top - 22, pr.height)};height:${pct(first.b - first.t + 70, pr.height)}`; }
        box.appendChild(fill); lay.appendChild(box); prog.set(it.id, fill);
      });
    });
  }
  const setFill = (id, f) => { const el = prog && prog.get(id); if (el) { f = Math.max(0, Math.min(1, f)); el.style.width = f * 100 + "%"; el.style.borderRightWidth = f > 0 && f < 1 ? "3px" : "0"; } };

  // ---------- playback ----------
  let timeline = null, readyT = 0;
  function buildTimeline() {
    const tm = tk.renderToTimemap({ includeMeasures: true, includeRests: true });
    const idOf = g => g.dataset.id || g.id, mIdx = new Map(measureEls.map((g, i) => [idOf(g), i]));
    const starts = [], on = {}, off = {}; let tEnd = 0;
    for (const ev of tm) {
      tEnd = Math.max(tEnd, ev.tstamp);
      if (ev.measureOn != null && mIdx.has(ev.measureOn)) starts[mIdx.get(ev.measureOn)] = ev.tstamp;
      (ev.on || []).forEach(id => on[id] = ev.tstamp); (ev.off || []).forEach(id => off[id] = ev.tstamp);
    }
    const tl = measureEls.map((g, i) => ({ start: (starts[i] ?? 0) / 1000, end: ((i + 1 < measureEls.length ? starts[i + 1] : tEnd) ?? tEnd) / 1000, notes: [] }));
    const shift = scoreInstr ? scoreInstr.semis : 0;
    for (const id of Object.keys(on)) {
      const el = byId(id), g = el && el.closest("g.measure"); if (!g) continue;
      const m = tl[+g.dataset.i]; if (!m) continue;
      const v = tk.getMIDIValuesForElement(id) || {};
      m.notes.push({ id, on: on[id] / 1000, off: (off[id] ?? on[id]) / 1000, pitch: v.pitch > 0 ? v.pitch + shift : 0, dur: (v.duration || 0) / 1000 });
    }
    return tl;
  }
  // The slow part of starting is done while nobody waits for it: once the score stands still.
  function prepare(ms = 700) {
    clearTimeout(readyT); readyT = setTimeout(() => {
      if (playing || !tk || !score || !score.measures.length) return;
      try { timeline = timeline || buildTimeline(); ensureAC(); eachNote((f, d) => noteBuf(f, d)); makeNotes(); } catch (e) { console.warn(e); }
    }, ms);
  }
  function eachNote(fn, from = 0, to = timeline.length) { for (let i = from; i < to; i++) if (timeline[i]) for (const n of timeline[i].notes) if (n.pitch > 0 && n.dur > 0) fn(midiFreq(n.pitch), n.dur / S.speed); }
  // Notes are handed over well ahead, so a busy moment of the page is not heard. One not ready in time is made live.
  const AHEAD = MOBILE ? 8 : 60, LIVE = .6;
  let voices = [];
  function feedVoices() {
    const now = ac.currentTime, later = []; let i = 0;
    for (; i < voices.length && voices[i][0] < now + AHEAD; i++) {
      const [t, f, dur] = voices[i]; if (t < now - .08) continue; // too late: a burst of missed notes would only make it worse
      if (f < 0) { if (t < now + 1.5) click(t, f === -2); else later.push(voices[i]); continue; }
      const b = noteBuf(f, dur);
      if (b) { const s = ac.createBufferSource(); s.buffer = b; s.connect(master); s.start(t); }
      else if (t < now + LIVE) voice(ac, master, t, f, dur); else later.push(voices[i]);
    }
    voices = later.concat(voices.slice(i)); if (wanted.size) makeNotes();
  }
  function scheduleLoop(base, startAt = null) {
    const r = S.range || { from: 0, to: score.measures.length - 1 };
    let seq = Core.playOrder(score.measures, r.from, r.to);
    if (startAt != null) seq = seq.slice(Math.max(0, seq.indexOf(startAt))); // join the song at a bar, repeats still go back to their real start
    const sp = 1 / S.speed, beatOf = i => { const tm = score.measures[i].time || score.time; return { n: tm.beats, sec: 60 / (score.tempo || S.bpm) * 4 / tm.unit }; };
    let acc = 0;
    if (S.countIn && seq.length) { // one or two empty bars, counted aloud and on screen; a pickup bar is counted up to its first note
      const { n, sec } = beatOf(seq[0]), m = timeline[seq[0]], len = m.end - m.start, full = n * sec, gap = len < full - .01 ? full - len : 0, total = S.countIn * full + gap;
      for (let k = 0; k * sec < total - .01; k++) { voices.push([base + k * sec * sp, k % n ? -1 : -2, 0]); queue.push({ t: base + k * sec * sp, type: "count", n: k % n + 1 }); }
      base += total * sp; queue.push({ t: base, type: "count", n: 0 });
    }
    queue.push({ t: base, type: "reset" });
    for (const i of seq) {
      const m = timeline[i]; if (!m) continue;
      for (const n of m.notes) {
        const ton = base + (acc + n.on - m.start) * sp, toff = base + (acc + Math.min(n.off, m.end) - m.start) * sp;
        if (n.pitch > 0 && n.dur > 0) voices.push([ton, midiFreq(n.pitch), n.dur * sp]);
        queue.push({ t: ton, type: "on", id: n.id, toff, ton, bar: i });
        queue.push({ t: toff, type: "off", id: n.id });
      }
      if (S.metro) { const { n, sec } = beatOf(i), len = m.end - m.start, skip = score.measures[i].pickup ? Math.max(0, Math.round((n * sec - len) / sec * 1000) / 1000) : 0; for (let k = Math.ceil(skip); k < n && (k - skip) * sec < len - .001; k++) voices.push([base + (acc + (k - skip) * sec) * sp, k ? -1 : -2, 0]); }
      acc += m.end - m.start;
    }
    queue.sort((a, b) => a.t - b.t); voices.sort((a, b) => a[0] - b[0]); feedVoices();
    return base + acc * sp;
  }
  let feedT = 0, bar = 0, rescued = 0;
  function play(startAt = null, again = false) {
    if (!tk || !score) return;
    try { ensureAC(); } catch (e) { toast("Trình duyệt không cho phát âm thanh"); return; }
    clearTimeout(readyT); cancelAnimationFrame(raf); clearInterval(feedT); if (!again) rescued = 0;
    const my = ++runId, wake = ac.resume(); playing = true; setPlayBtn(true); queue = []; voices = [];
    timeline = timeline || buildTimeline();
    // the first notes must be ready before the clock starts; with a prepared song this takes no time
    const r = S.range || { from: 0, to: score.measures.length - 1 }, first = startAt ?? r.from; bar = first; let missing = false; eachNote((f, d) => { if (!noteBuf(f, d)) missing = true; }, first, Math.min(first + 2, timeline.length));
    const enough = missing ? makeNotes() : null, wait = ms => new Promise(res => setTimeout(res, ms));
    Promise.race([Promise.all([wake, enough]), wait(1200)]).catch(() => {}).then(() => { if (playing && my === runId) run(my, startAt); });
  }
  function run(my, startAt) {
    passes = 1; active = new Map();
    passEnd = scheduleLoop(ac.currentTime + 0.15, startAt); rest = { from: 0, to: 0, queued: false };
    buildProg();
    let seen = -1, seenAt = performance.now(), asked = false, late = 0, next = null;
    // apart from drawing: hands over notes, and notices when Android has stopped the sound
    const care = () => {
      if (!playing || my !== runId) return clearInterval(feedT);
      feedVoices(); late = Math.min(.4, ac.outputLatency || ac.baseLatency || 0);
      const t = performance.now(); if (ac.currentTime !== seen || document.hidden) { seen = ac.currentTime; seenAt = t; asked = false; return; }
      if (t - seenAt > 600 && !asked) { asked = true; ac.resume(); }
      if (t - seenAt > 2000) { if (rescued++ > 2) { stop(); toast("Điện thoại đang chặn âm thanh. Hãy bấm Phát lại."); return; } const old = ac; ac = master = null; try { old.close(); } catch (e) {} play(bar, true); }
    };
    clearInterval(feedT); feedT = setInterval(care, 250);
    const tick = () => {
      if (!playing || my !== runId) return;
      const now = ac.currentTime - late; // what is heard now, not what is being computed
      while (queue.length && queue[0].t <= now) {
        const ev = queue.shift();
        if (ev.type === "reset") resetMarks();
        else if (ev.type === "count") { hooks.count?.(ev.n); }
        else if (ev.type === "on") { const el = byId(ev.id); if (el) { el.classList.add("playing"); lit.add(ev.id); if (el.closest("g.note")) scrollIntoViewIfNeeded(el); } active.set(ev.id, ev); bar = ev.bar; M().atBar?.(ev.bar); hooks.bar?.(ev.bar); hooks.note?.(ev.id); }
        else { byId(ev.id)?.classList.remove("playing"); lit.delete(ev.id); setFill(ev.id, 1); active.delete(ev.id); }
      }
      // touch build: start moving to the next line a moment before it is played
      if (MOBILE) { const nx = queue.find(q => q.type === "on"); if (nx && nx !== next && nx.t - now < .35) { next = nx; const el = byId(nx.id); if (el) scrollIntoViewIfNeeded(el); } }
      active.forEach((ev, id) => setFill(id, (now - ev.ton) / Math.max(.001, ev.toff - ev.ton)));
      // rest = the pause before the next pass; that pass is queued half a second ahead so its sound starts on time
      const more = S.loop === -1 || passes < S.loop;
      if (rest.queued && now >= rest.to) rest.queued = false;
      if (!rest.queued && more) {
        rest.from = passEnd; rest.to = passEnd + S.loopGap;
        if (ac.currentTime > rest.to - 0.8) { rest.to = Math.max(rest.to, ac.currentTime + .05); rest.queued = true; passes++; passEnd = scheduleLoop(rest.to); }
      } else if (!rest.queued && !queue.length && now > passEnd) { stop(); M().ended?.(); return; }
      showRest((rest.queued || more) && S.loopGap > 0 && now >= rest.from ? rest.to - now : 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  let passes = 1, passEnd = 0, rest = null, active = new Map();
  function resetMarks() { lit.forEach(id => byId(id)?.classList.remove("playing")); lit.clear(); active.clear(); if (prog) prog.forEach(el => el.style.width = "0%"); }
  // countdown to the next pass; the score goes back to the start of the range meanwhile
  function showRest(left) {
    const el = $("rest"), on = left > 0;
    if (on) {
      const next = rest.queued ? passes : passes + 1;
      $("restTxt").textContent = `Chuẩn bị lượt ${next}${S.loop > 1 ? "/" + S.loop : ""}`; $("restN").textContent = Math.ceil(left);
      if (el.hidden) { resetMarks(); const g = measureEls[S.range ? S.range.from : 0]; if (g) scrollIntoViewIfNeeded(g); }
    }
    if (el.hidden === on) el.hidden = !on;
  }
  const hooks = {}; // practice mode listens here
  function setPlayBtn(on) { M().playState?.(on); hooks.state?.(on); const b = $("btnPlay"); b.textContent = on ? "■ Dừng" : "▶ Phát"; b.classList.toggle("on", on); }
  function scrollIntoViewIfNeeded(el) {
    if (M().follow) return M().follow(el);
    const r = el.getBoundingClientRect(), d = $("desk").getBoundingClientRect();
    if (r.top < d.top + 40 || r.bottom > d.bottom - 40) el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function stop() {
    if (!playing) { voices = []; queue = []; return; }
    playing = false; runId++; cancelAnimationFrame(raf); clearInterval(feedT); setPlayBtn(false); showRest(0); queue = []; voices = [];
    lit.forEach(id => byId(id)?.classList.remove("playing")); lit.clear(); clearProg(); active = new Map(); hush();
  }
  $("btnPlay").onclick = () => playing ? stop() : play();
  document.addEventListener("keydown", e => {
    if (e.code === "Space" && document.activeElement !== src && !/INPUT|SELECT|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); playing ? stop() : play(); }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (k === "z" || k === "y") && (document.activeElement === src || !/INPUT|TEXTAREA/.test(document.activeElement.tagName))) {
      e.preventDefault(); if ($("dlg").hidden && !e.isComposing) k === "y" || e.shiftKey ? redo() : undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); libSave(false); }
    if ((e.ctrlKey || e.metaKey) && e.key === "o") { e.preventDefault(); $("btnOpen").click(); }
    if ((e.ctrlKey || e.metaKey) && e.key === "p" && !$("btnPrint").hidden) { e.preventDefault(); window.print(); }
  });

  // ---------- files ----------
  let downloads = null, lastDir = "";
  (async () => { try { downloads = await window.claude?.use?.("downloads"); } catch (e) {} })();
  const inClaude = !!window.claude;

  const FILTERS = { t17score: "Dự án T17", mxl: "MusicXML nén", jpg: "Ảnh JPG", pdf: "PDF", svg: "SVG", png: "Ảnh PNG", musicxml: "MusicXML", mid: "MIDI", zip: "ZIP", txt: "Văn bản NoteFlow" };
  async function saveFile(name, data) {
    if (M().saveFile) return M().saveFile(name, data);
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
  $("btnSave").onclick = () => libSave(false);

  // ---------- my library (songs the user composed) ----------
  let lib = [];
  try { lib = JSON.parse(localStorage.getItem("nf-lib") || "[]"); } catch (e) {}
  let libT;
  function libPersist() {
    try { localStorage.setItem("nf-lib", JSON.stringify(lib)); } catch (e) {}
    if (NL) { clearTimeout(libT); libT = setTimeout(() => Neutralino.storage.setData("lib", JSON.stringify(lib)).catch(() => {}), 300); }
  }
  function libRender() {
    const sel = $("lib");
    sel.innerHTML = `<option value="">Thư viện của tôi (${lib.length} bài)</option>` + lib.slice().sort((a, b) => b.ts - a.ts).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
    sel.value = lib.some(x => x.id === S.libId) ? S.libId : "";
  }
  // small in-page dialog (window.prompt is not available in every shell)
  function ask({ title, text = "", value = null, ok = "OK" }) {
    return new Promise(res => {
      $("dlgT").textContent = title; $("dlgP").textContent = text; $("dlgP").hidden = !text;
      const inp = $("dlgIn"); inp.hidden = value === null; inp.value = value ?? ""; $("dlgOk").textContent = ok;
      const dlg = $("dlg"); dlg.hidden = false; (value === null ? $("dlgOk") : inp).focus(); if (value !== null) inp.select();
      const done = v => { dlg.hidden = true; $("dlgOk").onclick = $("dlgNo").onclick = inp.onkeydown = null; res(v); };
      $("dlgOk").onclick = () => done(value === null ? true : inp.value.trim() || null);
      $("dlgNo").onclick = () => done(null);
      inp.onkeydown = e => { if (e.key === "Enter") $("dlgOk").click(); if (e.key === "Escape") done(null); };
    });
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  async function libSave(asNew) {
    const cur = lib.find(x => x.id === S.libId);
    if (cur && !asNew) { cur.text = src.value; cur.ts = Date.now(); libPersist(); libRender(); toast(`Đã lưu "${cur.name}" vào thư viện`); return; }
    const name = await ask({ title: asNew && cur ? "Lưu thành bài mới" : "Lưu bài vào thư viện", text: "Đặt tên cho bài này:", value: titleOf(src.value) === "Bài chưa đặt tên" ? "" : titleOf(src.value), ok: "Lưu" });
    if (!name) return;
    const dup = lib.find(x => x.name === name);
    if (dup && !(await ask({ title: "Đã có bài tên này", text: `Ghi đè bài "${name}" trong thư viện?`, ok: "Ghi đè" }))) return;
    if (dup) { dup.text = src.value; dup.ts = Date.now(); S.libId = dup.id; }
    else { const it = { id: uid(), name, text: src.value, ts: Date.now() }; lib.push(it); S.libId = it.id; }
    S.name = name; setDocName(name); sample.value = ""; libPersist(); libRender(); persist(); toast(`Đã lưu "${name}" vào thư viện`);
  }
  $("libSave").onclick = () => libSave(false);
  $("libSaveAs").onclick = () => libSave(true);
  $("lib").onchange = e => {
    const it = lib.find(x => x.id === e.target.value); if (!it) return;
    setRange(null); openSong(it.text, it.name, it.id); toast(`Đã mở "${it.name}"`);
  };
  $("libRename").onclick = async () => {
    const it = lib.find(x => x.id === S.libId); if (!it) { toast("Chọn một bài trong thư viện trước"); return; }
    const n = await ask({ title: "Đổi tên bài", value: it.name, ok: "Đổi tên" }); if (!n) return;
    it.name = n; S.name = n; setDocName(n); libPersist(); libRender();
  };
  $("libDel").onclick = async () => {
    const it = lib.find(x => x.id === S.libId); if (!it) { toast("Chọn một bài trong thư viện trước"); return; }
    if (!(await ask({ title: "Xóa bài khỏi thư viện?", text: `"${it.name}" sẽ bị xóa khỏi thư viện (nội dung đang soạn vẫn giữ nguyên).`, ok: "Xóa" }))) return;
    lib = lib.filter(x => x !== it); S.libId = null; libPersist(); libRender(); toast("Đã xóa khỏi thư viện");
  };
  libRender();
  $("btnNew").onclick = () => { openSong("Title=Bài mới\nKey=C major\nTime=4/4\nTempo=90\n\n| C4 D4 E4 F4 | G4 A4 B4 C5 |\n", "Bài mới"); src.focus(); };
  function openText(t) {
    if (/<score-partwise|<score-timewise/.test(t)) { NFScan.importXml(new File([t], "MusicXML.musicxml")); return; }
    openSong(t, titleOf(t));
  }
  // a file of any kind this app knows
  async function openFile(f) {
    const b = new Uint8Array(await f.slice(0, 4).arrayBuffer());
    if (/\.t17score$/i.test(f.name)) NFProjectFile.open(f);
    else if (b[0] === 0x50 && b[1] === 0x4B) /\.mxl$/i.test(f.name) ? NFScan.importXml(f) : NFProjectFile.open(f);
    else openText(await f.text());
  }
  $("btnOpen").onclick = async () => {
    if (!NL) return $("fileIn").click();
    try {
      const r = await Neutralino.os.showOpenDialog("Mở bài", { filters: [{ name: "NoteFlow, MusicXML", extensions: ["txt", "nfl", "musicxml", "xml", "mxl", "t17score"] }, { name: "Tất cả", extensions: ["*"] }] });
      if (r && r[0]) { lastDir = r[0].replace(/[\\/][^\\/]*$/, ""); openFile(new File([await Neutralino.filesystem.readBinaryFile(r[0])], r[0].replace(/^.*[\\/]/, ""))); }
    } catch (e) { toast("Không mở được: " + (e && (e.message || e.code) || e)); }
  };
  if (NL || !inClaude) { $("btnPrint").hidden = false; $("btnPrint").onclick = () => window.print(); }
  $("fileIn").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = ""; openFile(f);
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
  // MIDI plays at sounding pitch: shift every note by the instrument's transposition (alto sax: -9 semitones)
  function shiftMidi(b, semis) {
    const out = b.slice(); let p = 0; const u32 = o => (out[o] << 24 | out[o + 1] << 16 | out[o + 2] << 8 | out[o + 3]) >>> 0;
    p = 8 + u32(4);
    while (p + 8 <= out.length && String.fromCharCode(out[p], out[p + 1], out[p + 2], out[p + 3]) === "MTrk") {
      const len = u32(p + 4); let q = p + 8, run = 0; const end = q + len;
      while (q < end) {
        while (out[q] & 0x80) q++; q++; // delta time
        let st = out[q];
        if (st < 0x80) st = run; else q++;
        if (st === 0xFF) { q++; let l = 0; do { l = (l << 7) | (out[q] & 0x7f); } while (out[q++] & 0x80); q += l; continue; }
        if (st === 0xF0 || st === 0xF7) { let l = 0; do { l = (l << 7) | (out[q] & 0x7f); } while (out[q++] & 0x80); q += l; continue; }
        run = st; const hi = st & 0xF0;
        if (hi === 0x90 || hi === 0x80 || hi === 0xA0) { if ((st & 0x0F) !== 9) out[q] = Math.min(127, Math.max(0, out[q] + semis)); q += 2; }
        else if (hi === 0xC0 || hi === 0xD0) q += 1; else q += 2;
      }
      p = end;
    }
    return out;
  }
  const midiBytes = () => { const b = b64ToBytes(tk.renderToMIDI()); return scoreInstr ? shiftMidi(b, scoreInstr.semis) : b; };

  async function doExport(kind) {
    if (!tk || !svgs.length) return;
    const name = baseName();
    try {
      const svgs = /^(svg|png|zip)$/.test(kind) ? paperSvgs() : null;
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
      } else if (kind === "txt") {
        await saveFile(name + ".txt", src.value);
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
    const svgs = paperSvgs(), { jsPDF } = window.jspdf;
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
  /* Web engines before 2021 lack the WebAssembly exceptions Verovio is built with: they get a second copy made by scripts/verovio-compat.mjs. */
  const oldEngine = () => !WebAssembly.validate(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 8, 1, 6, 0, 6, 64, 25, 11, 11));
  let compat = false;
  /* An internal error stops that copy for good, so a new one takes its place. */
  async function newEngine() { tk = null; delete loaded["vendor/compat/verovio-toolkit.js"]; if (window.NFScan) window.NFScan.R.tk = null; await startEngine("vendor/compat/verovio-toolkit.js"); }
  async function startEngine(url) {
    await loadScript(url); await new Promise(res => { const m = window.verovio.module; if (m.calledRun) res(); else m.onRuntimeInitialized = res; });
    tk = new window.verovio.toolkit();
  }
  async function boot() {
    compat = oldEngine(); const url = compat ? "vendor/compat/verovio-toolkit.js" : "vendor/verovio-toolkit-wasm.js";
    if (!compat) try {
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
    await startEngine(url);
    if (NL) {
      try { const d = JSON.parse(await Neutralino.storage.getData("state")); Object.assign(S, d, { zoom: S.zoom }); applyState(); syncMode(); syncLabels(); resetHistory(); } catch (e) {}
      await window.NFUI.loadPrefs();
      try { const l = JSON.parse(await Neutralino.storage.getData("lib")); if (Array.isArray(l) && l.length >= lib.length) { lib = l; libRender(); } } catch (e) {}
    }
    render();
  }
  window.NFApp = {
    S, $, esc, toast, ask, persist, schedule, undo, redo, insertAtCursor, editText, openSong, play, stop, setRange, barNo, staffBox, doExport, buildPdf, baseName, zoomToFit, zoomTo, titleOf, syncTransport,
    relayout() { if (tk && score && score.measures.length) layout(); },
    get playing() { return playing; }, get nextNote() { const q = queue.find(q => q.type === "on" && byId(q.id)?.closest("g.note")); return q ? q.id : null; }, get score() { return score; }, get bars() { return measureEls; }, get lib() { return lib; }, get samples() { return Object.keys(SAMPLES); },
    textChanged() { lastType = 0; record(false); textChanged(); }, markCaret, saveFile, openText, libSave, loadScript,
    clickSample, hooks, setPractice(on) { if (practice === on) return; stop(); practice = on; this.relayout(); }, writtenPitch(id) { const get = () => { try { return (tk.getMIDIValuesForElement(id) || {}).pitch || 0; } catch (e) { return 0; } }; let p = get(); if (!p && !playing) { tk.renderToTimemap({}); p = get(); } return p; }, clampRange, drawRange,
    get ready() { return !!tk; }, get xml() { return xml; }, get libId() { return S.libId; }, setBpm(v) { S.bpm = v; $("bpm").value = v; persist(); }, removeSong: id => { lib = lib.filter(x => x.id !== id); if (S.libId === id) S.libId = null; libPersist(); libRender(); }
  };
  boot().catch(e => { $("pages").innerHTML = `<div class="loading">Không khởi động được bộ khắc nhạc: ${esc(e.message)}</div>`; });

  window.claude?.hot?.snapshot?.(() => ({ text: src.value }));
  window.claude?.hot?.ready?.(d => { if (d && typeof d.text === "string" && d.text !== src.value) editText(d.text); });
}
