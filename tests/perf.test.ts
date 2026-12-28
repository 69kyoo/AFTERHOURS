import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { showBuild, tune } from '@shared/build.ts';
import { CAR_IDS } from '@shared/cars.ts';
import { MAX_PLAYERS, SNAP_MAX } from '@shared/protocol.ts';
import { BTN, DT, NO_INPUT } from '@shared/sim/input.ts';
import { PlayerSim, tick } from '@shared/sim/player.ts';
import { createWorld } from '@shared/world/collision.ts';
import { spawns } from '@shared/world/layout.ts';

beforeAll(() => RAPIER.init());
describe('performance budgets', () => {
  it('simulates a full room well inside one 16.7 ms tick', () => {
    const w = createWorld(DT / 2), all = Array.from({ length: MAX_PLAYERS }, (_, i) => { const sim = new PlayerSim(w, tune(showBuild(CAR_IDS[i % CAR_IDS.length]))), s = spawns[i % spawns.length]; sim.car.place(s.x, s.y, s.z, s.yaw); return { sim, input: { ...NO_INPUT, throttle: 0.8, steer: i % 2 ? 0.8 : -0.8, buttons: i % 3 ? 0 : BTN.HANDBRAKE } }; });
    const T: number[] = []; for (let i = 0; i < 400; i++) { const a = performance.now(); tick(w, all); if (i > 60) T.push(performance.now() - a); } T.sort((a, b) => a - b); expect(T[T.length >> 1]).toBeLessThan(6); w.free(); // measured about 1 ms; the margin is for slow CI machines
  });
  it('keeps a full-room snapshot in one network packet', () => { expect(SNAP_MAX).toBeLessThan(1400); });
});
