/**
 * La taula de canvi (temporada 2): una cosa per una altra. Cada estació fa uns materials i en vol uns altres
 * (game/comerc.json); a l'hangar, a la pestanya Canvi, es fa el tracte amb el que porta la nau a la bodega. El que
 * dones i el que prens es valoren en tones d'aigua; la diferència la paga la reserva, o hi va (l'aigua es queda com
 * era: el combustible i la reserva). Cada material va en una caixa, i cada caixa ocupa un contenidor de la bodega
 * (`hold`): amb una nau grossa, hi cap més.
 *
 * Les existències de cada estació es mouen: el que hi portes en fa baixar el valor, el que t'emportes el fa pujar, i
 * a poc a poc tornen al que l'estació vol tenir (`regen`, per hora de rellotge: la part que s'hi acosta).
 */
import comercJson from '../../game/comerc.json';
import { shipSpec, type OwnShip } from './flota';
import type { Season } from './partida';
import { waterOf } from './aigua';

interface Good {
  value: number;
  target: number;
  make?: boolean;
}
interface Comerc {
  from: string;
  materials: string[];
  colors: Record<string, string>;
  spread: number;
  regen: number;
  load: number;
  markets: Record<string, Record<string, Good>>;
  contraband: string[];
  /** Les naus que es construeixen (el Rorqual): a quina estació, després de quina missió, i amb quins materials. */
  builds: Record<string, { at: string; after: string; needs: Record<string, number> }>;
}
export const COMERC = comercJson as unknown as Comerc;
export const MATERIALS = COMERC.materials;
/** Si un material és contraban (l'escàner de les barreres el busca). */
export const isContraband = (id: string) => COMERC.contraband.includes(id);

/** Un tracte: quantes caixes de cada material dones (a l'estació) i quantes en prens. */
export interface Deal {
  give: Record<string, number>;
  take: Record<string, number>;
}

const round = (x: number) => Math.round(x * 10) / 10;

/** Si la taula de canvi ja hi és (la temporada 2: després de `from`) i l'estació en té. */
export const tradeOpen = (tp: Season, station: string) => tp.done.includes(COMERC.from) && !!COMERC.markets[station];

/** El que hi ha a la bodega d'una nau. */
export const cargoOf = (ship: OwnShip): Record<string, number> => (ship.cargo ??= {});
/** Quantes caixes porta. */
export const boxes = (ship: OwnShip) => Object.values(ship.cargo ?? {}).reduce((a, b) => a + b, 0);
/** Quantes n'hi caben (els contenidors de la bodega, amb els mòduls). */
export const holdOf = (ship: OwnShip) => shipSpec(ship.cls, ship.modules, ship.cars).extras.hold;
/** Com pesa la bodega (1, buida): a l'espai gasta més aigua, i a la superfície cau més de pressa. */
export const cargoLoad = (ship: OwnShip) => {
  const h = holdOf(ship);
  return h > 0 ? 1 + COMERC.load * Math.min(1, boxes(ship) / h) : 1;
};

/** El mercat d'una estació: les existències, refetes fins ara (`at`: l'últim cop, en ms). */
export function marketOf(tp: Season, station: string): Record<string, number> {
  const goods = COMERC.markets[station] ?? {};
  const all = (tp.markets ??= {});
  const now = Date.now();
  const m = (all[station] ??= { stock: Object.fromEntries(Object.entries(goods).map(([k, g]) => [k, g.target])), at: now });
  const hours = Math.max(0, now - m.at) / 3600000;
  if (hours > 0) {
    const k = 1 - Math.pow(1 - COMERC.regen, hours);
    for (const [id, g] of Object.entries(goods)) {
      const s = m.stock[id] ?? g.target;
      m.stock[id] = s + (g.target - s) * k;
    }
    m.at = now;
  }
  return m.stock;
}

/** El que val una caixa a l'estació, amb aquestes existències (en tones d'aigua). */
function worth(g: Good, stock: number): number {
  return g.value * Math.min(2.5, Math.max(0.5, Math.sqrt(g.target / Math.max(stock, 0.5))));
}

