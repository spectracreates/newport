// Builds /work/: one hall, every project. Run: node src/work/build.mjs
import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { PROJECTS, PARTS, JOBS, TOOLS, WALL } from "./list.mjs"; import { ROBOTS } from "../robots/list.mjs";
const root = path.join(import.meta.dirname, "../.."), out = path.join(root, "public/work"), esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), stamp = (f) => createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 8);
fs.mkdirSync(out, { recursive: true }); fs.copyFileSync(path.join(import.meta.dirname, "work.css"), path.join(out, "work.css")); await build({ entryPoints: [path.join(import.meta.dirname, "main.js")], bundle: true, minify: true, format: "esm", target: "es2022", outfile: path.join(out, "main.js"), logLevel: "warning" });
const link = ([t, u], i) => `<a class="${i ? "quiet" : "pill"}" href="${u}"${/^http|\.mp4/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${esc(t)}</a>`, more = '<button type="button" class="quiet" data-more>How it works</button>';
const project = (p) => `<article id="${p.id}" data-nav="${esc(p.name)}" data-media='${JSON.stringify([p.media, ...(p.extra || [])]).replace(/'/g, "&#39;")}'>
        <h2>${esc(p.title)}</h2><p>${esc(p.line)}</p><nav>${p.go.map(link).join("")}${more}</nav>
        ${p.media.img ? `<img class="flat" src="${p.media.img}" alt="${esc(p.name)}" width="${p.media.w}" height="${p.media.h}" loading="lazy" />` : ""}
        <div class="more"><h3>${esc(p.name)}</h3><p>${esc(p.about)}</p><ul>${p.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>${p.shot ? `<img src="${p.shot[0]}" alt="${esc(p.shot[1])}" loading="lazy" />` : ""}${p.calc ? `<h3>Try the pricing</h3><form class="calc"><label>Item price on eBay, $<input name="p" type="number" inputmode="decimal" min="1" value="210" /></label><label>Shipping weight, lb<input name="w" type="number" inputmode="decimal" min="0" step="0.1" value="1.1" /></label><label>Naira per $1<input name="r" type="number" inputmode="decimal" min="1" value="1385" /></label><p>You pay <output></output></p></form><p>The same formula the store runs on its server: item × rate, plus weight × $5 × rate (1 lb minimum), each rounded up to the next ₦100, plus a ₦5,000 service fee.</p>` : ""}<p>Built with: ${esc(p.stack)}.</p>${p.code ? `<p><a href="https://github.com/spectracreates/newport/tree/main/public${p.code}" target="_blank" rel="noopener">Read the code</a></p>` : ""}</div>
      </article>`;
