import RAPIER from '@dimforge/rapier3d-compat';
import type { Tuning } from '../build.ts';
import { pressure } from '../cars.ts';
import { approach, clamp, lerp, smoothstep } from '../math.ts';
import { hulls } from './hull.ts';
import { BTN, type Input } from './input.ts';

/**
 * Arcade drift model on top of a Rapier rigid body: four suspension rays, a friction circle per tyre with a
 * deliberate drop-off past the peak, a real gearbox/engine/turbo, and light steering assists for keyboard players.
 *
 * Every scalar that affects the future lives in `s` (Float32Array), so the whole car can be snapshotted, sent over
 * the wire bit-exact and replayed for reconciliation.
 *
 * Conventions: forward is local +z, left is local +x, positive yaw turns left. Wheels: FL, FR, RL, RR.
 */
export const S = {
  RPM: 0, GEAR: 1, BOOST: 2, NITRO: 3, STEER: 4, W0: 5, W1: 6, W2: 7, W3: 8, SHIFT: 9, LAUNCH_ARM: 10, LAUNCH_T: 11,
  KICK: 12, LIMIT: 13, FLIP: 14, THROTTLE: 15, KICK_ARM: 16, GRIP: 17, COUNT: 18,
} as const;
export const FL = 0, FR = 1, RL = 2, RR = 3;

export interface WheelOut { contact: boolean; compress: number; slipLat: number; slipLong: number; skid: number; x: number; y: number; z: number }
const REST = 0.34, DROOP = 0.16;

export class VehicleSim {
  body: RAPIER.RigidBody;
  s = new Float32Array(S.COUNT);
  wheels: WheelOut[] = [0, 1, 2, 3].map(() => ({ contact: false, compress: 0, slipLat: 0, slipLong: 0, skid: 0, x: 0, y: 0, z: 0 }));
  speed = 0; forwardSpeed = 0; driftAngle = 0; grounded = 0; nitroOn = false; purgeOn = false; braking = false;
  private world: RAPIER.World;
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  private pt = { x: 0, y: 0, z: 0 }; private im = { x: 0, y: 0, z: 0 };
  t!: Tuning;

