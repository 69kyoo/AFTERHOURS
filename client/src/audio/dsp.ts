import type { EngineVoice } from '@shared/cars.ts';

/** Control values the game sends each frame. The synth interpolates them per sample. */
export interface VoiceParams {
  rpm: number; throttle: number; boost: number; limit: number; shift: number; nitro: number; purge: number; skid: number; speed: number; horn: number;
  /** upgrade levels, 0..3 */ exhaust: number; turbo: number;
  /** Which spool, dump valve and exhaust note is fitted (indexes into SPOOL, VALVE and NOTE), and how loud the first two are. */ spool: number; spoolVol: number; valve: number; valveVol: number; note: number;
  /** Supercharger level, 1 as built. */ whine: number;
  /** 0..1: a beast car being revved at a standstill. */ rage: number;
}
export const REST_PARAMS: VoiceParams = { rpm: 0, throttle: 0, boost: 0, limit: 0, shift: 0, nitro: 0, purge: 0, skid: 0, speed: 0, horn: 0, exhaust: 0, turbo: 0, spool: 0, spoolVol: 1, valve: 0, valveVol: 1, note: 0, whine: 1, rage: 0 };
const TAU = Math.PI * 2, clip01 = (x: number) => Math.max(0, Math.min(1, x));

/** Turbo spools, in the order of SPOOLS in build.ts. Pitch against the car's own whistle, how far it starts below full pitch, two partials with their ratio, breath, level, wobble; `belt` ties it to the crank instead of the boost. */
const SPOOL = [
  { hz: 1, lo: 0.32, a: 0.8, b: 0.35, r: 0.503, air: 0.75, amp: 1, vib: 0, belt: 0 }, // Factory
  { hz: 0.62, lo: 0.2, a: 1, b: 0.22, r: 2.01, air: 0.25, amp: 6, vib: 0, belt: 0 }, // Jet whistle
  { hz: 0.27, lo: 0.3, a: 0.75, b: 0.6, r: 1.5, air: 1.7, amp: 4.4, vib: 0, belt: 0 }, // Big rig
  { hz: 0.36, lo: 0.1, a: 0.7, b: 0.65, r: 1.012, air: 0.1, amp: 5.4, vib: 0.018, belt: 0 }, // Siren
  { hz: 0.5, lo: 0.36, a: 0.65, b: 0.65, r: 1.26, air: 0.5, amp: 5.2, vib: 0, belt: 0 }, // Twin scroll
  { hz: 1, lo: 1, a: 0.6, b: 0.5, r: 2, air: 0.12, amp: 5.2, vib: 0, belt: 0.36 }, // Blower whine
];
/** Dump valves, in the order of VALVES. Length, chop depth and its rate from start to end, steady air, centre pitch, sharpness, a reed tone, and how long the valve blows before the chop begins. The first one is the car's own. */
const VALVE = [
  null,
  { dur: 0.22, chop: 0, r0: 20, r1: 20, air: 0.16, hz: 900, q: 0.9, reed: 0, wait: 0 }, // Quiet
  { dur: 0.75, chop: 0, r0: 20, r1: 20, air: 0.85, hz: 3600, q: 0.75, reed: 0, wait: 0 }, // Blow-off
  { dur: 1.05, chop: 1.15, r0: 27, r1: 10, air: 0.02, hz: 1500, q: 0.3, reed: 0, wait: 0 }, // Flutter
  { dur: 0.95, chop: 0.95, r0: 17, r1: 13, air: 0.55, hz: 2700, q: 0.42, reed: 0, wait: 0.3 }, // Sequential
  { dur: 0.42, chop: 0, r0: 20, r1: 20, air: 0.16, hz: 1300, q: 0.4, reed: 0.42, wait: 0 }, // Goose
];
/** Exhaust notes, in the order of NOTES: how open the muffler is, tail pipe length, level. */
const NOTE = [{ open: 1, len: 1, g: 1 }, { open: 0.55, len: 1.32, g: 1.12 }, { open: 1.4, len: 0.76, g: 1 }, { open: 1.9, len: 1.08, g: 1.18 }];
/** Bangs: 0 is an ordinary backfire, then BANGS in order. Decay in seconds, brightness, level, bass thump, rolling tail, and echoes that follow it. */
const BANG = [
  { dec: 0.011, tone: 0.5, g: 1, boom: 0, tail: 0, after: 0 },
  { dec: 0.006, tone: 1, g: 0.85, boom: 0, tail: 0.05, after: 4 }, // Crackle
  { dec: 0.019, tone: 0.95, g: 1.5, boom: 0.5, tail: 0.4, after: 0 }, // Gunshot
  { dec: 0.01, tone: 0.35, g: 1.45, boom: 0.28, tail: 0, after: 0 }, // Machine gun
  { dec: 0.03, tone: 0.12, g: 1.2, boom: 1, tail: 1, after: 0 }, // Thunder
  { dec: 0.0045, tone: 0.75, g: 0.75, boom: 0, tail: 0, after: 2 }, // Popcorn
];

