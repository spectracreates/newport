// A trotting four-legged robot. Feet plant and hold; the next foothold is chosen from how fast the body is moving.
import { clamp, wrap } from "./util.mjs";
export const LEG = { thigh: 0.56, calf: 0.56, stand: 0.82, hx: 0.36, hz: 0.72 };
export const HIPS = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => [x * LEG.hx, z * LEG.hz]); // front pair first; +z is forward
const STEP = 0.26, LIFT = 0.24, RAD = 0.13;
// Two-bone leg, knee bending backwards. Returns [hip swing, hip lift, knee] for a foot offset from the hip.
export function legIK(x, y, z) {
  const side = Math.atan2(x, -y), down = Math.hypot(x, y), d = clamp(Math.hypot(down, z), 0.2, LEG.thigh + LEG.calf - 1e-4);
  const a = Math.acos(clamp((LEG.thigh ** 2 + d * d - LEG.calf ** 2) / (2 * LEG.thigh * d), -1, 1)), k = Math.acos(clamp((LEG.thigh ** 2 + LEG.calf ** 2 - d * d) / (2 * LEG.thigh * LEG.calf), -1, 1));
  return [side, Math.atan2(z, down) - a, Math.PI - k];
}
export class Dog {
  constructor(holes = []) { this.holes = holes; this.x = this.z = this.yaw = 0; this.vx = this.vz = this.w = 0; this.y = LEG.stand; this.phase = 0; this.pair = 0; this.steps = 0; this.dodged = 0; this.goal = null; this.speed = 1.3; this.t = 0; this.roll = this.pitch = 0;
    this.feet = HIPS.map(([x, z]) => ({ x, z, y: 0, fx: x, fz: z, tx: x, tz: z, stance: true })); }
  inHole(x, z, m = RAD) { return this.holes.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + m); }
  safe(x, z) {
    if (!this.inHole(x, z)) return [x, z]; this.dodged++;
    for (let r = 0.06; r < 2; r += 0.06) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, nx = x + Math.cos(a) * r, nz = z + Math.sin(a) * r; if (!this.inHole(nx, nz)) return [nx, nz]; }
    return [x, z];
  }
  hip(i) { const [hx, hz] = HIPS[i], c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + hx * c + hz * s, this.z - hx * s + hz * c]; }
  shove(ix, iz) { this.vx += ix; this.vz += iz; }
  update(dt) {
    this.t += dt; let cx = 0, cz = 0, cw = 0;
    if (this.goal) { const dx = this.goal.x - this.x, dz = this.goal.z - this.z, d = Math.hypot(dx, dz);
      if (d > 0.25) { const e = wrap(Math.atan2(dx, dz) - this.yaw); cw = clamp(e * 2.4, -1.6, 1.6); const v = Math.min(this.speed, d * 1.4) * Math.max(0.12, Math.cos(e)); cx = Math.sin(this.yaw) * v; cz = Math.cos(this.yaw) * v; } else this.goal = null; }
    const k = 1 - Math.exp(-dt * 3.2); this.vx += (cx - this.vx) * k; this.vz += (cz - this.vz) * k; this.w += (cw - this.w) * (1 - Math.exp(-dt * 8));
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw = wrap(this.yaw + this.w * dt);
    const speed = Math.hypot(this.vx, this.vz), off = Math.max(...this.feet.map((f, i) => { const h = this.hip(i); return Math.hypot(f.x - h[0], f.z - h[1]); }));
    const moving = speed > 0.06 || Math.abs(this.w) > 0.08 || off > 0.1 || this.phase > 0;
    if (moving) {
      if (this.phase === 0) for (const i of this.legs()) { const f = this.feet[i]; f.fx = f.x; f.fz = f.z; f.stance = false; }
      this.phase += dt / STEP;
      for (const i of this.legs()) { const f = this.feet[i], [hx, hz] = this.hip(i), left = (1 - Math.min(1, this.phase)) * STEP + STEP / 2;
        // Land ahead of the hip, further ahead the faster the body is falling away.
        if (this.phase < 0.7) { const c = Math.cos(this.w * left), s = Math.sin(this.w * left), rx = hx - this.x, rz = hz - this.z; const wantX = this.x + rx * c + rz * s + this.vx * left, wantZ = this.z - rx * s + rz * c + this.vz * left; const n = this.dodged; [f.tx, f.tz] = this.safe(wantX, wantZ); if (f.counted) this.dodged = n; else if (this.dodged > n) f.counted = true; }
        const p = clamp(this.phase, 0, 1), e = p * p * (3 - 2 * p); f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e; f.y = Math.sin(p * Math.PI) * LIFT; }
      if (this.phase >= 1) { for (const i of this.legs()) { const f = this.feet[i]; f.x = f.tx; f.z = f.tz; f.y = 0; f.stance = true; f.counted = false; } this.phase = 0; this.pair ^= 1; this.steps++; }
    }
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), fwd = this.vx * s + this.vz * c, lat = this.vx * c - this.vz * s;
    this.roll += (clamp(-lat * 0.13, -0.3, 0.3) - this.roll) * (1 - Math.exp(-dt * 9)); this.pitch += (clamp(fwd * 0.05, -0.16, 0.16) - this.pitch) * (1 - Math.exp(-dt * 9));
    this.y = LEG.stand - clamp(speed * 0.045, 0, 0.16) + (moving ? Math.sin(this.phase * Math.PI) * 0.018 : Math.sin(this.t * 2) * 0.008);
    // Crouch rather than overstretch when a foot is a long way out.
    const out = Math.max(...this.feet.map((f, i) => { const h = this.hip(i); return Math.hypot(f.x - h[0], f.z - h[1]); })); this.y = Math.min(this.y, Math.sqrt(Math.max(0.16, 1.1 * 1.1 - out * out)));
  }
  legs() { return this.pair ? [1, 2] : [0, 3]; }
}
