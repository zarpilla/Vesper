#!/usr/bin/env node
/**
 * Comprova el món (game/world/, game/surfaces/) i que tot el que s'hi esmenta existeixi: els llocs, les rutes, les
 * peces, els fars, les plataformes, les estacions, les naus i els planetes que fan servir les missions
 * (game/missions, game/simulator) i les estacions (game/stations.json).
 *
 *   npm run world:check
 *
 * Els llocs són els de les zones (`places`), més els que hi posen els models i les rutes (vegeu `generated`: han de
 * coincidir amb el que fan `World.model`, `World.station`, `World.draga` i `World.shipyard` a vol/src/world.ts), més
 * els que posa cada missió (les naus aparcades amb `near`, els objectes) i els de les superfícies. Surt amb 1 si en
 * falta algun.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../game');
const read = (p) => JSON.parse(fs.readFileSync(path.join(GAME, p), 'utf8'));
const jsons = (dir) => fs.readdirSync(path.join(GAME, dir)).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), read(`${dir}/${f}`)]);

const errors = [];
const fail = (where, what) => errors.push(`${where}: ${what}`);

// ─── El món ──────────────────────────────────────────────────────────────────

const system = read('world/system.json');
const planets = new Set(system.planets.map((p) => p.id));
const zoneFiles = new Map(jsons('world').filter(([id]) => id !== 'system'));
for (const id of system.zones) if (!zoneFiles.has(id)) fail('world/system.json', `la zona «${id}» no té fitxer (game/world/${id}.json)`);
for (const id of zoneFiles.keys()) if (!system.zones.includes(id)) fail(`world/${id}.json`, 'no és a la llista de zones de system.json');

const places = new Set();
const pads = new Set();
const routes = new Set();
const pieces = new Set();
const beacons = new Set();
const add = (set, id, where) => {
  if (set.has(id)) fail(where, `«${id}» està repetit`);
  set.add(id);
};

/** Els llocs (i plataformes i rutes) que posa cada model (com a vol/src/world.ts). */
function generated(m, where) {
  if (m.type === 'beacon') {
    add(beacons, m.id, where);
    if (m.pad) {
      add(places, m.pad.id, where);
      add(pads, m.pad.id, where);
    }
    if (m.ringPlace) add(places, m.ringPlace.id, where);
  } else if (m.type === 'station') {
    for (const s of ['', '-mouth', '-near', '-outside', '-pad1', '-pad2', '-pad3']) add(places, m.id + s, where);
    for (const k of [1, 2, 3]) add(pads, `${m.id}-pad${k}`, where);
    if (m.approach) add(routes, m.approach.route, where);
    for (const id of Object.keys(m.places ?? {})) add(places, id, where);
  } else if (m.type === 'draga') {
    for (let k = 1; k <= 8; k++) add(places, `draga-valve${k}`, where);
    for (let k = 1; k <= 4; k++) add(places, `draga-bomb${k}`, where);
    for (const id of ['draga-master', 'draga-pad', 'draga-hangar', 'draga-maw', 'draga-front']) add(places, id, where);
    add(pads, 'draga-pad', where);
  } else if (m.type === 'shipyard') {
    for (const s of ['', '-entrance', '-near', '-exit', '-guards', '-compressor']) add(places, m.id + s, where);
    for (let k = 1; k <= 4; k++) for (const s of ['door', 'hangar']) add(places, `${m.id}-${s}${k}`, where);
    add(routes, m.id, where);
  } else fail(where, `model desconegut: ${m.type}`);
}

