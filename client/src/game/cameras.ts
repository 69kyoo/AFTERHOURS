import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '@shared/math.ts';
import { groundY } from '@shared/world/terrain.ts';
import type { CarView } from '../car/CarView.ts';
import { useSettings } from '../state/settings.ts';

export const CAMERAS = ['Chase', 'Close', 'Hood', 'Cockpit', 'Cinematic'] as const;
export interface CamTarget { pos: THREE.Vector3; quat: THREE.Quaternion; vel: THREE.Vector3; yaw: number; speed: number; drift: number; nitro: boolean; foot: boolean; car: CarView }
/** Returns the clear distance from `from` along `dir`, up to `max`. */
export type Probe = (from: THREE.Vector3, dir: THREE.Vector3, max: number) => number;
const V = () => new THREE.Vector3();
/** Chase distance, close distance and look height for each sort of vehicle. A bus needs room, a scooter is mostly its rider. */
const FIT = { car: [6.1, 4.3, 1.02], van: [7.3, 5.4, 1.4], bus: [14.5, 11.5, 2.2], scooter: [3.9, 2.7, 1.2] } as const;
export const fitOf = (c: CarView) => FIT[c.spec.kind];

export class CameraRig {
  mode = 0; cam: THREE.PerspectiveCamera; /** heading used for on-foot movement */ yaw = 0; private pitch = 0.16; private heading = 0; private dist = 6; private orbit = 0; private orbitPitch = 0; private idle = 9; private shake = 0; private fov = 64; private track = V(); private trackT = 0; private snap = true; private y = 0; private t = 0; private a = V(); private b = V(); private c = V(); private wasFoot = false;
  constructor(aspect: number) { this.cam = new THREE.PerspectiveCamera(64, aspect, 0.12, 1500); }
  next() { this.mode = (this.mode + 1) % CAMERAS.length; this.snap = true; return CAMERAS[this.mode]; }
  reset() { this.snap = true; } bump(k: number) { this.shake = Math.min(1.2, this.shake + k); }
  get inside() { return this.mode === 3; }

