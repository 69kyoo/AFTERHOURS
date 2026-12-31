import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { applySetup, sanitizeBuild, SETUPS, showBuild, tune } from '@shared/build.ts';
import { CAR_IDS, CARS, pressure, type CarId } from '@shared/cars.ts';
import { BTN, DT, NO_INPUT, type Input } from '@shared/sim/input.ts';
import { DriftScorer, PlayerSim, STATE_FLOATS, tick } from '@shared/sim/player.ts';
import { S } from '@shared/sim/vehicle.ts';
import { createWorld } from '@shared/world/collision.ts';
import { boxes, buildings, cyls, spawns } from '@shared/world/layout.ts';
import { roadDist } from '@shared/world/roads.ts';

beforeAll(() => RAPIER.init());
function pad(id: CarId) {
  const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild(id)));
  w.createCollider(RAPIER.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, 99, 0)); w.step(); sim.car.place(0, 100, 0, 0);
  const run = (s: number, f: (i: number) => Partial<Input>, each?: () => void) => { for (let i = 0; i < s * 60; i++) { tick(w, [{ sim, input: { ...NO_INPUT, ...f(i) } }]); each?.(); } };
  return { w, sim, car: sim.car, run };
}

/** What counts as normal for a vehicle: 0-100 km/h range in seconds (null: never gets there), top speed range in km/h. */
const PACE: Partial<Record<CarId, [[number, number] | null, number, number]>> = { tofu: [[7, 11], 135, 165], tsubame: [[5, 8.5], 165, 195], virgola: [[5, 8], 165, 200], arany: [[5.5, 9.5], 175, 215], octavia: [[5, 8.5], 175, 215], golf5: [[4.5, 7.5], 180, 215], golf6: [[5, 8.5], 165, 205], matiz: [[10, 17], 110, 145], lada: [[8, 14], 120, 155], astra: [[6.5, 11], 150, 185], kurier: [[7, 12], 135, 165], bardi: [[7, 12], 140, 175], gls: [[7.5, 13], 125, 165], hajdu: [null, 80, 105], villam: [null, 40, 48] };
const DRIFTERS = CAR_IDS.filter((c) => c !== 'hajdu' && c !== 'villam');
describe('vehicle physics', () => {
  it.each(CAR_IDS)('%s accelerates, tops out and stops', (id) => {
    const { car, run } = pad(id); let t100 = 0, t = 0;
    run(20, () => ({ throttle: 1 }), () => { t += DT; if (!t100 && car.speed > 27.8) t100 = t; });
    const [sprint, lo, hi] = PACE[id] ?? [[2.5, 7], 195, 300]; if (sprint) { expect(t100).toBeGreaterThan(sprint[0]); expect(t100).toBeLessThan(sprint[1]); } else expect(t100).toBe(0); expect(car.speed * 3.6).toBeGreaterThan(lo); expect(car.speed * 3.6).toBeLessThan(hi);
    expect(Math.abs(car.driftAngle)).toBeLessThan(0.05); // tracks straight at speed
    run(8, () => ({ brake: car.forwardSpeed > 0.8 ? 1 : 0 })); expect(car.speed).toBeLessThan(1.5);
  });
  it.each(DRIFTERS)('%s holds a handbrake drift and gathers itself up afterwards', (id) => {
    const { car, run } = pad(id); run(10, () => ({ throttle: car.speed < 22 ? 1 : 0.1 }));
    run(0.5, () => ({ throttle: 1, steer: 1, buttons: BTN.HANDBRAKE })); let max = 0, drift = 0;
    run(4, () => { const b = car.driftAngle * 57.3; return { throttle: 1, steer: b < 24 ? 1 : b > 42 ? -1 : 0 }; }, () => { const b = Math.abs(car.driftAngle * 57.3); max = Math.max(max, b); if (b > 12) drift += DT; });
    expect(max).toBeGreaterThan(24); expect(max).toBeLessThan(75); expect(drift).toBeGreaterThan(CARS[id].drive === 'FWD' ? 0.6 : 2.5); // front-drive only slides while provoked
    run(2, () => ({ throttle: 0.4 })); expect(Math.abs(car.driftAngle * 57.3)).toBeLessThan(6);
  });
  it('the bus and the vans stay on their wheels in a full-lock turn, and the scooter stays upright and hops', () => {
    for (const id of ['hajdu', 'villam', 'gls', 'bardi'] as const) { const { car, run } = pad(id); run(6, () => ({ throttle: 1 })); let up = 1; run(4, () => ({ throttle: 0.6, steer: 1 }), () => { const q = car.body.rotation(); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); }); expect(up, id).toBeGreaterThan(0.7); }
    const { car, run } = pad('villam'); run(4, () => ({ throttle: 1 })); const y0 = car.body.translation().y; let top = 0; run(1, (i) => ({ throttle: 1, buttons: i < 6 ? BTN.REV : 0 }), () => { top = Math.max(top, car.body.translation().y - y0); }); expect(top).toBeGreaterThan(0.1); expect(top).toBeLessThan(1.2);
  });
  it('revs in neutral and holds launch rpm, then launches harder than a normal start', () => {
    const a = pad('raijin'); a.run(1.5, () => ({ buttons: BTN.REV })); expect(a.car.s[S.RPM]).toBeGreaterThan(7000); expect(a.car.speed).toBeLessThan(0.5);
    const b = pad('kitsune'); b.run(2, () => ({ buttons: BTN.LAUNCH })); expect(Math.abs(b.car.s[S.RPM] - b.car.t.launchRpm)).toBeLessThan(700); b.run(2, () => ({ throttle: 1 }));
    const c = pad('kitsune'); c.run(2, () => ({ throttle: 1 })); expect(b.car.speed).toBeGreaterThan(c.car.speed * 1.08);
  });
  it('a supercharger pushes from low revs, long before a turbo wakes up', () => {
    for (const id of ['charger', 'challenger', 'trackhawk'] as const) { expect(pressure(CARS[id], 0.2), id).toBeGreaterThan(0.55); expect(pressure(CARS[id], 0.2), id).toBeGreaterThan(pressure(CARS.raijin, 0.2) + 0.5); const a = pad(id); a.run(0.35, () => ({ throttle: 1 })); expect(a.car.s[S.BOOST], id).toBeGreaterThan(0.45); }
  });
  it('the Passat builds real boost while it is revved at a standstill', () => {
    const a = pad('arany'); let top = 0; a.run(2.5, () => ({ buttons: BTN.REV }), () => { top = Math.max(top, a.car.s[S.BOOST]); }); expect(top).toBeGreaterThan(0.6); expect(a.car.speed).toBeLessThan(0.5);
  });
  it('anti-lag keeps the boost up with the throttle shut, but only when it is fitted, above its threshold and on a turbo car', () => {
    const lift = (id: CarId, v: Record<string, unknown>, rest = 0.45) => { const p = pad(id), b = showBuild(id); p.car.setTuning(tune(sanitizeBuild({ ...b, v: { ...b.v, ...v } }))); p.run(4, () => ({ throttle: 1 })); p.run(rest, () => ({})); return p.car; };
    expect(lift('kitsune', { antilag: 0 }).s[S.BOOST]).toBeLessThan(0.15); expect(lift('kitsune', { antilag: 3, alFrom: 0.25 }).s[S.BOOST]).toBeGreaterThan(0.75); expect(lift('kitsune', { antilag: 3, alWhen: 2 }).s[S.BOOST]).toBeLessThan(0.15); expect(lift('falke', { antilag: 3, alFrom: 0.25 }).s[S.BOOST]).toBeLessThan(0.15);
    expect(lift('kitsune', { antilag: 3, alFrom: 0.25 }, 1.2).speed).toBeGreaterThan(lift('kitsune', { antilag: 0 }, 1.2).speed); // and brakes less on a closed throttle
  });
  it.each(SETUPS.map((s, i) => [s.name, i] as const))('the %s setup drives straight, stays on its wheels and can still drift', (_n, i) => {
    for (const id of ['kitsune', 'raijin', 'suzume', 'gls'] as CarId[]) { const { car, run } = pad(id); car.setTuning(tune(applySetup(showBuild(id), i))); run(9, () => ({ throttle: 1 })); expect(Math.abs(car.driftAngle), id).toBeLessThan(0.06); expect(car.speed, id).toBeGreaterThan(25); run(5, () => ({ brake: car.forwardSpeed > 0.8 ? 1 : 0 })); run(5, () => ({ throttle: car.speed < 20 ? 1 : 0.1 })); let max = 0, up = 1; run(0.5, () => ({ throttle: 1, steer: 1, buttons: BTN.HANDBRAKE })); run(2.5, () => { const b = car.driftAngle * 57.3; return { throttle: 1, steer: b < 24 ? 1 : b > 42 ? -1 : 0 }; }, () => { max = Math.max(max, Math.abs(car.driftAngle * 57.3)); const q = car.body.rotation(); up = Math.min(up, 1 - 2 * (q.x * q.x + q.z * q.z)); }); expect(max, id).toBeGreaterThan(15); expect(max, id).toBeLessThan(100); expect(up, id).toBeGreaterThan(0.7); }
  });
  it('nitro drains and pushes; purge drains without pushing', () => {
    const a = pad('falke'); a.run(3, () => ({ throttle: 1, buttons: BTN.NITRO })); const b = pad('falke'); b.run(3, () => ({ throttle: 1 }));
    expect(a.car.speed).toBeGreaterThan(b.car.speed * 1.15); expect(a.car.s[S.NITRO]).toBeLessThan(0.5);
    const c = pad('falke'); c.run(2, () => ({ buttons: BTN.PURGE })); expect(c.car.s[S.NITRO]).toBeLessThan(0.9); expect(c.car.speed).toBeLessThan(0.5);
  });
  it('reverses', () => { const { car, run } = pad('stern'); run(2, () => ({ brake: 1 })); expect(car.s[S.GEAR]).toBe(-1); expect(car.forwardSpeed).toBeLessThan(-3); });
  it('is deterministic: saving, restoring and replaying gives the identical state', () => {
    const { w, sim } = pad('boreal'), inp = (i: number): Input => ({ ...NO_INPUT, throttle: 1, steer: Math.sin(i / 20), buttons: i % 90 < 15 ? BTN.HANDBRAKE : 0 });
    for (let i = 0; i < 300; i++) tick(w, [{ sim, input: inp(i) }]);
    const a = new Float32Array(STATE_FLOATS), b = new Float32Array(STATE_FLOATS), c = new Float32Array(STATE_FLOATS); sim.save(a);
    for (let i = 300; i < 330; i++) tick(w, [{ sim, input: inp(i) }]); sim.save(b); sim.load(a);
    for (let i = 300; i < 330; i++) tick(w, [{ sim, input: inp(i) }]); sim.save(c);
    for (let i = 0; i < 13; i++) expect(Math.abs(b[i] - c[i])).toBeLessThan(0.002);
  });
});

