import RAPIER from '@dimforge/rapier3d-compat';
import { boxes, cyls, flyover, type StaticBox } from './layout.ts';
import { GRID, rapierHeights, WORLD } from './terrain.ts';

export function yawPitch(yaw: number, pitch: number) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  return { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp };
}

/** Builds the static half of the physics world. Same call on server, client and in tests. */
export function createWorld(dt: number): RAPIER.World {
  const w = new RAPIER.World({ x: 0, y: -12.5, z: 0 }); // a touch heavier than reality: arcade cars should land, not float
  w.timestep = dt;
  const add = (d: RAPIER.ColliderDesc, friction = 0.25) => w.createCollider(d.setFriction(friction).setRestitution(0.12));
  add(RAPIER.ColliderDesc.heightfield(GRID, GRID, rapierHeights(), { x: WORLD * 2, y: 1, z: WORLD * 2 }));
  // Rapier's step cost grows with the number of colliders, even static ones (measured: 5.9k colliders = 1.0 ms per
  // step). Three compound shapes with internal BVHs bring that to ~0.04 ms, which is what makes replaying ticks for
  // network reconciliation affordable.
  const rot = { x: 0, y: 0, z: 0, w: 1 };
  const compound = (items: { shape: RAPIER.Shape; p: RAPIER.Vector; q: RAPIER.Rotation }[], friction?: number) =>
    add(RAPIER.ColliderDesc.compound(items.map((i) => i.shape), items.map((i) => i.p), items.map((i) => i.q)), friction);
  const slick = (b: StaticBox) => b.kind === 'barrier' || b.kind === 'guard';
  const item = (b: StaticBox) => ({ shape: new RAPIER.Cuboid(b.hx, b.hy, b.hz), p: { x: b.x, y: b.y, z: b.z }, q: yawPitch(b.yaw, b.pitch) });
  compound(boxes.filter(slick).map(item), 0.05);
  compound(boxes.filter((b) => !slick(b)).map(item));
  compound(cyls.map((c) => ({ shape: new RAPIER.Cylinder(c.hh, c.r), p: { x: c.x, y: c.y, z: c.z }, q: rot })));
  // One continuous trimesh for the flyover deck: no seams for the suspension rays to trip over.
  const s = flyover.samples, v = new Float32Array(s.length * 6), idx: number[] = [], hw = flyover.w / 2;
  s.forEach((q, i) => {
    v.set([q.x - q.tz * hw, q.y + 0.01, q.z + q.tx * hw, q.x + q.tz * hw, q.y + 0.01, q.z - q.tx * hw], i * 6);
    if (i < s.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  add(RAPIER.ColliderDesc.trimesh(v, new Uint32Array(idx)));
  w.step();
  return w;
}
