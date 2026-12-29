# devmarvel.vercel.app

Personal portfolio of Oluwayomi Marvellous. Static site: everything served lives in `public/`.

- `npm run build` copies `public/` to `build/` for Vercel
- `node --test tests/*.test.js` runs the project engines' tests
- `src/world/world.js` is the 3D workshop (Three.js). Rebuild it with `npx esbuild src/world/world.js --bundle --minify --format=iife --target=es2020 --outfile=public/world.js` after `npm i --no-save three@0.188.0 esbuild`
