import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import type { Character } from '@shared/character.ts';
import { clamp } from '@shared/math.ts';
import { FLAG, type RemoteState } from '@shared/protocol.ts';
import type { AudioSystem, CarSound } from '../audio/AudioSystem.ts';
import { CarView } from '../car/CarView.ts';
import { CharacterView } from '../character/CharacterView.ts';
import type { Particles, SkidMarks } from '../fx/Particles.ts';
import type { Glows } from '../render/glow.ts';
import type { Cullable } from '../world/cull.ts';

const PURGE = [[0.62, 0.66, 0.78], [0.3, 0.5, 1.0], [0.62, 0.32, 1.0]] as const, tmp = new THREE.Vector3(), dir = new THREE.Vector3(), lamp = new THREE.Color();
export interface FxContext { particles: Particles; skids: SkidMarks; glows: Glows; audio: AudioSystem; cam: THREE.Vector3; dt: number; time: number; lodScale: number; wet: boolean; inside: boolean }

/**
 * One player as seen on screen: car, driver, voice, smoke, marks. The local player and remote players are drawn by the
 * same code from the same kind of state, so nobody gets a second-class version of the effects.
 */
export class Actor {
  car: CarView; char: CharacterView; sound: CarSound | null = null; name = ''; level = 1; online = true; key: string; pos = new THREE.Vector3(); quat = new THREE.Quaternion(); foot = false; footPos = new THREE.Vector3(); footYaw = 0; dist = 0; speed = 0; bubble = ''; bubbleT = 0; heads = true; box: Cullable = { x0: 0, x1: 0, z0: 0, z1: 0, top: 0, seen: true }; seed: number;
  buildKey = ''; lookKey = ''; private wasGear = 1; private wasThr = 0; private wasFlags = 0; private shiftT = 0; private fire = 0; private popCd = 0; private smokeAcc = [0, 0, 0, 0]; private air = 0; private seated = true; private purgeAcc = 0;
  constructor(readonly id: string, build: VehicleBuild, look: Character, plate: string, private scene: THREE.Scene, readonly own: boolean) { this.key = id; this.car = new CarView(build, plate, own ? 2 : 1); this.char = new CharacterView(look); let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; this.seed = h || 1; scene.add(this.car.group); this.seat(true); }
  setBuild(b: VehicleBuild) { this.car.setBuild(b); this.sound?.setBuild(b, this.seed); }
  private seat(on: boolean) { this.seated = on; const g = this.char.group; g.removeFromParent(); if (on) { const D = this.car.dims.driver; g.position.set(D[0], D[1] - 1.5, D[2] - 0.12); g.rotation.set(0, 0, 0); g.scale.setScalar(0.9); this.car.chassis.add(g); } else { g.scale.setScalar(1); this.scene.add(g); } }
  emote(n: number, label: string) { this.bubble = label; this.bubbleT = 2.6; if (this.foot) this.char.play(n); }

