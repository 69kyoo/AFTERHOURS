import type { VehicleBuild } from '@shared/build.ts';
import { clamp, lerp } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import type { Shape } from './shapes.ts';
import type { Outline } from './outline.ts';
import { at, stamp, type Stamp } from './parts.ts';

/** The surface functions of one car, as made in body.ts. */
export interface Surface {
  b: VehicleBuild; sh: Shape; wb: number; w: number; zf: number; zr: number; Ra: number; R: number; sill: number; bF: number; bR: number; fine: boolean;
  ysh(z: number): number; sideX(z: number, y: number): number; xsh(z: number): number; warp(z: number, a: number, t: number): number; tOf(y: number, z: number): number; topY(z: number, a: number): number; halfW(z: number): number; roofTop(z: number): number;
  beltX(z: number): number; wr: number; /** Way round the corners, by distance from the middle. */ on?: (front: boolean, s: number, y: number, off?: number) => V3; /** The measured outline, for every car but the Passat. */ form: Outline | null;
}
/** Parts that stay on the body, and parts that move with a panel. */
export interface Kit { fixed: Geo; hood: Geo; boot: Geo; left: Geo; right: Geo }

/** Way round a bumper: `s` runs from the middle of the car out to the corner and back along the side. */
function round(S: Surface, front: boolean) {
  const z0 = front ? S.zf : S.zr, d = front ? -1 : 1, yr = 0.42, arch = (front ? S.wb / 2 + S.Ra : S.wb / 2 + S.Ra) + 0.012, zEnd = front ? arch : -arch;
  if (S.on) { let s = 0.7; while (s < 2 && (front ? S.on(true, s, yr)[2] > zEnd : S.on(false, s, yr)[2] < zEnd)) s += 0.01; const k = s / 1.2; return (q: number, y: number, off: number) => S.on!(front, q * k, y, off); }
  const X0 = S.sideX(z0, yr), T: [number, number][] = [[X0, z0]]; let s = X0, px = X0, pz = S.warp(z0, 1, 0.4);
  for (let i = 1; i <= 50; i++) { const z = z0 + d * i * 0.015, x = S.sideX(z, yr), w = S.warp(z, 1, 0.4); s += Math.hypot(x - px, w - pz); px = x; pz = w; T.push([s, z]); if (front ? w < zEnd : w > zEnd) break; }
  const sEnd = s, raw = (q: number, y: number): V3 => { const a = Math.abs(q), g = q < 0 ? -1 : 1; if (a <= X0) return [(q / X0) * S.sideX(z0, y), y, S.warp(z0, a / X0, S.tOf(y, z0))]; let i = 1; while (i < T.length - 1 && T[i][0] < a) i++; const k = clamp((a - T[i - 1][0]) / (T[i][0] - T[i - 1][0]), 0, 1.5), z = lerp(T[i - 1][1], T[i][1], k); return [g * S.sideX(z, y), y, S.warp(z, 1, S.tOf(y, z))]; };
  const place = (q: number) => { const a = Math.abs(q), g = q < 0 ? -1 : 1; return g * (a <= 0.8 ? (a / 0.8) * X0 : X0 + ((a - 0.8) / 0.4) * (sEnd - X0)); };
  // The corner itself is a hard edge, so the direction parts stand off in is averaged over a hand's width.
  return (q: number, y: number, off: number): V3 => { const c = place(q), p = raw(c, y), e = 0.09, a = raw(c + e, y), b = raw(c - e, y), l = (Math.hypot(a[0] - b[0], a[2] - b[2]) || 1) * (front ? 1 : -1); return [p[0] - ((a[2] - b[2]) / l) * off, y, p[2] + ((a[0] - b[0]) / l) * off]; };
}

