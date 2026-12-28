import type { CarSpec } from '@shared/cars.ts';
import { smoothstep } from '@shared/math.ts';
import type { Boxy } from './boxy.ts';
import { word, type Draw } from './caddy.ts';
import type { C } from './skin.ts';

/** The GLS courier's van: a high-roof Mercedes Sprinter in white with the orange arrow, as seen all over Hungary. Drawn after photos. */
export function sprinterShape(s: CarSpec): Boxy {
  const wb = s.wheelbase, w = s.width / 2, H = s.height, zf = wb / 2 + 1.0, zr = -wb / 2 - 1.195;
  return {
    zf, zr, H, w, L: zf - zr, Ra: s.wheelRadius + 0.06, sill: 0.34, low: 0.3, rc: 0.13, crown: 0.045, roundF: 0.25, roundR: 0.05, taperF: 0.06, tumble: 0.13, tumbleY: 1.2,
    top: [[zf, 1.08], [zf - 0.08, 1.14], [zf - 0.3, 1.22], [zf - 0.6, 1.3], [zf - 0.78, 1.35], [zf - 1.5, 2.02], [zf - 1.64, 2.13], [zf - 1.95, 2.35], [zf - 2.3, 2.48], [zf - 2.9, H], [zr + 0.4, H - 0.01], [zr, H - 0.06]],
    nose: (y) => (y < 0.38 ? -0.05 : y < 0.75 ? 0 : -0.03 - 0.07 * smoothstep(0.75, 1.1, y)), tail: (y) => (y < 0.56 ? 0 : -0.05 - 0.05 * smoothstep(1.3, 2.5, y)),
    left: [[0.62, 1.96, 1.3, 1.92]], right: [[0.62, 1.96, 1.3, 1.92]], front: [], rear: [], screen: [zf - 1.48, zf - 0.78, 0.92],
    headPoly: [[0.54, 0.8], [0.88, 0.79], [0.915, 1.1], [0.67, 1.03]], bulbs: [[0.8, 0.945, 0.07], [0.69, 0.89, 0.045]], tailPoly: [[0.87, 0.8], [0.975, 0.8], [0.97, 1.34], [0.87, 1.34]], doors: [],
    cab: { mirror: [1.88, 1.42], handle: [0.74, 1.1], slide: 0.3, strip: [0.7, 0, 2.7], rail: [1.22, -1.65, 1.8], rear: 1.05, shift: [0.05, 0.17, 0.29], bulk: [1.42, 1.7], beacon: true },
    sign: { z0: zf - 1.62, z1: zf - 1.94, half: 0.46, y: 1.9, w: 1.4, h: 0.62 },
  };
}

