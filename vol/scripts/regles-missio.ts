/**
 * Les regles d'una missió, més enllà de la forma (l'esquema, src/esquema-missio.ts): que les fases lliguin, que la nau
 * pugui fer el que se li demana, que el món sigui com diu la història (no disparem mai primer, a la Cantimplora només
 * mànega, la Tortuga no cap a les plataformes), que el temps límit es pugui fer, i que els textos diguin el mateix que
 * les dades.
 *
 * Les fan servir scripts/missions.ts (el validador: npm run missions:check) i scripts/dissenya.ts (el dissenyador, que
 * torna els errors al model perquè els arregli).
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { MissionSchema, type MissionJson } from '../src/esquema-missio';
// (un mòdul de JavaScript: el comparteix amb check-world.mjs)
import { GAME, loadWorld, checkMissionRefs, placePos, routeLength, read } from './mon.mjs';

export type World = ReturnType<typeof loadWorld>;
export interface Problem {
  /** `error`: no es pot jugar o trenca una norma. `warn`: es pot jugar, però potser no és el que es volia. */
  level: 'error' | 'warn';
  text: string;
}

/** Les guardes i les naus de la Kessel que poden sortir en una onada (`Wave.ships`) o fer una ruta (`Mover.ship`). */
export const KESSEL_SHIPS = ['guard', 'guard-sentry', 'guard-chaser', 'guard-leader', 'guard-ram', 'siphon'];
/** Els models de les coses de la missió que el joc sap posar (`MissionObject.model`, `Target.model`). */
export const OBJECT_MODELS = ['capsule', 'tank', 'depot', 'strongbox', 'sis', 'lammergeier-wreck', 'rorqual-wreck', 'tresorer', 'generator'];
/** Les màquines de la Kessel que es poden destruir (`Target.model`): mai persones ni naus amb gent. */
export const TARGET_MODELS = ['antenna', 'bomb', 'generator'];

// ─── Els textos ─────────────────────────────────────────────────────────────

/** Un JSON de textos, aplanat: { a: { b: "x" } } → "a.b" = "x". */
export function flatten(prefix: string, v: unknown, out = new Map<string, string>()): Map<string, string> {
  if (typeof v === 'string') out.set(prefix, v);
  else if (Array.isArray(v)) v.forEach((x, i) => flatten(`${prefix}.${i}`, x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flatten(prefix ? `${prefix}.${k}` : k, x, out);
  return out;
}

/** Tots els textos d'un idioma (game/text/<idioma>/), aplanats com al joc. */
export function textTable(lang: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (dir: string, ns: string[]) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p, [...ns, f]);
      else if (f.endsWith('.json')) flatten([...ns, f.replace(/\.json$/, '')].join('.'), JSON.parse(fs.readFileSync(p, 'utf8')), out);
    }
  };
  walk(path.join(GAME, 'text', lang), []);
  return out;
}

/** Les línies de ràdio que diu una missió (a `radio`, `call`, `callReady` i `callOwn`, a qualsevol fondària). */
export function radioIds(m: unknown): string[] {
  const out = new Set<string>();
  const walk = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object')
      for (const [k, v] of Object.entries(o)) {
        if (['radio', 'call', 'callReady', 'callOwn'].includes(k) && Array.isArray(v)) v.forEach((id) => typeof id === 'string' && out.add(id));
        else walk(v);
      }
  };
  walk(m);
  return [...out];
}

/** Les claus de text que demana una missió (com a check-text.mjs), sense el prefix `missions.<id>.`. */
export function missionTextKeys(m: MissionJson): string[] {
  const keys = ['title', 'summary'];
  for (const ph of m.phases) {
    keys.push(`objectives.${ph.id}`);
    if (ph.choice) {
      keys.push(`choices.${ph.id}.question`);
      ph.choice.options.forEach((_, i) => keys.push(`choices.${ph.id}.options.${i}`));
    }
  }
  for (const o of m.objects ?? []) keys.push(`objects.${o.id}.name`);
  for (const b of m.targets ?? []) keys.push(`targets.${b.id}`);
  for (const a of m.acts ?? []) keys.push(`acts.${a.id}`);
  for (const x of m.show ?? []) keys.push(`show.${x.state}`);
  return keys;
}

