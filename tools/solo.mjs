// Checks the server-less build, as published on GitHub Pages. BASE_URL=https://… node tools/solo.mjs, or build with VITE_SERVER= and run `npx vite preview` first.
import { mkdirSync } from 'node:fs';
import { launch } from './browser.mjs';
const base = process.env.BASE_URL ?? 'http://localhost:4173/', b = await launch(['--mute-audio']), g = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); let fail = 0;
const ok = (c, t) => { console.log(c ? '  pass' : '  FAIL', t); if (!c) fail++; }, other = new Set(), btn = (n) => g.getByRole('button', { name: n }).first().click(); mkdirSync('.shots', { recursive: true }); g.setDefaultTimeout(15000);
g.on('pageerror', (e) => ok(false, `page error: ${e.message}`)); g.on('console', (m) => { if (m.type() === 'error') ok(false, `console: ${m.text().slice(0, 200)} ${m.location().url}`); });
g.on('response', (r) => { if (r.status() >= 400) ok(false, `${r.status()} ${r.url()}`); }); g.on('request', (r) => { const u = r.url(); if ((/^http/.test(u) && new URL(u).origin !== new URL(base).origin) || /\/api\/|matchmake/.test(u)) other.add(u); });
const start = async () => { await g.goto(base + '?debug'); await g.locator('.title').waitFor({ timeout: 45000 }); await g.locator('.title').click(); };
await start(); ok(await g.getByText('Single-player. Your garage').isVisible(), 'the menu says it is single-player'); await g.screenshot({ path: '.shots/solo-menu.png' });
await btn(/^Garage/); await btn(/BMW 328i/); await g.waitForTimeout(1200); await start(); ok(await g.evaluate(() => window.game.build.car === 'falke'), 'the chosen car survives a reload');
await btn(/^Enter world/); await g.waitForTimeout(1200); await g.keyboard.down('KeyW'); await g.waitForTimeout(2500); ok(await g.evaluate(() => window.game.pred.sim.car.speed > 5), 'the car drives'); await g.screenshot({ path: '.shots/solo-drive.png' }); await g.keyboard.up('KeyW');
ok(!other.size, `no requests to a missing server ${[...other].join(' ')}`); console.log(fail ? `${fail} FAILED` : 'all passed'); await b.close(); process.exit(fail ? 1 : 0);
