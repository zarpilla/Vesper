/** El diàleg del compte (compte.ts): entrar amb un correu i un codi, triar entre dues partides, sortir i esborrar. */
import { accountNow, askCode, askDeleteCode, choose, conflictNow, deleteAccount, enter, exported, leave, onAccount, type Data } from './compte';
import { LANG, t } from './text';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const T = (k: string, vars?: Record<string, string | number>) => t(`ui.page.account.${k}`, vars);

type View = 'email' | 'code' | 'in' | 'conflict' | 'delete';
let open = false;
let view: View = 'email';
let email = '', attempt = '';
let back: HTMLElement | null = null;
/** El que fa l'Enter al camp que hi ha ara. */
let submit: (() => void) | null = null;

const when = (iso: string | number) => new Date(iso).toLocaleString(LANG, { dateStyle: 'medium', timeStyle: 'short' });

/** Els botons que obren el diàleg (al menú i a l'hangar): diuen com està. */
export const accountLabel = () => {
  const { status } = accountNow();
  // (a la portada d'una partida nova encara no hi ha res per desar: hi entra qui ja en té)
  return T(status === 'none' && $('menu').classList.contains('fresh') && !$('menu').classList.contains('hidden') ? 'open.fresh' : `open.${status}`);
};

function say(text: string, bad = false) {
  const s = $('accountsay');
  s.textContent = text;
  s.classList.toggle('bad', bad);
}
const fail = (code: string) => say(T(`error.${code}`), true);

/** Un botó que espera la resposta: mentrestant no se'n pot clicar cap. */
function button(text: string, cls: string, f: () => unknown) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', () => void run(f));
  return b;
}
async function run(f: () => unknown) {
  const all = [...$('accountbody').querySelectorAll('button')];
  for (const b of all) b.disabled = true;
  say('');
  try {
    await f();
  } finally {
    for (const b of all) b.disabled = false;
  }
}
function field(label: string, props: Partial<Pick<HTMLInputElement, 'type' | 'autocomplete' | 'maxLength' | 'value' | 'inputMode'>>, f: () => unknown) {
  const l = el('label', 'accountfield');
  const i = document.createElement('input');
  Object.assign(i, props);
  submit = () => void run(f);
  l.append(el('span', '', label), i);
  return [l, i] as const;
}
const buttons = (...b: HTMLElement[]) => {
  const d = el('div', 'buttons');
  d.append(...b);
  return d;
};
const go = (v: View) => {
  view = v;
  paint();
};

async function sendCode() {
  const r = await askCode(email, LANG);
  if ('error' in r) return fail(r.error);
  attempt = r.attempt;
  go('code');
}

/** Què hi ha en una partida, per triar: les missions fetes, el mèrit i quan s'hi va jugar. */
function card(title: string, d: Data, at: string | null, f: () => unknown) {
  const s = (d.season ?? {}) as { done?: unknown[]; merit?: number; log?: { when?: number }[] };
  const last = at ?? Math.max(0, ...(s.log ?? []).map((l) => l.when ?? 0));
  const b = button('', 'accountsave', f);
  b.append(el('b', '', title), el('span', '', T('conflict.done', { n: s.done?.length ?? 0, merit: s.merit ?? 0 })));
  if (last) b.append(el('span', '', T(at ? 'conflict.savedAt' : 'conflict.lastMission', { when: when(last) })));
  return b;
}

