/**
 * «Informa d'un error o una idea» (tasca 1053): el jugador escriu què passa i el joc ho envia a la safata del panell de
 * Mala Herba Soft, amb una captura de la partida (si la deixa) i el context que el joc sap: versió, idioma, missió,
 * fase, posició, nau, gràfics, navegador i els últims errors de la consola. El correu és opcional: només serveix per
 * avisar-lo quan estigui arreglat, i el panell l'esborra després. No cal cap compte.
 *
 * S'envia com a text amb JSON (sense preflight), com les estadístiques: el joc pot ser a malaherbasoft.cat, a itch.io o
 * a l'escriptori. En desenvolupament va al panell local (VITE_REPORT_URL ho canvia).
 */
import { LANG, t } from './text';

const ENDPOINT = import.meta.env.VITE_REPORT_URL || (import.meta.env.DEV ? 'http://localhost:8790/api/report' : 'https://malaherbasoft.cat/api/report');
const JOC = 'vesper';
const AMPLE_CAPTURA = 1280;
/** El panell no n'accepta de més grosses (1,5 MB): es baixa la qualitat fins que hi cap. */
const MIDA_CAPTURA = 1_300_000;

// ─── Els últims errors de la consola, per si l'informe és d'un error ──────────────────────────────────────

const errors: string[] = [];
const apunta = (s: string) => {
  errors.push(s.replace(/\s+/g, ' ').slice(0, 300));
  if (errors.length > 12) errors.shift();
};
addEventListener('error', (e) => apunta(`${e.message} (${String(e.filename).split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => apunta(`promesa: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`));
const consoleError = console.error.bind(console);
console.error = (...a: unknown[]) => {
  apunta(a.map((x) => (x instanceof Error ? x.message : typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  consoleError(...a);
};

// ─── El formulari ─────────────────────────────────────────────────────────────────────────────────────────

export interface FontsInforme {
  /** El que el joc sap de la partida d'ara. */
  context: () => Record<string, unknown>;
  /** El llenç amb la partida acabada de pintar, o null si no n'hi ha. */
  llenc: () => HTMLCanvasElement | null;
  /** En tancar-lo (per tornar el focus on era). */
  enTancar?: () => void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let fonts: FontsInforme | null = null;
let captura: string | null = null;
let obert = false;

/** La captura, reduïda i en JPEG, com a data: URL; null si no se'n pot fer (WebGL sense context, llenç buit...). */
function fesCaptura(): string | null {
  try {
    const src = fonts?.llenc();
    if (!src || !src.width || !src.height) return null;
    const k = Math.min(1, AMPLE_CAPTURA / src.width);
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * k);
    c.height = Math.round(src.height * k);
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
    for (const q of [0.8, 0.6, 0.4]) {
      const url = c.toDataURL('image/jpeg', q);
      if (url.startsWith('data:image/jpeg') && url.length * 0.75 < MIDA_CAPTURA) return url;
    }
  } catch {}
  return null;
}

const diu = (text: string, mal = false) => {
  const s = $('reportsay');
  s.textContent = text;
  s.classList.toggle('bad', mal);
};

export function obreInforme() {
  if (obert || !fonts) return;
  obert = true;
  captura = fesCaptura();
  $('reportshotrow').classList.toggle('hidden', !captura);
  $<HTMLInputElement>('reportshot').checked = !!captura;
  if (captura) $<HTMLImageElement>('reportthumb').src = captura;
  $<HTMLButtonElement>('reportsend').disabled = false;
  diu('');
  $('report').classList.remove('hidden');
  $<HTMLTextAreaElement>('reporttext').focus();
}

function tanca() {
  if (!obert) return;
  obert = false;
  $('report').classList.add('hidden');
  captura = null;
  fonts?.enTancar?.();
}

async function envia() {
  const text = $<HTMLTextAreaElement>('reporttext').value.trim();
  if (text.length < 3) return diu(t('ui.page.report.short'), true);
  const email = $<HTMLInputElement>('reportemail').value.trim();
  const boto = $<HTMLButtonElement>('reportsend');
  boto.disabled = true;
  diu(t('ui.page.report.sending'));
  let context: Record<string, unknown> = {};
  try {
    context = fonts?.context() ?? {};
  } catch {}
  const cos = JSON.stringify({ joc: JOC, text, email: email || undefined, lang: LANG, context: { ...context, errors: [...errors] }, shot: $<HTMLInputElement>('reportshot').checked ? captura : undefined });
  try {
    const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: cos });
    const resposta = (await r.json().catch(() => ({}))) as { id?: number };
    if (r.status === 201) {
      diu(t('ui.page.report.thanks', { id: String(resposta.id ?? '') }));
      $<HTMLTextAreaElement>('reporttext').value = '';
      setTimeout(tanca, 5000);
      return;
    }
    diu(t(r.status === 429 ? 'ui.page.report.wait' : r.status === 400 && email ? 'ui.page.report.badEmail' : 'ui.page.report.failed'), true);
  } catch {
    diu(t('ui.page.report.failed'), true);
  }
  boto.disabled = false;
}

/** Una vegada, en començar: d'on treu el context i la captura. */
export function preparaInforme(f: FontsInforme) {
  fonts = f;
  $('reportsend').addEventListener('click', () => void envia());
  $('reportcancel').addEventListener('click', tanca);
}

// Mentre s'escriu, les tecles són del formulari: ni pausa, ni so (N), ni la nau. Escape el tanca. A la captura de la
// finestra i en carregar el mòdul, abans que el joc hi posi els seus.
addEventListener('keydown', (e) => {
  if (!obert) return;
  e.stopImmediatePropagation();
  if (e.code === 'Escape') tanca();
  else if (e.code === 'Enter' && (e.ctrlKey || e.metaKey)) void envia();
}, true);
addEventListener('keyup', (e) => obert && e.stopImmediatePropagation(), true);
