/**
 * La partida (es guarda al navegador, `vesper.temporada`): les missions fetes i la que has acceptat, la flota (on és
 * cada nau i quins mòduls porta), els mòduls de l'inventari, el mèrit i el diari. I els comptes de les
 * missions: quines surten al tauler de cada estació i per què n'hi ha que encara no.
 */
import { ADRIFT, CLASSES, STATIONS, licenseClosed, licenseSims, opened, stationOpen, whyNot } from './flota';
import type { OwnShip } from './flota';
import { SEASON_KEY, desa } from './compte';
import type { Mission } from './mission';
import type { ObjectiveState } from './objectius';
import type { Water } from './aigua';
import type { JobSpec } from './encarrecs';
import { has, missionKey, t } from './text';

/** Les missions (game/missions/*.json): primer les de la història, per ordre; després els encàrrecs. */
/**
 * Les missions no porten text: aquí s'hi posen les claus (i els noms, ja traduïts) per convenció, a partir de l'id de
 * la missió, de cada fase, objecte i blanc (game/text/<idioma>/missions/<id>.json).
 */
export function withText(m: Mission): Mission {
  for (const f of m.phases) {
    f.objective = missionKey(m.id, 'objectives', f.id);
    // (el text de la feina, si la missió en porta un de propi; si no, el genèric de l'acció)
    if (has(missionKey(m.id, 'actions', f.id))) f.actionText = missionKey(m.id, 'actions', f.id);
    else if (f.action) f.actionText = `actions.${f.action}`;
    if (f.choice) {
      f.choice.question = missionKey(m.id, 'choices', f.id, 'question');
      f.choice.options.forEach((o, i) => (o.text = missionKey(m.id, 'choices', f.id, 'options', String(i))));
    }
  }
  for (const o of m.objects ?? []) {
    o.name = t(missionKey(m.id, 'objects', o.id, 'name'));
    if (has(missionKey(m.id, 'objects', o.id, 'phrase'))) o.phrase = t(missionKey(m.id, 'objects', o.id, 'phrase'));
  }
  for (const b of m.targets ?? []) b.name = t(missionKey(m.id, 'targets', b.id));
  for (const x of m.show ?? []) x.label = t(missionKey(m.id, 'show', x.state));
  return m;
}

/**
 * El número d'una missió de la història dins de la seva temporada (la 1 de la temporada 2 és la 11 de tota la
 * partida, `number`: l'ordre de `nextStory`).
 */
export function storyNumber(m: Mission): number {
  return m.number - MISSIONS.filter((x) => !isJob(x) && x.season !== m.season && x.number < m.number).length;
}

export const MISSIONS = Object.values(import.meta.glob('../../game/missions/*.json', { eager: true, import: 'default' }) as Record<string, Mission>).map(withText).sort(
  (a, b) => Number(isJob(a)) - Number(isJob(b)) || a.number - b.number || a.id.localeCompare(b.id),
);

/**
 * Els encàrrecs del dia escrits (game/daily/*.json): no surten al tauler tal com són; encarrecs.ts en posa un de tant en
 * tant a cada estació, amb un altre id, perquè poden tornar a sortir.
 */
export const DAILY = Object.values(import.meta.glob('../../game/daily/*.json', { eager: true, import: 'default' }) as Record<string, Mission>).map(withText).sort((a, b) => a.id.localeCompare(b.id));

/**
 * Els reptes del simulador (game/simulador/*.json): missions curtes per aprendre a volar. No compten a la temporada (ni
 * al diari ni al tauler); es guarda el millor temps i la medalla (`Missio.simulador`).
 */
export const SIMS = Object.values(import.meta.glob('../../game/simulator/*.json', { eager: true, import: 'default' }) as Record<string, Mission>).map(withText).sort(
  (a, b) => a.number - b.number,
);

/**
 * Els racons (game/corners/*.json): reptes de vol amagats al món (vegeu descobertes.ts). Com els del simulador, però
 * es comencen allà on són, volant, i el primer cop donen un mòdul.
 */
export const CORNERS = Object.values(import.meta.glob('../../game/corners/*.json', { eager: true, import: 'default' }) as Record<string, Mission>).map(withText);

