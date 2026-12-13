/**
 * Les naus: els models (de Blender, o formes simples si no carreguen), el vol d'arcade en 3D lliure i els cervells
 * dels bots. Una persona i un bot piloten igual: omplen uns `Controls`. Per això un bot pot deixar la cadira a una
 * persona.
 *
 * A Vesper la Confraria no dispara: l'Iri i la Vet volen al teu costat (la Vet et recarrega l'escut) i tu fuges, t'amagues
 * i fas la feina. Les guardes de la Draga sí que disparen, però només si et veuen: les roques i les naus grosses
 * tapen, i si fa estona que no et veuen, et perden.
 */
import * as THREE from 'three';
import { flat, glowSprite } from './world';
import type { Far, Route } from './world';
import { instance, markers } from './models';
import { keepWeather } from './desgast';
import fleetJson from '../../game/fleet.json';

/** La peça que posa cada mòdul (les variants, la d'un altre: `look` a game/fleet.json). */
const LOOK = (fleetJson as { modules: Record<string, { look?: string }> }).modules;
import type { ModelName } from './models';

export interface Controls {
  /** -1..1: amunt és positiu (el morro puja). */
  pitch: number;
  /** -1..1: dreta és positiu. */
  yaw: number;
  /** -1..1: dreta és positiu. */
  roll: number;
  /** 0..1 */
  throttle: number;
  boost: boolean;
  fire: boolean;
  /** -1..1: els propulsors de costat (dreta, positiu). Només la jugadora (A D). */
  strafeX?: number;
  /** -1..1: els propulsors d'amunt i avall (amunt, positiu). Només la jugadora (R F). */
  strafeY?: number;
  /** Frena la deriva: els propulsors de costat s'encenen sols contra el que no va cap al morro (X, B, el centre de la creu). */
  steady?: boolean;
}

export const emptyControls = (): Controls => ({ pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, fire: false });

export interface Spec {
  maxSpeed: number;
  boostSpeed: number;
  accel: number;
  /** rad/s */
  turn: number;
  roll: number;
  shield: number;
  hull: number;
  regen: number;
  fireInterval: number;
  damage: number;
  radius: number;
  /** Error de punteria dels bots, en radians. */
  spread: number;
  /** Com de lluny veu una guarda (multiplica l'abast de la vista i de la llanterna); 1 si no hi és. */
  sight?: number;
  /** La velocitat del creuer d'aquesta nau (CRUISE si no hi és). */
  cruise?: number;
  /**
   * L'adherència (1/s): com de pressa la velocitat torna a seguir el morro després d'un gir. Alta, va on apuntes; baixa,
   * rellisca (derrapa). GRIP si no hi és (el de les naus de la Draga, que la IA té ajustades així).
   */
  grip?: number;
  /** Quanta adherència queda amb el turbo (0..1): a tota velocitat, els girs derrapen. 1 si no hi és. */
  boostGrip?: number;
}

/** L'adherència de sempre (el vol d'abans: la velocitat segueix el morro en un quart de segon). */
export const GRIP = 4;
/** Els propulsors de costat: la velocitat de costat que donen amb l'assistència (m/s)... */
const STRAFE_SPEED = 22;
/** ...i, sense, l'acceleració que donen (part de la del motor). */
const STRAFE_ACCEL = 0.8;
/** Frenant la deriva, quant més empenyen els propulsors de costat (sobre STRAFE_ACCEL). */
const STEADY_BOOST = 1.5;
/**
 * Sense assistència, un fregament mínim (1/s) a la deriva (el que no va cap al morro): s'apaga sola en uns 4-5 s si no
 * fas res. No és realista, però si et perds, la nau no se'n va per sempre.
 */
const FREE_DRAG = 0.6;
/** Quant triga l'assistència a agafar la nau quan s'engega volant (s): fins llavors, encara rellisca. */
const ASSIST_RAMP = 1.2;
/** Sense assistència, com de pressa es torna al sostre de velocitat (part de l'acceleració del motor). */
const FREE_CAP_BLEED = 0.15;
const RIGHT = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

export type Kind = 'player' | 'iri' | 'vet' | 'juana' | 'siphon' | 'guard' | 'cantimplora';
export type Team = 'junta' | 'draga';
/**
 * Les guardes de la Kessel (tasca 1023). La Sentinella és la normal; l'Escarabat, ràpid i fràgil, és el que t'encalça;
 * el Martell, el cap de patrulla, veu de més lluny i aguanta més; i l'Ariet, pesant i lent, aguanta molt i té els
 * canons forts: guarda la Draga i la drassana.
 */
export type GuardClass = 'sentry' | 'chaser' | 'leader' | 'ram';
export const GUARD_CLASSES: readonly GuardClass[] = ['sentry', 'chaser', 'leader', 'ram'];

/** Les condicions de la nau les posa la missió (`nau.nivell`): qui hi entra, hi entra igual. */
export function specFor(kind: Kind, level: number, guard: GuardClass = 'sentry'): Spec {
  const n = Math.max(1, level) - 1;
  switch (kind) {
    case 'player':
      return { maxSpeed: 95 + n * 6, boostSpeed: 200 + n * 8, accel: 75, turn: 1.9, roll: 2.8, shield: 100 + n * 15, hull: 100 + n * 10, regen: 16, fireInterval: 0.11, damage: 7 + n, radius: 3.2, spread: 0 };
    case 'iri':
      return { maxSpeed: 105, boostSpeed: 190, accel: 75, turn: 1.7, roll: 2.4, shield: 120, hull: 100, regen: 14, fireInterval: 0.18, damage: 4, radius: 3.2, spread: 0.03 };
    case 'cantimplora':
      // La nau cisterna: lenta i pesada, sense armes. (A la missió 1 la pilota l'Iri, de guia.)
      return { maxSpeed: 78, boostSpeed: 110, accel: 30, turn: 0.85, roll: 0.9, shield: 300, hull: 400, regen: 10, fireInterval: 99, damage: 0, radius: 16, spread: 0 };
    case 'juana':
      // La Juana vola amb una Bessona de la Confraria, sense armes: ve a mesurar.
      return { maxSpeed: 92, boostSpeed: 170, accel: 70, turn: 1.6, roll: 2.2, shield: 200, hull: 120, regen: 18, fireInterval: 99, damage: 0, radius: 3.2, spread: 0 };
    case 'vet':
      return { maxSpeed: 100, boostSpeed: 180, accel: 70, turn: 1.6, roll: 2.2, shield: 160, hull: 100, regen: 18, fireInterval: 0.22, damage: 3, radius: 3.2, spread: 0.04 };
    case 'siphon':
      return { maxSpeed: 55, boostSpeed: 55, accel: 25, turn: 0.7, roll: 0.6, shield: 60, hull: 150, regen: 3, fireInterval: 99, damage: 0, radius: 12, spread: 0 };
    case 'guard': {
      // Una mica més lenta que la jugadora: amb el turbo te n'escapes (si no et deixes encalçar).
      const base: Spec = { maxSpeed: 92, boostSpeed: 150, accel: 85, turn: 1.6, roll: 2.2, shield: 0, hull: 42, regen: 0, fireInterval: 0.4, damage: 4, radius: 3.4, spread: 0.045 };
      // (l'Escarabat t'atrapa si no fas servir el turbo, però amb el turbo encara te n'escapes)
      if (guard === 'chaser') return { ...base, maxSpeed: 102, boostSpeed: 175, accel: 105, turn: 1.95, roll: 2.6, hull: 28, fireInterval: 0.3, damage: 3 };
      if (guard === 'leader') return { ...base, maxSpeed: 88, hull: 70, radius: 4, sight: 1.35 };
      if (guard === 'ram') return { ...base, maxSpeed: 70, boostSpeed: 105, accel: 50, turn: 1.05, roll: 1.2, hull: 130, fireInterval: 0.7, damage: 9, radius: 5, spread: 0.03 };
      return base;
    }
  }
}

