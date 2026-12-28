// npx tsx tools/bots.ts <roomId> [count=15] [url]: fills a street with drifting bots, for playing or measuring under load.
import RAPIER from '@dimforge/rapier3d-compat';
import { Bot } from './bot.ts';
await RAPIER.init(); const [id, n = '15', url = 'http://localhost:2567'] = process.argv.slice(2); const l: Bot[] = []; for (let i = 0; i < Number(n); i++) l.push(await new Bot(url, i).join(id)); console.log('ready'); process.on('message', () => {}); process.on('disconnect', () => process.exit(0));
