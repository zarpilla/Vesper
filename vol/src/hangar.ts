/**
 * L'hangar d'una estació: s'obre quan aterres a una plataforma de l'estació (o t'hi amarres, amb una nau gran). Hi ha
 * la nau en 3D, i sis pestanyes:
 *   - Naus: la que pilotes, les teves que són aquí, les de la flota de l'estació (teves si en tens la llicència) i les
 *     que són lluny.
 *   - Mòduls: els que porta la nau i els de l'inventari, per posar i treure.
 *   - Tauler: les missions d'aquesta estació (la que has acceptat, les que pots fer, les que encara no i les fetes).
 *   - Simulador: reptes curts per aprendre a volar (anells, roques, atracar, la mànega, dianes), amb medalles, i amb
 *     qualsevol nau de l'estació: les proves d'una nau, fetes amb ella amb plata o or, en donen la llicència.
 *   - Diari: totes les missions, per estacions (també surt al menú).
 *   - Mapa: tot el sistema, des de dalt: on ets, on hi ha feina, on va la missió acceptada i on tens les naus.
 * Aquí no es paga res per tenir una nau: n'hi ha prou amb la llicència.
 *
 * Al fons hi ha el render de l'estació per dins (game/hangars/), amb la nau en 3D al damunt, i a sota la ràdio de
 * l'estació (converses.ts), que parla quan passa alguna cosa.
 */
import { accountButton } from './compte-ui';
import { PostProces } from './postproces';
import { quality } from './quality';
import { renderLocks } from './panys';
import * as THREE from 'three';
import type { Conversations } from './converses';
import { ADRIFT, ABILITY, ABILITY_DESC, needName, CLASSES, STATIONS, MODULES, statBars, shipName, shipClassName, whyNot, licenseSims, licenseClosed, stationOpen, isWreck, ofShip, newModule } from './flota';
import type { Module, OwnShip } from './flota';
import type { Effect, Mission } from './mission';
import { hasCargo } from './mission';
import { MISSIONS, storyNumber, missionText, MEDAL_NAME, SIMS, toStation, fromStation, isJob, missionStatus, activeShip, newShip, shipFor, stationShips, stationName, missionName, hasLicense, licenseDone, licenseList, actOf, actName, ROMAN, nextStory, STORY, bestTimes } from './partida';
import type { Season } from './partida';
import { saveSeason } from './partida';
import { statsValora } from './estadistiques';
import { MAX_MARKS } from './partida';
import { mapToWorld, setMapHover, worldToMap } from './mapa';
import { shipModel, showCargo, wreckLook } from './ships';
import { character, LANG, t, missionKey } from './text';
import { burnRate, burns, buyModule, buyPaint, buyUpgrade, capacity, donate, donatedAt, donationLevel, ECONOMY, PAINTS, paintColor, shopAt, fill, fillQuote, fillFree, nextUpgrade, payOf, percent, priceAt, tankOf, tones, UPGRADES, upgradeLevel, waterOf, type TopUp } from './aigua';
import { JOBS } from './encarrecs';
import { corridorWay, notorietyOf } from './rutes';
import { askOf, bidOf, boxes, buildMissing, buildsAt, builtOf, cargoLoad, COMERC, dealProblem, deliverBuild, holdOf, makes, marketOf, MATERIALS, returnLent, trade, tradeOpen, valueOf, type Deal } from './comerc';
import { activeObjectives, followed, needDone, needStep, needTitle, objectiveStep, objectiveTitle, peopleAt, progress, stateOf } from './objectius';
import { THREADS, proofFound, proofsFound, threadProofs, threadSolved } from './fils';
import { ALL_DROPS, ALL_RECORDINGS, ALL_WRECKS, CORNER_SPOTS, DROPS_PER_PATCH, dropsFound, dropsLeft, reached, shown, wrecksFound } from './descobertes';
import type { Person } from './objectius';
import { Person as Figure, SPOTS } from './persones';

/** Metres de persona per unitat de l'hangar (la nau fa 1,6 unitats d'ample). */
const HUMAN = 0.24;

const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** Els fons dels hangars (game/hangars/*.jpg). */
const BACKGROUNDS = import.meta.glob('../../game/hangars/*.{jpg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Un temps en m:ss. */
export function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export interface HangarHost {
  /** La nau que pilotes ha canviat (una altra, o uns altres mòduls). */
  equip(): void;
  /** Has acceptat una missió: el viatge hi va. */
  /** `lent`: l'estació t'acaba de deixar una nau per a la missió (no és una que ja tenies). */
  accept(m: Mission, lent: boolean): void;
  /** Has deixat la missió que havies acceptat. */
  lend(): void;
  save(): void;
  /** Tanca l'hangar (enlaira't). */
  leave(): void;
  /** Les converses que toquen ara en aquesta estació (quan acabes de fer una cosa a l'hangar: construir una nau). */
  talk(): void;
  /** Un repte del simulador, amb una classe de nau (la teva, si és la que pilotes; si no, de sèrie). */
  simulate(m: Mission, cls: string): void;
  /** Torna a jugar una missió de la història ja feta (des del diari): al simulador, amb la nau que pilotes. */
  replay(m: Mission): void;
  /** Dibuixa el mapa del sistema (la pestanya Mapa) en aquest canvas. */
  drawMap(cv: HTMLCanvasElement, time: number): void;
  /** El planeta de l'hangar és sec ara mateix (per al fons dels llocs de la superfície, `backgroundDry`). */
  dryMoon(): boolean;
  /** On és ara un lloc del món (per a la distància de les fitxes). */
  place(id: string): Pos | undefined;
}

type Pos = { x: number; y: number; z: number };
/** On és ara un lloc del món (vegeu `HangarHost.place`). */
let placeAt: (id: string) => Pos | undefined = () => undefined;

export type Tab = 'ships' | 'modules' | 'trade' | 'board' | 'notebook' | 'simulator' | 'log' | 'map';
const TABS: [Tab, string][] = [['ships', t('ui.hangar.tabs.ships')], ['modules', t('ui.hangar.tabs.modules')], ['trade', t('ui.hangar.tabs.trade')], ['board', t('ui.hangar.tabs.board')], ['notebook', t('ui.hangar.tabs.notebook')], ['simulator', t('ui.hangar.tabs.simulator')], ['log', t('ui.hangar.tabs.log')], ['map', t('ui.hangar.tabs.map')]];

/** El que fa un mòdul, en paraules («+8% velocitat · +12% acceleració»). */
export function moduleEffect(m: Module | undefined, cls?: string): string {
  if (!m) return '';
  // (la força de l'arma: la del raig, o la dels canons si la nau en porta)
  const guns = !!cls && CLASSES[cls]?.abilities.includes('guns');
  const names: (keyof Module)[] = ['speed', 'turbo', 'acceleration', 'turn', 'roll', 'shield', 'hull', 'recharge', 'stealth', 'tow', 'cannons', 'scan'];
  const out = names
    .filter((k) => m[k])
    .map((k) => t('ui.hangar.effect.percent', { sign: (m[k] as number) > 0 ? '+' : '−', pct: Math.round(Math.abs(m[k] as number) * 100), stat: t(k === 'cannons' && guns ? 'ui.hangar.effect.guns' : `ui.hangar.effect.${k}`) }));
  if (m.hold) out.push(t('ui.hangar.effect.hold', { n: m.hold }));
  if (m.hide) out.push(t('ui.hangar.effect.hide', { n: m.hide }));
  if (m.atmosphere) out.push(t('ui.hangar.effect.atmosphere'));
  return out.join(t('ui.hangar.effect.separator'));
}

/** El que dona una missió en acabar (sumant les fases). */
export function rewards(m: Mission): { merit: number; modules: string[] } {
  const r = { merit: 0, modules: [] as string[] };
  const mira = (effs: Effect[] | undefined) => {
    for (const e of effs ?? []) {
      if (!('give' in e)) continue;
      r.merit += e.give.merit ?? 0;
      if (e.give.module) r.modules.push(e.give.module);
    }
  };
  mira(m.onEnd);
  for (const f of m.phases) mira(f.onEnd);
  return r;
}

/** Què demana la missió a la nau, en paraules. */
export function requestedShip(m: Mission): string {
  const n = m.ship;
  const parts: string[] = [];
  if (n.classes) parts.push(n.classes.map(shipClassName).join(t('ui.hangar.request.or')));
  if (!n.classes && n.needs?.length) parts.push(t('ui.hangar.request.any'));
  if (n.needs?.length) parts.push(t('ui.hangar.request.with', { abilities: n.needs.map(needName).join(t('ui.hangar.request.and')) }));
  if (n.maxSize === 'small') parts.push(t('ui.hangar.request.small'));
  if (!parts.length) return n.maxSize === 'medium' ? t('ui.hangar.request.anyButBig') : t('ui.hangar.request.any');
  return parts.join(t('ui.hangar.request.separator'));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(text: string, doIt: () => void, cls = 'hgbtn', disabled = false): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    doIt();
  });
  return b;
}

/** Qui porta una nau d'aquesta classe en una missió, si la teva hi surt sense que la pilotis tu (la Cantimplora, l'Iri). */
function borrowedBy(m: Mission, cls: string): string | null {
  if (m.ship.classes?.includes(cls)) return null;
  for (const x of m.phases.flatMap((f) => f.movers ?? [])) if (x.ship === cls && x.team === 'junta') return x.pilot ?? 'iri';
  return (m.parked ?? []).some((x) => x.ship === cls) ? 'iri' : null;
}

/** Una targeta de missió (per al tauler i el diari). */
/**
 * El trajecte d'una missió per a la fitxa: als encàrrecs generats, la ruta (amb la càrrega); a les altres, de l'estació
 * fins on comença. Null si no se sap (un repte, un racó, o un lloc que el món no té).
 */
function tripOf(m: Mission): { to: string; km: number; load: number; ray?: number | null } | null {
  if (m.dest && m.km !== undefined) return { to: m.payAt ? stationName(m.payAt) : t(`places.${m.dest}`), km: m.km, load: m.phases.find((f) => f.load)?.load ?? 1 };
  if (m.simulator || m.corner || !m.station) return null;
  const id = m.meet ?? m.start.place;
  const a = placeAt(STATIONS[m.station]?.place ?? ''), b = placeAt(id);
  if (!a || !b) return null;
  const km = Math.round(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 100) / 10;
  // (les que comencen a tocar de l'estació, no: no hi ha viatge)
  return km >= 1 ? { to: t(`places.${id}`), km, load: 1, ray: corridorWay(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z)) } : null;
}

