// The game: loading, player, rifle, grenades, enemies, menus.
'use strict';
(() => {
  const T = THREE, $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const { rnd } = Fx, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  // ---- saved settings ----
  const KEY = 'port-assault-v1';
  const save = Object.assign({ sens: 1, vol: .8, diff: 1, gfx: 0, cp: 0 }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };

  // ---- renderer ----
  const canvas = $('view');
  let R; try { R = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
  catch { $('loadt').textContent = 'This game needs WebGL, which is switched off or unavailable in this browser.'; return; }
  R.autoClear = false; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const pic = new Picture(R), scene = new T.Scene(), cam = new T.PerspectiveCamera(72, 1, .05, 900), vs = new T.Scene(), vcam = new T.PerspectiveCamera(50, 1, .02, 10);
  cam.rotation.order = 'YXZ'; let scale = 1, vw = 1, vh = 1;
  function resize() {
    vw = innerWidth || 1; vh = innerHeight || 1; const s = Math.min(devicePixelRatio || 1, 1.5) * (+save.gfx || scale), w = Math.max(64, vw * s | 0), h = Math.max(64, vh * s | 0);
    R.setPixelRatio(1); R.setSize(w, h, false); pic.size(w, h); cam.aspect = vcam.aspect = vw / vh;
  }
  addEventListener('resize', resize);

  // ---- loading ----
  const tex = {}, assets = {}; let done = 0; const total = 12;
  const tick = () => { done++; $('bar').firstElementChild.style.width = done / total * 100 + '%'; };
  const img = (k, f = k) => new Promise((ok, no) => new T.TextureLoader().load(`assets/${f}.jpg`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; tex[k] = t; tick(); ok(); }, undefined, () => no(new Error(f))));
  const get = async (f, kind) => { const r = await fetch('assets/' + f); if (!r.ok) throw new Error(f); return r[kind](); };
  const glb = async (k, f) => { const b = await get(f, 'arrayBuffer'); assets[k] = await new Promise((ok, no) => new THREEX.GLTFLoader().parse(b, '', ok, no)); tick(); };
  Promise.all([...['brick', 'road', 'conc', 'steel', 'facade', 'crate', 'sky', 'soldier', 'rifle'].map(k => img(k)), glb('soldier', 'soldier.glb'), glb('rifle', 'rifle.glb'), get('clips.json', 'json').then(c => { assets.clips = c; tick(); })])
    .then(setup).catch(e => { console.error(e); $('loadt').textContent = 'Part of the game did not load. Reload the page to try again.'; });

  // ---- scene ----
  let sun, vsun, muzzleLight, vmLight, boomLight, fireLights = [];
  const SUN = V(.22, .4, -1).normalize();
  function setup() {
    tex.steel2 = tex.steel.clone(); tex.ripple = tex.conc.clone(); tex.ripple.wrapS = tex.ripple.wrapT = T.RepeatWrapping; tex.ripple.repeat.set(90, 150);
    const sky = tex.sky; sky.wrapS = T.MirroredRepeatWrapping; sky.repeat.set(2, 1); sky.offset.x = .08;
    const dome = new T.Mesh(new T.CylinderGeometry(420, 420, 560, 48, 1, true), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false, color: 0xd8d8d8 }));
    dome.position.y = 190; const cap = new T.Mesh(new T.CircleGeometry(421, 48), new T.MeshBasicMaterial({ color: 0x1a333c, fog: false })); cap.rotation.x = Math.PI / 2; cap.position.y = 469;
    const heaven = new T.Group(); heaven.add(dome, cap); scene.add(heaven); scene.userData.heaven = heaven;
    scene.fog = new T.FogExp2(0x4d5558, .0105);
    const pm = new T.PMREMGenerator(R), es = new T.Scene(); es.add(heaven.clone()); const env = pm.fromScene(es, 0, 1, 1000).texture; scene.environment = env; vs.environment = env;
    for (const s of [scene, vs]) s.add(new T.HemisphereLight(0x9fc0cc, 0x4a3c33, s === vs ? 1.2 : 1.9));
    sun = new T.DirectionalLight(0xff9d5c, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 26, bottom: -26, near: 1, far: 120 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04; scene.add(sun, sun.target);
    const fill = new T.DirectionalLight(0xa9c6d0, 1.7); fill.position.set(-.4, 1, 1); scene.add(fill);      // sky light on the faces the player sees
    vsun = new T.DirectionalLight(0xff9d5c, 1.7); const vf = new T.DirectionalLight(0xa9c8d4, 1.5); vf.position.set(-.5, 1, .6); vs.add(vsun, vf);
    muzzleLight = new T.PointLight(0xffb060, 0, 16, 1.6); boomLight = new T.PointLight(0xff8a3a, 0, 40, 1.4); vmLight = new T.PointLight(0xffb060, 0, 3); vmLight.position.set(.05, .02, -.9); scene.add(muzzleLight, boomLight); vs.add(vmLight);
    for (let i = 0; i < 3; i++) { const l = new T.PointLight(0xff7a2a, 9, 13, 1.7); fireLights.push(l); scene.add(l); }
    World.build(scene, tex); Fx.init(scene); buildGun(); buildSoldier(); resize();
    cam.position.set(0, 1.68, 2); R.compile(scene, cam);
    $('load').hidden = true; $('bPlay').disabled = false; showContinue(); requestAnimationFrame(loop);
  }

  // ---- rifle, square sight and throwing arm ----
  const gun = new T.Group(), arm = new T.Group(); let reticle, flashes = []; const SZ = .02, RISE = .01, SY = .049 + RISE;
  function buildGun() {
    const m = assets.rifle.scene.children[0]; let mesh; assets.rifle.scene.traverse(o => { if (o.isMesh) mesh = o; });
    tex.rifle.flipY = false; mesh.material = new T.MeshStandardMaterial({ map: tex.rifle, roughness: .52, metalness: .18, side: T.DoubleSide, envMapIntensity: .8 });
    const h = new T.Group(); h.add(m); m.position.set(0, 0, 0); h.rotation.y = -Math.PI / 2; h.position.set(-.056, -.168, 0); gun.add(h);   // origin sits on the top rail
    const wear = tex.conc.clone(); wear.repeat.set(9, 9); const black = new T.MeshStandardMaterial({ map: wear, bumpMap: wear, bumpScale: .4, color: 0x2b2f31, roughness: .62, metalness: .3 }), edge = new T.MeshStandardMaterial({ map: wear, color: 0x565c5e, roughness: .42, metalness: .6 }), grey = new T.MeshStandardMaterial({ map: wear, color: 0x77776d, roughness: .75, metalness: .15 });
    const B = (w, hh, d, x, y, z, mat = black) => { const o = new T.Mesh(new T.BoxGeometry(w, hh, d), mat); o.position.set(x, y, z); gun.add(o); return o; };
    // square holographic sight: sloped side plates, a deep square hood, battery box and controls behind
    const EX = (pts, d, bev = .0009) => new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth: d, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 2 });
    const rr = (s, w, hh, r) => { const x = -w / 2, y = -hh / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + hh - r); s.quadraticCurveTo(x + w, y + hh, x + w - r, y + hh); s.lineTo(x + r, y + hh); s.quadraticCurveTo(x, y + hh, x, y + hh - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
    const frame = (w, hh, t, d) => { const s = rr(new T.Shape(), w, hh, .0065); s.holes.push(rr(new T.Path(), w - t * 2, hh - t * 2, .0035)); const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .0009, bevelThickness: .0009, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -d / 2); return g; };
    const put3 = (g, mat, x, y, z) => { const o = new T.Mesh(g, mat); o.position.set(x, y, z); gun.add(o); return o; };
    const firstPart = gun.children.length;
    put3(frame(.049, .046, .0032, .03), black, 0, SY - RISE, SZ); put3(frame(.0425, .0395, .0016, .005), edge, 0, SY - RISE, SZ + .012);
    for (const sx of [-1, 1]) { const g = EX([[-.02, .004], [.05, .004], [.05, .019], [.034, .025], [.02, .05], [.011, .062], [-.013, .062], [-.02, .05]], .0026); g.rotateY(-Math.PI / 2); put3(g, black, sx * .0268 + .0013, 0, SZ); }
    const base = EX([[-.02, 0], [.06, 0], [.063, .006], [.061, .018], [.056, .022], [.03, .022], [.024, .015], [-.02, .015]], .04); base.rotateY(-Math.PI / 2); put3(base, black, .02, .002, SZ);
    for (const y of [.007, .0145]) B(.034, .0012, .0012, 0, y, SZ + .0645, edge);
    B(.0008, .0075, .014, -.0287, .034, SZ + .006, new T.MeshStandardMaterial({ color: 0x9c8526, roughness: .8 }));
    for (const dx of [-.0095, .0095]) { const b = new T.Mesh(new T.CylinderGeometry(.0042, .0046, .0035, 16), edge); b.rotation.x = Math.PI / 2; b.position.set(dx, .0125, SZ + .065); gun.add(b); }
    for (const [y, z] of [[.012, .038], [.012, -.008], [.05, .004]]) { const b = new T.Mesh(new T.CylinderGeometry(.003, .003, .059, 10), edge); b.rotation.z = Math.PI / 2; b.position.set(0, y, SZ + z); if (y > .04) { for (const sx of [-1, 1]) { const q = b.clone(); q.geometry = new T.CylinderGeometry(.0028, .0028, .003, 10); q.position.x = sx * .0285; gun.add(q); } } else gun.add(b); }
    const knob = new T.Mesh(new T.CylinderGeometry(.0075, .0075, .009, 18), edge); knob.rotation.z = Math.PI / 2; knob.position.set(.031, .008, SZ + .02); gun.add(knob);
    const glass = new T.Mesh(new T.PlaneGeometry(.0425, .0395), new T.MeshBasicMaterial({ color: 0x7fb4b8, transparent: true, opacity: .06, depthWrite: false })); glass.position.set(0, SY - RISE, SZ + .006); gun.add(glass);
    for (const o of gun.children.slice(firstPart)) o.position.y += RISE;           // raised mount keeps the window clear of the laser unit
    B(.03, RISE, .07, 0, RISE / 2, SZ + .02);
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 92, 0, 7); x.stroke(); x.beginPath(); x.arc(128, 128, 9, 0, 7); x.fill(); for (let i = 0; i < 4; i++) { x.save(); x.translate(128, 128); x.rotate(i * Math.PI / 2); x.fillRect(-4.5, -120, 9, 28); x.restore(); }
    reticle = new T.Mesh(new T.PlaneGeometry(.0125, .0125), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: new T.Color(6, .35, .2), transparent: true, blending: T.AdditiveBlending, depthTest: false, depthWrite: false })); reticle.renderOrder = 5; vs.add(reticle);
    // laser unit from the title picture
    { const g = EX([[-.024, .003], [.024, .003], [.024, .014], [.019, .019], [.01, .0195], [.008, .023], [-.012, .023], [-.019, .019], [-.024, .014]], .08, .0012); put3(g, grey, 0, 0, -.33); } 
    for (const dx of [-.012, .012]) { const o = new T.Mesh(new T.CylinderGeometry(.0065, .0065, .012, 14), black); o.rotation.x = Math.PI / 2; o.position.set(dx, .0105, -.336); gun.add(o); }
    // muzzle flash
    const fc = document.createElement('canvas'); fc.width = fc.height = 128; const f = fc.getContext('2d'); f.translate(64, 64); for (let i = 0; i < 9; i++) { f.rotate(.7 + i * .13); const l = 30 + i * 37 % 32, g = f.createLinearGradient(0, 0, l, 0); g.addColorStop(0, '#fffc'); g.addColorStop(.4, '#ffb347aa'); g.addColorStop(1, '#ff6a0000'); f.fillStyle = g; f.beginPath(); f.moveTo(0, -7); f.quadraticCurveTo(l * .5, -8, l, 0); f.quadraticCurveTo(l * .5, 8, 0, 7); f.fill(); }
    const fm = new T.MeshBasicMaterial({ map: new T.CanvasTexture(fc), color: new T.Color(4, 2.6, 1.4), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    for (const r of [0, 1, 2]) { const p = new T.Mesh(new T.PlaneGeometry(r ? .34 : .22, r ? .15 : .22), fm); if (r) { p.rotation.y = Math.PI / 2; p.rotation.x = r === 2 ? Math.PI / 2 : 0; p.position.z = -.62; } else p.position.z = -.5; p.position.y = -.022; p.visible = false; gun.add(p); flashes.push(p); }
    vs.add(gun);
    // left arm that swings through when a grenade is thrown
    const skin = new T.MeshStandardMaterial({ color: 0xa87558, roughness: .7 }), glove = new T.MeshStandardMaterial({ color: 0x23271f, roughness: .95, envMapIntensity: .5 }), cloth = new T.MeshStandardMaterial({ color: 0x454a3a, roughness: .95 });
    const A = (g, mat, x, y, z, rx = 0, rz = 0) => { const o = new T.Mesh(g, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); arm.add(o); return o; };
    A(new T.CylinderGeometry(.03, .043, .24, 16), skin, 0, -.17, 0); A(new T.CylinderGeometry(.056, .062, .12, 16), cloth, 0, -.31, 0); A(new T.CylinderGeometry(.036, .034, .05, 16), glove, 0, -.045, 0);
    const palm = A(new T.SphereGeometry(.043, 16, 12), glove, 0, .015, 0); palm.scale.set(1.05, 1.1, .7);
    for (let i = 0; i < 4; i++) A(new T.CapsuleGeometry(.0115, .042, 4, 8), glove, -.03 + i * .02, .052, -.034, -1.1);
    A(new T.CapsuleGeometry(.013, .04, 4, 8), glove, .045, .03, -.018, -.5, -.6);
    arm.nade = nadeMesh(); arm.nade.position.set(0, .05, -.055); arm.add(arm.nade); arm.scale.setScalar(.82); arm.visible = false; vs.add(arm);
  }
  function nadeMesh() {
    const g = new T.Group(), a = new T.MeshStandardMaterial({ color: 0x3c4a2c, roughness: .6, metalness: .2 }), b = new T.MeshStandardMaterial({ color: 0x8b8d86, roughness: .4, metalness: .7 });
    const s = new T.Mesh(new T.SphereGeometry(.033, 16, 12), a); s.scale.y = 1.15; const c = new T.Mesh(new T.CylinderGeometry(.011, .013, .022, 10), b); c.position.y = .044; const l = new T.Mesh(new T.BoxGeometry(.009, .05, .004), b); l.position.set(.02, .032, 0); l.rotation.z = .35; g.add(s, c, l); return g;
  }

  // ---- player ----
  const P = { pos: V(), vel: V(), yaw: 0, pitch: 0, hp: 100, eye: 1.68, ground: true };
  let mag, res, nades, reload, cool, ads, kick, spread, throwT, thrown, sinceHurt, shake, step, recoil = 0, sway = { x: 0, y: 0 }, swap = 0, land = 0;
  let state = 'title', time = 0, played = 0, killed = 0, shots = 0, hits = 0, wave = 0, enemies = [], bombs = [], drops = [];
  const keys = {}, mouse = { fire: false, aim: false }, eye = V(), fwd = V(), tmp = V(), tmp2 = V(), Y = V(0, 1, 0);

  // Each group arrives when the player passes `at`. Alleys sit at x = +/-10.
  const WAVES = [
    { at: 99, m: [[-10, -28], [1.5, -36.5], [3, -40]] },
    { at: -12, m: [[-10, -28], [-9, -27.5], [2, -47], [10, -54]] },
    { at: -35, m: [[10, -54], [9, -53.5], [-10, -58], [-9, -58.5], [1, -73.5]] },
    { at: -61, m: [[10, -86], [9, -86.5], [-10, -94], [-9, -93.5], [2, -99.5]] },
    { at: -88, m: [[10, -118], [9, -118.5], [-10, -126], [-9, -125.5], [0, -121], [1, -113]] },
    { at: -116, m: [[-10, -126], [2, -141], [-1, -144], [3, -147], [0, -147.5], [-3, -146]] }
  ];
  const TOTAL = WAVES.reduce((a, w) => a + w.m.length, 0), before = i => WAVES.slice(0, i).reduce((a, w) => a + w.m.length, 0);
  const CP = [{ wave: 0, x: 0, z: 3 }, { wave: 2, x: .5, z: -37 }, { wave: 4, x: 2, z: -88 }];

  function start(cp) {
    const c = CP[cp] || CP[0]; for (const e of enemies) { scene.remove(e.root, e.gun); } for (const b of bombs) scene.remove(b.m); for (const d of drops) scene.remove(d.m); enemies = []; bombs = []; drops = [];
    for (const b of World.barrels) { b.hp = 40; b.mesh.visible = true; if (!World.solids.includes(b.solid)) World.solids.push(b.solid); }
    P.pos.set(c.x, 0, c.z); P.vel.set(0, 0, 0); P.yaw = P.pitch = 0; P.hp = 100; P.eye = 1.68; P.ground = true;
    mag = 30; res = 150; nades = 4; reload = cool = ads = kick = spread = shake = step = recoil = 0; throwT = 0; thrown = true; sinceHurt = 9; wave = c.wave; killed = before(wave); shots = hits = played = 0;
    save.cp = CP.indexOf(c); store(); for (const k in keys) keys[k] = false; mouse.fire = mouse.aim = false; hud(); say(cp ? 'Back at the last checkpoint' : 'Push down the street to the quay');
    play();
  }
  function hurt(n, from) {
    if (state !== 'play') return; if (!P.god) P.hp -= n; sinceHurt = 0; shake = Math.min(1, shake + n * .02); Sound.play('hurt');
    if (from) { const el = $('dirs').children[swap++ % 4]; el.dataset.x = from.x; el.dataset.z = from.z; el.t = 1.2; }
    if (P.hp <= 0) { P.hp = 0; hud(); finish(false); }
  }

  // ---- shooting ----
  const muzzle = () => { tmp.set(.09 * (1 - ads), -.09 + .03 * ads, -.75).applyQuaternion(cam.quaternion); return tmp.add(cam.position).clone(); };
  function fireShot() {
    if (reload > 0 || throwT > 0 || cool > 0) return; if (mag <= 0) { Sound.play('dry'); cool = .25; startReload(); mouse.fire = mouse.fire && false; return; }
    mag--; shots++; cool = 60 / 720; kick = 1; Sound.play('shot'); spread = Math.min(1, spread + .16);
    const sp = (.004 + .026 * spread + (P.vel.lengthSq() > 4 ? .012 : 0)) * (1 - ads) + .0012 * ads;
    const d = V(0, 0, -1).applyQuaternion(cam.quaternion); d.x += rnd(-sp, sp); d.y += rnd(-sp, sp); d.z += rnd(-sp, sp); d.normalize();
    const from = muzzle(), w = World.ray(cam.position, d, 260); let t = w ? w.t : 260, wn = w && w.n.clone(), wk = w && w.kind, ws = w && w.solid, hit = null;
    for (const e of enemies) if (!e.dead) { const h = e.rayHit(cam.position, d, t); if (h) { t = h.t; hit = { e, zone: h.zone }; } }
    const p = cam.position.clone().addScaledVector(d, t); Fx.tracer(from, p);
    if (hit) { hits++; Fx.body(p, d); hit.e.damage(hit.zone === 'head' ? 130 : hit.zone === 'leg' ? 24 : 38, d, hit.zone); }
    else if (w) { Fx.impact(p, wn, wk); Sound.play(wk === 'metal' || wk === 'barrel' ? 'metal' : 'tick', p, 8); if (wk === 'barrel') hitBarrel(ws, 20); for (const e of enemies) if (!e.dead && e.pos.distanceTo(p) < 2.5) e.alert = 1; }
    recoil += .0085 - ads * .0025; P.yaw += rnd(-.0035, .0035) * (1 - ads * .4); shake = Math.max(shake, .09);
    muzzleLight.position.copy(from); muzzleLight.intensity = 26; vmLight.intensity = 3; for (const f of flashes) { f.visible = true; f.rotation.z = f === flashes[0] ? rnd(0, 6) : f.rotation.z; f.scale.setScalar(rnd(.7, 1.15) * (1 - ads * .45)); } flashes.t = .035;
    tmp.set(.12 * (1 - ads) + .03, -.08, -.32).applyQuaternion(cam.quaternion).add(cam.position); Fx.shell(tmp, tmp2.set(rnd(1.4, 2.4), rnd(1, 2), rnd(-.2, .6)).applyQuaternion(cam.quaternion));
  }
  function startReload() { if (reload > 0 || mag >= 30 || res <= 0 || throwT > 0) return; reload = 2.1; Sound.play('reload'); }
  function throwNade() { if (nades <= 0) { say('No grenades left'); return; } if (throwT > 0 || reload > 0) return; nades--; throwT = .85; thrown = false; Sound.play('pin'); hud(); }
  function launch() {
    thrown = true; const m = nadeMesh(); m.scale.setScalar(1.3); m.position.set(-.16, .06, -.5).applyQuaternion(cam.quaternion).add(cam.position); scene.add(m);
    const v = V(0, .24, -1).applyQuaternion(cam.quaternion).normalize().multiplyScalar(16.5).addScaledVector(P.vel, .5); bombs.push({ m, v, t: 2.1 });
  }
  function explode(p, power = 1) {
    Fx.boom(p); Sound.play('boom', p, 22); boomLight.position.copy(p).y += .6; boomLight.intensity = 260; const dp = p.distanceTo(eye); shake = Math.max(shake, clamp(1.5 - dp / 16, 0, 1.2)); if (dp < 7) $('flash').t = .3;
    const c = p.clone(); c.y = Math.max(c.y, .5);
    for (const e of [...enemies]) if (!e.dead) { const q = V(e.pos.x, 1, e.pos.z), d = q.distanceTo(c); if (d < 7 * power && (d < 2 || World.clear(c, q))) e.damage(190 * (1 - d / 8.4), q.sub(c).normalize(), 'blast'); }
    const d = tmp.set(P.pos.x, 1, P.pos.z).distanceTo(c); if (d < 6.5 && (d < 1.6 || World.clear(c, tmp.clone()))) hurt(95 * (1 - d / 6.5), p);
    for (const b of World.barrels) if (b.hp > 0 && Math.hypot(b.x - p.x, b.z - p.z) < 5) setTimeout(() => state === 'play' && blowBarrel(b), rnd(90, 260));
  }
  function blowBarrel(b) { if (b.hp <= -99) return; b.hp = -99; b.mesh.visible = false; const i = World.solids.indexOf(b.solid); if (i >= 0) World.solids.splice(i, 1); explode(V(b.x, .5, b.z), 1); }
  function hitBarrel(s, n) { const b = World.barrels.find(b => b.solid === s); if (b && b.hp > 0) { b.hp -= n; if (b.hp <= 0) blowBarrel(b); } }

  // ---- enemies ----
  let clips, soldierMat;
  function buildSoldier() {
    tex.soldier.flipY = false; soldierMat = new T.MeshStandardMaterial({ map: tex.soldier, roughness: .85, envMapIntensity: 1.1 }); clips = {};
    for (const n in assets.clips) clips[n] = new T.AnimationClip(n, assets.clips[n].duration, assets.clips[n].tracks.map(([name, t, v]) => name.endsWith('quaternion') ? new T.QuaternionKeyframeTrack(name, t, v) : new T.VectorKeyframeTrack(name, t, v)));
  }
  const gm = new T.MeshStandardMaterial({ color: 0x1d2022, roughness: .5, metalness: .4 }), wood = new T.MeshStandardMaterial({ color: 0x4a2f1c, roughness: .7 });
  const gunGeo = (() => { const b = (w, h, d, y, z) => { const g = new T.BoxGeometry(w, h, d); g.translate(0, y, z); return g; }, c = new T.CylinderGeometry(.011, .011, .34, 8); c.rotateX(Math.PI / 2); c.translate(0, .045, .62); return [THREEX.mergeGeometries([b(.045, .075, .34, .035, .08), b(.02, .03, .03, .085, .72), b(.035, .16, .06, -.07, .16), b(.03, .1, .04, -.04, -.03), c]), THREEX.mergeGeometries([b(.05, .055, .24, .035, .36), b(.04, .09, .24, .01, -.2)])]; })();
  const bp = V(), bq = V(), bd = V();
  function segDist(o, d, a, b, max) {     // closest approach of a ray to a segment
    bd.subVectors(b, a); const wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z, B = d.dot(bd), C = bd.lengthSq(), D = d.x * wx + d.y * wy + d.z * wz, E = bd.x * wx + bd.y * wy + bd.z * wz, den = C - B * B;
    let s = den > 1e-7 ? clamp((E - B * D) / den, 0, 1) : 0; const t = clamp(B * s - D, 0, max);
    return { t, r: Math.hypot(o.x + d.x * t - a.x - bd.x * s, o.y + d.y * t - a.y - bd.y * s, o.z + d.z * t - a.z - bd.z * s) };
  }
  class Enemy {
    constructor(x, z) {
      this.root = THREEX.cloneSkinned(assets.soldier.scene); this.b = {}; this.root.traverse(o => { if (o.isBone) this.b[o.name] = o; if (o.isMesh) { o.material = soldierMat; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; } });
      this.gun = new T.Group(); const g1 = new T.Mesh(gunGeo[0], gm), g2 = new T.Mesh(gunGeo[1], wood); g1.castShadow = true; this.gun.add(g1, g2); scene.add(this.root, this.gun);
      this.mix = new T.AnimationMixer(this.root); this.act = {}; for (const n in clips) this.act[n] = this.mix.clipAction(clips[n]); this.act.aim.timeScale = 0; this.act.die.setLoop(T.LoopOnce); this.act.die.clampWhenFinished = true; this.act.die.timeScale = 1.9;
      this.cur = this.act.run; this.cur.play(); this.pos = this.root.position; this.pos.set(x, 0, z); this.face = 0; this.hp = 100; this.dead = false; this.path = null; this.think = rnd(0, .3); this.seen = false; this.wait = 0; this.burst = 0; this.rate = 0; this.calm = 0; this.alert = 0; this.blind = 0; this.stun = 0; this.speed = rnd(3.5, 4.3); this.flash = 0; this.goTo();
    }
    anim(n) { const a = this.act[n]; if (a === this.cur) return; a.reset().play(); if (n === 'aim') a.time = 0; a.crossFadeFrom(this.cur, n === 'die' ? .12 : .22, false); this.cur = a; }
    goTo(flee) {
      let best = null, bs = -1e9;
      for (let i = 0; i < 16; i++) {
        const x = rnd(-4.3, 4.3), z = clamp(flee ? this.pos.z + rnd(-9, 9) : P.pos.z + (this.pos.z < P.pos.z ? -1 : 1) * rnd(8, 25), -149, 6); if (!World.isOpen(x, z)) continue;
        const d = Math.hypot(x - this.pos.x, z - this.pos.z); let s = -d * .5 + rnd(0, 6); if (flee) s += Math.hypot(x - flee.x, z - flee.z) * 2;
        tmp.set(x, 1.5, z); if (World.clear(tmp, eye)) s += 9; bp.set(x, .6, z); if (!World.clear(bp, tmp2.set(eye.x, .6, eye.z))) s += 6;      // can shoot, legs behind cover
        for (const e of enemies) if (e !== this && !e.dead) { const g = e.goal || e.pos; if (Math.hypot(g.x - x, g.z - z) < 2.2) s -= 9; }
        if (s > bs) { bs = s; best = { x, z }; }
      }
      if (!best) return; const p = World.path(this.pos.x, this.pos.z, best.x, best.z); if (p) { this.path = p; this.pi = 2 < p.length ? 2 : 0; this.goal = best; this.moveT = 0; }
    }
    eyePos(o) { return o.set(this.pos.x, 1.5, this.pos.z); }
    rayHit(o, d, max) {
      bp.set(this.pos.x, .9, this.pos.z).sub(o); const al = bp.dot(d); if (al < -1 || bp.lengthSq() - al * al > 1.7) return null;
      const w = (n, v) => v.setFromMatrixPosition(this.b[n].matrixWorld), a = V(), b = V(); let r;
      w('Head', a); b.copy(a); b.y += .12; r = segDist(o, d, a, b, max); if (r.r < .135) return { t: r.t, zone: 'head' };
      w('Hips', a); w('neck', b); r = segDist(o, d, a, b, max); if (r.r < .235) return { t: Math.max(0, r.t - .15), zone: 'body' };
      for (const s of ['Left', 'Right']) { w(s + 'UpLeg', a); w(s + 'Leg', b); r = segDist(o, d, a, b, max); if (r.r < .115) return { t: r.t, zone: 'leg' }; w(s + 'Foot', a); r = segDist(o, d, a, b, max); if (r.r < .1) return { t: r.t, zone: 'leg' }; w(s + 'Arm', a); w(s + 'ForeArm', b); r = segDist(o, d, a, b, max); if (r.r < .085) return { t: r.t, zone: 'leg' }; }
      return null;
    }
    damage(n, d, zone) {
      if (this.dead) return; this.hp -= n; this.stun = .28; this.burst = 0; const k = this.hp <= 0; mark(k); Sound.play(k ? 'kill' : 'hit'); if (!k) { if (Math.random() < .35) this.goTo(); return; }
      this.dead = true; killed++; this.anim('die'); this.push = V(d.x, 0, d.z).multiplyScalar(zone === 'blast' ? 5 : 1.2); this.deadT = 0; this.gv = V(rnd(-1, 1), 1.6, rnd(-1, 1)).addScaledVector(this.push, .3);
      if (killed % 2 === 0) { const m = new T.Mesh(new T.BoxGeometry(.34, .2, .22), new T.MeshStandardMaterial({ color: 0x5c6a3c, emissive: 0x3a4a18, roughness: .7 })); m.position.set(this.pos.x, .1, this.pos.z); m.castShadow = true; scene.add(m); drops.push({ m, nade: killed % 4 === 0 }); }
      if (zone === 'head') say('Headshot'); hud(); if (killed === TOTAL) say('Street clear. Get to the quay');
    }
    shoot() {
      this.gun.updateMatrixWorld(); const m = V(0, .045, .82).applyMatrix4(this.gun.matrixWorld), aim = V(eye.x, eye.y - .28, eye.z); const d = aim.sub(m), dist = d.length(); d.divideScalar(dist);
      const sp = (.021 + (P.vel.length() > 3 ? .016 : 0) + Math.max(0, .03 - this.calm * .012)) / Math.sqrt(save.diff); d.x += (rnd(-1, 1) + rnd(-1, 1)) * sp; d.y += (rnd(-1, 1) + rnd(-1, 1)) * sp * .8; d.z += (rnd(-1, 1) + rnd(-1, 1)) * sp; d.normalize();
      const w = World.ray(m, d, 120), t = w ? w.t : 120, wn = w && w.n.clone(), wk = w && w.kind; const r = segDist(m, d, bp.set(P.pos.x, P.pos.y + .3, P.pos.z), bq.set(P.pos.x, P.pos.y + P.eye, P.pos.z), t);
      const got = r.r < .3 && r.t > .1 && r.t < t; const e = m.clone().addScaledVector(d, got ? r.t : t); Fx.tracer(m, e); Fx.puff(m); Sound.play('enemy', m, 14);
      if (got) hurt(rnd(7, 11) * save.diff, this.pos); else { if (r.r < 1.4 && r.t > 1) Sound.play('whiz'); if (w) Fx.impact(e, wn, wk); }
    }
    update(dt, tokens) {
      if (this.dead) {
        this.deadT += dt; this.mix.update(this.deadT < 2.4 ? dt : 0); if (this.push.lengthSq() > .01) { this.pos.addScaledVector(this.push, dt); this.push.multiplyScalar(Math.exp(-5 * dt)); World.collide(this.pos, .35, 1); }
        this.gv.y -= 9.8 * dt; this.gun.position.addScaledVector(this.gv, dt); if (this.gun.position.y < .06) { this.gun.position.y = .06; this.gv.set(0, 0, 0); this.gun.rotation.set(0, this.gun.rotation.y, damp(this.gun.rotation.z, 1.5, 10, dt)); } return;
      }
      this.think -= dt; this.stun -= dt; const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
      if (this.think <= 0) {
        this.think = .22 + rnd(0, .1); this.seen = dist < 55 && World.clear(this.eyePos(tmp).clone(), eye); const b = bombs.find(b => b.m.position.distanceTo(this.pos) < 5); if (b && !this.flee) { this.flee = true; this.goTo(b.m.position); } if (!b) this.flee = false;
        if (!this.path) { this.blind = this.seen ? 0 : this.blind + .3; if (this.blind > 1.6 || dist > 40) { this.blind = 0; this.goTo(); } }
        else if (this.seen && !this.flee && this.moveT > 1.4 && dist < 17 && Math.random() < .16) { this.path = null; this.wait = .35; }     // stop early to engage
      }
      let want;
      if (this.path && this.stun <= 0) {
        this.anim('run'); this.moveT += dt; const tx = this.path[this.pi], tz = this.path[this.pi + 1], ex = tx - this.pos.x, ez = tz - this.pos.z, l = Math.hypot(ex, ez) || 1; want = Math.atan2(ex, ez);
        this.pos.x += ex / l * Math.min(l, this.speed * dt); this.pos.z += ez / l * Math.min(l, this.speed * dt); if (l < .3) { this.pi += 2; if (this.pi >= this.path.length) { this.path = null; this.wait = rnd(.35, .8); this.calm = 0; } } if (this.moveT > 9) this.path = null;
      } else {
        this.anim('aim'); want = Math.atan2(dx, dz); this.wait -= dt; this.rate -= dt;
        if (this.stun <= 0 && this.seen && this.wait <= 0) {
          if (this.burst > 0) { if (this.rate <= 0) { this.shoot(); this.burst--; this.rate = .115; this.flash = 1; if (!this.burst) { this.wait = rnd(.7, 1.6) / Math.sqrt(save.diff); this.calm++; if (this.calm > 1 && Math.random() < .5) this.goTo(); } } }
          else if (tokens.n > 0) { tokens.n--; this.burst = 3 + (Math.random() * 3 | 0); this.rate = 0; } else this.wait = .25;
        }
      }
      for (const e of enemies) if (e !== this && !e.dead) { const ax = this.pos.x - e.pos.x, az = this.pos.z - e.pos.z, l = Math.hypot(ax, az); if (l < .8 && l > .001) { this.pos.x += ax / l * dt * 1.5; this.pos.z += az / l * dt * 1.5; } }
      World.collide(this.pos, .3, 1.7); this.pos.y = 0;
      let da = want - this.face; da = Math.atan2(Math.sin(da), Math.cos(da)); this.face += clamp(da, -9 * dt, 9 * dt); this.root.rotation.y = this.face; this.mix.update(dt); this.root.updateMatrixWorld(true);
      // the rifle rides on the right hand and points through the left; when aiming it follows the player
      bp.setFromMatrixPosition(this.b.RightHand.matrixWorld); bq.setFromMatrixPosition(this.b.LeftHand.matrixWorld); this.gun.position.copy(bp); if (this.cur === this.act.aim) { tmp.set(eye.x, eye.y - .2, eye.z).sub(bp).normalize(); bq.sub(bp).normalize().lerp(tmp, .8).add(bp); } this.gun.lookAt(bq);
    }
  }

  // ---- on-screen display ----
  let msgT = 0; const say = s => { $('msg').textContent = s; $('msg').style.opacity = 1; msgT = 2.6; };
  function mark(kill) { const h = $('hit'); h.classList.toggle('kill', kill); h.t = kill ? .4 : .2; }
  const memo = {}; const put = (id, v) => { if (memo[id] !== v) { memo[id] = v; $(id).textContent = v; } };
  function hud() {
    put('mag', mag); put('res', reload > 0 ? 'Reloading' : '/ ' + res); put('nades', nades + (nades === 1 ? ' grenade' : ' grenades')); put('hpt', 'Health ' + Math.ceil(P.hp)); const w = Math.ceil(P.hp) + '%'; if (memo.w !== w) { memo.w = w; $('hp').style.width = w; $('hp').style.background = P.hp < 35 ? '#ff4a2c' : '#eef2f1'; }
    const left = TOTAL - killed; put('goal', left ? 'Clear the port street' : 'Reach the quay'); put('left', left ? `${left} enem${left === 1 ? 'y' : 'ies'} left` : `${Math.max(0, Math.round(P.pos.z + 144))} m ahead`);
  }

  // ---- frame ----
  function control(dt) {
    let x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + stick.x, z = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0) + stick.y; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
    const crouch = keys.KeyC, sprint = (keys.ShiftLeft || keys.ShiftRight || stick.y < -.95) && z < -.3 && !mouse.aim && !mouse.fire && !crouch && reload <= 0 && throwT <= 0;
    const sp = (sprint ? 6.4 : 4.3) * (crouch ? .5 : 1) * (1 - ads * .42), s = Math.sin(P.yaw), c = Math.cos(P.yaw); P.sprint = sprint;
    P.vel.x = damp(P.vel.x, (x * c + z * s) * sp, P.ground ? 13 : 3, dt); P.vel.z = damp(P.vel.z, (-x * s + z * c) * sp, P.ground ? 13 : 3, dt);
    if (keys.Space && P.ground) { P.vel.y = 4.7; P.ground = false; keys.Space = false; } P.vel.y -= 13 * dt; P.pos.addScaledVector(P.vel, dt);
    const tall = crouch ? 1.15 : 1.75, floor = World.collide(P.pos, .34, tall); P.pos.x = clamp(P.pos.x, -12, 12); P.pos.z = clamp(P.pos.z, World.END + .5, 8);
    if (P.pos.y <= floor && P.vel.y <= 0) { if (!P.ground) { land = Math.min(.12, -P.vel.y * .02); Sound.play('step'); } P.pos.y = floor; P.vel.y = 0; P.ground = true; } else if (P.pos.y > floor + .05) P.ground = false;
    P.eye = damp(P.eye, crouch ? 1.05 : 1.68, 12, dt);
    const v = Math.hypot(P.vel.x, P.vel.z); if (P.ground && v > .5) { const o = Math.floor(step); step += v * dt * .62; if (Math.floor(step) !== o) Sound.play('step'); }
    if (padX || padY) look(padX * dt * 60, padY * dt * 60);
    if (mouse.fire && !sprint) fireShot(); cool -= dt; spread = Math.max(0, spread - dt * 2.2);
    if (reload > 0) { reload -= dt; if (reload <= 0) { const n = Math.min(30 - mag, res); mag += n; res -= n; } }
    if (throwT > 0) { throwT -= dt; if (!thrown && throwT < .5) launch(); }
    sinceHurt += dt; if (sinceHurt > 5) P.hp = Math.min(100, P.hp + 16 * dt);
    ads = damp(ads, mouse.aim && reload <= 0 && throwT <= 0 && !sprint ? 1 : 0, 15, dt);
  }
  function update(dt) {
    played += dt; control(dt); eye.set(P.pos.x, P.pos.y + P.eye, P.pos.z);
    if (wave < WAVES.length && P.pos.z < WAVES[wave].at) { const c = CP.findIndex(c => c.wave === wave); if (c > 0 && save.cp < c) { save.cp = c; store(); say('Checkpoint reached'); } for (const [x, z] of WAVES[wave].m) enemies.push(new Enemy(x, z)); wave++; }
    const tokens = { n: 3 - enemies.filter(e => !e.dead && e.burst > 0).length }; for (const e of enemies) { e.update(dt, tokens); if (state !== 'play') return; }
    while (enemies.filter(e => e.dead).length > 9) { const i = enemies.findIndex(e => e.dead); scene.remove(enemies[i].root, enemies[i].gun); enemies.splice(i, 1); }
    for (const b of [...bombs]) {
      b.t -= dt; b.v.y -= 13 * dt; const l = b.v.length() * dt, d = tmp.copy(b.v).normalize(), h = World.ray(b.m.position, d, l + .06);
      if (h) { const n = h.n, k = b.v.dot(n); b.m.position.addScaledVector(d, Math.max(0, h.t - .06)); b.v.addScaledVector(n, -1.42 * k).multiplyScalar(.62); if (Math.abs(k) > 1.5) Sound.play('tick', b.m.position); } else b.m.position.addScaledVector(b.v, dt);
      b.m.rotation.x += b.v.length() * dt * 1.6; b.m.rotation.z += dt * 3; if (b.v.lengthSq() > 9) Fx.trail(b.m.position); if (b.t <= 0) { scene.remove(b.m); bombs.splice(bombs.indexOf(b), 1); explode(b.m.position.clone()); if (state !== 'play') return; }
    }
    for (const d of [...drops]) if (Math.hypot(d.m.position.x - P.pos.x, d.m.position.z - P.pos.z) < 1.3) { res += 30; if (d.nade) nades++; scene.remove(d.m); drops.splice(drops.indexOf(d), 1); Sound.play('pick'); say(d.nade ? 'Picked up 30 rounds and a grenade' : 'Picked up 30 rounds'); }
    if (killed >= TOTAL && P.pos.z < -144) finish(true); hud();
  }
  function view(dt) {
    time += dt; recoil = Math.max(0, recoil); const up = Math.min(recoil, recoil * 22 * dt); P.pitch = clamp(P.pitch + up, -1.45, 1.45); recoil -= up; kick = damp(kick, 0, 16, dt); shake = damp(shake, 0, 6, dt); land = damp(land, 0, 9, dt);
    const v = Math.hypot(P.vel.x, P.vel.z), bob = P.ground ? Math.min(1, v / 5) : 0, a = step * Math.PI; if (step === undefined) step = 0;
    cam.position.set(P.pos.x, P.pos.y + P.eye - land + Math.abs(Math.sin(a)) * .035 * bob * (1 - ads * .7), P.pos.z);
    cam.rotation.set(P.pitch + rnd(-1, 1) * shake * .018, P.yaw + rnd(-1, 1) * shake * .018, Math.sin(a) * .004 * bob); const hip = vw < vh ? 86 : 72; cam.fov = hip - (hip - 46) * ads + (P.sprint ? 3 : 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    // rifle placement: hip, aimed, sprinting, reloading, throwing
    vcam.fov = 54 - 12 * ads; vcam.updateProjectionMatrix(); sway.x = damp(sway.x, 0, 9, dt); sway.y = damp(sway.y, 0, 9, dt); const H = 1 - ads, r = reload > 0 ? Math.sin(Math.PI * clamp((2.1 - reload) / 2.1, 0, 1)) : 0, th = throwT > 0 ? Math.sin(Math.PI * clamp((.85 - throwT) / .85, 0, 1)) : 0; P.run = damp(P.run || 0, P.sprint ? 1 : 0, 10, dt); const run = P.run;
    gun.position.set(.105 * H + sway.x * .05 * (H + .15) + Math.cos(a) * .011 * bob * (H + .08) - run * .02, -.115 * H - SY * ads - Math.abs(Math.sin(a)) * .012 * bob * (H + .06) + Math.sin(time * 1.3) * .0016 * H - r * .1 - th * .16 - run * .05 - land * .3, -.33 * H - .225 * ads - SZ * ads + kick * (.028 - ads * .012));
    gun.rotation.set(kick * .022 * H + sway.y * .1 * H + r * .5 - th * .5 - run * .25, .03 * H + sway.x * .16 * H + run * .75 + r * .25, r * .55 - run * .15 + sway.x * .1 * H, 'YXZ'); gun.updateMatrixWorld();
    // the reticle is projected to infinity, as in a real holographic sight, and only shows through the window
    fwd.set(0, 0, -1).applyQuaternion(gun.quaternion); tmp.set(0, SY, SZ + .005).applyMatrix4(gun.matrixWorld); const k = tmp.z / fwd.z; tmp2.copy(fwd).multiplyScalar(k); reticle.position.copy(tmp2); reticle.quaternion.copy(gun.quaternion); tmp2.sub(tmp); reticle.visible = k > 0 && Math.abs(tmp2.x) < .015 && Math.abs(tmp2.y) < .013;
    if (throwT > 0) { const q = clamp((.85 - throwT) / .85, 0, 1), s = q < .4 ? q / .4 : 1 - (q - .4) / .6, w = q < .4 ? 0 : (q - .4) / .6; arm.visible = true; arm.nade.visible = !thrown; arm.position.set(-.2 + w * .1, -.34 + s * .3 - w * .12, -.42 - w * .16); arm.rotation.set(.25 - w * 1.25 + (q < .4 ? s * .4 : .4 * (1 - w)), 0, -.35 + w * .15); } else arm.visible = false;
    if (flashes.t > 0) { flashes.t -= dt; if (flashes.t <= 0) for (const f of flashes) f.visible = false; } muzzleLight.intensity *= Math.exp(-38 * dt); vmLight.intensity *= Math.exp(-38 * dt); boomLight.intensity *= Math.exp(-7 * dt);
    // light and air follow the player
    sun.target.position.set(0, 0, P.pos.z - 15); sun.position.copy(sun.target.position).addScaledVector(SUN, 60); vsun.position.copy(SUN).applyQuaternion(cam.quaternion.clone().invert()); scene.userData.heaven.position.set(P.pos.x, 0, P.pos.z);
    const f = [...World.fires].sort((m, n) => m.distanceToSquared(cam.position) - n.distanceToSquared(cam.position)); fireLights.forEach((l, i) => { l.position.copy(f[i]).y += .5; l.intensity = 9 + Math.sin(time * 13 + i * 4) * 1.6 + Math.sin(time * 23 + i) * 1.4; });
    for (const p of f.slice(0, 4)) if (Math.random() < dt * 34) Fx.fire(p); if (Math.random() < dt * 14) Fx.ember(cam.position); if (Math.random() < dt * 1.6) Fx.haze(cam.position); Fx.step(dt);
    Object.assign(Sound.ear, { x: P.pos.x, z: P.pos.z, yaw: P.yaw }); for (const m of Fx.mats) m.uniforms.h.value = pic.main.height / (2 * Math.tan(cam.fov * Math.PI / 360));
    // display
    const g = (6 + spread * 22 + bob * 9) * 1, ci = $('cross').children; $('cross').style.opacity = clamp(1 - ads * 2 - run, 0, .9); [[-1, -g - 9, 2, 9], [-1, g, 2, 9], [-g - 9, -1, 9, 2], [g, -1, 9, 2]].forEach(([x, y, w, h], i) => { ci[i].style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; });
    const hm = $('hit'); hm.t = Math.max(0, (hm.t || 0) - dt); hm.style.opacity = Math.min(1, hm.t * 8); const fl = $('flash'); fl.t = Math.max(0, (fl.t || 0) - dt); fl.style.opacity = fl.t * 1.6; $('hurt').style.opacity = clamp(1.1 - sinceHurt * 1.6, 0, .55) + (P.hp < 40 ? (40 - P.hp) / 70 : 0);
    for (const e of $('dirs').children) { e.t = Math.max(0, (e.t || 0) - dt); e.style.opacity = Math.min(1, e.t * 1.5); if (e.t > 0) e.style.transform = `rotate(${P.yaw - Math.atan2(-(e.dataset.x - P.pos.x), -(e.dataset.z - P.pos.z))}rad)`; } if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0;
  }
  function draw() { R.setRenderTarget(pic.main); R.clear(); R.render(scene, cam); if (state !== 'title') { R.clearDepth(); R.shadowMap.autoUpdate = false; R.render(vs, vcam); R.shadowMap.autoUpdate = true; } pic.finish(time, P.hp < 40 ? (40 - P.hp) / 45 : 0); }
  let last = 0, acc = 0, nf = 0;
  function loop(t) {
    requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (state !== 'play' || document.hidden) return; const dt = Math.min(.05, raw);
    update(dt); if (state !== 'play') return; view(dt); draw();
    if (!+save.gfx && raw < .5) { acc += raw; if (++nf === 45) { const m = acc / 45; if (m > .024 && scale > .5) { scale *= .85; resize(); } else if (m < .0125 && scale < 1) { scale = Math.min(1, scale * 1.08); resize(); } acc = nf = 0; } }
  }

  // ---- input ----
  let locked = false, noLock = false, padX = 0, padY = 0; const stick = { x: 0, y: 0 }, touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(any-pointer:fine)').matches;
  function look(dx, dy) { const k = .0021 * save.sens * (1 - ads * .4); P.yaw -= dx * k; P.pitch = clamp(P.pitch - dy * k, -1.45, 1.45); sway.x = clamp(sway.x - dx * .004, -1, 1); sway.y = clamp(sway.y + dy * .004, -1, 1); }
  function grab() {
    if (touch) return; const fail = () => { if (!noLock) { noLock = true; if (state === 'play') say('Mouse capture is blocked here. Move to the screen edges to keep turning'); } };
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(e => { if (e.name !== 'AbortError' && !document.pointerLockElement) fail(); }); } catch { fail(); }
  }
  document.addEventListener('pointerlockerror', () => { if (!document.pointerLockElement) noLock = true; });
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (locked) noLock = false; else if (state === 'play') pause(); });
  addEventListener('mousemove', e => { if (state !== 'play' || touch) return; if (locked || noLock) look(e.movementX, e.movementY); if (noLock) { const x = e.clientX / vw * 2 - 1, y = e.clientY / vh * 2 - 1, f = v => Math.abs(v) > .7 ? Math.sign(v) * (Math.abs(v) - .7) * 42 : 0; padX = f(x); padY = f(y) * .5; } else padX = padY = 0; });
  addEventListener('mousedown', e => { if (state !== 'play' || touch) return; if (!locked && !noLock) grab(); if (e.button === 0) mouse.fire = true; if (e.button === 2) mouse.aim = true; });
  addEventListener('mouseup', e => { if (e.button === 0) mouse.fire = false; if (e.button === 2) mouse.aim = false; }); addEventListener('contextmenu', e => { if (state === 'play') e.preventDefault(); });
  addEventListener('keydown', e => { if (state !== 'play') { if (state === 'pause' && e.code === 'Escape' && !e.repeat) resume(); return; } if (e.ctrlKey || e.metaKey) return; if (/^(Key[WASDCRG]|Space|Shift|Arrow|Tab)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys[e.code] = true; if (e.code === 'KeyR') startReload(); if (e.code === 'KeyG') throwNade(); if (e.code === 'Escape' || e.code === 'KeyP') pause(); });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.fire = mouse.aim = false; if (state === 'play') pause(); });
  if (touch) {
    document.body.classList.add('touch'); $('touch').hidden = $('touchHelp').hidden = false; const st = $('stick'), nub = st.firstElementChild; let id = null;
    const mv = e => { const b = st.getBoundingClientRect(); let x = (e.clientX - b.left - 58) / 48, y = (e.clientY - b.top - 58) / 48; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; nub.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
    st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); mv(e); }); st.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); }); const off = () => { id = null; stick.x = stick.y = 0; nub.style.transform = ''; }; st.addEventListener('pointerup', off); st.addEventListener('pointercancel', off);
    const drag = el => { let p = null; el.addEventListener('pointerdown', e => { p = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); }); el.addEventListener('pointermove', e => { if (p && state === 'play') { look((e.clientX - p.x) * 2.4, (e.clientY - p.y) * 2.4); p.x = e.clientX; p.y = e.clientY; } }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, () => { p = null; }); }; drag(canvas); drag($('tFire'));
    $('tFire').addEventListener('pointerdown', () => { mouse.fire = true; }); for (const n of ['pointerup', 'pointercancel']) $('tFire').addEventListener(n, () => { mouse.fire = false; });
    $('tAim').addEventListener('pointerdown', () => { mouse.aim = !mouse.aim; }); $('tNade').addEventListener('pointerdown', throwNade); $('tLoad').addEventListener('pointerdown', startReload); $('tPause').addEventListener('click', () => pause());
  }

  // ---- menus ----
  function play() { state = 'play'; for (const i of ['title', 'pause', 'end']) $(i).hidden = true; $('hud').hidden = false; Sound.init(); Sound.volume(save.vol); Sound.ambience(true); if (document.activeElement) document.activeElement.blur(); grab(); }
  function pause() { if (state !== 'play') return; state = 'pause'; $('pause').hidden = false; closePanels(); Sound.ambience(false); for (const k in keys) keys[k] = false; mouse.fire = mouse.aim = false; if (document.pointerLockElement) document.exitPointerLock(); }
  const resume = () => play();
  function finish(won) {
    state = 'end'; Sound.ambience(false); if (document.pointerLockElement) document.exitPointerLock(); $('end').hidden = false; $('endt').textContent = won ? 'The port is clear' : 'You were killed'; $('bAgain').textContent = won ? 'Play again' : save.cp ? 'Retry from checkpoint' : 'Try again';
    const m = Math.floor(played / 60), s = Math.floor(played % 60), d = [[killed, 'enemies down'], [(shots ? Math.round(hits / shots * 100) : 0) + '%', 'accuracy'], [`${m}:${String(s).padStart(2, '0')}`, 'time']]; $('stats').innerHTML = d.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join(''); if (won) { save.cp = 0; store(); }
  }
  const showContinue = () => { $('bCont').hidden = !save.cp; }, closePanels = () => { $('keys').hidden = $('settings').hidden = true; };
  function toTitle() { state = 'title'; for (const i of ['pause', 'end', 'hud']) $(i).hidden = true; $('title').hidden = false; closePanels(); showContinue(); }
  const panel = (p, slot) => { const el = $(p), was = el.hidden || el.parentNode !== $(slot); closePanels(); $(slot).append(el); el.hidden = !was; };
  $('bPlay').onclick = () => start(0); $('bCont').onclick = () => start(save.cp); $('bAgain').onclick = () => start(save.cp); $('bResume').onclick = resume; $('bQuit').onclick = $('bTitle').onclick = toTitle;
  $('bKeys').onclick = () => panel('keys', 'slot'); $('bSet').onclick = () => panel('settings', 'slot'); $('bKeys2').onclick = () => panel('keys', 'slot2'); $('bSet2').onclick = () => panel('settings', 'slot2');
  for (const [id, k] of [['sSens', 'sens'], ['sVol', 'vol'], ['sDiff', 'diff'], ['sGfx', 'gfx']]) { $(id).value = save[k]; $(id).oninput = e => { save[k] = +e.target.value; store(); Sound.volume(save.vol); if (k === 'gfx') resize(); }; }

  // hooks used by tests/smoke.cjs
  window.GAME = { P, save, keys, mouse, start, finish, launch, throwNade, startReload, World, get s() { return { state, mag, res, nades, killed, wave, shots, hits, ads, reload, bombs: bombs.length, alive: enemies.filter(e => !e.dead).length, total: TOTAL }; }, get enemies() { return enemies; }, frame(dt = 1 / 60, n = 1, render = true) { for (let i = 0; i < n && state === 'play'; i++) { update(dt); if (state === 'play') view(dt); } if (render) draw(); } };
})();
