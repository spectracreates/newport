// A two-wheeled robot is a broomstick on a cart. The gains come from solving for the best trade-off, not from guessing.
import { clamp } from "./util.mjs";
const G = 9.81, MC = 1.1, MP = 0.45, L = 0.75, FMAX = 26, DT = 1 / 240;
export function accel(s, F) { const [, v, a, w] = s, sn = Math.sin(a), c = Math.cos(a), tot = MC + MP, tmp = (F + MP * L * w * w * sn) / tot, aa = (G * sn - c * tmp) / (L * (4 / 3 - (MP * c * c) / tot)); return [v, tmp - (MP * L * aa * c) / tot - v * 0.05, w, aa - w * 0.02]; }
export function solveGains(q = [6, 1.2, 40, 2], r = 0.06, dt = 0.01) {
  // Linearise by nudging each state, then iterate the Riccati equation until it settles.
  const e = 1e-5, A = [0, 1, 2, 3].map(() => [0, 0, 0, 0]), B = accel([0, 0, 0, 0], e).map((v) => (v / e) * dt);
  for (let j = 0; j < 4; j++) { const s = [0, 0, 0, 0]; s[j] = e; const d = accel(s, 0); for (let i = 0; i < 4; i++) A[i][j] = (i === j ? 1 : 0) + (d[i] / e) * dt; }
  let P = q.map((v, i) => q.map((_, j) => (i === j ? v : 0))), K = [0, 0, 0, 0]; const mul = (X, Y) => X.map((row) => Y[0].map((_, j) => row.reduce((t, v, k) => t + v * Y[k][j], 0))), T = (X) => X[0].map((_, j) => X.map((row) => row[j]));
  for (let n = 0; n < 3000; n++) { const PA = mul(P, A), PB = P.map((row) => row.reduce((t, v, k) => t + v * B[k], 0)), S = r + B.reduce((t, v, k) => t + v * PB[k], 0); K = [0, 1, 2, 3].map((j) => B.reduce((t, v, k) => t + v * PA[k][j], 0) / S); const APA = mul(T(A), PA); P = APA.map((row, i) => row.map((v, j) => v - PB.reduce((t, b, k) => t + A[k][i] * b, 0) * K[j] + (i === j ? q[i] : 0))); }
  return K;
}
export class Balancer {
  constructor() { this.K = solveGains(); this.reset(); this.auto = true; this.push = 0; this.goal = 0; }
  reset() { this.s = [0, 0, 0.02, 0]; this.fallen = false; this.time = 0; this.F = 0; this.load = 0; }
  kick(w) { this.s[3] += w; }
  step() {
    const s = this.s; if (this.fallen) return; this.time += DT;
    this.F = clamp(this.auto ? -(this.K[0] * clamp(s[0] - this.goal, -1.2, 1.2) + this.K[1] * s[1] + this.K[2] * s[2] + this.K[3] * s[3]) : this.push * 15, -FMAX, FMAX);
    const d = accel(s, this.F); s[1] += d[1] * DT; s[3] += d[3] * DT; s[0] += s[1] * DT; s[2] += s[3] * DT;
    if (Math.abs(s[2]) > 1.35) { this.fallen = true; s[1] = s[3] = 0; s[2] = Math.sign(s[2]) * 1.4; }
  }
  update(dt) { this.acc = (this.acc || 0) + dt; while (this.acc > DT) { this.acc -= DT; this.step(); } }
}
