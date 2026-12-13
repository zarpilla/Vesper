/**
 * L'aigua és la moneda i el combustible (tasca 1088). Tot en tones; els números, a game/economia.json.
 *
 * - **El dipòsit** de cada nau teva (`season.water.tanks`, per id; si no hi és, ple) es buida volant: tones per
 *   quilòmetre, segons la classe i la càrrega. Buit, el motor de reserva: lent, sense turbo ni creuer, però arriba.
 * - **La reserva** de la flota (`season.water.reserve`) és per pagar: omplir el dipòsit a una estació (al seu preu) i
 *   comprar millores de les naus (`Upgrade`). Els encàrrecs la fan créixer; la història, una mica (i les primeres
 *   missions no gasten res).
 * - **Mai no es deu res, i ningú no s'encalla:** a l'estació de casa el dipòsit s'omple de franc fins a una part, el
 *   motor de reserva porta a qualsevol lloc, i si demanes que et vingui a buscar la Cantimplora, no costa aigua: només
 *   l'encàrrec que feies.
 */
import economia from '../../game/economia.json';
import type { Mission } from './mission';
import type { Season } from './partida';
import type { State } from './converses';
import { shown } from './descobertes';

/** Un valor per estació que pot canviar quan ja s'ha fet una missió («after»: p. ex. quan torna a ploure a Alena). */
type ByStation = Record<string, number | { value: number; after?: Record<string, number> }>;

interface Economy {
  tank: Record<string, number>;
  tankLater: { after: string; factor: number };
  consequences: { when: State; price?: Record<string, number>; homeFree?: number; pay?: { mission: string; water: number } }[];
  orbitFill: { place: string; price: string; ships: string[]; maxSpeed: number; seconds: number };
  burn: Record<string, number>;
  reserveEngine: number;
  home: string;
  homeFree: number;
  warn: number[];
  startReserve: number;
  oldSaveReserve: number;
  storyFreeUntil: number;
  storyPay: number;
  boost: number;
  cruise: number;
  price: ByStation;
  jobs: { handmade: number; daily: number[]; base: number; perKm: number; risk: number; clean: number; urgent: number; pay: ByStation };
  upgrades: Record<Upgrade, { steps: number[]; cost: number[]; merit: number[] }>;
  dropWater: number;
  shop: Record<string, { module: string; cost: number }[]>;
  paint: { cost: number; colors: Record<string, string> };
  donate: Record<string, { levels: number[]; discount: number; step: number }>;
}

/** Les millores d'una nau, que es paguen amb aigua de la reserva (el mèrit és la porta): més dipòsit, menys consum. */
export type Upgrade = 'tank' | 'engine';
export const UPGRADES: Upgrade[] = ['tank', 'engine'];

export const ECONOMY = economia as unknown as Economy;

export interface Water {
  reserve: number;
  /** El dipòsit de cada nau teva, per id (si no hi és, ple). */
  tanks: Record<string, number>;
  /** L'últim avís de dipòsit baix que s'ha dit (l'índex a `warn`), perquè no es repeteixi; -1: cap. */
  warned?: number;
  /** Les millores de cada nau teva, per id: el nivell de cada una (vegeu `Upgrade`). */
  upgrades?: Record<string, Partial<Record<Upgrade, number>>>;
}

/** L'aigua de la partida; les partides d'abans de l'aigua en reben una reserva raonable (més si ja havien jugat). */
export function waterOf(tp: Season): Water {
  if (!tp.water) tp.water = { reserve: tp.done.length ? ECONOMY.oldSaveReserve : ECONOMY.startReserve, tanks: {} };
  return tp.water;
}

const round = (x: number) => Math.round(x * 10) / 10;

/** Quantes tones hi caben, al dipòsit d'una classe (sense millores). */
export const tankSize = (cls: string) => ECONOMY.tank[cls] ?? 10;

/** El nivell d'una millora d'una nau teva (0, sense). */
export const upgradeLevel = (tp: Season, ship: { id: string }, u: Upgrade) => waterOf(tp).upgrades?.[ship.id]?.[u] ?? 0;

/** El que dona una millora al nivell que té la nau (0, res): +25 % de dipòsit, −15 % de consum... */
const upgradeStep = (tp: Season, ship: { id: string }, u: Upgrade) => {
  const l = upgradeLevel(tp, ship, u);
  return l ? (ECONOMY.upgrades[u].steps[l - 1] ?? 0) : 0;
};

/** Quantes tones hi caben, al dipòsit d'una nau teva (amb la millora del dipòsit). */
/** A la temporada 2 tot és més lluny: la Vet allarga els dipòsits de tota la flota (`tankLater`). */
const longer = (tp: Season) => (tp.done.includes(ECONOMY.tankLater.after) ? ECONOMY.tankLater.factor : 1);
export const capacity = (tp: Season, ship: { id: string; cls: string }) => round(tankSize(ship.cls) * longer(tp) * (1 + upgradeStep(tp, ship, 'tank')));

