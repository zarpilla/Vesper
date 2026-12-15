/**
 * Els textos del joc, per idiomes: game/text/<idioma>/**.json. Cap text que vegi la jugadora no és al codi ni a les
 * dades (missions, converses, flota): tot va per claus.
 *
 * La clau d'un text és el camí del fitxer (sense l'idioma ni .json, amb punts) i el camí dins el JSON: el «title» de
 * game/text/ca/missions/sis.json és `missions.sis.title`; la primera línia de la conversa «arrival» de
 * game/text/ca/conversations.json és `conversations.arrival.lines.0`.
 *
 * Les missions no porten text: el fitxer de textos de cada missió fa servir claus per convenció (vegeu `missionKey`).
 * La ràdio també va per idioma: el text a la missió que la fa servir (`radio`) o, si és de més d'una, a radio.json, i l'àudio gravat, si n'hi ha, a
 * game/audio/<idioma>/radio/<id>.mp3, amb el mateix id. Qui parla és el principi de l'id («vet-s-signal»: la Vet).
 *
 * L'idioma: `?lang=` o `?language=` a l'adreça, o el que s'hagi triat al menú (localStorage `vesper.lang`), o el primer
 * dels del navegador que tingui textos; si no n'hi ha cap, l'anglès (el català, si el navegador és en castellà). Si a un
 * idioma li falta una clau, es fa servir la del català (i s'avisa a la consola).
 *
 * Al mòbil i a la tauleta, si hi ha `<clau>~touch`, és el text que val (el que parla de tecles no hi serveix).
 */
import charactersJson from '../../game/characters.json';
import { tactil } from './pantalla';

const FILES = import.meta.glob('../../game/text/*/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const AUDIO = import.meta.glob('../../game/audio/*/radio/*.{mp3,ogg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export const DEFAULT_LANG = 'ca';

/** Els idiomes que tenen textos. */
export const LANGS = [...new Set(Object.keys(FILES).map((p) => p.split('/')[4]!))].sort();

const LANG_KEY = 'vesper.lang';
const URL_KEYS = ['lang', 'language'];

function pickLang(): string {
  const query = new URLSearchParams(location.search);
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(LANG_KEY);
  } catch {
    /* sense localStorage */
  }
  const browser = (navigator.languages?.length ? navigator.languages : [navigator.language]).map((l) => l?.slice(0, 2).toLowerCase());
  const want = [...URL_KEYS.map((k) => query.get(k)?.slice(0, 2).toLowerCase()), stored, ...browser];
  const found = want.find((l): l is string => !!l && LANGS.includes(l));
  if (found) return found;
  // Ningú no ha triat i el navegador no és ni en català ni en anglès: qui el té en castellà segurament llegeix el
  // català; la resta, l'anglès.
  return browser[0] === 'es' || !LANGS.includes('en') ? DEFAULT_LANG : 'en';
}

export const LANG = pickLang();

/** Una adreça (`?mission=sis`) que conserva l'idioma de l'adreça d'ara, si n'hi havia (`?mission=sis&lang=en`). */
export function keepLang(search: string): string {
  const now = new URLSearchParams(location.search);
  const k = URL_KEYS.find((x) => now.has(x));
  if (!k) return search;
  const q = new URLSearchParams(search);
  q.set('lang', now.get(k)!);
  return `?${q}`;
}

/** El nom d'un idioma en aquell idioma («Català», «English»), per al selector del menú. */
export const langName = (lang: string) => (FILES[`../../game/text/${lang}/ui/page.json`] as { langName?: string } | undefined)?.langName ?? lang;

/**
 * Canvia l'idioma: es guarda, es treu el de l'adreça (que manaria) i es torna a obrir la pàgina, perquè tots els
 * textos ja pintats canviïn. La partida és al localStorage: no es perd.
 */
export function setLang(lang: string) {
  if (lang === LANG || !LANGS.includes(lang)) return;
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* sense localStorage: només l'adreça */
  }
  const url = new URL(location.href);
  for (const k of URL_KEYS) url.searchParams.delete(k);
  if (!localStorageWorks()) url.searchParams.set('lang', lang);
  location.replace(url.toString());
}

function localStorageWorks() {
  try {
    localStorage.setItem('vesper.test', '1');
    localStorage.removeItem('vesper.test');
    return true;
  } catch {
    return false;
  }
}

