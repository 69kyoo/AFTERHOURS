import { Color } from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import { CARS, type CarSpec } from '@shared/cars.ts';
import { clamp, lerp, smoothstep } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import type { RawBody } from './body.ts';
import type { Surface } from './kit.ts';
import { fineRoof } from './passat.ts';
import { stamp } from './parts.ts';
import { SWATCH, ATLAS } from './atlas.ts';
import { backOf, doorsOf, type DoorEdge } from './outline.ts';
import { tailOf } from './shapes.ts';

/** What opens. The bits travel with the car, so everybody sees the same panel open. */
export const PANEL = { HOOD: 1, BOOT: 2, DOOR: 4, OTHERS: 8 } as const;
export const panelsOf = (s: CarSpec) => (s.kind === 'scooter' ? 0 : s.kind === 'bus' ? PANEL.BOOT | PANEL.DOOR | PANEL.OTHERS : 15);
type Cut = (x: number, y: number, z: number) => number;
/** A convex region: a point is inside where every cut is positive. */
type Region = Cut[];
export interface Panel { bit: number; at: V3; axis: 'x' | 'y'; angle: number; /** Sliding doors move instead: first out, then along. */ slide?: V3; regions: Region[]; kit?: 'hood' | 'boot' | 'left' | 'right'; /** Later doors start later, so a car does not open like a flower. */ delay?: number }
export interface Carved { shell: Geo; glass: Geo; lights: Geo; interior: Geo | null; panels: { p: Panel; shell: Geo; glass: Geo; lights: Geo; trim: Geo }[] }

const sw = (k: keyof typeof SWATCH): [number, number] => [(SWATCH[k] * 64 + 32) / ATLAS, 1 - 992 / ATLAS];
/** Side door outline: front and rear edge, bottom, and the window above between two lines leaning with the pillars. */
interface Door { z0: number; z1: number; y0: number; side: 1 | -1; bit: number; delay: number; /** Vans: the front edge steps forward above the arch, so its jamb ends here. */ step?: number; /** Slanted rear edge. */ edge?: DoorEdge }

