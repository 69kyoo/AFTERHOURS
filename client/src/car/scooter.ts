import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { lerp } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import { ATLAS, SWATCH, type BodyDims, type buildBody } from './body.ts';
import { swatches } from './boxskin.ts';
import { canvas, scaled, solids, type C, type Skin } from './skin.ts';

const S = CARS.villam, R = S.wheelRadius, HB = S.wheelbase / 2;
/** Everything the rider's hands and feet need, in chassis space. The steering axis runs through the front hub, leaning back. */
export const SCOOT = { tilt: 0.22, bar: 1.075, grip: 0.245, sweep: -0.035, deck: 0.243, front: 0.12, back: -0.15 };
const REG = { deck: [0, 0, 512, 200], side: [0, 200, 512, 64], stem: [0, 264, 512, 96], plate: [512, 0, 256, 128] } as const;
const sw = (k: keyof typeof SWATCH): [number, number] => [(SWATCH[k] * 64 + 32) / ATLAS, 1 - 992 / ATLAS];
const uv = (r: readonly number[], fx: number, fy: number): [number, number] => [(r[0] + (0.01 + fx * 0.98) * r[2]) / ATLAS, 1 - (r[1] + (0.02 + fy * 0.96) * r[3]) / ATLAS];

/** Lofts rounded-rectangle sections along a path in the z-y plane: deck, neck, arms. */
function loft(g: Geo, P: { z: number; y: number; w: number; h: number; a: number }[], cut: number, x = 0) {
  const ring = (p: (typeof P)[number], i: number): V3 => { const c = Math.min(cut, p.w * 0.4, p.h * 0.4), hw = p.w / 2, hh = p.h / 2, q = ([[hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c], [-hw + c, -hh], [hw - c, -hh]] as const)[i % 8]; return [x + q[0], p.y + q[1] * Math.cos(p.a), p.z - q[1] * Math.sin(p.a)]; };
  g.grid(8, P.length - 1, (i, j) => ring(P[j], i), true);
  for (const e of [0, P.length - 1]) for (let i = 1; i < 7; i++) { const a = ring(P[e], 0), b = ring(P[e], i), c = ring(P[e], i + 1); if (e) g.tri(a, b, c); else g.tri(a, c, b); }
}

export interface ScooterParts { steer: THREE.BufferGeometry; steerLights: THREE.BufferGeometry; armF: THREE.BufferGeometry; armR: THREE.BufferGeometry }
/** Pivots and lengths of the swing arms that carry the hubs. The front one hangs off the steering assembly. */
export const ARMS = { front: { y: 0.105, z: -0.105 }, rear: { y: 0.2, z: -0.335 } };

