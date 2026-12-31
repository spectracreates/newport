// The humanoid: real parts, real joints, and motion recorded from a physics simulation.
import * as THREE from "three";
const M = THREE.Matrix4, V3 = THREE.Vector3, Q = THREE.Quaternion;
export async function load() {
  const get = async (u, k) => { const r = await fetch("/inside/" + u); if (!r.ok) throw new Error(u); return r[k](); };
  const [R, motion, hb, cb, fb] = await Promise.all([get("robot.json", "json"), get("motion.json", "json"), get("hero.bin", "arrayBuffer"), get("crowd.bin", "arrayBuffer"), get("far.bin", "arrayBuffer")]);
  const bodies = R.bodies.map((b) => ({ ...b, rest: new M().compose(new V3(...b.pos), new Q(b.q[1], b.q[2], b.q[3], b.q[0]), new V3(1, 1, 1)), axis: b.ax && new V3(...b.ax) })), id = Object.fromEntries(bodies.map((b, i) => [b.n.replace("_link", ""), i]));
  // join parts that move together and share a finish
  const geos = (meta, buf) => { const by = {}; for (const m of meta) (by[m.b + "|" + m.m] ||= []).push(m); return Object.entries(by).map(([k, list]) => { const nv = list.reduce((a, m) => a + m.v, 0), ni = list.reduce((a, m) => a + m.i, 0), P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), A = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, i = 0; for (const m of list) { const d = new DataView(buf, m.o, m.v * 12); for (let k = 0; k < m.v; k++) { const o = k * 12, w = v + k; for (let a = 0; a < 3; a++) { P[w * 3 + a] = m.lo[a] + (d.getUint16(o + a * 2, true) / 65535) * m.s[a]; N[w * 4 + a] = d.getInt8(o + 8 + a); } A[w * 4] = A[w * 4 + 1] = A[w * 4 + 2] = A[w * 4 + 3] = d.getUint8(o + 6); } const src = m.w === 4 ? new Uint32Array(buf, m.o + m.v * 12, m.i) : new Uint16Array(buf, m.o + m.v * 12, m.i); for (let k = 0; k < m.i; k++) I[i + k] = src[k] + v; v += m.v; i += m.i; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); g.setAttribute("ao", new THREE.BufferAttribute(A, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); const [b, mat] = k.split("|"); return { g, b: +b, dark: mat === "1" }; }); };
  return { bodies, id, motion, hero: geos(R.hero, hb), crowd: geos(R.crowd, cb), far: geos(R.far, fb) };
}
const LEG = ["hip_pitch", "hip_roll", "hip_yaw", "knee", "ankle_pitch", "ankle_roll"], ORDER = ["left", "right"].flatMap((s) => LEG.map((j) => `${s}_${j}`)), STAND = [-0.1, 0, 0, 0.3, -0.2, 0, -0.1, 0, 0, 0.3, -0.2, 0];
// One robot's pose: joint angles by body index, plus where the pelvis is.
export class Pose {
  constructor(R) { this.R = R; this.a = new Float32Array(R.bodies.length); this.root = new M(); this.w = R.bodies.map(() => new M()); this.legs = ORDER.map((n) => R.id[n]); this.p = new V3(); this.q = new Q(); }
  set(name, v) { this.a[this.R.id[name]] = v; }
  // clip frames hold x y z, quaternion w x y z, then the twelve leg joints
  legsFrom(clip, t, loop) { const F = clip.q, n = F.length, f = t * this.R.motion.fps, i = Math.floor(f), k = f - i, A = F[loop ? ((i % n) + n) % n : Math.min(n - 1, i)], B = F[loop ? (((i + 1) % n) + n) % n : Math.min(n - 1, i + 1)], m = (j) => A[j] + (B[j] - A[j]) * k; this.p.set(m(0), m(1), m(2)); this.q.set(m(4), m(5), m(6), m(3)).normalize(); for (let j = 0; j < 12; j++) this.a[this.legs[j]] = m(7 + j); }
  stand(k, h) { if (k <= 0) return; this.p.lerp(T1.set(0, 0, h), k); this.q.slerp(QI, k); for (let j = 0; j < 12; j++) this.a[this.legs[j]] += (STAND[j] - this.a[this.legs[j]]) * k; }
  solve() { const B = this.R.bodies; this.w[0].compose(this.p, this.q, ONE).premultiply(this.root); for (let i = 1; i < B.length; i++) { const b = B[i]; X.makeRotationAxis(b.axis || UP, this.a[i]); this.w[i].multiplyMatrices(this.w[b.p], b.rest).multiply(X); } }
}
const T1 = new V3(), QI = new Q(), ONE = new V3(1, 1, 1), X = new M(), UP = new V3(0, 0, 1);
