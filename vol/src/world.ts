/**
 * El món: el sistema de Vesper al voltant del far de Ferrum: Ferrum, la Lluna Tèbia amb l'aire que se n'escapa, Hèlix
 * al fons (amb la Lluna Gris), Terra-2 molt lluny, el far (de Blender) i el cinturó de roques. També l'Estació Rovell
 * (a l'òrbita de Ferrum, amb el moll on s'atraca) i la Draga de la Kessel (bevent-se la Lluna Gris, amb l'escull de
 * roques al davant). Els planetes porten les textures de models/planetes.py (si no carreguen, es fan low-poly de
 * colors plans); les roques es fan aquí, amb soroll. L'estació i la Draga són sòlides: les seves caixes de xoc
 * (col_*, colesf_* als models de Blender) no es deixen travessar, i tapen la vista igual que les roques.
 *
 * On és cada cosa ho diuen els JSON: game/world/system.json (els planetes i la llista de zones) i una zona per fitxer,
 * game/world/<zona>.json (els llocs que fan servir les missions, els models, les rutes d'anells, les roques i les
 * peces). Aquí hi ha com es fa cada cosa. `npm run world:check` comprova que tot el que s'esmenta existeixi.
 */
import * as THREE from 'three';
import { quality } from './quality';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { instance, markers, materialsNamed, modelMesh, planetTex, release } from './models';
import { compact, detailOf, Lamp, LampPool, showDetail } from './compacta';
import { alwaysFresh, lazyMatrices } from './matrius';
import { t } from './text';
import systemJson from '../../game/world/system.json';
import { buildCity, cityStep, setCityWater } from './ciutat';
import { forgetPlaces, buildCounting, buildFira, buildGraveyard, buildTank, buildToll, graveyardStep, tollStep } from './fira';

/** Un vector dels JSON del món: [x, y, z]. */
type Vec3J = [number, number, number];
const v3 = (a: Vec3J | number[]) => new THREE.Vector3(a[0], a[1], a[2]);

/** Un planeta de game/world/system.json. */
interface PlanetJ {
  id: string;
  radius: number;
  pos: Vec3J;
  rotation?: Vec3J;
  /** La textura de models/planetes/ (i `-relleu`, `-llums`), i la força del relleu. */
  texture: string;
  relief: number;
  /** Si no hi ha textura: una esfera low-poly (`rocky`) o de bandes de gas (`gas`). */
  fallback: { gas?: boolean; rocky?: { detail: number; amp: number; dark: string; light: string; seed: number } };
  /** `rain`: l'aire que la Draga es beu i torna quan plou (vegeu `rainState`); `pulse`, que batega; `hidden`, que no es veu al principi. */
  /** `scatter`: l'atmosfera que escampa la llum (scatterAtmosphere); si no, el halo de sempre. */
  atmosphere?: { color: string; thickness: number; force: number; power?: number; rain?: boolean; pulse?: boolean; hidden?: boolean; scatter?: boolean };
  clouds?: { seed: number; threshold?: number; turn: number };
  rings?: { inner: number; outer: number; tilt: number };
  turn?: number;
  mapColor: string;
}

/** Un lloc d'una zona: on és (`pos`, o `offset` des d'un planeta o un altre lloc, `from`) i el radi. */
interface PlaceJ {
  pos?: Vec3J;
  from?: string;
  offset?: Vec3J;
  radius: number;
}

/** Un model d'una zona (far, estació, Draga, drassana). Cadascun posa els seus llocs (vegeu `World.model`). */
interface ModelJ {
  type: 'beacon' | 'station' | 'draga' | 'shipyard' | 'fira' | 'toll' | 'graveyard' | 'counting' | 'tank' | 'city';
  /** El Cementiri (vegeu fira.ts): quants bucs, a quina distància del centre, i on no n'hi ha d'haver. */
  count?: number;
  spread?: number;
  avoid?: { place: string; r: number }[];
  id: string;
  pos?: Vec3J;
  from?: string;
  offset?: Vec3J;
  /** Cap on mira: un planeta, o un punt ([x, null, z]: a la mateixa alçada). */
  faces?: string | (number | null)[];
  size?: number;
  pad?: { id: string; fallback: Vec3J; radius: number };
  ringPlace?: { id: string; radius: number };
  /** El rètol de l'estació (`rovell` o `moll7`). */
  sign?: string;
  approach?: { route: string; along: number[] };
  /** Llocs davant de la boca del moll: `along` metres enfora, `up` amunt. */
  places?: Record<string, { along: number; up?: number; radius: number }>;
  /** No hi és fins que s'ha fet aquesta missió (els llocs de la temporada 2, a la 1): vegeu `World.openPlaces`. */
  after?: string;
}

/**
 * Una etapa de la temporada: quan s'ha fet la missió `after`, uns models se'n van a un altre lloc (`place`, mirant cap a
 * `faces`) i uns llocs passen a ser on és un altre (`places`: el lloc → el lloc d'on agafa la posició i el radi). Val
 * l'última etapa que toca (vegeu `World.setStage`).
 */
interface StageJ {
  after: string;
  models?: Record<string, { place: string; faces: string | (number | null)[] }>;
  places?: Record<string, string>;
}

interface RocksJ {
  type: 'belt' | 'cluster' | 'clear' | 'dust';
  count?: number;
  inner?: number;
  width?: number;
  height?: number;
  lane?: number;
  place?: string;
  flatten?: number;
  route?: string;
  margin?: number;
  extra?: { perSegment: number; seed: number };
  avoid?: { place: string; r: number }[];
  big?: { chance: number; min: number; range: number };
  small?: { min: number; range: number };
  /** Una llavor pròpia (només `cluster`): les roques que s'hi afegeixen no canvien on queden les de després. */
  seed?: number;
}

interface PiecesJ {
  id: string;
  count: number;
  /** Arran de roques del cinturó (al voltant del far): a `ring` del centre, començant per `angle`. */
  ring?: number;
  angle?: number;
  rockMin?: number;
  rockMax?: number;
  /** O bé escampades a l'atzar (sempre igual: `seed`) a menys de `spread` d'un lloc (les caixes que suren). */
  around?: string;
  spread?: number;
  seed?: number;
}

/** Una zona del món: game/world/<zona>.json. */
interface ZoneJ {
  places?: Record<string, PlaceJ>;
  models?: ModelJ[];
  routes?: { id: string; points: Vec3J[]; radius?: number; turn?: boolean; start?: { place: string; radius: number } }[];
  siphons?: { pos: Vec3J; target: string }[];
  /** El lloc de l'escull (per al mapa). */
  reef?: string;
  rocks?: RocksJ[];
  pieces?: PiecesJ[];
  stages?: StageJ[];
}

const SYSTEM = systemJson as unknown as { planets: PlanetJ[]; zones: string[] };
const ZONES: Record<string, ZoneJ> = Object.fromEntries(
  Object.entries(import.meta.glob('../../game/world/*.json', { eager: true, import: 'default' }) as Record<string, ZoneJ>).map(([k, v]) => [k.replace(/^.*\/|\.json$/g, ''), v]),
);

export interface Place {
  pos: THREE.Vector3;
  radius: number;
}

/** Una plataforma d'aterrar: on queda la nau (`pos`, ja a l'alçada de la nau) i cap on mira la coberta (`up`). */
export interface Pad {
  pos: THREE.Vector3;
  up: THREE.Vector3;
}

/** La plataforma d'una marca d'un model: la posició i l'«amunt» de la marca, al món. */
function pad(o: THREE.Object3D | undefined, fallback: THREE.Vector3): Pad {
  if (!o) return { pos: fallback.clone(), up: new THREE.Vector3(0, 1, 0) };
  return { pos: o.getWorldPosition(new THREE.Vector3()), up: new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).normalize() };
}

export interface Rock {
  pos: THREE.Vector3;
  r: number;
}

export interface Planet {
  /** L'identificador (`tebia`, `helix`...): el nom es mostra amb `t('planets.<id>')`. */
  id: string;
  /** El nom que es mostra (de planets.json). */
  name: string;
  pos: THREE.Vector3;
  r: number;
  color: string;
}

/** Si el segment a→b passa per dins de l'esfera (c, r). */
export function sphereSeg(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, r: number): boolean {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const ll = abx * abx + aby * aby + abz * abz || 1e-9;
  const t = Math.max(0, Math.min(1, (acx * abx + acy * aby + acz * abz) / ll));
  const dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
  return dx * dx + dy * dy + dz * dz < r * r;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();

/** Una caixa de xoc: la marca del model i on és al món (el centre, el gir i la meitat de la mida). */
interface SolidBox {
  o: THREE.Object3D;
  c: THREE.Vector3;
  q: THREE.Quaternion;
  qi: THREE.Quaternion;
  half: THREE.Vector3;
}

/**
 * Una cosa grossa que no es pot travessar (l'estació, la Draga): les caixes i esferes de xoc del model de Blender.
 * Les caixes poden moure's amb el model (l'anell de l'estació gira): `update` en torna a llegir el lloc.
 */
export class Solid {
  private readonly boxes: SolidBox[] = [];
  private readonly spheres: { o: THREE.Object3D; c: THREE.Vector3; r: number }[] = [];
  /** Un radi que ho tanca tot (per saltar-se els xocs de lluny). */
  radius = 0;
  /** No es mou mai i tot són caixes dretes (la ciutat): vegeu `settle`. */
  still = false;

  constructor(readonly id: string, readonly obj: THREE.Object3D) {
    alwaysFresh(obj);
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) return;
      if (o.name.startsWith('col_')) this.boxes.push({ o, c: new THREE.Vector3(), q: new THREE.Quaternion(), qi: new THREE.Quaternion(), half: new THREE.Vector3() });
      else if (o.name.startsWith('colesf_')) this.spheres.push({ o, c: new THREE.Vector3(), r: 0 });
    });
    this.update();
    for (const b of this.boxes) this.radius = Math.max(this.radius, b.c.distanceTo(this.centre) + b.half.length());
    for (const e of this.spheres) this.radius = Math.max(this.radius, e.c.distanceTo(this.centre) + e.r);
  }

  get centre(): THREE.Vector3 {
    return this.obj.position;
  }

  /** Treu (o torna a posar) les caixes de xoc amb aquest nom (el compressor de la drassana, un cop destruït). */
  private readonly shots = new Map<string, (typeof this.boxes)[number][]>();
  remove(nameText: string, remove = true) {
    if (remove && !this.shots.has(nameText)) {
      const outside = this.boxes.filter((b) => b.o.name.startsWith(nameText));
      this.shots.set(nameText, outside);
      for (const b of outside) this.boxes.splice(this.boxes.indexOf(b), 1);
    } else if (!remove && this.shots.has(nameText)) {
      this.boxes.push(...this.shots.get(nameText)!);
      this.shots.delete(nameText);
    }
  }

  update() {
    for (const b of this.boxes) {
      b.o.matrixWorld.decompose(b.c, b.q, b.half);
      b.half.set(Math.abs(b.half.x), Math.abs(b.half.y), Math.abs(b.half.z));
      b.qi.copy(b.q).invert();
    }
    for (const e of this.spheres) {
      e.o.matrixWorld.decompose(e.c, _q, _s);
      e.r = Math.abs(_s.x);
    }
  }

  /** Treu una esfera (p, r) de dins del sòlid. Torna la normal del xoc (cap a fora), o null si no hi ha xoc. */
  push(p: THREE.Vector3, r: number): THREE.Vector3 | null {
    if (p.distanceTo(this.centre) > this.radius + r) return null;
    let normal: THREE.Vector3 | null = null;
    for (const b of this.boxes) {
      const l = _v1.copy(p).sub(b.c).applyQuaternion(b.qi);
      const cl = _v2.set(
        THREE.MathUtils.clamp(l.x, -b.half.x, b.half.x),
        THREE.MathUtils.clamp(l.y, -b.half.y, b.half.y),
        THREE.MathUtils.clamp(l.z, -b.half.z, b.half.z),
      );
      const d = _v3.copy(l).sub(cl);
      const len = d.length();
      if (len >= r) continue;
      let n: THREE.Vector3;
      if (len > 1e-6) {
        n = d.divideScalar(len).clone();
        l.copy(cl).addScaledVector(n, r);
      } else {
        // El centre és dins de la caixa: surt per la cara més propera.
        const px = b.half.x - Math.abs(l.x), py = b.half.y - Math.abs(l.y), pz = b.half.z - Math.abs(l.z);
        n = new THREE.Vector3();
        if (px <= py && px <= pz) n.x = Math.sign(l.x) || 1;
        else if (py <= pz) n.y = Math.sign(l.y) || 1;
        else n.z = Math.sign(l.z) || 1;
        if (n.x) l.x = n.x * (b.half.x + r);
        else if (n.y) l.y = n.y * (b.half.y + r);
        else l.z = n.z * (b.half.z + r);
      }
      p.copy(l).applyQuaternion(b.q).add(b.c);
      normal = n.applyQuaternion(b.q);
    }
    for (const e of this.spheres) {
      const d = p.distanceTo(e.c);
      if (d >= e.r + r) continue;
      const n = _v1.copy(p).sub(e.c).normalize().clone();
      p.copy(e.c).addScaledVector(n, e.r + r);
      normal = n;
    }
    return normal;
  }

  /**
   * Per a un sòlid quiet i fet de caixes sense girar, amb centenars de peces: les marques surten de l'escena (no cal
   * recórrer-les a cada fotograma), i la càmera es mira les caixes (`near`, `boxHit`) i no la malla. Amb la malla, la
   * graella de camgrid.ts d'una ciutat de 4 km es feia de cop en acostar-s'hi, i el joc s'aturava mig segon o més.
   */
  settle() {
    this.still = true;
    for (const x of [...this.boxes, ...this.spheres]) x.o.removeFromParent();
  }

  /** Les caixes que toquen la capsa que va de `a` a `b`, amb `pad` metres de marge. */
  near(a: THREE.Vector3, b: THREE.Vector3, pad: number): SolidBox[] {
    return this.boxes.filter(({ c, half }) => {
      for (const k of ['x', 'y', 'z'] as const) if (Math.min(a[k], b[k]) - pad > c[k] + half[k] || Math.max(a[k], b[k]) + pad < c[k] - half[k]) return false;
      return true;
    });
  }

  /** On entra el raig a la primera de les caixes (sense girar), a menys de `far`, o null. Des de dins d'una, no compta. */
  static boxHit(boxes: SolidBox[], from: THREE.Vector3, dir: THREE.Vector3, far: number): number | null {
    let best: number | null = null;
    for (const { c, half } of boxes) {
      let t0 = -Infinity, t1 = Infinity;
      for (const k of ['x', 'y', 'z'] as const) {
        const p = from[k] - c[k], h = half[k], d = dir[k];
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(p) > h) t1 = -Infinity;
          continue;
        }
        const u = (-h - p) / d, w = (h - p) / d;
        t0 = Math.max(t0, Math.min(u, w));
        t1 = Math.min(t1, Math.max(u, w));
      }
      if (t0 >= 0 && t0 <= t1 && t0 <= far && (best === null || t0 < best)) best = t0;
    }
    return best;
  }

  /** Si el segment a→b passa per dins del sòlid (per a la vista: el sòlid tapa). */
  blocks(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (!sphereSeg(a, b, this.centre, this.radius)) return false;
    for (const e of this.spheres) if (sphereSeg(a, b, e.c, e.r)) return true;
    for (const c of this.boxes) {
      const la = _v1.copy(a).sub(c.c).applyQuaternion(c.qi);
      const lb = _v2.copy(b).sub(c.c).applyQuaternion(c.qi);
      let t0 = 0, t1 = 1, hit = true;
      for (const k of ['x', 'y', 'z'] as const) {
        const d = lb[k] - la[k], h = c.half[k];
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(la[k]) > h) {
            hit = false;
            break;
          }
          continue;
        }
        let u = (-h - la[k]) / d, v = (h - la[k]) / d;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
        if (t0 > t1) {
          hit = false;
          break;
        }
      }
      if (hit) return true;
    }
    return false;
  }
}

