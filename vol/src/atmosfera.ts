/**
 * Entrar i sortir de l'atmosfera d'un planeta (prototip: la Lluna Tèbia). Des de l'espai, a prop de la lluna i sense
 * cap missió en marxa, E (o baixar massa) comença l'entrada: la nau s'hi encara, s'escalfa (el plasma a la vora de
 * la pantalla) i tot es torna blanc; mentre és blanc, es canvia d'escena a la superfície (superficie.ts), on s'arriba
 * per sobre dels núvols. Per sortir, es puja per sobre de `SOSTRE`: blanc un altre cop, i de nou a l'espai, a sobre
 * d'on s'havia entrat.
 *
 * Es baixa al planeta amb superfície (game/surfaces/) més a prop: la Lluna Tèbia o Aqua; una superfície a la vegada.
 * Amb `?surface=tebia` (o `aqua`) es comença directament a la superfície; `?clouds=0`, la lluna seca. A dins, `V`
 * canvia d'una a l'altra (només per provar).
 */
import type { Painter } from './postproces';
import * as THREE from 'three';
import type { Hud } from './hud';
import type { Frame, Input } from './input';
import type { Ship } from './ships';
import { steer } from './ships';
import { t } from './text';
import type { So } from './so';
import { Effects, Weapons } from './combat';
import { Surface, SURFACE_PLANETS, TerrainPrep, type Pad } from './superficie';
import { RAY_MACHINE_DMG, RayScanner, type RayCand } from './raig';
import type { World } from './world';
import { glowSprite } from './world';

const PARAMS = new URLSearchParams(location.search);
/** `?surface=tebia` (o `aqua`): començar a la superfície. */
export const TEST_SURFACE = PARAMS.get('surface');
const CLOUDS = PARAMS.get('clouds') !== '0';
/** On es baixa per defecte (i amb `?surface=` sense un planeta que en tingui: `lluna-tebia`, d'abans). */
const FIRST = TEST_SURFACE && SURFACE_PLANETS.includes(TEST_SURFACE) ? TEST_SURFACE : 'tebia';
const ENTRY_S = 2.6;
/** Si el terreny de la superfície (`TerrainPrep`) encara no és fet en acabar l'entrada, com a molt quants segons més s'espera. */
const TERRAIN_WAIT_S = 6;
/** Com a molt, quant s'espera amb la pantalla blanca que els shaders de la superfície estiguin compilats. */
const COMPILE_MAX_MS = 4000;
const EXIT_S = 1.2;

