/* The alto saxophone of the practice screen, modelled here from simple solids and rendered to pictures by render.mjs.
   x and y are the units of the drawing (150 x 344, y downwards), z comes towards the viewer. The horn is spread a little wider than a real one so that no key hides another. */
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
export const W = 150, H = 344;
const V = (x, y, z = 0) => new T.Vector3(x, -y, z);
const metal = (c, r, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, metalness: .72, roughness: r, side: T.DoubleSide }, o));
const gold = metal(0xffb52c, .27), cup = metal(0xf4a624, .33), rod = metal(0xffc64f, .25), inside = metal(0x8a5a18, .55), silver = metal(0xd5dae2, .25), black = new T.MeshStandardMaterial({ color: 0x15161a, roughness: .28, metalness: .1 }), cork = new T.MeshStandardMaterial({ color: 0xb98a56, roughness: .9 }), pearl = new T.MeshPhysicalMaterial({ color: 0xf7f8fb, roughness: .22, clearcoat: 1 }), felt = new T.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 });
const lit = { L: new T.MeshPhysicalMaterial({ color: 0x0030b8, roughness: .35, clearcoat: .5, envMapIntensity: .55 }), R: new T.MeshPhysicalMaterial({ color: 0x006c1c, roughness: .35, clearcoat: .5, envMapIntensity: .55 }) };
const scene = new T.Scene(), keys = {}; let into = scene, hand = "L";
const add = (g, m, p, rot) => { const o = new T.Mesh(g, m); if (p) o.position.copy(p); if (rot) o.rotation.set(...rot); into.add(o); return o; };

/* a tube along points, radius by position 0..1 */
function tube(points, radius, mat, n = 120, open = false) {
  const c = points instanceof T.Curve ? points : new T.CatmullRomCurve3(points, false, "centripetal"), seg = 48, pos = [], idx = [], z = new T.Vector3(0, 0, 1);
  for (let i = 0; i <= n; i++) { const u = i / n, p = c.getPointAt(u), t = c.getTangentAt(u), a = new T.Vector3().crossVectors(t, z).normalize(), b = new T.Vector3().crossVectors(a, t).normalize(), r = radius(u); for (let k = 0; k <= seg; k++) { const w = k / seg * 2 * Math.PI, q = p.clone().addScaledVector(a, Math.cos(w) * r).addScaledVector(b, Math.sin(w) * r); pos.push(q.x, q.y, q.z); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return add(g, mat);
}
const wire = (pts, r = 1.1, m = rod) => { tube(pts, () => r, m, 40); for (const p of [pts[0], pts[pts.length - 1]]) add(new T.SphereGeometry(r, 16, 12), m, p); };
const ball = (x, y, z, r, m = rod) => add(new T.SphereGeometry(r, 24, 16), m, V(x, y, z));
const disc = (x, y, z, r, h, m) => { const e = Math.min(1, h / 3), g = new T.LatheGeometry([[0, -h / 2], [r, -h / 2], [r, h / 2 - e], [r - e, h / 2], [0, h / 2]].map(p => new T.Vector2(...p)), 56); return add(g.toNonIndexed(), m, V(x, y, z), [Math.PI / 2, 0, 0]).geometry.computeVertexNormals(); };
const dome = (x, y, z, r, h, m, sx = 1, turn = 0) => { const o = add(new T.SphereGeometry(1, 48, 32), m, V(x, y, z)); o.scale.set(r * sx, r, h); o.rotation.z = turn; return o; };
/* pad cup with its arm towards the rod on the left */
const pad = (x, y, z, r, toX) => { disc(x, y, z, r, 3.4, cup); disc(x, y, z + 2, r * .55, 1, gold); if (toX != null) wire([V(x, y, z + 2.6), V((x + toX) / 2, y - 1.2, z + 2.6), V(toX, y - .6, z - 1)], 1.1); };
const key = (name, h, f) => { const g = new T.Group(); scene.add(g); keys[name] = g; g.userData.hand = h; into = g; hand = h; f(); into = scene; };
const button = (x, y, z, r, sx = 1, turn = 0) => { dome(x, y, z, r, 3.2, gold, sx, turn); dome(x, y, z + 1.4, r * .86, 3, pearl, sx, turn).userData.touch = 1; };
const plate = (x, y, z, w, h, turn = 0) => { const o = add(new RoundedBoxGeometry(w, h, 4.5, 6, 2.2), gold, V(x, y, z), [0, 0, turn]); o.userData.touch = 1; return o; };
const spoon = (x, y, z, turn) => { const o = dome(x, y, z, 7.6, 3, gold, 1.62, turn); o.userData.touch = 1; };

// ---------- body, bow and bell ----------
const line = [V(60, 26), V(60.5, 90), V(61.5, 160), V(63, 230), V(64, 286)], bow = []; for (let i = 1; i < 12; i++) { const a = Math.PI * i / 12; bow.push(V(92 - 28 * Math.cos(a), 290 + 25 * Math.sin(a))); }
const horn = new T.CatmullRomCurve3([...line, ...bow, V(120, 286), V(121, 262), V(122, 238), V(123, 217)], false, "centripetal");
tube(horn, u => { const r = 8 + 8 * Math.min(1, u / .62), f = Math.max(0, (u - .8) / .2); return r - .8 * f + 10.5 * f ** 3.2; }, gold, 260);
{ const c = horn.getPointAt(1), r = 25.7 - .0; const t = add(new T.TorusGeometry(25.7, 1.1, 16, 96), rod, c, [Math.PI / 2, 0, 0]); t.scale.set(1, 1, 1); add(new T.CircleGeometry(19, 64), inside, V(123, 226), [-Math.PI / 2, 0, 0]); }
for (const u of [.555, .735]) { const p = horn.getPointAt(u), t = horn.getTangentAt(u), o = add(new T.TorusGeometry(16.1, 1.3, 14, 72), rod, p); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), t); }
wire([V(77, 252, 4), V(92, 250, 8), V(107, 252, 4)], 1.5); add(new T.TorusGeometry(4.5, 1.2, 12, 40), rod, V(92, 250, 8)); // brace

