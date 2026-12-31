# devmarvel.vercel.app

Personal portfolio of Oluwayomi Marvellous. Static site: everything served lives in `public/`.

- `npm run build` copies `public/` to `build/` for Vercel
- `node --test tests/*` runs the project and robot engines' tests
- `node src/robots/build.mjs` builds the ten robot pages in `public/robots/`. Each robot's logic is in `src/robots/engines/`, its drawing in `src/robots/apps/`, and its words in `src/robots/list.mjs`
- `src/robots/stage.js` is the shared studio (light, camera, touch), `telemetry.js` draws forces and motor effort, `phys/sim.mjs` runs the robots' controllers in MuJoCo. Physics files are in `public/phys/`; `tools/humanoid/models.py` and `packs.py` make them, `tools/record-*.mjs` record the clips
- `node src/work/build.mjs` builds the hall at `/work/`. Projects, screens, jobs and words are in `src/work/list.mjs`
- Setup for rebuilding: `npm i --no-save three@0.188.0 esbuild @mujoco/mujoco`

## The humanoid site (the front page, `/`)

A real humanoid (Unitree G1 open model, BSD 3-Clause) in a virtual studio. Source is in `src/inside/`, page in `public/index.html`, files in `public/inside/`. The earlier portfolio lives at `/work/`.

- Rebuild: `npm i --no-save three@0.188.0 esbuild`, then `npx esbuild src/inside/main.js --bundle --minify --format=esm --target=es2022 --outfile=public/inside/main.js`
- Books: edit `public/inside/books.json`, one `["Title", "Author"]` per line. The first is the book the robot starts with, and every title appears on the library shelves (up to 128). No rebuild needed.
- `tools/humanoid/sim.py` runs Unitree's walking controller in MuJoCo and records `motion.json`. `tools/humanoid/parts.py` turns the engineering model into the web meshes.
- Interruptions live in the `EV` object in `src/inside/main.js`.
