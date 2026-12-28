import * as THREE from 'three';
import { lamps } from '@shared/world/layout.ts';
import { groundY } from '@shared/world/terrain.ts';
import { lampColor, NIGHT } from './lit.ts';

/**
 * Light halos and the wet-road light streaks, the heart of the look. A streak is not a reflection pass: each light gets
 * one ground quad placed where its mirror image would fall for the current camera. All lamps in the city: 2 draw calls.
 */
const common = `attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aEx; varying vec2 p; varying vec3 vC; varying vec3 vW; uniform float uFogD;`;
const haloVS = `${common} void main(){ p = position.xy; vec4 mv = viewMatrix*vec4(aPos.xyz,1.0); float d = length(mv.xyz); float f = exp(-uFogD*uFogD*d*d*0.55);
  float facing = 1.0; if(abs(aEx.w) > 0.5){ vec3 to = normalize(cameraPosition-aPos.xyz); facing = smoothstep(-0.1,0.55,dot(to.xz, aEx.xy)); }
  vC = aCol.rgb*f*facing; vW = aPos.xyz; float s = aPos.w*(1.0+d*0.012); mv.xy += position.xy*s; mv.z += 0.25; gl_Position = projectionMatrix*mv; if(f*facing < 0.01) gl_Position = vec4(2.0,2.0,2.0,1.0); }`;
const haloFS = `varying vec2 p; varying vec3 vC; void main(){ float d = length(p); if(d>1.0) discard; float g = pow(1.0-d,3.2)*0.55 + smoothstep(0.24,0.04,d)*0.9; gl_FragColor = vec4(vC*g,1.0); }`;
const streakVS = `${common} void main(){ p = position.xy; vec2 to = cameraPosition.xz-aPos.xz; float dist = length(to); vec2 dir = to/max(dist,0.01); float gy = aEx.z; float h = max(aPos.y-gy,0.05), ch = cameraPosition.y-gy;
  float k = h/(h+max(ch,0.05)); vec2 r = aPos.xz + to*k; float c = (1.0-k)*dist; float len = clamp(c*0.6, 0.6, 16.0)*mix(0.4,1.0,smoothstep(0.3,3.0,h)); float wd = min(aPos.w, 2.2)*(0.1+0.95*(1.0-k));
  vec2 q = r + dir*position.y*len + vec2(-dir.y,dir.x)*position.x*wd; vW = vec3(q.x, gy+0.05, q.y); vec4 mv = viewMatrix*vec4(vW,1.0); float d = length(mv.xyz);
  float facing = 1.0; if(abs(aEx.w) > 0.5) facing = smoothstep(-0.1,0.5,dot(dir, aEx.xy)); float graze = smoothstep(0.9,0.12,ch/(dist+1.0)); vC = aCol.rgb*aCol.a*facing*graze*exp(-uFogD*uFogD*dist*dist);
  gl_Position = projectionMatrix*mv; gl_Position.z -= 0.0006*gl_Position.w; if(ch<0.1 || aCol.a*facing*graze<0.01 || d>330.0) gl_Position = vec4(2.0,2.0,2.0,1.0); }`;
const streakFS = `varying vec2 p; varying vec3 vC, vW; float h(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); } float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
  void main(){ float x = max(0.0,1.0-abs(p.x)), y = max(0.0,1.0-abs(p.y)); float w = n(vW.xz*0.35)*0.65+n(vW.xz*1.7)*0.35; float brk = smoothstep(0.22,0.68,w)*0.8+0.2*n(vW.xz*vec2(7.0,7.0)); gl_FragColor = vec4(vC*x*x*pow(y,1.3)*brk*0.95,1.0); }`;

function sys(max: number, vs: string, fs: string, usage: THREE.Usage) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = (n: string) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(usage); g.setAttribute(n, a); return a; };
  const at = { pos: mk('aPos'), col: mk('aCol'), ex: mk('aEx') }; g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { uFogD: NIGHT.fogDensity }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.frustumCulled = false; return { m, g, at };
}
export class Glows {
  group = new THREE.Group(); private dyn: ReturnType<typeof sys>[]; private n = 0; private v = new THREE.Vector3(); private f = new THREE.Vector3();
  constructor(readonly max = 256) {
    const N = lamps.length, st = [sys(N, haloVS, haloFS, THREE.StaticDrawUsage), sys(N, streakVS, streakFS, THREE.StaticDrawUsage)];
    lamps.forEach((l, i) => {
      const c = lampColor(l.type), k = l.type === 'tube' ? 0.35 : l.type === 'flood' ? 2 : 1, gy = groundY(l.x, l.z), y = l.y + l.h, low = l.y < -1;
      const reach = l.type === 'retro' || l.type === 'tube' ? 0 : l.type === 'flood' ? 0 : 1.7;
      for (const s of st) { s.at.pos.setXYZW(i, l.x + l.ax * reach, y, l.z + l.az * reach, l.type === 'flood' ? 5 : l.type === 'tube' ? 0.9 : 1.9); s.at.col.setXYZW(i, c.r * k * l.power, c.g * k * l.power, c.b * k * l.power, low ? 0.6 : 1); s.at.ex.setXYZW(i, 0, 0, low ? l.y : Math.max(l.y, gy), 0); }
    });
    st.forEach((s) => { s.g.instanceCount = N; }); st[1].m.renderOrder = 3; st[0].m.renderOrder = 8;
    this.dyn = [sys(max, haloVS, haloFS, THREE.DynamicDrawUsage), sys(max, streakVS, streakFS, THREE.DynamicDrawUsage)]; this.dyn[1].m.renderOrder = 3; this.dyn[0].m.renderOrder = 8;
    this.group.add(st[0].m, st[1].m, this.dyn[0].m, this.dyn[1].m); this.statics = st.map((s) => s.m);
  }
  statics: THREE.Mesh[];
  begin() { this.n = 0; }
  /** `dir` 1/-1 restricts the light to the car's forward/backward hemisphere. */
  add(m: THREE.Matrix4, p: readonly number[], size: number, r: number, g: number, b: number, wet: number, dir: number) {
    if (this.n >= this.max) return; const i = this.n++, v = this.v.set(p[0], p[1], p[2]).applyMatrix4(m), e = m.elements, f = this.f.set(e[8], 0, e[10]).normalize(), gy = e[13] - 0.02;
    for (const s of this.dyn) { s.at.pos.setXYZW(i, v.x, v.y, v.z, size); s.at.col.setXYZW(i, r, g, b, wet); s.at.ex.setXYZW(i, f.x * dir, f.z * dir, gy, dir); }
  }
  end() { for (const s of this.dyn) { s.g.instanceCount = this.n; for (const a of [s.at.pos, s.at.col, s.at.ex]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = this.n > 0; } } }
}
