/**
 * Els objectes que es troben pel món (els `find` dels objectius del quadern): models petits, fets amb geometria, que
 * suren on diu el lloc. Una llumeta que parpelleja fa que es vegin de prop, entre les roques; de lluny, cal l'escàner.
 */
import * as THREE from 'three';
import { instance } from './models';

const metal = (color: string, rough = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.7 });

/** Una vàlvula de pressió vella: un dipòsit curt, rovellat, amb la roda a dalt i dos tubs tallats. */
function valve(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 3.6, 14), metal('#6d5a48', 0.8));
  g.add(body);
  for (const y of [-1.4, 1.4]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 6, 20), metal('#3c342c'));
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.4, 8), metal('#8a8070'));
  neck.position.y = 2.4;
  g.add(neck);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.14, 6, 18), metal('#b8452f', 0.6));
  wheel.rotation.x = Math.PI / 2;
  wheel.position.y = 3.1;
  g.add(wheel);
  for (let k = 0; k < 3; k++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.12), wheel.material);
    spoke.position.y = 3.1;
    spoke.rotation.y = (k * Math.PI) / 3;
    g.add(spoke);
  }
  for (const s of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 8), metal('#7d7466'));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(s * 2.4, -0.6, 0);
    g.add(pipe);
  }
  return g;
}

/** Una gota: un bidó d'aigua petit, blau, amb el tap blanc. */
function drop(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.7, 12), new THREE.MeshStandardMaterial({ color: '#2f7fd0', roughness: 0.35, metalness: 0.2, emissive: '#0c2f5a', emissiveIntensity: 0.6 }));
  g.add(body);
  for (const y of [-0.5, 0.5]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.71, 0.06, 5, 16), metal('#245f9c'));
    rib.rotation.x = Math.PI / 2;
    rib.position.y = y;
    g.add(rib);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 8), metal('#e8eef5', 0.4));
  cap.position.set(0.3, 0.95, 0);
  g.add(cap);
  return g;
}

/** Una caixa negra: taronja (de les de debò), amb les cantonades reforçades. */
function blackbox(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 1.6), new THREE.MeshStandardMaterial({ color: '#e0662a', roughness: 0.6, metalness: 0.3 })));
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.5, 0.3), metal('#2a2420'));
    c.position.set(x * 1.0, 0, z * 0.72);
    g.add(c);
  }
  const band = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.25, 1.65), new THREE.MeshStandardMaterial({ color: '#e8e2d0', roughness: 0.5 }));
  g.add(band);
  return g;
}

/** Una ràdio vella de la Confraria: una caixa amb l'antena doblegada i un plat. */
function radio(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 1.2), metal('#56606a', 0.7)));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), metal('#9aa3ab'));
  mast.position.set(0.8, 2.2, 0);
  mast.rotation.z = -0.35;
  g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), metal('#c8ccd0', 0.4));
  dish.material.side = THREE.DoubleSide;
  dish.position.set(-0.7, 1.0, 0);
  dish.rotation.z = 0.9;
  g.add(dish);
  return g;
}

/** Una balisa de la Kessel: un pal llarg amb un cap vermell. */
function beacon(): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 5, 8), metal('#3a3438', 0.5));
  g.add(pole);
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.8), new THREE.MeshStandardMaterial({ color: '#c8352a', roughness: 0.4, metalness: 0.5, emissive: '#5a0e08', emissiveIntensity: 0.6 }));
  head.position.y = 3;
  g.add(head);
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 1.2), metal('#3a3438'));
    fin.position.set(s * 0.3, -2.2, 0);
    fin.rotation.y = s * 0.5;
    g.add(fin);
  }
  return g;
}

/**
 * Un iot d'inversors, trencat: blanc i daurat, llarg i prim, amb la cabina de vidre fosc. La cua se n'ha separat (una
 * roca), i hi ha trossos que suren al voltant. Fa uns 26 m.
 */
