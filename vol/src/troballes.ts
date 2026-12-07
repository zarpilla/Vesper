/**
 * Els objectes que es troben pel món (els `find` dels objectius del quadern): models petits, fets amb geometria, que
 * suren on diu el lloc. Una llumeta que parpelleja fa que es vegin de prop, entre les roques; de lluny, cal l'escàner.
 */
import * as THREE from 'three';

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

const MODELS: Record<string, () => THREE.Group> = { valve };

/** Un objecte per trobar: el model, inclinat i girant a poc a poc, amb una llumeta que parpelleja. */
export class Find {
  readonly group = new THREE.Group();
  private readonly light: THREE.Mesh;
  private readonly spin = new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();

  constructor(kind: string, pos: THREE.Vector3) {
    const m = (MODELS[kind] ?? valve)();
    m.rotation.set(0.5, 0, 0.35);
    this.group.add(m);
    this.light = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
    this.light.position.set(0, 2.2, 1.7);
    m.add(this.light);
    this.group.position.copy(pos);
  }

  update(dt: number, now: number) {
    this.group.rotateOnAxis(this.spin, dt * 0.15);
    this.light.visible = now % 1.4 < 0.25;
  }
}
