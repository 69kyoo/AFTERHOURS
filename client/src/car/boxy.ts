import type { VehicleBuild } from '@shared/build.ts';
import { CARS, type CarSpec } from '@shared/cars.ts';
import { clamp, lerp, smoothstep } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import { addBadges } from './badges.ts';
import { caddyShape } from './caddy.ts';
import { ATLAS, SWATCH } from './atlas.ts';
import { pack, type BodyDims, type RawBody } from './body.ts';
import { hasParts } from './parts.ts';
import { fitTip } from './kit.ts';
import { sprinterShape } from './sprinter.ts';

/** Skin atlas for tall vehicles: the roof needs little, the nose and tail need a lot. */
export const BOX_REGION = { left: [0, 0, 1024, 256], right: [0, 256, 1024, 256], top: [0, 512, 1024, 64], front: [0, 576, 512, 384], rear: [512, 576, 512, 384] } as const;
type Pt = [number, number];
/** z0, z1, y0, y1 on a side; x0, x1, y0, y1 on the nose or tail. */
export type Rect = [number, number, number, number];
export interface Boxy {
  zf: number; zr: number; H: number; w: number; L: number; Ra: number; sill: number; low: number;
  /** Roof line from nose to tail, and the shoulder radius along it. */
  top: Pt[]; rc: number; crown: number; roundF: number; roundR: number; taperF: number; tumble: number; tumbleY: number;
  nose: (y: number) => number; tail: (y: number) => number;
  left: Rect[]; right: Rect[]; front: Rect[]; rear: Rect[]; /** Windscreen as part of the roof line: z range and half width share. */ screen?: [number, number, number];
  headPoly: Pt[]; bulbs: [number, number, number][]; tailPoly: Pt[]; doors: Pt[];
  /** Vans: mirror (z, y), front handle (z, y), sliding door handle (z), rubbing strip and door rail (y, z, length), rear handle height, how far the cab sits from the Transporter's (x, y, z), bulkhead (y, height). */
  cab?: { mirror: Pt; handle: Pt; slide: number; strip: V3; rail: V3; rear: number; shift: V3; bulk: Pt; beacon: boolean };
  /** Company sign on the bonnet or above the screen: z range and half width on the van, and where the painter keeps it on the unused upper part of the nose sheet (y, width, height). */
  sign?: { z0: number; z1: number; half: number; y: number; w: number; h: number };
}
/** Its surfaces, for whatever has to follow them: panels that open, the engine bay. */
export interface BoxSurface { B: Boxy; topY(z: number): number; halfW(z: number): number; sideX(z: number, y: number): number; warp(z: number, a: number, y: number): number }
export function boxy(s: CarSpec): Boxy {
  const wb = s.wheelbase, w = s.width / 2, H = s.height, R = s.wheelRadius;
  if (s.id === 'bardi') return caddyShape(s); if (s.id === 'gls') return sprinterShape(s);
  if (s.kind === 'van') {
    const zf = wb / 2 + 0.92, zr = -wb / 2 - 0.97;
    return {
      zf, zr, H, w, L: zf - zr, Ra: R + 0.055, sill: 0.3, low: 0.27, rc: 0.09, crown: 0.035, roundF: 0.2, roundR: 0.06, taperF: 0.05, tumble: 0.12, tumbleY: 1.05,
      top: [[zf, 0.99], [zf - 0.08, 1.04], [zf - 0.3, 1.11], [zf - 0.6, 1.17], [zf - 0.66, 1.2], [zf - 1.48, 1.84], [zf - 1.62, 1.89], [zf - 2.0, 1.93], [0, H], [zr + 0.4, 1.94], [zr, 1.9]],
      nose: (y) => (y < 0.34 ? -0.05 : y < 0.68 ? 0 : -0.03 - 0.07 * smoothstep(0.7, 1.02, y)), tail: (y) => (y < 0.6 ? 0 : -0.045 - 0.07 * smoothstep(1.05, 1.9, y)),
      left: [[0.42, 1.8, 1.15, 1.68]], right: [[0.42, 1.8, 1.15, 1.68]], front: [], rear: [], screen: [zf - 1.5, zf - 0.66, 0.92],
      headPoly: [[0.46, 0.74], [0.86, 0.73], [0.87, 0.99], [0.56, 0.92]], bulbs: [[0.73, 0.85, 0.076], [0.585, 0.825, 0.05]], tailPoly: [[0.79, 0.63], [0.9, 0.63], [0.89, 1.16], [0.8, 1.16]], doors: [],
      cab: { mirror: [1.62, 1.2], handle: [0.62, 0.98], slide: 0.14, strip: [0.72, -0.35, 3.7], rail: [1.04, -1.25, 2.1], rear: 0.835, shift: [0, 0, 0], bulk: [1.22, 1.3], beacon: true },
    };
  }
  const zf = 5.65, zr = -6.35, doors: Pt[] = [[4.08, 5.32], [-0.45, 0.85], [-5.3, -4.05]], gap = 0.09, win = (a: number, b: number, n: number): Rect[] => Array.from({ length: n }, (_, i): Rect => [a + ((b - a) * i) / n + gap / 2, a + ((b - a) * (i + 1)) / n - gap / 2, 1.32, 2.48]);
  const leaf = ([a, b]: Pt): Rect[] => [[a + 0.07, (a + b) / 2 - 0.045, 0.66, 2.42], [(a + b) / 2 + 0.045, b - 0.07, 0.66, 2.42]];
  return {
    zf, zr, H, w, L: zf - zr, Ra: R + 0.065, sill: 0.34, low: 0.32, rc: 0.17, crown: 0.05, roundF: 0.24, roundR: 0.12, taperF: 0.03, tumble: 0.05, tumbleY: 1.2,
    top: [[zf, H - 0.05], [zf - 0.25, H - 0.01], [zf - 0.6, H], [zr + 0.3, H], [zr, H - 0.03]],
    nose: (y) => (y < 0.42 ? -0.06 : 0) - 0.16 * smoothstep(1.1, 3.05, y) ** 1.4, tail: (y) => (y < 0.45 ? -0.05 : 0) - 0.05 * smoothstep(1.4, 3, y),
    left: [[3.95, 5.2, 1.12, 2.48], ...win(-6.1, 3.88, 7)], right: [...doors.flatMap(leaf), ...win(0.92, 4.0, 2), ...win(-3.98, -0.52, 3), ...win(-6.12, -5.36, 1)],
    front: [[-1.12, -0.02, 1.2, 2.5], [0.02, 1.12, 1.2, 2.5]], rear: [[-0.92, 0.92, 1.62, 2.4]],
    headPoly: [[0.66, 0.52], [1.17, 0.52], [1.18, 0.73], [0.78, 0.73]], bulbs: [[0.97, 0.625, 0.072], [0.81, 0.62, 0.062]], tailPoly: [[1.02, 0.82], [1.16, 0.82], [1.16, 1.5], [1.02, 1.5]], doors,
  };
}
const sw = (k: keyof typeof SWATCH): Pt => [(SWATCH[k] * 64 + 32) / ATLAS, 1 - 992 / ATLAS];

