import * as THREE from 'three';
import { bakeVertex } from './bake.ts';
import { LAYER } from './tiles.ts';

/**
 * Collects every static surface into ~96 m chunks. One vertex is 16 bytes: int16 position relative to the chunk centre,
 * a texture layer, int16 UVs and an 8-bit baked light colour. A whole chunk is one draw call.
 */
export const CHUNK = 96;
export type Group = 'base' | 'detail' | 'garage';
export type P3 = [number, number, number];
export interface PatchOpt { wet?: number; /** light from the ground lightmap instead of baked vertices */ lm?: boolean; tint?: [number, number, number]; group?: Group; flip?: boolean; bright?: number }
const POS = 256, UV = 512;

class Buf {
  pos: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9];
  constructor(readonly cx: number, readonly cy: number, readonly cz: number) {}
  build() {
    const n = this.pos.length / 4, g = new THREE.BufferGeometry();
    g.setAttribute('aPos', new THREE.BufferAttribute(new Int16Array(this.pos), 4)); g.setAttribute('aUv', new THREE.BufferAttribute(new Int16Array(this.uv), 2)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    const c = new THREE.Vector3((this.lo[0] + this.hi[0]) / 2, (this.lo[1] + this.hi[1]) / 2, (this.lo[2] + this.hi[2]) / 2).sub(new THREE.Vector3(this.cx, this.cy, this.cz));
    g.boundingSphere = new THREE.Sphere(c, Math.hypot(this.hi[0] - this.lo[0], this.hi[1] - this.lo[1], this.hi[2] - this.lo[2]) / 2); return g;
  }
}
export interface ChunkMesh { mesh: THREE.Mesh; group: Group; lo: number[]; hi: number[] }