/** El que et paga l'estació per la caixa següent que hi deixes (null si no en vol). */
export function bidOf(tp: Season, station: string, id: string, extra = 0): number | null {
  const g = COMERC.markets[station]?.[id];
  if (!g) return null;
  return round(worth(g, marketOf(tp, station)[id]! + extra + 0.5) * (1 - COMERC.spread / 2));
}

/** El que et costa la caixa següent que prens (null si no en té). */
export function askOf(tp: Season, station: string, id: string, extra = 0): number | null {
  const g = COMERC.markets[station]?.[id];
  const s = marketOf(tp, station)[id];
  if (!g || s === undefined || s - extra < 1) return null;
  return round(worth(g, s - extra - 0.5) * (1 + COMERC.spread / 2));
}

/** Si l'estació en fa (n'hi ha molt i val poc). */
export const makes = (station: string, id: string) => !!COMERC.markets[station]?.[id]?.make;

/** Quant val el tracte: el que dones, el que prens, i la diferència (positiva: te la paguen; negativa: la pagues). */
export function valueOf(tp: Season, station: string, deal: Deal): { give: number; take: number; balance: number } {
  let give = 0, take = 0;
  for (const [id, n] of Object.entries(deal.give)) for (let i = 0; i < n; i++) give += bidOf(tp, station, id, i) ?? 0;
  for (const [id, n] of Object.entries(deal.take)) for (let i = 0; i < n; i++) take += askOf(tp, station, id, i) ?? 0;
  return { give: round(give), take: round(take), balance: round(give - take) };
}

/** Per què no es pot fer el tracte (una clau de text), o null si es pot. */
export function dealProblem(tp: Season, station: string, ship: OwnShip, deal: Deal): string | null {
  const n = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  if (!n(deal.give) && !n(deal.take)) return 'empty';
  if (boxes(ship) - n(deal.give) + n(deal.take) > holdOf(ship)) return 'full';
  if (valueOf(tp, station, deal).balance < 0 && waterOf(tp).reserve < -valueOf(tp, station, deal).balance) return 'water';
  return null;
}

/**
 * Carrega a la bodega les caixes d'una missió (`Effect.cargo`), les que hi càpiguen, a més de les que ja hi duies (`own`):
 * en tornar a començar la missió no se n'hi afegeixen d'altres.
 */
export function loadCargo(ship: OwnShip, r: Record<string, number>) {
  const cargo = cargoOf(ship), hold = holdOf(ship);
  const own = (ship.own ??= {});
  for (const [id, n] of Object.entries(r)) {
    const mine = (own[id] ??= cargo[id] ?? 0);
    const add = Math.min(Math.max(0, mine + n - (cargo[id] ?? 0)), hold - boxes(ship));
    if (add > 0) cargo[id] = (cargo[id] ?? 0) + add;
  }
}

/** Lliura el que una missió t'havia carregat: et quedes el que ja era teu i, com a molt, `n` caixes més (`Effect.unload`). */
export function unloadCargo(ship: OwnShip, r: Record<string, number>) {
  const cargo = cargoOf(ship);
  for (const [id, n] of Object.entries(r)) {
    cargo[id] = Math.min(cargo[id] ?? 0, (ship.own?.[id] ?? 0) + n);
    if (!cargo[id]) delete cargo[id];
    if (ship.own) delete ship.own[id];
  }
}

/** S'ha deixat la missió: el que t'havia carregat es torna. */
export function returnLent(tp: Season) {
  for (const n of tp.fleet) {
    if (n.own) unloadCargo(n, Object.fromEntries(Object.keys(n.own).map((id) => [id, 0])));
    delete n.own;
  }
}

/**
 * El delme d'un peatge: la Kessel es queda 1 de cada `every` caixes (almenys una, si en portes), de les que més en
 * portes. Torna quantes se n'ha quedat.
 */