export function buildScooter(b: VehicleBuild, lod: 0 | 1 | 2): ReturnType<typeof buildBody> & { scoot: ScooterParts } {
  const g = new Geo(), st = new Geo(), sl = new Geo(), lights = new Geo(), glass = new Geo(), hero = lod === 0, seg = [12, 7, 5][lod]; void b;
  const P = (o: Geo, k: keyof typeof SWATCH, gl = 0.6) => { o.at = sw(k); o.color('#ffffff', gl); };

  // --- Deck ------------------------------------------------------------------------------------------------------------
  P(g, 'paint', 0.55); loft(g, [{ z: -0.3, y: 0.208, w: 0.12, h: 0.045, a: 0 }, { z: -0.27, y: 0.206, w: 0.178, h: 0.062, a: 0 }, { z: 0.24, y: 0.206, w: 0.186, h: 0.066, a: 0 }, { z: 0.29, y: 0.212, w: 0.15, h: 0.062, a: 0.1 }], 0.012);
  g.color('#ffffff', 0.25); g.grid(6, 2, (i, j) => { const z = lerp(-0.265, 0.235, i / 6), x = lerp(-0.086, 0.086, j / 2); return [x, SCOOT.deck - (j === 1 ? 0 : 0.003), z, ...uv(REG.deck, 1 - i / 6, 1 - j / 2)]; }, true);
  g.color('#ffffff', 0.7); for (const s of [1, -1]) g.grid(1, 1, (i, j) => [s * 0.0945, j ? 0.232 : 0.182, i ? 0.235 : -0.262, ...uv(REG.side, s > 0 ? 1 - i : i, 1 - j)], s > 0);
  if (lod < 2) { P(g, 'black', 0.3); g.box(0, 0.168, -0.02, 0.13, 0.016, 0.44, 0.94); }
  // --- Neck up to the steering head -----------------------------------------------------------------------------------------
  P(g, 'paint', 0.55); loft(g, [{ z: 0.25, y: 0.21, w: 0.15, h: 0.06, a: 0.1 }, { z: 0.315, y: 0.235, w: 0.115, h: 0.075, a: 0.5 }, { z: 0.37, y: 0.3, w: 0.085, h: 0.085, a: 0.85 }, { z: 0.418, y: 0.385, w: 0.074, h: 0.08, a: 1.0 }], 0.012);
  const ax = (s: number, z = 0): V3 => [0, R + s * Math.cos(SCOOT.tilt) + z * Math.sin(SCOOT.tilt), HB - s * Math.sin(SCOOT.tilt) + z * Math.cos(SCOOT.tilt)];
  P(g, 'black', 0.6); g.tube(ax(0.2), ax(0.335), 0.036, 0.034, seg);
  if (lod < 2) for (const s of [1, -1]) { P(g, 'paint2', 0.7); g.quad([s * 0.079, 0.215, 0.27], [s * 0.06, 0.25, 0.33], [s * 0.046, 0.33, 0.372], [s * 0.05, 0.27, 0.345]); if (s < 0) g.idx.push(...g.idx.slice(-6).reverse()); }
  // --- Tail: raised footrest over the back wheel, on two struts -----------------------------------------------------------------
  P(g, 'paint', 0.55); for (const s of [1, -1]) loft(g, [{ z: -0.27, y: 0.215, w: 0.018, h: 0.05, a: -0.3 }, { z: -0.33, y: 0.28, w: 0.018, h: 0.046, a: -0.8 }, { z: -0.41, y: 0.325, w: 0.016, h: 0.026, a: -0.2 }], 0.004, s * 0.062);
  P(g, 'black', 0.4); g.color('#ffffff', 0.35); g.grid(3, 2, (i, j) => { const z = lerp(-0.345, -0.6, i / 3), x = lerp(-0.07, 0.07, j / 2) * (1 - 0.18 * (i / 3)); return [x, 0.345 - (i / 3) ** 2 * 0.035, z, ...uv(REG.plate, i / 3, j / 2)]; }, false); P(g, 'black', 0.35); loft(g, [{ z: -0.345, y: 0.332, w: 0.14, h: 0.022, a: 0 }, { z: -0.47, y: 0.325, w: 0.134, h: 0.022, a: 0.05 }, { z: -0.605, y: 0.298, w: 0.114, h: 0.022, a: 0.14 }], 0.006);
  P(g, 'red', 1); g.box(0, 0.302, -0.612, 0.085, 0.024, 0.014); lights.at = [0.75, 0.03]; lights.color('#ffffff', 1); lights.quad([0.042, 0.291, -0.622], [-0.042, 0.291, -0.622], [-0.042, 0.314, -0.622], [0.042, 0.314, -0.622]);
  if (hero) {
    P(g, 'grey', 0.8); g.tube([0.07, 0.18, 0.02], [0.098, 0.17, -0.02], 0.009, 0.009, 7); g.tube([0.098, 0.17, -0.02], [0.112, 0.165, -0.2], 0.0065, 0.006, 7); g.box(0.114, 0.163, -0.21, 0.02, 0.01, 0.035); // kickstand, folded away
    P(g, 'chrome', 0.9); for (const s of [1, -1]) for (const z of [-0.24, 0.215]) g.tube([s * 0.093, 0.224, z], [s * 0.097, 0.224, z], 0.005, 0.005, 6); P(g, 'black', 0.4); g.tube([0.03, 0.62, 0.36], [0.045, 0.36, 0.31], 0.0045, 0.0045, 5, false); g.tube([0.045, 0.36, 0.31], [0.05, 0.225, 0.27], 0.0045, 0.0045, 5, false);
  }

  // --- Steering assembly, modelled along its own axis ---------------------------------------------------------------------------
  const top = SCOOT.bar; P(st, 'black', 0.5); st.box(0, 0.185, -0.01, 0.13, 0.03, 0.06, 0.92); for (const s of [1, -1]) { P(st, 'paint', 0.6); loft(st, [{ z: -0.012, y: 0.18, w: 0.02, h: 0.05, a: 1.5 }, { z: ARMS.front.z, y: ARMS.front.y, w: 0.018, h: 0.04, a: 0.9 }], 0.004, s * 0.058); }
  if (lod < 2) for (const s of [1, -1]) { P(st, 'paint2', 0.8); const a: V3 = [s * 0.074, 0.175, 0.01], d: V3 = [s * 0.074, 0.03, -0.022]; if (hero) for (let i = 0; i < 6; i++) { const q = (k: number): V3 => [s * 0.074, lerp(a[1] - 0.02, d[1] + 0.02, k), lerp(a[2], d[2], k)]; st.tube(q(i / 6), q((i + 0.55) / 6), 0.0165, 0.0165, 9); } P(st, 'grey', 0.9); st.tube(a, d, 0.009, 0.009, 7); }
  // Mudguard
  P(st, 'black', 0.4); { const n = [9, 5, 3][lod]; for (const o of [0.152, 0.148]) st.grid(n, 2, (i, j) => { const t = lerp(-0.15, 2.5, i / n), r = o - (j === 1 ? 0 : 0.008); return [(j - 1) * 0.045, Math.sin(t) * r, Math.cos(t) * r]; }, o < 0.15); }
  // Folding clamp and the column
  P(st, 'black', 0.6); st.box(0, 0.36, 0, 0.082, 0.075, 0.09, 0.9); if (hero) { P(st, 'paint2', 0.8); st.box(0.05, 0.365, -0.012, 0.014, 0.1, 0.03); P(st, 'chrome', 1); st.tube([-0.046, 0.36, 0.01], [0.05, 0.36, 0.01], 0.008, 0.008, 7); }
  const w0 = 0.03, w1 = 0.026, ch = 0.011, col = (i: number, j: number): V3 => { const w = lerp(w0, w1, j), d = lerp(0.034, 0.028, j), q = ([[w, -d + ch], [w, d - ch], [w - ch, d], [-w + ch, d], [-w, d - ch], [-w, -d + ch], [-w + ch, -d], [w - ch, -d]] as const)[i % 8]; return [q[0], lerp(0.39, top - 0.03, j), q[1]]; };
  P(st, 'carbon', 0.6); st.grid(8, 1, col, true); st.color('#ffffff', 0.8); for (const s of [1, -1]) st.grid(1, 1, (i, j) => { const w = lerp(w0, w1, j) + 0.0012, d = lerp(0.022, 0.017, j); return [s * w, lerp(0.42, top - 0.07, j), (i ? 1 : -1) * d, ...uv(REG.stem, j, s > 0 ? 1 - i : i)]; }, s > 0);
  // Handlebar, grips, levers, throttle, bell, display
  const bx = 0.315, bar = (x: number): V3 => [x, top + 0.012 * (Math.abs(x) / bx), SCOOT.sweep * (Math.abs(x) / bx) ** 2 * 1.3];
  P(st, 'black', 0.7); st.box(0, top - 0.012, 0, 0.075, 0.05, 0.06, 0.94); for (const s of [1, -1]) { P(st, 'black', 0.7); st.tube(bar(0), bar(s * 0.17), 0.013, 0.012, seg, false); P(st, 'carbon', 0.12); st.at = sw('black'); st.color('#8a8a92', 0.1); st.tube(bar(s * 0.17), bar(s * bx), 0.0175, 0.0165, seg); if (hero) { for (let i = 0; i < 6; i++) { const q = bar(s * (0.195 + i * 0.02)), r = bar(s * (0.203 + i * 0.02)); st.tube(q, r, 0.0195, 0.0195, 9, false); } P(st, 'paint2', 0.6); st.tube(bar(s * (bx - 0.006)), bar(s * (bx + 0.004)), 0.0185, 0.0185, 9); } }
  if (lod < 2) for (const s of [1, -1]) { P(st, 'grey', 0.9); const a = bar(s * 0.15); st.tube([a[0], a[1], a[2] + 0.025], [s * 0.2, top - 0.004, 0.05], 0.007, 0.006, 6); st.tube([s * 0.2, top - 0.004, 0.05], [s * 0.29, top - 0.012, 0.03], 0.006, 0.0045, 6); }
  if (hero) { P(st, 'red', 0.8); st.box(-0.155, top - 0.012, -0.026, 0.026, 0.014, 0.03); P(st, 'chrome', 1); st.tube([0.125, top + 0.012, 0.004], [0.125, top + 0.034, 0.004], 0.021, 0.012, 12); P(st, 'black', 0.4); for (const s of [1, -1]) { st.tube([s * 0.14, top, 0.03], [s * 0.07, top - 0.07, 0.07], 0.0035, 0.0035, 5, false); st.tube([s * 0.07, top - 0.07, 0.07], [s * 0.02, top - 0.2, 0.04], 0.0035, 0.0035, 5, false); } }
  const dy = top + 0.038, tl = 0.62; P(st, 'black', 0.9); st.place(0, dy, -0.012, tl); st.box(0, 0, 0, 0.125, 0.02, 0.085, 0.94); st.unplace();
  // The screen faces the rider: lit artwork lives in the lamp mask.
  sl.color('#ffffff', 1); sl.place(0, dy, -0.012, tl); sl.quad([-0.052, 0.0118, -0.034], [0.052, 0.0118, -0.034], [0.052, 0.0118, 0.034], [-0.052, 0.0118, 0.034], [0.48, 0.25, 0.02, 0.25, 0.02, 0.85, 0.48, 0.85]); sl.idx.push(...sl.idx.slice(-6).reverse()); sl.unplace();
  // Headlight under the bar
  const hy = top - 0.115, hz = 0.052; P(st, 'black', 0.6); st.box(0, hy, hz - 0.012, 0.07, 0.056, 0.05, 0.92); P(st, 'chrome', 1); st.quad([-0.027, hy - 0.02, hz + 0.0145], [0.027, hy - 0.02, hz + 0.0145], [0.025, hy + 0.02, hz + 0.0135], [-0.025, hy + 0.02, hz + 0.0135]); sl.at = [0.1, 0.03]; sl.quad([-0.027, hy - 0.02, hz + 0.018], [0.027, hy - 0.02, hz + 0.018], [0.025, hy + 0.02, hz + 0.017], [-0.025, hy + 0.02, hz + 0.017]);

  // --- Swing arms: pivot at the origin, hub at the far end ---------------------------------------------------------------------------
  const arm = (len: number, dir: 1 | -1, ang: number, out: number) => { const a = new Geo(); for (const s of [1, -1]) { P(a, 'paint', 0.75); loft(a, [{ z: -0.012 * dir, y: 0, w: 0.016, h: 0.042, a: 0 }, { z: dir * len * 0.5 * Math.cos(ang), y: len * 0.5 * Math.sin(ang), w: 0.016, h: 0.03, a: 0 }, { z: dir * len * Math.cos(ang), y: len * Math.sin(ang), w: 0.018, h: 0.036, a: 0 }].sort((p, q) => p.z - q.z), 0.005, s * out); P(a, 'chrome', 0.9); a.tube([s * (out + 0.006), len * Math.sin(ang), dir * len * Math.cos(ang)], [s * (out + 0.017), len * Math.sin(ang), dir * len * Math.cos(ang)], 0.01, 0.008, 8); } return a.build(35); };
  const F = ARMS.front, Q = ARMS.rear, lF = Math.hypot(F.y, F.z), lR = Math.hypot(Q.y - R, HB + Q.z);
  glass.color('#0a0a12', 1); glass.quad([-0.005, 0.2, 0.1], [0.005, 0.2, 0.1], [0.005, 0.2, 0.11], [-0.005, 0.2, 0.11]); // the shared view expects a glass mesh
  const head = ax(hy, hz + 0.03), dims: BodyDims = { z0: -HB - R, z1: HB + R, w: 0.33, length: 1.26, axF: HB, axR: -HB, exhausts: [], heads: [head], tails: [[0, 0.302, -0.63]], purge: [], roofY: 1.26, driver: [0, 1.8, 0.02], hood: [0, 1.36, 0.34] };
  return { shell: g.build(32), glass: glass.build(), lights: lights.build(), interior: null, dims, scoot: { steer: st.build(32), steerLights: sl.build(), armF: arm(lF, 1, -Math.atan2(F.y, -F.z), 0.049), armR: arm(lR, -1, -Math.atan2(Q.y - R, HB + Q.z), 0.052) } };
}

