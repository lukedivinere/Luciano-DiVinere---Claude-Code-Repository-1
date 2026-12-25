// The street: buildings, cover, lights, collision boxes and enemy pathfinding.
// The player starts at z = 0 and fights towards the quay at z = -150.
'use strict';
const World = (() => {
  const T = THREE, HALF = 5, END = -150;
  const solids = [];            // {x0,x1,y0,y1,z0,z1,kind}
  const barrels = [], fires = [];
  const parts = {};             // material name -> geometries, merged at the end
  let mats, group;

  const solid = (x, z, w, d, h, kind = 'concrete', y0 = 0) => {
    const s = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, kind };
    solids.push(s); return s;
  };
  const m4 = new T.Matrix4(), q = new T.Quaternion(), eu = new T.Euler();
  function add(mat, geo, x, y, z, ry = 0, rx = 0, rz = 0, color = 0xffffff) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    q.setFromEuler(eu.set(rx, ry, rz)); g.applyMatrix4(m4.compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1)));
    const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv1');
    (parts[mat] ||= []).push(g);
  }
  // Box with texture coordinates in metres, so every surface has the same texel size
  function box(w, h, d, scale, sv = scale) {
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < uv.count; i++) { const f = dims[i >> 2]; uv.setXY(i, uv.getX(i) * f[0] / scale, uv.getY(i) * f[1] / sv); }
    return g;
  }

  function building(side, zNear, zFar, h, style) {
    const len = zNear - zFar, depth = 9, x = side * (HALF + depth / 2), z = (zNear + zFar) / 2;
    add('brick', box(depth, h, len, 4), x, h / 2, z, 0, 0, 0, style ? 0x9a938c : 0xb3a69c);
    if (!style) {                                    // photographic facade laid over the street side
      const g = new T.PlaneGeometry(len, h), uv = g.attributes.uv, off = Math.abs(zNear) * .13;
      for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * len / 22 + off, uv.getY(i) * h / 11);
      add('facade', g, side * (HALF - .02), h / 2, z, -side * Math.PI / 2);
    } else {                                         // plain brick with lit and boarded windows
      for (let i = 1; i < len / 4; i++) for (const y of [2.2, 5.6, 9]) if (y < h - 1.4) {
        const wz = zNear - i * 4, lit = (i * 7 + y * 3 | 0) % 9 === 0;
        add('concrete', box(.3, .18, 1.9, 2), side * (HALF - .06), y - .95, wz);
        add(lit ? 'lamp' : 'dark', new T.BoxGeometry(.06, 1.7, 1.4), side * (HALF - .02), y, wz, 0, 0, 0, lit ? 0xff9a4a : 0x0c1214);
        add('dark', new T.BoxGeometry(.09, 1.7, .06), side * (HALF - .03), y, wz, 0, 0, 0, 0x2a2420);
        add('dark', new T.BoxGeometry(.09, .06, 1.4), side * (HALF - .03), y, wz, 0, 0, 0, 0x2a2420);
      }
    }
    add('concrete', box(depth + .5, .4, len + .3, 3), x, h + .1, z, 0, 0, 0, 0x8b8b88);
    add('concrete', box(.7, .14, len, 3), side * (HALF - .3), .07, z, 0, 0, 0, 0x9a9a96);  // kerb
    solid(x, z, depth, len, h, 'brick');
  }
  const CC = [0x7d3a2c, 0x2f5a68, 0x8a6a35, 0x4d5b50, 0x59666c, 0x6e2f2a];
  function container(x, z, along, y = 0, ci = 0) {
    const L = 6.06, W = 2.44, H = 2.6, w = along ? W : L, d = along ? L : W, c = CC[ci % CC.length];
    add('steel', box(w, H, d, 2.6), x, y + H / 2, z, 0, 0, 0, c);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add('steelplain', new T.BoxGeometry(.14, H + .04, .14), x + sx * (w / 2 - .03), y + H / 2, z + sz * (d / 2 - .03), 0, 0, 0, c);
    for (const yy of [.07, H - .07]) for (const s of [-1, 1]) {
      add('steelplain', new T.BoxGeometry(w + .04, .14, .1), x, y + yy, z + s * d / 2, 0, 0, 0, c);
      add('steelplain', new T.BoxGeometry(.1, .14, d + .04), x + s * w / 2, y + yy, z, 0, 0, 0, c);
    }
    for (const o of [-.8, -.3, .3, .8]) along   // door rods on the end facing the player
      ? add('steelplain', new T.CylinderGeometry(.025, .025, H - .3, 6), x + o, y + H / 2, z + d / 2 + .05, 0, 0, 0, 0x3c4446)
      : 0;
    solid(x, z, w, d, H, 'metal', y);
  }
  function crate(x, z, s = 1.1, y = 0, r = 0) { add('crate', new T.BoxGeometry(s, s, s), x, y + s / 2, z, r); solid(x, z, s, s, s, 'wood', y); }
  const jersey = (() => {
    const s = new T.Shape([[-.3, 0], [.3, 0], [.3, .12], [.13, .4], [.1, .95], [-.1, .95], [-.13, .4], [-.3, .12]].map(p => new T.Vector2(...p)));
    const g = new T.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false }); g.translate(0, 0, -1.3);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
    return g;
  })();
  function barrier(x, z, across = true) { add('concrete', jersey, x, 0, z, across ? Math.PI / 2 : 0); across ? solid(x, z, 2.6, .5, .95) : solid(x, z, .5, 2.6, .95); }
  function sandbags(x, z, w = 2.6) {
    const g = new T.CapsuleGeometry(.15, .34, 3, 8); g.rotateZ(Math.PI / 2); g.scale(1, .78, 1.15);
    for (let r = 0; r < 5; r++) for (let i = 0; i < w / .56; i++)
      add('sand', g, x - w / 2 + .28 + i * .56 + (r % 2) * .24 - .1, .11 + r * .2, z + Math.sin(i * 9 + r * 5) * .035, Math.sin(i * 4 + r) * .12, 0, 0, [0x9c8a68, 0x8d7c5c, 0xa39272][(i + r) % 3]);
    solid(x, z, w, .45, 1.08, 'sand');
  }
  const drum = (() => { const g = [new T.CylinderGeometry(.3, .3, .9, 18)]; for (const y of [-.44, -.15, .15, .44]) { const t = new T.TorusGeometry(.3, .018, 6, 18); t.rotateX(Math.PI / 2); t.translate(0, y, 0); g.push(t); } return THREEX.mergeGeometries(g.map(a => a.toNonIndexed())); })();
  function barrel(x, z) {
    const m = new T.Mesh(drum, mats.drum); m.position.set(x, .45, z); m.castShadow = true; group.add(m);
    barrels.push({ mesh: m, x, z, hp: 40, solid: solid(x, z, .6, .6, .9, 'barrel') });
  }
  function fire(x, z) {
    add('steelplain', new T.CylinderGeometry(.32, .3, .8, 14, 1, true), x, .4, z, 0, 0, 0, 0x4a3a30);
    solid(x, z, .6, .6, .8, 'metal'); fires.push(new T.Vector3(x, .95, z));
  }
  function lamp(side, z) {
    const x = side * (HALF - .45);
    add('steelplain', new T.CylinderGeometry(.05, .08, 5.6, 8), x, 2.8, z, 0, 0, 0, 0x2b3032);
    add('steelplain', new T.BoxGeometry(1.5, .07, .07), x - side * .7, 5.55, z, 0, 0, 0, 0x2b3032);
    add('steelplain', new T.BoxGeometry(.5, .1, .22), x - side * 1.4, 5.5, z, 0, 0, 0, 0x2b3032);
    add('lamp', new T.BoxGeometry(.4, .03, .16), x - side * 1.4, 5.44, z, 0, 0, 0, 0xffc98a);
    solid(x, z, .18, .18, 5.6, 'metal');
  }

  function build(scene, tex) {
    group = new T.Group(); scene.add(group);
    const rep = (t, n = 8) => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = n; return t; };
    for (const k of ['brick', 'road', 'conc', 'steel', 'facade']) rep(tex[k]);
    const M = o => new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, ...o });
    mats = {
      brick: M({ map: tex.brick, bumpMap: tex.brick, bumpScale: 1.5 }), facade: M({ map: tex.facade, bumpMap: tex.facade, bumpScale: 1.5, roughness: .8 }),
      concrete: M({ map: tex.conc }), steel: M({ map: tex.steel, bumpMap: tex.steel, bumpScale: 2, roughness: .55, metalness: .35 }),
      steelplain: M({ roughness: .55, metalness: .5 }), crate: M({ map: tex.crate, bumpMap: tex.crate, bumpScale: 1.5 }),
      sand: M({ map: tex.conc, roughness: 1 }), dark: M({ roughness: .35, metalness: .2 }),
      lamp: new T.MeshBasicMaterial({ vertexColors: true }),
      drum: new T.MeshStandardMaterial({ color: 0x9c2417, map: tex.steel2, roughness: .5, metalness: .4 })
    };
    // ground: damp cobbles that catch the sky
    const g = new T.PlaneGeometry(60, 190); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 60 / 4.6, uv.getY(i) * 190 / 4.6);
    const road = new T.Mesh(g, new T.MeshStandardMaterial({ map: tex.road, bumpMap: tex.road, bumpScale: 3, roughness: .48, metalness: .08, color: 0xb9c0c2 }));
    road.position.z = -72; road.receiveShadow = true; group.add(road);

    // left and right sides of the street, with alleys between
    building(-1, 8, -26, 11, 0); building(-1, -60, -92, 11, 0); building(-1, -96, -124, 13, 1);
    building(1, -22, -52, 11, 0); building(1, -56, -84, 14, 1); building(1, -88, -116, 11, 0); building(1, -120, -150, 11, 0);
    // container stacks form the other walls
    [[-1, -33, 0], [-1, -39.3, 1], [-1, -45.6, 2], [-1, -51.9, 3], [1, 5, 4], [1, -1.3, 0], [1, -7.6, 1], [1, -13.9, 2], [-1, -131, 1], [-1, -137.3, 5], [-1, -143.6, 2]].forEach(([s, z, c], i) => {
      container(s * 6.3, z, true, 0, c); container(s * 6.3, z, true, 2.6, c + 2 + i); if (i % 3 !== 1) container(s * (6.3 + .2), z + .4, true, 5.2, c + 4 + i); container(s * 8.9, z, true, 0, c + 1); container(s * 8.9, z, true, 2.6, c + 3); container(s * 8.9, z, true, 5.2, c + i);
    });
    // close the start, and the back of each alley
    container(-2, 10, false, 0, 1); container(3.4, 10, false, 0, 3); container(-1, 10, false, 2.6, 2); container(4, 10, false, 2.6, 0);
    for (const [s, z] of [[-1, -28], [-1, -58], [-1, -94], [-1, -126], [1, -19.5], [1, -54], [1, -86], [1, -118]]) { container(s * 14, z, false, 0, Math.abs(z)); container(s * 14, z, false, 2.6, Math.abs(z) + 3); }

    // cover along the street
    sandbags(-1.4, -9); crate(3.6, -8.4, 1.2); crate(3.4, -9.7, 1); crate(3.6, -8.4, .9, 1.2, .3);
    barrier(-3.4, -17); barrier(1.6, -19.5); barrel(3.9, -24.5); barrel(3.2, -25);
    container(-2.6, -33.5, false, 0, 4); crate(1.7, -34, 1.1); fire(4.1, -30);
    barrier(3.1, -42); sandbags(-1.8, -44.5, 3); barrel(-4.1, -40); crate(-4, -50, 1.3); crate(-4, -50, 1, 1.3, .2); crate(-2.8, -50.4, 1);
    container(2.6, -57, true, 0, 5); fire(-4, -61.5); barrier(-1.8, -64.5); barrel(.4, -53.5);
    sandbags(3, -69.5); crate(-3.8, -71, 1.2); crate(-3.9, -72.4, 1.1); barrel(-2.7, -71.6); barrier(.6, -77);
    container(-2.4, -84.5, false, 0, 0); container(-2.4, -84.5, false, 2.6, 2); crate(3.8, -81, 1.2); fire(4, -91);
    barrier(-3.2, -92.5); sandbags(1.8, -96.5, 3); barrel(-4, -99); barrel(-3.3, -99.4); crate(3.9, -103, 1.3); crate(3.9, -103, 1.1, 1.3, .15);
    container(-3.6, -108.5, true, 0, 3); barrier(1.6, -110); sandbags(3.2, -118.5, 2.4); fire(-4, -115);
    container(2.1, -127, false, 0, 1); barrier(-3.2, -121.5); barrel(-4.2, -129); crate(-3.8, -133, 1.2); crate(-2.5, -133.2, 1);
    sandbags(1.6, -137.5, 3); barrel(4, -139); barrier(-2.6, -141); fire(4, -145.5);
    [[-1, -14], [1, -37], [-1, -66], [1, -76], [-1, -104], [1, -122], [-1, -147]].forEach(a => lamp(...a));
    // cables overhead, rubble on the ground
    for (const z of [-12, -40, -70, -78, -101, -134]) { const c = new T.CatmullRomCurve3([new T.Vector3(-5.2, 7.5, z), new T.Vector3(-1, 6.3, z - 1), new T.Vector3(5.2, 7.8, z - 2)]); add('dark', new T.TubeGeometry(c, 14, .02, 4), 0, 0, 0, 0, 0, 0, 0x0a0d0e); }
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) { const r = .04 + rnd() ** 3 * .22, side = rnd() < .75 ? (rnd() < .5 ? -1 : 1) * (3.6 + rnd() * 1.3) : (rnd() - .5) * 9; add(rnd() < .5 ? 'brick' : 'concrete', new T.DodecahedronGeometry(r), side, r * .4, 4 - rnd() * 152, rnd() * 6, rnd() * 6, 0, 0xa8a29a); }

    // quay: edge, bollards, railing and open water; the sky photograph supplies the ships and cranes
    add('concrete', box(40, 1, 3, 3), 0, -.35, END - 2, 0, 0, 0, 0x8d8f8c); solid(0, END - 1.2, 40, .4, 1.1, 'concrete');
    for (let i = -4; i < 5; i++) { add('steelplain', new T.CylinderGeometry(.04, .04, 1.1, 6), i * 1.2, .55, END - 1.2, 0, 0, 0, 0x30383a); }
    for (const y of [.55, 1.08]) add('steelplain', new T.BoxGeometry(11, .05, .05), 0, y, END - 1.2, 0, 0, 0, 0x30383a);
    const sea = new T.Mesh(new T.PlaneGeometry(840, 420).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x4f666e, roughness: .34, metalness: .92, bumpMap: tex.ripple, bumpScale: 5, fog: false })); sea.position.set(0, -1.6, END - 212); group.add(sea);

    for (const k in parts) {
      const m = new T.Mesh(THREEX.mergeGeometries(parts[k]), mats[k]); m.castShadow = k !== 'facade' && k !== 'lamp'; m.receiveShadow = k !== 'lamp'; group.add(m);
    }
    buildGrid();
  }

  // ---- queries ----
  const hitOut = { t: 0, n: new T.Vector3(), kind: '', solid: null };
  function ray(o, d, max) {        // nearest box or ground hit; returns shared object or null
    let best = max, hs = null, ax = 0, sg = 0;
    for (const s of solids) {
      let t0 = 0, t1 = best, a = -1, sn = 0, ok = true;
      for (let k = 0; k < 3; k++) {
        const p = k === 0 ? o.x : k === 1 ? o.y : o.z, v = k === 0 ? d.x : k === 1 ? d.y : d.z;
        const lo = k === 0 ? s.x0 : k === 1 ? s.y0 : s.z0, hi = k === 0 ? s.x1 : k === 1 ? s.y1 : s.z1;
        if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } continue; }
        let a0 = (lo - p) / v, a1 = (hi - p) / v, sgn = -1; if (a0 > a1) { const x = a0; a0 = a1; a1 = x; sgn = 1; }
        if (a0 > t0) { t0 = a0; a = k; sn = sgn; } if (a1 < t1) t1 = a1; if (t0 > t1) { ok = false; break; }
      }
      if (ok && a >= 0 && t0 < best) { best = t0; hs = s; ax = a; sg = sn; }
    }
    let ground = false;
    if (d.y < 0) { const t = -o.y / d.y; if (t > 0 && t < best) { best = t; ground = true; } }
    if (!hs && !ground) return null;
    hitOut.t = best; hitOut.solid = ground ? null : hs; hitOut.kind = ground ? 'road' : hs.kind;
    ground ? hitOut.n.set(0, 1, 0) : hitOut.n.set(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0);
    return hitOut;
  }
  const _d = new T.Vector3();
  const clear = (a, b) => { _d.subVectors(b, a); const l = _d.length(); return !ray(a, _d.divideScalar(l), l - .05); };
  // push a standing circle out of the boxes; returns the floor height beneath it
  function collide(p, r, height) {
    let floor = 0;
    for (let n = 0; n < 2; n++) for (const s of solids) {
      if (p.x < s.x0 - r || p.x > s.x1 + r || p.z < s.z0 - r || p.z > s.z1 + r) continue;
      if (s.y1 <= p.y + .32) { if (p.x > s.x0 - .15 && p.x < s.x1 + .15 && p.z > s.z0 - .15 && p.z < s.z1 + .15) floor = Math.max(floor, s.y1); continue; }
      if (s.y0 >= p.y + height) continue;
      const cx = Math.max(s.x0, Math.min(p.x, s.x1)), cz = Math.max(s.z0, Math.min(p.z, s.z1)), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > r * r) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const l = p.x - s.x0, rr = s.x1 - p.x, f = p.z - s.z0, b = s.z1 - p.z, m = Math.min(l, rr, f, b); if (m === l) p.x = s.x0 - r; else if (m === rr) p.x = s.x1 + r; else if (m === f) p.z = s.z0 - r; else p.z = s.z1 + r; }
    }
    return floor;
  }

  // ---- pathfinding on a half-metre grid ----
  const CS = .5, GX = -12, GZ = -151, W = 48, H = 318, open = new Uint8Array(W * H);
  const cell = (x, z) => { const i = Math.floor((x - GX) / CS), j = Math.floor((z - GZ) / CS); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const cx = c => GX + (c % W + .5) * CS, cz = c => GZ + ((c / W | 0) + .5) * CS;
  function buildGrid() {
    const r = .38; open.fill(1);
    for (const s of solids) if (s.y0 < 1.5) for (let j = 0; j < H; j++) { const z = GZ + (j + .5) * CS; if (z < s.z0 - r || z > s.z1 + r) continue; for (let i = 0; i < W; i++) { const x = GX + (i + .5) * CS; if (x > s.x0 - r && x < s.x1 + r) open[j * W + i] = 0; } }
  }
  function nearest(x, z) { let c = cell(x, z); if (c >= 0 && open[c]) return c; let b = -1, bd = 9; for (let r = 1; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = cell(x + i * CS, z + j * CS); if (k >= 0 && open[k]) { const d = i * i + j * j; if (b < 0 || d < bd) { b = k; bd = d; } } } return b; }
  const from = new Int32Array(W * H), queue = new Int32Array(W * H);
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  function path(ax, az, bx, bz) {
    const a = nearest(ax, az), b = nearest(bx, bz); if (a < 0 || b < 0) return null;
    from.fill(-1); let h = 0, t = 0; queue[t++] = b; from[b] = b;
    while (h < t && from[a] < 0) { const c = queue[h++], i = c % W, j = c / W | 0; for (const [dx, dz] of N8) { const x = i + dx, z = j + dz; if (x < 0 || z < 0 || x >= W || z >= H) continue; const k = z * W + x; if (!open[k] || from[k] >= 0 || (dx && dz && (!open[j * W + x] || !open[z * W + i]))) continue; from[k] = c; queue[t++] = k; } }
    if (from[a] < 0) return null;
    const p = []; for (let c = a; c !== b; c = from[c]) p.push(cx(c), cz(c)); p.push(cx(b), cz(b)); return p;
  }
  const isOpen = (x, z) => { const c = cell(x, z); return c >= 0 && open[c] === 1; };
  return { HALF, END, solids, barrels, fires, build, ray, clear, collide, path, isOpen };
})();
