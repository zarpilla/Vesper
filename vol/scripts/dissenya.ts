/**
 * El dissenyador de missions: una petició en paraules → un encàrrec de Vesper (la missió i els seus textos, en català i
 * en anglès), a game/drafts/<id>.json. Com l'artifex de Verba: el model tria peces d'un catàleg tancat (els llocs, les
 * rutes, les naus, les condicions) i el codi ho comprova tot (src/esquema-missio.ts i scripts/regles-missio.ts); si no
 * passa, li torna els errors perquè els arregli (fins a 3 cops).
 *
 *   npm run dissenya -- --station rovell "una escorta amb la Mula, de nit"
 *   npm run dissenya -- --station beacon --ship seed
 *
 * Els esborranys es proven amb `npm run dev` i ?mission=<id> (vegeu src/esborranys.ts), i el pilot automàtic els
 * juga amb proves/juga.sh <id>. El model, amb la subscripció per defecte (vegeu scripts/llm.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { GAME, jsons, loadWorld, placePos, read, routeLength } from './mon.mjs';
import { ask as askModel, MODEL, PROVIDER } from './llm';
import { checkMission, KESSEL_SHIPS, OBJECT_MODELS, TARGET_MODELS, textTable, type Problem } from './regles-missio';

const TRIES = 3;
/** Els encàrrecs que fan de model (n'hi ha de cada mena: contra rellotge, escàner, escorta, càrrega). */
const EXAMPLES = ['courier', 'deaf-capsule', 'mule-escort', 'respirators'];

// ─── El que sap el model ────────────────────────────────────────────────────

const world = loadWorld();
const ca = textTable('ca');
const r0 = (v: number[]) => v.map((x) => Math.round(x));

/** El vocabulari: els tipus de mission.ts (de `Cond` fins a `Mission`), amb els seus comentaris. */
function vocabulary(): string {
  const src = fs.readFileSync(path.join(GAME, '../vol/src/mission.ts'), 'utf8');
  const a = src.indexOf('export type Cond =');
  const b = src.indexOf('export interface MissionHost');
  return src.slice(a, b).trim();
}

/** A quina distància és un lloc de les estacions de la seva zona («, 1240 m from rovell»), per calcular quant dura. */
function toStations(id: string): string {
  const p = placePos(world, id) as number[] | null;
  if (!p) return '';
  const out: string[] = [];
  for (const [sid, st] of Object.entries(world.stations) as [string, any][]) {
    const q = placePos(world, st.place) as number[] | null;
    if (q && world.zoneOf.get(st.place) === world.zoneOf.get(id)) out.push(`${Math.round(Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!))} m from ${sid}`);
  }
  return out.length ? `, ${out.join(', ')}` : '';
}

