import RAPIER from '@dimforge/rapier3d-compat';
import type { Tuning } from '@shared/build.ts';
import type { CarSpec } from '@shared/cars.ts';
import { hulls } from '@shared/sim/hull.ts';
import { clamp, lerp } from '@shared/math.ts';
import { FLAG, HEADER, OWN_BYTES, readRemote, TARGET_QUEUE, blankRemote, type RemoteState } from '@shared/protocol.ts';
import { DT, NO_INPUT, quantize, TICK, type Input } from '@shared/sim/input.ts';
import { P, PlayerSim, STATE_FLOATS, tick } from '@shared/sim/player.ts';
import { createWorld } from '@shared/world/collision.ts';

export interface Pose { x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number }
const pose = (): Pose => ({ x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });

/** Buffers snapshots of one remote player and produces a smooth, latency-compensated state for any render time. */
export class RemoteTrack {
  private buf: { t: number; s: RemoteState }[] = [];
  out = blankRemote();
  lastSeen = 0;
  push(t: number, s: RemoteState) {
    const last = this.buf[this.buf.length - 1];
    if (last && t <= last.t) return;
    this.buf.push({ t, s }); if (this.buf.length > 24) this.buf.shift();
    this.lastSeen = t;
  }
  /** @param at server time to show  @param lead seconds to project forward along the interpolated velocity */
  sample(at: number, lead: number): RemoteState {
    const b = this.buf, o = this.out; if (!b.length) return o;
    let i = b.length - 1; while (i > 0 && b[i].t > at) i--;
    const a = b[i], c = b[Math.min(i + 1, b.length - 1)], span = c.t - a.t;
    const f = span > 0 ? clamp((at - a.t) / span, 0, 1) : 0, A = a.s, C = c.s;
    const jump = Math.hypot(C.x - A.x, C.y - A.y, C.z - A.z) > 12 + span * 90; // respawn, not motion
    const u = jump ? 1 : f;
    // Cubic Hermite on position keeps velocity continuous across snapshots.
    const u2 = u * u, u3 = u2 * u, h0 = 2 * u3 - 3 * u2 + 1, h1 = u3 - 2 * u2 + u, h2 = -2 * u3 + 3 * u2, h3 = u3 - u2, sp = jump ? 0 : span;
    o.x = h0 * A.x + h1 * sp * A.vx + h2 * C.x + h3 * sp * C.vx; o.y = h0 * A.y + h1 * sp * A.vy + h2 * C.y + h3 * sp * C.vy; o.z = h0 * A.z + h1 * sp * A.vz + h2 * C.z + h3 * sp * C.vz;
    const sg = A.qx * C.qx + A.qy * C.qy + A.qz * C.qz + A.qw * C.qw < 0 ? -1 : 1;
    let qx = lerp(A.qx, C.qx * sg, u), qy = lerp(A.qy, C.qy * sg, u), qz = lerp(A.qz, C.qz * sg, u), qw = lerp(A.qw, C.qw * sg, u);
    const l = Math.hypot(qx, qy, qz, qw) || 1; qx /= l; qy /= l; qz /= l; qw /= l;
    for (const k of ['vx', 'vy', 'vz', 'yawRate', 'steer', 'rpm', 'boost', 'throttle', 'px', 'py', 'pz', 'pspeed'] as const) o[k] = lerp(A[k], C[k], u);
    for (let k = 0; k < 4; k++) { o.skid[k] = lerp(A.skid[k], C.skid[k], u); o.comp[k] = lerp(A.comp[k], C.comp[k], u); }
    o.pyaw = C.pyaw; o.gear = C.gear; o.flags = C.flags; o.id = C.id;
    // If the newest snapshot is late, coast for at most a quarter second.
    const ex = lead + clamp(at - b[b.length - 1].t, 0, 0.25), still = Math.hypot(o.vx, o.vz) < 0.3;
    if (!still) { o.x += o.vx * ex; o.z += o.vz * ex; o.y += clamp(o.vy, -3, 3) * ex * 0.5; const hy = (o.yawRate * ex) / 2, sy = Math.sin(hy), cy = Math.cos(hy); [qx, qy, qz, qw] = [cy * qx + sy * qz, cy * qy + sy * qw, cy * qz - sy * qx, cy * qw - sy * qy]; }
    o.qx = qx; o.qy = qy; o.qz = qz; o.qw = qw;
    return o;
  }
}

