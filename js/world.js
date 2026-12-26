// The two maps: a maintenance hangar (default) and the open proving ground. Everything is generated, no image files.
import * as T from '../vendor/three.module.min.js';
import { Geo } from './target.js';
import { SOFT, SOFTGL } from './fx.js';
// Skip light and shadow maths where a lamp cannot reach. The picture is identical.
{ const k = 'lights_fragment_begin', RE = 'RE_Direct( directLight,'; T.ShaderChunk[k] = T.ShaderChunk[k].replaceAll('directLight.visible && receiveShadow )', 'directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0. )').replaceAll(RE, 'if ( directLight.visible && directLight.color.r + directLight.color.g + directLight.color.b > 0. ) ' + RE); }
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const HAZE = 0xc3cac6, sunRange = V(-.55, .62, .5).normalize(), sunHangar = V(-.42, .8, .43).normalize();
export const HW = 24, HL = 34, EAVE = 9, RIDGE = 15.2, DOOR = 14, DOORH = 9.4; // half width, half length, heights, half door width
const roofY = x => EAVE + (RIDGE - EAVE) * Math.sqrt(Math.max(0, 1 - (x / HW) ** 2));
const seed = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const canvasTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const NOISE = 'float H(vec2 q){q=fract(q*vec2(.1031,.1030));q+=dot(q,q.yx+33.33);return fract((q.x+q.y)*q.x);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}';