export interface Model {
  group: THREE.Group;
  engines: THREE.Sprite[];
  beam?: THREE.Mesh;
  /** On surten els trets (si no n'hi ha, es calcula). */
  muzzles?: THREE.Object3D[];
  /** D'on surt el raig de la xucladora. */
  mouth?: THREE.Object3D;
  /** On té els ulls la pilot (les vistes de dins). */
  seat?: THREE.Object3D;
}

/**
 * On té els ulls la pilot, darrere del vidre del davant, en les mides del model (x, amunt, i endavant en negatiu). Només
 * les naus que no porten la marca `cabina` feta des de Blender (vegeu `shipModel`).
 */
const SEATS: Partial<Record<ModelName, [number, number, number]>> = {
  swift: [0, 0.6, -3.4],
  seed: [0, 0.28, -2],
  owl: [0, 1.1, -2.7],
  wasp: [0, 1.45, -0.1],
  stork: [0, 1.25, -5.6],
  mule: [0, 0.72, -7.3],
  beetle: [0, 2.32, -4.3],
  guardLeader: [0, 0.6, -3.2],
  tortoise: [0, 1, -14.4],
  cantimplora: [0, 3.1, -15.8],
  rorqual: [0, 2.95, -8.3],
  tresorer: [0, 15.4, -22],
};

/** Color de corall de la Bessona per a cada pilot. */
const PILOT_COLOR: Partial<Record<Kind, string>> = { player: '#ff8e6e', iri: '#7ef0d0', vet: '#a99cff', juana: '#ffd166' };

/** El model de Blender, amb una flama a cada marca `exit`. Null si no s'ha carregat. */
function modelBlender(name: ModelName, scale: number, flame: string, flameSize: number, recolor: Record<string, string> = {}): Model | null {
  const obj = instance(name, recolor);
  if (!obj) return null;
  const g = new THREE.Group();
  obj.scale.setScalar(scale);
  g.add(obj);
  const engines = markers(obj, 'sortida').map((m) => {
    const e = glowSprite(flame, flameSize);
    // La flama no s'ha d'encongir amb l'escala del model.
    e.userData.k = 1 / scale;
    e.scale.multiplyScalar(e.userData.k);
    m.add(e);
    return e;
  });
  return { group: g, engines, muzzles: markers(obj, 'cano'), mouth: markers(obj, 'boca')[0] };
}

/**
 * El model d'una nau de la flota (la jugadora): el de Blender de la classe, amb el corall del seu color, i una peça per
 * cada mòdul que porta (vegeu `decorateModules`).
 */
export function shipModel(model: ModelName, scale: number, flame: number, modules: string[] = [], patches: number[] = [], paint?: string, paintMat = 'coral'): Model {
  // (les de la Kessel, sense pintura, es queden granat: només es pinten si n'has triat una)
  const recolor = paint || paintMat === 'coral' ? { [paintMat]: paint ?? PILOT_COLOR.player! } : {};
  const m = modelBlender(model, scale, '#ffb27a', flame, recolor) ?? hunterModel('#d9d3ee', paint ?? PILOT_COLOR.player!);
  // (moltes naus tenen una peça que també es diu `cabina`, al centre del model: la marca és l'objecte buit, i `markers` només torna aquests)
  const seat = SEATS[model];
  m.seat = markers(m.group, 'cabina')[0];
  if (!m.seat && seat && m.group.children[0]) {
    m.seat = new THREE.Object3D();
    m.seat.position.set(...seat);
    m.group.children[0].add(m.seat);
  }
  decorateModules(m, modules);
  decoratePatches(m, patches);
  return m;
}

/**
 * Una nau avariada (el Trencalòs, tasca 953): sense les plaques del cos (`placa*`) ni el vidre de la cabina (`vidre*`),
 * els motors apagats, i tot més fosc i socarrimat.
 */
export function wreckLook(m: Model) {
  for (const e of m.engines) e.visible = false;
  const done = new Map<THREE.Material, THREE.Material>();
  m.group.traverse((o) => {
    if (o.name.startsWith('placa') || o.name.startsWith('vidre')) o.visible = false;
    const mesh = o as THREE.Mesh;
    const mm = mesh.material as THREE.MeshStandardMaterial | undefined;
    if (!mesh.isMesh || !mm?.color) return;
    let x = done.get(mm);
    if (!x) {
      const n = mm.clone();
      n.color.multiplyScalar(0.55);
      n.roughness = Math.min(1, n.roughness + 0.3);
      if (n.emissive) n.emissiveIntensity *= 0.15;
      keepWeather(mm, n);
      done.set(mm, (x = n));
    }
    mesh.material = x;
  });
}

/** Una nau de la flota avariada, per remolcar (el Trencalòs, les naus amagades pel món: tasques 953 i 1113). */
export function wreckModel(cls: string): THREE.Group {
  const c = (fleetJson as { ships: Record<string, { model: ModelName; scale: number; flame: number }> }).ships[cls];
  const g = new THREE.Group();
  if (!c) return g;
  const m = modelBlender(c.model, c.scale, '#ffb27a', c.flame);
  if (!m) return g;
  wreckLook(m);
  g.add(m.group);
  return g;
}

/** La càrrega que es veu (els contenidors de la Mula, les peces `cont*` del model): només quan en porta (tasca 1106). */
export function showCargo(obj: THREE.Object3D, on: boolean) {
  obj.traverse((o) => {
    if (o.name.startsWith('cont')) o.visible = on;
  });
}

/** Els colors dels pedaços de la Vet: xapes que no fan joc amb res (com els de la Cantimplora). */
const PATCH_COLORS = ['#8a8f96', '#a0623a', '#5f7a6a', '#c9a06a', '#6a6890', '#9a4a3a'];

/**
 * Els pedaços de la Vet: per a cada llavor, una xapa petita (d'un color que no toca) clavada al buc, amb quatre
 * reblons. On va: es tira un raig des de fora (en una direcció que surt de la llavor) cap al centre de la nau, i la
 * xapa es posa on toca, de cara a fora. Sempre al mateix lloc per a la mateixa llavor.
 */
export function decoratePatches(m: Model, patches: number[]) {
  if (!patches.length) return;
  const g = m.group;
  g.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  const bb = new THREE.Box3();
  g.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.material as THREE.Material & { name?: string }).name === 'flama') return;
    if (mesh instanceof THREE.Sprite) return;
    meshes.push(mesh);
    bb.expandByObject(mesh);
  });
  if (bb.isEmpty()) return;
  const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const u = Math.min(sz.x, sz.z) / 10;
  const rc = new THREE.Raycaster();
  const rivet = flat('#2a2630');
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  for (const seed of patches) {
    let x = seed >>> 0;
    const rnd = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let test = 0; test < 6; test++) {
      // (sobretot per dalt i pels costats, que és on es veu)
      const dir = new THREE.Vector3(rnd() * 2 - 1, 0.2 + rnd() * 0.9, rnd() * 2 - 1).normalize();
      const from = c.clone().addScaledVector(dir, Math.max(sz.x, sz.y, sz.z) * 2).applyMatrix4(g.matrixWorld);
      const cap = c.clone().add(new THREE.Vector3((rnd() - 0.5) * sz.x * 0.5, 0, (rnd() - 0.5) * sz.z * 0.6)).applyMatrix4(g.matrixWorld);
      rc.set(from, cap.sub(from).normalize());
      const hit = rc.intersectObjects(meshes, false)[0];
      if (!hit?.face) continue;
      const p = hit.point.clone().applyMatrix4(inv);
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv).normalize();
      const w = u * (0.9 + rnd() * 0.9), h = u * (0.6 + rnd() * 0.7);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(w, h, u * 0.06), flat(PATCH_COLORS[Math.floor(rnd() * PATCH_COLORS.length)]!));
      sheet.position.copy(p).addScaledVector(n, u * 0.04);
      sheet.lookAt(sheet.position.clone().add(n));
      sheet.rotateZ(rnd() * Math.PI);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const r = new THREE.Mesh(new THREE.SphereGeometry(u * 0.07, 5, 4), rivet);
        r.position.set(sx * (w / 2 - u * 0.12), sy * (h / 2 - u * 0.12), u * 0.04);
        sheet.add(r);
      }
      g.add(sheet);
      break;
    }
  }
}

