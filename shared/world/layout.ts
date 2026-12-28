import { lerp, rng } from '../math.ts';
import { groundY, PIT, WORLD } from './terrain.ts';
import { roadDist, ROADS, type Road } from './roads.ts';

export type BoxKind = 'building' | 'barrier' | 'guard' | 'wall' | 'slab' | 'pillar' | 'container' | 'church' | 'stadium' | 'ramp' | 'planter' | 'prop' | 'bound';
export interface StaticBox { kind: BoxKind; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number; pitch: number; tint: number }
export interface StaticCyl { x: number; y: number; z: number; r: number; hh: number; kind: 'tree' | 'tower' | 'fountain' | 'column' }
export type BuildingStyle = 'eclectic' | 'panel' | 'warehouse' | 'villa' | 'shop';
export interface Building { style: BuildingStyle; x: number; z: number; y: number; w: number; d: number; h: number; yaw: number; seed: number; sign: number }
export interface Tree { x: number; y: number; z: number; s: number; kind: 0 | 1 | 2; rot: number }
export interface Lamp { x: number; y: number; z: number; h: number; /** direction the arm reaches */ ax: number; az: number; type: 'sodium' | 'white' | 'retro' | 'tube' | 'flood'; power: number }
export interface Lot { x: number; z: number; hw: number; hd: number; yaw: number; surface: 'paving' | 'concrete' | 'asphalt' | 'gravel'; bays?: 'x' | 'z' }
export interface Spot { x: number; y: number; z: number; yaw: number }
export interface Prop { kind: 'bench' | 'bin' | 'bollard' | 'cone' | 'pallet' | 'sign' | 'chevron' | 'dumpster' | 'bush' | 'tyres' | 'planter' | 'kiosk'; x: number; y: number; z: number; yaw: number; s: number }

export const boxes: StaticBox[] = [];
export const cyls: StaticCyl[] = [];
export const buildings: Building[] = [];
export const trees: Tree[] = [];
export const lamps: Lamp[] = [];
export const props: Prop[] = [];
export const spawns: Spot[] = [];

export const CHURCH = { x: 0, z: -82, hw: 19, hd: 21 };
export const FOUNTAIN = { x: 0, z: 14, r: 6.5 };
export const STADIUM = { x: 0, z: -390, rx: 76, rz: 48, h: 17 };
export const TOWER = { x: -140, z: -254, r: 7.5, h: 36 };

export const lots: Lot[] = [
  { x: 0, z: 0, hw: 77, hd: 62, yaw: 0, surface: 'paving' },
  { x: 0, z: -84, hw: 77, hd: 24, yaw: 0, surface: 'paving' },
  { x: 0, z: -390, hw: 112, hd: 72, yaw: 0, surface: 'asphalt' },
  { x: -140, z: -252, hw: 34, hd: 30, yaw: 0, surface: 'gravel' },
  { x: 262, z: -262, hw: 26, hd: 20, yaw: 0, surface: 'gravel' },
  { x: 318, z: 356, hw: 118, hd: 84, yaw: 0, surface: 'concrete' },
  { x: -204, z: 126, hw: 66, hd: 40, yaw: 0, surface: 'concrete' },
  { x: 150, z: 130, hw: 26, hd: 34, yaw: 0, surface: 'asphalt', bays: 'z' },
  { x: -46, z: 244, hw: 24, hd: 22, yaw: 0, surface: 'asphalt', bays: 'x' },
];
/** Tuning shops: roll in and press the garage key. */
export const garageSpots: Spot[] = [
  { x: 62, y: 0, z: -34, yaw: 0 }, { x: 240, y: 0, z: 292, yaw: 0 }, { x: -160, y: -PIT.level, z: 126, yaw: 0 }, { x: -96, y: 0, z: -390, yaw: 0 },
];

const box = (kind: BoxKind, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0, tint = 0) => boxes.push({ kind, x, y, z, hx, hy, hz, yaw, pitch, tint });
/** Half width of the lit gantry over each tuning shop entrance. */
export const GANTRY = 3.9;
for (const g of garageSpots) for (const s of [-1, 1]) box('pillar', g.x + s * GANTRY, g.y + 1.95, g.z, 0.2, 1.95, 0.2);
const inLot = (x: number, z: number, m = 0) => lots.some((l) => Math.abs(x - l.x) < l.hw + m && Math.abs(z - l.z) < l.hd + m);

