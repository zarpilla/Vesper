import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { comprimeixGlb } from './build/comprimeix-glb';

// El contingut (missions, textos) és a ../game: cal deixar que Vite el llegeixi.
export default defineConfig({
  base: './',
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
  plugins: [comprimeixGlb()],
});
