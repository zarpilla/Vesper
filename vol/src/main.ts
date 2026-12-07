/**
 * Vesper · prototip de vol. La temporada «Respira»: missions llegides de JSON (game/missions/), i entre missió i
 * missió es viatja pel sistema (amb el mapa, el radar i el creuer). La Gavina no té armes: es fuig, s'amaga entre les
 * roques, s'atraca (a plataformes, a la mànega de la Cantimplora) i es fa la feina (tapar xucladores, obrir vàlvules).
 * L'Iri i la Vet volen al teu costat; la Vet et recarrega l'escut.
 *
 * Amb `?missio=<id>` es prova una missió sola, sense el viatge.
 */
import './style.css';
import * as THREE from 'three';
import { Effects, Weapons } from './combat';
import { CLASSES, ESTACIONS, estacioDePlataforma, laNau, nomNau, potFer, specNau } from './flota';
import type { Extres } from './flota';
import { Hangar, renderDiari } from './hangar';
import { Hud } from './hud';
import type { Marker } from './hud';
import { Input } from './input';
import { Intro } from './intro';
import { Manega } from './manega';
import { Mapa, Radar } from './mapa';
import type { EstacioMapa, Punt } from './mapa';
import { MissionRunner, trobaCond } from './mission';
import type { Blanc, Fase, MissionHost, Missio, Tria } from './mission';
import { loadModels } from './models';
import { MISSIONS, NOM_MEDALLA, SIMS, TEMP_KEY, aEstacio, deEstacio, carregaTemporada, desaTemporada, esEncarrec, medalla, nauActiva, nauNova, nomEstacio, nomMissio, seguentHistoria, taulerDe } from './partida';
import { Converses, toquen } from './converses';
import type { Conversa, Estat } from './converses';
import { mmss } from './hangar';
import { Atmosfera, PROVA_SUPERFICIE } from './atmosfera';
import { So } from './so';
import { TX, t } from './textos';
import { EscortBrain, GuideBrain, HunterBrain, leadPoint, PatrolBrain, PhaseGuideBrain, RetreatBrain, steer, WatchBrain, XucladoraBrain, makeShip, modelNau, modelObjecte } from './ships';
import type { BrainCtx, Kind, Ship } from './ships';
import { World, glowSprite } from './world';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

// Amb ?missio=<id>, només aquella missió (per provar-la).
const PROVA = [...MISSIONS, ...SIMS].find((m) => m.id === new URLSearchParams(location.search).get('missio')) ?? null;

/** El que la jugadora ha triat (l'indicatiu, què s'ha endut, què ha fet amb en Sis...): es guarda al navegador. */
const ESTAT_KEY = 'vesper.estat';
const load = <T>(k: string, def: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? 'null') as T | null) ?? def;
  } catch {
    return def;
  }
};
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* sense desar: no passa res */
  }
};
const estat: Estat = load<Estat>(ESTAT_KEY, {});
const saveEstat = () => save(ESTAT_KEY, estat);

/** La partida: les missions, la flota, l'inventari (vegeu partida.ts). */
const temporada = carregaTemporada();
const saveTemporada = () => desaTemporada(temporada);

const DEFAULTS: Record<string, string> = { indicatiu: 'pilot' };
/** Posa els valors de l'estat als textos ({indicatiu}). Null si en falta algun (la línia no es diu). */
function fill(s: string): string | null {
  let missing = false;
  const out = s.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = estat[k] ?? DEFAULTS[k];
    if (v === undefined || typeof v === 'boolean') {
      missing = true;
      return '';
    }
    return v;
  });
  if (missing) return null;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** La ràdio: una cua de línies, cadascuna el temps que cal per llegir-la. */
class Radio {
  private queue: string[] = [];
  private until = 0;
  current: string | null = null;
  /** Quan comença una línia (el clic de la ràdio). */
  onLine: (() => void) | null = null;
  constructor(private readonly hud: Hud) {}
  /** Una línia urgent (un rescat, una alarma) talla la que sona i passa davant. */
  say(ids: string[], urgent = false) {
    if (urgent) {
      this.queue.unshift(...ids);
      this.until = 0;
    } else this.queue.push(...ids);
  }
  get busy() {
    return this.current !== null || this.queue.length > 0;
  }
  clear() {
    this.queue = [];
    this.until = 0;
  }
  update(now: number) {
    if (this.current && now < this.until) return;
    let next: string | undefined, text: string | null = null;
    // (les línies que necessiten un valor que no hi és, p. ex. què t'has endut, no es diuen)
    while ((next = this.queue.shift()) !== undefined && (text = fill(TX.radio[next]?.text ?? next)) === null);
    if (next === undefined || text === null) {
      this.current = null;
      this.hud.radio(null);
      return;
    }
    const line = TX.radio[next];
    const who = line ? TX.qui[line.qui] : undefined;
    this.current = next;
    this.until = now + Math.max(2.4, text.length * 0.06);
    this.hud.radio(who?.nom ?? next, who?.color ?? '#fff', text);
    this.onLine?.();
  }
}

interface Bot {
  ship: Ship;
  rol: string;
  back: number | null;
}

/** Un objecte de la missió a l'espai (en Sis). */
interface ObjecteViu {
  obj: THREE.Group;
  nom: string;
  dit: string;
}

/** Una guarda de patrulla: on patrulla (per tornar-hi quan et perd). */
interface Patrulla {
  centre: THREE.Vector3;
  radi: number;
  alt: number;
  k: number;
}

const BOTS = ['iri', 'vet', 'juana'];
/** Quants segons apaga els motors d'una guarda el fibló de la Vespa. */
const FIBLO_S = 10;

const ROLS: Record<string, string> = { pilot: 'Pilot', llanca: 'Esquer', escut: 'Escut', remolc: 'Remolc', guia: 'Guia', ajuda: 'Ajuda', mesura: 'Mesura' };
/** Les línies de quan es tapa una xucladora (es van alternant). */
const TAPA = ['vet-tapa-1', 'iri-tapa-2', 'vet-tapa-3', 'iri-tapa-4'];

const CONTROLS_HTML = `
  <div><h3>Ratolí i teclat</h3>El ratolí apunta: com més lluny del centre, més gira.<br>
  <kbd>W</kbd> <kbd>S</kbd> gas · <kbd>A</kbd> <kbd>D</kbd> rodolar<br>
  Clic dret o <kbd>Maj</kbd> turbo · <kbd>E</kbd> activa<br>Clic o <kbd>Espai</kbd> dispara (només si et disparen) o pica (la Vespa)<br><kbd>C</kbd> creuer · <kbd>Tab</kbd> mapa · <kbd>Esc</kbd> pausa<br>
  <kbd>M</kbd> ratolí sí/no · <kbd>Y</kbd> inverteix · <kbd>N</kbd> so</div>
  <div><h3>Comandament</h3>Palanca esquerra apunta<br>Palanca dreta rodola<br>
  <kbd>LT</kbd> o <kbd>RT</kbd> turbo · <kbd>LB</kbd> <kbd>RB</kbd> gas<br><kbd>A</kbd> activa · <kbd>X</kbd> dispara · <kbd>Y</kbd> creuer · <kbd>Back</kbd> mapa</div>
  <div><h3>Pantalla tàctil</h3>Un dit a l'esquerra apunta<br>Botons a la dreta: turbo, activa, creuer i mapa (i «Dispara» quan et disparen)</div>`;

