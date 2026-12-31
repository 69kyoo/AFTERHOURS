import RAPIER from '@dimforge/rapier3d-compat';
import type { CarSpec } from '../cars.ts';

/** Collision shapes of a vehicle, used for the simulated body and for the stand-ins of remote players. */
export function hulls(c: CarSpec): RAPIER.ColliderDesc[] {
  const box = (y0: number, y1: number, z0: number, z1: number, w = c.width, r = 0.12) =>
    RAPIER.ColliderDesc.roundCuboid(w / 2 - r, (y1 - y0) / 2 - r, (z1 - z0) / 2 - r, r).setTranslation(0, (y0 + y1) / 2, (z0 + z1) / 2).setFriction(0.08).setRestitution(0.15), l = c.length / 2;
  switch (c.kind) {
    case 'van': return [box(0.28, 1.05, -l, l), box(0.95, c.height - 0.04, -l + 0.02, l - c.length * 0.235, c.width - 0.08)];
    case 'bus': return [box(0.46, c.height - 0.03, -l, l, c.width, 0.2)];
    case 'scooter': return [box(0.2, 1.7, -0.5, 0.5, 0.5, 0.16)]; // rider included
    default: { const up = Math.max(0, c.height - 1.5); /* a tall car gets a taller body and a cabin on top of it */ return [box(0.26 + up * 0.5, 0.98 + up, -l, l), RAPIER.ColliderDesc.cuboid(c.width * 0.36, 0.2, c.length * 0.2).setTranslation(0, 1.1 + up, -0.2).setFriction(0.3)]; }
  }
}
