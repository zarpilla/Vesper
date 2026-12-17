/**
 * El terreny d'una superfície (vegeu superficie.ts): les mides i els llocs del JSON (`useSurface`), el soroll, el relleu
 * i el color de cada vèrtex. Sense res del navegador (ni DOM ni WebGL), perquè també el pugui fer el worker
 * (terreny.worker.ts) mentre la nau entra a l'atmosfera: a les llunes grans són uns 400.000 vèrtexs, i fer-ho al fil del
 * joc l'aturava un o dos segons.
 */
import * as THREE from 'three';

/** Una superfície de game/surfaces/<planeta>.json (vegeu tebia.json). */
export interface SurfaceJ {
  size: number;
  segments: number;
  playable: number;
  ceiling: number;
  gravity: number;
  water: number;
  clouds: { low: number; high: number };
  weather: { wet: Weather; dry: Weather };
  /** El planeta gran que es veu al cel. */
  sky: { planet: string; radius: number; dir: [number, number, number]; distance: number; rotation: [number, number, number]; fallbackColor: string };
  terrain: {
    base: { height: number; amp: number; scale: number; offset: [number, number]; detail: { amp: number; scale: number } };
    edges: { from: number; to: number; height: number; ridge: number; scale: number };
    ranges: { from: number; to: number; height: number; scale: number; offset: number; edgeFade: number }[];
    river?: { curve: [number, number, number][]; wobble: number; floor: number; banks: [number, number] };
    /**
     * El mar vell (Aqua): on el soroll gran (`scale`, `offset`) passa de `coast[0]` a `coast[1]`, el terra baixa fins al
     * fons (`floor`), en `terraces` graons (les costes de quan el mar baixava). Al fons, la sal: plana, amb ones fines.
     */
    sea?: { scale: number; offset: [number, number]; coast: [number, number]; floor: number; terraces: number };
    /** Les fosses a cel obert (Ferrum): el terra baixa `depth` en `terraces` graons, del radi `r` cap al centre. */
    pits?: { pos: [number, number]; r: number; depth: number; terraces: number }[];
  };
  /** Els camps regats (Terra-2): cercles verds o daurats (`ripe`), amb el braç de reg que gira del centre. */
  fields?: { pos: [number, number]; r: number; ripe?: boolean }[];
  /** La plataforma principal (la de l'estació: a la Tèbia, Alena). */
  village: { pos: [number, number | null, number]; plateau: [number, number]; padRadius: number };
  /** Els altres llocs on s'aterra (cada un amb la seva plataforma i el nom a `ui.world.surface.pads.<id>`). */
  pads?: { id: string; pos: [number, number]; plateau: [number, number]; padRadius: number; kind?: PadKind; y?: number; secret?: boolean }[];
  /** L'id de la plataforma principal (per al nom). */
  villageId?: string;
  /** Com és el poble de la plataforma principal. */
  villageKind?: PadKind;
  tower?: { pos: [number, number]; hill: [number, number]; hp: number; height: number; radius: number };
  /** El temps no canvia (Aqua: sempre sec, sense núvols ni pluja). */
  fixedWeather?: 'dry' | 'wet';
  /** D'on s'arriba de l'espai (per sobre dels núvols), mirant a la plataforma principal. */
  arrive?: [number, number, number];
  /** La plana de més enllà del terreny: l'altura i el color. */
  beyond?: { y: number; color: string };
  /** Els colors del terra (si no, els de la Tèbia). */
  colors?: { dust: string; rock: string; dark: string; bed: string; village: string; salt?: string; saltDark?: string; field?: string; ripe?: string };
  /** La llum (si no, la de la Tèbia): el color del sol, el cel i el terra de la llum ambiental, i quanta n'hi ha. */
  light?: { sun: string; sky: string; ground: string; hemi: number };
  /** La pols que porta el vent (seca). */
  dustColor?: string;
  /** La Canonada: una canonada sobre el terra, de punt a punt (x, z). */
  pipes?: { points: [number, number][]; radius: number }[];
  /** Vaixells encallats (x, z, angle en graus, llargada). */
  hulls?: [number, number, number, number][];
  /** El que s'hi troba volant (vegeu descobertes.ts). */
  finds?: unknown;
}
export const SURFACES: Record<string, SurfaceJ> = Object.fromEntries(
  Object.entries(import.meta.glob('../../game/surfaces/*.json', { eager: true, import: 'default' }) as Record<string, SurfaceJ>).map(([k, v]) => [k.replace(/^.*\/|\.json$/g, ''), v]),
);

