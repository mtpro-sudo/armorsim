// Particles, streaks, shock waves, decals and synthesised sound.
import * as T from '../vendor/three.module.min.js';
const R = Math.random, rr = (a, b) => a + R() * (b - a), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const rndDir = () => V(R() - .5, R() - .5, R() - .5).normalize();
export const cone = (d, spread) => d.clone().addScaledVector(rndDir(), spread * Math.sqrt(R())).normalize();
const canvasTex = (s, f) => { const c = document.createElement('canvas'); c.width = c.height = s; f(c.getContext('2d'), s); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
const blob = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const N = 2600, NS = 700;
/** Shared by smoke and light beams: hide them behind solid surfaces using the depth picture, with a soft edge. */
export const SOFT = { vD: { value: null }, vR: { value: new T.Vector3() }, vN: { value: new T.Vector2() }, vk: { value: 1 } };
export const SOFTGL = 'uniform sampler2D vD;uniform vec3 vR;uniform vec2 vN;float soft(float z,float w){if(vR.z<.5)return 1.;float d=texture2D(vD,gl_FragCoord.xy*vR.xy).r;return clamp((vN.x*vN.y/(vN.y-d*(vN.y-vN.x))-z)/w,0.,1.);}';
export class FX {
  constructor(scene, vol = scene) { // vol holds the smoke, drawn at half resolution by post.js
    this.scene = scene; this.live = this.liveS = 0; this.i = 0; this.si = 0; this.shake = 0;
    const g = this.g = new T.BufferGeometry(), at = (n, k) => { const a = new T.BufferAttribute(new Float32Array(N * k), k).setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.pos = at('position', 3); this.col = at('aCol', 4); this.siz = at('aSize', 2);
    this.P = Array.from({ length: N }, () => ({ life: 0, v: V(), p: V() }));
    const smoke = canvasTex(128, (c, s) => { for (let i = 0; i < 46; i++) { const a = R() * 7, d = R() * s * .27; blob(c, s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, s * rr(.08, .22), [[0, `rgba(255,255,255,${rr(.1, .24)})`], [1, 'rgba(255,255,255,0)']]); } });
    this.mat = new T.ShaderMaterial({ uniforms: { map: { value: smoke }, H: { value: 800 }, ...SOFT }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 aCol;attribute vec2 aSize;varying vec4 c;varying float r;uniform float H,vk;varying float vz,vs;void main(){c=aCol;r=aSize.y;vec4 m=modelViewMatrix*vec4(position,1.);vz=-m.z;vs=aSize.x;gl_Position=projectionMatrix*m;gl_PointSize=min(aSize.x*H*projectionMatrix[1][1]*.5/max(.05,-m.z),512.)*vk;}',
      fragmentShader: SOFTGL + 'uniform sampler2D map;varying vec4 c;varying float r,vz,vs;void main(){float sf=soft(vz,min(.5,vs*.3));if(sf<=0.)discard;vec2 p=gl_PointCoord-.5;float s=sin(r),o=cos(r);p=mat2(o,-s,s,o)*p+.5;float a=texture2D(map,p).a*smoothstep(.5,.3,length(gl_PointCoord-.5))*sf;if(c.a<0.)gl_FragColor=vec4(c.rgb*a,-c.a*a);else gl_FragColor=vec4(c.rgb*c.a*a,c.a*a);\n#include <colorspace_fragment>\n}' });
    this.pts = new T.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 5; vol.add(this.pts);
    const sg = this.sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(NS * 6), 3).setUsage(T.DynamicDrawUsage)); sg.setAttribute('color', new T.BufferAttribute(new Float32Array(NS * 6), 3).setUsage(T.DynamicDrawUsage));
    this.S = Array.from({ length: NS }, () => ({ life: 0, p: V(), v: V() })); this.sl = new T.LineSegments(sg, new T.LineBasicMaterial({ vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false })); this.sl.frustumCulled = false; scene.add(this.sl);
    this.lights = [0, 1].map(() => { const l = new T.PointLight(0xffb060, 0, 60, 1.6); l.position.y = -50; scene.add(l); return l; }); this.li = 0; this.waves = []; this.decals = [];
    this.tex = {
      hole: canvasTex(128, (c, s) => { blob(c, 64, 64, 64, [[0, 'rgba(20,16,12,.95)'], [.6, 'rgba(38,32,26,.75)'], [1, 'rgba(38,32,26,0)']]); c.fillStyle = '#b9b2a4'; c.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = rr(33, 43); c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.fill(); blob(c, 64, 64, 34, [[0, '#000'], [.86, '#000'], [1, '#5a3a24']]); }),
      dent: canvasTex(128, (c, s) => { blob(c, 64, 64, 62, [[0, 'rgba(120,112,100,.95)'], [.35, 'rgba(190,184,172,.95)'], [.55, 'rgba(70,62,52,.7)'], [1, 'rgba(40,34,28,0)']]); blob(c, 60, 66, 24, [[0, 'rgba(48,44,40,.95)'], [1, 'rgba(80,74,66,0)']]); }),
      scrape: canvasTex(128, (c, s) => { c.scale(1, .28); blob(c, 64, 228, 62, [[0, 'rgba(205,200,188,.95)'], [.6, 'rgba(120,112,100,.8)'], [1, 'rgba(50,44,38,0)']]); }),
      scorch: canvasTex(256, (c, s) => { blob(c, 128, 128, 126, [[0, 'rgba(12,10,8,.92)'], [.45, 'rgba(24,19,14,.7)'], [1, 'rgba(30,24,16,0)']]); c.strokeStyle = 'rgba(20,16,12,.4)'; for (let i = 0; i < 60; i++) { const a = R() * 7; c.lineWidth = rr(1, 5); c.beginPath(); c.moveTo(128 + Math.cos(a) * 45, 128 + Math.sin(a) * 45); const r = rr(75, 125); c.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); c.stroke(); } }),
    };
    this.dg = new T.PlaneGeometry(1, 1); this.dm = Object.fromEntries(Object.entries(this.tex).map(([k, map]) => [k, new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: .7, metalness: k === 'scorch' ? 0 : .3, side: T.DoubleSide })]));
  }
  puff(p, v, life, s0, s1, col, a, o = {}) { const q = this.P[this.i = (this.i + 1) % N]; q.p.copy(p); q.v.copy(v); q.life = q.max = life; q.s0 = s0; q.s1 = s1; q.c = col; q.a = a; q.add = o.add; q.drag = o.drag ?? 1.5; q.g = o.g ?? 0; q.rot = R() * 7; q.rt = o.rt; }
  spark(p, v, life, col = [1, .7, .3], o = {}) { const q = this.S[this.si = (this.si + 1) % NS]; q.p.copy(p); q.v.copy(v); q.life = q.max = life; q.c = col; q.max2 = o.dist ?? 1e9; q.g = o.g ?? 9.8; q.len = o.len ?? .35; q.drag = o.drag ?? 1; }
  sparks(p, dir, n, v, spread, col) { for (let i = 0; i < n; i++) this.spark(p, cone(dir, spread).multiplyScalar(v * rr(.25, 1)), rr(.1, .55), col); }
  flash(p, I, col = 0xffb060, dur = .08) { const l = this.lights[this.li = 1 - this.li]; l.position.copy(p); l.color.set(col); l.intensity = I; l.I = I; l.t = l.d = dur; }
  decal(kind, obj, pos, n, size, dir) { // local space of obj
    const m = new T.Mesh(this.dg, this.dm[kind]); m.position.copy(pos).addScaledVector(n, .008 + R() * .004);
    const up = dir ? dir.clone().addScaledVector(n, -dir.dot(n)) : rndDir(); if (up.lengthSq() < 1e-4) up.set(0, 1, .1); const z = n.clone(), x = up.addScaledVector(z, -up.dot(z)).normalize(); m.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, z.clone().cross(x), z));
    m.scale.setScalar(size); m.renderOrder = 2; m.receiveShadow = true; obj.add(m); this.decals.push(m); if (this.decals.length > 110) this.decals.shift().removeFromParent(); return m;
  }
  explosion(p, w, ground) {
    const k = Math.cbrt(w), n = Math.min(110, 16 + k * 26) | 0;
    this.flash(p, Math.min(45, 32 * k * k + 18), 0xffc080, .06 + .05 * k);
    for (let i = 0; i < n; i++) { const d = rndDir(); if (ground) d.y = Math.abs(d.y); this.puff(p, d.multiplyScalar(k * rr(6, 34)), rr(.12, .4) * (.6 + k * .3), k * .5, k * rr(1.2, 2.4), [1, rr(.12, .38), .03], .8 / (1 + Math.max(0, k - 2) * .22), { add: 1, drag: 7 }); }
    for (let i = 0; i < n; i++) { const d = rndDir(); d.y = Math.abs(d.y) * (ground ? 1.5 : 1); const s = rr(.02, .1); this.puff(p, d.multiplyScalar(k * rr(3, 22)), rr(1.2, 3.6) * (.7 + k * .25), k * .6, k * rr(2, 4), ground && i % 2 ? [.24, .18, .11] : [s, s * .95, s * .88], .62, { drag: 4.2, g: -1.2 }); }
    for (let i = 0; i < n; i++) this.spark(p, rndDir().multiplyScalar(rr(30, 150) * (.5 + k * .3)), rr(.15, .7), [1, .62, .25]);
    if (ground) for (let i = 0; i < n; i++) { const d = rndDir(); d.y = Math.abs(d.y) + .8; this.puff(p, d.normalize().multiplyScalar(k * rr(6, 20)), rr(1, 2.4), .15 * k, .5 * k, [.27, .21, .14], .9, { drag: .8, g: 9.8 }); }
    if (w > .4) { const m = new T.Mesh(FX.wg ||= new T.SphereGeometry(1, 28, 16), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .22, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending })); m.position.copy(p); this.scene.add(m); this.waves.push({ m, r: .3 * k, k, t: 0 }); }
    this.shake = Math.max(this.shake, Math.min(1.2, k * .22));
  }
  update(sdt, cam, H) {
    const dt = sdt;
    this.mat.uniforms.H.value = H; let i = 0; const had = this.live, hadS = this.liveS, P = this.pos.array, C = this.col.array, S = this.siz.array;
    for (const q of this.P) {
      const dt = q.rt && sdt > 0 ? Math.max(sdt, .012) : sdt; // muzzle gas fades in real time so it never blocks the view
      if (q.life > 0) {
        q.life -= dt; const f = Math.exp(-q.drag * dt); q.v.multiplyScalar(f); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < .03 && q.g > 0) { q.p.y = .03; q.v.set(0, 0, 0); }
        const u = Math.max(0, q.life / q.max), a = q.a * Math.min(1, u * 1.7) * Math.min(1, (1 - u) * 14 + .25);
        P[i * 3] = q.p.x; P[i * 3 + 1] = q.p.y; P[i * 3 + 2] = q.p.z; S[i * 2] = q.life > 0 ? q.s0 + (q.s1 - q.s0) * (1 - u * u) : 0; S[i * 2 + 1] = q.rot + (1 - u) * .8;
        const k = q.add ? a : 1, c = q.c; C[i * 4] = c[0] * k; C[i * 4 + 1] = c[1] * k * (q.add ? .4 + .6 * u : 1); C[i * 4 + 2] = c[2] * k; C[i * 4 + 3] = q.add ? -a * .85 - 1e-4 : a; i++;
      }
    }
    this.live = i; this.pts.visible = i > 0; this.g.setDrawRange(0, i); if (i) for (const a of [this.pos, this.col, this.siz]) { a.clearUpdateRanges(); a.addUpdateRange(0, i * a.itemSize); a.needsUpdate = true; }
    const L = this.sg.attributes.position.array, K = this.sg.attributes.color.array; i = 0;
    for (const q of this.S) {
      if (q.life <= 0) continue; const o = i++ * 6;
      q.life -= dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; const st = q.v.length() * dt; if (st > q.max2) { q.p.addScaledVector(q.v, q.max2 / q.v.length()); q.life = 0; } else { q.p.addScaledVector(q.v, dt); q.max2 -= st; }
      if (q.p.y < .02) { q.p.y = .02; q.v.y = Math.abs(q.v.y) * .35; q.v.x *= .6; q.v.z *= .6; }
      const sp = q.v.length() || 1, l = Math.min(q.len, sp * .012) / sp, u = Math.max(0, q.life / q.max);
      L[o] = q.p.x; L[o + 1] = q.p.y; L[o + 2] = q.p.z; L[o + 3] = q.p.x - q.v.x * l; L[o + 4] = q.p.y - q.v.y * l; L[o + 5] = q.p.z - q.v.z * l;
      for (let j = 0; j < 3; j++) { K[o + j] = q.c[j] * u * 1.1; K[o + 3 + j] = q.c[j] * u * .2; }
    }
    this.liveS = i; this.sl.visible = i > 0; this.sg.setDrawRange(0, i * 2); if (i) for (const a of [this.sg.attributes.position, this.sg.attributes.color]) { a.clearUpdateRanges(); a.addUpdateRange(0, i * 6); a.needsUpdate = true; }
    this.busy = i + this.live + had + hadS + this.waves.length > 0 || this.lights.some(l => l.t > 0);
    for (const l of this.lights) if (l.t > 0) { l.t -= Math.max(dt, .003); l.intensity = l.I * Math.max(0, l.t / l.d); if (l.t <= 0) l.intensity = 0; }
    this.waves = this.waves.filter(w => { w.t += dt; w.r += dt * (340 + 900 * Math.exp(-w.r / w.k)); w.m.scale.setScalar(w.r); w.m.material.opacity = .26 * Math.exp(-w.r / (w.k * 5)); if (w.r > w.k * 16) { w.m.removeFromParent(); w.m.material.dispose(); return false; } return true; });
  }
  clear() { this.decals.forEach(d => d.removeFromParent()); this.decals = []; for (const q of [...this.P, ...this.S]) q.life = 0; }
}
export class Sound {
  constructor() { this.on = true; this.rate = 1; }
  init() { if (this.c) { this.c.state === 'suspended' && this.c.resume(); return; } try { const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); const b = this.b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; const k = this.m = c.createDynamicsCompressor(); const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = this.muffled ? 1100 : 20000; k.connect(lp).connect(c.destination); this.cabin(this.muffled); } catch { this.on = false; } }
  noise(vol, dur, f0, f1, type = 'lowpass', q = 1) { if (!this.on || !this.c) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), r = this.rate; s.buffer = this.b; s.loop = true; s.playbackRate.value = r; f.type = type; f.Q.value = q; dur = Math.min(4, dur / r); f.frequency.setValueAtTime(f0 * r, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * r), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f).connect(g).connect(this.m); s.start(t, R()); s.stop(t + dur); }
  tone(vol, dur, f0, f1, type = 'sine') { if (!this.on || !this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), r = this.rate; dur = Math.min(4, dur / r); o.type = type; o.frequency.setValueAtTime(f0 * r, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * r), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(this.m); o.start(t); o.stop(t + dur); }
  /** Inside a tank: muffle the outside world and run the engine quietly. */
  cabin(on) { this.muffled = on; if (!this.c) return; this.lp.frequency.setTargetAtTime(on ? 1100 : 20000, this.c.currentTime, .08); if (on && !this.hum) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.humG = c.createGain(); s.buffer = this.b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 95; f.Q.value = 6; g.gain.value = 0; s.connect(f).connect(g).connect(this.m); s.start(); this.hum = f; } if (this.humG) this.humG.gain.setTargetAtTime(on ? .5 : 0, this.c.currentTime, .3); }
  rev(k) { if (this.hum) { this.hum.frequency.value = 80 + k * 90; this.humG.gain.value = this.on && this.muffled ? .4 + k * .5 : 0; } }
  click() { this.noise(.25, .05, 3000, 900); this.tone(.12, .06, 420, 200, 'triangle'); }
  shot(cal) { const k = Math.min(1, .15 + cal / 160); this.noise(.35 + k * .5, .12 + k * .9, 5200 - 3600 * k, 90); this.tone(.5 * k, .1 + .5 * k, 170 - 80 * k, 28); }
  clang(cal) { const k = Math.min(1, .2 + cal / 130), f = 1500 - 1050 * k; for (const m of [1, 1.51, 2.27, 3.13]) this.tone(.11 * k + .03, .25 + .5 * k, f * m, f * m * .97, 'triangle'); this.noise(.3 * k, .1, 5000, 800); }
  whine() { this.tone(.14, .7, 2600, 640, 'sawtooth'); }
  boom(w) { const k = Math.min(1.6, Math.cbrt(w) * .5 + .2); this.noise(Math.min(1, .4 + k * .5), .5 + k * 1.3, 1900 - 700 * k, 40); this.tone(.7, .3 + k * .8, 95, 22); }
}