class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.5, 80000);
  readonly world = new World();
  readonly hud = new Hud();
  readonly radio = new Radio(this.hud);
  readonly so = new So();
  readonly weapons: Weapons;
  readonly effects: Effects;
  readonly input: Input;
  readonly mapa = new Mapa();
  readonly radar = new Radar();
  readonly player: Ship;
  readonly ships: Ship[] = [];
  readonly bots = new Map<string, Bot>();
  state: 'menu' | 'intro' | 'joc' | 'pausa' | 'tria' | 'fi' | 'hangar' = 'menu';
  readonly estat = estat;
  readonly temporada = temporada;
  /** La ràdio de l'estació, a l'hangar. */
  readonly converses: Converses;
  /** Un repte del simulador en marxa: on tornes en acabar (l'estació i la plataforma). */
  sim: { estacio: string; pad: string } | null = null;
  /** El buc més baix de la missió (0–1): si la nau torna tocada, la Vet l'arregla (i pregunta pel pedaç). */
  private bucMin = 1;
  /** La missió en marxa (null mentre es viatja). */
  missio: Missio | null = null;
  mission: MissionRunner | null = null;
  /** Mentre es viatja: la missió que ve (on cal anar). */
  viatge: Missio | null = null;
  /** La missió de qui són les naus aparcades i els objectes que hi ha al món ara. */
  private escena: Missio | null = null;
  private ruta: string | null = null;
  private peces: string | null = null;
  /** Les naus de la Junta que esperen (la Cantimplora): s'hi xoca, i porten la mànega. */
  private readonly parked: { ship: Ship; nom: string; orbita?: { centre: THREE.Vector3; radi: number; v: number; a: number } }[] = [];
  readonly manegues = new Map<string, Manega>();
  readonly objectes = new Map<string, ObjecteViu>();
  /** L'objecte que la jugadora remolca, i si el du enganxat. */
  remolc: { id: string; enganxat: boolean } | null = null;
  private readonly cable: THREE.Line;
  private triaSel = 0;
  private triaNext = 0;
  private pendingTria: { tr: Tria; done: (i: number) => void } | null = null;
  private triaFi: ((i: number) => void) | null = null;
  private readonly patrulles = new Map<Ship, Patrulla>();
  /** Les vàlvules obertes: hi surt l'aire. */
  private readonly plomalls: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  now = 0;
  private missioT0 = 0;
  deaths = 0;
  rescues = 0;
  vistes = 0;
  tapades = 0;
  /** L'últim cop que una guarda ha vist la jugadora (o que ha començat la fase: per comptar quanta estona fa que s'amaga). */
  private lastSeen = -999;
  /** L'últim cop que una guarda l'ha vista de debò. */
  private vistaFa = -999;
  private lastAlarm = -999;
  completedAt: number | null = null;
  rewards: { credits?: number; merit?: number; modul?: string } = {};
  private capsule: { mesh: THREE.Group; until: number } | null = null;
  private shake = 0;
  private lastBump = 0;
  /** Dins el raig d'aproximació d'una plataforma (la fase demana aterrar-hi i hi ets a prop). */
  private aprox = false;
  /** La velocitat màxima que deixa el raig (Infinity si no n'hi ha). */
  private capAprox = Infinity;
  /**
   * Aterrada en una plataforma: s'hi posa a poc a poc i s'hi queda fins que es torna a donar gas. Si la plataforma és
   * d'una estació i no hi ha cap missió en marxa, s'obre l'hangar (`hangar`: ja s'ha obert un cop).
   */
  private aterrada: { id: string; t: number; gas0: number | null; hangar?: boolean } | null = null;
  readonly hangar: Hangar;
  /** L'entrada a l'atmosfera de la Lluna Tèbia, i la superfície (prototip). */
  readonly atm: Atmosfera;
  /** El que sap fer la nau que pilotes (sigil, remolc, bodega). */
  private extres: Extres = { sigil: 0, remolc: 0, bodega: 1 };
  /** Un control de la Kessel: guardes que t'aturen quan viatges (si et destrueixen, et capturen la nau). */
  private control: { run: number; t0: number } | null = null;
  private controlT = 0;
  private capturada = false;
  /** Les guardes que has deixat sense motors amb el fibló, a la fase d'ara. */
  private inhibides = 0;
  /** L'últim cop que una guarda t'ha disparat: no disparem mai primer, però durant uns segons et pots defensar. */
  private atacada = -999;
  private avisTret = 0;
  /** Les guardes avariades (pels teus trets): se'n van fumejant. */
  avariades = 0;
  /**
   * Els blancs de la missió (les coses de la Kessel que es poden destruir): els que posa el joc (`obj`), o peces d'un
   * model del món (`World.blancsModel`). `fum`: quan surt la pròxima fumerada (un cop destruït).
   */
  private blancs: { def: Blanc; pos: THREE.Vector3; vida: number; obj: THREE.Object3D | null; fet: boolean; fum: number }[] = [];
  private readonly raig: THREE.Mesh;
  /** L'alçada del raig de cada plataforma: s'atura al sostre (al moll de l'estació, a l'hangar de la Draga). */
  private readonly raigAlt = new Map<string, number>();
  private vetLine = 0;
  private last = performance.now();
  private menuT = 0;
  private dibuixa = true;
  private avisCreuer: { text: string; until: number } | null = null;
  private lastThrottle = 0.6;

  constructor() {
    const canvas = $('c') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.weapons = new Weapons(this.world.scene);
    this.effects = new Effects(this.world.scene);
    this.input = new Input($('game'), { base: $('tbase'), knob: $('tknob'), boost: $('tboost'), act: $('tact'), creuer: $('tcreuer'), mapa: $('tmapa'), fiblo: $('tfiblo') });

    this.player = makeShip('Tu', 'jugador', 'junta', 1);
    this.addShip(this.player);
    this.equipaNau();
    const game = this;
    this.atm = new Atmosfera({
      player: this.player,
      world: this.world,
      camera: this.camera,
      hud: this.hud,
      so: this.so,
      input: this.input,
      get lliure() {
        return !game.missio && !PROVA;
      },
      get how() {
        return game.how;
      },
      segueix: (dt) => this.updateCamera(dt),
      sacseja: (k) => (this.shake = Math.min(1.2, Math.max(this.shake, k))),
      paraCreuer: () => this.paraCreuer(null),
      radio: (now) => this.radio.update(now),
      restaura: () => this.hud.objective(this.objectiuLliure()),
    });
    this.hangar = new Hangar(temporada, {
      equipa: () => this.equipaNau(),
      accepta: (m) => {
        this.iniciaViatge(m);
        this.hud.banner(null);
      },
      deixa: () => this.iniciaViatge(null),
      desa: saveTemporada,
      surt: () => this.tancaHangar(),
      simula: (m) => this.simula(m),
    });
    this.converses = new Converses({
      estat,
      qui: TX.qui,
      desa: saveEstat,
      fill,
      fa: (accio) => {
        if (accio !== 'pedac') return;
        const n = temporada.flota.find((x) => x.id === temporada.pedac);
        if (n) (n.pedacos ??= []).push(Math.floor(Math.random() * 2 ** 31));
        this.equipaNau();
        saveTemporada();
        this.hangar.refresca();
      },
      vista: (c) => this.conversaVista(c),
      fi: () => this.hangar.refresca(),
    });
    this.hangar.converses = this.converses;
    const r = this.world.llocs['far-ferrum-reaparicio']!;
    this.player.place(r.pos, this.world.llocs['far-ferrum']!.pos);

    this.cable = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.8 }),
    );
    this.cable.visible = false;
    this.cable.frustumCulled = false;
    this.world.scene.add(this.cable);

    // El raig d'aproximació: una columna de llum que puja de la plataforma on cal aterrar.
    const raigGeo = new THREE.CylinderGeometry(8.5, 8.5, 1, 20, 1, true);
    raigGeo.translate(0, 0.5, 0);
    this.raig = new THREE.Mesh(raigGeo, new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.raig.scale.y = 90;
    this.raig.visible = false;
    this.world.scene.add(this.raig);

    this.buildMenus();
    this.radio.onLine = () => this.so.radio();
    // El so només pot començar després d'un gest; N l'apaga i l'encén.
    const desperta = () => this.so.desperta();
    addEventListener('pointerdown', desperta, true);
    addEventListener('keydown', (e) => {
      desperta();
      if (e.code !== 'KeyN' || e.repeat) return;
      this.hud.banner(this.so.toggleMute() ? 'So apagat (N)' : 'So encès (N)');
      this.bannerFins = this.now + 1.4;
    }, true);
    addEventListener('resize', () => this.resize());
    this.resize();
    requestAnimationFrame(() => this.frame());
  }

  /** La jugadora pilota la nau activa de la flota (el model, les xifres amb els mòduls i el que sap fer). */
  equipaNau() {
    const n = nauActiva(temporada), c = CLASSES[n.classe]!;
    const { spec, extres } = specNau(n.classe, n.moduls);
    this.player.equipa(modelNau(c.model, c.escala, c.flama, n.moduls, n.pedacos), spec);
    this.player.sigil = extres.sigil;
    this.extres = extres;
    $('tfiblo').classList.toggle('hidden', !c.capacitats.includes('fiblo'));
  }

  private get classe() {
    return CLASSES[nauActiva(temporada).classe]!;
  }

  // ─── L'hangar ──────────────────────────────────────────────────────────────────

  /** Obre l'hangar d'una estació (aterrada a la plataforma, o amarrada a fora amb una nau gran). */
  private obreHangar(estacio: string, avis: string | null = null) {
    this.state = 'hangar';
    this.mapa.toggle(false);
    this.so.continu(null);
    $('hud').classList.add('hidden');
    temporada.estacio = estacio;
    temporada.pos = [this.player.pos.x, this.player.pos.y, this.player.pos.z];
    saveTemporada();
    this.hangar.obre(estacio, this.missioAcceptada && !avis ? 'naus' : 'tauler', avis);
    // La ràdio de l'estació: les converses que toquen ara.
    const n = temporada.flota.find((x) => x.id === temporada.pedac);
    this.converses.vars = { nau: n ? laNau(n.classe) : 'La nau' };
    this.converses.comença(
      toquen({
        estacio,
        nova: !temporada.fetes.length,
        fetes: temporada.fetes,
        capturada: !!temporada.capturada,
        modul: temporada.moduls.length > 0,
        pedac: !!n,
        vistes: temporada.converses ?? [],
      }),
    );
    this.hangar.refresca();
  }

  /** Una conversa de l'hangar s'ha acabat: no torna a sortir (i, si era la del pedaç o la captura, ja s'ha dit). */
  private conversaVista(c: Conversa) {
    if (!c.repeteix) (temporada.converses ??= []).push(c.id);
    if (c.quan?.pedac) temporada.pedac = null;
    if (c.quan?.capturada) temporada.capturada = null;
    saveTemporada();
  }

  /** Un repte del simulador, des de l'hangar: hi vas directament, i en acabar tornes a la plataforma. */
  private simula(m: Missio) {
    const est = temporada.estacio ?? 'moll7';
    this.sim = { estacio: est, pad: this.aterrada?.id ?? ESTACIONS[est]!.plataformes[0]! };
    this.hangar.tanca();
    this.aterrada = null;
    this.sortida = null;
    this.mapa.toggle(false);
    this.radio.clear();
    this.state = 'joc';
    this.input.reset();
    this.fly(m, true);
  }

  /** Surt del simulador: a la plataforma de l'estació, i a l'hangar. */
  private surtSimulador() {
    const s = this.sim;
    if (!s) return;
    if (this.state === 'pausa') this.so.pausa(false);
    this.sim = null;
    $('fi').classList.add('hidden');
    $('pausa').classList.add('hidden');
    $('surtsim').classList.add('hidden');
    this.radio.clear();
    this.iniciaViatge(this.missioAcceptada);
    this.aterraA(s.pad);
    this.obreHangar(s.estacio);
  }

  /** Posa la nau aterrada a una plataforma (sense animació). */
  private aterraA(pad: string) {
    const p = this.player, pl = this.world.plataformes[pad];
    if (!pl) return;
    p.place(pl.pos.clone().addScaledVector(pl.up, 0.6), pl.pos.clone().add(new THREE.Vector3(1, 0, 0)));
    p.speed = 0;
    p.vel.set(0, 0, 0);
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 12, 40));
    this.aterrada = { id: pad, t: 1.5, gas0: null, hangar: true };
  }

  /** Tanca l'hangar i s'enlaira (la nau puja de la plataforma). */
  tancaHangar() {
    if (this.converses.obliga) return;
    this.hangar.tanca();
    $('hud').classList.remove('hidden');
    this.state = 'joc';
    this.input.reset();
    // La primera missió: l'Iri i la Vet t'esperen a l'òrbita, amb la Cantimplora (hi apareixes, com abans de la sala).
    const m = this.missioAcceptada;
    if (m && m === MISSIONS[0] && !temporada.fetes.length) {
      temporada.estacio = null;
      this.aterrada = null;
      saveTemporada();
      return this.fly(m, true);
    }
    this.enlaira();
  }

  /**
   * La plataforma d'on t'acabes d'enlairar: el raig d'aproximació no hi actua (ni t'estira, ni et frena, ni et torna a
   * fer aterrar) fins que te n'has allunyat.
   */
  private sortintDe: string | null = null;

  /**
   * En enlairar-se d'una plataforma, el raig d'aproximació treu la nau a poc a poc fins a fora (`cap`), i després et
   * torna els controls, amb poc gas: així no surts disparada contra l'estació.
   */
  private sortida: { cap: THREE.Vector3; t: number } | null = null;

  private enlaira() {
    const a = this.aterrada, p = this.player;
    temporada.estacio = null;
    saveTemporada();
    if (!a) return;
    const pl = this.world.plataformes[a.id];
    this.aterrada = null;
    this.sortintDe = a.id;
    if (!pl) return;
    // Cap on surt: al moll d'una estació, per la boca (en aterrar, la nau mirava cap a dins); si no (el far), amunt.
    const est = estacioDePlataforma(a.id);
    const fora = est ? this.world.llocs[`${ESTACIONS[est]!.lloc}-fora`] : undefined;
    const cap = fora ? fora.pos.clone() : pl.pos.clone().addScaledVector(pl.up, 70);
    const dir = cap.clone().sub(p.pos).normalize();
    // (de cara a la sortida; si surt amunt, el morro amunt i la coberta enrere)
    const up = Math.abs(dir.dot(pl.up)) > 0.9 ? p.forward().negate().projectOnPlane(dir).normalize() : pl.up;
    p.obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, up));
    p.obj.updateMatrixWorld();
    p.obj.position.addScaledVector(pl.up, 2);
    p.vel.copy(pl.up).multiplyScalar(6);
    this.sortida = { cap, t: 0 };
  }

  /** La sortida guiada (vegeu `sortida`): la nau va sola cap a fora, a poc a poc. */
  private guiaSortida(dt: number) {
    const s = this.sortida, p = this.player;
    if (!s) return;
    s.t += dt;
    const d = p.pos.distanceTo(s.cap);
    if (!p.alive || this.aterrada || d < 20 || s.t > 14) {
      this.sortida = null;
      this.input.throttle = 0.3;
      return;
    }
    steer(p, s.cap, 2);
    p.controls.throttle = Math.min(1, THREE.MathUtils.clamp(d * 0.3, 12, 35) / p.spec.maxSpeed);
    p.controls.boost = false;
    p.controls.fire = false;
  }

  /** Et poden disparar els canons: fa poc que una guarda t'ha disparat. */
  private get potDisparar() {
    return !!this.missio?.armes || this.now - this.atacada < 10;
  }

  /** La missió acceptada (on vas), si n'hi ha. */
  private get missioAcceptada(): Missio | null {
    return MISSIONS.find((m) => m.id === temporada.acceptada) ?? null;
  }

  private addShip(s: Ship) {
    this.ships.push(s);
    this.world.scene.add(s.obj);
    if (s.beam) this.world.scene.add(s.beam);
  }

  private removeShip(s: Ship) {
    this.world.scene.remove(s.obj);
    if (s.beam) this.world.scene.remove(s.beam);
    const i = this.ships.indexOf(s);
    if (i >= 0) this.ships.splice(i, 1);
    this.patrulles.delete(s);
  }

  private get far() {
    return this.world.fars['far-ferrum']!;
  }


  // ─── L'escena d'una missió: les naus que esperen i els objectes ───────────────

  private netejaEscena() {
    for (const p of this.parked) this.removeShip(p.ship);
    this.parked.length = 0;
    for (const m of this.manegues.values()) this.world.scene.remove(m.group);
    this.manegues.clear();
    for (const o of this.objectes.values()) this.world.scene.remove(o.obj);
    this.objectes.clear();
    for (const b of this.blancs) if (b.obj) this.world.scene.remove(b.obj);
    this.blancs.length = 0;
    this.remolc = null;
    this.escena = null;
    this.estatBlancsMon();
  }

  /**
   * Les peces del món que es poden destruir: destruïdes si ja s'ha fet la missió que les destrueix (la drassana, la gola
   * de la Draga), senceres si no. `menys`: les d'aquesta missió es deixen com estan (la que es juga ara).
   */
  private estatBlancsMon(menys?: Missio) {
    this.world.estatPluja(PROVA ? [] : temporada.fetes);
    for (const m of MISSIONS) {
      if (m === menys) continue;
      const fet = !PROVA && temporada.fetes.includes(m.id);
      for (const b of m.blancs ?? []) if (!b.model) this.posaBlancMon(b.lloc, fet);
    }
  }

  private posaBlancMon(lloc: string, destruit: boolean) {
    const bm = this.world.blancsModel[lloc];
    if (!bm) return;
    for (const o of bm.objs) o.visible = !destruit;
    if (bm.xoc) bm.solid.treu(bm.xoc, destruit);
  }

  /** Posa els blancs d'una missió (tots sencers). */
  private posaBlancs(m: Missio) {
    for (const def of m.blancs ?? []) {
      const l = this.world.llocs[def.lloc];
      if (!l) continue;
      let obj: THREE.Object3D | null = null;
      if (def.model) {
        obj = modelObjecte(def.model);
        obj.position.copy(l.pos);
        const mira = def.mirant ? this.world.llocs[def.mirant] : undefined;
        if (mira) obj.lookAt(mira.pos);
        this.world.scene.add(obj);
      } else this.posaBlancMon(def.lloc, false);
      this.blancs.push({ def, pos: l.pos.clone(), vida: def.vida, obj, fet: false, fum: 0 });
    }
  }

  /** Un tret de la jugadora toca un blanc: perd vida, i si no en queda, explota (i la peça desapareix). */
  private tocaBlanc(b: (typeof this.blancs)[number], dmg: number, at: THREE.Vector3) {
    if (b.fet) return;
    b.vida -= Math.max(dmg, 0);
    this.effects.spawn(at, '#ffb27a', 6, 0.3, 2);
    if (b.vida > 0) return;
    b.fet = true;
    const r = b.def.radi ?? 14;
    this.effects.explosion(b.pos, r * 3);
    for (let i = 0; i < 5; i++)
      this.effects.spawn(b.pos, i % 2 ? '#ffd166' : '#ff6a5a', r * (1.5 + i * 0.4), 1.2 + i * 0.2, 2.4, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r * 2));
    this.soA(b.pos, (d) => this.so.explosio(d * 0.7));
    this.shake = Math.min(1.4, this.shake + (b.pos.distanceTo(this.player.pos) < 200 ? 0.6 : 0.2));
    if (b.obj) b.obj.visible = false;
    else this.posaBlancMon(b.def.lloc, true);
  }

  /** Els blancs destruïts fumegen (i fan alguna espurna). */
  private updateBlancs() {
    for (const b of this.blancs) {
      if (!b.fet || this.now < b.fum) continue;
      b.fum = this.now + 0.25 + Math.random() * 0.2;
      const r = b.def.radi ?? 14;
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r * 0.6);
      this.effects.spawn(b.pos.clone().addScaledVector(v, 0.5), Math.random() < 0.3 ? '#ff9a5a' : '#6b6478', r * 0.8, 1.6, 2.2, v);
    }
  }

  /** Posa les naus que esperen (la Cantimplora, amb la mànega) i els objectes d'una missió. */
  private preparaEscena(m: Missio) {
    if (this.escena === m) return;
    this.netejaEscena();
    this.escena = m;
    for (const a of m.aparcades ?? []) {
      const kind = a.nau as Kind;
      const ship = makeShip(t(`nau.${a.nau}`), kind, 'junta', m.nau.nivell);
      ship.place(this.world.llocs[a.lloc]!.pos, this.world.llocs[a.mirant]!.pos);
      for (const e of ship.engines) e.visible = !!a.vol;
      this.addShip(ship);
      let orbita: (typeof this.parked)[number]['orbita'];
      if (a.vol) {
        // Fa voltes cap a la dreta: el centre és a la dreta de la nau.
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ship.obj.quaternion).setY(0).normalize();
        const centre = ship.pos.clone().addScaledVector(right, a.vol.radi);
        orbita = { centre, radi: a.vol.radi, v: a.vol.velocitat, a: Math.atan2(ship.pos.z - centre.z, ship.pos.x - centre.x) };
      }
      this.parked.push({ ship, nom: a.nau, orbita });
      if (kind === 'cantimplora') {
        const mg = new Manega(ship);
        this.world.scene.add(mg.group);
        this.manegues.set(a.nau, mg);
      }
      if (a.aprop) this.world.llocs[a.aprop] = { pos: ship.pos, radi: 160 };
    }
    for (const o of m.objectes ?? []) {
      const obj = modelObjecte(o.model);
      obj.position.copy(this.world.llocs[o.lloc]!.pos);
      this.world.scene.add(obj);
      this.objectes.set(o.id, { obj, nom: o.nom, dit: o.dit ?? o.nom });
      this.world.llocs[o.id] = { pos: obj.position, radi: 70 };
    }
    this.posaBlancs(m);
  }

  /** Les naus de la Junta que esperen: les que volen fan voltes. */
  private updateParked(dt: number) {
    for (const p of this.parked) {
      const o = p.orbita;
      if (!o) continue;
      o.a += (o.v / o.radi) * dt;
      const pos = new THREE.Vector3(Math.cos(o.a) * o.radi, 0, Math.sin(o.a) * o.radi).add(o.centre);
      const tan = new THREE.Vector3(-Math.sin(o.a), 0, Math.cos(o.a));
      p.ship.vel.copy(tan).multiplyScalar(o.v);
      p.ship.speed = o.v;
      p.ship.obj.position.copy(pos);
      p.ship.obj.lookAt(pos.clone().add(tan));
      p.ship.obj.rotateY(Math.PI);
      p.ship.obj.rotateZ(0.12);
      p.ship.obj.updateMatrixWorld();
    }
    for (const m of this.manegues.values()) m.update(dt, this.now);
  }

  // ─── Començar i acabar missions; el viatge ─────────────────────────────────────

  /** Comença una missió. `colloca`: posa la nau al seu lloc d'inici (si no, es comença on s'és: s'hi ha arribat volant). */
  private iniciaMissio(m: Missio, colloca: boolean) {
    this.viatge = null;
    this.preparaEscena(m);
    this.treuBots();
    this.missio = m;
    this.missioT0 = this.now;
    this.deaths = this.rescues = this.vistes = this.tapades = this.avariades = 0;
    this.bucMin = 1;
    this.completedAt = null;
    this.tornant = false;
    this.aterrada = null;
    this.aprox = false;
    this.rewards = {};
    this.plomalls.length = 0;
    const p = this.player;
    if (colloca) {
      p.place(this.world.llocs[m.inici.lloc]!.pos, this.world.llocs[m.inici.mirant]!.pos);
      p.speed = 40;
      // Es comença ja volant: uns segons recte i sense control (3, 2, 1), que no saps on tens el ratolí.
      this.compteFins = this.now + 3;
    } else this.compteFins = 0;
    p.cruising = false;
    const slots: Record<string, THREE.Vector3> = {
      iri: new THREE.Vector3(28, 3, -10),
      vet: new THREE.Vector3(-28, 3, -10),
      juana: new THREE.Vector3(0, 8, -45),
    };
    const rutaGuia = m.fases.find((f) => f.anells)?.anells;
    const look = p.pos.clone().addScaledVector(p.forward(), 100);
    for (const c of m.cadires) {
      if (!c.bot || !BOTS.includes(c.bot)) continue;
      const nom = TX.qui[c.bot]?.nom ?? c.bot;
      const ship = makeShip(c.nau ? `${t(`nau.${c.nau}`)} (${nom})` : nom, (c.nau ?? c.bot) as Kind, 'junta', m.nau.nivell);
      // La guia surt una mica davant, per marcar el camí (si és la Cantimplora, d'on acabes de sortir, més lluny).
      const slot = c.rol === 'guia' ? new THREE.Vector3(10, 4, c.nau === 'cantimplora' ? -90 : -70) : slots[c.bot]!;
      ship.brain =
        c.rol === 'guia' && rutaGuia && this.world.rutes[rutaGuia]
          ? new GuideBrain(this.world.rutes[rutaGuia]!)
          : c.segueix === 'fase'
            ? new PhaseGuideBrain(() => this.phaseTarget())
            : new EscortBrain(slot);
      ship.place(slot.clone().applyQuaternion(p.obj.quaternion).add(p.pos), look);
      ship.speed = 40;
      this.addShip(ship);
      this.bots.set(c.bot, { ship, rol: c.rol, back: null });
    }
    this.buildCrew(m);
    $('mtitle').textContent = nomMissio(m);
    $('farbox').classList.toggle('hidden', !this.ambXucladores(m));
    this.mission = new MissionRunner(m, this.host());
    this.state = 'joc';
    this.input.reset();
    if (!colloca) this.hud.banner(nomMissio(m));
    this.bannerFins = this.now + 3.5;
    this.mission.start();
  }

  private bannerFins = 0;
  /** Fins quan dura el compte enrere de l'inici (la nau va recta i no es pot governar). */
  private compteFins = 0;
  /**
   * La feina de la missió ja és feta però s'ha de tornar a una base: aterrar a la plataforma d'una estació (o, amb una nau
   * gran, amarrar-s'hi). Fins aleshores la missió no s'acaba (ni es cobra).
   */
  private tornant = false;

  private treuBots() {
    for (const b of this.bots.values()) this.removeShip(b.ship);
    this.bots.clear();
  }

  private ambXucladores(m: Missio) {
    return m.fases.some((f) => f.onades?.some((o) => o.naus.xucladora));
  }

  /** A viatjar cap a la missió `m` (o lliure, si ja no en queda cap). */
  private iniciaViatge(m: Missio | null) {
    this.missio = null;
    this.mission = null;
    this.viatge = m;
    this.treuBots();
    for (const s of this.ships.filter((x) => x.equip === 'draga')) this.removeShip(s);
    this.weapons.clear();
    for (const [k, r] of Object.entries(this.world.rutes)) {
      r.group.visible = false;
      if (k !== 'corredor-ferrum') r.reset();
    }
    this.ruta = null;
    this.peces = null;
    for (const g of Object.values(this.world.peces)) g.group.visible = false;
    this.completedAt = null;
    this.tornant = false;
    // (si s'és aterrada en una plataforma, s'hi continua: p. ex. en acabar una missió al far)
    this.aprox = false;
    this.control = null;
    this.hud.prompt(null);
    $('farbox').classList.add('hidden');
    this.buildCrew(null);
    if (m) {
      this.preparaEscena(m);
      $('mtitle').textContent = `Cap a: ${nomMissio(m)}`;
      this.hud.objective(`Ves a: ${t(`lloc.${this.trobada(m)}`)}. Obre el mapa amb Tab; per anar lluny, el creuer (C).`);
      if (m.crida) this.radio.say(m.crida);
    } else {
      this.netejaEscena();
      $('mtitle').textContent = 'De viatge';
      this.hud.objective(this.objectiuLliure());
    }
    this.state = 'joc';
    this.input.reset();
  }

  /** Sense missió acceptada: on hi ha feina (la història primer). */
  private objectiuLliure(): string {
    const h = seguentHistoria(temporada);
    if (h?.estacio && taulerDe(temporada, h.estacio).includes(h))
      return `La història continua al tauler ${deEstacio(h.estacio)}: aterra-hi (Tab per al mapa; C, el creuer).`;
    const n = Object.keys(ESTACIONS).reduce((a, e) => a + taulerDe(temporada, e).length, 0);
    return n ? `Hi ha ${n} ${n === 1 ? 'missió' : 'missions'} als taulers de les estacions: aterra en una i mira-la (Tab per al mapa).` : 'Ja has fet totes les missions que hi ha. Vola lliure: les que vénen, aviat.';
  }

  /** La missió s'acaba de debò (es cobra i surt el resum). */
  private acabaMissio() {
    this.tornant = false;
    this.completedAt = this.now;
    this.so.fi();
  }

  private objectiuTornada() {
    return this.classe.mida === 'gran'
      ? 'Feina feta. Torna a una estació i amarra-t\'hi (frena a les rodalies i E) per cobrar. Tab, el mapa'
      : 'Feina feta. Torna a una estació i aterra a la plataforma per cobrar. Tab, el mapa; C, el creuer';
  }

  /** De tornada: la plataforma (o, amb una nau gran, l'estació) més propera. */
  private baseMesPropera(): { pos: THREE.Vector3; label: string } | null {
    let best: { pos: THREE.Vector3; label: string } | null = null, bd = Infinity;
    for (const [id, e] of Object.entries(ESTACIONS)) {
      const pad = e.plataformes[0];
      const pos = this.classe.mida === 'gran' ? this.world.llocs[e.aprop]?.pos : pad ? this.world.plataformes[pad]?.pos : undefined;
      const d = pos ? pos.distanceTo(this.player.pos) : Infinity;
      if (pos && d < bd) {
        bd = d;
        best = { pos, label: `${nomEstacio(id)} · torna-hi per cobrar` };
      }
    }
    return best;
  }

  private trobada(m: Missio) {
    return m.trobada ?? m.inici.lloc;
  }

  // ─── El que la missió demana al món ────────────────────────────────────────────

  private host(): MissionHost {
    return {
      inZona: (id, qui) => {
        const l = this.world.llocs[id];
        if (!l) return false;
        const who = qui === 'jugador' ? [this.player] : this.ships.filter((s) => s.equip === 'junta');
        return who.some((s) => s.alive && s.pos.distanceTo(l.pos) < l.radi);
      },
      llumFar: (id) => this.world.fars[id]?.llum ?? 0,
      setLlumFar: (id, v) => {
        const f = this.world.fars[id];
        if (f) f.llum = THREE.MathUtils.clamp(v, 0, 100);
      },
      spawn: (tipus, desDe, tag, actitud) => this.spawn(tipus, desDe, tag, actitud),
      // (les guardes no compten: no es poden abatre; quan s'acaba la fase, se'n van)
      enemiesAlive: (tag) => this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === tag && s.kind !== 'guarda' && !s.tapada).length,
      clearEnemies: () => {
        for (const s of this.ships.filter((x) => x.equip === 'draga')) {
          this.effects.spawn(s.pos, '#ff6a5a', 20, 0.6, 1);
          this.removeShip(s);
        }
        this.weapons.clear();
      },
      radio: (ids) => this.radio.say(ids),
      objective: (k) => this.hud.objective(k ? fill(t(k)) ?? t(k) : null),
      reward: (r) => Object.assign(this.rewards, r),
      completed: () => {
        // Ja a una base (aterrada a una estació, o acabada d'acoblar a la Cantimplora): s'acaba ara. Si no, cal tornar-hi.
        const fet = this.mission?.current?.fetQuan;
        const aBase = (this.aterrada && estacioDePlataforma(this.aterrada.id)) || trobaCond(fet, 'acobla') || this.missio?.simulador;
        if (aBase) return this.acabaMissio();
        this.tornant = true;
        this.so.fase();
        this.hud.banner('Feina feta: torna a una estació');
        this.bannerFins = this.now + 2.5;
        this.hud.objective(this.objectiuTornada());
      },
      anells: (id) => {
        const r = this.world.rutes[id];
        return { passats: r?.passats ?? 0, total: r?.total ?? 0 };
      },
      mostraRuta: (id) => {
        for (const [k, r] of Object.entries(this.world.rutes)) r.group.visible = k === id;
        this.ruta = id;
        const r = id ? this.world.rutes[id] : undefined;
        // (cada vegada que comença la fase, de nou: si s'ha de tornar a fer, es torna a fer sencera)
        r?.reset();
        if (r) r.vmax = this.mission?.current?.velocitatMax ?? Infinity;
      },
      peces: (id) => {
        const g = this.world.peces[id];
        return { agafades: g?.agafades ?? 0, total: g?.total ?? 0 };
      },
      mostraPeces: (id) => {
        for (const [k, g] of Object.entries(this.world.peces)) g.group.visible = k === id;
        this.peces = id;
      },
      atracada: (id, vel) => {
        const l = this.world.llocs[id];
        return !!l && this.player.alive && this.player.pos.distanceTo(l.pos) < l.radi && this.player.speed < vel;
      },
      acoblada: (nau) => this.manegues.get(nau)?.enganxada ?? 0,
      amagada: () => this.now - this.lastSeen,
      inhibides: () => this.inhibides,
      destruits: (prefix) => {
        const bs = this.blancs.filter((b) => b.def.id.startsWith(prefix));
        return { fets: bs.filter((b) => b.fet).length, total: bs.length };
      },
      novaFase: (run) => {
        this.lastSeen = this.now;
        this.inhibides = 0;
        this.retira(run);
      },
      faseFeta: (f) => this.faseFeta(f),
      estat: (k) => estat[k],
      fixa: (e) => {
        Object.assign(estat, e);
        saveEstat();
      },
      amaga: (id) => {
        const o = this.objectes.get(id);
        if (!o) return;
        this.effects.spawn(o.obj.position, '#ffd166', 40, 0.8, 1.6);
        this.world.scene.remove(o.obj);
        this.objectes.delete(id);
        delete this.world.llocs[id];
        if (this.remolc?.id === id) this.remolc = null;
      },
      remolca: (id) => {
        const o = id ? this.objectes.get(id) : undefined;
        this.remolc = id && o ? { id, enganxat: this.remolc?.id === id ? this.remolc.enganxat : o.obj.position.distanceTo(this.player.pos) < 90 } : null;
      },
      remolcant: (id) => this.remolc?.id === id && this.remolc.enganxat,
      // (la decisió s'obre quan la ràdio calla, perquè es pugui sentir abans què passa)
      tria: (tr, done) => {
        this.pendingTria = { tr, done };
      },
    };
  }

  /** Fa sortir una nau de la Draga. */
  private spawn(tipus: string, desDe: string, tag: number, actitud: 'ataca' | 'mira' | 'patrulla') {
    const l = this.world.llocs[desDe]!;
    const kind: Kind = tipus === 'guarda' ? 'guarda' : 'xucladora';
    const s = makeShip(t(`nau.${tipus}`), kind, 'draga', this.missio?.nau.nivell ?? 1);
    const p = l.pos.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(Math.min(l.radi, 200) * 2));
    s.place(p, kind === 'xucladora' ? this.far.anell : this.player.pos);
    s.speed = s.spec.maxSpeed * 0.7;
    s.tag = tag;
    if (actitud === 'mira') {
      s.passive = true;
      s.brain = new WatchBrain();
    } else if (actitud === 'patrulla') {
      const k = [...this.patrulles.values()].length;
      const pt: Patrulla = { centre: l.pos.clone(), radi: l.radi, alt: (k % 3 - 1) * 70, k };
      this.patrulles.set(s, pt);
      this.posaPatrulla(s, pt);
      const ang = k * 2.1;
      s.place(new THREE.Vector3(Math.cos(ang) * pt.radi, pt.alt, Math.sin(ang) * pt.radi).add(pt.centre), pt.centre);
    } else if (kind === 'xucladora') s.brain = new XucladoraBrain(this.far, p);
    else s.brain = this.caçadora(this.player.pos);
    this.addShip(s);
    this.effects.spawn(p, '#ff6a5a', 40, 0.8, 1.5);
  }

  /** Una guarda que caça. Si era de patrulla i et perd, torna a la patrulla. */
  private caçadora(seen: THREE.Vector3) {
    return new HunterBrain(
      (x) => {
        const pt = this.patrulles.get(x);
        if (pt) this.posaPatrulla(x, pt);
      },
      seen.clone(),
      this.now,
    );
  }

  private posaPatrulla(s: Ship, pt: Patrulla) {
    s.brain = new PatrolBrain(pt.centre, pt.radi, pt.alt, pt.k);
    if (!s.llanterna) {
      const geo = new THREE.ConeGeometry(Math.tan(PatrolBrain.CON) * PatrolBrain.ABAST, PatrolBrain.ABAST, 20, 1, true);
      // La punta a la guarda, i el con obert cap endavant (-Z).
      geo.translate(0, -PatrolBrain.ABAST / 2, 0);
      geo.rotateX(Math.PI / 2);
      const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      s.obj.add(cone);
      s.llanterna = cone;
    }
    s.llanterna.visible = true;
    (s.llanterna.material as THREE.MeshBasicMaterial).color.set('#ffe6a0');
  }

  /** Comença una fase: les guardes de les fases d'abans se'n van (les patrulles i les que vigilen, no). */
  private retira(run: number) {
    for (const s of this.ships) {
      if (s.equip !== 'draga' || s.tag >= run || s.passive || this.patrulles.has(s) || s.brain instanceof RetreatBrain) continue;
      s.brain = new RetreatBrain(s.pos.clone().sub(this.player.pos).setY(0).normalize(), this.now);
      s.draining = false;
      if (s.beam) s.beam.visible = false;
    }
  }

  /** S'ha acabat una fase: si era una atracada, la nau es queda quieta a la plataforma; si era a la mànega, se'n deslliga. */
  private faseFeta(f: Fase) {
    const p = this.player;
    const at = trobaCond(f.fetQuan, 'atraca');
    if (!f.fi) this.so.fase();
    if (at) {
      this.so.aterra();
      if (this.world.plataformes[at.atraca]) this.aterrada = { id: at.atraca, t: 0, gas0: null };
      else {
        const l = this.world.llocs[at.atraca];
        if (l) p.pos.lerp(l.pos, 0.6);
      }
      p.speed = 0;
      p.vel.set(0, 0, 0);
      this.input.throttle = 0;
      this.effects.spawn(p.pos, '#7ef0d0', 30, 0.8, 2);
    }
    if (trobaCond(f.fetQuan, 'acobla')) {
      for (const m of this.manegues.values()) {
        if (m.enganxada === null) continue;
        m.allibera();
        p.pos.addScaledVector(m.dir, -6);
        p.speed = m.nau.speed;
      }
    }
  }

  /** On ha d'anar la guia de fase (la Juana): el lloc de la fase d'ara. */
  private phaseTarget(): THREE.Vector3 | null {
    const c = this.mission?.current?.fetQuan;
    // (si cal aterrar, la guia s'espera per sobre de la plataforma, no a sobre)
    const pl = trobaCond(c, 'atraca') ? this.world.plataformes[trobaCond(c, 'atraca')!.atraca] : undefined;
    if (pl) return pl.pos.clone().addScaledVector(pl.up, 40);
    const id = trobaCond(c, 'mesura')?.mesura ?? trobaCond(c, 'zona')?.zona ?? trobaCond(c, 'atraca')?.atraca;
    return id ? (this.world.llocs[id]?.pos ?? null) : null;
  }

  // ─── Les decisions en ple vol ──────────────────────────────────────────────────

  private openTria(tr: Tria, done: (i: number) => void) {
    this.state = 'tria';
    this.triaFi = done;
    this.triaSel = 0;
    $('triaq').textContent = t(tr.pregunta);
    $('triaops').replaceChildren(
      ...tr.opcions.map((o, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = `<kbd>${i + 1}</kbd> `;
        b.append(document.createTextNode(fill(t(o.text)) ?? t(o.text)));
        b.addEventListener('click', () => this.closeTria(i));
        return b;
      }),
    );
    this.markTria();
    $('tria').classList.remove('hidden');
    this.input.reset();
  }

  private markTria() {
    [...$('triaops').children].forEach((b, i) => b.classList.toggle('sel', i === this.triaSel));
  }

  closeTria(i: number) {
    if (this.state !== 'tria' || !this.triaFi) return;
    $('tria').classList.add('hidden');
    this.state = 'joc';
    const done = this.triaFi;
    this.triaFi = null;
    this.input.reset();
    done(i);
  }

  private stepTria() {
    const f = this.input.read(0);
    const n = $('triaops').children.length;
    const now = performance.now() / 1000;
    if (Math.abs(f.pitch) > 0.5 && now > this.triaNext) {
      this.triaSel = (this.triaSel + (f.pitch > 0 ? n - 1 : 1)) % n;
      this.triaNext = now + 0.3;
      this.markTria();
    }
    if (f.interact) this.closeTria(this.triaSel);
  }

  // ─── Menús ─────────────────────────────────────────────────────────────────────

  /** Una partida nova: encara no s'ha fet res ni s'ha volat enlloc. */
  private get partidaNova() {
    return !temporada.fetes.length && !temporada.pos && !temporada.estacio;
  }

  private buildMenus() {
    // La que has acceptat; si no n'hi ha, la de la història que toca.
    const m = PROVA ?? this.missioAcceptada ?? (this.partidaNova ? MISSIONS[0]! : seguentHistoria(temporada));
    if (PROVA) {
      $('menusub').textContent = `Prototip · prova de la missió ${nomMissio(PROVA)} (sense viatge)`;
      $('go').textContent = 'Vola';
      $('reinicia').textContent = 'Torna a la temporada';
      $('diarimenu').classList.add('hidden');
    } else {
      $('menusub').textContent = 'Prototip · Temporada 1, «Respira»';
      $('go').textContent = this.partidaNova ? 'Comença' : 'Continua';
      renderDiari($('diari'), temporada);
    }
    const acc = m && m === this.missioAcceptada;
    $('menutitle').textContent = m ? `${PROVA ? '' : acc || this.partidaNova ? 'Ara: ' : 'La història: '}${nomMissio(m)}` : 'Fi de la temporada (de moment)';
    $('menuresum').textContent = m
      ? `${t(m.resum)}${!PROVA && !acc && !this.partidaNova && m.estacio ? ` (Al tauler ${deEstacio(m.estacio)}.)` : ''}`
      : 'Has fet totes les missions de la història que hi ha. Als taulers de les estacions hi ha encàrrecs, o pots volar lliure.';
    $('seats').innerHTML = (m?.cadires ?? [])
      .map((c) => `<span>${ROLS[c.rol] ?? c.rol}: <b>${c.bot ? `${TX.qui[c.bot]?.nom ?? c.bot} (bot)` : 'tu'}</b></span>`)
      .join('');
    $('missions').replaceChildren(
      ...MISSIONS.map((x) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = nomMissio(x);
        b.setAttribute('aria-pressed', String(x === PROVA));
        b.addEventListener('click', () => {
          location.search = `?missio=${x.id}`;
        });
        return b;
      }),
    );
    addEventListener('keydown', (e) => {
      if (this.state !== 'tria') return;
      const k = Number(e.key);
      if (k >= 1 && k <= $('triaops').children.length) this.closeTria(k - 1);
    });
    $('controls').innerHTML = CONTROLS_HTML;
    $('controls2').innerHTML = CONTROLS_HTML;
    $('go').addEventListener('click', () => this.start());
    // Tornar a mirar la intro, des del menú (i en acabar, al menú).
    $('veuintro').addEventListener('click', () => {
      $('menu').classList.add('hidden');
      this.intro.play(() => $('menu').classList.remove('hidden'));
    });
    $('reinicia').addEventListener('click', () => {
      if (PROVA) {
        location.search = '';
        return;
      }
      if (!confirm('Tornar a començar la temporada? Es perd el que has fet (l\'indicatiu, les decisions, els crèdits).')) return;
      localStorage.removeItem(TEMP_KEY);
      localStorage.removeItem(ESTAT_KEY);
      location.reload();
    });
    $('continua').addEventListener('click', () => this.togglePause());
    $('tpause').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.togglePause();
    });
    $('torna').addEventListener('click', () => {
      location.search = '';
    });
    $('seguent').addEventListener('click', () => this.continuaViatge());
    $('tornahi').addEventListener('click', () => {
      const m = this.missio;
      if (!m) return;
      $('fi').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.radio.clear();
      this.state = 'joc';
      this.fly(m, true);
    });
    $('surtsim').addEventListener('click', () => this.surtSimulador());
  }

  private buildCrew(m: Missio | null) {
    const cad = m?.cadires ?? [{ rol: 'pilot', bot: null }];
    $('crew').innerHTML = cad
      .map((c) => `<div id="crew-${c.bot ?? 'tu'}"><span class="dot" style="--k:${c.bot ? TX.qui[c.bot]?.color : '#ffffff'}"></span><b>${ROLS[c.rol] ?? c.rol}</b><span>${c.bot ? TX.qui[c.bot]?.nom : 'Tu'}</span></div>`)
      .join('');
  }

  /**
   * Del menú. En una prova, la missió. A la temporada: si és nova, la sala de la primera missió (i la missió); si
   * t'havies quedat en un hangar, hi tornes; si no, on era la nau.
   */
  /** La intro ja s'ha vist en aquesta sessió (per no tornar-la a fer en tornar al menú i començar). */
  private introVista = false;
  readonly intro = new Intro();

  start() {
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    if (PROVA_SUPERFICIE) {
      this.iniciaViatge(null);
      this.atm.entra();
      return;
    }
    if (!PROVA && this.partidaNova) temporada.acceptada = MISSIONS[0]!.id;
    this.estatBlancsMon();
    const m = PROVA ?? this.missioAcceptada;
    // Una partida nova comença amb la intro (el vídeo), i després l'hangar del Moll 7 (amb la benvinguda a la ràdio).
    if (!PROVA && this.partidaNova) {
      if (!this.introVista) {
        this.introVista = true;
        $('hud').classList.add('hidden');
        this.state = 'intro';
        this.intro.play(() => this.start());
        return;
      }
      temporada.estacio = 'moll7';
    }
    if (PROVA) return this.fly(PROVA, true);
    const p = this.player;
    // T'havies quedat en un hangar: hi tornes, aterrada a la plataforma.
    const est = temporada.estacio ? ESTACIONS[temporada.estacio] : undefined;
    const pad = est?.plataformes[0];
    const pl = pad ? this.world.plataformes[pad] : undefined;
    if (est && pad && pl) {
      this.iniciaViatge(m);
      this.aterraA(pad);
      this.obreHangar(temporada.estacio!);
      return;
    }
    // Si no, on era la nau, mirant cap on cal anar.
    if (temporada.pos) p.place(new THREE.Vector3(...temporada.pos), m ? this.world.llocs[this.trobada(m)]!.pos : this.far.anell);
    else p.place(this.world.llocs['far-ferrum-reaparicio']!.pos, m ? this.world.llocs[this.trobada(m)]!.pos : this.far.anell);
    p.speed = 30;
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 30, 80));
    this.iniciaViatge(m);
  }

  /** A volar: comença una missió a l'espai, al seu lloc d'inici. */
  fly(m: Missio, colloca: boolean) {
    // A la prova d'una missió (?missio=), si la nau activa no la pot fer, se'n pren una que sí (p. ex. la Vespa per al Fibló).
    if (PROVA === m && potFer(nauActiva(temporada).classe, m.nau)) {
      const ok = temporada.flota.find((n) => !potFer(n.classe, m.nau)) ?? nauNova(temporada, m.nau?.classes?.[0] ?? Object.keys(CLASSES).find((k) => !potFer(k, m.nau))!, null);
      temporada.activa = ok.id;
      this.equipaNau();
    }
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    this.iniciaMissio(m, colloca);
    this.camera.position.copy(this.player.pos).add(new THREE.Vector3(0, 30, 80));
  }

  togglePause() {
    if (this.state === 'joc') {
      this.state = 'pausa';
      this.so.pausa(true);
      $('pausa').classList.remove('hidden');
      $('surtsim').classList.toggle('hidden', !this.sim);
    } else if (this.state === 'pausa') {
      this.state = 'joc';
      this.so.pausa(false);
      $('pausa').classList.add('hidden');
      this.input.reset();
    }
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const t0 = performance.now();
    const dt = Math.min(0.05, (t0 - this.last) / 1000);
    this.last = t0;
    this.step(dt);
    requestAnimationFrame(() => this.frame());
  }

  // ─── Un pas del joc ────────────────────────────────────────────────────────────

  /** Un pas del joc (també el criden les proves, amb `__vesper.step`; `dibuixa` false hi va més de pressa). */
  step(dt: number, dibuixa = true) {
    this.dibuixa = dibuixa;
    if (this.state === 'menu') {
      this.menuT += dt;
      const a = this.menuT * 0.06;
      this.camera.position.set(Math.sin(a) * 260, 70 + Math.sin(a * 0.7) * 30, Math.cos(a) * 260);
      this.camera.lookAt(0, 20, 0);
      this.world.update(dt, this.menuT, this.camera);
      if (this.dibuixa) this.renderer.render(this.world.scene, this.camera);
      return;
    }
    if (this.state !== 'joc') {
      this.so.continu(null);
      if (this.state === 'pausa' && this.input.read(0).pause) this.togglePause();
      if (this.state === 'tria') this.stepTria();
      if (this.dibuixa) this.renderer.render(this.atm.escena ?? this.world.scene, this.camera);
      return;
    }
    const f = this.input.read(dt);
    if (f.pause) {
      this.togglePause();
      return;
    }
    if (f.mapa) {
      this.mapa.toggle();
      this.so.clic();
    }
    this.now += dt;
    const now = this.now, p = this.player;
    if (this.atm.dins) return this.atm.step(dt, f, now, this.dibuixa ? this.renderer : null);

    if (p.alive) Object.assign(p.controls, { pitch: f.pitch, yaw: f.yaw, roll: f.roll, throttle: f.throttle, boost: f.boost, fire: false });
    const compte = this.compteFins > now;
    if (compte) {
      Object.assign(p.controls, { pitch: 0, yaw: 0, roll: 0, boost: false });
      f.fire = f.creuer = false;
      const n = Math.ceil(this.compteFins - now);
      const ratoli = this.input.mouseSteer && this.input.device === 'teclat';
      this.hud.banner(ratoli ? `${n} · centra el ratolí` : `${n}`);
    } else if (this.compteFins) {
      this.compteFins = 0;
      this.hud.banner(null);
    }
    this.updateCreuer(f.creuer, f.throttle);
    if (this.aprox) {
      p.controls.boost = false;
      p.limit = Math.min(p.limit, this.capAprox / p.spec.maxSpeed);
    }
    if (this.aterrada) Object.assign(p.controls, { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false });
    this.guiaSortida(dt);
    if (this.atm.espai(dt, f.interact && !this.aterrada)) f.interact = f.fire = f.creuer = false;
    const ctx: BrainCtx = {
      now,
      ships: this.ships,
      player: p,
      far: this.far,
      veu: (a, b) => this.world.veu(a, b),
      vista: () => {
        this.lastSeen = this.vistaFa = this.now;
      },
      alarma: (g) => this.alarma(g),
    };
    for (const s of this.ships) {
      if (!s.alive || !s.brain) continue;
      // Sense motors (el fibló): va a la deriva, i no veu ni dispara.
      if (s.inhibida > now) Object.assign(s.controls, { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, fire: false });
      else s.brain.think(s, dt, ctx);
    }
    for (const s of this.ships) {
      if (!s.alive || this.parked.some((x) => x.ship === s)) continue;
      s.update(dt, now);
      // Les altres naus tampoc no travessen l'estació ni la Draga.
      if (s !== p) for (const so of this.world.solids) if (so.push(s.pos, s.spec.radius)) s.speed *= 0.9;
    }
    this.updateParked(dt);
    const avisAprox = this.aterrada ? this.updateAterrada(dt, f.throttle, f.interact) : this.updateAproximacio(dt);

    // Els trets de les guardes (només si veuen la jugadora; les roques i la Draga paren els trets).
    for (const s of this.ships) {
      if (!s.alive || s.fireCd > 0 || !(s.brain instanceof HunterBrain) || !s.brain.wantsFire || s.inhibida > now) continue;
      const dir = s.brain.aim.clone().sub(s.pos).normalize();
      const sp = s.spec.spread;
      dir.x += (Math.random() - 0.5) * sp * 2;
      dir.y += (Math.random() - 0.5) * sp * 2;
      dir.z += (Math.random() - 0.5) * sp * 2;
      this.weapons.fire(s, dir.normalize());
      if (s.brain.aim.distanceTo(this.player.pos) < 60) this.atacada = now;
      this.soA(s.pos, (d, pan) => this.so.tret(d, pan));
      s.fireCd = s.spec.fireInterval * (0.8 + Math.random() * 0.6);
    }
    // El fibló de la Vespa: un pols que apaga els motors (no fa mal), sempre. Els canons, només per defensar-se.
    if (p.alive && f.fire && p.fireCd <= 0 && !p.cruising && !this.aterrada) {
      const fiblo = this.classe.capacitats.includes('fiblo');
      if (fiblo || (this.classe.canons && this.potDisparar)) {
        // (als blancs fixos, una mica d'ajuda: si gairebé l'encares, el tret hi va dret)
        const bt = fiblo ? null : this.blancATret(0.18);
        const gf = fiblo ? this.guardaAFiblo(0.16) : null;
        this.weapons.fire(p, bt ? bt.pos.clone().sub(p.pos).normalize() : gf ? leadPoint(p.pos, gf).sub(p.pos).normalize() : p.forward());
        if (fiblo) this.so.clic();
        else this.soA(p.pos, (d, pan) => this.so.tret(d * 2, pan));
        p.fireCd = p.spec.fireInterval;
      } else if (this.classe.canons && now > this.avisTret) {
        this.avisCreuer = { text: 'No disparem primer: només si et disparen', until: now + 2 };
        this.avisTret = now + 2.5;
      }
    }
    this.weapons.update(
      dt,
      this.ships,
      (target, _bolt, at) => {
        // (les que no t'ataquen, les que vigilen o ja s'han avariat, no es toquen)
        if (_bolt.owner === p && target.passive) return;
        if (_bolt.owner === p && _bolt.dmg > 0) {
          // Els canons: una guarda que en rep prou no explota, s'avaria i se'n va fumejant.
          target.hit(_bolt.dmg, now);
          this.effects.spawn(at, '#9ff7e0', 4, 0.25, 2);
          if (!target.alive) {
            target.alive = true;
            target.hull = 1;
            target.passive = true;
            target.brain = new RetreatBrain(target.pos.clone().sub(p.pos).normalize(), now);
            target.inhibida = now + 1.5;
            this.avariades++;
            this.effects.spawn(target.pos, '#8a8296', 60, 1.6, 3);
            this.soA(target.pos, (d) => this.so.explosio(d * 1.5));
          }
          return;
        }
        if (_bolt.owner === p) {
          if (target.inhibida <= now) this.inhibides++;
          target.inhibida = now + FIBLO_S;
          this.effects.spawn(at, '#ffd166', 26, 0.6, 1.6);
          this.soA(at, (d, pan) => this.so.tret(d, pan));
          return;
        }
        target.hit(_bolt.dmg, now);
        this.effects.spawn(at, '#9fd8ff', 4, 0.25, 2);
        if (target === p) {
          this.so.cop();
          this.shake = Math.min(1.2, this.shake + 0.35);
          this.hud.hurt();
          if (p.cruising) this.paraCreuer('T\'han tocat: creuer aturat');
        }
        if (!target.alive) this.die(target);
      },
      (a, b) => !this.world.veu(a, b),
      this.blancs.filter((b) => !b.fet).map((b) => ({ pos: b.pos, radi: b.def.radi ?? 14, owner: p, hit: (dmg: number, at: THREE.Vector3) => this.tocaBlanc(b, dmg, at) })),
    );
    this.updateBlancs();

    // Les xucladores xuclen la llum del far.
    for (const s of this.ships) {
      if (s.kind !== 'xucladora' || !s.beam || s.passive) continue;
      const on = s.alive && s.draining && !s.tapada;
      s.beam.visible = on;
      if (!on) continue;
      this.far.llum -= 1.1 * dt;
      const mouth = s.mouth ? s.mouth.getWorldPosition(new THREE.Vector3()) : s.obj.localToWorld(new THREE.Vector3(0, 0, -11));
      const dir = this.far.lampPos.sub(mouth);
      s.beam.position.copy(mouth);
      s.beam.scale.set(1, dir.length(), 1);
      s.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    this.updateFora();
    // Una guarda que et busca molt a prop (encara que no et vegi) tampoc et deixa dir que t'has amagat.
    for (const s of this.ships) if (s.brain instanceof HunterBrain && !s.brain.perduda && s.pos.distanceTo(p.pos) < 300) this.lastSeen = Math.max(this.lastSeen, now - 0.5);

    if (p.alive) this.collide();
    const ruta = this.ruta ? this.world.rutes[this.ruta] : undefined;
    let avisRuta: string | null = null;
    if (ruta && p.alive) {
      const r = ruta.check(p.pos, p.speed);
      if (r === 'ok') this.so.anell();
      if (r === 'rapid') this.so.anellRapid();
      if (r === 'ok') this.effects.spawn(p.pos.clone().addScaledVector(p.forward(), 10), '#7ef0d0', 30, 0.5, 1.2);
      if (r === 'rapid') avisRuta = `Massa de pressa: l'anell no compta (cal menys de ${ruta.vmax}). Frena amb S i torna-hi.`;
    }
    const peces = this.peces ? this.world.peces[this.peces] : undefined;
    const agafada = peces && p.alive ? peces.check(p.pos) : null;
    if (agafada) {
      this.effects.spawn(agafada, '#ffd166', 30, 0.5, 1.2);
      this.so.peca();
    }
    this.updateRemolc(dt, f.interact);
    const avisManega = this.updateManega(dt);
    if (this.pendingTria && !this.radio.busy) {
      const pt = this.pendingTria;
      this.pendingTria = null;
      this.openTria(pt.tr, pt.done);
    }
    this.vetSupport(dt);
    this.updateBots();
    this.updateCapsule();
    if (this.mission && this.completedAt === null) this.mission.update(dt);
    // El viatge: en arribar al lloc de la missió que ve, comença.
    if (this.viatge && p.alive && !PROVA) {
      const l = this.world.llocs[this.trobada(this.viatge)];
      if (l && p.pos.distanceTo(l.pos) < Math.max(l.radi, 150)) {
        // Amb una nau que no hi serveix, no comença: cal canviar-la en un hangar.
        const no = potFer(nauActiva(temporada).classe, this.viatge.nau);
        if (!no) this.iniciaMissio(this.viatge, false);
        else if (!this.avisCreuer || now > this.avisCreuer.until) this.avisCreuer = { text: `${no} per a aquesta missió: canvia de nau en un hangar`, until: now + 3 };
      }
    }
    this.updateControl(dt);
    if (this.bannerFins && now > this.bannerFins && !this.capsule) {
      this.bannerFins = 0;
      this.hud.banner(null);
    }
    for (const v of this.plomalls) {
      if (Math.random() > 0.22) continue;
      const vel = v.dir.clone().multiplyScalar(18).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(8));
      this.effects.spawn(v.pos, '#5f9cc8', 3 + Math.random() * 3, 1.6, 2.5, vel);
    }

    // Les feines (prémer E), i els avisos del que s'està fent.
    let avis: string | null = avisRuta ?? avisManega ?? this.remolcAvis;
    let vermell = false;
    let feina: string | null = null;
    for (const wi of this.mission?.waitingInteractions ?? []) {
      const zone = this.world.llocs[wi];
      if (!zone || !p.alive || p.pos.distanceTo(zone.pos) >= zone.radi) continue;
      avis = feina = `${this.how} ${t(this.mission?.current?.accio ?? 'accio.far')}`;
      if (f.interact) {
        this.mission!.interact(wi);
        if (wi === 'far-ferrum-anell') this.so.far();
        else this.so.feina(/valvula|mestra/.test(wi));
        if (wi === 'far-ferrum-anell') this.effects.spawn(this.far.lampPos, '#7ef0d0', 120, 1.4, 3);
        else this.effects.spawn(zone.pos, '#7ef0d0', 14, 0.8, 2);
        if (/valvula|mestra/.test(wi)) {
          // L'aire surt cap a fora del dipòsit (de la Draga enfora).
          const so = this.world.solids.find((x) => x.id === 'draga');
          const dir = so ? zone.pos.clone().sub(so.centre).setY(0).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize() : new THREE.Vector3(0, 1, 0);
          this.plomalls.push({ pos: zone.pos.clone(), dir });
        }
      }
      break;
    }
    const tapa = this.xucladoraATocar();
    if (tapa) {
      avis = `${this.how} per tapar-li la boca a la xucladora`;
      if (f.interact) this.tapa(tapa);
    }
    const fq = this.fq;
    const ms = this.mission?.mesura;
    if (ms && p.alive) {
      const inside = this.world.llocs[ms.lloc] && p.pos.distanceTo(this.world.llocs[ms.lloc]!.pos) < this.world.llocs[ms.lloc]!.radi;
      avis = inside ? `${t(this.mission?.current?.accio ?? 'accio.mesura')}… ${Math.min(100, Math.round((ms.fet / ms.cal) * 100))}%` : 'Torna al punt: la feina s\'atura si te n\'allunyes';
    }
    const at = trobaCond(fq, 'atraca');
    const atl = at ? this.world.llocs[at.atraca] : undefined;
    const amarra = avisAprox ? null : this.amarratge(f.interact);
    // (aterrada al costat d'una feina, p. ex. la vàlvula mestra des de la plataforma de l'hangar: mana la feina)
    if (avisAprox && !(feina && this.aterrada)) avis = avisAprox;
    else if (feina) avis = feina;
    else if (amarra) avis = amarra;
    else if (at && atl && p.alive && !this.world.plataformes[at.atraca]) {
      const d = p.pos.distanceTo(atl.pos), vmax = at.velocitat ?? 8;
      if (d < 160) avis = `${t(`lloc.${at.atraca}`)}: ${Math.max(0, Math.round(d - atl.radi))} m · velocitat ${Math.round(p.speed)} (cal menys de ${vmax}${p.speed >= vmax ? ': frena amb S' : ''})`;
    }
    const am = trobaCond(fq, 'amagada');
    // (mentre hi ha alguna cosa per enganxar al cable, l'avís és aquest: primer s'enganxa, després t'amagues)
    if (am && this.mission && p.alive && !(this.remolc && !this.remolc.enganxat)) {
      const vist = this.now - this.lastSeen;
      const caçant = this.ships.some((s) => s.equip === 'draga' && s.brain instanceof HunterBrain && !s.brain.perduda);
      if (this.now - this.vistaFa < 1) {
        avis = 'Et veuen: posa roques entremig';
        vermell = true;
      } else if (caçant || vist < am.amagada) avis = `Amagada: ${Math.min(am.amagada, Math.floor(vist))} de ${am.amagada} s sense que et vegin`;
    }
    const bt = !avis && this.missio?.armes && this.classe.canons && p.alive ? this.blancATret(0.45) : null;
    if (bt) avis = `${bt.def.nom} a tret: dispara (${this.input.device === 'comandament' ? 'X' : this.input.device === 'tactil' ? 'Dispara' : 'clic o Espai'})`;
    if (!avis && this.potDisparar && !this.missio?.armes && this.classe.canons && p.alive)
      avis = `Et disparen: ara et pots defensar (${this.input.device === 'comandament' ? 'X' : this.input.device === 'tactil' ? 'Dispara' : 'clic o Espai'})`;
    if (this.sortida) avis = 'El raig d\'aproximació et treu a fora…';
    if (this.atm.avis) avis = this.atm.avis;
    if (this.avisCreuer && now < this.avisCreuer.until) avis = this.avisCreuer.text;
    else if (p.cruising) avis = `Creuer · ${this.how === 'Prem E' ? 'C' : this.input.device === 'comandament' ? 'Y' : 'Creuer'} per sortir-ne`;
    this.hud.prompt(avis);
    $('prompt').classList.toggle('avis', vermell);

    this.world.update(dt, now, this.camera);
    this.effects.update(dt);
    this.radio.update(now);
    this.updateSo();
    this.updateCamera(dt);
    this.updateHud();
    if (this.dibuixa) this.renderer.render(this.world.scene, this.camera);

    if (this.mission && this.completedAt !== null && now > this.completedAt + 2 && !this.radio.busy) this.end();
  }

  /** Un so a un lloc de l'espai: la distància a la càmera i el costat (−1 esquerra, 1 dreta). */
  private soA(pos: THREE.Vector3, fes: (dist: number, pan: number) => void) {
    const rel = pos.clone().sub(this.camera.position);
    const dist = rel.length();
    const dreta = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    fes(dist, dist > 1 ? rel.dot(dreta) / dist : 0);
  }

  /** El motor, el creuer, l'aire de la mànega i la tensió (com d'a prop et busquen les guardes). */
  private updateSo() {
    const p = this.player;
    let tensio = 0;
    for (const s of this.ships) {
      if (!s.alive || !(s.brain instanceof HunterBrain) || s.brain.perduda) continue;
      tensio = Math.max(tensio, 1 - s.pos.distanceTo(p.pos) / 900);
    }
    this.so.continu(
      p.alive
        ? { gas: p.controls.throttle, vel: p.speed, turbo: p.boosting, creuer: p.cruising, aire: [...this.manegues.values()].some((m) => m.enganxada !== null), tensio }
        : null,
    );
  }

  /** Una patrulla ha vist la jugadora: es posa a caçar, i la ràdio ho diu. */
  private alarma(g: Ship) {
    if (!this.patrulles.has(g) || g.brain instanceof HunterBrain) return;
    g.brain = this.caçadora(this.player.pos);
    if (g.llanterna) (g.llanterna.material as THREE.MeshBasicMaterial).color.set('#ff6a5a');
    this.lastSeen = this.vistaFa = this.now;
    this.vistes++;
    if (this.now - this.lastAlarm > 12) {
      this.lastAlarm = this.now;
      this.radio.say(['kessel-alarma', 'vet-alarma'], true);
      this.so.alarma();
      this.hud.banner('T\'han vist!');
      this.bannerFins = this.now + 1.6;
    }
  }

  // ─── Aterrar: el raig d'aproximació i la plataforma ────────────────────────────

  static readonly APROX = 260;

  /**
   * El raig d'aproximació. Quan la fase demana aterrar en una plataforma i hi ets a menys de 260 m, el raig t'agafa: la
   * velocitat màxima baixa a mesura que t'hi acostes (frenes encara que no toquis res), sense turbo ni creuer. Si mires
   * cap a la plataforma i no hi ha res entremig, el raig t'hi estira una mica; si no, no t'ajuda: l'has d'encarar tu.
   * Torna l'avís del HUD.
   */
  private updateAproximacio(dt: number): string | null {
    const p = this.player;
    // Si la missió no demana aterrar, la plataforma lliure més propera d'una estació (per anar a l'hangar).
    const at = trobaCond(this.fq, 'atraca') ?? this.padEstacio();
    const pl = at ? this.world.plataformes[at.atraca] : undefined;
    this.raig.visible = !!pl && p.alive;
    this.capAprox = Infinity;
    if (!at || !pl || !p.alive) {
      this.aprox = false;
      return null;
    }
    this.raig.position.copy(pl.pos).addScaledVector(pl.up, -3);
    this.raig.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pl.up);
    let alt = this.raigAlt.get(at.atraca);
    if (alt === undefined) {
      alt = 90;
      while (alt > 12 && !this.world.veu(pl.pos, pl.pos.clone().addScaledVector(pl.up, alt))) alt -= 6;
      this.raigAlt.set(at.atraca, alt);
    }
    this.raig.scale.y = alt + 3;
    const mat = this.raig.material as THREE.MeshBasicMaterial;
    const rel = pl.pos.clone().sub(p.pos), d = rel.length(), dir = rel.divideScalar(Math.max(d, 1e-3));
    if (this.sortintDe === at.atraca) {
      if (d < 60) {
        this.aprox = false;
        mat.opacity = 0.1;
        return null;
      }
      this.sortintDe = null;
    }
    if (d > Game.APROX) {
      this.aprox = false;
      mat.opacity = 0.1;
      return null;
    }
    if (!this.aprox) {
      this.aprox = true;
      this.so.raig();
      if (p.cruising) this.paraCreuer(null);
      this.hud.banner('Raig d\'aproximació');
      this.bannerFins = this.now + 1.8;
    }
    const vmax = at.velocitat ?? 8, radi = this.world.llocs[at.atraca]?.radi ?? 6;
    const align = p.forward().dot(dir);
    const lliure = this.world.veu(p.pos, pl.pos);
    mat.opacity = align > 0.6 && lliure ? 0.26 : 0.16;
    // La velocitat màxima baixa a mesura que t'hi acostes (si te n'allunyes, no: per sortir-ne).
    const k = THREE.MathUtils.clamp((d - radi) / (Game.APROX - radi), 0, 1);
    // (la nau mateixa hi frena: el raig li baixa la velocitat màxima abans del pas següent)
    if (align > -0.2) this.capAprox = vmax * 0.8 + (90 - vmax * 0.8) * k;
    // Encarada i sense res entremig, el raig l'estira cap a la plataforma; als últims metres, encara que no la miri.
    const aprop = d < 20;
    if ((align > 0.6 || aprop) && lliure) {
      const pull = aprop ? 3 : (3 + 9 * (1 - k)) * ((align - 0.6) / 0.4);
      p.obj.position.addScaledVector(dir, Math.min(d, pull * dt));
    }
    const que = align > 0.6 || aprop ? (lliure ? 'el raig t\'estira' : 'hi ha alguna cosa entremig') : 'encara la plataforma';
    // Sense missió: en tocar la plataforma a poc a poc, s'aterra (i s'obre l'hangar).
    if ((!this.mission || this.tornant) && d < radi && p.speed < vmax) {
      this.aterrada = { id: at.atraca, t: 0, gas0: null };
      this.so.aterra();
      p.speed = 0;
      this.input.throttle = 0;
      this.effects.spawn(p.pos, '#7ef0d0', 30, 0.8, 2);
    }
    return `${t(`lloc.${at.atraca}`)} · ${Math.max(0, Math.round(d - radi))} m · velocitat ${Math.round(p.speed)} de ${vmax} · ${que}`;
  }

  /**
   * Les naus grosses (la Tortuga) no caben a les plataformes: s'amarren a fora de l'estació, aturades a les rodalies, i
   * l'hangar s'obre igual. Torna l'avís.
   */
  private amarratge(activa: boolean): string | null {
    const p = this.player;
    if (((this.mission || PROVA) && !this.tornant) || this.classe.mida !== 'gran' || !p.alive || this.state !== 'joc') return null;
    for (const [id, e] of Object.entries(ESTACIONS)) {
      const l = this.world.llocs[e.aprop];
      if (!l || p.pos.distanceTo(l.pos) > l.radi) continue;
      if (p.speed > 15) return `${nomEstacio(id)} · frena per amarrar-te (menys de 15)`;
      if (activa) {
        p.speed = 0;
        p.vel.set(0, 0, 0);
        this.input.throttle = 0;
        this.so.aterra();
        if (this.tornant) this.acabaMissio();
        else this.obreHangar(id);
        return null;
      }
      return `${nomEstacio(id)} · ${this.how} per amarrar-te i anar a l'hangar`;
    }
    return null;
  }

  /** Sense missió en marxa: la plataforma d'estació més propera (a l'abast del raig), per aterrar-hi i anar a l'hangar. */
  private padEstacio(): { atraca: string; velocitat: number } | null {
    if (((this.mission || PROVA) && !this.tornant) || this.classe.mida === 'gran' || !this.player.alive) return null;
    let best: string | null = null, bd = Game.APROX;
    for (const e of Object.values(ESTACIONS))
      for (const id of e.plataformes) {
        const pl = this.world.plataformes[id];
        const d = pl ? pl.pos.distanceTo(this.player.pos) : Infinity;
        if (d < bd) {
          bd = d;
          best = id;
        }
      }
    return best ? { atraca: best, velocitat: 8 } : null;
  }

  /** Aterrada: la nau s'hi posa a poc a poc (la panxa a la coberta, el morro on mirava) i s'hi queda fins que fas gas. */
  private updateAterrada(dt: number, gas: number, activa: boolean): string | null {
    const a = this.aterrada!, p = this.player, pl = this.world.plataformes[a.id];
    this.raig.visible = false;
    this.aprox = false;
    if (!pl || !p.alive) {
      this.aterrada = null;
      return null;
    }
    a.t += dt;
    a.gas0 ??= gas;
    const fwd = p.forward().projectOnPlane(pl.up);
    if (fwd.lengthSq() < 1e-4) fwd.set(1, 0, 0).projectOnPlane(pl.up);
    fwd.normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, pl.up));
    const s = 1 - Math.exp(-dt * 3);
    p.obj.position.lerp(pl.pos.clone().addScaledVector(pl.up, 0.6), s);
    p.obj.quaternion.slerp(q, s);
    p.obj.updateMatrixWorld();
    p.speed = 0;
    p.vel.set(0, 0, 0);
    if (a.t < 1.5) return 'Aterrant…';
    // De tornada d'una missió: en tocar la plataforma d'una estació, s'acaba (i es cobra).
    if (this.tornant && estacioDePlataforma(a.id)) {
      this.acabaMissio();
      return 'A la plataforma';
    }
    // A una estació, sense cap missió en marxa: l'hangar (s'obre sol un cop; E el torna a obrir).
    const est = !this.mission && !PROVA ? estacioDePlataforma(a.id) : null;
    if (est && (!a.hangar || activa)) {
      a.hangar = true;
      a.gas0 = gas;
      this.obreHangar(est);
      return null;
    }
    // Per enlairar-se: més gas (W) o «Activa».
    if (gas > a.gas0 + 0.12 || (activa && !est && !this.mission?.waitingInteractions.length)) {
      this.enlaira();
      return null;
    }
    const gasK = this.input.device === 'tactil' ? 'Activa' : this.input.device === 'comandament' ? 'RB' : 'W';
    if (est) return `${nomEstacio(est)} · ${this.how.replace('Prem ', '')} per a l'hangar · ${gasK} per enlairar-te`;
    return this.mission?.done ? 'A la plataforma' : `A la plataforma · ${gasK} per enlairar-te`;
  }

  // ─── Els controls de la Kessel (quan viatges) ─────────────────────────────────

  /**
   * Quan viatges lluny de les estacions, la Kessel pot fer-te un control: unes guardes que et cacen. Te'n lliures si
   * t'amagues prou estona (o aterres a una estació). Si et destrueixen, et capturen la nau (vegeu `captura`). La
   * Kessel no vigila fins després de «Bombones», i el sigil (el Mussol, la pintura mat) fa que et trobin menys.
   */
  private updateControl(dt: number) {
    const p = this.player;
    if (PROVA || this.mission || !p.alive || this.capsule) return;
    // Les guardes que se'n van, quan ja són lluny, desapareixen.
    for (const s of this.ships.filter((x) => x.equip === 'draga' && x.brain instanceof RetreatBrain && x.pos.distanceTo(p.pos) > 2500)) this.removeShip(s);
    if (this.control) {
      const caçant = this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === this.control!.run && !(s.brain instanceof RetreatBrain));
      const perduda = caçant.every((s) => s.inhibida > this.now || (s.brain instanceof HunterBrain && s.brain.perduda));
      if (this.aterrada || !caçant.length || (perduda && this.now - this.lastSeen > 10)) {
        this.retira(this.control.run + 1);
        this.control = null;
        this.radio.say(['vet-control-fora']);
        this.hud.banner('T\'has escapat del control');
        this.bannerFins = this.now + 2.2;
      }
      return;
    }
    if (!temporada.fetes.includes('bombones') || this.aterrada || this.state !== 'joc') return;
    const lluny = Object.values(ESTACIONS).every((e) => {
      const l = this.world.llocs[e.lloc];
      return !l || l.pos.distanceTo(p.pos) > 1600;
    });
    if (!lluny) {
      this.controlT = 0;
      return;
    }
    this.controlT += dt;
    if (this.controlT < 24) return;
    this.controlT = 0;
    if (Math.random() > 0.3 * (1 - p.sigil)) return;
    // Surten pel davant: tres guardes que ja et tenen vista.
    const run = 900 + Math.floor(Math.random() * 1000);
    this.control = { run, t0: this.now };
    this.lastSeen = this.vistaFa = this.now;
    this.paraCreuer('Control de la Kessel!');
    const davant = p.pos.clone().addScaledVector(p.forward(), 650).add(new THREE.Vector3(0, 60, 0));
    this.world.llocs['control'] = { pos: davant, radi: 90 };
    for (let k = 0; k < 3; k++) this.spawn('guarda', 'control', run, 'ataca');
    this.radio.say(['kessel-control', 'vet-control'], true);
    this.so.alarma();
    this.hud.banner('Control de la Kessel');
    this.bannerFins = this.now + 2.2;
  }

  /**
   * T'han destruït en un control: la Kessel es queda la nau (torna quan acabis una missió, o pagant a l'hangar). La
   * Junta et porta a l'estació més propera on tinguis una altra nau; si no en tens cap, al Moll 7, amb una Gavina.
   */
  private captura() {
    const p = this.player, perduda = nauActiva(temporada);
    perduda.on = 'draga';
    const prop = (id: string) => this.world.llocs[ESTACIONS[id]!.lloc]?.pos.distanceTo(p.pos) ?? Infinity;
    const altres = temporada.flota.filter((n) => n.on && n.on !== 'draga').sort((a, b) => prop(a.on!) - prop(b.on!));
    const nova = altres[0] ?? nauNova(temporada, 'gavina', 'moll7');
    const est = nova.on!;
    nova.on = null;
    temporada.activa = nova.id;
    temporada.capturada = perduda.classe;
    this.equipaNau();
    if (this.control) this.retira(this.control.run + 1);
    this.control = null;
    const pad = ESTACIONS[est]!.plataformes[0]!, pl = this.world.plataformes[pad]!;
    p.revive();
    p.place(pl.pos.clone().addScaledVector(pl.up, 0.6), pl.pos.clone().add(new THREE.Vector3(1, 0, 0)));
    this.aterrada = { id: pad, t: 1.5, gas0: null, hangar: true };
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 12, 40));
    saveTemporada();
    this.obreHangar(est, `La Kessel s'ha quedat ${laNau(perduda.classe)}, la teva nau (amb els mòduls). La Junta t'ha portat ${aEstacio(est)}${altres[0] ? '' : ', amb una Gavina'}. La recuperes quan acabis una missió, o pagant 80 ₡.`);
  }

  // ─── El creuer ─────────────────────────────────────────────────────────────────

  /** Per què ara no es pot anar en creuer (null si es pot). */
  private noCreuer(): string | null {
    const p = this.player;
    if (!p.alive) return 'Ara no';
    if (this.remolc?.enganxat) return 'Amb el cable enganxat no es pot anar en creuer';
    if (this.aprox || this.aterrada) return 'Dins el raig d\'aproximació, no: aterra';
    if ([...this.manegues.values()].some((m) => m.enganxada !== null)) return 'Primer deslliga\'t de la mànega';
    if (this.ships.some((s) => s.equip === 'draga' && !s.passive && s.alive && s.pos.distanceTo(p.pos) < 900 && !(s.brain instanceof RetreatBrain)))
      return 'Hi ha guardes a prop: amb el creuer, et veurien de lluny';
    const ob = this.world.obstacle(p.pos, p.forward(), 900);
    if (ob) return `No: hi ha ${ob} al davant (gira'l cap a l'espai buit)`;
    return null;
  }

  private paraCreuer(motiu: string | null) {
    const p = this.player;
    if (!p.cruising) return;
    p.cruising = false;
    this.so.creuer(false);
    p.speed = Math.min(p.speed, p.spec.boostSpeed);
    this.input.throttle = Math.max(this.input.throttle, 0.7);
    if (motiu) this.avisCreuer = { text: motiu, until: this.now + 2.5 };
  }

  private updateCreuer(prem: boolean, throttle: number) {
    const p = this.player;
    const baixa = throttle < this.lastThrottle - 0.02;
    this.lastThrottle = throttle;
    if (prem) {
      if (p.cruising) this.paraCreuer(null);
      else {
        const no = this.noCreuer();
        if (no) this.avisCreuer = { text: no, until: this.now + 2.5 };
        else {
          p.cruising = true;
          this.so.creuer(true);
          this.avisCreuer = null;
        }
      }
    }
    if (!p.cruising) return;
    if (baixa) return this.paraCreuer(null);
    const ob = this.world.obstacle(p.pos, p.forward(), Math.max(400, p.speed * 1.5));
    if (ob) return this.paraCreuer(`Creuer aturat: ${ob} al davant`);
    const desti = this.destiActual();
    if (desti && p.pos.distanceTo(desti.pos) < Math.max(500, p.speed * 1.2)) return this.paraCreuer(`Arribes: ${desti.label}`);
    if (this.ships.some((s) => s.equip === 'draga' && !s.passive && s.alive && s.pos.distanceTo(p.pos) < 700 && !(s.brain instanceof RetreatBrain)))
      this.paraCreuer('Creuer aturat: guardes a prop');
  }

  /**
   * El blanc de la missió que tens davant (a menys de `angle` radians del morro, a tret i sense res entremig), el més
   * centrat: per a l'avís «a tret» i l'ajuda a apuntar.
   */
  private blancATret(angle: number): (typeof this.blancs)[number] | null {
    const p = this.player;
    const fwd = p.forward();
    let best: (typeof this.blancs)[number] | null = null, ba = angle;
    for (const b of this.blancs) {
      if (b.fet) continue;
      const v = b.pos.clone().sub(p.pos);
      const d = v.length();
      if (d > 260 || d < 1) continue;
      const a = v.angleTo(fwd);
      if (a < ba && this.world.veu(p.pos, b.pos)) { best = b; ba = a; }
    }
    return best;
  }

  /** La guarda activa que la Vespa gairebé encara (a menys de `angle` radians, a menys de 400 m): el fibló hi va dret. */
  private guardaAFiblo(angle: number): Ship | null {
    const p = this.player, fwd = p.forward();
    let best: Ship | null = null, ba = angle;
    for (const s of this.ships) {
      if (!s.alive || s.equip !== 'draga' || s.kind !== 'guarda' || s.passive || s.inhibida > this.now) continue;
      const v = s.pos.clone().sub(p.pos);
      if (v.length() > 400) continue;
      const a = v.angleTo(fwd);
      if (a < ba && this.world.veu(p.pos, s.pos)) { best = s; ba = a; }
    }
    return best;
  }

  /** On cal anar ara (per al mapa, el radar i el creuer). */
  private destiActual(): { pos: THREE.Vector3; label: string } | null {
    if (this.tornant) return this.baseMesPropera();
    if (this.viatge) {
      const id = this.trobada(this.viatge);
      const l = this.world.llocs[id];
      return l ? { pos: l.pos, label: `${t(`lloc.${id}`)} · ${t(this.viatge.titol)}` } : null;
    }
    // Sense missió: si la història continua al tauler d'una estació, l'estació (la seva plataforma, per aterrar-hi).
    if (!this.mission && !PROVA) {
      const h = seguentHistoria(temporada);
      if (!h?.estacio || temporada.estacio === h.estacio || !taulerDe(temporada, h.estacio).includes(h)) return null;
      const e = ESTACIONS[h.estacio];
      const pad = e?.plataformes[0];
      const pos = (pad && this.world.plataformes[pad]?.pos) ?? (e && this.world.llocs[e.lloc]?.pos);
      return pos ? { pos, label: `${nomEstacio(h.estacio)} · ${t(h.titol)}` } : null;
    }
    const fq = this.fq;
    const ac = trobaCond(fq, 'acobla');
    if (ac) {
      const m = this.manegues.get(ac.acobla);
      if (m) return { pos: m.punta, label: 'La mànega de la Cantimplora' };
    }
    const ruta = this.ruta ? this.world.rutes[this.ruta] : undefined;
    const de = trobaCond(fq, 'destruits');
    if (ruta?.seguent) {
      // (si hi ha un blanc per destruir que es veu i és més a prop que l'anell, primer el blanc: el túnel de la
      // drassana, on els hangars són entre comporta i comporta i un cop passada ja no es veuen)
      const p = this.player.pos;
      const da = p.distanceTo(ruta.seguent);
      const abans = de && this.blancs.find((b) => !b.fet && b.def.id.startsWith(de.destruits) && b.pos.distanceTo(p) < da && this.world.veu(p, b.pos));
      if (abans) return { pos: abans.pos, label: abans.def.nom };
      return { pos: ruta.seguent, label: `Anell ${ruta.passats + 1} de ${ruta.total}` };
    }
    if (de) {
      const p = this.player.pos;
      const queden = this.blancs.filter((b) => !b.fet && b.def.id.startsWith(de.destruits)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
      if (queden[0]) return { pos: queden[0].pos, label: queden[0].def.nom };
    }
    const id = trobaCond(fq, 'atraca')?.atraca ?? trobaCond(fq, 'mesura')?.mesura ?? (trobaCond(fq, 'zona')?.qui === 'jugador' ? trobaCond(fq, 'zona')?.zona : undefined);
    if (id && this.world.llocs[id] && !this.objectes.has(id)) return { pos: this.world.llocs[id]!.pos, label: t(`lloc.${id}`) };
    if (id && this.objectes.has(id)) return { pos: this.objectes.get(id)!.obj.position, label: this.objectes.get(id)!.nom };
    return null;
  }

  // ─── Les feines: tapar xucladores, la mànega, el remolc ────────────────────────

  private xucladoraATocar(): Ship | null {
    const p = this.player;
    if (!p.alive) return null;
    let best: Ship | null = null, bd = 34;
    for (const s of this.ships) {
      if (s.kind !== 'xucladora' || !s.alive || s.tapada || s.passive) continue;
      const d = s.pos.distanceTo(p.pos);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  /** Tapa la boca d'una xucladora (escuma de la Junta): ja no xucla, i se'n va. */
  private tapa(s: Ship) {
    this.so.tapa();
    s.tapada = true;
    s.draining = false;
    if (s.beam) s.beam.visible = false;
    s.brain = new RetreatBrain(s.pos.clone().sub(this.far.anell).normalize(), this.now);
    const boca = s.mouth ? s.mouth.getWorldPosition(new THREE.Vector3()) : s.pos;
    for (let i = 0; i < 6; i++) this.effects.spawn(boca, '#ece8f6', 8 + i * 2, 1.2, 1.5, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(10));
    this.radio.say([TAPA[this.tapades % TAPA.length]!]);
    this.tapades++;
  }

  /** Les naus que se'n van: quan són lluny, desapareixen. */
  private updateFora() {
    for (const s of [...this.ships]) {
      if (!(s.brain instanceof RetreatBrain)) continue;
      if (s.pos.distanceTo(this.player.pos) > 1800 || this.now - s.brain.des > 30) this.removeShip(s);
    }
  }

  /** La condició de la fase d'ara (res, si no hi ha missió o ja s'ha acabat). */
  private get fq() {
    return this.mission && !this.mission.done ? this.mission.current?.fetQuan : undefined;
  }

  /** La mànega: si la Gavina hi fica el morro (a poc a poc, i mirant-la), s'hi acobla. Torna l'avís del HUD. */
  private updateManega(dt: number): string | null {
    const p = this.player;
    const ac = trobaCond(this.fq, 'acobla');
    let avis: string | null = null;
    for (const [nom, m] of this.manegues) {
      const nose = p.pos.clone().addScaledVector(p.forward(), 3.6);
      if (m.enganxada !== null) {
        // Enganxada: la nau segueix la mànega.
        const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), m.dir.clone().negate(), new THREE.Vector3(0, 1, 0)));
        p.obj.quaternion.slerp(want, 1 - Math.exp(-dt * 4));
        p.obj.position.copy(m.punta).addScaledVector(p.forward(), -3.2);
        p.vel.copy(m.nau.vel);
        p.speed = m.nau.speed;
        p.obj.updateMatrixWorld();
        if (ac?.acobla === nom) avis = `Acoblada: passa l'aire… ${Math.min(100, Math.round((m.enganxada / (ac.segons ?? 3)) * 100))}%`;
        continue;
      }
      if (!ac || ac.acobla !== nom || !p.alive) continue;
      const d = nose.distanceTo(m.punta);
      const rel = p.vel.clone().sub(m.nau.vel).length();
      const align = p.forward().dot(m.dir);
      if (d < 3 && rel < 14 && align > 0.8) {
        m.enganxada = 0;
        this.so.acobla();
        this.effects.spawn(m.punta, '#ffd166', 16, 0.6, 2);
        continue;
      }
      // A prop i ben encarada, la cistella l'estira una mica (com un imant).
      if (d < 9 && align > 0.7 && rel < 22) p.obj.position.addScaledVector(m.punta.clone().sub(nose).normalize(), Math.min(d, 4 * dt));
      if (d < 140) {
        const vmax = 14;
        avis = `Mànega: ${Math.round(d)} m · velocitat ${Math.round(rel)}${m.nau.speed > 1 ? ' respecte a la Cantimplora' : ''} (cal menys de ${vmax}) · ${align > 0.8 ? 'ben encarada' : 'encara-la: el morro cap a la mànega'}`;
      }
    }
    return avis;
  }

  private get how() {
    return this.input.device === 'comandament' ? 'Prem A' : this.input.device === 'tactil' ? 'Toca «Activa»' : 'Prem E';
  }

  private remolcAvis: string | null = null;

  /** El remolc: l'objecte segueix la nau, lligat amb un cable, i la nau va més lenta. Si es deixa anar, E l'enganxa. */
  private updateRemolc(dt: number, interact: boolean) {
    const p = this.player;
    this.remolcAvis = null;
    for (const [id, o] of this.objectes) {
      const towed = this.remolc?.id === id && this.remolc.enganxat;
      if (!towed) {
        o.obj.rotation.y += dt * 0.15;
        o.obj.rotation.z = Math.sin(this.now * 0.5) * 0.3;
      }
      const ull = o.obj.getObjectByName('ull');
      if (ull) ull.visible = Math.sin(this.now * 7) * Math.sin(this.now * 2.3) > -0.3;
    }
    const r = this.remolc, o = r ? this.objectes.get(r.id) : undefined;
    // (l'Escarabat, o un cable millor, gairebé no frena)
    p.limit = r?.enganxat && o ? 0.62 + 0.38 * this.extres.remolc : 1;
    this.cable.visible = false;
    if (!r || !o || !p.alive) return;
    if (!r.enganxat) {
      if (p.pos.distanceTo(o.obj.position) < 45) {
        this.remolcAvis = `${this.how} per enganxar ${o.dit} al cable`;
        if (interact) r.enganxat = true;
      } else this.remolcAvis = `Acosta't a ${o.dit} per enganxar-lo al cable`;
      return;
    }
    const want = p.pos.clone().addScaledVector(p.forward(), -20);
    o.obj.position.lerp(want, 1 - Math.exp(-dt * 2.2));
    o.obj.lookAt(p.pos);
    o.obj.rotateY(Math.PI);
    const pos = this.cable.geometry.attributes.position as THREE.BufferAttribute;
    const tail = p.pos.clone().addScaledVector(p.forward(), -3.5);
    pos.setXYZ(0, tail.x, tail.y, tail.z);
    pos.setXYZ(1, o.obj.position.x, o.obj.position.y, o.obj.position.z);
    pos.needsUpdate = true;
    this.cable.visible = true;
  }

  // ─── Xocs, càpsula, bots ───────────────────────────────────────────────────────

  private die(s: Ship) {
    this.soA(s.pos, (d) => this.so.explosio(d));
    this.effects.explosion(s.pos, s.spec.radius * 2.2);
    s.obj.visible = false;
    s.draining = false;
    if (s.beam) s.beam.visible = false;
    if (s.equip === 'draga') {
      this.removeShip(s);
      return;
    }
    if (s === this.player) {
      this.deaths++;
      this.shake = 1.5;
      s.cruising = false;
      const g = new THREE.Group();
      const pod = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshStandardMaterial({ color: '#f4f1fb', flatShading: true }));
      g.add(pod, glowSprite('#7ef0d0', 8));
      g.position.copy(s.pos);
      this.world.scene.add(g);
      this.capsule = { mesh: g, until: this.now + 6 };
      if (this.remolc) this.remolc.enganxat = false;
      for (const m of this.manegues.values()) m.allibera();
      const rescue = this.missio?.cadires.some((c) => c.bot === 'tomas');
      this.capturada = !this.mission && !!this.control;
      this.hud.banner(this.capturada ? 'Càpsula. Les guardes de la Kessel se t\'enduen la nau…' : rescue ? 'Càpsula. En Tomàs et ve a remolcar.' : 'Càpsula. La Junta et recull.');
      if (rescue) this.radio.say(['tomas-remolc'], true);
      return;
    }
    for (const [id, b] of this.bots) {
      if (b.ship !== s) continue;
      b.back = this.now + 15;
      this.radio.say([`${id}-retira`], true);
    }
  }

  private updateCapsule() {
    const c = this.capsule;
    if (!c) return;
    c.mesh.rotation.y += 0.02;
    if (this.now < c.until) return;
    this.world.scene.remove(c.mesh);
    this.capsule = null;
    if (this.capturada) {
      this.capturada = false;
      this.hud.banner(null);
      this.captura();
      return;
    }
    const m = this.missio;
    const r = this.world.llocs[m?.reaparicio ?? 'far-ferrum-reaparicio']!;
    this.player.revive();
    this.player.place(r.pos, m?.reaparicio ? this.world.llocs[m.inici.mirant]!.pos : this.far.anell.clone().add(new THREE.Vector3(0, 0, -400)));
    this.player.speed = 30;
    this.rescues++;
    this.lastSeen = this.now - 999;
    // Les guardes que la caçaven la perden.
    for (const s of this.ships) {
      if (!(s.brain instanceof HunterBrain)) continue;
      const pt = this.patrulles.get(s);
      if (pt) this.posaPatrulla(s, pt);
      else s.brain = new RetreatBrain(s.pos.clone().sub(r.pos).normalize(), this.now);
    }
    this.hud.banner(null);
    this.camera.position.copy(this.player.pos).add(new THREE.Vector3(0, 6, 30));
  }

  private updateBots() {
    for (const b of this.bots.values()) {
      if (b.back === null || this.now < b.back) continue;
      b.back = null;
      b.ship.revive();
      const p = this.player;
      b.ship.place(p.pos.clone().add(new THREE.Vector3(Math.random() * 60 - 30, 20, 40).applyQuaternion(p.obj.quaternion)), p.pos.clone().addScaledVector(p.forward(), 200));
    }
  }

  /** La Vet fa d'escut: si és a prop, et recarrega l'escut. (I la Cigonya fa el mateix amb qui vola a prop seu.) */
  private vetSupport(dt: number) {
    if (this.classe.capacitats.includes('cura') && this.player.alive)
      for (const b of this.bots.values())
        if (b.ship.alive && b.ship.pos.distanceTo(this.player.pos) < 160) b.ship.shield = Math.min(b.ship.spec.shield, b.ship.shield + 14 * dt);
    const vet = this.bots.get('vet')?.ship, p = this.player;
    if (!vet || !vet.alive || !p.alive || p.shield >= p.spec.shield) return;
    if (vet.pos.distanceTo(p.pos) > 160) return;
    p.shield = Math.min(p.spec.shield, p.shield + 9 * dt);
    if (this.now - this.vetLine > 70 && p.shield < p.spec.shield * 0.4) {
      this.vetLine = this.now;
      this.radio.say(['vet-escut'], true);
    }
  }

  private bump(n: THREE.Vector3, hard: boolean, dmg: number) {
    const p = this.player;
    p.vel.reflect(n).multiplyScalar(0.35);
    p.speed *= 0.35;
    if (p.cruising) this.paraCreuer('Creuer aturat: has xocat');
    this.so.xoc(hard);
    if (hard && this.now - this.lastBump > 0.6) {
      this.lastBump = this.now;
      p.hit(dmg, this.now);
      this.shake = 1;
      this.hud.hurt();
      if (!p.alive) this.die(p);
    }
  }

  private collide() {
    const p = this.player;
    const coupled = [...this.manegues.values()].some((m) => m.enganxada !== null);
    // Les naus que esperen: una càpsula al llarg de la nau. Si s'hi va a poc a poc, no fa mal.
    for (const { ship: s } of this.parked) {
      if (coupled) break;
      const ax = s.forward(), half = s.spec.radius * 0.85, rad = s.spec.radius * 0.47;
      const rel = p.pos.clone().sub(s.pos);
      const c = s.pos.clone().addScaledVector(ax, THREE.MathUtils.clamp(rel.dot(ax), -half * 1.25, half));
      const min = rad + p.spec.radius, d = p.pos.distanceTo(c);
      if (d >= min) continue;
      const n = p.pos.clone().sub(c).normalize();
      p.pos.copy(c).addScaledVector(n, min);
      this.bump(n, p.vel.clone().sub(s.vel).length() > 30, 8);
    }
    for (const r of this.world.roques) {
      const min = r.r + p.spec.radius;
      const d = p.pos.distanceTo(r.pos);
      if (d >= min) continue;
      const n = p.pos.clone().sub(r.pos).normalize();
      p.pos.copy(r.pos).addScaledVector(n, min);
      this.bump(n, true, 12);
    }
    // L'estació i la Draga: a poc a poc (a dins del moll) no fa mal.
    for (const so of this.world.solids) {
      const sp = p.speed;
      const n = so.push(p.pos, p.spec.radius);
      if (n) this.bump(n, sp > 30, Math.min(30, 6 + sp * 0.12));
    }
    for (const pl of this.world.planetes) {
      if (this.atm.estat === 'entrant' && pl.nom === 'Lluna Tèbia') continue;
      const d = p.pos.distanceTo(pl.pos);
      if (d >= pl.r + 20) continue;
      const n = p.pos.clone().sub(pl.pos).normalize();
      p.pos.copy(pl.pos).addScaledVector(n, pl.r + 20);
      this.bump(n, true, 20);
    }
    p.obj.updateMatrixWorld();
  }

  private updateCamera(dt: number) {
    const cam = this.camera, p = this.player;
    if (p.alive) {
      // (les naus grosses, més de lluny)
      const k = Math.max(0.75, p.spec.radius / 3.2) ** 0.85;
      const off = new THREE.Vector3(0, 3.6 * k, 15 * k + (p.boosting ? 3 : 0) + (p.cruising ? 5 : 0)).applyQuaternion(p.obj.quaternion).add(p.pos);
      cam.position.addScaledVector(p.vel, dt);
      cam.position.lerp(off, 1 - Math.exp(-dt * 8));
      cam.quaternion.slerp(p.obj.quaternion, 1 - Math.exp(-dt * 6));
    } else if (this.capsule) {
      const a = this.now * 0.35;
      const c = this.capsule.mesh.position;
      cam.position.lerp(new THREE.Vector3(c.x + Math.sin(a) * 34, c.y + 12, c.z + Math.cos(a) * 34), 1 - Math.exp(-dt * 2));
      cam.lookAt(c);
    }
    if (this.shake > 0.01) {
      cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shake));
      this.shake *= Math.exp(-dt * 6);
    }
    const fov = 68 + (p.boosting ? 12 : 0) + (p.cruising ? 18 : Math.min(1, p.speed / p.spec.maxSpeed) * 4);
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 4));
    cam.updateProjectionMatrix();
  }

  private updateHud() {
    const p = this.player, w = innerWidth, h = innerHeight;
    this.hud.bars(p.shield / p.spec.shield, p.hull / p.spec.hull, p.boostEnergy, p.speed, p.controls.throttle);
    if (this.missio) this.bucMin = Math.min(this.bucMin, p.alive ? p.hull / p.spec.hull : 0);
    this.hud.far(this.far.llum);
    const list: Marker[] = [];
    const punts: Punt[] = [];
    if (this.missio && this.ambXucladores(this.missio)) list.push({ pos: this.far.anell, label: `Far de Ferrum`, cls: 'far' });
    const peces = this.peces ? this.world.peces[this.peces] : undefined;
    if (peces)
      for (const q of peces.queden) {
        list.push({ pos: q, label: 'Peça', cls: 'peca' });
        punts.push({ pos: q, color: '#ffd166', forma: 'peca' });
      }
    for (const [id, o] of this.objectes)
      if (!(this.remolc?.id === id && this.remolc.enganxat)) {
        list.push({ pos: o.obj.position, label: o.nom, cls: 'objecte' });
        punts.push({ pos: o.obj.position, color: '#ffd166' });
      }
    // (els blancs: els de la fase d'ara, i els altres només de prop, que no s'amunteguin)
    const deFase = trobaCond(this.fq, 'destruits')?.destruits;
    for (const b of this.blancs) {
      if (b.fet || (!(deFase && b.def.id.startsWith(deFase)) && b.pos.distanceTo(p.pos) > 300)) continue;
      list.push({ pos: b.pos, label: `${b.def.nom} · ${Math.ceil((100 * b.vida) / b.def.vida)}%`, cls: 'blanc' });
      punts.push({ pos: b.pos, color: '#ff9a5a', label: b.def.nom });
    }
    for (const { ship } of this.parked) punts.push({ pos: ship.pos, color: '#e67a28', forma: 'nau', label: ship.name });
    const desti = this.completedAt === null ? this.destiActual() : null;
    // (si el destí és un blanc, ja hi ha la seva marca: no se n'hi posa una altra al damunt)
    if (desti && !this.blancs.some((b) => b.pos === desti.pos)) {
      list.push({ pos: desti.pos, label: desti.label, cls: 'desti' });
      punts.push({ pos: desti.pos, color: '#ffd166', forma: 'desti' });
    }
    for (const wi of this.mission?.waitingInteractions ?? []) {
      const l = this.world.llocs[wi];
      if (!l || (desti && l.pos.equals(desti.pos))) continue;
      list.push({ pos: l.pos, label: t(`lloc.${wi}`), cls: 'anell' });
      punts.push({ pos: l.pos, color: '#b8fff0', forma: 'desti' });
    }
    for (const s of this.ships) {
      if (!s.alive || s === p || this.parked.some((x) => x.ship === s)) continue;
      if (s.equip === 'junta') {
        list.push({ pos: s.pos, label: s.name, cls: 'ally' });
        punts.push({ pos: s.pos, color: '#b9aeff' });
        continue;
      }
      if (s.brain instanceof RetreatBrain) continue;
      const veient = s.brain instanceof HunterBrain && s.brain.veient;
      const patrulla = s.brain instanceof PatrolBrain;
      list.push({ pos: s.pos, label: s.tapada ? 'Tapada' : s.inhibida > this.now ? 'Sense motors' : s.name, cls: `enemy${s.draining ? ' drain' : ''}${s.passive ? ' passive' : ''}${veient ? ' veu' : ''}${patrulla ? ' patrulla' : ''}` });
      punts.push({
        pos: s.pos,
        color: s.passive ? '#e0a29a' : patrulla ? '#ffe6a0' : '#ff6a5a',
        forma: s.kind === 'guarda' ? 'guarda' : 'nau',
        veu: veient,
        llanterna: patrulla ? s.pos.clone().addScaledVector(s.forward(), 100) : undefined,
      });
    }
    this.hud.markers(list, this.camera, p.pos, w, h);
    if (p.alive) this.hud.crosshair(p.pos.clone().addScaledVector(p.forward(), 300), this.camera, w, h, this.potDisparar && this.classe.canons > 0);
    // El botó tàctil: el fibló (sempre), o els canons (quan et disparen).
    const fb = this.classe.capacitats.includes('fiblo'), tb = $('tfiblo');
    const mostra = fb || (this.classe.canons > 0 && this.potDisparar);
    if (tb.classList.contains('hidden') === mostra) {
      tb.classList.toggle('hidden', !mostra);
      tb.textContent = fb ? 'Fibló' : 'Dispara';
    }
    const m = this.input.mouse;
    const r = Math.min(w, h) * 0.38;
    this.hud.mouseReticle(this.input.mouseSteer && m.active && this.input.device === 'teclat' && p.alive ? w / 2 + m.x * r : null, h / 2 + m.y * r);
    for (const [id, b] of this.bots) $(`crew-${id}`)?.classList.toggle('off', !b.ship.alive);
    $('crew-tu')?.classList.toggle('off', !p.alive);
    if (!this.dibuixa) return;
    this.radar.draw(this.world, p, punts, desti?.pos ?? null);
    const titol = this.missio ? nomMissio(this.missio) : this.viatge ? `De viatge: ${nomMissio(this.viatge)}` : 'Vesper · de viatge';
    const estacions: EstacioMapa[] = PROVA
      ? []
      : Object.entries(ESTACIONS).flatMap(([id, e]) => {
          const l = this.world.llocs[e.lloc];
          return l ? [{ pos: l.pos, label: nomEstacio(id), missions: taulerDe(temporada, id).length }] : [];
        });
    this.mapa.draw(this.world, p, desti, punts.filter((x) => x.label), titol, this.now, estacions);
  }

  // ─── El final d'una missió ─────────────────────────────────────────────────────

  private end() {
    const m = this.missio!;
    if (m.simulador) return this.endSim(m);
    // La nau ha tornat tocada (o l'han destruïda): la Vet l'arregla a l'hangar, i pregunta si hi posa un pedaç.
    if (!PROVA && this.bucMin < 0.75) temporada.pedac = nauActiva(temporada).id;
    this.state = 'fi';
    this.mapa.toggle(false);
    $('hud').classList.add('hidden');
    $('fititle').textContent = t(m.titol);
    const temps = this.now - this.missioT0;
    const mm = Math.floor(temps / 60), ss = Math.floor(temps % 60).toString().padStart(2, '0');
    const rows: [string, string][] = [['Temps', `${mm}:${ss}`]];
    if (m.cadires.some((c) => c.bot === 'tomas')) rows.push(['Rescats d\'en Tomàs', `${this.rescues}`]);
    else if (this.deaths) rows.push(['Càpsules', `${this.deaths}`]);
    if (this.ambXucladores(m)) {
      rows.push(['Llum del far', `${Math.round(this.far.llum)}%`]);
      rows.push(['Xucladores tapades', `${this.tapades}`]);
    }
    if (this.avariades) rows.push(['Guardes avariades', `${this.avariades}`]);
    if (m.fases.some((f) => f.onades?.some((o) => o.actitud === 'patrulla'))) rows.push(['Cops que t\'han vist', `${this.vistes}`]);
    const ruta = m.fases.find((f) => f.anells)?.anells;
    if (ruta) rows.push(['Anells', `${this.world.rutes[ruta]?.passats ?? 0} de ${this.world.rutes[ruta]?.total ?? 0}`]);
    const pg = m.fases.find((f) => f.peces)?.peces;
    if (pg) rows.push(['Peces per a la Vet', `${this.world.peces[pg]?.agafades ?? 0} de ${this.world.peces[pg]?.total ?? 0}`]);
    for (const x of m.mostra ?? []) {
      const v = fill(x.valor);
      if (v) rows.push([x.etiqueta, v]);
    }
    if (this.rewards.credits) rows.push(['Crèdits', `${this.rewards.credits} ₡`]);
    if (this.rewards.merit) rows.push(['Mèrit', `${this.rewards.merit}`]);
    if (this.rewards.modul) rows.push(['Mòdul nou', `${t(`modul.${this.rewards.modul}`)} (a l'inventari: es posa a l'hangar)`]);
    rows.push(['Nau', nomNau(nauActiva(temporada).classe)]);
    let tornada: string | null = null;
    if (!PROVA) {
      // La partida: es guarda ara (si es tanca la pestanya, ja hi és).
      if (!temporada.fetes.includes(m.id)) {
        temporada.fetes.push(m.id);
        temporada.credits += this.rewards.credits ?? 0;
        temporada.merit += this.rewards.merit ?? 0;
        if (this.rewards.modul) temporada.moduls.push(this.rewards.modul);
      }
      temporada.diari.push({ id: m.id, estacio: this.aterrada ? estacioDePlataforma(this.aterrada.id) : null, nau: nauActiva(temporada).classe, temps, quan: Date.now() });
      if (temporada.acceptada === m.id) temporada.acceptada = null;
      if (!esEncarrec(m)) temporada.seguent = m.numero + 1;
      // Les naus que tenia la Kessel tornen (la Junta les ha recuperat): al Moll 7.
      for (const n of temporada.flota.filter((x) => x.on === 'draga')) {
        n.on = 'moll7';
        tornada = laNau(n.classe);
      }
      temporada.pos = [this.player.pos.x, this.player.pos.y, this.player.pos.z];
      saveTemporada();
      rows.push(['A la temporada', `${temporada.credits} ₡ · mèrit ${temporada.merit}`]);
      if (tornada) rows.push(['Recuperada', `${tornada.charAt(0).toUpperCase() + tornada.slice(1)}, al Moll 7`]);
    }
    const fs = $('fistats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    const next = seguentHistoria(temporada);
    const est = this.aterrada && !PROVA ? estacioDePlataforma(this.aterrada.id) : null;
    $('seguent').classList.toggle('hidden', !!PROVA);
    $('tornahi').classList.add('hidden');
    $('fi').querySelector('.sub')!.textContent = 'Missió completada';
    $('seguent').textContent = est ? `A l'hangar ${deEstacio(est)}` : 'Continua el viatge';
    $('finota').textContent = PROVA
      ? 'Era una prova: el que has fet no compta a la temporada.'
      : next
        ? `La història continua amb «${t(next.titol)}», al tauler ${next.estacio ? deEstacio(next.estacio) : ''}. ${est ? 'Hi ha més feina al tauler.' : 'Vola fins a una estació (Tab, el mapa).'}`
        : 'Has fet totes les missions de la història que hi ha, de moment. Als taulers de les estacions hi ha encàrrecs.';
    $('fi').classList.remove('hidden');
  }

  /** El final d'un repte del simulador: el temps, la medalla i el millor; es guarda (si no és una prova). */
  private endSim(m: Missio) {
    this.state = 'fi';
    this.mapa.toggle(false);
    $('hud').classList.add('hidden');
    $('fititle').textContent = t(m.titol);
    $('fi').querySelector('.sub')!.textContent = 'Simulador';
    const temps = this.now - this.missioT0;
    const med = medalla(m, temps);
    const s = m.simulador!;
    const abans = temporada.simulador?.[m.id];
    const rows: [string, string][] = [['Temps', mmss(temps)], ['Medalla', med ? NOM_MEDALLA[med] : 'Cap (encara)']];
    if (this.deaths) rows.push(['Càpsules', `${this.deaths}`]);
    let nota = med === 'or' ? 'Or. Ja vola sola.' : med ? `Per a ${med === 'plata' ? 'l\'or' : 'la plata'}: ${mmss(med === 'plata' ? s.or : s.plata)}.` : `Per al bronze: ${mmss(s.bronze)}.`;
    if (!PROVA) {
      const ordre = ['bronze', 'plata', 'or'];
      const millor = !abans || temps < abans.temps;
      const medMillor = ordre.indexOf(med ?? '') > ordre.indexOf(abans?.medalla ?? '') ? med : (abans?.medalla ?? null);
      (temporada.simulador ??= {})[m.id] = { temps: millor ? temps : abans!.temps, medalla: medMillor };
      if (med === 'or' && abans?.medalla !== 'or' && s.merit) {
        temporada.merit += s.merit;
        rows.push(['Mèrit', `+${s.merit}`]);
      }
      if (abans) rows.push(['El teu millor', `${mmss(Math.min(temps, abans.temps))}${millor ? ' (nou!)' : ''}`]);
      saveTemporada();
    } else nota = `${nota} Era una prova: no es guarda.`;
    const fs = $('fistats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    $('finota').textContent = nota;
    $('seguent').classList.toggle('hidden', !this.sim);
    $('seguent').textContent = 'Torna a l\'hangar';
    $('tornahi').classList.remove('hidden');
    $('fi').classList.remove('hidden');
  }

  private continuaViatge() {
    if (this.sim) return this.surtSimulador();
    $('fi').classList.add('hidden');
    $('hud').classList.remove('hidden');
    this.radio.clear();
    this.iniciaViatge(this.missioAcceptada);
  }
}

// Primer els models de Blender (si no carreguen, el joc fa servir formes simples), després el joc.
void loadModels().then(() => {
  const game = new Game();
  (window as unknown as { __vesper: Game }).__vesper = game;
});