  constructor(world: RAPIER.World, t: Tuning) {
    this.world = world;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCanSleep(false).setLinearDamping(0).setAngularDamping(0.25).setCcdEnabled(false));
    this.setTuning(t);
    this.s[S.RPM] = t.spec.idle; this.s[S.GEAR] = 1; this.s[S.NITRO] = 1; this.s[S.GRIP] = 1;
  }

  setTuning(t: Tuning) {
    this.t = t;
    const c = t.spec, b = this.body;
    while (b.numColliders()) this.world.removeCollider(b.collider(0), false);
    for (const h of hulls(c)) this.world.createCollider(h.setDensity(0), b);
    const m = t.mass, l = c.length, w = c.width;
    b.setAdditionalMassProperties(m, { x: 0, y: 0.42, z: (c.frontBias - 0.5) * c.wheelbase * 0.6 }, { x: (m * (l * l + 1)) / 13, y: (m * (l * l + w * w)) / 13, z: (m * (w * w + 1)) / 9 }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }

  place(x: number, y: number, z: number, yaw: number) {
    this.body.setTranslation({ x, y: y + 0.05, z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const s = this.s; s[S.GEAR] = 1; s[S.RPM] = this.t.spec.idle; s[S.BOOST] = 0; s[S.STEER] = 0; s[S.FLIP] = 0;
    s[S.W0] = s[S.W1] = s[S.W2] = s[S.W3] = 0; s[S.SHIFT] = 0; s[S.LAUNCH_ARM] = 0; s[S.LAUNCH_T] = 0; s[S.KICK] = 0;
  }

  /** Crank torque at an rpm, before boost. */
  torqueAt(rpm: number) {
    const c = this.t.spec.curve, f = clamp(rpm / this.t.redline, 0, 1) * (c.length - 1), i = Math.min(c.length - 2, f | 0);
    return this.t.torque * lerp(c[i], c[i + 1], f - i);
  }

  step(inp: Input, dt: number) {
    const s = this.s, t = this.t, c = t.spec, body = this.body, m = t.mass;
    const p = body.translation(), q = body.rotation(), v = body.linvel(), w = body.angvel();
    // Basis vectors from the quaternion.
    const fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const ux = 2 * (q.x * q.y - q.w * q.z), uy = 1 - 2 * (q.x * q.x + q.z * q.z), uz = 2 * (q.y * q.z + q.w * q.x);
    const lx = uy * fz - uz * fy, ly = uz * fx - ux * fz, lz = ux * fy - uy * fx;
    const vf = v.x * fx + v.y * fy + v.z * fz, vl = v.x * lx + v.y * ly + v.z * lz, speed = Math.hypot(v.x, v.y, v.z);
    const beta = speed > 2 ? Math.atan2(vl, Math.abs(vf) + 0.01) : 0; // positive: sliding towards the left
    this.speed = speed; this.forwardSpeed = vf; this.driftAngle = beta;
    const el = c.voice.electric === true, btn = el ? inp.buttons & ~(BTN.LAUNCH | BTN.PURGE | BTN.REV) : inp.buttons, hand = (btn & BTN.HANDBRAKE) !== 0, still = speed < 1.2;

    // --- Scooters hop. The kick timer doubles as the cooldown ---------------------------------------------------
    if (el) {
      s[S.KICK_ARM] = Math.max(0, s[S.KICK_ARM] - dt);
      if (inp.buttons & BTN.REV && s[S.KICK_ARM] <= 0 && this.grounded >= 3) { s[S.KICK_ARM] = 0.7; body.applyImpulse({ x: 0, y: m * 3.1, z: 0 }, true); }
    }

    // --- Driver intent: brake doubles as reverse once stopped --------------------------------------
    let throttle = inp.throttle, brake = inp.brake, gear = s[S.GEAR];
    if (gear < 0) {
      if (inp.throttle > 0.1 && vf > -1) gear = 1; else { throttle = inp.brake; brake = inp.throttle; }
    } else if (inp.brake > 0.1 && inp.throttle < 0.1 && vf < 0.8 && !(btn & BTN.LAUNCH)) { gear = -1; throttle = inp.brake; brake = 0; }

    // --- Launch control and clutch kick ---------------------------------------------------------------
    const arming = (btn & BTN.LAUNCH) !== 0 && still;
    if (arming) s[S.LAUNCH_ARM] = Math.min(1, s[S.LAUNCH_ARM] + dt * 1.4);
    else if (s[S.LAUNCH_ARM] > 0) { if (s[S.LAUNCH_ARM] > 0.35) s[S.LAUNCH_T] = 1.8; s[S.LAUNCH_ARM] = 0; }
    s[S.LAUNCH_T] = Math.max(0, s[S.LAUNCH_T] - dt);
    if (s[S.LAUNCH_T] > 0) { throttle = 1; brake = 0; gear = Math.max(1, gear); }
    const rev = (btn & BTN.REV) !== 0;
    if (rev && !still) s[S.KICK_ARM] = 1; else if (!el && s[S.KICK_ARM] > 0) { s[S.KICK_ARM] = 0; if (!still) s[S.KICK] = 0.45; }
    s[S.KICK] = Math.max(0, s[S.KICK] - dt);
    const holdBrake = arming || (still && hand) ? 1 : 0;

    // --- Steering with speed-sensitive lock and self-aligning countersteer ---------------------------
    const slide = smoothstep(0.12, 0.4, Math.abs(beta)) * smoothstep(4, 9, speed) * (vf > 0 ? 1 : 0);
    const lock = lerp(lerp(t.steerMax, 0.115, smoothstep(4, 52, speed)), t.steerMax * 0.78, slide);
    let target = -inp.steer * lock + slide * clamp(beta, -0.9, 0.9) * (inp.steer === 0 ? 0.8 : 0.62);
    target = clamp(target, -t.steerMax, t.steerMax);
    s[S.STEER] = approach(s[S.STEER], target, dt * c.steerRate * (Math.abs(target) < Math.abs(s[S.STEER]) ? 1.35 : 0.8) * lerp(0.6, 1.1, slide));
    const cs = Math.cos(s[S.STEER]), sn = Math.sin(s[S.STEER]);

    // --- Engine, turbo, gearbox --------------------------------------------------------------------------
    const nDriven = c.drive === 'AWD' ? 4 : 2;
    const wF = (s[S.W0] + s[S.W1]) / 2, wR = (s[S.W2] + s[S.W3]) / 2;
    const wDrive = c.drive === 'RWD' ? wR : c.drive === 'FWD' ? wF : wF * t.frontSplit + wR * (1 - t.frontSplit);
    const ratio = (gear < 0 ? -t.gears[0] : t.gears[gear - 1]) * t.final;
    const rpmWheel = Math.abs(wDrive * ratio) * 9.5493;
    const lazy = Math.min(1, t.redline / 6000); // big diesels gain and lose revs slowly
    const neutral = holdBrake === 1 || (rev && s[S.KICK_ARM] > 0) || (still && rev) || (still && throttle < 0.05);
    const gas = rev || arming ? 1 : throttle;
    s[S.THROTTLE] = approach(s[S.THROTTLE], gas, dt * 14);
    s[S.SHIFT] = Math.max(0, s[S.SHIFT] - dt);
    const shifting = s[S.SHIFT] > 0;
    if (neutral) {
      const cap = arming ? t.launchRpm : t.redline;
      if (s[S.RPM] > cap) s[S.LIMIT] = arming ? 0.045 : t.limitHold;
      const up = s[S.LIMIT] > 0 ? -9000 : s[S.THROTTLE] * 15500 - 5200 * (1 - s[S.THROTTLE]) * (s[S.RPM] / t.redline + 0.25);
      s[S.RPM] = clamp(s[S.RPM] + up * lazy * dt, c.idle, t.redline + 150);
    } else {
      const slipRpm = el ? 0 : c.idle + throttle * (s[S.LAUNCH_T] > 0 ? t.launchRpm - c.idle : Math.min(2200, t.redline * 0.34)) * (s[S.GEAR] === 1 || gear < 0 ? 1 : 0.2);
      const want = shifting ? s[S.RPM] - 9000 * lazy * dt : Math.max(rpmWheel, slipRpm);
      s[S.RPM] += (clamp(want, c.idle, t.redline + 200) - s[S.RPM]) * Math.min(1, dt * 24);
      if (s[S.RPM] > t.redline) s[S.LIMIT] = t.limitHold * 0.86;
    }
    s[S.LIMIT] = Math.max(0, s[S.LIMIT] - dt);
    if (gear > 0 && !shifting && !neutral) {
      if (s[S.RPM] > t.redline * 0.965 && gear < t.gears.length && throttle > 0.3 && rpmWheel > t.redline * 0.95 && vf * 1.6 > (t.redline * 0.95) / (ratio * 9.5493) * c.wheelRadius) { gear++; s[S.SHIFT] = t.shiftTime; }
      else if (gear > 1) {
        const down = t.gears[gear - 2] * t.final, groundRpm = (Math.max(vf, 0) / c.wheelRadius) * down * 9.5493;
        if (groundRpm < t.redline * (throttle > 0.5 ? 0.62 : 0.45)) { gear--; s[S.SHIFT] = t.shiftTime * 0.6; }
      }
    }
    s[S.GEAR] = gear;
    const load = s[S.THROTTLE] * (s[S.LIMIT] > 0 ? 0.2 : 1);
    // A beast holds its boost on the limiter while it is being revved at a standstill.
    let boostTarget = (c.voice.beast && neutral && still ? s[S.THROTTLE] : load) * pressure(c, s[S.RPM] / t.redline);
    // Anti-lag burns fuel in the manifold: the turbo keeps spinning with the throttle shut, and the engine brakes less for it.
    const bangs = t.alHold > 0 && gear > 0 && s[S.RPM] > t.redline * t.alFrom && (arming || (rev && still) ? t.alLaunch : throttle < 0.15 && t.alLift);
    if (bangs) boostTarget = Math.max(boostTarget, t.alHold);
    s[S.BOOST] += (boostTarget - s[S.BOOST]) * Math.min(1, dt * (boostTarget > s[S.BOOST] ? t.spool * 1.6 : 7));

    // --- Nitro ---------------------------------------------------------------------------------------------
    this.nitroOn = (btn & BTN.NITRO) !== 0 && s[S.NITRO] > 0.01 && throttle > 0.1 && gear > 0 && !holdBrake;
    this.purgeOn = (btn & BTN.PURGE) !== 0 && s[S.NITRO] > 0.02;
    if (this.nitroOn) s[S.NITRO] = Math.max(0, s[S.NITRO] - dt / t.nitroTime);
    else if (this.purgeOn) s[S.NITRO] = Math.max(0, s[S.NITRO] - dt / 14);
    else s[S.NITRO] = Math.min(1, s[S.NITRO] + dt / (26 - 14 * slide));

    let drive = 0;
    if (!neutral && !shifting) {
      if (s[S.LIMIT] <= 0) drive = this.torqueAt(s[S.RPM]) * throttle * (1 + t.turboGain * s[S.BOOST]) * ratio * 0.9;
      if (throttle < 0.05 && rpmWheel > c.idle) drive -= Math.sign(wDrive) * (c.coast ?? 34) * (bangs ? 1 - 0.55 * t.alHold : 1) * Math.abs(ratio) * (s[S.RPM] / t.redline);
    }
    if (this.nitroOn) drive *= 1 + 0.45 * t.nitroForce;
    if (s[S.LAUNCH_T] > 0) drive *= 1.25;
    if (s[S.KICK] > 0) drive *= 1 + 1.6 * s[S.KICK];

    // --- Suspension and tyres -----------------------------------------------------------------------------------
    this.braking = brake > 0.05;
    const g = 12.5, r = c.wheelRadius, k = (2 * Math.PI * t.springHz) ** 2 * (m / 4), damp = 2 * t.damping * Math.sqrt(k * (m / 4)), I = c.wheelI ?? 1.5;
    const surface = 0.93; // damp asphalt
    this.grounded = 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0, o = this.wheels[i];
      const hx = ((front ? t.trackF : t.trackR) / 2) * (left ? 1 : -1), hz = (front ? 1 : -1) * c.wheelbase / 2, hy = r + REST;
      const ox = p.x + lx * hx + ux * hy + fx * hz, oy = p.y + ly * hx + uy * hy + fy * hz, oz = p.z + lz * hx + uz * hy + fz * hz;
      const ray = this.ray; ray.origin.x = ox; ray.origin.y = oy; ray.origin.z = oz; ray.dir.x = -ux; ray.dir.y = -uy; ray.dir.z = -uz;
      const reach = r + REST + DROOP, hit = this.world.castRay(ray, reach, true, RAPIER.QueryFilterFlags.ONLY_FIXED);
      const bias = front ? c.frontBias : 1 - c.frontBias, stat = (m * g * bias) / 2;
      const drivenHere = c.drive === 'AWD' || (c.drive === 'FWD') === front;
      const share = drivenHere ? (c.drive === 'AWD' ? (front ? t.frontSplit : 1 - t.frontSplit) / 2 : 1 / nDriven) : 0;
      let om = s[S.W0 + i];
      const Td = drive * share;
      if (!hit) {
        o.contact = false; o.skid = 0; o.compress += (-DROOP - o.compress) * Math.min(1, dt * 12); o.slipLat = o.slipLong = 0;
        om += (Td / I) * dt; om *= 1 - dt * (hand && !front ? 20 : 0.4 + brake * 12);
        s[S.W0 + i] = clamp(om, -260, 260); continue;
      }
      this.grounded++;
      const comp = r + REST - hit.timeOfImpact, dist = hit.timeOfImpact;
      const cx = ox - ux * dist, cy = oy - uy * dist, cz = oz - uz * dist;
      const rx = cx - p.x, ry = cy - p.y, rz = cz - p.z;
      const pvx = v.x + w.y * rz - w.z * ry, pvy = v.y + w.z * rx - w.x * rz, pvz = v.z + w.x * ry - w.y * rx;
      const vUp = pvx * ux + pvy * uy + pvz * uz;
      let N = stat + k * comp - damp * vUp;
      if (comp > 0.12) N += k * 4 * (comp - 0.12); // bump stop
      N = clamp(N, 0, m * g * 2.2);
      // Wheel heading on the ground plane.
      let wx = fx, wy = fy, wz = fz, sx = lx, sy = ly, sz = lz;
      if (front) { wx = fx * cs + lx * sn; wy = fy * cs + ly * sn; wz = fz * cs + lz * sn; sx = lx * cs - fx * sn; sy = ly * cs - fy * sn; sz = lz * cs - fz * sn; }
      const vLong = pvx * wx + pvy * wy + pvz * wz, vLat = pvx * sx + pvy * sy + pvz * sz, meff = m / 4;

      let mu = (front ? t.gripF : t.gripR) * surface;
      if (s[S.LAUNCH_T] > 0) mu *= 1.3;
      const muN = mu * N;
      // Longitudinal: implicit wheel spin, so grip never explodes at low speed.
      let brakeT = brake * m * g * r * (front ? t.brakeF : t.brakeR);
      if (hand && !front) brakeT += m * g * r * 0.6;
      if (holdBrake) brakeT += m * g * r;
      om += (Td / I) * dt;
      const bd = (brakeT / I) * dt; om = Math.abs(om) <= bd ? 0 : om - Math.sign(om) * bd;
      const slip = om * r - vLong;
      const bite = muN * lerp(1.28, 1.02, slide);
      let Flong = clamp(slip / ((r * r) / I + 1 / meff) / dt, -bite, bite);
      // Past the peak a spinning or locked tyre loses bite.
      const over = Math.abs(slip) / (Math.abs(vLong) * 0.12 + 1.6);
      if (over > 1) Flong *= lerp(1, 0.86, clamp(over - 1, 0, 1));
      om = om - ((Flong * r) / I) * dt;
      s[S.W0 + i] = clamp(om, -260, 260);

      const a = Math.atan2(Math.abs(vLat), Math.abs(vLong) + 0.6), peak = front ? 0.135 : 0.095;
      let curve = a < peak ? Math.sin((a / peak) * (Math.PI / 2)) : lerp(1, front ? 0.93 : c.slideR, smoothstep(peak, 0.55, a));
      if (hand && !front) curve *= 0.42;
      if (s[S.KICK] > 0 && !front) curve *= 0.7;
      const usage = Math.min(1, Math.abs(Flong) / (bite + 1));
      let latMax = muN * curve * Math.max(front ? 0.62 : 0.5, Math.sqrt(1 - usage * usage));
      const need = (Math.abs(vLat) * meff) / dt;
      latMax = Math.min(latMax, need * 0.55);
      const Flat = -Math.sign(vLat) * latMax;

      const j = this.im;
      j.x = (ux * N + wx * Flong + sx * Flat) * dt; j.y = (uy * N + wy * Flong + sy * Flat) * dt; j.z = (uz * N + wz * Flong + sz * Flat) * dt;
      // Apply near the centre of mass height so the car leans without ever rolling over in a slide.
      const pt = this.pt, lift = 0.27; pt.x = cx + ux * lift; pt.y = cy + uy * lift; pt.z = cz + uz * lift;
      body.applyImpulseAtPoint(j, pt, true);
      o.contact = true; o.compress = comp; o.slipLat = vLat; o.slipLong = slip; o.x = cx; o.y = cy; o.z = cz;
      o.skid = clamp((Math.abs(vLat) - 2.2) / 7 + (Math.abs(slip) - 3) / 14, 0, 1);
    }

    // A tighter differential drags the two driven wheels of an axle towards the same speed.
    if (t.diff > 0) for (const a of c.drive === 'AWD' ? [0, 2] : c.drive === 'FWD' ? [0] : [2]) { const mid = (s[S.W0 + a] + s[S.W1 + a]) / 2; s[S.W0 + a] += (mid - s[S.W0 + a]) * t.diff; s[S.W1 + a] += (mid - s[S.W1 + a]) * t.diff; }

    // --- Body forces and drift assists ------------------------------------------------------------------------
    const air = -c.drag * 1.25 * speed, roll = this.grounded ? -m * 0.12 : 0, inv = speed > 0.1 ? 1 / speed : 0, im = this.im;
    let push = 0;
    if (this.nitroOn && this.grounded >= 2) push += el ? m * 1.7 * (1 - smoothstep(14, 19.5, speed)) : m * 4.2 * t.nitroForce;
    im.x = (v.x * (air + roll * inv) + fx * push) * dt; im.y = -(speed * speed * (el ? 0 : 0.55)) * dt; im.z = (v.z * (air + roll * inv) + fz * push) * dt;
    if (slide > 0 && this.grounded >= 2 && throttle > 0.2) {
      // Hold momentum through the slide: the single most important arcade cheat. Fades out at speed.
      const keep = m * 3.2 * t.driftHelp * slide * throttle * (1 - smoothstep(16, 34, speed)) * inv;
      im.x += v.x * keep * dt; im.z += v.z * keep * dt;
    }
    body.applyImpulse(im, true);
    if (this.grounded >= 2) {
      const yaw = w.x * ux + w.y * uy + w.z * uz, Iy = (m * (c.length ** 2 + c.width ** 2)) / 13;
      let T = -yaw * Iy * (0.5 + slide * 1.5);
      const lim = 0.86, ab = Math.abs(beta);
      if (vf > 0 && ab > lim && speed > 5) T += Math.sign(beta) * (ab - lim) * Iy * 15 * t.driftHelp - yaw * Iy * 2.2; // catch the spin
      // Self-aligning torque: stable at speed, and the car gathers itself up when you let go of the wheel.
      if (vf > 0 && !hand) T += beta * Iy * (1 - Math.abs(inp.steer)) * lerp(1.2 + speed * 0.05, 3.4 - 1.6 * throttle, slide);
      T += -inp.steer * Iy * slide * 1.5; // steering still rotates the car mid-slide
      const e = this.im; e.x = ux * T * dt; e.y = uy * T * dt; e.z = uz * T * dt; body.applyTorqueImpulse(e, true);
    }
    if (el) { // the rider balances: lean back upright, whatever the wheels are doing
      const roll = -uz * fx + ux * fz, rr = w.x * fx + w.y * fy + w.z * fz, T = (roll * 160 - rr * 26) * (m / 105) * dt, e = this.im; e.x = fx * T; e.y = fy * T; e.z = fz * T; body.applyTorqueImpulse(e, true);
    }
    s[S.FLIP] = uy < 0.35 && speed < 3 ? s[S.FLIP] + dt : 0;
  }

  /** True once the car has been on its roof long enough that the owner should be put back on their wheels. */
  get stuck() { return this.s[S.FLIP] > 1.6; }
}
