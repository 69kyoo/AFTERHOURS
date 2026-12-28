import { rng } from '@shared/math.ts';
/**
 * Original procedural soundtrack: four short loops in the breakbeat / two-step / trance-pad vein of early-2000s tuner
 * culture. Rendered offline once per track from seeds, so there is nothing to license and nothing to download.
 */
export const TRACKS = [
  { name: 'SODIUM RUN', bpm: 138, seed: 11, root: 43, scale: [0, 3, 5, 7, 10], style: 0 }, { name: 'NAGYERDŐ 3AM', bpm: 128, seed: 24, root: 41, scale: [0, 2, 3, 7, 10], style: 1 },
  { name: 'BOOST LEAK', bpm: 172, seed: 37, root: 40, scale: [0, 3, 5, 6, 10], style: 2 }, { name: 'WET ASPHALT', bpm: 96, seed: 52, root: 45, scale: [0, 2, 3, 7, 8], style: 3 },
] as const;
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export async function renderTrack(i: number, sr = 32000): Promise<AudioBuffer> {
  const T = TRACKS[i], r = rng(T.seed), beat = 60 / T.bpm, bars = 16, len = bars * 4 * beat, c = new OfflineAudioContext(2, Math.ceil(len * sr), sr), out = c.createDynamicsCompressor(); out.threshold.value = -12; out.ratio.value = 5; out.connect(c.destination);
  const nb = c.createBuffer(1, sr, sr), nd = nb.getChannelData(0); for (let k = 0; k < sr; k++) nd[k] = r() * 2 - 1;
  const duck = c.createGain(); duck.connect(out); const dly = c.createDelay(1), fb = c.createGain(), dg = c.createGain(); dly.delayTime.value = beat * 0.75; fb.gain.value = 0.42; dg.gain.value = 0.32; dly.connect(fb).connect(dly); dly.connect(dg).connect(duck);
  const env = (t: number, a: number, d: number, to: AudioNode = out) => { const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d); g.connect(to); return g; };
  const noise = (t: number, a: number, d: number, f: number, type: BiquadFilterType = 'highpass') => { const s = c.createBufferSource(), q = c.createBiquadFilter(); s.buffer = nb; q.type = type; q.frequency.value = f; s.connect(q).connect(env(t, a, d)); s.start(t, r() * 0.5); s.stop(t + d); };
  const kick = (t: number) => { const o = c.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.09); o.connect(env(t, 0.85, 0.28)); o.start(t); o.stop(t + 0.3); duck.gain.setValueAtTime(0.45, t); duck.gain.linearRampToValueAtTime(1, t + beat * 0.6); };
  const snare = (t: number, a = 0.4) => { noise(t, a, 0.17, 1500); const o = c.createOscillator(); o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08); o.connect(env(t, a * 0.7, 0.11)); o.start(t); o.stop(t + 0.12); };
  const syn = (t: number, m: number, d: number, a: number, type: OscillatorType, cut: number, det: number, to: AudioNode, sweep = 1) => { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.Q.value = 5; q.frequency.setValueAtTime(cut, t); q.frequency.exponentialRampToValueAtTime(cut * sweep, t + d); const g = env(t, a, d, to); q.connect(g); for (const x of [-det, det]) { const o = c.createOscillator(); o.type = type; o.frequency.value = hz(m); o.detune.value = x; o.connect(q); o.start(t); o.stop(t + d + 0.02); } };
  const K = [[0, 10], [0, 4, 8, 12], [0, 10, 11], [0, 7, 10]][T.style], S = [[4, 12], [4, 12], [4, 12], [8]][T.style], prog = [0, 0, 3, 2].map((k) => T.scale[k % 5]), arp = Array.from({ length: 16 }, () => (r() < 0.62 ? T.scale[(r() * 5) | 0] + (r() < 0.3 ? 12 : 0) : -1)), bass = Array.from({ length: 16 }, (_, k) => (k % 4 === 0 || r() < 0.4 ? (r() < 0.75 ? 0 : T.scale[(r() * 4) | 0]) : -1));
  for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) {
    const t = b * 4 * beat + (s * beat) / 4 + (s % 2 ? beat * (T.style === 3 ? 0.045 : 0.02) : 0), root = T.root + prog[(b >> 1) % 4], brk = b % 8 === 7 && s >= 8;
    if (b >= 2) { if (K.includes(s) && !brk) kick(t); if (S.includes(s)) snare(t); if (T.style !== 1 && (s === 7 || s === 9) && r() < 0.4) snare(t, 0.1); if (brk && s % 2 === 0) snare(t, 0.15 + s * 0.012); }
    noise(t, s % 4 === 2 ? 0.13 : 0.05 + r() * 0.03, s % 4 === 2 ? 0.09 : 0.03, 8000); if (bass[s] >= 0 && b >= 2) syn(t, root - 12 + bass[s], beat * 0.32, 0.4, 'sawtooth', 620, 6, duck, 0.3);
    if (b >= 4 && arp[s] >= 0 && !(b >= 12 && b < 14)) { const m = root + 24 + arp[s]; syn(t, m, 0.17, 0.085, 'square', 900 + 1900 * Math.sin((b / bars) * 3.14), 8, duck, 0.5); syn(t, m, 0.12, 0.05, 'sawtooth', 2200, 5, dly); }
    if (s === 0 && b % 2 === 0) for (const x of [0, T.scale[1] === 3 ? 3 : 7, 7, 14]) syn(t, root + 12 + x, beat * 8, 0.055, 'sawtooth', 500, 11, duck, 2.6);
  }
  return c.startRendering();
}