let seed = 20261206;
/** La llavor amb què s'ha fet el món (per refer-lo igual: `World.complete`). */
let worldSeed = 0;
/** Si les roques són les de Blender (es decideix un cop: en refer el món, han de ser les mateixes). */
let rockDetail: boolean | null = null;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.22, 'rgba(255,255,255,.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const glowTex = makeGlowTexture();

/**
 * Una columna de llum (un cilindre obert, vertical) s'esvaeix quan la càmera hi és a prop o a dins: si no, la paret del
 * cilindre tapa mitja pantalla (tasca 1208). Es fa amb el color, que amb la barreja additiva és la llum que hi posa.
 */
export function fadeNearBeam(beam: THREE.Mesh, radius: number) {
  const mat = beam.material as THREE.MeshBasicMaterial, color = mat.color.clone();
  const up = new THREE.Vector3(), rel = new THREE.Vector3();
  beam.onBeforeRender = (_r, _s, camera) => {
    up.set(0, 1, 0).applyQuaternion(beam.quaternion);
    rel.setFromMatrixPosition(camera.matrixWorld).sub(beam.position);
    const along = rel.dot(up), over = Math.max(0, along - beam.scale.y, -along);
    const d = Math.hypot(rel.addScaledVector(up, -along).length(), over);
    mat.color.copy(color).multiplyScalar(THREE.MathUtils.smoothstep(d, radius * 2, radius * 7));
  };
}

export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTex,
    color,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    // (els halos costen: amb menys qualitat, brillen menys; vegeu quality.ts)
    opacity: opacity * quality.startSpec.glow,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

export const flat = (color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = '#000000', ei = 0) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6, metalness: 0.2, emissive, emissiveIntensity: ei });

/** Una esfera low-poly amb relleu i un color per cara, entre dos tons. */
function rockyPlanet(r: number, detail: number, amp: number, c1: string, c2: string, s: number): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = hash(v.x * 0.004 + s, v.y * 0.005, v.z * 0.0045);
    v.multiplyScalar(1 + (h - 0.5) * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const a = new THREE.Color(c1), b = new THREE.Color(c2), c = new THREE.Color();
  const cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    v.fromBufferAttribute(p, i);
    c.copy(a).lerp(b, hash(v.x * 0.01, v.y * 0.01 + s, v.z * 0.01));
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

function bandTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const g = c.getContext('2d')!;
  const tons = ['#e88a6a', '#c4564a', '#f2b48a', '#9c2f3a', '#d9705a', '#6e2233', '#e8a07a'];
  let y = 0;
  while (y < 256) {
    const h = 6 + Math.floor(rnd() * 26);
    g.fillStyle = tons[Math.floor(rnd() * tons.length)]!;
    g.fillRect(0, y, 8, h);
    y += h;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soroll de valors 3D (suau), i la suma de diverses escales: per a la forma de les roques. */
function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
  const l = THREE.MathUtils.lerp;
  const h = (a: number, b: number, c: number) => hash(xi + a, yi + b, zi + c);
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy),
    l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}
function fbm3(x: number, y: number, z: number, oct = 4): number {
  let t = 0, a = 1, n = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    t += a * noise3(x * f + o * 7.1, y * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return t / n;
}

/**
 * Una roca: una esfera deformada amb soroll, amb cràters i dues o tres cares de fractura planes (com una pedra
 * trencada), i un color per cara: fosc als clots i a les cares que fan pendent, clar a les crestes, unes capes de
 * sediment, rovell, i alguna pedreta que brilla. Tot es calcula un cop, en carregar: dibuixar-la costa el mateix.
 */
export function rockGeometry(seed: number, detail: number, dark: string, light: string, rovell: string): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), u = new THREE.Vector3();
  const dir = (k: number) => new THREE.Vector3(hash(seed, k, 1) - 0.5, hash(seed, k, 2) - 0.5, hash(seed, k, 3) - 0.5).normalize();
  const craters = [0, 1, 2].map((k) => ({ c: dir(k), r: 0.3 + hash(seed, k, 4) * 0.35 }));
  const cuts = [5, 6, 7].slice(0, 2 + Math.floor(hash(seed, 9, 9) * 2)).map((k) => ({ n: dir(k), d: 0.78 + hash(seed, k, 8) * 0.2 }));
  const layer = dir(11);
  const heights = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // La forma gran, i un relleu més fi i punxegut (soroll «ridged») a sobre.
    let h = 0.78 + 0.52 * fbm3(v.x * 1.5 + seed * 3.1, v.y * 1.5, v.z * 1.5 + seed);
    h += 0.07 * (1 - Math.abs(noise3(v.x * 6 + seed, v.y * 6, v.z * 6) * 2 - 1));
    for (const { c, r } of craters) {
      const a = v.angleTo(c);
      if (a < r) h -= 0.2 * (1 - (a / r) ** 2);
      else if (a < r * 1.3) h += 0.04 * (1 - (a - r) / (r * 0.3)); // la vora, una mica aixecada
    }
    u.copy(v).multiplyScalar(h);
    // Les cares de fractura: el que sobresurt d'un pla es talla a ran del pla.
    for (const { n, d } of cuts) {
      const k = u.dot(n);
      if (k > d) u.addScaledVector(n, d - k);
    }
    heights[i] = u.length();
    p.setXYZ(i, u.x, u.y, u.z);
  }
  g.computeVertexNormals();
  const a = new THREE.Color(dark), b = new THREE.Color(light), r = new THREE.Color(rovell), c = new THREE.Color();
  const bright = new THREE.Color('#e8e0ff');
  const cols = new Float32Array(p.count * 3);
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    const h = (heights[i]! + heights[i + 1]! + heights[i + 2]!) / 3;
    p0.fromBufferAttribute(p, i);
    p1.fromBufferAttribute(p, i + 1);
    p2.fromBufferAttribute(p, i + 2);
    v.copy(p0).add(p1).add(p2).divideScalar(3);
    n.copy(p1).sub(p0).cross(u.copy(p2).sub(p0)).normalize();
    // Pendent: com menys mira enfora la cara, més fosca (els clots i les parets dels cràters).
    const shot = THREE.MathUtils.clamp(n.dot(u.copy(v).normalize()), 0, 1);
    let k = (h - 0.72) * 1.4 + (shot - 0.75) * 0.9 + (hash(v.x, v.y, v.z) - 0.5) * 0.4;
    // Les capes de sediment, i taques grosses més fosques (perquè de prop les cares planes no siguin llises).
    k += Math.sin(v.dot(layer) * 14 + seed) * 0.14;
    k -= Math.max(0, fbm3(v.x * 4 + seed * 2, v.y * 4, v.z * 4, 2) - 0.5) * 0.9;
    c.copy(a).lerp(b, THREE.MathUtils.clamp(k, 0, 0.88));
    const rust = fbm3(v.x * 2.5 + seed, v.y * 2.5, v.z * 2.5, 3);
    if (rust > 0.58) c.lerp(r, Math.min(0.85, (rust - 0.58) * 4));
    if (hash(v.x * 3.1, v.y * 1.7, seed) > 0.985) c.lerp(bright, 0.7);
    for (let q = 0; q < 3; q++) cols.set([c.r, c.g, c.b], (i + q) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/**
 * El material de les roques: llum plana per cares, i una vora de llum fina a la silueta (el reflex del cel lila), perquè
 * es retallin contra l'espai fosc. Només són unes operacions de més per píxel.
 */
export function rockMaterial(m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0.05 })): THREE.MeshStandardMaterial {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
	float rim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
	totalEmissiveRadiance += vec3(0.42, 0.36, 0.72) * pow(rim, 4.0) * 0.5 * diffuseColor.rgb;`,
    );
  };
  return m;
}

/** La direcció del sol, vista des de la càmera: la fan servir les llums de nit dels planetes. */
const sunView = { value: new THREE.Vector3(0, 0, 1) };

/**
 * Un planeta amb les textures de models/planetes.py: el color, el relleu, i les llums de nit (només es veuen a la
 * banda fosca). Si no hi són, el `fallback` low-poly.
 */
function planet(r: number, nameText: string, relief: number, fallback: () => THREE.Mesh): THREE.Mesh {
  const map = planetTex(nameText);
  if (!map) return fallback();
  const bump = planetTex(`${nameText}-relleu`);
  const lights = planetTex(`${nameText}-llums`);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 });
  if (bump) {
    mat.bumpMap = bump;
    mat.bumpScale = relief;
  }
  if (lights) {
    mat.emissiveMap = lights;
    mat.emissive.set('#ffffff');
    mat.emissiveIntensity = 1.6;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSunView = sunView;
      sh.fragmentShader = `uniform vec3 uSunView;\n${sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= smoothstep(0.05, -0.3, dot(normal, uSunView));',
      )}`;
    };
  }
  darkNight(mat);
  return new THREE.Mesh(new THREE.SphereGeometry(r, 128, 64), mat);
}

/**
 * La cara de nit d'un planeta és gairebé negra: la llum ambient de l'espai (l'hemisferi i el mapa d'entorn, pensats per
 * a les naus) hi arriba molt reduïda. Així es veu el terminador, i a contrallum una falç.
 */
function darkNight(mat: THREE.MeshStandardMaterial) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
	reflectedLight.indirectDiffuse *= 0.2;
	reflectedLight.indirectSpecular *= 0.2;`,
    );
  };
}