// --- Kossuth Square -------------------------------------------------------------------------
box('church', CHURCH.x, 9, CHURCH.z, CHURCH.hw, 9, CHURCH.hd);
box('church', CHURCH.x - 15, 16, CHURCH.z + CHURCH.hd - 3, 5, 16, 5);
box('church', CHURCH.x + 15, 16, CHURCH.z + CHURCH.hd - 3, 5, 16, 5);
cyls.push({ x: FOUNTAIN.x, y: 0.5, z: FOUNTAIN.z, r: FOUNTAIN.r, hh: 0.5, kind: 'fountain' });
for (const sx of [-1, 1]) for (let i = 0; i < 8; i++) spawns.push({ x: sx * 34, y: 0, z: -22 + i * 9, yaw: -sx * Math.PI / 2 });
for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) {
  lamps.push({ x: sx * 24, y: 0, z: -26 + i * 18, h: 4.6, ax: 0, az: 0, type: 'retro', power: 0.8 });
  if (i < 4) props.push({ kind: 'bench', x: sx * 21, y: 0, z: -17 + i * 18, yaw: sx * Math.PI / 2, s: 1 });
}
for (const sx of [-1, 1]) for (const z of [-44, 50]) {
  box('planter', sx * 48, 0.35, z, 9, 0.35, 1.6);
  for (let i = -2; i <= 2; i++) trees.push({ x: sx * 48 + i * 3.8, y: 0.6, z, s: 0.62, kind: 1, rot: i });
}

// --- Stadium --------------------------------------------------------------------------------
for (let i = 0; i < 28; i++) {
  const a = (i / 28) * Math.PI * 2, r = 0.93;
  const x = STADIUM.x + Math.cos(a) * STADIUM.rx * r, z = STADIUM.z + Math.sin(a) * STADIUM.rz * r;
  const tx = -Math.sin(a) * STADIUM.rx, tz = Math.cos(a) * STADIUM.rz, l = Math.hypot(tx, tz);
  box('stadium', x, STADIUM.h / 2, z, 4, STADIUM.h / 2, (l * Math.PI) / 28 + 0.8, Math.atan2(tx / l, tz / l));
}
for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) lamps.push({ x: sx * 82, y: 0, z: -390 + sz * 54, h: 22, ax: -sx * 0.6, az: -sz * 0.4, type: 'flood', power: 3.2 });
for (let i = 0; i < 18; i++) {
  const a = (i / 18) * Math.PI * 2 + 0.1, x = Math.cos(a) * 95, z = -390 + Math.sin(a) * 62;
  if (roadDist(x, z) > 3) lamps.push({ x, y: 0, z, h: 9, ax: Math.cos(a), az: Math.sin(a), type: 'white', power: 1 });
}

// --- Water tower and forest lots --------------------------------------------------------------
cyls.push({ x: TOWER.x, y: TOWER.h / 2 + groundY(TOWER.x, TOWER.z), z: TOWER.z, r: 5, hh: TOWER.h / 2, kind: 'tower' });
for (const [x, z] of [[-166, -236], [-114, -236], [-166, -276], [-114, -276], [244, -248], [280, -276]]) lamps.push({ x, y: groundY(x, z), z, h: 5, ax: 0, az: 0, type: 'retro', power: 0.9 });

// --- Industrial zone ----------------------------------------------------------------------------
const ware = (x: number, z: number, w: number, d: number, h: number, yaw: number, seed: number) => {
  buildings.push({ style: 'warehouse', x, z, y: 0, w, d, h, yaw, seed, sign: seed % 5 });
  box('building', x, h / 2, z, w / 2, h / 2, d / 2, yaw);
};
ware(240, 278, 44, 14, 8, 0, 1); ware(300, 280, 50, 16, 10, 0, 2); ware(424, 330, 60, 18, 11, -Math.PI / 2, 3);
ware(420, 402, 56, 20, 9, -Math.PI / 2, 4); ware(250, 432, 70, 18, 10, Math.PI, 5); ware(340, 432, 80, 18, 12, Math.PI, 6);
for (const [x, z, yaw, n] of [[290, 340, 0, 2], [290, 372, 0, 1], [345, 340, 0.5, 1], [360, 384, 0, 2], [230, 392, 1.57, 2], [318, 400, 1.2, 1], [396, 440, 0, 1]] as const)
  for (let k = 0; k < n; k++) box('container', x, 1.3 + k * 2.6, z, 1.22, 1.3, 3.05, yaw + k * 0.04, 0, (x * 7 + k * 3) % 6);
