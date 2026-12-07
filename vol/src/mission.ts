/**
 * El lector de missions: una missió és un JSON (games/vesper/game/missions/). Aquest fitxer només sap llegir-la i
 * fer-la avançar; el que passa al món (fer aparèixer naus, la ràdio, la llum dels fars) ho fa el joc (`MissionHost`).
 *
 * Les condicions tenen la mateixa forma que les del narrative-core (una clau principal diu de quin tipus són, i
 * `all`/`any`/`not` les combinen), amb les de l'espai: `zona`, `onadesAcabades`, `interaccio`, `llumFar`, `anells`,
 * `peces`, `mesura`, `atraca`, `acobla`, `amagada`, `remolcant` i `estat`.
 */
import type { Capacitat, Mida } from './flota';
import type { Estat } from './converses';

export type Cond =
  | { zona: string; qui?: 'jugador' | 'qualsevol' }
  | { onadesAcabades: true }
  | { interaccio: string }
  | { llumFar: string; menysDe?: number; almenys?: number }
  /** Els anells passats d'una ruta: tots, o `almenys` tants. */
  | { anells: string; almenys?: number }
  /** Les peces recollides d'un grup: totes, o `almenys` tantes. */
  | { peces: string; almenys?: number }
  /** La jugadora ha estat `segons` (en total, durant la fase) dins un lloc: el temps que algú hi fa una feina. */
  | { mesura: string; segons: number }
  /** La jugadora és al punt d'atracada (una plataforma) i va prou a poc a poc (`velocitat`, per defecte 8). */
  | { atraca: string; velocitat?: number }
  /** La jugadora ha ficat el morro a la mànega de repostatge d'una nau (la Cantimplora) i hi ha estat `segons`. */
  | { acobla: string; segons?: number }
  /** Fa `segons` que cap guarda veu la jugadora (i ja han sortit totes les naus de la fase). */
  | { amagada: number }
  /** La jugadora duu aquest objecte enganxat al cable. */
  | { remolcant: string }
  /** Un valor de l'estat (el que s'ha triat): que hi sigui, o que sigui `es`. */
  | { estat: string; es?: string }
  /** Fa almenys tants segons que ha començat la fase (per a `fallaQuan`: un encàrrec amb pressa). */
  | { temps: number }
  /** Les guardes que la jugadora ha deixat sense motors amb el fibló (la Vespa) durant la fase. */
  | { inhibides: number }
  /** Els blancs destruïts (els de la missió que comencen per `destruits`): tots, o `almenys` tants. */
  | { destruits: string; almenys?: number }
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond };

export type Efecte =
  | { radio: string[] }
  | { llumFar: string; posa?: number; suma?: number }
  | { dona: { credits?: number; merit?: number; modul?: string } }
  /** Fixa valors a l'estat (com a les converses de l'hangar). */
  | { fixa: Estat }
  /** Treu un objecte de la missió (p. ex. en Sis, un cop desmuntat). */
  | { amaga: string };

export interface Onada {
  /** Segons des que comença la fase. */
  als: number;
  /** Quantes naus de cada tipus. */
  naus: Record<string, number>;
  /** Un lloc del món. */
  des_de: string;
  /**
   * `ataca` (per defecte): les guardes cacen la jugadora si la veuen (les xucladores van al far). `mira`: vigilen de
   * prop, però no disparen. `patrulla`: fan voltes al voltant del lloc amb la llanterna, i si la veuen donen l'alarma.
   */
  actitud?: 'ataca' | 'mira' | 'patrulla';
}

/**
 * Una cosa de la Kessel que es pot destruir (missions amb `armes`): un hangar, una antena, el compressor. `lloc` és un
 * lloc del món; si hi ha `model`, el joc el posa (`antena`); si no, és una peça d'un model del món (les portes dels
 * hangars de la drassana: la marca `blanc_*`, que el món apunta al lloc).
 */
