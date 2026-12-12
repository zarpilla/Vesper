/**
 * Passa esborranys del dissenyador (game/drafts/<id>.json) al joc:
 *
 *   npm run promou -- --fix leech moss      encàrrecs fixos: game/missions (es fan un cop i paguen mèrit)
 *   npm run promou -- --diari cracked-tank  encàrrecs del dia: game/daily (surten per torns i paguen aigua, sense mèrit;
 *                                           vegeu src/encarrecs.ts)
 *
 * Opcions per a cada id, enganxades amb «:»: la família i les missions que li calen abans
 * (`leech:shoot:sis`, `count-one:tow:rovell,sis`). Els textos van a game/text/<idioma>/missions/<id>.json, i
 * l'esborrany s'esborra (és al git). No passa res que tingui errors al validador.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GAME, jsons, loadWorld, read } from './mon.mjs';
import { checkMission } from './regles-missio';
import { FAMILIES } from '../src/esquema-missio';

const [mode, ...items] = process.argv.slice(2);
if (!['--fix', '--diari'].includes(mode ?? '') || !items.length) {
  console.error('Ús: npm run promou -- --fix|--diari <id>[:família[:missió,missió]] ...');
  process.exit(1);
}
const daily = mode === '--diari';
const dir = daily ? 'daily' : 'missions';
const world = loadWorld();
const missionIds = new Set(jsons('missions').map(([id]: [string]) => id));
const write = (file: string, data: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};
const noMerit = (effects: any[] | undefined) => effects?.filter((e) => !e.give);

let bad = 0;
for (const item of items) {
  const [id, family, needs] = item.split(':') as [string, string?, string?];
  const stop = (why: string) => { console.error(`✗ ${id}: ${why}`); bad++; };
  const from = path.join(GAME, 'drafts', `${id}.json`);
  if (!fs.existsSync(from)) { stop('no hi ha cap esborrany amb aquest nom'); continue; }
  if (missionIds.has(id) || fs.existsSync(path.join(GAME, 'daily', `${id}.json`))) { stop('ja és al joc'); continue; }
  if (family && !(FAMILIES as readonly string[]).includes(family)) { stop(`la família «${family}» no hi és (${FAMILIES.join(', ')})`); continue; }
  const { mission: m, text } = read(`drafts/${id}.json`) as { mission: any; text: Record<string, any> };
  const unknown = (needs?.split(',') ?? []).filter((x) => !missionIds.has(x));
  if (unknown.length) { stop(`li calen missions que no hi són: ${unknown.join(', ')}`); continue; }
  // (l'ordre dels camps, com a les altres: el que cal i la família, al costat de l'estació)
  const { id: _i, season, number, type, station, requires, family: was, ...rest } = m;
  const out: any = { id, season, number, type, station, ...(needs || requires ? { requires: needs ? { ...requires, missions: needs.split(',') } : requires } : {}), ...(family || was ? { family: family ?? was } : {}), ...rest };
  if (daily) {
    out.onEnd = noMerit(out.onEnd);
    for (const f of out.phases) if (f.onEnd) f.onEnd = noMerit(f.onEnd);
  }
  const errors = checkMission(out, world, { texts: text, needTexts: true }).problems.filter((p) => p.level === 'error');
  if (errors.length) { stop(`té errors:\n  ${errors.map((p) => p.text).join('\n  ')}`); continue; }
  for (const lang of Object.keys(text)) write(path.join(GAME, 'text', lang, 'missions', `${id}.json`), text[lang]);
  write(path.join(GAME, dir, `${id}.json`), out);
  fs.unlinkSync(from);
  console.log(`✓ ${id} → game/${dir}`);
}
process.exit(bad ? 1 : 0);
