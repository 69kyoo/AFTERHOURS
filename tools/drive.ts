import RAPIER from '@dimforge/rapier3d-compat';
import { CAR_IDS, CARS, type CarId } from '../shared/cars.ts';
import { showBuild, tune } from '../shared/build.ts';
import { createWorld } from '../shared/world/collision.ts';
import { BTN, DT, NO_INPUT, type Input } from '../shared/sim/input.ts';
import { PlayerSim, tick } from '../shared/sim/player.ts';
import { S } from '../shared/sim/vehicle.ts';
await RAPIER.init();
const deg = 57.3;
for (const id of (process.argv[2] ? [process.argv[2]] : CAR_IDS) as CarId[]) {
  const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild(id))), car = sim.car;
  const run = (n: number, f: (i: number) => Partial<Input>, each?: (i: number) => void) => { for (let i = 0; i < n; i++) { tick(w, [{ sim, input: { ...NO_INPUT, ...f(i) } }]); each?.(i); } };
  // Flat, empty test pad: ignore the city by driving high above it on a slab.
  w.createCollider(RAPIER.ColliderDesc.cuboid(4000, 1, 4000).setTranslation(0, 99, 0)); w.step();
  car.place(0, 100, 0, 0); run(60, () => ({}));
  const rest = car.body.translation().y - 100;
  let t100 = 0, t200 = 0; run(60 * 25, () => ({ throttle: 1 }), (i) => { const k = car.speed * 3.6; if (!t100 && k > 100) t100 = i / 60; if (!t200 && k > 200) t200 = i / 60; });
  const top = car.speed * 3.6; let d0 = car.body.translation().z; let stop = 0;
  car.body.setLinvel({ x: 0, y: 0, z: 27.8 }, true); for (let i = 0; i < 4; i++) car.s[S.W0 + i] = 27.8 / 0.31; car.s[S.GEAR] = 3; d0 = car.body.translation().z;
  run(400, () => ({ brake: car.forwardSpeed > 1 ? 1 : 0 }), () => { if (!stop && car.speed < 1.2) stop = car.body.translation().z - d0; });
  // Drift: reach 80 km/h, flick, handbrake, then a dumb "driver" that steers to hold 35 degrees.
  car.place(0, 100, 0, 0); run(60 * 12, () => ({ throttle: car.speed < 23 ? 1 : 0.1 }));
  let max = 0, sum = 0, n = 0, spun = false, v0 = car.speed, yaw = 0;
  run(30, () => ({ throttle: 1, steer: 1, buttons: BTN.HANDBRAKE }));
  run(60 * 5, (i) => { const b = car.driftAngle * deg; return { throttle: 1, steer: b < 24 ? 1 : b > 42 ? -1 : 0, buttons: 0 && i }; }, () => { const b = Math.abs(car.driftAngle * deg); max = Math.max(max, b); if (b > 95) spun = true; sum += b; n++; });
  const hold = sum / n, vd = car.speed;
  // Hands-off exit: does it straighten up?
  run(120, () => ({ throttle: 0.4 })); const after = car.driftAngle * deg;
  // Grip corner at 60 km/h
  car.place(0, 100, 0, 0); run(400, () => ({ throttle: car.speed < 16.7 ? 1 : 0.15 })); run(150, () => ({ throttle: 0.35, steer: 1 })); yaw = car.body.angvel().y;
  console.log(`${id.padEnd(8)} rest ${rest.toFixed(3)} 0-100 ${t100.toFixed(1)}s 0-200 ${t200.toFixed(1)}s top ${top.toFixed(0)} brake100 ${stop.toFixed(0)}m | drift max ${max.toFixed(0)} avg ${hold.toFixed(0)} spun ${spun} v ${(v0 * 3.6).toFixed(0)}->${(vd * 3.6).toFixed(0)} exit ${after.toFixed(0)}deg | grip60 yaw ${yaw.toFixed(2)} r=${(car.speed / Math.abs(yaw)).toFixed(0)}m b=${(car.driftAngle * deg).toFixed(0)}`, CARS[id].drive);
}