  update(dt: number, g: CamTarget, dx: number, dy: number, probe: Probe) {
    this.t += dt; const S = useSettings.getState(), cam = this.cam, p = this.a.copy(g.pos), fwd = this.b.set(0, 0, 1).applyQuaternion(g.quat); let fov = S.fov; if (g.foot !== this.wasFoot) { this.wasFoot = g.foot; this.yaw = g.yaw; }
    if (dx || dy) { this.idle = 0; this.orbit -= dx * 0.005; this.orbitPitch = clamp(this.orbitPitch + dy * 0.004, -0.3, 1.1); } else this.idle += dt; if (this.idle > 1.4 && g.speed > 2 && !g.foot) { const k = Math.exp(-dt * 3); this.orbit = wrapAngle(this.orbit) * k; this.orbitPitch *= k; }
    if (g.foot) {
      this.yaw = wrapAngle(this.yaw - dx * 0.004); this.pitch = clamp(this.pitch + dy * 0.003, -0.5, 1.1); this.orbit = 0; const head = this.c.set(p.x, p.y + 1.5, p.z); if (this.snap) { this.y = head.y; this.dist = 3.1; } this.y = lerp(this.y, head.y, 1 - Math.exp(-dt * 12)); head.y = this.y; const rx = -Math.cos(this.yaw) * 0.42, rz = Math.sin(this.yaw) * 0.42; head.x += rx; head.z += rz; // over the shoulder
      const dir = this.b.set(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)), want = Math.max(0.6, probe(head, dir, 3.1) - 0.2); this.dist = want < this.dist ? want : lerp(this.dist, want, 1 - Math.exp(-dt * 5)); cam.position.copy(head).addScaledVector(dir, this.dist); cam.up.set(0, 1, 0); cam.lookAt(head); fov = 58 + g.speed * 1.2;
    } else if (this.mode < 2) {
      // Follow the direction of travel more than the nose, so a drift opens the angle and shows the side of the car.
      const move = g.speed > 4 && fwd.x * g.vel.x + fwd.z * g.vel.z > 0 ? Math.atan2(g.vel.x, g.vel.z) : g.yaw, target = wrapAngle(g.yaw + wrapAngle(move - g.yaw) * 0.62); if (this.snap) { this.heading = g.yaw; this.y = p.y; } this.heading = wrapAngle(this.heading + wrapAngle(target - this.heading) * (1 - Math.exp(-dt * (3.4 + g.speed * 0.09)))); this.y = lerp(this.y, p.y, 1 - Math.exp(-dt * 11));
      const close = this.mode === 1, F = fitOf(g.car), len = (F[close ? 1 : 0] + g.speed * (close ? 0.012 : 0.026) + (g.nitro ? 0.7 : 0)), h = this.heading + this.orbit, pit = clamp((close ? 0.17 : 0.23) + this.orbitPitch, 0.03, 1.3), look = this.c.set(p.x + Math.sin(g.yaw) * 0.8, this.y + F[2] - (close ? 0.1 : 0), p.z + Math.cos(g.yaw) * 0.8), dir = this.b.set(-Math.sin(h) * Math.cos(pit), Math.sin(pit), -Math.cos(h) * Math.cos(pit)), want = Math.max(1.6, probe(look, dir, len + 0.3) - 0.3); this.dist = this.snap ? want : want < this.dist ? lerp(this.dist, want, 1 - Math.exp(-dt * 30)) : lerp(this.dist, want, 1 - Math.exp(-dt * 4));
      cam.position.copy(look).addScaledVector(dir, this.dist); if (p.y > -0.5) cam.position.y = Math.max(cam.position.y, groundY(cam.position.x, cam.position.z) + 0.35); cam.up.set(Math.cos(h) * clamp(g.drift, -0.6, 0.6) * 0.07, 1, -Math.sin(h) * clamp(g.drift, -0.6, 0.6) * 0.07); cam.lookAt(look); fov += clamp(g.speed * 0.24, 0, 17) + (g.nitro ? 7 : 0);
    } else if (this.mode < 4) {
      const D = g.car.dims.driver, H = g.car.dims.hood, hood = this.mode === 2, at = this.c.set(hood ? H[0] : D[0], hood ? H[1] : D[1] + 0.02, hood ? H[2] : D[2] - 0.02).applyQuaternion(g.quat); cam.position.copy(p).add(at); const yaw = this.orbit - clamp(g.drift, -0.9, 0.9) * (hood ? 0.25 : 0.4), look = this.b.set(Math.sin(yaw), -0.055 - this.orbitPitch * 0.5, Math.cos(yaw)).applyQuaternion(g.quat); cam.up.set(0, 1, 0).applyQuaternion(g.quat); cam.lookAt(this.c.copy(cam.position).add(look)); fov += (hood ? 6 : 4) + clamp(g.speed * 0.2, 0, 14) + (g.nitro ? 5 : 0);
    } else {
      this.trackT -= dt; const d = this.track.distanceTo(p); if (this.snap || this.trackT <= 0 || d > 62) { this.trackT = 9; const v = g.speed > 3 ? this.b.copy(g.vel).normalize() : fwd, side = Math.random() < 0.5 ? 1 : -1, low = Math.random(), ahead = this.track.set(p.x + v.x * clamp(g.speed * 1.5, 7, 38) + v.z * side * (4.5 + low * 4), 0, p.z + v.z * clamp(g.speed * 1.5, 7, 38) - v.x * side * (4.5 + low * 4)); ahead.y = (p.y < -1 ? p.y : Math.max(groundY(ahead.x, ahead.z), p.y > 2 ? p.y : -99)) + 0.55 + low * 2; const from = this.c.set(p.x, p.y + 1, p.z), dir = this.b.copy(ahead).sub(from), L = dir.length(); dir.normalize(); const free = probe(from, dir, L); if (free < L) ahead.copy(from).addScaledVector(dir, Math.max(2.5, free - 0.5)); }
      cam.position.copy(this.track); cam.up.set(0, 1, 0); cam.lookAt(this.c.set(p.x, p.y + 0.7, p.z)); fov = clamp((2 * Math.atan((3.4 * fitOf(g.car)[0]) / 6.1 / Math.max(3, cam.position.distanceTo(p))) * 180) / Math.PI, 13, 62);
    }
    this.shake *= Math.exp(-dt * 5); const sk = (this.shake + (this.mode < 4 && !g.foot ? clamp((g.speed - 25) / 60, 0, 0.35) * 0.12 + (g.nitro ? 0.09 : 0) : 0)) * S.shake; if (sk > 0.001) { const t = this.t * 31; cam.position.x += Math.sin(t * 1.3) * sk * 0.06; cam.position.y += Math.sin(t * 1.7 + 2) * sk * 0.06; cam.rotateZ(Math.sin(t * 1.1) * sk * 0.012); }
    this.fov = this.snap ? fov : lerp(this.fov, fov, 1 - Math.exp(-dt * (this.mode === 4 ? 9 : 4.5))); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); } this.snap = false;
  }
}