function missionCard(tp: Season, m: Mission, opts: { station?: string; actions?: HTMLElement[]; compact?: boolean; rate?: boolean } = {}): HTMLElement {
  const st = missionStatus(tp, m);
  const long = m.length === 'long';
  const half = st.state !== 'done' ? actOf(tp, m) : 0;
  // (la que encara no toca, només s'anuncia: el títol, què cal abans i, si s'ha de preparar, la nau; la resta, quan arribi)
  const later = st.state === 'locked';
  const c = el('article', `hgmission ${st.state}${long ? ' long' : ''}`);
  const cap = el('div', 'hgmcap');
  cap.append(el('span', `tag ${isJob(m) ? 'job' : 'story'}`, m.thread ? t('ui.hangar.card.thread', { title: t(`threads.${m.thread}.title`) }) : m.generated ? t('encarrecs.tag') : isJob(m) ? t('ui.hangar.card.job') : t('ui.hangar.card.story', { number: storyNumber(m) })));
  // Quant dura (les llargues, en taronja, amb els actes); i si és a mitges, on es reprèn.
  if (m.minutes && st.state !== 'done' && !later)
    cap.append(el('span', `len${long ? ' long' : ''}`, half ? t('ui.hangar.card.halfway', { act: actName(m, half) }) : t(m.acts ? 'ui.hangar.card.minutesActs' : 'ui.hangar.card.minutes', { min: m.minutes[0], max: m.minutes[1] })));
  // Com n'és de difícil (d'1 a 5): punts plens i buits, i el número a la bafarada.
  if (m.difficulty && st.state !== 'done' && !later) {
    const d = el('span', 'diff', '●'.repeat(m.difficulty) + '○'.repeat(5 - m.difficulty));
    d.title = t('ui.hangar.card.difficulty', { n: m.difficulty });
    cap.append(d);
  }
  cap.append(el('span', `state ${st.state}`, t(`ui.hangar.card.state.${st.state}`)));
  c.append(cap, el('h3', '', t(missionKey(m.id, 'title'))));
  // (els actes, quan és a mitges: on la vas deixar; abans, els títols només avançarien què hi passa)
  if (m.acts && m.acts.length > 1 && half) {
    const strip = el('div', 'hgacts');
    m.acts.forEach((a, i) => strip.append(el('span', i < half ? 'fet' : i === half && half ? 'ara' : '', `${ROMAN[i] ?? i + 1} · ${t(missionKey(m.id, 'acts', a.id))}`)));
    c.append(strip);
  }
  if (!opts.compact && !later) c.append(el('p', '', missionText(tp, m, 'summary')));
  if (long && !opts.compact && st.state !== 'done' && !later) c.append(el('p', 'longnote', t('ui.hangar.card.longNote')));
  const dl = el('dl');
  const row = (k: string, v: string) => {
    dl.append(el('dt', '', k), el('dd', '', v));
  };
  if (later) {
    if (m.ship.needs?.length || m.ship.classes) row(t('ui.hangar.card.rows.ship'), requestedShip(m));
    if (st.reason) row(t('ui.hangar.card.rows.needs'), st.reason);
    c.append(dl);
    return c;
  }
  if (m.station && !opts.station) row(t('ui.hangar.card.rows.where'), stationName(m.station));
  // On vas, quants km i quanta aigua hi gastaràs amb la nau que es farà servir (tasca 1099): als encàrrecs generats, la
  // ruta; a la resta (la història, els encàrrecs a mà), el viatge fins on comença la missió (tasca 1122).
  const trip = st.state === 'done' ? null : tripOf(m);
  if (trip) {
    // (amb la nau que es farà servir: la teva si pot, si no la que et deixen; vegeu `shipFor`)
    const r = m.station ? shipFor(tp, m, m.station) : null;
    const own = r && 'cls' in r ? r.ship : activeShip(tp);
    const n = own ?? { id: '', cls: r && 'cls' in r ? r.cls : '' };
    // (amb el que portes a la bodega, que també pesa)
    const perKm = burnRate(tp, n) * trip.load * (own ? cargoLoad(own) : 1), cost = trip.km * perKm;
    row(t('ui.hangar.card.rows.to'), t('ui.hangar.card.toValue', { place: trip.to, km: trip.km.toLocaleString(LANG, { maximumFractionDigits: 1 }) }));
    // (el viatge que no gasta, ho diu; si gasta, també amb el creuer, que gasta més: tasca 1098)
    // (a la primera sessió no es diu: volar encara no gasta, i l'aigua no l'ha presentat ningú; tasca 1124)
    const free = !burns(tp, null, false, m.dest ? null : m);
    if (tp.next > ECONOMY.storyFreeUntil) row(t('ui.hangar.card.rows.cost'), free ? t('ui.hangar.card.costFree') : t('ui.hangar.card.costValue', { water: tones(cost, LANG), cruise: tones(cost * ECONOMY.cruise, LANG), ship: shipName(n.cls) }));
    if (tp.next > ECONOMY.storyFreeUntil && !free) {
      // (la història i els encàrrecs pagats surten amb el dipòsit ple; els altres, amb el que hi ha: si no hi arribes, es diu)
      const has = own && !m.prepaid && m.type !== 'story' ? tankOf(tp, own) : capacity(tp, n);
      if (cost * ECONOMY.cruise > has) c.append(el('p', 'note', t(cost > has ? 'ui.hangar.card.costShort' : 'ui.hangar.card.costShortCruise', { tank: tones(has, LANG) })));
    }
    // (pel raig d'un corredor es va de pressa i no es gasta: només el que cal volar fins al raig)
    if (trip.ray && tp.done.includes('maw')) row(t('ui.hangar.card.rows.ray'), t('ui.hangar.card.rayValue', { km: trip.ray.toLocaleString(LANG, { maximumFractionDigits: 1 }), water: tones(trip.ray * perKm, LANG) }));
  }
  row(t('ui.hangar.card.rows.ship'), requestedShip(m));
  const bots = m.slots.filter((x) => x.bot).map((x) => character(x.bot!)?.name ?? x.bot!);
  if (bots.length && !opts.compact) row(t('ui.hangar.card.rows.with'), bots.join(', '));
  const r = rewards(m);
  // (l'aigua que paga, si no t'hi veuen: vegeu aigua.ts; un encàrrec ja fet no torna a pagar)
  const risky = m.phases.some((f) => f.waves?.some((o) => o.attitude === 'patrol'));
  const water = st.state === 'done' ? 0 : payOf(tp, m, { seen: 1, km: m.km, risky, bonus: (m.carry ?? 0) * JOBS.share });
  // (la prima per no deixar-te veure, als arriscats)
  const clean = risky && water ? payOf(tp, m, { seen: 0, km: m.km, risky, bonus: (m.carry ?? 0) * JOBS.share }) - water : 0;
  const rec = [water ? t('ui.hangar.water.pays', { water: tones(water, LANG) }) : '', clean > 0 ? t('ui.hangar.water.clean', { water: tones(clean, LANG) }) : '', r.merit ? t('ui.hangar.card.merit', { n: r.merit }) : '', ...r.modules.map((x) => t(`modules.${st.state === 'done' ? x : newModule(tp, x)}`))].filter(Boolean);
  if (rec.length) row(t('ui.hangar.card.rows.gives'), rec.join(' · '));
  if (st.reason) row(t(st.state === 'lost' ? 'ui.hangar.card.rows.lost' : 'ui.hangar.card.rows.needs'), st.reason);
  // (un encàrrec que es perdrà quan facis una missió de la història: que se sàpiga abans)
  const until = st.state === 'available' ? m.requires?.before?.map((id) => MISSIONS.find((x) => x.id === id)).find((x) => x) : undefined;
  if (until) row(t('ui.hangar.card.rows.until'), t('ui.hangar.card.untilValue', { mission: missionName(until) }));
  const d = [...tp.log].reverse().find((x) => x.id === m.id);
  if (d) row(t('ui.hangar.card.rows.done'), t('ui.hangar.card.doneValue', { date: new Date(d.when).toLocaleDateString(LANG), ship: shipName(d.ship), time: mmss(d.time) }));
  // (el millor temps amb cada classe de nau: el de quan la vas fer, i els de tornar-hi; la que pilotes, primer)
  if (st.state === 'done' && !isJob(m)) {
    const cur = activeShip(tp).cls;
    const best = Object.entries(bestTimes(tp, m)).sort(([a, x], [b, y]) => Number(b === cur) - Number(a === cur) || x - y);
    if (best.length > 1 || (best[0] && tp.replays?.[m.id])) row(t('ui.hangar.card.rows.best'), best.map(([k, v]) => t('ui.hangar.card.bestValue', { ship: shipClassName(k), time: mmss(v) })).join(' · '));
  }
  c.append(dl);
  if (opts.rate && st.state === 'done') c.append(stars(tp, m));
  if (opts.actions?.length) {
    const a = el('div', 'hgactions');
    a.append(...opts.actions);
    c.append(a);
  }
  return c;
}

/** Les estrelles d'una missió feta (1 a 5): les que hi has donat, i les pots canviar. Van al panell (estadistiques.ts). */
function stars(tp: Season, m: Mission): HTMLElement {
  const box = el('div', 'hgstars');
  box.setAttribute('role', 'radiogroup');
  box.setAttribute('aria-label', t('ui.hangar.card.rate'));
  const label = el('span', 'hgstarslabel', t('ui.hangar.card.rate'));
  box.append(label);
  const bs: HTMLButtonElement[] = [];
  const paint = () => {
    const n = tp.ratings?.[m.id] ?? 0;
    bs.forEach((b, i) => {
      b.classList.toggle('on', i < n);
      b.setAttribute('aria-checked', String(i + 1 === n));
    });
  };
  for (let k = 1; k <= 5; k++) {
    const b = button('★', () => {
      const before = tp.ratings?.[m.id];
      if (before === k) return;
      (tp.ratings ??= {})[m.id] = k;
      saveSeason(tp);
      statsValora(m.id, k, before);
      paint();
    }, 'hgstar');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', t('ui.hangar.card.stars', { n: k }));
    b.title = t('ui.hangar.card.stars', { n: k });
    bs.push(b);
    box.append(b);
  }
  paint();
  return box;
}

/**
 * El diari: totes les missions, la història i els encàrrecs de cada estació. També el fa servir el menú. Primer el que
 * pots fer ara; de la història, després, només les dues següents (el títol i què cal) i quantes en queden; i les fetes, al
 * final. A l'hangar (`replay`), les de la història fetes es poden tornar a jugar al simulador (`here`: on ets).
 */
export function renderLog(box: HTMLElement, tp: Season, replay?: (m: Mission) => void, here?: string) {
  box.replaceChildren();
  // (els encàrrecs generats no hi van: n'hi ha sempre de nous; vegeu encarrecs.ts)
  const all = MISSIONS.filter((m) => !m.generated);
  const hist = all.filter((m) => !isJob(m));
  const done = all.filter((m) => tp.done.includes(m.id)).length;
  // (a la temporada 1, sense comptar les de la 2: encara no se sap que n'hi ha)
  const total = all.filter((m) => m.season !== 'toll' || tp.done.includes('maw')).length;
  const summary = el('div', 'hgsummary');
  summary.append(
    el('span', '', t('ui.hangar.log.missionsDone', { done, total })),
    el('span', '', t('ui.hangar.log.merit', { n: tp.merit })),
    el('span', '', t(tp.fleet.length === 1 ? 'ui.hangar.log.oneShip' : 'ui.hangar.log.manyShips', { n: tp.fleet.length })),
  );
  box.append(summary);
  const state = (m: Mission) => missionStatus(tp, m).state;
  const ORDER = ['accepted', 'available', 'locked', 'lost', 'done'];
  const list = (ms: Mission[], sub?: string) => {
    if (!ms.length) return;
    if (sub) box.append(el('h5', '', sub));
    const g = el('div', 'hglist');
    for (const m of ms) g.append(missionCard(tp, m, { compact: true, rate: true, actions: replay && state(m) === 'done' && !isJob(m) ? replayButton(tp, m, replay, here) : undefined }));
    box.append(g);
  };
  // La història: la que toca, les dues següents, quantes més, i les fetes.
  const toll = tp.done.includes('maw');
  box.append(el('h4', '', t(toll ? 'ui.hangar.log.season2' : 'ui.hangar.log.season')));
  const now = hist.filter((m) => ['accepted', 'available'].includes(state(m)));
  const later = hist.filter((m) => state(m) === 'locked');
  list(now, t('ui.hangar.log.now'));
  // (només quantes: els títols explicarien què passarà, tasca 1198; i les d'aquesta temporada)
  const cur = nextStory(tp)?.season;
  const left = later.filter((m) => m.season === cur).length;
  if (left) box.append(el('p', 'hgmore', t(left === 1 ? 'ui.hangar.log.oneMore' : 'ui.hangar.log.more', { n: left })));
  list(hist.filter((m) => state(m) === 'done'), t('ui.hangar.log.done'));
  // Els encàrrecs de cada estació: els que pots fer, primer; els fets, al final.
  for (const id of Object.keys(STATIONS).filter((k) => stationOpen(STATIONS[k]!, tp.done))) {
    const ms = all.filter((m) => isJob(m) && m.station === id).sort((a, b) => ORDER.indexOf(state(a)) - ORDER.indexOf(state(b)));
    if (!ms.length) continue;
    box.append(el('h4', '', t('ui.hangar.log.jobs', { station: stationName(id) })));
    list(ms);
  }
}

/** «Torna-hi»: una missió de la història feta, al simulador, amb la nau que pilotes (si la pot fer, i si n'hi ha aquí). */
function replayButton(tp: Season, m: Mission, replay: (m: Mission) => void, here?: string): HTMLElement[] {
  const cls = activeShip(tp).cls;
  const noSim = !!(here && STATIONS[here]?.surface);
  const reason = noSim ? '' : (whyNot(cls, m.ship) ?? '');
  const b = button(t('ui.hangar.log.replay', { ship: shipClassName(cls) }), () => replay(m), 'hgbtn go2', noSim || !!reason);
  b.title = t('ui.hangar.log.replayHint');
  if (!noSim && !reason) return [b];
  return [b, el('span', 'note', noSim ? t('ui.hangar.log.replayNoSim') : t('ui.hangar.log.replayShip', { reason }))];
}


/**
 * El quadern: els objectius que tens (el seguit, primer), amb les coses que demana cada un i com van. També surt en
 * vol (vegeu main.ts). Si no hi ha cap objectiu obert, la història: la missió que toca, i on.
 */
