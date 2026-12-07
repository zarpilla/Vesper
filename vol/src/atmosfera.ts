/**
 * Entrar i sortir de l'atmosfera d'un planeta (prototip: la Lluna Tèbia). Des de l'espai, a prop de la lluna i sense
 * cap missió en marxa, E (o baixar massa) comença l'entrada: la nau s'hi encara, s'escalfa (el plasma a la vora de
 * la pantalla) i tot es torna blanc; mentre és blanc, es canvia d'escena a la superfície (superficie.ts), on s'arriba
 * per sobre dels núvols. Per sortir, es puja per sobre de `SOSTRE`: blanc un altre cop, i de nou a l'espai, a sobre
 * d'on s'havia entrat.
 *
 * Amb `?superficie=lluna-tebia` es comença directament a la superfície; `?nuvols=0`, la lluna seca. A dins, `V`
 * canvia d'una a l'altra (només per al prototip).
 */
import * as THREE from 'three';
import type { Hud } from './hud';
import type { Frame, Input } from './input';
import type { Ship } from './ships';
import { steer } from './ships';
import type { So } from './so';
import { Superficie } from './superficie';
import type { World } from './world';
import { glowSprite } from './world';

const PARAMS = new URLSearchParams(location.search);
/** `?superficie=lluna-tebia`: començar a la superfície. */
export const PROVA_SUPERFICIE = PARAMS.get('superficie');
const NUVOLS = PARAMS.get('nuvols') !== '0';
const LLUNA = 'Lluna Tèbia';
const ENTRADA_S = 2.6;
const SORTIDA_S = 1.2;

export interface AtmosferaHost {
  readonly player: Ship;
  readonly world: World;
  readonly camera: THREE.PerspectiveCamera;
  readonly hud: Hud;
  readonly so: So;
  readonly input: Input;
  /** Es pot entrar (cap missió en marxa). */
  readonly lliure: boolean;
  /** «Prem E» (o el botó del comandament). */
  readonly how: string;
  segueix(dt: number): void;
  sacseja(k: number): void;
  paraCreuer(): void;
  radio(now: number): void;
  /** En tornar a l'espai: l'objectiu de sempre. */
  restaura(): void;
}

export class Atmosfera {
  estat: 'fora' | 'entrant' | 'dins' | 'sortint' = 'fora';
  /** L'avís per a la jugadora, des de l'espai (o null). */
  avis: string | null = null;
  sup: Superficie | null = null;
  private t = 0;
  private blancFora = 0;
  private readonly normal = new THREE.Vector3();
  private readonly vel = document.createElement('div');
  private readonly plasma: THREE.Sprite;