/** Els llocs que surten com a destinació a l'HUD (vegeu `destination` a main.ts): han de tenir nom a `places.<id>`. */
function destinations(m: MissionJson): string[] {
  const own = new Set((m.objects ?? []).map((o) => o.id));
  const out = new Set<string>();
  const walk = (c: unknown) => {
    if (Array.isArray(c)) return c.forEach(walk);
    if (!c || typeof c !== 'object') return;
    const x = c as Record<string, unknown>;
    for (const k of ['land', 'moor', 'measure', 'interaction']) if (typeof x[k] === 'string') out.add(x[k] as string);
    if (typeof x.zone === 'string' && x.who === 'player') out.add(x.zone);
    walk(x.all);
    walk(x.any);
  };
  for (const ph of m.phases) walk(ph.doneWhen);
  out.add(m.meet ?? m.start.place);
  return [...out].filter((id) => !own.has(id));
}

// ─── Les regles ─────────────────────────────────────────────────────────────

/** Totes les condicions d'una missió (on siguin), aplanades. */
function conds(m: MissionJson): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (c: unknown) => {
    if (!c || typeof c !== 'object') return;
    const x = c as Record<string, unknown>;
    out.push(x);
    (x.all as unknown[] | undefined)?.forEach(walk);
    (x.any as unknown[] | undefined)?.forEach(walk);
    walk(x.not);
  };
  for (const ph of m.phases) {
    walk(ph.doneWhen);
    walk(ph.failWhen);
    for (const d of ph.during ?? []) walk(d.when);
    for (const w of ph.waves ?? []) walk(w.when);
  }
  walk(m.blindEye?.when);
  return out;
}

/** Les naus que pot pilotar la jugadora en aquesta missió (les classes, o les de la flota que hi serveixen). */
export function playerShips(m: MissionJson, w: World): string[] {
  const ships = w.fleet.ships as Record<string, { size: string; abilities: string[] }>;
  const order = ['small', 'medium', 'large'];
  return (m.ship.classes ?? Object.keys(ships).filter((c) => c !== 'cantimplora')).filter((c) => {
    const s = ships[c];
    if (!s) return false;
    if (m.ship.maxSize && order.indexOf(s.size) > order.indexOf(m.ship.maxSize)) return false;
    return (m.ship.needs ?? []).every((n) => s.abilities.includes(n));
  });
}