/** Every anti-lag bang punches the camera: a short knock back, up and to a random side that springs back before the next one. Nothing else drives it. */
export class BangKick {
  private p = [0, 0, 0]; private v = [0, 0, 0];
  /** How far it is off its rest, about 1 at the peak of a strong bang. */ get level() { return Math.hypot(...this.p); }
  hit(k: number, side = Math.random() * 2 - 1) { const to = [side * 0.7, 0.75, 1]; for (let i = 0; i < 3; i++) this.v[i] = clamp(this.v[i] + to[i] * k * 52, -70, 70); }
  reset() { this.p.fill(0); this.v.fill(0); }
  update(dt: number) { for (let n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; n > 0; n--) for (let i = 0; i < 3; i++) { this.v[i] += (-1156 * this.p[i] - 24 * this.v[i]) * h; this.p[i] += this.v[i] * h; } if (this.level < 0.001 && Math.hypot(...this.v) < 0.05) this.reset(); }
  apply(cam: THREE.PerspectiveCamera, k: number) { if (k <= 0 || !this.level) return; const [x, y, z] = this.p; cam.translateX(x * k * 0.05); cam.translateY(y * k * 0.04); cam.translateZ(z * k * 0.16); cam.rotateX(y * k * 0.016); cam.rotateZ(-x * k * 0.026); }
}

/**
 * Big impacts get filmed from outside: a low, close shot of the car hitting, then a wider one from the other side as it settles.
 * Runs on real time while the world is slowed, so the camera keeps gliding through the frozen glass and sparks.
 */
export class CrashCam {
  /** Seconds left; 0 when idle. */ t = 0; private dur = 0; private shot = -1; private at = V(); private yaw = 0; private side = 1; private size = 1; private a = V(); private b = V(); slow = true;
  get on() { return this.t > 0; }
  /** 1 at normal speed. Dips just after the hit and eases back out, like a replay. */
  get rate() { if (!this.on || !this.slow) return 1; const e = this.dur - this.t; return e < 0.07 ? 1 : e < 0.2 ? lerp(1, 0.13, (e - 0.07) / 0.13) : this.t > 0.75 ? 0.13 : lerp(1, 0.13, this.t / 0.75); }
  /** `dx, dz` is the way the car was travelling. Without slow motion (online) the scene is shorter. */
  start(p: THREE.Vector3, dx: number, dz: number, slow: boolean, size = 1) { this.slow = slow; this.size = size; this.t = this.dur = slow ? 3 : 1.5; this.shot = -1; this.at.copy(p); this.yaw = Math.atan2(dx, dz); }
  stop() { this.t = 0; }
  update(cam: THREE.PerspectiveCamera, dt: number, p: THREE.Vector3, probe: Probe, floor: number, shake: number) {
    this.t = Math.max(0, this.t - dt); const e = 1 - this.t / this.dur, n = e < 0.52 ? 0 : 1, k = n ? (e - 0.52) / 0.48 : e / 0.52; this.at.lerp(p, 1 - Math.exp(-dt * 7)); const z = this.size, f = (n ? 0.3 : 1.35 - k * 0.45) * z, look = this.a.set(this.at.x + Math.sin(this.yaw) * f, this.at.y + (n ? 0.65 : 0.55) * z, this.at.z + Math.cos(this.yaw) * f); // the first shot is about the corner that hit
    const dirAt = (s: number, q: number) => { const y = this.yaw + s * (n ? 2.35 - q * 0.35 : 1.45 + q * 0.45), pit = n ? 0.3 : 0.07; return this.b.set(Math.sin(y) * Math.cos(pit), Math.sin(pit), Math.cos(y) * Math.cos(pit)); };
    // A cut picks whichever side of the car has room for the camera.
    const len = (n ? 7.2 - k * 1.2 : 4.4 - k * 0.7) * z; if (n !== this.shot) { this.shot = n; const l = probe(look, dirAt(1, 0.5), len), q = probe(look, dirAt(-1, 0.5), len), pref = n ? -this.side : this.side; this.side = Math.abs(l - q) < 0.4 ? pref : l > q ? 1 : -1; }
    const d = dirAt(this.side, k), room = Math.max(1.9, probe(look, d, len + 0.3) - 0.3); cam.position.copy(look).addScaledVector(d, Math.min(len, room)); cam.position.y = Math.max(cam.position.y, floor + 0.28); const sk = Math.exp(-e * this.dur * 3) * shake * 0.09, T = e * 60; cam.position.x += Math.sin(T * 5.1) * sk; cam.position.y += Math.sin(T * 6.7) * sk; cam.up.set(0, 1, 0); cam.lookAt(look); cam.rotateZ(this.side * (n ? -0.05 : 0.13 - k * 0.05)); cam.fov = n ? 40 : 46 - k * 6; cam.updateProjectionMatrix();
  }
}

