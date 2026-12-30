import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { FLAG } from '@shared/protocol.ts';
import { clamp } from '@shared/math.ts';
import { litMaterial, LightRig } from '../render/lit.ts';
import type { Glows } from '../render/glow.ts';
import { buildBody, steeringWheel, type BodyDims } from './body.ts';
import { buildBoxy } from './boxy.ts';
import { paintBoxy } from './boxskin.ts';
import { ARMS, buildScooter, buildScooterWheel, paintScooter, SCOOT, type ScooterParts } from './scooter.ts';
import { paintSkin, type Skin } from './skin.ts';
import { buildCaliper, buildWheel } from './wheel.ts';
import type { Group } from './mech.ts';
import { at, hasParts, stamp } from './parts.ts';
import { Works } from './Works.ts';
import { Geo } from '../render/geo.ts';

/** What the renderer needs to know about a car this frame, whether it is ours or somebody else's. */
export interface CarFrame { steer: number; rpm: number; speed: number; flags: number; comp: ArrayLike<number>; omega: ArrayLike<number>; dt: number; wet?: boolean; backfire?: number; /** Its colour. */ fire?: readonly number[]; /** Sideways lean in radians, scooters only: positive leans left. */ lean?: number; /** 0..1: how hard a raging engine shakes the body. */ shake?: number }

/** Gloss, metal and flake of each paint finish, in the order of the garage list. */
const FINISH = [[0.95, 0, 0], [0.9, 0.55, 0], [0.16, 0, 0], [0.95, 0.35, 0], [0.97, 0.8, 1]];
const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const decal = (frag: string, additive: boolean) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  uniforms: { uC: { value: new THREE.Color() }, uK: { value: 1 } }, vertexShader: 'varying vec2 p; void main(){ p = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: `varying vec2 p; uniform vec3 uC; uniform float uK; void main(){ ${frag} }`,
});
const SHADOW = decal('float d = length(max(abs(p)-vec2(0.45,0.7),0.0)/vec2(0.55,0.3)); gl_FragColor = vec4(0.0,0.0,0.012, 0.8*smoothstep(1.0,0.0,d)*uK);', false);
const wheelGeo = new Map<string, { g: THREE.BufferGeometry; n: number }>();
let steerGeo: THREE.BufferGeometry | null = null, caliperGeo: THREE.BufferGeometry | null = null, plainCaliper: THREE.BufferGeometry | null = null;

export class CarView {
  group = new THREE.Group(); chassis = new THREE.Group(); dims!: BodyDims; build!: VehicleBuild; rig = new LightRig();
  wheels: THREE.Mesh[] = []; spin = [0, 0, 0, 0]; lod: 0 | 1 | 2 = 0; steering: THREE.Mesh | null = null;
  headOn = true; hideGlassInside = false;
  private skin: Skin | null = null; private shell!: THREE.Mesh; private glass!: THREE.Mesh; private lamps!: THREE.Mesh; private interior: THREE.Mesh | null = null;
  private lampMat: THREE.ShaderMaterial; private glow: THREE.Mesh; private beam: THREE.Mesh; private shadow: THREE.Mesh; private wheelKeys: string[] = []; private owned: { dispose(): void }[] = [];
  private bodies = new Map<number, ReturnType<typeof buildBody>>(); private bodyKey = ''; private plate = ''; private wheelMat: THREE.ShaderMaterial | null = null;
  private hy = 0; private shook = false; private shakeT = 0;
  private glowCol = new THREE.Color(); private headCol = new THREE.Color(); private brakeK = 0;

