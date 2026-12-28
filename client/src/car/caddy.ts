import type { CarSpec } from '@shared/cars.ts';
import { smoothstep } from '@shared/math.ts';
import type { Boxy } from './boxy.ts';
import type { C } from './skin.ts';

/** The Bárdi Autó delivery van: a VW Caddy panel van (2010 to 2015 face) in the parts chain's white, blue and red. Drawn after photos of the real fleet. */
export function caddyShape(s: CarSpec): Boxy {
  const wb = s.wheelbase, w = s.width / 2, H = s.height, zf = wb / 2 + 0.88, zr = -wb / 2 - 0.845;
  return {
    zf, zr, H, w, L: zf - zr, Ra: s.wheelRadius + 0.05, sill: 0.27, low: 0.24, rc: 0.1, crown: 0.045, roundF: 0.3, roundR: 0.07, taperF: 0.06, tumble: 0.13, tumbleY: 1.02,
    top: [[zf, 0.88], [zf - 0.07, 0.925], [zf - 0.3, 0.985], [zf - 0.6, 1.035], [1.3, 1.07], [0.4, 1.66], [0.24, 1.71], [-0.1, 1.77], [-0.6, H], [zr + 0.7, 1.8], [zr + 0.2, 1.75], [zr, 1.7]],
    nose: (y) => (y < 0.32 ? -0.06 : y < 0.62 ? 0 : -0.03 - 0.08 * smoothstep(0.62, 0.88, y)), tail: (y) => (y < 0.57 ? 0 : -0.05 - 0.1 * smoothstep(1.0, 1.72, y)),
    left: [[-0.02, 1.22, 1.12, 1.58]], right: [[-0.02, 1.22, 1.12, 1.58]], front: [], rear: [], screen: [0.38, 1.3, 0.92],
    headPoly: [[0.42, 0.665], [0.79, 0.66], [0.835, 0.87], [0.55, 0.8]], bulbs: [[0.7, 0.765, 0.068], [0.565, 0.73, 0.045]], tailPoly: [[0.755, 0.79], [0.865, 0.79], [0.86, 1.14], [0.755, 1.14]], doors: [],
    cab: { mirror: [1.03, 1.16], handle: [0.05, 0.96], slide: -0.21, strip: [0.65, -0.03, 1.74], rail: [1.0, -1.49, 0.9], rear: 0.92, shift: [-0.08, -0.12, -0.62], bulk: [1.12, 1.1], beacon: false },
    sign: { z0: zf - 0.3, z1: zf - 0.76, half: 0.52, y: SIGN.y, w: SIGN.w, h: SIGN.h },
  };
}

