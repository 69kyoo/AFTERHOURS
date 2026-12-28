import { lots, flyover, garageSpots, RAMPS, STADIUM } from '@shared/world/layout.ts';
import { roadDist, ROADS, type Road, type RoadSample } from '@shared/world/roads.ts';
import { CELL, GRID, gridHeight, groundY, PIT, PIT_Y, WORLD } from '@shared/world/terrain.ts';
import { Mesher, type P3, type PatchOpt } from './mesher.ts';

/** Separation between coplanar ground layers. Enough for a 24-bit depth buffer, too small to notice under a tyre. */
const LIFT = { lot: 0.012, walk: 0.02, road: 0.03, mark: 0.045 };
const flat = (x: number, z: number, m = 0.0) => groundY(x, z) + m;

function terrain(m: Mesher) {
  const pit = (ix: number, iz: number) => { const x = ix * CELL - WORLD, z = iz * CELL - WORLD; return x >= PIT.x0 && x <= PIT.x1 && z >= PIT.z0 && z <= PIT.z1; };
  const B = 12; // blocks of 48 m; flat blocks collapse to a single quad
  for (let bz = 0; bz < Math.ceil(GRID / B); bz++) for (let bx = 0; bx < Math.ceil(GRID / B); bx++) {
    const x0 = bx * B, z0 = bz * B, x1 = Math.min(GRID, x0 + B), z1 = Math.min(GRID, z0 + B); let level = true, hole = false;
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) { if (gridHeight(ix, iz) !== 0) level = false; if (pit(ix, iz)) hole = true; }
    const P = (ix: number, iz: number): P3 => [ix * CELL - WORLD, gridHeight(ix, iz), iz * CELL - WORLD], T = (ix: number, iz: number): [number, number] => [(ix * CELL) / 5, (iz * CELL) / 5];
    if (!hole) { const nu = level ? 1 : x1 - x0, nv = level ? 1 : z1 - z0; m.patch('grass', nu, nv, (u, v) => P(Math.round(x0 + u * (x1 - x0)), Math.round(z0 + v * (z1 - z0))), (u, v) => T(x0 + u * (x1 - x0), z0 + v * (z1 - z0)), { lm: true, flip: true, wet: 0.12 }); }
    else for (let iz = z0; iz < z1; iz++) for (let ix = x0; ix < x1; ix++) if (!pit(ix, iz) && !pit(ix + 1, iz) && !pit(ix, iz + 1) && !pit(ix + 1, iz + 1)) m.patch('grass', 1, 1, (u, v) => P(ix + u, iz + v), (u, v) => T(ix + u, iz + v), { lm: true, flip: true, wet: 0.12 });
  }
}
/** Axis-aligned pad draped on the terrain, cut into 24 m tiles so chunks stay compact. */
function pad(m: Mesher, layer: string, x0: number, x1: number, z0: number, z1: number, y: number, tile: number, o: PatchOpt = {}, step = 24) {
  const nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const ax = x0 + i * dx, az = z0 + j * dz, hilly = Math.abs(flat(ax, az)) + Math.abs(flat(ax + dx, az + dz)) > 0.01, k = hilly ? Math.round(step / 4) : 1;
    m.patch(layer, k, k, (u, v) => [ax + u * dx, flat(ax + u * dx, az + v * dz, y), az + v * dz], (u, v) => [(ax + u * dx) / tile, (az + v * dz) / tile], { lm: true, flip: true, wet: 0.8, ...o }); }
}
const at = (q: RoadSample, off: number, y: number): P3 => [q.x + q.tz * off, q.lift > 0.02 ? q.y + y : flat(q.x + q.tz * off, q.z - q.tx * off, y), q.z - q.tx * off];
/** Strip that follows a road between two lateral offsets, for samples i0..i1. */
function strip(m: Mesher, r: Road, i0: number, i1: number, o0: number, o1: number, y: number, layer: string, t: (off: number, s: number, p: P3) => [number, number], o: PatchOpt = {}, across = 1) {
  const n = r.samples.length, S = (i: number) => (r.closed ? r.samples[((i % n) + n) % n] : r.samples[Math.min(n - 1, i)]);
  for (let a = i0; a < i1; a += 6) { const b = Math.min(i1, a + 6), k = b - a;
    m.patch(layer, across, k, (u, v) => at(S(a + Math.round(v * k)), o0 + (o1 - o0) * u, y), (u, v) => { const i = a + Math.round(v * k), q = S(i); return t(o0 + (o1 - o0) * u, i * 4, at(q, o0 + (o1 - o0) * u, 0)); }, { lm: true, wet: 1, ...o }); }
}
const planar = (tile: number) => (_o: number, _s: number, p: P3): [number, number] => [p[0] / tile, p[2] / tile];

