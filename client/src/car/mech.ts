import * as THREE from 'three';
import { turboed, type VehicleBuild } from '@shared/build.ts';
import { CARS, type CarId } from '@shared/cars.ts';
import { clamp, lerp } from '@shared/math.ts';
import { Geo, type V3 } from '../render/geo.ts';
import type { RawBody } from './body.ts';
import { at, part, pipe, spot, stamp, type Stamp } from './parts.ts';

/**
 * Everything under the skin: engine, turbo, plumbing, exhaust, gearbox, axles, suspension, and the bays you see with a panel
 * open. The models come from the part library; this file decides what each vehicle carries and where it goes.
 */
export type Group = 'engine' | 'turbo' | 'valve' | 'cooler' | 'pipes' | 'exhaust' | 'ecu' | 'box' | 'diff' | 'shafts' | 'susp' | 'rack' | 'brakes' | 'nitro' | 'bay' | 'boot' | /** Sheet metal and carpet: seen behind open panels, left out of the x-ray. */ 'walls' | 'trim';
interface Kind { eng: string; lay: 'long' | 'trans' | 'rear'; cyl: number; /** Bank angles in degrees. */ banks: number[]; twin?: boolean }
const KIND: Record<Exclude<CarId, 'villam'>, Kind> = {
  raijin: { eng: 'rb26', lay: 'long', cyl: 6, banks: [0], twin: true }, falke: { eng: 'm52', lay: 'long', cyl: 6, banks: [0] }, suzume: { eng: 'b18', lay: 'trans', cyl: 4, banks: [0] }, kitsune: { eng: 'sr20', lay: 'long', cyl: 4, banks: [0] },
  boreal: { eng: 'ej20', lay: 'long', cyl: 4, banks: [90, -90] }, stern: { eng: 'm117', lay: 'long', cyl: 8, banks: [45, -45] }, tofu: { eng: 'k13', lay: 'trans', cyl: 4, banks: [0] }, tsubame: { eng: 'm15', lay: 'trans', cyl: 4, banks: [0] },
  supra: { eng: '2jz', lay: 'long', cyl: 6, banks: [0], twin: true }, charger: { eng: 'hemi', lay: 'long', cyl: 8, banks: [45, -45] }, challenger: { eng: 'hemi', lay: 'long', cyl: 8, banks: [45, -45] }, trackhawk: { eng: 'hemi', lay: 'long', cyl: 8, banks: [45, -45] }, m5: { eng: 'v12', lay: 'long', cyl: 12, banks: [30, -30] },
  octavia: { eng: 't20v', lay: 'trans', cyl: 4, banks: [0] }, matiz: { eng: 'i3', lay: 'trans', cyl: 3, banks: [0] }, golf4: { eng: 'vr6', lay: 'trans', cyl: 6, banks: [7.5, -7.5] }, golf5: { eng: 'tfsi', lay: 'trans', cyl: 4, banks: [0] }, golf6: { eng: 'cr', lay: 'trans', cyl: 4, banks: [0] }, golf7: { eng: 'tsi', lay: 'trans', cyl: 4, banks: [0] },
  lada: { eng: 'vaz', lay: 'long', cyl: 4, banks: [0] }, astra: { eng: 'x16', lay: 'trans', cyl: 4, banks: [0] },
  virgola: { eng: 'fire', lay: 'trans', cyl: 4, banks: [0] }, arany: { eng: 'pd', lay: 'long', cyl: 4, banks: [0] }, kurier: { eng: 'tdi5', lay: 'trans', cyl: 5, banks: [0] }, bardi: { eng: 'tdi4', lay: 'trans', cyl: 4, banks: [0] }, gls: { eng: 'cdi', lay: 'long', cyl: 4, banks: [0] }, hajdu: { eng: 'bus', lay: 'rear', cyl: 6, banks: [0] },
};
/** The hollow spaces of a vehicle: engine bay from firewall to nose, and the boot. */
export interface Room { wb: number; w: number; R: number; Ra: number; zf: number; zr: number; cowl: number; /** Underside of the bonnet. */ top(z: number, x: number): number; side(z: number): number; /** Inner wall of the wheel wells. */ wi: number; floor: number; bay: [number, number]; /** Front edge of the bonnet at x. */ nose(x: number): number; boot: { z0: number; z1: number; y0: number; y1: number; hw: number } | null; hub: number }
export function roomOf(b: VehicleBuild, r: RawBody): Room {
  const c = CARS[b.car], wb = c.wheelbase, R = c.wheelRadius, d = r.dims, w = c.width / 2;
  if (r.surf) { const S = r.surf, h = S.sh; return { wb, w, R, Ra: S.Ra, zf: S.zf, zr: S.zr, cowl: h.cowlZ, top: (z, x) => S.topY(z, Math.abs(x) / S.xsh(z)) - 0.015, side: (z) => S.xsh(z) - 0.03, wi: w * 0.45, floor: 0.245 + (h.lift ?? 0), bay: [h.cowlZ + 0.02, S.zf - (S.fine ? 0.2 : 0.17)], nose: (x) => S.warp(S.zf - (S.fine ? 0.05 : 0.075), Math.min(1, Math.abs(x) / S.xsh(S.zf)), 1), boot: { z0: h.hatch ? S.zr + 0.09 : S.zr + 0.11, z1: h.hatch ? Math.max(h.deckZ + 0.44, -wb / 2 + 0.1) : h.deckZ + 0.1, y0: h.hatch ? 0.52 : 0.46, y1: h.deckY - 0.02, hw: w * 0.45 }, hub: c.track / 2 }; }
  const B = r.box!, bus = c.kind === 'bus';
  return { wb, w, R, Ra: B.B.Ra, zf: d.z1, zr: d.z0, cowl: bus ? d.z0 + 1.35 : B.B.screen![1] - 0.02, top: (z, x) => B.topY(z) + B.B.crown * (1 - (x / w) ** 2) - 0.02, side: (z) => B.halfW(z) - 0.05, wi: w - (bus ? 0.48 : 0.36), floor: B.B.sill + 0.01, bay: bus ? [d.z0 + 1.3, d.z0 + 0.1] : [B.B.screen![1] - 0.14, d.z1 - 0.17], nose: (x) => (bus ? 99 : B.warp(d.z1 - 0.07, Math.min(1, Math.abs(x) / w), B.topY(d.z1))), boot: null, hub: c.track / 2 };
}

