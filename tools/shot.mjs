// node tools/shot.mjs <out-prefix> <path1> [path2...]: screenshots of dev pages in parallel, with console errors.
import { launch } from './browser.mjs';
const [, , out, ...paths] = process.argv;
const b = await launch();
await Promise.all(paths.map(async (p, i) => {
  const g = await b.newPage({ viewport: { width: 1400, height: 760 } }); g.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(i, m.text().slice(0, 600)); }); g.on('pageerror', (e) => console.log(i, 'ERR', e.message, e.stack?.split('\n')[1]));
  await g.goto('http://localhost:5173/' + p); await g.waitForFunction('window.ready', null, { timeout: 25000 }).catch(() => console.log(i, 'not ready')); await g.waitForTimeout(300); console.log(i, await g.title()); await g.screenshot({ path: `${out}${i}.png` });
}));
await b.close();
