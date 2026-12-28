import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import type { Character } from '@shared/character.ts';
import { clamp } from '@shared/math.ts';
import { FLAG, type RemoteState } from '@shared/protocol.ts';
import type { AudioSystem, CarSound } from '../audio/AudioSystem.ts';
import { CarView } from '../car/CarView.ts';
import { SCOOT } from '../car/scooter.ts';
import { CharacterView } from '../character/CharacterView.ts';
import type { Ride } from '../character/rider.ts';
import type { Particles, SkidMarks } from '../fx/Particles.ts';
import type { Glows } from '../render/glow.ts';
import type { Cullable } from '../world/cull.ts';

const PURGE = [[0.62, 0.66, 0.78], [0.3, 0.5, 1.0], [0.62, 0.32, 1.0]] as const, tmp = new THREE.Vector3(), dir = new THREE.Vector3(), lamp = new THREE.Color();
export interface FxContext { particles: Particles; skids: SkidMarks; glows: Glows; audio: AudioSystem; cam: THREE.Vector3; dt: number; time: number; lodScale: number; wet: boolean; inside: boolean; /** Shakes the player's own camera. */ jolt?: (k: number) => void }

/**
 * One player as seen on screen: car, driver, voice, smoke, marks. The local player and remote players are drawn by the
 * same code from the same kind of state, so nobody gets a second-class version of the effects.
 */
export class Actor {
  car: CarView; char: CharacterView; sound: CarSound | null = null; name = ''; level = 1; online = true; key: string; pos = new THREE.Vector3(); quat = new THREE.Quaternion(); foot = false; footPos = new THREE.Vector3(); footYaw = 0; dist = 0; speed = 0; bubble = ''; bubbleT = 0; heads = true; box: Cullable = { x0: 0, x1: 0, z0: 0, z1: 0, top: 0, seen: true }; seed: number;
  buildKey = ''; lookKey = ''; private wasGear = 1; private wasThr = 0; private wasFlags = 0; private shiftT = 0; private fire = 0; private popCd = 0; private smokeAcc = [0, 0, 0, 0]; private air = 0; private seated = true; private purgeAcc = 0; /** 0..1: a beast car being revved at a standstill. */ rage = 0; private bang = 0; private sootAcc = 0; private jetAcc = 0;
  lean = 0; private ride: Ride = { speed: 0, steer: 0, lean: 0, throttle: 0, brake: false, boost: false, bell: false, comp: 0 }; private glide = 0; private from = new THREE.Vector3(); private fromYaw = 0; private onScooter = false; private yaw0 = 0; private yawRate = 0;
  constructor(readonly id: string, build: VehicleBuild, look: Character, plate: string, private scene: THREE.Scene, readonly own: boolean) { this.key = id; this.car = new CarView(build, plate, own ? 2 : 1); this.char = new CharacterView(look); let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; this.seed = h || 1; scene.add(this.car.group); this.seat(true); }
  setBuild(b: VehicleBuild) { this.car.setBuild(b); if (this.seated) this.seat(true); this.sound?.setBuild(b, this.seed); }
  private seat(on: boolean) { this.seated = on; const g = this.char.group; g.removeFromParent(); const sc = (this.onScooter = this.car.scooter); if (on) { const D = this.car.dims.driver; if (sc) g.position.set(0, SCOOT.deck, 0); else g.position.set(D[0], D[1] - 1.5, D[2] - 0.12); g.rotation.set(0, 0, 0); g.scale.setScalar(sc ? 1 : 0.9); this.car.chassis.add(g); } else { g.scale.setScalar(1); this.scene.add(g); } }
  emote(n: number, label: string) { this.bubble = label; this.bubbleT = 2.6; if (this.foot || this.onScooter) this.char.play(n); }
  /** Stepping on or off the scooter: the body travels between the two places instead of jumping. */
  private step(on: boolean) {
    const g = this.car.group; g.updateMatrixWorld(true); if (on) { this.from.copy(this.footPos); this.car.chassis.worldToLocal(this.from); this.fromYaw = this.footYaw - Math.atan2(2 * (this.quat.x * this.quat.z + this.quat.w * this.quat.y), 1 - 2 * (this.quat.x ** 2 + this.quat.y ** 2)); this.fromYaw = Math.atan2(Math.sin(this.fromYaw), Math.cos(this.fromYaw)); } else { this.from.set(0, SCOOT.deck, 0); this.car.chassis.localToWorld(this.from); } this.glide = 1;
  }

