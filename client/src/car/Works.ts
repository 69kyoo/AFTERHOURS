import * as THREE from 'three';
import { FIELDS, type FieldKey, type VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { litMaterial, type LightRig } from '../render/lit.ts';
import { rawBody, type RawBody } from './body.ts';
import { rawBoxy } from './boxy.ts';
import { buildMech, buildScooterMech, crankPose, type Group, type Mech } from './mech.ts';
import { carve, PANEL, panelsOf, type Panel } from './panels.ts';
import { hasParts, part, stamp } from './parts.ts';
import { Geo } from '../render/geo.ts';

/** What lights up in the x-ray view for each setting, and what for a whole section. */
const FOCUS: Partial<Record<FieldKey, Group[]>> = {
  engine: ['engine'], whineVol: ['engine'], revLimit: ['engine'], limiter: ['ecu'], ecu: ['ecu'], exhaustP: ['exhaust'], exhaustNote: ['exhaust'], nitroKit: ['nitro'], turbo: ['turbo', 'cooler', 'pipes'], boost: ['turbo'], spoolSound: ['turbo'], spoolVol: ['turbo'], valveSound: ['valve'], valveVol: ['valve'],
  trans: ['box'], gearSpread: ['box'], launchRpm: ['ecu'], finalDrive: ['diff'], diff: ['diff'], split: ['shafts', 'diff'], tires: ['brakes'], susp: ['susp'], stiffness: ['susp'], brakes: ['brakes'], brakeBias: ['brakes'], steerLock: ['rack'], driftHelp: ['rack', 'diff'], weight: ['bay', 'boot'],
};
const TAB: Record<string, Group[]> = { ENGINE: ['engine'], TURBO: ['turbo', 'cooler', 'pipes', 'valve'], ANTILAG: ['turbo', 'exhaust'], GEARS: ['box', 'shafts', 'diff'], HANDLING: ['susp', 'brakes', 'rack'], SETUPS: [] };
export const hasXray = (tab: string) => tab in TAB;
export const focusOf = (k: FieldKey | '', tab: string): Group[] => (k && FIELDS[k].group === 'ANTILAG' ? TAB.ANTILAG : k && FOCUS[k]) || TAB[tab] || [];
const FRONT: Group[] = ['engine', 'turbo', 'valve', 'cooler', 'pipes', 'ecu', 'bay', 'walls'], REAR: Group[] = ['boot', 'nitro', 'trim'];
/** Settings that change what is fitted under the skin. */
const KEYS: FieldKey[] = ['engine', 'exhaustP', 'exhaust', 'ecu', 'nitroKit', 'turbo', 'valveSound', 'trans', 'diff', 'susp', 'brakes', 'weight', 'rimColor', 'paint'];
export const mechKey = (b: VehicleBuild) => b.car + KEYS.map((k) => b.v[k]).join();

const ghost = (hex: string, k: number, side: THREE.Side = THREE.FrontSide) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side, uniforms: { uC: { value: new THREE.Color(hex) }, uK: { value: k }, uFrom: { value: -99 }, uT: { value: 0 } },
  vertexShader: 'varying vec3 n, v, o; void main(){ n = normalMatrix * normal; vec4 p = modelViewMatrix * vec4(position, 1.0); v = -p.xyz; o = position; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 n, v, o; uniform vec3 uC; uniform float uK, uFrom, uT; void main(){ if(o.z < uFrom) discard; float l = length(n), f = l < 0.05 ? 0.0 : clamp(1.0 - abs(dot(n, v)) / (l * length(v)), 0.0, 1.0); float edge = uFrom > -90.0 ? exp(-(o.z - uFrom) * 9.0) : 0.0; gl_FragColor = vec4(uC * (0.012 + pow(f, 2.6) * 0.55) * uK + uC * edge * 1.6, 1.0); }' });

interface Skin { shell: THREE.Mesh; glass: THREE.Mesh; lamps: THREE.Mesh; interior: THREE.Mesh | null; steering: THREE.Mesh | null }
interface Leaf { p: Panel; pivot: THREE.Group; k: number; meshes: [THREE.Mesh, 'shell' | 'glass' | 'lamps' | 'trim'][] }

