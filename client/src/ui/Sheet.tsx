import { useEffect, useMemo, useRef, useState } from 'react';
import { applySetup, dyno, tune, turboed, type VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { keyName, useSettings } from '../state/settings.ts';
import { useGame } from './kit.tsx';

const W = 300, H = 118, B = 18, T = 14;
/** The dyno: power against engine speed for this build and for the factory car, from the very numbers the physics uses. The marker runs along the curve while the engine is revved. */
export function Dyno({ build }: { build: VehicleBuild }) {
  const g = useGame(), dot = useRef<SVGGElement>(null), svg = useRef<SVGSVGElement>(null), [at, setAt] = useState<number | null>(null), now = useMemo(() => dyno(tune(build)), [build]), was = useMemo(() => dyno(tune(applySetup(build, 0))), [build.car, build.v.offsetF, build.v.offsetR]);
  const maxR = Math.max(now.points.at(-1)!.rpm, was.points.at(-1)!.rpm), step = [5, 10, 20, 50, 100, 200].find((s) => Math.max(now.hp, was.hp) / s <= 4) ?? 500, maxH = Math.max(now.hp, was.hp) * 1.04, x = (r: number) => (r / maxR) * W, y = (h: number) => T + (H - T) * (1 - h / maxH), path = (d: typeof now) => d.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.rpm).toFixed(1)} ${y(p.hp).toFixed(1)}`).join(''), hpAt = (d: typeof now, r: number) => { const P = d.points, f = (r / P.at(-1)!.rpm) * (P.length - 1); if (f > P.length - 1) return null; const i = Math.min(P.length - 2, f | 0); return P[i].hp + (P[i + 1].hp - P[i].hp) * (f - i); };
  useEffect(() => { let id = 0; const f = () => { id = requestAnimationFrame(f); const r = Math.min(g.showRpm, now.points.at(-1)!.rpm); dot.current?.setAttribute('transform', `translate(${x(r).toFixed(1)} ${y(hpAt(now, r) ?? 0).toFixed(1)})`); }; f(); return () => cancelAnimationFrame(id); });
  const grid: number[] = []; for (let h = step; h < maxH; h += step) grid.push(h); const kr = maxR > 5500 ? 2000 : maxR > 1500 ? 1000 : 200, rs: number[] = []; for (let r = kr; r < maxR * 0.97; r += kr) rs.push(r); const a = at === null ? null : hpAt(now, at), b = at === null ? null : hpAt(was, at);
  return <figure className="dyno"><svg ref={svg} viewBox={`0 0 ${W} ${H + B}`} role="img" aria-label={`Power curve. ${Math.round(now.hp)} horsepower at best, ${Math.round(was.hp)} from the factory.`} onPointerMove={(e) => { const q = svg.current!.getBoundingClientRect(); setAt(Math.max(0, Math.min(maxR, ((e.clientX - q.left) / q.width) * maxR))); }} onPointerLeave={() => setAt(null)}>
    {grid.map((h) => <g key={h}><line x1="0" x2={W} y1={y(h)} y2={y(h)} className="grid" /><text x="0" y={y(h) - 3}>{h}{h === grid.at(-1) ? ' hp' : ''}</text></g>)}<line x1="0" x2={W} y1={H} y2={H} className="base" />{rs.map((r) => <text key={r} x={x(r)} y={H + 14} textAnchor="middle">{r}</text>)}
    <path d={path(was)} className="was" /><path d={path(now)} className="now" />{at !== null && <line x1={x(at)} x2={x(at)} y1={T} y2={H} className="hair" />}<g ref={dot}><circle r="5" className="dot" /></g></svg>
    <figcaption>{at === null ? <><i className="now" />This build <i className="was" />Factory</> : `${Math.round(at / 50) * 50} rpm: ${a === null ? 'past the limiter' : `${Math.round(a)} hp`}, factory ${b === null ? 'past the limiter' : `${Math.round(b)} hp`}`}</figcaption></figure>;
}
/** The numbers behind the curve, each with how far it moved from the factory car. */
export function Spec({ build }: { build: VehicleBuild }) {
  const all = useMemo(() => [build, applySetup(build, 0)].map((b) => { const t = tune(b), d = dyno(t); return { hp: d.hp, nm: d.nm, kg: t.mass, ratio: (d.hp / t.mass) * 1000, lag: d.lag, grip: (t.gripF + t.gripR) / 2, brake: t.brakeF + t.brakeR, turbo: turboed(b) }; }), [build]), [n, s] = all;
  const row = (l: string, k: Exclude<keyof typeof n, 'turbo'>, unit: string, dp = 0) => { const d = n[k] - s[k], q = 10 ** -dp / 2; return <div key={l}><dt>{l}</dt><dd>{n[k].toFixed(dp)} {unit}</dd><dd className="d">{Math.abs(d) < q ? 'factory' : `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(dp)}`}</dd></div>; };
  return <dl className="spec">{row('Power', 'hp', 'hp')}{row('Torque', 'nm', 'Nm')}{row('Weight', 'kg', 'kg')}{row('Per tonne', 'ratio', 'hp')}{n.turbo && s.turbo && row('Boost arrives in', 'lag', 's', 2)}{n.turbo && !s.turbo && <div><dt>Boost arrives in</dt><dd>{n.lag.toFixed(2)} s</dd><dd className="d">new</dd></div>}{row('Tyre grip', 'grip', 'g', 2)}</dl>;
}
/** Hold it, or hold the rev key, to hear and see the engine. It fills up with the engine speed. */
export function RevPedal({ build }: { build: VehicleBuild }) {
  const g = useGame(), key = useSettings((s) => s.keys.rev), el = !!CARS[build.car].voice.electric, bar = useRef<HTMLElement>(null), hold = (on: boolean) => () => { g.revHeld = on; };
  useEffect(() => { const typing = () => /text|password/.test((document.activeElement as HTMLInputElement | null)?.type ?? ''), dn = (e: KeyboardEvent) => { if (e.code === key && !typing()) { e.preventDefault(); g.revHeld = true; } }, up = (e: KeyboardEvent) => { if (e.code === key) g.revHeld = false; }; addEventListener('keydown', dn); addEventListener('keyup', up); return () => { removeEventListener('keydown', dn); removeEventListener('keyup', up); g.revHeld = false; }; }, [key, g]);
  useEffect(() => { const red = tune(build).redline; let id = 0; const f = () => { id = requestAnimationFrame(f); if (bar.current) { const k = Math.min(1, g.showRpm / red); bar.current.style.transform = `scaleX(${k.toFixed(3)})`; bar.current.classList.toggle('hot', k > 0.93); } }; f(); return () => cancelAnimationFrame(id); }, [build, g]);
  return <button className="rev" data-nav onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); g.revHeld = true; } }} onKeyUp={hold(false)} onBlur={hold(false)}><i ref={bar} /><span>{el ? 'Ring the bell' : 'Hold to rev'}</span><kbd>{keyName(key)}</kbd></button>;
}
