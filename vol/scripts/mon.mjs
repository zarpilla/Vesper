/**
 * El que hi ha al món (game/world/, game/surfaces/, stations.json, fleet.json): els llocs, les plataformes, les rutes,
 * les peces, els fars i les superfícies. Ho fan servir check-world.mjs, missions.ts (el validador de missions) i
 * dissenya.ts (el dissenyador).
 *
 * Els llocs són els de les zones (`places`), més els que hi posen els models i les rutes (vegeu `generated`: han de
 * coincidir amb el que fan `World.model`, `World.station`, `World.draga` i `World.shipyard` a vol/src/world.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../game');
export const read = (p) => JSON.parse(fs.readFileSync(path.join(GAME, p), 'utf8'));
export const jsons = (dir) =>
  fs.existsSync(path.join(GAME, dir)) ? fs.readdirSync(path.join(GAME, dir)).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), read(`${dir}/${f}`)]) : [];

/** El món. `fail(on, què)` rep el que hi ha repetit o que no lliga (per defecte, res). */
export function loadWorld(fail = () => {}) {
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
  /** A quina zona és cada lloc, plataforma i ruta (per al catàleg del dissenyador). */
  const zoneOf = new Map();
  /** Els punts de cada ruta (per mesurar-la). */
  const routePoints = new Map();
  let zone = '';
  const add = (set, id, where) => {
    if (set.has(id)) fail(where, `«${id}» està repetit`);
    set.add(id);
    if (!zoneOf.has(id)) zoneOf.set(id, zone);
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
    } else if (m.type === 'fira') {
      for (const s of ['', '-pad1', '-pad2', '-pad3', '-near', '-outside']) add(places, m.id + s, where);
      for (const k of [1, 2, 3]) add(pads, `${m.id}-pad${k}`, where);
    } else if (m.type === 'graveyard' || m.type === 'tank') {
      add(places, m.id, where);
    } else if (m.type === 'toll') {
      for (const s of ['', '-before', '-after', '-guards']) add(places, m.id + s, where);
    } else if (m.type === 'city') {
      for (const s of ['', '-far', '-near', '-pool', '-valve', '-guards', '-gate', '-pad1', '-pad2']) add(places, m.id + s, where);
      for (const k of [1, 2]) add(pads, `${m.id}-pad${k}`, where);
      for (const s of ['run', 'pipe']) add(routes, `${m.id}-${s}`, where);
    } else if (m.type === 'counting') {
      for (const s of ['', '-far', '-mouth', '-out', '-inside', '-tresorer', '-pad', '-guards']) add(places, m.id + s, where);
      add(pads, `${m.id}-pad`, where);
    } else fail(where, `model desconegut: ${m.type}`);
  }

  for (const id of system.zones) {
    const z = zoneFiles.get(id);
    if (!z) continue;
    zone = id;
    const where = `world/${id}.json`;
    for (const p of Object.keys(z.places ?? {})) add(places, p, where);
    for (const m of z.models ?? []) generated(m, where);
    for (const r of z.routes ?? []) {
      add(routes, r.id, where);
      if (r.points) routePoints.set(r.id, r.points);
      if (r.start) add(places, r.start.place, where);
    }
    for (const p of z.pieces ?? []) add(pieces, p.id, where);
    // (els fars apagats: la plataforma `<far>-pad`)
    for (const l of z.lighthouses ?? []) {
      add(places, `${l.id}-pad`, where);
      add(pads, `${l.id}-pad`, where);
    }
    // (la xucladora mare: el lloc `<planeta>-siphon`)
    for (const s of z.siphons ?? []) add(places, `${s.target}-siphon`, where);
  }

  const surfaces = new Map(jsons('surfaces'));
  /** Els llocs de les superfícies (la plataforma de la vila, la torre). */
  const surfacePlaces = new Set();
  for (const s of surfaces.values()) {
    if (s.village) surfacePlaces.add('village');
    if (s.tower) surfacePlaces.add('tower');
    // (les altres plataformes: les salines i la bomba d'Aqua)
    for (const p of s.pads ?? []) surfacePlaces.add(p.id);
  }

  const stations = read('stations.json');
  const fleet = read('fleet.json');
  const fleetShips = new Set(Object.keys(fleet.ships ?? {}));
  return { system, planets, zoneFiles, places, pads, routes, pieces, beacons, zoneOf, routePoints, surfaces, surfacePlaces, stations, fleet, fleetShips };
}

