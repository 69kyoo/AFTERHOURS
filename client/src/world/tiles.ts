import * as THREE from 'three';
import { rng } from '@shared/math.ts';

/**
 * Trim sheets for the whole environment, stored as one texture array (256 px layers that all tile). Every static surface
 * in the city samples this single texture, so a whole chunk is one material and one draw call.
 * Alpha is an emissive mask: lit windows and signs ignore baked light.
 */
export const T = 256;
type C = CanvasRenderingContext2D;
type Paint = (c: C, e: C, r: () => number) => void;
const F = (c: C, col: string, x = 0, y = 0, w = T, h = T) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const speck = (c: C, r: () => number, n: number, cols: string[], s = 2) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[(r() * cols.length) | 0]; const q = 1 + r() * s; c.fillRect(r() * T, r() * T, q, q); } };
/** Soft stains that wrap at the edges so tiles never show seams. */
const blot = (c: C, r: () => number, n: number, col: string, max = 50) => { for (let i = 0; i < n; i++) { const x = r() * T, y = r() * T, q = 8 + r() * max; for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) { const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } } };
const LIT = ['#ffcf7a', '#ffbf5e', '#ffe0a0', '#ffd68a', '#bcd6ff', '#ff9f5a'];
const win = (c: C, e: C, r: () => number, x: number, y: number, w: number, h: number, p: number, frame = '#8d8896') => {
  F(c, frame, x - 3, y - 3, w + 6, h + 6); const on = r() < p; F(c, on ? LIT[(r() * LIT.length) | 0] : '#15131f', x, y, w, h);
  if (on) { const k = 130 + r() * 110; F(e, `rgb(${k},${k},${k})`, x, y, w, h); if (r() < 0.6) { F(c, 'rgba(90,45,20,0.45)', x, y, w * 0.24, h); F(c, 'rgba(90,45,20,0.45)', x + w * 0.76, y, w * 0.24, h); } } else { F(c, 'rgba(120,110,190,0.25)', x, y, w, h * 0.3); }
  F(c, frame, x + w / 2 - 1.5, y, 3, h); F(e, '#000', x + w / 2 - 1.5, y, 3, h); F(c, 'rgba(0,0,0,0.35)', x - 3, y + h + 3, w + 6, 4); F(c, 'rgba(255,255,255,0.2)', x - 4, y + h + 1, w + 8, 2);
};
const wall = (c: C, r: () => number, col: string) => { F(c, col); speck(c, r, 900, ['rgba(0,0,0,0.07)', 'rgba(255,255,255,0.06)'], 3); blot(c, r, 9, 'rgba(20,12,30,0.16)', 60); };
const panel = (base: string, balc: string, lit: number): Paint => (c, e, r) => {
  wall(c, r, base); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 64, y = j * 64; F(c, 'rgba(0,0,0,0.3)', x, y, 64, 1.5); F(c, 'rgba(0,0,0,0.3)', x, y, 1.5, 64);
    if (i % 2) { win(c, e, r, x + 10, y + 13, 44, 27, lit); F(c, balc, x + 5, y + 39, 54, 19); F(c, 'rgba(0,0,0,0.4)', x + 5, y + 57, 54, 3); F(c, 'rgba(255,255,255,0.2)', x + 5, y + 39, 54, 2); } else win(c, e, r, x + 16, y + 16, 32, 28, lit); }
};
const stucco = (base: string, trim: string, lit: number): Paint => (c, e, r) => {
  wall(c, r, base); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = i * 64, y = j * 128; F(c, trim, x + 12, y + 22, 40, 82); win(c, e, r, x + 18, y + 32, 28, 62, lit, '#5a4a48'); F(c, '#5a4a48', x + 18, y + 52, 28, 3); F(c, trim, x + 8, y + 16, 48, 7); F(c, 'rgba(0,0,0,0.35)', x + 8, y + 23, 48, 3); F(c, trim, x + 9, y + 101, 46, 5); }
  for (const y of [0, 128]) { F(c, trim, 0, y, T, 7); F(c, 'rgba(0,0,0,0.35)', 0, y + 7, T, 3); }
};
const sign = (rows: [string, string, string][]): Paint => (c, e) => { rows.forEach(([t, fg, bg], i) => { const y = i * 64; F(c, bg, 0, y, T, 64); F(e, '#383838', 0, y, T, 64); for (const k of [c, e]) { k.font = `italic 900 ${t.length > 11 ? 29 : 37}px "Arial Black", Impact, sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillStyle = k === c ? fg : '#fff'; k.fillText(t, 128, y + 34, 236); k.strokeStyle = k === c ? fg : '#ddd'; k.lineWidth = 3; k.strokeRect(4, y + 4, 248, 56); } }); };

const PAINT: Record<string, Paint> = {
  asphalt: (c, _e, r) => { F(c, '#4a4753'); speck(c, r, 6500, ['#3d3a47', '#575462', '#5f5c6c', '#35323e'], 2); blot(c, r, 14, 'rgba(18,14,28,0.28)', 60); c.strokeStyle = 'rgba(15,12,22,0.55)'; c.lineWidth = 1.2; for (let i = 0; i < 4; i++) { c.beginPath(); let x = r() * T, y = r() * T; c.moveTo(x, y); for (let k = 0; k < 9; k++) c.lineTo((x += (r() - 0.5) * 34), (y += (r() - 0.3) * 24)); c.stroke(); } },
  sidewalk: (c, _e, r) => { F(c, '#6a6673'); speck(c, r, 2500, ['#5e5a68', '#77737f'], 2); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { F(c, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.08})`, i * 64, j * 64, 64, 64); c.strokeStyle = 'rgba(20,14,30,0.55)'; c.lineWidth = 2; c.strokeRect(i * 64, j * 64, 64, 64); } blot(c, r, 6, 'rgba(18,14,28,0.25)'); },
  paving: (c, _e, r) => { F(c, '#77707c'); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = r() * 0.16; F(c, r() < 0.5 ? `rgba(20,10,30,${k})` : `rgba(255,235,210,${k * 0.6})`, i * 32, j * 32, 32, 32); c.strokeStyle = 'rgba(25,18,35,0.5)'; c.lineWidth = 1.5; c.strokeRect(i * 32, j * 32, 32, 32); } F(c, 'rgba(120,70,60,0.35)', 0, 0, T, 12); F(c, 'rgba(120,70,60,0.35)', 0, 0, 12, T); speck(c, r, 1500, ['rgba(0,0,0,0.12)'], 2); },
  concrete: (c, _e, r) => { F(c, '#6e6b75'); speck(c, r, 3000, ['#625f6a', '#7a7782'], 2); blot(c, r, 12, 'rgba(18,14,28,0.24)', 70); c.strokeStyle = 'rgba(20,14,30,0.6)'; c.lineWidth = 2; c.strokeRect(0, 0, T, T); c.beginPath(); c.moveTo(128, 0); c.lineTo(128, T); c.stroke(); },
  gravel: (c, _e, r) => { F(c, '#565049'); speck(c, r, 9000, ['#47423c', '#676057', '#746c60', '#3b3732'], 3); },
  grass: (c, _e, r) => { F(c, '#26341f'); speck(c, r, 9000, ['#1c2a18', '#30422a', '#3a4c2c', '#22301c'], 3); blot(c, r, 10, 'rgba(10,14,12,0.35)', 60); },
  white: (c, _e, r) => { F(c, '#cfccd4'); speck(c, r, 2600, ['rgba(60,55,70,0.5)', 'rgba(80,75,90,0.4)'], 4); },
  yellow: (c, _e, r) => { F(c, '#d9a41f'); speck(c, r, 1800, ['rgba(60,45,30,0.5)'], 4); },
  kerb: (c, _e, r) => { F(c, '#b8b4c0'); F(c, '#a8202c', 0, 0, T, 128); speck(c, r, 1600, ['rgba(20,14,30,0.35)'], 4); },
  panelA: panel('#8d8797', '#7a5f58', 0.3), panelB: panel('#97897f', '#5f6a80', 0.24), panelC: panel('#7d8a94', '#8d7a58', 0.36),
  stuccoY: stucco('#b08a4e', '#d8c49a', 0.34), stuccoP: stucco('#9a6c66', '#ccb6a6', 0.3), stuccoG: stucco('#76856f', '#c4c6ae', 0.3), stuccoB: stucco('#8f8a86', '#cfc9c0', 0.36),
  shopfront: (c, e, r) => { F(c, '#2a2630'); for (let i = 0; i < 2; i++) { const x = i * 128; const lit = i === 0; F(c, lit ? '#ffdf9c' : '#1a1824', x + 8, 40, 84, 170); if (lit) { F(e, '#a8a8a8', x + 8, 40, 84, 170); for (let k = 0; k < 9; k++) { const cl = ['#c22436', '#2f5fae', '#e8b53a', '#3a8a5a'][(r() * 4) | 0]; F(c, cl, x + 14 + (k % 3) * 26, 120 + ((k / 3) | 0) * 28, 18, 20); } } F(c, '#4a4454', x + 96, 40, 28, 210); F(c, '#0e0c14', x + 100, 52, 20, 90); F(c, '#4a4454', x + 48, 40, 3, 170); F(e, '#000', x + 48, 40, 3, 170); } F(c, '#1b1822', 0, 0, T, 34); F(c, '#3c3646', 0, 34, T, 5); F(c, '#403a48', 0, 212, T, 44); },
  garagefront: (c, e) => { F(c, '#33303c'); F(c, '#ffe2ae', 14, 50, 106, 206); F(e, '#c4c4c4', 14, 50, 106, 206); F(c, '#8c8f9c', 20, 180, 94, 60); F(c, '#c22436', 26, 150, 40, 90); F(c, '#22222c', 72, 120, 40, 120); F(e, '#404040', 14, 150, 106, 106); F(c, '#5a5868', 136, 50, 106, 206); for (let y = 50; y < 256; y += 13) F(c, 'rgba(0,0,0,0.35)', 136, y, 106, 3); F(c, '#d9a41f', 0, 38, T, 7); },
  villa: (c, e, r) => { wall(c, r, '#9a8c74'); win(c, e, r, 30, 40, 56, 60, 0.6); win(c, e, r, 165, 40, 56, 60, 0.4); win(c, e, r, 30, 160, 56, 62, 0.5); F(c, '#4a2f22', 160, 150, 60, 106); F(c, 'rgba(255,255,255,0.12)', 166, 158, 48, 40); F(c, '#c9bfa8', 0, 124, T, 6); },
  corrugated: (c, _e, r) => { F(c, '#6a7080'); for (let x = 0; x < T; x += 16) { F(c, 'rgba(255,255,255,0.12)', x, 0, 5, T); F(c, 'rgba(0,0,0,0.25)', x + 9, 0, 6, T); } blot(c, r, 12, 'rgba(110,60,30,0.3)', 46); },
  roller: (c, _e, r) => { F(c, '#787c88'); for (let y = 0; y < T; y += 12) F(c, 'rgba(0,0,0,0.28)', 0, y, T, 3); F(c, '#d9a41f', 0, 0, 10, T); F(c, '#d9a41f', T - 10, 0, 10, T); blot(c, r, 8, 'rgba(40,20,30,0.3)'); c.strokeStyle = 'rgba(200,40,120,0.55)'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(40, 180); c.lineTo(66, 100); c.lineTo(88, 176); c.lineTo(110, 104); c.lineTo(132, 180); c.lineTo(160, 110); c.lineTo(190, 170); c.lineTo(218, 96); c.stroke(); c.strokeStyle = 'rgba(80,220,240,0.6)'; c.lineWidth = 3; c.stroke(); },
  roof: (c, _e, r) => { F(c, '#59423f'); for (let y = 0; y < T; y += 16) { for (let x = 0; x < T; x += 16) F(c, `rgba(${r() < 0.5 ? '0,0,0' : '255,190,150'},${r() * 0.16})`, x + ((y / 16) % 2) * 8, y, 15, 15); F(c, 'rgba(0,0,0,0.35)', 0, y + 14, T, 2); } },
  flatroof: (c, _e, r) => { F(c, '#3b3844'); speck(c, r, 4000, ['#322f3a', '#46434f'], 3); blot(c, r, 8, 'rgba(10,8,16,0.35)'); },
  metal: (c, _e, r) => { F(c, '#7f828e'); for (let y = 0; y < T; y += 64) { F(c, 'rgba(255,255,255,0.18)', 0, y, T, 3); F(c, 'rgba(0,0,0,0.3)', 0, y + 60, T, 4); } speck(c, r, 800, ['rgba(0,0,0,0.15)'], 3); },
  cwall: (c, _e, r) => { wall(c, r, '#77737e'); for (let y = 0; y < T; y += 128) F(c, 'rgba(0,0,0,0.3)', 0, y, T, 2); for (let x = 0; x < T; x += 128) F(c, 'rgba(0,0,0,0.3)', x, 0, 2, T); blot(c, r, 10, 'rgba(15,10,24,0.3)', 60); },
  hazard: (c, _e, r) => { wall(c, r, '#7a7680'); const y0 = 168; c.save(); c.beginPath(); c.rect(0, y0, T, 60); c.clip(); F(c, '#d9a41f', 0, y0, T, 60); c.fillStyle = '#15131a'; for (let x = -64; x < T + 64; x += 64) { c.beginPath(); c.moveTo(x, y0 + 60); c.lineTo(x + 32, y0 + 60); c.lineTo(x + 92, y0); c.lineTo(x + 60, y0); c.fill(); } c.restore(); blot(c, r, 8, 'rgba(15,10,24,0.35)', 50); },
  church: (c, e, r) => { wall(c, r, '#e0b650'); F(c, '#f0d68c', 0, 0, 30, T); F(c, '#f0d68c', 226, 0, 30, T); F(c, 'rgba(0,0,0,0.2)', 30, 0, 4, T); F(c, 'rgba(0,0,0,0.2)', 222, 0, 4, T); const g = '#f4e3b0'; F(c, g, 92, 52, 72, 150); c.fillStyle = g; c.beginPath(); c.arc(128, 58, 36, Math.PI, 0); c.fill(); F(c, '#3a2a30', 100, 62, 56, 134); c.fillStyle = '#3a2a30'; c.beginPath(); c.arc(128, 62, 28, Math.PI, 0); c.fill(); F(c, '#ffcf7a', 104, 90, 48, 100); F(e, '#5a5a5a', 104, 90, 48, 100); F(c, g, 126, 40, 4, 156); F(c, g, 100, 110, 56, 4); F(c, g, 100, 150, 56, 4); F(c, '#f0d68c', 0, 0, T, 14); F(c, 'rgba(0,0,0,0.25)', 0, 14, T, 4); void r; },
  cream: (c, _e, r) => { wall(c, r, '#eccf86'); F(c, 'rgba(255,255,255,0.2)', 0, 0, T, 6); },
  copper: (c, _e, r) => { F(c, '#4f6b66'); for (let x = 0; x < T; x += 32) F(c, 'rgba(0,0,0,0.28)', x, 0, 3, T); blot(c, r, 8, 'rgba(130,190,170,0.25)'); },
  membrane: (c, _e, r) => { F(c, '#a9a8b8'); c.strokeStyle = 'rgba(40,34,60,0.35)'; c.lineWidth = 2.5; for (let i = -2; i < 6; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64 + 128, T); c.moveTo(i * 64 + 128, 0); c.lineTo(i * 64, T); c.stroke(); } blot(c, r, 5, 'rgba(255,255,255,0.12)', 80); },
  glowstrip: (c, e) => { F(c, '#dfeaff'); F(e, '#fff'); }, glowwarm: (c, e) => { F(c, '#ffc878'); F(e, '#fff'); }, glowred: (c, e) => { F(c, '#ff2238'); F(e, '#fff'); }, glowcyan: (c, e, r) => { F(c, '#3fc4ea'); blot(c, r, 20, 'rgba(255,255,255,0.4)', 24); F(e, '#bbb'); },
  barrier: (c, _e, r) => { F(c, '#d5d2da'); F(c, '#b91f2c', 0, 0, 128, T); F(c, 'rgba(0,0,0,0.3)', 0, 200, T, 56); F(c, 'rgba(255,255,255,0.25)', 0, 0, T, 14); speck(c, r, 900, ['rgba(20,14,30,0.4)'], 5); blot(c, r, 8, 'rgba(20,14,30,0.35)', 40); },
  container: (c, _e, r) => { F(c, '#b9b6c0'); for (let x = 0; x < T; x += 20) { F(c, 'rgba(0,0,0,0.3)', x, 10, 7, 236); F(c, 'rgba(255,255,255,0.18)', x + 8, 10, 4, 236); } F(c, 'rgba(0,0,0,0.4)', 0, 0, T, 8); F(c, 'rgba(0,0,0,0.4)', 0, 248, T, 8); blot(c, r, 12, 'rgba(90,40,20,0.3)', 34); },
  chevron: (c, e) => { F(c, '#e6e6ec'); F(e, '#2a2a2a'); c.fillStyle = '#b91f2c'; for (let i = 0; i < 2; i++) { const x = i * 128; c.beginPath(); c.moveTo(x + 14, 0); c.lineTo(x + 70, 0); c.lineTo(x + 122, 128); c.lineTo(x + 70, 256); c.lineTo(x + 14, 256); c.lineTo(x + 66, 128); c.fill(); } },
  wood: (c, _e, r) => { F(c, '#80613f'); for (let y = 0; y < T; y += 42) { F(c, 'rgba(0,0,0,0.45)', 0, y, T, 5); for (let k = 0; k < 6; k++) F(c, 'rgba(50,30,15,0.25)', 0, y + r() * 40, T, 1.5); } },
  rubber: (c, _e, r) => { F(c, '#1b1a21'); for (let y = 0; y < T; y += 32) F(c, '#2c2a35', 0, y, T, 6); speck(c, r, 500, ['#33313c'], 3); },
  bark: (c, _e, r) => { F(c, '#3e322b'); for (let i = 0; i < 90; i++) F(c, r() < 0.5 ? 'rgba(0,0,0,0.3)' : 'rgba(130,105,85,0.22)', r() * T, r() * T, 4 + r() * 5, 30 + r() * 60); },
  signsA: sign([['CÍVIS BÜFÉ', '#ffd23a', '#3a0f14'], ['NONSTOP', '#ff3a5e', '#140a20'], ['TURBÓ SZERVIZ', '#4fd8ff', '#0c1430'], ['PRESSZÓ', '#ffb04a', '#2a1408']]),
  signsB: sign([['AFTERHOURS', '#ff9a2e', '#170b2c'], ['GUMI • FELNI', '#ffffff', '#8c1020'], ['JÁTÉKTEREM', '#c86bff', '#12081f'], ['HŐS UTCA MOTOR', '#7dff9a', '#0a1a12']]),
};
export const LAYER_NAMES = Object.keys(PAINT);
export const LAYER: Record<string, number> = Object.fromEntries(LAYER_NAMES.map((n, i) => [n, i]));

