// A drone seen from the side: two rotors, gravity, gusts, and a controller you can tune.
import { clamp, rng, gauss } from "./util.mjs";
const G = 9.81, M = 1, J = 0.022, ARM = 0.26, TMAX = 13;
export const GOOD = { p: 9, i: 5, d: 5 };
export class Drone {
  constructor(seed = 1) { this.r = rng(seed); this.x = this.y = this.vx = this.vy = this.a = this.w = 0; this.ix = this.iy = 0; this.t = 0; this.wind = 5; this.gust = 0; this.k = { ...GOOD }; this.goal = { x: 0, y: 0 }; this.T = [M * G / 2, M * G / 2]; this.crashed = false; this.err = 0; }
  step(dt = 1 / 240) {
    this.t += dt; const { p, i, d } = this.k;
    this.gust += (-this.gust * 0.9) * dt + gauss(this.r) * Math.sqrt(dt) * 0.75; const wind = this.wind * (0.65 + 0.35 * Math.sin(this.t * 0.6) + 0.5 * this.gust); this.force = wind;
    const ex = this.goal.x - this.x, ey = this.goal.y - this.y; this.err += (Math.hypot(ex, ey) - this.err) * (1 - Math.exp(-dt / 1.2));
    this.ix = clamp(this.ix + ex * dt, -4, 4); this.iy = clamp(this.iy + ey * dt, -4, 4);
    const ax = clamp(p * ex + i * this.ix - d * this.vx, -9, 9), ay = clamp(p * ey + i * this.iy - d * this.vy, -7, 9);
    // Tilt towards where the push is needed, then hold that tilt.
    const want = clamp(Math.atan2(-ax, G + ay), -0.75, 0.75), lift = clamp(M * (G + ay) / Math.max(0.6, Math.cos(this.a)), 1, 2 * TMAX), tq = J * (210 * (want - this.a) - 24 * this.w);
    this.T = [clamp(lift / 2 - tq / (2 * ARM), 0, TMAX), clamp(lift / 2 + tq / (2 * ARM), 0, TMAX)];
    const F = this.T[0] + this.T[1]; this.w += (((this.T[1] - this.T[0]) * ARM) / J) * dt; this.a += this.w * dt;
    this.vx += ((-Math.sin(this.a) * F + wind) / M - this.vx * 0.12) * dt; this.vy += ((Math.cos(this.a) * F) / M - G - this.vy * 0.12) * dt; this.x += this.vx * dt; this.y += this.vy * dt;
  }
  update(dt) { this.acc = (this.acc || 0) + dt; while (this.acc > 1 / 240) { this.acc -= 1 / 240; this.step(); } }
}
