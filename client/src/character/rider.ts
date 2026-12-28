import * as THREE from 'three';
import { clamp, lerp } from '@shared/math.ts';
import { CARS } from '@shared/cars.ts';
import { SCOOT } from '../car/scooter.ts';
import type { Bone } from './model.ts';

/** What the rider reacts to. All of it can be read off a network snapshot, so remote riders move exactly like you do. */
export interface Ride { speed: number; steer: number; lean: number; throttle: number; brake: boolean; boost: boolean; bell: boolean; /** Mean suspension travel: positive is compressed, strongly negative means both wheels hang in the air. */ comp: number }
type Bones = Record<Bone, THREE.Bone>;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = V(), Y = V(), Z = V(), M = new THREE.Matrix4(), A = V(), D = V(), E = V(), N = V(), T = V(), P = V(), q0 = Q(), q1 = Q(), q2 = Q(), pq = Q(), pp = V(), O = V();
const spec = CARS.villam, HB = spec.wheelbase / 2, sm = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** Rotation that carries a rest frame (direction, hinge) onto a new one. */
function frame(out: THREE.Quaternion, d0: THREE.Vector3, h0: THREE.Vector3, d1: THREE.Vector3, h1: THREE.Vector3) {
  const base = (q: THREE.Quaternion, d: THREE.Vector3, h: THREE.Vector3) => { Y.copy(d).normalize(); X.copy(h).addScaledVector(Y, -h.dot(Y)).normalize(); Z.crossVectors(X, Y); return q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
  base(q1, d1, h1); base(q2, d0, h0); return out.copy(q1).multiply(q2.invert());
}
/** Position and orientation of a bone in mesh space, from local transforms only. */
function world(b: THREE.Object3D, stop: THREE.Object3D, p: THREE.Vector3, q: THREE.Quaternion) { p.set(0, 0, 0); q.identity(); for (let o: THREE.Object3D | null = b; o && o !== stop; o = o.parent) { p.applyQuaternion(o.quaternion).add(o.position); q.premultiply(o.quaternion); } }
const HX = new THREE.Vector3(1, 0, 0), qa = Q(), qb = Q(), qc = Q();

/** Two-bone reach. `bend` +1 folds like a knee, -1 like an elbow. `end` is the wanted orientation of the last bone. */
function reach(mesh: THREE.Object3D, up: THREE.Bone, lo: THREE.Bone, tip: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3, bend: 1 | -1, end: THREE.Quaternion, w: number) {
  world(up.parent!, mesh, pp, pq); A.copy(up.position).applyQuaternion(pq).add(pp); const a = lo.position.length(), b = tip.position.length(); D.copy(target).sub(A); let d = D.length(); D.divideScalar(d); d = clamp(d, 0.1, (a + b) * 0.998);
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), s = Math.sqrt(1 - c * c); P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); E.copy(D).multiplyScalar(a * c).addScaledVector(P, a * s); N.crossVectors(P, D).multiplyScalar(bend).normalize();
  frame(qa, lo.position, HX, E, N); T.copy(D).multiplyScalar(d).sub(E); frame(qb, tip.position, HX, T, N);
  qc.copy(pq).invert().multiply(qa); up.quaternion.slerp(qc, w); qc.copy(qa).invert().multiply(qb); lo.quaternion.slerp(qc, w); qc.copy(qb).invert().multiply(end); tip.quaternion.slerp(qc, w);
}

/**
 * Someone standing on the scooter. Feet and hands are placed first (deck, ground, grips) and the limbs follow, so
 * contact never slips however the body moves. The body itself is a handful of springs driven by what the scooter does.
 */
export class Rider {
  /** 0 on foot, 1 fully on board. */
  w = 0; private t = Math.random() * 20; private down = 1; private kick = 0; private kickK = 0; private accel = 0; private was = 0; private tuck = 0; private bob = 0; private bobV = 0; private lean = 0; private airK = 0; private brakeK = 0; private bellT = 0; private waveK = 0; private steer = 0;
  private foot = [V(), V()]; private hand = V(); private pole = V(); private look = 0;
  start(r: Ride) { this.was = r.speed; this.accel = 0; this.bob = -0.12; this.bobV = 0; this.down = 1; this.kick = 0; }

