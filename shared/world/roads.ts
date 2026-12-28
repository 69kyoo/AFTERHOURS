import { groundY } from './terrain.ts';

export type RoadKind = 'city' | 'avenue' | 'forest' | 'loop' | 'industrial' | 'bridge';
interface RoadDef { id: string; kind: RoadKind; w: number; closed?: boolean; pts: [x: number, z: number, lift?: number][] }
export interface RoadSample { x: number; y: number; z: number; /** unit tangent */ tx: number; tz: number; s: number; curv: number; lift: number }
export interface Road { id: string; kind: RoadKind; w: number; closed: boolean; length: number; samples: RoadSample[] }

const DEFS: RoadDef[] = [
  { id: 'ring', kind: 'city', w: 17, closed: true, pts: [[-60, 72], [0, 72], [60, 72], [82, 62], [87, 38], [87, -20], [87, -85], [80, -108], [58, -116], [0, -116], [-58, -116], [-80, -108], [-87, -85], [-87, -20], [-87, 38], [-82, 62]] },
  { id: 'piac', kind: 'avenue', w: 21, pts: [[0, 72], [0, 130], [0, 190], [0, 250], [0, 306]] },
  { id: 'north', kind: 'avenue', w: 15, pts: [[0, -116], [-10, -165], [18, -212], [22, -258], [0, -300], [0, -308]] },
  { id: 'stadium', kind: 'loop', w: 19, closed: true, pts: [[0, -306], [48, -303], [92, -318], [128, -350], [146, -392], [128, -436], [84, -458], [42, -466], [0, -482], [-46, -474], [-88, -462], [-130, -438], [-146, -394], [-122, -356], [-86, -334], [-48, -306]] },
  { id: 'forestW', kind: 'forest', w: 12, pts: [[-146, -394], [-205, -424], [-272, -424], [-318, -384], [-292, -330], [-318, -280], [-388, -236], [-408, -176], [-352, -128], [-282, -146], [-222, -122], [-160, -62], [-87, -38]] },
  { id: 'forestE', kind: 'forest', w: 13, pts: [[146, -392], [212, -430], [300, -436], [384, -398], [408, -330], [350, -282], [362, -222], [412, -172], [372, -108], [292, -112], [222, -92], [160, -46], [87, -30]] },
  { id: 'tower', kind: 'forest', w: 10, pts: [[20, -218], [-40, -238], [-96, -222], [-140, -224], [-200, -232], [-258, -268], [-300, -304]] },
  { id: 'east', kind: 'city', w: 16, pts: [[87, 28], [160, 26], [236, 32], [318, 52], [376, 98], [398, 150], [396, 200], [380, 246], [366, 282]] },
  { id: 'west', kind: 'city', w: 15, pts: [[-87, 24], [-150, 26], [-214, 36], [-284, 58], [-318, 112], [-324, 186], [-306, 252], [-246, 300], [-160, 316], [-80, 310], [0, 306]] },
  { id: 'south', kind: 'industrial', w: 17, pts: [[0, 306], [62, 318], [124, 340], [180, 350], [214, 350]] },
  { id: 'flyover', kind: 'bridge', w: 13, pts: [[-324, 190], [-276, 190, 0], [-226, 190, 0], [-170, 190, 2.6], [-120, 190, 5.6], [-80, 190, 6.4], [0, 190, 6.5], [80, 190, 6.4], [124, 190, 5.6], [176, 192, 2.6], [232, 195, 0], [290, 198, 0], [396, 200, 0]] },
  { id: 'garageN', kind: 'city', w: 10, pts: [[-204, 34], [-204, 62], [-204, 96]] },
  { id: 'garageS', kind: 'city', w: 10, pts: [[-280, 190], [-276, 166], [-262, 154], [-240, 150]] },
  { id: 'meadow', kind: 'forest', w: 10, pts: [[352, -270], [312, -268], [278, -262]] },
];