export class World {
  constructor(scene, gl) {
    Object.assign(this, { scene, gl, q: -1, name: '', vol: new T.Scene(), fresh: true, at: V(1e9), mAt: new T.Matrix4() }); scene.fog = new T.FogExp2(HAZE, .0042);
    this.hemi = new T.HemisphereLight(0xdfe9f0, 0x7d6f55, 1.7); this.sun = new T.DirectionalLight(0xffeccb, 3.1); scene.add(this.hemi, this.sun, this.sun.target);
    const s = this.sun.shadow; this.sun.castShadow = true; Object.assign(s.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 90 }); s.bias = -.0005; s.normalBias = .025;
    this.spots = [[0xffe2b8, V(10, 10.5, 9)], [0xbfd8ff, V(-11, 10, -10)]].map(([c, o]) => { const l = new T.SpotLight(c, 0, 0, .62, .75, 1.7); l.shadow.bias = -.0004; l.shadow.normalBias = .02; l.shadow.camera.near = 2; l.shadow.camera.far = 34; l.off = o; scene.add(l, l.target); return l; });
    this.gain = { value: 1 }; this.outdoor(); this.hangar(); this.motes();
  }
  // ---------- proving ground
  outdoor() {
    const S = this.scene, gain = this.gain, sky = this.sky = new T.Mesh(new T.SphereGeometry(1800, 24, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sunRange }, h: { value: new T.Color(HAZE) }, gain }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 p;uniform vec3 s,h;uniform float gain;float H(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 d=normalize(p);float y=max(d.y,0.);vec3 c=mix(h,vec3(.2,.36,.52),pow(y,.55));vec2 q=d.xz/(y+.12)*1.5;float k=n(q)*.5+n(q*2.1)*.25+n(q*4.3)*.15+n(q*9.)*.1;c=mix(c,vec3(.86,.87,.86),smoothstep(.45,.75,k)*smoothstep(.02,.25,y)*.85);c+=vec3(1.,.85,.6)*(pow(max(dot(d,s),0.),350.)*1.5+pow(max(dot(d,s),0.),9.)*.13);gl_FragColor=vec4(c*gain,1.);
      #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = 5; S.add(sky); // drawn last, only where nothing covers it
    const gm = new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: .3 }); this.pad = { value: 0 };
    gm.onBeforeCompile = s => { s.uniforms.gain = gain; s.uniforms.conc = this.pad; s.vertexShader = 'varying vec3 W;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nW=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = `varying vec3 W;uniform float gain,conc;${NOISE}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=W.xz;float a=n(q*.07)*.55+n(q*.31)*.3+n(q*1.3)*.15,b=n(q*5.),c=n(q*23.);vec3 dirt=mix(vec3(.30,.235,.155),vec3(.43,.35,.24),b*.6+c*.4),grass=mix(vec3(.16,.19,.075),vec3(.3,.31,.13),b*.5+c*.5);
      float pad=1.-smoothstep(13.,24.,length(q)+a*9.);vec3 g=mix(dirt,grass,smoothstep(.38,.6,a)*(1.-pad*.9));float rut=smoothstep(.22,.0,abs(abs(q.x-1.5*sin(q.y*.06))-1.35))*(1.-smoothstep(60.,120.,abs(q.y)));g*=1.-.3*rut*(.6+.4*c);
      vec2 j=abs(fract(q/7.)-.5);float slab=step(abs(q.x),30.)*step(q.y,95.);g=mix(g,vec3(.42,.41,.38)*(1.-.45*smoothstep(.49,.497,max(j.x,j.y)))*(.8+.3*a),slab*conc);
      diffuseColor.rgb=g*(.85+.3*c)*gain;`); };
    const g = this.ground = new T.Mesh(new T.CircleGeometry(1500, 48).rotateX(-Math.PI / 2), gm); g.receiveShadow = true; g.renderOrder = 4; S.add(g);
    const hills = new T.PlaneGeometry(1, 1, 160, 1), hp = hills.attributes.position; for (let i = 0; i < hp.count; i++) { const a = (hp.getX(i) + .5) * Math.PI * 2, top = hp.getY(i) > 0, r = 560; hp.setXYZ(i, Math.cos(a) * r, top ? 26 + 22 * Math.sin(a * 3 + 1) + 13 * Math.sin(a * 7) + 5 * Math.sin(a * 19 + 2) + 3 * Math.sin(a * 41) : -2, Math.sin(a) * r); } hills.computeVertexNormals(); const hm = new T.MeshStandardMaterial({ color: 0x5d6644, roughness: 1, side: T.DoubleSide }); const hl = new T.Mesh(hills, hm); hl.renderOrder = 4; S.add(hl);
    const tm = new T.MeshStandardMaterial({ color: 0x36452a, roughness: 1, flatShading: true }), m = new T.Matrix4(), tr = new T.InstancedMesh(new T.ConeGeometry(1.9, 7.5, 7), tm, 150); for (let i = 0; i < 150; i++) { const a = i * 2.399, r = 85 + (i * 37 % 170), s = .7 + (i * 13 % 10) / 13; tr.setMatrixAt(i, m.makeScale(s, s * (1 + i % 3 * .15), s).setPosition(Math.cos(a) * r, 3.4 * s, Math.sin(a) * r)); } S.add(tr);
    this.far = [[hm, hm.color.clone()], [tm, tm.color.clone()]];
    // earth berm backstop and range posts
    const R = this.range = new T.Group(); S.add(R); const dirt = new T.MeshStandardMaterial({ color: 0x76634a, roughness: 1 }), berm = new T.CylinderGeometry(4, 13, 7, 40, 6, true), bp = berm.attributes.position; for (let i = 0; i < bp.count; i++) { const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); bp.setXYZ(i, x * 6 + Math.sin(z * 2 + y) * .8, y * (.8 + .16 * Math.sin(x * 1.7)), z + Math.sin(x * 3) * .7); } berm.computeVertexNormals(); const bm = new T.Mesh(berm, dirt); bm.position.set(0, 2, -48); bm.receiveShadow = true; const cap = new T.Mesh(new T.SphereGeometry(4.3, 24, 8).scale(6, .45, 1), dirt); cap.position.set(0, 4.7, -48);
    const posts = new T.InstancedMesh(new T.BoxGeometry(.12, 1.1, .12), new T.MeshStandardMaterial({ color: 0xe8e4d6 }), 24); for (let i = 0; i < 24; i++) posts.setMatrixAt(i, m.makeTranslation(i % 2 ? 19 : -19, .55, -36 + Math.floor(i / 2) * 10)); posts.castShadow = true; R.add(bm, cap, posts);
  }
  // ---------- hangar
  hangar() {
    const H = this.H = new T.Group(); this.scene.add(H); const g = new Geo(), lit = new Geo(), BAYS = 8, bay = HL * 2 / BAYS;
    const steel = 0x4d555a, dark = 0x23282b, yel = 0xd6a21c, wood = 0x8a6a42, od = 0x4a5234, red = 0x9c2a1e;
    // floor: polished concrete with slab joints, bay markings, stains and an optional planar mirror
    this.mu = { mir: { value: null }, mirM: { value: new T.Matrix4() }, mirK: { value: 0 } };
    const fm = this.fm = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, envMapIntensity: .55 });
    fm.onBeforeCompile = s => { Object.assign(s.uniforms, this.mu); s.vertexShader = 'varying vec3 W;varying vec4 mU;uniform mat4 mirM;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nW=(modelMatrix*vec4(position,1.)).xyz;mU=mirM*vec4(W,1.);');
      s.fragmentShader = `varying vec3 W;varying vec4 mU;uniform sampler2D mir;uniform float mirK;float gGloss;${NOISE}
      float ln(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a,w+a,abs(d));}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=W.xz;float a=n(q*.16)*.5+n(q*.55)*.3+n(q*2.1)*.2,fade=clamp(1.-length(fwidth(q))*9.,0.,1.),f=mix(.5,n(q*17.)*.6+n(q*43.)*.4,fade);
      vec3 col=mix(vec3(.125,.122,.115),vec3(.215,.21,.198),a)*(.86+.28*f);
      float oil=smoothstep(.64,.8,n(q*.42+7.)*.7+n(q*1.7)*.3);col*=1.-.5*oil;
      vec2 j=(fract(q/5.6667+vec2(.5))-.5)*5.6667;float jt=max(ln(j.x,.018),ln(j.y,.018));col*=1.-.6*jt;
      float x=abs(q.x),wear=smoothstep(.2,.5,n(q*3.3)*.6+f*.4+.12);
      float y=ln(x-17.6,.07)*step(abs(q.y),29.);y=max(y,ln(abs(q.y)-29.,.07)*step(x,17.67));y=max(y,ln(x-2.2,.05)*step(abs(q.y),29.)*step(.5,fract(q.y*.5)));
      col=mix(col,vec3(.62,.44,.05),y*wear*.9);
      float hz=step(17.95,x)*step(x,18.35)*step(abs(q.y),29.);col=mix(col,mix(vec3(.05),vec3(.62,.44,.05),step(.5,fract((q.x+q.y)*1.1))),hz*wear*.85);
      float tk=smoothstep(.3,.0,abs(x-1.35))*n(vec2(q.x*9.,q.y*.5))*.35;col*=1.-tk;
      diffuseColor.rgb=col;gGloss=clamp(.55+.5*a+oil*.5-jt-y*.2-f*.18,0.,1.);`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.72,.3,gGloss);').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(mirK>0.){vec2 m=mU.xy/mU.w;float w=(1.-gGloss)*.012+.0025;vec3 r=vec3(0.);for(int i=0;i<10;i++){float an=float(i)*2.4+dot(floor(mod(gl_FragCoord.xy,4.)),vec2(.25,.0625))*2.4;r+=min(texture2D(mir,m+vec2(cos(an),sin(an)*2.2)*w*sqrt(float(i)+.3)*.62).rgb,vec3(2.6));}
      float fr=.05+.95*pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),5.);totalEmissiveRadiance+=r/10.*(fr*.85+.045)*gGloss*mirK;}`); };
    const floor = this.floor = new T.Mesh(new T.PlaneGeometry(HW * 2, HL * 2).rotateX(-Math.PI / 2), fm); floor.position.y = .004; floor.receiveShadow = true; floor.renderOrder = 3; H.add(floor);
    // corrugated cladding
    const cn = new Uint8Array(64 * 4); for (let i = 0; i < 64; i++) { const s = Math.sin(i / 32 * Math.PI); cn.set([128 + 88 * Math.sign(s) * Math.pow(Math.abs(s), .6), 128, 210, 255], i * 4); } const nt = new T.DataTexture(cn, 64, 1); nt.wrapS = nt.wrapT = T.RepeatWrapping; nt.magFilter = T.LinearFilter; nt.minFilter = T.LinearMipmapLinearFilter; nt.generateMipmaps = true; nt.needsUpdate = true;
    const clad = (color, rep) => { const t = nt.clone(); t.repeat.set(rep, 1); t.needsUpdate = true; return new T.MeshStandardMaterial({ color, normalMap: t, roughness: .62, metalness: .35, side: T.DoubleSide, envMapIntensity: .7 }); };
    const wall = (w, h, x, y, z, ry, mat) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; H.add(m); return m; };
    const wm = clad(0x8d979b, 150), bmv = clad(0x7f898d, 100), dm = clad(0x5d6a66, 26);
    for (const s of [1, -1]) wall(HL * 2, EAVE + .3, s * HW, EAVE / 2, 0, -s * Math.PI / 2, wm);
    const gable = z => { const sh = new T.Shape(); sh.moveTo(-HW, 0); if (z > 0) { sh.lineTo(-DOOR, 0); sh.lineTo(-DOOR, DOORH); sh.lineTo(DOOR, DOORH); sh.lineTo(DOOR, 0); } sh.lineTo(HW, 0); for (let i = 0; i <= 24; i++) { const x = HW * Math.cos(i / 24 * Math.PI); sh.lineTo(x, roofY(x)); } const m = bmv.clone(), t = nt.clone(); t.repeat.set(2.2, 1); t.needsUpdate = true; m.normalMap = t; const w = new T.Mesh(new T.ShapeGeometry(sh), m); w.position.z = z; H.add(w); };
    gable(-HL); gable(HL);
    const rg = new T.PlaneGeometry(1, HL * 2, 32, 1), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const a = (rp.getX(i) + .5) * Math.PI, x = -HW * Math.cos(a); rp.setXYZ(i, x, roofY(x), rp.getY(i)); } rg.computeVertexNormals(); const rm = clad(0x6d777b, 170); rm.normalMap.rotation = 0; H.add(new T.Mesh(rg, rm));
    // painted dado, columns, girts, windows
    for (const s of [1, -1]) {
      g.box(s * (HW - .06), 1.5, 0, .1, 3, HL * 2, 0x47564f, 0); g.box(s * (HW - .1), 3.05, 0, .16, .14, HL * 2, 0xb9b39c, 0);
      for (let i = 0; i <= BAYS; i++) { const z = -HL + i * bay + (i === 0 ? .3 : i === BAYS ? -.3 : 0), x = s * (HW - .4); g.box(x, EAVE / 2, z, .5, EAVE, .06, steel, 0); g.box(x - .25, EAVE / 2, z, .05, EAVE, .36, steel, 0); g.box(x + .25, EAVE / 2, z, .05, EAVE, .36, steel, 0); g.box(x - .3, .65, z, .1, 1.3, .42, yel, 0); }
      for (let i = 0; i < BAYS; i++) { const z = -HL + (i + .5) * bay; lit.box(s * (HW - .04), 6.9, z, .04, 2.2, bay - 1.7, 0xffffff, 0); for (let k = -3; k <= 3; k++) g.box(s * (HW - .08), 6.9, z + k * (bay - 1.7) / 6, .08, 2.3, .05, dark, 0); for (const y of [5.8, 6.9, 8]) g.box(s * (HW - .08), y, z, .09, .06, bay - 1.6, dark, 0); }
      g.box(s * (HW - .75), 8.35, 0, .4, .5, HL * 2 - .8, 0x9a7420, 0); // crane rail
      g.cyl(s * (HW - .3), 4.2, 0, .09, .09, HL * 2, 'z', 0x9aa1a3, 0, 8); g.cyl(s * (HW - .3), 4.5, 0, .06, .06, HL * 2, 'z', 0xa1552a, 0, 8); g.box(s * (HW - .3), 5.1, 0, .3, .06, HL * 2, 0x6d7478, 0);
    }
    // arched trusses
    for (let i = 0; i <= BAYS; i++) { const z = clamp(-HL + i * bay, -HL + .3, HL - .3), N = 20, at = (k, d) => { const a = k / N * Math.PI, x = -(HW - .3 - d) * Math.cos(a); return [x, EAVE - .1 + (RIDGE - EAVE - d) * Math.sin(a)]; }, bar = ([x0, y0], [x1, y1], t) => g.box((x0 + x1) / 2, (y0 + y1) / 2, z, Math.hypot(x1 - x0, y1 - y0) + t * .5, t, t, steel, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0));
      for (let k = 0; k < N; k++) { bar(at(k, .12), at(k + 1, .12), .14); bar(at(k, 1.05), at(k + 1, 1.05), .12); bar(k % 2 ? at(k, .12) : at(k, 1.05), k % 2 ? at(k + 1, 1.05) : at(k + 1, .12), .07); } }
    for (const x of [-19, -13, -7, 0, 7, 13, 19]) g.box(x, roofY(x) - .22, 0, .1, .16, HL * 2, steel, 0);
    for (let i = 0; i < BAYS; i++) for (const s of [1, -1]) { const x = s * 9.8, a = Math.atan2(roofY(x + .1) - roofY(x - .1), .2); lit.box(x, roofY(x) - .09, -HL + (i + .5) * bay, 2.6, .03, bay - 2.6, 0xffffff, 0, 0, 0, a); }
    // high-bay lamps with soft light cones
    const cones = new Geo(), lamps = new Geo(); for (const x of [-11.5, 0, 11.5]) for (let i = 0; i < 6; i++) { const z = -26 + i * 10.4, y = 10.6; g.cyl(x, y + .35, z, .16, .62, .5, 'y', 0x2c3336, 0, 16); g.cyl(x, y + .75, z, .13, .13, .4, 'y', 0x555c5f, 0, 10); g.cyl(x, (y + .9 + roofY(x)) / 2, z, .015, .015, roofY(x) - y - .9, 'y', 0x222222, 0, 5); lamps.cyl(x, y + .11, z, .54, .54, .03, 'y', 0xffffff, 0, 16); cones.add(new T.CylinderGeometry(.5, 4.2, 10.2, 20, 1, true), 0xffffff, 0, new T.Matrix4().makeTranslation(x, y - 5, z)); }
    const shaft = (fs, side) => new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { k: { value: 1 }, ...SOFT }, vertexShader: 'varying vec3 p,nn,v;void main(){p=(modelMatrix*vec4(position,1.)).xyz;nn=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: SOFTGL + 'varying vec3 p,nn,v;uniform float k;void main(){float sf=soft(-v.z,.08);if(sf<=0.)discard;' + fs + '}' });
    this.coneM = shaft('float e=abs(dot(normalize(v),normalize(nn)));float a=pow(e,1.6)*pow(clamp(p.y/10.7,0.,1.),1.7)*.06*k*smoothstep(1.,5.,-v.z);gl_FragColor=vec4(vec3(1.,.93,.78)*a*sf,0.);');
    this.dayM = shaft('float a=smoothstep(0.,6.5,p.y)*.034*k*smoothstep(1.,7.,-v.z);gl_FragColor=vec4(vec3(.8,.92,1.)*a*sf,0.);');
    const cone = new T.Mesh(cones.build(), this.coneM), days = new Geo(); for (let i = 0; i < BAYS; i++) { const z = -HL + (i + .5) * bay; for (const k of [-1, -.5, 0, .5, 1]) { const w = (bay - 1.8) / 2 * k, a = V(-HW + .1, 8, z + w), b = V(-HW + .1, 5.8, z + w), c = V(-HW + 11, 0, z + w - 5), d = V(-HW + 7.7, 0, z + w - 3.6), wh = new T.Color(1, 1, 1); days.tri(a, b, d, wh, 0, wh); days.tri(a, d, c, wh, 0, wh); } }
    const day = new T.Mesh(days.build(), this.dayM); cone.renderOrder = day.renderOrder = 4; cone.frustumCulled = day.frustumCulled = false; this.shafts = new T.Group(); this.shafts.add(cone, day); this.vol.add(this.shafts);
    H.add(new T.Mesh(lamps.build(), this.lampM = new T.MeshBasicMaterial({ color: new T.Color(9, 7.8, 5.8), fog: false })), new T.Mesh(lit.build(), this.winM = new T.MeshBasicMaterial({ color: new T.Color(1.15, 1.4, 1.6), fog: false })));
    // sliding doors, parked open
    for (const s of [1, -1]) { for (let i = 0; i < 2; i++) { const d = new T.Mesh(new T.BoxGeometry(8.6, DOORH + .2, .16), dm); d.position.set(s * (DOOR + 4.2 + i * .9), DOORH / 2, HL - .5 - i * .35); d.castShadow = false; H.add(d); for (const y of [.4, DOORH / 2, DOORH - .3]) g.box(d.position.x, y, d.position.z - .12, 8.5, .16, .08, steel, 0); g.box(s * (DOOR + .0 + i * .9), DOORH / 2, d.position.z, .14, DOORH, .24, yel, 0); } }
    g.box(0, DOORH + .2, HL - .55, 46, .3, .9, steel, 0); for (const z of [HL - .5, HL - .85]) g.box(0, .012, z, DOOR * 2, .015, .08, dark, 0);
    // overhead crane
    { const z = -20; for (const dz of [-.7, .7]) g.box(0, 9.0, z + dz, HW * 2 - 1.4, .75, .28, yel, 0); g.box(5, 9.5, z, 1.7, .5, 1.7, 0x39424a, 0); g.cyl(5, 9.85, z, .3, .3, 1.2, 'x', 0x7c2a1c, 0, 12); for (const d of [-.12, .12]) g.cyl(5 + d, 7.9, z, .02, .02, 2.8, 'y', 0x1a1a1a, 0, 6); g.box(5, 6.4, z, .42, .5, .26, yel, 0); g.add(new T.TorusGeometry(.17, .045, 8, 14, 4.6), 0x55595c, 0, new T.Matrix4().makeRotationZ(-2.6).setPosition(5, 5.98, z)); }
    // mezzanine and offices along the back wall
    { const z = -HL + 1.7; g.box(0, 4.2, z, 40, .16, 3.2, 0x59626a, 0); g.box(0, 4.1, z + 1.55, 40, .34, .12, yel, 0); for (let i = 0; i <= 20; i++) g.box(-20 + i * 2, 4.82, z + 1.55, .05, 1.1, .05, 0xc3a13a, 0); for (const y of [4.85, 5.35]) g.box(0, y, z + 1.55, 40, .05, .05, 0xc3a13a, 0); for (let i = 0; i < 6; i++) g.box(-19 + i * 7.6, 2.05, z + 1.45, .2, 4.1, .2, steel, 0);
      for (let i = 0; i < 14; i++) g.box(20.5 + .0, .3 + i * .3, z + 1.9 + (13 - i) * .28, 1.3, .05, .28, 0x6b747b, 0); for (const x of [19.85, 21.15]) g.box(x, 2.6, z + 3.8, .06, .25, 5.6, yel, 0, -.82 + 1.64); 
      g.box(-9, 1.95, -HL + .5, 12, 3.9, .9, 0x65706c, 0); for (let i = 0; i < 4; i++) { g.box(-13.3 + i * 2.9, 2.2, -HL + .96, 2.3, 1.4, .05, dark, 0); } g.box(6, 1.1, -HL + .97, 1.1, 2.2, .06, 0x3f5560, 0); for (let i = 0; i < 5; i++) g.box(9 + i * 1.05, 1.05, -HL + .5, .95, 2.1, .7, i % 2 ? 0x596a72 : 0x52636b, 0);
      const win = new Geo(); for (let i = 0; i < 4; i++) win.box(-13.3 + i * 2.9, 2.2, -HL + .99, 2.1, 1.2, .02, 0xffffff, 0); H.add(new T.Mesh(win.build(), new T.MeshBasicMaterial({ color: new T.Color(1.5, 1.05, .55) }))); }
    this.props(g, { steel, dark, yel, wood, od, red });
    const pm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .58, metalness: .25, envMapIntensity: .8 }), pg = new T.Mesh(g.build(), pm); pg.receiveShadow = true; pg.castShadow = false; H.add(pg);
    // signage
    const sign = (w, h, x, y, z, ry, f, tw = 512, th = 256) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: canvasTex(tw, th, f), roughness: .9, transparent: true })); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; H.add(m); return m; }, font = px => `400 ${px}px Stencil1,Impact,sans-serif`;
    const banner = c => (g2, w, h) => { g2.fillStyle = c; g2.fillRect(0, 0, w, h); g2.fillStyle = '#ddd6bf'; g2.fillRect(0, h * .05, w, h * .012); g2.fillRect(0, h * .94, w, h * .012); g2.textAlign = 'center'; g2.font = font(58); g2.fillText('ARMORSIM', w / 2, h * .8); g2.lineWidth = 16; g2.strokeStyle = '#ddd6bf'; g2.beginPath(); g2.arc(w / 2, h * .4, 92, 0, 7); g2.moveTo(w / 2 - 125, h * .4); g2.lineTo(w / 2 - 50, h * .4); g2.moveTo(w / 2 + 50, h * .4); g2.lineTo(w / 2 + 125, h * .4); g2.moveTo(w / 2, h * .4 - 125); g2.lineTo(w / 2, h * .4 - 50); g2.moveTo(w / 2, h * .4 + 50); g2.lineTo(w / 2, h * .4 + 125); g2.stroke(); };
    sign(3.4, 5.6, -5.2, 8.6, -HL + .12, 0, banner('#4c1f1a'), 384, 632); sign(3.4, 5.6, 5.2, 8.6, -HL + .12, 0, banner('#263326'), 384, 632);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const n = (s > 0 ? i : 6 + i) + 1; sign(1.7, 1.7, s * (HW - .13), 2, -HL + (i + 1) * bay + bay / 2, -s * Math.PI / 2, (c, w, h) => { c.fillStyle = '#e4ddc6'; c.font = font(176); c.textAlign = 'center'; c.fillText(String(n).padStart(2, '0'), w / 2, h * .74); }, 256, 256); const f = sign(2, 1.1, s * 15.6, 0, -HL + (i + 1) * bay + bay / 2, 0, (c, w, h) => { c.fillStyle = '#c99a22'; c.globalAlpha = .75; c.font = font(196); c.textAlign = 'center'; c.fillText('B' + String(n).padStart(2, '0'), w / 2, h * .82); }); f.rotation.set(-Math.PI / 2, 0, -s * Math.PI / 2); f.position.y = .012; }
    this.scene.traverse(o => { o.matrixAutoUpdate && o.updateMatrix(); });
  }
  props(g, { steel, dark, yel, wood, od, red }) {
    const r = seed, crate = (x, y, z, w, h, d, c = wood) => { g.box(x, y + h / 2, z, w, h, d, c, 0); for (const s of [1, -1]) { for (const t of [-.42, .42]) g.box(x + t * w, y + h / 2, z + s * (d / 2 + .012), .07, h, .025, 0x6d5232, 0); for (const t of [.06, h - .06]) g.box(x, y + t, z + s * (d / 2 + .012), w, .07, .026, 0x6d5232, 0); for (const t of [-.42, .42]) g.box(x + s * (w / 2 + .012), y + h / 2, z + t * d, .025, h, .07, 0x6d5232, 0); } };
    const drum = (x, y, z, c) => { g.cyl(x, y + .44, z, .29, .29, .88, 'y', c, 0, 18); for (const k of [.02, .3, .58, .86]) g.cyl(x, y + k, z, .305, .305, .035, 'y', c, 0, 18); }, pallet = (x, z) => { for (const k of [-.5, 0, .5]) g.box(x + k, .06, z, .1, .1, 1.2, 0x7a6040, 0); for (let i = 0; i < 6; i++) g.box(x, .125, z - .5 + i * .2, 1.2, .025, .14, 0x93744b, 0); };
    const lathe = (pts, k, c, x, y, z, axis) => { const m = new T.Matrix4(); if (axis === 'z') m.makeRotationX(Math.PI / 2); if (axis === 'x') m.makeRotationZ(-Math.PI / 2); g.add(new T.LatheGeometry(pts.map(([a, b]) => new T.Vector2(b * k, a * k)), 24), c, 0, m.setPosition(x, y, z)); };
    const AP = [[0, 0], [0, .46], [.12, .5], [.3, .5], [.32, .515], [.5, .515], [.52, .5], [2.5, .5], [3, .47], [3.6, .36], [4.1, .2], [4.45, .03], [4.5, 0]];
    // right wall: shell display from 88 mm up to the 800 mm Gustav round
    { const z0 = -9; g.box(21.9, .1, z0 + 3.2, 2.2, .2, 9.4, 0x3b4145, 0); g.box(20.85, .16, z0 + 3.2, .06, .1, 9.4, yel, 0); let z = z0 - .8; for (const [d, c] of [[.088, 0x2e3133], [.128, 0x2e3133], [.155, od], [.203, od], [.283, 0x57606a], [.406, 0x3f4a54], [.6, 0x5c5a45], [.8, 0x4a5058]]) { z += d * .5 + .28; lathe(AP, d, c, 21.9, .2, z, 'y'); g.cyl(21.9, .2 + d * .42, z, d * .52, d * .52, d * .14, 'y', 0xb0763a, 0, 24); g.cyl(21.9, .2 + d * 2.3, z, d * .503, d * .503, d * .1, 'y', red, 0, 24); g.box(20.95, .32, z, .02, .12, Math.max(.16, d * .8), 0xd9d3bd, 0); z += d * .5 + .3; } }
    // crates, drums and road wheels
    for (const [x, z] of [[-21.6, -24], [-21.8, 4.4], [21.8, 14.5], [21.7, -20]]) { crate(x, 0, z, 1.7, .9, 1.2); crate(x + .1, .9, z + .05, 1.5, .8, 1.1, 0x7d6440); crate(x, 0, z + 1.7, 1.3, .7, 1.3, od); r() > .5 && crate(x, .7, z + 1.7, 1.1, .5, 1.1, od); }
    for (const [x, z] of [[-21.9, -15.5], [21.6, 21]]) { pallet(x, z); pallet(x, z + 1.4); for (const [a, b] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) { drum(x + a, .14, z + b, r() > .4 ? 0x2f4a5c : red); drum(x + a, .14, z + 1.4 + b, 0x46503a); } drum(x, 1.03, z, 0x2f4a5c); }
    for (let k = 0; k < 3; k++) for (let i = 0; i < 4 + k % 2; i++) { const x = -21.7, z = 11 + k * 1.15; g.cyl(x, .12 + i * .23, z, .44, .44, .19, 'y', 0x1c1c1a, 0, 24); g.cyl(x, .12 + i * .23, z, .33, .33, .2, 'y', od, 0, 20); g.cyl(x, .12 + i * .23, z, .12, .12, .22, 'y', dark, 0, 10); }
    // left wall: workbench, tool board, cabinets
    { const x = -22.7, z = -4; g.box(x, .9, z, 1.1, .08, 6, 0x7a5c38, 0); for (const k of [-2.9, -1, 1, 2.9]) for (const a of [-.45, .45]) g.box(x + a, .43, z + k, .08, .86, .08, steel, 0); g.box(x, .3, z, .95, .04, 5.8, 0x59626a, 0); g.box(-23.8, 1.95, z, .06, 1.5, 5.6, 0x31424a, 0); for (let i = 0; i < 26; i++) g.box(-23.74, 1.6 + (i % 3) * .38 + r() * .08, z - 2.6 + i * .2, .03, .14 + r() * .24, .035 + r() * .04, i % 4 ? 0xb8bcbe : red, 0, (r() - .5) * .3); g.box(x + .2, 1.08, z - 2.2, .22, .26, .34, 0x2c5a78, 0); g.cyl(x + .1, 1.02, z + .6, .08, .1, .16, 'y', red, 0, 12); for (let i = 0; i < 7; i++) g.box(x - .2 + r() * .4, .98 + r() * .05, z - 1 + i * .55, .2 + r() * .25, .1 + r() * .16, .16 + r() * .2, [0x8a8f92, 0x4a5234, 0x2f4a5c, 0xb58a35][i % 4], 0, 0, r()); for (let i = 0; i < 3; i++) g.box(x - .1, .5, z - 2 + i * 1.6, .7, .34, .8, [od, wood, od][i], 0);
      for (let i = 0; i < 3; i++) { const zz = -9.4 + i * .98; g.box(-22.9, .62, zz, .75, 1.05, .9, red, 0); for (let k = 0; k < 5; k++) { g.box(-22.515, .24 + k * .2, zz, .02, .17, .82, 0xb23a2b, 0); g.box(-22.49, .29 + k * .2, zz, .03, .02, .5, 0xc9cdd0, 0); } g.box(-22.9, 1.17, zz, .78, .05, .93, dark, 0); } }
    // engine on a stand, spare barrel on trestles, compressor, ladder
    { const x = -21.4, z = 19; for (const a of [-.5, .5]) for (const b of [-.8, .8]) { g.box(x + a, .35, z + b, .08, .7, .08, yel, 0); } g.box(x, .7, z, 1.1, .08, 1.8, yel, 0); g.box(x, 1.05, z, .55, .6, 1.5, 0x6b7074, 0); for (const s of [1, -1]) for (let i = 0; i < 6; i++) { g.cyl(x + s * .3, 1.35, z - .6 + i * .24, .1, .11, .34, 'y', 0x8d9396, 0, 12); g.cyl(x + s * .52, 1.12, z - .6 + i * .24, .035, .035, .3, 'x', 0x7a4a2e, 0, 8); } for (const s of [1, -1]) g.cyl(x + s * .66, 1.12, z, .07, .07, 1.5, 'z', 0x7a4a2e, 0, 10); g.cyl(x, 1.05, z + .85, .3, .3, .1, 'z', dark, 0, 20); }
    for (const z of [24, 27.6]) { g.box(22, .45, z, 1.1, .12, .14, wood, 0); for (const a of [-.45, .45]) g.box(22 + a, .22, z, .1, .45, .1, wood, 0); } g.cyl(21.8, .62, 25.6, .1, .15, 5.6, 'z', od, 0, 18); g.cyl(22.2, .6, 25.4, .07, .1, 4.8, 'z', 0x3a3f42, 0, 18); g.cyl(21.8, .62, 22.75, .16, .16, .3, 'z', od, 0, 16);
    g.cyl(-22, .75, 24.5, .35, .35, 1.5, 'z', 0x2f5f86, 0, 20); g.box(-22, 1.25, 24.3, .5, .4, .7, 0x3a3f42, 0); for (const b of [-.5, .5]) g.cyl(-22, .22, 24.5 + b, .2, .2, .7, 'x', 0x1a1a1a, 0, 14);
    for (const a of [-.25, .25]) g.box(-23.2, 2.4, 27.5 + a, .06, 4.8, .06, yel, 0, 0, 0, .14); for (let i = 0; i < 13; i++) g.box(-22.9 - (i * .36 + .3 - 0) * .14 + .0, .3 + i * .36, 27.5, .04, .04, .5, yel, 0);
    for (const [x, z] of [[23.5, -30], [23.5, 7.6], [-23.5, -28.6], [-23.5, 8.3], [23.5, 31.5]]) { g.cyl(x, 1.1, z, .09, .09, .5, 'y', 0xc0261a, 0, 14); g.cyl(x, 1.4, z, .03, .05, .12, 'y', dark, 0, 8); g.box(x + Math.sign(x) * .1, 1.2, z, .04, .9, .4, 0xe6e0cf, 0); }
    for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const x = s * 18.9, z = -25 + i * 12.6; g.cyl(x, .5, z, .05, .05, 1, 'y', yel, 0, 10); g.cyl(x, .03, z, .18, .2, .06, 'y', dark, 0, 14); }
    // floodlight stands
    for (const [x, z, a] of [[-19.6, -27, .7], [19.6, -27, -.7]]) { for (const k of [0, 2.1, 4.2]) g.box(x + Math.sin(k) * .4, .5, z + Math.cos(k) * .4, .05, 1.1, .05, dark, 0, Math.cos(k) * -.7, 0, Math.sin(k) * .7); g.cyl(x, 1.9, z, .035, .035, 2.6, 'y', 0x8d9396, 0, 8); for (const k of [-.36, .36]) g.box(x + k, 3.2, z, .6, .42, .18, yel, 0, .2, a); }
  }
  motes() { const n = 260, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (seed() - .5) * 30; p[i * 3 + 1] = seed() * 8; p[i * 3 + 2] = (seed() - .5) * 30; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); this.moteM = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, H: { value: 800 } }, vertexShader: 'uniform float t,H;varying float a;void main(){vec3 p=position;p.x+=sin(t*.07+p.z*3.)*1.2;p.y=mod(p.y+t*.05*sin(p.x*9.)+sin(t*.2+p.x)*.2,8.);p.z+=cos(t*.06+p.x*2.)*1.2;vec4 m=modelViewMatrix*vec4(p,1.);a=smoothstep(.4,2.,-m.z)*(.5+.5*sin(t*.7+position.x*40.));gl_Position=projectionMatrix*m;gl_PointSize=clamp(H*.012/-m.z,1.,5.);}', fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(1.,.93,.8)*a*.22*smoothstep(.5,.1,d),1.);}' }); this.mote = new T.Points(g, this.moteM); this.mote.frustumCulled = false; this.H.add(this.mote); }
  // ---------- switching
  set(name) {
    this.name = name; const h = name === 'hangar'; this.H.visible = this.shafts.visible = h; this.range.visible = !h; this.fresh = true; this.dir = h ? sunHangar : sunRange; this.at.set(1e9, 0, 0);
    this.gain.value = h ? 2.1 : 1; this.pad.value = h ? 1 : 0; this.far.forEach(([m, c]) => m.color.copy(c).multiplyScalar(h ? 2 : 1)); this.scene.fog.density = h ? .0036 : .0042;
    this.sun.color.set(h ? 0xfff0d8 : 0xffeccb); this.sun.intensity = h ? 1.75 : 3.1; this.hemi.color.set(h ? 0xcfdbe4 : 0xdfe9f0); this.hemi.groundColor.set(h ? 0x5e564a : 0x7d6f55); this.hemi.intensity = h ? .2 : 1.25; this.spots.forEach((l, i) => l.intensity = h ? [520, 330][i] : 0);
    // bounds: where targets may stand, room: solid walls for shells and wrecks
    this.bounds = h ? { x0: -16.5, x1: 16.5, z0: -26, z1: 27 } : { x0: -60, x1: 60, z0: -38, z1: 60 }; this.room = h ? { x: HW - .15, z: HL - .15, roof: roofY, door: DOOR, doorH: DOORH } : null; this.bake();
  }
  bake() { // capture the empty map as image-based lighting
    const gl = this.gl, hide = []; this.scene.children.forEach(o => { if (o.isGroup && o !== this.H && o !== this.range || o.isPoints) { if (o.visible) hide.push(o); o.visible = false; } }); this.mote.visible = false; const mk = this.mu.mirK.value; this.mu.mirK.value = 0; this.scene.environment = null; this.ibl?.dispose();
    const rt = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType }), cc = new T.CubeCamera(.1, 2400, rt); cc.position.set(0, 2.6, 0); this.scene.add(cc); const tm = gl.toneMapping; gl.toneMapping = T.NoToneMapping; cc.update(gl, this.scene); gl.toneMapping = tm; cc.removeFromParent(); const pm = new T.PMREMGenerator(gl); this.ibl = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose(); this.scene.environment = this.ibl.texture; this.scene.environmentIntensity = this.name === 'hangar' ? .5 : .5;
    hide.forEach(o => o.visible = true); this.mote.visible = true; this.mu.mirK.value = mk;
  }
  quality(q) {
    this.q = q; this.fresh = true; const s = this.sun.shadow, m = [1024, 2048, 4096][q]; if (s.mapSize.x !== m) { s.mapSize.set(m, m); s.map?.dispose(); s.map = null; } s.radius = q > 1 ? 2.2 : 1.5; this.spots.forEach((l, i) => { l.castShadow = q > 1 || q === 1 && i === 0; const k = q > 1 ? 2048 : 1024; if (l.shadow.mapSize.x !== k) { l.shadow.mapSize.set(k, k); l.shadow.map?.dispose(); l.shadow.map = null; } }); this.coneM.uniforms.k.value = this.dayM.uniforms.k.value = 1;
    if (q > 1 && !this.mrt) { this.mrt = new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType, samples: 0 }); this.mcam = new T.PerspectiveCamera(); this.mu.mir.value = this.mrt.texture; } this.mu.mirK.value = q > 1 ? 1 : 0;
  }
  tick(dt, t, H) { // lights follow the point of interest so shadows stay sharp
    this.moteM.uniforms.t.value += dt; this.moteM.uniforms.H.value = H; const c = V(t.x, 0, t.z); if (c.distanceToSquared(this.at) < 1e-5) return; this.at.copy(c); this.fresh = true; this.sun.target.position.copy(c); this.sun.position.copy(c).addScaledVector(this.dir, 45); this.spots.forEach(l => { l.target.position.set(c.x, .8, c.z); l.position.copy(c).add(l.off); l.position.x = clamp(l.position.x, -HW + 2, HW - 2); }); this.mote.position.set(c.x, 0, c.z);
  }
  mirror(cam, w, h, still) { // render the room upside down for the polished floor
    if (this.q < 2 || this.name !== 'hangar' || cam.position.y < .05) return; const gl = this.gl, m = this.mcam, W = w >> 1, H = h >> 1; const re = this.mrt.width !== W || this.mrt.height !== H; if (re) this.mrt.setSize(W, H);
    cam.updateMatrixWorld(); if (still && !re && this.mOK && this.mAt.equals(cam.matrixWorld)) return; this.mAt.copy(cam.matrixWorld); this.mOK = true; const p = cam.position, f = V(0, 0, -1).applyQuaternion(cam.quaternion), u = V(0, 1, 0).applyQuaternion(cam.quaternion); f.y *= -1; u.y *= -1; m.position.set(p.x, -p.y, p.z); m.up.copy(u); m.lookAt(m.position.clone().add(f)); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.near = cam.near; m.far = cam.far; m.updateMatrixWorld();
    this.mu.mirM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    this.floor.visible = this.ground.visible = false; gl.setRenderTarget(this.mrt); gl.clear(); gl.render(this.scene, m); if (this.smoke?.visible) { const ac = gl.autoClear; this.shafts.visible = gl.autoClear = false; SOFT.vR.value.z = 0; SOFT.vk.value = .5; gl.render(this.vol, m); this.shafts.visible = true; gl.autoClear = ac; } gl.setRenderTarget(null); this.floor.visible = this.ground.visible = true;
  }
  clampCam(p) { p.y = Math.max(p.y, .3); if (!this.room) return p; p.x = clamp(p.x, -HW + .7, HW - .7); p.z = clamp(p.z, -HL + .7, 80); p.y = Math.min(p.y, p.z > HL - .5 ? 30 : roofY(p.x) - 1.4); if (p.z > HL - 1.2 && p.z < HL + 1) { p.x = clamp(p.x, -DOOR + .5, DOOR - .5); p.y = Math.min(p.y, DOORH - .5); } return p; }
}
