import * as THREE from 'three';
import { globalTime, NIGHT } from '../render/lit.ts';

/** Purple night dome: gradient, drifting cloud lit by the city, stars, moon and a distant skyline with lit windows. */
export function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uT: globalTime, uZen: { value: NIGHT.zenith }, uHor: { value: NIGHT.horizon }, uFog: { value: NIGHT.fog } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position*10.0,1.0); gl_Position = p; }',
    fragmentShader: `varying vec3 d; uniform float uT; uniform vec3 uZen, uHor, uFog; float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 r = normalize(d); float y = r.y; float az = atan(r.z, r.x); vec3 c = mix(uHor, uZen, smoothstep(0.0,0.62,y)); c = mix(uFog, c, smoothstep(0.0,0.07,y)); c += vec3(0.42,0.2,0.1)*exp(-max(y,0.0)*9.0)*0.3*smoothstep(-0.005,0.03,y);
        if(y > 0.01){ vec2 q = r.xz/(y+0.16)*1.5 + uT*0.004; float cl = n(q)*0.5+n(q*2.1)*0.28+n(q*4.7)*0.15+n(q*9.0)*0.07; cl = smoothstep(0.46,0.8,cl); c = mix(c, mix(vec3(0.3,0.16,0.33),vec3(0.09,0.06,0.17),smoothstep(0.0,0.6,y)), cl*0.75);
          vec2 g = vec2(az*70.0, y*110.0); float s = h(floor(g)); vec2 f = fract(g)-0.5; c += vec3(0.8,0.85,1.0)*step(0.985,s)*smoothstep(0.05+0.16*fract(s*777.0),0.0,length(f))*(1.0-cl)*smoothstep(0.1,0.4,y)*(0.6+0.4*sin(uT*2.0+s*90.0)); vec3 md = normalize(vec3(-0.45,0.42,0.6)); float mo = dot(r,md); c += vec3(0.9,0.88,1.0)*smoothstep(0.99925,0.9994,mo)*0.95 + vec3(0.35,0.3,0.55)*pow(max(mo,0.0),220.0)*0.6; }
        if(y < 0.0) c = uFog; float x = az/6.28318*150.0, id = floor(x), hh = 0.018+0.035*h(vec2(id,3.0))*step(0.35,h(vec2(id,7.0))); if(y < hh && y > -0.012){ vec3 b = uFog*0.62; vec2 w = vec2(fract(x)*7.0, y*340.0); float on = step(0.76,h(floor(w)+id*13.0))*step(0.25,fract(w.x))*step(0.35,fract(w.y)); b += vec3(1.0,0.72,0.36)*on*0.42*smoothstep(0.0,0.01,y); c = b; }
        gl_FragColor = vec4(c,1.0); }` }));
  m.frustumCulled = false; m.renderOrder = -10; return m;
}
