import * as THREE from 'three';
import type { BuildValues } from '@shared/build.ts';
import { globalTime, NIGHT } from '../render/lit.ts';
import { NO_MIRROR } from '../render/pipeline.ts';

type RGB = [number, number, number];
/** Everything the shader needs to know about somebody's fire: hottest part, body, tips, and the gas burning blue at the pipe. */
export interface FlameLook { core: RGB; mid: RGB; edge: RGB; root: RGB; style: number; length: number; linger: number; sparks: number; smoke: number }
/** In the order of FLAMES in build.ts. Values above 1 bloom. */
const PALETTE: [RGB, RGB, RGB, RGB][] = [
  [[4.2, 3.1, 1.6], [3.1, 1.05, 0.16], [1.1, 0.14, 0.02], [0.15, 0.35, 1.6]], [[2.6, 3.4, 4.4], [0.3, 1.1, 3.6], [0.06, 0.16, 1.5], [0.5, 0.3, 2.2]], [[3.8, 2.8, 4.4], [1.9, 0.4, 3.5], [0.6, 0.05, 1.5], [0.2, 0.4, 2.4]],
  [[3.1, 4.2, 2.2], [0.5, 3.1, 0.55], [0.05, 0.95, 0.2], [0.1, 0.9, 1.4]], [[4, 4, 4.2], [2.2, 2.3, 2.7], [0.5, 0.55, 0.9], [0.4, 0.7, 2]], [[4.2, 3.2, 1.9], [2.9, 0.85, 0.3], [0.5, 0.1, 1.3], [0.2, 0.8, 4.2]],
  [[4.4, 2.9, 3.5], [3.5, 0.45, 1.7], [1.4, 0.06, 0.6], [0.6, 0.3, 2.4]], [[4.2, 1.9, 1], [2.9, 0.22, 0.08], [0.75, 0.02, 0.03], [1.2, 0.2, 0.2]],
];
export const RAINBOW = PALETTE.length, CUSTOM = RAINBOW + 1;
const hsv = (h: number, k: number): RGB => [0, 2 / 3, 1 / 3].map((o) => k * Math.min(1, Math.max(0, Math.abs((((h + o) % 1) + 1) % 1 * 6 - 3) - 1))) as RGB, tint = (hex: string, k: number, lift = 0): RGB => { const c = new THREE.Color(hex); return [c.r * k + lift, c.g * k + lift, c.b * k + lift]; };
/** Colours and shape of the fire a car spits. Without anti-lag it is a plain orange pop. */
export function flameLook(v: BuildValues | null, t = 0): FlameLook {
  if (!v) return { core: PALETTE[0][0], mid: PALETTE[0][1], edge: PALETTE[0][2], root: PALETTE[0][3], style: 0, length: 0.8, linger: 0, sparks: 0.35, smoke: 0.15 };
  const c = v.alColor, h = t * 0.43, [core, mid, edge, root] = c === RAINBOW ? [hsv(h, 1.6).map((x) => x + 2.2) as RGB, hsv(h, 3.3), hsv(h + 0.16, 1.4), hsv(h + 0.5, 2)] : c === CUSTOM ? [tint(v.alCore, 3.6, 0.35), tint(v.alEdge, 3.2).map((x, i) => x * 0.82 + tint(v.alCore, 0.5)[i]) as RGB, tint(v.alEdge, 1.2), tint(v.alEdge, 1.4)] : PALETTE[c] ?? PALETTE[0];
  return { core, mid, edge, root, style: v.alStyle, length: v.alLength, linger: v.alLinger, sparks: v.alSparks, smoke: v.alSmoke };
}

const MAX = 160, NAMES = [['aP', 4], ['aV', 4], ['aD', 4], ['aS', 4], ['aA', 3], ['aB', 3], ['aC', 3], ['aR', 3]] as const;
/** Length and thickness per style, in the order of FLAME_STYLES: jet, fireball, dragon, shock diamonds, torch. */
const SHAPE = [[1, 0.15, 0.13], [0.72, 0.34, 0.24], [1.5, 0.3, 0.3], [1.3, 0.1, 0.17], [0.8, 0.105, 0.2]] as const;
/**
 * Fire as solid-looking tongues instead of dots. Each one is two quads: one lies along the pipe and turns to the camera, one faces it
 * for when you look straight down the exhaust. The shader grows, tears and cools the flame, so a bang costs one record in a buffer.
 */
