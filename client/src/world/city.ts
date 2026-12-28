import { boxes, buildings, CHURCH, FOUNTAIN, GANTRY, garageSpots, lamps, props, STADIUM, TOWER, type Building } from '@shared/world/layout.ts';
import { groundY } from '@shared/world/terrain.ts';
import { rng } from '@shared/math.ts';
import { Mesher, type P3, type PatchOpt } from './mesher.ts';

/** Places geometry in a building's own frame: +z is the street side. */
class Frame {
  private c: number; private s: number;
  constructor(readonly m: Mesher, readonly x: number, readonly y: number, readonly z: number, readonly yaw: number) { this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  p(a: number, b: number, d: number): P3 { return [this.x + a * this.c + d * this.s, this.y + b, this.z - a * this.s + d * this.c]; }
  rect(l: string, a: P3, b: P3, d: P3, tu: number, tv: number, o: PatchOpt & { cell?: number; u0?: number; v0?: number } = {}) { const A = this.p(...a), B = this.p(...b), D = this.p(...d); this.m.rect(l, A, [B[0] - A[0], B[1] - A[1], B[2] - A[2]], [D[0] - A[0], D[1] - A[1], D[2] - A[2]], tu, tv, o); }
  box(l: string, x: number, y: number, z: number, hx: number, hy: number, hz: number, o: Parameters<Mesher['box']>[8] = {}) { const q = this.p(x, y, z); this.m.box(l, q[0], q[1], q[2], hx, hy, hz, this.yaw, o); }
  /** Four walls from y0 to y1. `tu` metres per tile sideways is rounded so whole windows fit. */
  walls(l: string, hw: number, hd: number, y0: number, y1: number, tm: number, tv: number, seed = 0, faces = 'fblr') {
    const u0 = seed % 4, w = Math.max(0.25, Math.round((hw * 2 * 4) / tm) / 4), d = Math.max(0.25, Math.round((hd * 2 * 4) / tm) / 4), o = { cell: 7, u0: u0 * 0.25 };
    if (faces.includes('f')) this.rect(l, [-hw, y0, hd], [hw, y0, hd], [-hw, y1, hd], w, tv, o); if (faces.includes('b')) this.rect(l, [hw, y0, -hd], [-hw, y0, -hd], [hw, y1, -hd], w, tv, o);
    if (faces.includes('r')) this.rect(l, [hw, y0, hd], [hw, y0, -hd], [hw, y1, hd], d, tv, o); if (faces.includes('l')) this.rect(l, [-hw, y0, -hd], [-hw, y0, hd], [-hw, y1, -hd], d, tv, o);
  }
  gable(l: string, wall: string, hw: number, hd: number, y: number, rise: number, over = 0.5) {
    const W = hw + over, D = hd + over, dy = (rise * over) / hd; this.rect(l, [-W, y - dy, D], [W, y - dy, D], [-W, y + rise, 0], W / 3, D / 5, { cell: 8 }); this.rect(l, [W, y - dy, -D], [-W, y - dy, -D], [W, y + rise, 0], W / 3, D / 5, { cell: 8 });
    for (const s of [-1, 1]) this.m.patch(wall, 1, 1, (u, v) => this.p(s * hw, y + rise * v, s * (hd - 2 * hd * u) * (1 - v)), (u, v) => [u * 0.3, v * 0.1]);
  }
  hip(l: string, hw: number, hd: number, y: number, rise: number, over = 0.6) {
    const W = hw + over, D = hd + over, r = Math.max(0.1, W - D);
    for (const s of [-1, 1]) { this.m.patch(l, 2, 1, (u, v) => { const w = W + (r - W) * v; return this.p(s * (-w + 2 * w * u), y + rise * v, s * D * (1 - v)); }, (u, v) => [u * 4, v * 1.4]); this.m.patch(l, 1, 1, (u, v) => this.p(s * (W + (r - W) * v), y + rise * v, s * (D - 2 * D * u) * (1 - v)), (u, v) => [u * 3, v * 1.4]); }
  }
  sign(n: number, x: number, y: number, z: number, w: number) { const h = w / 4, l = n < 4 ? 'signsA' : 'signsB', v = 1 - ((n % 4) + 1) * 0.25; this.rect(l, [x - w / 2, y, z], [x + w / 2, y, z], [x - w / 2, y + h, z], 1, 0.25, { v0: v, cell: 9, wet: 0 }); this.box('metal', x, y + h / 2, z - 0.13, w / 2 + 0.06, h / 2 + 0.06, 0.12, { faces: 'lrt', group: 'detail' }); }
}
const PANELS = ['panelA', 'panelB', 'panelC'], STUCCO = ['stuccoY', 'stuccoP', 'stuccoG', 'stuccoB'], det = { group: 'detail' as const };

function building(m: Mesher, b: Building) {
  const f = new Frame(m, b.x, b.y, b.z, b.yaw), hw = b.w / 2, hd = b.d / 2, r = rng(b.seed + 5);
  if (b.style === 'panel') {
    const l = PANELS[b.seed % 3]; f.walls(l, hw, hd, 0, b.h, 12, b.h / 12, b.seed); f.box('flatroof', 0, b.h + 0.4, 0, hw, 0.4, hd, { m: 8, cell: 12 });
    for (let x = -hw + 6; x < hw - 3; x += 12) { f.box('concrete', x, 2.8, hd + 0.9, 1.8, 0.12, 0.9, { ...det, faces: 'fblrtd' }); f.rect('glowwarm', [x - 0.6, 2.62, hd + 0.05], [x + 0.6, 2.62, hd + 0.05], [x - 0.6, 2.75, hd + 0.05], 0.1, 0.1, det); }
    f.box('cwall', r() * hw * 0.8 - hw * 0.4, b.h + 1.9, 0, 2.6, 1.3, 2.2); f.rect('glowred', [hw - 1, b.h + 1.6, 0], [hw - 0.7, b.h + 1.6, 0], [hw - 1, b.h + 1.9, 0], 0.1, 0.1);
  } else if (b.style === 'eclectic') {
    const l = STUCCO[b.seed % 4], shop = b.sign >= 0 || r() < 0.45, y0 = shop ? 4 : 0; if (shop) { f.walls('shopfront', hw, hd, 0, 4, 9, 1, b.seed); } f.walls(l, hw, hd, y0, b.h, 11, (b.h - y0) / 7.4, b.seed);
    f.box('cream', 0, b.h + 0.18, 0, hw + 0.35, 0.22, hd + 0.35, { m: 6, faces: 'fblrd', cell: 9 }); f.gable('roof', 'cwall', hw, hd, b.h + 0.4, 3.4); for (let i = 0; i < 2; i++) f.box('cwall', (r() - 0.5) * hw * 1.4, b.h + 3.2, 1.6, 0.45, 1.2, 0.45, det);
    if (shop) { f.box('cream', 0, 4.05, hd + 0.12, hw, 0.12, 0.14, det); for (let x = -hw + 3; x < hw - 2; x += 5.5) if (r() < 0.6) f.rect('kerb', [x - 1.8, 2.7, hd + 1.3], [x + 1.8, 2.7, hd + 1.3], [x - 1.8, 3.4, hd + 0.05], 1, 1.2, det); }
    if (b.sign >= 0) f.sign(b.sign, 0, 4.35, hd + 0.3, Math.min(b.w * 0.6, 8.5));
  } else if (b.style === 'shop') {
    f.walls('shopfront', hw, hd, 0, 4, 9, 1, b.seed); f.box('flatroof', 0, b.h, 0, hw + 0.4, 0.4, hd + 0.6, { m: 8, cell: 9 }); if (b.sign >= 0) f.sign(b.sign, 0, b.h + 0.42, hd - 0.4, Math.min(9, b.w * 0.6)); f.rect('glowstrip', [-hw, 3.55, hd + 0.62], [hw, 3.55, hd + 0.62], [-hw, 3.61, hd + 0.62], 1, 0.05);
    f.box('metal', hw * 0.4, b.h + 0.9, -hd * 0.3, 1, 0.5, 0.8, det);
  } else if (b.style === 'villa') {
    f.walls('villa', hw, hd, 0, b.h, 11, 1, b.seed); f.hip('roof', hw, hd, b.h, 3.2); f.box('cwall', 2.4, b.h + 2, -1, 0.4, 1.4, 0.4, det);
    for (const s of [-1, 1]) f.box('wood', s * (hw * 0.5 + 2), 0.55, hd + 5, hw * 0.5, 0.55, 0.06, det);
  } else {
    f.walls('corrugated', hw, hd, 0, b.h, 8, b.h / 6, b.seed); f.gable('metal', 'corrugated', hw, hd, b.h, 1.8, 0.4); const n = Math.max(1, Math.floor(b.w / 13));
    for (let i = 0; i < n; i++) { const x = -hw + ((i + 0.5) / n) * b.w; f.rect(i === (b.seed % n) && b.sign >= 0 ? 'garagefront' : 'roller', [x - 3, 0, hd + 0.06], [x + 3, 0, hd + 0.06], [x - 3, 4.4, hd + 0.06], 1, 1, { cell: 5 }); f.rect('glowwarm', [x - 0.7, 5, hd + 0.4], [x + 0.7, 5, hd + 0.4], [x - 0.7, 5.12, hd + 0.4], 0.1, 0.1); f.box('metal', x, 5.18, hd + 0.2, 0.8, 0.06, 0.22, det); }
    f.rect('corrugated', [-hw, b.h - 1.2, hd + 0.05], [hw, b.h - 1.2, hd + 0.05], [-hw, b.h - 0.9, hd + 0.05], 2, 0.05, { tint: [1.8, 0.9, 0.3] }); if (b.sign >= 0) f.sign(b.sign, 0, Math.min(b.h - 2.6, 6), hd + 0.3, 7);
    for (let i = 0; i < 3; i++) f.box('metal', (r() - 0.5) * b.w * 0.7, b.h + 1.6, 0, 0.7, 0.9, 0.7, det);
  }
}

/** The big yellow twin-tower church, floodlit from below. An original take on Debrecen's skyline, not a survey model. */
function church(m: Mesher) {
  const { x, z, hw, hd } = CHURCH, f = new Frame(m, x, 0, z, 0), B = { bright: 1.25 };
  const W = (y0: number, y1: number, w: number, d: number, dz: number, l = 'church') => { const g = new Frame(m, x, 0, z + dz, 0); g.walls(l, w, d, y0, y1, 9.5, (y1 - y0) / 14); };
  f.box('concrete', 0, 0.3, 0, hw + 1.2, 0.3, hd + 1.2, { m: 5, cell: 5 }); W(0.6, 15, hw, hd, 0); f.box('cream', 0, 15.4, 0, hw + 0.7, 0.5, hd + 0.7, { ...B, faces: 'fblrtd', m: 6 }); f.gable('copper', 'cream', hw, hd, 15.8, 7.5, 0.7);
  m.patch('cream', 1, 1, (u, v) => [x + (1 - v) * (u * 2 - 1) * 9.5, 16 + v * 6, z + hd + 0.9], (u, v) => [u * 2, v], B); f.box('cream', 0, 15.6, hd + 0.4, 10, 0.5, 0.8, { ...B, faces: 'fblrtd' });
  for (let i = -2; i <= 2; i++) if (i) m.lathe('cream', x + i * 3.4, 0.6, z + hd + 1, [[0.75, 0], [0.62, 0.6], [0.55, 13.8], [0.8, 14.4]], 10, 1, 5, B);
  f.rect('wood', [-2, 0.6, hd + 0.12], [2, 0.6, hd + 0.12], [-2, 6, hd + 0.12], 1, 1.3); f.rect('glowwarm', [-1.6, 6.3, hd + 0.14], [1.6, 6.3, hd + 0.14], [-1.6, 7.6, hd + 0.14], 0.2, 0.1);
  for (const s of [-1, 1]) {
    const g = new Frame(m, x + s * 15, 0, z + hd - 3, 0), t = (y0: number, y1: number, h: number, l = 'church') => g.walls(l, h, h, y0, y1, 9.6, Math.max(1, Math.round((y1 - y0) / 13)));
    t(0.6, 16, 5); g.box('cream', 0, 16.4, 0, 5.6, 0.5, 5.6, { ...B, faces: 'fblrtd', m: 6 }); t(16.8, 28, 4.6); g.box('cream', 0, 28.4, 0, 5.3, 0.5, 5.3, { ...B, faces: 'fblrtd', m: 6 });
    for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0]]) m.patch('glowwarm', 12, 1, (u, v) => { const a = u * 6.283, r = v ? 1.15 : 0; return [g.x + dx * 5.2 + (dz ? Math.cos(a) * r : 0), 31.2 + Math.sin(a) * r, g.z + dz * 5.2 + (dx ? Math.cos(a) * r : 0)]; }, () => [0.5, 0.5], { flip: dx < 0 || dz > 0 });
    t(28.8, 33.6, 4.3, 'cream'); g.box('cream', 0, 33.9, 0, 4.9, 0.35, 4.9, { ...B, faces: 'fblrtd', m: 6 });
    m.lathe('copper', g.x, 34.2, g.z, [[4.5, 0], [4.7, 1], [3.9, 3.2], [2.3, 4.8], [1.5, 5.6], [1.6, 7.6], [1.9, 7.9], [1.2, 9.4], [0.35, 11.2], [0.12, 15]], 10, 4, 5, { bright: 1.5 }); m.box('glowwarm', g.x, 49.6, g.z, 0.09, 0.9, 0.09); m.box('glowwarm', g.x, 49.8, g.z, 0.5, 0.08, 0.08);
  }
}
function stadium(m: Mesher) {
  const { x, z, rx, rz, h } = STADIUM, N = 56, ring = (l: string, r0: number, y0: number, r1: number, y1: number, tu: number, tv: number, o: PatchOpt = {}) => { for (let k = 0; k < N; k += 4) m.patch(l, 4, 1, (u, v) => { const a = -((k + u * 4) / N) * Math.PI * 2, r = r0 + (r1 - r0) * v, off = (r - 1) * 60; return [x + Math.cos(a) * (rx + off), y0 + (y1 - y0) * v, z + Math.sin(a) * (rz + off)]; }, (u, v) => [((k + u * 4) / N) * tu, v * tv], o); };
  ring('shopfront', 0.985, 0, 0.985, 4, 40, 1); ring('membrane', 0.99, 4, 1.09, h - 1, 48, 2, { bright: 1.3 }); ring('glowcyan', 1.092, h - 1, 1.092, h - 0.55, 40, 0.1); ring('metal', 1.09, h - 0.5, 1.02, h + 1.2, 40, 1); ring('membrane', 1.02, h + 1.2, 0.7, h + 0.2, 40, 2); ring('concrete', 0.7, h, 0.7, h - 1, 30, 0.3, { flip: true });
  for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2 + 0.05, s = (o: number, y: number): P3 => [x + Math.cos(a) * (rx + o), y, z + Math.sin(a) * (rz + o)]; const p = s(0.4, 0), q = s(6, h - 0.6); beam(m, p, q, 0.28); }
  const f = new Frame(m, x, 0, z + rz + 5.4, 0); f.sign(4, 0, h - 5.5, 0, 22);
}
function beam(m: Mesher, a: P3, b: P3, r: number, layer = 'metal', o: PatchOpt = {}, seg = 5, r1 = r) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), n = d.map((v) => v / l), up = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]], ul = Math.hypot(...u); for (let k = 0; k < 3; k++) u[k] /= ul; const w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  m.patch(layer, seg, 1, (p, v) => { const t = p * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = r + (r1 - r) * v; return [0, 1, 2].map((k) => a[k] + d[k] * v + (u[k] * c + w[k] * s) * q) as P3; }, (p, v) => [p, (v * l) / 4], o);
}
function tower(m: Mesher) {
  const y = groundY(TOWER.x, TOWER.z); m.lathe('cwall', TOWER.x, y - 1, TOWER.z, [[5.2, 0], [3.4, 5], [2.7, 14], [2.9, 22], [4.6, 26], [9.6, 30.5], [10.4, 32]], 18, 6, 5, { bright: 1.2 }); m.lathe('glowwarm', TOWER.x, y - 1, TOWER.z, [[10.45, 32], [10.45, 33.6]], 18, 1, 5); m.lathe('membrane', TOWER.x, y - 1, TOWER.z, [[10.6, 33.6], [10.2, 35.2], [7, 36.8], [2, 37.8], [0.1, 38]], 18, 8, 5, { bright: 1.2 }); beam(m, [TOWER.x, y + 36, TOWER.z], [TOWER.x, y + 43, TOWER.z], 0.12); m.box('glowred', TOWER.x, y + 43, TOWER.z, 0.2, 0.2, 0.2);
}
function fountain(m: Mesher) {
  const { x, z, r } = FOUNTAIN; m.lathe('paving', x, 0, z, [[r, 0], [r, 0.75], [r - 0.6, 0.75], [r - 0.7, 0.45]], 24, 10, 4); m.lathe('glowcyan', x, 0.46, z, [[r - 0.6, 0], [0.1, 0.01]], 24, 2, 6, { bright: 0.42 }); m.lathe('cream', x, 0.4, z, [[1.3, 0], [0.5, 0.4], [0.4, 1.2], [1.9, 1.7], [2, 1.85], [0.2, 1.75], [0.25, 2.6], [0.9, 2.9], [0.1, 2.95]], 14, 4, 3);
}
const TINT: [number, number, number][] = [[1.0, 0.25, 0.2], [0.2, 0.45, 0.95], [0.95, 0.6, 0.15], [0.25, 0.65, 0.4], [0.8, 0.8, 0.85], [0.6, 0.25, 0.75]];

