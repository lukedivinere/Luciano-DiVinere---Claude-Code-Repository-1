# Port street assault

A browser first-person shooter built from the soldier start screen. Plain scripts, no build step.

- `index.html`: title screen, menus and on-screen display
- `js/world.js`: street layout, collision, pathfinding
- `js/fx.js`: sound, particles, picture grading
- `js/game.js`: player, rifle and square sight, grenades, enemies
- `js/three.min.js` (three.js r160) and `js/three-extras.min.js` (its GLTFLoader, SkeletonUtils and mergeGeometries): MIT licensed
- `assets/`: images, models and animation clips generated with Higgsfield

Run it with any static server, for example `python3 -m http.server` in this folder.

Tests need Playwright: `node tests/smoke.cjs` (real input), `node tests/bot.cjs` (a bot plays the whole street), `node tests/shots.cjs <dir>` (staged frames).