/** L'atmosfera: un halo a la vora del planeta, més fort a la banda del sol. */
function atmosphere(r: number, color: string, thickness = 1.06, force = 1.2, pot = 3.2): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uSun: { value: SUN_DIR }, uForca: { value: force }, uPot: { value: pot } },
    vertexShader: `varying vec3 vN; varying vec3 vW;
      void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; uniform vec3 uSun; uniform float uForca; uniform float uPot; varying vec3 vN; varying vec3 vW;
      void main() { vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - max(dot(vN, V), 0.0), uPot);
        float dia = smoothstep(-0.45, 0.5, dot(vN, uSun)); gl_FragColor = vec4(uColor * f * dia * uForca, 1.0); }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(r * thickness, 96, 48), mat);
}

/**
 * Els núvols d'una lluna: una capa una mica més gran que el planeta, amb una textura de soroll (feta sobre l'esfera,
 * perquè no hi hagi costura). Comencen invisibles: on la Draga ha passat no hi ha núvols (vegeu `World.estatPluja`).
 */
function clouds(r: number, seedShip: number, threshold = 0.47): THREE.Mesh {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = Math.PI * (y / H - 0.5);
    for (let x = 0; x < W; x++) {
      const lon = (2 * Math.PI * x) / W;
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      const n = fbm3(px * 3 + seedShip, py * 6 + seedShip, pz * 3, 5);
      const a = THREE.MathUtils.smoothstep(n, threshold, threshold + 0.15);
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, roughness: 1 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r * 1.025, 64, 32), mat);
  m.visible = false;
  return m;
}

/**
 * El perfil dels anells d'Hèlix (de dins a fora): el color i, a l'alfa, la densitat. Molts anells prims de densitat
 * diferent, l'anell de dins (C) més fluix i fosc, una divisió ampla (la de 0,62..0,66) i dues de primes, i la vora de
 * fora tallada en sec. També la fa servir el planeta, per a l'ombra dels anells.
 */
function ringProfile(): THREE.Texture {
  const N = 2048;
  const c = document.createElement('canvas');
  c.width = N;
  c.height = 1;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, 1);
  for (let x = 0; x < N; x++) {
    const t = x / N;
    let a = 0.35 + 0.45 * fbm3(t * 30, 0.5, 0.5, 4) + 0.25 * (noise3(t * 260, 1.5, 0.5) - 0.5) + 0.15 * (noise3(t * 900, 3.5, 0.5) - 0.5);
    if (t < 0.18) a *= 0.25 + 0.5 * (t / 0.18); // l'anell C: fluix
    if (t > 0.62 && t < 0.66) a *= 0.06; // la divisió gran
    if (t > 0.86 && t < 0.868) a *= 0.1; // dues de primes
    if (t > 0.935 && t < 0.94) a *= 0.15;
    a *= Math.min(1, t * 12) * (t < 0.985 ? 1 : 0.15) * (t < 0.995 ? 1 : 0);
    a = THREE.MathUtils.clamp(a, 0, 0.97);
    const k = 0.5 + 0.5 * noise3(t * 70, 2, 2);
    const dark = t < 0.18 ? 0.7 : 1;
    const i = x * 4;
    img.data[i] = Math.round((214 + 38 * k) * dark);
    img.data[i + 1] = Math.round((146 + 44 * k) * dark);
    img.data[i + 2] = Math.round((116 + 34 * k) * dark);
    img.data[i + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Els anells d'Hèlix, amb llum: per la cara del sol es veuen de color; per l'altra, només hi passa la llum per on són
 * prims (i els densos es veuen foscos); mirant cap al sol, la pols brilla (dispersió cap endavant). I l'ombra del
 * planeta els talla.
 */
function helixRings(r0: number, r1: number, planetR: number, profile: THREE.Texture): THREE.Mesh {
  const geo = new THREE.RingGeometry(r0, r1, 256, 1);
  const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - r0) / (r1 - r0), 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uProfile: { value: profile }, uSun: { value: SUN_DIR }, uR: { value: planetR } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vC;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)); vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uProfile; uniform vec3 uSun; uniform float uR; varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying vec3 vC;
      void main() {
        vec4 pr = texture2D(uProfile, vUv);
        float a = pr.a;
        if (a < 0.003) discard;
        vec3 V = normalize(vW - cameraPosition);
        float sunSide = dot(vN, uSun), camSide = dot(vN, -V);
        bool lit = sunSide * camSide > 0.0;
        // La cara del sol: la llum que torna (un pèl més fosca com més rasant arriba el sol).
        float front = 0.55 + 0.45 * sqrt(abs(sunSide));
        // L'altra cara: la que travessa (on són prims) i la que la pols escampa endavant.
        float fwd = pow(max(dot(V, uSun), 0.0), 6.0);
        float back = (1.0 - a) * a * 2.2 + fwd * a * 1.6;
        vec3 col = pr.rgb * (lit ? front : back);
        // L'ombra del planeta: si la recta cap al sol el travessa.
        vec3 toC = vC - vW;
        float t = dot(toC, uSun);
        float dd = length(toC - uSun * t);
        float sh = t > 0.0 ? smoothstep(uR * 0.985, uR * 1.015, dd) : 1.0;
        gl_FragColor = vec4(col * (0.08 + 0.92 * sh) * 1.15, a);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * L'ombra dels anells sobre el planeta: on la recta cap al sol travessa els anells, la llum del sol baixa segons la
 * densitat (el perfil). Es fa a l'espai de la càmera; el centre i l'eix dels anells es posen a cada dibuix.
 */
function ringShadow(mat: THREE.MeshStandardMaterial, mesh: THREE.Mesh, ring: THREE.Mesh, r0: number, r1: number, profile: THREE.Texture) {
  const uni = { uRingC: { value: new THREE.Vector3() }, uRingN: { value: new THREE.Vector3() }, uRingR: { value: new THREE.Vector2(r0, r1) }, uProfile: { value: profile }, uRingSun: { value: new THREE.Vector3() } };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = `uniform vec3 uRingC; uniform vec3 uRingN; uniform vec2 uRingR; uniform sampler2D uProfile; uniform vec3 uRingSun;
${sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
	{
		vec3 rp = -vViewPosition;
		float dn = dot(uRingSun, uRingN);
		float tt = abs(dn) > 1e-4 ? dot(uRingC - rp, uRingN) / dn : -1.0;
		float rs = 1.0;
		if (tt > 0.0) {
			float rr = length(rp + uRingSun * tt - uRingC);
			float u = (rr - uRingR.x) / (uRingR.y - uRingR.x);
			if (u > 0.0 && u < 1.0) rs = 1.0 - 0.85 * texture2D(uProfile, vec2(u, 0.5)).a;
		}
		reflectedLight.directDiffuse *= rs;
		reflectedLight.directSpecular *= rs;
	}`,
    )}`;
  };
  const m4 = new THREE.Matrix4();
  mesh.onBeforeRender = (_r, _s, camera) => {
    m4.multiplyMatrices(camera.matrixWorldInverse, ring.matrixWorld);
    uni.uRingC.value.setFromMatrixPosition(m4);
    uni.uRingN.value.set(0, 0, 1).transformDirection(m4);
    uni.uRingSun.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
  };
  mat.needsUpdate = true;
}

/**
 * L'atmosfera que escampa la llum (`atmosphere.scatter`): una closca una mica més gran que el planeta. Per a cada
 * píxel es calcula quanta atmosfera travessa la mirada (un tros fi davant del disc, molt a la vora) i com d'il·luminada
 * és: de dia, del color de l'atmosfera; a la ratlla del dia i la nit, més vermella; de nit, res. Mirant cap al sol, la
 * vora brilla més (dispersió cap endavant). Mateixos uniforms de força i color que `atmosphere`.
 */