/** Ten-inch off-road tyre on a five-spoke hub, or a hub motor at the back. Axis along x, same from both sides. */
export function buildScooterWheel(color: string, rear: boolean, lod: 0 | 1 | 2) {
  const g = new Geo(), seg = [26, 14, 9][lod], hw = 0.036, rub: [number, number, number, number] = [0.022, 0.022, 0.026, 0.12], c = new THREE.Color(color), col: [number, number, number, number] = [c.r, c.g, c.b, 0.7], lt: [number, number, number, number] = [c.r + 0.1, c.g + 0.1, c.b + 0.11, 0.9], r0 = 0.078;
  g.latheX([[hw * 0.8, r0], [hw, r0 + 0.016], [hw * 0.92, R - 0.014], [hw * 0.6, R - 0.005], [-hw * 0.6, R - 0.005], [-hw * 0.92, R - 0.014], [-hw, r0 + 0.016], [-hw * 0.8, r0]], seg, [rub, rub, rub, rub, rub, rub, rub]);
  if (lod === 0) { g.col = [0.03, 0.03, 0.034, 0.08]; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832, o = i % 2 ? 0.012 : -0.012; g.place(0, 0, 0, a); g.box(o, R - 0.004, 0, 0.026, 0.01, 0.014, 0.85); g.box(-o * 2.1, R - 0.009, 0, 0.012, 0.012, 0.012, 0.85); } g.unplace(); }
  g.latheX([[hw * 0.82, r0], [hw * 0.55, r0 - 0.012], [-hw * 0.55, r0 - 0.012], [-hw * 0.82, r0]], seg, [lt, col, lt]);
  if (rear) g.latheX([[0.03, 0], [0.03, 0.04], [0.024, 0.056], [0.012, r0 - 0.01], [-0.012, r0 - 0.01], [-0.024, 0.056], [-0.03, 0.04], [-0.03, 0]], seg, [lt, col, col, col, col, col, lt]);
  else { g.latheX([[0.03, 0], [0.03, 0.02], [0.02, 0.026], [-0.02, 0.026], [-0.03, 0.02], [-0.03, 0]], Math.max(8, seg >> 1), [lt, col, col, col, lt]); g.col = col; for (let i = 0; i < 5; i++) { g.place(0, 0, 0, (i / 5) * 6.2832); g.box(0, 0.047, 0, 0.03, 0.05, 0.02, 0.8); } g.unplace(); if (lod === 0) { const d: [number, number, number, number] = [0.5, 0.5, 0.54, 1]; g.latheX([[-0.028, 0.03], [-0.028, 0.06], [-0.025, 0.06], [-0.025, 0.03]], 18, [d, d, d]); } }
  return g.build(38);
}

