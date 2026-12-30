import * as THREE from 'three';
import { lamps } from '@shared/world/layout.ts';

/** Shared night mood. Everything in the world reads these so fog, sky and reflections always agree. */
export const NIGHT = {
  fog: new THREE.Color(0x1d1436), zenith: new THREE.Color(0x080614), horizon: new THREE.Color(0x3a2461),
  fogDensity: { value: 0.0034 },
};
export const SODIUM = new THREE.Color(1.0, 0.56, 0.2), WHITE = new THREE.Color(0.72, 0.84, 1.0), TUBE = new THREE.Color(0.75, 0.95, 0.88), RETRO = new THREE.Color(1.0, 0.74, 0.4);
export const lampColor = (t: string) => (t === 'sodium' ? SODIUM : t === 'retro' ? RETRO : t === 'tube' ? TUBE : WHITE);
export const globalTime = { value: 0 };

const LIGHTS = 4;
/** The few lamps that light one moving object. Refreshed a few times a second, blended so nothing pops. */
export class LightRig {
  pos = Array.from({ length: LIGHTS }, () => new THREE.Vector4(0, 5, 0, 0));
  col = Array.from({ length: LIGHTS }, () => new THREE.Vector3());
  ambient = { value: 1 };
  private slots: { i: number; k: number }[] = Array.from({ length: LIGHTS }, () => ({ i: -1, k: 0 }));
  private want: number[] = []; private wait = Math.random() * 0.2;
  update(x: number, y: number, z: number, dt: number) {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.2;
      const best: [number, number][] = [];
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i], dx = l.x - x, dz = l.z - z, dy = l.y - y, d = (dx * dx + dz * dz) / (l.power * l.power);
        if (d > 1600 || Math.abs(dy) > (l.type === 'tube' || y < -1 ? 3 : 14)) continue;
        if (best.length < LIGHTS || d < best[best.length - 1][0]) { best.push([d, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > LIGHTS) best.pop(); }
      }
      this.want = best.map((b) => b[1]);
    }
    for (const s of this.slots) { const keep = s.i >= 0 && this.want.includes(s.i); s.k = Math.max(0, Math.min(1, s.k + (keep ? dt : -dt) * 4)); }
    for (const w of this.want) if (!this.slots.some((s) => s.i === w)) { const f = this.slots.find((s) => s.k <= 0 || s.i < 0); if (f) { f.i = w; f.k = 0.01; } }
    this.slots.forEach((s, n) => {
      if (s.i < 0) { this.col[n].set(0, 0, 0); return; }
      const l = lamps[s.i], c = lampColor(l.type), p = l.power * s.k * (l.type === 'tube' ? 0.6 : 1);
      this.pos[n].set(l.x + l.ax * 2, l.y + l.h, l.z + l.az * 2, 0); this.col[n].set(c.r * p, c.g * p, c.b * p);
    });
  }
  /** Fixed studio lighting for the garage and character previews. */
  studio() {
    [[3, 4, 4, 0.8, 0.7, 0.6], [-4, 3.4, 2, 0.3, 0.33, 0.75], [0, 4.5, -4, 0.7, 0.32, 0.75], [4.5, 2, -2, 0.4, 0.4, 0.46]].forEach((v, i) => { this.pos[i].set(v[0], v[1], v[2], 0); this.col[i].set(v[3], v[4], v[5]); });
  }
}

export interface LitOptions { map?: THREE.Texture; gloss?: number; metal?: number; opacity?: number; pearl?: THREE.Color; skinned?: boolean; side?: THREE.Side; glow?: number }
/**
 * One material for everything that moves: cars, wheels, glass, characters. Vertex colour alpha is per-vertex gloss.
 * Reflections are a procedural night street rather than a cubemap, so lamp streaks slide over the bodywork as you drive.
 */
