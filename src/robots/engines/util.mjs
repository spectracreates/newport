export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
export function rng(a = 1) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()); }
// A tiny binary heap: [priority, value]
export class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) { const a = this.a; let i = a.push([p, v]) - 1; while (i) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() { const a = this.a, top = a[0], end = a.pop(); if (a.length) { a[0] = end; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= a.length) break; if (k + 1 < a.length && a[k + 1][0] < a[k][0]) k++; if (a[i][0] <= a[k][0]) break; [a[i], a[k]] = [a[k], a[i]]; i = k; } } return top[1]; }
}
// March a ray through a grid. solid(cx, cy) says whether a cell blocks it. Returns the distance in cells.
export function ray(solid, x, y, ang, max) {
  const dx = Math.cos(ang), dy = Math.sin(ang); let cx = Math.floor(x), cy = Math.floor(y);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, ix = Math.abs(1 / dx), iy = Math.abs(1 / dy);
  let tx = (dx > 0 ? cx + 1 - x : x - cx) * ix, ty = (dy > 0 ? cy + 1 - y : y - cy) * iy, d = 0;
  while (d < max) { if (tx < ty) { d = tx; tx += ix; cx += sx; } else { d = ty; ty += iy; cy += sy; } if (d >= max) break; if (solid(cx, cy)) return d; }
  return max;
}
