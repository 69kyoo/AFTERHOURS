import { Client, type Room } from '@colyseus/sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CAR_IDS } from '@shared/cars.ts';
import { randomBuild, showBuild, tune } from '@shared/build.ts';
import { FLAG, PROTOCOL, ROOM } from '@shared/protocol.ts';
import { BTN, DT, INPUT_BYTES, NO_INPUT, writeInput, type Input } from '@shared/sim/input.ts';
import { startServer } from '../server/index.ts';
import { StreetRoom } from '../server/room.ts';
import { Predictor } from '../client/src/net/predictor.ts';

const PORT = 28000 + Math.floor(Math.random() * 2000), URL_ = `http://localhost:${PORT}`;
let srv: Awaited<ReturnType<typeof startServer>>;
beforeAll(async () => { srv = await startServer(PORT, ':memory:', { authLimit: 500 }); });
afterAll(async () => { await srv.server.gracefullyShutdown(false); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const api = async (method: string, path: string, body?: unknown, token?: string) => { const r = await fetch(URL_ + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() as any }; };

/** A real network client: SDK socket + the same Predictor the browser uses, ticking at 60 Hz. */
class Bot {
  room!: Room<any>; pred!: Predictor; input: Input = NO_INPUT; notes: any[] = []; emotes: any[] = []; timer: any; maxErr = 0; last = 0; acc = 0;
  constructor(public token: string, public name: string) {}
  static async guest() { const r = await api('POST', '/api/guest'); return new Bot(r.body.token, r.body.user.name); }
  async join(roomId?: string) {
    const c = new Client(URL_), o = { token: this.token, protocol: PROTOCOL }; this.pred = new Predictor(tune(showBuild('kitsune'))); this.pred.connected = true;
    this.room = roomId ? await c.joinById(roomId, o) : await c.joinOrCreate(ROOM, o);
    this.room.onMessage('s', (b: Uint8Array) => { this.pred.receive(b, performance.now() / 1000); }); this.room.onMessage('note', (n: any) => this.notes.push(n)); this.room.onMessage('emote', (n: any) => this.emotes.push(n)); this.room.onMessage('bank', () => {}); this.room.onMessage('pong', () => {});
    this.last = performance.now(); this.timer = setInterval(() => this.frame(), 8); return this;
  }
  frame() {
    const n = performance.now(); this.acc = Math.min(0.25, this.acc + ((n - this.last) / 1000) * this.pred.tickScale); this.last = n;
    while (this.acc >= DT) { this.acc -= DT; this.pred.step(this.input); }
    const q = this.pred.outbox.splice(0); for (let i = 0; i < q.length; i += 4) { const part = q.slice(i, i + 4), b = new Uint8Array(part.length * INPUT_BYTES), d = new DataView(b.buffer); part.forEach((e, k) => writeInput(d, k * INPUT_BYTES, e.seq, e.input)); if (this.room.connection.isOpen) this.room.sendBytes('i', b); }
  }
  get pos() { return this.pred.cur; } get server() { return (StreetRoom as any).__room?.debugPlayer(this.room.sessionId); }
  me() { return [...this.room.state.players.values()].find((p: any) => p.name === this.name) as any; }
  async leave() { clearInterval(this.timer); await this.room.leave(); }
}

describe('accounts and persistence', () => {
  it('registers, rejects bad logins, and keeps garage data between sessions', async () => {
    const reg = await api('POST', '/api/register', { name: 'DriftKing', password: 'correct horse' }); expect(reg.status).toBe(200); expect(Object.keys(reg.body.garage)).toHaveLength(CAR_IDS.length); expect(JSON.stringify(reg.body)).not.toMatch(/hash|salt/);
    expect((await api('POST', '/api/register', { name: 'driftking', password: 'another pass' })).status).toBe(409); expect((await api('POST', '/api/login', { name: 'DriftKing', password: 'wrong' })).status).toBe(401); expect((await api('POST', '/api/register', { name: 'ab', password: 'short' })).status).toBe(400);
    const b = randomBuild('stern', 5); expect((await api('PUT', '/api/garage', b, reg.body.token)).body.build).toEqual(b); const sv = await api('POST', '/api/builds', b, reg.body.token); await api('PUT', '/api/car', { car: 'stern' }, reg.body.token); await api('PUT', '/api/look', { top: 1, hat: 1 }, reg.body.token);
    const again = await api('POST', '/api/login', { name: 'DriftKing', password: 'correct horse' }); expect(again.body.garage.stern).toEqual(b); expect(again.body.saved[0]).toEqual({ id: sv.body.id, build: b }); expect(again.body.user.car).toBe('stern'); expect(again.body.user.look.top).toBe(1);
    const other = await api('POST', '/api/guest'); expect((await api('DELETE', `/api/builds/${sv.body.id}`, undefined, other.body.token)).status).toBe(404);
    await api('POST', '/api/logout', {}, again.body.token); expect((await api('GET', '/api/me', undefined, again.body.token)).status).toBe(401);
  });
  it('lets a guest claim an account and ignores client-supplied progression', async () => {
    const g = await api('POST', '/api/guest'); await api('PUT', '/api/look', { rep: 999999, hair: 2 }, g.body.token); const c = await api('POST', '/api/claim', { name: 'Newbie1', password: 'longenough1' }, g.body.token);
    expect(c.body.user).toMatchObject({ name: 'Newbie1', rep: 0, guest: false }); expect(c.body.user.look.hair).toBe(2);
  });
  it('lets only known origins read the API from a browser', async () => { const o = async (origin: string, path: string, method = 'GET') => (await fetch(URL_ + path, { method, headers: { origin } })).headers.get('access-control-allow-origin'); for (const m of ['GET', 'OPTIONS']) { expect(await o('http://evil.test', '/api/health', m)).toBeNull(); expect(await o('http://localhost:5173', '/api/health', m)).toBe('http://localhost:5173'); } expect(await o('http://evil.test', '/matchmake/joinOrCreate/street', 'OPTIONS')).toBeNull(); });
  it('refuses unauthenticated and malformed requests', async () => { expect((await api('GET', '/api/me')).status).toBe(401); expect((await fetch(URL_ + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' })).status).toBe(400); await expect(new Client(URL_).joinOrCreate(ROOM, { token: 'nope', protocol: PROTOCOL })).rejects.toThrow(); });
});

describe('multiplayer with real websocket clients', () => {
  it('synchronises four clients, predicts accurately, and handles leave, reconnect and builds', async () => {
    const bots = await Promise.all([Bot.guest(), Bot.guest(), Bot.guest(), Bot.guest()]); await bots[0].join(); for (const b of bots.slice(1)) await b.join(bots[0].room.roomId);
    const [a, b, c, d] = bots; await wait(500);
    expect(a.room.state.players.size).toBe(4); expect(a.notes.filter((n) => n.t === 'join').length).toBe(3); expect(new Set([...a.room.state.players.values()].map((p: any) => p.id)).size).toBe(4);
    // Everyone drives, with different inputs.
    const start = { ...a.pos }; a.input = { ...NO_INPUT, throttle: 0.7 }; b.input = { ...NO_INPUT, throttle: 0.5, steer: 0.4 }; c.input = { ...NO_INPUT, buttons: BTN.PURGE }; const jumps: number[] = [], errs: number[] = []; let lastX: any = null;
    const ida = a.me().id; for (let i = 0; i < 90; i++) { await wait(16); errs.push(Math.hypot(a.pred.err.x, a.pred.err.z)); const now = performance.now() / 1000, r = d.pred.remotes.get(ida)!.sample(d.pred.serverTime(now) - 0.1, 0.1); const p = { x: r.x, z: r.z, t: now, v: Math.hypot(r.vx, r.vz) }; if (lastX) jumps.push(Math.abs(Math.hypot(p.x - lastX.x, p.z - lastX.z) - p.v * (p.t - lastX.t))); lastX = p; }
    expect(Math.hypot(a.pos.x - start.x, a.pos.z - start.z)).toBeGreaterThan(5); expect(Math.max(...errs)).toBeLessThan(0.6); // no rubber-banding for the driver
    expect(Math.max(...jumps)).toBeLessThan(0.35); // no teleporting as seen by others
    expect(d.pred.remotes.get(c.me().id)!.out && d.pred.remotes.get(c.me().id)!.sample(1e9, 0).flags & FLAG.PURGE).toBeTruthy();
    for (const x of bots) x.input = { ...NO_INPUT, buttons: BTN.HANDBRAKE, brake: 0 }; await wait(1800);
    const seen = d.pred.remotes.get(ida)!.sample(1e9, 0); expect(Math.hypot(seen.x - a.pos.x, seen.z - a.pos.z)).toBeLessThan(0.3);
    // Builds: sanitised by the server, visible to the others, persisted.
    const nb = randomBuild('kitsune', 9); (nb.v as any).engine = 77; a.room.send('build', nb); await wait(350); const got = JSON.parse([...d.room.state.players.values()].find((p: any) => p.id === ida)!.build); expect(got.v.engine).toBe(3); expect(got.v.paint).toBe(nb.v.paint); expect((await api('GET', '/api/me', undefined, a.token)).body.garage.kitsune.v.paint).toBe(nb.v.paint);
    a.room.send('emote', 1); a.room.send('emote', 99); await wait(150); expect(d.emotes).toEqual([{ id: ida, n: 1 }]);
    // Drop the socket without a goodbye: the seat is held, then resumed.
    const drops: string[] = []; b.room.onDrop(() => drops.push('drop')); b.room.onReconnect(() => drops.push('back')); b.room.reconnection.minUptime = 0; const pos = { ...b.pos }; (b.room.connection as any).transport.ws.close(4010); await wait(250); expect(a.room.state.players.size).toBe(4);
    for (let i = 0; i < 80 && !drops.includes('back'); i++) await wait(100); expect(drops).toEqual(['drop', 'back']); await wait(400); expect(b.room.connection.isOpen).toBe(true); expect(Math.hypot(b.pos.x - pos.x, b.pos.z - pos.z)).toBeLessThan(1); expect([...a.room.state.players.values()].every((p: any) => p.online)).toBe(true);
    await c.leave(); await wait(250); expect(a.room.state.players.size).toBe(3); expect(a.notes.some((n) => n.t === 'leave' && n.name === c.name)).toBe(true);
    await Promise.all([a.leave(), b.leave(), d.leave()]);
  });
  it('cannot be sped up by flooding inputs', async () => {
    const [slow, fast] = [await Bot.guest(), await Bot.guest()]; await slow.join(); await fast.join(slow.room.roomId); await wait(400); const p0 = { ...slow.pos };
    slow.input = { ...NO_INPUT, throttle: 1 }; clearInterval(fast.timer); let seq = 1e6; const flood = setInterval(() => { const u = new Uint8Array(INPUT_BYTES * 8), dv = new DataView(u.buffer); for (let i = 0; i < 8; i++) writeInput(dv, i * INPUT_BYTES, ++seq, { ...NO_INPUT, throttle: 1 }); fast.room.sendBytes('i', u); }, 20);
    const f0 = slow.pred.remotes.get(fast.me().id)!.sample(1e9, 0), fz = { x: f0.x, z: f0.z }; await wait(1500); const f1 = slow.pred.remotes.get(fast.me().id)!.sample(1e9, 0); clearInterval(flood);
    const df = Math.hypot(f1.x - fz.x, f1.z - fz.z), ds = Math.hypot(slow.pos.x - p0.x, slow.pos.z - p0.z); expect(df).toBeLessThan(ds * 1.35 + 0.5); await slow.leave(); await fast.leave();
  });
});
