// A simple bot plays the whole street without drawing: node tests/bot.cjs [difficulty] [runs]
const { serve, open } = require('./util.cjs');
(async () => {
  const { url, close } = await serve(), { page, browser, errors } = await open(url, 160, 90);
  const r = await page.evaluate(([diff, runs]) => {
    const G = GAME, V = THREE.Vector3, out = []; window.requestAnimationFrame = () => 0; G.save.diff = diff;
    for (let n = 0; n < runs; n++) {
      G.start(0); let deaths = 0, t = 0, path = null, pt = 0, react = 0, stuck = 0; const eye = new V(), q = new V(), dt = 1 / 40, where = [];
      while (t < 900) {
        const s = G.s; if (s.state === 'end') { if (s.killed === s.total && G.P.hp > 0) break; deaths++; where.push(Math.round(G.P.pos.z)); if (deaths > 12) break; G.start(G.save.cp); path = null; continue; }
        t += dt; eye.set(G.P.pos.x, G.P.pos.y + G.P.eye, G.P.pos.z); let best = null, bd = 60;
        for (const e of G.enemies) if (!e.dead) { q.set(e.pos.x, 1.3, e.pos.z); const d = q.distanceTo(eye); if (d < bd && G.World.clear(eye, q)) { best = e; bd = d; } }
        for (const k in G.keys) G.keys[k] = false; G.mouse.fire = false; G.mouse.aim = !!best;
        if (best) { react += dt; const w = .035; q.set(best.pos.x, 1.2, best.pos.z).sub(eye).normalize(); const yaw = Math.atan2(-q.x, -q.z) + Math.sin(t * 5) * w, pit = Math.asin(q.y) + Math.cos(t * 4) * w * .6; let dy = yaw - G.P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); G.P.yaw += Math.max(-5 * dt, Math.min(5 * dt, dy)); G.P.pitch += (pit - G.P.pitch) * .3; if (react > .35 && Math.abs(dy) < .06) G.mouse.fire = true; G.keys[Math.sin(t * 1.3) > 0 ? 'KeyA' : 'KeyD'] = true; path = null; }
        else { react = 0; pt -= dt; if (G.P.hp < 60) { if (s.mag < 20) G.startReload(); } else { if (!path || pt <= 0) { let tx = 0, tz = -148; if (s.wave > 5 && s.alive) { const e = G.enemies.find(e => !e.dead); tx = e.pos.x; tz = e.pos.z; } path = G.World.path(G.P.pos.x, G.P.pos.z, tx, tz); pt = 1; } if (path && path.length > 5) { const yaw = Math.atan2(-(path[4] - G.P.pos.x), -(path[5] - G.P.pos.z)); let dy = yaw - G.P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); G.P.yaw += Math.max(-6 * dt, Math.min(6 * dt, dy)); if (Math.abs(dy) < .5) G.keys.KeyW = true; if (path[2] !== undefined && Math.hypot(path[2] - G.P.pos.x, path[3] - G.P.pos.z) < .7) path.splice(0, 2); } else stuck++; if (s.mag < 12) G.startReload(); } }
        G.frame(dt, 1, false);
      }
      const s = G.s; out.push({ won: s.state === 'end' && s.killed === s.total, seconds: Math.round(t), deaths, where, killed: s.killed, alive: s.alive, z: Math.round(G.P.pos.z), res: s.res, stuck });
    } return out;
  }, [+(process.argv[2] || 1), +(process.argv[3] || 2)]);
  for (const x of r) console.log(JSON.stringify(x)); console.log(errors.length ? errors : 'no page errors'); await browser.close(); close(); process.exit(r.every(x => x.won) && !errors.length ? 0 : 1);
})();
