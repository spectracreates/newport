# devmarvel.vercel.app

Personal portfolio of Oluwayomi Marvellous. Static site: everything served lives in `public/`.

- `npm run build` copies `public/` to `build/` for Vercel
- `node --test tests/*` runs the project and robot engines' tests
- `node src/robots/build.mjs` builds the ten robot pages in `public/robots/`. Each robot's logic is in `src/robots/engines/`, its drawing in `src/robots/apps/`, and its words in `src/robots/list.mjs`
- `public/deck.js` is the emergency stop, the order box and the line-following floor robot
- `src/world/world.js` is the 3D workshop (Three.js). Rebuild it with `npx esbuild src/world/world.js --bundle --minify --format=iife --target=es2020 --outfile=public/world.js` after `npm i --no-save three@0.188.0 esbuild`

## The humanoid site (the front page, `/`)

A real humanoid (Unitree G1 open model, BSD 3-Clause) in a virtual studio, with its own design separate from `DESIGN.md`. Source is in `src/inside/`, page in `public/index.html`, files in `public/inside/`. The earlier portfolio lives at `/work/`.

- Rebuild: `npm i --no-save three@0.188.0 esbuild`, then `npx esbuild src/inside/main.js --bundle --minify --format=esm --target=es2022 --outfile=public/inside/main.js`
- Books: edit `public/inside/books.json`, newest title first. The first one is printed on the book the robot holds. No rebuild needed.
- `tools/humanoid/sim.py` runs Unitree's walking controller in MuJoCo and records `motion.json`. `tools/humanoid/parts.py` turns the engineering model into the web meshes.
- Interruptions live in the `EV` object in `src/inside/main.js`.
