/* Practice: a large score, note names, own tempo, count-in, metronome, bar loops and fingerings. The song itself is never changed. */
(function () {
  "use strict";
  const UI = window.NFUI, { t, el, esc, icon } = UI, A = window.NFApp, S = A.S; let bar = null, on = false, before = null, at = 0, F = null, noteId = null, lock = null, data = {};
  const recall = () => { try { data = JSON.parse(localStorage.getItem("nf-practice") || "{}"); } catch (e) {} }; recall(); UI.onPrefs(recall);
  const NAMES = { C: "Đô", D: "Rê", E: "Mi", F: "Fa", G: "Son", A: "La", B: "Si" }, key = () => S.libId || S.name || "", mine = () => data[key()] = data[key()] || { speed: 1, bar: 0, countIn: 1, metro: true, labels: [], finger: true, range: null };
  const keep = () => { const P = mine(); P.t = Date.now(); const l = Object.entries(data); if (l.length > 200) { l.sort((a, b) => b[1].t - a[1].t); data = Object.fromEntries(l.slice(0, 200)); } try { localStorage.setItem("nf-practice", JSON.stringify(data)); } catch (e) {} };
  const bpm = () => Math.round((A.score && A.score.tempo || S.bpm) * S.speed), song = () => A.score && A.score.tempo || S.bpm;
  const IC = { play: icon('<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/>', 1), pause: icon('<rect x="6" y="4.5" width="4.2" height="15" rx="1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1"/>', 1), prev: icon('<path d="M6 5v14M19 5.5v13L9 12z"/>'), next: icon('<path d="M18 5v14M5 5.5v13L15 12z"/>'), metro: icon('<path d="M8 3h8l3 18H5z"/><path d="m12 16 5-9"/>'), start: icon('<path d="M4 5v14M19 6l-8 6 8 6zM11 6l-6 6 6 6z"/>'),
    loop: icon('<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>'), names: icon('<ellipse cx="9.5" cy="12" rx="3.6" ry="2.8"/><path d="M13.1 12V3M6 20h12"/>'), more: icon('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'), help: icon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8v.1"/>') };
  const bars = () => A.score ? A.score.measures.length : 0, label = () => S.labels.find(x => x !== "raw") || "", onOff = v => v ? t("Đang bật", "On") : t("Đang tắt", "Off");
  const loopText = () => !S.loop ? t("Đang tắt", "Off") : !S.range ? t("Cả bài", "Whole song") : S.range.from === S.range.to ? `${t("Ô", "Bar")} ${A.barNo(S.range.from)}` : `${t("Ô", "Bars")} ${A.barNo(S.range.from)}–${A.barNo(S.range.to)}`;
  let picking = null; // choosing a part to repeat on the score: null, or { from: null } and then { from: bar }

  function draw() {
    if (!bar) { bar = el('<div class="nf-practice" hidden></div>'); document.querySelector(".app").append(bar); } const P = mine();
    const btn = (k, ic, text, cls = "") => `<button class="nf-lb ${cls}" data-b="${k}"><i>${ic}</i><span>${text}</span></button>`;
    const chip = (k, ic, text, state, v) => `<button class="nf-chip${v ? " on" : ""}" data-b="${k}"${v == null ? "" : ` aria-pressed="${!!v}"`}>${ic}<span><b>${text}</b>${state ? `<small>${state}</small>` : ""}</span></button>`;
    bar.innerHTML = `<div class="nf-pick" hidden><span></span><button data-b="unpick">${t("Hủy", "Cancel")}</button></div>
      <div class="nf-pbody"><div class="nf-where"><b></b><small></small><button class="nf-help" data-b="help">${IC.help}<span>${t("Cách dùng", "Help")}</span></button></div>
      <div class="nf-prow">${btn("start", IC.start, S.range ? t("Đầu đoạn", "Part start") : t("Về đầu", "To start"))}${btn("prev", IC.prev, t("Ô trước", "Bar back"))}${btn("play", A.playing ? IC.pause : IC.play, A.playing ? t("Dừng", "Pause") : t("Phát", "Play"), "nf-playb")}${btn("next", IC.next, t("Ô sau", "Bar on"))}
      <div class="nf-tempo">${btn("slow", "−", t("Chậm", "Slower"))}<button class="nf-bpm" data-b="more" aria-label="${t("Tốc độ", "Speed")} ${bpm()}"><b>${bpm()}</b><span>${bpm() === song() ? t("Tốc độ", "Speed") : t("gốc", "song") + " " + song()}</span></button>${btn("fast", "+", t("Nhanh", "Faster"))}</div></div>
      <div class="nf-chips">${chip("metro", IC.metro, t("Gõ nhịp", "Click"), onOff(P.metro), !!P.metro)}${chip("loop", IC.loop, t("Lặp đoạn", "Repeat"), loopText(), !!S.loop)}${chip("names", IC.names, t("Tên nốt", "Names"), onOff(label()), !!label())}${chip("more", IC.more, t("Thêm", "More"), "", null)}</div></div>`;
    where(); pickBar();
  }
  function where() { if (!bar) return; const n = bars(), w = bar.querySelector(".nf-where"); if (!w || !n) return; w.querySelector("b").textContent = `${t("Ô nhịp", "Bar")} ${A.barNo(Math.min(at, n - 1))}/${A.barNo(n - 1)}`; w.querySelector("small").textContent = (A.score.meta && A.score.meta.title) || S.name || ""; const M = window.NFMobile; if (M && M.atBar) M.atBar(Math.min(at, n - 1)); document.querySelectorAll("#pages g.measure.nf-at").forEach(g => g.classList.remove("nf-at")); const g = A.bars[at]; if (g && !A.playing) g.classList.add("nf-at"); }
  function go(i, scroll = true) { const n = bars() || 1, was = A.playing; at = Math.max(0, Math.min(n - 1, i)); if (was) A.stop(); mine().bar = at; keep(); where(); const g = A.bars[at]; if (g && scroll) g.scrollIntoView({ block: "center" }); if (was) play(); else first(); }
  const step = d => go(S.range ? Math.max(S.range.from, Math.min(S.range.to, at + d)) : at + d);
  function tap(i) {
    if (picking) { if (picking.from == null) { picking.from = i; pickBar(); return go(i, false); } const a = picking.from; picking = null; return repeat(Math.min(a, i), Math.max(a, i)); }
    if (S.range && (i < S.range.from || i > S.range.to)) { repeat(null); A.toast(t("Đã tắt lặp đoạn", "Repeat is off")); } go(i, false);
  }
  const first = () => { const g = A.bars[at], n = g && g.querySelector(MARKS); show(n ? idOf(n) : null); };
  function play() { if (picking) { picking = null; pickBar(); } if (S.range && (at < S.range.from || at > S.range.to)) at = S.range.from; const r = S.range ? S.range.from : 0; A.play(at === r ? null : at); }
  const H = {
    start: () => go(S.range ? S.range.from : 0), prev: () => step(-1), next: () => step(1), play: () => A.playing ? A.stop() : play(), slow: () => speed(S.speed - 5 / song()), fast: () => speed(S.speed + 5 / song()),
    metro() { const P = mine(); P.metro = !P.metro; S.metro = P.metro; again(); }, loop: () => loopSheet(), more: () => moreSheet(), help: () => help(), unpick() { picking = null; pickBar(); },
    names() { const P = mine(), v = label(); if (v) P.lastLabel = v; names(v ? "" : P.lastLabel || "solf"); }
  };
  function speed(v) { S.speed = Math.max(.3, Math.min(1.5, Math.round(v * song()) / song())); mine().speed = S.speed; again(); }
  function again() { keep(); const was = A.playing; if (was) { A.stop(); play(); } draw(); }
  function names(v) { S.labels = v ? [v] : []; mine().labels = S.labels; keep(); if (A.playing) A.stop(); A.schedule(0); draw(); }
  function size(d) { S.practiceSize = Math.max(.7, Math.min(3, (S.practiceSize || 1.15) + d)); A.persist(); A.relayout(); where(); }
  /* repeat(from, to): that part; repeat("all"): the whole song; repeat(null): off */
  function repeat(from, to) { const part = typeof from === "number"; A.setRange(part ? from : null, to); S.loop = from == null ? 0 : -1; A.syncTransport(); const P = mine(); P.range = S.range; P.loop = S.loop; if (S.range && (at < S.range.from || at > S.range.to)) { at = S.range.from; P.bar = at; } again(); if (!A.playing) first(); }

  // ---------- sheets ----------
  /* A panel at the bottom of the screen; click(button) returns true to close it. */
  function sheet(title, html, click, close = t("Xong", "Done")) {
    const b = el(`<div class="nf-sheet">${html}</div>`), done = UI.dialog(title, b, [[close, true, 1]]); b.closest(".nf-dlg").classList.add("nf-low");
    b.onclick = e => { const x = e.target.closest("button"); if (x && click(x, b) && UI.dialog.open) UI.dialog.open(true); }; return done;
  }
  function loopSheet() {
    const n = bars(); if (!n) return; const no = i => A.barNo(i), here = k => [at, Math.min(n - 1, at + k - 1)], opt = (k, text, note, on) => `<button class="nf-opt${on ? " on" : ""}" data-l="${k}"${on ? ' aria-current="true"' : ""}><b>${text}</b><small>${note}</small></button>`;
    const is = k => S.loop && S.range && S.range.from === here(k)[0] && S.range.to === here(k)[1], span = k => { const [a, b] = here(k); return a === b ? `${t("ô", "bar")} ${no(a)}` : `${t("ô", "bars")} ${no(a)}–${no(b)}`; };
    sheet(t("Lặp lại đoạn nào?", "Repeat which part?"), `${opt("pick", t("Tự chọn trên bản nhạc", "Choose on the score"), t("chạm ô đầu, rồi chạm ô cuối", "tap the first bar, then the last"))}<div class="nf-two">${opt("2", t("2 ô từ đây", "2 bars from here"), span(2), is(2))}${opt("4", t("4 ô từ đây", "4 bars from here"), span(4), is(4))}</div><div class="nf-two">${opt("all", t("Cả bài", "Whole song"), t("hết bài thì chơi lại", "starts over at the end"), S.loop && !S.range)}${opt("off", t("Không lặp", "No repeat"), t("chơi một lượt", "plays once"), !S.loop && !S.range)}</div>`,
      b => { const k = b.dataset.l; if (!k) return; if (k === "pick") { if (A.playing) A.stop(); picking = { from: null }; pickBar(); } else if (k === "off") repeat(null); else if (k === "all") repeat("all"); else repeat(...here(+k)); return true; }, t("Đóng", "Close"));
  }
  function pickBar() {
    if (!bar) return; const p = bar.querySelector(".nf-pick"), on2 = !!picking; if (!p) return; p.hidden = !on2; bar.querySelector(".nf-pbody").hidden = on2; bar.classList.toggle("picking", on2);
    if (on2) p.querySelector("span").innerHTML = picking.from == null ? `<b>${t("Chạm ô nhịp đầu", "Tap the first bar")}</b><small>${t("chỗ bắt đầu đoạn muốn tập", "where the part begins")}</small>` : `<b>${t("Chạm ô nhịp cuối", "Tap the last bar")}</b><small>${t("đoạn bắt đầu từ ô", "the part begins at bar")} ${A.barNo(picking.from)}</small>`;
  }
  function moreSheet() {
    const seg = (k, list, v) => `<div class="nf-seg" data-seg="${k}">${list.map(([x, h]) => `<button data-v="${x}" class="${String(x) === String(v) ? "on" : ""}" aria-pressed="${String(x) === String(v)}">${h}</button>`).join("")}</div>`, row = (a, b, c) => `<div class="nf-orow"><div><b>${a}</b><small>${b}</small></div>${c}</div>`;
    const html = () => { const P = mine(), sp = [.6, .75, 1].find(k => Math.round(song() * k) === bpm()) || 0;
      return row(t("Tốc độ", "Speed"), `${bpm()} ${t("phách mỗi phút, bài gốc", "beats a minute, song")} ${song()}`, seg("speed", [[.6, t("Chậm", "Slow")], [.75, t("Vừa", "Medium")], [1, t("Gốc", "Song")]], sp))
        + row(t("Đếm trước khi vào", "Count-in"), t("đếm 1 2 3 4 để bạn kịp lấy hơi", "counts 1 2 3 4 so you can breathe"), seg("countIn", [[0, t("Tắt", "Off")], [1, t("1 ô", "1 bar")], [2, t("2 ô", "2 bars")]], P.countIn))
        + row(t("Tiếng gõ nhịp", "Click sound"), t("chạm để nghe thử", "tap to hear it"), seg("click", [["wood", t("Mõ gỗ", "Wood")], ["stick", t("Dùi trống", "Sticks")], ["beep", t("Bíp nhẹ", "Beep")]], S.clickSound || "wood"))
        + row(t("Tên nốt", "Note names"), t("ghi dưới mỗi nốt", "written below each note"), seg("names", [["", t("Tắt", "Off")], ["solf", "La"], ["solf8", "La4"], ["name", "A4"]], label()))
        + row(t("Cỡ nốt", "Note size"), t("nốt nhạc to hay nhỏ", "larger or smaller music"), `<div class="nf-seg"><button data-z="-.15" aria-label="${t("Nhỏ hơn", "Smaller")}">A−</button><button data-z=".15" aria-label="${t("To hơn", "Larger")}">A+</button></div>`)
        + row(t("Hình thế bấm", "Fingering"), t("phím kèn cần bấm cho nốt đang chơi", "keys to press for the current note"), seg("finger", [[1, t("Hiện", "Show")], [0, t("Ẩn", "Hide")]], P.finger ? 1 : 0)); };
    sheet(t("Tùy chọn luyện tập", "Practice options"), html(), (b, box) => {
      const g = b.closest("[data-seg]"), v = b.dataset.v, P = mine(); if (b.dataset.z) return void size(+b.dataset.z); if (!g) return;
      ({ click: () => { S.clickSound = v; A.persist(); if (!A.playing) A.clickSample(); }, speed: () => speed(+v), countIn: () => { P.countIn = S.countIn = +v; again(); }, names: () => { if (v) P.lastLabel = v; names(v); }, finger: () => { P.finger = !!+v; keep(); first(); } })[g.dataset.seg](); box.innerHTML = html();
    });
  }
  function help() {
    const li = (ic, a, b) => `<li><i>${ic}</i><div><b>${a}</b><small>${b}</small></div></li>`;
    sheet(t("Cách dùng màn Luyện tập", "How to practise here"), `<ol class="nf-steps">${li(IC.play, t("Bấm Phát rồi thổi theo", "Press Play and play along"), t("Máy đếm 1 2 3 4 trước, sau đó nốt đang chơi được tô màu.", "It counts 1 2 3 4 first, then the current note is coloured."))}${li("♪", t("Nhìn hình kèn để biết thế bấm", "See the keys to press"), t("Bấm các phím có màu: xanh dương là tay trái, xanh lá là tay phải. Gặp dấu lặng, hình cho xem trước nốt kế tiếp.", "Press the coloured keys: blue with the left hand, green with the right. At a rest you see the next note."))}${li("−", t("Khó quá thì bấm Chậm", "Too hard? Press Slower"), t("Quen tay rồi bấm Nhanh để trở lại tốc độ của bài.", "Once it is easy, press Faster to get back to the song's speed."))}${li(IC.loop, t("Tập từng đoạn bằng Lặp đoạn", "Work on one part with Repeat"), t("Chọn 2 đến 4 ô, máy chơi đi chơi lại đoạn đó.", "Choose 2 to 4 bars and they are played again and again."))}${li(IC.next, t("Chạm vào ô nhịp để tới đó", "Tap a bar to go there"), t("Ô đang đứng có dòng kẻ màu xanh.", "The current bar has blue lines."))}</ol>`, () => false, t("Đã hiểu", "Got it"));
  }
  document.addEventListener("click", e => { if (!on || !bar.contains(e.target)) return; const b = e.target.closest("button"); if (b && b.dataset.b) H[b.dataset.b](); });

  // ---------- fingerings ----------
  function fingerBox() { const want = on && mine().finger && A.score; const flip = v => { if (F && F.hidden === v) return; if (F) F.hidden = v; clearTimeout(fingerBox.t); fingerBox.t = setTimeout(() => { if (on) A.relayout(); }, 60); }; if (!want) { if (F) flip(true); return; } if (!F) { F = el('<aside class="nf-fing" aria-live="off"></aside>'); F.hidden = true; document.querySelector(".deskwrap").append(F); } flip(false); }
  const MARKS = "g.note,g.rest,g.mRest,g.multiRest", idOf = n => n.dataset.id || n.id;
  /* The note after a rest: while playing the one that really comes next, repeats included; otherwise the first one after the current place. */
  function upcoming(id) {
    if (A.playing) { const n = A.nextNote; if (n) return n; }
    const n = bars(), r = S.range || { from: 0, to: n - 1 }, o = window.NoteFlowCore.playOrder(A.score.measures, r.from, r.to), seq = o.slice(Math.max(0, o.indexOf(at))).concat(S.loop ? o : []); let past = false;
    for (let k = 0; k < seq.length; k++) for (const x of A.bars[seq[k]] ? A.bars[seq[k]].querySelectorAll(MARKS) : []) { if (!past) { past = idOf(x) === id; continue; } if (x.matches("g.note")) return idOf(x); }
    return null;
  }
  let alt = 0; function show(id) {
    noteId = id; fingerBox(); if (!F || F.hidden) return; const Fi = window.NFFingering; let p = id ? A.writtenPitch(id) : 0; const rest = !!id && !p, nx = rest ? upcoming(id) : null; if (nx) p = A.writtenPitch(nx); const l = p ? Fi.of(p) : [], hands = [t("tay trái", "left hand"), t("tay phải", "right hand")];
    if (!F.firstChild) F.innerHTML = `<div class="nf-fname"><small class="nf-tag"></small><b></b><small></small></div>${Fi.svg((document.querySelector('meta[name="nf-version"]') || {}).content)}<div class="nf-ffoot"></div>`;
    const put = (tag, big, small, keys, foot) => { const [a, b, c] = F.firstChild.children; a.textContent = tag || "\u00a0"; b.textContent = big; c.textContent = small || "\u00a0"; Fi.light(F.querySelector("svg"), keys, hands); F.lastChild.innerHTML = foot || ""; };
    F.classList.toggle("nf-rest", rest); if (!p) return put("", rest ? t("Nghỉ", "Rest") : "–", rest ? t("không thổi", "do not play") : "", []); alt = alt % Math.max(1, l.length);
    const n = "C C♯ D E♭ E F F♯ G G♯ A B♭ B".split(" ")[p % 12], W = { bis: t("phím bis", "bis key"), side: t("phím cạnh", "side key"), "one-one": "1 + 1", chromatic: t("chạy nửa cung", "chromatic"), front: t("phím F trước", "front F key"), "high-f#": t("cần phím F♯ cao", "needs the high F♯ key") }, x = l[alt], abc = n + (Math.floor(p / 12) - 1), solf = NAMES[n[0]] + (n[1] || ""), more = x ? x.note ? W[x.note] : "" : t("chưa có thế bấm", "no fingering stored"), en = UI.lang() === "en";
    put(rest ? t("Nghỉ, kế tiếp:", "Rest, next:") : "", en ? abc : solf, en ? solf : abc, x ? x.keys : [], `${more ? `<small>${more}</small>` : ""}${l.length > 1 ? `<button>${t("Cách khác", "Other")} ${alt + 1}/${l.length}</button>` : ""}`); const b = F.querySelector("button"); if (b) b.onclick = () => { alt++; show(noteId); };
  }

  // ---------- entering and leaving ----------
  async function awake(v) { if (UI.native) { UI.native.keepScreen ? UI.native.keepScreen(v) : UI.native.setPlaying(v); return; } try { if (v && navigator.wakeLock) lock = await navigator.wakeLock.request("screen"); else if (lock) { await lock.release(); lock = null; } } catch (e) {} }
  async function enter() {
    if (on) return; await UI.load("ui/fingering.js"); const P = mine(); before = { speed: S.speed, loop: S.loop, labels: S.labels, range: S.range, metro: S.metro, countIn: S.countIn }; on = true; picking = null; Object.assign(S, { speed: P.speed || 1, labels: P.labels || [], metro: P.metro, countIn: P.countIn, loop: P.loop || (P.range ? -1 : 0), range: P.range || null }); at = P.bar || 0; draw(); bar.hidden = false;
    const h = A.hooks; h.bar = i => { if (i !== at) { at = i; mine().bar = i; where(); } }; h.note = id => { if (id !== noteId) { alt = 0; show(id); } }; h.state = p => { const b = bar.querySelector("[data-b=play]"); if (b) { b.querySelector("i").innerHTML = p ? IC.pause : IC.play; b.querySelector("span").textContent = p ? t("Dừng", "Pause") : t("Phát", "Play"); } if (!p) { keep(); count(0); where(); setTimeout(() => { if (on && !A.playing) where(); }); } }; h.count = count; h.tap = tap; h.rendered = () => { draw(); first(); };
    A.setPractice(true); A.schedule(0); awake(true); if (at > 0) A.toast(t(`Tiếp tục từ ô nhịp ${A.score ? A.barNo(Math.min(at, A.score.measures.length - 1)) : at + 1}`, `Continuing at bar ${A.score ? A.barNo(Math.min(at, A.score.measures.length - 1)) : at + 1}`)); setTimeout(() => { const g = A.bars[at]; if (on && g && at > 0) g.scrollIntoView({ block: "center" }); where(); first(); let seen = 1; try { seen = localStorage.getItem("nf-practice-help"); if (on && !seen) localStorage.setItem("nf-practice-help", "1"); } catch (e) {} if (on && !seen && !UI.dialog.open) help(); }, 700);
  }
  function leave() { if (!on) return; A.stop(); keep(); on = false; picking = null; for (const k in A.hooks) delete A.hooks[k]; Object.assign(S, before); bar.hidden = true; if (F) F.hidden = true; awake(false); A.syncTransport(); A.setPractice(false); A.persist(); A.schedule(0); }
  let cb = null; function count(n) { if (!cb) { cb = el('<div class="nf-count" hidden></div>'); document.querySelector(".deskwrap").append(cb); } cb.hidden = !n; cb.innerHTML = n ? `${n}<small>${t("Chuẩn bị…", "Get ready…")}</small>` : ""; }
  document.addEventListener("keydown", e => { if (!on || UI.dialog.open || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; const k = { ArrowLeft: "prev", ArrowRight: "next", Home: "start", m: "metro", l: "loop", "-": "slow", "+": "fast", "=": "fast" }[e.key]; if (e.code === "Space") { e.preventDefault(); e.stopImmediatePropagation(); H.play(); } else if (k && !e.ctrlKey) { e.preventDefault(); H[k](); } }, true);
  UI.onLang(() => { if (on) { draw(); first(); } }); window.NFPractice = { enter, leave, get on() { return on; } };
})();
