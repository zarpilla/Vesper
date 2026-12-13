/**
 * Els panys del món lliure (`locks` de game/world/<zona>.json; tasca 1112). El món és obert, però una mica en ordre:
 * alguns llocs no es poden aprofitar fins a un punt de la història, o sense una nau o un mòdul concrets. No hi ha cap
 * paret: el món mateix et fa tornar enrere, i el joc sempre diu per què i què et cal (ràdio, avís de sota, quadern i
 * mapa). Quan un pany s'obre per sempre, també ho diu.
 *
 *   - `capture` (la Draga): si t'hi acostes, la Kessel et veu; si no te'n vas a temps, et pren la nau.
 *   - `patrol` (l'escull de la Gris): un control (`controls` de la zona) amb més guardes, que baixen després d'una missió.
 *     Amb una nau sigil·losa (el Mussol) hi passes de puntetes. Només és pany un cop la Kessel vigila (`from`).
 *   - `push` (Hèlix): l'atmosfera t'empeny enfora, cada cop més fort; amb el mòdul que diu `opens.module`, no.
 *   - `clouds` (la superfície de la Tèbia): els núvols no et deixen trobar on aterrar fins a fer una missió.
 *   - `ship` (fars i racons): hi arribes, però la feina només la pot fer una nau concreta.
 *
 * Fora de les missions. De viatge cap a una missió, també, tret dels panys de la zona on va la missió (o, els núvols, si
 * la missió baixa a aquella superfície): la missió hi va igualment (tasca 1115).
 * Els textos, a game/text/<idioma>/locks.json (`locks.<id>.name|why|how|prompt|open`, i la ràdio a `radio`). Després de la
 * missió `end` (la fi de la temporada), `whyEnd`, `howEnd`, `promptEnd` i la ràdio `nearEnd`, si n'hi ha (tasca 1116).
 */
import * as THREE from 'three';
import { MODULES } from './flota';
import type { Mission } from './mission';
import { activeShip, CORNERS } from './partida';
import type { Season } from './partida';
import type { Ship } from './ships';
import { has, t } from './text';

export type LockKind = 'capture' | 'patrol' | 'push' | 'clouds' | 'ship';

export interface LockJ {
  id: string;
  kind: LockKind;
  /** `capture`, `push`, `patrol`: el lloc del pany (el seu centre; la Draga es mou amb la història). */
  place?: string;
  /** `capture`, `push`: dins d'aquest radi, el pany actua (la captura, o l'empenta més forta). */
  radius?: number;
  /** Des d'on avisa (i on comença a empènyer). */
  warn?: number;
  /** `clouds`: el planeta. */
  planet?: string;
  /** `ship`: el far o el racó tancat. */
  lighthouse?: string;
  corner?: string;
  /** `patrol`: el control que fa les patrulles. */
  control?: string;
  /** Només és pany després d'aquesta missió (abans, la Kessel no vigila). */
  from?: string;
  /**
   * I fins a aquesta: després, la Kessel ja no hi és i el pany és obert per sempre (temporada 2: els que només hi són
   * mentre hi ha peatges, fins a «La ruta franca»).
   */
  until?: string;
  /**
   * Què l'obre: pilotar una nau (o una de la llista: la Comptadoria, qualsevol nau de la Kessel), portar un mòdul a la
   * nau (o un del mateix tipus), o haver fet una missió.
   */
  opens: { ship?: string | string[]; module?: string; done?: string };
  /** Després d'aquesta missió, el «com s'obre» del quadern és un altre (`locks.<id>.howAfter`). */
  after?: string;
  /** Després d'aquesta missió, els textos que en tenen variant `…End` diuen aquesta (la Kessel ja se n'ha anat). */
  end?: string;
  /** La ràdio: en topar-hi (`near`, i després de `end`, `nearEnd`), quan hi passes amb el que l'obre (`pass`) i quan
   * s'obre per sempre (`open`). */
  radio: { near: string[]; nearEnd?: string[]; pass?: string[]; open?: string[] };
}

const ZONES = Object.values(import.meta.glob('../../game/world/*.json', { eager: true, import: 'default' }) as Record<string, { locks?: LockJ[]; places?: Record<string, unknown> }>);
export const LOCKS: LockJ[] = ZONES.flatMap((z) => z.locks ?? []);
/** Els llocs de la zona de cada pany. */
const ZONE_PLACES = new Map(ZONES.flatMap((z) => (z.locks ?? []).map((l) => [l.id, new Set(Object.keys(z.places ?? {}))] as const)));

