#!/usr/bin/env node
/* Makes a second copy of the Verovio library for web engines older than 2021 (Android System WebView before version 95).
   Same version, same engraving; only instructions that those engines do not know are replaced with Binaryen (wasm-opt).
   Verovio normally reports a few internal errors by WebAssembly exceptions. In this copy such an error stops the library instead;
   app.js then loads a fresh one. Result: app/vendor/compat/verovio-toolkit.js and .wasm */
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import { transform } from "esbuild";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), out = path.join(root, "app/vendor/compat"); fs.mkdirSync(out, { recursive: true });
const js = fs.readFileSync(path.join(root, "app/vendor/verovio-toolkit-wasm.js"), "utf8"), a = js.indexOf("function findWasmBinary(){return binaryDecode("), d = js.indexOf("function binaryDecode("); if (a < 0 || d < 0) throw new Error("unknown Verovio build");
const from = js.indexOf("binaryDecode(", a) + 13; let to = from + 1; while (js[to] !== js[from]) to += js[to] === "\\" ? 2 : 1; to++;
let depth = 0, e = js.indexOf("{", d); do { if (js[e] === "{") depth++; else if (js[e] === "}") depth--; e++; } while (depth);
const bin = new Function(js.slice(d, e) + ";return binaryDecode(" + js.slice(from, to) + ")")(), tmp = path.join(out, "in.wasm"); fs.writeFileSync(tmp, bin);
const w = path.join(out, "verovio-toolkit.wasm"), wat = path.join(out, "in.wat"), run = (tool, ...a) => execFileSync(process.execPath, [path.join(root, "node_modules/binaryen/bin", tool), ...a], { stdio: "inherit" });
run("wasm-opt", tmp, "-o", w, "--all-features", "--strip-eh", "--signext-lowering", "--llvm-nontrapping-fptoint-lowering"); run("wasm-dis", w, "--all-features", "-o", wat);
// memory.copy and memory.fill become calls of two small functions (Binaryen's own pass for this fails on this library)
let t = fs.readFileSync(wat, "latin1"); t = t.replace(/\(memory\.copy\b/g, "(call $nf_copy").replace(/\(memory\.fill\b/g, "(call $nf_fill"); 
// three imports carry 64-bit numbers, which old engines cannot pass to JavaScript: a file position and two times, all small enough for a double
const wide = (name, sig, now, body) => { const re = new RegExp(`\\(import "a" "${name}" \\(func (\\$\\S+) \\(type \\$\\d+\\) ${sig.replace(/[()]/g, "\\$&")}\\)\\)`), m = t.match(re); if (!m) throw new Error("import " + name + " has changed"); t = t.replace(re, () => `(import "a" "${name}" (func $nf_${name} ${now}))`); return ` (func ${m[1]} ${sig} ${body})\n`; };
const wrappers = wide("g", "(param i32 i64 i32 i32) (result i32)", "(param i32 f64 i32 i32) (result i32)", "(call $nf_g (local.get 0) (f64.convert_i64_s (local.get 1)) (local.get 2) (local.get 3))")
  + wide("n", "(param i64 i32) (result i32)", "(param f64 i32) (result i32)", "(call $nf_n (f64.convert_i64_s (local.get 0)) (local.get 1))")
  + wide("o", "(param i32) (result i64)", "(param i32) (result f64)", "(i64.trunc_f64_s (call $nf_o (local.get 0)))");
const end = t.lastIndexOf(")");
fs.writeFileSync(wat, t.slice(0, end) + "\n" + wrappers + ` (func $nf_copy (param $d i32) (param $s i32) (param $n i32)
  (if (i32.lt_u (i32.sub (local.get $d) (local.get $s)) (local.get $n))
   (then (block $e (loop $l (br_if $e (i32.eqz (local.get $n))) (local.set $n (i32.sub (local.get $n) (i32.const 1)))
     (i32.store8 (i32.add (local.get $d) (local.get $n)) (i32.load8_u (i32.add (local.get $s) (local.get $n)))) (br $l))) (return)))
  (block $e8 (loop $l8 (br_if $e8 (i32.lt_u (local.get $n) (i32.const 8))) (i64.store align=1 (local.get $d) (i64.load align=1 (local.get $s)))
    (local.set $d (i32.add (local.get $d) (i32.const 8))) (local.set $s (i32.add (local.get $s) (i32.const 8))) (local.set $n (i32.sub (local.get $n) (i32.const 8))) (br $l8)))
  (block $e1 (loop $l1 (br_if $e1 (i32.eqz (local.get $n))) (i32.store8 (local.get $d) (i32.load8_u (local.get $s)))
    (local.set $d (i32.add (local.get $d) (i32.const 1))) (local.set $s (i32.add (local.get $s) (i32.const 1))) (local.set $n (i32.sub (local.get $n) (i32.const 1))) (br $l1))))
 (func $nf_fill (param $d i32) (param $v i32) (param $n i32) (local $q i64)
  (local.set $q (i64.mul (i64.extend_i32_u (i32.and (local.get $v) (i32.const 255))) (i64.const 0x0101010101010101)))
  (block $e8 (loop $l8 (br_if $e8 (i32.lt_u (local.get $n) (i32.const 8))) (i64.store align=1 (local.get $d) (local.get $q))
    (local.set $d (i32.add (local.get $d) (i32.const 8))) (local.set $n (i32.sub (local.get $n) (i32.const 8))) (br $l8)))
  (block $e1 (loop $l1 (br_if $e1 (i32.eqz (local.get $n))) (i32.store8 (local.get $d) (local.get $v))
    (local.set $d (i32.add (local.get $d) (i32.const 1))) (local.set $n (i32.sub (local.get $n) (i32.const 1))) (br $l1))))
)
`, "latin1");
run("wasm-as", wat, "-o", w, "--mvp-features", "--enable-mutable-globals"); run("wasm-opt", w, "-o", w, "--mvp-features", "--enable-mutable-globals", "-O1"); fs.unlinkSync(wat); // the last step fails when anything newer is left
fs.unlinkSync(tmp);
let glue = js.slice(0, a) + "function findWasmBinary(){var x=new XMLHttpRequest();x.open('GET',(globalThis.NF_VEROVIO_WASM||'vendor/compat/verovio-toolkit.wasm'),false);x.overrideMimeType('text/plain; charset=x-user-defined');x.send();var s=x.responseText,b=new Uint8Array(s.length),i=0;for(;i<b.length;i++)b[i]=s.charCodeAt(i)&255;return b" + js.slice(to + 1);
const view = glue.match(/([\w$]+)=new BigInt64Array\(([\w$]+)\)/); if (!view) throw new Error("64-bit view not found");
if (new RegExp(`[^\\w$.]${view[1].replace("$", "\\$")}\\[[^\\]]+\\](?!=[^=])`).test(glue.match(/[^;{}]*BigInt\([^;{}]*/g).join(";"))) throw new Error("64-bit view is read");
glue = glue.replace(view[0], `${view[1]}=(function(b){var i32=new Int32Array(b);return new Proxy({},{set:function(o,k,v){i32[k*2]=v%4294967296|0;i32[k*2+1]=Math.floor(v/4294967296);return true}})})(${view[2]})`).replace(/\bBigInt\(/g, "Number(");
if (/BigInt/.test(glue)) throw new Error("BigInt left in the glue");
fs.writeFileSync(path.join(out, "verovio-toolkit.js"), (await transform(glue, { target: "chrome58", minify: true, legalComments: "inline" })).code);
console.log("wasm", bin.length, "->", fs.statSync(w).size, "glue", fs.statSync(path.join(out, "verovio-toolkit.js")).size, WebAssembly.validate(fs.readFileSync(w)));