/** El catàleg del món: el que es pot fer servir, amb noms, posicions i mides. */
function catalog(): string {
  const lines: string[] = [];
  const sys = world.system as { planets: { id: string; pos: number[]; radius: number }[]; zones: string[] };
  lines.push('## Planets (id, centre [x,y,z] in metres, radius)');
  for (const p of sys.planets) lines.push(`- ${p.id}: [${r0(p.pos)}] r=${p.radius}`);
  for (const zid of sys.zones) {
    const z = world.zoneFiles.get(zid) as any;
    if (!z || zid === 'simulator') continue;
    lines.push(`\n## Zone ${zid}`);
    for (const m of z.models ?? []) lines.push(`- model ${m.type} «${m.id}» ${m.pos ? `at [${r0(m.pos)}]` : `near ${m.from}`}`);
    const places = Object.entries(z.places ?? {}) as [string, any][];
    if (places.length) {
      lines.push('Places (id: position, radius; «name» = has a display name, so it can be a destination the HUD shows):');
      for (const [id, p] of places) lines.push(`- ${id}: ${p.pos ? `[${r0(p.pos)}]` : `near ${p.from}`}${p.radius ? ` r=${p.radius}` : ''}${ca.has(`places.${id}`) ? ` «${ca.get(`places.${id}`)}»` : ''}${toStations(id)}`);
    }
    for (const r of z.routes ?? []) {
      const len = routeLength(world, r.id);
      lines.push(`- ring route «${r.id}»: ${r.points?.length ?? '?'} rings, ${len ? Math.round(len) : '?'} m${r.start ? `, starts at place ${r.start.place}` : ''}`);
    }
    for (const p of z.pieces ?? []) lines.push(`- pieces group «${p.id}» (${p.count ?? p.points?.length ?? '?'} pieces)`);
  }
  // Els llocs que posen els models (estacions, fars...), amb nom si en tenen.
  const generated = [...world.places].filter((id: string) => !sys.zones.some((zid) => (world.zoneFiles.get(zid) as any)?.places?.[id]));
const at = (id: string) => { const p = placePos(world, id) as number[] | null; return p ? ` [${r0(p)}]` : ''; };
  lines.push(`\n## Places made by models (stations, beacons, Draga, shipyard)\n${generated.map((id: string) => `${id}${at(id)}${ca.has(`places.${id}`) ? ` «${ca.get(`places.${id}`)}»` : ''}`).join(', ')}`);
  lines.push(`\nLanding pads (for \`land\`): ${[...world.pads].join(', ')}`);

  lines.push('\n## Stations (where a job is offered; the board of the station)');
  for (const [id, s] of Object.entries(world.stations) as [string, any][]) {
    if (s.surface) continue;
    lines.push(`- ${id} «${ca.get(`stations.${id}.name`)}»: place ${s.place}, near ${s.near}, pads ${s.pads.join(', ')}; ships there: ${s.ships.filter((x: any) => !x.closed).map((x: any) => x.ship).join(', ')}`);
  }
  lines.push('\n## Player ships (fleet.json): class «name»: size, speed/turbo m/s, abilities');
  for (const [id, s] of Object.entries(world.fleet.ships) as [string, any][]) {
    if (id === 'cantimplora') continue;
    lines.push(`- ${id} «${ca.get(`ships.${id}.name`)}»: ${s.size}, ${s.speed}/${s.turbo} m/s, hold ${s.hold}, abilities [${s.abilities.join(', ')}] — ${ca.get(`ships.${id}.role`) ?? ''}`);
  }
  lines.push(`\nModules: ${Object.keys(world.fleet.modules).join(', ')}`);
  lines.push(`Kessel ships for waves/movers: ${KESSEL_SHIPS.join(', ')}. Guild ships for movers: mule, cantimplora (and any fleet class).`);
  lines.push(`Mission object models (objects, towable): ${OBJECT_MODELS.join(', ')}. Destroyable target models (only with weapons): ${TARGET_MODELS.join(', ')}.`);
  const characters = read('characters.json') as Record<string, unknown>;
  lines.push(`\nCharacters who talk on the radio (radio line ids start with one of these): ${Object.keys(characters).map((c) => `${c} «${ca.get(`characters.${c}`)}»`).join(', ')}`);
  lines.push(`Actions (phase.action, the "press E" prompt): ${[...ca].filter(([k]) => /^actions\.[^.]+$/.test(k)).map(([k, v]) => `${k.slice(8)} «${v}»`).join(', ')}`);
  lines.push('\n## Missions that already exist (do not repeat them)');
  for (const [id, m] of [...jsons('missions'), ...jsons('daily')] as [string, any][]) lines.push(`- ${id} (${m.type ?? 'story'}${m.station ? `, ${m.station}` : ''}): ${ca.get(`missions.${id}.title`)} — ${ca.get(`missions.${id}.tagline`) ?? ca.get(`missions.${id}.summary`)?.slice(0, 140)}`);
  return lines.join('\n');
}

/**
 * Els altres esborranys i el que ja està gastat (va a part del catàleg, al missatge: canvia a cada disseny i no ha de
 * trencar la memòria cau del `system`).
 */
