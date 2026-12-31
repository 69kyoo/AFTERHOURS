import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { FIELDS, FLAMES, offers, sanitizeBuild, showBuild, type FieldKey } from '@shared/build.ts';
import { CAR_IDS, CARS } from '@shared/cars.ts';
import { FLAG, flagsOf } from '@shared/protocol.ts';
import { BTN, NO_INPUT } from '@shared/sim/input.ts';
import { rawBody } from '../client/src/car/body.ts';
import { rawBoxy } from '../client/src/car/boxy.ts';
import { buildMech, buildScooterMech, type Mech } from '../client/src/car/mech.ts';
import { FORMS } from '../client/src/car/forms.ts';
import { carve, PANEL, panelsOf } from '../client/src/car/panels.ts';
import { part, partNames, setParts } from '../client/src/car/parts.ts';
import { focusOf, hasXray } from '../client/src/car/Works.ts';
import { CUSTOM, flameLook, RAINBOW } from '../client/src/fx/Flames.ts';
import type { Geo } from '../client/src/render/geo.ts';

beforeAll(() => setParts(new Uint8Array(gunzipSync(readFileSync('client/src/car/parts.bin')))));
const RIDES = CAR_IDS.filter((c) => CARS[c].kind !== 'scooter'), raw = (b: ReturnType<typeof showBuild>) => (CARS[b.car].kind === 'car' ? rawBody(b, 0) : rawBoxy(b, 0));
const sound = (g: Geo, n: string) => { expect(g.p.length % 3, n).toBe(0); expect(g.p.every(Number.isFinite), n).toBe(true); const c = g.p.length / 3; expect(g.idx.every((i) => i >= 0 && i < c), n).toBe(true); };
const parts = (m: Mech) => JSON.stringify([Object.values(m.g).map((g) => [g.p, g.c].map((l) => [l.length, l.reduce((a, x, i) => a + x * (1 + (i % 7)), 0)])), m.moving.map((q) => q.part), m.spin.map((q) => q.part)]);

describe('Blender parts', () => {
  it('every part decodes to clean geometry', () => {
    expect(partNames().length).toBeGreaterThan(60);
    for (const n of partNames()) { const p = part(n); expect(p.n, n).toBeGreaterThan(3); expect(p.p.every(Number.isFinite), n).toBe(true); expect(p.nor.every(Number.isFinite), n).toBe(true); expect(p.i.length % 3, n).toBe(0); expect(Math.max(...p.i), n).toBeLessThan(p.n); }
  });
  it('every car opens: each panel it offers has bodywork of its own', () => {
    for (const c of RIDES) { const b = showBuild(c), k = carve(b, raw(b)); sound(k.shell, c); let bits = 0; for (const q of k.panels) { sound(q.shell, c); expect(q.shell.idx.length, `${c} ${q.p.bit}`).toBeGreaterThan(30); bits |= q.p.bit; } expect(bits, c).toBe(panelsOf(CARS[c])); }
    expect(panelsOf(CARS.villam)).toBe(0); expect(panelsOf(CARS.hajdu) & PANEL.HOOD).toBe(0);
  }, 30000);
  it('every car has an engine under the bonnet, and a turbo only when it is turbocharged', () => {
    for (const c of RIDES) { const b = showBuild(c), m = buildMech(b, raw(b)); for (const [n, g] of Object.entries(m.g)) sound(g, `${c} ${n}`); for (const n of ['engine', 'exhaust', 'box', 'susp', 'brakes'] as const) expect(m.g[n].idx.length, `${c} ${n}`).toBeGreaterThan(100); expect(m.moving.length, c).toBeGreaterThan(3); }
    const b = showBuild('falke'), r = raw(b); expect(buildMech(b, r).g.turbo.idx.length).toBe(0); b.v.turbo = 2; expect(buildMech(b, r).g.turbo.idx.length).toBeGreaterThan(100);
    for (const c of ['charger', 'challenger', 'trackhawk'] as const) { const q = showBuild(c); expect(buildMech(q, raw(q)).spin.filter((x) => x.part === 'rotor').length, c).toBe(2); }
    const s = showBuild('villam'); expect(Object.values(buildScooterMech(s, rawBody(showBuild('kitsune'), 0).dims).g).some((g) => g.idx.length > 100)).toBe(true);
  }, 30000);
  it('upgrading an inside part changes what the x-ray shows', () => {
    const b = showBuild('kitsune'), r = raw(b), at = (k: FieldKey, v: number) => parts(buildMech({ ...b, v: { ...b.v, [k]: v } }, r));
    for (const k of ['engine', 'turbo', 'exhaustP', 'trans', 'susp', 'brakes'] as FieldKey[]) if (k in FIELDS) expect(at(k, 3), k).not.toBe(at(k, 0));
  });
  it('the x-ray opens on the inside tabs and points at the part being changed', () => {
    for (const t of ['ENGINE', 'TURBO', 'ANTILAG', 'GEARS', 'HANDLING']) { expect(hasXray(t), t).toBe(true); expect(focusOf('', t).length, t).toBeGreaterThan(0); } for (const t of ['BODY', 'PAINT', 'WHEELS']) expect(hasXray(t), t).toBe(false);
    expect(focusOf('brakes', 'HANDLING')).toContain('brakes'); expect(focusOf('turbo', 'TURBO')).toContain('turbo');
  });
});

