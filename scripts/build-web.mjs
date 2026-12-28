#!/usr/bin/env node
/* Copies app/ to a folder with JavaScript and CSS lowered for old web engines. The Android app is built from this copy; app/ itself runs as it is in current browsers.
   node scripts/build-web.mjs <out> [--target=chrome58] [--no-pdfjs] */
import { transform } from "esbuild";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), out = path.resolve(process.argv[2] || path.join(root, "dist/web")), opt = n => (process.argv.find(a => a.startsWith("--" + n + "=")) || "").split("=")[1];
const target = opt("target") || "chrome58", noPdf = process.argv.includes("--no-pdfjs"), src = path.join(root, "app"); let n = 0, before = 0, after = 0;
if (out === root || src.startsWith(out)) throw new Error("bad output folder"); fs.rmSync(out, { recursive: true, force: true });
/* The helpers esbuild adds sit at the top of a file. Plain scripts share one global scope, so short helper names of one file could replace those of another: own files get a scope of their own, libraries (which must set globals) keep the long names, the same in every file. */
const low = async (code, loader, file) => { const own = !file.startsWith("vendor"), r = await transform(code, { loader, target, minifySyntax: true, minifyWhitespace: true, minifyIdentifiers: own, legalComments: "inline", charset: "utf8", sourcefile: file, supported: { "top-level-await": true } }); r.warnings.forEach(w => console.warn(file, w.text)); return loader === "js" && own ? "(function(){" + r.code.trimEnd() + "\n}).call(this);\n" : r.code; };
async function walk(dir) {
  for (const e of fs.readdirSync(path.join(src, dir), { withFileTypes: true })) {
    const f = path.join(dir, e.name), from = path.join(src, f), to = path.join(out, f); if (e.isDirectory()) { if (noPdf && f === path.join("vendor", "pdfjs")) continue; await walk(f); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true }); n++; const size = fs.statSync(from).size; before += size;
    const own = !f.startsWith("vendor"); // libraries are delivered minified; only their syntax may need lowering
    if (/\.js$/.test(f) && !f.includes("pdfjs") && !f.includes("compat" + path.sep)) fs.writeFileSync(to, await low(fs.readFileSync(from, "utf8"), "js", f)); else if (/\.css$/.test(f) && own) fs.writeFileSync(to, await low(fs.readFileSync(from, "utf8"), "css", f));
    else if (/\.html$/.test(f)) { const h = fs.readFileSync(from, "utf8"); for (const m of h.matchAll(/<script>([\s\S]*?)<\/script>/g)) await transform(m[1], { loader: "js", target: "es5" }); fs.writeFileSync(to, h); } // inline scripts must already be plain old JavaScript
    else fs.copyFileSync(from, to); after += fs.statSync(to).size;
  }
}
await walk(""); console.log(`${n} files, ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} MB, ${target}, ${out}`);
