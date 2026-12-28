import type { FieldKey } from '@shared/build.ts';

/** Offsets are metres from the middle of the car, yaw 0 looks at the nose, 90 degrees at the driver's side. */
export interface View { x?: number; y: number; z?: number; yaw: number; pitch: number; dist: number; fov?: number; spin?: number; shift?: number }
export const VIEWS: Record<string, View> = {
  'Three-quarter': { y: 0.55, yaw: 0.72, pitch: 0.17, dist: 6.6 },
  Front: { y: 0.5, z: 1.2, yaw: 0.06, pitch: 0.07, dist: 5, shift: -0.4 },
  Rear: { y: 0.6, z: -1.2, yaw: 3.0, pitch: 0.12, dist: 5, shift: -0.4 },
  Side: { y: 0.6, yaw: 1.5708, pitch: 0.05, dist: 7.4, shift: -0.38 },
  Low: { y: 0.45, z: 0.5, yaw: 0.5, pitch: -0.045, dist: 5.2, fov: 46 },
  /* the garage ceiling is low, so this one uses a wide lens */ Top: { y: 0.3, yaw: 1.5708, pitch: 1.25, dist: 7.4, fov: 82, shift: -0.36 },
  'Front wheel': { x: 0.7, y: 0.34, z: 1.28, yaw: 1.25, pitch: 0.06, dist: 2.3 },
  'Rear wheel': { x: 0.7, y: 0.34, z: -1.28, yaw: 1.9, pitch: 0.06, dist: 2.3 },
  Bonnet: { y: 0.8, z: 1.1, yaw: 0.45, pitch: 0.6, dist: 3.7 },
  Spoiler: { y: 1.0, z: -1.7, yaw: 2.55, pitch: 0.26, dist: 3.7 },
  Exhaust: { x: 0.1, y: 0.32, z: -2.0, yaw: 2.8, pitch: 0.06, dist: 2.3 },
  Interior: { y: 0.84, z: 0.42, yaw: 3.1416, pitch: 0.13, dist: 1.15, fov: 70, shift: -0.34 },
  Turntable: { y: 0.55, yaw: 0.72, pitch: 0.14, dist: 6.8, spin: 0.35 },
};
const PART: Partial<Record<string, string>> = { frontBumper: 'Front', rearBumper: 'Rear', skirts: 'Low', widebody: 'Rear wheel', spoiler: 'Spoiler', hood: 'Bonnet', roof: 'Top', mirrors: 'Three-quarter', exhaust: 'Exhaust', rimF: 'Front wheel', rimR: 'Rear wheel', headlights: 'Front', headColor: 'Front', taillights: 'Rear', interior: 'Interior', interiorColor: 'Interior', neon: 'Low', neonColor: 'Low', underglow: 'Low', glowColor: 'Low', purgeColor: 'Bonnet', rimColor: 'Front wheel', lipColor: 'Front wheel', profile: 'Front wheel' };
const TAB: Record<string, string> = { BODY: 'Three-quarter', WHEELS: 'Front wheel', PAINT: 'Three-quarter', VINYLS: 'Side', STANCE: 'Side', LIGHTS: 'Three-quarter', PERFORMANCE: 'Rear' };
/** The angle that shows a part best. Front and rear settings such as camberF and camberR go to their own wheel. */
export const partView = (k: FieldKey | '', tab: string) => PART[k] ?? (/^(size|tyreW|dish|offset|camber).*F$/.test(k) ? 'Front wheel' : /^(size|tyreW|dish|offset|camber).*R$/.test(k) ? 'Rear wheel' : TAB[tab]) ?? 'Three-quarter';
