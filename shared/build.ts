import { CAR_IDS, CARS, type CarId, type CarSpec, type Kind } from './cars.ts';
import { clamp, rng } from './math.ts';

/**
 * A vehicle build is a flat record so it validates, diffs and syncs trivially.
 * FIELDS is the single source of truth: the server's sanitiser, the garage UI and the tests all read it.
 */
type NumField = { kind: 'num'; min: number; max: number; step: number; def: number; label: string; group: string };
type OptField = { kind: 'opt'; options: string[]; def: number; label: string; group: string };
type ColField = { kind: 'color'; def: string; label: string; group: string };
type BoolField = { kind: 'bool'; def: boolean; label: string; group: string };
export type Field = NumField | OptField | ColField | BoolField;

const num = (group: string, label: string, min: number, max: number, def: number, step = 0.01): NumField => ({ kind: 'num', group, label, min, max, def, step });
const opt = (group: string, label: string, options: string[], def = 0): OptField => ({ kind: 'opt', group, label, options, def });
const col = (group: string, label: string, def: string): ColField => ({ kind: 'color', group, label, def });
const bool = (group: string, label: string, def: boolean): BoolField => ({ kind: 'bool', group, label, def });

export const RIMS = ['Kanto 5', 'Deep Six', 'Mesh BBQ', 'Turbofan', 'Split 10', 'Tri-Blade', 'Star 7', 'Steelie'];
const LVL = ['Stock', 'Street', 'Pro', 'Extreme'];

export const FIELDS = {
  frontBumper: opt('BODY', 'Front bumper', ['Stock', 'Street lip', 'Aggro GT', 'Drift canard'], 1),
  rearBumper: opt('BODY', 'Rear bumper', ['Stock', 'Street', 'Diffuser', 'Cut-out'], 1),
  skirts: opt('BODY', 'Side skirts', ['Stock', 'Slab', 'Winged', 'Vented'], 1),
  widebody: opt('BODY', 'Widebody / fenders', ['Stock', 'Rolled flares', 'Bolt-on wide'], 0),
  spoiler: opt('BODY', 'Spoiler', ['None', 'Ducktail', 'Street wing', 'GT wing', 'Twin deck', 'Swan neck'], 2),
  hood: opt('BODY', 'Hood', ['Stock', 'Vented', 'Cowl scoop', 'Carbon'], 0),
  roof: opt('BODY', 'Roof', ['Clean', 'Scoop', 'Roof rack', 'Vortex fins'], 0),
  mirrors: opt('BODY', 'Mirrors', ['Stock', 'Aero', 'Carbon stalk'], 0),
  exhaust: opt('BODY', 'Exhaust tips', ['Single', 'Big can', 'Dual', 'Quad', 'Side exit'], 1),
  headlights: opt('BODY', 'Headlights', ['Stock', 'Smoked', 'Angel ring', 'Sleepy eye'], 0),
  taillights: opt('BODY', 'Taillights', ['Stock', 'Round', 'Full bar', 'Smoked'], 0),

  badge: opt('BODY', 'Front badge', ['Fitted', 'Removed'], 0),

  rimF: opt('WHEELS', 'Front rim', RIMS, 0), rimR: opt('WHEELS', 'Rear rim', RIMS, 0),
  rimColor: col('WHEELS', 'Rim colour', '#c9ccd4'), lipColor: col('WHEELS', 'Lip colour', '#eceff5'),
  sizeF: num('WHEELS', 'Front size (in)', 15, 20, 18, 1), sizeR: num('WHEELS', 'Rear size (in)', 15, 20, 18, 1),
  dishF: num('WHEELS', 'Front dish', 0, 1, 0.45), dishR: num('WHEELS', 'Rear dish', 0, 1, 0.8),
  tyreWF: num('WHEELS', 'Front tyre width', 195, 285, 225, 10), tyreWR: num('WHEELS', 'Rear tyre width', 195, 325, 255, 10),
  profile: num('WHEELS', 'Tyre stretch', 0, 1, 0.4),

  paint: col('PAINT', 'Main colour', '#d8d9e2'), paint2: col('PAINT', 'Second colour', '#16161c'),
  finish: opt('PAINT', 'Finish', ['Gloss', 'Metallic', 'Matte', 'Pearlescent', 'Metal flake'], 1),
  pearl: col('PAINT', 'Pearl flip', '#6a3cff'),
  twoTone: opt('PAINT', 'Two-tone', ['Off', 'Lower half', 'Black roof', 'Fade back'], 0),
  livery: opt('PAINT', 'Livery', ['Service', 'Plain'], 0),

  heightF: num('STANCE', 'Front ride height', -0.09, 0.04, -0.045, 0.005), heightR: num('STANCE', 'Rear ride height', -0.09, 0.04, -0.04, 0.005),
  camberF: num('STANCE', 'Front camber', -14, 0, -5, 0.5), camberR: num('STANCE', 'Rear camber', -14, 0, -4, 0.5),
  offsetF: num('STANCE', 'Front offset / track', -0.02, 0.09, 0.02, 0.005), offsetR: num('STANCE', 'Rear offset / track', -0.02, 0.09, 0.025, 0.005),
  stiffness: num('STANCE', 'Suspension stiffness', 0, 1, 0.5),

  headColor: col('LIGHTS', 'Headlight colour', '#dfe8ff'),
  underglow: bool('LIGHTS', 'Underglow', false), glowColor: col('LIGHTS', 'Underglow colour', '#7a2cff'),
  interior: bool('LIGHTS', 'Interior light', false), interiorColor: col('LIGHTS', 'Interior colour', '#2f7bff'),
  neon: bool('LIGHTS', 'Grille / sill neon', false), neonColor: col('LIGHTS', 'Neon colour', '#ff2d6f'),
  purgeColor: opt('LIGHTS', 'Purge vapour', ['White', 'Blue', 'Violet'], 1),

  engine: opt('PERFORMANCE', 'Engine', LVL), turbo: opt('PERFORMANCE', 'Turbo', LVL), exhaustP: opt('PERFORMANCE', 'Exhaust', LVL),
  trans: opt('PERFORMANCE', 'Transmission', LVL), susp: opt('PERFORMANCE', 'Suspension', LVL), tires: opt('PERFORMANCE', 'Tyres', LVL),
  brakes: opt('PERFORMANCE', 'Brakes', LVL), ecu: opt('PERFORMANCE', 'ECU', LVL),
  finalDrive: num('PERFORMANCE', 'Final drive', -1, 1, 0, 0.1),
  launchRpm: num('PERFORMANCE', 'Launch control rpm', 2500, 7500, 4500, 100),
  antilag: bool('PERFORMANCE', 'Anti-lag', false),
} as const satisfies Record<string, Field>;

