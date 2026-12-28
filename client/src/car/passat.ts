import type { VehicleBuild } from '@shared/build.ts';
import { clamp, lerp, smoothstep } from '@shared/math.ts';
import type { Geo, V3 } from '../render/geo.ts';
import type { C } from './skin.ts';

/**
 * The VW Passat B5.5 gets its own surfaces instead of the shared silhouette recipe: corners that really go round, a cabin made
 * in one piece from windscreen to boot, and lamps and grilles that are holes with something behind them. It keeps the function
 * names of body.ts, so every bolt-on from the garage still fits.
 */
type Pt = [number, number];
export type Fine = ReturnType<typeof fineShape>;
const WB = 2.7, W = 0.873, R = 0.316, ZF = WB / 2 + 0.94, ZR = -WB / 2 - 1.06;
/** Smooth curve through knots given front to back or back to front (Catmull-Rom on uneven steps, flat outside). */
const curve = (...k: Pt[]) => {
  k.sort((a, b) => a[0] - b[0]); const m = k.map((p, i) => { const a = k[Math.max(0, i - 1)], b = k[Math.min(k.length - 1, i + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); });
  return (x: number) => { if (x <= k[0][0]) return k[0][1]; let i = 0; while (i < k.length - 2 && x > k[i + 1][0]) i++; const [x0, y0] = k[i], [x1, y1] = k[i + 1], h = x1 - x0, t = Math.min(1, (x - x0) / h), t2 = t * t, t3 = t2 * t; return y0 * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
};
/** Rounds the corners of a closed outline by cutting them. */
const ease = (p: Pt[]): Pt[] => p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]] as Pt[]; });
const CORNER = { f: { r: 0.3, d: 0.115, m: 0.98, cut: 0.0144 }, b: { r: 0.26, d: 0.09, m: 0.99, cut: 0.0117 } };

export const LAMP_F = ease([[0.43, 0.575], [0.455, 0.562], [0.7, 0.557], [0.93, 0.566], [1.015, 0.598], [1.035, 0.645], [1.0, 0.696], [0.91, 0.72], [0.7, 0.722], [0.52, 0.716], [0.478, 0.7]]);
export const LAMP_R = ease([[0.555, 0.712], [0.575, 0.7], [0.8, 0.697], [1.0, 0.702], [1.035, 0.72], [1.03, 0.79], [0.985, 0.88], [0.91, 0.95], [0.82, 0.972], [0.65, 0.966], [0.615, 0.945]]);
export const GRILLE_P = ease([[-0.27, 0.538], [0, 0.53], [0.27, 0.538], [0.3, 0.553], [0.375, 0.685], [0.365, 0.704], [0, 0.712], [-0.365, 0.704], [-0.375, 0.685], [-0.3, 0.553]]);
const rect = (x0: number, y0: number, x1: number, y1: number, c = 0.02): Pt[] => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
export const INTAKES: Pt[][] = [rect(-0.285, 0.215, 0.285, 0.345), rect(0.325, 0.215, 0.6, 0.34), rect(-0.6, 0.215, -0.325, 0.34)];
export const FOG: [number, number, number] = [0.672, 0.272, 0.044], PLATE_Y = 0.4;
/** The part of an outline between two heights. */
const band = (P: Pt[], lo: number, hi: number): Pt[] => { const cut = (Q: Pt[], y: number, up: boolean) => Q.flatMap((a, i) => { const b = Q[(i + 1) % Q.length], A = up ? a[1] >= y : a[1] <= y, B = up ? b[1] >= y : b[1] <= y, o: Pt[] = A ? [a] : []; if (A !== B) o.push([lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])), y]); return o; }); return cut(cut(P, lo, true), hi, false); };
const mirror = (p: Pt[]): Pt[] => p.map(([x, y]) => [-x, y] as Pt).reverse();

