import config from './vite.config';

/**
 * El servidor per a les partides llargues del bot (proves/): no mira els fitxers, i així un canvi a mitja partida no
 * recarrega la pàgina. `npx vite --port 5198 --strictPort --config vite.estable.config.ts`; per agafar codi nou, reinicia'l.
 */
export default { ...config, server: { ...config.server, hmr: false, watch: { ignored: ['**/*'] } } };
