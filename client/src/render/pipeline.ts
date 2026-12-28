import * as THREE from 'three';
import { worldUniforms } from '../world/material.ts';

export interface Quality { scale: number; msaa: number; bloom: boolean; mirror: boolean; ghost: boolean; crt: boolean }
/** Objects on this layer are left out of the wet-road mirror (glow quads, particles that would double up). */
export const NO_MIRROR = 1;
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const VS = 'varying vec2 v; void main(){ v = position.xy*0.5+0.5; gl_Position = vec4(position.xy,0.0,1.0); }';
const pass = (fs: string, u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v; ${fs}`, uniforms: u, depthTest: false, depthWrite: false });

/**
 * Draws the scene the way the era's games did: smaller than the screen, bright things bleeding into the night, shadows
 * pushed purple and lights pushed amber. Resolution scale is the main performance lever.
 */
export class Pipeline {
  main: THREE.WebGLRenderTarget; private a: THREE.WebGLRenderTarget; private b: THREE.WebGLRenderTarget; private hist: THREE.WebGLRenderTarget[]; mirror: THREE.WebGLRenderTarget; private flip = 0;
  private quad = new THREE.Mesh(tri); private sc = new THREE.Scene(); private oc = new THREE.Camera(); private vcam = new THREE.PerspectiveCamera(); w = 1; h = 1; calls = 0; tris = 0; q: Quality = { scale: 1, msaa: 4, bloom: true, mirror: true, ghost: false, crt: false };
  private bright = pass('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); for(int i=0;i<4;i++){ vec2 o = vec2(i<2?-1.0:1.0, (i==0||i==2)?-1.0:1.0); c += min(texture2D(t, v+o*px).rgb, vec3(6.0)); } c *= 0.25; float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(0.55,1.5,l),1.0); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
  private blur = pass('uniform sampler2D t; uniform vec2 d; void main(){ vec3 c = texture2D(t,v).rgb*0.196; c += (texture2D(t,v+d*1.41).rgb+texture2D(t,v-d*1.41).rgb)*0.297; c += (texture2D(t,v+d*3.29).rgb+texture2D(t,v-d*3.29).rgb)*0.094; c += (texture2D(t,v+d*6.2).rgb+texture2D(t,v-d*6.2).rgb)*0.02; gl_FragColor = vec4(c,1.0); }', { t: { value: null }, d: { value: new THREE.Vector2() } });
  private mix = pass('uniform sampler2D t, p; uniform float k; void main(){ gl_FragColor = vec4(mix(min(texture2D(t,v).rgb,vec3(4.0)), texture2D(p,v).rgb, k),1.0); }', { t: { value: null }, p: { value: null }, k: { value: 0.35 } });
  final = pass(`uniform sampler2D t, bl; uniform float bk, crt, time, fade, speed; uniform vec2 res;
    vec3 grade(vec3 c){ c *= 1.18; c = c/(1.0+c*0.32); float l = dot(c, vec3(0.3,0.55,0.15)); c = mix(vec3(l), c, 1.16); c += vec3(0.014,0.004,0.03)*(1.0-smoothstep(0.0,0.35,l)); c *= mix(vec3(0.94,0.93,1.1), vec3(1.07,1.0,0.88), smoothstep(0.04,0.6,l)); c = pow(max(c,0.0), vec3(1.0/2.2)); return mix(c, c*c*(3.0-2.0*c), 0.32); }
    void main(){ vec2 u = v; vec2 q = u-0.5; float r2 = dot(q,q); if(crt > 0.5) u = 0.5 + q*(1.0+r2*0.1);
      vec3 c; float ca = crt > 0.5 ? 0.0012 : speed*0.0022*r2*4.0; if(ca > 0.00005){ vec2 o = q*ca*2.0; c = vec3(texture2D(t,u+o).r, texture2D(t,u).g, texture2D(t,u-o).b); } else c = texture2D(t,u).rgb;
      if(speed > 0.02){ vec3 s = vec3(0.0); for(int i=1;i<5;i++) s += min(texture2D(t, 0.5+(u-0.5)*(1.0-float(i)*0.011*speed)).rgb,vec3(3.0)); c = mix(c, s*0.25, smoothstep(0.05,0.34,r2)*min(1.0,speed)); }
      c += texture2D(bl,u).rgb*bk; c = grade(c); c *= 1.0-r2*0.62; float n = fract(sin(dot(gl_FragCoord.xy+time*61.0,vec2(12.9898,78.233)))*43758.5453); c += (n-0.5)*0.022;
      if(crt > 0.5){ c *= 0.86+0.14*sin(u.y*res.y*3.14159); c *= vec3(1.0)+0.05*vec3(sin(gl_FragCoord.x*2.1),sin(gl_FragCoord.x*2.1+2.1),sin(gl_FragCoord.x*2.1+4.2)); c *= 1.12; if(u.x<0.0||u.x>1.0||u.y<0.0||u.y>1.0) c = vec3(0.0); } gl_FragColor = vec4(c*fade,1.0); }`,
    { t: { value: null }, bl: { value: null }, bk: { value: 0.6 }, crt: { value: 0 }, time: { value: 0 }, fade: { value: 1 }, speed: { value: 0 }, res: { value: new THREE.Vector2() } });

  constructor(readonly r: THREE.WebGLRenderer) {
    r.autoClear = false; r.info.autoReset = false; const hf = { type: THREE.HalfFloatType, depthBuffer: false } as const; this.main = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }); this.a = new THREE.WebGLRenderTarget(2, 2, hf); this.b = new THREE.WebGLRenderTarget(2, 2, hf); this.hist = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, hf)); this.mirror = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }); this.sc.add(this.quad); this.quad.frustumCulled = false;
  }
  configure(q: Quality, w: number, h: number) {
    this.q = q; this.r.setPixelRatio(1); const dpr = Math.min(devicePixelRatio || 1, 1.5); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); this.w = Math.max(2, Math.round(w * dpr * q.scale)); this.h = Math.max(2, Math.round(h * dpr * q.scale));
    if (this.main.samples !== q.msaa) { this.main.dispose(); this.main = new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: q.msaa }); } this.main.setSize(this.w, this.h); const qw = Math.max(2, this.w >> 2), qh = Math.max(2, this.h >> 2); this.a.setSize(qw, qh); this.b.setSize(qw, qh); this.mirror.setSize(Math.max(2, this.w * 0.42 | 0), Math.max(2, this.h * 0.42 | 0)); for (const x of this.hist) x.setSize(q.ghost ? this.w : 2, q.ghost ? this.h : 2); this.final.uniforms.res.value.set(this.w, Math.min(480, this.h)); this.final.uniforms.crt.value = q.crt ? 1 : 0;
  }
  private blit(m: THREE.Material, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.oc); }
  /** Mirror pass for flat wet ground at height `y`. */
  private reflect(scene: THREE.Scene, cam: THREE.PerspectiveCamera, y: number) {
    const v = this.vcam, p = cam.getWorldPosition(new THREE.Vector3()), f = cam.getWorldDirection(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    v.position.set(p.x, 2 * y - p.y, p.z); v.up.set(up.x, -up.y, up.z); v.lookAt(p.x + f.x, 2 * y - p.y - f.y, p.z + f.z); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse); v.updateMatrixWorld(true); v.layers.set(0);
    worldUniforms.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); worldUniforms.uMirrorOn.value = 0; worldUniforms.uMirror.value = null; this.r.setRenderTarget(this.mirror); this.r.clear(); this.r.render(scene, v); worldUniforms.uMirror.value = this.mirror.texture;
  }
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, o: { mirrorY: number | null; speed: number; time: number }) {
    const r = this.r, q = this.q; r.info.reset(); cam.layers.enable(NO_MIRROR); cam.updateMatrixWorld(); const m = q.mirror && o.mirrorY !== null; if (m) this.reflect(scene, cam, o.mirrorY!); worldUniforms.uMirrorOn.value = m ? 1 : 0;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); this.calls = r.info.render.calls; this.tris = r.info.render.triangles; let src = this.main.texture;
    if (q.ghost) { const n = this.hist[this.flip ^= 1], p = this.hist[this.flip ^ 1]; this.mix.uniforms.t.value = src; this.mix.uniforms.p.value = p.texture; this.blit(this.mix, n); src = n.texture; }
    if (q.bloom) { this.bright.uniforms.t.value = src; this.bright.uniforms.px.value.set(1 / this.w, 1 / this.h); this.blit(this.bright, this.a); for (let i = 0; i < 2; i++) { const s = 1 + i * 1.6; this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.d.value.set(s / this.a.width, 0); this.blit(this.blur, this.b); this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.d.value.set(0, s / this.a.height); this.blit(this.blur, this.a); } }
    const u = this.final.uniforms; u.t.value = src; u.bl.value = this.a.texture; u.bk.value = q.bloom ? 0.62 : 0; u.speed.value = o.speed; u.time.value = o.time % 10; this.blit(this.final, null);
  }
}
