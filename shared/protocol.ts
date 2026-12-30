import { clamp } from './math.ts';
import { P, STATE_FLOATS, type PlayerSim } from './sim/player.ts';
import { BTN, type Input } from './sim/input.ts';
import { S } from './sim/vehicle.ts';

/**
 * Wire format. Slow, cosmetic data (names, builds, outfits) goes through Colyseus schema state and only when it changes.
 * Motion goes through hand-packed binary snapshots:
 *   C->S 'i'  up to 4 inputs of 11 bytes, 30 msg/s
 *   S->C 's'  header + the receiver's own full-precision state (for reconciliation) + 45..60 bytes per other player, 20 Hz
 */
export const PROTOCOL = 4;
export const ROOM = 'street';
export const MAX_PLAYERS = 16;
export const SNAP_EVERY = 3; // ticks: 20 Hz
export const FAR_EVERY = 4; // players beyond FAR_RANGE are sent every 4th snapshot (5 Hz)
export const FAR_RANGE = 320;
export const TARGET_QUEUE = 3;

export const FLAG = { HAND: 1, NITRO: 2, PURGE: 4, LIMIT: 8, LAUNCH: 16, BRAKE: 32, HORN: 64, FOOT: 128, REV: 256, LIGHTS: 512, LAUNCHED: 1024, AWAY: 2048, HOOD: 4096, BOOT: 8192, DOOR: 16384, DOORS: 32768 } as const;

export interface RemoteState {
  id: number; flags: number; x: number; y: number; z: number; qx: number; qy: number; qz: number; qw: number;
  vx: number; vy: number; vz: number; yawRate: number; steer: number; rpm: number; gear: number; boost: number; throttle: number;
  skid: [number, number, number, number]; comp: [number, number, number, number];
  px: number; py: number; pz: number; pyaw: number; pspeed: number;
}
export const blankRemote = (): RemoteState => ({ id: 0, flags: 0, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0, yawRate: 0, steer: 0, rpm: 0, gear: 1, boost: 0, throttle: 0, skid: [0, 0, 0, 0], comp: [0, 0, 0, 0], px: 0, py: 0, pz: 0, pyaw: 0, pspeed: 0 });

export function flagsOf(sim: PlayerSim, input: Input, away = false) {
  const c = sim.car, b = sim.onFoot ? 0 : input.buttons;
  return (b & BTN.HANDBRAKE || sim.onFoot ? FLAG.HAND : 0) | (c.nitroOn ? FLAG.NITRO : 0) | (c.purgeOn ? FLAG.PURGE : 0) | (c.s[S.LIMIT] > 0 ? FLAG.LIMIT : 0) | (c.s[S.LAUNCH_ARM] > 0 ? FLAG.LAUNCH : 0)
    | (c.braking ? FLAG.BRAKE : 0) | (b & BTN.HORN ? FLAG.HORN : 0) | (sim.onFoot ? FLAG.FOOT : 0) | (b & BTN.REV ? FLAG.REV : 0) | (input.buttons & BTN.LIGHTS ? FLAG.LIGHTS : 0) | (c.s[S.LAUNCH_T] > 0 ? FLAG.LAUNCHED : 0) | (away ? FLAG.AWAY : 0) | ((input.buttons & 0x7800) << 1);
}

const i16 = (v: number, k: number) => clamp(Math.round(v * k), -32768, 32767);
export const REMOTE_BYTES = 45, FOOT_BYTES = 15;

