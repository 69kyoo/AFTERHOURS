import * as THREE from 'three';
import { props, trees } from '@shared/world/layout.ts';
import { rng } from '@shared/math.ts';
import { globalTime, NIGHT } from '../render/lit.ts';
import { bakeVertex } from './bake.ts';
import { worldUniforms, HEADS } from './material.ts';

/** kind 0 conifer, 1 broadleaf, 2 birch, 3 bush. */
const SIZE = [[5.2, 11], [6.4, 8.6], [4.4, 10], [2.4, 1.7]];
const KINDS = 4, TX = 256;

/** Leaf-cluster card texture: one cell per species, plus bark in the bottom strip. */
function leafSheet() {
  const c = document.createElement('canvas'); c.width = TX * KINDS; c.height = TX; const g = c.getContext('2d')!, r = rng(31);
  const pal = [['#1c3324', '#28452c', '#122318'], ['#4a5a26', '#6a6a2a', '#30401e'], ['#7a6a26', '#a08a32', '#4c4a1e'], ['#2c4426', '#3f5a2e', '#1c3018']];
  for (let k = 0; k < KINDS; k++) { g.save(); g.beginPath(); g.rect(k * TX, 0, TX, TX); g.clip(); for (let i = 0; i < 1500; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * 118, x = k * TX + 128 + Math.cos(a) * q, y = 112 + Math.sin(a) * q * 0.86; g.fillStyle = pal[k][q < 60 ? (r() < 0.6 ? 2 : 0) : (r() * 2) | 0]; g.save(); g.translate(x, y); g.rotate(r() * 6.28); if (k === 0) g.fillRect(-9, -1.1, 18, 2.2); else { g.beginPath(); g.ellipse(0, 0, 5.5, 3.2, 0, 0, 7); g.fill(); } g.restore(); }
    g.restore(); g.fillStyle = k === 2 ? '#cfc8c0' : '#41352d'; g.fillRect(k * TX, 226, TX, 30); for (let i = 0; i < 60; i++) { g.fillStyle = k === 2 ? 'rgba(30,24,30,0.7)' : 'rgba(0,0,0,0.3)'; g.fillRect(k * TX + r() * TX, 226 + r() * 28, k === 2 ? 3 : 8, 2 + r() * 5); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Low-poly tree made of a tapered trunk and crossed leaf cards. ~30-50 triangles. */
function treeGeometry(kind: number) {
  const p: number[] = [], uv: number[] = [], sh: number[] = [], ix: number[] = [], [W, H] = SIZE[kind], u0 = kind / KINDS, du = 1 / KINDS, r = rng(kind + 3);
  const card = (cx: number, cy: number, cz: number, w: number, h: number, yaw: number, tilt: number) => { const s = p.length / 3, c = Math.cos(yaw), n = Math.sin(yaw); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const y = b * h * 0.5 * Math.cos(tilt), o = b * h * 0.5 * Math.sin(tilt); p.push(cx + a * w * 0.5 * c + o * n, cy + y, cz - a * w * 0.5 * n + o * c); uv.push(u0 + du * (0.02 + 0.96 * (a * 0.5 + 0.5)), 0.125 + 0.87 * (b * 0.5 + 0.5)); sh.push(0.55 + 0.45 * Math.min(1, Math.max(0, (cy + y) / H))); } ix.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  if (kind !== 3) { const th = H * (kind === 0 ? 0.35 : 0.55), s = p.length / 3; for (let j = 0; j < 2; j++) for (let i = 0; i <= 5; i++) { const a = (i / 5) * 6.283, q = j ? 0.09 : 0.24; p.push(Math.cos(a) * q, j ? th : -0.4, Math.sin(a) * q); uv.push(u0 + du * (0.05 + 0.9 * (i / 5)), j ? 0.105 : 0.01); sh.push(0.7); } for (let i = 0; i < 5; i++) ix.push(s + i, s + i + 6, s + i + 1, s + i + 1, s + i + 6, s + i + 7); }
  if (kind === 0) { for (let i = 0; i < 6; i++) { const t = i / 5, w = W * (1 - t * 0.78); for (let k = 0; k < 2; k++) card(0, H * (0.25 + t * 0.66), 0, w, H * 0.3, i * 0.7 + (k * Math.PI) / 2, 0.25 * (k ? 1 : -1)); } }
  else if (kind === 3) for (let i = 0; i < 3; i++) card(0, H * 0.45, 0, W, H, (i * Math.PI) / 3, 0);
  else for (let i = 0; i < 9; i++) { const a = i * 2.4, q = i < 3 ? 0.2 : W * 0.24; card(Math.cos(a) * q, H * (0.45 + (i / 9) * 0.38 + r() * 0.05), Math.sin(a) * q, W * (0.62 + r() * 0.2), H * 0.42, a + 1, (r() - 0.5) * 0.7); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); g.setAttribute('aSh', new THREE.BufferAttribute(new Float32Array(sh), 1)); g.setIndex(ix); return g;
}
interface Plant { x: number; y: number; z: number; s: number; k: number; rot: number }
const plants: Plant[] = [...trees.map((t) => ({ x: t.x, y: t.y, z: t.z, s: t.s, k: t.kind, rot: t.rot })), ...props.filter((p) => p.kind === 'bush').map((p) => ({ x: p.x, y: p.y, z: p.z, s: p.s, k: 3, rot: p.yaw }))];
const fogU = { uFog: { value: NIGHT.fog }, uFogD: NIGHT.fogDensity, uTime: globalTime, uHP: worldUniforms.uHP, uHD: worldUniforms.uHD, uHC: worldUniforms.uHC, uHN: worldUniforms.uHN };
const HEAD = `uniform vec4 uHP[${HEADS}], uHD[${HEADS}]; uniform vec3 uHC[${HEADS}]; uniform float uHN; vec3 heads(vec3 p){ vec3 s = vec3(0.0); for(int i=0;i<${HEADS};i++){ if(float(i)>=uHN) break; vec3 D = p-uHP[i].xyz; float d = length(D); D/=d; s += uHC[i]*smoothstep(uHD[i].w, mix(uHD[i].w,1.0,0.72), dot(D,uHD[i].xyz))*smoothstep(0.3,0.0,D.y)*(26.0/(d*d*0.16+14.0))*smoothstep(75.0,30.0,d)*0.8; } return s; }`;

/**
 * Vegetation at three costs: full 3D trees near the camera, one camera-facing impostor quad further out, nothing beyond
 * the fog. Impostors sit in one static buffer and collapse themselves in the vertex shader, so distance changes cost no CPU.
 */
export class Foliage {
  group = new THREE.Group(); near = { value: 55 }; far = { value: 380 }; private inst: { mesh: THREE.InstancedMesh; col: THREE.InstancedBufferAttribute; k: number }[] = []; private light = new Float32Array(plants.length * 3); private last = new THREE.Vector3(1e9, 0, 0); private imp: THREE.Mesh; count = 0;
  constructor(renderer: THREE.WebGLRenderer) {
    plants.forEach((p, i) => { const a = bakeVertex(p.x, p.y + 4 * p.s, p.z, 0, 1, 0, 1); for (let m = 0; m < 3; m++) this.light[i * 3 + m] = Math.min(2.2, a[m] * 0.9 + 0.03); });
    const map = leafSheet(), MAX = Math.max(...Array.from({ length: KINDS }, (_, k) => plants.filter((p) => p.k === k).length)), wind = `float w = max(0.0, p.y) * 0.012; p.x += sin(uTime*1.4 + o.x*0.3 + p.y*0.5) * w; p.z += cos(uTime*1.1 + o.z*0.27) * w * 0.8;`;
    const near = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...fogU, uMap: { value: map }, uNear: this.near }, vertexShader: `attribute float aSh; attribute vec3 aL; varying vec2 vU; varying vec3 vL, vW; varying float vS, vD; uniform float uTime; void main(){ vec3 o = instanceMatrix[3].xyz; vec4 q = instanceMatrix*vec4(position,1.0); vec3 p = q.xyz - o; ${wind} vW = p + o; vU = uv; vL = aL; vS = aSh; vD = distance(cameraPosition.xz, o.xz); gl_Position = projectionMatrix*viewMatrix*vec4(vW,1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uFog; uniform float uFogD, uNear; varying vec2 vU; varying vec3 vL, vW; varying float vS, vD; ${HEAD} void main(){ vec4 t = texture2D(uMap, vU); if(t.a < 0.45) discard; float dt = fract(dot(floor(gl_FragCoord.xy), vec2(0.75,0.5))+0.125); if(dt > (uNear - vD)/8.0) discard; float d = distance(cameraPosition, vW); vec3 c = t.rgb*(vL*vS*1.25 + heads(vW)); gl_FragColor = vec4(mix(c,uFog,1.0-exp(-uFogD*uFogD*d*d)),1.0); }` });
    for (let k = 0; k < KINDS; k++) { const g = treeGeometry(k), m = new THREE.InstancedMesh(g, near, MAX), col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); col.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aL', col); m.count = 0; m.frustumCulled = false; this.inst.push({ mesh: m, col, k }); this.group.add(m); }
    // Bake one impostor picture per species from the real 3D tree.
    const rt = new THREE.WebGLRenderTarget(256 * KINDS, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(); const flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uMap: { value: map } }, vertexShader: 'attribute float aSh; varying vec2 vU; varying float vS; void main(){ vU = uv; vS = aSh; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform sampler2D uMap; varying vec2 vU; varying float vS; void main(){ vec4 t = texture2D(uMap, vU); if(t.a<0.4) discard; gl_FragColor = vec4(t.rgb*vS*1.25,1.0); }' });
    const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), ac = renderer.autoClear; renderer.setRenderTarget(rt); renderer.setClearColor(0x1a2414, 0); renderer.clear(); renderer.autoClear = false;
    for (let k = 0; k < KINDS; k++) { const [w, h] = SIZE[k], q = new THREE.Mesh(this.inst[k].mesh.geometry, flat); sc.clear(); sc.add(q); q.frustumCulled = false; cam.left = -w * 0.62; cam.right = w * 0.62; cam.bottom = 0; cam.top = h * 1.06; cam.near = 0.1; cam.far = 60; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); rt.viewport.set(k * 256, 0, 256, 256); renderer.setRenderTarget(rt); renderer.render(sc, cam); }
    rt.viewport.set(0, 0, 256 * KINDS, 256); renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.autoClear = ac;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new Float32Array(plants.length * 4), b = new Float32Array(plants.length * 4); plants.forEach((p, i) => { a.set([p.x, p.y - 0.1, p.z, p.s], i * 4); b.set([this.light[i * 3], this.light[i * 3 + 1], this.light[i * 3 + 2], p.k], i * 4); });
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aL', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = plants.length;
    this.imp = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...fogU, uMap: { value: rt.texture }, uNear: this.near, uFar: this.far, uSz: { value: SIZE.map(([w, h]) => new THREE.Vector2(w * 0.62, h * 1.06)) } },
      vertexShader: `attribute vec4 aP, aL; uniform vec2 uSz[${KINDS}]; uniform float uNear, uFar, uTime; varying vec2 vU; varying vec3 vL, vW; varying float vD; void main(){ vec2 to = cameraPosition.xz - aP.xz; float d = length(to); if(d < uNear - 9.0 || d > uFar || (aL.w > 2.5 && d > 130.0)){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; } vec2 r = vec2(to.y, -to.x)/d; vec2 s = uSz[int(aL.w)]*aP.w; vec3 p = aP.xyz; float sw = sin(uTime*1.3 + aP.x*0.3)*0.05*position.y; p.xz += r*(position.x*s.x + sw*s.x); p.y += position.y*s.y; vW = p; vU = vec2((aL.w + position.x*0.5 + 0.5)/${KINDS}.0, position.y); vL = aL.rgb; vD = d; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uFog; uniform float uFogD, uNear; varying vec2 vU; varying vec3 vL, vW; varying float vD; ${HEAD} void main(){ vec4 t = texture2D(uMap, vU); if(t.a < 0.42) discard; float dt = fract(dot(floor(gl_FragCoord.xy), vec2(0.75,0.5))+0.125); if(dt < (uNear - vD)/8.0) discard; float d = distance(cameraPosition, vW); vec3 c = t.rgb/max(t.a,0.4)*(vL + heads(vW)); gl_FragColor = vec4(mix(c,uFog,1.0-exp(-uFogD*uFogD*d*d)),1.0); }` }));
    this.imp.frustumCulled = false; this.group.add(this.imp); this.group.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  /** Refill the near instances only after the camera has moved a few metres. */
  update(cam: THREE.Vector3) {
    if (Math.hypot(cam.x - this.last.x, cam.z - this.last.z) < 4) return; this.last.copy(cam); const n = [0, 0, 0, 0], R = (this.near.value + 5) ** 2, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
    plants.forEach((p, i) => { const dx = p.x - cam.x, dz = p.z - cam.z; if (dx * dx + dz * dz > R) return; const t = this.inst[p.k], j = n[p.k]; if (j >= t.mesh.instanceMatrix.count) return; n[p.k]++; M.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.rot), s.setScalar(p.s)); t.mesh.setMatrixAt(j, M); t.col.setXYZ(j, this.light[i * 3], this.light[i * 3 + 1], this.light[i * 3 + 2]); });
    this.count = 0; this.inst.forEach((t, k) => { t.mesh.count = n[k]; t.mesh.visible = n[k] > 0; this.count += n[k]; t.mesh.instanceMatrix.clearUpdateRanges(); t.mesh.instanceMatrix.addUpdateRange(0, n[k] * 16); t.mesh.instanceMatrix.needsUpdate = true; t.col.clearUpdateRanges(); t.col.addUpdateRange(0, n[k] * 3); t.col.needsUpdate = true; });
  }
  refresh() { this.last.set(1e9, 0, 0); }
}
export const PLANT_COUNT = plants.length;