const RED = '#e5262d', WHITE = '#ffffff';
export const word = (c: C, s: string, x: number, y: number, size: number, width: number, color = WHITE, bold = 0.05, font = '800') => { c.save(); c.translate(x, y); c.scale(0.01, -0.01); c.font = `${font} ${size * 100}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.fillStyle = c.strokeStyle = color; const k = (width * 100) / c.measureText(s).width; c.scale(k, 1); c.lineWidth = size * 100 * bold; if (bold) c.strokeText(s, 0, 0); c.fillText(s, 0, 0); c.restore(); };
/** Company sign, y up, centred on (x, y): BÁRDI on blue beside AUTÓ on a red panel, or one above the other. `W` is the full width. */
export function bardi(c: C, x: number, y: number, W: number, blue: string, flip = 1, stacked = false) {
  c.save(); c.translate(x, y); c.scale(W * flip, W); c.fillStyle = blue;
  if (stacked) { c.transform(1, 0, 0.35, 1, 0, 0); c.fillRect(-0.42, -0.25, 0.84, 0.5); c.fillStyle = RED; c.fillRect(-0.4, -0.23, 0.8, 0.225); word(c, 'BÁRDI', 0, 0.105, 0.2, 0.62); word(c, 'AUTÓ', 0, -0.13, 0.2, 0.62); }
  else { c.fillRect(-0.5, -0.13, 1, 0.26); c.fillStyle = RED; c.fillRect(0.015, -0.108, 0.463, 0.216); word(c, 'BÁRDI', -0.243, -0.012, 0.18, 0.41); word(c, 'AUTÓ', 0.247, -0.012, 0.18, 0.38); }
  c.restore();
}

export type Draw = { v: { paint: string; paint2: string }; live: boolean; line: string };
/** One flank, in metres: X(z) runs from the nose back, y is up, f is -1 where text must be mirrored. */
export function caddySide(a: C, X: (z: number) => number, f: number, left: boolean, L: number, Ra: number, { v, live, line }: Draw) {
  const poly = (col: string, ...p: number[]) => { a.fillStyle = col; a.beginPath(); for (let i = 0; i < p.length; i += 2) a.lineTo(X(p[i]), p[i + 1]); a.closePath(); a.fill(); };
  if (!live) return;
  // Blue lightning climbing over the back wheel, cut by a red and a pale grey bar.
  poly(v.paint2, -2.3, 1.8, -2.02, 1.62, -1.42, 1.2, -1.3, 1.02, -1.17, 1.0, -1.02, 0.845, -1.22, 0.845, -0.5, 0.41, -2.3, 0.41);
  poly(RED, -0.4, 1.155, -1.46, 1.155, -1.34, 1.01, -0.26, 1.01); poly('#cfd3d9', -1.12, 1.235, -1.8, 1.235, -1.66, 1.085, -0.98, 1.085);
  poly(RED, -2.3, 0.86, -1.7, 0.5, -2.3, 0.5); poly(RED, 1.86, 0.84, 1.36, 0.84, 0.94, 1.08, 1.24, 1.12);
  bardi(a, X(-1.0), 1.43, 1.12, v.paint2, f);
  const gx = X(-0.36); a.fillStyle = '#17924a'; a.beginPath(); a.arc(gx + (left ? 0 : 0.36), 0.83, 0.062, 0, 7); a.fill(); a.save(); a.translate(gx + 0.23 * 1, 0.825); a.scale(f, 1); if (!left) a.translate(0.09, 0); word(a, '1415', 0, 0, 0.15, 0.27, '#17924a', 0); a.restore();
  a.strokeStyle = line;
}
/** Shut lines, bumper ends, lamp corners and window frame of one flank. Goes over the livery and the grime. */
export function caddyPanels(a: C, X: (z: number) => number, left: boolean, L: number, Ra: number, line: string) {
  const path = (...p: number[]) => { a.beginPath(); for (let i = 0; i < p.length; i += 2) a.lineTo(X(p[i]), p[i + 1]); };
  a.fillStyle = '#08080c'; path(-0.06, 1.09, -0.02, 1.62, 0.5, 1.64, 1.24, 1.1); a.closePath(); a.fill();
  a.strokeStyle = line; a.lineWidth = 0.011; path(1.0, 1.08, 0.96, 0.6, 0.93, 0.33, -0.1, 0.33, -0.13, 1.0, -0.06, 1.68); a.stroke();
  if (left) { a.strokeStyle = 'rgba(6,6,14,0.55)'; a.beginPath(); a.roundRect(X(-1.68), 0.84, 0.19, 0.16, 0.03); a.stroke(); } else { path(-0.13, 0.33, -0.98, 0.33, -0.98, 0.7, -1.04, 1.0, -1.02, 1.7, -0.06, 1.7); a.stroke(); }
  a.strokeStyle = 'rgba(6,6,14,0.3)'; path(-1.98, 0.6, -2.0, 1.7); a.stroke(); a.strokeStyle = 'rgba(255,255,255,0.3)'; path(1.7, 0.9, -2.1, 0.985); a.stroke();
  a.fillStyle = '#24262b'; a.fillRect(0, 0.18, X(1.34 + Ra - 0.02), 0.475); a.fillRect(X(-1.34 - Ra + 0.02), 0.18, 1, 0.39); a.strokeStyle = 'rgba(6,6,14,0.5)'; a.beginPath(); a.moveTo(0, 0.655); a.lineTo(X(1.7), 0.655); a.stroke();
  a.fillStyle = '#9aa4b6'; a.beginPath(); a.moveTo(0, 0.665); a.lineTo(0.14, 0.69); a.lineTo(0.4, 0.885); a.lineTo(0.1, 0.88); a.lineTo(0, 0.87); a.closePath(); a.fill(); a.strokeStyle = '#0a0a10'; a.lineWidth = 0.018; a.stroke(); a.fillStyle = '#3b414e'; a.beginPath(); a.moveTo(0.03, 0.7); a.lineTo(0.13, 0.72); a.lineTo(0.27, 0.84); a.lineTo(0.05, 0.84); a.fill();
  a.fillStyle = '#ff8a1e'; a.fillRect(X(1.07), 0.86, 0.075, 0.032); a.fillStyle = '#b3142a'; a.fillRect(L - 0.1, 0.79, 0.1, 0.35); a.fillStyle = '#dcdfe6'; a.fillRect(L - 0.1, 0.915, 0.1, 0.12); a.lineWidth = 0.011;
}
/** Where on the nose sheet the bonnet sign is kept: above the grille there is no bodywork, so the space is free. */
const SIGN = { y: 1.4, w: 1.5, h: 0.62 };
export function caddyNose(c: C, { v, live }: Draw) {
  c.fillStyle = '#24262b'; c.fillRect(-1, 0, 2, 0.655); c.fillStyle = '#08080c'; c.beginPath(); c.moveTo(-0.4, 0.67); c.lineTo(0.4, 0.67); c.lineTo(0.53, 0.8); c.lineTo(-0.53, 0.8); c.fill();
  c.fillStyle = '#4b505b'; for (let i = 0; i < 3; i++) c.fillRect(-0.42 - i * 0.035, 0.69 + i * 0.036, 0.84 + i * 0.07, 0.009);
  c.fillStyle = '#08080b'; c.beginPath(); c.moveTo(-0.5, 0.36); c.lineTo(0.5, 0.36); c.lineTo(0.46, 0.25); c.lineTo(-0.46, 0.25); c.fill(); c.fillStyle = '#30333b'; for (let i = 0; i < 3; i++) c.fillRect(-0.48, 0.275 + i * 0.027, 0.96, 0.008); c.fillStyle = '#17181d'; for (const s of [1, -1]) { c.beginPath(); c.moveTo(s * 0.54, 0.36); c.lineTo(s * 0.8, 0.38); c.lineTo(s * 0.74, 0.28); c.lineTo(s * 0.54, 0.26); c.fill(); }
  c.fillStyle = '#9aa4b6'; for (const s of [1, -1]) { c.beginPath(); c.moveTo(s * 0.76, 0.665); c.lineTo(s, 0.665); c.lineTo(s, 0.872); c.lineTo(s * 0.8, 0.872); c.fill(); }
  c.fillStyle = v.paint; c.fillRect(-1, 1, 2, 1); if (live) bardi(c, 0, SIGN.y, 1.42, v.paint2, 1, true);
}
/** The back: two unequal doors, the larger one on the left with the plate, handle and sign. */
export function caddyTail(c: C, { v, live, line }: Draw) {
  if (live) for (const s of [1, -1]) { c.fillStyle = v.paint2; c.beginPath(); c.moveTo(s, 1.72); c.lineTo(s * 0.77, 1.45); c.lineTo(s * 0.72, 0.5); c.lineTo(s, 0.5); c.fill(); c.fillStyle = RED; c.beginPath(); c.moveTo(s, 0.86); c.lineTo(s * 0.72, 0.68); c.lineTo(s * 0.72, 0.5); c.lineTo(s, 0.5); c.fill(); }
  if (live) { bardi(c, 0.14, 1.36, 0.72, v.paint2); word(c, 'www.bardiauto.hu', 0.14, 1.16, 0.1, 0.6, '#2a2e70', 0); word(c, '1415', -0.5, 1.36, 0.17, 0.29, '#17924a', 0); }
  c.fillStyle = '#24262b'; c.fillRect(-1, 0, 2, 0.57); c.strokeStyle = line; c.lineWidth = 0.013; c.strokeRect(-0.72, 0.6, 1.44, 1.06); c.beginPath(); c.moveTo(-0.26, 0.6); c.lineTo(-0.26, 1.66); c.stroke(); c.fillStyle = '#101116'; c.fillRect(-0.05, 0.6, 0.12, 0.05);
  c.strokeStyle = 'rgba(6,6,14,0.28)'; c.beginPath(); c.roundRect(-0.2, 1.08, 0.85, 0.5, 0.07); c.roundRect(-0.68, 1.08, 0.36, 0.5, 0.06); c.stroke();
}
