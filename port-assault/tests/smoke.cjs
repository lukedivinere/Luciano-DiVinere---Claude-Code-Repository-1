// Real keyboard and mouse input: node tests/smoke.cjs
const { serve, open } = require('./util.cjs');
(async () => {
  const { url, close } = await serve(), { page, browser, errors } = await open(url, 480, 270); let bad = 0;
  const S = () => page.evaluate(() => ({ ...GAME.s, x: GAME.P.pos.x, z: GAME.P.pos.z, y: GAME.P.pos.y, yaw: GAME.P.yaw, eye: GAME.P.eye })), wait = t => page.waitForTimeout(t), ok = (n, c, d = '') => { console.log(c ? 'pass' : 'FAIL', n, d); if (!c) bad++; };
  await page.click('#bKeys'); ok('controls panel opens', await page.isVisible('#keys')); await page.click('#bSet'); ok('settings panel opens', await page.isVisible('#settings'));
  await page.click('#bPlay'); await wait(500); await page.evaluate(() => { GAME.P.god = true; }); let a = await S(), b; ok('campaign starts', a.state === 'play', JSON.stringify(a)); ok('mouse captured', await page.evaluate(() => document.pointerLockElement === document.getElementById('view')));
  const hold = async (k, t = 700) => { const p = await S(); await page.keyboard.down(k); await wait(t); await page.keyboard.up(k); const q = await S(); return [q.x - p.x, q.z - p.z]; };
  let d = await hold('w'); ok('W forward', d[1] < -.3, d); d = await hold('s'); ok('S back', d[1] > .3, d); d = await hold('a'); ok('A left', d[0] < -.3, d); d = await hold('d'); ok('D right', d[0] > .3, d);
  a = await S(); /* headless Chromium cancels captured mouse moves out, so send one directly */ await page.evaluate(() => dispatchEvent(new MouseEvent('mousemove', { movementX: 60, movementY: 0 }))); b = await S(); ok('moving the mouse right turns right', b.yaw < a.yaw, [a.yaw, b.yaw]);
  await page.mouse.down(); await wait(700); await page.mouse.up(); b = await S(); ok('left click shoots', b.mag < a.mag, b.mag);
  await page.mouse.down({ button: 'right' }); await wait(900); b = await S(); ok('right click aims', b.ads > .7, b.ads); await page.mouse.up({ button: 'right' });
  await page.keyboard.press('g'); await wait(1200); b = await S(); ok('G throws a grenade', b.nades === 3 && b.bombs === 1, [b.nades, b.bombs]);
  await wait(1500); await page.keyboard.press('r'); await wait(300); b = await S(); ok('R reloads', b.reload > 0 || b.mag === 30, b.reload);
  await page.keyboard.down('c'); await wait(700); b = await S(); ok('C crouches', b.eye < 1.3, b.eye); await page.keyboard.up('c');
  await page.keyboard.press('p'); await wait(200); ok('pause', (await S()).state === 'pause' && await page.isVisible('#pause')); await page.click('#bResume'); await wait(300); ok('resume', (await S()).state === 'play');
  await page.evaluate(() => GAME.finish(false)); ok('end screen', await page.isVisible('#end')); await page.click('#bAgain'); await wait(300); ok('retry', (await S()).state === 'play');
  ok('no page errors', !errors.length, errors); await browser.close(); close(); process.exit(bad ? 1 : 0);
})();
