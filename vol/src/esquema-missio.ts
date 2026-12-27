/**
 * L'esquema d'una missió tal com és al JSON (game/missions, game/simulator, game/corners, game/drafts): la forma
 * de `Mission` (mission.ts) sense els textos, que hi posa `withText` (partida.ts). És estricte: una clau que no hi és
 * (un error de picar, o una que s'ha inventat el dissenyador) no passa.
 *
 * No va al joc (el joc ja confia en les seves dades): el fan servir els scripts (scripts/missions.ts, que les valida, i
 * scripts/dissenya.ts, el dissenyador). A sota de tot, una comprovació de tipus: si es canvia `Mission` i no l'esquema
 * (o al revés), `tsc` (npm run build) s'hi queixa.
 */
import { z } from 'zod';
import type { Ability, Size } from './flota';
import type { Mission } from './mission';

const id = z.string().min(1);
const ids = z.array(id);
const secs = z.number().nonnegative();

export const ABILITIES = ['tow', 'strong-tow', 'cargo', 'heal', 'stealth', 'sting', 'gaps', 'hose', 'cannons', 'guns', 'clouds'] as const satisfies readonly Ability[];
export const SIZES = ['small', 'medium', 'large'] as const satisfies readonly Size[];

const State = z.record(z.string(), z.union([z.string(), z.boolean()]));
const o = z.strictObject;

/** Una condició (vegeu `Cond` a mission.ts): una clau principal diu de quin tipus és. */
export type CondJson = Mission['phases'][number]['doneWhen'] & {};
export const Cond: z.ZodType<CondJson> = z.lazy(() =>
  z.union([
    o({ zone: id, who: z.enum(['player', 'anyone']).optional() }),
    o({ wavesDone: z.literal(true) }),
    o({ interaction: id }),
    o({ interactions: z.number().int().positive() }),
    o({ beaconLight: id, lessThan: z.number().optional(), atLeast: z.number().optional() }),
    o({ rings: id, atLeast: z.number().int().positive().optional() }),
    o({ pieces: id, atLeast: z.number().int().positive().optional() }),
    o({ measure: id, seconds: secs }),
    o({ land: id, speed: z.number().positive().optional() }),
    o({ berth: id }),
    o({ dock: id, seconds: secs.optional() }),
    o({ hidden: secs }),
    o({ towing: id }),
    o({ state: id, is: z.string().optional() }),
    o({ time: secs }),
    o({ stunned: z.number().int().positive() }),
    o({ clearRocks: id }),
    o({ destroyed: id, atLeast: z.number().int().positive().optional() }),
    o({ surface: id }),
    o({ landSurface: id, seconds: secs.optional() }),
    o({ hull: z.number().min(0).max(1) }),
    o({ alarm: z.literal(true) }),
    o({ arrived: id }),
    o({ spotted: id }),
    o({ near: id, distance: z.number().positive() }),
    o({ faster: z.number().positive() }),
    o({ radioQuiet: z.literal(true) }),
    o({ cars: z.number().int().nonnegative() }),
    o({ lost: id, atLeast: z.number().int().positive() }),
    o({ all: z.array(Cond).min(1) }),
    o({ any: z.array(Cond).min(1) }),
    o({ not: Cond }),
  ]),
);

export const Effect = z.union([
  o({ radio: ids }),
  o({ beaconLight: id, set: z.number().optional(), add: z.number().optional() }),
  o({ give: o({ merit: z.number().int().optional(), module: id.optional(), waterPerCar: z.number().positive().optional() }) }),
  o({ setState: State }),
  o({ hide: id }),
  o({ repair: z.number().min(0).max(1) }),
  o({ headlamp: z.boolean() }),
  o({ cargo: z.record(z.string(), z.number().int().positive()) }),
  o({ unload: z.record(z.string(), z.number().int().nonnegative()) }),
  o({ tithe: z.number().int().min(2) }),
  o({ board: id }),
  o({ notoriety: z.number().int() }),
  o({ train: z.number().int().positive() }),
]);
const effects = z.array(Effect);

const Mover = o({ id, ship: id, team: z.enum(['junta', 'draga']), route: id, throttle: z.number().min(0).max(1), pilot: id.optional(), watch: z.number().positive().optional(), gap: z.number().optional(), side: z.number().optional(), keep: z.boolean().optional() });

const Wave = o({
  at: secs,
  ships: z.record(z.string(), z.number().int().positive()),
  from: id,
  attitude: z.enum(['attack', 'watch', 'patrol']).optional(),
  when: Cond.optional(),
});

const Target = o({
  id,
  place: id,
  hp: z.number().positive(),
  radius: z.number().positive().optional(),
  model: id.optional(),
  facing: id.optional(),
  move: o({ amp: z.tuple([z.number(), z.number(), z.number()]), period: z.number().positive(), phase: z.number().optional() }).optional(),
});

const Choice = o({ options: z.array(o({ setState: State.optional(), radio: ids.optional(), goTo: id.optional() })).min(2) });

const MissionObject = o({ id, model: id, place: id, until: id.optional(), facing: id.optional() });

const Parked = o({ ship: id, place: id, facing: id, near: id.optional(), flight: o({ speed: z.number(), radius: z.number() }).optional() });

const During = o({ at: secs.optional(), when: Cond.optional(), radio: ids.optional(), effects: effects.optional(), once: z.boolean().optional() });

