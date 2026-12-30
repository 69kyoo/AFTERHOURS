import * as THREE from 'three';
import { Geo } from '../render/geo.ts';
import { at, hasParts, stamp } from './parts.ts';

export interface WheelSpec { design: number; R: number; rim: number; width: number; dish: number; stretch: number; color: string; lip: string; /** Brake level, for the disc behind the spokes. */ brake?: number }
type RGBA = [number, number, number, number];
const rgba = (h: string, g: number, k = 1): RGBA => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k, g]; };

/** One merged wheel around local x, outer face towards +x. All eight rim designs share the barrel, lip and tyre. */
export function buildWheel(s: WheelSpec, lod: 0 | 1 | 2): THREE.BufferGeometry {
  const g = new Geo(), seg = [28, 16, 9][lod], hw = s.width / 2, rr = s.rim, R = s.R, tw = hw * (1 - s.stretch * 0.22), side: RGBA = [0.02, 0.02, 0.025, 0.12], tread: RGBA = [0.03, 0.03, 0.036, 0.05];
  g.latheX(lod === 2 ? [[hw, rr], [tw, R], [-tw, R], [-hw, rr]] : [[hw, rr + 0.004], [hw * 1.02, lerp(rr, R, 0.45)], [tw, R - 0.012], [tw * 0.86, R], [-tw * 0.86, R], [-tw, R - 0.012], [-hw, rr]], seg, [side, side, side, tread, side, side]);
  const lip = rgba(s.lip, 1), col = rgba(s.color, 0.85), dark = rgba(s.color, 0.3, 0.22), depth = 0.012 + s.dish * Math.min(0.135, s.width * 0.55), face = hw - depth;
  g.latheX([[hw, rr + 0.006], [hw + 0.004, rr - 0.006], [hw - 0.012, rr - 0.018], [face, rr - 0.03 - s.dish * 0.012]], seg, [lip, lip, lip]);
  g.latheX([[face, rr - 0.035], [-hw * 0.7, rr - 0.05]], seg, [dark]);
  if (lod === 2) { g.col = col; for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, b = ((i + 0.55) / seg) * 6.2832; g.tri([face, 0, 0], [face, Math.cos(a) * rr * 0.93, Math.sin(a) * rr * 0.93], [face, Math.cos(b) * rr * 0.93, Math.sin(b) * rr * 0.93]); } return g.build(40); }
  if (lod === 0 && hasParts()) { // spokes, hub, nuts and disc from the part library
    g.normals(35); const k = (rr - 0.028) / 0.2, look = { accent: { hex: s.color, gloss: 0.85 }, alu: { hex: s.color, gloss: 0.85 } };
    stamp(g, `rim_${s.design}`, { m: at(face, 0, 0, 0, 0, 0, [0.8 + k * 0.2, k, k]), look }); stamp(g, `disc_${s.brake ?? 0}`, { m: at(face - 0.068, 0, 0, 0, 0, 0, [1, rr * 0.74, rr * 0.74]) }); return g.build();
  }
  // Brake disc
  const disc: RGBA = [0.32, 0.32, 0.36, 0.7]; g.latheX([[face - 0.055, 0.06], [face - 0.055, rr * 0.7], [face - 0.075, rr * 0.7]], Math.min(20, seg), [disc, disc]); // facing out
  const r1 = rr - 0.03;
  // Spokes are tapered wedges from hub to rim; the face cone pulls the hub inwards.
  const hubX = face - 0.018, spoke = (a: number, w0: number, w1: number, r0: number, rEnd: number, x0: number, x1: number, th: number, twist = 0) => {
    const c = Math.cos, n = Math.sin, P = (r: number, o: number, x: number, t: number): [number, number, number] => { const q = a + t; return [x, c(q) * r - n(q) * o, n(q) * r + c(q) * o]; };
    const a0 = P(r0, -w0, x0, 0), a1 = P(r0, w0, x0, 0), b0 = P(rEnd, -w1, x1, twist), b1 = P(rEnd, w1, x1, twist), A0 = P(r0, -w0, x0 - th, 0), A1 = P(r0, w0, x0 - th, 0), B0 = P(rEnd, -w1, x1 - th, twist), B1 = P(rEnd, w1, x1 - th, twist);
    g.quad(a0, b0, b1, a1); g.quad(A0, B0, b0, a0); g.quad(a1, b1, B1, A1);
  };
  g.col = col; const N = (n: number, f: (a: number, i: number) => void) => { for (let i = 0; i < n; i++) f((i / n) * Math.PI * 2, i); };
  switch (s.design) {
    case 0: N(5, (a) => { spoke(a, 0.034, 0.024, 0.03, r1, hubX, face, 0.03); spoke(a, 0.014, 0.01, 0.05, r1 * 0.97, hubX + 0.006, face + 0.004, 0.01); }); break;
    case 1: N(6, (a) => spoke(a, 0.024, 0.018, 0.035, r1, hubX, face, 0.035)); break;
    case 2: N(14, (a) => { spoke(a, 0.006, 0.006, 0.05, r1, hubX, face, 0.012, 0.28); spoke(a, 0.006, 0.006, 0.05, r1, hubX, face, 0.012, -0.28); }); break;
    case 3: g.latheX([[hubX + 0.006, 0.05], [face + 0.008, r1 * 0.99]], seg, [col]); g.col = dark; N(18, (a) => spoke(a, 0.006, 0.013, r1 * 0.55, r1 * 0.92, face + 0.005, face + 0.012, 0.004, 0.12)); break;
    case 4: N(10, (a, i) => spoke(a + (i % 2 ? -0.13 : 0.13), 0.011, 0.009, 0.045, r1, hubX, face, 0.028)); break;
    case 5: N(3, (a) => { spoke(a, 0.06, 0.036, 0.02, r1, hubX, face, 0.035); g.col = dark; spoke(a, 0.024, 0.012, 0.06, r1 * 0.85, hubX + 0.004, face + 0.003, 0.004); g.col = col; }); break;
    case 6: N(7, (a) => spoke(a, 0.02, 0.026, 0.035, r1, hubX, face, 0.03, 0.05)); break;
    case 7: g.latheX([[hubX + 0.01, 0.04], [face - 0.01, r1 * 0.6], [face - 0.004, r1 * 0.72], [face - 0.02, r1]], seg, [col, col, col]); g.col = [0.01, 0.01, 0.014, 0.05]; N(10, (a) => spoke(a, 0.013, 0.015, r1 * 0.77, r1 * 0.9, face - 0.0, face - 0.006, 0.002)); break;
  }
  g.col = col; g.latheX([[hubX + 0.012, 0.0], [hubX + 0.012, 0.032], [hubX + 0.004, 0.052], [hubX - 0.03, 0.055]], Math.max(8, seg >> 1), [lip, col, col]);
  if (lod === 0) { g.col = [0.75, 0.76, 0.8, 1]; N(5, (a) => { const y = Math.cos(a + 0.6) * 0.041, z = Math.sin(a + 0.6) * 0.041; g.tube([hubX, y, z], [hubX + 0.02, y, z], 0.006, 0.005, 5); }); }
  return g.build(35);
}
/** Red four-pot caliper for a rim of radius 1, hugging the disc. */
export function buildCaliper(color = '#c4161f') { const g = new Geo(), n = 6, P = (i: number, r: number, x: number): [number, number, number] => { const a = -0.42 + (i / n) * 0.84; return [x, Math.sin(a) * r, Math.cos(a) * r]; }; g.color(color, 0.9); for (const [r0, x0, r1, x1] of [[0.5, 0.03, 0.8, 0.03], [0.8, 0.03, 0.8, -0.03], [0.5, -0.03, 0.5, 0.03]]) g.grid(n, 1, (i, j) => P(i, j ? r1 : r0, j ? x1 : x0)); for (const i of [0, n]) g.quad(P(i, 0.5, 0.03), P(i, 0.8, 0.03), P(i, 0.8, -0.03), P(i, 0.5, -0.03)); return g.build(40); }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
