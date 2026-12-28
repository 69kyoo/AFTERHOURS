import RAPIER from '@dimforge/rapier3d-compat';
import type { Tuning } from '../build.ts';
import { doorOf, type CarSpec } from '../cars.ts';
import { lerp, wrapAngle } from '../math.ts';
import { zoneAt } from '../world/layout.ts';
import { nearestRoad } from '../world/roads.ts';
import { groundY } from '../world/terrain.ts';
import { BTN, DT, NO_INPUT, SUBSTEPS, type Input } from './input.ts';
import { S, VehicleSim } from './vehicle.ts';

/** Pedestrian + mode state that travels with the car state. */
export const P = { MODE: 0, X: 1, Y: 2, Z: 3, VY: 4, YAW: 5, PREV: 6, SPEED: 7, RESET_CD: 8, COUNT: 9 } as const;
export const STATE_FLOATS = 13 + S.COUNT + P.COUNT;
const HALF = 0.55, RAD = 0.3, FEET = HALF + RAD;
export const ENTER_RANGE = 3.6;

/** World position of the driver's door, and of the point you have to stand near to get back in. */
export function doorAt(s: CarSpec, t: { x: number; y: number; z: number }, q: { x: number; y: number; z: number; w: number }) {
  const lx = 1 - 2 * (q.y * q.y + q.z * q.z), lz = 2 * (q.x * q.z - q.w * q.y), fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y), d = doorOf(s), x = t.x + lx * d.x + fx * d.z, z = t.z + lz * d.x + fz * d.z;
  return { x, z, ax: s.kind === 'bus' ? x : t.x, az: s.kind === 'bus' ? z : t.z };
}

