// node tools/tour.mjs <out-dir>: parks the car in every district (offline mode) and photographs it.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launch } from './browser.mjs';
const out = process.argv[2] ?? '.shots/tour', base = process.env.BASE_URL ?? 'http://localhost:5173/?debug'; mkdirSync(out, { recursive: true });
const b = await launch(['--mute-audio']), g = await b.newPage({ viewport: { width: 1400, height: 760 } }); let bad = 0; g.on('pageerror', (e) => { bad++; console.log('PAGEERROR', e.message); }); g.on('console', (m) => { if (m.type() === 'error') { bad++; console.log(m.text().slice(0, 300)); } });
await g.addInitScript(() => localStorage.setItem('afterhours.settings', JSON.stringify({ quality: 'high', track: 0, perf: true }))); await g.goto(base); await g.locator('.title').waitFor({ timeout: 40000 }); await g.locator('.title').click();
await g.evaluate(() => window.game.startOffline()); const spots = await g.evaluate(async (file) => { const R = await import('/@fs/' + file).catch(() => null); if (!R) return []; const l = []; for (const r of R.ROADS) { const s = r.samples, i = Math.floor(s.length * 0.4), a = s[i], n = s[(i + 1) % s.length]; l.push({ name: r.id ?? r.name ?? r.kind, x: a.x, y: a.y ?? 0, z: a.z, yaw: Math.atan2(n.x - a.x, n.z - a.z) }); } return l; }, fileURLToPath(new URL('../shared/world/roads.ts', import.meta.url)).replaceAll('\\', '/'));
spots.push({ name: 'showroomLevel', x: -211.5, y: -8.8, z: 134.5, yaw: 1.57 }, { name: 'plaza', x: 0, y: 0, z: 20, yaw: 3.14 }); let n = 0;
for (const s of spots) { await g.evaluate((s) => { const c = window.game.pred.sim.car; c.place(s.x, s.y + 0.5, s.z, s.yaw); }, s); await g.waitForTimeout(1100); const r = await g.evaluate(() => { const G = window.game; return { fps: Math.round(G.perf.fps), calls: G.pipe.calls, tris: G.pipe.tris, hidden: G.world.stats.hidden, y: +G.own.pos.y.toFixed(1), zone: G.zone }; }); await g.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}.png` }); console.log(n - 1, s.name, JSON.stringify(r)); }
console.log(bad ? `${bad} errors` : 'clean'); await b.close();
