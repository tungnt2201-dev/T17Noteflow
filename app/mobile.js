/* NoteFlow Studio, touch layout for Android phones and tablets.
   Moves the controls of index.html into a top bar, a player bar and sheets, and adds: a note keypad,
   a play position set by tapping a bar, a score that glides along while playing, and Android file access.
   app.js keeps doing all the work; it calls the hooks in window.NFMobile. */
if (document.documentElement.classList.contains("mobile")) {
  const A = window.NFApp, { S, $, esc, toast, ask } = A;
  const native = window.NFAndroid || null;
  const root = document.documentElement;
  const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const I = (d, fill) => `<svg class="m-i" viewBox="0 0 24 24" aria-hidden="true" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  const ICON = {
    songs: I('<path d="M4 6h11M4 12h11M4 18h7"/><path d="M19 16V6"/><circle cx="17" cy="16.5" r="2"/>'),
    undo: I('<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>'),
    redo: I('<path d="m16 5 4 4-4 4"/><path d="M20 9H10a5 5 0 0 0 0 10h4"/>'),
    edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'),
    done: I('<path d="m5 13 4 4L19 7"/>'),
    more: I('<circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/>', true),
    play: I('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>', true),
    pause: I('<rect x="6" y="4.5" width="4.2" height="15" rx="1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1"/>', true),
    rew: I('<path d="M6 5v14M19 5.5v13L9 12z"/>'),
    loop: I('<path d="m17 2 3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>'),
    tune: I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
    info: I('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
    page: I('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>'),
    share: I('<path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'),
    print: I('<path d="M7 8V4h10v4M7 17H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3"/><path d="M7 14h10v6H7z"/>'),
    help: I('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 17h.01"/>'),
    close: I('<path d="M6 6l12 12M18 6 6 18"/>'),
    add: I('<path d="M12 5v14M5 12h14"/>'),
    open: I('<path d="M3 18V6a1 1 0 0 1 1-1h5l2 3h8a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'),
    save: I('<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>'),
    back: I('<path d="M20 6H9l-6 6 6 6h11z"/><path d="m12 9.5 5 5m0-5-5 5"/>'),
    kbd: I('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>')
  };

  // ---------- frame ----------
  const app = document.querySelector(".app"), main = app.querySelector("main");
  const top = el(`<div class="m-top">
    <button class="m-ib" id="mSongs" aria-label="Bài của tôi">${ICON.songs}</button>
    <button class="m-title" id="mTitle" aria-label="Thông tin bài"><b></b><small></small></button>
    <button class="m-ib" id="mUndo" aria-label="Hoàn tác">${ICON.undo}</button>
    <button class="m-ib" id="mRedo" aria-label="Làm lại">${ICON.redo}</button>
    <button class="m-ib m-edit" id="mEdit" aria-pressed="false">${ICON.edit}<span>Soạn</span></button>
    <button class="m-ib" id="mMore" aria-label="Thêm">${ICON.more}</button></div>`);
  const player = el(`<div class="m-player">
    <button class="m-ib" id="mRew" aria-label="Về đầu">${ICON.rew}</button>
    <button class="m-play" id="mPlay" aria-label="Phát">${ICON.play}</button>
    <div class="m-pos"><input type="range" id="mSeek" min="0" max="1" value="0" step="1" aria-label="Vị trí phát"><span id="mPos"></span></div>
    <button class="m-chip" id="mSpeed" aria-label="Tốc độ phát"></button>
    <button class="m-ib m-tog" id="mLoop" aria-label="Lặp lại" aria-pressed="false">${ICON.loop}</button>
    <button class="m-ib" id="mTune" aria-label="Tùy chọn phát">${ICON.tune}</button></div>`);
  app.prepend(top); app.append(player);

  // ---------- sheets ----------
  const scrim = el('<div class="m-scrim" hidden></div>'); document.body.append(scrim);
  const sheets = {}; let openName = null;
  function sheet(name, title, ...nodes) {
    const s = el(`<section class="m-sheet" role="dialog" aria-label="${title}" inert><header><h2>${title}</h2><button class="m-ib" aria-label="Đóng">${ICON.close}</button></header><div class="m-body"></div></section>`);
    s.querySelector("header button").onclick = closeSheet;
    s.querySelector(".m-body").append(...nodes); document.body.append(s); sheets[name] = s; return s;
  }
  function openSheet(name) {
    if (openName) sheets[openName].inert = true, sheets[openName].classList.remove("on");
    openName = name; const s = sheets[name]; s.inert = false; s.classList.add("on"); s.querySelector(".m-body").scrollTop = 0; scrim.hidden = false;
  }
  function closeSheet() {
    if (!openName) return; const s = sheets[openName]; openName = null;
    if (s.contains(document.activeElement)) document.activeElement.blur();
    s.classList.remove("on"); s.inert = true; scrim.hidden = true;
  }
  scrim.onclick = closeSheet;
  const lab = id => $(id).closest("label");
  const group = (title, ...nodes) => { const g = el(`<div class="m-group">${title ? `<h3>${title}</h3>` : ""}</div>`); g.append(...nodes); return g; };
  // a <label> around several buttons passes stray taps to its first button: use plain rows instead
  function row(id) {
    const l = lab(id), d = document.createElement("div"); d.className = "m-row"; d.title = l.title; if (l.id) { d.id = l.id; }
    d.style.cssText = l.style.cssText; d.append(...l.childNodes); l.replaceWith(d); return d;
  }
  const item = (icon, text, hint, fn) => { const b = el(`<button class="m-item">${ICON[icon]}<span>${text}${hint ? `<small>${hint}</small>` : ""}</span></button>`); b.onclick = fn; return b; };

  // playback options
  sheet("tune", "Phát nhạc",
    group("", row("speedSeg"), row("sound"), row("progSeg")),
    group("Đoạn luyện tập", row("rFrom"), el('<p class="hint">Có thể nhấn giữ một ô nhịp trên bản nhạc để đặt điểm bắt đầu hoặc kết thúc.</p>'), row("loopSeg"), row("loopGap")));

  // score look
  const viewSeg = el('<div class="m-row">Kiểu xem <div class="seg" id="mView"><button data-v="screen">Vừa màn hình</button><button data-v="page">Trang giấy</button></div></div>');
  const sizeRow = el('<div class="m-row">Cỡ nốt <div class="m-step"><button id="mSm" aria-label="Nhỏ hơn">A−</button><output id="mScale"></output><button id="mLg" aria-label="Lớn hơn">A+</button></div></div>');
  const paperGroup = group("Trang giấy, khi xuất PDF và in", row("modeSeg"), row("nPer"), row("paper"), row("fitSeg"), row("staff"), row("fitMin"), row("gap"), row("font"), row("titlePt"), row("autoBeam"));
  sheet("look", "Trình bày bản nhạc", group("Trên màn hình", viewSeg, sizeRow), group("Ghi dưới nốt", row("labelSeg"), row("labelPct")), paperGroup);
  function syncView() {
    document.querySelectorAll("#mView button").forEach(b => b.classList.toggle("on", b.dataset.v === S.view));
    $("mScale").textContent = Math.round((S.view === "page" ? S.zoom : S.noteScale) * 100) + "%";
  }
  document.querySelectorAll("#mView button").forEach(b => b.onclick = () => { S.view = b.dataset.v; A.persist(); if (S.view === "page") A.zoomToFit(); A.relayout(); syncView(); });
  function setScale(v) {
    if (S.view === "page") A.zoomTo(v);
    else { S.noteScale = Math.min(2.5, Math.max(.6, Math.round(v * 20) / 20)); A.persist(); A.relayout(); }
    syncView();
  }
  $("mSm").onclick = () => setScale((S.view === "page" ? S.zoom : S.noteScale) - .1);
  $("mLg").onclick = () => setScale((S.view === "page" ? S.zoom : S.noteScale) + .1);

  // song information = the header lines of the source text
  const KEYS = ["C", "G", "D", "A", "E", "B", "F#", "C#", "F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"], MINORS = ["A", "E", "B", "F#", "C#", "G#", "D#", "D", "G", "C", "F", "Bb", "Eb"];
  const info = el(`<div class="m-group">
    <label class="m-row">Tên bài <input data-h="Title" autocomplete="off"></label>
    <label class="m-row">Tác giả <input data-h="Composer" autocomplete="off"></label>
    <label class="m-row">Giọng <select data-h="Key">${KEYS.map(k => `<option value="${k} major">${k} trưởng</option>`).join("")}${MINORS.map(k => `<option value="${k} minor">${k} thứ</option>`).join("")}</select></label>
    <label class="m-row">Nhịp <select data-h="Time">${["4/4", "3/4", "2/4", "6/8", "2/2", "3/8", "9/8", "12/8", "5/4"].map(t => `<option>${t}</option>`).join("")}</select></label>
    <label class="m-row">Tempo <input data-h="Tempo" type="number" inputmode="numeric" min="20" max="300"></label>
    <label class="m-row">Nhạc cụ <select data-h="Instrument"><option value="">Không chuyển giọng</option><option value="alto sax">Sax alto</option></select></label></div>`);
  sheet("info", "Thông tin bài", info);
  const headRe = h => new RegExp(`^[ \\t]*${h}[ \\t]*=[ \\t]*(.*)$`, "im");
  const getHead = h => ($("src").value.match(headRe(h)) || [, ""])[1].trim();
  function setHead(h, v) {
    const t = $("src").value, re = headRe(h); let out;
    if (re.test(t)) out = v ? t.replace(re, () => `${h}=${v}`) : t.replace(new RegExp(re.source + "\\n?", "im"), "");
    else if (!v) return;
    else if (h === "Title") out = `${h}=${v}\n${t}`;
    else { // after the last header line
      let at = 0; for (const m of t.matchAll(/^[ \t]*[A-Za-z]+[ \t]*=.*(\n|$)/gm)) { if (t.slice(0, m.index).includes("|")) break; at = m.index + m[0].length; }
      out = `${t.slice(0, at)}${at && t[at - 1] !== "\n" ? "\n" : ""}${h}=${v}\n${t.slice(at)}`;
    }
    if (out !== t) A.editText(out);
  }
  info.querySelectorAll("[data-h]").forEach(i => i.onchange = () => setHead(i.dataset.h, i.type === "number" ? String(Math.min(300, Math.max(20, +i.value || 80))) : i.value.trim()));
  function openInfo() {
    info.querySelectorAll("[data-h]").forEach(i => {
      let v = getHead(i.dataset.h);
      if (i.dataset.h === "Tempo") v = v || S.bpm;
      if (i.dataset.h === "Time") v = v || "4/4";
      if (i.dataset.h === "Key") { v = v || "C major"; if (!/m(aj|in)/i.test(v)) v += " major"; }
      if (i.tagName === "SELECT") { const o = [...i.options].find(o => o.value.toLowerCase() === String(v).toLowerCase()); if (!o) i.add(new Option(v, v)); i.value = o ? o.value : v; }
      else i.value = v;
    });
    openSheet("info");
  }

  // songs
  const songs = el('<div class="m-songs"></div>');
  const songActs = el('<div class="m-acts"></div>');
  const act = (icon, text, fn) => { const b = el(`<button>${ICON[icon]}<span>${text}</span></button>`); b.onclick = fn; songActs.append(b); };
  act("add", "Bài mới", () => { closeSheet(); setHead2(null); A.openSong("Title=Bài mới\nKey=C major\nTime=4/4\nTempo=90\n\n| ", "Bài mới"); setEdit(true); openInfo(); });
  act("open", "Mở file", () => { closeSheet(); $("btnOpen").click(); });
  act("save", "Lưu", async () => { closeSheet(); $("libSave").click(); });
  act("save", "Lưu thành…", () => { closeSheet(); $("libSaveAs").click(); });
  sheet("songs", "Bài của tôi", songActs, songs);
  $("fileIn").accept = "text/plain,.txt,.nfl,.musicxml,.xml,.mxl,.t17score";
  function pick(sel, v) { $(sel).value = v; $(sel).dispatchEvent(new Event("change")); }
  function renderSongs() {
    const mine = A.lib.slice().sort((a, b) => b.ts - a.ts);
    songs.innerHTML = `<h3>Đã lưu</h3>${mine.length ? mine.map(x => `<div class="m-song${x.id === S.libId ? " on" : ""}"><button data-open="${esc(x.id)}"><b>${esc(x.name)}</b><small>${new Date(x.ts).toLocaleDateString("vi-VN")}</small></button>${x.id === S.libId ? '<button data-do="libRename">Đổi tên</button><button data-do="libDel">Xóa</button>' : ""}</div>`).join("") : '<p class="hint">Chưa có bài nào. Bấm Lưu để cất bài đang soạn vào đây.</p>'}
      <h3>Bài mẫu</h3>${A.samples.map(n => `<div class="m-song"><button data-sample="${esc(n)}"><b>${esc(n)}</b></button></div>`).join("")}`;
    songs.querySelectorAll("button").forEach(b => b.onclick = async () => {
      if (b.dataset.do) { await $(b.dataset.do).onclick(); renderSongs(); return; }
      closeSheet(); A.stop(); setHead2(null);
      b.dataset.open ? pick("lib", b.dataset.open) : (A.setRange(null), pick("sample", b.dataset.sample));
      $("desk").scrollTo({ top: 0 });
    });
  }

  // export and share
  const FORMATS = [["pdf", "PDF", "Bản in chuẩn, vector"], ["png", "Ảnh PNG", "300 dpi, gửi Zalo hay Messenger"], ["musicxml", "MusicXML", "MuseScore, Sibelius, Dorico"], ["midi", "MIDI", "File âm thanh nốt nhạc"], ["svg", "SVG", "Ảnh vector"], ["txt", "Bài nguồn .txt", "Mở lại bằng NoteFlow"], ["zip", "Trọn gói", "Tất cả trong một file .zip"]];
  let exportTo = "save";
  const exp = el(`<div class="m-exp">${FORMATS.map(([k, n, h]) => `<div class="m-fmt"><span><b>${n}</b><small>${h}</small></span>${native ? `<button data-k="${k}" data-to="share">Chia sẻ</button>` : ""}<button data-k="${k}" data-to="save">Lưu</button></div>`).join("")}</div>`);
  exp.querySelectorAll("button").forEach(b => b.onclick = () => { closeSheet(); exportTo = b.dataset.to; setTimeout(() => A.doExport(b.dataset.k), 30); });
  sheet("export", "Xuất và chia sẻ", exp);

  $("tab-syntax").classList.add("on"); sheet("help", "Cú pháp", $("tab-syntax"));
  sheet("more", "NoteFlow Studio",
    item("info", "Thông tin bài", "Tên, giọng, nhịp, tempo", openInfo),
    item("page", "Trình bày bản nhạc", "Kiểu xem, cỡ nốt, ghi dưới nốt, khổ giấy", () => { syncView(); openSheet("look"); }),
    item("share", "Xuất và chia sẻ", "PDF, ảnh, MusicXML, MIDI", () => openSheet("export")),
    ...(native ? [item("print", "In", "Máy in hoặc lưu thành PDF", () => { closeSheet(); setTimeout(printScore, 30); })] : []),
    item("help", "Cú pháp", "Bảng tra các ký hiệu", () => openSheet("help")),
    $("ver"));

  $("mSongs").onclick = () => { renderSongs(); openSheet("songs"); };
  $("mTitle").onclick = openInfo; $("mMore").onclick = () => openSheet("more"); $("mTune").onclick = () => openSheet("tune");
  $("mUndo").onclick = A.undo; $("mRedo").onclick = A.redo;
  const mirror = (from, to) => { const f = () => $(to).disabled = $(from).disabled; new MutationObserver(f).observe($(from), { attributes: true }); f(); };
  mirror("btnUndo", "mUndo"); mirror("btnRedo", "mRedo");

  // ---------- play position ----------
  let head = null; // bar where the next playback starts; follows the music while playing
  const nBars = () => A.score ? A.score.measures.length : 0;
  function drawHead() {
    document.querySelectorAll(".pf-layer.h").forEach(x => x.remove());
    const g = head != null && A.bars[head]; if (!g || !g.isConnected) return;
    const page = g.closest(".page"), pr = page.getBoundingClientRect(), b = A.staffBox(g), pct = (v, t) => v / t * 100 + "%";
    const l = el('<div class="pf-layer h"><div class="m-head"></div></div>');
    l.firstChild.style.cssText = `left:${pct(b.l - pr.left, pr.width)};width:${pct(b.r - b.l, pr.width)};top:${pct(b.t - pr.top - 8, pr.height)};height:${pct(b.b - b.t + 16, pr.height)}`;
    page.append(l);
  }
  function syncPos() {
    const n = nBars(), k = $("mSeek"), i = head ?? (S.range ? S.range.from : 0);
    k.max = Math.max(1, n - 1); k.value = i; k.disabled = n < 2; k.style.setProperty("--p", (n > 1 ? i / (n - 1) * 100 : 0) + "%");
    $("mPos").textContent = n ? `Ô ${A.barNo(i)} / ${A.barNo(n - 1)}` : "";
  }
  function setHead2(i) { head = i; drawHead(); syncPos(); }
  function goTo(i) { // tap a bar or drag the slider
    const was = A.playing; if (was) A.stop();
    if (S.range && (i < S.range.from || i > S.range.to)) { A.setRange(null); toast("Đã bỏ vùng phát, phát cả bài"); }
    setHead2(i); if (was) startPlay();
  }
  function startPlay() { following = true; A.play(head); }
  $("mPlay").onclick = () => A.playing ? A.stop() : startPlay();
  $("mRew").onclick = () => { const was = A.playing; if (was) A.stop(); setHead2(null); glideTo(A.bars[S.range ? S.range.from : 0], true); if (was) startPlay(); };
  $("mSeek").oninput = e => { $("mPos").textContent = `Ô ${A.barNo(+e.target.value)} / ${A.barNo(nBars() - 1)}`; };
  $("mSeek").onchange = e => { goTo(+e.target.value); following = true; glideTo(A.bars[head]); };
  const SPEEDS = [.5, .75, 1, 1.25];
  $("mSpeed").onclick = () => { S.speed = SPEEDS[(SPEEDS.indexOf(S.speed) + 1) % SPEEDS.length]; speedChanged(); };
  function speedChanged() { A.syncTransport(); A.persist(); if (A.playing) { A.stop(); startPlay(); } }
  document.querySelectorAll("#speedSeg button").forEach(b => b.onclick = () => { S.speed = +b.dataset.sp; speedChanged(); });
  $("mLoop").onclick = () => { S.loop = S.loop ? 0 : -1; A.syncTransport(); A.persist(); toast(S.loop ? (S.range ? "Lặp lại đoạn đã chọn" : "Lặp lại cả bài") : "Tắt lặp lại"); };
  function syncBar() { $("mSpeed").textContent = Math.round(S.speed * 100) + "%"; $("loopN").hidden = !(S.loop > 1); $("mLoop").classList.toggle("on", !!S.loop); $("mLoop").setAttribute("aria-pressed", !!S.loop); }

  // ---------- the score glides along ----------
  // The line being played sits near the top of the desk, so the next lines are always in view below it.
  const desk = $("desk"); let following = true, touchedAt = 0, glide = 0, glideY = null;
  const back = el(`<button class="m-follow" hidden>${ICON.info}<span>Về chỗ đang phát</span></button>`); document.querySelector(".deskwrap").append(back);
  back.onclick = () => { following = true; back.hidden = true; if (head != null) glideTo(A.bars[head]); };
  const letGo = () => { cancelAnimationFrame(glide); glide = 0; glideY = null; touchedAt = performance.now(); if (A.playing) { following = false; back.hidden = false; } };
  let ty = 0, tx = 0;
  desk.addEventListener("touchstart", e => { ty = e.touches[0].clientY; tx = e.touches[0].clientX; }, { passive: true });
  desk.addEventListener("touchmove", e => { if (e.touches.length > 1 || Math.hypot(e.touches[0].clientY - ty, e.touches[0].clientX - tx) > 10) letGo(); }, { passive: true });
  desk.addEventListener("wheel", letGo, { passive: true });
  function targetFor(g) {
    const sys = g.closest("g.system") || g, r = sys.getBoundingClientRect(), d = desk.getBoundingClientRect(), h = desk.clientHeight;
    const lead = r.height > h * .6 ? Math.max(6, (h - r.height) / 2) : Math.min(h * .2, (h - r.height) / 2);
    const first = !sys.previousElementSibling?.closest("g.system") && sys === document.querySelector("#pages g.system");
    const y = first ? 0 : desk.scrollTop + r.top - d.top - lead;
    let x = desk.scrollLeft; const n = g.getBoundingClientRect(); // a zoomed page may be wider than the screen
    if (n.left < d.left + 24 || n.right > d.right - 48) x += n.left - d.left - desk.clientWidth * .2;
    const lim = (v, max) => Math.max(0, Math.min(max, v));
    return [lim(x, desk.scrollWidth - desk.clientWidth), lim(y, desk.scrollHeight - h)];
  }
  function glideTo(g, now) {
    if (!g) return; const [x1, y1] = targetFor(g), x0 = desk.scrollLeft, y0 = desk.scrollTop;
    if (glideY != null && Math.abs(glideY[1] - y1) < 3 && Math.abs(glideY[0] - x1) < 3) return; // already on its way there
    cancelAnimationFrame(glide); glide = 0; glideY = null;
    if (Math.abs(x1 - x0) < 2 && Math.abs(y1 - y0) < 2) return;
    if (now || reduced.matches) { desk.scrollTo(x1, y1); return; }
    const t0 = performance.now(), ms = 520; glideY = [x1, y1];
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / ms)), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; desk.scrollTo(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e); if (k < 1) glide = requestAnimationFrame(step); else glideY = null; };
    glide = requestAnimationFrame(step);
  }
  function follow(g) {
    if (!following && performance.now() - touchedAt > 6000) { following = true; back.hidden = true; }
    if (following) glideTo(g);
  }

  // pinch: preview with a transform, then reflow (screen view) or zoom (paper view)
  let pinch = null; const pages = $("pages"), dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  desk.addEventListener("touchstart", e => { if (e.touches.length === 2) pinch = { d: dist(e.touches), k: 1, x: (e.touches[0].clientX + e.touches[1].clientX) / 2, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 }; }, { passive: true });
  desk.addEventListener("touchmove", e => {
    if (!pinch || e.touches.length < 2) return; e.preventDefault();
    pinch.k = Math.min(3, Math.max(.4, dist(e.touches) / pinch.d));
    const r = pages.getBoundingClientRect(); pinch.o ||= `${pinch.x - r.left}px ${pinch.y - r.top}px`;
    pages.style.transformOrigin = pinch.o; pages.style.transform = `scale(${pinch.k})`;
  }, { passive: false });
  const endPinch = e => {
    if (!pinch || e.touches.length > 1) return; const p = pinch; pinch = null; pages.style.transform = pages.style.transformOrigin = "";
    if (Math.abs(p.k - 1) < .04) return;
    if (S.view === "page") { A.zoomTo(S.zoom * p.k, p.x, p.y); syncView(); } else { setScale(S.noteScale * p.k); toast(`Cỡ nốt ${Math.round(S.noteScale * 100)}%`); }
  };
  desk.addEventListener("touchend", endPinch); desk.addEventListener("touchcancel", endPinch);

  // ---------- editor and note keypad ----------
  const src = $("src"), side = document.querySelector(".side");
  const pad = el(`<div class="m-pad">
    <div class="m-strip" id="kDur"></div>
    <div class="m-notes" id="kNotes"></div>
    <div class="m-symrow"><button data-oct="-1" aria-label="Xuống một quãng tám">▼</button><output id="kOct" aria-label="Quãng tám"></output><button data-oct="1" aria-label="Lên một quãng tám">▲</button><div class="m-strip" id="kSym"></div></div></div>`);
  $("tab-edit").append(pad);
  const K = { dur: 1, dot: false, oct: 4, acc: "" };
  // small note pictures for the length keys: [beats, open head, stem, flags]
  const notePic = (open, stem, flags) => `<svg class="m-np" viewBox="0 0 20 28" aria-hidden="true"><ellipse cx="7" cy="22" rx="5" ry="3.6" transform="rotate(-20 7 22)" ${open ? 'fill="none" stroke="currentColor" stroke-width="2"' : 'fill="currentColor"'}/>${stem ? '<path d="M11.6 21V3" stroke="currentColor" stroke-width="1.7"/>' : ""}${[...Array(flags)].map((_, i) => `<path d="M11.6 ${3 + i * 5}c1 4 6 4 5 9" fill="none" stroke="currentColor" stroke-width="1.8"/>`).join("")}</svg>`;
  const DURS = [[4, "Nốt tròn", 1, 0, 0], [2, "Nốt trắng", 1, 1, 0], [1, "Nốt đen", 0, 1, 0], [.5, "Móc đơn", 0, 1, 1], [.25, "Móc kép", 0, 1, 2]];
  $("kDur").innerHTML = DURS.map(([v, n, o, s, f]) => `<button data-d="${v}" aria-label="${n}">${notePic(o, s, f)}</button>`).join("")
    + `<button data-dot aria-label="Chấm dôi">•</button><i></i><button data-acc="#" aria-label="Thăng">♯</button><button data-acc="b" aria-label="Giáng">♭</button><button data-acc="n" aria-label="Bình">♮</button>`;
  $("kNotes").innerHTML = "CDEFGAB".split("").map(n => `<button data-n="${n}"><b>${n}</b><small>${{ C: "Đô", D: "Rê", E: "Mi", F: "Fa", G: "Son", A: "La", B: "Si" }[n]}</small></button>`).join("")
    + `<button data-r aria-label="Dấu lặng"><b>R</b><small>Lặng</small></button><button data-bk aria-label="Xóa">${ICON.back}</button>`;
  // kinds: word = its own token, tail = sticks to the note before, join = links the note before and the next one, lead = sticks to the next note
  const SYMS = [["|", "word", "|", "Vạch nhịp"], ["//", "word", "//", "Xuống dòng"], ["-", "join", "nối đuôi"], ["~", "tail", "dấu nối"], ["_", "join", "chùm 3"], ["(", "lead", "( luyến"], [")", "tail", "luyến )"], ["|:", "word", "|:"], [":|", "word", ":|"], ["[1", "word", "[1"], ["[2", "word", "[2"], [".", "tail", "staccato"], [">", "tail", "nhấn"], ["=", "tail", "tenuto"], ["fer", "tail", "fermata"], ["tr", "tail", "trill"], ["'", "word", "lấy hơi"], ["@p", "word", "p"], ["@mf", "word", "mf"], ["@f", "word", "f"], ["%", "word", "% chép ô"]];
  $("kSym").innerHTML = `<button data-kbd aria-label="Bàn phím chữ">${ICON.kbd}</button>` + SYMS.map(([s, k, t, a]) => `<button data-s="${esc(s)}" data-k="${k}" aria-label="${esc(a || t)}">${esc(t)}</button>`).join("");
  function syncKeys() {
    pad.querySelectorAll("[data-d]").forEach(b => b.classList.toggle("on", +b.dataset.d === K.dur));
    pad.querySelector("[data-dot]").classList.toggle("on", K.dot);
    pad.querySelectorAll("[data-acc]").forEach(b => b.classList.toggle("on", b.dataset.acc === K.acc));
    $("kOct").textContent = K.oct;
  }
  // replace [a, b) of the source through the app's undo history, keeping the letter keyboard closed
  function put(a, b, str) { A.markCaret(); src.setRangeText(str, a, b, "end"); A.textChanged(); keepCaretVisible(); }
  // the browser only scrolls to the caret when typing on its own keyboard: find the caret line with a copy of the text
  const ghost = el('<div class="m-ghost" aria-hidden="true"></div>'); document.body.append(ghost);
  function keepCaretVisible() {
    if (document.activeElement !== src) src.focus({ preventScroll: true });
    const cs = getComputedStyle(src), lh = parseFloat(cs.lineHeight), mark = document.createElement("span"); mark.textContent = "\u200b";
    ghost.style.font = cs.font; ghost.style.width = src.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + "px";
    ghost.textContent = src.value.slice(0, src.selectionEnd); ghost.append(mark);
    const y = mark.offsetTop + parseFloat(cs.paddingTop);
    if (y < src.scrollTop + lh || y + 2 * lh > src.scrollTop + src.clientHeight) src.scrollTop = y - (src.clientHeight - lh) / 2;
  }
  const LEN = { w: 4, h: 2, q: 1, e: .5, s: .25 };
  const num = s => s ? parseFloat(s.replace(",", ".")) : null;
  // beats already typed in the bar that ends at the caret, or null when it holds something this simple count does not know
  function beats(text) {
    const bar = text.slice(text.lastIndexOf("|") + 1).replace(/^[ \t]*([A-Za-z]+[ \t]*=|#).*$/gm, "");
    if (/[_{%*]/.test(bar)) return null;
    let sum = 0;
    for (const w of bar.replace(/@text\s*"[^"]*"/g, "").split(/[\s-]+/)) {
      const m = w.match(/^\(*(\d*[.,]?\d+)?(?:([A-Ga-g])[#bn]*\d|R(w|h|q|e|s)?)/);
      if (m) sum += m[2] || !m[3] ? num(m[1]) ?? 1 : num(m[1]) ?? LEN[m[3]];
    }
    return sum;
  }
  // notes belong below the header lines, wherever the caret happens to be
  function leaveHeader() {
    const t = src.value, a = src.selectionStart, line = t.slice(t.lastIndexOf("\n", a - 1) + 1).split("\n")[0];
    if (/^[ \t]*[A-Za-z]+[ \t]*=/.test(line)) src.setSelectionRange(t.length, t.length);
  }
  function typeNote(name) {
    leaveHeader();
    const a = src.selectionStart, b = src.selectionEnd, t = src.value, before = t.slice(0, a), d = K.dur * (K.dot ? 1.5 : 1);
    const glue = !before || /[\s\-_({]$/.test(before) ? "" : " ";
    let s = `${glue}${d === 1 ? "" : d}${name === "R" ? "R" : name + K.acc + K.oct}`;
    // close the bar when it is full, if the caret is at the end of a line
    const rest = t.slice(b), tail = /^[ \t]*(\n|$)/.test(rest), cap = A.score ? A.score.time.beats * 4 / A.score.time.unit : 0, sum = tail && cap ? beats(before + s) : null;
    s += sum != null && Math.abs(sum - cap) < 1e-6 ? " | " : /^[ \t]/.test(rest) ? "" : " ";
    put(a, b, s); K.acc = ""; syncKeys();
  }
  function typeSym(s, kind) {
    leaveHeader();
    let a = src.selectionStart; const b = src.selectionEnd, t = src.value;
    if (kind === "tail" || kind === "join") while (a > 0 && /[ \t]/.test(t[a - 1])) a--;
    const pre = (kind === "word" || kind === "lead") && a > 0 && !/[\s({]$/.test(t.slice(0, a)) ? " " : "";
    const next = t.slice(b);
    put(a, b, pre + s + (kind === "join" || kind === "lead" || (kind === "tail" && /^[ \t]/.test(next)) ? "" : " "));
  }
  function backspace() {
    const a = src.selectionStart, b = src.selectionEnd, t = src.value;
    if (a !== b) return put(a, b, "");
    const m = t.slice(0, a).match(/(\n|[^\s\-_]+[ \t]*|[\-_]+[ \t]*|[ \t]+)$/); if (m) put(a - m[0].length, a, "");
  }
  pad.addEventListener("pointerdown", e => e.preventDefault()); pad.addEventListener("mousedown", e => e.preventDefault()); // the caret stays in the text
  pad.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
    if (d.d) K.dur = +d.d; else if ("dot" in d) K.dot = !K.dot; else if (d.acc) K.acc = K.acc === d.acc ? "" : d.acc; else if (d.oct) K.oct = Math.min(8, Math.max(1, K.oct + +d.oct));
    else if (d.n) return typeNote(d.n); else if ("r" in d) return typeNote("R"); else if ("bk" in d) return backspace(); else if (d.s) return typeSym(d.s, d.k); else if ("kbd" in d) return setLetters(true);
    syncKeys();
  });
  // letter keyboard of the device, for titles and rare symbols
  const lettersOff = el(`<button class="m-chip m-lettersoff" hidden>♪ Phím nốt nhạc</button>`); $("tab-edit").insertBefore(lettersOff, $("status"));
  lettersOff.onclick = () => setLetters(false);
  function setLetters(on) {
    pad.hidden = on; lettersOff.hidden = !on; src.inputMode = on ? "text" : "none";
    const p = src.selectionStart; src.blur(); if (on || editing) setTimeout(() => { src.focus({ preventScroll: true }); src.setSelectionRange(p, p); keepCaretVisible(); if (on) native?.showKeyboard(); }, 40);
  }
  let editing = false;
  function setEdit(on) {
    editing = on; root.classList.toggle("m-editing", on); $("mEdit").setAttribute("aria-pressed", on);
    $("mEdit").innerHTML = on ? `${ICON.done}<span>Xong</span>` : `${ICON.edit}<span>Soạn</span>`;
    if (!on && !A.playing) setHead2(null);
    if (on) { if (!src.selectionStart) src.setSelectionRange(src.value.length, src.value.length); setLetters(false); } else src.blur();
  }
  $("mEdit").onclick = () => setEdit(!editing);
  // the bar being edited is marked and kept in view
  function barAtCaret() { const p = src.selectionStart, ms = A.score ? A.score.measures : []; let i = ms.findIndex(m => m.srcEnd != null && m.srcEnd > p); if (i < 0) i = ms.length - 1; return i; }
  let caretT; document.addEventListener("selectionchange", () => { if (editing && document.activeElement === src) { clearTimeout(caretT); caretT = setTimeout(showCaretBar, 120); } });
  function showCaretBar() { if (!editing || A.playing) return; const i = barAtCaret(); if (i >= 0 && A.bars[i]) { setHead2(i); glideTo(A.bars[i]); } }

  // ---------- Android ----------
  const toB64 = async data => {
    const blob = data instanceof Blob ? data : new Blob([data]);
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  };
  const MIME = { pdf: "application/pdf", svg: "image/svg+xml", png: "image/png", musicxml: "application/vnd.recordare.musicxml+xml", mxl: "application/vnd.recordare.musicxml", mid: "audio/midi", zip: "application/zip", txt: "text/plain" };
  let saving = null;
  async function saveNative(name, data) {
    const mime = MIME[name.split(".").pop().toLowerCase()] || "application/octet-stream", b64 = await toB64(data);
    return new Promise(res => { saving?.(false); saving = res; native.save(name, mime, b64, exportTo === "share"); });
  }
  async function printScore() {
    try { toast("Đang chuẩn bị bản in…"); const b = await A.buildPdf(); native.print(A.baseName(), await toB64(b)); } catch (e) { toast("Không in được: " + e.message); }
  }

  // ---------- hooks called by app.js and by the Android shell ----------
  window.NFMobile = {
    rendered() { if (head != null && head >= nBars()) head = null; syncTitle(); syncPos(); if (editing) showCaretBar(); },
    laidOut() { drawHead(); glideY = null; if (head != null && (A.playing || editing)) glideTo(A.bars[head], true); },
    tapBar(i) { goTo(i); following = true; back.hidden = true; if (editing) caretToBar(i); },
    editBar(i) { A.stop(); setEdit(true); caretToBar(i); },
    rangeChanged() { if (S.range && head != null && (head < S.range.from || head > S.range.to)) head = null; drawHead(); syncPos(); },
    syncTransport: syncBar,
    atBar(i) { if (i !== head) setHead2(i); },
    playState(on) {
      $("mPlay").innerHTML = on ? ICON.pause : ICON.play; $("mPlay").setAttribute("aria-label", on ? "Tạm dừng" : "Phát"); $("mPlay").classList.toggle("on", on);
      root.classList.toggle("m-playing", on); native?.setPlaying(on);
      if (!on) back.hidden = true;
    },
    ended() { setHead2(null); },
    follow,
    ...(native ? { saveFile: saveNative } : {}),
    saved(ok, msg) { const r = saving; saving = null; if (msg) toast(msg); r?.(ok); },
    back() { // Android back button: true when something was closed
      if (!$("dlg").hidden) { $("dlgNo").click(); return true; }
      if (!$("ctx").hidden) { $("ctx").hidden = true; return true; }
      if (openName) { closeSheet(); return true; }
      if (editing) { setEdit(false); return true; }
      return false;
    },
    background() { if (A.playing) A.stop(); A.persist(); }
  };
  function caretToBar(i) {
    const ms = A.score.measures; let j = i; while (j < ms.length && ms[j].srcEnd == null) j++;
    const end = ms[j] ? ms[j].srcEnd : src.value.length, t = src.value.slice(0, end).replace(/[ \t]*[|:\]]*[ \t]*$/, "");
    src.focus({ preventScroll: true }); src.setSelectionRange(t.length, t.length); keepCaretVisible();
  }
  function syncTitle() { const m = A.score && A.score.meta; top.querySelector("b").textContent = (m && m.title) || S.name || "Bài chưa đặt tên"; top.querySelector("small").textContent = A.score ? `${A.score.key.label} · ${A.score.time.beats}/${A.score.time.unit} · ♩ = ${A.score.tempo || S.bpm}` : ""; }

  // first start on a tablet: larger notes, it is read from further away
  if (!localStorage.getItem("nf-touch")) { try { localStorage.setItem("nf-touch", "1"); } catch (e) {} if (Math.min(screen.width, screen.height) >= 600) S.noteScale = 1.3; }

  syncKeys(); syncBar(); syncTitle(); syncPos(); syncView(); setLetters(false); A.zoomToFit();
}
