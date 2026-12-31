// Real physics in the page. MuJoCo does the bodies, contacts and motors; the code here is the robots' own software.
const half = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : e === 31 ? s * Infinity : s * (1 + f / 1024) * 2 ** (e - 15); };
// A trained policy: four layers with the "swish" curve between them. Numbers in, joint targets out.
export class Policy {
  constructor(buf) { const h = new Uint16Array(buf, 0, 8), sh = [...h].filter(Boolean), u = new Uint16Array(buf, 16), a = Float32Array.from(u, half); let o = 0; const take = (n) => a.subarray(o, (o += n)); this.sub = take(sh[0]); this.mul = take(sh[0]); this.L = []; for (let i = 1; i < sh.length; i++) this.L.push({ n: sh[i - 1], m: sh[i], w: take(sh[i - 1] * sh[i]), b: take(sh[i]), y: new Float32Array(sh[i]) }); this.out = new Float32Array(sh.at(-1) / 2); this.x = new Float32Array(sh[0]); }
  run(obs) { let x = this.x; for (let i = 0; i < x.length; i++) x[i] = (obs[i] - this.sub[i]) * this.mul[i]; this.L.forEach((l, k) => { const y = l.y; y.set(l.b); for (let i = 0; i < l.n; i++) { const v = x[i]; if (v === 0) continue; const r = i * l.m; for (let j = 0; j < l.m; j++) y[j] += v * l.w[r + j]; } if (k < this.L.length - 1) for (let j = 0; j < l.m; j++) y[j] = y[j] / (1 + Math.exp(-y[j])); x = y; }); for (let j = 0; j < this.out.length; j++) this.out[j] = Math.tanh(x[j]); return this.out; }
}
const id = (mj, m, t, n) => mj.mj_name2id(m, mj.mjtObj[t].value ?? mj.mjtObj[t], n);
export class World {
  constructor(mj, xml) { this.mj = mj; this.m = mj.MjModel.from_xml_string(xml); this.d = new mj.MjData(this.m); this.dt = this.m.opt.timestep; this.acc = 0; this.n = 0; }
  body(n) { return id(this.mj, this.m, "mjOBJ_BODY", n); } site(n) { return id(this.mj, this.m, "mjOBJ_SITE", n); } joint(n) { return id(this.mj, this.m, "mjOBJ_JOINT", n); } geom(n) { return id(this.mj, this.m, "mjOBJ_GEOM", n); }
  sensor(n) { const i = id(this.mj, this.m, "mjOBJ_SENSOR", n), a = this.m.sensor_adr[i]; return () => this.d.sensordata.subarray(a, a + this.m.sensor_dim[i]); }
  key(q) { this.mj.mj_resetData(this.m, this.d); this.d.qpos.set(q); this.mj.mj_forward(this.m, this.d); }
  // advance by real seconds; every physics step calls control() first
  run(sec, max = 40) { this.acc += sec; let k = 0; while (this.acc >= this.dt && k++ < max) { this.control?.(); this.mj.mj_step(this.m, this.d); this.acc -= this.dt; this.n++; } if (k >= max) this.acc = 0; this.after?.(); return k; }
  push(b, x, y, z) { const f = this.d.xfrc_applied; f[b * 6] = x; f[b * 6 + 1] = y; f[b * 6 + 2] = z; }
  free() { this.d.delete(); this.m.delete(); }
}
const LEGS = [-0.312, 0, 0, 0.669, -0.363, 0], G1Q = [0, 0, 0.755, 1, 0, 0, 0, ...LEGS, ...LEGS, 0, 0, 0.073, 0.2, 0.2, 0, 0.6, 0, 0, 0, 0.2, -0.2, 0, 0.6, 0, 0, 0], BALL = (i) => [3 + i, 30, 0.11, 1, 0, 0, 0];
const heading = (q) => Math.atan2(2 * (q[3] * q[6] + q[4] * q[5]), 1 - 2 * (q[5] ** 2 + q[6] ** 2));
class Walker extends World {
  start(home, hold, subs, imu, vel, gyro) { this.home = home; this.def = Float64Array.from(hold); this.subs = subs; this.imu = this.site(imu); this.vel = this.sensor(vel); this.gyro = this.sensor(gyro); this.cmd = [0, 0, 0]; this.last = new Float32Array(hold.length); this.shoves = []; this.down = 0; this.reset(); }
  reset() { this.key(this.home); this.d.ctrl.set(this.def); this.last.fill(0); this.down = 0; this.shoves = []; this.phase = [0, Math.PI]; this.d.xfrc_applied.fill(0); }
  shove(f, a, t = 0.15) { this.shoves.push({ x: Math.cos(a) * f, y: Math.sin(a) * f, t }); }
  gravity() { const R = this.d.site_xmat, o = this.imu * 9; return [-R[o + 6], -R[o + 7], -R[o + 8]]; }
  get heading() { return heading(this.d.qpos); } get speed() { const v = this.d.qvel; return Math.hypot(v[0], v[1]); }
  forces() { let x = 0, y = 0; for (const s of this.shoves) if (s.t > 0) { x += s.x; y += s.y; s.t -= this.dt; } this.shoves = this.shoves.filter((s) => s.t > 0); this.push(this.hitBody, x, y, 0); }
}
// The humanoid. 29 motors, 103 numbers seen, 50 decisions a second.
export class Humanoid extends Walker {
  constructor(mj, xml, pol) { super(mj, xml); this.pol = new Policy(pol); this.hitBody = this.body("torso_link"); this.balls = [0, 1, 2].map((i) => this.body("ball" + i)); this.start([...G1Q, ...BALL(0), ...BALL(1), ...BALL(2)], G1Q.slice(7), 10, "imu_in_pelvis", "local_linvel_pelvis", "gyro_pelvis"); this.obs = new Float32Array(103); this.dead = false; }
  get fallen() { return this.d.qpos[2] < 0.42 || this.gravity()[2] > -0.45; }
  control() { this.forces(); if (this.n % this.subs) return; const { d, obs: o, def, last } = this, g = this.gravity(); let i = 0; for (const a of [this.vel(), this.gyro(), g, this.cmd]) for (const v of a) o[i++] = v; for (let j = 0; j < 29; j++) o[i++] = d.qpos[7 + j] - def[j]; for (let j = 0; j < 29; j++) o[i++] = d.qvel[6 + j]; for (let j = 0; j < 29; j++) o[i++] = last[j]; for (const p of this.phase) o[i++] = Math.cos(p); for (const p of this.phase) o[i++] = Math.sin(p); const y = this.pol.run(o); last.set(y); const c = d.ctrl; if (this.fallen) { this.down += 0.02; if (this.down > 0.35) this.dead = true; } else { this.down = 0; this.dead = false; } for (let j = 0; j < 29; j++) c[j] = this.dead ? d.qpos[7 + j] * 0.9 + def[j] * 0.1 : y[j] * 0.5 + def[j]; this.phase = this.phase.map((p) => ((p + 2 * Math.PI * 1.5 * 0.02 + Math.PI) % (2 * Math.PI)) - Math.PI); }
  throwBall(k, from, vel) { const a = 36 + k * 7, v = 35 + k * 6, q = this.d.qpos, w = this.d.qvel; from.forEach((x, i) => (q[a + i] = x)); vel.forEach((x, i) => (w[v + i] = x)); w[v + 3] = 8; }
}
const DOG = [0.1, 0.9, -1.8, -0.1, 0.9, -1.8, 0.1, 0.9, -1.8, -0.1, 0.9, -1.8];
export class Dog extends Walker {
  constructor(mj, xml, pol) { super(mj, xml); this.pol = new Policy(pol); this.hitBody = this.body("trunk"); this.N = 160; this.size = 8; this.holes = []; this.start([0, 0, 0.3, 1, 0, 0, 0, ...DOG], DOG, 5, "imu", "local_linvel", "gyro"); this.obs = new Float32Array(48); }
  get fallen() { return this.gravity()[2] > -0.35; }
  height(x, y) { let h = 0; for (const p of this.holes) { const d = Math.hypot(x - p.x, y - p.y) / p.r; if (d < 1) h = Math.min(h, -p.d * Math.min(1, (1 - d * d) * 2.2)); } return h; }
  road(holes) { this.holes = holes; const H = this.m.hfield_data, N = this.N; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) H[r * N + c] = 1 + this.height((c / (N - 1) * 2 - 1) * this.size, (r / (N - 1) * 2 - 1) * this.size) / 0.25; this.mj.mj_forward(this.m, this.d); }
  control() { this.forces(); if (this.n % this.subs) return; const { d, obs: o, def, last } = this, g = this.gravity(); let i = 0; for (const a of [this.vel(), this.gyro(), g]) for (const v of a) o[i++] = v; for (let j = 0; j < 12; j++) o[i++] = d.qpos[7 + j] - def[j]; for (let j = 0; j < 12; j++) o[i++] = d.qvel[6 + j]; for (let j = 0; j < 12; j++) o[i++] = last[j]; for (const v of this.cmd) o[i++] = v; const y = this.pol.run(o); last.set(y); for (let j = 0; j < 12; j++) d.ctrl[j] = y[j] * 0.5 + def[j]; if (this.fallen) this.down += 0.02; else this.down = 0; }
}
// The drone. Position error becomes a tilt, tilt error becomes torque, torque becomes four rotor speeds.
export class Quad extends World {
  constructor(mj, xml) { super(mj, xml); this.target = [0, 0, 1.2]; this.k = { p: 6, i: 2.5, d: 4.5 }; this.wind = 0; this.dir = 0; this.sum = [0, 0, 0]; this.gust = [0, 0]; this.b = 1; this.mass = 1.325; this.reset(); }
  reset() { this.key([0, 0, 1.2, 1, 0, 0, 0]); this.sum = [0, 0, 0]; this.crashed = false; }
  get error() { const p = this.d.qpos, t = this.target; return Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]); }
  control() { const { d, k, target: t } = this, p = d.qpos, v = d.qvel, dt = this.dt; for (let i = 0; i < 2; i++) this.gust[i] += (-this.gust[i] * 0.9 + (Math.random() - 0.5) * 60 * Math.sqrt(dt)) * dt * 5; const w = this.wind, cx = Math.cos(this.dir), sy = Math.sin(this.dir), wx = w * cx * (1 + this.gust[0] * 0.5) - v[0], wy = w * sy * (1 + this.gust[1] * 0.5) - v[1], wz = -v[2], W = Math.hypot(wx, wy, wz), c = 0.5 * 1.225 * 0.055 * W; this.push(this.b, c * wx, c * wy, c * wz); if (this.crashed) { d.ctrl.fill(0); return; } const a = [0, 0, 9.81]; for (let i = 0; i < 3; i++) { const e = t[i] - p[i]; if (k.i > 0) this.sum[i] = Math.max(-3, Math.min(3, this.sum[i] + e * dt)); else this.sum[i] = 0; a[i] += Math.max(-9, Math.min(9, k.p * Math.max(-1.5, Math.min(1.5, e)) + k.i * this.sum[i] - k.d * v[i])); }
    const n = Math.hypot(...a), z = a.map((q) => q / n), R = d.xmat, o = this.b * 9, up = [R[o + 2], R[o + 5], R[o + 8]], F = Math.max(2, this.mass * (a[0] * up[0] + a[1] * up[1] + a[2] * up[2])), ex = up[1] * z[2] - up[2] * z[1], ey = up[2] * z[0] - up[0] * z[2], ez = up[0] * z[1] - up[1] * z[0], bx = R[o] * ex + R[o + 3] * ey + R[o + 6] * ez, by = R[o + 1] * ex + R[o + 4] * ey + R[o + 7] * ez, q = p.subarray(3, 7), yaw = Math.atan2(2 * (q[0] * q[3] + q[1] * q[2]), 1 - 2 * (q[2] ** 2 + q[3] ** 2)), tx = 3.2 * bx - 0.42 * v[3], ty = 3.2 * by - 0.42 * v[4], tz = -0.35 * yaw - 0.25 * v[5], T = F / 4, r = tx / (4 * 0.18), s = ty / (4 * 0.14), u = tz / (4 * 0.0201); [T - r + s - u, T + r + s + u, T + r - s - u, T - r - s + u].forEach((f, i) => (d.ctrl[i] = Math.max(0, Math.min(13, f)))); if (p[2] < 0.12 && Math.abs(up[2]) < 0.6) this.crashed = true; }
}
// The arm. It feels its way with joint motors and holds crates by friction alone.
export class Arm extends World {
  constructor(mj, xml) { super(mj, xml); this.site_ = this.site("grip"); this.hand = this.body("hand"); this.crates = [0, 1, 2, 3, 4].map((i) => this.body("crate" + i)); this.adr = this.crates.map((b) => this.m.jnt_qposadr[this.m.body_jntadr[b]]); this.jp = new mj.DoubleBuffer(3 * this.m.nv); this.jr = new mj.DoubleBuffer(3 * this.m.nv); this.q0 = [0, -0.35, 0, -2.2, 0, 1.9, 0.785]; this.reset(); }
  reset() { this.key([...this.q0, 0.04, 0.04, ...[[0.5, -0.24], [0.5, 0], [0.5, 0.24], [0.36, 0.36], [0.36, -0.36]].flatMap(([x, y]) => [x, y, 0.0255, 1, 0, 0, 0])]); this.want = [...this.q0]; this.grip = 255; this.goal = null; this.apply(); }
  apply() { for (let i = 0; i < 7; i++) this.d.ctrl[i] = this.want[i]; this.d.ctrl[7] = this.grip; }
  tip() { const p = this.d.site_xpos, o = this.site_ * 3; return [p[o], p[o + 1], p[o + 2]]; }
  crate(i) { const p = this.d.xpos, o = this.crates[i] * 3; return [p[o], p[o + 1], p[o + 2]]; }
  // move the commanded joints so the fingertips head for goal, pointing straight down
  servo(goal, speed = 0.55) { const { m, d, mj } = this, nv = m.nv; mj.mj_jacSite(m, d, this.jp, this.jr, this.site_); const P = this.jp.GetView(), R = this.jr.GetView(), t = this.tip(), X = d.site_xmat, o = this.site_ * 9, e = goal.map((g, i) => g - t[i]), n = Math.hypot(...e), k = Math.min(speed, n * 9) / (n || 1), z = [X[o + 2], X[o + 5], X[o + 8]], x = [X[o], X[o + 3], X[o + 6]], er = [-z[1], z[0], 0].map((v) => v * 6); /* turn the hand until it points straight down */ const yaw = Math.atan2(x[1], x[0]); er[2] -= 0.9 * Math.sin(4 * yaw); const v = [...e.map((q) => q * k), ...er], J = []; for (let r = 0; r < 6; r++) { J.push([]); for (let c = 0; c < 7; c++) J[r].push(r < 3 ? P[r * nv + c] : R[(r - 3) * nv + c]); } const A = J.map((a, i) => J.map((b, j) => a.reduce((s, q, c) => s + q * b[c], 0) + (i === j ? 0.0025 : 0))), y = solve(A, v); for (let c = 0; c < 7; c++) { let dq = 0; for (let r = 0; r < 6; r++) dq += J[r][c] * y[r]; dq += (this.q0[c] - d.qpos[c]) * (c === 2 ? 0.4 : 0); this.want[c] = Math.max(d.qpos[c] - 0.12, Math.min(d.qpos[c] + 0.12, this.want[c] + Math.max(-2.2, Math.min(2.2, dq)) * 0.01)); } return n; }
  control() { if (this.n % 5 === 0) { this.plan?.(); if (this.goal) this.left = this.servo(this.goal, this.speed); this.apply(); } }
}
function solve(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r; [M[i], M[p]] = [M[p], M[i]]; for (let r = i + 1; r < n; r++) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; } } const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; } return x; }