for (const [x, z] of [[222, 310], [262, 310], [330, 312], [380, 316], [222, 410], [280, 410], [340, 408], [396, 372], [310, 358]]) lamps.push({ x, y: 0, z, h: 11, ax: 0, az: z > 360 ? -1 : 1, type: 'white', power: 1.3 });
for (let i = 0; i < 12; i++) props.push({ kind: i % 3 ? 'pallet' : 'dumpster', x: 218 + i * 15, y: 0, z: 294 + (i % 2) * 2, yaw: i * 0.7, s: 1 });
for (let i = 0; i < 10; i++) props.push({ kind: 'tyres', x: 300 + Math.cos(i) * 34, y: 0, z: 362 + Math.sin(i * 1.7) * 26, yaw: i, s: 1 });

// --- Underground garage ------------------------------------------------------------------------
/** Openings in the slab above each level: [x0, x1, z0, z1]; the ramp descends towards `dir` along x. */
export const RAMPS = [
  { x0: -252, x1: -214, z0: 98, z1: 107, top: 0, dir: 1 },
  { x0: -196, x1: -158, z0: 145, z1: 154, top: -PIT.level, dir: -1 },
];
export const LEVELS = [0, -PIT.level]; // slab tops; the lowest floor is the pit bottom itself
{
  const { x0, x1, z0, z1, level } = PIT, T = 0.35, m = 4.5;
  RAMPS.forEach((r, i) => {
    const e = i === 0 ? m : 0, X0 = x0 - e, X1 = x1 + e, Z0 = z0 - e, Z1 = z1 + e, y = r.top - T / 2;
    const slab = (a: number, b: number, c: number, d: number) => box('slab', (a + b) / 2, y, (c + d) / 2, (b - a) / 2, T / 2, (d - c) / 2);
    slab(X0, r.x0, Z0, Z1); slab(r.x1, X1, Z0, Z1); slab(r.x0, r.x1, Z0, r.z0); slab(r.x0, r.x1, r.z1, Z1);
    const len = r.x1 - r.x0, ang = Math.atan2(level, len);
    box('ramp', (r.x0 + r.x1) / 2, r.top - level / 2 - (T / 2) / Math.cos(ang), (r.z0 + r.z1) / 2, (r.z1 - r.z0) / 2, T / 2, Math.hypot(len, level) / 2 + 0.15, (Math.PI / 2) * r.dir, ang);
    for (const z of [r.z0 - 0.15, r.z1 + 0.15]) box('guard', (r.x0 + r.x1) / 2, r.top + 0.45, z, 0.15, 0.45, len / 2, Math.PI / 2);
    const back = r.dir > 0 ? r.x1 : r.x0;
    box('guard', back, r.top + 0.45, (r.z0 + r.z1) / 2, 0.15, 0.45, (r.z1 - r.z0) / 2);
  });
  const H = level * 2, cy = -H / 2 - 0.2;
  box('wall', x0 + 0.2, cy, (z0 + z1) / 2, 0.4, H / 2, (z1 - z0) / 2); box('wall', x1 - 0.2, cy, (z0 + z1) / 2, 0.4, H / 2, (z1 - z0) / 2);
  box('wall', (x0 + x1) / 2, cy, z0 + 0.2, (x1 - x0) / 2, H / 2, 0.4); box('wall', (x0 + x1) / 2, cy, z1 - 0.2, (x1 - x0) / 2, H / 2, 0.4);
  for (let x = x0 + 15; x < x1 - 5; x += 15) for (let z = z0 + 17; z < z1 - 5; z += 17) for (let l = 0; l < 2; l++) {
    const y = -level * (l + 0.5) - 0.2;
    if (RAMPS.some((r) => x > r.x0 - 1.5 && x < r.x1 + 1.5 && z > r.z0 - 1.2 && z < r.z1 + 1.2)) continue;
    box('pillar', x, y, z, 0.45, level / 2 - 0.18, 0.45);
  }
  for (let l = 0; l < 2; l++) for (let x = x0 + 8; x < x1; x += 15) for (let z = z0 + 9; z < z1; z += 17)
    lamps.push({ x, y: -level * (l + 1), z, h: level - 0.5, ax: 1, az: 0, type: 'tube', power: (Math.round(x * 7 + z * 3 + l) % 9 === 0) ? 0.15 : 0.75 });
  for (const [x, z] of [[-262, 90], [-146, 90], [-262, 162], [-146, 162], [-204, 130]]) lamps.push({ x, y: 0, z, h: 9, ax: x < -204 ? 1 : -1, az: 0, type: 'white', power: 1.1 });
}