describe('open panels on the wire', () => {
  it('each button bit arrives as its own flag, in the car and on foot', () => {
    const sim = { onFoot: false, car: { s: new Float64Array(64), launched: false }, p: new Float64Array(64) } as never;
    for (const [btn, flag] of [[BTN.HOOD, FLAG.HOOD], [BTN.BOOT, FLAG.BOOT], [BTN.DOOR, FLAG.DOOR], [BTN.DOORS, FLAG.DOORS]]) expect(flagsOf(sim, { ...NO_INPUT, buttons: btn }) & 0xf000).toBe(flag);
    expect(Object.values(FLAG).reduce((a, b) => a | b, 0)).toBe(0xffff);
  });
});

describe('flames', () => {
  it('every colour gives a look of its own, custom uses the picked colours and rainbow moves', () => {
    const v = showBuild('raijin').v, look = (alColor: number, t = 0, o = {}) => JSON.stringify(flameLook({ ...v, alColor, ...o }, t)); expect(RAINBOW).toBe(FLAMES.indexOf('Rainbow')); expect(CUSTOM).toBe(FLAMES.indexOf('Custom'));
    expect(new Set(FLAMES.map((_, i) => look(i))).size).toBe(FLAMES.length); expect(look(RAINBOW, 0)).not.toBe(look(RAINBOW, 1)); expect(look(CUSTOM, 0, { alEdge: '#00ff00' })).not.toBe(look(CUSTOM, 0, { alEdge: '#ff0000' })); expect(look(0, 0, { alEdge: '#00ff00' })).toBe(look(0));
  });
  it('flame settings are only offered when there are flames, and builds from before them still load', () => {
    const b = showBuild('raijin'); b.v.antilag = 0; expect(offers(b, 'alStyle')).toBe(false); b.v.antilag = 2; b.v.alFlame = 1; expect(offers(b, 'alStyle')).toBe(true); expect(offers(b, 'alCore')).toBe(false); b.v.alColor = CUSTOM; expect(offers(b, 'alCore')).toBe(true); b.v.alFlame = 0; expect(offers(b, 'alStyle')).toBe(false); expect(offers(b, 'alFlame')).toBe(true);
    const old = JSON.parse(JSON.stringify(showBuild('raijin'))); for (const k of ['alStyle', 'alLength', 'alCore', 'alEdge', 'alLinger', 'alSparks', 'alSmoke']) delete old.v[k]; const n = sanitizeBuild(old); expect(n.v.alStyle).toBe(0); expect(n.v.alLength).toBe(1); expect(n.v.alCore).toMatch(/^#/);
  });
});

describe('shape of the real car', () => {
  const ids = Object.keys(FORMS) as (keyof typeof FORMS)[];
  it('covers every car body that is generated', () => { expect(ids.length).toBe(22); });
  it.each(ids)('%s keeps to its measured outline', (id) => {
    const b = showBuild(id); b.v = { ...b.v, frontBumper: 0, rearBumper: 0, hood: 0, roof: 0, spoiler: 0, widebody: 0 };
    const f = FORMS[id], raw = rawBody(b, 1), O = raw.surf!.form!, { p, idx } = raw.shell;
    // Highest point of the finished mesh over the centre line at z.
    const height = (z: number) => { let y = 0; for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e] * 3, c = idx[t + ((e + 1) % 3)] * 3, d = (p[a + 2] - z) * (p[c + 2] - z); if (d > 0 || p[a + 2] === p[c + 2]) continue; const k = (z - p[a + 2]) / (p[c + 2] - p[a + 2]); if (Math.abs(p[a] + (p[c] - p[a]) * k) < 0.12) y = Math.max(y, p[a + 1] + (p[c + 1] - p[a + 1]) * k); } return y; };
    for (const v of p) if (!Number.isFinite(v)) throw new Error(`${id}: a corner is not a number`);
    for (const [z, y] of f.roof.slice(1, -1)) expect(Math.abs(height(z / 100) - y / 100), `roof at ${z}`).toBeLessThan(0.035);
    for (const [z, y] of f.hood.slice(1, -1)) expect(Math.abs(height(z / 100) - y / 100), `bonnet at ${z}`).toBeLessThan(0.035);
    const zs = Array.from({ length: p.length / 3 }, (_, i) => p[i * 3 + 2]); expect(Math.abs(Math.max(...zs) - O.zf)).toBeLessThan(0.06); expect(Math.abs(Math.min(...zs) - O.zr)).toBeLessThan(0.06);
    expect(Math.abs(O.zf - O.zr - CARS[id].length), 'length').toBeLessThan(0.16); expect(Math.abs(Math.max(...f.roof.map((q) => q[1])) / 100 - CARS[id].height), 'height').toBeLessThan(0.09);
  });
});
