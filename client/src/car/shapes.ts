import type { CarId } from '@shared/cars.ts';
type Pt = [number, number];
/** Ids whose body comes from the car generator in body.ts. Vans, the bus and the scooter have builders of their own. */
export type ShapeId = Exclude<CarId, 'kurier' | 'bardi' | 'gls' | 'hajdu' | 'villam'>;
/** Silhouette parameters in metres. z is measured from the middle of the wheelbase, forward positive. */
export interface Shape {
  ohF: number; ohR: number; hoodF: number; cowlY: number; deckY: number; tailY: number; roofY: number;
  cowlZ: number; roofF: number; roofR: number; deckZ: number;
  /** Plan taper at nose/tail, corner rounding, nose rake. */
  taperF: number; taperR: number; roundF: number; roundR: number; rakeF: number; rakeR: number;
  roofW: number; doors: 2 | 4; bPillar: boolean; crown: number;
  lamp: 'rect' | 'twin' | 'slant' | 'slim' | 'bug' | 'classic' | 'upright' | 'sweep' | 'lozenge' | 'projector'; tail: 'quad' | 'block' | 'corner' | 'wide' | 'rally' | 'ribbed' | 'post' | 'drop' | 'pillar' | 'wedge'; grille: 'slot' | 'nostril' | 'thin' | 'none' | 'mesh' | 'chrome' | 'shield' | 'smile' | 'slit' | 'slats';
  /** Extra bow of the roof line from front to back. */ arch?: number;
  /** Tailgate instead of a boot: wings go on the roof edge. Black pillars make the roof look as if it floats. */
  hatch?: boolean;
  /** Side glass as spans from the windscreen pillar (0) to the last pillar (1), and the colour of each pillar in between. */
  side?: [number, number][]; pillars?: ('paint' | 'black')[]; /** Colour of the strip above the side glass. */ frame?: 'paint';
  /** Rear screen: half width share, bottom and top share. */ rear?: [number, number, number];
  /** Rubbing strip along the doors, roof rails, unpainted bumper bottoms, plain black door handles. */
  strip?: [number, number]; rails?: boolean; darkBumper?: boolean;
  /** Body-coloured rubbing strip instead of a black one. Colour of the seats and door cards. */
  moulding?: [number, number]; seats?: string;
  /** How the lamps wrap round the corner: metres from the end, height from the bonnet or boot edge. */
  wrapF?: Pt[]; wrapR?: Pt[];
}
export const SHAPES: Record<ShapeId, Shape> = {
  raijin: { ohF: 0.93, ohR: 1.01, hoodF: 0.76, cowlY: 0.92, deckY: 0.98, tailY: 0.97, roofY: 1.33, cowlZ: 0.6, roofF: -0.02, roofR: -0.8, deckZ: -1.42, taperF: 0.07, taperR: 0.05, roundF: 0.2, roundR: 0.12, rakeF: 0.12, rakeR: 0.05, roofW: 0.695, doors: 2, bPillar: true, crown: 0.035, lamp: 'rect', tail: 'quad', grille: 'slot' },
  falke: { ohF: 0.77, ohR: 0.96, hoodF: 0.74, cowlY: 0.92, deckY: 0.98, tailY: 0.96, roofY: 1.36, cowlZ: 0.66, roofF: 0.06, roofR: -0.9, deckZ: -1.44, taperF: 0.06, taperR: 0.06, roundF: 0.14, roundR: 0.1, rakeF: 0.1, rakeR: 0.04, roofW: 0.675, doors: 4, bPillar: true, crown: 0.04, lamp: 'twin', tail: 'corner', grille: 'nostril' },
  suzume: { ohF: 0.8, ohR: 0.7, hoodF: 0.72, cowlY: 0.91, deckY: 0.98, tailY: 0.95, roofY: 1.35, cowlZ: 0.74, roofF: 0.1, roofR: -1.24, deckZ: -1.82, taperF: 0.09, taperR: 0.06, roundF: 0.22, roundR: 0.12, rakeF: 0.13, rakeR: 0.04, roofW: 0.685, doors: 2, bPillar: true, crown: 0.05, lamp: 'slant', tail: 'block', grille: 'thin', hatch: true },
  kitsune: { ohF: 0.9, ohR: 1.02, hoodF: 0.66, cowlY: 0.87, deckY: 0.93, tailY: 0.93, roofY: 1.27, cowlZ: 0.56, roofF: -0.1, roofR: -0.7, deckZ: -1.5, taperF: 0.1, taperR: 0.08, roundF: 0.26, roundR: 0.18, rakeF: 0.16, rakeR: 0.06, roofW: 0.655, doors: 2, bPillar: true, crown: 0.045, lamp: 'slim', tail: 'wide', grille: 'none' },
  boreal: { ohF: 0.92, ohR: 0.96, hoodF: 0.75, cowlY: 0.94, deckY: 1.01, tailY: 1.0, roofY: 1.42, cowlZ: 0.68, roofF: 0.1, roofR: -0.88, deckZ: -1.4, taperF: 0.09, taperR: 0.07, roundF: 0.24, roundR: 0.14, rakeF: 0.12, rakeR: 0.05, roofW: 0.675, doors: 4, bPillar: true, crown: 0.05, lamp: 'bug', tail: 'rally', grille: 'mesh' },
  stern: { ohF: 0.88, ohR: 1.02, hoodF: 0.79, cowlY: 0.93, deckY: 0.95, tailY: 0.92, roofY: 1.32, cowlZ: 0.52, roofF: -0.04, roofR: -0.84, deckZ: -1.52, taperF: 0.05, taperR: 0.07, roundF: 0.12, roundR: 0.12, rakeF: 0.08, rakeR: 0.03, roofW: 0.675, doors: 2, bPillar: false, crown: 0.03, lamp: 'classic', tail: 'ribbed', grille: 'chrome' },
  tofu: { ohF: 0.62, ohR: 0.52, hoodF: 0.9, cowlY: 1.04, deckY: 1.05, tailY: 1.04, roofY: 1.66, cowlZ: 1.02, roofF: 0.5, roofR: -1.5, deckZ: -1.58, taperF: 0.05, taperR: 0.03, roundF: 0.12, roundR: 0.08, rakeF: 0.06, rakeR: 0.02, roofW: 0.79, doors: 4, bPillar: true, crown: 0.035, lamp: 'upright', tail: 'post', grille: 'shield', hatch: true, side: [[0.05, 0.375], [0.425, 0.7], [0.765, 0.905]], pillars: ['paint', 'paint', 'paint', 'paint'], frame: 'paint', rear: [0.84, 0.13, 0.88], strip: [0.43, 0.5], rails: true, darkBumper: true, wrapF: [[0, -0.09], [0.15, -0.08], [0.12, -0.28], [0, -0.29]], wrapR: [[0, -0.1], [0.05, -0.1], [0.11, -0.53], [0, -0.53]] },
  tsubame: { ohF: 0.78, ohR: 0.56, hoodF: 0.83, cowlY: 0.99, deckY: 1.05, tailY: 1.02, roofY: 1.5, cowlZ: 0.86, roofF: 0.18, roofR: -1.18, deckZ: -1.5, taperF: 0.1, taperR: 0.07, roundF: 0.27, roundR: 0.17, rakeF: 0.13, rakeR: 0.05, roofW: 0.725, doors: 4, bPillar: true, crown: 0.05, lamp: 'sweep', tail: 'drop', grille: 'smile', hatch: true, side: [[0.045, 0.415], [0.445, 0.72], [0.735, 0.8]], pillars: ['black', 'black', 'black', 'paint'], rear: [0.87, 0.08, 0.88], wrapF: [[0, -0.02], [0.2, 0.0], [0.46, 0.045], [0.34, -0.07], [0.12, -0.2], [0, -0.22]], wrapR: [[0, -0.06], [0.34, -0.03], [0.24, -0.16], [0.1, -0.29], [0, -0.3]] },
  virgola: { ohF: 0.77, ohR: 0.56, hoodF: 0.73, cowlY: 0.95, deckY: 1.0, tailY: 0.97, roofY: 1.46, cowlZ: 0.95, roofF: 0.3, roofR: -1.24, deckZ: -1.55, taperF: 0.1, taperR: 0.05, roundF: 0.24, roundR: 0.09, rakeF: 0.14, rakeR: 0.03, roofW: 0.72, doors: 2, bPillar: true, crown: 0.045, lamp: 'lozenge', tail: 'pillar', grille: 'slit', hatch: true, side: [[0.045, 0.5], [0.545, 0.86]], pillars: ['paint', 'black', 'paint'], rear: [0.78, 0.07, 0.88], strip: [0.5, 0.56], wrapF: [[0, -0.05], [0.3, -0.03], [0.22, -0.14], [0, -0.17]], wrapR: [[0, -0.05], [0.08, -0.05], [0.09, -0.25], [0, -0.25]] },
  arany: { ohF: 0.94, ohR: 1.06, hoodF: 0.79, cowlY: 0.97, deckY: 1.04, tailY: 1.02, roofY: 1.415, arch: 0.055, cowlZ: 0.88, roofF: 0.2, roofR: -1.08, deckZ: -1.66, taperF: 0.08, taperR: 0.07, roundF: 0.21, roundR: 0.14, rakeF: 0.1, rakeR: 0.04, roofW: 0.69, doors: 4, bPillar: true, crown: 0.05, lamp: 'projector', tail: 'wedge', grille: 'slats', side: [[0.05, 0.4], [0.425, 0.69], [0.71, 0.8]], pillars: ['paint', 'black', 'black', 'paint'], moulding: [0.47, 0.53], seats: '#b3a07e', wrapF: [[0, -0.05], [0.36, -0.02], [0.27, -0.15], [0.1, -0.23], [0, -0.24]], wrapR: [[0, -0.08], [0.3, -0.07], [0.27, -0.19], [0.12, -0.31], [0, -0.32]] },
};

