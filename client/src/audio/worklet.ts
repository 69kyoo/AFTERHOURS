import type { EngineVoice } from '@shared/cars.ts';
import { CarVoice, type VoiceParams } from './dsp.ts';
declare const sampleRate: number; declare function registerProcessor(n: string, c: unknown): void;
declare class AudioWorkletProcessor { readonly port: MessagePort; }

/** Runs one CarVoice on the audio thread, so a slow frame can never make an engine stutter. */
class CarProcessor extends AudioWorkletProcessor {
  private v: CarVoice | null = null; private alive = true;
  constructor() { super(); this.port.onmessage = (e: MessageEvent<{ voice?: EngineVoice; seed?: number; p?: VoiceParams; pop?: number; kind?: number; stop?: boolean }>) => { const m = e.data; if (m.voice) { const old = this.v; this.v = new CarVoice(sampleRate, m.voice, m.seed ?? 1); if (old) this.v.p = old.p; } if (m.p && this.v) this.v.p = m.p; if (m.pop) this.v?.pop(m.pop, m.kind); if (m.stop) this.alive = false; }; }
  process(_i: Float32Array[][], o: Float32Array[][]) { const c = o[0]?.[0]; if (c && this.v) this.v.render(c); return this.alive; }
}
registerProcessor('car-voice', CarProcessor);
