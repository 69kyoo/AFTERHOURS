import type * as THREE from 'three';
import { CARS } from '@shared/cars.ts';
import type { VehicleBuild } from '@shared/build.ts';
import { clamp, rng } from '@shared/math.ts';
import { REST_PARAMS, type VoiceParams } from './dsp.ts';
import { renderTrack, TRACKS } from './music.ts';
import workletUrl from './worklet.ts?worker&url';

export interface Volumes { master: number; engine: number; effects: number; ambience: number; music: number }
type Zone = 'garage' | 'plaza' | 'stadium' | 'forest' | 'industrial' | 'city';

/** One car in the mix: synth node, distance filter, position and a reverb send. */
export class CarSound {
  node: AudioWorkletNode; private lp: BiquadFilterNode; private gain: GainNode; private pan: PannerNode | null = null; private send: GainNode; params: VoiceParams = { ...REST_PARAMS }; private lastD = 0;
  constructor(private a: AudioSystem, build: VehicleBuild, seed: number, readonly own: boolean) {
    const c = a.ctx!; this.node = new AudioWorkletNode(c, 'car-voice', { numberOfInputs: 0, outputChannelCount: [1] }); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.gain = c.createGain(); this.gain.gain.value = 0; this.send = c.createGain(); this.send.gain.value = 0.3; this.node.connect(this.lp).connect(this.gain);
    if (own) this.gain.connect(a.bus.engine); else { const p = (this.pan = new PannerNode(c, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 7, rolloffFactor: 1.15, maxDistance: 400 })); this.gain.connect(p).connect(a.bus.engine); } (this.pan ?? this.gain).connect(this.send).connect(a.reverb!); this.setBuild(build, seed);
  }
  private voiced = '';
  /** Only a different car needs a new voice. Swapping parts keeps the engine running, so dragging a slider does not make it stutter. */
  setBuild(b: VehicleBuild, seed: number) { if (this.voiced !== b.car) { this.voiced = b.car; this.node.port.postMessage({ voice: CARS[b.car].voice, seed }); } const v = b.v; Object.assign(this.params, { exhaust: v.exhaustP, turbo: v.turbo, spool: v.spoolSound, spoolVol: v.spoolVol, valve: v.valveSound, valveVol: v.valveVol, note: v.exhaustNote, whine: v.whineVol }); }
  /** `kind` 0 is an ordinary backfire, 1 to 5 an anti-lag bang. */
  pop(a: number, kind = 0) { this.node.port.postMessage({ pop: a, kind }); }
  /** `inside` muffles the exhaust when the camera sits in the cabin. */
  update(x: number, y: number, z: number, cam: THREE.Vector3, dt: number, inside: boolean, level = 1) {
    const c = this.a.ctx!, t = c.currentTime, d = Math.hypot(x - cam.x, y - cam.y, z - cam.z), v = clamp((d - this.lastD) / Math.max(dt, 1e-3), -60, 60); this.lastD = d; const p = this.params; this.node.port.postMessage({ p: this.own ? p : { ...p, rpm: p.rpm * (343 / (343 + v * 0.8)) } });
    if (this.pan) { this.pan.positionX.setTargetAtTime(x, t, 0.04); this.pan.positionY.setTargetAtTime(y, t, 0.04); this.pan.positionZ.setTargetAtTime(z, t, 0.04); } this.gain.gain.setTargetAtTime(level, t, 0.08); this.lp.frequency.setTargetAtTime(inside ? 1500 : clamp(19000 * Math.exp(-d / 75), 500, 18000), t, 0.06); this.send.gain.setTargetAtTime(this.a.zone === 'garage' ? 0.75 : 0.1, t, 0.2);
  }
  dispose() { this.gain.gain.setTargetAtTime(0, this.a.ctx!.currentTime, 0.05); this.node.port.postMessage({ stop: true }); setTimeout(() => { this.node.disconnect(); this.gain.disconnect(); this.pan?.disconnect(); this.send.disconnect(); }, 250); }
}

