/**
 * El pilot: vola una nau tot sol, llegint què demana la fase de la missió (la condició `doneWhen`, vegeu `Cond`).
 *
 * Té dues parts:
 *  - el planificador (`plan`): recorre l'arbre de la condició (`all`, `any`, `not`) i en treu un objectiu concret
 *    (`Goal`): anar a un lloc, quedar-s'hi, aterrar, acoblar-se a la mànega, amagar-se, deixar-se veure...;
 *  - les maniobres (`fly`): una per cada mena d'objectiu, que tornen els controls d'un pas (`Frame`), com si fossin les
 *    tecles.
 *
 * El fa servir el bot de les proves (proves/autopilot.js, amb `Game.autopilot`), que juga les missions soles per veure si
 * es poden fer. Les maniobres són les mateixes que podran fer servir l'Iri i la Vet quan una missió els demani una part
 * de la feina. No dispara mai primer: només quan el joc ja deixa disparar (`canFire`).
 */
import * as THREE from 'three';
import type { Frame } from './input';
import type { Cond, MissionRunner, Phase } from './mission';
import type { Hose } from './manega';
import type { Ship } from './ships';
import type { Solid, World } from './world';

type V3 = THREE.Vector3;

/** El que el pilot ha de saber del joc (el `Game` li dona una vista). */
export interface PilotView {
  readonly now: number;
  readonly player: Ship;
  readonly ships: readonly Ship[];
  readonly world: World;
  readonly mission: MissionRunner | null;
  /** La ruta d'anells de la fase. */
  readonly routeId: string | null;
  /** El grup de peces de la fase. */
  readonly piecesId: string | null;
  readonly hoses: ReadonlyMap<string, Hose>;
  readonly objects: ReadonlyMap<string, { obj: THREE.Object3D }>;
  readonly tow: { id: string; attached: boolean } | null;
  readonly targets: readonly { def: { id: string; radius?: number }; pos: V3; done: boolean }[];
  readonly canFire: boolean;
  readonly cannons: boolean;
  readonly abilities: readonly string[];
  /** El raig ja ha fixat el blanc: cal deixar anar el clic. */
  readonly rayLock: boolean;
  /** Aterrada a una plataforma de l'espai. */
  readonly landed: boolean;
  /** Hi ha una decisió oberta (es tria la primera opció). */
  readonly choosing: boolean;
  /** On marca el HUD que cal anar (la mateixa marca que veu la jugadora). */
  destination(): { pos: V3 } | null;
  /** Hi ha una xucladora a l'abast per tapar-la (mantenint E). */
  siphonInReach(): boolean;
  /** A la superfície d'una lluna (null a l'espai). */
  surface(): { grounded: boolean; pad: V3; towerCentre: V3; towerDown: boolean; rayLock: boolean } | null;
}

/** Un objectiu concret, el que surt del planificador. */
export type Goal =
  | { k: 'go'; pos: V3 }
  /** Anar a un lloc i quedar-s'hi a dins, a poc a poc (una mesura, una zona). */
  | { k: 'hold'; pos: V3; radius: number }
  | { k: 'land'; pos: V3; speed: number }
  | { k: 'dock'; hose: Hose }
  /** Enganxar al cable l'objecte de la fase. */
  | { k: 'attach'; pos: V3 }
  /** Fer una feina amb E en un lloc. */
  | { k: 'interact'; pos: V3; radius: number }
  | { k: 'hide' }
  /** Deixar-se veure per les guardes (un esquer). */
  | { k: 'show' }
  | { k: 'sting' }
  | { k: 'siphon'; ship: Ship }
  | { k: 'attack'; pos: V3 }
  | { k: 'surface' }
  /** Esperar on és: el que falta passa sol (el temps, una nau que arriba). */
  | { k: 'wait' };

const clamp = (v: number, a = -1, b = 1) => Math.max(a, Math.min(b, v));

