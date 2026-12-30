import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { showBuild, tune, turboed, sanitizeBuild, type FieldKey, type VehicleBuild } from '@shared/build.ts';
import { CAR_IDS, CARS, type CarId } from '@shared/cars.ts';
import { EMOTES, sanitizeCharacter, type Character } from '@shared/character.ts';
import { clamp, lerp, wrapAngle } from '@shared/math.ts';
import { blankRemote, FLAG, flagsOf, levelFor, repForLevel } from '@shared/protocol.ts';
import { BTN, DT, NO_INPUT, type Input } from '@shared/sim/input.ts';
import { doorAt, DriftScorer, ENTER_RANGE, P, PARKED } from '@shared/sim/player.ts';
import { S } from '@shared/sim/vehicle.ts';
import { garageSpots, spawns, zoneAt } from '@shared/world/layout.ts';
import { AudioSystem, CarSound } from '../audio/AudioSystem.ts';
import { TRACKS } from '../audio/music.ts';
import { CarView } from '../car/CarView.ts';
import { loadParts } from '../car/parts.ts';
import partsUrl from '../car/parts.bin?url';
import { panelsOf } from '../car/panels.ts';
import { focusOf, hasXray } from '../car/Works.ts';
import { Flames } from '../fx/Flames.ts';
import { Particles, SkidMarks } from '../fx/Particles.ts';
import { api, HttpError, offlineProfile, SERVER, storeOffline } from '../net/api.ts';
import { Predictor } from '../net/predictor.ts';
import { Session, type NetPlayer } from '../net/session.ts';
import { Glows } from '../render/glow.ts';
import { globalTime, NIGHT } from '../render/lit.ts';
import { Pipeline } from '../render/pipeline.ts';
import { keyName, PRESETS, tierOf, useSettings, type Action, type Tier } from '../state/settings.ts';
import { app, useApp, type Profile, type Screen } from '../state/store.ts';
import type { HeadBeam } from '../world/World.ts';
import { World } from '../world/World.ts';
import { Actor, type FxContext } from './Actor.ts';
import { CameraRig, CrashCam, OrbitCam, type CamTarget, type Probe } from './cameras.ts';
import { Controls } from './controls.ts';
import { Hud } from './hud.ts';
import { fitView, partView, VIEWS, viewsOf } from './views.ts';

/** Where menus happen: the lowest level of the real underground garage, not a separate room. */
const SHOW = { x: -211.5, y: -8.8, z: 134.5 };
const SHOWROOM: Screen[] = ['title', 'menu', 'garage', 'tune', 'driver', 'settings', 'credits', 'account', 'rooms'];
const frameTimes = new Float32Array(120);