/** La millora següent d'una nau: què dona, què costa i quin mèrit cal; null, si ja és al màxim. */
export function nextUpgrade(tp: Season, ship: { id: string }, u: Upgrade): { level: number; max: number; step: number; cost: number; merit: number } | null {
  const d = ECONOMY.upgrades[u], l = upgradeLevel(tp, ship, u);
  if (l >= d.steps.length) return null;
  return { level: l + 1, max: d.steps.length, step: d.steps[l]!, cost: d.cost[l]!, merit: d.merit[l]! };
}

/** Compra la millora següent, si hi ha prou mèrit i prou reserva (mai no es deu res). Torna si s'ha comprat. */
export function buyUpgrade(tp: Season, ship: { id: string }, u: Upgrade): boolean {
  const n = nextUpgrade(tp, ship, u);
  const w = waterOf(tp);
  if (!n || tp.merit < n.merit || w.reserve < n.cost) return false;
  w.reserve = round(w.reserve - n.cost);
  ((w.upgrades ??= {})[ship.id] ??= {})[u] = n.level;
  return true;
}

/** El que hi ha al dipòsit d'una nau teva. */
export function tankOf(tp: Season, ship: { id: string; cls: string }): number {
  const size = capacity(tp, ship);
  return Math.min(size, waterOf(tp).tanks[ship.id] ?? size);
}

function setTank(tp: Season, ship: { id: string; cls: string }, v: number) {
  waterOf(tp).tanks[ship.id] = Math.max(0, Math.min(capacity(tp, ship), v));
}

/** Un valor per estació (amb el canvi d'«after» si ja s'ha fet aquella missió). */
function byStation(t: ByStation, station: string | null | undefined, done: string[], fallback = 1): number {
  const v = station ? t[station] : undefined;
  if (v === undefined) return fallback;
  if (typeof v === 'number') return v;
  for (const [m, x] of Object.entries(v.after ?? {})) if (done.includes(m)) return x;
  return v.value;
}

/** Quantes tones de reserva costa una tona al dipòsit, en aquesta estació. */
export const priceAt = (tp: Season, station: string) =>
  round(
    byStation(ECONOMY.price, station, tp.done) *
      (1 - (ECONOMY.donate[station]?.discount ?? 0) * donationLevel(tp, station)) *
      consequences().reduce((k, x) => k * (x.price?.[station] ?? x.price?.['*'] ?? 1), 1),
  );

/** El que han deixat les decisions de la història (`consequences` d'economia.json): les que valen ara (tasca 1197). */
const consequences = () => ECONOMY.consequences.filter(shown);
/** La part del dipòsit que a casa s'omple de franc. */
const homeFree = () => Math.max(ECONOMY.homeFree, ...consequences().map((x) => x.homeFree ?? 0));

// ─── En què es gasta la reserva, a part del dipòsit i les millores (tasca 1101) ───────────────────────────────────

/** Paga de la reserva, si n'hi ha prou (mai no es deu res). Torna si s'ha pagat. */
function pay(tp: Season, cost: number): boolean {
  const w = waterOf(tp);
  if (w.reserve < cost) return false;
  w.reserve = round(w.reserve - cost);
  return true;
}

/** Els mòduls que ven una estació. */
export const shopAt = (station: string) => ECONOMY.shop[station] ?? [];

/** Compra un mòdul de la botiga de l'estació: va a l'inventari. Torna si s'ha comprat. */
export function buyModule(tp: Season, station: string, module: string): boolean {
  const item = shopAt(station).find((x) => x.module === module);
  if (!item || !pay(tp, item.cost)) return false;
  tp.modules.push(module);
  return true;
}

/** Les pintures: el nom (la clau del text) i el color. La primera és la de la Confraria, la de sèrie. */
export const PAINTS = Object.entries(ECONOMY.paint.colors);

/** Pinta una nau teva (null o la primera, la de sèrie, de franc; les altres costen `paint.cost`). Torna si s'ha fet. */
export function buyPaint(tp: Season, ship: { paint?: string }, paint: string): boolean {
  const first = PAINTS[0]![0];
  if ((ship.paint ?? first) === paint || !ECONOMY.paint.colors[paint]) return false;
  if (paint !== first && !pay(tp, ECONOMY.paint.cost)) return false;
  if (paint === first) delete ship.paint;
  else ship.paint = paint;
  return true;
}

/** El color de la pintura d'una nau (el de sèrie, si no en té). */
export const paintColor = (ship: { paint?: string } | null | undefined) => ECONOMY.paint.colors[ship?.paint ?? ''] ?? PAINTS[0]![1];