/** Quarter-wave pipe: a delay line with an inverting, lossy reflection. This is where the exhaust note gets its body. */
class Pipe {
  private buf = new Float32Array(4096); private i = 0; private lp = 0;
  tick(x: number, len: number, fb: number, damp: number) {
    const p = this.i - len + 4096, a = p | 0, f = p - a, b = this.buf, d = b[a & 4095] * (1 - f) + b[(a + 1) & 4095] * f;
    this.lp += (d - this.lp) * damp; const y = x - this.lp * fb; b[this.i] = y; this.i = (this.i + 1) & 4095; return y;
  }
}
/** State variable filter, band and low outputs. */
class Svf { l = 0; b = 0; tick(x: number, f: number, q: number) { this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h; return this.b; } }

/**
 * One car's complete voice, synthesised from its firing order. Nothing is sampled: each cylinder event is an exhaust
 * pulse into that bank's header pipe, both banks meet in the tail pipe, and intake, turbo, tyres and gas are layered over.
 */
export class CarVoice {
  p: VoiceParams = { ...REST_PARAMS }; private s: VoiceParams = { ...REST_PARAMS };
  private phase = 0; private next = 0; private fire: { at: number; bank: number; amp: number }[]; private e1 = [0, 0]; private e2 = [0, 0]; private nz = [0, 0]; private pipes = [new Pipe(), new Pipe(), new Pipe()];
  private seed: number; private dc = 0; private dcx = 0; private lp1 = 0; private lp2 = 0; private intake = new Svf(); private popEnv = 0; private popLp = 0; private popTone = 0; private hunt = 0; private huntT = 0;
  private wPh = 0; private wPh2 = 0; private wNoise = new Svf(); private flutT = -1; private flutAmp = 0; private flutPh = 0; private bovSvf = new Svf(); private lastThr = 0; private thud = 0; private thudPh = 0; private gearWhine = 0; private wasShift = 0;
  private sq = [new Svf(), new Svf()]; private sqPh = [0, 0]; private sqF = 0; private roll = 0; private purgeE = 0; private hiss = 0; private nEnv = 0; private nLp = 0; private hornPh = [0, 0]; private tick = 0; private cool = 0;
  private motPh = 0; private motPh2 = 0; private torque = 0; private knock = 0; private knSvf = new Svf(); private airE = 0; private airLp = 0; private moving = false; private bell = 0; private bellT = 0; private bellPh = [0, 0, 0]; private boom = 0; private boomPh = 0; private growl = 0; private popDec = 0.011; private tail = 0; private tailLp = 0; private after = 0; private afterT = 0; private afterA = 0; private vib = 0; private reedPh = 0; private blow = [0, 0.3, 0.7]; private blowAir = new Svf(); private blowT = 0;
  constructor(readonly sr: number, readonly v: EngineVoice, seed = 1) {
    this.seed = (seed * 48271) >>> 0 || 1; this.fire = v.firing.map(([deg, bank]) => ({ at: deg / 720, bank, amp: 1 + (this.rand() - 0.5) * 2 * v.uneven })).sort((a, b) => a.at - b.at);
  }
  private rand() { let x = this.seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x >>> 0; return this.seed / 4294967296; }
  /** A backfire or, with `kind` 1 to 5, an anti-lag bang. The game calls this at the same moment it draws the flame. */
  pop(a: number, kind = 0) {
    const B = BANG[kind] ?? BANG[0]; this.popEnv = Math.max(this.popEnv, a * B.g); this.popDec = B.dec; this.popTone = kind ? clip01(B.tone + (this.rand() - 0.5) * 0.2) : 0.5 + this.rand() * 0.5;
    const thump = Math.max(B.boom, this.p.rage > 0.2 && a > 0.5 ? 1 : 0) * Math.min(1, a); if (thump > 0) { this.boom = Math.max(this.boom, thump); this.boomPh = 0; } if (B.tail) this.tail = Math.max(this.tail, a * B.tail); if (B.after) { this.after = B.after; this.afterT = 0.014 + this.rand() * 0.02; this.afterA = a * 0.7; }
  }

