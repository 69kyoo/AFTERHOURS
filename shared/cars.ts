import { smoothstep } from './math.ts';

/** The vehicles, modelled on real ones (see README: unofficial, not affiliated with any maker). Ids are internal and stored in profiles, so they stay as they are: driving character, drivetrain and engine voice. Body shape lives in the client. */
export const CAR_IDS = ['raijin', 'falke', 'suzume', 'kitsune', 'boreal', 'stern', 'tofu', 'tsubame', 'virgola', 'arany', 'supra', 'charger', 'challenger', 'trackhawk', 'm5', 'octavia', 'matiz', 'golf4', 'golf5', 'golf6', 'golf7', 'lada', 'astra', 'kurier', 'bardi', 'gls', 'hajdu', 'villam'] as const;
export type CarId = (typeof CAR_IDS)[number];

/** Parameters for the engine synthesiser. Every car has its own firing order, pipework and turbo. */
export interface EngineVoice {
  label: string;
  /** Firing angles in degrees over the 720 degree cycle, with the exhaust bank each cylinder feeds. */
  firing: [angle: number, bank: 0 | 1][];
  /** Header/pipe resonator lengths in metres for the two banks and the tail. */
  pipes: [number, number, number];
  /** 0..1 pulse sharpness, muffling, intake roar, mechanical chatter, cylinder-to-cylinder unevenness. */
  bite: number; muffle: number; intake: number; mech: number; uneven: number;
  /** 0 = naturally aspirated. */
  turbo: number; whistleHz: number; flutter: number;
  gain: number;
  /** Diesel knock, 0..1. Air brakes that hiss when the vehicle stops. Hub motor whine instead of cylinders. Horn notes in Hz. */
  diesel?: number; air?: boolean; electric?: boolean; horn?: [number, number];
  /** Revved at a standstill, this one loses its temper: distortion, bangs, a screaming turbo, flames and soot. */
  beast?: boolean;
  /** Supercharger: how loud it whines, turns of its rotors per turn of the crank, breath. It is always on boost. */
  blower?: { amp: number; ratio: number; air: number };
}

/** What sort of thing it is. Decides the model, the collision shape, the cameras and which options the garage offers. */
export type Kind = 'car' | 'van' | 'bus' | 'scooter';

export interface CarSpec {
  id: CarId; kind: Kind; name: string; maker: string; blurb: string;
  drive: 'RWD' | 'FWD' | 'AWD';
  /** Share of torque sent to the front axle. */
  frontSplit: number;
  mass: number; length: number; width: number; height: number;
  wheelbase: number; track: number; wheelRadius: number; frontBias: number;
  idle: number; redline: number;
  /** Peak torque (Nm) and a normalised curve sampled evenly from 0 rpm to redline. */
  torque: number; curve: number[];
  gears: number[]; final: number;
  turboGain: number; spool: number;
  steerMax: number; steerRate: number;
  gripF: number; gripR: number; slideR: number;
  springHz: number; damping: number; brake: number; drag: number;
  /** Rotational inertia of one wheel (kg m2, default 1.5) and engine braking torque (Nm, default 34). Only needed far from car size. */
  wheelI?: number; coast?: number;
  voice: EngineVoice;
}

const even = (n: number, bank: (i: number) => 0 | 1 = () => 0): [number, 0 | 1][] =>
  Array.from({ length: n }, (_, i) => [(720 / n) * i, bank(i)]);
/** Cross-plane V8: the L-R-L-L-R-R-L-R bank order is what makes the burble. */
const CROSS: [number, 0 | 1][] = [[0, 0], [90, 1], [180, 0], [270, 0], [360, 1], [450, 1], [540, 0], [630, 1]];

