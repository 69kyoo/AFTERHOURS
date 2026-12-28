// Dev tools drive the installed Chrome (or Edge) so WebGL runs on the real GPU.
import { chromium } from 'playwright';
export async function launch(args = []) {
  for (const channel of [process.env.BROWSER_CHANNEL ?? 'chrome', 'msedge']) try { return await chromium.launch({ channel, args }); } catch (e) { console.error(String(e).split('\n')[0]); }
  throw new Error('No Chrome or Edge found');
}
