/**
 * Els encàrrecs generats (tasca 1087): a cada estació amb plataformes n'hi ha sempre uns quants d'oberts, fets amb les
 * peces de les missions (aterrar, mesurar, carregar i descarregar), i paguen aigua (vegeu aigua.ts).
 *
 * - **Tres menes:** portar un paquet a una altra estació; portar-hi aigua (carregada abans de sortir; en cobres una part
 *   del que hi arriba); i
 *   anar a mesurar l'aire en un lloc i tornar. Un de cada estació és gratis: el client t'omple el dipòsit.
 * - **Els escrits** (game/daily): missions senceres, amb els seus textos, que poden tornar a sortir. A cada estació n'hi
 *   ha un, si n'hi ha cap que puguis fer: que tinguis el que li cal (`requires`) i una nau, que no l'hagis fet aquests
 *   dies (`written.rest`) i que no sigui de la família del que acabes de fer. No donen mèrit: paguen aigua segons la
 *   dificultat. A la partida se'n desa l'id; la missió i els textos es copien amb l'id de l'encàrrec.
 * - **Es renoven** quan en fas un (o el perds), i cada dia els que no has acceptat. Les dades de cada un (`JobSpec`)
 *   es desen a la partida, i la missió es torna a fer igual en carregar-la.
 * - **Patrulles** a la meitat de la ruta, en un lloc petit (radi 130), perquè les llanternes escombrin el camí (1085).
 * - **Els textos** surten de plantilles per estació i personatge (game/text/<idioma>/encarrecs.json), i es posen a
 *   l'idioma d'ara amb `addTexts`. Sense veu.
 *
 * Els números, a game/encarrecs.json.
 */
import dades from '../../game/encarrecs.json';
import type { Family, Mission, Phase, Wave } from './mission';
import type { Season } from './partida';
import { DAILY, MISSIONS, missionStatus, shipFor, toStation, withText } from './partida';
import { STATIONS } from './flota';
import type { Place } from './world';
import { addTexts, copyMissionTexts, has, LANG, list, t } from './text';
import { tones } from './aigua';

/**
 * Les menes: portar un paquet a una estació (`porta`), o amb pressa (`urgent`, amb temps límit); portar aigua a una
 * estació (`aigua`) o a Alena (`alena`, baixant a la Tèbia); i anar a mesurar i tornar (`mesura`). Tasca 1100. I les missions escrites de game/daily (`escrit`).
 */
type MadeKind = 'porta' | 'urgent' | 'aigua' | 'alena' | 'mesura';
export type JobKind = MadeKind | 'escrit';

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
  /** La missió de game/daily (escrit). */
  mission?: string;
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
  kinds: Record<MadeKind, number>;
  written: { rest: number };
  risky: number;
  riskyFrom: string;
  carry: number[];
  share: number;
  lost: number;
  measureSeconds: number;
  urgent: { base: number; perKm: number };
  alena: string;
  /** `after`: només quan ja s'ha fet aquesta missió (la Fira i Aqua, a la temporada 2). */
  stations: Record<string, { who: string; start: string; measure: string[]; after?: string }>;
}

export const JOBS = dades as unknown as Data;

const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** El dia d'avui (local). */
export const today = () => dayOf(new Date());
/** El dia de fa `n` dies. */
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dayOf(d);
};
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/** Les estacions on hi ha encàrrecs generats: les de game/encarrecs.json que tenen on aterrar i el lloc d'inici. */
function stationsWithJobs(tp: Season, places: Record<string, Place>): string[] {
  return Object.keys(JOBS.stations).filter((id) => {
    const j = JOBS.stations[id]!, e = STATIONS[id];
    return (!j.after || tp.done.includes(j.after)) && (e?.pads.length || e?.surface) && places[j.start] && places[e!.place];
  });
}

/** On es va: l'estació de destinació o el lloc on es mesura. */
const destOf = (s: JobSpec) => (s.kind === 'mesura' ? s.place! : STATIONS[s.to!]!.place);
/** Per no repetir: la mena i on es va. */
const keyOf = (s: JobSpec) => `${s.kind}:${s.kind === 'escrit' ? s.mission : s.kind === 'mesura' ? s.place : s.to}`;
/** La família de cada mena generada. */
const FAMILY: Record<MadeKind, Family> = { porta: 'courier', urgent: 'courier', aigua: 'water', alena: 'water', mesura: 'measure' };
const dailyOf = (s: JobSpec) => DAILY.find((m) => m.id === s.mission);
const familyOf = (s: JobSpec) => (s.kind === 'escrit' ? dailyOf(s)?.family : FAMILY[s.kind]);

