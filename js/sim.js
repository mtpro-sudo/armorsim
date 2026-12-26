// World simulation: projectile flight, armour events, damage model and rigid bodies.
import * as T from '../vendor/three.module.min.js';
import * as C from '../vendor/cannon-es.min.js';
import * as B from './physics.js';
import { buildTank, buildPlate, COM_Y } from './target.js';
import { cone, rndDir } from './fx.js';
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), R = Math.random, rr = (a, b) => a + R() * (b - a), UP = V(0, 1, 0);
const COPPER = [1, .55, .25], STEEL = [1, .72, .38], DU = [1, .92, .7];

export class Sim {
  constructor(scene, fx, snd) {
    Object.assign(this, { scene, fx, snd, ents: [], shots: [], timers: [], time: 0, acc: 0, mode: 0, room: null, walls: [], debris: [], onReport() { }, onImpact() { }, onCrew() { }, onJolt() { } });
    const w = this.world = new C.World({ gravity: new C.Vec3(0, -B.G, 0), allowSleep: true }); w.broadphase = new C.SAPBroadphase(w); w.defaultContactMaterial.friction = .75; w.defaultContactMaterial.restitution = .04; w.defaultContactMaterial.contactEquationStiffness = 5e8; w.solver.iterations = 12;
    const g = new C.Body({ mass: 0, shape: new C.Plane() }); g.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(g);
    this.lineMat = new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: .9 }); this.paths = [];
  }
  setRoom(room) { // invisible planes keep wrecks off the hangar walls and props
    this.room = room; this.walls.forEach(b => this.world.removeBody(b)); this.walls = []; if (!room) return; const add = (x, y, z, rx, ry) => { const b = new C.Body({ mass: 0, shape: new C.Plane() }); b.position.set(x, y, z); b.quaternion.setFromEuler(rx, ry, 0); this.world.addBody(b); this.walls.push(b); };
    add(-20.2, 0, 0, 0, Math.PI / 2); add(20.2, 0, 0, 0, -Math.PI / 2); add(0, 0, -30.6, 0, 0); add(0, 0, 78, 0, Math.PI); add(0, 12.6, 0, Math.PI / 2, 0);
  }
  roomHit(p, d, len) { // first wall, roof or door frame along a ray that starts indoors
    const r = this.room; if (!r || Math.abs(p.x) >= r.x || Math.abs(p.z) >= r.z) return null; let t = len, n = null, name = 'Hangar wall';
    if (d.x) { const q = (Math.sign(d.x) * r.x - p.x) / d.x; if (q < t) { t = q; n = V(-Math.sign(d.x), 0, 0); } } if (d.z) { const q = (Math.sign(d.z) * r.z - p.z) / d.z; if (q < t && !(d.z > 0 && Math.abs(p.x + d.x * q) < r.door && p.y + d.y * q < r.doorH)) { t = q; n = V(0, 0, -Math.sign(d.z)); } else if (q < t) return null; }
    if (d.y > 0 && p.y + d.y * t > r.roof(p.x + d.x * t)) { let a = 0, b = t; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; p.y + d.y * m > r.roof(p.x + d.x * m) ? b = m : a = m; } t = b; n = V(0, -1, 0); name = 'Hangar roof'; } return n && { t, n, name };
  }
  after(t, f) { this.timers.push({ t: this.time + t, f }); }
  // ---------- entities
  freeSpot(x, z) { for (let i = 0; i < 80; i++) { const a = i * 2.4, r = 2.6 * Math.sqrt(i), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (this.ents.every(e => { const q = e.kind === 'plate' ? e.root.position : e.body.position; return Math.hypot(q.x - px, q.z - pz) > (e.kind === 'plate' ? 4.6 : 6.4); })) return [px, pz]; } return [x + rr(-20, 20), z + rr(-20, 20)]; }
  addTank(def, x, z, yaw = 0, drop = 1.2) {
    const e = buildTank(def), up = def.sections[1].prof, top = Math.max(...up.map(p => p[1])), z0 = Math.min(...up.map(p => p[0])), z1 = def.track.front[0] + def.track.front[2], hw = def.track.xo;
    const b = e.body = new C.Body({ mass: e.mass, angularDamping: .25, linearDamping: .05, sleepSpeedLimit: .12, sleepTimeLimit: .5 });
    b.addShape(new C.Box(new C.Vec3(hw, top / 2, (z1 - z0) / 2)), new C.Vec3(0, top / 2 - COM_Y, (z1 + z0) / 2));
    const tr = def.sections.find(s => s.part === 'turret').rings, h = tr[tr.length - 1][0], pts = tr.flatMap(r => r[1]), tw = Math.max(...pts.map(p => p[0])), tf = Math.max(...pts.map(p => p[1])), tb = Math.min(...pts.map(p => p[1]));
    e.tShape = new C.Box(new C.Vec3(tw, h / 2, (tf - tb) / 2)); e.tOff = new C.Vec3(0, h / 2, (tf + tb) / 2); b.addShape(e.tShape, new C.Vec3(0, def.ring[1] + h / 2 - COM_Y, def.ring[2] + (tf + tb) / 2));
    b.position.set(x, COM_Y + drop, z); b.quaternion.setFromEuler(0, yaw, 0); this.world.addBody(b); return this.addEnt(e);
  }
  addPlate(mm, slope, x, z, yaw = 0) { const e = buildPlate(mm, slope); e.root.position.set(x, 0, z); e.root.rotation.y = yaw; const b = e.body = new C.Body({ mass: 0, shape: new C.Box(new C.Vec3(1.25, 1.3, .15 + mm / 2000)) }); b.position.set(x, 1.3, z); b.quaternion.setFromEuler(0, yaw, 0); this.world.addBody(b); return this.addEnt(e); }
  addEnt(e) { this.scene.add(e.root); this.ents.push(e); e.view(this.mode); this.place(e); e.sync(); return e; }
  place(e) { if (e.kind === 'plate') return; e.root.position.copy(e.body.interpolatedPosition.lengthSquared() ? e.body.interpolatedPosition : e.body.position); e.root.quaternion.copy(e.body.interpolatedPosition.lengthSquared() ? e.body.interpolatedQuaternion : e.body.quaternion); if (e.popped) { e.parts.turret.g.position.copy(e.popped.interpolatedPosition); e.parts.turret.g.quaternion.copy(e.popped.interpolatedQuaternion); } }
  moveEnt(e, x, z, yaw) {
    const b = e.body; if (e.kind === 'plate') { if (x != null) { e.root.position.x = x; e.root.position.z = z; b.position.x = x; b.position.z = z; } if (yaw != null) { e.root.rotation.y = yaw; b.quaternion.setFromEuler(0, yaw, 0); } e.sync(); return; }
    b.wakeUp(); if (x != null) { b.position.x = x; b.position.z = z; b.velocity.x = b.velocity.z = 0; } if (yaw != null) { b.quaternion.setFromEuler(0, yaw, 0); b.position.y = Math.max(b.position.y, COM_Y + .02); b.angularVelocity.set(0, 0, 0); } b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.previousQuaternion.copy(b.quaternion);
  }
  yawOf(e) { const f = V(0, 0, 1).applyQuaternion(e.root.quaternion); return Math.atan2(f.x, f.z); }
  remove(e) {
    this.ents = this.ents.filter(x => x !== e); e.dead = true; this.world.removeBody(e.body); if (e.popped) { this.world.removeBody(e.popped); e.parts.turret.g.removeFromParent(); } e.root.removeFromParent();
    const free = o => o.traverse(m => { if (m.geometry && m.geometry !== this.fx.dg) m.geometry.dispose(); }); free(e.root); e.parts.turret && free(e.parts.turret.g); e.dispose(); this.fx.decals = this.fx.decals.filter(d => { let p = d; while (p.parent) p = p.parent; return p === this.scene; });
  }
  repair(e) { if (e.kind === 'plate') { const { x, z } = e.root.position, y = e.root.rotation.y; this.remove(e); return this.addPlate(e.mm, e.slope, x, z, y); } const { x, z } = e.body.position, y = this.yawOf(e), t = e.turretYaw || 0; this.remove(e); const n = this.addTank(e.def, x, z, y, .05); this.setTurret(n, t); e.next = n; return n; }
  setTurret(e, a) { if (e.popped || e.kind === 'plate') return; e.turretYaw = a; e.parts.turret.g.rotation.y = a; e.sync(); }
  setGun(e, a) { if (e.popped || !e.parts.gun) return; e.elev = Math.min(.3, Math.max(-.12, a)); e.parts.gun.g.rotation.x = -e.elev; }
  setView(mode) { this.mode = mode; this.ents.forEach(e => e.view(mode)); this.paths.forEach(l => l.visible = mode === 1 || mode === 2); }
  traceAll(o, d, max) { return this.ents.flatMap(e => e.trace(o, d, max)).sort((a, b) => a.t - b.t); }
  // ---------- shooting
  fire(a, o, d, v, frozen, goal) {
    const s = { a, p: o.clone(), v: d.clone().multiplyScalar(v), v0: v, frac: 1, live: true, frozen, dist: 0, travel: 0, rep: { ammo: a, events: [], mods: [], out: '', v }, path: [o.clone(), o.clone()], mods: new Set(), last: null, age: 0, goal: a.guided ? goal : null };
    s.mesh = shellMesh(a); this.scene.add(s.mesh); this.pose(s); this.shots.push(s); if (this.shots.length > 70) this.kill(this.shots.find(x => !x.frozen) || this.shots[0]); if (!frozen) this.launch(s); return s;
  }
  launch(s) { s.frozen = false; this.snd.shot(s.a.cal); const d = s.v.clone().normalize(), k = Math.min(2, s.a.cal / 90); for (let i = 0; i < 6 + k * 10; i++) this.fx.puff(s.p, cone(d, .5).multiplyScalar(rr(2, 14) * (.4 + k)), rr(.1, .7), .04 + .15 * k, .2 + .9 * k, i % 3 ? [.7, .68, .63] : [1, .7, .3], i % 3 ? .3 : .8, { add: i % 3 === 0, drag: 5, rt: 1 }); if (!s.a.rod && s.a.cal > 200) this.fx.shake = Math.min(1.6, s.a.cal / 600); if (s.a.rod) this.petals(s); }
  steer(s, h) { // guided missiles: fly to the aim point, or climb and dive on the roof
    const v = s.v.length(), flat = s.goal.clone().sub(s.p).setY(0).normalize(); let to = s.goal; if (s.a.top && !s.dive) { s.loft ??= Math.min(this.room ? 9.5 : 24, Math.max(4.5, s.goal.distanceTo(s.p) * .55)); const w = s.goal.clone().add(V(0, s.loft, 0)).addScaledVector(flat, -s.loft * .3), r = w.clone().sub(s.p); if (r.length() < Math.max(1.2, v * .01) || r.dot(flat) < 0) s.dive = 1; else to = w; }
    const r = to.clone().sub(s.p), l = r.length(); if (l < .7) return; s.v.normalize().lerp(r.divideScalar(l), 1 - Math.exp(-h * v * (s.dive ? .55 : .22))).setLength(v);
  }
  petals(s) { // discarding sabot: three petals peel away from the dart
    const d = s.v.clone().normalize(), c = s.a.cal / 1000, L = Math.min(.42, s.a.rod.L / 1000 * .55), mat = this.petM ||= new T.MeshStandardMaterial({ color: 0x3f4a52, metalness: .5, roughness: .5, side: T.DoubleSide }), stop = this.traceAll(s.p, d, 60).find(h => !h.mod)?.t ?? 60, x = V(0, 1, 0).cross(d).normalize(), y = d.clone().cross(x);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + R(), m = new T.Mesh(new T.CylinderGeometry(c * .22, c * .5, L, 8, 1, true, 0, 2), mat), o = x.clone().multiplyScalar(Math.sin(a)).addScaledVector(y, Math.cos(a)); m.position.copy(s.p).addScaledVector(o, c * .3); m.quaternion.setFromUnitVectors(UP, d); m.castShadow = true; this.scene.add(m); this.debris.push({ m, v: d.clone().multiplyScalar(s.v0 * .62).addScaledVector(o, rr(30, 55)), w: V(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(26), t: 4, left: stop, own: 1 }); }
  }
  moveDebris(dt) { this.debris = this.debris.filter(q => { q.t -= dt; const l = q.v.length() * dt; if (q.left > 0 && (q.left -= l) <= 0) q.v.multiplyScalar(-.06).add(V(0, 2, 0)); q.m.position.addScaledVector(q.v, dt); q.v.y -= B.G * dt; q.v.multiplyScalar(Math.exp(-dt * .8)); if (q.m.position.y < .05) { q.m.position.y = .05; q.v.y = Math.abs(q.v.y) * .3; q.v.x *= .6; q.v.z *= .6; q.w.multiplyScalar(.5); } const a = q.w.length() * dt; if (a > 1e-5) q.m.rotateOnWorldAxis(q.w.clone().normalize(), Math.min(a, .6)); if (q.t > 0 && q.m.position.lengthSq() < 9e4) return true; q.m.removeFromParent(); q.m.geometry.dispose(); return false; }); }
  pose(s) { s.mesh.position.copy(s.p); s.mesh.quaternion.setFromUnitVectors(V(0, 0, 1), s.v.clone().normalize()); }
  kill(s, out) { if (!s.live) return; s.live = false; const rc = s.rep.rec; if (rc) rc.pts.push(s.p.clone().applyMatrix4(rc.inv)); if (out && !s.rep.out) s.rep.out = out; s.path.push(s.p.clone()); s.mesh.removeFromParent(); s.trail?.removeFromParent(); this.shots = this.shots.filter(x => x !== s); this.drawPath(s.path); this.report(s); }
  report(s) { if (s.rep.events.length) this.onReport(s.rep); }
  drawPath(pts, col = [1, .95, .2]) { if (pts.length < 2) return; const g = new T.BufferGeometry().setFromPoints(pts); g.setAttribute('color', new T.Float32BufferAttribute(pts.flatMap(() => col), 3)); const l = new T.Line(g, this.lineMat); l.visible = this.mode === 1 || this.mode === 2; l.renderOrder = 9; l.frustumCulled = false; this.scene.add(l); this.paths.push(l); if (this.paths.length > 260) { const o = this.paths.shift(); o.removeFromParent(); o.geometry.dispose(); } }
  impulse(e, part, p, J) { if (!e.body || e.kind === 'plate') return; this.onJolt(e, J.length() / e.mass); const b = part?.name === 'turret' && e.popped ? e.popped : e.body; b.wakeUp(); b.applyImpulse(new C.Vec3(J.x, J.y, J.z), new C.Vec3(p.x - b.position.x, p.y - b.position.y, p.z - b.position.z)); }
  flight(s, dt) {
    s.age += dt; if (s.age > 12 || s.p.lengthSq() > 9e6) return this.kill(s, 'Lost downrange');
    let left = dt, guard = 0;
    while (left > 1e-12 && s.live && guard++ < 60) {
      if (s.goal && !s.jet) this.steer(s, Math.min(left, .004)); const v = s.v.length(); if (v < 12) { if (s.fuze && !s.jet) return this.burst(s); return this.kill(s, s.rep.out || 'Stopped'); } const d = s.v.clone().divideScalar(v); let h = Math.min(left, .004, 4 / v);
      if (s.fuze) h = Math.min(h, Math.max(1e-7, s.fuze - s.age)); const len = v * h; let hit = null;
      for (const e of this.ents) for (const x of e.trace(s.p, d, len)) {
        if (x.mod ? s.mods.has(x.mod) : x.t < .015 && s.last === (x.plate || x.brick)) continue;
        if (!hit || x.t < hit.t) hit = x; break;
      }
      const gt = d.y < 0 ? s.p.y / -d.y : Infinity;
      const wall = this.roomHit(s.p, d, Math.min(len, gt, hit?.t ?? 1e9)); if (wall) { s.p.addScaledVector(d, wall.t); s.path.push(s.p.clone()); this.hitWall(s, wall, d, v); continue; }
      if (gt <= len && (!hit || gt < hit.t)) { s.p.addScaledVector(d, gt); s.p.y = .01; left -= gt / v; this.hitGround(s, d, v); continue; }
      if (hit) { s.p.addScaledVector(d, hit.t); s.travel += hit.t; left -= hit.t / v; if (hit.mod) s.mods.add(hit.mod); else s.last = hit.plate || hit.brick; s.path.push(s.p.clone()); hit.brick ? this.hitBrick(s, hit, d, v) : hit.plate ? this.hitPlate(s, hit, d, v) : this.hitMod(s, hit, d, v); continue; }
      s.p.addScaledVector(d, len); s.travel += len; left -= h;
      if (s.jet) { s.pen *= Math.exp(-len / (s.a.cal / 1000 * 22)); if (s.pen < 8) return this.kill(s); }
      else if (!s.goal) { s.v.addScaledVector(d, -B.dragDecel(s.a, v) * h); s.v.y -= B.G * h; }
      if (s.fuze && s.age >= s.fuze - 1e-7) return this.burst(s);
      if (!s.jet && s.a.rocket) this.fx.puff(s.p, rndDir().multiplyScalar(1.5), .7, .1, .7, [.75, .73, .7], .25);
    }
  }
  hitWall(s, w, d, v) {
    const a = s.a; this.onImpact(s); if (s.jet) return this.kill(s); s.p.addScaledVector(w.n, .03); s.rep.events.push({ plate: w.name, verdict: B.isCE(a) ? 'Detonated' : 'Hit', angle: 0 }); this.snd.clang(a.cal); this.fx.sparks(s.p, w.n, 12 + Math.min(40, a.cal / 5), 60, .9);
    for (let i = 0; i < 6 + Math.min(20, a.cal / 10); i++) this.fx.puff(s.p, cone(w.n, .8).multiplyScalar(rr(1, 8)), rr(.5, 1.6), a.cal / 900, .2 + a.cal / 150, [.42, .41, .38], .5, { drag: 2, g: 1 }); if (w.n.y === 0) this.fx.decal(a.cal > 60 ? 'scorch' : 'hole', this.scene, s.p.clone().addScaledVector(w.n, .02), w.n, Math.min(6, .06 + a.cal / 160));
    const p = s.p.clone(); this.kill(s, `Hit the ${w.name.toLowerCase()}`); if (a.tnt && (B.isCE(a) || v > 100)) this.explode(p, a.tnt);
  }
  /** Very large shells sweep a corridor as wide as themselves instead of a thin line. */
  sweep(s, h, d) {
    const r = s.a.cal / 2000; for (const m of h.ent.modules) { if (m.type === 'track' || !m.x && m.x !== 0) continue; const o = s.p.clone().applyMatrix4(m.part.inv), l = d.clone().transformDirection(m.part.inv), c = V(m.x, m.y, m.z), t = Math.max(0, c.clone().sub(o).dot(l)), q = o.addScaledVector(l, t).sub(c); if (Math.max(Math.abs(q.x) - m.sx / 2, Math.abs(q.y) - m.sy / 2, Math.abs(q.z) - m.sz / 2) < r) this.after(t / Math.max(50, s.v.length()), () => this.damage(h.ent, m, 2000, { rep: s.rep }, false)); }
    if (s.a.cal >= 380) this.after(.012, () => this.detonate(h.ent, 6 + s.a.cal / 60, `Torn apart by the ${s.a.cal} mm shell`));
  }
  record(s, ent) { // keep the shot in hull coordinates for the X-ray replay
    if (s.rep.rec || ent.kind !== 'tank') return; const inv = ent.parts.hull.inv.clone(), d = s.v.clone().normalize(); s.rep.rec = { ent, inv, pts: [s.p.clone().addScaledVector(d, -7).applyMatrix4(inv), s.p.clone().applyMatrix4(inv)], frags: [], hits: [], hp: ent.modules.map(m => m.hp), a: s.a, dir: d.transformDirection(inv) };
  }
  hitGround(s, d, v) {
    const a = s.a; this.onImpact(s); if (s.jet) return this.kill(s);
    if (B.isCE(a)) { s.rep.events.push({ plate: 'Ground', verdict: 'Detonated', angle: 0 }); this.kill(s, 'Hit the ground'); return this.explode(s.p, a.tnt); }
    s.rep.events.push({ plate: 'Ground', verdict: 'Hit', angle: 0 }); s.rep.out ||= 'Hit the ground'; const sin = -d.y; for (let i = 0; i < 8 + Math.min(20, a.cal / 8); i++) this.fx.puff(s.p, cone(UP, .7).multiplyScalar(rr(1, 6) * (.4 + a.cal / 90)), rr(.5, 1.5), a.cal / 900, .15 + a.cal / 160, [.5, .42, .3], .6, { drag: 2, g: 3 });
    this.fx.decal('scorch', this.scene, V(s.p.x, 0, s.p.z), UP, Math.min(3, .12 + a.cal / 110));
    if (sin < .22 && v > 60 && R() < .8) { s.v.y = Math.abs(s.v.y) * .55; s.v.multiplyScalar(.7); s.p.y = .02; s.path.push(s.p.clone()); this.snd.whine(); return; }
    if (a.tnt && v > 100) { this.kill(s, 'Hit the ground'); return this.explode(s.p, a.tnt); } this.kill(s, s.rep.out || 'Buried in the ground');
  }
  hitBrick(s, h, d, v) {
    const b = h.brick, a = s.a; this.record(s, h.ent); this.onImpact(s); if (a.cal < 20 && !s.jet) { if (v < 900 || a.cal < 12) { this.fx.sparks(s.p, h.n.clone().transformDirection(h.part.g.matrixWorld), 6, 12, .8); s.v.multiplyScalar(.7); return; } }
    this.popBrick(b, h.ent);
    s.rep.events.push({ plate: 'Reactive brick (Kontakt-1)', verdict: 'ERA fired', angle: Math.acos(h.cos) * 57.3, era: 1 });
    if (s.jet) { s.pen = s.tandem ? s.pen : Math.max(20, s.pen - b.ce); s.tandem = 0; return; }
    if (a.type === 'HEAT') return this.jet(s, h, d, a.tandem ? 0 : b.ce);
    if (B.isCE(a)) return this.contactHE(s, h, d, null); s.v.multiplyScalar(.985);
  }
  popBrick(b, e) { if (b.gone) return; b.gone = true; b.mesh.setMatrixAt(b.i, new T.Matrix4().makeScale(0, 0, 0)); b.mesh.instanceMatrix.needsUpdate = true; const p = b.pos.clone().applyMatrix4(b.part.g.matrixWorld); this.fx.explosion(p, .06); this.snd.boom(.1); const n = b.n.clone().transformDirection(b.part.g.matrixWorld); this.fx.sparks(p, n, 8, 60, .7); this.fx.decal('scorch', b.part.g, b.pos, b.n, .42); }
  hitPlate(s, h, d, v) {
    const { plate: pl, part, ent } = h, a = s.a, fx = this.fx, wn = h.n.clone().transformDirection(part.g.matrixWorld); if (wn.dot(d) > 0) wn.negate(); // faces shooter
    const lp = s.p.clone().applyMatrix4(part.inv), ln = wn.clone().transformDirection(part.inv), k = Math.min(1, a.cal / 120); h.lp = lp; const J = s.v.clone().multiplyScalar(s.jet ? 0 : a.mass); s.rep.ent ||= ent; if (!pl.track || s.rep.rec) this.record(s, ent); if (s.rep.rec?.ent === ent) s.rep.rec.pts.push(s.p.clone().applyMatrix4(s.rep.rec.inv));
    const mark = (kind, size, n = ln, at = lp) => fx.decal(kind, part.g, at, n, Math.max(.05, size), kind === 'scrape' ? d.clone().transformDirection(part.inv) : null);
    if (!s.jet && h.inward !== false) this.onImpact(s);
    if (s.jet) {
      const need = pl.comp ? pl.ce * Math.min(3, Math.max(.6, pl.cos0 / Math.max(h.cos, .05))) : pl.ce / Math.max(h.cos, .05), ok = s.pen > need, ev = { plate: pl.name, T: pl.ce, comp: pl.comp, need, pen: s.pen, angle: Math.acos(h.cos) * 57.3, verdict: ok ? 'Penetrated' : 'Stopped' }; s.rep.events.push(ev);
      fx.sparks(s.p, wn, 14, 60, .8, COPPER); mark(ok ? 'hole' : 'dent', ok ? .1 : .12); if (!ok) return this.kill(s, `Jet stopped by ${pl.name.toLowerCase()}`);
      s.pen -= need; if (h.inward && need > 12) this.spall(s, h, d, 900, 14, .3); if (pl.track) this.damage(ent, ent.modules.find(m => m.type === 'track' && m.side === pl.track), 30, s); this.exitMark(h, d, .1); return;
    }
    const st = B.strike(a, pl, v, h.cos, s.frac), ev = { plate: pl.name, T: a.type === 'HEAT' ? pl.ce : pl.ke, comp: pl.comp, need: st.need, pen: st.pen, angle: st.angle, v, vr: st.vr, verdict: '' }; s.rep.events.push(ev);
    const trk = pl.track && ent.modules.find(m => m.type === 'track' && m.side === pl.track);
    if (st.result === 'ricochet') {
      ev.verdict = 'Ricochet'; const n = s.v.dot(wn), t = s.v.clone().addScaledVector(wn, -n); s.v.copy(t.multiplyScalar(.82)).addScaledVector(wn, Math.abs(n) * .32).addScaledVector(rndDir(), v * .015); s.p.addScaledVector(wn, .012); s.fuze = 0; s.path.push(s.p.clone());
      if (a.rod) s.frac *= .5; fx.sparks(s.p, s.v.clone().normalize(), 14 + 26 * k, 90, .35); mark('scrape', a.d / 1000 * 4); this.snd.clang(a.cal); this.snd.whine(); this.impulse(ent, part, s.p, J.sub(s.v.clone().multiplyScalar(a.mass))); s.rep.out ||= `Bounced off ${pl.name.toLowerCase()}`; this.report(s); return;
    }
    if (a.type === 'HEAT') { ev.verdict = 'Fuzed'; s.rep.events.pop(); return this.jet(s, h, d, 0); }
    if (B.isCE(a)) return this.contactHE(s, h, d, st, ev);
    this.snd.clang(a.cal);
    if (st.result === 'stop') {
      ev.verdict = 'Stopped'; fx.sparks(s.p, wn, 10 + 40 * k, 40 + 80 * k, .9); fx.flash(s.p, 12 * k + 1); mark('dent', a.d / 1000 * 2.6); this.impulse(ent, part, s.p, J);
      if (a.cal > 20) for (let i = 0; i < 6; i++) fx.puff(s.p, cone(wn, .9).multiplyScalar(rr(1, 5)), .6, .1 * k, .8 * k, [.45, .42, .38], .35);
      if (trk && a.cal > 25) this.damage(ent, trk, 40, s);
      if (st.pen > st.need * .88 && a.cal > 40 && h.inward) { ev.verdict = 'Stopped, back face spalled'; this.spall(s, h, d, 200, 6, .5); }
      const w = a.tnt; this.kill(s, `Stopped by ${pl.name.toLowerCase()}`); if (w && a.type === 'APHE') this.explode(s.p.clone().addScaledVector(wn, .05), w, { quiet: a.cal < 100 }); return;
    }
    ev.verdict = 'Penetrated'; s.v.setLength(Math.max(20, st.vr)); if (a.rod) s.frac = st.frac; else { const dv = s.v.clone().addScaledVector(wn, -v * .06 * (1 - st.vr / v)); s.v.copy(dv); }
    this.impulse(ent, part, s.p, J.sub(s.v.clone().multiplyScalar(a.mass * (a.rod ? st.frac : 1)))); mark('hole', a.d / 1000 * 2.9); this.exitMark(h, d, a.d / 1000 * 3.6); fx.sparks(s.p, wn, 8 + 30 * k, 50 + 90 * k, .8, a.pyro ? DU : STEEL); fx.flash(s.p, 25 * k + 1);
    if (trk) this.damage(ent, trk, 80, s); if (a.type === 'APHE' && !s.fuze && st.need > a.arm) s.fuze = s.age + a.delay * rr(.8, 1.2);
    if (h.inward && st.need > 6) this.spall(s, h, d, Math.min(900, 180 + st.vr * .55), Math.min(44, 4 + a.d * .28 + (a.rod ? 16 : 0)), .42, a.pyro);
    if (h.inward && a.cal >= 200 && ent.kind === 'tank' && !pl.track && !s.swept) { s.swept = 1; this.sweep(s, h, d); }
    if (!h.inward && ent.kind === 'tank') s.rep.over = true; if (ent.kind === 'plate' && !s.rep.out) s.rep.out = `Went through ${ent.mm} mm plate`;
  }
  exitMark(h, d, size) { // far face of a test plate
    const pl = h.plate; if (!pl.oneSided) return;
    const ld = d.clone().transformDirection(h.part.inv);
    this.fx.decal('hole', h.part.g, h.lp.clone().addScaledVector(ld, pl.depth / Math.max(.15, h.cos)), h.n.clone().negate(), Math.max(.05, size));
  }
  hitMod(s, h, d, v) {
    const m = h.mod, a = s.a, stop = { engine: 45, trans: 45, gun: 70, ammo: 10, fuel: 5, crew: 0 }[m.type] || 0; if (m.name === 'Gun barrel') { this.snd.clang(60); this.fx.sparks(s.p, d.clone().negate(), 20, 60, .9); }
    if (s.jet) { this.damage(h.ent, m, s.pen * 1.2, s, true); s.pen -= stop; if (s.pen < 8) this.kill(s); return; }
    const E = .5 * a.mass * (a.rod ? s.frac : 1) * v * v / 1000; this.damage(h.ent, m, Math.min(E * .6, 900), s, true);
    if (stop) { const pen = B.penetration(a, v) * (a.rod ? s.frac : 1); if (pen <= stop) { this.impulse(h.ent, h.part, s.p, s.v.clone().multiplyScalar(a.mass)); s.v.setLength(1e-3); if (B.isCE(a)) { s.rep.events.push({ plate: m.name, verdict: 'Detonated', angle: 0 }); this.kill(s); return this.explode(s.p, a.tnt); } if (!s.fuze) this.kill(s, s.rep.out || `Lodged in ${m.name.toLowerCase()}`); return; } if (a.rod) s.frac *= 1 - stop / pen; else s.v.multiplyScalar(Math.sqrt(1 - Math.pow(stop / pen, 1.4))); }
  }
  jet(s, h, d, lose) {
    const a = s.a, w = a.tnt, p = s.p.clone(); this.impulse(h.ent, h.part, p, s.v.clone().multiplyScalar(a.mass)); s.jet = true; s.tandem = a.tandem; s.pen = Math.max(20, a.pen - lose); s.v.copy(d).multiplyScalar(6500); s.mesh.removeFromParent(); s.mesh = new T.Mesh(new T.CylinderGeometry(.012, .02, .5, 6).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffb070 })); this.scene.add(s.mesh); s.last = null; s.p.addScaledVector(d, -.02); s.fuze = 0;
    this.explode(p.addScaledVector(d, -a.cal / 700), w, { ent: h.ent, noBreach: true });
  }
  contactHE(s, h, d, st, ev) {
    const a = s.a, p = s.p.clone(), pl = h.plate; this.impulse(h.ent, h.part, p, s.v.clone().multiplyScalar(a.mass));
    if (pl) { const ok = st.pen > pl.ke && (a.type !== 'HESH' || !pl.comp); ev.need = pl.ke; ev.verdict = ok ? (a.type === 'HESH' ? 'Scabbed inside' : 'Blast breached') : a.type === 'HESH' && pl.comp ? 'Shock absorbed' : 'Held'; this.fx.decal(ok && a.type === 'HE' ? 'hole' : 'scorch', h.part.g, p.clone().applyMatrix4(h.part.inv), h.n, a.cal / 1000 * (ok && a.type === 'HE' ? 2.2 : 4));
      if (ok && h.inward) this.spall(s, h, d, a.type === 'HESH' ? 420 : 300, Math.min(44, 10 + a.cal / 6), .8, 0, a.type === 'HESH' ? .12 : .06); if (ok && a.tnt > 3 && h.ent.vol < 40 && !pl.track && pl.ke > 15 && a.type === 'HE') this.overpressure(h.ent, a.tnt * .25, s.rep); }
    this.kill(s, pl ? `${ev.verdict}: ${pl.name.toLowerCase()}` : ''); this.explode(p.addScaledVector(d, -.12), a.tnt, { shot: s.rep, skip: pl });
  }
  burst(s) { const p = s.p.clone(), w = s.a.tnt; let e = null; for (const x of this.ents) if (x.kind === 'tank') { const lp = p.clone().applyMatrix4(x.parts.hull.inv), f = x.def.track.front[0]; if (Math.abs(lp.x) < x.def.track.xo && Math.abs(lp.z) < f && lp.y > .4 && lp.y < x.def.ring[1] + 1) e = x; }
    s.rep.events.push({ plate: e ? 'Inside ' + e.name : 'Behind the target', verdict: `${s.a.tnt} kg TNT burst`, angle: 0, burst: 1 }); if (!e) s.rep.out ||= 'Over-penetrated, burst behind target';
    if (e) { this.impulse(e, e.parts.hull, p, s.v.clone().multiplyScalar(s.a.mass)); for (let i = 0; i < 26 + Math.min(20, w * 8); i++) this.fragment(e, p, rndDir(), rr(600, 1300), rr(.002, .02 + Math.min(.1, w * .02)), s.rep); this.overpressure(e, w, s.rep); this.explode(p, w, { inside: e, shot: s.rep }); } else this.explode(p, w, { shot: s.rep }); this.kill(s); }
  overpressure(e, w, rep) { const q = B.quasiStatic(w, e.vol); if (q > 1.5e5) for (const m of e.modules) if (m.type === 'crew') this.damage(e, m, 10, { rep }); if (q > 1.1e6) this.after(.004, () => this.detonate(e, w * .5, 'Hull burst by internal explosion')); return q; }
  spall(s, h, d, v, n, spread, pyro, mass = .02) { const p = s.p.clone().addScaledVector(d, .02); for (let i = 0; i < n; i++) this.fragment(h.ent, p, cone(d, spread), v * rr(.35, 1), rr(.002, mass) * Math.max(.4, Math.min(3, s.a.d / 70)), s.rep, pyro); for (let i = 0; i < 5; i++) this.fx.puff(p, cone(d, .6).multiplyScalar(rr(3, 15)), .5, .05, .6, [.5, .48, .45], .3, { drag: 4 }); }
  fragment(e, p, d, v, m, rep, pyro) { // traced once, then drawn flying at true speed
    const E = .5 * m * v * v / 1000; let end = 14; for (const h of e.trace(p, d, 14)) { if (h.brick) continue; if (h.t < .03) continue; if (h.plate) { if (h.plate.ke > 2 + E * 1.4) { end = h.t; break; } continue; } const mod = h.mod; if (mod.max0) { this.after(h.t / v, () => this.damage(e, mod, E, { rep }, false, pyro)); end = h.t + .15; break; } }
    const rc = rep?.rec; if (rc && rc.ent === e && rc.frags.length < 160) rc.frags.push([p.clone().applyMatrix4(rc.inv), p.clone().addScaledVector(d, Math.min(end, 5)).applyMatrix4(rc.inv)]);
    this.fx.spark(p, d.clone().multiplyScalar(v), end / v + 1e-4, pyro ? DU : STEEL, { dist: end, g: 0, drag: 0, len: .16 }); this.drawPath([p.clone(), p.clone().addScaledVector(d, Math.min(end, 5))], [1, .35, .1]);
  }
  // ---------- damage
  damage(e, m, kJ, s, primary, pyro) {
    if (!m || e.dead) return; const was = m.hp; m.hp = Math.max(0, m.hp - kJ / m.max0); e.tint(m); m.pulse.value = 1; if (s?.rep?.rec?.ent === e && m.hp < was) s.rep.rec.hits.push([m, m.hp]); if (m.type === 'crew' && m.hp === 0 && was > 0) this.onCrew(e, m);
    if (m.hp < was && s?.rep) { const l = s.rep.mods, x = l.find(q => q.m === m) || (l.push({ m, name: m.name, type: m.type }), l[l.length - 1]); x.dead = m.hp === 0; }
    if (m.hp === 0 && was > 0) {
      if (m.type === 'fuel' && R() < (pyro ? .8 : primary ? .5 : .2)) this.ignite(e); if (m.type === 'engine' && R() < .45) this.ignite(e); if (m.type === 'ammo' && !e.cooking) { const wet = m.tag === 'wet' ? .45 : 1, p = (primary ? .85 : .5) * wet; if (R() < p) this.cookoff(e, m, primary && R() < .45 * wet); }
      if (m.type === 'track') for (let i = 0; i < 12; i++) this.fx.puff(e.center(V()).add(V(0, -.8, 0)), rndDir().multiplyScalar(4), 1, .2, 1, [.5, .42, .3], .4);
    }
    this.status(e); if (s?.rep) { s.rep.ent = e; this.onReport(s.rep, true); }
  }
  status(e) { if (e.kind !== 'tank' || e.state === 'cat') return; const M = e.modules, crew = M.filter(m => m.type === 'crew'), alive = crew.filter(m => m.hp > 0).length, d = t => M.some(m => m.type === t && m.hp === 0); e.crew = [alive, crew.length]; const kia = alive <= 1; if (kia && e.alive) { e.alive = false; } e.state = kia ? 'ko' : e.fire > 0 ? 'fire' : d('gun') && (d('track') || d('engine')) ? 'crip' : d('gun') ? 'gun' : d('track') || d('engine') || d('trans') ? 'mob' : M.some(m => m.hp < 1) ? 'hurt' : 'ok'; }
  ignite(e) { if (e.fire > 0 || e.state === 'cat') return; e.fire = 25; this.status(e); }
  cookoff(e, m, now) {
    e.cooking = true; if (m.tag === 'vent') { e.vent = 6; e.ventPos = V().addVectors(m.min, m.max).multiplyScalar(.5); e.ventPos.y = m.max.y + .2; this.snd.boom(3); e.note = 'Ammunition vented through blow-out panels'; this.after(6.5, () => { e.cooking = false; }); return; }
    if (now) return this.after(.012, () => this.detonate(e, 14, 'Ammunition detonated')); e.vent = 60; e.ventPos = null; this.ignite(e); this.after(rr(1.6, 4.5), () => { if (!e.dead) R() < .75 ? this.detonate(e, 9, 'Ammunition cooked off') : (e.vent = 3, e.modules.forEach(q => q.type === 'crew' && this.damage(e, q, 9)), e.note = 'Ammunition burned out'); });
  }
  detonate(e, w, why) {
    if (e.dead || e.state === 'cat') return; e.modules.forEach(m => { m.hp = 0; e.tint(m); }); e.state = 'cat'; e.alive = false; e.note = why; e.crew = [0, e.modules.filter(m => m.type === 'crew').length]; e.fire = 30; e.vent = 0; e.burnTo = 1;
    const c = e.center(V()), g = e.parts.turret.g; this.fx.explosion(c.clone().add(V(0, .6, 0)), w); this.snd.boom(w * 1.5); this.onReport(null, true); if (e.popped) return;
    // Turret leaves as its own rigid body.
    g.updateMatrixWorld(true); this.scene.attach(g); e.body.removeShape(e.tShape); const mt = e.mass * .2, b = e.popped = new C.Body({ mass: mt, angularDamping: .15, linearDamping: .02, sleepSpeedLimit: .15 }); b.addShape(e.tShape, e.tOff); b.position.copy(g.position); b.quaternion.copy(g.quaternion); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.previousQuaternion.copy(b.quaternion); b.position.y += .05;
    const v = Math.min(17, Math.sqrt(2 * w * 4.6e6 * .02 / mt) + 3) * rr(.8, 1.1); b.velocity.set(e.body.velocity.x + rr(-2, 2), v, e.body.velocity.z + rr(-2, 2)); b.angularVelocity.set(rr(-2.6, 2.6), rr(-1, 1), rr(-2.6, 2.6)); this.world.addBody(b); e.body.wakeUp(); e.body.velocity.y -= v * .05; e.view(); this.onCrew(e, null);
  }
  // ---------- blast
  explode(p, w, o = {}) {
    if (!(w > 0)) return; const ground = p.y < Math.cbrt(w) * .8, r0 = .2 * Math.cbrt(w), P0 = B.blastPen(w); this.fx.explosion(p, w, ground); this.snd.boom(w); if (ground) this.fx.decal('scorch', this.scene, V(p.x, 0, p.z), UP, Math.min(16, 1.2 + Math.cbrt(w) * 2.6)); if (w > 20) navigator.vibrate?.(120);
    for (const e of [...this.ents]) {
      if (e.kind !== 'tank' || (e.center(V()).distanceTo(p) > 9 + r0 * 30)) continue; const c = e.center(V()), dist = Math.max(.6, c.distanceTo(p) - 1.4);
      // Hopkinson-scaled reflected impulse over the exposed area.
      const I = Math.min(4e6, 460 * Math.pow(w, 2 / 3) / dist * 11), dir = o.inside === e ? V(0, .3, 0) : c.clone().sub(p).normalize(); dir.y = Math.max(dir.y, .25); this.impulse(e, e.parts.hull, c, dir.multiplyScalar(I)); if (o.inside === e || o.noBreach && w < 3) continue;
      for (const b of e.bricks) if (!b.gone && b.pos.clone().applyMatrix4(b.part.g.matrixWorld).distanceTo(p) < Math.cbrt(w) * .75) this.popBrick(b, e);
      let n = 0; for (const pl of e.plates) {
        if (pl === o.skip || n > 3) continue; const lp = p.clone().applyMatrix4(pl.part.inv); let best = 1e9, bt; for (const t of pl.tris) { const u = lp.clone().sub(t.m); if (u.dot(t.n) <= 0) continue; const L = Math.max(.02, Math.min(u.length(), t.a.distanceTo(lp), t.b.distanceTo(lp), t.c.distanceTo(lp), Math.abs(u.dot(t.n)) + Math.max(0, u.length() - 1.2))); if (L < best) { best = L; bt = t; } }
        if (!bt) continue; const P = P0 * Math.pow(r0 * 2 / (r0 * 2 + best), 1.4); if (pl.track) { if (P > 24) this.damage(e, e.modules.find(m => m.type === 'track' && m.side === pl.track), P * 2, { rep: o.shot }); continue; }
        if (P > pl.ke && pl.ke > 14) { n++; const wp = bt.m.clone().applyMatrix4(pl.part.g.matrixWorld), nn = bt.n.clone().transformDirection(pl.part.g.matrixWorld).negate(); o.shot?.events.push({ plate: pl.name, verdict: 'Blast breached', T: pl.ke, need: pl.ke, pen: P, angle: 0 }); this.fx.decal('scorch', pl.part.g, bt.m, bt.n, .9); for (let i = 0; i < 12; i++) this.fragment(e, wp.clone().addScaledVector(nn, .03), cone(nn, .8), rr(150, 480), rr(.005, .08), o.shot); if (w > 15) this.overpressure(e, w * .06, o.shot); }
      }
    }
  }
  drive(e, h) { // simple driving model: hold the hull at its commanded speed and turn rate
    const b = e.body, M = e.modules, ok = e.state !== 'cat' && !M.some(m => m.hp === 0 && (m.type === 'engine' || m.type === 'trans' || m.type === 'track')), q = V(0, 1, 0).applyQuaternion(b.quaternion); e.spd ??= 0; const want = ok ? e.ctrl.t * (e.ctrl.t > 0 ? Math.min(12, 520 / (e.def.mass + 10)) : 3) : 0; e.spd += Math.max(-5 * h, Math.min(2.6 * h, want - e.spd)); if (q.y < .8 || b.position.y > COM_Y + .35 || (Math.abs(e.spd) < .02 && !e.ctrl.s)) return;
    const f = V(0, 0, 1).applyQuaternion(b.quaternion); b.wakeUp(); b.velocity.x = f.x * e.spd; b.velocity.z = f.z * e.spd; b.angularVelocity.y = ok ? -e.ctrl.s * (.75 - Math.min(.35, Math.abs(e.spd) * .03)) * (e.spd < -.2 ? -1 : 1) : 0;
  }
  // ---------- step
  update(dt) {
    this.time += dt; if (dt > 0) {
      for (const s of [...this.shots]) if (!s.frozen) this.flight(s, dt); const due = this.timers.filter(t => t.t <= this.time); if (due.length) { this.timers = this.timers.filter(t => t.t > this.time); due.forEach(t => t.f()); }
      this.acc += dt; const h = dt < .002 ? .002 : 1 / 120; let n = 0; if (this.acc > .1) this.acc = .1; while (this.acc >= h && n++ < 12) { for (const e of this.ents) if (e.ctrl) this.drive(e, h); this.world.step(h); this.acc -= h; for (const b of this.world.bodies) if (b.position.y < -3) { b.position.y = 2; b.velocity.set(0, 0, 0); } }
      const u = Math.min(1, this.acc / h); for (const b of this.world.bodies) { b.previousPosition.lerp(b.position, u, b.interpolatedPosition); b.previousQuaternion.slerp(b.quaternion, u, b.interpolatedQuaternion); }
    }
    for (const e of this.ents) {
      if (e.kind === 'plate') { continue; } this.place(e); if (e.recoil > .001) e.recoil *= Math.exp(-dt * 7); const gp = e.parts.gun.g; gp.position.z = e.def.tz[0] - (e.recoil || 0); e.sync(); for (const m of e.modules) if (m.pulse.value > .01) m.pulse.value *= Math.exp(-Math.max(dt, .004) * 5); else m.pulse.value = 0; if (e.mode === 3 || e.inside || e.popped) e.lamps(e.alive && e.state !== 'cat', e.fire > 0); if (!dt) continue; const u = e.mat.userData.u.burn;
      if (e.vent > 0) { e.vent -= dt; const n = Math.min(3, Math.ceil(dt * 90)) * (R() < dt * 90 ? 1 : 0); for (let i = 0; i < n; i++) { const o = e.ventPos ? [e.ventPos] : [V(...e.def.extra.cupola.slice(0, 3)), ...(e.def.extra.hatch || []).map(h => V(h[0], h[1], h[2]))]; for (const q of o) this.fx.puff(q.clone().applyMatrix4(e.parts.turret.g.matrixWorld), V(rr(-1, 1), rr(9, 17), rr(-1, 1)), rr(.3, .6), .3, rr(.8, 1.7), [1, rr(.25, .5), .06], .8, { add: 1, drag: 2 }); } }
      if (e.fire > 0) {
        e.fire -= dt; u.value = Math.min(1, u.value + dt * (e.burnTo ? .5 : .05)); if (R() < dt * 34) { const q = V(rr(-.6, .6), e.def.ring[1] + .1, e.popped ? rr(-.6, .8) : e.def.mods.hull.find(m => m[1] === 'engine')[4] + rr(-.6, .6)).applyMatrix4(e.parts.hull.g.matrixWorld); this.fx.puff(q, V(rr(-.4, .4), rr(1.5, 4), rr(-.4, .4)), rr(.4, .9), .4, 1.2, [1, rr(.2, .4), .04], .75, { add: 1 }); const s = rr(.03, .1); this.fx.puff(q, V(rr(-.2, .9), rr(2, 4), rr(-.3, .3)), rr(2.5, 5), .7, 3.4, [s, s, s], .5, { drag: .5, g: -.4 }); }
        if (e.alive && R() < dt * .12) { const m = e.modules.filter(m => m.type === 'crew' && m.hp > 0); m.length && this.damage(e, m[R() * m.length | 0], 1); } if (!e.cooking && e.state !== 'cat' && R() < dt * .035) { const m = e.modules.find(m => m.type === 'ammo' && m.hp > 0); if (m) { m.hp = 0; this.cookoff(e, m); } } if (e.fire <= 0) this.status(e);
      }
    }
    if (dt) this.moveDebris(dt); for (const s of this.shots) { this.pose(s); if (!s.trail && !s.jet && !s.frozen) { s.trail = new T.Line(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)), new T.LineBasicMaterial({ color: 0xffc070, transparent: true, opacity: .8, blending: T.AdditiveBlending })); s.trail.frustumCulled = false; this.scene.add(s.trail); } if (s.trail && !s.jet) { const v = s.v.length(), l = Math.min(s.travel, v * dt * 1.2 + .15), d = s.v.clone().normalize(), a = s.trail.geometry.attributes.position; a.setXYZ(0, s.p.x, s.p.y, s.p.z); a.setXYZ(1, s.p.x - d.x * l, s.p.y - d.y * l, s.p.z - d.z * l); a.needsUpdate = true; } else if (s.trail) s.trail.visible = false; }
  }
  clear() { [...this.ents].forEach(e => this.remove(e)); [...this.shots].forEach(s => { s.rep.events = []; this.kill(s); }); this.timers = []; this.debris.forEach(q => q.m.removeFromParent()); this.debris = []; this.fx.clear(); this.paths.forEach(l => { l.removeFromParent(); l.geometry.dispose(); }); this.paths = []; }
}
// ---------- projectile models (+z is the nose), true to scale but never smaller than 12 cm
const cache = {};
export function profile(a) { // [z, r] in calibres, tail to nose
  if (a.rod) return { rod: 1, L: a.rod.L / 1000, r: a.rod.D / 2000 };
  const o = [[-.0, 0], [0, .42], [.25, .5], [1.4, .5], [1.9, .46], [2.4, .33], [2.8, .12], [2.95, 0]]; if (a.id === '9mm') return { pts: [[0, 0], [0, .48], [.8, .5], [1.2, .44], [1.5, .27], [1.65, 0]] };
  if (a.guided) return { fins: 1, mis: 1, pts: a.top && a.id !== 'hellfire' ? [[-3.6, 0], [-3.6, .42], [-3.3, .5], [2.6, .5], [3.1, .42], [3.4, .2], [3.45, 0]] : [[-4, 0], [-4, .4], [-3.7, .5], [2.2, .5], [2.7, .3], [2.9, .14], [3.9, .1], [3.95, 0]] };
  if (a.type === 'HEAT') return { fins: 1, pts: a.rocket ? [[-3.6, 0], [-3.6, .2], [-.6, .2], [0, .45], [.9, .5], [2, .2], [2.4, .12], [2.5, 0]] : [[-2.4, 0], [-2.4, .16], [-.3, .18], [0, .46], [1.8, .5], [2, .22], [3.4, .13], [3.5, 0]] };
  if (a.type === 'HESH') return { pts: [[0, 0], [0, .47], [2.2, .5], [2.8, .42], [3.1, .2], [3.15, 0]] }; if (a.id === '380') return { fins: 0, pts: [[0, 0], [0, .46], [.3, .5], [2.6, .5], [3.3, .36], [3.75, .12], [3.85, 0]] }; if (a.type === 'HE') return { pts: [[0, 0], [0, .43], [.5, .5], [2.4, .5], [3.4, .34], [4.1, .14], [4.4, 0]] }; if (a.cal >= 280) return { pts: [[0, 0], [0, .46], [.12, .5], [2.5, .5], [3, .47], [3.6, .36], [4.1, .2], [4.45, .03], [4.5, 0]] }; return { pts: o };
}
function shellMesh(a) {
  const c = cache[a.id] ||= (() => {
    const p = profile(a), col = { APHE: 0x3c4043, HE: 0x59603a, HEAT: 0x33382c, HESH: 0x474d33, BALL: 0xb8743c, AP: 0x9a6a3c, API: 0x9a6a3c, APFSDS: 0x9ea3a8, APDS: 0x8d9298, APCR: 0x555b60 }[a.type], g = new T.Group(), m = new T.MeshStandardMaterial({ color: col, metalness: .75, roughness: .35 });
    if (p.rod) { const r = p.r; g.add(new T.Mesh(new T.LatheGeometry([[0, 0], [0, r], [p.L * .9, r], [p.L, 0]].map(q => new T.Vector2(q[1], q[0])), 12), m)); for (let i = 0; i < 6; i++) { const f = new T.Mesh(new T.BoxGeometry(r * 7, .1, .004), m); f.position.y = .05; const h = new T.Group(); f.position.x = r * 3; h.rotation.y = i * Math.PI / 3; h.add(f); g.add(h); } g.children.forEach(k => k.position.y -= p.L); }
    else { const k = (a.type === 'APDS' ? a.d : a.cal) / 1000, top = p.pts[p.pts.length - 1][0]; const l = new T.Mesh(new T.LatheGeometry(p.pts.map(q => new T.Vector2(q[1] * k, (q[0] - top) * k)), 20), m); g.add(l); if (a.cal > 30 && !p.fins) { const b = new T.Mesh(new T.CylinderGeometry(k * .515, k * .515, k * .12, 20), new T.MeshStandardMaterial({ color: 0xb87333, metalness: .8, roughness: .3 })); b.position.y = (.4 - top) * k; g.add(b); } if (p.fins) for (let i = 0; i < 6; i++) { const f = new T.Mesh(new T.BoxGeometry(k * .9, k * .5, .004), m), h = new T.Group(); f.position.set(k * .3, (p.pts[0][0] - top + .3) * k, 0); h.rotation.y = i * Math.PI / 3; h.add(f); g.add(h); } }
    const len = p.rod ? p.L : (p.pts[p.pts.length - 1][0] - p.pts[0][0]) * a.cal / 1000; g.rotation.x = Math.PI / 2; g.scale.setScalar(Math.max(1, .12 / len)); const w = new T.Group(); w.add(g); return w;
  })(); return c.clone();
}