/** La medalla d'un temps (null si no n'hi ha cap). */
export function medal(m: Mission, time: number): Medal | null {
  const s = m.simulator;
  if (!s) return null;
  if (s.survival) return time >= s.gold ? 'gold' : time >= s.silver ? 'silver' : time >= s.bronze ? 'bronze' : null;
  return time <= s.gold ? 'gold' : time <= s.silver ? 'silver' : time <= s.bronze ? 'bronze' : null;
}

export const MEDAL_NAME: Record<Medal, string> = { gold: t('ui.season.medal.gold'), silver: t('ui.season.medal.silver'), bronze: t('ui.season.medal.bronze') };

export function isJob(m: Mission) {
  return m.type === 'job';
}

/** «3 · Bombones», o «Encàrrec · Aire en caixes». */
export function missionName(m: Mission) {
  if (m.corner) return t('ui.season.cornerName', { title: t(missionKey(m.id, 'title')) });
  if (m.thread) return t('ui.season.threadName', { title: t(missionKey(m.id, 'title')) });
  return t('ui.season.missionName', { number: isJob(m) ? t('ui.season.job') : storyNumber(m), title: t(missionKey(m.id, 'title')) });
}

export interface LogEntry {
  id: string;
  /** L'estació on s'ha acabat (si s'ha acabat en una plataforma). */
  station: string | null;
  /** La classe de la nau. */
  ship: string;
  /** Segons que ha durat. */
  time: number;
  /** Quan (Date.now()). */
  when: number;
}

/** Una fita del mapa: un punt del pla (sense alçada), amb el nom que li has posat. */
export interface Mark {
  id: number;
  name: string;
  x: number;
  z: number;
}

/** Quantes fites es poden tenir alhora. */
export const MAX_MARKS = 8;

