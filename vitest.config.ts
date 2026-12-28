import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
export default defineConfig({ resolve: { alias: { '@shared': resolve(import.meta.dirname, 'shared') } }, test: { include: ['tests/**/*.test.ts'], testTimeout: 30000, hookTimeout: 30000 } });
