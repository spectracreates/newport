// Builds the robot projects: bundles the code and writes one page each. Run: node src/robots/build.mjs
import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { ROBOTS } from "./list.mjs";
const root = path.join(import.meta.dirname, "../.."), out = path.join(root, "public/robots"), v = Object.fromEntries;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.copyFileSync(path.join(import.meta.dirname, "lab.css"), path.join(out, "lab.css"));
await build({ entryPoints: ROBOTS.map((r) => path.join(import.meta.dirname, "apps", r.id + ".js")), bundle: true, minify: true, splitting: true, format: "esm", target: "es2020", outdir: path.join(out, "js"), chunkNames: "[name]-[hash]", logLevel: "warning" });
const stamp = (f) => createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 8), css = stamp(path.join(out, "lab.css"));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
ROBOTS.forEach((r, i) => {
  const next = ROBOTS[(i + 1) % ROBOTS.length], js = stamp(path.join(out, "js", r.id + ".js")), dir = path.join(out, r.id); fs.mkdirSync(dir, { recursive: true });
  const name = r.tape.charAt(0) + r.tape.slice(1).toLowerCase();
  fs.writeFileSync(path.join(dir, "index.html"), `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${esc(name)} | Marvel’s robot lab</title>
    <meta name="description" content="${esc(r.title + " " + r.line)}" />
    <meta name="theme-color" content="#0a2026" />
    <meta property="og:title" content="${esc(r.title)}" />
    <meta property="og:description" content="${esc(r.line)}" />
    <meta property="og:image" content="https://devmarvel.vercel.app/media/robots/${r.id}.webp" />
    <meta property="og:url" content="https://devmarvel.vercel.app/robots/${r.id}/" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="preload" href="/fonts/bricolage.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/robots/lab.css?v=${css}" />
    <script type="module" src="/robots/js/${r.id}.js?v=${js}"></script>
  </head>
  <body>
    <a class="skip" href="#pendant">Skip to controls</a>
    <header class="bar"><a class="tape" href="/" aria-label="Marvel, home">MARVEL</a><a class="back" href="/work/#robots">All ten robots</a></header>
    <main>
      <div class="bay">
        <div class="floor"><canvas role="img" aria-label="${esc(r.title + " " + r.line)} Use the controls to run it."></canvas><p class="say" role="status"></p></div>
        <aside class="pendant" id="pendant" aria-label="Controls">
          <div class="head"><span class="tape">${r.tape}</span><h1>${esc(r.title)}</h1><p>${esc(r.line)}</p></div>
          <div class="keys"></div>
          <div class="screen"><dl></dl></div>
          <div class="dials"></div>
          <div class="halt"><button class="estop" type="button" aria-pressed="false" aria-label="Emergency stop: freeze or restart all motion"><b>Stop</b></button><p>Emergency stop. Freezes everything. Press again to carry on.</p></div>
        </aside>
      </div>
      <section class="notes">
        ${r.how.map(([h, p]) => `<div><h2>${esc(h)}</h2><p>${esc(p)}</p></div>`).join("\n        ")}
      </section>
      <p class="made">${esc(r.stack)}. <a href="https://github.com/spectracreates/newport/tree/main/src/robots/apps/${r.id}.js">Read the code</a></p>
      <a class="next" href="/robots/${next.id}/"><span>Next robot</span><strong>${esc(next.title)}</strong></a>
    </main>
    <noscript><p class="made">This one needs JavaScript, because the robot runs in your browser.</p></noscript>
  </body>
</html>
`);
});
console.log("robots:", ROBOTS.length, "pages,", Math.round(fs.readdirSync(path.join(out, "js")).reduce((t, f) => t + fs.statSync(path.join(out, "js", f)).size, 0) / 1024) + " KB of code");
