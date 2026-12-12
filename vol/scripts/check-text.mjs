#!/usr/bin/env node
/**
 * Comprova els textos (game/text/<idioma>/): que hi siguin tots els que demanen les dades i que cap idioma no en tingui
 * de més ni de menys que el català.
 *
 *   npm run text:check            tots els idiomes
 *   npm run text:check -- en      només l'anglès (contra el català)
 *
 * Per convenció (vegeu vol/src/text.ts), cada missió (game/missions, game/simulator) demana a
 * missions/<id>.json: `title`, `summary`, `objectives.<fase>` per a cada fase, `choices.<fase>.question` i una opció per
 * a cada opció de la decisió, `objects.<id>.name`, `targets.<id>`, `acts.<id>`, `show.<valor>`, i que les línies de ràdio que diu
 * existeixin (a la missió o a radio.json). Les converses (game/conversations.json) demanen el text de cada línia i de
 * cada opció; els objectius (game/objectives), el títol, els passos, les coses i les converses; els personatges que parlen, el seu nom; les naus, estacions, mòduls i accions, el seu.
 * Surt amb 1 si falta alguna cosa.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../game');
const TEXT = path.join(GAME, 'text');
const BASE = 'ca';
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function flatten(prefix, v, out) {
  if (typeof v === 'string') out.set(prefix, v);
  else if (Array.isArray(v)) v.forEach((x, i) => flatten(`${prefix}.${i}`, x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flatten(prefix ? `${prefix}.${k}` : k, x, out);
  return out;
}

function table(lang) {
  const out = new Map();
  const walk = (dir, ns) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p, [...ns, f]);
      else if (f.endsWith('.json')) flatten([...ns, f.replace(/\.json$/, '')].join('.'), read(p), out);
    }
  };
  walk(path.join(TEXT, lang), []);
  return out;
}

/** Les claus que demanen les dades. */
function required() {
  const req = new Map(); // clau -> d'on ve
  const need = (k, from) => req.has(k) || req.set(k, from);
  const radio = new Map(); // id -> d'on ve
  const walkRadio = (o, from) => {
    if (Array.isArray(o)) o.forEach((x) => walkRadio(x, from));
    else if (o && typeof o === 'object')
      for (const [k, v] of Object.entries(o)) {
        if ((k === 'radio' || k === 'call' || k === 'callReady' || k === 'callOwn') && Array.isArray(v)) v.forEach((id) => radio.set(id, from));
        else walkRadio(v, from);
      }
  };
  for (const dir of ['missions', 'daily', 'simulator', 'corners']) {
    for (const f of fs.readdirSync(path.join(GAME, dir)).filter((x) => x.endsWith('.json'))) {
      const m = read(path.join(GAME, dir, f));
      const from = `${dir}/${f}`;
      if (`${m.id}.json` !== f) console.log(`  ${from}: l'id és «${m.id}» (el fitxer s'hauria de dir ${m.id}.json)`);
      const k = (...p) => ['missions', m.id, ...p].join('.');
      need(k('title'), from);
      need(k('summary'), from);
      for (const ph of m.phases) {
        need(k('objectives', ph.id), from);
        if (ph.choice) {
          need(k('choices', ph.id, 'question'), from);
          ph.choice.options.forEach((_, i) => need(k('choices', ph.id, 'options', String(i)), from));
        }
        if (ph.action) need(`actions.${ph.action}`, from);
      }
      for (const o of m.objects ?? []) need(k('objects', o.id, 'name'), from);
      for (const b of m.targets ?? []) need(k('targets', b.id), from);
      for (const a of m.acts ?? []) need(k('acts', a.id), from);
      for (const x of m.show ?? []) need(k('show', x.state), from);
      walkRadio(m, from);
      // Els llocs que surten com a destinació a l'HUD (vegeu `destination` a main.ts): aterrar, mesurar, una zona on
      // ha d'anar la jugadora, prémer E; i, per a les missions del tauler, on es comença. Els objectes de la missió ja
      // tenen el seu nom.
      const own = new Set((m.objects ?? []).map((o) => o.id));
      const place = (id) => id && !own.has(id) && need(`places.${id}`, from);
      const walkCond = (c) => {
        if (Array.isArray(c)) return c.forEach(walkCond);
        if (!c || typeof c !== 'object') return;
        if (c.land) place(c.land);
        if (c.measure) place(c.measure);
        if (c.zone && c.who === 'player') place(c.zone);
        if (c.interaction) place(c.interaction);
        // (dins de «not» no és cap destinació: és on no s'ha de ser)
        walkCond(c.all);
        walkCond(c.any);
      };
      for (const ph of m.phases) walkCond(ph.doneWhen);
      if (dir === 'missions' || dir === 'daily') place(m.meet ?? m.start?.place);
    }
  }
  const cv = read(path.join(GAME, 'conversations.json'));
  for (const [id, n] of Object.entries(cv.nodes)) {
    const from = `conversations.json (${id})`;
    (n.lines ?? []).forEach((who, i) => {
      need(`conversations.${id}.lines.${i}`, from);
      if (who) need(`characters.${who}`, from);
    });
    (n.options ?? []).forEach((o, i) => {
      need(`conversations.${id}.options.${i}.text`, from);
      (o.lines ?? []).forEach((who, j) => {
        need(`conversations.${id}.options.${i}.lines.${j}`, from);
        if (who) need(`characters.${who}`, from);
      });
    });
  }
  // El que es troba pel món (game/world): el títol de cada gravació, i les seves línies de ràdio; els racons, com a missions.
  for (const f of fs.readdirSync(path.join(GAME, 'world')).filter((x) => x.endsWith('.json'))) {
    const z = read(path.join(GAME, 'world', f));
    for (const r of z.recordings ?? []) {
      need(`recordings.${r.id}.title`, `world/${f}`);
      walkRadio(r, `world/${f}`);
    }
    for (const x of z.sights ?? []) need(`sights.${x.id}`, `world/${f}`);
    for (const l of z.lighthouses ?? []) {
      need(`lighthouses.${l.id}.name`, `world/${f}`);
      need(`places.${l.id}-pad`, `world/${f}`);
      walkRadio(l, `world/${f}`);
    }
    // Els panys (vol/src/panys.ts): el nom, què passa, com s'obre, l'avís, i la ràdio (la de la Kessel, a la Draga).
    for (const l of z.locks ?? []) {
      for (const x of ['name', 'why', 'how', 'prompt']) need(`locks.${l.id}.${x}`, `world/${f}`);
      if (l.after) need(`locks.${l.id}.howAfter`, `world/${f}`);
      if (l.opens?.done || l.opens?.module) need(`locks.${l.id}.open`, `world/${f}`);
      for (const id of [...(l.radio?.near ?? []), ...(l.radio?.pass ?? []), ...(l.radio?.open ?? []), ...(l.kind === 'capture' ? [`kessel-lk-${l.id}`] : [])]) radio.set(id, `world/${f}`);
    }
  }
  // Els fils del quadern (vegeu vol/src/fils.ts): el títol, el recompte, la conclusió, i cada prova (què s'apunta i la pista).
  for (const f of fs.readdirSync(path.join(GAME, 'threads')).filter((x) => x.endsWith('.json'))) {
    const th = read(path.join(GAME, 'threads', f));
    const from = `threads/${f}`;
    for (const x of ['title', 'count', 'done']) need(`threads.${th.id}.${x}`, from);
    for (const p of th.proofs) for (const x of ['entry', 'hint']) need(`threads.${th.id}.proofs.${p.id}.${x}`, from);
    for (const c of th.conclusion) radio.set(typeof c === 'string' ? c : c.line, from);
  }
  need('drops.vet.0', 'descobertes.ts');
  need('drops.vet.1', 'descobertes.ts');
  // Els objectius del quadern: el títol, els passos, cada cosa, i cada línia de cada conversa (vegeu vol/src/objectius.ts).
  for (const f of fs.readdirSync(path.join(GAME, 'objectives')).filter((x) => x.endsWith('.json'))) {
    const o = read(path.join(GAME, 'objectives', f));
    const from = `objectives/${f}`;
    const k = (...p) => ['objectives', o.id, ...p].join('.');
    for (const x of ['title', 'meet', 'back']) need(k(x), from);
    for (const n of o.needs) {
      need(k('needs', n.id, 'title'), from);
      need(k('needs', n.id, 'hint'), from);
      if (n.bring) need(k('needs', n.id, 'carry'), from);
      for (const id of n.heard ?? []) radio.set(id, from);
    }
    if (o.remind) radio.set(o.remind, from);
    for (const [talk, who] of Object.entries(o.talks))
      who.forEach((w, i) => {
        need(k('talks', talk, String(i)), from);
        if (w) need(`characters.${w}`, from);
      });
  }
  const fleet = read(path.join(GAME, 'fleet.json'));
  for (const c of Object.keys(fleet.ships)) for (const p of ['name', 'withArticle', 'role', 'desc']) need(`ships.${c}.${p}`, 'fleet.json');
  for (const mod of Object.keys(fleet.modules)) need(`modules.${mod}`, 'fleet.json');
  for (const s of Object.keys(read(path.join(GAME, 'stations.json')))) for (const p of ['name', 'from', 'to']) need(`stations.${s}.${p}`, 'stations.json');
  for (const c of Object.keys(read(path.join(GAME, 'characters.json')))) need(`characters.${c}`, 'characters.json');
  return { req, radio };
}