  /** Built the first time something opens or the x-ray comes on. */
  private works: Works | null = null; private panels = 0; private seeThrough = false; private focus: Group[] = [];
  private calipers: THREE.Mesh[] = []; private arms: THREE.Mesh[] = [];
  /** `res` 2 paints a sharper skin, used for the car you look at most: your own. */
  constructor(build: VehicleBuild, plate: string, private res: 1 | 2 = 1) {
    this.lampMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, uniforms: { uM: { value: null }, uH: { value: new THREE.Color() }, uT: { value: 0.5 } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D uM; uniform vec3 uH; uniform float uT; void main(){ vec3 m = texture2D(uM, v).rgb; gl_FragColor = vec4(uH*m.r + vec3(1.0,0.05,0.07)*m.g*uT + vec3(1.0,0.5,0.08)*m.b*1.5, 1.0); }' });
    this.shadow = new THREE.Mesh(quad, SHADOW); this.shadow.renderOrder = 1; this.shadow.position.y = 0.035;
    this.glow = new THREE.Mesh(quad, decal('float d = length(p); float ring = smoothstep(1.0,0.35,d); gl_FragColor = vec4(uC*uK*ring*ring, 1.0);', true)); this.glow.renderOrder = 2; this.glow.position.y = 0.04;
    this.beam = new THREE.Mesh(quad, decal('float y = p.y*0.5+0.5; float w = mix(0.95,0.32,y); float l = exp(-pow((abs(p.x)-0.22*(1.0-y*0.4))/w*1.9,2.0)); float a = smoothstep(0.0,0.16,1.0-y)*pow(max(y,0.0),1.4); gl_FragColor = vec4(uC*uK*l*a, 1.0);', true)); this.beam.renderOrder = 2;
    this.group.add(this.chassis, this.shadow, this.glow, this.beam); this.setBuild(build, plate);
  }
  get spec() { return CARS[this.build.car]; }
  get scooter() { return this.spec.kind === 'scooter'; }

  setBuild(b: VehicleBuild, plate = this.plate) {
    const v = b.v, old = this.build; this.build = b;
    const key = [b.car, v.frontBumper, v.rearBumper, v.skirts, v.widebody, v.spoiler, v.hood, v.roof, v.mirrors, v.exhaust, v.badge, v.headlights, v.taillights, v.twoTone === 2, v.susp >= 2].join();
    const rebody = key !== this.bodyKey, reskin = rebody || plate !== this.plate || !old || JSON.stringify([old.vinyls, v2(old)]) !== JSON.stringify([b.vinyls, v2(b)]);
    this.bodyKey = key; this.plate = plate;
    if (reskin) { this.skin?.map.dispose(); this.skin?.mask.dispose(); const k = CARS[b.car].kind; this.skin = k === 'car' ? paintSkin(b, plate, this.res) : k === 'scooter' ? paintScooter(b, this.res) : paintBoxy(b, plate, this.res); }
    if (rebody) { this.works?.dispose(); this.works = null; this.freeBodies(); }
    if (reskin || rebody || !old) this.mount();
    const [gl, met, flake] = FINISH[v.finish], pearl = v.finish === 3 ? new THREE.Color(v.pearl) : new THREE.Color(0);
    const u = (this.shell.material as THREE.ShaderMaterial).uniforms; u.uGloss.value = gl; u.uMetal.value = met; u.uFlake.value = flake; u.uPearl.value = pearl;
    if (this.interior) (this.interior.material as THREE.ShaderMaterial).uniforms.uGlow.value = 0.3; this.mountWheels();
    this.works?.refit(b, rebody ? this.skinParts() : null, this.dims);
    this.glowCol.set(v.glowColor); this.headCol.set(v.headColor); (this.glow.material as THREE.ShaderMaterial).uniforms.uC.value = this.glowCol; (this.beam.material as THREE.ShaderMaterial).uniforms.uC.value = this.headCol; this.glow.visible = v.underglow;
    const s = this.spec; this.shadow.scale.set(s.width * 1.5, 1, s.length * 1.18); this.glow.scale.set(s.width * 2.5, 1, s.length * 1.5); const bk = s.kind === 'scooter' ? 0.55 : 1; this.beam.scale.set(7.5 * bk, 1, 15 * bk); this.beam.position.set(0, 0.045, this.dims.z1 + 7.3 * bk); this.beam.rotation.y = Math.PI;
    const hy = (this.hy = (v.heightF + v.heightR) / 2); this.chassis.position.y = hy; this.chassis.rotation.z = 0; this.chassis.rotation.x = -(v.heightF - v.heightR) / s.wheelbase;
  }
  private skinParts() { return { shell: this.shell, glass: this.glass, lamps: this.lamps, interior: this.interior, steering: this.steering }; }
  private inner() { if (!this.works) { this.works = new Works(this.build, this.rig, this.skinParts(), this.dims); this.chassis.add(this.works.root); this.works.want = this.panels; this.works.xray = this.seeThrough; this.works.focus = this.focus; } return this.works; }
  /** Opens or closes doors, bonnet and boot: PANEL bits. */
  setPanels(bits: number) { if (bits === this.panels) return; this.panels = bits; if (bits && this.lod === 0) this.inner(); if (this.works) this.works.want = bits; }
  /** Looks through the bodywork, with some of the works lit up. */
  setXray(on: boolean, focus: Group[] = []) { this.focus = focus; if (on !== this.seeThrough) { this.seeThrough = on; if (on && this.lod === 0) this.inner(); } if (this.works) { this.works.xray = on; this.works.focus = focus; } }
  spotlight(g: Group[]) { return this.lod === 0 && hasParts() ? this.inner().spotlight(g) : null; }
  get works0() { return this.works; }
  private body() { let b = this.bodies.get(this.lod); if (!b) this.bodies.set(this.lod, (b = CARS[this.build.car].kind === 'car' ? buildBody(this.build, this.lod) : this.scooter ? buildScooter(this.build, this.lod) : buildBoxy(this.build, this.lod))); return b; }
  private mount() {
    this.works?.dispose(); this.works = null; for (const o of this.owned) o.dispose(); this.owned = []; this.chassis.clear(); this.steering = null;
    this.arms = []; const b = this.body(), D = THREE.DoubleSide, sc = (b as { scoot?: ScooterParts }).scoot; this.dims = b.dims;
    const sm = litMaterial(this.rig, { map: this.skin!.map, side: D }), gm = litMaterial(this.rig, { gloss: 1, opacity: this.lod ? 0.94 : 0.74, side: D }); gm.depthWrite = false; this.lampMat.uniforms.uM.value = this.skin!.mask;
    this.shell = new THREE.Mesh(b.shell, sm); this.glass = new THREE.Mesh(b.glass, gm); this.lamps = new THREE.Mesh(b.lights, this.lampMat); this.glass.renderOrder = 5; this.lamps.renderOrder = 4; this.owned.push(sm, gm);
    this.chassis.add(this.shell, this.glass, this.lamps); this.interior = null;
    if (b.interior) {
      const im = litMaterial(this.rig, { gloss: 0.4, side: D }); this.owned.push(im); this.interior = new THREE.Mesh(b.interior, im); steerGeo ??= steeringWheel(); this.steering = new THREE.Mesh(steerGeo, im);
      const h = this.dims.helm; if (h) { this.steering.position.set(...h.at); this.steering.scale.setScalar(h.size); } else this.steering.position.set(0.35, this.dims.driver[1] - 0.26, this.dims.driver[2] + 0.5); this.steering.rotation.order = 'YXZ'; this.steering.rotation.x = h ? h.tilt : 0.36; this.chassis.add(this.interior, this.steering);
    }
    if (sc) { // column, bars and front arm turn together about the raked steering axis
      const s = (this.steering = new THREE.Mesh(sc.steer, sm)), lamp = new THREE.Mesh(sc.steerLights, this.lampMat); lamp.renderOrder = 4; s.position.set(0, this.spec.wheelRadius, this.dims.axF); s.rotation.set(-SCOOT.tilt, 0, 0, 'XYZ'); s.add(lamp); this.chassis.add(s);
      const f = new THREE.Mesh(sc.armF, sm), r = new THREE.Mesh(sc.armR, sm); f.position.set(0, ARMS.front.y, ARMS.front.z); r.position.set(0, ARMS.rear.y, ARMS.rear.z); s.add(f); this.chassis.add(r); this.arms = [f, r];
    }
    for (const w of this.wheels) this.group.remove(w); this.wheels = []; this.wheelKeys = [];
  }
  private mountWheels() {
    const v = this.build.v, s = this.spec, sc = this.scooter; this.wheelMat ??= litMaterial(this.rig, { gloss: 1, metal: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
      const f = i < 2, spec = { design: f ? v.rimF : v.rimR, R: s.wheelRadius, rim: Math.min(s.wheelRadius - 0.038, ((f ? v.sizeF : v.sizeR) * 0.0254) / 2 + 0.018), width: (f ? v.tyreWF : v.tyreWR) / 1000, dish: f ? v.dishF : v.dishR, stretch: v.profile, color: v.rimColor, lip: v.lipColor, brake: v.brakes };
      const k = sc ? `scoot${f}${v.rimColor}${this.lod}` : JSON.stringify(spec) + this.lod; if (this.wheelKeys[i] === k) continue; const prev = this.wheelKeys[i]; this.wheelKeys[i] = k;
      let e = wheelGeo.get(k); if (!e) wheelGeo.set(k, (e = { g: sc ? buildScooterWheel(v.rimColor, !f, this.lod) : buildWheel(spec, this.lod), n: 0 })); e.n++;
      if (this.wheels[i]) this.wheels[i].geometry = e.g; else { const m = new THREE.Mesh(e.g, this.wheelMat); m.rotation.order = 'ZYX'; this.wheels[i] = m; this.group.add(m); }
      if (prev) release(prev);
      const cg = s.id === 'arany' && v.brakes === 0 ? (plainCaliper ??= buildCaliper('#8b9099')) : (caliperGeo ??= buildCaliper()), fineC = this.lod === 0 && hasParts() ? caliper(v.brakes) : cg; if (this.calipers[i]) this.calipers[i].geometry = fineC;
      if (!this.calipers[i]) { const m = new THREE.Mesh(fineC, this.wheelMat); m.rotation.order = 'ZYX'; this.calipers[i] = m; this.group.add(m); }
    }
  }
  setLod(l: 0 | 1 | 2) { if (l === this.lod) return; const keys = this.wheelKeys; this.lod = l; this.mount(); keys.forEach(release); this.mountWheels(); const b = this.build; this.build = b; this.refreshUniforms(); }
  private refreshUniforms() { const v = this.build.v, u = (this.shell.material as THREE.ShaderMaterial).uniforms; [u.uGloss.value, u.uMetal.value, u.uFlake.value] = FINISH[v.finish]; u.uPearl.value = v.finish === 3 ? new THREE.Color(v.pearl) : new THREE.Color(0); }
  /** First person hides the outer glass so the view stays clean. */
  setInside(on: boolean) { this.glass.visible = !on; }

  update(f: CarFrame, glows: Glows | null) {
    const v = this.build.v, s = this.spec, fl = f.flags, D = this.dims, sc = this.scooter;
    if (!sc) for (let i = 0; i < 4; i++) {
      const front = i < 2, sd = i % 2 === 0 ? 1 : -1, w = this.wheels[i], width = (front ? v.tyreWF : v.tyreWR) / 1000, cam = ((front ? v.camberF : v.camberR) * Math.PI) / 180;
      const x = s.width / 2 - width / 2 - 0.012 + (front ? v.offsetF : v.offsetR) + [0, 0.02, 0.045][v.widebody];
      w.position.set(sd * x, s.wheelRadius + clamp(f.comp[i], -0.1, 0.1) - Math.abs(Math.sin(cam)) * width * 0.25, ((front ? 1 : -1) * s.wheelbase) / 2);
      this.spin[i] = (this.spin[i] + f.omega[i] * f.dt) % 6.28318; w.rotation.set(sd > 0 ? this.spin[i] : -this.spin[i], (front ? f.steer : 0) + (sd > 0 ? 0 : Math.PI), -cam * sd);
      // Calipers follow the hub but do not spin.
      const c = this.calipers[i]; w.visible = true; c.visible = this.lod === 0; if (c.visible) { c.position.copy(w.position); c.rotation.set(front === sd > 0 ? Math.PI : 0, w.rotation.y, w.rotation.z); const ri = Math.min(s.wheelRadius - 0.038, ((front ? v.sizeF : v.sizeR) * 0.0254) / 2 + 0.018), dp = 0.012 + (front ? v.dishF : v.dishR) * Math.min(0.135, width * 0.55); c.scale.set(1, ri, ri); c.translateX(width / 2 - dp - 0.066); }
    }
    if (this.works || ((this.panels || this.seeThrough) && this.lod === 0)) { const W = this.inner(); W.update(f.dt, f.rpm); const D2 = this.dims, clear = W.k > 0; for (let i = 0; i < 4; i++) { const w = this.wheels[i], gone = clear && D2.z1 + 0.35 - (D2.z1 - D2.z0 + 0.7) * W.k < w.position.z + 0.3; w.material = gone ? W.wheel : this.wheelMat!; w.renderOrder = gone ? 6 : 0; if (gone) this.calipers[i].visible = false; } }
    const q = f.shake ?? 0; if (!sc && (q > 0 || this.shook)) { this.shook = q > 0; const t = (this.shakeT += f.dt * 60), c = this.chassis; c.position.y = this.hy + q * 0.009 * Math.sin(t * 1.9); c.rotation.z = q * (0.016 * Math.sin(t * 0.43) + 0.008 * Math.sin(t * 1.37)); c.rotation.x = -(v.heightF - v.heightR) / s.wheelbase + q * 0.004 * Math.sin(t * 1.13); }
    if (sc) this.ride(f); else if (this.steering) this.steering.rotation.z = f.steer * (s.kind === 'bus' ? -7 : -4.2);
    const on = this.headOn && !(fl & FLAG.LIGHTS), brake = (fl & (FLAG.BRAKE | FLAG.HAND)) !== 0; this.brakeK += ((brake ? 1 : 0) - this.brakeK) * Math.min(1, f.dt * 18);
    const hk = on ? 1 - q * 0.45 * Math.random() : 0.04; (this.lampMat.uniforms.uH.value as THREE.Color).copy(this.headCol).multiplyScalar(hk * 2.4); this.lampMat.uniforms.uT.value = (on ? 0.55 : 0.05) + this.brakeK * 1.9;
    (this.beam.material as THREE.ShaderMaterial).uniforms.uK.value = on ? 0.42 : 0; this.beam.visible = on && this.lod < 2; (this.glow.material as THREE.ShaderMaterial).uniforms.uK.value = 0.95 + 0.05 * Math.sin(f.rpm * 0.01);
    if (this.interior) (this.interior.material as THREE.ShaderMaterial).uniforms.uTint.value.set(v.interior ? v.interiorColor : '#ffffff').multiplyScalar(v.interior ? 5 : 1);
    if (!glows) return;
    const m = this.chassis.matrixWorld, h = this.headCol, sz = sc ? 0.6 : 1, wet = f.wet !== false ? 1 : 0;
    if (on) for (const p of D.heads) glows.add(m, p, 0.55 * sz, h.r * 0.9, h.g * 0.9, h.b * 0.9, wet, 1);
    const t = (on ? 0.3 : 0) + this.brakeK * 0.9; if (t > 0.05) for (const p of D.tails) glows.add(m, p, (0.34 + this.brakeK * 0.2) * sz, t, t * 0.04, t * 0.06, wet, -1);
    if (f.backfire) for (const p of D.exhausts) { const c = f.fire ?? [2.6, 1.1, 0.35], q = 0.36 * f.backfire; glows.add(m, p, 0.8 * f.backfire, c[0] * q, c[1] * q, c[2] * q, wet, 0); }
  }
  /** Scooter: two wheels on the centre line, bars that turn, arms that follow the hubs, everything leaning about the tyre contact. */
  private ride(f: CarFrame) {
    const s = this.spec, R = s.wheelRadius, L = f.lean ?? 0, sn = Math.sin(L), cs = Math.cos(L), hy = (this.build.v.heightF + this.build.v.heightR) / 2; this.chassis.rotation.z = -L; this.chassis.position.set(0, hy, 0); this.steering!.rotation.y = f.steer;
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i]; this.calipers[i].visible = false; w.visible = i % 2 === 0; if (i % 2) continue; const k = i / 2, up = clamp((f.comp[i] + f.comp[i + 1]) / 2, -0.05, 0.05); this.spin[i] = (this.spin[i] + ((f.omega[i] + f.omega[i + 1]) / 2) * f.dt) % 6.28318;
      w.position.set((R + up) * sn, (R + up) * cs, k ? this.dims.axR : this.dims.axF); w.rotation.set(this.spin[i], k ? 0 : f.steer * Math.cos(SCOOT.tilt), -L - (k ? 0 : Math.sin(f.steer) * Math.sin(SCOOT.tilt) * -1), 'ZYX'); this.arms[k].rotation.x = (k ? 1 : -1) * Math.asin(clamp(up / 0.155, -0.5, 0.5));
    }
  }
  private freeBodies() { for (const x of this.bodies.values()) { for (const g of [x.shell, x.glass, x.lights, x.interior, ...Object.values((x as { scoot?: ScooterParts }).scoot ?? {})]) g?.dispose(); } this.bodies.clear(); }
  dispose() { this.works?.dispose(); for (const o of this.owned) o.dispose(); this.freeBodies(); this.wheelKeys.forEach(release); this.skin?.map.dispose(); this.skin?.mask.dispose(); this.lampMat.dispose(); this.wheelMat?.dispose(); (this.glow.material as THREE.Material).dispose(); (this.beam.material as THREE.Material).dispose(); this.group.removeFromParent(); }
}
const caliperGeos: THREE.BufferGeometry[] = [];
/** Caliper of a brake level for a rim of radius 1, in the same place as the simple one. */
const caliper = (l: number) => (caliperGeos[l] ??= stamp(new Geo(), `caliper_${l}`, { m: at(0.02, 0, 0, 0, 0, 0, [1, 0.9, 0.9]) }).build());
function release(k: string) { const e = wheelGeo.get(k); if (e && --e.n <= 0) { e.g.dispose(); wheelGeo.delete(k); } }
/** The subset of values that change the painted texture. */
const v2 = (b: VehicleBuild) => { const v = b.v; return [v.paint, v.paint2, v.twoTone, v.finish, v.headlights, v.taillights, v.neon, v.neonColor, v.frontBumper, v.rearBumper, v.hood, v.widebody, v.skirts, v.livery]; };