describe('collision', () => {
  it('does not tunnel through a building at full speed', () => {
    const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild('raijin'))); sim.car.place(0, 0, 40, Math.PI); // facing the church
    sim.car.body.setLinvel({ x: 0, y: 0, z: -75 }, true); for (let i = 0; i < 240; i++) tick(w, [{ sim, input: { ...NO_INPUT, throttle: 1 } }]);
    expect(sim.car.body.translation().z).toBeGreaterThan(-62); expect(sim.car.body.translation().y).toBeGreaterThan(-0.5);
  });
  it('cars push each other', () => {
    const w = createWorld(DT / 2), a = new PlayerSim(w, tune(showBuild('stern'))), b = new PlayerSim(w, tune(showBuild('suzume'))); a.car.place(30, 0, -20, 0); b.car.place(30, 0, -8, 0);
    for (let i = 0; i < 150; i++) tick(w, [{ sim: a, input: { ...NO_INPUT, throttle: 1 } }, { sim: b, input: NO_INPUT }]);
    expect(b.car.body.translation().z).toBeGreaterThan(-6.5);
  });
  it('drives down both garage ramps and over the flyover', () => {
    const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild('falke'))), c = sim.car;
    const go = (x: number, y: number, z: number, yaw: number, s: number) => { c.place(x, y, z, yaw); for (let i = 0; i < s * 60; i++) tick(w, [{ sim, input: { ...NO_INPUT, throttle: c.speed < 9 ? 0.6 : 0 } }]); return c.body.translation(); };
    expect(go(-258, 0, 102.5, Math.PI / 2, 5.4).y).toBeCloseTo(-4.4, 0); expect(go(-152, -4.4, 149.5, -Math.PI / 2, 5.4).y).toBeCloseTo(-8.8, 0);
    let top = 0; c.place(-215, 0, 190, Math.PI / 2); for (let i = 0; i < 1100; i++) { const t = c.body.translation(); top = Math.max(top, t.y); tick(w, [{ sim, input: { ...NO_INPUT, throttle: c.speed < 14 ? 0.7 : 0 } }]); } expect(top).toBeGreaterThan(6.2);
  });
  it('keeps generated obstacles off the roads and spawns clear', () => {
    for (const b of buildings) expect(roadDist(b.x, b.z)).toBeGreaterThan(1);
    for (const t of cyls) if (t.kind === 'tree') expect(roadDist(t.x, t.z)).toBeGreaterThan(1.5);
    for (const s of spawns) expect(boxes.some((b) => b.y > -1 && Math.hypot(b.x - s.x, b.z - s.z) < Math.min(b.hx, b.hz) + 1)).toBe(false);
  });
  it.each(CAR_IDS)('%s: the driver can step out and straight back in', (id) => {
    const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild(id))); sim.car.place(30, 0, 0, 0); const go = (n: number, b = 0) => { for (let k = 0; k < n; k++) tick(w, [{ sim, input: { ...NO_INPUT, buttons: b } }]); };
    go(40); go(1, BTN.USE); expect(sim.onFoot).toBe(true); go(40); expect(Math.hypot(sim.p[1] - 30, sim.p[3])).toBeGreaterThan(0.3); go(1, BTN.USE); expect(sim.onFoot).toBe(false);
  });
  it('lets a player get out, walk, and only get back in near the car', () => {
    const w = createWorld(DT / 2), sim = new PlayerSim(w, tune(showBuild('kitsune'))); sim.car.place(30, 0, 0, 0);
    const go = (n: number, i: Partial<Input>) => { for (let k = 0; k < n; k++) tick(w, [{ sim, input: { ...NO_INPUT, ...i } }]); };
    go(30, {}); go(1, { buttons: BTN.USE }); expect(sim.onFoot).toBe(true); const x0 = sim.p[1], z0 = sim.p[3]; go(150, { throttle: 1, look: 0 });
    expect(Math.hypot(sim.p[1] - x0, sim.p[3] - z0)).toBeGreaterThan(3.8); expect(sim.p[2]).toBeCloseTo(0, 0);
    go(1, { buttons: BTN.USE }); expect(sim.onFoot).toBe(true); go(170, { brake: 1, look: 0 }); go(1, { buttons: BTN.USE }); expect(sim.onFoot).toBe(false);
  });
});

it('drift scoring rewards angle and time, banks once, and is lost on a crash', () => {
  const d = new DriftScorer(), car: any = { driftAngle: 0.6, grounded: 4, speed: 18, forwardSpeed: 15 }; for (let i = 0; i < 300; i++) expect(d.update(car, DT)).toBe(0);
  expect(d.combo).toBeGreaterThanOrEqual(3); car.driftAngle = 0; let got = 0; for (let i = 0; i < 120; i++) got += d.update(car, DT); expect(got).toBeGreaterThan(500); expect(d.points).toBe(0);
  car.driftAngle = 0.6; for (let i = 0; i < 100; i++) d.update(car, DT); d.crash(); expect(d.points).toBe(0);
});