for (const id of system.zones) {
  const z = zoneFiles.get(id);
  if (!z) continue;
  const where = `world/${id}.json`;
  for (const p of Object.keys(z.places ?? {})) add(places, p, where);
  for (const m of z.models ?? []) generated(m, where);
  for (const r of z.routes ?? []) {
    add(routes, r.id, where);
    if (r.start) add(places, r.start.place, where);
  }
  for (const p of z.pieces ?? []) add(pieces, p.id, where);
  // (la xucladora mare: el lloc `<planeta>-siphon`)
  for (const s of z.siphons ?? []) add(places, `${s.target}-siphon`, where);
}
// Les referències dins del món (un cop se saben tots els llocs).
const isPos = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number');
for (const id of system.zones) {
  const z = zoneFiles.get(id);
  if (!z) continue;
  const where = `world/${id}.json`;
  const from = (o, what) => {
    if (o.pos) {
      if (!isPos(o.pos)) fail(where, `${what}: «pos» ha de ser [x, y, z]`);
    } else if (!o.from || !(planets.has(o.from) || places.has(o.from))) fail(where, `${what}: falta «pos», o «from» no és cap planeta ni lloc (${o.from})`);
  };
  for (const [p, o] of Object.entries(z.places ?? {})) from(o, `el lloc «${p}»`);
  for (const m of z.models ?? []) {
    from(m, `el model «${m.id}»`);
    if (typeof m.faces === 'string' && !planets.has(m.faces)) fail(where, `el model «${m.id}» mira cap a un planeta que no hi és: ${m.faces}`);
  }
  for (const s of z.siphons ?? []) if (!planets.has(s.target)) fail(where, `la xucladora apunta a un planeta que no hi és: ${s.target}`);
  if (z.reef && !places.has(z.reef)) fail(where, `l'escull és un lloc que no hi és: ${z.reef}`);
  for (const r of z.rocks ?? []) {
    for (const a of r.avoid ?? []) if (!places.has(a.place)) fail(where, `les roques (${r.type}) eviten un lloc que no hi és: ${a.place}`);
    if (r.place && !places.has(r.place)) fail(where, `les roques (${r.type}) són al voltant d'un lloc que no hi és: ${r.place}`);
    if (r.route && !routes.has(r.route)) fail(where, `les roques (${r.type}) obren una ruta que no hi és: ${r.route}`);
  }  for (const st of z.stages ?? []) {
    if (!fs.existsSync(path.join(GAME, 'missions', `${st.after}.json`))) fail(where, `l'etapa ve després d'una missió que no hi és: ${st.after}`);
    for (const [id, to] of Object.entries(st.models ?? {})) {
      if (!(z.models ?? []).some((m) => m.id === id && (m.type === 'draga' || m.type === 'shipyard'))) fail(where, `l'etapa mou un model que no és la Draga ni la drassana d'aquesta zona: ${id}`);
      if (!places.has(to.place)) fail(where, `l'etapa porta «${id}» a un lloc que no hi és: ${to.place}`);
      if (typeof to.faces === 'string' && !planets.has(to.faces)) fail(where, `l'etapa fa mirar «${id}» cap a un planeta que no hi és: ${to.faces}`);
    }
    for (const [id, from] of Object.entries(st.places ?? {})) if (!places.has(id) || !places.has(from)) fail(where, `l'etapa canvia un lloc que no hi és: ${id} → ${from}`);
  }
}

// ─── Les superfícies ─────────────────────────────────────────────────────────

const surfaces = new Map(jsons('surfaces'));
/** Els llocs de les superfícies (la plataforma de la vila, la torre). */
const surfacePlaces = new Set();
for (const [id, s] of surfaces) {
  if (!planets.has(id)) fail(`surfaces/${id}.json`, 'no hi ha cap planeta amb aquest nom a world/system.json');
  if (s.sky && !planets.has(s.sky.planet)) fail(`surfaces/${id}.json`, `el planeta del cel no hi és: ${s.sky.planet}`);
  if (s.village) surfacePlaces.add('village');
  if (s.tower) surfacePlaces.add('tower');
}

// ─── Estacions, flota, missions ──────────────────────────────────────────────

