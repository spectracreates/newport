// Shared parts: maths, materials, a robot, a boy, and flat lettering that stands in the world.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
export { THREE };
// Joins every plain mesh in a group that shares a material, so a robot costs a few draws and not forty.
export function fuse(root, keep = []) { const groups = []; root.traverse((o) => !o.isMesh && groups.push(o)); for (const g of groups) { const by = new Map(); for (const m of g.children) if (m.isMesh && !m.isInstancedMesh && !m.children.length && !keep.includes(m) && !Array.isArray(m.material)) by.has(m.material) ? by.get(m.material).push(m) : by.set(m.material, [m]); for (const [mat, list] of by) { if (list.length < 2) continue; const geos = list.map((m) => { m.updateMatrix(); let q = m.geometry.clone().applyMatrix4(m.matrix); if (q.index) q = q.toNonIndexed(); for (const k of Object.keys(q.attributes)) if (!["position", "normal", "uv"].includes(k)) q.deleteAttribute(k); q.clearGroups(); return q; }), one = new THREE.Mesh(mergeGeometries(geos), mat); one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow; one.userData = list[0].userData; g.remove(...list); g.add(one); } } return root; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z), col = (c) => new THREE.Color(c), TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
export const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const rbox = (w, h, d, r = 0.1, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.02, h / 2.02, d / 2.02));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), ball = (r, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b), tube = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), pill = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
export const put = (o, x = 0, y = 0, z = 0, p) => { o.position.set(x, y, z); if (p) p.add(o); return o; };
export const grp = (x, y, z, p) => put(new THREE.Group(), x, y, z, p);
export const NOISE = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
// mk(geometry, slot) returns a mesh. Slots: a body, b trim, c dark parts, d eyes.
export function bot(mk, o = {}) {
  const s = { head: "box", w: 1, legs: 1, ...o }, g = new THREE.Group(), body = grp(0, 1.5 * s.legs + 0.75, 0, g), add = (geo, k, x, y, z, p) => { const m = mk(geo, k); return put(m, x, y, z, p); };
  add(rbox(1.5 * s.w, 1.5, 1.0, 0.24), "a", 0, 0, 0, body); add(rbox(0.9 * s.w, 0.62, 0.1, 0.05), "b", 0, 0.16, 0.5, body); add(rbox(1.2 * s.w, 0.3, 0.86, 0.1), "c", 0, -0.84, 0, body); add(tube(0.1, 0.1, 0.06), "d", 0.26 * s.w, 0.16, 0.56, body).rotation.x = Math.PI / 2;
  const head = grp(0, 0.95, 0.03, body); add(tube(0.17, 0.2, 0.3), "c", 0, 0, 0, head);
  if (s.head === "ball") { add(ball(0.66), "a", 0, 0.62, 0, head).scale.set(1.12, 0.95, 1); add(ball(0.6), "c", 0, 0.62, 0.17, head).scale.set(0.95, 0.66, 0.9); } else { add(rbox(1.36, 0.98, 1.0, 0.26), "a", 0, 0.66, 0, head); add(rbox(1.08, 0.6, 0.12, 0.05), "c", 0, 0.66, 0.47, head); }
  const ez = s.head === "ball" ? 0.69 : 0.545, eyes = [-0.24, 0.24].map((x) => { const e = add(ball(0.115, 16, 12), "d", x, 0.66, ez, head); e.scale.z = 0.45; return e; });
  for (const x of [-1, 1]) add(tube(0.17, 0.17, 0.14), "b", x * 0.73, 0.66, 0, head).rotation.z = Math.PI / 2;
  add(tube(0.03, 0.03, 0.5, 8), "c", 0.3, 1.32, 0, head); add(ball(0.1, 14, 10), "b", 0.3, 1.6, 0, head);
  const limb = (x, y, L, r, p, foot) => { const up = grp(x, y, 0, p); add(ball(r * 1.35), "c", 0, 0, 0, up); add(pill(r, L * 0.5), "a", 0, -L * 0.36, 0, up); const lo = grp(0, -L * 0.72, 0, up); add(ball(r * 1.12), "c", 0, 0, 0, lo); add(pill(r * 0.92, L * 0.42), "b", 0, -L * 0.33, 0, lo); if (foot) add(rbox(0.52, 0.26, 0.84, 0.1), "c", 0, -L * 0.68, 0.14, lo); else { add(rbox(0.36, 0.26, 0.36, 0.08), "c", 0, -L * 0.62, 0, lo); for (const f of [-0.11, 0.11]) add(rbox(0.1, 0.28, 0.13, 0.04), "a", f, -L * 0.62 - 0.24, 0.05, lo); add(rbox(0.1, 0.22, 0.13, 0.04), "a", 0, -L * 0.62 - 0.2, -0.12, lo); } return { up, lo }; };
  const al = limb(-0.98 * s.w, 0.5, 1.35, 0.2, body), ar = limb(0.98 * s.w, 0.5, 1.35, 0.2, body), ll = limb(-0.38 * s.w, -0.9, 1.5 * s.legs, 0.23, body, 1), lr = limb(0.38 * s.w, -0.9, 1.5 * s.legs, 0.23, body, 1);
  const base = body.position.y;
  return { g, body, head, eyes, al, ar, ll, lr, walk(t, k = 1) { const a = Math.sin(t) * 0.55 * k; ll.up.rotation.x = -a; lr.up.rotation.x = a; ll.lo.rotation.x = Math.max(0, Math.sin(t + 1.9)) * 0.9 * k; lr.lo.rotation.x = Math.max(0, -Math.sin(t + 1.9)) * 0.9 * k; al.up.rotation.x = a * 0.8; ar.up.rotation.x = -a * 0.8; al.lo.rotation.x = ar.lo.rotation.x = -0.35; body.position.y = base + Math.abs(Math.cos(t)) * 0.12 * k - 0.1 * k; body.rotation.y = Math.sin(t) * 0.08 * k; } };
}
// The boy: one small figure who turns up in most of the worlds. Slots: s skin, h hair, t shirt, p shorts, k book.
export function boy(mk, sit) {
  const g = new THREE.Group(), add = (geo, k, x, y, z, p = g) => put(mk(geo, k), x, y, z, p), hip = grp(0, sit ? 0.12 : 0.62, 0, g);
  add(rbox(0.42, 0.52, 0.26, 0.1), "t", 0, 0.34, 0, hip); add(rbox(0.4, 0.2, 0.27, 0.08), "p", 0, 0.05, 0, hip);
  const head = grp(0, 0.82, 0.01, hip); add(ball(0.215), "s", 0, 0, 0, head); const hair = add(new THREE.SphereGeometry(0.232, 24, 14, 0, TAU, 0, 1.35), "h", 0, 0.012, -0.022, head); hair.rotation.x = -0.32;
  for (const x of [-1, 1]) { const l = grp(x * 0.11, 0, 0, hip); add(pill(0.075, 0.42), "s", 0, -0.28, 0, l); add(rbox(0.13, 0.09, 0.24, 0.04), "k", 0, -0.57, 0.05, l); if (sit) { l.rotation.x = -1.25; l.position.z = 0.1; } const a = grp(x * 0.26, 0.5, 0, hip); add(pill(0.06, 0.32), "s", 0, -0.2, 0, a); a.rotation.x = sit ? -1.0 : 0; a.rotation.z = sit ? x * -0.25 : x * 0.12; }
  if (sit) { const b = grp(0, 0.28, 0.42, hip); b.rotation.x = -0.7; for (const x of [-1, 1]) { const c = add(box(0.24, 0.32, 0.025), "k", x * 0.115, 0, 0, b); c.rotation.y = x * -0.35; } head.rotation.x = 0.35; }
  return { g, head };
}
export function lettering(text, font, weight, fill, { px = 260, gap = 0.94, align = "center", top = 0 } = {}) {
  const lines = text.split("\n"), c = document.createElement("canvas"), x = c.getContext("2d"), f = `${weight} ${px}px "${font}"`; x.font = f; const w = Math.max(...lines.map((l) => x.measureText(l).width)) + px * 0.3; c.width = Math.min(4096, w); c.height = px * (lines.length * gap + 0.55 + top); const k = c.width / w; x.font = f; x.fillStyle = fill; x.textBaseline = "alphabetic"; x.textAlign = align; x.scale(k, 1); lines.forEach((l, i) => x.fillText(l, align === "center" ? w / 2 : px * 0.15, px * (0.98 + top + i * gap)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { t, r: w / c.height };
}
export function sign(text, font, weight, fill, height, o) { const l = lettering(text, font, weight, fill, o), m = new THREE.Mesh(new THREE.PlaneGeometry(height * l.r, height), new THREE.MeshBasicMaterial({ map: l.t, transparent: true, toneMapped: false, fog: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = -1; return m; }
export function backdrop(frag, uniforms) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}", fragmentShader: "varying vec2 u;" + NOISE + frag })); m.frustumCulled = false; m.renderOrder = -10; return m; }
