import * as THREE from 'three';
import { Geo, type V3 } from '../render/geo.ts';
import { ATLAS, SWATCH } from './atlas.ts';

/** One model out of tools/blender, unpacked: positions, normals, a material number per vertex and triangles. */
export interface Part { n: number; p: Float32Array; nor: Float32Array; m: Uint8Array; i: Uint16Array; at: Record<string, V3>; lo: V3; hi: V3 }
interface Head { mats: [string, string, number][]; parts: Record<string, { o: number; v: number; i: number; lo: V3; sc: V3; at?: Record<string, V3> }> }
const lib = new Map<string, Part>(); let mats: { name: string; c: [number, number, number]; gloss: number }[] = [], raw: Uint8Array | null = null, head: Head | null = null;

/** Fetches the part library. Cars built before this finishes fall back to the plain procedural shapes. */
export async function loadParts(url: string) {
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`Part library: HTTP ${r.status}`);
  const b = new Uint8Array(await r.arrayBuffer()); setParts(b[0] === 0x1f && b[1] === 0x8b ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) : b);
}
export function setParts(b: Uint8Array) {
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'AHP1') throw new Error('Part library: unknown format');
  const n = new DataView(b.buffer, b.byteOffset).getUint32(4, true); head = JSON.parse(new TextDecoder().decode(b.subarray(8, 8 + n))) as Head; raw = b.subarray(8 + n); lib.clear();
  mats = head.mats.map(([name, hex, gloss]) => { const c = new THREE.Color(hex); return { name, c: [c.r, c.g, c.b], gloss }; });
}
export const hasParts = () => head !== null;
export const partNames = () => Object.keys(head?.parts ?? {});
export const materials = () => mats;
export function part(name: string): Part {
  let q = lib.get(name); if (q) return q; const h = head?.parts[name]; if (!h || !raw) throw new Error(`No part called ${name}`);
  let o = h.o; const words = (n: number) => { const a = new Uint16Array(n); let v = 0; for (let k = 0; k < n; k++) { v = (v + raw![o + k] + (raw![o + n + k] << 8)) & 65535; a[k] = v; } o += 2 * n; return a; };
  const X = [words(h.v), words(h.v), words(h.v)], p = new Float32Array(h.v * 3), nor = new Float32Array(h.v * 3);
  for (let k = 0; k < 3; k++) for (let i = 0; i < h.v; i++) p[i * 3 + k] = h.lo[k] + (X[k][i] / 65535) * h.sc[k];
  for (let k = 0; k < 3; k++) { let v = 0; for (let i = 0; i < h.v; i++) { v = (v + raw[o + i]) & 255; nor[i * 3 + k] = (v > 127 ? v - 256 : v) / 127; } o += h.v; }
  const m = raw.slice(o, o + h.v); o += h.v;
  lib.set(name, (q = { n: h.v, p, nor, m, i: words(h.i), at: h.at ?? {}, lo: h.lo, hi: [h.lo[0] + h.sc[0], h.lo[1] + h.sc[1], h.lo[2] + h.sc[2]] })); return q;
}

type Look = { hex: string; gloss: number };
export interface Stamp {
  /** Placement for rigid parts, or a function that bends the part over a surface. */
  m?: THREE.Matrix4; map?: (x: number, y: number, z: number) => V3;
  /** Colours for materials that depend on the car: "paint", "accent" and whatever else needs a change. */
  look?: Record<string, Look>;
  /** Written into a painted shell: colours then come through the swatch strip of the skin. */ skin?: boolean;
}
const sw = (k: keyof typeof SWATCH): [number, number] => [(SWATCH[k] * 64 + 32) / ATLAS, 1 - 992 / ATLAS];
const v = new THREE.Vector3(), nm = new THREE.Matrix3();
/** Matrix from a place, turns (x, y, z in radians) and a scale. */
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | V3 = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