const Endless = o({
  first: secs,
  every: secs,
  min: secs,
  faster: secs,
  grow: z.number().int().positive(),
  max: z.number().int().positive(),
  distance: z.number().positive(),
  types: z.array(o({ at: secs, type: id })).optional(),
});

export const Phase = o({
  id,
  rings: id.optional(),
  movers: z.array(Mover).optional(),
  scan: id.optional(),
  drift: o({ toward: id, speed: z.number() }).optional(),
  breakdown: o({ maxSpeed: z.number().positive() }).optional(),
  disguise: z.number().positive().optional(),
  load: z.number().optional(),
  pieces: id.optional(),
  tow: id.optional(),
  action: id.optional(),
  maxSpeed: z.number().positive().optional(),
  choice: Choice.optional(),
  doneWhen: Cond.optional(),
  next: id.optional(),
  end: z.boolean().optional(),
  waves: z.array(Wave).optional(),
  endless: Endless.optional(),
  during: z.array(During).optional(),
  failWhen: Cond.optional(),
  respawn: id.optional(),
  retreatAll: z.boolean().optional(),
  towCruise: z.number().positive().optional(),
  cutTow: z.boolean().optional(),
  limit: o({ seconds: z.number().positive(), radio: ids.optional() }).optional(),
  onFail: o({ radio: ids.optional(), effects: effects.optional(), backTo: id, leave: id.optional() }).optional(),
  onEnd: effects.optional(),
});

const Slot = o({
  role: id,
  bot: id.nullable(),
  ship: id.optional(),
  follow: z.literal('phase').optional(),
  lost: id.optional(),
  joins: id.optional(),
  radio: ids.optional(),
});

/** Les famílies dels encàrrecs: què s'hi fa, sobretot (vegeu `Mission.family`). */
export const FAMILIES = ['sting', 'tow', 'water', 'stealth', 'measure', 'people', 'pieces', 'escort', 'courier', 'race', 'guns', 'repair', 'decoy'] as const;

export const MissionSchema = o({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'l’id és en anglès, en minúscules i amb guionets'),
  season: id,
  number: z.number().int().nonnegative(),
  type: z.enum(['story', 'job']).optional(),
  station: id.optional(),
  thread: id.optional(),
  requires: o({ missions: ids.optional(), merit: z.number().int().optional(), before: ids.optional() }).optional(),
  family: z.enum(FAMILIES).optional(),
  simulator: o({ gold: secs, silver: secs, bronze: secs, merit: z.number().int().optional(), survival: z.boolean().optional() }).optional(),
  corner: o({ module: id.optional(), gold: secs }).optional(),
  meet: id.optional(),
  call: ids.optional(),
  callReady: ids.optional(),
  callOwn: ids.optional(),
  start: o({ place: id, facing: id, radio: ids.optional(), effects: effects.optional() }),
  key: ids.optional(),
  endsHere: z.boolean().optional(),
  presentation: o({ place: id.optional(), size: z.number().positive().optional() }).optional(),
  ship: o({ level: z.number().int().min(1), classes: ids.optional(), needs: z.array(z.enum(ABILITIES)).optional(), maxSize: z.enum(SIZES).optional() }),
  slots: z.array(Slot).min(1),
  weapons: z.boolean().optional(),
  flight: z.enum(['assist', 'free']).optional(),
  surface: o({ planet: id, weather: z.enum(['wet', 'dry']), arrive: o({ from: z.tuple([z.number(), z.number(), z.number()]), look: id }).optional() }).optional(),
  targets: z.array(Target).optional(),
  parked: z.array(Parked).optional(),
  objects: z.array(MissionObject).optional(),
  phases: z.array(Phase).min(1),
  onEnd: effects,
  respawn: id.optional(),
  generated: z.string().optional(),
  daily: id.optional(),
  km: z.number().optional(),
  dest: id.optional(),
  carry: z.number().optional(),
  payAt: id.optional(),
  prepaid: z.boolean().optional(),
  water: z.number().optional(),
  length: z.enum(['short', 'medium', 'long']).optional(),
  minutes: z.tuple([z.number(), z.number()]).optional(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  acts: z.array(o({ id, from: id, radio: ids.optional() })).optional(),
  blindEye: o({ when: Cond, phases: ids, radio: ids, seconds: secs }).optional(),
  show: z.array(o({ state: id })).optional(),
});

export type MissionJson = z.infer<typeof MissionSchema>;

// ─── Que l'esquema i `Mission` diguin el mateix ──────────────────────────────

/** Els camps que no són al JSON: els textos (i les seves claus) que hi posa `withText`. */
type Injected = 'title' | 'summary' | 'objective' | 'actionText' | 'name' | 'phrase' | 'question' | 'text' | 'label';
type DeepOmit<T> = T extends readonly unknown[] ? { [K in keyof T]: DeepOmit<T[K]> } : T extends object ? { [K in keyof T as K extends Injected ? never : K]: DeepOmit<T[K]> } : T;
type MissionFile = DeepOmit<Mission>;
/** Cada missió que accepta l'esquema és una `Mission`, i cada `Mission` és una que l'esquema accepta. */
export type _SchemaMatches = [MissionJson extends MissionFile ? true : never, MissionFile extends MissionJson ? true : never];
const _check: _SchemaMatches = [true, true];
void _check;