function batchNotes(): string {
  const drafts = jsons('drafts') as [string, any][];
  if (!drafts.length) return '';
  const lines = ['Other drafts already made (they are candidates for the game too: do not repeat their idea, title, place or main verb):'];
  for (const [id, d] of drafts) lines.push(`- ${id} (${d.mission?.station}): ${d.text?.ca?.title} — ${d.notes ?? d.text?.ca?.tagline ?? ''}`);
  // Els llocs i recursos que ja surten massa (a les missions del joc i als esborranys).
  const uses = new Map<string, number>();
  const count = (k: string) => uses.set(k, (uses.get(k) ?? 0) + 1);
  for (const [, m] of [...(jsons('missions') as [string, any][]), ...(jsons('daily') as [string, any][]), ...drafts.map(([id, d]) => [id, d.mission] as [string, any])]) {
    if (!m) continue;
    const seen = new Set<string>();
    const walk = (v: unknown, key = '') => {
      if (Array.isArray(v)) return v.forEach((x) => walk(x, key));
      if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => walk(x, k));
      if (typeof v === 'string' && ['zone', 'land', 'moor', 'measure', 'interaction', 'scan', 'place'].includes(key) && world.places.has(v)) seen.add(`place ${v}`);
    };
    walk(m.phases);
    walk(m.objects);
    if ((m.parked ?? []).some((p: any) => p.flight)) seen.add('a Cantimplora flying in circles that you must dock with on the move');
    if ((m.parked ?? []).length) seen.add('docking with the Cantimplora hose');
    for (const f of m.phases ?? []) for (const k of ['scan', 'tow', 'pieces', 'choice', 'movers', 'limit']) if (f[k]) seen.add(`phase.${k}`);
    seen.forEach(count);
  }
  const worn = [...uses].filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} (${n})`);
  if (worn.length) lines.push(`\nWorn out (used in many missions and drafts; avoid them unless the request asks for them): ${worn.join(', ')}`);
  return lines.join('\n');
}

/** Els exemples: la missió i els seus textos (com seria un esborrany). */
function examples(): string {
  return EXAMPLES.map((id) => {
    const mission = read(`missions/${id}.json`);
    const text = { ca: read(`text/ca/missions/${id}.json`), en: read(`text/en/missions/${id}.json`) };
    return `### ${id}\n${JSON.stringify({ mission, text })}`;
  }).join('\n\n');
}

