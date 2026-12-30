import * as THREE from 'three';

export type V3 = [number, number, number];
type RGBA = [number, number, number, number];
/** Tiny mesh writer used for every procedural model. Colour alpha carries gloss. */
export class Geo {
  p: number[] = []; uv: number[] = []; c: number[] = []; idx: number[] = []; n: number[] = [];
  col: RGBA = [1, 1, 1, 1];
  /** Constant UV used when a primitive is given no mapping (a swatch in the atlas). */
  at: [number, number] = [0, 0];
  private m = new THREE.Matrix4(); private hasM = false; private v = new THREE.Vector3();
  color(hex: string | number, gloss = 1) { const c = new THREE.Color(hex as any); this.col = [c.r, c.g, c.b, gloss]; return this; }
  place(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)); this.hasM = true; return this; }
  unplace() { this.hasM = false; return this; }
  get count() { return this.p.length / 3; }
  vert(x: number, y: number, z: number, u = this.at[0], v = this.at[1]) {
    if (this.hasM) { this.v.set(x, y, z).applyMatrix4(this.m); x = this.v.x; y = this.v.y; z = this.v.z; }
    this.p.push(x, y, z); this.uv.push(u, v); this.c.push(...this.col); return this.count - 1;
  }
  quad(a: V3, b: V3, c: V3, d: V3, uv?: [number, number, number, number, number, number, number, number]) {
    const i = this.vert(...a, uv?.[0], uv?.[1]); this.vert(...b, uv?.[2], uv?.[3]); this.vert(...c, uv?.[4], uv?.[5]); this.vert(...d, uv?.[6], uv?.[7]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  /** Regular patch. `f` returns position and optional uv. `keep` can punch holes. */
  grid(nu: number, nv: number, f: (i: number, j: number) => [number, number, number, number?, number?], flip = false, keep?: (i: number, j: number) => boolean) {
    const s = this.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i, j); this.vert(q[0], q[1], q[2], q[3], q[4]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (keep && !keep(i, j)) continue;
      const a = s + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
    return this;
  }
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, taper = 1) {
    const x = sx / 2, y = sy / 2, z = sz / 2, t = taper, q = (sx: number, sy: number, sz: number): V3 => [cx + sx * x * (sy > 0 ? t : 1), cy + sy * y, cz + sz * z * (sy > 0 ? t : 1)];
    this.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1)); this.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1));
    this.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1)); this.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1));
    this.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1)); this.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1)); return this;
  }
  /** Surface of revolution around local x (wheels) from [x, radius] points. */
  latheX(pts: [number, number][], seg: number, colors?: RGBA[]) {
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, r0] = pts[k], [x1, r1] = pts[k + 1]; if (colors) this.col = colors[k];
      this.grid(seg, 1, (i, j) => { const a = (i / seg) * Math.PI * 2, r = j ? r1 : r0; return [j ? x1 : x0, Math.cos(a) * r, Math.sin(a) * r]; });
    }
    return this;
  }
  tube(a: V3, b: V3, ra: number, rb: number, seg = 8, caps = true) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); d.divideScalar(l);
    const u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), w = d.clone().cross(u);
    const ring = (o: V3, r: number, i: number): V3 => { const t = (i / seg) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; return [o[0] + u.x * c + w.x * s, o[1] + u.y * c + w.y * s, o[2] + u.z * c + w.z * s]; };
    this.grid(seg, 1, (i, j) => ring(j ? b : a, j ? rb : ra, i));
    if (caps) for (let i = 1; i < seg - 1; i++) { this.tri(ring(b, rb, 0), ring(b, rb, i), ring(b, rb, i + 1)); this.tri(ring(a, ra, 0), ring(a, ra, i + 1), ring(a, ra, i)); }
    return this;
  }
  tri(a: V3, b: V3, c: V3) { const i = this.vert(...a); this.vert(...b); this.vert(...c); this.idx.push(i, i + 1, i + 2); return this; }

  /** Smooth normals across coincident vertices whose faces meet at less than `crease` degrees. */
  normals(crease = 42) {
    const n = this.count, fn: V3[] = [], at: number[][] = Array.from({ length: n }, () => []), p = this.p, ix = this.idx;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t] * 3, ix[t + 1] * 3, ix[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      fn.push([uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]); for (let k = 0; k < 3; k++) at[ix[t + k]].push(t / 3);
    }
    const groups = new Map<string, number[]>();
    for (let i = 0; i < n; i++) { const k = `${Math.round(p[i * 3] * 500)},${Math.round(p[i * 3 + 1] * 500)},${Math.round(p[i * 3 + 2] * 500)}`; const g = groups.get(k); if (g) g.push(i); else groups.set(k, [i]); }
    const cs = Math.cos((crease * Math.PI) / 180); this.n = new Array(n * 3).fill(0);
    for (const g of groups.values()) {
      const own = g.map((i) => { const s: V3 = [0, 0, 0]; for (const f of at[i]) { s[0] += fn[f][0]; s[1] += fn[f][1]; s[2] += fn[f][2]; } const l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l, s[2] / l, l] as const; });
      g.forEach((i, a) => { let x = 0, y = 0, z = 0; own.forEach((o) => { if (o[0] * own[a][0] + o[1] * own[a][1] + o[2] * own[a][2] >= cs) { x += o[0] * o[3]; y += o[1] * o[3]; z += o[2] * o[3]; } }); const l = Math.hypot(x, y, z) || 1; this.n[i * 3] = x / l; this.n[i * 3 + 1] = y / l; this.n[i * 3 + 2] = z / l; });
    }
    return this;
  }
  append(o: Geo) { const s = this.count, add = (a: number[], b: number[]) => { for (let i = 0; i < b.length; i++) a.push(b[i]); }; add(this.p, o.p); add(this.uv, o.uv); add(this.c, o.c); add(this.n, o.n); for (const i of o.idx) this.idx.push(i + s); return this; }

  /**
   * Bakes to a BufferGeometry with quantised attributes: float positions, 8-bit normals and colours and
   * 16-bit UVs: 24 bytes per vertex instead of 48.
   */
  build(crease = 42): THREE.BufferGeometry {
    if (!this.n.length) this.normals(crease);
    const g = new THREE.BufferGeometry(), n = this.count;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const nn = new Int8Array(n * 4), cc = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) nn[i * 4 + k] = Math.round(this.n[i * 3 + k] * 127);
    for (let i = 0; i < n * 4; i++) cc[i] = Math.round(Math.min(1, Math.max(0, this.c[i])) * 255);
    const ni = new THREE.InterleavedBuffer(nn, 4); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ni, 3, 0, true));
    g.setAttribute('color', new THREE.BufferAttribute(cc, 4, true));
    const uu = new Uint16Array(n * 2); for (let i = 0; i < n * 2; i++) uu[i] = Math.round(Math.min(1, Math.max(0, this.uv[i])) * 65535);
    g.setAttribute('uv', new THREE.BufferAttribute(uu, 2, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); return g;
  }
}
