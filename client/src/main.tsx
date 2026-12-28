import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/800-italic.css';
import '@fontsource/barlow-condensed/600.css';
import './ui/style.css';
import { Game } from './game/Game.ts';
import { app } from './state/store.ts';
import { App } from './ui/App.tsx';

let game: Game | null = null; const canvas = document.getElementById('view') as HTMLCanvasElement;
try { game = new Game(canvas); } catch (e) { console.error(e); app().set({ fatal: 'This browser could not start 3D graphics (WebGL 2). Turn on hardware acceleration or try another browser.' }); }
createRoot(document.getElementById('ui')!).render(<App game={game} />);
if (game) { if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) (window as any).game = game; void document.fonts.load('italic 800 20px "Barlow Condensed"').catch(() => {}).then(() => game!.boot()).catch((e) => { console.error(e); app().set({ fatal: `The game could not start: ${e?.message ?? e}` }); }); }