const RULES = `You design jobs ("encàrrecs") for Vesper, a 3D space game. A job is a JSON mission read by a fixed engine; you
can only use the vocabulary and the catalog below. Nothing in the engine can be added by you.

The world: the Vesper system, four years after Aigua Verne. Kessel S.A. bought the rights to the air and its Draga sucks
the air out of the moons; the Lighthouse Guild ("la Confraria dels Fars") keeps the lighthouses lit and moves water and air.
The player is a new Guild pilot; Iri and Vet fly with her. Stations: Moll 7 (Terra-2 orbit, home), Rovell Station
(Ferrum), the Ferrum lighthouse.

Rules that cannot be broken:
- We never shoot first. Kessel guards shoot only if they see you; rocks and ships block shots. A normal job is about
  flying, hiding, towing, carrying, measuring, docking, escorting, racing, scanning — not about fighting.
- Weapons missions ("weapons": true) exist, but only against Kessel machines (targets with model antenna or bomb), never
  people or crewed ships. Prefer no weapons.
- The Cantimplora (a big Guild tanker) is never landed on: you dock with its refuelling hose ("dock").
- The Tortoise (tortoise) does not fit on landing pads: no "land" if it can fly the job.
- Waves of guards are for tension: give the player a way to hide or to avoid them (attitude patrol/watch, or rocks).
- Time limits must be fair: the validator checks them against the route length and the ship's turbo.
- A job pays at most { "give": { "merit": 1 } } in mission.onEnd. No modules.
- It is a job: "type": "job", "season": "breathe", "number": 0, "station": the station that offers it, "length": "short"
  or "medium", "minutes": [min, max]. Start near that station (meet/start.place), and normally end there or at a pad.
- The player's slot is { "role": "pilot", "bot": null }. Bots (iri, vet, juana, tomas) only if the job needs them.
- Use only places, routes, pieces, pads, ships and models from the catalog. Places with a «name» can be destinations.
- Some fields of the types are filled in by the reader from the texts and are NOT written in the JSON: title, summary,
  Phase.objective, Phase.actionText, MissionObject.name/phrase, Target.name, Choice.question, the options' text,
  show.label. Their words go in text.<lang> (choices.<phase>.question, choices.<phase>.options.<n>, objects.<id>.name,
  targets.<id>, show.<state>, actions.<phase>).
- Everything happens near the station that offers the job: use places of the station's own zone (the catalog gives
  each place's distance to the stations). No empty trips of minutes. Around Moll 7 (zone terra2) there is a rock field to
  hide in (moll7-rocks: edge, heart, far side), a buoy in front of the dock, a holding point, and two short routes for
  movers or rings (moll7-lane, from the dock to the holding point; moll7-return, from the rocks to the dock).
- Set "difficulty" (1–5) honestly: 1 a stroll, 2 easy, 3 needs attention, 4 hard, 5 for experts. A short job is 1–3.
  Vary it: the board needs the whole range, not a row of 3s. What makes a job hard is what the player has to do well (more
  patrols near the way, chasers, a tight but fair limit, a slow or towing ship, a fragile load), never something unclear
  or down to luck. Hard is fine; impossible is not.
  Set "minutes" from the distances and the ships' speeds (speed, not turbo) plus the time of each wait or task.

How the engine really behaves (the previous batch failed on these):
- {"hidden": n} counts n seconds in which no guard sees you, starting once every ship of the phase has spawned. With no
  guards near, it is met at once without hiding at all; if the guards spawn at the goal, it can never be met. Put the
  guards between the player and the goal, or patrolling a path, and the hiding place (rocks) somewhere else.
- Waves must not spawn on the player or on the phase's goal (keep them 250 m away or more).
- The scanner (phase.scan) always shows a signal, but from far away the search drags: start it within 1400 m of the place.
- A time "limit" does not fail the mission: the player finishes it but is not paid. Its radio line must say so.
- "respawn": if the phase has guards, set a respawn before the danger, never at the phase's goal (dying would be a
  shortcut) and never far away.
- At most 2 attacking guards in a phase; no chasers attacking a ship that is towing. Patrol and watch guards are good.
- The cable can't be let go: there is no key for it. A towed thing is dropped when a phase without «tow» begins, so end the towing phase on arrival («zone» plus «towing»), never with «not: {towing}».
- Watch guards («attitude: watch») orbit you but never see you: they don't count for «hidden». To be seen («not: {hidden}»), use patrol or attacking guards. The sting doesn't touch them either («stunned» needs patrol or attacking guards).
- Only the Cantimplora can be «parked». A slot's «ship» can only be the Cantimplora too: leave it out, each pilot has their own.
- A mover starts again from the beginning of its route at each phase that has it: keep one trip in one phase («arrived»). It flies its ship's speed × throttle.
- A job is not a sketch: each phase (but a choice) must last 15 s or more and the whole job 2–4 minutes flown straight, because of what there is to do (distance, rocks, points, a patrol, something that moves), not because of long waits (12 s at most standing still, and never two in a row).
- The radio says one line at a time, max(3, 1 + 0.075 × characters) seconds each, and the next ones queue. If the phase ends before, the line comes late, over the next one. At most 2 short lines in an onEnd, and «at» times that leave room for them. A choice opens only when the radio is silent, with the ship standing still: keep what comes before it under 14 s.
- Every promise in the texts must be enforced by the data: if an objective says "without being seen", the phase must
  check it (hidden, spotted, failWhen). If nothing checks "don't go fast" or "follow from afar", do not say it.
- The summary on the board tells the job, not the twist: keep the surprise of the second half for the radio.
- A choice must be a real dilemma: both options fair, different, and playable.
- Facts of the world: Kessel bought the rights to the air, not the water; the old cistern (old-cistern) holds water;
  the Cantimplora is the Guild's water tanker. Write «l'Iri» (never «la Iri»).
- Catalan: current spelling («soc», «ves», «ves-hi»), no calques from Spanish or English.
- Mission ids and phase ids are short English kebab-case words, unique (do not reuse an existing mission id).

Texts: Catalan first (the original), and English. Short, concrete, with the voice of the examples: who asks, why it
matters to the Guild, what to do. Radio lines are said by a character: their id starts with that character's id
(e.g. "bru-x-start"), and their text goes in text.<lang>.radio. Every phase needs text.<lang>.objectives.<phase id>.
Numbers in the texts (seconds) must be the numbers in the mission. Include "title", "tagline", "summary".

Originality matters: the existing missions are listed; make something that plays differently (a different verb, a
different use of the space, a twist in the second half), but that the engine can really run.

Answer ONLY with one JSON object, no prose, no code fences:
{ "mission": { ...the mission JSON... }, "text": { "ca": { ... }, "en": { ... } }, "notes": "one sentence: what makes it play differently" }`;