/** Aplana un JSON de textos: { a: { b: "x" }, c: ["y"] } → { "ns.a.b": "x", "ns.c.0": "y" }. */
function flatten(prefix: string, v: unknown, out: Map<string, string>) {
  if (typeof v === 'string') out.set(prefix, v);
  else if (Array.isArray(v)) v.forEach((x, i) => flatten(`${prefix}.${i}`, x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flatten(prefix ? `${prefix}.${k}` : k, x, out);
}

function table(lang: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const [p, v] of Object.entries(FILES)) {
    const parts = p.split('/');
    if (parts[4] !== lang) continue;
    flatten(parts.slice(5).join('.').replace(/\.json$/, ''), v, out);
  }
  return out;
}

const TABLE = table(LANG);
const FALLBACK = LANG === DEFAULT_LANG ? TABLE : table(DEFAULT_LANG);
const warned = new Set<string>();

/** Si hi ha text per a aquesta clau (a l'idioma o en català). */
export const has = (k: string) => TABLE.has(k) || FALLBACK.has(k);

/** El text d'una clau. Si no n'hi ha, avisa (un cop) i torna la clau, perquè es vegi. */
export function t(k: string, vars?: Record<string, string | number>): string {
  let s = (tactil ? TABLE.get(`${k}~touch`) : undefined) ?? TABLE.get(k);
  if (s === undefined) {
    s = FALLBACK.get(k);
    if (!warned.has(k)) {
      warned.add(k);
      console.warn(s === undefined ? `Text que falta: ${k}` : `Text que falta en ${LANG}: ${k} (es fa servir el ${DEFAULT_LANG})`);
    }
    if (s === undefined) return k;
  }
  return vars ? s.replace(/\{(\w+)\}/g, (m, v: string) => (vars[v] !== undefined ? String(vars[v]) : m)) : s;
}

/** Els fills d'una clau («missions.sis.choices.choose.options» → els textos de cada opció, en ordre). */
export function list(k: string): string[] {
  const out: string[] = [];
  for (let i = 0; has(`${k}.${i}`); i++) out.push(t(`${k}.${i}`));
  return out;
}

/** La clau d'un text d'una missió: `missionKey('sis', 'objectives', 'find')` → `missions.sis.objectives.find`. */
export const missionKey = (missionId: string, ...path: string[]) => ['missions', missionId, ...path].join('.');

/** Els personatges que parlen per ràdio: el nom (per idioma) i el color (game/characters.json). */
const CHARACTER_DATA = charactersJson as Record<string, { color: string }>;
export function character(id: string): { name: string; color: string } | undefined {
  const c = CHARACTER_DATA[id];
  return c ? { name: t(`characters.${id}`), color: c.color } : undefined;
}

/** Qui diu una línia de ràdio: el principi de l'id. */
export const radioWho = (id: string) => id.split('-')[0]!;

/**
 * On és cada línia de ràdio: els ids són únics, siguin a la missió (`missions.<id>.radio.<línia>`), a una gravació
 * (`recordings.<id>.radio.<línia>`), a un fil (`threads.`), a un far (`lighthouses.`) o a radio.json.
 */
const RADIO = new Map<string, string>();
const RADIO_KEY = /^(?:(?:missions|recordings|threads|lighthouses|objectives|locks)\.[^.]+\.)?radio\.(.+)$/;
for (const k of [...FALLBACK.keys(), ...TABLE.keys()]) {
  const m = RADIO_KEY.exec(k);
  if (m) RADIO.set(m[1]!, k);
}

/**
 * Textos fets mentre es juga, a l'idioma d'ara: els dels encàrrecs generats (vegeu encarrecs.ts) i els que porten un
 * valor que no se sap fins aleshores. Les claus de ràdio (`…radio.<línia>`) també es poden dir per ràdio.
 */
export function addTexts(entries: Record<string, string>) {
  for (const [k, v] of Object.entries(entries)) {
    TABLE.set(k, v);
    const m = RADIO_KEY.exec(k);
    if (m) RADIO.set(m[1]!, k);
  }
}

/**
 * Els textos d'una missió, també amb un altre id (un encàrrec del dia fet d'una de game/daily). La ràdio, no: els ids de
 * les línies són únics, i la missió els diu tal com són.
 */
export function copyMissionTexts(from: string, to: string) {
  const a = `missions.${from}.`, b = `missions.${to}.`;
  for (const table of new Set([FALLBACK, TABLE]))
    for (const [k, v] of [...table]) if (k.startsWith(a) && !/^(after\.)?radio\./.test(k.slice(a.length))) table.set(b + k.slice(a.length), v);
}

/**
 * Si la història ja s'ha acabat («La gola»): una línia de ràdio d'una missió pot dir una altra cosa
 * (`missions.<id>.after.radio.<línia>`), com el resum (vegeu `missionText` a partida.ts).
 */
let storyOver = false;
export const setStoryOver = (v: boolean) => {
  storyOver = v;
};

/** Una línia de ràdio, o null si no existeix. */
export function radioLine(id: string): { who: string; text: string; audio: string | null } | null {
  const k = RADIO.get(id);
  if (!k) return null;
  const after = k.replace(/^(missions\.[^.]+)\.radio\./, '$1.after.radio.');
  if (storyOver && after !== k && has(after)) return { who: radioWho(id), text: t(after), audio: null };
  return { who: radioWho(id), text: t(k), audio: AUDIO[`../../game/audio/${LANG}/radio/${id}.mp3`] ?? AUDIO[`../../game/audio/${LANG}/radio/${id}.ogg`] ?? null };
}

/**
 * Els textos de l'HTML (index.html): `data-t="clau"` posa el text, `data-t-html="clau"` l'HTML (textos amb <kbd>, <br>),
 * `data-t-title` i `data-t-aria` el títol i l'aria-label.
 */
export function applyStaticText(root: ParentNode = document) {
  for (const e of root.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = t(e.dataset.t!);
  for (const e of root.querySelectorAll<HTMLElement>('[data-t-html]')) e.innerHTML = t(e.dataset.tHtml!);
  for (const e of root.querySelectorAll<HTMLElement>('[data-t-title]')) e.title = t(e.dataset.tTitle!);
  for (const e of root.querySelectorAll<HTMLElement>('[data-t-aria]')) e.setAttribute('aria-label', t(e.dataset.tAria!));
  document.documentElement.lang = LANG;
}
