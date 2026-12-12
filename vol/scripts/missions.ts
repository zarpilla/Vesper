/**
 * Valida les missions: la forma (src/esquema-missio.ts) i les regles (scripts/regles-missio.ts). Les del joc
 * (game/missions, game/daily, game/simulator, game/corners) i els esborranys del dissenyador (game/drafts, amb els textos a dins).
 *
 *   npm run missions:check             totes
 *   npm run missions:check -- drafts   només els esborranys
 *   npm run missions:check -- courier  només una (pel nom del fitxer)
 *
 * Surt amb 1 si alguna té errors (els avisos no compten).
 */
import { jsons, loadWorld } from './mon.mjs';
import { checkMission, textTable, type Problem } from './regles-missio';

const only = process.argv[2];
const world = loadWorld();
const tables = new Map<string, Map<string, string>>();
/** Els títols de cada missió (per idioma), per veure si un esborrany en repeteix un. */
const titlesOf = (skip: string) => {
  const out: Record<string, Set<string>> = { ca: new Set(), en: new Set() };
  for (const lang of ['ca', 'en']) {
    for (const [id] of [...jsons('missions'), ...jsons('daily')] as [string][]) if (id !== skip) { const tt = textTable(lang).get(`missions.${id}.title`); if (tt) out[lang]!.add(tt.trim().toLowerCase()); }
    for (const [id, d] of jsons('drafts') as [string, any][]) if (id !== skip && d.text?.[lang]?.title) out[lang]!.add(d.text[lang].title.trim().toLowerCase());
  }
  return out;
};
let errors = 0;
let warnings = 0;
let count = 0;

const report = (where: string, problems: Problem[]) => {
  if (!problems.length) return;
  console.log(`${where}:`);
  for (const p of problems) {
    if (p.level === 'error') errors++;
    else warnings++;
    console.log(`  ${p.level === 'error' ? '✗' : '·'} ${p.text.replace(/\n/g, '\n    ')}`);
  }
};

for (const dir of ['missions', 'daily', 'simulator', 'corners', 'drafts']) {
  if (only && only !== dir && !jsons(dir).some(([id]: [string]) => id === only)) continue;
  for (const [id, data] of jsons(dir) as [string, any][]) {
    if (only && only !== dir && only !== id) continue;
    count++;
    const draft = dir === 'drafts';
    const raw = draft ? data.mission : data;
    const { mission, problems } = checkMission(raw, world, { tables, texts: draft ? data.text : undefined, needTexts: draft, draft, titles: draft ? titlesOf(id) : undefined });
    if (mission && mission.id !== id) problems.push({ level: 'error', text: `l'id és «${mission.id}» (el fitxer s'hauria de dir ${mission.id}.json)` });
    report(`${dir}/${id}.json`, problems);
  }
}
console.log(`${count} missions: ${errors} errors, ${warnings} avisos.`);
process.exit(errors ? 1 : 0);