/** Si alguna cadena de la missió (llocs d'inici, de les fases, naus aparcades...) és un d'aquests llocs. */
const mentions = (o: unknown, places: Set<string>): boolean =>
  typeof o === 'string' ? places.has(o) : !!o && typeof o === 'object' && Object.values(o).some((v) => mentions(v, places));

/**
 * Si una missió va on és el pany, i el pany no l'ha d'aturar: els núvols, si la missió baixa a aquella superfície; els
 * altres, si la missió passa per algun lloc de la seva zona.
 */
export function missionGoes(l: LockJ, m: Mission): boolean {
  if (l.kind === 'clouds') return m.surface?.planet === l.planet;
  return mentions(m, ZONE_PLACES.get(l.id) ?? new Set());
}

/** Si la Kessel ja hi vigila (o el pany ja hi és), i encara hi vigila (`until`). */
export const lockActive = (l: LockJ, s: Season) => (!l.from || s.done.includes(l.from)) && (!l.until || !s.done.includes(l.until));

/** El mòdul que obre el pany, o un del mateix tipus. */
const opensWith = (l: LockJ, m: string) => !!l.opens.module && (m === l.opens.module || (!!MODULES[m] && MODULES[m]!.type === MODULES[l.opens.module]?.type));

/** Si ara mateix hi passes: amb la nau que pilotes, els mòduls que porta, o la història. */
export function passes(l: LockJ, s: Season): boolean {
  if (l.opens.done && s.done.includes(l.opens.done)) return true;
  const a = activeShip(s);
  if (l.opens.ship && [l.opens.ship].flat().includes(a.cls)) return true;
  return !!l.opens.module && a.modules.some((m) => opensWith(l, m));
}

/** Si s'ha obert per sempre: la missió feta, o el mòdul a la flota o a l'inventari (encara que no el portis). */
export function opened(l: LockJ, s: Season): boolean {
  if (l.until && s.done.includes(l.until)) return true;
  if (l.opens.done) return s.done.includes(l.opens.done);
  if (l.opens.module) return [...s.modules, ...s.fleet.flatMap((n) => n.modules)].some((m) => opensWith(l, m));
  return false;
}

/** Si ja s'ha fet la missió `end` del pany. */
const ended = (l: LockJ, s: Season) => !!l.end && s.done.includes(l.end);

/** Un text del pany (`why`, `how`, `prompt`), o la seva variant de després de `end` (`whyEnd`...), si n'hi ha. */
export const lockText = (l: LockJ, s: Season, key: 'why' | 'how' | 'prompt') =>
  t(`locks.${l.id}.${ended(l, s) && has(`locks.${l.id}.${key}End`) ? `${key}End` : key}`);

/** El text de com s'obre (canvia després de `after`, i després de `end`). */
export const howText = (l: LockJ, s: Season) =>
  l.after && s.done.includes(l.after) && has(`locks.${l.id}.howAfter`) ? t(`locks.${l.id}.howAfter`) : lockText(l, s, 'how');

/**
 * Els que han fet el racó que dona el mòdul d'un pany abans que n'hi hagués (el racó donava una altra cosa): el mòdul,
 * a l'inventari.
 */
export function migrateLocks(s: Season) {
  for (const l of LOCKS) {
    if (!l.opens.module || opened(l, s)) continue;
    const c = CORNERS.find((m) => m.corner?.module === l.opens.module);
    if (c && s.corners?.[c.id]) s.modules.push(l.opens.module);
  }
}

/** El quadern: els panys que ja has trobat, què passa i què et cal. */
export function renderLocks(box: HTMLElement, s: Season) {
  const seen = LOCKS.filter((l) => s.locksSeen?.includes(l.id));
  if (!seen.length) return;
  const el = (tag: string, cls = '', text = '') => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  box.append(el('h4', '', t('ui.notebook.locks', { n: seen.filter((l) => opened(l, s)).length, total: seen.length })));
  const ul = el('ul', 'hgneeds hglist2');
  for (const l of seen) {
    const state = opened(l, s) ? 'open' : passes(l, s) ? 'pass' : 'closed';
    const li = el('li', state === 'open' ? 'done' : '');
    // (l'escull no és tancat: és vigilat)
    const label = state === 'closed' && has(`locks.${l.id}.state`) ? t(`locks.${l.id}.state`) : t(`ui.notebook.lock.${state}`);
    li.append(el('b', '', `${t(`locks.${l.id}.name`)} · ${label}`));
    if (state !== 'open') li.append(el('span', '', lockText(l, s, 'why')), el('span', 'advice', howText(l, s)));
    // (obert: el per què de quan era tancat ja no és cert; el text d'obert, que també recorda que portis el mòdul; tasca 1121)
    else if (has(`locks.${l.id}.open`)) li.append(el('span', passes(l, s) ? '' : 'advice', t(`locks.${l.id}.open`)));
    ul.append(li);
  }
  box.append(ul);
}

