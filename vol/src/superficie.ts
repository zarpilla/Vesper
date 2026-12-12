/**
 * La superfície d'un planeta (prototip: la Lluna Tèbia). No és el planeta sencer: és una regió feta a mà, d'uns
 * 8 × 8 km jugables, amb una escena pròpia. S'hi entra des de l'espai travessant l'atmosfera (la transició, a
 * main.ts) i se'n surt pujant per sobre de `CEILING`. Les mides, el terreny, el temps, la vila i la torre són a
 * game/surfaces/<planeta>.json; aquí hi ha com es fa.
 *
 * Dos estats de la lluna, per provar-los (`?nuvols=0` a l'adreça, o `V` a dins):
 *  - amb núvols: el cel encara és espès, hi ha una capa de núvols que s'ha de travessar, plou una mica i el riu del
 *    canó porta aigua; la torre de la Kessel encara no xucla;
 *  - seca: la Draga ja hi ha passat. Cel prim i fosc (es veuen estrelles), sense núvols, el riu és una crosta de sal,
 *    pols a l'aire i la torre de la Kessel envia l'aire cap amunt.
 * Quan la torre cau (es pot destruir a les missions amb armes), hi torna a ploure a poc a poc: primer uns quants núvols
 * prims, després més, i al final la pluja.
 *
 * El vol: el mateix d'arcade de l'espai, amb gravetat. Amb velocitat, la nau sustenta; a poc a poc (menys de ~35)
 * entra en **suspensió**: es posa plana sola, i amunt/avall (el ratolí o les fletxes) puja i baixa, amb inèrcia.
 * S'aterra tocant a poc a poc (a la plataforma de la vila, o a terra si és planera); W per tornar-se a enlairar.
 */
import * as THREE from 'three';
import { quality } from './quality';
import type { Frame } from './input';
import { instance, materialsNamed, planetTex } from './models';
import type { Ship } from './ships';
import { t } from './text';
import { fadeNearBeam } from './world';