const stations = read('stations.json');
const fleet = read('fleet.json');
const fleetShips = new Set(Object.keys(fleet.ships ?? {}));
for (const [id, e] of Object.entries(stations)) {
  const where = `stations.json (${id})`;
  if (e.surface) {
    if (!surfaces.has(e.surface)) fail(where, `la superfície no té fitxer: game/surfaces/${e.surface}.json`);
    continue;
  }
  if (!places.has(e.place)) fail(where, `el lloc no hi és: ${e.place}`);
  if (!places.has(e.near)) fail(where, `el lloc «near» no hi és: ${e.near}`);
  for (const p of e.pads ?? []) if (!pads.has(p)) fail(where, `la plataforma no hi és: ${p}`);
  for (const n of e.ships ?? []) if (!fleetShips.has(n.ship)) fail(where, `la nau no és a fleet.json: ${n.ship}`);
}

/** Les claus de les missions que són llocs, rutes, peces, fars, plataformes. */
const PLACE_KEYS = new Set(['place', 'facing', 'respawn', 'meet', 'near', 'zone', 'from', 'interaction', 'measure', 'land', 'dock']);
const KINDS = { rings: routes, pieces, beaconLight: beacons, landSurface: surfacePlaces };

function checkMission(file, m) {
  const where = file;
  // Els llocs que posa la missió mateixa: les naus aparcades (`near`), els objectes i els blancs (i `player`, la nau, per
  // a la presentació).
  const own = new Set([...(m.parked ?? []).map((a) => a.near).filter(Boolean), ...(m.objects ?? []).map((o) => o.id), ...(m.targets ?? []).map((o) => o.id), 'control', 'player']);
  const parkedShips = new Set((m.parked ?? []).map((a) => a.ship));
  if (m.station && !stations[m.station]) fail(where, `l'estació no és a stations.json: ${m.station}`);
  // Els actes (missions llargues) comencen en una fase de la missió.
  for (const a of m.acts ?? []) if (!m.phases.some((f) => f.id === a.from)) fail(where, `l'acte «${a.id}» comença en una fase que no hi és: ${a.from}`);
  const walk = (v, key, trail) => {
    if (trail === '.acts') return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key, trail));
    if (v && typeof v === 'object') return Object.entries(v).forEach(([k, x]) => walk(x, k, `${trail}.${k}`));
    if (typeof v !== 'string') return;
    if (PLACE_KEYS.has(key)) {
      // («dock» és la nau de la mànega, «land» pot ser una plataforma)
      if (key === 'dock' && parkedShips.has(v)) return;
      if (!places.has(v) && !own.has(v) && !pads.has(v) && !surfacePlaces.has(v)) fail(where, `${trail}: el lloc no hi és: ${v}`);
    } else if (KINDS[key] && !KINDS[key].has(v)) fail(where, `${trail}: no hi és: ${v}`);
    else if (key === 'surface' && !surfaces.has(v)) fail(where, `${trail}: no hi ha superfície per a ${v}`);
  };
  walk(m, '', '');
}
for (const dir of ['missions', 'simulator', 'corners']) for (const [id, m] of jsons(dir)) checkMission(`${dir}/${id}.json`, m);
// Els racons: cada un, amb la seva missió (game/corners/<id>.json) i el lloc on comença.
const cornerMissions = new Set(jsons('corners').map(([id]) => id));
const found = new Set();
const locks = new Set();
/** Els panys, per mirar quan ja se sap tot (les naus, els mòduls, els fars i els racons). */
const lockChecks = [];
for (const id of system.zones) {
  const z = zoneFiles.get(id);
  if (!z) continue;
  const where = `world/${id}.json`;
  for (const c of z.corners ?? []) {
    if (!cornerMissions.has(c.id)) fail(where, `el racó no té missió: game/corners/${c.id}.json`);
    if (!places.has(c.place)) fail(where, `el racó «${c.id}» és en un lloc que no hi és: ${c.place}`);
  }
  for (const x of [...(z.drops ?? []), ...(z.recordings ?? []), ...(z.sights ?? []), ...(z.lighthouses ?? [])]) {
    add(found, x.id, where);
    if (!isPos(x.pos)) fail(where, `«${x.id}»: «pos» ha de ser [x, y, z]`);
  }
  for (const l of z.lighthouses ?? []) {
    if (!(l.rock > 0) || typeof l.spin !== 'number') fail(where, `el far «${l.id}»: li falten «rock» i «spin»`);
    if (!isPos(l.reveals?.pos) || !(l.reveals?.radius > 0)) fail(where, `el far «${l.id}»: «reveals» ha de ser {pos: [x, y, z], radius}`);
  }
  for (const x of z.sights ?? []) if (!(x.radius > 0)) fail(where, `«${x.id}»: li falta «radius»`);
  for (const c of z.controls ?? []) {
    if (!c.posts?.length || !(c.guards > 0)) fail(where, `el control «${c.id}»: li falten «posts» i «guards»`);
    for (const p of c.posts ?? []) if (!places.has(p)) fail(where, `el control «${c.id}»: el lloc no hi és: ${p}`);
  }
  for (const l of z.locks ?? []) {
    const what = `el pany «${l.id}»`;
    add(locks, l.id, where);
    if (!['capture', 'patrol', 'push', 'clouds', 'ship'].includes(l.kind)) fail(where, `${what}: «kind» no és cap dels que hi ha: ${l.kind}`);
    if (l.place && !places.has(l.place)) fail(where, `${what}: el lloc no hi és: ${l.place}`);
    if (['capture', 'patrol', 'push'].includes(l.kind) && !l.place) fail(where, `${what}: li falta «place»`);
    if (l.kind === 'clouds' && !system.planets.some((p) => p.id === l.planet)) fail(where, `${what}: el planeta no hi és: ${l.planet}`);
    if (l.kind === 'ship' && !l.corner && !l.lighthouse) fail(where, `${what}: li falta «corner» o «lighthouse»`);
    if (l.kind === 'patrol' && !(z.controls ?? []).some((c) => c.id === l.control)) fail(where, `${what}: el control no hi és: ${l.control}`);
    if (!l.opens || !(l.opens.ship || l.opens.module || l.opens.done)) fail(where, `${what}: li falta «opens» (ship, module o done)`);
    lockChecks.push([where, l]);
  }
  for (const s of z.storms ?? []) {
    if (!places.has(s.place)) fail(where, `la tempesta «${s.id}»: el lloc no hi és: ${s.place}`);
    if (!(s.every > s.lasts && s.lasts > 0)) fail(where, `la tempesta «${s.id}»: cal «every» més gran que «lasts»`);
  }
}

