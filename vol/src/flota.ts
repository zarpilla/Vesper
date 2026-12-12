/**
 * La flota de la Confraria: les classes de nau (game/flota.json), els mòduls que s'hi posen i les estacions on n'hi ha
 * (game/estacions.json). Aquí només hi ha les dades i els comptes (què pot fer una nau amb uns mòduls, quines naus et
 * deixa una estació); l'hangar ho ensenya i el joc ho fa servir.
 *
 * A Vesper no hi ha botiga: les naus de la flota són teves quan en tens la llicència (les seves proves del simulador,
 * fetes amb aquella nau amb plata o or), i els mòduls es guanyen fent missions.
 */
import fleetJson from '../../game/fleet.json';
import stationsJson from '../../game/stations.json';
import type { ModelName } from './models';
import { LANG, t } from './text';
import type { Spec } from './ships';

export type Size = 'small' | 'medium' | 'large';

/**
 * Què sap fer una nau: `tow` (cable), `strong-tow` (remolca sense frenar), `cargo` (bodega gran), `heal`, `stealth`,
 * `sting`, `gaps`, `hose`; `clouds`, pujar per sobre dels núvols (el Trencalòs: a la temporada 2).
 */
export type Ability = 'tow' | 'strong-tow' | 'cargo' | 'heal' | 'stealth' | 'sting' | 'gaps' | 'hose' | 'cannons' | 'guns' | 'clouds';

export interface ShipClass {
  model: ModelName;
  /** El mal de cada tret dels canons (0: no en té). Només es dispara si abans t'han disparat (vegeu el joc). */
  cannons: number;
  scale: number;
  /** Les grosses (la Tortuga) no aterren a les plataformes: s'amarren a fora de l'estació. */
  size: Size;
  radius: number;
  /** La mida de la flama dels motors. */
  flame: number;
  speed: number;
  turbo: number;
  acceleration: number;
  turn: number;
  roll: number;
  shield: number;
  hull: number;
  recharge: number;
  /** Quants contenidors porta. */
  hold: number;
  /** Quants mòduls s'hi poden posar. */
  slots: number;
  /** La velocitat del creuer, si no és la de sempre (la Tortuga, que és lenta fins i tot en creuer). */
  cruise?: number;
  /** L'adherència (vegeu `Spec.grip`), si no és la de la seva mida (GRIP_BY_SIZE). */
  grip?: number;
  abilities: Ability[];
  /** El material que es pinta, si no és `coral` (les de la Kessel: `draga2`; sense pintura, queden com són). */
  paintMat?: string;
  /**
   * El tren de contenidors (el Rorqual, temporada 2): en porta `cars` (fins a `max`) lligats amb cables al darrere, cada
   * un amb `hold` caixes més. Cada contenidor treu `turn` del gir i `speed` de la velocitat (una proporció).
   */
  train?: { max: number; cars: number; hold: number; turn: number; speed: number };
}

/** Un mòdul: cada número és una proporció que se suma (0.1 = un 10% més), menys `hold` (contenidors). */
export interface Module {
  type: string;
  speed?: number;
  turbo?: number;
  acceleration?: number;
  turn?: number;
  roll?: number;
  shield?: number;
  hull?: number;
  recharge?: number;
  stealth?: number;
  tow?: number;
  hold?: number;
  /** Caixes de contraban que l'escàner de les barreres no veu (el doble fons). */
  hide?: number;
  /** Més mal als canons. */
  cannons?: number;
  /** Fins on capta l'escàner (els «?» i les coses dels objectius). */
  scan?: number;
  /** Aguanta les atmosferes denses (Hèlix): obre el pany de les portes d'Hèlix (tasca 1112). */
  atmosphere?: number;
  /** Com es veu a la nau: la peça d'un altre mòdul (els que són variants d'un altre; per defecte, la seva). */
  look?: string;
}

