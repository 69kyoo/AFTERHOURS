// npx tsx tools/voices.ts [dir]: level table per car, optionally writes a WAV sweep of each engine for listening.
import { writeFileSync, mkdirSync } from 'node:fs';
import { CAR_IDS, CARS } from '../shared/cars.ts';
import { CarVoice } from '../client/src/audio/dsp.ts';
const SR = 44100, dir = process.argv[2]; if (dir) mkdirSync(dir, { recursive: true });
for (const id of CAR_IDS) {
  const c = CARS[id], v = new CarVoice(SR, c.voice, 5), n = 128, row: string[] = []; const level = (rpm: number, thr: number, boost = thr) => { Object.assign(v.p, { rpm, throttle: thr, boost }); const o = new Float32Array(SR); v.render(o); v.render(o); let s = 0, pk = 0; for (const x of o) { s += x * x; pk = Math.max(pk, Math.abs(x)); } return `${Math.sqrt(s / o.length).toFixed(3)}/${pk.toFixed(2)}`; };
  row.push(level(c.idle, 0), level(3000, 0.3), level(3000, 1), level(c.redline * 0.95, 1), level(c.redline * 0.7, 0)); console.log(id.padEnd(9), 'idle', row[0], ' cruise', row[1], ' 3k wot', row[2], ' top wot', row[3], ' overrun', row[4]);
  if (dir) { const T = 14, o = new Float32Array(SR * T), b = new Float32Array(n); let rpm = c.idle, boost = 0; for (let i = 0; i + n < o.length; i += n) { const t = i / SR, thr = (t > 2 && t < 2.5) || (t > 3.5 && t < 8) || (t > 9 && t < 11.5) ? 1 : 0; const shift = (t > 5.6 && t < 5.8) || (t > 7 && t < 7.2) ? 1 : 0; rpm += (thr && !shift ? 3200 : -4200) * (n / SR) * (shift ? 3 : 1); rpm = Math.max(c.idle, Math.min(c.redline, rpm)); boost += ((thr && c.voice.turbo ? 1 : 0) - boost) * 0.004; Object.assign(v.p, { rpm, throttle: thr, boost, shift, limit: rpm >= c.redline - 60 ? 1 : 0, exhaust: 2, speed: 0 }); v.render(b); o.set(b, i); }
    const w = Buffer.alloc(44 + o.length * 2); w.write('RIFF', 0); w.writeUInt32LE(36 + o.length * 2, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(1, 22); w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 2, 28); w.writeUInt16LE(2, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(o.length * 2, 40); o.forEach((x, i) => w.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32000, 44 + i * 2)); writeFileSync(`${dir}/${id}.wav`, w); }
}