// ─── Els fils del quadern ────────────────────────────────────────────────────

const recordingIds = new Set(system.zones.flatMap((id) => (zoneFiles.get(id)?.recordings ?? []).map((r) => r.id)));
const sightIds = new Set(system.zones.flatMap((id) => (zoneFiles.get(id)?.sights ?? []).map((r) => r.id)));
const lighthouseIds = new Set(system.zones.flatMap((id) => (zoneFiles.get(id)?.lighthouses ?? []).map((r) => r.id)));
const moduleIds = new Set(Object.keys(read('fleet.json').modules));
// Els panys: el que els obre i el que tanquen, que hi sigui.
{
  const missionIds = new Set(jsons('missions').map(([id]) => id));
  for (const [where, l] of lockChecks) {
    const what = `el pany «${l.id}»`;
    if (l.opens?.ship && !fleetShips.has(l.opens.ship)) fail(where, `${what}: la nau no és a fleet.json: ${l.opens.ship}`);
    if (l.opens?.module && !moduleIds.has(l.opens.module)) fail(where, `${what}: el mòdul no és a fleet.json: ${l.opens.module}`);
    for (const k of ['done', 'from', 'after']) {
      const m = k === 'done' ? l.opens?.done : l[k];
      if (m && !missionIds.has(m)) fail(where, `${what}: la missió no hi és: ${m}`);
    }
    if (l.corner && !cornerMissions.has(l.corner)) fail(where, `${what}: el racó no hi és: ${l.corner}`);
    if (l.lighthouse && !lighthouseIds.has(l.lighthouse)) fail(where, `${what}: el far no hi és: ${l.lighthouse}`);
  }
}
const threadIds = new Set();
for (const [id, th] of jsons('threads')) {
  const where = `threads/${id}.json`;
  threadIds.add(th.id);
  if (th.id !== id) fail(where, `l'id és «${th.id}» (el fitxer s'hauria de dir ${th.id}.json)`);
  for (const p of th.proofs) {
    if (p.recording && !recordingIds.has(p.recording)) fail(where, `la prova «${p.id}»: la gravació no hi és: ${p.recording}`);
    if (p.sight && !sightIds.has(p.sight)) fail(where, `la prova «${p.id}»: la cosa vista no hi és: ${p.sight}`);
    if (p.lighthouse && !lighthouseIds.has(p.lighthouse)) fail(where, `la prova «${p.id}»: el far no hi és: ${p.lighthouse}`);
    if (!p.recording && !p.sight && !p.lighthouse) fail(where, `la prova «${p.id}»: ha de ser una gravació («recording»), una cosa vista («sight») o un far («lighthouse»)`);
  }
  if (th.reward?.module && !moduleIds.has(th.reward.module)) fail(where, `reward: el mòdul no és a fleet.json: ${th.reward.module}`);
  for (const m of th.unlocks ?? []) if (!jsons('missions').some(([x]) => x === m)) fail(where, `unlocks: la missió no hi és: ${m}`);
}
for (const [id, m] of jsons('missions')) if (m.thread && !threadIds.has(m.thread)) fail(`missions/${id}.json`, `el fil no hi és: ${m.thread}`);

