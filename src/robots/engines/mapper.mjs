// A rover that has never seen the building. It scans, draws what it sees, and heads for the nearest edge of the unknown.
import { rng, ray, wrap, clamp } from "./util.mjs";
export const W = 56, H = 34, RANGE = 10, RAYS = 140;
export function building(seed = 4) {
  const r = rng(seed), g = new Uint8Array(W * H), set = (x, y) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = 1; };
  for (let x = 0; x < W; x++) { set(x, 0); set(x, H - 1); } for (let y = 0; y < H; y++) { set(0, y); set(W - 1, y); }
  // Split rooms again and again; every wall gets a doorway two cells wide.
  (function split(x0, y0, x1, y1, n) { const w = x1 - x0, h = y1 - y0; if (n <= 0 || (w < 13 && h < 13)) return; if (w > h ? w >= 13 : h < 13) { const c = x0 + 6 + Math.floor(r() * (w - 12)), d = y0 + 1 + Math.floor(r() * (h - 3)); for (let y = y0; y <= y1; y++) if (y < d || y > d + 1) set(c, y); split(x0, y0, c, y1, n - 1); split(c, y0, x1, y1, n - 1); } else { const c = y0 + 6 + Math.floor(r() * (h - 12)), d = x0 + 1 + Math.floor(r() * (w - 3)); for (let x = x0; x <= x1; x++) if (x < d || x > d + 1) set(x, c); split(x0, y0, x1, c, n - 1); split(x0, c, x1, y1, n - 1); } })(0, 0, W - 1, H - 1, 4);
  for (let i = 0; i < 16; i++) { const x = 3 + Math.floor(r() * (W - 6)), y = 3 + Math.floor(r() * (H - 6)); let free = true; for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) if (g[(y + b) * W + x + a]) free = false; if (free) { set(x, y); if (r() < 0.6) set(x + 1, y); if (r() < 0.4) set(x, y + 1); } }
  return g;
}
export class Mapper {
  constructor(seed = 4) { this.world = building(seed); this.known = new Int8Array(W * H).fill(-1); const c = this.free(3, 3); this.x = c[0] + 0.5; this.y = c[1] + 0.5; this.a = 0; this.path = []; this.hits = []; this.travel = 0; this.done = false; this.speed = 5; this.think = 0; this.scan(); }
  free(x, y) { for (let r = 0; r < 20; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (!this.wall(x + a, y + b)) return [x + a, y + b]; return [x, y]; }
  wall(x, y) { return x < 0 || y < 0 || x >= W || y >= H || this.world[y * W + x] === 1; }
  toggle(x, y, v) { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1 || Math.hypot(x + 0.5 - this.x, y + 0.5 - this.y) < 1.5) return; this.world[y * W + x] = v; this.done = false; }
  scan() {
    this.hits.length = 0; const solid = (x, y) => this.wall(x, y);
    for (let i = 0; i < RAYS; i++) { const a = this.a + (i / RAYS) * 6.28318, d = ray(solid, this.x, this.y, a, RANGE), dx = Math.cos(a), dy = Math.sin(a);
      for (let k = 0; k < d - 0.05; k += 0.4) this.known[Math.floor(this.y + dy * k) * W + Math.floor(this.x + dx * k)] = 0;
      if (d < RANGE) { const x = Math.floor(this.x + dx * (d + 0.02)), y = Math.floor(this.y + dy * (d + 0.02)); if (this.wall(x, y) && x >= 0 && y >= 0 && x < W && y < H) this.known[y * W + x] = 1; } this.hits.push([this.x + dx * d, this.y + dy * d, d < RANGE]); }
  }
  // Breadth-first over what it knows, stopping at the first cell that touches the unknown.
  plan() {
    const s = Math.floor(this.y) * W + Math.floor(this.x), from = new Int32Array(W * H).fill(-1), q = [s]; from[s] = s;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0;
      if (c !== s && [1, -1, W, -W].some((o) => this.known[c + o] === -1)) { const p = []; for (let n = c; n !== s; n = from[n]) p.push(n); return p.reverse(); }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = c + dx + dy * W; if (this.known[n] !== 0 || from[n] >= 0) continue; if (dx && dy && (this.known[y * W + x + dx] !== 0 || this.known[(y + dy) * W + x] !== 0)) continue; from[n] = c; q.push(n); } }
    return null;
  }
  update(dt) {
    let left = this.speed * dt; if (this.done) { this.scan(); if (this.plan()) this.done = false; return; }
    while (left > 1e-6) {
      if (!this.path.length) { const p = this.plan(); if (!p) { this.done = true; break; } this.path = p; }
      const n = this.path[0]; if (this.world[n]) { this.path = []; this.scan(); break; }
      const dx = (n % W) + 0.5 - this.x, dy = ((n / W) | 0) + 0.5 - this.y, d = Math.hypot(dx, dy), m = Math.min(d, left); this.a = wrap(this.a + clamp(wrap(Math.atan2(dy, dx) - this.a), -9 * dt, 9 * dt));
      if (d > 0) { this.x += (dx / d) * m; this.y += (dy / d) * m; } this.travel += m; left -= Math.max(m, 1e-6);
      if (d - m < 1e-6) { this.path.shift(); this.scan(); const end = this.path[this.path.length - 1]; if (end !== undefined && ![1, -1, W, -W].some((o) => this.known[end + o] === -1)) this.path = []; }
    }
  }
  coverage() { let k = 0, t = 0; const seen = new Uint8Array(W * H), q = [Math.floor(this.y) * W + Math.floor(this.x)]; seen[q[0]] = 1; while (q.length) { const c = q.pop(); t++; if (this.known[c] === 0) k++; for (const o of [1, -1, W, -W]) if (!seen[c + o] && !this.world[c + o]) { seen[c + o] = 1; q.push(c + o); } } return k / t; }
}