/** Les tones donades a una estació, i el nivell (quants llindars de `donate` s'han passat). */
export const donatedAt = (tp: Season, station: string) => tp.donated?.[station] ?? 0;
export const donationLevel = (tp: Season, station: string) => (ECONOMY.donate[station]?.levels ?? []).filter((x) => donatedAt(tp, station) >= x).length;

/** Dona aigua de la reserva a una estació (`step` tones, o el que quedi). Torna el nivell nou si n'ha passat un, o null. */
export function donate(tp: Season, station: string): { given: number; level: number | null } {
  const d = ECONOMY.donate[station];
  const v = Math.min(d?.step ?? 0, waterOf(tp).reserve);
  if (!d || v <= 0 || !pay(tp, v)) return { given: 0, level: null };
  const before = donationLevel(tp, station);
  (tp.donated ??= {})[station] = round(donatedAt(tp, station) + v);
  const after = donationLevel(tp, station);
  return { given: v, level: after > before ? after : null };
}

/**
 * Si volar en aquesta missió (o lliure, sense) gasta aigua: no al simulador ni als racons, ni a la primera sessió (fins
 * que s'ha fet la missió `storyFreeUntil` de la història, ni els viatges d'entremig). Tampoc el viatge (`trip`) cap a
 * una missió de la història que et posa la nau («El pas», amb la Vespa): no l'has triada tu, i amb el seu dipòsit no
 * hi arribaries (tasca 1114).
 */
export function burns(tp: Season, m: Mission | null, sim: boolean, trip: Mission | null = null): boolean {
  if (sim || tp.next <= ECONOMY.storyFreeUntil) return false;
  if (!m) return !(trip?.type === 'story' && trip.ship.classes?.length);
  if (m.simulator || m.corner) return false;
  return !(m.type === 'story' && m.number <= ECONOMY.storyFreeUntil);
}

/** Les tones per km que gasta una nau (amb les millores de motor), sense turbo ni creuer. */
export function burnRate(tp: Season, ship: { id: string; cls: string }): number {
  return (ECONOMY.burn[ship.cls] ?? ECONOMY.burn.default ?? 0.22) * (1 - upgradeStep(tp, ship, 'engine'));
}

/**
 * Crema l'aigua d'haver volat `meters` (amb una càrrega `load`, 1 sense). Torna l'avís que toca dir ara, si n'hi ha
 * (l'índex a `warn`: 0 el primer, el 25 %), o null. Quan es torna a omplir per sobre d'un avís, es pot tornar a dir.
 */
export function burn(tp: Season, ship: { id: string; cls: string }, meters: number, load = 1): number | null {
  const w = waterOf(tp);
  const rate = burnRate(tp, ship);
  const left = tankOf(tp, ship) - (meters / 1000) * rate * load;
  setTank(tp, ship, left);
  const part = Math.max(0, left) / capacity(tp, ship);
  let k = -1;
  ECONOMY.warn.forEach((x, i) => {
    if (part <= x) k = i;
  });
  const before = w.warned ?? -1;
  if (k < before) w.warned = k;
  if (k > before) {
    w.warned = k;
    return k;
  }
  return null;
}

/** Si la nau va sense aigua (el motor de reserva). */
export const empty = (tp: Season, ship: { id: string; cls: string }) => tankOf(tp, ship) <= 0.001;

/**
 * Omplir el dipòsit en una estació: quantes tones hi cabrien, quantes en pots pagar, i què costa. A l'estació de casa,
 * fins a `homeFree` no costa res.
 */
export function fillQuote(tp: Season, ship: { id: string; cls: string }, station: string): { add: number; cost: number; free: number } {
  const size = capacity(tp, ship), now = tankOf(tp, ship);
  const free = station === ECONOMY.home ? Math.max(0, size * homeFree() - now) : 0;
  const price = priceAt(tp, station);
  const paid = Math.min(size - now - free, waterOf(tp).reserve / price);
  return { add: round(free + Math.max(0, paid)), cost: round(Math.max(0, paid) * price), free: round(free) };
}

/** Omple el dipòsit tant com es pugui pagar (vegeu `fillQuote`). */
export function fill(tp: Season, ship: { id: string; cls: string }, station: string) {
  const q = fillQuote(tp, ship, station);
  const w = waterOf(tp);
  w.reserve = round(Math.max(0, w.reserve - q.cost));
  setTank(tp, ship, tankOf(tp, ship) + q.add);
}

/** Un encàrrec que paga el client (encarrecs.ts), o una missió de la història: el dipòsit ple, de franc. */
export function fillFree(tp: Season, ship: { id: string; cls: string }) {
  setTank(tp, ship, capacity(tp, ship));
}

/** Torna el dipòsit a `tons`, si ara n'hi ha menys (mai no en treu): una missió que es torna a començar. */
export function refillTo(tp: Season, ship: { id: string; cls: string }, tons: number) {
  if (tankOf(tp, ship) < tons) setTank(tp, ship, tons);
}

