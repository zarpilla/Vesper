/**
 * Els controls, de tres maneres que es poden barrejar (la Bessona no té armes: no es dispara):
 *  - ratolí i teclat (com als jocs d'espai): el ratolí apunta (com més lluny del centre, més gira), W/S gas, A/D de
 *    costat, R/F amunt i avall, Q/E rodolar, X (mantinguda) frena la deriva, clic dret o Maj turbo, G interactua,
 *    C creuer, Tab mapa, L vol assistit o lliure;
 *  - comandament: palanca esquerra apunta, palanca dreta (horitzontal) rodola, RT turbo, LB/RB gas, A interactua,
 *    Y creuer, Back mapa, la creu de costat i amunt i avall, LT frena la deriva, L3 vol assistit o lliure;
 *  - pantalla tàctil: un dit a la meitat esquerra fa de palanca; a la dreta, el gas, una palanqueta per rodolar i els
 *    botons que serveixen en cada moment (vegeu `Game.touchStep`), i la creu dels propulsors de costat quan cal afinar
 *    (vegeu `Game.flightStep`).
 */
import type { Controls } from './ships';

export type Device = 'keyboard' | 'gamepad' | 'touch';

const VIEWS = ['outside', 'cockpit', 'helmet'] as const;
export type View = typeof VIEWS[number];

export interface Frame extends Controls {
  interact: boolean;
  /** La tecla d'activar, mantinguda (E, F, A del comandament, «Activa»): per a les feines que duren, com tapar. */
  act: boolean;
  pause: boolean;
  cruise: boolean;
  map: boolean;
  /** Canvia el mode de vol (assistit o lliure, vegeu vol-mode.ts). */
  flight: boolean;
  /** Salta la línia de ràdio que sona (Retrocés, B del comandament): només tornant a jugar una missió feta. */
  skip: boolean;
}

const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const dead = (v: number, d: number) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));

export class Input {
  private readonly keys = new Set<string>();
  private readonly edges = new Set<string>();
  readonly mouse = { x: 0, y: 0, active: false, fire: false, boost: false };
  mouseSteer = true;
  /**
   * El ratolí encara no gira la nau: en començar a volar, el ratolí és on era l'últim botó clicat («Enlaira't», a dalt
   * a la dreta), i la nau giraria sola. Gira quan el ratolí passa a prop del centre.
   */
  mouseHeld = false;
  /** L'eix vertical, a l'inrevés (Y, o a la pausa). Es guarda a `vesper.invert`. */
  invert = localStorage.getItem('vesper.invert') === '1';

  toggleInvert() {
    this.invert = !this.invert;
    localStorage.setItem('vesper.invert', this.invert ? '1' : '0');
  }

  holdMouse() {
    this.mouseHeld = true;
    this.releaseMouse();
  }

  private releaseMouse() {
    if (this.mouseHeld && Math.hypot(this.mouse.x, this.mouse.y) < 0.15) this.mouseHeld = false;
  }
  /**
   * La vista (V, o clicar la palanca dreta), per torns: la de fora, la de la cabina i la del casc (els ulls de la pilot
   * sense res de la nau al voltant). Es guarda a `vesper.view`.
   */
  view: View = VIEWS.find((v) => v === localStorage.getItem('vesper.view')) ?? 'outside';
  /** Ha canviat la vista en aquest pas (per avisar-ne). */
  viewChanged = false;

