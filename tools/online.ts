/** Checks a hosted game server the way the website uses it: npx tsx tools/online.ts https://play.example.com https://site.example.com */
import { Client } from '@colyseus/sdk';
import { PROTOCOL, ROOM } from '../shared/protocol.ts';

const [url, site] = process.argv.slice(2);
if (!url || !site) throw new Error('Usage: tsx tools/online.ts SERVER_URL SITE_URL');
const check = (ok: unknown, what: string) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) process.exitCode = 1; };
const allowed = async (origin: string) => (await fetch(url + '/api/health', { headers: { origin } })).headers.get('access-control-allow-origin');

check((await (await fetch(url + '/api/health')).json()).ok, 'answers over HTTPS');
check((await allowed(site)) === site, `lets ${site} in`);
check((await allowed('https://evil.example')) === null, 'keeps other sites out');
const guest = async () => (await (await fetch(url + '/api/guest', { method: 'POST' })).json()).token as string;
const a = await new Client(url).joinOrCreate(ROOM, { token: await guest(), protocol: PROTOCOL });
const b = await new Client(url).joinById(a.roomId, { token: await guest(), protocol: PROTOCOL });
let snapshots = 0;
for (const r of [a, b]) r.onMessage('*', () => { snapshots++; });
await new Promise((r) => setTimeout(r, 2000));
check((a.state as any).players?.size === 2, 'two players see each other in one room');
check(snapshots > 20, `streams the game live (${snapshots} messages in 2 s)`);
await Promise.all([a.leave(), b.leave()]);
process.exit();