export const CARS: Record<CarId, CarSpec> = {
  raijin: {
    id: 'raijin', kind: 'car', name: 'NISSAN SKYLINE GT-R', maker: 'Nissan', blurb: 'Twin-turbo straight six. All-wheel drive with a rear bias and a brutal top end.',
    drive: 'AWD', frontSplit: 0.26, mass: 1480, length: 4.6, width: 1.79, height: 1.33, wheelbase: 2.66, track: 1.5, wheelRadius: 0.325, frontBias: 0.55,
    idle: 950, redline: 8200, torque: 372, curve: [0.4, 0.55, 0.72, 0.9, 1, 1, 0.94, 0.8],
    gears: [3.3, 2.1, 1.5, 1.14, 0.9, 0.74], final: 3.7, turboGain: 0.42, spool: 1.25,
    steerMax: 0.66, steerRate: 5.2, gripF: 1.16, gripR: 1.1, slideR: 0.8, springHz: 2.3, damping: 0.5, brake: 1.15, drag: 0.42,
    voice: { label: 'I6 twin-turbo', firing: even(6, (i) => (i % 2 ? 1 : 0)), pipes: [0.62, 0.7, 2.3], bite: 0.62, muffle: 0.42, intake: 0.35, mech: 0.2, uneven: 0.05, turbo: 1, whistleHz: 7200, flutter: 0.9, gain: 1 },
  },
  falke: {
    id: 'falke', kind: 'car', name: 'BMW 328i', maker: 'BMW', blurb: 'Naturally aspirated straight six, perfect balance. The honest rear-drive sedan.',
    drive: 'RWD', frontSplit: 0, mass: 1350, length: 4.43, width: 1.71, height: 1.37, wheelbase: 2.7, track: 1.44, wheelRadius: 0.315, frontBias: 0.51,
    idle: 800, redline: 7400, torque: 335, curve: [0.55, 0.72, 0.86, 0.95, 1, 0.98, 0.93, 0.82],
    gears: [4.0, 2.45, 1.66, 1.24, 1, 0.83], final: 3.3, turboGain: 0.1, spool: 1.6,
    steerMax: 0.74, steerRate: 5.6, gripF: 1.13, gripR: 1.03, slideR: 0.8, springHz: 2.1, damping: 0.46, brake: 1.1, drag: 0.4,
    voice: { label: 'I6 NA', firing: even(6), pipes: [0.95, 0.95, 1.7], bite: 0.42, muffle: 0.3, intake: 0.62, mech: 0.25, uneven: 0.03, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.95 },
  },
  suzume: {
    id: 'suzume', kind: 'car', name: 'HONDA CIVIC TYPE R', maker: 'Honda', blurb: 'Tiny, light, front-wheel drive, and it screams to 9000. Yank the handbrake.',
    drive: 'FWD', frontSplit: 1, mass: 1060, length: 4.12, width: 1.69, height: 1.36, wheelbase: 2.6, track: 1.46, wheelRadius: 0.3, frontBias: 0.61,
    idle: 1000, redline: 9000, torque: 226, curve: [0.45, 0.6, 0.72, 0.82, 0.86, 0.96, 1, 0.96],
    gears: [3.25, 2.1, 1.5, 1.16, 0.93, 0.8], final: 4.5, turboGain: 0.1, spool: 1.7,
    steerMax: 0.68, steerRate: 6.4, gripF: 1.2, gripR: 1.0, slideR: 0.74, springHz: 2.6, damping: 0.5, brake: 1.1, drag: 0.37,
    voice: { label: 'I4 high-rev', firing: even(4), pipes: [0.42, 0.42, 1.15], bite: 0.85, muffle: 0.16, intake: 0.85, mech: 0.4, uneven: 0.04, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.85 },
  },
  kitsune: {
    id: 'kitsune', kind: 'car', name: 'NISSAN 200SX', maker: 'Nissan', blurb: 'The drift coupe. Light nose, huge steering lock, turbo four with a rude flutter.',
    drive: 'RWD', frontSplit: 0, mass: 1220, length: 4.45, width: 1.73, height: 1.28, wheelbase: 2.52, track: 1.48, wheelRadius: 0.312, frontBias: 0.53,
    idle: 900, redline: 7800, torque: 300, curve: [0.38, 0.5, 0.7, 0.94, 1, 0.98, 0.9, 0.76],
    gears: [3.35, 2.05, 1.42, 1.08, 0.86], final: 3.9, turboGain: 0.46, spool: 1.5,
    steerMax: 0.88, steerRate: 6.6, gripF: 1.2, gripR: 1.0, slideR: 0.79, springHz: 2.2, damping: 0.46, brake: 1.05, drag: 0.38,
    voice: { label: 'I4 turbo', firing: even(4), pipes: [0.78, 0.78, 2.0], bite: 0.7, muffle: 0.3, intake: 0.3, mech: 0.35, uneven: 0.09, turbo: 0.95, whistleHz: 8800, flutter: 1, gain: 0.95 },
  },
  boreal: {
    id: 'boreal', kind: 'car', name: 'SUBARU IMPREZA STi', maker: 'Subaru', blurb: 'Boxer four, unequal headers, symmetrical all-wheel drive. Rumbles at any speed.',
    drive: 'AWD', frontSplit: 0.4, mass: 1390, length: 4.42, width: 1.74, height: 1.43, wheelbase: 2.54, track: 1.49, wheelRadius: 0.32, frontBias: 0.57,
    idle: 780, redline: 7600, torque: 355, curve: [0.42, 0.6, 0.86, 1, 1, 0.93, 0.84, 0.7],
    gears: [3.45, 2.1, 1.48, 1.1, 0.86, 0.72], final: 3.9, turboGain: 0.4, spool: 1.8,
    steerMax: 0.7, steerRate: 5.6, gripF: 1.17, gripR: 1.09, slideR: 0.78, springHz: 1.9, damping: 0.42, brake: 1.12, drag: 0.45,
    // Unequal-length boxer: same-bank cylinders fire back to back and one bank has a much longer runner.
    voice: { label: 'Boxer 4 turbo', firing: [[0, 0], [180, 0], [360, 1], [540, 1]], pipes: [0.55, 1.32, 1.9], bite: 0.5, muffle: 0.46, intake: 0.25, mech: 0.22, uneven: 0.24, turbo: 0.8, whistleHz: 6300, flutter: 0.75, gain: 1.1 },
  },
  stern: {
    id: 'stern', kind: 'car', name: 'MERCEDES 500 SEC', maker: 'Mercedes-Benz', blurb: 'Old-money V8 grand tourer. Heavy, lazy, endless torque and long smoky slides.',
    drive: 'RWD', frontSplit: 0, mass: 1610, length: 4.88, width: 1.83, height: 1.37, wheelbase: 2.84, track: 1.52, wheelRadius: 0.33, frontBias: 0.54,
    idle: 680, redline: 6600, torque: 480, curve: [0.65, 0.82, 0.93, 1, 1, 0.97, 0.9, 0.76],
    gears: [3.4, 2.05, 1.42, 1.06, 0.82], final: 3.1, turboGain: 0.08, spool: 1,
    steerMax: 0.76, steerRate: 4.8, gripF: 1.14, gripR: 1.04, slideR: 0.8, springHz: 1.8, damping: 0.42, brake: 1.1, drag: 0.44,
    voice: { label: 'Cross-plane V8', firing: CROSS, pipes: [1.05, 1.18, 2.8], bite: 0.55, muffle: 0.38, intake: 0.4, mech: 0.12, uneven: 0.12, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.15 },
  },
  tofu: {
    id: 'tofu', kind: 'car', name: 'SUZUKI WAGON R+', maker: 'Suzuki', blurb: 'The tall box from Esztergom on tiny wheels. Slow, light, turns on a coin and carries a fridge.',
    drive: 'FWD', frontSplit: 1, mass: 930, length: 3.5, width: 1.62, height: 1.66, wheelbase: 2.36, track: 1.41, wheelRadius: 0.283, frontBias: 0.6,
    idle: 820, redline: 6600, torque: 132, curve: [0.5, 0.68, 0.84, 0.95, 1, 0.97, 0.9, 0.78],
    gears: [3.5, 1.95, 1.36, 1.03, 0.82], final: 4.2, turboGain: 0.06, spool: 1.6,
    steerMax: 0.76, steerRate: 5.8, gripF: 1.1, gripR: 0.95, slideR: 0.75, springHz: 1.75, damping: 0.42, brake: 1.02, drag: 0.5,
    voice: { label: 'I4 1.3', firing: even(4), pipes: [0.5, 0.56, 1.45], bite: 0.3, muffle: 0.68, intake: 0.22, mech: 0.6, uneven: 0.1, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.8, horn: [440, 554] },
  },
  tsubame: {
    id: 'tsubame', kind: 'car', name: 'SUZUKI SWIFT', maker: 'Suzuki', blurb: 'The round little hatch every street in Debrecen has one of. Stiff, eager and hard to upset.',
    drive: 'FWD', frontSplit: 1, mass: 1050, length: 3.72, width: 1.69, height: 1.5, wheelbase: 2.38, track: 1.47, wheelRadius: 0.298, frontBias: 0.62,
    idle: 860, redline: 7200, torque: 172, curve: [0.46, 0.62, 0.78, 0.9, 0.97, 1, 0.95, 0.84],
    gears: [3.4, 2.0, 1.42, 1.1, 0.88], final: 4.2, turboGain: 0.08, spool: 1.6,
    steerMax: 0.7, steerRate: 6.1, gripF: 1.19, gripR: 1.02, slideR: 0.75, springHz: 2.45, damping: 0.5, brake: 1.08, drag: 0.42,
    voice: { label: 'I4 1.5', firing: even(4), pipes: [0.34, 0.38, 0.95], bite: 0.72, muffle: 0.4, intake: 0.6, mech: 0.3, uneven: 0.05, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.85, horn: [415, 523] },
  },
  virgola: {
    id: 'virgola', kind: 'car', name: 'FIAT PUNTO GT', maker: 'Fiat', blurb: 'Nineties supermini with lamps up the pillars and a small angry turbo that arrives all at once.',
    drive: 'FWD', frontSplit: 1, mass: 990, length: 3.78, width: 1.64, height: 1.46, wheelbase: 2.45, track: 1.42, wheelRadius: 0.29, frontBias: 0.63,
    idle: 840, redline: 6500, torque: 168, curve: [0.36, 0.5, 0.76, 0.98, 1, 0.93, 0.82, 0.68],
    gears: [3.6, 2.1, 1.44, 1.08, 0.85], final: 3.7, turboGain: 0.36, spool: 1.1,
    steerMax: 0.7, steerRate: 5.5, gripF: 1.13, gripR: 0.97, slideR: 0.74, springHz: 2.0, damping: 0.44, brake: 1.04, drag: 0.4,
    voice: { label: 'I4 1.4 turbo', firing: even(4), pipes: [0.88, 0.62, 1.55], bite: 0.48, muffle: 0.34, intake: 0.45, mech: 0.45, uneven: 0.3, turbo: 0.7, whistleHz: 9800, flutter: 0.55, gain: 0.9, horn: [370, 466] },
  },
  arany: {
    id: 'arany', kind: 'car', name: 'VW PASSAT 1.9 PDTDI', maker: 'Volkswagen', blurb: 'Gold B5.5 with the pump-injector diesel. A calm family sedan until you rev it standing still.',
    drive: 'FWD', frontSplit: 1, mass: 1430, length: 4.7, width: 1.746, height: 1.46, wheelbase: 2.7, track: 1.51, wheelRadius: 0.316, frontBias: 0.6,
    idle: 850, redline: 4900, torque: 335, curve: [0.4, 0.66, 0.96, 1, 0.98, 0.9, 0.78, 0.6],
    gears: [3.78, 2.06, 1.35, 0.97, 0.74], final: 3.4, turboGain: 0.34, spool: 1.5,
    steerMax: 0.7, steerRate: 5.2, gripF: 1.13, gripR: 0.98, slideR: 0.75, springHz: 1.95, damping: 0.45, brake: 1.08, drag: 0.37,
    voice: { label: 'I4 1.9 PD diesel', firing: even(4), pipes: [0.7, 0.7, 2.65], bite: 0.74, muffle: 0.58, intake: 0.24, mech: 0.55, uneven: 0.13, turbo: 0.85, whistleHz: 9200, flutter: 0.7, gain: 0.78, diesel: 0.75, horn: [392, 494], beast: true },
  },
  supra: {
    id: 'supra', kind: 'car', name: 'TOYOTA SUPRA MK4', maker: 'Toyota', blurb: 'The A80 with an iron-block straight six and a straight pipe. You hear it two streets before you see it.',
    drive: 'RWD', frontSplit: 0, mass: 1530, length: 4.515, width: 1.81, height: 1.275, wheelbase: 2.55, track: 1.53, wheelRadius: 0.322, frontBias: 0.51,
    idle: 850, redline: 7400, torque: 352, curve: [0.4, 0.52, 0.72, 0.94, 1, 0.99, 0.94, 0.8],
    gears: [3.2, 2.0, 1.42, 1.08, 0.86, 0.7], final: 3.5, turboGain: 0.5, spool: 1.15,
    steerMax: 0.82, steerRate: 5.8, gripF: 1.19, gripR: 1.07, slideR: 0.8, springHz: 2.2, damping: 0.48, brake: 1.15, drag: 0.39,
    voice: { label: 'I6 3.0 twin-turbo', firing: even(6), pipes: [1.18, 1.18, 3.4], bite: 0.95, muffle: 0, intake: 0.62, mech: 0.12, uneven: 0.12, turbo: 1.25, whistleHz: 6200, flutter: 1, gain: 1.2, horn: [415, 523] },
  },
  charger: {
    id: 'charger', kind: 'car', name: 'CHARGER SRT HELLCAT', maker: 'Dodge', blurb: 'A family sedan with four doors, 707 hp and a supercharger that whines louder than the passengers.',
    drive: 'RWD', frontSplit: 0, mass: 2060, length: 5.1, width: 1.905, height: 1.48, wheelbase: 3.058, track: 1.61, wheelRadius: 0.352, frontBias: 0.54,
    idle: 720, redline: 6200, torque: 655, curve: [0.7, 0.86, 0.96, 1, 1, 0.98, 0.95, 0.88],
    gears: [4.1, 2.6, 1.8, 1.36, 1.05, 0.82], final: 2.7, turboGain: 0.36, spool: 9,
    steerMax: 0.76, steerRate: 4.8, gripF: 1.2, gripR: 1.13, slideR: 0.8, springHz: 1.95, damping: 0.46, brake: 1.16, drag: 0.46,
    voice: { label: 'V8 6.2 supercharged', firing: CROSS, pipes: [0.95, 1.12, 2.45], bite: 0.7, muffle: 0.2, intake: 0.55, mech: 0.16, uneven: 0.14, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.05, blower: { amp: 1, ratio: 2.36, air: 0.35 }, horn: [349, 440] },
  },
  challenger: {
    id: 'challenger', kind: 'car', name: 'CHALLENGER HELLCAT', maker: 'Dodge', blurb: 'Two doors, round lamps and seventies shoulders. The blower screams, the rear tyres give up.',
    drive: 'RWD', frontSplit: 0, mass: 2010, length: 5.02, width: 1.923, height: 1.45, wheelbase: 2.946, track: 1.61, wheelRadius: 0.352, frontBias: 0.56,
    idle: 750, redline: 6300, torque: 660, curve: [0.68, 0.84, 0.95, 1, 1, 0.99, 0.96, 0.9],
    gears: [3.9, 2.45, 1.72, 1.28, 1.0, 0.8], final: 2.85, turboGain: 0.38, spool: 9,
    steerMax: 0.8, steerRate: 4.9, gripF: 1.19, gripR: 1.11, slideR: 0.8, springHz: 1.9, damping: 0.44, brake: 1.14, drag: 0.48,
    voice: { label: 'V8 6.2 supercharged', firing: CROSS, pipes: [0.7, 0.92, 1.75], bite: 0.85, muffle: 0.1, intake: 0.4, mech: 0.16, uneven: 0.2, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.02, blower: { amp: 1.1, ratio: 2.72, air: 0.2 }, horn: [330, 415] },
  },
  trackhawk: {
    id: 'trackhawk', kind: 'car', name: 'JEEP TRACKHAWK SRT', maker: 'Jeep', blurb: 'Grand Cherokee with the Hellcat engine and four driven wheels. Two and a half tonnes that leave like a slingshot.',
    drive: 'AWD', frontSplit: 0.36, mass: 2430, length: 4.82, width: 1.943, height: 1.725, wheelbase: 2.914, track: 1.64, wheelRadius: 0.382, frontBias: 0.55,
    idle: 700, redline: 6200, torque: 650, curve: [0.7, 0.86, 0.96, 1, 1, 0.97, 0.93, 0.85],
    gears: [4.3, 2.75, 1.9, 1.42, 1.1, 0.88], final: 3.1, turboGain: 0.35, spool: 9,
    steerMax: 0.7, steerRate: 4.7, gripF: 1.15, gripR: 1.07, slideR: 0.77, springHz: 1.8, damping: 0.5, brake: 1.12, drag: 0.66, wheelI: 2.2,
    voice: { label: 'V8 6.2 supercharged', firing: CROSS, pipes: [1.25, 1.42, 3.2], bite: 0.6, muffle: 0.34, intake: 0.75, mech: 0.2, uneven: 0.1, turbo: 0, whistleHz: 0, flutter: 0, gain: 1, blower: { amp: 0.95, ratio: 2.05, air: 0.6 }, horn: [311, 392] },
  },
  m5: {
    id: 'm5', kind: 'car', name: 'BMW M5 E60 V12', maker: 'BMW', blurb: 'The E60 M5 with twelve cylinders under the bonnet instead of ten. Howls to eight thousand.',
    drive: 'RWD', frontSplit: 0, mass: 1790, length: 4.855, width: 1.846, height: 1.469, wheelbase: 2.889, track: 1.57, wheelRadius: 0.338, frontBias: 0.53,
    idle: 780, redline: 8200, torque: 560, curve: [0.55, 0.72, 0.85, 0.94, 1, 1, 0.96, 0.86],
    gears: [3.9, 2.55, 1.8, 1.36, 1.08, 0.88], final: 3.4, turboGain: 0.08, spool: 1.7,
    steerMax: 0.76, steerRate: 5.4, gripF: 1.21, gripR: 1.12, slideR: 0.8, springHz: 2.15, damping: 0.5, brake: 1.16, drag: 0.42,
    voice: { label: 'V12 6.0 NA', firing: even(12, (i) => (i % 2 ? 1 : 0)), pipes: [0.4, 0.44, 1.1], bite: 0.78, muffle: 0.12, intake: 0.7, mech: 0.22, uneven: 0.03, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.05, horn: [392, 494] },
  },
  octavia: {
    id: 'octavia', kind: 'car', name: 'ŠKODA OCTAVIA RS', maker: 'Škoda', blurb: 'First-generation RS with the twenty-valve turbo. Looks like a taxi, leaves like one that is late.',
    drive: 'FWD', frontSplit: 1, mass: 1380, length: 4.51, width: 1.731, height: 1.43, wheelbase: 2.512, track: 1.5, wheelRadius: 0.316, frontBias: 0.61,
    idle: 860, redline: 6600, torque: 212, curve: [0.42, 0.62, 0.92, 1, 1, 0.97, 0.9, 0.74],
    gears: [3.5, 2.06, 1.44, 1.1, 0.88], final: 3.75, turboGain: 0.38, spool: 1.6,
    steerMax: 0.7, steerRate: 5.4, gripF: 1.15, gripR: 0.99, slideR: 0.75, springHz: 2.05, damping: 0.46, brake: 1.08, drag: 0.28,
    voice: { label: 'I4 1.8 T 20V', firing: even(4), pipes: [1.12, 1.12, 2.5], bite: 0.72, muffle: 0.36, intake: 0.24, mech: 0.12, uneven: 0.06, turbo: 0.8, whistleHz: 7900, flutter: 0.45, gain: 0.95, horn: [415, 494] },
  },
  matiz: {
    id: 'matiz', kind: 'car', name: 'DAEWOO MATIZ', maker: 'Daewoo', blurb: 'Three cylinders, 52 horses and big round eyes. Parks anywhere, overtakes nothing.',
    drive: 'FWD', frontSplit: 1, mass: 790, length: 3.495, width: 1.495, height: 1.485, wheelbase: 2.34, track: 1.3, wheelRadius: 0.268, frontBias: 0.62,
    idle: 900, redline: 6200, torque: 86, curve: [0.52, 0.7, 0.85, 0.95, 1, 0.98, 0.92, 0.8],
    gears: [3.82, 2.2, 1.5, 1.12, 0.9], final: 4.4, turboGain: 0.05, spool: 1.6,
    steerMax: 0.76, steerRate: 5.9, gripF: 1.08, gripR: 0.94, slideR: 0.75, springHz: 1.85, damping: 0.44, brake: 1.0, drag: 0.36,
    voice: { label: 'I3 0.8', firing: even(3), pipes: [0.38, 0.38, 1.25], bite: 0.4, muffle: 0.6, intake: 0.35, mech: 0.7, uneven: 0.18, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.82, horn: [494, 494] },
  },
  golf4: {
    id: 'golf4', kind: 'car', name: 'VW GOLF 4 R32', maker: 'Volkswagen', blurb: 'The fat-pillared Mk4 with a narrow-angle six that growls through two pipes in the middle.',
    drive: 'AWD', frontSplit: 0.46, mass: 1480, length: 4.176, width: 1.735, height: 1.43, wheelbase: 2.511, track: 1.51, wheelRadius: 0.316, frontBias: 0.6,
    idle: 800, redline: 7000, torque: 318, curve: [0.6, 0.76, 0.9, 1, 1, 0.98, 0.93, 0.82],
    gears: [3.36, 2.09, 1.47, 1.1, 0.87, 0.73], final: 3.9, turboGain: 0.06, spool: 1.6,
    steerMax: 0.68, steerRate: 5.4, gripF: 1.2, gripR: 1.05, slideR: 0.77, springHz: 2.15, damping: 0.48, brake: 1.12, drag: 0.35,
    // Fifteen degrees between the rows: the two sets of runners differ in length, hence the uneven warble.
    voice: { label: 'VR6 3.2', firing: even(6, (i) => (i % 2 ? 1 : 0)), pipes: [0.52, 0.98, 1.5], bite: 0.56, muffle: 0.26, intake: 0.7, mech: 0.24, uneven: 0.2, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.05, horn: [392, 494] },
  },
  golf5: {
    id: 'golf5', kind: 'car', name: 'VW GOLF 5 GTI', maker: 'Volkswagen', blurb: 'Honeycomb nose, red stripe, tartan seats. The one that made the GTI good again.',
    drive: 'FWD', frontSplit: 1, mass: 1340, length: 4.216, width: 1.759, height: 1.466, wheelbase: 2.578, track: 1.53, wheelRadius: 0.318, frontBias: 0.61,
    idle: 820, redline: 6900, torque: 224, curve: [0.46, 0.7, 0.98, 1, 1, 0.98, 0.92, 0.78],
    gears: [3.36, 2.09, 1.47, 1.1, 0.88, 0.75], final: 3.95, turboGain: 0.34, spool: 2.0,
    steerMax: 0.7, steerRate: 5.8, gripF: 1.2, gripR: 1.02, slideR: 0.75, springHz: 2.3, damping: 0.5, brake: 1.12, drag: 0.29,
    voice: { label: 'I4 2.0 TFSI', firing: even(4), pipes: [0.5, 0.5, 0.7], bite: 0.7, muffle: 0.4, intake: 0.85, mech: 0.3, uneven: 0.04, turbo: 0.7, whistleHz: 9400, flutter: 0.3, gain: 0.95, horn: [440, 523] },
  },
  golf6: {
    id: 'golf6', kind: 'car', name: 'VW GOLF 6 GTD', maker: 'Volkswagen', blurb: 'The diesel in GTI clothes. All the shove is between two and four thousand, and it sips.',
    drive: 'FWD', frontSplit: 1, mass: 1360, length: 4.199, width: 1.786, height: 1.469, wheelbase: 2.578, track: 1.53, wheelRadius: 0.318, frontBias: 0.62,
    idle: 800, redline: 5100, torque: 282, curve: [0.42, 0.72, 1, 1, 0.98, 0.92, 0.82, 0.64],
    gears: [3.77, 2.09, 1.32, 0.98, 0.78, 0.65], final: 3.55, turboGain: 0.32, spool: 1.7,
    steerMax: 0.7, steerRate: 5.6, gripF: 1.18, gripR: 1.01, slideR: 0.75, springHz: 2.25, damping: 0.5, brake: 1.11, drag: 0.28,
    voice: { label: 'I4 2.0 TDI diesel', firing: even(4), pipes: [0.46, 0.46, 2.1], bite: 0.4, muffle: 0.5, intake: 0.3, mech: 0.4, uneven: 0.03, turbo: 0.9, whistleHz: 8500, flutter: 0.35, gain: 0.95, diesel: 0.38, horn: [440, 554] },
  },
  golf7: {
    id: 'golf7', kind: 'car', name: 'VW GOLF 7 R', maker: 'Volkswagen', blurb: 'Three hundred horses, four driven wheels, four pipes. Farts on every upshift, as it should.',
    drive: 'AWD', frontSplit: 0.52, mass: 1480, length: 4.276, width: 1.799, height: 1.436, wheelbase: 2.626, track: 1.54, wheelRadius: 0.322, frontBias: 0.6,
    idle: 820, redline: 7000, torque: 296, curve: [0.44, 0.7, 0.98, 1, 1, 0.99, 0.95, 0.82],
    gears: [3.4, 2.15, 1.52, 1.14, 0.9, 0.76], final: 3.9, turboGain: 0.4, spool: 1.9,
    steerMax: 0.7, steerRate: 5.9, gripF: 1.2, gripR: 1.1, slideR: 0.77, springHz: 2.35, damping: 0.52, brake: 1.15, drag: 0.34,
    voice: { label: 'I4 2.0 TSI', firing: even(4), pipes: [0.8, 0.8, 0.82], bite: 0.88, muffle: 0.24, intake: 0.5, mech: 0.2, uneven: 0.14, turbo: 0.95, whistleHz: 7000, flutter: 0.6, gain: 1.02, horn: [466, 587] },
  },
  lada: {
    id: 'lada', kind: 'car', name: 'LADA 2107', maker: 'VAZ', blurb: 'The chrome-nosed Zhiguli. Rear-drive, light, no assistance of any kind, and it slides at bicycle speed.',
    drive: 'RWD', frontSplit: 0, mass: 1040, length: 4.145, width: 1.62, height: 1.44, wheelbase: 2.424, track: 1.35, wheelRadius: 0.295, frontBias: 0.54,
    idle: 780, redline: 6000, torque: 142, curve: [0.58, 0.78, 0.94, 1, 0.99, 0.94, 0.85, 0.7],
    gears: [3.67, 2.1, 1.43, 1.08, 0.88], final: 4.1, turboGain: 0.05, spool: 1.5,
    steerMax: 0.84, steerRate: 4.9, gripF: 1.06, gripR: 0.93, slideR: 0.79, springHz: 1.65, damping: 0.38, brake: 0.98, drag: 0.5,
    voice: { label: 'I4 1.5 carburettor', firing: even(4), pipes: [0.8, 1.06, 0.62], bite: 0.24, muffle: 0.2, intake: 0.95, mech: 0.95, uneven: 0.27, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.92, horn: [349, 370] },
  },
  astra: {
    id: 'astra', kind: 'car', name: 'OPEL ASTRA G', maker: 'Opel', blurb: 'Half the car park at any Hungarian supermarket. Galvanised, honest and never in a hurry.',
    drive: 'FWD', frontSplit: 1, mass: 1130, length: 4.11, width: 1.709, height: 1.425, wheelbase: 2.614, track: 1.47, wheelRadius: 0.305, frontBias: 0.61,
    idle: 830, redline: 6500, torque: 176, curve: [0.5, 0.68, 0.84, 0.95, 1, 0.99, 0.93, 0.8],
    gears: [3.58, 2.05, 1.42, 1.08, 0.86], final: 4.0, turboGain: 0.06, spool: 1.6,
    steerMax: 0.7, steerRate: 5.4, gripF: 1.12, gripR: 0.97, slideR: 0.75, springHz: 1.95, damping: 0.44, brake: 1.04, drag: 0.32,
    voice: { label: 'I4 1.6 16V', firing: even(4), pipes: [0.36, 0.36, 2.35], bite: 0.36, muffle: 0.68, intake: 0.3, mech: 0.34, uneven: 0.08, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.88, horn: [370, 440] },
  },
  kurier: {
    id: 'kurier', kind: 'van', name: 'VW TRANSPORTER POSTA', maker: 'Volkswagen', blurb: 'Magyar Posta T5 with a five-cylinder diesel. The parcels are strapped down. Probably.',
    drive: 'FWD', frontSplit: 1, mass: 2050, length: 4.89, width: 1.9, height: 1.95, wheelbase: 3.0, track: 1.62, wheelRadius: 0.335, frontBias: 0.57,
    idle: 780, redline: 4600, torque: 330, curve: [0.45, 0.72, 0.96, 1, 1, 0.92, 0.8, 0.6],
    gears: [3.9, 2.2, 1.42, 1.0, 0.76], final: 3.6, turboGain: 0.28, spool: 1.3,
    steerMax: 0.7, steerRate: 4.6, gripF: 1.08, gripR: 0.95, slideR: 0.76, springHz: 1.7, damping: 0.42, brake: 1.0, drag: 0.72, wheelI: 2.2,
    voice: { label: 'I5 turbodiesel', firing: even(5), pipes: [0.9, 0.9, 2.4], bite: 0.6, muffle: 0.62, intake: 0.2, mech: 0.7, uneven: 0.08, turbo: 0.55, whistleHz: 8300, flutter: 0.1, gain: 0.95, diesel: 0.9, horn: [349, 440] },
  },
  bardi: {
    id: 'bardi', kind: 'van', name: 'VW CADDY BÁRDI AUTÓ', maker: 'Volkswagen', blurb: 'Bárdi Autó delivery van on plain steel wheels. The brake pads in the back were due an hour ago.',
    drive: 'FWD', frontSplit: 1, mass: 1490, length: 4.406, width: 1.794, height: 1.82, wheelbase: 2.681, track: 1.54, wheelRadius: 0.317, frontBias: 0.59,
    idle: 820, redline: 4800, torque: 262, curve: [0.38, 0.62, 0.94, 1, 1, 0.94, 0.84, 0.66],
    gears: [3.78, 2.12, 1.36, 0.97, 0.77], final: 3.65, turboGain: 0.24, spool: 1.7,
    steerMax: 0.7, steerRate: 5.1, gripF: 1.1, gripR: 0.95, slideR: 0.75, springHz: 1.85, damping: 0.44, brake: 1.04, drag: 0.49, wheelI: 1.5,
    voice: { label: 'I4 1.6 TDI diesel', firing: even(4), pipes: [0.55, 0.5, 1.85], bite: 0.5, muffle: 0.66, intake: 0.34, mech: 0.62, uneven: 0.05, turbo: 0.65, whistleHz: 7400, flutter: 0.2, gain: 0.88, diesel: 0.6, horn: [392, 523] },
  },
  gls: {
    id: 'gls', kind: 'van', name: 'MB SPRINTER GLS', maker: 'Mercedes-Benz', blurb: 'GLS courier van, tall, long and rear-wheel drive. Ninety parcels to go and the shift ends at five.',
    drive: 'RWD', frontSplit: 0, mass: 2380, length: 5.86, width: 1.99, height: 2.56, wheelbase: 3.665, track: 1.7, wheelRadius: 0.352, frontBias: 0.53,
    idle: 740, redline: 4400, torque: 420, curve: [0.46, 0.76, 1, 1, 0.99, 0.9, 0.78, 0.6],
    gears: [4.1, 2.3, 1.48, 1.02, 0.78], final: 3.7, turboGain: 0.3, spool: 1.2,
    steerMax: 0.76, steerRate: 4.4, gripF: 1.07, gripR: 0.93, slideR: 0.77, springHz: 1.6, damping: 0.44, brake: 0.98, drag: 0.86, wheelI: 2.6,
    voice: { label: 'I4 2.1 CDI diesel', firing: even(4), pipes: [1.05, 0.95, 2.95], bite: 0.66, muffle: 0.54, intake: 0.16, mech: 0.78, uneven: 0.18, turbo: 0.45, whistleHz: 6300, flutter: 0, gain: 0.95, diesel: 1, horn: [330, 415] },
  },
  hajdu: {
    id: 'hajdu', kind: 'bus', name: 'VOLVO ALFA CÍVIS 12', maker: 'Volvo / Alfa Busz', blurb: 'Twelve metres of DKV low-floor city bus in blue and white. Yes, it drifts. No, it does not stop.',
    drive: 'RWD', frontSplit: 0, mass: 10800, length: 12, width: 2.55, height: 3.05, wheelbase: 5.9, track: 2.12, wheelRadius: 0.48, frontBias: 0.4,
    idle: 560, redline: 2500, torque: 1250, curve: [0.5, 0.78, 0.98, 1, 1, 0.94, 0.85, 0.68],
    gears: [3.43, 2.01, 1.42, 1.0], final: 4.7, turboGain: 0.3, spool: 1.0,
    steerMax: 0.86, steerRate: 3.4, gripF: 1.04, gripR: 0.93, slideR: 0.78, springHz: 1.35, damping: 0.5, brake: 0.95, drag: 3.6, wheelI: 14, coast: 160,
    voice: { label: 'I6 bus diesel', firing: even(6), pipes: [1.5, 1.62, 3.7], bite: 0.4, muffle: 0.72, intake: 0.16, mech: 0.5, uneven: 0.05, turbo: 0.6, whistleHz: 5200, flutter: 0, gain: 1.15, diesel: 0.55, air: true, horn: [277, 349] },
  },
  villam: {
    id: 'villam', kind: 'scooter', name: 'KUKIRIN G2', maker: 'KuKirin', blurb: 'Folding electric scooter: 800 W hub motor, springs at both ends, fat ten-inch tyres. The Rev key hops.',
    drive: 'RWD', frontSplit: 0, mass: 105, length: 1.26, width: 0.66, height: 1.26, wheelbase: 1.0, track: 0.4, wheelRadius: 0.128, frontBias: 0.46,
    idle: 0, redline: 4300, torque: 10.5, curve: [1, 1, 1, 0.96, 0.86, 0.68, 0.36, 0],
    gears: [1], final: 4, turboGain: 0, spool: 1,
    steerMax: 0.62, steerRate: 5, gripF: 1.02, gripR: 0.92, slideR: 0.8, springHz: 2.5, damping: 0.5, brake: 0.8, drag: 0.42, wheelI: 0.02, coast: 0.6,
    voice: { label: '800 W hub motor', firing: [], pipes: [0.5, 0.5, 1], bite: 0, muffle: 1, intake: 0, mech: 0, uneven: 0, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.9, electric: true, horn: [2150, 2150] },
  },
};

/** Share of full boost the engine can make at a share of its redline. A turbo has to wake up first, a supercharger hangs on the crank. */
export const pressure = (s: CarSpec, f: number) => (s.voice.blower ? 0.55 + 0.45 * smoothstep(0.1, 0.6, f) : smoothstep(0.28, 0.58, f));

/** Where the driver gets out, in vehicle space: left is +x, forward is +z. Buses use the front door, on the kerb side. */
export function doorOf(s: CarSpec): { x: number; z: number } {
  return s.kind === 'bus' ? { x: -(s.width / 2 + 0.55), z: s.wheelbase / 2 + 1.75 } : s.kind === 'van' ? { x: s.width / 2 + 0.6, z: s.wheelbase / 2 - 0.55 } : s.kind === 'scooter' ? { x: 0.5, z: -0.1 } : { x: s.width / 2 + 0.65, z: 0 };
}