fs.writeFileSync(path.join(out, "index.html"), `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>Everything I’ve built | Oluwayomi Marvellous</title>
    <meta name="description" content="Walk the hall with a humanoid robot: ten playable robots, twelve projects and the work behind them, by Oluwayomi Marvellous in Lagos." />
    <meta name="theme-color" content="#0a0c0f" />
    <meta property="og:title" content="Everything I’ve built" /><meta property="og:description" content="Ten playable robots, twelve projects and the work behind them." /><meta property="og:image" content="https://devmarvel.vercel.app/media/work.jpg" /><meta property="og:url" content="https://devmarvel.vercel.app/work/" /><meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="preload" href="/inside/fonts/funnel-500.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/work/work.css?v=${stamp(path.join(out, "work.css"))}" />
    <script type="module" src="/work/main.js?v=${stamp(path.join(out, "main.js"))}"></script>
  </head>
  <body class="dark">
    <canvas id="view" aria-hidden="true"></canvas>
    <header><a href="/">Oluwayomi Marvellous</a><div><button type="button" id="all">Everything</button><a href="#contact">Contact</a></div></header>
    <main id="stops">
      <article id="top" data-nav="Start"><h1>Everything I’ve built.</h1><p>Walk the hall. Ten robots you can play with, twelve projects, and the jobs that taught me how things break.</p><nav></nav></article>
      <article id="robots" data-nav="Robots"><h2>Ten robots. Please touch them.</h2><p>Four run on the physics engine that robotics labs use. All ten run in your browser.</p><nav class="ten">${ROBOTS.map((r) => `<a href="/robots/${r.id}/">${esc(r.name)}</a>`).join("")}</nav></article>
      ${PROJECTS.map(project).join("\n      ")}
      <article id="parts" data-nav="More builds"><h2>From the parts bin.</h2><p>Smaller things that each solved one problem.</p><nav class="ten">${PARTS.map(([t, u, d]) => `<a href="${u}" target="_blank" rel="noopener" title="${esc(d)}">${esc(t)}</a>`).join("")}</nav><div class="more flat"><ul>${PARTS.map(([t, , d]) => `<li>${esc(t)}: ${esc(d)}</li>`).join("")}</ul></div></article>
      <article id="tools" data-nav="The tools I use" data-media='${JSON.stringify([{ type: WALL, w: 1700, h: 1040, on: "#f2b705", ink: "#14181b" }])}'><h2>The tools I use.</h2><dl>${TOOLS.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl><nav><button type="button" class="quiet" data-more>What I built with them</button></nav>
        <div class="more"><h3>What I built with them</h3><ul>${PROJECTS.map((p) => `<li>${esc(p.name)}: ${esc(p.stack)}.</li>`).join("")}<li>This website: Three.js, MuJoCo, and Claude as my coding partner.</li></ul></div></article>
      <article id="about" data-nav="Where I’ve worked"><h2>Where I’ve worked.</h2><dl>${JOBS.map(([y, r, c]) => `<div><dt>${c.replace(/&/g, "&amp;")}</dt><dd>${r.replace(/&/g, "&amp;")}, ${y}</dd></div>`).join("")}</dl><nav><a class="pill" href="/Oluwayomi-Marvellous-CV.pdf">CV</a><button type="button" class="quiet" data-more>Who I work with</button></nav>
        <div class="more"><h3>Who I work with</h3><ul><li>Companies: internal systems, automation and IT that save a team hours every week.</li><li>Creative studios: a developer who speaks motion and design, so the build keeps the craft.</li><li>Remote teams: full-stack, motion and automation work from Lagos.</li><li>Local businesses: websites, chatbots and payments that turn enquiries into orders.</li></ul></div></article>
      <article id="school" data-nav="My school" data-media='${JSON.stringify([{ img: "/media/futa-gate.webp", w: 1720, h: 944 }])}'><h2>I studied at FUTA.</h2><p>B.Tech in Computer Science, Federal University of Technology, Akure, 2018 to 2023. A master’s in robotics is next.</p><nav><button type="button" class="pill" data-more>Certificates and what’s next</button></nav>
        <div class="more"><img src="/media/futa-computing.webp" width="1400" height="934" alt="The School of Computing building at the Federal University of Technology, Akure" loading="lazy" /><p>The School of Computing, FUTA. Photo by MediaMOF, <a href="/inside/credits.html">CC BY-SA 4.0</a>.</p><h3>Certificates</h3><ul><li>Microsoft Power Platform Fundamentals</li><li>CompTIA Network+</li><li>Zapier Certified Expert</li><li>n8n Contributor</li></ul><h3>Next: real ones</h3><p>I’m working toward a master’s in robotics in Europe. Robots need what I already do every day: motion that feels right, software that doesn’t break, and systems people can trust.</p></div></article>
      <article id="contact" data-nav="Contact"><h2>Bring me a problem.</h2><p>A process that should run itself, a product that should move, a site that should sell. Tell me what you’re building.</p><nav><a class="pill" href="mailto:oladejimarvel@gmail.com">Email me</a><a class="quiet" href="tel:+2349130563103">+234 913 056 3103</a><a class="quiet" href="https://www.linkedin.com/in/oluwayomi-marvellous-6599b3382/">LinkedIn</a><a class="quiet" href="https://github.com/spectracreates">GitHub</a></nav></article>
    </main>
    <div id="rail" aria-hidden="true"><i></i></div><p id="say" role="status"></p>
    <dialog id="how"><button type="button" data-close>Close</button><div></div></dialog>
  </body>
</html>
`); console.log("work:", PROJECTS.length, "projects,", Math.round(fs.statSync(path.join(out, "main.js")).size / 1024) + " KB");
