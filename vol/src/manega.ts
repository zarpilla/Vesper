/**
 * La mànega de repostatge de la Cantimplora: penja de sota la popa i s'acaba en una cistella (un con obert amb un
 * anell de llum). Per acoblar-s'hi, la Bessona hi fica el morro: a poc a poc (la velocitat relativa, la de la
 * Cantimplora si vola) i mirant cap a la mànega. Quan hi és, queda enganxada fins que s'acaba la fase.
 *
 * La mànega es balanceja una mica (no és un atracament de plataforma: és un cable, i es mou).
 */
import * as THREE from 'three';
import type { Ship } from './ships';
import { glowSprite } from './world';

const N = 22, M = 7, R = 0.32;

export class Hose {
  readonly group = new THREE.Group();
  /** On cal ficar el morro (el centre de la boca de la cistella). */
  readonly tip = new THREE.Vector3();
  /** Cap on ha de mirar el morro per entrar-hi (de la cistella cap a la mànega). */
  readonly dir = new THREE.Vector3(0, 0, -1);
  /** Enganxada: els segons que fa que s'hi ha acoblat (null si no ho és). */
  attached: number | null = null;
  private readonly tube: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly basket: THREE.Group;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly glow: THREE.Sprite;
  private readonly tubeMat: THREE.MeshStandardMaterial;
  /** El camí d'entrada: llums enrere de la boca, al llarg de la mànega (on cal posar-se per entrar-hi recta). */
  private readonly guideLights: THREE.Sprite[] = [];
  /** Si s'han de veure les llums del camí d'entrada (quan la fase demana acoblar-s'hi). */
  guide = false;
  private readonly curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
  private readonly anchorL: THREE.Vector3;
  private readonly restL: THREE.Vector3;

  constructor(readonly ship: Ship) {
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
    this.tubeMat = new THREE.MeshStandardMaterial({ color: '#cec6a4', roughness: 0.7, flatShading: true, emissive: '#000000' });
    this.tube = new THREE.Mesh(geo, this.tubeMat);
    this.tube.frustumCulled = false;
    this.group.add(this.tube);

    // La cistella: un con obert (la boca, enrere) amb nervis, i l'anell de llum.
    this.basket = new THREE.Group();
    const con = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 3.4, 4.2, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: '#4c423c', roughness: 0.6, side: THREE.DoubleSide, flatShading: true }),
    );
    con.rotation.x = -Math.PI / 2;
    con.position.z = 2.1;
    this.basket.add(con);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 4.6), new THREE.MeshStandardMaterial({ color: '#e67a28' }));
      rib.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 2.1);
      rib.lookAt(Math.cos(a) * 3.4, Math.sin(a) * 3.4, 4.2);
      this.basket.add(rib);
    }
    this.ringMat = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.22, 6, 24), this.ringMat);
    ring.position.z = 4.2;
    this.basket.add(ring);
    this.glow = glowSprite('#7ef0d0', 9, 0.7);
    this.glow.position.z = 4.2;
    this.basket.add(this.glow);
    this.group.add(this.basket);
    for (let k = 0; k < 6; k++) {
      const g = glowSprite('#7ef0d0', 3.4, 0.8);
      g.visible = false;
      this.guideLights.push(g);
      this.group.add(g);
    }
  }

  /**
   * A la vista de cabina, la càmera no pot entrar dins la cistella (es veia l'interior del con tapant mitja pantalla):
   * si l'ull hi és a tocar, la cistella s'amaga. `eye` null (vista de fora): sempre visible.
   */
  hideNear(eye: THREE.Vector3 | null) {
    this.basket.visible = !eye || eye.distanceTo(this.basket.localToWorld(new THREE.Vector3(0, 0, 2.1))) > 5.5;
  }

  update(dt: number, t: number) {
    const o = this.ship.obj;
    o.updateMatrixWorld();
    const calm = this.attached !== null ? 0.25 : 1;
    const sway = new THREE.Vector3(Math.sin(t * 0.9) * 2.4, Math.sin(t * 1.3 + 1) * 1.5, Math.sin(t * 0.6) * 1.2).multiplyScalar(calm);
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
    this.tip.copy(end).addScaledVector(tan, 4.2);
    this.basket.position.copy(end);
    this.basket.lookAt(end.clone().add(tan));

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

    // El camí d'entrada: llums que s'encenen cap a la boca, cada vegada més lluny enrere.
    this.guideLights.forEach((g, k) => {
      g.visible = this.guide && this.attached === null;
      if (!g.visible) return;
      g.position.copy(this.tip).addScaledVector(this.dir, -(9 + k * 7));
      const ph = (((t * 1.6 - (5 - k) / 6) % 1) + 1) % 1;
      g.material.opacity = 0.25 + 0.65 * Math.max(0, 1 - Math.abs(ph - 0.5) * 3);
    });

    // La llum: menta quan espera, groga i batent quan passa l'aire.
    if (this.attached !== null) {
      this.attached += dt;
      const k = 0.5 + 0.5 * Math.sin(t * 8);
      this.ringMat.color.set('#ffd166');
      this.glow.material.color.set('#ffd166');
      this.glow.material.opacity = 0.5 + 0.5 * k;
      this.tubeMat.emissive.setRGB(0.25 * k, 0.18 * k, 0.02);
    } else {
      this.ringMat.color.set('#7ef0d0');
      this.glow.material.color.set('#7ef0d0');
      this.glow.material.opacity = 0.45 + 0.35 * Math.sin(t * 3);
      this.tubeMat.emissive.setRGB(0, 0, 0);
    }
  }

  /** Allibera la Bessona (s'acaba la fase). */
  release() {
    this.attached = null;
  }
}