  /** Torso angles, written through `add` before the limbs are solved. Returns the hip offset from standing height. */
  body(dt: number, r: Ride, wave: boolean, add: (n: Bone, x: number, y?: number, z?: number) => void): THREE.Vector3 {
    this.t += dt; const e = (k: number) => 1 - Math.exp(-dt * k), a = clamp((r.speed - this.was) / Math.max(dt, 0.004), -14, 9); this.was = r.speed; this.accel += (a - this.accel) * e(7); this.lean += (r.lean - this.lean) * e(9); this.steer += (r.steer - this.steer) * e(12);
    const air = r.comp < -0.07 && r.speed > 0.5 ? 1 : 0; this.airK += (air - this.airK) * e(14); this.brakeK += ((r.brake && r.speed > 1 ? 1 : 0) - this.brakeK) * e(8); this.tuck += ((r.boost ? 1 : sm((r.speed - 8) / 6) * 0.6 * (r.throttle > 0.3 ? 1 : 0.4)) - this.tuck) * e(4); this.waveK += ((wave ? 1 : 0) - this.waveK) * e(8); if (r.bell) this.bellT = 0.35; else this.bellT = Math.max(0, this.bellT - dt);
    // Knees are the third suspension: a spring that dips on landings and floats up over crests.
    const n = Math.min(4, Math.ceil(dt / 0.012)), h = dt / n, want = -clamp(r.comp, -0.05, 0.1) * 1.4; for (let i = 0; i < n; i++) { this.bobV += ((want - this.bob) * 170 - this.bobV * 15) * h; this.bob += this.bobV * h; } this.bob = clamp(this.bob, -0.24, 0.05);
    const still = sm(1 - r.speed / 1.4), pushing = r.throttle > 0.1 && r.speed < 3.2 && r.speed > 0.15; this.down += (still - this.down) * e(7); if (pushing || this.kick > 0.02) this.kick = (this.kick + dt * 1.75) % 1; if (!pushing && this.kick < dt * 2) this.kick = 0; this.kickK += ((pushing ? 1 : 0) - this.kickK) * e(6);
    const L = this.lean, br = Math.sin(this.t * 1.6), idle = still, acc = clamp(this.accel / 6, -1.4, 1), fwd = 0.1 + this.tuck * 0.34 + Math.max(0, acc) * 0.16 + this.brakeK * 0.1 + Math.max(0, -acc) * 0.14 + this.kickK * 0.16;
    add('hips', 0.04 + this.brakeK * 0.1 + this.tuck * 0.16, -0.3 + idle * 0.08, L * 0.1); add('spine', fwd * 0.6 + br * 0.01, 0.16 + this.steer * 0.3, -L * 0.12); add('chest', fwd * 0.55, 0.12 + this.steer * 0.25, -L * 0.1 - this.waveK * 0.05);
    const glance = Math.sin(this.t * 0.31) * Math.sin(this.t * 0.83) * 0.55 * idle; this.look += (clamp(this.steer * 1.1 + L * 0.7, -0.7, 0.7) + glance - this.look) * e(5); add('head', -fwd * 0.85 - 0.02 + (r.bell ? 0.08 : 0), this.look + 0.02, -L * 0.45);
    return O.set(-0.035 * this.down - L * 0.05, -0.045 - this.tuck * 0.13 - this.brakeK * 0.05 - this.airK * 0.12 - this.kickK * 0.05 + this.bob, -0.045 - this.brakeK * 0.075 - Math.max(0, -acc) * 0.03 + Math.max(0, acc) * 0.03 - this.tuck * 0.03);
  }

  /** Places feet and hands. `k` is the mesh scale: shorter people reach the same bars. */
  limbs(mesh: THREE.Object3D, b: Bones, k: number, ground: number) {
    const w = sm(this.w); if (w <= 0) return; const F = this.foot;
    // Left foot leads on the deck. The right one is on the footrest side, on the road at a standstill, or kicking.
    F[0].set(0.028, 0.09 * k, SCOOT.front); const onDeck = F[1].set(-0.026, 0.09 * k, SCOOT.back - 0.02), g = Math.max(this.down * (1 - this.kickK), 0), c = this.kick, push = c < 0.45, u = push ? c / 0.45 : (c - 0.45) / 0.55, kz = push ? lerp(0.2, -0.46, u) : lerp(-0.46, 0.2, sm(u)), ky = push ? 0 : Math.sin(u * Math.PI) * 0.17;
    onDeck.x = lerp(onDeck.x, -0.215, Math.max(g, this.kickK)); onDeck.y = lerp(onDeck.y, ground + 0.09 * k, g) + this.kickK * (ground + ky); onDeck.z = lerp(lerp(onDeck.z, -0.06, g), kz, this.kickK); const mid = Math.max(g, this.kickK); onDeck.y += Math.sin(mid * Math.PI) * 0.05;
    const pitch = this.kickK * (push ? u * 0.75 : (1 - u) * 0.85);
    reach(mesh, b.legL, b.shinL, b.footL, P0.copy(F[0]).divideScalar(k), this.pole.set(0.22, 0, 1), 1, q0.setFromEuler(EU.set(0, 0.06, 0, 'YXZ')), w); const f0 = q0;
    reach(mesh, b.legR, b.shinR, b.footR, P0.copy(F[1]).divideScalar(k), this.pole.set(-0.42 + mid * 0.3, 0, 1), 1, f0.setFromEuler(EU.set(pitch, lerp(-0.55, -0.12, mid), 0, 'YXZ')), w);
    const ct = Math.cos(SCOOT.tilt), st = Math.sin(SCOOT.tilt), cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    for (const s of [1, -1] as const) {
      const lx = s * SCOOT.grip, lz = SCOOT.sweep, x = lx * cs + lz * sn, z = -lx * sn + lz * cs, free = s > 0 ? this.waveK : 0, ring = s > 0 ? sm(this.bellT * 6) : 0;
      this.hand.set(x - s * ring * 0.05, spec.wheelRadius + SCOOT.bar * ct + z * st - SCOOT.deck + 0.052 + ring * 0.015, HB - SCOOT.bar * st + z * ct - 0.052);
      FD.set(-s * 0.12, -0.42, 0.9); PD.set(0, -0.9, -0.42); frame(q0, DOWN, PALM.set(-s, 0, 0), FD, PD);
      reach(mesh, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, P0.copy(this.hand).divideScalar(k), this.pole.set(s * 0.85, -0.62, -0.35), -1, q0, w * (1 - sm(free)));
    }
  }
}
const P0 = V(), EU = new THREE.Euler(), DOWN = new THREE.Vector3(0, -1, 0), PALM = V(), FD = V(), PD = V();
