import type * as THREE from 'three';
import { boxes } from '@shared/world/layout.ts';

/** Anything the culler can hide: a world-space box and a result flag. */
export interface Cullable { x0: number; x1: number; z0: number; z1: number; top: number; seen: boolean }
const BINS = 512, TAU = Math.PI * 2;
interface Occ { x: number[]; z: number[]; top: number; cx: number; cz: number; r: number }
/**
 * Occlusion culling on a horizon buffer. Buildings are walked near to far; each raises the horizon over the directions it
 * covers. An object whose highest point sits below the horizon of everything nearer cannot be seen. Conservative by
 * construction: occluders use their far corner and only bins they fully cover.
 */
export class HorizonCuller {
  private occ: Occ[] = boxes.filter((b) => b.y > 0 && (b.kind === 'building' || b.kind === 'church' || b.kind === 'stadium')).map((b) => {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x: number[] = [], z: number[] = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.push(b.x + i * b.hx * c + j * b.hz * s); z.push(b.z - i * b.hx * s + j * b.hz * c); }
    return { x, z, top: b.y + b.hy - (b.kind === 'church' ? 0.5 : 0.1), cx: b.x, cz: b.z, r: Math.hypot(b.hx, b.hz) };
  });
  private hz = new Float32Array(BINS); hidden = 0;
  run(cam: THREE.Vector3, items: Cullable[]) {
    const H = this.hz; H.fill(-1e9); this.hidden = 0; const cx = cam.x, cz = cam.z, ev: { d: number; o?: Occ; i?: Cullable }[] = [];
    for (const o of this.occ) { const d = Math.hypot(o.cx - cx, o.cz - cz); if (d > 320 || d < o.r + 1 || o.top < cam.y + 1) continue; ev.push({ d: d + o.r, o }); }
    for (const i of items) { const dx = Math.max(i.x0 - cx, 0, cx - i.x1), dz = Math.max(i.z0 - cz, 0, cz - i.z1), d = Math.hypot(dx, dz); if (d < 6) i.seen = true; else ev.push({ d, i }); }
    ev.sort((a, b) => a.d - b.d);
    for (const e of ev) {
      const xs = e.o ? e.o.x : [e.i!.x0, e.i!.x1, e.i!.x1, e.i!.x0], zs = e.o ? e.o.z : [e.i!.z0, e.i!.z0, e.i!.z1, e.i!.z1], mid = Math.atan2((zs[0] + zs[2]) / 2 - cz, (xs[0] + xs[2]) / 2 - cx); let lo = 0, hi = 0;
      for (let k = 0; k < 4; k++) { let a = Math.atan2(zs[k] - cz, xs[k] - cx) - mid; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; if (a < lo) lo = a; if (a > hi) hi = a; }
      const a0 = ((mid + lo) / TAU) * BINS, a1 = ((mid + hi) / TAU) * BINS;
      if (e.o) { let far = 0; for (let k = 0; k < 4; k++) far = Math.max(far, Math.hypot(xs[k] - cx, zs[k] - cz)); const t = (e.o.top - cam.y) / far; for (let b = Math.ceil(a0); b < Math.floor(a1); b++) { const q = ((b % BINS) + BINS) % BINS; if (t > H[q]) H[q] = t; } }
      else { const t = (e.i!.top - cam.y) / Math.max(1, e.d); let vis = false; for (let b = Math.floor(a0); b <= Math.floor(a1); b++) if (H[((b % BINS) + BINS) % BINS] < t) { vis = true; break; } e.i!.seen = vis; if (!vis) this.hidden++; }
    }
  }
}