function roads(m: Mesher) {
  ROADS.forEach((r, ri) => {
    const n = r.samples.length, end = r.closed ? n : n - 1, w = r.w / 2, forest = r.kind === 'forest', y = LIFT.road + (ri % 7) * 0.0012, S = (i: number) => r.samples[((i % n) + n) % n];
    if (r.kind !== 'bridge') strip(m, r, 0, end, w, -w, y, 'asphalt', planar(6), {}, 2);
    else { let a = 0; while (a < end && r.samples[a].lift < 0.03) a++; let b = end; while (b > 0 && r.samples[b].lift < 0.03) b--; strip(m, r, 0, a, w, -w, y, 'asphalt', planar(6)); strip(m, r, b, end, w, -w, y, 'asphalt', planar(6)); strip(m, r, a, b, w, -w, y, 'asphalt', planar(6)); }
    // Shoulders: pavement in town, gravel in the forest, both skipped where another road joins.
    const side = forest ? { a: w, b: w + 1.6, l: 'gravel', t: 4, wet: 0.35 } : r.kind === 'loop' ? null : { a: w, b: w + 4, l: 'sidewalk', t: 3, wet: 0.7 };
    for (const s of [-1, 1]) for (let i = 0; i < end; i++) {
      const q = S(i), e = S(i + 1); if (q.lift > 0.05 || e.lift > 0.05) continue; const p = at(q, s * (w + 1), 0), pe = at(e, s * (w + 1), 0), open = roadDist(p[0], p[2], r) > 0.6 && roadDist(pe[0], pe[2], r) > 0.6;
      if (side && open) strip(m, r, i, i + 1, side.a * s, side.b * s, LIFT.walk, side.l, planar(side.t), { wet: side.wet, flip: s > 0 });
      if (!open) continue;
      const mark = (o0: number, o1: number, i0: number, len: number, layer = 'white', tv = 0.25) => { const x = S(i0), A = at(x, o0 * s, LIFT.mark), B = at(x, o1 * s, LIFT.mark), nx = S(i0 + 1), f = len / 4; const C = at(nx, o0 * s, LIFT.mark), D = at(nx, o1 * s, LIFT.mark);
        m.patch(layer, 1, 1, (u, v) => { const l = (P: P3, Q: P3): P3 => [P[0] + (Q[0] - P[0]) * v * f, P[1] + (Q[1] - P[1]) * v * f, P[2] + (Q[2] - P[2]) * v * f]; const a = l(A, C), b = l(B, D); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }, (u, v) => [u * 0.12, v * tv * f], { lm: true, flip: s > 0, wet: 0.75 }); };
      if (r.kind === 'loop' && Math.abs(q.curv) > 1 / 130) mark(w - 0.7, w, i, 4, 'kerb', 2); else mark(w - 0.42, w - 0.27, i, 4, r.kind === 'industrial' ? 'yellow' : 'white');
      if (side?.l === 'sidewalk') mark(w - 0.02, w + 0.28, i, 4, 'concrete', 1);
    }
    for (let i = 1; i < end - 1; i++) {
      const q = S(i), e = S(i + 1); if (roadDist(q.x, q.z, r) < 0.4 || roadDist(e.x, e.z, r) < 0.4) continue;
      const line = (o0: number, len: number, wd = 0.075) => { const f = len / 4, A = at(q, o0 + wd, LIFT.mark), B = at(q, o0 - wd, LIFT.mark), C = at(e, o0 + wd, LIFT.mark), D = at(e, o0 - wd, LIFT.mark); m.patch('white', 1, 1, (u, v) => { const g = v * f, a = [0, 1, 2].map((k) => A[k] + (C[k] - A[k]) * g), b = [0, 1, 2].map((k) => B[k] + (D[k] - B[k]) * g); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }, (u, v) => [u * 0.1, v * f], { lm: true, wet: 0.7 }); };
      if (r.kind === 'avenue') { line(0.18, 4); line(-0.18, 4); if (i % 3 === 0) { line(r.w / 4, 4); line(-r.w / 4, 4); } } else if (r.kind === 'loop') { if (i % 4 === 0) line(0, 3); } else if (i % 2 === 0) line(0, forest ? 2 : 2.6);
    }
  });
  // Zebra crossings around the square.
  const ring = ROADS.find((r) => r.id === 'ring')!, piac = ROADS.find((r) => r.id === 'piac')!;
  for (const [r, i] of [[ring, 8], [ring, 26], [ring, 104], [ring, 120], [piac, 6], [piac, 24], [piac, 38]] as [Road, number][]) { const q = r.samples[i % r.samples.length]; for (let o = -r.w / 2 + 0.8; o < r.w / 2 - 0.6; o += 1.1) { const a = at(q, o, LIFT.mark + 0.004); m.rect('white', a, [-q.tz * -0.55, 0, q.tx * -0.55], [q.tx * -3.2, 0, q.tz * -3.2], 0.2, 0.8, { lm: true, wet: 0.7 }); } }
}

