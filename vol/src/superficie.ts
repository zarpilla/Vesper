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
    river: { curve: [number, number, number][]; wobble: number; floor: number; banks: [number, number] };
  };
  village: { pos: [number, number, number]; plateau: [number, number]; padRadius: number };
  tower: { pos: [number, number]; hill: [number, number]; hp: number; height: number; radius: number };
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

function useSurface(planet: string) {
  const j = SURFACES[planet];
  if (!j) throw new Error(`Falta game/surfaces/${planet}.json`);
  S = j;
  ({ size: SIZE, segments: SEG, playable: PLAYABLE, ceiling: CEILING, gravity: G, water: WATER } = j);
  CLOUD_LOW = j.clouds.low;
  CLOUD_HIGH = j.clouds.high;
  VILLAGE = new THREE.Vector3(...j.village.pos);
  TOWER = new THREE.Vector3(j.tower.pos[0], 0, j.tower.pos[1]);
  PAD_R = j.village.padRadius;
  ({ hp: TOWER_HP, height: TOWER_H, radius: TOWER_R } = j.tower);
  ({ wet: WET, dry: DRY } = j.weather);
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
const riverX = (z: number) => S.terrain.river.curve.reduce((x, [a, p, f]) => x + a * Math.sin(z / p + f), 0);

function baseHeight(x: number, z: number): number {
  const { base, edges, ranges } = S.terrain;
  let h = base.height + base.amp * fbm(x / base.scale + base.offset[0], z / base.scale + base.offset[1], 5) + base.detail.amp * fbm(x / base.detail.scale, z / base.detail.scale, 3);
  // Les muntanyes de les vores (amaguen el final del món).
  const e = Math.max(Math.abs(x), Math.abs(z));
  const m = smooth(edges.from, edges.to, e);
  h += m * (edges.height + edges.ridge * ridged(x / edges.scale, z / edges.scale, 4));
  // Les serralades (a la Tèbia, la del nord, on la Kessel ha plantat la torre).
  for (const r of ranges) h += r.height * smooth(r.from, r.to, z) * ridged(x / r.scale + r.offset, z / r.scale, 4) * (1 - m * r.edgeFade);
  return h;
}

/** L'altura del terreny (la funció que fa la malla; per xocar es fa servir la malla mateixa, `Superficie.alcada`). */
function terrainHeight(x: number, z: number): number {
  let h = baseHeight(x, z);
  // El canó del riu.
  const rv = S.terrain.river;
  const d = Math.abs(x - riverX(z)) + rv.wobble * fbm(x / 300, z / 300, 2);
  const background = rv.floor + 5 * fbm(x / 90, z / 90, 2);
  h = background + (h - background) * smooth(rv.banks[0], rv.banks[1], d);
  // L'altiplà de la vila (pla).
  const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
  h = VILLAGE.y + (h - VILLAGE.y) * smooth(S.village.plateau[0], S.village.plateau[1], dv);
  // El turó de la torre (una mica aplanat).
  const dt = Math.hypot(x - TOWER.x, z - TOWER.z);
  const ht = baseHeight(TOWER.x, TOWER.z);
  h = ht + (h - ht) * smooth(S.tower.hill[0], S.tower.hill[1], dt);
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
  /** On cal aterrar (el centre de la plataforma). */
  readonly pad = new THREE.Vector3();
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
  private readonly padBeam: THREE.Mesh;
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
  private landed: { pos: THREE.Vector3; gas0: number | null; t: number; pad: boolean } | null = null;
  private t = 0;

  /** `planet`: la superfície de game/surfaces/<planeta>.json. */
  constructor(readonly planet: string, clouds: boolean) {
    useSurface(planet);
    this.heights = new Float32Array((SEG + 1) * (SEG + 1));
    this.towerHp = TOWER_HP;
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
    const edge = new THREE.Mesh(new THREE.RingGeometry(5800, 60000, 64, 1), new THREE.MeshStandardMaterial({ color: '#5d5470', roughness: 1 }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 300;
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
      const x = (hash(i, 21) - 0.5) * 14000, z = (hash(i, 22) - 0.5) * 14000;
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
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#d8c2b8', size: 0.3, transparent: true, opacity: 0.55, depthWrite: false }));
    this.dust.frustumCulled = false;
    s.add(this.dust);

    // La vila: la plataforma, cúpules i cisternes.
    this.pad.set(VILLAGE.x, VILLAGE.y + 1.6, VILLAGE.z);
    const metal = new THREE.MeshStandardMaterial({ color: '#4a4652', roughness: 0.6, metalness: 0.5 });
    const target = new THREE.MeshStandardMaterial({ color: '#cfc9d6', roughness: 0.8 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R, PAD_R + 2, 1.6, 40), metal);
    pad.position.set(VILLAGE.x, VILLAGE.y + 0.8, VILLAGE.z);
    s.add(pad);
    const circle = new THREE.Mesh(new THREE.RingGeometry(PAD_R - 3, PAD_R - 2, 48), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(VILLAGE.x, VILLAGE.y + 1.65, VILLAGE.z);
    s.add(circle);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      l.position.set(VILLAGE.x + Math.cos(a) * (PAD_R + 0.5), VILLAGE.y + 1.8, VILLAGE.z + Math.sin(a) * (PAD_R + 0.5));
      s.add(l);
    }
    const beamGeo = new THREE.CylinderGeometry(8.5, 8.5, 1, 20, 1, true);
    beamGeo.translate(0, 0.5, 0);
    this.padBeam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.padBeam.position.set(VILLAGE.x, VILLAGE.y + 1.6, VILLAGE.z);
    this.padBeam.scale.y = 160;
    s.add(this.padBeam);
    for (let i = 0; i < 9; i++) {
      const a = 0.4 + (i / 9) * Math.PI * 1.7, r = 95 + hash(i, 51) * 90;
      const x = VILLAGE.x + Math.cos(a) * r, z = VILLAGE.z + Math.sin(a) * r;
      if (i % 3 === 2) {
        // Una cisterna (amb el nivell de l'aigua pintat: on és seca, buida).
        const c = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 26, 24), target);
        c.position.set(x, VILLAGE.y + 13, z);
        s.add(c);
        const capMesh = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal);
        capMesh.position.set(x, VILLAGE.y + 26, z);
        s.add(capMesh);
      } else {
        const r2 = 14 + hash(i, 52) * 14;
        const d = new THREE.Mesh(new THREE.SphereGeometry(r2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), target);
        d.position.set(x, VILLAGE.y - 1, z);
        s.add(d);
        const fin = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }));
        fin.position.set(x + r2 * 0.7, VILLAGE.y + r2 * 0.45, z);
        s.add(fin);
      }
    }

    // La torre de la Kessel, a la serralada: amb la lluna seca, envia l'aire cap amunt.
    const th = baseHeight(TOWER.x, TOWER.z);
    TOWER.y = th;
    const model = instance('tower');
    if (model) {
      // (el model de Blender: models/blender/torre.py)
      model.position.set(TOWER.x, th, TOWER.z);
      s.add(model);
      model.updateMatrixWorld(true);
      this.towerHead = model.getObjectByName('cap') ?? new THREE.Group();
      this.towerLights = materialsNamed(model, 'torre_llum');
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

  /** Canvia d'estat (amb núvols o seca): cel, boira, colors del terreny, aigua, pluja, pols i la torre. */
  setWeather(clouds: boolean) {
    this.drying = 0;
    this.clouds = clouds;
    this.water.visible = clouds;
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
    this.hemi.color.set(mix('#9a8aa0', '#b0a8d8'));
    this.hemi.intensity = 0.6 + 0.4 * k;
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
    if (!this.clouds) return;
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
    const dust = new THREE.Color(wet ? '#8a84a6' : '#a8949c');
    const rock = new THREE.Color('#5a5068'), darkColor = new THREE.Color('#3a3346');
    const lichen = new THREE.Color(wet ? '#5c7a70' : '#8c7e74');
    const bed = new THREE.Color(wet ? '#4a4658' : '#ddd5da');
    const village = new THREE.Color('#77708a');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), pend = 1 - nor.getY(i);
      const n = fbm(x / 420, z / 420, 3);
      c.copy(dust);
      // (les planes baixes: líquens si plou; morts si no)
      c.lerp(lichen, smooth(0.0, 0.35, n) * smooth(330, 230, y) * smooth(0.12, 0.04, pend) * 0.8);
      c.lerp(rock, smooth(0.18, 0.42, pend));
      c.lerp(darkColor, smooth(0.45, 0.7, pend) * 0.7);
      // El llit del riu: mullat o una crosta de sal (amb esquerdes).
      const d = Math.abs(x - riverX(z));
      const bedK = smooth(95, 45, d) * smooth(60, 30, y);
      if (bedK > 0) {
        const left = wet ? 1 : 0.82 + 0.18 * smooth(0.04, 0.1, Math.abs(fbm(x / 14, z / 14, 2)));
        c.lerp(bed, bedK).multiplyScalar(1 - bedK * (1 - left));
      }
      c.lerp(village, smooth(260, 200, Math.hypot(x - VILLAGE.x, z - VILLAGE.z)) * 0.7);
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
    const pad = Math.hypot(x - this.pad.x, z - this.pad.z) < PAD_R + 2 ? this.pad.y : -1e9;
    return Math.max(this.height(x, z), water, pad);
  }

  private altitude(p: THREE.Vector3): number {
    return p.y - this.ground(p.x, p.z, this.water.visible ? WATER : -1e9);
  }

  /** Els segons que fa que la nau és aterrada a la plataforma de la vila (0 si no ho és). */
  get onPad(): number {
    return this.landed?.pad ? this.landed.t : 0;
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
    this.landed = { pos, gas0: null, t: 1.5, pad: true };
  }

  /** S'enlaira (en sortir de l'hangar de la vila): la nau puja de la plataforma. */
  takeOff() {
    if (!this.landed) return;
    this.landed = null;
    this.vy = 7;
  }

  /** Posa la nau on s'arriba de l'espai: per sobre dels núvols, mirant cap a la vila i baixant una mica. */
  enter(p: Ship) {
    const from = new THREE.Vector3(-2200, 1500, 3400);
    p.place(from, VILLAGE.clone().add(new THREE.Vector3(0, 700, 0)));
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
      r.warning = a.pad
        ? t('ui.world.surface.onPad')
        : t('ui.world.surface.onGround');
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
    const dx = this.pad.x - p.pos.x, dz = this.pad.z - p.pos.z, dp = Math.hypot(dx, dz);
    if (susp > 0.5 && dp < 70 && dp > 0.3 && p.pos.y - this.pad.y < 120) {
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
    const tdx = p.pos.x - TOWER.x, tdz = p.pos.z - TOWER.z, td = Math.hypot(tdx, tdz);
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
      const dPad = Math.hypot(p.pos.x - this.pad.x, p.pos.z - this.pad.z);
      const onPad = dPad < PAD_R + 2;
      const e = 6, nx = this.height(p.pos.x + e, p.pos.z) - this.height(p.pos.x - e, p.pos.z), nz = this.height(p.pos.x, p.pos.z + e) - this.height(p.pos.x, p.pos.z - e);
      const shot = Math.hypot(nx, nz) / (2 * e) < 0.2;
      const water = this.water.visible && sun <= WATER;
      p.obj.position.y = below;
      if (fall < 5.5 && horiz < 10 && (onPad || (shot && !water))) {
        this.landed = { pos: new THREE.Vector3(p.pos.x, (onPad ? this.pad.y : sun) + belly, p.pos.z), gas0: null, t: 0, pad: onPad };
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
    const dPad = Math.round(Math.hypot(p.pos.x - this.pad.x, p.pos.z - this.pad.z));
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
    if (this.towerDown && this.wetK < 1) this.blend(Math.min(1, this.wetK + dt / 120));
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
    (this.padBeam.material as THREE.MeshBasicMaterial).opacity = 0.11 + 0.05 * Math.sin(this.t * 3);
    if (this.towerBeam.visible) (this.towerBeam.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.04 * Math.sin(this.t * 1.7);
  }

  /** La càmera no pot entrar sota terra. */
  limitCamera(cam: THREE.Camera) {
    const g = this.height(cam.position.x, cam.position.z) + 2.5;
    if (cam.position.y < g) cam.position.y = g;
  }
}