export class Game {
  renderer: THREE.WebGLRenderer; pipe: Pipeline; scene = new THREE.Scene(); world = new World(); glows = new Glows(); particles = new Particles(); flames = new Flames(); skids = new SkidMarks(); audio = new AudioSystem(); controls: Controls; rig: CameraRig; orbit = new OrbitCam(); crashCam = new CrashCam(); private speeds = new Float32Array(8); private ways = Array.from({ length: 8 }, () => ({ x: 0, z: 1 })); private tick = 0; private cineWait = 0; private spin = 0; hud = new Hud();
  pred!: Predictor; session: Session | null = null; own!: Actor; actors = new Map<string, Actor>(); private flank: CarView[] = []; private byId = new Map<number, string>(); private state = blankRemote(); private score = new DriftScorer(); private acc = 0; private last = 0; private time = 0; private saveT = 0; private pendingBuild: VehicleBuild | null = null; private voiceT = 0; private zoneT = 0; private zone = 'BELVÁROS'; private prompt = { text: '', key: '' }; private lastSpeed = 0; private shotNext = false; private lookT = 0; private pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; /** Engine speed in the garage, where no physics runs. */ showRpm = 900; private showCut = 0; revHeld = false; private blipT = 0; private govT = 0; private govN = 0; private govSum = 0; private govScale = 1; private wasPos = new THREE.Vector3();
  perf = { fps: 0, frame: 0, worst: 0, sim: 0, cpu: 0, n: 0 }; private synced = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); this.pipe = new Pipeline(this.renderer); this.controls = new Controls(canvas); this.rig = new CameraRig(innerWidth / innerHeight); this.scene.add(this.world.group, this.glows.group, this.particles.group, this.flames.mesh, this.skids.mesh); this.glows.group.traverse((o) => { if (o !== this.glows.group && (o as THREE.Mesh).renderOrder === 3) o.layers.set(1); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); app().set({ fatal: 'The graphics driver reset. Reload the page to get back in.' }); });
    addEventListener('resize', () => this.applyQuality()); document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); this.controls.clear(); if (document.hidden) { this.pred?.step(PARKED); this.session?.pump(performance.now() / 1000 + 1); } this.last = 0; });
    this.controls.onAction = (a) => this.action(a); this.controls.onFirst = () => { void this.audio.start().then(() => app().set({ audioNote: this.audio.failed })); this.audio.setVolumes(useSettings.getState().vol); };
    useSettings.subscribe((s, p) => { this.audio.setVolumes(s.vol); if (s.track !== p.track) void this.audio.playMusic(s.track - 1); if (['quality', 'auto', 'resolution', 'mirror', 'bloom', 'ghost', 'crt'].some((k) => (s as any)[k] !== (p as any)[k])) { this.govScale = 1; this.applyQuality(); } }); useApp.subscribe((s, p) => { if (s.screen !== p.screen) this.enter(s.screen, p.screen); });
  }

  // --- Boot ------------------------------------------------------------------------------------
  async boot() {
    const step = async (k: number, label: string) => { app().set({ load: { k, label } }); await new Promise((r) => setTimeout(r, 16)); }; await step(0.02, 'WARMING UP THE ENGINE'); const parts = loadParts(partsUrl).catch((e) => console.error('The detailed parts did not load, plain ones are used instead.', e)); await RAPIER.init(); await this.world.build(this.renderer, step); await step(0.9, 'CHECKING WHO IS OUT TONIGHT');
    await parts; const prof = await this.loadProfile(); app().set({ profile: prof }); const b = prof.garage[prof.user.car]; this.pred = new Predictor(tune(b)); const sp = spawns[0]; this.pred.sim.car.place(sp.x, sp.y, sp.z, sp.yaw); this.own = new Actor('me', b, prof.user.look, plate(prof.user.name), this.scene, true); this.actors.set('me', this.own); this.flank = (['suzume', 'falke'] as CarId[]).map((id, i) => { const c = new CarView(showBuild(id === prof.user.car ? 'raijin' : id), 'AH-2003'); c.group.position.set(SHOW.x + (i ? 4.1 : -4.1), SHOW.y, SHOW.z - 1.1); c.group.rotation.y = i ? 0.5 : -0.42; this.scene.add(c.group); return c; });
    await step(0.95, 'TUNING THE PICTURE'); this.orbit.frame(this.framing('title'), true); if (useSettings.getState().quality === 'auto') this.benchmark(); this.applyQuality(); if (useSettings.getState().track > 0) void this.audio.playMusic(useSettings.getState().track - 1); await step(1, 'READY'); app().set({ screen: 'title' }); requestAnimationFrame(this.loop);
  }
  /** Signs in with the stored token, makes a guest account on first visit, or falls back to a local offline profile. */
  async loadProfile(): Promise<Profile> {
    try { let p: Profile | null = null; if (api.token) try { p = await api.call<Profile>('GET', 'me'); } catch (e) { if ((e as HttpError).status !== 401) throw e; api.setToken(''); } p ??= await api.login('guest'); app().set({ net: 'idle' }); return p; } catch { app().set({ net: 'offline' }); return offlineProfile(); }
  }
  /** Renders the showroom at full quality and waits for the GPU, then picks the tier this machine can hold at 60 fps. */
  private benchmark() {
    const px = new Uint8Array(4), gl = this.renderer.getContext(), run = (t: Tier, n: number) => { this.applyQuality(t); const T: number[] = []; for (let i = 0; i < n; i++) { const a = performance.now(); this.tickFrame(0.016); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - a); } return T.sort((a, b) => a - b)[n >> 1]; }; run('high', 3); const h = run('high', 7); let t: Tier = 'high'; if (h > 13) t = run('medium', 7) > 13 ? 'low' : 'medium'; useSettings.getState().set({ auto: t }); this.benchMs = h;
  }
  benchMs = 0;
  applyQuality(force?: Tier) {
    const s = useSettings.getState(), q = PRESETS[force ?? tierOf(s)]; this.pipe.configure({ scale: clamp(q.scale * s.resolution * (force ? 1 : this.govScale), 0.3, 1.25), msaa: q.msaa, bloom: q.bloom && s.bloom, mirror: s.mirror === 'preset' ? q.mirror : s.mirror === 'on', ghost: s.ghost, crt: s.crt }, innerWidth, innerHeight); this.world.viewDistance = q.view; this.world.detail = q.detail; if (this.world.foliage) { this.treeFar ??= this.world.foliage.far.value; this.world.foliage.far.value = this.treeFar * q.trees; } this.fog0 ??= NIGHT.fogDensity.value; NIGHT.fogDensity.value = this.fog0 * (q.view < 400 ? 1.3 : 1); this.particles.setQuality(q.particles); this.rig.cam.aspect = innerWidth / innerHeight; this.rig.cam.updateProjectionMatrix();
  }
  private treeFar?: number; private fog0?: number;
  get preset() { return PRESETS[tierOf(useSettings.getState())]; }

  // --- Screens ---------------------------------------------------------------------------------
  go(s: Screen) { app().set({ screen: s }); }
  back() { const a = app(); if (a.screen === 'tune') return this.go(a.inWorld ? 'play' : 'garage'); this.audio.ui('back'); this.go(a.inWorld ? (a.screen === 'pause' || a.screen === 'photo' ? 'play' : 'pause') : 'menu'); }
  inShow(s = app().screen) { const w = app().inWorld; return w ? s === 'garage' || s === 'tune' || s === 'driver' : SHOWROOM.includes(s); }
  private framing(s: Screen): Parameters<OrbitCam['frame']>[0] {
    const f = this.framingCar(s)!, sp = CARS[this.build.car]; if (s === 'driver' || sp.kind === 'car') return f; const bus = sp.kind === 'bus', sc = sp.kind === 'scooter'; return { ...f, x: SHOW.x + (sc ? 0.35 : 0), y: SHOW.y + (bus ? 1.6 : sc ? 0.85 : 0.95), dist: (f.dist ?? 7) * (bus ? 1.75 : sc ? 0.52 : 1.15), fov: bus ? 50 : f.fov };
  }
  private framingCar(s: Screen): Parameters<OrbitCam['frame']>[0] {
    const at = { x: SHOW.x, y: SHOW.y + 0.62, z: SHOW.z }; switch (s) { case 'title': return { ...at, yaw: 0.5, pitch: 0.07, dist: 8.6, fov: 38, y: SHOW.y + 1.05 }; case 'driver': return { x: SHOW.x + 2.05, y: SHOW.y + 1.0, z: SHOW.z + 1.5, yaw: 0.42, pitch: 0.04, dist: 4.5, fov: 36 }; case 'garage': return { ...at, yaw: 0.85, pitch: 0.14, dist: 7.4, fov: 36 }; default: return { ...at, yaw: 0.52, pitch: 0.09, dist: 7.6, fov: 38, y: SHOW.y + 0.85 }; }
  }
  /** Reads where the menus leave the picture free and centres the car there. Every page lays out its own empty `[data-stage]` box, so this follows any window size. */
  private stage(cut = false) {
    const b = document.querySelector('[data-stage]')?.getBoundingClientRect(), W = innerWidth, H = innerHeight, o = this.orbit.off; if (!b || b.width < 40 || b.height < 40) { o.x = o.y = 0; o.zoom = 1; } else { o.x = 1 - (b.left + b.right) / W; o.y = (b.top + b.bottom) / H - 1; o.zoom = clamp(1.05 / Math.min(b.width / H, (b.height / H) * 1.5), 1, 1.9); } if (cut) this.orbit.frame({}, true);
  }
  private stageT = 0;
  /** Holds one of the named angles, or with '' goes back to following whatever is being edited. */
  view(name: string) { app().set({ view: name }); if (name) this.aim(name); else { this.aimed = ''; this.focus(app().tuneTab); } }
  nextView() { const l = viewsOf(this.own.car.spec), n = l[(l.indexOf(app().view) + 1) % l.length]; this.audio.ui('move'); this.view(n); app().note(`Camera: ${n}`); }
  /** Called as the player touches a setting. Does nothing while an angle is held. */
  lookAt(name: string) { if (app().view === '' && name !== this.aimed) this.aim(name); }
  private aimed = '';
  private aim(name: string) { if (!VIEWS[name]) return; const v = fitView(name, this.own.car.spec, this.own.car.dims); this.aimed = name; this.spin = v.spin ?? 0; this.orbit.frame({ x: SHOW.x + (v.x ?? 0), y: SHOW.y + v.y, z: SHOW.z + (v.z ?? 0), yaw: v.yaw, pitch: v.pitch, dist: v.dist, fov: v.fov ?? 36 }); }
  /** Moves the menu camera to suit a tuning tab, or the setting being changed. With the x-ray on it goes to the part itself. */
  focus(group: string, k: FieldKey | '' = '') {
    this.part = k; const car = this.own.car, l = focusOf(k, group), s = this.xrayOn(group) && l.length && group !== 'ANTILAG' ? car.spotlight(l) : null; if (!s) { this.lookAt(partView(k, group)); return; }
    const key = 'x' + l.join(); if (app().view !== '' || this.aimed === key) return; this.aimed = key; this.spin = 0; const D = car.dims, u = (s.c[2] - D.z0) / (D.z1 - D.z0), q = s.c[0] < -0.12 ? -1 : 1; this.orbit.frame({ x: SHOW.x + s.c[0], y: SHOW.y + s.c[1], z: SHOW.z + s.c[2], yaw: q * (u > 0.6 ? 0.8 : u < 0.35 ? 2.4 : 1.35), pitch: 0.24, dist: clamp(s.r * 3.4 + 1.3, 2.1, 9), fov: 36 });
  }
  private part: FieldKey | '' = '';
  private xrayOn(tab = app().tuneTab) { return app().screen === 'tune' && app().xray && hasXray(tab); }
  toggleXray() { app().set({ xray: !app().xray }); this.audio.ui('move'); this.aimed = ''; this.focus(app().tuneTab, this.part); }
  /** Opens a panel, or shuts it. In the world this only works at a standstill. */
  togglePanels(bits: number) { const can = panelsOf(this.own.car.spec) & bits, now = app().open; if (!can) return; app().set({ open: (now & can) === can ? now & ~can : now | can }); }
  /** What the key does: everything from inside or in a menu, on foot only the panel you stand at. */
  private openKey() {
    const o = this.own, D = o.car.dims; if (!o.foot || this.inShow()) { if (!this.inShow() && o.speed > 3) { app().note('Stop first to open the car up'); return; } this.togglePanels(15); return; }
    const p = tv.copy(o.footPos).sub(o.pos).applyQuaternion(qt.copy(o.quat).invert()); if (Math.abs(p.x) > D.w + 2 || p.z > D.z1 + 2 || p.z < D.z0 - 2 || Math.abs(p.y) > 2.5) return; const bus = o.car.spec.kind === 'bus'; this.togglePanels(p.z < D.z0 + 0.5 ? 2 : !bus && p.z > D.z1 - 1 ? 1 : bus ? 12 : p.x > 0 ? 4 : 8);
  }
  private enter(s: Screen, from: Screen) {
    this.controls.blocked = s !== 'play'; this.controls.clear(); if (s !== 'play') this.controls.lock(false); this.revHeld = false; const show = this.inShow(s), was = this.inShow(from); if (show && !(s === 'settings' && was)) this.orbit.frame(this.framing(s), !was); this.spin = 0; this.aimed = ''; if (show) requestAnimationFrame(() => { if (app().screen === s) this.stage(!was); }); else this.orbit.off = { x: 0, y: 0, zoom: 1 }; if (s === 'tune' || s === 'garage') app().set({ view: '' }); if (s === 'tune') this.focus(app().tuneTab); if (s !== 'play') this.endCrash(); if (was && !show) this.rig.reset(); if (s === 'photo') { const p = this.own.foot ? this.own.footPos : this.own.pos; this.orbit.frame({ x: p.x, y: p.y + 0.7, z: p.z, yaw: this.rig.yaw + 0.8, pitch: 0.12, dist: 6, fov: 42 }, true); } if (from === 'tune' || from === 'driver' || from === 'garage') this.flush();
  }
  private action(a: Action) {
    const s = app(), play = s.screen === 'play'; if (a === 'perf') { useSettings.getState().set({ perf: !useSettings.getState().perf }); return; } if (a === 'shot') { this.shotNext = true; return; }
    if (a === 'pause') { if (play) { this.go('pause'); this.audio.ui('back'); } else if (!['loading', 'title', 'menu'].includes(s.screen)) this.back(); return; } if (!play) { if (a === 'camera' && (s.screen === 'tune' || s.screen === 'garage')) { this.nextView(); return; } if (a === 'open' && (s.screen === 'tune' || s.screen === 'garage')) this.openKey(); if (a === 'photo' && s.screen === 'photo') this.go('play'); return; }
    if (a === 'camera' && this.crashCam.on) this.endCrash(); else if (a === 'camera') { this.audio.ui('move'); if (!this.own.foot) s.note(`Camera: ${this.rig.next()}`); } else if (a === 'lights') { this.controls.lightsOff = !this.controls.lightsOff; this.audio.ui('move'); } else if (a === 'photo') this.go('photo'); else if (a === 'players') s.set({ playersOpen: !s.playersOpen }); else if (a === 'open') this.openKey(); else if (a === 'music') this.nextTrack(); else if (a === 'shop') { if (this.nearShop()) this.go('tune'); else s.note('Tuning shops are the orange markers on the radar. Stop at one first.'); } else if (a.startsWith('emote')) this.emote(Number(a[5]) - 1);
  }
  nextTrack() { const s = useSettings.getState(), t = (s.track + 1) % (TRACKS.length + 1); s.set({ track: t }); app().note(t ? `Now playing: ${TRACKS[t - 1].name}` : 'Music off'); }
  emote(n: number) { if (!this.own.foot && !this.own.car.scooter) { app().note(`Get out of the car (${keyName(useSettings.getState().keys.use)}) to use emotes`); return; } if (this.session?.open) this.session.emote(n); else this.own.emote(n, EMOTES[n]); }
  private nearShop() { const p = this.own.pos; return !this.own.foot && this.own.speed < 4 && garageSpots.some((g) => Math.hypot(g.x - p.x, g.z - p.z) < 5.5 && Math.abs(g.y - p.y) < 2); }

  /** A short rev so the player hears a sound they just picked. Holding the pedal wins over it. */
  blip(sec = 0.75) { if (this.inShow() && !CARS[this.build.car].voice.electric) this.blipT = sec; }

  // --- Profile ---------------------------------------------------------------------------------
  get build() { const p = app().profile!; return p.garage[p.user.car]; }
  /** Shows a change on the car at once; the server gets the settled version half a second later. */
  setBuild(b: VehicleBuild) { const p = app().profile!; app().set({ profile: { ...p, user: { ...p.user, car: b.car }, garage: { ...p.garage, [b.car]: b } } }); this.pendingBuild = b; this.saveT = 0.5; }
  private applied: VehicleBuild | null = null;
  selectCar(id: CarId) { if (id === app().profile!.user.car) return; this.setBuild(app().profile!.garage[id]); if (this.inShow()) { app().set({ view: '' }); this.spin = 0; this.aimed = ''; this.orbit.frame(this.framing(app().screen)); } }
  setLook(l: Character) { const p = app().profile!; app().set({ profile: { ...p, user: { ...p.user, look: l } } }); this.own.char.setLook(l); this.own.lookKey = JSON.stringify(l); this.lookT = 0.5; }
  private async flush() {
    const p = app().profile; if (!p) return; const b = this.pendingBuild, l = this.lookT > 0; this.pendingBuild = null; this.lookT = 0; this.saveT = 0; if (!b && !l) return; if (app().net === 'offline') { storeOffline(p); return; } if (this.session) { if (b) this.session.cosmetic('build', b); if (l) this.session.cosmetic('look', p.user.look); return; }
    try { if (b) { await api.call('PUT', 'garage', b); await api.call('PUT', 'car', { car: b.car }); } if (l) await api.call('PUT', 'look', p.user.look); } catch (e) { app().note(`Not saved: ${(e as Error).message}`, 'bad'); }
  }
  async saveBuild(name: string) { const p = app().profile!, b = sanitizeBuild({ ...this.build, name }); this.setBuild(b); if (app().net === 'offline') { const q = { ...app().profile!, saved: [...p.saved, { id: Math.max(0, ...p.saved.map((s) => s.id)) + 1, build: b }] }; app().set({ profile: q }); storeOffline(q); return; } const r = await api.call('POST', 'builds', b); app().set({ profile: { ...app().profile!, saved: [...app().profile!.saved, { id: r.id, build: b }] } }); }
  async deleteBuild(id: number) { if (app().net !== 'offline') await api.call('DELETE', `builds/${id}`); const p = app().profile!, q = { ...p, saved: p.saved.filter((s) => s.id !== id) }; app().set({ profile: q }); if (app().net === 'offline') storeOffline(q); }
  /** Swaps in a different account, for example after signing in. */
  setProfile(p: Profile) { app().set({ profile: p, net: app().net === 'offline' ? 'idle' : app().net }); this.own.setBuild(p.garage[p.user.car]); this.applied = this.own.car.build; this.own.car.setBuild(this.own.car.build, plate(p.user.name)); this.own.char.setLook(p.user.look); this.pred.sim.car.setTuning(tune(p.garage[p.user.car])); }

  // --- Sessions --------------------------------------------------------------------------------
  async enterWorld(roomId?: string) {
    const a = app(); if (a.net === 'joining') return; if (a.net === 'offline') { const p = await this.loadProfile(); if (app().net === 'offline') { this.startOffline(); return; } this.setProfile(p); }
    a.set({ net: 'joining' }); await this.flush(); this.synced = false; const s = new Session(this.pred, { players: (l) => this.players(l), note: (t, n) => { a.note(t === 'join' ? `${n} rolled in` : `${n} left`); this.audio.ui('note'); }, bank: (got, rep) => this.bank(got, rep), emote: (id, n) => this.actors.get(this.byId.get(id) ?? '')?.emote(n, EMOTES[n]), drop: () => { app().set({ net: 'reconnecting' }); a.note('Connection lost. Getting back in…', 'bad'); }, back: () => { app().set({ net: 'online' }); a.note('Back online', 'good'); }, closed: (code) => this.closed(code) });
    try { const r = await s.join(roomId); this.session = s; a.set({ net: 'online', roomId: r.roomId, inWorld: true, screen: 'play' }); this.players(this.latest); this.own.box.seen = true; } catch (e) { this.pred.connected = false; a.set({ net: 'idle' }); a.note(`Could not join: ${(e as Error).message || 'server unreachable'}`, 'bad'); }
  }
  startOffline() { this.pred.reset(); const sp = spawns[0]; this.pred.sim.car.place(sp.x, sp.y, sp.z, sp.yaw); this.pred.sim.p[P.MODE] = 0; app().set({ inWorld: true, screen: 'play', roomId: '' }); app().note(SERVER ? 'No server found. You are driving alone, offline.' : 'Single-player: you have the city to yourself.', SERVER ? 'bad' : 'good'); }
  private latest: NetPlayer[] = [];
  private players(l: NetPlayer[]) {
    this.latest = l; if (!this.session) return; const me = this.session.room.sessionId, seen = new Set(['me']); this.byId.clear();
    for (const p of l) {
      const key = p.sid === me ? 'me' : p.sid; this.byId.set(p.id, key); if (key === 'me') { if (!this.synced) { this.synced = true; const b = sanitizeBuild(JSON.parse(p.build)); if (JSON.stringify(b) !== JSON.stringify(this.build)) { const q = app().profile!; app().set({ profile: { ...q, user: { ...q.user, car: b.car }, garage: { ...q.garage, [b.car]: b } } }); } } this.own.name = p.name; continue; }
      seen.add(key); let a = this.actors.get(key); if (!a) { const b = sanitizeBuild(JSON.parse(p.build)); a = new Actor(key, b, sanitizeCharacter(JSON.parse(p.look)), plate(p.name), this.scene, false); a.buildKey = p.build; a.lookKey = p.look; a.name = p.name; a.car.group.visible = false; this.actors.set(key, a); }
      if (a.buildKey !== p.build) { a.buildKey = p.build; a.setBuild(sanitizeBuild(JSON.parse(p.build))); } if (a.lookKey !== p.look) { a.lookKey = p.look; a.char.setLook(sanitizeCharacter(JSON.parse(p.look))); } a.online = p.online; a.level = p.level;
    }
    for (const [k, a] of this.actors) if (!seen.has(k)) { a.dispose(); this.actors.delete(k); } const live = new Set(l.map((p) => p.id)); for (const id of [...this.pred.remotes.keys()]) if (!live.has(id)) this.pred.dropRemote(id);
    app().set({ players: l.map((p) => ({ sid: p.sid, id: p.id, name: p.name, level: p.level, rep: p.rep, car: JSON.parse(p.build).car, online: p.online, ping: p.ping, me: p.sid === me })) });
  }
  private bank(got: number, rep: number) { const p = app().profile!, up = levelFor(rep) > levelFor(p.user.rep); app().set({ profile: { ...p, user: { ...p.user, rep, best: Math.max(p.user.best, got) } } }); if (got >= 250) { app().note(`Drift banked: ${got.toLocaleString('en-US')} rep`, 'good'); this.audio.ui('bank'); } if (up) app().note(`Level ${levelFor(rep)}`, 'good'); }
  private clearRemotes() { for (const [k, a] of this.actors) if (k !== 'me') { a.dispose(); this.actors.delete(k); } this.pred.reset(); this.latest = []; app().set({ players: [], roomId: '' }); }
  private closed(code: number) { this.session = null; this.clearRemotes(); app().set({ net: 'idle', inWorld: false, screen: 'menu' }); app().note(code === 4001 ? 'You joined from another tab, so this one was closed.' : 'Disconnected from the street. Enter the world to rejoin.', 'bad'); }
  async leave() { await this.flush(); const s = this.session; this.session = null; app().set({ inWorld: false, screen: 'menu', net: app().net === 'offline' ? 'offline' : 'idle', playersOpen: false }); await s?.leave(); this.clearRemotes(); }

  // --- Crashes ---------------------------------------------------------------------------------
  /** Watches for a hard hit: speed lost over the last few ticks, more than any brake can manage. */
  private watchCrash(v: { x: number; z: number }, dt: number, reset: boolean) {
    const sim = this.pred.sim, now = Math.hypot(v.x, v.z), l = this.speeds, fastest = Math.max(...l), d = this.ways[l.indexOf(fastest)]; const way = this.ways[this.tick % l.length], dx = d.x, dz = d.z; way.x = v.x; way.z = v.z; l[this.tick++ % l.length] = now; this.cineWait -= dt; const q = sim.car.body.translation(), jump = Math.hypot(q.x - this.lastAt.x, q.z - this.lastAt.z) > 3; this.lastAt.x = q.x; this.lastAt.z = q.z; if (sim.onFoot || jump || reset) { l.fill(0); this.cineWait = Math.max(this.cineWait, 0.3); return; } /* being put back on the road also stops the car dead */ if (fastest - now < BIG_HIT || this.cineWait > 0 || this.crashCam.on || app().screen !== 'play' || !useSettings.getState().crashCam) return;
    const p = sim.car.body.translation(), dl = Math.hypot(dx, dz) || 1, L = sim.car.t.spec.length / 2 - 0.5, k = clamp((fastest - now) / 26, 0.3, 1), x = p.x + (dx / dl) * L, z = p.z + (dz / dl) * L; l.fill(0); this.cineWait = 5; this.crashCam.start(tv.set(p.x, p.y, p.z), dx, dz, !this.session, clamp(sim.car.t.spec.length / 4.4, 0.6, 2.2)); app().set({ cine: true }); this.audio.crash(); if (!this.session) this.audio.slow(true); this.particles.debris(x, p.y + 0.55, z, v.x - dx * 0.12, v.z - dz * 0.12, k, hc.set(this.build.v.paint)); this.particles.sparks(x, p.y + 0.4, z, -dx * 0.2, -dz * 0.2, 40);
  }
  private lastAt = { x: 0, z: 0 };
  private endCrash() { this.crashCam.stop(); if (!app().cine) return; app().set({ cine: false }); this.audio.slow(false); this.rig.reset(); }

  // --- Frame -----------------------------------------------------------------------------------
  private loop = (now: number) => {
    requestAnimationFrame(this.loop); if (!this.last) { this.last = now; return; } const raw = (now - this.last) / 1000; this.last = now; const t0 = performance.now(); this.tickFrame(Math.min(raw, 0.1)); const cpu = performance.now() - t0, p = this.perf; frameTimes[p.n++ % 120] = raw * 1000; p.cpu += (cpu - p.cpu) * 0.05; if (p.n % 20 === 0) { let s = 0, w = 0; for (const f of frameTimes) { s += f; w = Math.max(w, f); } p.frame = s / 120; p.fps = 1000 / Math.max(0.1, p.frame); p.worst = w; } this.govern(raw);
  };
  /** Auto quality keeps watching: a sustained miss of the frame budget lowers the render scale a step. */
  private govern(raw: number) { if (useSettings.getState().quality !== 'auto' || raw > 0.2 || app().screen !== 'play') return; this.govT += raw; this.govSum += raw; this.govN++; if (this.govT > 4) { const avg = (this.govSum / this.govN) * 1000; if (avg > 19.5 && this.govScale > 0.6) { this.govScale = Math.max(0.6, this.govScale - 0.12); this.applyQuality(); } this.govT = this.govSum = this.govN = 0; } }
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  private probe: Probe = (f, d, max) => { this.ray.origin = f; this.ray.dir = d; const h = this.pred.world.castRay(this.ray, max, true, RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS); return h ? h.timeOfImpact : max; };

  private tickFrame(dt: number) {
    const st = app(), show = st.screen === 'loading' || this.inShow(st.screen), S0 = useSettings.getState(), pred = this.pred, sim = pred.sim, now = performance.now() / 1000, real = dt; dt *= this.crashCam.rate; this.time += dt; globalTime.value += dt;
    if (this.saveT > 0 && (this.saveT -= dt) <= 0) void this.flush(); if (this.lookT > 0 && this.saveT <= 0 && (this.lookT -= dt) <= 0) { this.lookT = 0.001; void this.flush(); } if (this.applied !== this.build) { this.applied = this.build; this.own.setBuild(this.build); sim.car.setTuning(tune(this.build)); }
    // Simulation
    if (st.open && (CARS[this.build.car] !== this.own.car.spec || (!show && !sim.onFoot && sim.car.speed > 3))) st.set({ open: 0 }); this.controls.open = app().open;
    const t0 = performance.now(), input: Input = st.screen === 'play' ? this.controls.read(this.rig.yaw, sim.onFoot) : { ...NO_INPUT, buttons: (sim.onFoot ? 0 : BTN.HANDBRAKE) | (this.controls.lightsOff ? BTN.LIGHTS : 0) | (this.controls.open << 11) }; if (st.inWorld) {
      this.acc = Math.min(this.acc + dt * pred.tickScale, 0.25); while (this.acc >= DT) { this.acc -= DT; this.lastSpeed = sim.car.speed; pred.step(input); this.controls.consumed(); const v = sim.car.body.linvel(), drop = this.lastSpeed - Math.hypot(v.x, v.y, v.z); if (drop > 1.6 && !sim.onFoot) { const t = sim.car.body.translation(), k = clamp(drop / 10, 0.15, 1); this.audio.hit(k); this.rig.bump(k); this.particles.sparks(t.x + v.x * 0.05, t.y + 0.5, t.z + v.z * 0.05, v.x, v.z, Math.round(6 + k * 22)); if (drop > 4.5) this.score.crash(); } this.watchCrash(v, DT, (input.buttons & BTN.RESET) !== 0); if (!sim.onFoot) { const got = this.score.update(sim.car, DT); if (got && !this.session) { this.bank(got, app().profile!.user.rep + got); storeOffline(app().profile!); } } } this.session?.pump(now);
    } this.perf.sim += (performance.now() - t0 - this.perf.sim) * 0.05;

    // Camera needs the car pose, effects need the camera: pose first.
    const a = clamp(this.acc / DT, 0, 1), P0 = pred.prev, C0 = pred.cur, E = pred.err, pose = this.pose; if (show) { pose.p.set(SHOW.x, SHOW.y, SHOW.z); pose.q.identity(); } else { pose.p.set(lerp(P0.x, C0.x, a) + E.x, lerp(P0.y, C0.y, a) + E.y, lerp(P0.z, C0.z, a) + E.z); pose.q.set(P0.qx, P0.qy, P0.qz, P0.qw).slerp(qt.set(C0.qx, C0.qy, C0.qz, C0.qw), a); if (E.qx || E.qy || E.qz) pose.q.premultiply(qt.set(E.qx, E.qy, E.qz, 1).normalize()); }
    const s = this.localState(show, dt, a); s.flags = (s.flags & 0xfff) | (app().open << 12); this.own.car.setXray(show && this.xrayOn(), focusOf(this.part, st.tuneTab)); const cam = this.rig.cam, foot = !show && sim.onFoot, dx = this.controls.dragX, dy = this.controls.dragY, wheel = this.controls.wheel; this.controls.dragX = this.controls.dragY = this.controls.wheel = 0; const at = foot ? this.wasPosNow.set(s.px, s.py, s.pz) : pose.p; if (at.distanceTo(this.wasPos) > 14) this.rig.reset(); this.wasPos.copy(at);
    if (show || st.screen === 'photo') { if (show && (this.stageT -= real) <= 0) { this.stageT = 0.25; this.stage(); } this.orbit.roar = this.own.roar * S0.revCam; this.orbit.spin = st.screen === 'title' || st.screen === 'credits' ? 0.05 : this.spin; this.orbit.update(cam, dt, dx, dy, wheel, show ? SHOW.y : at.y - 0.3, this.probe); }
    else { const fw = tv.set(0, 0, 1).applyQuaternion(pose.q), yaw = Math.atan2(fw.x, fw.z), T: CamTarget = { pos: at, quat: pose.q, vel: tv2.set(s.vx, s.vy, s.vz), yaw: foot ? s.pyaw : yaw, speed: foot ? s.pspeed : Math.hypot(s.vx, s.vz), drift: sim.car.driftAngle, nitro: !foot && !!(s.flags & FLAG.NITRO), foot, car: this.own.car, roar: this.own.roar * S0.revCam }; if (this.crashCam.on) { this.crashCam.update(cam, real, at, this.probe, at.y - 0.35, S0.shake); if (!this.crashCam.on) this.endCrash(); } else this.rig.update(dt, T, dx, dy, this.probe); if (!foot) this.rig.yaw = yaw; if (foot && this.controls.dragging && st.screen === 'play' && document.pointerLockElement !== this.canvas) this.controls.lock(true); if (!foot && document.pointerLockElement) this.controls.lock(false); }
    // A loud engine shakes the picture at its own firing speed and leans it with the torque.
    const loud = this.own.roar * S0.revCam * (this.crashCam.on ? 0 : 1); if (loud > 0.01) { const k = loud * S0.shake, T = this.time * (24 + s.rpm * 0.008); this.lean += (Math.sin(this.time * 1.7) * 0.02 - this.lean) * Math.min(1, real * 3); cam.position.x += Math.sin(T * 1.7) * k * 0.009; cam.position.y += Math.sin(T * 2.3 + 1) * k * 0.009; cam.rotateZ(this.lean * loud * S0.shake * 1.4 + Math.sin(T * 1.1) * k * 0.0022); }
    if (this.quake > 0.004) { this.quake *= Math.exp(-real * 7); const k = this.quake * S0.shake, T = this.time * 47; cam.position.x += Math.sin(T * 1.3) * k * 0.035; cam.position.y += Math.sin(T * 1.9 + 1) * k * 0.035; cam.rotateZ(Math.sin(T * 1.1) * k * 0.012); cam.rotateX(Math.sin(T * 1.6 + 2) * k * 0.006); }
    cam.updateMatrixWorld(); const cp = cam.position, inG = World.inGarage(cp);

    // Everything visible
    this.glows.begin(); const fx: FxContext = { jolt: (k) => { this.quake = Math.min(1, this.quake + k); }, particles: this.particles, flames: this.flames, skids: this.skids, glows: this.glows, audio: this.audio, cam: cp, dt, time: this.time, lodScale: this.preset.carLod, wet: true, inside: this.rig.inside && !this.crashCam.on && !show && st.screen !== 'photo' }; this.own.update(s, show ? null : [S.W0, S.W1, S.W2, S.W3].map((k) => sim.car.s[k]), sim.car.s[S.SHIFT] > 0 && !show, fx, pose, show); if (show && (st.screen === 'tune' || st.screen === 'garage')) this.own.char.group.visible = false;
    if (this.session) { const T = pred.serverTime(now) - 0.1, lead = 0.1 + clamp(this.session.rtt / 2000, 0, 0.1); for (const [id, tr] of pred.remotes) { const k = this.byId.get(id), ac = k && k !== 'me' ? this.actors.get(k) : undefined; if (!ac) continue; const r = tr.sample(T, lead); pred.ghost(id, r, ac.car.spec); if (show) { ac.car.group.visible = false; ac.char.group.visible = false; ac.dist = 999; } else ac.update(r, null, false, fx); } }
    const fl = show && !st.inWorld && (st.screen !== 'tune' && st.screen !== 'garage' && st.screen !== 'driver'); for (const c of this.flank) { c.group.visible = fl; if (fl) { c.rig.update(c.group.position.x, SHOW.y, c.group.position.z, dt); c.group.updateMatrixWorld(); c.update({ steer: 0.35, rpm: 0, speed: 0, flags: 0, comp: Z4, omega: Z4, dt }, this.glows); } } this.glows.end(); this.beams(cp); this.world.update(cp, [...this.actors.values()].map((x) => x.box)); this.particles.update(); this.flames.update(); this.skids.update(); this.voices(dt, show); this.audio.listener(cam);
    if ((this.zoneT -= dt) <= 0) { this.zoneT = 0.4; const z = zoneAt(at.x, at.y, at.z); this.zone = z.name; this.audio.setZone(inG ? 'garage' : z.id === 'garage' ? 'city' : z.id); this.prompts(foot); }
    if (st.screen === 'play') { const c = sim.car, sp = c.t.spec; this.hud.update({ kmh: c.speed * (S0.kmh ? 3.6 : 2.237), unit: S0.kmh ? 'km/h' : 'mph', rpm: s.rpm, redline: c.t.redline, max: Math.ceil((c.t.redline + (c.t.redline < 5000 ? 300 : 600)) / 1000) * 1000, electric: !!sp.voice.electric, gear: s.gear, boost: s.boost, hasTurbo: turboed(this.build), antilag: this.own.alOn, roar: this.own.roar, level: this.levelNow(), nitro: c.s[S.NITRO], launch: c.s[S.LAUNCH_ARM], drift: c.driftAngle, points: this.score.points, combo: this.score.combo, grace: this.score.grace, foot, x: at.x, z: at.z, yaw: foot ? this.rig.yaw : Math.atan2(tv.set(0, 0, 1).applyQuaternion(pose.q).x, tv.z), zone: this.zone, prompt: this.prompt.text, key: this.prompt.key, actors: this.actors.values(), cam, w: innerWidth, h: innerHeight, dt, names: S0.names, own: this.own }); }
    this.pipe.render(this.scene, cam, { mirrorY: inG ? (cp.y < -4.4 ? -8.8 : -4.4) : cp.y < 25 && cp.y > 0 ? 0 : null, speed: clamp((loud * 0.5 + this.quake * 0.7) * S0.speedBlur, 0, 1) + (st.screen === 'play' && !foot && !this.crashCam.on ? clamp((sim.car.speed - 22) / 45, 0, 1) * S0.speedBlur + (s.flags & FLAG.NITRO ? 0.25 * S0.speedBlur : 0) : 0), time: this.time }); if (this.shotNext) { this.shotNext = false; this.saveShot(); }
  }
  private quake = 0; private lean = 0;
  private wasPosNow = new THREE.Vector3();
  private localState(show: boolean, dt: number, a: number) {
    const s = this.state, sim = this.pred.sim, c = sim.car; if (show) {
      const sp = CARS[this.build.car], T = c.t.spec === sp ? c.t : tune(this.build), el = !!sp.voice.electric, lazy = Math.min(1, sp.redline / 7000), held = this.revHeld || this.blipT > 0; this.blipT -= dt; this.showCut -= dt;
      // The same limiter, spool and anti-lag numbers the physics uses, without a car on the road.
      const fuel = held && !el && this.showCut <= 0, want = el ? 0 : fuel ? T.redline * 1.03 : held ? T.redline * 0.8 : sp.idle; this.showRpm += clamp(want - this.showRpm, -6500 * dt * lazy, 9000 * dt * lazy); if (this.showRpm > T.redline) this.showCut = T.limitHold; const r = this.showRpm / T.redline, hold = T.alHold > 0 && r > T.alFrom && (held ? T.alLaunch : T.alLift) ? T.alHold : 0, boost = Math.max(hold, held && turboed(this.build) ? (sp.voice.beast ? 1 : 0.85) * clamp((r - 0.25) / 0.3, 0, 1) : 0);
      /* the scooter has nothing to rev, so the same button rings its bell */ s.flags = FLAG.FOOT | (held ? (el ? FLAG.HORN : FLAG.REV) : 0) | (held && this.showCut > 0 ? FLAG.LIMIT : 0); s.x = SHOW.x; s.y = SHOW.y; s.z = SHOW.z; s.vx = s.vy = s.vz = 0; s.rpm = this.showRpm; s.gear = 1; s.throttle = held && !el ? 1 : 0; s.boost = lerp(s.boost, boost, 1 - Math.exp(-dt * (boost < s.boost ? 7 : T.spool * 1.6))); s.steer = lerp(s.steer, 0.42, 0.1); s.skid.fill(0); s.comp.fill(0); s.px = SHOW.x + 2.05; s.py = SHOW.y; s.pz = SHOW.z + 1.5; if (app().screen !== 'driver') { s.px = SHOW.x + 2.75; s.pz = SHOW.z - 0.9; if (sp.kind === 'scooter') { s.px = SHOW.x + 0.72; s.pz = SHOW.z - 0.1; } } s.pyaw = 0.35; s.pspeed = 0; return s;
    }
    const v = c.body.linvel(), i: Input = { ...NO_INPUT, buttons: sim.p[P.PREV] }; s.flags = flagsOf(sim, i); s.x = this.pose.p.x; s.y = this.pose.p.y; s.z = this.pose.p.z; s.vx = v.x; s.vy = v.y; s.vz = v.z; s.steer = c.s[S.STEER]; s.rpm = c.s[S.RPM]; s.gear = c.s[S.GEAR]; s.boost = c.s[S.BOOST]; s.throttle = c.s[S.THROTTLE]; const p = sim.p, q = this.pred.pedPrev, m = Math.hypot(p[P.X] - q.x, p[P.Z] - q.z) > 2; s.px = m ? p[P.X] : lerp(q.x, p[P.X], a); s.py = m ? p[P.Y] : lerp(q.y, p[P.Y], a); s.pz = m ? p[P.Z] : lerp(q.z, p[P.Z], a); s.pyaw = q.yaw + wrapAngle(p[P.YAW] - q.yaw) * a; s.pspeed = p[P.SPEED]; for (let k = 0; k < 4; k++) { s.skid[k] = c.wheels[k].skid; s.comp[k] = c.wheels[k].compress; } return s;
  }
  private beams(cam: THREE.Vector3) { const l = [...this.actors.values()].filter((a) => a.heads && a.car.group.visible && a.dist < 95).sort((x, y) => (x.own ? -1 : y.own ? 1 : x.dist - y.dist)).slice(0, this.preset.heads), out: HeadBeam[] = l.map((a) => { const m = a.car.group.matrixWorld, f = tv.set(0, -0.05, 1).transformDirection(m), p = tv2.set(0, a.car.dims.heads[0][1], a.car.dims.z1 - 0.1).applyMatrix4(m), c = hc.set(a.car.build.v.headColor); return { x: p.x, y: p.y, z: p.z, dx: f.x, dy: f.y, dz: f.z, r: c.r * 0.85, g: c.g * 0.85, b: c.b * 0.85 }; }); void cam; this.world.setHeadlights(out); }
  /** Full engine synthesis only for the cars you can actually hear. */
  private voices(dt: number, show: boolean) {
    if (!this.audio.ready) return; if ((this.voiceT -= dt) > 0) return; this.voiceT = 0.3; const near = [...this.actors.values()].filter((a) => a.own || (!show && a.dist < 170)).sort((a, b) => (a.own ? -1 : b.own ? 1 : a.dist - (a.sound ? 8 : 0) - (b.dist - (b.sound ? 8 : 0)))).slice(0, this.preset.voices + 1); for (const a of this.actors.values()) { const want = near.includes(a); if (want && !a.sound) a.sound = new CarSound(this.audio, a.car.build, a.seed, a.own); else if (!want && a.sound) { a.sound.dispose(); a.sound = null; } }
  }
  private prompts(foot: boolean) { const k = useSettings.getState().keys, o = this.own; let text = '', key = ''; if (foot) { const d = doorAt(o.car.spec, o.pos, o.quat); if (Math.hypot(o.footPos.x - d.ax, o.footPos.z - d.az) < ENTER_RANGE && Math.abs(o.footPos.y - o.pos.y) < 2.5) { text = o.car.scooter ? 'Hop on' : 'Get in'; key = k.use; } } else if (this.nearShop()) { text = 'Tuning shop'; key = k.shop; } this.prompt = { text, key: key ? keyName(key) : '' }; }
  /** How far into the current level the driver is, 0..1. */
  private levelNow() { const r = app().profile!.user.rep, l = levelFor(r), a = repForLevel(l); return clamp((r - a) / (repForLevel(l + 1) - a), 0, 1); }
  private saveShot() { this.canvas.toBlob((b) => { if (!b) return; const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = `afterhours-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); this.audio.ui('shutter'); app().note('Screenshot saved to your downloads', 'good'); }, 'image/png'); }
  screenshot() { this.shotNext = true; }
}
/** Metres per second lost at once: about 32 km/h. Below this a hit is only sparks and a shake. */
const BIG_HIT = 9;
const qt = new THREE.Quaternion(), tv = new THREE.Vector3(), tv2 = new THREE.Vector3(), hc = new THREE.Color(), Z4 = [0, 0, 0, 0];
const plate = (n: string) => n.toUpperCase().slice(0, 8);
export { CAR_IDS };