/**
 * Els mòduls es veuen: cada un posa una peça a la nau, a un lloc que es calcula amb la mida del model (així serveix
 * per a totes): el motor afinat, uns anells a les toveres; el turbo net, la flama verda; les aletes fines, dues
 * aletes a les puntes; l'escut reflector, una antena parabòlica al llom; l'escut ràpid, dos condensadors; el buc
 * doble, una placa a la panxa; la pintura mat, la nau fosca; el cable fort, un torn a la cua; la bodega de més, un
 * contenidor a sota; els canons dobles, dos canons més.
 */
export function decorateModules(m: Model, modules: string[]) {
  if (!modules.length) return;
  const g = m.group;
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) bb.expandByObject(o);
  });
  if (bb.isEmpty()) return;
  const sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const u = Math.min(sz.x, sz.z) / 10;
  const steel = flat('#9a93bf'), dark = flat('#2e2850'), mint = flat('#7ef0d0', '#7ef0d0', 1.2), coral = flat(PILOT_COLOR.player!);
  const set = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, 0, rz);
    g.add(o);
    return o;
  };
  for (const id of modules) {
    const mod = LOOK[id]?.look ?? id;
    if (mod === 'tuned-engine')
      for (const e of m.engines) {
        const p = g.worldToLocal(e.getWorldPosition(new THREE.Vector3()));
        set(new THREE.TorusGeometry(u * 0.55, u * 0.12, 6, 14), mint, p.x, p.y, p.z - u * 0.6);
      }
    if (mod === 'clean-turbo') for (const e of m.engines) (e.material as THREE.SpriteMaterial).color.set('#9ff7e0');
    if (mod === 'fine-fins')
      for (const s of [-1, 1]) set(new THREE.BoxGeometry(u * 0.15, u * 1.3, u * 1.6), coral, c.x + s * (sz.x / 2 - u * 0.1), c.y + u * 0.6, c.z + sz.z * 0.2);
    if (mod === 'reflector-shield') {
      set(new THREE.CylinderGeometry(u * 0.9, u * 0.3, u * 0.35, 12), steel, c.x, bb.max.y + u * 0.35, c.z + sz.z * 0.1, -0.5);
      set(new THREE.SphereGeometry(u * 0.18, 8, 6), mint, c.x, bb.max.y + u * 0.6, c.z + sz.z * 0.1 - u * 0.2);
    }
    if (mod === 'fast-shield')
      for (const s of [-1, 1]) {
        set(new THREE.CylinderGeometry(u * 0.3, u * 0.3, sz.z * 0.28, 8), dark, c.x + s * u * 1.1, bb.max.y - u * 0.1, c.z + sz.z * 0.15, Math.PI / 2);
        set(new THREE.TorusGeometry(u * 0.33, u * 0.06, 4, 10), mint, c.x + s * u * 1.1, bb.max.y - u * 0.1, c.z + sz.z * 0.15);
      }
    if (mod === 'double-hull') set(new THREE.BoxGeometry(sz.x * 0.3, u * 0.35, sz.z * 0.5), dark, c.x, bb.min.y + u * 0.1, c.z);
    if (mod === 'matte-paint') {
      const mat = new Map<THREE.Material, THREE.Material>();
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        const mm = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (!mesh.isMesh || !mm || mm.name !== 'casc') return;
        let x = mat.get(mm);
        if (!x) {
          const n = mm.clone();
          n.color.set('#4a4166');
          n.roughness = 1;
          keepWeather(mm, n);
          mat.set(mm, (x = n));
        }
        mesh.material = x;
      });
    }
    if (mod === 'long-cable') {
      set(new THREE.CylinderGeometry(u * 0.5, u * 0.5, u * 1.4, 10), dark, c.x, bb.min.y + u * 0.3, bb.max.z - u * 0.9, 0, Math.PI / 2);
      set(new THREE.TorusGeometry(u * 0.3, u * 0.08, 4, 8), steel, c.x, bb.min.y + u * 0.1, bb.max.z - u * 0.1, Math.PI / 2);
    }
    if (mod === 'extra-hold') set(new THREE.BoxGeometry(u * 1.6, u * 1.1, sz.z * 0.32), flat('#c9a06a'), c.x, bb.min.y - u * 0.4, c.z + sz.z * 0.05);
    if (mod === 'double-cannons')
      for (const s of [-1, 1]) {
        const can = set(new THREE.CylinderGeometry(u * 0.13, u * 0.13, sz.z * 0.38, 6), steel, c.x + s * u * 0.9, bb.min.y + u * 0.2, bb.min.z + sz.z * 0.3, Math.PI / 2);
        const mk = new THREE.Object3D();
        mk.position.set(0, sz.z * 0.19, 0);
        can.add(mk);
        m.muzzles = [...(m.muzzles ?? []), mk];
      }
  }
}

/** El model de cada guarda: el nom, l'escala, i la mida de la flama. */
const GUARD_MODEL: Record<GuardClass, [ModelName, number, number]> = {
  sentry: ['guard', 1.25, 2.0],
  chaser: ['guardChaser', 1, 2.4],
  leader: ['guardLeader', 1.1, 2.4],
  ram: ['guardRam', 1.4, 3.2],
};

function modelFor(kind: Kind, guard: GuardClass = 'sentry'): Model {
  if (kind === 'siphon') {
    const m = modelBlender('siphon', 1, '#ff6a4a', 6);
    if (!m) return siphonModel();
    m.beam = beamMesh();
    return m;
  }
  // (la flama de la Cantimplora, petita i taronja: de popa, dues de grosses i blanques semblaven dos ulls)
  if (kind === 'cantimplora') return modelBlender('cantimplora', 1, '#ff8a4a', 4.2) ?? siphonModel();
  if (kind === 'guard') {
    const [name, scale, flame] = GUARD_MODEL[guard];
    return modelBlender(name, scale, '#ff6a4a', flame) ?? guardModel();
  }
  const fallback = ['#d9d3ee', PILOT_COLOR[kind] ?? '#ff9e7a'];
  return modelBlender('gull', 0.8, '#ffb27a', 2.4, { coral: PILOT_COLOR[kind]! }) ?? hunterModel(fallback[0]!, fallback[1]!);
}

function beamMesh(): THREE.Mesh {
  const beamGeo = new THREE.CylinderGeometry(1.2, 4, 1, 8, 1, true);
  beamGeo.translate(0, 0.5, 0);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: '#ff7a6b', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.visible = false;
  return beam;
}

function hunterModel(main: string, accent: string): Model {
  const g = new THREE.Group();
  const m = flat(main);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 6, 8), m);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.6, 8), m);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -4.3;
  g.add(nose);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1.8), flat('#1a3b40', accent, 0.7));
  glass.position.set(0, 0.85, -1.4);
  g.add(glass);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.22, 2), m);
  wing.position.set(0, -0.1, 1);
  g.add(wing);
  for (const sx of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 2.4), flat(accent, accent, 0.35));
    tip.position.set(sx * 3.7, 0, 1);
    g.add(tip);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.5, 1.6), flat(accent, accent, 0.2));
  fin.position.set(0, 1, 2.3);
  g.add(fin);
  const engines: THREE.Sprite[] = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 8), flat('#4b4370'));
    e.rotation.x = Math.PI / 2;
    e.position.set(sx * 1.3, -0.2, 2.7);
    g.add(e);
    const glow = glowSprite('#ffb27a', 2.4);
    glow.position.set(sx * 1.3, -0.2, 4.1);
    g.add(glow);
    engines.push(glow);
  }
  return { group: g, engines };
}

