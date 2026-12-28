/* .t17score: a ZIP with everything of one scan, so work can move between Windows and Android.
     project.json  schema, name, pitch mode, order and settings of the pages
     score.json    Score Model (notes of the page as read and corrected)     score.txt  the same as NoteFlow text, for people and older versions
     pages/N.*     the pictures as they came     scan/N.json  corners, turn and raw reading of a page     review/issues.json  what was still open */
(function (root, make) {
  if (typeof module !== "undefined" && module.exports) module.exports = make(() => require("../vendor/fflate.min.js"));
  else root.NoteFlowProject = make(() => root.fflate);
})(typeof self !== "undefined" ? self : globalThis, function (zip) {
  "use strict";
  const SCHEMA = "t17.project", VERSION = 1, LIMIT = { file: 400e6, total: 600e6, entries: 1000, ratio: 200 };
  const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b);
  const fail = code => { const e = new Error(code); e.code = code; throw e; };
  // older files are brought up to date step by step: MIGRATE[n] turns version n into n + 1
  const MIGRATE = {};
  const ext = b => b[0] === 0x89 ? "png" : b[0] === 0x52 && b[8] === 0x57 ? "webp" : "jpg";

  function pack({ project, score, text, pictures, issues, app }) {
    const files = {}, pages = (project.pages || []).map((p, i) => { const pic = pictures[i], name = pic ? `pages/${i + 1}.${ext(pic)}` : null; if (pic) files[name] = [pic, { level: 0 }]; files[`scan/${i + 1}.json`] = enc(JSON.stringify({ job: p.job, status: p.status, error: p.error || null, readJob: p.readJob || null, result: p.result || null })); return { id: p.id, name: p.name, picture: name, scan: `scan/${i + 1}.json` }; });
    files["project.json"] = enc(JSON.stringify({ schema: SCHEMA, version: VERSION, app, id: project.id, name: project.name, created: project.created, updated: project.updated, stage: project.stage, pitch: project.pitch, source: project.source || "scan", pages }, null, 1));
    if (score) files["score.json"] = enc(JSON.stringify(score)); if (text) files["score.txt"] = enc(text); files["review/issues.json"] = enc(JSON.stringify(issues || []));
    return zip().zipSync(files, { level: 6 });
  }
  function unpack(bytes) {
    if (bytes.length > LIMIT.file) fail("too-big"); let total = 0, n = 0; const bad = name => /(^|\/)\.\.(\/|$)|^\/|^[a-z]:|\\|\0/i.test(name); let f;
    try { f = zip().unzipSync(bytes, { filter: e => { if (bad(e.name)) fail("unsafe-name"); if (++n > LIMIT.entries || (total += e.originalSize) > LIMIT.total) fail("too-big"); if (e.originalSize > 1e6 && e.originalSize > e.size * LIMIT.ratio) fail("zip-bomb"); return /^(project|score)\.json$|^score\.txt$|^pages\/\d+\.\w+$|^scan\/\d+\.json$|^review\/issues\.json$/.test(e.name); } }); } catch (e) { if (e.code && typeof e.code === "string") throw e; fail("not-zip"); }
    if (!f["project.json"]) fail("not-project"); const json = k => { try { return f[k] ? JSON.parse(dec(f[k])) : null; } catch (e) { fail("damaged"); } }; let p = json("project.json");
    if (p.schema !== SCHEMA) fail("not-project"); if (p.version > VERSION) fail("newer"); for (let v = p.version; v < VERSION; v++) p = MIGRATE[v](p, f);
    const score = json("score.json"); if (score && (!Array.isArray(score.events) || !Array.isArray(score.measures) || !/^t17\.score\//.test(score.schema || ""))) fail("damaged");
    const pages = (Array.isArray(p.pages) ? p.pages : []).map(q => { const s = json(q.scan) || {}; return { id: q.id, name: String(q.name || ""), picture: f[q.picture] || null, job: Object.assign({ quad: null, rotate: 0, params: {} }, s.job), status: s.result ? s.status : "new", error: s.error, readJob: s.readJob, result: s.result }; });
    return { project: { name: String(p.name || "Scan"), created: p.created, stage: score ? p.stage : "pages", pitch: /^(written|concert|preserve)$/.test(p.pitch) ? p.pitch : null, source: p.source, pages }, score, text: f["score.txt"] ? dec(f["score.txt"]) : "" };
  }
  /* Compressed MusicXML: one score and the container file that names it. */
  function mxl(xml) { return zip().zipSync({ mimetype: [enc("application/vnd.recordare.musicxml"), { level: 0 }], "META-INF/container.xml": enc('<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'), "score.musicxml": enc(xml) }, { level: 9 }); }
  return { pack, unpack, mxl, VERSION, SCHEMA };
});