export interface Moving { part: string; group: Group; /** Same for every piece that turns with the crank. */ m: THREE.Matrix4; bank: number; z: number; phase: number; what: 'piston' | 'rod' | 'throw' }
export interface Mech { g: Record<Group, Geo>; moving: Moving[]; /** Things that only turn: place, matrix, how fast. */ spin: { part: string; group: Group; m: THREE.Matrix4; rate: number }[]; /** Middle and size of each group, for the camera. */ at: Partial<Record<Group, { c: V3; r: number }>>; room: Room }

const DARK = '#17181d', ALU = '#b9bec8', HOSE = ['#1c1d22', '#2a62c8', '#c0202c', '#6a2fc0'];
export function buildMech(b: VehicleBuild, raw: RawBody): Mech {
  const c = CARS[b.car], v = b.v, k = KIND[b.car as keyof typeof KIND], r = roomOf(b, raw), D = raw.dims, van = c.kind === 'van', bus = c.kind === 'bus', kind = c.kind;
  const names: Group[] = ['engine', 'turbo', 'valve', 'cooler', 'pipes', 'exhaust', 'ecu', 'box', 'diff', 'shafts', 'susp', 'rack', 'brakes', 'nitro', 'bay', 'boot', 'walls', 'trim'], G = Object.fromEntries(names.map((n) => [n, new Geo()])) as Record<Group, Geo>, M: Mech = { g: G, moving: [], spin: [], at: {}, room: r };
  const paint = { paint: { hex: v.paint, gloss: 0.9 }, accent: { hex: v.rimColor, gloss: 0.8 } }, put = (g: Group, n: string, m: THREE.Matrix4, look: Stamp['look'] = {}) => stamp(G[g], n, { m, look: { ...paint, ...look } });
  const eng = `eng_${k.eng}`, P = part(eng), long = k.lay !== 'trans', turbo = turboed(b), T = v.turbo, ax = r.wb / 2;

  // --- Engine: as big as the bonnet allows, its top just under the skin ------------------------------------------------------------
  const [z0, z1] = bus ? [r.bay[1], r.bay[0]] : r.bay, len = P.hi[2] - P.lo[2], wide = P.hi[0] - P.lo[0]; let s = long ? 1 : 0.86, yc = 0.34, E: THREE.Matrix4;
  const need = v.susp >= 2 && !van && !bus ? 0.075 : 0.035;
  if (bus) { s = 0.92; yc = 0.72; E = at(0.12, yc, z0 + 0.52, 0, Math.PI, 0, s); } else {
    const roomZ = z1 - 0.24 - z0 - 0.04, along = (long ? len : wide) * s; if (along > roomZ && !van) s *= roomZ / along;
    const zc = long ? (van ? z1 - 0.26 - P.hi[2] * s : z0 + 0.04 + (roomZ - len * s) * 0.55 - P.lo[2] * s) : Math.max(z0 + 0.02 - P.lo[0] * s, z1 - 0.26 - P.hi[0] * s - (turbo ? 0 : 0.03)), xc = long ? 0 : -r.wi + 0.03 + P.hi[2] * s;
    let H = 9; for (const x of long ? [-0.16, 0, 0.16] : [-0.35, 0, 0.35]) for (const z of long ? [zc + P.lo[2] * s, zc, zc + P.hi[2] * s] : [zc - 0.14, zc, zc + 0.14]) if (z > z0) H = Math.min(H, r.top(z, x));
    s = Math.min(s, (H - need - r.floor - 0.03) / (P.hi[1] - P.lo[1])); yc = H - need - P.hi[1] * s; E = at(xc, yc, zc, 0, long ? 0 : -Math.PI / 2, 0, s);
  }
  put('engine', eng, E);
  const back = Math.abs(P.at.back[2]) * 2, per = k.cyl / k.banks.length, pitch = (back - 0.05) / per, ORDER: Record<number, number[]> = { 3: [0, 0.667, 1.333], 4: [0, 1, 1, 0], 5: [0, 0.4, 0.8, 1.2, 1.6], 6: [0, 0.667, 1.333, 1.333, 0.667, 0], 8: [0, 0.5, 1.5, 1] };
  k.banks.forEach((bank, j) => { for (let i = 0; i < per; i++) { const z = (i - (per - 1) / 2) * pitch * (k.banks.length > 1 && per === 2 ? 1.7 : 1) + (j ? 0.022 : 0) * (k.banks.length > 1 ? 1 : 0), phase = (ORDER[k.cyl === 8 ? 8 : per === 2 ? 4 : per]?.[i] ?? 0) * Math.PI + (per === 2 && j ? Math.PI : 0); for (const what of ['piston', 'rod', 'throw'] as const) if (what !== 'throw' || !j) M.moving.push({ part: what === 'throw' ? 'throw' : `${what}_${v.engine}`, group: 'engine', m: E, bank: (bank * Math.PI) / 180, z, phase, what }); } });

  if (P.at.blower) for (const q of [1, -1]) M.spin.push({ part: 'rotor', group: 'engine', m: E.clone().multiply(at(P.at.blower[0] + q * 0.026, P.at.blower[1], P.at.blower[2], 0, 0, q > 0 ? 0 : 0.785)), rate: 24 * q });

  // --- Gearbox, propshaft, axles ------------------------------------------------------------------------------------------------------
  const rwd = c.drive !== 'FWD', fwd = c.drive !== 'RWD', boxM = E.clone().multiply(at(P.at.back[0], P.at.back[1], P.at.back[2], 0, 0, 0, long ? 1 : 0.95)); put('box', long ? 'box_long' : 'box_trans', boxM);
  if (!bus) { const lz = D.driver[2] + 0.42, ly = van ? 0.72 : 0.4, sh = spot(long ? 'box_long' : 'box_trans', 'shift', boxM); put('box', `lever_${v.trans}`, at(0, ly, lz)); pipe(G.box, [sh, [0.02, ly - 0.06, (sh[2] + lz) / 2], [0, ly, lz]], 0.009, ALU, 0.8, 6, 3); }
  const hub = (x: number, z: number): V3 => [x * (r.hub - 0.12), r.R, z], axle = (z: number, from: [V3, V3]) => { for (const q of [1, -1]) { const f = from[q > 0 ? 0 : 1], h = hub(q, z), dx = h[0] - f[0]; pipe(G.shafts, [f, h], 0.015, '#8e939d', 0.8, 8, 1); for (const [p, e] of [[f, 1], [h, -1]] as const) put('shafts', 'boot_cv', at(p[0], p[1], p[2], 0, q * e > 0 ? 0 : Math.PI, Math.atan2(h[1] - f[1], Math.abs(dx)) * (q * e > 0 ? q : -q))); } };
  if (rwd) {
    const z = -ax, k1 = bus ? 1.7 : 1, dm = at(0, r.R, z, 0, 0, 0, k1); put('diff', `diff_${v.diff}`, dm); axle(z, [[0.175 * k1, r.R, z], [-0.175 * k1, r.R, z]]);
    const a = spot('box_long', 'out', boxM), e = spot(`diff_${v.diff}`, 'in', dm); if (bus) pipe(G.shafts, [a, e], 0.05, '#9aa0aa', 0.7, 12, 1); else { const mid: V3 = [0, Math.min(a[1], 0.3), lerp(a[2], e[2], 0.45)]; pipe(G.shafts, [a, mid], 0.032, '#9aa0aa', 0.7, 12, 1); pipe(G.shafts, [mid, e], 0.032, '#9aa0aa', 0.7, 12, 1); for (const p of [a, mid, e]) put('shafts', 'joint', at(p[0], p[1], p[2])); }
  }
  if (fwd) { const o = long ? [0, r.R, ax] as V3 : spot('box_trans', 'out', boxM); if (!rwd) put('diff', `diff_${v.diff}`, at(o[0], o[1], o[2], 0, Math.PI, 0, long ? 0.8 : 0.72)); axle(ax, [[o[0] + 0.12, o[1], o[2]], [o[0] - 0.12, o[1], o[2]]]); }

  // --- Suspension, steering ------------------------------------------------------------------------------------------------------------
  for (const f of [1, -1]) for (const q of [1, -1]) {
    const z = f * ax, x = bus ? r.wi + 0.18 : Math.min(r.hub - 0.13, r.w - 0.3), y = r.R - 0.05, up = f > 0 && !bus ? r.top(z, x) - 0.045 : r.R + r.Ra + 0.12, sy = bus ? 1.3 : clamp((up - y) / 0.5, 0.7, 1.25), sc = bus ? 1.7 : 1;
    put('susp', `strut_${v.susp}`, at(q * x, y, z, 0, 0, q * 0.05, [sc, sy, sc]), { accent: { hex: ['#23252b', '#c4202c', '#e0b020', '#6a3cff'][v.susp], gloss: 0.8 } }); put('susp', 'arm', at(q * (r.hub - 0.13), r.R - 0.11, z, 0, 0, 0, [q * sc, sc, sc]));
    if (f > 0 && !bus) put('bay', 'tower', at(q * x, y + 0.5 * sy + 0.012, z, 0, 0, 0, [q, 0.8, 1]));
    put('brakes', `caliper_${v.brakes}`, at(q * (r.hub - 0.02), r.R, z, f > 0 === q > 0 ? Math.PI : 0, q > 0 ? 0 : Math.PI, 0, [1, r.R * 0.62, r.R * 0.62])); put('brakes', `disc_${v.brakes}`, at(q * (r.hub - 0.03), r.R, z, 0, q > 0 ? 0 : Math.PI, 0, [1, r.R * 0.5, r.R * 0.5]));
  }
  put('rack', 'rack', at(0, r.R - 0.03, ax - 0.19, 0, 0, 0, [Math.min(1.25, (r.hub - 0.1) / 0.52), 1, 1]));
  if (v.susp >= 2 && kind === 'car') { const x = Math.min(r.hub - 0.13, r.w - 0.3), y = r.top(ax, x) - 0.03; put('bay', 'brace', at(0, Math.min(y, r.top(ax, 0) - 0.05), ax, 0, 0, 0, [(x * 2) / 1.0, 1, 1])); }

  // --- Cooling and the front of the bay ----------------------------------------------------------------------------------------------------
  const zR = bus ? -5.2 : z1 - 0.1, ry = bus ? 0.9 : Math.min(r.top(z1 - 0.05, 0) - 0.27, 0.62), rk = van ? 1.1 : 1; if (!bus) { put('bay', 'radiator', at(0, ry, zR, 0, 0, 0, [rk, Math.min(1, (r.top(z1 - 0.05, 0) - 0.05 - r.floor) / 0.45), 1])); put('bay', 'fan', at(0.02, ry, zR - 0.1, 0, 0, 0, 1)); M.spin.push({ part: 'fan', group: 'bay', m: at(0.02, ry, zR - 0.1), rate: 9 }); }
  const lift = (n: string, x: number, z: number, rot = 0, drop = 0.045, g: Group = 'bay', look?: Stamp['look']) => { // stands on the wheel arch or hangs under the bonnet
    const q = part(n), h = q.hi[1] - q.lo[1], up = r.top(z, x) - drop, d = Math.abs(z - ax), lo = d < r.Ra ? r.R + Math.sqrt(r.Ra ** 2 - d * d) + 0.012 : r.floor + 0.02, sy = clamp((up - lo) / h, 0.3, 1); put(g, n, at(x, up - q.hi[1] * sy, z, 0, rot, 0, [1, sy, 1]), look); return up - q.hi[1] * sy;
  };
  const xs = (z: number) => (r.wi + r.side(z)) / 2 - 0.02, zb = z0 + 0.13, zq = Math.max(z0 + 0.2, Math.min(z1 - 0.2, ax + 0.3));
  if (!bus) {
    if (v.weight < 2) lift('battery', -xs(zq) - 0.02, zq - (long ? 0 : 0.06)); else if (kind === 'car') lift('battery_1', -xs(zq), zq); lift('fuses', xs(zb), zb + 0.02); lift('washer', xs(zq) + 0.02, zq, 0, 0.03); lift('tank', -xs(zb + 0.1) + 0.12, zb + (long ? 0.34 : 0.02), 0, 0.04);
    if (long) put('bay', 'booster', at(0.5, Math.min(r.top(z0 + 0.1, 0.5) - 0.17, 0.78), z0 - 0.01));
  }

  // --- Air: filter or airbox, turbo, cooler, pipes, dump valve --------------------------------------------------------------------------------
  const inlet = spot(eng, 'intake', E), side = long ? 1 : -1, hex = T ? ALU : '#24252b', pr = [0.024, 0.029, 0.034, 0.04][T], hose = HOSE[T];
  const joint = (a: V3, q: V3, rad: number) => { pipe(G.pipes, [a, [lerp(a[0], q[0], 0.5), lerp(a[1], q[1], 0.5), lerp(a[2], q[2], 0.5)], q], rad * 1.13, hose, 0.3, 10, 1); };
  const run = (pts: V3[], rad: number) => { pipe(G.pipes, pts, rad, hex, T ? 0.95 : 0.4, 12, 6); const c1 = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), g1 = (t: number) => c1.getPoint(t).toArray() as V3; joint(g1(0.0), g1(0.09), rad); joint(g1(0.91), g1(1), rad); joint(g1(0.47), g1(0.53), rad); return g1; };
  let hot: V3, hotDir: V3;
  if (turbo) {
    const n = `turbo_${T}`, tk = [0.92, 0.95, 0.88, 0.8][T] * (bus ? 1.4 : 1), base = P.at.turbo, twins = k.twin && T < 2 ? [0.17, -0.15] : [0.0], Ms = twins.map((dz) => E.clone().multiply(at(base[0], base[1], base[2] + dz, 0, 0, 0, [-tk * (twins.length > 1 ? 0.86 : 1) / s, tk * (twins.length > 1 ? 0.86 : 1) / s, tk * (twins.length > 1 ? 0.86 : 1) / s])));
    for (const m of Ms) { put('turbo', n, m); const eye = part(n).at.eye, R = part(n).at.R[0]; M.spin.push({ part: 'spinner', group: 'turbo', m: m.clone().multiply(at(eye[0], eye[1], eye[2], 0, 0, 0, R * 9.4)), rate: 60 }); if (T) { const p = part(n).at.in; stamp(G.pipes, 'filter', { m: m.clone().multiply(at(p[0], p[1], p[2] - 0.005, 0, 0, 0, 0.95)), look: { ...paint, red: { hex: ['#b01c26', '#b01c26', '#2255c0', '#e0a020'][T], gloss: 0.3 } } }); } }
    const m0 = Ms[0], o = spot(n, 'out', m0), q = spot(n, 'outdir', m0), od: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], ol = Math.hypot(...od), dn = spot(n, 'down', Ms[Ms.length - 1]), cp = `cooler_${T}`, cs = kind === 'car' ? Math.min(1, (r.side(z1) - 0.12) / 0.45) : 1, cy = bus ? 1.05 : 0.36 + (van ? 0.12 : 0), cm = at(0, cy, bus ? zR + 0.1 : z1 + 0.0, 0, 0, 0, [cs, 1, 1]); put('cooler', cp, cm);
    const near = spot(cp, long ? 'r' : 'l', cm), far = spot(cp, long ? 'l' : 'r', cm), u = (d: number): V3 => [o[0] + (od[0] / ol) * d, o[1] + (od[1] / ol) * d, o[2] + (od[2] / ol) * d], xo = -side * Math.max(Math.abs(near[0]) + 0.05, r.wi - 0.03);
    if (bus) { run([o, u(0.08), [near[0], 1.2, zR - 0.1], near], 0.05); run([far, [far[0] + 0.05, 1.15, zR - 0.15], [inlet[0] + 0.1, inlet[1] + 0.05, inlet[2] + 0.1], inlet], 0.05); } else {
      const zt = zR - 0.12, yTop = Math.min(o[1] + 0.05, r.top(zt - 0.1, xo) - 0.07); run([o, u(0.07), [lerp(o[0], xo, 0.75), yTop, lerp(o[2], zt, long ? 0.45 : 0.3)], [xo, lerp(yTop, near[1], 0.35), zt], [xo * 0.98, near[1] + 0.03, zR + 0.06], near], pr);
      const xi = side * Math.max(Math.abs(far[0]) + 0.05, r.wi - 0.02), yi = Math.min(inlet[1] + 0.02, r.top(zt, xi) - 0.09), g1 = run([far, [xi, far[1] + 0.03, zR + 0.05], [xi, lerp(far[1], yi, 0.75), zt], [lerp(xi, inlet[0], 0.45), yi, lerp(zt, inlet[2], 0.6)], inlet], pr), vp = g1(0.7); put('valve', `valve_${v.valveSound}`, at(vp[0], vp[1] + pr + 0.035, vp[2], 0, long ? 0.5 : 0, 0, 1)); pipe(G.valve, [[vp[0], vp[1] + pr * 0.4, vp[2]], [vp[0], vp[1] + pr + 0.03, vp[2]]], 0.017, ALU, 0.9, 10, 1); pipe(G.valve, [[vp[0], vp[1] + pr + 0.1, vp[2]], [lerp(vp[0], inlet[0], 0.5), vp[1] + pr + 0.13, lerp(vp[2], inlet[2], 0.5) - 0.02], [inlet[0], inlet[1] + 0.05, inlet[2] - 0.05]], 0.005, '#c0202c', 0.3, 6, 5);
    }
    if (bus) put('valve', `valve_${v.valveSound}`, at(inlet[0] + 0.05, inlet[1] + 0.1, inlet[2] + 0.05)); hot = dn; const f = spot(n, 'eye', Ms[Ms.length - 1]), l = Math.hypot(dn[0] - f[0], dn[1] - f[1], dn[2] - f[2]); hotDir = [(dn[0] - f[0]) / l, (dn[1] - f[1]) / l, (dn[2] - f[2]) / l];
  } else { hot = spot(eng, 'turbo', E); hotDir = [0, -1, 0]; }
  if (!bus && (!turbo || !T)) { // factory airbox on the free side, with its ribbed hose
    const xa = turbo ? -side * xs(zq) : side * xs(zq), za = clamp(zq + (long ? -0.42 : 0.08), z0 + 0.16, z1 - 0.18), y = lift('airbox', xa, za, 0, 0.05), to: V3 = turbo ? spot(`turbo_${T}`, 'in', E.clone().multiply(at(P.at.turbo[0], P.at.turbo[1], P.at.turbo[2] + (k.twin ? 0.17 : 0), 0, 0, 0, [-0.92 / s, 0.92 / s, 0.92 / s]))) : inlet; pipe(G.pipes, [[xa - Math.sign(xa) * 0.09, y, za], [lerp(xa, to[0], 0.4), Math.min(y + 0.03, r.top(za, xa * 0.6) - 0.06), lerp(za, to[2], 0.35)], [to[0], to[1], to[2] + (long ? 0.05 : 0.0)], to], 0.034, '#1a1b20', 0.3, 12, 5);
  }

  // --- Exhaust ------------------------------------------------------------------------------------------------------------------------------------
  { const X = v.exhaustP, er = [0.022, 0.026, 0.031, 0.036][X] * (bus ? 1.8 : van ? 1.2 : 1), eh = ['#77706a', '#9a9ca4', '#c3c7d0', '#b7a6c9'][X], fy = r.floor - 0.055 - (van ? 0.02 : 0), h1: V3 = [hot[0] + hotDir[0] * 0.09, hot[1] + hotDir[1] * 0.09 - 0.03, hot[2] + hotDir[2] * 0.09], xp = bus ? D.exhausts[0][0] : -0.23, tips = kind === 'car' ? D.exhausts : [D.exhausts[0]], tube = (p: V3[], q = er) => pipe(G.exhaust, p, q, eh, 0.85, 12, 5);
    if (bus) { const t = tips[0]; tube([hot, h1, [t[0], 0.6, h1[2]], [t[0], t[1], t[2] + 0.4], [t[0], t[1], t[2] + 0.1]]); put('exhaust', 'muffler_0', at(t[0], t[1], t[2] + 0.45, 0, 0, 0, 1)); } else {
      const zc = Math.min(h1[2] - 0.2, r.cowl - 0.15), sideOut = v.exhaust === 4 && kind === 'car', zj = sideOut ? tips[0][2] + 0.28 : -ax + 0.32, zm = r.zr + 0.36; tube([hot, h1, [lerp(h1[0], xp, 0.6), lerp(h1[1], fy, 0.7), h1[2] - 0.1], [xp, fy, zc], [xp, fy, zc - 0.1]]); put('exhaust', `cat_${X}`, at(xp, fy, zc - 0.22)); tube([[xp, fy, zc - 0.3], [xp, fy, zj]]);
      if (sideOut) { put('exhaust', `muffler_${X}`, at(xp, fy, zj, 0, 0, 0, 0.9)); for (const t of tips) { const q = Math.sign(t[0]); tube([[xp, fy, zj - 0.1], [xp * 0.3 + q * 0.1, fy, zj - 0.22], [t[0] - q * 0.2, t[1], t[2]], [t[0] - q * 0.04, t[1], t[2]]], er * 0.9); } } else {
        const sides = [...new Set(tips.map((t) => Math.sign(t[0])))]; for (const q of sides) { const g = tips.filter((t) => Math.sign(t[0]) === q), mx = g.reduce((a, t) => a + t[0], 0) / g.length, my = g[0][1]; tube([[xp, fy, zj], [lerp(xp, mx, 0.25), lerp(fy, my, 0.3) , -ax + 0.05], [lerp(xp, mx, 0.8), my, -ax - 0.24], [mx, my, zm + 0.2]]); put('exhaust', `muffler_${X}`, at(mx, my, zm, 0, 0, 0, Math.min(1, 1.1))); for (const t of g) tube([[mx, my, zm - 0.12], [t[0], t[1], zm - 0.2], [t[0], t[1], t[2] + 0.05]], er * (g.length > 1 ? 0.8 : 1)); }
      }
    }
  }

  // --- Electronics and nitrous ------------------------------------------------------------------------------------------------------------------
  const eu = bus ? at(-0.75, 1.0, z0 + 0.4) : null; if (eu) put('ecu', `ecu_${v.ecu}`, eu); else lift(`ecu_${v.ecu}`, -xs(z0 + 0.12) + 0.02, Math.max(z0 + 0.09, Math.min(ax - 0.1, z0 + 0.12)), 0, 0.05, 'ecu');
  { const bt = r.boot, z = bt ? lerp(bt.z0, bt.z1, 0.62) : bus ? z1 - 0.2 : r.zr + 0.75, y = bt ? bt.y0 + 0.1 : bus ? 0.55 : 0.72, n = v.nitroKit === 1 ? 2 : 1, hexN = ['#2a62c8', '#2a62c8', '#c0202c'][v.nitroKit]; for (let i = 0; i < n; i++) put('nitro', 'bottle', at(bt ? -0.04 : 0.1, y + (i ? 0.0 : 0), z + i * 0.2, 0, 0, 0, bt ? Math.min(1.15, (bt.hw * 1.7) / 0.52) : 1.1), { blue: { hex: hexN, gloss: 0.9 }, paint: { hex: hexN, gloss: 0.9 } });
    const o: V3 = [bt ? 0.27 : 0.4, y, z], e: V3 = [inlet[0] - 0.03, inlet[1] + 0.07, inlet[2] - 0.1]; pipe(G.nitro, [o, [0.3, y - 0.05, z + 0.12], [0.28, r.floor + 0.02, z + 0.4], [0.28, r.floor + 0.02, r.cowl - 0.1], [0.3, lerp(r.floor, e[1], 0.6), r.cowl + 0.06], e], 0.007, '#b9bec8', 0.95, 6, 8); for (let i = 0; i <= (v.nitroKit === 2 ? 1 : 0); i++) { put('nitro', 'solenoid', at(e[0] - i * 0.11, e[1], e[2] - 0.05, 0, 0, 0, 0.95)); } for (let i = 0; i < 3; i++) put('nitro', 'nozzle', at(e[0] - 0.05 - i * 0.03, e[1] - 0.03, e[2] + 0.08)); }

  liners(b, r, G, v.paint, D); finish(M); return M;
}

