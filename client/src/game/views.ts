import type { FieldKey } from '@shared/build.ts';
import type { CarSpec } from '@shared/cars.ts';
import type { BodyDims } from '../car/body.ts';

/** Offsets are metres from the middle of the car, yaw 0 looks at the nose, 90 degrees at the driver's side. */
export interface View { x?: number; y: number; z?: number; yaw: number; pitch: number; dist: number; fov?: number; spin?: number }
export const VIEWS: Record<string, View> = {
  'Three-quarter': { y: 0.55, yaw: 0.72, pitch: 0.17, dist: 6.6 },
  Front: { y: 0.5, z: 1.2, yaw: 0.06, pitch: 0.07, dist: 5 },
  'Rear three-quarter': { y: 0.5, z: -0.5, yaw: 2.5, pitch: 0.1, dist: 6 },
  Rear: { y: 0.6, z: -1.2, yaw: 3.0, pitch: 0.12, dist: 5 },
  Side: { y: 0.6, yaw: 1.5708, pitch: 0.05, dist: 7.4 },
  Low: { y: 0.45, z: 0.5, yaw: 0.5, pitch: -0.045, dist: 5.2, fov: 46 },
  /* the garage ceiling is low, so this one uses a wide lens */ Top: { y: 0.3, yaw: 1.5708, pitch: 1.25, dist: 7.4, fov: 82 },
  'Front wheel': { x: 0.7, y: 0.34, z: 1.28, yaw: 1.25, pitch: 0.06, dist: 2.3 },
  'Rear wheel': { x: 0.7, y: 0.34, z: -1.28, yaw: 1.9, pitch: 0.06, dist: 2.3 },
  Bonnet: { y: 0.8, z: 1.1, yaw: 0.45, pitch: 0.6, dist: 3.7 },
  Spoiler: { y: 1.0, z: -1.7, yaw: 2.55, pitch: 0.26, dist: 3.7 },
  Exhaust: { x: 0.1, y: 0.32, z: -2.0, yaw: 2.8, pitch: 0.06, dist: 2.3 },
  Interior: { y: 0.84, z: 0.42, yaw: 3.1416, pitch: 0.13, dist: 1.15, fov: 70 },
  Turntable: { y: 0.55, yaw: 0.72, pitch: 0.14, dist: 6.8, spin: 0.35 },
};
/** The angles that show something on this sort of vehicle. */
export const viewsOf = (s: CarSpec) => Object.keys(VIEWS).filter((n) => s.kind === 'car' || !(n === 'Bonnet' || n === 'Spoiler' || (s.kind === 'scooter' && (n === 'Exhaust' || n === 'Interior'))));
/** The angles are written for a 4.4 m car. This moves them to where the same thing is on something longer, taller or much smaller. */
export function fitView(name: string, s: CarSpec, d: BodyDims): View {
  let v = VIEWS[name] ?? VIEWS['Three-quarter']; if (name === 'Rear three-quarter' && d.exhausts.length && !d.exhausts.some((e) => e[0] > 0)) v = { ...v, yaw: -v.yaw }; /* from the side the exhaust is on */ if (s.kind === 'car') return v; const o = { ...v }, k = s.length / 4.4, tall = s.height / 1.36;
  if (name.endsWith('wheel')) { const f = name[0] === 'F', r = s.wheelRadius / 0.32; return { ...o, x: s.width / 2 - 0.15, y: s.wheelRadius, z: f ? d.axF : d.axR, dist: Math.max(1.1, 2.3 * r) }; }
  if (name === 'Exhaust') { const e = d.exhausts[0]; return { ...o, x: e[0], y: e[1] + 0.1, z: e[2] }; }
  if (name === 'Interior') return s.kind === 'bus' ? { y: 1.75, z: 4, yaw: 3.1416, pitch: 0.04, dist: 1.2, fov: 78 } : { ...o, y: d.driver[1] - 0.2, z: d.driver[2] + 1.05 /* any further back is behind the bulkhead */ };
  const end = name === 'Front' ? d.z1 - 0.8 * Math.min(1, k) : name === 'Rear' ? d.z0 + 0.8 * Math.min(1, k) : (v.z ?? 0) * k;
  if (name === 'Front' || name === 'Rear') return { ...o, z: end, y: v.y * tall, dist: s.kind === 'scooter' ? 2.4 : v.dist * (0.4 + 0.6 * tall) };
  return { ...o, z: end, y: s.kind === 'scooter' ? 0.62 : v.y * tall, dist: s.kind === 'scooter' ? v.dist * 0.42 : s.kind === 'bus' ? v.dist * (name === 'Low' ? 1.3 : 1.75) : v.dist * 1.14, fov: s.kind === 'bus' ? Math.max(v.fov ?? 0, 50) : name === 'Top' && s.kind === 'van' ? 82 * Math.max(1, k) : v.fov };
}
const PART: Partial<Record<string, string>> = { frontBumper: 'Front', badge: 'Front', rearBumper: 'Rear', skirts: 'Low', widebody: 'Rear wheel', spoiler: 'Spoiler', hood: 'Bonnet', roof: 'Top', mirrors: 'Three-quarter', exhaust: 'Exhaust', rimF: 'Front wheel', rimR: 'Rear wheel', headlights: 'Front', headColor: 'Front', taillights: 'Rear', interior: 'Interior', interiorColor: 'Interior', neon: 'Low', neonColor: 'Low', underglow: 'Low', glowColor: 'Low', purgeColor: 'Bonnet', alFlame: 'Rear three-quarter', rimColor: 'Front wheel', lipColor: 'Front wheel', profile: 'Front wheel' };
const TAB: Record<string, string> = { BODY: 'Three-quarter', WHEELS: 'Front wheel', PAINT: 'Three-quarter', VINYLS: 'Side', STANCE: 'Side', LIGHTS: 'Three-quarter', SETUPS: 'Three-quarter', ENGINE: 'Rear three-quarter', TURBO: 'Front', ANTILAG: 'Rear three-quarter', GEARS: 'Rear wheel', HANDLING: 'Side' };
/** The angle that shows a part best. Front and rear settings such as camberF and camberR go to their own wheel. */
export const partView = (k: FieldKey | '', tab: string) => PART[k] ?? (/^(size|tyreW|dish|offset|camber).*F$/.test(k) ? 'Front wheel' : /^(size|tyreW|dish|offset|camber).*R$/.test(k) ? 'Rear wheel' : TAB[tab]) ?? 'Three-quarter';