function furniture(m: Mesher) {
  for (const b of boxes) {
    if (b.kind === 'barrier') { // Jersey profile in one patch
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), cp = Math.cos(b.pitch), sp = Math.sin(b.pitch), prof: [number, number][] = [[0.3, -0.44], [0.27, -0.3], [0.13, -0.1], [0.09, 0.42], [-0.09, 0.42], [-0.13, -0.1], [-0.27, -0.3], [-0.3, -0.44]];
      m.patch('barrier', 1, 7, (u, v) => { const [px, py] = prof[Math.round(v * 7)], d = (u * 2 - 1) * b.hz, yy = py * cp - d * sp, zz = py * sp + d * cp; return [b.x + px * c + zz * s, b.y + yy, b.z - px * s + zz * c]; }, (u, v) => { const k = Math.round(v * 7); return [u, k < 4 ? k / 3.2 : (7 - k) / 3.2]; }, { flip: true });
    } else if (b.kind === 'guard') m.box('cwall', b.x, b.y, b.z, b.hx, b.hy, b.hz, b.yaw, { pitch: b.pitch, m: 4, faces: 'lrt' });
    else if (b.kind === 'pillar') { const low = b.y < 0; if (b.hx > 0.3) m.box('hazard', b.x, b.y, b.z, b.hx, b.hy, b.hz, 0, { m: low ? 3.9 : 6, faces: 'fblr', group: low ? 'garage' : 'base', cell: 2 }); }
    else if (b.kind === 'container') m.box('container', b.x, b.y, b.z, b.hx, b.hy, b.hz, b.yaw, { m: 2.6, tint: TINT[b.tint], cell: 3 });
    else if (b.kind === 'planter') { m.box('concrete', b.x, b.y, b.z, b.hx, b.hy, b.hz, b.yaw, { m: 3 }); m.box('grass', b.x, 0.85, b.z, b.hx - 0.25, 0.2, b.hz - 0.25, 0, { m: 3 }); }
  }
  for (const l of lamps) {
    const low = l.type === 'tube', o: PatchOpt = { group: low ? 'garage' : 'base' }, X = l.x, Z = l.z, Y = l.y;
    if (low) { m.box(l.power > 0.3 ? 'glowstrip' : 'metal', X, Y + l.h - 0.05, Z, 1.2, 0.05, 0.09, 0, { ...o, faces: 'fblrd' }); continue; }
    if (l.type === 'flood') { beam(m, [X, 0, Z], [X, l.h, Z], 0.45, 'metal', o, 6, 0.3); m.box('metal', X, l.h + 0.8, Z, 2.6, 1.3, 0.3, Math.atan2(l.ax, l.az), { faces: 'fblrtd' }); const f = new Frame(m, X, l.h - 0.5, Z, Math.atan2(l.ax, l.az)); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) f.rect('glowstrip', [-2.3 + i * 1.2, 0.2 + j * 1.3, 0.34], [-1.4 + i * 1.2, 0.2 + j * 1.3, 0.34], [-2.3 + i * 1.2, 1.1 + j * 1.3, 0.34], 0.1, 0.1); continue; }
    if (l.type === 'retro') { m.lathe('rubber', X, Y, Z, [[0.18, 0], [0.09, 0.6], [0.06, l.h - 0.4], [0.2, l.h - 0.3]], 6, 1, 3); m.lathe('glowwarm', X, Y + l.h - 0.3, Z, [[0.14, 0], [0.24, 0.35], [0.12, 0.5]], 6, 1, 3); m.lathe('rubber', X, Y + l.h + 0.2, Z, [[0.3, 0], [0.02, 0.25]], 6, 1, 3); continue; }
    beam(m, [X, Y, Z], [X, Y + l.h - 0.2, Z], 0.11, 'metal', o, 5, 0.07); beam(m, [X, Y + l.h - 0.3, Z], [X + l.ax * 1.5, Y + l.h + 0.12, Z + l.az * 1.5], 0.05, 'metal', o, 4); m.box(l.type === 'sodium' ? 'glowwarm' : 'glowstrip', X + l.ax * 1.7, Y + l.h + 0.08, Z + l.az * 1.7, 0.17, 0.07, 0.42, Math.atan2(l.ax, l.az), { faces: 'fblrd' });
  }
  for (const p of props) {
    const f = new Frame(m, p.x, p.y, p.z, p.yaw), D = det;
    if (p.kind === 'bench') { f.box('wood', 0, 0.45, 0, 0.9, 0.04, 0.24, { ...D, faces: 'fblrtd' }); f.box('wood', 0, 0.8, -0.26, 0.9, 0.18, 0.03, D); for (const s of [-1, 1]) f.box('rubber', s * 0.7, 0.21, 0, 0.05, 0.21, 0.22, D); }
    else if (p.kind === 'bin') { m.lathe('metal', p.x, p.y, p.z, [[0.22, 0], [0.27, 0.8], [0.05, 0.85]], 7, 1, 2, D); }
    else if (p.kind === 'pallet') for (let i = 0; i < 1 + (Math.round(p.x) % 4); i++) f.box('wood', 0, 0.09 + i * 0.17, 0, 0.6, 0.07, 0.5, { ...D, m: 1.4 });
    else if (p.kind === 'dumpster') f.box('container', 0, 0.75, 0, 1.1, 0.75, 0.7, { ...D, m: 2, tint: TINT[3] });
    else if (p.kind === 'tyres') for (let i = 0; i < 3; i++) m.lathe('rubber', p.x, i * 0.24, p.z, [[0.3, 0.02], [0.42, 0.04], [0.42, 0.2], [0.3, 0.23]], 9, 2, 1, D);
    else if (p.kind === 'chevron') { f.rect('chevron', [p.s > 0 ? -0.9 : 0.9, 0.95, p.s > 0 ? 0.06 : 0.06], [p.s > 0 ? 0.9 : -0.9, 0.95, 0.06], [p.s > 0 ? -0.9 : 0.9, 1.75, 0.06], 1, 1, p.s > 0 ? {} : { flip: true }); f.box('metal', 0, 0.7, 0, 0.05, 0.7, 0.04, {}); }
  }
  for (const g of garageSpots) { const low = g.y < -1, f = new Frame(m, g.x, g.y, g.z, g.yaw), o = { group: low ? ('garage' as const) : ('base' as const), m: 2 }; for (const s of [-1, 1]) f.box('hazard', s * GANTRY, 1.95, 0, 0.2, 1.95, 0.2, o); f.box('metal', 0, 3.6, 0, GANTRY, 0.32, 0.14, { ...o, faces: 'fblrtd' });
    for (const s of [-1, 1]) { const h = new Frame(m, g.x, g.y, g.z, g.yaw + (s < 0 ? Math.PI : 0)); h.rect('signsA', [-1.28, 3.28, 0.16], [1.28, 3.28, 0.16], [-1.28, 3.92, 0.16], 1, 0.25, { v0: 0.25, group: o.group }); h.rect('glowwarm', [-GANTRY + 0.3, 3.24, 0.16], [GANTRY - 0.3, 3.24, 0.16], [-GANTRY + 0.3, 3.28, 0.16], 1, 0.05, { group: o.group }); } }
}
export function buildCity(m: Mesher) { for (const b of buildings) building(m, b); church(m); stadium(m); tower(m); fountain(m); furniture(m); }
