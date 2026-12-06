/**
 * La mànega de repostatge de la Cantimplora: penja de sota la popa i s'acaba en una cistella (un con obert amb un
 * anell de llum). Per acoblar-s'hi, la Gavina hi fica el morro: a poc a poc (la velocitat relativa, la de la
 * Cantimplora si vola) i mirant cap a la mànega. Quan hi és, queda enganxada fins que s'acaba la fase.
 *
 * La mànega es balanceja una mica (no és un atracament de plataforma: és un cable, i es mou).
 */
import * as THREE from 'three';
import type { Ship } from './ships';
import { glowSprite } from './world';

const N = 22, M = 7, R = 0.32;

export class Manega {
  readonly group = new THREE.Group();
  /** On cal ficar el morro (el centre de la boca de la cistella). */
  readonly punta = new THREE.Vector3();
  /** Cap on ha de mirar el morro per entrar-hi (de la cistella cap a la mànega). */
  readonly dir = new THREE.Vector3(0, 0, -1);
  /** Enganxada: els segons que fa que s'hi ha acoblat (null si no ho és). */
  enganxada: number | null = null;
  private readonly tube: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly cistella: THREE.Group;
  private readonly anellMat: THREE.MeshBasicMaterial;
  private readonly glow: THREE.Sprite;
  private readonly tubMat: THREE.MeshStandardMaterial;
  private readonly curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
  private readonly anchorL: THREE.Vector3;
  private readonly restL: THREE.Vector3;

  constructor(readonly nau: Ship) {
    // D'on penja: sota la popa (la Cantimplora fa ≈36 de llarg i 14 de gruix; el morro és -Z, la popa a +18).
    this.anchorL = new THREE.Vector3(0, -4.6, 12);
    this.restL = new THREE.Vector3(0, -14, 58);

    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array((N + 1) * M * 3), 3);
    geo.setAttribute('position', this.pos);
    const idx: number[] = [];
    for (let i = 0; i < N; i++)
      for (let k = 0; k < M; k++) {
        const a = i * M + k, b = i * M + ((k + 1) % M), c = (i + 1) * M + k, d = (i + 1) * M + ((k + 1) % M);
        idx.push(a, c, b, b, c, d);
      }
    geo.setIndex(idx);
    this.tubMat = new THREE.MeshStandardMaterial({ color: '#cec6a4', roughness: 0.7, flatShading: true, emissive: '#000000' });
    this.tube = new THREE.Mesh(geo, this.tubMat);
    this.tube.frustumCulled = false;
    this.group.add(this.tube);

    // La cistella: un con obert (la boca, enrere) amb nervis, i l'anell de llum.
    this.cistella = new THREE.Group();
    const con = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 3.4, 4.2, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: '#4c423c', roughness: 0.6, side: THREE.DoubleSide, flatShading: true }),
    );
    con.rotation.x = -Math.PI / 2;
    con.position.z = 2.1;
    this.cistella.add(con);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.6), new THREE.MeshStandardMaterial({ color: '#e67a28' }));
      rib.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 2.1);
      rib.lookAt(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 4.2);
      this.cistella.add(rib);
    }
    this.anellMat = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    const anell = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.22, 6, 24), this.anellMat);
    anell.position.z = 4.2;
    this.cistella.add(anell);
    this.glow = glowSprite('#7ef0d0', 9, 0.7);
    this.glow.position.z = 4.2;
    this.cistella.add(this.glow);
    this.group.add(this.cistella);
  }

  update(dt: number, t: number) {
    const o = this.nau.obj;
    o.updateMatrixWorld();
    const calma = this.enganxada !== null ? 0.25 : 1;
    const sway = new THREE.Vector3(Math.sin(t * 0.9) * 2.4, Math.sin(t * 1.3 + 1) * 1.5, Math.sin(t * 0.6) * 1.2).multiplyScalar(calma);
    const a = o.localToWorld(this.anchorL.clone());
    const end = o.localToWorld(this.restL.clone().add(sway));
    const back = o.localToWorld(this.anchorL.clone().add(new THREE.Vector3(0, -6, 12))).sub(a);
    const pts = this.curve.points;
    pts[0]!.copy(a);
    pts[1]!.copy(a).add(back);
    pts[2]!.copy(a).lerp(end, 0.62).add(new THREE.Vector3(0, -4, 0).applyQuaternion(o.quaternion));
    pts[3]!.copy(end);
    // La punta: la boca de la cistella, una mica més enllà del final de la mànega.
    const tan = this.curve.getTangent(1).normalize();
    this.dir.copy(tan).negate();
    this.punta.copy(end).addScaledVector(tan, 4.2);
    this.cistella.position.copy(end);
    this.cistella.lookAt(end.clone().add(tan));

    // El tub: anells al llarg de la corba.
    const p = new THREE.Vector3(), tg = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      this.curve.getPoint(u, p);
      this.curve.getTangent(u, tg);
      n.crossVectors(tg, up);
      if (n.lengthSq() < 1e-6) n.set(1, 0, 0);
      n.normalize();
      b.crossVectors(tg, n).normalize();
      for (let k = 0; k < M; k++) {
        const ang = (k / M) * Math.PI * 2;
        const x = p.x + (Math.cos(ang) * n.x + Math.sin(ang) * b.x) * R;
        const y = p.y + (Math.cos(ang) * n.y + Math.sin(ang) * b.y) * R;
        const z = p.z + (Math.cos(ang) * n.z + Math.sin(ang) * b.z) * R;
        this.pos.setXYZ(i * M + k, x, y, z);
      }
    }
    this.pos.needsUpdate = true;
    this.tube.geometry.computeVertexNormals();

    // La llum: menta quan espera, groga i batent quan passa l'aire.
    if (this.enganxada !== null) {
      this.enganxada += dt;
      const k = 0.5 + 0.5 * Math.sin(t * 8);
      this.anellMat.color.set('#ffd166');
      this.glow.material.color.set('#ffd166');
      this.glow.material.opacity = 0.5 + 0.5 * k;
      this.tubMat.emissive.setRGB(0.25 * k, 0.18 * k, 0.02);
    } else {
      this.anellMat.color.set('#7ef0d0');
      this.glow.material.color.set('#7ef0d0');
      this.glow.material.opacity = 0.45 + 0.35 * Math.sin(t * 3);
      this.tubMat.emissive.setRGB(0, 0, 0);
    }
  }

  /** Allibera la Gavina (s'acaba la fase). */
  allibera() {
    this.enganxada = null;
  }
}
