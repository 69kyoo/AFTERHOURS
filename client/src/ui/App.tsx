import { useEffect, useRef, useState } from 'react';
import { CARS } from '@shared/cars.ts';
import { levelFor } from '@shared/protocol.ts';
import type { Game } from '../game/Game.ts';
import { keyName, useSettings } from '../state/settings.ts';
import { useApp } from '../state/store.ts';
import { Driver, Garage, Tune } from './Customize.tsx';
import { Btn, GameCtx, useArrows, useGame } from './kit.tsx';
import { Account, Credits, Logo, Menu, Pause, Rooms, Settings, Title } from './Menus.tsx';

function Hud() {
  const g = useGame(), ref = useRef<HTMLDivElement>(null), keys = useSettings((s) => s.keys), p = useApp((s) => s.profile)!, n = useApp((s) => s.players.length), net = useApp((s) => s.net), [help, setHelp] = useState(true), cine = useApp((s) => s.cine), el = CARS[p.user.car].kind === 'scooter'; useEffect(() => { g.hud.attach(ref.current); const t = setTimeout(() => setHelp(false), 14000); return () => { g.hud.attach(null); clearTimeout(t); }; }, [g]); const K = ({ a }: { a: keyof typeof keys }) => <kbd>{keyName(keys[a])}</kbd>;
  return <div className={`hud ${cine ? 'cine' : ''}`} ref={ref}><p className="skip"><K a="camera" /> skip</p><div data-h="tags" className="tags" />
    <div className="who driver"><b>{p.user.name}</b><span>Level {levelFor(p.user.rep)}, {CARS[p.user.car].name}</span><i><u data-h="xp" /></i></div>
    <div className="map"><div><b data-h="zone" /><span>{net === 'online' ? `${n} online` : net === 'reconnecting' ? 'Reconnecting…' : 'Offline'}</span></div><canvas data-h="radar" width={480} height={320} /></div>
    <div data-h="drift" className="drift"><b data-h="points" /><span data-h="combo" /><em data-h="angle" /><i><u data-h="grace" /></i></div>
    <div data-h="prompt" className="prompt"><kbd data-h="pkey" /><span data-h="ptext" /></div>
    <div data-h="cluster" className="cluster"><canvas data-h="gauge" width={1240} height={208} /><div><b data-h="speed" /><span data-h="unit" /></div></div>
    {help && <div className="help"><p><K a="throttle" /><K a="left" /><K a="brake" /><K a="right" /> drive</p><p><K a="handbrake" /> handbrake</p><p><K a="nitro" /> {el ? 'sport mode' : 'nitro'}</p>{!el && <><p><K a="launch" /> launch</p><p><K a="purge" /> purge</p></>}<p><K a="rev" /> {el ? 'hop' : 'rev'}</p><p><K a="camera" /> camera</p>{!el && <p><K a="open" /> open the car</p>}<p><K a="use" /> {el ? 'step off' : 'get out'}</p></div>}
  </div>;
}
function Players() { const l = useApp((s) => s.players); return <aside className="players" aria-label="Players"><h2>On this street</h2>{l.length ? <table><tbody>{[...l].sort((a, b) => b.rep - a.rep).map((p) => <tr key={p.sid} className={p.me ? 'me' : ''}><td>{p.name}</td><td>Level {p.level}</td><td>{CARS[p.car].name}</td><td>{p.online ? `${p.ping} ms` : 'Away'}</td></tr>)}</tbody></table> : <p className="quiet">You are driving offline.</p>}</aside>; }
function Perf() { const g = useGame(), [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 400); return () => clearInterval(t); }, []); const p = g.perf, i = g.renderer.info, mem = (performance as any).memory, rows: [string, string][] = [['FPS', p.fps.toFixed(0)], ['Frame', `${p.frame.toFixed(1)} ms, worst ${p.worst.toFixed(0)}`], ['CPU', `${p.cpu.toFixed(1)} ms, physics ${p.sim.toFixed(2)}`], ['Draw calls', String(g.pipe.calls)], ['Triangles', g.pipe.tris.toLocaleString('en-US')], ['Objects', String(i.memory.geometries)], ['Chunks hidden', `${g.world.stats.hidden} of ${g.world.stats.chunks}`], ['Particles', String(g.particles.count())], ['Render size', `${g.pipe.w} × ${g.pipe.h}`], ['Ping', g.session ? `${g.session.rtt.toFixed(0)} ms, ${g.session.kbps.toFixed(1)} KB/s` : 'offline'], ['Corrections', g.pred ? String(g.pred.corrections) : '0'], ['Memory', mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : 'n/a']]; return <dl className="perf">{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>; }
function Photo() { const g = useGame(); return <div className="photo"><span>Drag to look around, scroll to zoom</span><Btn tone="go" onClick={() => g.screenshot()}>Take photo</Btn><Btn sfx="back" onClick={() => g.go('play')}>Done</Btn></div>; }
function Notes() { const l = useApp((s) => s.notes); return <div className="notes" role="status">{l.map((n) => <p key={n.key} className={n.tone}>{n.text}</p>)}</div>; }

export function App({ game }: { game: Game | null }) {
  const screen = useApp((s) => s.screen), load = useApp((s) => s.load), fatal = useApp((s) => s.fatal), open = useApp((s) => s.playersOpen), perf = useSettings((s) => s.perf), audio = useApp((s) => s.audioNote); useArrows();
  if (fatal) return <div className="loading"><Logo big /><p className="bad">{fatal}</p><button className="btn go" onClick={() => location.reload()}>Reload</button></div>; if (!game) return null; if (screen === 'loading') return <div className="loading"><Logo big /><i><u style={{ transform: `scaleX(${load.k})` }} /></i><p>{load.label.charAt(0) + load.label.slice(1).toLowerCase().replace('debrecen', 'Debrecen').replace('nagyerdő', 'Nagyerdő')}</p></div>;
  const S = { title: Title, menu: Menu, garage: Garage, tune: Tune, driver: Driver, settings: Settings, credits: Credits, account: Account, rooms: Rooms, pause: Pause, photo: Photo, play: Hud }[screen]; return <GameCtx value={game}><S key={screen} />{open && screen === 'play' && <Players />}{perf && <Perf />}<Notes />{audio && <p className="noaudio">Sound is off: {audio}</p>}</GameCtx>;
}
