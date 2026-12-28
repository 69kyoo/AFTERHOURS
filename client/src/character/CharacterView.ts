import * as THREE from 'three';
import type { Character } from '@shared/character.ts';
import { clamp, lerp } from '@shared/math.ts';
import { LightRig, litMaterial } from '../render/lit.ts';
import { BONES, buildCharacter, type Bone } from './model.ts';
import { Rider, type Ride } from './rider.ts';

export type Action = 'stand' | 'seat' | 'ride';
type Pose = Partial<Record<Bone, [number, number, number]>> & { y?: number };
export const EMOTE_TIME = [2.2, 3, 2.4, 5.4, 2.6];
const sm = (x: number) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** A player on foot (or at the wheel). All motion is procedural: gait from speed, idles from a per-player clock, emotes on top. */
export class CharacterView {
  group = new THREE.Group(); rig = new LightRig(); mesh!: THREE.SkinnedMesh; private b!: Record<Bone, THREE.Bone>; private mat!: THREE.ShaderMaterial; private map!: THREE.Texture; private phase = 0; private t = Math.random() * 30; private walkK = 0; private emote = -1; private emoteT = 0; look!: Character; private cur = new Map<Bone, THREE.Euler>(); private y = 0; private rider = new Rider(); private off = new THREE.Vector3(); private restY = 0.95; private shadow: THREE.Mesh; stepped = false; steer = 0;
  constructor(c: Character) { const s = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: 'varying vec2 p; void main(){ p = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 p; void main(){ gl_FragColor = vec4(0.0,0.0,0.01,0.62*pow(max(0.0,1.0-length(p)),0.8)); }' }); this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.9).rotateX(-Math.PI / 2), s); this.shadow.position.y = 0.045; this.shadow.renderOrder = 1; this.group.add(this.shadow); this.setLook(c); }
  setLook(c: Character) { this.clear(); this.look = c; const m = buildCharacter(c); this.map = m.map; this.mat = litMaterial(this.rig, { map: m.map, gloss: 0.6, side: THREE.DoubleSide }); this.mesh = new THREE.SkinnedMesh(m.geometry, this.mat); this.mesh.add(m.bones[0]); this.mesh.bind(new THREE.Skeleton(m.bones)); this.mesh.frustumCulled = false; this.b = Object.fromEntries(BONES.map((n, i) => [n, m.bones[i]])) as Record<Bone, THREE.Bone>; const k = c.body === 1 ? 0.95 : 1; this.mesh.scale.setScalar(k); this.group.add(this.mesh); }
  play(n: number) { this.emote = n; this.emoteT = 0; }
  get emoting() { return this.emote; }

  update(dt: number, speed: number, action: Action = 'stand', air = false, ride?: Ride, ground = 0) {
    this.t += dt; const t = this.t, p: Pose = { y: 0 }; this.stepped = false; this.shadow.visible = action === 'stand'; const rd = this.rider, on = action === 'ride' && !!ride; if (on && rd.w === 0) rd.start(ride); rd.w = clamp(rd.w + (on ? dt : -dt) * 3.2, 0, 1); let hip: THREE.Vector3 | null = null; this.walkK += (clamp(speed / 1.2, 0, 1) - this.walkK) * Math.min(1, dt * 9); const run = clamp((speed - 2.5) / 2.6, 0, 1), old = this.phase; this.phase = (this.phase + dt * (speed * lerp(0.72, 0.42, run))) % 1; if (speed > 0.5 && Math.floor(old * 2) !== Math.floor(this.phase * 2)) this.stepped = true;
    const w = this.walkK, a = this.phase * Math.PI * 2, br = Math.sin(t * 1.7), sway = Math.sin(t * 0.55), add = (n: Bone, x: number, y = 0, z = 0) => { const o = (p[n] ??= [0, 0, 0]); o[0] += x; o[1] += y; o[2] += z; };
    if (action === 'seat') { const st = this.steer; add('hips', -0.32); add('legL', -1.35, 0, 0.12); add('legR', -1.4, 0, -0.1); add('shinL', 1.05); add('shinR', 0.95); add('chest', 0.12, -st * 0.1); add('head', 0.14, st * 0.35); add('armL', -1.05 - st * 0.22, -0.1, 0.12); add('foreL', -0.5 + st * 0.12, 0, 0); add('armR', -1.05 + st * 0.22, 0.1, -0.12); add('foreR', -0.5 - st * 0.12); }
    else if (on) {
      if (this.emote >= 0) { this.emoteT += dt; if (this.emoteT > EMOTE_TIME[this.emote]) this.emote = -1; }
      // One hand stays on the bars, so on the move every emote becomes a wave or a point.
      const e = this.emoteT; hip = rd.body(dt, ride, this.emote >= 0, add); if (this.emote === 2) { add('armL', -1.5, 0.1, 0.25); add('foreL', -0.1); } else if (this.emote >= 0) { add('armL', -0.25, 0, 2.45); add('foreL', -0.25, 0, 0.3 + Math.sin(e * 11) * 0.42); }
    } else {
      const amp = lerp(0.52, 0.92, run) * w; for (const [s, k] of [['L', 1], ['R', -1]] as const) { const c = Math.sin(a) * k, lift = Math.max(0, Math.cos(a) * k); add(`leg${s}`, -c * amp + (air ? -0.5 : 0) - run * 0.1 * w, 0, k * 0.045 * (1 - w)); add(`shin${s}`, (lift * lerp(0.75, 1.5, run) + 0.12) * w + (air ? 0.9 : 0)); add(`foot${s}`, (c > 0 ? -0.18 : 0.25) * w * Math.abs(c)); add(`arm${s}`, c * lerp(0.42, 0.85, run) * w, 0, k * (0.09 + 0.04 * (1 - w))); add(`fore${s}`, -lerp(0.22, 1.35, run) * w - 0.12); }
      add('hips', 0.02 + run * 0.09 * w, Math.sin(a) * 0.12 * w, 0); add('chest', run * 0.1 * w + br * 0.012, -Math.sin(a) * 0.2 * w); add('head', -run * 0.12 * w, Math.sin(a) * 0.1 * w); p.y = -Math.abs(Math.sin(a)) * lerp(0.025, 0.06, run) * w + (air ? 0.05 : 0);
      // Standing: weight on one leg, look around, hands in pockets now and then.
      const q = 1 - w; if (q > 0.02) { add('hips', 0, 0.12 * sway * q, 0.05 * sway * q); add('legL', 0, 0, -0.05 * sway * q); add('legR', 0, 0, -0.05 * sway * q); add('spine', 0, 0, -0.05 * sway * q); add('head', 0.05 * Math.sin(t * 0.8) * q, Math.sin(t * 0.37) * Math.sin(t * 0.91) * 0.6 * q); const cyc = (t * 0.045) % 1, pk = sm((cyc - 0.35) * 9) * sm((0.95 - cyc) * 9) * q; if (this.emote < 0) { add('armL', 0.16 * pk, 0.1 * pk, 0.16 * pk); add('foreL', -0.62 * pk, 0, -0.28 * pk); add('armR', 0.16 * pk, -0.1 * pk, -0.16 * pk); add('foreR', -0.62 * pk, 0, 0.28 * pk); add('chest', 0.05 * pk); } }
      if (this.emote >= 0) { this.emoteT += dt; const T = EMOTE_TIME[this.emote], e = this.emoteT, k = sm(e * 5) * sm((T - e) * 4); if (e > T || speed > 0.8) this.emote = -1; else this.emotePose(this.emote, e, k, add, p); }
    }
    const k = 1 - Math.exp(-dt * (this.emote >= 0 ? 16 : 13)); for (const n of BONES) { let c = this.cur.get(n); if (!c) this.cur.set(n, (c = new THREE.Euler())); const v = p[n] ?? [0, 0, 0]; c.x += (v[0] - c.x) * k; c.y += (v[1] - c.y) * k; c.z += (v[2] - c.z) * k; this.b[n].rotation.set(c.x, c.y, c.z, 'YXZ'); } this.y += ((p.y ?? 0) - this.y) * k; if (hip) this.off.copy(hip); else this.off.multiplyScalar(Math.exp(-dt * 14)); this.b.hips.position.set(this.off.x, this.restY + this.y + this.off.y, this.off.z); if (rd.w > 0) rd.limbs(this.mesh, this.b, this.mesh.scale.x, ground);
  }
  private emotePose(n: number, e: number, k: number, add: (n: Bone, x: number, y?: number, z?: number) => void, p: Pose) {
    if (n === 0) { add('armR', -0.2 * k, 0, -2.35 * k); add('foreR', -0.3 * k, 0, (-0.35 + Math.sin(e * 11) * 0.45) * k); add('head', 0, 0, 0.09 * k); }
    else if (n === 1) { const j = Math.abs(Math.sin(e * 7.5)); for (const [s, q] of [['L', 1], ['R', -1]] as const) { add(`arm${s}`, -0.3 * k, 0, q * (2.5 + 0.25 * j) * k); add(`fore${s}`, -0.5 * (1 - j) * k); add(`leg${s}`, -0.28 * (1 - j) * k); add(`shin${s}`, 0.55 * (1 - j) * k); } add('head', -0.25 * k); p.y = (p.y ?? 0) + (0.13 * j - 0.03) * k; }
    else if (n === 2) { add('armR', -1.5 * k, 0.15 * k, 0); add('foreR', 0.1 * k); add('chest', 0, 0.22 * k); add('armL', 0.3 * k, 0, 0.55 * k); add('foreL', -1.25 * k, 0, -0.7 * k); add('head', 0.05 * k, -0.15 * k); }
    else if (n === 3) { const b = e * 2 * Math.PI * 1.9, s = Math.sin(b), c = Math.cos(b / 2); add('hips', 0, 0.35 * c * k, 0.1 * s * k); add('chest', 0.1 * k, -0.45 * c * k, -0.1 * s * k); add('armL', (-0.9 - 0.5 * s) * k, 0, 0.5 * k); add('foreL', -1.3 * k); add('armR', (-0.9 + 0.5 * s) * k, 0, -0.5 * k); add('foreR', -1.3 * k); for (const [q, m] of [['L', 1], ['R', -1]] as const) { const u = Math.max(0, s * m); add(`leg${q}`, -0.55 * u * k - 0.12 * k); add(`shin${q}`, (0.95 * u + 0.25) * k); } add('head', 0.14 * Math.sin(b * 2) * k); p.y = (p.y ?? 0) - 0.03 * k; }
    else { add('armR', -0.75 * k, 0.75 * k, 0); add('foreR', -1.65 * k, 0, 0); add('head', 0.32 * sm(Math.sin(e * 2.4)) * k); add('spine', 0.1 * k); }
  }
  private clear() { if (!this.mesh) return; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.skeleton.dispose(); this.mat.dispose(); this.map.dispose(); }
  dispose() { this.clear(); this.shadow.geometry.dispose(); (this.shadow.material as THREE.Material).dispose(); this.group.removeFromParent(); }
}
/** Six ready-made outfits, used by the randomise button, the title screen and as defaults for new players. */
export const OUTFITS: Partial<Character>[] = [
  { body: 0, hair: 1, top: 1, bottom: 0, shoes: 0, hat: 1, accessory: 1, topColor: '#17171c', bottomColor: '#6f7f9c', hatColor: '#101014', shoeColor: '#ececf0' }, { body: 0, hair: 1, top: 0, bottom: 2, shoes: 0, hat: 0, accessory: 0, topColor: '#9b9ca4', bottomColor: '#22232a' }, { body: 1, hair: 3, top: 3, bottom: 2, shoes: 0, hat: 0, accessory: 2, topColor: '#131317', bottomColor: '#5e6d8a', hairColor: '#150f0e', skin: '#d8a27e' },
  { body: 1, hair: 4, top: 4, bottom: 3, shoes: 1, hat: 0, accessory: 1, topColor: '#7a1fc8', bottomColor: '#16161c', hairColor: '#c8a25a', skin: '#e0ae8c' }, { body: 0, hair: 5, top: 2, bottom: 0, shoes: 2, hat: 0, accessory: 3, topColor: '#e8e8ea', bottomColor: '#2d3a5c', hairColor: '#2a1a12', skin: '#8a5a3c' }, { body: 0, hair: 2, top: 1, bottom: 1, shoes: 1, hat: 3, accessory: 0, topColor: '#b01e2c', bottomColor: '#1a1a22', hatColor: '#1c1c24', skin: '#d29a74' },
];
