import * as THREE from 'three';
import { smoothstep } from '@shared/math.ts';
import { boxes, buildings, CHURCH, FOUNTAIN, garageSpots, lamps, STADIUM, TOWER, trees } from '@shared/world/layout.ts';
import { WORLD } from '@shared/world/terrain.ts';
import { lampColor } from '../render/lit.ts';

/** Static light sources: every lamp plus neon signs, floodlights on landmarks and garage doorways. */
interface L { x: number; y: number; z: number; r: number; g: number; b: number; range: number; soft: number }
const lights: L[] = [];
for (const l of lamps) { const c = lampColor(l.type), k = l.power * (l.type === 'tube' ? 1.5 : l.type === 'flood' ? 1.6 : l.type === 'retro' ? 1.5 : 2.3), reach = l.type === 'sodium' || l.type === 'white' ? 1.7 : 0; lights.push({ x: l.x + l.ax * reach, y: l.y + l.h, z: l.z + l.az * reach, r: c.r * k, g: c.g * k, b: c.b * k, range: l.type === 'flood' ? 70 : l.type === 'tube' ? 15 : 32, soft: l.type === 'flood' ? 260 : l.type === 'tube' ? 9 : 46 }); }
const add = (x: number, y: number, z: number, hex: number, k: number, range: number, soft = 24) => { const c = new THREE.Color(hex); lights.push({ x, y, z, r: c.r * k, g: c.g * k, b: c.b * k, range, soft }); };
export const SIGN_COLORS = [0xffd23a, 0xff3a5e, 0x4fd8ff, 0xffb04a, 0xff9a2e, 0xffffff, 0xc86bff, 0x7dff9a];
for (const b of buildings) if (b.sign >= 0) add(b.x + Math.sin(b.yaw) * (b.d / 2 + 2.4), b.y + 3.6, b.z + Math.cos(b.yaw) * (b.d / 2 + 2.4), SIGN_COLORS[b.sign % 8], 0.85, 15, 14);
for (const g of garageSpots) add(g.x, g.y + 3, g.z, 0xff9a2e, 0.9, 13, 14);
for (const s of [-1, 1]) { add(CHURCH.x + s * 13, 1, CHURCH.z + CHURCH.hd + 7, 0xffc65a, 2.6, 46, 90); add(CHURCH.x + s * 27, 1, CHURCH.z, 0xffc65a, 2.0, 40, 80); }
add(CHURCH.x, 1, CHURCH.z - CHURCH.hd - 6, 0xffc65a, 1.4, 36, 70); add(FOUNTAIN.x, 1.6, FOUNTAIN.z, 0x35c8f0, 1.1, 18, 20); add(TOWER.x + 9, 2 + 0, TOWER.z + 9, 0xffb060, 2.0, 46, 110); add(TOWER.x - 9, 2, TOWER.z + 5, 0xffb060, 1.4, 46, 110);
for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; add(STADIUM.x + Math.cos(a) * (STADIUM.rx + 9), 1.5, STADIUM.z + Math.sin(a) * (STADIUM.rz + 9), 0xa9b8ff, 1.0, 34, 60); }

const HC = 32, grid = new Map<number, L[]>(), hk = (a: number, b: number) => (a + 100) * 1000 + b + 100;
for (const l of lights) for (let i = Math.floor((l.x - l.range) / HC); i <= Math.floor((l.x + l.range) / HC); i++) for (let j = Math.floor((l.z - l.range) / HC); j <= Math.floor((l.z + l.range) / HC); j++) { const k = hk(i, j); const g = grid.get(k); if (g) g.push(l); else grid.set(k, [l]); }

const out = [0, 0, 0] as [number, number, number];
/** Baked irradiance for a static vertex. Reused return array: copy before the next call. */
export function bakeVertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, wrap = 0.2): [number, number, number] {
  const under = y < -0.3; let r: number, g: number, b: number;
  if (under) { r = 0.10; g = 0.115; b = 0.125; } else { const s = ny * 0.5 + 0.5; r = 0.06 + s * 0.05; g = 0.045 + s * 0.045; b = 0.1 + s * 0.09; }
  const ls = grid.get(hk(Math.floor(x / HC), Math.floor(z / HC)));
  if (ls) for (const l of ls) {
    const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R = l.range; if (d2 > R * R || (under !== l.y < 0)) continue;
    if (under && Math.floor((-y + 0.15) / 4.4) !== Math.floor(-l.y / 4.4)) continue;
    const d = Math.sqrt(d2) || 1, nl = (nx * dx + ny * dy + nz * dz) / d, k = (Math.max(0, (nl + wrap) / (1 + wrap)) * l.soft) / (d2 + l.soft) * smoothstep(R, R * 0.55, d);
    r += l.r * k; g += l.g * k; b += l.b * k;
  }
  out[0] = r; out[1] = g; out[2] = b; return out;
}

