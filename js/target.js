// Builds tank meshes and the matching armour plates. What you see is exactly what the shells hit.
import * as T from '../vendor/three.module.min.js';
import { COL } from './tanks.js';
const V = (x, y, z) => new T.Vector3(x, y, z), C = new T.Color();
export const heat = mm => { // armour thickness to colour, for the X-ray view
  const t = Math.min(1, Math.log(mm / 5) / Math.log(140));
  return C.setHSL(.58 - .58 * Math.max(0, t), .85, .52).clone();
};
class Geo { // merged triangle soup
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.h = []; }
  tri(a, b, c, col, paint, hc, ns) {
    const n = ns || Array(3).fill(b.clone().sub(a).cross(c.clone().sub(a)).normalize());
    [a, b, c].forEach((q, i) => { this.p.push(q.x, q.y, q.z); this.n.push(n[i].x, n[i].y, n[i].z); this.c.push(col.r, col.g, col.b); this.k.push(paint); this.h.push(hc.r, hc.g, hc.b); });
  }
  add(geo, color, paint = 0, m) {
    if (m) geo.applyMatrix4(m);
    const g = geo.index ? geo.toNonIndexed() : geo, c = new T.Color(color), n = g.attributes.position.count, grey = new T.Color(0x6f7a80);
    this.p.push(...g.attributes.position.array); this.n.push(...g.attributes.normal.array);
    for (let i = 0; i < n; i++) { this.c.push(c.r, c.g, c.b); this.k.push(paint); this.h.push(grey.r, grey.g, grey.b); }
  }
  box(x, y, z, sx, sy, sz, color, paint, rx = 0, ry = 0, rz = 0) { this.add(new T.BoxGeometry(sx, sy, sz), color, paint, new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)); }
  cyl(x, y, z, r1, r2, len, axis, color, paint, seg = 16) { // r1 is the + end
    const m = new T.Matrix4(); if (axis === 'z') m.makeRotationX(Math.PI / 2); if (axis === 'x') m.makeRotationZ(-Math.PI / 2);
    this.add(new T.CylinderGeometry(r1, r2, len, seg), color, paint, m.setPosition(x, y, z));
  }
  build() {
    const g = new T.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new T.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('paint', this.k, 1); f('heat', this.h, 3); return g;
  }
}
const noiseGLSL = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
varying vec3 vO;varying float vK;uniform vec3 camoA,camoB,camoC;uniform float burn;`;
export function paintMaterial(paint) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .18, side: T.DoubleSide });
  const u = m.userData.u = { camoA: { value: new T.Color(paint[0]) }, camoB: { value: new T.Color(paint[1]) }, camoC: { value: new T.Color(paint[2]) }, burn: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute float paint;varying vec3 vO;varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vK=paint;');
    s.fragmentShader = noiseGLSL + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float big=n3(vO*1.35+4.)*.7+n3(vO*3.1)*.3, fine=n3(vO*22.), mid=n3(vO*6.);
      vec3 camo=camoA; camo=mix(camo,camoB,smoothstep(.5,.54,big)); camo=mix(camo,camoC,smoothstep(.5,.54,n3(vO*1.5+31.)*.7+n3(vO*3.4+9.)*.3)*.9);
      diffuseColor.rgb=mix(diffuseColor.rgb,camo,vK);
      diffuseColor.rgb*=.82+.2*fine+.14*mid;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.27,.18),smoothstep(.62,.95,mid*.6+fine*.35)*.45);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.025),vec3(.16,.075,.035),smoothstep(.45,.75,mid)),burn*.94);`);
  };
  return m;
}
const convexHull = pts => { // 2D monotone chain
  pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = ps => { const h = []; for (const p of ps) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) h.pop(); else break; } h.push(p); } h.pop(); return h; };
  return half(pts).concat(half([...pts].reverse()));
};
const xrayMat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .2, side: T.DoubleSide, depthWrite: false });
const edgeMat = new T.LineBasicMaterial({ color: 0x15160f, transparent: true, opacity: .45 }), edgeX = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .4 });
const MODCOL = { crew: 0x4aa3ff, engine: 0xb58a55, trans: 0x8c8f94, ammo: 0xff5a36, fuel: 0xffc62e, gun: 0xc9ced4 };
let uid = 0;