export class Flames {
  mesh: THREE.Mesh; private at: THREE.InstancedBufferAttribute[]; private head = 0; private dirty = false; private until = 0;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0, 0, -1, 1, 1, -1, 1, 1, 1, 1, 0, 1, 1]), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    this.at = NAMES.map(([n, k]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); for (let i = 0; i < MAX; i++) this.at[0].setW(i, -100); g.instanceCount = MAX;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: globalTime, uFogD: NIGHT.fogDensity },
      vertexShader: `attribute vec4 aP, aV, aD, aS; attribute vec3 aA, aB, aC, aR; uniform float uT, uFogD; varying vec3 q; varying vec4 vS; varying float vK, vT, vL, vF; varying vec3 cA, cB, cC, cR;
        void main(){ float t = uT - aP.w, k = t / aV.w; if(k < 0.0 || k >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 o = aP.xyz + aV.xyz * t, d = aD.xyz; float grow = 1.0 - exp(-t * 34.0), L = aD.w * grow, off = aD.w * 0.6 * smoothstep(0.35, 1.0, k) * step(aS.y, 3.5), R = aS.x * 1.9 * (0.6 + 0.4 * grow), u = position.x; vec3 w;
          if(position.z < 0.5){ vec3 a = o + d * (off + u * L); a.y += (aS.y > 1.5 && aS.y < 2.5 ? 0.34 : 0.08) * u * u * L; vec3 c = normalize(cameraPosition - a), s = cross(d, c); float l = length(s); w = a + s / max(l, 0.05) * position.y * R; vF = smoothstep(0.08, 0.45, l); }
          else { vec3 a = o + d * (off + L * 0.3); vec3 c = normalize(cameraPosition - a); w = a + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * (u * 2.0 - 1.0) + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y) * R * 1.05; float e = abs(dot(c, d)); vF = e * e * e; }
          vec4 mv = viewMatrix * vec4(w, 1.0); float z = length(mv.xyz); vF *= exp(-uFogD * uFogD * z * z) * smoothstep(0.2, 0.9, z); q = vec3(position.z < 0.5 ? u : u * 2.0 - 1.0, position.y, position.z); vS = aS; vK = k; vT = t; vL = aD.w / max(aS.x, 0.01); cA = aA; cB = aB; cC = aC; cR = aR; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 q; varying vec4 vS; varying float vK, vT, vL, vF; varying vec3 cA, cB, cC, cR;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ return n(p) * 0.55 + n(p * 2.1 + 7.3) * 0.29 + n(p * 4.3 + 3.1) * 0.16; }
        void main(){ float st = vS.y, sd = vS.z * 61.0, heat, u = q.x, v = q.y * 1.9, blue = 0.0, spot = 0.0; bool ball = st > 0.5 && st < 1.5, drg = st > 1.5 && st < 2.5, dia = st > 2.5 && st < 3.5, tor = st > 3.5;
          if(q.z < 0.5){
            float len = vL * 0.34; vec2 p = vec2(u * len - vT * (tor ? 9.0 : 15.0), v * 1.15 + sd); float a = fbm(p), b = fbm(p * 1.9 + vec2(-vT * 11.0, a * 2.0 + 5.0)), turb = drg ? 1.25 : ball ? 1.05 : dia ? 0.4 : tor ? 0.5 : 0.8;
            v += (a - 0.5) * turb * 1.3 * u; float open = smoothstep(0.0, 0.22, u), r = ball ? 0.1 + 1.1 * smoothstep(0.02, 0.45, u) * pow(1.0 - u, 0.4) : drg ? 0.12 + 0.95 * smoothstep(0.0, 0.5, u) * pow(1.0 - u, 0.42) : dia ? 0.5 + 0.2 * open - 0.45 * u : tor ? 0.72 * pow(1.0 - u, 0.55) + 0.05 : 0.3 + 0.75 * open * pow(1.0 - u, 0.6);
            heat = 1.0 - abs(v) / max(r, 0.05); heat = heat * 0.92 + (b - 0.56) * turb * (0.7 + 1.5 * u); heat -= smoothstep(0.55, 1.0, u) * (0.75 + a * 0.5) + smoothstep(0.0, 0.04, -u + 0.03) * 0.1; heat -= vK * vK * (0.6 + b * 1.2);
            blue = (1.0 - smoothstep(0.04, tor ? 0.6 : 0.26, u)) * smoothstep(0.75, 0.1, heat);
            if(dia){ float c = u * vL * 0.42; spot = pow(0.5 + 0.5 * cos(c * 6.2832 / 1.15), 5.0) * smoothstep(0.55, 0.0, abs(v)) * (1.0 - u) * 1.5; heat = min(heat, 0.62) * 0.85; }
            if(tor) spot = smoothstep(0.32 * (1.0 - u * 2.2), 0.0, abs(v)) * step(u, 0.45) * 0.9;
          } else { float d = length(vec2(q.x, q.y)) * 1.7; float a = fbm(q.xy * 1.7 + sd - vT * 5.0), b = fbm(q.xy * 3.4 + vec2(sd * 1.7, sd - vT * 11.0)); heat = 0.95 - d + (a - 0.5) * 0.7 + (b - 0.52) * 1.3 - vK * 1.3; if(length(q.xy) > 0.98) heat = 0.0; }
          if(heat + spot <= 0.0) discard; float e = smoothstep(0.0, 0.16, heat); vec3 c = mix(cC, cB * (0.55 + 0.6 * heat), smoothstep(0.06, 0.34, heat)); c = mix(c, cA, pow(smoothstep(0.42, 1.0, heat), 1.4) * 0.85); c = mix(c, cR, blue * 0.85) + cA * spot;
          float side = q.z < 0.5 ? smoothstep(1.0, 0.86, abs(q.y)) : 1.0; gl_FragColor = vec4(c * max(e, min(spot, 1.0)) * vF * side * vS.w * (1.0 - vK * vK * 0.8), 1.0); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.layers.set(NO_MIRROR);
  }
  private add(p: THREE.Vector3, d: THREE.Vector3, vx: number, vz: number, life: number, len: number, rad: number, L: FlameLook, bright: number) {
    const i = this.head, [P, V, D, S, A, B, C, R] = this.at, s = 0.06, x = d.x + (Math.random() - 0.5) * s, y = d.y + (Math.random() - 0.5) * s, z = d.z + (Math.random() - 0.5) * s, l = Math.hypot(x, y, z) || 1; this.head = (i + 1) % MAX;
    P.setXYZW(i, p.x, p.y, p.z, globalTime.value); V.setXYZW(i, vx, 0, vz, life); D.setXYZW(i, x / l, y / l, z / l, len); S.setXYZW(i, rad, L.style, Math.random(), bright); A.setXYZ(i, ...L.core); B.setXYZ(i, ...L.mid); C.setXYZ(i, ...L.edge); R.setXYZ(i, ...L.root); this.dirty = true; this.until = Math.max(this.until, globalTime.value + life);
  }
  /** One bang out of one pipe. `k` is its strength, about 0.3 for a crackle and 2 for the worst of it. The pipe drags the flame along. */
  spit(p: THREE.Vector3, d: THREE.Vector3, vx: number, vz: number, k: number, L: FlameLook) {
    k = Math.min(k, 1.7); const [sl, sr, life] = SHAPE[L.style] ?? SHAPE[0], glare = 0.62 / (0.7 + 0.45 * k) + 0.08, q = 0.45 + 0.55 * k, len = (0.3 + 0.62 * k) * sl * L.length * (0.85 + Math.random() * 0.3), T = life * (0.8 + Math.random() * 0.4) * (0.75 + 0.35 * k) * (1 + L.linger * 0.5); this.add(p, d, vx, vz, T, len, sr * q, L, glare);
    if (L.style !== 3 && L.style !== 4) this.add(p, d, vx, vz, T * 0.62, len * 0.62, sr * q * 0.7, L, glare * 0.6); // a hotter, shorter one inside
  }
  /** The small flame that keeps licking out of the pipe after a bang. */
  lick(p: THREE.Vector3, d: THREE.Vector3, vx: number, vz: number, k: number, L: FlameLook) { this.add(p, d, vx, vz, 0.1 + Math.random() * 0.06, (0.12 + 0.3 * k) * Math.sqrt(L.length), 0.055 + 0.045 * k, L.style === 1 ? { ...L, style: 0 } : L, 0.45 + 0.4 * k); }
  update() { this.mesh.visible = globalTime.value < this.until; if (!this.dirty) return; for (const a of this.at) a.needsUpdate = true; this.dirty = false; }
  count() { let c = 0; for (let i = 0; i < MAX; i++) if (this.at[0].getW(i) + this.at[1].getW(i) > globalTime.value) c++; return c; }
}
