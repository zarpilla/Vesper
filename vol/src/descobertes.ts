/**
 * El que es troba volant pel món, sense que cap missió t'ho demani (game/world/<zona>.json):
 *   - Gotes (`drops`): petits bidons d'aigua amagats entre les roques. Es recullen passant-hi a tocar. La Vet te'n
 *     canvia tres per un pedaç a la nau (en qualsevol hangar).
 *   - Gravacions (`recordings`): caixes negres, ràdios velles, balises. E, i la ràdio les diu (`radio`: les línies; el
 *     text a game/text/<idioma>/recordings/<id>.json). Al quadern es tornen a escoltar.
 *   - Racons (`corners`): un repte de vol de 1–3 minuts (game/corners/<id>.json) que comença allà on és, amb una llum
 *     que es veu de lluny. El primer cop dona un mòdul.
 */
import { CORNERS } from './partida';
import type { Season } from './partida';
import { NODES } from './converses';
import type { Line } from './converses';
import type { Mission } from './mission';
import { radioWho } from './text';

type V3 = [number, number, number];
interface ZoneFinds {
  drops?: { id: string; pos: V3 }[];
  recordings?: { id: string; pos: V3; model: string; radio: string[] }[];
  corners?: { id: string; place: string }[];
}

const ZONES = Object.values(import.meta.glob('../../game/world/*.json', { eager: true, import: 'default' }) as Record<string, ZoneFinds>);

export const DROPS = ZONES.flatMap((z) => z.drops ?? []);
export const RECORDINGS = ZONES.flatMap((z) => z.recordings ?? []);
export const CORNER_SPOTS = ZONES.flatMap((z) => z.corners ?? []).map((c) => ({ ...c, mission: CORNERS.find((m) => m.id === c.id)! })).filter((c) => c.mission) as { id: string; place: string; mission: Mission }[];

/** Les gotes que fan un pedaç. */
export const DROPS_PER_PATCH = 3;

export const dropsFound = (tp: Season) => tp.drops?.length ?? 0;
export const dropsLeft = (tp: Season) => dropsFound(tp) - (tp.dropsSpent ?? 0);

/** La clau del text d'una línia d'una gravació. */
export const recordingLineKey = (rec: string, line: string) => `recordings.${rec}.radio.${line}`;

/** Les gravacions, com a converses de l'hangar (per tornar-les a escoltar des del quadern): `rec:<id>`. */
for (const r of RECORDINGS) NODES[`rec:${r.id}`] = { lines: r.radio.map((l): Line => [radioWho(l), recordingLineKey(r.id, l)]) };

/** La Vet, quan tens gotes per canviar: les seves línies (game/text/<idioma>/drops.json). */
NODES['drops:vet'] = { lines: [['vet', 'drops.vet.0'], ['vet', 'drops.vet.1']] };