// --- Flyover guards, retaining walls and pillars ------------------------------------------------
export const flyover = ROADS.find((r) => r.kind === 'bridge')!;
for (let i = 0; i < flyover.samples.length - 1; i++) {
  const a = flyover.samples[i], b = flyover.samples[i + 1], lift = (a.lift + b.lift) / 2;
  if (lift < 0.12) continue;
  const len = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), pitch = -Math.atan2(b.y - a.y, len);
  for (const s of [-1, 1]) {
    const nx = a.tz * s, nz = -a.tx * s, x = (a.x + b.x) / 2 + nx * (flyover.w / 2 + 0.1), z = (a.z + b.z) / 2 + nz * (flyover.w / 2 + 0.1);
    if (roadDist(x, z, flyover, true) < 0.4 && lift < 1) continue;
    if (lift < 4.4) box('guard', x, (lift + 0.8) / 2, z, 0.25, (lift + 0.8) / 2, len / 2 + 0.05, yaw);
    else box('guard', x, lift + 0.2, z, 0.25, 0.65, len / 2 + 0.05, yaw, pitch);
  }
}
for (const x of [-92, -48, -18, 18, 48, 92]) for (const s of [-1, 1]) box('pillar', x, 3, 190 + s * 4, 0.8, 3, 0.8);

// --- Drift barriers: the outside of every fast corner -------------------------------------------
function barriers(road: Road) {
  const m = road.samples.length, on: [boolean, boolean][] = road.samples.map(() => [false, false]);
  const thr = road.kind === 'forest' ? 1 / 75 : 1 / 110;
  road.samples.forEach((q, i) => {
    if (Math.abs(q.curv) < thr) return;
    const side = q.curv > 0 ? 0 : 1; // outside of the bend
    for (let k = -3; k <= 3; k++) { const j = road.closed ? (i + k + m) % m : i + k; if (on[j]) on[j][side] = true; }
  });
  if (road.kind === 'loop') on.forEach((o, i) => { if (Math.floor(i / 14) % 3 !== 0) o[1] = true; });
  for (let i = 0; i < m - (road.closed ? 0 : 1); i++) for (const side of [0, 1]) {
    if (!on[i][side]) continue;
    const a = road.samples[i], b = road.samples[(i + 1) % m], s = side ? 1 : -1, off = road.w / 2 + 0.6;
    const ax = a.x + a.tz * s * off, az = a.z - a.tx * s * off, bx = b.x + b.tz * s * off, bz = b.z - b.tx * s * off;
    const x = (ax + bx) / 2, z = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az);
    if (roadDist(x, z, road) < 2.2 || (road.kind !== 'loop' && inLot(x, z, 1))) continue;
    const ya = groundY(ax, az), yb = groundY(bx, bz);
    box('barrier', x, (ya + yb) / 2 + 0.42, z, 0.24, 0.42, len / 2 + 0.03, Math.atan2(bx - ax, bz - az), -Math.atan2(yb - ya, len), i % 2);
    if (i % 5 === 0 && Math.abs(a.curv) > 1 / 60) props.push({ kind: 'chevron', x: x + a.tz * s * 1.1, y: groundY(x, z), z: z - a.tx * s * 1.1, yaw: Math.atan2(-a.tz * s, a.tx * s), s: a.curv > 0 ? 1 : -1 });
  }
}
for (const r of ROADS) if (r.kind !== 'bridge' && !r.id.startsWith('garage')) barriers(r);

