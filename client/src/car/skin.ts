import * as THREE from 'three';
import type { VehicleBuild, Vinyl } from '@shared/build.ts';
import { CARS } from '@shared/cars.ts';
import { lerp, rng } from '@shared/math.ts';
import { ATLAS, REGION, SIDE_H as SIDE, SWATCH } from './body.ts';
import { Brush } from './faces.ts';
import { BADGES, paintBadges } from './badges.ts';
import { DISC, fineHoles, fineShape, PLATE_Y } from './passat.ts';
import { backOf, doorsOf, outline } from './outline.ts';
import { holeOf, lampOf, MOUTH, mouthOf, SHAPES, TAILS, tailOf, type ShapeId } from './shapes.ts';

export type C = CanvasRenderingContext2D;

export const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** Vinyl art, drawn around the origin at roughly one metre across. Reused for the garage thumbnails. */
export function drawVinyl(c: C, d: Vinyl) {
  c.fillStyle = c.strokeStyle = d.color; c.lineJoin = 'round';
  const slash = (x: number, y: number, len: number, wd: number, ang: number, hook: number) => {
    c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.moveTo(-len / 2, 0); c.quadraticCurveTo(-len * 0.1, -wd * 1.6, len * 0.32, -wd * 0.7); c.lineTo(len * 0.62, -wd * (0.5 + hook)); c.quadraticCurveTo(len * 0.42, wd * 0.1, len * 0.26, wd * 0.35); c.quadraticCurveTo(-len * 0.08, wd * 0.2, -len / 2, 0); c.fill(); c.restore();
  };
  const text = (s: string, size: number, font = 'italic 900') => { c.font = `${font} ${size * 100}px "Arial Black", Impact, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.scale(0.01, 0.01); c.fillText(s, 0, 0); c.restore(); };
  switch (d.id) {
    case 0: c.fillRect(-3, -0.17, 6, 0.12); c.fillRect(-3, 0.05, 6, 0.12); break;
    case 1: { // layered claws, thin towards the nose
      const r = rng(11); for (let i = 0; i < 13; i++) { const x = -0.72 + i * 0.125, y = 0.22 - (i % 3) * 0.16 - i * 0.012; slash(x, y, 0.46 + r() * 0.2, 0.045 + r() * 0.022, -0.5 - r() * 0.18, 1.1); if (i % 2) slash(x + 0.05, y + 0.1, 0.26, 0.026, -0.15, 1.6); } break; }
    case 2: for (let i = 0; i < 6; i++) { const y = -0.24 + i * 0.09; c.beginPath(); c.moveTo(-0.9, y); c.bezierCurveTo(-0.3, y - 0.09, 0, y + 0.09, 0.4 + (i % 2) * 0.42, y - 0.03); c.bezierCurveTo(0.1, y + 0.09, -0.3, y + 0.05, -0.9, y + 0.11); c.fill(); } break;
    case 3: { const r = rng(5); for (let i = 0; i < 16; i++) { const x = -0.8 + r() * 1.5, y = -0.24 + r() * 0.48, l = 0.12 + r() * 0.34; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y - 0.05 - r() * 0.08); c.lineTo(x + l * 0.6, y + 0.05); c.fill(); } break; }
    case 4: c.beginPath(); for (const [i, p] of [[-0.9, 0.12], [-0.25, -0.2], [-0.3, -0.02], [0.3, -0.24], [0.2, -0.04], [0.95, -0.2], [0.1, 0.14], [0.18, 0.0], [-0.42, 0.2], [-0.36, 0.04]].entries()) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); } c.fill(); break;
    case 5: { const r = rng(9); for (let i = 0; i < 60; i++) { const t = r(); c.beginPath(); c.ellipse(-0.7 + t * 1.5, (r() - 0.5) * 0.5 * (1 - t * 0.5), (1 - t) * 0.15 + 0.012, (1 - t) * 0.075 + 0.01, 0, 0, 7); c.fill(); } break; }
    case 6: c.beginPath(); c.arc(0, 0, 0.24, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#101014'; text(d.text || '7', 0.32); break;
    case 7: c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - 1.571, r = i % 2 ? 0.11 : 0.28; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); break;
    case 8: for (let i = 0; i < 18; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) c.fillRect(-0.9 + i * 0.1, -0.2 + j * 0.1, 0.1 * (1 - i / 26), 0.1 * (1 - i / 26)); break;
    case 9: text('AFTERHOURS', 0.21); break; case 10: text('NIGHT CREW', 0.21); break; case 11: text('DEBRECEN', 0.24); break;
    case 12: text(d.text || '07', 0.42); break;
  }
}

/** Always-lit patches along the bottom of the lamp mask: head, amber and tail, for lamps that sit away from the nose and tail faces. */
export const solids = (m: C) => { m.setTransform(1, 0, 0, 1, 0, 0); for (const [x, w, q] of [[0, 256, '#f00'], [256, 256, '#00f'], [512, 512, '#0f0']] as const) { m.fillStyle = q; m.fillRect(x, 240, w, 16); } };
export interface Skin { map: THREE.CanvasTexture; mask: THREE.CanvasTexture }
const sideCv = new Map<number, HTMLCanvasElement>();
/** Lets the painter work in 1024 px atlas units whatever the real texture size is. */
export const scaled = (cv: HTMLCanvasElement, k: number) => { const c = cv.getContext('2d')!; if (k !== 1 && !(c as any).k) { const st = c.setTransform.bind(c) as (...a: number[]) => void; (c as any).k = k; (c as any).setTransform = (a: number, b: number, d: number, e: number, f: number, g: number) => st(a * k, b * k, d * k, e * k, f * k, g * k); } c.setTransform(1, 0, 0, 1, 0, 0); return c; };

/** Paints bodywork: colour, shut lines, lamps, grille, vents, plates and vinyls: the PS2 way, detail lives in the texture. */
export function paintSkin(b: VehicleBuild, plate: string, res = 1): Skin {
  const cv = canvas(ATLAS * res, ATLAS * res), c = scaled(cv, res), mk = canvas(1024 * res, 256 * res), m = scaled(mk, res); let tmpA = sideCv.get(res)!; if (!tmpA) sideCv.set(res, (tmpA = canvas(1024 * res, 256 * res)));
  const sh = SHAPES[b.car as ShapeId], spec = CARS[b.car], v = b.v, wb = spec.wheelbase, zf = wb / 2 + sh.ohF, zr = -wb / 2 - sh.ohR, L = zf - zr, w = spec.width / 2, R = spec.wheelRadius, Ra = R + 0.055;
  const SIDE_H = sh.high ?? SIDE, up0 = sh.lift ?? 0, own = sh.own;
  const F = b.car === 'arany' ? fineShape(b) : null, O = F ? null : outline(b, sh.lift ?? 0), base = v.paint, line = 'rgba(8,6,16,0.78)';
  c.fillStyle = base; c.fillRect(0, 0, ATLAS, ATLAS);
  // Swatches
  const sws: Record<keyof typeof SWATCH, string> = { paint: base, paint2: v.paint2, black: '#101015', chrome: '#dfe3ee', carbon: '#1b1b22', dark: '#040406', red: '#8c1020', grey: '#555861', neon: v.neonColor, roof: v.twoTone === 2 ? '#101015' : base };
  for (const [k, i] of Object.entries(SWATCH)) { c.fillStyle = sws[k as keyof typeof SWATCH]; c.fillRect(i * 64, 960, 64, 64); }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if ((i + j) % 2) { c.fillStyle = '#26262f'; c.fillRect(SWATCH.carbon * 64 + i * 4, 960 + j * 4, 4, 4); }

  // --- Sides -------------------------------------------------------------------------------------------------
  const belt = (z: number) => (F ? F.ysh(z) + 0.02 : O ? O.ysh(z) + 0.02 : z > sh.cowlZ ? lerp(sh.cowlY, sh.hoodF, (z - sh.cowlZ) / (zf - sh.cowlZ)) : z > sh.deckZ ? lerp(sh.cowlY, sh.deckY, (sh.cowlZ - z) / (sh.cowlZ - sh.deckZ)) : lerp(sh.deckY, sh.tailY, (sh.deckZ - z) / (sh.deckZ - zr))) - 0.03;
  for (const left of [true, false]) {
    const r = left ? REGION.left : REGION.right, a = scaled(tmpA, res); a.globalAlpha = 1; a.globalCompositeOperation = 'source-over'; a.fillStyle = base; a.fillRect(0, 0, 1024, 256);
    // Work in metres: X = distance behind the nose, Y = height (up).
    const kx = 1024 / L, ky = 256 / SIDE_H, M = () => (left ? a.setTransform(kx, 0, 0, -ky, 0, 256) : a.setTransform(-kx, 0, 0, -ky, 1024, 256)); M();
    const X = (z: number) => zf - z, wheelF = X(wb / 2), wheelR = X(-wb / 2);
    if (v.twoTone === 1) { a.fillStyle = v.paint2; a.beginPath(); a.moveTo(0, 0); a.lineTo(0, 0.4); a.bezierCurveTo(L * 0.3, 0.46, L * 0.6, 0.5, L, 0.62); a.lineTo(L, 0); a.fill(); }
    if (v.twoTone === 3) { const g = a.createLinearGradient(L * 0.35, 0, L, 0); g.addColorStop(0, base + '00'); g.addColorStop(1, v.paint2); a.fillStyle = g; a.fillRect(0, 0, L, SIDE_H); }
    for (const d of b.vinyls) if (d.face === 0) { a.save(); a.translate(lerp(0.2, L - 0.1, d.x), lerp(0.95, 0.15, d.y)); a.rotate((-d.rot * Math.PI) / 180); a.scale(d.scale * (d.id >= 9 || d.id === 6 ? (left ? 1 : -1) : 1), -d.scale); if (d.id === 0) a.scale(1, 0.6); drawVinyl(a, d); a.restore(); }
    // Baked form shading: light catches the shoulder, falls off below the crease, grime at the sill.
    const g = a.createLinearGradient(0, 0, 0, 1); g.addColorStop(0, 'rgba(6,4,14,0.62)'); g.addColorStop(0.28, 'rgba(6,4,14,0.3)'); g.addColorStop(0.5, 'rgba(6,4,14,0.12)'); g.addColorStop(0.62, 'rgba(6,4,14,0.02)'); g.addColorStop(0.78, 'rgba(255,255,255,0.1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); a.fillStyle = g; a.fillRect(0, 0, L, SIDE_H);
    if (O) for (const [o, col, wd] of [[-0.012, 'rgba(8,6,16,0.26)', 0.014], [0.004, 'rgba(255,255,255,0.2)', 0.009]] as const) { a.lineWidth = wd; a.strokeStyle = col; a.beginPath(); for (let i = 0; i <= 40; i++) { const x = lerp(0.3, L - 0.25, i / 40), y = O.creaseY(zf - x) + o; if (i) a.lineTo(x, y); else a.moveTo(x, y); } a.stroke(); }
    // Arch lips
    if (!F) for (const x of [wheelF, wheelR]) { a.lineWidth = 0.02; a.strokeStyle = 'rgba(6,4,14,0.2)'; a.beginPath(); a.arc(x, R, Ra + 0.05, 0.1, Math.PI - 0.1); a.stroke(); a.lineWidth = 0.012; a.strokeStyle = 'rgba(255,255,255,0.2)'; a.beginPath(); a.arc(x, R, Ra + 0.012, 0.2, Math.PI - 0.2); a.stroke(); }
    // Doors
    a.strokeStyle = line; a.lineWidth = 0.011; const door = (z0: number, z1: number) => { a.beginPath(); const x0 = X(z0), x1 = X(z1); a.moveTo(x0, belt(z0)); a.lineTo(x0 + 0.01, 0.4 + up0); a.quadraticCurveTo(x0 + 0.03, 0.27 + up0, x0 + 0.12, 0.25 + up0); a.lineTo(x1 - 0.06, 0.25 + up0); a.quadraticCurveTo(x1 + 0.02, 0.27 + up0, x1 + 0.03, 0.42 + up0); a.lineTo(x1, belt(z1)); a.stroke(); if (F) { a.fillStyle = 'rgba(8,6,16,0.55)'; a.beginPath(); a.ellipse(X(z1 + 0.105), F.ysh(z1 + 0.1) - 0.12, 0.062, 0.03, 0, 0, 7); a.fill(); return; } a.fillStyle = 'rgba(8,6,16,0.7)'; a.fillRect(x1 - 0.2, belt(z1) - 0.17, 0.14, 0.035); a.fillStyle = 'rgba(255,255,255,0.28)'; a.fillRect(x1 - 0.2, belt(z1) - 0.142, 0.14, 0.008); };
    if (F) { door(0.9, -0.19); door(-0.195, -0.95); } else if (O) for (const d of doorsOf(O.f, sh.doors === 4, wb, Ra, R)) { const y0 = O.sill + 0.055, x0 = X(d.z0), x1 = X(d.z1), r = 0.09; a.beginPath(); a.moveTo(x0, belt(d.z0)); a.lineTo(x0, y0 + r); a.quadraticCurveTo(x0, y0, x0 + r, y0); a.lineTo(x1 - r, y0); a.quadraticCurveTo(x1, y0, x1, y0 + r); if (d.ya) a.lineTo(x1, d.ya); a.lineTo(X(backOf(d, 9)), belt(backOf(d, 9))); a.stroke(); const xh = X(backOf(d, 0.8 + up0) + 0.13), yh = O.ysh(zf - xh) - 0.135; a.fillStyle = 'rgba(8,6,16,0.5)'; a.beginPath(); a.ellipse(xh, yh, 0.07, 0.024, 0, 0, 7); a.fill(); }
    if (!F) {     a.beginPath(); a.moveTo(wheelF - Ra * 0.75, R + Ra * 0.75); a.lineTo(wheelF - Ra - 0.1, 0.58 + up0); a.lineTo(0, 0.58 + up0); a.stroke(); a.beginPath(); a.moveTo(wheelR + Ra * 0.75, R + Ra * 0.75); a.lineTo(wheelR + Ra + 0.1, 0.6 + up0); a.lineTo(L, 0.6 + up0); a.stroke(); // bumper seams
    if (left !== (b.car === 'suzume' || b.car === 'tsubame' || b.car === 'tofu')) { a.lineWidth = 0.008; a.beginPath(); a.roundRect(wheelR + 0.1, 0.72 + (up0 ? 0.2 : 0), 0.14, 0.13, 0.03); a.stroke(); } } // fuel flap
    else { a.fillStyle = '#17181c'; if (!v.frontBumper) a.fillRect(0, 0, wheelF, 0.3); if (!v.skirts) a.fillRect(wheelF, 0, wheelR - wheelF, 0.285); if (!v.rearBumper) a.fillRect(wheelR, 0, L - wheelR, 0.32); a.lineWidth = 0.009; a.beginPath(); a.moveTo(wheelF - Ra * 0.86, R + Ra * 0.52); a.lineTo(0.3, 0.552); a.lineTo(0, 0.55); a.stroke(); a.beginPath(); a.moveTo(wheelR + Ra * 0.8, R + Ra * 0.6); a.bezierCurveTo(wheelR + Ra + 0.12, 0.6, wheelR + Ra + 0.1, 0.69, L - 0.3, 0.685); a.lineTo(L, 0.685); a.stroke(); if (!left) { a.beginPath(); a.arc(wheelR + 0.15, 0.83, 0.082, 0, 7); a.stroke(); } }
    if (sh.lamp === 'classic') { a.fillStyle = '#14141a'; a.fillRect(0.1, 0.5, L - 0.2, 0.05); a.fillStyle = '#c9ccd4'; a.fillRect(0.1, 0.545, L - 0.2, 0.01); }
    if (v.widebody || v.skirts === 3) { a.fillStyle = '#07070c'; for (let i = 0; i < 3; i++) { a.beginPath(); a.moveTo(wheelF + Ra + 0.12 + i * 0.07, 0.36); a.lineTo(wheelF + Ra + 0.16 + i * 0.07, 0.36); a.lineTo(wheelF + Ra + 0.2 + i * 0.07, 0.54); a.lineTo(wheelF + Ra + 0.16 + i * 0.07, 0.54); a.fill(); } }
    if (F) { a.fillStyle = 'rgba(8,6,16,0.7)'; a.beginPath(); a.ellipse(wheelF + Ra + 0.075, 0.71, 0.034, 0.018, 0, 0, 7); a.fill(); a.fillStyle = '#ffa033'; a.beginPath(); a.ellipse(wheelF + Ra + 0.075, 0.71, 0.027, 0.012, 0, 0, 7); a.fill(); } else if (!own) { a.fillStyle = '#ff8a1e'; a.fillRect(wheelF - Ra - 0.24, 0.5, 0.11, 0.035); a.fillStyle = '#8c1020'; a.fillRect(wheelR + Ra + 0.12, 0.5, 0.11, 0.035); }
    if (sh.strip) { const [y0, y1] = sh.strip, x0 = wheelF + Ra + 0.08, x1 = wheelR - Ra - 0.06; a.fillStyle = '#16171c'; a.fillRect(x0, y0, x1 - x0, y1 - y0); a.fillStyle = 'rgba(255,255,255,0.18)'; a.fillRect(x0, y1 - 0.008, x1 - x0, 0.008); if (sh.tail === 'pillar') { a.fillStyle = '#16171c'; a.fillRect(0, y0, wheelF - Ra - 0.06, y1 - y0); a.fillRect(wheelR + Ra + 0.06, y0, L, y1 - y0); a.save(); a.translate(x1 - 0.16, (y0 + y1) / 2); a.scale(left ? 0.01 : -0.01, -0.01); a.font = 'italic 900 7px Arial'; a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = '#e2313a'; a.fillText('GT', 0, 0); a.restore(); } }
    if (sh.moulding && !F) { const [y0, y1] = sh.moulding; for (const [x0, x1] of [[0, wheelF - Ra - 0.05], [wheelF + Ra + 0.08, wheelR - Ra - 0.06], [wheelR + Ra + 0.05, L]]) { a.fillStyle = 'rgba(8,6,16,0.6)'; a.fillRect(x0, y0 - 0.008, x1 - x0, 0.009); a.fillStyle = 'rgba(255,255,255,0.2)'; a.fillRect(x0, y1 - 0.02, x1 - x0, 0.02); a.fillStyle = 'rgba(8,6,16,0.35)'; a.fillRect(x0, y1, x1 - x0, 0.007); } }
    if (sh.darkBumper) { a.fillStyle = '#23252b'; a.fillRect(wheelR + Ra * 0.9, 0, L, 0.52); }
    // Lamps wrap round the corners
    const wrap = (P: [number, number][], y0: number, X: (q: number) => number) => { a.beginPath(); P.forEach((p, i) => (i ? a.lineTo(X(p[0]), y0 + p[1]) : a.moveTo(X(p[0]), y0 + p[1]))); a.closePath(); a.fill(); a.strokeStyle = 'rgba(6,5,12,0.85)'; a.lineWidth = 0.01; a.stroke(); };
    if (!F) { a.fillStyle = '#c9d2e6'; if (O) { /* the lenses reach round the corner by themselves */ } else if (sh.wrapF) { wrap(sh.wrapF, sh.hoodF, (q) => q); if (own) { a.save(); a.clip(); a.fillStyle = own.black ? '#15161c' : '#c9d2e6'; a.fillRect(0, 0, 1, 2); if (own.amber) { a.fillStyle = '#ff9a2e'; a.fillRect(0, 0, 0.09, 2); } a.restore(); } else if (sh.lamp !== 'sweep') { a.save(); a.clip(); a.fillStyle = '#ff9a2e'; a.fillRect(0.07, sh.hoodF - 0.4, 1, 0.5); a.restore(); } } else if (sh.lamp !== 'classic' && !own) { a.beginPath(); a.moveTo(0, sh.hoodF - 0.05); a.lineTo(0.26, sh.hoodF - 0.05); a.lineTo(0.2, sh.hoodF - 0.17); a.lineTo(0, sh.hoodF - 0.17); a.fill(); a.fillStyle = '#ff9a2e'; a.fillRect(0.2, sh.hoodF - 0.16, 0.05, 0.1); }
    a.fillStyle = v.taillights === 3 ? '#2a0a10' : '#a01226'; if (O) { /* so do these */ } else if (sh.wrapR && v.taillights !== 1 && v.taillights !== 2) wrap(sh.wrapR, sh.tailY, (q) => L - q); else a.fillRect(L - 0.17, sh.tailY - 0.22, 0.17, 0.15); }
    own?.side?.({ a, left, L, wheelF, wheelR, Ra, base, belt: (x) => belt(zf - x), text: (s, x, y, h, col, font = '800') => { a.save(); a.translate(x, y); a.scale(left ? 0.01 : -0.01, -0.01); a.font = `${font} ${h * 100}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillStyle = col; a.fillText(s, 0, 0); a.restore(); } });
    if (v.neon) { a.fillStyle = v.neonColor; a.fillRect(wheelF + Ra + 0.1, 0.205, wheelR - wheelF - Ra * 2 - 0.2, 0.016); }
    if (F) { fineHoles(F, b, left ? 'left' : 'right', a); c.clearRect(r[0], r[1], 1024, 256); }
    c.drawImage(tmpA, r[0], r[1], 1024, 256);
  }

  // --- Top: hood, roof, deck -------------------------------------------------------------------------------------
  {
    const [x0, y0, W, H] = REGION.top; c.save(); c.beginPath(); c.rect(x0, y0, W, H); c.clip(); c.setTransform(W / L, 0, 0, H / (w * 2.1), x0, y0 + H / 2); // X behind nose, Y left(-)..right(+)
    const X = (z: number) => zf - z; if (v.hood === 3) { c.fillStyle = '#1b1b22'; c.fillRect(0.12, -w * 0.82, X(sh.cowlZ) - 0.14, w * 1.64); c.fillStyle = '#24242d'; for (let i = 0; i < 40; i++) for (let j = 0; j < 44; j++) if ((i + j) % 2) c.fillRect(0.12 + i * 0.034, -w * 0.82 + j * 0.034, 0.034, 0.034); }
    if (v.twoTone === 2) { c.fillStyle = '#101015'; c.fillRect(X(sh.roofF) - 0.1, -2, sh.roofF - sh.roofR + 0.2, 4); } if (v.twoTone === 3) { const g = c.createLinearGradient(L * 0.35, 0, L, 0); g.addColorStop(0, base + '00'); g.addColorStop(1, v.paint2); c.fillStyle = g; c.fillRect(0, -2, L, 4); }
    for (const d of b.vinyls) if (d.face === 1) { c.save(); c.translate(lerp(0, L, d.x), lerp(-w, w, d.y)); c.rotate((d.rot * Math.PI) / 180); c.scale(d.scale, d.scale); drawVinyl(c, d); c.restore(); }
    c.strokeStyle = line; c.lineWidth = 0.012; const cy = O ? X(O.f.ws[0]) - 0.02 : X(sh.cowlZ) - 0.06, ck = O ? X(sh.cowlZ) : cy; c.beginPath(); if (F) for (const s of [1, -1]) { c.moveTo(0, s * 0.7); c.quadraticCurveTo(0.3, s * 0.79, cy, s * 0.8); } else { c.moveTo(0.06, -w * 0.745); c.lineTo(ck, -w * 0.855); c.moveTo(0.06, w * 0.745); c.lineTo(ck, w * 0.855); } c.stroke();
    if (!F) { c.strokeStyle = 'rgba(8,6,16,0.22)'; c.lineWidth = 0.03; for (const s of [1, -1]) { c.beginPath(); c.moveTo(0.1, s * w * 0.32); c.lineTo(cy, s * w * 0.5); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.014; for (const s of [1, -1]) { c.beginPath(); c.moveTo(0.1, s * w * 0.35); c.lineTo(cy, s * w * 0.53); c.stroke(); } }
    if (v.hood === 1 || v.hood === 3) for (const s of [1, -1]) for (let i = 0; i < 4; i++) { c.fillStyle = '#050508'; c.fillRect(cy * 0.42 + i * 0.1, s * 0.34 - 0.13, 0.045, 0.26); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(cy * 0.42 + i * 0.1 + 0.045, s * 0.34 - 0.13, 0.01, 0.26); }
    c.fillStyle = '#0a0a10'; c.fillRect(cy + 0.0, -w * 0.84, 0.1, w * 1.68); c.strokeStyle = '#23232c'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(cy + 0.05, -0.5); c.lineTo(cy + 0.08, 0.1); c.moveTo(cy + 0.05, 0.05); c.lineTo(cy + 0.08, 0.6); if (!F) c.stroke();
    c.strokeStyle = line; c.lineWidth = 0.012; const dx = O ? X(O.f.rs[0]) + 0.025 : X(sh.deckZ) + 0.12, dw = O ? 0.78 : 0.82; if (!O?.hatch) c.strokeRect(dx, -w * dw, L - dx - 0.03, w * dw * 2); c.restore();
  }

  // --- Faces ---------------------------------------------------------------------------------------------------------
  const faceSetup = (front: boolean) => { const r = front ? REGION.front : REGION.rear, s = r[2] / (w * 2.1), t = r[3] / SIDE_H; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(s, 0, 0, -t, r[0] + r[2] / 2, r[1] + r[3]); m.save(); m.setTransform(512 / (w * 2.1), 0, 0, -256 / SIDE_H, front ? 256 : 768, 256); };
  const both = (f: (s: number) => void) => { f(1); f(-1); };
  const rr = (k: C, x: number, y: number, W: number, H: number, r = 0.02) => { k.beginPath(); k.roundRect(x, y, W, H, r); };
  const mesh = (x: number, y: number, W: number, H: number, r = 0.03) => { c.fillStyle = '#030306'; rr(c, x, y, W, H, r); c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(120,120,150,0.22)'; c.lineWidth = 0.006; for (let i = -H; i < W + H; i += 0.035) { c.beginPath(); c.moveTo(x + i, y); c.lineTo(x + i + H, y + H); c.moveTo(x + i, y + H); c.lineTo(x + i + H, y); c.stroke(); } c.restore(); };
  const plateArt = (y: number, W = 0.46) => { c.fillStyle = '#e8e8ea'; rr(c, -W / 2, y, W, 0.105, 0.012); c.fill(); c.fillStyle = '#1c3fae'; c.fillRect(-W / 2, y, 0.04, 0.105); c.fillStyle = '#121218'; c.save(); c.translate(0.02, y + 0.05); c.scale(0.01, -0.01); c.font = 'bold 9.4px "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(plate.toUpperCase().slice(0, 9), 0, 0, 37); c.restore(); };
  const shade = () => { const g = c.createLinearGradient(0, 0.1, 0, 1); g.addColorStop(0, 'rgba(6,4,14,0.5)'); g.addColorStop(0.45, 'rgba(6,4,14,0.12)'); g.addColorStop(0.7, 'rgba(255,255,255,0.07)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-w * 1.1, 0, w * 2.2, SIDE_H); };
  const top = sh.hoodF - 0.055; m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 256);

  const mould = (k: C, x: number, [y0, y1]: [number, number], W: number) => { k.fillStyle = 'rgba(8,6,16,0.6)'; k.fillRect(x, y0 - 0.008, W, 0.009); k.fillStyle = 'rgba(255,255,255,0.2)'; k.fillRect(x, y1 - 0.02, W, 0.02); k.fillStyle = 'rgba(8,6,16,0.35)'; k.fillRect(x, y1, W, 0.007); };

  if (F) {
    // Nose and tail of the finely modelled car: seams, plates and shading only, lamps and grilles are cut out and built behind.
    const seam = (pts: [number, number][], front: boolean) => { c.strokeStyle = line; c.lineWidth = 0.009; c.beginPath(); pts.forEach(([s, y], i) => { const x = F.on(front, s, y)[0]; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke(); }, matt = (y: number, W: number) => { c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-W / 2, y, W, 0.105); c.restore(); };
    for (const front of [true, false]) {
      faceSetup(front); m.restore(); if (v.twoTone === 1) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, front ? 0.42 : 0.6); } if (v.twoTone === 3 && !front) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, SIDE_H); } shade();
      if (front) {
        for (const s of [1, -1]) { seam([[s * 0.375, 0.722], [s * 0.45, 0.728], [s * 0.72, 0.735]], true); seam([[s * 0.4, 0.552], [s * 0.7, 0.546], [s * 1.2, 0.552]], true); } seam([[-0.375, 0.722], [0, 0.727], [0.375, 0.722]], true);
        if (!v.frontBumper) { c.fillStyle = '#17181c'; c.fillRect(-w * 1.1, 0, w * 2.2, 0.205); for (const s of [1, -1]) { c.beginPath(); c.moveTo(s * 0.615, 0); c.lineTo(s, 0); c.lineTo(s, 0.3); c.lineTo(s * 0.74, 0.335); c.lineTo(s * 0.615, 0.335); c.fill(); } }
        const k = v.frontBumper; if (k) { const y = MOUTH.y[k], h = MOUTH.h[k], W = MOUTH.w[k]; mesh(-W / 2, y, W, h, 0.04); c.fillStyle = '#5d626e'; c.globalAlpha = 0.5; c.fillRect(-0.4, y + 0.04, 0.8, h - 0.08); c.globalAlpha = 1; }
        plateArt(k ? 0.41 : PLATE_Y, 0.44); matt(k ? 0.41 : PLATE_Y, 0.44); if (v.neon) { c.fillStyle = v.neonColor; c.fillRect(-0.5, 0.205, 1, 0.01); }
      } else {
        for (const s of [1, -1]) seam([[s * 1.3, 0.685], [s * 0.6, 0.685], [0, 0.685]], false); for (const s of [1, -1]) seam([[s * 0.61, 0.985], [s * 0.6, 0.945], [s * 0.542, 0.715], [s * 0.54, 0.685]], false); if (!v.rearBumper) { c.fillStyle = '#17181c'; c.fillRect(-w * 1.1, 0, w * 2.2, 0.32); }
        c.fillStyle = 'rgba(5,4,10,0.55)'; rr(c, -0.3, 0.745, 0.6, 0.135, 0.02); c.fill(); plateArt(0.76, 0.48); matt(0.76, 0.48);
        c.fillStyle = '#0a0a10'; if (v.rearBumper === 2) { c.beginPath(); c.moveTo(-0.7, 0); c.lineTo(0.7, 0); c.lineTo(0.55, 0.36); c.lineTo(-0.55, 0.36); c.fill(); } else if (v.rearBumper === 3) c.fillRect(-0.62, 0, 1.24, 0.5); else c.fillRect(-0.7, 0, 1.4, 0.235);
        for (const s of [1, -1]) { c.fillStyle = '#7a0f1e'; c.fillRect(s > 0 ? 0.56 : -0.74, 0.37, 0.18, 0.028); }
      }
      fineHoles(F, b, front ? 'front' : 'rear', c); c.restore();
    }
    m.setTransform(1, 0, 0, 1, 0, 0); m.fillStyle = '#000'; m.fillRect(0, 0, 1024, 256);
    const disc = ([x, y, r]: readonly [number, number, number], col: string, ring: boolean) => { const g = m.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(0.35, `rgba(${col},${ring ? 0.3 : 0.5})`); g.addColorStop(0.68, `rgba(${col},${ring ? 1 : 0.16})`); g.addColorStop(1, `rgba(${col},0)`); m.fillStyle = g; m.fillRect(x - r, y - r, r * 2, r * 2); };
    disc(DISC.head, '190,0,0', v.headlights === 2); disc(DISC.fog, '110,0,0', false); disc(DISC.tail, '0,255,0', v.taillights === 1); disc(DISC.bar, '0,255,0', false);
  } else {
  // Front
  faceSetup(true); if (v.twoTone === 1) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, 0.42); } shade();
  const smoked = v.headlights === 1, lens = smoked || own?.black ? '#23242c' : '#b9c4da';
  const housing = (pts: [number, number][], s: number) => { for (const k of [c, m]) { k.beginPath(); pts.forEach((p, i) => (i ? k.lineTo(s * p[0], p[1]) : k.moveTo(s * p[0], p[1]))); k.closePath(); } };
  const bulb = (x: number, y: number, r: number, s: number, i = 1) => { const g = c.createRadialGradient(s * x, y, 0, s * x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#dfe6f4'); g.addColorStop(0.8, '#7c869e'); g.addColorStop(1, '#2c303c'); c.fillStyle = g; c.beginPath(); c.ellipse(s * x, y, r, r, 0, 0, 7); c.fill(); const h = m.createRadialGradient(s * x, y, 0, s * x, y, r * 1.5); h.addColorStop(0, `rgba(255,0,0,${i})`); h.addColorStop(0.55, `rgba(255,0,0,${i * 0.75})`); h.addColorStop(1, 'rgba(255,0,0,0)'); m.fillStyle = h; m.beginPath(); m.arc(s * x, y, r * 1.5, 0, 7); m.fill(); if (v.headlights === 2) { m.strokeStyle = 'rgb(255,0,0)'; m.lineWidth = 0.012; m.beginPath(); m.arc(s * x, y, r * 1.02, 0, 7); m.stroke(); } };
  const up = <T extends number[]>(p: T) => p.map((q, i) => (i === 1 ? q + top : q)) as T, LP = lampOf(sh), polys = LP.polys.map((p) => p.map(up)), hp = polys[0], bulbs = LP.bulbs.map(up), brush = new Brush(c, m, top, w, base, true, smoked);
  if (own) own.front(brush);
  both((s) => { for (const hp of polys) { housing(hp, s); c.fillStyle = '#0a0b10'; c.fill(); m.fillStyle = `rgba(255,0,0,${smoked ? 0.06 : 0.2})`; m.fill(); c.save(); c.clip(); c.fillStyle = lens; c.globalAlpha = 0.5; c.fillRect(-1, 0, 2, 1); c.globalAlpha = 1; for (const [x, y, r] of bulbs) bulb(x, y, r, s, smoked ? 0.8 : 1); if (own?.amber) { housing(own.amber.map(up), s); c.fillStyle = smoked ? '#4a2c10' : '#ff9422'; c.fill(); } else if (sh.lamp !== 'classic' && !own) { c.fillStyle = '#ff9422'; c.fillRect(s > 0 ? 0.795 : -0.86, top - 0.16, 0.065, 0.16); } c.restore(); housing(hp, s); c.strokeStyle = 'rgba(5,4,10,0.9)'; c.lineWidth = 0.012; c.stroke(); }
    if (v.headlights === 3) { c.fillStyle = base; c.beginPath(); c.moveTo(s * hp[0][0] * 0.98, top + 0.02); c.lineTo(s * 0.88, top + 0.02); c.lineTo(s * 0.88, top - 0.05); c.lineTo(s * hp[0][0] * 0.98, top - 0.075); c.fill(); m.fillStyle = '#000'; m.fillRect(s > 0 ? 0 : -1, top - 0.055, 1, 0.12); } });
  // Grilles
  if (sh.grille === 'slot') { mesh(-0.36, top - 0.13, 0.72, 0.085); }
  if (sh.grille === 'nostril') { for (const s of [1, -1]) { c.fillStyle = '#d4d7e0'; rr(c, s > 0 ? 0.012 : -0.192, top - 0.132, 0.18, 0.1, 0.035); c.fill(); c.fillStyle = '#060609'; rr(c, s > 0 ? 0.024 : -0.18, top - 0.121, 0.156, 0.078, 0.026); c.fill(); c.fillStyle = '#5a5e6a'; for (let i = 0; i < 7; i++) c.fillRect((s > 0 ? 0.036 : -0.168) + i * 0.0215, top - 0.119, 0.006, 0.074); } }
  if (sh.grille === 'thin') { mesh(-0.4, top - 0.09, 0.8, 0.055); }
  if (sh.grille === 'shield') { const H = (o: number) => { c.beginPath(); c.moveTo(-0.29 - o, top - 0.2 - o); c.lineTo(0.29 + o, top - 0.2 - o); c.lineTo(0.33 + o, top - 0.035 + o); c.lineTo(-0.33 - o, top - 0.035 + o); c.closePath(); }; H(0.016); c.fillStyle = '#d4d7e0'; c.fill(); H(0); c.fillStyle = '#060609'; c.fill(); c.save(); c.clip(); c.fillStyle = '#4a4d58'; for (let i = 0; i < 6; i++) c.fillRect(-0.4, top - 0.185 + i * 0.027, 0.8, 0.007); c.restore(); }
  if (sh.grille === 'slats') { const H = (o: number) => { c.beginPath(); c.moveTo(-0.29 - o, top - 0.185 - o); c.lineTo(0.29 + o, top - 0.185 - o); c.lineTo(0.36 + o, top - 0.02 + o); c.lineTo(-0.36 - o, top - 0.02 + o); c.closePath(); }; H(0.014); c.strokeStyle = 'rgba(8,6,16,0.5)'; c.lineWidth = 0.01; c.stroke(); H(0); c.fillStyle = '#050507'; c.fill(); c.save(); c.clip(); for (let i = 0; i < 5; i++) { const y = top - 0.17 + i * 0.033; c.fillStyle = '#26272e'; c.fillRect(-0.4, y, 0.8, 0.015); c.fillStyle = 'rgba(210,215,230,0.4)'; c.fillRect(-0.4, y + 0.012, 0.8, 0.004); } c.restore(); }
  if (sh.grille === 'smile') { mesh(-0.39, top - 0.13, 0.78, 0.1, 0.03); }
  if (sh.grille === 'slit') { c.fillStyle = '#060609'; rr(c, -0.33, top - 0.115, 0.66, 0.07, 0.02); c.fill(); }
  if (sh.grille === 'mesh') { mesh(-0.4, top - 0.135, 0.8, 0.11, 0.05); c.fillStyle = '#c9ccd4'; c.fillRect(-0.38, top - 0.086, 0.76, 0.014); }
  if (sh.grille === 'chrome') { c.fillStyle = '#d4d7e0'; rr(c, -0.42, top - 0.2, 0.84, 0.2, 0.02); c.fill(); mesh(-0.395, top - 0.18, 0.79, 0.16, 0.01); c.fillStyle = '#8d909c'; for (let i = 0; i < 4; i++) c.fillRect(-0.395, top - 0.16 + i * 0.04, 0.79, 0.009); c.fillStyle = '#d4d7e0'; c.fillRect(-0.008, top - 0.18, 0.016, 0.16); }
  if (!own) { c.strokeStyle = line; c.lineWidth = 0.012; c.beginPath(); c.moveTo(-w, top - 0.2); c.lineTo(w, top - 0.2); c.stroke(); }
  // Bumper by kit: wide mouth with an intercooler behind mesh
  const k = v.frontBumper, mo = mouthOf(sh, k), mouthY = mo.y, mouthH = mo.h, mouthW = mo.w;
  c.fillStyle = '#030306'; c.beginPath(); c.moveTo(-mouthW / 2 + 0.05, mouthY); c.lineTo(mouthW / 2 - 0.05, mouthY); c.lineTo(mouthW / 2, mouthY + mouthH); c.lineTo(-mouthW / 2, mouthY + mouthH); c.fill(); if (k >= 1) { c.save(); c.clip(); c.fillStyle = '#5d626e'; c.fillRect(-0.4, mouthY + 0.035, 0.8, mouthH - 0.075); c.fillStyle = '#23252d'; for (let i = 0; i < 9; i++) c.fillRect(-0.4, mouthY + 0.04 + i * 0.022, 0.8, 0.008); c.restore(); c.globalAlpha = 0.55; mesh(-mouthW / 2 + 0.03, mouthY + 0.005, mouthW - 0.06, mouthH - 0.01); c.globalAlpha = 1; }
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.01; c.beginPath(); c.moveTo(-mouthW / 2, mouthY - 0.008); c.lineTo(mouthW / 2, mouthY - 0.008); c.stroke();
  if (sh.grille === 'slats' && k === 0) for (const x of [-0.27, 0.235]) { c.fillStyle = base; c.fillRect(x, mouthY - 0.01, 0.035, mouthH + 0.02); }
  if (own && k < 2) { if (own.fog) both((s) => { const [x, y, r] = own.fog!; c.fillStyle = '#0a0a10'; c.beginPath(); c.arc(s * x, y, r * 1.4, 0, 7); c.fill(); bulb(x, y, r, s, 0.35); }); } else both((s) => { if (k >= 2) { c.fillStyle = '#030306'; c.beginPath(); c.moveTo(s * 0.63, mouthY + 0.02); c.lineTo(s * 0.84, mouthY + 0.03); c.lineTo(s * 0.86, mouthY + 0.17); c.lineTo(s * 0.65, mouthY + 0.2); c.fill(); c.strokeStyle = 'rgba(120,120,150,0.3)'; c.lineWidth = 0.008; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(s * 0.65, mouthY + 0.06 + i * 0.045); c.lineTo(s * 0.84, mouthY + 0.06 + i * 0.045); c.stroke(); } } else { c.fillStyle = '#0a0a10'; c.beginPath(); c.arc(s * 0.7, 0.34, 0.06, 0, 7); c.fill(); bulb(0.7, 0.34, 0.042, s, 0.35); } if (sh.lamp !== 'projector' && !own) { c.fillStyle = '#ff8a1e'; c.fillRect(s > 0 ? 0.6 : -0.74, top - 0.27, 0.14, 0.035); } });
  if (sh.strip && sh.tail === 'pillar') { c.fillStyle = '#16171c'; for (const x of [-1, 0.6]) c.fillRect(x, sh.strip[0], 0.4, sh.strip[1] - sh.strip[0]); }
  if (v.neon) { c.fillStyle = v.neonColor; c.fillRect(-mouthW / 2, mouthY + mouthH + 0.012, mouthW, 0.014); }
  if (sh.moulding) for (const s of [1, -1]) mould(c, s > 0 ? 0.3 : -w * 1.1, sh.moulding, w * 1.1 - 0.3);
  plateArt(own?.plateF && k === 0 ? own.plateF : sh.moulding && k === 0 ? 0.415 : O && k === 0 ? mouthY + mouthH + 0.012 : mouthY + mouthH * 0.38, 0.4); c.restore(); m.restore();

  // Rear
  faceSetup(false); if (v.twoTone === 1) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, 0.6); } if (v.twoTone === 3) { c.fillStyle = v.paint2; c.fillRect(-w * 1.1, 0, w * 2.2, SIDE_H); } shade();
  const tt = sh.tailY - 0.07, dk = v.taillights === 3, redA = dk ? '#2b0a12' : '#b3142a';
  const lampR = (x: number, y: number, W: number, H: number, r: number, s: number, g = 1) => { for (const q of [c, m]) rr(q, s > 0 ? x : -x - W, y, W, H, r); c.fillStyle = redA; c.fill(); c.strokeStyle = '#08060c'; c.lineWidth = 0.012; c.stroke(); m.fillStyle = `rgba(0,255,0,${g})`; m.fill(); };
  const round = (x: number, y: number, r: number, s: number) => { c.fillStyle = '#0a0a10'; c.beginPath(); c.arc(s * x, y, r * 1.12, 0, 7); c.fill(); c.fillStyle = redA; c.beginPath(); c.arc(s * x, y, r, 0, 7); c.fill(); c.fillStyle = dk ? '#3d1018' : '#e84a5a'; c.beginPath(); c.arc(s * x, y, r * 0.42, 0, 7); c.fill(); const g = m.createRadialGradient(s * x, y, r * 0.2, s * x, y, r); g.addColorStop(0, 'rgba(0,120,0,1)'); g.addColorStop(0.7, 'rgba(0,255,0,1)'); g.addColorStop(1, 'rgba(0,160,0,1)'); m.fillStyle = g; m.beginPath(); m.arc(s * x, y, r, 0, 7); m.fill(); };
  const amber = (x: number, y: number, W: number, H: number, s: number, col = '#f08a1c') => { c.fillStyle = dk ? '#3a220c' : col; c.fillRect(s > 0 ? x : -x - W, y, W, H); };
  const style = v.taillights === 1 ? 'quad' : v.taillights === 2 ? 'bar' : sh.tail;
  const tb = new Brush(c, m, tt, w, base, false, dk), plateR = own?.plateR ?? 0.635;
  if (style === 'own' && own) { both((s) => { for (const p of tailOf(sh, 'own')) { tb.one(p, own.housing ?? redA, own.housing ? 0 : 0.55, false, s); c.strokeStyle = '#08060c'; c.lineWidth = 0.012; c.stroke(); } }); own.rear(tb); }
  else if (style === 'bar') { c.fillStyle = '#08080c'; rr(c, -0.84, tt - 0.16, 1.68, 0.14); c.fill(); both((s) => lampR(0.02, tt - 0.145, 0.8, 0.11, 0.02, s, 0.85)); }
  else both((s) => {
    if (style === 'quad') { round(0.7, tt - 0.105, 0.085, s); round(0.47, tt - 0.105, 0.072, s); }
    if (style === 'block') { lampR(0.56, tt - 0.28, 0.27, 0.3, 0.02, s); amber(0.58, tt - 0.265, 0.23, 0.05, s); c.fillStyle = '#e8e8ee'; c.fillRect(s > 0 ? 0.58 : -0.81, tt - 0.205, 0.23, 0.05); }
    if (style === 'corner') { lampR(0.45, tt - 0.17, 0.38, 0.14, 0.015, s); amber(0.62, tt - 0.075, 0.2, 0.035, s); c.fillStyle = '#e8e8ee'; c.fillRect(s > 0 ? 0.47 : -0.58, tt - 0.075, 0.11, 0.035); }
    if (style === 'wide') { lampR(0.3, tt - 0.15, 0.53, 0.115, 0.03, s); amber(0.66, tt - 0.14, 0.15, 0.04, s); }
    if (style === 'drop' || style === 'post') { for (const q of [c, m]) { q.beginPath(); TAILS[style][0].forEach((p, i) => (i ? q.lineTo(s * p[0], tt + p[1]) : q.moveTo(s * p[0], tt + p[1]))); q.closePath(); } c.fillStyle = redA; c.fill(); c.strokeStyle = '#08060c'; c.lineWidth = 0.012; c.stroke(); m.fillStyle = 'rgba(0,255,0,1)'; m.fill(); const oval = (x: number, y: number, rx: number, ry: number, col: string) => { for (const q of [c, m]) { q.beginPath(); q.ellipse(s * x, tt + y, rx, ry, 0, 0, 7); q.fillStyle = q === c ? (dk ? '#3a3036' : col) : '#000'; q.fill(); } }; if (style === 'post') { oval(0.705, -0.19, 0.046, 0.04, '#f0a040'); oval(0.705, -0.285, 0.052, 0.034, '#dfe2ea'); } else { oval(0.7, -0.05, 0.045, 0.034, '#f0a040'); oval(0.72, -0.155, 0.05, 0.026, '#dfe2ea'); } }
    if (style === 'wedge') { for (const q of [c, m]) { q.beginPath(); TAILS.wedge[0].forEach((p, i) => (i ? q.lineTo(s * p[0], tt + p[1]) : q.moveTo(s * p[0], tt + p[1]))); q.closePath(); } c.fillStyle = redA; c.fill(); c.save(); c.clip(); amber(0.5, tt - 0.075, 0.36, 0.04, s, '#e6d6d8'); c.restore(); c.strokeStyle = '#08060c'; c.lineWidth = 0.012; c.stroke(); m.fillStyle = 'rgba(0,255,0,0.75)'; m.fill(); round(0.74, tt - 0.165, 0.06, s); }
    if (style === 'pillar') { lampR(0.56, tt - 0.2, 0.2, 0.2, 0.015, s, 0.8); amber(0.57, tt - 0.19, 0.18, 0.045, s, '#e8c8cc'); }
    if (style === 'rally') { lampR(0.44, tt - 0.17, 0.4, 0.13, 0.04, s); amber(0.46, tt - 0.16, 0.12, 0.1, s, '#e8e8ee'); amber(0.72, tt - 0.16, 0.1, 0.1, s); }
    if (style === 'ribbed') { lampR(0.42, tt - 0.18, 0.43, 0.15, 0.01, s); c.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 0; i < 4; i++) c.fillRect(s > 0 ? 0.42 : -0.85, tt - 0.165 + i * 0.036, 0.43, 0.012); amber(0.72, tt - 0.18, 0.13, 0.15, s); }
  });
  c.strokeStyle = line; c.lineWidth = 0.012; c.beginPath(); c.moveTo(-w, 0.6 + up0); c.lineTo(w, 0.6 + up0); c.stroke(); if (sh.darkBumper) { c.fillStyle = '#23252b'; c.fillRect(-w * 1.1, 0, w * 2.2, 0.52); } if (sh.strip && sh.tail === 'pillar') { c.fillStyle = '#16171c'; c.fillRect(-w * 1.1, sh.strip[0], w * 2.2, sh.strip[1] - sh.strip[0]); } c.fillStyle = 'rgba(5,4,10,0.55)'; rr(c, -0.3, plateR - 0.02, 0.6, 0.15); c.fill(); plateArt(plateR, 0.48);
  c.fillStyle = '#0a0a10'; if (up0) c.fillRect(-w * 1.1, 0, w * 2.2, 0.26 + up0); if (v.rearBumper === 2) { c.beginPath(); c.moveTo(-0.7, 0); c.lineTo(0.7, 0); c.lineTo(0.55, 0.36); c.lineTo(-0.55, 0.36); c.fill(); } else if (v.rearBumper === 3) { c.fillRect(-0.62, 0, 1.24, 0.5); } else c.fillRect(-0.5, 0, 1, 0.24);
  if (b.car !== 'lada') both((s) => { c.fillStyle = '#7a0f1e'; c.fillRect(s > 0 ? 0.62 : -0.8, 0.42 + (up0 ? 0.12 : 0), 0.18, 0.03); });
  c.restore(); m.restore(); }
  solids(m); { const g = holeOf(sh), y = BADGES[b.car]?.front?.[0] ?? 0; paintBadges(c, b.car, base, g && y > top - g[1] && y < top - g[2] ? '#08080c' : base, F !== null); }

  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const mask = new THREE.CanvasTexture(mk); mask.anisotropy = 4;
  return { map, mask };
}