export interface Season {
  /** (de les partides d'abans de la flota) */
  next: number;
  done: string[];
  /** On era la nau, si no era en una estació. */
  pos?: [number, number, number];
  merit: number;
  /** Els mòduls de l'inventari (els que no porta cap nau). */
  modules: string[];
  fleet: OwnShip[];
  /** La nau que pilotes (l'id). */
  active: string;
  /** La missió que has acceptat (hi vas), o null. */
  accepted: string | null;
  /**
   * Una missió que l'estació t'hauria fet amb una nau seva, però que fas amb una de teva de la mateixa classe: en
   * acabar-la, et donen una nau d'una classe que encara no tens (vegeu `giftClass`).
   */
  shipGift?: string | null;
  /** Les missions que ja s'han presentat (la presentació de cada una, uns segons de càmera, surt un sol cop). */
  presented?: string[];
  /** L'estació on t'has quedat aterrada (en tornar, hi apareixes, a l'hangar). */
  station: string | null;
  log: LogEntry[];
  /** Les estrelles (1 a 5) que has donat a cada missió feta, al diari (van al panell, anònimes). */
  ratings?: Record<string, number>;
  /** Quan t'ha capturat la Kessel l'últim cop (per al missatge de l'hangar). */
  captured?: string | null;
  /** Les converses de l'hangar que ja han sortit (game/converses.json). */
  converses?: string[];
  /** Les pestanyes de l'hangar que ja han sortit algun cop: no tornen a desaparèixer (tasca 1144). */
  tabsSeen?: string[];
  /** Les naus avariades que has remolcat fins a una estació (tasca 1113: ara són teves). */
  wrecks?: string[];
  /** Ja s'ha vist el vídeo del final de la temporada (surt un cop, en acabar «La gola»; després, des del menú). */
  finalSeen?: boolean;
  /** Ja s'ha vist la intro de la temporada 2 (surt un cop, en enlairar-te per a la primera missió). */
  intro2Seen?: boolean;
  /** El mateix, el de la temporada 2 (en acabar «La ruta franca»). */
  final2Seen?: boolean;
  /** La nau (l'id) que ha tornat tocada d'una missió: la Vet l'arregla i pregunta si hi posa un pedaç. */
  patch?: string | null;
  /** El simulador: el millor temps de cada repte, i la millor medalla. */
  simulator?: Record<string, { time: number; medal: Medal | null; cls?: string }>;
  /** El simulador per classe de nau: el millor temps i la millor medalla de cada repte amb aquella nau. */
  simByShip?: Record<string, Record<string, { time: number; medal: Medal | null }>>;
  /**
   * Les missions de la història tornades a jugar des del diari (al simulador, sense recompensa): el millor temps de cada
   * una, per classe de nau (vegeu `bestTimes`, que hi suma el de quan la vas fer).
   */
  replays?: Record<string, Record<string, number>>;
  /** Les proves del simulador fetes amb plata o or, per classe de nau (per a la llicència: vegeu `hasLicense`). */
  simPassed?: Record<string, string[]>;
  /** Les fites que has posat al mapa de l'hangar, amb nom; `markGo`, la que segueixes (passa davant del viatge). */
  marks?: Mark[];
  markGo?: number | null;
  /**
   * Les missions llargues a mitges: a quin acte es reprenen, i els blancs que ja s'hi havien destruït (vegeu
   * `Mission.acts`). S'esborra en acabar-la.
   */
  progress?: Record<string, { act: number; destroyed: string[] }>;
  /** Els objectius del quadern (vegeu objectius.ts). */
  objectives?: Record<string, ObjectiveState>;
  /** L'objectiu que segueixes (null o absent: el primer). */
  follow?: string | null;
  /** Les gotes trobades (ids), i quantes se n'han canviat a la Vet per pedaços. */
  drops?: string[];
  dropsSpent?: number;
  /** L'aigua donada a cada estació, en tones (tasca 1101; vegeu `donate` a aigua.ts). */
  donated?: Record<string, number>;
  /** Les gravacions escoltades (ids). */
  recordings?: string[];
  /** Els racons: els que has vist (i surten al quadern) i el millor temps dels que has fet. */
  cornersSeen?: string[];
  corners?: Record<string, { time: number }>;
  /** Les coses vistes (`sights`), el que l'escàner ha captat de passada (es veu «?» al mapa) i els fars encesos. */
  sights?: string[];
  sensed?: string[];
  lit?: string[];
  /** Els panys del món lliure que ja has trobat, i els que ja s'han anunciat oberts (vegeu panys.ts). */
  locksSeen?: string[];
  locksOpen?: string[];
  /** Els fils resolts (vegeu fils.ts). */
  threads?: string[];
  /** Els recordatoris de la ràdio que ja s'han dit (un per objectiu i pas: vegeu `updateRemind`). */
  reminded?: string[];
  /** L'aigua: la reserva de la flota i el dipòsit de cada nau (vegeu aigua.ts). Les partides d'abans no en tenen. */
  water?: Water;
  /** Els encàrrecs generats que hi ha als taulers (vegeu encarrecs.ts), i el número del següent. */
  jobs?: JobSpec[];
  jobSeq?: number;
  /** Els últims encàrrecs generats fets (mena:lloc), perquè el tauler no els torni a treure tot seguit. */
  jobLast?: string[];
  /** La família de l'última missió feta (`Mission.family`): el tauler no en treu cap de la mateixa tot seguit. */
  lastFamily?: string | null;
  /** Els encàrrecs del dia escrits (game/daily) que has fet, i quin dia va ser l'últim cop. */
  dailyDone?: Record<string, string>;
  /** La taula de canvi (temporada 2): les existències de cada estació i quan es van refer (ms; vegeu comerc.ts). */
  markets?: Record<string, { stock: Record<string, number>; at: number }>;
  /** On has deixat la Cantimplora quieta a l'espai, quan n'has sortit amb la nau de bord (vegeu `ADRIFT`). */
  mothership?: { pos: [number, number, number]; look: [number, number, number] } | null;
  /** El glaç recollit a la cua de la Cua aquesta setmana (de veritat: vegeu rutes.ts). */
  comet?: { week: number; taken: number };
  /** La notorietat amb la Kessel (contraban trobat a les barreres), i quan va canviar (ms): baixa sola (vegeu rutes.ts). */
  notoriety?: { n: number; at: number };
  /** T'has enfilat a una altra nau a mitja missió (el Tresorer): la que hi duies, la nova, i si és nova de debò. */
  boarded?: { from: string; ship: string; fresh: boolean } | null;
  /** El que s'ha lliurat per a cada nau que es construeix (el Rorqual: vegeu `deliverBuild` a comerc.ts). */
  built?: Record<string, Record<string, number>>;
}

/** Les missions que un objectiu del quadern tanca fins que és fet (`unlocks`): missió → objectiu. */
const LOCKS = new Map<string, string>();
for (const o of Object.values(import.meta.glob('../../game/objectives/*.json', { eager: true, import: 'default' }) as Record<string, { id: string; unlocks?: string[] }>))
  for (const m of o.unlocks ?? []) LOCKS.set(m, o.id);

