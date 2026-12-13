/**
 * El que es troba volant pel món, sense que cap missió t'ho demani (game/world/<zona>.json):
 *   - Gotes (`drops`): petits bidons d'aigua amagats entre les roques. Es recullen passant-hi a tocar. La Vet te'n
 *     canvia tres per un pedaç a la nau (en qualsevol hangar).
 *   - Gravacions (`recordings`): caixes negres, ràdios velles, balises. E, i la ràdio les diu (`radio`: les línies; el
 *     text a game/text/<idioma>/recordings/<id>.json). Al quadern es tornen a escoltar.
 *   - Racons (`corners`): un repte de vol de 1–3 minuts (game/corners/<id>.json) que comença allà on és, amb una llum
 *     que es veu de lluny. El primer cop dona un mòdul.
 *   - Coses vistes (`sights`): una nau trencada, unes restes. Només cal acostar-s'hi: queden al quadern com a prova
 *     d'un fil (vegeu fils.ts).
 *   - Fars (`lighthouses`): vegeu fars.ts.
 * Les gravacions i les coses vistes poden dependre del que s'ha triat (`when`, valors de l'estat: p. ex. què vas fer
 * d'en Sis); si no hi lliga, no hi són. I, com els fars, les gravacions, les coses vistes, els racons i els controls de
 * la temporada 2 no hi són fins a una missió (`from`: abans, aquell lloc encara és buit; vegeu `reached`).
 * I el mapa: el que l'escàner ha captat de passada (a menys de `SENSE` metres) i encara no saps què és, hi surt com a
 * «?» (`Season.sensed`); dins la zona d'un far encès, tot el que no has trobat.
 */
import { CORNERS } from './partida';
import type { Season } from './partida';
import { NODES } from './converses';
import type { Line } from './converses';
import type { Mission } from './mission';
import { radioWho } from './text';
import { worldNeeds } from './objectius';
import type { LighthouseJ } from './fars';
import type { State } from './converses';

type V3 = [number, number, number];
interface ZoneFinds {
  drops?: { id: string; pos: V3 }[];
  recordings?: { id: string; pos: V3; model: string; radio: string[]; when?: State; from?: string }[];
  corners?: { id: string; place: string; from?: string }[];
  sights?: { id: string; pos: V3; model: string; radius: number; when?: State; from?: string }[];
  lighthouses?: LighthouseJ[];
  controls?: ControlJ[];
  storms?: StormJ[];
  wrecks?: WreckJ[];
}

/**
 * Una nau avariada (tasca 1113): sovint aterrada, amagada. S'enganxa al cable (E) i es remolca fins a una estació; allà
 * la Vet l'apedaça i és teva (`ship`: la classe, de la Confraria o de la Kessel). `rot`: com hi ha quedat.
 */
export interface WreckJ {
  id: string;
  ship: string;
  pos: V3;
  rot?: V3;
}

/**
 * Un control de la Kessel (fora de les missions): unes guardes que patrullen un dels `posts` (llocs), amb llanterna. Si
 * et veuen, et cacen (com els controls d'abans); si et destrueixen, et prenen la nau. Canvien de lloc a cada missió
 * feta (vegeu `controlPost`).
 */
export interface ControlJ {
  id: string;
  posts: string[];
  guards: number;
  /** Després d'una missió, menys guardes (l'escull de la Gris, després d'«El pas»: tasca 1112). */
  fewer?: { after: string; guards: number };
  /** Només hi és després de `from` i fins a `until` (el trasbord del glaç d'Aqua: mentre hi ha peatges). */
  from?: string;
  until?: string;
}

/** Una tempesta de pols: cada `every` segons, durant `lasts`, al lloc `place`. Hi tapa la vista i l'escàner. */
export interface StormJ {
  id: string;
  place: string;
  every: number;
  lasts: number;
  offset?: number;
}

/**
 * El que es troba a la superfície d'una lluna (`finds` de game/surfaces/<planeta>.json): gotes, gravacions i una antena
 * de la Confraria, que s'encén aterrant-hi al costat (i llavors marca al visor el que encara no has trobat). Les posicions,
 * [x, z]: l'altura la dona el terreny. Compten amb les de l'espai (`ALL_DROPS`, `ALL_RECORDINGS`).
 */
export interface SurfaceFindsJ {
  drops?: { id: string; pos: [number, number] }[];
  recordings?: { id: string; pos: [number, number]; model: string; radio: string[]; when?: State }[];
  antenna?: { id: string; pos: [number, number]; radio: string[] };
  /** Les naus avariades, aterrades: [x, z] (vegeu `WreckJ`); `rot`, la inclinació i cap on mira. */
  wrecks?: { id: string; ship: string; pos: [number, number]; rot?: V3 }[];
}
export const SURFACE_FINDS: Record<string, SurfaceFindsJ> = Object.fromEntries(
  Object.entries(import.meta.glob('../../game/surfaces/*.json', { eager: true, import: 'default' }) as Record<string, { finds?: SurfaceFindsJ }>).map(([k, v]) => [
    k.replace(/^.*\/|\.json$/g, ''),
    v.finds ?? {},
  ]),
);

