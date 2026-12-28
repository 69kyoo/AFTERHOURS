import type { CarId } from '@shared/cars.ts';
/** Silhouette parameters in metres. z is measured from the middle of the wheelbase, forward positive. */
export interface Shape {
  ohF: number; ohR: number; hoodF: number; cowlY: number; deckY: number; tailY: number; roofY: number;
  cowlZ: number; roofF: number; roofR: number; deckZ: number;
  /** Plan taper at nose/tail, corner rounding, nose rake. */
  taperF: number; taperR: number; roundF: number; roundR: number; rakeF: number; rakeR: number;
  roofW: number; doors: 2 | 4; bPillar: boolean; crown: number;
  lamp: 'rect' | 'twin' | 'slant' | 'slim' | 'bug' | 'classic'; tail: 'quad' | 'block' | 'corner' | 'wide' | 'rally' | 'ribbed'; grille: 'slot' | 'nostril' | 'thin' | 'none' | 'mesh' | 'chrome';
}
export const SHAPES: Record<CarId, Shape> = {
  raijin: { ohF: 0.93, ohR: 1.01, hoodF: 0.76, cowlY: 0.92, deckY: 0.98, tailY: 0.97, roofY: 1.33, cowlZ: 0.6, roofF: -0.02, roofR: -0.8, deckZ: -1.42, taperF: 0.07, taperR: 0.05, roundF: 0.2, roundR: 0.12, rakeF: 0.12, rakeR: 0.05, roofW: 0.62, doors: 2, bPillar: true, crown: 0.035, lamp: 'rect', tail: 'quad', grille: 'slot' },
  falke: { ohF: 0.77, ohR: 0.96, hoodF: 0.74, cowlY: 0.92, deckY: 0.98, tailY: 0.96, roofY: 1.36, cowlZ: 0.66, roofF: 0.06, roofR: -0.9, deckZ: -1.44, taperF: 0.06, taperR: 0.06, roundF: 0.14, roundR: 0.1, rakeF: 0.1, rakeR: 0.04, roofW: 0.6, doors: 4, bPillar: true, crown: 0.04, lamp: 'twin', tail: 'corner', grille: 'nostril' },
  suzume: { ohF: 0.8, ohR: 0.7, hoodF: 0.72, cowlY: 0.91, deckY: 0.98, tailY: 0.95, roofY: 1.35, cowlZ: 0.74, roofF: 0.1, roofR: -1.24, deckZ: -1.82, taperF: 0.09, taperR: 0.06, roundF: 0.22, roundR: 0.12, rakeF: 0.13, rakeR: 0.04, roofW: 0.61, doors: 2, bPillar: true, crown: 0.05, lamp: 'slant', tail: 'block', grille: 'thin' },
  kitsune: { ohF: 0.9, ohR: 1.02, hoodF: 0.66, cowlY: 0.87, deckY: 0.93, tailY: 0.93, roofY: 1.27, cowlZ: 0.56, roofF: -0.1, roofR: -0.7, deckZ: -1.5, taperF: 0.1, taperR: 0.08, roundF: 0.26, roundR: 0.18, rakeF: 0.16, rakeR: 0.06, roofW: 0.58, doors: 2, bPillar: true, crown: 0.045, lamp: 'slim', tail: 'wide', grille: 'none' },
  boreal: { ohF: 0.92, ohR: 0.96, hoodF: 0.75, cowlY: 0.94, deckY: 1.01, tailY: 1.0, roofY: 1.42, cowlZ: 0.68, roofF: 0.1, roofR: -0.88, deckZ: -1.4, taperF: 0.09, taperR: 0.07, roundF: 0.24, roundR: 0.14, rakeF: 0.12, rakeR: 0.05, roofW: 0.6, doors: 4, bPillar: true, crown: 0.05, lamp: 'bug', tail: 'rally', grille: 'mesh' },
  stern: { ohF: 0.88, ohR: 1.02, hoodF: 0.79, cowlY: 0.93, deckY: 0.95, tailY: 0.92, roofY: 1.32, cowlZ: 0.52, roofF: -0.04, roofR: -0.84, deckZ: -1.52, taperF: 0.05, taperR: 0.07, roundF: 0.12, roundR: 0.12, rakeF: 0.08, rakeR: 0.03, roofW: 0.6, doors: 2, bPillar: false, crown: 0.03, lamp: 'classic', tail: 'ribbed', grille: 'chrome' },
};