/** One player: their car plus, when they step out, their character. Runs identically on both ends. */
export class PlayerSim {
  car: VehicleSim;
  p = new Float32Array(P.COUNT);
  private ped: RAPIER.RigidBody; private pedCol: RAPIER.Collider; private ctl: RAPIER.KinematicCharacterController;
  private world: RAPIER.World;
  constructor(world: RAPIER.World, tuning: Tuning) {
    this.world = world;
    this.car = new VehicleSim(world, tuning);
    this.ped = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -60, 0));
    this.pedCol = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RAD), this.ped);
    this.pedCol.setEnabled(false);
    this.ctl = world.createCharacterController(0.03);
    this.ctl.enableAutostep(0.45, 0.2, false); this.ctl.enableSnapToGround(0.4); this.ctl.setApplyImpulsesToDynamicBodies(false);
  }
  get onFoot() { return this.p[P.MODE] === 1; }

  /** Applies forces for one substep. The caller steps the world once for everybody. */
  applyCar(input: Input, dt: number) { this.car.step(this.onFoot ? PARKED : input, dt); }

  /** Once per tick, before the substeps. */
  control(input: Input) {
    const p = this.p, pressed = input.buttons & ~p[P.PREV];
    p[P.PREV] = input.buttons; p[P.RESET_CD] = Math.max(0, p[P.RESET_CD] - DT);
    if (pressed & BTN.USE) this.toggle();
    if (((pressed & BTN.RESET) && p[P.RESET_CD] <= 0) || this.car.stuck) { p[P.RESET_CD] = 2; this.recover(); }
    const c = this.car.body.translation();
    if (c.y < -14) this.recover();
    if (this.onFoot) this.walk(input);
  }

  private toggle() {
    const p = this.p, car = this.car, t = car.body.translation(), q = car.body.rotation(), d = doorAt(car.t.spec, t, q);
    if (!this.onFoot) {
      if (car.speed > 2.5) return;
      p[P.MODE] = 1; p[P.X] = d.x; p[P.Z] = d.z; p[P.Y] = t.y + 0.1; p[P.VY] = 0;
      p[P.YAW] = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    } else if (Math.hypot(p[P.X] - d.ax, p[P.Z] - d.az) < ENTER_RANGE && Math.abs(p[P.Y] - t.y) < 2.5) p[P.MODE] = 0;
    this.syncPed();
  }

  private recover() {
    const t = this.car.body.translation();
    if (zoneAt(t.x, t.y, t.z).id === 'garage') { this.car.place(t.x, t.y < -6 ? -8.8 : -4.4, t.z, 0); return; }
    const { q } = nearestRoad(t.x, t.z), near = Math.hypot(q.x - t.x, q.z - t.z) < 14;
    this.car.place(q.x, near && t.y < 3 && q.lift > 3 ? groundY(q.x, q.z) : q.y, q.z, Math.atan2(q.tx, q.tz));
  }

  private walk(input: Input) {
    const p = this.p, run = input.buttons & BTN.RUN;
    // steer/throttle are a stick; `look` is the camera heading.
    const f = input.throttle - input.brake, r = input.steer, len = Math.hypot(f, r), top = run ? 5.6 : 2.3;
    const target = len > 0.1 ? top : 0;
    p[P.SPEED] += (target - p[P.SPEED]) * 0.2; if (p[P.SPEED] < 0.02) p[P.SPEED] = 0;
    if (len > 0.1) p[P.YAW] = wrapAngle(p[P.YAW] + wrapAngle(input.look - Math.atan2(r, f) - p[P.YAW]) * 0.22);
    this.syncPed();
    this.ctl.computeColliderMovement(this.pedCol, { x: Math.sin(p[P.YAW]) * p[P.SPEED] * DT, y: (p[P.VY] - 0.02) * DT, z: Math.cos(p[P.YAW]) * p[P.SPEED] * DT }, RAPIER.QueryFilterFlags.ONLY_FIXED);
    const m = this.ctl.computedMovement();
    p[P.X] += m.x; p[P.Y] += m.y; p[P.Z] += m.z;
    if (this.ctl.computedGrounded()) p[P.VY] = input.buttons & BTN.JUMP ? 4.6 : -1; else p[P.VY] -= 12.5 * DT;
    if (p[P.Y] < -14) { p[P.Y] = groundY(p[P.X], p[P.Z]) + 0.5; p[P.VY] = 0; }
    this.syncPed();
  }

  syncPed() {
    const p = this.p;
    if (this.pedCol.isEnabled() !== this.onFoot) this.pedCol.setEnabled(this.onFoot);
    if (this.onFoot) { const at = { x: p[P.X], y: p[P.Y] + FEET, z: p[P.Z] }; this.ped.setTranslation(at, false); this.pedCol.setTranslation(at); }
  }

  save(o: Float32Array, at = 0) {
    const b = this.car.body, t = b.translation(), q = b.rotation(), v = b.linvel(), w = b.angvel();
    o.set([t.x, t.y, t.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, w.x, w.y, w.z], at);
    o.set(this.car.s, at + 13); o.set(this.p, at + 13 + S.COUNT);
  }
  load(o: Float32Array, at = 0) {
    const b = this.car.body;
    b.setTranslation({ x: o[at], y: o[at + 1], z: o[at + 2] }, true); b.setRotation({ x: o[at + 3], y: o[at + 4], z: o[at + 5], w: o[at + 6] }, true);
    b.setLinvel({ x: o[at + 7], y: o[at + 8], z: o[at + 9] }, true); b.setAngvel({ x: o[at + 10], y: o[at + 11], z: o[at + 12] }, true);
    this.car.s.set(o.subarray(at + 13, at + 13 + S.COUNT)); this.p.set(o.subarray(at + 13 + S.COUNT, at + STATE_FLOATS)); this.syncPed();
  }
  dispose() { this.world.removeCharacterController(this.ctl); this.world.removeRigidBody(this.car.body); this.world.removeRigidBody(this.ped); }
}
export const PARKED: Input = { ...NO_INPUT, buttons: BTN.HANDBRAKE };

/** One fixed 60 Hz tick for any number of players sharing a world. */
export function tick(world: RAPIER.World, players: Iterable<{ sim: PlayerSim; input: Input }>) {
  for (const { sim, input } of players) sim.control(input);
  for (let k = 0; k < SUBSTEPS; k++) {
    for (const { sim, input } of players) sim.applyCar(input, DT / SUBSTEPS);
    world.step();
  }
}

/** Drift scoring. The server's copy is the one that counts; the client runs it for instant HUD feedback. */
export class DriftScorer {
  points = 0; combo = 1; time = 0; grace = 0; banked = 0;
  update(sim: VehicleSim, dt: number): number {
    const deg = Math.abs(sim.driftAngle) * 57.3, on = sim.grounded >= 3 && sim.speed > 7 && deg > 11 && deg < 100 && sim.forwardSpeed > 0;
    if (on) {
      this.time += dt; this.grace = 1.1;
      this.combo = Math.min(8, 1 + Math.floor(this.time / 2.2));
      this.points += dt * lerp(20, 130, Math.min(1, deg / 50)) * Math.min(2, sim.speed / 16) * this.combo;
    } else if (this.points > 0) {
      this.grace -= dt;
      if (this.grace <= 0) { const got = Math.round(this.points); this.points = 0; this.time = 0; this.combo = 1; this.banked += got; return got; }
    }
    return 0;
  }
  /** Hitting something hard kills the combo. */
  crash() { this.points = 0; this.time = 0; this.combo = 1; this.grace = 0; }
}