export interface AtmosphereHost {
  readonly player: Ship;
  readonly world: World;
  readonly camera: THREE.PerspectiveCamera;
  readonly hud: Hud;
  readonly so: So;
  readonly input: Input;
  /** Es pot entrar: sense cap missió en marxa, o amb una que baixa a la superfície (`surface`). */
  readonly free: boolean;
  /** Amb una missió en marxa (l'objectiu és el de la missió, no el de passejar). */
  readonly inMission: boolean;
  /** De viatge cap a una missió acceptada (encara no començada): el nom del lloc on comença, o null (tasca 1097). */
  readonly tripPlace: string | null;
  /** Com és la lluna: amb núvols (true), seca (false), o la de sempre (null: `?clouds=0` la fa seca). */
  weather(): boolean | null;
  /** D'on s'arriba, si la missió ho diu (la draga de sal és lluny del port). */
  arrival(): { from: [number, number, number]; look: string } | null;
  /** El pes de la càrrega (1, sense). */
  load(): number;
  /** El que diu la missió a la superfície (p. ex. «Descarreguen l'aigua · 40%»), o null. */
  missionPrompt(): string | null;
  /** Es pot disparar (una missió amb armes, i una nau amb canons). */
  armed(): boolean;
  /** Si una plataforma es marca: les secretes, només si la missió d'ara hi porta. */
  padShown(pad: Pad): boolean;
  /** La torre de la Kessel ja va caure (en una partida d'abans): en tornar-hi, ja no hi és. */
  towerFallen(): boolean;
  /** «Prem E» (o el botó del comandament). */
  readonly how: string;
  follow(dt: number): void;
  shakeIt(k: number): void;
  /** L'ona d'una explosió, al postprocés (vegeu postproces.ts). */
  shock(pos: THREE.Vector3, size: number): void;
  stopCruise(reason?: string): void;
  radio(now: number): void;
  /** En tornar a l'espai: l'objectiu de sempre. */
  restore(): void;
  /**
   * Cada pas a la superfície: quants segons fa que la nau és aterrada a la plataforma de la vila (0, si no ho és), i si
   * s'ha premut «Activa». Hi pot obrir l'hangar de la vila; torna el text per a la jugadora (o null).
   */
  landedPad(seconds: number, active: boolean): string | null;
  /** Les troballes de la superfície (gotes, gravacions, l'antena): l'avís de sota (o null) i les marques del visor. */
  surfaceFinds(sup: Surface, dt: number, active: boolean): { warning: string | null; hint: string | null; marks: { pos: THREE.Vector3; label: string; cls: string }[] };
  /** Si la superfície encara és tancada (un pany: tasca 1112), per què; `tried`: s'ha premut «Activa». */
  closed(tried: boolean): string | null;
  /** El mapa de la superfície (Tab), si és obert: el dibuixa amb les marques del visor. */
  surfaceMap(sup: Surface, marks: { pos: THREE.Vector3; label: string; cls: string }[]): void;
  /** Compila en paral·lel els shaders d'una escena; es resol quan ja es poden fer servir sense esperar. */
  compile(scene: THREE.Scene): Promise<unknown>;
}

export class Atmosphere {
  state: 'outside' | 'entering' | 'inside' | 'leaving' = 'outside';
  /** L'avís per a la jugadora, des de l'espai (o null). */
  warning: string | null = null;
  sup: Surface | null = null;
  /** Els trets i les explosions a la superfície (a la seva escena). */
  private weapons: Weapons | null = null;
  private fx: Effects | null = null;
  /** El raig (a la superfície, contra la torre), i el que pot fixar ara. */
  private readonly ray = new RayScanner();
  private rayCands: RayCand[] = [];
  private t = 0;
  private targetOutside = 0;
  private readonly normal = new THREE.Vector3();
  private readonly vel = document.createElement('div');
  private readonly plasma: THREE.Sprite;
  /** El planeta d'on s'és més a prop (dels que tenen superfície): on es baixa. */
  private current = FIRST;
  /** El terreny que el worker fa per endavant, des que surt l'avís per entrar (vegeu `TerrainPrep`). */
  private prep: TerrainPrep | null = null;
  /**
   * Acabat d'arribar, es compilen els shaders de la superfície (amb la nau, que a l'escena nova en fa servir d'altres):
   * mentrestant la pantalla es queda blanca i no passa res. Si no, s'encallaria en començar a veure-s'hi.
   */
  private compiling = false;