export interface StationDef {
  /** No hi és fins que s'ha fet aquesta missió (les de la temporada 2). */
  after?: string;
  /** El lloc del món (el centre de l'estació). */
  place: string;
  /** Les rodalies: on s'amarren les naus grosses. */
  near: string;
  pads: string[];
  /**
   * Les naus de la flota de l'estació. `license`: les proves del simulador que s'han de fer amb aquella nau, amb plata
   * o or, per tenir-ne la llicència (sense, la tens des del principi). Sense llicència, una nau només es pot pilotar al
   * simulador. `closed`: una llicència que (de moment) no es pot aconseguir: la nau es veu a l'hangar però no es pot
   * pilotar, ni al simulador. `after`: no hi és fins que has fet aquesta missió. `wreck`: es veu avariada (sense plaques
   * ni vidre). `lock`: el motiu, si no és el de sempre (`ui.season.locked.<lock>`).
   */
  ships: { ship: string; license?: string[]; closed?: boolean; after?: string; wreck?: boolean; lock?: string }[];
  /**
   * El fons de l'hangar (game/hangars/<fons>): un render de l'estació per dins, amb la plataforma buida (la nau en 3D
   * s'hi posa al damunt). `focus`: quina part de la imatge es veu quan la pantalla és més estreta (0–100, per defecte 30).
   */
  background?: string;
  focus?: number;
  /** On és la plataforma al fons (en fraccions de la imatge, 1920×1080): el centre x, y i l'amplada. */
  pad?: [number, number, number];
  /**
   * Les persones pintades al fons a tocar de la plataforma: x, z i alçada, en unitats de l'hangar (la nau fa 1,6). Hi
   * va un cilindre invisible que tapa la nau quan hi passa per darrere (si no, la nau en 3D les travessa).
   */
  standing?: [number, number, number][];
  /**
   * Un lloc a la superfície d'un planeta (el seu id, p. ex. `tebia`), no a l'espai: s'hi aterra a la plataforma de la
   * superfície, i no té plataformes ni rodalies a l'espai (`place` és el planeta, per al mapa).
   */
  surface?: string;
  /** El fons quan el planeta és sec (sense núvols). */
  backgroundDry?: string;
  /** El fons quan una nau del fons és teva (la Cantimplora, a la temporada 2): el mateix hangar sense ella. */
  backgroundWithout?: { ship: string; file: string };
}

export const CLASSES = (fleetJson as { ships: Record<string, ShipClass> }).ships;
export const MODULES = (fleetJson as { modules: Record<string, Module> }).modules;

/**
 * El mòdul que dona una recompensa: el que diu, o, si ja el tens (a l'inventari o en una nau), el primer del mateix
 * tipus que encara no tens (a `game/fleet.json`, en ordre). Si ja els tens tots, el que diu.
 */
export function newModule(tp: { modules: string[]; fleet: OwnShip[] }, id: string): string {
  const owned = new Set([...tp.modules, ...tp.fleet.flatMap((n) => n.modules)]);
  if (!owned.has(id)) return id;
  const type = MODULES[id]?.type;
  return Object.keys(MODULES).find((k) => MODULES[k]!.type === type && !owned.has(k)) ?? id;
}
export const STATIONS = stationsJson as unknown as Record<string, StationDef>;

/** Una nau teva: on és (una estació, o null si hi vas volant) i els mòduls que porta. */
export interface OwnShip {
  id: string;
  cls: string;
  /** L'estació on és aparcada; null si és la que pilotes; `draga` si te l'han confiscada. */
  at: string | null;
  modules: string[];
  /** Els pedaços de la Vet (es veuen a la nau): una llavor per pedaç, que diu on va i com és. */
  patches?: number[];
  /** La pintura de les franges (una clau de `paint.colors` a economia.json); sense, la de la Confraria (tasca 1101). */
  paint?: string;
  /** El que porta a la bodega (temporada 2): caixes de cada material (vegeu comerc.ts). */
  cargo?: Record<string, number>;
  /** Mentre dura una missió que t'ha carregat caixes: quantes en duies de teves, de cada material (vegeu `loadCargo`). */
  own?: Record<string, number>;
  /** Els contenidors del tren (el Rorqual: vegeu `ShipClass.train`); sense, els de la classe. */
  cars?: number;
}

/**
 * La nau gran que porta una nau petita al damunt (temporada 2): la Cantimplora. Mentre la pilotes, la petita hi va a
 * bord (`at: ABOARD`); si en surts, la Cantimplora es queda quieta a l'espai (`at: ADRIFT`, a `Season.mothership`).
 * A l'hangar, la de bord es queda a l'estació (vegeu `openHangar`), i en enlairar-te hi torna a pujar.
 */
export const CARRIER = 'cantimplora';
export const ABOARD = 'aboard';
export const ADRIFT = 'adrift';

/** La nau petita que va a bord de la Cantimplora, si n'hi ha. */
export const riderOf = (fleet: OwnShip[]) => fleet.find((n) => n.at === ABOARD) ?? null;

