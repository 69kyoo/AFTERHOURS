import RAPIER from '@dimforge/rapier3d-compat';
import { MapSchema, schema, t, type SchemaType } from '@colyseus/schema';
import { Room, type Client } from 'colyseus';
import { sanitizeBuild, tune } from '../shared/build.ts';
import { EMOTES, sanitizeCharacter } from '../shared/character.ts';
import { FAR_EVERY, FAR_RANGE, flagsOf, HEADER, levelFor, MAX_PLAYERS, OWN_BYTES, PROTOCOL, SNAP_EVERY, SNAP_MAX, TARGET_QUEUE, writeRemote } from '../shared/protocol.ts';
import { DT, INPUT_BYTES, NO_INPUT, readInput, type Input } from '../shared/sim/input.ts';
import { DriftScorer, P, PARKED, PlayerSim, STATE_FLOATS, tick } from '../shared/sim/player.ts';
import { S } from '../shared/sim/vehicle.ts';
import { createWorld } from '../shared/world/collision.ts';
import { spawns } from '../shared/world/layout.ts';
import type { Store, User } from './db.ts';

export const PlayerState = schema({ id: t.uint8(), name: t.string(), level: t.uint16(), rep: t.uint32(), build: t.string(), look: t.string(), online: t.boolean(), ping: t.uint16() });
export type PlayerState = SchemaType<typeof PlayerState>;
export const WorldState = schema({ players: t.map(PlayerState) });
export type WorldState = SchemaType<typeof WorldState>;

interface Live {
  client: Client; user: User; id: number; sim: PlayerSim; input: Input; queue: { seq: number; input: Input }[]; ack: number;
  score: DriftScorer; repPending: number; best: number; lastCos: number; lastEmote: number; speed: number; dropped: boolean; full: boolean; starve: number;
}
const QUEUE_MAX = 10;

/**
 * The authority. Clients only ever send inputs; every car and pedestrian is simulated here at a fixed 60 Hz and
 * exactly one input is consumed per player per tick, so sending inputs faster cannot make anyone move faster.
 */
export class StreetRoom extends Room {
  static store: Store;
  static stats = { tickMs: 0, bytesOut: 0 };
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 120;
  patchRate = 100;
  state = new WorldState();
  private world!: RAPIER.World;
  private live = new Map<string, Live>();
  private acc = 0; private tickNo = 0; private buf = new ArrayBuffer(SNAP_MAX); private own = new Float32Array(STATE_FLOATS); private lastFlush = 0;

  onCreate() {
    this.state.players = new MapSchema<PlayerState>();
    this.world = createWorld(DT / 2);
    this.setTimestep((ms: number) => this.advance(ms), 1000 / 60);

    this.onMessageBytes('i', (c: Client, bytes: Uint8Array) => {
      const p = this.live.get(c.sessionId); if (!p || bytes.byteLength % INPUT_BYTES || bytes.byteLength > INPUT_BYTES * 8) return;
      const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      for (let o = 0; o < bytes.byteLength; o += INPUT_BYTES) {
        const e = readInput(d, o), last = p.queue.length ? p.queue[p.queue.length - 1].seq : p.ack;
        if (e.seq > last) p.queue.push(e);
      }
      // Clock drift or a burst after a stall: drop the oldest rather than let latency build up.
      if (p.queue.length > QUEUE_MAX) p.queue.splice(0, p.queue.length - TARGET_QUEUE);
    });
    this.onMessage('build', (c, raw) => {
      const p = this.live.get(c.sessionId), st = this.state.players.get(c.sessionId); if (!p || !st || !this.cosmeticOk(p)) return;
      const b = sanitizeBuild(raw), old = sanitizeBuild(JSON.parse(st.build));
      if (p.sim.car.speed > 3 && b.car !== old.car) return;
      try { StreetRoom.store.setGarage(p.user.id, b); StreetRoom.store.selectCar(p.user.id, b.car); } catch { return; }
      st.build = JSON.stringify(b); p.sim.car.setTuning(tune(b));
    });
    this.onMessage('look', (c, raw) => {
      const p = this.live.get(c.sessionId), st = this.state.players.get(c.sessionId); if (!p || !st || !this.cosmeticOk(p)) return;
      st.look = JSON.stringify(StreetRoom.store.setLook(p.user.id, sanitizeCharacter(raw)));
    });
    this.onMessage('emote', (c, n) => {
      const p = this.live.get(c.sessionId), now = Date.now(); if (!p || !Number.isInteger(n) || n < 0 || n >= EMOTES.length || now - p.lastEmote < 800) return;
      p.lastEmote = now; this.broadcast('emote', { id: p.id, n });
    });
    this.onMessage('ping', (c, m) => {
      const st = this.state.players.get(c.sessionId); if (!m || typeof m.t !== 'number') return;
      if (st && Number.isFinite(m.rtt)) st.ping = Math.max(0, Math.min(999, Math.round(m.rtt)));
      c.send('pong', m.t);
    });
  }
  private cosmeticOk(p: Live) { const n = Date.now(); if (n - p.lastCos < 150) return false; p.lastCos = n; return true; }

  onAuth(_c: Client, o: any) {
    if (o?.protocol !== PROTOCOL) throw new Error('Client is out of date, refresh the page');
    const u = StreetRoom.store.byToken(o?.token); if (!u) throw new Error('Not signed in');
    return u;
  }

