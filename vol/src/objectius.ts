/**
 * Els objectius del quadern (game/objectives/*.json): «Ves a Rovell a trobar la Juana», i allà, tres coses per
 * aconseguir, en l'ordre que vulguis. N'hi ha sempre un de seguit, com a mínim: surt al HUD i marca la seva zona al
 * mapa. Quan no n'hi ha cap d'obert, el quadern fa servir la història (la missió que toca, al tauler d'una estació).
 *
 * Un objectiu passa per tres estats: obert (cal anar a trobar qui el dona; surt en silueta a l'hangar de la seva
 * estació), donat (les coses que demana: `needs`) i fet (desbloqueja les missions d'`unlocks`). Cada cosa és d'una
 * mena:
 *   - find: un objecte en una zona del món (el mapa marca la zona; l'escàner, el punt). Amb `bring`, cal portar-lo a
 *     qui ha donat l'objectiu.
 *   - meet: parlar amb algú a l'hangar d'una estació. Amb `job`, abans et demana un favor: un encàrrec del tauler.
 *   - listen: estar-se a prop d'un lloc uns segons, a poc a poc i sense cap control de la Kessel al darrere. Mentre
 *     escoltes, la ràdio diu `heard`; el rètol és `objectives.<id>.listening`, si n'hi ha (si no, el de l'antena).
 *
 * Les converses (`talks`) són línies, sense opcions: qui les diu és al JSON de l'objectiu, i el text, a
 * game/text/<idioma>/objectives/<id>.json (`talks.<conversa>.<n>`). Es diuen per la ràdio de l'hangar (converses.ts).
 */
import { NODES } from './converses';
import type { Line } from './converses';
import { MISSIONS, missionName, storyFirst, toStation } from './partida';
import type { Season } from './partida';
import { character, has, LANG, t } from './text';
import { earn, tones } from './aigua';
import { newModule } from './flota';

export interface Need {
  id: string;
  kind: 'find' | 'meet' | 'listen';
  /** find: l'objecte (el model que es veu al món). */
  item?: string;
  /** find, listen: el punt exacte (un lloc del món). */
  place?: string;
  /** El lloc que es marca al mapa (la zona on buscar). */
  zone?: string;
  /** find: cal portar-lo a qui ha donat l'objectiu. */
  bring?: boolean;
  /** meet: qui, i a quina estació. */
  who?: string;
  at?: string;
  /** meet: l'encàrrec que demana abans (una missió). */
  job?: string;
  /** listen: a quants metres del lloc, quants segons, i a quina velocitat com a molt. */
  radius?: number;
  seconds?: number;
  maxSpeed?: number;
  /** listen: les línies de ràdio que se senten mentre escoltes, repartides pels segons (`objectives.<id>.radio`). */
  heard?: string[];
  /** La nau que hi va bé (només és un consell, al quadern). */
  advice?: string;
}

export interface Objective {
  id: string;
  kind: 'story' | 'side';
  /** Quan surt: les missions fetes, i els objectius fets (per encadenar-los, tasca 1109). */
  opens?: { done?: string[]; objectives?: string[] };
  giver: { who: string; at: string };
  needs: Need[];
  /** Qui diu cada línia de cada conversa (null: la narradora). */
  talks: Record<string, (string | null)[]>;
  unlocks?: string[];
  /** El que et donen en acabar-lo (aigua a la reserva, mèrit, un mòdul), tasca 1109. */
  reward?: { water?: number; merit?: number; module?: string };
  /**
   * La línia de ràdio que et recorda l'objectiu, una vegada, si fa estona que no avances (el text, a
   * game/text/<idioma>/objectives/<id>.json, `radio`).
   */
  remind?: string;
}

/** El que porta la partida de cada objectiu. */
export interface ObjectiveState {
  /** Ja te l'han donat (has parlat amb qui el dona). */
  given?: boolean;
  /** Les coses fetes. */
  got: string[];
  /** Els objectes que portes a bord (els `find` amb `bring`, abans de lliurar-los). */
  carry: string[];
  /** Les persones que ja t'han demanat el favor (`meet` amb `job`). */
  asked: string[];
  done?: boolean;
}

export const OBJECTIVES: Objective[] = Object.values(import.meta.glob('../../game/objectives/*.json', { eager: true, import: 'default' }) as Record<string, Objective>);

const key = (o: Objective, ...path: string[]) => ['objectives', o.id, ...path].join('.');
export const objectiveTitle = (o: Objective) => t(key(o, 'title'));
export const needTitle = (o: Objective, n: Need) => t(key(o, 'needs', n.id, 'title'));

/** Les converses de les persones, com a nodes de la ràdio de l'hangar (`obj:<objectiu>:<conversa>`). */
for (const o of OBJECTIVES)
  for (const [k, who] of Object.entries(o.talks)) NODES[`obj:${o.id}:${k}`] = { lines: who.map((w, i): Line => [w, key(o, 'talks', k, String(i))]) };