export type FieldKey = keyof typeof FIELDS;

const BOXY: FieldKey[] = ['badge', 'frontBumper', 'rearBumper', 'skirts', 'widebody', 'spoiler', 'hood', 'roof', 'mirrors', 'exhaust', 'headlights', 'taillights', 'twoTone', 'neon', 'neonColor'];
const RIDER: FieldKey[] = ['rimColor', 'paint', 'paint2', 'finish', 'pearl', 'livery', 'stiffness', 'headColor', 'underglow', 'glowColor', 'engine', 'susp', 'tires', 'brakes', 'ecu'];
/** Whether an option does anything on this sort of vehicle. The garage only shows the ones that do. */
export const fits = (kind: Kind, k: FieldKey) => (kind === 'car' ? k !== 'livery' : kind === 'scooter' ? RIDER.includes(k) : !BOXY.includes(k));
/** Scooters have nowhere to put a vinyl, and nobody reads the roof of a bus. */
export const takesVinyls = (kind: Kind) => kind !== 'scooter';
type FieldValue<F> = F extends { kind: 'color' } ? string : F extends { kind: 'bool' } ? boolean : number;
export type BuildValues = { -readonly [K in FieldKey]: FieldValue<(typeof FIELDS)[K]> };

export const VINYLS = ['Racing stripe', 'Tribal claw', 'Flames', 'Shards', 'Lightning', 'Splash', 'Roundel', 'Star', 'Checkers', 'AFTERHOURS', 'NIGHT CREW', 'DEBRECEN', 'Number'] as const;
export const MAX_VINYLS = 8;
export interface Vinyl { id: number; x: number; y: number; scale: number; rot: number; color: string; /** 0 both sides, 1 top */ face: number; text: string }
export interface VehicleBuild { car: CarId; name: string; v: BuildValues; vinyls: Vinyl[] }

