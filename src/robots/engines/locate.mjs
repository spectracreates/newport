// A robot with a map but no idea where it is. A thousand guesses, and the bad ones die off.
import { rng, gauss, ray, wrap, clamp } from "./util.mjs";
export const W = 44, H = 26, RANGE = 14, BEAMS = 14;
const PLAN = [[0, 9, 13, 9], [17, 9, 30, 9], [34, 9, 43, 9], [0, 16, 8, 16], [12, 16, 26, 16], [30, 16, 43, 16], [13, 0, 13, 4], [13, 7, 13, 9], [25, 0, 25, 9], [34, 0, 34, 3], [34, 6, 34, 9], [9, 16, 9, 21], [21, 19, 21, 25], [32, 16, 32, 20], [32, 23, 32, 25], [17, 3, 19, 3], [38, 20, 40, 22], [4, 20, 5, 22], [28, 3, 28, 5], [15, 21, 16, 21], [39, 4, 40, 4], [4, 4, 7, 4], [26, 21, 27, 23]];
export const MAP = new Uint8Array(W * H);
for (let x = 0; x < W; x++) MAP[x] = MAP[(H - 1) * W + x] = 1; for (let y = 0; y < H; y++) MAP[y * W] = MAP[y * W + W - 1] = 1;
for (const [a, b, c, d] of PLAN) for (let y = b; y <= d; y++) for (let x = a; x <= c; x++) MAP[y * W + x] = 1;
export const solid = (x, y) => x < 0 || y < 0 || x >= W || y >= H || MAP[y * W + x] === 1;
export class Locator {
  constructor(n = 1400, seed = 5) { this.r = rng(seed); this.n = n; [this.x, this.y] = this.spot(); this.a = this.r() * 6.28; this.slow = this.fast = 0; this.P = []; this.scatter(); this.path = []; this.since = 0; this.est = { x: 0, y: 0, a: 0, spread: 99 }; this.beams = []; this.look(); }
  spot() { for (;;) { const x = 1 + this.r() * (W - 2), y = 1 + this.r() * (H - 2); if (!solid(Math.floor(x), Math.floor(y))) return [x, y]; } }
  guess() { const [x, y] = this.spot(); return { x, y, a: this.r() * 6.28318, w: 1 }; }
  scatter() { this.P = Array.from({ length: this.n }, () => this.guess()); }
  kidnap(x, y) { if (solid(Math.floor(x), Math.floor(y))) return false; this.x = x; this.y = y; this.a = this.r() * 6.28; this.path = []; return true; }
  look() { this.beams = Array.from({ length: BEAMS }, (_, i) => { const o = (i / BEAMS) * 6.28318; return [o, clamp(ray(solid, this.x, this.y, this.a + o, RANGE) + gauss(this.r) * 0.12, 0, RANGE)]; }); }
  route() { const t = this.spot(), s = Math.floor(this.y) * W + Math.floor(this.x), g = Math.floor(t[1]) * W + Math.floor(t[0]), from = new Int32Array(W * H).fill(-1), q = [s]; from[s] = s; for (let i = 0; i < q.length && from[g] < 0; i++) for (const o of [1, -1, W, -W]) { const n = q[i] + o; if (!MAP[n] && from[n] < 0) { from[n] = q[i]; q.push(n); } } if (from[g] < 0) return; const p = []; for (let c = g; c !== s; c = from[c]) p.push(c); this.path = p.reverse(); }
  update(dt) {
    if (!this.path.length) this.route(); let v = 0, w = 0; const n = this.path[0];
    if (n !== undefined) { const dx = (n % W) + 0.5 - this.x, dy = ((n / W) | 0) + 0.5 - this.y, e = wrap(Math.atan2(dy, dx) - this.a); w = clamp(e * 5, -4, 4); v = Math.abs(e) < 0.6 ? 3.2 : 0; if (Math.hypot(dx, dy) < 0.3) this.path.shift(); }
    const nx = this.x + Math.cos(this.a) * v * dt, ny = this.y + Math.sin(this.a) * v * dt; if (!solid(Math.floor(nx), Math.floor(ny))) { this.x = nx; this.y = ny; } else { v = 0; this.path = []; } this.a = wrap(this.a + w * dt);
    // Every guess copies the wheels, with a little slip.
    const root = Math.sqrt(dt); for (const p of this.P) { const pv = v * dt + gauss(this.r) * 0.09 * root * (v ? 1 : 0.2); p.a += w * dt + gauss(this.r) * 0.09 * root; p.x += Math.cos(p.a) * pv; p.y += Math.sin(p.a) * pv; }
    this.since += dt; if (this.since > 0.12) { this.since = 0; this.sense(); }
  }
  sense() {
    this.look(); let sum = 0;
    for (const p of this.P) { if (solid(Math.floor(p.x), Math.floor(p.y))) { p.w = 1e-9; continue; } let l = 0; for (const [o, d] of this.beams) { const e = Math.min(3, Math.abs(ray(solid, p.x, p.y, p.a + o, RANGE) - d)); l -= (e * e) / (2 * 0.75 * 0.75); } p.w = Math.exp(l / 3); sum += p.w; }
    const avg = sum / this.n; this.slow += 0.03 * (avg - this.slow); this.fast += 0.3 * (avg - this.fast); const fresh = clamp(1 - this.fast / (this.slow || 1), 0, 0.25);
    // Keep the good guesses, copy the best ones, and sprinkle in new ones when the view stops making sense.
    const out = [], step = sum / this.n; let u = this.r() * step, c = this.P[0].w, i = 0; for (let k = 0; k < this.n; k++) { while (u > c && i < this.n - 1) c += this.P[++i].w; const p = this.P[i]; out.push(this.r() < fresh || !(sum > 0) ? this.guess() : { x: p.x + gauss(this.r) * 0.03, y: p.y + gauss(this.r) * 0.03, a: p.a + gauss(this.r) * 0.015, w: 1 }); u += step; } this.P = out;
    // The answer is the middle of the biggest crowd.
    const bins = new Map(); for (const p of out) { const k = ((p.y / 3) | 0) * 99 + ((p.x / 3) | 0); bins.set(k, (bins.get(k) || 0) + 1); } let bk = 0, bn = 0; bins.forEach((v, k) => { if (v > bn) { bn = v; bk = k; } }); const cx = ((bk % 99) + 0.5) * 3, cy = (((bk / 99) | 0) + 0.5) * 3; let x = 0, y = 0, s = 0, co = 0, m = 0; for (const p of out) if (Math.abs(p.x - cx) < 3 && Math.abs(p.y - cy) < 3) { x += p.x; y += p.y; s += Math.sin(p.a); co += Math.cos(p.a); m++; } this.est = { x: x / m, y: y / m, a: Math.atan2(s, co), share: m / this.n };
  }
  error() { return Math.hypot(this.est.x - this.x, this.est.y - this.y); }
}