// La superfície que es fa servir ara (n'hi ha una de sola a la vegada): les mides i els llocs, del JSON (`useSurface`).
export let S: SurfaceJ;
/** La mida del terreny (la part jugable és la del mig, `PLAYABLE`). */
export let SIZE = 0, SEG = 0, PLAYABLE = 0;
/** Per sobre d'aquesta altura es torna a l'espai. */
export let CEILING = 0;
export let G = 0, CLOUD_LOW = 0, CLOUD_HIGH = 0, WATER = 0;
export let VILLAGE = new THREE.Vector3(), TOWER = new THREE.Vector3();
export let PAD_R = 0, TOWER_HP = 0, TOWER_H = 0, TOWER_R = 0;
export let WET: Weather, DRY: Weather;
/** Com és el poble del voltant d'una plataforma. */
export type PadKind = 'village' | 'port' | 'saltworks' | 'pump' | 'mine' | 'pit' | 'foundry' | 'farm' | 'greenhouse';
/** Totes les plataformes de la superfície (la primera, la principal). */
export interface Pad {
  id: string;
  pos: THREE.Vector3;
  r: number;
  plateau: [number, number];
  kind: PadKind;
  /** No es marca (ni al visor ni al mapa) fins que una missió hi porta (tasca 1182): la draga de sal d'Aqua. */
  secret?: boolean;
}
export let PADS: Pad[] = [];
/** Les superfícies que hi ha (els planetes on es pot baixar). */
export const SURFACE_PLANETS = Object.keys(SURFACES);

export function useSurface(planet: string) {
  const j = SURFACES[planet];
  if (!j) throw new Error(`Falta game/surfaces/${planet}.json`);
  S = j;
  ({ size: SIZE, segments: SEG, playable: PLAYABLE, ceiling: CEILING, gravity: G, water: WATER } = j);
  CLOUD_LOW = j.clouds.low;
  CLOUD_HIGH = j.clouds.high;
  // (sense altura, la del terreny d'on és: s'ha de calcular quan ja hi ha `S` i encara no hi ha les plataformes)
  PADS = [];
  const [vx, vy, vz] = j.village.pos;
  VILLAGE = new THREE.Vector3(vx, vy ?? 0, vz);
  if (vy === null) VILLAGE.y = baseHeight(vx, vz) + 2;
  PAD_R = j.village.padRadius;
  if (j.tower) {
    TOWER = new THREE.Vector3(j.tower.pos[0], 0, j.tower.pos[1]);
    ({ hp: TOWER_HP, height: TOWER_H, radius: TOWER_R } = j.tower);
  } else TOWER_HP = TOWER_H = TOWER_R = 0;
  ({ wet: WET, dry: DRY } = j.weather);
  PADS = [{ id: j.villageId ?? 'village', pos: VILLAGE.clone(), r: PAD_R, plateau: j.village.plateau, kind: j.villageKind ?? 'village' }];
  // (les altres plataformes, a l'altura del terreny d'on són, si no en diuen una)
  for (const q of j.pads ?? []) PADS.push({ id: q.id, pos: new THREE.Vector3(q.pos[0], 0, q.pos[1]), r: q.padRadius, plateau: q.plateau, kind: q.kind ?? 'village', secret: q.secret });
  for (const [i, q] of (j.pads ?? []).entries()) PADS[i + 1]!.pos.y = q.y ?? baseHeight(q.pos[0], q.pos[1]) + 2;
}
export interface Weather {
  zenith: string;
  horizon: string;
  fog: [number, number];
  stars: number;
  sun: number;
}

// ─── Soroll ─────────────────────────────────────────────────────────────────