function siphonModel(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), flat('#5a1a24', '#3a0a10', 0.5));
  body.scale.set(5.5, 3.6, 12);
  g.add(body);
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.9, 6, 12), flat('#e0564a', '#e0564a', 0.8));
  mouth.position.z = -11;
  g.add(mouth);
  for (const sx of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 14, 6), flat('#8a3040'));
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx * 4.6, -0.5, 0);
    g.add(pipe);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(2.1, 8, 6), flat('#8a82b4'));
    tank.position.set(sx * 3.4, 2.4, 6);
    g.add(tank);
  }
  const eye = glowSprite('#ff5a4a', 5);
  eye.position.set(0, 1.4, -8);
  g.add(eye);
  const engines = [glowSprite('#ff6a4a', 6)];
  engines[0]!.position.z = 12.5;
  g.add(engines[0]!);
  return { group: g, engines, beam: beamMesh() };
}

function guardModel(): Model {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(1.3, 7, 5), flat('#3a1424', '#5a0a14', 0.4));
  body.rotation.x = -Math.PI / 2;
  g.add(body);
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 1.6), flat('#7a1f2a'));
    wing.position.set(sx * 2.4, 0, 1.6);
    wing.rotation.y = sx * 0.5;
    g.add(wing);
  }
  const eye = glowSprite('#ff5a4a', 2.6);
  eye.position.set(0, 0.6, -1.5);
  g.add(eye);
  const e = glowSprite('#ff6a4a', 2.6);
  e.position.z = 3.6;
  g.add(e);
  return { group: g, engines: [e] };
}

export interface Brain {
  think(ship: Ship, dt: number, ctx: BrainCtx): void;
}

export interface BrainCtx {
  now: number;
  ships: Ship[];
  player: Ship;
  far: Far;
  /** Si des d'un punt se'n veu un altre (cap roca ni nau grossa entremig). */
  sees(a: THREE.Vector3, b: THREE.Vector3): boolean;
  /** Una guarda veu la jugadora. */
  view(guard: Ship): void;
  /** Una guarda de patrulla ha vist la jugadora: dona l'alarma. */
  alarm(guard: Ship): void;
  /** Com d'amagada és la jugadora entre roques (0: a camp obert; 1: al mig d'un grup de roques grosses). */
  cover: number;
}

/** Al mig d'un grup de roques (`cover` 1), les guardes que cacen et veuen un 55% menys lluny, i les patrulles un 40%. */
const COVER_HUNT = 0.55;
const COVER_PATROL = 0.4;

const FWD = new THREE.Vector3(0, 0, -1);

export class Ship {
  readonly obj: THREE.Group;
  readonly vel = new THREE.Vector3();
  readonly controls = emptyControls();
  spec: Spec;
  engines: THREE.Sprite[];
  readonly beam?: THREE.Mesh;
  muzzles: THREE.Object3D[];
  readonly mouth?: THREE.Object3D;
  speed = 0;
  shield: number;
  hull: number;
  alive = true;
  boostEnergy = 1;
  /** El turbo s'ha buidat amb el botó premut: no torna fins que es deixa anar (si no, va a sotracs). */
  private boostSpent = false;
  boosting = false;
  lastHit = -99;
  fireCd = 0;
  gun = 1;
  brain?: Brain;
  /** De quina fase de la missió és (per saber quan s'ha acabat una onada). */
  tag = 0;
  draining = false;
  /** On xucla (si no és el far). */
  drainTarget?: THREE.Vector3;
  /** Les naus de la Draga que només vigilen: no disparen, i no se'ls apunta ni dispara. */
  passive = false;
  /** Aterrada en una plataforma: els motors al ralentí (la flama petita). */
  idle = false;
  /** Un fre a la velocitat màxima (0..1): p. ex. quan remolca. */
  limit = 1;
  /** El sostre (m/s) que hi posa el raig d'una plataforma quan ja hi ets a dins (vegeu `Game.updateApproach`). */
  beamCap = Infinity;
  /** La part de la velocitat del creuer (amb una càrrega al cable, menys: vegeu `updateTow`). */
  cruiseFactor = 1;
  /**
   * La massa, relativa a la nau buida (1): l'aigua del dipòsit, la càrrega i el remolc la pugen. Amb més massa, la nau
   * accelera i frena més a poc a poc, gira una mica menys i rellisca més. Només la de la jugadora (vegeu `Game.flightStep`).
   */
  mass = 1;
  /**
   * L'assistència de vol (vegeu vol-mode.ts): amb, la velocitat segueix el morro; sense, la nau conserva l'impuls i el
   * motor només empeny. En creuer sempre n'hi ha. Les naus de la Draga sempre en tenen.
   */
  assist = true;
  /** 0..1: com d'engegada està l'assistència (puja a poc a poc quan s'engega volant). */
  private assistOn = 1;
  private wasFree = false;
  /** La velocitat que va deixar l'últim pas sense assistència: si algú l'ha canviada des de fora, mana la nova. */
  private freeSpeed = 0;
  /** El creuer: per viatjar lluny, molt de pressa i girant poc. */
  cruising = false;
  /** On té els ulls la pilot (només la nau de la jugadora). */
  seat?: THREE.Object3D;
  /** Una xucladora tapada (missió del far): ja no xucla, i se'n va. */
  capped = false;
  /** Una guarda de patrulla, amb la llanterna (el con de la vista). */
  lantern?: THREE.Mesh;
  /** 0..1: com costa de veure (la jugadora amb el Mussol, la pintura mat). */
  stealth = 0;
  /** Fins quan té els motors apagats (el fibló de la Vespa): va a la deriva, no veu ni dispara. */
  stunned = 0;
  private pr = 0;
  private yr = 0;
  private rr = 0;

  constructor(readonly name: string, readonly kind: Kind, readonly equip: Team, level: number, readonly guard: GuardClass = 'sentry') {
    this.spec = specFor(kind, level, guard);
    const model = modelFor(kind, guard);
    this.obj = model.group;
    this.engines = model.engines;
    this.beam = model.beam;
    this.muzzles = model.muzzles ?? [];
    this.mouth = model.mouth;
    this.shield = this.spec.shield;
    this.hull = this.spec.hull;
  }

  get pos(): THREE.Vector3 {
    return this.obj.position;
  }

