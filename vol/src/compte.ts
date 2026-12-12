/**
 * La partida al compte de Mala Herba Soft, per a qui vulgui: amb un correu i un codi, es continua des d'un altre navegador
 * o passant d'itch.io a la web. Sense compte tot va igual: la partida sempre és al localStorage, i el compte n'és una
 * còpia. El servei és el panell (panell/src/saves.ts); les pantalles, compte-ui.ts.
 *
 * Cada partida del compte porta un número (`rev`). El navegador recorda el de l'última que va veure (`rev`) i com era
 * (`synced`): així sap si ha canviat aquí, allà o als dos llocs. Als dos llocs, tria la jugadora (`conflict`): mai no se
 * n'esborra cap sense preguntar.
 *
 * En carregar la pàgina, si hi ha compte, es mira abans que el joc llegeixi la partida (l'`await` del final): si n'hi ha
 * una de més nova, el joc ja comença amb ella.
 */

export const SEASON_KEY = 'vesper.season';
export const STATE_KEY = 'vesper.state';
const ACCOUNT_KEY = 'vesper.account';
const ENDPOINT = import.meta.env.VITE_SAVE_URL || (import.meta.env.DEV ? 'http://localhost:8790/api/save/vesper' : 'https://malaherbasoft.cat/api/save/vesper');

/**
 * El format de la partida: puja quan una versió d'abans ja no la sabria continuar sense perdre'n res (la temporada 2). Una
 * versió vella del joc no agafa ni trepitja una partida d'un format més nou.
 */
const FORMAT = 1;
/** Quant s'espera, després de desar al navegador, per pujar-la (diversos desats seguits, una pujada sola). */
const WAIT_MS = 3000;
/** En obrir la pàgina, quant s'espera el compte com a màxim: si triga més, es juga amb la d'aquí. */
const START_MS = 4000;
/** El que deixa enviar el navegador quan la pàgina es tanca (`keepalive`): 64 kB. */
const KEEPALIVE_MAX = 60_000;

interface Account {
  token: string;
  email: string;
  /** L'última partida del compte que aquest navegador ha vist (0: cap), i com era. */
  rev: number;
  synced: string;
  savedAt?: string;
  /** L'última que s'ha enviat, per si la pàgina es tanca abans de saber que ha arribat. */
  sent?: string;
}
/** El que es desa: el que hi ha al localStorage, tal com és. */
export interface Data {
  season: Record<string, unknown> | null;
  state: Record<string, unknown> | null;
}
interface Save {
  rev: number;
  format: number;
  savedAt: string;
  data: Data;
}
/** none: sense compte; saved, saving; offline: ja hi pujarà; conflict: cal triar; newer: aquest joc és massa vell; out: s'ha acabat la sessió. */
export type Status = 'none' | 'saved' | 'saving' | 'offline' | 'conflict' | 'newer' | 'out';

const read = <T>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') as T | null;
  } catch {
    return null;
  }
};
/** Quan es canvia la partida sencera (i es recarrega), el joc ja no hi pot escriure la d'abans. */
let frozen = false;
/** Desa una peça de la partida (la temporada o les decisions) al navegador, i la puja d'aquí a una mica. */
export function desa(key: string, value: unknown) {
  if (frozen) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sense desar: no passa res */
  }
  soon();
}

let account = read<Account>(ACCOUNT_KEY);
let status: Status = account ? 'offline' : 'none';
let remote: Save | null = null;
const listeners: (() => void)[] = [];
export const onAccount = (f: () => void) => void listeners.push(f);
export const accountNow = () => ({ status, email: account?.email ?? null, savedAt: account?.savedAt ?? null });
/** Les dues partides, quan cal triar. */
export const conflictNow = () => (status === 'conflict' && remote ? { here: local(), there: remote.data, savedAt: remote.savedAt } : null);

function set(s: Status) {
  if (s === status) return;
  status = s;
  for (const f of listeners) f();
}
function keep(a: Account | null) {
  account = a;
  try {
    if (a) localStorage.setItem(ACCOUNT_KEY, JSON.stringify(a));
    else localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    /* sense localStorage: només fins que es tanqui */
  }
}