/** Condicions que es compleixen esperant o portant-se bé, no anant enlloc. */
const PASSIVE = ['hidden', 'time', 'arrived', 'wavesDone', 'spotted', 'lost', 'hull'] as const;
const isPassive = (c: Cond) => PASSIVE.some((k) => k in c) || ('not' in c && !('hidden' in c.not) && !('zone' in c.not));
/** Condicions que, un cop complertes, demanen quedar-s'hi (si alhora cal amagar-se o esperar, no s'ha de marxar). */
const POSITIONAL = ['zone', 'measure', 'land', 'dock', 'towing'] as const;
const isPositional = (c: Cond) => POSITIONAL.some((k) => k in c);

export class Pilot {
  /** L'objectiu d'ara (per a les proves: on s'encalla). */
  goal: Goal = { k: 'wait' };
  /** On anava (per a l'ajuda de les proves quan s'encalla). */
  aim: V3 | null = null;
  private hideSpot: { pos: V3; at: number } | null = null;
  private pulse = false;
  private cruiseAsked = false;

  constructor(private readonly v: PilotView) {}

  // ─── El planificador ───────────────────────────────────────────────────────────

  plan(): Goal {
    const v = this.v, m = v.mission;
    if (v.surface()) return { k: 'surface' };
    const f = m && !m.done ? m.current : undefined;
    if (!m || !f) {
      const d = v.destination();
      return d ? { k: 'land', pos: d.pos, speed: 8 } : { k: 'wait' };
    }
    if (f.choice) return { k: 'wait' };
    // El remolc de la fase, si encara no és al cable: primer anar-lo a buscar.
    const o = v.tow && !v.tow.attached ? v.objects.get(v.tow.id) : undefined;
    if (o) return { k: 'attach', pos: o.obj.position };
    // Les xucladores buiden el far: si n'hi ha cap, primer tapar-les.
    if (f.doneWhen && hasKey(f.doneWhen, 'beaconLight')) {
      const s = this.nearest(v.ships.filter((x) => x.alive && x.kind === 'siphon' && !x.capped && !x.passive));
      if (s) return { k: 'siphon', ship: s };
    }
    return (f.doneWhen && this.goalFor(f.doneWhen, f)) ?? this.fallback();
  }