export class Mesher {
  private bufs = new Map<string, Buf>();
  private buf(x: number, z: number, group: Group) {
    const i = group === 'garage' ? 0 : Math.floor(x / CHUNK), j = group === 'garage' ? 0 : Math.floor(z / CHUNK), k = `${group}:${i}:${j}`; let b = this.bufs.get(k);
    if (!b) this.bufs.set(k, (b = group === 'garage' ? new Buf(-204, 0, 126) : new Buf((i + 0.5) * CHUNK, 0, (j + 0.5) * CHUNK))); return b;
  }
  /** Regular grid patch. `f(u,v)` gives position, `t(u,v)` gives texture coordinates in tiles. */
  patch(layer: string, nu: number, nv: number, f: (u: number, v: number) => P3, t: (u: number, v: number) => [number, number], o: PatchOpt = {}) {
    const L = LAYER[layer], P: P3[] = [], T: [number, number][] = []; let mx = 0, mz = 0, u0 = 1e9, v0 = 1e9;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv), q = t(i / nu, j / nv); P.push(p); T.push(q); mx += p[0]; mz += p[2]; u0 = Math.min(u0, q[0]); v0 = Math.min(v0, q[1]); }
    u0 = Math.floor(u0); v0 = Math.floor(v0); const n = P.length, b = this.buf(mx / n, mz / n, o.group ?? 'base'), s = b.pos.length / 4, w = nu + 1, sg = o.flip ? -1 : 1, wet = Math.round((o.wet ?? 0) * 127) + (o.lm ? 128 : 0), br = o.bright ?? 1, tint = o.tint;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = j * w + i, p = P[k], a = P[j * w + Math.max(0, i - 1)], c = P[j * w + Math.min(nu, i + 1)], d = P[Math.max(0, j - 1) * w + i], e = P[Math.min(nv, j + 1) * w + i];
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = (Math.hypot(x, y, z) || 1) * sg; x /= l; y /= l; z /= l;
      b.pos.push(Math.round((p[0] - b.cx) * POS), Math.round((p[1] - b.cy) * POS), Math.round((p[2] - b.cz) * POS), L); b.uv.push(Math.round((T[k][0] - u0) * UV), Math.round((T[k][1] - v0) * UV));
      if (o.lm) b.col.push(0, 0, 0, wet); else { const q = bakeVertex(p[0], p[1], p[2], x, y, z); for (let m = 0; m < 3; m++) b.col.push(Math.min(255, Math.round(Math.sqrt((q[m] * br * (tint ? tint[m] : 1)) / 3) * 255))); b.col.push(wet); }
      for (let m = 0; m < 3; m++) { if (p[m] < b.lo[m]) b.lo[m] = p[m]; if (p[m] > b.hi[m]) b.hi[m] = p[m]; }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = s + j * w + i; if (o.flip) b.idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); else b.idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  }
  /** Flat rectangle from corner `o` along `u` and `v` (full edge vectors), subdivided so baked light has detail. */
  rect(layer: string, p: P3, u: P3, v: P3, tu: number, tv: number, o: PatchOpt & { cell?: number; u0?: number; v0?: number } = {}) {
    const lu = Math.hypot(...u), lv = Math.hypot(...v), c = o.cell ?? 6, nu = o.lm ? 1 : Math.max(1, Math.round(lu / c)), nv = o.lm ? 1 : Math.max(1, Math.round(lv / c));
    this.patch(layer, nu, nv, (a, b) => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b], (a, b) => [(o.u0 ?? 0) + a * tu, (o.v0 ?? 0) + b * tv], o);
  }
  /** Oriented box. `faces`: f b l r t d; `m` is metres per tile. */
  box(layer: string, x: number, y: number, z: number, hx: number, hy: number, hz: number, yaw = 0, o: PatchOpt & { pitch?: number; m?: number; faces?: string; top?: string; cell?: number } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(o.pitch ?? 0), sp = Math.sin(o.pitch ?? 0), M = o.m ?? 4, fs = o.faces ?? 'fblrt';
    const w = (a: number, b: number, d: number): P3 => { const yy = b * cp - d * sp, zz = b * sp + d * cp; return [x + a * c + zz * s, y + yy, z - a * s + zz * c]; };
    const face = (l: string, a: P3, b: P3, d: P3, tu: number, tv: number) => { const A = w(...a), B = w(...b), D = w(...d); this.rect(l, A, [B[0] - A[0], B[1] - A[1], B[2] - A[2]], [D[0] - A[0], D[1] - A[1], D[2] - A[2]], tu, tv, o); };
    const X = (hx * 2) / M, Y = (hy * 2) / M, Z = (hz * 2) / M;
    if (fs.includes('f')) face(layer, [-hx, -hy, hz], [hx, -hy, hz], [-hx, hy, hz], X, Y); if (fs.includes('b')) face(layer, [hx, -hy, -hz], [-hx, -hy, -hz], [hx, hy, -hz], X, Y);
    if (fs.includes('r')) face(layer, [hx, -hy, hz], [hx, -hy, -hz], [hx, hy, hz], Z, Y); if (fs.includes('l')) face(layer, [-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, -hz], Z, Y);
    if (fs.includes('t')) face(o.top ?? layer, [-hx, hy, hz], [hx, hy, hz], [-hx, hy, -hz], X, Z); if (fs.includes('d')) face(layer, [-hx, -hy, -hz], [hx, -hy, -hz], [-hx, -hy, hz], X, Z);
  }
  /** Surface of revolution round a vertical axis from [radius, height] points, bottom to top. */
  lathe(layer: string, x: number, y: number, z: number, pts: [number, number][], seg: number, tu: number, m: number, o: PatchOpt & { sx?: number; sz?: number } = {}) {
    let v = 0; for (let k = 0; k < pts.length - 1; k++) { const [r0, h0] = pts[k], [r1, h1] = pts[k + 1], l = Math.hypot(r1 - r0, h1 - h0) / m, vv = v; v += l; this.patch(layer, seg, 1, (a, b) => { const t = -a * Math.PI * 2, r = r0 + (r1 - r0) * b; return [x + Math.cos(t) * r * (o.sx ?? 1), y + h0 + (h1 - h0) * b, z + Math.sin(t) * r * (o.sz ?? 1)]; }, (a, b) => [a * tu, vv + b * l], o); }
  }
  build(mat: THREE.Material): ChunkMesh[] {
    const out: ChunkMesh[] = []; for (const [k, b] of this.bufs) { const m = new THREE.Mesh(b.build(), mat); m.position.set(b.cx, b.cy, b.cz); m.updateMatrixWorld(); m.matrixAutoUpdate = false; out.push({ mesh: m, group: k.split(':')[0] as Group, lo: b.lo, hi: b.hi }); } this.bufs.clear(); return out;
  }
}
