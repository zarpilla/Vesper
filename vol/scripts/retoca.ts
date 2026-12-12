/**
 * Retoca esborranys del dissenyador: conserva la idea i n'arregla el que no va bé, amb el que en diuen el validador, la
 * valoració (scripts/valora.ts) i les partides del pilot automàtic (proves/dissenyador/branques.sh: els temps de cada
 * fase, la ràdio que no se sent...). Escriu el mateix game/drafts/<id>.json (l'original és al git).
 *
 *   npm run retoca -- leech moss            retoca aquests
 *   npm run retoca -- --mira leech moss     només diu què falla a les partides (sense el model)
 *
 * El cicle: retoca → proves/dissenyador/branques.sh <ids> → retoca --mira → i els que encara fallin, un altre cop.
 * Una nota per a una missió (proves/dissenyador/notes-retoc.json: { "<id>": "..." }) va a la petició.
 */
import fs from 'node:fs';
import path from 'node:path';
import { checkDraft, parseReply, systemPrompt, takenTitles } from './dissenya';
import { ask as askModel, MODEL } from './llm';
import { GAME } from './mon.mjs';
import { branches, MAX_TOTAL, MIN_TOTAL, playProblems, playsOf, times } from './proves-missio';

const TRIES = 4;
const OUT = path.join(GAME, '../proves/dissenyador');
const json = (f: string) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});

const BRIEF = `Revise this job. It is a draft that you designed earlier; keep its id, its station, its idea and what is good in its texts, and
fix what does not work. Change whatever is needed for that: phases, places, order, conditions, ship, radio. You may also
change the title if it no longer fits.

What we want:
- It must be possible to finish, in every branch.
- Give the phases room. The autopilot flies straight and fast; with it the whole job should take ${MIN_TOTAL}–${MAX_TOTAL} s (about 2–4
  minutes; a person takes about twice as long). Each phase (except a choice) should last 15 s or more. Make phases
  longer with something to DO: a farther place, a route around rocks, a second or third point, a tow, a patrol to go around, a
  moving thing to follow. Do not make them longer with longer waits: no "stay still" over 12 s, and no two of them in a row.
- Use the distances in the catalog. The autopilot covers about 45–60 m/s in open space with a medium ship.
- Every radio line of «during» must be heard inside its own phase. A line stays on screen max(3, 1 + 0.075 × characters)
  seconds, and lines queue one after the other (also the ones of the previous phase's onEnd): at most 2 short lines at the end of a phase, and
  space the «at» times of the next one accordingly.
- Guards must matter: near the path between the player and the goal, not far from it.
- "minutes" and "length" must match the new duration (for a person).

Answer with the complete JSON object (mission, text.ca, text.en, notes), as in the original format.`;

/** El que ha passat a les partides, per al model. */
function playReport(id: string, mission: any): { text: string; problems: number } {
  const plays = playsOf(id);
  if (!plays.size) return { text: 'It has not been played yet (it could not be finished as it was written).', problems: 1 };
  let problems = 0;
  const lines: string[] = [];
  for (let k = 0; k < branches(mission); k++) {
    const p = plays.get(k);
    const bad = p === undefined ? ['not played'] : playProblems(mission, p);
    problems += bad.length;
    lines.push(`Branch with option ${k + 1}: ${p ? `${p.completed ? 'finished' : 'NOT finished'} in ${Math.round(p.t)} s, deaths ${p.morts}, lowest hull ${p.minHull}. Phases: ${times(p).map(([f, s]) => `${f} ${s} s`).join(', ')}.` : 'no result.'}`);
    lines.push(...bad.map((b) => `  - ${b}`));
  }
  return { text: lines.join('\n'), problems };
}

async function retouch(id: string): Promise<void> {
  const file = path.join(GAME, 'drafts', `${id}.json`);
  const draft = json(file);
  const review = json(path.join(OUT, 'valoracions.json'))[id];
  const note = json(path.join(OUT, 'notes-retoc.json'))[id];
  const station = draft.mission.station;
  const titles = takenTitles(id);
  const before = checkDraft({ mission: draft.mission, text: draft.text }, station, titles);
  const round = (draft.retocs ?? 0) + 1;
  const ask = [
    BRIEF,
    `The draft:\n${JSON.stringify({ mission: draft.mission, text: draft.text, notes: draft.notes })}`,
    before.length ? `What the validator says of it now:\n${before.map((p) => `- [${p.level}] ${p.text}`).join('\n')}` : '',
    `What happened when the autopilot played it:\n${playReport(id, draft.mission).text}`,
    // (la valoració és de la versió d'abans del primer retoc)
    review && round === 1 ? `What the mission editor thinks of it (suggestions; the engine facts above win):\n- Problems: ${review.problemes.join(' / ')}\n- Suggested changes: ${review.retocs.join(' / ')}` : '',
    note ? `Notes from the engine programmer about this mission (follow them):\n${note}` : '',
  ].filter(Boolean).join('\n\n');

  let last: { raw: string; data: any; errors: string[] } | null = null;
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const a = await askModel(systemPrompt(), last ? `${ask}\n\nYour previous answer:\n${last.raw}\n\nThe validator found these problems in it. Fix them and send the whole corrected JSON again:\n${last.errors.map((e) => `- ${e}`).join('\n')}` : ask);
    let data: any = null;
    let problems: { level: string; text: string }[] = [];
    try {
      data = parseReply(a.text);
      problems = checkDraft(data, station, titles);
      if (data.mission?.id !== id) problems.push({ level: 'error', text: `the id must stay «${id}»` });
    } catch (err) {
      problems.push({ level: 'error', text: `the reply is not JSON: ${String(err)}` });
    }
    const errors = problems.filter((p) => p.level === 'error').map((p) => p.text);
    console.log(`${id}: intent ${attempt}: ${errors.length ? `${errors.length} errors: ${errors.join(' | ').slice(0, 300)}` : 'bé'}`);
    if (!errors.length) {
      fs.writeFileSync(file, JSON.stringify({ ...draft, model: MODEL, valid: true, retocs: round, retouchedAt: new Date().toISOString(), problems: problems.map((p) => `[${p.level}] ${p.text}`), notes: data.notes, mission: data.mission, text: data.text }, null, 2) + '\n');
      return;
    }
    last = { raw: a.text, data, errors };
  }
  console.log(`${id}: NO PASSA: es queda com estava`);
}

const args = process.argv.slice(2);
const look = args.includes('--mira');
const ids = args.filter((a) => !a.startsWith('--'));
if (look) {
  for (const id of ids) {
    const r = playReport(id, json(path.join(GAME, 'drafts', `${id}.json`)).mission);
    console.log(`=== ${id}: ${r.problems ? `${r.problems} coses` : 'BÉ'}\n${r.text}`);
  }
} else {
  const queue = [...ids];
  const parallel = Number(process.env.LOT_PARALLEL) || 4;
  await Promise.all(Array.from({ length: parallel }, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) await retouch(id).catch((err) => console.log(`${id}: ERROR: ${String(err).slice(0, 300)}`));
  }));
}