function yacht(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#e9e5f0', roughness: 0.35, metalness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d8b25a', roughness: 0.3, metalness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: '#1d2a4a', roughness: 0.1, metalness: 0.6, emissive: '#0a1430', emissiveIntensity: 0.5 });
  const burnt = metal('#2a2430', 0.9);
  const front = new THREE.Group();
  g.add(front);
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(3, 12, 6, 16), white);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.3, 1, 0.7);
  hull.position.z = 4;
  front.add(hull);
  const cabin = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  cabin.scale.set(1, 0.7, 2.4);
  cabin.position.set(0, 1.6, 6);
  front.add(cabin);
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.35, 15), gold);
    stripe.position.set(s * 3.85, 0, 3);
    front.add(stripe);
  }
  // On s'ha trencat: una tapa fosca, cremada.
  const scar = new THREE.Mesh(new THREE.CircleGeometry(3.4, 14), burnt);
  scar.scale.set(1.3, 0.7, 1);
  scar.position.z = -4.6;
  scar.rotation.y = Math.PI;
  front.add(scar);
  // La cua, separada i girada: els dos motors i l'aleta.
  const tail = new THREE.Group();
  tail.position.set(1.5, -1.2, -10);
  tail.rotation.set(0.35, 0.5, 0.2);
  g.add(tail);
  const tailHull = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.2, 6, 14, 1, true), white);
  tailHull.material = white.clone();
  (tailHull.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  tailHull.rotation.x = Math.PI / 2;
  tailHull.scale.set(1.3, 1, 0.7);
  tail.add(tailHull);
  for (const s of [-1, 1]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 4, 10), metal('#8a8496', 0.4));
    eng.rotation.x = Math.PI / 2;
    eng.position.set(s * 2.4, 0, -2.6);
    tail.add(eng);
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 3), gold);
  fin.position.set(0, 3, -1);
  fin.rotation.x = -0.4;
  tail.add(fin);
  // Trossos que suren.
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4, r = 6 + (k % 3) * 2;
    const bit = new THREE.Mesh(new THREE.BoxGeometry(0.6 + (k % 2), 0.2, 0.8 + (k % 3) * 0.5), k % 3 ? white : burnt);
    bit.position.set(Math.cos(a) * r, Math.sin(a * 1.7) * 3, -7 + Math.sin(a) * 4);
    bit.rotation.set(a, a * 0.7, a * 1.3);
    g.add(bit);
  }
  return g;
}

/**
 * Els drons de baixa de la Draga: set extractores petites com en Sis (grises, apagades, tortes), amuntegades on la Draga
 * les llença. Fa uns 20 m.
 */
function drones(): THREE.Group {
  const g = new THREE.Group();
  for (let k = 0; k < 7; k++) {
    const a = k * 2.1, r = 3 + (k % 3) * 3.5;
    const m = instance('siphon', { draga: k % 2 ? '#4e4a58' : '#5d5868', draga2: '#6e6878' });
    const d = m ?? new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#5d5868', flatShading: true }));
    if (m) d.scale.setScalar(0.3);
    else d.scale.set(2, 1.4, 4);
    d.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 2.5, Math.sin(a) * r);
    d.rotation.set(a * 0.9, a * 1.7, a * 0.4);
    g.add(d);
  }
  return g;
}

/** Una antena de la Confraria vella, a terra: una torre de gelosia de 16 m amb un plat i el llum a dalt. */
function mast(): THREE.Group {
  const g = new THREE.Group();
  const iron = metal('#7a6e64', 0.6);
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 16.2, 5), iron);
    leg.position.set(x * 1.1, 8, z * 1.1);
    leg.rotation.set(z * 0.11, 0, -x * 0.11);
    g.add(leg);
  }
  for (const y of [3, 7, 11]) {
    const s = 2.1 - y * 0.12;
    for (const [w, d] of [[s * 2, 0.12], [0.12, s * 2]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), iron);
      bar.position.y = y;
      g.add(bar);
    }
  }
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3), metal('#c8ccd0', 0.4));
  dish.material.side = THREE.DoubleSide;
  dish.position.set(0.6, 12.5, 0);
  dish.rotation.z = 1.1;
  g.add(dish);
  return g;
}

/**
 * Contenidors de glaç de la Kessel, buidats i abandonats (temporada 2, «On va el glaç»): granats, oberts, amb blocs de
 * glaç blavós que suren al voltant. Fan uns 30 m d'un cap a l'altre.
 */