export function fineShape(b: VehicleBuild) {
  const v = b.v, kitF = v.frontBumper, kitR = v.rearBumper, sill = 0.2 - (v.skirts > 0 ? 0.02 : 0), flare = [0.014, 0.055, 0.05][v.widebody], Ra = R + 0.052;
  const ysh = curve([ZF, 0.732], [2.1, 0.798], [1.8, 0.86], [1.35, 0.917], [0.88, 0.948], [0, 0.956], [-1, 0.972], [-1.66, 1.004], [-2.2, 1.012], [ZR, 0.988]);
  const inset = (c: { r: number; d: number; m: number }, q: number) => { const t = clamp(1 - q / c.r, 0, 1) * c.m; return c.d * (1 - Math.sqrt(1 - t * t)); };
  const halfW = (z: number) => W - 0.008 * ((z + 0.1) / 1.35) ** 2 - 0.02 * smoothstep(1.4, ZF, z) - 0.028 * smoothstep(-1.4, ZR, z) - inset(CORNER.f, ZF - z) - inset(CORNER.b, z - ZR);
  const prof = (t: number) => -0.05 * Math.max(0, 1 - t / 0.3) ** 2 - 0.008 * Math.max(0, 1 - Math.abs(t - 0.36) / 0.22) - 0.075 * Math.max(0, (t - 0.6) / 0.4) ** 2.3;
  const flareAt = (z: number, y: number) => { let f = 0; for (const a of [WB / 2, -WB / 2]) { const d = Math.hypot(z - a, y - R) - Ra; if (y > sill - 0.02) f += flare * Math.exp(-((d / (v.widebody ? 0.17 : 0.07)) ** 2)); } return f; };
  const noseP = (t: number) => -0.05 * Math.max(0, 1 - t / 0.14) ** 2 - 0.018 * smoothstep(0.66, 0.7, t) - 0.075 * smoothstep(0.62, 1.02, t) + (kitF >= 2 ? 0.035 * smoothstep(0.62, 0.45, t) : 0);
  const tailP = (t: number) => -0.07 * Math.max(0, 1 - t / 0.18) ** 2 - 0.035 * smoothstep(0.62, 0.66, t) - 0.045 * smoothstep(0.62, 1, t);
  // The nose carries a raised shield with the grille and the plate; its edges run on into the bonnet.
  const warp = (z: number, a: number, t: number) => { const wf = smoothstep(ZF - 0.7, ZF, z), wr = smoothstep(ZR + 0.6, ZR, z); return z + wf * (-0.16 * a ** 2.3 + noseP(t) + 0.024 * smoothstep(0.035, -0.015, a - lerp(0.37, 0.56, t)) * smoothstep(0.1, 0.2, t)) - wr * (-0.1 * a ** 2.3 + tailP(t)); };
  const tOf = (y: number, z: number) => clamp((y - 0.14) / (ysh(z) - 0.14), 0, 1), sideX = (z: number, y: number) => halfW(z) + prof(tOf(y, z)) + flareAt(z, y), xsh = (z: number) => sideX(z, ysh(z));
  const crown = (z: number) => (z > 0 ? lerp(0.032, 0.062, smoothstep(ZF, 1.3, z)) : lerp(0.045, 0.034, smoothstep(-1.6, ZR, z)));
  /** Bonnet with its two long raised edges, running from the grille corners out to the pillars. */
  const topY = (z: number, a0: number) => { const a = Math.min(1, a0), e = lerp(0.8, 0.55, clamp((z - 0.88) / (ZF - 0.88), 0, 1)), h = smoothstep(0.7, 1.05, z) * smoothstep(ZF + 0.02, ZF - 0.22, z); return ysh(z) + crown(z) * (1 - a ** 2.8) + h * 0.018 * smoothstep(e + 0.07, e - 0.02, a); };
  const bF = [0.165, 0.15, 0.14, 0.13][kitF], bR = [0.215, 0.2, 0.19, 0.27][kitR], X0 = (front: boolean) => sideX(front ? ZF : ZR, 0.6);
  // Distance round the corner: `s` starts at the centre line, runs out along the nose (or tail) and on down the side.
  const table = (front: boolean) => { const c = front ? CORNER.f : CORNER.b, z0 = front ? ZF : ZR, d = front ? -1 : 1, T: Pt[] = [[X0(front), z0]]; let s = T[0][0], px = s, pz = warp(z0, 1, 0.6); for (let i = 1; i <= 60; i++) { const q = i < 40 ? c.r * (1 - Math.cos((i / 40) * Math.PI * 0.5)) : c.r + (i - 40) * 0.03, z = z0 + d * q, x = sideX(z, 0.6), w = warp(z, 1, 0.6); s += Math.hypot(x - px, w - pz); px = x; pz = w; T.push([s, z]); } return T; };
  const TF = table(true), TR = table(false);
  /** Unwarped place of a point: across the face (`a` below 1) or along the side (`z`). */
  const place = (front: boolean, s: number) => { const T = front ? TF : TR, q = Math.abs(s), z0 = front ? ZF : ZR; if (q <= T[0][0]) return { a: q / T[0][0], z: z0 }; let i = 1; while (i < T.length - 1 && T[i][0] < q) i++; const k = (q - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return { a: 1, z: lerp(T[i - 1][1], T[i][1], k) }; };
  const raw = (front: boolean, s: number, y: number): V3 => { const { a, z } = place(front, s), sg = Math.sign(s) || 1; if (a >= 1) return [sg * sideX(z, y), y, warp(z, 1, tOf(y, z))]; const bot = front ? bF : bR, h = ysh(z) - bot, up = topY(z, a) - ysh(z); let ys = y; for (let i = 0; i < 4; i++) ys = y - up * clamp((ys - bot) / h, 0, 1) ** 3; return [sg * a * sideX(z, ys), y, warp(z, a, tOf(ys, z))]; };
  /** Point on the skin at distance `s` and height `y`, lifted `off` metres along the surface normal. */
  const on = (front: boolean, s: number, y: number, off = 0): V3 => { const p = raw(front, s, y); if (!off) return p; const e = 0.006, a = raw(front, s + e, y), b = raw(front, s - e, y), c = raw(front, s, y + e), d = raw(front, s, y - e), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * (front ? 1 : -1); nx /= l; ny /= l; nz /= l; return [p[0] + nx * off, p[1] + ny * off, p[2] + nz * off]; };
  const stations = (lod: number) => { const n = [9, 4, 2][lod], o: number[] = []; for (const [z0, d, c] of [[ZF, -1, CORNER.f], [ZR, 1, CORNER.b]] as const) { for (let i = 1; i <= n; i++) o.push(z0 + d * c.r * (1 - Math.cos((i / n) * Math.PI * 0.5))); o.push(z0 + d * c.cut); } return o; };
  return { zf: ZF, zr: ZR, ysh, halfW, prof, flareAt, warp, tOf, sideX, xsh, topY, bF, bR, Ra, sill, place, on, stations, cutF: ZF - CORNER.f.cut, cutR: ZR + CORNER.b.cut, crownK: (z: number) => crown(z) };
}

interface Ctx { g: Geo; glass: Geo; lights: Geo; inn: Geo; lod: 0 | 1 | 2; sw: (k: 'paint' | 'paint2' | 'black' | 'chrome' | 'carbon' | 'dark' | 'red' | 'grey' | 'neon' | 'roof') => [number, number]; uvTop: (x: number, z: number) => [number, number]; uvSide: (left: boolean, z: number, y: number) => [number, number] }
/** Places in the lamp mask, in pixels: [x, y, radius] of soft glowing discs. */
export const DISC = { head: [120, 110, 100], fog: [350, 110, 80], tail: [640, 110, 100], bar: [900, 110, 60] } as const;

const outlineC = (p: Pt[]): Pt => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
const dense = (p: Pt[], n: number): Pt[] => p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return Array.from({ length: n }, (_, k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)] as Pt); });

