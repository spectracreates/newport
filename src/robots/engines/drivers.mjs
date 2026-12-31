// Forty drivers with tiny random brains. The ones that get furthest have children, with small mistakes.
import { rng, gauss, clamp, wrap } from "./util.mjs";
export const W = 320, H = 190, WIDE = 13;
const IN = 6, HID = 7, OUT = 2, GENES = (IN + 1) * HID + (HID + 1) * OUT, LOOK = [-1.2, -0.55, 0, 0.55, 1.2];
export const TRACKS = [[[60, 150], [40, 90], [70, 36], [130, 48], [160, 92], [205, 74], [225, 32], [280, 44], [286, 108], [250, 152], [196, 138], [150, 158], [104, 134]]];
export class Track {
  constructor(pts) {
    // Closed smooth curve through the points, resampled evenly.
    const raw = [], n = pts.length; for (let i = 0; i < n; i++) { const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((o) => pts[(i + o + n) % n]); for (let k = 0; k < 24; k++) { const t = k / 24, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3); raw.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } }
    this.line = [raw[0]]; let left = 2; for (let i = 0; i < raw.length; i++) { let a = raw[i]; const b = raw[(i + 1) % raw.length]; let d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (d >= left) { a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d]; this.line.push(a); d -= left; left = 2; } left -= d; }
    this.road = new Uint8Array(W * H); for (const [x, y] of this.line) for (let b = -WIDE; b <= WIDE; b++) for (let a = -WIDE; a <= WIDE; a++) { const cx = Math.round(x + a), cy = Math.round(y + b); if (a * a + b * b <= WIDE * WIDE && cx >= 0 && cy >= 0 && cx < W && cy < H) this.road[cy * W + cx] = 1; }
  }
  on(x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && this.road[y * W + x] === 1; }
  see(x, y, a) { const dx = Math.cos(a) * 2, dy = Math.sin(a) * 2; let d = 0; while (d < 35 && this.on(x, y)) { x += dx; y += dy; d++; } return d / 35; }
}
export function think(g, inp) { let k = 0; const h = []; for (let i = 0; i < HID; i++) { let s = g[k++]; for (let j = 0; j < IN; j++) s += g[k++] * inp[j]; h.push(Math.tanh(s)); } const o = []; for (let i = 0; i < OUT; i++) { let s = g[k++]; for (let j = 0; j < HID; j++) s += g[k++] * h[j]; o.push(Math.tanh(s)); } return o; }
export class School {
  constructor(track, seed = 11, n = 40) { this.track = track; this.r = rng(seed); this.n = n; this.gen = 1; this.best = 0; this.history = []; this.genes = Array.from({ length: n }, () => Array.from({ length: GENES }, () => gauss(this.r) * 0.9)); this.spawn(); }
  spawn() { const [a, b] = this.track.line, ang = Math.atan2(b[1] - a[1], b[0] - a[0]); this.time = 0; this.cars = this.genes.map((g) => ({ g, x: a[0], y: a[1], a: ang, v: 10, at: 0, far: 0, stuck: 0, alive: true, laps: 0 })); }
  step(dt = 1 / 30) {
    this.time += dt; const L = this.track.line, n = L.length; let live = 0;
    for (const c of this.cars) { if (!c.alive) continue; live++; const inp = LOOK.map((o) => this.track.see(c.x, c.y, c.a + o)); inp.push(c.v / 90); const [st, th] = think(c.g, inp); c.st = st; c.a = wrap(c.a + st * 3.4 * dt * clamp(c.v / 25, 0, 1)); c.v = clamp(c.v + (th > 0 ? th * 60 : th * 110) * dt, 0, 90); c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
      let bd = Infinity, bi = 0; for (let k = -4; k <= 8; k++) { const p = L[(((c.at + k) % n) + n) % n], d = (p[0] - c.x) ** 2 + (p[1] - c.y) ** 2; if (d < bd) { bd = d; bi = k; } } c.at += bi; if (c.at > c.far) { c.far = c.at; c.stuck = 0; } else c.stuck += dt; c.laps = Math.floor(c.far / n);
      if (!this.track.on(c.x, c.y) || c.stuck > 1.6) c.alive = false; }
    if (!live || this.time > 26) this.breed();
  }
  breed() {
    const s = this.cars.slice().sort((a, b) => b.far - a.far), top = s.slice(0, 8), n = this.track.line.length; this.last = { far: s[0].far / n, finished: s.filter((c) => c.laps >= 1).length }; this.best = Math.max(this.best, s[0].far / n); this.history.push(s[0].far / n);
    const amt = this.last.far >= 1 ? 0.12 : 0.32; this.genes = top.slice(0, 4).map((c) => c.g); while (this.genes.length < this.n) { const a = top[Math.floor(this.r() ** 1.6 * 8)].g, b = top[Math.floor(this.r() ** 1.6 * 8)].g, mix = this.r() < 0.5; this.genes.push(a.map((v, i) => (mix && this.r() < 0.4 ? b[i] : v) + (this.r() < 0.35 ? gauss(this.r) * amt : 0))); } this.gen++; this.spawn();
  }
  leader() { return this.cars.reduce((m, c) => (c.far > m.far ? c : m)); }
}
