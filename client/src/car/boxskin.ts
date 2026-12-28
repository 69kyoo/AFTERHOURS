import * as THREE from 'three';
import type { VehicleBuild } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { lerp } from '@shared/math.ts';
import { paintBadges } from './badges.ts';
import { ATLAS, SWATCH } from './body.ts';
import { BOX_REGION, boxy, type Rect } from './boxy.ts';
import { caddyNose, caddyPanels, caddySide, caddyTail } from './caddy.ts';
import { sprinterNose, sprinterPanels, sprinterSide, sprinterTail } from './sprinter.ts';
import { canvas, drawVinyl, scaled, solids, type C, type Skin } from './skin.ts';

/** Fill the swatch strip every builder uses for parts without artwork. */
export function swatches(c: C, v: VehicleBuild['v'], extra: Partial<Record<keyof typeof SWATCH, string>> = {}) {
  const sws: Record<keyof typeof SWATCH, string> = { paint: v.paint, paint2: v.paint2, black: '#101015', chrome: '#dfe3ee', carbon: '#1b1b22', dark: '#040406', red: '#8c1020', grey: '#555861', neon: v.neonColor, roof: v.paint, ...extra };
  for (const [k, i] of Object.entries(SWATCH)) { c.fillStyle = sws[k as keyof typeof SWATCH]; c.fillRect(i * 64, 960, 64, 64); }
}
const label = (c: C, s: string, x: number, y: number, size: number, color: string, flip = 1, font = 'italic 900', align: CanvasTextAlign = 'center') => { c.save(); c.translate(x, y); c.scale(0.01 * flip, -0.01); c.font = `${font} ${size * 100}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, 0, 0); c.restore(); };
const serif = (c: C, s: string, x: number, y: number, size: number, color: string, flip = 1) => { c.save(); c.translate(x, y); c.scale(0.01 * flip, -0.01); c.font = `bold ${size * 100}px Georgia, "Times New Roman", serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(s, 0, 0); c.restore(); };
/** Magyar Posta sign: a curled horn in red and light green over the word. About 1 x 1 around (x, y). */
function posta(c: C, x: number, y: number, k: number, flip = 1) {
  c.save(); c.translate(x, y + k * 0.24); c.scale(k * flip, k); c.lineCap = 'round'; c.strokeStyle = c.fillStyle = '#e3242b'; c.lineWidth = 0.1; c.beginPath(); c.arc(-0.12, 0, 0.17, 0.5, 5.6); c.stroke(); c.beginPath(); c.arc(-0.12, 0.0, 0.055, 0, 7); c.fill();
  c.fillStyle = '#7fc79a'; c.beginPath(); c.moveTo(-0.42, 0.2); c.bezierCurveTo(-0.1, 0.36, 0.2, 0.3, 0.46, 0.34); c.lineTo(0.46, -0.02); c.bezierCurveTo(0.34, 0.16, 0.14, 0.2, 0.0, 0.17); c.bezierCurveTo(-0.14, 0.26, -0.3, 0.24, -0.42, 0.2); c.fill(); c.restore(); serif(c, 'Posta', x, y - k * 0.25, k * 0.4, '#ffffff', flip);
}
/** The three MPL parcel squares. */
function mpl(c: C, x: number, y: number, k: number, flip = 1) { ['#d8232a', '#9aa89f', '#2f9a5c'].forEach((q, i) => { const o = (i - 1) * k * 0.92 * flip; c.fillStyle = q; c.fillRect(x + o - k * 0.43, y - k * 0.5, k * 0.86, k); serif(c, 'MPL'[i], x + o, y, k * 0.62, '#ffffff', flip); }); }
/** DKV sign: slanted letters with speed lines sweeping in from behind. */
function dkv(c: C, x: number, y: number, k: number, flip = 1) { c.save(); c.translate(x, y); c.scale(k * flip, k); c.strokeStyle = '#1d4fa8'; for (const [o, w] of [[0, 0.075], [0.13, 0.06], [0.25, 0.045]] as const) { c.lineWidth = w; c.beginPath(); c.moveTo(0.1 - o * 0.6, -0.36 + o * 0.22); c.bezierCurveTo(-0.55 - o, -0.38 + o, -0.75 - o * 0.4, -0.05 + o, -0.38, 0.28 + o * 0.12); c.stroke(); } c.restore(); label(c, 'DKV', x + 0.24 * k * flip, y, 0.62 * k, '#1b3c8c', flip); }
const LINE = '22', DEST = 'NAGYERDŐ';

