import { describe, expect, it } from 'vitest';
import { BANGS, NOTES, showBuild, SPOOLS, VALVES } from '@shared/build.ts';
import { CAR_IDS, CARS, type CarId } from '@shared/cars.ts';
import { CarVoice, REST_PARAMS, type VoiceParams } from '../client/src/audio/dsp.ts';
const SR = 32000;
const run = (id: CarId, p: Partial<VoiceParams>, sec = 1, warm = 0.4) => { const v = new CarVoice(SR, CARS[id].voice, 3); Object.assign(v.p, REST_PARAMS, p); v.render(new Float32Array(SR * warm)); const o = new Float32Array(SR * sec); v.render(o); return { v, o }; };
const rms = (o: Float32Array) => Math.sqrt(o.reduce((s, x) => s + x * x, 0) / o.length);
const mag = (o: Float32Array, f: number) => { let a = 0, b = 0; for (let i = 0; i < o.length; i++) { const w = 0.5 - 0.5 * Math.cos((i / o.length) * 6.28318), t = (6.28318 * f * i) / SR; a += o[i] * w * Math.cos(t); b += o[i] * w * Math.sin(t); } return (2 * Math.hypot(a, b)) / o.length; };
/** Log-spaced spectral fingerprint, level removed. */
const print = (o: Float32Array) => { const m: number[] = []; for (let f = 40; f < 9000; f *= 1.09) { let e = 0; for (const k of [0.98, 1, 1.02]) e += mag(o, f * k); m.push(Math.log10(e + 1e-6)); } const a = m.reduce((s, x) => s + x, 0) / m.length; return m.map((x) => x - a); };