export function stateOf(tp: Season, o: Objective): ObjectiveState {
  tp.objectives ??= {};
  return (tp.objectives[o.id] ??= { got: [], carry: [], asked: [] });
}

/** Si un objectiu ja ha sortit (les missions que demana, fetes). */
export function isOpen(tp: Season, o: Objective): boolean {
  return (o.opens?.done ?? []).every((id) => tp.done.includes(id)) && (o.opens?.objectives ?? []).every((id) => !!tp.objectives?.[id]?.done);
}

/** Els objectius oberts o donats, encara no fets (la història primer). */
export function activeObjectives(tp: Season): Objective[] {
  return OBJECTIVES.filter((o) => isOpen(tp, o) && !tp.objectives?.[o.id]?.done).sort((a, b) => Number(a.kind !== 'story') - Number(b.kind !== 'story'));
}

/** L'objectiu que se segueix (el triat al quadern, o el primer). */
export function followed(tp: Season): Objective | null {
  // (a la temporada 2, la història va primer, si no en segueixes un altre a posta)
  if (storyFirst(tp)) return null;
  const act = activeObjectives(tp);
  return act.find((o) => o.id === tp.follow) ?? act[0] ?? null;
}

/** Si una cosa ja és feta (o, si s'ha de portar, si ja és a bord). */
export const needDone = (s: ObjectiveState, n: Need) => s.got.includes(n.id);
const allGot = (o: Objective, s: ObjectiveState) => o.needs.every((n) => s.got.includes(n.id));

/** Què toca ara d'una cosa: on cal anar i què s'hi fa. */
export interface Step {
  /** El text del HUD i del quadern. */
  text: string;
  /** El rètol curt de la marca de destinació (el títol del que falta; la frase llarga és a `text`). */
  label?: string;
  /** On (l'estació, per aterrar-hi), o el lloc del món. */
  station?: string;
  place?: string;
  /** El lloc que es marca al mapa com a zona. */
  zone?: string;
}

/** Si ja ets a l'hangar on hi ha qui busques: «Parla amb la Juana: és aquí, a l'hangar». */
const talkHere = (who: string) => t('ui.notebook.talkHere', { name: character(who)?.name ?? who });

/** El que cal fer ara per una cosa no feta encara. `here`: l'estació on ets (a l'hangar), si n'hi ha. */
export function needStep(tp: Season, o: Objective, n: Need, here?: string): Step {
  const s = stateOf(tp, o);
  if (n.kind === 'find') {
    if (s.carry.includes(n.id)) return { text: here === o.giver.at ? talkHere(o.giver.who) : t(key(o, 'needs', n.id, 'carry')), station: o.giver.at, label: needTitle(o, n) };
    return { text: needTitle(o, n), place: n.place, zone: n.zone ?? n.place, label: needTitle(o, n) };
  }
  if (n.kind === 'meet') {
    if (n.job && s.asked.includes(n.id) && !tp.done.includes(n.job)) {
      const m = MISSIONS.find((x) => x.id === n.job);
      // (el rètol, l'encàrrec que cal fer: és el que hi ha a l'estació marcada)
      const label = m ? missionName(m) : needTitle(o, n);
      if (has(key(o, 'needs', n.id, 'job'))) return { text: t(key(o, 'needs', n.id, 'job')), station: m?.station ?? n.at, label };
      return { text: t('ui.notebook.doJob', { mission: m ? missionName(m) : n.job, station: m?.station ? toStation(m.station) : '' }), station: m?.station ?? n.at, label };
    }
    return { text: here && here === n.at && n.who ? talkHere(n.who) : needTitle(o, n), station: n.at, label: needTitle(o, n) };
  }
  return { text: needTitle(o, n), place: n.place, zone: n.zone ?? n.place, label: needTitle(o, n) };
}

/** El pas que toca d'un objectiu (el de la primera cosa que falta, o tornar a qui te l'ha donat). */
export function objectiveStep(tp: Season, o: Objective, here?: string): Step {
  const s = stateOf(tp, o);
  if (!s.given) return { text: here === o.giver.at ? talkHere(o.giver.who) : t(key(o, 'meet')), station: o.giver.at, label: objectiveTitle(o) };
  if (allGot(o, s)) return { text: here === o.giver.at ? talkHere(o.giver.who) : t(key(o, 'back')), station: o.giver.at, label: objectiveTitle(o) };
  // (primer el que portes a bord: és el que tens més a mà)
  const carrying = o.needs.find((n) => s.carry.includes(n.id));
  const n = carrying ?? o.needs.find((x) => !s.got.includes(x.id))!;
  return needStep(tp, o, n, here);
}

/** «1 de 3». */
export function progress(tp: Season, o: Objective): string {
  const s = stateOf(tp, o);
  return t('ui.notebook.count', { n: o.needs.filter((n) => s.got.includes(n.id) && !s.carry.includes(n.id)).length, total: o.needs.length });
}