export class Target {
  constructor() {
    this.id = ++uid; this.root = new T.Group(); this.parts = {}; this.plates = []; this.modules = []; this.bricks = []; this.decals = []; this.state = 'ok'; this.fire = 0; this.alive = true;
  }
  part(name, parent, pos) { const g = new T.Group(); g.position.copy(pos); parent.add(g); this.parts[name] = { g, inv: new T.Matrix4(), geo: new Geo(), edges: [], name }; return this.parts[name]; }
  plate(part, spec, tris, visible, center, smooth) {
    const pl = { ...spec, part, tris: [], c: V(0, 0, 0), id: this.plates.length }, white = new T.Color(1, 1, 1), hc = heat(spec.ke);
    for (let [a, b, c] of tris) {
      const n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.lengthSq() < 1e-9) continue; n.normalize();
      const m = a.clone().add(b).add(c).divideScalar(3);
      if (n.dot(m.clone().sub(center)) < 0) { [b, c] = [c, b]; n.negate(); }
      pl.tris.push({ a, b, c, n, m, e1: b.clone().sub(a), e2: c.clone().sub(a) }); pl.c.add(m);
      if (visible) smooth ? smooth.push([a, b, c, n, hc]) : part.geo.tri(a, b, c, white, 1, hc);
    }
    if (!pl.tris.length) return;
    pl.c.divideScalar(pl.tris.length); pl.n = pl.tris[0].n; pl.cos0 = Math.max(.15, Math.abs(pl.n.z)); this.plates.push(pl); return pl;
  }
  section(s) {
    const part = this.parts[s.part], cen = V(0, 0, 0), soft = s.cast ? [] : null; let cnt = 0;
    if (s.prof) {
      const R = s.prof.map(([z, y, w]) => V(w, y, z)), L = s.prof.map(([z, y, w]) => V(-w, y, z)), n = R.length;
      [...R, ...L].forEach(p => { cen.add(p); cnt++; }); cen.divideScalar(cnt);
      s.e.forEach((sp, i) => { if (!sp) return; const j = (i + 1) % n; this.plate(part, sp, [[R[i], R[j], L[j]], [R[i], L[j], L[i]]], 1, cen); part.edges.push(R[i], L[i], R[j], L[j]); });
      const f = T.ShapeUtils.triangulateShape(s.prof.map(p => new T.Vector2(p[0], p[1])), []);
      for (const [S, nm] of [[R, 'Right '], [L, 'Left ']]) { this.plate(part, { ...s.side, name: nm + s.side.name.toLowerCase() }, f.map(t => t.map(i => S[i])), 1, cen); S.forEach((p, i) => part.edges.push(p, S[(i + 1) % n])); }
    } else {
      const rings = s.rings.map(([y, h]) => [...h.map(([x, z]) => V(x, y, z)), ...[...h].reverse().map(([x, z]) => V(-x, y, z))]), h = s.rings[0][1].length, N = h * 2;
      rings.flat().forEach(p => { cen.add(p); cnt++; }); cen.divideScalar(cnt);
      const ef = typeof s.e === 'function' ? s.e : (b, e) => s.e[e];
      for (let b = 0; b < rings.length - 1; b++) for (let i = 0; i < N; i++) { // edge i joins point i to i+1; e: 0=front, 1..h-1 sides, h=rear
        const j = (i + 1) % N, e = i === N - 1 ? 0 : i < h - 1 ? i + 1 : i === h - 1 ? h : N - 1 - i, sp = ef(b, e); if (!sp) continue;
        this.plate(part, sp, [[rings[b][i], rings[b][j], rings[b + 1][j]], [rings[b][i], rings[b + 1][j], rings[b + 1][i]]], 1, cen, soft);
        if (!s.cast) part.edges.push(rings[b][i], rings[b][j], rings[b + 1][i], rings[b + 1][j], rings[b][i], rings[b + 1][i]);
      }
      const cap = (r, sp) => { const c = V(0, r[0].y, (r[0].z + r[h - 1].z) / 2), t = r.map((p, i) => [p, r[(i + 1) % N], c]); this.plate(part, sp, t, 1, cen, soft); };
      if (s.roof) cap(rings[rings.length - 1], s.roof); if (s.floor) cap(rings[0], s.floor);
    }
    if (soft) { // smooth-shade cast armour
      const m = new Map(), key = p => p.toArray().map(x => x.toFixed(3)).join(), w = new T.Color(1, 1, 1);
      for (const [a, b, c, n] of soft) for (const p of [a, b, c]) { const k = key(p); m.has(k) || m.set(k, V(0, 0, 0)); m.get(k).add(n); }
      m.forEach(n => n.normalize()); for (const [a, b, c, , hc] of soft) part.geo.tri(a, b, c, w, 1, hc, [a, b, c].map(p => m.get(key(p))));
    }
  }
  moduleBox(part, [name, type, x, y, z, sx, sy, sz, tag]) {
    const g = type === 'crew' ? new T.CapsuleGeometry(Math.min(sx, sz) * .42, sy * .55, 3, 8) : new T.BoxGeometry(sx, sy, sz);
    const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: MODCOL[type], transparent: true, opacity: .75 })); mesh.position.set(x, y, z); mesh.visible = false; part.g.add(mesh);
    this.modules.push({ name, type, part, tag, mesh, min: V(x - sx / 2, y - sy / 2, z - sz / 2), max: V(x + sx / 2, y + sy / 2, z + sz / 2), max0: { crew: .1, engine: 250, trans: 250, ammo: 2, fuel: 3, gun: 150, track: 60 }[type], hp: 1 });
  }
  finish(mat) {
    this.mat = mat;
    for (const p of Object.values(this.parts)) {
      const geo = p.geo.build(); p.mesh = new T.Mesh(geo, mat); p.mesh.castShadow = p.mesh.receiveShadow = true; p.g.add(p.mesh); p.colA = geo.attributes.color; p.colB = geo.attributes.heat; delete p.geo;
      p.line = new T.LineSegments(new T.BufferGeometry().setFromPoints(p.edges), edgeMat); p.g.add(p.line);
    }
  }
  xray(on) {
    this.xr = on;
    for (const p of Object.values(this.parts)) { p.mesh.material = on ? xrayMat : this.mat; p.mesh.castShadow = !on; p.mesh.geometry.setAttribute('color', on ? p.colB : p.colA); p.line.material = on ? edgeX : edgeMat; }
    this.modules.forEach(m => { if (m.mesh) m.mesh.visible = on; }); if (this.brickMesh) for (const b of this.brickMesh) b.material.opacity = on ? .15 : 1, b.material.transparent = on;
  }
  sync() { this.root.updateMatrixWorld(true); for (const p of Object.values(this.parts)) { p.g.updateMatrixWorld(true); p.inv.copy(p.g.matrixWorld).invert(); } }
  center(out) { return (this.parts.hull || this.parts.plate).g.localToWorld(out.set(0, 1.2, 0)); }
  /** All plate, ERA and module crossings of a world-space ray, nearest first. */
  trace(o, d, max, want = 'all') {
    const hits = [], c = this.center(V(0, 0, 0)), popped = this.popped, rel = c.sub(o), t = rel.dot(d);
    if (!popped && rel.lengthSq() - t * t > 90) return hits;
    for (const part of Object.values(this.parts)) {
      const lo = o.clone().applyMatrix4(part.inv), ld = d.clone().transformDirection(part.inv);
      if (want !== 'modules') {
        for (const pl of this.plates) if (pl.part === part) for (const tr of pl.tris) {
          const h = ld.clone().cross(tr.e2), det = tr.e1.dot(h); if (Math.abs(det) < 1e-9 || (pl.oneSided && ld.dot(tr.n) > 0)) continue;
          const s = lo.clone().sub(tr.a), u = s.dot(h) / det; if (u < 0 || u > 1) continue;
          const q = s.cross(tr.e1), v = ld.dot(q) / det; if (v < 0 || u + v > 1) continue;
          const tt = tr.e2.dot(q) / det; if (tt > 1e-4 && tt <= max) { hits.push({ t: tt, plate: pl, cos: Math.abs(ld.dot(tr.n)), n: tr.n, inward: ld.dot(tr.n) < 0, part, ent: this }); break; }
        }
        for (const b of this.bricks) if (b.part === part && !b.gone) {
          const o2 = lo.clone().applyMatrix4(b.inv), d2 = ld.clone().transformDirection(b.inv), r = slab(o2, d2, b.half.clone().negate(), b.half);
          if (r && r[0] > 1e-4 && r[0] <= max) hits.push({ t: r[0], brick: b, part, ent: this, n: b.n, cos: Math.abs(ld.dot(b.n)) });
        }
      }
      if (want !== 'plates') for (const m of this.modules) if (m.part === part) { const r = slab(lo, ld, m.min, m.max); if (r && r[1] > 0 && Math.max(0, r[0]) <= max) hits.push({ t: Math.max(r[0], 1e-4), mod: m, part, ent: this }); }
    }
    return hits.sort((a, b) => a.t - b.t);
  }
}
const slab = (o, d, mn, mx) => {
  let a = -Infinity, b = Infinity;
  for (const k of ['x', 'y', 'z']) { if (Math.abs(d[k]) < 1e-9) { if (o[k] < mn[k] || o[k] > mx[k]) return null; continue; } let u = (mn[k] - o[k]) / d[k], v = (mx[k] - o[k]) / d[k]; if (u > v) [u, v] = [v, u]; a = Math.max(a, u); b = Math.min(b, v); }
  return a <= b ? [a, b] : null;
};