export interface Blanc {
  id: string;
  lloc: string;
  nom: string;
  /** Quants trets aguanta (en punts de mal). */
  vida: number;
  /** Fins on toquen els trets (per defecte, 14). */
  radi?: number;
  model?: string;
  /** Cap on mira l'objecte que posa el joc (un lloc): les bombes de la Draga, de cara a la boca. */
  mirant?: string;
}

/** Una decisió en ple vol: la pregunta i les opcions. La fase s'acaba quan se'n tria una. */
export interface Tria {
  pregunta: string;
  opcions: { text: string; fixa?: Estat; radio?: string[]; va?: string }[];
}

/** Una cosa de la missió que hi ha a l'espai (en Sis): es pot remolcar. */
export interface Objecte {
  id: string;
  model: string;
  lloc: string;
  nom: string;
  /** Com se'n parla en una frase («en Sis»); si no hi és, el nom. */
  dit?: string;
}

/**
 * Una nau de la Junta que espera (la Cantimplora): s'hi xoca, i porta la mànega de repostatge per acoblar-s'hi. Es
 * diu pel nom de la nau (`acobla: "cantimplora"`).
 */
export interface Aparcada {
  nau: string;
  lloc: string;
  mirant: string;
  /** El lloc de les rodalies (per tornar-hi), que el joc defineix en posar-la. */
  aprop?: string;
  /** Si vola: fa voltes (un cercle de `radi`, cap a la dreta) a aquesta velocitat. */
  vol?: { velocitat: number; radi: number };
}

export interface Durant {
  als?: number;
  quan?: Cond;
  radio: string[];
}

export interface Fase {
  id: string;
  objectiu: string;
  /** La ruta d'anells que es veu durant la fase. */
  anells?: string;
  /** Les peces que es veuen (i es poden recollir) durant la fase. */
  peces?: string;
  /** L'objecte que la jugadora remolca durant la fase. */
  remolca?: string;
  /** El text de l'avís d'interacció («Prem E per ...»). */
  accio?: string;
  /** La velocitat màxima per passar els anells (aproximació a un moll): si es passa més de pressa, no compta. */
  velocitatMax?: number;
  /** Una decisió: la fase s'acaba en triar (i no cal `fetQuan`). */
  tria?: Tria;
  fetQuan?: Cond;
  /** Després d'aquesta fase, la fase `seguent` en comptes de la de sota; o `fi`, la missió s'acaba. */
  seguent?: string;
  fi?: boolean;
  onades?: Onada[];
  durant?: Durant[];
  fallaQuan?: Cond;
  siFalla?: { radio?: string[]; efectes?: Efecte[]; tornaA: string };
  enAcabar?: Efecte[];
}

export interface Cadira {
  rol: string;
  /** Qui l'ocupa si no hi ha cap persona; null és la cadira de la jugadora. */
  bot: string | null;
  /** La nau, si no és la de sempre del bot (a la missió 1, l'Iri pilota la Cantimplora). */
  nau?: string;
  /** `fase`: el bot va cap al lloc de la fase d'ara i s'hi espera (la Juana, a la missió 3). */
  segueix?: 'fase';
}