export function paintScooter(b: VehicleBuild, res = 1): Skin {
  const v = b.v, cv = canvas(ATLAS * res, ATLAS * res), c = scaled(cv, res), mk = canvas(1024 * res, 256 * res), m = scaled(mk, res), live = v.livery === 0; c.fillStyle = v.paint; c.fillRect(0, 0, 1024, 1024); swatches(c, v);
  // Grip tape: speckled rubber, tread ribs, the word across it.
  { const [x, y, w, h] = REG.deck; c.fillStyle = '#17181c'; c.fillRect(x, y, w, h); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(190,190,205,${0.05 + rnd() * 0.13})`; c.fillRect(x + rnd() * w, y + rnd() * h, 1.6, 1.6); } c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 3; for (let i = 0; i < 18; i++) { c.beginPath(); c.moveTo(x + i * 32 - 40, y); c.lineTo(x + i * 32 + 10, y + h / 2); c.lineTo(x + i * 32 - 40, y + h); c.stroke(); } if (live) { c.save(); c.translate(x + w * 0.5, y + h / 2); c.font = 'italic 900 84px "Barlow Condensed", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = v.paint2; c.fillText('KUKIRIN', 0, 4); c.restore(); } c.strokeStyle = v.paint2; c.lineWidth = 5; c.strokeRect(x + 7, y + 7, w - 14, h - 14); }
  const shards = (x: number, y: number, w: number, h: number, seed: number) => { let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = v.paint2; for (let i = 0; i < 9; i++) { const q = x + (i / 9) * w + rnd() * 18, l = 26 + rnd() * 46, t = y + rnd() * h * 0.4, k = h * (0.3 + rnd() * 0.5); c.beginPath(); c.moveTo(q, t + k); c.lineTo(q + 16, t); c.lineTo(q + 16 + l, t); c.lineTo(q + l, t + k); c.fill(); } c.restore(); };
  { const [x, y, w, h] = REG.side; c.fillStyle = v.paint; c.fillRect(x, y, w, h); if (live) { shards(x + 8, y + 12, w * 0.4, h - 24, 11); shards(x + w * 0.76, y + 12, w * 0.22, h - 24, 5); c.font = 'italic 900 44px "Barlow Condensed", Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e8e8ee'; c.fillText('KUKIRIN', x + w * 0.59, y + h / 2 + 3); } }
  { const [x, y, w, h] = REG.stem; c.fillStyle = '#24252a'; c.fillRect(x, y, w, h); if (live) { c.font = 'italic 900 76px "Barlow Condensed", Impact, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = v.paint2; c.fillText('KUKIRIN G2', x + w - 14 - Math.min(300, c.measureText('KUKIRIN G2').width), y + h / 2 + 5, 300); shards(x + 14, y + 26, w * 0.3, h - 52, 23); } }
  { const [x, y, w, h] = REG.plate; c.fillStyle = '#15161a'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(160,160,175,0.25)'; c.lineWidth = 5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(x + 12 + i * 28, y + 14); c.lineTo(x + 12 + i * 28, y + h - 14); c.stroke(); } }
  // Display: battery, light and mode icons. No made-up speed: the HUD shows the real one.
  m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 256); const D = (k: C) => { k.fillStyle = 'rgba(90,0,0,1)'; k.fillRect(10, 38, 480, 154); k.fillStyle = k.strokeStyle = '#ff0000'; k.lineWidth = 7; k.strokeRect(300, 70, 150, 54); k.fillRect(452, 84, 10, 26); for (let i = 0; i < 4; i++) k.fillRect(312 + i * 34, 82, 24, 30); k.font = 'italic 900 118px "Barlow Condensed", Impact, sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('S+', 130, 118); k.font = '700 40px "Barlow Condensed", Arial'; k.fillText('800 W', 380, 158); }; D(m); solids(m);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return { map, mask: new THREE.CanvasTexture(mk) };
}
