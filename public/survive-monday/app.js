(function () {
  const M = window.Monday;
  const $ = (s, el) => (el || document).querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = () => ({ buried: +$("#buried").value, notice: +$("#notice").value, logging: +$("#logging").value });
  const time = (t) => { const h = Math.floor(t / 60), m = String(t % 60).padStart(2, "0"); return h + ":" + m; };
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  let seed, sides, playing = false, speed = 6, last = 0, carry = 0;

  function build(el, mode) {
    const board = $(".board", el);
    board.replaceChildren();
    M.STAGES.concat("Done").forEach((name, i) => {
      const s = document.createElement("div");
      s.className = "station";
      s.style.setProperty("--col", i);
      s.innerHTML = "<h3></h3>";
      $("h3", s).textContent = name;
      board.append(s);
    });
    return { el, board, mode, sim: new M.Company(mode, seed, params()), tickets: new Map() };
  }

  function newDay(s) {
    seed = s || 1 + Math.floor(Math.random() * 99999);
    sides = ["chat", "system"].map((m) => build($('[data-mode="' + m + '"]'), m));
    playing = false; carry = 0;
    $("#play").textContent = "Start the day";
    $("#play").disabled = false;
    $("#verdict").textContent = "";
    document.querySelectorAll("[data-shock]").forEach((b) => (b.disabled = false));
    draw();
  }

  function draw() {
    const t = sides[0].sim.t;
    $("#clock").textContent = time(t);
    for (const side of sides) {
      const { sim, board, tickets } = side;
      const cols = Array.from({ length: 6 }, () => []);
      for (const o of sim.orders) if (o.state !== "coming") cols[o.state === "done" ? 5 : o.stage].push(o);
      let most = 5;
      cols.forEach((list, col) => {
        if (col === 5) list.sort((a, b) => a.doneAt - b.doneAt);
        else list.sort((a, b) => (b.state === "working") - (a.state === "working") || a.seenAt - b.seenAt);
        most = Math.max(most, col === 5 ? Math.ceil(list.length / 2) : list.length);
        list.forEach((o, row) => {
          let el = tickets.get(o.id);
          if (!el) {
            el = document.createElement("div");
            el.innerHTML = "<b></b><span class=who></span><span class=due></span>";
            $("b", el).textContent = o.id;
            $(".who", el).textContent = o.client;
            $(".due", el).textContent = time(o.due);
            tickets.set(o.id, el);
            board.append(el);
          }
          const unseen = o.state === "waiting" && o.seenAt > sim.t;
          const look = o.state === "done" ? (o.wrong ? "bad" : o.doneAt > o.due ? "late" : "good") : unseen ? "unseen" : o.state;
          const cls = "ticket " + look + (o.late && o.state !== "done" ? " overdue" : "") + (col === 5 ? " half" : "");
          if (el.className !== cls) el.className = cls;
          el.title = "Order " + o.id + " for " + o.client + ", due " + time(o.due);
          el.style.setProperty("--col", col);
          el.style.setProperty("--row", col === 5 ? row >> 1 : row);
          el.style.setProperty("--side", row % 2);
        });
      });
      board.style.setProperty("--rows", most);
      board.classList.toggle("dark", sim.blocked[2] > sim.t);
      const s = sim.score();
      $(".tally", side.el).textContent = s.good + " of " + s.total + " right and on time";
      const n = sim.log[sim.log.length - 1];
      $(".news", side.el).textContent = n ? time(n.t) + "  " + n.text : "Quiet so far.";
    }
  }

  function finish() {
    playing = false;
    $("#play").textContent = "Day over";
    $("#play").disabled = true;
    document.querySelectorAll("[data-shock]").forEach((b) => (b.disabled = true));
    const [a, b] = sides.map((s) => s.sim.score());
    const lost = plural(Math.round(a.unseen / 60), "hour", "hours");
    $("#verdict").textContent = "The chat company got " + a.good + " of " + a.total + " orders right and on time. The system company got " + b.good + ". In the chat, finished work waited a total of " + lost + " before anyone noticed it.";
  }

  function over() {
    const all = sides.every((s) => s.sim.orders.every((o) => o.state === "done"));
    return all || sides[0].sim.t >= M.CLOSE;
  }

  function frame(now) {
    if (!playing) return;
    carry += (Math.min(now - last, 100) / 1000) * speed;
    last = now;
    let moved = false;
    while (carry >= 1 && !over()) { carry--; moved = true; sides.forEach((s) => s.sim.step()); }
    if (moved) draw();
    if (over()) return finish();
    requestAnimationFrame(frame);
  }

  function play() {
    playing = !playing;
    $("#play").textContent = playing ? "Pause" : "Carry on";
    if (playing) { last = performance.now(); requestAnimationFrame(frame); }
  }

  $("#play").addEventListener("click", play);
  $("#reset").addEventListener("click", () => newDay());
  $("#fast").addEventListener("click", (e) => {
    const on = speed === 6;
    speed = on ? 24 : 6;
    e.currentTarget.setAttribute("aria-pressed", on);
  });
  document.querySelectorAll("[data-shock]").forEach((b) => b.addEventListener("click", () => {
    sides.forEach((s) => s.sim.shock(b.dataset.shock));
    if (!playing) play();
    draw();
  }));

  const units = { buried: (v) => v + "%", notice: (v) => v + " min", logging: (v) => v + " min", count: (v) => v };
  for (const id in units) {
    const input = $("#" + id), out = $('output[for="' + id + '"]');
    const show = () => (out.textContent = units[id](input.value));
    input.addEventListener("input", () => { show(); $("#result").classList.add("stale"); });
    show();
  }

  $("#run").addEventListener("click", () => {
    const btn = $("#run"), box = $("#result"), p = params(), count = +$("#count").value;
    const sum = { chat: 0, system: 0 }, wins = { chat: 0, system: 0 };
    let orders = 0, day = 0, worst = { gap: -Infinity, seed: 1 };
    btn.disabled = true;
    (function chunk() {
      for (let i = 0; i < 25 && day < 500; i++) {
        day++;
        const shocks = M.makeShocks(day, count);
        const c = M.runDay("chat", day, p, shocks).score(), s = M.runDay("system", day, p, shocks).score();
        sum.chat += c.good; sum.system += s.good; orders += c.total;
        if (c.good > s.good) wins.chat++; else if (s.good > c.good) wins.system++;
        if (s.good - c.good > worst.gap) worst = { gap: s.good - c.good, seed: day };
      }
      btn.textContent = day < 500 ? day + " of 500…" : "Run 500 Mondays";
      if (day < 500) return setTimeout(chunk, 0);
      btn.disabled = false;
      const pc = (n) => Math.round((100 * n) / orders);
      const bar = (name, v) => '<div class="bar"><span>' + name + "</span><i><b style=\"transform:scaleX(" + v / 100 + ')"></b></i><strong>' + v + "%</strong></div>";
      box.classList.remove("stale");
      box.innerHTML = "<h3>Orders delivered right and on time</h3>" + bar("Group chat", pc(sum.chat)) + bar("Shared system", pc(sum.system)) +
        "<p>The system had the better day " + wins.system + " times, the chat " + wins.chat + " times, and they tied " + (500 - wins.system - wins.chat) + " times.</p>";
    })();
  });

  document.documentElement.classList.toggle("calm", calm);
  const asked = +new URLSearchParams(location.search).get("day");
  newDay(asked > 0 && asked < 1e6 ? Math.floor(asked) : 0);
})();