// ---------- neck and mouthpiece ----------
tube([V(60, 27), V(60, 20), V(57, 13), V(50, 9), V(41, 9), V(33, 13), V(28, 19)], u => 6.2 - 1.6 * u, gold, 80); disc(60, 26, 0, 0.1, .1, gold);
{ const o = add(new T.CylinderGeometry(8.9, 8.9, 5, 48), rod, V(60, 29)); add(new T.CylinderGeometry(7.4, 7.4, 4, 48), gold, V(60, 24)); wire([V(68, 28, 3), V(74, 27, 3)], 1.3); dome(76, 27, 3, 2.6, 1.4, rod); }
tube([V(29, 17.5), V(24.5, 25)], () => 4.9, cork, 8); tube([V(26, 22.5), V(20, 33), V(13.5, 45)], u => u < .55 ? 6.2 : 6.2 - 7.6 * (u - .55), black, 40);
tube([V(22.6, 28.4), V(18.4, 36)], () => 6.6, silver, 8); wire([V(57, 5, 3), V(46, 1.8, 3), V(37, 6, 3)], 1); disc(37, 7, 4, 3.4, 2.4, cup);

// ---------- rods, posts and pads that are not touched ----------
wire([V(44, 34, 3), V(44.5, 150, 3)], 1.25); wire([V(47.5, 44, 5), V(48, 196, 5)], 1.25); wire([V(47, 206, 4), V(48, 276, 4)], 1.25); wire([V(82, 178, 4), V(85, 268, 4)], 1.2); wire([V(87, 178, 4), V(90, 240, 4), V(104, 262, 8)], 1.2);
for (const [x, y] of [[44, 34], [44.5, 92], [44.5, 150], [47.5, 44], [48, 122], [48, 196], [47, 206], [48, 276], [82, 178], [85, 268]]) { ball(x, y, 4, 2.1); wire([V(x, y, 3), V(x + (x < 60 ? 7 : -7), y, 0)], 1.2); }
pad(57, 46, 11.5, 6.5, 47); pad(56, 74, 12.5, 8.4, 47); pad(56, 100, 13, 8.8, 47); pad(57, 128, 14, 9.6, 48); pad(58, 150, 15, 10, 48); pad(59, 173, 16, 10.4, 48);
pad(60, 216, 18, 10.6, 48); pad(60, 243, 18.5, 10.8, 48); pad(64, 281, 19.5, 12, 48);
pad(121, 254, 18.5, 11.5); pad(119, 285, 19, 12.5); // low B and B flat on the bell, with their guards
for (const [x, y, r] of [[121, 254, 11.5], [119, 285, 12.5]]) { add(new T.TorusGeometry(r + 1.6, 1, 12, 64), rod, V(x, y, 24)); for (const a of [.5, 2.6, 4.7]) wire([V(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 26), V(x + Math.cos(a) * (r + 1.6), y + Math.sin(a) * (r + 1.6), 24)], 1); dome(x, y, 26, 3.4, 1.8, rod); }

