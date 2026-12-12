/**
 * Els fars apagats de la Confraria vella (`lighthouses` de game/world/<zona>.json): una torre petita clavada en una roca que
 * gira a poc a poc, amb una plataforma d'atracar al costat. La plataforma gira amb la roca: per atracar-hi l'has de
 * seguir. Quan hi ets aterrada uns segons, el far s'encén i destapa al mapa la zona de `reveals` (vegeu main.ts).
 *
 * Apagat, només fa una llumeta vermella que parpelleja: de lluny és un «?», una cosa estranya entre les roques.
 */
import * as THREE from 'three';
import type { Pad } from './world';
import { glowSprite, rockGeometry, rockMaterial } from './world';
import { modelMesh } from './models';
import { Lamp } from './compacta';
import { quality } from './quality';

export interface LighthouseJ {
  id: string;
  pos: [number, number, number];
  /** La mida de la roca (com les del cinturó: la col·lisió és el 90 %). */
  rock: number;
  /** Com gira la roca (radians per segon). */
  spin: number;
  /** El que destapa al mapa quan s'encén. */
  reveals: { pos: [number, number, number]; radius: number };
  /** Només compta (l'escàner el capta, i al mapa tapa la zona) després d'aquesta missió: els de la temporada 2. */
  from?: string;
  /** Les línies de ràdio en encendre's (text a game/text/<idioma>/lighthouses.json). */
  radio: string[];
}

const paint = (color: string, rough = 0.75, metal = 0.35) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });

/** Fins on arriba la roca en una direcció (local, sense escalar): el vèrtex més lluny prop d'aquella direcció. */
function reach(geo: THREE.BufferGeometry, dir: THREE.Vector3): number {
  const p = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  let best = 1;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const l = v.length();
    if (v.dot(dir) / l > 0.93) best = Math.max(best, l);
  }
  return best;
}

