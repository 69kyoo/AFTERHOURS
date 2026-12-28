// npm run perf: measures the production build. Frame cost is timed with a forced GPU sync, so the display's refresh rate does not hide it.
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { startServer } from '../server/index.ts';
import { StreetRoom } from '../server/room.ts';
import { launch } from './browser.mjs';
const port = 29900 + Math.floor(Math.random() * 90), url = `http://localhost:${port}`; await startServer(port, ':memory:', { authLimit: 500 });
const b = await launch(['--mute-audio', '--autoplay-policy=no-user-gesture-required']), p = await b.newPage({ viewport: { width: 1920, height: 1080 } }), out: any = { gpu: '', views: {}, room: {} }; let fail = 0;
p.on('pageerror', (e) => { fail++; console.log('PAGEERROR', e.message); }); await p.addInitScript('globalThis.__name = (f) => f'); await p.addInitScript(() => { if (!localStorage.getItem('afterhours.settings')) localStorage.setItem('afterhours.settings', JSON.stringify({ quality: 'high', track: 0 })); }); const t0 = Date.now(); await p.goto(url + '/?debug'); await p.locator('.title').waitFor({ timeout: 60000 }); out.loadMs = Date.now() - t0;
out.gpu = await p.evaluate(() => { const g = (window as any).game.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }); await p.locator('.title').click();
const VIEWS = { 'Kossuth tér': [0, 40, 3.14], 'City street': [-90, -20, 0], 'Stadium loop': [0, -300, 1.57], Nagyerdő: [-200, -330, 0.4] } as Record<string, number[]>;
const CONFIGS = ['high', 'no occlusion', 'no tree impostors', 'no detail distance', 'mirror off', 'none of the three', 'medium', 'low'];
await p.evaluate(() => (window as any).game.startOffline());
for (const [name, v] of Object.entries(VIEWS)) {
  await p.evaluate(([x, z, y]) => { const G = (window as any).game; G.pred.sim.car.place(x, 12, z, y); }, v); await p.waitForTimeout(1600);
  out.views[name] = await p.evaluate(async (configs) => {
    const G = (window as any).game, W = G.world, gl = G.renderer.getContext(), px = new Uint8Array(4), r: any = {}, on = (c: string, k: string) => c === k || c === 'none of the three';
    // Rounds are interleaved and rotated: timing one configuration after another would credit warm-up and GPU clock changes to whichever came last.
    const T: Record<string, number[]> = {}; for (const c of configs) T[c] = [];
    for (let round = -1; round < configs.length; round++) for (let k = 0; k < configs.length; k++) {
      const c = configs[(k + round + 1) % configs.length]; G.applyQuality(c === 'medium' || c === 'low' ? c : 'high'); if (c === 'mirror off') G.pipe.configure({ ...G.pipe.q, mirror: false }, innerWidth, innerHeight); W.occlusion = !on(c, 'no occlusion'); W.foliage.near.value = on(c, 'no tree impostors') ? 400 : 55; if (on(c, 'no detail distance')) { W.detail = 2000; W.viewDistance = 2000; } W.foliage.refresh();
      for (let i = 0; i < 14; i++) { const a = performance.now(); G.tickFrame(0.004); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 5 && round >= 0) T[c].push(performance.now() - a); } r[c] = { ms: 0, p95: 0, calls: G.pipe.calls, tris: G.pipe.tris }; if (k % 4 === 3) await new Promise((q) => setTimeout(q, 5));
    }
    for (const c of configs) { const t = T[c].sort((a, b) => a - b); r[c].ms = +t[t.length >> 1].toFixed(2); r[c].p95 = +t[Math.floor(t.length * 0.95)].toFixed(2); }
    W.occlusion = true; W.foliage.near.value = 55; W.foliage.refresh(); G.applyQuality(); return r;
  }, CONFIGS);
}
console.log(out.gpu, `load ${out.loadMs} ms`); for (const [n, v] of Object.entries<any>(out.views)) console.table(Object.fromEntries(Object.entries<any>(v).map(([k, x]) => [`${n}: ${k}`, x])));
await p.evaluate(() => (window as any).game.leave()); await p.waitForTimeout(300); await p.evaluate(() => (window as any).game.enterWorld()); const id = await p.evaluate(() => (window as any).game.session.room.roomId);
const live = async () => p.evaluate(async () => { const G = (window as any).game, F: number[] = []; let l = performance.now(); await new Promise<void>((d) => { const e = l + 6000, f = (n: number) => { F.push(n - l); l = n; n < e ? requestAnimationFrame(f) : d(); }; requestAnimationFrame(f); }); F.shift(); F.sort((a, b) => a - b); const gl = G.renderer.getContext(), px = new Uint8Array(4), T: number[] = []; for (let i = 0; i < 40; i++) { const a = performance.now(); G.tickFrame(0.006); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - a); } T.sort((a, b) => a - b); return { fps: Math.round((1000 * F.length) / F.reduce((a, b) => a + b, 0)), p99ms: +F[Math.floor(F.length * 0.99)].toFixed(1), syncedMs: +T[20].toFixed(2), cpuMs: +G.perf.cpu.toFixed(2), physicsMs: +G.perf.sim.toFixed(2), calls: G.pipe.calls, tris: G.pipe.tris, particles: G.particles.count(), voices: [...G.actors.values()].filter((a: any) => a.sound).length, kbps: +G.session.kbps.toFixed(1), players: G.latest.length, heapMB: Math.round((performance as any).memory?.usedJSHeapSize / 1048576) }; });
await p.waitForTimeout(800); out.room.alone = { ...(await live()), serverTickMs: +StreetRoom.stats.tickMs.toFixed(2) }; const kid = fork('tools/bots.ts', [id, '15', url], { execArgv: ['--import', 'tsx'], stdio: ['ignore', 'pipe', 'inherit', 'ipc'] }); await new Promise((r) => kid.stdout!.once('data', r)); await p.waitForTimeout(4000); out.room.full = { ...(await live()), serverTickMs: +StreetRoom.stats.tickMs.toFixed(2) }; await p.screenshot({ path: '.shots/perf-16.png' });
const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await p.waitForTimeout(1500); out.room['full, CPU 4x slower'] = { ...(await live()), serverTickMs: +StreetRoom.stats.tickMs.toFixed(2) }; await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
console.table(out.room); kid.disconnect(); await b.close(); writeFileSync('.shots/perf.json', JSON.stringify(out, null, 1));
// Budgets: the regression test.
const ok = (c: boolean, t: string) => { console.log(c ? '  pass' : '  FAIL', t); if (!c) fail++; }; const hi = Object.values<any>(out.views).map((v) => v.high); ok(hi.every((x) => x.calls <= 200), 'every view within 200 draw calls'); ok(hi.every((x) => x.tris <= 260000), 'every view within 260k triangles'); ok(out.room.full.players === 16, 'sixteen players in the room'); ok(out.room.full.cpuMs < 8, 'client CPU under 8 ms with 16 players'); ok(out.room.full.syncedMs < 16.7, 'a 16-player frame fits in 16.7 ms'); ok(out.room.full.serverTickMs < 8, 'server tick under 8 ms with 16 players'); process.exit(fail ? 1 : 0);