function flyoverBody(m: Mesher) {
  const s = flyover.samples, w = flyover.w / 2 + 0.35; let a = -1;
  for (let i = 0; i < s.length - 1; i++) { const q = s[i], e = s[i + 1]; if (q.lift < 4.2 || e.lift < 4.2) continue; if (a < 0) a = i;
    const P = (k: RoadSample, o: number, y: number): P3 => [k.x + k.tz * o, k.y + y, k.z - k.tx * o];
    m.patch('concrete', 2, 1, (u, v) => P(v ? e : q, -w + u * 2 * w, -0.75), (u, v) => [u * 3, (i + v) * 1]);
    for (const d of [-1, 1]) m.patch('cwall', 1, 1, (u, v) => P(u ? e : q, d * w, -0.75 + v * 0.75), (u, v) => [i + u, v * 0.2], { flip: d > 0 }); }
}

function parking(m: Mesher) {
  for (const l of lots) { if (!l.bays) continue; const alongZ = l.bays === 'z', L = alongZ ? l.hd : l.hw, W = alongZ ? l.hw : l.hd;
    for (const s of [-1, 1]) for (let q = -L + 3; q <= L - 3; q += 3) { const a = s * (W - 1), x = alongZ ? l.x + a : l.x + q, z = alongZ ? l.z + q : l.z + a; m.rect('white', [x - (alongZ ? (s > 0 ? 5 : 0) : 0.06), LIFT.mark, z + (alongZ ? 0.06 : s > 0 ? 0 : 5)], alongZ ? [5, 0, 0] : [0.12, 0, 0], alongZ ? [0, 0, -0.12] : [0, 0, -5], 0.5, 0.1, { lm: true, wet: 0.6 }); } }
  // Drift circles burned into the industrial yard and painted meeting bays on the square.
  for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) m.rect('white', [s * 34 - 3, LIFT.mark, -26.4 + i * 9], [6, 0, 0], [0, 0, -0.14], 0.8, 0.1, { lm: true, wet: 0.7 });
}