export class Lighthouse {
  readonly group = new THREE.Group();
  /** El que gira: la roca, la torre i la plataforma. */
  private readonly body = new THREE.Group();
  private readonly axis: THREE.Vector3;
  /** La plataforma, al món (es fa servir com les de les estacions: world.pads). */
  readonly pad: Pad = { pos: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  readonly padId: string;
  private readonly padMark = new THREE.Object3D();
  private readonly lamp: THREE.MeshStandardMaterial;
  private readonly edge: THREE.MeshBasicMaterial;
  private readonly glow: THREE.Sprite;
  private readonly blink: THREE.Sprite;
  private readonly light: Lamp;
  /** Com d'encès és (0-1); s'acosta a `target` a poc a poc, amb pampallugues. */
  private k = 0;
  target = 0;
  private readonly dead = new THREE.Color('#2a2438');
  private readonly alive = new THREE.Color('#7ef0d0');

  constructor(readonly def: LighthouseJ) {
    this.padId = `${def.id}-pad`;
    this.group.position.set(...def.pos);
    this.group.add(this.body);
    this.axis = new THREE.Vector3(1, 0.6, 0.3).normalize();
    const size = def.rock;

    // La roca (una de grossa, amb més detall).
    // La de Blender (models/roques.glb) si s'ha carregat; si no, la d'aquí.
    const baked = quality.level === 'low' ? null : modelMesh('rocks', 'roca5_gran');
    const geo = baked?.geometry ?? rockGeometry(21, 3, '#3a3448', '#8c84a8', '#8a5238');
    const rock = new THREE.Mesh(geo, baked ? rockMaterial((baked.material as THREE.MeshStandardMaterial).clone()) : rockMaterial());
    rock.scale.setScalar(size);
    this.body.add(rock);

    // La torre, a dalt de la roca (en local, +Y): un tronc de con, la galeria, el llum i el capell.
    const towerDir = new THREE.Vector3(-0.3, 1, 0).normalize();
    const tower = new THREE.Group();
    tower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), towerDir);
    tower.position.copy(towerDir).multiplyScalar(reach(geo, towerDir) * size - 3);
    this.body.add(tower);
    const white = paint('#b8b2c8'), band = paint('#3c3656'), rust = paint('#8a5238', 0.9, 0.2);
    const add = (m: THREE.Mesh, y: number) => {
      m.position.y = y;
      tower.add(m);
      return m;
    };
    add(new THREE.Mesh(new THREE.CylinderGeometry(6.5, 8, 4, 10), rust), 1);
    add(new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.4, 18, 10), white), 11);
    for (const y of [6, 12, 17]) add(new THREE.Mesh(new THREE.CylinderGeometry(4.8 - y * 0.07, 4.9 - y * 0.07, 1.2, 10), band), y);
    add(new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.8, 12), band), 20.4);
    // La barana de la galeria.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2, 0.25), band);
      post.position.set(Math.cos(a) * 5.3, 21.6, Math.sin(a) * 5.3);
      tower.add(post);
    }
    add(new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.15, 4, 24), band), 22.6).rotation.x = Math.PI / 2;
    this.lamp = new THREE.MeshStandardMaterial({ color: '#1c1828', emissive: this.dead.clone(), emissiveIntensity: 1.6, roughness: 0.3 });
    add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 4.2, 12), this.lamp), 23);
    add(new THREE.Mesh(new THREE.ConeGeometry(4, 3.4, 12), band), 26.8);
    this.glow = glowSprite('#7ef0d0', 60, 0);
    this.glow.position.y = 23;
    tower.add(this.glow);
    this.light = new Lamp('#7ef0d0', 0, 420, 2);
    this.light.position.y = 23;
    tower.add(this.light);
    this.blink = glowSprite('#ff6a5a', 26, 0.9);
    this.blink.position.y = 29;
    tower.add(this.blink);

    // La plataforma d'atracar, a l'altra banda: una coberta hexagonal sobre un pilar, amb llums a la vora.
    const padDir = new THREE.Vector3(0.55, 1, 0.2).normalize();
    const deck = new THREE.Group();
    deck.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), padDir);
    const out = reach(geo, padDir) * size;
    deck.position.copy(padDir).multiplyScalar(out + 3);
    this.body.add(deck);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(8, 8.6, 1.2, 6), paint('#6a6480', 0.7, 0.5));
    deck.add(plate);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 10, 6), rust);
    pillar.position.y = -5.6;
    deck.add(pillar);
    this.edge = new THREE.MeshBasicMaterial({ color: '#ff6a5a' });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 4), this.edge);
      b.position.set(Math.cos(a) * 7.6, 0.7, Math.sin(a) * 7.6);
      deck.add(b);
    }
    // On queda la nau: el centre de la coberta (la nau s'hi posa 0,6 m amunt).
    this.padMark.position.y = 0.6;
    deck.add(this.padMark);
    this.update(0, 0);
  }

  /** La col·lisió de la roca (com les del cinturó). */
  get collider() {
    return { pos: this.group.position, r: this.def.rock * 0.9 };
  }

  /** Encès del tot (o ja ho era en carregar la partida). */
  get lit() {
    return this.target >= 1;
  }

  /** Encén-lo de cop (en carregar una partida on ja era encès). */
  lightNow() {
    this.target = this.k = 1;
  }

  update(dt: number, now: number) {
    this.body.quaternion.setFromAxisAngle(this.axis, now * this.def.spin);
    this.body.updateMatrixWorld(true);
    this.padMark.getWorldPosition(this.pad.pos);
    this.pad.up.set(0, 1, 0).applyQuaternion(this.padMark.getWorldQuaternion(new THREE.Quaternion())).normalize();
    // S'encén en uns tres segons, amb pampallugues al principi (com el de Ferrum).
    this.k = Math.min(this.target, this.k + dt / 3);
    let k = this.k;
    if (k > 0 && k < 0.6) k *= 0.5 + 0.5 * Math.abs(Math.sin(now * 11) * Math.sin(now * 2.7));
    this.lamp.emissive.copy(this.dead).lerp(this.alive, k);
    // (el halo, més petit que el del far de Ferrum: aquí s'hi atraca a tocar, i no ha de tapar la pantalla)
    this.glow.material.opacity = 0.55 * k;
    this.glow.scale.setScalar(30 + 60 * k);
    this.light.intensity = 1800 * k;
    const on = now % 1.6 < 0.3;
    this.blink.visible = this.k <= 0 && on;
    this.edge.color.set(this.k > 0.5 ? '#7ef0d0' : on ? '#ff6a5a' : '#4a2030');
  }
}
