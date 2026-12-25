// Sound, particles, bullet marks, tracers and the final picture pass.
'use strict';
const Sound = (() => {
  let ac, out, verb, noise, amb;
  function init() {
    if (ac) { ac.resume(); return; }
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination); out = ac.createGain(); out.connect(comp);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 1.6, ac.sampleRate);      // street echo
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3.2); }
    verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .32; verb.connect(vg); vg.connect(out);
    amb = ac.createGain(); amb.gain.value = 0; amb.connect(out);
    burst(amb, 'lowpass', 240, .4, 1e9, true); burst(amb, 'bandpass', 700, .04, 1e9, true);
  }
  function burst(dst, type, freq, gain, dur, loop, f2, delay = 0) {
    const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = .8; g.gain.setValueAtTime(gain, t);
    if (!loop) { if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.exponentialRampToValueAtTime(.0008, t + dur); }
    s.connect(f); f.connect(g); g.connect(dst); s.start(t, Math.random()); if (!loop) s.stop(t + dur + .02);
  }
  function tone(dst, f1, f2, gain, dur, type = 'sine', delay = 0) {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + .02);
  }
  // volume and left/right placement for a sound at a world position
  function place(pos, ref) {
    const g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    if (pos) { const L = Sound.ear, dx = pos.x - L.x, dz = pos.z - L.z, d = Math.hypot(dx, dz); g.gain.value = ref / (ref + d); if (p.pan) p.pan.value = Math.max(-.85, Math.min(.85, (dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / (d + 2))); }
    g.connect(p); p.connect(out); p.connect(verb); setTimeout(() => p.disconnect(), 4000); return g;
  }
  const S = {
    shot(g) { burst(g, 'highpass', 1300, .5, .07); burst(g, 'lowpass', 2600, .9, .2, false, 260); tone(g, 170, 45, .8, .13); tone(g, 2400, 700, .05, .03, 'square'); },
    enemy(g) { burst(g, 'bandpass', 1500, .8, .11, false, 500); tone(g, 210, 60, .6, .1); },
    boom(g) { burst(g, 'lowpass', 1500, 1.5, 1.5, false, 60); tone(g, 95, 24, 1.5, .9); burst(g, 'highpass', 2400, .3, .5); },
    hit(g) { tone(g, 1500, 1100, .16, .05, 'triangle'); }, kill(g) { tone(g, 900, 420, .22, .13, 'triangle'); },
    hurt(g) { burst(g, 'lowpass', 500, .7, .16); tone(g, 130, 60, .5, .16); },
    whiz(g) { burst(g, 'bandpass', 3200, .22, .13, false, 1100); }, tick(g) { burst(g, 'highpass', 3000, .16, .05); },
    metal(g) { tone(g, 2100, 1500, .09, .12, 'triangle'); burst(g, 'highpass', 3400, .14, .05); },
    step(g) { burst(g, 'lowpass', 620, .17, .08, false, 200); }, dry(g) { tone(g, 1200, 900, .1, .03, 'square'); },
    reload(g) { for (const [d, f] of [[.25, 1500], [.95, 1100], [1.05, 1900], [1.6, 2300], [1.72, 1400]]) burst(g, 'bandpass', f, .35, .05, false, 0, d); },
    pin(g) { tone(g, 3200, 2600, .1, .05, 'triangle'); burst(g, 'highpass', 4000, .1, .04, false, 0, .06); },
    pick(g) { tone(g, 520, 780, .1, .12, 'triangle'); }
  };
  return {
    ear: { x: 0, z: 0, yaw: 0 }, init,
    play(n, pos, ref = 12) { if (ac && ac.state === 'running') S[n](place(pos, ref)); },
    volume(v) { if (out) out.gain.value = v; }, ambience(on) { if (amb) amb.gain.setTargetAtTime(on ? .22 : 0, ac.currentTime, .5); }
  };
})();