/** Vans and buses: a cross-section swept along the roof line, with real window openings and a nose and tail that share its edges. */
export const buildBoxy = (b: VehicleBuild, lod: 0 | 1 | 2) => pack(rawBoxy(b, lod));
export function rawBoxy(b: VehicleBuild, lod: 0 | 1 | 2): RawBody {
  const spec = CARS[b.car], B = boxy(spec), bus = spec.kind === 'bus', { zf, zr, w, L, H, Ra, sill } = B, R = spec.wheelRadius, wb = spec.wheelbase, hero = lod === 0;
  const g = new Geo(), glass = new Geo(), lights = new Geo(), inn = new Geo();
  const topY = (z: number) => { const T = B.top; if (z >= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (z >= T[i][0]) return lerp(T[i - 1][1], T[i][1], (T[i - 1][0] - z) / (T[i - 1][0] - T[i][0])); return T[T.length - 1][1]; };
  const arch = (z: number) => { let y = z > wb / 2 + Ra || z < -wb / 2 - Ra ? B.low : sill; for (const a of [wb / 2, -wb / 2]) { const d = Math.abs(z - a); if (d < Ra) y = Math.max(y, R + Math.sqrt(Ra * Ra - d * d)); } return y; };
  const halfW = (z: number) => w * (1 - B.taperF * smoothstep(wb / 2 + 0.2, zf, z) ** 1.5);
  const sideX = (z: number, y: number) => halfW(z) - B.tumble * clamp((y - B.tumbleY) / (H - B.tumbleY), 0, 1) ** 1.6 - 0.035 * clamp(1 - (y - 0.28) / 0.3, 0, 1) ** 2 - (bus ? 0 : 0.012 * smoothstep(0.86, 0.9, y));
  const wf = (z: number) => smoothstep(zf - (bus ? 0.55 : 0.75), zf, z), wr = (z: number) => smoothstep(zr + 0.5, zr, z);
  const warp = (z: number, a: number, y: number) => z + wf(z) * (-B.roundF * a ** 3.4 + B.nose(y)) + wr(z) * (B.roundR * a ** 3.4 - B.tail(y));

  // --- Where the mesh lines go -----------------------------------------------------------------------------------
  const merge = (must: number[], soft: number[], gap: number) => { const l = [...new Set(must)]; for (const q of soft) if (!l.some((o) => Math.abs(o - q) < gap)) l.push(q); return l.sort((p, q) => p - q); };
  const nA = [12, 7, 4][lod], soft: number[] = [], must = [zf, zr, ...B.top.map((p) => p[0]), ...[...B.left, ...B.right].flatMap((r) => [r[0], r[1]]), ...(B.screen ? [B.screen[0], B.screen[1]] : [])];
  for (const a of [wb / 2, -wb / 2]) { for (let i = 0; i <= nA; i++) soft.push(a - Ra * 0.995 * Math.cos((i / nA) * Math.PI)); if (hero) soft.push(a - Ra - 0.035, a + Ra + 0.035); }
  for (const d of lod === 2 ? [0.2] : [0.05, 0.14, 0.28, 0.45]) soft.push(zf - d, zr + d); for (let z = zr; z < zf; z += [bus ? 0.6 : 0.35, 0.9, 2][lod]) soft.push(z);
  const Z = merge(must, soft, [0.03, 0.05, 0.1][lod]);
  const wins = [...B.left, ...B.right, ...B.front, ...B.rear], winY = [...new Set(wins.flatMap((r) => [r[2], r[3]]))], ws = Math.max(...winY);
  const Y = merge([B.low, ...winY], [[0.42, 0.6, 0.68, 0.88, 1.0, 1.25, 1.5, 2, 2.6], [0.55, 0.88], []][lod].filter((y) => y < H - 0.2), hero ? 0.06 : 0.12);
  const nArc = [4, 2, 1][lod], TA = [[0.93, 0.6, 0.3, 0], [0.93, 0.4, 0], [0.93, 0]][lod];
  const K = Y.length + nArc + TA.length + 1; // one row on the shoulder line, then the arc, then the roof
  const cache = new Map<number, Pt[]>();
  const section = (z: number): Pt[] => {
    let P = cache.get(z); if (P) return P; P = []; const top = topY(z), rc = Math.min(B.rc, bus ? 1 : lerp(0.05, B.rc, smoothstep(1.1, 1.9, top))), S = top - rc, lo = arch(z);
    for (const q of Y) { const y = Math.max(lo, Math.min(q, q <= ws + 0.01 ? S - 0.055 : S)); P.push([sideX(z, y), y]); }
    const xs = sideX(z, S); P.push([xs, S]); for (let i = 1; i <= nArc; i++) { const t = (i / nArc) * Math.PI * 0.5; P.push([xs - rc * (1 - Math.cos(t)), S + rc * Math.sin(t)]); }
    const xe = xs - rc; for (const a of TA) P.push([xe * a, top + B.crown * smoothstep(zf + 0.2, zf - 0.7, z) * (1 - a * a)]); cache.set(z, P); return P;
  };
  // --- UV projections -------------------------------------------------------------------------------------------------
  const uvR = (r: readonly number[], fx: number, fy: number): Pt => [(r[0] + clamp(fx, 0.002, 0.998) * r[2]) / ATLAS, 1 - (r[1] + clamp(fy, 0.006, 0.994) * r[3]) / ATLAS];
  const uvSide = (left: boolean, z: number, y: number) => uvR(left ? BOX_REGION.left : BOX_REGION.right, left ? (zf - z) / L : (z - zr) / L, 1 - y / H), uvTop = (x: number, z: number) => uvR(BOX_REGION.top, (zf - z) / L, 0.5 - x / (w * 2.04));
  const uvFace = (front: boolean) => (x: number, y: number) => uvR(front ? BOX_REGION.front : BOX_REGION.rear, 0.5 + (front ? x : -x) / (w * 2.04), 1 - y / H), maskUv = (front: boolean) => (x: number, y: number): Pt => [(front ? 0 : 0.5) + 0.5 * clamp(0.5 + (front ? x : -x) / (w * 2.04), 0.004, 0.996), clamp(y / H, 0.07, 1)];
  const paint = (k: keyof typeof SWATCH = 'paint', gl = 1) => { g.at = sw(k); g.color('#ffffff', gl); };

  // --- Shell and side glass -------------------------------------------------------------------------------------------
  glass.color('#0b0b13', 1); g.color('#ffffff', 1); const yTop = Y.length; // rows above this belong to the shoulder and roof
  for (const s of [1, -1]) {
    const R0 = s > 0 ? B.left : B.right, open = (i: number, j: number) => { const z = (Z[i] + Z[i + 1]) / 2; if (j < Y.length - 1) { const y = (Y[j] + Y[j + 1]) / 2; return R0.some((r) => z > r[0] && z < r[1] && y > r[2] && y < r[3]); } return !!B.screen && z > B.screen[0] && z < B.screen[1] && j > yTop + nArc; };
    const at = (i: number, j: number): [number, number, number, number, number] => { const z = Z[i], P = section(z)[j], a = Math.min(1, P[0] / halfW(z)), uv = j > yTop + nArc - 1 ? uvTop(s * P[0], z) : uvSide(s > 0, z, P[1]); return [s * P[0], P[1], warp(z, a, P[1]), ...uv]; };
    g.grid(Z.length - 1, K - 1, at, s > 0, (i, j) => !open(i, j)); glass.grid(Z.length - 1, K - 1, at, s > 0, open);
  }
  // --- Nose and tail: the end section, filled across -----------------------------------------------------------------------
  const face = (out: Geo, front: boolean, off: number, uv: (x: number, y: number) => Pt, keep?: (x: number, y: number) => boolean) => {
    const z = front ? zf : zr, P = section(z), rows = P.length - TA.length + 1, W = front ? B.front : B.rear, hw = halfW(z), A0 = merge([0, 1, ...W.flatMap((r) => [r[0], r[1]]).filter((x) => x > 0).map((x) => x / hw)], [[0.25, 0.5, 0.7, 0.82, 0.9, 0.96], [0.5, 0.8, 0.93], []][lod], hero ? 0.05 : 0.08), A = [...A0.slice(1).map((a) => -a).reverse(), ...A0];
    const pt = (i: number, j: number): V3 => { const a = A[i], last = j === rows - 1, q = P[Math.min(j, rows - 2)], x = a * q[0], y = last ? q[1] + B.crown * 0.3 * (1 - a * a) : q[1]; return [x, y, warp(z, Math.min(1, Math.abs(x) / hw), y) + (front ? off : -off)]; };
    out.grid(A.length - 1, rows - 1, (i, j) => { const p = pt(i, j); return [...p, ...uv(p[0], p[1])]; }, !front, keep && ((i, j) => { const p = pt(i, j), q = pt(i + 1, j + 1); return keep((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }));
  };
  const hole = (W: Rect[]) => (x: number, y: number) => W.some((r) => x > r[0] && x < r[1] && y > r[2] && y < r[3]);
  for (const f of [true, false]) { const h = hole(f ? B.front : B.rear); face(g, f, 0, uvFace(f), (x, y) => !h(x, y)); face(glass, f, 0, uvFace(f), h); face(lights, f, 0.008, maskUv(f), (x, y) => !h(x, y)); }
  /** A point on the nose or tail. */
  const on = (front: boolean, x: number, y: number, off = 0): V3 => { const z = front ? zf : zr; return [x, y, warp(z, Math.min(1, Math.abs(x) / halfW(z)), y) + (front ? off : -off)]; };
  if (lod < 2) for (const front of [true, false]) for (const s of [1, -1]) for (const [out, extra, uv] of [[g, 0, uvFace(front)], [lights, 0.005, maskUv(front)]] as const) {
    const poly = front ? B.headPoly : B.tailPoly, n = lod ? 2 : 5, P: Pt[] = []; poly.forEach((p, i) => { const q = poly[(i + 1) % 4]; for (let k = 0; k < n; k++) P.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); });
    const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cy = P.reduce((a, p) => a + p[1], 0) / P.length, ring = lod ? [0, 0.85, 1] : [0, 0.5, 0.85, 1]; out.color('#ffffff', 1);
    out.grid(P.length, ring.length - 1, (i, j) => { const p = P[i % P.length], k = ring[j], x = s * lerp(cx, p[0], k), y = lerp(cy, p[1], k); return [...on(front, x, y, 0.004 + 0.022 * (1 - k ** 4) + extra), ...uv(x, y)]; }, (s > 0) !== front);
  }
  if (lod < 2) addBadges(g, b.car, w, on);
  if (B.sign && lod < 2 && b.v.livery === 0) {
    const n = lod ? 3 : 8, uv = uvFace(true), G = B.sign; g.color('#ffffff', 1);
    g.grid(n, n, (i, j) => { const p = (i / n - 0.5) * 2, q = j / n, x = p * G.half, z = lerp(G.z0, G.z1, q), y = topY(z) + B.crown * smoothstep(zf + 0.2, zf - 0.7, z) * (1 - (x / (halfW(z) - 0.06)) ** 2); return [x, y + 0.01, warp(z, Math.abs(x) / halfW(z), y) + 0.004, ...uv((p * G.w) / 2, G.y + (q - 0.5) * G.h)]; }, false);
  }
  // --- Underside and wheel wells ---------------------------------------------------------------------------------------------
  paint('dark', 0.05); g.quad([-w * 0.9, sill, zr + 0.1], [w * 0.9, sill, zr + 0.1], [w * 0.9, sill, zf - 0.3], [-w * 0.9, sill, zf - 0.3]); g.idx.push(...g.idx.slice(-6).reverse());
  for (const a of [wb / 2, -wb / 2]) for (const s of [1, -1]) { const wi = w - (bus ? 0.48 : 0.36), q = (i: number) => a - Ra * Math.cos((i / nA) * Math.PI); g.grid(nA, 1, (i, j) => { const z = q(i), y = arch(z); return [s * (j ? wi : sideX(z, y) - 0.004), y, z]; }, s < 0); g.grid(nA, 1, (i, j) => { const z = q(i); return [s * wi, j ? arch(z) : 0.24, z]; }, s > 0); }

  // --- Hardware -------------------------------------------------------------------------------------------------------------------
  const exhausts: V3[] = [[bus ? 0.8 : -0.55, bus ? 0.36 : 0.3, zr - 0.05]];
  if (lod < 2) {
    const e = exhausts[0]; paint('chrome', 0.6); g.tube([e[0], e[1], e[2] + 0.4], e, bus ? 0.06 : 0.035, bus ? 0.06 : 0.037, 9, false); paint('dark', 0); g.tube(e, [e[0], e[1], e[2] + 0.3], bus ? 0.05 : 0.03, 0.03, 9);
    if (bus) {
      // Roof pod, hatches, mirrors on long arms, wipers.
      paint('roof', 0.7); g.box(0, H + 0.1, -2.6, 1.6, 0.22, 2.3, 0.93); paint('black', 0.3); for (const z of [-3.3, -2.6, -1.9]) g.tube([0, H + 0.2, z], [0, H + 0.225, z], 0.27, 0.27, 14); paint('grey', 0.4); for (const z of [2.4, -5.2]) g.box(0, H + 0.06, z, 0.75, 0.07, 0.75, 0.9);
      for (const s of [1, -1]) { paint('black', 0.5); const a = on(true, s * 1.12, 2.62), x = s * 1.42, zc = zf + 0.16; g.tube(a, [s * 1.36, 2.6, zf + 0.2], 0.022, 0.02, 6); g.tube([s * 1.36, 2.6, zf + 0.2], [x, 2.36, zc], 0.02, 0.02, 6); g.box(x, 2.12, zc, 0.24, 0.46, 0.13, 0.94); paint('chrome', 1); g.quad([x + 0.1, 1.93, zc - 0.068], [x - 0.1, 1.93, zc - 0.068], [x - 0.095, 2.31, zc - 0.066], [x + 0.095, 2.31, zc - 0.066]); }
      paint('black', 0.35); for (const [x0, x1] of [[-0.2, -0.95], [0.9, 0.12]]) { g.tube(on(true, x0, 1.13, 0.03), on(true, x1, 1.27, 0.03), 0.014, 0.01, 5, false); g.tube(on(true, Math.max(-1.05, x1 - 0.3), 1.22, 0.034), on(true, Math.min(1.05, x1 + 0.42), 1.34, 0.034), 0.012, 0.012, 5, false); }
      // Destination boxes at the side: dark housing, amber text from the lamp mask.
      for (const [s, z] of [[-1, 3.3], [1, 3.2]]) { const x = s * (sideX(z, 2.62) + 0.006), y0 = 2.51, y1 = 2.69, W = 0.62; for (const [out, o] of [[g, 0], [lights, 0.006]] as const) { if (out === g) paint('dark', 0.8); else lights.color('#ffffff', 1); const u = (k: number, v: number): Pt => maskUv(true)(lerp(-0.86, 0.86, k), lerp(2.6, 2.86, v)), X = x + s * o; out.quad([X, y0, z + s * W], [X, y0, z - s * W], [X, y1, z - s * W], [X, y1, z + s * W], out === g ? undefined : [...u(0, 0), ...u(1, 0), ...u(1, 1), ...u(0, 1)]); } }
      if (hero) { paint('black', 0.3); for (const [a, c] of B.doors) for (const z of [a, (a + c) / 2, c]) g.box(-sideX(z, 1.5) - 0.004, 1.45, z, 0.02, 2.06, 0.022); }
    } else {
      const K = B.cab!; for (const s of [1, -1]) { const [z, y] = K.mirror, x = s * (w + 0.13); paint('black', 0.35); g.box(s * (w - 0.02), y - 0.05, z, 0.2, 0.05, 0.07); if (hero) g.grid(12, 4, (i, j) => { const th = (i / 12) * 6.2832, k = Math.cos((j / 4) * Math.PI * 0.5) ** 0.4, q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.5; return [x + q(Math.cos(th)) * 0.095 * k, y + 0.04 + q(Math.sin(th)) * 0.135 * k, z - 0.05 + Math.sin((j / 4) * Math.PI * 0.5) * 0.12]; }, true); else g.box(x, y + 0.04, z, 0.19, 0.27, 0.12, 0.9); paint('chrome', 1); g.quad([x + 0.08, y - 0.07, z - 0.055], [x - 0.08, y - 0.07, z - 0.055], [x - 0.08, y + 0.15, z - 0.055], [x + 0.08, y + 0.15, z - 0.055]); }
      paint('black', 0.35); const zc = B.screen![1]; if (hero) for (const [x0, x1] of [[0.62, 0.02], [-0.08, -0.66]]) { const p = (x: number, k: number): V3 => { const z = zc - k * 0.74; return [x, topY(z) + 0.05, warp(z, Math.abs(x) / w, topY(z)) + 0.02]; }; g.tube(p(x0, 0.0), p((x0 + x1) / 2, 0.16), 0.011, 0.008, 5, false); g.tube(p(x0 - 0.02, 0.12), p(x1, 0.2), 0.009, 0.009, 5, false); }
      if (hero) { for (const s of [1, -1]) { paint('black', 0.35); g.box(s * (sideX(0, K.handle[1]) + 0.012), K.handle[1], K.handle[0], 0.026, 0.035, 0.17); g.box(s * (sideX(0, K.strip[0]) + 0.004), K.strip[0], K.strip[1], 0.02, 0.05, K.strip[2]); } g.box(-sideX(0, K.handle[1]) - 0.012, K.handle[1], K.slide, 0.026, 0.035, 0.17); g.box(0, K.rear, zr - 0.03 + (K.shift[2] ? 0.07 : 0), 0.3, 0.035, 0.03); g.box(-sideX(0, K.rail[0]) - 0.004, K.rail[0], K.rail[1], 0.014, 0.03, K.rail[2]); }
      // Amber beacon above the cab.
      if (K.beacon) { paint('black', 0.4); g.tube([0.0, H, 0.42], [0.0, H + 0.035, 0.42], 0.085, 0.08, 12); paint('chrome', 1); g.color('#ff8410', 1); g.tube([0.0, H + 0.035, 0.42], [0.0, H + 0.14, 0.42], 0.068, 0.06, 12); }
    }
    if (hero) { paint('black', 0.3); g.tube([0.3, topY(bus ? 4 : 0.6) + 0.03, bus ? 4 : 0.6], [0.3, topY(0) + 0.3, bus ? 3.8 : 0.42], 0.007, 0.003, 5, false); }
  }

  // --- Inside ------------------------------------------------------------------------------------------------------------------------
  const [dx, dy, dz] = B.cab?.shift ?? [0, 0, 0], sx = 0.46 + dx, driver: V3 = bus ? [0.72, 2.0, 4.42] : [sx, 1.52 + dy, 0.72 + dz], helm = bus ? { at: [0.72, 1.62, 5.02] as V3, tilt: 0.85, size: 1.4 } : { at: [sx, 1.2 + dy * 1.4, 1.2 + dz] as V3, tilt: dz < 0 ? 0.5 : 0.7, size: dz < 0 ? 1.05 : 1.14 };
  if (hero) {
    const I = (h: string, gl = 0.15) => inn.color(h, gl), wi = w - 0.09;
    if (bus) {
      const fl = 0.42; I('#5a5e68'); inn.box(0, fl, (zf + zr) / 2, wi * 1.96, 0.05, L - 1.1); I('#c9ccd2'); inn.box(0, 2.72, (zf + zr) / 2 - 0.2, wi * 1.9, 0.04, L - 1.4); I('#ffffff'); for (const x of [-0.72, 0.72]) inn.box(x, 2.69, -0.6, 0.16, 0.03, 9.2);
      I('#d6d9de'); inn.box(wi - 0.02, 1.17, -0.7, 0.04, 0.22, 10.6); for (const [a, c] of [[0.92, 4.0], [-3.98, -0.52], [-6.12, -5.36]]) inn.box(-wi + 0.02, 1.17, (a + c) / 2, 0.04, 0.22, c - a);
      // Podiums over the wheels, seats in pairs, rails.
      I('#7d828c'); for (const a of [wb / 2, -wb / 2]) for (const s of [1, -1]) inn.box(s * (wi - 0.24), 1.12, a, 0.46, 0.12, 1.24); inn.box(0, 0.75, -5.75, wi * 2, 0.62, 1.0);
      const seat = (x: number, y: number, z: number, d = 1) => { I('#1f66b8', 0.25); inn.box(x, y + 0.44, z, 0.42, 0.08, 0.42); inn.box(x, y + 0.78, z - d * 0.22, 0.42, 0.68, 0.07, 0.94); I('#f2c200', 0.4); inn.box(x, y + 1.1, z - d * 0.23, 0.3, 0.04, 0.05); };
      for (const z of [1.6, 0.85, 0.1, -0.65, -1.4]) for (const x of [0.98, 0.54]) seat(x, fl, z); for (const z of [2.6, -2.75]) for (const s of [1, -1]) if (z < 0 || s < 0) seat(s * 0.92, 0.74, z); for (const z of [1.6, -1.35]) for (const x of [-0.98, -0.54]) seat(x, fl, z); for (const x of [-0.96, -0.48, 0, 0.48, 0.96]) seat(x, 0.62, -5.65); for (const z of [-3.9, -4.65]) for (const x of [0.98, 0.54]) seat(x, 0.62, z);
      I('#f2c200', 0.7); for (const s of [1, -1]) { inn.tube([s * 0.38, 2.2, 3.6], [s * 0.38, 2.2, -5.2], 0.017, 0.017, 6, false); for (const z of [3.5, 1.3, -0.6, -2.4, -4.0]) inn.tube([s * 0.38, fl, z], [s * 0.38, 2.68, z], 0.017, 0.017, 6, false); } for (const [a, c] of B.doors) inn.tube([-0.98, fl, (a + c) / 2 - 0.72], [-0.98, 2.6, (a + c) / 2 - 0.72], 0.017, 0.017, 6, false); I('#e0541a', 0.4); for (const z of [3.42, -0.55]) inn.box(-0.4, 1.35, z, 0.1, 0.2, 0.12);
      // Cab: raised floor, half wall, wide dash, sprung seat.
      I('#3a3d46'); inn.box(0.62, 0.62, 4.5, 1.05, 0.36, 1.5); inn.box(0.62, 1.2, 3.82, 1.1, 1.5, 0.05); inn.box(0.12, 1.1, 4.35, 0.04, 0.8, 0.9); I('#24262d'); inn.box(0.0, 0.98, 5.2, 2.2, 0.34, 0.34, 0.94); I('#1a1a21'); inn.box(0.72, 1.24, 5.18, 0.62, 0.2, 0.2, 0.86); I('#7fd0ff', 0.2); inn.box(0.72, 1.27, 5.075, 0.34, 0.09, 0.01); I('#d0d4da', 0.7); inn.tube([0.72, 0.8, 5.22], [0.72, 1.6, 5.04], 0.035, 0.03, 8);
      I('#2a3550'); inn.box(0.72, 1.36, 4.52, 0.48, 0.13, 0.48); inn.place(0.72, 1.74, 4.22, -0.16); inn.box(0, 0, 0, 0.46, 0.74, 0.12, 0.84); inn.unplace(); I('#22242b'); inn.box(0.72, 1.04, 4.5, 0.3, 0.52, 0.32);
    } else {
      const z1 = B.screen![1], K = B.cab!; I('#24242c'); inn.box(0, 0.58 + dy, 1.0 + dz, wi * 2, 0.05, 1.7); for (const s of [1, -1]) inn.box(s * (wi - 0.02), 0.84 + dy, 1.0 + dz, 0.05, 0.5, 1.5); I('#33343e'); inn.box(0, 1.0 + dy, z1 - 0.16, wi * 1.94, 0.26, 0.42, 0.92); I('#1a1a21'); inn.box(sx, 1.13 + dy, z1 - 0.28, 0.4, 0.13, 0.2, 0.86); I('#e9e2c8', 0.2); for (const x of [sx + 0.09, sx - 0.08]) inn.tube([x, 1.15 + dy, z1 - 0.385], [x, 1.15 + dy, z1 - 0.39], 0.05, 0.05, 12); I('#0c0c10', 0.7); inn.box(0, 1.0 + dy, z1 - 0.38, 0.22, 0.1, 0.02); I('#4fd0ff', 0.2); inn.box(0, 1.01 + dy, z1 - 0.393, 0.12, 0.024, 0.004); I('#e8e6dc'); inn.box(-0.42, 1.14 + dy, z1 - 0.2, 0.32, 0.05, 0.24); I('#b98a4e'); inn.box(-0.5 - dx, 1.02 + dy, 0.78 + dz, 0.36, 0.26, 0.3); // clipboard and a parcel on the passenger seat
      for (const x of [sx, -sx]) { I('#2c3a36'); inn.box(x, 0.88 + dy, 0.8 + dz, 0.5, 0.16, 0.5); inn.place(x, 1.24 + dy, 0.5 + dz, -0.16); inn.box(0, 0, 0, 0.48, 0.68, 0.13, 0.84); inn.box(0, 0.42, 0, 0.26, 0.17, 0.1); inn.unplace(); I('#1c1c22'); inn.box(x, 0.7 + dy, 0.8 + dz, 0.4, 0.22, 0.4); }
      I('#4a4d56'); inn.box(0, K.bulk[0], 0.3 + dz, wi * 1.94 - (dz ? 0.1 : 0), K.bulk[1], 0.04, 0.94); I('#c9ccd4', 0.9); inn.tube([0.08, 0.62 + dy, 1.2 + dz], [0.1, 1.0 + dy, 1.12 + dz], 0.011, 0.008, 6, false); I('#16161b'); inn.box(0.1, 1.02 + dy, 1.12 + dz, 0.05, 0.05, 0.05);
    }
  }
  const zh = on(true, B.bulbs[0][0], B.bulbs[0][1])[2], ty = (B.tailPoly[0][1] + B.tailPoly[2][1]) / 2, tx = (B.tailPoly[0][0] + B.tailPoly[1][0]) / 2, zt = on(false, tx, ty)[2];
  const dims: BodyDims = { z0: zr, z1: zf, w, length: L, axF: wb / 2, axR: -wb / 2, exhausts, heads: [[B.bulbs[0][0], B.bulbs[0][1], zh + 0.03], [-B.bulbs[0][0], B.bulbs[0][1], zh + 0.03]], tails: [[tx, ty, zt - 0.03], [-tx, ty, zt - 0.03]], purge: [[w * 0.6, 1.0 + dy, zf - 0.5], [-w * 0.6, 1.0 + dy, zf - 0.5]], roofY: H, driver, hood: bus ? [0, 1.5, zf + 0.12] : [0, 1.3 + dy, zf - 0.5], helm };
  g.normals(40); glass.normals(40); lights.normals(50); if (hero) inn.normals(30);
  if (hero && hasParts()) { g.at = sw('chrome'); fitTip(g, 0, [exhausts[0][0], exhausts[0][1], exhausts[0][2] - 0.02]); }
  return { shell: g, glass, lights, interior: hero ? inn : null, dims, kit: null, surf: null, box: { B, topY, halfW, sideX, warp } };
}