  toggleView() {
    this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]!;
    this.viewChanged = true;
    localStorage.setItem('vesper.view', this.view);
  }
  throttle = 0.6;
  /** Al mòbil i a la tauleta, el tàctil des del principi (abans del primer toc, els consells ja parlen de botons). */
  device: Device = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches ? 'touch' : 'keyboard';
  private readonly stick = { id: -1, ox: 0, oy: 0, x: 0, y: 0 };
  private readonly touchBtn = { boost: false, interact: false, fire: false };
  /** La creu dels propulsors de costat (tàctil): el dit que l'arrossega i on és (-1..1). */
  private readonly strafePad = { id: -1, x: 0, y: 0 };
  private strafeKnob: HTMLElement | null = null;
  /** La palanqueta de rodolar (tàctil): -1..1. */
  private touchRoll = 0;
  private padPrev: boolean[] = [];
  /** La palanca del gas (tàctil) i el que s'hi omple. */
  private gasEl: HTMLElement | null = null;
  private gasFill: HTMLElement | null = null;
  private gasShown = -1;

  constructor(el: HTMLElement, touch: { base: HTMLElement; knob: HTMLElement; boost: HTMLElement; act: HTMLElement; cruise: HTMLElement; map: HTMLElement; sting?: HTMLElement; strafe?: HTMLElement; strafeKnob?: HTMLElement; view?: HTMLElement; roll?: HTMLElement; rollKnob?: HTMLElement; gas?: HTMLElement; gasFill?: HTMLElement }) {
    if (this.device === 'touch') {
      document.body.classList.add('touch');
      this.throttle = 0.75; // (el que hi havia quan el gas tàctil anava sol)
    }
    addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.edges.add(e.code);
      this.keys.add(e.code);
      this.device = 'keyboard';
      if (e.code === 'KeyM' && !e.repeat) this.mouseSteer = !this.mouseSteer;
      if (e.code === 'KeyY' && !e.repeat) this.toggleInvert();
      if (e.code === 'KeyV' && !e.repeat) this.toggleView();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.fire = this.mouse.boost = false;
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => {
      this.throttle = clamp(this.throttle - Math.sign(e.deltaY) * 0.1, 0, 1);
    }, { passive: true });

    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        const r = el.getBoundingClientRect();
        const s = Math.min(r.width, r.height) * 0.38;
        this.mouse.x = clamp((e.clientX - r.left - r.width / 2) / s);
        this.mouse.y = clamp((e.clientY - r.top - r.height / 2) / s);
        this.mouse.active = true;
        this.device = 'keyboard';
        this.releaseMouse();
      } else if (e.pointerId === this.stick.id) {
        this.stick.x = clamp((e.clientX - this.stick.ox) / 60);
        this.stick.y = clamp((e.clientY - this.stick.oy) / 60);
        touch.knob.style.transform = `translate(${this.stick.x * 40}px, ${this.stick.y * 40}px)`;
      }
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouse.fire = true;
        if (e.button === 2) this.mouse.boost = true;
        return;
      }
      this.device = 'touch';
      document.body.classList.add('touch');
      if (e.clientX < innerWidth * 0.55 && this.stick.id < 0) {
        this.stick.id = e.pointerId;
        this.stick.ox = e.clientX;
        this.stick.oy = e.clientY;
        this.stick.x = this.stick.y = 0;
        touch.base.style.left = `${e.clientX}px`;
        touch.base.style.top = `${e.clientY}px`;
        touch.base.classList.add('on');
        el.setPointerCapture(e.pointerId);
      }
    });
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouse.fire = false;
        if (e.button === 2) this.mouse.boost = false;
      } else if (e.pointerId === this.stick.id) {
        this.stick.id = -1;
        this.stick.x = this.stick.y = 0;
        touch.knob.style.transform = '';
        touch.base.classList.remove('on');
      }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);

    const tap = (b: HTMLElement, edge: string) =>
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.edges.add(edge);
      });
    tap(touch.cruise, 'touch-creuer');
    touch.view?.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.toggleView();
    });
    const roll = touch.roll;
    if (roll) {
      let id = -1;
      const set = (v: number) => {
        this.touchRoll = dead(v, 0.12);
        if (touch.rollKnob) touch.rollKnob.style.transform = v ? `translateX(${v * 39}px)` : '';
        roll.setAttribute('aria-valuenow', String(Math.round(v * 100)));
      };
      const at = (e: PointerEvent) => {
        const r = roll.getBoundingClientRect();
        set(clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.34)));
      };
      roll.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        id = e.pointerId;
        roll.classList.add('on');
        at(e);
        try {
          roll.setPointerCapture(e.pointerId);
        } catch {
          /* res */
        }
      });
      roll.addEventListener('pointermove', (e) => {
        if (e.pointerId === id) at(e);
      });
      const off = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        id = -1;
        roll.classList.remove('on');
        set(0);
      };
      // (lostpointercapture: també si s'amaga amb el dit a sobre)
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) roll.addEventListener(k, off);
    }
    const pad = touch.strafe;
    this.strafeKnob = touch.strafeKnob ?? null;
    if (pad) {
      const at = (e: PointerEvent) => {
        const r = pad.getBoundingClientRect();
        this.strafePad.x = clamp((e.clientX - r.left - r.width / 2) / (r.width * 0.36));
        this.strafePad.y = clamp((e.clientY - r.top - r.height / 2) / (r.height * 0.36));
        if (this.strafeKnob) this.strafeKnob.style.transform = `translate(${this.strafePad.x * 28}px, ${this.strafePad.y * 28}px)`;
      };
      pad.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.strafePad.id = e.pointerId;
        pad.classList.add('on');
        at(e);
        // (si no es pot capturar el dit, la creu funciona igual mentre no en surti)
        try {
          pad.setPointerCapture(e.pointerId);
        } catch {
          /* res */
        }
      });
      pad.addEventListener('pointermove', (e) => {
        if (e.pointerId === this.strafePad.id) at(e);
      });
      const off = (e: PointerEvent) => {
        if (e.pointerId !== this.strafePad.id) return;
        pad.classList.remove('on');
        this.releaseStrafe();
      };
      pad.addEventListener('pointerup', off);
      pad.addEventListener('pointercancel', off);
    }
    // El gas, a la tàctil: una palanca a la dreta. S'arrossega amunt (més gas) o avall (menys, fins a aturar-se), i es
    // queda on la deixes, com la roda del ratolí.
    const gas = touch.gas;
    this.gasFill = touch.gasFill ?? null;
    this.gasEl = gas ?? null;
    if (gas) {
      let id = -1;
      const at = (e: PointerEvent) => {
        const r = gas.getBoundingClientRect();
        this.throttle = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
        if (this.throttle < 0.04) this.throttle = 0;
      };
      gas.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        id = e.pointerId;
        gas.classList.add('on');
        at(e);
        try {
          gas.setPointerCapture(e.pointerId);
        } catch {
          /* res */
        }
      });
      gas.addEventListener('pointermove', (e) => {
        if (e.pointerId === id) at(e);
      });
      const off = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        id = -1;
        gas.classList.remove('on');
      };
      gas.addEventListener('pointerup', off);
      gas.addEventListener('pointercancel', off);
    }
    tap(touch.map, 'touch-mapa');
    const hold = (b: HTMLElement, key: 'boost' | 'interact' | 'fire') => {
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.touchBtn[key] = true;
        if (key === 'interact') this.edges.add('touch-act');
        b.classList.add('on');
      });
      const off = () => {
        this.touchBtn[key] = false;
        b.classList.remove('on');
      };
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
    };
    hold(touch.boost, 'boost');
    hold(touch.act, 'interact');
    if (touch.sting) hold(touch.sting, 'fire');
  }

  /** Deixa anar la creu dels propulsors (p. ex. quan s'amaga amb el dit a sobre). */
  releaseStrafe() {
    this.strafePad.id = -1;
    this.strafePad.x = this.strafePad.y = 0;
    if (this.strafeKnob) this.strafeKnob.style.transform = '';
  }

  /** Si hi ha un dit al botó d'acció (mentre hi és, no s'amaga). */
  get holdingAct() {
    return this.touchBtn.interact;
  }

  /** Esborra els tocs pendents (en sortir del menú, que el clic de «Vola» no compti). */
  reset() {
    this.edges.clear();
    this.mouse.fire = false;
  }

  read(dt: number): Frame {
    const k = this.keys;
    const f: Frame = { pitch: 0, yaw: 0, roll: 0, throttle: this.throttle, boost: false, fire: false, interact: false, act: false, pause: false, cruise: false, map: false, flight: false, skip: false, strafeX: 0, strafeY: 0 };
    f.act = k.has('KeyG') || this.touchBtn.interact;

    if (k.has('KeyW')) this.throttle = clamp(this.throttle + dt * 0.8, 0, 1);
    if (k.has('KeyS')) this.throttle = clamp(this.throttle - dt * 0.8, 0, 1);
    if (k.has('KeyQ')) f.roll -= 1;
    if (k.has('KeyE')) f.roll += 1;
    if (k.has('ArrowLeft')) f.yaw -= 1;
    if (k.has('ArrowRight')) f.yaw += 1;
    if (k.has('ArrowUp')) f.pitch += 1;
    if (k.has('ArrowDown')) f.pitch -= 1;
    let sx = 0, sy = 0;
    if (k.has('KeyA')) sx -= 1;
    if (k.has('KeyD')) sx += 1;
    f.steady = k.has('KeyX');
    if (k.has('KeyR')) sy += 1;
    if (k.has('KeyF')) sy -= 1;
    if (k.has('ShiftLeft') || k.has('ShiftRight') || this.mouse.boost) f.boost = true;
    if (k.has('Space') || this.mouse.fire) f.fire = true;
    if (this.mouseSteer && this.mouse.active && !this.mouseHeld && this.device === 'keyboard') {
      f.yaw += dead(this.mouse.x, 0.06);
      f.pitch -= dead(this.mouse.y, 0.06);
    }

    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (!p) continue;
      const ax = (i: number) => p.axes[i] ?? 0;
      const bt = (i: number) => p.buttons[i]?.pressed ?? false;
      const bv = (i: number) => p.buttons[i]?.value ?? 0;
      const lx = dead(ax(0), 0.15), ly = dead(ax(1), 0.15), rx = dead(ax(2), 0.2);
      const any = lx || ly || rx || p.buttons.some((b) => b.pressed);
      if (any) this.device = 'gamepad';
      if (this.device !== 'gamepad') continue;
      f.yaw += lx;
      f.pitch -= ly;
      f.roll += rx;
      if (bv(7) > 0.3) f.boost = true;
      // (LT, que feia de turbo com l'RT: frena la deriva)
      if (bv(6) > 0.3) f.steady = true;
      if (bt(2)) f.fire = true;
      if (bt(0)) f.act = true;
      if (bt(5)) this.throttle = clamp(this.throttle + dt * 0.8, 0, 1);
      if (bt(4)) this.throttle = clamp(this.throttle - dt * 0.8, 0, 1);
      f.throttle = this.throttle;
      const now = p.buttons.map((b) => b.pressed);
      if (now[0] && !this.padPrev[0]) f.interact = true;
      if (now[9] && !this.padPrev[9]) f.pause = true;
      if (now[3] && !this.padPrev[3]) f.cruise = true;
      if (now[8] && !this.padPrev[8]) f.map = true;
      if (now[11] && !this.padPrev[11]) this.toggleView();
      if (now[10] && !this.padPrev[10]) f.flight = true;
      if (now[1] && !this.padPrev[1]) f.skip = true;
      // (la creu: els propulsors de costat)
      if (bt(14)) sx -= 1;
      if (bt(15)) sx += 1;
      if (bt(12)) sy += 1;
      if (bt(13)) sy -= 1;
      this.padPrev = now;
      break;
    }

    if (this.device === 'touch') {
      f.yaw += this.stick.x;
      f.roll += this.touchRoll;
      f.pitch -= this.stick.y;
      f.boost ||= this.touchBtn.boost;
      sx += this.strafePad.x;
      sy -= this.strafePad.y;
      // (el centre de la creu, premut: frena la deriva)
      if (this.strafePad.id >= 0 && Math.hypot(this.strafePad.x, this.strafePad.y) < 0.3) f.steady = true;
      f.fire ||= this.touchBtn.fire;
    }

    f.throttle = this.throttle;
    if (this.gasFill && Math.abs(this.throttle - this.gasShown) > 0.005) {
      this.gasShown = this.throttle;
      this.gasFill.style.height = `${Math.round(this.throttle * 100)}%`;
      this.gasEl?.setAttribute('aria-valuenow', String(Math.round(this.throttle * 100)));
    }
    if (this.invert) f.pitch = -f.pitch;
    f.pitch = clamp(f.pitch);
    f.yaw = clamp(f.yaw);
    f.roll = clamp(f.roll);
    f.strafeX = clamp(sx);
    f.strafeY = clamp(sy);
    const e = this.edges;
    if (e.has('KeyG') || e.has('Enter') || e.has('touch-act')) f.interact = true;
    if (e.has('KeyL')) f.flight = true;
    if (e.has('Escape') || e.has('KeyP')) f.pause = true;
    if (e.has('KeyC') || e.has('touch-creuer')) f.cruise = true;
    if (e.has('Tab') || e.has('touch-mapa')) f.map = true;
    if (e.has('Backspace')) f.skip = true;
    e.clear();
    return f;
  }
}
