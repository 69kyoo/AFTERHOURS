import type { CarId } from '@shared/cars.ts';
import type { Geo, V3 } from '../render/geo.ts';
import { cat } from './faces.ts';
import type { C } from './skin.ts';

/**
 * Makers' emblems and model lettering, redrawn as simple shapes. They get their own high-resolution corner of the paint
 * atlas (right of the swatch strip), because at nose resolution a badge would be a ten-pixel smudge.
 */
type Mark = 'nissan' | 'bmw' | 'honda' | 'subaru' | 'mercedes' | 'suzuki' | 'fiat' | 'vw' | 'volvo' | 'toyota' | 'hellcat' | 'jeep' | 'skoda' | 'daewoo' | 'lada' | 'opel';
/** Emblem, lettering on the tail (left, right), and where things sit: height and radius at the front and the back. */
interface Badge { mark: Mark; left: string; right: string; front?: [number, number]; rear: [number, number]; text: number; ink?: string; font?: string; tint?: string; /** Centre of the lettering as a share of the half width. */ tx?: number; /** Sideways shift of the tail emblem, for doors that split in the middle. */ rearX?: number }
export const BADGES: Partial<Record<CarId, Badge>> = {
  raijin: { mark: 'nissan', left: 'SKYLINE', right: 'GT-R', front: [0.66, 0.046], rear: [0.88, 0.04], text: 0.925 },
  falke: { mark: 'bmw', left: '', right: '328i', front: [0.708, 0.036], rear: [0.88, 0.04], text: 0.83, tx: 0.31 },
  suzume: { mark: 'honda', left: 'CIVIC', right: 'TYPE R', front: [0.645, 0.05], rear: [0.86, 0.05], text: 0.83, tx: 0.36, tint: '#c4121f' },
  kitsune: { mark: 'nissan', left: 'NISSAN', right: '200SX', front: [0.57, 0.04], rear: [0.875, 0.036], text: 0.62 },
  boreal: { mark: 'subaru', left: 'IMPREZA', right: 'WRX STi', front: [0.643, 0.052], rear: [0.9, 0.046], text: 0.82, tx: 0.31, ink: '#f04a8c' },
  stern: { mark: 'mercedes', left: '', right: '500 SEC', front: [0.632, 0.072], rear: [0.89, 0.04], text: 0.86 },
  tofu: { mark: 'suzuki', left: 'SUZUKI', right: 'WAGON R+', front: [0.728, 0.062], rear: [0.93, 0.05], text: 0.93 },
  tsubame: { mark: 'suzuki', left: 'SUZUKI', right: 'SWIFT', front: [0.695, 0.066], rear: [0.92, 0.058], text: 0.87 },
  virgola: { mark: 'fiat', left: 'PUNTO', right: 'GT', front: [0.595, 0.048], rear: [0.88, 0.042], text: 0.86 },
  arany: { mark: 'vw', left: 'PASSAT', right: '1.9 PDTDI', front: [0.622, 0.066], rear: [0.936, 0.044], text: 0.925, tx: 0.42, font: '700' },
  supra: { mark: 'toyota', left: 'TOYOTA', right: 'SUPRA', front: [0.612, 0.042], rear: [0.9, 0.036], text: 0.64, tx: 0.36, tint: '#dde1ea' },
  charger: { mark: 'hellcat', left: 'CHARGER', right: 'SRT', front: [0.685, 0.05], rear: [0.93, 0.05], text: 0.76, tx: 0.5 },
  challenger: { mark: 'hellcat', left: 'CHALLENGER', right: 'HELLCAT', front: [0.72, 0.05], rear: [0.73, 0.046], text: 0.76, tx: 0.58 },
  trackhawk: { mark: 'jeep', left: 'GRAND CHEROKEE', right: 'TRACKHAWK', front: [0.985, 0.05], rear: [1.11, 0.075], text: 0.77, tx: 0.52, font: '700' },
  m5: { mark: 'bmw', left: '', right: 'M5', front: [0.735, 0.034], rear: [0.955, 0.038], text: 0.9, tx: 0.36 },
  octavia: { mark: 'skoda', left: 'OCTAVIA', right: 'RS', front: [0.745, 0.044], rear: [0.92, 0.05], text: 0.83, tx: 0.36, font: '700' },
  matiz: { mark: 'daewoo', left: 'DAEWOO', right: 'MATIZ', front: [0.735, 0.05], rear: [0.9, 0.05], text: 0.8, tx: 0.36, font: '700' },
  golf4: { mark: 'vw', left: 'GOLF', right: 'R32', front: [0.65, 0.066], rear: [0.88, 0.062], text: 0.72, tx: 0.36, font: '700' },
  golf5: { mark: 'vw', left: 'GOLF', right: 'GTI', front: [0.655, 0.07], rear: [0.92, 0.068], text: 0.74, tx: 0.34, font: '700' },
  golf6: { mark: 'vw', left: 'GOLF', right: 'GTD', front: [0.693, 0.066], rear: [0.92, 0.068], text: 0.74, tx: 0.34, font: '700' },
  golf7: { mark: 'vw', left: 'GOLF', right: 'R', front: [0.678, 0.064], rear: [0.905, 0.068], text: 0.73, tx: 0.34, font: '700' },
  lada: { mark: 'lada', left: 'LADA', right: '2107', front: [0.76, 0.042], rear: [0.84, 0.038], text: 0.57, tx: 0.5, font: '700' },
  astra: { mark: 'opel', left: 'ASTRA', right: '1.6 16V', front: [0.65, 0.05], rear: [0.88, 0.054], text: 0.8, tx: 0.4, font: '700' },
  kurier: { mark: 'vw', left: 'Transporter', right: 'TDI', front: [0.83, 0.105], rear: [1.0, 0.07], text: 1.0, font: '700' },
  bardi: { mark: 'vw', left: 'Caddy', right: 'TDI', front: [0.735, 0.082], rear: [1.02, 0.055], text: 0.99, font: '700' },
  gls: { mark: 'mercedes', left: 'SPRINTER', right: '316 CDI', front: [0.905, 0.12], rear: [1.2, 0.07], rearX: 0.2, text: 1.2, font: '600' },
  hajdu: { mark: 'volvo', left: 'VOLVO', right: 'CIVIS 12', front: [0.645, 0.085], rear: [1.44, 0.06], text: 1.25, ink: '#3a3e48' },
};
const SILVER = '#dde1ea';

