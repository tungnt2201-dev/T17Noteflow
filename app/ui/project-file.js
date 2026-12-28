/* Saving a scan as .t17score, MusicXML, MXL, text or cleaned pictures, and opening .t17score again. */
(function () {
  "use strict";
  const UI = window.NFUI, { t } = UI, N = () => window.NFScan, A = () => window.NFApp;
  const need = () => UI.load("vendor/fflate.min.js").then(() => UI.load("score/project-format.js"));
  const bytes = async b => new Uint8Array(await b.arrayBuffer()), base = () => (N().project.name || "scan").replace(/[\\/:*?"<>|]+/g, "").trim() || "scan";
  async function exportAs(kind) {
    const P = N().project; await N().flush();
    try {
      await need(); const s = N().finalScore(), text = window.NoteFlowScore.toNoteFlow(s).text;
      if (kind === "txt") return A().saveFile(base() + ".txt", text); const xml = () => window.NoteFlowCore.toMusicXML(window.NoteFlowCore.parse(text));
      if (kind === "musicxml") return A().saveFile(base() + ".musicxml", xml()); if (kind === "mxl") return A().saveFile(base() + ".mxl", new Blob([window.NoteFlowProject.mxl(xml())]));
      if (kind === "t17score") { const pictures = []; for (const p of P.pages) { const b = await UI.store.getBlob(`${P.id}-${p.id}-src`); pictures.push(b ? await bytes(b) : null); } return A().saveFile(base() + ".t17score", new Blob([window.NoteFlowProject.pack({ project: P, score: N().R.score, text, pictures, issues: window.NFReview.issues, app: document.querySelector('meta[name="nf-version"]').content })])); }
      if (kind === "clean") { const files = {}; for (let i = 0; i < P.pages.length; i++) { const p = P.pages[i], v = await UI.job({ op: "view", key: p.id, job: p.job, kind: "clean", limit: UI.lowMemory() ? 2400 : 3400 }, { getSource: async () => UI.decode(await UI.store.getBlob(`${P.id}-${p.id}-src`), 4096) }); files[`${base()}-${i + 1}.jpg`] = await UI.toBlob(v, "image/jpeg", .9); } const k = Object.keys(files); if (k.length === 1) return A().saveFile(k[0], files[k[0]]); for (const n of k) files[n] = [await bytes(files[n]), { level: 0 }]; return A().saveFile(base() + "-anh.zip", new Blob([window.fflate.zipSync(files)])); }
    } catch (e) { console.warn(e); A().toast(t("Xuất bị lỗi: ", "Export failed: ") + e.message); }
  }
  const WHY = { "too-big": ["File quá lớn", "The file is too large"], "unsafe-name": ["File chứa đường dẫn không an toàn nên bị từ chối", "The file holds unsafe paths and was refused"], "zip-bomb": ["File nén bất thường nên bị từ chối", "The archive is abnormal and was refused"], "not-zip": ["Đây không phải file .t17score", "This is not a .t17score file"], "not-project": ["Đây không phải file .t17score", "This is not a .t17score file"], newer: ["File được tạo bởi phiên bản mới hơn. Hãy cập nhật ứng dụng", "The file comes from a newer version. Please update the app"], damaged: ["File bị hỏng", "The file is damaged"] };
  async function open(file) {
    try {
      await need(); const u = window.NoteFlowProject.unpack(await bytes(file)); await N().flush(); await N().newProject(u.project.name); const P = N().project; Object.assign(P, { stage: u.score ? u.project.stage || "review" : "pages", pitch: u.project.pitch, source: u.project.source, created: u.project.created || Date.now() });
      for (const p of u.project.pages) { if (!p.picture) continue; const id = "p" + Math.random().toString(36).slice(2, 10), type = p.picture[0] === 0x89 ? "image/png" : p.picture[0] === 0x52 ? "image/webp" : "image/jpeg"; await UI.store.putBlob(`${P.id}-${id}-src`, new Blob([p.picture], { type })); const { picture, ...q } = p; P.pages.push(Object.assign(q, { id, found: "hand" })); }
      N().adopt(P, u.score); P.score = u.score; window.NFAreas.go("scan"); N().render();
      for (const p of P.pages) if (p.result) { const v = await UI.job({ op: "view", key: p.id, job: p.job, kind: "straight", limit: UI.lowMemory() ? 1500 : 1900 }, { getSource: async () => UI.decode(await UI.store.getBlob(`${P.id}-${p.id}-src`), 4096) }); await UI.store.putBlob(`${P.id}-${p.id}-fix`, await UI.toBlob(v)); }
      N().changed(); N().render();
    } catch (e) { console.warn(e); await UI.dialog(t("Không mở được file này", "This file cannot be opened"), `<p>${UI.esc(WHY[e.code] ? t(...WHY[e.code]) : e.message)}</p>`, [["OK", true, 1]]); }
  }
  window.NFProjectFile = { exportAs, open };
})();
