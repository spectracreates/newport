// Three ways to find a route on the same map. Cells: 0 road, 1 blocked, 2 go-slow (costs five times as much).
import { rng, Heap } from "./util.mjs";
export const W = 40, H = 26;
const cost = (v) => (v === 2 ? 5 : 1), DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
export function city(seed = 3) { const r = rng(seed), g = new Uint8Array(W * H); for (let y = 2; y < H - 3; y += 6) for (let x = 3; x < W - 5; x += 7) { const w = 3 + Math.floor(r() * 3), h = 2 + Math.floor(r() * 3); for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) if (x + a < W - 1) g[(y + b) * W + x + a] = 1; } for (let i = 0; i < 5; i++) { const x = Math.floor(r() * (W - 8)), y = Math.floor(r() * (H - 4)); for (let b = 0; b < 3; b++) for (let a = 0; a < 6; a++) if (!g[(y + b) * W + x + a]) g[(y + b) * W + x + a] = 2; } return g; }
export function search(g, s, t, useGuess) {
  const best = new Float64Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), shut = new Uint8Array(W * H), order = [], h = new Heap(), tx = t % W, ty = (t / W) | 0;
  const guess = (c) => { if (!useGuess) return 0; const a = Math.abs((c % W) - tx), b = Math.abs(((c / W) | 0) - ty); return Math.max(a, b) + (Math.SQRT2 - 1) * Math.min(a, b); };
  best[s] = 0; h.push(guess(s), s);
  while (h.size) { const c = h.pop(); if (shut[c]) continue; shut[c] = 1; order.push([c, from[c]]); if (c === t) break; const x = c % W, y = (c / W) | 0;
    for (const [dx, dy, l] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (g[n] === 1 || shut[n]) continue; if (dx && dy && (g[y * W + nx] === 1 || g[ny * W + x] === 1)) continue; const k = best[c] + (l * (cost(g[c]) + cost(g[n]))) / 2; if (k < best[n]) { best[n] = k; from[n] = c; h.push(k + guess(n), n); } } }
  if (!shut[t]) return { order, path: null, cost: Infinity };
  const path = []; for (let c = t; c !== -1; c = from[c]) path.push([(c % W) + 0.5, ((c / W) | 0) + 0.5]); return { order, path: path.reverse(), cost: best[t] };
}
const at = (g, x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 1 : g[Math.floor(y) * W + Math.floor(x)]);
export function clear(g, a, b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 12) || 1; for (let i = 0; i <= n; i++) if (at(g, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n) === 1) return false; return true; }
export function lineCost(g, a, b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 12) || 1; let c = 0; for (let i = 0; i < n; i++) c += (cost(at(g, a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n)) * d) / n; return c; }
// Throw random points and grow a tree towards them until one branch sees the goal.
export function rrt(g, s, t, seed = 1, max = 4000) {
  const r = rng(seed), S = [(s % W) + 0.5, ((s / W) | 0) + 0.5], T = [(t % W) + 0.5, ((t / W) | 0) + 0.5], nodes = [[S[0], S[1], -1]], order = [];
  for (let i = 0; i < max; i++) { const p = r() < 0.08 ? T : [r() * W, r() * H]; let b = 0, bd = Infinity; nodes.forEach((n, k) => { const d = (n[0] - p[0]) ** 2 + (n[1] - p[1]) ** 2; if (d < bd) { bd = d; b = k; } }); const d = Math.sqrt(bd); if (d < 1e-6) continue; const k = Math.min(1, 1.6 / d), n = [nodes[b][0] + (p[0] - nodes[b][0]) * k, nodes[b][1] + (p[1] - nodes[b][1]) * k]; if (!clear(g, nodes[b], n)) continue; nodes.push([n[0], n[1], b]); order.push([nodes[b][0], nodes[b][1], n[0], n[1]]);
    if (Math.hypot(n[0] - T[0], n[1] - T[1]) < 1.6 && clear(g, n, T)) { const path = [T]; for (let c = nodes.length - 1; c >= 0; c = nodes[c][2]) path.push([nodes[c][0], nodes[c][1]]); path.reverse(); let c = 0; for (let j = 1; j < path.length; j++) c += lineCost(g, path[j - 1], path[j]); return { order, path, cost: c }; } }
  return { order, path: null, cost: Infinity };
}