  update(s: RemoteState, omega: ArrayLike<number> | null, shifting: boolean, c: FxContext, pose?: { p: THREE.Vector3; q: THREE.Quaternion }) {
    const { dt } = c, car = this.car, spec = car.spec, fl = s.flags, g = car.group; if (pose) { this.pos.copy(pose.p); this.quat.copy(pose.q); } else { this.pos.set(s.x, s.y, s.z); this.quat.set(s.qx, s.qy, s.qz, s.qw); } this.speed = Math.hypot(s.vx, s.vz); const d = (this.dist = c.cam.distanceTo(this.pos)), was = this.foot; this.foot = (fl & FLAG.FOOT) !== 0; this.heads = !(fl & FLAG.LIGHTS); this.bubbleT -= dt;
    const L = d / (c.lodScale * (spec.kind === 'bus' ? 1.4 : 1)), reach = spec.length / 2 + 0.3; car.setLod(L < 26 ? 0 : L < 75 ? (car.lod === 0 && L < 30 ? 0 : 1) : car.lod === 1 && L < 82 ? 1 : 2); g.position.copy(this.pos); g.quaternion.copy(this.quat); g.updateMatrixWorld(true); Object.assign(this.box, { x0: this.pos.x - reach, x1: this.pos.x + reach, z0: this.pos.z - reach, z1: this.pos.z + reach, top: this.pos.y + (car.scooter ? 2.1 : Math.max(1.6, car.dims.roofY + 0.2)) }); const vis = d < 480 && (this.box.seen || this.own || d < 12); g.visible = vis; if (d < 200) car.rig.update(this.pos.x, this.pos.y, this.pos.z, dt); car.setInside(this.own && c.inside && !this.foot);
    const fwd = dir.set(0, 0, 1).applyQuaternion(this.quat), vf = s.vx * fwd.x + s.vz * fwd.z, fx = fwd.x, fz = fwd.z; let om = omega; if (!om) { const w = vf / spec.wheelRadius, drv = spec.drive, sp = s.throttle * 45; om = [0, 1, 2, 3].map((i) => (fl & FLAG.HAND && i > 1 && this.speed > 1 ? 0 : w + ((drv === 'FWD' ? i < 2 : drv === 'RWD' ? i > 1 : true) ? s.skid[i] * sp : 0))); }
    // Gear changes, lift-off, limiter, launch: moments when a tuned exhaust spits fire.
    const v = car.build.v, ex = v.exhaustP + (v.antilag ? 1 : 0), up = s.gear > this.wasGear && s.gear > 1; this.shiftT -= dt; if (s.gear !== this.wasGear) this.shiftT = 0.12; this.popCd -= dt; this.fire *= Math.exp(-dt * 16);
    if (this.popCd <= 0 && !this.foot && !spec.voice.electric && !spec.voice.diesel) { let k = 0; const r = s.rpm / spec.redline; if (up && this.wasThr > 0.6 && Math.random() < 0.35 + ex * 0.16) k = 0.5 + ex * 0.12; else if (this.wasThr > 0.55 && s.throttle < 0.15 && r > 0.6 && Math.random() < 0.4 + ex * 0.15) k = 0.5 + ex * 0.13; else if (fl & FLAG.LIMIT && Math.random() < dt * 9) k = 0.6; else if (fl & (FLAG.LAUNCH | FLAG.REV) && v.antilag && r > 0.45 && Math.random() < dt * 11) k = 0.85; else if (v.antilag && s.throttle < 0.1 && r > 0.55 && Math.random() < dt * 7) k = 0.7; if (k) { this.popCd = 0.07; this.fire = Math.min(1.2, k); this.sound?.pop(Math.min(1, k * 0.8)); if (vis && d < 130) for (const e of car.dims.exhausts) c.particles.flame(tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld), dir.set(-fx, 0.05, -fz), s.vx, s.vz, k); } }
    if (spec.voice.beast || this.rage) this.rave(s, c, vis && d < 170, fx, fz);
    this.wasGear = s.gear; this.wasThr = s.throttle; if (car.scooter) { const y = Math.atan2(fx, fz), dy = Math.atan2(Math.sin(y - this.yaw0), Math.cos(y - this.yaw0)); this.yaw0 = y; this.yawRate += (clamp(dy / Math.max(dt, 0.004), -4, 4) - this.yawRate) * Math.min(1, dt * 10); const want = this.foot ? -0.16 : clamp(Math.atan2(vf * this.yawRate, 9.81), -0.6, 0.6) - 0.05 * clamp(1 - this.speed, 0, 1); this.lean += (want - this.lean) * Math.min(1, dt * 8); } else this.lean = 0; const inside = this.own && c.inside; car.update({ steer: s.steer, rpm: s.rpm, speed: this.speed, flags: fl, comp: s.comp, omega: om, dt, lean: this.lean, wet: c.wet, backfire: this.fire > 0.06 ? this.fire : 0, shake: this.rage }, vis ? c.glows : null);
    if (vis && d < 170) {
      const ql = car.rig.col; lamp.setRGB(0.1, 0.1, 0.14); for (let i = 0; i < 4; i++) { const q = car.rig.pos[i], a = 14 / (14 + (q.x - s.x) ** 2 * 0.3 + (q.z - s.z) ** 2 * 0.3); lamp.r += ql[i].x * a * 0.42; lamp.g += ql[i].y * a * 0.42; lamp.b += ql[i].z * a * 0.42; }
      for (let i = 0; i < 4; i++) { if (car.scooter && i % 2) continue; const front = i < 2, side = i % 2 ? -1 : 1, w = car.scooter ? 0.06 : (front ? v.tyreWF : v.tyreWR) / 1000; tmp.set(car.scooter ? 0 : side * (spec.width / 2 - w / 2), 0, ((front ? 1 : -1) * spec.wheelbase) / 2).applyMatrix4(g.matrixWorld); const k = s.skid[i]; c.skids.add(this.id + i, tmp.x, tmp.y, tmp.z, w, k > 0.25 ? k : 0); this.smokeAcc[i] += k > 0.3 ? dt * k * 34 * c.particles.density * (d > 70 ? 0.5 : 1) : 0; while (this.smokeAcc[i] >= 1) { this.smokeAcc[i]--; c.particles.smoke(tmp.x, tmp.y, tmp.z, s.vx, s.vz, clamp(k * (0.4 + this.speed / 26), 0.2, 1), lamp); } if (c.wet && this.speed > 14 && k <= 0.3 && !front && Math.random() < dt * this.speed * 0.7 * c.particles.density) c.particles.spray(tmp.x, tmp.y, tmp.z, s.vx, s.vz, clamp(this.speed / 45, 0.3, 1)); }
      if (fl & FLAG.NITRO) for (const e of car.dims.exhausts) c.particles.nitro(tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld), dir.set(-fx, 0, -fz), s.vx, s.vz); if (fl & FLAG.PURGE) { this.purgeAcc += dt * 45; while (this.purgeAcc >= 1) { this.purgeAcc--; for (const e of car.dims.purge) { const x = Math.sign(e[0]) * 0.42; c.particles.purge(tmp.set(e[0], e[1], e[2]).applyMatrix4(g.matrixWorld), dir.set(x * 0.5 * fz, 0, -x * 0.5 * fx), s.vx, s.vz, PURGE[v.purgeColor]); } } }
      if (car.dims.exhausts.length && this.speed < 4 && s.rpm > 200 && Math.random() < dt * 9 * c.particles.density) { const e = car.dims.exhausts[0]; tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld); c.particles.exhaust(tmp.x, tmp.y, tmp.z, -fx * 0.8, -fz * 0.8); }
    }
    if (this.foot === this.seated) { if (car.scooter && d < 60) this.step(!this.foot); this.seat(!this.foot); if (was !== this.foot && d < 60 && !car.scooter) c.audio.door(this.foot); } this.glide = Math.max(0, this.glide - dt * 2.4); const gk = this.glide * this.glide * (3 - 2 * this.glide), hopY = Math.sin(this.glide * Math.PI) * 0.09;
    if (this.foot) { const y0 = this.footPos.y; this.footPos.set(s.px, s.py, s.pz); this.footYaw = s.pyaw; this.air = Math.abs(s.py - y0) / Math.max(dt, 0.001) > 1.6 && Math.abs(s.py - y0) < 0.5 ? this.air + dt : 0; this.char.group.position.copy(this.footPos); if (gk > 0) { this.char.group.position.lerp(this.from, gk); this.char.group.position.y += hopY; } this.char.group.rotation.set(0, s.pyaw, 0); this.char.group.visible = c.cam.distanceTo(this.footPos) < 160; this.char.rig.update(s.px, s.py, s.pz, dt); this.char.update(dt, s.pspeed, 'stand', this.air > 0.08); if (this.char.stepped && c.cam.distanceTo(this.footPos) < 16) c.audio.step(s.pspeed > 3.5); }
    else if (car.scooter) {
      const ch = this.char, r = this.ride; ch.group.visible = vis && d < 190 && !inside; if (ch.group.visible) {
        for (let i = 0; i < 4; i++) { ch.rig.pos[i].copy(car.rig.pos[i]); ch.rig.col[i].copy(car.rig.col[i]); } ch.group.position.set(0, SCOOT.deck, 0); ch.group.rotation.y = 0; if (gk > 0) { ch.group.position.lerp(this.from, gk); ch.group.position.y += hopY; ch.group.rotation.y = this.fromYaw * gk; }
        r.speed = Math.max(0, vf); r.steer = s.steer; r.lean = this.lean; r.throttle = s.throttle; r.brake = (fl & (FLAG.BRAKE | FLAG.HAND)) !== 0; r.boost = (fl & FLAG.NITRO) !== 0; r.bell = (fl & FLAG.HORN) !== 0; r.comp = ((s.comp[0] ?? 0) + (s.comp[1] ?? 0) + (s.comp[2] ?? 0) + (s.comp[3] ?? 0)) / 4; ch.update(dt, 0, 'ride', false, r, -SCOOT.deck);
      }
    } else { this.char.group.visible = car.lod === 0 && !inside; if (car.lod === 0) { for (let i = 0; i < 4; i++) { this.char.rig.pos[i].copy(car.rig.pos[i]); this.char.rig.col[i].copy(car.rig.col[i]); } this.char.steer = clamp(-s.steer * 1.5, -1, 1); this.char.update(dt, 0, 'seat'); } }
    if (this.sound) { const q = this.sound.params, k = Math.max(s.skid[0], s.skid[1], s.skid[2], s.skid[3]); q.rpm = s.rpm; q.throttle = fl & FLAG.LIMIT ? 1 : s.throttle; q.boost = s.boost; q.limit = fl & FLAG.LIMIT ? 1 : 0; q.shift = shifting || this.shiftT > 0 ? 1 : 0; q.nitro = fl & FLAG.NITRO ? 1 : 0; q.purge = fl & FLAG.PURGE ? 1 : 0; q.horn = fl & FLAG.HORN ? 1 : 0; q.rage = this.rage; q.speed = this.speed; q.skid = this.speed > 1.5 || s.throttle > 0.5 ? k : 0; this.sound.update(this.pos.x, this.pos.y + 0.4, this.pos.z, c.cam, dt, inside, this.own ? (this.foot ? 0.8 / (1 + c.cam.distanceTo(this.pos) * 0.12) : 1) : 1); } this.wasFlags = fl;
  }
  /**
   * Standing still with the throttle open, a beast car goes berserk. It is worked out here from the state everybody already
   * receives, so other players see and hear it too.
   */
  private rave(s: RemoteState, c: FxContext, draw: boolean, fx: number, fz: number) {
    const { dt, particles: P } = c, car = this.car, spec = car.spec, r = s.rpm / spec.redline, on = spec.voice.beast === true && this.speed < 1.5 && s.throttle > 0.45 && (s.flags & (FLAG.REV | FLAG.LAUNCH | FLAG.HAND)) !== 0, want = on ? clamp((r - 0.3) / 0.4, 0, 1) : 0;
    this.rage += (want - this.rage) * (1 - Math.exp(-dt * (want > this.rage ? 7 : 3.2))); if (this.rage < 0.01 && !want) { this.rage = 0; return; }
    const k = this.rage, m = car.chassis.matrixWorld, back = dir.set(-fx, 0.06, -fz), at = (e: readonly number[]) => tmp.set(e[0], e[1], e[2]).applyMatrix4(m); this.bang -= dt;
    // Bangs come in uneven bursts, faster on the limiter. One roll of the dice drives flame, thump, dust and camera together.
    if (k > 0.35 && on && this.bang <= 0) { const big = Math.random() < 0.3 ? 1 : 0.62; this.bang = 0.07 + Math.random() * (s.flags & FLAG.LIMIT ? 0.13 : 0.24); this.fire = 1.3 * big + 0.5; this.sound?.pop(big); if (this.own) c.jolt?.(big * 0.34); if (draw) { for (const e of car.dims.exhausts) P.blast(at(e), back, big * (0.75 + 0.45 * k)); lamp.setRGB(0.5, 0.36, 0.26); if (big === 1) P.shock(this.pos.x, this.pos.y, this.pos.z, k, lamp); } }
    if (!draw) return;
    this.sootAcc = Math.min(6, this.sootAcc + dt * 46 * k * P.density); while (this.sootAcc >= 1) { this.sootAcc--; for (const e of car.dims.exhausts) P.soot(at(e), back, k); }
    const b = s.boost * k; this.jetAcc = Math.min(6, this.jetAcc + dt * 34 * b * P.density); while (this.jetAcc >= 1) { this.jetAcc--; for (const e of car.dims.purge) { const q = Math.sign(e[0]) * 0.6; P.jet(at(e), q * fz, -q * fx, b); } }
    // The turbo glows through the grille and flickers with the boost.
    const g = b * (0.75 + Math.random() * 0.5), D = car.dims; c.glows.add(m, [0, D.hood[1] - 0.52, D.z1 + 0.04], 0.75 + 0.4 * b, 1.5 * g, 0.42 * g, 0.08 * g, c.wet ? 1 : 0, 1);
  }
  get flags() { return this.wasFlags; }
  dispose() { this.sound?.dispose(); this.sound = null; this.car.dispose(); this.char.dispose(); }
}
