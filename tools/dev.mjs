// Runs the game server and the Vite client together.
import { spawn } from 'node:child_process';
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit' });
const kids = [run(['node_modules/tsx/dist/cli.mjs', 'watch', 'server/index.ts']), run(['node_modules/vite/bin/vite.js'])];
const stop = () => { kids.forEach((k) => k.kill()); process.exit(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop); kids.forEach((k) => k.on('exit', stop));
