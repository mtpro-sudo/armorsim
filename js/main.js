import * as T from '../vendor/three.module.min.js';
import { AMMO, CATS, byId } from './ammo.js';
import { TANKS } from './tanks.js';
import * as B from './physics.js';
import { buildTank } from './target.js';
import { FX, Sound } from './fx.js';
import { Sim, profile } from './sim.js';
const $ = s => document.querySelector(s), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const canvas = $('#view'); let gl;
try { gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#fail').hidden = false; throw e; }
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .05, 2500), HAZE = 0xc3cac6; scene.fog = new T.FogExp2(HAZE, .0042);
// ---------- proving ground
const sunDir = V(-.55, .62, .5).normalize(), hemi = new T.HemisphereLight(0xdfe9f0, 0x7d6f55, 1.7), sun = new T.DirectionalLight(0xffeccb, 3.1); scene.add(hemi, sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
{
  const sky = new T.Mesh(new T.SphereGeometry(1800, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sunDir }, h: { value: new T.Color(HAZE) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 s,h;float H(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(p);float y=max(d.y,0.);vec3 c=mix(h,vec3(.2,.36,.52),pow(y,.55));vec2 q=d.xz/(y+.12)*1.5;float k=n(q)*.5+n(q*2.1)*.25+n(q*4.3)*.15+n(q*9.)*.1;c=mix(c,vec3(.86,.87,.86),smoothstep(.45,.75,k)*smoothstep(.02,.25,y)*.85);c+=vec3(1.,.85,.6)*(pow(max(dot(d,s),0.),350.)*1.5+pow(max(dot(d,s),0.),9.)*.13);gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }` })); sky.frustumCulled = false; scene.add(sky);
  const gm = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  gm.onBeforeCompile = s => { s.vertexShader = 'varying vec3 W;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = `varying vec3 W;float H(vec2 q){q=fract(q*vec2(.1031,.1030));q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    vec2 q=W.xz;float a=n(q*.07)*.55+n(q*.31)*.3+n(q*1.3)*.15,b=n(q*5.),c=n(q*23.);vec3 dirt=mix(vec3(.30,.235,.155),vec3(.43,.35,.24),b*.6+c*.4),grass=mix(vec3(.16,.19,.075),vec3(.3,.31,.13),b*.5+c*.5);
    float pad=1.-smoothstep(13.,24.,length(q)+a*9.);vec3 g=mix(dirt,grass,smoothstep(.38,.6,a)*(1.-pad*.9));float rut=smoothstep(.22,.0,abs(abs(q.x-1.5*sin(q.y*.06))-1.35))*(1.-smoothstep(60.,120.,abs(q.y)));g*=1.-.3*rut*(.6+.4*c);diffuseColor.rgb=g*(.85+.3*c);`); };
  const g = new T.Mesh(new T.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), gm); g.receiveShadow = true; scene.add(g);
  const hills = new T.PlaneGeometry(1, 1, 160, 1), hp = hills.attributes.position; for (let i = 0; i < hp.count; i++) { const a = (hp.getX(i) + .5) * Math.PI * 2, top = hp.getY(i) > 0, r = 560; hp.setXYZ(i, Math.cos(a) * r, top ? 26 + 22 * Math.sin(a * 3 + 1) + 13 * Math.sin(a * 7) + 5 * Math.sin(a * 19 + 2) + 3 * Math.sin(a * 41) : -2, Math.sin(a) * r); } hills.computeVertexNormals(); scene.add(new T.Mesh(hills, new T.MeshStandardMaterial({ color: 0x5d6644, roughness: 1, side: T.DoubleSide })));
  // earth berm backstop, range posts and trees
  const dirt = new T.MeshStandardMaterial({ color: 0x76634a, roughness: 1 }), berm = new T.CylinderGeometry(4, 13, 7, 40, 6, true), bp = berm.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); bp.setXYZ(i, x * 6 + Math.sin(z * 2 + y) * .8, y * (.8 + .16 * Math.sin(x * 1.7)), z + Math.sin(x * 3) * .7); } berm.computeVertexNormals(); const bm = new T.Mesh(berm, dirt); bm.position.set(0, 2, -48); bm.receiveShadow = true; scene.add(bm); const cap = new T.Mesh(new T.SphereGeometry(4.3, 24, 8).scale(6, .45, 1), dirt); cap.position.set(0, 4.7, -48); scene.add(cap);
  const posts = new T.InstancedMesh(new T.BoxGeometry(.12, 1.1, .12), new T.MeshStandardMaterial({ color: 0xe8e4d6 }), 24), m = new T.Matrix4(); for (let i = 0; i < 24; i++) posts.setMatrixAt(i, m.makeTranslation(i % 2 ? 19 : -19, .55, -36 + Math.floor(i / 2) * 10)); posts.castShadow = true; scene.add(posts);
  const tr = new T.InstancedMesh(new T.ConeGeometry(1.9, 7.5, 7), new T.MeshStandardMaterial({ color: 0x36452a, roughness: 1, flatShading: true }), 150); for (let i = 0; i < 150; i++) { const a = i * 2.399, r = 75 + (i * 37 % 170), s = .7 + (i * 13 % 10) / 13; tr.setMatrixAt(i, m.makeScale(s, s * (1 + i % 3 * .15), s).setPosition(Math.cos(a) * r, 3.4 * s, Math.sin(a) * r)); } scene.add(tr);
}
const fx = new FX(scene), snd = new Sound(), sim = new Sim(scene, fx, snd);
// ---------- camera: orbit with touch pan and zoom
const C = { yaw: .62, pitch: .2, dist: 10.5, t: V(0, 1.1, 0), yw: .62, pw: .2, dw: 10.5, tw: V(0, 1.1, 0) };
const resetCam = () => { Object.assign(C, { yw: .62, pw: .2, dw: innerWidth < innerHeight ? 15 : 10.5 }); const e = sim.ents.map(pos).sort((a, b) => a.distanceTo(C.tw) - b.distanceTo(C.tw))[0]; C.tw.set(e?.x || 0, 1.1, e?.z || 0); }; const pos = e => e.kind === 'plate' ? e.root.position.clone() : V().copy(e.body.position); resetCam(); C.dist = C.dw * 1.6;
let W = 0, H = 0, dpr = Math.min(devicePixelRatio || 1, 2);
const resize = () => { W = innerWidth; H = innerHeight; gl.setPixelRatio(dpr); gl.setSize(W, H, false); cam.aspect = W / H; cam.fov = W < H ? 58 : 44; cam.updateProjectionMatrix(); }; addEventListener('resize', resize); resize();
// ---------- state
const S = { ammo: byId('88'), tool: 'shoot', range: 0, scale: 1, pause: false, auto: true, chase: false, aim: null, sel: null, cine: null, cat: 2 };
const ray = new T.Raycaster(), aimRay = (x, y) => { ray.setFromCamera(new T.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); return ray.ray; };
const groundHit = r => r.direction.y < -.001 ? r.origin.clone().addScaledVector(r.direction, -r.origin.y / r.direction.y) : null;
function pick(x, y) { // nearest armour or ground under the finger
  const r = aimRay(x, y), h = sim.traceAll(r.origin, r.direction, 400).find(q => !q.mod), g = groundHit(r);
  if (h) return { p: r.origin.clone().addScaledVector(r.direction, h.t), hit: h, d: r.direction.clone() }; return { p: g && g.distanceTo(r.origin) < 400 ? g : r.origin.clone().addScaledVector(r.direction, 150), d: r.direction.clone() };
}
const speed = () => B.speedAt(S.ammo, S.range);
function shootAt(p) {
  const right = V(1, 0, 0).applyQuaternion(cam.quaternion), o = cam.position.clone().addScaledVector(right, .12).add(V(0, -.18, 0)); if (o.y < .3) o.y = .3; const v = speed(), t = o.distanceTo(p) / v, d = p.clone().add(V(0, .5 * B.G * t * t, 0)).sub(o).normalize();
  const s = sim.fire(S.ammo, o, d, v); if (S.auto) S.cine = { s, phase: 'wait' }; if (S.pause) setPause(false); return s;
}
const refire = () => shootAt(S.aim || pick(W / 2, H * .45).p);
const guideMat = new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .75 });
function hang(q) { const v = speed(), len = Math.max(.5, S.ammo.cal / 1000 * 4), back = Math.min(1.6 + len, q.p.distanceTo(cam.position) * .5), s = sim.fire(S.ammo, q.p.clone().addScaledVector(q.d, -back), q.d, v, true); s.mesh.scale.setScalar(Math.max(1, .55 / len)); s.mesh.traverse(m => { if (m.isMesh) m.castShadow = true; }); s.guide = new T.Line(new T.BufferGeometry().setFromPoints([s.p, q.p]), guideMat); scene.add(s.guide); fireLabel(); return s; }
const hung = () => sim.shots.filter(s => s.frozen);
function launchAll() { const f = hung(); f.forEach(s => { s.guide.removeFromParent(); s.guide.geometry.dispose(); sim.launch(s); }); if (S.auto && f[0]) S.cine = { s: f[0], phase: 'wait' }; if (S.pause) setPause(false); fireLabel(); }
const fireLabel = () => { const n = hung().length; $('#fire').textContent = S.tool === 'spawn' ? (n ? `Launch ${n}` : 'Launch') : 'Fire'; };
// ---------- marker for the last aim point
const marker = new T.Sprite(new T.SpriteMaterial({ depthTest: false, transparent: true, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); for (const [w, s] of [[7, '#0008'], [3.5, '#fff']]) { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); g.arc(32, 32, 18, 0, 7); g.moveTo(32, 4); g.lineTo(32, 20); g.moveTo(32, 44); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(20, 32); g.moveTo(44, 32); g.lineTo(60, 32); g.stroke(); } return new T.CanvasTexture(c); })() })); marker.visible = false; marker.renderOrder = 10; scene.add(marker);
// ---------- touch
const ptr = new Map(); let gest = null, drag = null;
canvas.addEventListener('pointerdown', e => { snd.init(); try { canvas.setPointerCapture(e.pointerId); } catch { } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), b: e.button }); $('#menu').hidden = true; if (ptr.size === 1) { gest = 'tap'; drag = null; if (S.tool === 'move') { const q = pick(e.clientX, e.clientY); if (q.hit) { select(q.hit.ent); const g = groundHit(ray.ray), c = pos(q.hit.ent); drag = { e: q.hit.ent, off: g ? c.clone().sub(g) : V() }; } else select(null); } } else { gest = 'multi'; drag = null; } });
canvas.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (ptr.size === 1) {
    if (gest === 'tap' && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 9) gest = 'drag';
    if (gest === 'drag') { if (drag) { const g = groundHit(aimRay(e.clientX, e.clientY)); if (g) { g.add(drag.off); sim.moveEnt(drag.e, clamp(g.x, -60, 60), clamp(g.z, -38, 60)); } } else if (p.b === 2) pan(dx, dy); else { C.yw -= dx * .0065; C.pw = clamp(C.pw + dy * .005, -.12, 1.5); } }
  } else if (ptr.size === 2) { const [a, b] = [...ptr.values()], o = p === a ? b : a, d0 = Math.hypot(p.x - o.x, p.y - o.y), d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y); C.dw = clamp(C.dw * d0 / Math.max(20, d1), 1.2, 90); pan(dx / 2, dy / 2); }
  p.x = e.clientX; p.y = e.clientY;
});
const pan = (dx, dy) => { const k = C.dw / H * 1.1, r = V(1, 0, 0).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); C.tw.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); C.tw.y = clamp(C.tw.y, .2, 12); C.tw.x = clamp(C.tw.x, -60, 60); C.tw.z = clamp(C.tw.z, -45, 60); };
const up = e => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && gest === 'tap' && e.type === 'pointerup' && performance.now() - p.t < 600 && p.b !== 2) tap(e.clientX, e.clientY); if (!ptr.size) gest = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('wheel', e => { e.preventDefault(); C.dw = clamp(C.dw * Math.exp(e.deltaY * .001), 1.2, 90); }, { passive: false }); document.addEventListener('gesturestart', e => e.preventDefault());
function tap(x, y) {
  $('#hint').style.opacity = 0; const q = pick(x, y);
  if (S.tool === 'shoot') { S.aim = q.p; marker.position.copy(q.p); marker.visible = true; shootAt(q.p); }
  else if (S.tool === 'spawn') hang(q); else if (S.tool === 'inspect') { S.aim = q.p; marker.position.copy(q.p); marker.visible = !!q.hit; inspect(q); }
  else if (S.tool === 'delete' && q.hit) { if (S.sel === q.hit.ent) select(null); sim.remove(q.hit.ent); }
}
// ---------- reports
const n0 = x => x >= 10 ? Math.round(x) : x.toFixed(1), esc = s => s.replace(/[<&]/g, ''), box = $('#report'); let rep = null, repT = 0;
const cls = v => /^(Pen|Scab|Blast b)/.test(v) ? 'bad' : /^(Stop|Held|Shock)/.test(v) ? 'good' : 'warn';
function showReport(r) {
  if (!r) return; rep = r; box.hidden = false; const ev = r.events.filter((e, i, l) => l.findIndex(x => x.plate === e.plate && x.verdict === e.verdict) === i), m = r.mods; if (ev.length > 5) ev.splice(3, ev.length - 5);
  const pen = r.events.some(e => cls(e.verdict) === 'bad' && !/skirt|track|fender|schürzen/i.test(e.plate)), ric = r.events.some(e => e.verdict === 'Ricochet'), head = r.ent?.state === 'cat' ? 'Destroyed' : pen ? 'Penetration' : ric ? 'Ricochet' : r.out || 'No penetration';
  box.innerHTML = `<h3 class="${head === 'Destroyed' || pen ? 'bad' : ric ? 'warn' : 'good'}">${esc(head)}</h3><div class="sub">${esc(r.ammo.name)}, ${Math.round(r.v)} m/s</div><table>${ev.map(e => `<tr><td>${esc(e.plate)}<br><span class="sub">${e.need ? `${n0(e.pen)} mm vs ${n0(e.need)} mm` : ''}${e.angle > .5 && !e.burst ? ` at ${Math.round(e.angle)}°` : ''}</span></td><td class="${cls(e.verdict)}">${esc(e.verdict)}</td></tr>`).join('')}</table>${m.length ? `<div class="mods bad">${m.slice(0, 7).map(x => esc(x.name) + (x.dead ? (x.type === 'crew' ? ' out' : ' destroyed') : ' hit')).join(', ')}</div>` : ''}${r.ent?.note ? `<div class="mods bad">${esc(r.ent.note)}</div>` : ''}${pen && r.out && !r.ent?.note ? `<div class="sub">${esc(r.out)}</div>` : ''}`;
}
sim.onReport = (r, soft) => { if (!r) return rep && showReport(rep); if (soft && rep && r !== rep && r.id < rep.id) return; r.id ||= ++repT; if (rep && r.id < rep.id) return; showReport(r); };
function inspect(q) {
  box.hidden = false; rep = null; if (!q.hit) { box.innerHTML = '<h3>No armour here</h3><div class="sub">Tap a tank or test plate.</div>'; return; }
  const h = q.hit; if (h.brick) { box.innerHTML = '<h3>Reactive brick (Kontakt-1)</h3><div class="sub">Cuts a shaped-charge jet by about 380 mm, then it is spent.</div>'; return; }
  const p = h.plate, a = S.ammo, r = B.strike(a, p, speed(), h.cos), t = r.result === 'pen' ? ['bad', 'gets through'] : r.result === 'ricochet' ? ['warn', a.type === 'HEAT' ? 'fails to fuze' : 'ricochets'] : ['good', 'is stopped'];
  box.innerHTML = `<h3>${esc(p.name)}</h3><div class="sub">${esc(h.ent.name)}</div><table><tr><td>${p.comp ? 'Rated against shot' : 'Thickness'}</td><td>${p.ke} mm</td></tr>${p.ce !== p.ke ? `<tr><td>${p.comp ? 'Rated against HEAT' : 'Against HEAT'}</td><td>${p.ce} mm</td></tr>` : ''}<tr><td>Impact angle</td><td>${Math.round(r.angle)}°</td></tr><tr><td>Effective here</td><td>${n0(r.need)} mm</td></tr><tr><td>${esc(a.name)}</td><td>${n0(r.pen)} mm</td></tr></table><div class="mods ${t[0]}">This round ${t[1]}</div>`;
}
// ---------- controls
document.querySelectorAll('#tools button').forEach(b => b.onclick = () => { S.tool = b.dataset.tool; document.querySelectorAll('#tools button').forEach(x => x.setAttribute('aria-pressed', x === b)); if (S.tool !== 'move') select(null); fireLabel(); const h = { shoot: 'Tap a target to fire at it.', spawn: 'Tap a target to hang a round in front of it, then press Launch.', inspect: 'Tap armour to see how thick it is from here.', move: 'Drag a tank to move it. Tap it to turn it.', delete: 'Tap a target to remove it.' }[S.tool]; $('#hint').textContent = h; $('#hint').style.opacity = 1; clearTimeout(S.ht); S.ht = setTimeout(() => $('#hint').style.opacity = 0, 3500); });
function select(e) { S.sel = e; $('#edit').hidden = !e; if (!e) return; $('#edit-name').textContent = e.name; $('#edit-yaw').value = Math.round((e.kind === 'plate' ? e.root.rotation.y : sim.yawOf(e)) * 57.3); $('#edit-tl').hidden = e.kind === 'plate' || !!e.popped; $('#edit-turret').value = Math.round((e.turretYaw || 0) * 57.3); }
$('#edit-yaw').oninput = e => S.sel && sim.moveEnt(S.sel, null, null, e.target.value / 57.3); $('#edit-turret').oninput = e => S.sel && sim.setTurret(S.sel, e.target.value / 57.3);
const toggle = (b, on) => b.setAttribute('aria-pressed', on);
$('#xray').onclick = e => { sim.setXray(!sim.xr); toggle(e.currentTarget, sim.xr); }; $('#chase').onclick = e => { S.chase = !S.chase; toggle(e.currentTarget, S.chase); if (S.chase && !S.auto) $('#auto').click(); }; $('#auto').onclick = e => { S.auto = !S.auto; toggle(e.currentTarget, S.auto); S.cine = null; };
$('#more').onclick = () => { const m = $('#menu'); m.hidden = !m.hidden; $('#more').setAttribute('aria-expanded', !m.hidden); }; const menu = (id, f) => $(id).onclick = () => { f(); $('#menu').hidden = true; };
menu('#repair', () => { select(null); [...sim.ents].forEach(e => sim.repair(e)); }); menu('#clear', () => { select(null); sim.shots.forEach(s => s.guide?.removeFromParent()); sim.clear(); S.aim = null; marker.visible = false; box.hidden = true; fireLabel(); }); menu('#reset', resetCam); menu('#mute', () => { snd.on = !snd.on; $('#mute').textContent = snd.on ? 'Sound on' : 'Sound off'; }); menu('#help', () => open('#sheet-help'));
const setPause = p => { S.pause = p; $('#pause').classList.toggle('on', p); $('#pause').setAttribute('aria-label', p ? 'Resume' : 'Pause'); }; $('#pause').onclick = () => setPause(!S.pause);
const fmt = s => s > .95 ? 'Real time' : `1/${(x => x >= 100 ? Math.round(x / 50) * 50 : x >= 10 ? Math.round(x) : x.toFixed(1))(1 / s)} speed`;
$('#speed').oninput = e => { const x = +e.target.value; S.scale = x > 97 ? 1 : Math.pow(10, -(100 - x) / 100 * 3.7); $('#speed-out').textContent = fmt(S.scale); S.cine = null; };
let hold = 0; const fb = $('#fire'), doFire = () => { snd.init(); $('#hint').style.opacity = 0; S.tool === 'spawn' ? launchAll() : refire(); };
fb.addEventListener('pointerdown', e => { e.preventDefault(); try { fb.setPointerCapture(e.pointerId); } catch { } doFire(); navigator.vibrate?.(15); clearTimeout(hold); if (S.tool !== 'spawn') { const next = () => { hold = setTimeout(() => { refire(); next(); }, Math.max(90, 6e4 / S.ammo.rpm)); }; hold = setTimeout(() => { refire(); next(); }, Math.max(320, 6e4 / S.ammo.rpm)); } });
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) fb.addEventListener(t, () => clearTimeout(hold)); addEventListener('blur', () => clearTimeout(hold)); fb.addEventListener('click', e => { if (e.detail === 0) doFire(); });
addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'INPUT') { if (e.key === ' ') doFire(); if (e.key === 'x') $('#xray').click(); if (e.key === 'p') $('#pause').click(); } });
// ---------- sheets
const open = id => { close(); $('#shade').hidden = $(id).hidden = false; }, close = () => { $('#shade').hidden = true; document.querySelectorAll('.sheet').forEach(s => s.hidden = true); }; $('#shade').onclick = close; document.querySelectorAll('.close').forEach(b => b.onclick = close);
function drawRound(c, a) {
  const g = c.getContext('2d'), w = c.width, h = c.height; g.clearRect(0, 0, w, h); const p = profile(a), body = { HEAT: '#4d5638', HE: '#59603a', HESH: '#474d33', APHE: '#33373a', BALL: '#a8652f', AP: '#8a5c31', API: '#8a5c31' }[a.type] || '#7d8388'; g.save(); g.translate(0, h / 2);
  if (p.rod) { g.translate(6, 0); const L = (w - 14) * a.rod.L / 720, r = Math.max(3, L * p.r / p.L); g.fillStyle = '#6a7075'; g.fillRect(0, -r, L * .92, r * 2); g.beginPath(); g.moveTo(L * .92, -r); g.lineTo(L, 0); g.lineTo(L * .92, r); g.fill(); g.beginPath(); for (const s of [-1, 1]) { g.moveTo(0, 0); g.lineTo(0, s * 20); g.lineTo(12, s * 20); g.lineTo(30, 0); } g.fill(); g.fillStyle = a.rod.mat === 'DU' ? '#3f5a37' : '#3c4a5c'; g.fillRect(L * .35, -r * 1.35, L * .28, r * 2.7); }
  else { const z0 = p.pts[0][0], z1 = p.pts[p.pts.length - 1][0], big = .36 + .64 * clamp(Math.log(a.cal / 5) / Math.log(80), 0, 1), k = Math.min((w - 10) / (z1 - z0), (h - 6)) * big; g.translate(5, 0); if (p.fins) { g.fillStyle = '#6d7166'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, s * k * .5); g.lineTo(k * .4, s * k * .5); g.lineTo(k * .9, 0); g.fill(); } } g.beginPath(); p.pts.forEach(([z, r]) => g.lineTo((z - z0) * k, -r * k)); [...p.pts].reverse().forEach(([z, r]) => g.lineTo((z - z0) * k, r * k)); g.fillStyle = body; g.fill(); if (a.cal > 30 && !p.fins) { g.fillStyle = '#b87333'; g.fillRect(.34 * k, -.51 * k, .15 * k, 1.02 * k); } if (a.tnt && !p.fins) { g.fillStyle = a.type === 'HE' ? '#d3b534' : '#b3261a'; g.fillRect(1.55 * k, -.49 * k, .1 * k, .98 * k); } }
  g.restore();
}
const penTxt = a => n0(B.penetration(a, B.speedAt(a, S.range))) + ' mm';
function setAmmo(a) { S.ammo = a; $('#ammo-name').textContent = a.name; $('#ammo-sub').textContent = `${a.type}, ${penTxt(a)} at ${S.range} m`; drawRound($('#ammo-pic'), a); document.querySelectorAll('.round').forEach(b => toggle(b, b.dataset.id === a.id)); }
function listAmmo() {
  $('#range-out').textContent = `${S.range} m`; $('#cats').innerHTML = CATS.map((c, i) => `<button data-c="${i}" aria-pressed="${i === S.cat}">${c}</button>`).join(''); $('#cats').querySelectorAll('button').forEach(b => b.onclick = () => { S.cat = +b.dataset.c; listAmmo(); $('#ammo-list').scrollTop = 0; });
  $('#ammo-list').innerHTML = AMMO.filter(a => a.cat === S.cat).map(a => `<button class="round" data-id="${a.id}"><canvas width="224" height="64"></canvas><b>${a.name}</b><em>${penTxt(a)}</em><small>${a.note}</small><small class="u">${a.type}${a.fiction ? ', fictional' : ''}<br>${Math.round(B.speedAt(a, S.range))} m/s</small></button>`).join('');
  $('#ammo-list').querySelectorAll('.round').forEach(b => { const a = byId(b.dataset.id); drawRound(b.querySelector('canvas'), a); b.onclick = () => { setAmmo(a); close(); }; }); setAmmo(S.ammo);
}
$('#ammo-btn').onclick = () => { S.cat = S.ammo.cat; listAmmo(); open('#sheet-ammo'); }; $('#range').oninput = e => { S.range = +e.target.value; listAmmo(); };
const chosen = new Set(), MAX = 10, thumbs = {}; const facing = () => { const r = groundHit(aimRay(W / 2, H * .45)); return r && Math.hypot(r.x, r.z) < 45 ? r : V(C.tw.x, 0, C.tw.z); };
function tankBtn() { const n = chosen.size, room = MAX - sim.ents.length, b = $('#tank-add'); b.disabled = !n || room < n; b.textContent = !n ? 'Select tanks to add' : room < n ? `Range is full (${MAX} targets). Delete some first.` : `Add ${n} tank${n > 1 ? 's' : ''}`; $('#plate-add').disabled = room < 1; $('#plate-add').textContent = room < 1 ? 'Range is full' : 'Add plate'; }
$('#tanks-btn').onclick = () => {
  if (!thumbs.t34) makeThumbs(); chosen.clear(); $('#tank-list').innerHTML = TANKS.map(t => `<button class="tank" data-id="${t.id}" aria-pressed="false"><img alt="" src="${thumbs[t.id]}"><b>${t.name}</b><small>${t.nation}, ${t.year}, ${t.mass} t</small><small>${t.blurb}</small></button>`).join('');
  $('#tank-list').querySelectorAll('button').forEach(b => b.onclick = () => { const i = b.dataset.id; chosen.has(i) ? chosen.delete(i) : chosen.add(i); toggle(b, chosen.has(i)); tankBtn(); }); tankBtn(); open('#sheet-tanks');
};
$('#tank-add').onclick = () => { const c = facing(); let last; for (const id of chosen) { const [x, z] = sim.freeSpot(c.x, c.z); last = sim.addTank(TANKS.find(t => t.id === id), x, z, 0); } if (last) { C.tw.set(last.body.position.x, 1.1, last.body.position.z); if (chosen.size > 1) C.dw = Math.max(C.dw, 17); } close(); };
const pt = () => { const v = Math.pow(10, .7 + $('#pt').value / 100 * 2.3); return v < 20 ? Math.round(v) : v < 100 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10; }, pl = () => { $('#pt-out').textContent = `${pt()} mm`; $('#ps-out').textContent = `${$('#ps').value}°`; }; $('#pt').oninput = $('#ps').oninput = pl; pl();
$('#plate-add').onclick = () => { const c = facing(), [x, z] = sim.freeSpot(c.x, c.z); sim.addPlate(pt(), +$('#ps').value, x, z, C.yw); C.tw.set(x, 1.1, z); close(); };
function makeThumbs() { // rendered from the real models
  const w = 320, h = 180, sc = new T.Scene(); sc.background = new T.Color(0xaeb5a9); sc.add(new T.HemisphereLight(0xffffff, 0x8a8066, 2.4)); const l = new T.DirectionalLight(0xffeccb, 3); l.position.set(3, 6, 5); sc.add(l); const c = new T.PerspectiveCamera(26, w / h, .1, 100); gl.setPixelRatio(1); gl.setSize(w, h, false);
  for (const t of TANKS) { const e = buildTank(t); sc.add(e.root); const L = t.track.front[0] + t.gun.len * .32; c.position.set(L * 2.6, L * 1.1, L * 3.1); c.lookAt(0, .1, t.gun.len * .16); gl.render(sc, c); thumbs[t.id] = canvas.toDataURL('image/jpeg', .85); sc.remove(e.root); e.root.traverse(m => m.geometry?.dispose()); e.mat.dispose(); } resize();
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
const tags = $('#tags'); function drawTags() { for (const e of sim.ents) { if (!e.tag) { e.tag = document.createElement('div'); e.tag.className = 'tag'; tags.append(e.tag); } const p = e.center(V()).add(V(0, e.kind === 'plate' ? 1.7 : 2.1, 0)), dist = p.distanceTo(cam.position); p.project(cam); const vis = p.z < 1 && dist < 60 && !(S.chase && S.cine?.p); e.tag.style.display = vis ? '' : 'none'; if (!vis) continue; e.tag.style.transform = `translate(${(p.x + 1) / 2 * W}px,${(1 - p.y) / 2 * H}px) translate(-50%,-100%)`; const t = `${e.name}<i>${e.kind === 'plate' ? (e.slope ? e.slope + '° slope' : 'Vertical') : LABEL[e.state] + (e.crew && e.state !== 'cat' ? `, crew ${e.crew[0]}/${e.crew[1]}` : '')}</i>`; if (e.tagT !== t) e.tag.innerHTML = e.tagT = t; } }
const rm = sim.remove.bind(sim); sim.remove = e => { e.tag?.remove(); rm(e); };
function camOffset(s) { // first camera spot beside the shot with a clear view of the impact
  const f = s.v.clone().normalize(), h = sim.traceAll(s.p, f, 80).find(q => !q.mod), p = s.p.clone().addScaledVector(f, h ? h.t - .05 : 3), flat = f.clone().setY(0).normalize(), side = V(flat.z, 0, -flat.x), z = 1.4 + s.a.cal / 110;
  const opts = [[1.15, -1.25, .45], [-1.15, -1.25, .45], [1.5, -.7, .3], [-1.5, -.7, .3], [.9, -1.3, 1.1], [-.9, -1.3, 1.1], [.5, -1.7, .2], [-.5, -1.7, .2]].map(([a, b, y]) => side.clone().multiplyScalar(a * z).addScaledVector(flat, b * z).add(V(0, y * z, 0)));
  return opts.find(o => { const q = p.clone().add(o), d = o.clone().negate(), l = d.length(); return q.y > .3 && !sim.traceAll(q, d.normalize(), l - .12).some(x => !x.mod || x.mod.name === 'Gun barrel'); }) || opts[0];
}
let last = performance.now(), slowF = 0, okT = 0, chaseP = null, shown = '';
function frame(now) {
  requestAnimationFrame(frame); const rdt = Math.min(.05, (now - last) / 1000); last = now; if (!rdt || document.hidden) return;
  const target = S.pause ? 0 : timeScale(rdt); ts = target; snd.rate = clamp(Math.pow(Math.max(ts, 1e-4), .22), .3, 1); sim.update(rdt * ts);
  const label = S.pause ? 'Paused' : fmt(ts); if (label !== shown) $('#speed-out').textContent = shown = label;
  const k = 1 - Math.exp(-rdt * 12); C.yaw += (C.yw - C.yaw) * k; C.pitch += (C.pw - C.pitch) * k; C.dist += (C.dw - C.dist) * k; C.t.lerp(C.tw, k);
  const dir = V(Math.sin(C.yaw) * Math.cos(C.pitch), Math.sin(C.pitch), Math.cos(C.yaw) * Math.cos(C.pitch)); let cp = C.t.clone().addScaledVector(dir, C.dist), ct = C.t.clone(); cp.y = Math.max(cp.y, .35);
  const c = S.cine; if (S.chase && c && c.phase !== 'wait' && c.phase !== 'ramp' && !ptr.size) { c.off ||= camOffset(c.s); ct = (c.p || c.s.p).clone(); cp = ct.clone().add(c.off); cp.y = Math.max(.3, cp.y); }
  if (!chaseP) chaseP = { p: cp.clone(), t: ct.clone(), w: 0 }; const chase = S.chase && c && c.phase !== 'wait'; chaseP.w = chase ? 1 : Math.max(0, chaseP.w - rdt * 1.6); const q = chaseP.w > 0 ? 1 - Math.exp(-rdt * 9) : 1; chaseP.p.lerp(cp, q); chaseP.t.lerp(ct, q); cam.position.copy(chaseP.p); if (fx.shake > .01) { cam.position.add(V(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(fx.shake * .35 * Math.min(1, ts * 3))); fx.shake *= Math.exp(-rdt * (ts > .3 ? 6 : 1.5)); } cam.lookAt(chaseP.t);
  marker.scale.setScalar(cam.position.distanceTo(marker.position) * .045); sun.target.position.set(C.t.x, 0, C.t.z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 45);
  fx.update(rdt * ts, cam, H * dpr); drawTags(); gl.render(scene, cam);
  // drop resolution if the phone cannot keep up
  if (rdt > .03) slowF++; else slowF = Math.max(0, slowF - .5); if (slowF > 45 && dpr > 1) { dpr = Math.max(1, dpr - .35); slowF = 0; resize(); }
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
listAmmo(); sim.addTank(TANKS[1], 0, 0, .25, .3); sim.addTank(TANKS[0], -6.8, -4, .15, .3); fireLabel(); requestAnimationFrame(frame);
window.armorsim = { sim, S, C, cam, TANKS, AMMO, shootAt, hang, launchAll, setAmmo, resetCam };