/** World-space ground lightmap: 1 texel per metre with building shadows, tree shade and contact darkening. */
export function bakeGround(): THREE.DataTexture {
  const N = 1024, S = (WORLD * 2) / N, acc = new Float32Array(N * N * 3), solid = boxes.filter((b) => b.y > -0.5 && (b.kind === 'building' || b.kind === 'church' || b.kind === 'container' || b.kind === 'stadium'));
  for (let i = 0; i < N * N; i++) { acc[i * 3] = 0.085; acc[i * 3 + 1] = 0.066; acc[i * 3 + 2] = 0.15; }
  for (const l of lights) {
    if (l.y < 0) continue; const R = l.range, x0 = Math.max(0, Math.floor((l.x - R + WORLD) / S)), x1 = Math.min(N - 1, Math.ceil((l.x + R + WORLD) / S)), z0 = Math.max(0, Math.floor((l.z - R + WORLD) / S)), z1 = Math.min(N - 1, Math.ceil((l.z + R + WORLD) / S)), h = Math.max(1.4, Math.min(l.y, 12));
    const near = solid.filter((b) => Math.hypot(b.x - l.x, b.z - l.z) < R + Math.hypot(b.hx, b.hz) && b.hy * 2 > h * 0.5).map((b) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = l.x - b.x, dz = l.z - b.z; return { c, s, hx: b.hx, hz: b.hz, x: b.x, z: b.z, lx: dx * c - dz * s, lz: dx * s + dz * c }; }).filter((b) => Math.abs(b.lx) > b.hx || Math.abs(b.lz) > b.hz);
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const x = (ix + 0.5) * S - WORLD, z = (iz + 0.5) * S - WORLD, dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz + h * h; if (d2 > R * R) continue; const d = Math.sqrt(d2);
      let vis = 1; for (const b of near) { // slab test of the segment light -> texel in the box's frame
        const px = x - b.x, pz = z - b.z, tx = px * b.c - pz * b.s - b.lx, tz = px * b.s + pz * b.c - b.lz; const a1 = (-b.hx - b.lx) / tx, a2 = (b.hx - b.lx) / tx, c1 = (-b.hz - b.lz) / tz, c2 = (b.hz - b.lz) / tz, t0 = Math.max(Math.min(a1, a2), Math.min(c1, c2)), t1 = Math.min(Math.max(a1, a2), Math.max(c1, c2)); if (t0 < t1 && t0 > 0 && t0 < 1) { vis = 0.12; break; } }
      const k = ((((h / d) * 0.85 + 0.15) * l.soft) / (d2 + l.soft)) * smoothstep(R, R * 0.5, d) * vis * (l.y < 2 ? 0.28 : 1.0), i = (iz * N + ix) * 3; acc[i] += l.r * k; acc[i + 1] += l.g * k; acc[i + 2] += l.b * k;
    }
  }
  const shade = (x: number, z: number, rad: number, k: number) => { const cx = (x + WORLD) / S, cz = (z + WORLD) / S, r = rad / S; for (let iz = Math.max(0, Math.floor(cz - r)); iz <= Math.min(N - 1, cz + r); iz++) for (let ix = Math.max(0, Math.floor(cx - r)); ix <= Math.min(N - 1, cx + r); ix++) { const d = Math.hypot(ix + 0.5 - cx, iz + 0.5 - cz) / r; if (d < 1) { const f = 1 - k * (1 - d * d), i = (iz * N + ix) * 3; acc[i] *= f; acc[i + 1] *= f; acc[i + 2] *= f; } } };
  for (const t of trees) shade(t.x, t.z, 3 * t.s, 0.42);
  for (const b of solid) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), R = Math.hypot(b.hx, b.hz) + 3; for (let iz = Math.max(0, Math.floor((b.z - R + WORLD) / S)); iz <= Math.min(N - 1, (b.z + R + WORLD) / S); iz++) for (let ix = Math.max(0, Math.floor((b.x - R + WORLD) / S)); ix <= Math.min(N - 1, (b.x + R + WORLD) / S); ix++) { const x = (ix + 0.5) * S - WORLD - b.x, z = (iz + 0.5) * S - WORLD - b.z, u = Math.max(0, Math.abs(x * c - z * s) - b.hx), v = Math.max(0, Math.abs(x * s + z * c) - b.hz), d = Math.hypot(u, v); if (d < 3) { const f = 0.5 + 0.5 * (d / 3), i = (iz * N + ix) * 3; acc[i] *= f; acc[i + 1] *= f; acc[i + 2] *= f; } } }
  // Stored as sqrt(light / 3): cheap HDR range in 8 bits.
  const px = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.min(255, Math.round(Math.sqrt(acc[i * 3 + k] / 3) * 255)); px[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
