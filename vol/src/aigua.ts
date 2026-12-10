/**
 * L'aigua és la moneda i el combustible (tasca 1088). Tot en tones; els números, a game/economia.json.
 *
 * - **El dipòsit** de cada nau teva (`season.water.tanks`, per id; si no hi és, ple) es buida volant: tones per
 *   quilòmetre, segons la classe i la càrrega. Buit, el motor de reserva: lent, sense turbo ni creuer, però arriba.
 * - **La reserva** de la flota (`season.water.reserve`) és per pagar: omplir el dipòsit a una estació (al seu preu) i
 *   comprar. Els encàrrecs la fan créixer; la història, una mica (i les primeres missions no gasten res).
 * - **Mai no es deu res, i ningú no s'encalla:** a l'estació de casa el dipòsit s'omple de franc fins a una part, el
 *   motor de reserva porta a qualsevol lloc, i si demanes que et vingui a buscar la Cantimplora, no costa aigua: només
 *   l'encàrrec que feies.
 */
import economia from '../../game/economia.json';
import type { Mission } from './mission';
import type { Season } from './partida';

/** Un valor per estació que pot canviar quan ja s'ha fet una missió («after»: p. ex. quan torna a ploure a Alena). */
type ByStation = Record<string, number | { value: number; after?: Record<string, number> }>;

interface Economy {
  tank: Record<string, number>;
  burn: Record<string, number>;
  reserveEngine: number;
  home: string;
  homeFree: number;
  warn: number[];
  startReserve: number;
  oldSaveReserve: number;
  storyFreeUntil: number;
  storyPay: number;
  price: ByStation;
  jobs: { handmade: number; base: number; perKm: number; risk: number; clean: number; pay: ByStation };
}

export const ECONOMY = economia as unknown as Economy;

export interface Water {
  reserve: number;
  /** El dipòsit de cada nau teva, per id (si no hi és, ple). */
  tanks: Record<string, number>;
  /** L'últim avís de dipòsit baix que s'ha dit (l'índex a `warn`), perquè no es repeteixi; -1: cap. */
  warned?: number;
}

/** L'aigua de la partida; les partides d'abans de l'aigua en reben una reserva raonable (més si ja havien jugat). */
export function waterOf(tp: Season): Water {
  if (!tp.water) tp.water = { reserve: tp.done.length ? ECONOMY.oldSaveReserve : ECONOMY.startReserve, tanks: {} };
  return tp.water;
}

const round = (x: number) => Math.round(x * 10) / 10;

/** Quantes tones hi caben, al dipòsit d'una classe. */
export const tankSize = (cls: string) => ECONOMY.tank[cls] ?? 10;

/** El que hi ha al dipòsit d'una nau teva. */
export function tankOf(tp: Season, ship: { id: string; cls: string }): number {
  return Math.min(tankSize(ship.cls), waterOf(tp).tanks[ship.id] ?? tankSize(ship.cls));
}

function setTank(tp: Season, ship: { id: string; cls: string }, v: number) {
  waterOf(tp).tanks[ship.id] = Math.max(0, Math.min(tankSize(ship.cls), v));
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
export const priceAt = (tp: Season, station: string) => byStation(ECONOMY.price, station, tp.done);

/**
 * Si volar en aquesta missió (o lliure, sense) gasta aigua: no al simulador ni als racons, ni a la primera sessió (fins
 * que s'ha fet la missió `storyFreeUntil` de la història, ni els viatges d'entremig).
 */
export function burns(tp: Season, m: Mission | null, sim: boolean): boolean {
  if (sim || tp.next <= ECONOMY.storyFreeUntil) return false;
  if (!m) return true;
  if (m.simulator || m.corner) return false;
  return !(m.type === 'story' && m.number <= ECONOMY.storyFreeUntil);
}

/**
 * Crema l'aigua d'haver volat `meters` (amb una càrrega `load`, 1 sense). Torna l'avís que toca dir ara, si n'hi ha
 * (l'índex a `warn`: 0 el primer, el 25 %), o null. Quan es torna a omplir per sobre d'un avís, es pot tornar a dir.
 */
export function burn(tp: Season, ship: { id: string; cls: string }, meters: number, load = 1): number | null {
  const w = waterOf(tp);
  const rate = ECONOMY.burn[ship.cls] ?? ECONOMY.burn.default ?? 0.3;
  const left = tankOf(tp, ship) - (meters / 1000) * rate * load;
  setTank(tp, ship, left);
  const part = Math.max(0, left) / tankSize(ship.cls);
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
  const size = tankSize(ship.cls), now = tankOf(tp, ship);
  const free = station === ECONOMY.home ? Math.max(0, size * ECONOMY.homeFree - now) : 0;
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

/** Un encàrrec que paga el client (encarrecs.ts): el dipòsit ple, de franc. */
export function fillFree(tp: Season, ship: { id: string; cls: string }) {
  setTank(tp, ship, tankSize(ship.cls));
}

/** El que és de franc a casa (en arribar-hi): el dipòsit fins a `homeFree`. */
export function homeTopUp(tp: Season, ship: { id: string; cls: string }, station: string) {
  if (station !== ECONOMY.home) return;
  const size = tankSize(ship.cls);
  if (tankOf(tp, ship) < size * ECONOMY.homeFree) setTank(tp, ship, size * ECONOMY.homeFree);
}

/**
 * El que paga una missió feta, en aigua. Els encàrrecs: el que diu la missió (`water`), o, si és generat, la base, la
 * ruta, el risc i la feina neta; i per l'escassetat de l'estació on es cobra. La història, a partir de les que gasten,
 * una mica. El simulador i els racons, res.
 */
export function payOf(tp: Season, m: Mission, opts: { seen: number; km?: number; risky?: boolean; bonus?: number }): number {
  if (m.simulator || m.corner) return 0;
  if (m.type === 'story') return m.number > ECONOMY.storyFreeUntil ? ECONOMY.storyPay : 0;
  const j = ECONOMY.jobs;
  let v = m.water ?? (opts.km !== undefined ? j.base + opts.km * j.perKm + (opts.risky ? j.risk : 0) : j.handmade);
  if (opts.risky && opts.seen === 0) v += j.clean;
  // (la part de l'aigua que has portat, als encàrrecs d'aigua)
  v += opts.bonus ?? 0;
  return round(v * byStation(j.pay, m.station, tp.done));
}

/** Cobrar: va a la reserva. */
export function earn(tp: Season, v: number) {
  const w = waterOf(tp);
  w.reserve = round(w.reserve + v);
}

/** Les tones, per escriure-les («3,5 t»). */
export const tones = (v: number, lang: string) => `${round(v).toLocaleString(lang, { maximumFractionDigits: 1 })} t`;
