// HDR post chain: ambient occlusion, bloom, tone mapping, vignette. Renders straight to screen on low quality.
import * as T from '../vendor/three.module.min.js';
import { SOFT } from './fx.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fs, o = {}) => new T.ShaderMaterial({ uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, depthTest: false, depthWrite: false, ...o });
const LV = 5;
export class Post {
  constructor(gl, vol, aa) { // vol: scene with smoke and light beams. aa: the canvas itself is antialiased (low quality only)
    this.gl = gl; this.vol = vol; this.aa = aa; this.last = new T.Matrix4(); this.q = 0; this.w = this.h = 0; this.sc = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc.add(this.quad);
    const v2 = () => new T.Vector2();
    // Normal-aware AO from depth alone. Half resolution, spiral of 9 taps, 3-tap-wide depth-aware blur.
    this.ao = pass({ D: null, px: v2(), P: new T.Matrix4(), rad: .55 }, `uniform sampler2D D;uniform vec2 px;uniform mat4 P;uniform float rad;
      vec3 vp(vec2 q){vec3 c=vec3(q,texture2D(D,q).r)*2.-1.;float z=P[3][2]/(c.z+P[2][2]);return vec3(c.x*z/P[0][0],c.y*z/P[1][1],-z);}
      void main(){vec3 p=vp(u);if(p.z<-70.){gl_FragColor=vec4(1.);return;}
      vec3 r=vp(u+vec2(px.x,0.)),l=vp(u-vec2(px.x,0.)),t=vp(u+vec2(0.,px.y)),b=vp(u-vec2(0.,px.y));
      vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b,n=normalize(cross(dx,dy));
      float a0=dot(floor(mod(gl_FragCoord.xy,4.)),vec2(.25,.0625))*6.2832+.2,s=min(.12,rad*P[1][1]*.5/-p.z),o=0.;
      for(int i=0;i<9;i++){float f=(float(i)+.5)/9.,a=a0+float(i)*2.399;vec3 q=vp(u+vec2(cos(a)*P[0][0]/P[1][1],sin(a))*s*f)-p;float d=dot(q,q);o+=max(0.,dot(q,n)-.012+p.z*.0006)/(d+.02)*max(0.,1.-d/(rad*rad*1.4));}
      gl_FragColor=vec4(vec3(clamp(1.-o*.17,0.,1.)),1.);}`);
    this.blur = pass({ A: null, D: null, px: v2(), nf: v2() }, `uniform sampler2D A,D;uniform vec2 px,nf;float z(vec2 q){float d=texture2D(D,q).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
      void main(){float c=z(u),s=0.,w=0.;for(int x=-2;x<2;x++)for(int y=-2;y<2;y++){vec2 q=u+(vec2(x,y)+.5)*px;float k=max(.001,1.-abs(z(q)-c)/(c*.03+.02));s+=texture2D(A,q).r*k;w+=k;}gl_FragColor=vec4(vec3(s/w),1.);}`);
    this.down = pass({ A: null, S: null, px: v2(), th: 0 }, `uniform sampler2D A,S;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2){vec3 s=texture2D(A,u+vec2(x,y)*px).rgb;if(th>0.){vec4 k=texture2D(S,u+vec2(x,y)*px);s=min(s*(1.-min(k.a,1.))+k.rgb,vec3(24.));float l=max(s.r,max(s.g,s.b));s*=max(0.,l-th)/max(l,.001);}c+=s;}gl_FragColor=vec4(c*.25,1.);}`);
    this.up = pass({ A: null, px: v2() }, 'uniform sampler2D A;uniform vec2 px;void main(){vec3 c=texture2D(A,u).rgb*4.;c+=(texture2D(A,u+vec2(px.x,0.)).rgb+texture2D(A,u-vec2(px.x,0.)).rgb+texture2D(A,u+vec2(0.,px.y)).rgb+texture2D(A,u-vec2(0.,px.y)).rgb)*2.;c+=texture2D(A,u+px).rgb+texture2D(A,u-px).rgb+texture2D(A,u+vec2(px.x,-px.y)).rgb+texture2D(A,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.,1.);}', { blending: T.AdditiveBlending, transparent: true });
    this.out = pass({ A: null, B: null, O: null, S: null, D: null, hp: v2(), nf: v2(), ao: 0, bl: .09, vig: .3, time: 0 }, `uniform sampler2D A,B,O,S,D;uniform vec2 hp,nf;uniform float ao,bl,vig,time;float z(vec2 q){float d=texture2D(D,q).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
      vec4 haze(){vec2 b=(floor(u/hp-.5)+.5)*hp,t=u;float c=z(u),m=1e9,w=0.;for(int i=0;i<4;i++){vec2 q=b+hp*vec2(i&1,i>>1);float e=abs(z(q)-c);w=max(w,e);if(e<m){m=e;t=q;}}return texture2D(S,w>c*.03+.05?t:u);}
      void main(){vec3 c=texture2D(A,u).rgb;if(ao>0.){float o=texture2D(O,u).r,l=dot(c,vec3(.3,.6,.1));c*=mix(1.,o,ao*(1.-smoothstep(1.2,3.,l)));}
      vec4 k=haze();c=c*(1.-min(k.a,1.))+k.rgb;c+=texture2D(B,u).rgb*bl;vec2 q=u-.5;c*=1.-vig*smoothstep(.1,.62,dot(q,q)*1.35);gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;}`);
  }
  free() { for (const t of [this.rt, this.vrt, this.aoA, this.aoB, ...(this.mips || [])]) t?.dispose(); this.rt = this.vrt = this.aoA = this.aoB = null; this.mips = null; }
  size(w, h, q) {
    if (w === this.w && h === this.h && q === this.q) return; this.free(); Object.assign(this, { w, h, q, fresh: true }); if (!q && this.aa) return;
    const mk = (a, b, o) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: false, ...o });
    this.rt = mk(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 2 }); this.vrt = mk(w / 2, h / 2); this.rt.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    if (q > 1) { this.aoA = mk(w / 2, h / 2, { type: T.UnsignedByteType }); this.aoB = mk(w / 2, h / 2, { type: T.UnsignedByteType }); }
    this.mips = Array.from({ length: LV }, (_, i) => mk(w >> (i + 1), h >> (i + 1)));
  }
  run(m, target) { this.quad.material = m; this.gl.setRenderTarget(target); this.gl.render(this.sc, this.cam); }
  render(scene, cam, near = false, still = false) { // still: nothing solid moved, so last frame's occlusion is still right
    const gl = this.gl, ac = gl.autoClear, S = SOFT; if (!this.rt) { gl.setRenderTarget(null); gl.render(scene, cam); gl.autoClear = false; S.vR.value.z = 0; S.vk.value = 1; gl.render(this.vol, cam); gl.autoClear = ac; return; }
    gl.setRenderTarget(this.rt); gl.clear(); gl.render(scene, cam); gl.autoClear = false; const D = this.rt.depthTexture, U = m => m.uniforms, V = this.vrt;
    S.vD.value = D; S.vR.value.set(1 / V.width, 1 / V.height, 1); S.vN.value.set(cam.near, cam.far); S.vk.value = .5; const cc = gl.getClearColor(new T.Color()), ca = gl.getClearAlpha(); gl.setClearColor(0, 0); gl.setRenderTarget(V); gl.clear(); gl.render(this.vol, cam); gl.setClearColor(cc, ca); S.vD.value = null;
    still &&= !this.fresh && near === this.near && this.last.equals(cam.matrixWorld) && this.fov === cam.fov; this.fresh = false; this.near = near; this.last.copy(cam.matrixWorld); this.fov = cam.fov;
    if (this.aoA && !still) { const a = U(this.ao), b = U(this.blur); a.D.value = b.D.value = D; a.rad.value = near ? .16 : .55; a.px.value.set(1 / this.w, 1 / this.h); a.P.value.copy(cam.projectionMatrix); this.run(this.ao, this.aoA); b.A.value = this.aoA.texture; b.px.value.set(2 / this.w, 2 / this.h); b.nf.value.set(cam.near, cam.far); this.run(this.blur, this.aoB); }
    const d = U(this.down), p = U(this.up); let src = this.rt;
    if (this.q) this.mips.forEach((m, i) => { d.A.value = src.texture; d.px.value.set(.5 / src.width, .5 / src.height); d.S.value = V.texture; d.th.value = i ? 0 : 1.15; this.run(this.down, m); src = m; });
    if (this.q) for (let i = LV - 1; i > 0; i--) { p.A.value = this.mips[i].texture; p.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); this.run(this.up, this.mips[i - 1]); }
    const o = U(this.out); o.A.value = this.rt.texture; o.B.value = this.mips[0].texture; o.O.value = this.aoB?.texture || null; o.S.value = V.texture; o.D.value = D; o.hp.value.set(1 / V.width, 1 / V.height); o.nf.value.set(cam.near, cam.far); o.bl.value = this.q ? .09 : 0; o.vig.value = this.q ? .3 : 0; o.ao.value = this.aoB ? .9 : 0; o.time.value = Math.random() * 90; this.run(this.out, null); gl.autoClear = ac;
  }
}
