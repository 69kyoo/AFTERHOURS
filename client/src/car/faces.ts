import type { C } from './skin.ts';

type Pt = [number, number];
/** Draws on a nose or a tail in metres: x from the middle, y from the bonnet or boot edge, up. Paints the colour and the lamp mask together. */
export class Brush {
  constructor(readonly c: C, readonly m: C, private o: number, readonly w: number, readonly base: string, readonly front: boolean, readonly dim: boolean) {}
  private path(k: C, p: Pt[], s: number) { k.beginPath(); p.forEach((q, i) => (i ? k.lineTo(s * q[0], this.o + q[1]) : k.moveTo(s * q[0], this.o + q[1]))); k.closePath(); }
  /** Lamp mask colour: white light at the front, red at the back, or an indicator. */
  glow(a: number, turn = false) { return `rgba(${turn ? '0,0,255' : this.front ? '255,0,0' : '0,255,0'},${a})`; }
  /** A filled outline on both sides. `g` is how brightly it lights up. */
  area(p: Pt[], fill: string | null, g = 0, turn = false) { for (const s of [1, -1]) this.one(p, fill, g, turn, s); }
  one(p: Pt[], fill: string | null, g = 0, turn = false, s = 1) { if (fill) { this.path(this.c, p, s); this.c.fillStyle = fill; this.c.fill(); } if (g) { this.path(this.m, p, s); this.m.fillStyle = this.glow(g, turn); this.m.fill(); } }
  /** A stroke along points, on both sides. */
  line(p: Pt[], wd: number, col: string | null, g = 0) { for (const s of [1, -1]) for (const k of [this.c, this.m]) { const st = k === this.c ? col : g ? this.glow(g) : null; if (!st) continue; k.save(); k.strokeStyle = st; k.lineWidth = wd; k.lineJoin = k.lineCap = 'round'; k.beginPath(); p.forEach((q, i) => (i ? k.lineTo(s * q[0], this.o + q[1]) : k.moveTo(s * q[0], this.o + q[1]))); k.stroke(); k.restore(); } }
  disc(x: number, y: number, r: number, fill: string | null, g = 0, turn = false, ry = r) { for (const s of [1, -1]) for (const k of [this.c, this.m]) { const f = k === this.c ? fill : g ? this.glow(g, turn) : null; if (!f) continue; k.fillStyle = f; k.beginPath(); k.ellipse(s * x, this.o + y, r, ry, 0, 0, 7); k.fill(); } }
  ring(x: number, y: number, r: number, wd: number, col: string | null, g = 0) { for (const s of [1, -1]) for (const k of [this.c, this.m]) { const f = k === this.c ? col : g ? this.glow(g) : null; if (!f) continue; k.strokeStyle = f; k.lineWidth = wd; k.beginPath(); k.arc(s * x, this.o + y, r, 0, 7); k.stroke(); } }
  /** Runs `f` with drawing limited to an outline (centred ones need only one side). */
  inside(p: Pt[], f: () => void) { this.c.save(); this.path(this.c, p, 1); this.c.clip(); f(); this.c.restore(); }
  bars(x0: number, x1: number, y0: number, y1: number, n: number, share: number, col: string, upright = false) { this.c.fillStyle = col; for (let i = 0; i < n; i++) if (upright) { const d = (x1 - x0) / n; this.c.fillRect(x0 + d * i, this.o + y0, d * share, y1 - y0); } else { const d = (y1 - y0) / n; this.c.fillRect(x0, this.o + y0 + d * i, x1 - x0, d * share); } }
  /** Honeycomb. */
  comb(x0: number, x1: number, y0: number, y1: number, r: number, col = 'rgba(130,134,150,0.42)') { const c = this.c; c.strokeStyle = col; c.lineWidth = r * 0.22; let j = 0; for (let y = y0; y < y1 + r; y += r * 0.86, j++) for (let x = x0 + (j % 2) * r; x < x1 + r; x += r * 2) { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = (i / 6) * 6.2832 + 0.5236; c.lineTo(x + Math.cos(a) * r * 0.98, this.o + y + Math.sin(a) * r * 0.58); } c.stroke(); } }
  text(s: string, x: number, y: number, h: number, col: string, font = '800') { const c = this.c; c.save(); c.translate(x, this.o + y); c.scale(0.01, -0.01); c.font = `${font} ${h * 100}px "Barlow Condensed", "Arial Narrow", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); }
  get red() { return this.dim ? '#2b0a12' : '#b3142a'; }
  get bright() { return this.dim ? '#4a141e' : '#e23a4c'; }
  get amber() { return this.dim ? '#3a220c' : '#f08a1c'; }
  get clear() { return this.dim ? '#3a363e' : '#e2e5ec'; }
}
/** Side of a car while it is painted: X runs back from the nose, y is height, both in metres. */
export interface Flank { a: C; left: boolean; L: number; wheelF: number; wheelR: number; Ra: number; base: string; belt(x: number): number; /** Lettering that reads the right way round on both sides. */ text(s: string, x: number, y: number, h: number, col: string, font?: string): void }
/** What one car's face is made of. Lamp and tail outlines are shared by the painter, the lenses and the lid that has to miss them. */
export interface Own {
  lamps: Pt[][]; /** Reflectors: x, y, radius. */ bulbs: [number, number, number][]; amber?: Pt[]; /** Black housings instead of clear ones. */ black?: boolean; /** How far the lenses stand out. */ bulge?: number;
  /** Recess for the grille: half width, bottom, top. */ hole?: [number, number, number]; /** Lower opening of the stock bumper: bottom (absolute), height, width. */ mouth: [number, number, number]; /** Fog lamps: x, height, radius. */ fog?: [number, number, number];
  tails: Pt[][]; /** Unlit housing colour, for tails that draw their own lights. */ housing?: string; plateF?: number; plateR?: number; /** Side markers, as American cars have. */ markers?: boolean;
  front(k: Brush): void; rear(k: Brush): void; side?(f: Flank): void;
}
const box = (x: number, y: number, W: number, H: number): Pt[] => [[x, y], [x + W, y], [x + W, y + H], [x, y + H]];
const disc = (x: number, y: number, q: number, ry = q, n = 14): Pt[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * q, y + Math.sin((i / n) * 6.2832) * ry]);
/** Symmetric outline from its right half, listed from top to bottom. */
const sym = (h: Pt[]): Pt[] => [...h, ...[...h].reverse().map(([x, y]): Pt => [-x, y])];
const CHROME = '#d4d7e0', INK = '#060609', LED = '#f2f6ff';
/** The snarling cat on the front wings, in a handful of strokes. */
export function cat(c: C, x: number, y: number, r: number, col: string, eye: string, flip = 1) { c.save(); c.translate(x, y); c.scale(r * flip, r); const p = (f: string, ...q: number[]) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.closePath(); c.fill(); }; p(col, -0.9, 0.2, -0.72, 0.95, -0.35, 0.62, 0.3, 0.66, 0.62, 1.0, 0.66, 0.45, 1.0, 0.12, 0.92, -0.2, 0.5, -0.22, 0.86, -0.42, 0.7, -0.8, 0.2, -0.95, -0.25, -0.62, -0.62, -0.5); p(eye, 0.1, 0.24, 0.56, 0.36, 0.46, 0.12); p(eye, 0.28, -0.28, 0.72, -0.36, 0.62, -0.7, 0.22, -0.74, 0.1, -0.5); p(eye, -0.6, 0.62, -0.42, 0.48, -0.62, 0.3); c.restore(); }
const lipLine = (f: Flank, y: number, col = 'rgba(8,6,16,0.45)') => { f.a.strokeStyle = col; f.a.lineWidth = 0.009; f.a.beginPath(); f.a.moveTo(f.wheelF + f.Ra + 0.05, y); f.a.lineTo(f.wheelR - f.Ra - 0.04, y + 0.02); f.a.stroke(); };
/** Door-to-wheel hollow of the big Dodges. */
const scallop = (f: Flank, y: number) => { const { a } = f, x0 = f.wheelF + f.Ra + 0.12, x1 = f.wheelR - f.Ra + 0.02; a.fillStyle = 'rgba(6,4,14,0.2)'; a.beginPath(); a.moveTo(x0, y - 0.03); a.lineTo(x1, y + 0.03); a.quadraticCurveTo(x1 - 0.1, y - 0.18, x1 - 0.42, y - 0.24); a.lineTo(x0 + 0.1, y - 0.2); a.fill(); a.strokeStyle = 'rgba(255,255,255,0.26)'; a.lineWidth = 0.012; a.beginPath(); a.moveTo(x0, y - 0.024); a.lineTo(x1, y + 0.036); a.stroke(); };
const markers = (f: Flank, y: number) => { f.a.fillStyle = '#ff8a1e'; f.a.fillRect(f.wheelF - f.Ra - 0.26, y, 0.14, 0.03); f.a.fillStyle = '#8c1020'; f.a.fillRect(f.wheelR + f.Ra + 0.14, y, 0.15, 0.03); };
/** Small blinker behind the front wheel, as on European cars. */
const blinker = (f: Flank, y: number) => { f.a.fillStyle = 'rgba(8,6,16,0.6)'; f.a.fillRect(f.wheelF + f.Ra + 0.05, y - 0.02, 0.085, 0.04); f.a.fillStyle = '#ffa033'; f.a.fillRect(f.wheelF + f.Ra + 0.058, y - 0.013, 0.069, 0.026); };

const S_LAMP: Pt[] = [[0.4, -0.115], [0.45, -0.155], [0.6, -0.17], [0.8, -0.155], [0.83, -0.05], [0.76, -0.005], [0.58, -0.01], [0.43, -0.05]];
const G5: Pt[] = [[0.4, -0.07], [0.47, -0.17], [0.6, -0.2], [0.76, -0.17], [0.84, -0.04], [0.83, 0.01], [0.66, 0.0], [0.45, -0.035]];
const G5T: Pt[] = [[0.5, -0.15], [0.57, -0.255], [0.8, -0.27], [0.82, -0.02], [0.56, -0.015], [0.51, -0.05]];
const G6T: Pt[] = [[0.43, -0.14], [0.5, -0.19], [0.82, -0.21], [0.83, -0.02], [0.46, -0.03]];
const G7T: Pt[] = [[0.41, -0.12], [0.47, -0.18], [0.82, -0.2], [0.83, -0.005], [0.43, -0.025]];
const DOUBLE = (x0: number, x1: number, y0: number, y1: number): Pt[] => [[x0, y1], [x0 + 0.01, y0], [x1, y0], [x1 + 0.012, y1]];

export const OWN = {
  supra: {
    lamps: [S_LAMP], bulbs: [[0.745, -0.085, 0.056], [0.61, -0.09, 0.054], [0.49, -0.095, 0.036]], mouth: [0.245, 0.15, 0.94], plateF: 0.415, plateR: 0.42, bulge: 0.028,
    tails: [[[0.26, -0.115], [0.29, -0.17], [0.78, -0.18], [0.82, -0.11], [0.78, -0.045], [0.29, -0.05]]], housing: '#1c0a0e',
    front(k) { k.area([[0.55, -0.36], [0.8, -0.35], [0.82, -0.27], [0.58, -0.27]], INK); k.disc(0.69, -0.31, 0.036, '#ffb45a', 0.5, true); k.line([[0.0, -0.028], [0.38, -0.03]], 0.008, 'rgba(8,6,16,0.6)'); },
    rear(k) { for (const [x, f, g] of [[0.735, k.red, 1], [0.605, k.red, 1], [0.475, k.amber, 0], [0.35, k.clear, 0]] as const) { k.disc(x, -0.112, 0.058, '#050508'); k.disc(x, -0.112, 0.05, f, g); if (g) k.disc(x, -0.112, 0.022, k.bright, g); } },
  },
  charger: {
    lamps: [[[0.5, -0.13], [0.86, -0.155], [0.88, -0.035], [0.52, -0.03]]], bulbs: [[0.75, -0.095, 0.04], [0.62, -0.09, 0.036]], black: true, hole: [0.47, 0.15, 0.03], mouth: [0.24, 0.2, 1.34], plateF: 0.47, plateR: 0.44, markers: true,
    tails: [[[0.02, -0.175], [0.8, -0.175], [0.87, -0.11], [0.84, -0.03], [0.02, -0.03]]], housing: '#17080c',
    front(k) { const g: Pt[] = [[-0.5, -0.15], [0.5, -0.15], [0.5, -0.03], [-0.5, -0.03]]; k.one(g, INK); k.inside(g, () => k.comb(-0.5, 0.5, -0.15, -0.03, 0.022)); k.line([[0.52, -0.045], [0.85, -0.05], [0.845, -0.135], [0.56, -0.115]], 0.014, LED, 0.9); k.text('SRT', 0.33, -0.09, 0.07, '#c9ccd4', 'italic 900'); k.area(box(0.7, -0.42, 0.13, 0.1), '#0a0a10'); },
    rear(k) { k.line([[0, -0.05], [0.79, -0.05], [0.835, -0.075], [0.835, -0.12], [0.79, -0.153], [0, -0.153]], 0.024, k.bright, 1); k.area(box(0.0, -0.122, 0.74, 0.042), '#0a0608'); k.area(box(0.62, -0.125, 0.12, 0.048), k.clear); },
    side(f) { scallop(f, 0.8); markers(f, 0.56); f.text('SUPERCHARGED', f.wheelF + f.Ra + 0.32, 0.45, 0.06, '#c9ccd4', 'italic 800'); cat(f.a, f.wheelF + f.Ra + 0.12, 0.72, 0.075, '#c9ccd4', '#101015', f.left ? -1 : 1); },
  },
  challenger: {
    lamps: [disc(0.71, -0.092, 0.066), disc(0.55, -0.092, 0.058)], bulbs: [[0.71, -0.092, 0.056], [0.55, -0.092, 0.048]], hole: [0.8, 0.175, 0.012], mouth: [0.25, 0.15, 1.24], plateF: 0.44, plateR: 0.44, bulge: 0.034, markers: true,
    tails: [[[0.17, -0.165], [0.83, -0.165], [0.84, -0.035], [0.17, -0.035]]], housing: '#17080c',
    front(k) { const g: Pt[] = [[-0.8, -0.175], [0.8, -0.175], [0.8, -0.012], [-0.8, -0.012]]; k.one(g, INK); k.inside(box(-0.47, -0.165, 0.94, 0.14), () => k.comb(-0.47, 0.47, -0.165, -0.025, 0.022)); k.line([[0, -0.172], [0.79, -0.172]], 0.007, 'rgba(210,214,226,0.5)'); k.ring(0.71, -0.092, 0.058, 0.01, LED, 0.9); k.ring(0.55, -0.092, 0.05, 0.01, LED, 0.9); k.text('SRT', 0.3, -0.095, 0.07, '#c4202c', 'italic 900'); k.area(box(0.66, -0.36, 0.14, 0.07), '#0a0a10'); k.area(box(0.69, -0.34, 0.08, 0.03), k.amber, 0.8, true); },
    rear(k) { k.one(sym([[0.17, -0.035], [0.17, -0.165]]), '#0b0b10'); k.line([[0.2, -0.055], [0.81, -0.055], [0.815, -0.145], [0.2, -0.145], [0.2, -0.055]], 0.024, k.bright, 1); k.area(box(0.24, -0.125, 0.54, 0.05), '#240a10', 0.35); k.text('DODGE', 0, -0.1, 0.075, '#c9ccd4', '700'); },
    side(f) { const { a } = f; a.strokeStyle = 'rgba(8,6,16,0.4)'; a.lineWidth = 0.013; a.beginPath(); a.moveTo(0.2, 0.7); a.bezierCurveTo(f.L * 0.35, 0.735, f.L * 0.55, 0.72, f.wheelR - f.Ra - 0.2, 0.765); a.quadraticCurveTo(f.wheelR - 0.2, 0.87, f.L - 0.2, 0.88); a.stroke(); markers(f, 0.52); f.text('SUPERCHARGED', f.wheelF + f.Ra + 0.36, 0.58, 0.06, '#c9ccd4', 'italic 800'); cat(a, f.wheelF + f.Ra + 0.14, 0.75, 0.08, '#c9ccd4', '#101015', f.left ? -1 : 1); },
  },
  trackhawk: {
    lamps: [[[0.5, -0.185], [0.84, -0.18], [0.89, -0.03], [0.5, -0.03]]], bulbs: [[0.75, -0.11, 0.052], [0.6, -0.11, 0.05]], black: true, mouth: [0.41, 0.23, 1.16], fog: [0.72, 0.5, 0.045], plateF: 0.68, plateR: 0.84, markers: true,
    tails: [[[0.5, -0.2], [0.84, -0.21], [0.87, -0.03], [0.55, -0.03]]],
    front(k) { for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.128; k.one([[x - 0.052, -0.175], [x + 0.052, -0.175], [x + 0.052, -0.04], [x - 0.052, -0.04]], '#c9ccd4'); const g: Pt[] = [[x - 0.044, -0.168], [x + 0.044, -0.168], [x + 0.044, -0.047], [x - 0.044, -0.047]]; k.one(g, INK); k.inside(g, () => k.comb(x - 0.05, x + 0.05, -0.17, -0.045, 0.016)); } k.line([[0.52, -0.05], [0.85, -0.05], [0.82, -0.165]], 0.014, LED, 0.9); k.area([[0.62, -0.55], [0.82, -0.55], [0.82, -0.36], [0.64, -0.38]], INK); k.disc(0.72, -0.465, 0.042, '#dfe6f4', 0.35); },
    rear(k) { k.line([[0.56, -0.055], [0.82, -0.055], [0.8, -0.18], [0.54, -0.175]], 0.022, k.bright, 1); k.area(box(0.58, -0.135, 0.19, 0.05), k.clear); },
    side(f) { const { a } = f; a.fillStyle = '#101015'; a.fillRect(f.wheelF + f.Ra, 0, f.wheelR - f.wheelF - f.Ra * 2, 0.42); markers(f, 0.66); f.text('SUPERCHARGED', f.wheelF + f.Ra + 0.36, 0.62, 0.06, '#c9ccd4', 'italic 800'); f.text('GRAND CHEROKEE', f.wheelF + f.Ra + 0.38, 0.72, 0.06, '#c9ccd4', '700'); },
  },
  m5: {
    lamps: [[[0.3, -0.1], [0.4, -0.165], [0.58, -0.18], [0.76, -0.13], [0.85, -0.03], [0.85, 0.012], [0.7, -0.012], [0.5, -0.04], [0.32, -0.05]]], bulbs: [[0.64, -0.095, 0.054], [0.485, -0.105, 0.054]], hole: [0.225, 0.175, 0.022], mouth: [0.21, 0.19, 1.0], plateF: 0.42, plateR: 0.72,
    amber: [[0.735, -0.1], [0.84, -0.02], [0.84, 0.006], [0.72, -0.015]],
    tails: [[[0.42, -0.1], [0.55, -0.12], [0.62, -0.23], [0.83, -0.25], [0.84, -0.01], [0.44, -0.03]]],
    front(k) { for (const s of [1, -1]) { const g: Pt[] = [[0.02, -0.17], [0.17, -0.17], [0.215, -0.1], [0.2, -0.026], [0.03, -0.026], [0.014, -0.1]], q: Pt[] = g.map(([x, y]) => [0.112 + (x - 0.112) * 0.83, -0.098 + (y + 0.098) * 0.8]); k.one(g, CHROME, 0, false, s); k.one(q, INK, 0, false, s); k.inside(q.map(([x, y]): Pt => [s * x, y]), () => k.bars(s > 0 ? 0.02 : -0.21, s > 0 ? 0.21 : -0.02, -0.17, -0.03, 8, 0.3, '#6a6e7a', true)); } k.ring(0.64, -0.095, 0.056, 0.01, '#ffe9c0', 0.8); k.ring(0.485, -0.105, 0.056, 0.01, '#ffe9c0', 0.8); k.line([[0.36, -0.045], [0.52, -0.035], [0.72, -0.008]], 0.014, 'rgba(20,22,30,0.85)'); k.area([[0.56, -0.5], [0.84, -0.49], [0.82, -0.32], [0.6, -0.34]], INK); },
    rear(k) { k.area([[0.45, -0.045], [0.83, -0.028], [0.83, -0.075], [0.58, -0.085], [0.46, -0.09]], k.clear); k.area([[0.6, -0.04], [0.83, -0.03], [0.83, -0.07], [0.6, -0.08]], k.amber, 0.7, true); k.line([[0.47, -0.105], [0.6, -0.11]], 0.012, k.bright, 1); k.line([[0.66, -0.13], [0.82, -0.125]], 0.016, k.bright, 1); k.line([[0.66, -0.175], [0.82, -0.17]], 0.016, k.bright, 1); },
    side(f) { const { a } = f, x = f.wheelF + f.Ra + 0.07; a.fillStyle = '#101015'; a.beginPath(); a.moveTo(x, 0.66); a.lineTo(x + 0.2, 0.7); a.lineTo(x + 0.2, 0.75); a.lineTo(x, 0.74); a.fill(); a.fillStyle = CHROME; a.fillRect(x, 0.7, 0.2, 0.01); f.text('M5', x + 0.11, 0.8, 0.055, '#c9ccd4', 'italic 900'); a.fillStyle = 'rgba(255,255,255,0.14)'; a.fillRect(f.wheelF + f.Ra + 0.1, 0.34, f.wheelR - f.wheelF - f.Ra * 2 - 0.2, 0.012); lipLine(f, 0.36); },
  },
  octavia: {
    lamps: [[[0.39, -0.165], [0.78, -0.18], [0.82, -0.01], [0.4, -0.012]]], bulbs: [[0.67, -0.095, 0.064], [0.505, -0.092, 0.058]], hole: [0.31, 0.175, 0.02], mouth: [0.22, 0.17, 1.1], fog: [0.68, 0.31, 0.05], plateF: 0.42, plateR: 0.62,
    amber: [[0.745, -0.17], [0.8, -0.17], [0.82, -0.012], [0.75, -0.012]],
    tails: [[[0.5, -0.28], [0.8, -0.29], [0.82, -0.02], [0.55, -0.02], [0.52, -0.1]]],
    front(k) { const g = sym([[0.34, -0.005], [0.3, -0.19]]), q = sym([[0.31, -0.025], [0.275, -0.172]]); k.one(g, CHROME); k.one(q, INK); k.inside(q, () => k.bars(-0.31, 0.31, -0.18, -0.02, 17, 0.3, '#565a66', true)); k.one(sym([[0.035, -0.005], [0.04, -0.19]]), k.base); },
    rear(k) { k.area([[0.515, -0.19], [0.81, -0.19], [0.812, -0.12], [0.525, -0.12]], k.clear); k.area([[0.62, -0.185], [0.81, -0.185], [0.812, -0.125], [0.62, -0.125]], k.amber, 0.8, true); k.line([[0.55, -0.045], [0.8, -0.045]], 0.02, k.bright, 1); k.line([[0.52, -0.245], [0.79, -0.25]], 0.02, k.bright, 1); },
    side: (f) => blinker(f, 0.7),
  },
  matiz: {
    lamps: [disc(0.545, -0.1, 0.118, 0.1, 18)], bulbs: [[0.56, -0.1, 0.078]], amber: [[0.44, -0.16], [0.475, -0.18], [0.475, -0.02], [0.44, -0.04]], hole: [0.15, 0.2, 0.15], mouth: [0.27, 0.13, 0.86], fog: [0.56, 0.33, 0.042], plateF: 0.43, plateR: 0.62, bulge: 0.045,
    tails: [[[0.47, -0.31], [0.63, -0.32], [0.68, -0.18], [0.67, -0.02], [0.52, -0.02], [0.48, -0.15]]],
    front(k) { const g = disc(0, -0.175, 0.17, 0.034, 18); k.one(g, CHROME); k.one(disc(0, -0.175, 0.155, 0.022, 18), INK); k.ring(0.545, -0.1, 0.114, 0.012, 'rgba(8,6,16,0.5)'); },
    rear(k) { k.disc(0.6, -0.085, 0.052, k.bright, 1); k.disc(0.585, -0.18, 0.045, k.amber, 0.9, true); k.disc(0.56, -0.265, 0.038, k.clear); },
    side: (f) => blinker(f, 0.72),
  },
  golf4: {
    lamps: [[[0.41, -0.175], [0.44, -0.19], [0.75, -0.19], [0.79, -0.15], [0.81, -0.01], [0.42, -0.012]]], bulbs: [[0.665, -0.1, 0.07], [0.505, -0.1, 0.062]], hole: [0.375, 0.165, 0.022], mouth: [0.21, 0.185, 1.04], plateF: 0.43, plateR: 0.4,
    amber: [[0.74, -0.18], [0.79, -0.14], [0.81, -0.012], [0.765, -0.012]],
    tails: [[[0.52, -0.31], [0.78, -0.31], [0.8, -0.02], [0.54, -0.02]]],
    front(k) { const q = sym([[0.385, -0.018], [0.375, -0.17]]); k.one(q, INK); k.inside(q, () => k.bars(-0.39, 0.39, -0.15, -0.02, 3, 0.34, '#4e525d')); k.area([[0.56, -0.5], [0.8, -0.5], [0.8, -0.34], [0.58, -0.34]], INK); k.line([[0.6, -0.42], [0.78, -0.42]], 0.01, '#4e525d'); k.text('R32', 0.27, -0.095, 0.05, '#c9ccd4', 'italic 800'); },
    rear(k) { k.area([[0.535, -0.12], [0.795, -0.12], [0.798, -0.035], [0.54, -0.035]], k.dim ? '#23080e' : '#7e0e1c', 0.7); k.disc(0.67, -0.2, 0.064, k.bright, 1); k.disc(0.67, -0.2, 0.034, k.clear); k.area([[0.525, -0.3], [0.775, -0.3], [0.78, -0.272], [0.527, -0.272]], k.amber, 0.7, true); },
    side: (f) => { blinker(f, 0.7); f.text('R32', f.wheelF + f.Ra + 0.1, 0.6, 0.05, '#c9ccd4', 'italic 800'); },
  },
  golf5: {
    lamps: [G5], bulbs: [[0.68, -0.095, 0.064], [0.535, -0.105, 0.058]], black: true, hole: [0.35, 0.21, 0.022], mouth: [0.235, 0.16, 0.86], plateF: 0.4, plateR: 0.4,
    amber: [[0.78, -0.11], [0.835, -0.035], [0.825, 0.004], [0.765, -0.004]],
    tails: [G5T],
    front(k) { const g = sym([[0.385, -0.012], [0.33, -0.215]]), q = sym([[0.37, -0.026], [0.32, -0.2]]); k.one(g, '#c4121f'); k.one(q, INK); k.inside(q, () => k.comb(-0.38, 0.38, -0.21, -0.02, 0.024)); k.one(sym([[0.33, -0.23], [0.32, -0.26]]), '#0b0b10'); k.area([[0.48, -0.5], [0.79, -0.5], [0.8, -0.34], [0.52, -0.36]], INK); k.line([[0.54, -0.43], [0.78, -0.42]], 0.012, '#4e525d'); k.text('GTI', 0.25, -0.125, 0.06, '#d8202c', '800'); },
    rear(k) { k.disc(0.71, -0.105, 0.07, k.bright, 1); k.disc(0.71, -0.105, 0.036, k.amber, 0.7, true); k.disc(0.62, -0.2, 0.046, k.bright, 1); k.disc(0.62, -0.2, 0.022, k.clear); k.disc(0.745, -0.225, 0.03, k.clear); },
    side: (f) => { blinker(f, 0.72); lipLine(f, 0.4); f.text('GTI', f.wheelF + f.Ra + 0.1, 0.62, 0.05, '#c4121f', '800'); },
  },
  golf6: {
    lamps: [[[0.4, -0.12], [0.47, -0.165], [0.72, -0.17], [0.81, -0.07], [0.83, 0.012], [0.42, -0.03]]], bulbs: [[0.67, -0.09, 0.056], [0.52, -0.1, 0.052]], black: true, hole: [0.375, 0.135, 0.032], mouth: [0.215, 0.215, 1.0], plateF: 0.42, plateR: 0.4,
    amber: [[0.755, -0.12], [0.8, -0.065], [0.822, 0.002], [0.745, -0.005]],
    tails: [G6T], housing: undefined,
    front(k) { const q = sym([[0.395, -0.03], [0.38, -0.14]]); k.one(q, INK); k.inside(q, () => k.comb(-0.4, 0.4, -0.14, -0.03, 0.02)); k.line([[0, -0.045], [0.385, -0.045]], 0.009, CHROME); k.line([[0, -0.127], [0.37, -0.127]], 0.009, CHROME); k.area([[0.54, -0.52], [0.8, -0.52], [0.8, -0.34], [0.56, -0.36]], INK); for (const y of [-0.47, -0.4]) k.line([[0.58, y], [0.77, y]], 0.011, '#5a5e6a'); k.text('GTD', 0.24, -0.087, 0.045, '#d4d7e0', '800'); },
    rear(k) { k.line([[0.5, -0.05], [0.8, -0.045], [0.8, -0.175], [0.54, -0.165]], 0.026, k.bright, 1); k.area(box(0.56, -0.135, 0.19, 0.05), k.clear); k.line([[0.605, -0.035], [0.6, -0.19]], 0.008, 'rgba(8,6,12,0.7)'); },
    side: (f) => { blinker(f, 0.72); lipLine(f, 0.42); f.text('GTD', f.wheelF + f.Ra + 0.1, 0.62, 0.05, '#d4d7e0', '800'); },
  },
  golf7: {
    lamps: [[[0.4, -0.115], [0.5, -0.155], [0.78, -0.155], [0.85, -0.04], [0.85, 0.01], [0.42, -0.03]]], bulbs: [[0.71, -0.085, 0.042], [0.54, -0.09, 0.042]], black: true, hole: [0.375, 0.115, 0.035], mouth: [0.21, 0.19, 0.92], plateF: 0.42, plateR: 0.4,
    tails: [G7T],
    front(k) { const q = sym([[0.395, -0.034], [0.39, -0.12]]); k.one(q, INK); k.line([[0, -0.1], [0.4, -0.1], [0.78, -0.14]], 0.009, CHROME); k.line(DOUBLE(0.47, 0.6, -0.138, -0.05), 0.014, LED, 0.95); k.line(DOUBLE(0.64, 0.79, -0.138, -0.035), 0.014, LED, 0.95); k.text('R', 0.27, -0.068, 0.05, '#d4d7e0', 'italic 900'); k.area([[0.5, -0.53], [0.83, -0.53], [0.81, -0.33], [0.54, -0.37]], INK); for (const y of [-0.48, -0.42]) k.line([[0.54, y], [0.8, y + 0.012]], 0.012, k.base); },
    rear(k) { k.line([[0.465, -0.06], [0.47, -0.155], [0.6, -0.16]], 0.022, k.bright, 1); k.line([[0.64, -0.045], [0.805, -0.035], [0.805, -0.17], [0.66, -0.165]], 0.022, k.bright, 1); k.area(box(0.66, -0.125, 0.11, 0.045), k.amber, 0.7, true); k.line([[0.615, -0.03], [0.62, -0.19]], 0.008, 'rgba(8,6,12,0.7)'); },
    side: (f) => { const { a } = f; a.strokeStyle = 'rgba(8,6,16,0.45)'; a.lineWidth = 0.012; a.beginPath(); a.moveTo(0.3, 0.735); a.lineTo(f.L - 0.25, 0.79); a.stroke(); a.strokeStyle = 'rgba(255,255,255,0.25)'; a.beginPath(); a.moveTo(0.3, 0.747); a.lineTo(f.L - 0.25, 0.802); a.stroke(); lipLine(f, 0.42); f.text('R', f.wheelF + f.Ra + 0.09, 0.62, 0.055, '#d4d7e0', 'italic 900'); },
  },
  lada: {
    lamps: [box(0.4, -0.215, 0.26, 0.19)], bulbs: [[0.53, -0.12, 0.08]], hole: [0.355, 0.27, 0.01], mouth: [0.24, 0, 0], plateF: 0.345, plateR: 0.62, bulge: 0.012,
    tails: [box(0.33, -0.27, 0.4, 0.21)],
    front(k) { k.one(sym([[0.39, 0.015], [0.39, -0.29]]), CHROME); const q = sym([[0.355, -0.01], [0.355, -0.268]]); k.one(q, INK); k.inside(q, () => { k.bars(-0.355, 0.355, -0.27, -0.01, 22, 0.42, '#c2c6d0', true); }); k.area(box(0.675, -0.215, 0.075, 0.19), k.amber, 0.9, true); k.area(box(0.395, -0.24, 0.36, 0.018), CHROME); bumper(k, -0.47, 0.76); },
    rear(k) { k.area(box(0.335, -0.265, 0.12, 0.2), k.clear); k.area(box(0.6, -0.265, 0.125, 0.2), k.amber, 0.9, true); k.area(box(0.46, -0.17, 0.135, 0.105), k.bright, 1); k.line([[0.457, -0.265], [0.457, -0.065]], 0.007, '#08060c'); k.line([[0.597, -0.265], [0.597, -0.065]], 0.007, '#08060c'); k.line([[0.33, -0.05], [0.735, -0.05]], 0.01, CHROME); k.line([[0.33, -0.28], [0.735, -0.28]], 0.01, CHROME); bumper(k, -0.46, 0.76); },
    side(f) { const { a } = f; for (const [x0, x1] of [[0, 0.32], [f.L - 0.34, f.L]]) { a.fillStyle = '#c2c6d0'; a.fillRect(x0, 0.36, x1 - x0, 0.1); a.fillStyle = '#15161a'; a.fillRect(x0, 0.39, x1 - x0, 0.045); } a.fillStyle = '#c9ccd4'; a.fillRect(0.12, 0.64, f.L - 0.24, 0.014); a.fillStyle = '#ffa033'; a.fillRect(f.wheelF + f.Ra + 0.06, 0.69, 0.06, 0.03); },
  },
  astra: {
    lamps: [[[0.37, -0.09], [0.45, -0.17], [0.6, -0.2], [0.72, -0.18], [0.8, -0.03], [0.8, 0.008], [0.6, -0.01], [0.39, -0.045]]], bulbs: [[0.62, -0.1, 0.066], [0.49, -0.105, 0.05]], hole: [0.31, 0.125, 0.025], mouth: [0.215, 0.13, 0.98], fog: [0.66, 0.31, 0.045], plateF: 0.42, plateR: 0.62,
    amber: [[0.7, -0.17], [0.79, -0.03], [0.79, 0.0], [0.715, -0.005]],
    tails: [[[0.6, -0.36], [0.77, -0.37], [0.79, -0.02], [0.68, 0.01], [0.62, -0.12]]],
    front(k) { const q = sym([[0.33, -0.022], [0.3, -0.13]]); k.one(q, INK); k.one(sym([[0.33, -0.052], [0.32, -0.094]]), CHROME); k.one(sym([[0.328, -0.056], [0.32, -0.066]]), '#f4f6fa'); },
    rear(k) { k.area([[0.655, -0.06], [0.78, -0.05], [0.782, -0.13], [0.635, -0.13]], k.bright, 1); k.area([[0.62, -0.225], [0.777, -0.225], [0.78, -0.15], [0.628, -0.15]], k.amber, 0.8, true); k.area([[0.61, -0.28], [0.774, -0.28], [0.776, -0.235], [0.613, -0.235]], k.clear); },
    side: (f) => blinker(f, 0.7),
  },
} satisfies Record<string, Own>;
/** Chrome blade with a rubber strip, from before bumpers were plastic. */
function bumper(k: Brush, y: number, hw: number) { k.one(sym([[hw, y + 0.105], [hw, y]]), '#c2c6d0'); k.one(sym([[hw, y + 0.103], [hw, y + 0.088]]), '#f2f4f8'); k.one(sym([[hw, y + 0.072], [hw, y + 0.028]]), '#15161a'); }