  update(s: RemoteState, omega: ArrayLike<number> | null, shifting: boolean, c: FxContext, pose?: { p: THREE.Vector3; q: THREE.Quaternion }) {
    const { dt } = c, car = this.car, spec = car.spec, fl = s.flags, g = car.group; if (pose) { this.pos.copy(pose.p); this.quat.copy(pose.q); } else { this.pos.set(s.x, s.y, s.z); this.quat.set(s.qx, s.qy, s.qz, s.qw); } this.speed = Math.hypot(s.vx, s.vz); const d = (this.dist = c.cam.distanceTo(this.pos)), was = this.foot; this.foot = (fl & FLAG.FOOT) !== 0; this.heads = !(fl & FLAG.LIGHTS); this.bubbleT -= dt;
    const L = d / c.lodScale; car.setLod(L < 26 ? 0 : L < 75 ? (car.lod === 0 && L < 30 ? 0 : 1) : car.lod === 1 && L < 82 ? 1 : 2); g.position.copy(this.pos); g.quaternion.copy(this.quat); g.updateMatrixWorld(true); Object.assign(this.box, { x0: this.pos.x - 2.5, x1: this.pos.x + 2.5, z0: this.pos.z - 2.5, z1: this.pos.z + 2.5, top: this.pos.y + 1.6 }); const vis = d < 480 && (this.box.seen || this.own || d < 12); g.visible = vis; if (d < 200) car.rig.update(this.pos.x, this.pos.y, this.pos.z, dt); car.setInside(this.own && c.inside && !this.foot);
    const fwd = dir.set(0, 0, 1).applyQuaternion(this.quat), vf = s.vx * fwd.x + s.vz * fwd.z, fx = fwd.x, fz = fwd.z; let om = omega; if (!om) { const w = vf / spec.wheelRadius, drv = spec.drive, sp = s.throttle * 45; om = [0, 1, 2, 3].map((i) => (fl & FLAG.HAND && i > 1 && this.speed > 1 ? 0 : w + ((drv === 'FWD' ? i < 2 : drv === 'RWD' ? i > 1 : true) ? s.skid[i] * sp : 0))); }
    // Gear changes, lift-off, limiter, launch: moments when a tuned exhaust spits fire.
    const v = car.build.v, ex = v.exhaustP + (v.antilag ? 1 : 0), up = s.gear > this.wasGear && s.gear > 1; this.shiftT -= dt; if (s.gear !== this.wasGear) this.shiftT = 0.12; this.popCd -= dt; this.fire *= Math.exp(-dt * 16);
    if (this.popCd <= 0 && !this.foot) { let k = 0; const r = s.rpm / spec.redline; if (up && this.wasThr > 0.6 && Math.random() < 0.35 + ex * 0.16) k = 0.5 + ex * 0.12; else if (this.wasThr > 0.55 && s.throttle < 0.15 && r > 0.6 && Math.random() < 0.4 + ex * 0.15) k = 0.5 + ex * 0.13; else if (fl & FLAG.LIMIT && Math.random() < dt * 9) k = 0.6; else if (fl & (FLAG.LAUNCH | FLAG.REV) && v.antilag && r > 0.45 && Math.random() < dt * 11) k = 0.85; else if (v.antilag && s.throttle < 0.1 && r > 0.55 && Math.random() < dt * 7) k = 0.7; if (k) { this.popCd = 0.07; this.fire = Math.min(1.2, k); this.sound?.pop(Math.min(1, k * 0.8)); if (vis && d < 130) for (const e of car.dims.exhausts) c.particles.flame(tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld), dir.set(-fx, 0.05, -fz), s.vx, s.vz, k); } }
    this.wasGear = s.gear; this.wasThr = s.throttle; const inside = this.own && c.inside; car.update({ steer: s.steer, rpm: s.rpm, speed: this.speed, flags: fl, comp: s.comp, omega: om, dt, wet: c.wet, backfire: this.fire > 0.06 ? this.fire : 0 }, vis ? c.glows : null);
    if (vis && d < 170) {
      const ql = car.rig.col; lamp.setRGB(0.1, 0.1, 0.14); for (let i = 0; i < 4; i++) { const q = car.rig.pos[i], a = 14 / (14 + (q.x - s.x) ** 2 * 0.3 + (q.z - s.z) ** 2 * 0.3); lamp.r += ql[i].x * a * 0.42; lamp.g += ql[i].y * a * 0.42; lamp.b += ql[i].z * a * 0.42; }
      for (let i = 0; i < 4; i++) { const front = i < 2, side = i % 2 ? -1 : 1, w = (front ? v.tyreWF : v.tyreWR) / 1000; tmp.set(side * (spec.width / 2 - w / 2), 0, ((front ? 1 : -1) * spec.wheelbase) / 2).applyMatrix4(g.matrixWorld); const k = s.skid[i]; c.skids.add(this.id + i, tmp.x, tmp.y, tmp.z, w, k > 0.25 ? k : 0); this.smokeAcc[i] += k > 0.3 ? dt * k * 34 * c.particles.density * (d > 70 ? 0.5 : 1) : 0; while (this.smokeAcc[i] >= 1) { this.smokeAcc[i]--; c.particles.smoke(tmp.x, tmp.y, tmp.z, s.vx, s.vz, clamp(k * (0.4 + this.speed / 26), 0.2, 1), lamp); } if (c.wet && this.speed > 14 && k <= 0.3 && !front && Math.random() < dt * this.speed * 0.7 * c.particles.density) c.particles.spray(tmp.x, tmp.y, tmp.z, s.vx, s.vz, clamp(this.speed / 45, 0.3, 1)); }
      if (fl & FLAG.NITRO) for (const e of car.dims.exhausts) c.particles.nitro(tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld), dir.set(-fx, 0, -fz), s.vx, s.vz); if (fl & FLAG.PURGE) { this.purgeAcc += dt * 45; while (this.purgeAcc >= 1) { this.purgeAcc--; for (const x of [-0.42, 0.42]) c.particles.purge(tmp.set(x, 0.95, spec.wheelbase * 0.32).applyMatrix4(g.matrixWorld), dir.set(x * 0.5 * fz, 0, -x * 0.5 * fx), s.vx, s.vz, PURGE[v.purgeColor]); } }
      if (this.speed < 4 && s.rpm > 200 && Math.random() < dt * 9 * c.particles.density) { const e = car.dims.exhausts[0]; tmp.set(e[0], e[1], e[2]).applyMatrix4(car.chassis.matrixWorld); c.particles.exhaust(tmp.x, tmp.y, tmp.z, -fx * 0.8, -fz * 0.8); }
    }
    if (this.foot === this.seated) { this.seat(!this.foot); if (was !== this.foot && d < 60) c.audio.door(this.foot); }
    if (this.foot) { const y0 = this.footPos.y; this.footPos.set(s.px, s.py, s.pz); this.footYaw = s.pyaw; this.air = Math.abs(s.py - y0) / Math.max(dt, 0.001) > 1.6 && Math.abs(s.py - y0) < 0.5 ? this.air + dt : 0; this.char.group.position.copy(this.footPos); this.char.group.rotation.set(0, s.pyaw, 0); this.char.group.visible = c.cam.distanceTo(this.footPos) < 160; this.char.rig.update(s.px, s.py, s.pz, dt); this.char.update(dt, s.pspeed, 'stand', this.air > 0.08); if (this.char.stepped && c.cam.distanceTo(this.footPos) < 16) c.audio.step(s.pspeed > 3.5); }
    else { this.char.group.visible = car.lod === 0 && !inside; if (car.lod === 0) { for (let i = 0; i < 4; i++) { this.char.rig.pos[i].copy(car.rig.pos[i]); this.char.rig.col[i].copy(car.rig.col[i]); } this.char.steer = clamp(-s.steer * 1.5, -1, 1); this.char.update(dt, 0, 'seat'); } }
    if (this.sound) { const q = this.sound.params, k = Math.max(s.skid[0], s.skid[1], s.skid[2], s.skid[3]); q.rpm = s.rpm; q.throttle = fl & FLAG.LIMIT ? 1 : s.throttle; q.boost = s.boost; q.limit = fl & FLAG.LIMIT ? 1 : 0; q.shift = shifting || this.shiftT > 0 ? 1 : 0; q.nitro = fl & FLAG.NITRO ? 1 : 0; q.purge = fl & FLAG.PURGE ? 1 : 0; q.horn = fl & FLAG.HORN ? 1 : 0; q.speed = this.speed; q.skid = this.speed > 1.5 || s.throttle > 0.5 ? k : 0; this.sound.update(this.pos.x, this.pos.y + 0.4, this.pos.z, c.cam, dt, inside, this.own ? (this.foot ? 0.8 / (1 + c.cam.distanceTo(this.pos) * 0.12) : 1) : 1); } this.wasFlags = fl;
  }
  get flags() { return this.wasFlags; }
  dispose() { this.sound?.dispose(); this.sound = null; this.car.dispose(); this.char.dispose(); }
}
