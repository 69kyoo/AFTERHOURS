// Developer-only turntable for checking procedural models. Not part of the production build.
import * as THREE from 'three';
import { randomBuild, showBuild } from '@shared/build.ts';
import { CAR_IDS } from '@shared/cars.ts';
import { CarView } from './car/CarView.ts';
import { Glows } from './render/glow.ts';
const q = new URLSearchParams(location.search), r = new THREE.WebGLRenderer({ canvas: document.getElementById('view') as HTMLCanvasElement, antialias: true }); r.setSize(innerWidth, innerHeight);
const s = new THREE.Scene(); s.background = new THREE.Color(0x171026); const cam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 100), a = Number(q.get('a') ?? 0.65), d = Number(q.get('d') ?? 13);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1428 })); s.add(floor);
const ids = q.get('car') ? [q.get('car') as any] : CAR_IDS, glows = new Glows(); glows.statics.forEach((x) => (x.visible = false)); s.add(glows.group);
const views = ids.map((id: any, i: number) => { const v = new CarView(q.get('rnd') ? randomBuild(id, Number(q.get('rnd')) + i) : showBuild(id), 'AH-2003'); v.rig.studio(); if (q.get('lod')) v.setLod(Number(q.get('lod')) as any); if (ids.length > 1) v.group.position.set(((i % 3) - 1) * 4.4, 0, i < 3 ? 2.6 : -3.4); v.group.rotation.y = a; s.add(v.group); return v; });
if (q.has('ch')) { views.forEach((v: CarView) => v.group.removeFromParent()); views.length = 0; const { CharacterView, OUTFITS } = await import('./character/CharacterView.ts'); const { sanitizeCharacter } = await import('@shared/character.ts'); [...OUTFITS, ...OUTFITS].forEach((o, i) => { const c = new CharacterView(sanitizeCharacter(o)); c.rig.studio(); c.group.position.set(((i % 6) - 2.5) * 0.95, 0, i < 6 ? 0.8 : -1.2); c.group.rotation.y = i < 6 ? 0.25 : 2.9; const m = q.get('ch'); if (m === 'e' && i < 5) c.play(i); const sp = m === 'w' ? 1.6 + (i % 6) * 0.7 : 0; for (let k = 0; k < 45 + i * 3; k++) c.update(0.02, sp, m === 's' ? 'seat' : 'stand'); s.add(c.group); }); }
const h = Number(q.get('h') ?? 2.6); cam.position.set(0, h, d); cam.lookAt(0, Number(q.get('ty') ?? 0.5), 0); s.updateMatrixWorld(true); glows.begin(); for (const v of views) v.update({ steer: Number(q.get('st') ?? 0.3), rpm: 1000, speed: 0, flags: 0, comp: [0, 0, 0, 0], omega: [0, 0, 0, 0], dt: 0.016 }, glows); glows.end(); const { Pipeline } = await import('./render/pipeline.ts'); const pipe = new Pipeline(r); pipe.configure({ scale: 1, msaa: 4, bloom: true, mirror: false, ghost: false, crt: false }, innerWidth, innerHeight); pipe.render(s, cam, { mirrorY: null, speed: 0, time: 0 });
(window as any).ready = r.info.render; document.title = `ready ${r.info.render.calls} calls ${r.info.render.triangles} tris`;
