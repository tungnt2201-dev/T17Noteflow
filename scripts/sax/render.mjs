#!/usr/bin/env node
/* Renders the saxophone (model.mjs) to app/ui/sax.webp and app/ui/sax-keys.webp.
   Not part of the normal build. Needs three and esbuild (npm i three@0.180 esbuild), Playwright with Chromium, and Python with Pillow:
   node scripts/sax/render.mjs <folder with node_modules> <work folder>, then python3 scripts/sax/pack.py <work folder> app/ui */
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), [mods, out] = process.argv.slice(2).map(p => path.resolve(p)), need = createRequire(path.join(mods, "x.js")), SCALE = 8; fs.mkdirSync(out, { recursive: true });
const built = await need("esbuild").build({ stdin: { contents: `import { make } from ${JSON.stringify(path.join(here, "model.mjs"))}; window.make = make;`, resolveDir: mods }, nodePaths: [path.join(mods, "node_modules")], bundle: true, write: false, format: "iife" });
const { chromium } = createRequire(import.meta.url)("playwright"), b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage(); p.on("pageerror", e => console.log("ERR", e.message));
await p.setContent("<body style='margin:0'></body>"); await p.addScriptTag({ content: built.outputFiles[0].text }); const save = (n, u) => fs.writeFileSync(path.join(out, n + ".png"), Buffer.from(u.split(",")[1], "base64"));
const hands = await p.evaluate(s => { window.M = make(s); return Object.fromEntries(M.keys.map(k => [k, M.hand(k)])); }, SCALE); save("base", await p.evaluate(() => M.base()));
if (!process.argv.includes("--quick")) for (const k in hands) for (const [n, f] of [["on", "M.pressed(k)"], ["all", "M.mask(k,true)"], ["seen", "M.mask(k,false)"]]) save(`${n}-${k.replace("#", "s")}`, await p.evaluate(`(k=>${f})(${JSON.stringify(k)})`));
fs.writeFileSync(path.join(out, "hands.json"), JSON.stringify(hands)); await b.close();
