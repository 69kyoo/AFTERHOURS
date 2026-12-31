import { describe, expect, it } from 'vitest';
import { FIELDS, fits, MAX_VINYLS, randomBuild, applySetup, dyno, offers, sanitizeBuild, SETUPS, showBuild, tune, TUNING, type Field, type FieldKey } from '@shared/build.ts';
import { CAR_IDS, CARS } from '@shared/cars.ts';
import { sanitizeCharacter } from '@shared/character.ts';

describe('vehicle configuration', () => {
  it('has twenty-eight vehicles that genuinely differ', () => {
    expect(CAR_IDS).toHaveLength(28);
    for (const k of ['mass', 'torque', 'redline', 'steerMax', 'gripF', 'springHz', 'wheelbase'] as const) expect(new Set(CAR_IDS.map((c) => CARS[c][k])).size, k).toBeGreaterThanOrEqual(8);
    expect(new Set(CAR_IDS.map((c) => JSON.stringify(CARS[c].voice))).size).toBe(28); expect(new Set(CAR_IDS.map((c) => CARS[c].name)).size).toBe(28); for (const c of CAR_IDS) expect(CARS[c].name.length, c).toBeLessThanOrEqual(20);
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
    expect(groups).toEqual(new Set(['BODY', 'WHEELS', 'PAINT', 'STANCE', 'LIGHTS', ...TUNING]));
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
    expect(up.torque).toBeGreaterThan(base.torque * 1.2); expect(up.gripR).toBeGreaterThan(base.gripR); expect(up.brakeF).toBeGreaterThan(base.brakeF); expect(up.brakeR).toBeGreaterThan(base.brakeR);
  });
  it('every tuning part and slider changes the physics or the sound, and none of them is a dead control', () => {
    const SOUND: FieldKey[] = ['exhaustNote', 'whineVol', 'spoolSound', 'spoolVol', 'valveSound', 'valveVol', 'alSound', 'alVol', 'alRate', 'alChaos', 'alFlame', 'alColor', 'alStyle', 'alLength', 'alCore', 'alEdge', 'alLinger', 'alSparks', 'alSmoke']; // heard or seen, covered by the audio and browser tests
    for (const [k, f] of Object.entries(FIELDS) as [FieldKey, Field][]) { if (!(TUNING as readonly string[]).includes(f.group) || SOUND.includes(k)) continue; const b = showBuild('boreal'); b.v.antilag = k === 'antilag' ? 0 : 2; const at = (x: number) => JSON.stringify(tune(sanitizeBuild({ ...b, v: { ...b.v, [k]: x } }))); expect(at(f.kind === 'num' ? f.min : 0), k).not.toBe(at(f.kind === 'num' ? f.max : 2)); }
  });
  it('an old on/off anti-lag switch becomes a level, and only useful settings are offered', () => {
    const b = showBuild('falke'); expect(sanitizeBuild({ ...b, v: { ...b.v, antilag: true } }).v.antilag).toBe(2); expect(sanitizeBuild({ ...b, v: { ...b.v, antilag: false } }).v.antilag).toBe(0);
    expect(offers(b, 'valveSound')).toBe(false); expect(offers(b, 'alRate')).toBe(false); expect(offers(b, 'split')).toBe(false); b.v.turbo = 1; b.v.antilag = 1; expect(offers(b, 'valveSound')).toBe(true); expect(offers(b, 'alRate')).toBe(true); expect(offers(showBuild('raijin'), 'split')).toBe(true); expect(offers(showBuild('villam'), 'antilag')).toBe(false);
  });
  it('the supercharger whine is only offered on the cars that have one', () => { expect(CAR_IDS.filter((c) => offers(showBuild(c), 'whineVol'))).toEqual(['charger', 'challenger', 'trackhawk']); });
  it('a bigger turbo and more pressure give more power but arrive later', () => {
    const b = showBuild('kitsune'), at = (turbo: number, boost: number) => dyno(tune({ ...b, v: { ...b.v, turbo, boost } })); expect(at(3, 1).hp).toBeGreaterThan(at(1, 1).hp * 1.08); expect(at(3, 1).lag).toBeGreaterThan(at(1, 1).lag * 1.5); expect(at(1, 2).hp).toBeGreaterThan(at(1, 1).hp * 1.1); expect(at(1, 2).lag).toBeGreaterThan(at(1, 1).lag);
  });
  it('setups change the tuning and leave the looks alone', () => {
    for (const c of CAR_IDS) SETUPS.forEach((_, i) => { const a = showBuild(c), b = applySetup(a, i); expect(sanitizeBuild(b)).toEqual(b); expect([b.v.paint, b.v.spoiler, b.v.rimF, b.vinyls]).toEqual([a.v.paint, a.v.spoiler, a.v.rimF, a.vinyls]); });
    const f = applySetup(applySetup(showBuild('raijin'), 5), 0); expect(f.v.antilag).toBe(0); expect(f.v.engine).toBe(0); expect(dyno(tune(applySetup(f, 4))).hp).toBeGreaterThan(dyno(tune(f)).hp * 1.3);
  });
  it('sanitises characters', () => { const c = sanitizeCharacter({ hair: 99, top: 1, skin: 'x' }); expect(c.hair).toBe(1); expect(c.top).toBe(1); expect(c.skin).toMatch(/^#/); });
});
