/**
 * Les persones de l'hangar, en 3D: figures fosques, dretes a terra al costat de la plataforma, retallades a contrallum
 * amb el color del personatge (un shader de vora, com si el llum del moll els vingués de darrere). Cadascú una mica
 * diferent (alçada, amplada, abric, barret, com té els braços), sempre igual per al mateix personatge. Respiren i es
 * gronxen una mica.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
uniform vec3 rim;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  float f = pow(1.0 - max(dot(n, normalize(vV)), 0.0), 2.6);
  vec3 base = vec3(0.025, 0.02, 0.05) + vec3(0.05, 0.045, 0.07) * max(n.y, 0.0);
  gl_FragColor = vec4(base + rim * f * 1.5, 1.0);
}`;

/** Un número de 0 a 1 per a cada personatge i cada tret (sempre el mateix). */
function hash(who: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (const c of who) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);

/** Una persona (en metres: d'1,6 a 1,85 d'alçada, amb els peus a y = 0). */
export class Person {
  readonly group = new THREE.Group();
  private readonly chest: THREE.Object3D;
  private readonly phase: number;
  /** Fins on arriba el cap (per posar-hi el nom a sobre). */
  readonly top: number;
  /** L'alçada, respecte d'1,75 m (l'escala del grup). */
  readonly k: number;

  constructor(readonly who: string, color: string) {
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { rim: { value: new THREE.Color(color) } }, side: THREE.DoubleSide });
    const add = (geo: THREE.BufferGeometry, x: number, y: number, z = 0, parent: THREE.Object3D = this.group) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.userData.who = who;
      parent.add(m);
      return m;
    };
    const tall = 1.6 + hash(who, 1) * 0.25, wide = 0.9 + hash(who, 2) * 0.25;
    const coat = hash(who, 3) < 0.5, hat = hash(who, 4) < 0.35, akimbo = hash(who, 5) < 0.4;
    const k = (this.k = tall / 1.75);
    this.phase = hash(who, 6) * 10;
    // Les cames, una mica obertes.
    for (const s of [-1, 1]) {
      const leg = add(capsule(0.072, 0.72), s * 0.1 * wide, 0.47);
      leg.rotation.z = s * 0.04;
    }
    // El tors (pit i malucs), que respira; amb abric, una faldilla llarga fins als genolls.
    this.chest = new THREE.Group();
    this.chest.position.y = 1.18;
    this.group.add(this.chest);
    const torso = add(capsule(0.16, 0.36), 0, 0, 0, this.chest);
    torso.scale.set(wide * 1.05, 1, 0.62);
    const hips = add(capsule(0.15, 0.12), 0, 0.9);
    hips.scale.set(wide, 1, 0.65);
    if (coat) {
      const skirt = add(new THREE.CylinderGeometry(0.19 * wide, 0.27 * wide, 0.72, 14, 1, true), 0, 0.68);
      skirt.scale.z = 0.7;
    }
    // Els braços: penjant, o un amb la mà al maluc.
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.22 * wide, 0.2, 0);
      this.chest.add(arm);
      const bent = akimbo && s > 0;
      add(capsule(0.05, 0.26), 0, -0.17, 0, arm);
      arm.rotation.z = s * (bent ? 0.55 : 0.08);
      const lower = add(capsule(0.045, 0.24), 0, -0.45, 0, arm);
      if (bent) {
        lower.position.set(-s * 0.1, -0.4, 0.02);
        lower.rotation.z = -s * 1.4;
      }
    }
    // El coll, el cap i, de vegades, un barret.
    add(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), 0, 1.5);
    const head = add(new THREE.SphereGeometry(0.105, 14, 10), 0, 1.63);
    head.scale.set(0.95, 1.1, 1);
    let top = 1.76;
    if (hat) {
      add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 18), 0, 1.71);
      add(new THREE.CylinderGeometry(0.1, 0.11, 0.12, 14), 0, 1.78);
      top = 1.85;
    }
    this.group.add(feetShadow());
    this.group.scale.setScalar(k);
    this.top = top * k;
  }

  update(now: number) {
    const t = now + this.phase;
    this.chest.scale.y = 1 + Math.sin(t * 1.7) * 0.012;
    this.group.rotation.z = Math.sin(t * 0.6) * 0.012;
  }
}

/**
 * On es posen, al costat de la plataforma (en unitats de l'hangar: la nau fa 1,6 de llarg i gira al mig, així que
 * escombra un cercle d'1,13 de radi com a molt; les persones, a més d'1,3 del centre).
 */
export const SPOTS: [number, number][] = [
  [-1.1, 0.75],
  [-1.45, 0.3],
  [-0.6, 1.2],
];

/** Una ombra suau als peus (es comparteix). */
let shadowMat: THREE.MeshBasicMaterial | null = null;
function feetShadow(): THREE.Mesh {
  if (!shadowMat) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,0.6)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), shadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  return m;
}
