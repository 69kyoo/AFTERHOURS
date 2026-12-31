import type { VehicleBuild } from '@shared/build.ts';
import { clamp, lerp } from '@shared/math.ts';
import type { Geo, V3 } from '../render/geo.ts';
import type { SWATCH } from './atlas.ts';
import type { Outline } from './outline.ts';

type Pt = [number, number];
type Kind = 'glass' | 'black' | 'paint';
interface Ctx { g: Geo; glass: Geo; lod: 0 | 1 | 2; sw: (k: keyof typeof SWATCH) => [number, number]; uvTop: (x: number, z: number) => [number, number]; uvSide: (left: boolean, z: number, y: number) => [number, number]; /** Rear screen: half width share, bottom and top. */ rear?: [number, number, number] }

/** Drops the corners that matter least until `n` are left. */
const thin = (p: Pt[], n: number): Pt[] => { const q = [...p]; while (q.length > n) { let best = 0, low = 9; q.forEach((b, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length], s = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])); if (s < low) { low = s; best = i; } }); q.splice(best, 1); } return q; };
/** Cuts the corners of an outline once, so that small windows do not end in points. */
const round = (p: Pt[], r = 0.035): Pt[] => p.flatMap((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), cos = ((a[0] - b[0]) * (c[0] - b[0]) + (a[1] - b[1]) * (c[1] - b[1])) / (la * lc); if (cos < -0.8) return [b]; const ka = Math.min(0.4, r / la), kc = Math.min(0.4, r / lc); return [[lerp(b[0], a[0], ka), lerp(b[1], a[1], ka)], [lerp(b[0], c[0], kc), lerp(b[1], c[1], kc)]] as Pt[]; });
/** Heights at which a vertical line just beside z crosses an outline, from the bottom up, taken at z0 or z1. */
const cross = (p: Pt[], z0: number, z1: number): [number, number][] => { const m = (z0 + z1) / 2, o: [number, number, number][] = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if ((a[0] < m) === (b[0] < m)) return; const y = (z: number) => a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]); o.push([y(m), y(z0), y(z1)]); }); return o.sort((a, b) => a[0] - b[0]).map((q) => [q[1], q[2]]); };

