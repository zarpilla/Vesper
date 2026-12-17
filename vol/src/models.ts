// Els models fets amb Blender (games/vesper/models/*.glb, vegeu models/blender/). Es carreguen abans de començar;
// si un no carrega, el joc fa servir les formes simples de ships.ts i world.ts.
import * as THREE from 'three';
import { quality } from './quality';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { keepWeather, weather } from './desgast';
import cantimploraUrl from '../../models/cantimplora.glb?url';
import rorqualUrl from '../../models/rorqual.glb?url';
import contenidorUrl from '../../models/contenidor.glb?url';
import tresorerUrl from '../../models/tresorer.glb?url';
import dragaUrl from '../../models/draga.glb?url';
import estacioUrl from '../../models/estacio.glb?url';
import farUrl from '../../models/far.glb?url';
import bessonaUrl from '../../models/bessona.glb?url';
import guardaUrl from '../../models/guarda.glb?url';
import guardaEscarabatUrl from '../../models/guarda_escarabat.glb?url';
import guardaMartellUrl from '../../models/guarda_martell.glb?url';
import guardaArietUrl from '../../models/guarda_ariet.glb?url';
import xucladoraUrl from '../../models/xucladora.glb?url';
import xucladoraMareUrl from '../../models/xucladora_mare.glb?url';
import falziaUrl from '../../models/falzia.glb?url';
import llavorUrl from '../../models/llavor.glb?url';
import mussolUrl from '../../models/mussol.glb?url';
import mulaUrl from '../../models/mula.glb?url';
import cigonyaUrl from '../../models/cigonya.glb?url';
import escarabatUrl from '../../models/escarabat.glb?url';
import vespaUrl from '../../models/vespa.glb?url';
import tortugaUrl from '../../models/tortuga.glb?url';
import drassanaUrl from '../../models/drassana.glb?url';
import torreUrl from '../../models/torre.glb?url';
import corbUrl from '../../models/corb.glb?url';
import roquesUrl from '../../models/roques.glb?url';
import trencalosUrl from '../../models/trencalos.glb?url';

const URLS = { gull: bessonaUrl, siphon: xucladoraUrl, siphonMother: xucladoraMareUrl, guard: guardaUrl, guardChaser: guardaEscarabatUrl, guardLeader: guardaMartellUrl, guardRam: guardaArietUrl,
  beacon: farUrl, cantimplora: cantimploraUrl, station: estacioUrl, draga: dragaUrl,
  swift: falziaUrl, seed: llavorUrl, owl: mussolUrl, mule: mulaUrl, stork: cigonyaUrl, beetle: escarabatUrl, wasp: vespaUrl, tortoise: tortugaUrl, shipyard: drassanaUrl, tower: torreUrl, cormorant: corbUrl, rocks: roquesUrl, lammergeier: trencalosUrl,
  rorqual: rorqualUrl, container: contenidorUrl, tresorer: tresorerUrl };
export type ModelName = keyof typeof URLS;

const loaded = new Map<ModelName, THREE.Object3D>();

// Les textures dels planetes (les fa models/planetes.py): <nom>.jpg, <nom>-relleu.jpg i <nom>-llums.png.
const TEX_URLS = import.meta.glob('../../models/planetes/*.{jpg,png}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const textures = new Map<string, THREE.Texture>();

/** Totes les textures dels planetes carregades (per pujar-les a la GPU abans de volar). */
export function planetTextures(): THREE.Texture[] {
  return [...textures.values()];
}

/** Una textura de planeta pel nom del fitxer (sense extensió: «ferrum», «ferrum-relleu»), o null. */
export function planetTex(name: string): THREE.Texture | null {
  return textures.get(name) ?? null;
}

/**
 * El que surt al menú: el far, les roques, la xucladora mare i els planetes que s'hi veuen. En una partida nova es
 * carrega primer només això, i la resta mentre es llegeix el menú i es mira la intro (tasca 1094; vegeu `World.complete`).
 */
const FIRST: ModelName[] = ['rocks', 'beacon', 'siphonMother'];
const FIRST_TEX = ['ferrum', 'ferrum-relleu', 'ferrum-llums', 'helix', 'lluna-tebia'];
const texName = (path: string) => path.split('/').pop()!.replace(/\.(jpg|png)$/, '');

/**
 * Carrega els models i les textures que encara no hi són: tots, o (`first`) només els del menú. `progress` rep la part feta (de 0 a 1), pels bytes: cada fitxer compta el que pesa
 * quan se sap (els models ho diuen en començar a baixar; les textures, en acabar) i, fins llavors, `GUESS`.
 */
export async function loadModels(progress?: (part: number) => void, first = false): Promise<void> {
  // (si la xarxa ha fallat a mitges, es tornen a demanar els que falten, un parell de cops)
  for (let k = 0; k < 3; k++) {
    if (k) await new Promise((r) => setTimeout(r, 1500 * k));
    if (await loadMissing(progress, first)) return;
  }
}

/** Torna si ja hi són tots. */
async function loadMissing(progress?: (part: number) => void, first = false): Promise<boolean> {
  const texs = Object.entries(TEX_URLS).filter(([path]) => !textures.has(texName(path)) && (!first || FIRST_TEX.includes(texName(path))));
  const names = (Object.keys(URLS) as ModelName[]).filter((n) => !loaded.has(n) && (!first || FIRST.includes(n)));
  // En compilar, els models es comprimeixen amb meshopt (build/comprimeix-glb.ts).
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const GUESS = 300_000;
  const parts = new Map<string, [number, number]>();
  for (const url of [...texs.map(([, url]) => url), ...names.map((n) => URLS[n])]) parts.set(url, [0, GUESS]);
  const tell = (url: string, got: number, of: number) => {
    parts.set(url, [got, of]);
    let a = 0;
    let b = 0;
    for (const [x, y] of parts.values()) (a += x), (b += y);
    progress?.(b ? a / b : 1);
  };
  const done = (url: string) => {
    const of = parts.get(url)![1];
    tell(url, of, of);
  };
  await Promise.all([
    ...texs.map(async ([path, url]) => {
      try {
        const t = await tl.loadAsync(url);
        const name = texName(path);
        if (!name.endsWith('-relleu')) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = Math.min(4, quality.startSpec.anisotropy);
        textures.set(name, t);
      } catch (err) {
        console.warn(`No s'ha pogut carregar la textura ${path}`, err);
      }
      done(url);
    }),
    ...names.map(async (name) => {
      try {
        const gltf = await loader.loadAsync(URLS[name], (e) => e.total > 0 && tell(URLS[name], e.loaded, e.total));
        gltf.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (!m || !('metalness' in m)) return;
        });
        // Les roques no es gasten com les naus (ja porten el desgast cuit a la textura).
        if (name !== 'rocks') weather(name, gltf.scene);
        loaded.set(name, gltf.scene);
      } catch (err) {
        console.warn(`No s'ha pogut carregar el model ${name}`, err);
      }
      done(URLS[name]);
    }),
  ]);
  return texs.every(([path]) => textures.has(texName(path))) && names.every((n) => loaded.has(n));
}

