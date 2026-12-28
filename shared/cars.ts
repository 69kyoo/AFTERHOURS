/** The six fictional cars: driving character, drivetrain and engine voice. Body shape lives in the client. */
export const CAR_IDS = ['raijin', 'falke', 'suzume', 'kitsune', 'boreal', 'stern'] as const;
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
}

export interface CarSpec {
  id: CarId; name: string; maker: string; blurb: string;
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
  voice: EngineVoice;
}

const even = (n: number, bank: (i: number) => 0 | 1 = () => 0): [number, 0 | 1][] =>
  Array.from({ length: n }, (_, i) => [(720 / n) * i, bank(i)]);

export const CARS: Record<CarId, CarSpec> = {
  raijin: {
    id: 'raijin', name: 'RAIJIN GT-X', maker: 'Hayato', blurb: 'Twin-turbo straight six. All-wheel drive with a rear bias and a brutal top end.',
    drive: 'AWD', frontSplit: 0.26, mass: 1480, length: 4.6, width: 1.79, height: 1.33, wheelbase: 2.66, track: 1.5, wheelRadius: 0.325, frontBias: 0.55,
    idle: 950, redline: 8200, torque: 372, curve: [0.4, 0.55, 0.72, 0.9, 1, 1, 0.94, 0.8],
    gears: [3.3, 2.1, 1.5, 1.14, 0.9, 0.74], final: 3.7, turboGain: 0.42, spool: 1.25,
    steerMax: 0.66, steerRate: 5.2, gripF: 1.16, gripR: 1.1, slideR: 0.8, springHz: 2.3, damping: 0.5, brake: 1.15, drag: 0.42,
    voice: { label: 'I6 twin-turbo', firing: even(6, (i) => (i % 2 ? 1 : 0)), pipes: [0.62, 0.7, 2.3], bite: 0.62, muffle: 0.42, intake: 0.35, mech: 0.2, uneven: 0.05, turbo: 1, whistleHz: 7200, flutter: 0.9, gain: 1 },
  },
  falke: {
    id: 'falke', name: 'FALKE 328S', maker: 'Adler', blurb: 'Naturally aspirated straight six, perfect balance. The honest rear-drive sedan.',
    drive: 'RWD', frontSplit: 0, mass: 1350, length: 4.43, width: 1.71, height: 1.37, wheelbase: 2.7, track: 1.44, wheelRadius: 0.315, frontBias: 0.51,
    idle: 800, redline: 7400, torque: 335, curve: [0.55, 0.72, 0.86, 0.95, 1, 0.98, 0.93, 0.82],
    gears: [4.0, 2.45, 1.66, 1.24, 1, 0.83], final: 3.3, turboGain: 0.1, spool: 1.6,
    steerMax: 0.74, steerRate: 5.6, gripF: 1.13, gripR: 1.03, slideR: 0.8, springHz: 2.1, damping: 0.46, brake: 1.1, drag: 0.4,
    voice: { label: 'I6 NA', firing: even(6), pipes: [0.95, 0.95, 1.7], bite: 0.42, muffle: 0.3, intake: 0.62, mech: 0.25, uneven: 0.03, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.95 },
  },
  suzume: {
    id: 'suzume', name: 'SUZUME TYPE-S', maker: 'Mikado', blurb: 'Tiny, light, front-wheel drive, and it screams to 9000. Yank the handbrake.',
    drive: 'FWD', frontSplit: 1, mass: 1060, length: 4.12, width: 1.69, height: 1.36, wheelbase: 2.6, track: 1.46, wheelRadius: 0.3, frontBias: 0.61,
    idle: 1000, redline: 9000, torque: 226, curve: [0.45, 0.6, 0.72, 0.82, 0.86, 0.96, 1, 0.96],
    gears: [3.25, 2.1, 1.5, 1.16, 0.93, 0.8], final: 4.5, turboGain: 0.1, spool: 1.7,
    steerMax: 0.68, steerRate: 6.4, gripF: 1.2, gripR: 1.0, slideR: 0.74, springHz: 2.6, damping: 0.5, brake: 1.1, drag: 0.37,
    voice: { label: 'I4 high-rev', firing: even(4), pipes: [0.42, 0.42, 1.15], bite: 0.85, muffle: 0.16, intake: 0.85, mech: 0.4, uneven: 0.04, turbo: 0, whistleHz: 0, flutter: 0, gain: 0.85 },
  },
  kitsune: {
    id: 'kitsune', name: 'KITSUNE 200K', maker: 'Hayato', blurb: 'The drift coupe. Light nose, huge steering lock, turbo four with a rude flutter.',
    drive: 'RWD', frontSplit: 0, mass: 1220, length: 4.45, width: 1.73, height: 1.28, wheelbase: 2.52, track: 1.48, wheelRadius: 0.312, frontBias: 0.53,
    idle: 900, redline: 7800, torque: 300, curve: [0.38, 0.5, 0.7, 0.94, 1, 0.98, 0.9, 0.76],
    gears: [3.35, 2.05, 1.42, 1.08, 0.86], final: 3.9, turboGain: 0.46, spool: 1.5,
    steerMax: 0.88, steerRate: 6.6, gripF: 1.2, gripR: 1.0, slideR: 0.79, springHz: 2.2, damping: 0.46, brake: 1.05, drag: 0.38,
    voice: { label: 'I4 turbo', firing: even(4), pipes: [0.78, 0.78, 2.0], bite: 0.7, muffle: 0.3, intake: 0.3, mech: 0.35, uneven: 0.09, turbo: 0.95, whistleHz: 8800, flutter: 1, gain: 0.95 },
  },
  boreal: {
    id: 'boreal', name: 'BOREAL S-RALLY', maker: 'Northstar', blurb: 'Boxer four, unequal headers, symmetrical all-wheel drive. Rumbles at any speed.',
    drive: 'AWD', frontSplit: 0.4, mass: 1390, length: 4.42, width: 1.74, height: 1.43, wheelbase: 2.54, track: 1.49, wheelRadius: 0.32, frontBias: 0.57,
    idle: 780, redline: 7600, torque: 355, curve: [0.42, 0.6, 0.86, 1, 1, 0.93, 0.84, 0.7],
    gears: [3.45, 2.1, 1.48, 1.1, 0.86, 0.72], final: 3.9, turboGain: 0.4, spool: 1.8,
    steerMax: 0.7, steerRate: 5.6, gripF: 1.17, gripR: 1.09, slideR: 0.78, springHz: 1.9, damping: 0.42, brake: 1.12, drag: 0.45,
    // Unequal-length boxer: same-bank cylinders fire back to back and one bank has a much longer runner.
    voice: { label: 'Boxer 4 turbo', firing: [[0, 0], [180, 0], [360, 1], [540, 1]], pipes: [0.55, 1.32, 1.9], bite: 0.5, muffle: 0.46, intake: 0.25, mech: 0.22, uneven: 0.24, turbo: 0.8, whistleHz: 6300, flutter: 0.75, gain: 1.1 },
  },
  stern: {
    id: 'stern', name: 'STERN 500 COUPE', maker: 'Adler', blurb: 'Old-money V8 grand tourer. Heavy, lazy, endless torque and long smoky slides.',
    drive: 'RWD', frontSplit: 0, mass: 1610, length: 4.62, width: 1.81, height: 1.33, wheelbase: 2.72, track: 1.52, wheelRadius: 0.33, frontBias: 0.54,
    idle: 680, redline: 6600, torque: 480, curve: [0.65, 0.82, 0.93, 1, 1, 0.97, 0.9, 0.76],
    gears: [3.4, 2.05, 1.42, 1.06, 0.82], final: 3.1, turboGain: 0.08, spool: 1,
    steerMax: 0.76, steerRate: 4.8, gripF: 1.14, gripR: 1.04, slideR: 0.8, springHz: 1.8, damping: 0.42, brake: 1.1, drag: 0.44,
    // Cross-plane V8: the L-R-L-L-R-R-L-R bank order is what makes the burble.
    voice: { label: 'Cross-plane V8', firing: [[0, 0], [90, 1], [180, 0], [270, 0], [360, 1], [450, 1], [540, 0], [630, 1]], pipes: [1.05, 1.18, 2.8], bite: 0.55, muffle: 0.38, intake: 0.4, mech: 0.12, uneven: 0.12, turbo: 0, whistleHz: 0, flutter: 0, gain: 1.15 },
  },
};