/** Free orbit used by menus and photo mode. Every menu page has its own framing; the player can drag and zoom from there. */
export class OrbitCam {
  private yaw = 0.6; private pitch = 0.12; private dist = 7; private at = V(); private goal = { yaw: 0.6, pitch: 0.12, dist: 7, x: 0, y: 0.7, z: 0, fov: 40 }; /** Where the car sits: the lens is moved so it lands in the middle of the part of the screen the menus leave free. */ off = { x: 0, y: 0, zoom: 1 }; private sx = 0; private sy = 0; private zoom = 1; private fov = 40; spin = 0;
  frame(g: Partial<OrbitCam['goal']>, cut = false) { Object.assign(this.goal, g); if (cut) { const o = this.goal; this.yaw = o.yaw; this.pitch = o.pitch; this.dist = o.dist; this.at.set(o.x, o.y, o.z); this.fov = o.fov; this.sx = this.off.x; this.sy = this.off.y; this.zoom = this.off.zoom; } }
  update(cam: THREE.PerspectiveCamera, dt: number, dx: number, dy: number, wheel: number, floor: number, probe?: Probe) {
    const o = this.goal, k = 1 - Math.exp(-dt * 5); o.yaw += -dx * 0.006 + this.spin * dt; o.pitch = clamp(o.pitch + dy * 0.005, -0.12, 1.35); o.dist = clamp(o.dist * (1 + wheel * 0.09), 1.1, 20); this.yaw += (o.yaw - this.yaw) * (dx ? 0.6 : k); this.pitch += (o.pitch - this.pitch) * (dy ? 0.6 : k); this.dist += (o.dist - this.dist) * k; this.at.lerp(new THREE.Vector3(o.x, o.y, o.z), k); this.sx += (this.off.x - this.sx) * k; this.sy += (this.off.y - this.sy) * k; this.zoom += (this.off.zoom - this.zoom) * k; this.fov += (o.fov - this.fov) * k;
    const pit = this.pitch, dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(pit), Math.sin(pit), Math.cos(this.yaw) * Math.cos(pit)), far = this.dist * this.zoom, d = probe ? Math.max(0.8, Math.min(far, probe(this.at, dir, far + 0.3) - 0.3)) : far; cam.position.copy(this.at).addScaledVector(dir, d); cam.position.y = Math.max(cam.position.y, floor + 0.22); cam.up.set(0, 1, 0); cam.lookAt(this.at); cam.fov = this.fov; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] = this.sx; cam.projectionMatrix.elements[9] = this.sy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); // off-centre lens keeps the car clear of the menus
  }
}