/** Les missions que un fil tanca fins que és resolt (`unlocks` de game/threads/*.json): missió → fil. */
const THREAD_LOCKS = new Map<string, string>();
for (const f of Object.values(import.meta.glob('../../game/threads/*.json', { eager: true, import: 'default' }) as Record<string, { id: string; unlocks?: string[] }>))
  for (const m of f.unlocks ?? []) THREAD_LOCKS.set(m, f.id);

export type Medal = 'gold' | 'silver' | 'bronze';

export function loadSeason(): Season {
  let raw: Partial<Season> = {};
  try {
    raw = (JSON.parse(localStorage.getItem(SEASON_KEY) ?? 'null') as Partial<Season> | null) ?? {};
  } catch {
    /* comencem de nou */
  }
  const tp: Season = { next: 1, done: [], merit: 0, modules: [], fleet: [], active: '', accepted: null, station: null, log: [], ...raw };
  // Les partides d'abans guardaven crèdits: ja no n'hi ha.
  delete (tp as Partial<Season> & { credits?: number }).credits;
  // Les partides d'abans de la flota: la Bessona, amb tu.
  if (!tp.fleet.length) tp.fleet.push({ id: 'n1', cls: 'gull', at: null, modules: [] });
  if (!tp.fleet.some((n) => n.id === tp.active)) {
    const n = tp.fleet.find((x) => x.at === null) ?? tp.fleet[0]!;
    n.at = null;
    tp.active = n.id;
  }
  return tp;
}

export function saveSeason(tp: Season) {
  desa(SEASON_KEY, tp);
}

export function activeShip(tp: Season): OwnShip {
  return tp.fleet.find((n) => n.id === tp.active)!;
}

export function newShip(tp: Season, cls: string, at: string | null): OwnShip {
  let k = tp.fleet.length + 1;
  while (tp.fleet.some((n) => n.id === `n${k}`)) k++;
  const n: OwnShip = { id: `n${k}`, cls, at, modules: [] };
  tp.fleet.push(n);
  return n;
}

export const stationName = (id: string | null) => (id ? t(`stations.${id}.name`) : t('ui.season.inFlight'));
/** «de l'Estació Rovell», «del Moll 7». */
export const fromStation = (id: string) => t(`stations.${id}.from`);
/** «a l'Estació Rovell», «al Moll 7». */
export const toStation = (id: string) => t(`stations.${id}.to`);
/** «l'Estació Rovell», «el far de Ferrum» (dins d'una frase). */
export const theStation = (id: string) => t(`stations.${id}.the`);

/** `lost`: ja no es pot fer mai (una missió de la història que l'ha tancada ja és feta: vegeu `requires.before`). */
export type MissionStatus = 'done' | 'accepted' | 'available' | 'locked' | 'lost';

/** Com està una missió: feta, l'has acceptada, la pots fer, o encara no (i per què). */
export function missionStatus(tp: Season, m: Mission): { state: MissionStatus; reason?: string } {
  if (tp.done.includes(m.id)) return { state: 'done' };
  if (tp.accepted === m.id) return { state: 'accepted' };
  // La història va per ordre: cada missió demana l'anterior, tret que digui quines li calen (`requires.missions`; així
  // n'hi ha que es poden fer en un altre ordre).
  const prev = !isJob(m) && !m.requires?.missions ? MISSIONS.filter((x) => !isJob(x) && x.number < m.number).at(-1) : undefined;
  for (const id of prev ? [prev.id] : (m.requires?.missions ?? [])) {
    if (tp.done.includes(id)) continue;
    const x = MISSIONS.find((y) => y.id === id);
    return { state: 'locked', reason: t('ui.season.locked.first', { mission: x ? missionName(x) : id }) };
  }
  const gone = m.requires?.before?.find((id) => tp.done.includes(id));
  if (gone) {
    const x = MISSIONS.find((y) => y.id === gone);
    return { state: 'lost', reason: t('ui.season.locked.gone', { mission: x ? missionName(x) : gone }) };
  }
  const lock = LOCKS.get(m.id);
  if (lock && !tp.objectives?.[lock]?.done) return { state: 'locked', reason: t('ui.season.locked.objective', { title: t(`objectives.${lock}.title`) }) };
  const thread = THREAD_LOCKS.get(m.id);
  if (thread && !tp.threads?.includes(thread)) return { state: 'locked', reason: t('ui.season.locked.thread', { title: t(`threads.${thread}.title`) }) };
  if ((m.requires?.merit ?? 0) > tp.merit) return { state: 'locked', reason: t('ui.season.locked.merit', { merit: m.requires!.merit!, have: tp.merit }) };
  return { state: 'available' };
}

