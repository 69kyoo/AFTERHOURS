// Developer-only viewpoint renderer for the static world: /world.html?p=x,y,z&t=x,y,z
import * as THREE from 'three';
import { showBuild } from '@shared/build.ts';
import { CAR_IDS } from '@shared/cars.ts';
import { spawns } from '@shared/world/layout.ts';
import { CarView } from './car/CarView.ts';
import { Glows } from './render/glow.ts';
import { Pipeline } from './render/pipeline.ts';
import { World } from './world/World.ts';
const q = new URLSearchParams(location.search), v3 = (s: string | null, d: string) => (s ?? d).split(',').map(Number) as [number, number, number];
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: false }), pipe = new Pipeline(r); pipe.configure({ scale: 1, msaa: Number(q.get('aa') ?? 4), bloom: !q.has('nb'), mirror: q.get('m') !== '0', ghost: false, crt: q.has('crt') }, innerWidth, innerHeight);
const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(Number(q.get('f') ?? 62), innerWidth / innerHeight, 0.25, 1500); cam.position.set(...v3(q.get('p'), '0,2.2,56')); cam.lookAt(...v3(q.get('t'), '0,8,-80'));
const w = new World(); await w.build(r, async () => {}); s.add(w.group); const g = new Glows(); if (!q.has('ng')) s.add(g.group); g.group.traverse((o) => { if (o !== g.group && (o as THREE.Mesh).renderOrder === 3) o.layers.set(1); }); if (q.has('p') && cam.position.y > 25) { w.occlusion = false; w.viewDistance = 1500; w.foliage.far.value = 900; }
const cars = CAR_IDS.map((id, i) => { const c = new CarView(showBuild(id), 'AH-2003'), p = spawns[i]; c.group.position.set(p.x, 0, p.z); c.group.rotation.y = p.yaw; s.add(c.group); for (let k = 0; k < 6; k++) c.rig.update(p.x, 0, p.z, 0.25); return c; });
let n = 0; const loop = () => { w.update(cam.position); s.updateMatrixWorld(); g.begin(); for (const c of cars) c.update({ steer: 0.2, rpm: 1000, speed: 0, flags: 0, comp: [0, 0, 0, 0], omega: [0, 0, 0, 0], dt: 0.016 }, g); g.end(); pipe.render(s, cam, { mirrorY: Math.abs(cam.position.y) < 25 ? Math.min(0, Math.round(cam.position.y / 4.4 - 0.5) * 4.4) : null, speed: 0, time: n / 60 }); if (n++ < 8) requestAnimationFrame(loop); else { document.title = `calls ${pipe.calls} tris ${pipe.tris} hidden ${w.stats.hidden}/${w.stats.chunks} build ${w.stats.buildMs | 0}ms ${(w.stats.bytes / 1e6).toFixed(1)}MB near ${w.foliage.count}`; (window as any).ready = 1; } }; loop();