/**
 * La mànega de la Cantimplora (tasca 1096): mentre hi estàs acoblada, el dipòsit s'omple de franc, ple en `seconds`.
 * Torna si ha posat aigua.
 */
export function hoseFill(tp: Season, ship: { id: string; cls: string }, dt: number, seconds = 3): boolean {
  const cap = capacity(tp, ship), now = tankOf(tp, ship);
  if (now >= cap) return false;
  setTank(tp, ship, Math.min(cap, now + (cap / seconds) * dt));
  return true;
}

/**
 * El dipòsit de l'òrbita d'Aqua (tasca 1190): les naus grosses, que no poden baixar al port, hi carreguen aigua. Es paga
 * amb la reserva, al preu del port; sense reserva, només fins a `homeFree`. Torna les tones que hi ha posat en `dt`.
 */
export function orbitFill(tp: Season, ship: { id: string; cls: string }, dt: number): number {
  const o = ECONOMY.orbitFill, w = waterOf(tp), cap = capacity(tp, ship), now = tankOf(tp, ship);
  const price = priceAt(tp, o.price), step = Math.min(cap - now, (cap / o.seconds) * dt);
  if (step <= 0) return 0;
  const paid = w.reserve >= step * price;
  if (!paid && now >= cap * ECONOMY.homeFree) return 0;
  if (paid) w.reserve -= step * price;
  setTank(tp, ship, now + step);
  return step;
}

/**
 * El que és de franc en arribar a una estació: a casa, el dipòsit fins a `homeFree`, sempre; a les altres, també, si la
 * reserva no arriba per pagar-ho. Així ningú no es queda mai en terra (i no es deu res). Torna amb quanta aigua has
 * arribat i quanta se n'hi ha posat, per dir-ho a l'hangar; null, si no calia.
 */
export function homeTopUp(tp: Season, ship: { id: string; cls: string }, station: string): TopUp | null {
  const want = capacity(tp, ship) * (station === ECONOMY.home ? homeFree() : ECONOMY.homeFree), now = tankOf(tp, ship);
  if (now >= want) return null;
  if (station !== ECONOMY.home && waterOf(tp).reserve >= (want - now) * priceAt(tp, station)) return null;
  setTank(tp, ship, want);
  // (la resta dels valors arrodonits, perquè la suma quadri amb el dipòsit que es veu)
  const add = round(round(want) - round(now));
  return add > 0 ? { ship: ship.id, had: now, add } : null;
}

/** L'aigua de franc que s'ha posat en arribar a una estació (vegeu `homeTopUp`). */
export interface TopUp {
  ship: string;
  had: number;
  add: number;
}

/**
 * El que paga una missió feta, en aigua. Els encàrrecs: el que diu la missió (`water`), o, si és generat, la base, la
 * ruta, el risc i la feina neta; i per l'escassetat de l'estació on es cobra. La història, a partir de les que gasten,
 * una mica. El simulador i els racons, res.
 */
export function payOf(tp: Season, m: Mission, opts: { seen: number; km?: number; risky?: boolean; bonus?: number }): number {
  if (m.simulator || m.corner) return 0;
  // (i el que una decisió hi afegeix: vendre el Tresorer)
  if (m.type === 'story') return (m.number > ECONOMY.storyFreeUntil ? ECONOMY.storyPay : 0) + consequences().reduce((n, x) => n + (x.pay?.mission === m.id ? x.pay.water : 0), 0);
  const j = ECONOMY.jobs;
  const byHand = m.daily ? (j.daily[(m.difficulty ?? 3) - 1] ?? j.handmade) : j.handmade;
  let v = m.water ?? (opts.km !== undefined ? j.base + opts.km * j.perKm + (opts.risky ? j.risk : 0) : byHand);
  if (opts.risky && opts.seen === 0) v += j.clean;
  // (amb pressa, paga més; si arribes tard, no paga: vegeu `limit`)
  if (m.generated === 'urgent') v += j.urgent;
  // (la part de l'aigua que has portat, als encàrrecs d'aigua)
  v += opts.bonus ?? 0;
  return round(v * byStation(j.pay, m.payAt ?? m.station, tp.done));
}

/** Cobrar: va a la reserva. */
export function earn(tp: Season, v: number) {
  const w = waterOf(tp);
  w.reserve = round(w.reserve + v);
}

/** La part del dipòsit (0–1) en %, per escriure-la: només és 0 si és buit de debò. */
export const percent = (part: number) => (part <= 0 ? 0 : Math.max(1, Math.round(part * 100)));

/** Les tones, per escriure-les («3,5 t»). */
export const tones = (v: number, lang: string) => `${round(v).toLocaleString(lang, { maximumFractionDigits: 1 })} t`;