/** Draws an emblem centred on the origin with radius 1, y down. */
function mark(c: C, m: Mark, bg: string, tint = SILVER) {
  const disc = (r: number, f: string) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }, ring = (r: number, w: number, s = SILVER) => { c.strokeStyle = s; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); };
  const poly = (f: string, ...p: number[]) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); }, word = (s: string, size: number, f: string, y = 0) => { c.save(); c.scale(0.01, 0.01); c.font = `800 ${size * 100}px "Barlow Condensed", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = f; c.fillText(s, 0, y * 100); c.restore(); };
  const line = (w: number, s: string, ...p: number[]) => { c.strokeStyle = s; c.lineWidth = w; c.lineJoin = 'miter'; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  disc(1.5, bg);
  if (m === 'nissan') { ring(0.72, 0.17); c.fillStyle = SILVER; c.fillRect(-0.98, -0.23, 1.96, 0.46); word('NISSAN', 0.52, '#14151b', 0.03); }
  else if (m === 'bmw') { disc(0.98, SILVER); disc(0.93, '#0c0c12'); for (let i = 0; i < 4; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#1f7ad1'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.58, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); c.fill(); } ring(0.6, 0.06); for (const [s, a] of [['B', -0.75], ['M', 0], ['W', 0.75]] as const) { c.save(); c.rotate(a); c.translate(0, -0.76); word(s, 0.36, '#fff', 0.02); c.restore(); } }
  else if (m === 'honda') { c.fillStyle = tint; c.beginPath(); c.roundRect(-0.88, -0.74, 1.76, 1.48, 0.26); c.fill(); c.strokeStyle = SILVER; c.lineWidth = 0.1; c.stroke(); for (const s of [1, -1]) poly(SILVER, s * 0.62, -0.58, s * 0.34, -0.58, s * 0.24, -0.1, s * 0.24, 0.12, s * 0.3, 0.58, s * 0.56, 0.58); c.fillStyle = SILVER; c.fillRect(-0.27, -0.12, 0.54, 0.26); }
  else if (m === 'subaru') { c.fillStyle = '#143a9c'; c.beginPath(); c.ellipse(0, 0, 0.98, 0.62, 0, 0, 7); c.fill(); c.strokeStyle = SILVER; c.lineWidth = 0.09; c.stroke(); for (const [x, y, r] of [[-0.5, -0.1, 0.27], [-0.02, -0.3, 0.14], [0.36, -0.22, 0.14], [0.62, 0.04, 0.14], [0.26, 0.2, 0.14], [-0.1, 0.24, 0.14]]) poly('#fff', x, y - r, x + r * 0.24, y - r * 0.24, x + r, y, x + r * 0.24, y + r * 0.24, x, y + r, x - r * 0.24, y + r * 0.24, x - r, y, x - r * 0.24, y - r * 0.24); }
  else if (m === 'mercedes') { ring(0.88, 0.13, tint); for (let i = 0; i < 3; i++) { c.save(); c.rotate((i * Math.PI * 2) / 3); poly(tint, 0, -0.9, 0.13, -0.075, -0.13, -0.075); poly('#8f95a4', 0, -0.9, 0.13, -0.075, 0, 0); c.restore(); } }
  else if (m === 'suzuki') poly(SILVER, 0.72, -0.5, 0.02, -0.95, -0.86, -0.3, 0.2, 0.38, -0.1, 0.56, -0.62, 0.2, -0.86, 0.38, -0.02, 0.95, 0.86, 0.3, -0.2, -0.38, 0.1, -0.56, 0.52, -0.3);
  else if (m === 'fiat') for (let i = 0; i < 5; i++) { const x = -0.78 + i * 0.36; poly(SILVER, x, 0.5, x + 0.2, 0.5, x + 0.42, -0.5, x + 0.22, -0.5); }
  else if (m === 'vw') { ring(0.88, 0.15, tint); line(0.17, tint, -0.4, -0.78, 0, 0.08, 0.4, -0.78); line(0.17, tint, -0.78, -0.36, -0.36, 0.72, 0, -0.02, 0.36, 0.72, 0.78, -0.36); }
  else if (m === 'toyota') { const oval = (x: number, y: number, a: number, b: number, w: number) => { c.strokeStyle = tint; c.lineWidth = w; c.beginPath(); c.ellipse(x, y, a, b, 0, 0, 7); c.stroke(); }; oval(0, 0, 0.92, 0.62, 0.13); oval(0, -0.26, 0.56, 0.3, 0.12); oval(0, 0.02, 0.24, 0.57, 0.12); }
  else if (m === 'hellcat') { c.save(); c.scale(1, -1); cat(c, 0, 0, 0.92, tint, '#0a0a10'); c.restore(); }
  else if (m === 'jeep') word('Jeep', 1.05, tint, 0.04);
  else if (m === 'skoda') { disc(0.96, '#11131a'); ring(0.9, 0.12); c.fillStyle = '#1f9d4d'; c.beginPath(); c.arc(0, 0, 0.72, 0, 7); c.fill(); poly('#f2f4f8', -0.52, 0.12, 0.06, 0.12, 0.06, -0.14, 0.6, 0.22, 0.06, 0.52, 0.06, 0.32, -0.52, 0.32); poly('#f2f4f8', -0.5, 0.04, -0.34, -0.5, -0.12, -0.44, -0.2, -0.24, 0.0, -0.22, -0.06, -0.06, 0.04, 0.04); }
  else if (m === 'daewoo') { c.fillStyle = tint; c.beginPath(); c.ellipse(0, 0.1, 0.95, 0.62, 0, Math.PI, 0); c.lineTo(0.5, 0.5); c.lineTo(-0.5, 0.5); c.closePath(); c.fill(); for (const x of [-0.56, -0.2, 0.2, 0.56]) line(0.1, bg, x * 0.62, 0.42, x * 1.05, -0.42); line(0.1, bg, 0, 0.42, 0, -0.6); }
  else if (m === 'lada') { c.fillStyle = '#8c1a22'; c.fillRect(-0.92, -0.7, 1.84, 1.4); c.strokeStyle = SILVER; c.lineWidth = 0.12; c.strokeRect(-0.88, -0.66, 1.76, 1.32); poly(SILVER, -0.6, 0.12, 0.62, 0.12, 0.34, 0.42, -0.36, 0.42); poly(SILVER, -0.02, -0.5, -0.02, 0.04, -0.5, 0.04); poly(SILVER, 0.08, -0.4, 0.08, 0.04, 0.46, 0.04); }
  else if (m === 'opel') { ring(0.84, 0.15, tint); poly(tint, -1.0, 0.13, 0.08, 0.13, -0.12, -0.06, 1.0, -0.13, -0.08, -0.13, 0.12, 0.06); }
  else { line(0.26, SILVER, -1.35, 1.0, 1.35, -1.0); disc(0.7, bg); ring(0.6, 0.2); line(0.18, SILVER, 0.42, -0.42, 0.9, -0.9); line(0.18, SILVER, 0.52, -0.92, 0.92, -0.92, 0.92, -0.52); c.fillStyle = '#1c3f95'; c.fillRect(-0.78, -0.2, 1.56, 0.4); word('VOLVO', 0.42, '#fff', 0.03); }
}
const X0 = 704, Y0 = 960, A = 1024;
/** Fills the badge corner: emblem on black for the grille, emblem on paint for the tail, two lines of lettering. */
export function paintBadges(c: C, car: CarId, paint: string, front = '#08080c', cut = false) {
  const b = BADGES[car]; if (!b) return; const lum = parseInt(paint.slice(1, 3), 16) * 0.3 + parseInt(paint.slice(3, 5), 16) * 0.59 + parseInt(paint.slice(5, 7), 16) * 0.11, light = lum > 150; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  for (const [i, bg] of [front, paint].entries()) { c.save(); c.beginPath(); c.rect(X0 + i * 64, Y0, 64, 64); c.clip(); c.fillStyle = bg; c.fillRect(X0 + i * 64, Y0, 64, 64); c.setTransform(30, 0, 0, 30, X0 + i * 64 + 32, Y0 + 32); mark(c, b.mark, bg, b.tint ?? (i && lum > 200 && (b.mark === 'vw' || b.mark === 'mercedes') ? '#6b717d' : undefined)); /* silver would vanish on white */ c.restore(); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = paint; if (cut) c.clearRect(X0 + 128, Y0, 192, 64); else c.fillRect(X0 + 128, Y0, 192, 64); c.font = `${b.font ?? 'italic 800'} 29px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textBaseline = 'middle'; c.textAlign = 'center'; for (const [i, s] of [b.left, b.right].entries()) { const y = Y0 + 16 + i * 32; c.fillStyle = light ? 'rgba(255,255,255,0.5)' : 'rgba(5,5,12,0.65)'; c.fillText(s, X0 + 225, y + 2.5, 184); c.fillStyle = b.ink ?? (light ? '#2b2e36' : SILVER); c.fillText(s, X0 + 224, y + 1, 184); } c.restore();
}
/** Sticks the badges on. `on` gives a point on the nose or tail at some height above the panel. */
export function addBadges(g: Geo, car: CarId, w: number, on: (front: boolean, x: number, y: number, off: number) => V3, debadged = false) {
  const b = BADGES[car]; if (!b) return; g.color('#ffffff', 0.85); const u = (px: number, py: number): [number, number] => [px / A, 1 - py / A];
  for (const front of [true, false]) { const at = front ? (debadged ? undefined : b.front) : b.rear; if (!at) continue; const [y, r] = at, d = front ? 1 : -1, cx = X0 + (front ? 32 : 96); g.grid(16, 2, (i, j) => { const a = (i / 16) * 6.2832, k = [0, 0.94, 1][j], x = Math.cos(a) * k, q = Math.sin(a) * k, p = on(front, d * x * r + (front ? 0 : b.rearX ?? 0), y + q * r, 0.014 - (j === 2 ? 0.012 : 0)); return [...p, ...u(cx + x * 30, Y0 + 32 - q * 30)]; }, !front); }
  const h = 0.036, W = h * 5.2; for (const [i, s] of [b.left, b.right].entries()) if (s) { const x0 = (i ? -1 : 1) * w * (b.tx ?? 0.52); g.grid(8, 1, (p, q) => { const f = p / 8; return [...on(false, x0 + W * (1 - 2 * f), b.text + (q ? h : -h), 0.004), ...u(X0 + 129 + f * 190, Y0 + i * 32 + (q ? 1 : 31))]; }, false); }
}
