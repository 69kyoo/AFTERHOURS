// node tools/sheet.mjs out.png a.png b.png ...: contact sheet of screenshots, two per row.
import { launch } from './browser.mjs'; import { readFileSync } from 'node:fs';
const [, , out, ...f] = process.argv, b = await launch(), g = await b.newPage({ viewport: { width: 1600, height: Math.ceil(f.length / 2) * 436 } });
await g.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr;gap:2px;background:#fff">${f.map((x) => `<img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(x).toString('base64')}">`).join('')}</body>`); await g.waitForTimeout(200); await g.screenshot({ path: out }); await b.close();
