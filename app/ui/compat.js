/* Loaded first, in the page and in the worker. Fills in what older web engines (Android 8 to 11 without updates) do not have yet.
   Plain old syntax on purpose. The syntax of the other files is lowered by scripts/build-web.mjs. */
(function (g) {
  "use strict";
  if (typeof g.globalThis === "undefined") g.globalThis = g;
  function add(o, name, f) { if (o && !o[name]) Object.defineProperty(o, name, { value: f, writable: true, configurable: true, enumerable: false }); }
  add(Array.prototype, "flat", function flat(depth) { var d = depth === undefined ? 1 : depth, out = []; this.forEach(function (x) { if (Array.isArray(x) && d > 0) out.push.apply(out, x.flat(d - 1)); else out.push(x); }); return out; });
  add(Array.prototype, "flatMap", function (f, self) { return this.map(f, self).flat(1); });
  add(Array.prototype, "at", function (i) { return this[i < 0 ? this.length + i : i]; });
  add(Object, "fromEntries", function (list) { var o = {}; Array.from(list).forEach(function (e) { o[e[0]] = e[1]; }); return o; });
  add(String.prototype, "matchAll", function (re) { var r = new RegExp(re.source, re.flags), out = [], m; while ((m = r.exec(this))) { out.push(m); if (m[0] === "") r.lastIndex++; } return out[Symbol.iterator](); });
  add(String.prototype, "replaceAll", function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(typeof b === "function" ? b(a) : b); });
  add(String.prototype, "trimEnd", function () { return this.replace(/\s+$/, ""); });
  add(String.prototype, "trimStart", function () { return this.replace(/^\s+/, ""); });
  if (g.Promise) add(Promise.prototype, "finally", function (f) { return this.then(function (v) { return Promise.resolve(f()).then(function () { return v; }); }, function (e) { return Promise.resolve(f()).then(function () { throw e; }); }); });
  add(g, "queueMicrotask", function (f) { Promise.resolve().then(f); });
  function read(blob, how) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r[how](blob); }); }
  if (g.Blob && g.FileReader) { add(Blob.prototype, "arrayBuffer", function () { return read(this, "readAsArrayBuffer"); }); add(Blob.prototype, "text", function () { return read(this, "readAsText"); }); }
  if (!g.document) return;
  function nodes(self, list) { var f = document.createDocumentFragment(); Array.from(list).forEach(function (n) { f.appendChild(typeof n === "string" ? document.createTextNode(n) : n); }); return f; }
  [g.Element, g.DocumentFragment].forEach(function (C) { add(C && C.prototype, "replaceChildren", function () { while (this.firstChild) this.removeChild(this.firstChild); this.appendChild(nodes(this, arguments)); }); });
  add(Element.prototype, "toggleAttribute", function (n, on) { var want = on === undefined ? !this.hasAttribute(n) : !!on; if (want) this.setAttribute(n, ""); else this.removeAttribute(n); return want; });
  if (!g.ResizeObserver) g.ResizeObserver = function (f) { var l = [], size = function (e) { return e.clientWidth + "x" + e.clientHeight; }, t = 0; this.observe = function (e) { l.push([e, ""]); if (!t) t = setInterval(function () { var c = l.filter(function (p) { var s = size(p[0]); if (s === p[1]) return false; p[1] = s; return true; }); if (c.length) f(c.map(function (p) { return { target: p[0], contentRect: p[0].getBoundingClientRect() }; })); }, 400); }; this.disconnect = function () { clearInterval(t); t = 0; l = []; }; this.unobserve = function (e) { l = l.filter(function (p) { return p[0] !== e; }); }; };
  // gap between items of a row or column came late (2020): without it, margins do the same job, see ui.css
  var t = document.createElement("div"); t.style.cssText = "display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden"; t.innerHTML = "<i></i><i></i>"; document.documentElement.appendChild(t);
  if (t.scrollHeight !== 1) document.documentElement.classList.add("no-gap"); document.documentElement.removeChild(t);
  if (!("inert" in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype, "inert", { configurable: true, get: function () { return this.hasAttribute("inert"); }, set: function (v) { this.toggleAttribute("inert", !!v); } });
})(typeof self !== "undefined" ? self : this);