function carDoors(b: VehicleBuild, raw: RawBody) {
  const S = raw.surf!, h = S.sh, wb = S.wb, zA = S.fine ? 0.9 : h.cowlZ - 0.08, zC = -wb / 2 + S.Ra + 0.09, zm = lerp(h.cowlZ, h.deckZ, 0.44), glassRow = h.side ?? (h.doors === 4 ? [[0.045, 0.42], [0.45, 0.77], [0.79, 0.92]] : h.bPillar ? [[0.045, 0.51], [0.55, 0.9]] : [[0.04, 0.52], [0.53, 0.89]]);
  const mid = (i: number) => (glassRow[i][1] + (glassRow[i + 1]?.[0] ?? glassRow[i][1] + 0.03)) / 2, list = S.fine ? [[0.9, -0.1925, 0.006, 0.4435], [-0.1925, -0.95, 0.4435, 0.755]] : h.doors === 4 ? [[zA, zm - 0.01, 0.022, mid(0)], [zm - 0.01, Math.min(zC, h.deckZ + 0.55), mid(0), mid(1)]] : [[zA, Math.max(zC, lerp(h.cowlZ, h.deckZ, 0.55)), 0.022, mid(0)]];
  const base = S.fine ? [0.785, -1.685] : [h.cowlZ, h.deckZ], top = S.fine ? [0.13, -1.17] : [h.roofF, h.roofR], edge = S.fine ? 1.39 : h.roofY - 0.055, y0 = 0.262 + (h.lift ?? 0), P: Panel[] = [], D: Door[] = [];
  const line = (q: number) => { const a = lerp(base[0], base[1], q), t = lerp(top[0], top[1], q); return (y: number, z: number) => { const yb = S.ysh(clamp(a, S.zr, S.zf)); return z - lerp(a, t, (y - yb) / (edge - yb)); }; };
  const roof = (z: number) => (S.fine ? fineRoof(0.57, z) - 0.028 : edge + (0.012 + (h.arch ?? 0)) * Math.sin(Math.PI * clamp((top[0] - z) / (top[0] - top[1]), 0, 1)) - 0.012);
  list.forEach(([zf, zr, qf, qr], i) => { const lf = line(qf), lr = line(qr); for (const side of [1, -1] as const) {
    const out: Cut = (x) => side * x - S.w * 0.52, bit = i === 0 && side === 1 ? PANEL.DOOR : PANEL.OTHERS, delay = i === 0 ? (side === 1 ? 0 : 0.0) : 0.25;
    P.push({ bit, at: [side * (S.sideX(zf, 0.6) - 0.03), 0, zf - 0.004], axis: 'y', angle: side * -1.12, delay, kit: i ? undefined : side > 0 ? 'left' : 'right', regions: [[out, (_, y) => y - y0, (_, y, z) => S.ysh(z) + 0.008 - y, (_, __, z) => zf - z, (_, __, z) => z - zr], [out, (_, y, z) => y - S.ysh(z) - 0.0079, (_, y, z) => roof(z) - y, (_, y, z) => -lf(y, z), (_, y, z) => lr(y, z)]] }); D.push({ z0: zf, z1: zr, y0, side, bit, delay });
  } });
  return { P, D };
}
/** Doors of the measured cars: straight edges below the glass, and above it a frame that follows the outline of the windows. */
function formDoors(S: Surface) {
  const O = S.form!, f = O.f, h = S.sh, y0 = S.sill + 0.062, P: Panel[] = [], D: Door[] = [], list = doorsOf(f, h.doors === 4, S.wb, S.Ra, S.R), [a, t] = f.pillar;
  // Frame: the convex hull of the glass, a finger's width out, as one cut per edge.
  const pts = [...f.out].sort((p, q) => p[0] - q[0]), turn = (o: number[], p: number[], q: number[]) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), up: [number, number][] = []; for (const p of [...pts].reverse()) { while (up.length > 1 && turn(up[up.length - 2], up[up.length - 1], p) <= 0.0006) up.pop(); up.push(p); }
  const frame: Cut[] = up.slice(1).map((q, i) => { const p = up[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), ny = -(q[0] - p[0]) / l, nz = (q[1] - p[1]) / l; return (_, y, z) => 0.014 - ((z - p[0]) * nz + (y - p[1]) * ny); });
  const lean = ([b, c]: [number, number]) => { const yb = O.ysh(b), yt = O.edge(c); return (y: number) => lerp(b, c, (y - yb) / (yt - yb)); }, mid = lean([a, t]), last = f.last && lean(f.last), lid: Cut = (_, y, z) => O.lid(z) - 0.004 - y;
  list.forEach((d, i) => { const zf = d.z0, zr = d.z1, ya = d.ya ?? 9; for (const side of [1, -1] as const) {
    const out: Cut = (x) => side * x - S.w * 0.48, bit = i === 0 && side === 1 ? PANEL.DOOR : PANEL.OTHERS, delay = i ? 0.25 : 0, ends: Cut[] = i ? [(_, y, z) => mid(y) - z, ...(last ? [((_, y, z) => z - last(y)) as Cut] : [(_: number, __: number, z: number) => z - f.out.reduce((m, p) => Math.min(m, p[0]), 9) + 0.014])] : [(_, y, z) => z - mid(y)];
    P.push({ bit, at: [side * (S.sideX(zf, 0.6) - 0.03), 0, zf - 0.004], axis: 'y', angle: side * -1.12, delay, kit: i ? undefined : side > 0 ? 'left' : 'right', regions: [[out, (_, y) => y - y0, (_, y, z) => Math.min(S.ysh(z) + 0.0095, ya) - y, (_, __, z) => zf - z, (_, __, z) => z - zr], ...(d.ya ? [[out, (_, y) => y - ya, (_, y, z) => S.ysh(z) + 0.0095 - y, (_, __, z) => zf - z, (_, y, z) => z - backOf(d, y)] as Region] : []), [out, (_, y, z) => y - S.ysh(z) - 0.0094, lid, ...frame, ...ends]] }); D.push({ z0: zf, z1: zr, y0, side, bit, delay, edge: d });
  } });
  return { P, D };
}
function carEnds(raw: RawBody): Panel[] {
  const S = raw.surf!, h = S.sh, O = S.form, zc = S.fine ? 0.84 : h.cowlZ, bow = S.fine ? 0.2 : 0.13, P: Panel[] = [], ct = S.b.v.taillights === 1 ? 'quad' : S.b.v.taillights === 2 ? 'bar' : h.tail;
  const nose = (x: number) => S.warp(S.zf - (S.fine ? 0.05 : 0.075), Math.min(1, Math.abs(x) / S.xsh(S.zf)), 1), wide = (z: number) => S.w * lerp(O ? 0.74 : 0.8, 0.855, clamp((S.zf - z) / (S.zf - zc), 0, 1)), cowl = (x: number) => O ? O.cowl(x) + 0.03 : zc + 0.045 + bow * Math.max(0, 1 - (x / S.beltX(zc)) ** 2);
  P.push({ bit: PANEL.HOOD, at: [0, S.topY(cowl(0) + 0.01, 0.3) - 0.03, cowl(0)], axis: 'x', angle: -0.98, kit: 'hood', regions: [[(_, y, z) => y - S.ysh(z) + 0.012, (_, y, z) => S.topY(z, 0) + 0.06 - y, (x, _, z) => z - cowl(x), (x, _, z) => nose(x) - z, (x, _, z) => wide(z) - Math.abs(x)]] });
  const inner = S.fine ? 0.54 : Math.min(...tailOf(h, ct).flat().map((p) => Math.abs(p[0]))) - 0.018, lip = inner < 0.36 || ct === 'bar', deep = (S.fine ? 0.685 : h.hatch ? 0.6 : 0.64) + (h.lift ?? 0);
  if (h.hatch && O) {
    const [, q0, , q1] = O.f.rs, e = O.edge(q1), yb = S.ysh(q0), pil = h.tail === 'pillar' && ct === 'pillar' ? 0.79 : 0.93, up = (y: number) => clamp((y - yb) / (e - yb), 0, 1), W = (y: number) => lerp(O.beltX(q0), O.wr(q1), up(y)) * pil, slab = (y: number) => lerp(q0, q1, up(y)), Rt = O.f.rs[2];
    P.push({ bit: PANEL.BOOT, at: [0, O.roofC(Rt) - 0.03, Rt + 0.02], axis: 'x', angle: 1.42, kit: 'boot', regions: [[(_, y) => y - yb + 0.004, (x, y) => O.pane(false)(clamp(x / O.wr(q1), -1, 1), 0.985)[1] - y, (x, y) => W(y) - Math.abs(x), (_, y, z) => slab(y) + 0.05 - z], [(_, y, z) => y - S.ysh(z) + 0.02, (_, y) => yb - 0.0039 - y, (x) => W(yb) - Math.abs(x), (_, __, z) => q0 + 0.012 - z], [(_, y) => y - deep, (_, y, z) => S.ysh(z) - 0.0199 - y, (x) => inner - Math.abs(x), (_, __, z) => S.zr + 0.3 - z]] });
  } else if (h.hatch) {
    const e = h.roofY - 0.055, pil = h.tail === 'pillar' && ct === 'pillar' ? 0.79 : 0.955, yb = S.ysh(h.deckZ), W = (y: number) => lerp(S.beltX(h.deckZ), S.wr, clamp((y - yb) / (e - yb), 0, 1)) * pil, slab = (y: number) => lerp(h.deckZ, h.roofR, clamp((y - yb) / (e - yb), 0, 1));
    P.push({ bit: PANEL.BOOT, at: [0, e + 0.03, h.roofR - 0.03], axis: 'x', angle: 1.42, kit: 'boot', regions: [[(_, y) => y - yb + 0.004, (x, y) => e + 0.045 * (1 - Math.min(1, Math.abs(x) / S.wr) ** 3) - 0.009 - y, (x, y) => W(y) - Math.abs(x), (_, y, z) => slab(y) + 0.03 - z], [(_, y, z) => y - S.ysh(z) + 0.02, (_, y) => yb + 0.06 - y, (x) => W(yb) - Math.abs(x), (_, __, z) => h.deckZ + 0.012 - z], [(_, y) => y - deep, (_, y, z) => S.ysh(z) - 0.0199 - y, (x) => inner - Math.abs(x), (_, __, z) => S.zr + 0.3 - z]] });
  } else {
    const zf = S.fine ? -1.93 : O ? O.rear(0) - 0.025 : h.deckZ - 0.13, W = S.w * (S.fine ? 0.86 : 0.78), regions: Region[] = [[(_, y, z) => y - S.ysh(z) + 0.028, (_, y, z) => S.topY(z, 0) + 0.06 - y, (x) => W - Math.abs(x), (_, __, z) => zf - z]]; if (!lip) regions.push([(_, y) => y - deep, (_, y, z) => S.ysh(z) - 0.0279 - y, (x) => inner - Math.abs(x), (_, __, z) => S.zr + 0.3 - z]);
    P.push({ bit: PANEL.BOOT, at: [0, S.topY(zf, 0) - 0.05, zf + 0.03], axis: 'x', angle: 1.3, kit: 'boot', regions });
  }
  return P;
}
function boxPanels(b: VehicleBuild, raw: RawBody) {
  const { B, topY, sideX, warp } = raw.box!, c = CARS[b.car], { zf, zr, H, w } = B, P: Panel[] = [], D: Door[] = [], ax = c.wheelbase / 2, tx = Math.min(...B.tailPoly.map((p) => p[0])) - 0.02;
  if (c.kind === 'bus') {
    B.doors.forEach(([a, e], i) => { const m = (a + e) / 2; for (const q of [0, 1]) P.push({ bit: i ? PANEL.OTHERS : PANEL.DOOR, at: [0, 0, 0], axis: 'y', angle: 0, slide: [-0.075, 0, q ? (e - a) / 2 - 0.05 : -(e - a) / 2 + 0.05], delay: i * 0.12, regions: [[(x) => -x - w * 0.8, (_, y) => y - 0.4, (_, y) => 2.46 - y, (_, __, z) => z - (q ? m : a), (_, __, z) => (q ? e : m) - z]] }); });
    P.push({ bit: PANEL.BOOT, at: [0, 1.46, zr + 0.1], axis: 'x', angle: 1.75, regions: [[(_, y) => y - 0.52, (_, y) => 1.44 - y, (x) => tx - 0.03 - Math.abs(x), (_, __, z) => zr + 0.32 - z]] }); return { P, D };
  }
  const back = B.left[0][0] - 0.07, arch = ax - B.Ra - 0.03, y0 = B.sill + 0.055, high = c.wheelRadius + B.Ra + 0.03, front = B.left[0][1] + 0.03, cap: Cut = (_, y, z) => topY(z) - Math.min(B.rc, 0.09) - 0.02 - y, zs = Math.max(-ax + B.Ra + 0.06, back - (c.id === 'bardi' ? 0.72 : 1.12));
  for (const side of [1, -1] as const) { const out: Cut = (x) => side * x - w * 0.62; P.push({ bit: side > 0 ? PANEL.DOOR : PANEL.OTHERS, at: [side * (sideX(front, 1) - 0.02), 0, front], axis: 'y', angle: side * -1.1, regions: [[out, (_, y) => y - y0, (_, y) => high - y, (_, __, z) => z - back, (_, __, z) => arch - z], [out, (_, y) => y - high, (_, y) => 1.02 - y, (_, __, z) => z - back, (_, __, z) => front - z], [out, (_, y) => y - 1.02, cap, (_, __, z) => z - back, (_, __, z) => front - z]] }); D.push({ z0: arch, z1: back, y0, side, bit: side > 0 ? PANEL.DOOR : PANEL.OTHERS, delay: 0, step: high }); }
  P.push({ bit: PANEL.OTHERS, at: [0, 0, 0], axis: 'y', angle: 0, slide: [-0.085, 0, -(back - zs) * 0.93], delay: 0.2, regions: [[(x) => -x - w * 0.62, (_, y) => y - y0, (_, y) => H - B.rc - 0.06 - y, (_, __, z) => back - 0.02 - z, (_, __, z) => z - zs]] });
  for (const s of [1, -1]) P.push({ bit: PANEL.BOOT, at: [s * (tx + 0.005), 0, zr + 0.03], axis: 'y', angle: s * -2.0, delay: s > 0 ? 0 : 0.15, regions: [[(x) => s * x, (x) => tx - Math.abs(x), (_, y) => y - 0.6, (_, y) => H - B.rc - 0.11 - y, (_, __, z) => zr + 0.36 - z]] });
  const zw = B.screen![1] + 0.05, bow = (z: number, x: number) => { const wf = smoothstep(zf - 0.75, zf, z), a = Math.min(1, Math.abs(x) / w); return z + wf * (B.roundF * a ** 3.4 + 0.06); };
  P.push({ bit: PANEL.HOOD, at: [0, topY(zw) + 0.0, zw + 0.01], axis: 'x', angle: -0.95, regions: [[(x, y, z) => y - topY(bow(z, x)) + 0.05, (x, y, z) => topY(z - 0.05) + 0.12 - y, (_, __, z) => z - zw, (x, _, z) => warp(zf - 0.07, Math.min(1, Math.abs(x) / w), topY(zf)) - z, (x) => w * 0.8 - Math.abs(x)]] }); return { P, D };
}

