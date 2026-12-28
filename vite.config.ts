import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
export default defineConfig({
  root: 'client', publicDir: 'public', plugins: [react()],
  resolve: { alias: { '@shared': resolve(import.meta.dirname, 'shared') } },
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4500,
    // Engines change far less often than the game, so returning players keep them cached.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'rapier', test: /node_modules[\\/]@dimforge/, priority: 3 }, { name: 'three', test: /node_modules[\\/]three/, priority: 2 }, { name: 'vendor', test: /node_modules/, priority: 1 }] } } } },
  worker: { format: 'es' }, server: { port: 5173, host: true }, preview: { port: 4173 },
});