export const COM_Y = 1;
export function buildTank(def) {
  const t = new Target(); t.def = def; t.name = def.name; t.kind = 'tank'; t.mass = def.mass * 1000; t.vol = def.vol;
  const hull = t.part('hull', t.root, V(0, -COM_Y, 0)), tur = t.part('turret', hull.g, V(...def.ring));
  def.sections.forEach(s => t.section(s));
  const H = hull.geo, U = tur.geo, X = def.extra, D = COL.DARK, tk = def.track;
  // --- running gear
  const circ = (z, y, r) => Array.from({ length: 20 }, (_, i) => [z + r * Math.cos(i / 10 * Math.PI), y + r * Math.sin(i / 10 * Math.PI)]);
  const th = .055, wy = tk.r + th * 1.6, path = convexHull([...circ(tk.z0, wy, tk.r + th), ...circ(tk.z1, wy, tk.r + th), ...circ(tk.front[0], tk.front[1], tk.front[2] + th), ...circ(tk.rear[0], tk.rear[1], tk.rear[2] + th)]);
  const xm = (tk.xi + tk.xo) / 2, tw = tk.xo - tk.xi;
  let per = 0; const seg = path.map((p, i) => { const q = path[(i + 1) % path.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); per += l; return [p, q, l]; });
  const cnt = Math.round(per / .17), step = per / cnt;
  for (const sx of [1, -1]) {
    let at = 0; for (const [p, q, l] of seg) { while (at < l) { const f = at / l, ang = Math.atan2(q[1] - p[1], q[0] - p[0]); H.box(sx * xm, p[1] + (q[1] - p[1]) * f, p[0] + (q[0] - p[0]) * f, tw, th, step * .86, 0x3b3933, 0, -ang); at += step; } at -= l; }
    const wheel = (z, y, r, x, w, rub) => { H.cyl(sx * x, y, z, r, r, w, 'x', rub ? COL.RUB : 0x34342c, 0, 20); H.cyl(sx * (x + .012), y, z, r * .78, r * .78, w, 'x', 0xffffff, 1, 20); H.cyl(sx * (x + .035), y, z, r * .26, r * .3, w, 'x', D, 0, 10); };
    for (let i = 0; i < tk.wheels; i++) { const z = tk.z0 + (tk.z1 - tk.z0) * i / (tk.wheels - 1); wheel(z, wy, tk.r, tk.inter ? xm + (i % 2 ? .14 : -.06) : xm + .02, tk.inter ? .14 : tw * .62, tk.rubber); }
    for (const e of [tk.front, tk.rear]) { wheel(e[0], e[1], e[2] * .92, xm + .05, tw * .5, 0); for (let i = 0; i < 10; i++) H.box(sx * (tk.xo - .08), e[1] + Math.sin(i * .628) * e[2] * .95, e[0] + Math.cos(i * .628) * e[2] * .95, .05, .07, .07, 0x45433b, 0, -i * .628); }
    if (tk.rollers) for (let i = 0; i < 3; i++) H.cyl(sx * xm, Math.min(tk.front[1], tk.rear[1]) + .15, tk.z0 + .4 + i * (tk.z1 - tk.z0 - .8) / 2, .1, .1, tw * .4, 'x', D, 0, 10);
    // track as thin armour
    const O = path.filter((_, i) => i % 2 === 0).map(p => V(sx * tk.xo, p[1], p[0])), I = O.map(p => V(sx * tk.xi, p.y, p.z)), c = V(sx * xm, .7, 0), sp = { name: 'Track and wheels', ke: 28, ce: 28, track: sx }, tr = [];
    for (let i = 1; i < O.length - 1; i++) tr.push([O[0], O[i], O[i + 1]]); O.forEach((p, i) => { const j = (i + 1) % O.length; tr.push([p, O[j], I[j]], [p, I[j], I[i]]); });
    t.plate(hull, sp, tr, 0, c);
    t.modules.push({ name: sx > 0 ? 'Right track' : 'Left track', type: 'track', part: hull, side: sx, min: V(9e3, 9e3, 9e3), max: V(9e3, 9e3, 9e3), max0: 60, hp: 1 });
    if (X.fenders) { const y = Math.max(...path.map(p => p[1])) + .06; H.box(sx * xm, y, 0, tw + .06, .025, tk.front[0] - tk.rear[0] + .7, 0xffffff, 1); }
    if (X.skirt) {
      const z0 = tk.rear[0] - .1, z1 = tk.front[0] + .15, x = tk.xo + .07, yt = def.sections[1].prof[def.sections[1].e[0] ? 1 : 0][1] + .02, yb = yt - .62, q = [V(sx * x, yb, z0), V(sx * x, yb, z1), V(sx * x, yt, z1), V(sx * x, yt, z0)];
      t.plate(hull, X.skirt, [[q[0], q[1], q[2]], [q[0], q[2], q[3]]], 1, V(0, 1, 0)); const k = 6; for (let i = 0; i <= k; i++) { const z = z0 + (z1 - z0) * i / k; hull.edges.push(V(sx * x, yb, z), V(sx * x, yt, z)); } hull.edges.push(q[0], q[1], q[2], q[3]);
    }
  }
  // --- gun
  const g = def.gun, gz = def.tz[0], gy = def.tz[1], L = g.len;
  U.cyl(0, gy, gz + L / 2, g.r, g.r * 1.35, L, 'z', 0xffffff, 1, 18); U.cyl(0, gy, gz + L - .02, g.r * 1.12, g.r * 1.12, .1, 'z', 0xffffff, 1, 18); U.cyl(0, gy, gz + L + .035, g.r * .7, g.r * .7, .012, 'z', 0x050505, 0, 14); U.cyl(0, gy, gz + .25, g.r * 1.6, g.r * 2, .6, 'z', 0xffffff, 1, 18);
  if (g.brake) { U.cyl(0, gy, gz + L + .1, g.r * 1.7, g.r * 1.5, .2, 'z', 0xffffff, 1); U.cyl(0, gy, gz + L + .33, g.r * 1.6, g.r * 1.6, .14, 'z', 0xffffff, 1); U.cyl(0, gy, gz + L + .22, g.r * .9, g.r * .9, .12, 'z', D, 0); U.cyl(0, gy, gz + L + .405, g.r * .7, g.r * .7, .012, 'z', 0x050505, 0); }
  if (g.evac) U.cyl(0, gy, gz + L * g.evac, g.r * 1.7, g.r * 1.7, .65, 'z', 0xffffff, 1, 18);
  if (g.mant) U.box(0, gy, gz + g.mant[2] / 2 - .2, g.mant[0], g.mant[1], g.mant[2], 0xffffff, 1);
  if (g.coax) U.cyl(g.coax, gy, gz + 1.2, .05, .07, 2.4, 'z', 0xffffff, 1);
  t.modules.push({ name: 'Gun barrel', type: 'gun', part: tur, min: V(-g.r, gy - g.r, gz + .5), max: V(g.r, gy + g.r, gz + L), max0: 150, hp: 1 });
  t.muzzle = V(0, gy, gz + L + .4);
  // --- fittings
  if (X.cupola) { const [x, y, z, r, h] = X.cupola; U.cyl(x, y + h / 2, z, r * .92, r, h, 'y', 0xffffff, 1, 20); U.cyl(x, y + h + .02, z, r * .7, r * .75, .04, 'y', 0xffffff, 1, 20); for (let i = 0; i < 7; i++) U.box(x + Math.sin(i * .9) * r * .93, y + h * .65, z + Math.cos(i * .9) * r * .93, .11, .055, .04, 0x0c1114, 0, 0, i * .9); }
  X.hatch?.forEach(([x, y, z, r]) => { U.cyl(x, y + .02, z, r, r, .05, 'y', 0xffffff, 1, 20); U.box(x, y + .06, z, .16, .03, .03, D, 0); });
  X.vents?.forEach(([x, y, z, r]) => U.cyl(x, y, z, r * .8, r, .1, 'y', 0xffffff, 1));
  X.sight?.forEach(([x, y, z, sx, sy, sz]) => { U.box(x, y + sy / 2, z, sx, sy, sz, 0xffffff, 1); U.box(x, y + sy * .55, z + sz / 2 + .005, sx * .7, sy * .55, .01, 0x10202a, 0); });
  if (X.mg) { const [x, y, z] = X.mg; U.box(x, y + .12, z, .1, .13, .45, D, 0); U.cyl(x, y + .14, z + .65, .018, .022, .9, 'z', D, 0, 8); U.cyl(x, y, z, .03, .03, .2, 'y', D, 0, 8); U.box(x + .13, y + .1, z, .12, .16, .22, 0x4a4d30, 0); }
  if (X.bin) { const [x, y, z, sx, sy, sz] = X.bin; U.box(x, y, z, sx, sy, sz, 0xffffff, 1); for (const k of [-.3, 0, .3]) U.box(x + k * sx, y, z - sz / 2, .04, sy * .9, .03, D, 0); }
  if (X.smoke) for (const s of [1, -1]) for (let i = 0; i < 4; i++) U.cyl(s * (def.id === 't72' ? 1.12 : 1.62), .42, (def.id === 't72' ? .55 : -.6) - i * .13, .05, .05, .24, 'z', D, 0, 8);
  if (X.snork) U.cyl(-.2, .42, -1.32, .1, .1, 1.5, 'x', 0xffffff, 1);
  const up = def.sections[1], top = Math.max(...up.prof.map(p => p[1])), rz = Math.min(...up.prof.map(p => p[0])), hw = up.prof[0][2];
  for (let i = 0; i < 9; i++) H.box(0, top + .015, rz + .55 + i * .13, hw * 1.1, .025, .06, D, 0);
  for (const s of [1, -1]) { H.box(s * hw * .8, top + .02, rz + 1, .06, .05, 1.1, 0xffffff, 1); const f = up.prof[0]; H.cyl(s * hw * .72, f[1] + .02, f[0] - .15, .085, .06, .12, 'z', 0xcfd3c4, 0, 12); }
  H.cyl(-.45, top + .02, up.prof[0][0] - .45, .27, .27, .04, 'y', 0xffffff, 1); if (def.mods.hull[1][1] === 'crew') H.cyl(.45, top + .02, up.prof[0][0] - .45, .27, .27, .04, 'y', 0xffffff, 1);
  if (X.dhatch) H.box(-.42, 1.33, 2.31, .6, .05, .6, 0xffffff, 1, Math.PI / 6);
  if (X.mufflers) for (const s of [1, -1]) { H.cyl(s * .45, 1.55, rz - .16, .11, .11, .75, 'y', 0x4a3324, 0); H.box(s * .85, 1.35, rz - .1, .25, .35, .15, 0xffffff, 1); }
  if (X.drums) for (const s of [1, -1]) if (X.drums === 1) H.cyl(s * 1.36, 1.5, -1.3, .17, .17, 1, 'z', 0xffffff, 1); else H.cyl(s * .55, 1.5, rz - .22, .24, .24, .95, 'x', 0xffffff, 1);
  if (X.links) { const f = def.sections[0].prof; const a = f[def.sections[0].e[0].name === 'Glacis' ? 1 : 0], b = f[def.sections[0].e[0].name === 'Glacis' ? 2 : 1], an = Math.atan2(a[0] - b[0], a[1] - b[1]); for (let i = -3; i <= 3; i++) H.box(i * .2, (a[1] + b[1]) / 2 + .05, (a[0] + b[0]) / 2 + .06, .17, .3, .06, 0x3b3933, 0, an); }
  for (const s of [1, -1]) { H.cyl(s * .6, .72, def.sections[0].prof.reduce((m, p) => Math.max(m, p[0]), 0) - .1, .05, .05, .1, 'x', D, 0); }
  for (const p of ['hull', 'turret']) def.mods[p].forEach(m => t.moduleBox(t.parts[p], m));
  t.finish(paintMaterial(def.paint));
  if (def.era) addEra(t, def);
  return t;
}
function addEra(t, def) {
  const sets = { hull: [], turret: [] }, put = (part, pos, n, up, s) => {
    const z = n.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x), m = new T.Matrix4().makeBasis(x, y, z).setPosition(pos.clone().addScaledVector(z, s[2] / 2 + .015));
    const b = { part: t.parts[part], m, inv: m.clone().invert(), half: V(s[0] / 2, s[1] / 2, s[2] / 2), n: z, pos: pos.clone(), i: sets[part].length, set: part, s, ...def.era }; sets[part].push(b); t.bricks.push(b);
  }, e = def.era, gl = e.glacis, dir = V(0, gl.y1 - gl.y0, gl.z1 - gl.z0), gn = V(0, -dir.z, dir.y);
  for (let r = 0; r < gl.rows; r++) for (let i = 0; i < gl.x[2]; i++) { const f = (r + .5) / gl.rows; put('hull', V(gl.x[0] + (gl.x[1] - gl.x[0]) * i / (gl.x[2] - 1), gl.y0 + dir.y * f, gl.z0 + dir.z * f), gn, V(0, 1, 0), [.31, .2, .07]); }
  for (const s of [1, -1]) {
    for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const a = .3 + i * .19, R = 1.44; put('turret', V(s * Math.sin(a) * R * .98, .12 + r * .24, Math.cos(a) * R * 1.05), V(s * Math.sin(a), .12, Math.cos(a)), V(0, 1, 0), [.27, .21, .07]); }
    for (let i = 0; i < 12; i++) for (let r = 0; r < 2; r++) put('hull', V(s * (def.track.xo + .08), 1.09 - r * .24, 2.6 - i * .33), V(s, 0, 0), V(0, 1, 0), [.31, .21, .07]);
  }
  t.brickMesh = ['hull', 'turret'].map(p => {
    const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x5d6745, roughness: .85 }), sets[p].length); m.castShadow = m.receiveShadow = true;
    sets[p].forEach((b, i) => { m.setMatrixAt(i, b.m.clone().scale(V(...b.s))); m.setColorAt(i, new T.Color().setScalar(.85 + Math.random() * .3)); b.mesh = m; }); m.frustumCulled = false; t.parts[p].g.add(m); return m;
  });
}
export function buildPlate(mm, slope) {
  const t = new Target(); t.kind = 'plate'; t.name = `${mm} mm RHA plate`; t.mm = mm; t.slope = slope; t.mass = 1e6; t.vol = 1e4;
  const p = t.part('plate', t.root, V(0, 1.35, 0)), S = 1.25, d = mm / 1000, z = d / 2; p.g.rotation.x = -slope * Math.PI / 180;
  const q = zz => [V(-S, -S, zz), V(S, -S, zz), V(S, S, zz), V(-S, S, zz)], sp = { name: `RHA plate ${mm} mm`, ke: mm, ce: mm, comp: false, oneSided: true, depth: d };
  for (const zz of [z, -z]) { const c = q(zz); t.plate(p, sp, [[c[0], c[1], c[2]], [c[0], c[2], c[3]]], 0, V(0, 0, 0)); }
  p.geo.box(0, 0, 0, S * 2, S * 2, d, 0x7c8084, 0);
  const g = new T.Group(); for (const s of [-1, 1]) { const b = new T.Mesh(new T.BoxGeometry(.16, .3, 2.2 + d), new T.MeshStandardMaterial({ color: 0x4b4036, roughness: 1 })); b.position.set(s * .9, .15, 0); b.castShadow = b.receiveShadow = true; g.add(b); } t.root.add(g);
  t.finish(paintMaterial([0x93979a, 0x8b8f93, 0x93979a])); p.mesh.material.roughness = .6; return t;
}