/** Copies a part into a mesh that already carries its normals. Winding follows when the placement mirrors it. */
export function stamp(out: Geo, name: string, o: Stamp = {}) {
  const q = part(name), s = out.count, col = mats.map((m) => { const l = o.look?.[m.name], c = l ? new THREE.Color(l.hex) : null; return c ? [c.r, c.g, c.b, l!.gloss] : [...m.c, m.gloss]; });
  const uv = mats.map((m) => sw(!o.skin ? 'paint' : m.name === 'paint' && !o.look?.paint ? 'paint' : m.name === 'carbon' ? 'carbon' : 'chrome')); let flip = false;
  if (o.m) { nm.getNormalMatrix(o.m); flip = o.m.determinant() < 0; }
  let votes = 0; const e = 0.002;
  for (let i = 0; i < q.n; i++) {
    const x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2], c = col[q.m[i]], u = uv[q.m[i]]; let a = q.nor[i * 3], b = q.nor[i * 3 + 1], d = q.nor[i * 3 + 2], P: V3 = [x, y, z];
    if (o.map) { // normals follow the bend: transform by the cofactors of the local stretch
      P = o.map(x, y, z); const X = o.map(x + e, y, z), Y = o.map(x, y + e, z), Z = o.map(x, y, z + e), [ax, ay, az] = [X[0] - P[0], X[1] - P[1], X[2] - P[2]], [bx, by, bz] = [Y[0] - P[0], Y[1] - P[1], Y[2] - P[2]], [cx, cy, cz] = [Z[0] - P[0], Z[1] - P[1], Z[2] - P[2]];
      const A = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx], B = [cy * az - cz * ay, cz * ax - cx * az, cx * ay - cy * ax], C = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], det = ax * A[0] + ay * A[1] + az * A[2], k = det < 0 ? -1 : 1; votes += k;
      const nx = k * (A[0] * a + B[0] * b + C[0] * d), ny = k * (A[1] * a + B[1] * b + C[1] * d), nz = k * (A[2] * a + B[2] * b + C[2] * d), l = Math.hypot(nx, ny, nz) || 1; a = nx / l; b = ny / l; d = nz / l;
    }
    if (o.m) { v.set(...P).applyMatrix4(o.m); P = [v.x, v.y, v.z]; v.set(a, b, d).applyMatrix3(nm).normalize(); a = v.x; b = v.y; d = v.z; }
    out.p.push(...P); out.n.push(a, b, d); out.uv.push(u[0], u[1]); out.c.push(c[0], c[1], c[2], c[3]);
  }
  if (votes < 0) flip = !flip;
  for (let t = 0; t < q.i.length; t += 3) if (flip) out.idx.push(s + q.i[t], s + q.i[t + 2], s + q.i[t + 1]); else out.idx.push(s + q.i[t], s + q.i[t + 1], s + q.i[t + 2]);
  return out;
}
/** Where a named point of a part ends up. */
export const spot = (name: string, key: string, m?: THREE.Matrix4): V3 => { const p = part(name).at[key]; if (!p) throw new Error(`${name} has no point ${key}`); v.set(...p); if (m) v.applyMatrix4(m); return [v.x, v.y, v.z]; };

/** Pipe along a smooth line through the points, written with its normals. `r` is one radius or one per point. */
export function pipe(out: Geo, pts: V3[], r: number | number[], hex: string, gloss = 0.8, seg = 10, n = 5) {
  const P = pts.map((p) => new THREE.Vector3(...p)), curve = new THREE.CatmullRomCurve3(P, false, 'centripetal'), N = (P.length - 1) * n, C = Array.from({ length: N + 1 }, (_, i) => curve.getPoint(i / N)), c = new THREE.Color(hex); const s = out.count, T = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    T.copy(C[Math.min(N, i + 1)]).sub(C[Math.max(0, i - 1)]).normalize(); if (!i) u.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0).cross(T); u.addScaledVector(T, -u.dot(T)).normalize(); w.crossVectors(T, u); const f = (i / N) * (P.length - 1), k = Math.min(P.length - 2, f | 0), R = typeof r === 'number' ? r : r[k] + (r[k + 1] - r[k]) * (f - k);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), nx = u.x * x + w.x * y, ny = u.y * x + w.y * y, nz = u.z * x + w.z * y; out.p.push(C[i].x + nx * R, C[i].y + ny * R, C[i].z + nz * R); out.n.push(nx, ny, nz); out.uv.push(0, 0); out.c.push(c.r, c.g, c.b, gloss); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < seg; j++) { const a = s + i * (seg + 1) + j, b = a + seg + 1; out.idx.push(a, a + 1, b + 1, a, b + 1, b); }
  return out;
}