  constructor(private readonly h: AtmosferaHost) {
    // El vel: el plasma a la vora i el blanc dels núvols (entre el 3D i el HUD).
    this.vel.id = 'atmos';
    Object.assign(this.vel.style, { position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0' });
    const hud = document.getElementById('hud');
    hud?.parentElement?.insertBefore(this.vel, hud);
    this.plasma = glowSprite('#ff9a5a', 30, 0.9);
    this.plasma.visible = false;
    h.world.scene.add(this.plasma);
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || e.repeat || this.estat !== 'dins' || !this.sup) return;
      this.sup.posaClima(!this.sup.nuvols);
      this.h.hud.banner(this.sup.nuvols ? 'Prototip: la lluna amb núvols (V)' : 'Prototip: la lluna seca (V)');
      setTimeout(() => this.h.hud.banner(null), 1600);
    });
  }

  /** A la superfície (també mentre se'n surt): main.ts hi delega el pas sencer. */
  get dins(): boolean {
    return this.estat === 'dins' || this.estat === 'sortint';
  }

  /** L'escena que cal dibuixar (la de la superfície, si s'hi és). */
  get escena(): THREE.Scene | null {
    return this.dins ? this.sup!.scene : null;
  }

  private get lluna() {
    return this.h.world.planetes.find((p) => p.nom === LLUNA)!;
  }

  private pinta(plasma: number, blanc: number) {
    const c = this.sup?.nuvols === false || (!this.sup && !NUVOLS) ? '214,196,200' : '236,231,243';
    this.vel.style.opacity = `${Math.max(plasma, blanc) > 0.001 ? 1 : 0}`;
    this.vel.style.background =
      `radial-gradient(ellipse at 50% 50%, rgba(${c},${blanc}) 0%, rgba(${c},${blanc}) 45%, ` +
      `rgba(255,${Math.round(150 + 80 * blanc)},${Math.round(90 + 140 * blanc)},${Math.max(blanc, plasma * 0.85)}) 100%)`;
  }

  /**
   * A l'espai, cada pas (abans de moure les naus): l'avís per entrar, i l'entrada mateixa (la nau va sola cap a la
   * lluna). Torna true mentre entra (main.ts no deixa pilotar).
   */
  espai(dt: number, activa: boolean): boolean {
    const p = this.h.player, pl = this.lluna;
    this.avis = null;
    if (this.blancFora > 0) {
      this.blancFora = Math.max(0, this.blancFora - dt / 1.2);
      this.pinta(0, this.blancFora);
    }
    if (this.estat === 'fora') {
      const d = p.pos.distanceTo(pl.pos);
      if (!p.alive || !this.h.lliure || d > pl.r * 1.3) return false;
      if (activa || d < pl.r * 1.08) {
        this.estat = 'entrant';
        this.t = 0;
        this.h.paraCreuer();
        this.h.so.raig();
        this.h.hud.banner('Entrada a l\'atmosfera');
        return true;
      }
      this.avis = `${LLUNA} · ${this.h.how} per entrar a l'atmosfera`;
      return false;
    }
    if (this.estat !== 'entrant') return false;
    this.t += dt;
    const k = this.t / ENTRADA_S;
    steer(p, pl.pos);
    p.controls.throttle = 0.7;
    p.controls.boost = false;
    p.limit = Math.min(p.limit, 0.7);
    const d = p.pos.distanceTo(pl.pos);
    if (d < pl.r + 60) {
      const n = p.pos.clone().sub(pl.pos).normalize();
      p.pos.copy(pl.pos).addScaledVector(n, pl.r + 60);
    }
    const plasma = THREE.MathUtils.smoothstep(k, 0.05, 0.6);
    const blanc = THREE.MathUtils.smoothstep(k, 0.6, 1);
    this.pinta(plasma, blanc);
    this.plasma.visible = true;
    this.plasma.position.copy(p.pos).addScaledVector(p.forward(), p.spec.radius * 2);
    this.plasma.scale.setScalar(8 + 30 * plasma);
    this.h.sacseja(0.25 * plasma);
    this.avis = 'Entrant a l\'atmosfera…';
    if (this.t >= ENTRADA_S) this.entra();
    return true;
  }

  /** A la superfície: es canvia d'escena (la nau hi passa) i s'arriba per sobre dels núvols. */
  entra() {
    const p = this.h.player, pl = this.lluna;
    this.normal.copy(p.pos).sub(pl.pos).normalize();
    if (this.normal.lengthSq() < 0.5) this.normal.set(0, 1, 0);
    this.sup ??= new Superficie(NUVOLS);
    this.sup.scene.add(p.obj);
    this.sup.entra(p);
    this.plasma.visible = false;
    this.estat = 'dins';
    this.t = 0;
    this.h.camera.position.copy(p.pos).add(new THREE.Vector3(0, 6, 18).applyQuaternion(p.obj.quaternion));
    this.h.camera.quaternion.copy(p.obj.quaternion);
    this.h.hud.banner(null);
    this.h.hud.objective('Lluna Tèbia (prototip) · aterra a la plataforma de la Vila Tèbia');
    document.getElementById('radar')?.classList.add('hidden');
  }

  /** Un pas a la superfície, sencer (també el dibuix). */
  step(dt: number, f: Frame, now: number, renderer: THREE.WebGLRenderer | null) {
    const sup = this.sup!, p = this.h.player, cam = this.h.camera;
    this.t += dt;
    if (p.alive) Object.assign(p.controls, { pitch: f.pitch, yaw: f.yaw, roll: f.roll, throttle: f.throttle, boost: f.boost, fire: false });
    p.limit = 1;
    const r = sup.step(dt, now, p, f);
    if (r.xoc > 0) {
      this.h.so.cop();
      this.h.sacseja(r.xoc);
      this.h.hud.hurt();
    }
    if (r.aterra) {
      this.h.so.aterra();
      this.h.input.throttle = 0;
    }
    if (!p.alive) {
      // (prototip: la nau es torna a posar a dalt, sencera)
      p.revive();
      sup.entra(p);
      this.h.hud.banner('T\'has estavellat: tornes a dalt');
      setTimeout(() => this.h.hud.banner(null), 1800);
    }
    if (this.estat === 'dins' && r.surt) {
      this.estat = 'sortint';
      this.t = 0;
    }
    let blanc = this.estat === 'dins' ? Math.max(0, 1 - this.t / 1.6) : Math.min(1, this.t / SORTIDA_S);
    if (this.estat === 'sortint' && this.t >= SORTIDA_S) {
      this.surt();
      blanc = 1;
    }
    this.pinta(0, blanc);
    if (!this.dins) return;

    this.h.hud.prompt(this.estat === 'sortint' ? 'Sortint a l\'espai…' : r.avis);
    this.h.segueix(dt);
    sup.limitaCamera(cam);
    sup.update(dt, cam);
    this.h.radio(now);
    const w = innerWidth, hh = innerHeight;
    this.h.hud.bars(p.shield / p.spec.shield, p.hull / p.spec.hull, p.boostEnergy, p.speed, p.controls.throttle);
    this.h.hud.markers([{ pos: sup.pad, label: 'Vila Tèbia', cls: 'desti' }], cam, p.pos, w, hh);
    this.h.hud.crosshair(p.pos.clone().addScaledVector(p.forward(), 300), cam, w, hh, false);
    const m = this.h.input.mouse, rr = Math.min(w, hh) * 0.38;
    this.h.hud.mouseReticle(this.h.input.mouseSteer && m.active && this.h.input.device === 'teclat' ? w / 2 + m.x * rr : null, hh / 2 + m.y * rr);
    this.h.so.continu({ gas: p.controls.throttle, vel: p.speed, turbo: p.boosting, creuer: false, aire: false, tensio: 0 });
    renderer?.render(sup.scene, cam);
  }

  /** De nou a l'espai, a sobre d'on s'havia entrat, allunyant-se de la lluna. */
  private surt() {
    const p = this.h.player, pl = this.lluna;
    this.h.world.scene.add(p.obj);
    const pos = pl.pos.clone().addScaledVector(this.normal, pl.r * 1.4);
    p.place(pos, pos.clone().add(this.normal));
    p.speed = 60;
    this.estat = 'fora';
    this.blancFora = 1;
    this.h.camera.position.copy(p.pos).add(new THREE.Vector3(0, 6, 18).applyQuaternion(p.obj.quaternion));
    this.h.camera.quaternion.copy(p.obj.quaternion);
    this.h.restaura();
    document.getElementById('radar')?.classList.remove('hidden');
  }
}