/** Lamps, grille, intakes, rubbing strips and handles. Returns where the lamps shine from. */
export function fineDetails(F: Fine, b: VehicleBuild, x: Ctx) {
  const { g, glass, lights, lod, sw } = x, v = b.v, hi = lod === 0, N = 1, seg = hi ? 20 : 10; const ink = (h: string, gl: number, s: Parameters<Ctx['sw']>[0] = 'chrome') => { g.at = sw(s); g.color(h, gl); };
  const flip = (front: boolean, s: number) => (s > 0) !== front;
  /** Patch filled from an outline towards its middle; `depth` gives the lift at each ring. */
  const patch = (o: Geo, front: boolean, s: number, P: Pt[], rings: [number, number][], uv?: [number, number]) => { const c = outlineC(P), Q = dense(P, N); o.grid(Q.length, rings.length - 1, (i, j) => { const p = Q[i % Q.length], [k, d] = rings[j], q = F.on(front, s * lerp(c[0], p[0], k), lerp(c[1], p[1], k), d); return uv ? [...q, ...uv] : q; }, flip(front, s)); };
  /** Round reflector sunk into the body, with a glowing disc in front of it. */
  const bowl = (front: boolean, s: number, u: number, y: number, r: number, col: string, disc: readonly [number, number, number], lift: number, deep: number, lens?: string) => {
    const p = F.on(front, s * u, y, lift), n = F.on(front, s * u, y, lift + 0.01), d0: V3 = [(n[0] - p[0]) * 100, (n[1] - p[1]) * 100, (n[2] - p[2]) * 100], f = front ? 1 : -1, m: V3 = [d0[0] * 0.45, d0[1] * 0.3, d0[2] * 0.45 + f * 0.6], l = Math.hypot(...m), d: V3 = [m[0] / l, m[1] / l, m[2] / l], h = Math.hypot(d[0], d[2]), a: V3 = [d[2] / h, 0, -d[0] / h], c: V3 = [a[1] * d[2] - a[2] * d[1], a[2] * d[0] - a[0] * d[2], a[0] * d[1] - a[1] * d[0]];
    const at = (i: number, q: number, w: number): V3 => { const t = (i / seg) * 6.28318, C = Math.cos(t) * q * r, S = Math.sin(t) * q * r; return [p[0] + a[0] * C + c[0] * S + d[0] * w, p[1] + a[1] * C + c[1] * S + d[1] * w, p[2] + a[2] * C + c[2] * S + d[2] * w]; };
    const K = hi ? [1.12, 1, 0.86, 0.66, 0.42, 0.2] : [1.1, 1, 0.5, 0.2]; ink(col, 1); g.grid(seg, K.length - 1, (i, j) => at(i, K[j], j ? -deep * (1 - K[j] ** 2) : -0.004)); ink(lens ?? '#f4f7ff', 1); g.grid(seg, 2, (i, j) => at(i, [0.42, 0.28, 0][j], -deep * 0.8 + [0, 0.012, 0.02][j])); // reflector, then the bulb shield
    lights.color('#ffffff', 1); lights.grid(seg, 1, (i, j) => { const t = (i / seg) * 6.28318, q = j ? 0 : 1; return [...at(i, q * (front ? 1.12 : 1.35), 0.002), (disc[0] + Math.cos(t) * q * disc[2]) / 1024, 1 - (disc[1] + Math.sin(t) * q * disc[2]) / 256]; }, true); return p;
  };
  const badged = v.badge === 0;
  const heads: V3[] = [], tails: V3[] = [], smokedF = v.headlights === 1, smokedR = v.taillights === 3;
  // Dark inner skins, so nothing shows through the openings but shadow.
  ink('#ffffff', 0.05, 'dark'); if (lod < 2) for (const [front, y0, y1] of [[true, 0.19, 0.73], [false, 0.7, 0.96]] as const) g.grid(24, 3, (i, j) => F.on(front, lerp(-1.12, 1.12, i / 24), lerp(y0, y1, j / 3), -0.085), !front);
  for (const s of [1, -1]) {
    ink(smokedF ? '#24262d' : '#6d7380', 0.95); patch(g, true, s, LAMP_F, [[1, 0.001], [0.985, -0.012], [0.95, -0.052], [0.5, -0.06], [0, -0.06]]); ink('#0b0c10', 0.5); patch(g, true, s, LAMP_F, [[1.035, 0.0005], [1.0, 0.0025], [0.975, -0.004]]);
    const silver = smokedF ? '#5c6069' : '#f2f5fb'; heads.push(bowl(true, s, 0.735, 0.638, 0.06, silver, DISC.head, -0.014, 0.04)); bowl(true, s, 0.572, 0.637, 0.056, silver, DISC.head, -0.014, 0.036); bowl(true, s, 0.905, 0.645, 0.044, '#ff8a18', [30, 30, 2], -0.016, 0.022, '#ffb050');
    glass.color(smokedF ? '#0c0c12' : '#7d8492', smokedF ? 1 : 0.9); patch(glass, true, s, LAMP_F, [[1, 0.002], [0.94, 0.008], [0.75, 0.012], [0, 0.013]]);
    if (v.headlights === 3) { ink('#ffffff', 1, 'paint'); const top = LAMP_F.map(([a, y]) => [a, Math.max(y, lerp(0.628, 0.69, clamp((a - 0.4) / 0.7, 0, 1)))] as Pt); patch(g, true, s, top, [[1.02, 0.002], [0.9, 0.018], [0, 0.021]]); }
    if (v.frontBumper < 2) { ink('#17181c', 0.55); const ring = Array.from({ length: 16 }, (_, i) => [FOG[0] + Math.cos(i / 16 * 6.2832) * FOG[2], FOG[1] + Math.sin(i / 16 * 6.2832) * FOG[2]] as Pt); patch(g, true, s, ring, [[1.12, 0.001], [1, 0.004], [0.97, -0.03], [0, -0.034]]); bowl(true, s, FOG[0], FOG[1], FOG[2] * 0.8, '#eef2fa', DISC.fog, -0.008, 0.026); glass.color('#dfe6f5', 0.9); patch(glass, true, s, ring, [[0.98, 0.002], [0.6, 0.007], [0, 0.008]]); }
    // Tail lamps: chrome bucket and round reflectors under one red cover.
    const st = v.taillights; ink(smokedR ? '#33151b' : '#8a5a60', 0.95); patch(g, false, s, LAMP_R, [[1, 0.001], [0.985, -0.012], [0.96, -0.048], [0.5, -0.055], [0, -0.055]]); ink('#0b0c10', 0.5); patch(g, false, s, LAMP_R, [[1.03, 0.0005], [1.0, 0.0025], [0.975, -0.004]]);
    const big = st === 1 ? 0.056 : 0.048; tails.push(bowl(false, s, 0.79, 0.757, big, '#ffd8dc', DISC.tail, -0.024, 0.03, '#ff6070')); bowl(false, s, 0.79, 0.902, big * 0.92, '#ffd8dc', DISC.tail, -0.022, 0.028, '#ff6070');
    for (const [lo, hi, col] of [[0, 0.812, '#d4101e'], [0.812, 0.852, '#f0e4e6'], [0.852, 2, '#d4101e']] as const) { glass.color(smokedR ? '#140508' : col, smokedR ? 1 : 0.9); patch(glass, false, s, band(LAMP_R, lo, hi), [[1, 0.004], [0.85, 0.009], [0, 0.011]]); }
  }
  if (v.taillights === 2) { ink('#30060c', 0.95); const S = 16, y0 = 0.885, y1 = 0.93; g.grid(S, 2, (i, j) => F.on(false, lerp(-0.5, 0.5, i / S), lerp(y0, y1, j / 2), j === 1 ? 0.012 : 0.001), false); lights.color('#ffffff', 1); lights.grid(S, 2, (i, j) => [...F.on(false, lerp(-0.5, 0.5, i / S), lerp(y0, y1, j / 2), j === 1 ? 0.016 : 0.006), DISC.bar[0] / 1024, 1 - (DISC.bar[1] + (j - 1) * 50) / 256], false); }
  // Grille: five blades across a black hole, inside a painted frame.
  const span = (y: number) => lerp(0.285, 0.372, clamp((y - 0.545) / 0.14, 0, 1)) - 0.004, S = hi ? 12 : 6; for (let k = 0; k < 5; k++) { const y = 0.556 + k * 0.032; ink('#1c1d22', 0.75); g.grid(S, 4, (i, j) => { const Y = y + [-0.004, -0.007, 0.004, 0.009, 0.006][j]; return F.on(true, lerp(-1, 1, i / S) * span(Y), Y, [-0.05, -0.022, -0.016, -0.024, -0.05][j]); }); if (badged) { ink('#d5d9e2', 1); g.grid(S, 2, (i, j) => { const Y = y + [-0.003, 0.0015, 0.006][j]; return F.on(true, lerp(-1, 1, i / S) * span(Y), Y, [-0.018, -0.008, -0.016][j]); }); } }
  ink('#0c0d11', 0.4); g.grid(S, 1, (i, j) => F.on(true, lerp(-1, 1, i / S) * 0.37, j ? 0.715 : 0.53, -0.052)); if (badged) ink('#d5d9e2', 1); else ink('#ffffff', 1, 'paint'); { const P = dense(GRILLE_P, N), c = outlineC(GRILLE_P); g.grid(P.length, 4, (i, j) => { const p = P[i % P.length], k = [1.035, 1.028, 1.014, 1.0, 0.985][j]; return F.on(true, lerp(c[0], p[0], k), lerp(c[1], p[1], k + (k - 1) * 1.6), [0.0, 0.007, 0.009, 0.004, -0.03][j]); }, false); }
  if (v.frontBumper === 0) for (const P of INTAKES) { const [x0, x1, y0, y1] = [P[7][0], P[2][0], P[0][1], P[4][1]]; ink('#17181c', 0.4); for (let k = 0; k < 4; k++) g.grid(6, 2, (i, j) => F.on(true, lerp(x0 + 0.006, x1 - 0.006, i / 6), lerp(y0, y1, (k + 0.5) / 4) + [-0.005, 0.004, 0.006][j], [-0.02, -0.015, -0.045][j])); ink('#ffffff', 1, 'paint'); const Q = dense(P, 1), c = outlineC(P); g.grid(Q.length, 2, (i, j) => { const p = Q[i % Q.length], k = [1.0, 1.0, 0.99][j]; return F.on(true, lerp(c[0], p[0], k), lerp(c[1], p[1], k), [0, -0.004, -0.03][j]); }); }
  if (lod < 2) {
    // Body-coloured rubbing strip running round the bumpers and along the doors.
    const M: Pt[] = [[0.474, 0], [0.48, 0.008], [0.506, 0.009], [0.513, 0]], row = (n: number, f: (k: number, y: number, o: number) => V3, fl: boolean, tail = false) => { ink('#ffffff', 1, tail && (v.twoTone === 1 || v.twoTone === 3) ? 'paint2' : 'paint'); g.grid(n, 3, (i, j) => f(i / n, M[j][0], M[j][1]), fl); }; const n = hi ? 14 : 6;
    for (const s of [1, -1]) { row(n, (k, y, o) => F.on(true, s * lerp(0.44, 1.2, k), y, o), s < 0); row(n, (k, y, o) => F.on(false, s * lerp(0, 1.3, k), y + 0.05, o), s > 0, true); for (const [z0, z1] of [[-0.93, -0.2], [-0.185, 0.93]]) row(n, (k, y, o) => { const z = lerp(z0, z1, k); return [s * (F.sideX(z, y) + o), y, z]; }, s > 0);
      // Pull handles standing off a dark cup.
      for (const z of [-0.075, -0.86]) { const y = F.ysh(z) - 0.115, X = (q: number, o: number) => s * (F.sideX(q, y) + o); ink('#ffffff', 1, 'paint'); for (let i = 0; i < 6; i++) { const q0 = z + 0.085 - i * 0.0285, q1 = q0 - 0.0285, o = (i: number) => 0.006 + 0.021 * Math.sin((i / 6) * Math.PI) ** 0.45; g.tube([X(q0, o(i)), y, q0], [X(q1, o(i + 1)), y, q1], 0.0105, 0.0105, hi ? 8 : 4, false); } }
      // Rolled arch lips catch the light all the way round the wheel.
      for (const a of [WB / 2, -WB / 2]) { ink('#ffffff', 1, 'paint'); const m = hi ? 24 : 10; g.grid(m, 3, (i, j) => { const end = i === 0 || i === m, t = ((clamp(i, 1, m - 1) - 1) / (m - 2)) * Math.PI, q = F.Ra + [0.022, 0.012, -0.004, -0.008][j], z = a + Math.cos(t) * q, y = end ? F.sill + 0.012 : R + Math.sin(t) * q; return [s * (F.sideX(z, y) + [-0.004, 0.006, 0.004, -0.03][j]), y, z]; }, s < 0); }
    }
  }
  return { heads, tails };
}