/**
 * Client-side prediction with server reconciliation. The local player is simulated immediately with the shared sim;
 * when a snapshot disagrees with what we predicted for that input, we rewind to the server's state, replay the inputs
 * it has not seen yet, and hide the difference as a decaying visual offset.
 */
export class Predictor {
  world: RAPIER.World; sim: PlayerSim;
  seq = 0; outbox: { seq: number; input: Input }[] = [];
  prev = pose(); cur = pose(); err = pose();
  pedPrev = { x: 0, y: 0, z: 0, yaw: 0 };
  tickScale = 1; corrections = 0; lastError = 0; replayMs = 0; queue = TARGET_QUEUE;
  remotes = new Map<number, RemoteTrack>();
  clock = { offset: NaN };
  private hist: { seq: number; input: Input; state: Float32Array }[] = [];
  private ghosts = new Map<number, RAPIER.RigidBody>(); private ghostOf = new Map<number, string>();
  private tmp = new Float32Array(STATE_FLOATS); private qAvg = TARGET_QUEUE;
  connected = false;

  constructor(tuning: Tuning) { this.world = createWorld(DT / 2); this.sim = new PlayerSim(this.world, tuning); }

  private grab(o: Pose) { const t = this.sim.car.body.translation(), q = this.sim.car.body.rotation(); o.x = t.x; o.y = t.y; o.z = t.z; o.qx = q.x; o.qy = q.y; o.qz = q.z; o.qw = q.w; }
  private grabPed() { const p = this.sim.p; this.pedPrev = { x: p[P.X], y: p[P.Y], z: p[P.Z], yaw: p[P.YAW] }; }

  step(raw: Input) {
    const input = quantize(raw); this.seq++;
    this.grab(this.prev); this.grabPed();
    tick(this.world, [{ sim: this.sim, input }]);
    this.grab(this.cur);
    const k = Math.exp(-DT * 9), e = this.err; e.x *= k; e.y *= k; e.z *= k; e.qx *= k; e.qy *= k; e.qz *= k;
    if (!this.connected) return;
    const state = new Float32Array(STATE_FLOATS); this.sim.save(state);
    this.hist.push({ seq: this.seq, input, state }); if (this.hist.length > 180) this.hist.shift();
    this.outbox.push({ seq: this.seq, input });
  }

  /** Decodes a snapshot. Returns the ids of remote players it contained. */
  receive(bytes: Uint8Array, now: number) {
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const st = d.getUint32(0, true) / TICK, ack = d.getUint32(4, true); this.queue = d.getUint8(8);
    // Clock sync: follow the fastest packets, relax slowly otherwise.
    const off = now - st; this.clock.offset = Number.isNaN(this.clock.offset) || Math.abs(off - this.clock.offset) > 1 ? off : off < this.clock.offset ? lerp(this.clock.offset, off, 0.3) : lerp(this.clock.offset, off, 0.01);
    this.qAvg = lerp(this.qAvg, this.queue, 0.08); this.tickScale = 1 + clamp((TARGET_QUEUE - this.qAvg) * 0.012, -0.03, 0.03);
    for (let i = 0; i < STATE_FLOATS; i++) this.tmp[i] = d.getFloat32(HEADER + i * 4, true);
    this.reconcile(ack);
    let o = HEADER + OWN_BYTES;
    for (let n = d.getUint8(9); n > 0; n--) { const r = blankRemote(); o = readRemote(d, o, r); let tr = this.remotes.get(r.id); if (!tr) this.remotes.set(r.id, (tr = new RemoteTrack())); tr.push(st, r); }
  }

