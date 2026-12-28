// npm run test:browser: runs every real-browser suite side by side, each against its own throwaway server with the production build.
// `tsx tools/browsertests.ts play|multi|flows` runs one.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { startServer } from '../server/index.ts';
const SUITES = { play: ['tools/play.mjs', '.shots/play'], multi: ['tools/multi.mjs', '4'], flows: ['tools/flows.mjs'] } as Record<string, string[]>, one = process.argv[2]; mkdirSync('.shots/play', { recursive: true });
const run = (f: string, a: string[], env = {}) => new Promise<number>((r) => { let t = ''; const k = spawn(process.execPath, [f, ...a], { env: { ...process.env, ...env } }); k.stdout.on('data', (d) => (t += d)); k.stderr.on('data', (d) => (t += d)); k.on('exit', (c) => { console.log(t.trimEnd()); r(c ?? 1); }); });
if (one) { const port = 29000 + Math.floor(Math.random() * 900); await startServer(port, ':memory:', { authLimit: 500 }); process.exit(await run(SUITES[one][0], SUITES[one].slice(1), { BASE_URL: `http://localhost:${port}/?debug` })); }
const codes = await Promise.all(Object.keys(SUITES).map((s) => run('--import', ['tsx', 'tools/browsertests.ts', s]))); console.log(codes.some(Boolean) ? 'BROWSER TESTS FAILED' : 'browser tests passed'); process.exit(codes.some(Boolean) ? 1 : 0);
