/* The frame around the areas of the app: Library, Editor, Scan to Score, Practice, Settings.
   The editor is the app as it always was; the others are laid over it and leave it untouched. */
(function () {
  "use strict";
  const UI = window.NFUI, { t, el, esc, icon } = UI, A = window.NFApp, S = A.S, root = document.documentElement, app = document.querySelector(".app");
  const IC = {
    lib: icon('<path d="M4 5h4v15H4zM10 5h4v15h-4z"/><path d="m16 6 3.6-1 3 14.4-3.6.9z" transform="translate(-1 0)"/>'), edit: icon('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>'), scan: icon('<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 10h10M7 14h10"/>'),
    practice: icon('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'), settings: icon('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'), trash: icon('<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>')
  };
  const names = () => [["lib", t("Thư viện", "Library")], ["edit", t("Soạn", "Editor")], ["scan", t("Scan", "Scan")], ["practice", t("Luyện tập", "Practice")], ["settings", t("Cài đặt", "Settings")]];
  const nav = el('<nav class="nf-nav"></nav>'), area = el('<section class="nf-area" hidden></section>'), views = { lib: el('<div class="nf-lib nf-scroll"></div>'), scan: el('<div class="nf-scan"></div>'), settings: el('<div class="nf-settings nf-scroll"></div>') };
  area.append(views.lib, views.scan, views.settings); app.append(area); if (UI.mobile) app.append(nav); else document.querySelector(".app>header .logo").after(nav);
  let now = "edit", mounted = false;
  function drawNav() { nav.innerHTML = names().map(([k, n]) => `<button data-go="${k}" class="${k === now ? "on" : ""}" ${k === now ? 'aria-current="page"' : ""}>${IC[k]}<span>${n}</span></button>`).join(""); nav.setAttribute("aria-label", t("Khu vực", "Areas")); }
  nav.onclick = e => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); };
  async function go(k) {
    if (!views[k] && k !== "edit" && k !== "practice") return; const was = now; if (k === was) { if (k === "scan" && window.NFScan.project) return; if (k !== "lib" && k !== "settings") return; }
    if (was === "practice" && k !== "practice") window.NFPractice.leave(); if (was === "scan" && k !== "scan") window.NFScan.flush(); if (A.playing && k !== "practice") A.stop();
    now = k; root.dataset.area = k; try { localStorage.setItem("nf-area", k); } catch (e) {} area.hidden = !views[k]; for (const v in views) views[v].hidden = v !== k; drawNav();
    if (k === "lib") library(); if (k === "settings") settings(); if (k === "scan") { if (mounted) window.NFScan.render(); else { mounted = true; window.NFScan.mount(views.scan); } }
    if (k === "practice") { if (!A.score || !A.score.measures.length) A.toast(t("Chưa có bài nào mở", "No song is open")); await window.NFPractice.enter(); }
  }

  // ---------- library: songs, samples and scans in one place ----------
  let find = "";
  async function library() {
    const v = views.lib, key = x => { let d = {}; try { d = JSON.parse(localStorage.getItem("nf-practice") || "{}"); } catch (e) {} return d[x.id]; }, day = n => new Date(n).toLocaleDateString(UI.lang() === "en" ? "en-GB" : "vi-VN");
    v.innerHTML = `<div class="nf-home"><div class="nf-libhead"><h2>${t("Thư viện", "Library")}</h2><input type="search" placeholder="${t("Tìm bài", "Find a song")}" aria-label="${t("Tìm bài", "Find a song")}" value="${esc(find)}"><button data-l="new">${t("Bài mới", "New song")}</button><button data-l="open">${t("Mở file", "Open a file")}</button><button data-l="scan" class="main">${t("Scan bản nhạc", "Scan music")}</button></div><div class="nf-list"></div></div>`;
    let scans = []; try { scans = await UI.store.projects(); } catch (e) {} scans.sort((a, b) => b.updated - a.updated);
    const list = () => {
      const q = find.trim().toLowerCase(), ok = n => !q || String(n).toLowerCase().includes(q), mine = A.lib.slice().sort((a, b) => b.ts - a.ts).filter(x => ok(x.name)), sm = A.samples.filter(ok), sc = scans.filter(p => ok(p.name)), empty = m => `<p class="nf-hint">${m}</p>`;
      const box = v.querySelector(".nf-list"); if (!box) return;
      box.innerHTML = `<h3>${t("Bài của tôi", "My songs")}</h3>${mine.length ? mine.map(x => { const p = key(x); return `<div class="nf-proj"><button data-song="${esc(x.id)}"><b>${esc(x.name)}</b><small>${day(x.ts)}${p && p.bar ? ` · ${t("đã tập tới ô", "practised to bar")} ${p.bar + 1}` : ""}</small></button><button data-prac="${esc(x.id)}">${t("Luyện", "Practise")}</button><button class="nf-ib" data-rm="${esc(x.id)}" aria-label="${t("Xóa", "Delete")} ${esc(x.name)}">${IC.trash}</button></div>`; }).join("") : empty(q ? t("Không có bài nào khớp.", "Nothing matches.") : t("Chưa lưu bài nào. Trong phần Soạn, bấm Lưu để cất bài vào đây.", "No songs saved yet. Press Save in the editor to keep one here."))}
        ${sc.length ? `<h3>${t("Bản scan đang làm", "Scans in progress")}</h3>` + sc.map(p => `<div class="nf-proj"><button data-scan="${p.id}"><b>${esc(p.name)}</b><small>${p.stage === "review" ? t("đang kiểm tra", "in review") : t("chưa nhận dạng", "not read yet")} · ${day(p.updated)}</small></button></div>`).join("") : ""}
        ${sm.length ? `<h3>${t("Bài mẫu", "Samples")}</h3>` + sm.map(n => `<div class="nf-proj"><button data-sample="${esc(n)}"><b>${esc(n)}</b></button></div>`).join("") : ""}`;
    }; list();
    const set = (id, val) => { const s = A.$(id); s.value = val; s.dispatchEvent(new Event("change")); };
    v.querySelector("input").oninput = e => { find = e.target.value; list(); };
    v.onclick = async e => { const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.l === "new") { go("edit"); A.openSong("Title=" + t("Bài mới", "New song") + "\nInstrument=alto sax\nKey=C major\nTime=4/4\nTempo=80\n\n| ", t("Bài mới", "New song")); } else if (d.l === "open") A.$("fileIn").click(); else if (d.l === "scan") go("scan");
      else if (d.song || d.prac) { set("lib", d.song || d.prac); go(d.prac ? "practice" : "edit"); } else if (d.sample) { set("sample", d.sample); go("edit"); }
      else if (d.scan) { await go("scan"); await window.NFScan.openById(d.scan); } else if (d.rm) { const x = A.lib.find(y => y.id === d.rm); if (x && await UI.dialog(t("Xóa bài này?", "Delete this song?"), `<p>${esc(x.name)}</p>`, [[t("Hủy", "Cancel"), null], [t("Xóa", "Delete"), true, 1]])) { A.removeSong(d.rm); list(); } } };
  }

  // ---------- settings ----------
  const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  function look() { const th = get("nf-theme", ""); if (th) root.dataset.theme = th; else root.removeAttribute("data-theme"); root.classList.toggle("nf-calm", get("nf-calm", "") === "1"); }
  function settings() {
    const v = views.settings, seg = (name, l, val) => `<div class="nf-seg" data-set="${name}">${l.map(([k, n]) => `<button data-v="${k}" class="${k === val ? "on" : ""}" aria-pressed="${k === val}">${n}</button>`).join("")}</div>`, row = (a, b, c) => `<div class="nf-set"><span><b>${a}</b><small>${b}</small></span>${c}</div>`; let mb = 0; try { mb = UI.native && UI.native.memoryMb ? UI.native.memoryMb() : 0; } catch (e) {}
    const rd = UI.reader.info();
    v.innerHTML = `<div class="nf-home"><h2>${t("Cài đặt", "Settings")}</h2>
      ${row(t("Ngôn ngữ", "Language"), t("Cho phần Thư viện, Scan, Luyện tập. Phần Soạn vẫn bằng tiếng Việt.", "For Library, Scan and Practice. The editor itself is in Vietnamese."), seg("lang", [["vi", "Tiếng Việt"], ["en", "English"]], UI.lang()))}
      ${row(t("Giao diện", "Appearance"), t("Theo máy, sáng hoặc tối", "Follow the device, light or dark"), seg("theme", [["", t("Theo máy", "Device")], ["light", t("Sáng", "Light")], ["dark", t("Tối", "Dark")]], get("nf-theme", "")))}
      ${row(t("Tiết kiệm bộ nhớ", "Save memory"), t("Ảnh xử lý nhỏ hơn, giải phóng ngay sau mỗi trang.", "Smaller working pictures, released after each page.") + ` ${mb ? t(`Máy này có ${(mb / 1024).toFixed(1)} GB RAM.`, `This device has ${(mb / 1024).toFixed(1)} GB of RAM.`) : ""} ${t("Tự động:", "Automatic:")} ${UI.lowMemory() ? t("đang bật", "on") : t("đang tắt", "off")}.`, seg("lowmem", [["", t("Tự động", "Auto")], ["1", t("Bật", "On")], ["0", t("Tắt", "Off")]], get("nf-lowmem", "")))}
      ${row(t("Giảm hiệu ứng", "Fewer effects"), t("Bỏ chuyển động và đổ bóng cho máy yếu.", "No motion or shadows, for slower devices."), seg("calm", [["1", t("Bật", "On")], ["", t("Tắt", "Off")]], get("nf-calm", "")))}
      <h3>${t("Bộ đọc nâng cao (tùy chọn)", "Advanced reader (optional)")}</h3><p class="nf-lead">${t("Đọc chính xác hơn, nhất là ảnh chụp, nhưng chậm hơn. Cài từ một file .t17model đã có trên máy. Ứng dụng kiểm tra mã SHA-256 trước khi dùng và không tự tải gì về.", "More accurate, above all on photos, but slower. Installed from a .t17model file already on this device. Its SHA-256 is checked before use and nothing is downloaded.")}</p>
      ${rd ? row(esc(rd.name), `${(rd.size / 1048576).toFixed(1)} MB, SHA-256 ${esc(rd.sha256.slice(0, 12))}…`, seg("smart", [["1", t("Dùng", "On")], ["0", t("Tắt", "Off")]], UI.reader.on ? "1" : "0")) : ""}
      <div class="nf-btns"><button data-model>${rd ? t("Đổi file…", "Change file…") : t("Cài từ file…", "Install from file…")}</button>${rd ? `<button data-unmodel>${t("Gỡ bỏ", "Remove")}</button>` : ""}</div>
      <h3>${t("Quyền riêng tư", "Privacy")}</h3><p class="nf-lead">${t("Mọi ảnh và bài nhạc ở lại trên máy này. Ứng dụng không dùng tài khoản, không quảng cáo, không gửi dữ liệu.", "All pictures and songs stay on this device. No account, no ads, nothing is sent.")}</p>
      <h3>${t("Về ứng dụng", "About")}</h3><p class="nf-lead">T17 NoteFlow Studio ${esc((document.querySelector('meta[name="nf-version"]') || {}).content)}<br>${t("Bộ đọc nốt có sẵn: T17 Classic OMR, chạy trên máy.", "Reader: T17 Classic OMR, on this device.")}</p><button data-lic>${t("Giấy phép thư viện", "Library licences")}</button></div>`;
    v.onclick = async e => { const b = e.target.closest("button"); if (!b) return; if ("lic" in b.dataset) { let x = ""; try { x = await new Promise((res, rej) => { const r = new XMLHttpRequest(); r.open("GET", "licenses.txt"); r.onload = () => res(r.responseText); r.onerror = rej; r.send(); }); } catch (e2) {} UI.dialog(t("Giấy phép thư viện", "Library licences"), `<pre class="nf-lic">${esc(x)}</pre>`, [["OK", true, 1]], { wide: true }); return; }
      if ("unmodel" in b.dataset) { await UI.reader.remove(); settings(); return; }
      if ("model" in b.dataset) {
        const f = (await window.NFScan.pick(".t17model,application/octet-stream"))[0]; if (!f) return; b.disabled = true; b.textContent = t("Đang kiểm tra…", "Checking…");
        try { const r = await UI.reader.install(f); window.NFApp.toast(UI.reader.on ? t("Đã cài " + r.name, r.name + " installed") : t("Đã cài. Máy ít bộ nhớ nên đang tắt, bạn có thể bật khi cần.", "Installed. Off for now because this device has little memory; turn it on when you want it.")); }
        catch (e2) { UI.dialog(t("Không cài được", "Not installed"), `<p>${String(e2.message) === "unknown-model" ? t("Mã kiểm tra của file không khớp với bản nào ứng dụng hỗ trợ. File có thể bị hỏng hoặc không đúng nguồn, nên không được dùng.", "The checksum matches no version this app supports. The file may be damaged or from another source, so it is not used.") : t("Máy không lưu được file này.", "This device could not store the file.")}</p>`, [["OK", true, 1]]); }
        settings(); return;
      }
      const g = b.closest("[data-set]"); if (!g) return; const k = g.dataset.set, val = b.dataset.v; if (k === "lang") UI.setLang(val); else { put("nf-" + k, val || null); look(); } settings(); };
  }

  // ---------- Android ----------
  const M = window.NFMobile; if (M) {
    const back = M.back, bg = M.background; M.back = () => { if (UI.dialog.open) { UI.dialog.open(null); return true; } if (now === "scan" && window.NFScan.back()) return true; if (now !== "edit" && now !== "practice" && !document.querySelector(".m-sheet.on")) { go("edit"); return true; } if (now === "practice") { go("edit"); return true; } return back(); };
    if (UI.native && UI.native.pendingPhoto) setTimeout(async () => { // Android closed the app while the camera was open: the photo is not lost
      let p = ""; try { p = UI.native.pendingPhoto(); } catch (e) {} if (!p) return; const r = await fetch(p).catch(() => null); if (!r || !r.ok) return; go("scan"); await window.NFScan.addImages([new File([await r.arrayBuffer()], t("Ảnh chụp", "Photo") + ".jpg", { type: "image/jpeg" })]);
    }, 600);
    M.background = () => { window.NFScan.flush(); bg(); };
  }
  window.addEventListener("pagehide", () => window.NFScan.flush()); document.addEventListener("visibilitychange", () => { if (document.hidden) window.NFScan.flush(); });
  UI.onLang(() => { drawNav(); if (now === "lib") library(); }); look(); UI.onPrefs(look); drawNav(); root.dataset.area = "edit"; window.NFAreas = { go, get now() { return now; } };
  document.addEventListener("keydown", e => { if (e.altKey && !e.ctrlKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); go(names()[+e.key - 1][0]); } });
})();
