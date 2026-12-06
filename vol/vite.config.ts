import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// El contingut (missions, textos) és a ../game: cal deixar que Vite el llegeixi.
export default defineConfig({
  base: './',
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
});
