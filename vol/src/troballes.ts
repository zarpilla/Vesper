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

/** Una ràdio vella de la Junta: una caixa amb l'antena doblegada i un plat. */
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

const MODELS: Record<string, () => THREE.Group> = { valve, drop, blackbox, radio, beacon };

/** Un objecte per trobar: el model, inclinat i girant a poc a poc, amb una llumeta que parpelleja. */
export class Find {
  readonly group = new THREE.Group();
  private readonly light: THREE.Mesh;
  private readonly spin = new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();

  constructor(kind: string, pos: THREE.Vector3, lightColor = '#ffd166') {
    const m = (MODELS[kind] ?? valve)();
    m.rotation.set(0.5, 0, 0.35);
    this.group.add(m);
    this.light = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: lightColor }));
    this.light.position.set(0, kind === 'drop' ? 1.1 : 2.2, kind === 'drop' ? 0.75 : 1.7);
    m.add(this.light);
    this.group.position.copy(pos);
  }

  update(dt: number, now: number) {
    this.group.rotateOnAxis(this.spin, dt * 0.15);
    this.light.visible = now % 1.4 < 0.25;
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
      const a = new THREE.Mesh(new THREE.TorusGeometry(10 + k * 4, 0.35, 6, 40, Math.PI * 1.2), mat);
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
