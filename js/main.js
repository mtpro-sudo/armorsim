import * as T from '../vendor/three.module.min.js';
import { AMMO, CATS, byId } from './ammo.js';
import { TANKS } from './tanks.js';
import * as B from './physics.js';
import { buildTank, VIEW } from './target.js';
import { FX, Sound, SOFT } from './fx.js';
import { Sim, profile } from './sim.js';
import { World } from './world.js';
import { Post } from './post.js';
import { Replay } from './replay.js';
const $ = s => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), PC = matchMedia('(hover:hover) and (pointer:fine)').matches;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('armorsim.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('armorsim.' + k, JSON.stringify(v)); } catch { } } };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; await Promise.race([Promise.all(['400 40px Stencil1', '700 16px Saira1'].map(f => document.fonts.load(f))).catch(() => { }), new Promise(r => setTimeout(r, 2500))]); // signs in the hangar are painted with the stencil face
const canvas = $('#view'), lowAA = store.get('quality', PC ? 2 : 1) === 0; let gl; // above Low the 3D picture is antialiased before it reaches the canvas
try { gl = new T.WebGLRenderer({ canvas, antialias: lowAA, powerPreference: 'high-performance' }); } catch (e) { $('#fail').hidden = false; throw e; }
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.localClippingEnabled = true; document.body.classList.toggle('pc', PC);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .05, 2500), world = new World(scene, gl), post = new Post(gl, world.vol, lowAA);
const fx = new FX(scene, world.vol), snd = new Sound(), sim = new Sim(scene, fx, snd), replay = new Replay(gl, scene, $('#replay'), $('#replay-cap')); world.smoke = fx.pts;
// ---------- orbit camera state
const C = { yaw: .62, pitch: .2, dist: 10.5, t: V(0, 1.1, 0), yw: .62, pw: .2, dw: 10.5, tw: V(0, 1.1, 0) };
const pos = e => e.kind === 'plate' ? e.root.position.clone() : V().copy(e.body.position), nearest = p => [...sim.ents].sort((a, b) => pos(a).distanceTo(p) - pos(b).distanceTo(p))[0];
const resetCam = () => { setCam('orbit'); Object.assign(C, { yw: .62, pw: .2, dw: innerWidth < innerHeight ? 15 : 10.5 }); const e = nearest(C.tw), p = e && pos(e); C.tw.set(p?.x || 0, 1.1, p?.z || 0); };
let W = 0, H = 0, dpr = 1; const Q = { q: store.get('quality', PC ? 2 : 1), max: Math.min(devicePixelRatio || 1, 2), k: 1 };
const resize = () => { W = innerWidth; H = innerHeight; dpr = Math.max(Q.q ? .75 : .7, Math.min(Q.max, [1.25, 1.75, 2][Q.q]) * Q.k); gl.setPixelRatio(dpr); gl.setSize(W, H, false); post.size(Math.round(W * dpr), Math.round(H * dpr), Q.q); cam.aspect = W / H; cam.updateProjectionMatrix(); }; addEventListener('resize', resize);
const QN = ['Low', 'Medium', 'High'], setQuality = (q, save = true) => { Q.q = q; Q.k = 1; world.quality(q); resize(); $('#gfx').textContent = `Graphics: ${QN[q]}`; if (save) store.set('quality', q); };
// ---------- state
const S = { ammo: byId('88'), tool: 'shoot', range: 0, scale: 1, pause: false, auto: true, chase: false, aim: null, from: null, sel: null, cine: null, cat: 2, cam: 'orbit', hud: true };
const F = { p: V(0, 2, 12), v: V(), yaw: 0, pitch: 0, yw: 0, pw: 0, k: 1 }; // free camera
const K = { e: null, i: 0, optic: false, yaw: 0, pitch: 0, yw: 0, pw: 0, ty: 0, el: 0, fov: 24, kick: 0 }; // crew camera
const keys = new Set(), stick = { x: 0, y: 0, u: 0 }, locked = () => document.pointerLockElement === canvas;
const ray = new T.Raycaster(), aimRay = (x, y) => { ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); return ray.ray; };
const groundHit = r => r.direction.y < -.001 ? r.origin.clone().addScaledVector(r.direction, -r.origin.y / r.direction.y) : null;
function pick(x, y, skip) { // nearest armour, wall or ground under the pointer
  const r = aimRay(x, y), h = sim.traceAll(r.origin, r.direction, 400).find(q => !q.mod && q.ent !== skip), w = sim.roomHit(r.origin, r.direction, 400), g = groundHit(r), at = t => r.origin.clone().addScaledVector(r.direction, t), d = r.direction.clone();
  if (h) return { p: at(h.t), hit: h, d, t: h.t }; const tg = g ? g.distanceTo(r.origin) : 1e9; if (w && w.t < tg) return { p: at(w.t), d, t: w.t }; return { p: tg < 400 ? g : at(150), d, t: Math.min(tg, 400) };
}
const speed = () => B.speedAt(S.ammo, S.range);
const lead = (o, p, v) => { const t = o.distanceTo(p) / v; return p.clone().add(V(0, S.ammo.guided ? 0 : .5 * B.G * t * t, 0)).sub(o).normalize(); };
const goalOf = q => { if (!S.ammo.top || !q.hit || q.hit.ent.kind !== 'tank') return q.p.clone(); const e = q.hit.ent; return V(e.def.extra.hatch?.[0]?.[0] * .5 || 0, e.cabin.roof, -.1).applyMatrix4(e.parts.turret.g.matrixWorld); };
function shootAt(q, from) {
  const right = V(1, 0, 0).applyQuaternion(cam.quaternion), o = from || cam.position.clone().addScaledVector(right, .12).add(V(0, -.18, 0)); if (o.y < .3) o.y = .3; const v = speed(), d = lead(o, q.p, v); if (S.ammo.guided && !from) d.y += .12, d.normalize();
  if (S.cam !== 'crew') S.from = o.clone(); const s = sim.fire(S.ammo, o, d, v, false, goalOf(q)); if (S.auto) S.cine = { s, phase: 'wait' }; if (S.pause) setPause(false); return s;
}
const refire = () => { if (S.cam === 'crew') return K.optic && role() === 'gunner' ? fireGun() : incoming(); if (S.cam === 'free') return shootAt(pick(W / 2, H / 2)); if (S.aim) { const r = S.aim.clone().sub(cam.position), l = r.length(), h = sim.traceAll(cam.position, r.divideScalar(l), l + 2).find(q => !q.mod); return shootAt({ p: S.aim, hit: h }); } return shootAt(pick(W / 2, H * .45)); };
const guideMat = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75 });
function hang(q) { const v = speed(), len = Math.max(.5, S.ammo.cal / 1000 * 4), back = Math.min(1.6 + len, q.p.distanceTo(cam.position) * .5), s = sim.fire(S.ammo, q.p.clone().addScaledVector(q.d, -back), q.d, v, true); s.mesh.scale.setScalar(Math.max(1, .55 / len)); s.mesh.traverse(m => { if (m.isMesh) m.castShadow = true; }); s.guide = new T.Line(new T.BufferGeometry().setFromPoints([s.p, q.p]), guideMat); scene.add(s.guide); fireLabel(); return s; }
const hung = () => sim.shots.filter(s => s.frozen);
function launchAll() { const f = hung(); f.forEach(s => { s.guide.removeFromParent(); s.guide.geometry.dispose(); sim.launch(s); }); if (S.auto && f[0]) S.cine = { s: f[0], phase: 'wait' }; if (S.pause) setPause(false); fireLabel(); }
const fireLabel = () => { const n = hung().length; $('#fire').firstChild.textContent = S.cam === 'crew' ? (K.optic && role() === 'gunner' ? 'Fire' : 'Incoming') : S.tool === 'spawn' ? (n ? `Launch ${n}` : 'Launch') : 'Fire'; $('#fire').classList.toggle('long', S.cam === 'crew'); };
// ---------- marker for the last aim point
const marker = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); for (const [w, s] of [[7, '#0008'], [3.5, '#fff']]) { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); g.arc(32, 32, 18, 0, 7); g.moveTo(32, 4); g.lineTo(32, 20); g.moveTo(32, 44); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(20, 32); g.moveTo(44, 32); g.lineTo(60, 32); g.stroke(); } return new T.CanvasTexture(c); })() })); marker.visible = false; marker.renderOrder = 10; scene.add(marker);
// ---------- camera modes
const tapHint = t => { $('#hint').textContent = t; $('#hint').style.opacity = 1; clearTimeout(S.ht); S.ht = setTimeout(() => $('#hint').style.opacity = 0, 4500); };
function setCam(m) {
  const was = S.cam; if (m === was) return; if (locked()) document.exitPointerLock();
  if (was === 'crew') { const e = K.e; if (e) { e.mat.userData.u.peel.value = 0; e.parts.gun.mesh.visible = true; e.view(e.mode, false); e.ctrl = null; e.recoil = 0; hideSelf(false); } snd.cabin(false); K.e = null; $('#optic').className = ''; $('#black').classList.remove('on'); }
  if (m === 'free') { F.p.copy(was === 'crew' ? C.t.clone().add(V(6, 3, 8)) : cam.position); F.v.set(0, 0, 0); F.yaw = F.yw = was === 'crew' ? Math.atan2(6, 8) : C.yaw; F.pitch = F.pw = was === 'crew' ? .2 : C.pitch; tapHint(PC ? 'WASD to fly, Q and E for down and up, Shift is faster. Click for mouse look, wheel sets speed.' : 'Left stick flies, drag the right side to look, tap to fire.'); }
  if (m === 'orbit' && was === 'free') { const f = V(-Math.sin(F.yaw) * Math.cos(F.pitch), -Math.sin(F.pitch), -Math.cos(F.yaw) * Math.cos(F.pitch)), h = sim.traceAll(F.p, f, 60)[0], d = clamp(h?.t || 9, 2, 40), t = F.p.clone().addScaledVector(f, d); t.y = clamp(t.y, .2, 8); C.tw.copy(t); C.t.copy(t); C.yaw = C.yw = F.yaw; C.pitch = C.pw = clamp(F.pitch, -.12, 1.5); C.dist = C.dw = F.p.distanceTo(t); }
  if (m === 'orbit' && was === 'crew') { C.dist = 4; C.dw = Math.max(9, C.dw); }
  S.cam = m; document.body.dataset.cam = m; $('#free').setAttribute('aria-pressed', m === 'free'); $('#crew').setAttribute('aria-pressed', m === 'crew'); if (m === 'crew') { select(null); replay.stop(); } chaseP = null; fireLabel(); sticks();
}
const sticks = () => { const r = S.cam === 'crew' ? role() : '', show = !PC && (S.cam === 'free' || r === 'driver' || K.optic && r === 'gunner'); $('#stick').hidden = !show; $('#updn').hidden = PC || S.cam !== 'free'; };
// ---------- crew camera
const crewOf = e => e.modules.filter(m => m.type === 'crew'), seat = () => K.e && crewOf(K.e)[K.i], role = () => { const n = seat()?.name || ''; return /Gunner/.test(n) ? 'gunner' : /Driver/.test(n) ? 'driver' : /Commander/.test(n) ? 'commander' : /Loader/.test(n) ? 'loader' : 'bow'; };
const hideSelf = on => { const m = seat(); if (m?.mesh) m.mesh.layers.set(on ? 7 : 0); };
function enterCrew(e, i) {
  e ||= sim.ents.filter(x => x.kind === 'tank' && x.state !== 'cat').sort((a, b) => pos(a).distanceTo(C.tw) - pos(b).distanceTo(C.tw))[0]; if (!e || e.kind !== 'tank' || e.popped) return tapHint('Spawn a tank first, then climb in.');
  if (S.cam !== 'crew') { setCam('crew'); K.e = null; } else { hideSelf(false); if (K.e !== e) { K.e.mat.userData.u.peel.value = 0; K.e.parts.gun.mesh.visible = true; K.e.view(K.e.mode, false); K.e.ctrl = null; } }
  const l = crewOf(e), g = l.findIndex(m => /Gunner/.test(m.name)); if (i == null) i = Math.max(0, l[g]?.hp > 0 ? g : l.findIndex(m => m.hp > 0)); K.e = e; seatTo(i); e.view(e.mode, true); snd.cabin(true); const p = pos(e); C.tw.set(p.x, 1.1, p.z); if (!K.told) { K.told = 1; tapHint(PC ? 'Drag to look around. V looks through the sight, C changes seat, Esc climbs out.' : 'Drag to look around. Tap Sight to look out, tap a seat to swap.'); }
}
function seatTo(i) {
  hideSelf(false); K.i = i; K.optic = false; K.yaw = K.yw = 0; K.pitch = K.pw = /Driver/.test(seat().name) ? -.42 : -.28; K.ty = K.e.turretYaw || 0; K.el = K.e.elev || 0; K.e.ctrl = null; hideSelf(true); if (role() === 'driver') S.cine = null; if (role() === 'gunner') setAmmo(byId(K.e.def.round)); crewBar(); optics(); fireLabel(); sticks();
}
function setOptic(on) { K.optic = on; K.yaw = K.yw = K.pitch = K.pw = 0; K.fov = role() === 'gunner' ? 20 : 48; optics(); crewBar(); fireLabel(); sticks(); snd.c && snd.click(); }
const optics = () => { const o = $('#optic'); o.className = K.optic ? 'on ' + role() + (K.e.def.year > 1970 ? ' modern' : '') : ''; };
function crewBar() { const l = crewOf(K.e), n = m => m.name.replace('Radio operator', 'Radio').replace(/(Bow|Hull) gunner/, 'Bow'); $('#seats').innerHTML = l.map((m, i) => `<button data-i="${i}" aria-pressed="${i === K.i}" ${m.hp > 0 ? '' : 'disabled'}>${n(m)}</button>`).join(''); $('#seats').querySelectorAll('button').forEach(b => b.onclick = () => seatTo(+b.dataset.i)); $('#sight').setAttribute('aria-pressed', K.optic); $('#sight').firstChild.textContent = { gunner: 'Gun sight', commander: 'Head out', loader: 'Head out', driver: 'Periscope', bow: 'Periscope' }[role()]; $('#crew-name').textContent = K.e.name; }
function nextSeat(d = 1) { const l = crewOf(K.e); for (let k = 1; k <= l.length; k++) { const i = (K.i + d * k + l.length * 2) % l.length; if (l[i].hp > 0) return seatTo(i); } }
sim.onCrew = (e, m) => {
  if (S.cam !== 'crew' || K.e !== e) return; const mine = seat(), b = $('#black'); if (m) crewBar(); if (m && m !== mine) return;
  b.textContent = m ? `${m.name} knocked out` : 'Tank destroyed'; b.classList.add('on'); clearTimeout(K.bt); K.bt = setTimeout(() => { if (S.cam !== 'crew' || K.e !== e) return; const alive = crewOf(e).some(x => x.hp > 0); if (!m || !alive || e.popped) { setCam('orbit'); return; } nextSeat(); b.classList.remove('on'); }, 1500);
};
sim.onJolt = (e, dv) => { if (S.cam === 'crew' && K.e === e) K.kick = Math.min(1, K.kick + dv * 2.2 + .12); };
function fireGun() { // the tank's own gun, converged on whatever the sight points at
  const e = K.e, m = e.parts.gun.g.matrixWorld, o = e.muzzle.clone().applyMatrix4(m), g = e.modules.find(x => x.name === 'Gun breech'), b = e.modules.find(x => x.name === 'Gun barrel'); if (g?.hp === 0 || b?.hp === 0) return tapHint('The gun is out of action.'); if (e.recoil > .12) return;
  const s = shootAt(pick(W / 2, H / 2, e), o), a = S.ammo, d = s.v.clone().normalize(); sim.impulse(e, e.parts.turret, o, d.multiplyScalar(-Math.min(e.mass * 5, a.mass * s.v0 * 1.5))); e.recoil = clamp(a.cal / 300, .12, .5); fx.shake = Math.max(fx.shake, .12); return s;
}
function incoming() { // sit inside while a round comes in at a random component
  const e = K.e, h = e.parts.hull.g.matrixWorld, l = e.modules.filter(m => m.mesh), m = l[Math.random() * l.length | 0], p = V(m.x, m.y, m.z).applyMatrix4(m.part.g.matrixWorld), b = world.bounds, c = e.center(V()); let o = S.from; if (!o || o.distanceTo(c) < 6) { o = V(5, 1.4, 20).applyMatrix4(h); o.set(clamp(o.x, b.x0 - 3, b.x1 + 3), 2, clamp(o.z, b.z0 - 3, b.z1 + 30)); if (o.distanceTo(c) < 8) o = V(-4, 1.4, -14).applyMatrix4(h); } o.y = Math.max(1, o.y);
  const r = p.clone().sub(o).normalize(), q = sim.traceAll(o, r, 200).find(x => !x.mod); return shootAt({ p, hit: q }, o.clone());
}
// ---------- pointer: tap, drag, pinch, mouse look
const ptr = new Map(); let gest = null, drag = null, chaseP = null;
const look = (dx, dy) => { if (S.cam === 'free') { F.yw -= dx * .0042; F.pw = clamp(F.pw + dy * .0042, -1.5, 1.5); } else if (S.cam === 'crew') { const k = .0045 * (K.optic ? K.fov / 60 : 1); if (K.optic && role() === 'gunner') { K.ty -= dx * k; K.el = clamp(K.el - dy * k, -.12, .3); } else { const lim = K.optic && /driver|bow/.test(role()) ? 1.1 : 9; K.yw = clamp(K.yw - dx * k, -lim, lim); K.pw = clamp(K.pw - dy * k, -1.35, 1.35); } } else { C.yw -= dx * .0065; C.pw = clamp(C.pw + dy * .005, -.12, 1.5); } };
const zoom = f => { if (S.cam === 'free') { F.k = clamp(F.k / f, .15, 6); $('#cam-speed').textContent = `Speed ${F.k.toFixed(1)}×`; $('#cam-speed').classList.add('on'); clearTimeout(F.st); F.st = setTimeout(() => $('#cam-speed').classList.remove('on'), 900); } else if (S.cam === 'crew') K.fov = clamp(K.fov * f, K.optic && role() === 'gunner' ? 5 : 30, 80); else C.dw = clamp(C.dw * f, 1.2, 90); };
canvas.addEventListener('pointerdown', e => { snd.init(); if (document.activeElement !== document.body) document.activeElement?.blur?.(); $('#menu').hidden = true; if (locked()) { if (e.button === 0) tap(W / 2, H / 2); return; } try { canvas.setPointerCapture(e.pointerId); } catch { } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), b: e.button, m: e.pointerType === 'mouse' }); if (ptr.size === 1) { gest = 'tap'; drag = null; if (S.tool === 'move' && S.cam !== 'crew') { const q = pick(e.clientX, e.clientY); if (q.hit) { select(q.hit.ent); const g = groundHit(ray.ray), c = pos(q.hit.ent); drag = { e: q.hit.ent, off: g ? c.clone().sub(g) : V() }; } else select(null); } } else { gest = 'multi'; drag = null; } });
canvas.addEventListener('pointermove', e => {
  if (locked()) return look(e.movementX, e.movementY); const p = ptr.get(e.pointerId); if (!p) { S.hx = e.clientX; S.hy = e.clientY; return; } const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (ptr.size === 1) {
    if (gest === 'tap' && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > (p.m ? 4 : 9)) gest = 'drag';
    if (gest === 'drag') { if (drag) { const g = groundHit(aimRay(e.clientX, e.clientY)), b = world.bounds; if (g) { g.add(drag.off); sim.moveEnt(drag.e, clamp(g.x, b.x0, b.x1), clamp(g.z, b.z0, b.z1)); } } else if (S.cam === 'orbit' && (p.b === 2 || p.b === 1 || e.shiftKey)) pan(dx, dy); else look(dx, dy); }
  } else if (ptr.size === 2) { const [a, b] = [...ptr.values()], o = p === a ? b : a, d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); zoom(d0 / Math.max(20, d1)); if (S.cam === 'orbit') pan(dx / 2, dy / 2); }
  p.x = e.clientX; p.y = e.clientY;
});
const clampT = () => { const b = world.bounds; C.tw.y = clamp(C.tw.y, .2, 12); C.tw.x = clamp(C.tw.x, b.x0 - 3, b.x1 + 3); C.tw.z = clamp(C.tw.z, b.z0 - 5, b.z1 + 4); };
const pan = (dx, dy) => { const k = C.dw / H * 1.1, r = V(1, 0, 0).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); C.tw.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); clampT(); };
const up = e => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && gest === 'tap' && e.type === 'pointerup' && performance.now() - p.t < 600 && p.b === 0) { if (p.m && S.cam === 'free') { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => { }); } catch { } } else tap(e.clientX, e.clientY); } if (!ptr.size) gest = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -240, 240) * .001)); }, { passive: false }); document.addEventListener('gesturestart', e => e.preventDefault()); canvas.addEventListener('pointerleave', () => S.hx = null);
canvas.addEventListener('dblclick', e => { if (S.cam !== 'orbit' || S.tool === 'shoot' || S.tool === 'spawn') return; focusOn(pick(e.clientX, e.clientY)); });
const focusOn = q => { const e = q?.hit?.ent || nearest(C.tw); if (!e) return; const p = pos(e); C.tw.set(p.x, 1.1, p.z); C.dw = Math.min(C.dw, 11); };
function tap(x, y) {
  $('#hint').style.opacity = 0; if (S.cam === 'crew') { if (K.optic && role() === 'gunner') fireGun(); return; } const q = pick(x, y);
  if (S.tool === 'shoot') { S.aim = q.p; marker.position.copy(q.p); marker.visible = S.cam !== 'free'; shootAt(q); }
  else if (S.tool === 'spawn') hang(q); else if (S.tool === 'inspect') { S.aim = q.p; marker.position.copy(q.p); marker.visible = !!q.hit; const c = sim.mode && probe(x, y); c?.mod ? inspectMod(c) : inspect(q); }
  else if (S.tool === 'delete' && q.hit) { if (S.sel === q.hit.ent) select(null); sim.remove(q.hit.ent); }
}
// component under the pointer in the see-through views
const probe = (x, y) => { const r = aimRay(x, y); return sim.traceAll(r.origin, r.direction, 80).find(h => h.mod && h.mod.mesh); };
const health = m => m.type === 'crew' ? (m.hp > 0 ? 'Unhurt' : 'Knocked out') : m.hp === 0 ? 'Destroyed' : m.hp < 1 ? `Damaged, ${Math.round(m.hp * 100)}%` : 'Intact';
function inspectMod(h) { rep = null; box.hidden = false; const m = h.mod; box.innerHTML = `<h3>${esc(m.name)}</h3><div class="sub">${esc(h.ent.name)}</div><table><tr><td>Condition</td><td class="${m.hp === 1 ? 'good' : m.hp ? 'warn' : 'bad'}">${health(m)}</td></tr></table>`; }
let tipT = 0; function hover(now) { const t = $('#tip'); if (!PC || !sim.mode || S.cam !== 'orbit' || ptr.size || S.hx == null) { t.hidden = true; return; } if (now - tipT < 70) return; tipT = now; const h = probe(S.hx, S.hy), p = !h && sim.mode === 2 && pick(S.hx, S.hy).hit?.plate; t.hidden = !h && !p; if (h) t.innerHTML = `<b>${esc(h.mod.name)}</b> ${health(h.mod)}`; else if (p) t.innerHTML = `<b>${esc(p.name)}</b> ${p.ke} mm`; t.style.transform = `translate(${Math.min(S.hx + 16, W - 220)}px,${S.hy + 18}px)`; }
// ---------- reports
const n0 = x => x >= 10 ? Math.round(x) : x.toFixed(1), esc = s => s.replace(/[<&]/g, ''), box = $('#report'); let rep = null, repT = 0;
const cls = v => /^(Pen|Scab|Blast b)/.test(v) ? 'bad' : /^(Stop|Held|Shock)/.test(v) ? 'good' : 'warn';
function showReport(r) {
  if (!r) return; rep = r; box.hidden = false; const ev = r.events.filter((e, i, l) => l.findIndex(x => x.plate === e.plate && x.verdict === e.verdict) === i), m = r.mods; if (ev.length > 5) ev.splice(3, ev.length - 5);
  const pen = r.events.some(e => cls(e.verdict) === 'bad' && !/skirt|track|fender|schürzen/i.test(e.plate)), ric = r.events.some(e => e.verdict === 'Ricochet'), head = r.ent?.state === 'cat' ? 'Destroyed' : pen ? 'Penetration' : ric ? 'Ricochet' : r.out || 'No penetration';
  verdict(r, head, ev.find(e => e.need && cls(e.verdict) === (pen ? 'bad' : ric ? 'warn' : 'good')) || ev.find(e => e.need));
  box.innerHTML = `<h3 class="${head === 'Destroyed' || pen ? 'bad' : ric ? 'warn' : 'good'}">${esc(head)}</h3><div class="sub">${esc(r.ammo.name)}, ${Math.round(r.v)} m/s</div><ul>${ev.map(e => { const m = Math.max(e.pen || 0, e.need || 0) || 1; return `<li><b>${esc(e.plate)}</b><span class="${cls(e.verdict)}">${esc(e.verdict)}</span>${e.need ? `<span class="sub">${n0(e.pen)} mm against ${n0(e.need)} mm</span><span class="sub">${e.angle > .5 && !e.burst ? `${Math.round(e.angle)}°` : ''}</span><s class="${cls(e.verdict)}" style="--need:${e.need / m * 100}%;--pen:${e.pen / m * 100}%"></s>` : ''}</li>`; }).join('')}</ul>${m.length ? `<div class="mods bad">${m.slice(0, 7).map(x => esc(x.name) + (x.dead ? (x.type === 'crew' ? ' out' : ' destroyed') : ' hit')).join(', ')}</div>` : ''}${r.ent?.note ? `<div class="mods bad">${esc(r.ent.note)}</div>` : ''}${pen && r.out && !r.ent?.note ? `<div class="sub">${esc(r.out)}</div>` : ''}`;
}
// big call-out at the moment of impact
let vR = null, vH = '', vT = 0; function verdict(r, head, e) {
  if (!r.ent && !e) return; const now = performance.now(), k = head === 'Destroyed' ? 'cat' : head === 'Penetration' ? 'pen' : head === 'Ricochet' ? 'ric' : 'held', v = $('#verdict'); if (r === vR && head === vH || r !== vR && head === vH && now - vT < 1500) return;
  const text = k === 'held' ? 'Armour held' : head, sub = k === 'cat' && r.ent?.note ? r.ent.note : e ? `${e.plate}: ${n0(e.pen)} mm against ${n0(e.need)} mm` : r.ammo.name; vR = r; vH = head; vT = now; v.children[0].textContent = text; v.children[2].textContent = sub; v.className = k; void v.offsetWidth; v.classList.add('go'); document.body.classList.add('call'); clearTimeout(S.vt); S.vt = setTimeout(() => document.body.classList.remove('call'), 1900);
}
sim.onReport = (r, soft) => { if (!r) return rep && showReport(rep); if (soft && rep && r !== rep && r.id < rep.id) return; r.id ||= ++repT; if (rep && r.id < rep.id) return; showReport(r); };
// ---------- X-ray hit replay
let lastRep = null, pend = null; const repTitle = r => { const d = [...new Set(r.rec.hits.filter(([m]) => m.hp === 0).map(([m]) => m.name))]; return d.length ? d.slice(0, 3).join(', ') + (d.length > 3 ? ` and ${d.length - 3} more` : '') : r.rec.hits.length ? 'Components damaged' : r.rec.frags.length ? 'Through, nothing hit' : 'Armour held'; };
function replays(rdt) { if (rep?.rec && rep !== lastRep && rep !== pend?.r) pend = { r: rep, t: 0 }; if (!pend) return; pend.t += rdt; if (pend.t > (S.cine ? 3.4 : .9)) { lastRep = pend.r; pend = null; if (replay.on && S.hud && S.cam !== 'crew' && lastRep.rec.frags.length + lastRep.rec.hits.length) replay.start(lastRep, repTitle(lastRep)); } }
function inspect(q) {
  document.body.classList.remove('call');
  box.hidden = false; rep = null; if (!q.hit) { box.innerHTML = '<h3>No armour here</h3><div class="sub">Tap a tank or test plate.</div>'; return; }
  const h = q.hit; if (h.brick) { box.innerHTML = '<h3>Reactive brick (Kontakt-1)</h3><div class="sub">Cuts a shaped-charge jet by about 380 mm, then it is spent.</div>'; return; }
  const p = h.plate, a = S.ammo, r = B.strike(a, p, speed(), h.cos), t = r.result === 'pen' ? ['bad', 'gets through'] : r.result === 'ricochet' ? ['warn', a.type === 'HEAT' ? 'fails to fuze' : 'ricochets'] : ['good', 'is stopped'];
  box.innerHTML = `<h3>${esc(p.name)}</h3><div class="sub">${esc(h.ent.name)}</div><table><tr><td>${p.comp ? 'Rated against shot' : 'Thickness'}</td><td>${p.ke} mm</td></tr>${p.ce !== p.ke ? `<tr><td>${p.comp ? 'Rated against HEAT' : 'Against HEAT'}</td><td>${p.ce} mm</td></tr>` : ''}<tr><td>Impact angle</td><td>${Math.round(r.angle)}°</td></tr><tr><td>Effective here</td><td>${n0(r.need)} mm</td></tr><tr><td>${esc(a.name)}</td><td>${n0(r.pen)} mm</td></tr></table><div class="mods ${t[0]}">This round ${t[1]}</div>`;
}
// ---------- controls
document.querySelectorAll('#tools button').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; document.querySelectorAll('#tools button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (S.tool !== 'move') select(null); fireLabel(); const h = { shoot: 'Tap a target to fire at it.', spawn: 'Tap a target to hang a round in front of it, then press Launch.', inspect: 'Tap armour to see how thick it is from here.', move: 'Drag a tank to move it. Tap it to turn it.', delete: 'Tap a target to remove it.' }[S.tool]; if (PC) tapHint(h.replace(/^Tap/, 'Click').replace('Tap it', 'Click it')); else tapHint(h); });
function select(e) { S.sel = e; $('#edit').hidden = !e; if (!e) return; $('#edit-name').textContent = e.name; $('#edit-yaw').value = Math.round((e.kind === 'plate' ? e.root.rotation.y : sim.yawOf(e)) * 57.3); $('#edit-tl').hidden = e.kind === 'plate' || !!e.popped; $('#edit-turret').value = Math.round((e.turretYaw || 0) * 57.3); }
$('#edit-yaw').oninput = e => S.sel && sim.moveEnt(S.sel, null, null, e.target.value / 57.3); $('#edit-turret').oninput = e => S.sel && sim.setTurret(S.sel, e.target.value / 57.3);
const toggle = (b, on) => b.setAttribute('aria-pressed', on);
const VN = ['X-ray', 'X-ray', 'Armour', 'Cutaway'], setView = m => { sim.setView(m); $('#xray').firstChild.textContent = VN[m]; toggle($('#xray'), m > 0); }; $('#xray').onclick = () => setView((sim.mode + 1) % 4);
$('#free').onclick = () => setCam(S.cam === 'free' ? 'orbit' : 'free'); $('#crew').onclick = () => S.cam === 'crew' ? setCam('orbit') : enterCrew(S.sel); $('#sight').onclick = () => setOptic(!K.optic); $('#climb').onclick = () => setCam('orbit'); $('#chase').onclick = e => { S.chase = !S.chase; toggle(e.currentTarget, S.chase); if (S.chase && !S.auto) $('#auto').click(); }; $('#auto').onclick = e => { S.auto = !S.auto; toggle(e.currentTarget, S.auto); S.cine = null; };
$('#more').onclick = () => { const m = $('#menu'); m.hidden = !m.hidden; $('#more').setAttribute('aria-expanded', !m.hidden); }; new MutationObserver(() => $('#more').setAttribute('aria-expanded', !$('#menu').hidden)).observe($('#menu'), { attributes: true }); const menu = (id, f) => $(id).onclick = () => { f(); $('#menu').hidden = true; };
menu('#repair', () => { select(null); S.cine = null; const was = S.cam === 'crew' && [K.e, K.i]; if (was) setCam('orbit'); [...sim.ents].forEach(e => sim.repair(e)); if (was?.[0].next) enterCrew(was[0].next, was[1]); }); menu('#clear', () => { select(null); if (S.cam === 'crew') setCam('orbit'); replay.stop(); sim.shots.forEach(s => s.guide?.removeFromParent()); sim.clear(); S.aim = null; marker.visible = false; box.hidden = true; fireLabel(); }); menu('#reset', resetCam); menu('#mute', () => { snd.on = !snd.on; $('#mute').textContent = snd.on ? 'Sound: on' : 'Sound: off'; });
menu('#gfx', () => setQuality((Q.q + 2) % 3)); menu('#map', () => setMap(world.name === 'hangar' ? 'range' : 'hangar')); menu('#rep', () => { replay.on = !replay.on; if (!replay.on) replay.stop(); $('#rep').textContent = `Hit replay: ${replay.on ? 'on' : 'off'}`; });
$('#replay').onclick = () => lastRep && replay.start(lastRep, repTitle(lastRep));
function setMap(m) { if (S.cam === 'crew') setCam('orbit'); world.set(m); world.quality(Q.q); sim.setRoom(world.room); const b = world.bounds; sim.ents.forEach(e => { const p = pos(e); if (p.x < b.x0 || p.x > b.x1 || p.z < b.z0 || p.z > b.z1) { const [x, z] = sim.freeSpot(0, 0); sim.moveEnt(e, clamp(x, b.x0, b.x1), clamp(z, b.z0, b.z1)); } }); clampT(); S.from = null; $('#map').textContent = m === 'hangar' ? 'Map: Hangar' : 'Map: Proving ground'; store.set('map', m); } menu('#help', () => open('#sheet-help'));
const setPause = p => { S.pause = p; $('#pause').classList.toggle('on', p); $('#pause').setAttribute('aria-label', p ? 'Resume' : 'Pause'); }; $('#pause').onclick = () => setPause(!S.pause);
const fmt = s => s > .95 ? 'Real time' : `1/${(x => x >= 100 ? Math.round(x / 50) * 50 : x >= 10 ? Math.round(x) : x.toFixed(1))(1 / s)} speed`;
$('#speed').oninput = e => { const x = +e.target.value; S.scale = x > 97 ? 1 : Math.pow(10, -(100 - x) / 100 * 3.7); $('#speed-out').textContent = fmt(S.scale); S.cine = null; };
let hold = 0; const fb = $('#fire'), doFire = () => { snd.init(); slide(-60, 260); $('#hint').style.opacity = 0; S.tool === 'spawn' ? launchAll() : refire(); };
fb.addEventListener('pointerdown', e => { e.preventDefault(); try { fb.setPointerCapture(e.pointerId); } catch { } doFire(); navigator.vibrate?.(15); clearTimeout(hold); if (S.tool !== 'spawn') { const next = () => { hold = setTimeout(() => { refire(); next(); }, Math.max(90, 6e4 / S.ammo.rpm)); }; hold = setTimeout(() => { refire(); next(); }, Math.max(320, 6e4 / S.ammo.rpm)); } });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) fb.addEventListener(t, () => clearTimeout(hold)); addEventListener('blur', () => clearTimeout(hold)); fb.addEventListener('click', e => { if (e.detail === 0) doFire(); });
// keyboard, by physical key so it works on every layout
const cycleAmmo = d => setAmmo(near(d)), toolKey = i => document.querySelectorAll('#tools button')[i].click();
const KEY = {
  Space: () => { doFire(); clearTimeout(hold); if (S.tool !== 'spawn' || S.cam === 'crew') { const f = () => { hold = setTimeout(() => { if (!keys.has('Space')) return; refire(); f(); }, Math.max(90, 6e4 / S.ammo.rpm)); }; f(); } },
  KeyX: () => $('#xray').click(), KeyF: () => $('#free').click(), KeyB: () => $('#chase').click(), KeyP: () => $('#pause').click(), KeyR: () => $('#repair').click(), KeyT: () => $('#tanks-btn').click(), KeyG: () => $('#ammo-btn').click(), KeyM: () => $('#map').click(), KeyL: () => $('#auto').click(), Tab: () => $('#more').click(),
  KeyC: () => S.cam === 'crew' ? nextSeat() : enterCrew(S.sel), KeyV: () => S.cam === 'crew' && setOptic(!K.optic), Home: () => resetCam(), KeyH: () => { S.hud = !S.hud; document.body.classList.toggle('nohud', !S.hud); }, KeyZ: () => { const s = $('#speed'); s.value = +s.value > 97 ? 45 : 100; s.oninput({ target: s }); }, Enter: () => S.cam === 'orbit' && focusOn(),
  BracketLeft: () => cycleAmmo(-1), BracketRight: () => cycleAmmo(1), Comma: () => cycleAmmo(-1), Period: () => cycleAmmo(1), PageUp: () => cycleAmmo(-1), PageDown: () => cycleAmmo(1), F1: () => open('#sheet-help'), Slash: () => open('#sheet-help'),
};
for (let i = 0; i < 5; i++) KEY['Digit' + (i + 1)] = () => { if (S.cam === 'crew') { const m = crewOf(K.e)[i]; if (m?.hp > 0) seatTo(i); } else toolKey(i); };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (!$('#shade').hidden) close(); else if (!$('#menu').hidden) $('#menu').hidden = true; else if (S.cam !== 'orbit') setCam('orbit'); return; }
  if (!$('#shade').hidden) return; const t = e.target.tagName, nav = matchMedia(':focus-visible') && e.target.matches?.(':focus-visible'); if (t === 'INPUT' && /Arrow|Home|Page/.test(e.code)) return; if (t === 'BUTTON' && nav && /Space|Enter|Tab/.test(e.code)) return; if (/Arrow|Space|Tab|F1|Slash|Page/.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys.add(e.code); KEY[e.code]?.();
}); addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') clearTimeout(hold); }); addEventListener('blur', () => keys.clear());
document.addEventListener('pointerlockchange', () => document.body.classList.toggle('locked', locked()));
// on-screen stick for phones and tablets
{ const s = $('#stick'), n = s.firstElementChild; let id = null; const mv = e => { if (e.pointerId !== id) return; const b = s.getBoundingClientRect(), r = b.width / 2; let x = (e.clientX - b.left - r) / r, y = (e.clientY - b.top - r) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = Math.abs(x) < .12 ? 0 : x; stick.y = Math.abs(y) < .12 ? 0 : -y; n.style.transform = `translate(${x * r * .6}px,${y * r * .6}px)`; }; s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); mv(e); }); s.addEventListener('pointermove', mv); for (const t of ['pointerup', 'pointercancel']) s.addEventListener(t, () => { id = null; stick.x = stick.y = 0; n.style.transform = ''; }); document.querySelectorAll('#updn button').forEach(b => { const v = +b.dataset.v; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); stick.u = v; }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => stick.u = 0); }); }
// ---------- sheets
const open = id => { if (locked()) document.exitPointerLock(); keys.clear(); close(); $('#shade').hidden = $(id).hidden = false; }, close = () => { $('#shade').hidden = true; document.querySelectorAll('.sheet').forEach(s => s.hidden = true); }; $('#shade').onclick = close; document.querySelectorAll('.close').forEach(b => b.onclick = close);
function drawRound(c, a, mid) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); const p = profile(a), body = { HEAT: '#5d6a45', HE: '#6d7644', HESH: '#58613c', APHE: '#4a5157', BALL: '#c07a38', AP: '#a86e3a', API: '#a86e3a' }[a.type] || '#97a0a6', band = (z0, z1, r0, r1, k, col) => { g.fillStyle = col; g.fillRect(z0 * k, -r0 * k, (z1 - z0) * k, (r0 + r1) * k); };
  let R, x0;
  if (p.rod) { const L = (w - 24) * (.5 + .5 * a.rod.L / 780), r = Math.max(3.5, L * p.r / p.L); R = h * .4; x0 = mid ? (w - L) / 2 : 10; g.translate(x0, h / 2); g.fillStyle = '#77818a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s * R); g.lineTo(L * .025, s * R); g.lineTo(L * .085, 0); g.fill(); } g.fillStyle = '#97a0a6'; g.beginPath(); g.moveTo(0, -r); g.lineTo(L * .9, -r); g.quadraticCurveTo(L * .97, -r * .7, L, 0); g.quadraticCurveTo(L * .97, r * .7, L * .9, r); g.lineTo(0, r); g.fill(); g.fillStyle = a.rod.mat === 'DU' ? '#5f8a52' : '#5b7694'; g.fillRect(L * .34, -r * 1.3, L * .3, r * 2.6); for (let i = 0; i < 16; i++) { g.fillStyle = '#0005'; g.fillRect(L * (.345 + i * .0185), -r * 1.3, L * .006, r * 2.6); } R = r * 1.3; }
  else {
    const z0 = p.pts[0][0], z1 = p.pts[p.pts.length - 1][0], big = .42 + .58 * clamp(Math.log(a.cal / 5) / Math.log(90), 0, 1), k = Math.min((w - 20) / (z1 - z0), (h - 10)) * big; x0 = mid ? (w - (z1 - z0) * k) / 2 : 10; R = k * .5; g.translate(x0, h / 2);
    if (p.fins) { g.fillStyle = '#77818a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s * k * .5); g.lineTo(k * .4, s * k * .5); g.lineTo(k * .9, 0); g.fill(); } }
    g.beginPath(); p.pts.forEach(([z, r]) => g.lineTo((z - z0) * k, -r * k)); [...p.pts].reverse().forEach(([z, r]) => g.lineTo((z - z0) * k, r * k)); g.fillStyle = body; g.fill(); if (a.cal > 30 && !p.fins) band(.34, .49, .51, .51, k, '#d0833f'); if (a.tnt && !p.fins) band(1.55, 1.65, .49, .49, k, a.type === 'HE' ? '#f0c832' : '#e0331f');
  }
  // turn the flat shape into a lit metal cylinder
  g.globalCompositeOperation = 'source-atop'; const s = g.createLinearGradient(0, -R, 0, R); for (const [o, c] of [[0, '#0009'], [.1, '#0003'], [.24, '#fffb'], [.33, '#fff5'], [.5, '#0000'], [.78, '#0007'], [.93, '#000b'], [1, '#8db4c855']]) s.addColorStop(o, c); g.fillStyle = s; g.fillRect(-20, -h, w * 2, h * 2); g.globalCompositeOperation = 'source-over';
}
const penTxt = a => n0(B.penetration(a, B.speedAt(a, S.range))) + ' mm';
const near = d => AMMO[(AMMO.indexOf(S.ammo) + d + AMMO.length) % AMMO.length], slide = (x, ms) => !calm && $('#ammo-pic').animate([{ transform: `translateX(${x}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ms, easing: 'cubic-bezier(.2,.9,.3,1)' });
function setAmmo(a) {
  const d = Math.sign(AMMO.indexOf(a) - AMMO.indexOf(S.ammo)); S.ammo = a; $('#ammo-name').textContent = a.name; $('#ammo-pen').innerHTML = penTxt(a).replace(' mm', '<small>mm</small>'); $('#ammo-sub').textContent = `${a.type}, ${S.range ? `at ${S.range} m` : 'point blank'}`; drawRound($('#ammo-pic'), a, 1); if (d) { slide(d * 45, 220); snd.c && snd.click(); }
  for (const [id, k] of [['#prev', -1], ['#next', 1]]) { const n = near(k); drawRound($(id).firstElementChild, n, 1); $(id).title = n.name; } document.querySelectorAll('.round').forEach(b => toggle(b, b.dataset.id === a.id));
}
$('#prev').onclick = () => setAmmo(near(-1)); $('#next').onclick = () => setAmmo(near(1));
function listAmmo() {
  $('#range-out').textContent = `${S.range} m`; $('#cats').innerHTML = CATS.map((c, i) => `<button data-c="${i}" aria-pressed="${i === S.cat}">${c}</button>`).join(''); $('#cats').querySelectorAll('button').forEach(b => b.onclick = () => { S.cat = +b.dataset.c; listAmmo(); $('#ammo-list').scrollTop = 0; }); $('#cats [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  $('#ammo-list').innerHTML = AMMO.filter(a => a.cat === S.cat).map(a => `<button class="round" data-id="${a.id}"><canvas width="640" height="116"></canvas><b>${a.name}</b><em>${penTxt(a)}</em><small>${a.note}</small><small class="u">${a.type}${a.fiction ? ', fictional' : ''}<br>${Math.round(B.speedAt(a, S.range))} m/s</small></button>`).join('');
  $('#ammo-list').querySelectorAll('.round').forEach(b => { const a = byId(b.dataset.id); drawRound(b.querySelector('canvas'), a); b.onclick = () => { setAmmo(a); close(); }; }); setAmmo(S.ammo);
}
$('#ammo-btn').onclick = () => { S.cat = S.ammo.cat; listAmmo(); open('#sheet-ammo'); }; $('#range').oninput = e => { S.range = +e.target.value; listAmmo(); };
const chosen = new Set(), MAX = 10, thumbs = {}; const facing = () => { const r = groundHit(aimRay(W / 2, H * .45)); return r && Math.hypot(r.x, r.z) < 45 ? r : V(C.tw.x, 0, C.tw.z); };
function tankBtn() { const n = chosen.size, room = MAX - sim.ents.length, b = $('#tank-add'); b.disabled = !n || room < n; b.textContent = !n ? 'Select tanks to add' : room < n ? `Range is full (${MAX} targets). Delete some first.` : `Add ${n} tank${n > 1 ? 's' : ''}`; $('#plate-add').disabled = room < 1; $('#plate-add').textContent = room < 1 ? 'Range is full' : 'Add plate'; }
$('#tanks-btn').onclick = () => {
  if (!thumbs.t34) makeThumbs(); chosen.clear(); $('#tank-list').innerHTML = TANKS.map(t => `<button class="tank" data-id="${t.id}" aria-pressed="false"><img alt="" src="${thumbs[t.id]}"><b>${t.name}</b><small>${t.nation}, ${t.year}, ${t.mass} t</small><small>${t.blurb}</small></button>`).join('');
  $('#tank-list').querySelectorAll('button').forEach(b => b.onclick = () => { const i = b.dataset.id; chosen.has(i) ? chosen.delete(i) : chosen.add(i); toggle(b, chosen.has(i)); tankBtn(); }); tankBtn(); open('#sheet-tanks');
};
$('#tank-add').onclick = () => { const c = facing(); let last; for (const id of chosen) { const [x, z] = sim.freeSpot(c.x, c.z); last = sim.addTank(TANKS.find(t => t.id === id), clamp(x, world.bounds.x0, world.bounds.x1), clamp(z, world.bounds.z0, world.bounds.z1), 0); } if (last && S.cam === 'orbit') { C.tw.set(last.body.position.x, 1.1, last.body.position.z); if (chosen.size > 1) C.dw = Math.max(C.dw, 17); } close(); };
const pt = () => { const v = Math.pow(10, .7 + $('#pt').value / 100 * 2.3); return v < 20 ? Math.round(v) : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10; }, pl = () => { $('#pt-out').textContent = `${pt()} mm`; $('#ps-out').textContent = `${$('#ps').value}°`; }; $('#pt').oninput = $('#ps').oninput = pl; pl();
$('#plate-add').onclick = () => { const c = facing(), [x, z] = sim.freeSpot(c.x, c.z); sim.addPlate(pt(), +$('#ps').value, x, z, C.yw); C.tw.set(x, 1.1, z); close(); };
function makeThumbs() { // rendered from the real models
  const w = 480, h = 270, sc = new T.Scene(), bg = document.createElement('canvas'), bc = bg.getContext('2d'); bg.width = 64; bg.height = 36; { const q = bc.createLinearGradient(0, 0, 0, 36); q.addColorStop(0, '#5d7079'); q.addColorStop(.62, '#2b373d'); q.addColorStop(.64, '#1b2327'); q.addColorStop(1, '#0d1316'); bc.fillStyle = q; bc.fillRect(0, 0, 64, 36); } const bt = sc.background = new T.CanvasTexture(bg); bt.colorSpace = T.SRGBColorSpace; sc.add(new T.HemisphereLight(0xbfd4e0, 0x3a3328, 1.5)); for (const [c, i, p] of [[0xffdcaa, 4.2, [5, 5, 3]], [0x9fd0ff, 3.4, [-6, 4, -5]]]) { const l = new T.DirectionalLight(c, i); l.position.set(...p); sc.add(l); } const c = new T.PerspectiveCamera(26, w / h, .1, 100); gl.setPixelRatio(1); gl.setSize(w, h, false);
  for (const t of TANKS) { const e = buildTank(t, true); sc.add(e.root); const L = t.track.front[0] + t.gun.len * .32; c.position.set(L * 2.05, L * .78, L * 2.5); c.lookAt(0, .02, t.gun.len * .18); gl.render(sc, c); thumbs[t.id] = canvas.toDataURL('image/jpeg', .85); sc.remove(e.root); e.root.traverse(m => m.geometry?.dispose()); e.dispose(); } resize();
}
// ---------- time
const LABEL = { ok: 'Operational', hurt: 'Damaged', mob: 'Immobilised', gun: 'Gun out of action', crip: 'Crippled', fire: 'On fire', ko: 'Knocked out', cat: 'Destroyed' };
let ts = 1; sim.onImpact = s => { if (S.cine && S.cine.s === s && S.cine.phase !== 'hold' && S.cine.phase !== 'ramp') { S.cine.phase = 'hold'; S.cine.t = 0; S.cine.p = s.p.clone(); } };
function timeScale(rdt) { // auto slow-mo keeps the round near 3.5 m/s on screen around the impact
  const c = S.cine; if (!c) return S.scale; const s = c.s, v = s.v0, slow = Math.min(S.scale, 3.5 / v);
  if (c.phase === 'wait') { if (!s.live) { S.cine = null; return S.scale; } const d = s.v.clone().normalize(), L = 2.4 + v * S.scale * rdt * 1.3, h = sim.traceAll(s.p, d, L).find(q => !q.mod); if (h) { c.phase = 'near'; } else return S.scale; }
  if (c.phase === 'near') { if (!s.live && !c.p) S.cine = null; c.n = (c.n || 0) + rdt; if (c.n > 8) S.cine = null; const h = sim.traceAll(s.p, s.v.clone().normalize(), 60)[0]; return h && h.t > 2.4 ? Math.min(S.scale, Math.max(slow, (h.t - 2.2) / v / Math.max(rdt, .008))) : slow; }
  c.t += rdt; if (c.phase === 'hold') { if (c.t > 2.6) { c.phase = 'ramp'; c.t = 0; } return slow; }
  const k = Math.min(1, c.t / 3); if (k >= 1) S.cine = null; return Math.exp(Math.log(slow) * (1 - k) + Math.log(S.scale) * k);
}
const tags = $('#tags'); function drawTags() { for (const e of sim.ents) { if (!e.tag) { e.tag = document.createElement('div'); e.tag.className = 'tag'; tags.append(e.tag); } const p = e.center(V()).add(V(0, e.kind === 'plate' ? 1.7 : 2.1, 0)), dist = p.distanceTo(cam.position); p.project(cam); const vis = p.z < 1 && dist < 60 && S.cam !== 'crew' && !(S.chase && S.cine?.p); e.tag.style.display = vis ? '' : 'none'; if (!vis) continue; e.tag.style.transform = `translate(${(p.x + 1) / 2 * W}px,${(1 - p.y) / 2 * H}px) translate(-50%,-100%)`; const t = `${e.name}<i>${e.kind === 'plate' ? (e.slope ? e.slope + '° slope' : 'Vertical') : e.state === 'ok' ? '' : LABEL[e.state]}</i>${e.state !== 'cat' ? `<u>${e.modules.filter(m => m.type === 'crew').map(m => `<b class="${m.hp > 0 ? '' : 'x'}"></b>`).join('')}</u>` : ''}`; if (e.tagT !== t) e.tag.innerHTML = e.tagT = t; } }
const rm = sim.remove.bind(sim); sim.remove = e => { if (K.e === e) setCam('orbit'); if (replay.r?.ent === e) replay.stop(); e.tag?.remove(); rm(e); };
function camOffset(s) { // first camera spot beside the shot with a clear view of the impact
  const f = s.v.clone().normalize(), h = sim.traceAll(s.p, f, 80).find(q => !q.mod), p = s.p.clone().addScaledVector(f, h ? h.t - .05 : 3), flat = f.clone().setY(0).normalize(), side = V(flat.z, 0, -flat.x), z = 1.4 + s.a.cal / 110;
  const opts = [[1.15, -1.25, .45], [-1.15, -1.25, .45], [1.5, -.7, .3], [-1.5, -.7, .3], [.9, -1.3, 1.1], [-.9, -1.3, 1.1], [.5, -1.7, .2], [-.5, -1.7, .2]].map(([a, b, y]) => side.clone().multiplyScalar(a * z).addScaledVector(flat, b * z).add(V(0, y * z, 0)));
  return opts.find(o => { const q = p.clone().add(o), d = o.clone().negate(), l = d.length(); return q.y > .3 && !sim.traceAll(q, d.normalize(), l - .12).some(x => !x.mod || x.mod.name === 'Gun barrel'); }) || opts[0];
}
const ax = (...c) => c.some(k => keys.has(k)) ? 1 : 0, input = () => ({ x: clamp(ax('KeyD', 'ArrowRight') - ax('KeyA', 'ArrowLeft') + stick.x, -1, 1), y: clamp(ax('KeyW', 'ArrowUp') - ax('KeyS', 'ArrowDown') + stick.y, -1, 1), u: clamp(ax('KeyE') - ax('KeyQ') + stick.u, -1, 1), k: ax('ShiftLeft', 'ShiftRight') ? 3.2 : 1 });
const setFov = f => { if (Math.abs(cam.fov - f) > .02) { cam.fov = f; cam.updateProjectionMatrix(); } }, EU = new T.Euler(), QT = new T.Quaternion();
function crewCam(rdt, I) {
  const e = K.e, m = seat(), r = role(), g = e.def, k = 1 - Math.exp(-rdt * 18), X = g.extra; let part = m.part, eye = m.pose.eye.clone(), fov = W < H ? 84 : 76;
  if (r === 'driver') { e.ctrl = { t: I.y, s: I.x }; snd.rev(clamp(Math.abs(e.spd || 0) / 8 + Math.abs(I.y) * .4, 0, 1)); } else snd.rev(0);
  if (r === 'gunner') { const mod = g.year > 1970, v = (mod ? .75 : .42), zoomK = K.optic ? K.fov / 45 : 1; if (I.x) K.ty -= I.x * v * zoomK * rdt; if (I.y) K.el = clamp(K.el + I.y * .3 * zoomK * rdt, -.12, .3); const dead = e.modules.some(x => x.name === 'Gun breech' && x.hp === 0); if (!dead) { const c = e.turretYaw || 0, d = K.ty - c, z = e.elev || 0; sim.setTurret(e, c + clamp(d * Math.min(1, rdt * 14), -v * 1.6 * rdt, v * 1.6 * rdt)); sim.setGun(e, z + clamp((K.el - z) * Math.min(1, rdt * 14), -.5 * rdt, .5 * rdt)); } }
  if (K.optic) {
    fov = K.fov; if (r === 'gunner') { part = e.parts.gun; eye = V(m.x > 0 ? .3 : -.3, .16, 1.25); } else if (r === 'commander') { const c = X.cupola; eye = V(c[0], c[1] + c[4] + .34, c[2]); part = e.parts.turret; } else if (r === 'loader') { const c = X.hatch?.[0] || X.cupola; eye = V(c[0], c[1] + .58, c[2]); part = e.parts.turret; } else { const p = g.sections[1].prof, zz = Math.max(...p.filter(q => q[1] > e.cabin.top - .1).map(q => q[0])); eye = V(m.x, e.cabin.top + .14, zz + .06); part = e.parts.hull; }
  }
  e.mat.userData.u.peel.value = K.optic ? 0 : 1; e.parts.gun.mesh.visible = !(K.optic && r === 'gunner');
  K.yaw += (K.yw - K.yaw) * k; K.pitch += (K.pw - K.pitch) * k; K.kick *= Math.exp(-rdt * 5); const s = K.kick * .035 * (K.optic ? .4 : 1), j = () => (Math.random() - .5) * s;
  if (!K.optic) { eye.x -= Math.sin(K.yaw) * .05; eye.add(V(Math.sin(performance.now() * .0011) * .003, Math.sin(performance.now() * .0017) * .004, 0)); }
  part.g.updateWorldMatrix(true, false); cam.position.copy(eye.add(V(j(), j(), j()))).applyMatrix4(part.g.matrixWorld); part.g.getWorldQuaternion(cam.quaternion); cam.quaternion.multiply(QT.setFromEuler(EU.set(K.pitch + j(), K.yaw + Math.PI + j(), j(), 'YXZ'))); setFov(fov); cam.near = K.optic ? .05 : .03;
  if (K.optic && r === 'gunner') { const q = pick(W / 2, H / 2, e); $('#lase').textContent = `${q.t < 399 ? q.t.toFixed(q.t < 100 ? 1 : 0) : '---'} m   ${(45 / K.fov).toFixed(1)}×`; }
}
// has anything solid moved since the last frame? If not, shadows, reflections and occlusion are reused
let sigN = -1; function moved() {
  let n = sim.shots.length * 1e6 + sim.debris.length * 1e3 + sim.ents.length + sim.mode * .1, d = world.fresh || n !== sigN || sim.shots.some(s => !s.frozen) || sim.debris.length > 0; sigN = n; world.fresh = false;
  for (const e of sim.ents) { const l = e.sig ||= []; let i = 0; for (const p of Object.values(e.parts)) { const m = p.g.matrixWorld.elements; for (let k = 0; k < 16; k++, i++) if (Math.abs(m[k] - l[i]) > 2e-5 || l[i] === undefined) { l[i] = m[k]; d = true; } } const b = e.bricks.reduce((a, q) => a + (q.gone ? 1 : 0), 0) + e.modules.reduce((a, m) => a + m.hp, 0) * .001; if (b !== e.sigB) { e.sigB = b; d = true; } }
  return d;
}
let last = performance.now(), slowF = 0, shown = '';
function frame(now) {
  requestAnimationFrame(frame); const rdt = Math.min(.05, (now - last) / 1000); last = now; if (!rdt || document.hidden) return;
  const target = S.pause ? 0 : timeScale(rdt); ts = target; snd.rate = clamp(Math.pow(Math.max(ts, 1e-4), .22), .3, 1); sim.update(rdt * ts);
  const label = S.pause ? 'Paused' : fmt(ts); if (label !== shown) $('#speed-out').textContent = shown = label;
  const I = input(), k = 1 - Math.exp(-rdt * 12), shake = () => { if (fx.shake > .01) { cam.position.add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(fx.shake * (S.cam === 'crew' ? .05 : .35) * Math.min(1, ts * 3))); fx.shake *= Math.exp(-rdt * (ts > .3 ? 6 : 1.5)); } };
  if (S.cam === 'crew' && K.e) { crewCam(rdt, I); shake(); C.t.copy(cam.position); }
  else {
    cam.near = .05; setFov(W < H ? 58 : S.cam === 'free' ? 60 : 44); let cp, ct; const c = S.cine, chase = S.chase && c && c.phase !== 'wait';
    if (S.cam === 'free') { // inertial fly camera, runs in real time even while the world is in slow motion
      const kl = 1 - Math.exp(-rdt * 22); F.yaw += (F.yw - F.yaw) * kl; F.pitch += (F.pw - F.pitch) * kl; const sp = 7 * F.k * I.k * (ax('AltLeft', 'KeyN') ? .25 : 1), f = V(-Math.sin(F.yaw) * Math.cos(F.pitch), -Math.sin(F.pitch), -Math.cos(F.yaw) * Math.cos(F.pitch)), r = V(Math.cos(F.yaw), 0, -Math.sin(F.yaw)), want = f.clone().multiplyScalar(I.y).addScaledVector(r, I.x).add(V(0, I.u, 0)); if (want.lengthSq() > 1) want.normalize(); F.v.lerp(want.multiplyScalar(sp), 1 - Math.exp(-rdt * (want.lengthSq() ? 9 : 7))); F.p.addScaledVector(F.v, rdt); world.clampCam(F.p); cp = F.p.clone(); ct = cp.clone().addScaledVector(f, 5); C.t.copy(cp.clone().addScaledVector(f, 8)); C.tw.copy(C.t); clampT(); C.t.copy(C.tw);
    } else {
      if (I.x || I.y || I.u) { const s = rdt * (4 + C.dw * .7) * I.k, f = V(-Math.sin(C.yaw), 0, -Math.cos(C.yaw)); C.tw.addScaledVector(f, I.y * s).add(V(-f.z * I.x * s, I.u * s * .6, f.x * I.x * s)); clampT(); }
      C.yaw += (C.yw - C.yaw) * k; C.pitch += (C.pw - C.pitch) * k; C.dist += (C.dw - C.dist) * k; C.t.lerp(C.tw, k); const dir = V(Math.sin(C.yaw) * Math.cos(C.pitch), Math.sin(C.pitch), Math.cos(C.yaw) * Math.cos(C.pitch)); cp = world.clampCam(C.t.clone().addScaledVector(dir, C.dist)); ct = C.t.clone();
    }
    if (chase && c.phase !== 'ramp' && !ptr.size) { c.off ||= camOffset(c.s); ct = (c.p || c.s.p).clone(); cp = world.clampCam(ct.clone().add(c.off)); }
    if (!chaseP) chaseP = { p: cp.clone(), t: ct.clone(), w: 0 }; chaseP.w = chase ? 1 : Math.max(0, chaseP.w - rdt * 1.6); const q = chaseP.w > 0 ? 1 - Math.exp(-rdt * 9) : 1; chaseP.p.lerp(cp, q); chaseP.t.lerp(ct, q); cam.position.copy(chaseP.p); shake(); cam.lookAt(chaseP.t);
  }
  cam.updateMatrixWorld(); marker.scale.setScalar(cam.position.distanceTo(marker.position) * .045); if (sim.mode === VIEW.cut) sim.ents.forEach(e => e.cut(cam.position));
  world.tick(rdt * Math.max(ts, .15), C.t, H * dpr); fx.update(rdt * ts, cam, H * dpr); drawTags(); hover(now); replays(rdt); const still = !moved(); gl.shadowMap.needsUpdate = !still; if (S.cam !== 'crew' || K.optic) world.mirror(cam, W * dpr, H * dpr, still && !fx.busy); post.render(scene, cam, S.cam === 'crew' && !K.optic, still); replay.render(rdt, H);
  // step quality down if the device cannot keep up
  if (rdt > .034) slowF++; else slowF = Math.max(0, slowF - .5); if (slowF > 60 && !window.armorsimHold) { slowF = 0; if (Q.k > .7) { Q.k = Math.max(.7, Q.k - .15); resize(); } else if (Q.q) setQuality(Q.q - 1, false); }
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
document.body.dataset.cam = 'orbit'; setMap(store.get('map', 'hangar')); setQuality(Q.q, false); listAmmo(); sim.addTank(TANKS[1], 0, 0, .25, .3); sim.addTank(TANKS[0], -6.8, -4, .15, .3); resetCam(); C.dist = C.dw * 1.6; fireLabel(); if (PC) $('#hint').textContent = 'Click a tank to fire at it. Drag to look around, WASD to move, F1 for all keys.'; 
// ---------- start: prepare every material behind the title so nothing stutters later
async function boot() {
  const p = k => $('#title').style.setProperty('--p', k), step = () => new Promise(r => setTimeout(r)), t0 = performance.now(); p(.2); await step();
  try {
    const g = new T.Group(), q = new T.PlaneGeometry(.01, .01); for (const m of [...Object.values(fx.dm), new T.MeshBasicMaterial({ transparent: true, side: T.BackSide, depthWrite: false, blending: T.AdditiveBlending })]) { const o = new T.Mesh(q, m); o.receiveShadow = true; g.add(o); } scene.add(g);
    const wait = pr => Promise.race([pr, new Promise(r => setTimeout(r, 2500))]), go = async o => { gl.setRenderTarget(post.rt || null); const w = gl.compileAsync(o, cam); gl.setRenderTarget(null); await wait(w); };
    await go(scene); p(.45); for (const [m, inn] of [[1, false], [3, false], [0, true]]) { sim.ents.forEach(e => e.view(m, inn)); await go(scene); } sim.ents.forEach(e => e.view(0, false)); scene.remove(g); p(.7); await step(); makeThumbs(); p(.9); await step();
  } catch (e) { console.warn(e); gl.setRenderTarget(null); sim.ents.forEach(e => e.view(0, false)); }
  last = performance.now(); requestAnimationFrame(frame); await new Promise(r => setTimeout(r, Math.max(60, 1300 - (performance.now() - t0)))); p(1); await new Promise(r => setTimeout(r, 300)); $('#title').classList.add('gone'); C.dist = C.dw * 1.9; setTimeout(() => $('#title').remove(), 1000); window.armorsim.ready = true;
}
window.armorsim = { sim, S, C, F, K, cam, TANKS, AMMO, shootAt, hang, launchAll, setAmmo, resetCam, setCam, enterCrew, seatTo, setOptic, setView, setMap, setQuality, replay, world, pick, byId, refire };
boot();
