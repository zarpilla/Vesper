import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { comprimeixGlb } from './build/comprimeix-glb';

// El contingut (missions, textos) és a ../game: cal deixar que Vite el llegeixi.
export default defineConfig({
  base: './',
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
  plugins: [
    comprimeixGlb(),
    // (../game és fora de l'arrel: sense això, un fitxer nou, p. ex. un esborrany del dissenyador, no es veu fins que es
    // torna a engegar el servidor)
    { name: 'vigila-game', configureServer: (server) => void server.watcher.add(resolve(import.meta.dirname, '../game')) },
  ],
});