export interface LockHost {
  readonly player: Ship;
  /** On és ara un lloc (la Draga es mou). */
  place(id: string): { pos: THREE.Vector3; radius: number } | undefined;
  /** El centre d'un planeta. */
  planet(id: string): THREE.Vector3 | undefined;
  /** Volant sense missió (ni de viatge cap a una), en joc. */
  free(): boolean;
  /** De viatge cap a una missió (encara no començada), en joc: la missió; si no, null. */
  trip(): Mission | null;
  say(lines: string[], urgent?: boolean): void;
  busy(): boolean;
  banner(text: string, seconds: number): void;
  /** La Kessel et pren la nau (vegeu `capture` de main.ts). */
  capture(): void;
  stopCruise(reason: string): void;
  shake(k: number): void;
  save(): void;
}

/** Els segons que tens per sortir de la Draga abans que et prenguin la nau. */
const CAPTURE_S = 8;
/** L'empenta d'Hèlix (m/s): a la vora i al radi de dins (més que el turbo de qualsevol nau). */
const PUSH_EDGE = 25;
const PUSH_MAX = 340;

export class Locks {
  /** Les línies de ràdio ja dites aquesta partida (per pany i per tipus: no es repeteixen a cada passada). */
  private readonly said = new Set<string>();
  /** Quanta estona fa que ets dins d'un pany de captura. */
  private readonly danger = new Map<string, number>();
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly h: LockHost,
    private readonly s: () => Season,
  ) {}

  private seen(l: LockJ) {
    const s = this.s();
    if (s.locksSeen?.includes(l.id)) return;
    (s.locksSeen ??= []).push(l.id);
    // (els que ja eren oberts quan els trobes, no cal anunciar-los)
    if (opened(l, s)) (s.locksOpen ??= []).push(l.id);
    this.h.save();
  }

  /** Si el pany actua ara: en vol lliure, sí; de viatge cap a una missió, si la missió no hi va. */
  private acts(l: LockJ): boolean {
    if (this.h.free()) return true;
    const m = this.h.trip();
    return !!m && !missionGoes(l, m);
  }

  private sayOnce(l: LockJ, which: 'near' | 'pass', urgent = false) {
    const lines = which === 'near' && ended(l, this.s()) && l.radio.nearEnd?.length ? l.radio.nearEnd : l.radio[which];
    const k = `${l.id}:${which}`;
    if (!lines?.length || this.said.has(k)) return;
    this.said.add(k);
    this.h.say(lines, urgent);
  }

  /**
   * Cada pas, volant: els panys de lloc (captura, patrulla, empenta) i les notícies. Torna l'avís de sota, o null
   * (`urgent`: el compte enrere i l'empenta, que passen davant dels altres avisos).
   */
  update(dt: number): { text: string; urgent: boolean } | null {
    const s = this.s(), p = this.h.player;
    if ((!this.h.free() && !this.h.trip()) || !p.alive) {
      this.danger.clear();
      return null;
    }
    if (this.h.free()) this.news();
    let warning: string | null = null, urgent = false;
    for (const l of LOCKS) {
      if (!l.place || !lockActive(l, s)) continue;
      if (!this.acts(l)) {
        this.danger.delete(l.id);
        continue;
      }
      const pl = this.h.place(l.place);
      if (!pl) continue;
      const d = p.pos.distanceTo(pl.pos), r = l.radius ?? pl.radius, warn = l.warn ?? r * 1.6;
      if (d > warn) {
        if (this.danger.get(l.id)) this.h.banner(t('ui.game.lock.away'), 2.2);
        this.danger.delete(l.id);
        continue;
      }
      this.seen(l);
      if (passes(l, s)) {
        this.sayOnce(l, 'pass');
        warning ??= has(`locks.${l.id}.passPrompt`) ? t(`locks.${l.id}.passPrompt`) : null;
        continue;
      }
      this.sayOnce(l, 'near');
      if (l.kind === 'capture') {
        warning = this.capture(l, d, r, dt) ?? warning;
        urgent = d < r;
      } else if (l.kind === 'push') {
        warning = this.push(l, pl.pos, d, r, warn, dt);
        urgent = true;
      } else warning ??= lockText(l, this.s(), 'prompt');
    }
    return warning ? { text: warning, urgent } : null;
  }

  /** La Draga: a dins, un compte enrere; si no en surts, la Kessel et pren la nau. */
  private capture(l: LockJ, d: number, r: number, dt: number): string | null {
    if (d > r) {
      if (this.danger.get(l.id)) this.h.banner(t('ui.game.lock.away'), 2.2);
      this.danger.delete(l.id);
      return lockText(l, this.s(), 'prompt');
    }
    const k = (this.danger.get(l.id) ?? 0) + dt;
    if (k === dt) {
      this.h.stopCruise(lockText(l, this.s(), 'prompt'));
      this.h.say([`kessel-lk-${l.id}`], true);
    }
    this.danger.set(l.id, k);
    // (el compte enrere diu d'on has de sortir: la Draga, o el del pany, `locks.<id>.capture`)
    if (k < CAPTURE_S) return t(has(`locks.${l.id}.capture`) ? `locks.${l.id}.capture` : 'ui.game.lock.capture', { s: Math.ceil(CAPTURE_S - k) });
    this.danger.delete(l.id);
    this.h.capture();
    return null;
  }

  /** Hèlix: l'atmosfera t'empeny enfora, cada cop més fort fins al radi de dins (no s'hi pot entrar). */
  private push(l: LockJ, c: THREE.Vector3, d: number, r: number, warn: number, dt: number): string {
    const p = this.h.player;
    const k = 1 - THREE.MathUtils.smoothstep(d, r, warn);
    const out = this.tmp.copy(p.pos).sub(c);
    if (out.lengthSq() < 1) out.set(1, 0, 0);
    out.normalize();
    if (p.cruising) this.h.stopCruise(lockText(l, this.s(), 'prompt'));
    p.obj.position.addScaledVector(out, THREE.MathUtils.lerp(PUSH_EDGE, PUSH_MAX, k * k) * dt);
    // (el que t'hi feia entrar, s'ho menja l'atmosfera)
    const vin = -p.vel.dot(out);
    if (vin > 0) p.vel.addScaledVector(out, vin * Math.min(1, dt * (1 + 6 * k)));
    this.h.shake(0.12 + 0.4 * k);
    return lockText(l, this.s(), 'prompt');
  }

  /** Un far o un racó que només pot fer una nau: el text de per què no (o null si hi pots fer la feina). */
  blocked(kind: 'lighthouse' | 'corner', id: string): string | null {
    const s = this.s();
    const l = LOCKS.find((x) => x.kind === 'ship' && x[kind] === id);
    if (!l || !lockActive(l, s)) return null;
    this.seen(l);
    if (passes(l, s)) {
      this.sayOnce(l, 'pass');
      return null;
    }
    this.sayOnce(l, 'near');
    return lockText(l, this.s(), 'prompt');
  }

  /** Entrar a una superfície: el text de per què no (o null si es pot). */
  surface(planet: string, tried: boolean): string | null {
    const s = this.s();
    const l = LOCKS.find((x) => x.kind === 'clouds' && x.planet === planet);
    if (!l || !this.acts(l)) return null;
    this.seen(l);
    if (passes(l, s)) return null;
    if (tried) this.sayOnce(l, 'near');
    return lockText(l, this.s(), 'prompt');
  }

  /** Els panys que s'han obert per sempre des de l'últim cop: la ràdio i un rètol. */
  private news() {
    const s = this.s();
    if (this.h.busy()) return;
    for (const l of LOCKS) {
      if (s.locksOpen?.includes(l.id) || !opened(l, s)) continue;
      (s.locksOpen ??= []).push(l.id);
      this.h.save();
      // (si encara no l'havies trobat, no cal dir res; i si ja hi passes, ja ho dirà la ràdio de `pass` en arribar-hi)
      if (!s.locksSeen?.includes(l.id) || (passes(l, s) && l.radio.pass?.length)) continue;
      this.h.banner(t(`locks.${l.id}.open`), 4);
      if (l.radio.open?.length) this.h.say(l.radio.open);
      return;
    }
  }

  /** Per al mapa: els panys de lloc que ja has trobat (tancats, o oberts). */
  mapFinds(): { pos: THREE.Vector3; kind: 'lock' | 'lockOpen'; label: string }[] {
    const s = this.s();
    return LOCKS.flatMap((l) => {
      if (!s.locksSeen?.includes(l.id) || !lockActive(l, s)) return [];
      const pos = l.place ? this.h.place(l.place)?.pos : l.planet ? this.h.planet(l.planet) : undefined;
      if (!pos) return [];
      const open = opened(l, s) || passes(l, s);
      return [{ pos, kind: open ? 'lockOpen' : 'lock', label: t(open ? 'ui.world.map.lockOpen' : 'ui.world.map.lock', { name: t(`locks.${l.id}.name`) }) }];
    });
  }
}