const Fx = (() => {
  const T = THREE, rnd = (a, b) => a + Math.random() * (b - a);
  let scene, add, mix, decals, di = 0, tracers = [], shells, si = 0; const shellS = [];
  const soft = `float d=length(gl_PointCoord-.5)*2.;`;
  function system(max, additive) {
    const g = new T.BufferGeometry(), P = new Float32Array(max * 3), C = new Float32Array(max * 4), Z = new Float32Array(max);
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('col', new T.BufferAttribute(C, 4)); g.setAttribute('size', new T.BufferAttribute(Z, 1));
    const m = new T.ShaderMaterial({
      uniforms: { h: { value: 800 } }, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: `attribute vec4 col;attribute float size;varying vec4 c;varying float s;uniform float h;void main(){c=col;s=position.x*3.+position.z*5.;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*h/-p.z,900.);if(col.a<=0.)gl_Position=vec4(9.);}`,
      fragmentShader: additive ? `varying vec4 c;varying float s;void main(){${soft}float a=smoothstep(1.,0.,d);gl_FragColor=vec4(c.rgb*(1.+a*2.),a*a*c.a);}`
        : `varying vec4 c;varying float s;float n(vec2 p){return sin(p.x*7.+s)*sin(p.y*6.-s)+.5*sin(p.x*15.-s*2.)*sin(p.y*13.+s);}void main(){${soft}float a=smoothstep(1.,.15,d+.16*n(gl_PointCoord));gl_FragColor=vec4(c.rgb*(.8+.35*(1.-gl_PointCoord.y)),a*c.a);}`
    });
    const o = new T.Points(g, m); o.frustumCulled = false; scene.add(o);
    const list = []; let head = 0; for (let i = 0; i < max; i++) list.push({ life: 0 });
    return {
      m, emit(p, v, life, s0, s1, r, gg, b, a, grav = 0, drag = 0) { const q = list[head]; q.x = p.x; q.y = p.y; q.z = p.z; q.vx = v.x; q.vy = v.y; q.vz = v.z; q.life = q.max = life; q.s0 = s0; q.s1 = s1; q.r = r; q.g = gg; q.b = b; q.a = a; q.gr = grav; q.dr = drag; head = (head + 1) % max; },
      step(dt) {
        for (let i = 0; i < max; i++) {
          const q = list[i]; if (q.life <= 0) { C[i * 4 + 3] = 0; continue; } q.life -= dt; const k = 1 - q.life / q.max, f = Math.exp(-q.dr * dt);
          q.vx *= f; q.vz *= f; q.vy = q.vy * f - q.gr * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.gr > 0 && q.y < .02) { q.y = .02; q.vy *= -.3; q.vx *= .6; q.vz *= .6; }
          P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; C[i * 4] = q.r; C[i * 4 + 1] = q.g; C[i * 4 + 2] = q.b; C[i * 4 + 3] = q.a * Math.min(1, k * 8) * (1 - k); Z[i] = q.s0 + (q.s1 - q.s0) * Math.sqrt(k);
        }
        g.attributes.position.needsUpdate = g.attributes.col.needsUpdate = g.attributes.size.needsUpdate = true;
      }
    };
  }
  const v = new T.Vector3(), o3 = new T.Object3D(), up = new T.Vector3(0, 0, 1);
  function init(s) {
    scene = s; mix = system(500, false); add = system(700, true);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, '#050505'); g.addColorStop(.28, '#0a0908f0'); g.addColorStop(.4, '#8a847888'); g.addColorStop(1, '#8a847800'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    decals = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 }), 120);
    decals.frustumCulled = false; o3.scale.setScalar(0); o3.updateMatrix(); for (let i = 0; i < 120; i++) decals.setMatrixAt(i, o3.matrix); scene.add(decals);
    const tm = new T.MeshBasicMaterial({ color: new T.Color(5, 2.6, 1), transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 28; i++) { const m = new T.Mesh(new T.BoxGeometry(.018, .018, 1), tm); m.visible = false; scene.add(m); tracers.push({ m, t: 0, d: new T.Vector3(), left: 0 }); }
    shells = new T.InstancedMesh(new T.CylinderGeometry(.006, .006, .035, 6), new T.MeshStandardMaterial({ color: 0xd9a441, metalness: .8, roughness: .3 }), 40); shells.frustumCulled = false;
    for (let i = 0; i < 40; i++) { shellS.push({ life: 0, p: new T.Vector3(), v: new T.Vector3(), r: 0 }); shells.setMatrixAt(i, o3.matrix); } scene.add(shells);
  }
  return {
    init, rnd, get mats() { return [mix.m, add.m]; },
    impact(p, n, kind) {
      const col = { brick: [.3, .17, .12], wood: [.35, .26, .16], metal: [.2, .2, .2], barrel: [.2, .2, .2], sand: [.45, .38, .26], road: [.22, .22, .22] }[kind] || [.36, .36, .34], met = kind === 'metal' || kind === 'barrel';
      for (let i = 0; i < 5; i++) mix.emit(p, v.set(n.x * rnd(.4, 1.8) + rnd(-.5, .5), n.y * rnd(.4, 1.8) + rnd(0, .7), n.z * rnd(.4, 1.8) + rnd(-.5, .5)), rnd(.4, .9), .06, rnd(.35, .7), ...col, .5, 0, 3);
      for (let i = 0; i < (met ? 9 : 3); i++) add.emit(p, v.set(n.x * 3 + rnd(-2.4, 2.4), n.y * 3 + rnd(-1, 3), n.z * 3 + rnd(-2.4, 2.4)), rnd(.15, .4), .035, .01, 3, 1.6, .6, 1, 9);
      if (kind !== 'barrel') { o3.position.copy(p).addScaledVector(n, .006); o3.quaternion.setFromUnitVectors(up, n); o3.rotateZ(rnd(0, 6)); o3.scale.setScalar(rnd(.1, .17)); o3.updateMatrix(); decals.setMatrixAt(di = (di + 1) % 120, o3.matrix); decals.instanceMatrix.needsUpdate = true; }
    },
    body(p, d) { for (let i = 0; i < 6; i++) mix.emit(p, v.set(d.x * rnd(.3, 1.6) + rnd(-.5, .5), rnd(-.2, .9), d.z * rnd(.3, 1.6) + rnd(-.5, .5)), rnd(.25, .5), .05, rnd(.18, .38), .2, .07, .05, .6, 2, 3); },
    boom(p) {
      for (let i = 0; i < 26; i++) add.emit(p, v.set(rnd(-1, 1), rnd(-.1, 1.2), rnd(-1, 1)).multiplyScalar(rnd(2, 9)), rnd(.18, .5), rnd(.5, 1), rnd(1.6, 3), 3, rnd(.9, 1.5), .3, .8, 0, 5);
      for (let i = 0; i < 40; i++) add.emit(p, v.set(rnd(-1, 1), rnd(.1, 1.4), rnd(-1, 1)).multiplyScalar(rnd(4, 14)), rnd(.4, 1.2), .07, .02, 4, 1.8, .5, 1, 12);
      for (let i = 0; i < 24; i++) mix.emit(p, v.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)).multiplyScalar(rnd(1, 6)), rnd(1.4, 3.4), .8, rnd(2.6, 4.6), .07, .065, .06, .55, -.6, 2.4);
      o3.position.set(p.x, .012, p.z); o3.quaternion.setFromUnitVectors(up, v.set(0, 1, 0)); o3.scale.setScalar(3.4); o3.updateMatrix(); if (p.y < 1.3) { decals.setMatrixAt(di = (di + 1) % 120, o3.matrix); decals.instanceMatrix.needsUpdate = true; }
    },
    puff(p) { add.emit(p, v.set(0, 0, 0), .05, .5, .8, 4, 2.2, .8, 1); mix.emit(p, v.set(rnd(-.2, .2), .4, rnd(-.2, .2)), .7, .1, .6, .4, .4, .4, .2, 0, 1); },
    trail(p) { mix.emit(p, v.set(0, .15, 0), .5, .05, .2, .5, .5, .5, .18); },
    fire(p) { add.emit(v.set(p.x + rnd(-.14, .14), p.y, p.z + rnd(-.14, .14)).clone(), v.set(rnd(-.1, .1), rnd(.7, 1.6), rnd(-.1, .1)), rnd(.35, .75), rnd(.3, .45), .1, 2.4, .85, .18, .55); if (Math.random() < .1) mix.emit(p, v.set(rnd(-.1, .2), 1.1, rnd(-.2, .2)), 4, .4, 2.2, .05, .05, .05, .32); },
    ember(c) { add.emit(v.set(c.x + rnd(-9, 9), rnd(0, 6), c.z + rnd(-26, 4)).clone(), v.set(rnd(-.5, .9), rnd(.1, .7), rnd(-.3, .6)), rnd(2, 5), .035, .02, 3, 1.1, .25, .9); },
    haze(c) { mix.emit(v.set(c.x + rnd(-6, 6), rnd(.2, 1.6), c.z - rnd(9, 42)).clone(), v.set(rnd(-.3, .3), .05, rnd(-.1, .3)), rnd(6, 11), 3, 8, .2, .19, .19, .12); },
    tracer(a, b) { const t = tracers.find(t => t.left <= 0); if (!t) return; t.d.subVectors(b, a); t.left = t.d.length(); if (t.left < 3) { t.left = 0; return; } t.d.divideScalar(t.left); t.m.position.copy(a); t.m.lookAt(b); t.m.scale.z = Math.min(5, t.left * .4); t.m.visible = true; },
    shell(p, vel) { const s = shellS[si = (si + 1) % 40]; s.p.copy(p); s.v.copy(vel); s.life = 1.6; },
    step(dt) {
      mix.step(dt); add.step(dt);
      for (const t of tracers) if (t.left > 0) { const k = Math.min(230 * dt, t.left); t.m.position.addScaledVector(t.d, k); t.left -= k; if (t.left <= 0) t.m.visible = false; }
      for (let i = 0; i < 40; i++) { const s = shellS[i]; if (s.life <= 0) continue; s.life -= dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y < .01) { s.p.y = .01; s.v.y *= -.35; s.v.x *= .6; s.v.z *= .6; } s.r += dt * 20 * (s.p.y > .02); o3.position.copy(s.p); o3.rotation.set(s.r, 0, 1.2); o3.scale.setScalar(s.life > 0 ? 1 : 0); o3.updateMatrix(); shells.setMatrixAt(i, o3.matrix); }
      shells.instanceMatrix.needsUpdate = true;
    }
  };
})();