const yR = curve([0.3, 1.338], [0.1, 1.376], [-0.35, 1.418], [-0.8, 1.392], [-1.1, 1.328], [-1.3, 1.268]), wr = (z: number) => 0.578 - 0.03 * ((z + 0.4) / 0.6) ** 2;
/** Height of the roof skin above any point of it. */
export const fineRoof = (X: number, z: number) => yR(z) + 0.045 * (1 - Math.min(1, Math.abs(X) / wr(clamp(z, -1.2, 0.18))) ** 4);

/** Cabin: glass, pillars and roof as one skin wrapped round a rounded plan. */
export function fineCabin(F: Fine, b: VehicleBuild, x: Ctx) {
  const { g, glass, lod, sw } = x, tw = b.v.twoTone === 2; type Loop = { zf: number; bf: number; zr: number; br: number; rx: number; rz: number; xs: (z: number) => number; y: (x: number, z: number) => number };
  const H = fineRoof;
  const base: Loop = { zf: 0.84, bf: 0.2, zr: -1.74, br: 0.15, rx: 0.075, rz: 0.055, xs: (z) => F.xsh(z) - 0.042, y: (X, z) => F.topY(z, Math.abs(X) / F.xsh(z)) + 0.004 }, top: Loop = { zf: 0.18, bf: 0.09, zr: -1.22, br: 0.08, rx: 0.06, rz: 0.05, xs: wr, y: H };
  const at = (L: Loop, part: number, f: number): V3 => { const F1 = part < 2, zc = F1 ? L.zf : L.zr, d = F1 ? 1 : -1, bow = F1 ? L.bf : L.br, xc = L.xs(zc), xe = xc - L.rx, face = (X: number) => zc + d * bow * (1 - (X / xc) ** 2); let X: number, z: number; if (part === 0 || part === 4) { X = xe * f; z = face(X); } else if (part === 2) { z = lerp(L.zf - L.rz, L.zr + L.rz, f); X = L.xs(z); } else { const z1 = zc - d * L.rz, x1 = L.xs(z1), z0 = face(xe), t = f, u = 1 - t, sl = (2 * bow * xe) / (xc * xc), cx = xc - 0.004, cz = z0 - d * sl * (cx - xe) * 0.7; X = u * u * xe + 2 * u * t * cx + t * t * x1; z = u * u * z0 + 2 * u * t * cz + t * t * z1; } return [X, L.y(X, z), z]; };
  type Kind = 'glass' | 'black' | 'paint'; const st: { p: number; f: number; w: number; k: Kind }[] = [], n = [1, 0.5, 0.3][lod], add = (p: number, f0: number, f1: number, steps: number, k: Kind) => { const m = Math.max(1, Math.round(steps * n)); for (let i = 0; i < m; i++) st.push({ p, f: lerp(f0, f1, i / m), w: p === 2 ? 1 : p === 0 || p === 4 ? 0 : 0.5, k }); };
  add(0, 0, 0.98, 9, 'glass'); add(0, 0.98, 1, 1, 'black'); add(1, 0, 1, 5, 'paint'); add(2, 0, 0.012, 1, 'black'); add(2, 0.012, 0.425, 7, 'glass'); add(2, 0.425, 0.462, 1, 'black'); add(2, 0.462, 0.748, 5, 'glass'); add(2, 0.748, 0.762, 1, 'black'); add(2, 0.762, 0.885, 9, 'glass'); add(2, 0.885, 0.896, 1, 'black'); add(2, 0.896, 1, 3, 'paint'); // rear parts run backwards, from the pillar to the middle
  { const m = Math.max(1, Math.round(5 * n)); for (let i = 0; i < m; i++) st.push({ p: 3, f: 1 - i / m, w: 0.5, k: 'paint' }); st.push({ p: 4, f: 1, w: 0, k: 'black' }); const q = Math.max(2, Math.round(9 * n)); for (let i = 0; i <= q; i++) st.push({ p: 4, f: 0.97 * (1 - i / q), w: 0, k: 'glass' }); }
  /** Side stations part ways towards the back, so that the quarter glass ends blunt and arched instead of in a point. */
  const lean = (f: number) => smoothstep(0.762, 0.885, f) * (f > 0.885 ? 1 - (f - 0.885) / 0.115 : 1), low = (q: { p: number; f: number }) => at(base, q.p, q.p === 2 ? q.f - 0.05 * lean(q.f) : q.f), high = (q: { p: number; f: number }) => at(top, q.p, q.p === 2 ? q.f + 0.1 * lean(q.f) : q.f);
  const V = [0, 0.03, 0.3, 0.6, 0.875, 0.9, 0.945, 0.98, 1], pt = (s: number, i: number, t: number): V3 => { const q = st[i]; if (q.p === 2) { const k = lerp(1, 0.64, clamp((q.f - 0.762) / 0.123, 0, 1) ** 2.4) + smoothstep(0.9, 1, q.f) * 0.36, c = V[4]; t = t <= c ? t * k : lerp(c * k, 1, (t - c) / (1 - c)); } const B = low(q), T = high(q), bul = Math.sin(Math.PI * t), d = q.p < 2 ? 1 : -1, side = q.w; return [s * (lerp(B[0], T[0], t) + 0.036 * bul * side), lerp(B[1], T[1], t) + 0.014 * bul * (1 - side), lerp(B[2], T[2], t) + d * 0.022 * bul * (1 - side)]; };
  const roof = tw ? 'black' : 'paint', ink0 = (h: string) => { g.at = sw('chrome'); g.color(h, 1); };
  for (const s of [1, -1]) for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
    const q = st[i], screen = q.p === 0 || q.p === 4, seal = j === 0, inG = j >= 1 && (screen ? j <= 4 : j <= 3); let k: Kind = q.k; if (q.k !== 'paint') k = seal ? 'black' : inG ? q.k : screen ? (j === 5 ? 'black' : 'paint') : j === 4 ? 'black' : 'paint';
    if (k === 'glass') { glass.color('#0a0a12', 1); glass.grid(1, 1, (a, c) => pt(s, i + a, V[j + c]), s > 0); } else if (seal && q.p === 2) { ink0('#d5d9e2'); g.grid(1, 1, (a, c) => pt(s, i + a, V[j + c]), s > 0); } else { g.at = sw(k === 'paint' ? roof : 'black'); g.color(k === 'paint' ? '#ffffff' : '#c8c8d0', k === 'paint' ? 1 : 0.6); g.grid(1, 1, (a, c) => pt(s, i + a, V[j + c]), s > 0); }
  }
  g.color('#ffffff', 1); const K = lod === 0 ? [1, 0.97, 0.92, 0.84, 0.7, 0.5, 0.25, 0] : lod === 1 ? [1, 0.93, 0.8, 0.4, 0] : [1, 0.7, 0]; for (const s of [1, -1]) g.grid(st.length - 1, K.length - 1, (i, j) => { const q = st[i], T = high(q), cz = clamp(T[2], -0.72, -0.12), X = T[0] * K[j], z = lerp(cz, T[2], K[j]); return [s * X, H(X, lerp(cz, T[2], K[j])), z, ...x.uvTop(s * X, z)]; }, s > 0);
  // The door tops roll over into the glass.
  const m = [30, 12, 6][lod]; for (const s of [1, -1]) g.grid(m, 3, (i, j) => { const z = lerp(0.88, -1.66, i / m), X = F.xsh(z), k = [0, 0.018, 0.045, 0.2][j]; return [s * (X - k), F.ysh(z) + [0, 0.005, 0.006, 0.0][j], z, ...x.uvSide(s > 0, z, F.ysh(z) - 0.012)]; }, s < 0);
  if (lod === 0) { // wipers lying on the screen, stub aerial at the back of the roof
    const P = (a: number, t: number): V3 => { const q = clamp(Math.abs(a), 0, 1), B = at(base, 0, q), T = at(top, 0, q), sg = Math.sign(a); return [sg * lerp(B[0], T[0], t), lerp(B[1], T[1], t) + 0.02, lerp(B[2], T[2], t) + 0.024]; }; g.at = sw('black'); g.color('#ffffff', 0.35); for (const [a0, a1] of [[-0.75, -0.06], [0.04, 0.72]]) { g.tube(P(a0, 0.03), P(a1, 0.12), 0.006, 0.005, 5, false); g.tube(P(a1 + 0.05, -0.02), P((a0 + a1) / 2, 0.08), 0.009, 0.006, 5, false); } g.tube([0, H(0, -0.98), -0.98], [0, H(0, -0.98) + 0.16, -1.1], 0.007, 0.003, 6, false);
  }
}

