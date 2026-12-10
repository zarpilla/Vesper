/**
 * Els encàrrecs generats (tasca 1087): a cada estació amb plataformes n'hi ha sempre uns quants d'oberts, fets amb les
 * peces de les missions (aterrar, mesurar, carregar i descarregar), i paguen aigua (vegeu aigua.ts).
 *
 * - **Tres menes:** portar un paquet a una altra estació; portar-hi aigua (carregada abans de sortir; en cobres una part
 *   del que hi arriba); i
 *   anar a mesurar l'aire en un lloc i tornar. Un de cada estació és gratis: el client t'omple el dipòsit.
 * - **Es renoven** quan en fas un (o el perds), i cada dia els que no has acceptat. Les dades de cada un (`JobSpec`)
 *   es desen a la partida, i la missió es torna a fer igual en carregar-la.
 * - **Patrulles** a la meitat de la ruta, en un lloc petit (radi 130), perquè les llanternes escombrin el camí (1085).
 * - **Els textos** surten de plantilles per estació i personatge (game/text/<idioma>/encarrecs.json), i es posen a
 *   l'idioma d'ara amb `addTexts`. Sense veu.
 *
 * Els números, a game/encarrecs.json.
 */
import dades from '../../game/encarrecs.json';
import type { Mission, Phase, Wave } from './mission';
import type { Season } from './partida';
import { MISSIONS, toStation, withText } from './partida';
import { STATIONS } from './flota';
import type { Place } from './world';
import { addTexts, has, LANG, list, t } from './text';
import { tones } from './aigua';

export type JobKind = 'porta' | 'aigua' | 'mesura';

/** Un encàrrec generat, com es desa: prou per tornar-lo a fer igual. */
export interface JobSpec {
  id: string;
  kind: JobKind;
  /** L'estació on és al tauler (i on comença). */
  from: string;
  /** L'estació on es porta (porta i aigua). */
  to?: string;
  /** El lloc on es mesura (mesura). */
  place?: string;
  risky: boolean;
  prepaid: boolean;
  carry?: number;
  /** Quina variant dels textos (es fa el mòdul de cada llista). */
  v: number;
  /** El dia (local) que va sortir al tauler: l'endemà, si no l'has acceptat, en surt un altre. */
  day: string;
  /** Perdut (la Cantimplora t'ha vingut a buscar): se'n fa un altre. */
  lost?: boolean;
}

interface Data {
  perStation: number;
  kinds: Record<JobKind, number>;
  risky: number;
  carry: number[];
  share: number;
  lost: number;
  measureSeconds: number;
  stations: Record<string, { who: string; start: string; measure: string[] }>;
}

export const JOBS = dades as unknown as Data;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/** Les estacions on hi ha encàrrecs generats: les de game/encarrecs.json que tenen plataformes i el lloc d'inici. */
function stationsWithJobs(places: Record<string, Place>): string[] {
  return Object.keys(JOBS.stations).filter((id) => STATIONS[id]?.pads.length && places[JOBS.stations[id]!.start] && places[STATIONS[id]!.place]);
}

/** On es va: l'estació de destinació o el lloc on es mesura. */
const destOf = (s: JobSpec) => (s.kind === 'mesura' ? s.place! : STATIONS[s.to!]!.place);

function newSpec(tp: Season, from: string, places: Record<string, Place>, prepaid: boolean): JobSpec | null {
  const st = JOBS.stations[from]!;
  const others = stationsWithJobs(places).filter((x) => x !== from);
  const spots = st.measure.filter((x) => places[x]);
  const here = places[STATIONS[from]!.place]!.pos;
  let kind: JobKind;
  if (prepaid) kind = 'mesura';
  else {
    const bag = (Object.entries(JOBS.kinds) as [JobKind, number][]).flatMap(([k, n]) => Array<JobKind>(n).fill(k));
    kind = pick(bag);
  }
  if (kind !== 'mesura' && !others.length) kind = 'mesura';
  if (kind === 'mesura' && !spots.length) return null;
  const id = `g-${from}-${(tp.jobSeq = (tp.jobSeq ?? 0) + 1)}`;
  const s: JobSpec = { id, kind, from, risky: !prepaid && Math.random() < JOBS.risky, prepaid, v: Math.floor(Math.random() * 100), day: today() };
  if (kind === 'mesura')
    // (el gratis, al lloc més a prop: una feina curta)
    s.place = prepaid ? spots.sort((a, b) => places[a]!.pos.distanceTo(here) - places[b]!.pos.distanceTo(here))[0] : pick(spots);
  else s.to = pick(others);
  if (kind === 'aigua') s.carry = pick(JOBS.carry);
  return s;
}