const HEX = /^#[0-9a-f]{6}$/i;
const cleanText = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[^\p{L}\p{N} _.\-!#+]/gu, '').slice(0, max) : '');
export { cleanText };

export function defaultValues(): BuildValues {
  const o: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(FIELDS)) o[k] = f.def;
  return o as BuildValues;
}

const n = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : d);

/** Coerces anything into a legal build. The server runs this on every build a client submits. */
/** Builds saved before the cars got their real names fall back to the current default name. */
const OLD_NAMES = ['RAIJIN GT-X', 'FALKE 328S', 'SUZUME TYPE-S', 'KITSUNE 200K', 'BOREAL S-RALLY', 'STERN 500 COUPE', 'VW PASSAT 1.9 TDI', 'VW PASSAT 1.9 PD'], rename = (s: string) => (OLD_NAMES.includes(s) ? '' : s);
export function sanitizeBuild(raw: unknown, fallbackCar: CarId = 'kitsune'): VehicleBuild {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const car: CarId = CAR_IDS.includes(r.car) ? r.car : fallbackCar;
  const src = (r.v && typeof r.v === 'object' ? r.v : {}) as Record<string, unknown>;
  const v: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(FIELDS) as [string, Field][]) {
    const x = Object.hasOwn(src, k) ? src[k] : undefined;
    if (f.kind === 'num') v[k] = Number((Math.round(n(x, f.min, f.max, f.def) / f.step) * f.step).toFixed(4));
    else if (f.kind === 'opt') v[k] = Math.round(n(x, 0, f.options.length - 1, f.def));
    else if (f.kind === 'bool') v[k] = typeof x === 'boolean' ? x : f.def;
    else v[k] = typeof x === 'string' && HEX.test(x) ? x.toLowerCase() : f.def;
  }
  const vinyls = (Array.isArray(r.vinyls) ? r.vinyls : []).slice(0, MAX_VINYLS).map((d: any): Vinyl => ({
    id: Math.round(n(d?.id, 0, VINYLS.length - 1, 0)), x: n(d?.x, 0, 1, 0.5), y: n(d?.y, 0, 1, 0.5),
    scale: n(d?.scale, 0.1, 2.5, 1), rot: n(d?.rot, -180, 180, 0),
    color: typeof d?.color === 'string' && HEX.test(d.color) ? d.color.toLowerCase() : '#ffffff',
    face: Math.round(n(d?.face, 0, 1, 0)), text: cleanText(d?.text, 3),
  }));
  return { car, name: rename(cleanText(r.name, 20)) || CARS[car].name, v: v as BuildValues, vinyls };
}

const vin = (id: number, x: number, y: number, scale: number, color: string, extra: Partial<Vinyl> = {}): Vinyl => ({ id, x, y, scale, rot: 0, color, face: 0, text: '', ...extra });

