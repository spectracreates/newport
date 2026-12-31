// Builds the robot projects: bundles the code and writes one page each. Run: node src/robots/build.mjs
import { build } from "esbuild"; import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { ROBOTS } from "./list.mjs";
const root = path.join(import.meta.dirname, "../.."), out = path.join(root, "public/robots");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.copyFileSync(path.join(import.meta.dirname, "lab.css"), path.join(out, "lab.css"));
const ready = ROBOTS.filter((r) => fs.existsSync(path.join(import.meta.dirname, "apps", r.id + ".js")));
await build({ entryPoints: ready.map((r) => path.join(import.meta.dirname, "apps", r.id + ".js")), bundle: true, minify: true, splitting: true, format: "esm", target: "es2022", outdir: path.join(out, "js"), chunkNames: "[name]-[hash]", logLevel: "warning" });
const stamp = (f) => createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 8), css = stamp(path.join(out, "lab.css")), esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
ready.forEach((r, i) => {
  const next = ready[(i + 1) % ready.length], js = stamp(path.join(out, "js", r.id + ".js")), dir = path.join(out, r.id); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${esc(r.name)} | Oluwayomi Marvellous</title>
    <meta name="description" content="${esc(r.title + " " + r.card)}" />
    <meta name="theme-color" content="#d3d7da" />
    <meta property="og:title" content="${esc(r.title)}" />
    <meta property="og:description" content="${esc(r.card)}" />
    <meta property="og:image" content="https://devmarvel.vercel.app/media/robots/${r.id}.webp" />
    <meta property="og:url" content="https://devmarvel.vercel.app/robots/${r.id}/" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="preload" href="/inside/fonts/funnel-500.woff2" as="font" type="font/woff2" crossorigin />
    <link rel="stylesheet" href="/robots/lab.css?v=${css}" />
    <script type="module" src="/robots/js/${r.id}.js?v=${js}"></script>
  </head>
  <body>
    <canvas id="view" role="img" aria-label="${esc(r.title + " " + r.card)}"></canvas>
    <header><a href="/work/#robots">All robots</a><div><button type="button" id="tune" aria-expanded="false" aria-controls="dials">Tune</button><button type="button" id="open">How it works</button><a href="/robots/${next.id}/">Next robot</a></div></header>
    <main><h1>${esc(r.title)}</h1><p id="say" role="status">Loading.</p><div id="keys"></div></main>
    <div id="dials" role="group" aria-label="Settings"></div>
    <dialog id="how" aria-label="How it works"><button type="button" data-close>Close</button>
      ${r.how.map(([h, p]) => `<h2>${esc(h)}</h2>${p.map((x) => `<p>${esc(x)}</p>`).join("")}`).join("\n      ")}
      <h2>Built with</h2><p>${esc(r.stack)}. <a href="https://github.com/spectracreates/newport/tree/main/src/robots/apps/${r.id}.js">Read the code</a> or <a href="/inside/credits.html">see the credits</a>.</p>
    </dialog>
    <noscript>This one needs JavaScript, because the robot runs in your browser.</noscript>
  </body>
</html>
`);
});
console.log("robots:", ready.length, "pages,", Math.round(fs.readdirSync(path.join(out, "js")).reduce((t, f) => t + fs.statSync(path.join(out, "js", f)).size, 0) / 1024) + " KB of code");