/** Les geometries i els materials d'un objecte (i dels seus fills) a `out`. */
function resources(root: THREE.Object3D, out: Set<object>) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) out.add(m.geometry);
    for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) out.add(x);
  });
}

/** El que comparteixen les còpies dels models carregats (es torna a fer si se n'ha carregat algun de nou). */
let shared: { n: number; set: Set<object> } | null = null;

/**
 * Allibera la memòria (de la GPU, sobretot) dels objectes que ja no es tornaran a fer servir: les naus i els objectes
 * d'una missió, en treure'ls de l'escena. Sense això, three.js es queda les geometries per sempre. Només allibera
 * geometries i materials que no comparteixin els models carregats ni res de `keep` (l'escena: el que encara s'hi veu).
 * Les textures no es toquen (són dels models o compartides).
 */
export function release(objs: (THREE.Object3D | null | undefined)[], keep: THREE.Object3D) {
  if (!shared || shared.n !== loaded.size) {
    shared = { n: loaded.size, set: new Set() };
    for (const src of loaded.values()) resources(src, shared.set);
  }
  const used = new Set<object>();
  resources(keep, used);
  const mine = new Set<object>();
  for (const o of objs) if (o) resources(o, mine);
  for (const x of mine) if (!shared.set.has(x) && !used.has(x)) (x as THREE.BufferGeometry | THREE.Material).dispose();
}

/**
 * Una còpia del model, o null si no s'ha carregat. Les còpies comparteixen materials; `recolor` en canvia uns quants
 * només per a aquesta còpia (p. ex. el corall de la Bessona pel color de cada pilot).
 */
/** Els materials repintats per `instance`: de quin surten i de quin color són (per fondre'ls: vegeu compacta.ts). */
export const tintOf = new WeakMap<THREE.Material, { src: THREE.Material; color: THREE.Color }>();

export function instance(name: ModelName, recolor: Record<string, THREE.ColorRepresentation> = {}): THREE.Object3D | null {
  const src = loaded.get(name);
  if (!src) return null;
  const obj = src.clone(true);
  const fresh = new Map<THREE.Material, THREE.Material>();
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.MeshStandardMaterial;
    // (`*`: tots els materials, enfosquits i tenyits d'aquest color: els bucs vells de la Fira)
    const all = recolor['*'];
    const c = recolor[m.name] ?? all;
    if (c === undefined) return;
    let copy = fresh.get(m) as THREE.MeshStandardMaterial | undefined;
    if (!copy) {
      copy = m.clone();
      if (recolor[m.name] === undefined) copy.color.multiply(new THREE.Color(c)).multiplyScalar(1.6);
      else copy.color.set(c);
      keepWeather(m, copy);
      tintOf.set(copy, { src: m, color: copy.color });
      fresh.set(m, copy);
    }
    mesh.material = copy;
  });
  return obj;
}

/** Les marques del model (objectes buits) que comencen per `prefix`, en ordre de nom. */
export function markers(obj: THREE.Object3D, prefix: string): THREE.Object3D[] {
  const out: THREE.Object3D[] = [];
  obj.traverse((o) => {
    if (o.name.startsWith(prefix) && !(o as THREE.Mesh).isMesh) out.push(o);
  });
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Els materials del model amb aquest nom (els que el joc toca: far_llum, far_bombetes...). */
export function materialsNamed(obj: THREE.Object3D, name: string): THREE.MeshStandardMaterial[] {
  const out = new Set<THREE.MeshStandardMaterial>();
  obj.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && m.name === name) out.add(m);
  });
  return [...out];
}

/** Una malla del model pel nom de l'objecte de Blender (p. ex. «roca3_gran» de roques.glb), o null. */
export function modelMesh(name: ModelName, object: string): THREE.Mesh | null {
  let out: THREE.Mesh | null = null;
  loaded.get(name)?.traverse((o) => {
    if (!out && (o as THREE.Mesh).isMesh && (o.name === object || o.parent?.name === object)) out = o as THREE.Mesh;
  });
  return out;
}