/** Factory show builds, matching the reference art: white/blue claws, purple/silver, white/black. */
export function showBuild(car: CarId): VehicleBuild {
  const preset: Record<CarId, { v: Partial<BuildValues>; vinyls: Vinyl[] }> = {
    raijin: { v: { paint: '#d6d7e4', frontBumper: 2, rearBumper: 2, skirts: 2, widebody: 1, spoiler: 3, hood: 1, exhaust: 1, rimF: 1, rimR: 1, sizeF: 18, sizeR: 19, dishR: 0.9, camberF: -4, camberR: -4, turbo: 1, antilag: true }, vinyls: [vin(1, 0.42, 0.5, 1.25, '#3a40c8'), vin(3, 0.72, 0.3, 0.8, '#3a40c8')] },
    falke: { v: { paint: '#d9d7d8', frontBumper: 1, rearBumper: 1, skirts: 1, spoiler: 2, exhaust: 2, rimF: 0, rimR: 0, headColor: '#ffe2a8', finish: 0 }, vinyls: [vin(1, 0.4, 0.48, 1.25, '#17171b')] },
    suzume: { v: { paint: '#4a12a0', frontBumper: 3, rearBumper: 1, skirts: 2, widebody: 1, spoiler: 2, rimF: 5, rimR: 5, finish: 3, pearl: '#b23cff', headColor: '#fff0cf' }, vinyls: [vin(1, 0.4, 0.5, 1.2, '#b9bcc8')] },
    kitsune: { v: { paint: '#d11f2c', frontBumper: 3, rearBumper: 3, skirts: 3, widebody: 2, spoiler: 3, hood: 2, exhaust: 4, rimF: 1, rimR: 1, rimColor: '#e8b53a', camberF: -8, dishR: 1, headlights: 3, underglow: true, glowColor: '#ff3a1e', turbo: 1 }, vinyls: [vin(4, 0.45, 0.45, 1.2, '#f4f0e6'), vin(12, 0.6, 0.5, 0.7, '#f4f0e6', { text: '86' })] },
    boreal: { v: { paint: '#1b3fa8', frontBumper: 1, rearBumper: 1, skirts: 1, widebody: 1, spoiler: 3, hood: 2, roof: 3, rimF: 4, rimR: 4, rimColor: '#d6a531', lipColor: '#d6a531', heightF: -0.01, heightR: -0.01, camberF: -2, camberR: -2, antilag: true }, vinyls: [vin(5, 0.35, 0.45, 1.1, '#ffd23a'), vin(11, 0.55, 0.72, 0.5, '#ffffff')] },
    stern: { v: { paint: '#101014', frontBumper: 1, rearBumper: 2, skirts: 1, spoiler: 1, exhaust: 3, rimF: 2, rimR: 2, sizeF: 19, sizeR: 19, finish: 0, headColor: '#fff0cf', underglow: true, glowColor: '#7a2cff', taillights: 2 }, vinyls: [vin(0, 0.5, 0.5, 1, '#8c1226', { face: 1 })] },
    tofu: { v: { paint: '#8f959f', frontBumper: 0, rearBumper: 0, skirts: 0, spoiler: 0, exhaust: 0, roof: 0, rimF: 7, rimR: 7, rimColor: '#b4b8c0', lipColor: '#c0c4cc', sizeF: 15, sizeR: 15, dishF: 0.1, dishR: 0.1, tyreWF: 195, tyreWR: 195, profile: 0.05, heightF: 0, heightR: 0, camberF: 0, camberR: 0, offsetF: 0, offsetR: 0, finish: 0, headColor: '#ffedc9' }, vinyls: [] },
    tsubame: { v: { paint: '#c3141f', frontBumper: 0, rearBumper: 0, skirts: 0, spoiler: 0, exhaust: 0, rimF: 6, rimR: 6, sizeF: 16, sizeR: 16, dishF: 0.15, dishR: 0.2, tyreWF: 205, tyreWR: 205, profile: 0.15, heightF: -0.025, heightR: -0.025, camberF: -1.5, camberR: -1.5, offsetF: 0.01, offsetR: 0.01, finish: 0 }, vinyls: [] },
    virgola: { v: { paint: '#e2b713', frontBumper: 1, rearBumper: 0, skirts: 1, spoiler: 1, exhaust: 1, rimF: 0, rimR: 0, sizeF: 16, sizeR: 16, dishF: 0.15, dishR: 0.2, tyreWF: 195, tyreWR: 195, profile: 0.15, heightF: -0.03, heightR: -0.03, camberF: -1.5, camberR: -1.5, offsetF: 0.01, offsetR: 0.01, finish: 0, headColor: '#ffedc9' }, vinyls: [] },
    arany: { v: { paint: '#c6a45a', frontBumper: 0, rearBumper: 0, skirts: 0, spoiler: 0, exhaust: 1, rimF: 4, rimR: 4, rimColor: '#8b909a', lipColor: '#aeb3bc', sizeF: 17, sizeR: 17, dishF: 0.1, dishR: 0.12, tyreWF: 205, tyreWR: 205, profile: 0.1, heightF: -0.02, heightR: -0.015, camberF: -0.5, camberR: -1, offsetF: 0, offsetR: 0, finish: 4, headColor: '#fff0cf' }, vinyls: [] },
    kurier: { v: { paint: '#0a6b3c', paint2: '#f2c200', rimF: 7, rimR: 7, sizeF: 16, sizeR: 16, dishF: 0.1, dishR: 0.1, tyreWF: 215, tyreWR: 215, profile: 0.05, heightF: 0, heightR: 0, camberF: 0, camberR: 0, offsetF: 0, offsetR: 0, finish: 0, headColor: '#fff0cf', rimColor: '#a4a8b0', lipColor: '#b4b8c0' }, vinyls: [] },
    bardi: { v: { paint: '#e3e5e9', paint2: '#2a2f9c', rimF: 7, rimR: 7, sizeF: 15, sizeR: 15, dishF: 0.1, dishR: 0.1, tyreWF: 195, tyreWR: 195, profile: 0.05, heightF: 0, heightR: 0, camberF: 0, camberR: 0, offsetF: 0, offsetR: 0, finish: 0, headColor: '#fff0cf', rimColor: '#a9adb5', lipColor: '#b8bcc4' }, vinyls: [] },
    gls: { v: { paint: '#e6e7ea', paint2: '#25297a', rimF: 7, rimR: 7, sizeF: 16, sizeR: 16, dishF: 0.1, dishR: 0.1, tyreWF: 235, tyreWR: 235, profile: 0.05, heightF: 0, heightR: 0, camberF: 0, camberR: 0, offsetF: 0, offsetR: 0, finish: 0, headColor: '#fff0cf', rimColor: '#9ba0a9', lipColor: '#adb2ba' }, vinyls: [] },
    hajdu: { v: { paint: '#f1f3f4', paint2: '#1f7fd0', rimF: 7, rimR: 7, rimColor: '#aeb2ba', sizeF: 20, sizeR: 20, dishF: 0, dishR: 1, tyreWF: 275, tyreWR: 325, profile: 0.05, heightF: 0, heightR: 0, camberF: 0, camberR: 0, offsetF: 0, offsetR: 0, finish: 0, headColor: '#fff0cf', lipColor: '#9a9ea8', interior: true, interiorColor: '#aebfd8' }, vinyls: [] },
    villam: { v: { paint: '#63666d', paint2: '#ff6a13', rimColor: '#23252b', offsetF: 0, offsetR: 0, heightF: 0, heightR: 0, finish: 2, glowColor: '#ff6a13' }, vinyls: [] },
  };
  return sanitizeBuild({ car, name: CARS[car].name, v: { ...defaultValues(), ...preset[car].v }, vinyls: preset[car].vinyls });
}