  /** L'objectiu per complir `c` (null si ja es compleix). */
  private goalFor(c: Cond, f: Phase): Goal | null {
    const v = this.v, m = v.mission!;
    if (m.check(c)) return null;
    if ('all' in c) {
      const open = c.all.filter((x) => !m.check(x));
      const active = open.find((x) => !isPassive(x));
      if (active) return this.goalFor(active, f);
      // Només falta esperar (o amagar-se): sense moure's del lloc on ja s'ha complert el que demana ser-hi.
      const here = c.all.find((x) => isPositional(x) && m.check(x));
      if (here) return this.keep(here, f);
      return open[0] ? this.goalFor(open[0], f) : null;
    }
    if ('any' in c) {
      // la primera que es pot fer anant-hi (no les d'esperar o de fallar)
      const kids = c.any.filter((x) => !hasKey(x, 'time'));
      for (const x of kids) {
        const g = this.goalFor(x, f);
        if (g && g.k !== 'wait') return g;
      }
      return { k: 'wait' };
    }
    if ('not' in c) {
      if ('hidden' in c.not) return { k: 'show' };
      if ('zone' in c.not) {
        const l = v.world.places[c.not.zone];
        return l ? { k: 'go', pos: v.player.pos.clone().add(v.player.pos.clone().sub(l.pos).setLength(l.radius * 1.5)) } : null;
      }
      return { k: 'wait' };
    }
    if ('zone' in c || 'measure' in c) {
      const id = 'zone' in c ? c.zone : c.measure;
      const ob = v.objects.get(id);
      if (ob) return { k: 'hold', pos: ob.obj.position, radius: 30 };
      const l = v.world.places[id];
      return l ? { k: 'hold', pos: l.pos, radius: l.radius } : null;
    }
    if ('land' in c) {
      const l = v.world.places[c.land];
      if (!l) return null;
      // (la plataforma d'aquell lloc: la que en queda més a prop, que el raig estira cap a la més propera)
      const pad = Object.values(v.world.pads).sort((a, b) => a.pos.distanceTo(l.pos) - b.pos.distanceTo(l.pos))[0];
      return { k: 'land', pos: pad && pad.pos.distanceTo(l.pos) < l.radius ? pad.pos : l.pos, speed: c.speed ?? 8 };
    }
    if ('dock' in c) {
      const h = v.hoses.get(c.dock);
      return h ? { k: 'dock', hose: h } : null;
    }
    if ('hidden' in c) return { k: 'hide' };
    if ('towing' in c) {
      const o = v.objects.get(c.towing);
      return o ? { k: 'attach', pos: o.obj.position } : null;
    }
    if ('interaction' in c || 'interactions' in c) {
      const p = v.player.pos;
      const wi = m.waitingInteractions.map((id) => v.world.places[id]).filter((x) => !!x).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0];
      return wi ? { k: 'interact', pos: wi.pos, radius: wi.radius } : null;
    }
    if ('rings' in c) {
      const r = v.routeId ? v.world.routes[v.routeId] : undefined;
      return r?.next ? { k: 'go', pos: r.next } : null;
    }
    if ('pieces' in c) {
      const g = v.world.pieces[c.pieces];
      const p = v.player.pos;
      const q = g?.remaining.slice().sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0];
      return q ? { k: 'go', pos: q } : null;
    }
    if ('stunned' in c) return { k: 'sting' };
    if ('destroyed' in c || 'clearRocks' in c) {
      const d = v.destination();
      return d ? { k: 'attack', pos: d.pos } : null;
    }
    if ('beaconLight' in c) {
      const s = this.nearest(v.ships.filter((x) => x.alive && x.kind === 'siphon' && !x.capped && !x.passive));
      return s ? { k: 'siphon', ship: s } : { k: 'wait' };
    }
    if ('wavesDone' in c) {
      const e = this.nearest(this.enemies());
      return e && v.canFire ? { k: 'attack', pos: e.pos } : { k: 'hide' };
    }
    if ('state' in c) {
      // Un valor que posa la fase mateixa quan passa una cosa (`during` amb `setState`): fer que passi.
      for (const d of f.during ?? []) {
        const sets = (d.effects ?? []).some((e) => 'setState' in e && c.state in e.setState && (c.is === undefined || e.setState[c.state] === c.is));
        if (sets && d.when) return this.goalFor(d.when, f);
      }
      return { k: 'wait' };
    }
    if ('surface' in c || 'landSurface' in c) {
      const d = v.destination();
      return d ? { k: 'go', pos: d.pos } : { k: 'wait' };
    }
    return { k: 'wait' };
  }

  /** Quedar-se on es compleix `c` (ja complerta) mentre falta una altra cosa (amagar-se, esperar). */
  private keep(c: Cond, f: Phase): Goal {
    const v = this.v;
    if ('land' in c) return { k: 'land', pos: v.player.pos.clone(), speed: c.speed ?? 8 };
    if ('dock' in c) {
      const h = v.hoses.get(c.dock);
      if (h) return { k: 'dock', hose: h };
    }
    // (una mesura feta ja no es desfà: es pot anar a amagar; una zona, en canvi, cal no deixar-la)
    if ('zone' in c) {
      const l = v.world.places[c.zone];
      if (l) return { k: 'hold', pos: l.pos, radius: l.radius };
    }
    return f.waves?.length ? { k: 'hide' } : { k: 'wait' };
  }

  /** Sense res a fer: la marca del HUD, si n'hi ha. */
  private fallback(): Goal {
    const d = this.v.destination();
    return d ? { k: 'go', pos: d.pos } : { k: 'wait' };
  }

  // ─── Les maniobres ─────────────────────────────────────────────────────────────

  /** Els controls d'aquest pas. */
  frame(): Frame {
    const v = this.v, p = v.player;
    const f: Frame = { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, fire: false, interact: false, act: false, pause: false, cruise: false, map: false, flight: false, skip: false };
    this.pulse = !this.pulse;
    if (v.choosing) {
      f.interact = this.pulse;
      return f;
    }
    if (!p.alive) return f;
    const g = (this.goal = this.plan());
    this.aim = null;
    if (g.k === 'surface') return this.surfaceFrame(f);
    // (aterrada a una altra plataforma de la que toca, de passada: també cal enlairar-se)
    if (v.landed && (g.k !== 'land' || p.pos.distanceTo(g.pos) > 12)) {
      // Aterrada i cal anar a una altra banda: enlairar-se. (El joc s'enlaira quan el gas puja per sobre del que hi
      // havia en aterrar: primer, gas a zero un moment.)
      this.leaving ??= v.now;
      f.throttle = v.now - this.leaving < 0.4 ? 0 : 1;
      f.pitch = 0.6;
      return f;
    }
    this.leaving = null;
    switch (g.k) {
      case 'go':
        this.travel(f, g.pos, Infinity);
        break;
      case 'hold':
        this.hold(f, g.pos, g.radius);
        break;
      case 'land':
        this.land(f, g.pos, g.speed);
        break;
      case 'dock':
        this.dock(f, g.hose);
        break;
      case 'attach':
        this.hold(f, g.pos, 30);
        f.interact = p.pos.distanceTo(g.pos) < 45 && this.pulse;
        break;
      case 'interact':
        this.hold(f, g.pos, g.radius);
        f.interact = p.pos.distanceTo(g.pos) < g.radius && this.pulse;
        break;
      case 'hide':
        this.hide(f);
        break;
      case 'show': {
        const e = this.nearest(this.enemies());
        if (e) this.hold(f, e.pos.clone().add(p.pos.clone().sub(e.pos).setLength(220)), 60);
        else this.coast(f);
        break;
      }
      case 'sting':
        this.sting(f);
        break;
      case 'siphon':
        this.travel(f, g.ship.pos, 0, 18);
        break;
      case 'attack':
        this.travel(f, g.pos, 0, 70);
        break;
      case 'wait':
        this.coast(f);
        break;
    }
    // Les feines de sempre: tapar la xucladora que hi ha a l'abast, i disparar si es pot i hi ha un blanc davant.
    if (v.siphonInReach()) f.act = true;
    this.fire(f);
    return f;
  }

  /** Girar cap a un punt, esquivant les roques del camí. Torna com està d'alineada (cosinus). */
  private steer(f: Frame, to: V3, gain = 2.2): { dist: number; align: number; rock: boolean } {
    const v = this.v, p = v.player;
    this.aim = to;
    const d = to.clone().sub(p.pos);
    const dist = d.length();
    d.normalize();
    const fwd = p.forward(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(p.obj.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.obj.quaternion);
    // una roca al camí (fins a 260 m, o fins al destí): desviar-se cap a fora
    let worst: { lat: V3; r: { pos: V3; r: number } } | null = null, wd = Infinity;
    for (const r of v.world.rocks) {
      const w = r.pos.clone().sub(p.pos);
      const al = w.dot(d);
      if (al < 0 || al > Math.min(260, dist + r.r)) continue;
      const lat = w.clone().sub(d.clone().multiplyScalar(al));
      if (lat.length() < r.r + 16 && al < wd) {
        wd = al;
        worst = { lat, r };
      }
    }
    if (worst && worst.r.pos.distanceTo(to) > worst.r.r + 4) {
      const out = worst.lat.lengthSq() > 1 ? worst.lat.clone().normalize().multiplyScalar(-1) : up.clone();
      d.add(out.multiplyScalar(1.4)).normalize();
    }
    const x = d.dot(right), y = d.dot(up), z = d.dot(fwd);
    f.yaw = clamp(Math.atan2(x, z) * gain);
    f.pitch = clamp(Math.atan2(y, z) * gain);
    f.roll = clamp(right.y * 2.5);
    return { dist, align: z, rock: !!(worst && worst.r.pos.distanceTo(to) > worst.r.r + 4) };
  }

  /** El gas per anar a `speed` m/s (amb l'assistència, la nau va a gas × velocitat màxima). */
  private gas(speed: number): number {
    const p = this.v.player;
    return clamp(speed / (p.spec.maxSpeed * p.limit), 0, 1);
  }

  /**
   * Per on passar per anar a `to`, si entremig hi ha un sòlid. Per entrar a un moll (o sortir-ne), per la boca: primer
   * davant seu, i després la boca mateixa (com la marca d'entrada del HUD). Els altres es rodegen: un punt des d'on es
   * vegi el destí. `slack`: el que hi pot haver de tapat just abans del destí (un blanc o un lloc enganxats a un sòlid).
   */
  private via(to: V3, slack: number): { pos: V3; speed: number } | null {
    const v = this.v, w = v.world, p = v.player.pos;
    const so = w.solids.find((x) => x.blocks(p, short(p, to, slack)));
    if (!so && v.now >= this.stuckUntil) {
      this.detour = null;
      return null;
    }
    const ent = so && w.entrances[so.id];
    if (so && ent) {
      const inside = (q: V3) => q.distanceTo(so.centre) < so.radius;
      if (inside(p) && !inside(to)) return { pos: w.sees(p, ent.front) ? ent.front : ent.mouth, speed: 12 };
      if (inside(to)) {
        const seesMouth = w.sees(p, ent.mouth) && p.distanceTo(ent.front) < p.distanceTo(ent.mouth) + 30;
        return { pos: seesMouth || p.distanceTo(ent.front) < 25 ? ent.mouth : ent.front, speed: 12 };
      }
    }
    const d = this.detour;
    if (!d || d.to.distanceTo(to) > 60 || d.pos.distanceTo(p) < 25 || v.now - d.at > 8) this.detour = { to: to.clone(), pos: this.around(to, so, slack), at: v.now };
    return { pos: this.detour!.pos, speed: 20 };
  }

  /** Un punt de pas per rodejar un sòlid: on s'arriba recte i des d'on es veu el destí, fent la mínima volta. */
  private around(to: V3, so: Solid | undefined, slack: number): V3 {
    const w = this.v.world, p = this.v.player.pos;
    const free = (a: V3, b: V3) => !w.solids.some((x) => x.blocks(a, b));
    const cands: V3[] = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) {
          if (!x && !y && !z) continue;
          const dir = new THREE.Vector3(x, y, z).normalize();
          cands.push(to.clone().addScaledVector(dir, 45), to.clone().addScaledVector(dir, 110));
          if (so) cands.push(so.centre.clone().addScaledVector(dir, so.radius + 30));
        }
    let best: V3 | null = null, bd = Infinity;
    for (const c of cands) {
      const near = c.distanceTo(p);
      // (no tornar a triar el mateix punt, si és on s'ha encallat)
      if (near < 25 || !free(p, c)) continue;
      // (des d'on no es veu el destí també val, si no n'hi ha cap de millor: des d'allà se'n buscarà un altre)
      const score = near + c.distanceTo(to) + (free(c, short(c, to, slack)) ? 0 : 2000);
      if (score < bd) {
        bd = score;
        best = c;
      }
    }
    return best ?? p.clone().add(p.clone().sub(so?.centre ?? to).setLength(80));
  }

  /**
   * Si fa estona que vol avançar i no es mou (ha topat amb alguna cosa), una estona per un altre camí. Es mira el que s'ha
   * mogut, no la velocitat: el raig d'una plataforma la porta a poc a poc, i va bé.
   */
  private watchStuck(want: number) {
    const v = this.v, p = v.player.pos, l = this.last;
    if (!l || want < 6 || l.pos.distanceTo(p) > 8 || v.now - l.seen > 0.5) this.last = { pos: p.clone(), at: v.now, seen: v.now };
    else {
      l.seen = v.now;
      if (v.now - l.at < 2.5) return;
      this.last = null;
      this.stuckUntil = v.now + 4;
      this.detour = null;
    }
  }

  private detour: { to: V3; pos: V3; at: number } | null = null;
  private stuckUntil = -1;
  private last: { pos: V3; at: number; seen: number } | null = null;

  /** Anar a un punt: de pressa si és lluny (turbo, creuer), i arribar-hi a `arrive` m/s (o quedar-se a `stop` m). */
  private travel(f: Frame, to: V3, arrive: number, stop = 0, slack = 10) {
    const v = this.v, p = v.player;
    // (per una ruta d'anells s'hi va recte: ja passa per on cal)
    const ring = v.routeId ? v.world.routes[v.routeId]?.next : null;
    const wp = ring?.equals(to) && v.now >= this.stuckUntil ? null : this.via(to, slack);
    if (wp) {
      to = wp.pos;
      arrive = wp.speed;
      stop = 0;
    }
    const s = this.steer(f, to);
    const route = v.routeId ? v.world.routes[v.routeId] : undefined;
    const vmax = route?.vmax ?? Infinity;
    const left = Math.max(0, s.dist - stop);
    // la velocitat a què es pot frenar abans d'arribar (més una mica, si es pot arribar de pressa)
    let want = Math.min(Math.sqrt(2 * p.spec.accel * 1.2 * left) + arrive, left * 0.9 + arrive);
    if (s.align < 0.95) want = Math.min(want, p.spec.maxSpeed * 0.45);
    if (s.rock) want = Math.min(want, p.spec.maxSpeed * 0.5);
    if (vmax < 1e5) want = Math.min(want, vmax * 0.8);
    this.watchStuck(want);
    f.throttle = this.gas(want);
    const onRoute = !!route?.next && vmax > 1e5 && route.next.equals(to);
    f.boost = !onRoute ? s.dist > 700 && s.align > 0.985 && vmax > 1e5 : s.align > 0.985 && (route?.radius ?? 0) >= 12;
    if (onRoute && s.align > 0.9) f.throttle = 1;
    // el creuer per anar lluny (un cop), i sortir-ne a prop
    if (s.dist > 3000 && s.align > 0.95 && !p.cruising && !this.cruiseAsked) {
      f.cruise = true;
      this.cruiseAsked = true;
    }
    if (p.cruising && s.dist < 1500) f.cruise = true;
    if (s.dist < 1500) this.cruiseAsked = false;
  }

  /** Anar a un lloc i quedar-s'hi a dins, quieta (per a les mesures i les esperes). */
  private hold(f: Frame, to: V3, radius: number) {
    const p = this.v.player;
    const d = p.pos.distanceTo(to);
    const inner = Math.max(4, radius * 0.4);
    // (si el centre del lloc és dins d'un sòlid, n'hi ha prou de ser a dins del lloc)
    const enough = d < inner || (d < radius * 0.85 && !this.v.world.sees(p.pos, to));
    if (!enough) {
      this.travel(f, to, 0, 0, Math.max(4, radius * 0.7));
      // (a dins del lloc, ben a poc a poc: no se'n surti per l'altra banda)
      if (d < radius) f.throttle = Math.min(f.throttle, this.gas(Math.max(2, d * 0.3)));
      f.boost = f.boost && d > radius * 3;
      return;
    }
    this.aim = to;
    f.throttle = 0;
    f.roll = clamp(new THREE.Vector3(1, 0, 0).applyQuaternion(p.obj.quaternion).y * 2.5);
  }

  /** Aterrar a una plataforma: s'hi va, es frena a poc a poc i, a sobre, es deixa anar (el raig la fa baixar). */
  private land(f: Frame, to: V3, speed: number) {
    const v = this.v, p = v.player;
    if (v.landed) {
      f.throttle = 0;
      return;
    }
    const d = p.pos.distanceTo(to);
    this.travel(f, to, Math.min(speed * 0.5, 3), 0, 4);
    // (a menys de la velocitat que demana la plataforma quan s'hi arriba)
    if (!this.detour) f.throttle = Math.min(f.throttle, this.gas(Math.max(1.5, speed * 0.6) + Math.max(0, d - 8) * 0.35));
    f.boost = f.boost && d > 400;
  }

  /** La mànega (es mou): entrar-hi per darrere, encarada com la mànega, a la velocitat de la nau i una mica més. */
  private dock(f: Frame, h: Hose) {
    const p = this.v.player;
    const dm = h.tip.distanceTo(p.pos);
    if (dm > 400) {
      // lluny: anar cap a un punt per darrere de la mànega
      this.travel(f, h.tip.clone().addScaledVector(h.dir, -120), h.ship.speed + 10);
      return;
    }
    // (un punt de la línia d'entrada, darrere la boca, que s'acosta a la boca a mesura que s'hi acosta la nau)
    const back = h.tip.clone().addScaledVector(h.dir, -Math.min(60, dm * 0.6));
    const side = p.pos.clone().sub(h.tip);
    const behind = side.dot(h.dir) < -4;
    // si és pel davant o pel costat de la boca, primer rodejar-la per darrere
    const to = behind || dm < 20 ? back : h.tip.clone().addScaledVector(h.dir, -80).add(side.clone().projectOnPlane(h.dir).setLength(40));
    this.steer(f, to, 2.5);
    f.throttle = this.gas(h.ship.speed + clamp(dm * 0.2, 1.5, 9));
    f.boost = false;
  }

  /** Amagar-se: darrere una roca que les guardes no veuen, i quieta. */
  private hide(f: Frame) {
    const v = this.v;
    const en = this.enemies();
    if (!en.length) {
      this.coast(f);
      return;
    }
    if (!this.hideSpot || v.now - this.hideSpot.at > 3 || !this.safe(this.hideSpot.pos, en)) this.hideSpot = { pos: this.spot(en), at: v.now };
    this.hold(f, this.hideSpot.pos, 14);
  }

  /** Un amagatall: el punt darrere d'una roca (de cara a fora de les guardes) més a prop que cap guarda no veu. */
  private spot(en: Ship[]): V3 {
    const v = this.v, p = v.player;
    const c = new THREE.Vector3();
    for (const s of en) c.add(s.pos);
    c.multiplyScalar(1 / en.length);
    let best: V3 | null = null, bd = Infinity;
    for (const r of v.world.rocks) {
      if (r.r < 12) continue;
      const d = r.pos.distanceTo(p.pos);
      if (d > 1400) continue;
      const at = r.pos.clone().add(r.pos.clone().sub(c).setLength(r.r + 14));
      // (més a prop de la nau, i més lluny de les guardes: a menys de 300 m d'una, quan hi arribes ja t'ha vist)
      const score = at.distanceTo(p.pos) - at.distanceTo(c) * 0.8;
      if (score < bd && en.every((s) => s.pos.distanceTo(at) > 300) && this.safe(at, en)) {
        bd = score;
        best = at;
      }
    }
    // cap roca: lluny de les guardes
    return best ?? p.pos.clone().add(p.pos.clone().sub(c).setLength(700));
  }

  /** Si cap guarda veu aquest punt (o és massa lluny per veure-hi). */
  private safe(at: V3, en: Ship[]): boolean {
    return en.every((s) => s.pos.distanceTo(at) > 900 || !this.v.world.sees(s.pos, at));
  }

  /** El fibló: a la cua de la guarda activa més propera. */
  private sting(f: Frame) {
    const v = this.v, p = v.player;
    const g = this.nearest(this.enemies().filter((s) => s.kind === 'guard' && s.stunned <= v.now));
    if (!g) return this.coast(f);
    const d = g.pos.distanceTo(p.pos);
    this.travel(f, d > 120 ? g.pos.clone().addScaledVector(g.forward(), -60) : g.pos, g.speed);
    if (d < 300 && g.pos.clone().sub(p.pos).normalize().dot(p.forward()) > 0.97) f.fire = true;
  }

  /** Res a fer: endavant a poc a poc, recta. */
  private coast(f: Frame) {
    const p = this.v.player;
    f.throttle = 0.15;
    f.roll = clamp(new THREE.Vector3(1, 0, 0).applyQuaternion(p.obj.quaternion).y * 2.5);
  }

  /** Disparar: si es pot, i el que hi ha davant és un blanc o una guarda. */
  private fire(f: Frame) {
    const v = this.v, p = v.player, fwd = p.forward();
    if (!v.canFire || !v.cannons) return;
    const ahead = (q: V3, r: number) => {
      const w = q.clone().sub(p.pos);
      const d = w.length();
      return d < 420 && w.normalize().dot(fwd) > Math.cos(Math.atan2(r, d));
    };
    if (v.targets.some((b) => !b.done && ahead(b.pos, (b.def.radius ?? 14) * 0.9)) || this.enemies().some((s) => ahead(s.pos, 10))) f.fire = true;
    // (el que cal trencar i no és cap blanc: les roques d'un tap)
    if (this.goal.k === 'attack' && ahead(this.goal.pos, 10)) f.fire = true;
    // (el raig: es deixa anar el clic quan ja ha fixat el blanc)
    if (v.rayLock) f.fire = false;
  }

  /** A la superfície: aterrar a la plataforma de la vila, tombar la torre si cal, i pujar quan toca sortir. */
  private surfaceFrame(f: Frame): Frame {
    const v = this.v, p = v.player, sup = v.surface()!;
    const fq = v.mission && !v.mission.done ? v.mission.current?.doneWhen : undefined;
    const fwd = p.forward(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(p.obj.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.obj.quaternion);
    const leaving = (fq && hasNotSurface(fq)) || !v.mission || v.mission.done;
    const head = (to: V3, k = 2.2) => {
      this.aim = to;
      const d = to.clone().sub(p.pos).normalize();
      f.yaw = clamp(Math.atan2(d.dot(right), d.dot(fwd)) * k);
      f.pitch = clamp(Math.atan2(d.dot(up), d.dot(fwd)) * k);
      f.roll = clamp(right.y * 2.5);
    };
    if (sup.grounded) {
      f.throttle = leaving ? 1 : 0;
      return f;
    }
    if (leaving) {
      f.throttle = 1;
      f.boost = true;
      f.pitch = clamp((0.75 - fwd.y) * 3);
      f.roll = clamp(right.y * 2.5);
      return f;
    }
    if (fq && hasDestroyed(fq, 'tower') && !sup.towerDown) {
      const tw = sup.towerCentre, dist = tw.distanceTo(p.pos);
      if (dist < 380) this.fleeTower = true;
      if (dist > 1000) this.fleeTower = false;
      head(this.fleeTower ? tw.clone().add(p.pos.clone().sub(tw).setY(0).normalize().multiplyScalar(1200)).setY(tw.y + 120) : tw);
      f.throttle = 0.7;
      f.fire = !this.fleeTower && dist < 1300 && tw.clone().sub(p.pos).normalize().dot(fwd) > 0.96 && !sup.rayLock;
      return f;
    }
    const pad = sup.pad, dxz = Math.hypot(pad.x - p.pos.x, pad.z - p.pos.z), alt = p.pos.y - pad.y;
    if (dxz > 380) {
      head(pad.clone().setY(pad.y + 160));
      f.throttle = clamp(dxz / 900, 0.55, 1);
      return f;
    }
    // A prop: es frena fins a la suspensió (aquí amunt/avall fa pujar i baixar) i s'hi va a poc a poc; a sobre, avall.
    const h = pad.clone().sub(p.pos).setY(0).normalize();
    this.aim = pad;
    f.yaw = clamp(Math.atan2(h.dot(right), h.dot(fwd)) * 2);
    f.roll = clamp(right.y * 2.5);
    f.throttle = dxz < 22 ? 0 : clamp(dxz / 600, 0.06, 0.3);
    f.pitch = dxz > 60 ? clamp((50 - alt) / 30) : alt > 12 ? -0.6 : 0;
    f.interact = this.pulse;
    return f;
  }

  private fleeTower = false;
  /** Quan ha començat a enlairar-se (aterrada). */
  private leaving: number | null = null;

  private enemies(): Ship[] {
    return this.v.ships.filter((s) => s.alive && s.equip === 'draga' && !s.passive && s.kind !== 'siphon');
  }

  private nearest(ss: Ship[]): Ship | null {
    const p = this.v.player.pos;
    return ss.sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0] ?? null;
  }
}

/** El punt de la recta a→b que queda `m` metres abans de `b`. */
function short(a: V3, b: V3, m: number): V3 {
  const d = a.distanceTo(b);
  return d <= m ? a.clone() : b.clone().lerp(a, m / d);
}

function hasKey(c: Cond, k: string): boolean {
  if (k in c) return true;
  if ('all' in c) return c.all.some((x) => hasKey(x, k));
  if ('any' in c) return c.any.some((x) => hasKey(x, k));
  if ('not' in c) return hasKey(c.not, k);
  return false;
}

function hasNotSurface(c: Cond): boolean {
  if ('not' in c) return 'surface' in c.not || 'landSurface' in c.not;
  if ('all' in c) return c.all.some(hasNotSurface);
  if ('any' in c) return c.any.some(hasNotSurface);
  return false;
}

function hasDestroyed(c: Cond, id: string): boolean {
  if ('destroyed' in c) return c.destroyed === id;
  if ('all' in c) return c.all.some((x) => hasDestroyed(x, id));
  if ('any' in c) return c.any.some((x) => hasDestroyed(x, id));
  return false;
}