export function buildTileArray(): THREE.DataArrayTexture {
  const n = LAYER_NAMES.length, data = new Uint8Array(T * T * 4 * n), mk = () => { const c = document.createElement('canvas'); c.width = c.height = T; return c.getContext('2d', { willReadFrequently: true })!; }, a = mk(), e = mk();
  LAYER_NAMES.forEach((name, i) => {
    for (const k of [a, e]) { k.setTransform(1, 0, 0, 1, 0, 0); k.globalAlpha = 1; } F(a, '#888'); F(e, '#000'); PAINT[name](a, e, rng(i * 7919 + 13));
    const p = a.getImageData(0, 0, T, T).data, q = e.getImageData(0, 0, T, T).data, o = i * T * T * 4;
    // Flip vertically: v = 0 is the bottom of the tile.
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const s = ((T - 1 - y) * T + x) * 4, d = o + (y * T + x) * 4; data[d] = p[s]; data[d + 1] = p[s + 1]; data[d + 2] = p[s + 2]; data[d + 3] = q[s]; }
  });
  const t = new THREE.DataArrayTexture(data, T, T, n); t.format = THREE.RGBAFormat; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  t.onUpdate = () => { (t.image as any).data = null; }; // pixels live on the GPU now; free the 11 MB CPU copy
  return t;
}