export interface Missio {
  id: string;
  temporada: string;
  /** El número dins la temporada (les de la història); els encàrrecs, 0. */
  numero: number;
  /** `historia` (per defecte): les de la temporada, en ordre. `encarrec`: feines d'una estació, amb una nau d'allà. */
  tipus?: 'historia' | 'encarrec';
  /** L'estació on surt al tauler (game/estacions.json). */
  estacio?: string;
  /** Què cal per veure-la al tauler: haver fet unes missions, i un mèrit. */
  requereix?: { missions?: string[]; merit?: number };
  titol: string;
  /** Un text curt per al menú. */
  resum: string;
  /**
   * Un repte del simulador (game/simulador/): els temps de les medalles, en segons. No compta a la temporada; l'or, el
   * primer cop, dona `merit`.
   */
  simulador?: { or: number; plata: number; bronze: number; merit?: number };
  /**
   * A la temporada (viatjant), on comença: quan la jugadora hi arriba (per defecte, `inici.lloc`). Abans, durant el
   * viatge, la ràdio diu `crida`.
   */
  trobada?: string;
  crida?: string[];
  inici: { lloc: string; mirant: string; radio?: string[]; efectes?: Efecte[] };
  /**
   * Les condicions de la nau: `nivell` per als bots i les guardes; `classes` (les naus que hi serveixen), `cal` (el que
   * ha de saber fer) i `midaMax` (fins a quina mida) per a la de la jugadora.
   */
  nau: { nivell: number; classes?: string[]; cal?: Capacitat[]; midaMax?: Mida };
  cadires: Cadira[];
  /** Una missió de disparar: els canons es poden fer servir sempre (no cal que t'hagin disparat abans). */
  armes?: boolean;
  /** Les coses que es poden destruir (vegeu `Blanc`). */
  blancs?: Blanc[];
  aparcades?: Aparcada[];
  objectes?: Objecte[];
  fases: Fase[];
  enAcabar: Efecte[];
  /** On tornes si et destrueixen (per defecte, al costat del far de Ferrum); hi tornes mirant cap a `inici.mirant`. */
  reaparicio?: string;
  /** Files de més a la pantalla final: un nom i un text amb valors de l'estat («{sisNom}»). */
  mostra?: { etiqueta: string; valor: string }[];
}

export interface MissionHost {
  inZona(lloc: string, qui: 'jugador' | 'qualsevol'): boolean;
  llumFar(far: string): number;
  setLlumFar(far: string, v: number): void;
  spawn(tipus: string, desDe: string, tag: number, actitud: 'ataca' | 'mira' | 'patrulla'): void;
  enemiesAlive(tag: number): number;
  clearEnemies(): void;
  radio(ids: string[]): void;
  objective(textKey: string | null): void;
  reward(r: { credits?: number; merit?: number; modul?: string }): void;
  completed(): void;
  anells(ruta: string): { passats: number; total: number };
  mostraRuta(ruta: string | null): void;
  peces(grup: string): { agafades: number; total: number };
  mostraPeces(grup: string | null): void;
  /** Si la jugadora és al punt d'atracada `lloc` amb una velocitat per sota de `vel`. */
  atracada(lloc: string, vel: number): boolean;
  /** Els segons que fa que la jugadora és acoblada a la mànega d'aquesta nau (0 si no ho és). */
  acoblada(nau: string): number;
  /** Els segons que fa que cap guarda no veu la jugadora. */
  amagada(): number;
  /** Quantes guardes ha deixat sense motors la jugadora durant la fase. */
  inhibides(): number;
  /** Quants blancs destruïts tenen un id que comença així, i quants n'hi ha. */
  destruits(prefix: string): { fets: number; total: number };
  /** Comença una fase: les guardes de les fases d'abans se'n van (les que vigilen, no), i la vista torna a zero. */
  novaFase(run: number): void;
  /** S'ha acabat una fase (p. ex. si era una atracada, la nau es queda quieta a la plataforma). */
  faseFeta(f: Fase): void;
  estat(clau: string): string | boolean | undefined;
  fixa(e: Estat): void;
  amaga(objecte: string): void;
  remolca(objecte: string | null): void;
  remolcant(objecte: string): boolean;
  /** Ensenya la decisió; crida `tria(i)` quan s'ha triat. */
  tria(t: Tria, tria: (i: number) => void): void;
}

export class MissionRunner {
  phase = 0;
  phaseTime = 0;
  done = false;
  /** Cada vegada que comença (o torna a començar) una fase, un número nou: les naus d'aquell intent. */
  private run = 0;
  private wavesSpawned = new Set<number>();
  private durantFired = new Set<number>();
  private interactions = new Set<string>();
  /** Els segons que la jugadora ha passat dins de cada lloc de `mesura`, aquesta fase. */
  private readonly mesures = new Map<string, number>();
  private triada: number | null = null;