// ---------- keys, left hand ----------
key("oct", "L", () => { wire([V(27, 58, 3), V(33, 47, 3), V(45, 38, 3)], 1.5); dome(23, 66, 5, 8.4, 3.2, gold, 1.72).userData.touch = 1; });
key("X", "L", () => { wire([V(74, 40, 8), V(66, 48, 9)], 1.2); button(76, 40, 11, 5.6, 1.3, .3); });
for (const [k, y] of [["1", 60], ["2", 89], ["3", 115]]) key(k, "L", () => { wire([V(73, y, 11), V(60, y + 1, 12), V(48, y, 5)], 1.2); button(74, y, 15, 9.8); });
key("bis", "L", () => button(75, 74.6, 13, 4.7));
key("D", "L", () => { wire([V(100, 35, 6), V(86, 30, 6), V(68, 32, 4)], 1.5); spoon(104, 36, 9, -.25); });
key("Eb", "L", () => { wire([V(118, 55, 4), V(98, 47.5, 4), V(84, 46, 4), V(69, 47, 3)], 1.5); spoon(122, 56, 8, -.25); });
key("F", "L", () => { wire([V(100, 75, 5), V(90, 66, 4), V(86, 52, 3), V(69, 50, 2)], 1.5); spoon(105, 76, 9, -.25); });
key("G#", "L", () => { wire([V(94, 130, 5), V(82, 134, 5), V(70, 140, 5)], 1.4); plate(100, 129, 9, 38, 14.5); });
key("C#", "L", () => { wire([V(86, 148, 4), V(82, 160, 4), V(82, 178, 4)], 1.4); plate(90, 146, 9, 18.5, 15.5); });
key("B", "L", () => plate(110, 146, 9, 18.5, 15.5));
key("Bb", "L", () => { wire([V(92, 163, 4), V(87, 170, 4), V(87, 178, 4)], 1.4); plate(100, 163, 9, 38, 14.5); });

// ---------- keys, right hand ----------
for (const [k, y] of [["sE", 160], ["sC", 180], ["sBb", 200]]) key(k, "R", () => { wire([V(28, y, 4), V(38, y - 5, 4), V(44.5, y - 10 > 150 ? 150 + (y - 160) * .02 : 150, 3)], 1.3); plate(24, y, 8, 25, 15.5); });
key("hF", "R", () => { wire([V(30, 221, 4), V(47, 214, 4)], 1.3); plate(27, 221, 8, 25, 15); });
key("Fs", "R", () => { wire([V(38, 242, 6), V(47, 236, 4)], 1.3); button(32, 243, 9, 8, 1.45, -.2); });
for (const [k, y] of [["4", 204], ["5", 231], ["6", 258]]) key(k, "R", () => button(70, y, 24, 10));
key("Ebr", "R", () => { wire([V(34, 276, 4), V(47, 268, 4)], 1.4); plate(29, 274, 9, 29, 15.5); });
key("C", "R", () => { wire([V(36, 293, 4), V(48, 288, 6), V(60, 286, 12)], 1.4); plate(29, 292, 9, 29, 15.5); });

// ---------- pictures ----------
export function make(scale) {
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(1); R.setSize(W * scale, H * scale); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; document.body.append(R.domElement);
  scene.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), .03).texture; scene.environmentIntensity = .62;
  const sun = new T.DirectionalLight(0xfff4e0, 4.6); sun.position.set(-80, 130, 200); sun.target.position.copy(V(70, 170)); sun.position.add(sun.target.position); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 1, far: 700 }); sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.002; sun.shadow.normalBias = .4; sun.shadow.radius = 5; scene.add(sun, sun.target); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  scene.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const cam = new T.OrthographicCamera(0, W, 0, -H, -300, 300); cam.position.z = 0; cam.updateProjectionMatrix();
  // seen slightly from above: what is nearer moves down a little. The faces keep their size and place.
  cam.projectionMatrix.multiply(new T.Matrix4().set(1, 0, .05, 0, 0, 1, -.22, 0, 0, 0, 1, 0, 0, 0, 0, 1)); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const shot = () => { R.render(scene, cam); return R.domElement.toDataURL("image/png"); }, meshes = []; scene.traverse(o => o.isMesh && meshes.push(o));
  const swap = f => { const old = meshes.map(o => o.material); meshes.forEach(o => { o.material = f(o); }); return () => meshes.forEach((o, i) => { o.material = old[i]; }); };
  const of = o => { for (let p = o.parent; p; p = p.parent) for (const k in keys) if (keys[k] === p) return k; return null; };
  const plain = c => new T.MeshBasicMaterial({ color: c, side: T.DoubleSide, toneMapped: false });
  return {
    keys: Object.keys(keys), hand: k => keys[k].userData.hand, base: shot,
    pressed: k => { const back = swap(o => of(o) === k && o.userData.touch ? lit[keys[k].userData.hand] : o.material), u = shot(); back(); return u; },
    /* where the touched face of a key is: alone, and with everything in front of it */
    mask: (k, alone) => { const back = swap(o => { const m = of(o) === k && o.userData.touch; o.visible = alone ? !!m : true; return plain(m ? 0xffffff : 0); }), u = shot(); back(); meshes.forEach(o => { o.visible = true; }); return u; }
  };
}
