/* Review: the picture, the notes as text and the engraved score side by side, with one selection shared by all three. */
(function () {
  "use strict";
  const UI = window.NFUI, N = window.NFScan, { t, el, esc, icon } = UI, R = N.R, I = N.I, S = () => window.NoteFlowScore, A = () => window.NFApp;
  let root = null, img = null, map = null, final = null, engraveT = 0, range = false, wide = false;
  const LETTERS = "CDEFGAB", SIGN = { 1: "♯", "-1": "♭", 0: "♮", 2: "𝄪", "-2": "♭♭" }, TYPES = [["whole", 1, 0, 0], ["half", 1, 1, 0], ["quarter", 0, 1, 0], ["eighth", 0, 1, 1], ["16th", 0, 1, 2], ["32nd", 0, 1, 3]];
  const typeName = k => ({ whole: t("tròn", "whole"), half: t("trắng", "half"), quarter: t("đen", "quarter"), eighth: t("móc đơn", "eighth"), "16th": t("móc kép", "16th"), "32nd": t("móc ba", "32nd") })[k] || k;
  const pic = (open, stem, flags) => `<svg class="nf-np" viewBox="0 0 20 28" aria-hidden="true"><ellipse cx="7" cy="22" rx="5" ry="3.6" transform="rotate(-20 7 22)" ${open ? 'fill="none" stroke="currentColor" stroke-width="2"' : 'fill="currentColor"'}/>${stem ? '<path d="M11.6 21V3" stroke="currentColor" stroke-width="1.6" fill="none"/>' : ""}${Array.from({ length: flags }, (x, i) => `<path d="M11.6 ${3 + i * 5}c1 4 6 4 5 9-1-3-4-3-5-4z" fill="currentColor"/>`).join("")}</svg>`;
  const score = () => R.score, byId = id => score().events.find(e => e.id === id), sel = () => R.sel && byId(R.sel), bar = i => i + (score().measures[0] && isPickup() ? 0 : 1);
  function isPickup() { return R.issues.some(x => x.code === "pickup"); }
  const cls = e => e.status === "confirmed" || e.status === "edited" ? "ok" : e.status === "unresolved" ? "err" : e.status === "uncertain" ? "warn" : "auto";

  // ---------- words ----------
  const WHY = { head: ["đầu nốt", "note head"], pitch: ["cao độ", "pitch"], dots: ["chấm dôi", "dots"], duration: ["trường độ", "length"], accidental: ["dấu hóa", "accidental"], chord: ["có nhiều nốt chồng nhau, chỉ giữ nốt trên", "stacked notes, only the top one is kept"], rest: ["dấu lặng", "rest"], tuplet: ["nhóm liên ba", "tuplet"], multirest: ["số ô nhịp lặng ghi trên thanh ngang", "number of bars of rest"] };
  const why = l => (l || []).map(k => WHY[k] ? t(...WHY[k]) : k).join(", ");
  function words(x) {
    const d = x.data || {}, m = x.measure != null ? t(`Ô ${bar(x.measure)}: `, `Bar ${bar(x.measure)}: `) : "";
    const M = { "key-unresolved": ["Chưa xác nhận hóa biểu", "The key is not confirmed"], "time-unresolved": ["Chưa xác nhận nhịp", "The metre is not confirmed"], "no-tempo": ["Chưa có tempo", "No tempo"], clef: ["Khóa này chưa được hỗ trợ", "This clef is not supported"], "empty-bar": ["không có nốt nào", "has no notes"], "bar-long": [`thừa phách: có ${d.has}, cần ${d.needs}`, `too long: ${d.has} beats, needs ${d.needs}`], "bar-short": [`thiếu phách: có ${d.has}, cần ${d.needs}`, `too short: ${d.has} beats, needs ${d.needs}`], pickup: ["nhịp lấy đà", "pickup bar"], "pickup-end": ["ô cuối bù cho nhịp lấy đà", "the last bar completes the pickup"], "bar-split": [`ô bị chia bởi dấu lặp: có ${d.has}/${d.needs} phách`, `divided by a repeat: ${d.has} of ${d.needs} beats`],
      unresolved: ["không đọc được nốt này", "this note could not be read"], uncertain: [`chưa chắc: ${why(d.reasons)}`, `uncertain: ${why(d.reasons)}`], duration: ["trường độ không hợp lệ", "invalid length"], pitch: ["thiếu cao độ", "no pitch"], accidental: ["dấu hóa không hợp lệ", "invalid accidental"], range: [`${d.note} ngoài âm vực ${d.range}`, `${d.note} is outside ${d.range}`], tie: ["dấu nối không dẫn tới nốt cùng cao độ", "the tie does not lead to an equal note"], slur: ["dấu luyến không có đầu", "a slur without a start"], "slur-open": ["Có dấu luyến chưa đóng", "A slur is never closed"], tuplet: ["nhóm liên ba thiếu nốt", "the tuplet is not complete"] };
    if (x.code === "notice") { const k = d.code; const Q = { chord: ["nhiều nốt chồng nhau, chỉ giữ nốt trên cùng", "stacked notes, only the top one is kept"], arc: ["có nét cong nhưng không rõ nối tới đâu, đã bỏ qua", "an arc without a clear end was left out"], barline: ["vạch nhịp không rõ", "the bar line is not clear"], "bass-staff": ["Bỏ qua một khuông khóa Fa", "A bass clef staff was skipped"], "time-partial": ["có số chỉ nhịp nhưng không đọc trọn", "part of a time signature could not be read"], "no-clef": ["Không thấy khóa Sol, đang đọc như khóa Sol", "No treble clef found, read as treble clef"] }[k]; return m + (Q ? t(...Q) : d.text || k); }
    const w = M[x.code]; return m + (w ? t(...w) : x.code);
  }

  // ---------- frame ----------
  function render() {
    root = N.root; R.shown = null; const P = N.project, hasPic = P.pages.some(p => p.result); wide = root.clientWidth >= 1000; const tabs = [hasPic ? ["image", t("Ảnh", "Picture")] : null, ["text", t("Ký tự", "Text")], ["score", t("Bản nhạc", "Score")], ["issues", t("Lỗi", "Issues")]].filter(Boolean); if (!tabs.some(x => x[0] === R.tab)) R.tab = "text";
    root.innerHTML = N.head(P.name, `<button class="nf-ib" data-r="undo" aria-label="${t("Hoàn tác", "Undo")}" title="${t("Hoàn tác (Ctrl+Z)", "Undo (Ctrl+Z)")}">${I.undo}</button><button class="nf-ib" data-r="redo" aria-label="${t("Làm lại", "Redo")}" title="${t("Làm lại (Ctrl+Y)", "Redo (Ctrl+Y)")}">${I.redoA}</button>`, hasPic ? `<button class="nf-hide" data-r="pages">${t("Các trang", "Pages")}</button>` : "", `<button class="nf-ib" data-r="menu" aria-label="${t("Thêm", "More")}">${I.more}</button>`, `<button class="main" data-r="finish">${t("Đưa vào Soạn", "Open in editor")}</button>`)
      + `<div class="nf-tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-tab="${k}">${n}${k === "issues" ? " <em></em>" : ""}</button>`).join("")}</div>
      <div class="nf-review${hasPic ? "" : " nopic"}">${hasPic ? `<section class="nf-pane" data-p="image"><div class="nf-stage"></div><div class="nf-pager"></div></section><div class="nf-split" data-s="a" tabindex="0" role="separator" aria-label="${t("Đổi độ rộng", "Resize")}"></div>` : ""}
      <div class="nf-mid"><section class="nf-pane" data-p="text"><div class="nf-text"></div></section><section class="nf-pane" data-p="issues"><div class="nf-issues"></div></section></div><div class="nf-split" data-s="b" tabindex="0" role="separator" aria-label="${t("Đổi độ rộng", "Resize")}"></div>
      <section class="nf-pane" data-p="score"><div class="nf-score"></div></section></div><footer class="nf-edit"><div class="nf-now" aria-live="polite"></div><div class="nf-keys"></div></footer>`;
    root.querySelectorAll("[data-a=home]").forEach(b => b.onclick = N.leave); root.querySelectorAll("[data-r]").forEach(b => b.onclick = () => action(b.dataset.r)); root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => tab(b.dataset.tab));
    keys(); splitters(); img = null; if (hasPic) { img = N.panZoom(root.querySelector(".nf-stage")); picture(); } tab(R.tab); refresh();
  }
  function tab(k) { R.tab = k; root.querySelectorAll("[data-tab]").forEach(b => { b.classList.toggle("on", b.dataset.tab === k); b.setAttribute("aria-selected", b.dataset.tab === k); }); root.querySelector(".nf-review").dataset.tab = k; if (k === "image" && img && !img.fresh) picture(); if (k === "score") engrave(); setTimeout(reveal, 30); }
  function splitters() {
    const box = root.querySelector(".nf-review"), W = N.R.widths = N.R.widths || JSON.parse(localStorage.getItem("nf-review-w") || "null") || [42, 24], put = () => { box.style.setProperty("--a", W[0] + "%"); box.style.setProperty("--b", W[1] + "%"); try { localStorage.setItem("nf-review-w", JSON.stringify(W)); } catch (e) {} }; put();
    const move = (k, d) => { const i = k === "a" ? 0 : 1; W[i] = Math.max(16, Math.min(80 - W[1 - i], W[i] + d)); put(); };
    root.querySelectorAll(".nf-split").forEach(s => { s.onpointerdown = e => { s.setPointerCapture(e.pointerId); let x = e.clientX; s.onpointermove = m => { move(s.dataset.s, (m.clientX - x) / box.clientWidth * 100); x = m.clientX; }; }; s.onlostpointercapture = () => { s.onpointermove = null; picture(); engrave(); }; s.onkeydown = e => { const d = { ArrowLeft: -2, ArrowRight: 2 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); move(s.dataset.s, d); } }; });
  }

  // ---------- picture ----------
  let token = 0;
  async function picture() {
    if (!img) return; const P = N.project, list = P.pages.map((p, i) => i).filter(i => P.pages[i].result && P.pages[i].result.staves.length); if (!list.length) return; if (!list.includes(R.page)) R.page = list[0];
    const my = ++token, pg = P.pages[R.page], u = await N.urlOf(pg, "fix"); if (my !== token || !img.box.isConnected || !img.box.clientWidth) { if (img) img.fresh = false; return; }
    root.querySelector(".nf-pager").innerHTML = list.length > 1 ? `<button data-g="-1" class="nf-ib" aria-label="${t("Trang trước", "Previous page")}">${I.left}</button><span>${t("Trang", "Page")} ${R.page + 1}/${P.pages.length}</span><button data-g="1" class="nf-ib" aria-label="${t("Trang sau", "Next page")}">${I.right}</button>` : ""; root.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { const k = list.indexOf(R.page) + +b.dataset.g; if (list[k] != null) { R.page = list[k]; picture(); } });
    const im = new Image(); im.onload = () => { if (my !== token) return; const r = pg.result, w = 1200, h = 1200 * r.height / r.width; img.set(im, w, h, "width"); img.fresh = true; overlay(w, h); reveal(); }; im.src = u;
  }
  function overlay(w, h) {
    if (!img) return; const old = img.inner.querySelector("svg"); if (old) old.remove(); if (w) { overlay.w = w; overlay.h = h; } w = overlay.w; h = overlay.h; if (!w) return;
    const s = score(), box = (b, c, d) => `<rect class="${c}" ${d} x="${(b[0] * w).toFixed(1)}" y="${(b[1] * h).toFixed(1)}" width="${(b[2] * w).toFixed(1)}" height="${(b[3] * h).toFixed(1)}" rx="2"/>`; let o = "";
    s.measures.forEach((m, i) => { if (m.bbox && m.page === R.page) { const st = window.NoteFlowValidator.barStatus(s, i, R.issues); o += box(m.bbox, `nf-bar-${st}`, `data-bar="${i}"`); } });
    for (const e of s.events) if (e.bbox && e.page === R.page) { const [x, y, a, b] = e.bbox; o += box([x - a * .1, y - b * .15, a * 1.2, b * 1.3], `nf-ev ${cls(e)}${R.sel === e.id || inRange(e.id) ? " sel" : ""}`, `data-id="${e.id}"`); }
    const v = document.createElementNS("http://www.w3.org/2000/svg", "svg"); v.setAttribute("viewBox", `0 0 ${w} ${h}`); v.setAttribute("class", "nf-over"); v.innerHTML = o; img.inner.append(v);
    v.onclick = e => { const g = e.target.closest("[data-id]"); if (g) return select(g.dataset.id, e.shiftKey); // small targets: take the nearest note within a finger's reach
      const r = v.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, k = 26 / r.width; let best = null; for (const n of s.events) if (n.bbox && n.page === R.page) { const d = Math.hypot(n.bbox[0] + n.bbox[2] / 2 - x, (n.bbox[1] + n.bbox[3] / 2 - y) * r.height / r.width); if (d < k && (!best || d < best[0])) best = [d, n.id]; } if (best) select(best[1], e.shiftKey); };
  }

  // ---------- text ----------
  function text() {
    final = N.finalScore(); map = S().toNoteFlow(final); const box = root.querySelector(".nf-text"), s = score(), first = map.bars.length ? map.bars[0][0] : 0;
    const headLines = map.text.slice(0, map.text.indexOf("\n\n")); let o = `<pre class="nf-headlines">${esc(headLines)}</pre>`;
    s.measures.forEach((m, i) => { const st = window.NoteFlowValidator.barStatus(s, i, R.issues), ev = S().eventsOf(s, i); o += `<div class="nf-tb ${st}" data-bar="${i}"><button class="nf-no" data-barno="${i}">${bar(i)}</button><div>${m.repeatStart ? "<i>|:</i>" : ""}${m.volta ? `<i>[${m.volta}</i>` : ""}${m.key ? `<i>${esc(S().keyText(final.measures[i].key || m.key))}</i>` : ""}${m.time ? `<i>${esc(S().timeText(m.time))}</i>` : ""}${ev.map(e => { const p = map.spans[e.id]; return `<button class="nf-tk ${cls(e)}${R.sel === e.id || inRange(e.id) ? " sel" : ""}" data-id="${e.id}">${esc(p ? map.text.slice(p[0], p[1]) : "?")}</button>${e.breath ? "<i>'</i>" : ""}`; }).join("")}${m.repeatEnd ? "<i>:|</i>" : m.double ? "<i>||</i>" : ""}</div></div>`; });
    box.innerHTML = o; box.onclick = e => { const b = e.target.closest("[data-id]"); if (b) select(b.dataset.id, e.shiftKey); else { const n = e.target.closest("[data-barno]"); if (n) barDialog(+n.dataset.barno); } };
  }

  // ---------- engraved ----------
  function engrave(ms = 180) {
    clearTimeout(engraveT); engraveT = setTimeout(() => {
      const box = root && root.querySelector(".nf-score"); if (!box || !box.clientWidth || !map) return; if (R.shown === map.text + box.clientWidth) return; if (!window.verovio || !A().ready) { engrave(500); return; }
      try {
        const C = window.NoteFlowCore, p = C.parse(map.text), xml = C.toMusicXML(p); R.tk = R.tk || new window.verovio.toolkit(); const w = Math.max(300, box.clientWidth - 16), k = UI.mobile ? 2.2 : 2;
        R.tk.setOptions({ pageWidth: Math.round(w * k), pageHeight: 60000, adjustPageHeight: true, breaks: "auto", header: "none", footer: "none", svgViewBox: true, svgHtml5: true, pageMarginLeft: 30, pageMarginRight: 30, pageMarginTop: 40, pageMarginBottom: 40, scale: 100, font: "Leipzig" }); if (!R.tk.loadData(xml)) return; box.innerHTML = R.tk.renderToSVG(1);
        // engraved notes come in the order of the parsed pieces; the pieces know their place in the text, the text knows its event
        const start = new Map(Object.entries(map.spans).map(([id, q]) => [q[0], id])), sorted = [...start.keys()].sort((a, b) => a - b), idAt = v => { let r = null; for (const q of sorted) { if (q <= v) r = q; else break; } return start.get(r); }, pieces = p.measures.flatMap(m => m.pieces), nodes = [...box.querySelectorAll("g.note, g.rest, g.mRest")];
        if (pieces.length === nodes.length) nodes.forEach((n, i) => { const id = pieces[i].src ? idAt(pieces[i].src[0]) : null; if (id) n.setAttribute("data-ev", id); }); R.shown = map.text + box.clientWidth; paint();
        box.onclick = e => { const g = e.target.closest("[data-ev]"); if (g) return select(g.dataset.ev, e.shiftKey); let b = null; for (const n of nodes) { const r = n.getBoundingClientRect(), d = Math.hypot((r.left + r.right) / 2 - e.clientX, (r.top + r.bottom) / 2 - e.clientY); if (d < 34 && (!b || d < b[0])) b = [d, n.dataset.ev]; } if (b && b[1]) select(b[1], e.shiftKey); };
      } catch (e) { box.innerHTML = `<p class="nf-hint">${esc(e.message)}</p>`; }
    }, ms);
  }
  function paint() { const box = root.querySelector(".nf-score"); box.querySelectorAll("[data-ev]").forEach(n => { const e = byId(n.dataset.ev); n.setAttribute("data-st", e ? cls(e) : ""); n.toggleAttribute("data-sel", R.sel === n.dataset.ev || inRange(n.dataset.ev)); }); }

  // ---------- selection ----------
  function inRange(id) { if (!R.sel2) return false; const l = score().events, a = l.findIndex(e => e.id === R.sel), b = l.findIndex(e => e.id === R.sel2), i = l.findIndex(e => e.id === id); return i >= Math.min(a, b) && i <= Math.max(a, b); }
  const chosen = () => R.sel2 ? score().events.filter(e => inRange(e.id)).map(e => e.id) : R.sel ? [R.sel] : [];
  function select(id, extend) { if ((extend || range) && R.sel && id !== R.sel) R.sel2 = id; else { R.sel = id; R.sel2 = null; } const e = sel(); if (e && e.page != null && e.page !== R.page && img) { R.page = e.page; picture(); } mark(); reveal(); }
  function mark() { root.querySelectorAll(".nf-tk,.nf-ev").forEach(b => b.classList.toggle("sel", b.dataset.id === R.sel || inRange(b.dataset.id))); paint(); now(); }
  function reveal() {
    const e = sel(); if (!e || !root.isConnected) return; const near = (n, box) => { if (!n || !box || !box.clientHeight) return; const a = n.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.top < b.top + 30 || a.bottom > b.bottom - 30) box.scrollTop += (a.top + a.bottom) / 2 - (b.top + b.bottom) / 2; };
    near(root.querySelector(`.nf-tk[data-id="${e.id}"]`), root.querySelector(".nf-text")); near(root.querySelector(`.nf-score [data-ev="${e.id}"]`), root.querySelector(".nf-score"));
    if (img && e.bbox && e.page === R.page && overlay.w) img.reveal(e.bbox[0] * overlay.w, e.bbox[1] * overlay.h, e.bbox[2] * overlay.w, e.bbox[3] * overlay.h);
  }
  function step(d) { const l = score().events, i = l.findIndex(e => e.id === R.sel), n = l[Math.max(0, Math.min(l.length - 1, i < 0 ? 0 : i + d))]; if (n) select(n.id); }
  function nextIssue(back) {
    const l = score().events, order = x => x.event ? l.findIndex(e => e.id === x.event) : x.measure != null ? l.findIndex(e => e.measure === x.measure) - .5 : -1, list = R.issues.filter(x => x.level !== "info").sort((a, b) => order(a) - order(b)), here = l.findIndex(e => e.id === R.sel); if (!list.length) { N.say(t("Không còn chỗ nào cần xem", "Nothing left to check")); return; }
    const n = list.find(x => order(x) > here) || list[0]; goIssue(n);
  }
  function goIssue(x) { const id = x.event || (x.measure != null && (score().events.find(e => e.measure === x.measure) || {}).id); if (id) select(id); else if (/key|time/.test(x.code)) action("pitch"); else now(words(x)); if (id && !x.event) now(words(x)); }

  // ---------- editing ----------
  function edit(name, ...args) { let r; try { r = window.NoteFlowReview.apply(score(), name, ...args); } catch (e) { console.warn(e); return; } R.past.push(JSON.stringify(R.score)); if (R.past.length > (UI.lowMemory() ? 20 : 60)) R.past.shift(); R.future = []; R.score = r.score; if (typeof r.result === "string") { R.sel = r.result; R.sel2 = null; } if (!sel()) R.sel = null; N.changed(); refresh(); if (R.tab === "image" || wide) reveal(); }
  function travel(a, b) { if (!a.length) return; b.push(JSON.stringify(R.score)); R.score = JSON.parse(a.pop()); if (!sel()) R.sel = R.sel2 = null; N.changed(); refresh(); }
  function refresh() { R.issues = window.NoteFlowValidator.validate(N.finalScore()); text(); overlay(); issues(); engrave(); now(); const q = k => root.querySelector(`[data-r=${k}]`); q("undo").disabled = !R.past.length; q("redo").disabled = !R.future.length; }
  function issues() {
    const l = R.issues, bad = l.filter(x => x.level !== "info"), box = root.querySelector(".nf-issues"), em = root.querySelector("[data-tab=issues] em"), s = score(), c = { ok: 0, warn: 0, auto: 0, err: 0 }; for (const e of s.events) c[cls(e)]++; em.textContent = bad.length || "";
    box.innerHTML = `<div class="nf-sum"><b>${bad.length ? t(`${bad.length} chỗ cần xem`, `${bad.length} to check`) : t("Không có lỗi", "No issues")}</b><small>${t(`${s.measures.length} ô nhịp, ${s.events.length} nốt và lặng: ${c.ok} đã xác nhận, ${c.warn + c.err} chưa chắc`, `${s.measures.length} bars, ${s.events.length} notes and rests: ${c.ok} confirmed, ${c.warn + c.err} uncertain`)}</small></div>` + l.map((x, i) => `<button class="nf-issue ${x.level}" data-n="${i}">${esc(words(x))}</button>`).join("");
    box.onclick = e => { const b = e.target.closest("[data-n]"); if (b) { goIssue(l[+b.dataset.n]); if (!wide && UI.mobile && N.project.pages.length) tab("image"); } };
  }
  function now(msg) {
    const e = sel(), box = root.querySelector(".nf-now"); if (msg) { box.innerHTML = `<span>${esc(msg)}</span>`; return; } if (!e) { box.innerHTML = `<span class="nf-hint">${t("Chọn một nốt trên ảnh, trong chữ hoặc trên bản nhạc", "Select a note in the picture, the text or the score")}</span>`; keyState(); return; }
    const f = final && final.events.find(x => x.id === e.id), conf = e.confidence == null || cls(e) === "ok" ? "" : ` · ${t("bộ đọc chắc", "reader is")} ${Math.round(e.confidence * 100)}%${t("", " sure")}`, nm = x => x.step + ({ 1: "♯", "-1": "♭", 2: "𝄪", "-2": "♭♭" }[x.alter] || "") + x.octave;
    box.innerHTML = `<i class="nf-dot ${cls(e)}"></i><b>${e.kind === "rest" ? t("Lặng", "Rest") : esc(nm(e))}</b><span>${f && e.kind === "note" && nm(f) !== nm(e) ? "→ sax " + esc(nm(f)) + " · " : ""}${typeName(e.type)}${e.dots ? " " + t("chấm", "dotted") : ""} · ${t("ô", "bar")} ${bar(e.measure)}${e.reasons && e.reasons.length ? ` · ${t("chưa chắc", "uncertain")}: ${esc(why(e.reasons))}` : ""}${conf}</span>${R.sel2 ? `<span>${chosen().length} ${t("nốt được chọn", "selected")}</span>` : ""}`; keyState();
  }
  function keys() {
    const b = (k, h, n, c = "") => `<button data-k="${k}" title="${esc(n)}" aria-label="${esc(n)}" class="${c}">${h}</button>`, box = root.querySelector(".nf-keys");
    box.innerHTML = `<div>${b("prev", I.left, t("Nốt trước (←)", "Previous (←)"))}${b("nextN", I.right, t("Nốt sau (→)", "Next (→)"))}${b("up", I.up, t("Lên một bậc (↑)", "Up a step (↑)"))}${b("down", I.down, t("Xuống một bậc (↓)", "Down a step (↓)"))}${b("octUp", "8↑", t("Lên quãng tám (Shift+↑)", "Up an octave (Shift+↑)"))}${b("octDown", "8↓", t("Xuống quãng tám (Shift+↓)", "Down an octave (Shift+↓)"))}${b("a1", "♯", t("Thăng (+)", "Sharp (+)"))}${b("a-1", "♭", t("Giáng (-)", "Flat (-)"))}${b("a0", "♮", t("Bình (=)", "Natural (=)"))}</div>
      <div>${TYPES.map(([k, o, s, f], i) => b("t" + k, pic(o, s, f), typeName(k) + ` (${i + 1})`)).join("")}${b("dot", "•", t("Chấm dôi (.)", "Dot (.)"))}${b("rest", "R", t("Đổi nốt / dấu lặng (R)", "Note or rest (R)"))}</div>
      <div>${b("add", I.plus + "♪", t("Thêm nốt phía sau (N)", "Add a note after (N)"))}${b("addR", I.plus + "R", t("Thêm dấu lặng phía sau", "Add a rest after"))}${b("del", I.trash, t("Xóa (Delete)", "Delete (Delete)"))}${b("range", "⇤⇥", t("Chọn nhiều nốt (Shift+bấm)", "Select several (Shift+click)"))}${b("tup", "3", t("Liên ba", "Triplet"))}${b("tie", "⁀", t("Dấu nối", "Tie"))}${b("slur", "( )", t("Dấu luyến cho đoạn đã chọn", "Slur over the selection"))}${b("art", "&gt; .", t("Ký hiệu thể hiện", "Articulation"))}${b("bar", "|", t("Vạch nhịp và ô nhịp", "Bar line and bar"))}</div>
      <div class="nf-go">${b("ok", I.check, t("Xác nhận nốt (Enter)", "Confirm the note (Enter)"))}${b("okBar", I.check + "<small>" + t("cả ô", "bar") + "</small>", t("Xác nhận cả ô nhịp (Shift+Enter)", "Confirm the bar (Shift+Enter)"))}${b("issue", I.next + "<small>" + t("chỗ kế", "next") + "</small>", t("Chỗ cần xem kế tiếp (F8)", "Next thing to check (F8)"), "main")}</div>`;
    box.onclick = e => { const x = e.target.closest("[data-k]"); if (x) key(x.dataset.k); };
  }
  function keyState() { const e = sel(), l = chosen(); root.querySelectorAll(".nf-keys [data-k]").forEach(b => { const k = b.dataset.k; b.disabled = !e && !/^(prev|nextN|issue|range)$/.test(k) || (e && e.kind === "rest" && /^(up|down|oct|a-?\d|tie)/.test(k)) || (k === "slur" && l.length < 2); b.classList.toggle("on", !!e && (k === "t" + e.type || (k === "dot" && e.dots > 0) || (k === "rest" && e.kind === "rest") || (k === "tup" && !!e.tuplet) || (k === "tie" && e.tieStart) || (e.kind === "note" && e.accidental != null && k === "a" + e.accidental)) || (k === "range" && range)); }); }
  async function key(k) {
    const e = sel(), l = chosen(); if (k === "prev") return step(-1); if (k === "nextN") return step(1); if (k === "issue") return nextIssue(); if (k === "range") { range = !range; if (range) N.say(t("Bấm vào nốt cuối của đoạn", "Tap the last note")); return keyState(); } if (!e) return;
    if (k === "up") edit("move", e.id, 1); else if (k === "down") edit("move", e.id, -1); else if (k === "octUp") edit("move", e.id, 7); else if (k === "octDown") edit("move", e.id, -7);
    else if (/^a-?\d/.test(k)) { const v = +k.slice(1); edit("pitch", e.id, { accidental: e.accidental === v ? null : v }); } else if (k[0] === "t" && TYPES.some(x => x[0] === k.slice(1))) edit("length", e.id, { type: k.slice(1) }); else if (k === "dot") edit("length", e.id, { dots: e.dots ? 0 : 1 });
    else if (k === "rest") edit("rest", e.id); else if (k === "add") edit("insert", { after: e.id }); else if (k === "addR") edit("insert", { after: e.id, kind: "rest" }); else if (k === "del") edit("remove", e.id); else if (k === "tie") edit("tie", e.id);
    else if (k === "tup") { let ids = l; if (ids.length === 1 && !e.tuplet) { const a = score().events, i = a.indexOf(e); ids = a.slice(i, i + 3).filter(x => x.measure === e.measure).map(x => x.id); } edit("tuplet", ids, ids.length === 2 ? 3 : ids.length); range = false; } else if (k === "slur") { edit("slur", R.sel, R.sel2); range = false; }
    else if (k === "ok") { edit("confirm", e.id); step(1); } else if (k === "okBar") { const m = e.measure; edit("confirmBar", m); const n = score().events.find(x => x.measure > m); if (n) select(n.id); } else if (k === "bar") barDialog(e.measure, e.id);
    else if (k === "art") { const L = [["staccato", "."], ["accent", ">"], ["tenuto", "–"], ["marcato", "^"], ["fermata", "𝄐"], ["trill", "tr"]], r = await UI.dialog(t("Ký hiệu thể hiện", "Articulation"), `<div class="nf-chips">${L.map(([k, h]) => `<button data-v="${k}" class="${e.articulation.includes(k) ? "on" : ""}">${h} <small>${k}</small></button>`).join("")}<button data-v="breath" class="${e.breath ? "on" : ""}">' <small>${t("lấy hơi", "breath")}</small></button></div>`, [[t("Đóng", "Close"), null]].concat([])); return r; }
  }
  document.addEventListener("click", e => { const b = e.target.closest(".nf-chips [data-v]"); if (!b || !sel()) return; b.dataset.v === "breath" ? edit("breath", R.sel) : edit("articulation", R.sel, b.dataset.v); b.classList.toggle("on"); });
  async function barDialog(i, id) {
    const s = score(), m = s.measures[i], c = S().contextAt(s, i), opt = (l, v) => l.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? "selected" : ""}>${b}</option>`).join("");
    const box = el(`<div><div class="nf-grid2"><label class="nf-f">${t("Hóa biểu từ ô này", "Key from this bar")}<select name="key">${opt([["", t("Không đổi", "No change")], ...N.KEYS.map(f => [f, N.keyName(f)])], i === 0 ? c.key.fifths : m.key ? m.key.fifths : "")}</select></label><label class="nf-f">${t("Nhịp từ ô này", "Metre from this bar")}<select name="time">${opt([["", t("Không đổi", "No change")], ...[...new Set([...N.TIMES, S().timeText(c.time)])].map(v => [v, v])], i === 0 ? S().timeText(c.time) : m.time ? S().timeText(m.time) : "")}</select></label>
      <label class="nf-f">${t("Ngoặc kết", "Ending")}<select name="volta">${opt([["", t("Không", "None")], ["1", "1."], ["2", "2."]], m.volta ? m.volta[0] : "")}</select></label></div>
      <label class="nf-check"><input type="checkbox" name="rs" ${m.repeatStart ? "checked" : ""}> ${t("Bắt đầu lặp |:", "Repeat starts |:")}</label><label class="nf-check"><input type="checkbox" name="re" ${m.repeatEnd ? "checked" : ""}> ${t("Kết thúc lặp :|", "Repeat ends :|")}</label><label class="nf-check"><input type="checkbox" name="db" ${m.double ? "checked" : ""}> ${t("Vạch kép ||", "Double bar ||")}</label>
      <div class="nf-row"><button data-x="split" ${id ? "" : "disabled"}>${t("Thêm vạch nhịp sau nốt đang chọn", "Bar line after the selected note")}</button><button data-x="join" ${i < s.measures.length - 1 ? "" : "disabled"}>${t("Bỏ vạch nhịp cuối ô (nhập với ô sau)", "Join with the next bar")}</button><button data-x="del">${t("Xóa ô nhịp", "Delete the bar")}</button></div></div>`);
    box.onclick = e => { const b = e.target.closest("[data-x]"); if (!b) return; UI.dialog.open(null); if (b.dataset.x === "split") edit("split", id); else if (b.dataset.x === "join") edit("join", i); else edit("removeBar", i); };
    const r = await UI.dialog(t(`Ô nhịp ${bar(i)}`, `Bar ${bar(i)}`), box, [[t("Hủy", "Cancel"), null], [t("Áp dụng", "Apply"), b => { const q = n => b.querySelector(`[name=${n}]`); return { key: q("key").value, time: q("time").value, volta: q("volta").value, rs: q("rs").checked, re: q("re").checked, db: q("db").checked }; }, 1]], { wide: true }); if (!r) return;
    const keep = R.past.length; edit("bar", i, { repeatStart: r.rs, repeatEnd: r.re ? m.repeatEnd || 2 : 0, double: r.db, volta: r.volta ? [+r.volta] : null });
    if (r.key !== "") { if (+r.key !== c.key.fifths || i === 0) edit("key", i, +r.key); } else if (m.key) edit("clearChange", i, "key"); if (r.time !== "") { if (r.time !== S().timeText(c.time) || (m.time && i)) edit("time", i, ...N.timeOf(r.time)); } else if (m.time) edit("clearChange", i, "time"); R.past.length = Math.min(R.past.length, keep + 1);
  }

  // ---------- leaving review ----------
  async function basic(k) {
    if (k === "undo") return travel(R.past, R.future); if (k === "redo") return travel(R.future, R.past); if (k === "pages") return N.toPages(); if (k === "pitch") { if (await N.askPitch()) { R.shown = null; refresh(); } return; }
    if (k === "finish") { const bad = R.issues.filter(x => x.level === "error").length; if (bad && !(await N.sure(t("Vẫn còn lỗi", "There are still errors"), t(`Còn ${bad} lỗi, ví dụ ô nhịp thiếu hoặc thừa phách. Vẫn mở trong Soạn? Bản scan được giữ lại để sửa tiếp.`, `${bad} errors remain, such as bars that do not add up. Open in the editor anyway? The scan is kept, you can come back to it.`), t("Vẫn mở", "Open anyway")))) return; return finish(); }
  }
  function finish() { const s = N.finalScore(), text = S().toNoteFlow(s).text, name = s.metadata.title || N.project.name; N.flush(); A().openSong(text, name); A().setBpm && s.tempo.bpm && A().setBpm(s.tempo.bpm); window.NFAreas.go("edit"); N.say(t("Đã mở trong Soạn. Bấm Lưu để cất vào thư viện.", "Opened in the editor. Press Save to keep it in the library.")); }
  async function action(k) {
    if (k !== "menu") return basic(k);
    const it = [["pitch", t("Cao độ nguồn, hóa biểu, nhịp, tempo", "Source pitch, key, metre, tempo")], ["name", t("Đổi tên", "Rename")], N.project.pages.length ? ["pages", t("Các trang ảnh", "Pages")] : null, ["okall", t("Xác nhận tất cả nốt còn lại", "Confirm all remaining notes")], ["x-t17score", t("Xuất dự án .t17score", "Export project .t17score")], ["x-musicxml", t("Xuất MusicXML", "Export MusicXML")], ["x-mxl", t("Xuất MXL (nén)", "Export MXL (compressed)")], ["x-txt", t("Xuất chữ NoteFlow .txt", "Export NoteFlow text .txt")], N.project.pages.length ? ["x-clean", t("Xuất ảnh đã làm rõ .jpg", "Export the cleaned pictures .jpg")] : null].filter(Boolean);
    const box = el(`<div class="nf-list">${it.map(([k, n]) => `<button data-m="${k}">${n}</button>`).join("")}<p class="nf-hint">${t("PDF, MIDI, PNG và SVG: bấm Đưa vào Soạn rồi Xuất.", "PDF, MIDI, PNG and SVG: open in the editor, then export.")}</p></div>`); box.onclick = e => { const b = e.target.closest("[data-m]"); if (b) UI.dialog.open(b.dataset.m); };
    const r = await UI.dialog(t("Bản scan này", "This scan"), box, [[t("Đóng", "Close"), null]]); if (!r) return;
    if (r === "name") { const n = await UI.dialog(t("Đổi tên", "Rename"), `<input class="nf-name" value="${esc(N.project.name)}">`, [[t("Hủy", "Cancel"), null], ["OK", b => b.querySelector("input").value.trim() || undefined, 1]]); if (n) { N.project.name = n; R.score.metadata.title = n; N.changed(); render(); } }
    else if (r === "okall") { if (await N.sure(t("Xác nhận tất cả?", "Confirm everything?"), t("Mọi nốt chưa chắc sẽ được coi là đúng. Lỗi phách trong ô nhịp vẫn còn được báo.", "Every uncertain note will count as right. Bars that do not add up are still reported."), t("Xác nhận", "Confirm"))) { const s = JSON.parse(JSON.stringify(R.score)); R.past.push(JSON.stringify(R.score)); R.future = []; for (const e of s.events) if (e.status !== "edited") { e.status = "confirmed"; e.reasons = []; } R.score = s; N.changed(); refresh(); } }
    else if (r.startsWith("x-")) window.NFProjectFile.exportAs(r.slice(2)); else basic(r);
  }
  document.addEventListener("keydown", e => {
    if (!root || !root.isConnected || !root.clientWidth || !N.project || N.project.stage !== "review" || !R.score || UI.dialog.open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; const c = e.ctrlKey || e.metaKey; let k = null;
    if (c && /^[zy]$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); return action(/y/i.test(e.key) || e.shiftKey ? "redo" : "undo"); } if (c && /^s$/i.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); N.flush(); return N.say(t("Đã lưu bản scan", "Scan saved")); } if (c || e.altKey) return;
    k = { ArrowLeft: "prev", ArrowRight: "nextN", ArrowUp: e.shiftKey ? "octUp" : "up", ArrowDown: e.shiftKey ? "octDown" : "down", Delete: "del", Backspace: "del", Enter: e.shiftKey ? "okBar" : "ok", F8: "issue", ".": "dot", ",": "dot", r: "rest", R: "rest", n: "add", N: "add", "+": "a1", "#": "a1", "-": "a-1", "=": "a0" }[e.key]; if (!k && /^[1-6]$/.test(e.key)) k = "t" + TYPES[+e.key - 1][0];
    if (!k && /^[a-g]$/i.test(e.key) && sel() && sel().kind === "note") { e.preventDefault(); e.stopImmediatePropagation(); const s = e.key.toUpperCase(), n = sel(), o = [n.octave - 1, n.octave, n.octave + 1].sort((a, b) => Math.abs(a * 7 + LETTERS.indexOf(s) - n.octave * 7 - LETTERS.indexOf(n.step)) - Math.abs(b * 7 + LETTERS.indexOf(s) - n.octave * 7 - LETTERS.indexOf(n.step)))[0]; return edit("pitch", n.id, { step: s, octave: o }); }
    if (k) { e.preventDefault(); e.stopImmediatePropagation(); if (document.activeElement && document.activeElement.blur && k === "ok") document.activeElement.blur(); key(k); }
  }, true);
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (root && root.isConnected && N.project && N.project.stage === "review" && R.score && root.clientWidth) { const w = root.clientWidth >= 1000; if (w !== wide) render(); else { picture(); engrave(); } } }, 200); });
  N.setReview(render); window.NFReview = { back() { if (range || R.sel2) { range = false; R.sel2 = null; mark(); return true; } return false; }, words, refresh, get issues() { return R.issues; } };
})();
