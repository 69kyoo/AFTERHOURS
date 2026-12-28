import * as THREE from 'three';
import { WORLD } from '@shared/world/terrain.ts';
import { globalTime, NIGHT } from '../render/lit.ts';

export const HEADS = 4;
/** Uniforms shared by the whole static world. Headlights are the only runtime lights on scenery. */
export const worldUniforms = {
  uTiles: { value: null as THREE.DataArrayTexture | null }, uLight: { value: null as THREE.Texture | null }, uTime: globalTime, uFog: { value: NIGHT.fog }, uFogD: NIGHT.fogDensity, uZen: { value: NIGHT.zenith }, uHor: { value: NIGHT.horizon },
  uHP: { value: Array.from({ length: HEADS }, () => new THREE.Vector4()) }, uHD: { value: Array.from({ length: HEADS }, () => new THREE.Vector4()) }, uHC: { value: Array.from({ length: HEADS }, () => new THREE.Vector3()) }, uHN: { value: 0 },
  uMirror: { value: null as THREE.Texture | null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uWet: { value: 1 },
};
export function worldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: worldUniforms, glslVersion: THREE.GLSL3,
    vertexShader: `
      in vec4 aPos; in vec2 aUv; in vec4 aCol; out vec2 vT; out vec3 vL, vW; flat out float vLayer; flat out float vWet; flat out float vLm; out vec4 vM; uniform mat4 uMirrorM;
      void main(){ vec4 w = modelMatrix * vec4(aPos.xyz / 256.0, 1.0); vW = w.xyz; vT = aUv / 512.0; vL = aCol.rgb; float a = floor(aCol.a * 255.0 + 0.5); vLm = step(127.5, a); vWet = (a - vLm * 128.0) / 127.0; vLayer = aPos.w; vM = uMirrorM * w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      precision highp sampler2DArray; in vec2 vT; in vec3 vL, vW; flat in float vLayer; flat in float vWet; flat in float vLm; in vec4 vM; out vec4 o;
      uniform sampler2DArray uTiles; uniform sampler2D uLight, uMirror; uniform vec3 uFog, uZen, uHor; uniform float uFogD, uTime, uMirrorOn, uWet, uHN; uniform vec4 uHP[${HEADS}], uHD[${HEADS}]; uniform vec3 uHC[${HEADS}];
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec4 t = texture(uTiles, vec3(vT, vLayer)); vec3 V = cameraPosition - vW; float dist = max(length(V), 0.01); V /= dist; V.y = clamp(V.y, -1.0, 1.0);
        vec3 L = vLm > 0.5 ? texture(uLight, vW.xz / ${(WORLD * 2).toFixed(1)} + 0.5).rgb : vL; L = L * L * 3.0;
        vec3 N = cross(dFdx(vW), dFdy(vW)); float nl = dot(N, N); N = nl > 1e-16 ? N * inversesqrt(nl) : vec3(0.0, 1.0, 0.0); if(dot(N, V) < 0.0) N = -N;
        vec3 head = vec3(0.0); float wet = vWet * uWet;
        for(int i = 0; i < ${HEADS}; i++){ if(float(i) >= uHN) break; vec3 D = vW - uHP[i].xyz; float d = length(D); D /= d; float c = dot(D, uHD[i].xyz); float cone = smoothstep(uHD[i].w, mix(uHD[i].w, 1.0, 0.72), c); float cut = smoothstep(0.11, -0.03, D.y);
          float k = cone * cut * (26.0 / (d * d * 0.16 + 14.0)) * smoothstep(75.0, 30.0, d); head += uHC[i] * k * (max(dot(N, -D), 0.0) * 0.85 + 0.2); }
        vec3 c = t.rgb * (L * (1.0 - wet * 0.3) + head) + t.rgb * t.a * 1.35;
        if(wet > 0.01){
          float pud = smoothstep(0.42, 0.68, n(vW.xz * 0.11) * 0.68 + n(vW.xz * 0.43) * 0.32); float w = wet * mix(0.3, 1.0, pud);
          float fr = 0.04 + 0.62 * pow(clamp(1.0 - V.y, 0.0, 1.0), 5.0);
          vec3 sky = mix(uHor * 1.15, uZen, smoothstep(0.0, 0.55, V.y)); 
          if(uMirrorOn > 0.5){ vec2 uv = vM.xy / vM.w; vec2 r = (vec2(n(vW.xz * 3.1), n(vW.xz * 2.7 + 9.0)) - 0.5) * mix(0.035, 0.006, pud); vec3 m = vec3(0.0); float sp = mix(0.016, 0.003, pud); for(int k = 0; k < 4; k++) m += texture(uMirror, uv + r + vec2(0.0, (float(k) - 1.0) * sp)).rgb; sky = min(m * 0.25, vec3(2.5)); }
          c = mix(c, c * 0.72, pud * wet) + sky * fr * w * 1.1;
        }
        float f = 1.0 - exp(-uFogD * uFogD * dist * dist); o = vec4(mix(c, uFog, f), 1.0);
      }`,
  });
}