/** Una persona a l'hangar d'una estació: qui és i la conversa que té. */
export interface Person {
  who: string;
  name: string;
  color: string;
  /** La conversa (un node de la ràdio de l'hangar). */
  node: string;
  /** Té una cosa nova per dir (no la de «encara falta»). */
  news: boolean;
  /** El que canvia a la partida en parlar-hi; torna el text de l'avís, si n'hi ha. */
  act(): string | null;
}

/** Les persones que hi ha a l'hangar d'una estació, ara. */
export function peopleAt(tp: Season, station: string): Person[] {
  const out: Person[] = [];
  const add = (who: string, o: Objective, talk: string, news: boolean) => {
    if (!o.talks[talk]) return;
    const c = character(who);
    out.push({ who, name: c?.name ?? who, color: c?.color ?? '#fff', node: `obj:${o.id}:${talk}`, news, act: () => talked(tp, o, who, talk) });
  };
  for (const o of activeObjectives(tp)) {
    const s = stateOf(tp, o);
    if (o.giver.at === station) {
      const bring = o.needs.find((n) => s.carry.includes(n.id));
      if (!s.given) add(o.giver.who, o, 'open', true);
      else if (bring) add(o.giver.who, o, `bring-${bring.id}`, true);
      else if (allGot(o, s)) add(o.giver.who, o, 'done', true);
      else add(o.giver.who, o, 'wait', false);
    }
    if (!s.given) continue;
    for (const n of o.needs) {
      if (n.kind !== 'meet' || n.at !== station || s.got.includes(n.id)) continue;
      const who = n.who!;
      if (n.job && !tp.done.includes(n.job)) add(who, o, s.asked.includes(n.id) ? `${who}-wait` : `${who}-ask`, !s.asked.includes(n.id));
      else add(who, o, `${who}-done`, true);
    }
  }
  return out;
}

/** Has parlat amb una persona d'un objectiu: el que canvia a la partida. Torna el text de l'avís, si n'hi ha. */
function talked(tp: Season, o: Objective, who: string, talk: string): string | null {
  const s = stateOf(tp, o);
  const p = { who, talk };
  if (p.talk === 'open') {
    s.given = true;
    tp.follow ??= o.id;
    return t('ui.notebook.noted', { title: objectiveTitle(o) });
  }
  if (p.talk.startsWith('bring-')) {
    const id = p.talk.slice('bring-'.length);
    s.carry = s.carry.filter((x) => x !== id);
    return t('ui.notebook.delivered', { what: needTitle(o, o.needs.find((n) => n.id === id)!), count: progress(tp, o) });
  }
  if (p.talk === 'done') {
    s.done = true;
    if (tp.follow === o.id) tp.follow = null;
    // (la recompensa, si en té: tasca 1109)
    const r = o.reward, got: string[] = [];
    if (r?.water) {
      earn(tp, r.water);
      got.push(t('ui.notebook.rewardWater', { water: tones(r.water, LANG) }));
    }
    if (r?.merit) {
      tp.merit += r.merit;
      got.push(t('ui.notebook.rewardMerit', { n: r.merit }));
    }
    if (r?.module) {
      const m = newModule(tp, r.module);
      tp.modules.push(m);
      got.push(t(`modules.${m}`));
    }
    return t('ui.notebook.done', { title: objectiveTitle(o) }) + (got.length ? ` · ${got.join(' · ')}` : '');
  }
  const n = o.needs.find((x) => x.kind === 'meet' && x.who === p.who);
  if (!n) return null;
  if (p.talk.endsWith('-ask')) {
    s.asked.push(n.id);
    return null;
  }
  if (p.talk.endsWith('-done')) return got(tp, o, n);
  return null;
}

/** Una cosa feta (o, si s'ha de portar, a bord). Torna el text de l'avís. */
export function got(tp: Season, o: Objective, n: Need): string {
  const s = stateOf(tp, o);
  if (!s.got.includes(n.id)) s.got.push(n.id);
  if (n.bring && !s.carry.includes(n.id)) {
    s.carry.push(n.id);
    return t('ui.notebook.found', { what: needTitle(o, n) });
  }
  return t('ui.notebook.got', { what: needTitle(o, n), count: progress(tp, o) });
}

/** Les coses del món que ara es poden fer volant (els find i listen dels objectius donats). */
export function worldNeeds(tp: Season): { o: Objective; n: Need }[] {
  const out: { o: Objective; n: Need }[] = [];
  for (const o of activeObjectives(tp)) {
    const s = stateOf(tp, o);
    if (!s.given) continue;
    for (const n of o.needs) if ((n.kind === 'find' || n.kind === 'listen') && !s.got.includes(n.id)) out.push({ o, n });
  }
  return out;
}
