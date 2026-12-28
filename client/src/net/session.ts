import { Client, type Room } from '@colyseus/sdk';
import { PROTOCOL, ROOM } from '@shared/protocol.ts';
import { INPUT_BYTES, writeInput } from '@shared/sim/input.ts';
import { api, SERVER } from './api.ts';
import type { Predictor } from './predictor.ts';

export interface NetPlayer { sid: string; id: number; name: string; level: number; rep: number; build: string; look: string; online: boolean; ping: number }
export interface SessionEvents { players(list: NetPlayer[]): void; note(t: 'join' | 'leave', name: string): void; bank(got: number, rep: number): void; emote(id: number, n: number): void; drop(): void; back(): void; closed(code: number): void }

/** The live connection to one street room: inputs out, snapshots and cosmetic state in. */
export class Session {
  room!: Room<any>; rtt = 0; bytesIn = 0; kbps = 0; private sendAt = 0; private pingAt = 0; private rateAt = 0; private cos = new Map<string, unknown>(); private cosAt = 0; private ended = false;
  constructor(private pred: Predictor, private ev: SessionEvents) {}
  async join(roomId?: string) {
    const c = new Client(SERVER), o = { token: api.token, protocol: PROTOCOL }; this.room = roomId ? await c.joinById(roomId, o) : await c.joinOrCreate(ROOM, o); const r = this.room, ev = this.ev; this.pred.reset(); this.pred.connected = true;
    r.onMessage('s', (b: Uint8Array) => { this.bytesIn += b.byteLength; this.pred.receive(b, performance.now() / 1000); }); r.onMessage('note', (n: any) => ev.note(n.t, String(n.name))); r.onMessage('bank', (n: any) => ev.bank(n.got, n.rep)); r.onMessage('emote', (n: any) => ev.emote(n.id, n.n));
    r.onMessage('pong', (t: number) => { const v = performance.now() - t; this.rtt = this.rtt ? this.rtt + (v - this.rtt) * 0.25 : v; });
    const sync = () => { const l: NetPlayer[] = []; r.state.players?.forEach((p: any, sid: string) => l.push({ sid, id: p.id, name: p.name, level: p.level, rep: p.rep, build: p.build, look: p.look, online: p.online, ping: p.ping })); ev.players(l); }; r.onStateChange(sync); sync();
    r.onDrop(() => ev.drop()); r.onReconnect(() => ev.back()); r.onLeave((code: number) => { this.pred.connected = false; if (!this.ended) ev.closed(code); }); r.onError(() => {}); return r;
  }
  get open() { return !!this.room?.connection?.isOpen; }
  /** Called every frame. Batches inputs to about 30 messages a second. */
  pump(now: number) {
    const out = this.pred.outbox; if (!this.open) { out.length = 0; return; }
    if (out.length >= 2 || (out.length && now - this.sendAt > 0.033)) { this.sendAt = now; for (const q = out.splice(0, out.length); q.length; ) { const part = q.splice(0, 4), b = new Uint8Array(part.length * INPUT_BYTES), d = new DataView(b.buffer); part.forEach((e, k) => writeInput(d, k * INPUT_BYTES, e.seq, e.input)); this.room.sendBytes('i', b); } }
    if (now - this.pingAt > 1.5) { this.pingAt = now; this.room.send('ping', { t: performance.now(), rtt: this.rtt }); } if (now - this.rateAt > 1) { this.kbps = this.bytesIn / 1024 / Math.max(1, now - this.rateAt); this.bytesIn = 0; this.rateAt = now; }
    if (this.cos.size && now - this.cosAt > 0.25) { this.cosAt = now; const [k, v] = this.cos.entries().next().value!; this.cos.delete(k); this.room.send(k, v); }
  }
  /** Builds and outfits are queued so quick edits collapse into the latest one. */
  cosmetic(k: 'build' | 'look', v: unknown) { this.cos.delete(k); this.cos.set(k, v); }
  emote(n: number) { if (this.open) this.room.send('emote', n); }
  async leave() { this.ended = true; this.pred.connected = false; for (const [k, v] of this.cos) if (this.open) this.room.send(k, v); this.cos.clear(); try { await this.room.leave(); } catch { /* already gone */ } }
}
