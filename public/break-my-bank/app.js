(function () {
  const S = window.BankSim, $ = (s, e) => (e || document).querySelector(s);
  const naira = (n) => "₦" + Math.abs(n).toLocaleString("en-NG");
  const PACE = 0.28; // simulated milliseconds per real millisecond
  let banks, r, id, nextPay, clock, playing = true, script = null, last = 0;

  function start(seed) {
    const s = seed || 1 + Math.floor(Math.random() * 1e6);
    r = S.rng(s + 99); id = 1; nextPay = 200; clock = 0;
    script = seed ? S.disaster(seed) : null;
    banks = ["careless", "careful"].map((kind) => {
      const el = $(".slip." + kind), dl = $(".accounts", el);
      dl.replaceChildren(...S.PEOPLE.map((n) => { const d = document.createElement("div"); d.innerHTML = "<dt></dt><dd></dd>"; $("dt", d).textContent = n; return d; }));
      const cv = $("canvas", el);
      return { el, cv, ctx: cv.getContext("2d"), cells: dl.querySelectorAll("dd"), sim: new S.Bank(kind, s), stamp: $(".stamp", el), facts: $(".facts", el) };
    });
    $("#mode").textContent = seed ? "Replaying bad day " + seed + "." : "Payments keep arriving by themselves.";
    playing = true; $("#pause").textContent = "Pause";
    size(); words();
  }
  const each = (a) => banks.forEach((b) => b.sim.do(a));

  function attack(kind) {
    if (kind === "rush" || kind === "all") { S.rush(r, id).forEach(each); id += 10; }
    if (kind === "double" || kind === "all") { each(S.randomPay(r, id++)); each({ type: "double" }); }
    if (kind === "net") each({ type: "net" });
    if (kind === "plug") each({ type: "plug" });
    if (kind === "all") banks.forEach((b) => { const t = b.sim.t; b.sim.at(t + 170, () => b.sim.do({ type: "plug" })); b.sim.at(t + 1900, () => b.sim.do({ type: "net" })); });
    if (!playing) toggle();
  }

  function words() {
    for (const b of banks) {
      const a = b.sim.audit(), bad = a.gap !== 0;
      const text = !bad ? "Balanced" : naira(a.gap) + (a.gap < 0 ? " missing" : " from nowhere");
      if (b.stamp.textContent !== text) {
        const flip = bad && !b.stamp.classList.contains("bad");
        b.stamp.textContent = text; b.stamp.classList.toggle("bad", bad);
        if (flip) { b.stamp.classList.remove("hit"); void b.stamp.offsetWidth; b.stamp.classList.add("hit"); }
      }
      b.cells.forEach((c, i) => { const v = "₦" + b.sim.balances[i].toLocaleString("en-NG"); if (c.textContent !== v) c.textContent = v; });
      const down = b.sim.t < b.sim.downUntil, cut = b.sim.t < b.sim.netDownUntil;
      const f = (down ? "Server is down. " : cut ? "Network is down. " : "") + a.payments + " payments asked for. " + (a.repeats ? a.repeats + (a.repeats === 1 ? " customer payment was" : " customer payments were") + " taken more than once." : "Nobody was charged twice.");
      if (b.facts.textContent !== f) b.facts.textContent = f;
    }
  }

  function size() {
    const d = Math.min(devicePixelRatio || 1, 2);
    for (const b of banks) { const q = b.cv.getBoundingClientRect(); b.w = q.width; b.h = q.height; b.cv.width = q.width * d; b.cv.height = q.height * d; b.ctx.setTransform(d, 0, 0, d, 0, 0); }
  }
  function paint() {
    for (const { ctx, w, h, sim } of banks) {
      const t = sim.t, left = 62, right = w - 74, down = t < sim.downUntil, cut = t < sim.netDownUntil;
      const y = (i) => h * (0.14 + 0.24 * i), mid = h / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(20,33,77,.35)"; ctx.lineWidth = 1.5; ctx.setLineDash(cut ? [4, 9] : []);
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(left, y(i)); ctx.lineTo(right, mid); ctx.stroke(); }
      ctx.setLineDash([]);
      ctx.fillStyle = "#14214d"; ctx.font = '600 15px "Bricolage Grotesque", sans-serif'; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      S.PEOPLE.forEach((n, i) => ctx.fillText(n, 0, y(i)));
      ctx.fillStyle = down ? "#b3142a" : "#1d3fa6"; ctx.fillRect(right, mid - 26, 74, 52);
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(down ? "Down" : "Server", right + 37, mid + 1);
      for (const p of sim.packets) {
        if (t < p.t0 || t > p.t1) continue;
        let k = (t - p.t0) / (p.t1 - p.t0);
        if (p.lost && k > 0.5) { const x = (left + right) / 2, yy = (y(p.who) + mid) / 2, s = 6; ctx.strokeStyle = "#b3142a"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - s, yy - s); ctx.lineTo(x + s, yy + s); ctx.moveTo(x + s, yy - s); ctx.lineTo(x - s, yy + s); ctx.stroke(); continue; }
        if (p.back) k = 1 - k;
        ctx.fillStyle = p.back ? "#146b3a" : "#1d3fa6"; ctx.beginPath(); ctx.arc(left + (right - left) * k, y(p.who) + (mid - y(p.who)) * k, 5.5, 0, 7); ctx.fill();
      }
    }
  }
  function frame(now) {
    const dt = Math.min(now - last, 60) * PACE; last = now;
    if (playing && !document.hidden) {
      clock += dt;
      if (script) { while (script.length && script[0].t <= clock) { const a = script.shift(); banks.forEach((b) => b.sim.runTo(a.t)); each(a); } }
      else if (clock >= nextPay) { each(S.randomPay(r, id++)); nextPay = clock + 380; }
      banks.forEach((b) => b.sim.runTo(clock));
      words();
    }
    paint(); requestAnimationFrame(frame);
  }
  function toggle() { playing = !playing; $("#pause").textContent = playing ? "Pause" : "Carry on"; }

  $("#pause").addEventListener("click", toggle);
  $("#reset").addEventListener("click", () => start());
  document.querySelectorAll("[data-do]").forEach((b) => b.addEventListener("click", () => attack(b.dataset.do)));
  addEventListener("resize", size);

  $("#run").addEventListener("click", () => {
    const btn = $("#run"), base = Math.floor(Math.random() * 1e6), k = { careless: { gap: 0, rep: 0, most: 0, seed: 0 }, careful: { gap: 0, rep: 0, most: 0, seed: 0 } };
    let n = 0; btn.disabled = true;
    (function chunk() {
      for (let i = 0; i < 100; i++, n++) for (const kind in k) {
        const a = S.runDisaster(kind, base + n + 1).audit(), o = k[kind];
        if (a.gap) o.gap++; if (a.repeats) o.rep++;
        if (Math.abs(a.gap) > o.most) { o.most = Math.abs(a.gap); o.seed = base + n + 1; }
      }
      btn.textContent = n < 1000 ? n + " of 1,000…" : "Run 1,000 more";
      if (n < 1000) return setTimeout(chunk, 0);
      btn.disabled = false;
      const row = (t, f) => "<tr><th scope=row>" + t + "</th><td>" + f(k.careless) + "</td><td>" + f(k.careful) + "</td></tr>";
      $("#result").innerHTML = "<table><thead><tr><th scope=col>Out of 1,000 days</th><th scope=col>Careless</th><th scope=col>Careful</th></tr></thead><tbody>" + row("Days the money did not add up", (o) => o.gap) + row("Days someone was charged twice", (o) => o.rep) + row("Biggest error in one day", (o) => naira(o.most)) + "</tbody></table>" + (k.careless.seed ? '<button type="button" id="worst">Watch the worst day</button>' : "");
      const w = $("#worst"); if (w) w.addEventListener("click", () => { start(k.careless.seed); $("#banks").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); });
    })();
  });
  start(); last = performance.now(); requestAnimationFrame(frame);
})();
