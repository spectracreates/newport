// A drone show. Who flies where? Pick the pairing with the smallest total of squared distances and everyone can fly
// straight, at the same time, without crossing too close. (Turpin, Michael and Kumar, "CAPT", 2014.)
import { clamp } from "./util.mjs";
// Hungarian method. cost is an n by n flat array; returns the target for each drone.
export function assign(n, cost) {
  const u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) { p[0] = i; let j0 = 0; const min = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
    do { used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= n; j++) if (!used[j]) { const c = cost[(i0 - 1) * n + j - 1] - u[i0] - v[j]; if (c < min[j]) { min[j] = c; way[j] = j0; } if (min[j] < d) { d = min[j]; j1 = j; } } for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else min[j] -= d; j0 = j1; } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0); }
  const out = new Int32Array(n); for (let j = 1; j <= n; j++) out[p[j] - 1] = j - 1; return out;
}
// Choose n points from many, each as far as possible from the ones already chosen.
export function spread(points, n) { if (!points.length) return []; const d = new Float64Array(points.length).fill(Infinity), out = []; let k = 0; while (out.length < n && out.length < points.length) { out.push(points[k]); let b = 0; for (let i = 0; i < points.length; i++) { const q = (points[i][0] - points[k][0]) ** 2 + (points[i][1] - points[k][1]) ** 2; if (q < d[i]) d[i] = q; if (d[i] > d[b]) b = i; } k = b; } return out; }
export class Show {
  constructor(start) { this.pos = start.map((p) => p.slice()); this.from = this.to = this.pos; this.t = 1; this.T = 1; this.saved = 0; }
  fly(targets, speed = 7) {
    const n = this.pos.length, cost = new Float64Array(n * n); let naive = 0;
    for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { const a = this.pos[i], b = targets[j]; cost[i * n + j] = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; } naive += Math.sqrt(cost[i * n + i]); }
    const m = assign(n, cost); this.from = this.pos.map((p) => p.slice()); this.to = Array.from(m, (j) => targets[j]); this.pick = m; let far = 0, total = 0; for (let i = 0; i < n; i++) { const d = Math.sqrt(cost[i * n + m[i]]); far = Math.max(far, d); total += d; } this.saved = naive ? 1 - total / naive : 0; this.T = Math.max(1.6, (far / speed) * 1.5); this.t = 0;
  }
  update(dt) { if (this.t >= 1) return; this.t = clamp(this.t + dt / this.T, 0, 1); const e = this.t * this.t * (3 - 2 * this.t); for (let i = 0; i < this.pos.length; i++) for (let k = 0; k < 3; k++) this.pos[i][k] = this.from[i][k] + (this.to[i][k] - this.from[i][k]) * e; }
  gap() { let m = Infinity; for (let i = 0; i < this.pos.length; i++) for (let j = 0; j < i; j++) { const a = this.pos[i], b = this.pos[j], d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < m) m = d; } return Math.sqrt(m); }
}
