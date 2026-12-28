/* The lowered copy for Android: its files share one page, so none may put its helpers in the global scope under a short name (2.1.0 lost the score that way before release). */
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), { execFileSync } = require("child_process");
const root = path.join(__dirname, "..");

test("built files do not overwrite each other's helpers", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "nf-web-"));
  try {
    execFileSync(process.execPath, [path.join(root, "scripts/build-web.mjs"), out, "--no-pdfjs"]);
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8"), files = [...html.matchAll(/<script src="([^"?]+)/g)].map(m => m[1]).filter(f => !f.startsWith("vendor"));
    assert.ok(files.includes("core.js") && files.includes("app.js") && files.includes("mobile.js"), files.join());
    for (const f of files) {
      const box = vm.createContext({}); try { vm.runInContext(fs.readFileSync(path.join(out, f), "utf8"), box); } catch { /* no page here: only the globals count */ }
      assert.deepStrictEqual(Object.keys(box).filter(k => k.length < 4), [], f);
    }
    const w = {}; w.window = w.self = w; const box = vm.createContext(w);
    vm.runInContext("var X=0,It=0,Jt=0;" + fs.readFileSync(path.join(out, "core.js"), "utf8") + ";X=It=Jt=0", box);
    assert.strictEqual(vm.runInContext('window.NoteFlowCore.parse("Time=4/4\\n| 0.5D4 E4 F4 G4 |").measures.length > 0', box), true);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
