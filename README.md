# devmarvel.vercel.app

Personal portfolio of Oluwayomi Marvellous. Static site: everything served lives in `public/`.

- `npm run build` copies `public/` to `build/` for Vercel
- `node --test tests/*` runs the project and robot engines' tests
- `node src/robots/build.mjs` builds the ten robot pages in `public/robots/`. Each robot's logic is in `src/robots/engines/`, its drawing in `src/robots/apps/`, and its words in `src/robots/list.mjs`
- `public/deck.js` is the emergency stop, the order box and the line-following floor robot
- `src/world/world.js` is the 3D workshop (Three.js). Rebuild it with `npx esbuild src/world/world.js --bundle --minify --format=iife --target=es2020 --outfile=public/world.js` after `npm i --no-save three@0.188.0 esbuild`