  /** Canvia de nau (la jugadora, a l'hangar): un altre model i unes altres xifres. Torna sencera. */
  equipModules(model: Model, spec: Spec) {
    this.obj.clear();
    for (const c of [...model.group.children]) this.obj.add(c);
    this.engines = model.engines;
    this.muzzles = model.muzzles ?? [];
    this.seat = model.seat;
    this.spec = spec;
    this.shield = spec.shield;
    this.hull = spec.hull;
    this.obj.updateMatrixWorld(true);
  }

  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(FWD).applyQuaternion(this.obj.quaternion);
  }

  /** Posa la nau en un lloc, mirant cap a un punt. */
  place(pos: THREE.Vector3, lookAt: THREE.Vector3) {
    this.obj.position.copy(pos);
    this.obj.lookAt(lookAt);
    this.obj.rotateY(Math.PI);
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.obj.updateMatrixWorld();
  }

  revive() {
    this.alive = true;
    this.shield = this.spec.shield;
    this.hull = this.spec.hull;
    this.boostEnergy = 1;
    this.obj.visible = true;
  }

  update(dt: number, now: number) {
    const c = this.controls, s = this.spec, m = this.mass;
    const k = 1 - Math.exp(-dt * 6);
    // (la massa pesa menys al gir que a l'acceleració: una nau carregada ha de continuar sent pilotable)
    const turn = (s.turn * (this.cruising ? 0.4 : 1)) / Math.sqrt(m);
    this.pr += (c.pitch * turn - this.pr) * k;
    this.yr += (c.yaw * turn - this.yr) * k;
    this.rr += ((c.roll * s.roll) / Math.sqrt(m) - this.rr) * k;
    this.obj.rotateX(this.pr * dt);
    this.obj.rotateY(-this.yr * dt);
    this.obj.rotateZ(-this.rr * dt);

    let target = Math.min(c.throttle * s.maxSpeed * this.limit, this.beamCap);
    if (!c.boost) this.boostSpent = false;
    else if (this.boostEnergy <= 0.02) this.boostSpent = true;
    this.boosting = c.boost && !this.boostSpent && !this.cruising;
    if (this.cruising) {
      target = (s.cruise ?? CRUISE) * this.cruiseFactor;
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.14);
    } else if (this.boosting) {
      target = s.boostSpeed * this.limit;
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.3);
    } else {
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.14);
    }
    const fwd = this.forward();
    const free = !this.assist && !this.cruising;
    if (free !== this.wasFree) {
      this.wasFree = free;
      // (en engegar l'assistència, el motor parteix del que ja anava cap endavant, i la deriva es corregeix a poc a poc)
      if (!free) {
        this.speed = Math.max(0, this.vel.dot(fwd));
        this.assistOn = 0;
      } else this.freeSpeed = this.speed;
    }
    const accel = (this.cruising ? 240 : s.accel * (this.boosting ? 2 : 1)) / m;
    // (en sortir del creuer es frena de pressa, perquè no s'entri a les roques a 700)
    const brake = this.speed > s.boostSpeed ? 420 : (s.accel * 1.6) / m;
    const sx = c.strafeX ?? 0, sy = c.strafeY ?? 0;
    if (free) {
      // Sense assistència: el motor només fa la part de la velocitat que va cap al morro; la resta (la deriva) es queda
      // com és, i només la canvien els propulsors de costat.
      if (Math.abs(this.speed - this.freeSpeed) > 1e-3 && Math.abs(this.vel.length() - this.speed) > 1e-3) this.vel.copy(fwd).multiplyScalar(this.speed);
      const along = this.vel.dot(fwd), v0 = this.vel.length();
      const cap = (this.boosting ? s.boostSpeed : s.maxSpeed) * this.limit;
      // (el motor no et fa passar del sostre: la deriva es menja part de la velocitat cap endavant, no s'hi suma)
      const room = Math.sqrt(Math.max(0, Math.max(cap, v0) ** 2 - (v0 * v0 - along * along)));
      this.vel.addScaledVector(fwd, THREE.MathUtils.clamp(Math.min(target, room) - along, -brake * dt, accel * dt));
      const a = ((s.accel * STRAFE_ACCEL) / m) * dt;
      {
        const lat = this.vel.clone().addScaledVector(fwd, -this.vel.dot(fwd));
        this.vel.addScaledVector(lat, -(1 - Math.exp(-dt * FREE_DRAG)));
      }
      if (c.steady) {
        // (el que no va cap al morro, la deriva, es frena amb els propulsors: no de cop, al ritme que donen)
        const lat = this.vel.clone().addScaledVector(fwd, -this.vel.dot(fwd)), l = lat.length();
        if (l > 1e-3) this.vel.addScaledVector(lat, -Math.min(l, a * STEADY_BOOST) / l);
      }
      if (sx) this.vel.addScaledVector(RIGHT.clone().applyQuaternion(this.obj.quaternion), sx * a);
      if (sy) this.vel.addScaledVector(UP.clone().applyQuaternion(this.obj.quaternion), sy * a);
      // (un sostre, com a Vendetta: el del turbo, o el de la velocitat màxima, on es torna a poc a poc: prou lent perquè
      // la deriva d'un gir es mantingui, i l'hagis de corregir tu)
      const v = this.vel.length();
      if (v > cap) this.vel.multiplyScalar(Math.max(cap, v - (this.speed > s.boostSpeed ? 420 : (s.accel * FREE_CAP_BLEED) / m) * dt) / v);
      this.speed = this.freeSpeed = this.vel.length();
    } else {
      this.speed += THREE.MathUtils.clamp(target - this.speed, -brake * dt, accel * dt);
      // Vol d'arcade amb pes: la velocitat segueix el morro amb l'adherència (més lliscament amb càrrega i amb el turbo).
      this.assistOn = Math.min(1, this.assistOn + dt / ASSIST_RAMP);
      const grip = (((s.grip ?? GRIP) * (this.boosting ? s.boostGrip ?? 1 : 1)) / m) * Math.max(0.05, this.assistOn ** 2);
      const f = fwd.multiplyScalar(this.speed);
      // (els propulsors de costat, amb el mateix fre que el motor: arribant a una plataforma, el raig baixa el sostre a
      // pocs m/s, i lliscar-hi de costat a 22 feia anar l'aterratge a batzegades)
      const side = Math.min(STRAFE_SPEED, s.maxSpeed * this.limit * 0.5, this.beamCap * 0.5);
      if (sx) f.addScaledVector(RIGHT.clone().applyQuaternion(this.obj.quaternion), sx * side);
      if (sy) f.addScaledVector(UP.clone().applyQuaternion(this.obj.quaternion), sy * side);
      this.vel.lerp(f, 1 - Math.exp(-dt * grip));
    }
    this.obj.position.addScaledVector(this.vel, dt);
    this.obj.updateMatrixWorld();

    if (now - this.lastHit > 3 && this.shield < s.shield) this.shield = Math.min(s.shield, this.shield + s.regen * dt);
    this.fireCd -= dt;
    const glow = 1.2 + (this.speed / s.maxSpeed) * 1.6 + (this.boosting ? 1.8 : 0);
    // (la de la jugadora, més petita: la càmera la té just al darrere, i el resplendor tapava el que tenia al davant)
    const base = this.kind === 'siphon' || this.kind === 'cantimplora' ? 4 : this.kind === 'guard' ? 1.4 : this.kind === 'player' ? 1 : 1.5;
    const off = this.stunned > now ? 0.15 : this.idle ? 0.3 : 1;
    for (const e of this.engines) e.scale.setScalar(base * glow * off * ((e.userData.k as number | undefined) ?? 1));
  }

  hit(dmg: number, now: number) {
    this.lastHit = now;
    if (this.shield > 0) {
      this.shield -= dmg;
      if (this.shield < 0) {
        this.hull += this.shield;
        this.shield = 0;
      }
    } else this.hull -= dmg;
    if (this.hull <= 0) {
      this.hull = 0;
      this.alive = false;
    }
  }
}

/** La velocitat del creuer. */
export const CRUISE = 700;

export function makeShip(name: string, kind: Kind, equip: Team, level: number, guard?: GuardClass): Ship {
  return new Ship(name, kind, equip, level, guard);
}

// ─── Pilotar cap a un punt ──────────────────────────────────────────────────

const tmpV = new THREE.Vector3();
/** Omple pitch, yaw i roll per girar cap a `target`. Torna l'angle (rad) entre el morro i el punt. */
export function steer(ship: Ship, target: THREE.Vector3, gain = 3): number {
  const local = ship.obj.worldToLocal(tmpV.copy(target)).normalize();
  let yaw = local.x * gain, pitch = local.y * gain;
  if (local.z > 0) {
    yaw = local.x >= 0 ? 1 : -1;
    pitch = local.y * 0.5;
  }
  ship.controls.yaw = THREE.MathUtils.clamp(yaw, -1, 1);
  ship.controls.pitch = THREE.MathUtils.clamp(pitch, -1, 1);
  ship.controls.roll = THREE.MathUtils.clamp(local.x * 1.4, -1, 1) * 0.5;
  return Math.acos(THREE.MathUtils.clamp(-local.z, -1, 1));
}

