import type { VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { clamp, lerp, smoothstep } from '@shared/math.ts';
import type { V3 } from '../render/geo.ts';
import { FORMS, type Form } from './forms.ts';

/**
 * Turns the measured outline of a car (forms.ts) into the surface functions body.ts, kit.ts, panels.ts and skin.ts work with.
 * The silhouette from the side is the drawing: every height and every overhang comes from its knots, not from a shared recipe.
 */
type Pt = [number, number];
export type FormId = keyof typeof FORMS;
/** Smooth curve through knots that never swings past them, so a bumper step stays a step. Flat outside. */
export const curve = (...pts: Pt[]) => {
  const k = [...pts].sort((a, b) => a[0] - b[0]).filter((p, i, l) => !i || p[0] - l[i - 1][0] > 1e-4), d = k.slice(1).map((p, i) => (p[1] - k[i][1]) / (p[0] - k[i][0]));
  const m = k.map((_, i) => (!i ? d[0] ?? 0 : i === k.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return (x: number) => { if (x <= k[0][0]) return k[0][1]; if (x >= k[k.length - 1][0]) return k[k.length - 1][1]; let i = 0; while (x > k[i + 1][0]) i++; const [x0, y0] = k[i], [x1, y1] = k[i + 1], h = x1 - x0, t = (x - x0) / h, t2 = t * t, t3 = t2 * t; return y0 * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
};
const cm = (p: Pt[]): Pt[] => p.map(([a, b]) => [a / 100, b / 100]);
/** Everything in the form in metres. */
export const metres = (f: Form) => ({ ...f, nose: cm(f.nose), hood: cm(f.hood), belt: cm(f.belt), deck: cm(f.deck), tail: cm(f.tail), roof: cm(f.roof), out: cm(f.out), win: f.win.map(cm), bars: f.bars && cm(f.bars), extra: f.extra?.map(cm), crease: cm(f.crease), ws: f.ws.map((q) => q / 100) as Form['ws'], rs: f.rs.map((q) => q / 100) as Form['rs'], door: [f.door[0] / 100, f.door[1] / 100] as Pt, pillar: [f.pillar[0] / 100, f.pillar[1] / 100] as Pt, last: f.last && ([f.last[0] / 100, f.last[1] / 100] as Pt), mirror: f.mirror / 100, hf: f.hf / 100, tf: f.tf / 100, hips: (f.hips ?? 0) / 100, flare: (f.flare ?? 1.8) / 100, corner: f.corner ?? 6, sill: (f.sill ?? 20) / 100 });
export type Metric = ReturnType<typeof metres>;
/** Door edges below the glass, front door first. */
export interface DoorEdge { z0: number; z1: number; /** A rear door reaches back over the wheel arch: from this height up its edge leans to `zb` at the sill of the window. */ ya?: number; zb?: number; yb?: number }
export const doorsOf = (f: Metric, four: boolean, wb: number, Ra: number, R: number): DoorEdge[] => {
  const zC = -wb / 2 + Ra + 0.06, end = Math.min(...f.out.map((p) => p[0])); if (!four) return [{ z0: f.door[0], z1: Math.max(zC, f.door[1]) }];
  const rear: DoorEdge = { z0: f.door[1], z1: zC }, zb = f.last ? f.last[0] : end + 0.03, yb = curve(...f.belt)(zb);
  if (zb < zC - 0.05) for (let ya = R; ya < yb - 0.1; ya += 0.01) { const dz = zb - zC, dy = yb - ya, l = Math.hypot(dz, dy), k = clamp(((-wb / 2 - zC) * dz + (R - ya) * dy) / (l * l), 0, 1); if (Math.hypot(zC + dz * k + wb / 2, ya + dy * k - R) > Ra + 0.03) { Object.assign(rear, { ya, zb, yb }); break; } }
  return [{ z0: f.door[0], z1: f.door[1] }, rear];
};
/** Rear edge of a door at height y. */
export const backOf = (d: DoorEdge, y: number) => (d.ya !== undefined && y > d.ya ? lerp(d.z1, d.zb!, Math.min(1, (y - d.ya) / (d.yb! - d.ya))) : d.z1);

export type Outline = ReturnType<typeof outline>;
export function outline(b: VehicleBuild, lift = 0) {
  const c = CARS[b.car], v = b.v, f = metres(FORMS[b.car as FormId]), wb = c.wheelbase, w = c.width / 2, R = c.wheelRadius, Ra = R + 0.05, kitF = v.frontBumper, kitR = v.rearBumper;
  const zf = Math.max(...f.nose.map((p) => p[1])), zr = Math.min(...f.tail.map((p) => p[1])), sill = f.sill + lift - (v.skirts > 0 ? 0.02 : 0);
  const bF = kitF ? Math.min(f.nose[0][0], [0, 0.17, 0.14, 0.13][kitF] + lift) : f.nose[0][0], bR = kitR ? Math.min(f.tail[0][0], [0, 0.2, 0.19, 0.27][kitR] + lift) : f.tail[0][0];
  const cr0 = f.flank === 'box' ? 0.02 : 0.03, crR = 0.02, soft = f.corner;
  // Centre line: up the nose, over the bonnet; and up the tail, over the boot.
  const yN = f.hf + cr0, noseZ = curve(...f.nose, ...f.hood.map(([z, y]): Pt => [y, z])), zN = noseZ(yN), hoodY = curve([zN, yN], ...f.hood.filter((p) => p[0] < zN - 0.03));
  const yT = f.tf + crR, end = f.deck[f.deck.length - 1], tailZ = curve(...f.tail, [end[1], end[0]]), zT = tailZ(yT), deckY = curve([zT, yT], ...f.deck.filter((p) => p[0] > zT + 0.02));
  const y14 = 0.14, noseP = (t: number) => noseZ(Math.max(bF + 0.01, lerp(y14, yN, t))) - zf + (kitF >= 2 ? 0.03 * smoothstep(0.62, 0.45, t) : 0), tailP = (t: number) => zr - tailZ(Math.max(bR + 0.01, lerp(y14, yT, t)));
  // The corners seen from above: the face bows, then the corner proper turns into the flank.
  const rF = Math.min(0.17 + soft * 0.016, zf - wb / 2 - Ra + 0.1), rR = Math.min(0.15 + soft * 0.014, -wb / 2 - Ra - zr + 0.1), nF = zf - wb / 2 - Ra, nR = -wb / 2 - Ra - zr, bF0 = 0.02 + soft * 0.017, bR0 = 0.015 + soft * 0.0105, /* where the wheel is close to the end, less of the roundness can come from the bow */ bowF = Math.min(bF0, clamp(nF, 0.26, 0.75) * 0.3), bowR = Math.min(bR0, clamp(nR, 0.26, 0.75) * 0.24), dF = 0.035 + soft * 0.0095 + (bF0 - bowF) * 0.4, dR = 0.03 + soft * 0.0075 + (bR0 - bowR) * 0.4, cutF = rF * 0.05, cutR = rR * 0.05;
  const inset = (r: number, d: number, q: number) => { const t = clamp(1 - q / r, 0, 1) * 0.985; return d * (1 - Math.sqrt(1 - t * t)); }, band = (near: number, t: number) => lerp(clamp(near, 0.26, 0.75), 0.75, smoothstep(0.62, 0.92, t));
  const wF = (z: number, t: number) => smoothstep(zf - band(nF, t), zf, z), wR = (z: number, t: number) => smoothstep(zr + band(nR, t) * 0.85, zr, z);
  const warp = (z: number, a: number, t: number) => z + wF(z, t) * (-bowF * a ** 2.3 + noseP(t)) - wR(z, t) * (-bowR * a ** 2.3 + tailP(t));
  const [m0, p0] = f.ws, [n0, q0] = f.rs, beltY = curve(...f.belt), centre = (z: number) => (z > 0 ? hoodY(z + wF(z, 1) * noseP(1)) : deckY(z - wR(z, 1) * tailP(1)));
  const crW = centre(p0) - beltY(p0), crD = centre(q0) - beltY(q0);
  const ysh = (z: number) => { if (z <= p0 && z >= q0) return beltY(z); if (z > p0) { const k = clamp((zf - z) / (zf - p0), 0, 1); return centre(z) - lerp(cr0, crW, k ** 1.3); } const k = clamp((z - zr) / (q0 - zr), 0, 1); return centre(z) - lerp(crR, crD, k ** 1.3); };
  const halfW = (z: number) => w - f.flare * 0.55 - f.hips * (1 - Math.exp(-(((z + wb / 2) / 0.55) ** 2)) - 0.6 * Math.exp(-(((z - wb / 2) / 0.5) ** 2))) - (0.012 + soft * 0.002) * smoothstep(wb / 2 - 0.2, zf, z) - (0.016 + soft * 0.0025) * smoothstep(-wb / 2 + 0.3, zr, z) - inset(rF, dF, zf - z) - inset(rR, dR, z - zr);
  const creaseY = curve(...f.crease), tOf = (y: number, z: number) => clamp((y - y14) / (ysh(z) - y14), 0, 1);
  /** How far the flank stands in at height y. */
  const prof = (z: number, y: number) => {
    const top = ysh(z), yc = Math.min(creaseY(z), top - 0.05), u = clamp((y - yc) / (top - yc), 0, 1.05), s = clamp((yc - y) / (yc - sill), 0, 1.3), tuck = -0.05 * Math.max(0, (s - 0.68) / 0.32) ** 2;
    if (f.flank === 'box') return tuck * 0.8 - 0.012 * smoothstep(0, 0.09, s) * (1 - s * 0.4) - 0.014 * u - 0.03 * u ** 5;
    if (f.flank === 'modern') return tuck - 0.02 * smoothstep(0, 0.1, s) * (1 - smoothstep(0.25, 0.8, s) * 0.7) - 0.034 * u - 0.036 * u ** 4;
    return tuck - 0.012 * Math.sin(Math.PI * clamp(s / 0.75, 0, 1)) - 0.03 * u ** 1.6 - 0.045 * u ** 4;
  };
  const flare = [f.flare, 0.055, 0.05][v.widebody], archs = [wb / 2, -wb / 2];
  const flareAt = (z: number, y: number) => { let o = 0; if (y > sill - 0.02) for (const a of archs) { const d = Math.hypot(z - a, y - R) - Ra; o += flare * Math.exp(-((d / (v.widebody ? 0.17 : 0.095)) ** 2)); } return o; };
  const sideX = (z: number, y: number) => halfW(z) + prof(z, y) + flareAt(z, y), xsh = (z: number) => sideX(z, ysh(z));
  /** Bonnet and boot. The centre keeps to the drawing, the middle panel stands a little above the wings. */
  const topY = (z: number, a0: number) => { const a = Math.min(1, a0), y = ysh(z), h = z > 0 ? smoothstep(p0, p0 + 0.15, z) * smoothstep(zf, zf - 0.25, z) : 0, e = lerp(0.72, 0.5, clamp((z - p0) / (zf - p0), 0, 1)); return y + (centre(z) - y) * (1 - a ** (f.flank === 'box' ? 4.5 : 3)) - h * 0.012 * smoothstep(e - 0.03, e + 0.05, a) * (1 - a ** 8); };
  /** Rows keep to the crease along the doors, so it stays sharp. Ends stay evenly spaced to meet the nose and the tail. */
  const rowY = (z: number, lo: number, q: number, qc: number) => { const hi = ysh(z), even = lerp(lo, hi, qc), k = smoothstep(zf - 0.05, zf - 0.5, z) * smoothstep(zr + 0.05, zr + 0.5, z), yc = lerp(even, clamp(creaseY(z), lerp(lo, hi, 0.3), lerp(lo, hi, 0.88)), k); return q <= qc ? lerp(lo, yc, q / qc) : lerp(yc, hi, (q - qc) / (1 - qc)); };

  // Distance round the corner: starts at the centre line, runs out along the nose (or tail) and on down the side.
  const table = (front: boolean) => { const r = front ? rF : rR, z0 = front ? zf : zr, d = front ? -1 : 1, T: [number, number, number][] = [[sideX(z0, 0.6), z0, sideX(z0, 0.6)]]; let s = T[0][0], px = s, pz = warp(z0, 1, 0.6); for (let i = 1; i <= 60; i++) { const q = i < 40 ? r * (1 - Math.cos((i / 40) * Math.PI * 0.5)) : r + (i - 40) * 0.03, z = z0 + d * q, x = sideX(z, 0.6), k = warp(z, 1, 0.6); s += Math.hypot(x - px, k - pz); px = x; pz = k; T.push([s, z, x]); } return T; };
  const TF = table(true), TR = table(false);
  const place = (front: boolean, s: number) => { const T = front ? TF : TR, q = Math.abs(s); if (q <= T[0][0]) return { a: q / T[0][0], z: T[0][1] }; let i = 1; while (i < T.length - 1 && T[i][0] < q) i++; const k = (q - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return { a: 1, z: lerp(T[i - 1][1], T[i][1], k) }; };
  /** The distance at which the skin is `x` metres from the middle. */
  const sOf = (front: boolean, x: number) => { const T = front ? TF : TR, q = Math.abs(x); if (q <= T[0][0]) return x; let i = 1; while (i < 39 && T[i][2] < q) i++; const k = clamp((q - T[i - 1][2]) / Math.max(1e-4, T[i][2] - T[i - 1][2]), 0, 1); return Math.sign(x) * lerp(T[i - 1][0], T[i][0], k); };
  /** The distance at which the skin is `d` metres behind the nose or ahead of the tail, along the flank. */
  const sSide = (front: boolean, d: number) => { const T = front ? TF : TR, z = Math.abs(T[0][1]) - d; let i = 1; while (i < T.length - 1 && Math.abs(T[i][1]) > z) i++; const k = clamp((Math.abs(T[i - 1][1]) - z) / Math.max(1e-4, Math.abs(T[i - 1][1]) - Math.abs(T[i][1])), 0, 1); return lerp(T[i - 1][0], T[i][0], k); };
  const raw = (front: boolean, s: number, y: number): V3 => { const { a, z } = place(front, s), sg = Math.sign(s) || 1; if (a >= 1) return [sg * sideX(z, y), y, warp(z, 1, tOf(y, z))]; const bot = front ? bF : bR, h = ysh(z) - bot, up = topY(z, a) - ysh(z); let ys = y; for (let i = 0; i < 4; i++) ys = y - up * clamp((ys - bot) / h, 0, 1) ** 3; return [sg * a * sideX(z, ys), y, warp(z, a, tOf(ys, z))]; };
  /** Point on the skin at distance `s` and height `y`, lifted `off` metres off the surface. */
  const on = (front: boolean, s: number, y: number, off = 0): V3 => { const p = raw(front, s, y); if (!off) return p; const e = 0.012, a = raw(front, s + e, y), q = raw(front, s - e, y), g = raw(front, s, y + e), d = raw(front, s, y - e), ux = a[0] - q[0], uy = a[1] - q[1], uz = a[2] - q[2], vx = g[0] - d[0], vy = g[1] - d[1], vz = g[2] - d[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = (Math.hypot(nx, ny, nz) || 1) * (front ? 1 : -1); return [p[0] + (nx / l) * off, p[1] + (ny / l) * off, p[2] + (nz / l) * off]; };
  const stations = (lod: number) => { const n = [7, 4, 2][lod], o: number[] = [p0, q0]; for (const [z0, d, r, k] of [[zf, -1, rF, cutF], [zr, 1, rR, cutR]] as const) { for (let i = 1; i <= n; i++) o.push(z0 + d * r * (1 - Math.cos((i / n) * Math.PI * 0.5))); o.push(z0 + d * k); } return o; };

  // --- Cabin ------------------------------------------------------------------------------------------------------
  const roofC = curve(...f.roof), drop = 0.052, [m1, p1] = [f.ws[2], f.ws[3]], [n1, q1] = [f.rs[2], f.rs[3]], share = ROOF[b.car as FormId] ?? 0.68, zm = (p1 + q1) / 2, half = (p1 - q1) / 2, hatch = f.deck.length === 1;
  const edge = (z: number) => roofC(clamp(z, q1, p1)) - drop, wr = (z: number) => w * share * (1 - 0.055 * clamp((z - zm) / half, -1, 1) ** 2), tuckR = hatch ? 0.025 : 0.06;
  const beltX = (z: number) => xsh(clamp(z, q0, p0)) - 0.04 - tuckR * smoothstep(-0.4, q0, z) - 0.02 * smoothstep(0.3, p0, z);
  /** Height of the cabin side at z: the roof edge, or the pillar that runs down from it. */
  const lid = (z: number) => { if (z > p1) { const t = clamp((p0 - z) / (p0 - p1), 0, 1); return lerp(beltY(p0), edge(p1), t) + 0.016 * Math.sin(Math.PI * t); } if (z < q1) { const t = clamp((z - q0) / (q1 - q0), 0, 1); return lerp(beltY(q0), edge(q1), t) + 0.012 * Math.sin(Math.PI * t); } return edge(z); };
  const cabX = (z: number, y: number) => { const lo = beltY(z), hi = edge(z), k = clamp((y - lo) / (hi - lo), 0, 1), d = Math.max(0, lid(z) - y) * (z > p1 || z < q1 ? 0.8 : 1.4); return lerp(beltX(z), wr(z), k) + 0.03 * Math.sin(Math.PI * k) - 0.022 * Math.max(0, 1 - d / 0.07) ** 2; };
  const T = (front: boolean, a: number): V3 => { const k = Math.abs(a) ** 2.2, z = front ? lerp(m1, p1, k) : lerp(n1, q1, k); return [a * cabX(front ? p1 : q1, edge(front ? p1 : q1)), roofC(z) - drop * Math.abs(a) ** 3.4, z]; };
  /** Windscreen (or rear screen) at `a` across, -1 to 1, and `t` up. */
  const pane = (front: boolean) => (a: number, t: number): V3 => {
    const k = Math.abs(a) ** 2.2, z0 = front ? lerp(m0, p0, k) : lerp(n0, q0, k), top = T(front, a), ze = front ? lerp(p0, p1, t) : lerp(q0, q1, t), x = a * cabX(ze, lid(ze)), ye = topY(z0, Math.min(1, Math.abs(a * beltX(z0)) / xsh(z0))), bul = Math.sin(Math.PI * t), y0 = lerp(ye, beltY(front ? p0 : q0), Math.abs(a) ** 12);
    return [x, lerp(y0, top[1], t) + (front ? 0.016 : 0.012) * bul, lerp(z0, top[2], t)];
  };
  const roofAt = (a: number, q: number): V3 => { const F = T(true, a), B = T(false, a), z = lerp(B[2], F[2], q), zc = clamp(z, q1, p1); return [a * cabX(zc, edge(zc)), roofC(z) - drop * Math.abs(a) ** 3.4, z]; };
  return { f, wb, w, zf, zr, R, Ra, sill, bF, bR, ysh, halfW, warp, tOf, sideX, xsh, topY, rowY, place, sOf, sSide, creaseY, on, stations, cutF: zf - cutF, cutR: zr + cutR, roofC, edge, wr, beltX, lid, cabX, pane, roofAt, hatch, /** Lower edge of the windscreen at x. */ cowl: (x: number) => lerp(m0, p0, Math.min(1, Math.abs(x) / beltX(p0)) ** 2.2), rear: (x: number) => lerp(n0, q0, Math.min(1, Math.abs(x) / beltX(q0)) ** 2.2) };
}
/** Width of the roof between its rails as a share of the whole car. */
const ROOF: Partial<Record<FormId, number>> = { raijin: 0.655, falke: 0.67, suzume: 0.68, kitsune: 0.63, boreal: 0.67, stern: 0.65, tofu: 0.79, tsubame: 0.71, virgola: 0.7, supra: 0.6, charger: 0.63, challenger: 0.62, trackhawk: 0.69, m5: 0.65, octavia: 0.67, matiz: 0.74, golf4: 0.69, golf5: 0.68, golf6: 0.68, golf7: 0.67, lada: 0.71, astra: 0.67 };