const ENGINES = CAR_IDS.filter((c) => !CARS[c].voice.electric);
describe('engine synthesis', () => {
  it.each(ENGINES)('%s: sounds at idle, gets louder under load, never clips or blows up', (id) => {
    const c = CARS[id], idle = run(id, { rpm: c.idle }).o, full = run(id, { rpm: c.redline * 0.8, throttle: 1, boost: 1, speed: 40, exhaust: 3, turbo: 3 }).o;
    expect(rms(idle)).toBeGreaterThan(0.01); expect(rms(full)).toBeGreaterThan(rms(idle) * 1.3); for (const o of [idle, full]) expect(Math.max(...o.map(Math.abs))).toBeLessThanOrEqual(1);
  });
  it.each(ENGINES)('%s: pitch follows rpm through its firing order', (id) => {
    const c = CARS[id], rpm = Math.min(4200, c.redline * 0.8), f = (rpm / 120) * c.voice.firing.length, { o } = run(id, { rpm, throttle: 0.9 }, 1); const h = [0.5, 1, 2].reduce((s, k) => s + mag(o, f * k), 0), off = [0.5, 1, 2].reduce((s, k) => s + mag(o, f * k * 1.063), 0); expect(h).toBeGreaterThan(off * 3);
  });
  it('no two cars share a sound', () => {
    const P = CAR_IDS.map((id) => print(run(id, { rpm: Math.min(4000, CARS[id].redline * 0.8), speed: 8, throttle: 0.8, boost: 0.6 }, 0.5).o)); let least = 9;
    for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) least = Math.min(least, Math.sqrt(P[i].reduce((s, x, k) => s + (x - P[j][k]) ** 2, 0) / P[i].length)); expect(least).toBeGreaterThan(0.2);
  });
  it('the supercharged cars whine: a tone locked to the crank, louder under load, set by its own slider', () => {
    for (const id of ['charger', 'challenger', 'trackhawk'] as const) { const q = CARS[id].voice.blower!, tone = (rpm: number, p: Partial<VoiceParams> = {}) => { const o = run(id, { rpm, throttle: 1, ...p }, 0.5).o, f = (rpm / 60) * q.ratio * 4; return mag(o, f) + mag(o, f * 2.004) + mag(o, f * 3.01); };
      for (const rpm of [3000, 5200]) expect(tone(rpm), id).toBeGreaterThan(tone(rpm, { whine: 0 }) * 3); expect(tone(5200), id).toBeGreaterThan(tone(5200, { throttle: 0 }) * 1.8); expect(tone(5200, { whine: 2 }), id).toBeGreaterThan(tone(5200) * 1.3); }
    const loud = (id: CarId) => { const v = showBuild(id).v; return rms(run(id, { rpm: 6000, throttle: 1, boost: 0.9, exhaust: v.exhaustP, note: v.exhaustNote, turbo: v.turbo }, 0.5).o); }; expect(loud('supra')).toBeGreaterThan(Math.max(...(['raijin', 'boreal', 'golf5', 'octavia'] as const).map(loud))); // the loud one
  });
  it('the electric scooter is silent at rest, whirrs when it moves, rises with speed and has a bell', () => {
    const at = (rpm: number, throttle = 1) => run('villam', { rpm, throttle, speed: rpm / 340 }).o, top = (o: Float32Array) => { let b = 0, f0 = 0; for (let f = 80; f < 6000; f *= 1.01) { const e = mag(o, f); if (e > b) { b = e; f0 = f; } } return f0; };
    expect(rms(run('villam', { rpm: 0 }).o)).toBeLessThan(0.002); expect(rms(at(3000))).toBeGreaterThan(0.004); expect(top(at(3600))).toBeGreaterThan(top(at(1200)) * 1.5); expect(rms(run('villam', { rpm: 0, horn: 1 }, 0.3, 0.05).o)).toBeGreaterThan(0.005);
  });
  it('turbo cars surge on lift-off, naturally aspirated cars do not', () => {
    const lift = (id: CarId) => { const { v } = run(id, { rpm: 5000, throttle: 1, boost: 0.9 }); v.p.throttle = 0; v.p.boost = 0; const o = new Float32Array(SR * 0.3); v.render(o); let e = 0; for (let f = 1400; f < 3200; f += 60) e += mag(o, f); return e; }; expect(lift('kitsune')).toBeGreaterThan(lift('falke') * 1.6);
  });
  it('backfires, purge, nitro, tyre squeal and limiter all change the output', () => {
    const base = { rpm: 5000, throttle: 0.5 }, b = rms(run('raijin', base).o); for (const p of [{ purge: 1 }, { nitro: 1 }, { skid: 1, speed: 20 }]) expect(rms(run('raijin', { ...base, rpm: 1000, throttle: 0, ...p }).o)).toBeGreaterThan(rms(run('raijin', { ...base, rpm: 1000, throttle: 0 }).o) * 1.05);
    const { v } = run('raijin', base); v.pop(1); const o = new Float32Array(SR * 0.05); v.render(o); expect(rms(o)).toBeGreaterThan(b); expect(rms(run('raijin', { ...base, throttle: 1, limit: 1 }).o)).toBeLessThan(rms(run('raijin', { ...base, throttle: 1 }).o));
  });
  it('the Passat turns brutal when it rages: louder, torn, with a screaming turbo, but it never clips', () => {
    const p = { rpm: 4300, throttle: 1, boost: 0.85 }, calm = run('arany', p).o, mad = run('arany', { ...p, rage: 1 }).o, band = (o: Float32Array, a: number, b: number) => { let e = 0; for (let f = a; f < b; f *= 1.012) e += mag(o, f) ** 2; return Math.sqrt(e); };
    expect(rms(mad)).toBeGreaterThan(rms(calm) * 1.25); expect(band(mad, 1500, 5000)).toBeGreaterThan(band(calm, 1500, 5000) * 2.5); expect(band(mad, 7500, 10000)).toBeGreaterThan(band(calm, 7500, 10000) * 2.5); expect(Math.max(...mad.map(Math.abs))).toBeLessThanOrEqual(1);
  });
  it('a bang shakes the floor only while it rages', () => {
    const low = (rage: number) => { const { v } = run('arany', { rpm: 3000, throttle: 1, rage }); const a = new Float32Array(SR * 0.12), b = new Float32Array(SR * 0.12); v.render(a); v.pop(1); v.render(b); const E = (o: Float32Array) => { let e = 0; for (let f = 34; f < 90; f += 4) e += mag(o, f) ** 2; return Math.sqrt(e); }; return E(b) - E(a); }; expect(low(1)).toBeGreaterThan(Math.abs(low(0)) + 0.1);
  });
  const lift = (id: CarId, p: Partial<VoiceParams>, sec = 1) => { const { v } = run(id, { rpm: 5000, throttle: 1, boost: 0.9, ...p }); v.p.throttle = 0; v.p.boost = 0; const o = new Float32Array(SR * sec); v.render(o); return o; }, differ = (P: number[][]) => { let least = 9; for (let i = 0; i < P.length; i++) for (let j = 0; j < i; j++) least = Math.min(least, Math.sqrt(P[i].reduce((s, x, k) => s + (x - P[j][k]) ** 2, 0) / P[i].length)); return least; };
  it('six spools, six dump valves, four exhaust notes and five bangs all sound different, and none clips', () => {
    const all: Float32Array[] = [], P = (o: Float32Array) => { all.push(o); return print(o); };
    // The spool alone: the same run with it turned down, subtracted. Its narrow tones slip between the bands of a full-mix fingerprint.
    const spool = (spool: number) => { const on = run('kitsune', { rpm: 5000, throttle: 1, boost: 0.9, spool }, 0.4).o, off = run('kitsune', { rpm: 5000, throttle: 1, boost: 0.9, spool, spoolVol: 0 }, 0.4).o; all.push(on); return [on.map((x, i) => x - off[i]), off] as const; }, S = SPOOLS.map((_, i) => spool(i));
    expect(differ(S.map(([x]) => print(x))), 'spools').toBeGreaterThan(0.2); S.forEach(([x, off], i) => { if (i) expect(rms(x), SPOOLS[i]).toBeGreaterThan(rms(off) * 0.08); });
    expect(differ(VALVES.map((_, valve) => P(lift('kitsune', { valve, rpm: 1200 }, 0.5)))), 'valves').toBeGreaterThan(0.05);
    expect(differ(NOTES.map((_, note) => P(run('kitsune', { rpm: 5000, throttle: 1, note }, 0.4).o))), 'notes').toBeGreaterThan(0.05);
    expect(differ(BANGS.map((_, i) => { const { v } = run('kitsune', { rpm: 900 }); v.pop(1, i + 1); const o = new Float32Array(SR * 0.3); v.render(o); return P(o); })), 'bangs').toBeGreaterThan(0.05);
    for (const spool of [1, 3, 5]) all.push(run('arany', { rpm: 4300, throttle: 1, boost: 1, rage: 1, spool, spoolVol: 2, turbo: 3, exhaust: 3, note: 3 }, 0.3).o); for (const o of all) expect(o.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(1);
  });
  it('a turbo kit gives a car without a turbo a spool and a dump valve; the volume sliders work', () => {
    const hi = (o: Float32Array) => { let e = 0; for (let f = 1400; f < 6000; f *= 1.02) e += mag(o, f) ** 2; return Math.sqrt(e); }; const on = { turbo: 1, valve: 2, rpm: 1500 }; expect(hi(lift('falke', on, 0.4))).toBeGreaterThan(hi(lift('falke', { ...on, turbo: 0 }, 0.4)) * 1.5); expect(hi(lift('falke', { ...on, valveVol: 2 }, 0.4))).toBeGreaterThan(hi(lift('falke', { ...on, valveVol: 0 }, 0.4)) * 1.8);
  });
  it('is cheap enough for a full street', () => { const v = new CarVoice(48000, CARS.stern.voice); Object.assign(v.p, { rpm: 6000, throttle: 1, skid: 1, speed: 30 }); const o = new Float32Array(48000); v.render(o); const t = performance.now(); v.render(o); expect(performance.now() - t).toBeLessThan(80); });
});