/** Cloth and leather that is actually padded. */
export function fineSeats(inn: Geo, driver: V3, wi: number) {
  const pad = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, rx: number, hex: string, e = 0.42) => { inn.color(hex, 0.3); inn.place(cx, cy, cz, rx); const f = (q: number) => Math.sign(q) * Math.abs(q) ** e; inn.grid(14, 8, (i, j) => { const a = (i / 14) * 6.28318, t = (j / 8 - 0.5) * Math.PI, c = Math.cos(t); return [f(Math.cos(a)) * f(c) * sx / 2, f(Math.sin(t)) * sy / 2, f(Math.sin(a)) * f(c) * sz / 2]; }, true); inn.unplace(); };
  const A = '#c2ae88', B = '#a8946e', zc = driver[2] + 0.12;
  for (const x of [0.35, -0.35]) { pad(x, 0.47, zc + 0.02, 0.36, 0.15, 0.5, -0.08, A); for (const s of [1, -1]) { pad(x + s * 0.2, 0.5, zc + 0.02, 0.1, 0.17, 0.48, -0.08, B); pad(x + s * 0.19, 0.78, zc - 0.27, 0.1, 0.5, 0.17, -0.24, B); } pad(x, 0.8, zc - 0.29, 0.34, 0.6, 0.12, -0.24, A); pad(x, 1.17, zc - 0.39, 0.25, 0.15, 0.09, -0.2, A, 0.55); for (const s of [1, -1]) { inn.color('#c9ccd4', 0.9); inn.tube([x + s * 0.05, 1.04, zc - 0.36], [x + s * 0.05, 1.12, zc - 0.38], 0.006, 0.006, 5, false); } }
  pad(0, 0.48, -0.98, wi * 1.75, 0.2, 0.5, -0.06, A, 0.3); pad(0, 0.8, -1.26, wi * 1.7, 0.6, 0.16, -0.36, A, 0.3); for (const x of [0.33, -0.33]) pad(x, 1.1, -1.4, 0.26, 0.13, 0.09, -0.3, B, 0.55);
}

