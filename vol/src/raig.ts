/**
 * El raig paralitzant (el que abans eren els canons). Mentre mantens el clic, una línia escombra la pantalla per l'eix X
 * i, quan troba un blanc, una altra per l'eix Y; quan totes dues hi són, el blanc queda fixat, i en deixar anar el clic
 * el raig hi va dret (no falla). Una guarda queda congelada uns segons (no es destrueix); una màquina (a les missions
 * amb armes: antenes, hangars, la torre...) perd vida. Ho fan servir l'espai (main.ts) i la superfície (atmosfera.ts).
 */
import * as THREE from 'three';
import type { Hud } from './hud';
import type { So } from './so';

/** Quants segons tarda cada línia a creuar la pantalla, i cada quant es pot tornar a disparar. */
const SWEEP_S = 0.8;
const EVERY_S = 1.2;
/** Una màquina perd, per raig, la força del raig (els canons d'abans: 2 a la Bessona, 3 a les fortes) per això. */
export const RAY_MACHINE_DMG = 20;

/** Un blanc que el raig pot fixar ara: `id` el reconeix d'un fotograma a l'altre. */
export interface RayCand {
  id: object;
  pos: THREE.Vector3;
}

export class RayScanner {
  held = false;
  phase: 'x' | 'y' | 'lock' = 'x';
  private sx = -1;
  private sy = 1;
  private target: object | null = null;
  /** L'últim blanc on ha disparat: si encara hi és, el clic següent el busca ja per l'eix Y (per a les màquines, que aguanten més d'un raig). */
  private last: object | null = null;
  private ready = 0;
  private beam: { mesh: THREE.Mesh; until: number; to: THREE.Vector3 } | null = null;

  reset() {
    this.held = false;
    this.target = this.last = null;
    this.ready = 0;
  }

  /** On es veu un punt a la pantalla (−1..1), si és davant i dins. */
  private static screen(pos: THREE.Vector3, cam: THREE.Camera) {
    const v = pos.clone().project(cam);
    return v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 ? v : null;
  }

  /**
   * Un pas: `hold`, el clic premut (i el raig es pot fer servir); `cands`, els blancs que es poden fixar ara. Torna el
   * blanc on s'ha disparat (en deixar anar el clic amb un blanc fixat), o null.
   */
  update(hold: boolean, cands: RayCand[], cam: THREE.Camera, dt: number, now: number, so: So): RayCand | null {
    const find = (id: object | null) => (id ? cands.find((c) => c.id === id) ?? null : null);
    if (!hold) {
      const t = this.held && this.phase === 'lock' ? find(this.target) : null;
      this.held = false;
      this.target = null;
      if (t) {
        this.ready = now + EVERY_S;
        this.last = t.id;
      }
      return t;
    }
    if (!this.held) {
      if (now < this.ready) return null;
      this.held = true;
      Object.assign(this, { phase: 'x', sx: -1, sy: 1, target: null });
      const again = find(this.last);
      const v = again && RayScanner.screen(again.pos, cam);
      if (again && v) Object.assign(this, { phase: 'y', target: again.id, sx: v.x });
    }
    const step = (2 / SWEEP_S) * dt;
    // El blanc trobat s'ha perdut (fora de la pantalla, darrere una roca, congelat): torna a començar.
    const tc = find(this.target);
    const tv = tc ? RayScanner.screen(tc.pos, cam) : null;
    if (this.phase !== 'x' && !tv) Object.assign(this, { phase: 'x', sx: -1, sy: 1, target: null });
    if (this.phase === 'x') {
      const prev = this.sx;
      this.sx += step;
      let best: RayCand | null = null, by = Infinity;
      for (const c of cands) {
        const v = RayScanner.screen(c.pos, cam);
        if (v && v.x >= prev && v.x <= this.sx && Math.abs(v.y) < by) {
          by = Math.abs(v.y);
          best = c;
        }
      }
      if (best) {
        Object.assign(this, { phase: 'y', target: best.id, sy: 1 });
        so.sweep(1);
      } else if (this.sx > 1) {
        this.sx = -1;
        so.sweep(0);
      }
    } else if (this.phase === 'y' && tv) {
      this.sx = tv.x;
      const prev = this.sy;
      this.sy -= step;
      if (tv.y <= prev && tv.y >= this.sy) {
        this.phase = 'lock';
        this.sy = tv.y;
        so.lock();
      } else if (this.sy < -1) this.sy = 1;
    } else if (this.phase === 'lock' && tv) {
      this.sx = tv.x;
      this.sy = tv.y;
    }
    return null;
  }

  /** L'escàner, a la pantalla (`on`: si s'ha de veure). */
  draw(hud: Hud, cam: THREE.Camera, cands: RayCand[], w: number, h: number, on: boolean) {
    if (!this.held || !on) return hud.scan(null);
    const tc = this.target ? cands.find((c) => c.id === this.target) : null;
    const tv = tc ? RayScanner.screen(tc.pos, cam) : null;
    const px = (x: number) => ((x + 1) / 2) * w, py = (y: number) => ((1 - y) / 2) * h;
    hud.scan({ phase: this.phase, x: px(this.sx), y: py(this.sy), box: tv ? { x: px(tv.x), y: py(tv.y) } : null });
  }

  /** El raig que es veu: de la nau fins al blanc, una estona (a l'escena `scene`). */
  shoot(scene: THREE.Scene, to: THREE.Vector3, now: number) {
    if (!this.beam || this.beam.mesh.parent !== scene) {
      const geo = new THREE.CylinderGeometry(0.35, 0.35, 1, 6, 1, true);
      geo.translate(0, 0.5, 0);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.beam?.mesh.removeFromParent();
      scene.add(mesh);
      this.beam = { mesh, until: 0, to: to.clone() };
    }
    this.beam.until = now + 0.35;
    this.beam.to.copy(to);
  }

  /** El raig s'esvaeix. `from`: el morro de la nau. */
  updateBeam(from: THREE.Vector3, now: number, alive: boolean) {
    const b = this.beam;
    if (!b) return;
    const left = b.until - now;
    b.mesh.visible = left > 0 && alive;
    if (!b.mesh.visible) return;
    const dir = b.to.clone().sub(from);
    const k = 1 + (0.35 - left) * 4;
    b.mesh.position.copy(from);
    b.mesh.scale.set(k, dir.length(), k);
    b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, left / 0.35) * 0.9;
  }
}
