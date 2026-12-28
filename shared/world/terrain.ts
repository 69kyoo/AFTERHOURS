import { smoothstep } from '../math.ts';

/** World is a 1024 m square centred on Kossuth Square. +x east, +z south, y up. */
export const WORLD = 512;
export const CELL = 4;
export const GRID = (WORLD * 2) / CELL;
/** Underground garage pit (must sit on grid lines). */
export const PIT = { x0: -264, x1: -144, z0: 92, z1: 160, level: 4.4, floors: 2 };
export const PIT_Y = -PIT.level * PIT.floors;

const inPit = (x: number, z: number) => x >= PIT.x0 && x <= PIT.x1 && z >= PIT.z0 && z <= PIT.z1;

/** Rolling hills in the forest, dead flat in the city, stadium and industrial zone. */
function hills(x: number, z: number) {
  const north = smoothstep(-135, -230, z);
  if (north === 0) return 0;
  const e = Math.hypot(x / 190, (z + 390) / 135);
  const mask = north * smoothstep(0.98, 1.5, e) * smoothstep(505, 430, Math.max(Math.abs(x), Math.abs(z)));
  return mask * (5 * Math.sin(x * 0.021 + 0.6) * Math.cos(z * 0.024) + 3 * Math.sin(x * 0.043 + z * 0.031) + 3.2);
}

const heights = new Float32Array((GRID + 1) * (GRID + 1));
for (let iz = 0; iz <= GRID; iz++)
  for (let ix = 0; ix <= GRID; ix++) {
    const x = ix * CELL - WORLD, z = iz * CELL - WORLD;
    heights[iz * (GRID + 1) + ix] = inPit(x, z) ? PIT_Y : hills(x, z);
  }
export const gridHeight = (ix: number, iz: number) => heights[iz * (GRID + 1) + ix];

/** Column-major copy in the layout Rapier's heightfield wants (rows along z, columns along x). */
export function rapierHeights() {
  const out = new Float32Array(heights.length);
  for (let ix = 0; ix <= GRID; ix++) for (let iz = 0; iz <= GRID; iz++) out[ix * (GRID + 1) + iz] = gridHeight(ix, iz);
  return out;
}

/** Surface height, ignoring the pit (its opening is covered by the garage deck at y = 0). */
export function groundY(x: number, z: number) {
  if (x > PIT.x0 - 5 && x < PIT.x1 + 5 && z > PIT.z0 - 5 && z < PIT.z1 + 5) return 0;
  const fx = Math.min(GRID - 0.001, Math.max(0, (x + WORLD) / CELL)), fz = Math.min(GRID - 0.001, Math.max(0, (z + WORLD) / CELL));
  const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
  const a = gridHeight(ix, iz), b = gridHeight(ix + 1, iz), c = gridHeight(ix, iz + 1), d = gridHeight(ix + 1, iz + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