/** Painted in 1024 px atlas units; anything cleared to transparent becomes a hole in the bodywork. */
export function fineHoles(F: Fine, b: VehicleBuild, region: 'front' | 'rear' | 'left' | 'right', c: C) {
  const front = region === 'front', back = region === 'rear', side = !front && !back, sets: [boolean, Pt[]][] = []; const v = b.v;
  for (const m of side ? [region === 'left' ? 1 : -1] : [1, -1]) { sets.push([true, m > 0 ? LAMP_F : mirror(LAMP_F)], [false, m > 0 ? LAMP_R : mirror(LAMP_R)]); if (front && v.frontBumper < 2) sets.push([true, Array.from({ length: 20 }, (_, i) => [m * FOG[0] + Math.cos(i / 20 * 6.2832) * FOG[2], FOG[1] + Math.sin(i / 20 * 6.2832) * FOG[2]] as Pt)]); }
  if (front) { sets.push([true, GRILLE_P]); if (v.frontBumper === 0) sets.push(...INTAKES.map((p) => [true, p] as [boolean, Pt[]])); }
  c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; for (const [f, P] of sets) { if (side ? false : f !== front) continue; c.beginPath(); for (const [s, y] of dense(P, 5)) { if (side) { const { a, z } = F.place(f, s), q = a < 1 ? (f ? 1 : -1) * (1 - a) * 0.74 : 0; c.lineTo(F.zf - z - q, y); } else c.lineTo(F.on(f, s, y)[0], y); } c.closePath(); c.fill(); } c.restore();
}