  onJoin(client: Client, _o: unknown, user: User) {
    // One seat per account: a second tab takes over from the first.
    for (const p of this.live.values()) if (p.user.id === user.id && p.client.sessionId !== client.sessionId) p.client.leave(4001);
    const used = new Set([...this.live.values()].map((p) => p.id)); let id = 1; while (used.has(id)) id++;
    const build = StreetRoom.store.activeBuild(user), sim = new PlayerSim(this.world, tune(build));
    const free = spawns.find((s) => ![...this.live.values()].some((p) => { const t = p.sim.car.body.translation(); return Math.hypot(t.x - s.x, t.z - s.z) < 4; })) ?? spawns[id % spawns.length];
    sim.car.place(free.x, free.y, free.z, free.yaw);
    this.live.set(client.sessionId, { client, user, id, sim, input: NO_INPUT, queue: [], ack: 0, score: new DriftScorer(), repPending: 0, best: 0, lastCos: 0, lastEmote: 0, speed: 0, dropped: false, full: true, starve: 0 });
    const st = new PlayerState(); Object.assign(st, { id, name: user.name, level: levelFor(user.rep), rep: user.rep, build: JSON.stringify(build), look: JSON.stringify(user.look), online: true, ping: 0 });
    this.state.players.set(client.sessionId, st);
    this.broadcast('note', { t: 'join', name: user.name }, { except: client });
  }
  async onDrop(client: Client) {
    const p = this.live.get(client.sessionId), st = this.state.players.get(client.sessionId);
    if (p) { p.dropped = true; p.input = NO_INPUT; p.queue.length = 0; } if (st) st.online = false;
    await this.allowReconnection(client, 25);
  }
  onReconnect(client: Client) {
    const p = this.live.get(client.sessionId), st = this.state.players.get(client.sessionId);
    if (p) { p.dropped = false; p.client = client; p.queue.length = 0; } if (st) st.online = true;
  }
  onLeave(client: Client) {
    const p = this.live.get(client.sessionId); if (!p) return;
    this.flush(p); p.sim.dispose(); this.live.delete(client.sessionId); this.state.players.delete(client.sessionId);
    this.broadcast('note', { t: 'leave', name: p.user.name });
  }
  onDispose() { for (const p of this.live.values()) this.flush(p); this.world.free(); }
  private flush(p: Live) { if (p.repPending) { StreetRoom.store.addRep(p.user.id, p.repPending, p.best); p.repPending = 0; } }

  private advance(ms: number) {
    this.acc = Math.min(this.acc + ms / 1000, 0.25);
    while (this.acc >= DT) { this.acc -= DT; const t = performance.now(); this.tick(); StreetRoom.stats.tickMs += (performance.now() - t - StreetRoom.stats.tickMs) * 0.02; }
  }

  private tick() {
    this.tickNo++;
    const all = [...this.live.values()];
    for (const p of all) {
      const e = p.queue.shift();
      if (e) { p.input = e.input; p.ack = e.seq; p.starve = 0; }
      else if (++p.starve === 45) p.input = PARKED; // a hidden tab or a dead link must not leave the throttle pinned
      p.speed = p.sim.car.speed;
    }
    tick(this.world, all);
    for (const p of all) {
      const v = p.sim.car.body.linvel(), now = Math.hypot(v.x, v.y, v.z);
      if (p.speed - now > 4.5) p.score.crash();
      const got = p.sim.onFoot ? 0 : p.score.update(p.sim.car, DT);
      if (got > 0) {
        p.repPending += got; p.user.rep += got; p.best = Math.max(p.best, got);
        const st = this.state.players.get(p.client.sessionId); if (st) { st.rep = p.user.rep; st.level = levelFor(p.user.rep); }
        p.client.send('bank', { got, rep: p.user.rep });
      }
    }
    if (this.tickNo % SNAP_EVERY === 0) this.snapshot(all);
    if (Date.now() - this.lastFlush > 15000) { this.lastFlush = Date.now(); all.forEach((p) => this.flush(p)); }
  }

  private snapshot(all: Live[]) {
    const d = new DataView(this.buf), far = (this.tickNo / SNAP_EVERY) % FAR_EVERY === 0;
    for (const me of all) {
      if (me.dropped) continue;
      d.setUint32(0, this.tickNo, true); d.setUint32(4, me.ack, true); d.setUint8(8, me.queue.length);
      me.sim.save(this.own); for (let i = 0; i < STATE_FLOATS; i++) d.setFloat32(HEADER + i * 4, this.own[i], true);
      const t = me.sim.car.body.translation(), mx = me.sim.onFoot ? me.sim.p[P.X] : t.x, mz = me.sim.onFoot ? me.sim.p[P.Z] : t.z;
      let o = HEADER + OWN_BYTES, n = 0;
      for (const p of all) {
        if (p === me) continue;
        const q = p.sim.car.body.translation();
        if (!far && !me.full && Math.hypot(q.x - mx, q.z - mz) > FAR_RANGE) continue;
        o = writeRemote(d, o, p.id, p.sim, flagsOf(p.sim, p.input, p.dropped)); n++;
      }
      me.full = false; d.setUint8(9, n);
      StreetRoom.stats.bytesOut += o;
      me.client.sendBytes('s', new Uint8Array(this.buf.slice(0, o)));
    }
  }
  /** Test hook: read-only view of the authoritative simulation. */
  debugPlayer(sessionId: string) { const p = this.live.get(sessionId); return p && { t: p.sim.car.body.translation(), rpm: p.sim.car.s[S.RPM], ack: p.ack, q: p.queue.length, foot: p.sim.onFoot }; }
}