const langs = fs.readdirSync(TEXT).filter((d) => fs.statSync(path.join(TEXT, d)).isDirectory());
const only = process.argv[2];
const base = table(BASE);
const { req, radio } = required();
let bad = 0;
const report = (title, items) => {
  if (!items.length) return;
  bad += items.length;
  console.log(`  ${title} (${items.length}):`);
  for (const x of items.slice(0, 40)) console.log(`    ${x}`);
  if (items.length > 40) console.log(`    ... i ${items.length - 40} més`);
};

for (const lang of langs) {
  if (only && lang !== only) continue;
  const tab = lang === BASE ? base : table(lang);
  console.log(`${lang}: ${tab.size} textos`);
  report('falten (les dades els demanen)', [...req].filter(([k]) => !tab.has(k)).map(([k, from]) => `${k}  ← ${from}`));
  const radioKeys = new Set([...tab.keys()].map((k) => /^(?:(?:missions|recordings|threads|lighthouses|objectives|locks)\.[^.]+\.)?radio\.(.+)$/.exec(k)?.[1]).filter(Boolean));
  report('línies de ràdio que no existeixen', [...radio].filter(([id]) => !radioKeys.has(id)).map(([id, from]) => `${id}  ← ${from}`));
  report('personatges de la ràdio sense nom', [...new Set([...radioKeys].map((id) => id.split('-')[0]))].filter((w) => !tab.has(`characters.${w}`)));
  if (lang !== BASE) {
    report(`falten (són al ${BASE})`, [...base.keys()].filter((k) => !tab.has(k)));
    report(`sobren (no són al ${BASE})`, [...tab.keys()].filter((k) => !base.has(k)));
    // (els valors que es fan servir, sense repetir; {aPlace} i {dePlace} són {place} amb la preposició del català, que
    // l'anglès no necessita: compten com el mateix valor, tasca 1110)
    const ALIAS = { aPlace: 'place', dePlace: 'place' };
    const vals = (x) => [...new Set([...x.matchAll(/\{(\w+)\}/g)].map((m) => ALIAS[m[1]] ?? m[1]))].sort().join();
    report('valors {…} diferents del català', [...tab].filter(([k, v]) => base.has(k) && vals(v) !== vals(base.get(k))).map(([k]) => k));
  }
}
if (bad) {
  console.log(`\n${bad} problemes.`);
  process.exit(1);
}
console.log('Tot bé.');