export function writeRemote(d: DataView, o: number, id: number, sim: PlayerSim, flags: number): number {
  const c = sim.car, t = c.body.translation(), q = c.body.rotation(), v = c.body.linvel(), w = c.body.angvel(), s = c.s;
  d.setUint8(o, id); d.setUint16(o + 1, flags, true);
  d.setFloat32(o + 3, t.x, true); d.setFloat32(o + 7, t.y, true); d.setFloat32(o + 11, t.z, true);
  d.setInt16(o + 15, i16(q.x, 32767), true); d.setInt16(o + 17, i16(q.y, 32767), true); d.setInt16(o + 19, i16(q.z, 32767), true); d.setInt16(o + 21, i16(q.w, 32767), true);
  d.setInt16(o + 23, i16(v.x, 200), true); d.setInt16(o + 25, i16(v.y, 200), true); d.setInt16(o + 27, i16(v.z, 200), true); d.setInt16(o + 29, i16(w.y, 2000), true);
  d.setInt8(o + 31, clamp(Math.round(s[S.STEER] * 120), -127, 127)); d.setUint16(o + 32, clamp(s[S.RPM], 0, 65535), true); d.setInt8(o + 34, s[S.GEAR]);
  d.setUint8(o + 35, clamp(s[S.BOOST] * 255, 0, 255)); d.setUint8(o + 36, clamp(s[S.THROTTLE] * 255, 0, 255));
  for (let i = 0; i < 4; i++) { d.setUint8(o + 37 + i, clamp(c.wheels[i].skid * 255, 0, 255)); d.setInt8(o + 41 + i, clamp(Math.round(c.wheels[i].compress * 400), -127, 127)); }
  o += REMOTE_BYTES;
  if (flags & FLAG.FOOT) {
    const p = sim.p;
    d.setFloat32(o, p[P.X], true); d.setFloat32(o + 4, p[P.Y], true); d.setFloat32(o + 8, p[P.Z], true); d.setInt16(o + 12, i16(p[P.YAW] / Math.PI, 32767), true); d.setUint8(o + 14, clamp(p[P.SPEED] * 40, 0, 255));
    o += FOOT_BYTES;
  }
  return o;
}
export function readRemote(d: DataView, o: number, r: RemoteState): number {
  r.id = d.getUint8(o); r.flags = d.getUint16(o + 1, true);
  r.x = d.getFloat32(o + 3, true); r.y = d.getFloat32(o + 7, true); r.z = d.getFloat32(o + 11, true);
  r.qx = d.getInt16(o + 15, true) / 32767; r.qy = d.getInt16(o + 17, true) / 32767; r.qz = d.getInt16(o + 19, true) / 32767; r.qw = d.getInt16(o + 21, true) / 32767;
  r.vx = d.getInt16(o + 23, true) / 200; r.vy = d.getInt16(o + 25, true) / 200; r.vz = d.getInt16(o + 27, true) / 200; r.yawRate = d.getInt16(o + 29, true) / 2000;
  r.steer = d.getInt8(o + 31) / 120; r.rpm = d.getUint16(o + 32, true); r.gear = d.getInt8(o + 34); r.boost = d.getUint8(o + 35) / 255; r.throttle = d.getUint8(o + 36) / 255;
  for (let i = 0; i < 4; i++) { r.skid[i] = d.getUint8(o + 37 + i) / 255; r.comp[i] = d.getInt8(o + 41 + i) / 400; }
  o += REMOTE_BYTES;
  if (r.flags & FLAG.FOOT) {
    r.px = d.getFloat32(o, true); r.py = d.getFloat32(o + 4, true); r.pz = d.getFloat32(o + 8, true); r.pyaw = (d.getInt16(o + 12, true) / 32767) * Math.PI; r.pspeed = d.getUint8(o + 14) / 40;
    o += FOOT_BYTES;
  }
  return o;
}

/** Snapshot header: tick u32, acked input seq u32, input queue length u8, remote count u8, then own state floats. */
export const HEADER = 10, OWN_BYTES = STATE_FLOATS * 4;
export const SNAP_MAX = HEADER + OWN_BYTES + MAX_PLAYERS * (REMOTE_BYTES + FOOT_BYTES);

export const levelFor = (rep: number) => 1 + Math.floor(Math.sqrt(Math.max(0, rep) / 1500));
export const repForLevel = (l: number) => (l - 1) ** 2 * 1500;