function scatterAtmosphere(r: number, color: string, thickness: number, force: number): THREE.Mesh {
  const ra = r * thickness;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uSunset: { value: new THREE.Color('#ff7a4a') }, uSun: { value: SUN_DIR }, uForca: { value: force }, uR: { value: r }, uRa: { value: ra } },
    vertexShader: `varying vec3 vW; varying vec3 vC;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; uniform vec3 uSunset; uniform vec3 uSun; uniform float uForca; uniform float uR; uniform float uRa; varying vec3 vW; varying vec3 vC;
      void main() {
        vec3 d = normalize(vW - cameraPosition);
        vec3 oc = vC - cameraPosition;
        float tc = dot(oc, d);
        float h = length(oc - d * tc);
        if (h > uRa) discard;
        float H = (uRa - uR) * 0.5;
        float inShell = sqrt(max(uRa * uRa - h * h, 0.0));
        float depth; vec3 s;
        if (h < uR) {
          // davant del disc: de la closca a la superfície
          float hit = tc - sqrt(uR * uR - h * h);
          depth = (hit - (tc - inShell)) / (uRa - uR) * 0.07;
          s = cameraPosition + d * hit;
        } else {
          // la vora: tota la corda, amb la densitat a l'altura més baixa
          depth = 2.0 * inShell / (uRa - uR) * exp(-(h - uR) / H) * 0.16;
          s = cameraPosition + d * tc;
        }
        vec3 up = normalize(s - vC);
        float mu = dot(up, uSun);
        float day = smoothstep(-0.22, 0.25, mu);
        vec3 col = mix(uColor, uSunset, 0.55 * (1.0 - smoothstep(-0.1, 0.3, mu)));
        float ph = 1.0 + 2.5 * pow(max(dot(d, uSun), 0.0), 8.0);
        float I = 1.0 - exp(-depth);
        gl_FragColor = vec4(col * I * day * ph * uForca, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(ra, 128, 64), mat);
  const c = new THREE.Vector3();
  m.onBeforeRender = (_r, _s, camera) => {
    m.getWorldPosition(c);
    mat.side = camera.position.distanceTo(c) < ra ? THREE.BackSide : THREE.FrontSide;
  };
  return m;
}

export const SUN_DIR = new THREE.Vector3(-1, 0.45, 0.7).normalize();
/** A quina distància de la càmera es veu el sol (més enllà de tots els planetes, i abans del `far` de la càmera). */
const SUN_FAR = 72000;

/**
 * El mapa d'entorn de l'espai (el que reflecteixen el metall i la pintura): el fons fosc, la claror lila de la nebulosa
 * cap amunt, un terra més fosc, i el sol. Es fa un cop, amb un shader en una esfera, i se'n treu el PMREM.
 */
export function spaceEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const sc = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vD; uniform vec3 uSun;
      void main() {
        vec3 d = normalize(vD);
        vec3 c = mix(vec3(0.012, 0.008, 0.03), vec3(0.10, 0.08, 0.22), smoothstep(-0.3, 0.9, d.y));
        c += vec3(0.16, 0.10, 0.30) * pow(max(0.0, dot(d, normalize(vec3(0.5, 0.3, -0.8)))), 3.0);
        float s = max(0.0, dot(d, uSun));
        c += vec3(1.0, 0.85, 0.7) * (pow(s, 600.0) * 60.0 + pow(s, 12.0) * 0.5);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(sc, 0, 0.1, 100).texture;
  pm.dispose();
  mat.dispose();
  return tex;
}

/** El far: un pal amb el llum a dalt i un anell gran per on s'hi entra a reencendre'l. */
export class Far {
  readonly group = new THREE.Group();
  glowLight: number;
  /** Els materials que fan llum (la llum de dalt i les bombetes de l'anell): s'apaguen quan el far perd llum. */
  private readonly lit: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[] = [];
  private readonly glow: THREE.Sprite;
  private readonly light: Lamp;
  /** L'anell que gira, i l'eix sobre el qual gira (el model de Blender el té dret; el de codi, ajagut). */
  private readonly ring: THREE.Object3D;
  private readonly ringAxis: 'y' | 'z';
  /** On és el llum de dalt (al món). */
  lamp(v = new THREE.Vector3()) {
    return this.glow.getWorldPosition(v);
  }
  private readonly dead = new THREE.Color('#3a3264');
  private readonly alive = new THREE.Color('#7ef0d0');
  private readonly tmp = new THREE.Color();

  constructor(readonly id: string, pos: THREE.Vector3, light: number) {
    this.glowLight = light;
    const model = instance('beacon');
    if (model) {
      this.group.add(model);
      this.lit.push(...materialsNamed(model, 'far_llum'), ...materialsNamed(model, 'far_bombetes'));
      this.ring = markers(model, 'anell')[0] ?? new THREE.Object3D();
      this.ringAxis = 'y';
    } else {
      this.ring = this.buildSimple();
      this.ringAxis = 'z';
    }
    this.glow = glowSprite('#7ef0d0', 160, 0.9);
    this.glow.position.y = 56;
    this.group.add(this.glow);
    this.light = new Lamp('#7ef0d0', 6000, 500, 2);
    this.light.position.y = 56;
    this.group.add(this.light);
    this.group.position.copy(pos);
  }

  /** El far fet amb formes simples, per si el model no carrega. Torna l'anell. */
  private buildSimple(): THREE.Object3D {
    const metal = flat('#c8c2e6');
    const dark = flat('#4b4370');
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 100, 8), metal);
    this.group.add(mast);
    const base = new THREE.Mesh(new THREE.ConeGeometry(9, 22, 8), dark);
    base.rotation.x = Math.PI;
    base.position.y = -58;
    this.group.add(base);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    this.lit.push(lampMat);
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 1), lampMat);
    lamp.position.y = 56;
    this.group.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(10, 8, 8), dark);
    cap.position.y = 67;
    this.group.add(cap);

    // L'anell envolta el pal, horitzontal: és on atraquen les naus.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 2.8, 8, 40), flat('#a99cff', '#3a2f80', 0.4));
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    const bulbs = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    this.lit.push(bulbs);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 4), bulbs);
      b.position.set(Math.cos(a) * 30, Math.sin(a) * 30, 2.6);
      ring.add(b);
    }
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(27, 1.6, 1.6), metal);
      spoke.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
      spoke.position.set(Math.cos(spoke.rotation.z) * 15, Math.sin(spoke.rotation.z) * 15, 0);
      ring.add(spoke);
    }
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 16), flat('#2c3f7a', '#1b2a5a', 0.3));
      panel.position.set(sx * 30, -30, 0);
      this.group.add(panel);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 1.4), metal);
      arm.position.set(sx * 6, -30, 0);
      this.group.add(arm);
    }
    return ring;
  }

  /** El centre de l'anell (on s'hi entra). */
  get ringPos(): THREE.Vector3 {
    return this.group.position;
  }

  get lampPos(): THREE.Vector3 {
    return this.group.position.clone().add(new THREE.Vector3(0, 56, 0));
  }

  update(dt: number, t: number) {
    this.glowLight = THREE.MathUtils.clamp(this.glowLight, 0, 100);
    let k = this.glowLight / 100;
    if (k > 0 && k < 0.3) k *= 0.6 + 0.4 * Math.abs(Math.sin(t * 9) * Math.sin(t * 2.3));
    this.tmp.copy(this.dead).lerp(this.alive, k);
    for (const m of this.lit) {
      if ('emissive' in m) m.emissive.copy(this.tmp);
      else m.color.copy(this.tmp);
    }
    this.glow.material.opacity = 0.1 + 0.85 * k;
    this.glow.scale.setScalar(70 + k * 150);
    this.light.intensity = 6000 * k;
    this.ring.rotation[this.ringAxis] += dt * 0.15;
  }
}

/**
 * Una ruta d'anells de llum de la Confraria (un corredor): s'han de passar en ordre. L'anell que toca brilla i té un arc
 * obert que hi gira al voltant (no batega: sense referències al costat, un anell que creix i es fa petit fa semblar que
 * acceleres i frenes); els passats s'apaguen.
 */
/** Els materials compartits de les portes dels passadissos (vegeu `Route`). */
let gateMats: { frame: THREE.MeshStandardMaterial; pod: THREE.MeshStandardMaterial; band: THREE.MeshStandardMaterial } | null = null;
const numberTex = new Map<number, THREE.CanvasTexture>();

/** El número d'una porta, pintat en una placa (crema sobre fosc, com els rètols del moll). */
function gateNumber(n: number): THREE.CanvasTexture {
  let tex = numberTex.get(n);
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1c1828';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#7ef0d0';
  g.lineWidth = 8;
  g.strokeRect(8, 8, 112, 112);
  g.fillStyle = '#e8f6ff';
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 70);
  tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  numberTex.set(n, tex);
  return tex;
}

/**
 * Un passadís de la Confraria: portes de debò posades a l'espai (un marc d'acer de vuit cares, quatre balises amb llum,
 * vuit llums de menta a la cara i el número a dalt). A la porta que toca, els llums s'encenen en seqüència i els arcs
 * giren; les que ja has passat s'apaguen. Les de dins d'un moll (`inside`) no tenen marc: la boca del moll fa de porta.
 */
export class Route {
  readonly group = new THREE.Group();
  readonly points: THREE.Vector3[];
  passed = 0;
  /** La velocitat màxima per passar un anell (a les aproximacions d'atracada); si es passa més de pressa, no compta. */
  vmax = Infinity;
  private readonly rings: THREE.Group[] = [];
  /** Per porta: la franja de dins, els llums de la cara (en ordre) i els de les balises. */
  private readonly lights: { lip: THREE.MeshBasicMaterial; studs: THREE.InstancedMesh | null; caps: THREE.MeshBasicMaterial }[] = [];
  private readonly col = new THREE.Color();
  /** Els arcs que giren: un de gran i un de petit, en sentits contraris, a l'anell que toca. */
  private readonly arcs = new THREE.Group();
  private readonly arcA: THREE.Mesh;
  private readonly arcB: THREE.Mesh;
  static readonly RADIUS = 22;
  /**
   * L'anell que toca s'encara cap a la nau (`viewer`) si hi arriba de biaix (al corredor de la missió 1: si t'has
   * perdut, no l'has de trobar de cantell). Els anells es passen igual des de qualsevol banda (vegeu `check`).
   */
  turn = false;
  viewer: THREE.Vector3 | null = null;
  private readonly natural: THREE.Quaternion[] = [];
  private readonly aim = new THREE.Object3D();
  private readonly tmp = new THREE.Vector3();
  private static readonly MINT = new THREE.Color('#7ef0d0');
  private static readonly OFF = new THREE.Color('#2a3a40');

  /**
   * `radius`: la mida dels anells (els de la drassana, petits, per passar per les comportes). `inside`: les portes que són
   * dins d'un moll (sense marc).
   */
  constructor(readonly id: string, points: THREE.Vector3[], readonly radius = Route.RADIUS, inside: boolean[] = []) {
    this.points = points;
    gateMats ??= {
      frame: new THREE.MeshStandardMaterial({ color: '#5d5878', roughness: 0.55, metalness: 0.3, flatShading: true }),
      pod: new THREE.MeshStandardMaterial({ color: '#d9d3ee', roughness: 0.45, metalness: 0.1, flatShading: true }),
      band: new THREE.MeshStandardMaterial({ color: '#f6ce46', roughness: 0.5, flatShading: true }),
    };
    const M = gateMats;
    const small = radius < 12;
    const th = small ? 0.55 : Math.max(0.9, radius * 0.06);
    // El marc: un octàgon (les cares planes a dalt i a baix), de secció quadrada.
    const frameGeo = new THREE.TorusGeometry(radius + th, th, 4, 8).rotateZ(Math.PI / 8);
    const lipGeo = new THREE.TorusGeometry(radius, th * 0.28, 4, 8).rotateZ(Math.PI / 8);
    const podR = th * 1.5, podL = th * 5;
    const podGeo = new THREE.CylinderGeometry(podR, podR * 0.8, podL, 8).rotateX(Math.PI / 2);
    const bandGeo = new THREE.CylinderGeometry(podR * 1.04, podR * 1.04, podL * 0.22, 8).rotateX(Math.PI / 2);
    const capGeo = new THREE.SphereGeometry(podR * 0.55, 8, 6);
    const studGeo = new THREE.BoxGeometry(th * 0.9, th * 0.9, th * 0.5);
    const plateGeo = new THREE.PlaneGeometry(th * 4.2, th * 4.2);
    points.forEach((p, i) => {
      const ring = new THREE.Group();
      ring.position.copy(p);
      const lip = new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.5 });
      ring.add(new THREE.Mesh(lipGeo, lip));
      let studs: THREE.InstancedMesh | null = null;
      const caps = new THREE.MeshBasicMaterial({ color: '#ff5a4a' });
      if (!inside[i]) {
        // (cada porta són poques malles: les peces d'un mateix material, juntes; els llums, instàncies)
        const at = (g: THREE.BufferGeometry, x: number, y: number, z = 0) => g.clone().translate(x, y, z);
        const mast = new THREE.BoxGeometry(th * 0.7, th * 2.4, th * 0.7).translate(0, radius + th * 2.3, 0);
        ring.add(new THREE.Mesh(mergeGeometries([frameGeo, mast]), M.frame));
        // Vuit llums a cada cara, un a cada vèrtex de l'octàgon (la seqüència va en el sentit de les agulles).
        studs = new THREE.InstancedMesh(studGeo, new THREE.MeshBasicMaterial(), 16);
        const mtx = new THREE.Matrix4();
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 2 - (k * Math.PI) / 4 + Math.PI / 8;
          [-th, th].forEach((z, j) => {
            studs!.setMatrixAt(k * 2 + j, mtx.makeTranslation(Math.cos(a) * (radius + th), Math.sin(a) * (radius + th), z));
            studs!.setColorAt(k * 2 + j, Route.MINT);
          });
        }
        ring.add(studs);
        // Quatre balises a les diagonals, amb una franja groga i un llum a la punta.
        const pods: THREE.BufferGeometry[] = [], bands: THREE.BufferGeometry[] = [], tips: THREE.BufferGeometry[] = [];
        for (let k = 0; k < 4; k++) {
          const a = Math.PI / 4 + (k * Math.PI) / 2;
          const x = Math.cos(a) * (radius + th * 2.2), y = Math.sin(a) * (radius + th * 2.2);
          pods.push(at(podGeo, x, y));
          bands.push(at(bandGeo, x, y));
          tips.push(at(capGeo, x * 1.04, y * 1.04));
        }
        ring.add(new THREE.Mesh(mergeGeometries(pods), M.pod), new THREE.Mesh(mergeGeometries(bands), M.band), new THREE.Mesh(mergeGeometries(tips), caps));
        // El número, a dalt, a les dues cares.
        const plates = [-1, 1].map((z) => {
          const g = plateGeo.clone();
          if (z < 0) g.rotateY(Math.PI);
          return g.translate(0, radius + th * 4.4, z * (th + 0.05));
        });
        ring.add(new THREE.Mesh(mergeGeometries(plates), new THREE.MeshBasicMaterial({ map: gateNumber(i + 1) })));
      }
      // Cada anell mira cap al següent (l'últim, cap a l'anterior).
      const next = points[i + 1] ?? p.clone().add(p.clone().sub(points[i - 1] ?? p));
      ring.lookAt(next);
      this.natural.push(ring.quaternion.clone());
      this.group.add(ring);
      this.rings.push(ring);
      this.lights.push({ lip, studs, caps });
    });
    const arcMat = new THREE.MeshBasicMaterial({ color: '#b8fff0', transparent: true, opacity: 0.6 });
    const arcR = radius + (small ? 2.4 : th * 3.6);
    this.arcA = new THREE.Mesh(new THREE.TorusGeometry(arcR, small ? 0.35 : 0.5, 4, 32, Math.PI * 0.9), arcMat);
    this.arcB = new THREE.Mesh(new THREE.TorusGeometry(arcR, small ? 0.35 : 0.5, 4, 32, Math.PI * 0.9), arcMat);
    this.arcB.rotation.z = Math.PI;
    const arcs2 = new THREE.Group();
    arcs2.add(this.arcA, this.arcB);
    this.arcs.add(arcs2);
    this.group.add(this.arcs);
    this.group.visible = false;
  }

  get total() {
    return this.points.length;
  }

  /** El centre de l'anell que toca, o null si ja s'han passat tots. */
  get next(): THREE.Vector3 | null {
    return this.points[this.passed] ?? null;
  }

  /** Mira si la nau ha passat per l'anell que toca: 'ok' si l'ha passat, 'fast' si hi ha passat massa de pressa. */
  check(pos: THREE.Vector3, speed = 0): 'ok' | 'fast' | null {
    const n = this.next;
    if (!n || pos.distanceTo(n) > this.radius + 4) return null;
    if (speed > this.vmax) return 'fast';
    this.passed++;
    return 'ok';
  }

  reset() {
    this.passed = 0;
  }

  /** Pinta els llums d'una porta (el color del llum `k`, de 0 a 7; cada un és a les dues cares). */
  private studs(m: THREE.InstancedMesh | null, color: (k: number) => THREE.Color) {
    if (!m) return;
    for (let k = 0; k < 8; k++) {
      const c = color(k);
      m.setColorAt(k * 2, c);
      m.setColorAt(k * 2 + 1, c);
    }
    m.instanceColor!.needsUpdate = true;
  }

  update(t: number) {
    if (!this.group.visible) return;
    const blink = Math.sin(t * 5) > 0;
    this.lights.forEach((l, i) => {
      if (i < this.passed) {
        l.lip.opacity = 0.06;
        this.studs(l.studs, () => Route.OFF);
        l.caps.color.set('#3a2024');
      } else if (i === this.passed) {
        l.lip.opacity = 0.75;
        l.lip.color.set('#b8fff0');
        // La seqüència: un llum que corre al voltant de la porta, amb una cua que s'apaga.
        const head = (t * 9) % 8;
        this.studs(l.studs, (k) => {
          const d = (head - k + 8) % 8;
          return this.col.copy(Route.OFF).lerp(Route.MINT, Math.max(0.25, 1 - d / 3)).multiplyScalar(d < 1 ? 1.6 : 1);
        });
        l.caps.color.set(blink ? '#ff6a5a' : '#5a2024');
      } else {
        const near = i === this.passed + 1;
        l.lip.opacity = near ? 0.32 : 0.14;
        this.studs(l.studs, () => this.col.copy(Route.OFF).lerp(Route.MINT, near ? 0.6 : 0.3));
        l.caps.color.set(near ? '#c04a40' : '#6a2a28');
      }
    });
    this.rings.forEach((ring, i) => {
      let goal = this.natural[i]!;
      if (this.turn && this.viewer && i === this.passed) {
        const to = this.tmp.copy(this.viewer).sub(ring.position);
        const d = to.length();
        const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(goal);
        if (d > 40 && Math.abs(axis.dot(to.divideScalar(d))) < 0.7) {
          this.aim.position.copy(ring.position);
          this.aim.lookAt(this.viewer);
          goal = this.aim.quaternion;
        }
      }
      if (!ring.quaternion.equals(goal)) ring.quaternion.slerp(goal, 0.04);
    });
    const r = this.rings[this.passed];
    this.arcs.visible = !!r;
    if (r) {
      this.arcs.position.copy(r.position);
      this.arcs.quaternion.copy(r.quaternion);
      this.arcs.children[0]!.rotation.z = t * 1.6;
    }
  }
}

/**
 * Un grup de peces per recollir (a la missió 2, les de la Vet, entre les roques del cinturó): cadascuna brilla i
 * gira, i s'agafa passant-hi a tocar.
 */
export class Pieces {
  readonly group = new THREE.Group();
  private readonly items: { pos: THREE.Vector3; home: THREE.Vector3; obj: THREE.Object3D; taken: boolean; lost: boolean }[] = [];
  static readonly RADIUS = 11;

  constructor(readonly id: string, points: THREE.Vector3[]) {
    const metal = flat('#c9c2dc', '#3a3264', 0.2);
    const yellow = flat('#ffd166', '#a07a20', 0.5);
    const shapes = [
      () => new THREE.CylinderGeometry(1.4, 1.4, 3.4, 8),
      () => new THREE.BoxGeometry(3, 1.6, 2.4),
      () => new THREE.TorusGeometry(1.7, 0.55, 6, 12),
      () => new THREE.OctahedronGeometry(1.9, 0),
    ];
    points.forEach((p, i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(shapes[i % shapes.length]!(), i % 2 ? metal : yellow));
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 4, 24), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      g.add(band, glowSprite('#ffd166', 14, 0.55));
      g.position.copy(p);
      g.rotation.set(rnd() * 6, rnd() * 6, 0);
      this.group.add(g);
      this.items.push({ pos: p.clone(), home: p.clone(), obj: g, taken: false, lost: false });
    });
    this.group.visible = false;
  }

  get total() {
    return this.items.length;
  }

  get taken() {
    return this.items.filter((x) => x.taken).length;
  }

  get remaining(): THREE.Vector3[] {
    return this.items.filter((x) => !x.taken && !x.lost).map((x) => x.pos);
  }

  /** Les que se n'ha endut el corrent (`drift`). */
  get lost() {
    return this.items.filter((x) => x.lost).length;
  }

  /** Totes al seu lloc, sense agafar (per tornar a començar una fase de corrent). */
  reset() {
    for (const it of this.items) {
      it.taken = it.lost = false;
      it.pos.copy(it.home);
      it.obj.position.copy(it.home);
      it.obj.visible = true;
    }
  }

  /**
   * El corrent: les peces van cap a `to` (cada vegada més de pressa a mesura que s'hi acosten), i les que hi arriben
   * es perden. Torna quantes se n'han perdut ara.
   */
  drift(dt: number, to: THREE.Vector3, speed: number): number {
    let n = 0;
    for (const it of this.items) {
      if (it.taken || it.lost) continue;
      const d = it.pos.distanceTo(to);
      if (d < 30) {
        it.lost = true;
        it.obj.visible = false;
        n++;
        continue;
      }
      const k = speed * (1 + Math.max(0, 600 - d) / 300);
      it.pos.addScaledVector(to.clone().sub(it.pos).normalize(), Math.min(d, k * dt));
      it.obj.position.copy(it.pos);
    }
    return n;
  }

  /** Torna on era la peça si se n'ha agafat una. */
  check(pos: THREE.Vector3): THREE.Vector3 | null {
    for (const it of this.items) {
      if (it.taken || it.lost || pos.distanceTo(it.pos) > Pieces.RADIUS) continue;
      it.taken = true;
      it.obj.visible = false;
      return it.pos;
    }
    return null;
  }

  update(dt: number) {
    for (const it of this.items) {
      it.obj.rotation.y += dt * 1.2;
      it.obj.rotation.x += dt * 0.5;
    }
  }
}

export class World {
  readonly scene = new THREE.Scene();
  readonly places: Record<string, Place> = {};
  readonly beacons: Record<string, Far> = {};
  readonly rocks: Rock[] = [];
  readonly routes: Record<string, Route> = {};
  readonly pieces: Record<string, Pieces> = {};
  readonly solids: Solid[] = [];
  /** Les plataformes d'aterrar, pel nom del lloc (el mode d'aproximació les fa servir). */
  readonly pads: Record<string, Pad> = {};
  /**
   * Les boques per on s'entra a les plataformes de dins d'una estructura (els molls, l'hangar de la Draga), per
   * l'identificador del sòlid: `mouth`, la boca mateixa, i `front`, un punt a fora, davant de la boca.
   */
  readonly entrances: Record<string, { mouth: THREE.Vector3; front: THREE.Vector3 }> = {};
  readonly planets: Planet[] = [];
  /** L'escull de roques davant de la Draga (per al mapa). */
  readonly reef = { pos: new THREE.Vector3(), r: 0 };
  private readonly stars: THREE.Points;
  /** El sol (la claror i el disc), que segueix la càmera. */
  private readonly sunGroup = new THREE.Group();
  private readonly dust: THREE.Points;
  private readonly dustPos: Float32Array;
  /** Els raigs de les xucladores mare (bateguen). */
  private readonly siphonBeams: THREE.Mesh[] = [];
  /** Els planetes que giren a poc a poc (i a quina velocitat). */
  private readonly turning: [THREE.Object3D, number][] = [];
  /** Les roques del cinturó que giren: on són dins les malles instanciades, i com giren. */
  private readonly spin: { mesh: THREE.InstancedMesh; i: number; pos: THREE.Vector3; q: THREE.Quaternion; sc: THREE.Vector3; dq: THREE.Quaternion }[] = [];
  private readonly rockMeshes: THREE.InstancedMesh[] = [];
  private readonly stationRings: THREE.Object3D[] = [];
  /** Les boies de guia de cada estació (`guia_seq_*`, de la més propera a la boca a la més llunyana), i el camp de la boca. */
  private readonly guideLights: THREE.MeshStandardMaterial[][][] = [];
  private readonly fields: THREE.MeshBasicMaterial[] = [];
  /** Els drons de càrrega dels molls (el model de l'estació en té dos): van i vénen de la nau aterrada. */
  private readonly drones: { g: THREE.Group; home: THREE.Vector3; box?: THREE.Object3D; k: number }[] = [];
  /** La plataforma on hi ha una nau aterrada (la fa servir la feina dels drons); null si no n'hi ha cap. */
  dockWork: { pad: THREE.Vector3; up: THREE.Vector3 } | null = null;
  /**
   * Les peces de models del món que es poden destruir (les missions amb `targets`): pel nom del lloc, la peça (es
   * destrueix amagant-la) i les caixes de xoc que s'hi treuen (`col_*` del sòlid).
   */
  readonly modelTargets: Record<string, { objs: THREE.Object3D[]; solid: Solid; crash?: string }> = {};
  private dragaMouth: THREE.Mesh | null = null;
  /**
   * La pluja de les llunes (`rainState`): els núvols, i quanta força té l'aire de cada lluna (0-1). On la Draga ha
   * xuclat no hi ha núvols i l'aire és prim; quan la Confraria la para, tornen.
   */
  private readonly cloudsOf: Record<string, THREE.Mesh> = {};
  /** L'aire de les llunes que la Draga es beu (`atmosphere.rain`), i els que bateguen (amb la força `airForce`). */
  private readonly rainAir: Record<string, THREE.Mesh> = {};
  private readonly pulsing: THREE.Mesh[] = [];
  private airForce = 0.55;
  /** L'aire sec que la Draga llença a l'espai per darrere (ja n'ha escorregut l'aigua). */
  private dragaExhaust: THREE.Mesh | null = null;
  /** Els models que canvien de lloc amb les etapes (la Draga i la drassana): el JSON i el grup on són. */
  private readonly movable: Record<string, { mj: ModelJ; group: THREE.Group }> = {};
  private readonly stages: StageJ[] = [];
  /** Els llocs com són al JSON, per tornar-hi (els que canvien les etapes). */
  private readonly basePlaces: Record<string, Place> = {};
  private stage = -1;

  /** El que el món ha posat a l'escena (la resta hi ha vingut de fora: naus, efectes...). */
  private own: THREE.Object3D[] = [];

  constructor() {
    if (worldSeed) seed = worldSeed;
    else worldSeed = seed;
    const s = this.scene;
    s.background = new THREE.Color('#07051a');
    lazyMatrices(s);
    // (la resta de la claror la fa el mapa d'entorn, spaceEnvironment)
    s.add(new THREE.HemisphereLight('#6b5fa8', '#1a1030', 0.7));
    const sunDir = SUN_DIR;
    const sun = new THREE.DirectionalLight('#ffe6cc', 3.2);
    sun.position.copy(sunDir).multiplyScalar(100);
    s.add(sun);
    // El sol: segueix la càmera (com les estrelles), molt lluny, perquè es vegi al mateix lloc des de tot el sistema (des
    // d'Aqua, a 60 km, un sol a 26 km del centre es veia on no tocava). Més lluny que cap planeta, i més gran.
    const sunGlow = glowSprite('#ffd9b0', 5200 * SUN_FAR / 26000);
    sunGlow.position.copy(sunDir).multiplyScalar(SUN_FAR);
    const sunCore = glowSprite('#ffffff', 1400 * SUN_FAR / 26000);
    sunCore.position.copy(sunGlow.position);
    this.sunGroup.add(sunGlow, sunCore);
    s.add(this.sunGroup);

    // Estrelles: una esfera de punts que segueix la càmera.
    const sp: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < 3000; i++) {
      v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(30000);
      sp.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ece8f6', size: 2, sizeAttenuation: false, fog: false }));
    s.add(this.stars);

    // Pols de l'espai: punts a prop de la càmera, perquè es noti la velocitat.
    this.dustPos = new Float32Array(500 * 3);
    for (let i = 0; i < this.dustPos.length; i++) this.dustPos[i] = (rnd() - 0.5) * 300;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    // Rodons i, de prop, com a molt de 3 px: sense això, cada punt que passa a tocar de la càmera és un quadrat gris.
    const dot = document.createElement('canvas');
    dot.width = dot.height = 16;
    const dc = dot.getContext('2d')!;
    const grad = dc.createRadialGradient(8, 8, 0, 8, 8, 8);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    dc.fillStyle = grad;
    dc.fillRect(0, 0, 16, 16);
    const dustMat = new THREE.PointsMaterial({ color: '#b3abcc', size: 0.5, transparent: true, opacity: 0.7, map: new THREE.CanvasTexture(dot), depthWrite: false });
    dustMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_PointSize = min(gl_PointSize, 3.0);\n#include <logdepthbuf_vertex>');
    };
    this.dust = new THREE.Points(dg, dustMat);
    s.add(this.dust);

    // El sistema (game/world/system.json): els planetes, i les zones, cadascuna amb el seu fitxer. L'ordre importa: les
    // roques es fan amb la llavor de `rnd`, en l'ordre de les zones; si es canvia, canvia on queden.
    for (const pj of SYSTEM.planets) this.planet(pj);
    const zones = SYSTEM.zones.map((id) => {
      const z = ZONES[id];
      if (!z) throw new Error(`Falta la zona game/world/${id}.json`);
      return z;
    });
    // Primer, els llocs de totes les zones (n'hi ha que es fan servir de referència en altres zones).
    for (const z of zones) for (const [id, pj] of Object.entries(z.places ?? {})) this.places[id] = { pos: this.resolve(pj), radius: pj.radius };
    // Després, els models (que també posen llocs: les plataformes, les vàlvules...), les rutes i les xucladores.
    for (const z of zones) {
      for (const mj of z.models ?? []) this.model(mj);
      for (const rj of z.routes ?? []) {
        const route = new Route(rj.id, rj.points.map(v3), rj.radius);
        route.turn = !!rj.turn;
        s.add(route.group);
        this.routes[route.id] = route;
        if (rj.start) this.places[rj.start.place] = { pos: route.points[0]!.clone(), radius: rj.start.radius };
      }
      for (const sj of z.siphons ?? []) this.siphon(sj);
      if (z.reef) {
        const reef = this.places[z.reef]!;
        this.reef.pos.copy(reef.pos);
        this.reef.r = reef.radius;
      }
    }
    this.rocksFrom(zones);
    for (const z of zones) this.stages.push(...(z.stages ?? []));
    for (const st of this.stages) for (const id of Object.keys(st.places ?? {})) if (this.places[id]) this.basePlaces[id] = { ...this.places[id]! };
    for (const z of zones)
      for (const pj of z.pieces ?? []) {
        const pieces = new Pieces(pj.id, this.piecePoints(pj));
        s.add(pieces.group);
        this.pieces[pieces.id] = pieces;
      }
    this.lampPool = new LampPool(s);
    this.own = [...s.children];
  }

  /**
   * Torna a fer el món, ara amb tots els models: en una partida nova, el menú surt quan només hi ha els que s'hi veuen
   * (tasca 1094). És el mateix objecte i la mateixa escena (qui els té els continua tenint), i les roques queden al
   * mateix lloc (la mateixa llavor). Només des del menú, abans de volar.
   */
  complete() {
    const after = seed;
    forgetPlaces();
    const w = new World();
    seed = after;
    const scene = this.scene, old = this.own;
    scene.remove(...old);
    release(old, scene);
    const { scene: _, ...rest } = w;
    Object.assign(this, rest);
    scene.add(...w.own);
    this.lampPool.scene = scene;
  }

  /** On és un lloc del JSON: `pos`, o `offset` des d'un planeta o d'un altre lloc (`from`). */
  private resolve(pj: { pos?: Vec3J; from?: string; offset?: Vec3J }): THREE.Vector3 {
    if (pj.pos) return v3(pj.pos);
    const base = pj.from ? (this.planets.find((p) => p.id === pj.from)?.pos ?? this.places[pj.from]?.pos) : undefined;
    if (!base) throw new Error(`Lloc desconegut: ${pj.from}`);
    return base.clone().add(v3(pj.offset ?? [0, 0, 0]));
  }

  /** Cap on mira un model: un planeta pel nom, o un punt (`null` vol dir a la mateixa alçada que el model). */
  private facing(f: string | (number | null)[], pos: THREE.Vector3): THREE.Vector3 {
    if (typeof f === 'string') return this.planets.find((p) => p.id === f)!.pos.clone();
    return new THREE.Vector3(f[0] ?? pos.x, f[1] ?? pos.y, f[2] ?? pos.z);
  }

  /**
   * Un planeta del JSON: la textura de models/planetes.py (o la forma low-poly del `fallback`), l'atmosfera, els núvols i
   * els anells. Gira a poc a poc: el planeta (o, si té anells, tot el grup, perquè els anells hi vagin amb ell).
   */
  private planet(pj: PlanetJ) {
    const g = new THREE.Group();
    g.position.copy(v3(pj.pos));
    const f = pj.fallback;
    const mesh = planet(pj.radius, pj.texture, pj.relief, () =>
      f.gas
        ? new THREE.Mesh(new THREE.SphereGeometry(pj.radius, 48, 32), new THREE.MeshStandardMaterial({ map: bandTexture(), roughness: 1 }))
        : rockyPlanet(pj.radius, f.rocky!.detail, f.rocky!.amp, f.rocky!.dark, f.rocky!.light, f.rocky!.seed),
    );
    if (pj.rotation) mesh.rotation.set(pj.rotation[0], pj.rotation[1], pj.rotation[2]);
    g.add(mesh);
    const aj = pj.atmosphere;
    if (aj) {
      const air = aj.scatter ? scatterAtmosphere(pj.radius, aj.color, aj.thickness, aj.force) : atmosphere(pj.radius, aj.color, aj.thickness, aj.force, aj.power);
      if (aj.hidden) air.visible = false;
      g.add(air);
      if (aj.rain) this.rainAir[pj.id] = air;
      if (aj.pulse) this.pulsing.push(air);
    }
    if (pj.clouds) {
      const c = clouds(pj.radius, pj.clouds.seed, pj.clouds.threshold);
      g.add(c);
      this.cloudsOf[pj.id] = c;
      this.turning.push([c, pj.clouds.turn]);
    }
    if (pj.rings) {
      const profile = ringProfile();
      const ring = helixRings(pj.rings.inner, pj.rings.outer, pj.radius, profile);
      ring.rotation.x = pj.rings.tilt;
      g.add(ring);
      if (mesh.material instanceof THREE.MeshStandardMaterial) ringShadow(mesh.material, mesh, ring, pj.rings.inner, pj.rings.outer, profile);
    }
    if (pj.turn) this.turning.push([pj.rings ? g : mesh, pj.turn]);
    this.scene.add(g);
    this.planets.push({ id: pj.id, name: t(`planets.${pj.id}`), pos: g.position, r: pj.radius, color: pj.mapColor });
  }

  /** Un model del JSON: el far, una estació, la Draga o la drassana (cadascun posa els seus llocs). */
  private model(mj: ModelJ) {
    const pos = this.resolve(mj);
    if (mj.type === 'beacon') {
      const far = new Far(mj.id, pos, mj.size ?? 70);
      this.scene.add(far.group);
      this.beacons[far.id] = far;
      far.group.updateMatrixWorld(true);
      // La plataforma del far (al model de Blender; si no hi és, a la mateixa banda que hi seria).
      if (mj.pad) {
        const m = markers(far.group, 'pad')[0];
        this.pads[mj.pad.id] = pad(m, v3(mj.pad.fallback));
        this.places[mj.pad.id] = { pos: this.pads[mj.pad.id]!.pos.clone(), radius: mj.pad.radius };
        if (m) this.solids.push(new Solid('beacon', far.group));
      }
      if (mj.ringPlace) this.places[mj.ringPlace.id] = { pos: far.ringPos.clone(), radius: mj.ringPlace.radius };
    } else if (mj.type === 'station') {
      const st = this.station(mj.id, pos, this.facing(mj.faces!, pos), mj.sign);
      if (!st) return;
      const { mouth, fwd } = st;
      if (mj.approach) {
        // (més petits que la boca del moll, que fa 38 d'alt per dins; el de dins, sense marc: la boca fa de porta)
        const along = mj.approach.along;
        const route = new Route(mj.approach.route, along.map((k) => mouth.clone().addScaledVector(fwd, k).add(new THREE.Vector3(0, k < 0 ? -2 : 0, 0))), 15, along.map((k) => k < 0));
        this.scene.add(route.group);
        this.routes[route.id] = route;
      }
      for (const [id, pj] of Object.entries(mj.places ?? {}))
        this.places[id] = { pos: mouth.clone().addScaledVector(fwd, pj.along).add(new THREE.Vector3(0, pj.up ?? 0, 0)), radius: pj.radius };
    } else if (mj.type === 'draga' || mj.type === 'shipyard') this.placeMovable(mj, pos, mj.faces!);
    else if (mj.type === 'fira' || mj.type === 'toll' || mj.type === 'counting' || mj.type === 'tank') {
      // (temporada 2: la Fira, els peatges i la Comptadoria, fets amb peces que ja hi ha: vegeu fira.ts)
      const fwd = this.facing(mj.faces!, pos).sub(pos).normalize();
      const b = (mj.type === 'fira' ? buildFira : mj.type === 'toll' ? buildToll : mj.type === 'tank' ? buildTank : buildCounting)(mj.id, pos, fwd);
      this.scene.add(b.group);
      Object.assign(this.places, b.places);
      Object.assign(this.pads, b.pads);
      this.bigPlace(mj, new Solid(mj.type === 'toll' ? 'toll' : mj.id, b.group), b.group, 450);
    } else if (mj.type === 'city') {
      // (l'estació-ciutat d'Hèlix: vegeu ciutat.ts)
      const b = buildCity(mj.id, pos);
      this.scene.add(b.group);
      Object.assign(this.places, b.places);
      Object.assign(this.pads, b.pads);
      for (const [id, points] of Object.entries(b.routes)) {
        const route = new Route(id, points, 16);
        this.scene.add(route.group);
        this.routes[id] = route;
      }
      // (la malla, quan hi hagi de ser: vegeu `openPlaces`)
      this.cities.push({ after: mj.after, pads: b.pads, make: () => {
        b.fill();
        const solid = new Solid(mj.id, b.group);
        solid.settle();
        this.bigPlace({ ...mj, after: undefined }, solid, b.group, 2200);
      } });
    } else if (mj.type === 'graveyard') {
      const avoid = (mj.avoid ?? []).map((a) => ({ pos: this.places[a.place]!.pos, r: a.r }));
      const b = buildGraveyard(mj.id, pos, mj.count ?? 30, mj.spread ?? 900, avoid);
      this.scene.add(b.group);
      Object.assign(this.places, b.places);
      this.bigPlace(mj, new Solid('graveyard', b.group), b.group, mj.spread ?? 900);
    }
  }

  /** Els llocs grossos de la temporada 2: la part de prop, i des de quina missió hi són. */
  private readonly details: { group: THREE.Object3D; centre: THREE.Vector3; radius: number }[] = [];
  private readonly later: { after: string; group: THREE.Object3D; solid: Solid }[] = [];
  /** La ciutat que encara no s'ha fet: `make` en fa la malla i els xocs. */
  private readonly cities: { after?: string; pads: World['pads']; make: () => void }[] = [];
  private readonly lampPool: LampPool;

  /** Un lloc fet de moltes peces: es fonen (vegeu compacta.ts), i les llumetes i la gent només es dibuixen de prop. */
  private bigPlace(mj: ModelJ, solid: Solid, group: THREE.Group, radius: number) {
    this.solids.push(solid);
    compact(group);
    this.details.push({ group: detailOf(group), centre: group.position.clone(), radius });
    if (mj.after) this.later.push({ after: mj.after, group, solid });
  }

  /** L'aigua que arriba als barris de sota de la ciutat (l'estat `cityWater`): vegeu ciutat.ts. */
  setCityWater = setCityWater;

  /** Els llocs que encara no hi són (`ModelJ.after`) no es veuen ni s'hi xoca. `done` null: hi són tots (les proves). */
  openPlaces(done: string[] | null) {
    for (const x of [...this.cities]) {
      const open = !done || !x.after || done.includes(x.after);
      // (mentre no hi és, tampoc s'hi aterra)
      for (const id of Object.keys(x.pads)) if (open) this.pads[id] = x.pads[id]!; else delete this.pads[id];
      if (!open) continue;
      this.cities.splice(this.cities.indexOf(x), 1);
      x.make();
    }
    for (const x of this.later) {
      const open = !done || done.includes(x.after);
      x.group.visible = open;
      const k = this.solids.indexOf(x.solid);
      if (open && k < 0) this.solids.push(x.solid);
      else if (!open && k >= 0) this.solids.splice(k, 1);
    }
  }

  /** La Draga o la drassana, en un grup propi (perquè les etapes la puguin treure i tornar a posar en un altre lloc). */
  private placeMovable(mj: ModelJ, pos: THREE.Vector3, faces: string | (number | null)[]) {
    const old = this.movable[mj.id];
    if (old) {
      this.scene.remove(old.group);
      for (let k = this.solids.length - 1; k >= 0; k--) if (this.solids[k]!.id === mj.type) this.solids.splice(k, 1);
    }
    const g = new THREE.Group();
    this.scene.add(g);
    this.movable[mj.id] = { mj, group: g };
    if (mj.type === 'draga') {
      const moon = typeof faces === 'string' ? this.planets.find((p) => p.id === faces) : undefined;
      this.draga(g, pos, this.facing(faces, pos), (moon?.r ?? 380) * 0.95);
    } else this.shipyard(g, pos, this.facing(faces, pos));
  }

  /**
   * L'etapa de la temporada segons les missions fetes (vegeu `StageJ`): si ha canviat, mou la Draga i la drassana (i els
   * llocs que en depenen) on toca. Torna si s'ha mogut res.
   */
  setStage(done: string[]): boolean {
    let k = -1;
    this.stages.forEach((st, i) => {
      if (done.includes(st.after)) k = i;
    });
    if (k === this.stage) return false;
    this.stage = k;
    const st = this.stages[k];
    for (const [id, base] of Object.entries(this.basePlaces)) this.places[id] = { pos: base.pos.clone(), radius: base.radius };
    for (const [id, from] of Object.entries(st?.places ?? {})) {
      const f = this.places[from];
      if (f) this.places[id] = { pos: f.pos.clone(), radius: f.radius };
    }
    for (const { mj } of Object.values(this.movable)) {
      const to = st?.models?.[mj.id];
      if (to) this.placeMovable(mj, this.places[to.place]!.pos.clone(), to.faces);
      else this.placeMovable(mj, this.resolve(mj), mj.faces!);
    }
    return true;
  }

  /**
   * Una xucladora mare: es beu l'aire d'un planeta amb un raig (la de la Lluna Tèbia). És el model de les xucladores
   * (la mare de les que es beuen la llum del far), molt més gran, amb l'embut (la marca `boca`) cap al planeta. Sense
   * el model, les formes simples d'abans.
   */
  private siphon(sj: { pos: Vec3J; target: string }) {
    const target = this.planets.find((p) => p.id === sj.target)!;
    const mare = new THREE.Group();
    mare.position.copy(v3(sj.pos));
    // (un lloc, per poder-hi apuntar: p. ex. la presentació de la primera missió)
    this.places[`${sj.target}-siphon`] = { pos: mare.position.clone(), radius: 160 };
    const toTarget = target.pos.clone().sub(mare.position).normalize();
    let mouth = mare.position.clone();
    // (la mare té model propi; si no carrega, la petita feta gran)
    const model = instance('siphonMother') ?? instance('siphon');
    if (model) {
      // (la mida: uns 260 m de llarg; el centre del model, al lloc)
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
      const k = 260 / Math.max(size.x, size.y, size.z);
      model.scale.setScalar(k);
      model.position.copy(centre).multiplyScalar(-k);
      mare.add(model);
      model.updateMatrixWorld(true);
      const boca = markers(model, 'boca')[0];
      const local = boca ? boca.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 0, 1);
      mare.quaternion.setFromUnitVectors(local.clone().normalize(), toTarget);
      mare.updateMatrixWorld(true);
      if (boca) mouth = boca.getWorldPosition(new THREE.Vector3());
    } else {
      const mareBody = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), flat('#5a1a24', '#3a0a10', 0.6));
      mareBody.scale.set(60, 40, 130);
      mare.add(mareBody);
      const mareMouth = new THREE.Mesh(new THREE.TorusGeometry(34, 8, 6, 16), flat('#e0564a', '#e0564a', 0.7));
      mareMouth.position.z = 120;
      mare.add(mareMouth);
      mare.lookAt(target.pos);
    }
    this.scene.add(mare);
    const beamGeo = new THREE.CylinderGeometry(20, 90, 1, 10, 1, true);
    beamGeo.translate(0, 0.5, 0);
    const beam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: '#ff8a7d', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    const dir = target.pos.clone().sub(mouth);
    beam.position.copy(mouth);
    beam.scale.set(1, dir.length() - target.r - 40, 1);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(beam);
    this.siphonBeams.push(beam);
  }

  /**
   * Les roques de les zones, en ordre: els cinturons (`belt`, un anell al voltant del far), els camps (`cluster`, una
   * esfera aixafada al voltant d'un lloc) i els camins que s'han d'obrir (`clear`: les roques que toquen una ruta se
   * n'aparten i se n'hi posen de més als costats). Després, les malles (sis formes de roca, que giren a poc a poc) i
   * la pols de roques llunyanes (`dust`, sense xocs).
   */
  private rocksFrom(zones: ZoneJ[]) {
    const s = this.scene;
    const type: [string, string, string][] = [
      ['#3e3858', '#8a82b4', '#7a4a3a'],
      ['#3a3644', '#8c8796', '#6a4030'],
      ['#2e2a38', '#6d6487', '#9a5a36'],
      ['#463a40', '#a0909a', '#b5653f'],
      ['#36324a', '#7d76a0', '#7a4a3a'],
      ['#3a3036', '#7a6a6a', '#c07a4a'],
    ];
    // Cada forma en dos detalls: les roques grosses (una de cada deu, més o menys) en tenen més.
    const rockMat = rockMaterial();
    // Les de Blender (models/roques.glb: relleu, color i oclusió cuits en textures), si s'han carregat; si no, les
    // d'aquí, de colors per cara.
    // (Amb la qualitat baixa, les d'aquí: no ocupen memòria de textures i tenen menys triangles.)
    const baked = type.map((_, k) => [modelMesh('rocks', `roca${k + 1}`), modelMesh('rocks', `roca${k + 1}_gran`)] as const);
    const dustMesh = modelMesh('rocks', 'roca3_pols');
    const useBaked = (rockDetail ??= quality.level !== 'low') && !!dustMesh && baked.every(([a, b]) => a && b);
    const bakedMats = useBaked ? baked.flatMap(([a, b]) => [a!, b!].map((x) => rockMaterial((x.material as THREE.MeshStandardMaterial).clone()))) : [];
    const geos = useBaked ? baked.map(([a]) => a!.geometry) : type.map(([a, b, c], k) => rockGeometry(k + 1, 2, a, b, c));
    const bigGeos = useBaked ? baked.map(([, b]) => b!.geometry) : type.map(([a, b, c], k) => rockGeometry(k + 1, 3, a, b, c));
    const which: number[] = [];
    const placed: { p: THREE.Vector3; size: number; sc: THREE.Vector3; q: THREE.Quaternion }[] = [];
    const r0 = this.rocks.length;
    const size = (j: RocksJ, r: () => number) => (r() < j.big!.chance ? j.big!.min + r() * j.big!.range : j.small!.min + r() * j.small!.range);
    const add = (p: THREE.Vector3, sz: number, r: () => number) => {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6));
      placed.push({ p, size: sz, sc: new THREE.Vector3(sz, sz * (0.7 + r() * 0.5), sz * (0.8 + r() * 0.4)), q });
      which.push(Math.floor(r() * geos.length));
      // (la forma fa ≈0,72..1,34 del radi: la col·lisió és una mica més petita que la roca, perquè no faci mal de lluny)
      this.rocks.push({ pos: p, r: sz * 0.9 });
    };
    const avoids = (j: RocksJ, p: THREE.Vector3) => (j.avoid ?? []).some((a) => p.distanceTo(this.places[a.place]!.pos) < a.r);
    for (const z of zones)
      for (const j of z.rocks ?? []) {
        if (j.type === 'belt') {
          // Un anell al voltant del far, sense tapar el camí d'arribada (el passadís de `lane` de cada banda, cap a +Z).
          let n = 0;
          while (n < j.count!) {
            const a = rnd() * Math.PI * 2;
            const r = j.inner! + rnd() * j.width!;
            const p = new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * j.height!, Math.sin(a) * r);
            if (Math.abs(p.x) < j.lane! && p.z > 0) continue;
            if (avoids(j, p)) continue;
            add(p, size(j, rnd), rnd);
            n++;
          }
        } else if (j.type === 'cluster') {
          // Més juntes, i grosses (s'hi pot amagar una Bessona): dins d'una esfera aixafada al voltant del lloc.
          const c = this.places[j.place!]!;
          let seed = j.seed ?? 0;
          const r = j.seed ? () => ((seed = (seed * 48271) % 2147483647) / 2147483647) : rnd;
          let n = 0;
          while (n < j.count!) {
            const v = new THREE.Vector3(r() - 0.5, (r() - 0.5) * j.flatten!, r() - 0.5);
            if (v.length() > 0.5) continue;
            const p = v.multiplyScalar(2 * c.radius).add(c.pos);
            if (avoids(j, p)) continue;
            if (placed.some((x) => x.p.distanceTo(p) < x.size + 10)) continue;
            add(p, size(j, r), r);
            n++;
          }
        } else if (j.type === 'clear') {
          // Les roques que toquen el camí se n'aparten, i se n'hi posen de més als costats i entre anell i anell, perquè
          // s'hi hagi de fer eslàlom (amb una llavor pròpia: la resta no canvia).
          const pts = this.routes[j.route!]!.points;
          const near = (p: THREE.Vector3, margin: number) => pts.some((b, i) => i > 0 && sphereSeg(pts[i - 1]!, b, p, margin));
          for (let i = placed.length - 1; i >= 0; i--)
            if (near(placed[i]!.p, placed[i]!.size + j.margin!)) {
              placed.splice(i, 1);
              which.splice(i, 1);
              this.rocks.splice(r0 + i, 1);
            }
          if (!j.extra) continue;
          let seed = j.extra.seed;
          const rs = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
          for (let i = 1; i < pts.length; i++) {
            const a = pts[i - 1]!, b = pts[i]!, dir = b.clone().sub(a).normalize();
            const lat = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(lat).normalize();
            for (let k = 0; k < j.extra.perSegment; k++) {
              const sz = 8 + rs() * 14;
              const side = k % 2 ? 1 : -1;
              const t = 0.2 + rs() * 0.6;
              const p = a.clone().lerp(b, t).addScaledVector(lat, side * (sz + 26 + rs() * 22)).addScaledVector(up, (rs() - 0.5) * 50);
              if (near(p, sz * 0.9 + j.margin! - 6)) continue;
              add(p, sz, rs);
            }
          }
        }
      }
    const tint = new THREE.Color();
    [...geos, ...bigGeos].forEach((geo, kk) => {
      const k = kk % geos.length, big = kk >= geos.length;
      const idx = placed.map((_, i) => i).filter((i) => which[i] === k && (placed[i]!.size > 20) === big);
      if (!idx.length) return;
      const mesh = new THREE.InstancedMesh(geo, useBaked ? bakedMats[k * 2 + (big ? 1 : 0)]! : rockMat, idx.length);
      idx.forEach((i, j) => {
        const r = placed[i]!;
        const axis = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        const dq = new THREE.Quaternion().setFromAxisAngle(axis, (0.02 + rnd() * 0.12) * (r.size > 20 ? 0.3 : 1));
        this.spin.push({ mesh, i: j, pos: r.p, q: r.q, sc: r.sc, dq });
        mesh.setMatrixAt(j, new THREE.Matrix4().compose(r.p, r.q, r.sc));
        mesh.setColorAt(j, tint.setScalar(0.8 + rnd() * 0.35));
      });
      s.add(mesh);
      this.rockMeshes.push(mesh);
    });

    // I més enllà, una pols de roques petites i llunyanes (sense xocs): fa que el cinturó sembli un cinturó.
    for (const z of zones)
      for (const j of z.rocks ?? []) {
        if (j.type !== 'dust') continue;
        const farAway = useBaked
          ? new THREE.InstancedMesh(dustMesh!.geometry, bakedMats[4]!, j.count!)
          : new THREE.InstancedMesh(rockGeometry(9, 1, '#2e2a40', '#6d6487', '#7a4a3a'), rockMat, j.count!);
        const mm = new THREE.Matrix4();
        let k = 0;
        while (k < j.count!) {
          const a = rnd() * Math.PI * 2;
          const r = j.inner! + rnd() * j.width!;
          const p = new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * (300 + r * 0.25), Math.sin(a) * r);
          if ((Math.abs(p.x) < j.lane! && p.z > 0) || avoids(j, p)) continue;
          const sz = 3 + rnd() ** 3 * 40;
          mm.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, 0)), new THREE.Vector3(sz, sz * 0.8, sz));
          farAway.setMatrixAt(k, mm);
          farAway.setColorAt(k, tint.setScalar(0.6 + rnd() * 0.4));
          k++;
        }
        s.add(farAway);
      }
  }

  /** On van les peces per recollir: al costat de roques mitjanes, repartides en un anell al voltant del far. */
  private piecePoints(pj: PiecesJ): THREE.Vector3[] {
    const points: THREE.Vector3[] = [];
    const c = pj.around ? this.places[pj.around] : undefined;
    if (c) {
      let x = pj.seed ?? 1;
      const r = () => ((x = (x * 16807) % 2147483647) / 2147483647) * 2 - 1;
      for (let k = 0; k < pj.count; k++) points.push(c.pos.clone().add(new THREE.Vector3(r(), r() * 0.5, r()).multiplyScalar(pj.spread ?? 150)));
      return points;
    }
    for (let k = 0; k < pj.count; k++) {
      const ang = (k / pj.count) * Math.PI * 2 + (pj.angle ?? 0);
      const want = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      let best: Rock | null = null, bd = Infinity;
      for (const r of this.rocks) {
        if (r.r < (pj.rockMin ?? 0) || r.r > (pj.rockMax ?? Infinity)) continue;
        const d = r.pos.clone().setY(0).normalize().distanceTo(want) * 1000 + Math.abs(r.pos.length() - (pj.ring ?? 800));
        if (d < bd) {
          bd = d;
          best = r;
        }
      }
      if (!best) continue;
      const out = best.pos.clone().negate().normalize();
      const p = best.pos.clone().addScaledVector(out, best.r + 9);
      if (this.rocks.some((r) => r !== best && r.pos.distanceTo(p) < r.r + 6)) p.y += best.r + 8;
      points.push(p);
    }
    return points;
  }

  /**
   * La Draga, bevent-se la Lluna Gris (la boca cap a la lluna, i el raig de l'aire que xucla). Llocs: les vuit vàlvules,
   * la mestra, el hangar i la seva plataforma, la gola (`draga-maw`), les quatre bombes i `draga-front`.
   */
  private draga(s: THREE.Object3D, dragaPos: THREE.Vector3, moonPos: THREE.Vector3, inset: number) {
    const draga = instance('draga');
    if (!draga) return;
    draga.position.copy(dragaPos);
    draga.lookAt(moonPos);
    draga.rotateY(Math.PI);
    s.add(draga);
    this.solids.push(new Solid('draga', draga));
    const at = (n: string) => markers(draga, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? dragaPos.clone();
    for (let k = 1; k <= 8; k++) this.places[`draga-valve${k}`] = { pos: at(`valvula${k}`), radius: 16 };
    this.places['draga-master'] = { pos: at('valvula_mestra'), radius: 34 };
    this.places['draga-pad'] = { pos: at('pad_hangar'), radius: 7 };
    this.pads['draga-pad'] = pad(markers(draga, 'pad_hangar')[0], at('pad_hangar'));
    this.places['draga-hangar'] = { pos: at('hangar'), radius: 40 };
    // (la boca de l'hangar és al flanc de babord, entre la plataforma i el punt de fora, `hangar`)
    this.entrances['draga'] = { mouth: at('pad_hangar').lerp(at('hangar'), 0.55), front: at('hangar') };
    const lightH = new Lamp('#ffb09a', 600, 140, 1.6);
    lightH.position.copy(at('pad_hangar')).add(new THREE.Vector3(0, 14, 0));
    s.add(lightH);
    const mouth = at('boca');
    const rayGeo = new THREE.CylinderGeometry(55, 150, 1, 14, 1, true);
    rayGeo.translate(0, 0.5, 0);
    const beam = new THREE.Mesh(rayGeo, new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const d = moonPos.clone().sub(mouth);
    const cap = d.clone().negate().normalize();
    beam.position.copy(moonPos).addScaledVector(cap, inset);
    beam.scale.set(1, d.length() - inset, 1);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cap);
    s.add(beam);
    this.dragaMouth = beam;
    // Per dalt, l'aire sec que en surt: la Draga se'n queda l'aigua i llença la resta a l'espai (cap amunt i una mica
    // enrere, lluny de l'escull per on s'hi arriba).
    const tail = draga.localToWorld(new THREE.Vector3(0, 70, 40));
    const back = draga.localToWorld(new THREE.Vector3(0, 0, 1)).sub(dragaPos).normalize();
    const outside = new THREE.Vector3(0, 1, 0).addScaledVector(back, 0.35).normalize();
    const exhaustGeo = new THREE.CylinderGeometry(25, 220, 1, 14, 1, true);
    exhaustGeo.translate(0, 0.5, 0);
    const exhaust = new THREE.Mesh(exhaustGeo, new THREE.MeshBasicMaterial({ color: '#d8c8b4', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    exhaust.position.copy(tail);
    exhaust.scale.set(1, 1400, 1);
    exhaust.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outside);
    s.add(exhaust);
    this.dragaExhaust = exhaust;
    // La gola de la Draga (missió 10): el fons de la boca, que xucla. Si es destrueix, el raig s'apaga.
    const maw = draga.getObjectByName('gola');
    const dragaSolid = this.solids.find((x) => x.id === 'draga')!;
    if (maw) {
      // (la malla té l'origen al centre de la Draga: el disc és a y = 202 de Blender)
      this.places['draga-maw'] = { pos: draga.localToWorld(new THREE.Vector3(0, 0, -206)), radius: 40 };
      this.modelTargets['draga-maw'] = { objs: [maw, beam, exhaust], solid: dragaSolid };
    }
    // Les quatre bombes de la gola, a fora de la vora de la boca (les posa el joc: llocs draga-bomba1..4).
    for (let k = 0; k < 4; k++) {
      const a = (Math.PI / 2) * k + Math.PI / 4;
      // (Blender x, y, z → glTF x, z, -y)
      const p = draga.localToWorld(new THREE.Vector3(Math.cos(a) * 92, Math.sin(a) * 92, -222));
      this.places[`draga-bomb${k + 1}`] = { pos: p, radius: 30 };
    }
    this.places['draga-front'] = { pos: mouth.clone().add(moonPos.clone().sub(mouth).normalize().multiplyScalar(220)), radius: 90 };
  }

  /** El mal que han rebut les roques (dels canons de l'Escarabat), i les que s'han trencat (amagades, fora de `rocks`). */
  private readonly rockDamage = new Map<Rock, number>();
  private readonly brokenRocks: { rock: Rock; at: number; sc: THREE.Vector3 }[] = [];

  /** La primera roca entre `a` i `b` (la més propera a `a`), o null. */
  rockOn(a: THREE.Vector3, b: THREE.Vector3): Rock | null {
    let best: Rock | null = null, bd = Infinity;
    for (const r of this.rocks)
      if (sphereSeg(a, b, r.pos, r.r)) {
        const d = r.pos.distanceToSquared(a);
        if (d < bd) [best, bd] = [r, d];
      }
    return best;
  }

  /** Un tret de canó a una roca: com més grossa, més n'aguanta. Torna true si s'ha trencat. */
  hitRock(r: Rock, dmg: number): boolean {
    const got = (this.rockDamage.get(r) ?? 0) + dmg;
    if (got < 1.5 * r.r ** 1.5) {
      this.rockDamage.set(r, got);
      return false;
    }
    this.breakRock(r);
    return true;
  }

  /** Treu una roca (no es veu i ja no xoca ni tapa). */
  breakRock(r: Rock) {
    const at = this.rocks.indexOf(r);
    if (at < 0) return;
    this.rocks.splice(at, 1);
    this.rockDamage.delete(r);
    const sp = this.spin.find((x) => x.pos === r.pos);
    this.brokenRocks.push({ rock: r, at, sc: sp ? sp.sc.clone() : new THREE.Vector3(1, 1, 1) });
    sp?.sc.setScalar(0);
  }

  /** Torna a posar les roques trencades (en començar una missió, tot com era). */
  restoreRocks() {
    for (const b of this.brokenRocks.reverse()) {
      this.rocks.splice(Math.min(b.at, this.rocks.length), 0, b.rock);
      this.spin.find((x) => x.pos === b.rock.pos)?.sc.copy(b.sc);
    }
    this.brokenRocks.length = 0;
    this.rockDamage.clear();
  }

  /** Les roques que queden dins d'un lloc. */
  rocksListIn(place: string): Rock[] {
    const l = this.places[place];
    return l ? this.rocks.filter((r) => r.pos.distanceTo(l.pos) < l.radius) : [];
  }

  /** Quantes roques queden dins d'un lloc. */
  rocksIn(place: string): number {
    return this.rocksListIn(place).length;
  }

  /** Trenca (sense efectes) les roques d'un lloc: un pas que ja s'ha obert. */
  clearRocksIn(place: string) {
    const l = this.places[place];
    if (l) for (const r of this.rocks.filter((x) => x.pos.distanceTo(l.pos) < l.radius)) this.breakRock(r);
  }

  /** Si des d'`a` es veu `b`: cap roca ni cap sòlid entremig. */
  sees(a: THREE.Vector3, b: THREE.Vector3): boolean {
    for (const r of this.rocks) if (sphereSeg(a, b, r.pos, r.r)) return false;
    for (const so of this.solids) if (so.blocks(a, b)) return false;
    return true;
  }

  /** El que hi ha a prop d'un punt que pot fer mal a tota velocitat (per al creuer): torna què és, o null. */
  obstacle(p: THREE.Vector3, dir: THREE.Vector3, far: number): string | null {
    const end = p.clone().addScaledVector(dir, far);
    for (const r of this.rocks) if (sphereSeg(p, end, r.pos, r.r + 25)) return t('ui.world.obstacle.rocks');
    for (const so of this.solids) if (sphereSeg(p, end, so.centre, so.radius + 60)) return t(`ui.world.obstacle.${['draga', 'beacon', 'shipyard', 'toll', 'graveyard', 'fira', 'aqua-tank'].includes(so.id) ? so.id : 'station'}`);
    for (const pl of this.planets) if (sphereSeg(p, end, pl.pos, pl.r * 1.06)) return pl.name;
    return null;
  }

  /**
   * La drassana de la Kessel (models/drassana.glb): un túnel tancat amb quatre comportes estretes i quatre hangars.
   * Llocs: `shipyard` (el centre), `-aprop` i `-entrada` (davant de la boca), `-sortida` (a fora, per l'altra boca),
   * `-porta1..4` (les obertures), `-hangar1..4` i `-compressor` (els blancs), `-guardes` (on surten les guardes en
   * fugir). La ruta `shipyard` passa per les quatre comportes.
   */
  private shipyard(s: THREE.Object3D, pos: THREE.Vector3, faces: THREE.Vector3) {
    const d = instance('shipyard');
    if (!d) {
      this.places['shipyard'] = { pos, radius: 400 };
      return;
    }
    d.position.copy(pos);
    // La boca (el model va cap a -Z) mira cap al far de Ferrum.
    d.lookAt(faces);
    s.add(d);
    d.updateMatrixWorld(true);
    const solid = new Solid('shipyard', d);
    this.solids.push(solid);
    const at = (n: string) => markers(d, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? pos.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(d.quaternion);
    const entry = at('entrance'), exit = at('exit');
    this.places['shipyard'] = { pos: pos.clone().addScaledVector(fwd, 320), radius: 420 };
    this.places['shipyard-entrance'] = { pos: entry, radius: 40 };
    this.places['shipyard-near'] = { pos: entry.clone().addScaledVector(fwd, -300).add(new THREE.Vector3(0, 40, 0)), radius: 120 };
    this.places['shipyard-exit'] = { pos: exit, radius: 70 };
    this.places['shipyard-guards'] = { pos: exit.clone().addScaledVector(fwd, 260).add(new THREE.Vector3(0, 80, 0)), radius: 200 };
    const doors: THREE.Vector3[] = [];
    for (const k of [1, 2, 3, 4]) {
      const p = at(`porta${k}`);
      this.places[`shipyard-door${k}`] = { pos: p, radius: 10 };
      // L'anell, just davant de la comporta (es veu abans d'arribar-hi).
      doors.push(p.clone().addScaledVector(fwd, -5));
    }
    const route = new Route('shipyard', doors, 7);
    s.add(route.group);
    this.routes[route.id] = route;
    // Els blancs: el centre de la peça, una mica cap a dins del túnel (perquè els trets hi arribin abans de la paret).
    const centre = pos.clone().addScaledVector(fwd, 320);
    for (const o of markers(d, 'blanc_')) {
      const nameText = o.name.replace(/^blanc_/, '').replace(/\.\d+$/, '');
      const p = o.getWorldPosition(new THREE.Vector3());
      const cap = centre.clone().sub(p).projectOnPlane(fwd).normalize();
      const id = `shipyard-${nameText}`;
      this.places[id] = { pos: nameText.startsWith('hangar') ? p.clone().addScaledVector(cap, 3) : p, radius: 30 };
      this.modelTargets[id] = { objs: [o], solid, crash: nameText === 'compressor' ? 'col_compressor' : undefined };
    }
    for (const k of [1, 3]) {
      const l = new Lamp('#ffc89a', 900, 320, 1.4);
      l.position.copy(at(`llum${k}`)).addScaledVector(fwd, -60);
      s.add(l);
    }
  }

  /**
   * Una estació de la Confraria (el model de l'Estació Rovell): el moll amb tres plataformes i els llocs `<id>-pad1..3`,
   * `<id>-mouth`, `<id>-near`, `<id>-outside` i `<id>` (el centre). La boca del moll mira cap a `watch`.
   */
  private station(id: string, pos: THREE.Vector3, mira: THREE.Vector3, sign?: string): { mouth: THREE.Vector3; fwd: THREE.Vector3 } | null {
    this.places[id] = { pos: pos.clone(), radius: 450 };
    const est = instance('station');
    if (!est) return null;
    const s = this.scene;
    est.position.copy(pos);
    est.lookAt(mira);
    est.rotateY(Math.PI);
    s.add(est);
    est.updateMatrixWorld(true);
    // El rètol: ROVELL o MOLL 7.
    const nameText = est.getObjectByName('nom'), name7 = est.getObjectByName('nom_moll7');
    if (nameText) nameText.visible = sign !== 'moll7';
    if (name7) name7.visible = sign === 'moll7';
    const ring = est.getObjectByName('anell');
    if (ring) this.stationRings.push(ring);
    this.solids.push(new Solid(id, est));
    const at = (n: string) => markers(est, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? pos.clone();
    const mouth = at('boca_moll');
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(est.quaternion);
    for (const k of [1, 2, 3]) {
      this.places[`${id}-pad${k}`] = { pos: at(`pad${k}`), radius: 6 };
      this.pads[`${id}-pad${k}`] = pad(markers(est, `pad${k}`)[0], at(`pad${k}`));
    }
    this.places[`${id}-mouth`] = { pos: mouth, radius: 30 };
    // Les boies de guia: cada una té els seus materials (cal que siguin de la còpia, perquè cada estació va a part).
    const seq: THREE.MeshStandardMaterial[][] = [];
    est.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      const k = m?.name ? /^guia_seq_[be](\d)$/.exec(m.name) : null;
      if (!k || !m) return;
      const own = m.clone();
      mesh.material = own;
      (seq[+k[1]!] ??= []).push(own);
    });
    if (seq.length) this.guideLights.push(seq);
    // El camp d'aire de la boca: una tela de menta, molt fluixa, que tremola una mica (es travessa volant).
    const fieldMat = new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const field = new THREE.Mesh(new THREE.PlaneGeometry(106, 42), fieldMat);
    field.position.copy(mouth).addScaledVector(fwd, -1.5);
    field.quaternion.copy(est.quaternion);
    s.add(field);
    this.fields.push(fieldMat);
    // Els drons de càrrega: cada un amb les seves peces (cos, llum, rotors, caixa) en un grup, per poder-lo moure.
    const parts = new Map<number, THREE.Object3D[]>();
    est.traverse((o) => {
      const m = /^dron(\d)(_|\.|$)/.exec(o.name);
      if (m && !/^dron\d/.test(o.parent?.name ?? '')) parts.set(+m[1]!, [...(parts.get(+m[1]!) ?? []), o]);
    });
    for (const [k, os] of parts) {
      const body = os.find((o) => o.name === `dron${k}`) ?? os[0]!;
      const g = new THREE.Group();
      // (les peces tenen l'origen al de l'estació: el centre del dron és el de la seva caixa)
      new THREE.Box3().setFromObject(body).getCenter(g.position);
      g.quaternion.copy(est.quaternion);
      s.add(g);
      g.updateMatrixWorld(true);
      for (const o of os) g.attach(o);
      this.drones.push({ g, home: g.position.clone(), box: os.find((o) => o.name === `dron${k}_caixa`), k });
    }
    // Les llums de dins del moll (les del model fan llum però no il·luminen).
    for (const k of [20, 62]) {
      const l = new Lamp('#e8f2ff', 650, 170, 1.6);
      l.position.copy(mouth).addScaledVector(fwd, -k).add(new THREE.Vector3(0, 12, 0));
      s.add(l);
    }
    // I una de freda a sota: si no, la panxa del moll es veu negra del tot (des de sota no hi toca el sol).
    const under = new Lamp('#9a90d8', 900, 160, 1.4);
    under.position.copy(mouth).addScaledVector(fwd, -45).add(new THREE.Vector3(0, -60, 0));
    s.add(under);
    this.places[`${id}-near`] = { pos: mouth.clone().addScaledVector(fwd, 420), radius: 160 };
    this.places[`${id}-outside`] = { pos: mouth.clone().addScaledVector(fwd, 240), radius: 70 };
    this.entrances[id] = { mouth: mouth.clone(), front: mouth.clone().addScaledVector(fwd, 60) };
    return { mouth, fwd };
  }

  /**
   * Els núvols i l'aire de les llunes segons les missions fetes. La Lluna Tèbia: sense núvols i amb poc aire fins que
   * s'obren les vàlvules de la Draga (`draga`), i encara més després de la Tortuga (`tortoise-air`); però mentre la Draga
   * hi és (de `draga` a `maw`, vegeu `stages` a gris.json), els núvols s'aprimen. La Lluna Gris: res mentre la Draga hi
   * és; quan se'n va, uns núvols prims; quan s'apaga la gola (`maw`), ja plou.
   */
  rainState(done: string[]) {
    const draga = done.includes('draga'), maw = done.includes('maw');
    // (a la Tèbia hi torna a ploure quan cau la torre de la Kessel, o quan la Draga s'atura)
    let tebia = draga || done.includes('kessel-tower') ? (done.includes('tortoise-air') ? 0.9 : 0.7) : 0;
    if (draga && !maw) tebia *= 0.4;
    this.airForce = maw ? 1 : draga ? 0.75 : 0.55;
    if (this.cloudsOf.tebia) this.setClouds(this.cloudsOf.tebia, tebia);
    if (this.cloudsOf.gris) this.setClouds(this.cloudsOf.gris, maw ? 0.75 : draga ? 0.3 : 0);
    if (this.rainAir.gris) this.rainAir.gris.visible = draga;
  }

  private setClouds(m: THREE.Mesh, opacity: number) {
    (m.material as THREE.MeshStandardMaterial).opacity = opacity;
    m.visible = opacity > 0;
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    cityStep(dt, camera.position);
    this.stars.position.copy(camera.position);
    this.lampPool.update(camera.position, dt);
    for (const d of this.details) showDetail(d, camera.position);
    this.sunGroup.position.copy(camera.position);
    for (const f of Object.values(this.beacons)) f.update(dt, t);
    for (const r of Object.values(this.routes)) r.update(t);
    for (const p of Object.values(this.pieces)) if (p.group.visible) p.update(dt);
    for (const a of this.stationRings) a.rotation.y += dt * 0.05;
    tollStep(t);
    graveyardStep(t);
    // Les boies de guia s'encenen en seqüència cap a la boca (la més llunyana primer), i el camp tremola.
    for (const seq of this.guideLights) {
      const head = (t * 2.2) % (seq.length + 2);
      seq.forEach((ms, k) => {
        const on = Math.max(0, 1 - Math.abs(head - (seq.length - 1 - k)));
        for (const m of ms) m.emissiveIntensity = 0.35 + on * 2.2;
      });
    }
    for (const f of this.fields) f.opacity = 0.045 + Math.sin(t * 3.1) * 0.012 + Math.sin(t * 7.7) * 0.006;
    // Els drons: si hi ha una nau aterrada al seu moll, li treuen la càrrega (baixen buits, se'n tornen amb una caixa).
    for (const d of this.drones) {
      const w = this.dockWork && this.dockWork.pad.distanceTo(d.home) < 220 ? this.dockWork : null;
      let goal = d.home, carrying = true;
      if (w) {
        const u = ((t + d.k * 5) % 10) / 10;
        const side = new THREE.Vector3(1, 0, 0).projectOnPlane(w.up).normalize().multiplyScalar(d.k ? 2.5 : -2.5);
        const over = w.pad.clone().add(side);
        if (u < 0.28) goal = over.addScaledVector(w.up, 10 + d.k * 2);
        else if (u < 0.55) goal = over.addScaledVector(w.up, 3.6);
        else goal = d.home;
        carrying = u >= 0.48;
      }
      d.g.position.lerp(goal, 1 - Math.exp(-dt * 2.2));
      d.g.position.y += Math.sin(t * 2.3 + d.k * 2) * 0.01;
      if (d.box) d.box.visible = carrying;
    }
    for (const so of this.solids) if (so.id !== 'draga' && so.id !== 'beacon' && so.id !== 'shipyard' && !so.still) so.update();
    if (this.dragaMouth) (this.dragaMouth.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 3) * 0.04;
    for (const [o, w] of this.turning) o.rotation.y += dt * w;
    sunView.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
    const m = new THREE.Matrix4();
    for (const r of this.spin) {
      r.q.multiply(r.dq.clone().slerp(new THREE.Quaternion(), 1 - dt));
      r.mesh.setMatrixAt(r.i, m.compose(r.pos, r.q, r.sc));
    }
    for (const mesh of this.rockMeshes) mesh.instanceMatrix.needsUpdate = true;
    for (const a of this.pulsing) (a.material as THREE.ShaderMaterial).uniforms.uForca!.value = (1.05 + Math.sin(t * 0.7) * 0.25) * this.airForce;
    if (this.dragaExhaust?.visible) (this.dragaExhaust.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.sin(t * 2.2 + 1) * 0.02;
    for (const b of this.siphonBeams) (b.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 5) * 0.05;
    const c = camera.position, d = this.dustPos;
    for (let i = 0; i < d.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const ck = k === 0 ? c.x : k === 1 ? c.y : c.z;
        let val = d[i + k]!;
        if (val - ck > 150) val -= 300;
        else if (val - ck < -150) val += 300;
        d[i + k] = val;
      }
    }
    this.dust.geometry.attributes.position!.needsUpdate = true;
  }
}