/** Scooters have no bay: a battery in the deck, a controller in the neck and a motor in the hub. */
export function buildScooterMech(b: VehicleBuild, d: RawBody['dims']): Mech {
  const v = b.v, c = CARS[b.car], names: Group[] = ['engine', 'turbo', 'valve', 'cooler', 'pipes', 'exhaust', 'ecu', 'box', 'diff', 'shafts', 'susp', 'rack', 'brakes', 'nitro', 'bay', 'boot', 'walls', 'trim'], G = Object.fromEntries(names.map((n) => [n, new Geo()])) as Record<Group, Geo>, R = c.wheelRadius, M: Mech = { g: G, moving: [], spin: [], at: {}, room: { wb: c.wheelbase, w: 0.1, R, Ra: R, zf: d.z1, zr: d.z0, cowl: 0, top: () => 0, side: () => 0, wi: 0, floor: 0, bay: [0, 0], nose: () => 0, boot: null, hub: 0 } };
  const y = 0.205; stamp(G.bay, 'pack', { m: at(0, y, -0.02) }); for (let i = 0; i <= (v.engine > 1 ? 1 : 0); i++) stamp(G.engine, 'stator', { m: at(0, R, i ? d.axF : d.axR, 0, 0, 0, 1 + v.engine * 0.08) }); stamp(G.ecu, `ecu_${v.ecu}`, { m: at(0, y + 0.045, 0.3, 0.5, 0, 0, [0.42, 0.5, 0.42]) });
  pipe(G.ecu, [[0, y, -0.2], [0.02, y - 0.02, -0.3], [0.03, R + 0.03, d.axR + 0.06], [0.03, R, d.axR]], 0.005, '#e06a1a', 0.3, 6, 6); pipe(G.ecu, [[0, y + 0.05, 0.32], [0, 0.45, 0.4], [0, 1.0, 0.3]], 0.004, '#202228', 0.3, 6, 6);
  for (const [z, q] of [[d.axF, 1], [d.axR, -1]] as const) for (const x of [0.07, -0.07]) stamp(G.susp, `strut_${v.susp}`, { m: at(x, R, z, q * 0.5, 0, 0, [0.42, 0.3, 0.42]), look: { accent: { hex: ['#23252b', '#c4202c', '#e0b020', '#6a3cff'][v.susp], gloss: 0.8 } } });
  for (const z of [d.axF, d.axR]) { stamp(G.brakes, `disc_${v.brakes}`, { m: at(-0.045, R, z, 0, 0, 0, [0.5, 0.06, 0.06]) }); stamp(G.brakes, `caliper_${v.brakes}`, { m: at(-0.045, R, z, 0, 0, 0, [0.4, 0.075, 0.075]) }); } finish(M); return M;
}
function finish(M: Mech) { for (const [n, g] of Object.entries(M.g) as [Group, Geo][]) { if (!g.count) continue; const lo = [9, 9, 9], hi = [-99, -99, -99]; for (let i = 0; i < g.p.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.p[i + k]); hi[k] = Math.max(hi[k], g.p[i + k]); } M.at[n] = { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 }; } }