export const BOLT_SPEED = 560;

/** On cal apuntar per encertar una nau que es mou. */
export function leadPoint(from: THREE.Vector3, target: Ship, out = new THREE.Vector3()): THREE.Vector3 {
  const t = from.distanceTo(target.pos) / BOLT_SPEED;
  return out.copy(target.pos).addScaledVector(target.vel, t);
}

/**
 * Una nau que fa una ruta sola (`Phase.movers`): la Mula que escortes, el rival d'una carrera. Va de punt en punt amb el
 * gas que se li diu, i al final s'atura (`arrived`).
 */
export class MoverBrain implements Brain {
  private next = 0;
  arrived = false;

  constructor(private readonly points: THREE.Vector3[], private readonly throttle: number) {}

  /** Per on va (0–1). */
  get progress() {
    return this.points.length ? this.next / this.points.length : 1;
  }

  think(ship: Ship) {
    const c = ship.controls;
    c.fire = false;
    c.boost = false;
    while (this.next < this.points.length && ship.pos.distanceTo(this.points[this.next]!) < 26) this.next++;
    const target = this.points[this.next];
    if (!target) {
      this.arrived = true;
      c.throttle = 0;
      c.pitch = c.yaw = c.roll = 0;
      return;
    }
    steer(ship, target, 2.2);
    c.throttle = this.throttle;
  }
}

/** L'Iri i la Vet: volen en formació amb la jugadora (no disparen). */
export class EscortBrain implements Brain {
  /** Una guarda que ha disparat a la jugadora: hi va (l'Iri, a picar-la). Mentrestant, no fa d'escorta. */
  target: Ship | null = null;

  constructor(private readonly slot: THREE.Vector3) {}

  think(ship: Ship, _dt: number, ctx: BrainCtx) {
    const c = ship.controls, p = ctx.player;
    c.fire = false;
    if (this.target && p.alive) {
      ship.cruising = false;
      steer(ship, this.target.pos);
      const d = ship.pos.distanceTo(this.target.pos);
      c.throttle = d > 60 ? 1 : 0.6;
      c.boost = d > 200;
      return;
    }
    ship.cruising = p.cruising && p.alive;
    if (!p.alive) {
      steer(ship, ctx.far.ringPos.clone().add(new THREE.Vector3(80, 40, 80)));
      c.throttle = 0.4;
      c.boost = false;
      return;
    }
    const slot = this.slot.clone().applyQuaternion(p.obj.quaternion).add(p.pos);
    steer(ship, slot.clone().addScaledVector(p.forward(), 30));
    const d = ship.pos.distanceTo(slot);
    c.throttle = THREE.MathUtils.clamp(p.speed / ship.spec.maxSpeed + (d - 10) / 120, 0.1, 1);
    c.boost = d > 250 && !ship.cruising;
    // Si s'ha quedat molt enrere (després d'un creuer), salta al seu lloc: no es pot perdre pel sistema.
    if (d > 1500) ship.place(slot, slot.clone().add(p.forward().multiplyScalar(100)));
  }
}

/**
 * Una guarda de la Draga que caça: si veu la jugadora, la persegueix i li dispara. Si la perd de vista (roques, la
 * Draga), va on la va veure per últim cop i la busca una estona; si no la troba, ho deixa (i, si era de patrulla,
 * torna a la patrulla).
 */
export class HunterBrain implements Brain {
  wantsFire = false;
  aim = new THREE.Vector3();
  private seenAt = -99;
  private readonly last = new THREE.Vector3();
  private look = 0;
  private sees = false;
  /** Quan s'ha rendit (ja no la busca). */
  lost = false;
  /** Segons que porta a prop de la jugadora sense poder-la apuntar (girant en cercle, l'una darrere l'altra). */
  private noShot = 0;
  /** Fins quan s'allunya per tornar d'esquena: trenca el cercle (i, mentrestant, la jugadora la pot perseguir). */
  private extendUntil = -99;

  constructor(private readonly onLost?: (ship: Ship) => void, seen?: THREE.Vector3, now = 0) {
    if (seen) {
      this.last.copy(seen);
      this.seenAt = now;
    }
  }

  get seeing() {
    return this.sees;
  }

  think(ship: Ship, dt: number, ctx: BrainCtx) {
    const c = ship.controls, p = ctx.player;
    this.wantsFire = false;
    c.boost = false;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.2;
      const d = ship.pos.distanceTo(p.pos);
      const recent = ctx.now - this.seenAt < 1.5;
      // De prop i encara amb la pista (només un moment), la veu en qualsevol direcció; si l'ha perduda, només pel
      // davant: un gir brusc o una roca la despisten.
      const toP = p.pos.clone().sub(ship.pos).normalize();
      const front = ship.forward().dot(toP) > 0.35;
      // (el sigil de la jugadora: la veuen de més a prop)
      // (i entre roques, també: el cobert)
      this.sees = p.alive && d < (recent ? 750 : 480) * (ship.spec.sight ?? 1) * (1 - p.stealth * 0.6) * (1 - ctx.cover * COVER_HUNT) && (recent || front) && ctx.sees(ship.pos, p.pos);
      if (this.sees) {
        this.seenAt = ctx.now;
        this.last.copy(p.pos);
        this.lost = false;
        ctx.view(ship);
      }
    }
    const since = ctx.now - this.seenAt;
    if (since < 2.5 && p.alive) {
      const d = p.pos.distanceTo(ship.pos);
      // Si fa estona que giren en cercle sense poder-se apuntar, s'allunya recte uns segons i torna de cara.
      if (ctx.now < this.extendUntil) {
        steer(ship, ship.pos.clone().addScaledVector(ship.forward(), 400).addScaledVector(ship.pos.clone().sub(p.pos).normalize(), 150), 1.5);
        c.throttle = 1;
        c.boost = ship.boostEnergy > 0.2;
        return;
      }
      leadPoint(ship.pos, p, this.aim);
      const ang = steer(ship, this.aim);
      this.noShot = d < 400 && ang > 0.3 ? this.noShot + dt : 0;
      if (this.noShot > 4) {
        this.noShot = 0;
        this.extendUntil = ctx.now + 2.5 + Math.random() * 1.5;
      }
      // (de molt a prop no s'hi enganxa: es queda a tret, i una jugadora ràpida se'n pot escapar)
      c.throttle = d > 220 ? 1 : d > 90 ? 0.6 : 0.2;
      c.boost = d > 500 && ship.boostEnergy > 0.5;
      if (this.sees && ang < 0.14 && d < 600) this.wantsFire = true;
      return;
    }
    if (since < 14) {
      // La busca: va on la va veure i hi volta.
      const a = ctx.now * 0.6 + ship.tag;
      const t = this.last.clone().add(new THREE.Vector3(Math.cos(a) * 70, Math.sin(a * 0.7) * 30, Math.sin(a) * 70));
      steer(ship, t, 2);
      c.throttle = 0.7;
      return;
    }
    if (!this.lost) {
      this.lost = true;
      this.onLost?.(ship);
    }
    const a = ctx.now * 0.2 + ship.tag;
    steer(ship, this.last.clone().add(new THREE.Vector3(Math.cos(a) * 200, 40, Math.sin(a) * 200)), 1.5);
    c.throttle = 0.45;
  }
}

/**
 * Una guarda de patrulla: fa voltes al voltant d'un lloc amb la llanterna encesa. Si la jugadora entra al con de la
 * llanterna (a prop, pel davant, i sense res entremig), dona l'alarma.
 */
export class PatrolBrain implements Brain {
  private readonly phase: number;
  private readonly dir: number;
  private look = Math.random() * 0.3;
  static readonly REACH = 300;
  static readonly CON = 0.42;