const local = (): Data => ({ season: read(SEASON_KEY), state: read(STATE_KEY) });
/** S'hi ha jugat (el mateix que `newGame` a main.ts): una partida per estrenar no es puja, ni es pregunta per ella. */
function played(d: Data): boolean {
  const s = d.season as { done?: unknown[]; pos?: unknown; station?: unknown } | null;
  return !!s && !!(s.done?.length || s.pos || s.station);
}
/** Una empremta curta, per saber si dues partides són la mateixa (cyrb53). */
function print(d: Data): string {
  const s = JSON.stringify(d);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length.toString(36)}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`;
}

// ─── El servei ────────────────────────────────────────────────────────────────────────────────────────────

type Answer = { ok: boolean; code: number; body: Record<string, unknown> };
/** `code` 0: no ha respost. */
async function call(method: string, route: string, body?: unknown, more: RequestInit = {}): Promise<Answer> {
  try {
    const r = await fetch(ENDPOINT + route, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(account ? { Authorization: `Bearer ${account.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      ...more,
    });
    return { ok: r.ok, code: r.status, body: ((await r.json().catch(() => null)) as Record<string, unknown> | null) ?? {} };
  } catch {
    return { ok: false, code: 0, body: {} };
  }
}
/** El que ha anat malament, com a clau de `ui.page.account.error`. */
const why = (a: Answer) => (a.code === 0 || a.code >= 500 ? (a.body.error === 'noMail' ? 'noMail' : 'offline') : String(a.body.error ?? 'offline'));

// ─── Pujar ────────────────────────────────────────────────────────────────────────────────────────────────

let timer: ReturnType<typeof setTimeout> | undefined;
let pushing: Promise<void> | null = null;
/** Cal triar, el joc és vell o s'ha acabat la sessió: no es puja res fins que es resolgui. */
const stopped = () => frozen || !account || ['conflict', 'newer', 'out'].includes(status);

function soon(ms = WAIT_MS) {
  if (stopped()) return;
  clearTimeout(timer);
  timer = setTimeout(() => void push(), ms);
}

/** Puja la partida, si ha canviat. Una pujada cada vegada: la següent ha de saber el número de la d'abans. */
async function push(closing = false): Promise<void> {
  clearTimeout(timer);
  if (pushing) {
    if (closing) return;
    await pushing;
  }
  if (stopped()) return;
  const data = local(), p = print(data);
  if (!played(data) || p === account!.synced) return void (status === 'saving' && set('saved'));
  return (pushing = send(data, p, closing).finally(() => (pushing = null)));
}
async function send(data: Data, p: string, closing: boolean) {
  const a = account!;
  const body = { base: a.rev, format: FORMAT, data };
  keep({ ...a, sent: p });
  set('saving');
  const r = await call('PUT', '', body, closing && JSON.stringify(body).length < KEEPALIVE_MAX ? { keepalive: true } : {});
  // (mentrestant s'ha sortit del compte, o s'ha entrat en un altre)
  if (account?.token !== a.token) return;
  if (r.ok) {
    keep({ ...account, rev: Number(r.body.rev), synced: p, savedAt: String(r.body.savedAt), sent: undefined });
    set('saved');
    if (print(local()) !== p) soon();
  } else if (r.code === 409) await check();
  else if (r.code === 401) set('out');
  else {
    set('offline');
    soon(30_000);
  }
}

// ─── Comparar la d'aquí i la del compte ───────────────────────────────────────────────────────────────────

/** Posa la partida del compte al navegador. El joc l'ha de tornar a llegir: si ja havia començat, cal recarregar. */
function take(s: Save) {
  for (const [k, v] of [[SEASON_KEY, s.data.season], [STATE_KEY, s.data.state]] as const)
    if (v) localStorage.setItem(k, JSON.stringify(v));
    else localStorage.removeItem(k);
  keep({ ...account!, rev: s.rev, synced: print(local()), savedAt: s.savedAt, sent: undefined });
}

/** El joc ja ha llegit la partida: canviar-la vol dir tornar a carregar la pàgina. */
let started = false;
function reload() {
  frozen = true;
  location.reload();
}

