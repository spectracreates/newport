// Shared shell for the robot projects: the pendant (controls), the emergency stop, the clock and the 2D stage.
export const C = { night: "#0f2c33", deep: "#0a2026", paper: "#f2eee3", ink: "#16150f", orange: "#ff6b1a", yellow: "#f7c315", sky: "#8fe9ff", mat: "#18513f", muted: "#9fb9b6", red: "#d8261c", indigo: "#1b2a6b" };
const $ = (s) => document.querySelector(s);
export const mini = new URLSearchParams(location.search).has("mini");
if (mini) document.documentElement.classList.add("mini");
const el = (tag, cls, text, parent) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; if (parent) parent.append(n); return n; };
let uid = 0;
export const ui = {
  read(label) { const d = el("div", "", undefined, $(".screen dl")); el("dt", "", label, d); const v = el("dd", "", "–", d); let was; return (t) => { t = String(t); if (t !== was) v.textContent = was = t; }; },
  key(label, fn, main) { const b = el("button", "key" + (main ? " key-main" : ""), label, $(".keys")); b.type = "button"; b.addEventListener("click", () => { fn(b); clock.poke(); }); return b; },
  slide(label, min, max, step, value, fn, fmt = (v) => v) { const w = el("label", "slide", undefined, $(".dials")); el("span", "", label, w); const o = el("output", "", fmt(value), w), i = el("input", "", undefined, w); Object.assign(i, { type: "range", min, max, step, value }); i.addEventListener("input", () => { o.textContent = fmt(+i.value); fn(+i.value); clock.poke(); }); return (v) => { i.value = v; o.textContent = fmt(v); fn(v); }; },
  pick(label, options, value, fn) { const f = el("fieldset", "pick", undefined, $(".dials")); el("legend", "", label, f); const name = "p" + uid++; options.forEach(([v, t]) => { const l = el("label", "", undefined, f), i = el("input", "", undefined, l); Object.assign(i, { type: "radio", name, value: v, checked: v === value }); el("span", "", t, l); i.addEventListener("change", () => { fn(v); clock.poke(); }); }); },
  say(t) { const s = $(".say"); if (s.textContent !== t) s.textContent = t; },
};
export const clock = {
  on: true, raf: 0, last: 0,
  start(update, draw) {
    this.update = update; this.draw = draw; const stop = $(".estop"), quiet = matchMedia("(prefers-reduced-motion: reduce)").matches && !mini;
    const set = (halt) => { this.on = !halt; stop.setAttribute("aria-pressed", halt); stop.querySelector("b").textContent = halt ? "Release" : "Stop"; document.documentElement.classList.toggle("halted", halt); this.poke(); };
    stop.addEventListener("click", () => set(this.on)); document.addEventListener("visibilitychange", () => this.poke());
    if (quiet) { for (let i = 0; i < 90; i++) update(1 / 30); set(true); ui.say("Motion is off to match your settings. Press Release to start."); }
    let seen = true; new IntersectionObserver((e) => { seen = this.seen = e[0].isIntersecting; this.poke(); }).observe($(".floor")); this.seen = seen; this.poke();
  },
  poke() { if (!this.raf && this.draw) { this.last = 0; this.raf = requestAnimationFrame((t) => this.frame(t)); } },
  frame(t) { this.raf = 0; const dt = this.last ? Math.min(0.05, (t - this.last) / 1000) : 1 / 60; this.last = t; if (this.on) this.update(dt); this.draw(dt); if (this.on && this.seen && !document.hidden) this.raf = requestAnimationFrame((n) => this.frame(n)); },
};
// A 2D stage measured in world units. The world box is always fully visible.
export function flat(w, h, { pad = 24, bg = C.night, touch = "none" } = {}) {
  const canvas = $(".floor canvas"), g = canvas.getContext("2d"), v = { g, canvas, s: 1, ox: 0, oy: 0, W: 1, H: 1, w, h }; canvas.style.touchAction = touch;
  const size = () => { const r = canvas.parentElement.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), p = mini ? 4 : Math.min(pad, r.width * 0.03); v.W = r.width; v.H = r.height; canvas.width = Math.round(r.width * d); canvas.height = Math.round(r.height * d); v.d = d; v.s = Math.min((r.width - p * 2) / w, (r.height - p * 2) / h); v.ox = (r.width - w * v.s) / 2; v.oy = (r.height - h * v.s) / 2; clock.poke(); };
  new ResizeObserver(size).observe(canvas.parentElement); size();
  v.begin = () => { g.setTransform(v.d, 0, 0, v.d, 0, 0); g.fillStyle = bg; g.fillRect(0, 0, v.W, v.H); g.setTransform(v.d * v.s, 0, 0, v.d * v.s, v.d * v.ox, v.d * v.oy); g.lineCap = g.lineJoin = "round"; return g; };
  v.at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - v.ox) / v.s, (e.clientY - r.top - v.oy) / v.s]; };
  v.drag = (down, move, up) => { let on = false; canvas.addEventListener("pointerdown", (e) => { on = true; canvas.setPointerCapture(e.pointerId); down(...v.at(e), e); clock.poke(); }); canvas.addEventListener("pointermove", (e) => { if (on && move) { move(...v.at(e), e); clock.poke(); } }); const end = (e) => { if (on) { on = false; if (up) up(...v.at(e), e); clock.poke(); } }; canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end); };
  return v;
}
export const box = (g, x, y, w, h, r, fill) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } };
export const dot = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); };
export const line = (g, pts, color, w) => { if (!pts.length) return; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
// The small rover used in the flat projects, drawn from above and facing +x.
export function rover(g, x, y, a, s, color = C.orange) { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); for (const w of [-0.62, 0.36]) box(g, -0.55, w, 0.42, 0.26, 0.08, "#101617"), box(g, 0.13, w, 0.42, 0.26, 0.08, "#101617"); box(g, -0.68, -0.46, 1.36, 0.92, 0.26, color); box(g, -0.42, -0.3, 0.6, 0.6, 0.16, "#20282a"); dot(g, -0.12, 0, 0.19, "#3b4649"); box(g, 0.44, -0.28, 0.12, 0.56, 0.05, C.sky); g.restore(); }