export function randomBuild(car: CarId, seed: number): VehicleBuild {
  const r = rng(seed);
  const hex = () => '#' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0');
  const v: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(FIELDS) as [string, Field][])
    v[k] = f.kind === 'num' ? f.min + r() * (f.max - f.min) : f.kind === 'opt' ? Math.floor(r() * f.options.length) : f.kind === 'bool' ? r() > 0.5 : hex();
  const vinyls = Array.from({ length: Math.floor(r() * 4) }, () => ({ id: Math.floor(r() * VINYLS.length), x: r(), y: r(), scale: 0.5 + r(), rot: 0, color: hex(), face: 0, text: String(Math.floor(r() * 99)) }));
  return sanitizeBuild({ car, v, vinyls });
}

/** Physics-facing numbers after upgrades. Computed identically on client and server. */
export interface Tuning {
  spec: CarSpec; torque: number; turboGain: number; spool: number; redline: number; final: number; shiftTime: number;
  gripF: number; gripR: number; springHz: number; damping: number; brake: number; launchRpm: number; trackF: number; trackR: number; steerMax: number;
}
export function tune(b: VehicleBuild): Tuning {
  const s = CARS[b.car], v = s.voice.electric ? { ...b.v, turbo: 0, exhaustP: 0, trans: 0, antilag: false, finalDrive: 0, tyreWF: 225, tyreWR: 255 } : b.v;
  const tyre = 1 + v.tires * 0.045;
  const redline = s.redline + v.ecu * (s.voice.electric ? 480 : 150); // a scooter's controller is what limits its speed
  return {
    spec: s, redline,
    torque: s.torque * (1 + v.engine * 0.08 + v.exhaustP * 0.03 + v.ecu * 0.03),
    turboGain: s.turboGain + v.turbo * (s.voice.turbo > 0 ? 0.1 : 0.14),
    spool: s.spool * (1 - v.turbo * 0.08) * (v.antilag ? 1.5 : 1),
    final: s.final * (1 + v.finalDrive * 0.15), shiftTime: 0.24 - v.trans * 0.05,
    gripF: s.gripF * tyre * (1 + (v.tyreWF - 225) * 0.0004), gripR: s.gripR * tyre * (1 + (v.tyreWR - 255) * 0.0004),
    springHz: s.springHz * (0.85 + v.stiffness * 0.3 + v.susp * 0.04), damping: s.damping + v.susp * 0.04,
    brake: s.brake * (1 + v.brakes * 0.08), launchRpm: Math.min(v.launchRpm, redline - 700),
    trackF: s.track + v.offsetF * 2, trackR: s.track + v.offsetR * 2, steerMax: s.steerMax,
  };
}