// ─── La crida ───────────────────────────────────────────────────────────────

export interface DesignResult {
  id: string;
  file: string;
  ok: boolean;
  problems: Problem[];
  tries: number;
  cost: number;
}

let system: string | null = null;
/** El que sap el model: les regles, el vocabulari, el catàleg i els exemples (també per a scripts/retoca.ts). */
export function systemPrompt(): string {
  return (system ??= `${RULES}\n\n# Vocabulary (TypeScript types of the engine, with comments)\n\n${vocabulary()}\n\n# Catalog\n\n${catalog()}\n\n# Examples (real jobs)\n\n${examples()}`);
}
/** Els ids que ja s'ha quedat un altre disseny d'aquest procés (la tanda en fa uns quants alhora). */
const claimed = new Set<string>();

/** Treu el JSON de la resposta (del primer «{» a l'últim «}»). */
export function parseReply(raw: string): unknown {
  return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
}

/** Els títols que ja hi són (de les missions i dels esborranys, menys `except`), per no repetir-ne cap. */
export function takenTitles(except?: string): Record<string, Set<string>> {
  const titles: Record<string, Set<string>> = { ca: new Set(), en: new Set() };
  for (const lang of ['ca', 'en']) {
    const tab = lang === 'ca' ? ca : textTable(lang);
    for (const [id] of [...jsons('missions'), ...jsons('daily')] as [string][]) { const tt = tab.get(`missions.${id}.title`); if (tt) titles[lang]!.add(tt.trim().toLowerCase()); }
    for (const [id, d] of jsons('drafts') as [string, any][]) if (id !== except && d.text?.[lang]?.title) titles[lang]!.add(d.text[lang].title.trim().toLowerCase());
  }
  return titles;
}

/** Comprova un encàrrec acabat de fer: el validador i el que ha de ser un encàrrec de `station`. */
export function checkDraft(data: any, station: string, titles: Record<string, Set<string>>): Problem[] {
  const problems = [...checkMission(data.mission, world, { texts: data.text, needTexts: true, draft: true, titles }).problems];
  const m = data.mission ?? {};
  if (m.type !== 'job' || m.station !== station) problems.push({ level: 'error', text: `it must be a job ("type": "job") of station «${station}»` });
  for (const e of [...(m.onEnd ?? []), ...(m.phases ?? []).flatMap((f: any) => f.onEnd ?? [])])
    if (e?.give && (e.give.module || (e.give.merit ?? 0) > 1)) problems.push({ level: 'error', text: 'a job pays at most {"give": {"merit": 1}}, and no modules' });
  if (!data.text?.ca || !data.text?.en) problems.push({ level: 'error', text: 'texts in Catalan ("ca") and English ("en") are both needed' });
  return problems;
}