/** The two-level underground garage: slabs with ramp openings, walls, pit floor, painted bays and arrows. */
function garage(m: Mesher) {
  const { x0, x1, z0, z1, level } = PIT, G = { group: 'garage' as const };
  RAMPS.forEach((r, i) => {
    const e = i === 0 ? 4.5 : 0, X = [x0 - e, r.x0, r.x1, x1 + e], Z = [z0 - e, r.z0, r.z1, z1 + e];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { if (a === 1 && b === 1) continue; const w = X[a + 1] - X[a], d = Z[b + 1] - Z[b];
      if (i === 0) pad(m, 'concrete', X[a], X[a + 1], Z[b], Z[b + 1], 0.004, 6); else m.rect('concrete', [X[a], r.top, Z[b + 1]], [w, 0, 0], [0, 0, -d], w / 6, d / 6, { ...G, wet: 0.55, cell: 3.5, u0: X[a] / 6, v0: -Z[b + 1] / 6 });
      m.rect('cwall', [X[a], r.top - 0.35, Z[b]], [w, 0, 0], [0, 0, d], w / 7, d / 7, { ...G, cell: 4 }); }
    const len = r.x1 - r.x0, hi = r.dir > 0 ? r.x0 : r.x1, w = r.z1 - r.z0;
    m.patch('concrete', 10, 2, (u, v) => [hi + r.dir * len * u, r.top - level * u + 0.01, r.dir > 0 ? r.z1 - w * v : r.z0 + w * v], (u, v) => [u * 6, v * 1.5], { ...G, wet: 0.7 });
    m.patch('cwall', 10, 2, (u, v) => [hi + r.dir * len * u, r.top - level * u - 0.35, r.dir > 0 ? r.z0 + w * v : r.z1 - w * v], (u, v) => [u * 6, v * 1.5], G);
    for (let k = 1; k < 9; k++) { const x = hi + r.dir * (len * k) / 9, y = r.top - (level * k) / 9 + 0.03; m.rect('yellow', [x - 0.12, y, (r.z0 + r.z1) / 2 + 1.6], [0.24, 0, 0], [0, 0, -3.2], 0.05, 0.6, G); }
    // Slab edges round the opening.
    for (const [ax, az, bx, bz] of [[r.x0, r.z0, r.x1, r.z0], [r.x1, r.z0, r.x1, r.z1], [r.x1, r.z1, r.x0, r.z1], [r.x0, r.z1, r.x0, r.z0]]) m.rect('yellow', [ax, r.top - 0.35, az], [bx - ax, 0, bz - az], [0, 0.35, 0], 6, 0.2, G);
  });
  const floor = PIT_Y; m.rect('concrete', [x0, floor + 0.01, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], (x1 - x0) / 6, (z1 - z0) / 6, { ...G, wet: 0.95, cell: 3.5 });
  const wl = (p: P3, u: P3) => { const l = Math.hypot(...u); for (const y of [0, 1]) { m.rect('hazard', [p[0], floor + y * level, p[2]], u, [0, 1.6, 0], l / 4, 0.55, { ...G, cell: 3.5 }); m.rect('cwall', [p[0], floor + y * level + 1.6, p[2]], u, [0, level - 1.6, 0], l / 6, 0.5, { ...G, cell: 3.5 }); } };
  wl([x0 + 0.6, 0, z1], [0, 0, z0 - z1]); wl([x1 - 0.6, 0, z0], [0, 0, z1 - z0]); wl([x0, 0, z0 + 0.6], [x1 - x0, 0, 0]); wl([x1, 0, z1 - 0.6], [x0 - x1, 0, 0]);
  for (const y of [-level, floor]) for (const [z, d] of [[z0 + 1, 5], [z1 - 6, 5]] as const) for (let x = x0 + 5; x < x1 - 4; x += 3) { if (RAMPS.some((r) => x > r.x0 - 4 && x < r.x1 + 4 && z < r.z1 + 2 && z + d > r.z0 - 2)) continue; m.rect('white', [x, y + 0.03, z + d], [0.12, 0, 0], [0, 0, -d], 0.03, 1.2, { ...G, wet: 0.5 }); }
}

export function buildGround(m: Mesher) {
  terrain(m);
  for (const l of lots) { if (l.x === -204) continue; if (l.x === 0 && l.z === STADIUM.z) { pad(m, 'asphalt', l.x - l.hw, l.x + l.hw, l.z - l.hd, l.z + l.hd, LIFT.lot, 6); continue; } const tile = l.surface === 'paving' ? 8 : 6; pad(m, l.surface, l.x - l.hw, l.x + l.hw, l.z - l.hd, l.z + l.hd, LIFT.lot + (l.z === -84 ? 0.003 : 0), tile, { wet: l.surface === 'gravel' ? 0.3 : 0.9 }); }
  roads(m); flyoverBody(m); parking(m); garage(m);
  for (const g of garageSpots) for (const s of [-1, 1]) { const o: PatchOpt = { lm: g.y > -1, wet: 0.7, group: g.y < -1 ? 'garage' : 'base' }, y = g.y + 0.05; m.rect('yellow', [g.x - 2.6, y, g.z + s * 4 + 0.15], [5.2, 0, 0], [0, 0, -0.3], 1, 0.06, o); m.rect('yellow', [g.x + s * 2.6 - 0.15, y, g.z + 4], [0.3, 0, 0], [0, 0, -8], 0.06, 1.6, o); }
}