/** Sheet metal you see behind an open panel: inner wings, firewall, slam panel, boot trim and what lies in it. */
function liners(b: VehicleBuild, r: Room, G: Record<Group, Geo>, hex: string, D: RawBody['dims']) {
  const kind = CARS[b.car].kind, g = new Geo(), tint = new THREE.Color(hex).multiplyScalar(0.55), met = () => { g.col = [tint.r, tint.g, tint.b, 0.75]; }, dark = (h = DARK, gl = 0.3) => g.color(h, gl), ax = r.wb / 2;
  if (kind !== 'bus') {
    const [z0, z1] = r.bay, N = 18, Z = (i: number) => lerp(z0, z1, i / N), shelf = (z: number) => { const d = Math.abs(z - ax); return Math.max(d < r.Ra + 0.005 ? r.R + Math.sqrt(Math.max(0, (r.Ra + 0.005) ** 2 - d * d)) : 0, kind === 'van' ? 0.72 : 0.5); }, rim = (z: number) => r.top(z, r.side(z)) - 0.012;
    for (const s of [1, -1]) { met(); g.grid(N, 3, (i, j) => { const z = Z(i), y = Math.min(shelf(z), rim(z) - 0.03), x1 = r.side(z); const zi = Math.min(z, r.nose(r.wi) - 0.03), zo = Math.min(z, r.nose(x1) - 0.03); return j === 0 ? [s * r.wi, r.floor, zi] : j === 1 ? [s * r.wi, y, zi] : j === 2 ? [s * x1, y, zo] : [s * x1, rim(zo), zo]; }); // seam sealer and bolts along the top of the wing
      for (let i = 1; i < N; i += 3) stampBolt(g, s * (r.side(Z(i)) - 0.025), Math.min(shelf(Z(i)), rim(Z(i)) - 0.03) + 0.004, Z(i)); }
    met(); const W = r.side(z0), n = 10; g.grid(n, 3, (i, j) => { const x = lerp(-W, W, i / n); return [x, [r.floor, 0.5, r.top(z0, x) - 0.075, r.top(z0, x) - 0.012][j], z0 + [0.0, 0.0, 0.0, 0.05][j]]; }); dark('#24252b', 0.15); g.grid(n, 1, (i, j) => { const x = lerp(-r.wi * 0.9, r.wi * 0.9, i / n); return [x, lerp(0.48, r.top(z0, x) - 0.09, j), z0 + 0.012]; }); // heat mat on the firewall
    dark(); g.grid(n, 2, (i, j) => { const x = lerp(-W * 0.93, W * 0.93, i / n), zn = r.nose(x) + 0.004, z = [zn - 0.1, zn - 0.09, zn][j]; return [x, r.top(z, x) - [0.09, 0.022, 0.016][j], z]; }); g.color('#c9cdd6', 0.9); g.box(0, r.top(z1 - 0.03, 0) - 0.012, z1 - 0.02, 0.07, 0.02, 0.045); // slam panel with its catch
    dark('#101116', 0.05); g.quad([-W, r.floor, z0], [W, r.floor, z0], [W, r.floor, z1], [-W, r.floor, z1]);
  }
  g.normals(35); G.walls.append(g);
  const o = new Geo(), B = r.boot, look = { paint: { hex, gloss: 0.9 }, accent: { hex, gloss: 0.9 } }, I = (h: string, gl = 0.1) => o.color(h, gl);
  if (B) {
    const W = B.hw + 0.02, X = r.w * 0.78, yM = 0.74, cz = (B.z0 + B.z1) / 2, dz = B.z1 - B.z0; I('#26272e'); o.quad([-W, B.y0, B.z0], [W, B.y0, B.z0], [W, B.y0, B.z1], [-W, B.y0, B.z1]); for (const s of [1, -1]) { o.quad([s * W, B.y0, B.z0], [s * W, B.y0, B.z1], [s * W, yM, B.z1], [s * W, yM, B.z0]); const zc = B.z0 + 0.16; o.quad([s * W, yM, B.z0], [s * W, yM, B.z1], [s * X, yM + 0.02, B.z1], [s * X, yM + 0.02, zc]); o.quad([s * X, yM + 0.02, zc], [s * X, yM + 0.02, B.z1], [s * X, B.y1, B.z1], [s * X, B.y1, zc]); o.quad([s * W, yM, B.z0], [s * X, yM + 0.02, zc], [s * X, B.y1, zc], [s * W, B.y1, B.z0]); }
    I('#1b1c22'); o.quad([-X, B.y0, B.z1], [X, B.y0, B.z1], [X, B.y1, B.z1], [-X, B.y1, B.z1]); I('#303139'); o.quad([-W, B.y0, B.z0], [W, B.y0, B.z0], [W, 0.62, B.z0], [-W, 0.62, B.z0]); o.box(0, 0.635, B.z0 - 0.01, 0.9, 0.03, 0.09); I('#ffe9c0', 0); o.box(W - 0.02, B.y1 - 0.12, cz, 0.01, 0.025, 0.07); o.normals(30); G.trim.append(o);
    if (b.v.weight < 3) { stamp(G.boot, 'sub', { m: at(0, B.y0 + 0.155, B.z1 - 0.17, 0, Math.PI, 0, [Math.min(1.1, W / 0.33), 1, 1]), look }); if (dz > 0.62) stamp(G.boot, 'amp', { m: at(W * 0.45, B.y0 + 0.03, B.z0 + 0.16, 0, 0, 0, 0.9), look }); if (dz > 0.62) stamp(G.boot, 'tools', { m: at(-W * 0.5, B.y0 + 0.07, B.z0 + 0.15, 0, 0.3, 0, 0.85), look }); }
  } else if (kind === 'van') { // load floor, ribs and parcels
    const f = b.car === 'bardi' ? 0.55 : 0.62, zb = b.car === 'bardi' ? -0.35 : b.car === 'gls' ? 0.45 : 0.2, W = r.w - 0.1, H = CARS[b.car].height - 0.12, z0 = r.zr + 0.08; I('#5a4a34', 0.2); o.quad([-W, f, z0], [W, f, z0], [W, f, zb], [-W, f, zb]); for (const s of [1, -1]) { I('#3c3f47', 0.3); o.quad([s * W, f, z0], [s * W, f, zb], [s * (W - 0.02), 1.15, zb], [s * (W - 0.02), 1.15, z0]); I('#34373f', 0.2); o.quad([s * (W - 0.02), 1.15, z0], [s * (W - 0.02), 1.15, zb], [s * (W - 0.06), H - 0.06, zb], [s * (W - 0.06), H - 0.06, z0]); I('#8a8f99', 0.6); for (let i = 0; i < 6; i++) o.box(s * (W - 0.05), (1.15 + H) / 2, lerp(z0 + 0.12, zb - 0.1, i / 5), 0.05, H - 1.2, 0.05); o.box(s * (W - 0.2), 1.18, (z0 + zb) / 2, 0.36, 0.025, (zb - z0) * 0.86); }
    o.normals(30); G.trim.append(o); let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, look2 = { paint: { hex, gloss: 0.6 } }; for (let i = 0; i < 16; i++) { const up = i % 4 === 3, s = i % 2 ? 1 : -1, z = lerp(z0 + 0.25, zb - 0.3, (i % 8) / 7), k = 0.72 + rnd() * 0.45; stamp(G.boot, 'parcel', { m: at(s * (W - 0.26 - rnd() * 0.06), (up ? 1.2 : f) + 0.142 * k, z, 0, (rnd() - 0.5) * 0.7, 0, k), look: look2 }); }
  } else if (kind === 'bus') { const W = r.w - 0.16, z0 = D.z0 + 0.09, z1 = D.z0 + 1.3; I('#1d1f26', 0.3); for (const s of [1, -1]) o.quad([s * W, 0.42, z0], [s * W, 0.42, z1], [s * W, 1.43, z1], [s * W, 1.43, z0]); o.quad([-W, 1.43, z0], [W, 1.43, z0], [W, 1.43, z1], [-W, 1.43, z1]); o.quad([-W, 0.42, z0], [W, 0.42, z0], [W, 0.42, z1], [-W, 0.42, z1]); o.quad([-W, 0.42, z1], [W, 0.42, z1], [W, 1.43, z1], [-W, 1.43, z1]); I('#e0541a', 0.5); o.box(0, 1.27, z0 + 0.03, 1.5, 0.03, 0.05); o.normals(30); G.walls.append(o); stamp(G.bay, 'fuses', { m: at(-0.8, 0.75, z0 + 0.15), look }); stamp(G.bay, 'battery', { m: at(0.85, 0.6, z0 + 0.3), look }); }
}
const stampBolt = (g: Geo, x: number, y: number, z: number) => { const c = g.col; g.color('#8d929c', 0.8); g.tube([x, y - 0.004, z], [x, y + 0.005, z], 0.008, 0.007, 6); g.col = c; };

const _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), THROW = 0.042, ROD = 0.13;
/** Where a piece of the crank train is at crank angle `t`. */
export function crankPose(q: Moving, t: number, out: THREE.Matrix4) {
  const a = t + q.phase; out.copy(q.m).multiply(_a.makeTranslation(0, 0, q.z)); if (q.what === 'throw') return out.multiply(_a.makeRotationZ(-a));
  const f = a + q.bank, px = Math.sin(f) * THROW, py = Math.cos(f) * THROW, pin = py + Math.sqrt(ROD * ROD - px * px); out.multiply(_a.makeRotationZ(q.bank)); if (q.what === 'piston') return out.multiply(_a.makeTranslation(0, pin + 0.03, 0));
  return out.multiply(_a.makeTranslation(0, pin, 0)).multiply(_b.makeRotationZ(Math.asin(px / ROD)));
}
