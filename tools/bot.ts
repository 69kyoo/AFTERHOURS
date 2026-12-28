import { Client, type Room } from '@colyseus/sdk';
import { showBuild, tune } from '../shared/build.ts';
import { CAR_IDS } from '../shared/cars.ts';
import { PROTOCOL } from '../shared/protocol.ts';
import { BTN, DT, INPUT_BYTES, NO_INPUT, writeInput, type Input } from '../shared/sim/input.ts';
import { Predictor } from '../client/src/net/predictor.ts';

/** A network player without a screen: same socket, same prediction code as the browser. Used only by the load and performance tools. */
export class Bot {
  room!: Room<any>; pred = new Predictor(tune(showBuild('kitsune'))); input: Input = NO_INPUT; private last = 0; private acc = 0; private timer: any; private t = Math.random() * 9; auto = true;
  constructor(readonly url: string, readonly i: number) {}
  async join(roomId: string) {
    const r = await fetch(`${this.url}/api/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), { token } = (await r.json()) as any; const car = CAR_IDS[this.i % CAR_IDS.length];
    await fetch(`${this.url}/api/car`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ car }) }); this.pred.sim.car.setTuning(tune(showBuild(car))); this.pred.connected = true;
    this.room = await new Client(this.url).joinById(roomId, { token, protocol: PROTOCOL }); this.room.onMessage('s', (b: Uint8Array) => this.pred.receive(b, performance.now() / 1000)); for (const m of ['note', 'emote', 'bank', 'pong']) this.room.onMessage(m, () => {}); this.last = performance.now(); this.timer = setInterval(() => this.frame(), 16); return this;
  }
  /** Circles and handbrake flicks: keeps tyres smoking, which is the expensive case. */
  private frame() {
    const n = performance.now(), dt = (n - this.last) / 1000; this.last = n; this.t += dt; if (this.auto) this.input = { ...NO_INPUT, throttle: 0.8, steer: (this.i % 2 ? 1 : -1) * 0.8, buttons: this.t % 3 < 0.4 ? BTN.HANDBRAKE : 0 };
    this.acc = Math.min(0.25, this.acc + dt * this.pred.tickScale); while (this.acc >= DT) { this.acc -= DT; this.pred.step(this.input); }
    const q = this.pred.outbox.splice(0); for (let i = 0; i < q.length; i += 4) { const part = q.slice(i, i + 4), b = new Uint8Array(part.length * INPUT_BYTES), d = new DataView(b.buffer); part.forEach((e, k) => writeInput(d, k * INPUT_BYTES, e.seq, e.input)); if (this.room.connection.isOpen) this.room.sendBytes('i', b); }
  }
  async leave() { clearInterval(this.timer); await this.room.leave(); }
}