// --- Street lamps along roads ---------------------------------------------------------------------
const LAMP_GAP: Record<string, number> = { city: 7, avenue: 7, forest: 11, loop: 8, industrial: 8, bridge: 8 };
for (const road of ROADS) {
  const gap = LAMP_GAP[road.kind];
  for (let i = 3; i < road.samples.length - 2; i += gap) {
    const q = road.samples[i], s = Math.floor(i / gap) % 2 ? 1 : -1, off = road.w / 2 + (road.kind === 'bridge' ? 0.5 : 2);
    const x = q.x + q.tz * s * off, z = q.z - q.tx * s * off;
    if (roadDist(x, z, road, true) < 1.4 || (road.kind !== 'loop' && road.kind !== 'bridge' && road.id !== 'ring' && inLot(x, z, 0.5))) continue;
    if (road.kind === 'loop' && roadDist(x, z) < 1.2) continue;
    lamps.push({ x, z, y: road.kind === 'bridge' ? q.y : groundY(x, z), h: road.kind === 'forest' ? 7 : 8.5, ax: -q.tz * s, az: q.tx * s, type: road.kind === 'loop' || road.kind === 'industrial' ? 'white' : 'sodium', power: road.kind === 'forest' ? 0.85 : 1 });
  }
}

// --- Buildings: walk both sides of the city roads and claim free frontage ----------------------------
const claimed: { x: number; z: number; r: number }[] = [];
function clear(x: number, z: number, w: number, d: number, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const u = (i / 4 - 0.5) * (w + 3), v = (j / 4 - 0.5) * (d + 3), px = x + u * c + v * s, pz = z - u * s + v * c;
    if (roadDist(px, pz) < 3.2 || inLot(px, pz, 2) || Math.max(Math.abs(px), Math.abs(pz)) > WORLD - 14) return false;
  }
  return !claimed.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + Math.min(w, d) * 0.55 + Math.abs(w - d) * 0.22);
}
for (const id of ['ring', 'piac', 'east', 'west', 'south', 'flyover', 'north']) {
  const road = ROADS.find((r) => r.id === id)!, rand = rng(id.length * 977 + id.charCodeAt(0));
  for (const s of [-1, 1]) for (let i = 2; i < road.samples.length - 2; i++) {
    const q = road.samples[i];
    if (q.z < -150 || (id === 'flyover' && q.lift > 0.1)) continue;
    const core = Math.hypot(q.x, q.z) < 170, r = rand();
    const style: BuildingStyle = id === 'south' ? 'warehouse' : core ? (r < 0.75 ? 'eclectic' : 'shop') : q.x < -120 ? (r < 0.6 ? 'panel' : r < 0.8 ? 'shop' : 'villa') : r < 0.35 ? 'panel' : r < 0.7 ? 'eclectic' : 'villa';
    const [w, d, h] = style === 'panel' ? [lerp(30, 46, rand()), 13, 3 * Math.round(lerp(6, 11, rand()))] : style === 'warehouse' ? [lerp(24, 40, rand()), 18, lerp(7, 11, rand())]
      : style === 'shop' ? [lerp(14, 22, rand()), 12, 4.4] : style === 'villa' ? [12, 11, 6.4] : [lerp(17, 30, rand()), 14, 3.7 * Math.round(lerp(2, 4, rand()))];
    const off = road.w / 2 + (style === 'panel' ? 13 : style === 'villa' ? 9 : 6) + d / 2;
    const x = q.x + q.tz * s * off, z = q.z - q.tx * s * off, yaw = Math.atan2(-q.tz * s, q.tx * s);
    if (!clear(x, z, w, d, yaw)) continue;
    claimed.push({ x, z, r: Math.min(w, d) * 0.55 + Math.abs(w - d) * 0.22 });
    buildings.push({ style, x, z, y: groundY(x, z), w, d, h, yaw, seed: Math.floor(rand() * 1e6), sign: rand() < (style === 'shop' ? 1 : 0.35) ? Math.floor(rand() * 8) : -1 });
    box('building', x, groundY(x, z) + h / 2, z, w / 2, h / 2, d / 2, yaw);
    i += Math.max(2, Math.floor(w / 4) - 1);
  }
}
// Second row of apartment blocks behind the west side, for skyline depth.
{
  const rand = rng(4242);
  for (let k = 0; k < 420; k++) {
    const x = lerp(-500, 500, rand()), z = lerp(-70, 500, rand()), w = lerp(28, 48, rand()), yaw = rand() < 0.5 ? 0 : Math.PI / 2, h = 3 * Math.round(lerp(5, 11, rand()));
    if (roadDist(x, z) < 24 || !clear(x, z, w + 8, 22, yaw)) continue;
    claimed.push({ x, z, r: 20 });
    buildings.push({ style: 'panel', x, z, y: 0, w, d: 13, h, yaw, seed: k, sign: -1 });
    box('building', x, h / 2, z, w / 2, h / 2, 6.5, yaw);
  }
}