/** Una superfície de game/surfaces/<planeta>.json (vegeu tebia.json). */
interface SurfaceJ {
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
const SURFACES: Record<string, SurfaceJ> = Object.fromEntries(
  Object.entries(import.meta.glob('../../game/surfaces/*.json', { eager: true, import: 'default' }) as Record<string, SurfaceJ>).map(([k, v]) => [k.replace(/^.*\/|\.json$/g, ''), v]),
);

// La superfície que es fa servir ara (n'hi ha una de sola a la vegada): les mides i els llocs, del JSON (`useSurface`).
let S: SurfaceJ;
/** La mida del terreny (la part jugable és la del mig, `PLAYABLE`). */
let SIZE = 0, SEG = 0, PLAYABLE = 0;
/** Per sobre d'aquesta altura es torna a l'espai. */
export let CEILING = 0;
let G = 0, CLOUD_LOW = 0, CLOUD_HIGH = 0, WATER = 0;
let VILLAGE = new THREE.Vector3(), TOWER = new THREE.Vector3();
let PAD_R = 0, TOWER_HP = 0, TOWER_H = 0, TOWER_R = 0;
let WET: Weather, DRY: Weather;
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
let PADS: Pad[] = [];
/** Les superfícies que hi ha (els planetes on es pot baixar). */
export const SURFACE_PLANETS = Object.keys(SURFACES);

function useSurface(planet: string) {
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
const UP = new THREE.Vector3(0, 1, 0);

// ─── Soroll ─────────────────────────────────────────────────────────────────

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** -1..1 aprox. */
function fbm(x: number, y: number, oct = 5): number {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * (vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1);
    a *= 0.5;
    f *= 2.03;
  }
  return s;
}
/** 0..1: crestes. */
function ridged(x: number, y: number, oct = 4): number {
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
const _up = new THREE.Vector3();
const smooth = (a: number, b: number, v: number) => {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ─── La regió: Alena, el canó del riu i la serralada de la Kessel ──────

// La vila (`village`: la plataforma, a l'altiplà), la torre de la Kessel (`tower`: punts de vida, uns 6 segons de
// canons amb la Bessona; l'altura fins a la boca, d'on surt el raig, i el radi de les potes, per xocar-hi).

/** El riu (el canó): la x del centre a cada z (una suma de sinus, `terrain.river.curve`: [amplada, període, fase]). */
const riverX = (z: number) => (S.terrain.river?.curve ?? []).reduce((x, [a, p, f]) => x + a * Math.sin(z / p + f), 0);

/** Com és de mar vell un punt (0, terra ferma; 1, el fons), sense graons. */
function seaDepth(x: number, z: number): number {
  const sea = S.terrain.sea;
  if (!sea) return 0;
  const s = fbm(x / sea.scale + sea.offset[0], z / sea.scale + sea.offset[1], 4);
  return smooth(sea.coast[0], sea.coast[1], -s);
}

function baseHeight(x: number, z: number): number {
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
function terrainHeight(x: number, z: number): number {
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

// ─── Textures fetes amb codi ──────────────────────────────────────────────────

function detailTexture(): THREE.Texture {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // (soroll que es repeteix: període de 8 i 32 cel·les)
      const f = (px: number, py: number, p: number) => {
        const xi = Math.floor(px), yi = Math.floor(py), xf = px - xi, yf = py - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const h = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p);
        const A = h(xi, yi), B = h(xi + 1, yi), C = h(xi, yi + 1), D = h(xi + 1, yi + 1);
        return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v;
      };
      const v = 0.55 * f(x / 32, y / 32, 8) + 0.3 * f(x / 8, y / 8, 32) + 0.15 * hash(x, y);
      const b = Math.round(255 * (0.78 + 0.3 * v));
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(SIZE / 24, SIZE / 24);
  t.anisotropy = quality.startSpec.anisotropy;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTexture(): THREE.Texture {
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 3) * Math.PI * 2, r = hash(i, 7) * 30;
    const x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r * 0.6, rr = 22 + hash(i, 11) * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ─── Els dos estats de la lluna ─────────────────────────────────────────────

interface Weather {
  zenith: string;
  horizon: string;
  fog: [number, number];
  stars: number;
  sun: number;
}
const CLOUD_COLOR = new THREE.Color('#ebe6f2');

export interface SurfaceStep {
  warning: string | null;
  /** Un cop (0..1, per sacsejar la càmera). */
  crash: number;
  land: boolean;
  leave: boolean;
}

export class Surface {
  readonly scene = new THREE.Scene();
  clouds: boolean;
  /** On cal aterrar (el centre de la plataforma principal). */
  readonly pad = new THREE.Vector3();
  /** Totes les plataformes (la primera, la principal), amb el centre a dalt de tot. */
  readonly pads: Pad[];
  /** La mida de la part jugable (de -half a half, en x i en z). */
  readonly half: number;
  private readonly heights: Float32Array;
  private readonly terrain: THREE.Mesh;
  private readonly sky: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly fixed = new THREE.Group();
  private readonly cloudLayer = new THREE.Group();
  private readonly water: THREE.Mesh;
  private readonly rain: THREE.LineSegments;
  private readonly rainPos: Float32Array;
  private readonly dust: THREE.Points;
  private readonly dustCloudPos: Float32Array;
  private readonly stars: THREE.Points;
  private readonly towerBeam: THREE.Mesh;
  /** El cap de la torre (s'amaga quan cau) i els materials de l'anell de llum. */
  private readonly towerHead: THREE.Object3D;
  private readonly towerLights: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[];
  /** On es disparen els trets: el mig del cap de la torre. */
  readonly towerCentre = new THREE.Vector3();
  towerHp: number;
  towerDown = false;
  /** Com plou (0, seca; 1, amb núvols i pluja). Quan cau la torre, puja a poc a poc fins a 1. */
  private wetK = 1;
  /** S'asseca a poc a poc (`dryOut`): quant baixa `wetK` per segon (0, no). */
  private drying = 0;
  private readonly padBeams: THREE.Mesh[] = [];
  private readonly ferrumMat: THREE.MeshStandardMaterial;
  private readonly sun: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private weather: Weather;
  /**
   * El pes de la nau, per la càrrega (1, buida): amb més pes, en suspensió els propulsors aguanten menys, cau més de
   * pressa i costa més pujar. El posa la missió (`load` de la fase).
   */
  weight = 1;
  private vy = 0;
  private landed: { pos: THREE.Vector3; gas0: number | null; t: number; pad: boolean; padId?: string } | null = null;
  private t = 0;

  /** `planet`: la superfície de game/surfaces/<planeta>.json. */
  constructor(readonly planet: string, clouds: boolean) {
    useSurface(planet);
    this.half = PLAYABLE;
    if (S.fixedWeather) clouds = S.fixedWeather === 'wet';
    this.heights = new Float32Array((SEG + 1) * (SEG + 1));
    this.towerHp = TOWER_HP;
    this.towerDown = !S.tower;
    this.weather = WET;
    this.clouds = clouds;
    const s = this.scene;
    this.fog = new THREE.Fog('#c8c0dc', 500, 7500);
    s.fog = this.fog;
    const sunDirection = new THREE.Vector3(-0.62, 0.3, 0.72).normalize();
    this.sun = new THREE.DirectionalLight('#ffe2c8', 2.6);
    this.sun.position.copy(sunDirection).multiplyScalar(100);
    s.add(this.sun);
    this.hemi = new THREE.HemisphereLight('#a99fd0', '#3a3044', 0.9);
    s.add(this.hemi);

    // El cel: un degradat de l'horitzó al zenit, amb el sol (i el blanc de dins dels núvols).
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenit: { value: new THREE.Color() },
        uHoritzo: { value: new THREE.Color() },
        uSol: { value: sunDirection },
        uBlanc: { value: 0 },
        uNuvol: { value: CLOUD_COLOR },
      },
      vertexShader: `varying vec3 vD; void main() { vD = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uZenit; uniform vec3 uHoritzo; uniform vec3 uSol; uniform float uBlanc; uniform vec3 uNuvol; varying vec3 vD;
        void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0);
          // (una calitja ampla sobre l'horitzó, del color de la boira: si el cel es torna fosc de seguida, la plana del
          // fons es veu com una vora recta)
          // (l'horitzó, en sRGB com la boira dels materials: si no, el cel just a sobre és més fosc que la plana i es veu
          // la ratlla; el zenit es queda com estava)
          vec3 hz = mix(uHoritzo * 12.92, 1.055 * pow(uHoritzo, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), uHoritzo));
          vec3 c = mix(hz, uZenit, pow(smoothstep(0.0, 0.55, h), 0.75));
          float s = max(dot(d, uSol), 0.0);
          c += vec3(1.0, 0.85, 0.7) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25);
          c = mix(c, uNuvol, uBlanc);
          // (un gra d'1/255, perquè el degradat fosc no faci bandes)
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 16), this.skyMat);
    this.sky.renderOrder = -2;
    s.add(this.sky);

    // Les estrelles (només es veuen amb el cel prim).
    const sp: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3(hash(i, 1) - 0.5, hash(i, 2) * 0.9 + 0.02, hash(i, 3) - 0.5).normalize().multiplyScalar(50000);
      sp.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ece8f6', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }));
    this.stars.renderOrder = -1;
    s.add(this.stars);

    // El planeta gran del cel (`sky`; a la Lluna Tèbia, Ferrum, que en té la meitat del cel).
    const sk = S.sky;
    const ferrumTex = planetTex(sk.planet);
    this.ferrumMat = new THREE.MeshStandardMaterial({ map: ferrumTex ?? undefined, color: ferrumTex ? '#ffffff' : sk.fallbackColor, roughness: 1, fog: false, transparent: true });
    const ferrum = new THREE.Mesh(new THREE.SphereGeometry(sk.radius, 96, 48), this.ferrumMat);
    // (alt i a la dreta de l'arribada, que no tapi la vila)
    ferrum.position.set(...sk.dir).normalize().multiplyScalar(sk.distance);
    ferrum.rotation.set(...sk.rotation);
    ferrum.renderOrder = -1;
    s.add(ferrum);
    this.fixed.add(this.sky, this.stars, ferrum);
    s.add(this.fixed);

    // El terreny.
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const h = terrainHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      this.heights[i] = h;
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detailTexture(), roughness: 1, metalness: 0 }));
    s.add(this.terrain);
    // Més enllà del terreny, una plana dins la boira (perquè no s'acabi el món a l'horitzó).
    const edge = new THREE.Mesh(new THREE.RingGeometry(SIZE * 0.48, 60000, 64, 1), new THREE.MeshStandardMaterial({ color: S.beyond?.color ?? '#5d5470', roughness: 1 }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = S.beyond?.y ?? 300;
    s.add(edge);

    // L'aigua del riu (amb núvols).
    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(SIZE, SIZE),
      new THREE.MeshStandardMaterial({ color: '#3a5a72', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.88 }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER;
    s.add(this.water);

    // La capa de núvols: trossos (no un sostre sencer), perquè des de sota es vegi el cel entre mig.
    const nt = cloudTexture();
    for (let i = 0; i < 340; i++) {
      const m = new THREE.SpriteMaterial({ map: nt, color: CLOUD_COLOR, transparent: true, opacity: 0.9, depthWrite: false });
      const sp = new THREE.Sprite(m);
      const x = (hash(i, 21) - 0.5) * Math.min(SIZE, 14000), z = (hash(i, 22) - 0.5) * Math.min(SIZE, 14000);
      // (més espessos al voltant d'on s'entra, perquè la travessa sigui de debò)
      sp.position.set(x, CLOUD_LOW + hash(i, 23) * (CLOUD_HIGH - CLOUD_LOW), z);
      const sc = 500 + hash(i, 24) * 800;
      sp.scale.set(sc * 1.6, sc, 1);
      this.cloudLayer.add(sp);
    }
    s.add(this.cloudLayer);

    // La pluja: ratlles al voltant de la càmera.
    this.rainPos = new Float32Array(1400 * 6);
    for (let i = 0; i < 1400; i++) {
      const x = (hash(i, 31) - 0.5) * 300, y = hash(i, 32) * 200, z = (hash(i, 33) - 0.5) * 300;
      this.rainPos.set([x, y, z, x - 0.4, y - 3.5, z], i * 6);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ color: '#c9d4ec', transparent: true, opacity: 0.35, depthWrite: false }));
    this.rain.frustumCulled = false;
    s.add(this.rain);

    // La pols (seca).
    this.dustCloudPos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) this.dustCloudPos.set([(hash(i, 41) - 0.5) * 400, (hash(i, 42) - 0.5) * 160, (hash(i, 43) - 0.5) * 400], i * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustCloudPos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: S.dustColor ?? '#d8c2b8', size: 0.3, transparent: true, opacity: 0.55, depthWrite: false }));
    this.dust.frustumCulled = false;
    s.add(this.dust);

    // Les plataformes: la principal (la vila) i les altres, cada una amb el seu poble.
    this.pads = PADS;
    this.pad.set(VILLAGE.x, VILLAGE.y + 1.6, VILLAGE.z);
    for (const q of PADS) {
      q.pos.y += 1.6;
      this.buildPad(q);
    }
    for (const pipe of S.pipes ?? []) this.buildPipe(pipe.points, pipe.radius);
    for (const h of S.hulls ?? []) this.buildHull(...h);
    for (const f of S.fields ?? []) this.buildPivot(f.pos[0], f.pos[1], f.r);

    // La torre de la Kessel, a la serralada: amb la lluna seca, envia l'aire cap amunt.
    const th = S.tower ? baseHeight(TOWER.x, TOWER.z) : -1e4;
    TOWER.y = th;
    const model = S.tower ? instance('tower') : null;
    if (model) {
      // (el model de Blender: models/blender/torre.py)
      model.position.set(TOWER.x, th, TOWER.z);
      s.add(model);
      model.updateMatrixWorld(true);
      this.towerHead = model.getObjectByName('cap') ?? new THREE.Group();
      this.towerLights = materialsNamed(model, 'torre_llum');
    } else if (!S.tower) {
      // (no n'hi ha: Aqua)
      this.towerHead = new THREE.Group();
      this.towerLights = [];
    } else {
      // (si el model no carrega: la torre feta amb codi, amb les mateixes mides)
      const red = new THREE.MeshStandardMaterial({ color: '#3a2a30', roughness: 0.7, metalness: 0.4 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4, 170, 8), red);
        leg.position.set(TOWER.x + Math.cos(a) * 14, th + 85, TOWER.z + Math.sin(a) * 14);
        leg.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
        s.add(leg);
      }
      const head = new THREE.Group();
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(26, 12, 22, 16), red);
      cap.position.set(TOWER.x, th + 175, TOWER.z);
      const light = new THREE.MeshBasicMaterial({ color: '#e0564a' });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(26, 2.4, 8, 32), light);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(TOWER.x, th + 187, TOWER.z);
      head.add(cap, ring);
      s.add(head);
      this.towerHead = head;
      this.towerLights = [light];
    }
    this.towerCentre.set(TOWER.x, th + 174, TOWER.z);
    const tg = new THREE.CylinderGeometry(60, 20, 1, 16, 1, true);
    tg.translate(0, 0.5, 0);
    this.towerBeam = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#ff8a7d', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.towerBeam.position.set(TOWER.x, th + TOWER_H, TOWER.z);
    this.towerBeam.scale.y = 6000;
    s.add(this.towerBeam);

    this.setWeather(clouds);
  }

  /** Una plataforma (`q`, el centre a dalt) i el seu poble: cúpules i cisternes, el port, les salines o la bomba. */
  private buildPad(q: Pad) {
    const s = this.scene, P = q.pos, R = q.r, top = P.y, base = top - 1.6;
    const metal = new THREE.MeshStandardMaterial({ color: '#4a4652', roughness: 0.6, metalness: 0.5 });
    const target = new THREE.MeshStandardMaterial({ color: '#cfc9d6', roughness: 0.8 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 2, 1.6, 40), metal);
    pad.position.set(P.x, base + 0.8, P.z);
    s.add(pad);
    const circle = new THREE.Mesh(new THREE.RingGeometry(R - 3, R - 2, 48), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(P.x, top + 0.05, P.z);
    s.add(circle);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      l.position.set(P.x + Math.cos(a) * (R + 0.5), top + 0.2, P.z + Math.sin(a) * (R + 0.5));
      s.add(l);
    }
    const beamGeo = new THREE.CylinderGeometry(8.5, 8.5, 1, 20, 1, true);
    beamGeo.translate(0, 0.5, 0);
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(P.x, top, P.z);
    beam.scale.y = 160;
    s.add(beam);
    this.padBeams.push(beam);
    fadeNearBeam(beam, 8.5);
    const seed = q.id.length * 7 + Math.round(P.x);
    const ground = (x: number, z: number) => this.height(x, z);
    if (q.kind === 'village') {
      for (let i = 0; i < 9; i++) {
        const a = 0.4 + (i / 9) * Math.PI * 1.7, r = 95 + hash(i, 51) * 90;
        const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
        if (i % 3 === 2) {
          // Una cisterna (amb el nivell de l'aigua pintat: on és seca, buida).
          const c = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 26, 24), target);
          c.position.set(x, base + 13, z);
          s.add(c);
          const capMesh = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
          capMesh.position.set(x, base + 26, z);
          s.add(capMesh);
        } else {
          const r2 = 14 + hash(i, 52) * 14;
          const d = new THREE.Mesh(new THREE.SphereGeometry(r2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), target);
          d.position.set(x, base - 1, z);
          s.add(d);
          const fin = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }));
          fin.position.set(x + r2 * 0.7, base + r2 * 0.45, z);
          s.add(fin);
        }
      }
    } else if (q.kind === 'port') {
      // El port d'Aqua: el moll de pedra on arribava el mar, dues grues, magatzems i cases baixes.
      const stone = new THREE.MeshStandardMaterial({ color: '#9a9284', roughness: 0.95 });
      const rust = new THREE.MeshStandardMaterial({ color: '#8a4a32', roughness: 0.7, metalness: 0.4 });
      // (alt: baixa fins al fons de sal, on abans hi havia l'aigua)
      const quay = new THREE.Mesh(new THREE.BoxGeometry(420, 70, 40), stone);
      quay.position.set(P.x, base + 1 - 35, P.z + R + 70);
      s.add(quay);
      for (let i = 0; i < 2; i++) {
        const x = P.x - 120 + i * 220, z = P.z + R + 80;
        const mast = new THREE.Mesh(new THREE.BoxGeometry(3, 46, 3), rust);
        mast.position.set(x, base + 23, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 60), rust);
        arm.position.set(x, base + 45, z + 22);
        arm.rotation.x = -0.12;
        s.add(mast, arm);
      }
      for (let i = 0; i < 14; i++) {
        const a = Math.PI * (0.9 + hash(seed, i) * 1.2), r = R + 50 + hash(i, seed) * 160;
        const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
        const w = 14 + hash(i, 61) * 26, d = 12 + hash(i, 62) * 18, h = 6 + hash(i, 63) * (i % 4 === 0 ? 22 : 8);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 4 === 0 ? metal : target);
        b.position.set(x, ground(x, z) + h / 2 - 0.5, z);
        b.rotation.y = hash(i, 64) * 0.4;
        s.add(b);
        if (i % 3 === 0) {
          const l = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }));
          l.position.set(x + w / 2 + 0.6, ground(x, z) + h * 0.6, z);
          s.add(l);
        }
      }
    } else if (q.kind === 'saltworks') {
      // Les salines (tasca 1183): basses de mides diferents, encaixades entre dics de terra (la salmorra, de verd a
      // rosa a mesura que es concentra; les del final, de sal blanca), munts de sal allargats i irregulars, i el
      // magatzem amb la cinta que els fa.
      const dyke = new THREE.MeshStandardMaterial({ color: '#b3a896', roughness: 1 });
      const brines = ['#c9dcd6', '#d8d0c6', '#e0bfb9', '#d6a3a6', '#c98f9c', '#f3f1ec'].map(
        (c, i) => new THREE.MeshStandardMaterial({ color: c, roughness: i === 5 ? 0.85 : 0.18, metalness: i === 5 ? 0 : 0.15 }),
      );
      let x0 = P.x - 280;
      for (let i = 0; i < 4; i++) {
        const w = 90 + hash(i, 74) * 50;
        let z0 = P.z + R + 50;
        for (let j = 0; j < 3; j++) {
          const d = 60 + hash(i * 3 + j, 75) * 40, x = x0 + w / 2, z = z0 + d / 2;
          // (el terra no és pla: els dics baixen fins al punt més baix i la salmorra queda al nivell del més alt)
          const hs = [ground(x - w / 2, z - d / 2), ground(x + w / 2, z - d / 2), ground(x - w / 2, z + d / 2), ground(x + w / 2, z + d / 2), ground(x, z)];
          const lo = Math.min(...hs) - 1.5, hi = Math.max(...hs) + 0.6;
          const water = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 0.4, d - 4), brines[Math.min(5, Math.floor(((i + j * 0.7) / 4.4) * 6))]!);
          water.position.set(x, hi, z);
          s.add(water);
          const wallH = hi + 0.9 - lo;
          for (const [ww, dd, dx, dz] of [[w, 3, 0, -d / 2], [w, 3, 0, d / 2], [3, d, -w / 2, 0], [3, d, w / 2, 0]] as const) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, dd), dyke);
            wall.position.set(x + dx, lo + wallH / 2, z + dz);
            s.add(wall);
          }
          z0 += d + 2;
        }
        x0 += w + 2;
      }
      // Els munts: cons allargats, amb la superfície trencada (com la sal amuntegada amb una pala).
      const pile = new THREE.MeshStandardMaterial({ color: '#efece5', roughness: 1, flatShading: true });
      const piles: THREE.Vector3[] = [];
      for (let i = 0; i < 6; i++) {
        const x = P.x + R + 55 + hash(i, 71) * 50, z = P.z - 90 + i * 34;
        const r = 10 + hash(i, 72) * 6, h = 9 + hash(i, 73) * 6;
        const g = new THREE.ConeGeometry(r, h, 14, 4);
        const pos = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < pos.count; k++) {
          const y = pos.getY(k);
          if (y > h / 2 - 0.01) continue;
          const n = 1 + (hash(k + i * 97, 76) - 0.5) * 0.35;
          pos.setX(k, pos.getX(k) * n);
          pos.setZ(k, pos.getZ(k) * n);
          pos.setY(k, y + (hash(k, 77 + i) - 0.5) * 0.8);
        }
        g.computeVertexNormals();
        const c = new THREE.Mesh(g, pile);
        c.scale.set(1.7, 1, 1);
        c.rotation.y = 0.3 + hash(i, 78) * 0.4;
        c.position.set(x, ground(x, z) + h / 2 - 1, z);
        s.add(c);
        piles.push(new THREE.Vector3(x, ground(x, z) + h - 1, z));
      }
      // El magatzem: parets clares de planxa, teulada a dues aigües i una cinta fins al primer munt.
      const wall = new THREE.MeshStandardMaterial({ color: '#a9a397', roughness: 0.8, metalness: 0.3 });
      const roof = new THREE.MeshStandardMaterial({ color: '#7d6a5e', roughness: 0.7, metalness: 0.4 });
      const hx = P.x - R - 55, hz = P.z, hg = ground(hx, hz);
      const shed = new THREE.Mesh(new THREE.BoxGeometry(50, 12, 24), wall);
      shed.position.set(hx, hg + 6 - 0.5, hz);
      // (un prisma de tres cares, amb el vèrtex amunt i aixafat: la teulada)
      const rg = new THREE.CylinderGeometry(14.5, 14.5, 52, 3, 1).rotateY(Math.PI / 2).scale(0.35, 1, 1);
      const ridge = new THREE.Mesh(rg, roof);
      ridge.rotation.z = Math.PI / 2;
      ridge.position.set(hx, hg + 11.5 + 14.5 * 0.35 * 0.5, hz);
      s.add(shed, ridge);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 8, 10), new THREE.MeshStandardMaterial({ color: '#3a3430', roughness: 0.9 }));
      door.position.set(hx + 25.1, hg + 4, hz);
      s.add(door);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }));
      lamp.position.set(hx + 25.4, hg + 9.5, hz);
      s.add(lamp);
      const top = piles[0]!, from = new THREE.Vector3(hx + 25, hg + 3, hz - 8);
      const len = from.distanceTo(top);
      const belt = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, len), metal);
      belt.position.copy(from).lerp(top, 0.5);
      belt.lookAt(top);
      s.add(belt);
      for (let k = 1; k < 5; k++) {
        const at = from.clone().lerp(top, k / 5);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, at.y - ground(at.x, at.z) + 0.5, 0.6), metal);
        leg.position.set(at.x, (at.y + ground(at.x, at.z)) / 2, at.z);
        s.add(leg);
      }
    } else if (q.kind === 'pump') {
      // L'estació de bombament de la Canonada: dos dipòsits i la caseta.
      for (let i = 0; i < 2; i++) {
        const x = P.x + R + 40, z = P.z - 30 + i * 60;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 30, 28), target);
        c.position.set(x, ground(x, z) + 15, z);
        s.add(c);
        const capMesh = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
        capMesh.position.set(x, ground(x, z) + 30, z);
        s.add(capMesh);
      }
      const hut = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 20), metal);
      hut.position.set(P.x - R - 30, ground(P.x - R - 30, P.z) + 5, P.z);
      s.add(hut);
    } else if (q.kind === 'mine' || q.kind === 'pit' || q.kind === 'foundry') {
      this.buildIndustry(q, metal);
    } else if (q.kind === 'farm' || q.kind === 'greenhouse') {
      this.buildFarm(q, metal);
    }
  }

  /** Una caixa damunt del terra (amb el peu una mica enterrat): `rot`, el gir en y. */
  private box(w: number, h: number, d: number, x: number, z: number, m: THREE.Material, rot = 0, lift = 0): THREE.Mesh {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, this.height(x, z) + h / 2 - 0.5 + lift, z);
    b.rotation.y = rot;
    this.scene.add(b);
    return b;
  }

  /** Ferrum: les mines (castellets, naus i escòria), el fons de la fossa (camions i mineral) o la foneria (xemeneies). */
  private buildIndustry(q: Pad, metal: THREE.Material) {
    const s = this.scene, P = q.pos, R = q.r, seed = q.id.length * 13;
    const rust = new THREE.MeshStandardMaterial({ color: '#7a3a26', roughness: 0.75, metalness: 0.45 });
    const slag = new THREE.MeshStandardMaterial({ color: '#2e2624', roughness: 1 });
    const ore = new THREE.MeshStandardMaterial({ color: '#9a4a2e', roughness: 1 });
    const warm = new THREE.MeshBasicMaterial({ color: '#ffcf8a' });
    const heap = (x: number, z: number, r: number, h: number, m: THREE.Material) => {
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 18), m);
      c.position.set(x, this.height(x, z) + h / 2 - 1, z);
      s.add(c);
    };
    if (q.kind === 'mine') {
      // Dos castellets (la torre del pou, amb la roda a dalt) i la nau de les màquines.
      for (let i = 0; i < 2; i++) {
        const x = P.x + R + 45 + i * 70, z = P.z - 40 + i * 30, g = this.height(x, z);
        for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 46, 1.4), rust);
          leg.position.set(x + sx * 5, g + 22, z + sz * 5);
          leg.rotation.set(sz * 0.1, 0, -sx * 0.1);
          s.add(leg);
        }
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(5, 0.6, 8, 24), metal);
        wheel.position.set(x, g + 46, z);
        s.add(wheel);
        this.box(22, 12, 16, x, z + 22, rust);
      }
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.7 + hash(seed, i) * 1.1), r = R + 40 + hash(i, seed) * 120;
        const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
        const w = 16 + hash(i, 81) * 20, h = 6 + hash(i, 82) * 8;
        this.box(w, h, 12, x, z, i % 2 ? metal : rust, hash(i, 83) * 0.5);
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), warm);
        l.position.set(x, this.height(x, z) + h * 0.6, z + 6.2);
        s.add(l);
      }
      for (let i = 0; i < 5; i++) heap(P.x - R - 60 - i * 34, P.z + 50 + hash(i, 84) * 60, 18 + hash(i, 85) * 10, 14 + hash(i, 86) * 10, slag);
    } else if (q.kind === 'pit') {
      // Al fons de la fossa: camions de mineral, munts de ferro i la caseta.
      const yellow = new THREE.MeshStandardMaterial({ color: '#c8901e', roughness: 0.6, metalness: 0.3 });
      for (let i = 0; i < 3; i++) {
        const x = P.x + R + 25 + i * 18, z = P.z - 20 + hash(i, 91) * 40;
        this.box(9, 6, 16, x, z, yellow, 0.3 * i, 1.4);
        this.box(8, 3, 10, x, z, ore, 0.3 * i, 6);
      }
      for (let i = 0; i < 6; i++) heap(P.x - R - 30 - hash(i, 92) * 80, P.z - 70 + i * 28, 10 + hash(i, 93) * 8, 8 + hash(i, 94) * 6, ore);
      this.box(18, 7, 12, P.x, P.z - R - 24, metal);
    } else {
      // La foneria: la nau llarga, tres xemeneies amb la boca encesa i lingots apilats.
      this.box(90, 22, 34, P.x + R + 70, P.z, rust);
      const glow = new THREE.MeshBasicMaterial({ color: '#ff8a3a' });
      for (let i = 0; i < 3; i++) {
        const x = P.x + R + 40 + i * 30, z = P.z - 24, g = this.height(x, z);
        const ch = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.2, 60, 16), metal);
        ch.position.set(x, g + 30, z);
        const mouth = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, 1.2, 16), glow);
        mouth.position.set(x, g + 60, z);
        s.add(ch, mouth);
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 0.4), glow);
      door.position.set(P.x + R + 70, this.height(P.x + R + 70, P.z + 17) + 5, P.z + 17.3);
      s.add(door);
      for (let i = 0; i < 8; i++) this.box(6, 2.2, 3, P.x - R - 20 - (i % 4) * 8, P.z - 20 + Math.floor(i / 4) * 10, rust, 0, (i % 2) * 2.2);
      for (let i = 0; i < 3; i++) heap(P.x - 40 + i * 40, P.z - R - 60, 16, 12, slag);
    }
  }

  /** Terra-2: les granges (graners, sitges i cases) o els hivernacles (túnels de plàstic en fileres). */
  private buildFarm(q: Pad, metal: THREE.Material) {
    const s = this.scene, P = q.pos, R = q.r, seed = q.id.length * 17;
    const barn = new THREE.MeshStandardMaterial({ color: '#8a3e2e', roughness: 0.85 });
    const wall = new THREE.MeshStandardMaterial({ color: '#d6c8a8', roughness: 0.9 });
    const roof = new THREE.MeshStandardMaterial({ color: '#5a5450', roughness: 0.7, metalness: 0.3 });
    const warm = new THREE.MeshBasicMaterial({ color: '#ffcf8a' });
    const silo = new THREE.MeshStandardMaterial({ color: '#c4c2bc', roughness: 0.45, metalness: 0.6 });
    if (q.kind === 'farm') {
      // Tres sitges (amb la cúpula), dos graners amb el teulat a dues aigües i les cases.
      for (let i = 0; i < 3; i++) {
        const x = P.x + R + 30 + i * 22, z = P.z - 30, g = this.height(x, z);
        const c = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 34, 24), silo);
        c.position.set(x, g + 17, z);
        const d = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), roof);
        d.position.set(x, g + 34, z);
        s.add(c, d);
      }
      for (let i = 0; i < 2; i++) {
        const x = P.x + R + 40 + i * 50, z = P.z + 40, rot = i * 0.3;
        const b = this.box(30, 12, 18, x, z, barn, rot);
        const r = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 31, 3), roof);
        r.rotation.set(0, rot, Math.PI / 2);
        r.position.set(x, b.position.y + 6 + 4.5, z);
        r.scale.set(1, 1, 0.6);
        s.add(r);
      }
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.8 + hash(seed, i) * 1.3), r = R + 50 + hash(i, seed) * 130;
        const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r;
        const w = 10 + hash(i, 101) * 8, h = 5 + hash(i, 102) * 3;
        this.box(w, h, 9, x, z, wall, hash(i, 103) * 0.6);
        const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), warm);
        l.position.set(x, this.height(x, z) + h * 0.55, z + 4.7);
        s.add(l);
      }
      // (el dipòsit d'aigua, alt, damunt de quatre potes: l'aigua comprada que rega els camps)
      const tx = P.x - R - 40, tz = P.z - 20, tg = this.height(tx, tz);
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 22, 0.8), metal);
        leg.position.set(tx + sx * 4, tg + 11, tz + sz * 4);
        s.add(leg);
      }
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 9, 20), wall);
      tank.position.set(tx, tg + 26, tz);
      s.add(tank);
    } else {
      // Els hivernacles: túnels llargs i blanquinosos, en fileres, i la caseta de la bomba.
      const film = new THREE.MeshStandardMaterial({ color: '#e8f0e8', roughness: 0.3, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) {
          const x = P.x - 120 + i * 30, z = P.z + R + 70 + j * 75, g = this.height(x, z);
          const tun = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 60, 16, 1, true, Math.PI / 2, Math.PI), film);
          tun.rotation.x = Math.PI / 2;
          tun.position.set(x, g - 1, z);
          s.add(tun);
        }
      this.box(14, 6, 10, P.x + R + 30, P.z, metal);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), warm);
      l.position.set(P.x + R + 30, this.height(P.x + R + 30, P.z + 5.2) + 3.5, P.z + 5.2);
      s.add(l);
    }
  }

  /** Una canonada de tub damunt del terra, amb suports, pels punts (x, z). */
  private buildPipe(points: [number, number][], radius: number) {
    const mat = new THREE.MeshStandardMaterial({ color: '#7c766c', roughness: 0.6, metalness: 0.5 });
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, z0] = points[i]!, [x1, z1] = points[i + 1]!;
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 60));
      for (let k = 0; k < n; k++) {
        const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n;
        pts.push(new THREE.Vector3(x, this.height(x, z) + radius + 2, z));
      }
    }
    const [xl, zl] = points[points.length - 1]!;
    pts.push(new THREE.Vector3(xl, this.height(xl, zl) + radius + 2, zl));
    const curve = new THREE.CatmullRomCurve3(pts);
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, radius, 10, false), mat));
    // (els suports, cada 120 m)
    const leg = new THREE.BoxGeometry(radius * 2.4, 1, radius * 0.8);
    const len = curve.getLength();
    for (let d = 0; d < len; d += 120) {
      const q = curve.getPointAt(d / len), g = this.height(q.x, q.z);
      const m = new THREE.Mesh(leg, mat);
      m.scale.y = Math.max(1, q.y - g);
      m.position.set(q.x, (q.y + g) / 2, q.z);
      this.scene.add(m);
    }
  }

  /** El braç de reg d'un camp: una biga sobre torres amb rodes, del pivot del centre fins a la vora. */
  private buildPivot(cx: number, cz: number, r: number) {
    const mat = new THREE.MeshStandardMaterial({ color: '#b8b4aa', roughness: 0.5, metalness: 0.6 });
    const a = hash(Math.round(cx), Math.round(cz)) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const n = Math.max(3, Math.round(r / 55));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const d = ((r - 25) * i) / n, x = cx + dx * d, z = cz + dz * d, g = this.height(x, z);
      pts.push(new THREE.Vector3(x, g + 6, z));
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6, 0.8), mat);
      tower.position.set(x, g + 3, z);
      this.scene.add(tower);
    }
    for (let i = 0; i < n; i++) {
      const p0 = pts[i]!, p1 = pts[i + 1]!, len = p0.distanceTo(p1);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, len, 6), mat);
      beam.position.copy(p0).add(p1).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(UP, p1.clone().sub(p0).normalize());
      this.scene.add(beam);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.6, 8, 12), mat);
    hub.position.set(cx, this.height(cx, cz) + 4, cz);
    this.scene.add(hub);
  }

  /** Un vaixell encallat a la sal (del mar d'abans): el buc, ajagut, i la timoneria. */
  private buildHull(x: number, z: number, angle: number, length: number) {
    const mat = new THREE.MeshStandardMaterial({ color: '#6a4a3a', roughness: 0.85, metalness: 0.3 });
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat);
    hull.scale.set(length * 0.14, length * 0.12, length / 2);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(length * 0.12, length * 0.08, length * 0.22), new THREE.MeshStandardMaterial({ color: '#c8c0b4', roughness: 0.9 }));
    deck.position.set(0, length * 0.04, -length * 0.15);
    g.add(hull, deck);
    g.position.set(x, this.height(x, z) + length * 0.06, z);
    g.rotation.set(0, (angle * Math.PI) / 180, 0.25 * (hash(Math.round(x), Math.round(z)) - 0.5));
    this.scene.add(g);
  }

  /** Canvia d'estat (amb núvols o seca): cel, boira, colors del terreny, aigua, pluja, pols i la torre. */
  setWeather(clouds: boolean) {
    this.drying = 0;
    if (S.fixedWeather) clouds = S.fixedWeather === 'wet';
    this.clouds = clouds;
    this.water.visible = clouds && !!S.terrain.river;
    this.blend(clouds ? 1 : 0);
    this.paint(clouds);
  }

  /**
   * Entre seca (0) i amb núvols (1): el cel, la boira, les estrelles, el sol, els núvols (de mica en mica: primer uns
   * quants i prims), la pluja (a partir de 0,6) i la pols. El terra i el riu no canvien (els pinta `setWeather`).
   */
  private blend(k: number) {
    this.wetK = k;
    const mix = (a: string, b: string) => new THREE.Color(a).lerp(new THREE.Color(b), k).getStyle();
    const c = (this.weather = {
      zenith: mix(DRY.zenith, WET.zenith),
      horizon: mix(DRY.horizon, WET.horizon),
      fog: [DRY.fog[0] + (WET.fog[0] - DRY.fog[0]) * k, DRY.fog[1] + (WET.fog[1] - DRY.fog[1]) * k],
      stars: DRY.stars * (1 - k),
      sun: DRY.sun + (WET.sun - DRY.sun) * k,
    });
    (this.skyMat.uniforms.uZenit!.value as THREE.Color).set(c.zenith);
    (this.skyMat.uniforms.uHoritzo!.value as THREE.Color).set(c.horizon);
    (this.stars.material as THREE.PointsMaterial).opacity = c.stars;
    this.stars.visible = c.stars > 0;
    this.sun.intensity = c.sun;
    this.hemi.color.set(S.light?.sky ?? mix('#9a8aa0', '#b0a8d8'));
    this.hemi.intensity = S.light?.hemi ?? 0.6 + 0.4 * k;
    if (S.light) {
      this.sun.color.set(S.light.sun);
      this.hemi.groundColor.set(S.light.ground);
    }
    this.cloudLayer.visible = k > 0;
    this.cloudLayer.children.forEach((o, i) => {
      // (cada núvol surt quan k passa el seu llindar, i s'espesseix a poc a poc)
      const th = hash(i, 25) * 0.7;
      o.visible = k > th;
      ((o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = 0.9 * Math.min(1, (k - th) / 0.3);
    });
    this.rain.visible = k > 0.6;
    this.dust.visible = k < 0.4;
    (this.dust.material as THREE.PointsMaterial).opacity = 0.55 * (1 - k / 0.4);
    this.towerBeam.visible = k < 1 && !this.towerDown;
    this.lights(this.towerDown ? '#2a1a1e' : k < 1 ? '#ff6a5a' : '#5a2a2a', !this.towerDown && k < 1);
  }

  /**
   * S'asseca a poc a poc, en `seconds` (una missió seca que comença a la superfície, amb núvols): primer para de
   * ploure, després se'n van els núvols i el cel es torna sec; el terra i el riu canvien al final, quan ja gairebé no
   * en queden.
   */
  dryOut(seconds: number) {
    if (!this.clouds || S.fixedWeather) return;
    this.clouds = false;
    this.drying = 1 / Math.max(0.1, seconds);
  }

  /** L'anell de llum de la torre: el color, i si fa llum (quan xucla). */
  private lights(color: string, on: boolean) {
    for (const m of this.towerLights) {
      m.color.set(color);
      if ('emissive' in m) {
        m.emissive.set(color);
        m.emissiveIntensity = on ? 2 : 0;
      }
    }
  }

  /**
   * Un tret a la torre. Torna true si l'ha fet caure: el cap s'amaga, el raig s'apaga i, a partir d'ara, hi torna a
   * ploure a poc a poc (`update`).
   */
  hitTower(dmg: number): boolean {
    if (this.towerDown) return false;
    this.towerHp -= dmg;
    if (this.towerHp > 0) return false;
    this.knockDown();
    return true;
  }

  /** La torre, caiguda (també en tornar-hi un altre cop, si ja la van fer caure). */
  knockDown() {
    this.towerDown = true;
    this.towerHp = 0;
    this.towerHead.visible = false;
    this.towerBeam.visible = false;
    this.lights('#2a1a1e', false);
  }

  private paint(wet: boolean) {
    const geo = this.terrain.geometry, pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
    const cs = S.colors;
    const dust = new THREE.Color(cs?.dust ?? (wet ? '#8a84a6' : '#a8949c'));
    const rock = new THREE.Color(cs?.rock ?? '#5a5068'), darkColor = new THREE.Color(cs?.dark ?? '#3a3346');
    const lichen = new THREE.Color(wet ? '#5c7a70' : '#8c7e74');
    const bed = new THREE.Color(cs?.bed ?? (wet ? '#4a4658' : '#ddd5da'));
    const village = new THREE.Color(cs?.village ?? '#77708a');
    const salt = new THREE.Color(cs?.salt ?? '#efece6'), saltDark = new THREE.Color(cs?.saltDark ?? '#c9c4bb');
    const field = new THREE.Color(cs?.field ?? '#5f7a3a'), ripe = new THREE.Color(cs?.ripe ?? '#c9a24a');
    const c = new THREE.Color();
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
        c.lerp(salt.clone().lerp(saltDark, crust + cracks), smooth(0.2, 0.9, sd) * (1 - smooth(0.2, 0.5, pend)));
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

  /** L'altura del terreny en un punt (la de la malla, interpolada). */
  height(x: number, z: number): number {
    const fx = THREE.MathUtils.clamp((x + SIZE / 2) / (SIZE / SEG), 0, SEG - 1e-3);
    const fz = THREE.MathUtils.clamp((z + SIZE / 2) / (SIZE / SEG), 0, SEG - 1e-3);
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const a = this.heights[iz * (SEG + 1) + ix]!, b = this.heights[iz * (SEG + 1) + ix + 1]!;
    const c = this.heights[(iz + 1) * (SEG + 1) + ix]!, d = this.heights[(iz + 1) * (SEG + 1) + ix + 1]!;
    // (els triangles de PlaneGeometry: a-c-b i c-d-b)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  /** On és aterrada la nau, si ho és fora de la plataforma (en un camp, al costat d'una antena...). */
  get groundedAt(): THREE.Vector3 | null {
    return this.landed && !this.landed.pad && this.landed.t > 0.6 ? this.landed.pos : null;
  }

  /** L'altura de terra en un punt, amb l'aigua si n'hi ha (per posar-hi coses). */
  groundY(x: number, z: number): number {
    return this.ground(x, z, this.water.visible ? WATER : -1e9);
  }

  /** L'altura de terra en un punt: el terreny, l'aigua (`water`, si n'hi ha) o la plataforma de la vila. */
  private ground(x: number, z: number, water: number): number {
    const q = this.padAt(x, z);
    return Math.max(this.height(x, z), water, q ? q.pos.y : -1e9);
  }

  /** La plataforma que hi ha en un punt (x, z), o null. */
  padAt(x: number, z: number, margin = 2): Pad | null {
    return this.pads.find((q) => Math.hypot(x - q.pos.x, z - q.pos.z) < q.r + margin) ?? null;
  }

  /** La plataforma més propera a un punt. */
  nearestPad(x: number, z: number): Pad {
    let best = this.pads[0]!, bd = Infinity;
    for (const q of this.pads) {
      const d = Math.hypot(x - q.pos.x, z - q.pos.z);
      if (d < bd) [best, bd] = [q, d];
    }
    return best;
  }

  private altitude(p: THREE.Vector3): number {
    return p.y - this.ground(p.x, p.z, this.water.visible ? WATER : -1e9);
  }

  /** Els segons que fa que la nau és aterrada a la plataforma principal (la de la vila; 0 si no ho és). */
  get onPad(): number {
    return this.landed?.pad && this.landed.padId === this.pads[0]!.id ? this.landed.t : 0;
  }

  /** Els segons que fa que la nau és aterrada a aquesta plataforma (`village`: la principal; 0 si no ho és). */
  onPadAt(id: string): number {
    if (id === 'village') return this.onPad;
    return this.landed?.pad && this.landed.padId === id ? this.landed.t : 0;
  }

  /** La plataforma on és aterrada la nau (qualsevol), o null. */
  get landedPad(): string | null {
    return this.landed?.pad ? (this.landed.padId ?? null) : null;
  }

  /** Amb núvols ara mateix (també mentre torna a ploure, quan ja n'hi ha prou). */
  get wet(): boolean {
    return this.wetK > 0.5;
  }

  /** Posa la nau aterrada a la plataforma de la vila (en tornar a l'hangar de la vila d'una partida desada). */
  placeOnPad(p: Ship) {
    const belly = Math.max(1.4, p.spec.radius * 0.5);
    const pos = new THREE.Vector3(this.pad.x, this.pad.y + belly, this.pad.z);
    p.place(pos, pos.clone().add(new THREE.Vector3(0, 0, -1)));
    p.speed = 0;
    p.vel.set(0, 0, 0);
    this.vy = 0;
    this.landed = { pos, gas0: null, t: 1.5, pad: true, padId: this.pads[0]!.id };
  }

  /** S'enlaira (en sortir de l'hangar de la vila): la nau puja de la plataforma. */
  takeOff() {
    if (!this.landed) return;
    this.landed = null;
    this.vy = 7;
  }

  /** D'on s'arriba a la missió d'ara, si no és d'on sempre (`Mission.surface.arrive`). */
  arrival: { from: [number, number, number]; look: string } | null = null;

  /** Posa la nau on s'arriba de l'espai: per sobre dels núvols, mirant cap a la vila i baixant una mica. */
  enter(p: Ship) {
    const from = new THREE.Vector3(...(this.arrival?.from ?? S.arrive ?? [-2200, 1500, 3400]));
    const look = this.pads.find((q) => q.id === this.arrival?.look)?.pos ?? VILLAGE;
    p.place(from, look.clone().add(new THREE.Vector3(0, 700, 0)));
    p.speed = 80;
    p.vel.copy(p.forward()).multiplyScalar(80);
    this.vy = 0;
    this.landed = null;
  }

  /** Un pas: el vol amb gravetat, aterrar i xocar. */
  step(dt: number, now: number, p: Ship, f: Frame): SurfaceStep {
    this.t += dt;
    const r: SurfaceStep = { warning: null, crash: 0, land: false, leave: false };
    const belly = Math.max(1.4, p.spec.radius * 0.5);

    if (this.landed) {
      const a = this.landed;
      a.t += dt;
      a.gas0 ??= f.throttle;
      const fh = p.forward().setY(0);
      if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fh.normalize(), UP));
      const k = 1 - Math.exp(-dt * 3);
      p.obj.position.lerp(a.pos, k);
      p.obj.quaternion.slerp(q, k);
      p.obj.updateMatrixWorld();
      p.speed = 0;
      p.vel.set(0, 0, 0);
      p.update(0, now);
      this.vy = 0;
      if (f.throttle > a.gas0 + 0.12 && a.t > 0.8) {
        this.landed = null;
        this.vy = 7;
        r.warning = t('ui.world.surface.takingOff');
        return r;
      }
      r.warning = !a.pad
        ? t('ui.world.surface.onGround')
        : a.padId === 'village'
          ? t('ui.world.surface.onPad')
          : t('ui.world.surface.onPadAt', { place: t(`ui.world.surface.pads.${a.padId}`) });
      return r;
    }

    // Sustentació: amb velocitat, l'aire aguanta la nau; a poc a poc, la suspensió.
    const lift = smooth(18, 42, p.speed);
    const susp = 1 - lift;
    const pitchIn = p.controls.pitch;
    p.controls.pitch = pitchIn * (0.15 + 0.85 * lift);
    // (el morro no passa de ~55° amunt o avall: mantenir amunt fa pujar de pressa, no fer loopings; la nau gira amb
    // inèrcia, així que més enllà s'hi oposa, i al revés si va de cap per avall)
    const nose = p.forward().y, up = Math.sign(_up.set(0, 1, 0).applyQuaternion(p.obj.quaternion).y) || 1;
    if (Math.abs(nose) > 0.8) {
      const back = -Math.sign(nose) * (Math.abs(nose) - 0.8) * 10 * up;
      p.controls.pitch = back < 0 ? Math.min(p.controls.pitch, back) : Math.max(p.controls.pitch, back);
    }
    p.controls.roll *= 0.3 + 0.7 * lift;
    p.update(dt, now);
    if (susp > 0.01) {
      const fh = p.forward().setY(0);
      if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fh.normalize(), UP));
      p.obj.quaternion.slerp(q, 1 - Math.exp(-dt * 2.5 * susp));
    }
    // En suspensió, a prop de terra els propulsors aguanten gairebé tot el pes (sense tocar res, baixa a uns 2 m/s; amb
    // càrrega, més de pressa); amunt, lluny de terra, aguanten poc i la nau cau (buida, a uns 12 m/s; carregada, a 16,
    // com una pedra). Amunt/avall hi afegeix o en treu.
    const air = this.altitude(p.pos) - belly;
    const high = smooth(80, 400, air);
    const push = susp * (G * (0.7 - 0.55 * high) + pitchIn * 6.5);
    this.vy += (-G * this.weight * susp + push) * dt;
    this.vy *= Math.exp(-dt * (0.5 - 0.25 * high + 2.5 * lift));
    // A prop de terra, el coixí d'aire dels propulsors: no s'hi arriba a més de 2 + 0,3 m/s per metre d'altura (a
    // terra, menys de 5 m/s: s'hi aterra). Només en suspensió (amb velocitat, s'hi pot xocar).
    if (susp > 0.5 && air < 14) this.vy = Math.max(this.vy, -(2 + Math.max(0, air) * 0.3));
    p.obj.position.y += this.vy * dt;
    // A prop de la plataforma i a poc a poc, el raig t'estira cap al centre (com a les estacions).
    const near = this.nearestPad(p.pos.x, p.pos.z);
    const dx = near.pos.x - p.pos.x, dz = near.pos.z - p.pos.z, dp = Math.hypot(dx, dz);
    if (susp > 0.5 && dp < 70 && dp > 0.3 && p.pos.y - near.pos.y < 120) {
      const k = Math.min(dp, (4 + 6 * (1 - dp / 70)) * dt);
      p.obj.position.x += (dx / dp) * k;
      p.obj.position.z += (dz / dp) * k;
    }

    // Els límits de la regió: una paret tova.
    const lim = PLAYABLE;
    let outside = false;
    for (const ax of ['x', 'z'] as const) {
      const v = p.obj.position[ax];
      if (Math.abs(v) > lim) {
        p.obj.position[ax] = Math.sign(v) * (lim + (Math.abs(v) - lim) * 0.9);
        outside = true;
      }
    }

    // La torre: no s'hi passa a través (les potes i el cap, mentre hi és).
    const tdx = p.pos.x - TOWER.x, tdz = p.pos.z - TOWER.z, td = S.tower ? Math.hypot(tdx, tdz) : Infinity;
    const tr = TOWER_R + (p.pos.y > TOWER.y + 150 && !this.towerDown ? 8 : 0);
    if (td < tr && p.pos.y < TOWER.y + (this.towerDown ? 160 : TOWER_H)) {
      const k = (tr - td) / Math.max(td, 0.01);
      p.obj.position.x += tdx * k;
      p.obj.position.z += tdz * k;
      const cop = p.speed * 0.3;
      if (cop > 4) {
        p.hit(Math.min(60, cop * 1.6), now);
        r.crash = Math.min(1.2, cop / 25);
      }
      p.speed *= 0.5;
    }

    // A terra (o a la plataforma, que és més alta que el terra del voltant).
    const sun = this.ground(p.pos.x, p.pos.z, this.water.visible ? WATER - 1 : -1e9);
    const below = sun + belly;
    if (p.pos.y < below) {
      const fall = -(p.vel.y + this.vy);
      const horiz = Math.hypot(p.vel.x, p.vel.z);
      const padHere = this.padAt(p.pos.x, p.pos.z);
      const onPad = !!padHere;
      const e = 6, nx = this.height(p.pos.x + e, p.pos.z) - this.height(p.pos.x - e, p.pos.z), nz = this.height(p.pos.x, p.pos.z + e) - this.height(p.pos.x, p.pos.z - e);
      const shot = Math.hypot(nx, nz) / (2 * e) < 0.2;
      const water = this.water.visible && sun <= WATER;
      p.obj.position.y = below;
      if (fall < 5.5 && horiz < 10 && (onPad || (shot && !water))) {
        this.landed = { pos: new THREE.Vector3(p.pos.x, (padHere ? padHere.pos.y : sun) + belly, p.pos.z), gas0: null, t: 0, pad: onPad, padId: padHere?.id };
        r.land = true;
        return r;
      }
      const cop = fall + horiz * 0.25;
      if (cop > 4) {
        p.hit(Math.min(60, cop * 1.6), now);
        r.crash = Math.min(1.2, cop / 25);
      }
      this.vy = Math.max(this.vy, Math.max(2, fall * 0.35));
      p.vel.y = Math.max(p.vel.y, 0);
      p.speed *= 0.85;
      // (el morro cap amunt, perquè no s'hi torni a clavar)
      p.obj.rotateX(0.04);
    }
    p.obj.updateMatrixWorld();

    if (p.pos.y > CEILING) r.leave = true;
    const alt = Math.round(this.altitude(p.pos));
    const vs = p.vel.y + this.vy;
    const dPad = Math.round(Math.hypot(p.pos.x - near.pos.x, p.pos.z - near.pos.z));
    if (outside) r.warning = t('ui.world.surface.outside');
    else if (susp > 0.5)
      r.warning = t('ui.world.surface.hover', { alt, vs: vs.toFixed(1) }) + (dPad < 120 ? t('ui.world.surface.hoverNearPad') : '');
    else if (alt < 60 || dPad < 400) r.warning = t('ui.world.surface.landHint', { alt });
    // Pujant, i ja amunt: quant falta per sortir a l'espai.
    if (!outside && vs > 2 && alt > 300 && CEILING - p.pos.y > 0) {
      const left = t('ui.world.surface.toSpace', { m: Math.round(CEILING - p.pos.y) });
      r.warning = r.warning ? `${r.warning} · ${left}` : left;
    }
    return r;
  }

  /** Abans de dibuixar: el cel segueix la càmera; els núvols de dins, la pluja i la pols. */
  update(dt: number, cam: THREE.Camera) {
    const cp = cam.position;
    this.fixed.position.copy(cp);
    // Dins la capa de núvols, tot blanc.
    // Quan ha caigut la torre, torna a ploure a poc a poc (uns dos minuts fins que hi ha núvols de debò).
    if (this.towerDown && !S.fixedWeather && this.wetK < 1) this.blend(Math.min(1, this.wetK + dt / 120));
    else if (this.drying > 0) {
      this.blend(Math.max(0, this.wetK - dt * this.drying));
      if (this.wetK < 0.15 && this.water.visible) {
        this.water.visible = false;
        this.paint(false);
      }
      if (this.wetK <= 0) this.drying = 0;
    }
    const inside = this.wetK > 0 ? smooth(CLOUD_LOW - 120, CLOUD_LOW + 60, cp.y) * smooth(CLOUD_HIGH + 140, CLOUD_HIGH - 40, cp.y) * this.wetK : 0;
    const [n0, f0] = this.weather.fog;
    this.fog.near = n0 * (1 - inside);
    // (amb menys qualitat, la boira arriba abans: vegeu quality.ts)
    this.fog.far = (f0 + (380 - f0) * inside) * quality.spec.fog;
    this.fog.color.set(this.weather.horizon).lerp(CLOUD_COLOR, inside);
    this.skyMat.uniforms.uBlanc!.value = inside * 0.95;
    this.ferrumMat.opacity = 1 - inside;
    (this.stars.material as THREE.PointsMaterial).opacity = this.weather.stars * (1 - inside);
    // (per sobre dels núvols, el cel és més fosc: s'hi veu més l'espai)
    const above = smooth(CLOUD_HIGH, CEILING, cp.y) * this.wetK;
    (this.skyMat.uniforms.uZenit!.value as THREE.Color).set(this.weather.zenith).lerp(new THREE.Color('#1a163a'), above * 0.6);

    if (this.rain.visible) {
      const below = smooth(CLOUD_LOW, CLOUD_LOW - 200, cp.y);
      (this.rain.material as THREE.LineBasicMaterial).opacity = 0.35 * below * Math.min(1, (this.wetK - 0.6) / 0.4);
      const a = this.rainPos;
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1]! -= 70 * dt;
        a[i + 4]! -= 70 * dt;
        if (a[i + 1]! < -100) {
          a[i + 1]! += 200;
          a[i + 4]! += 200;
        }
      }
      this.rain.geometry.attributes.position!.needsUpdate = true;
      this.rain.position.set(cp.x, cp.y, cp.z);
    }
    if (this.dust.visible) {
      const a = this.dustCloudPos;
      for (let i = 0; i < a.length; i += 3) {
        a[i]! += 9 * dt;
        a[i + 2]! += 3 * dt;
        if (a[i]! > 200) a[i]! -= 400;
        if (a[i + 2]! > 200) a[i + 2]! -= 400;
      }
      this.dust.geometry.attributes.position!.needsUpdate = true;
      this.dust.position.copy(cp);
    }
    // El raig de la plataforma batega una mica; la torre, quan xucla, també.
    for (const b of this.padBeams) (b.material as THREE.MeshBasicMaterial).opacity = 0.11 + 0.05 * Math.sin(this.t * 3);
    if (this.towerBeam.visible) (this.towerBeam.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.04 * Math.sin(this.t * 1.7);
  }

  private mapCanvas: HTMLCanvasElement | null = null;

  /**
   * La imatge del mapa de la superfície (Tab): la part jugable vista des de dalt, amb els colors del terra i les
   * ombres del relleu (la llum ve del nord-oest). Es fa un cop.
   */
  mapImage(): HTMLCanvasElement {
    if (this.mapCanvas) return this.mapCanvas;
    const n = 512, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!, img = g.createImageData(n, n);
    const col = this.terrain.geometry.attributes.color as THREE.BufferAttribute;
    const cell = SIZE / SEG, half = this.half, e = (2 * half) / n, k = new THREE.Color();
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const wx = -half + (x + 0.5) * e, wz = -half + (y + 0.5) * e;
        const ix = Math.round((wx + SIZE / 2) / cell), iz = Math.round((wz + SIZE / 2) / cell);
        const i = iz * (SEG + 1) + ix;
        k.setRGB(col.getX(i), col.getY(i), col.getZ(i), THREE.LinearSRGBColorSpace);
        const dh = this.height(wx + e, wz + e) - this.height(wx - e, wz - e);
        const shade = THREE.MathUtils.clamp(1 - dh / (e * 1.2), 0.55, 1.35);
        const o = (y * n + x) * 4;
        const rgb = k.getRGB(new THREE.Color() as unknown as { r: number; g: number; b: number }, THREE.SRGBColorSpace);
        img.data[o] = Math.min(255, rgb.r * 255 * shade);
        img.data[o + 1] = Math.min(255, rgb.g * 255 * shade);
        img.data[o + 2] = Math.min(255, rgb.b * 255 * shade);
        img.data[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    // (les canonades, a sobre)
    g.strokeStyle = 'rgba(70, 66, 62, 0.9)';
    g.lineWidth = 2;
    for (const pipe of S.pipes ?? []) {
      g.beginPath();
      pipe.points.forEach(([x, z], i) => (i ? g.lineTo : g.moveTo).call(g, ((x + half) / (2 * half)) * n, ((z + half) / (2 * half)) * n));
      g.stroke();
    }
    return (this.mapCanvas = c);
  }

  /** Allibera el que s'ha fet (en canviar de planeta: només n'hi ha una a la vegada). */
  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const x of mats) {
        (x as THREE.MeshStandardMaterial).map?.dispose();
        x.dispose();
      }
    });
  }

  /** La càmera no pot entrar sota terra. */
  limitCamera(cam: THREE.Camera) {
    const g = this.height(cam.position.x, cam.position.z) + 2.5;
    if (cam.position.y < g) cam.position.y = g;
  }
}
