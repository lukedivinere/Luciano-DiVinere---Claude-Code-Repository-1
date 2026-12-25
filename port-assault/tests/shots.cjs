// Renders a few staged frames to PNG: node tests/shots.cjs <outdir>
const { serve, open } = require('./util.cjs');
(async () => {
  const out = process.argv[2] || '.', { url, close } = await serve(), { page, browser, errors } = await open(url, 1280, 720);
  await page.screenshot({ path: out + '/0-title.png' });
  const shot = async (n, f) => { await page.evaluate(f); await page.screenshot({ path: `${out}/${n}.png` }); };
  await page.evaluate(() => { GAME.start(0); GAME.P.god = true; });
  await shot('1-start', () => { GAME.frame(1 / 30, 45); });
  await shot('2-fight', () => { GAME.P.pos.set(0, 0, -21); GAME.frame(1 / 30, 60); });
  await shot('3-aim', () => { const e = GAME.enemies.find(e => !e.dead); GAME.P.yaw = Math.atan2(-(e.pos.x - GAME.P.pos.x), -(e.pos.z - GAME.P.pos.z)); GAME.mouse.aim = true; GAME.frame(1 / 30, 20); });
  await shot('4-fire', () => { GAME.mouse.fire = true; GAME.frame(1 / 60, 7); GAME.mouse.fire = false; });
  await shot('5-throw', () => { GAME.mouse.aim = false; GAME.frame(1 / 30, 12); GAME.throwNade(); GAME.frame(1 / 60, 18); });
  await shot('6-boom', () => { GAME.frame(1 / 60, 118); });
  await shot('7-quay', () => { GAME.P.pos.set(-1, 0, -146); GAME.P.yaw = 0; GAME.frame(1 / 30, 40); });
  console.log(errors.length ? errors : 'no page errors'); await browser.close(); close();
})();