  constructor(readonly def: Missio, private readonly host: MissionHost) {}

  start() {
    this.apply(this.def.inici.efectes);
    if (this.def.inici.radio) this.host.radio(this.def.inici.radio);
    this.enter(0);
  }

  get current(): Fase | undefined {
    return this.def.fases[this.phase];
  }

  /** Les interaccions que la fase d'ara espera i encara no s'han fet (per ensenyar «Prem E»). */
  get waitingInteractions(): string[] {
    const f = this.current;
    return f?.fetQuan && !this.done ? findInteractions(f.fetQuan).filter((x) => !this.interactions.has(x)) : [];
  }

  fet(id: string) {
    return this.interactions.has(id);
  }

  /** La feina en marxa (mesura) de la fase: on, quant s'hi ha fet i quant cal, per a la barra del HUD. */
  get mesura(): { lloc: string; fet: number; cal: number } | null {
    const c = this.current?.fetQuan && !this.done ? findMesura(this.current.fetQuan) : null;
    return c ? { lloc: c.mesura, fet: this.mesures.get(c.mesura) ?? 0, cal: c.segons } : null;
  }

  interact(id: string) {
    this.interactions.add(id);
  }

  private enter(i: number) {
    this.phase = i;
    this.phaseTime = 0;
    this.run++;
    this.host.novaFase(this.run);
    this.wavesSpawned.clear();
    this.durantFired.clear();
    this.interactions.clear();
    this.mesures.clear();
    this.triada = null;
    const f = this.def.fases[i];
    this.host.objective(f?.objectiu ?? null);
    this.host.mostraRuta(f?.anells ?? null);
    this.host.mostraPeces(f?.peces ?? null);
    this.host.remolca(f?.remolca ?? null);
    if (f?.tria) {
      const run = this.run;
      this.host.tria(f.tria, (k) => {
        if (this.run === run) this.triada = k;
      });
    }
  }

  private apply(efs: Efecte[] | undefined) {
    for (const e of efs ?? []) {
      if ('radio' in e) this.host.radio(e.radio);
      else if ('llumFar' in e) {
        const v = e.posa ?? this.host.llumFar(e.llumFar) + (e.suma ?? 0);
        this.host.setLlumFar(e.llumFar, v);
      } else if ('dona' in e) this.host.reward(e.dona);
      else if ('fixa' in e) this.host.fixa(e.fixa);
      else if ('amaga' in e) this.host.amaga(e.amaga);
    }
  }

  private test(c: Cond): boolean {
    if ('all' in c) return c.all.every((x) => this.test(x));
    if ('any' in c) return c.any.some((x) => this.test(x));
    if ('not' in c) return !this.test(c.not);
    if ('zona' in c) return this.host.inZona(c.zona, c.qui ?? 'qualsevol');
    if ('interaccio' in c) return this.interactions.has(c.interaccio);
    if ('llumFar' in c) {
      const v = this.host.llumFar(c.llumFar);
      return (c.menysDe === undefined || v < c.menysDe) && (c.almenys === undefined || v >= c.almenys);
    }
    if ('anells' in c) {
      const a = this.host.anells(c.anells);
      return a.passats >= (c.almenys ?? a.total);
    }
    if ('peces' in c) {
      const a = this.host.peces(c.peces);
      return a.agafades >= (c.almenys ?? a.total);
    }
    if ('mesura' in c) return (this.mesures.get(c.mesura) ?? 0) >= c.segons;
    if ('atraca' in c) return this.host.atracada(c.atraca, c.velocitat ?? 8);
    if ('acobla' in c) return this.host.acoblada(c.acobla) >= (c.segons ?? 3);
    if ('amagada' in c) {
      const all = (this.current?.onades ?? []).every((_, i) => this.wavesSpawned.has(i));
      return all && this.host.amagada() >= c.amagada;
    }
    if ('remolcant' in c) return this.host.remolcant(c.remolcant);
    if ('temps' in c) return this.phaseTime >= c.temps;
    if ('inhibides' in c) return this.host.inhibides() >= c.inhibides;
    if ('destruits' in c) {
      const d = this.host.destruits(c.destruits);
      return d.fets >= (c.almenys ?? d.total);
    }
    if ('estat' in c) {
      const v = this.host.estat(c.estat);
      return c.es === undefined ? !!v : v === c.es;
    }
    if ('onadesAcabades' in c) {
      const f = this.current;
      const all = (f?.onades ?? []).every((_, i) => this.wavesSpawned.has(i));
      return all && this.host.enemiesAlive(this.run) === 0;
    }
    return false;
  }