/**
 * El resum o la frase curta d'una missió. Després de «La gola» (la Draga ja no beu), els encàrrecs que encara es poden fer
 * poden dir una altra cosa (`missions.<id>.after.summary|tagline`): el món ja no és el d'abans.
 */
export function missionText(tp: Season, m: Mission, k: 'summary' | 'tagline'): string {
  const after = missionKey(m.id, 'after', k);
  return t(tp.done.includes('maw') && has(after) ? after : missionKey(m.id, k));
}

/** Les missions que surten al tauler d'una estació (les que pots fer ara). */
export function boardOf(tp: Season, station: string): Mission[] {
  return MISSIONS.filter((m) => m.station === station && missionStatus(tp, m).state === 'available');
}

/** El millor temps d'una missió per classe de nau: el de quan la vas fer, i els de tornar-hi des del diari. */
export function bestTimes(tp: Season, m: Mission): Record<string, number> {
  const out: Record<string, number> = { ...tp.replays?.[m.id] };
  for (const e of tp.log) if (e.id === m.id && e.time > 0) out[e.ship] = Math.min(out[e.ship] ?? Infinity, e.time);
  return out;
}

/** L'acte on es reprèn una missió llarga a mitges (0 si no ho és). */
export function actOf(tp: Season, m: Mission): number {
  const a = tp.progress?.[m.id]?.act ?? 0;
  return m.acts && a < m.acts.length ? a : 0;
}

/** «Acte II · El compressor». */
export function actName(m: Mission, k: number): string {
  const a = m.acts?.[k];
  return a ? t('ui.season.act', { n: ROMAN[k] ?? String(k + 1), title: t(missionKey(m.id, 'acts', a.id)) }) : '';
}
export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

/** La missió de la història que toca (null si ja s'han fet totes). */
export function nextStory(tp: Season): Mission | null {
  return MISSIONS.find((m) => !isJob(m) && !tp.done.includes(m.id)) ?? null;
}

/**
 * La missió de la temporada 2 que toca, si ja es pot fer i no segueixes un altre objectiu del quadern a posta: passa
 * davant dels objectius que queden de la temporada 1 (tasca 1199). `follow` és «story» quan has triat la història.
 */
export function storyFirst(tp: Season): Mission | null {
  const m = nextStory(tp);
  if (!m || m.season !== 'toll' || !m.station || missionStatus(tp, m).state === 'locked') return null;
  return !tp.follow || tp.follow === STORY || tp.objectives?.[tp.follow]?.done ? m : null;
}
/** El valor de `follow` quan segueixes la història. */
export const STORY = 'story';

/** Una medalla que compta per a la llicència. */
export const LICENSE_MEDALS: (Medal | null)[] = ['silver', 'gold'];

/** Les proves de la llicència d'una classe que ja has fet amb aquella nau (amb plata o or). */
export function licenseDone(tp: Season, cls: string): string[] {
  const fet = tp.simPassed?.[cls] ?? [];
  return licenseSims(cls).filter((id) => fet.includes(id));
}

/**
 * Si tens la llicència d'una classe: la de sèrie, les seves proves del simulador fetes, o ja en tens una (partides
 * d'abans). Les tancades, només si ja en tens una.
 */
export function hasLicense(tp: Season, cls: string): boolean {
  if (licenseClosed(cls, tp.done)) return tp.fleet.some((n) => n.cls === cls);
  return licenseDone(tp, cls).length >= licenseSims(cls).length || tp.fleet.some((n) => n.cls === cls);
}

/** Les proves de la llicència d'una classe, pel seu nom: «Anells», «Entre roques» i «Drons». */
export function licenseList(cls: string): string {
  const noms = licenseSims(cls).map((id) => t('ui.season.quoted', { title: t(missionKey(id, 'title')) }));
  return noms.length < 2 ? (noms[0] ?? '') : `${noms.slice(0, -1).join(', ')} ${t('ui.season.and')} ${noms.at(-1)}`;
}