  constructor(private readonly centre: THREE.Vector3, private readonly radius: number, private readonly alt: number, k: number) {
    this.phase = k * 2.1 + Math.random();
    this.dir = k % 2 ? 1 : -1;
  }

  think(ship: Ship, dt: number, ctx: BrainCtx) {
    const c = ship.controls, p = ctx.player;
    c.fire = false;
    c.boost = false;
    const a = ctx.now * 0.09 * this.dir + this.phase;
    const t = new THREE.Vector3(Math.cos(a) * this.radius, this.alt + Math.sin(a * 2) * 40, Math.sin(a) * this.radius).add(this.centre);
    steer(ship, t, 2);
    c.throttle = 0.42;
    this.look -= dt;
    if (this.look > 0 || !p.alive) return;
    this.look = 0.15;
    const to = p.pos.clone().sub(ship.pos);
    const d = to.length();
    if (d < PatrolBrain.REACH * (ship.spec.sight ?? 1) * (1 - p.stealth * 0.6) * (1 - ctx.cover * COVER_PATROL) && ship.forward().angleTo(to) < PatrolBrain.CON && ctx.sees(ship.pos, p.pos)) ctx.alarm(ship);
  }
}

/**
 * Temporada 2: una guarda que va a tallar un cable del tren del Rorqual. No dispara: s'acosta a un contenidor (el que
 * li diu `target`) i s'hi queda a tocar (vegeu `updateTrain` a main.ts).
 */
export class CutterBrain implements Brain {
  /** Les picades que ha rebut de l'ajudant: a la segona, se'n va i no torna (`iriSupport`). */
  stings = 0;
  constructor(private readonly target: () => THREE.Vector3 | null) {}

  think(ship: Ship) {
    const c = ship.controls;
    c.fire = false;
    const t = this.target();
    if (!t) {
      c.throttle = 0.3;
      c.boost = false;
      return;
    }
    const d = ship.pos.distanceTo(t);
    steer(ship, t, 2.5);
    c.throttle = THREE.MathUtils.clamp(d / 60, 0.25, 1);
    c.boost = d > 350 && ship.boostEnergy > 0.3;
  }
}

/** Se'n va: vola lluny cap a una direcció (una xucladora tapada, les guardes quan s'acaba la feina). */
export class RetreatBrain implements Brain {
  constructor(readonly cap: THREE.Vector3, readonly des = 0) {}

  think(ship: Ship, _dt: number) {
    const c = ship.controls;
    c.fire = false;
    steer(ship, ship.pos.clone().addScaledVector(this.cap, 500), 1.6);
    c.throttle = 1;
    c.boost = ship.boostEnergy > 0.3;
  }
}

/** Xucladora: va cap al far, s'hi para a prop i li xucla la llum. */
export class SiphonBrain implements Brain {
  private readonly slot: THREE.Vector3;
  constructor(far: Far, from: THREE.Vector3) {
    const dir = from.clone().sub(far.ringPos).normalize();
    dir.x += (Math.random() - 0.5) * 1.2;
    dir.y += (Math.random() - 0.5) * 0.8;
    dir.z += (Math.random() - 0.5) * 1.2;
    this.slot = far.lampPos.add(dir.normalize().multiplyScalar(110 + Math.random() * 40));
  }

  think(ship: Ship, _dt: number, ctx: BrainCtx) {
    const c = ship.controls;
    const d = ship.pos.distanceTo(this.slot);
    if (d > 25) {
      steer(ship, this.slot, 2);
      c.throttle = THREE.MathUtils.clamp(d / 150, 0.15, 1);
      ship.draining = false;
    } else {
      steer(ship, ctx.far.lampPos, 2);
      c.throttle = 0;
      ship.draining = true;
    }
  }
}

/**
 * La guia (l'Iri a la missió 1): passa pels anells d'una ruta davant la jugadora. No s'allunya més d'un parell
 * d'anells: si la jugadora es queda enrere, afluixa i l'espera. Quan s'acaben els anells, va cap al far.
 */
export class GuideBrain implements Brain {
  private next = 0;
  /** La jugadora s'ha perdut (és lluny): la guia torna a buscar-la, i fins que no la té a prop no continua. */
  lost = false;

  constructor(private readonly route: Route) {}

  think(ship: Ship, _dt: number, ctx: BrainCtx) {
    const c = ship.controls;
    c.fire = false;
    c.boost = false;
    const p = this.route.points;
    while (this.next < p.length && ship.pos.distanceTo(p[this.next]!) < 30) this.next++;
    const target = p[this.next] ?? ctx.far.ringPos.clone().add(new THREE.Vector3(40, 60, 120));
    const gap = ship.pos.distanceTo(ctx.player.pos);
    if (gap > 340) this.lost = true;
    else if (gap < 150) this.lost = false;
    if (this.lost) {
      // Va cap a la jugadora (una mica pel costat de l'anell que toca), perquè la vegi i la torni a seguir.
      const ring = p[this.route.passed] ?? target;
      const meet = ring.clone().sub(ctx.player.pos).setLength(90).add(ctx.player.pos);
      steer(ship, meet, 2.4);
      c.throttle = THREE.MathUtils.clamp(ship.pos.distanceTo(meet) / 400, 0.15, 0.85);
      return;
    }
    steer(ship, target, 2.4);
    const ahead = this.next - this.route.passed;
    let throttle = 0.75;
    if (ahead >= 2 || gap > 260) throttle = 0.15;
    else if (gap < 70) throttle = 0.95;
    if (this.next >= p.length && ship.pos.distanceTo(ctx.far.ringPos) < 260) throttle = 0.1;
    c.throttle = throttle;
  }
}

/**
 * Una nau de la Draga que vigila: vola al voltant de la jugadora, a una distància, i de tant en tant li passa per
 * davant. No dispara. (A la missió 3, la Draga encara no ataca: s'aprèn a mirar-la.)
 */
export class WatchBrain implements Brain {
  private readonly phase = Math.random() * Math.PI * 2;
  private readonly radius = 110 + Math.random() * 90;
  private readonly tmp = new THREE.Vector3();

  think(ship: Ship, _dt: number, ctx: BrainCtx) {
    const c = ship.controls, p = ctx.player;
    c.fire = false;
    c.boost = false;
    const a = ctx.now * 0.22 + this.phase;
    this.tmp.set(Math.cos(a) * this.radius, Math.sin(a * 0.7) * 50 + 20, Math.sin(a) * this.radius).add(p.pos);
    steer(ship, this.tmp, 2);
    const d = ship.pos.distanceTo(this.tmp);
    c.throttle = THREE.MathUtils.clamp(p.speed / ship.spec.maxSpeed + (d - 20) / 150, 0.15, 1);
    c.boost = d > 500;
  }
}

/**
 * Va cap al lloc que toca a cada fase de la missió (la Juana: d'un punt de mesura al següent) i s'hi espera. Si la
 * jugadora es queda enrere, afluixa.
 */
export class PhaseGuideBrain implements Brain {
  constructor(private readonly where: () => THREE.Vector3 | null) {}

  think(ship: Ship, _dt: number, ctx: BrainCtx) {
    const c = ship.controls;
    c.fire = false;
    c.boost = false;
    const target = this.where();
    if (!target) {
      c.throttle = 0;
      return;
    }
    const d = ship.pos.distanceTo(target);
    const gap = ship.pos.distanceTo(ctx.player.pos);
    if (d < 25) {
      // Arribada: s'hi queda, girant a poc a poc al voltant del punt.
      steer(ship, target.clone().add(new THREE.Vector3(Math.cos(ctx.now * 0.4) * 40, 0, Math.sin(ctx.now * 0.4) * 40)), 1.5);
      c.throttle = 0.12;
      return;
    }
    steer(ship, target, 2.2);
    c.throttle = THREE.MathUtils.clamp(d / 200, 0.15, gap > 280 ? 0.2 : gap < 80 ? 0.9 : 0.7);
  }
}