export function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** -1..1 aprox. */
export function fbm(x: number, y: number, oct = 5): number {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * (vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1);
    a *= 0.5;
    f *= 2.03;
  }
  return s;
}
/** 0..1: crestes. */
export function ridged(x: number, y: number, oct = 4): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(vnoise(x * f + i * 31.7, y * f + i * 5.3) * 2 - 1);
    s += a * r * r;
    n += a;
    a *= 0.5;
    f *= 2.1;
  }
  return s / n;
}
export const smooth = (a: number, b: number, v: number) => {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ─── La regió: Alena, el canó del riu i la serralada de la Kessel ──────

// La vila (`village`: la plataforma, a l'altiplà), la torre de la Kessel (`tower`: punts de vida, uns 6 segons de
// canons amb la Bessona; l'altura fins a la boca, d'on surt el raig, i el radi de les potes, per xocar-hi).

/** El riu (el canó): la x del centre a cada z (una suma de sinus, `terrain.river.curve`: [amplada, període, fase]). */
export const riverX = (z: number) => (S.terrain.river?.curve ?? []).reduce((x, [a, p, f]) => x + a * Math.sin(z / p + f), 0);

/** Com és de mar vell un punt (0, terra ferma; 1, el fons), sense graons. */
export function seaDepth(x: number, z: number): number {
  const sea = S.terrain.sea;
  if (!sea) return 0;
  const s = fbm(x / sea.scale + sea.offset[0], z / sea.scale + sea.offset[1], 4);
  return smooth(sea.coast[0], sea.coast[1], -s);
}

export function baseHeight(x: number, z: number): number {
  const { base, edges, ranges } = S.terrain;
  let h = base.height + base.amp * fbm(x / base.scale + base.offset[0], z / base.scale + base.offset[1], 5) + base.detail.amp * fbm(x / base.detail.scale, z / base.detail.scale, 3);
  // Les muntanyes de les vores (amaguen el final del món).
  const e = Math.max(Math.abs(x), Math.abs(z));
  const m = smooth(edges.from, edges.to, e);
  h += m * (edges.height + edges.ridge * ridged(x / edges.scale, z / edges.scale, 4));
  // Les serralades (a la Tèbia, la del nord, on la Kessel ha plantat la torre).
  for (const r of ranges) h += r.height * smooth(r.from, r.to, z) * ridged(x / r.scale + r.offset, z / r.scale, 4) * (1 - m * r.edgeFade);
  // El mar vell: baixa en graons fins al fons de sal (on es van quedant les costes velles).
  const sea = S.terrain.sea;
  if (sea) {
    const d = seaDepth(x, z) * (1 - m);
    const q = d * sea.terraces, i = Math.floor(q);
    const stepped = Math.min(1, (i + smooth(0.7, 1, q - i)) / sea.terraces);
    const floor = sea.floor + 1.5 * fbm(x / 70, z / 70, 2) + 4 * fbm(x / 900, z / 900, 2);
    h = h + (floor - h) * stepped;
  }
  // Les fosses de les mines: graons cap avall, fins al fons pla.
  for (const f of S.terrain.pits ?? []) {
    const d = Math.hypot(x - f.pos[0], z - f.pos[1]);
    if (d >= f.r) continue;
    const q = smooth(f.r, f.r * 0.3, d) * f.terraces, i = Math.floor(q);
    h -= (f.depth * Math.min(f.terraces, i + smooth(0.6, 1, q - i))) / f.terraces;
  }
  return h;
}

/** L'altura del terreny (la funció que fa la malla; per xocar es fa servir la malla mateixa, `Superficie.alcada`). */
export function terrainHeight(x: number, z: number): number {
  let h = baseHeight(x, z);
  // El canó del riu.
  const rv = S.terrain.river;
  if (rv) {
    const d = Math.abs(x - riverX(z)) + rv.wobble * fbm(x / 300, z / 300, 2);
    const background = rv.floor + 5 * fbm(x / 90, z / 90, 2);
    h = background + (h - background) * smooth(rv.banks[0], rv.banks[1], d);
  }
  // Els altiplans de les plataformes (plans).
  for (const q of PADS) {
    const dv = Math.hypot(x - q.pos.x, z - q.pos.z);
    if (dv < q.plateau[1]) h = q.pos.y + (h - q.pos.y) * smooth(q.plateau[0], q.plateau[1], dv);
  }
  // El turó de la torre (una mica aplanat).
  if (S.tower) {
    const dt = Math.hypot(x - TOWER.x, z - TOWER.z);
    const ht = baseHeight(TOWER.x, TOWER.z);
    h = ht + (h - ht) * smooth(S.tower.hill[0], S.tower.hill[1], dt);
  }
  return h;
}


/** El relleu i el color del terreny de `planet` (amb núvols, `clouds`, si el temps no és fix), i l'altura de cada vèrtex. */
export function buildTerrain(planet: string, clouds: boolean): { geo: THREE.BufferGeometry; heights: Float32Array; wet: boolean } {
  useSurface(planet);
  const wet = S.fixedWeather ? S.fixedWeather === 'wet' : clouds;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const heights = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const h = terrainHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
    heights[i] = h;
  }
  geo.computeVertexNormals();
  geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
  paintTerrain(geo, wet);
  return { geo, heights, wet };
}