/** Vans with artwork of their own: painters, plate heights (front, rear) and rear plate x, and the indicator corner of the headlamp. */
const OWN = {
  bardi: { side: caddySide, panels: caddyPanels, nose: caddyNose, tail: caddyTail, plate: [0.47, 0.75, 0], amber: [0.44, 0.66, 0.08, 0.05] },
  gls: { side: sprinterSide, panels: sprinterPanels, nose: sprinterNose, tail: sprinterTail, plate: [0.56, 0.7, -0.42], amber: [0.84, 0.79, 0.08, 0.09] },
} as const;
/** Paint for the vans and the city bus. */
export function paintBoxy(b: VehicleBuild, plate: string, res = 1): Skin {
  const spec = CARS[b.car], B = boxy(spec), v = b.v, bus = spec.kind === 'bus', own = OWN[spec.id as keyof typeof OWN] as (typeof OWN)[keyof typeof OWN] | undefined, { zf, L, H, w, Ra } = B, R = spec.wheelRadius, wb = spec.wheelbase, live = v.livery === 0, line = 'rgba(6,6,14,0.75)', yellow = '#f4c400', art = { v, live, line };
  const cv = canvas(ATLAS * res, ATLAS * res), c = scaled(cv, res), mk = canvas(1024 * res, 256 * res), m = scaled(mk, res), sd = canvas(1024 * res, 256 * res);
  c.fillStyle = v.paint; c.fillRect(0, 0, ATLAS, ATLAS); swatches(c, v, { roof: bus ? '#e6e9ec' : v.paint });
  const bands = (k: C, x0: number, x1: number) => { // bus livery runs right round the vehicle
    k.fillStyle = v.paint2; k.fillRect(x0, 0, x1 - x0, 0.92); k.fillRect(x0, 2.52, x1 - x0, 0.36); k.fillStyle = yellow; k.fillRect(x0, 0.92, x1 - x0, 0.05);
  };
  const frame = (k: C, r: Rect, X: (q: number) => number, o = 0.035) => { const a = Math.min(X(r[0]), X(r[1])), e = Math.max(X(r[0]), X(r[1])); k.fillStyle = '#08080c'; k.beginPath(); k.roundRect(a - o, r[2] - o, e - a + o * 2, r[3] - r[2] + o * 2, 0.06); k.fill(); };
  const grime = (k: C, x0: number, x1: number) => { const g = k.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(8,6,14,0.6)'); g.addColorStop(0.22, 'rgba(8,6,14,0.26)'); g.addColorStop(0.4, 'rgba(8,6,14,0.05)'); g.addColorStop(0.8, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(255,255,255,0.1)'); k.fillStyle = g; k.fillRect(x0, 0, x1 - x0, H); };

  // --- Sides ------------------------------------------------------------------------------------------------------------
  for (const left of [true, false]) {
    const a = scaled(sd, res), kx = 1024 / L, ky = 256 / H, r = left ? BOX_REGION.left : BOX_REGION.right, X = (z: number) => zf - z, f = left ? 1 : -1; a.fillStyle = v.paint; a.fillRect(0, 0, 1024, 256);
    if (left) a.setTransform(kx, 0, 0, -ky, 0, 256); else a.setTransform(-kx, 0, 0, -ky, 1024, 256);
    if (own) own.side(a, X, f, left, L, Ra, art); else if (bus && live) { bands(a, 0, L); } else if (!bus && live) {
      posta(a, X(-0.72), 1.44, 0.72, f); mpl(a, X(-1.86), 1.5, 0.25, f); serif(a, 'www.posta.hu', X(-0.98), 0.86, 0.13, '#ffffff', f);
    }
    for (const d of b.vinyls) if (d.face === 0) { a.save(); a.translate(lerp(0.3, L - 0.3, d.x), lerp(H * 0.85, 0.3, d.y)); a.rotate((-d.rot * Math.PI) / 180); const k = d.scale * (bus ? 2 : 1.3); a.scale(k * (d.id >= 9 || d.id === 6 ? f : 1), -k); drawVinyl(a, d); a.restore(); }
    grime(a, 0, L); a.strokeStyle = line; a.lineWidth = bus ? 0.018 : 0.011;
    if (bus) {
      a.fillStyle = '#0b0b10'; const ws = left ? B.left : B.right, D = B.doors.map((d) => [X(d[1]), X(d[0])]); // one dark band ties the windows together
      a.fillRect(0.3, 1.26, L - 0.5, 1.28); for (const q of ws) frame(a, q, X, 0.02);
      if (!left) for (const [x0, x1] of D) { a.fillStyle = '#0b0b10'; a.fillRect(x0 - 0.02, 0.4, x1 - x0 + 0.04, 2.14); a.fillStyle = yellow; a.fillRect((x0 + x1) / 2 - 0.05, 0.75, 0.018, 1.3); a.fillRect((x0 + x1) / 2 + 0.032, 0.75, 0.018, 1.3); }
      for (const z of [3.7, 1.9, 0.9, -0.6, -1.9, -3.9, -5.4]) if (left || !B.doors.some((d) => z > d[0] - 0.05 && z < d[1] + 0.05)) { a.beginPath(); a.moveTo(X(z), 0.36); a.lineTo(X(z), 1.24); a.stroke(); }
      a.strokeStyle = 'rgba(6,6,14,0.45)'; a.strokeRect(X(-4.1), 0.5, 1.5, 0.62); if (left) { a.fillStyle = 'rgba(6,6,14,0.7)'; for (let i = 0; i < 7; i++) a.fillRect(X(-4.25), 0.6 + i * 0.06, 1.2, 0.028); }
      if (live) { dkv(a, X(left ? 1.0 : 1.7), 1.11, 0.32, f); label(a, 'DKV Debreceni Közlekedési Zrt.', X(-2.3), 1.1, 0.13, '#33363f', f, '600'); label(a, plate.toUpperCase().slice(0, 9), X(4.85), 2.7, 0.24, '#ffffff', f, '700'); }
    } else if (own) own.panels(a, X, left, L, Ra, line);
    else {
      for (const q of left ? B.left : B.right) { a.fillStyle = '#08080c'; a.beginPath(); a.moveTo(X(q[0]) + 0.03, q[2] - 0.03); a.lineTo(X(q[0]) + 0.03, q[3] + 0.04); a.lineTo(X(0.98), q[3] + 0.04); a.lineTo(X(1.9), q[2] - 0.03); a.fill(); }
      a.beginPath(); a.moveTo(X(1.72), 1.08); a.lineTo(X(1.66), 0.42); a.lineTo(X(1.5 + Ra * 0.2), 0.36); a.moveTo(X(1.5 - Ra - 0.02), 0.36); a.lineTo(X(0.38), 0.36); a.lineTo(X(0.36), 1.72); a.stroke(); // cab door
      if (!left) { a.strokeRect(X(0.32), 0.38, 1.2, 1.38); } else a.strokeRect(X(0.05), 1.02, 0.17, 0.15); a.strokeStyle = 'rgba(6,6,14,0.35)'; for (const z of [-0.95, -2.02]) { a.beginPath(); a.moveTo(X(z), 0.95); a.lineTo(X(z), 1.8); a.stroke(); } a.strokeStyle = 'rgba(255,255,255,0.22)'; a.beginPath(); a.moveTo(0.1, 0.89); a.lineTo(L - 0.05, 0.89); a.stroke();
      a.fillStyle = '#22242a'; a.fillRect(0, 0.2, 0.55, 0.49); a.fillRect(L - 0.55, 0.2, 0.55, 0.41); a.fillStyle = '#7f889b'; a.beginPath(); a.moveTo(0, 0.73); a.lineTo(0.12, 0.76); a.lineTo(0.27, 0.97); a.lineTo(0, 0.95); a.fill(); a.fillStyle = '#ff8a1e'; a.fillRect(0.5, 0.86, 0.09, 0.05); a.fillStyle = '#a01226'; a.fillRect(L - 0.1, 0.63, 0.1, 0.53);
    }
    a.fillStyle = '#ff8a1e'; if (!own) for (const z of bus ? [4, 1.6, -1, -3.8] : [0.2, -1.0]) a.fillRect(X(z), bus ? 0.55 : 0.4, 0.09, 0.035);
    for (const z of [wb / 2, -wb / 2]) { a.lineWidth = 0.07; a.strokeStyle = 'rgba(6,4,14,0.35)'; a.beginPath(); a.arc(X(z), R, Ra + 0.04, 0, Math.PI); a.stroke(); a.lineWidth = 0.016; a.strokeStyle = 'rgba(255,255,255,0.2)'; a.beginPath(); a.arc(X(z), R, Ra + 0.012, 0.2, Math.PI - 0.2); a.stroke(); }
    c.drawImage(sd, r[0], r[1], 1024, 256);
  }
  // --- Roof line: bonnet, screen surround, roof --------------------------------------------------------------------------------
  { const [x0, y0, W, h] = BOX_REGION.top; c.save(); c.beginPath(); c.rect(x0, y0, W, h); c.clip(); c.setTransform(W / L, 0, 0, h / (w * 2.04), x0, y0 + h / 2); if (bus) { c.fillStyle = live ? '#e6e9ec' : v.paint; c.fillRect(0, -2, L, 4); c.fillStyle = '#0b0b10'; c.fillRect(0, -2, 0.34, 4); } else { c.fillStyle = '#0a0a10'; c.fillRect(zf - B.screen![1] - 0.05, -2, B.screen![1] - B.screen![0] + 0.13, 4); c.strokeStyle = line; c.lineWidth = 0.012; for (const s of [1, -1]) { c.beginPath(); c.moveTo(0.05, s * w * 0.78); c.lineTo(0.66, s * w * 0.86); c.stroke(); } c.strokeStyle = 'rgba(6,6,14,0.3)'; for (const x of [2.4, 3, 3.6, 4.2]) { c.beginPath(); c.moveTo(x, -w * 0.8); c.lineTo(x, w * 0.8); c.stroke(); } } for (const d of b.vinyls) if (d.face === 1) { c.save(); c.translate(lerp(0, L, d.x), lerp(-w, w, d.y)); c.rotate((d.rot * Math.PI) / 180); c.scale(d.scale, d.scale); drawVinyl(c, d); c.restore(); } c.restore(); }

  // --- Nose and tail -------------------------------------------------------------------------------------------------------------
  m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 256); const X1 = (q: number) => q;
  for (const front of [true, false]) {
    const r = front ? BOX_REGION.front : BOX_REGION.rear; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(r[2] / (w * 2.04), 0, 0, -r[3] / H, r[0] + r[2] / 2, r[1] + r[3]); m.save(); m.setTransform(512 / (w * 2.04), 0, 0, -256 / H, front ? 256 : 768, 256);
    if (bus && live && !front) bands(c, -w * 1.1, w * 1.1); if (bus && live && front) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, 0.76); c.fillStyle = yellow; c.fillRect(-w * 1.1, 0.75, w * 2.2, 0.06); c.beginPath(); c.moveTo(-0.76, 0.81); c.lineTo(0.76, 0.81); c.lineTo(0.56, 0.47); c.lineTo(-0.56, 0.47); c.fill(); } grime(c, -w * 1.1, w * 1.1);
    const poly = (k: C, P: [number, number][], s: number) => { k.beginPath(); P.forEach((p, i) => (i ? k.lineTo(s * p[0], p[1]) : k.moveTo(s * p[0], p[1]))); k.closePath(); };
    const plateArt = (y: number) => { c.fillStyle = '#e8e8ea'; c.beginPath(); c.roundRect(-0.25, y, 0.5, 0.11, 0.012); c.fill(); c.fillStyle = '#1c3fae'; c.fillRect(-0.25, y, 0.042, 0.11); label(c, plate.toUpperCase().slice(0, 9), 0.02, y + 0.053, 0.1, '#121218', 1, 'bold'); };
    // Rolling text on a dot-matrix display: painted dark, lit through the lamp mask.
    const dots = (x0: number, x1: number, y0: number, y1: number, s: string) => { c.fillStyle = '#060608'; c.fillRect(x0 - 0.03, y0 - 0.02, x1 - x0 + 0.06, y1 - y0 + 0.04); m.save(); m.beginPath(); m.rect(x0, y0, x1 - x0, y1 - y0); m.clip(); label(m, s, (x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) * 0.98, '#0000ff', 1, '700'); m.fillStyle = '#000'; for (let y = y0; y < y1; y += (y1 - y0) / 13) m.fillRect(x0, y, x1 - x0, 0.005); m.restore(); };
    if (front) {
      if (bus) { c.fillStyle = '#08080c'; c.beginPath(); c.roundRect(-1.2, 1.15, 2.4, 1.95, 0.12); c.fill(); dots(-0.86, 0.86, 2.6, 2.86, `${LINE} ${DEST}`); c.fillStyle = '#08080c'; c.beginPath(); c.moveTo(-0.66, 0.765); c.lineTo(0.66, 0.765); c.lineTo(0.49, 0.515); c.lineTo(-0.49, 0.515); c.fill(); c.fillStyle = '#2a2c34'; for (let i = 0; i < 4; i++) c.fillRect(-0.5, 0.55 + i * 0.05, 1, 0.012); if (live) { dkv(c, 0.05, 0.975, 0.27); label(c, 'VOLVO', -0.84, 0.99, 0.13, '#3a3e48', 1, '800'); label(c, 'CIVIS 12', 0.84, 0.99, 0.11, '#3a3e48', 1, '700'); } plateArt(0.355); }
      else if (own) { own.nose(c, art); plateArt(own.plate[0]); }
      else { c.fillStyle = '#15161b'; c.beginPath(); c.rect(-1, 0, 2, 0.69); c.fill(); c.fillStyle = '#060609'; c.beginPath(); c.moveTo(-0.46, 0.73); c.lineTo(0.46, 0.73); c.lineTo(0.57, 0.93); c.lineTo(-0.57, 0.93); c.fill(); c.fillStyle = '#7d828e'; for (let i = 0; i < 3; i++) c.fillRect(-0.49 - i * 0.025, 0.768 + i * 0.05, 0.98 + i * 0.05, 0.012); c.fillStyle = '#050507'; c.beginPath(); c.roundRect(-0.56, 0.49, 1.12, 0.12, 0.03); c.fill(); c.fillStyle = '#2c2e36'; for (let i = 0; i < 3; i++) c.fillRect(-0.54, 0.515 + i * 0.032, 1.08, 0.008); for (const s of [1, -1]) { c.fillStyle = '#0a0a0e'; c.beginPath(); c.arc(s * 0.72, 0.42, 0.055, 0, 7); c.fill(); } plateArt(0.36); }
      for (const s of [1, -1]) {
        poly(c, B.headPoly, s); c.fillStyle = '#12131a'; c.fill(); poly(m, B.headPoly, s); m.fillStyle = 'rgba(255,0,0,0.12)'; m.fill(); c.save(); poly(c, B.headPoly, s); c.clip(); c.fillStyle = 'rgba(190,204,228,0.4)'; c.fillRect(-2, 0, 4, 3); c.restore();
        for (const [x, y, q] of B.bulbs) { const g = c.createRadialGradient(s * x, y, 0, s * x, y, q); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#dfe6f4'); g.addColorStop(0.8, '#7c869e'); g.addColorStop(1, '#2c303c'); c.fillStyle = g; c.beginPath(); c.arc(s * x, y, q, 0, 7); c.fill(); const h = m.createRadialGradient(s * x, y, 0, s * x, y, q * 1.35); h.addColorStop(0, 'rgba(255,0,0,1)'); h.addColorStop(0.6, 'rgba(255,0,0,0.75)'); h.addColorStop(1, 'rgba(255,0,0,0)'); m.fillStyle = h; m.beginPath(); m.arc(s * x, y, q * 1.35, 0, 7); m.fill(); }
        c.fillStyle = '#ff9422'; if (bus) c.fillRect(s > 0 ? 1.07 : -1.16, 0.55, 0.09, 0.15); else { c.save(); poly(c, B.headPoly, s); c.clip(); if (own) { const [x, y, W, h] = own.amber; c.fillRect(s > 0 ? x : -x - W, y, W, h); } else c.fillRect(s > 0 ? 0.81 : -0.91, 0.7, 0.1, 0.13); c.restore(); } poly(c, B.headPoly, s); c.strokeStyle = '#08080c'; c.lineWidth = 0.014; c.stroke();
      }
    } else {
      for (const q of B.rear) frame(c, q, X1, bus ? 0.06 : 0.03);
      if (bus) { dots(-0.32, 0.32, 2.56, 2.8, LINE); c.fillStyle = 'rgba(5,5,10,0.55)'; for (let i = 0; i < 6; i++) c.fillRect(-0.7, 0.98 + i * 0.07, 1.4, 0.035); c.strokeStyle = line; c.lineWidth = 0.014; c.strokeRect(-0.95, 0.5, 1.9, 1.02); if (live) dkv(c, 0.62, 1.44, 0.2); plateArt(0.58); }
      else if (own) { own.tail(c, art); const [, y, x] = own.plate; c.save(); c.translate(x, 0); c.fillStyle = '#5d626d'; c.fillRect(-0.262, y - 0.012, 0.524, 0.134); plateArt(y); c.restore(); }
      else { c.fillStyle = '#22242a'; c.fillRect(-1, 0, 2, 0.61); c.strokeStyle = line; c.lineWidth = 0.013; c.strokeRect(-0.76, 0.63, 1.52, 1.22); c.strokeStyle = 'rgba(6,6,14,0.3)'; c.beginPath(); c.roundRect(-0.68, 1.16, 1.36, 0.58, 0.06); c.stroke(); if (live) { posta(c, -0.36, 1.46, 0.5); mpl(c, 0.34, 1.46, 0.2); } plateArt(0.68); }
      for (const s of [1, -1]) {
        const P = B.tailPoly, x0 = P[0][0], W = P[1][0] - x0, y0 = P[0][1], h = P[2][1] - y0, cell = (q: C, a: number, e: number, col: string) => { q.fillStyle = col; q.fillRect(s > 0 ? x0 : -x0 - W, y0 + h * a, W, h * (e - a)); }; cell(c, 0, 1, '#b3142a'); if (own) { cell(c, 0.35, 0.7, '#e2e5ec'); cell(m, 0.02, 0.33, '#00ff00'); cell(m, 0.72, 0.98, '#00ff00'); } else { cell(c, 0.62, 0.8, '#f08a1c'); cell(c, 0, 0.16, '#e8e8ee'); cell(m, 0.17, 0.6, '#00ff00'); cell(m, 0.82, 1, 'rgba(0,255,0,0.8)'); } poly(c, P, s); c.strokeStyle = '#08060c'; c.lineWidth = 0.014; c.stroke(); for (const k of own ? [0.35, 0.525, 0.7] : [0.17, 0.61, 0.81]) { c.beginPath(); c.moveTo(s * x0, y0 + h * k); c.lineTo(s * (x0 + W), y0 + h * k); c.stroke(); }
      }
    }
    c.restore(); m.restore();
  }
  solids(m); paintBadges(c, b.car, v.paint); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const mask = new THREE.CanvasTexture(mk); mask.anisotropy = 8; return { map, mask };
}
