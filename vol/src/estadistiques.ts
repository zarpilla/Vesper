/**
 * Estadístiques anònimes per al panell de Mala Herba Soft: quantes partides es comencen o es continuen, quines missions
 * es fan, fins a quina fase s'arriba de cada una (per veure on es plega) i quanta estona es juga. El panell només suma comptadors per dia; no hi ha cap identificador. La mateixa regla
 * que les aventures (jocs-benne/adapters/benne/runtime/estadistiques.ts).
 *
 * Res no es desa al dispositiu, i no s'envia res des d'un robot o un navegador automatitzat, ni des de localhost (`npm run
 * dev` o un build provat en local). Si el navegador demana no ser seguit (Global Privacy Control o Do Not Track), només
 * s'avisa que es comença o es continua una partida: ni missions, ni fases, ni valoracions, ni temps. Ho diu l'avís legal
 * (malaherbasoft/app/pages/avis-legal.vue): si canvia una cosa, ha de canviar l'altra.
 * Cada avís diu també d'on es juga (`o`): la web, itch.io o un altre lloc.
 */

/** Adreça completa: el joc pot ser a malaherbasoft.cat, a itch.io o a l'escriptori. */
const ENDPOINT = 'https://malaherbasoft.cat/api/e';
const JOC = 'vesper';
/** Sense cap tecla, clic ni toc durant aquesta estona, el temps deixa de comptar. */
const INACTIU_MS = 2 * 60_000;

const navegador = navigator as Navigator & { globalPrivacyControl?: boolean };
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const robot = navegador.webdriver === true || /bot\b|crawl|spider|slurp|headless|lighthouse/i.test(navegador.userAgent);
const desactivat = import.meta.env.DEV || local || robot;
/** Demana no ser seguit: només es compta la partida (nova o continuada). */
const nomesPartida = navegador.globalPrivacyControl === true || navegador.doNotTrack === '1';

/** D'on es juga, per l'adreça de la pàgina (itch.io serveix els jocs des de html-classic.itch.zone). */
const origen = /(^|\.)itch\.(zone|io)$/.test(location.hostname)
  ? 'itch'
  : /(^|\.)malaherbasoft\.cat$/.test(location.hostname)
    ? 'web'
    : 'altres';

function envia(ev: 'nova' | 'continua' | 'missio' | 'fase' | 'valora' | 'desvalora' | 'temps', v: string | number = '') {
  if (desactivat || (nomesPartida && ev !== 'nova' && ev !== 'continua')) return;
  const cos = JSON.stringify({ joc: JOC, ev, v: String(v), o: origen });
  // sendBeacon arriba encara que es tanqui la pestanya; si no hi és, fetch amb keepalive.
  if (navegador.sendBeacon?.(ENDPOINT, new Blob([cos], { type: 'text/plain' }))) return;
  fetch(ENDPOINT, { method: 'POST', body: cos, keepalive: true, mode: 'no-cors' }).catch(() => {});
}

// ─── Temps de joc: amb la pestanya visible i alguna acció recent; s'envia en amagar-la o tancar-la ────────────

let actiu = false;
let acumulat = 0;
let desDe: number | null = null;
let darreraAccio = 0;

function talla(ara = Date.now()) {
  if (desDe === null) return;
  acumulat += Math.max(0, Math.min(ara, darreraAccio + INACTIU_MS) - desDe);
  desDe = ara - darreraAccio < INACTIU_MS ? ara : null;
}

function buidaTemps() {
  talla();
  if (document.visibilityState !== 'visible') desDe = null;
  const segons = Math.round(acumulat / 1000);
  acumulat = 0;
  if (segons >= 5) envia('temps', segons);
}

function accio() {
  const ara = Date.now();
  talla(ara);
  darreraAccio = ara;
  if (desDe === null && document.visibilityState === 'visible') desDe = ara;
}

/** Es comença a jugar: una partida nova o una de desada. Una vegada per pàgina. */
export function statsJuga(nova: boolean) {
  if (actiu || desactivat) return;
  actiu = true;
  envia(nova ? 'nova' : 'continua');
  if (nomesPartida) return;
  darreraAccio = Date.now();
  desDe = document.visibilityState === 'visible' ? darreraAccio : null;
  for (const tipus of ['pointerdown', 'keydown']) addEventListener(tipus, accio, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? buidaTemps() : accio()));
  addEventListener('pagehide', buidaTemps);
}

/** Una missió feta (la primera vegada). */
export function statsMissio(id: string) {
  envia('missio', id);
}

const fases = new Set<string>();
/**
 * S'entra en una fase d'una missió (0: la missió comença). Una vegada per pàgina cada fase, perquè tornar-la a provar
 * no compti com si hi arribés més gent: el panell compara quants comencen una missió amb quants arriben a cada fase.
 */
export function statsFase(id: string, fase: number) {
  const v = `${id}:${fase}`;
  if (fases.has(v)) return;
  fases.add(v);
  envia('fase', v);
}

/**
 * Les estrelles que algú dona a una missió feta (1 a 5), al diari. Si les canvia, primer es treuen les d'abans: al panell,
 * cada jugador compta una vegada.
 */
export function statsValora(id: string, estrelles: number, abans?: number) {
  if (abans) envia('desvalora', `${id}:${abans}`);
  envia('valora', `${id}:${estrelles}`);
}