  constructor(private readonly h: AtmosphereHost) {
    // El vel: el plasma a la vora i el blanc dels núvols (entre el 3D i el HUD).
    this.vel.id = 'atmos';
    Object.assign(this.vel.style, { position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0' });
    const hud = document.getElementById('hud');
    hud?.parentElement?.insertBefore(this.vel, hud);
    this.plasma = glowSprite('#ff9a5a', 30, 0.9);
    this.plasma.visible = false;
    h.world.scene.add(this.plasma);
    addEventListener('keydown', (e) => {
      // (només per provar, amb ?surface: en una partida, la V és la vista de la cabina)
      if (!TEST_SURFACE || e.code !== 'KeyV' || e.repeat || this.state !== 'inside' || !this.sup) return;
      this.sup.setWeather(!this.sup.clouds);
      this.h.hud.banner(t(this.sup.clouds ? 'ui.world.atmosphere.prototypeClouds' : 'ui.world.atmosphere.prototypeDry'));
      setTimeout(() => this.h.hud.banner(null), 1600);
    });
  }

  /** A la superfície (també mentre se'n surt): main.ts hi delega el pas sencer. */
  /** El raig ja ha fixat la torre (el pilot automàtic deixa anar el clic). */
  get rayLock(): boolean {
    return this.ray.held && this.ray.phase === 'lock';
  }

  get inside(): boolean {
    return this.state === 'inside' || this.state === 'leaving';
  }

  /** L'escena que cal dibuixar (la de la superfície, si s'hi és). */
  get scene(): THREE.Scene | null {
    return this.inside ? this.sup!.scene : null;
  }

  /** El planeta on es pot baixar: el que té superfície i és més a prop (la Lluna Tèbia, Aqua...). */
  get planet(): string {
    return this.current;
  }

  private get moon() {
    return this.h.world.planets.find((p) => p.id === this.current)!;
  }

  /** Tria el planeta amb superfície més a prop (a l'espai, sense entrar). */
  private nearest() {
    let best = this.current, bd = Infinity;
    for (const id of SURFACE_PLANETS) {
      const pl = this.h.world.planets.find((p) => p.id === id);
      if (!pl) continue;
      const d = this.h.player.pos.distanceTo(pl.pos) / pl.r;
      if (d < bd) [best, bd] = [id, d];
    }
    this.current = best;
  }

  private paint(plasma: number, target: number) {
    const c = this.sup?.clouds === false || (!this.sup && !CLOUDS) ? '214,196,200' : '236,231,243';
    this.vel.style.opacity = `${Math.max(plasma, target) > 0.001 ? 1 : 0}`;
    this.vel.style.background =
      `radial-gradient(ellipse at 50% 50%, rgba(${c},${target}) 0%, rgba(${c},${target}) 45%, ` +
      `rgba(255,${Math.round(150 + 80 * target)},${Math.round(90 + 140 * target)},${Math.max(target, plasma * 0.85)}) 100%)`;
  }

  /**
   * A l'espai, cada pas (abans de moure les naus): l'avís per entrar, i l'entrada mateixa (la nau va sola cap a la
   * lluna). Torna true mentre entra (main.ts no deixa pilotar).
   */
  space(dt: number, active: boolean): boolean {
    const p = this.h.player;
    this.warning = null;
    if (this.targetOutside > 0) {
      this.targetOutside = Math.max(0, this.targetOutside - dt / 1.2);
      this.paint(0, this.targetOutside);
    }
    if (this.state === 'outside') {
      this.nearest();
      const pl = this.moon;
      const d = p.pos.distanceTo(pl.pos);
      if (!p.alive || d > pl.r * 1.3) return false;
      // El creuer no t'hi porta: s'atura abans de l'atmosfera si hi vas de cara (la ruta cap a una missió pot passar
      // per la lluna). I no s'hi entra mai sense voler: només amb «Activa». A tocar de l'atmosfera, la nau hi rellisca.
      const inward = pl.pos.clone().sub(p.pos).normalize();
      if (p.cruising && p.forward().dot(inward) > 0.2) this.h.stopCruise(t(`ui.world.atmosphere.cruiseStop.${this.current}`));
      if (d < pl.r * 1.08) {
        p.pos.copy(pl.pos).addScaledVector(inward, -pl.r * 1.08);
        const vn = p.vel.dot(inward);
        if (vn > 0) p.vel.addScaledVector(inward, -vn);
      }
      if (!this.h.free) return false;
      const closed = this.h.closed(active);
      if (closed) {
        this.warning = closed;
        return false;
      }
      this.prepare();
      if (active) {
        this.state = 'entering';
        this.t = 0;
        this.h.stopCruise();
        this.h.so.beam();
        this.h.hud.banner(t('ui.world.atmosphere.entry'));
        return true;
      }
      this.warning = t('ui.world.atmosphere.enterPrompt', { planet: t(`planets.${this.current}`), how: this.h.how });
      return false;
    }
    if (this.state !== 'entering') return false;
    const pl = this.moon;
    this.prepare();
    this.t += dt;
    const k = this.t / ENTRY_S;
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
    const target = THREE.MathUtils.smoothstep(k, 0.6, 1);
    this.paint(plasma, target);
    this.plasma.visible = true;
    this.plasma.position.copy(p.pos).addScaledVector(p.forward(), p.spec.radius * 2);
    this.plasma.scale.setScalar(8 + 30 * plasma);
    this.h.shakeIt(0.25 * plasma);
    this.warning = t('ui.world.atmosphere.entering');
    // (amb el blanc ja posat, s'espera el terreny, si no és fet: vegeu `prepare`)
    if (this.t >= ENTRY_S && (!this.prep || this.prep.done || this.t >= ENTRY_S + TERRAIN_WAIT_S)) this.enter();
    return true;
  }

  /**
   * El terreny de la superfície on es pot baixar, fet per endavant en un altre fil (si no és la que ja hi ha): des que
   * surt l'avís per entrar, perquè hi hagi temps. Si se'n va sense entrar, no passa res (el de l'altra lluna es llença).
   */
  private prepare() {
    if (this.sup?.planet === this.current || this.prep?.planet === this.current) return;
    this.prep = new TerrainPrep(this.current, this.h.weather() ?? CLOUDS);
  }

  /** A la superfície: es canvia d'escena (la nau hi passa) i s'arriba per sobre dels núvols. */
  enter() {
    const p = this.h.player, pl = this.moon;
    this.normal.copy(p.pos).sub(pl.pos).normalize();
    if (this.normal.lengthSq() < 0.5) this.normal.set(0, 1, 0);
    const clouds = this.h.weather() ?? CLOUDS;
    // (una superfície a la vegada: si és d'un altre planeta, es desfà la d'abans)
    if (this.sup && this.sup.planet !== this.current) {
      this.sup.dispose();
      this.sup = null;
      this.weapons = this.fx = null;
    }
    // (el terreny és el del worker, si ja l'ha fet: vegeu `prepare`)
    this.prep = null;
    this.sup ??= new Surface(this.current, clouds);
    if (this.sup.clouds !== clouds) this.sup.setWeather(clouds);
    if (this.h.towerFallen() && !this.sup.towerDown) this.sup.knockDown();
    this.ray.reset();
    this.weapons ??= new Weapons(this.sup.scene);
    this.fx ??= new Effects(this.sup.scene, (pos, size) => this.h.shock(pos, size));
    this.weapons.clear();
    this.sup.scene.add(p.obj);
    this.sup.arrival = this.h.arrival();
    this.sup.enter(p);
    this.compiling = true;
    const ready = () => (this.compiling = false);
    void Promise.race([this.h.compile(this.sup.scene), new Promise((r) => setTimeout(r, COMPILE_MAX_MS))]).then(ready, ready);
    this.plasma.visible = false;
    this.state = 'inside';
    this.t = 0;
    this.h.camera.position.copy(p.pos).add(new THREE.Vector3(0, 6, 18).applyQuaternion(p.obj.quaternion));
    this.h.camera.quaternion.copy(p.obj.quaternion);
    this.h.hud.banner(null);
    // (de camí a una missió, el destí no canvia: només com tornar a l'espai, tasca 1097)
    const trip = this.h.tripPlace;
    if (trip) this.h.hud.objective(t(`ui.world.atmosphere.tripObjective.${this.current}`, { place: trip }));
    else if (!this.h.inMission) this.h.hud.objective(t(`ui.world.atmosphere.objective.${this.current}`));
    document.getElementById('radar')?.classList.add('hidden');
  }

  /** A la superfície de `planet`, aterrada a la plataforma de l'estació (en tornar a l'hangar d'una partida desada). */
  enterOnPad(planet: string) {
    const p = this.h.player;
    this.current = planet;
    this.enter();
    // (l'hangar ja ho tapa: els shaders es compilen quan es pinta, a sota)
    this.compiling = false;
    this.sup!.placeOnPad(p);
    this.targetOutside = 0;
    this.t = 2;
    this.paint(0, 0);
    this.h.camera.position.copy(p.pos).add(new THREE.Vector3(0, 6, 18).applyQuaternion(p.obj.quaternion));
    this.h.camera.quaternion.copy(p.obj.quaternion);
  }

  /**
   * Una missió comença a la superfície mateix: la lluna es posa com la vol la missió (seca o amb núvols). Si s'ha
   * d'assecar, s'asseca en uns 25 s, mentre t'enlaires.
   */
  missionWeather() {
    const w = this.h.weather();
    if (!this.sup || w === null || this.sup.clouds === w) return;
    // (de núvols a seca, a poc a poc: s'hi és, i es veuria el canvi de cop)
    if (w) this.sup.setWeather(true);
    else this.sup.dryOut(25);
  }

  /** S'enlaira de la plataforma de la vila (en sortir de l'hangar). */
  takeOff() {
    this.sup?.takeOff();
  }

  /** La lluna és seca ara mateix (per al fons de l'hangar de la vila). */
  get dry(): boolean {
    return this.sup ? !this.sup.wet : !(this.h.weather() ?? CLOUDS);
  }

  /** Un pas a la superfície, sencer (també el dibuix). */
  step(dt: number, f: Frame, now: number, renderer: Painter | null) {
    if (this.compiling) {
      this.paint(0, 1);
      return;
    }
    const sup = this.sup!, p = this.h.player, cam = this.h.camera;
    this.t += dt;
    if (p.alive) Object.assign(p.controls, { pitch: f.pitch, yaw: f.yaw, roll: f.roll, throttle: f.throttle, boost: f.boost, fire: false });
    p.limit = 1;
    sup.weight = this.h.load();
    const r = sup.step(dt, now, p, f);
    if (r.crash > 0) {
      this.h.so.cop();
      this.h.shakeIt(r.crash);
      this.h.hud.hurt();
    }
    if (r.land) {
      this.h.so.land();
      this.h.input.throttle = 0;
    }
    const pad = this.state === 'inside' ? this.h.landedPad(sup.onPad, f.interact) : null;
    if (pad) r.warning = pad;
    const finds = this.state === 'inside' ? this.h.surfaceFinds(sup, dt, f.interact) : null;
    if (!pad && finds?.warning) r.warning = finds.warning;
    else if (!pad && finds?.hint) r.warning = r.warning ? `${r.warning} · ${finds.hint}` : finds.hint;
    this.shoot(dt, f, now);
    if (!p.alive) {
      // (prototip: la nau es torna a posar a dalt, sencera)
      p.revive();
      sup.enter(p);
      this.h.hud.banner(t('ui.world.atmosphere.crashed'));
      setTimeout(() => this.h.hud.banner(null), 1800);
    }
    if (this.state === 'inside' && r.leave) {
      this.state = 'leaving';
      this.t = 0;
    }
    let target = this.state === 'inside' ? Math.max(0, 1 - this.t / 1.6) : Math.min(1, this.t / EXIT_S);
    if (this.state === 'leaving' && this.t >= EXIT_S) {
      this.leave();
      target = 1;
    }
    this.paint(0, target);
    if (!this.inside) return;

    this.h.hud.prompt(this.state === 'leaving' ? t('ui.world.atmosphere.leaving') : (this.h.missionPrompt() ?? r.warning));
    this.h.follow(dt);
    sup.limitCamera(cam);
    sup.update(dt, cam);
    this.h.radio(now);
    const w = innerWidth, hh = innerHeight;
    this.h.hud.bars(p.shield / p.spec.shield, p.hull / p.spec.hull, p.boostEnergy, p.speed, p.controls.throttle);
    const marks = sup.pads.filter((q) => this.h.padShown(q)).map((q) => ({ pos: q.pos, label: t(`ui.world.surface.pads.${q.id}`), cls: 'destination' }));
    if (this.h.armed() && !sup.towerDown) marks.push({ pos: sup.towerCentre, label: t('ui.world.surface.tower'), cls: 'enemy' });
    if (finds) marks.push(...finds.marks);
    this.h.hud.markers(marks, cam, p.pos, w, hh);
    this.h.surfaceMap(sup, marks.filter((m) => m.cls !== 'destination'));
    this.h.hud.crosshair(p.pos.clone().addScaledVector(p.forward(), 300), cam, w, hh, false);
    this.ray.draw(this.h.hud, cam, this.rayCands, w, hh, this.h.armed());
    const m = this.h.input.mouse, rr = Math.min(w, hh) * 0.38;
    this.h.hud.mouseReticle(this.h.input.mouseSteer && m.active && this.h.input.device === 'keyboard' ? w / 2 + m.x * rr : null, hh / 2 + m.y * rr);
    this.h.so.continuous({ gas: p.controls.throttle, vel: p.speed, turbo: p.boosting, cruise: false, air: false, tension: 0, turn: Math.min(1, Math.abs(p.controls.pitch) + Math.abs(p.controls.yaw) + Math.abs(p.controls.roll) * 0.6) });
    renderer?.render(sup.scene, cam);
  }

  /**
   * El raig a la superfície (només a les missions amb armes): contra la torre, que és una màquina. Com a l'espai, es
   * manté el clic per fixar-la i es deixa anar per disparar; cada raig li treu vida.
   */
  private shoot(dt: number, f: Frame, now: number) {
    const sup = this.sup!, p = this.h.player, fx = this.fx!;
    const on = this.h.armed() && p.alive;
    this.rayCands = on && !sup.towerDown && p.pos.distanceTo(sup.towerCentre) < 1400 ? [{ id: sup, pos: sup.towerCentre }] : [];
    if (this.ray.update(on && f.fire, this.rayCands, this.h.camera, dt, now, this.h.so)) {
      this.ray.shoot(sup.scene, sup.towerCentre, now);
      this.h.so.freeze(60);
      fx.spawn(sup.towerCentre, '#bfe8ff', 40, 0.5, 2);
      if (sup.hitTower(p.spec.damage * RAY_MACHINE_DMG)) {
        fx.explosion(sup.towerCentre, 14);
        this.h.so.explosion(200);
        this.h.shakeIt(0.6);
      }
    }
    this.ray.updateBeam(p.pos.clone().addScaledVector(p.forward(), 4), now, p.alive);
    fx.update(dt);
  }

  /** Se'n va de cop (t'han vingut a buscar, en anul·lar la missió): la nau torna a l'escena de l'espai; on, ho diu main.ts. */
  quit() {
    if (this.state === 'outside') return;
    this.h.world.scene.add(this.h.player.obj);
    this.plasma.visible = false;
    this.state = 'outside';
    this.warning = null;
    this.targetOutside = 0;
    this.paint(0, 0);
    document.getElementById('radar')?.classList.remove('hidden');
  }

  /** De nou a l'espai, a sobre d'on s'havia entrat, allunyant-se de la lluna. */
  private leave() {
    const p = this.h.player, pl = this.moon;
    this.h.world.scene.add(p.obj);
    const pos = pl.pos.clone().addScaledVector(this.normal, pl.r * 1.4);
    p.place(pos, pos.clone().add(this.normal));
    p.speed = 60;
    this.state = 'outside';
    this.targetOutside = 1;
    this.h.camera.position.copy(p.pos).add(new THREE.Vector3(0, 6, 18).applyQuaternion(p.obj.quaternion));
    this.h.camera.quaternion.copy(p.obj.quaternion);
    this.h.restore();
    document.getElementById('radar')?.classList.remove('hidden');
  }
}