  update(dt: number) {
    const f = this.current;
    if (this.done || !f) return;
    this.phaseTime += dt;
    f.onades?.forEach((o, i) => {
      if (this.wavesSpawned.has(i) || this.phaseTime < o.als) return;
      this.wavesSpawned.add(i);
      for (const [tipus, n] of Object.entries(o.naus)) for (let k = 0; k < n; k++) this.host.spawn(tipus, o.des_de, this.run, o.actitud ?? 'ataca');
    });
    f.durant?.forEach((d, i) => {
      if (this.durantFired.has(i)) return;
      const ok = d.quan ? this.test(d.quan) : this.phaseTime >= (d.als ?? 0);
      if (!ok) return;
      this.durantFired.add(i);
      this.host.radio(d.radio);
    });
    if (f.fallaQuan && this.test(f.fallaQuan) && f.siFalla) {
      this.host.clearEnemies();
      if (f.siFalla.radio) this.host.radio(f.siFalla.radio);
      this.apply(f.siFalla.efectes);
      const back = this.def.fases.findIndex((x) => x.id === f.siFalla!.tornaA);
      this.enter(back >= 0 ? back : this.phase);
      return;
    }
    // La feina (mesura) avança mentre la jugadora és al lloc.
    const m = f.fetQuan ? findMesura(f.fetQuan) : null;
    if (m && this.host.inZona(m.mesura, 'jugador')) this.mesures.set(m.mesura, (this.mesures.get(m.mesura) ?? 0) + dt);

    let next: string | undefined = f.seguent;
    if (f.tria) {
      if (this.triada === null) return;
      const o = f.tria.opcions[this.triada]!;
      if (o.fixa) this.host.fixa(o.fixa);
      if (o.radio) this.host.radio(o.radio);
      next = o.va ?? next;
    } else if (!f.fetQuan || !this.test(f.fetQuan)) return;
    this.host.faseFeta(f);
    this.apply(f.enAcabar);
    const to = next ? this.def.fases.findIndex((x) => x.id === next) : this.phase + 1;
    if (!f.fi && to >= 0 && to < this.def.fases.length) this.enter(to);
    else {
      this.done = true;
      this.host.objective(null);
      this.host.mostraPeces(null);
      this.host.remolca(null);
      this.apply(this.def.enAcabar);
      this.host.completed();
    }
  }
}

/** La primera condició d'un tipus dins d'una altra (p. ex. el lloc on s'ha d'atracar, per al HUD). */
export function trobaCond<K extends string>(c: Cond | undefined, k: K): Extract<Cond, Record<K, unknown>> | null {
  if (!c) return null;
  if (k in c) return c as Extract<Cond, Record<K, unknown>>;
  for (const x of 'all' in c ? c.all : 'any' in c ? c.any : []) {
    const r = trobaCond(x, k);
    if (r) return r;
  }
  return null;
}

function findMesura(c: Cond): { mesura: string; segons: number } | null {
  if ('mesura' in c) return c;
  for (const x of 'all' in c ? c.all : 'any' in c ? c.any : []) {
    const r = findMesura(x);
    if (r) return r;
  }
  return null;
}

function findInteractions(c: Cond): string[] {
  if ('interaccio' in c) return [c.interaccio];
  if ('all' in c) return c.all.flatMap(findInteractions);
  if ('any' in c) return c.any.flatMap(findInteractions);
  return [];
}