/** Els números de les dades (per comparar-los amb els dels textos): tots els que hi ha, a qualsevol fondària. */
function numbers(v: unknown, out = new Set<number>()): Set<number> {
  if (typeof v === 'number') out.add(v);
  else if (Array.isArray(v)) v.forEach((x) => numbers(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbers(x, out));
  return out;
}

export interface CheckOptions {
  /** Els textos de la missió (el que aniria a game/text/<idioma>/missions/<id>.json), per idioma. Si no hi són, es busquen a game/text. */
  texts?: Record<string, unknown>;
  /** Els textos de tot el joc, per idioma (per no llegir-los per a cada missió). */
  tables?: Map<string, Map<string, string>>;
  /** Comprova que hi siguin tots els textos (per als esborranys: les del joc ja les mira text:check). */
  needTexts?: boolean;
  /**
   * Un encàrrec del dissenyador: a més, les regles de disseny que han sortit de les valoracions (que no hi hagi viatges
   * buits, que les guardes no surtin a sobre de l'objectiu, que el que diu el text es compleixi...). Les missions fetes a
   * mà no les passen: són criteri, no errors.
   */
  draft?: boolean;
  /** Els títols que ja hi són (de les missions i dels altres esborranys), per idioma: no se n'ha de repetir cap. */
  titles?: Record<string, Set<string>>;
}

/** Errors de català que fa sovint el model (i que la resta del joc no fa). */
const CATALAN: [RegExp, string][] = [
  [/\b[Ss][óò]c\b/, '«Sóc» → «Soc» (sense accent, segons la normativa)'],
  [/\b[Vv]és\b/, '«vés» → «ves» (sense accent)'],
  [/\b[Vv]és-/, '«vés-hi», «vés-te\'n» → «ves-hi», «ves-te\'n»'],
  [/\b[Ll]a Iri\b/, '«la Iri» → «l\'Iri»'],
  [/\b[Dd]e Iri\b/, '«de Iri» → «de l\'Iri»'],
  [/\bAquí la Iri\b/, '«Aquí la Iri» → «Aquí l\'Iri»'],
  [/\bel gas\b/, '«el gas» (l\'accelerador) és un castellanisme: «l\'accelerador», «els motors»'],
];
/** Textos que prometen que no et poden veure: la fase ha de tenir una condició que ho compti (`hidden`, `spotted`...). */
const UNSEEN = /sense que (?:et|cap \w+ et|ningú et) vegi|no et deixis veure|que no et vegin|without being seen|unseen|don't let (?:them|anyone) see/i;

/** Comprova una missió (el JSON tal com és, sense llegir encara): la forma, el món, les fases, la nau, les normes, els textos. */
export function checkMission(raw: unknown, w: World, opts: CheckOptions = {}): { mission: MissionJson | null; problems: Problem[] } {
  const problems: Problem[] = [];
  const error = (text: string) => problems.push({ level: 'error', text });
  const warn = (text: string) => problems.push({ level: 'warn', text });

  const parsed = MissionSchema.safeParse(raw);
  if (!parsed.success) {
    const injected = parsed.error.issues.some((i) => i.code === 'unrecognized_keys' && i.keys.some((k) => ['title', 'summary', 'objective', 'actionText', 'name', 'phrase', 'question', 'text', 'label'].includes(k)));
    error(`la forma no és la d'una missió:\n${z.prettifyError(parsed.error)}${injected ? '\n(els textos no van al JSON de la missió: van als textos, p. ex. choices.<fase>.question, choices.<fase>.options.<n>, objects.<id>.name)' : ''}`);
    return { mission: null, problems };
  }
  const m = parsed.data;
  checkMissionRefs('', m, w, (_: string, what: string) => error(what.replace(/^\./, '')));

  // ── Les fases: que lliguin, que s'hi pugui arribar i que s'acabin.
  const phaseIds = m.phases.map((f) => f.id);
  const known = new Set(phaseIds);
  if (known.size !== phaseIds.length) error(`hi ha fases amb el mateix id: ${phaseIds.filter((x, i) => phaseIds.indexOf(x) !== i).join(', ')}`);
  const phaseRef = (id: string | undefined, what: string) => id && !known.has(id) && error(`${what}: la fase no hi és: ${id}`);
  for (const f of m.phases) {
    phaseRef(f.next, `phases.${f.id}.next`);
    phaseRef(f.onFail?.backTo, `phases.${f.id}.onFail.backTo`);
    f.choice?.options.forEach((o, i) => phaseRef(o.goTo, `phases.${f.id}.choice.options.${i}.goTo`));
    if (!f.doneWhen && !f.choice && !f.endless) error(`la fase «${f.id}» no s'acaba mai: li falta «doneWhen» (o «choice»)`);
    if (f.choice && f.doneWhen) warn(`la fase «${f.id}» té «choice» i «doneWhen»: s'acaba en triar, el «doneWhen» no compta`);
    if (f.end && f.next) warn(`la fase «${f.id}» té «end» i «next»: «next» no compta`);
  }
  for (const a of m.acts ?? []) phaseRef(a.from, `acts.${a.id}.from`);
  for (const p of m.blindEye?.phases ?? []) phaseRef(p, 'blindEye.phases');
  for (const s of m.slots) phaseRef(s.joins, `slots.${s.role}.joins`);
  for (const o of m.objects ?? []) phaseRef(o.until, `objects.${o.id}.until`);
  // (de la primera fase, seguint `next`, `goTo` i l'ordre: les que no s'hi arriba mai)
  const seen = new Set<number>();
  const reach = (i: number) => {
    if (i < 0 || i >= m.phases.length || seen.has(i)) return;
    seen.add(i);
    const f = m.phases[i]!;
    if (f.end) return;
    const nexts = f.choice ? f.choice.options.map((o) => o.goTo ?? f.next) : [f.next];
    for (const n of nexts) reach(n ? phaseIds.indexOf(n) : i + 1);
  };
  reach(0);
  // (els actes i `backTo` també hi porten)
  for (const a of m.acts ?? []) reach(phaseIds.indexOf(a.from));
  const unreached = m.phases.filter((_, i) => !seen.has(i)).map((f) => f.id);
  if (unreached.length) warn(`no s'hi arriba mai: ${unreached.join(', ')}`);

  // ── La nau: que n'hi hagi alguna que ho pugui fer.
  const ships = w.fleet.ships as Record<string, { size: string; abilities: string[]; speed: number; turbo: number }>;
  for (const c of m.ship.classes ?? []) if (!ships[c]) error(`ship.classes: la nau no és a fleet.json: ${c}`);
  const usable = playerShips(m, w);
  if (!usable.length) error(`cap nau de la flota no compleix «ship» (classes, needs i maxSize alhora)`);
  const able = (ab: string) => usable.length > 0 && usable.every((c) => ships[c]!.abilities.includes(ab) || (ab === 'tow' && ships[c]!.abilities.includes('strong-tow')));
  const cs = conds(m);
  const towing = m.phases.some((f) => f.tow) || cs.some((c) => 'towing' in c);
  if (towing && !able('tow')) error(`la missió fa remolcar, però no totes les naus que hi serveixen tenen remolc (${usable.join(', ')}): posa «needs: ["tow"]»`);
  if (cs.some((c) => 'stunned' in c) && !able('sting')) error(`la missió demana deixar guardes sense motors («stunned»): cal la Vespa («needs: ["sting"]»)`);
  if (cs.some((c) => 'clearRocks' in c) && !able('guns')) error(`la missió demana trencar roques («clearRocks»): cal l'Escarabat («needs: ["guns"]»)`);
  if (m.phases.some((f) => f.scan) && !usable.length) error('la missió fa servir l’escàner i no hi ha nau');
  const padMeasures = new Set<string>();
  for (const c of cs) {
    // La Tortuga no cap a les plataformes: s'amarra a fora.
    if (typeof c.measure === 'string' && w.pads.has(c.measure) && usable.includes('tortoise') && !padMeasures.has(c.measure) && padMeasures.add(c.measure)) error(`la Tortuga no cap a les plataformes («measure: ${c.measure}», dins un moll): treu-la de les classes o fes la mesura a fora`);
    if (typeof c.land === 'string' && usable.includes('tortoise')) error(`la Tortuga no cap a les plataformes («land: ${c.land}»): treu-la de les classes o posa «maxSize: "medium"»`);
    // Amarrar-se a fora: només les naus grosses, i al `near` d'una estació.
    if (typeof c.moor === 'string' && usable.some((x) => ships[x]!.size !== 'large')) error(`«moor: ${c.moor}»: només s'amarren a fora les naus grosses; les altres, «land»`);
    if (typeof c.moor === 'string' && !Object.values(w.stations as Record<string, { near?: string }>).some((s) => s.near === c.moor)) error(`«moor: ${c.moor}»: no és a les rodalies («near») de cap estació`);
    // A la Cantimplora només s'hi entra per la mànega.
    if (typeof c.land === 'string' && (m.parked ?? []).some((p) => p.ship === c.land || p.near === c.land))
      error(`a la Cantimplora (i a les naus aparcades) no s'hi aterra: s'hi entra per la mànega («dock»), no «land: ${c.land}»`);
    if (typeof c.land === 'string' && !w.pads.has(c.land) && !w.places.has(c.land)) error(`«land: ${c.land}»: no és cap plataforma`);
    if (typeof c.dock === 'string' && !(m.parked ?? []).some((p) => p.ship === c.dock)) error(`«dock: ${c.dock}»: no hi ha cap nau aparcada (parked) amb aquest nom`);
  }

  // No hi ha cap tecla per deixar anar el remolc: el cable es deixa quan comença una fase sense `tow`. Una fase que
  // demana no portar-lo («not towing») no s'acaba mai (si no és morint).
  const notTowing = (c: unknown): boolean =>
    !!c && typeof c === 'object' && ('not' in c && !!(c as { not: object }).not && 'towing' in (c as { not: object }).not ? true : Object.values(c).some((x) => (Array.isArray(x) ? x.some(notTowing) : notTowing(x))));
  // Les guardes que vigilen (`watch`) volen al teu voltant però no «veuen» (no compten per a `hidden`): deixar-se veure
  // («not hidden») demana guardes que patrullin o cacin.
  const notHidden = (c: unknown): boolean =>
    !!c && typeof c === 'object' && ('not' in c && !!(c as { not: object }).not && 'hidden' in (c as { not: object }).not ? true : Object.values(c).some((x) => (Array.isArray(x) ? x.some(notHidden) : notHidden(x))));
  for (const f of m.phases)
    if (notHidden(f.doneWhen) && !(f.waves ?? []).some((w) => (w.attitude ?? 'attack') !== 'watch'))
      error(`phases.${f.id}.doneWhen: «not hidden» (que et vegin) no es compleix mai amb guardes que només vigilen («watch»): no veuen ningú. Cal una patrulla («patrol») o guardes que cacin`);
  // (i el fibló tampoc no les toca: són passives)
  for (const f of m.phases)
    if (JSON.stringify(f.doneWhen ?? {}).includes('"stunned"') && !(f.waves ?? []).some((w) => (w.attitude ?? 'attack') !== 'watch' && Object.keys(w.ships).some((x) => x.startsWith('guard'))))
      error(`phases.${f.id}.doneWhen: «stunned» no es compleix mai amb guardes que només vigilen («watch»): el fibló no les toca. Cal una patrulla («patrol») o guardes que cacin`);
  for (const f of m.phases)
    if (notTowing(f.doneWhen)) error(`phases.${f.id}.doneWhen: «not towing» no es compleix mai (el cable no es pot deixar anar): acaba la fase en arribar al lloc («zone»), i la següent, sense «tow», ja no el porta`);

  // ── Les naus de la Kessel, els bots i les coses.
  for (const f of m.phases) {
    for (const wv of f.waves ?? []) for (const s of Object.keys(wv.ships)) if (!KESSEL_SHIPS.includes(s)) error(`phases.${f.id}.waves: no hi ha naus de la Kessel «${s}» (n'hi ha: ${KESSEL_SHIPS.join(', ')})`);
    for (const mv of f.movers ?? []) {
      if (!ships[mv.ship] && !KESSEL_SHIPS.includes(mv.ship)) error(`phases.${f.id}.movers.${mv.id}: la nau no hi és: ${mv.ship}`);
      if (!w.routes.has(mv.route)) error(`phases.${f.id}.movers.${mv.id}: la ruta no hi és: ${mv.route}`);
    }
  }
  // (el joc només sap fer volar aquestes amb algú de la ràdio, o aparcades: `specFor` de ships.ts; amb una altra, peta)
  for (const p of m.parked ?? []) if (p.ship !== 'cantimplora') error(`parked: el joc només sap aparcar la Cantimplora, no «${p.ship}» (la missió no s'obriria)`);
  for (const s of m.slots) if (s.ship && s.bot && ['iri', 'vet', 'juana'].includes(s.bot) && s.ship !== 'cantimplora') error(`slots.${s.role}: amb «ship», el bot només pot dur la Cantimplora, no «${s.ship}» (treu «ship»: cadascú porta la seva)`);
  const characters = read('characters.json') as Record<string, unknown>;
  for (const s of m.slots) if (s.bot && !characters[s.bot]) error(`slots.${s.role}: el bot no és a characters.json: ${s.bot}`);
  if (!m.slots.some((s) => s.bot === null)) error('slots: falta la cadira de la jugadora ({"role": "pilot", "bot": null})');
  for (const o of m.objects ?? []) if (!OBJECT_MODELS.includes(o.model)) error(`objects.${o.id}: el joc no sap posar el model «${o.model}» (sap: ${OBJECT_MODELS.join(', ')})`);
  const modules = w.fleet.modules as Record<string, unknown>;
  const gives = [...m.onEnd, ...m.phases.flatMap((f) => f.onEnd ?? [])].flatMap((e) => ('give' in e ? [e.give] : []));
  for (const g of gives) if (g.module && !modules[g.module]) error(`give.module: el mòdul no és a fleet.json: ${g.module}`);

  // ── No disparem mai primer: només es destrueix en missions de disparar, i només màquines.
  if (m.targets?.length && !m.weapons) error('hi ha blancs («targets») però la missió no és de disparar: cal «weapons: true» (i només contra màquines de la Kessel)');
  // (la torre de la Kessel, a la superfície, la compta el joc: vegeu `destroyed` a main.ts)
  if (cs.some((c) => 'destroyed' in c && !(c.destroyed === 'tower' && m.surface)) && !m.targets?.length) error('«destroyed» sense cap blanc («targets»)');
  for (const b of m.targets ?? []) if (b.model && !TARGET_MODELS.includes(b.model)) error(`targets.${b.id}: només es destrueixen màquines de la Kessel (${TARGET_MODELS.join(', ')}), no «${b.model}»`);

  // ── El temps límit: que s'hi pugui arribar (la ruta, a tot turbo, amb una mica de marge).
  for (const f of m.phases) {
    if (!f.limit || !f.rings) continue;
    const len = routeLength(w, f.rings) as number | null;
    if (len == null) continue;
    const best = Math.max(...usable.map((c) => ships[c]!.turbo));
    const need = len / best;
    if (f.limit.seconds < need * 1.3) error(`phases.${f.id}.limit: ${f.limit.seconds} s per a ${Math.round(len)} m (a tot turbo, ${need.toFixed(1)} s): no s'hi arriba`);
  }

  if (opts.draft) draftRules(m, w, opts, cs, error, warn);

  // ── Els textos.
  const tables = opts.tables ?? new Map<string, Map<string, string>>();
  const table = (lang: string) => {
    if (!tables.has(lang)) tables.set(lang, textTable(lang));
    return tables.get(lang)!;
  };
  const langs = opts.texts ? Object.keys(opts.texts) : ['ca', 'en'];
  const nums = numbers(m);
  const said = new Set(radioIds(m));
  for (const id of (m as { key?: string[] }).key ?? []) if (!said.has(id)) error(`key: la línia «${id}» no la diu cap fase`);
  for (const lang of langs) {
    const mine = opts.texts ? flatten('', opts.texts[lang]) : new Map([...table(lang)].filter(([k]) => k.startsWith(`missions.${m.id}.`)).map(([k, v]) => [k.slice(`missions.${m.id}.`.length), v]));
    // Els números dels textos que són segons, que siguin els de les dades (el «Correu urgent» deia 45 i eren 32).
    for (const [k, v] of mine)
      for (const x of v.matchAll(/(\d+(?:[.,]\d+)?)\s*(?:segons?|seconds?|s\b)/g)) {
        const n = Number(x[1]!.replace(',', '.'));
        if (!nums.has(n)) error(`text ${lang} «${k}»: diu ${x[0]}, però a les dades no hi ha cap ${n}`);
      }
    if (!opts.needTexts) continue;
    for (const k of missionTextKeys(m)) if (!mine.has(k)) error(`text ${lang}: falta «${k}»`);
    const global = table(lang);
    const radioKeys = new Set([...global.keys()].map((k) => /(?:^|\.)radio\.(.+)$/.exec(k)?.[1]).filter(Boolean));
    for (const id of radioIds(m)) {
      if (!mine.has(`radio.${id}`) && !radioKeys.has(id)) error(`text ${lang}: falta la línia de ràdio «radio.${id}»`);
      // (els ids de ràdio són de tot el joc: una línia nova amb el d'una que ja hi és en taparia una de les dues)
      if (mine.has(`radio.${id}`) && radioKeys.has(id)) error(`la línia de ràdio «${id}» ja existeix al joc: posa-li un altre id`);
      const who = id.split('-')[0]!;
      if (!characters[who]) error(`la línia de ràdio «${id}» ha de començar pel personatge que parla (${Object.keys(characters).join(', ')})`);
    }
    for (const p of destinations(m)) if (!global.has(`places.${p}`)) error(`text ${lang}: el lloc «${p}» no té nom (places.${p}): fes servir un lloc que en tingui`);
    for (const k of mine.keys()) if (!/^(title|summary|tagline|objectives\.|choices\.|objects\.|targets\.|acts\.|show\.|radio\.|actions\.)/.test(k)) warn(`text ${lang}: «${k}» no el fa servir el joc`);
  }
  return { mission: m, problems };
}

// ─── Les regles de disseny dels esborranys ───────────────────────────────────

/** El que ha sortit de les valoracions de la primera tanda (proves/dissenyador/valoracions.json). */
function draftRules(m: MissionJson, w: World, opts: CheckOptions, cs: Record<string, unknown>[], error: (s: string) => void, warn: (s: string) => void) {
  const dist = (a: string, b: string) => {
    const p = placePos(w, a) as number[] | null;
    const q = placePos(w, b) as number[] | null;
    return p && q ? Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!) : null;
  };
  // La dificultat: hi ha de ser, i un encàrrec curt no és un repte llarg.
  if (!m.difficulty) error('falta «difficulty» (1–5): surt a la fitxa del tauler');
  else if (m.length === 'short' && m.difficulty > 3) warn(`un encàrrec curt amb dificultat ${m.difficulty}: els curts solen ser 1–3`);

  // Cap viatge buit: tot passa a la zona de l'estació (si no, hi ha minuts de volar recte sense res a fer).
  const station = m.station ? (w.stations as Record<string, { place: string }>)[m.station] : undefined;
  const home = station ? w.zoneOf.get(station.place) : undefined;
  const used = new Set<string>([m.start.place, ...(m.meet ? [m.meet] : [])]);
  const walk = (c: unknown) => {
    if (!c || typeof c !== 'object') return;
    const x = c as Record<string, unknown>;
    for (const k of ['zone', 'land', 'moor', 'measure', 'interaction']) if (typeof x[k] === 'string') used.add(x[k] as string);
    (x.all as unknown[] | undefined)?.forEach(walk);
    (x.any as unknown[] | undefined)?.forEach(walk);
  };
  m.phases.forEach((f) => walk(f.doneWhen));
  const own = new Set([...(m.objects ?? []).map((o) => o.id), ...(m.parked ?? []).flatMap((p) => [p.ship, p.near ?? '']), 'player']);
  if (home) for (const id of used) if (!own.has(id) && w.zoneOf.has(id) && w.zoneOf.get(id) !== home) error(`«${id}» és a la zona ${w.zoneOf.get(id)}, i l'estació a ${home}: un viatge buit de minuts. Fes servir llocs de la zona de l'estació`);

  // Cada fase: on comença (la destinació de l'anterior) i què hi passa.
  let from = m.meet ?? m.start.place;
  for (const f of m.phases) {
    const goal = new Set<string>();
    const g = (c: unknown) => {
      if (!c || typeof c !== 'object') return;
      const x = c as Record<string, unknown>;
      for (const k of ['zone', 'land', 'moor', 'measure', 'interaction', 'landSurface']) if (typeof x[k] === 'string') goal.add(x[k] as string);
      (x.all as unknown[] | undefined)?.forEach(g);
      (x.any as unknown[] | undefined)?.forEach(g);
    };
    g(f.doneWhen);
    const conds = JSON.stringify(f.doneWhen ?? {}) + JSON.stringify(f.failWhen ?? {});
    // L'escàner senyala sempre (vegeu `phaseScan` a main.ts), però de massa lluny la recerca es fa llarga.
    if (f.scan) {
      const d = dist(from, f.scan);
      if (d != null && d > 1400) error(`phases.${f.id}.scan: «${f.scan}» és a ${Math.round(d)} m d'on comença la fase (${from}): massa lluny per buscar-ho amb l'escàner (màxim, 1400 m)`);
    }
    // Les guardes no surten a sobre de l'objectiu (ni d'on és la jugadora en començar).
    for (const wv of f.waves ?? []) {
      for (const p of [...goal, from]) {
        const d = p === wv.from ? 0 : dist(p, wv.from);
        if (d != null && d < 250) error(`phases.${f.id}.waves: les guardes surten de «${wv.from}», a ${Math.round(d)} m de «${p}» (${goal.has(p) ? "l'objectiu" : 'on és la jugadora'}): les té a sobre sense poder fer res`);
      }
    }
    // Amagar-se de ningú: `hidden` compta des que han sortit totes les naus de la fase; sense onades, es compleix sol.
    if (conds.includes('"hidden"') && !(f.waves?.length || f.endless)) warn(`phases.${f.id}: «hidden» sense cap onada a la fase: es compleix sol (si les guardes són d'una fase d'abans, potser ja no hi són)`);
    // Amagar-se allà on van les guardes no es pot.
    if (f.doneWhen && JSON.stringify(f.doneWhen).includes('"hidden"')) for (const p of goal) for (const wv of f.waves ?? []) {
      const d = dist(p, wv.from);
      if (d != null && d < 600 && (wv.attitude ?? 'attack') !== 'watch') warn(`phases.${f.id}: cal estar amagada a «${p}», i les guardes surten a ${Math.round(d)} m: potser no es pot complir mai`);
    }
    // Morir no ha de ser una drecera: tornar a l'objectiu de la fase.
    const respawn = f.respawn ?? m.respawn;
    if (respawn && (f.waves?.length || conds.includes('"hidden"')) && [...goal].some((p) => p === respawn || (dist(p, respawn) ?? 9e9) < 200)) error(`phases.${f.id}: si et destrueixen tornes a «${respawn}», que és l'objectiu de la fase: morir hi surt a compte. Posa-hi un respawn d'abans del perill`);
    // Un encàrrec: poques guardes que ataquin, i cap caçadora contra una nau que remolca.
    const attackers = (f.waves ?? []).filter((wv) => (wv.attitude ?? 'attack') === 'attack').reduce((n, wv) => n + Object.values(wv.ships).reduce((a, b) => a + b, 0), 0);
    if (attackers > 2) error(`phases.${f.id}: ${attackers} guardes que ataquen en una fase: per a un encàrrec, com a molt 2 (o que vigilin: «patrol», «watch»)`);
    if (f.tow && (f.waves ?? []).some((wv) => (wv.attitude ?? 'attack') === 'attack' && Object.keys(wv.ships).some((s) => s === 'guard-chaser' || s === 'guard-ram'))) error(`phases.${f.id}: caçadores que ataquen mentre remolques (una nau lenta): massa dur per a un encàrrec`);
    from = [...goal][0] ?? from;
  }

  // Cap títol repetit.
  for (const [lang, set] of Object.entries(opts.titles ?? {})) {
    const title = (opts.texts?.[lang] as { title?: string } | undefined)?.title;
    if (title && set.has(title.trim().toLowerCase())) error(`el títol «${title}» (${lang}) ja el té una altra missió`);
  }
  // El que diu el text s'ha de complir: si l'objectiu diu «sense que et vegin», la fase ho ha de comptar.
  for (const lang of Object.keys(opts.texts ?? {})) {
    const tx = opts.texts![lang] as { objectives?: Record<string, string> };
    for (const f of m.phases) {
      const o = tx.objectives?.[f.id];
      if (o && UNSEEN.test(o) && !/"hidden"|"spotted"|"alarm"|"not"/.test(JSON.stringify(f.doneWhen ?? {}) + JSON.stringify(f.failWhen ?? {}))) error(`objectives.${f.id} (${lang}) diu que no t'han de veure, però la fase no ho comprova (cap «hidden», «spotted», «alarm» ni «failWhen»): o ho fa complir, o no ho diguis`);
    }
  }
  // El català.
  for (const [k, v] of flatten('', opts.texts?.ca)) for (const [re, fix] of CATALAN) if (re.test(v)) error(`text ca «${k}»: ${fix}`);
}
