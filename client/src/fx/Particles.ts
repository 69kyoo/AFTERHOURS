import * as THREE from 'three';
import { globalTime, NIGHT } from '../render/lit.ts';
import { NO_MIRROR } from '../render/pipeline.ts';

/**
 * Pooled GPU particles. Each emitter writes a birth record into a ring buffer once; the vertex shader works out position,
 * size and fade from the clock, so a street full of smoke costs one buffer upload and one draw call per blend mode.
 */
class Ring {
  mesh: THREE.Mesh; private at: THREE.InstancedBufferAttribute[]; private head = 0; private lo = 0; private n = 0; live: Float32Array; limit: number;
  constructor(readonly max: number, additive: boolean) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.at = ['aP', 'aV', 'aC', 'aS'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); for (let i = 0; i < max; i++) this.at[0].setW(i, -100); g.instanceCount = max; this.live = new Float32Array(max); this.limit = max;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uT: globalTime, uFog: { value: NIGHT.fog }, uFogD: NIGHT.fogDensity },
      vertexShader: `attribute vec4 aP, aV, aC, aS; uniform float uT, uFogD; varying vec2 p; varying vec4 vC; varying float vK, vN, vF; void main(){ float t = uT - aP.w, k = t/aV.w; if(k < 0.0 || k >= 1.0){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; } p = position.xy; vK = k; vN = aS.z; float dr = (1.0-exp(-aS.w*t))/max(aS.w,0.01);
        vec3 w = aP.xyz + aV.xyz*dr; ${additive ? 'w.y -= step(0.5,aC.a)*step(aC.a,1.5)*4.0*t*t;' : 'w.y += 0.35*t*k; w.x += t*0.35*sin(aS.z*20.0); w.z += t*0.25;'} float s = mix(aS.x, aS.y, ${additive ? 'k' : '1.0-(1.0-k)*(1.0-k)'}); vec4 mv = viewMatrix*vec4(w,1.0); float a = aS.z*6.28 + k*(aS.z-0.5)*2.0; vec2 q = mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
        ${additive ? 'if(aC.a > 0.5 && aC.a < 1.5){ vec4 v2 = viewMatrix*vec4(aV.xyz*exp(-aS.w*t)+vec3(0.0,-8.0*t,0.0),0.0); vec2 d = normalize(v2.xy+1e-4); q = d*position.y*(1.0+length(v2.xy)*0.55) + vec2(d.y,-d.x)*position.x; }' : ''} mv.xy += q*s; float dist = length(mv.xyz); vF = exp(-uFogD*uFogD*dist*dist)*smoothstep(0.35,1.6,dist); vC = aC; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: additive ? 'varying vec2 p; varying vec4 vC; varying float vK, vN, vF; void main(){ float d = length(p); if(d>1.0) discard; float g = pow(1.0-d,1.6)*(1.0-vK)*(vC.a > 1.5 ? (1.0-vK)*0.5 : 1.0); gl_FragColor = vec4(vC.rgb*g*vF,1.0); }'
        : 'varying vec2 p; varying vec4 vC; varying float vK, vN, vF; uniform vec3 uFog; float h(vec2 q){ return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5); } float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float d = length(p); if(d>1.0) discard; float q = n(p*2.2+vN*40.0)*0.65+n(p*5.0+vN*9.0)*0.35; float a = smoothstep(1.0,0.15,d+(q-0.5)*0.9)*vC.a*smoothstep(0.0,0.07,vK)*pow(max(0.0,1.0-vK),1.5); gl_FragColor = vec4(mix(uFog, vC.rgb*(0.72+q*0.55), vF), a*smoothstep(0.0,0.5,vF)); }' });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 6; this.mesh.layers.set(NO_MIRROR);
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, drag: number, r: number, g: number, b: number, a: number) { const i = this.head; this.head = (this.head + 1) % this.limit; if (!this.n) this.lo = i; this.n++; const [P, V, C, S] = this.at; P.setXYZW(i, x, y, z, globalTime.value); V.setXYZW(i, vx, vy, vz, life); C.setXYZW(i, r, g, b, a); S.setXYZW(i, s0, s1, Math.random(), drag); this.live[i] = globalTime.value + life; }
  flush() { if (!this.n) return; const whole = this.lo + this.n > this.limit; for (const a of this.at) { a.clearUpdateRanges(); if (!whole) a.addUpdateRange(this.lo * 4, this.n * 4); a.needsUpdate = true; } this.n = 0; }
  count() { let c = 0; for (const t of this.live) if (t > globalTime.value) c++; return c; }
}
const rnd = (k: number) => (Math.random() - 0.5) * 2 * k;
/** Flame colours in the order of FLAMES in build.ts: the hot core, then the tongue. */
export const FIRE = [[[1.4, 1.3, 2.6], [2.6, 0.95, 0.25]], [[1.6, 2.2, 3], [0.2, 0.75, 3]], [[2.4, 1.6, 3], [1.5, 0.3, 3]], [[1.8, 2.8, 1.6], [0.3, 2.5, 0.5]], [[3, 3, 3], [1.9, 1.9, 2.2]]] as const;
export class Particles {
  group = new THREE.Group(); private soft = new Ring(1400, false); private hot = new Ring(500, true); density = 1;
  constructor() { this.group.add(this.soft.mesh, this.hot.mesh); }
  setQuality(q: number) { this.density = q; this.soft.limit = Math.round(1400 * Math.max(0.3, q)); (this.soft.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.soft.limit; }
  /** Tyre smoke. `k` 0..1 intensity, light is the colour of the nearest lamps. */
  smoke(x: number, y: number, z: number, vx: number, vz: number, k: number, l: THREE.Color) { const s = 0.75 + k * 0.9; this.soft.add(x + rnd(0.12), y + 0.12, z + rnd(0.12), vx * 0.28 + rnd(0.7), 0.5 + Math.random() * 0.7, vz * 0.28 + rnd(0.7), 1.1 + k * 1.5, 0.22, s * (1.5 + Math.random()), 1.5, 0.26 + l.r * 0.55, 0.25 + l.g * 0.55, 0.32 + l.b * 0.55, 0.16 + k * 0.38); }
  /** Water thrown up by tyres at speed. */
  spray(x: number, y: number, z: number, vx: number, vz: number, k: number) { this.soft.add(x + rnd(0.1), y + 0.06, z + rnd(0.1), vx * 0.5 + rnd(0.5), 0.9 + Math.random() * 0.8, vz * 0.5 + rnd(0.5), 0.42, 0.1, 0.55, 2.4, 0.42, 0.42, 0.56, 0.1 * k); }
  exhaust(x: number, y: number, z: number, vx: number, vz: number) { this.soft.add(x, y, z, vx + rnd(0.1), 0.25, vz + rnd(0.1), 0.9, 0.04, 0.32, 2, 0.42, 0.42, 0.52, 0.09); }
  flame(p: THREE.Vector3, dir: THREE.Vector3, vx: number, vz: number, k: number, col = 0) { const F = FIRE[col] ?? FIRE[0]; for (let i = 0; i < 5; i++) { const s = 1 + i * 1.4, c = F[i < 2 ? 0 : 1]; this.hot.add(p.x, p.y, p.z, vx + dir.x * s * 1.4 + rnd(0.2), dir.y * s + 0.2, vz + dir.z * s * 1.4 + rnd(0.2), 0.07 + Math.random() * 0.09, 0.09 * k + 0.04, 0.26 * k, 3, c[0], c[1], c[2], 0); } for (let i = 0; i < 3; i++) this.hot.add(p.x, p.y, p.z, vx + dir.x * 5 + rnd(1.6), 1 + Math.random() * 1.6, vz + dir.z * 5 + rnd(1.6), 0.35, 0.018, 0.01, 1, 3, 1.4, 0.4, 1); }
  /** Unburnt diesel: thick black smoke that shoots out, then hangs and rolls upwards. */
  soot(p: THREE.Vector3, dir: THREE.Vector3, k: number) { const g = Math.random() < 0.65 ? 0.004 + Math.random() * 0.02 : 0.1 + Math.random() * 0.1, s = 2.2 + Math.random() * 4.5 * k; this.soft.add(p.x + rnd(0.05), p.y + rnd(0.04), p.z + rnd(0.05), dir.x * s + rnd(0.7), 0.55 + Math.random() * 1.1, dir.z * s + rnd(0.7), 1.5 + Math.random() * 1.3, 0.14, 1.2 + k * 1.2 * Math.random(), 1.7, g * 1.1, g, g * 1.1, 0.55 + 0.35 * k); }
  /** A bang: a white-hot core, a ball of fire, a long tongue and a shower of sparks. */
  blast(p: THREE.Vector3, dir: THREE.Vector3, k: number, col = 0) { const t = FIRE[col]?.[1] ?? FIRE[0][1];
    this.hot.add(p.x + dir.x * 0.25, p.y, p.z + dir.z * 0.25, dir.x * 2, 0.2, dir.z * 2, 0.09, 0.5 * k, 0.75 * k, 3, 3, 2.4, 1.7, 0); for (let i = 0; i < 12; i++) { const s = 2 + i * 1.7; this.hot.add(p.x, p.y, p.z, dir.x * s + rnd(0.5), rnd(0.4) + 0.4, dir.z * s + rnd(0.5), 0.17 + Math.random() * 0.2, 0.16 * k, (0.5 - i * 0.018) * k, 3, i < 3 ? 2.7 : t[0], i < 3 ? 1.9 : t[1] * 0.9, i < 3 ? 1.1 : t[2] * 0.6, 0); }
    for (let i = 0; i < 14 * k; i++) this.hot.add(p.x, p.y, p.z, dir.x * (3 + Math.random() * 6) + rnd(2.2), 0.8 + Math.random() * 3.6, dir.z * (3 + Math.random() * 6) + rnd(2.2), 0.4 + Math.random() * 0.55, 0.022, 0.01, 0.6, 3.2, 1.5, 0.4, 1);
  }
  /** Boost screaming out from under the bonnet. */
  jet(p: THREE.Vector3, vx: number, vz: number, k: number) { this.soft.add(p.x, p.y, p.z, vx * 3 + rnd(0.3), 3 + Math.random() * 2.6 * k, vz * 3 + rnd(0.3), 0.55, 0.04, 0.42, 3, 0.6, 0.66, 0.8, 0.3 * k); }
  /** The ground shock of a bang: a low ring of dust running outwards. */
  shock(x: number, y: number, z: number, k: number, l: THREE.Color) { const n = Math.round(14 * this.density); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832 + rnd(0.2), s = 4.5 + Math.random() * 2; this.soft.add(x + Math.cos(a) * 0.5, y + 0.08, z + Math.sin(a) * 0.5, Math.cos(a) * s, 0.12, Math.sin(a) * s, 0.75, 0.12, 0.6, 2.6, 0.2 + l.r * 0.5, 0.2 + l.g * 0.5, 0.25 + l.b * 0.5, 0.2 * k); } }
  nitro(p: THREE.Vector3, dir: THREE.Vector3, vx: number, vz: number) { for (let i = 0; i < 2; i++) this.hot.add(p.x, p.y, p.z, vx + dir.x * (3 + i * 3) + rnd(0.15), rnd(0.15), vz + dir.z * (3 + i * 3) + rnd(0.15), 0.09, 0.12, 0.05, 1, 0.35, 1.0 - i * 0.3, 3.2, 0); }
  purge(p: THREE.Vector3, dir: THREE.Vector3, vx: number, vz: number, c: readonly number[]) { this.soft.add(p.x, p.y, p.z, vx + dir.x * 5 + rnd(0.5), 6.5 + Math.random() * 1.6, vz + dir.z * 5 + rnd(0.5), 0.75, 0.05, 0.75, 3, c[0], c[1], c[2], 0.42); this.hot.add(p.x, p.y, p.z, vx + dir.x * 5, 7, vz + dir.z * 5, 0.32, 0.05, 0.42, 3, c[0] * 0.3, c[1] * 0.3, c[2] * 0.4, 2); }
  sparks(x: number, y: number, z: number, vx: number, vz: number, n: number) { for (let i = 0; i < n; i++) this.hot.add(x, y, z, vx * 0.5 + rnd(4), 0.8 + Math.random() * 3.4, vz * 0.5 + rnd(4), 0.25 + Math.random() * 0.45, 0.022, 0.012, 0.6, 3.2, 1.7, 0.5, 1); }
  /** Broken glass, plastic and dust from a hard hit. Needs no cleanup: shards fade like every other particle. */
  debris(x: number, y: number, z: number, vx: number, vz: number, k: number, paint: THREE.Color) {
    const n = Math.round((30 + k * 50) * Math.max(0.4, this.density)); for (let i = 0; i < n; i++) { const g = Math.random(), c = i % 4 ? [0.55 + g * 0.5, 0.75 + g * 0.5, 0.95 + g * 0.5] : [paint.r * 0.9 + 0.05, paint.g * 0.9 + 0.05, paint.b * 0.9 + 0.05]; this.hot.add(x + rnd(0.7), y + rnd(0.35), z + rnd(0.7), vx * 0.35 + rnd(3.4), 1 + Math.random() * 4.6, vz * 0.35 + rnd(3.4), 0.55 + Math.random() * 0.7, 0.026 + Math.random() * 0.03, 0.016, 0.7, c[0], c[1], c[2], 1); }
    for (let i = 0; i < 10; i++) this.soft.add(x + rnd(0.6), y - 0.2, z + rnd(0.6), vx * 0.15 + rnd(1.6), 0.5 + Math.random(), vz * 0.15 + rnd(1.6), 1.1 + Math.random() * 0.8, 0.3, 1.7, 1.8, 0.42, 0.38, 0.46, 0.2);
  }
  update() { this.soft.flush(); this.hot.flush(); }
  count() { return this.soft.count() + this.hot.count(); }
}

const MARKS = 1600;
/** Rubber laid on the road: a ring buffer of quads in one mesh. Old marks are overwritten, never allocated. */
export class SkidMarks {
  mesh: THREE.Mesh; private pos = new Float32Array(MARKS * 12); private al = new Float32Array(MARKS * 8); private head = 0; private last = new Map<string, { x: number; y: number; z: number; ax: number; az: number; bx: number; bz: number; a: number }>(); private lo = -1; private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), ix = new Uint16Array(MARKS * 6); for (let i = 0; i < MARKS; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.al, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uFogD: NIGHT.fogDensity }, vertexShader: 'attribute vec2 aA; varying vec2 v; uniform float uFogD; void main(){ vec4 mv = viewMatrix*vec4(position,1.0); float d = length(mv.xyz); v = vec2(aA.x*exp(-uFogD*uFogD*d*d), aA.y); gl_Position = projectionMatrix*mv; }', fragmentShader: 'varying vec2 v; void main(){ float e = 1.0-abs(v.y*2.0-1.0); float tread = 0.72+0.28*sin(v.y*25.0); gl_FragColor = vec4(0.004,0.003,0.01, v.x*smoothstep(0.0,0.3,e)*tread); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.layers.set(NO_MIRROR);
  }
  add(key: string, x: number, y: number, z: number, width: number, a: number) {
    const l = this.last.get(key); if (a < 0.12) { this.last.delete(key); return; } if (!l) { this.last.set(key, { x, y, z, ax: x, az: z, bx: x, bz: z, a: 0 }); return; } const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz); if (d < 0.28) return; if (d > 5) { this.last.delete(key); return; }
    const nx = (-dz / d) * width * 0.5, nz = (dx / d) * width * 0.5, i = this.head, Y = 0.048; const first = l.a === 0; const ax = x + nx, az = z + nz, bx = x - nx, bz = z - nz; this.pos.set([first ? l.x + nx : l.ax, l.y + Y, first ? l.z + nz : l.az, first ? l.x - nx : l.bx, l.y + Y, first ? l.z - nz : l.bz, ax, y + Y, az, bx, y + Y, bz], i * 12); const v = Math.min(0.62, a * 0.7); this.al.set([l.a, 0, l.a, 1, v, 0, v, 1], i * 8); Object.assign(l, { x, y, z, ax, az, bx, bz, a: v }); if (this.lo < 0) this.lo = i; this.n++; this.head = (i + 1) % MARKS;
  }
  update() { if (!this.n) return; const g = this.mesh.geometry, whole = this.lo + this.n > MARKS; for (const [k, s] of [['position', 12], ['aA', 8]] as const) { const a = g.getAttribute(k) as THREE.BufferAttribute; a.clearUpdateRanges(); if (!whole) a.addUpdateRange(this.lo * s, this.n * s); a.needsUpdate = true; } this.lo = -1; this.n = 0; }
}
