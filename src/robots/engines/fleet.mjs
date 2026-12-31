// Many robots, one floor, no crashes. Each tick the most impatient robot chooses first, and anyone in its way must step aside.
// The method is PIBT: priority inheritance with backtracking.
import { rng } from "./util.mjs";
export const W = 26, H = 16;
export const shelf = (x, y) => x > 2 && x < W - 3 && y > 2 && y < H - 3 && (x - 3) % 5 !== 4 && (y - 3) % 3 !== 2;
export class Fleet {
  constructor(n = 22, seed = 7) { this.r = rng(seed); this.tick = 0; this.delivered = 0; this.cache = new Map(); this.open = []; this.pick = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!shelf(x, y)) { this.open.push(y * W + x); if (y > 1 && y < H - 2 && x > 2 && x < W - 3 && (shelf(x, y - 1) || shelf(x, y + 1))) this.pick.push(y * W + x); }
    this.docks = [3, 7, 11, 15, 19, 23].map((x) => (H - 1) * W + x - 1); this.bots = []; this.setCount(n); }
  setCount(n) { while (this.bots.length > n) this.bots.pop(); const used = new Set(this.bots.map((b) => b.at)); while (this.bots.length < n) { const c = this.open[Math.floor(this.r() * this.open.length)]; if (used.has(c)) continue; used.add(c); const b = { id: this.bots.length, at: c, from: c, goal: 0, load: false, wait: this.r(), broken: false }; this.assign(b); this.bots.push(b); } }
  assign(b) { const list = b.load ? this.docks : this.pick; b.goal = list[Math.floor(this.r() * list.length)]; }
  near(c) { const x = c % W, y = (c / W) | 0, o = []; if (x + 1 < W && !shelf(x + 1, y)) o.push(c + 1); if (x > 0 && !shelf(x - 1, y)) o.push(c - 1); if (y + 1 < H && !shelf(x, y + 1)) o.push(c + W); if (y > 0 && !shelf(x, y - 1)) o.push(c - W); return o; }
  // Steps to a goal from everywhere, routing around broken robots.
  dist(goal) { let d = this.cache.get(goal); if (d) return d; d = new Int16Array(W * H).fill(9999); const dead = new Set(this.bots.filter((b) => b.broken).map((b) => b.at)); d[goal] = 0; const q = [goal]; for (let i = 0; i < q.length; i++) for (const n of this.near(q[i])) if (d[n] === 9999 && !dead.has(n)) { d[n] = d[q[i]] + 1; q.push(n); } this.cache.set(goal, d); return d; }
  toggle(id) { const b = this.bots[id]; b.broken = !b.broken; this.cache.clear(); }
  step() {
    this.tick++; const now = new Map(this.bots.map((b) => [b.at, b])), next = new Map();
    for (const b of this.bots) { b.next = -1; if (b.broken) { b.next = b.at; next.set(b.at, b); } }
    const move = (b, parent) => {
      let d = this.dist(b.goal); if (d[b.at] === 9999) { this.assign(b); d = this.dist(b.goal); }
      const opts = [...this.near(b.at), b.at].map((c) => [d[c] + (now.has(c) && c !== b.at ? 0.4 : 0) + this.r() * 0.3, c]).sort((p, q) => p[0] - q[0]);
      for (const [, c] of opts) { if (next.has(c) || (parent && c === parent.at)) continue; b.next = c; next.set(c, b); const o = now.get(c); if (o && o !== b && o.next === -1 && !move(o, b)) { continue; } return true; }
      b.next = b.at; next.set(b.at, b); return false;
    };
    for (const b of [...this.bots].sort((p, q) => q.wait - p.wait)) if (b.next === -1) move(b, null);
    for (const b of this.bots) { b.from = b.at; b.at = b.next; if (b.broken) continue; b.wait += 1; if (b.at === b.goal) { if (b.load) this.delivered++; b.load = !b.load; b.wait = this.r(); this.assign(b); } }
  }
}