const ORANGE = '#f6a400', DARK = '#24262b';
/** The courier's sign, y up, centred on (x, y), `W` wide: an arrow curling up out of a crescent, then the three letters. */
export function gls(c: C, x: number, y: number, W: number, blue: string, flip = 1) {
  c.save(); c.translate(x, y); c.scale(W * flip, W); c.fillStyle = ORANGE; c.beginPath(); c.moveTo(-0.3, 0.139); c.lineTo(-0.006, 0.139); c.lineTo(-0.058, -0.175); c.lineTo(-0.133, -0.175); c.lineTo(-0.112, -0.008);
  c.bezierCurveTo(-0.2, -0.21, -0.43, -0.2, -0.49, -0.03); c.bezierCurveTo(-0.52, 0.07, -0.45, 0.16, -0.37, 0.186); c.bezierCurveTo(-0.44, 0.13, -0.49, 0.06, -0.45, -0.02); c.bezierCurveTo(-0.41, -0.09, -0.29, -0.08, -0.203, 0.042); c.lineTo(-0.253, 0.042); c.closePath(); c.fill();
  word(c, 'GLS', 0.255, -0.018, 0.4, 0.49, blue, 0.02, 'italic 800'); c.restore();
}
export function sprinterSide(a: C, X: (z: number) => number, f: number, left: boolean, L: number, Ra: number, { v, live }: Draw) {
  if (!live) return; gls(a, X(-1.22), 1.83, 2.3, v.paint2, f);
  // Parcel point sticker low on the load side.
  const x = X(-0.35); a.save(); a.translate(x, 0.98); a.scale(f, 1); a.fillStyle = v.paint2; a.fillRect(-0.5, -0.12, 1, 0.14); a.fillStyle = ORANGE; a.fillRect(-0.22, 0.02, 0.72, 0.1); a.fillStyle = '#8f93d6'; a.beginPath(); a.moveTo(-0.46, -0.02); a.lineTo(-0.27, -0.05); a.lineTo(-0.25, 0.14); a.lineTo(-0.36, 0.18); a.lineTo(-0.47, 0.15); a.fill();
  word(a, 'CsomagPONT', 0.13, 0.065, 0.1, 0.52, '#23265f', 0); word(a, 'Csomagfeladás, átvétel, szállítás', 0, -0.055, 0.075, 0.9, '#ffffff', 0); a.restore();
}
export function sprinterPanels(a: C, X: (z: number) => number, left: boolean, L: number, Ra: number, line: string) {
  const path = (...p: number[]) => { a.beginPath(); for (let i = 0; i < p.length; i += 2) a.lineTo(X(p[i]), p[i + 1]); };
  a.fillStyle = '#08080c'; path(0.57, 1.27, 0.6, 1.95, 1.3, 1.97, 2.0, 1.28); a.closePath(); a.fill();
  a.fillStyle = DARK; a.fillRect(0, 0.6, L, 0.19); a.fillRect(0, 0.2, X(1.8325 + Ra - 0.02), 0.55); a.fillRect(X(-1.8325 - Ra + 0.02), 0.2, 2, 0.36);
  a.strokeStyle = line; a.lineWidth = 0.012; path(1.99, 1.24, 1.95, 0.95); a.stroke(); path(1.36, 0.4, 0.52, 0.4, 0.5, 2.06); a.stroke();
  if (left) a.strokeRect(X(0.42), 0.98, 0.17, 0.17); else { path(0.46, 0.4, -0.78, 0.4, -0.8, 2.3, 0.46, 2.3, 0.46, 0.4); a.stroke(); }
  // Pressed panels of the load space and the seam under the raised roof.
  a.strokeStyle = 'rgba(6,6,14,0.26)'; for (const [p, q] of [[0.34, -0.7], [-0.9, -2.8]]) { a.beginPath(); a.roundRect(X(p), 1.3, p - q, 0.93, 0.08); a.stroke(); } path(0.9, 2.31, -2.98, 2.34); a.stroke(); a.strokeStyle = 'rgba(255,255,255,0.3)'; path(2.5, 1.2, -3, 1.24); a.stroke();
  a.fillStyle = '#9aa4b6'; a.beginPath(); a.moveTo(0, 0.79); a.lineTo(0.16, 0.81); a.lineTo(0.42, 1.09); a.lineTo(0.1, 1.11); a.lineTo(0, 1.1); a.closePath(); a.fill(); a.strokeStyle = '#0a0a10'; a.lineWidth = 0.018; a.stroke(); a.fillStyle = '#3b414e'; a.beginPath(); a.moveTo(0.03, 0.84); a.lineTo(0.14, 0.86); a.lineTo(0.28, 1.04); a.lineTo(0.05, 1.06); a.fill();
  a.fillStyle = '#ff8a1e'; for (const z of [1.3, 0.2, -1.05, -2.6]) a.fillRect(X(z), 0.67, 0.08, 0.045); a.fillStyle = '#b3142a'; a.fillRect(L - 0.09, 0.8, 0.09, 0.54); a.fillStyle = '#dcdfe6'; a.fillRect(L - 0.09, 0.99, 0.09, 0.19); a.lineWidth = 0.011;
}
export function sprinterNose(c: C, { v, live }: Draw) {
  c.fillStyle = DARK; c.fillRect(-1.1, 0, 2.2, 0.775); c.fillStyle = '#c3c8d1'; c.beginPath(); c.moveTo(-0.41, 0.72); c.lineTo(0.41, 0.72); c.lineTo(0.56, 1.05); c.lineTo(-0.56, 1.05); c.fill(); c.fillStyle = '#08080c'; c.beginPath(); c.moveTo(-0.385, 0.745); c.lineTo(0.385, 0.745); c.lineTo(0.52, 1.025); c.lineTo(-0.52, 1.025); c.fill();
  c.fillStyle = '#7d8390'; for (let i = 0; i < 3; i++) c.fillRect(-0.41 - i * 0.04, 0.79 + i * 0.075, 0.82 + i * 0.08, 0.022);
  c.fillStyle = '#08080b'; c.beginPath(); c.roundRect(-0.52, 0.36, 1.04, 0.12, 0.03); c.fill(); c.fillStyle = '#30333b'; for (let i = 0; i < 3; i++) c.fillRect(-0.5, 0.385 + i * 0.032, 1, 0.009); for (const s of [1, -1]) { c.fillStyle = '#101116'; c.beginPath(); c.arc(s * 0.76, 0.47, 0.07, 0, 7); c.fill(); c.fillStyle = '#b9c0cd'; c.beginPath(); c.arc(s * 0.76, 0.47, 0.045, 0, 7); c.fill(); }
  c.fillStyle = '#9aa4b6'; for (const s of [1, -1]) { c.beginPath(); c.moveTo(s * 0.86, 0.79); c.lineTo(s * 1.1, 0.79); c.lineTo(s * 1.1, 1.1); c.lineTo(s * 0.9, 1.1); c.fill(); }
  c.fillStyle = v.paint; c.fillRect(-1.1, 1.3, 2.2, 1.3); if (live) gls(c, 0, 1.9, 1.3, v.paint2);
}
/** Two equal doors; the plate sits low on the left one. */
export function sprinterTail(c: C, { v, live, line }: Draw) {
  if (live) { gls(c, 0, 1.98, 1.3, v.paint2); word(c, 'gls-group.com', 0.42, 1.52, 0.12, 0.56, v.paint2, 0); word(c, 'CsomagPONT', -0.42, 1.52, 0.12, 0.52, v.paint2, 0); }
  c.fillStyle = DARK; c.fillRect(-1.1, 0, 2.2, 0.56); c.strokeStyle = line; c.lineWidth = 0.013; c.strokeRect(-0.84, 0.59, 1.68, 1.83); c.beginPath(); c.moveTo(0, 0.59); c.lineTo(0, 2.42); c.stroke(); c.strokeStyle = 'rgba(6,6,14,0.24)'; for (const s of [-0.8, 0.06]) { c.beginPath(); c.roundRect(s, 1.38, 0.74, 0.93, 0.07); c.stroke(); }
}