/** El que la nau sap fer, a més del vol: per a les missions i l'hangar. */
export interface Extras {
  /** 0..1: quant costa que les guardes et vegin (0 = com sempre). */
  stealth: number;
  /** 0..1: quant frena el remolc (1 = gens). */
  tow: number;
  hold: number;
  /** Quant més lluny capta l'escàner (0 = com sempre; 0.8 = un 80 % més). */
  scan: number;
  /** Caixes de contraban amagades (el doble fons). */
  hide: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Les xifres d'una nau amb els seus mòduls: el vol (Spec) i els extres. */
/** L'adherència de cada mida: les petites van on apuntes; les grosses, amb la seva inèrcia, rellisquen als girs. */
const GRIP_BY_SIZE: Record<Size, number> = { small: 3.6, medium: 2.6, large: 1.5 };
/** Quanta adherència queda amb el turbo: a tota velocitat, els girs derrapen. */
const BOOST_GRIP = 0.55;

export function shipSpec(cls: string, modules: string[], cars?: number): { spec: Spec; extras: Extras } {
  const c = CLASSES[cls] ?? CLASSES.gull!;
  const sum = (k: keyof Module) => modules.reduce((a, m) => a + ((MODULES[m]?.[k] as number | undefined) ?? 0), 0);
  // (el tren: cada contenidor fa la nau més lenta i més difícil de girar)
  const n = c.train ? (cars ?? c.train.cars) : 0;
  const drag = (k: 'turn' | 'speed') => (c.train ? Math.max(0.35, 1 - n * c.train[k]) : 1);
  const x = (base: number, k: keyof Module) => base * (1 + sum(k)) * (k === 'turn' || k === 'roll' ? drag('turn') : k === 'speed' || k === 'turbo' || k === 'acceleration' ? drag('speed') : 1);
  const sting = c.abilities.includes('sting');
  return {
    spec: {
      maxSpeed: x(c.speed, 'speed'),
      boostSpeed: x(c.turbo, 'turbo') * (1 + sum('speed') * 0.5),
      accel: x(c.acceleration, 'acceleration'),
      turn: x(c.turn, 'turn'),
      roll: x(c.roll, 'roll'),
      shield: x(c.shield, 'shield'),
      hull: x(c.hull, 'hull'),
      regen: x(c.recharge, 'recharge'),
      // El fibló de la Vespa: no fa mal, apaga els motors (vegeu el joc). Els canons, per defensar-se.
      fireInterval: sting ? 0.55 : c.cannons ? 0.14 : 99,
      // (els canons de debò, els de l'Escarabat, fan el doble: avarien guardes i trenquen roques)
      damage: sting ? 0 : c.cannons * (c.abilities.includes('guns') ? 2 : 1) * (1 + sum('cannons')),
      radius: c.radius,
      spread: 0,
      ...(c.cruise ? { cruise: c.cruise } : {}),
      grip: c.grip ?? GRIP_BY_SIZE[c.size] ?? 3.6,
      boostGrip: BOOST_GRIP,
    },
    extras: {
      stealth: clamp01((c.abilities.includes('stealth') ? 0.45 : 0) + sum('stealth')),
      tow: clamp01((c.abilities.includes('strong-tow') ? 0.85 : 0) + sum('tow')),
      hold: c.hold + sum('hold') + n * (c.train?.hold ?? 0),
      scan: sum('scan'),
      hide: sum('hide'),
    },
  };
}

/** Les barres de l'hangar (0..1), comparades amb la nau més bona de cada cosa. */
export function statBars(cls: string, modules: string[]): [string, number][] {
  const { spec, extras } = shipSpec(cls, modules);
  return [
    [t('ui.season.stats.speed'), spec.maxSpeed / 140],
    [t('ui.season.stats.turbo'), spec.boostSpeed / 300],
    [t('ui.season.stats.handling'), (spec.turn / 2.8 + spec.roll / 4) / 2],
    [t('ui.season.stats.shield'), spec.shield / 480],
    [t('ui.season.stats.hull'), spec.hull / 600],
    [t('ui.season.stats.hold'), extras.hold / 12],
  ];
}

/** Si la nau pot fer una missió (el que demana `ship` al JSON): null si sí; si no, per què. */
export function whyNot(cls: string, req: { classes?: string[]; needs?: Ability[]; maxSize?: Size } | undefined): string | null {
  if (!req) return null;
  const c = CLASSES[cls];
  if (!c) return t('ui.season.whyNot.unknownShip');
  if (req.classes && !req.classes.includes(cls)) return t('ui.season.whyNot.needClass', { ships: req.classes.map(shipName).join(t('ui.season.whyNot.or')) });
  // (els canons de debò també serveixen on es demana el raig: a les màquines hi fan el mateix)
  for (const k of req.needs ?? []) if (!c.abilities.includes(k) && !(k === 'cannons' && c.abilities.includes('guns'))) return t('ui.season.whyNot.needAbility', { ability: needName(k) });
  const order: Size[] = ['small', 'medium', 'large'];
  if (req.maxSize && order.indexOf(c.size) > order.indexOf(req.maxSize)) return t(shipName(cls).startsWith('la') ? 'ui.season.whyNot.tooBigF' : 'ui.season.whyNot.tooBigM', { ship: Maj(shipName(cls)) });
  return null;
}

/**
 * Una capacitat que demana una missió, en minúscules. On es demana el raig, també hi serveixen els canons (vegeu
 * `whyNot`): «raig paralitzant o canons».
 */
export const needName = (k: Ability) => (k === 'cannons' ? t('ui.season.rayOrGuns') : ABILITY[k].toLowerCase());

export const ABILITY: Record<Ability, string> = {
  tow: t('ui.season.ability.tow'),
  'strong-tow': t('ui.season.ability.strong-tow'),
  cargo: t('ui.season.ability.cargo'),
  heal: t('ui.season.ability.heal'),
  stealth: t('ui.season.ability.stealth'),
  sting: t('ui.season.ability.sting'),
  gaps: t('ui.season.ability.gaps'),
  hose: t('ui.season.ability.hose'),
  cannons: t('ui.season.ability.cannons'),
  guns: t('ui.season.ability.guns'),
  clouds: t('ui.season.ability.clouds'),
};

export const ABILITY_DESC: Record<Ability, string> = {
  tow: t('ui.season.abilityDesc.tow'),
  'strong-tow': t('ui.season.abilityDesc.strong-tow'),
  cargo: t('ui.season.abilityDesc.cargo'),
  heal: t('ui.season.abilityDesc.heal'),
  stealth: t('ui.season.abilityDesc.stealth'),
  sting: t('ui.season.abilityDesc.sting'),
  gaps: t('ui.season.abilityDesc.gaps'),
  hose: t('ui.season.abilityDesc.hose'),
  cannons: t('ui.season.abilityDesc.cannons'),
  guns: t('ui.season.abilityDesc.guns'),
  clouds: t('ui.season.abilityDesc.clouds'),
};

/** El nom d'una classe (game/textos: `nau.<classe>`). */
export const shipClassName = (cls: string) => t(`ships.${cls}.name`);
/** Amb l'article: «la Bessona», «el Mussol», «l'Escarabat». */
export const shipName = (cls: string) => t(`ships.${cls}.withArticle`);
/** «de la Vespa», «del Mussol», «de l'Escarabat». */
export const ofShip = (cls: string) => {
  const n = shipName(cls);
  // En català, «de» davant del nom (i «de el» fa «del»); els altres idiomes ja ho posen a la plantilla («for {ship}»).
  if (LANG !== 'ca') return n;
  return n.startsWith('el ') ? `del ${n.slice(3)}` : `de ${n}`;
};
const Maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Les proves del simulador que calen (amb plata o or, i amb aquella nau) per a la llicència d'una classe (cap: la tens des del principi). */
export function licenseSims(cls: string): string[] {
  for (const e of Object.values(STATIONS)) for (const x of e.ships) if (x.ship === cls && x.license) return x.license;
  return [];
}

/** Si una estació ja hi és (`StationDef.after`). `done` null: totes (les proves). */
export const stationOpen = (e: StationDef, done: string[] | null) => !e.after || !done || done.includes(e.after);

/** Una classe que en algun lloc era tancada (el Trencalòs avariat de Rovell), però que una altra estació ja et deixa. */
export const opened = (cls: string, done: string[]) =>
  Object.values(STATIONS).some((e) => e.ships.some((x) => x.ship === cls && x.after && !x.closed && done.includes(x.after)));

/** Si la llicència d'una classe és tancada: no es pot aconseguir (vegeu `StationDef.ships`). */
export function licenseClosed(cls: string, done: string[] = []): boolean {
  return !opened(cls, done) && Object.values(STATIONS).some((e) => e.ships.some((x) => x.ship === cls && x.closed));
}

/** Si una classe es veu avariada a l'hangar (vegeu `StationDef.ships`). */
export function isWreck(cls: string, done: string[] = []): boolean {
  return !opened(cls, done) && Object.values(STATIONS).some((e) => e.ships.some((x) => x.ship === cls && x.wreck));
}

/** L'estació d'una plataforma (null si no és de cap estació). */
export function stationOfPad(pad: string): string | null {
  for (const [id, e] of Object.entries(STATIONS)) if (e.pads.includes(pad)) return id;
  return null;
}