/** The inside of one car: panels that open with what is behind them, and the x-ray view. Nothing is built until it is first needed. */
export class Works {
  root = new THREE.Group(); private raw: RawBody | null = null; private leaves: Leaf[] | null = null; private base: Record<'shell' | 'glass' | 'lamps' | 'interior', THREE.BufferGeometry | null> | null = null;
  private mech: Mech | null = null; private key = ''; private front: THREE.Mesh | null = null; private rear: THREE.Mesh | null = null; private fan: THREE.Mesh | null = null; private solo = new Map<Group, THREE.Mesh>(); private moving: THREE.Mesh[] = []; private spin: THREE.Mesh[] = [];
  private cool: THREE.ShaderMaterial; private hot: THREE.ShaderMaterial; private hull = ghost('#4aa8e8', 1, THREE.DoubleSide); private block = ghost('#ffb24a', 1.3); readonly wheel = ghost('#4aa8e8', 0.8);
  private swapped = false; private turn = 0; private t = 0; private geos: THREE.BufferGeometry[] = []; private solid: { mesh: THREE.Mesh; mat: THREE.Material }[] = [];
  want = 0; xray = false; focus: Group[] = []; /** 0 whole, 1 fully see-through. */ k = 0;
  constructor(private build: VehicleBuild, rig: LightRig, private skin: Skin, private dims: RawBody['dims']) {
    this.cool = litMaterial(rig, { gloss: 1, metal: 0.45, side: THREE.DoubleSide }); this.hot = litMaterial(rig, { gloss: 1, metal: 0.45, side: THREE.DoubleSide }); this.root.visible = false;
  }
  get kind() { return CARS[this.build.car].kind; }
  get open() { return this.leaves?.some((l) => l.k > 0) ?? false; }
  /** A new coat of paint or another part; `skin` is given when the body itself was replaced. */
  refit(b: VehicleBuild, skin: Skin | null, dims: RawBody['dims']) { this.build = b; this.dims = dims; if (skin) { this.whole(); this.dropPanels(); this.skin = skin; this.raw = null; this.dropMech(); } else if (mechKey(b) !== this.key) this.dropMech(); }
  private body() { return (this.raw ??= this.kind === 'car' ? rawBody(this.build, 0) : rawBoxy(this.build, 0)); }
  private keep(g: THREE.BufferGeometry) { this.geos.push(g); return g; }

  private carved() {
    if (this.leaves) return this.leaves; const raw = this.body(), c = carve(this.build, raw); this.raw = null; // carving eats the meshes
    this.base = { shell: this.keep(c.shell.build()), glass: this.keep(c.glass.build()), lamps: this.keep(c.lights.build()), interior: c.interior && this.keep(c.interior.build()) };
    this.leaves = c.panels.map(({ p, shell, glass, lights, trim }) => { const pivot = new THREE.Group(), meshes: Leaf['meshes'] = [], add = (g: Geo, w: Leaf['meshes'][0][1], m: THREE.Material, order = 0) => { if (!g.idx.length) return; const o = new THREE.Mesh(this.keep(g.build()), m); o.position.set(-p.at[0], -p.at[1], -p.at[2]); o.renderOrder = order; pivot.add(o); meshes.push([o, w]); }; pivot.position.set(...p.at); add(shell, 'shell', this.skin.shell.material as THREE.Material); add(glass, 'glass', this.skin.glass.material as THREE.Material, 5); add(lights, 'lamps', this.skin.lamps.material as THREE.Material, 4); add(trim, 'trim', this.cool); this.root.add(pivot); return { p, pivot, k: 0, meshes }; });
    return this.leaves;
  }
  private inside() {
    if (this.mech) return this.mech; const raw = this.kind === 'scooter' ? null : this.body(), m = (this.mech = raw ? buildMech(this.build, raw) : buildScooterMech(this.build, this.dims)); this.key = mechKey(this.build); if (this.leaves) this.raw = null;
    const merge = (l: Group[]) => { const g = new Geo(); for (const n of l) g.append(m.g[n]); return g.idx.length ? new THREE.Mesh(g.build(), this.cool) : null; }; this.front = merge(FRONT); this.rear = merge(REAR); for (const o of [this.front, this.rear]) if (o) { o.visible = false; this.root.add(o); }
    return m;
  }
  /** Splits the works into single groups, needed only while looking through the car. */
  private groups() {
    if (this.solo.size) return; const m = this.inside(), one = new Map<string, THREE.BufferGeometry>(), geo = (n: string) => { let g = one.get(n); if (!g) { const q = new Geo(); stamp(q, n, { look: { accent: { hex: '#c9ccd4', gloss: 0.9 } } }); one.set(n, (g = q.build())); } return g; };
    for (const [n, g] of Object.entries(m.g) as [Group, Geo][]) if (g.idx.length && n !== 'walls' && n !== 'trim') { const o = new THREE.Mesh(g.build(), this.cool); this.solo.set(n, o); this.root.add(o); }
    this.moving = m.moving.map((q) => { const o = new THREE.Mesh(geo(q.part), this.hot); o.matrixAutoUpdate = false; this.root.add(o); return o; }); this.spin = m.spin.map((q) => { const o = new THREE.Mesh(geo(q.part), this.cool); o.matrixAutoUpdate = false; this.root.add(o); return o; }); void part;
  }
  /** Where the camera should look for the current focus. */
  spotlight(groups: Group[]) { const m = this.inside(), l = groups.map((g) => m.at[g]).filter((x) => !!x); if (!l.length) return null; const c = l.reduce((a, q) => { q.c.forEach((v, i) => (a[i] += v / l.length)); return a; }, [0, 0, 0]); return { c, r: Math.max(...l.map((q) => q.r + Math.hypot(q.c[0] - c[0], q.c[1] - c[1], q.c[2] - c[2]))) }; }

