import { clamp } from '../math.ts';
export const TICK = 60;
export const DT = 1 / TICK;
export const SUBSTEPS = 2;

export const BTN = { HANDBRAKE: 1, NITRO: 2, PURGE: 4, REV: 8, LAUNCH: 16, RESET: 32, HORN: 64, USE: 128, RUN: 256, LIGHTS: 512, JUMP: 1024, /** Bonnet, boot, driver's door, other doors: held for as long as they are open. */ HOOD: 2048, BOOT: 4096, DOOR: 8192, DOORS: 16384 } as const;
export interface Input { throttle: number; brake: number; steer: number; buttons: number; /** camera yaw, used on foot */ look: number }
export const NO_INPUT: Input = { throttle: 0, brake: 0, steer: 0, buttons: 0, look: 0 };
export const INPUT_BYTES = 11;

/** Quantise in place so the client predicts with exactly the numbers the server will decode. */
export function quantize(i: Input): Input {
  return {
    throttle: Math.round(clamp(i.throttle, 0, 1) * 255) / 255, brake: Math.round(clamp(i.brake, 0, 1) * 255) / 255,
    steer: Math.round(clamp(i.steer, -1, 1) * 127) / 127, buttons: i.buttons & 0x7fff,
    look: Math.round((clamp(i.look, -Math.PI, Math.PI) / Math.PI) * 32767) / 32767 * Math.PI,
  };
}
export function writeInput(d: DataView, o: number, seq: number, i: Input) {
  d.setUint32(o, seq, true); d.setUint8(o + 4, Math.round(i.throttle * 255)); d.setUint8(o + 5, Math.round(i.brake * 255));
  d.setInt8(o + 6, Math.round(i.steer * 127)); d.setUint16(o + 7, i.buttons, true); d.setInt16(o + 9, Math.round((i.look / Math.PI) * 32767), true);
}
export function readInput(d: DataView, o: number): { seq: number; input: Input } {
  return { seq: d.getUint32(o, true), input: { throttle: d.getUint8(o + 4) / 255, brake: d.getUint8(o + 5) / 255, steer: clamp(d.getInt8(o + 6) / 127, -1, 1), buttons: d.getUint16(o + 7, true) & 0x7fff, look: (clamp(d.getInt16(o + 9, true) / 32767, -1, 1)) * Math.PI } };
}