  private reconcile(ack: number) {
    const h = this.hist; let i = 0; while (i < h.length && h[i].seq <= ack) i++;
    const at = i > 0 ? h[i - 1] : null, s = this.tmp;
    if (at && at.seq === ack) {
      const e = at.state, dp = Math.hypot(e[0] - s[0], e[1] - s[1], e[2] - s[2]), dv = Math.hypot(e[7] - s[7], e[8] - s[8], e[9] - s[9]), dq = Math.abs(e[3] * s[3] + e[4] * s[4] + e[5] * s[5] + e[6] * s[6]);
      const M = STATE_FLOATS - P.COUNT, foot = Math.hypot(e[M + P.X] - s[M + P.X], e[M + P.Y] - s[M + P.Y], e[M + P.Z] - s[M + P.Z]);
      this.lastError = dp;
      if (dp < 0.015 && dv < 0.06 && dq > 0.99999 && e[M] === s[M] && foot < 0.02) { h.splice(0, i); return; }
    }
    h.splice(0, i);
    const t0 = performance.now(), before = pose(); this.grab(before); const wasFoot = this.sim.onFoot;
    this.sim.load(s); this.grab(this.prev); this.grabPed();
    for (const e of h) { this.grab(this.prev); this.grabPed(); tick(this.world, [{ sim: this.sim, input: e.input }]); this.sim.save(e.state); }
    this.grab(this.cur); this.corrections++;
    const c = this.cur, dx = before.x - c.x, dy = before.y - c.y, dz = before.z - c.z;
    if (Math.hypot(dx, dy, dz) < 6 && wasFoot === this.sim.onFoot) {
      this.err.x += dx; this.err.y += dy; this.err.z += dz;
      // Small-angle rotation difference, stored as the vector part of the delta quaternion.
      const q = [before.qw * -c.qx + before.qx * c.qw + before.qy * -c.qz - before.qz * -c.qy, before.qw * -c.qy - before.qx * -c.qz + before.qy * c.qw + before.qz * -c.qx, before.qw * -c.qz + before.qx * -c.qy - before.qy * -c.qx + before.qz * c.qw];
      const w = before.qw * c.qw + before.qx * c.qx + before.qy * c.qy + before.qz * c.qz, sg = w < 0 ? -1 : 1;
      this.err.qx += q[0] * sg; this.err.qy += q[1] * sg; this.err.qz += q[2] * sg;
    } else { this.err = pose(); }
    this.replayMs = lerp(this.replayMs, performance.now() - t0, 0.2);
  }

  serverTime(now: number) { return now - this.clock.offset; }

  /** Moves the solid stand-ins for remote cars so you can lean on other players without waiting for the server. */
  ghost(id: number, r: RemoteState, spec: CarSpec) {
    let b = this.ghosts.get(id); if (b && this.ghostOf.get(id) !== spec.id) { this.world.removeRigidBody(b); this.ghosts.delete(id); b = undefined; }
    if (!b) {
      b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(r.x, r.y, r.z));
      for (const h of hulls(spec)) this.world.createCollider(h, b);
      this.ghosts.set(id, b); this.ghostOf.set(id, spec.id);
    }
    const p = b.translation(), q = { x: r.qx, y: r.qy, z: r.qz, w: r.qw };
    if (Math.hypot(p.x - r.x, p.z - r.z) > 6 || r.flags & FLAG.AWAY) { b.setTranslation(r, true); b.setRotation(q, true); } else { b.setNextKinematicTranslation(r); b.setNextKinematicRotation(q); }
  }
  dropRemote(id: number) { this.remotes.delete(id); const b = this.ghosts.get(id); if (b) { this.world.removeRigidBody(b); this.ghosts.delete(id); } }
  reset() { for (const id of [...this.ghosts.keys()]) this.dropRemote(id); this.remotes.clear(); this.hist.length = 0; this.outbox.length = 0; this.clock.offset = NaN; this.err = pose(); this.seq = 0; this.qAvg = TARGET_QUEUE; this.tickScale = 1; }
}
export { NO_INPUT };