function icebox(): THREE.Group {
  const g = new THREE.Group();
  const kessel = new THREE.MeshStandardMaterial({ color: '#6e1f2a', roughness: 0.6, metalness: 0.5 });
  const ice = new THREE.MeshStandardMaterial({ color: '#cfe8f4', roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.85 });
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7;
    const box = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 5), kessel);
    box.position.set(Math.cos(a) * 8, (k - 1.5) * 3, Math.sin(a) * 8);
    box.rotation.set(a * 0.4, a, a * 0.3);
    g.add(box);
  }
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.4), ice);
    b.position.set(Math.cos(a) * (6 + (k % 3) * 4), Math.sin(a * 1.3) * 5, Math.sin(a) * (6 + (k % 3) * 4));
    b.rotation.set(a, a * 0.7, 0);
    g.add(b);
  }
  return g;
}

const MODELS: Record<string, () => THREE.Group> = { valve, drop, blackbox, radio, beacon, yacht, drones, mast, icebox };

/**
 * Cada model es fa un sol cop, i les troballes en són còpies que comparteixen geometries i materials. S'apunten a
 * `sharedFinds`, perquè en desfer una superfície no s'alliberin: les altres encara els fan servir.
 */
export const sharedFinds = new WeakSet<object>();
const made = new Map<string, THREE.Group>();
function model(kind: string): THREE.Object3D {
  const k = MODELS[kind] ? kind : 'valve';
  let g = made.get(k);
  if (!g) {
    made.set(k, (g = MODELS[k]!()));
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      sharedFinds.add(m.geometry);
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) sharedFinds.add(x);
    });
  }
  return g.clone(true);
}
const LIGHT = new THREE.SphereGeometry(0.35, 8, 6);
sharedFinds.add(LIGHT);
const ARCS = [0, 1, 2].map((k) => new THREE.TorusGeometry(10 + k * 4, 0.35, 6, 40, Math.PI * 1.2));

/** Un objecte per trobar: el model, inclinat i girant a poc a poc, amb una llumeta que parpelleja. */
export class Find {
  readonly group = new THREE.Group();
  private readonly light: THREE.Mesh;
  private readonly spin = new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();
  /** Dret a terra (no sura ni gira), i el llum encès fix si `lit`. */
  private readonly standing: boolean;
  lit = false;

  constructor(kind: string, pos: THREE.Vector3, lightColor = '#ffd166') {
    const m = model(kind);
    this.standing = kind === 'mast';
    if (!this.standing) m.rotation.set(0.5, 0, 0.35);
    this.group.add(m);
    this.light = new THREE.Mesh(LIGHT, new THREE.MeshBasicMaterial({ color: lightColor }));
    const at: Record<string, [number, number, number]> = { drop: [0, 1.1, 0.75], yacht: [0, -0.5, -4.8], mast: [0, 16.6, 0] };
    this.light.position.set(...(at[kind] ?? [0, 2.2, 1.7]));
    if (kind === 'yacht') this.light.scale.setScalar(2.5);
    if (kind === 'mast') this.light.scale.setScalar(2);
    m.add(this.light);
    this.group.position.copy(pos);
  }

  update(dt: number, now: number) {
    if (!this.standing) this.group.rotateOnAxis(this.spin, dt * 0.15);
    this.light.visible = this.lit || now % 1.4 < 0.25;
    if (this.lit) (this.light.material as THREE.MeshBasicMaterial).color.set('#7ef0d0');
  }
}

/**
 * L'entrada d'un racó: una llum verda que es veu de molt lluny (una cosa estranya a l'horitzó) i tres arcs que giren al
 * voltant. Més apagada si ja l'has fet.
 */
export class CornerMark {
  readonly group = new THREE.Group();
  private readonly arcs: THREE.Mesh[] = [];
  private readonly glow: THREE.Sprite;

  constructor(pos: THREE.Vector3, glow: THREE.Sprite) {
    this.group.position.copy(pos);
    this.glow = glow;
    this.group.add(glow);
    const mat = new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let k = 0; k < 3; k++) {
      const a = new THREE.Mesh(ARCS[k]!, mat);
      a.rotation.set(k * 0.9, k * 1.3, 0);
      this.arcs.push(a);
      this.group.add(a);
    }
  }

  update(dt: number, now: number, done: boolean) {
    this.arcs.forEach((a, k) => {
      a.rotation.y += dt * (0.4 + k * 0.25) * (k % 2 ? -1 : 1);
      a.rotation.x += dt * 0.2;
    });
    const m = this.glow.material as THREE.SpriteMaterial;
    m.opacity = (done ? 0.35 : 0.8) + Math.sin(now * 2) * 0.15;
  }
}