function paint() {
  const box = $('accountbody');
  const { status, email: mine, savedAt } = accountNow();
  const c = conflictNow();
  const title = (k: string) => void ($('accounttitle').textContent = T(k));
  const note = (text: string) => el('p', 'note', text);
  let focus: HTMLElement | null = null;
  if (view === 'conflict' && !c) view = 'in';
  if (view !== 'delete' && c) view = 'conflict';
  if (view === 'in' && status === 'none') view = 'email';

  if (view === 'email') {
    title('title');
    const ask = () => {
      email = i.value.trim();
      return sendCode();
    };
    const [l, i] = field(T('email'), { type: 'email', autocomplete: 'email', maxLength: 200, value: email || mine || '' }, ask);
    box.replaceChildren(note(T(status === 'out' ? 'expired' : 'hint')), l, note(T('privacy')), buttons(button(T('sendCode'), 'go', ask), button(T('notNow'), 'link', close)));
    focus = i;
  } else if (view === 'code') {
    title('codeTitle');
    const ok = async () => {
      const bad = await enter(email, attempt, i.value);
      if (bad) return fail(bad);
      go('in');
    };
    const [l, i] = field(T('code'), { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 9 }, ok);
    box.replaceChildren(note(T('codeSent', { email })), l, buttons(button(T('confirm'), 'go', ok), button(T('again'), 'link', sendCode), button(T('otherEmail'), 'link', () => go('email'))));
    focus = i;
  } else if (view === 'conflict' && c) {
    title('conflict.title');
    box.replaceChildren(
      note(T('conflict.hint')),
      card(T('conflict.there'), c.there, c.savedAt, () => choose('there')),
      card(T('conflict.here'), c.here, null, () => choose('here').then(() => go('in'))),
      buttons(button(T('conflict.later'), 'link', close)),
    );
  } else if (view === 'delete') {
    title('delete.title');
    const ok = async () => {
      const bad = await deleteAccount(i.value);
      if (bad) return fail(bad);
      go('email');
      say(T('delete.done'));
    };
    const [l, i] = field(T('code'), { inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 9 }, ok);
    box.replaceChildren(note(T('delete.hint')), note(T('codeSent', { email: mine ?? '' })), l, buttons(button(T('delete.yes'), 'go danger', ok), button(T('delete.no'), 'link', () => go('in'))));
    focus = i;
  } else {
    title('title');
    const out = status === 'out';
    box.replaceChildren(
      el('p', 'accountwho', mine ?? ''),
      note(T(`status.${status}`, { when: savedAt ? when(savedAt) : '' })),
      buttons(
        out ? button(T('enterAgain'), 'go', () => go('email')) : button(T('close'), 'go', close),
        button(T('leave'), 'link', async () => {
          await leave();
          go('email');
          say(T('left'));
        }),
        ...(out
          ? []
          : [
              button(T('export'), 'link', download),
              button(T('delete.open'), 'link', async () => {
                const bad = await askDeleteCode(LANG);
                if (bad) return fail(bad);
                go('delete');
              }),
            ]),
      ),
    );
  }
  (focus ?? box.querySelector<HTMLElement>('button'))?.focus();
}

async function download() {
  const d = await exported();
  if (!d) return fail('offline');
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
  a.download = 'vesper.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export function openAccount() {
  if (open) return;
  open = true;
  back = document.activeElement as HTMLElement | null;
  const { status } = accountNow();
  view = status === 'none' || status === 'out' ? 'email' : 'in';
  say('');
  $('account').classList.remove('hidden');
  paint();
}
function close() {
  if (!open) return;
  open = false;
  $('account').classList.add('hidden');
  back?.focus?.();
}

/** Els botons del menú i de l'hangar, i el diàleg: es repinten quan canvia com està el compte. */
function labels() {
  for (const b of document.querySelectorAll<HTMLElement>('.accountopen')) {
    b.textContent = accountLabel();
    b.classList.toggle('warn', ['conflict', 'out', 'newer'].includes(accountNow().status));
  }
}
/** Un botó que obre el diàleg (l'hangar en pinta un cada vegada). */
export function accountButton() {
  const b = el('button', 'link accountopen', accountLabel());
  b.type = 'button';
  b.addEventListener('click', openAccount);
  return b;
}
/** Una vegada, quan el joc ja hi és. Si hi ha dues partides diferents, ho pregunta quan es pot (`canAsk`). */
export function prepareAccount(canAsk: () => boolean) {
  $('accountmenu').addEventListener('click', openAccount);
  const ask = () => void (conflictNow() && canAsk() && openAccount());
  labels();
  onAccount(() => {
    labels();
    // (no s'interromp qui escriu el correu o el codi)
    if (open && (view === 'in' || view === 'conflict')) paint();
    else ask();
  });
  ask();
}

// Com al formulari d'informe: mentre és obert, les tecles són seves (la N no toca el so), i Escape el tanca. El que fan els
// camps i els botons amb elles és cosa del navegador, i no s'atura; l'Enter d'un camp, d'aquí.
addEventListener('keydown', (e) => {
  if (!open) return;
  e.stopImmediatePropagation();
  if (e.code === 'Escape') close();
  else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
    e.preventDefault();
    if (!$('accountbody').querySelector('button:disabled')) submit?.();
  } else if (e.code === 'Tab') {
    const all = [...$('account').querySelectorAll<HTMLElement>('input, button:not(:disabled)')];
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (e.shiftKey ? at <= 0 : at === all.length - 1) {
      e.preventDefault();
      all[e.shiftKey ? all.length - 1 : 0]?.focus();
    }
  }
}, true);
addEventListener('keyup', (e) => open && e.stopImmediatePropagation(), true);