/** Les missions escrites que poden sortir ara al tauler d'una estació. */
function writtenFor(tp: Season, from: string): Mission[] {
  const since = daysAgo(JOBS.written.rest);
  return DAILY.filter(
    (m) =>
      m.station === from &&
      missionStatus(tp, m).state === 'available' &&
      !((tp.dailyDone?.[m.id] ?? '') > since) &&
      !(m.family && m.family === tp.lastFamily) &&
      !('reason' in shipFor(tp, m, from)),
  );
}

/** Un encàrrec escrit: dels que poden sortir, un dels que fa més que no fas (els que no has fet mai, primer). */
function writtenSpec(tp: Season, from: string): JobSpec | null {
  const all = writtenFor(tp, from);
  if (!all.length) return null;
  const when = (m: Mission) => tp.dailyDone?.[m.id] ?? '';
  const oldest = all.map(when).sort()[0]!;
  return { id: nextId(tp, from), kind: 'escrit', from, mission: pick(all.filter((m) => when(m) === oldest)).id, risky: false, prepaid: false, v: 0, day: today() };
}

const nextId = (tp: Season, from: string) => `g-${from}-${(tp.jobSeq = (tp.jobSeq ?? 0) + 1)}`;

function newSpec(tp: Season, from: string, places: Record<string, Place>, prepaid: boolean, avoid: Set<string>, families: Set<string | undefined>): JobSpec | null {
  const st = JOBS.stations[from]!;
  const others = stationsWithJobs(tp, places).filter((x) => x !== from);
  const spots = st.measure.filter((x) => places[x]);
  const here = places[STATIONS[from]!.place]!.pos;
  // (a Alena s'hi baixa per la Tèbia: només si ja hi has estat, vegeu `alena` a game/encarrecs.json)
  const alena = STATIONS.village && places[STATIONS.village.place] && tp.done.includes(JOBS.alena);
  let kind: MadeKind;
  if (prepaid) kind = 'mesura';
  else {
    // (una mena que encara no és al tauler d'aquesta estació, si n'hi ha)
    const shown = new Set([...avoid].map((x) => x.split(':')[0]));
    const all = (Object.entries(JOBS.kinds) as [MadeKind, number][]).filter(([k]) => k !== 'alena' || alena);
    const fresh = all.filter(([k]) => !shown.has(k));
    // (i, si pot ser, d'una altra família que l'acabada de fer i que la de l'encàrrec escrit del tauler)
    const other = fresh.filter(([k]) => !families.has(FAMILY[k]));
    kind = pick((other.length ? other : fresh.length ? fresh : all).flatMap(([k, n]) => Array<MadeKind>(n).fill(k)));
  }
  if (kind !== 'mesura' && kind !== 'alena' && !others.length) kind = 'mesura';
  if (kind === 'mesura' && !spots.length) return null;
  const s: JobSpec = { id: '', kind, from, risky: !prepaid && kind !== 'alena' && tp.done.includes(JOBS.riskyFrom) && Math.random() < JOBS.risky, prepaid, v: Math.floor(Math.random() * 100), day: today() };
  // (el que no es repeteix: el que s'acaba de fer i el que ja és al tauler; si no queda res, es deixa estar)
  const ok = (x: JobSpec) => !avoid.has(keyOf(x));
  if (kind === 'mesura') {
    // (el gratis, a un dels dos llocs més a prop, a l'atzar: una feina curta, però no sempre la mateixa)
    const near = prepaid ? [...spots].sort((a, b) => places[a]!.pos.distanceTo(here) - places[b]!.pos.distanceTo(here)).slice(0, 2) : spots;
    const free = near.filter((p) => ok({ ...s, place: p }));
    s.place = pick(free.length ? free : near);
  } else if (kind === 'alena') {
    s.to = 'village';
    if (!ok(s)) return null;
  }
  else {
    const free = others.filter((x) => ok({ ...s, to: x }));
    s.to = pick(free.length ? free : others);
  }
  if (kind === 'aigua' || kind === 'alena') s.carry = pick(JOBS.carry);
  s.id = nextId(tp, from);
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
const lineKey = (station: string, kind: MadeKind, line: 'call' | 'done') => (has(`encarrecs.stations.${station}.${kind}.${line}.0`) ? `encarrecs.stations.${station}.${kind}.${line}` : `encarrecs.${kind}.${line}`);

/** La missió d'un encàrrec escrit: la de game/daily, amb l'id de l'encàrrec i els textos copiats. */
function buildWritten(s: JobSpec): Mission {
  const m = structuredClone(dailyOf(s)!);
  copyMissionTexts(m.id, s.id);
  return withText({ ...m, id: s.id, generated: s.kind, daily: m.id });
}

/** La missió d'un encàrrec generat (amb els seus textos, a l'idioma d'ara, i el lloc de la patrulla). */
function build(tp: Season, s: JobSpec, places: Record<string, Place>): Mission {
  if (s.kind === 'escrit') return buildWritten(s);
  const st = JOBS.stations[s.from]!;
  const who = st.who;
  const whoTo = s.to ? (JOBS.stations[s.to]?.who ?? who) : who;
  // (les de la superfície d'un planeta, com el port d'Aqua: s'hi entra per l'atmosfera i s'aterra a la seva plataforma)
  const sFrom = STATIONS[s.from]!.surface, sTo = s.to ? STATIONS[s.to]!.surface : sFrom;
  const padFrom = STATIONS[s.from]!.pads[0]!;
  const padTo = s.to ? STATIONS[s.to]!.pads[0]! : padFrom;
  const dest = destOf(s);
  const a = places[st.start]!.pos, b = places[dest]!.pos;
  // La ruta: anada (i tornada, si es mesura).
  const km = (a.distanceTo(b) * (s.kind === 'mesura' ? 2 : 1)) / 1000;
  const path = `${s.id}-path`;
  if (s.risky) places[path] = { pos: a.clone().lerp(b, 0.4 + (s.v % 20) / 100), radius: 130 };
  const waves: Wave[] | undefined = s.risky ? [{ at: 0, ships: { guard: 2 }, from: path, attitude: 'patrol' }] : undefined;
  const load = s.kind === 'aigua' || s.kind === 'alena' ? 1 + (s.carry ?? 10) / 30 : undefined;
  // (amb pressa: el temps d'anar-hi amb el creuer, i un bon marge per aterrar)
  const limit = s.kind === 'urgent' ? { seconds: Math.round((JOBS.urgent.base + JOBS.urgent.perKm * km) / 5) * 5, radio: [`${who}-${s.id}-late`] } : undefined;
  const phase = (id: string, p: Partial<Phase>): Phase => ({ id, objective: '', ...p }) as Phase;
  const DOWN = ['enter', 'land'];
  /** Anar a l'estació on s'acaba: aterrar a la plataforma, o baixar a la superfície i aterrar-hi. */
  const arrive = (id: string, p: Partial<Phase>): Phase[] =>
    sTo ? [phase('enter', { ...p, doneWhen: { surface: sTo } }), phase('land', { load: p.load, doneWhen: { landSurface: 'village' } })] : [phase(id, { ...p, doneWhen: { land: padTo } })];
  /** (si se surt d'una superfície, primer cal pujar a l'espai) */
  const out: Phase[] = sFrom ? [phase('leave', { load, doneWhen: { not: { surface: sFrom } } })] : [];
  const last = (fs: Phase[]): Phase[] => fs.map((f, i) => (i === fs.length - 1 ? { ...f, end: true } : f));
  const phases: Phase[] = sFrom || (sTo && s.kind !== 'alena')
    ? last([
        ...out,
        ...(s.kind === 'mesura'
          ? [phase('go', { waves, doneWhen: { zone: s.place!, who: 'player' } }), phase('gauge', { action: 'gauge', doneWhen: { measure: s.place!, seconds: JOBS.measureSeconds } }), ...arrive('back', {})]
          : arrive('go', { waves, limit, load })),
        ...(s.kind === 'aigua' ? [phase('pour', { action: 'pour', load, doneWhen: sTo ? { landSurface: 'village', seconds: 8 } : { measure: padTo, seconds: 6 } })] : []),
      ])
    : s.kind === 'porta' || s.kind === 'urgent'
      ? [phase('go', { waves, limit, doneWhen: { land: padTo }, end: true })]
      : s.kind === 'alena'
        ? // (com «Aigua per a Alena»: baixes a la Tèbia carregada, aterres a la vila i hi descarregues)
          [
            phase('go', { load, doneWhen: { surface: 'tebia' } }),
            phase('land', { load, doneWhen: { landSurface: 'village' } }),
            phase('pour', { action: 'pour', load, doneWhen: { landSurface: 'village', seconds: 8 }, end: true }),
          ]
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
    minutes: limit ? Math.ceil(limit.seconds / 60) : 0,
  };
  const tx: Record<string, string> = {
    [`missions.${s.id}.title`]: tpl(`${k}.title`, s.v, vars),
    [`missions.${s.id}.summary`]: [tpl(`${k}.summary`, s.v, vars), s.prepaid ? t('encarrecs.prepaid') : '', s.risky ? t('encarrecs.patrol') : ''].filter(Boolean).join(' '),
    [`missions.${s.id}.tagline`]: tpl(`${k}.tagline`, s.v, vars),
    [`missions.${s.id}.radio.${who}-${s.id}-call`]: tpl(lineKey(s.from, s.kind, 'call'), s.v, vars),
    [`missions.${s.id}.radio.${whoTo}-${s.id}-done`]: tpl(lineKey(s.to ?? s.from, s.kind, 'done'), s.v, vars),
  };
  if (s.risky) tx[`missions.${s.id}.radio.${who}-${s.id}-patrol`] = t('encarrecs.patrol');
  if (limit) tx[`missions.${s.id}.radio.${who}-${s.id}-late`] = tpl(`${k}.late`, s.v, vars);
  for (const f of phases) {
    const planet = f.id === 'leave' ? sFrom : sTo;
    const own = `${k}.objectives.${f.id}`;
    tx[`missions.${s.id}.objectives.${f.id}`] = t(s.kind !== 'alena' && (f.id === 'leave' || DOWN.includes(f.id)) ? `encarrecs.surface.${f.id}` : own, { ...vars, planet: planet ? t(`planets.${planet}`) : '', station: s.to ? toStation(s.to) : toStation(s.from) });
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
    // (les naus grosses no poden baixar a una superfície)
    ship: { level: 1, ...(s.kind === 'aigua' || s.kind === 'alena' ? { needs: ['cargo'] } : {}), ...(s.kind !== 'alena' && (sFrom || sTo) ? { maxSize: 'medium' as const } : {}) },
    // (el temps de la Tèbia, com es veu des de l'espai: vegeu `weather` a main.ts)
    surface: sFrom === 'aqua' || (sTo && s.kind !== 'alena') ? { planet: (sFrom ?? sTo)!, weather: 'dry' } : s.kind === 'alena' ? { planet: 'tebia', weather: tp.done.includes('maw') || tp.done.includes('kessel-tower') ? 'wet' : 'dry' } : undefined,
    slots: [{ role: 'pilot', bot: null }],
    respawn: st.start,
    phases,
    onEnd: [{ radio: [`${whoTo}-${s.id}-done`] }],
    generated: s.kind,
    family: FAMILY[s.kind],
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
  const stations = stationsWithJobs(tp, places);
  // (l'últim fet no torna a sortir tot seguit, tasca 1100)
  const justDone = (tp.jobs ?? []).filter((s) => tp.done.includes(s.id)).map(keyOf);
  if (justDone.length) tp.jobLast = justDone;
  let jobs = (tp.jobs ?? []).filter((s) => !tp.done.includes(s.id) && !s.lost && (s.day === day || s.id === tp.accepted) && stations.includes(s.from));
  // (els escrits que ja no poden sortir: la missió ja no hi és, o és de la família del que s'acaba de fer)
  jobs = jobs.filter((s) => {
    if (s.kind !== 'escrit') return true;
    const m = dailyOf(s);
    return !!m && (s.id === tp.accepted || !m.family || m.family !== tp.lastFamily);
  });
  for (const from of stations) {
    const mine = () => jobs.filter((s) => s.from === from);
    const avoid = () => new Set([...(tp.jobLast ?? []), ...mine().map(keyOf)]);
    const families = () => new Set([tp.lastFamily ?? undefined, ...mine().filter((s) => s.kind === 'escrit').map(familyOf)]);
    if (!mine().some((s) => s.prepaid)) {
      const s = newSpec(tp, from, places, true, avoid(), families());
      if (s) jobs.push(s);
    }
    if (mine().length < JOBS.perStation && !mine().some((s) => s.kind === 'escrit')) {
      const s = writtenSpec(tp, from);
      if (s) jobs.push(s);
    }
    for (let guard = 0; mine().length < JOBS.perStation && guard < 10; guard++) {
      const s = newSpec(tp, from, places, false, avoid(), families());
      if (s) jobs.push(s);
    }
  }
  tp.jobs = jobs;
  for (let i = MISSIONS.length - 1; i >= 0; i--) if (MISSIONS[i]!.generated) MISSIONS.splice(i, 1);
  for (const s of jobs) MISSIONS.push(build(tp, s, places));
}

/** Un encàrrec generat que es perd (la Cantimplora t'ha vingut a buscar): l'endemà, o ara mateix, en surt un altre. */
export function loseJob(tp: Season, id: string) {
  const s = tp.jobs?.find((x) => x.id === id);
  if (s) s.lost = true;
}

/** Quanta aigua arriba d'un encàrrec d'aigua, segons com arriba el buc (0–1): amb el buc sencer, tota. */
export const delivered = (carry: number, hull: number) => Math.round(carry * (1 - JOBS.lost * (1 - Math.max(0, Math.min(1, hull)))) * 10) / 10;
