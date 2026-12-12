// El tren de contenidors del Rorqual (temporada 2): `cars` contenidors al darrere de la nau, cada un lligat amb un cable
// a l'enganx de l'anterior (el primer, al de la nau: la marca `enganx` del model). Cada contenidor va on l'estira el
// cable, sense empènyer: als revolts, el tren talla per dins i s'obre (cal pensar-hi), i en frenar, s'arronsa.
import * as THREE from 'three';
import { instance } from './models';

/** La llargada del cable entre dos contenidors (m). */
const CABLE = 5;
/** Com de pressa s'estira el cable quan s'ha arronsat (0..1 per segon: el tren no xoca contra la nau en frenar). */
const SLACK = 0.9;

interface Car {
  obj: THREE.Object3D;
  /** La meitat de la llargada (del centre a cada enganx). */
  half: number;
}

export class Train {
  readonly group = new THREE.Group();
  private readonly cars: Car[] = [];
  private readonly cable: THREE.LineSegments;
  private placed = false;

  constructor(n: number) {
    for (let i = 0; i < n; i++) {
      const m = instance('container');
      const obj = m ?? fallbackCar();
      const box = new THREE.Box3().setFromObject(obj);
      const half = Math.max(2, (box.max.z - box.min.z) / 2);
      this.group.add(obj);
      this.cars.push({ obj, half });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.cable = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2a2622' }));
    this.cable.frustumCulled = false;
    this.group.add(this.cable);
  }

  get length() {
    return this.cars.length;
  }

  /** On són els contenidors (per al xoc i el mapa). */
  get positions(): THREE.Vector3[] {
    return this.cars.map((c) => c.obj.position);
  }

  /** Tot el tren en filera darrere de l'enganx `hitch`, cap a `back` (en aparèixer, o si la nau salta lluny). */
  reset(hitch: THREE.Vector3, back: THREE.Vector3, up: THREE.Vector3) {
    let a = hitch.clone();
    for (const c of this.cars) {
      const centre = a.clone().addScaledVector(back, CABLE + c.half);
      c.obj.position.copy(centre);
      this.face(c, a, up);
      a = centre.clone().addScaledVector(back, c.half);
    }
    this.placed = true;
  }

  /** Cada pas: cada contenidor, on l'estira el cable de l'anterior. */
  update(dt: number, hitch: THREE.Vector3, back: THREE.Vector3, up: THREE.Vector3) {
    const first = this.cars[0];
    if (!first) return;
    // (si la nau ha saltat lluny, el tren hi torna en filera)
    if (!this.placed || first.obj.position.distanceTo(hitch) > (CABLE + first.half) * 4) {
      this.reset(hitch, back, up);
      return;
    }
    const pos = this.cable.geometry.attributes.position as THREE.BufferAttribute;
    let a = hitch;
    for (const [i, c] of this.cars.entries()) {
      const p = c.obj.position;
      const d = p.distanceTo(a), want = CABLE + c.half;
      const dir = p.clone().sub(a);
      if (dir.lengthSq() < 1e-6) dir.copy(back);
      dir.normalize();
      // El cable estira (no empeny): si és tibant, el contenidor ve a la distància del cable; si s'ha arronsat, s'allunya
      // a poc a poc (no xoca amb el de davant).
      const to = d > want ? want : d + (want - d) * Math.min(1, SLACK * dt);
      p.copy(a).addScaledVector(dir, to);
      this.face(c, a, up);
      // (l'enganx del darrere: on s'hi lliga el següent)
      const front = a.clone().sub(p).normalize();
      const rear = p.clone().addScaledVector(front, -c.half);
      const tip = p.clone().addScaledVector(front, c.half);
      pos.setXYZ(i * 2, a.x, a.y, a.z);
      pos.setXYZ(i * 2 + 1, tip.x, tip.y, tip.z);
      a = rear;
    }
    pos.needsUpdate = true;
  }

  /** El contenidor mira cap a l'enganx que l'estira (el morro dels models és -Z). */
  private face(c: Car, at: THREE.Vector3, up: THREE.Vector3) {
    const m = new THREE.Matrix4().lookAt(c.obj.position, at, up);
    c.obj.quaternion.setFromRotationMatrix(m);
  }

  dispose() {
    this.group.removeFromParent();
    this.cable.geometry.dispose();
  }
}

/** Un contenidor fet amb codi (si el model no ha carregat). */
function fallbackCar(): THREE.Object3D {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 11), new THREE.MeshStandardMaterial({ color: '#4f7a36', roughness: 0.7, metalness: 0.3 }));
  const band = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.6, 11.1), new THREE.MeshStandardMaterial({ color: '#e67a28', roughness: 0.6 }));
  band.position.y = 1.6;
  g.add(box, band);
  return g;
}