export function renderNotebook(box: HTMLElement, tp: Season, changed: () => void, play?: (node: string) => void, here?: string) {
  const fol = followed(tp);
  const act = activeObjectives(tp).sort((a, b) => Number(b === fol) - Number(a === fol));
  const h = nextStory(tp), season2 = h?.season === 'toll' && missionStatus(tp, h).state !== 'locked';
  if (season2 && h.station) {
    // A la temporada 2, la història és el primer objectiu: on és i qui la dona (tasca 1199).
    const on = !fol;
    const c = el('article', `hgobjective${on ? ' followed' : ''}`);
    const head = el('div', 'hgobjhead'), txt = el('div');
    const who = h.call?.[0]?.split('-')[0] ?? 'iri';
    txt.append(el('p', 'kicker', `${t('ui.notebook.story')} · ${t('ui.notebook.from', { who: character(who)?.name ?? who, station: stationName(h.station) })}`), el('h3', '', missionName(h)));
    head.append(txt);
    if (on) head.append(el('span', 'hgfollowing', t('ui.notebook.following')));
    else
      head.append(
        button(t('ui.notebook.follow'), () => {
          tp.follow = STORY;
          changed();
        }),
      );
    const ul = el('ul', 'hgneeds');
    ul.append(el('li', 'next', t(tp.accepted === h.id ? 'ui.notebook.storyGo' : h.station === here ? 'ui.notebook.storyHere' : 'ui.notebook.storyAt', { station: fromStation(h.station) })));
    c.append(head, ul);
    box.append(c);
    if (act.length) box.append(el('h4', '', t('ui.notebook.pending')));
  } else if (!act.length) box.append(el('p', 'hgempty', h?.station ? t('ui.notebook.storyNext', { mission: missionName(h), station: fromStation(h.station) }) : t('ui.notebook.empty')));
  for (const o of act) {
    const s = stateOf(tp, o);
    const c = el('article', `hgobjective${o === fol ? ' followed' : ''}`);
    const head = el('div', 'hgobjhead');
    const txt = el('div');
    txt.append(
      el('p', 'kicker', `${t(`ui.notebook.${o.kind}`)} · ${t('ui.notebook.from', { who: character(o.giver.who)?.name ?? o.giver.who, station: stationName(o.giver.at) })}`),
      el('h3', '', s.given ? `${objectiveTitle(o)} · ${progress(tp, o)}` : objectiveTitle(o)),
    );
    head.append(txt);
    if (o === fol) head.append(el('span', 'hgfollowing', t('ui.notebook.following')));
    else
      head.append(
        button(t('ui.notebook.follow'), () => {
          tp.follow = o.id;
          changed();
        }),
      );
    c.append(head);
    const ul = el('ul', 'hgneeds');
    if (!s.given) ul.append(el('li', 'next', objectiveStep(tp, o, here).text));
    else
      for (const n of o.needs) {
        const done = needDone(s, n) && !s.carry.includes(n.id);
        const li = el('li', done ? 'done' : '');
        li.append(el('b', '', needTitle(o, n)));
        if (!done) {
          const step = needStep(tp, o, n, here);
          li.append(el('span', '', step.text !== needTitle(o, n) ? step.text : t(`objectives.${o.id}.needs.${n.id}.hint`)));
          if (n.advice) li.append(el('span', 'advice', t('ui.notebook.advice', { ship: shipClassName(n.advice) })));
        }
        ul.append(li);
      }
    c.append(ul);
    box.append(c);
  }
  // Els fils: els que tenen alguna prova (les trobades, i la pista de la següent).
  const threads = THREADS.filter((th) => proofsFound(tp, th).length);
  if (threads.length) box.append(el('h4', '', t('ui.notebook.threads')));
  for (const th of threads) {
    const solved = threadSolved(tp, th), found = proofsFound(tp, th);
    const c = el('article', 'hgobjective');
    const txt = el('div');
    txt.append(
      el('p', 'kicker', t('ui.notebook.thread')),
      el('h3', '', `${t(`threads.${th.id}.title`)} · ${solved ? t('ui.notebook.threadSolved') : t(`threads.${th.id}.count`, { n: found.length, total: threadProofs(th).length })}`),
    );
    const head = el('div', 'hgobjhead');
    head.append(txt);
    c.append(head);
    const ul = el('ul', 'hgneeds');
    for (const pr of found) {
      const li = el('li', 'done');
      li.append(el('span', '', t(`threads.${th.id}.proofs.${pr.id}.entry`)));
      ul.append(li);
    }
    const next = threadProofs(th).find((pr) => !proofFound(tp, pr));
    if (solved) ul.append(el('li', 'next', t(`threads.${th.id}.done`)));
    else if (next) {
      const li = el('li', '');
      li.append(el('b', '', t('ui.notebook.threadNext')), el('span', '', t(`threads.${th.id}.proofs.${next.id}.hint`)));
      ul.append(li);
    }
    c.append(ul);
    box.append(c);
  }
  // Els racons que has vist, les gravacions que has escoltat i les gotes.
  const seen = CORNER_SPOTS.filter((c) => tp.cornersSeen?.includes(c.id));
  if (seen.length) {
    box.append(el('h4', '', t('ui.notebook.corners', { n: seen.filter((c) => tp.corners?.[c.id]).length, total: seen.length })));
    const ul = el('ul', 'hgneeds hglist2');
    for (const c of seen) {
      const best = tp.corners?.[c.id];
      const li = el('li', best ? 'done' : '');
      li.append(el('b', '', t(missionKey(c.id, 'title'))), el('span', '', best ? t('ui.notebook.cornerBest', { time: mmss(best.time) }) : t('ui.notebook.cornerTodo', { module: c.mission.corner?.module ? t(`modules.${newModule(tp, c.mission.corner.module)}`) : '' })));
      ul.append(li);
    }
    box.append(ul);
  }
  const heard = ALL_RECORDINGS.filter((r) => tp.recordings?.includes(r.id));
  renderLocks(box, tp);
  box.append(el('h4', '', t('ui.notebook.recordings', { n: heard.length, total: ALL_RECORDINGS.filter((r) => shown(r) && reached(r, tp)).length })));
  if (!heard.length) box.append(el('p', 'hgempty', t('ui.notebook.noRecordings')));
  else {
    const ul = el('ul', 'hgneeds hglist2');
    for (const r of heard) {
      const li = el('li', 'done');
      li.append(el('b', '', t(`recordings.${r.id}.title`)));
      if (play) li.append(button(t('ui.notebook.play'), () => play(`rec:${r.id}`), 'hgbtn small'));
      ul.append(li);
    }
    box.append(ul);
  }
  box.append(el('h4', '', t('ui.notebook.drops', { n: dropsFound(tp), total: ALL_DROPS.length })));
  box.append(el('p', 'hgempty', t(dropsLeft(tp) >= DROPS_PER_PATCH ? 'ui.notebook.dropsVet' : 'ui.notebook.dropsHint', { left: dropsLeft(tp), per: DROPS_PER_PATCH, water: tones(ECONOMY.dropWater, LANG) })));
  // Les naus avariades que has rescatat (tasca 1113): una col·lecció, i són teves.
  box.append(el('h4', '', t('ui.notebook.wrecks', { n: wrecksFound(tp), total: ALL_WRECKS.length })));
  const saved = ALL_WRECKS.filter((w) => tp.wrecks?.includes(w.id));
  box.append(el('p', 'hgempty', saved.length ? saved.map((w) => shipClassName(w.ship)).join(' · ') : t('ui.notebook.wrecksHint')));
}