const ZONES = Object.values(import.meta.glob('../../game/world/*.json', { eager: true, import: 'default' }) as Record<string, ZoneFinds>);

export const DROPS = ZONES.flatMap((z) => z.drops ?? []);
export const RECORDINGS = ZONES.flatMap((z) => z.recordings ?? []);
export const SIGHTS = ZONES.flatMap((z) => z.sights ?? []);
export const CONTROLS = ZONES.flatMap((z) => z.controls ?? []);
/** Totes les gotes i gravacions, les de l'espai i les de les superfícies (per comptar-les al quadern). */
export const ALL_DROPS: { id: string }[] = [...DROPS, ...Object.values(SURFACE_FINDS).flatMap((f) => f.drops ?? [])];
export const ALL_RECORDINGS: { id: string; radio: string[]; when?: State; from?: string }[] = [...RECORDINGS, ...Object.values(SURFACE_FINDS).flatMap((f) => f.recordings ?? [])];
export const STORMS = ZONES.flatMap((z) => z.storms ?? []);
export const WRECKS = ZONES.flatMap((z) => z.wrecks ?? []);
/** Totes les naus avariades, les de l'espai i les de les superfícies (per comptar-les al quadern). */
export const ALL_WRECKS: { id: string; ship: string }[] = [...WRECKS, ...Object.values(SURFACE_FINDS).flatMap((f) => f.wrecks ?? [])];
export const wrecksFound = (tp: Season) => tp.wrecks?.length ?? 0;

/** L'estat de la partida (el que s'ha triat), per a `when`: el posa main.ts en arrencar. */
let STATE: State = {};
export const useState = (s: State) => void (STATE = s);
/** Si una troballa (o una prova d'un fil) hi és, segons el que s'ha triat. */
export const shown = (x: { when?: State }) => !x.when || Object.entries(x.when).every(([k, v]) => STATE[k] === v);

/** Si una troballa (o un racó, o un control) ja hi és: la missió de `from`, feta. */
export const reached = (x: { from?: string }, tp: Season) => !x.from || tp.done.includes(x.from);
/** Si un control vigila ara (entre `from` i `until`). */
export const controlOn = (c: ControlJ, tp: Season) => reached(c, tp) && (!c.until || !tp.done.includes(c.until));

/**
 * On és ara un control: canvia a cada missió feta; però si un objectiu obert demana escoltar un dels seus llocs, hi és
 * (tasca 1123: «Els que es van quedar»).
 */
export const controlPost = (c: ControlJ, tp: Season) =>
  worldNeeds(tp).find(({ n }) => n.kind === 'listen' && !!n.place && c.posts.includes(n.place))?.n.place ?? c.posts[tp.done.length % c.posts.length]!;

/** Quantes guardes té ara un control. */
export const controlGuards = (c: ControlJ, tp: Season) => (c.fewer && tp.done.includes(c.fewer.after) ? c.fewer.guards : c.guards);

/** Si una tempesta bufa ara (segons el rellotge del joc). */
export const stormOn = (s: StormJ, now: number) => (now + (s.offset ?? 0)) % s.every < s.lasts;
export const LIGHTHOUSES = ZONES.flatMap((z) => z.lighthouses ?? []);
export const CORNER_SPOTS = ZONES.flatMap((z) => z.corners ?? []).map((c) => ({ ...c, mission: CORNERS.find((m) => m.id === c.id)! })).filter((c) => c.mission) as { id: string; place: string; from?: string; mission: Mission }[];

/** Fins on capta l'escàner de passada (en metres): les coses petites, i els fars apagats. */
export const SENSE = 420;
export const SENSE_LIGHTHOUSE = 1100;

/** La clau del text d'una línia d'un far. */
export const lighthouseLineKey = (id: string, line: string) => `lighthouses.${id}.radio.${line}`;

/** Les gotes que fan un pedaç. */
export const DROPS_PER_PATCH = 3;

export const dropsFound = (tp: Season) => tp.drops?.length ?? 0;
export const dropsLeft = (tp: Season) => dropsFound(tp) - (tp.dropsSpent ?? 0);

/** La clau del text d'una línia d'una gravació. */
export const recordingLineKey = (rec: string, line: string) => `recordings.${rec}.radio.${line}`;

/** Les gravacions, com a converses de l'hangar (per tornar-les a escoltar des del quadern): `rec:<id>`. */
for (const r of ALL_RECORDINGS) NODES[`rec:${r.id}`] = { lines: r.radio.map((l): Line => [radioWho(l), recordingLineKey(r.id, l)]) };

/** La Vet, quan tens gotes per canviar: les seves línies (game/text/<idioma>/drops.json). */
NODES['drops:vet'] = { lines: [['vet', 'drops.vet.0'], ['vet', 'drops.vet.1']] };
