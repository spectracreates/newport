// A four-joint arm that keeps its gripper pointing down. Solved with the law of cosines.
import { clamp, wrap } from "./util.mjs";
export const ARM = { L1: 3.3, L2: 3.3, base: 1.5, drop: 0.75, cube: 0.8 };
// Joint angles that put the fingertip at (x, y, z), or null when it cannot reach.
export function ik(x, y, z) {
  const r = Math.hypot(x, z), h = y + ARM.drop - ARM.base, d = Math.hypot(r, h), { L1, L2 } = ARM;
  if (d > L1 + L2 - 1e-6 || d < Math.abs(L1 - L2) + 0.3) return null;
  const a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), sh = Math.atan2(h, r) + a;
  const el = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) - Math.PI;
  return [Math.atan2(x, z), sh, el];
}
export function fk([yaw, sh, el]) {
  const r1 = Math.cos(sh) * ARM.L1, y1 = ARM.base + Math.sin(sh) * ARM.L1, r2 = r1 + Math.cos(sh + el) * ARM.L2, y2 = y1 + Math.sin(sh + el) * ARM.L2;
  const p = (r, y) => [Math.sin(yaw) * r, y, Math.cos(yaw) * r];
  return { elbow: p(r1, y1), wrist: p(r2, y2), tip: p(r2, y2 - ARM.drop) };
}
export const CELLS = []; for (let z = 1; z <= 3; z++) for (let x = -3; x <= 3; x++) CELLS.push([x * 1.25, 0.9 + z * 1.05]);
const SAFE = 3.05, MAX = 3, SPEED = [2.2, 1.9, 2.4];
export class ArmCell {
  constructor(layout = [[1, "a"], [3, "b"], [5, "c"], [9, "d"], [11, "e"]]) { this.layout = layout; this.program = []; this.rate = 1; this.reset(); }
  reset() { this.stacks = CELLS.map(() => []); this.layout.forEach(([c, id]) => this.stacks[c].push(id)); this.q = ik(0, SAFE, 2.6); this.grip = 0; this.held = null; this.queue = []; this.move = null; this.done = 0; this.step = -1; }
  height(c) { return this.stacks[c].length; }
  // How high a cell will be once everything already queued has happened.
  planned(c) { let h = this.height(c); for (const w of this.queue) { if (w.take === c) h--; if (w.give === c) h++; } return h; }
  order(from, to, record = true) {
    if (from === to) return "That is the same spot.";
    if (this.planned(from) < 1) return "Nothing to pick up there.";
    if (this.planned(to) >= MAX) return "That stack is full. Three is the limit.";
    const s = ARM.cube, [fx, fz] = CELLS[from], [tx, tz] = CELLS[to], fy = (this.planned(from) - 0.35) * s, ty = (this.planned(to) + 0.65) * s, n = record ? this.program.length : this.replayAt++;
    if (record) this.program.push([from, to]);
    this.queue.push({ to: [fx, SAFE, fz], n }, { to: [fx, fy, fz] }, { grip: 1, take: from }, { to: [fx, SAFE, fz] }, { to: [tx, SAFE, tz] }, { to: [tx, ty, tz] }, { grip: 0, give: to }, { to: [tx, SAFE, tz], end: 1 });
    return "";
  }
  replay() { const p = this.program.slice(); this.reset(); this.replayAt = 0; for (const [a, b] of p) this.order(a, b, false); }
  get busy() { return !!(this.move || this.queue.length); }
  update(dt) {
    dt *= this.rate;
    if (!this.move) {
      const w = this.queue[0]; if (!w) return; if (w.n !== undefined) this.step = w.n;
      if (w.to) { const goal = ik(...w.to), from = this.q.slice(), d = goal.map((g, i) => (i ? g - from[i] : wrap(g - from[i]))); this.move = { w, from, d, t: 0, T: Math.max(0.12, ...d.map((v, i) => (Math.abs(v) / SPEED[i]) * 1.5)) }; }
      else this.move = { w, from: this.grip, t: 0, T: 0.28 };
    }
    const m = this.move; m.t = Math.min(m.T, m.t + dt); const k = m.t / m.T, e = k * k * (3 - 2 * k);
    if (m.w.to) this.q = m.from.map((f, i) => f + m.d[i] * e); else this.grip = m.from + (m.w.grip - m.from) * e;
    if (m.t >= m.T) { if (m.w.take !== undefined) this.held = this.stacks[m.w.take].pop(); if (m.w.give !== undefined) { this.stacks[m.w.give].push(this.held); this.held = null; this.done++; } this.queue.shift(); this.move = null; if (!this.queue.length) this.step = -1; }
  }
}