/** Moves everything inside a region from one mesh to another, cutting triangles where they cross its edges. Pass no `out` to throw it away. */
function take(src: Geo, regions: Region[], out: Geo | null) {
  type Q = number[]; const get = (i: number): Q => [src.p[i * 3], src.p[i * 3 + 1], src.p[i * 3 + 2], src.n[i * 3], src.n[i * 3 + 1], src.n[i * 3 + 2], src.uv[i * 2], src.uv[i * 2 + 1], src.c[i * 4], src.c[i * 4 + 1], src.c[i * 4 + 2], src.c[i * 4 + 3]];
  const put = (g: Geo, P: Q[]) => { const s = g.count; for (const q of P) { g.p.push(q[0], q[1], q[2]); g.n.push(q[3], q[4], q[5]); g.uv.push(q[6], q[7]); g.c.push(q[8], q[9], q[10], q[11]); } for (let i = 1; i < P.length - 1; i++) g.idx.push(s, s + i, s + i + 1); };
  for (const R of regions) {
    const n = src.count, V = new Float32Array(n * R.length); for (let i = 0; i < n; i++) for (let k = 0; k < R.length; k++) V[i * R.length + k] = R[k](src.p[i * 3], src.p[i * 3 + 1], src.p[i * 3 + 2]);
    const keep: number[] = [], old = src.idx, map = new Map<number, number>(); src.idx = keep;
    for (let t = 0; t < old.length; t += 3) {
      const T = [old[t], old[t + 1], old[t + 2]]; let all = true, none = false; for (let k = 0; k < R.length; k++) { const a = V[T[0] * R.length + k], b = V[T[1] * R.length + k], c = V[T[2] * R.length + k]; if (a < 0 || b < 0 || c < 0) all = false; if (a <= 0 && b <= 0 && c <= 0) { none = true; break; } }
      if (none) { keep.push(...T); continue; }
      if (all) { if (out) for (const i of T) { let j = map.get(i); if (j === undefined) { j = out.count; map.set(i, j); const q = get(i); out.p.push(q[0], q[1], q[2]); out.n.push(q[3], q[4], q[5]); out.uv.push(q[6], q[7]); out.c.push(q[8], q[9], q[10], q[11]); } out.idx.push(j); } continue; }
      let P = T.map(get); const f = R; const spare: Q[][] = [];
      for (let k = 0; k < f.length && P.length > 2; k++) { const v = P.map((q) => f[k](q[0], q[1], q[2])); if (v.every((x) => x >= 0)) continue; const A: Q[] = [], B: Q[] = []; for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, a = v[i], b = v[j]; (a >= 0 ? A : B).push(P[i]); if (a >= 0 !== b >= 0) { const u = a / (a - b), m = P[i].map((x, e) => x + (P[j][e] - x) * u); A.push(m); B.push(m); } } if (B.length > 2) spare.push(B); P = A; }
      for (const q of spare) put(src, q); if (P.length > 2 && out) put(out, P);
    }
  }
}