export function litMaterial(rig: LightRig, o: LitOptions = {}) {
  const m = new THREE.ShaderMaterial({
    defines: { ...(o.map ? { USE_SKIN_MAP: 1 } : {}) }, transparent: (o.opacity ?? 1) < 1, side: o.side ?? THREE.FrontSide,
    uniforms: {
      uMap: { value: o.map ?? null }, uGloss: { value: o.gloss ?? 0.5 }, uMetal: { value: o.metal ?? 0 }, uOpacity: { value: o.opacity ?? 1 }, uPearl: { value: o.pearl ?? new THREE.Color(0) }, uGlow: { value: o.glow ?? 0 }, uFlake: { value: 0 }, uClip: { value: 99 },
      uLP: { value: rig.pos }, uLC: { value: rig.col }, uAmb: rig.ambient, uTint: { value: new THREE.Color(1, 1, 1) },
      uFog: { value: NIGHT.fog }, uFogD: NIGHT.fogDensity, uZen: { value: NIGHT.zenith }, uHor: { value: NIGHT.horizon },
    },
    vertexShader: `
      attribute vec4 color; varying vec4 vC; varying vec3 vN, vW, vO; varying vec2 vUv2;
      #include <common>
      #include <skinning_pars_vertex>
      void main(){
        vC = color; vUv2 = uv; vO = position;
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vN = mat3(modelMatrix) * objectNormal;
        vec4 w = modelMatrix * vec4(transformed, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      varying vec4 vC; varying vec3 vN, vW, vO; varying vec2 vUv2;
      uniform sampler2D uMap; uniform float uClip, uFlake, uGloss, uMetal, uOpacity, uAmb, uFogD, uGlow; uniform vec3 uPearl, uFog, uZen, uHor, uTint; uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];
      vec3 street(vec3 r, vec3 p, float rough){
        float up = r.y;
        vec3 c = mix(uHor * 1.25, uZen, smoothstep(0.0, 0.65, up));
        c = mix(vec3(0.02,0.016,0.035), c, smoothstep(-0.12, 0.04, up));
        float phi = atan(r.z, r.x);
        float bar = pow(max(0.0, sin(phi * 4.0 + p.x * 0.21 + p.z * 0.17)), mix(30.0, 6.0, rough));
        c += vec3(1.0,0.58,0.24) * bar * smoothstep(0.03, 0.16, up) * smoothstep(0.75, 0.22, up) * mix(2.2, 0.7, rough);
        c += vec3(0.5,0.4,0.9) * smoothstep(0.03, 0.0, abs(up - 0.02)) * 0.35;
        // Underground, ceiling tubes run the length of the garage and draw long highlights over the bodywork.
        if(p.y < -1.0 && up > 0.0){ vec2 q = r.xz / max(up, 0.12) * 2.3 + p.xz; float w = mix(0.05, 0.3, rough), s = abs(fract(q.x / 2.6 + 0.25) - 0.5) * 2.6; c += vec3(0.86,0.95,1.0) * smoothstep(w + 0.26, w, s) * smoothstep(0.08, 0.4, up) * (0.75 + 0.25 * step(0.12, fract(q.y / 3.1))) * mix(1.35, 0.45, rough); }
        return c;
      }
      vec3 h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      // What bare metal sees: a dark floor, a bright line of city light along the horizon and a sky that fades upwards.
      float metalSky(float up){ return mix(0.05, 0.34, smoothstep(-0.6, -0.04, up)) + 1.15 * smoothstep(-0.12, 0.2, up) * smoothstep(0.75, 0.12, up) + 0.3 * smoothstep(0.5, 1.0, up); }
      void main(){
        if(vO.z > uClip) discard; // the x-ray sweep in the garage eats the bodywork from the nose back
        #ifdef USE_SKIN_MAP
          vec4 tx = texture2D(uMap, vUv2); if(tx.a < 0.4) discard; // painted-out areas are real holes: lamps, grille, intakes
          vec3 base = tx.rgb * vC.rgb; float g = uGloss * vC.a;
        #else
          vec3 base = vC.rgb; float g = uGloss * vC.a;
        #endif
        base *= uTint;
        float nn = dot(vN, vN); vec3 N = nn > 1e-6 ? vN * inversesqrt(nn) : vec3(0.0, 1.0, 0.0); if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vW); float ndv = max(dot(N, V), 0.0);
        float dist = length(cameraPosition - vW);
        vec3 dif = mix(vec3(0.10,0.075,0.15), vec3(0.30,0.25,0.46), N.y * 0.5 + 0.5) * uAmb;
        dif += vec3(0.26,0.28,0.42) * max(dot(N, normalize(vec3(-0.4,0.7,0.5))), 0.0) * uAmb;
        vec3 spec = vec3(0.0);
        for(int i = 0; i < ${LIGHTS}; i++){
          vec3 L = uLP[i].xyz - vW; float d2 = dot(L, L); L *= inversesqrt(d2);
          vec3 lc = uLC[i] * (26.0 / (d2 + 22.0));
          dif += lc * max((dot(N, L) + 0.25) / 1.25, 0.0) * 1.15;
          spec += lc * pow(max(dot(N, normalize(L + V)), 0.0), mix(12.0, 130.0, g)) * g * 1.9; spec += lc * pow(max(dot(N, normalize(L + V)), 0.0), 700.0) * step(0.8, g) * 4.0; // tight clear-coat glint
        }
        float fr = pow(clamp(1.0 - ndv, 0.0, 1.0), 4.0);
        vec3 f0 = mix(vec3(0.07), base * 0.75 + 0.05, uMetal);
        vec3 refl = street(reflect(-V, N), vW, 1.0 - g) * (f0 + (1.0 - f0) * fr * 0.75) * g * 1.5;
        base += uPearl * pow(1.0 - ndv, 2.0) * 0.85 * g;
        vec3 c = base * dif * mix(1.0, 0.62, uMetal * g) + refl + spec * mix(vec3(1.0), base + 0.35, uMetal) + base * uGlow;
        // Metal-flake paint: the colour comes from the reflection itself, so panels swing from near black to bright gold,
        // with tilted flakes that sparkle under the lamps and a clear coat on top.
        float fk = uFlake * step(0.9, vC.a);
        #ifdef USE_SKIN_MAP
          fk *= smoothstep(0.05, 0.16, max(base.r, max(base.g, base.b))) * smoothstep(0.85, 0.97, tx.a); if(vUv2.y < 0.0625){ float sw = floor(vUv2.x * 16.0); if(sw > 1.5 && abs(sw - 9.0) > 0.5) fk = 0.0; } // trim swatches keep their own finish
        #endif
        if(fk > 0.01){
          vec3 fl = h3(floor(vO * 330.0)) - 0.5; float near = smoothstep(9.0, 2.0, dist); vec3 Nf = normalize(N + fl * (0.16 + 0.3 * near)), Rf = reflect(-V, normalize(N + fl * 0.022 * near)); vec3 lit = vec3(0.0), spk = vec3(0.0);
          for(int i = 0; i < ${LIGHTS}; i++){ vec3 L = uLP[i].xyz - vW; float d2 = dot(L, L); L *= inversesqrt(d2); vec3 lc = uLC[i] * (26.0 / (d2 + 22.0)); vec3 H = normalize(L + V); lit += lc * (0.42 + pow(max(dot(N, H), 0.0), 9.0) * 1.5); spk += lc * pow(max(dot(Nf, H), 0.0), 90.0) * (0.5 + 1.8 * near * step(0.28, fl.x)); }
          vec3 env = vec3(0.78,0.66,0.72) * uAmb + lit * 0.62; float flop = mix(0.42, 1.0, pow(ndv, 0.8));
          vec3 m = base * (env * metalSky(Rf.y) * 1.25 * flop + lit * 0.36 + spk * 1.5); vec3 coat = street(reflect(-V, N), vW, 0.04);
          c = mix(c, m + coat * (0.1 + 0.75 * fr) + spec * 0.55, fk);
        }
        float a = uOpacity; if(a < 1.0 && vC.a < 0.93) a = 0.1 + 0.62 * step(0.12, max(vC.r, max(vC.g, vC.b)) - min(vC.r, min(vC.g, vC.b))); // clear or tinted lens glass
        if(a < 1.0) a = min(1.0, a + fr * 0.4 + dot(refl, vec3(0.25)));
        float f = 1.0 - exp(-uFogD * uFogD * dist * dist);
        gl_FragColor = vec4(mix(c, uFog, f), a);
      }`,
  });
  return m;
}