/**
 * Les naus de la flota d'una estació que encara no tens (ni aquí ni enlloc més: si ja en tens una, et fan servir la
 * teva), i si te'n falta la llicència (sense, només al simulador). Una de presa per la Kessel no compta.
 */
/**
 * La nau que et regalen en acabar una missió de `shipGift`: la primera classe que no tens (ni et té la Kessel) de la
 * flota de l'estació, o si no de les altres. Null si ja les tens totes.
 */
export function giftClass(tp: Season, station: string | null): string | null {
  const order = [...(station ? [station] : []), ...Object.keys(STATIONS).filter((k) => k !== station)];
  for (const id of order)
    for (const x of STATIONS[id]?.ships ?? []) if (CLASSES[x.ship] && !x.closed && (!x.after || tp.done.includes(x.after)) && !tp.fleet.some((n) => n.cls === x.ship)) return x.ship;
  return null;
}

export function stationShips(tp: Season, station: string): { cls: string; lock: string | null }[] {
  const e = STATIONS[station];
  if (!e || !stationOpen(e, tp.done)) return [];
  return e.ships
    // (la d'avariada ja no hi és, quan una altra estació la té arreglada)
    .filter((x) => CLASSES[x.ship] && !(x.closed && opened(x.ship, tp.done)) && !tp.fleet.some((n) => n.cls === x.ship && n.at !== 'draga') && (!x.after || tp.done.includes(x.after)))
    .map((x) => ({
      cls: x.ship,
      lock: hasLicense(tp, x.ship) ? null : x.closed ? t(`ui.season.locked.${x.lock ?? 'closed'}`) : t('ui.season.locked.shipLicense', { have: licenseDone(tp, x.ship).length, need: licenseSims(x.ship).length }),
    }));
}

/**
 * Per acceptar una missió en aquesta estació: amb quina nau es farà. La que pilotes, si hi serveix; si no, una de teva
 * aparcada aquí, una de teva d'una altra estació (te la porten), o una que et deixi l'estació. Null (amb el motiu) si
 * no n'hi ha cap que hi serveixi.
 */
export function shipFor(
  tp: Season,
  m: Mission,
  station: string,
): { ship: OwnShip | null; cls: string } | { reason: string; at: string[]; license: { cls: string; have: number; need: number } | null } {
  const act = activeShip(tp);
  if (!whyNot(act.cls, m.ship)) return { ship: act, cls: act.cls };
  const own = tp.fleet.find((n) => n.at === station && !whyNot(n.cls, m.ship));
  if (own) return { ship: own, cls: own.cls };
  // (una de teva en una altra estació: l'estació te la fa portar, amb els seus mòduls; no te'n deixa una altra)
  const away = tp.fleet.find((n) => n.at && n.at !== 'draga' && n.at !== ADRIFT && n.id !== act.id && !whyNot(n.cls, m.ship));
  if (away) return { ship: away, cls: away.cls };
  const lend = stationShips(tp, station).find((x) => !x.lock && !whyNot(x.cls, m.ship));
  if (lend) return { ship: null, cls: lend.cls };
  // On n'hi ha una que hi serveixi.
  const at = Object.keys(STATIONS).filter(
    (id) => id !== station && (tp.fleet.some((n) => n.at === id && !whyNot(n.cls, m.ship)) || stationShips(tp, id).some((x) => !x.lock && !whyNot(x.cls, m.ship))),
  );
  // Una nau d'aquí que hi serviria, però de la qual encara no tens la llicència.
  const lock = stationShips(tp, station).find((x) => x.lock && !licenseClosed(x.cls, tp.done) && !whyNot(x.cls, m.ship));
  const license = lock ? { cls: lock.cls, have: licenseDone(tp, lock.cls).length, need: licenseSims(lock.cls).length } : null;
  return { reason: whyNot(act.cls, m.ship)!, at, license };
}

/** Les naus de les quals falta la llicència per fer una missió d'història que ja surt al tauler d'aquesta estació. */
export function licenseBlocks(tp: Season, station: string): string[] {
  const out: string[] = [];
  for (const m of MISSIONS) {
    if (m.station !== station || isJob(m) || missionStatus(tp, m).state !== 'available') continue;
    const r = shipFor(tp, m, station);
    if ('reason' in r && r.license) out.push(r.license.cls);
  }
  return out;
}