/** Browser audio front end. Created on the first click or key press, because browsers require one. */
export class AudioSystem {
  ctx: AudioContext | null = null; ready = false; failed = ''; bus!: Record<'engine' | 'effects' | 'ambience' | 'music', GainNode>; reverb: ConvolverNode | null = null; zone: Zone = 'city'; private master!: GainNode; private muffle!: BiquadFilterNode; private noise!: AudioBuffer; private amb: Record<string, GainNode> = {}; private starting: Promise<void> | null = null; private musicSrc: AudioBufferSourceNode | null = null; private tracks: (AudioBuffer | null)[] = TRACKS.map(() => null); track = -1; private want = -1;
  vol: Volumes = { master: 0.8, engine: 0.9, effects: 0.9, ambience: 0.6, music: 0.35 };
  start() { if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return this.starting ?? Promise.resolve(); } return (this.starting = this.boot().catch((e) => { this.failed = String(e?.message ?? e); console.warn('Audio unavailable:', this.failed); })); }
  private async boot() {
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); void c.resume(); await c.audioWorklet.addModule(workletUrl); const m = (this.master = c.createGain()), k = c.createDynamicsCompressor(); k.threshold.value = -14; k.ratio.value = 4; k.attack.value = 0.004; k.release.value = 0.18; const f = (this.muffle = c.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = 20000; m.connect(f).connect(k).connect(c.destination); const g = () => { const x = c.createGain(); x.connect(m); return x; }; this.bus = { engine: g(), effects: g(), ambience: g(), music: g() };
    const r = rng(9), ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; lp += (r() * 2 - 1 - lp) * (0.5 * Math.exp(-t * 1.6) + 0.06); d[i] = lp * Math.exp(-t * 2.7) * (t < 0.012 ? t / 0.012 : 1); } for (const e of [0.019, 0.031, 0.047, 0.066]) d[((e + ch * 0.003) * c.sampleRate) | 0] += 0.6; } this.reverb = c.createConvolver(); this.reverb.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.55; this.reverb.connect(rg).connect(this.bus.engine);
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1; this.ambience(); this.ready = true; this.setVolumes(this.vol); this.setZone(this.zone); if (this.want >= 0) void this.playMusic(this.want);
  }
  setVolumes(v: Volumes) { this.vol = v; if (!this.ready) return; const t = this.ctx!.currentTime; this.master.gain.setTargetAtTime(v.master, t, 0.05); this.bus.engine.gain.setTargetAtTime(v.engine * 0.85, t, 0.05); this.bus.effects.gain.setTargetAtTime(v.effects, t, 0.05); this.bus.ambience.gain.setTargetAtTime(v.ambience, t, 0.05); this.bus.music.gain.setTargetAtTime(v.music * 0.8, t, 0.05); }
  /** Looping beds: wind and traffic, crickets, garage ventilation. Cross-faded by zone. */
  private ambience() {
    const c = this.ctx!, bed = (name: string, f: number, q: number, type: BiquadFilterType, lfo: number, depth: number) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), a = c.createGain(), o = c.createOscillator(), og = c.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = 1 - depth; o.frequency.value = lfo; og.gain.value = depth; o.connect(og).connect(a.gain); g.gain.value = 0; s.connect(b).connect(a).connect(g).connect(this.bus.ambience); s.start(); o.start(); this.amb[name] = g; };
    bed('traffic', 190, 0.5, 'lowpass', 0.07, 0.3); bed('wind', 520, 0.8, 'bandpass', 0.13, 0.5); bed('crickets', 4300, 26, 'bandpass', 17, 0.5); bed('vent', 118, 3, 'bandpass', 0.9, 0.12); const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 100; o.type = 'triangle'; g.gain.value = 0; o.connect(g).connect(this.bus.ambience); o.start(); this.amb.hum = g;
  }
  setZone(z: Zone) { this.zone = z; if (!this.ready) return; const m: Record<Zone, Record<string, number>> = { garage: { traffic: 0.05, vent: 0.9, hum: 0.02 }, plaza: { traffic: 0.34, wind: 0.05 }, city: { traffic: 0.4, wind: 0.05 }, stadium: { traffic: 0.2, wind: 0.09, hum: 0.006 }, forest: { traffic: 0.06, wind: 0.13, crickets: 0.32 }, industrial: { traffic: 0.24, vent: 0.22, hum: 0.012 } }; for (const [k, g] of Object.entries(this.amb)) g.gain.setTargetAtTime(m[z][k] ?? 0, this.ctx!.currentTime, 0.7); }
  listener(cam: THREE.PerspectiveCamera) { if (!this.ready) return; const l = this.ctx!.listener, e = cam.matrixWorld.elements; if (l.positionX) { l.positionX.value = e[12]; l.positionY.value = e[13]; l.positionZ.value = e[14]; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } }
  private burst(f: number, q: number, d: number, a: number, type: BiquadFilterType = 'bandpass', to?: AudioNode) { const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(to ?? this.bus.effects); s.start(t, Math.random() * 2); s.stop(t + d); }
  private tone(f: number, f1: number, d: number, a: number, type: OscillatorType = 'sine', at = 0) { const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.bus.effects); o.start(t); o.stop(t + d + 0.02); }
  hit(k: number) { if (!this.ready) return; this.burst(320, 0.7, 0.16 + k * 0.2, 0.9 * k); this.burst(2600, 1.5, 0.1 + k * 0.25, 0.35 * k); this.tone(95, 42, 0.18, 0.6 * k); }
  /** Slow motion: everything sinks under a low-pass and comes back with the picture. */
  slow(on: boolean) { if (this.ready) this.muffle.frequency.setTargetAtTime(on ? 420 : 20000, this.ctx!.currentTime, on ? 0.06 : 0.3); }
  /** The big one: metal, glass and a long sub drop. */
  crash() { if (!this.ready) return; const n = this.reverb ?? undefined; this.burst(210, 0.6, 0.7, 1.3); this.burst(1500, 0.8, 0.35, 0.8, 'bandpass', n); this.burst(6200, 1.2, 0.9, 0.3, 'highpass'); this.tone(82, 24, 1.5, 0.9); for (let i = 0; i < 9; i++) this.tone(2600 + Math.random() * 3800, 2200 + Math.random() * 2000, 0.07 + Math.random() * 0.12, 0.05, 'triangle', 0.05 + Math.random() * 0.6); }
  step(run: boolean) { if (this.ready) this.burst(run ? 900 : 700, 1.1, 0.07, run ? 0.16 : 0.09); }
  door(shut: boolean) { if (!this.ready) return; this.burst(shut ? 240 : 1500, 1, shut ? 0.14 : 0.06, shut ? 0.8 : 0.25); if (shut) this.tone(120, 60, 0.1, 0.35); }
  ui(k: 'move' | 'ok' | 'back' | 'bank' | 'note' | 'combo' | 'spray' | 'shutter') {
    if (!this.ready) return; if (k === 'move') this.tone(1250, 1100, 0.035, 0.05, 'square'); else if (k === 'ok') { this.tone(620, 1240, 0.09, 0.09, 'square'); this.burst(5200, 1, 0.05, 0.08); } else if (k === 'back') this.tone(700, 330, 0.09, 0.08, 'square'); else if (k === 'note') { this.tone(880, 880, 0.07, 0.06, 'triangle'); this.tone(1320, 1320, 0.1, 0.06, 'triangle', 0.07); } else if (k === 'combo') this.tone(520, 1040, 0.12, 0.08, 'sawtooth'); else if (k === 'spray') this.burst(5200, 0.6, 0.3, 0.14); else if (k === 'shutter') { this.burst(3400, 1, 0.03, 0.4); setTimeout(() => this.burst(2400, 1, 0.05, 0.35), 70); } else [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.16, 0.08, 'triangle', i * 0.06));
  }
  async playMusic(i: number) { this.want = i; if (!this.ready) return; const c = this.ctx!; const old = this.musicSrc; this.musicSrc = null; if (old) { try { old.stop(); } catch { /* already ended */ } } if (i < 0) { this.track = -1; return; } this.track = i; const b = (this.tracks[i] ??= await renderTrack(i)); if (this.want !== i || this.musicSrc) return; const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.bus.music); s.start(); this.musicSrc = s; }
  suspend(on: boolean) { if (!this.ctx) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }
}