/** Els objectes de les missions que hi ha a l'espai: en Sis (una extractora petita de la Draga, avariada). */
export function objectModel(name: string): THREE.Group {
  const g = new THREE.Group();
  if (name === 'rorqual-wreck') {
    // El buc del Rorqual, al Cementiri (temporada 2): per remolcar amb la Cantimplora fins a la Fira. (Inclinat i quiet:
    // un buc tan gros no fa voltes.)
    const w = wreckModel('rorqual');
    w.rotation.set(0.12, 0.4, 0.3);
    g.add(w);
    g.userData.still = true;
    return g;
  }
  if (name === 'tresorer') {
    // El Tresorer, quiet a l'hangar de la Comptadoria (temporada 2): s'hi puja (l'efecte `board`) i passa a ser teu.
    const c = (fleetJson as { ships: Record<string, { model: ModelName; scale: number; flame: number; paintMat?: string }> }).ships.tresorer!;
    const m = shipModel(c.model, c.scale, c.flame, [], [], undefined, c.paintMat);
    for (const e of m.engines) e.visible = false;
    g.add(m.group);
    g.userData.still = true;
    g.userData.ship = 'tresorer';
    return g;
  }
  if (name === 'lammergeier-wreck') {
    // El Trencalòs avariat de l'Escuma, per remolcar (tasca 953). (Inclinat: va a la deriva.)
    const w = wreckModel('lammergeier');
    w.rotation.set(0.25, 0.6, 0.35);
    g.add(w);
    return g;
  }
  if (name === 'sis') {
    const m = instance('siphon', { draga: '#6b6478', draga2: '#8a8296' });
    if (m) {
      m.scale.setScalar(0.32);
      g.add(m);
    } else {
      const body = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), flat('#6b6478'));
      body.scale.set(2, 1.4, 4);
      g.add(body);
    }
    // L'ull: un llum que fa pampallugues (és avariat).
    const eye = glowSprite('#ffd166', 4);
    eye.position.set(0, 1.2, -3);
    eye.name = 'eye';
    g.add(eye);
  }
  if (name === 'capsule') {
    // Una càpsula de miners a la deriva (una Llavor groga), amb la balisa d'auxili.
    const m = instance('seed', { coral: '#ffd166' });
    if (m) {
      m.scale.setScalar(0.9);
      g.add(m);
    } else g.add(new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), flat('#ece8f6')));
    const sos = glowSprite('#ff6a5a', 5);
    sos.position.set(0, 2, 0);
    sos.name = 'eye';
    g.add(sos);
  }
  if (name === 'tank') {
    // Un dipòsit d'aire abandonat: un cilindre gros amb cèrcols (l'Escarabat el pot arrossegar).
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(3.2, 9, 4, 12), flat('#9a93bf'));
    tank.rotation.x = Math.PI / 2;
    g.add(tank);
    for (const z of [-3.2, 0, 3.2]) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(3.3, 0.28, 6, 18), flat('#2e2850'));
      c.position.z = z;
      g.add(c);
    }
    const light = glowSprite('#7ef0d0', 4);
    light.position.set(0, 3.6, 0);
    light.name = 'eye';
    g.add(light);
  }
  if (name === 'antenna') {
    // Una antena de la Kessel (els seus ulls a l'espai): un pal, una parabòlica i un llum vermell.
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 3, 8), flat('#5c1c27'));
    g.add(base);
    const pal = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 26, 6), flat('#8a8296'));
    pal.position.y = 14;
    g.add(pal);
    const plat = new THREE.Mesh(new THREE.SphereGeometry(7, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3), flat('#c9c2d8'));
    (plat.material as THREE.Material).side = THREE.DoubleSide;
    plat.position.set(0, 20, 0);
    plat.rotation.x = -Math.PI / 2.4;
    g.add(plat);
    for (const sx of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 4), flat('#2e2850'));
      plate.position.set(sx * 7, 8, 0);
      g.add(plate);
    }
    const light = glowSprite('#ff6a5a', 6);
    light.position.set(0, 28, 0);
    light.name = 'eye';
    g.add(light);    // (el lloc és el mig del pal: on s'apunta)
    for (const c of g.children) c.position.y -= 12;
  }
  if (name === 'strongbox') {
    // La caixa dels pagarés de la Kessel: blindada, granat, amb cèrcols daurats i un llum vermell.
    const box = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3, 5.6), flat('#4a2a30'));
    g.add(box);
    for (const z of [-1.8, 1.8]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 0.5), flat('#c9a24a', '#3a2a08', 0.3));
      band.position.z = z;
      g.add(band);
    }
    const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 10), flat('#c9a24a'));
    lock.rotation.z = Math.PI / 2;
    lock.position.x = 2.2;
    g.add(lock);
    const light = glowSprite('#ff6a5a', 3);
    light.position.set(0, 1.9, 0);
    light.name = 'eye';
    g.add(light);
  }
  if (name === 'depot') {
    // L'Escuma: un dipòsit de la Kessel, un mòdul llarg i fosc amb costelles, la boca oberta i una antena.
    const red = flat('#5c1c27'), dark = flat('#2e2850'), steel = flat('#8a8296');
    const body = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 28), red);
    g.add(body);
    for (const z of [-12, -6, 0, 6, 12]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(15, 13, 1), dark);
      rib.position.z = z;
      g.add(rib);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(10, 8, 0.6), new THREE.MeshBasicMaterial({ color: '#120a14' }));
    mouth.position.z = 14.1;
    g.add(mouth);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 16, 6), steel);
    mast.position.set(4, 14, -8);
    g.add(mast);
    for (const s of [-1, 1]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(2.4, 18, 4, 10), steel);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(s * 9.4, -3, 0);
      g.add(tank);
    }
    const light = glowSprite('#ff6a5a', 8);
    light.position.set(4, 22.5, -8);
    light.name = 'eye';
    g.add(light);
    // (no gira ni es gronxa com les coses que suren: és ancorat)
    g.userData.still = true;
  }
  if (name === 'bomb') {
    // Una bomba de la gola de la Draga: un cilindre gros, amb anells que fan llum vermella i una canonada.
    const cos = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 22, 12), flat('#6b2430'));
    cos.rotation.x = Math.PI / 2;
    g.add(cos);
    for (const z of [-7, 0, 7]) {
      const c = new THREE.Mesh(new THREE.TorusGeometry(9.3, 0.7, 6, 20), new THREE.MeshBasicMaterial({ color: '#ff6a5a' }));
      c.position.z = z;
      g.add(c);
    }
    for (const sz of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(6, 9, 3, 12), flat('#2e2850'));
      cap.rotation.x = Math.PI / 2;
      cap.position.z = sz * 12.5;
      cap.scale.y = sz;
      g.add(cap);
    }
    const light = glowSprite('#ff6a5a', 10);
    light.name = 'eye';
    g.add(light);
  }
  if (name === 'generator') {
    // Un generador de la barrera d'un peatge (temporada 2): un bloc granat amb aletes, una bobina que brilla i un cable.
    const red = flat('#5c1c27'), dark = flat('#2e2850'), steel = flat('#8a8296');
    const body = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 12), red);
    g.add(body);
    for (const x of [-5, -2.5, 0, 2.5, 5]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.5, 11, 14), dark);
      fin.position.x = x;
      g.add(fin);
    }
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 8, 14), steel);
    coil.position.y = 9;
    g.add(coil);
    for (const y of [6.5, 9, 11.5]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.45, 6, 18), new THREE.MeshBasicMaterial({ color: '#ff6a5a' }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      g.add(ring);
    }
    const light = glowSprite('#ff8a6a', 9);
    light.position.y = 14;
    light.name = 'eye';
    g.add(light);
  }
  return g;
}