/** Mira la partida del compte i decideix: la puja, l'agafa o (si han canviat totes dues) pregunta. */
async function check(more: RequestInit = {}): Promise<void> {
  const a = account;
  if (!a) return;
  const r = await call('GET', '', undefined, more);
  if (account?.token !== a.token || frozen) return;
  if (r.code === 401) return set('out');
  if (!r.ok) {
    set('offline');
    return soon(30_000);
  }
  const there = r.body.save as Save | null;
  if (typeof r.body.email === 'string' && r.body.email !== account.email) keep({ ...account, email: r.body.email });
  const here = local(), p = print(here);
  remote = there;
  if (!there) {
    keep({ ...account, rev: 0, synced: '', sent: undefined });
    set('saved');
    return soon(0);
  }
  if (there.format > FORMAT) return set('newer');
  // La que hi ha és la que vam enviar nosaltres (i la pàgina es va tancar abans de saber-ho), o la mateixa d'aquí.
  const q = print(there.data);
  if (there.rev !== account.rev && (q === account.sent || q === p)) keep({ ...account, rev: there.rev, synced: q, savedAt: there.savedAt, sent: undefined });
  if (there.rev === account.rev) {
    set('saved');
    return soon(0);
  }
  if (played(here) && p !== account.synced) return set('conflict');
  // (aquí no ha canviat res: la del compte és la bona. En plena partida no es recarrega sol: es diu, i es tria)
  if (started && played(here)) return set('conflict');
  take(there);
  set('saved');
  if (started) reload();
}

/** La jugadora ha triat: es queda la d'aquí (i puja sobre l'altra) o la del compte. */
export async function choose(which: 'here' | 'there') {
  if (!remote || !account) return;
  if (which === 'there') {
    take(remote);
    return reload();
  }
  keep({ ...account, rev: remote.rev, synced: '', sent: undefined });
  set('saving');
  await push();
}

// ─── Entrar, sortir i esborrar (les pantalles són a compte-ui.ts) ─────────────────────────────────────────

/** Demana un codi. Torna el que cal per entrar-hi, o l'error. */
export async function askCode(email: string, lang: string): Promise<{ attempt: string } | { error: string }> {
  const r = await call('POST', '/email', { email, lang });
  return r.ok ? { attempt: String(r.body.attempt) } : { error: why(r) };
}
export async function enter(email: string, attempt: string, code: string): Promise<string | null> {
  const r = await call('POST', '/enter', { email, attempt, code });
  if (!r.ok) return why(r);
  // (si és el mateix compte d'abans, amb la sessió acabada, es recorda fins on havíem arribat)
  const same = account?.email === r.body.email ? account : null;
  keep({ rev: 0, synced: '', ...same, token: String(r.body.token), email: String(r.body.email) });
  set('saving');
  await check();
  return null;
}
/** Surt del compte: la partida es queda al navegador. Abans, puja el que falti. */
export async function leave() {
  await push();
  if (account) void call('POST', '/leave', {});
  keep(null);
  set('none');
}
/** El que hi ha de la partida al compte, per baixar-ho. */
export async function exported(): Promise<unknown> {
  const r = await call('GET', '/export');
  return r.ok ? r.body : null;
}
export async function askDeleteCode(lang: string): Promise<string | null> {
  const r = await call('POST', '/delete/code', { lang });
  return r.ok ? null : why(r);
}
/** Esborra el compte sencer, de tots els jocs. La partida d'aquest navegador es queda. */
export async function deleteAccount(code: string): Promise<string | null> {
  const r = await call('POST', '/delete', { code });
  if (!r.ok) return why(r);
  keep(null);
  set('none');
  return null;
}

// ─── En obrir la pàgina, i en tancar-la ───────────────────────────────────────────────────────────────────

addEventListener('pagehide', () => void push(true));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void push(true);
  else if (account && !stopped()) void push().then(() => check());
});
addEventListener('online', () => status === 'offline' && void check());

if (account) await check({ signal: AbortSignal.timeout(START_MS) });
started = true;