/** Splits a finished body into the shell and the panels that open, with door cards, rims and jambs. */
export function carve(b: VehicleBuild, raw: RawBody): Carved {
  const S = raw.surf, { P, D } = S ? (S.form ? formDoors(S) : carDoors(b, raw)) : boxPanels(b, raw), all = S ? [...P, ...carEnds(raw)] : P, C: Carved = { shell: raw.shell, glass: raw.glass, lights: raw.lights, interior: raw.interior, panels: [] };
  if (raw.kit) C.shell.append(raw.kit.fixed);
  for (const p of all) { const q = { p, shell: new Geo(), glass: new Geo(), lights: new Geo(), trim: new Geo() }; take(C.shell, p.regions, q.shell); take(C.glass, p.regions, q.glass); take(C.lights, p.regions, q.lights); if (p.kit && raw.kit) q.shell.append(raw.kit[p.kit]); C.panels.push(q); }
  // Doors get thickness: a rim round the edge, a trimmed inner side, and the matching frame on the body.
  D.forEach((d, i) => {
    const q = C.panels[S ? i : i], Xi = S ? S.beltX(0) - 0.05 : raw.dims.w - 0.115, X = (z: number, y: number) => (S ? S.sideX(z, y) : raw.box!.sideX(z, y)), top = (z: number) => (S ? S.ysh(z) - 0.004 : 1.06), s = d.side, N = 6;
    if (C.interior) take(C.interior, [[(x) => s * x - Xi + 0.055, (_, y) => y - d.y0 - 0.02, (_, __, z) => d.z0 - z, (_, y, z) => z - (d.edge ? backOf(d.edge, y) : d.z1)]], null);
    const rim = (out: Geo, g: number, k: keyof typeof SWATCH) => { const e = new Geo(); e.at = sw(k); e.color('#ffffff', 0.7); const zf = d.z0 - g, zr = d.z1 + g, y0 = d.y0 + g, xi = Xi - 0.004, zt = d.edge ? backOf(d.edge, 9) + g : zr, col = (z: number, y1 = top(z), lean = false) => e.grid(N, 1, (a, j) => { const y = lerp(y0, y1, a / N), q = lean && d.edge ? backOf(d.edge, y) + g : z; return [s * (j ? xi : X(q, y) - 0.004), y, q]; }); col(zf, d.step); col(zr, top(zt), true); e.grid(N, 1, (a, j) => { const z = lerp(zf, zr, a / N); return [s * (j ? xi : X(z, y0) - 0.004), y0, z]; }); if (g > 0) e.grid(N, 1, (a, j) => { const z = lerp(zf, zt, a / N); return [s * (j ? xi : X(z, top(z)) - 0.05), top(z), z]; }); e.normals(30); out.append(e); };
    rim(q.shell, 0.004, 'paint'); rim(C.shell, -0.003, 'paint');
    const len = d.z0 - d.z1, tone = S?.sh.seats ?? '#2b2c35'; stamp(q.trim, 'card', { map: (x, y, z) => { const Z = d.z0 + z * len; return [s * (Xi - x), lerp(d.y0, top(Z), y), Z]; }, look: { cloth: { hex: tone, gloss: 0.12 }, paint: { hex: tone, gloss: 0.12 } } }); const e = new Geo(); e.color('#1b1c22', 0.15); e.grid(N, 1, (a, j) => { const z = lerp(d.z0, d.z1, a / N); return [s * (Xi + 0.002), j ? top(z) : d.y0, z]; }); e.normals(30); q.trim.append(e);
  });
  if (raw.box && CARS[b.car].kind === 'bus' && C.interior) take(C.interior, [[(_, y) => 1.42 - y, (_, y) => y - 0.45, (_, __, z) => raw.box!.B.zr + 1.25 - z]], null);
  for (const q of C.panels) { // bonnets and lids get a dark pressed frame underneath, van doors a plain lining
    if (q.p.axis !== 'x' && !(raw.box && CARS[b.car].kind === 'van')) continue; const e = new Geo(), hood = q.p.bit === PANEL.HOOD; e.n = []; const pad: number[] = [0.018, 0.018, 0.024, 0.05], tint = new Color(b.v.paint).multiplyScalar(0.4), coat = [tint.r, tint.g, tint.b, 0.3]; const src = q.shell, s = e.count; const flip: number[] = []; for (let i = 0; i < src.count; i++) { const f = src.n[i * 3] * src.p[i * 3] + src.n[i * 3 + 1] * (src.p[i * 3 + 1] - 0.4) + src.n[i * 3 + 2] * src.p[i * 3 + 2] * 0.3 < 0 ? -1 : 1, nx = f * src.n[i * 3], ny = f * src.n[i * 3 + 1], nz = f * src.n[i * 3 + 2], o = 0.014; flip.push(f); e.p.push(src.p[i * 3] - nx * o, src.p[i * 3 + 1] - ny * o, src.p[i * 3 + 2] - nz * o); e.n.push(-nx, -ny, -nz); e.uv.push(0, 0); e.c.push(...(hood && (Math.abs(src.p[i * 3]) < raw.dims.w * 0.3) ? pad : coat)); } const keep = (i: number) => (hood ? flip[i] * src.n[i * 3 + 1] > 0.5 : true); for (let t = 0; t < src.idx.length; t += 3) { const [a, c, d] = [src.idx[t], src.idx[t + 1], src.idx[t + 2]]; if (keep(a) && keep(c) && keep(d)) e.idx.push(...(flip[a] > 0 ? [s + a, s + d, s + c] : [s + a, s + c, s + d])); } q.trim.append(e);
  }
  return C;
}