// --- Vegetation ------------------------------------------------------------------------------------
{
  const rand = rng(77);
  const free = (x: number, z: number, m: number) => roadDist(x, z) > m && !inLot(x, z, 1.5) && !claimed.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 5);
  for (let gx = -WORLD + 8; gx < WORLD - 8; gx += 8.5) for (let gz = -WORLD + 8; gz < WORLD - 8; gz += 8.5) {
    const x = gx + rand() * 7, z = gz + rand() * 7, forest = z < -128, chance = rand();
    const edge = Math.max(Math.abs(x), Math.abs(z)) > 440;
    if (chance > (forest ? 0.86 : edge ? 0.7 : 0.1) || !free(x, z, forest ? 3.4 : 5)) continue;
    trees.push({ x, y: groundY(x, z), z, s: lerp(0.8, 1.35, rand()), kind: (forest ? (rand() < 0.35 ? 2 : 0) : rand() < 0.7 ? 1 : 0) as 0 | 1 | 2, rot: rand() * 6.28 });
    if (forest && rand() < 0.3) props.push({ kind: 'bush', x: x + 2, y: groundY(x + 2, z), z, yaw: rand() * 6, s: lerp(0.7, 1.3, rand()) });
  }
  for (const road of ROADS) if (road.kind === 'city' || road.kind === 'avenue') for (let i = 1; i < road.samples.length; i += 4) for (const s of [-1, 1]) {
    const q = road.samples[i], off = road.w / 2 + 4, x = q.x + q.tz * s * off, z = q.z - q.tx * s * off;
    if (q.z < -128 || !free(x, z, 3) || lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 3)) continue;
    trees.push({ x, y: 0, z, s: lerp(0.65, 0.85, rand()), kind: 1, rot: rand() * 6 });
    if (rand() < 0.2) props.push({ kind: 'bin', x: x + 1.4, y: 0, z, yaw: 0, s: 1 });
  }
}
for (const t of trees) cyls.push({ x: t.x, y: t.y + 2, z: t.z, r: 0.24 * t.s, hh: 2, kind: 'tree' });

// --- World edge --------------------------------------------------------------------------------------
for (const [x, z, hx, hz] of [[0, -WORLD + 2, WORLD, 1], [0, WORLD - 2, WORLD, 1], [-WORLD + 2, 0, 1, WORLD], [WORLD - 2, 0, 1, WORLD]]) box('bound', x, 10, z, hx, 30, hz);

/** Named zones for the HUD, ambience and reverb. */
export function zoneAt(x: number, y: number, z: number): { name: string; id: 'garage' | 'plaza' | 'stadium' | 'forest' | 'industrial' | 'city' } {
  if (y < -1 && x > PIT.x0 - 2 && x < PIT.x1 + 2 && z > PIT.z0 - 2 && z < PIT.z1 + 2) return { name: 'MÉLYGARÁZS', id: 'garage' };
  if (Math.abs(x) < 80 && z > -108 && z < 64) return { name: 'KOSSUTH TÉR', id: 'plaza' };
  if (Math.hypot(x / 165, (z + 392) / 105) < 1) return { name: 'STADIUM LOOP', id: 'stadium' };
  if (z < -128) return { name: 'NAGYERDŐ', id: 'forest' };
  if (x > 10 && z > 262) return { name: 'IPARI PARK', id: 'industrial' };
  return { name: 'BELVÁROS', id: 'city' };
}