// ─── Els objectius del quadern ───────────────────────────────────────────────

const characters = read('characters.json');
const missionIds = new Set(jsons('missions').map(([id]) => id));
for (const [id, o] of jsons('objectives')) {
  const where = `objectives/${id}.json`;
  if (o.id !== id) fail(where, `l'id és «${o.id}» (el fitxer s'hauria de dir ${o.id}.json)`);
  const station = (s, what) => stations[s] || fail(where, `${what}: l'estació no és a stations.json: ${s}`);
  const who = (w, what) => characters[w] || fail(where, `${what}: el personatge no és a characters.json: ${w}`);
  const mission = (m, what) => missionIds.has(m) || fail(where, `${what}: la missió no hi és: ${m}`);
  station(o.giver.at, 'qui el dona');
  who(o.giver.who, 'qui el dona');
  for (const m of o.opens?.done ?? []) mission(m, 'opens');
  for (const m of o.unlocks ?? []) mission(m, 'unlocks');
  // Les converses que farà servir el joc (vegeu `peopleAt` a vol/src/objectius.ts).
  const talks = new Set(['open', 'wait', 'done']);
  for (const n of o.needs) {
    const what = `la cosa «${n.id}»`;
    if (!['find', 'meet', 'listen'].includes(n.kind)) fail(where, `${what}: mena desconeguda: ${n.kind}`);
    for (const k of ['place', 'zone']) if (n[k] && !places.has(n[k])) fail(where, `${what}: el lloc no hi és: ${n[k]}`);
    if (n.kind !== 'meet' && !n.place) fail(where, `${what}: li falta «place»`);
    if (n.kind === 'meet') {
      station(n.at, what);
      who(n.who, what);
      if (n.job) {
        mission(n.job, what);
        talks.add(`${n.who}-ask`).add(`${n.who}-wait`);
      }
      talks.add(`${n.who}-done`);
    }
    if (n.bring) talks.add(`bring-${n.id}`);
    if (n.advice && !fleetShips.has(n.advice)) fail(where, `${what}: la nau del consell no és a fleet.json: ${n.advice}`);
  }
  for (const k of talks) if (!o.talks?.[k]) fail(where, `falta la conversa «${k}»`);
  for (const k of Object.keys(o.talks ?? {})) if (!talks.has(k)) fail(where, `la conversa «${k}» no la diu ningú`);
}

if (errors.length) {
  console.error(`El món té ${errors.length} ${errors.length === 1 ? 'problema' : 'problemes'}:`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`El món està bé: ${system.zones.length} zones, ${places.size} llocs, ${routes.size} rutes, ${surfaces.size} superfície${surfaces.size === 1 ? '' : 's'}.`);