const STEP = 4;
function build(def: RoadDef): Road {
  const p = def.pts, n = p.length, closed = !!def.closed;
  const at = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const fine: [number, number, number][] = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      const f = (u: number, v: number, w: number, q: number) => 0.5 * (2 * v + (w - u) * t + (2 * u - 5 * v + 4 * w - q) * t2 + (3 * v - u - 3 * w + q) * t3);
      fine.push([f(a[0], b[0], c[0], d[0]), f(a[1], b[1], c[1], d[1]), Math.max(0, f(a[2] ?? 0, b[2] ?? 0, c[2] ?? 0, d[2] ?? 0))]);
    }
  }
  if (closed) fine.push(fine[0]);
  else { const e = p[n - 1]; fine.push([e[0], e[1], e[2] ?? 0]); }
  const cum = [0];
  for (let i = 1; i < fine.length; i++) cum.push(cum[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const length = cum[cum.length - 1], count = Math.round(length / STEP);
  const pts: [number, number, number][] = [];
  let j = 0;
  for (let i = 0; i <= count - (closed ? 1 : 0); i++) {
    const s = (i / count) * length;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    pts.push([0, 1, 2].map((k) => fine[j][k] + (fine[j + 1][k] - fine[j][k]) * t) as [number, number, number]);
  }
  const m = pts.length, get = (i: number) => (closed ? pts[(i + m) % m] : pts[Math.max(0, Math.min(m - 1, i))]);
  const samples = pts.map(([x, z, lift], i): RoadSample => {
    const a = get(i - 1), b = get(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { x, z, y: groundY(x, z) + lift, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, s: (i / count) * length, curv: 0, lift };
  });
  // Signed curvature (positive bends towards +normal, normal = (tz, -tx)), lightly smoothed.
  const g = (i: number) => (closed ? samples[(i + m) % m] : samples[Math.max(0, Math.min(m - 1, i))]);
  const raw = samples.map((_, i) => { const a = g(i - 2), b = g(i + 2); return (b.tx * a.tz - b.tz * a.tx) / (STEP * 4); });
  samples.forEach((q, i) => { q.curv = (raw[i] + (raw[(i + 1) % m] ?? raw[i]) + (raw[(i - 1 + m) % m] ?? raw[i])) / 3; });
  return { id: def.id, kind: def.kind, w: def.w, closed, length, samples };
}

export const ROADS: Road[] = DEFS.map(build);

/** Spatial hash of road samples so distance queries stay cheap during generation and at runtime. */
const HC = 24;
const hash = new Map<number, { road: Road; q: RoadSample }[]>();
const key = (cx: number, cz: number) => (cx + 64) * 256 + (cz + 64);
for (const road of ROADS) for (const q of road.samples) {
  const k = key(Math.floor(q.x / HC), Math.floor(q.z / HC));
  let l = hash.get(k); if (!l) hash.set(k, (l = []));
  l.push({ road, q });
}

/** Distance from a point to the nearest road edge (negative = on the road). 99 when nothing is near. */
export function roadDist(x: number, z: number, skip?: Road, groundOnly = false): number {
  let best = 99;
  const cx = Math.floor(x / HC), cz = Math.floor(z / HC);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const l = hash.get(key(cx + i, cz + j));
    if (l) for (const { road, q } of l) {
      if (road === skip || (groundOnly && q.lift > 3.5)) continue;
      const dx = x - q.x, dz = z - q.z;
      // Perpendicular distance to the local tangent, limited to this sample's own span.
      const along = Math.abs(dx * q.tx + dz * q.tz), side = Math.abs(dx * q.tz - dz * q.tx);
      const d = (along <= STEP ? side : Math.hypot(side, along - STEP)) - road.w / 2;
      if (d < best) best = d;
    }
  }
  return best;
}

export function nearestRoad(x: number, z: number) {
  let best: { road: Road; q: RoadSample } | null = null, bd = Infinity;
  for (const road of ROADS) for (const q of road.samples) {
    const d = (q.x - x) ** 2 + (q.z - z) ** 2;
    if (d < bd) { bd = d; best = { road, q }; }
  }
  return best!;
}
