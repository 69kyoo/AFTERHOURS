import { describe, expect, it } from 'vitest';
import { FIELDS, fits, MAX_VINYLS, randomBuild, sanitizeBuild, showBuild, tune, type Field } from '@shared/build.ts';
import { CAR_IDS, CARS } from '@shared/cars.ts';
import { sanitizeCharacter } from '@shared/character.ts';

describe('vehicle configuration', () => {
  it('has thirteen vehicles that genuinely differ', () => {
    expect(CAR_IDS).toHaveLength(13);
    for (const k of ['mass', 'torque', 'redline', 'steerMax', 'gripF', 'springHz', 'wheelbase'] as const) expect(new Set(CAR_IDS.map((c) => CARS[c][k])).size, k).toBeGreaterThanOrEqual(8);
    expect(new Set(CAR_IDS.map((c) => JSON.stringify(CARS[c].voice))).size).toBe(13); expect(new Set(CAR_IDS.map((c) => CARS[c].name)).size).toBe(13); for (const c of CAR_IDS) expect(CARS[c].name.length, c).toBeLessThanOrEqual(20);
    expect(new Set(CAR_IDS.map((c) => CARS[c].drive))).toEqual(new Set(['AWD', 'RWD', 'FWD']));
  });
  it('clamps hostile builds into range', () => {
    const b = sanitizeBuild({ car: '__proto__', name: '<img src=x onerror=1>', v: { engine: 999, paint: 'red;}', camberF: NaN, heightF: -50, underglow: 'yes', __proto__: { turbo: 3 } }, vinyls: Array(50).fill({ id: 1e9, x: Infinity, scale: 900, text: '<b>' }) });
    expect(CAR_IDS).toContain(b.car); expect(b.name).not.toMatch(/[<>=]/);
    expect(b.v.engine).toBe(3); expect(b.v.paint).toBe(FIELDS.paint.def); expect(b.v.camberF).toBe(FIELDS.camberF.def); expect(b.v.heightF).toBe(FIELDS.heightF.min); expect(b.v.underglow).toBe(false); expect(b.v.turbo).toBe(0);
    expect(b.vinyls).toHaveLength(MAX_VINYLS); expect(b.vinyls[0].scale).toBe(2.5); expect(b.vinyls[0].text).toBe('b');
  });
  it('round-trips valid builds unchanged', () => {
    for (let i = 0; i < 60; i++) { const b = randomBuild(CAR_IDS[i % CAR_IDS.length], i); expect(sanitizeBuild(JSON.parse(JSON.stringify(b)))).toEqual(b); }
    for (const c of CAR_IDS) expect(sanitizeBuild(showBuild(c))).toEqual(showBuild(c));
  });
  it('covers every category the garage offers', () => {
    const groups = new Set(Object.values(FIELDS as Record<string, Field>).map((f) => f.group));
    expect(groups).toEqual(new Set(['BODY', 'WHEELS', 'PAINT', 'STANCE', 'LIGHTS', 'PERFORMANCE']));
  });
  it('only offers parts that fit the vehicle', () => {
    expect(fits('car', 'spoiler')).toBe(true); for (const k of ['van', 'bus', 'scooter'] as const) expect(fits(k, 'spoiler'), k).toBe(false); expect(fits('scooter', 'turbo')).toBe(false); for (const k of ['car', 'van', 'bus', 'scooter'] as const) expect(fits(k, 'paint'), k).toBe(true);
  });
  it('fits a front badge by default, also on builds saved before the option existed, and lets it be removed', () => {
    for (const c of CAR_IDS) expect(showBuild(c).v.badge, c).toBe(0);
    const old = JSON.parse(JSON.stringify(showBuild('arany'))); delete old.v.badge; expect(sanitizeBuild(old).v.badge).toBe(0); old.v.badge = 1; expect(sanitizeBuild(old).v.badge).toBe(1);
    expect(fits('car', 'badge')).toBe(true); for (const k of ['van', 'bus', 'scooter'] as const) expect(fits(k, 'badge'), k).toBe(false);
  });
  it('gives builds saved under the old invented names their real name, and leaves the player\'s own names alone', () => {
    expect(sanitizeBuild({ ...showBuild('falke'), name: 'FALKE 328S' }).name).toBe('BMW 328i'); for (const n of ['VW PASSAT 1.9 TDI', 'VW PASSAT 1.9 PD']) expect(sanitizeBuild({ ...showBuild('arany'), name: n }).name).toBe('VW PASSAT 1.9 PDTDI'); expect(sanitizeBuild({ ...showBuild('falke'), name: 'Night bus' }).name).toBe('Night bus');
  });
  it('upgrades change the physics', () => {
    const b = showBuild('kitsune'), base = tune(b); b.v.engine = 3; b.v.tires = 3; b.v.brakes = 3; const up = tune(b);
    expect(up.torque).toBeGreaterThan(base.torque * 1.2); expect(up.gripR).toBeGreaterThan(base.gripR); expect(up.brake).toBeGreaterThan(base.brake);
  });
  it('sanitises characters', () => { const c = sanitizeCharacter({ hair: 99, top: 1, skin: 'x' }); expect(c.hair).toBe(1); expect(c.top).toBe(1); expect(c.skin).toMatch(/^#/); });
});