/** Where the painter draws things on the nose and tail, so the mesh can recess grilles and give lamps real lenses in the same place. */
export const MOUTH = { y: [0.27, 0.23, 0.2, 0.2], h: [0.12, 0.2, 0.25, 0.24], w: [0.9, 1.06, 1.12, 0.98] };
/** Half width, bottom and top (below the bonnet edge) of each grille opening. */
export const GRILLE: Record<Shape['grille'], [number, number, number] | null> = { slot: [0.36, 0.13, 0.045], nostril: [0.2, 0.135, 0.03], thin: [0.4, 0.09, 0.035], mesh: [0.4, 0.135, 0.025], chrome: [0.395, 0.18, 0.02], shield: [0.32, 0.2, 0.035], smile: [0.39, 0.13, 0.03], slit: [0.32, 0.115, 0.045], slats: [0.36, 0.185, 0.02], none: null };
/** Headlamp outline and its reflectors, as x and height relative to the bonnet edge. */
export const LAMPS: Record<Shape['lamp'], { poly: Pt[]; bulbs: [number, number, number][] }> = {
  rect: { poly: [[0.42, -0.155], [0.86, -0.15], [0.86, -0.01], [0.4, -0.02]], bulbs: [[0.72, -0.085, 0.062], [0.53, -0.088, 0.055]] },
  twin: { poly: [[0.33, -0.16], [0.83, -0.15], [0.83, -0.02], [0.33, -0.02]], bulbs: [[0.69, -0.088, 0.063], [0.47, -0.088, 0.063]] },
  slant: { poly: [[0.4, -0.11], [0.84, -0.15], [0.84, 0], [0.46, -0.02]], bulbs: [[0.7, -0.08, 0.058], [0.55, -0.07, 0.042]] },
  slim: { poly: [[0.36, -0.1], [0.82, -0.125], [0.82, -0.01], [0.4, -0.018]], bulbs: [[0.69, -0.065, 0.05], [0.52, -0.06, 0.042]] },
  bug: { poly: [[0.44, -0.12], [0.58, -0.18], [0.84, -0.15], [0.84, -0.01], [0.56, 0], [0.44, -0.05]], bulbs: [[0.7, -0.09, 0.07], [0.54, -0.09, 0.048]] },
  upright: { poly: [[0.38, -0.2], [0.78, -0.245], [0.8, -0.02], [0.4, -0.03]], bulbs: [[0.57, -0.125, 0.082]] },
  sweep: { poly: [[0.43, -0.15], [0.6, -0.2], [0.82, -0.17], [0.84, 0.015], [0.7, 0.015], [0.53, -0.04]], bulbs: [[0.7, -0.075, 0.064], [0.57, -0.125, 0.05]] },
  lozenge: { poly: [[0.34, -0.08], [0.5, -0.13], [0.84, -0.12], [0.84, 0], [0.56, -0.01], [0.36, -0.04]], bulbs: [[0.68, -0.066, 0.05], [0.53, -0.07, 0.04]] },
  projector: { poly: [[0.4, -0.15], [0.56, -0.19], [0.84, -0.18], [0.85, 0], [0.41, -0.015]], bulbs: [[0.7, -0.098, 0.066], [0.53, -0.092, 0.058]] },
  classic: { poly: [[0.44, -0.19], [0.88, -0.19], [0.88, -0.015], [0.44, -0.015]], bulbs: [[0.68, -0.1, 0.078], [0.52, -0.1, 0.055]] },
};
const box = (x: number, y: number, W: number, H: number): Pt[] => [[x, y], [x + W, y], [x + W, y + H], [x, y + H]], disc = (x: number, y: number, q: number): Pt[] => Array.from({ length: 14 }, (_, i) => [x + Math.cos((i / 14) * 6.2832) * q, y + Math.sin((i / 14) * 6.2832) * q]);
/** Tail lamp outlines relative to 7 cm below the boot edge. */
export const TAILS: Record<Shape['tail'] | 'bar', Pt[][]> = { quad: [disc(0.7, -0.105, 0.09), disc(0.47, -0.105, 0.077)], block: [box(0.56, -0.24, 0.27, 0.2)], corner: [box(0.45, -0.17, 0.38, 0.14)], wide: [box(0.3, -0.15, 0.53, 0.115)], rally: [box(0.44, -0.17, 0.4, 0.13)], ribbed: [box(0.42, -0.18, 0.43, 0.15)], post: [[[0.69, -0.03], [0.775, -0.03], [0.79, -0.46], [0.61, -0.46], [0.63, -0.25]]], drop: [[[0.5, -0.03], [0.8, 0.03], [0.82, -0.24], [0.68, -0.21], [0.54, -0.11]]], pillar: [box(0.56, -0.2, 0.2, 0.2)], wedge: [[[0.5, -0.03], [0.84, -0.01], [0.85, -0.25], [0.66, -0.25], [0.53, -0.16]]], bar: [box(0.03, -0.145, 0.79, 0.11)] };