/** Un text d'una plantilla: la variant `v` de la llista (o el text sol, si no és una llista), amb els valors. */
function tpl(key: string, v: number, vars: Record<string, string | number>): string {
  const xs = list(key);
  return xs.length ? t(`${key}.${v % xs.length}`, vars) : t(key, vars);
}

/**
 * El nom d'un lloc enmig de la frase: el d'encarrecs.places si n'hi ha, i si no el del mapa amb l'article en minúscula
 * («La Càpsula 7» → «la Càpsula 7»). En català, també amb «a» i «de» davant («al punt de mesura 1», «de la Càpsula 7»).
 */
function placeVars(id?: string): { place: string; aPlace: string; dePlace: string } {
  if (!id) return { place: '', aPlace: '', dePlace: '' };
  const k = `encarrecs.places.${id}`;
  const p = has(k) ? t(k) : t(`places.${id}`).replace(/^(La|El|Els|Les|L'|The) /, (x) => x.toLowerCase()).replace(/^L'/, "l'");
  const art = /^(el|els) /.exec(p)?.[1];
  return { place: p, aPlace: art ? `a${art.slice(1) === 'l' ? 'l' : 'ls'} ${p.slice(art.length + 1)}` : `a ${p}`, dePlace: art ? `de${art.slice(1)} ${p.slice(art.length + 1)}` : `de ${p}` };
}

/** Les línies de ràdio d'una estació (cadascuna parla a la seva manera), o les generals si no en té. */
const lineKey = (station: string, kind: JobKind, line: 'call' | 'done') => (has(`encarrecs.stations.${station}.${kind}.${line}.0`) ? `encarrecs.stations.${station}.${kind}.${line}` : `encarrecs.${kind}.${line}`);

/** La missió d'un encàrrec generat (amb els seus textos, a l'idioma d'ara, i el lloc de la patrulla). */
function build(s: JobSpec, places: Record<string, Place>): Mission {
  const st = JOBS.stations[s.from]!;
  const who = st.who;
  const whoTo = s.to ? (JOBS.stations[s.to]?.who ?? who) : who;
  const padFrom = STATIONS[s.from]!.pads[0]!;
  const padTo = s.to ? STATIONS[s.to]!.pads[0]! : padFrom;
  const dest = destOf(s);
  const a = places[st.start]!.pos, b = places[dest]!.pos;
  // La ruta: anada (i tornada, si es mesura).
  const km = (a.distanceTo(b) * (s.kind === 'mesura' ? 2 : 1)) / 1000;
  const path = `${s.id}-path`;
  if (s.risky) places[path] = { pos: a.clone().lerp(b, 0.4 + (s.v % 20) / 100), radius: 130 };
  const waves: Wave[] | undefined = s.risky ? [{ at: 0, ships: { guard: 2 }, from: path, attitude: 'patrol' }] : undefined;
  const load = s.kind === 'aigua' ? 1 + (s.carry ?? 10) / 30 : undefined;
  const phase = (id: string, p: Partial<Phase>): Phase => ({ id, objective: '', ...p }) as Phase;
  const phases: Phase[] =
    s.kind === 'porta'
      ? [phase('go', { waves, doneWhen: { land: padTo }, end: true })]
      : s.kind === 'aigua'
        ? // (l'aigua, la carreguen abans de sortir: la nau s'enlaira sola de la plataforma)
          [
            phase('go', { waves, load, doneWhen: { land: padTo } }),
            phase('pour', { action: 'pour', load, doneWhen: { measure: padTo, seconds: 6 }, end: true }),
          ]
        : [
            phase('go', { waves, doneWhen: { zone: s.place!, who: 'player' } }),
            phase('gauge', { action: 'gauge', doneWhen: { measure: s.place!, seconds: JOBS.measureSeconds } }),
            phase('back', { doneWhen: { land: padFrom }, end: true }),
          ];
  // Els textos, a l'idioma d'ara.
  const k = `encarrecs.${s.kind}`;
  const vars = {
    to: s.to ? toStation(s.to) : '',
    back: toStation(s.from),
    ...placeVars(s.place),
    carry: tones(s.carry ?? 0, LANG),
    share: Math.round(JOBS.share * 100),
    callsign: '{callsign}',
  };
  const tx: Record<string, string> = {
    [`missions.${s.id}.title`]: tpl(`${k}.title`, s.v, vars),
    [`missions.${s.id}.summary`]: [tpl(`${k}.summary`, s.v, vars), s.prepaid ? t('encarrecs.prepaid') : '', s.risky ? t('encarrecs.patrol') : ''].filter(Boolean).join(' '),
    [`missions.${s.id}.tagline`]: tpl(`${k}.tagline`, s.v, vars),
    [`missions.${s.id}.radio.${who}-${s.id}-call`]: tpl(lineKey(s.from, s.kind, 'call'), s.v, vars),
    [`missions.${s.id}.radio.${whoTo}-${s.id}-done`]: tpl(lineKey(s.to ?? s.from, s.kind, 'done'), s.v, vars),
  };
  if (s.risky) tx[`missions.${s.id}.radio.${who}-${s.id}-patrol`] = t('encarrecs.patrol');
  for (const f of phases) {
    tx[`missions.${s.id}.objectives.${f.id}`] = t(`${k}.objectives.${f.id}`, vars);
    if (f.action && has(`encarrecs.actions.${f.action}`)) tx[`missions.${s.id}.actions.${f.id}`] = t(`encarrecs.actions.${f.action}`);
  }
  addTexts(tx);
  const m: Mission = {
    id: s.id,
    season: 'breathe',
    number: 0,
    type: 'job',
    station: s.from,
    title: '',
    summary: '',
    meet: STATIONS[s.from]!.place,
    call: [`${who}-${s.id}-call`],
    presentation: { place: 'player' },
    start: { place: st.start, facing: dest, radio: s.risky ? [`${who}-${s.id}-patrol`] : undefined },
    ship: s.kind === 'aigua' ? { level: 1, needs: ['cargo'] } : { level: 1 },
    slots: [{ role: 'pilot', bot: null }],
    respawn: st.start,
    phases,
    onEnd: [{ radio: [`${whoTo}-${s.id}-done`] }],
    generated: s.kind,
    km: Math.round(km * 10) / 10,
    dest,
    carry: s.carry,
    payAt: s.to,
    prepaid: s.prepaid || undefined,
  };
  return withText(m);
}

/**
 * Posa al dia els encàrrecs generats: treu els fets, els perduts i (cada dia) els que no has acceptat; n'afegeix fins a
 * `perStation` a cada estació (un de gratis); i els posa a MISSIONS, perquè el tauler i la resta del joc els trobin.
 */
export function syncJobs(tp: Season, places: Record<string, Place>) {
  const day = today();
  const stations = stationsWithJobs(places);
  let jobs = (tp.jobs ?? []).filter((s) => !tp.done.includes(s.id) && !s.lost && (s.day === day || s.id === tp.accepted) && stations.includes(s.from));
  for (const from of stations) {
    const mine = () => jobs.filter((s) => s.from === from);
    if (!mine().some((s) => s.prepaid)) {
      const s = newSpec(tp, from, places, true);
      if (s) jobs.push(s);
    }
    for (let guard = 0; mine().length < JOBS.perStation && guard < 10; guard++) {
      const s = newSpec(tp, from, places, false);
      if (s) jobs.push(s);
    }
  }
  tp.jobs = jobs;
  for (let i = MISSIONS.length - 1; i >= 0; i--) if (MISSIONS[i]!.generated) MISSIONS.splice(i, 1);
  for (const s of jobs) MISSIONS.push(build(s, places));
}

/** Un encàrrec generat que es perd (la Cantimplora t'ha vingut a buscar): l'endemà, o ara mateix, en surt un altre. */
export function loseJob(tp: Season, id: string) {
  const s = tp.jobs?.find((x) => x.id === id);
  if (s) s.lost = true;
}

/** Quanta aigua arriba d'un encàrrec d'aigua, segons com arriba el buc (0–1): amb el buc sencer, tota. */
export const delivered = (carry: number, hull: number) => Math.round(carry * (1 - JOBS.lost * (1 - Math.max(0, Math.min(1, hull)))) * 10) / 10;