  render(out: Float32Array, n = out.length) {
    const { sr, v, s, p } = this, inv = 1 / sr, k1 = 1 - Math.exp(-1 / (sr * 0.012)), k2 = 1 - Math.exp(-1 / (sr * 0.03)), F = this.fire, N = F.length;
    // A kit from the garage gives a car without a turbo one of its own.
    const T0 = v.electric ? 0 : v.turbo > 0 ? v.turbo : p.turbo > 0 ? 0.85 : 0, WH = v.whistleHz || 7800, FL = v.turbo > 0 ? v.flutter : 0.6, SP = SPOOL[p.spool] ?? SPOOL[0], VA = VALVE[p.valve] ?? null, NO = NOTE[p.note] ?? NOTE[0];
    // Lift-off with the turbo loaded: compressor surge (flutter) or a blow-off valve, depending on the car.
    if (T0 > 0 && this.lastThr > 0.45 && p.throttle < 0.25 && s.boost > 0.28 && this.cool <= 0) { this.flutT = 0; this.flutAmp = s.boost * T0 * (1 + 1.6 * s.rage); this.flutPh = 0; this.cool = 0.35; }
    this.cool -= n * inv; this.lastThr = p.throttle;
    if (p.shift > 0 && this.wasShift <= 0) { this.thud = 1; this.thudPh = 0; } this.wasShift = p.shift;
    // Air brakes let go with a sneeze when a bus comes to rest.
    if (v.air) { if (p.speed > 2.5) this.moving = true; else if (p.speed < 0.35 && this.moving) { this.moving = false; this.airE = 1; } }
    const redish = v.diesel ? 4300 : 7500, notes = v.horn ?? [392, 494];
    for (let i = 0; i < n; i++) {
      s.rpm += (p.rpm - s.rpm) * k1; s.throttle += (p.throttle - s.throttle) * k1; s.boost += (p.boost - s.boost) * k2; s.nitro += (p.nitro - s.nitro) * k2; s.purge += (p.purge - s.purge) * k1; s.skid += (p.skid - s.skid) * k2; s.speed += (p.speed - s.speed) * k2; s.horn += (p.horn - s.horn) * k1; s.rage += (p.rage - s.rage) * k2;
      const w = this.rand() * 2 - 1, load = p.shift > 0 ? 0.08 : s.throttle, rn = s.rpm / redish, rage = s.rage; let y = 0;
      if (v.electric) {
        // Hub motor: the commutation tone climbs with road speed and only gets loud under torque, over a faint controller hum.
        const f = (s.rpm / 60) * 11; this.torque += (load - this.torque) * k2; this.motPh = (this.motPh + f * inv) % 1; this.motPh2 = (this.motPh2 + (f * 6.02 + 40) * inv) % 1; const a = Math.min(1, s.rpm / 500) * (0.028 + 0.085 * this.torque + 0.05 * s.nitro); y += (Math.sin(this.motPh * TAU) + 0.55 * Math.sin(this.motPh * 2 * TAU + 0.6) + 0.3 * Math.sin(this.motPh * 3 * TAU) + 0.16 * Math.sin(this.motPh2 * TAU)) * a;
      } else if (s.rpm > 60) {
        this.huntT -= inv; if (this.huntT < 0) { this.huntT = 0.08; this.hunt = (this.rand() - 0.5) * 0.03 * Math.max(0, 1.3 - rn * 4); }
        this.phase += (s.rpm / 120) * (1 + this.hunt) * inv;
        while (this.next < N ? this.phase >= F[this.next].at : false) { // a cylinder fires
          const f = F[this.next++], cut = p.limit > 0 && this.rand() < 0.82; let a = cut ? 0.05 : (0.42 + 0.58 * load) * f.amp * (0.93 + this.rand() * 0.14); if (!cut && load < 0.12 && rn > 0.3) a *= 0.55 + this.rand() * 0.9; // uneven overrun burble
          if (rage > 0.05) { a *= 1 + rage * (this.rand() < 0.16 ? -0.75 : 0.15 + this.rand() * 0.7); if (this.rand() < 0.05 * rage) this.pop(0.14 + this.rand() * 0.3); } // coughs, over-fuels, crackles
          this.e1[f.bank] += a; this.nz[f.bank] = Math.max(this.nz[f.bank], a); this.tick = 1; if (v.diesel) this.knock = 0.6 + this.rand() * 0.4;
          if (!v.diesel && load < 0.1 && rn > 0.42 && this.rand() < 0.012 + p.exhaust * 0.02) this.pop(0.1 + this.rand() * 0.16 * (1 + p.exhaust * 0.5)); if (!v.diesel && p.limit > 0 && this.rand() < 0.07) this.pop(0.2 + this.rand() * 0.25);
        }
        if (this.phase >= 1) { this.phase -= 1; this.next = 0; }
        // Pulse shape: critically damped pair, narrower with revs and with the car's bite.
        const tau = (0.0024 - v.bite * 0.0009) / (0.55 + rn * 1.5), d = Math.exp(-inv / tau), nd = Math.exp(-inv / (tau * 1.8)), c = 340 + 130 * load; let mixb = 0;
        for (let b = 0; b < 2; b++) { this.e1[b] *= d; this.e2[b] = this.e2[b] * d + this.e1[b] * (1 - d) * 2.4; this.nz[b] *= nd; const x = this.e2[b] + (this.e1[b] - this.e2[b]) * v.bite * 0.28 + this.nz[b] * w * (0.1 + v.bite * 0.22 * (0.3 + load)); mixb += this.pipes[b].tick(x, (v.pipes[b] * 2 * sr) / c, 0.58, 0.42); }
        // Backfires go in at the header so the pipe colours them.
        if (this.after > 0 && (this.afterT -= inv) <= 0) { this.after--; this.afterT = 0.012 + this.rand() * 0.03; this.popEnv = Math.max(this.popEnv, this.afterA * (0.4 + this.rand() * 0.6)); this.afterA *= 0.85; }
        if (this.popEnv > 0.002) { this.popEnv *= Math.exp(-inv / this.popDec); this.popLp += (w * this.popEnv - this.popLp) * (0.25 + this.popTone * 0.5); mixb += this.popLp * 5.2 + this.popEnv * this.popEnv * 1.3; }
        let t = this.pipes[2].tick(mixb, (v.pipes[2] * NO.len * 2 * sr) / c, 0.36, 0.3); this.dc = t - this.dcx + 0.9965 * this.dc; this.dcx = t; t = this.dc;
        const open = Math.min(0.92, (380 + (1 - v.muffle) * 2100 + load * 2300 + rn * 1500 + p.exhaust * 650 + rage * 2600) * NO.open * TAU * inv); this.lp1 += (t - this.lp1) * open; this.lp2 += (this.lp1 - this.lp2) * Math.min(0.95, open * 1.7);
        const drive = 1.5 + load * 0.5 + rn * 0.2; y = Math.tanh(this.lp2 * drive) * (0.42 + 0.26 * load + 0.2 * rn) * (1 + p.exhaust * 0.08) * NO.g;
        // Rage: a second, asymmetric overdrive stage over a growl one octave down, so it tears instead of only getting louder.
        if (rage > 0.01) { this.growl = (this.growl + (s.rpm / 120) * N * 0.5 * inv) % 1; const g = this.growl * 2 - 1, q = this.lp2 * 6 + (g - g * g * g) * 0.9 + 0.16; y += ((Math.tanh(q) - 0.16) * 0.44 + Math.tanh((this.lp1 - this.lp2) * 60) * 0.5 * (0.75 + w * 0.25) + (this.nz[0] + this.nz[1]) * w * 0.4 - y) * 0.92 * rage; }
        // Intake: throttle opens a resonant airbox excited by the same events.
        const inF = Math.min(0.9, (260 + s.rpm * 0.085) * TAU * inv), ex = (this.nz[0] + this.nz[1]) * (0.65 + w * 0.8); y += Math.tanh(this.intake.tick(ex, inF, 0.35) * 0.9) * v.intake * load * (0.1 + rn * 0.32);
        // Diesel clatter: the charge lights all at once and rings the block, worst when cold and idling.
        if (v.diesel) { this.knock *= Math.exp(-inv / 0.0016); y += this.knSvf.tick(this.knock * (0.5 + w * 0.5), Math.min(0.9, 1750 * TAU * inv), 0.28) * v.diesel * (0.34 - 0.16 * Math.min(1, rn)) * (0.75 + load * 0.4); }
        // Valvetrain and gearbox.
        this.tick *= 0.985; y += w * this.tick * this.tick * v.mech * 0.035 * (0.4 + rn); this.gearWhine = (this.gearWhine + s.speed * 21 * inv) % 1; y += Math.sin(this.gearWhine * TAU) * Math.min(1, s.speed / 30) * 0.006 * (0.4 + load);
      }
      if (this.tail > 0.002) { this.tail *= Math.exp(-inv / 0.16); this.tailLp += (w - this.tailLp) * 0.07; y += this.tailLp * this.tail * 1.5; } // a big bang rolls off the buildings
      if (v.blower && s.rpm > 60) {
        // Twin-screw supercharger: the four lobes chop the air, so the note is locked to the crank. Two rotors a hair apart in pitch give it the shimmer; the bypass shuts it up off the throttle.
        const q = v.blower, f = (s.rpm / 60) * q.ratio * 4, lvl = Math.min(1, rn * 1.35); this.blowT += (load - this.blowT) * k2 * 0.6; const a = q.amp * p.whine * (0.014 + 0.3 * lvl ** 1.3 * (0.22 + 0.78 * this.blowT)), R = [1, 2.004, 3.01]; for (let j = 0; j < 3; j++) this.blow[j] = (this.blow[j] + f * R[j] * inv) % 1;
        const w0 = this.blow[0] * TAU, w1 = this.blow[1] * TAU, w2 = this.blow[2] * TAU; y += (Math.sin(w0) * 0.5 + Math.sin(w1 + 0.5 * Math.sin(w0)) * 0.62 + Math.sin(w2) * 0.3) * a + this.blowAir.tick(w, Math.min(0.9, f * 1.6 * TAU * inv), 0.3) * a * q.air;
      }
      if (T0 > 0) {
        if (SP.vib) this.vib = (this.vib + 6.5 * inv) % 1;
        const b = s.boost, size = 1 + p.turbo * 0.16, wf = SP.belt ? 180 + s.rpm * SP.belt * (7500 / redish) : (WH / size) * SP.hz * (SP.lo + (1 - SP.lo) * Math.sqrt(Math.max(0, b))) * (1 + SP.vib * Math.sin(this.vib * TAU)); this.wPh = (this.wPh + wf * inv) % 1; this.wPh2 = (this.wPh2 + wf * SP.r * inv) % 1; const amp = (SP.belt ? Math.min(1, rn * 1.6) ** 2 * (0.25 + 0.75 * load) : b * b) * T0 * (0.022 + p.turbo * 0.009) * SP.amp * p.spoolVol * (1 + (4.5 / SP.amp) * rage);
        y += (Math.sin(this.wPh * TAU) * SP.a + Math.sin(this.wPh2 * TAU) * SP.b) * amp + this.wNoise.tick(w, Math.min(0.9, wf * 0.62 * TAU * inv), 0.25) * amp * SP.air;
        if (b > 0.93 && load > 0.6) y += w * 0.018 * (1 + 2 * rage) * (Math.sin(this.wPh2 * 7) > 0.2 ? 1 : 0.2); // wastegate chatter
        if (this.flutT >= 0 && VA) {
          const T = this.flutT, dur = VA.dur * (1 + p.turbo * 0.12), k = T / dur; this.flutT += inv; if (k > 1) this.flutT = -1; else {
            const env = this.flutAmp * p.valveVol * Math.min(1, T * 400) * (1 - k) ** 1.4, on = k >= VA.wait; if (on) this.flutPh += (VA.r0 + (VA.r1 - VA.r0) * k) * inv; const chop = VA.chop && on ? Math.exp(-(this.flutPh % 1) * 6) : 0, n0 = this.bovSvf.tick(w, Math.min(0.9, VA.hz * (1 + chop * 0.9 - k * 0.3) * TAU * inv), VA.q); y += n0 * env * (VA.chop * chop + VA.air * (VA.wait ? Math.max(0, 1 - k / VA.wait) : 1)) * 0.75;
            if (VA.reed) { this.reedPh = (this.reedPh + (520 - 190 * k + 14 * Math.sin(T * 160)) * inv) % 1; y += Math.tanh(Math.sin(this.reedPh * TAU) * 3 + Math.sin(this.reedPh * 2 * TAU) * 1.4) * VA.reed * env * 0.55; }
          }
        } else if (this.flutT >= 0) { const T = this.flutT; this.flutT += inv; const dur = 0.42 + FL * 0.4 + p.turbo * 0.1; if (T > dur) this.flutT = -1; else { const env = this.flutAmp * p.valveVol * (1 - T / dur) ** 1.3; this.flutPh += (31 - 19 * (T / dur)) * inv; const ph = this.flutPh % 1, chop = Math.exp(-ph * 5.5); y += this.bovSvf.tick(w, Math.min(0.9, (1500 + 1500 * chop * (1 - T)) * TAU * inv), 0.3) * env * (FL * chop * 0.5 + (1 - FL * 0.75) * 0.24); } }
      }
      if (this.boom > 0.001) { y *= 1 - 0.6 * Math.min(1, this.boom); this.boom *= Math.exp(-inv / 0.075); this.boomPh += (38 + 62 * this.boom) * inv; y += (Math.sin(this.boomPh * TAU) * 0.75 + w * this.boom * 0.35) * this.boom; } // the bang you feel in your chest
      if (this.thud > 0.001) { this.thud *= Math.exp(-inv / 0.03); this.thudPh += (62 + 60 * this.thud) * inv; y += Math.sin(this.thudPh * TAU) * this.thud * 0.16; }
      if (s.purge > 0.01) { this.purgeE += (s.purge - this.purgeE) * 0.002; this.hiss = w - this.hiss * 0.6; y += this.hiss * this.purgeE * 0.17; } else this.purgeE *= 0.999;
      if (s.nitro > 0.01) { this.nEnv += (w - this.nEnv) * 0.09; this.nLp += (this.nEnv - this.nLp) * 0.05; y += (this.nLp * 2.6 + this.nEnv * 0.32) * s.nitro * 0.6; }
      // Tyres: two stick-slip oscillators for squeal, broadband hiss for the wet road.
      const spd = Math.min(1, s.speed / 28); this.roll += (w - this.roll) * 0.16; y += this.roll * spd * 0.075;
      if (s.skid > 0.03) { const k = s.skid; this.sqF += (w - this.sqF) * 0.0009; for (let j = 0; j < 2; j++) { const f0 = (j ? 742 : 588) * (0.82 + spd * 0.32 + this.sqF * 5); this.sqPh[j] = (this.sqPh[j] + f0 * inv) % 1; const sw = this.sqPh[j] * 2 - 1; y += this.sq[j].tick(sw * 0.5 + w * 0.6, Math.min(0.9, f0 * 1.9 * TAU * inv), 0.22) * k * k * 0.052; } y += (w - this.roll) * k * 0.035 * (0.4 + spd); }
      if (this.airE > 0.001) { this.airE *= Math.exp(-inv / 0.16); this.airLp += (w - this.airLp) * 0.55; y += this.airLp * Math.min(1, this.airE * 1.6) * 0.3; }
      if (v.electric) { // a real bell: struck, not blown
        this.bellT -= inv; if (s.horn > 0.4 && this.bellT <= 0) { this.bell = 1; this.bellT = 0.24; } if (this.bell > 0.001) { this.bell *= Math.exp(-inv / 0.3); const B = [1, 2.71, 5.15]; for (let j = 0; j < 3; j++) { this.bellPh[j] = (this.bellPh[j] + notes[0] * B[j] * inv) % 1; y += Math.sin(this.bellPh[j] * TAU) * this.bell ** (1 + j) * 0.085; } }
      } else if (s.horn > 0.01) for (let j = 0; j < 2; j++) { this.hornPh[j] = (this.hornPh[j] + notes[j] * inv) % 1; y += (this.hornPh[j] < 0.4 ? 1 : -0.7) * 0.055 * s.horn; }
      y *= v.gain * (1 + 0.75 * rage); out[i] = y > 1.2 || y < -1.2 ? Math.sign(y) : y - (y * y * y) * 0.12;
    }
    if (!Number.isFinite(out[n - 1])) { // never let a filter blow up the mix
      out.fill(0); this.pipes = [new Pipe(), new Pipe(), new Pipe()]; this.intake = new Svf(); this.wNoise = new Svf(); this.bovSvf = new Svf(); this.sq = [new Svf(), new Svf()]; this.e1 = [0, 0]; this.e2 = [0, 0]; this.nz = [0, 0]; this.dc = this.dcx = this.lp1 = this.lp2 = this.popLp = this.tailLp = this.tail = this.popEnv = 0; for (const k of Object.keys(this.s) as (keyof VoiceParams)[]) if (!Number.isFinite(this.s[k])) this.s[k] = 0;
    }
  }
}