  /** Puts the uncut body back. */
  private whole() { if (!this.swapped) return; this.swapped = false; const s = this.skin; for (const [m, g] of this.uncut) m.geometry = g; this.uncut = []; void s; }
  private uncut: [THREE.Mesh, THREE.BufferGeometry][] = [];
  private cut() { if (this.swapped) return; this.swapped = true; const s = this.skin, b = this.base!; for (const n of ['shell', 'glass', 'lamps', 'interior'] as const) { const m = s[n], g = b[n]; if (m && g) { this.uncut.push([m, m.geometry]); m.geometry = g; } } }

  update(dt: number, rpm: number) {
    const spec = CARS[this.build.car], can = hasParts() ? panelsOf(spec) : 0, want = this.xray ? 0 : this.want & can; this.t += dt;
    if (want || this.open) {
      const L = this.carved(); let any = false, hood = false, boot = false; for (const l of L) { const on = want & l.p.bit ? 1 : 0, rate = dt / 0.75; const next = l.k + Math.sign(on - l.k) * Math.min(rate, Math.abs(on - l.k)); l.k = on ? next : next; if (l.k > 0) any = true; const d = l.p.delay ?? 0, u = Math.min(1, Math.max(0, (l.k - d * 0.5) / (1 - d * 0.5))), e = u * u * (3 - 2 * u) + Math.sin(u * Math.PI) * 0.03; l.pivot.rotation.set(l.p.axis === 'x' ? l.p.angle * e : 0, l.p.axis === 'y' ? l.p.angle * e : 0, 0); if (l.p.slide) { const [sx, , sz] = l.p.slide, a = Math.min(1, u * 5); l.pivot.position.set(l.p.at[0] + sx * a, l.p.at[1], l.p.at[2] + sz * Math.max(0, (e - 0.1) / 0.9)); } if (l.k > 0) { if (l.p.bit === PANEL.HOOD) hood = true; if (l.p.bit === PANEL.BOOT) boot = true; if (l.p.slide && this.kind === 'van') boot = true; } }
      if (any) { this.cut(); if (hood || boot) this.inside(); } else this.whole();
      const bus = this.kind === 'bus'; if (this.front) this.front.visible = any && (bus ? boot : hood); if (this.rear) this.rear.visible = any && boot;
      if (this.front?.visible && this.mech?.spin.length) { const q = this.mech.spin[0]; if (!this.fan && q.part === 'fan') { const g = new Geo(); stamp(g, 'fan'); this.fan = new THREE.Mesh(this.keep(g.build()), this.cool); this.fan.matrixAutoUpdate = false; this.root.add(this.fan); } if (this.fan) { this.turn += dt * Math.min(40, rpm * 0.02); this.fan.matrix.copy(q.m).multiply(ROT.makeRotationZ(this.turn)); } } if (this.fan) this.fan.visible = !!this.front?.visible;
      for (const l of L) l.pivot.visible = any;
    } else if (this.leaves) { for (const l of this.leaves) l.pivot.visible = false; if (this.front) this.front.visible = false; if (this.rear) this.rear.visible = false; if (this.fan) this.fan.visible = false; }
    // --- X-ray: a bright line runs from the nose to the tail and leaves glass behind it ---------------------------------------
    const go = this.xray && hasParts() && !this.open ? 1 : 0, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.k += Math.sign(go - this.k) * Math.min(calm ? 1 : dt / 0.8, Math.abs(go - this.k));
    const on = this.k > 0; if (on) this.groups(); if (on !== this.solid.length > 0) this.dress(on);
    if (on) {
      const D = this.dims, z = D.z1 + 0.35 - (D.z1 - D.z0 + 0.7) * this.k, full = this.k >= 1; this.hull.uniforms.uFrom.value = full ? -99 : z; for (const { mat } of this.solid) { const u = (mat as THREE.ShaderMaterial).uniforms; if (u.uClip) u.uClip.value = z; } for (const { mesh } of this.solid) mesh.visible = !full; this.skin.lamps.visible = this.k < 0.35;
      const f = this.focus, pulse = 0.5 + 0.5 * Math.sin(this.t * 3.2); this.hot.uniforms.uGlow.value = 0.22 + 0.3 * pulse; this.hot.uniforms.uTint.value.setRGB(1.35, 1.15, 0.9); this.cool.uniforms.uTint.value.setScalar(f.length ? 0.3 : 0.85); this.turn += dt * Math.max(2.4, Math.min(26, rpm * 0.0045)); this.block.uniforms.uK.value = 1.1 + 0.4 * pulse;
      const eng = f.includes('engine'); for (const [n, o] of this.solo) { o.visible = o.geometry.boundingSphere!.center.z > z - 1.2 || full; o.material = n === 'engine' && eng ? this.block : f.includes(n) ? this.hot : this.cool; }
      if (this.mech) { this.mech.moving.forEach((q, i) => { const o = this.moving[i]; o.visible = eng && this.k > 0.4; if (o.visible) crankPose(q, this.turn, o.matrix); }); this.mech.spin.forEach((q, i) => { const o = this.spin[i]; o.visible = this.k > 0.4; o.material = f.includes(q.group) ? this.hot : this.cool; o.matrix.copy(q.m).multiply(ROT.makeRotationZ(this.turn * q.rate * 0.1)); }); }
    } else this.cool.uniforms.uTint.value.setScalar(1);
    this.root.visible = on || this.open;
  }
  /** Dresses the body in glass, keeping the solid one underneath until the sweep has passed. */
  private dress(on: boolean) {
    if (!on) { for (const { mesh, mat } of this.solid) { mesh.visible = true; const u = (mat as THREE.ShaderMaterial).uniforms; if (u.uClip) u.uClip.value = 99; } this.solid = []; this.skin.lamps.visible = true; for (const o of this.ghosts) o.removeFromParent(); this.ghosts = []; for (const o of [...this.solo.values(), ...this.moving, ...this.spin]) o.visible = false; return; }
    const s = this.skin; for (const m of [s.shell, s.glass, s.interior, s.steering]) if (m) this.solid.push({ mesh: m, mat: m.material as THREE.Material }); for (const m of [s.shell]) { const g = new THREE.Mesh(m.geometry, this.hull); g.renderOrder = 6; if (this.kind === 'scooter' && s.steering) { const h = new THREE.Mesh(s.steering.geometry, this.hull); h.position.copy(s.steering.position); h.rotation.copy(s.steering.rotation); this.root.add(h); this.ghosts.push(h); } this.root.add(g); this.ghosts.push(g); }
  }
  private ghosts: THREE.Mesh[] = [];
  private dropPanels() { for (const l of this.leaves ?? []) l.pivot.removeFromParent(); this.leaves = null; this.base = null; if (this.solid.length) this.dress(false); this.fan?.removeFromParent(); this.fan = null; for (const g of this.geos) g.dispose(); this.geos = []; }
  private dropMech() { const all = [this.front, this.rear, ...this.solo.values(), ...this.moving, ...this.spin]; for (const o of all) if (o) { o.removeFromParent(); o.geometry.dispose(); } this.front = this.rear = null; this.solo.clear(); this.moving = []; this.spin = []; this.mech = null; }
  dispose() { this.whole(); this.dropPanels(); this.dropMech(); for (const m of [this.cool, this.hot, this.hull, this.block, this.wheel]) m.dispose(); this.root.removeFromParent(); }
}
const ROT = new THREE.Matrix4();
