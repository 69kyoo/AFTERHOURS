/** Skin atlas layout (1024 px square), shared by the geometry's UVs and the painter in skin.ts. */
export const ATLAS = 1024, SIDE_H = 1.1;
export const REGION = { left: [0, 0, 1024, 256], right: [0, 256, 1024, 256], top: [0, 512, 1024, 256], front: [0, 768, 512, 192], rear: [512, 768, 512, 192] } as const;
export const SWATCH = { paint: 0, paint2: 1, black: 2, chrome: 3, carbon: 4, dark: 5, red: 6, grey: 7, neon: 8, roof: 9 } as const;
