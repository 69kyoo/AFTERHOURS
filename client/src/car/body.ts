import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { clamp, lerp, smoothstep } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import { SHAPES } from './shapes.ts';

/** Skin atlas layout (1024 px square), shared by the geometry's UVs and the painter in skin.ts. */
export const ATLAS = 1024, SIDE_H = 1.1;
export const REGION = { left: [0, 0, 1024, 256], right: [0, 256, 1024, 256], top: [0, 512, 1024, 256], front: [0, 768, 512, 192], rear: [512, 768, 512, 192] } as const;
export const SWATCH = { paint: 0, paint2: 1, black: 2, chrome: 3, carbon: 4, dark: 5, red: 6, grey: 7, neon: 8, roof: 9 } as const;
const sw = (k: keyof typeof SWATCH): [number, number] => [(SWATCH[k] * 64 + 32) / ATLAS, 1 - 992 / ATLAS];

export interface BodyDims { z0: number; z1: number; w: number; length: number; axF: number; axR: number; exhausts: V3[]; heads: V3[]; tails: V3[]; purge: V3[]; roofY: number; driver: V3; hood: V3 }

/** Builds the painted shell, the glass and the interior for a build. `lod` 0 is the hero mesh, 2 is for the far end of the street. */
export function buildBody(b: VehicleBuild, lod: 0 | 1 | 2) {
  const spec = CARS[b.car], sh = SHAPES[b.car], v = b.v, wb = spec.wheelbase, R = spec.wheelRadius;
  const zf = wb / 2 + sh.ohF, zr = -wb / 2 - sh.ohR, w = spec.width / 2, L = zf - zr;
  const kitF = v.frontBumper, kitR = v.rearBumper;
  const sill = 0.2 - (v.skirts > 0 ? 0.02 : 0), bF = [0.22, 0.17, 0.14, 0.13][kitF], bR = [0.26, 0.2, 0.19, 0.27][kitR];
  const flare = [0.018, 0.055, 0.05][v.widebody], Ra = R + 0.055;
  const g = new Geo(), glass = new Geo(), lights = new Geo(), inn = new Geo();

  // --- Shape functions --------------------------------------------------------------------------------
  const ysh = (z: number) => z > sh.cowlZ ? lerp(sh.cowlY - 0.03, sh.hoodF - 0.035, smoothstep(sh.cowlZ, zf, z) * 0.6 + 0.4 * ((z - sh.cowlZ) / (zf - sh.cowlZ))) : z > sh.deckZ ? lerp(sh.cowlY - 0.03, sh.deckY - 0.03, (sh.cowlZ - z) / (sh.cowlZ - sh.deckZ)) : lerp(sh.deckY - 0.03, sh.tailY - 0.02, (sh.deckZ - z) / (sh.deckZ - zr));
  const crown = (z: number) => sh.crown + (z > sh.cowlZ ? 0.02 * smoothstep(zf, sh.cowlZ, z) : 0);
  const halfW = (z: number) => w * (1 - sh.taperF * smoothstep(wb / 2 - 0.1, zf, z) ** 1.5 - sh.taperR * smoothstep(-wb / 2 + 0.1, zr, z) ** 1.5);
  const prof = (t: number) => -0.045 * Math.max(0, 1 - t / 0.45) ** 2 - 0.05 * Math.max(0, (t - 0.55) / 0.45) ** 2 - 0.012 * smoothstep(0.62, 0.66, t);
  const archs = [wb / 2, -wb / 2];
  const flareAt = (z: number, y: number) => { let f = 0; for (const a of archs) { const d = Math.hypot(z - a, y - R) - Ra; if (y > sill - 0.02) f += flare * Math.exp(-((d / (v.widebody ? 0.17 : 0.09)) ** 2)); } return f; };
  const noseP = (t: number) => (t < 0.12 ? -0.05 * (1 - t / 0.12) : 0) - (t > 0.6 ? 0.025 : 0) - sh.rakeF * smoothstep(0.58, 1, t) + (kitF >= 2 ? 0.035 * smoothstep(0.62, 0.45, t) : 0);
  const tailP = (t: number) => (t < 0.16 ? -0.07 * (1 - t / 0.16) : 0) - (t > 0.58 ? 0.03 : 0) - sh.rakeR * smoothstep(0.55, 1, t);
  /** Every surface goes through this warp, so patch edges always meet. a = |x| / half width. */
  const warp = (z: number, a: number, t: number) => {
    const wf = smoothstep(zf - 0.75, zf, z) , wr = smoothstep(zr + 0.6, zr, z);
    return z + wf * (-sh.roundF * a ** 3.2 + noseP(t)) - wr * (-sh.roundR * a ** 3.2 + tailP(t));
  };
  const tOf = (y: number, z: number) => clamp((y - 0.14) / (ysh(z) - 0.14), 0, 1);
  const sideX = (z: number, y: number) => halfW(z) + prof(tOf(y, z)) + flareAt(z, y);
  const xsh = (z: number) => sideX(z, ysh(z));
  const topY = (z: number, a: number) => ysh(z) + crown(z) * (1 - Math.min(1, a) ** 2.4);

  // UV projections into the atlas
  const uvR = (r: readonly number[], fx: number, fy: number): [number, number] => [(r[0] + clamp(fx, 0.002, 0.998) * r[2]) / ATLAS, 1 - (r[1] + clamp(fy, 0.004, 0.996) * r[3]) / ATLAS];
  const uvSide = (left: boolean, z: number, y: number) => uvR(left ? REGION.left : REGION.right, left ? (zf - z) / L : (z - zr) / L, 1 - y / SIDE_H);
  const uvTop = (x: number, z: number) => uvR(REGION.top, (zf - z) / L, 0.5 - x / (w * 2.1));
  const uvFace = (front: boolean, x: number, y: number) => uvR(front ? REGION.front : REGION.rear, 0.5 + (front ? x : -x) / (w * 2.1), 1 - y / SIDE_H);

  // --- Column stations: dense around the arches ---------------------------------------------------------
  const nA = [12, 8, 5][lod], reach = (bot: number) => Math.sqrt(Math.max(0.01, Ra * Ra - (R - bot) ** 2));
  const zs = new Set<number>([zf, zr, sh.cowlZ, sh.deckZ]);
  const botAt = (z: number) => (z > wb / 2 ? lerp(sill, bF, smoothstep(wb / 2 + Ra, wb / 2 + Ra + 0.12, z)) : z < -wb / 2 ? lerp(sill, bR, smoothstep(-wb / 2 - Ra, -wb / 2 - Ra - 0.12, z)) : sill);
  for (const a of archs) { const r = reach(sill); for (let i = 0; i <= nA; i++) zs.add(a - r * Math.cos((i / nA) * Math.PI)); }
  const step = [0.17, 0.3, 0.6][lod]; for (let z = zr; z < zf; z += step) if (!archs.some((a) => Math.abs(z - a) < Ra + 0.03)) zs.add(z);
  for (const d of lod === 2 ? [0.12] : [0.05, 0.12, 0.22]) { zs.add(zf - d); zs.add(zr + d); }
  const Z = [...zs].sort((a, b) => a - b).filter((z, i, l) => i === 0 || z - l[i - 1] > 0.012 || z === zf);
  const low = (z: number) => { let y = botAt(z); for (const a of archs) { const d = Math.abs(z - a); if (d < Ra) y = Math.max(y, R + Math.sqrt(Ra * Ra - d * d)); } return y; };
  const rows = [[0, 0.1, 0.24, 0.4, 0.56, 0.64, 0.8, 0.92, 1], [0, 0.2, 0.5, 0.64, 0.85, 1], [0, 0.55, 1]][lod];

  // --- Shell ------------------------------------------------------------------------------------------------
  for (const s of [1, -1]) g.grid(Z.length - 1, rows.length - 1, (i, j) => { const z = Z[i], y = lerp(low(z), ysh(z), rows[j]), t = tOf(y, z), x = sideX(z, y); return [s * x, y, warp(z, 1, t), ...uvSide(s > 0, z, y)]; }, s > 0);
  const A = [[-1, -0.94, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 0.94, 1], [-1, -0.9, -0.5, 0, 0.5, 0.9, 1], [-1, 0, 1]][lod];
  g.grid(Z.length - 1, A.length - 1, (i, j) => { const z = Z[i], a = A[j], x = a * xsh(z); return [x, topY(z, Math.abs(a)), warp(z, Math.abs(a), 1), ...uvTop(x, z)]; }, true, (i) => Z[i] >= sh.cowlZ - 0.001 || Z[i + 1] <= sh.deckZ + 0.001);
  const face = (out: Geo, front: boolean, off: number, uv: (x: number, y: number) => [number, number]) => {
    const z = front ? zf : zr, bot = low(z);
    out.grid(A.length - 1, rows.length - 1, (i, j) => { const a = A[i], ab = Math.abs(a), y = lerp(bot, topY(z, ab), rows[j]), ys = lerp(bot, ysh(z), rows[j]), t = tOf(ys, z), x = a * (sideX(z, ys) + off * 0.3); return [x, y, warp(z, ab, t) + (front ? off : -off), ...uv(x, y)]; }, !front);
  };
  face(g, true, 0, (x, y) => uvFace(true, x, y)); face(g, false, 0, (x, y) => uvFace(false, x, y));
  // Light overlay: same faces, a hair proud, mapped to the emissive mask (front = left half, rear = right half).
  const maskUv = (front: boolean) => (x: number, y: number): [number, number] => [(front ? 0 : 0.5) + 0.5 * clamp(0.5 + (front ? x : -x) / (w * 2.1), 0.004, 0.996), y / SIDE_H];
  face(lights, true, 0.008, maskUv(true)); face(lights, false, 0.008, maskUv(false));

  // Underside and wheel wells
  g.at = sw('dark'); g.color('#ffffff', 0.05);
  g.quad([-w * 0.8, 0.24, zr + 0.2], [w * 0.8, 0.24, zr + 0.2], [w * 0.8, 0.24, zf - 0.25], [-w * 0.8, 0.24, zf - 0.25]); g.idx.push(...g.idx.slice(-6).reverse());
  for (const a of archs) for (const s of [1, -1]) {
    const r = reach(sill), n = nA;
    g.grid(n, 1, (i, j) => { const z = a - r * Math.cos((i / n) * Math.PI), y = low(z); return [s * (j ? w * 0.45 : sideX(z, y) - 0.004), y, z]; }, s < 0);
    g.grid(n, 1, (i, j) => { const z = a - r * Math.cos((i / n) * Math.PI); return [s * w * 0.45, j ? low(z) : 0.24, z]; }, s > 0);
  }

  // --- Greenhouse ----------------------------------------------------------------------------------------------
  const wr = w * sh.roofW * 1.12, roofEdge = sh.roofY - 0.055, H = 0.012;
  const beltX = (z: number) => xsh(z) - 0.055;
  const paint = (hex = '#ffffff', gl = 1, s: keyof typeof SWATCH = 'paint') => { g.at = sw(s); g.color(hex, gl); };
  const pillar: keyof typeof SWATCH = v.twoTone === 2 ? 'black' : 'paint';
  const cells = (P: (s: number, t: number) => V3, S: number[], T: number[], isGlass: (i: number, j: number) => boolean, flip: boolean, sub: number) => {
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < T.length - 1; j++) {
      const gl = isGlass(i, j), out = gl ? glass : g, n = gl && lod < 2 ? sub : 1; if (gl) glass.color('#0a0a12', 1); else paint('#ffffff', 1, pillar);
      out.grid(n, n > 1 ? 2 : 1, (a, c) => P(lerp(S[i], S[i + 1], a / n), lerp(T[j], T[j + 1], c / (n > 1 ? 2 : 1))), flip);
    }
  };
  for (const s of [1, -1]) {
    const S = sh.doors === 4 ? [0, 0.06, 0.41, 0.45, 0.76, 0.79, 0.93, 1] : sh.bPillar ? [0, 0.06, 0.5, 0.55, 0.91, 1] : [0, 0.05, 0.52, 0.53, 0.9, 1];
    cells((q, t) => { const zb = lerp(sh.cowlZ, sh.deckZ, q), zt = lerp(sh.roofF, sh.roofR, q), k = t ** 0.92; return [s * (lerp(beltX(zb), wr, k) + 0.03 * Math.sin(Math.PI * t)), lerp(ysh(zb) + H, roofEdge + 0.012 * Math.sin(Math.PI * q), t), lerp(zb, zt, t)]; }, S, [0, 0.07, 0.9, 1], (i, j) => j === 1 && i % 2 === 1, s < 0, 2);
  }
  const screen = (front: boolean) => cells((q, t) => {
    const a = q, zb = front ? sh.cowlZ : sh.deckZ, zt = front ? sh.roofF : sh.roofR, bow = 1 - a * a, d = front ? 1 : -1, xb = beltX(zb);
    return [a * lerp(xb, wr, t), lerp(topY(zb, Math.abs(a) * 0.9) + H * 0.3 + (Math.abs(a) > 0.99 ? H * 0.3 : 0), roofEdge + 0.045 * bow, t) + 0.012 * Math.sin(Math.PI * t), lerp(zb + d * 0.13 * bow, zt + d * 0.05 * bow, t)];
  }, [-1, -0.93, 0.93, 1], [0, 0.05, 0.92, 1], (i, j) => i === 1 && j === 1, !front, 6);
  screen(true); screen(false);
  g.color('#ffffff', 1);
  const nr = [6, 3, 1][lod], nx = [8, 4, 2][lod];
  g.grid(nr, nx, (i, j) => { const q = i / nr, a = (j / nx) * 2 - 1, bow = 1 - a * a, z = lerp(sh.roofR - 0.05 * bow, sh.roofF + 0.05 * bow, q); return [a * wr, roofEdge + 0.045 * bow + 0.022 * Math.sin(Math.PI * q), z, ...uvTop(a * wr, z)]; }, true);

  // --- Bolt-ons ----------------------------------------------------------------------------------------------------
  const exhausts: V3[] = [], hi = lod < 2;
  const lipStrip = (front: boolean, y0: number, y1: number, out: number, s: keyof typeof SWATCH) => {
    paint('#ffffff', s === 'paint' ? 1 : 0.5, s); const z = front ? zf : zr, d = front ? 1 : -1, n = A.length - 1;
    const pt = (i: number, o: number, y: number): V3 => { const a = A[i], ab = Math.abs(a); return [a * (sideX(z, front ? bF + 0.02 : bR + 0.03) + o * 0.5), y, warp(z, ab, 0.12) + d * o]; };
    g.grid(n, 1, (i, j) => pt(i, out, j ? y1 : y0), !front); g.grid(n, 1, (i, j) => pt(i, j ? -0.06 : out, y1), !front); g.grid(n, 1, (i, j) => pt(i, j ? out : -0.06, y0), !front);
  };
  if (hi) {
    if (kitF >= 1) lipStrip(true, bF - 0.045, bF + 0.012, [0, 0.03, 0.085, 0.07][kitF], kitF === 1 ? 'paint' : 'carbon');
    if (kitF >= 2) for (const s of [1, -1]) { paint('#ffffff', 0.6, 'carbon'); g.tube([s * w * 0.5, bF - 0.02, zf + 0.05], [s * w * 0.5, bF + 0.17, zf - 0.04], 0.008, 0.008, 5, false); }
    if (kitF === 3) for (const s of [1, -1]) for (const [y, l] of [[0.34, 0.3], [0.46, 0.24]]) { paint('#ffffff', 0.6, 'carbon'); const z = zf - 0.42, x = halfW(z) + 0.0; g.quad([s * x, y, z + l / 2], [s * (x + 0.1), y - 0.01, z + l / 2 - 0.05], [s * (x + 0.12), y + 0.07, z - l / 2], [s * x, y + 0.09, z - l / 2]); g.idx.push(...g.idx.slice(-6).reverse()); }
    if (kitR >= 1) lipStrip(false, bR - 0.03, bR + 0.05, 0.022, kitR === 1 ? 'paint' : 'carbon');
    if (kitR === 2) for (let i = -3; i <= 3; i++) { paint('#ffffff', 0.4, 'carbon'); g.box(i * 0.17, bR + 0.005, zr + 0.12, 0.014, 0.12, 0.34); }
    if (kitR === 3) { paint('#ffffff', 0.8, 'chrome'); g.tube([-w * 0.62, 0.36, zr + 0.14], [w * 0.62, 0.36, zr + 0.14], 0.032, 0.032, 8); }
  }
  // Skirts between the arches
  if (v.skirts && hi) for (const s of [1, -1]) {
    const za = -wb / 2 + Ra + 0.02, zb = wb / 2 - Ra - 0.02, n = 8, out = [0, 0.035, 0.06, 0.045][v.skirts], y0 = sill - 0.055, y1 = sill + 0.075; paint('#ffffff', 1, v.skirts === 2 ? 'carbon' : 'paint');
    const pt = (i: number, o: number, y: number): V3 => { const z = lerp(za, zb, i / n); return [s * (sideX(z, sill + 0.05) + o), y, z]; };
    g.grid(n, 1, (i, j) => pt(i, out, j ? y1 - 0.03 : y0), s > 0); g.grid(n, 1, (i, j) => pt(i, j ? -0.01 : out, j ? y1 + 0.02 : y1 - 0.03), s > 0); g.grid(n, 1, (i, j) => pt(i, j ? out : -0.12, y0), s > 0);
    if (v.skirts === 2) { const z = za + 0.12, x = sideX(z, sill) + out; g.box(s * x, sill + 0.03, z, 0.012, 0.16, 0.22); }
    if (v.skirts === 3) for (let i = 0; i < 3; i++) { paint('#ffffff', 0.2, 'black'); g.box(s * (sideX(zb - 0.2, sill) + out), sill + 0.01, zb - 0.14 - i * 0.13, 0.012, 0.05, 0.08); }
  }
  // Bolt-on overfenders
  if (v.widebody === 2 && hi) for (const a of archs) for (const s of [1, -1]) {
    const n = nA, rr = reach(sill); paint();
    const pt = (i: number, o: number, dr: number): V3 => { const th = Math.PI - (i / n) * Math.PI, z0 = a + rr * Math.cos(th), y0 = Math.max(sill, R + Math.sqrt(Math.max(0, Ra * Ra - (z0 - a) ** 2))), dx = z0 - a, dy = y0 - R, l = Math.hypot(dx, dy); const z = z0 + (dx / l) * dr, y = y0 + (dy / l) * dr; return [s * (sideX(z, y) + o), y, z]; };
    g.grid(n, 1, (i, j) => pt(i, 0.075, j ? 0.045 : 0), s < 0); g.grid(n, 1, (i, j) => pt(i, j ? 0.004 : 0.075, j ? 0.12 : 0.045), s < 0); g.grid(n, 1, (i, j) => pt(i, j ? 0.075 : -0.02, 0), s < 0);
    if (lod === 0) { paint('#ffffff', 1, 'chrome'); for (let i = 1; i < n; i += 2) { const q = pt(i, 0.02, 0.1); g.box(q[0], q[1], q[2], 0.014, 0.02, 0.02); } }
  }
  // Mirrors
  if (lod < 2) for (const s of [1, -1]) {
    const z = sh.cowlZ - 0.1, x = beltX(z), y = ysh(z) + 0.1; paint('#ffffff', 1, v.mirrors === 2 ? 'carbon' : 'paint');
    if (v.mirrors === 1) g.box(s * (x + 0.11), y + 0.01, z + 0.02, 0.2, 0.085, 0.13, 0.75); else g.box(s * (x + 0.1), y, z, 0.18, 0.115, 0.1, 0.82);
    paint('#ffffff', 0.3, 'black'); g.box(s * (x + 0.02), y - 0.05, z + 0.01, 0.1, 0.03, 0.05); paint('#ffffff', 1, 'chrome'); g.quad([s * (x + 0.17), y - 0.04, z - 0.056], [s * (x + 0.03), y - 0.04, z - 0.056], [s * (x + 0.03), y + 0.04, z - 0.056], [s * (x + 0.17), y + 0.04, z - 0.056]); if (s < 0) g.idx.push(...g.idx.slice(-6).reverse());
  }
  // Hood and roof
  const hoodAt = (z: number, a = 0) => topY(z, a);
  if (hi && v.hood === 2) { paint(); const z = lerp(sh.cowlZ, zf, 0.38), y = hoodAt(z); g.grid(4, 4, (i, j) => { const a = i / 2 - 1, q = j / 4; return [a * lerp(0.17, 0.27, q), y + 0.02 + (1 - a ** 4) * lerp(0.115, 0.0, q) + (q > 0 ? 0 : 0), z + 0.2 - q * 0.62]; }); paint('#ffffff', 0, 'dark'); g.quad([-0.165, y - 0.01, z + 0.2], [0.165, y - 0.01, z + 0.2], [0.15, y + 0.125, z + 0.195], [-0.15, y + 0.125, z + 0.195]); }
  const roofTop = (z: number) => roofEdge + 0.045 + 0.022 * Math.sin(Math.PI * clamp((z - sh.roofR) / (sh.roofF - sh.roofR), 0, 1));
  if (hi && v.roof === 1) { paint(); const z = sh.roofF - 0.16; g.box(0, roofTop(z) + 0.035, z, 0.3, 0.075, 0.32, 0.8); paint('#ffffff', 0, 'dark'); g.box(0, roofTop(z) + 0.034, z + 0.15, 0.24, 0.05, 0.03); }
  if (hi && v.roof === 2) { paint('#ffffff', 0.3, 'black'); for (const x of [-0.42, 0.42]) { g.tube([x, roofTop(sh.roofF) + 0.07, sh.roofF - 0.05], [x, roofTop(sh.roofR) + 0.07, sh.roofR + 0.05], 0.014, 0.014, 6); for (const q of [0.1, 0.9]) { const z = lerp(sh.roofF, sh.roofR, q); g.box(x, roofTop(z) + 0.03, z, 0.03, 0.08, 0.05); } } for (let i = 0; i < 6; i++) { const z = lerp(sh.roofF - 0.1, sh.roofR + 0.1, i / 5); g.tube([-0.42, roofTop(z) + 0.08, z], [0.42, roofTop(z) + 0.08, z], 0.01, 0.01, 5, false); } }
  if (hi && v.roof === 3) { paint('#ffffff', 0.4, 'black'); for (let i = -3; i <= 3; i++) g.box(i * 0.125, roofTop(sh.roofR) + 0.025, sh.roofR + 0.05, 0.012, 0.055, 0.09, 0.6); }
  // Spoilers
  const deck = topY(zr + 0.2, 0), dz = zr + 0.17, wingW = Math.min(1.62, w * 1.78);
  const blade = (y: number, z: number, wd: number, ch: number, s: keyof typeof SWATCH, end: number) => { paint('#ffffff', 1, s); g.grid(6, 1, (i, j) => [((i / 6) * 2 - 1) * wd / 2, y + (j ? 0.045 : 0) + 0.012, z + (j ? -ch / 2 : ch / 2)], false); g.grid(6, 1, (i, j) => [((i / 6) * 2 - 1) * wd / 2, y + (j ? 0.028 : -0.006), z + (j ? -ch / 2 : ch / 2)], true); g.quad([-wd / 2, y + 0.028, z - ch / 2], [-wd / 2, y + 0.057, z - ch / 2], [wd / 2, y + 0.057, z - ch / 2], [wd / 2, y + 0.028, z - ch / 2]); g.quad([wd / 2, y - 0.006, z + ch / 2], [wd / 2, y + 0.012, z + ch / 2], [-wd / 2, y + 0.012, z + ch / 2], [-wd / 2, y - 0.006, z + ch / 2]); if (end) for (const s2 of [1, -1]) g.box(s2 * wd / 2, y + 0.02, z - 0.01, 0.012, end, ch * 1.2); };
  const post = (x: number, y0: number, y1: number, z: number, s: keyof typeof SWATCH = 'black') => { paint('#ffffff', 0.5, s); g.box(x, (y0 + y1) / 2, z, 0.022, y1 - y0, 0.1); };
  const hatch = b.car === 'suzume', sy = hatch ? roofTop(sh.roofR) + 0.015 : deck, sz = hatch ? sh.roofR - 0.06 : dz;
  if (v.spoiler === 1) { paint(); g.grid(8, 2, (i, j) => { const a = i / 4 - 1, z0 = hatch ? sh.roofR + 0.05 : zr + 0.3, z1 = hatch ? sh.roofR - 0.22 : zr + 0.0, x = a * (hatch ? wr : halfW(zr) * 0.93), q = j / 2; return [x, (hatch ? roofTop(sh.roofR) - 0.045 * a * a : topY(zr + 0.2, Math.abs(a))) + 0.004 + q * q * 0.075, lerp(z0, z1, q) + (hatch ? 0 : sh.roundR * Math.abs(a) ** 3.2 * q)]; }, false); g.idx.push(...g.idx.slice(-96).reverse()); }
  if (v.spoiler === 2) { const y = sy + (hatch ? 0.07 : 0.15); for (const x of [-0.5, 0.5]) post(x, sy - 0.03, y + 0.01, sz, 'paint'); blade(y, sz, hatch ? 1.12 : wingW * 0.92, 0.17, 'paint', 0.05); }
  if (v.spoiler === 3) { const y = sy + 0.27; for (const x of [-0.44, 0.44]) post(x, sy - 0.03, y, sz + 0.02); blade(y, sz - 0.04, wingW, 0.27, 'carbon', 0.17); }
  if (v.spoiler === 4) { for (const x of [-0.5, 0.5]) post(x, sy - 0.03, sy + 0.32, sz, 'paint'); blade(sy + 0.12, sz, wingW * 0.88, 0.17, 'paint', 0); blade(sy + 0.31, sz - 0.03, wingW * 0.95, 0.2, 'paint', 0.1); }
  if (v.spoiler === 5) { const y = sy + 0.33; for (const x of [-0.4, 0.4]) { paint('#ffffff', 0.5, 'black'); g.box(x, sy + 0.17, sz + 0.13, 0.02, 0.42, 0.05); g.box(x, y + 0.06, sz + 0.04, 0.02, 0.05, 0.22); } blade(y - 0.02, sz - 0.05, wingW * 1.04, 0.29, 'carbon', 0.22); }
  // Exhaust tips
  const tip = (x: number, y: number, z: number, r: number, side = 0) => {
    paint('#ffffff', 1, 'chrome'); const e: V3 = side ? [x + side * 0.1, y, z] : [x, y, z - 0.09], s: V3 = side ? [x - side * 0.12, y, z] : [x, y, z + 0.16];
    if (hi) { g.tube(s, e, r, r * 1.06, lod ? 8 : 12, false); paint('#ffffff', 0, 'dark'); g.tube(e, s, r * 0.86, r * 0.8, lod ? 8 : 12, false); const f: V3 = side ? [x - side * 0.02, y, z] : [x, y, z + 0.02]; g.tube(f, [f[0] + (side ? side * 0.001 : 0), f[1], f[2] - (side ? 0 : 0.001)], r * 0.86, r * 0.86, 8); }
    exhausts.push(e);
  };
  const ey = bR + 0.055, ez = zr + 0.05;
  if (v.exhaust === 0) tip(-0.5, ey, ez, 0.032); else if (v.exhaust === 1) tip(-0.48, ey + 0.01, ez, 0.06); else if (v.exhaust === 2) { tip(-0.52, ey, ez, 0.042); tip(0.52, ey, ez, 0.042); }
  else if (v.exhaust === 3) for (const x of [-0.57, -0.46, 0.46, 0.57]) tip(x, ey, ez, 0.036); else for (const s of [1, -1]) tip(s * (w - 0.02), sill - 0.0, -wb / 2 + Ra + 0.32, 0.04, s);

  // --- Interior (hero LOD only): enough to look right through the glass and from the driver's seat ------------------
  const driver: V3 = [0.35, sh.roofY - 0.27, lerp(sh.roofF, sh.roofR, 0.42)];
  if (lod === 0) {
    const I = (h: string, gl = 0.15) => inn.color(h, gl), z1 = sh.cowlZ + 0.02, z0 = sh.deckZ, wi = beltX(0) - 0.05, y0 = 0.32;
    I('#15151c'); inn.box(0, y0, (z0 + z1) / 2, wi * 2, 0.04, z1 - z0); for (const s of [1, -1]) inn.box(s * (wi - 0.01), 0.62, (z0 + z1) / 2, 0.05, 0.56, z1 - z0);
    I('#1c1c25'); inn.box(0, sh.cowlY - 0.13, z1 - 0.2, wi * 1.96, 0.26, 0.42, 0.94); inn.box(0, 0.45, z1 - 0.65, 0.2, 0.2, 0.9); inn.box(0, sh.deckY - 0.1, z0 + 0.18, wi * 1.9, 0.12, 0.44);
    I('#0a0a0e'); inn.box(0.35, sh.cowlY - 0.02, z1 - 0.32, 0.38, 0.1, 0.16, 0.8);
    for (const x of [0.35, -0.35]) { I('#2a2030'); const zc = driver[2] + 0.12; inn.box(x, 0.46, zc, 0.46, 0.15, 0.5); inn.place(x, 0.8, zc - 0.3, -0.24); inn.box(0, 0, 0, 0.44, 0.66, 0.13, 0.82); inn.box(0, 0.38, 0, 0.24, 0.16, 0.1); I('#8c1a2c'); inn.box(0, 0.05, 0.066, 0.16, 0.5, 0.012); inn.unplace(); }
    if (kitR === 3 || v.susp >= 2) { I('#c22436', 0.7); const zc = lerp(sh.roofF, sh.roofR, 0.8), yT = sh.roofY - 0.1; for (const s of [1, -1]) { inn.tube([s * wi * 0.86, 0.34, zc], [s * wr * 0.84, yT, zc], 0.02, 0.02, 6); inn.tube([s * wr * 0.84, yT, zc], [s * wi * 0.7, 0.8, sh.deckZ + 0.25], 0.018, 0.018, 6); } inn.tube([-wr * 0.84, yT, zc], [wr * 0.84, yT, zc], 0.02, 0.02, 6); inn.tube([wi * 0.86, 0.36, zc], [-wr * 0.84, yT, zc], 0.018, 0.018, 6); }
  }

  const hy = lerp(bF, ysh(zf), 0.76), ty = lerp(bR, ysh(zr), 0.74), zh = warp(zf, 0.72, 0.76), zt = warp(zr, 0.74, 0.74);
  const dims: BodyDims = {
    z0: zr, z1: zf, w, length: L, axF: wb / 2, axR: -wb / 2, exhausts, heads: [[w * 0.7, hy, zh + 0.02], [-w * 0.7, hy, zh + 0.02]], tails: [[w * 0.72, ty, zt - 0.02], [-w * 0.72, ty, zt - 0.02]],
    purge: [[w * 0.62, sh.cowlY + 0.02, sh.cowlZ + 0.2], [-w * 0.62, sh.cowlY + 0.02, sh.cowlZ + 0.2]], roofY: sh.roofY, driver, hood: [0, sh.cowlY + 0.2, sh.cowlZ + 0.25],
  };
  return { shell: g.build(38), glass: glass.build(50), lights: lights.build(50), interior: lod === 0 ? inn.build(30) : null, dims };
}
export function steeringWheel(): THREE.BufferGeometry {
  const g = new Geo(); g.color('#101014', 0.3); const n = 20, r = 0.17;
  g.grid(n, 6, (i, j) => { const a = (i / n) * 6.2832, b = (j / 6) * 6.2832, q = r + Math.cos(b) * 0.015; return [Math.cos(a) * q, Math.sin(a) * q, Math.sin(b) * 0.015]; });
  g.color('#b9bcc8', 0.8); for (const a of [0, 2.2, 4.08]) { g.place(0, 0, -0.01, 0, 0, a); g.box(0.08, 0, 0, 0.16, 0.03, 0.01); } g.unplace(); g.color('#c22436', 0.6); g.box(0, 0, -0.012, 0.06, 0.06, 0.02); return g.build(40);
}