export function fitKit(S: Surface): Kit {
  const { b, sh, wb, w, zf, zr, Ra, R, sill } = S, v = b.v, K: Kit = { fixed: new Geo(), hood: new Geo(), boot: new Geo(), left: new Geo(), right: new Geo() };
  const put = (g: Geo, n: string, o: Stamp) => stamp(g, n, { ...o, skin: true });
  if (v.frontBumper) { const f = round(S, true); put(K.fixed, `fb_${v.frontBumper}`, { map: (x, y, z) => f(x, y + S.bF, z) }); }
  if (v.rearBumper) { const f = round(S, false); put(K.fixed, `rb_${v.rearBumper}`, { map: (x, y, z) => f(x, y + S.bR, z) }); }
  if (v.skirts) for (const s of [1, -1]) { const za = -wb / 2 + Ra + 0.015, zb = wb / 2 - Ra - 0.015; put(K.fixed, `sk_${v.skirts}`, { map: (x, y, z) => { const q = lerp(za, zb, z); return [s * (S.sideX(q, sill + Math.max(0.05, y)) + x), sill + y, q]; } }); }
  if (v.widebody === 2) for (const a of [wb / 2, -wb / 2]) for (const s of [1, -1]) {
    const rr = Math.sqrt(Math.max(0.01, Ra * Ra - (R - sill) ** 2)); // starts and ends on the sill line
    put(K.fixed, 'of', { map: (x, y, z) => { const z0 = rr * Math.cos(Math.PI * (1 - z)), y0 = Math.max(sill, R + Math.sqrt(Math.max(0, Ra * Ra - z0 * z0))), l = Math.hypot(z0, y0 - R), q = a + z0 + (z0 / l) * y, h = y0 + ((y0 - R) / l) * y; return [s * (S.sideX(q, h) + x), h, q]; } });
  }
  // Mirrors ride on the front doors.
  for (const s of [1, -1]) { const z = (S.form?.f.mirror ?? sh.cowlZ - 0.09) - 0.03; put(s > 0 ? K.left : K.right, `mr_${v.mirrors}`, { m: at(s * (S.beltX(z) - 0.004), S.ysh(z) + 0.012, z, 0, 0, 0, [s, 1, 1]), look: S.fine && !v.mirrors ? { paint: { hex: '#e6eaf2', gloss: 1 } } : undefined }); }
  if (v.hood) { const L = zf - sh.cowlZ, k = Math.min(1, L / 1.15), zc = lerp(sh.cowlZ, zf, v.hood === 2 ? 0.44 : 0.46); put(K.hood, `hd_${v.hood}`, { map: (x, y, z) => { const q = zc + z * k, X = x * Math.min(1, w / 0.86); return [X, S.topY(q, Math.abs(X) / S.xsh(q)) + y + 0.009, S.warp(q, Math.abs(X) / S.xsh(q), 1)]; } }); }
  if (v.roof === 1) put(K.fixed, 'rf_1', { map: (x, y, z) => { const q = sh.roofF - 0.24 + z; return [x, S.roofTop(q) - 0.05 * Math.abs(x / S.wr) ** 3 + y, q]; } });
  if (v.roof === 2) { const len = sh.roofF - sh.roofR - 0.12, zc = (sh.roofF + sh.roofR) / 2, y0 = S.roofTop(zc) - 0.012, k = Math.min(1, S.wr / 0.56); put(K.fixed, 'rf_2', { map: (x, y, z) => [x * k, y0 + y, zc + (Math.abs(z) > 0.3 || Math.abs(x) > 0.41 ? z * len : z * Math.min(len, 1))] }); }
  if (v.roof === 3) put(K.fixed, 'rf_3', { map: (x, y, z) => { const q = sh.roofR + 0.06 + z; return [x, S.roofTop(q) - 0.045 * Math.abs(x / S.wr) ** 3 + y, q]; } });
  if (v.spoiler) {
    const hatch = sh.hatch === true, sy = hatch ? S.roofTop(sh.roofR) + 0.012 : S.topY(zr + 0.2, 0), sz = hatch ? sh.roofR - 0.03 : zr + 0.17, W = Math.min(1.62, w * 1.78);
    if (v.spoiler === 1) { const z0 = hatch ? sh.roofR + 0.05 : zr + 0.3, z1 = hatch ? sh.roofR - 0.17 : zr; put(K.boot, 'sp_1', { map: (x, y, z) => { const X = x * (hatch ? S.wr * 0.9 : S.halfW(zr) * 0.93), a = Math.abs(x), q = lerp(z0, z1, z); return hatch ? [X, S.roofTop(sh.roofR) - 0.045 * a * a + 0.004 + y * 0.3, q] : [X, S.topY(Math.max(q, zr + 0.06), a * 0.93) + y, S.warp(q, a * 0.93, 1)]; } }); }
    else { const k = [0, 0, hatch ? 1.16 / 1.44 : (W * 0.92) / 1.44, W / 1.55, W / 1.55, W / 1.55][v.spoiler]; put(K.boot, `sp_${v.spoiler}`, { m: at(0, sy + (v.spoiler === 2 && !hatch ? 0.02 : 0), sz, 0, 0, 0, [k, hatch && v.spoiler === 2 ? 0.7 : 1, 1]) }); }
  }
  return K;
}
/** Tail pipe whose outlet sits at `e`: `side` is 0 for one that points back, or the side it leaves from. */
export const fitTip = (g: Geo, design: number, e: V3, side = 0) => stamp(g, `tip_${design}`, { m: at(e[0], e[1], e[2], 0, side * -Math.PI / 2, 0), skin: true });