export class Hangar {
  private station = '';
  private tab: Tab = 'ships';
  /** La nau que es veu en gran: una de teva (id) o una classe de l'estació. */
  private sel: { ship: OwnShip | null; shipCls: string } | null = null;
  private warning: string | null = null;
  /**
   * La compra que espera el «sí» (vegeu `buyButton`): res no es paga amb un sol clic. `at`, quan s'ha armat: el «sí»
   * no val fins al cap d'una estona, perquè un doble clic no compri.
   */
  private armed: { key: string; at: number } | null = null;
  /** La pintura que s'està provant a la nau que pilotes: es veu, però encara no s'ha pagat. */
  private paintTry: { ship: string; paint: string } | null = null;
  /** El tracte que s'està fent a la pestanya Canvi (encara no s'ha fet). */
  private deal: Deal = { give: {}, take: {} };
  /** El que es veia al tauler l'últim cop (estació, pestanya i nau triada): si no canvia, es manté el desplaçament. */
  private view = '';
  /** La nau triada per al simulador (null: la que pilotes). */
  private simCls: string | null = null;
  isOpen = false;
  private renderer: THREE.WebGLRenderer | null = null;
  /** El postprocés de la nau, amb la qualitat alta (vegeu postproces.ts). */
  private post: PostProces | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 500);
  /** L'ombra de la nau a terra: de la mida de la nau (si no, la nau sembla que suri damunt del fons). */
  private readonly shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false }));
  private readonly support = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private modelKey = '';
  private turn = 0.6;
  private drag: number | null = null;
  private last = 0;
  /** La ràdio de l'estació (la posa el joc). */
  converses: Conversations | null = null;
  /** El canvas de la pestanya Mapa (quan hi és). */
  private mapCv: HTMLCanvasElement | null = null;
  /** La pestanya d'abans d'obrir el mapa (B, al comandament, hi torna). */
  private beforeMap: Tab = 'board';
  private padPrev: boolean[] = [];
  /** El comandament al mapa: el punt de mira (en píxels del canvas; null, al mig) i la fila triada de la llista de fites. */
  private padCursor: [number, number] | null = null;
  private markSel = 0;
  /** S'ha fet servir el comandament a l'hangar (per dir com es posen les fites). */
  private padUsed = false;
  /** Les persones de l'hangar (en 3D), amb el nom a sobre (un botó, a #hgpeople). */
  private readonly crowd = new THREE.Group();
  private figures: { p: Person; fig: Figure; label: HTMLElement }[] = [];
  private crowdKey = '';
  /** A quin costat de la plataforma són les persones (1 o −1): el que es veu a la pantalla. Es tria en obrir. */
  private crowdSide = 0;
  /** Els oclusors de les persones pintades al fons (vegeu `standing` a flota.ts). */
  private readonly painted = new THREE.Group();

  constructor(private readonly tp: Season, private readonly host: HangarHost) {
    placeAt = (id) => host.place(id);
    const tabs = $('hgtabs');
    for (const [k, nameText] of TABS) {
      const b = button(nameText, () => this.goTab(k), 'hgtab');
      b.dataset.k = k;
      b.setAttribute('role', 'tab');
      tabs.append(b);
    }
    $('hgexit').addEventListener('click', () => {
      // Amb una conversa que obliga, encara no: s'assenyala la ràdio (a sota de la nau), que es veu on és.
      if (this.converses?.blocking) {
        const r = $('hgradio');
        r.classList.remove('call');
        void r.offsetWidth;
        r.classList.add('call');
        r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      this.host.leave();
    });
    // La nau en gran, damunt del fons de l'estació: llums càlides de hangar, i una ombra a terra.
    this.scene.add(new THREE.HemisphereLight('#d8c8ff', '#2a1e18', 1.3));
    const key = new THREE.DirectionalLight('#ffe6cc', 2.6);
    key.position.set(-6, 9, 8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#7ef0d0', 1.6);
    rim.position.set(6, 3, -8);
    this.scene.add(rim);
    const shadow = this.shadow;
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.05, 0.75, 1);
    shadow.position.y = 0.005;
    this.support.add(shadow);
    this.scene.add(this.support);
    this.scene.add(this.crowd);
    this.scene.add(this.painted);
    const cv = $('hgcv') as HTMLCanvasElement;
    cv.addEventListener('pointerdown', (e) => {
      this.drag = e.clientX;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (this.drag === null) return;
      this.turn += (e.clientX - this.drag) * 0.01;
      this.drag = e.clientX;
    });
    let down: [number, number] | null = null;
    cv.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    cv.addEventListener('pointerup', (e) => {
      this.drag = null;
      // (un clic, sense arrossegar, damunt d'una persona: hi parles)
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) {
        const r = cv.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
        const hit = ray.intersectObject(this.crowd, true)[0];
        const f = hit && this.figures.find((x) => x.p.who === hit.object.userData.who);
        if (f) this.talk(f.p);
      }
      down = null;
    });
    addEventListener('keydown', (e) => {
      if (!this.isOpen || this.converses?.active) return;
      if (e.code === 'Escape' && !this.converses?.blocking) this.host.leave();
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'].indexOf(e.code);
      const tabs = this.shownTabs();
      if (i >= 0 && tabs[i]) this.goTab(tabs[i]);
      if (e.code === 'KeyM' && this.shown('map')) this.goTab(this.tab === 'map' ? this.beforeMap : 'map');
    });
  }

  /**
   * L'hangar es va obrint a poc a poc (el primer, el del far, només té la nau i el tauler): cada pestanya surt quan
   * serveix, i una conversa de la ràdio la presenta (vegeu game/conversations.json: `module-first`, `simulator`, `tabs`).
   * La que és oberta (p. ex. el simulador des de «Prova-la al simulador») sempre es veu, i la que ja ha sortit algun cop
   * no torna a desaparèixer (`Season.tabsSeen`, tasca 1144).
   */
  private shown(k: Tab): boolean {
    // (la taula de canvi, només on n'hi ha)
    if (k === 'trade') return k === this.tab || this.ready(k);
    return k === this.tab || this.ready(k) || !!this.tp.tabsSeen?.includes(k);
  }

  /** Si la pestanya ja serveix. */
  private ready(k: Tab): boolean {
    const tp = this.tp, after2 = tp.done.includes('just-in-case');
    switch (k) {
      case 'modules':
        // (o, des que l'aigua compta, si l'estació en ven: tasca 1101)
        return tp.modules.length > 0 || tp.fleet.some((n) => n.modules.length > 0) || (tp.next > ECONOMY.storyFreeUntil && shopAt(this.station).length > 0);
      case 'trade':
        return tradeOpen(tp, this.station);
      case 'simulator':
        return after2 || Object.keys(tp.simPassed ?? {}).length > 0;
      case 'notebook':
      case 'log':
      case 'map':
        return after2;
      default:
        return true;
    }
  }

  /**
   * La pestanya següent que s'obrirà, que es veu bloquejada perquè faci ganes d'arribar-hi (tasca 1144): només una. El
   * Mapa surt alhora que el Quadern, el Diari i el Simulador, i és el que es mostra; després, els Mòduls.
   */
  private locked(): Tab | null {
    return (['map', 'modules'] as Tab[]).find((k) => !this.shown(k)) ?? null;
  }

  /** Les pestanyes que es veuen (i es poden obrir), en ordre: la bloquejada no hi és. */
  private shownTabs(): Tab[] {
    return TABS.map(([k]) => k).filter((k) => this.shown(k));
  }

  /** A la pestanya de les naus, fins a la que s'hi construeix (és a sota de les altres). */
  private toYard() {
    this.goTab('ships');
    document.querySelector('.hgshipcard.building')?.scrollIntoView({ block: 'center' });
  }

  /** Canvia de pestanya. */
  private goTab(k: Tab) {
    // (la bloquejada no fa res: el perquè ja surt en passar-hi per sobre)
    if (k === this.tab || !this.shown(k)) return;
    if (k === 'map') this.beforeMap = this.tab;
    this.tab = k;
    this.sel = null;
    this.armed = null;
    this.paintTry = null;
    this.deal = { give: {}, take: {} };
    this.render();
  }

  /**
   * Un botó que paga aigua: el primer clic només pregunta («Sí, paga…» / «No»), i el segon compra. Així no es gasta
   * reserva per un clic de més, ni dues vegades amb un doble clic (el botó del nivell següent surt al mateix lloc).
   */
  private buyButton(key: string, text: string, cost: number, doIt: () => void, disabled = false, yes = 'ui.hangar.confirm.yes'): HTMLElement[] {
    if (this.armed?.key !== key || disabled)
      return [button(text, () => {
        this.armed = { key, at: performance.now() };
        this.render();
      }, 'hgbtn go2', disabled)];
    const at = this.armed.at;
    return [
      button(t(yes, { cost: tones(cost, LANG) }), () => {
        if (performance.now() - at < 400) return;
        this.armed = null;
        doIt();
      }, 'hgbtn go2 sure'),
      button(t('ui.hangar.confirm.no'), () => {
        this.armed = null;
        this.render();
      }, 'hgbtn link'),
    ];
  }

  /**
   * El comandament, a l'hangar: LB i RB canvien de pestanya, Select obre (i tanca) el mapa, i B en surt. Mentre parla
   * la ràdio, els botons són de la conversa (vegeu `Conversations.pad`).
   */
  private pad() {
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p) continue;
      const now = p.buttons.map((b) => b.pressed);
      const prev = this.padPrev;
      const hit = (i: number) => now[i] && !prev[i];
      this.padPrev = now;
      if (this.converses?.active) {
        this.converses.pad(hit);
        break;
      }
      const tabs = this.shownTabs();
      const i = tabs.indexOf(this.tab);
      if (hit(4)) this.goTab(tabs[(i + tabs.length - 1) % tabs.length]!);
      if (hit(5)) this.goTab(tabs[(i + 1) % tabs.length]!);
      if (hit(8) && this.shown('map')) this.goTab(this.tab === 'map' ? this.beforeMap : 'map');
      if (hit(1) && this.tab === 'map') this.goTab(this.beforeMap);
      if (this.tab === 'map') this.padMarks(p, hit);
      break;
    }
  }

  openUp(station: string, tab: Tab = 'board', warning: string | null = null) {
    this.station = station;
    this.crowdKey = '-';
    this.crowdSide = 0;
    this.tab = tab;
    this.sel = null;
    this.armed = null;
    this.paintTry = null;
    this.view = '';
    this.warning = warning;
    this.isOpen = true;
    $('hangar').classList.remove('hidden');
    $('hgname').textContent = stationName(station);
    const est = STATIONS[station];
    const gone = est?.backgroundWithout && this.tp.fleet.some((n) => n.cls === est.backgroundWithout!.ship && n.at !== station);
    const file = gone ? est!.backgroundWithout!.file : est?.backgroundDry && this.host.dryMoon() ? est.backgroundDry : est?.background;
    const url = file ? BACKGROUNDS[`../../game/hangars/${file}`] : undefined;
    const background = $('hgbg');
    background.style.backgroundImage = url ? `url(${url})` : '';
    background.style.setProperty('--fx', `${est?.focus ?? 30}%`);
    // (només escriuen la profunditat: no es veuen, però el que de la nau queda al darrere no es pinta)
    // (les d'abans s'alliberen: si no, cada visita en deixa una còpia a la GPU)
    for (const o of this.painted.children) {
      const m = o as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.painted.clear();
    for (const [x, z, alt] of (url && est?.standing) || []) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, alt, 10), new THREE.MeshBasicMaterial({ colorWrite: false }));
      m.position.set(x, alt / 2, z);
      m.renderOrder = -1;
      this.painted.add(m);
    }
    this.render();
    this.last = performance.now();
    requestAnimationFrame(() => this.frame());
  }

  close() {
    this.converses?.stop();
    this.isOpen = false;
    this.post?.free();
    $('hangar').classList.add('hidden');
  }

  private save() {
    this.host.save();
    this.render();
  }

  /** Torna a pintar (p. ex. quan s'acaba una conversa de la ràdio). */
  refresh() {
    if (this.isOpen) this.render();
  }

  /** L'estació de l'hangar obert. */
  stationId(): string {
    return this.station;
  }

  // ─── Les accions ─────────────────────────────────────────────────────────────

  /** Pilota aquesta nau: la que tenies es queda aparcada aquí. */
  private pilot(n: OwnShip) {
    const act = activeShip(this.tp);
    if (act.id === n.id) return;
    act.at = this.station;
    n.at = null;
    this.tp.active = n.id;
    this.sel = null;
    this.host.equip();
    this.save();
  }

  /** Obre el diari (en tornar d'una missió de la història tornada a jugar). */
  toLog() {
    this.goTab('log');
  }

  /** Obre la pestanya del simulador amb aquesta nau triada (en tornar d'una prova). */
  toSimulator(cls: string) {
    this.trySim(cls);
  }

  /** Prova una nau de l'estació al simulador (sense llicència, només s'hi pot volar allà). */
  private trySim(cls: string) {
    this.goTab('simulator');
    this.simCls = cls;
    this.sel = { ship: null, shipCls: cls };
    this.render();
  }

  /** Les naus amb què pots anar al simulador aquí: la que pilotes, les teves aparcades i les de la flota de l'estació. */
  private simClasses(): string[] {
    const tp = this.tp;
    const out = [activeShip(tp).cls, ...tp.fleet.filter((n) => n.at === this.station).map((n) => n.cls), ...(STATIONS[this.station]?.ships.map((x) => x.ship) ?? [])];
    // (les de llicència tancada, ni al simulador)
    return [...new Set(out)].filter((c) => CLASSES[c] && (!licenseClosed(c, tp.done) || hasLicense(tp, c)));
  }

  /** L'estació et deixa una nau d'aquesta classe (i la pilotes). */
  private request(cls: string) {
    this.pilot(newShip(this.tp, cls, this.station));
  }

  private accept(m: Mission) {
    const r = shipFor(this.tp, m, this.station);
    if ('reason' in r) return;
    // (una de teva d'una altra estació: te la porten aquí)
    const from = r.ship && r.ship.at && r.ship.at !== this.station ? r.ship.at : null;
    if (r.ship) this.pilot(r.ship);
    else this.request(r.cls);
    this.tp.accepted = m.id;
    // (un encàrrec del tauler que paga el client, o la història: t'omplen el dipòsit; la història no es pot quedar
    // mai a mitges per falta d'aigua, tasca 1095)
    if (m.prepaid || m.type === 'story') fillFree(this.tp, activeShip(this.tp));
    // (l'estació t'hauria deixat (i donat) una nau seva, però ja en tens una d'aquesta classe: en acabar, una altra)
    // (els encàrrecs generats, no: n'hi ha sempre de nous, i seria una nau per encàrrec; ni la temporada 2, que les naus
    // hi arriben amb la història, tasca 1192)
    const gift = !m.generated && m.season !== 'toll' && !!r.ship && (STATIONS[this.station]?.ships ?? []).some((x) => !x.closed && !whyNot(x.ship, m.ship));
    this.tp.shipGift = gift ? m.id : null;
    this.host.accept(m, !r.ship);
    this.warning = from ? t('ui.hangar.acceptedBrought', { mission: missionName(m), ship: shipName(r.cls), from: fromStation(from) }) : t('ui.hangar.accepted', { mission: missionName(m) });
    this.save();
  }

  // ─── Pintar ──────────────────────────────────────────────────────────────────

  /** L'aigua de franc que t'han posat en arribar (homeTopUp), o null. */
  topUp: TopUp | null = null;

  /** El mèrit, l'aigua (el dipòsit de la nau i la reserva) i, si hi cap més aigua, el botó per omplir el dipòsit. */
  private renderAccount() {
    const tp = this.tp, n = activeShip(tp), box = $('hgaccount');
    const merit = el('div', 'merit', t('ui.hangar.account', { merit: tp.merit }));
    const water = el('div', 'water', `${t('ui.hangar.water.tank', { tank: tones(tankOf(tp, n), LANG), size: tones(capacity(tp, n), LANG), pct: percent(tankOf(tp, n) / capacity(tp, n)) })} · ${t('ui.hangar.water.reserve', { reserve: tones(waterOf(tp).reserve, LANG) })}`);
    water.title = t('ui.hangar.water.price', { price: priceAt(tp, this.station).toLocaleString(LANG) });
    box.replaceChildren(merit, water);
    // (l'aigua de franc de l'arribada: si no es diu, sembla que el dipòsit no quadra amb el que deia en vol)
    const up = this.topUp;
    if (up?.ship === n.id) box.append(el('div', 'note topup', t('ui.hangar.water.topUp', { had: tones(up.had, LANG), pct: percent(up.had / capacity(tp, n)), add: tones(up.add, LANG) })));
    // (la notorietat amb la Kessel, si en tens: a les barreres t'aturen)
    const noto = notorietyOf(tp);
    if (noto > 0) box.append(el('div', 'noto', t('ui.hangar.notoriety', { n: noto })));
    const q = fillQuote(tp, n, this.station);
    if (tankOf(tp, n) >= capacity(tp, n) - 0.05) box.append(el('div', 'note', t('ui.hangar.water.full')));
    else if (q.add <= 0) box.append(el('div', 'note', t('ui.hangar.water.cantPay')));
    else {
      const b = el('button', 'link fill', q.free ? t('ui.hangar.water.fillFree', { add: tones(q.add, LANG), free: tones(q.free, LANG) }) : t('ui.hangar.water.fill', { add: tones(q.add, LANG), cost: tones(q.cost, LANG) })) as HTMLButtonElement;
      b.type = 'button';
      b.addEventListener('click', () => {
        fill(tp, n, this.station);
        this.save();
      });
      box.append(b);
    }
    box.append(accountButton());
  }

  private render() {
    const tp = this.tp;
    this.renderAccount();
    const fresh = TABS.map(([k]) => k).filter((k) => this.ready(k) && !tp.tabsSeen?.includes(k));
    if (fresh.length) {
      tp.tabsSeen = [...(tp.tabsSeen ?? []), ...fresh];
      this.save();
    }
    const lock = this.locked();
    for (const b of $('hgtabs').children) {
      const k = (b as HTMLElement).dataset.k as Tab;
      const isLocked = k === lock;
      (b as HTMLElement).setAttribute('aria-selected', String(k === this.tab));
      (b as HTMLElement).classList.toggle('hidden', !this.shown(k) && !isLocked);
      (b as HTMLElement).classList.toggle('locked', isLocked);
      if (isLocked) {
        (b as HTMLElement).setAttribute('aria-disabled', 'true');
        (b as HTMLElement).title = t(`ui.hangar.tabsLocked.${k}`);
      } else {
        (b as HTMLElement).removeAttribute('aria-disabled');
        (b as HTMLElement).removeAttribute('title');
      }
    }
    const av = $('hgnotice');
    av.textContent = this.warning ?? '';
    av.classList.toggle('hidden', !this.warning);
    const leave = $('hgexit') as HTMLButtonElement;
    const waiting = !!this.converses?.blocking;
    leave.classList.toggle('waiting', waiting);
    leave.setAttribute('aria-disabled', String(waiting));
    leave.title = waiting ? t('ui.hangar.answerRadioFirst') : '';
    // (sense cap missió acceptada, no vas enlloc en concret: surts a volar)
    leave.textContent = tp.accepted ? t('ui.page.hangar.exit') : t('ui.hangar.exitFly');
    this.paintPeople();
    const box = $('hgpanel');
    // (es queda on era si només s'ha refet el que hi ha, p. ex. en provar una pintura o en dir «Sí, paga»; torna a dalt
    // si canvies de pestanya, de nau triada o d'estació; es llegeix abans de treure'n la fitxa, que l'escurçaria)
    const view = `${this.station}:${this.tab}:${this.sel?.ship?.id ?? ''}:${this.sel?.shipCls ?? ''}`;
    const top = view === this.view ? box.scrollTop : 0;
    this.view = view;
    // La fitxa de la nau, a dalt de les pestanyes de la nau; a les altres, no hi és (es veu la nau i prou).
    // (es treu del tauler abans de buidar-lo: si no, se'n va amb la resta i ja no es troba)
    const card = $('hgcard');
    box.after(card);
    box.replaceChildren();
    if (this.tab === 'ships' || this.tab === 'modules') box.append(card);
    else $('hgpanel').after(card);
    if (this.tab === 'ships') this.paintShips(box);
    else if (this.tab === 'modules') this.paintModules(box);
    else if (this.tab === 'trade') this.paintTrade(box);
    else if (this.tab === 'board') this.paintBoard(box);
    else if (this.tab === 'notebook')
      renderNotebook(box, tp, () => this.save(), (node) => {
        if (!this.converses?.active) this.converses?.begin([{ id: node, node, repeat: true }]);
      }, this.station);
    else if (this.tab === 'simulator') this.paintSimulator(box);
    else if (this.tab === 'map') this.paintMap(box);
    else renderLog(box, tp, (m) => this.host.replay(m), this.station);
    if (this.tab !== 'map') this.mapCv = null;
    box.classList.toggle('map', this.tab === 'map');
    box.scrollTop = top;
    this.paintShip();
  }

  /**
   * Les persones de l'hangar, en silueta a contrallum, a l'esquerra de la nau: les que tenen alguna cosa a veure amb
   * un objectiu del quadern (vegeu objectius.ts). Un clic, i parlen per la ràdio de l'estació.
   */
  private paintPeople() {
    const people = [...peopleAt(this.tp, this.station), ...this.vetDrops()];
    const key = people.map((p) => `${p.who}:${p.node}`).join(',');
    if (key === this.crowdKey) return;
    this.crowdKey = key;
    const box = $('hgpeople');
    box.replaceChildren();
    const keep = new Map(this.figures.map((x) => [x.p.who, x.fig]));
    this.crowd.clear();
    this.figures = people.slice(0, SPOTS.length).map((p, i) => {
      const fig = keep.get(p.who) ?? new Figure(p.who, p.color);
      const [x, z] = SPOTS[i]!;
      fig.group.position.set(x * (this.crowdSide || 1), 0, z);
      fig.group.scale.setScalar(HUMAN * fig.k);
      // (miren cap a la nau, una mica girades cap a tu)
      fig.group.rotation.y = Math.atan2(-x, -z) * 0.5 + 0.35;
      this.crowd.add(fig.group);
      const label = button('', () => this.talk(p), `hgperson${p.news ? ' news' : ''}`);
      label.style.setProperty('--rim', p.color);
      label.textContent = p.name;
      label.title = p.news ? `${t('ui.notebook.talk', { who: p.name })} · ${t('ui.notebook.news')}` : t('ui.notebook.talk', { who: p.name });
      box.append(label);
      return { p, fig, label };
    });
    // (s'han de tornar a col·locar, i al costat on es vegin: si no, una persona que acaba de canviar queda fora de la
    // vista, i el seu nom, enganxat a la vora, tasca 1103; vegeu `frame`)
    this.crowdSide = 0;
  }


  /** La Vet, si tens prou gotes: te les canvia per un pedaç a la nau que pilotes. */
  private vetDrops(): Person[] {
    if (dropsLeft(this.tp) < DROPS_PER_PATCH) return [];
    const c = character('vet')!;
    return [
      {
        who: 'vet',
        name: c.name,
        color: c.color,
        node: 'drops:vet',
        news: true,
        act: () => {
          this.tp.dropsSpent = (this.tp.dropsSpent ?? 0) + DROPS_PER_PATCH;
          const n = activeShip(this.tp);
          (n.patches ??= []).push(Math.floor(Math.random() * 2 ** 31));
          this.host.equip();
          return t('ui.notebook.patch', { n: DROPS_PER_PATCH, ship: shipClassName(n.cls) });
        },
      },
    ];
  }

  /** Parla amb una persona: diu la seva conversa i apunta el que canvia (al quadern). */
  private talk(p: Person) {
    if (this.converses?.active) return;
    const warning = p.act();
    this.converses?.begin([{ id: p.node, node: p.node, repeat: true }]);
    if (warning) this.warning = warning;
    this.save();
  }

  /** La pestanya Mapa: el mapa del sistema, que el joc dibuixa a cada fotograma (vegeu `frame`). */
  private paintMap(box: HTMLElement) {
    const cv = el('canvas', 'hgmap');
    cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', t('ui.hangar.map.aria'));
    box.append(cv);
    this.mapCv = cv;
    // Les fites: un clic al mapa en posa una (o treu la que hi ha a tocar); a sota, la llista, amb nom.
    const tp = this.tp;
    cv.addEventListener('click', (e) => this.toggleMarkAt(e.clientX, e.clientY));
    const list = el('div', 'hgmarks');
    list.append(
      el('h3', '', t('ui.hangar.marks.heading')),
      el('p', 'note', t(this.padUsed ? 'ui.hangar.marks.hintPad' : 'ui.hangar.marks.hint', { max: MAX_MARKS })),
    );
    for (const [i, m] of (tp.marks ?? []).entries()) {
      const row = el('div', `hgmark${tp.markGo === m.id ? ' active' : ''}${this.padUsed && i === this.markSel ? ' padsel' : ''}`);
      const name = el('input');
      name.value = m.name;
      name.maxLength = 30;
      name.setAttribute('aria-label', t('ui.hangar.marks.name'));
      name.addEventListener('change', () => {
        m.name = name.value.trim() || t('ui.hangar.marks.default', { n: m.id });
        this.save();
      });
      // (que les tecles de l'hangar, 1-7 i M, no hi facin res mentre escrius)
      name.addEventListener('keydown', (e) => e.stopPropagation());
      const going = tp.markGo === m.id;
      row.append(
        name,
        button(going ? t('ui.hangar.marks.going') : t('ui.hangar.marks.go'), () => {
          tp.markGo = going ? null : m.id;
          this.save();
          this.render();
        }, `hgbtn${going ? '' : ' go2'}`),
        button(t('ui.hangar.marks.remove'), () => this.removeMark(m.id)),
      );
      list.append(row);
    }
    box.append(list);
  }

  /** Les fites amb el comandament: la palanca esquerra mou el punt de mira; A posa o treu una fita on apunta; la creu
   *  (amunt i avall) tria una fila de la llista; X hi vas (o ho deixes); Y la treu. */
  private padMarks(p: Gamepad, hit: (i: number) => boolean) {
    const cv = this.mapCv;
    if (!cv) return;
    const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
    const lx = dead(p.axes[0] ?? 0), ly = dead(p.axes[1] ?? 0);
    const used = lx || ly || [0, 2, 3, 12, 13].some((i) => hit(i));
    if (used && !this.padUsed) {
      this.padUsed = true;
      this.render();
      return;
    }
    const w = cv.clientWidth, h = cv.clientHeight;
    const c = (this.padCursor ??= [w / 2, h / 2]);
    c[0] = Math.max(0, Math.min(w, c[0] + lx * 6));
    c[1] = Math.max(0, Math.min(h, c[1] + ly * 6));
    if (this.padUsed) setMapHover(cv, c);
    const marks = this.tp.marks ?? [];
    if (hit(0)) {
      const r = cv.getBoundingClientRect();
      this.toggleMarkAt(r.left + c[0], r.top + c[1]);
    }
    if (marks.length) {
      this.markSel = Math.min(this.markSel, marks.length - 1);
      if (hit(12) || hit(13)) {
        this.markSel = (this.markSel + (hit(13) ? 1 : marks.length - 1)) % marks.length;
        this.render();
      }
      const m = marks[this.markSel]!;
      if (hit(2)) {
        this.tp.markGo = this.tp.markGo === m.id ? null : m.id;
        this.save();
        this.render();
      }
      if (hit(3)) this.removeMark(m.id);
    }
  }

  /** Un clic (o A) al mapa, a `cx, cy` de la pantalla: treu la fita que hi ha a tocar o en posa una. */
  private toggleMarkAt(cx: number, cy: number) {
    const cv = this.mapCv;
    if (!cv) return;
    const tp = this.tp;
    const r = cv.getBoundingClientRect();
    const near = (tp.marks ?? []).find((m) => {
      const q = worldToMap(cv, m.x, m.z);
      return q && Math.hypot(q[0] - (cx - r.left), q[1] - (cy - r.top)) < 14;
    });
    if (near) return this.removeMark(near.id);
    const w = mapToWorld(cv, cx, cy);
    if (!w || (tp.marks?.length ?? 0) >= MAX_MARKS) return;
    const id = Math.max(0, ...(tp.marks ?? []).map((m) => m.id)) + 1;
    (tp.marks ??= []).push({ id, name: t('ui.hangar.marks.default', { n: id }), x: Math.round(w.x), z: Math.round(w.z) });
    this.markSel = tp.marks.length - 1;
    this.save();
    this.render();
  }

  /** El punt de mira del comandament, damunt del mapa (que el joc acaba de dibuixar). */
  private drawPadCursor(cv: HTMLCanvasElement) {
    if (!this.padUsed || !this.padCursor) return;
    const g = cv.getContext('2d');
    if (!g) return;
    const [x, y] = this.padCursor;
    g.strokeStyle = '#ffd166';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, 9, 0, Math.PI * 2);
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      g.moveTo(x + a * 5, y + b * 5);
      g.lineTo(x + a * 14, y + b * 14);
    }
    g.stroke();
  }

  private removeMark(id: number) {
    this.tp.marks = (this.tp.marks ?? []).filter((m) => m.id !== id);
    if (this.tp.markGo === id) this.tp.markGo = null;
    this.save();
    this.render();
  }

  /** La fitxa de la nau en gran (a l'esquerra). */
  private paintShip() {
    const act = activeShip(this.tp);
    const sel = this.sel ?? { ship: act, shipCls: act.cls };
    const c = CLASSES[sel.shipCls]!;
    const modules = sel.ship?.modules ?? [];
    $('hgshipname').textContent = shipClassName(sel.shipCls);
    $('hgshiprole').textContent =
      t('ui.hangar.ship.role', { role: t(`ships.${sel.shipCls}.role`), size: t(`ui.hangar.size.${c.size}`) }) +
      (sel.ship?.id === act.id
        ? t('ui.hangar.ship.piloting')
        : sel.ship
          ? t('ui.hangar.ship.where', { where: sel.ship.at === 'draga' ? t('ui.hangar.ship.seized') : stationName(sel.ship.at) })
          : t('ui.hangar.ship.fromStation'));
    $('hgshipdesc').textContent = t(`ships.${sel.shipCls}.desc`);
    const bars = $('hgbars');
    bars.replaceChildren();
    for (const [k, v] of statBars(sel.shipCls, modules)) {
      const row = el('div', 'hgbar');
      const i = el('i');
      i.style.width = `${Math.round(Math.min(1, v) * 100)}%`;
      const b = el('div', 'bar');
      b.append(i);
      row.append(el('span', '', k), b);
      bars.append(row);
    }
    const caps = $('hgcaps');
    caps.replaceChildren();
    for (const k of c.abilities) {
      const s = el('span', 'cap', ABILITY[k]);
      s.title = ABILITY_DESC[k];
      caps.append(s);
    }
    if (!c.abilities.length) caps.append(el('span', 'cap buit', t('ui.hangar.ship.onlyFly')));
    const rn = $('hgslots');
    rn.replaceChildren();
    for (let k = 0; k < c.slots; k++) {
      const m = modules[k];
      rn.append(el('span', `slot${m ? ' full' : ''}`, m ? t(`modules.${m}`) : t('ui.hangar.ship.emptySlot')));
    }
    const patches = sel.ship?.patches ?? [];
    // (la càrrega es veu si l'has de portar: la nau que pilotes, amb una missió acceptada que descarrega, tasca 1106)
    const acc = sel.ship?.id === act.id ? MISSIONS.find((m) => m.id === this.tp.accepted) : undefined;
    const cargo = !!acc && hasCargo(acc.phases);
    // (una nau avariada que encara no és teva, el Trencalòs: es veu com és, sense plaques ni vidre)
    const wreck = !sel.ship && isWreck(sel.shipCls, this.tp.done) && !hasLicense(this.tp, sel.shipCls);
    // (la pintura que s'està provant es veu a la nau que pilotes abans de pagar-la)
    const tried = sel.ship && this.paintTry?.ship === sel.ship.id ? this.paintTry.paint : undefined;
    const paint = tried !== undefined ? (tried === PAINTS[0]![0] ? undefined : tried) : sel.ship?.paint;
    const key = `${c.model}:${modules.join(',')}:${patches.join(',')}:${cargo}:${paint ?? ''}:${wreck}`;
    if (key !== this.modelKey) {
      this.modelKey = key;
      if (this.model) this.support.remove(this.model);
      const sm = shipModel(c.model, c.scale, c.flame, modules, patches, paint ? paintColor({ paint }) : undefined, c.paintMat);
      if (wreck) wreckLook(sm);
      const m = sm.group;
      showCargo(m, cargo);
      // Que hi càpiga: el mida de la nau a 1 (i la plataforma una mica més gran).
      const bb = new THREE.Box3().setFromObject(m);
      const sz = bb.getSize(new THREE.Vector3());
      const k = 1.6 / Math.max(sz.x, sz.z);
      m.scale.multiplyScalar(k);
      m.position.y = -bb.min.y * k + 0.02;
      // (centrada a l'eix de gir: si no, una nau llarga escombra més enllà i travessa les persones del costat)
      const c0 = bb.getCenter(new THREE.Vector3());
      m.position.x = -c0.x * k;
      m.position.z = -c0.z * k;
      // (l'ombra, una mica més gran que la planta de la nau; el cercle té radi 1 i està girat: y local = z)
      this.shadow.scale.set(Math.max(0.5, sz.x * k * 0.62), Math.max(0.4, sz.z * k * 0.62), 1);
      this.model = m;
      this.support.add(m);
      this.support.scale.setScalar(1);
    }
  }

  private shipCard(n: OwnShip | null, shipCls: string, sub: string, actions: HTMLElement[], cls = ''): HTMLElement {
    const c = el('article', `hgshipcard ${cls}`);
    const actual = this.sel ? this.sel.ship?.id === n?.id && this.sel.shipCls === shipCls : n?.id === this.tp.active;
    if (actual) c.classList.add('sel');
    const txt = el('div');
    txt.append(el('h3', '', shipClassName(shipCls)), el('p', '', t('ui.hangar.ship.sub', { role: t(`ships.${shipCls}.role`), sub })));
    if (n?.modules.length) txt.append(el('p', 'modules', n.modules.map((m) => t(`modules.${m}`)).join(' · ')));
    c.append(txt);
    if (actions.length) {
      const a = el('div', 'hgactions');
      a.append(...actions);
      c.append(a);
    }
    c.tabIndex = 0;
    const choice = () => {
      this.sel = { ship: n, shipCls };
      this.render();
    };
    c.addEventListener('click', choice);
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') choice();
    });
    return c;
  }

  private paintShips(box: HTMLElement) {
    const tp = this.tp, act = activeShip(tp);
    const acc = MISSIONS.find((m) => m.id === tp.accepted);
    // (una nau teva que, a la missió que has acceptat, la porta algú altre: que se sàpiga; tasca 1205)
    const taken = (cls: string) => {
      const x = acc && borrowedBy(acc, cls);
      return acc && x ? t('ui.hangar.ships.borrowed', { who: character(x)?.name ?? x, mission: t(missionKey(acc.id, 'title')) }) : '';
    };
    const abilityWarning = (cls: string) => taken(cls) || (acc && whyNot(cls, acc.ship) ? t('ui.hangar.ships.notForMission', { mission: t(missionKey(acc.id, 'title')) }) : '');
    box.append(el('h4', '', t('ui.hangar.ships.piloting')));
    box.append(this.shipCard(act, act.cls, t('ui.hangar.ships.withYou', { warning: abilityWarning(act.cls) }), []));
    this.paintUpgrades(box, act);
    this.paintPaint(box, act);
    const here = tp.fleet.filter((n) => n.at === this.station);
    if (here.length) {
      box.append(el('h4', '', t('ui.hangar.ships.parkedHere')));
      for (const n of here) box.append(this.shipCard(n, n.cls, t('ui.hangar.ships.parked', { warning: abilityWarning(n.cls) }), [button(t('ui.hangar.ships.pilotIt'), () => this.pilot(n))]));
    }
    const lend = stationShips(tp, this.station);
    if (lend.length) {
      box.append(el('h4', '', t('ui.hangar.ships.lent')));
      const sim = !STATIONS[this.station]?.surface;
      for (const x of lend) {
        const b = x.lock
          ? sim && !licenseClosed(x.cls, tp.done)
            ? button(t('ui.hangar.ships.trySim'), () => this.trySim(x.cls))
            : button(t('ui.hangar.ships.notYet'), () => {}, 'hgbtn', true)
          : button(t('ui.hangar.ships.takeIt'), () => this.request(x.cls));
        box.append(this.shipCard(null, x.cls, x.lock ?? t('ui.hangar.ships.free', { warning: abilityWarning(x.cls) }), [b], x.lock ? 'locked' : ''));
      }
    }
    // La drassana (temporada 2): les naus que es construeixen aquí, amb els materials que falten.
    for (const cls of buildsAt(tp, this.station)) {
      box.append(el('h4', '', t('ui.hangar.build.heading')));
      const need = COMERC.builds[cls]!.needs, have = builtOf(tp, cls), missing = buildMissing(tp, cls);
      const list = Object.keys(need).map((m) => t('ui.hangar.build.item', { n: have[m] ?? 0, of: need[m]!, material: t(`ui.hangar.trade.materials.${m}`) })).join(' · ');
      const can = Object.keys(missing).some((m) => (act.cargo?.[m] ?? 0) > 0);
      const b = button(t('ui.hangar.build.deliver'), () => {
        const r = deliverBuild(tp, cls, act);
        this.warning = r.done ? t('ui.hangar.build.done', { ship: shipClassName(cls) }) : t('ui.hangar.build.given', { n: r.given });
        this.save();
        if (r.done) this.host.talk();
      }, 'hgbtn', !can);
      box.append(this.shipCard(null, cls, t('ui.hangar.build.text', { list, hint: can ? '' : t('ui.hangar.build.bring') }), [b], 'building'));
    }
    const far = tp.fleet.filter((n) => n.id !== act.id && n.at !== this.station);
    if (far.length) {
      box.append(el('h4', '', t('ui.hangar.ships.elsewhere')));
      for (const n of far) {
        const seized = n.at === 'draga';
        box.append(this.shipCard(n, n.cls, seized ? t('ui.hangar.ships.seized') : n.at === ADRIFT ? t('ui.hangar.ships.adrift') : stationName(n.at), [], seized ? 'seized' : 'away'));
      }
    }
  }

  /**
   * Les millores de la nau que pilotes (aigua.ts): es paguen amb aigua de la reserva, i el mèrit és la porta. Sense
   * prou mèrit o prou reserva, el botó no es pot prémer i diu què falta (mai no es deu res).
   */
  private paintUpgrades(box: HTMLElement, ship: OwnShip) {
    const tp = this.tp;
    box.append(el('h4', '', t('ui.hangar.upgrades.heading')));
    for (const u of UPGRADES) {
      const n = nextUpgrade(tp, ship, u);
      const c = el('article', `hgmission ${n ? 'available' : 'done'}`);
      const cap = el('div', 'hgmcap');
      cap.append(el('span', 'tag job', t('ui.hangar.upgrades.level', { n: upgradeLevel(tp, ship, u), max: n?.max ?? upgradeLevel(tp, ship, u) })));
      c.append(cap, el('h3', '', t(`ui.hangar.upgrades.${u}.name`)), el('p', '', t(`ui.hangar.upgrades.${u}.what`)));
      if (n) {
        const short = tp.merit < n.merit ? t('ui.hangar.upgrades.needMerit', { n: n.merit }) : waterOf(tp).reserve < n.cost ? t('ui.hangar.upgrades.cantPay') : '';
        const b = this.buyButton(
          `upgrade:${ship.id}:${u}:${n.cost}`,
          t('ui.hangar.upgrades.buy', { step: Math.round(n.step * 100), cost: tones(n.cost, LANG) }),
          n.cost,
          () => {
            if (!buyUpgrade(tp, ship, u)) return;
            this.save();
            this.render();
          },
          !!short,
        );
        const a = el('div', 'hgactions');
        a.append(...b);
        c.append(a);
        if (short) c.append(el('p', 'note', short));
      } else c.append(el('p', 'note', t('ui.hangar.upgrades.maxed')));
      box.append(c);
    }
  }

  /** Donar aigua a l'estació: no et fa ric, però el lloc ho nota (més barata, i algú t'ho diu). Tasca 1101. */
  private donateCard(): HTMLElement {
    const tp = this.tp, st = this.station, d = ECONOMY.donate[st]!;
    const level = donationLevel(tp, st), next = d.levels[level];
    const c = el('article', `hgmission ${next === undefined ? 'done' : 'available'}`);
    const cap = el('div', 'hgmcap');
    cap.append(el('span', 'tag job', t('ui.hangar.donate.tag', { n: level, max: d.levels.length })));
    c.append(cap, el('h3', '', t('ui.hangar.donate.title', { to: toStation(st) })), el('p', '', t(`ui.hangar.donate.what.${st}`)));
    const given = tones(donatedAt(tp, st), LANG);
    c.append(el('p', 'note', next === undefined ? t('ui.hangar.donate.full', { given }) : t('ui.hangar.donate.progress', { given, next: tones(next, LANG) })));
    if (next !== undefined) {
      const a = el('div', 'hgactions');
      // (també demana el «sí»: l'aigua donada no torna)
      const give = Math.min(d.step, waterOf(tp).reserve);
      a.append(
        ...this.buyButton(`donate:${st}:${donatedAt(tp, st)}`, t('ui.hangar.donate.give', { step: tones(d.step, LANG) }), give, () => {
          const r = donate(tp, st);
          if (!r.given) return;
          this.warning = t('ui.hangar.donate.given', { given: tones(r.given, LANG), to: toStation(st) });
          this.save();
          this.render();
          // (a cada nivell, algú de l'estació t'ho diu: game/conversations.json, `donate-<estació>-<nivell>`)
          if (r.level) this.converses?.begin([{ id: `donate-${st}-${r.level}`, node: `donate-${st}-${r.level}`, repeat: true }]);
        }, waterOf(tp).reserve <= 0, 'ui.hangar.confirm.give'),
      );
      c.append(a);
    }
    return c;
  }

  /** La pintura de la nau que pilotes: les franges, del color que vulguis. Tasca 1101. */
  private paintPaint(box: HTMLElement, ship: OwnShip) {
    const tp = this.tp;
    box.append(el('h4', '', t('ui.hangar.paint.heading')));
    const c = el('article', 'hgmission available');
    c.append(el('p', '', t('ui.hangar.paint.what', { cost: tones(ECONOMY.paint.cost, LANG) })));
    const row = el('div', 'hgpaints');
    const now = ship.paint ?? PAINTS[0]![0];
    // (clicar un color només el prova a la nau de l'hangar: es paga amb el botó de sota)
    const tried = this.paintTry?.ship === ship.id ? this.paintTry.paint : null;
    PAINTS.forEach(([k, color]) => {
      const b = button('', () => {
        this.paintTry = k === now ? null : { ship: ship.id, paint: k };
        this.render();
      }, `hgpaint${k === now ? ' cur' : ''}${k === tried ? ' try' : ''}`);
      b.style.setProperty('--paint', color);
      b.title = b.ariaLabel = t(`ui.hangar.paint.names.${k}`);
      row.append(b);
    });
    c.append(row, el('p', 'note', t('ui.hangar.paint.current', { name: t(`ui.hangar.paint.names.${now}`) })));
    if (tried) {
      const free = tried === PAINTS[0]![0];
      const poor = !free && waterOf(tp).reserve < ECONOMY.paint.cost;
      c.append(el('p', '', t('ui.hangar.paint.trying', { name: t(`ui.hangar.paint.names.${tried}`) })));
      const a = el('div', 'hgactions');
      a.append(
        button(free ? t('ui.hangar.paint.applyFree') : t('ui.hangar.paint.apply', { cost: tones(ECONOMY.paint.cost, LANG) }), () => {
          if (!buyPaint(tp, ship, tried)) return;
          this.paintTry = null;
          this.host.equip();
          this.save();
        }, 'hgbtn go2', poor),
        button(t('ui.hangar.paint.keep'), () => {
          this.paintTry = null;
          this.render();
        }, 'hgbtn link'),
      );
      c.append(a);
      if (poor) c.append(el('p', 'note', t('ui.hangar.upgrades.cantPay')));
    }
    box.append(c);
  }

  /**
   * La taula de canvi (temporada 2): el que porta la nau que pilotes a la bodega, per el que té l'estació. Es va fent
   * el tracte (− i +, a cada material) i es veu què val; la diferència la paga la reserva, o hi va. Vegeu comerc.ts.
   */
  private paintTrade(box: HTMLElement) {
    const tp = this.tp, st = this.station, ship = activeShip(tp), d = this.deal;
    const hold = holdOf(ship), cargo = ship.cargo ?? {};
    const n = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
    const after = boxes(ship) - n(d.give) + n(d.take);
    box.append(el('p', 'hgintro', t('ui.hangar.trade.intro', { station: stationName(st) })));
    box.append(el('p', 'note', hold ? t('ui.hangar.trade.hold', { n: after, max: hold, ship: shipClassName(ship.cls) }) : t('ui.hangar.trade.noHold', { ship: shipClassName(ship.cls) })));
    const stock = marketOf(tp, st);
    const ids = MATERIALS.filter((id) => (cargo[id] ?? 0) > 0 || bidOf(tp, st, id) !== null);
    const list = el('div', 'hgtrade');
    for (const id of ids) {
      const g = d.give[id] ?? 0, k = d.take[id] ?? 0, have = cargo[id] ?? 0;
      const row = el('div', 'hgtraderow');
      const name = el('div', 'mat');
      const dot = el('span', 'dot');
      dot.style.background = COMERC.colors[id] ?? '#ccc';
      name.append(dot, el('b', '', t(`ui.hangar.trade.materials.${id}`)));
      const bid = bidOf(tp, st, id, g), ask = askOf(tp, st, id, k);
      const s = stock[id];
      name.append(el('span', 'note', makes(st, id) ? t('ui.hangar.trade.makes') : s === undefined ? t('ui.hangar.trade.notWanted') : t('ui.hangar.trade.stock', { n: Math.floor(s) })));
      // Dones: el que portes (i et paguen per la caixa següent).
      const give = el('div', 'side');
      give.append(
        button('−', () => { d.give[id] = g - 1; this.render(); }, 'hgbtn small', g <= 0),
        el('span', 'n', t('ui.hangar.trade.give', { n: g, have })),
        button('+', () => { d.give[id] = g + 1; this.render(); }, 'hgbtn small', g >= have || bid === null),
        el('span', 'note', bid === null ? '' : t('ui.hangar.trade.bid', { v: tones(bid, LANG) })),
      );
      // Prens: el que té l'estació (i et costa la caixa següent).
      const take = el('div', 'side');
      take.append(
        button('−', () => { d.take[id] = k - 1; this.render(); }, 'hgbtn small', k <= 0),
        el('span', 'n', t('ui.hangar.trade.take', { n: k })),
        button('+', () => { d.take[id] = k + 1; this.render(); }, 'hgbtn small', ask === null || after >= hold),
        el('span', 'note', ask === null ? '' : t('ui.hangar.trade.ask', { v: tones(ask, LANG) })),
      );
      row.append(name, give, take);
      list.append(row);
    }
    box.append(list);
    const v = valueOf(tp, st, d), why = dealProblem(tp, st, ship, d);
    const c = el('article', 'hgmission available');
    c.append(el('p', '', t('ui.hangar.trade.sum', { give: tones(v.give, LANG), take: tones(v.take, LANG) })));
    c.append(el('p', `hgbalance ${v.balance >= 0 ? 'earn' : 'pay'}`, v.balance >= 0 ? t('ui.hangar.trade.earn', { v: tones(v.balance, LANG) }) : t('ui.hangar.trade.pay', { v: tones(-v.balance, LANG) })));
    const a = el('div', 'hgactions');
    a.append(
      button(t('ui.hangar.trade.do'), () => {
        if (!trade(tp, st, ship, d)) return;
        this.warning = t('ui.hangar.trade.done', { station: stationName(st) });
        this.deal = { give: {}, take: {} };
        this.save();
        this.render();
      }, 'hgbtn go2', !!why),
      button(t('ui.hangar.trade.clear'), () => { this.deal = { give: {}, take: {} }; this.render(); }, 'hgbtn link', !n(d.give) && !n(d.take)),
    );
    c.append(a);
    if (why && why !== 'empty') c.append(el('p', 'note', t(`ui.hangar.trade.problem.${why}`)));
    box.append(c);
  }

  private paintModules(box: HTMLElement) {
    const tp = this.tp, act = activeShip(tp), c = CLASSES[act.cls]!;
    box.append(el('h4', '', t('ui.hangar.modules.heading', { ship: shipName(act.cls).replace(/^la /, 'A la ').replace(/^el /, 'Al ').replace(/^l'/, 'A l\''), n: act.modules.length, slots: c.slots })));
    const g = el('div', 'hglist');
    if (!act.modules.length) g.append(el('p', 'empty', t('ui.hangar.modules.none')));
    act.modules.forEach((m, i) => {
      const card = el('article', 'hgmodule');
      card.append(el('h3', '', t(`modules.${m}`)), el('p', '', moduleEffect(MODULES[m], act.cls)));
      const a = el('div', 'hgactions');
      a.append(button(t('ui.hangar.modules.remove'), () => {
        act.modules.splice(i, 1);
        tp.modules.push(m);
        this.host.equip();
        this.save();
      }));
      card.append(a);
      g.append(card);
    });
    box.append(g);
    box.append(el('h4', '', t('ui.hangar.modules.inventory')));
    const inv = el('div', 'hglist');
    if (!tp.modules.length) inv.append(el('p', 'empty', t('ui.hangar.modules.emptyInventory')));
    tp.modules.forEach((m, i) => {
      const card = el('article', 'hgmodule');
      card.append(el('h3', '', t(`modules.${m}`)), el('p', '', moduleEffect(MODULES[m], act.cls)));
      const full = act.modules.length >= c.slots, repeated = act.modules.includes(m);
      const a = el('div', 'hgactions');
      a.append(button(full ? t('ui.hangar.modules.noRoom') : repeated ? t('ui.hangar.modules.alreadyHas') : t('ui.hangar.modules.fit'), () => {
        tp.modules.splice(i, 1);
        act.modules.push(m);
        this.host.equip();
        this.save();
      }, 'hgbtn', full || repeated));
      card.append(a);
      inv.append(card);
    });
    box.append(inv);
    // La botiga de l'estació: mòduls que es compren amb aigua (tasca 1101).
    const shop = shopAt(this.station);
    if (!shop.length) return;
    box.append(el('h4', '', t('ui.hangar.shop.heading', { station: stationName(this.station) })));
    const sg = el('div', 'hglist');
    const owned = [...tp.modules, ...tp.fleet.flatMap((n) => n.modules)];
    for (const it of shop) {
      const card = el('article', 'hgmodule');
      card.append(el('h3', '', t(`modules.${it.module}`)), el('p', '', moduleEffect(MODULES[it.module], act.cls)));
      const have = owned.filter((x) => x === it.module).length;
      if (have) card.append(el('p', 'note', t('ui.hangar.shop.have', { n: have })));
      const poor = waterOf(tp).reserve < it.cost;
      const a = el('div', 'hgactions');
      a.append(...this.buyButton(`module:${this.station}:${it.module}`, t('ui.hangar.shop.buy', { cost: tones(it.cost, LANG) }), it.cost, () => {
        if (!buyModule(tp, this.station, it.module)) return;
        this.warning = t('ui.hangar.shop.bought', { module: t(`modules.${it.module}`) });
        this.save();
        this.render();
      }, poor));
      card.append(a);
      if (poor) card.append(el('p', 'note', t('ui.hangar.upgrades.cantPay')));
      sg.append(card);
    }
    box.append(sg);
  }

  private paintBoard(box: HTMLElement) {
    const tp = this.tp;
    const acc = MISSIONS.find((m) => m.id === tp.accepted);
    if (acc) {
      box.append(el('h4', '', t('ui.hangar.board.accepted')));
      box.append(missionCard(tp, acc, { actions: [button(t('ui.hangar.board.drop'), () => {
        tp.accepted = null;
        returnLent(tp);
        this.host.lend();
        this.warning = null;
        this.save();
      }, 'hgbtn link')] }));
    }
    const here = MISSIONS.filter((m) => m.station === this.station && m.id !== tp.accepted);
    // (la de la història, la primera: abans dels encàrrecs)
    const avail = here.filter((m) => missionStatus(tp, m).state === 'available').sort((a, b) => Number(isJob(a)) - Number(isJob(b)));
    const story = this.storyElsewhere();
    if (story) box.append(story);
    box.append(el('h4', '', t('ui.hangar.board.heading', { station: fromStation(this.station) })));
    if (!avail.length) box.append(el('p', 'empty', t('ui.hangar.board.nothing')));
    for (const m of avail) {
      const r = shipFor(tp, m, this.station);
      let b: HTMLButtonElement;
      // (la nau l'has de construir tu, aquí, i encara no és acabada: què hi falta, i on es fa; tasca 1193)
      const building = 'reason' in r ? m.ship.classes?.find((c) => buildsAt(tp, this.station).includes(c)) : undefined;
      if (building) {
        const missing = Object.entries(buildMissing(tp, building)).map(([k, n]) => t('ui.hangar.build.missing', { n, material: t(`ui.hangar.trade.materials.${k}`) })).join(' · ');
        const card = missionCard(tp, m, { station: this.station, actions: [button(t('ui.hangar.build.toShips'), () => this.toYard(), 'hgbtn go2')] });
        card.append(el('p', 'note', t('ui.hangar.build.notYet', { ship: shipClassName(building), list: missing })));
        box.append(card);
        continue;
      }
      if ('reason' in r) {
        const lic = r.license;
        b = lic ? button(t('ui.hangar.board.toSimulator'), () => this.trySim(lic.cls), 'hgbtn go2') : button(t('ui.hangar.board.cannot'), () => {}, 'hgbtn', true);
        const where = r.at.length ? t('ui.hangar.board.reasonWhere', { reason: r.reason, stations: r.at.map(toStation).join(t('ui.hangar.board.and')) }) : t('ui.hangar.board.reason', { reason: r.reason });
        const note = el('p', 'note', lic ? t('ui.hangar.board.needLicense', { ship: ofShip(lic.cls), have: lic.have, need: lic.need }) + (r.at.length ? ' ' + t('ui.hangar.board.orWhere', { stations: r.at.map(toStation).join(t('ui.hangar.board.and')) }) : '') : where);
        const card = missionCard(tp, m, { station: this.station, actions: [b] });
        card.append(note);
        box.append(card);
        continue;
      }
      const act = activeShip(tp);
      const change = r.ship?.id !== act.id;
      const half = actOf(tp, m);
      b = button(
        half ? t('ui.hangar.board.continue', { act: actName(m, half) }) : change ? t('ui.hangar.board.acceptWith', { ship: shipName(r.cls) }) : t('ui.hangar.board.accept'),
        () => this.accept(m),
        'hgbtn go2',
        !!acc,
      );
      if (acc) b.title = t('ui.hangar.board.alreadyAccepted');
      box.append(missionCard(tp, m, { station: this.station, actions: [b] }));
    }
    // (les de la història que encara no toquen no ensenyen el títol, que explicaria què passarà: només quantes; tasca 1198)
    const locked = here.filter((m) => missionStatus(tp, m).state === 'locked');
    const notYet = locked.filter(isJob), later = locked.length - notYet.length;
    if (locked.length) {
      box.append(el('h4', '', t('ui.hangar.board.notYet')));
      if (later) box.append(el('p', 'hgmore', t(later === 1 ? 'ui.hangar.board.storyOne' : 'ui.hangar.board.storyMore', { n: later })));
      const g = el('div', 'hglist');
      for (const m of notYet) g.append(missionCard(tp, m, { station: this.station, compact: true }));
      if (notYet.length) box.append(g);
    }
    // (donar aigua a l'estació, on es pot: tasca 1101)
    if (ECONOMY.donate[this.station]) box.append(this.donateCard());
    const done = here.filter((m) => missionStatus(tp, m).state === 'done');
    if (done.length) {
      box.append(el('h4', '', t('ui.hangar.board.done')));
      const g = el('div', 'hglist');
      for (const m of done) g.append(missionCard(tp, m, { station: this.station, compact: true }));
      box.append(g);
    }
    // Els que ja no es poden fer (els va tancar una missió de la història), al final i a part.
    const lost = here.filter((m) => missionStatus(tp, m).state === 'lost');
    if (lost.length) {
      box.append(el('h4', '', t('ui.hangar.board.lost')));
      const g = el('div', 'hglist');
      for (const m of lost) g.append(missionCard(tp, m, { station: this.station, compact: true }));
      box.append(g);
    }
  }

  /**
   * La història continua en una altra estació: diu on, i prou (hi has d'anar tu, volant). Null si és al tauler d'aquí, si
   * ja l'has acceptada o si encara no toca.
   */
  private storyElsewhere(): HTMLElement | null {
    const tp = this.tp, m = nextStory(tp);
    if (!m?.station || m.station === this.station || m.id === tp.accepted || missionStatus(tp, m).state !== 'available') return null;
    const c = el('article', 'hgmission hgstory');
    const cap = el('div', 'hgmcap');
    cap.append(el('span', 'tag story', t('ui.hangar.card.story', { number: storyNumber(m) })));
    c.append(cap, el('h3', '', t(missionKey(m.id, 'title'))), el('p', '', t('ui.hangar.board.storyAt', { station: fromStation(m.station) })));
    return c;
  }

  private paintSimulator(box: HTMLElement) {
    const tp = this.tp, act = activeShip(tp);
    // (als llocs de la superfície no n'hi ha: el simulador surt a l'espai, a la plataforma de l'estació)
    if (STATIONS[this.station]?.surface) {
      box.append(el('p', 'intro', t('ui.hangar.sim.none')));
      return;
    }
    box.append(el('p', 'intro', t('ui.hangar.sim.intro')));
    // Amb quina nau: qualsevol de l'estació, encara que no en tinguis la llicència (les hores te la donen).
    const classes = this.simClasses();
    const cls = this.simCls && classes.includes(this.simCls) ? this.simCls : act.cls;
    const tria = el('div', 'hgsimships');
    tria.append(el('span', '', t('ui.hangar.sim.withShip')));
    for (const c of classes) {
      const b = button(shipClassName(c), () => {
        this.simCls = c;
        this.sel = { ship: c === act.cls ? act : null, shipCls: c };
        this.render();
      }, `hgbtn${c === cls ? ' go2' : ''}`);
      b.setAttribute('aria-pressed', String(c === cls));
      tria.append(b);
    }
    box.append(tria);
    const needs = licenseSims(cls), fetes = licenseDone(tp, cls);
    if (needs.length)
      box.append(el('p', 'note', hasLicense(tp, cls)
        ? t('ui.hangar.sim.licensed', { ship: shipClassName(cls) })
        : t('ui.hangar.sim.license', { ship: shipName(cls), sims: licenseList(cls), have: fetes.length, need: needs.length })));
    const g = el('div', 'hglist');
    for (const m of SIMS) {
      const s = m.simulator!;
      // La medalla gran és la de la nau triada (per a la llicència, la que compta); la millor de totes, a sota.
      const done = tp.simulator?.[m.id];
      const mine = tp.simByShip?.[cls]?.[m.id];
      // (d'una partida d'abans: només se sap si la llicència la té feta, amb plata o or)
      const passedOld = !mine && fetes.includes(m.id);
      const c = el('article', `hgmission hgsim${mine?.medal ? ` ${mine.medal}` : ''}`);
      const cap = el('div', 'hgmcap');
      cap.append(el('span', 'tag sim', t('ui.hangar.sim.tag', { number: m.number })));
      // (sense provar, res: la nau ja és la marcada a dalt)
      if (mine || passedOld)
        cap.append(el('span', `medal ${mine?.medal ?? 'none'}`, mine?.medal ? MEDAL_NAME[mine.medal] : mine ? t('ui.hangar.sim.noMedal') : t('ui.hangar.sim.passed')));
      c.append(cap, el('h3', '', t(missionKey(m.id, 'title'))), el('p', '', t(missionKey(m.id, 'summary'))));
      const dl = el('dl');
      dl.append(el('dt', '', t('ui.hangar.sim.medals')), el('dd', '', t(s.survival ? 'ui.hangar.sim.medalSurvive' : 'ui.hangar.sim.medalTimes', { gold: mmss(s.gold), silver: mmss(s.silver), bronze: mmss(s.bronze) })));
      if (mine) dl.append(el('dt', '', t('ui.hangar.sim.withShipBest', { ship: shipClassName(cls) })), el('dd', '', mmss(mine.time)));
      if (done && (!mine || done.time !== mine.time))
        dl.append(el('dt', '', t('ui.hangar.sim.best')), el('dd', '', [mmss(done.time), done.medal ? MEDAL_NAME[done.medal] : '', done.cls && done.cls !== cls ? t('ui.hangar.sim.withShipShort', { ship: shipName(done.cls) }) : ''].filter(Boolean).join(' · ')));
      if (needs.includes(m.id) && !hasLicense(tp, cls))
        dl.append(el('dt', '', t('ui.hangar.sim.forLicense')), el('dd', '', t(fetes.includes(m.id) ? 'ui.hangar.sim.licenseDone' : 'ui.hangar.sim.licenseTodo', { ship: shipName(cls) })));
      if (s.merit) dl.append(el('dt', '', t('ui.hangar.sim.goldGives')), el('dd', '', done?.medal === 'gold' ? t('ui.hangar.sim.meritOwned', { n: s.merit }) : t('ui.hangar.sim.merit', { n: s.merit })));
      c.append(dl);
      const reason = whyNot(cls, m.ship);
      const b = button(reason ? t('ui.hangar.sim.cannot') : mine ? t('ui.hangar.sim.again') : t('ui.hangar.sim.try'), () => this.host.simulate(m, cls), 'hgbtn go2', !!reason);
      const a = el('div', 'hgactions');
      a.append(b);
      c.append(a);
      if (reason) c.append(el('p', 'note', t('ui.hangar.sim.changeShip', { reason })));
      g.append(c);
    }
    box.append(g);
  }

  // ─── La nau en 3D ────────────────────────────────────────────────────────────

  /**
   * La nau, damunt de la plataforma del fons: on cau la plataforma a la pantalla (el fons fa `cover`, amb el focus de
   * l'estació), i la càmera s'allunya perquè la nau en faci més o menys la meitat. Sense fons, al mig de baix.
   */
  private fits(cv: HTMLCanvasElement, w: number, h: number) {
    const est = STATIONS[this.station];
    const pl = est?.background ? est.pad : undefined;
    let tx = w / 2, ty = h * 0.62, ample = w * 0.6;
    if (pl) {
      const background = $('hgbg').getBoundingClientRect(), r = cv.getBoundingClientRect();
      const IW = 1920, IH = 1080, k = Math.max(background.width / IW, background.height / IH);
      const fx = (est!.focus ?? 30) / 100;
      const x0 = background.left + (background.width - IW * k) * fx, y0 = background.top + (background.height - IH * k) / 2;
      tx = x0 + pl[0] * IW * k - r.left;
      ty = y0 + pl[1] * IH * k - r.top;
      ample = pl[2] * IW * k * 0.55;
    }
    // (la nau fa 1,6 unitats d'ample; la distància perquè ocupi `ample` píxels)
    const d = THREE.MathUtils.clamp((1.5 * h) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * ample), 2, 12);
    this.camera.position.set(0, 1.05, 3.4).setLength(d);
    this.camera.lookAt(0, 0.1, 0);
    this.camera.setViewOffset(w, h, w / 2 - tx, h / 2 - ty, w, h);
  }

  private frame() {
    if (!this.isOpen) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.pad();
    if (this.mapCv) {
      this.host.drawMap(this.mapCv, now / 1000);
      this.drawPadCursor(this.mapCv);
    }
    const cv = $('hgcv') as HTMLCanvasElement;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      this.post = new PostProces(this.renderer, true);
    }
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h) {
      if (cv.width !== Math.round(w * this.renderer.getPixelRatio())) this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.drag === null) this.turn += dt * 0.35;
      this.support.rotation.y = this.turn;
      this.fits(cv, w, h);
      // Les persones respiren, i el nom els va a sobre del cap. (el primer cop, es mira a quin costat de la plataforma
      // es veuen: si a l'esquerra no hi caben, a la dreta)
      const v = new THREE.Vector3();
      if (!this.crowdSide && this.figures.length) {
        this.camera.updateMatrixWorld();
        // (dins: el cap i els peus, amb marge perquè el nom hi càpiga sencer)
        const mx = 1 - 90 / w, my = 1 - 40 / h;
        // (quant en surt: 0 si hi cap sencera)
        const out = (x: number, z: number) => [0.05, 0.75].reduce((sum, y) => {
          v.set(x, y, z).project(this.camera);
          return sum + Math.max(0, Math.abs(v.x) - mx) + Math.max(0, Math.abs(v.y) - my);
        }, 0);
        const fitsIn = (x: number, z: number) => out(x, z) === 0;
        const inside = (side: number) => SPOTS.filter(([x, z]) => fitsIn(x * side, z)).length;
        // (prou separades perquè els noms, a sobre del cap, no es trepitgin)
        const head = (x: number, z: number) => {
          v.set(x, 0.75, z).project(this.camera);
          return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
        };
        const apart = (a: number, b: number, x: number, z: number) => {
          const [p1, q1] = head(a, b), [p2, q2] = head(x, z);
          return Math.abs(p1 - p2) > 80 || Math.abs(q1 - q2) > 34;
        };
        this.crowdSide = inside(1) >= inside(-1) ? 1 : -1;
        // Cadascuna al seu lloc; si no s'hi veu sencera, a l'altre costat, i si tampoc, més a prop de la nau.
        const taken: [number, number][] = [];
        this.figures.forEach((f, i) => {
          const [x0, z0] = SPOTS[i]!;
          let at: [number, number] | null = null, best: [number, number] = [x0 * this.crowdSide, z0], worst = Infinity;
          search: for (const k of [1, 0.85, 0.7, 0.6, 0.5])
            for (const side of [this.crowdSide, -this.crowdSide]) {
              const x = x0 * side * k, z = z0 * k;
              if (!taken.every(([a, b]) => apart(a, b, x, z))) continue;
              const o = out(x, z);
              if (o === 0) {
                at = [x, z];
                break search;
              }
              if (o < worst) [worst, best] = [o, [x, z]];
            }
          at ??= best;
          taken.push(at);
          f.fig.group.position.set(at[0], 0, at[1]);
          f.fig.group.rotation.y = Math.atan2(-at[0], -at[1]) * 0.5 + 0.35 * Math.sign(at[0] || 1) * -1;
        });
      }
      for (const f of this.figures) {
        f.fig.update(now / 1000);
        v.set(0, f.fig.top * HUMAN + 0.04, 0).add(f.fig.group.position).project(this.camera);
        // (el nom, sempre dins de la vista, encara que ella no hi càpiga sencera)
        const lw = f.label.offsetWidth / 2 + 4;
        f.label.style.left = `${THREE.MathUtils.clamp(((v.x + 1) / 2) * w, lw, Math.max(lw, w - lw))}px`;
        f.label.style.top = `${THREE.MathUtils.clamp(((1 - v.y) / 2) * h, 30, Math.max(30, h - 6))}px`;
      }
      this.post!.enabled = quality.spec.post;
      this.post!.render(this.scene, this.camera);
    }
    requestAnimationFrame(() => this.frame());
  }
}

/** Una ombra suau i rodona (un degradat), per posar la nau a terra. */
function shadowTex(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,0.9)');
  r.addColorStop(0.6, 'rgba(0,0,0,0.6)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