/** On és una cosa amb `pos`, o amb `offset` des d'un planeta (`from`). null si és des d'una altra cosa. */
function resolvePos(w, o) {
  if (o.pos) return o.pos;
  const base = w.system.planets.find((p) => p.id === o.from)?.pos;
  return base ? base.map((x, k) => x + (o.offset?.[k] ?? 0)) : null;
}

/** Els llocs d'una estació, des del centre: metres cap enfora (cap on mira la boca); tots són 71 m més avall o 87 (les plataformes). */
const STATION_ALONG = { mouth: 122, near: 542, outside: 362, pad1: 63, pad2: 63, pad3: 63 };

/** Els llocs de la ciutat (vol/src/ciutat.ts, `buildCity`), des del seu centre i amb la mitja volta del grup ja feta. */
const CITY = { far: [-400, 350, 2700], near: [0, 210, 1050], pool: [264, 86, 80], valve: [187, -150, -320], guards: [0, -470, 0], gate: [0, -170, -900], pad1: [-78, -116, 400], pad2: [-78, 100, -400] };

/**
 * On és un lloc ([x, y, z]), si se sap sense el joc: els de les zones, i els que posa un model (els d'una estació, cap
 * enfora des de la boca; els del far..., on és el model). null si no.
 */
export function placePos(w, id) {
  const city = /^ciutat-(\w+)$/.exec(id), o = city && CITY[city[1]];
  if (o) return w.zoneFiles.get('ciutat').models[0].pos.map((v, k) => v + o[k]);
  for (const z of w.zoneFiles.values()) {
    const p = z.places?.[id];
    if (p) return resolvePos(w, p);
  }
  for (const z of w.zoneFiles.values()) {
    for (const m of z.models ?? []) {
      if (!(id === m.id || id.startsWith(`${m.id}-`) || (m.pad && m.pad.id === id))) continue;
      const pos = resolvePos(w, m);
      const along = STATION_ALONG[id.slice(m.id.length + 1)];
      if (!pos || m.type !== 'station' || !along) return pos;
      const f = typeof m.faces === 'string' ? w.system.planets.find((q) => q.id === m.faces).pos : m.faces.map((x, k) => x ?? pos[k]);
      const d = f.map((x, k) => (k === 1 ? 0 : x - pos[k]));
      const l = Math.hypot(...d) || 1;
      return pos.map((x, k) => x + (d[k] / l) * along - (k === 1 ? (id.includes('-pad') ? 87 : 71) : 0));
    }
  }
  return null;
}

/** La llargada d'una ruta, en metres (de punt a punt); null si no se sap. */
export function routeLength(w, id) {
  const pts = w.routePoints.get(id);
  if (!pts) return null;
  let d = 0;
  for (let i = 1; i < pts.length; i++) d += Math.hypot(...pts[i].map((x, k) => x - pts[i - 1][k]));
  return d;
}

/** Les claus de les missions que són llocs, rutes, peces, fars, plataformes. */
const PLACE_KEYS = new Set(['place', 'facing', 'respawn', 'meet', 'near', 'zone', 'from', 'interaction', 'measure', 'land', 'dock']);

/** Que tot el que esmenta una missió (llocs, rutes, peces, fars, estacions) hi sigui. */
export function checkMissionRefs(where, m, w, fail) {
  const KINDS = { rings: w.routes, pieces: w.pieces, beaconLight: w.beacons, landSurface: w.surfacePlaces, berth: new Set(Object.keys(w.stations)) };
  // Els llocs que posa la missió mateixa: les naus aparcades (`near`), els objectes, els blancs i les naus que fan una
  // ruta (la condició `near`) (i `player`, la nau, per a la presentació).
  const own = new Set([...(m.parked ?? []).map((a) => a.near).filter(Boolean), ...(m.objects ?? []).map((o) => o.id), ...(m.targets ?? []).map((o) => o.id), ...m.phases.flatMap((f) => (f.movers ?? []).map((x) => x.id)), 'control', 'player']);
  const parkedShips = new Set((m.parked ?? []).map((a) => a.ship));
  if (m.station && !w.stations[m.station]) fail(where, `l'estació no és a stations.json: ${m.station}`);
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
      if (!w.places.has(v) && !own.has(v) && !w.pads.has(v) && !w.surfacePlaces.has(v)) fail(where, `${trail}: el lloc no hi és: ${v}`);
    } else if (KINDS[key] && !KINDS[key].has(v)) fail(where, `${trail}: no hi és: ${v}`);
    else if (key === 'surface' && !w.surfaces.has(v)) fail(where, `${trail}: no hi ha superfície per a ${v}`);
  };
  walk(m, '', '');
}