// Bloom, film-style tone curve, teal and orange grade, grain
class Picture {
  constructor(r) {
    this.r = r; const T = THREE, o = { type: T.HalfFloatType, depthBuffer: false };
    this.main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.a = new T.WebGLRenderTarget(4, 4, o); this.b = new T.WebGLRenderTarget(4, 4, o);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new T.Scene(); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc.add(this.quad);
    const mk = (u, f) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D t;' + f });
    this.bright = mk({ t: { value: null }, p: { value: new T.Vector2() } }, 'uniform vec2 p;void main(){vec3 c=vec3(0);for(int i=-1;i<2;i+=2)for(int j=-1;j<2;j+=2)c+=min(texture2D(t,v+p*vec2(i,j)).rgb,vec3(12.));c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,2.,l),1.);}');
    this.blur = mk({ t: { value: null }, p: { value: new T.Vector2() } }, 'uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*.227;float w[4];w[0]=.194;w[1]=.121;w[2]=.054;w[3]=.016;for(int i=0;i<4;i++){vec2 o=p*(float(i)*1.6+1.2);c+=(texture2D(t,v+o).rgb+texture2D(t,v-o).rgb)*w[i];}gl_FragColor=vec4(c,1.);}');
    this.fin = mk({ t: { value: null }, b: { value: null }, time: { value: 0 }, hurt: { value: 0 }, asp: { value: 1 } }, `uniform sampler2D b;uniform float time,hurt,asp;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(t,v).rgb+texture2D(b,v).rgb*.85;c=aces(c*1.12);float l=dot(c,vec3(.3,.59,.11));
      c=mix(c,c*vec3(.86,1.02,1.1),(1.-smoothstep(0.,.45,l))*.8);c=mix(c,c*vec3(1.07,1.,.9),smoothstep(.4,.9,l));c=mix(c,vec3(l),hurt*.75);
      vec2 q=v-.5;c*=1.-dot(q,q)*.7;c=pow(c,vec3(1./2.2));c+=(fract(sin(dot(v*vec2(asp,1.)*900.+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.028;gl_FragColor=vec4(c,1.);}`);
  }
  size(w, h) { this.main.setSize(w, h); this.a.setSize(w >> 2, h >> 2); this.b.setSize(w >> 2, h >> 2); this.bright.uniforms.p.value.set(1 / w, 1 / h); this.fin.uniforms.asp.value = w / h; this.w = w >> 2; this.h = h >> 2; }
  pass(m, src, dst) { m.uniforms.t.value = src.texture; this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.sc, this.cam); }
  finish(time, hurt) {
    this.pass(this.bright, this.main, this.a);
    for (const k of [1, 2.4]) { this.blur.uniforms.p.value.set(k / this.w, 0); this.pass(this.blur, this.a, this.b); this.blur.uniforms.p.value.set(0, k / this.h); this.pass(this.blur, this.b, this.a); }
    const u = this.fin.uniforms; u.b.value = this.a.texture; u.time.value = time % 10; u.hurt.value = hurt; this.pass(this.fin, this.main, null);
  }
}