export function takeTithe(ship: OwnShip, every: number): number {
  const cargo = cargoOf(ship);
  // (el contraban no: aquest el busca l'escàner, i el que el doble fons amaga no es veu)
  const legal = () => Object.entries(cargo).filter(([id]) => !isContraband(id));
  const count = legal().reduce((a, [, n]) => a + n, 0);
  let n = count > 0 ? Math.max(1, Math.floor(count / every)) : 0;
  const taken = n;
  while (n-- > 0) {
    const [id] = legal().sort((a, b) => b[1] - a[1])[0]!;
    cargo[id] = cargo[id]! - 1;
    if (cargo[id]! <= 0) delete cargo[id];
  }
  return taken;
}

/** Fa el tracte: les caixes canvien de lloc i la diferència va a la reserva (o en surt). Torna si s'ha fet. */
export function trade(tp: Season, station: string, ship: OwnShip, deal: Deal): boolean {
  if (dealProblem(tp, station, ship, deal)) return false;
  const v = valueOf(tp, station, deal);
  const stock = marketOf(tp, station), cargo = cargoOf(ship);
  for (const [id, k] of Object.entries(deal.give)) {
    if (!k) continue;
    cargo[id] = (cargo[id] ?? 0) - k;
    if (cargo[id]! <= 0) delete cargo[id];
    stock[id] = (stock[id] ?? 0) + k;
  }
  for (const [id, k] of Object.entries(deal.take)) {
    if (!k) continue;
    cargo[id] = (cargo[id] ?? 0) + k;
    stock[id] = (stock[id] ?? 0) - k;
  }
  const w = waterOf(tp);
  w.reserve = round(w.reserve + v.balance);
  return true;
}

// ─── Les naus que es construeixen (el Rorqual, temporada 2) ────────────────────

/** Les construccions que es poden fer en aquesta estació ara (la missió feta, i la nau encara no és teva). */
export function buildsAt(tp: Season, station: string): string[] {
  return Object.entries(COMERC.builds ?? {})
    .filter(([cls, b]) => b.at === station && tp.done.includes(b.after) && !tp.fleet.some((n) => n.cls === cls))
    .map(([cls]) => cls);
}

/** El que ja s'ha lliurat per a una construcció (caixes de cada material). */
export const builtOf = (tp: Season, cls: string): Record<string, number> => ((tp.built ??= {})[cls] ??= {});

/** El que falta per acabar una construcció (només els materials que hi falten). */
export function buildMissing(tp: Season, cls: string): Record<string, number> {
  const b = COMERC.builds[cls], have = builtOf(tp, cls), out: Record<string, number> = {};
  for (const [m, n] of Object.entries(b?.needs ?? {})) if ((have[m] ?? 0) < n) out[m] = n - (have[m] ?? 0);
  return out;
}

/**
 * Lliura per a una construcció les caixes que hi fan falta de la bodega de `ship`. Si ja no en falta cap, la nau és
 * teva (aparcada a l'estació). Torna quantes caixes s'han lliurat i si s'ha acabat.
 */
export function deliverBuild(tp: Season, cls: string, ship: OwnShip): { given: number; done: boolean } {
  const b = COMERC.builds[cls];
  if (!b) return { given: 0, done: false };
  const have = builtOf(tp, cls), cargo = cargoOf(ship);
  let given = 0;
  for (const [m, n] of Object.entries(buildMissing(tp, cls))) {
    const k = Math.min(n, cargo[m] ?? 0);
    if (!k) continue;
    have[m] = (have[m] ?? 0) + k;
    cargo[m]! -= k;
    if (!cargo[m]) delete cargo[m];
    given += k;
  }
  const done = !Object.keys(buildMissing(tp, cls)).length;
  if (done) {
    let k = tp.fleet.length + 1;
    while (tp.fleet.some((n) => n.id === `n${k}`)) k++;
    tp.fleet.push({ id: `n${k}`, cls, at: b.at, modules: [] });
  }
  return { given, done };
}
