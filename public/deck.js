/*
 * The site's robot controls:
 * 1. Emergency stop: freezes every moving thing on the page.
 * 2. Orders: type what you want and the site does it.
 * 3. The floor robot: follows the painted line down the page as you scroll.
 * 4. Live previews in the robot lab.
 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = matchMedia("(prefers-reduced-motion: reduce)"), fine = matchMedia("(hover: hover) and (pointer: fine)");
  var BOTS = [{"id": "teach-the-arm", "name": "Teach the arm", "words": "arm crate teach pick place kinematics", "line": "Show it a job once and it repeats it."}, {"id": "pothole-dog", "name": "Pothole dog", "words": "dog walk leg quadruped pothole shove", "line": "It picks every step to miss the potholes. Shove it."}, {"id": "harmattan-hover", "name": "Harmattan hover", "words": "drone wind pid hover tune control", "line": "Tune a drone against the wind, or ruin it on purpose."}, {"id": "shove-me", "name": "Shove me", "words": "balance wheel shove pendulum lqr", "line": "It balances on two wheels. You will not."}, {"id": "first-time-here", "name": "First time here", "words": "map lidar explore rover slam building", "line": "It walks into a strange building and draws the map."}, {"id": "three-routes-home", "name": "Three routes home", "words": "path plan route astar dijkstra rrt search", "line": "Three search methods race across the same streets."}, {"id": "no-crash-warehouse", "name": "No-crash warehouse", "words": "warehouse fleet robots traffic delivery multi", "line": "Up to 40 robots share a floor. Break one."}, {"id": "lost-robot", "name": "Lost robot", "words": "lost locate position particle filter kidnap", "line": "1,400 guesses shrink to one answer. Then you move it."}, {"id": "danfo-school", "name": "Danfo school", "words": "danfo learn drive neural evolution ai car", "line": "Forty danfos learn to drive. Nobody teaches them."}, {"id": "lagoon-show", "name": "Lagoon show", "words": "drone show swarm lagoon light name formation", "line": "Type your name. 260 drones spell it over the lagoon."}];
  var deck = $("#deck"), stopBtn = $(".deck-stop"), askBtn = $(".deck-ask"), box = $("#orders"), input = $("#order"), say = $("#orders-say"), list = $("#orders-list");
  deck.hidden = false;

  /* ---------- 1. Emergency stop ---------- */
  function halt(on) {
    window.__halt = on; stopBtn.setAttribute("aria-pressed", on); $("b", stopBtn).textContent = on ? "Go" : "Stop";
    stopBtn.setAttribute("aria-label", on ? "Release the emergency stop" : "Emergency stop: freeze all motion on this page");
    document.documentElement.classList.toggle("halted", on);
    try { sessionStorage.setItem("halt", on ? "1" : ""); } catch (e) { /* private mode */ }
    dispatchEvent(new CustomEvent("marvel:halt", { detail: on })); if (!on) wake();
  }
  stopBtn.addEventListener("click", function () { halt(!window.__halt); });

  /* ---------- 2. Orders ---------- */
  function go(sel) { close(); var t = $(sel); if (t) t.scrollIntoView({ behavior: reduce.matches || window.__halt ? "auto" : "smooth" }); }
  function visit(url) { location.href = url; }
  function light(on) { var b = $("#light"); if (!b || b.hidden) return; scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" }); if ((b.textContent === "Take the light") !== on) b.click(); close(); }
  var ORDERS = BOTS.map(function (b) { return { name: b.name, note: b.line, words: b.words + " robot", run: function () { visit("/robots/" + b.id + "/"); } }; });
  [["Survive Monday", "monday", "monday work day chaos game"], ["Agent Black Box", "blackbox", "ai agent recorder flight debug"], ["Break My Bank", "bank", "bank money payment crash naira"], ["Pulse Studio", "pulse", "music visualizer reel audio"], ["Up NEPA", "nepa", "nepa power electricity light status"], ["SpectraXpress", "spectra", "gadgets shop ebay store"], ["Flood swarm", "swarm", "flood map swarm rescue"], ["YSIDRA systems", "ysidra", "ysidra operations hubspot company"], ["Spectra", "spectra-app", "spectra business operations app"], ["Run The Grid", "grid", "grid power game"], ["Scripture", "scripture", "bible verse scripture"], ["Motion work", "motion", "motion film video animation"]].forEach(function (p) {
    ORDERS.push({ name: p[0], note: "Open the project", words: p[2] + " project", run: function () { close(); var b = $('.part[data-case="' + p[1] + '"]'); if (b) { b.scrollIntoView({ block: "center" }); b.click(); } } });
  });
  [["Turn off the light", "Lagos style", "light off dark power cut nepa took take", function () { light(false); }], ["Bring back the light", "Up NEPA!", "light on power back up", function () { light(true); }], ["Wave at me", "The big one in the workshop", "wave hello hi hey greet robot big", function () { close(); scrollTo({ top: 0, behavior: reduce.matches ? "auto" : "smooth" }); setTimeout(function () { dispatchEvent(new Event("marvel:wave")); }, 900); }],
    ["Stop everything", "Freeze all motion", "stop freeze halt pause emergency", function () { halt(true); close(); }], ["Carry on", "Start moving again", "go start resume release move", function () { halt(false); close(); }],
    ["Show me all the robots", "Ten of them", "robots all lab list", function () { go("#robots"); }], ["Show me the projects", "Apps, systems and games", "projects work portfolio apps bench", function () { go("#bench"); }], ["Where have you worked?", "Experience and study", "experience worked jobs about education history who", function () { go("#about"); }],
    ["Hire Marvel", "Email him", "hire email contact talk job message reach", function () { close(); visit("mailto:oladejimarvel@gmail.com"); }], ["Call Marvel", "+234 913 056 3103", "call phone ring number", function () { close(); visit("tel:+2349130563103"); }], ["Get the CV", "PDF", "cv resume pdf download", function () { close(); visit("/Oluwayomi-Marvellous-CV.pdf"); }], ["Open GitHub", "spectracreates", "github code source", function () { visit("https://github.com/spectracreates"); }], ["Open LinkedIn", "Oluwayomi Marvellous", "linkedin profile", function () { visit("https://www.linkedin.com/in/oluwayomi-marvellous-6599b3382/"); }]
  ].forEach(function (o) { ORDERS.push({ name: o[0], note: o[1], words: o[2], run: o[3] }); });
  var FIRST = ["Wave at me", "Turn off the light", "Danfo school", "Pothole dog", "Hire Marvel"], SKIP = /^(show|me|the|a|an|please|open|to|i|want|see|can|you|my|do|let|find|give|play|with|of|is|your|and|abeg|take|it)$/;
  function match(q) {
    var w = q.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(function (x) { return x && !SKIP.test(x); }); if (!w.length) return FIRST.map(function (n) { return ORDERS.filter(function (o) { return o.name === n; })[0]; });
    return ORDERS.map(function (o) { var name = o.name.toLowerCase().split(/\s+/), words = o.words.split(" "), s = 0; w.forEach(function (x) { if (name.indexOf(x) >= 0) s += 6; else if (words.indexOf(x) >= 0) s += 4; else if (x.length > 1 && name.some(function (n) { return n.indexOf(x) === 0; })) s += 3; else if (x.length > 1 && words.some(function (n) { return n.indexOf(x) === 0 || (n.length > 3 && x.indexOf(n) === 0); })) s += 2; }); return { o: o, s: s }; }).filter(function (r) { return r.s > 0; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 5).map(function (r) { return r.o; });
  }
  function show() {
    var m = match(input.value); list.textContent = "";
    if (!m.length) { say.textContent = "I don’t know that one. Here is what I can do."; m = match(""); } else say.textContent = input.value.trim() ? "Press Enter for the first one." : "Type an order, or pick one.";
    m.forEach(function (o) { var li = document.createElement("li"), b = document.createElement("button"), n = document.createElement("span"); b.type = "button"; b.textContent = o.name; n.textContent = o.note; b.appendChild(n); b.addEventListener("click", o.run); li.appendChild(b); list.appendChild(li); });
  }
  function ask() { if (box.open) return; input.value = ""; show(); box.showModal(); input.focus(); }
  function close() { if (box.open) box.close(); }
  askBtn.addEventListener("click", ask); $(".orders-close").addEventListener("click", close); input.addEventListener("input", show);
  box.addEventListener("click", function (e) { if (e.target === box) close(); });
  $("form", box).addEventListener("submit", function (e) { e.preventDefault(); if (match(input.value).length) $("button", list).click(); else show(); });
  box.addEventListener("keydown", function (e) { if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return; var b = $$("button", list), i = b.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1); e.preventDefault(); (i < 0 ? input : b[Math.min(i, b.length - 1)]).focus(); });
  addEventListener("keydown", function (e) { if (e.key === "/" && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !$("dialog[open]")) { e.preventDefault(); ask(); } });

  /* ---------- 3. The floor robot ---------- */
  var NS = "http://www.w3.org/2000/svg", svg, bot, path, P = [], top0 = 0, R = { x: 0, y: 0, a: Math.PI / 2, v: 0, i: 0 }, raf = 0, last = 0;
  function mk(t, a, p) { var n = document.createElementNS(NS, t); for (var k in a) n.setAttribute(k, a[k]); if (p) p.appendChild(n); return n; }
  function lay() {
    var secs = $$("#robots, #bench, .bin, #robotics, #about, #contact"), W = document.documentElement.clientWidth, side = (W - 1200) / 2;
    if (side < 74) { if (svg) svg.style.display = "none"; P = []; return; }
    if (!svg) {
      svg = mk("svg", { "class": "floorline", "aria-hidden": "true", focusable: "false" }); path = [mk("path", { "class": "tape-edge" }, svg), mk("path", { "class": "tape-mid" }, svg)]; bot = mk("g", { "class": "floorbot" }, svg);
      mk("path", { d: "M30,-16 L150,-62 L150,62 L30,16Z", "class": "beam" }, bot); [[-26, -27], [8, -27], [-26, 17], [8, 17]].forEach(function (w) { mk("rect", { x: w[0], y: w[1], width: 20, height: 10, rx: 4, fill: "#101415" }, bot); });
      mk("rect", { x: -32, y: -21, width: 64, height: 42, rx: 13, fill: "#ff6b1a", stroke: "#16150f", "stroke-width": 2.5 }, bot); mk("rect", { x: -21, y: -13, width: 27, height: 26, rx: 7, fill: "#1d2426" }, bot); mk("circle", { cx: -8, cy: 0, r: 7.5, fill: "#5f6b6e" }, bot); mk("rect", { x: 13, y: -15, width: 13, height: 30, rx: 6, fill: "#121a1c" }, bot); bot.eyes = [-7, 7].map(function (y) { return mk("rect", { x: 17, y: y - 4, width: 5.5, height: 8, rx: 2.7, fill: "#8fe9ff" }, bot); });
      document.body.appendChild(svg);
    }
    svg.style.display = ""; top0 = secs[0].getBoundingClientRect().top + scrollY; var end = secs[secs.length - 1].getBoundingClientRect(), H = end.bottom + scrollY - top0, L = side / 2 + 4, r = 46, x = W - L, d = "M" + x + ",0"; svg.style.top = top0 + "px"; svg.setAttribute("width", W); svg.setAttribute("height", H);
    secs.slice(1).forEach(function (s) { var y = s.getBoundingClientRect().top + scrollY - top0, nx = W - x, k = nx < x ? -1 : 1; d += " V" + (y - r) + " Q" + x + "," + y + " " + (x + k * r) + "," + y + " H" + (nx - k * r) + " Q" + nx + "," + y + " " + nx + "," + (y + r); x = nx; });
    d += " V" + (H - 70); path.forEach(function (p) { p.setAttribute("d", d); });
    var len = path[0].getTotalLength(), n = Math.ceil(len / 8); P = []; for (var i = 0; i <= n; i++) { var q = path[0].getPointAtLength((i / n) * len); P.push([q.x, q.y]); }
    // For any height on the page, how far along the line should the robot be?
    R.i = want(); place(); draw(); wake();
  }
  function want() { var y = scrollY - top0 + innerHeight * 0.56, lo = 0, hi = P.length - 1; if (y <= 0) return 0; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (P[m][1] <= y) lo = m; else hi = m - 1; } return lo; }
  function place() { var p = P[R.i], q = P[Math.min(P.length - 1, R.i + 2)]; R.x = p[0]; R.y = p[1]; R.a = Math.atan2(q[1] - p[1], q[0] - p[0]) || Math.PI / 2; R.v = 0; }
  function draw() { bot.setAttribute("transform", "translate(" + R.x.toFixed(1) + "," + R.y.toFixed(1) + ") rotate(" + ((R.a * 180) / Math.PI).toFixed(1) + ")"); }
  function tick(now) {
    raf = 0; if (!P.length || window.__halt || document.hidden) { last = 0; return; } var dt = last ? Math.min(0.04, (now - last) / 1000) : 0.016; last = now;
    var goal = want(), gap = goal - R.i, far = Math.abs(gap); if (far * 8 > 5200) { R.i = Math.max(0, Math.min(P.length - 1, goal - Math.sign(gap) * 90)); place(); if (gap < 0) R.a += Math.PI; gap = goal - R.i; far = Math.abs(gap); }
    if (far < 2 && R.v < 12) { R.v = 0; var n1 = P[Math.min(P.length - 1, R.i + 3)], n0 = P[Math.max(0, R.i - 3)], off = Math.atan2(n1[1] - n0[1], n1[0] - n0[0]) - R.a; off -= 2 * Math.PI * Math.round(off / (2 * Math.PI)); R.a += off * Math.min(1, dt * 7); R.x += (P[R.i][0] - R.x) * Math.min(1, dt * 7); R.y += (P[R.i][1] - R.y) * Math.min(1, dt * 7); draw(); if (Math.abs(off) < 0.01) { last = 0; return; } raf = requestAnimationFrame(tick); return; }
    var steps = 4, h = dt / steps, dir = gap < 0 ? -1 : 1;
    for (var s = 0; s < steps; s++) {
      // Where is the line under the sensors?
      var b = R.i, bd = 1e9; for (var k = -14; k <= 14; k++) { var c = P[R.i + k]; if (c) { var e = (c[0] - R.x) * (c[0] - R.x) + (c[1] - R.y) * (c[1] - R.y); if (e < bd) { bd = e; b = R.i + k; } } } R.i = b;
      var left = Math.abs(goal - R.i) * 8, ahead = P[Math.max(0, Math.min(P.length - 1, R.i + dir * Math.round(3 + R.v / 90)))], turn = Math.atan2(ahead[1] - R.y, ahead[0] - R.x) - R.a; turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
      var top = Math.min(2300, left * 4.5) * Math.max(0.05, Math.cos(Math.min(1.5, Math.abs(turn)))); R.v += (top - R.v) * Math.min(1, h * 9); R.a += Math.max(-16, Math.min(16, turn * 15)) * h; R.x += Math.cos(R.a) * R.v * h; R.y += Math.sin(R.a) * R.v * h;
      if (bd > 14400) place();
    }
    draw(); raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && P.length && !window.__halt && !reduce.matches) raf = requestAnimationFrame(tick); }
  addEventListener("scroll", wake, { passive: true }); document.addEventListener("visibilitychange", wake);
  var rt = 0, relay = function () { clearTimeout(rt); rt = setTimeout(lay, 160); }; if ("ResizeObserver" in window) new ResizeObserver(relay).observe(document.body); else addEventListener("load", relay); relay();

  /* ---------- 4. Live previews: hover a robot and it runs ---------- */
  if (fine.matches) $$("[data-bot]").forEach(function (a) {
    var t = 0, view = $(".bot-view", a);
    function on() { if (window.__halt || reduce.matches || $("iframe", view)) return; clearTimeout(t); t = setTimeout(function () { var f = document.createElement("iframe"); f.src = "/robots/" + a.getAttribute("data-bot") + "/?mini"; f.tabIndex = -1; f.title = "Live preview"; f.setAttribute("aria-hidden", "true"); f.addEventListener("load", function () { setTimeout(function () { f.classList.add("on"); }, 350); }); view.appendChild(f); }, 180); }
    function off() { clearTimeout(t); var f = $("iframe", view); if (f) f.remove(); }
    a.addEventListener("pointerenter", on); a.addEventListener("pointerleave", off); a.addEventListener("focus", on); a.addEventListener("blur", off);
  });

  var was = ""; try { was = sessionStorage.getItem("halt"); } catch (e) { /* private mode */ } if (was) halt(true);
})();
