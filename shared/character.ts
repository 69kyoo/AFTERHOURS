import { cleanText } from './build.ts';
export const LOOK = {
  body: ['Male', 'Female'],
  hair: ['Buzz', 'Short', 'Curtains', 'Long', 'Ponytail', 'Mohawk'],
  top: ['Hoodie', 'Puffer jacket', 'T-shirt', 'Tank top', 'Track jacket'],
  bottom: ['Baggy jeans', 'Slim jeans', 'Cargo pants', 'Track pants'],
  shoes: ['Sneakers', 'High-tops', 'Skate shoes'],
  hat: ['None', 'Cap', 'Cap backwards', 'Beanie'],
  accessory: ['None', 'Shades', 'Chain', 'Shades + chain'],
} as const;
export type LookKey = keyof typeof LOOK;
export const LOOK_COLORS = ['skin', 'hairColor', 'topColor', 'bottomColor', 'shoeColor', 'hatColor'] as const;
export type Character = Record<LookKey, number> & Record<(typeof LOOK_COLORS)[number], string>;
const DEF: Character = {
  body: 0, hair: 1, top: 0, bottom: 0, shoes: 0, hat: 0, accessory: 0,
  skin: '#c98f6b', hairColor: '#1c1512', topColor: '#b9bac0', bottomColor: '#2b2d36', shoeColor: '#e6e6ea', hatColor: '#15151a',
};
export const defaultCharacter = (): Character => ({ ...DEF });
export function sanitizeCharacter(raw: unknown): Character {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const o: any = { ...DEF };
  for (const k of Object.keys(LOOK) as LookKey[]) if (Number.isInteger(r[k]) && r[k] >= 0 && r[k] < LOOK[k].length) o[k] = r[k];
  for (const k of LOOK_COLORS) if (typeof r[k] === 'string' && /^#[0-9a-f]{6}$/i.test(r[k])) o[k] = r[k].toLowerCase();
  return o;
}
export const cleanUsername = (s: unknown) => cleanText(s, 16).trim();
export const EMOTES = ['Wave', 'Hype', 'Point', 'Dance', 'Respect'] as const;
