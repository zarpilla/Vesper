import * as THREE from 'three';

/**
 * La presentació d'una missió, abans de començar-la (uns 5 segons): la càmera surt d'on és, s'atansa de cop al lloc de
 * la missió (un zoom molt ràpid) i després s'hi va acostant a poc a poc, amb el títol a sota. Es pot saltar.
 */
export interface Shot {
  /** On mira la càmera al final: el lloc de la missió. */
  target: THREE.Vector3;
  /** La mida del que s'hi veu (en metres, més o menys el radi): decideix a quina distància s'acaba. */
  size: number;
  /** Per on arriba la càmera (si no, d'on és ara). */
  from?: THREE.Vector3;
  kicker: string;
  title: string;
  line?: string;
  /** Coses que només hi són durant la presentació (p. ex. les xucladores que vindran): es treuen en acabar. */
  props?: THREE.Object3D[];
}

const ZOOM = 0.7;
const LENGTH = 5;
const TITLE_AT = 1.1;
/** La fosa a negre del final (i, després, el joc surt del negre). */
const FADE = 0.45;

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);

export class Presentation {
  private shot: Shot | null = null;
  private done: (() => void) | null = null;
  private t = 0;
  private ending = -1;
  private readonly p0 = new THREE.Vector3();
  private readonly p1 = new THREE.Vector3();
  private readonly p2 = new THREE.Vector3();
  private readonly look1 = new THREE.Vector3();
  private readonly look2 = new THREE.Vector3();
  private readonly q0 = new THREE.Quaternion();
  private fov0 = 60;
  private readonly el: HTMLElement;
  /** (una càmera de mentida, per saber cap on ha de mirar: `lookAt` d'una càmera ja mira pel −z) */
  private readonly aim = new THREE.PerspectiveCamera();

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly scene: THREE.Scene,
    root: HTMLElement,
  ) {
    this.el = root;
    const skip = (e: Event) => {
      if (!this.shot) return;
      e.preventDefault();
      e.stopPropagation();
      this.skip();
    };
    root.addEventListener('pointerdown', skip);
    window.addEventListener('keydown', (e) => {
      if (this.shot && !e.repeat) skip(e);
    }, true);
  }

  get playing() {
    return !!this.shot;
  }

  play(s: Shot, done: () => void) {
    this.shot = s;
    this.done = done;
    this.t = 0;
    this.ending = -1;
    const cam = this.camera;
    this.fov0 = cam.fov;
    this.q0.copy(cam.quaternion);
    const target = s.target;
    const from = (s.from ?? cam.position).clone();
    // Si ja s'és a prop, la càmera fa un pas enrere: que el zoom es vegi.
    const dir = target.clone().sub(from);
    if (dir.lengthSq() < 1) dir.set(0, 0, -1);
    if (dir.length() < s.size * 6) from.copy(target).addScaledVector(dir.normalize(), -s.size * 6);
    dir.copy(target).sub(from).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(dir, up);
    if (right.lengthSq() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const d = s.size * 1.6;
    this.p0.copy(from);
    this.p1.copy(target).addScaledVector(dir, -d).addScaledVector(right, d * 0.55).addScaledVector(up, d * 0.3);
    this.p2.copy(target).addScaledVector(dir, -d * 0.78).addScaledVector(right, d * 0.3).addScaledVector(up, d * 0.16);
    this.look1.copy(target);
    // (al final mira una mica més enllà, cap on va la missió: el pla no queda quiet al centre)
    this.look2.copy(target).addScaledVector(dir, s.size * 0.25).addScaledVector(right, -s.size * 0.1);
    for (const o of s.props ?? []) this.scene.add(o);
    $('presk').textContent = s.kicker;
    $('prest').textContent = s.title;
    $('presl').textContent = s.line ?? '';
    this.el.classList.remove('hidden', 'out');
    this.el.classList.remove('on');
  }

  /** Salta al final (amb una fosa curta). */
  skip() {
    if (this.shot && this.ending < 0) this.ending = this.t;
  }

  /** Mou la càmera; torna fals quan ja s'ha acabat. */
  step(dt: number): boolean {
    const s = this.shot;
    if (!s) return false;
    this.t += Math.min(dt, 0.1);
    const t = this.t;
    const cam = this.camera;
    if (t < ZOOM) {
      const u = easeOut(t / ZOOM);
      cam.position.lerpVectors(this.p0, this.p1, u);
      this.aim.position.copy(cam.position);
      this.aim.lookAt(this.look1);
      // (el gir, més de pressa que el viatge: de seguida mira on va)
      cam.quaternion.copy(this.q0).slerp(this.aim.quaternion, Math.min(1, t / (ZOOM * 0.45)));
      cam.fov = this.fov0 + (42 - this.fov0) * u;
    } else {
      const u = Math.min(1, (t - ZOOM) / (LENGTH - ZOOM));
      cam.position.lerpVectors(this.p1, this.p2, u);
      cam.lookAt(this.look1.clone().lerp(this.look2, u));
      cam.fov = 42 + (36 - 42) * u;
    }
    cam.updateProjectionMatrix();
    if (t > TITLE_AT) this.el.classList.add('on');
    const end = this.ending >= 0 ? this.ending + FADE : LENGTH;
    if (t > end - FADE) $('presblack').classList.add('on');
    if (t < end) return true;
    this.finish();
    return false;
  }

  private finish() {
    const s = this.shot!;
    for (const o of s.props ?? []) this.scene.remove(o);
    this.camera.fov = this.fov0;
    this.camera.updateProjectionMatrix();
    this.shot = null;
    this.el.classList.add('hidden');
    this.el.classList.remove('on', 'out');
    const d = this.done;
    this.done = null;
    d?.();
    // (ja amb la càmera de vol: el negre s'aclareix, a poc a poc)
    requestAnimationFrame(() => requestAnimationFrame(() => $('presblack').classList.remove('on')));
  }
}

function $(id: string) {
  return document.getElementById(id)!;
}