/** Glass, pillars and roof. The side is cut into upright slices, so every window has the outline it has in the drawing. */
export function formCabin(O: Outline, b: VehicleBuild, x: Ctx) {
  const { g, glass, lod, sw } = x, f = O.f, dark = b.v.twoTone === 2, [, p0] = f.ws, [, q0] = f.rs, n = lod === 2 ? 5 : 99;
  const set = (k: Kind) => { if (k === 'glass') { glass.color('#0a0a12', 1); return glass; } if (k === 'black') { g.at = sw('black'); g.color('#c8c8d0', 0.55); } else { g.at = sw(dark ? 'black' : 'paint'); g.color('#ffffff', 1); } return g; };
  const fit = (P: Pt[], o: number): Pt[] => P.map(([z, y]) => [z, clamp(y, O.ysh(z) + 0.006 + o, O.lid(z) - 0.008 - o)] as Pt), out = fit(thin(f.out, n + 2), 0), win = f.win.map((p) => fit(lod ? thin(p, n) : round(p), 0.006));
  const zs = new Set<number>([p0, q0, f.ws[3], f.rs[3], ...out.map((p) => p[0]), ...win.flat().map((p) => p[0])]), step = [0.09, 0.2, 9][lod]; if (lod < 2) for (let z = q0; z < p0; z += step) zs.add(z);
  const Z = [...zs].filter((z) => z >= q0 && z <= p0).sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 1e-4), row = [0.13, 0.22, 9][lod], frame: Kind = f.painted ? 'paint' : 'black';
  for (let i = 0; i < Z.length - 1; i++) {
    const a = Z[i], c = Z[i + 1], lo: Pt = [O.ysh(a), O.ysh(c)], hi: Pt = [O.lid(a), O.lid(c)], cuts: { y: [number, number]; w: 0 | 1 }[] = [...cross(out, a, c).map((y) => ({ y, w: 0 as const })), ...win.flatMap((p) => cross(p, a, c).map((y) => ({ y, w: 1 as const })))].sort((p, q) => p.y[0] + p.y[1] - q.y[0] - q.y[1]);
    let at: [number, number] = lo, inO = false, inW = false; const put = (to: [number, number]) => {
      const h = Math.max(to[0] - at[0], to[1] - at[1]); if (h > 0.0005) { const kind: Kind = inW ? 'glass' : inO ? frame : 'paint', m = Math.max(1, Math.min(4, Math.ceil(h / (kind === 'paint' && lod === 0 ? 0.045 : row)))), o = set(kind); for (const s of [1, -1]) o.grid(1, m, (e, j) => { const z = e ? c : a, y = lerp(at[e], to[e], j / m); return [s * O.cabX(z, y), y, z]; }, s < 0); } at = to; };
    for (const q of cuts) { put([Math.max(at[0], q.y[0]), Math.max(at[1], q.y[1])]); if (q.w) inW = !inW; else inO = !inO; } put([Math.max(at[0], hi[0]), Math.max(at[1], hi[1])]);
  }
  /** A flat piece lying on the cabin side. */
  const lay = (P: Pt[], o: number) => { const z = [...new Set(P.map((p) => p[0]))].sort((a, b) => a - b); for (let i = 0; i < z.length - 1; i++) { const y = cross(P, z[i], z[i + 1]); if (y.length > 1) for (const s of [1, -1]) g.grid(1, 2, (e, j) => { const h = lerp(y[0][e], y[1][e], j / 2); return [s * (O.cabX(z[i + e], h) + o), h, z[i + e]]; }, s < 0); } };
  if (lod < 2) { set('black'); for (const [z0, z1] of f.bars ?? []) { let W = win[0], best = -1; for (const p of win) { const l = Math.min(...p.map((q) => q[0])), h = Math.max(...p.map((q) => q[0])), k = Math.min(z0 - l, h - z0); if (k > best) { best = k; W = p; } } const ys = W.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), n = 6, zb = (y: number) => lerp(z0, z1, (y - y0) / (y1 - y0)), pts: Pt[] = []; for (let i = 0; i <= n; i++) { const y = lerp(y0, y1, i / n), z = zb(y), c = cross(W, z - 1e-3, z + 1e-3); if (c.length > 1) pts.push([z, clamp(y, c[0][0], c[1][0])]); } for (const s of [1, -1]) g.grid(pts.length - 1, 1, (i, j) => { const [z, y] = pts[i], q = z + (j ? 0.011 : -0.011); return [s * (O.cabX(q, y) + 0.004), y, q]; }, s > 0); } }
  if (lod < 2) for (const p of f.extra ?? []) { set('black'); lay(p, 0.004); }
  if (f.chrome && lod < 2) { g.at = sw('chrome'); g.color('#e2e5ec', 1); for (const s of [1, -1]) out.forEach((a, i) => { const b = out[(i + 1) % out.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, m = Math.max(1, Math.ceil(l / 0.12)); const P = (k: number, o: number): V3 => { const z = lerp(a[0], b[0], k) + nz * o, y = lerp(a[1], b[1], k) + ny * o; return [s * (O.cabX(z, y) + 0.004), y, z]; }; g.grid(m, 1, (i, j) => P(i / m, j ? 0.007 : -0.007), s < 0); }); }

  // Screens: glass, a black seal, then the painted pillar rolling round to the side.
  for (const front of [true, false]) {
    const P = O.pane(front), R = front ? undefined : x.rear, W = R?.[0] ?? (O.hatch && !front ? 0.84 : 0.925), lo = R?.[1] ?? (O.hatch && !front ? 0.07 : 0.045), hi = R?.[2] ?? (O.hatch && !front ? 0.88 : 0.94);
    const A = lod === 2 ? [0, W, 1] : [0, W * 0.35, W * 0.62, W * 0.84, W, W + 0.022, lerp(W + 0.022, 1, 0.4), lerp(W + 0.022, 1, 0.75), 1], T = lod === 2 ? [0, lo, hi, 1] : [0, lo, lerp(lo, hi, 0.33), lerp(lo, hi, 0.66), hi, hi + 0.022, 1], iw = A.indexOf(W), t0 = 1, t1 = T.indexOf(hi);
    for (const s of [1, -1]) for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < T.length - 1; j++) {
      const inA = i < iw, seal = lod < 2 && i <= iw && j <= t1, k: Kind = inA && j >= t0 && j < t1 ? 'glass' : seal || (front && j === 0) ? 'black' : 'paint', m = k === 'glass' && lod === 0 ? 2 : 1;
      set(k).grid(m, 1, (e, c) => P(s * lerp(A[i], A[i + 1], e / m), T[j + c]), (s > 0) !== front);
    }
  }
  const nq = [12, 6, 2][lod], K = [[0, 0.25, 0.5, 0.7, 0.82, 0.9, 0.955, 1], [0, 0.45, 0.8, 0.93, 1], [0, 0.8, 1]][lod]; g.color('#ffffff', 1);
  for (const s of [1, -1]) g.grid(nq, K.length - 1, (i, j) => { const p = O.roofAt(s * K[j], i / nq); return [...p, ...x.uvTop(p[0], p[2])]; }, s < 0);
  // The door tops roll over into the glass.
  const m = [28, 12, 6][lod]; for (const s of [1, -1]) g.grid(m, 3, (i, j) => { const z = lerp(p0, q0, i / m), X = O.xsh(z), k = [0, 0.014, 0.034, 0.16][j]; return [s * (X - k), O.ysh(z) + [0, 0.006, 0.008, 0.002][j], z, ...x.uvSide(s > 0, z, O.ysh(z) - 0.012)]; }, s < 0);
}