/** Pinta el color de cada vèrtex del terreny (seca o amb núvols: `wet`). */
export function paintTerrain(geo: THREE.BufferGeometry, wet: boolean) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
  const cs = S.colors;
  const dust = new THREE.Color(cs?.dust ?? (wet ? '#8a84a6' : '#a8949c'));
  const rock = new THREE.Color(cs?.rock ?? '#5a5068'), darkColor = new THREE.Color(cs?.dark ?? '#3a3346');
  const lichen = new THREE.Color(wet ? '#5c7a70' : '#8c7e74');
  const bed = new THREE.Color(cs?.bed ?? (wet ? '#4a4658' : '#ddd5da'));
  const village = new THREE.Color(cs?.village ?? '#77708a');
  const salt = new THREE.Color(cs?.salt ?? '#efece6'), saltDark = new THREE.Color(cs?.saltDark ?? '#c9c4bb');
  const field = new THREE.Color(cs?.field ?? '#5f7a3a'), ripe = new THREE.Color(cs?.ripe ?? '#c9a24a');
  const c = new THREE.Color(), crusted = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), pend = 1 - nor.getY(i);
    const n = fbm(x / 420, z / 420, 3);
    c.copy(dust);
    // (les planes baixes: líquens si plou; morts si no)
    if (!S.terrain.sea) c.lerp(lichen, smooth(0.0, 0.35, n) * smooth(330, 230, y) * smooth(0.12, 0.04, pend) * 0.8);
    c.lerp(rock, smooth(0.18, 0.42, pend));
    c.lerp(darkColor, smooth(0.45, 0.7, pend) * 0.7);
    // El llit del riu: mullat o una crosta de sal (amb esquerdes).
    // El mar vell: la sal del fons (amb polígons i crostes) i les costes en graons.
    const sd = seaDepth(x, z);
    if (sd > 0) {
      const cracks = smooth(0.03, 0.0, Math.abs(fbm(x / 22, z / 22, 2))) * 0.25;
      const crust = smooth(0.1, 0.5, fbm(x / 600 + 3, z / 600, 3)) * 0.5;
      c.lerp(crusted.copy(salt).lerp(saltDark, crust + cracks), smooth(0.2, 0.9, sd) * (1 - smooth(0.2, 0.5, pend)));
    }
    const d = S.terrain.river ? Math.abs(x - riverX(z)) : 1e9;
    const bedK = smooth(95, 45, d) * smooth(60, 30, y);
    if (bedK > 0) {
      const left = wet ? 1 : 0.82 + 0.18 * smooth(0.04, 0.1, Math.abs(fbm(x / 14, z / 14, 2)));
      c.lerp(bed, bedK).multiplyScalar(1 - bedK * (1 - left));
    }
    for (const [k, f] of (S.fields ?? []).entries()) {
      const d = Math.hypot(x - f.pos[0], z - f.pos[1]);
      if (d < f.r) c.lerp(f.ripe ? ripe : field, smooth(f.r, f.r - 40, d) * (0.85 + 0.15 * hash(k, Math.round(d / 60))));
    }
    for (const q of PADS) c.lerp(village, smooth(q.plateau[1], q.plateau[0], Math.hypot(x - q.pos.x, z - q.pos.z)) * 0.6);
    c.multiplyScalar(0.88 + 0.22 * (n * 0.5 + 0.5));
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

