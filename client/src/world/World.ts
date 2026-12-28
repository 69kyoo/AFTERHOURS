import * as THREE from 'three';
import { PIT } from '@shared/world/terrain.ts';
import { TOWER, CHURCH } from '@shared/world/layout.ts';
import { bakeGround } from './bake.ts';
import { buildCity } from './city.ts';
import { HorizonCuller, type Cullable } from './cull.ts';
import { Foliage } from './foliage.ts';
import { buildGround } from './ground.ts';
import { worldMaterial, worldUniforms, HEADS } from './material.ts';
import { Mesher, type ChunkMesh } from './mesher.ts';
import { buildSky } from './sky.ts';
import { buildTileArray } from './tiles.ts';

interface Item extends Cullable { c: ChunkMesh; far: number }
export interface HeadBeam { x: number; y: number; z: number; dx: number; dy: number; dz: number; r: number; g: number; b: number }
/** Everything static. Owns visibility: frustum (three.js), horizon occlusion, detail distance and garage zoning. */
export class World {
  group = new THREE.Group(); foliage!: Foliage; private items: Item[] = []; private culler = new HorizonCuller(); private frame = 0; private garage: THREE.Object3D[] = []; private outside: THREE.Object3D[] = [];
  occlusion = true; detail = 150; viewDistance = 520; stats = { chunks: 0, hidden: 0, buildMs: 0, vertices: 0, bytes: 0 };
  /** Heavy generation, split so the loading bar can move between steps. */
  async build(renderer: THREE.WebGLRenderer, step: (k: number, label: string) => Promise<void>) {
    const t = performance.now(); await step(0.05, 'PAINTING THE CITY'); worldUniforms.uTiles.value = buildTileArray(); await step(0.2, 'HANGING THE STREET LIGHTS'); worldUniforms.uLight.value = bakeGround();
    await step(0.45, 'LAYING ASPHALT'); const m = new Mesher(); buildGround(m); await step(0.62, 'RAISING DEBRECEN'); buildCity(m); await step(0.78, 'PACKING THE STREETS'); const mat = worldMaterial();
    for (const c of m.build(mat)) { this.group.add(c.mesh); this.stats.vertices += c.mesh.geometry.getAttribute('aPos').count; for (const a of Object.values(c.mesh.geometry.attributes)) this.stats.bytes += (a as THREE.BufferAttribute).array.byteLength; this.stats.bytes += c.mesh.geometry.index!.array.byteLength;
      if (c.group === 'garage') { this.garage.push(c.mesh); continue; } this.outside.push(c.mesh); this.items.push({ c, x0: c.lo[0], x1: c.hi[0], z0: c.lo[2], z1: c.hi[2], top: c.hi[1], seen: true, far: c.group === 'detail' ? 1 : 0 }); }
    this.stats.chunks = this.items.length; await step(0.86, 'PLANTING NAGYERDŐ'); this.foliage = new Foliage(renderer); this.group.add(this.foliage.group); this.outside.push(this.foliage.group); const sky = buildSky(); this.group.add(sky); this.outside.push(sky); this.stats.buildMs = performance.now() - t;
  }
  setHeadlights(h: HeadBeam[]) { const n = Math.min(HEADS, h.length); worldUniforms.uHN.value = n; for (let i = 0; i < n; i++) { const b = h[i]; worldUniforms.uHP.value[i].set(b.x, b.y, b.z, 1); worldUniforms.uHD.value[i].set(b.dx, b.dy, b.dz, 0.84); worldUniforms.uHC.value[i].set(b.r, b.g, b.b); } }
  static inGarage(p: THREE.Vector3) { return p.y < -0.6 && p.x > PIT.x0 - 6 && p.x < PIT.x1 + 6 && p.z > PIT.z0 - 6 && p.z < PIT.z1 + 6; }
  /** `extra` lets cars and people be occlusion-tested against the same horizon. */
  update(cam: THREE.Vector3, extra: Cullable[] = []) {
    const inG = World.inGarage(cam), nearG = Math.abs(cam.x - (PIT.x0 + PIT.x1) / 2) < 130 && Math.abs(cam.z - (PIT.z0 + PIT.z1) / 2) < 100; const deep = cam.y < -PIT.level - 0.5; for (const g of this.garage) g.visible = inG || nearG;
    for (const o of this.outside) o.visible = !(inG && deep); if (inG && deep) { this.stats.hidden = this.items.length; return; }
    this.foliage.update(cam); if (this.frame++ % 3 === 0) { if (this.occlusion && !inG) this.culler.run(cam, [...this.items, ...extra]); else { for (const i of this.items) i.seen = true; for (const e of extra) e.seen = true; } }
    let hid = 0; for (const i of this.items) { const dx = Math.max(i.x0 - cam.x, 0, cam.x - i.x1), dz = Math.max(i.z0 - cam.z, 0, cam.z - i.z1), d = Math.hypot(dx, dz), v = i.seen && d < (i.far ? this.detail : this.viewDistance); i.c.mesh.visible = v; if (!v) hid++; } this.stats.hidden = hid;
  }
}
/** Tall things that must stay visible through the fog on low view distances. */
export const LANDMARKS = [TOWER, CHURCH];