export async function design(request: string, opts: { station: string; ship?: string; log?: (s: string) => void }): Promise<DesignResult> {
  const log = opts.log ?? ((s: string) => console.log(s));
  const system = systemPrompt();
  const taken = new Set([...jsons('missions'), ...jsons('daily'), ...jsons('simulator'), ...jsons('corners'), ...jsons('drafts')].map(([id]: [string]) => id));
  const notes = batchNotes();
  const ask = `Design one job for the board of station «${opts.station}»${opts.ship ? `, flown with the ${opts.ship}` : ''}.${request ? `\nRequest: ${request}` : '\nNo request: surprise me.'}${notes ? `\n\n${notes}` : ''}`;
  const titles = takenTitles();
  let cost = 0;
  let tries = 0;
  let last: { raw: string; data: any; problems: Problem[] } | null = null;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    // (el model no recorda: en un reintent, la resposta d'abans i el que no passava van al mateix missatge)
    const prompt = last
      ? `${ask}\n\nYour previous answer:\n${last.raw}\n\nThe validator found these problems. Fix them and send the whole corrected JSON again:\n${last.problems.map((p) => `- [${p.level}] ${p.text}`).join('\n')}`
      : ask;
    const answer = await askModel(system, prompt);
    tries++;
    cost += answer.cost;
    const raw = answer.text;
    let data: any;
    const problems: Problem[] = [];
    try {
      data = parseReply(raw);
    } catch (err) {
      problems.push({ level: 'error', text: `the reply is not JSON: ${String(err)}` });
    }
    if (data) {
      problems.push(...checkDraft(data, opts.station, titles));
      if (taken.has(data.mission?.id) || claimed.has(data.mission?.id)) problems.push({ level: 'error', text: `the id «${data.mission.id}» is taken by a mission of the game` });
    }
    last = { raw, data, problems };
    const errors = problems.filter((p) => p.level === 'error');
    log(`  intent ${attempt}: ${errors.length ? `${errors.length} errors` : 'bé'} (${answer.output} tokens de sortida${cost ? `, $${cost.toFixed(2)}` : ''})`);
    if (!errors.length) break;
  }
  const { data, problems } = last!;
  const id = data?.mission?.id && !claimed.has(data.mission.id) ? data.mission.id : `failed-${Date.now()}`;
  claimed.add(id);
  const file = path.join(GAME, 'drafts', `${id}.json`);
  const ok = !problems.some((p) => p.level === 'error');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({ request: ask, model: MODEL, provider: PROVIDER, createdAt: new Date().toISOString(), cost: Math.round(cost * 100) / 100, valid: ok, problems: problems.map((p) => `[${p.level}] ${p.text}`), notes: data?.notes, mission: data?.mission, text: data?.text }, null, 2) + '\n',
  );
  return { id, file, ok, problems, tries, cost };
}

// ─── Des de la línia d'ordres ───────────────────────────────────────────────

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k: string) => {
    const i = args.indexOf(`--${k}`);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const station = opt('station') ?? 'beacon';
  const ship = opt('ship');
  const request = args.join(' ');
  console.log(`Dissenyant un encàrrec per a ${station}${ship ? ` (${ship})` : ''}: ${request || '(sense petició)'}`);
  const r = await design(request, { station, ship });
  for (const p of r.problems) console.log(`  ${p.level === 'error' ? '✗' : '·'} ${p.text}`);
  console.log(`${r.ok ? 'Fet' : 'NO PASSA'}: ${path.relative(process.cwd(), r.file)} (${r.tries} intents${r.cost ? `, $${r.cost.toFixed(2)}` : ', amb la subscripció'})`);
  if (r.ok) console.log(`Prova-la: npm run dev → http://localhost:5173/?mission=${r.id}  ·  bot: proves/juga.sh ${r.id}`);
  process.exit(r.ok ? 0 : 1);
}
