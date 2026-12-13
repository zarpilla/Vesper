/** Trets i explosions, amb grups de peces reutilitzades (res no es crea durant el joc). */
import * as THREE from 'three';
import { quality } from './quality';
import { BOLT_SPEED } from './ships';
import type { Ship } from './ships';
import { glowTex } from './world';

interface Bolt {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  owner: Ship | null;
  dmg: number;
}

const Z = new THREE.Vector3(0, 0, 1);

export class Weapons {
  private readonly bolts: Bolt[] = [];
  private readonly prev = new THREE.Vector3();
  private readonly seg = new THREE.Vector3();
  private readonly rel = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(0.35, 0.35, 8);
    const mats = {
      junta: new THREE.MeshBasicMaterial({ color: '#9ff7e0' }),
      draga: new THREE.MeshBasicMaterial({ color: '#ff6a5a' }),
    };
    for (let i = 0; i < 260; i++) {
      const mesh = new THREE.Mesh(geo, i % 2 ? mats.draga : mats.junta);
      mesh.visible = false;
      scene.add(mesh);
      this.bolts.push({ mesh, vel: new THREE.Vector3(), life: 0, owner: null, dmg: 0 });
    }
  }

  fire(ship: Ship, dir: THREE.Vector3) {
    const wantOdd = ship.equip === 'draga';
    const b = this.bolts.find((x, i) => x.life <= 0 && i % 2 === (wantOdd ? 1 : 0));
    if (!b) return;
    ship.gun = -ship.gun;
    const muzzle = new THREE.Vector3();
    if (ship.muzzles.length) ship.muzzles[ship.gun > 0 ? 0 : ship.muzzles.length - 1]!.getWorldPosition(muzzle);
    else ship.obj.localToWorld(muzzle.set(ship.kind === 'guard' ? 0 : ship.gun * 1.6, -0.1, -4));
    b.mesh.position.copy(muzzle);
    b.mesh.quaternion.setFromUnitVectors(Z, dir);
    b.vel.copy(dir).multiplyScalar(BOLT_SPEED).add(ship.vel);
    b.life = 1.5;
    b.owner = ship;
    b.dmg = ship.spec.damage;
    b.mesh.visible = true;
  }

  /** `cap`: si un tret topa amb alguna cosa (una roca, la Draga) entre dos punts, s'hi queda. */
  /**
   * `cap`: si un tret topa amb alguna cosa (una roca, la Draga) entre dos punts, s'hi queda. `targets`: esferes que
   * reben els trets de la jugadora (els hangars, les antenes); es miren abans que `cap`, perquè són a les parets.
   */
  update(
    dt: number,
    ships: Ship[],
    onHit: (target: Ship, bolt: { owner: Ship | null; dmg: number }, at: THREE.Vector3) => void,
    cap?: (a: THREE.Vector3, b: THREE.Vector3, bolt: { owner: Ship | null; dmg: number }) => boolean,
    targets?: { pos: THREE.Vector3; radius: number; owner: Ship; hit: (dmg: number, at: THREE.Vector3) => void }[],
  ) {
    for (const b of this.bolts) {
      if (b.life <= 0) continue;
      b.life -= dt;
      this.prev.copy(b.mesh.position);
      b.mesh.position.addScaledVector(b.vel, dt);
      this.seg.subVectors(b.mesh.position, this.prev);
      const len2 = this.seg.lengthSq();
      for (const bl of targets ?? []) {
        if (b.owner !== bl.owner) continue;
        this.rel.subVectors(bl.pos, this.prev);
        const t = THREE.MathUtils.clamp(this.rel.dot(this.seg) / len2, 0, 1);
        const closest = this.prev.clone().addScaledVector(this.seg, t);
        if (closest.distanceToSquared(bl.pos) < bl.radius * bl.radius) {
          bl.hit(b.dmg, closest);
          b.life = 0;
          break;
        }
      }
      if (b.life <= 0) {
        b.mesh.visible = false;
        continue;
      }
      if (cap && cap(this.prev, b.mesh.position, b)) {
        b.life = 0;
        b.mesh.visible = false;
        continue;
      }
      for (const s of ships) {
        if (!s.alive || !b.owner || s.equip === b.owner.equip) continue;
        this.rel.subVectors(s.pos, this.prev);
        const t = THREE.MathUtils.clamp(this.rel.dot(this.seg) / len2, 0, 1);
        const closest = this.prev.clone().addScaledVector(this.seg, t);
        if (closest.distanceToSquared(s.pos) < s.spec.radius * s.spec.radius) {
          onHit(s, b, closest);
          b.life = 0;
          break;
        }
      }
      if (b.life <= 0) b.mesh.visible = false;
    }
  }

  clear() {
    for (const b of this.bolts) {
      b.life = 0;
      b.mesh.visible = false;
    }
  }
}

interface Fx {
  sprite: THREE.Sprite;
  life: number;
  max: number;
  size: number;
  grow: number;
  vel: THREE.Vector3;
}

export class Effects {
  private readonly pool: Fx[] = [];

  /** `onBoom`: cada explosió, per a l'ona del postprocés. */
  constructor(scene: THREE.Scene, private readonly onBoom?: (pos: THREE.Vector3, size: number) => void) {
    for (let i = 0; i < 160; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      const sprite = new THREE.Sprite(m);
      sprite.visible = false;
      scene.add(sprite);
      this.pool.push({ sprite, life: 0, max: 1, size: 1, grow: 1, vel: new THREE.Vector3() });
    }
  }

  spawn(pos: THREE.Vector3, color: THREE.ColorRepresentation, size: number, life: number, grow = 2, vel?: THREE.Vector3) {
    const f = this.pool.find((x) => x.life <= 0);
    if (!f) return;
    f.sprite.position.copy(pos);
    f.sprite.material.color.set(color);
    f.life = f.max = life;
    f.size = size;
    f.grow = grow;
    f.vel.copy(vel ?? new THREE.Vector3());
    f.sprite.visible = true;
  }

  explosion(pos: THREE.Vector3, size: number) {
    this.onBoom?.(pos, size);
    this.spawn(pos, '#ffffff', size * 1.2, 0.35, 2.5);
    this.spawn(pos, '#ffb27a', size * 2, 0.9, 2.2);
    this.spawn(pos, '#e0564a', size * 2.6, 1.4, 1.8);
    // (les espurnes, segons la qualitat: vegeu quality.ts)
    for (let i = 0, n = Math.round(10 * quality.spec.particles); i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(size * (4 + Math.random() * 6));
      this.spawn(pos, i % 2 ? '#ffb27a' : '#ff6a5a', size * 0.5, 0.6 + Math.random() * 0.8, 0.5, v);
    }
  }

  update(dt: number) {
    for (const f of this.pool) {
      if (f.life <= 0) continue;
      f.life -= dt;
      const k = 1 - f.life / f.max;
      f.sprite.position.addScaledVector(f.vel, dt);
      f.sprite.scale.setScalar(f.size * (1 + k * f.grow));
      f.sprite.material.opacity = Math.max(0, 1 - k);
      if (f.life <= 0) f.sprite.visible = false;
    }
  }
}
