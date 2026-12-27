/**
 * Vesper · prototip de vol. La temporada «Respira»: missions llegides de JSON (game/missions/), i entre missió i
 * missió es viatja pel sistema (amb el mapa, el radar i el creuer). La Bessona no té armes: es fuig, s'amaga entre les
 * roques, s'atraca (a plataformes, a la mànega de la Cantimplora) i es fa la feina (tapar xucladores, obrir vàlvules).
 * L'Iri i la Vet volen al teu costat; la Vet et recarrega l'escut.
 *
 * Amb `?mission=<id>` es prova una missió sola, sense el viatge.
 */
import { PostProces } from './postproces';
import { boxes, cargoLoad, cargoOf, COMERC, holdOf, loadCargo, returnLent, takeTithe, unloadCargo } from './comerc';
import { buildBerth, setTollsOff } from './fira';
import { addNotoriety, notorietyOf, RUTES, Rutes, titheOf, tollGuards, weeksNow, type Corridor } from './rutes';
import './fonts/lletres.css';
import './style.css';
// Primer de tot: el formulari d'informe ha de veure les tecles abans que el joc (i els errors des del principi).
import { obreInforme, preparaInforme } from './informe';
// (i el compte: si n'hi ha, la partida es mira abans que el joc la llegeixi; també vol les tecles abans)
import { SEASON_KEY, STATE_KEY, accountNow, desa } from './compte';
import { prepareAccount } from './compte-ui';
import { version } from '../package.json';
import * as THREE from 'three';
import { Effects, Weapons } from './combat';
import { ABOARD, ADRIFT, CARRIER, riderOf, isWreck, CLASSES, STATIONS, stationOpen, stationOfPad, shipName, shipClassName, whyNot, shipSpec, licenseSims, newModule } from './flota';
import type { Extras, StationDef } from './flota';
import type { Season } from './partida';
import { Hangar, renderLog } from './hangar';
import { Hud } from './hud';
import type { Marker } from './hud';
import { Input } from './input';
import { Intro, INTRO2, FINAL, FINAL2 } from './intro';
import { Presentation, type Shot } from './presentacio';
import { statsFase, statsJuga, statsMissio } from './estadistiques';
import { burn, burns, capacity, earn, empty, ECONOMY, fillFree, homeTopUp, hoseFill, orbitFill, paintColor, payOf, refillTo, tankOf, tones, waterOf } from './aigua';
import { delivered, JOBS, loseJob, syncJobs, today } from './encarrecs';
import { Hose } from './manega';
import { Train } from './tren';
import { SystemMap, Radar, drawSystemMap } from './mapa';
import type { MapStation, MapPoint, MapFog, MapFind } from './mapa';
import { MissionRunner, findCond } from './mission';
import type { Target, Phase, MissionHost, Mission, Mover, Choice, Slot } from './mission';
import { loadModels, planetTextures, release } from './models';
import { Pilot } from './pilot';
import { gridable, segmentHit } from './camgrid';
import { MISSIONS, storyNumber, DAILY, missionText, MEDAL_NAME, SIMS, CORNERS, toStation, theStation, fromStation, loadSeason, saveSeason, isJob, medal, activeShip, newShip, stationName, missionName, nextStory, boardOf, hasLicense, licenseDone, licenseBlocks, LICENSE_MEDALS, actOf, actName, ROMAN, giftClass, bestTimes } from './partida';
import { Conversations, due } from './converses';
import type { Conversation, State } from './converses';
import type { Medal } from './partida';
import { draft } from './esborranys';
import { mmss } from './hangar';
import { nomHistoria, obreHistoria } from './historia';
import { flight, paintFlight, showControlsFor } from './vol-mode';
import type { FlightMode } from './vol-mode';
import { Atmosphere, TEST_SURFACE } from './atmosfera';
import { So } from './so';
import { RAY_MACHINE_DMG, RayScanner, type RayCand } from './raig';
import { addTexts, applyStaticText, character, has, setStoryOver, keepLang, LANG, LANGS, langName, missionKey, radioLine, radioWho, setLang, t } from './text';
import { CRUISE, CutterBrain, EscortBrain, GuideBrain, HunterBrain, leadPoint, MoverBrain, PatrolBrain, PhaseGuideBrain, RetreatBrain, steer, WatchBrain, SiphonBrain, makeShip, shipModel, showCargo, objectModel, wreckModel, GUARD_CLASSES } from './ships';
import type { BrainCtx, GuardClass, Kind, Ship } from './ships';
import { drawUnseen, onePerShader } from './primer-dibuix';
import { World, fadeNearBeam, glowSprite, spaceEnvironment, sphereSeg, SUN_DIR, Solid } from './world';
import { Cockpit } from './cabina';
import { followed, got as gotNeed, objectiveStep, objectiveTitle, progress, stateOf, worldNeeds } from './objectius';
import type { Step } from './objectius';
import { CornerMark, Find } from './troballes';
import { ALL_DROPS, ALL_WRECKS, CONTROLS, CORNER_SPOTS, DROPS, LIGHTHOUSES, RECORDINGS, SENSE, SENSE_LIGHTHOUSE, SIGHTS, STORMS, SURFACE_FINDS, WRECKS, controlGuards, controlOn, controlPost, reached, shown, stormOn, useState } from './descobertes';
import type { Pad, Surface } from './superficie';
import { Lighthouse } from './fars';
import { Locks, migrateLocks } from './panys';
import { LEVELS, quality } from './quality';
import type { QualityMode } from './quality';
import { solveThreads, threadLines } from './fils';
import { acabaDeSortir, dins, disponible, enSortir, pantallaCompleta, preparaMobil, recuperaTeclat } from './pantalla';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

// Amb ?mission=<id>, només aquella missió (per provar-la).
// Els textos de l'HTML, a l'idioma de la partida (abans que res els faci servir).
applyStaticText();

/** El que pesa cada cosa, sobre la nau buida (1): el dipòsit ple, els contenidors i el remolc (vegeu `flightStep`). */
const MASS = { water: 0.3, cargo: 0.15, tow: 0.5 };
/** El vol lliure gasta menys aigua: no hi ha l'assistència corregint la deriva (vegeu vol-mode.ts). */
const FREE_BURN = 0.85;
/** A mitja missió: de quants metres una estació avisa que entrar-hi l'anul·la (i fins on és «on has d'anar»). */
const CANCEL_AWAY = 600;

/** Les roques que tapen un pas i que una missió obre: [missió, lloc]. Un cop feta, el pas queda obert. */
const OPENED_ROCKS: [string, string][] = [['blocked-pass', 'rovell-plug'], ['miners-lane', 'rovell-slide-a'], ['miners-lane', 'rovell-slide-b']];
/**
 * Les roques que encara no hi són: [missió, lloc]. Fins que no s'ha fet la missió, s'han tret (la temporada 1 no veu les
 * esllavissades que la Kessel deixa a la temporada 2). A les proves d'una missió (?mission=), segons la temporada de la
 * missió.
 */
const LATER_ROCKS: [string, string][] = [['maw', 'rovell-slide-a'], ['maw', 'rovell-slide-b']];
const TEST_ID = new URLSearchParams(location.search).get('mission');
// (i, en desenvolupament, els esborranys del dissenyador: game/drafts, vegeu esborranys.ts)
const TEST = [...MISSIONS, ...DAILY, ...SIMS, ...CORNERS].find((m) => m.id === TEST_ID) ?? draft(TEST_ID);
/** A la prova d'una missió llarga, `?act=2` la comença a l'acte II (com si es reprengués). */
/**
 * Les missions fetes, per a on és la Draga (`World.setStage`). En una prova, les d'història d'abans de la que es prova (o,
 * si és un encàrrec, fins a la que li cal): així «La gola» es prova on és de debò.
 */
function stageDone(): string[] {
  if (!TEST) return season.done;
  const story = (id: string) => MISSIONS.find((x) => x.id === id && !isJob(x));
  const top = isJob(TEST) ? Math.max(0, ...(TEST.requires?.missions ?? []).map((id) => story(id)?.number ?? 0)) : TEST.number - 1;
  return MISSIONS.filter((x) => !isJob(x) && x.number >= 1 && x.number <= top).map((x) => x.id);
}
const TEST_ACT = Math.max(0, Number(new URLSearchParams(location.search).get('act') ?? 1) - 1);

/** Fins on et segueix un control de la Kessel: segons de persecució i metres des d'on t'han trobat. */
const CONTROL_MAX_T = 60;
const CONTROL_MAX_D = 3000;
/** A aquesta distància d'una estació, el seu control fa fora les guardes de la Kessel. */
const CONTROL_STATION_D = 1200;
/** La càpsula: si el lloc de tornada és a més d'això de la feina, et deixa a prop d'on has caigut, tant enrere. */
const CAPSULE_NEAR = 700;
const CAPSULE_BACK = 300;
/** Fins on arriben les guardes a la boca d'un moll de la Confraria (vegeu `keepGuardsOutOfDocks`). */
const DOCK_SAFE_D = 180;
/** Qui parla per ràdio a cada estació (quan fa fora les guardes de la Kessel). */
const STATION_VOICE: Record<string, string> = { moll7: 'moll', rovell: 'control', beacon: 'mar', village: 'berta', fira: 'fira' };
/** Els controls: a quina distància del lloc surten les guardes, quan les has vist (al mapa) i quan se'n tornen a amagar. */
const CONTROL_NEAR = 1300;
/** Els caçadors de recompenses (`updateBounty`): el «lloc» del control, i a quina distància de les estacions no hi van. */
const BOUNTY = 'bounty';
const BOUNTY_FAR = 4000;
/** El tren del Rorqual: a quants metres d'un contenidor una guarda en talla el cable, i quants segons hi ha d'estar. */
const CUT_D = 26;
const CUT_T = 2.5;
const CONTROL_SEEN = 900;
const CONTROL_LEAVE = 1900;
const load = <T>(k: string, def: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(k) ?? 'null') as T | null) ?? def;
  } catch {
    return def;
  }
};
/** El que la jugadora ha triat (l'indicatiu, què s'ha endut, què ha fet amb en Sis...): es guarda al navegador. */
const state: State = load<State>(STATE_KEY, {});
const saveState = () => desa(STATE_KEY, state);
// Abans, l'indicatiu es guardava amb el text català; ara és una clau (el text és a states.json, per idiomes).
const OLD_CALLSIGNS: Record<string, string> = { Bessona: 'twin', Espurna: 'spark', Rovell: 'rust' };
if (typeof state.callsign === 'string' && OLD_CALLSIGNS[state.callsign]) state.callsign = OLD_CALLSIGNS[state.callsign]!;
useState(state);

/** La partida: les missions, la flota, l'inventari (vegeu partida.ts). */
const season = loadSeason();
migrateLocks(season);
/**
 * A les estadístiques, els encàrrecs generats van junts per mena (`g-porta`...): cada un té un id diferent. Els escrits
 * (game/daily), pel nom de la missió.
 */
const statsId = (m: Mission) => (m.daily ? m.daily : m.generated ? `g-${m.generated}` : m.id);
/**
 * Mentre es torna a jugar una missió des del diari: el que la missió pot canviar de la partida (la flota i la bodega, la
 * notorietat), com era abans. És el que es desa, i el que es recupera en sortir.
 */
let kept: Pick<Season, 'fleet' | 'active' | 'notoriety' | 'boarded'> | null = null;
const saveSeasonFlag = () => saveSeason(kept ? { ...season, ...kept } : season);

/** La nau de l'última missió, si aquella missió no la demanava (la que et vas quedar: vegeu `When.flew`). */
function lastFlew(): string | null {
  const e = season.log.at(-1);
  if (!e) return null;
  const m = MISSIONS.find((x) => x.id === e.id);
  return m?.ship.classes?.includes(e.ship) ? null : e.ship;
}

const DEFAULTS: Record<string, string> = { callsign: t('ui.game.defaults.callsign') };
/** Posa els valors de l'estat als textos ({indicatiu}). Null si en falta algun (la línia no es diu). */
function fill(s: string): string | null {
  let missing = false;
  const out = s.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = state[k] ?? DEFAULTS[k];
    if (v === undefined || typeof v === 'boolean') {
      missing = true;
      return '';
    }
    // Un valor triat que té text (game/text/<idioma>/states.json): «tape» → «la cinta bona».
    return has(`states.${k}.${v}`) ? t(`states.${k}.${v}`) : v;
  });
  if (missing) return null;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** Una línia que ja ha sortit per la ràdio: qui la diu (amb el seu color) i què. */
export interface RadioSaid {
  who: string;
  color: string;
  text: string;
}

/**
 * La ràdio: una cua de línies, cadascuna el temps que cal per llegir-la mentre es pilota (sense veu, unes 13 lletres
 * per segon i un marge; amb veu, com a mínim el que dura la veu). Les últimes que han sortit queden a `said`, per
 * tornar-les a llegir a la pausa.
 */
class Radio {
  /** Quantes línies es guarden per tornar-les a llegir. */
  static readonly KEEP = 15;
  /** `at`: quan s'hi ha posat (per treure les que han quedat enrere: `dropStale`). */
  private queue: { id: string; urgent: boolean; key?: boolean; at: number }[] = [];
  private until = 0;
  /** Quan ha començat la línia d'ara, i si és urgent (una urgent no torna a sortir si en talla una altra). */
  private from = 0;
  private urgentNow = false;
  private lastNow = 0;
  current: string | null = null;
  /** Les últimes línies dites, la més vella primer. */
  readonly said: RadioSaid[] = [];
  /** Quan comença una línia (el clic de la ràdio). */
  onLine: (() => void) | null = null;
  private voice: HTMLAudioElement | null = null;
  /** Fins quan es mou l'ona si la línia no té veu gravada. */
  private talkUntil = 0;
  constructor(private readonly hud: Hud) {}
  /**
   * Una línia urgent (un rescat, una alarma) talla la que sona i passa davant. Si la tallada encara no s'havia pogut
   * llegir (no n'havia passat la meitat), torna a sortir sencera després de les urgents.
   * `key`: les línies que diuen què cal fer (`Mission.key`). Si n'hi ha cap, totes les d'ara passen davant dels comentaris
   * que ja s'esperaven (si no, s'hi queden enrere i `dropStale` les treu abans de dir-se: tasca 1224), però no tallen res.
   */
  say(ids: string[], urgent = false, key?: string[]) {
    if (!urgent) {
      const isKey = ids.some((id) => key?.includes(id));
      const lines = ids.map((id) => ({ id, urgent, key: isKey, at: this.lastNow }));
      const i = isKey ? this.queue.findIndex((q) => !q.urgent && !q.key) : -1;
      this.queue.splice(i < 0 ? this.queue.length : i, 0, ...lines);
      return;
    }
    // (una alarma que ja és a la cua, o que és la que sona, no es repeteix)
    const fresh = ids.filter((id) => !(this.urgentNow && id === this.current) && !this.queue.some((q) => q.urgent && q.id === id));
    if (!fresh.length) return;
    const cut = this.current;
    const back = cut !== null && !this.urgentNow && this.lastNow - this.from < (this.until - this.from) / 2;
    if (back) this.said.pop();
    this.queue.unshift(...fresh.map((id) => ({ id, urgent: true, at: this.lastNow })), ...(back ? [{ id: cut, urgent: false, at: this.lastNow }] : []));
    this.until = 0;
  }
  get busy() {
    return this.current !== null || this.queue.length > 0;
  }
  clear() {
    this.queue = [];
    this.until = 0;
  }
  /**
   * Comença una fase nova: les línies que fa estona que esperen a la cua (d'una fase d'abans) ja no són certes, i no
   * es diuen (tasca 1189). Les d'ara mateix (el final de la fase que s'acaba) sí.
   */
  dropStale(waited = Radio.STALE) {
    this.queue = this.queue.filter((q) => this.lastNow - q.at < waited);
  }
  /** Quants segons pot esperar a la cua una línia d'una fase que ja s'ha acabat. */
  static readonly STALE = 6;
  /** Salta la línia que sona: calla la veu, i a la propera actualització ve la següent de la cua. */
  skip() {
    if (this.current === null) return;
    this.voice?.pause();
    this.until = 0;
  }
  update(now: number) {
    this.lastNow = now;
    if (this.current && now < this.until) {
      // (sense veu gravada, l'ona es mou el temps que trigaria a escriure's la línia a l'hangar)
      this.hud.speaking(this.voice ? !this.voice.paused && !this.voice.ended : now < this.talkUntil);
      return;
    }
    let next: { id: string; urgent: boolean; at: number } | undefined, text: string | null = null;
    // (les línies que necessiten un valor que no hi és, p. ex. què t'has endut, no es diuen)
    let line: ReturnType<typeof radioLine> = null;
    while ((next = this.queue.shift()) !== undefined && (text = fill((line = radioLine(next.id))?.text ?? next.id)) === null);
    if (next === undefined || text === null) {
      this.current = null;
      this.urgentNow = false;
      this.hud.radio(null);
      this.hud.speaking(false);
      return;
    }
    const id = next.id;
    const who = character(line?.who ?? radioWho(id));
    const name = who?.name ?? id;
    const color = who?.color ?? '#fff';
    this.current = id;
    this.urgentNow = next.urgent;
    this.from = now;
    this.until = now + Math.max(3, 1 + text.length * 0.075);
    this.hud.radio(name, color, text);
    this.said.push({ who: name, color, text });
    if (this.said.length > Radio.KEEP) this.said.shift();
    this.talkUntil = now + text.length / 55;
    this.hud.speaking(!matchMedia('(prefers-reduced-motion: reduce)').matches);
    // La veu gravada, si n'hi ha en aquest idioma (game/audio/<idioma>/radio/<id>.mp3).
    this.voice?.pause();
    this.voice = null;
    if (line?.audio) {
      this.voice = new Audio(line.audio);
      this.voice.addEventListener('loadedmetadata', () => {
        if (this.current === id && this.voice) this.until = Math.max(this.until, now + this.voice.duration + 0.4);
      });
      void this.voice.play().catch(() => {});
    }
    this.onLine?.();
  }
}

interface Bot {
  ship: Ship;
  role: string;
  back: number | null;
}

/** Un objecte de la missió a l'espai (en Sis). */
interface LiveObject {
  obj: THREE.Group;
  name: string;
  phrase: string;
}

/** Una guarda de patrulla: on patrulla (per tornar-hi quan et perd). */
interface PatrolGroup {
  centre: THREE.Vector3;
  radius: number;
  alt: number;
  k: number;
}

const BOTS = ['iri', 'vet', 'juana', 'bru'];
/** Les que fan d'ajudant (`helper`) i aturen les guardes amb una picada: l'Iri i, a la temporada 2, la Bru. */
const HELPERS = ['iri', 'bru'];
/** Una nau avariada al món (tasca 1113): vegeu `stepWrecks`. */
interface WreckObj {
  id: string;
  ship: string;
  obj: THREE.Group;
  home: THREE.Vector3;
  homeQ: THREE.Quaternion;
  sup: Surface | null;
}
/** On vola cada bot, respecte de la jugadora (x a la dreta, z endavant és negatiu). */
const BOT_SLOTS: Record<string, THREE.Vector3> = {
  iri: new THREE.Vector3(28, 3, -10),
  vet: new THREE.Vector3(-28, 3, -10),
  juana: new THREE.Vector3(0, 8, -45),
  bru: new THREE.Vector3(-45, 6, -25),
};
/** Quants segons apaga els motors d'una guarda el fibló de la Vespa. */
const STING_S = 10;
/** A quina distància d'una xucladora se li pot tapar la boca. */
const CAP_REACH = 34;
/** Quants segons cal apuntar una xucladora (amb el clic o E premut) per tapar-la, i com de dreta (el cosinus de l'angle). */
const CAP_AIM_S = 2;
const CAP_AIM_DOT = 0.9;
/** Quant s'esperen, com a màxim, els models que falten en començar una partida nova. */
const REST_MAX_MS = 45_000;
/** Quants segons apaga els motors d'una guarda la picada de l'Iri, i cada quant en pot fer una. */
const IRI_STING_S = 7;
const IRI_STING_EVERY = 5;
/** El raig de la Vet, quan t'escorta: quants segons congela una guarda, cada quant, i fins a quina distància de tu. */
const VET_RAY_S = 8;
const VET_RAY_EVERY = 9;
const VET_RAY_RANGE = 450;
/** Les guardes que et persegueixen mentre fuges ho deixen al cap d'aquests segons; menys per cada cop que t'han destruït. */
const CHASE_S = 75;
const CHASE_LESS = 15;
const CHASE_MIN = 30;
/** Fins on fixa el raig paralitzant. */
const RAY_RANGE = 700;

const ROLES: Record<string, string> = Object.fromEntries(['pilot', 'decoy', 'shield', 'tow', 'guide', 'helper', 'measure'].map((r) => [r, t(`ui.game.roles.${r}`)]));
/** Les línies de quan es tapa una xucladora (es van alternant). */
const CAP = ['vet-cap-1', 'iri-cap-2', 'vet-cap-3', 'iri-cap-4'];
/** Els planetes on no es pot baixar, i qui diu per què (per ràdio, el primer cop que t'hi acostes). */
const NO_LANDING: Record<string, string> = { helix: 'iri-no-land-helix', gris: 'vet-no-land-gris', ferrum: 'iri-no-land-ferrum', terra2: 'vet-no-land-terra2' };
/** La primera missió de la temporada 2: en enlairar-te per fer-la, surt la intro de la temporada. */
const SEASON2_FIRST = 'house';

/** Els que a la temporada 2 sí que tenen on baixar. */
const LANDS_LATER = ['ferrum', 'terra2'];

const CONTROLS_HTML = t('ui.game.controls');

class Game {
  readonly renderer: THREE.WebGLRenderer;
  /** El que pinta el vol: el renderer, amb el postprocés si la qualitat és alta (postproces.ts). */
  readonly post: PostProces;
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.5, 80000);
  readonly world = new World();
  readonly hud = new Hud();
  readonly radio = new Radio(this.hud);
  readonly so = new So();
  readonly weapons: Weapons;
  readonly effects: Effects;
  readonly input: Input;
  readonly map = new SystemMap();
  readonly radar = new Radar();
  /** Els corredors de la Kessel, la Boira i la Cua (temporada 2: vegeu rutes.ts). */
  readonly rutes = new Rutes();
  readonly player: Ship;
  readonly ships: Ship[] = [];
  readonly bots = new Map<string, Bot>();
  state: 'menu' | 'intro' | 'presentation' | 'game' | 'pause' | 'choice' | 'end' | 'hangar' = 'menu';
  readonly gameState = state;
  readonly season = season;
  /** La ràdio de l'estació, a l'hangar. */
  readonly converses: Conversations;
  /**
   * Un repte del simulador en marxa: on tornes en acabar (l'estació i la plataforma), i amb quina classe de nau (si no
   * és la que pilotes, de sèrie: les proves fetes amb plata compten per a la seva llicència).
   */
  /** Al simulador: una prova, o (`replay`) una missió de la història feta, tornada a jugar des del diari. */
  sim: { station: string; pad: string; cls: string; replay?: boolean } | null = null;
  /** Quan ha començat el tros de simulador que encara no s'ha comptat per a la llicència. */
  /** El buc més baix de la missió (0–1): si la nau torna tocada, la Vet l'arregla (i pregunta pel pedaç). */
  private minHull = 1;
  /** La missió en marxa (null mentre es viatja). */
  missionDef: Mission | null = null;
  mission: MissionRunner | null = null;
  /** Mentre es viatja: la missió que ve (on cal anar). */
  trip: Mission | null = null;
  /** La missió de qui són les naus aparcades i els objectes que hi ha al món ara. */
  private scene: Mission | null = null;
  private route: string | null = null;
  private pieces: string | null = null;
  /** Les naus de la Confraria que esperen (la Cantimplora): s'hi xoca, i porten la mànega. */
  private readonly parked: { ship: Ship; name: string; orbit?: { centre: THREE.Vector3; radius: number; v: number; a: number } }[] = [];
  readonly hoses = new Map<string, Hose>();
  readonly objects = new Map<string, LiveObject>();
  /** L'objecte que la jugadora remolca, i si el du enganxat. */
  tow: { id: string; attached: boolean } | null = null;
  private readonly cable: THREE.Line;
  private choiceSel = 0;
  private choiceNext = 0;
  private pendingChoice: { tr: Choice; done: (i: number) => void } | null = null;
  private choiceEnd: ((i: number) => void) | null = null;
  private readonly patrols = new Map<Ship, PatrolGroup>();
  /** Les vàlvules obertes: hi surt l'aire. */
  private readonly plumes: { pos: THREE.Vector3; dir: THREE.Vector3 }[] = [];
  now = 0;
  private missionT0 = 0;
  deaths = 0;
  rescues = 0;
  views = 0;
  capped = 0;
  /** L'últim cop que una guarda ha vist la jugadora (o que ha començat la fase: per comptar quanta estona fa que s'amaga). */
  private lastSeen = -999;
  /** El llum de la nau (el llum de mà de la Vet, a l'hangar de la Draga): segueix la jugadora i mira endavant. */
  private lamp: THREE.SpotLight | null = null;
  /** El feix del llum (un con transparent, perquè es vegi d'on surt la llum). */
  private lampBeam: THREE.Mesh | null = null;
  /** La patrulla que fa veure que no t'ha vist (`Mission.blindEye`): si ja ha passat, i fins quan no mira cada una. */
  private blindUsed = false;
  private readonly blind = new Map<Ship, number>();
  /** Les naus que fan una ruta soles (`Phase.movers`), i les que alguna patrulla ha vist. */
  private readonly movers = new Map<string, { ship: Ship; brain: MoverBrain; route: string; team: string; watch?: number; back?: { next: number; until: number } }>();
  private readonly moversSpotted = new Set<string>();
  private moverLook = 0;
  /** L'escàner (`Phase.scan`): la distància d'abans, per dir si t'hi acostes o te n'allunyes. */
  private scanLast = { id: '', d: 0, t: 0, trend: 0 };
  /** L'últim cop que una guarda l'ha vista de debò. */
  private viewAgo = -999;
  private lastAlarm = -999;
  /** Quantes alarmes han sonat (per variar el que diu la Kessel). */
  private alarms = 0;
  completedAt: number | null = null;
  rewards: { merit?: number; module?: string; waterPerCar?: number } = {};
  /** El lloc d'on cal sortir abans de tornar-hi (t'hi han enxampat: vegeu `onFail.leave`). */
  private leavePlace: string | null = null;
  /** Quan s'ha dit l'últim cop on amagar-se (perquè la Vet no ho repeteixi a cada alarma). */
  private hideLineAt = -Infinity;
  private capsule: { mesh: THREE.Group; until: number } | null = null;
  private shake = 0;
  private lastBump = 0;
  /** La missió per a la qual l'estació t'acaba de deixar una nau (per triar la crida: vegeu `Mission.callOwn`). */
  private lentFor: string | null = null;
  /** Dins el raig d'aproximació d'una plataforma (la fase demana aterrar-hi i hi ets a prop). */
  private approach = false;
  /** La velocitat màxima que deixa el raig (Infinity si no n'hi ha). */
  private approachHeading = Infinity;
  /**
   * Aterrada en una plataforma: s'hi posa a poc a poc i s'hi queda fins que es torna a donar gas. Si la plataforma és
   * d'una estació i no hi ha cap missió en marxa, s'obre l'hangar (`hangar`: ja s'ha obert un cop).
   */
  private landed: { id: string; t: number; gas0: number | null; hangar?: boolean; cancel?: boolean } | null = null;
  readonly hangar: Hangar;
  /** Els panys del món lliure (vegeu panys.ts). */
  readonly locks: Locks;
  /** L'entrada a l'atmosfera de la Lluna Tèbia, i la superfície (prototip). */
  readonly atm: Atmosphere;
  /** El que sap fer la nau que pilotes (sigil, remolc, bodega). */
  private extras: Extras = { stealth: 0, tow: 0, hold: 1, scan: 0, hide: 0 };
  /** Un control de la Kessel: guardes que t'aturen quan viatges (si et destrueixen, et capturen la nau). */
  private control: { run: number; t0: number; centre: THREE.Vector3; post: string; alarmed: boolean } | null = null;
  /** El lloc d'un control del qual t'acabes d'escapar: no hi torna a sortir fins que te n'allunyes. */
  private quietPost: string | null = null;
  /** Quan surten els caçadors de recompenses següents (temporada 2: vegeu `updateBounty`). */
  private bountyNext = 0;
  private captured = false;
  /** Les guardes que has deixat sense motors amb el fibló, a la fase d'ara. */
  private stunned = 0;
  /** L'últim cop que una guarda t'ha disparat: no disparem mai primer, però durant uns segons et pots defensar. */
  private attacked = -999;
  private shotWarning = 0;
  /** Les guardes avariades (pels teus trets): se'n van fumejant. */
  brokenDown = 0;
  /**
   * Els blancs de la missió (les coses de la Kessel que es poden destruir): els que posa el joc (`obj`), o peces d'un
   * model del món (`World.blancsModel`). `fum`: quan surt la pròxima fumerada (un cop destruït).
   */
  private targets: { def: Target; pos: THREE.Vector3; base: THREE.Vector3; hp: number; obj: THREE.Object3D | null; done: boolean; nextSmoke: number }[] = [];
  private readonly beam: THREE.Mesh;
  /** L'alçada del raig de cada plataforma: s'atura al sostre (al moll de l'estació, a l'hangar de la Draga). */
  private readonly beamHigh = new Map<string, number>();
  private vetLine = 0;
  /** La Vet ja ha dit que a les xucladores no s'hi dispara (un cop per missió). */
  private siphonShotLine = false;
  /** La xucladora que estàs tapant, i quant hi falta (0–1). */
  private capping: { ship: Ship; k: number } | null = null;
  /** Les guardes que has congelat amb el raig (a la missió). */
  frozenCount = 0;
  /** El temps del pas d'ara (per a les coses que es fan fora del bucle principal). */
  private dtFrame = 1 / 60;
  /**
   * El raig paralitzant (el que abans eren els canons, quan no és una missió amb armes): mentre mantens el clic, una
   * línia escombra la pantalla per l'eix X i, quan troba una guarda, una altra per l'eix Y; quan totes dues hi són, la
   * guarda queda fixada, i en deixar anar el clic el raig la congela uns segons (no la destrueix).
   */
  private readonly ray = new RayScanner();
  /** Els blancs que el raig podia fixar al pas d'ara (per dibuixar l'escàner). */
  private rayCandsNow: RayCand[] = [];
  /** Les guardes congelades pel raig: fins quan (per al gebre). */
  private frozen = new Map<Ship, number>();
  /** La Vet t'està recarregant l'escut (ara mateix): es veu a la tripulació. */
  private vetCharging = false;
  /** Quan pot tornar a picar l'Iri, i quan va dir l'última picada per ràdio. */
  private iriStingAt = 0;
  private iriLine = -999;
  /** El raig de la Vet (`vetRay`): quan el pot tornar a fer servir, i quan ho ha dit per ràdio. */
  private vetRayAt = 0;
  private vetRayLine = -999;
  private readonly vetBeam = new RayScanner();
  private last = performance.now();
  private menuT = 0;
  private draw = true;
  /** Les textures que encara s'han de pujar a la GPU, i si ja s'han compilat els shaders del món (vegeu `warmUp`). */
  private warmTex: THREE.Texture[] = [];
  private warmState: 'menu' | null = null;
  /** Les peces que s'han de dibuixar un cop al menú, una per shader. */
  private warmDraw: THREE.Object3D[] = [];
  private cruiseWarning: { text: string; until: number } | null = null;
  private lastThrottle = 0.6;

  constructor() {
    const canvas = $('c') as HTMLCanvasElement;
    // La qualitat gràfica (quality.ts): l'antialiàsing és el de quan s'obre el joc; la resolució canvia en marxa.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.startSpec.antialias, powerPreference: 'high-performance' });
    quality.firstGuess(this.renderer);
    // (sense els missatges d'error dels shaders, que en llegir-los fan esperar la GPU: només en desenvolupament)
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.world.scene.environment = spaceEnvironment(this.renderer);
    this.world.scene.environmentIntensity = 0.6;
    // (els llocs que ja s'han obert, ara que es carrega, i no quan es comença a volar)
    this.world.openPlaces(TEST ? null : season.done);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality.spec.pixelRatio));
    this.post = new PostProces(this.renderer);
    this.post.enabled = quality.spec.post;
    this.post.sun = { scene: this.world.scene, dir: SUN_DIR };
    quality.onChange = () => {
      this.post.enabled = quality.spec.post;
      if (!quality.spec.post) this.post.free();
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality.spec.pixelRatio));
      this.resize();
      this.paintQuality();
    };
    this.weapons = new Weapons(this.world.scene);
    this.effects = new Effects(this.world.scene, (pos, size) => this.post.shock(pos, size));
    this.input = new Input($('game'), { base: $('tbase'), knob: $('tknob'), boost: $('tboost'), act: $('tact'), cruise: $('tcruise'), map: $('tmap'), sting: $('tsting'), strafe: $('tstrafe'), strafeKnob: $('tsknob'), view: $('tview'), roll: $('troll'), rollKnob: $('trknob'), gas: $('tgas'), gasFill: $('tgasfill') });

    this.world.scene.add(this.rutes.group);
    for (const lh of this.lighthouses) {
      this.world.scene.add(lh.group);
      if (season.lit?.includes(lh.def.id)) lh.lightNow();
    }
    this.putLighthouses();
    this.player = makeShip(t('ui.game.you'), 'player', 'junta', 1);
    this.addShip(this.player);
    this.equipShip();
    this.placeMothership();
    const game = this;
    this.atm = new Atmosphere({
      player: this.player,
      world: this.world,
      camera: this.camera,
      hud: this.hud,
      so: this.so,
      input: this.input,
      shock: (pos, size) => this.post.shock(pos, size),
      get free() {
        return (!game.missionDef && !TEST) || game.missionDef?.surface?.planet === game.atm.planet;
      },
      get inMission() {
        return !!game.missionDef;
      },
      get tripPlace() {
        return !game.mission && game.trip ? t(`places.${game.meet(game.trip)}`) : null;
      },
      // Si plou a la Tèbia: el que digui la missió; si no, com es veu des de l'espai (vegeu `rainState`): sec fins que
      // cau la torre de la Kessel o s'atura la Draga (amb les vàlvules plou poc, i la Draga se'n va cap a la Tèbia i se la
      // torna a beure fins a «La gola»). (null: el de l'adreça, per provar)
      arrival: () => game.missionDef?.surface?.arrive ?? null,
      weather: () => {
        const s = game.missionDef?.surface;
        if (s) return s.weather === 'wet';
        if (TEST_SURFACE) return null;
        return season.done.includes('maw') || season.done.includes('kessel-tower') || state['kesselTower'] === 'down';
      },
      // (remolcar una nau avariada també pesa: tasca 1113)
      load: () => (game.mission?.current?.load ?? (game.towedWreck ? 1.6 : 1)) * cargoLoad(activeShip(season)),
      missionPrompt: () => game.surfacePrompt(),
      armed: () => !!game.missionDef?.weapons && game.cls.cannons > 0,
      padShown: (q) => game.surfacePadShown(q),
      towerFallen: () => state['kesselTower'] === 'down',
      get how() {
        return game.offer('enter');
      },
      follow: (dt) => this.updateCamera(dt),
      shakeIt: (k) => (this.shake = Math.min(1.2, Math.max(this.shake, k))),
      closed: (tried) => game.locks.surface(game.atm.planet, tried),
      stopCruise: (reason) => this.stopCruise(reason ?? null),
      radio: (now) => this.radio.update(now),
      restore: () => this.restoreObjective(),
      landedPad: (seconds, active) => this.surfacePad(seconds, active),
      surfaceFinds: (sup, dt, active) => this.surfaceFinds(sup, dt, active),
      surfaceMap: (sup, marks) =>
        this.map.drawSurface({
          image: sup.mapImage(),
          half: sup.half,
          title: t('ui.world.map.surfaceTitle', { planet: t(`planets.${sup.planet}`) }),
          legend: t('ui.world.map.surfaceLegend'),
          player: this.player,
          pads: sup.pads.filter((q) => this.surfacePadShown(q)).map((q) => ({ pos: q.pos, label: t(`ui.world.surface.pads.${q.id}`), here: sup.landedPad === q.id })),
          marks,
        }),
      compile: (scene) => this.renderer.compileAsync(scene, this.camera),
    });
    this.locks = new Locks(
      {
        player: this.player,
        place: (id) => this.world.places[id],
        planet: (id) => this.world.planets.find((x) => x.id === id)?.pos,
        free: () => !this.trip && this.flyingFree(),
        trip: () => (this.trip && this.flyingFree() ? this.trip : null),
        say: (lines, urgent) => this.radio.say(lines, urgent),
        busy: () => this.radio.busy,
        banner: (text, seconds) => {
          this.hud.banner(text);
          this.bannerFins = this.now + seconds;
        },
        capture: () => this.capture(),
        stopCruise: (reason) => this.stopCruise(reason),
        shake: (k) => (this.shake = Math.min(1.2, Math.max(this.shake, k))),
        save: () => saveSeasonFlag(),
      },
      () => season,
    );
    this.hangar = new Hangar(season, {
      equip: () => this.equipShip(),
      accept: (m, lent) => {
        this.lentFor = lent ? m.id : null;
        this.startTrip(m);
        this.hud.banner(null);
      },
      lend: () => this.startTrip(null),
      save: saveSeasonFlag,
      leave: () => this.closeHangar(),
      talk: () => this.stationTalk(this.hangar.stationId()),
      simulate: (m, cls) => this.simulate(m, cls),
      replay: (m) => this.simulate(m, activeShip(season).cls, true),
      drawMap: (cv, time) =>
        drawSystemMap(cv, {
          world: this.world,
          player: null,
          destination: this.currentDestination(),
          zone: this.objectiveZone(),
          points: this.mapFleetPoints(),
          title: t('ui.hangar.map.title'),
          legend: t('ui.hangar.map.legend'),
          time,
          stations: this.mapStations(season.station),
          marks: this.mapMarks(),
          ...this.mapFinds(),
        }),
      dryMoon: () => this.atm.dry,
      place: (id) => this.world.places[id]?.pos,
    });
    this.converses = new Conversations({
      state,
      save: saveState,
      fill,
      does: (action) => {
        // (temporada 2: una nau que et deixen, p. ex. la Cantimplora; et queda a l'estació de la conversa)
        if (action.startsWith('ship:')) {
          const cls = action.slice(5);
          if (!season.fleet.some((x) => x.cls === cls)) newShip(season, cls, this.hangar.stationId());
          saveSeasonFlag();
          this.hangar.refresh();
          return;
        }
        if (action !== 'patch') return;
        const n = season.fleet.find((x) => x.id === season.patch);
        if (n) (n.patches ??= []).push(Math.floor(Math.random() * 2 ** 31));
        this.equipShip();
        saveSeasonFlag();
        this.hangar.refresh();
      },
      view: (c) => this.conversationView(c),
      end: () => this.hangar.refresh(),
    });
    this.hangar.converses = this.converses;
    const r = this.world.places['ferrum-beacon-respawn']!;
    this.player.place(r.pos, this.world.places['ferrum-beacon']!.pos);

    this.cable = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
      new THREE.LineBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.8 }),
    );
    this.cable.visible = false;
    this.cable.frustumCulled = false;
    this.world.scene.add(this.cable);

    // El raig d'aproximació: una columna de llum que puja de la plataforma on cal aterrar.
    const beamGeo = new THREE.CylinderGeometry(8.5, 8.5, 1, 20, 1, true);
    beamGeo.translate(0, 0.5, 0);
    this.beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.beam.scale.y = 90;
    this.beam.visible = false;
    fadeNearBeam(this.beam, beamGeo.parameters.radiusTop);
    this.world.scene.add(this.beam);

    // Els encàrrecs generats (encarrecs.ts): abans dels menús, que hi poden trobar l'acceptat.
    syncJobs(season, this.world.places);
    this.buildMenus();
    this.radio.onLine = () => this.so.radio();
    // El so només pot començar després d'un gest; N l'apaga i l'encén.
    const wake = () => this.so.wake();
    addEventListener('pointerdown', wake, true);
    addEventListener('keydown', (e) => {
      wake();
      if (e.code !== 'KeyN' || e.repeat) return;
      this.hud.banner(this.so.toggleMute() ? t('ui.game.sound.off') : t('ui.game.sound.on'));
      this.bannerFins = this.now + 1.4;
    }, true);
    addEventListener('resize', () => this.resize());
    // (en girar el mòbil, alguns navegadors donen la mida nova una mica més tard)
    addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
    visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
    this.warmTex = planetTextures();
    requestAnimationFrame(() => this.frame());
  }

  /**
   * Prepara la GPU al menú perquè després el vol no s'encalli (al mòbil, sobretot): les textures dels planetes es
   * pugen d'una en una (si no, es pugen el primer cop que es veuen, fins a mig segon cadascuna, i sovint unes quantes
   * alhora; si se surt del menú abans d'hora, les que falten es pugen a la pausa o amb l'hangar obert), i es compilen
   * en paral·lel els shaders de tot el món, també del que no es veu des del menú (si no, es compilen quan surt el que
   * els fa servir). Volant no: compilar-ho tot de cop encallaria més que anar-ho fent.
   * Un cop compilats, al menú se'n dibuixa un per fotograma (vegeu primer-dibuix.ts).
   */
  private warmUp() {
    if (this.warmTex.length && (this.state === 'menu' || this.state === 'pause' || this.hangar.isOpen)) this.renderer.initTexture(this.warmTex.shift()!);
    if (this.state !== 'menu' || this.warmState === 'menu') return;
    this.warmState = 'menu';
    // (amb tots els models: si encara es carreguen, ho fa `completeWorld`)
    if (!this.rest) this.makeFound();
    void this.renderer
      .compileAsync(this.world.scene, this.camera)
      .then(() => (this.warmDraw = onePerShader(this.renderer, this.world.scene)))
      .catch(() => {});
  }

  /** Els fars del món lliure, al món (les roques on xocar-hi, la plataforma). */
  private putLighthouses() {
    for (const lh of this.lighthouses) {
      this.world.rocks.push(lh.collider);
      this.world.pads[lh.padId] = lh.pad;
      this.world.places[lh.padId] = { pos: lh.pad.pos, radius: 6 };
    }
  }

  /**
   * En una partida nova, els models que no surten al menú es carreguen amb el menú ja obert (tasca 1094): `rest` és
   * quan hi seran tots. Null: ja hi són, i el món és sencer.
   */
  private rest: Promise<void> | null = null;

  loadingRest(rest: Promise<void>) {
    this.rest = rest;
    // (durant la intro, no: refer el món l'aturaria un moment; es fa en acabar-la, a `start`)
    void rest.then(() => this.state === 'menu' && this.completeWorld());
  }

  private completeWorld() {
    if (!this.rest) return;
    this.rest = null;
    this.world.complete();
    this.makeFound();
    this.warmTex = planetTextures();
    this.warmState = null;
    this.putLighthouses();
    this.equipShip();
    syncJobs(season, this.world.places);
  }

  /** La jugadora pilota la nau activa de la flota (el model, les xifres amb els mòduls i el que sap fer). */
  equipShip() {
    const act = activeShip(season);
    // Al simulador, amb una altra classe: de sèrie (sense mòduls ni pedaços).
    const n = this.sim && this.sim.cls !== act.cls ? { cls: this.sim.cls, modules: [] as string[], patches: undefined, paint: undefined } : act;
    const c = CLASSES[n.cls]!;
    const { spec, extras } = shipSpec(n.cls, n.modules, 'cars' in n ? n.cars : undefined);
    const model = shipModel(c.model, c.scale, c.flame, n.modules, n.patches, n.paint ? paintColor(n) : undefined, c.paintMat);
    // (la nau petita que va a bord de la Cantimplora, al damunt, amb els motors apagats)
    const rider = n === act ? riderOf(season.fleet) : null;
    if (rider) {
      const rc = CLASSES[rider.cls]!;
      const rm = shipModel(rc.model, rc.scale, rc.flame, rider.modules, rider.patches, rider.paint ? paintColor(rider) : undefined, rc.paintMat);
      for (const e of rm.engines) e.visible = false;
      rm.group.position.set(...Game.DECK);
      model.group.add(rm.group);
    }
    this.player.equipModules(model, spec);
    this.cargoShown = null;
    // El tren de contenidors (el Rorqual): es fa de nou amb la nau (i amb els contenidors que porta).
    this.newTrain(c.train && n === act ? (act.cars ?? c.train.cars) : 0);
    this.player.stealth = extras.stealth;
    this.extras = extras;
    $('tsting').classList.toggle('hidden', !c.abilities.includes('sting'));
  }

  private get cls() {
    return CLASSES[this.sim?.cls ?? activeShip(season).cls]!;
  }

  /** Apunta a la llicència de la nau del simulador una prova feta amb plata o or. Torna si l'acaba de tenir. */
  private passSim(id: string, med: Medal | null): boolean {
    if (!this.sim || TEST || !LICENSE_MEDALS.includes(med)) return false;
    const cls = this.sim.cls, before = hasLicense(season, cls);
    const fetes = ((season.simPassed ??= {})[cls] ??= []);
    if (!fetes.includes(id)) fetes.push(id);
    return !before && hasLicense(season, cls);
  }

  // ─── L'hangar ──────────────────────────────────────────────────────────────────

  /** Obre l'hangar d'una estació (aterrada a la plataforma, o amarrada a fora amb una nau gran). */
  private openHangar(station: string, warning: string | null = null) {
    this.state = 'hangar';
    this.map.toggle(false);
    this.so.continuous(null);
    $('hud').classList.add('hidden');
    season.station = station;
    // (la nau de bord baixa a l'estació: a l'hangar és una nau més d'aquí; en enlairar-te, hi torna a pujar)
    const rider = riderOf(season.fleet);
    if (rider) {
      rider.at = station;
      this.equipShip();
    }
    this.hangar.topUp = homeTopUp(season, activeShip(season), station);
    syncJobs(season, this.world.places);
    // (a la superfície, la posició no és de l'espai: es queda la d'abans)
    if (!STATIONS[station]?.surface) season.pos = [this.player.pos.x, this.player.pos.y, this.player.pos.z];
    this.padHangar = true;
    saveSeasonFlag();
    this.hangar.openUp(station, this.acceptedMission && !warning ? 'ships' : 'board', warning);
    this.stationTalk(station);
  }

  private stationTalk(station: string) {
    // La ràdio de l'estació: les converses que toquen ara. (el pedaç, no per a una nau que t'ha pres la Kessel: es
    // queda pendent per quan la recuperis, tasca 1104)
    const n = season.fleet.find((x) => x.id === season.patch && x.at !== 'draga');
    this.converses.vars = { ship: n ? shipName(n.cls) : t('ui.game.defaultShip') };
    this.converses.begin(
      due({
        station,
        new: !season.done.length,
        done: season.done,
        captured: !!season.captured,
        module: season.modules.length > 0,
        patch: !!n,
        license: licenseBlocks(season, station),
        flew: lastFlew(),
        owns: season.fleet.filter((x) => x.at !== 'draga').map((x) => x.cls),
        state,
        views: season.converses ?? [],
      }),
    );
    this.hangar.refresh();
  }

  /** Una conversa de l'hangar s'ha acabat: no torna a sortir (i, si era la del pedaç o la captura, ja s'ha dit). */
  private conversationView(c: Conversation) {
    if (!c.repeat) (season.converses ??= []).push(c.id);
    if (c.when?.patch) season.patch = null;
    if (c.when?.captured) season.captured = null;
    saveSeasonFlag();
  }

  /** Un repte del simulador, des de l'hangar: hi vas directament, i en acabar tornes a la plataforma. */
  /**
   * Amb `replay`, una missió de la història ja feta, des del diari: amb la nau d'ara, sense gastar ni cobrar res, i sense
   * tocar la partida; només es guarda el temps (`Season.replays`).
   */
  private simulate(m: Mission, cls: string, replay = false) {
    const est = season.station ?? 'moll7';
    this.sim = { station: est, pad: this.landed?.id ?? STATIONS[est]!.pads[0]!, cls, replay };
    this.stateBefore = replay ? { ...state } : null;
    kept = replay ? structuredClone({ fleet: season.fleet, active: season.active, notoriety: season.notoriety, boarded: season.boarded }) : null;
    document.body.classList.toggle('replay', replay);
    this.equipShip();
    this.hangar.close();
    this.landed = null;
    this.exit = null;
    this.map.toggle(false);
    this.radio.clear();
    this.state = 'game';
    this.input.reset();
    this.fly(m, true);
  }

  /** L'estat de la història d'abans de tornar a jugar una missió (es recupera en sortir del simulador). */
  private stateBefore: State | null = null;

  /** Surt del simulador: a la plataforma de l'estació, i a l'hangar. */
  private leaveSimulator() {
    const s = this.sim;
    if (!s) return;
    if (this.state === 'pause') this.so.pause(false);
    this.sim = null;
    document.body.classList.remove('replay');
    // (el que la missió tornada a jugar hagi canviat de l'estat de la història, es desfà)
    if (this.stateBefore) {
      for (const k of Object.keys(state)) delete state[k];
      Object.assign(state, this.stateBefore);
      this.stateBefore = null;
    }
    if (kept) {
      Object.assign(season, kept);
      kept = null;
    }
    this.equipShip();
    // (si la prova s'ha acabat perquè t'han deixat fora de combat, la nau torna a l'hangar sencera)
    this.player.revive();
    $('end').classList.add('hidden');
    $('pause').classList.add('hidden');
    $('exitsim').classList.add('hidden');
    this.radio.clear();
    this.startTrip(this.acceptedMission);
    this.landAt(s.pad);
    this.openHangar(s.station);
    // (a la pestanya del simulador, amb la mateixa nau: per a una llicència en calen unes quantes seguides; si tornaves a
    // jugar una missió de la història, al diari, d'on havies sortit)
    if (s.replay) this.hangar.toLog();
    else this.hangar.toSimulator(s.cls);
  }

  /** Posa la nau aterrada a una plataforma (sense animació). */
  private landAt(pad: string) {
    const p = this.player, pl = this.world.pads[pad];
    if (!pl) return;
    p.place(pl.pos.clone().addScaledVector(pl.up, 0.6), pl.pos.clone().add(new THREE.Vector3(1, 0, 0)));
    p.speed = 0;
    p.vel.set(0, 0, 0);
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 12, 40));
    this.landed = { id: pad, t: 1.5, gas0: null, hangar: true };
  }

  /** Tanca l'hangar i s'enlaira (la nau puja de la plataforma). */
  closeHangar() {
    if (this.converses.blocking) return;
    this.hangar.close();
    $('hud').classList.remove('hidden');
    this.state = 'game';
    this.input.reset();
    // (a l'hangar potser has parlat amb algú: el quadern ha canviat)
    if (!this.trip && !this.missionDef) this.hud.objective(this.freeObjective());
    this.boardRider();
    // La primera missió: l'Iri i la Vet t'esperen a l'òrbita, amb la Cantimplora (hi apareixes, com abans de la sala).
    const m = this.acceptedMission;
    if (m && m === MISSIONS[0] && !season.done.length && !this.atm.inside) {
      season.station = null;
      this.landed = null;
      saveSeasonFlag();
      return this.fly(m, true);
    }
    // La primera de la temporada 2: la intro (un cop), que acaba amb la Cantimplora sortint del Moll 7.
    if (m?.id === SEASON2_FIRST && !season.intro2Seen && !season.done.includes(SEASON2_FIRST)) {
      season.intro2Seen = true;
      saveSeasonFlag();
      $('introvoice2').classList.remove('hidden');
      $('hud').classList.add('hidden');
      this.state = 'intro';
      this.so.continuous(null);
      this.intro.play(() => {
        $('hud').classList.remove('hidden');
        this.state = 'game';
        this.input.reset();
        this.present(m, () => this.takeOff());
      }, INTRO2);
      return;
    }
    // Una missió acceptada: abans d'enlairar-se, on és i què hi ha.
    if (m && !this.atm.inside) return this.present(m, () => this.takeOff());
    this.takeOff();
  }

  /** On va la nau de bord, damunt de la Cantimplora (en coordenades de la Cantimplora). */
  private static readonly DECK: [number, number, number] = [0, 10.5, -1];

  /**
   * En sortir d'una estació amb la Cantimplora, s'hi puja una nau petita teva aparcada aquí (la Bessona, si n'hi ha):
   * així, a l'espai, en pots sortir i tornar-hi (vegeu `carrierPrompt`).
   */
  private boardRider() {
    const act = activeShip(season), st = season.station;
    if (act.cls !== CARRIER || !st || STATIONS[st]?.surface || riderOf(season.fleet)) return;
    const small = season.fleet.filter((n) => n.at === st && CLASSES[n.cls]?.size === 'small' && !isWreck(n.cls, season.done));
    const r = small.find((n) => n.cls === 'gull') ?? small[0];
    if (!r) return;
    r.at = ABOARD;
    this.equipShip();
  }

  /** La Cantimplora quieta a l'espai, quan n'has sortit amb la nau de bord (és entre les `parked`, amb nom ADRIFT). */
  private mothership: Ship | null = null;

  /** Posa la Cantimplora on l'has deixada (en sortir-ne, i en carregar una partida que l'hi té). */
  private placeMothership() {
    const m = season.mothership;
    if (this.mothership || !m || !season.fleet.some((n) => n.at === ADRIFT)) return;
    const ship = makeShip(shipClassName(CARRIER), 'cantimplora', 'junta', 1);
    ship.place(new THREE.Vector3(...m.pos), new THREE.Vector3(...m.look));
    for (const e of ship.engines) e.visible = false;
    this.addShip(ship);
    this.parked.push({ ship, name: ADRIFT, orbit: undefined });
    this.mothership = ship;
  }

  /**
   * Sortir de la Cantimplora amb la nau de bord (quieta, lluny de les estacions, sense missió), i tornar-hi (a poc a poc,
   * a tocar). Torna l'avís, o null.
   */
  private carrierPrompt(active: boolean): string | null {
    const p = this.player;
    if (TEST || this.sim || this.mission || this.acceptedMission || !p.alive || this.state !== 'game' || this.atm.inside || this.landed || this.exit) return null;
    const act = activeShip(season);
    const rider = act.cls === CARRIER ? riderOf(season.fleet) : null;
    if (rider) {
      if (p.speed > 3 || this.stationAround(1200)) return null;
      if (!active) return t('ui.game.carrier.out', { how: this.offer('fly'), ship: shipName(rider.cls) });
      const look = p.pos.clone().add(p.forward());
      season.mothership = { pos: [p.pos.x, p.pos.y, p.pos.z], look: [look.x, look.y, look.z] };
      act.at = ADRIFT;
      rider.at = null;
      season.active = rider.id;
      this.equipShip();
      this.placeMothership();
      // (la nau petita s'enlaira de la coberta: amunt, a poc a poc)
      const m = this.mothership!;
      m.obj.updateMatrixWorld(true);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(m.obj.quaternion);
      p.obj.position.copy(m.obj.localToWorld(new THREE.Vector3(...Game.DECK)));
      p.obj.quaternion.copy(m.obj.quaternion);
      p.obj.updateMatrixWorld();
      p.vel.copy(up).multiplyScalar(6);
      p.speed = 6;
      this.input.throttle = 0;
      this.leavingMother = this.now;
      this.so.land();
      season.pos = [p.pos.x, p.pos.y, p.pos.z];
      saveSeasonFlag();
      return null;
    }
    const m = this.mothership;
    if (!m || CLASSES[act.cls]?.size !== 'small' || this.now - this.leavingMother < 4) return null;
    const d = p.pos.distanceTo(m.pos);
    if (d > 90) return null;
    if (p.speed > 10) return t('ui.game.carrier.backBrake');
    if (!active) return t('ui.game.carrier.back', { how: this.offer('board'), ship: shipName(act.cls) });
    const carrier = season.fleet.find((n) => n.at === ADRIFT)!;
    act.at = ABOARD;
    carrier.at = null;
    season.active = carrier.id;
    season.mothership = null;
    p.obj.position.copy(m.obj.position);
    p.obj.quaternion.copy(m.obj.quaternion);
    p.obj.updateMatrixWorld();
    p.vel.set(0, 0, 0);
    p.speed = 0;
    this.input.throttle = 0;
    this.removeMothership();
    this.equipShip();
    this.so.land();
    season.pos = [p.pos.x, p.pos.y, p.pos.z];
    saveSeasonFlag();
    return null;
  }

  private leavingMother = -Infinity;

  // ─── Els corredors, la Boira i la Cua (temporada 2: vegeu rutes.ts) ───────────────

  /** El raig d'un corredor de la Kessel que t'estira: on ets (metres des del peatge), cap on vas i a quina velocitat. */
  private ride: { c: Corridor; s: number; dir: 1 | -1; v: number; paid: boolean; off: THREE.Vector3 } | null = null;
  /** Quan t'han tret d'un corredor (no t'hi torna a agafar de seguida). */
  private rideOut = -Infinity;
  private static readonly RIDE_GRAB = 45;
  /** A quants metres del peatge (dins del raig) és la barrera: si hi passes, pagues. */
  private static readonly RIDE_GATE = 450;

  /** Vol lliure a la temporada 2: hi ha corredors, boira i estel. */
  private get routesOn(): boolean {
    // (també de tornada, amb la feina feta)
    return this.rutes.group.visible && !this.sim && (!this.mission || this.returning) && this.state === 'game' && this.player.alive && !this.landed && !this.atm.inside;
  }

  private banner(text: string, s = 2.5) {
    this.hud.banner(text);
    this.bannerFins = this.now + s;
  }

  /** Entra al raig d'un corredor (si hi vas de cara) i t'hi porta fins a l'altra punta. */
  private updateRide(dt: number) {
    const p = this.player;
    const r = this.ride;
    if (!r) {
      if (!this.routesOn || this.now - this.rideOut < 3 || p.speed < 20) return;
      for (const c of this.rutes.corridors) {
        const n = c.nearest(p.pos);
        if (n.d > Game.RIDE_GRAB) continue;
        const along = p.vel.dot(c.dirAt(n.s));
        if (Math.abs(along) < p.speed * 0.7) continue;
        const dir = along > 0 ? 1 : -1;
        // (a les puntes, cap enfora: ja en surts)
        if ((dir > 0 && n.s > c.length - 300) || (dir < 0 && n.s < 300)) continue;
        this.stopCruise(null);
        const gate = n.s < Game.RIDE_GATE;
        // T'hi coles a prop de la barrera (sense passar-hi): et veuen.
        // (amb una nau de la Kessel, fas veure que ets de casa: no et diuen res, si no ets coneguda)
        const home = (RUTES.kessel.includes(activeShip(season).cls) && notorietyOf(season) < RUTES.notoriety.stop) || this.tollOff(c);
        if (!gate && n.s < c.def.spotted && dir > 0 && p.stealth < 0.4 && !home) {
          this.rideOut = this.now;
          p.vel.addScaledVector(c.dirAt(n.s), -p.speed * 0.6);
          addNotoriety(season, RUTES.notoriety.found);
          this.tollStop(c, 'ui.game.corridor.spotted');
          return;
        }
        this.ride = { c, s: n.s, dir, v: p.speed, paid: false, off: p.pos.clone().sub(c.at(n.s)) };
        this.banner(t('ui.game.corridor.in'), 2);
        this.so.cruise(true);
        if (gate) this.payToll(this.ride);
        return;
      }
      return;
    }
    if (!this.routesOn) return this.leaveRide(null);
    const c = r.c;
    // Acceleració fins a la velocitat del corredor, i frenada abans de la punta (en surts a 150 m/s).
    const left = r.dir > 0 ? c.length - r.s : r.s;
    r.v = Math.min(c.def.speed, r.v + 700 * dt, Math.sqrt(2 * 500 * Math.max(0, left)) + 150);
    r.s += r.dir * r.v * dt;
    const dir = c.dirAt(r.s).multiplyScalar(r.dir);
    // (al raig, i el que t'en separaves en entrar-hi es fon a poc a poc)
    r.off.multiplyScalar(Math.exp(-dt * 2));
    p.obj.position.copy(c.at(r.s)).add(r.off);
    p.vel.copy(dir).multiplyScalar(r.v);
    p.speed = r.v;
    const look = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0)));
    p.obj.quaternion.slerp(look, Math.min(1, dt * 2.5));
    p.obj.updateMatrixWorld();
    this.input.throttle = 0.3;
    // (cap al peatge, pagues a la barrera)
    if (r.dir < 0 && !r.paid && r.s < Game.RIDE_GATE) this.payToll(r);
    if (left < 25) this.leaveRide(t('ui.game.corridor.end'));
  }

  /** La barrera d'un corredor ja no cobra (l'has apagada: vegeu `CorridorDef.free`). */
  private tollOff(c: Corridor): boolean {
    return !!c.def.free?.some((id) => season.done.includes(id));
  }

  private leaveRide(text: string | null) {
    const r = this.ride, p = this.player;
    if (!r) return;
    this.ride = null;
    this.rideOut = this.now;
    this.so.cruise(false);
    p.speed = Math.min(p.speed, Math.max(150, p.spec.boostSpeed));
    p.vel.setLength(p.speed);
    if (text) this.banner(text, 2.5);
  }

  /**
   * La barrera: si la Kessel ja et coneix (notorietat), t'aturen; amb una nau seva, passes com si fossis de casa; si no,
   * l'escàner (el contraban que el doble fons no amaga, te'l prenen, i et coneixen més) i el delme de la càrrega.
   */
  private payToll(r: NonNullable<typeof this.ride>) {
    r.paid = true;
    if (this.tollOff(r.c)) {
      this.banner(t('ui.game.corridor.free'), 3);
      return;
    }
    const ship = activeShip(season), cargo = cargoOf(ship), N = RUTES.notoriety;
    if (notorietyOf(season) >= N.stop) return this.tollStop(r.c, 'ui.game.corridor.stopped');
    if (RUTES.kessel.includes(ship.cls)) {
      this.banner(t('ui.game.corridor.home'), 3);
      return;
    }
    let hidden = this.extras.hide, found = 0;
    for (const id of COMERC.contraband) {
      const n = cargo[id] ?? 0, keep = Math.min(n, hidden);
      hidden -= keep;
      found += n - keep;
      if (keep) cargo[id] = keep;
      else delete cargo[id];
    }
    const n = takeTithe(ship, titheOf(r.c.def, season.done));
    this.so.scan(1);
    if (found) {
      addNotoriety(season, N.found);
      this.so.alarm();
      this.banner(t('ui.game.corridor.found', { n: found, tithe: n, noto: notorietyOf(season) }), 4);
    } else this.banner(n ? t('ui.game.corridor.tithe', { n }) : t('ui.game.corridor.nothing'), 3);
    saveSeasonFlag();
  }

  /** T'aturen a la barrera: fora del raig, i les guardes del peatge et cacen (com un control: vegeu `updateControl`). */
  private tollStop(c: Corridor, text: string) {
    this.ride = null;
    this.rideOut = this.now;
    this.so.cruise(false);
    const p = this.player;
    p.speed = Math.min(p.speed, p.spec.boostSpeed);
    p.vel.setLength(p.speed);
    this.dropControl();
    const post = `${c.def.toll}-guards`, run = 900 + Math.floor(Math.random() * 1000);
    if (this.world.places[post]) {
      this.control = { run, t0: this.now, centre: c.pts[0]!.clone(), post, alarmed: true };
      for (let k = 0; k < tollGuards(season.done); k++) this.spawn('guard', post, run, 'attack');
    }
    this.so.alarm();
    this.banner(t(text), 4);
    saveSeasonFlag();
  }

  /** Dins del raig: a quina velocitat vas, i com en surts (no a tocar de la barrera, que et veurien). */
  private rideWarning(active: boolean): string | null {
    const r = this.ride!;
    const near = r.s < r.c.def.spotted && !r.paid && !this.tollOff(r.c);
    if (active && !near) {
      this.leaveRide(t('ui.game.corridor.left'));
      return null;
    }
    return t(near ? 'ui.game.corridor.ridingGate' : 'ui.game.corridor.riding', { v: Math.round(r.v), how: near ? '' : this.offer('leave') });
  }

  /** Quant ets dins de la Boira (0..1): el radar no hi veu, i les guardes tampoc no et veuen de lluny. */
  private fogNow = 0;

  /** La Cua: no s'hi pot entrar (el cap és de glaç dur), i a la cua s'hi recull glaç (amb bodega). */
  private cometK = 0;
  private cometWarning(dt: number, active: boolean): string | null {
    void active;
    if (!this.routesOn) return null;
    const p = this.player;
    for (const c of this.rutes.comets) {
      const d = p.pos.distanceTo(c.pos);
      const r = c.def.radius * 1.25 + p.spec.radius;
      if (d < r) {
        p.obj.position.copy(c.pos).addScaledVector(p.pos.clone().sub(c.pos).normalize(), r);
        p.speed *= 0.3;
        p.vel.multiplyScalar(-0.3);
      }
      const k = c.inTail(p.pos);
      if (k === null) continue;
      const ship = activeShip(season), hold = holdOf(ship);
      if (hold <= 0) return t('ui.game.comet.noHold');
      const week = Math.floor(weeksNow());
      const cs = season.comet?.week === week ? season.comet : (season.comet = { week, taken: 0 });
      if (cs.taken >= c.def.perWeek) return t('ui.game.comet.empty');
      if (boxes(ship) >= hold) return t('ui.game.comet.full');
      if (p.speed > 120) return t('ui.game.comet.slow');
      this.cometK += dt;
      if (this.cometK >= c.def.every) {
        this.cometK = 0;
        const cargo = cargoOf(ship);
        cargo['ice'] = (cargo['ice'] ?? 0) + 1;
        cs.taken++;
            this.so.piece();
        saveSeasonFlag();
      }
      return t('ui.game.comet.taking', { n: cargoOf(ship)['ice'] ?? 0, pct: Math.round((this.cometK / c.def.every) * 100) });
    }
    return null;
  }

  /**
   * El dipòsit de l'òrbita d'Aqua (tasca 1190): una nau de les grosses, que no pot baixar al port, hi carrega aigua si
   * s'hi està quieta. A les altres, els diu que vagin al port. També durant les missions.
   */
  private orbitWarning(dt: number): string | null {
    const o = ECONOMY.orbitFill, l = this.world.places[o.place], p = this.player;
    if (!l || !this.rutes.group.visible || !p.alive || this.landed || this.atm.inside || !this.waterOn() || p.pos.distanceTo(l.pos) > l.radius) return null;
    const n = activeShip(season);
    if (tankOf(season, n) >= capacity(season, n) - 0.05) return this.orbitFilling ? ((this.orbitFilling = false), this.so.dock(), saveSeasonFlag(), null) : null;
    if (!o.ships.includes(n.cls)) return t('ui.game.orbit.small');
    if (p.speed > o.maxSpeed) return t('ui.game.orbit.slow', { v: o.maxSpeed });
    if (!orbitFill(season, n, dt)) return t('ui.game.orbit.cantPay');
    this.orbitFilling = true;
    return t('ui.game.orbit.filling', { pct: Math.round((100 * tankOf(season, n)) / capacity(season, n)), reserve: tones(waterOf(season).reserve, LANG) });
  }
  private orbitFilling = false;

  private removeMothership() {
    const m = this.mothership;
    if (!m) return;
    this.removeShip(m);
    const i = this.parked.findIndex((x) => x.ship === m);
    if (i >= 0) this.parked.splice(i, 1);
    this.mothership = null;
  }

  /**
   * La plataforma d'on t'acabes d'enlairar: el raig d'aproximació no hi actua (ni t'estira, ni et frena, ni et torna a
   * fer aterrar) fins que te n'has allunyat.
   */
  private leavingFrom: string | null = null;

  /**
   * En enlairar-se d'una plataforma, el raig d'aproximació treu la nau a poc a poc fins a fora (`cap`), i després et
   * torna els controls, amb poc gas: així no surts disparada contra l'estació.
   */
  private exit: { cap: THREE.Vector3; t: number; mouth: THREE.Vector3 | null } | null = null;
  /** La sortida d'un moll: a poc a poc fins a passar la boca (m/s), i quants metres enllà et torna els controls. */
  static readonly EXIT_DOCK_V = 13;
  static readonly EXIT_OUT = 110;

  private takeOff() {
    const a = this.landed, p = this.player, from = season.station;
    season.station = null;
    saveSeasonFlag();
    // A la superfície (l'hangar de la vila): la nau puja de la plataforma, i una feina de la vila comença tot seguit.
    if (this.atm.inside) {
      this.atm.takeOff();
      const m = this.trip;
      if (m && m.station && STATIONS[m.station]?.surface === this.atm.planet && !whyNot(activeShip(season).cls, m.ship)) {
        this.startMission(m, false);
        this.atm.missionWeather();
      }
      return;
    }
    // (amarrada a fora: ja hi és; l'amarratge no la torna a agafar fins que se n'ha allunyat)
    if (!a && this.cls.size === 'large' && from && STATIONS[from]) this.leavingFrom = STATIONS[from]!.near;
    if (!a) return;
    const pl = this.world.pads[a.id];
    this.landed = null;
    this.leavingFrom = a.id;
    if (!pl) return;
    // Una nau grossa no cap al moll: surt d'on s'amarra, a fora, mirant enfora (tasca 1205).
    const big = this.cls.size === 'large' ? stationOfPad(a.id) : null, near = big ? this.berthOf(big) : null;
    if (near) {
      this.leavingFrom = STATIONS[big!]!.near;
      const out = near.pos.clone().sub(this.world.places[STATIONS[big!]!.place]?.pos ?? pl.pos).normalize();
      p.place(near.pos.clone(), near.pos.clone().addScaledVector(out, 100));
      p.vel.set(0, 0, 0);
      p.speed = 0;
      this.camera.position.copy(p.pos).addScaledVector(out, -60).add(new THREE.Vector3(0, 20, 0));
      this.input.throttle = 0.1;
      return;
    }
    // Si encara hi ha una feina a tocar de la plataforma (la vàlvula mestra, al fons de l'hangar de la Draga), la nau
    // només s'aixeca: la guia de sortida se l'emportaria lluny del que ha de fer.
    const work = (this.mission?.waitingInteractions ?? []).some((wi) => {
      const z = this.world.places[wi];
      return !!z && z.pos.distanceTo(pl.pos) < z.radius + 20;
    });
    if (work) {
      p.obj.position.addScaledVector(pl.up, 2);
      p.vel.copy(pl.up).multiplyScalar(4);
      this.input.throttle = 0.1;
      return;
    }
    // Cap on surt: al moll d'una estació, per la boca (en aterrar, la nau mirava cap a dins); dins d'una estructura amb
    // boca (l'hangar de la Draga), per la boca, que amunt hi ha el sostre; si no (el far), amunt.
    const est = stationOfPad(a.id);
    const outside = est ? this.world.places[`${STATIONS[est]!.place}-outside`] : undefined;
    const mouth = this.world.entrances[a.id.replace(/-pad\d*$/, '')];
    const cap = outside ? outside.pos.clone() : mouth ? mouth.front.clone() : pl.pos.clone().addScaledVector(pl.up, 70);
    const dir = cap.clone().sub(p.pos).normalize();
    // (de cara a la sortida; si surt amunt, el morro amunt i la coberta enrere)
    const up = Math.abs(dir.dot(pl.up)) > 0.9 ? p.forward().negate().projectOnPlane(dir).normalize() : pl.up;
    p.obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, up));
    p.obj.updateMatrixWorld();
    p.obj.position.addScaledVector(pl.up, 2);
    p.vel.copy(pl.up).multiplyScalar(6);
    this.exit = { cap, t: 0, mouth: outside && mouth ? mouth.mouth.clone() : null };
  }

  /** La sortida guiada (vegeu `exit`): la nau va sola cap a fora, a poc a poc. */
  private exitGuide(dt: number) {
    const s = this.exit, p = this.player;
    if (!s) return;
    s.t += dt;
    const d = p.pos.distanceTo(s.cap);
    // (al moll d'una estació: quants metres ha passat de la boca, negatiu si encara és a dins)
    const past = s.mouth ? p.pos.clone().sub(s.mouth).dot(s.cap.clone().sub(s.mouth).normalize()) : null;
    if (!p.alive || this.landed || d < 20 || (past !== null && past > Game.EXIT_OUT) || s.t > (s.mouth ? 22 : 14)) {
      this.exit = null;
      this.input.throttle = 0.3;
      return;
    }
    steer(p, s.cap, 2);
    const v = past === null ? THREE.MathUtils.clamp(d * 0.3, 12, 35) : THREE.MathUtils.clamp(Game.EXIT_DOCK_V + past * 0.25, Game.EXIT_DOCK_V, 30);
    p.controls.throttle = Math.min(1, v / p.spec.maxSpeed);
    // (la porta el raig: res del que es premi no la pot desviar cap a la paret)
    Object.assign(p.controls, { boost: false, fire: false, strafeX: 0, strafeY: 0, steady: false });
  }

  /** La nau porta el raig paralitzant (on abans hi havia canons). La Vespa té el fibló. */
  private get hasRay() {
    return this.cls.cannons > 0 && !this.cls.abilities.includes('sting') && !this.guns;
  }

  /** Canons de debò (l'Escarabat): trets que avarien les guardes i trenquen màquines i roques, en comptes del raig. */
  private get guns() {
    return this.cls.abilities.includes('guns');
  }

  /** Les roques que s'han obert del tot (els passos de les missions ja fetes no es tornen a tancar). */
  private resetRocks() {
    this.world.restoreRocks();
    for (const [mission, place] of OPENED_ROCKS) if (season.done.includes(mission)) this.world.clearRocksIn(place);
    for (const [mission, place] of LATER_ROCKS) if (TEST ? TEST.season === 'breathe' : !season.done.includes(mission)) this.world.clearRocksIn(place);
  }

  /**
   * Els blancs que el raig pot fixar ara (a l'abast i a la vista, sense roques entremig): les guardes actives i amb
   * motors i, a les missions amb armes, les màquines (els blancs de la missió).
   */
  private rayCands(): RayCand[] {
    const p = this.player, out: RayCand[] = [];
    for (const s of this.ships)
      if (s.alive && s.equip === 'draga' && s.kind === 'guard' && !s.passive && s.stunned <= this.now && s.pos.distanceTo(p.pos) < RAY_RANGE && this.world.sees(p.pos, s.pos))
        out.push({ id: s, pos: s.pos });
    // (de les màquines, només les de la fase d'ara: a la boca de la Draga, primer les bombes i després la gola; i es mira
    // la vora del blanc que dona a la nau, que el centre d'una màquina pot quedar dins la paret, com el compressor)
    const ofPhase = findCond(this.fq, 'destroyed')?.destroyed;
    if (this.missionDef?.weapons)
      for (const b of this.targets)
        if (!b.done && (!ofPhase || b.def.id.startsWith(ofPhase)) && b.pos.distanceTo(p.pos) < RAY_RANGE && this.world.sees(p.pos, b.pos.clone().add(p.pos.clone().sub(b.pos).setLength((b.def.radius ?? 14) * 0.9))))
          out.push({ id: b, pos: b.pos });
    return out;
  }

  /** L'escàner del raig: `hold`, el clic premut (i el raig es pot fer servir). En deixar anar, dispara. */
  private updateRay(hold: boolean) {
    this.rayCandsNow = this.rayCands();
    const hit = this.ray.update(hold, this.rayCandsNow, this.camera, this.dtFrame, this.now, this.so);
    if (hit) this.fireRay(hit);
  }

  /** El raig: va dret al blanc fixat (no falla). Una guarda, la congela uns segons; una màquina, li treu vida. */
  private fireRay(c: RayCand) {
    const p = this.player, now = this.now;
    this.ray.shoot(this.world.scene, c.pos, now);
    const b = this.targets.find((x) => x === c.id);
    if (b) {
      this.soA(b.pos, (d) => this.so.freeze(d));
      this.effects.spawn(b.pos, '#bfe8ff', (b.def.radius ?? 14) * 1.5, 0.5, 2);
      this.hitTarget(b, p.spec.damage * RAY_MACHINE_DMG, b.pos);
      return;
    }
    const g = c.id as Ship;
    // (com més força de raig, més estona: 2 → 9 s, 3 → 9,5 s; els mòduls hi sumen. El fibló de la Vespa, 10 s i sense fixar)
    const until = now + 8 + p.spec.damage * 0.5;
    g.stunned = until;
    this.frozen.set(g, until);
    this.frozenCount++;
    this.effects.spawn(g.pos, '#dff3ff', 40, 0.9, 1.8);
    this.effects.spawn(g.pos, '#9fd8ff', 20, 1.4, 3);
    this.soA(g.pos, (d) => this.so.freeze(d));
  }

  /** El raig que es veu (s'esvaeix) i el gebre de les guardes congelades. */
  private updateRayFx() {
    const now = this.now;
    this.ray.updateBeam(this.player.pos.clone().addScaledVector(this.player.forward(), 4), now, this.player.alive);
    for (const [g, until] of this.frozen) {
      if (until <= now || !g.alive || g.stunned <= now) {
        this.frozen.delete(g);
        continue;
      }
      if (Math.random() < this.dtFrame * 6) this.effects.spawn(g.pos.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(8)), '#dff3ff', 4, 0.8, 1.2);
    }
  }

  /**
   * Una guarda que et busca i et té a prop: a menys de 300 m i sense res entremig, o a tocar (80 m). No et deixa dir que
   * t'has amagat. Darrere una roca, en canvi, sí: és el que vol dir amagar-se.
   */
  private searchingNear(s: Ship) {
    // (sense motors, congelada o picada, no busca ningú: deixar-la així també és amagar-se'n; tasca 1229)
    if (!s.alive || !(s.brain instanceof HunterBrain) || s.brain.lost || s.stunned > this.now) return false;
    const d = s.pos.distanceTo(this.player.pos);
    return d < 80 || (d < 300 && this.world.sees(s.pos, this.player.pos));
  }

  private cover = { at: -99, k: 0 };

  /**
   * Com d'amagada és la jugadora entre roques (0–1): cada roca a menys de 120 m (de la seva superfície) hi suma, més com
   * més grossa i més a prop; amb unes tres de grosses al voltant, és 1. Es recalcula quatre cops per segon.
   */
  private rockCover() {
    if (Math.abs(this.now - this.cover.at) < 0.25) return this.cover.k;
    const p = this.player.pos;
    let sum = 0;
    for (const r of this.world.rocks) {
      const gap = r.pos.distanceTo(p) - r.r;
      if (gap < 120) sum += Math.min(1, r.r / 30) * (1 - Math.max(0, gap) / 120);
    }
    this.cover = { at: this.now, k: Math.min(1, sum / 3) };
    return this.cover.k;
  }

  /** Et poden disparar els canons: fa poc que una guarda t'ha disparat. */
  private get canFire() {
    return !!this.missionDef?.weapons || this.now - this.attacked < 10;
  }

  /** La missió acceptada (on vas), si n'hi ha. */
  private get acceptedMission(): Mission | null {
    return MISSIONS.find((m) => m.id === season.accepted) ?? null;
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
    this.patrols.delete(s);
    // (ja no torna: la memòria de la GPU, fora; vegeu `release`)
    release([s.obj, s.beam], this.world.scene);
  }

  private get far() {
    return this.world.beacons['ferrum-beacon']!;
  }


  // ─── L'escena d'una missió: les naus que esperen i els objectes ───────────────

  private clearScene() {
    // (la Cantimplora que has deixat a l'espai, no: no és de la missió)
    const keep = this.parked.filter((x) => x.ship === this.mothership);
    for (const p of this.parked) if (!keep.includes(p)) this.removeShip(p.ship);
    this.parked.splice(0, this.parked.length, ...keep);
    for (const m of this.hoses.values()) this.world.scene.remove(m.group);
    for (const o of this.objects.values()) this.world.scene.remove(o.obj);
    for (const b of this.targets) if (b.obj) this.world.scene.remove(b.obj);
    release([...[...this.hoses.values()].map((m) => m.group), ...[...this.objects.values()].map((o) => o.obj), ...this.targets.map((b) => b.obj)], this.world.scene);
    this.hoses.clear();
    this.objects.clear();
    this.targets.length = 0;
    this.tow = null;
    this.scene = null;
    this.worldTargetsState();
  }

  /**
   * Les peces del món que es poden destruir: destruïdes si ja s'ha fet la missió que les destrueix (la drassana, la gola
   * de la Draga), senceres si no. `less`: les d'aquesta missió es deixen com estan (la que es juga ara).
   */
  private worldTargetsState(less?: Mission) {
    this.world.setStage(stageDone());
    this.rutes.group.visible = !TEST && season.done.includes(RUTES.from);
    this.world.openPlaces(TEST ? null : season.done);
    // (quanta aigua has deixat baixar als barris de sota de la ciutat d'Hèlix)
    this.world.setCityWater(state.cityWater);
    // (els peatges que ja no cobren, a les fosques, i el seu corredor, de color de menta)
    const free = TEST ? [] : this.rutes.corridors.filter((c) => this.tollOff(c));
    setTollsOff(free.map((c) => c.def.toll));
    for (const c of this.rutes.corridors) c.setFree(free.includes(c));
    this.world.rainState(TEST ? [] : season.done);
    for (const m of MISSIONS) {
      if (m === less) continue;
      const done = !TEST && season.done.includes(m.id);
      for (const b of m.targets ?? []) if (!b.model) this.placeWorldTarget(b.place, done);
    }
  }

  private placeWorldTarget(place: string, destroyed: boolean) {
    const bm = this.world.modelTargets[place];
    if (!bm) return;
    for (const o of bm.objs) o.visible = !destroyed;
    if (bm.crash) bm.solid.remove(bm.crash, destroyed);
  }

  /** Posa els blancs d'una missió (tots sencers). */
  private placeTargets(m: Mission) {
    for (const def of m.targets ?? []) {
      const l = this.world.places[def.place];
      if (!l) continue;
      let obj: THREE.Object3D | null = null;
      if (def.model) {
        obj = objectModel(def.model);
        obj.position.copy(l.pos);
        const mira = def.facing ? this.world.places[def.facing] : undefined;
        if (mira) obj.lookAt(mira.pos);
        this.world.scene.add(obj);
      } else this.placeWorldTarget(def.place, false);
      this.targets.push({ def, pos: l.pos.clone(), base: l.pos.clone(), hp: def.hp, obj, done: false, nextSmoke: 0 });
    }
  }

  /** Un tret de la jugadora toca un blanc: perd vida, i si no en queda, explota (i la peça desapareix). */
  private hitTarget(b: (typeof this.targets)[number], dmg: number, at: THREE.Vector3) {
    if (b.done) return;
    b.hp -= Math.max(dmg, 0);
    this.effects.spawn(at, '#ffb27a', 6, 0.3, 2);
    if (b.hp > 0) return;
    b.done = true;
    const r = b.def.radius ?? 14;
    this.effects.explosion(b.pos, r * 3);
    for (let i = 0; i < 5; i++)
      this.effects.spawn(b.pos, i % 2 ? '#ffd166' : '#ff6a5a', r * (1.5 + i * 0.4), 1.2 + i * 0.2, 2.4, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r * 2));
    this.soA(b.pos, (d) => this.so.explosion(d * 0.7));
    this.shake = Math.min(1.4, this.shake + (b.pos.distanceTo(this.player.pos) < 200 ? 0.6 : 0.2));
    if (b.obj) b.obj.visible = false;
    else this.placeWorldTarget(b.def.place, true);
  }

  /** Els blancs que es mouen (vegeu `Target.move`), i els destruïts fumegen (i fan alguna espurna). */
  private updateTargets() {
    for (const b of this.targets) {
      const mv = b.def.move;
      if (mv && !b.done) {
        const a = (this.now / mv.period + (mv.phase ?? 0)) * Math.PI * 2;
        b.pos.set(mv.amp[0] * Math.sin(a), mv.amp[1] * Math.sin(a * 1.5), mv.amp[2] * Math.cos(a)).add(b.base);
        b.obj?.position.copy(b.pos);
      }
    }
    for (const b of this.targets) {
      if (!b.done || this.now < b.nextSmoke) continue;
      b.nextSmoke = this.now + 0.25 + Math.random() * 0.2;
      const r = b.def.radius ?? 14;
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r * 0.6);
      this.effects.spawn(b.pos.clone().addScaledVector(v, 0.5), Math.random() < 0.3 ? '#ff9a5a' : '#6b6478', r * 0.8, 1.6, 2.2, v);
    }
  }

  /** Posa les naus que esperen (la Cantimplora, amb la mànega) i els objectes d'una missió. */
  private prepareScene(m: Mission) {
    if (this.scene === m) return;
    this.clearScene();
    this.scene = m;
    for (const a of m.parked ?? []) {
      const kind = a.ship as Kind;
      const ship = makeShip(t(`ships.${a.ship}.name`), kind, 'junta', m.ship.level);
      ship.place(this.world.places[a.place]!.pos, this.world.places[a.facing]!.pos);
      for (const e of ship.engines) e.visible = !!a.flight;
      this.addShip(ship);
      let orbit: (typeof this.parked)[number]['orbit'];
      if (a.flight) {
        // Fa voltes cap a la dreta: el centre és a la dreta de la nau.
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ship.obj.quaternion).setY(0).normalize();
        const centre = ship.pos.clone().addScaledVector(right, a.flight.radius);
        orbit = { centre, radius: a.flight.radius, v: a.flight.speed, a: Math.atan2(ship.pos.z - centre.z, ship.pos.x - centre.x) };
      }
      this.parked.push({ ship, name: a.ship, orbit });
      if (kind === 'cantimplora') {
        const mg = new Hose(ship);
        this.world.scene.add(mg.group);
        this.hoses.set(a.ship, mg);
      }
      if (a.near) this.world.places[a.near] = { pos: ship.pos, radius: 160 };
    }
    // (una missió que es reprèn a mig fer: els objectes que ja no hi són, no hi surten)
    const startAt = m.acts?.[TEST === m ? TEST_ACT : TEST ? 0 : actOf(season, m)]?.from;
    const startPhase = startAt ? m.phases.findIndex((f) => f.id === startAt) : 0;
    for (const o of m.objects ?? []) {
      if (o.until && startPhase >= m.phases.findIndex((f) => f.id === o.until)) continue;
      const obj = objectModel(o.model);
      obj.position.copy(this.world.places[o.place]!.pos);
      // (el morro dels models és -Z: lookAt hi posa el +Z, i es gira)
      const face = o.facing ? this.world.places[o.facing] : undefined;
      if (face) {
        obj.lookAt(face.pos);
        obj.rotateY(Math.PI);
      }
      this.world.scene.add(obj);
      this.objects.set(o.id, { obj, name: o.name, phrase: o.phrase ?? o.name });
      this.world.places[o.id] = { pos: obj.position, radius: 70 };
    }
    this.placeTargets(m);
  }

  /** Les naus de la Confraria que esperen: les que volen fan voltes. */
  private updateParked(dt: number) {
    for (const p of this.parked) {
      const o = p.orbit;
      if (!o) continue;
      o.a += (o.v / o.radius) * dt;
      const pos = new THREE.Vector3(Math.cos(o.a) * o.radius, 0, Math.sin(o.a) * o.radius).add(o.centre);
      const tan = new THREE.Vector3(-Math.sin(o.a), 0, Math.cos(o.a));
      p.ship.vel.copy(tan).multiplyScalar(o.v);
      p.ship.speed = o.v;
      p.ship.obj.position.copy(pos);
      p.ship.obj.lookAt(pos.clone().add(tan));
      p.ship.obj.rotateY(Math.PI);
      p.ship.obj.rotateZ(0.12);
      p.ship.obj.updateMatrixWorld();
    }
    for (const m of this.hoses.values()) m.update(dt, this.now);
  }

  // ─── Començar i acabar missions; el viatge ─────────────────────────────────────

  /** Comença una missió. `place`: posa la nau al seu lloc d'inici (si no, es comença on s'és: s'hi ha arribat volant). */
  private startMission(m: Mission, place: boolean) {
    this.trip = null;
    setStoryOver(season.done.includes('maw'));
    // Si et seguia un control de la Kessel, l'estació de la missió el fa fora (no entren a la missió).
    this.shooControl(this.stationNear(CONTROL_STATION_D * 2));
    // Començar des de l'inici («Torna-hi», «Següent», tornar a començar): l'escena es torna a muntar (els blancs,
    // sencers), i la nau, viva.
    if (place) this.scene = null;
    this.prepareScene(m);
    this.removeBots();
    this.resetRocks();
    // (les peces que s'hagin recollit d'un altre intent, al seu lloc: si no, la missió ja les donaria per agafades)
    for (const g of Object.values(this.world.pieces)) g.reset();
    this.missionDef = m;
    this.waterAtStart(m, place);
    this.missionT0 = this.now;
    this.deaths = this.rescues = this.views = this.capped = this.brokenDown = 0;
    this.siphonShotLine = false;
    this.capping = null;
    this.frozenCount = 0;
    this.frozen.clear();
    this.ray.reset();
    this.iriStingAt = 0;
    this.iriLine = -999;
    this.vetRayAt = 0;
    this.vetRayLine = this.tiredLine = -999;
    this.chaseOf = -1;
    this.minHull = 1;
    this.completedAt = null;
    this.returning = false;
    this.landed = null;
    this.approach = false;
    this.stationsLeft.clear();
    this.stationsWarned.clear();
    this.rewards = {};
    this.leavePlace = null;
    this.plumes.length = 0;
    const p = this.player;
    if (place) {
      if (!p.alive) p.revive();
      if (this.capsule) {
        this.world.scene.remove(this.capsule.mesh);
        this.capsule = null;
      }
      p.place(this.world.places[m.start.place]!.pos, this.world.places[m.start.facing]!.pos);
      // Si la primera fase té límit de velocitat (un passadís d'anells), ja s'hi comença per sota: el compte enrere no
      // deixa frenar, i el primer anell no comptaria.
      p.speed = Math.min(40, (m.phases[0]?.maxSpeed ?? Infinity) * 0.6);
      if (m.phases[0]?.maxSpeed) this.input.throttle = Math.min(this.input.throttle, p.speed / p.spec.maxSpeed);
      // (les lliçons de vol lliure, aturada i sense gas: sense assistència, el compte enrere et deixaria a sobre del primer
      // anell sense temps de corregir)
      if (m.flight === 'free') {
        p.speed = 0;
        p.vel.set(0, 0, 0);
        this.input.throttle = 0;
      }
      // Es comença ja volant: uns segons recte i sense control (3, 2, 1), que no saps on tens el ratolí.
      this.countdownUntil = this.now + 3;
      this.input.holdMouse();
    } else this.countdownUntil = 0;
    p.cruising = false;
    const guideRoute = m.phases.find((f) => f.rings)?.rings;
    const look = p.pos.clone().addScaledVector(p.forward(), 100);
    for (const c of m.slots) if (!c.joins) this.spawnBot(c, m, guideRoute, look);
    this.buildCrew(m);
    $('beaconbox').classList.toggle('hidden', !this.withSiphons(m));
    // Una missió llarga a mitges es reprèn a l'acte on s'havia deixat: els blancs que ja s'hi havien destruït, ho estan.
    const act = TEST === m ? TEST_ACT : TEST ? 0 : actOf(season, m);
    const prog = TEST ? undefined : season.progress?.[m.id];
    for (const b of this.targets) {
      if (!act || !prog?.destroyed.includes(b.def.id)) continue;
      b.done = true;
      if (b.obj) b.obj.visible = false;
      else this.placeWorldTarget(b.def.place, true);
    }
    this.headlamp(false);
    this.blindUsed = false;
    this.blind.clear();
    this.setMovers([]);
    this.mission = new MissionRunner(m, this.host());
    this.missionTitle();
    this.state = 'game';
    this.input.reset();
    if (!place || act) this.hud.banner(act ? `${missionName(m)} · ${actName(m, act)}` : missionName(m));
    this.bannerFins = this.now + 3.5;
    this.mission.start(act);
  }

  /** L'aigua que portaves en començar la missió, per tornar-te-la si la tornes a començar. */
  private waterStart: { mission: string; ship: string; tons: number } | null = null;

  /**
   * En començar una missió s'apunta l'aigua del dipòsit; si es torna a començar (`again`: «Torna a començar la missió» i
   * «Torna-hi»), es recupera la que s'hi havia gastat. No l'omple: reiniciar no ha de ser una manera de tenir-ne de franc.
   */
  private waterAtStart(m: Mission, again: boolean) {
    if (TEST || this.sim || m.simulator || m.corner) return;
    const n = activeShip(season), w = this.waterStart;
    if (again && w?.mission === m.id && w.ship === n.id) {
      refillTo(season, n, w.tons);
      saveSeasonFlag();
    } else this.waterStart = { mission: m.id, ship: n.id, tons: tankOf(season, n) };
  }

  /** Les naus que fan una ruta soles en aquesta fase: se'n van les d'abans, i surten les noves a l'inici de la ruta. */
  private setMovers(ms: Mover[], again = true) {
    // (les que continuen d'una fase a l'altra, vegeu `Mover.keep`, es queden on són)
    const kept = new Map(again ? [] : [...this.movers].filter(([id]) => ms.some((m) => m.id === id && m.keep)));
    for (const [id, m] of this.movers) if (!kept.has(id)) this.removeShip(m.ship);
    this.movers.clear();
    this.moversSpotted.clear();
    for (const m of ms) {
      const route = this.world.routes[m.route];
      if (!route) continue;
      // (en filera: cada una surt `gap` metres més enrere i vola `side` metres al costat de la ruta)
      const way = route.points;
      const pts = m.side ? way.map((q, i) => {
        const d = (way[i + 1] ?? q).clone().sub(way[i + 1] ? q : (way[i - 1] ?? q)).setY(0).normalize();
        return q.clone().add(new THREE.Vector3(-d.z, 0, d.x).multiplyScalar(m.side!));
      }) : way;
      const old = kept.get(m.id);
      if (old) {
        if (old.route !== m.route) old.ship.brain = old.brain = new MoverBrain(pts, m.throttle);
        old.route = m.route;
        this.movers.set(m.id, old);
        continue;
      }
      const name = m.pilot ? (character(m.pilot)?.name ?? m.pilot) : t(`ships.${m.ship.startsWith('guard') ? 'guard' : m.ship}.name`);
      let s: Ship;
      if (m.ship.startsWith('guard')) s = makeShip(name, 'guard', m.team, 1, m.ship.slice('guard-'.length) as GuardClass);
      // (una xucladora: a la temporada 2, les gavarres de glaç de la Draga)
      else if (m.ship === 'siphon') s = makeShip(t('ships.barge.name'), 'siphon', m.team, 1);
      else {
        const c = CLASSES[m.ship]!;
        s = makeShip(name, 'juana', m.team, 1);
        s.equipModules(shipModel(c.model, c.scale, c.flame, [], []), shipSpec(m.ship, []).spec);
      }
      const brain = new MoverBrain(pts, m.throttle);
      s.brain = brain;
      s.place(pts[0]!.clone().addScaledVector(pts[0]!.clone().sub(pts[1] ?? pts[0]!).normalize(), 40 + (m.gap ?? 0)), pts[0]!);
      s.speed = s.spec.maxSpeed * m.throttle;
      this.addShip(s);
      if (s.beam) s.beam.visible = false;
      if (m.watch) this.lanternOn(s, m.watch);
      this.movers.set(m.id, { ship: s, brain, route: m.route, team: m.team, watch: m.watch, back: m.watch ? { next: this.now + 26, until: 0 } : undefined });
    }
  }

  /**
   * Les patrulles també veuen les naus de la Confraria que fan una ruta (la Mula que escortes): si en veuen una, la
   * ràdio ho diu i la fase ho sap (`spotted`). Una patrulla que caça la jugadora no mira res més (així es distreu).
   */
  private lookAtMovers(dt: number) {
    if (!this.movers.size || (this.moverLook -= dt) > 0) return;
    this.moverLook = 0.2;
    this.moversWatching();
    for (const [id, m] of this.movers) {
      if (m.team !== 'junta' || this.moversSpotted.has(id) || !m.ship.alive) continue;
      for (const g of this.patrols.keys()) {
        if (!g.alive || !(g.brain instanceof PatrolBrain) || g.stunned > this.now) continue;
        const to = m.ship.pos.clone().sub(g.pos);
        if (to.length() < PatrolBrain.REACH * (g.spec.sight ?? 1) && g.forward().angleTo(to) < PatrolBrain.CON && this.world.sees(g.pos, m.ship.pos)) {
          this.moversSpotted.add(id);
          if (g.lantern) (g.lantern.material as THREE.MeshBasicMaterial).color.set('#ff6a5a');
          this.so.alarm();
          break;
        }
      }
    }
  }

  /**
   * Les naus de la Kessel que vigilen (`Mover.watch`, la gavarra): la llanterna mira endavant i, de tant en tant, uns
   * segons enrere (la ràdio avisa quan es gira). Si la jugadora hi entra, l'han vista (`spotted`).
   */
  private moversWatching() {
    const p = this.player;
    for (const [id, m] of this.movers) {
      if (!m.watch || !m.back || !m.ship.alive || this.moversSpotted.has(id)) continue;
      const b = m.back;
      if (this.now > b.next) {
        b.until = this.now + 5;
        b.next = this.now + 22 + Math.random() * 10;
        this.radio.say(['vet-watch-back'], true);
      }
      const back = this.now < b.until;
      if (m.ship.lantern) m.ship.lantern.rotation.y = back ? Math.PI : 0;
      if (!p.alive) continue;
      const to = p.pos.clone().sub(m.ship.pos), look = m.ship.forward().multiplyScalar(back ? -1 : 1);
      if (to.length() < PatrolBrain.REACH * m.watch * (1 - p.stealth * 0.6) && look.angleTo(to) < PatrolBrain.CON && this.world.sees(m.ship.pos, p.pos)) {
        this.moversSpotted.add(id);
        if (m.ship.lantern) (m.ship.lantern.material as THREE.MeshBasicMaterial).color.set('#ff6a5a');
        this.so.alarm();
      }
    }
  }

  /** De quants metres, una missió amb escàner ja marca el que busca (amb l'escàner de la Confraria, de més lluny). */
  private get scanReveal(): number {
    return 250 * (1 + this.extras.scan);
  }

  /**
   * L'escàner d'una missió (`Phase.scan`): la barra, si puja o baixa, i un pip cada cop més seguit. El senyal s'afebleix
   * amb la distància, però no s'acaba mai: per lluny que se'n vagi, sempre diu si s'hi torna.
   */
  private phaseScan(dt: number): { text: string; k: number; hot: boolean } | null {
    const id = this.mission && !this.mission.done ? this.mission.current?.scan : undefined;
    const l = id ? this.world.places[id] : undefined;
    if (!id || !l) {
      this.scanLast.id = '';
      return null;
    }
    const d = this.player.pos.distanceTo(l.pos);
    const s = this.scanLast;
    if (s.id !== id) this.scanLast = { id, d, t: 0, trend: 0 };
    else if ((s.t += dt) >= 0.5) {
      // (en metres per segon cap al lloc, no en tros de barra: així val igual de lluny que de prop)
      // («igual», només aturada o quan s'hi passa de costat)
      const v = (s.d - d) / s.t, min = Math.max(1, this.player.speed * 0.1);
      this.scanLast = { id, d, t: 0, trend: v > min ? 1 : v < -min ? -1 : 0 };
    }
    const k = Math.max(0.03, Math.exp(-d / 700));
    const hot = d < this.scanReveal;
    this.scanPing -= dt;
    if (this.scanPing <= 0 && this.player.alive) {
      this.so.scan(k);
      this.scanPing = THREE.MathUtils.lerp(1.6, 0.18, k * k);
    }
    const trend = hot ? 'here' : this.scanLast.trend > 0 ? 'warmer' : this.scanLast.trend < 0 ? 'colder' : 'still';
    return { text: t('ui.game.scan.signal', { trend: t(`ui.game.scan.${trend}`) }), k, hot };
  }

  /** Encén o apaga el llum de la nau (`headlamp`, a les missions). */
  private headlamp(on: boolean) {
    if (on && !this.lamp) {
      this.lamp = new THREE.SpotLight('#ffe9b8', 900, 260, 0.4, 0.5, 1.1);
      const geo = new THREE.ConeGeometry(Math.tan(0.3) * 70, 70, 24, 1, true).translate(0, -35, 0).rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      this.lampBeam = new THREE.Mesh(geo, mat);
      this.world.scene.add(this.lamp, this.lamp.target, this.lampBeam);
    }
    if (this.lamp) this.lamp.visible = on;
    if (this.lampBeam) this.lampBeam.visible = on;
  }

  /** El títol de dalt: la missió, i a les llargues, l'acte («Acte II de II»). */
  private missionTitle() {
    const m = this.missionDef;
    if (!m) return;
    const acts = m.acts?.length ?? 0;
    $('mtitle').textContent = acts > 1 && this.mission ? t('ui.game.act.title', { mission: missionName(m), n: ROMAN[this.mission.actOf()] ?? '', total: ROMAN[acts - 1] ?? acts }) : missionName(m);
  }

  /**
   * Comença un acte d'una missió llarga (des del segon): es desa a la partida on es reprendrà, i els blancs que ja
   * s'han destruït. Un cartell ho diu.
   */
  private actReached(k: number) {
    const m = this.missionDef;
    if (!m?.acts) return;
    const prev = TEST ? undefined : season.progress?.[m.id];
    const resumed = prev?.act === k || (TEST === m && TEST_ACT === k);
    // (tornant-hi des del diari, no es desa res: la missió ja és feta)
    if (this.sim) return this.missionTitle();
    if (!TEST) {
      season.progress ??= {};
      season.progress[m.id] = { act: k, destroyed: this.targets.filter((b) => b.done).map((b) => b.def.id) };
      saveSeasonFlag();
    }
    this.missionTitle();
    if (!resumed) {
      this.hud.banner(t('ui.game.act.saved', { n: ROMAN[k - 1] ?? k, next: actName(m, k) }));
      this.bannerFins = this.now + 3.5;
    }
  }

  /** Deixa una missió llarga a mitges (des de la pausa): es reprendrà a l'acte desat. El viatge hi torna a anar. */
  private leaveMission() {
    const m = this.missionDef;
    if (!m || this.sim) return;
    if (this.state === 'pause') this.so.pause(false);
    $('pause').classList.add('hidden');
    $('leavemission').classList.add('hidden');
    this.radio.clear();
    this.startTrip(m);
  }

  /**
   * Les estacions d'on ja t'has allunyat durant la missió (`CANCEL_AWAY`): només en aquestes s'hi pot entrar per deixar-la.
   * Si no, el raig t'agafaria en començar una missió a tocar d'una estació, o en sortir-ne.
   */
  private readonly stationsLeft = new Set<string>();
  /** Les que ja t'han avisat per ràdio que, si hi entres, la missió s'anul·la. */
  private readonly stationsWarned = new Set<string>();

  /** Si la missió en marxa es pot anul·lar (no a les proves ni al simulador, ni a la primera, ni amb la feina ja feta). */
  private get canCancel(): boolean {
    const m = this.missionDef;
    if (!m || !this.mission || this.mission.done || this.returning || this.completedAt !== null) return false;
    return !TEST && !this.sim && !m.simulator && !m.corner && (m !== MISSIONS[0] || season.done.length > 0);
  }

  /**
   * Si entrar ara a l'estació `id` anul·la la missió en marxa: qualsevol, menys la que és on has d'anar (o on tens la
   * feina).
   */
  private cancelsAt(id: string): boolean {
    const m = this.missionDef, l = this.world.places[STATIONS[id]?.place ?? ''];
    if (!m || !l || !this.canCancel) return false;
    if (STATIONS[id]!.surface || !this.stationsLeft.has(id)) return false;
    if (id === 'beacon' && this.withSiphons(m)) return false;
    const to = this.currentDestination();
    return !to || to.pos.distanceTo(l.pos) > CANCEL_AWAY;
  }

  /** A mitja missió, quan vas de cara a una estació que no és el teu destí: la ràdio t'avisa (un cop cada vegada). */
  private warnCancel() {
    if (!this.mission || !this.player.alive || this.atm.inside) return;
    const p = this.player;
    for (const [id, e] of this.stationsNow()) {
      const l = e.surface ? undefined : this.world.places[e.place];
      if (!l) continue;
      const to = l.pos.clone().sub(p.pos), d = to.length();
      if (d > CANCEL_AWAY) this.stationsLeft.add(id);
      if (d > CANCEL_AWAY * 2) this.stationsWarned.delete(id);
      if (d > CANCEL_AWAY || this.stationsWarned.has(id) || p.forward().dot(to.divideScalar(d)) < 0.7 || !this.cancelsAt(id)) continue;
      this.stationsWarned.add(id);
      this.radio.say([`${STATION_VOICE[id]}-cancel`], true);
    }
  }

  /** On et porten si anul·les la missió des de la pausa: l'estació que te l'havia encarregat. */
  private get cancelBase(): string {
    return this.missionDef?.station ?? this.nearestStation() ?? 'moll7';
  }

  /**
   * Des de la pausa: anul·la la missió, i la Cantimplora et porta a l'estació que te l'havia encarregat. El primer clic
   * només ho pregunta.
   */
  private abandonMission() {
    if (this.state !== 'pause' || !this.canCancel) return;
    const b = $('cancelmission');
    if (!b.dataset.sure) {
      b.dataset.sure = '1';
      b.textContent = t('ui.page.pause.cancelSure');
      return;
    }
    const base = this.cancelBase;
    this.so.pause(false);
    $('pause').classList.add('hidden');
    // (si t'acabaven de destruir, la càpsula ja no cal)
    if (this.capsule) {
      this.world.scene.remove(this.capsule.mesh);
      this.capsule = null;
      this.captured = false;
    }
    if (!this.player.alive) this.player.revive();
    this.atm.quit();
    this.cancelMission(base, true);
  }

  /**
   * La missió s'anul·la (torna al seu tauler, per si la vols tornar a agafar) i s'obre l'hangar de `station`: hi has
   * entrat a mitja missió o, amb `brought`, t'hi han portat.
   */
  private cancelMission(station: string, brought = false) {
    const m = this.missionDef;
    if (!m) return;
    season.accepted = null;
    this.unboard();
    returnLent(season);
    this.radio.clear();
    this.startTrip(null);
    this.hud.banner(null);
    if (brought) {
      this.landed = null;
      const pad = STATIONS[station]!.pads[0];
      if (pad) this.landAt(pad);
      else this.atm.enterOnPad(STATIONS[station]!.surface!);
    }
    const act = actOf(season, m);
    const vars = { mission: t(missionKey(m.id, 'title')), station: m.station ? fromStation(m.station) : '' };
    const left = act ? t('ui.game.cancel.doneAct', { ...vars, act: actName(m, act) }) : t('ui.game.cancel.done', vars);
    this.openHangar(station, brought ? `${t('ui.game.cancel.brought', { station: toStation(station) })} ${left}` : left);
  }

  private bannerFins = 0;
  /** Els objectes dels objectius que hi ha ara al món (`objectiu:cosa`), i els segons escoltats de cada antena. */
  private readonly finds = new Map<string, Find>();
  private readonly listenT = new Map<string, number>();
  /** El que es troba volant (vegeu descobertes.ts): les gotes, les gravacions i les entrades dels racons. */
  private found: { drops: Map<string, Find>; recs: Map<string, Find>; corners: Map<string, CornerMark>; sights: Map<string, Find>; wrecks: WreckObj[] } | null = null;
  /** La nau avariada que remolques (tasca 1113), o null. */
  towedWreck: WreckObj | null = null;
  private wreckCable: THREE.Line | null = null;
  /** Els fars apagats de la Confraria vella (vegeu fars.ts): la roca hi és sempre; la plataforma, a world.pads. */
  readonly lighthouses = LIGHTHOUSES.map((d) => new Lighthouse(d));
  private scanPing = 0;
  /** Fins quan dura el compte enrere de l'inici (la nau va recta i no es pot governar). */
  private countdownUntil = 0;
  /** La lliçó de la primera missió (vegeu `lessonText`): de quina missió és, quanta estona has girat, i el gas d'abans. */
  private lesson: { of: Mission | null; steer: number; gas0: number; done: boolean } = { of: null, steer: 0, gas0: -1, done: false };
  private heldBanner = false;
  /** Quan la guia ha dit per últim cop que vens perduda. */
  private guideLostSaid = -Infinity;
  /**
   * La feina de la missió ja és feta però s'ha de tornar a una base: aterrar a la plataforma d'una estació (o, amb una nau
   * gran, amarrar-s'hi). Fins aleshores la missió no s'acaba (ni es cobra).
   */
  private returning = false;
  /** L'estació on una nau grossa s'ha amarrat per entregar o cobrar (després del resum, s'obre l'hangar). */
  private mooredAt: string | null = null;

  private removeBots() {
    for (const b of this.bots.values()) this.removeShip(b.ship);
    this.bots.clear();
  }

  private withSiphons(m: Mission) {
    return m.phases.some((f) => f.waves?.some((o) => o.ships.siphon && o.attitude !== 'watch'));
  }

  /** A viatjar cap a la missió `m` (o lliure, si ja no en queda cap). */
  private startTrip(m: Mission | null) {
    setStoryOver(season.done.includes('maw'));
    this.missionDef = null;
    this.mission = null;
    this.trip = m;
    this.removeBots();
    // (d'una missió deixada a mitges: les naus que hi feien una ruta, i el llum)
    this.setMovers([]);
    this.headlamp(false);
    this.resetRocks();
    for (const s of this.ships.filter((x) => x.equip === 'draga')) this.removeShip(s);
    this.weapons.clear();
    for (const [k, r] of Object.entries(this.world.routes)) {
      r.group.visible = false;
      if (k !== 'ferrum-corridor') r.reset();
    }
    this.route = null;
    this.pieces = null;
    for (const g of Object.values(this.world.pieces)) g.group.visible = false;
    this.completedAt = null;
    this.returning = false;
    this.mooredAt = null;
    // (si s'és aterrada en una plataforma, s'hi continua: p. ex. en acabar una missió al far)
    this.approach = false;
    this.control = null;
    this.hud.prompt(null);
    $('beaconbox').classList.add('hidden');
    this.buildCrew(null);
    if (m) {
      this.prepareScene(m);
      const act = actOf(season, m);
      $('mtitle').textContent = t('ui.game.trip.title', { mission: act ? `${missionName(m)} · ${actName(m, act)}` : missionName(m) });
      this.hud.objective(this.markObjective() ?? t('ui.game.trip.objective', { place: t(`places.${this.meet(m)}`) }));
      // (una missió llarga que es reprèn no torna a trucar: en arribar, la ràdio diu la de l'acte)
      if (m.call && !act) this.radio.say(m.callOwn && this.lentFor !== m.id ? m.callOwn : m.callReady && !whyNot(activeShip(season).cls, m.ship) ? m.callReady : m.call);
    } else {
      this.clearScene();
      $('mtitle').textContent = t('ui.game.trip.free');
      this.hud.objective(this.freeObjective());
    }
    // (a l'hangar, en acceptar o deixar una missió, encara no es vola: si no, una que comença aquí mateix arrencava amb
    // l'hangar obert, i la nau sortia del moll sense el raig)
    if (!this.hangar.isOpen) {
      this.state = 'game';
      this.input.reset();
    }
  }

  /** Sense missió acceptada: on hi ha feina (la història primer). */
  private freeObjective(): string {
    const mark = this.markObjective();
    if (mark) return mark;
    // (l'objectiu que segueixes, del quadern, mana)
    const o = followed(season);
    if (o) {
      const step = objectiveStep(season, o);
      return stateOf(season, o).given ? t('ui.notebook.hud', { step: step.text, title: objectiveTitle(o), count: progress(season, o) }) : `${step.text} · ${objectiveTitle(o)}`;
    }
    const h = nextStory(season);
    if (h?.station && boardOf(season, h.station).includes(h))
      return t('ui.game.free.story', { station: fromStation(h.station) });
    const n = Object.keys(STATIONS).reduce((a, e) => a + boardOf(season, e).length, 0);
    return n ? t(n === 1 ? 'ui.game.free.oneJob' : 'ui.game.free.manyJobs', { n }) : t('ui.game.free.allDone');
  }

  /** La missió s'acaba de debò (es cobra i surt el resum). */
  private finishMission() {
    this.returning = false;
    this.setMovers([]);
    this.headlamp(false);
    // (feta i cobrada: les guardes que encara et caçaven se'n van, que la nau que surt volant no la matin de seguida)
    this.retire(Infinity, true);
    this.completedAt = this.now;
    this.so.end();
  }

  private returnObjective() {
    return this.cls.size === 'large'
      ? t('ui.game.return.large', { how: this.howMid })
      : t('ui.game.return.small', { how: this.howMid });
  }

  /** De tornada: la plataforma (o, amb una nau gran, l'estació) més propera. */
  private nearestBase(): { pos: THREE.Vector3; label: string } | null {
    let best: { pos: THREE.Vector3; label: string } | null = null, bd = Infinity;
    for (const [id, e] of this.stationsNow()) {
      if (e.surface) continue;
      const pad = e.pads[0];
      const pos = this.cls.size === 'large' ? this.berthOf(id)?.pos : pad ? this.world.pads[pad]?.pos : undefined;
      const d = pos ? pos.distanceTo(this.player.pos) : Infinity;
      if (pos && d < bd) {
        bd = d;
        best = { pos, label: t('ui.game.return.base', { station: stationName(id) }) };
      }
    }
    return best;
  }

  private meet(m: Mission) {
    return m.meet ?? m.start.place;
  }

  // ─── El que la missió demana al món ────────────────────────────────────────────

  private host(): MissionHost {
    return {
      inZone: (id, whoId) => {
        const l = this.world.places[id];
        if (!l) return false;
        const who = whoId === 'player' ? [this.player] : this.ships.filter((s) => s.equip === 'junta');
        return who.some((s) => s.alive && s.pos.distanceTo(l.pos) < l.radius);
      },
      beaconLight: (id) => this.world.beacons[id]?.glowLight ?? 0,
      setBeaconLight: (id, v) => {
        const f = this.world.beacons[id];
        if (f) f.glowLight = THREE.MathUtils.clamp(v, 0, 100);
      },
      spawn: (type, from, tag, attitude) => this.spawn(type, from, tag, attitude),
      spawnNear: (type, distance, tag) => {
        // (les que ja l'han perduda se'n van: deixen lloc a les noves)
        for (const s of this.ships.filter((x) => x.equip === 'draga' && x.brain instanceof HunterBrain && x.brain.lost)) {
          this.effects.spawn(s.pos, '#ff6a5a', 20, 0.6, 1);
          this.removeShip(s);
        }
        const dir = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
        this.spawn(type, '', tag, 'attack', this.player.pos.clone().addScaledVector(dir, distance));
      },
      rocksIn: (place) => this.world.rocksIn(place),
      hunters: (tag) => this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === tag && ((s.brain instanceof HunterBrain && !s.brain.lost) || s.brain instanceof CutterBrain)).length,
      // (les guardes no compten: no es poden abatre; quan s'acaba la fase, se'n van)
      enemiesAlive: (tag) => this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === tag && s.kind !== 'guard' && !s.capped).length,
      capped: () => this.capped,
      beaconOut: (seconds) => {
        this.so.alarm();
        this.banner(t('ui.game.beaconOut'), seconds);
      },
      clearEnemies: () => {
        for (const s of this.ships.filter((x) => x.equip === 'draga')) {
          this.effects.spawn(s.pos, '#ff6a5a', 20, 0.6, 1);
          this.removeShip(s);
        }
        this.weapons.clear();
      },
      radio: (ids) => this.radio.say(ids, false, this.missionDef?.key),
      objective: (k) => this.hud.objective(k ? fill(t(k, { how: this.howMid })) ?? t(k, { how: this.howMid }) : null),
      reward: (r) => Object.assign(this.rewards, r),
      speed: () => this.player.speed,
      radioQuiet: () => !this.radio.busy,
      leaveFirst: (id) => {
        this.leavePlace = id;
      },
      completed: () => {
        // Ja a una base (aterrada o amarrada a una estació, també la de la vila a la superfície, o acabada d'acoblar a la
        // Cantimplora): s'acaba ara i es cobra aquí. Si no, cal tornar-hi (tasca 1105).
        const done = this.mission?.current?.doneWhen;
        // (tornant-hi des del diari, tampoc: s'acaba aquí, i el temps també)
        const toBase = this.landedStation() || this.mooredAt || findCond(done, 'dock') || this.missionDef?.simulator || this.missionDef?.corner || this.missionDef?.endsHere || this.sim?.replay;
        if (toBase) return this.finishMission();
        this.returning = true;
        // (si just t'havies enlairat d'una estació, la plataforma et torna a agafar de seguida: ara hi has de tornar)
        this.leavingFrom = null;
        this.so.phase();
        this.hud.banner(t('ui.game.return.banner'));
        this.bannerFins = this.now + 2.5;
        this.hud.objective(this.returnObjective());
      },
      rings: (id) => {
        const r = this.world.routes[id];
        return { passed: r?.passed ?? 0, total: r?.total ?? 0 };
      },
      showRoute: (id) => {
        for (const [k, r] of Object.entries(this.world.routes)) r.group.visible = k === id;
        this.route = id;
        const r = id ? this.world.routes[id] : undefined;
        // (cada vegada que comença la fase, de nou: si s'ha de tornar a fer, es torna a fer sencera)
        r?.reset();
        if (r) r.vmax = this.mission?.current?.maxSpeed ?? Infinity;
        if (r) r.viewer = this.player.pos;
      },
      pieces: (id) => {
        const g = this.world.pieces[id];
        return { taken: g?.taken ?? 0, total: g?.total ?? 0 };
      },
      showPieces: (id) => {
        // (una fase de corrent torna a començar amb totes les peces al seu lloc)
        if (id && this.mission?.current?.drift) this.world.pieces[id]?.reset();
        for (const [k, g] of Object.entries(this.world.pieces)) g.group.visible = k === id;
        this.pieces = id;
      },
      landedAt: (id, vel) => {
        const l = this.world.places[id];
        return !!l && this.player.alive && this.player.pos.distanceTo(l.pos) < l.radius && this.player.speed < vel;
      },
      berthed: (id) => (this.landedStation() ?? this.mooredAt) === id,
      docked: (ship) => this.hoses.get(ship)?.attached ?? 0,
      hidden: () => this.now - this.lastSeen,
      stunned: () => this.stunned,
      destroyed: (prefix) => {
        // (la torre de la Kessel és a la superfície de la Lluna Tèbia, no a l'espai)
        if (prefix === 'tower' && this.missionDef?.surface) return { doneCount: this.atm.sup?.towerDown ? 1 : 0, total: 1 };
        const bs = this.targets.filter((b) => b.def.id.startsWith(prefix));
        return { doneCount: bs.filter((b) => b.done).length, total: bs.length };
      },
      onSurface: (planet) => this.atm.inside && planet === this.atm.planet,
      // (`village`: la plataforma principal de la superfície; si no, una altra pel seu id: `aqua-saltworks`)
      landedSurface: (place) => (this.atm.inside ? (this.atm.sup?.onPadAt(place) ?? 0) : 0),
      newPhase: (run, all) => {
        if (this.mission && !TEST) statsFase(statsId(this.mission.def), this.mission.phase);
        this.lastSeen = this.now;
        this.stunned = 0;
        this.mooredAt = null;
        this.radio.dropStale();
        this.retire(run, all);
      },
      phaseDone: (f) => this.phaseDone(f),
      actReached: (k) => this.actReached(k),
      state: (k) => state[k],
      setState: (e) => {
        Object.assign(state, e);
        if ('cityWater' in e) this.world.setCityWater(e.cityWater);
        // (tornant-hi des del diari, només per a la prova: en sortir, l'estat torna a ser el d'abans; vegeu `simulate`)
        if (!this.sim?.replay) saveState();
      },
      hide: (id) => {
        const o = this.objects.get(id);
        if (!o) return;
        this.effects.spawn(o.obj.position, '#ffd166', 40, 0.8, 1.6);
        this.world.scene.remove(o.obj);
        this.objects.delete(id);
        delete this.world.places[id];
        if (this.tow?.id === id) this.tow = null;
      },
      hull: () => (this.player.alive ? this.player.hull / this.player.spec.hull : 0),
      repair: (f) => {
        const p = this.player;
        if (!p.alive) return;
        p.hull = Math.min(p.spec.hull, p.hull + f * p.spec.hull);
        this.effects.spawn(p.pos, '#9be8c8', 24, 0.5, 1);
      },
      headlamp: (on) => this.headlamp(on),
      cargo: (r) => {
        loadCargo(activeShip(season), r);
        saveSeasonFlag();
      },
      unload: (r) => {
        unloadCargo(activeShip(season), r);
        saveSeasonFlag();
      },
      cars: () => this.train?.length ?? 0,
      train: (n) => this.newTrain(n),
      notoriety: (k) => {
        addNotoriety(season, k);
        saveSeasonFlag();
      },
      tithe: (every) => {
        const n = takeTithe(activeShip(season), every);
        state['tithe'] = String(n);
        if (!this.sim?.replay) saveState();
        saveSeasonFlag();
      },
      arrived: (id) => !!this.movers.get(id)?.brain.arrived,
      spotted: (id) => this.moversSpotted.has(id),
      moverDistance: (id) => {
        const m = this.movers.get(id);
        return m?.ship.alive ? m.ship.pos.distanceTo(this.player.pos) : Infinity;
      },
      piecesLost: (id) => this.world.pieces[id]?.lost ?? 0,
      movers: (ms, again) => this.setMovers(ms, again),
      tow: (id) => {
        const o = id ? this.objects.get(id) : undefined;
        this.tow = id && o ? { id, attached: this.tow?.id === id ? this.tow.attached : o.obj.position.distanceTo(this.player.pos) < 90 } : null;
      },
      towing: (id) => this.tow?.id === id && this.tow.attached,
      alarmed: () => [...this.patrols.keys()].some((g) => g.alive && g.brain instanceof HunterBrain),
      board: (id) => this.boardObject(id),
      // (la decisió s'obre quan la ràdio calla, perquè es pugui sentir abans què passa)
      choice: (tr, done) => {
        this.pendingChoice = { tr, done };
      },
    };
  }

  /**
   * Fa sortir una nau de la Draga. `guard` és una guarda qualsevol: el grup es barreja sol (vegeu `guardClass`);
   * `guard-chaser`, `guard-leader`, `guard-ram` o `guard-sentry`, una de concreta.
   */
  private spawn(type: string, from: string, tag: number, attitude: 'attack' | 'watch' | 'patrol', at?: THREE.Vector3) {
    const l = at ? { pos: at, radius: 30 } : this.world.places[from]!;
    const kind: Kind = type.startsWith('guard') ? 'guard' : 'siphon';
    const asked = type.slice('guard-'.length) as GuardClass;
    const gc = kind !== 'guard' ? undefined : GUARD_CLASSES.includes(asked) ? asked
      : this.guardClass(from, this.ships.filter((x) => x.kind === 'guard' && x.equip === 'draga' && x.tag === tag).length);
    const s = makeShip(t(`ships.${kind === 'guard' ? 'guard' : type}.name`), kind, 'draga', this.missionDef?.ship.level ?? 1, gc);
    const p = l.pos.clone().add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(Math.min(l.radius, 200) * 2));
    s.place(p, kind === 'siphon' ? this.far.ringPos : this.player.pos);
    s.speed = s.spec.maxSpeed * 0.7;
    s.tag = tag;
    if (attitude === 'watch') {
      s.passive = true;
      s.brain = new WatchBrain();
    } else if (attitude === 'patrol') {
      const k = [...this.patrols.values()].length;
      const pt: PatrolGroup = { centre: l.pos.clone(), radius: l.radius, alt: (k % 3 - 1) * 70, k };
      this.patrols.set(s, pt);
      this.placePatrol(s, pt);
      const ang = k * 2.1;
      s.place(new THREE.Vector3(Math.cos(ang) * pt.radius, pt.alt, Math.sin(ang) * pt.radius).add(pt.centre), pt.centre);
    } else if (kind === 'siphon') s.brain = new SiphonBrain(this.far, p);
    else s.brain = this.huntress(this.player.pos);
    this.addShip(s);
    this.effects.spawn(p, '#ff6a5a', 40, 0.8, 1.5);
  }

  /**
   * Quina és la guarda `k` d'un grup (les que surten juntes): Sentinella, Escarabat, Martell (el cap de patrulla, si
   * són tres o més), i després una altra Sentinella, o un Ariet a la Draga i a la drassana; i torna a començar.
   */
  private guardClass(from: string, k: number): GuardClass {
    const heavy = /draga|shipyard/.test(from);
    return (['sentry', 'chaser', 'leader', heavy ? 'ram' : 'sentry', 'chaser', 'sentry'] as const)[k % 6]!;
  }

  /** Una guarda que caça. Si era de patrulla i et perd, torna a la patrulla. */
  private huntress(seen: THREE.Vector3) {
    return new HunterBrain(
      (x) => {
        const pt = this.patrols.get(x);
        if (pt) this.placePatrol(x, pt);
      },
      seen.clone(),
      this.now,
    );
  }

  private placePatrol(s: Ship, pt: PatrolGroup) {
    s.brain = new PatrolBrain(pt.centre, pt.radius, pt.alt, pt.k);
    // (el Martell veu de més lluny: la llanterna, més llarga)
    this.lanternOn(s, s.spec.sight ?? 1);
  }

  /** La llanterna d'una nau de la Kessel (el con de la vista), `scale` vegades la d'una guarda. */
  private lanternOn(s: Ship, scale: number) {
    if (!s.lantern) {
      const geo = new THREE.ConeGeometry(Math.tan(PatrolBrain.CON) * PatrolBrain.REACH, PatrolBrain.REACH, 20, 1, true);
      // La punta a la guarda, i el con obert cap endavant (-Z).
      geo.translate(0, -PatrolBrain.REACH / 2, 0);
      geo.rotateX(Math.PI / 2);
      const cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      cone.scale.setScalar(scale);
      s.obj.add(cone);
      s.lantern = cone;
    }
    s.lantern.visible = true;
    (s.lantern.material as THREE.MeshBasicMaterial).color.set('#ffe6a0');
  }

  /** Les guardes de les fases d'abans se'n van; amb `all`, també les patrulles i les que vigilen. */
  private retire(run: number, all = false) {
    for (const s of this.ships) {
      if (s.equip !== 'draga' || s.tag >= run || s.brain instanceof RetreatBrain) continue;
      if (!all && (s.passive || this.patrols.has(s))) continue;
      this.patrols.delete(s);
      if (s.lantern) s.lantern.visible = false;
      s.brain = new RetreatBrain(s.pos.clone().sub(this.player.pos).setY(0).normalize(), this.now);
      s.draining = false;
      if (s.beam) s.beam.visible = false;
    }
  }

  /** S'ha acabat una fase: si era una atracada, la nau es queda quieta a la plataforma; si era a la mànega, se'n deslliga. */
  private phaseDone(f: Phase) {
    const p = this.player;
    const at = findCond(f.doneWhen, 'land');
    if (!f.end) this.so.phase();
    if (at) {
      this.so.land();
      if (this.world.pads[at.land]) this.landed = { id: at.land, t: 0, gas0: null };
      else {
        const l = this.world.places[at.land];
        if (l) p.pos.lerp(l.pos, 0.6);
      }
      p.speed = 0;
      p.vel.set(0, 0, 0);
      this.input.throttle = 0;
      this.effects.spawn(p.pos, '#7ef0d0', 30, 0.8, 2);
    }
    if (findCond(f.doneWhen, 'dock')) {
      for (const m of this.hoses.values()) {
        if (m.attached === null) continue;
        m.release();
        p.pos.addScaledVector(m.dir, -6);
        p.speed = m.ship.speed;
      }
    }
  }

  /** On ha d'anar la guia de fase (la Juana): el lloc de la fase d'ara. */
  /**
   * El pilot automàtic (pilot.ts): si hi és, vola la nau de la jugadora en comptes de les tecles. Només el fa servir el
   * bot de les proves (proves/autopilot.js: `__vesper.autopilot = __vesper.makePilot()`).
   */
  autopilot: Pilot | null = null;

  /** Un pilot que vola la nau de la jugadora (la vista del joc que necessita). */
  makePilot(): Pilot {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const g = this;
    return new Pilot({
      get now() { return g.now; },
      get player() { return g.player; },
      get ships() { return g.ships; },
      get world() { return g.world; },
      get mission() { return g.mission; },
      get routeId() { return g.route; },
      get piecesId() { return g.pieces; },
      get hoses() { return g.hoses; },
      get objects() { return g.objects; },
      get tow() { return g.tow; },
      get targets() { return g.targets; },
      get canFire() { return g.canFire; },
      get cannons() { return g.cls.cannons > 0; },
      get abilities() { return g.cls.abilities; },
      get hasRay() { return g.hasRay; },
      mover: (id) => g.movers.get(id)?.ship ?? null,
      get rayLock() { return g.ray.held && g.ray.phase === 'lock'; },
      get landed() { return !!g.landed; },
      get choosing() { return g.state === 'choice'; },
      destination: () => g.currentDestination(),
      siphonInReach: () => !!g.siphonInReach(),
      surface: () => {
        const s = g.atm.inside ? g.atm.sup : null;
        if (!s) return null;
        // (la plataforma on la fase vol que aterris: la principal, o una altra, p. ex. les salines d'Aqua)
        const want = findCond(g.mission && !g.mission.done ? g.mission.current?.doneWhen : undefined, 'landSurface')?.landSurface;
        const other = want && want !== 'village' ? s.pads.find((q) => q.id === want) : undefined;
        if (other) return { grounded: s.onPadAt(other.id) > 0, pad: other.pos, towerCentre: s.towerCentre, towerDown: s.towerDown, rayLock: g.atm.rayLock };
        return { grounded: s.onPad > 0 || s.groundedAt !== null, pad: s.pad, towerCentre: s.towerCentre, towerDown: s.towerDown, rayLock: g.atm.rayLock };
      },
    });
  }

  private phaseTarget(): THREE.Vector3 | null {
    const c = this.mission?.current?.doneWhen;
    // (si cal aterrar, la guia s'espera per sobre de la plataforma, no a sobre)
    const pl = findCond(c, 'land') ? this.world.pads[findCond(c, 'land')!.land] : undefined;
    if (pl) return pl.pos.clone().addScaledVector(pl.up, 40);
    const id = this.mission?.measure?.place ?? findCond(c, 'zone')?.zone ?? findCond(c, 'land')?.land;
    const berth = this.berthWanted && this.berthPlace(this.berthWanted);
    if (berth) return berth.clone().add(new THREE.Vector3(0, 40, 0));
    return id ? (this.world.places[id]?.pos ?? null) : null;
  }

  // ─── Les decisions en ple vol ──────────────────────────────────────────────────

  private openChoice(tr: Choice, done: (i: number) => void) {
    this.state = 'choice';
    this.choiceEnd = done;
    this.choiceSel = 0;
    $('choiceq').textContent = t(tr.question);
    $('choiceops').replaceChildren(
      ...tr.options.map((o, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = `<kbd>${i + 1}</kbd> `;
        b.append(document.createTextNode(fill(t(o.text)) ?? t(o.text)));
        b.addEventListener('click', () => this.closeChoice(i));
        return b;
      }),
    );
    this.markChoice();
    $('choice').classList.remove('hidden');
    this.input.reset();
  }

  private markChoice() {
    [...$('choiceops').children].forEach((b, i) => b.classList.toggle('sel', i === this.choiceSel));
  }

  closeChoice(i: number) {
    if (this.state !== 'choice' || !this.choiceEnd) return;
    $('choice').classList.add('hidden');
    this.state = 'game';
    const done = this.choiceEnd;
    this.choiceEnd = null;
    this.input.reset();
    done(i);
  }

  private stepChoice() {
    const f = this.autopilot ? this.autopilot.frame() : this.input.read(0);
    const n = $('choiceops').children.length;
    const now = performance.now() / 1000;
    if (Math.abs(f.pitch) > 0.5 && now > this.choiceNext) {
      this.choiceSel = (this.choiceSel + (f.pitch > 0 ? n - 1 : 1)) % n;
      this.choiceNext = now + 0.3;
      this.markChoice();
    }
    if (f.interact) this.closeChoice(this.choiceSel);
  }

  // ─── Menús ─────────────────────────────────────────────────────────────────────

  /** Una partida nova: encara no s'ha fet res ni s'ha volat enlloc. */
  private get newGame() {
    return !season.done.length && !season.pos && !season.station;
  }

  private buildMenus() {
    // La que has acceptat; si no n'hi ha, la de la història que toca.
    const m = TEST ?? this.acceptedMission ?? (this.newGame ? MISSIONS[0]! : nextStory(season));
    if (TEST) {
      $('menusub').textContent = t('ui.game.menu.testSub', { mission: missionName(TEST) });
      $('go').textContent = t('ui.game.menu.fly');
      $('restart').textContent = t('ui.game.menu.backToSeason');
      $('logmenu').classList.add('hidden');
    } else {
      // Una partida nova: la portada neta (el títol, «Comença» i l'idioma). La resta (la missió, el diari, tornar a
      // començar, provar missions) surt quan ja s'ha jugat. Els controls, sempre plegats: també surten a la pausa.
      const fresh = this.newGame;
      $('menu').classList.toggle('fresh', fresh);
      // (la temporada 2 continua la partida de la 1: un cop vist el final de «La gola»)
      $('menusub').textContent = t(fresh ? 'ui.game.menu.freshSub' : season.done.includes('maw') && season.finalSeen ? 'ui.game.menu.sub2' : 'ui.game.menu.sub');
      $('go').textContent = this.newGame ? t('ui.game.menu.start') : t('ui.game.menu.continue');
      renderLog($('log'), season);
    }
    const acc = m && m === this.acceptedMission;
    // (sense missió acceptada, si al quadern hi ha un objectiu, és el que toca)
    const o = TEST || acc || this.newGame ? null : followed(season);
    if (o) {
      $('menutitle').textContent = t('ui.game.menu.notebook', { title: objectiveTitle(o) });
      $('menusummary').textContent = objectiveStep(season, o).text;
    } else $('menutitle').textContent = m
      ? TEST
        ? missionName(m)
        : t(acc || this.newGame ? 'ui.game.menu.now' : 'ui.game.menu.story', { mission: missionName(m) })
      : t('ui.game.menu.seasonEnd');
    if (!o) $('menusummary').textContent = m
      ? `${missionText(season, m, 'summary')}${!TEST && !acc && !this.newGame && m.station ? t('ui.game.menu.atBoard', { station: fromStation(m.station) }) : ''}`
      : t('ui.game.menu.allDone');
    $('seats').innerHTML = (m?.slots ?? [])
      .map((c) => `<span>${t('ui.game.menu.seat', { role: ROLES[c.role] ?? c.role, who: c.bot ? t('ui.game.menu.bot', { name: character(c.bot)?.name ?? c.bot }) : t('ui.game.youInSeat') })}</span>`)
      .join('');
    $('missions').replaceChildren(
      ...[...MISSIONS.filter((x) => !x.generated), ...DAILY].map((x) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = missionName(x);
        b.setAttribute('aria-pressed', String(x === TEST));
        b.addEventListener('click', () => {
          location.search = keepLang(`?mission=${x.id}`);
        });
        return b;
      }),
    );
    addEventListener('keydown', (e) => {
      if (this.state !== 'choice') return;
      const k = Number(e.key);
      if (k >= 1 && k <= $('choiceops').children.length) this.closeChoice(k - 1);
    });
    $('controls').innerHTML = CONTROLS_HTML;
    $('controls2').innerHTML = CONTROLS_HTML;
    this.paintQuality();
    this.paintLangs();
    paintFlight();
    // (canviar de mode volant: es diu, i l'assistència s'engega a poc a poc, vegeu `Ship.update`)
    flight.onChange(() => {
      if (this.state !== 'game') return;
      this.so.click();
      this.hud.banner(t(`ui.game.flight.${this.flightMode}`));
      this.bannerFins = this.now + 2;
    });
    // (la pantalla completa, amb el clic: el navegador només la deixa demanar just després d'un gest; vegeu pantalla.ts)
    $('go').addEventListener('click', () => {
      pantallaCompleta();
      this.start();
    });
    // «Història»: el món de Vesper, joc per joc.
    $('historiamenu').textContent = nomHistoria(LANG);
    $('historiamenu').addEventListener('click', () => obreHistoria(LANG, () => $('historiamenu').focus({ preventScroll: true })));
    // Tornar a mirar la intro, des del menú (i en acabar, al menú).
    $('introvoice').addEventListener('click', () => {
      $('menu').classList.add('hidden');
      this.intro.play(() => $('menu').classList.remove('hidden'));
    });
    // La de la temporada 2, si ja s'ha vist (o si es va començar la temporada abans que hi fos).
    $('introvoice2').classList.toggle('hidden', TEST !== null || !(season.intro2Seen || season.done.includes(SEASON2_FIRST)));
    $('introvoice2').addEventListener('click', () => {
      $('menu').classList.add('hidden');
      this.intro.play(() => $('menu').classList.remove('hidden'), INTRO2);
    });
    // I el final de la temporada, si ja s'ha vist.
    $('finalvoice').classList.toggle('hidden', TEST !== null || !season.finalSeen);
    $('finalvoice2').classList.toggle('hidden', TEST !== null || !season.final2Seen);
    $('finalvoice2').addEventListener('click', () => {
      $('menu').classList.add('hidden');
      this.intro.play(() => $('menu').classList.remove('hidden'), FINAL2);
    });
    $('finalvoice').addEventListener('click', () => {
      $('menu').classList.add('hidden');
      this.intro.play(() => $('menu').classList.remove('hidden'), FINAL);
    });
    $('restart').addEventListener('click', () => {
      if (TEST) {
        location.search = keepLang('');
        return;
      }
      if (!confirm(t(accountNow().status === 'none' ? 'ui.game.menu.confirmRestart' : 'ui.game.menu.confirmRestartAccount'))) return;
      localStorage.removeItem(SEASON_KEY);
      localStorage.removeItem(STATE_KEY);
      location.reload();
    });
    $('continua').addEventListener('click', () => this.togglePause());
    $('obj').addEventListener('click', () => this.hud.openObjective());
    $('optsound').addEventListener('click', () => {
      this.so.toggleMute();
      this.paintOptions();
    });
    $('optinvert').addEventListener('click', () => {
      this.input.toggleInvert();
      this.paintOptions();
    });
    $('fullscreen').addEventListener('click', () => {
      pantallaCompleta();
      $('fullscreen').classList.add('hidden');
    });
    // Al mòbil: apaïsat i a pantalla completa (vegeu pantalla.ts)
    preparaMobil({
      volant: () => this.state === 'game' && !this.hangar.isOpen,
      enPausa: () => this.state === 'pause',
      pausa: () => this.togglePause(),
    });
    recuperaTeclat(() => this.state !== 'menu');
    // Si se surt de la pantalla completa en ple vol (Esc, a Firefox i Safari), es fa la pausa.
    enSortir(() => {
      if (this.state === 'game') this.togglePause();
    });
    // Informa d'un error o una idea (tasca 1053): des de la pausa i des del menú.
    preparaInforme({
      context: () => this.reportContext(),
      llenc: () => {
        this.post.render(this.world.scene, this.camera); // (el buffer de WebGL es buida després de cada quadre)
        return this.renderer.domElement;
      },
    });
    // (dues partides diferents: es pregunta al menú i a l'hangar, mai en ple vol)
    prepareAccount(() => !TEST && (this.state === 'menu' || this.hangar.isOpen));
    for (const id of ['reportpause', 'reportmenu']) $(id).addEventListener('click', () => obreInforme());
    $('tpause').addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.togglePause();
    });
    $('back').addEventListener('click', () => {
      location.search = keepLang('');
    });
    $('next').addEventListener('click', () => this.continueTrip());
    $('retry').addEventListener('click', () => {
      const m = this.missionDef;
      if (!m) return;
      $('end').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.radio.clear();
      this.state = 'game';
      this.fly(m, true);
    });
    $('nextsim').addEventListener('click', () => {
      const m = SIMS.find((x) => x.id === $('nextsim').dataset.id);
      if (!m || !this.sim) return;
      $('end').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.radio.clear();
      this.state = 'game';
      this.fly(m, true);
    });
    $('exitsim').addEventListener('click', () => this.leaveSimulator());
    $('rskip').addEventListener('pointerdown', (e) => e.stopPropagation());
    $('rskip').addEventListener('click', () => {
      if (this.sim?.replay) this.radio.skip();
    });
    $('leavemission').addEventListener('click', () => this.leaveMission());
    $('cancelmission').addEventListener('click', () => this.abandonMission());
    $('rescue').addEventListener('click', () => this.rescue());
    // A la pausa: tornar a començar la missió d'ara (des del seu lloc d'inici), o tornar al menú.
    $('restartmission').addEventListener('click', () => {
      const m = this.missionDef;
      if (!m || this.state !== 'pause') return;
      this.so.pause(false);
      $('pause').classList.add('hidden');
      this.radio.clear();
      this.state = 'game';
      this.input.reset();
      this.fly(m, true);
    });
    $('tomenu').addEventListener('click', () => {
      location.search = keepLang(TEST ? location.search : '');
    });
  }

  /** Un bot de la tripulació: la seva nau, al seu lloc al costat de la jugadora (o, si arriba més tard, `far` enrere). */
  private spawnBot(c: Slot, m: Mission, guideRoute: string | undefined, look: THREE.Vector3, far = 0) {
    if (!c.bot || !BOTS.includes(c.bot)) return;
    const p = this.player;
    const nameText = character(c.bot)?.name ?? c.bot;
    // (la Bru, amb una nau de la flota: l'Escarabat)
    const own = c.bot === 'bru' ? CLASSES[c.ship ?? 'beetle'] : undefined;
    const ship = own ? makeShip(nameText, 'juana', 'junta', m.ship.level) : makeShip(c.ship ? t('ui.game.botShip', { ship: t(`ships.${c.ship}.name`), name: nameText }) : nameText, (c.ship ?? c.bot) as Kind, 'junta', m.ship.level);
    if (own) ship.equipModules(shipModel(own.model, own.scale, own.flame, [], []), shipSpec(c.ship ?? 'beetle', []).spec);
    // La guia surt una mica davant, per marcar el camí (si és la Cantimplora, d'on acabes de sortir, més lluny).
    const slot = c.role === 'guide' ? new THREE.Vector3(10, 4, c.ship === 'cantimplora' ? -90 : -70) : BOT_SLOTS[c.bot]!;
    ship.brain =
      c.role === 'guide' && guideRoute && this.world.routes[guideRoute]
        ? new GuideBrain(this.world.routes[guideRoute]!)
        : c.follow === 'phase'
          ? new PhaseGuideBrain(() => this.phaseTarget())
          : new EscortBrain(slot);
    ship.place(slot.clone().applyQuaternion(p.obj.quaternion).add(p.pos), look);
    ship.speed = 40;
    this.addShip(ship);
    this.bots.set(c.bot, { ship, role: c.role, back: null });
    if (far) ship.place(ship.pos.clone().addScaledVector(p.forward(), -far), look);
  }

  /** Els bots que arriben a mitja missió (`Slot.joins`): quan comença la seva fase, els crides i vénen (tasca 953). */
  private joinBots() {
    const m = this.missionDef, r = this.mission;
    if (!m || !r || r.done) return;
    for (const c of m.slots) {
      if (!c.joins || !c.bot || this.bots.has(c.bot)) continue;
      const at = m.phases.findIndex((f) => f.id === c.joins);
      if (at < 0 || r.phase < at) continue;
      const p = this.player;
      this.spawnBot(c, m, undefined, p.pos.clone().addScaledVector(p.forward(), 100), 260);
      if (c.radio) this.radio.say(c.radio);
      this.buildCrew(m);
    }
  }

  private buildCrew(m: Mission | null) {
    // (els que arriben més tard, quan hi són)
    const cad = (m?.slots ?? [{ role: 'pilot', bot: null }]).filter((c: Slot) => !c.joins || (c.bot && this.bots.has(c.bot)));
    $('crew').innerHTML = cad
      .map((c) => `<div id="crew-${c.bot ?? 'tu'}"><span class="dot" style="--k:${c.bot ? character(c.bot)?.color : '#ffffff'}"></span><b>${ROLES[c.role] ?? c.role}</b><span>${c.bot ? character(c.bot)?.name : t('ui.game.you')}</span>${c.role === 'shield' ? `<em>${t('ui.game.crewShield')}</em>` : ''}</div>`)
      .join('');
  }

  /**
   * Del menú. En una prova, la missió. A la temporada: si és nova, la sala de la primera missió (i la missió); si
   * t'havies quedat en un hangar, hi tornes; si no, on era la nau.
   */
  /** La intro ja s'ha vist en aquesta sessió (per no tornar-la a fer en tornar al menú i començar). */
  private introView = false;
  readonly intro = new Intro();
  private pres: Presentation | null = null;
  private presT = 0;
  /** Les missions que ja s'han presentat en aquesta sessió (a la temporada, també `season.presented`). */
  private readonly presented = new Set<string>();

  private wasPresented(m: Mission) {
    return this.presented.has(m.id) || (!TEST && !!season.presented?.includes(m.id));
  }

  /**
   * Presenta la missió `m` (uns segons de càmera cap al lloc on va, amb el títol) i després fa `then`. Només el primer
   * cop; els racons no (s'hi entra volant).
   */
  private present(m: Mission, then: () => void) {
    if (this.wasPresented(m) || m.corner || !this.draw) return then();
    const shot = this.presentationShot(m);
    this.presented.add(m.id);
    if (!shot) return then();
    if (!TEST) {
      (season.presented ??= []).push(m.id);
      saveSeasonFlag();
    }
    this.pres ??= new Presentation(this.camera, this.world.scene, $('pres'));
    this.state = 'presentation';
    this.presT = 0;
    document.body.classList.add('presenting');
    this.pres.play(shot, () => {
      document.body.classList.remove('presenting');
      this.state = 'game';
      this.input.reset();
      // (el compte enrere de l'inici comença ara: durant la presentació, el temps del joc no corre)
      this.camera.position.copy(this.player.pos).addScaledVector(this.player.forward(), -80).add(new THREE.Vector3(0, 30, 0));
      this.camera.lookAt(this.player.pos);
      then();
    });
  }

  /** On mira la presentació d'una missió, i què s'hi veu. */
  private presentationShot(m: Mission): Shot | null {
    const id = m.presentation?.place ?? m.start.facing;
    // (`player`: la teva nau, on comences; per als reptes on no hi ha res més a veure fins que no comencen)
    const place = id === 'player' ? { pos: this.player.pos, radius: 40 } : this.world.places[id];
    if (!place) return null;
    const target = place.pos.clone();
    // (un far: el llum, no el peu)
    const beacon = this.world.beacons[id];
    if (beacon) beacon.lamp(target);
    // (la nau: segons la seva mida, que la Tortuga és molt més grossa que la Falzia)
    const shipR = id === 'player' ? new THREE.Box3().setFromObject(this.player.obj).getBoundingSphere(new THREE.Sphere()).radius : 0;
    const size = m.presentation?.size ?? (shipR ? Math.max(18, shipR * 1.6) : Math.min(250, Math.max(60, place.radius * 0.6)));
    const props: THREE.Object3D[] = [];
    // El que hi trobaràs: la primera onada de la Draga (les xucladores, si n'hi ha, xuclant el far).
    const wave = m.phases.flatMap((f) => f.waves ?? [])[0];
    const right = new THREE.Vector3().crossVectors(target.clone().sub(this.camera.position).normalize(), new THREE.Vector3(0, 1, 0)).normalize();
    let k = 0;
    for (const [type, n] of Object.entries(wave?.ships ?? {})) {
      const kind: Kind = type.startsWith('guard') ? 'guard' : 'siphon';
      for (let i = 0; i < Math.min(3, n); i++, k++) {
        const s = makeShip(t(`ships.${kind}.name`), kind, 'draga', m.ship.level, kind === 'guard' ? 'sentry' : undefined);
        const a = k * 2.1 + 0.6;
        const off = new THREE.Vector3(Math.cos(a), 0.35 + 0.25 * Math.sin(a * 1.7), Math.sin(a));
        if (kind === 'siphon' && beacon && s.beam) {
          const beam = s.beam;
          const pos = target.clone().addScaledVector(off.normalize(), 46);
          s.place(pos, target);
          s.obj.updateMatrixWorld(true);
          const mouth = s.mouth?.getWorldPosition(new THREE.Vector3()) ?? pos;
          const d = target.clone().sub(mouth);
          const len = Math.max(1, d.length() - 6);
          const h = (beam.geometry as THREE.CylinderGeometry).parameters?.height ?? 1;
          beam.visible = true;
          beam.position.copy(mouth).addScaledVector(d.normalize(), len / 2);
          beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
          beam.scale.set(1, len / h, 1);
          props.push(s.obj, beam);
        } else {
          const pos = target.clone().addScaledVector(off.normalize(), size * 0.9).addScaledVector(right, size * 0.3);
          s.place(pos, pos.clone().add(right.clone().multiplyScalar(-100)));
          props.push(s.obj);
        }
      }
    }
    const station = m.station ? STATIONS[m.station] : undefined;
    const kicker = m.simulator
      ? t('ui.game.presentation.sim')
      : isJob(m)
        ? station ? t('ui.game.presentation.jobAt', { station: stationName(m.station!) }) : t('ui.season.job')
        : t('ui.game.presentation.story', { n: storyNumber(m) });
    const line = has(missionKey(m.id, 'tagline')) ? missionText(season, m, 'tagline') : undefined;
    return { target, size, kicker, title: t(missionKey(m.id, 'title')), line, props };
  }

  start() {
    $('menu').classList.add('hidden');
    // (si encara falten models, s'espera amb la barra; la intro d'una partida nova no els necessita)
    if (this.rest && (this.introView || !this.newGame)) {
      document.body.classList.add('carregant');
      // (amb la connexió penjada no s'espera per sempre: es vola amb formes simples, com si un model no hagués carregat)
      void Promise.race([this.rest, new Promise((r) => setTimeout(r, REST_MAX_MS))]).then(() => {
        this.completeWorld();
        document.body.classList.remove('carregant');
        this.start();
      });
      return;
    }
    $('hud').classList.remove('hidden');
    if (TEST_SURFACE) {
      this.startTrip(null);
      this.atm.enter();
      return;
    }
    if (!TEST) statsJuga(this.newGame);
    // (es va tancar la pàgina amb el Tresorer agafat a mitja missió: la missió es torna a començar, i la nau, també)
    if (!TEST) this.unboard();
    if (!TEST && this.newGame) season.accepted = MISSIONS[0]!.id;
    this.worldTargetsState();
    // (es va tancar la pàgina al resum de l'última missió, abans de veure el final de la temporada)
    if (!TEST && this.finaleNow()) return this.continueTrip();
    const m = TEST ?? this.acceptedMission;
    // Una partida nova comença amb la intro (el vídeo), que acaba amb la Bessona sortint del Moll 7: i es continua
    // volant, a la primera missió. El primer hangar és el del far, en acabar-la (amb l'indicatiu i el regal de la Vet).
    // (si la primera missió es va quedar a mitges, p. ex. en recarregar la pàgina, es torna a començar: anar a buscar la
    // Cantimplora, lluny, no s'entén)
    const first = !TEST && m === MISSIONS[0] && !season.done.length && !season.station;
    if (first && m) {
      if (this.newGame && !this.introView) {
        this.introView = true;
        $('hud').classList.add('hidden');
        this.state = 'intro';
        this.intro.play(() => this.start());
        return;
      }
      this.introView = true;
      this.state = 'game';
      this.input.reset();
      this.startTrip(m);
      this.fly(m, true);
      // (ja s'ha volat: si es recarrega, ja no és una partida nova, i la intro no torna a sortir)
      season.pos = [this.player.pos.x, this.player.pos.y, this.player.pos.z];
      saveSeasonFlag();
      return;
    }
    if (TEST) return this.fly(TEST, true);
    const p = this.player;
    // T'havies quedat en un hangar: hi tornes, aterrada a la plataforma.
    const est = season.station ? STATIONS[season.station] : undefined;
    if (est?.surface) {
      this.startTrip(m);
      this.atm.enterOnPad(est.surface);
      this.openHangar(season.station!);
      return;
    }
    const pad = est?.pads[0];
    const pl = pad ? this.world.pads[pad] : undefined;
    if (est && pad && pl) {
      this.startTrip(m);
      this.landAt(pad);
      this.openHangar(season.station!);
      return;
    }
    // Si no, on era la nau, mirant cap on cal anar.
    if (season.pos) p.place(new THREE.Vector3(...season.pos), m ? this.world.places[this.meet(m)]!.pos : this.far.ringPos);
    else p.place(this.world.places['ferrum-beacon-respawn']!.pos, m ? this.world.places[this.meet(m)]!.pos : this.far.ringPos);
    p.speed = 30;
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 30, 80));
    this.startTrip(m);
  }

  /** A volar: comença una missió a l'espai, al seu lloc d'inici. */
  fly(m: Mission, place: boolean) {
    if (!this.sim || this.sim.replay) this.unboard();
    // A la prova d'una missió (?mission=), si la nau activa no la pot fer, se'n pren una que sí (p. ex. la Vespa per al Fibló).
    if (TEST === m && whyNot(activeShip(season).cls, m.ship)) {
      const ok = season.fleet.find((n) => !whyNot(n.cls, m.ship)) ?? newShip(season, m.ship?.classes?.[0] ?? Object.keys(CLASSES).find((k) => !whyNot(k, m.ship))!, null);
      season.active = ok.id;
      this.equipShip();
    }
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    if (place) this.cleanSlate();
    this.startMission(m, place);
    this.camera.position.copy(this.player.pos).add(new THREE.Vector3(0, 30, 80));
    if (place) this.present(m, () => {});
  }

  /**
   * Abans de començar una missió des de l'inici (també «Torna a començar la missió» i «Torna-hi»): fora les guardes i els
   * trets que quedaven, i la nau, sencera i a l'espai. Les onades d'una missió nova es tornen a comptar des de zero: si hi
   * quedessin guardes d'abans, semblarien de la fase d'ara i no marxarien (`retire`).
   */
  private cleanSlate() {
    this.atm.quit();
    for (const s of this.ships.filter((x) => x.equip === 'draga')) this.removeShip(s);
    this.weapons.clear();
    this.control = null;
    this.attacked = this.viewAgo = -999;
    if (this.capsule) {
      this.world.scene.remove(this.capsule.mesh);
      this.capsule = null;
      this.captured = false;
    }
    this.player.revive();
  }

  /** El que el joc sap de la partida, per a un informe: on és, què fa i amb què. */
  private reportContext(): Record<string, unknown> {
    const m = this.missionDef;
    const p = this.player.pos;
    return {
      version,
      lang: LANG,
      state: this.state,
      mission: m?.id ?? null,
      phase: this.mission?.current?.id ?? null,
      phaseSeconds: this.mission ? Math.round(this.mission.phaseTime) : null,
      act: m?.acts ? actOf(season, m) : null,
      sim: this.sim ? `${this.sim.station}/${this.sim.cls}` : null,
      trip: this.trip?.id ?? null,
      landed: this.landed?.id ?? null,
      ship: this.sim?.cls ?? activeShip(season).cls,
      pos: [p.x, p.y, p.z].map((v) => Math.round(v * 10) / 10),
      graphics: `${quality.mode}/${quality.level}`,
      screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      browser: navigator.userAgent,
      site: location.hostname,
      test: TEST?.id ?? null,
    };
  }

  togglePause() {
    if (this.state === 'game') {
      this.state = 'pause';
      this.so.pause(true);
      $('pause').classList.remove('hidden');
      this.paintRadioLog();
      this.paintOptions();
      $('exitsim').classList.toggle('hidden', !this.sim);
      $('fullscreen').classList.toggle('hidden', !disponible() || dins());
      $('restartmission').classList.toggle('hidden', !this.missionDef || !this.mission || this.completedAt !== null);
      $('rescue-box').classList.toggle('hidden', !this.waterOn() || !empty(season, activeShip(season)) || this.atm.inside);
      const cancel = $('cancelmission');
      cancel.classList.toggle('hidden', !this.canCancel);
      delete cancel.dataset.sure;
      if (this.canCancel) cancel.textContent = t('ui.page.pause.cancelMission', { station: toStation(this.cancelBase) });
      const m = this.missionDef;
      const leave = $('leavemission');
      leave.classList.toggle('hidden', !m?.acts || !!this.sim || !!TEST || this.completedAt !== null);
      if (m?.acts && this.mission) {
        const k = actOf(season, m);
        leave.textContent = t('ui.page.pause.leaveMission', { act: actName(m, k) });
      }
    } else if (this.state === 'pause') {
      this.state = 'game';
      this.so.pause(false);
      $('pause').classList.add('hidden');
      this.input.reset();
    }
  }

  /** A la pausa, les últimes línies de la ràdio (la més nova a dalt), per llegir-les amb calma. */
  private paintRadioLog() {
    const box = $('pauseradio');
    const said = this.radio.said;
    box.classList.toggle('hidden', !said.length);
    // (amb ràdio per llegir, els controls es pleguen perquè la pausa hi càpiga)
    ($('ctrlpause') as HTMLDetailsElement).open = !said.length;
    const list = $('pauseradiolist');
    list.replaceChildren(
      ...said
        .slice()
        .reverse()
        .map((l) => {
          const li = document.createElement('li');
          const b = document.createElement('b');
          b.textContent = l.who;
          b.style.color = l.color;
          li.append(b, document.createTextNode(l.text));
          return li;
        }),
    );
    list.scrollTop = 0;
  }

  /** Els botons de l'idioma, al menú: cadascun amb el seu nom en el seu idioma. Si només n'hi ha un, no hi surt. */
  private paintLangs() {
    const box = $('langbtns');
    box.parentElement!.classList.toggle('hidden', LANGS.length < 2);
    box.replaceChildren();
    for (const l of LANGS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.lang = l;
      b.className = `qbtn${l === LANG ? ' on' : ''}`;
      b.textContent = langName(l);
      b.setAttribute('aria-pressed', String(l === LANG));
      b.addEventListener('click', () => setLang(l));
      box.append(b);
    }
  }

  /** El so i l'eix vertical, a la pausa (al teclat també són N i Y; a la pantalla tàctil, només aquí). */
  private paintOptions() {
    for (const [id, on] of [['sound', !this.so.muted], ['invert', this.input.invert]] as const) {
      const b = $(`opt${id}`);
      b.textContent = t(`ui.page.pause.${id}.${on ? 'on' : 'off'}`);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  /** Els botons de la qualitat gràfica, a la pausa: Auto (i el nivell d'ara), Baixa, Mitjana, Alta. */
  private paintQuality() {
    const box = $('qualitybtns');
    box.replaceChildren();
    for (const m of ['auto', ...LEVELS] as QualityMode[]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `qbtn${quality.mode === m ? ' on' : ''}`;
      b.textContent = t(`ui.page.pause.qualityLevel.${m}`);
      b.addEventListener('click', () => {
        quality.choose(m);
        this.paintQuality();
      });
      box.append(b);
    }
    const now = t(`ui.page.pause.qualityLevel.${quality.level}`);
    const aa = quality.spec.antialias !== quality.startSpec.antialias || quality.spec.anisotropy !== quality.startSpec.anisotropy;
    $('qualitynote').textContent = [quality.mode === 'auto' ? t('ui.page.pause.qualityNow', { level: now }) : '', aa ? t('ui.page.pause.qualityReload') : ''].filter(Boolean).join(' ');
  }

  private resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const t0 = performance.now();
    // (els fotogrames de vol, per a la qualitat automàtica: vegeu quality.ts)
    if (this.state === 'game' && !this.hangar.isOpen && document.visibilityState === 'visible') quality.measure((t0 - this.last) / 1000);
    const dt = Math.min(0.05, (t0 - this.last) / 1000);
    this.last = t0;
    this.step(dt);
    requestAnimationFrame(() => this.frame());
  }

  // ─── Un pas del joc ────────────────────────────────────────────────────────────

  /** Un pas del joc (també el criden les proves, amb `__vesper.step`; `draw` false hi va més de pressa). */
  step(dt: number, draw = true) {
    this.draw = draw;
    this.dtFrame = dt;
    if (draw) this.warmUp();
    if (this.state === 'menu') {
      this.menuT += dt;
      const a = this.menuT * 0.06;
      this.camera.position.set(Math.sin(a) * 260, 70 + Math.sin(a * 0.7) * 30, Math.cos(a) * 260);
      this.camera.lookAt(0, 20, 0);
      this.world.update(dt, this.menuT, this.camera);
      this.post.mood = {};
      if (this.draw) {
        const first = this.warmDraw.shift(), undo = first && drawUnseen(this.world.scene, first);
        this.post.render(this.world.scene, this.camera);
        undo?.();
      }
      return;
    }
    if (this.state === 'presentation' && this.pres) {
      this.so.continuous(null);
      const f = this.input.read(0);
      if (f.pause || f.fire) this.pres.skip();
      this.presT += dt;
      this.world.update(dt, this.now + this.presT, this.camera);
      this.post.mood = {};
      if (this.pres.step(dt) && this.draw) this.post.render(this.world.scene, this.camera);
      return;
    }
    if (this.state !== 'game') {
      this.so.continuous(null);
      if (this.state === 'pause' && this.input.read(0).pause && !acabaDeSortir()) this.togglePause();
      if (this.state === 'choice') this.stepChoice();
      // (amb l'hangar obert no es pinta: el tapa tot, i el pinta el seu renderer; dibuixar-hi l'espai a sota no es veu i
      // fa treballar la GPU de franc)
      if (this.draw && !this.hangar.isOpen) this.post.render(this.atm.scene ?? this.world.scene, this.camera);
      return;
    }
    // Un viatge cap a una missió que encara no s'ha presentat (en continuar des del menú, o després d'una altra missió):
    // abans de volar-hi, la presentació.
    const tm = this.trip;
    if (tm && !this.mission && !this.atm.inside && !this.hangar.isOpen && !this.wasPresented(tm)) {
      this.present(tm, () => {});
      if (this.state !== 'game') return;
    }
    const f = this.autopilot ? this.autopilot.frame() : this.input.read(dt);
    if (f.pause) {
      this.togglePause();
      return;
    }
    // (tornant a jugar una missió feta, els diàlegs ja els coneixes: es poden saltar)
    if (f.skip && this.sim?.replay) this.radio.skip();
    if (f.map) {
      this.map.toggle();
      this.so.click();
    }
    this.now += dt;
    const now = this.now, p = this.player;
    this.post.mood = this.mood();
    if (this.atm.inside) {
      // (a la superfície també avança la missió, si és de les que hi baixen)
      if (this.mission && this.completedAt === null) this.mission.update(dt);
      // (i s'hi pot decidir: la decisió s'obre quan la ràdio calla, com a l'espai)
      if (this.pendingChoice && !this.radio.busy) {
        const pt = this.pendingChoice;
        this.pendingChoice = null;
        this.openChoice(pt.tr, pt.done);
      }
      this.cargoStep();
      this.flightStep();
      // (i s'hi pot acabar: de tornada, a la plataforma de la vila)
      if (this.mission && this.completedAt !== null && now > this.completedAt + 2 && !this.radio.busy) this.end();
      if (this.bannerFins && now > this.bannerFins) {
        this.bannerFins = 0;
        this.hud.banner(null);
      }
      this.atm.step(dt, f, now, this.draw ? this.post : null);
      return this.touchStep();
    }

    if (p.alive) Object.assign(p.controls, { pitch: f.pitch, yaw: f.yaw, roll: f.roll, throttle: f.throttle, boost: f.boost, fire: false, strafeX: f.strafeX, strafeY: f.strafeY, steady: f.steady });
    const account = this.countdownUntil > now;
    if (account) {
      Object.assign(p.controls, { pitch: 0, yaw: 0, roll: 0, boost: false, strafeX: 0, strafeY: 0, steady: false });
      f.fire = f.cruise = false;
      const n = Math.ceil(this.countdownUntil - now);
      const mouse = this.input.mouseSteer && this.input.device === 'keyboard';
      this.hud.banner(mouse ? t('ui.game.countdown.mouse', { n }) : `${n}`);
    } else if (this.countdownUntil) {
      this.countdownUntil = 0;
      this.hud.banner(null);
    }
    // Després del compte enrere, mentre el ratolí no ha passat pel centre, la nau no hi gira: el rètol ho recorda.
    const held = !account && this.input.mouseHeld && this.input.mouseSteer && this.input.device === 'keyboard';
    if (held && !this.bannerFins && !this.heldBanner) {
      this.hud.banner(t('ui.game.countdown.center'));
      this.heldBanner = true;
    } else if (!held && this.heldBanner) {
      if (!this.bannerFins) this.hud.banner(null);
      this.heldBanner = false;
    }
    this.updateCruise(f.cruise, f.throttle);
    if (f.flight) {
      // (una lliçó que força el mode, la del vol lliure del simulador: no es canvia, i es diu)
      if (this.missionDef?.flight) {
        this.hud.banner(t('ui.game.flight.forced', { mode: t(`ui.page.flight.${this.missionDef.flight}`) }));
        this.bannerFins = this.now + 2;
      } else flight.toggle();
    }
    this.hintResume();
    if (this.approach) p.controls.boost = false;
    // (en vol lliure, el raig no frena: hi has d'arribar a poc a poc tu)
    p.beamCap = this.approach && this.flightMode === 'assist' ? this.approachHeading : Infinity;
    if (this.landed) Object.assign(p.controls, { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, strafeX: 0, strafeY: 0, steady: false });
    // (una decisió que espera que la ràdio acabi: la nau frena, perquè no s'allunyi del que s'ha de decidir)
    if (this.pendingChoice) {
      if (p.cruising) this.stopCruise(null);
      p.controls.boost = false;
      p.limit = Math.min(p.limit, 3 / p.spec.maxSpeed);
    }
    // L'avaria: sense turbo ni creuer, i a poc a poc (i fa fum).
    const bd = this.mission && !this.mission.done ? this.mission.current?.breakdown : undefined;
    if (bd) {
      if (p.cruising) this.stopCruise(null);
      p.controls.boost = false;
      p.limit = Math.min(p.limit, bd.maxSpeed / p.spec.maxSpeed);
      if (Math.random() < dt * 6) this.effects.spawn(p.pos.clone().addScaledVector(p.forward(), -4), '#7a7488', 4, 1.2, 2.2);
    }
    this.waterStep(dt);
    this.cargoStep();
    this.flightStep();
    this.exitGuide(dt);
    if (this.atm.space(dt, f.interact && !this.landed)) f.interact = f.fire = f.cruise = false;
    this.noLanding();
    const ctx: BrainCtx = {
      now,
      ships: this.ships,
      player: p,
      far: this.far,
      sees: (a, b) => this.world.sees(a, b),
      view: () => {
        this.lastSeen = this.viewAgo = this.now;
      },
      alarm: (g) => this.alarm(g),
      cover: this.rockCover(),
    };
    for (const s of this.ships) {
      if (!s.alive || !s.brain) continue;
      // Sense motors (el fibló): va a la deriva, i no veu ni dispara.
      if (s.stunned > now) Object.assign(s.controls, { pitch: 0, yaw: 0, roll: 0, throttle: 0, boost: false, fire: false });
      else s.brain.think(s, dt, ctx);
      // La guia ha anat a buscar la jugadora, que s'havia perdut: ho diu per ràdio (no més d'un cop cada 25 s).
      if (s.brain instanceof GuideBrain && s.brain.lost && now > this.guideLostSaid + 25) {
        const say = this.missionDef?.slots.find((x) => x.role === 'guide')?.lost;
        if (say) this.radio.say([say]);
        this.guideLostSaid = now;
      }
    }
    for (const s of this.ships) {
      if (!s.alive || this.parked.some((x) => x.ship === s)) continue;
      s.update(dt, now);
      // Les altres naus tampoc no travessen l'estació ni la Draga.
      if (s !== p) for (const so of this.world.solids) if (so.push(s.pos, s.spec.radius)) s.speed *= 0.9;
    }
    this.updateRide(dt);
    this.rutes.update(dt);
    // La Boira: a dins, el radar no hi veu, i les guardes et veuen de molt més a prop.
    const fog = this.rutes.fogDepth(p.pos);
    if (fog > 0.5 !== this.fogNow > 0.5 && p.alive) this.banner(t(fog > 0.5 ? 'ui.game.fog.in' : 'ui.game.fog.out'), 2.5);
    this.fogNow = fog;
    p.stealth = Math.max(this.extras.stealth, fog * 0.95);
    this.separate();
    this.lookAtMovers(dt);
    // El corrent de la Draga s'endú les peces de la fase.
    const drift = this.mission && !this.mission.done ? this.mission.current?.drift : undefined;
    const dg = drift && this.pieces ? this.world.pieces[this.pieces] : undefined;
    const dto = drift ? this.world.places[drift.toward] : undefined;
    if (drift && dg && dto && dg.drift(dt, dto.pos, drift.speed) > 0) this.so.alarm();
    this.updateParked(dt);
    const approachWarning = this.landed ? this.updateLanding(dt, f.throttle, f.interact) : this.updateApproach(dt);

    // Els trets de les guardes (només si veuen la jugadora; les roques i la Draga paren els trets).
    for (const s of this.ships) {
      if (!s.alive || s.fireCd > 0 || !(s.brain instanceof HunterBrain) || !s.brain.wantsFire || s.stunned > now) continue;
      const dir = s.brain.aim.clone().sub(s.pos).normalize();
      const sp = s.spec.spread;
      dir.x += (Math.random() - 0.5) * sp * 2;
      dir.y += (Math.random() - 0.5) * sp * 2;
      dir.z += (Math.random() - 0.5) * sp * 2;
      this.weapons.fire(s, dir.normalize());
      if (s.brain.aim.distanceTo(this.player.pos) < 60) this.attacked = now;
      this.soA(s.pos, (d, pan) => this.so.shot(d, pan));
      s.fireCd = s.spec.fireInterval * (0.8 + Math.random() * 0.6);
    }
    // El fibló de la Vespa: un pols que apaga els motors (no fa mal), sempre. Els canons, només per defensar-se.
    // (amb una xucladora a tocar, el clic la tapa: no es dispara)
    const capNear = p.alive && !this.landed ? this.siphonInReach() : null;
    // (el raig paralitzant: es manté el clic per fixar, es deixa anar per disparar)
    const rayOn = this.hasRay && this.canFire && p.alive && !capNear && !p.cruising && !this.landed;
    this.updateRay(rayOn && f.fire);
    if (this.hasRay && f.fire && !this.canFire && !capNear && p.alive && !this.landed && now > this.shotWarning) {
      this.cruiseWarning = { text: t('ui.game.prompt.noFirstShot'), until: now + 2 };
      this.shotWarning = now + 2.5;
    }
    if (p.alive && f.fire && !capNear && !this.hasRay && p.fireCd <= 0 && !p.cruising && !this.landed) {
      const sting = this.cls.abilities.includes('sting');
      if (sting || (this.cls.cannons && this.canFire)) {
        // (als blancs fixos, una mica d'ajuda: si gairebé l'encares, el tret hi va dret)
        const bt = sting ? null : this.targetInRange(0.18);
        const gf = sting ? this.guardInStingRange(0.16) : null;
        this.weapons.fire(p, bt ? bt.pos.clone().sub(p.pos).normalize() : gf ? leadPoint(p.pos, gf).sub(p.pos).normalize() : p.forward());
        if (sting) this.so.click();
        else this.soA(p.pos, (d, pan) => this.so.shot(d * 2, pan));
        p.fireCd = p.spec.fireInterval;
      } else if (this.cls.cannons && now > this.shotWarning) {
        this.cruiseWarning = { text: t('ui.game.prompt.noFirstShot'), until: now + 2 };
        this.shotWarning = now + 2.5;
      }
    }
    this.weapons.update(
      dt,
      this.ships,
      (target, _bolt, at) => {
        // (les que no t'ataquen, les que vigilen o ja s'han avariat, no es toquen)
        if (_bolt.owner === p && target.passive) return;
        // Les xucladores són de planxa gruixuda: els canons hi reboten (es tapen, no s'abaten).
        if (_bolt.owner === p && _bolt.dmg > 0 && target.kind === 'siphon') {
          this.effects.spawn(at, '#ffe9b0', 10, 0.3, 2.5);
          if (!this.siphonShotLine) {
            this.siphonShotLine = true;
            this.radio.say(['vet-siphon-shot'], true);
          }
          return;
        }
        if (_bolt.owner === p && _bolt.dmg > 0) {
          // Els canons: una guarda que en rep prou no explota, s'avaria i se'n va fumejant.
          target.hit(_bolt.dmg, now);
          this.effects.spawn(at, '#9ff7e0', 4, 0.25, 2);
          if (!target.alive) {
            target.alive = true;
            target.hull = 1;
            target.passive = true;
            target.brain = new RetreatBrain(target.pos.clone().sub(p.pos).normalize(), now);
            target.stunned = now + 1.5;
            this.brokenDown++;
            this.effects.spawn(target.pos, '#8a8296', 60, 1.6, 3);
            this.soA(target.pos, (d) => this.so.explosion(d * 1.5));
          }
          return;
        }
        if (_bolt.owner === p) {
          if (target.stunned <= now) this.stunned++;
          target.stunned = now + STING_S;
          this.effects.spawn(at, '#ffd166', 26, 0.6, 1.6);
          this.soA(at, (d, pan) => this.so.shot(d, pan));
          return;
        }
        target.hit(_bolt.dmg, now);
        this.effects.spawn(at, '#9fd8ff', 4, 0.25, 2);
        if (target === p) {
          this.so.cop();
          this.shake = Math.min(1.2, this.shake + 0.35);
          this.hud.hurt();
          if (p.cruising) this.stopCruise(t('ui.game.cruise.hit'));
        }
        if (!target.alive) this.die(target);
      },
      (a, b, bolt) => {
        // Els canons de l'Escarabat trenquen les roques.
        if (bolt.owner === p && bolt.dmg > 0 && this.guns) {
          const r = this.world.rockOn(a, b);
          if (r) {
            this.effects.spawn(r.pos.clone().add(a.clone().sub(r.pos).setLength(r.r)), '#c9a27a', 5, 0.3, 2);
            if (this.world.hitRock(r, bolt.dmg)) {
              this.effects.explosion(r.pos, r.r * 1.6);
              for (let i = 0; i < 4; i++)
                this.effects.spawn(r.pos, '#8a7a6a', r.r * (1 + i * 0.3), 1.4, 2.2, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r.r * 2));
              this.soA(r.pos, (d) => this.so.explosion(d));
            }
            return true;
          }
        }
        return !this.world.sees(a, b);
      },
      this.targets.filter((b) => !b.done).map((b) => ({ pos: b.pos, radius: b.def.radius ?? 14, owner: p, hit: (dmg: number, at: THREE.Vector3) => this.hitTarget(b, dmg, at) })),
    );
    this.updateTargets();

    // Les xucladores xuclen la llum del far.
    for (const s of this.ships) {
      if (s.kind !== 'siphon' || !s.beam || s.passive) continue;
      const atStation = s.alive && s.draining && !s.capped;
      s.beam.visible = atStation;
      if (!atStation) continue;
      // (a cada intent fallat, una mica més a poc a poc: les naus lentes triguen a arribar a les de lluny)
      this.far.glowLight -= 1.1 * 0.85 ** Math.min(this.mission?.fails ?? 0, 3) * dt;
      const mouth = s.mouth ? s.mouth.getWorldPosition(new THREE.Vector3()) : s.obj.localToWorld(new THREE.Vector3(0, 0, -11));
      const dir = this.far.lampPos.sub(mouth);
      s.beam.position.copy(mouth);
      s.beam.scale.set(1, dir.length(), 1);
      s.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    }
    this.updateFora();
    // Una guarda que et busca molt a prop (encara que ara no et vegi) tampoc et deixa dir que t'has amagat.
    for (const s of this.ships) if (this.searchingNear(s)) this.lastSeen = Math.max(this.lastSeen, now - 0.5);

    if (p.alive) this.collide();
    const route = this.route ? this.world.routes[this.route] : undefined;
    let routeWarning: string | null = null;
    if (route && p.alive) {
      const r = route.check(p.pos, p.speed);
      if (r === 'ok') this.so.ring();
      if (r === 'fast') this.so.ringFast();
      if (r === 'ok') this.effects.spawn(p.pos.clone().addScaledVector(p.forward(), 10), '#7ef0d0', 30, 0.5, 1.2);
      if (r === 'fast') {
        this.ringFastUntil = now + 3;
        this.effects.spawn(p.pos.clone().addScaledVector(p.forward(), 10), '#ff6a5a', 24, 0.5, 1);
      }
    }
    if (route && p.alive && now < this.ringFastUntil) routeWarning = t('ui.game.prompt.ringFast', { vmax: route.vmax });
    const pieces = this.pieces ? this.world.pieces[this.pieces] : undefined;
    const taken = pieces && p.alive ? pieces.check(p.pos) : null;
    if (taken) {
      this.effects.spawn(taken, '#ffd166', 30, 0.5, 1.2);
      this.so.piece();
      // (quantes en portes: les peces són lluny les unes de les altres)
      // (de quantes: les que demana la fase, si en demana menys de les que hi ha; al far del Cementiri, 5 de 6)
      const need = findCond(this.fq, 'pieces')?.atLeast;
      const total = need && need < pieces!.total && pieces!.taken <= need ? need : pieces!.total;
      this.hud.banner(this.pieceText('taken', 'ui.game.dest.pieceTaken', { n: pieces!.taken, total }));
      this.bannerFins = this.now + 2.5;
    }
    this.cutBack();
    this.updateTow(dt, f.interact);
    this.updateTrain(dt);
    const hoseWarning = this.updateHose(dt);
    if (this.pendingChoice && !this.radio.busy) {
      const pt = this.pendingChoice;
      this.pendingChoice = null;
      this.openChoice(pt.tr, pt.done);
    }
    this.vetSupport(dt);
    this.tireHunters(dt);
    this.iriSupport();
    this.updateRayFx();
    this.updateBots();
    this.updateCapsule();
    if (this.mission && this.completedAt === null) this.mission.update(dt);
    this.joinBots();
    // El viatge: en arribar al lloc de la missió que ve, comença.
    // (aterrada, encara no: primer s'ha d'enlairar, amb el raig)
    if (this.trip && p.alive && !this.landed && !TEST) {
      const l = this.world.places[this.meet(this.trip)];
      if (l && p.pos.distanceTo(l.pos) < Math.max(l.radius, 150)) {
        // Amb una nau que no hi serveix, no comença: cal canviar-la en un hangar.
        const no = whyNot(activeShip(season).cls, this.trip.ship);
        if (!no) this.startMission(this.trip, false);
        else if (!this.cruiseWarning || now > this.cruiseWarning.until) this.cruiseWarning = { text: t('ui.game.prompt.wrongShip', { why: no }), until: now + 3 };
      }
    }
    this.warnCancel();
    this.updateControl(dt);
    this.keepGuardsOutOfDocks();
    this.shooMissionGuards();
    this.updateStorms(dt);
    this.updateRemind(dt);
    const lock = this.locks.update(dt);
    const objectiveWarning = this.updateObjectives(dt, f.interact) ?? this.updateDiscoveries(dt, f.interact) ?? lock?.text ?? null;
    if (this.bannerFins && now > this.bannerFins && !this.capsule) {
      this.bannerFins = 0;
      this.hud.banner(null);
    }
    for (const v of this.plumes) {
      if (Math.random() > 0.22) continue;
      const vel = v.dir.clone().multiplyScalar(18).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(8));
      this.effects.spawn(v.pos, '#5f9cc8', 3 + Math.random() * 3, 1.6, 2.5, vel);
    }

    // Les feines (prémer E), i els avisos del que s'està fent.
    // (el compte enrere de la Draga i l'empenta d'Hèlix, davant de tot: tasca 1112)
    // (t'han enxampat i encara hi ets: cal sortir del lloc abans de tornar-hi, vegeu `onFail.leave`)
    const leaveWarning = this.leavePlace ? t('ui.game.leaveFirst', { place: t(`places.${this.leavePlace}`) }) : null;
    let warning: string | null = (lock?.urgent ? lock.text : null) ?? routeWarning ?? hoseWarning ?? this.towWarning ?? leaveWarning ?? this.disguiseWarning ?? objectiveWarning;
    let red = false;
    let work: string | null = null;
    for (const wi of this.mission?.waitingInteractions ?? []) {
      const zone = this.world.places[wi];
      if (!zone || !p.alive || p.pos.distanceTo(zone.pos) >= zone.radius) continue;
      warning = work = t('ui.game.prompt.work', { how: this.offer('use'), action: t(this.mission?.current?.actionText ?? 'actions.beacon') });
      if (f.interact) {
        this.mission!.interact(wi);
        if (wi === 'ferrum-beacon-ring') this.so.far();
        else this.so.work(/valvula|mestra/.test(wi));
        if (wi === 'ferrum-beacon-ring') this.effects.spawn(this.far.lampPos, '#7ef0d0', 120, 1.4, 3);
        else this.effects.spawn(zone.pos, '#7ef0d0', 14, 0.8, 2);
        if (/valvula|mestra/.test(wi)) {
          // L'aire surt cap a fora del dipòsit (de la Draga enfora).
          const so = this.world.solids.find((x) => x.id === 'draga');
          const dir = so ? zone.pos.clone().sub(so.centre).setY(0).normalize().add(new THREE.Vector3(0, 0.6, 0)).normalize() : new THREE.Vector3(0, 1, 0);
          this.plumes.push({ pos: zone.pos.clone(), dir });
        }
      }
      break;
    }
    const cap = this.siphonInReach();
    if (cap) {
      // Tapar no és instantani: cal apuntar-la i aguantar el clic (o E) uns segons, mentre l'escuma surt.
      const how = this.offer('cap', 'howCap');
      const mouth = cap.mouth ? cap.mouth.getWorldPosition(new THREE.Vector3()) : cap.pos;
      const aimed = mouth.clone().sub(p.pos).normalize().dot(p.forward()) > CAP_AIM_DOT || cap.pos.clone().sub(p.pos).normalize().dot(p.forward()) > CAP_AIM_DOT;
      if (this.capping?.ship !== cap) this.capping = { ship: cap, k: 0 };
      const c = this.capping;
      if (aimed && (f.fire || f.act)) {
        c.k += dt / CAP_AIM_S;
        if (Math.random() < dt * 20) this.effects.spawn(p.pos.clone().addScaledVector(p.forward(), 6).lerp(mouth, Math.random()), '#ece8f6', 5, 0.6, 1.2);
        if (Math.floor(c.k * 8) !== Math.floor((c.k - dt / CAP_AIM_S) * 8)) this.so.scan(Math.min(1, c.k));
        warning = t('ui.game.prompt.capping', { pct: Math.min(99, Math.round(c.k * 100)) });
        if (c.k >= 1) {
          this.cap(cap);
          this.capping = null;
        }
      } else {
        c.k = Math.max(0, c.k - dt / CAP_AIM_S);
        warning = aimed ? t('ui.game.prompt.cap', { how }) : t('ui.game.prompt.capAim');
      }
    } else {
      this.capping = null;
      // (a prop però no prou: quants metres falten)
      const near = this.siphonInReach(160);
      if (near) warning = t('ui.game.prompt.capCloser', { m: Math.max(1, Math.round(near.pos.distanceTo(p.pos) - CAP_REACH)) });
    }
    const fq = this.fq;
    const ms = this.mission?.measure;
    // (l'avís de tornar-hi, només si ja hi havies estat: abans, l'objectiu ja diu on has d'anar)
    if (ms && p.alive) {
      const inside = this.world.places[ms.place] && p.pos.distanceTo(this.world.places[ms.place]!.pos) < this.world.places[ms.place]!.radius;
      warning = inside
        ? t('ui.game.prompt.measuring', { action: t(this.mission?.current?.actionText ?? 'actions.measure'), pct: Math.min(100, Math.round((ms.done / ms.needs) * 100)) })
        : ms.done > 0
          ? t('ui.game.prompt.measureBack')
          : warning;
    }
    const at = findCond(fq, 'land');
    const atl = at ? this.world.places[at.land] : undefined;
    const moor = this.ride ? this.rideWarning(f.interact) : approachWarning ? null : (this.mooring() ?? this.carrierPrompt(f.interact) ?? this.cometWarning(dt, f.interact) ?? this.orbitWarning(dt));
    // (aterrada al costat d'una feina, p. ex. la vàlvula mestra des de la plataforma de l'hangar: mana la feina)
    if (approachWarning && !(work && this.landed)) warning = approachWarning;
    else if (work) warning = work;
    else if (moor) warning = moor;
    else if (at && atl && p.alive && !this.world.pads[at.land]) {
      const d = p.pos.distanceTo(atl.pos), vmax = at.speed ?? 8;
      if (d < 160)
        warning = t('ui.game.prompt.landZone', { place: t(`places.${at.land}`), m: Math.max(0, Math.round(d - atl.radius)), v: Math.round(p.speed), vmax, brake: p.speed >= vmax ? t('ui.game.prompt.landZoneBrake') : '' });
    }
    const am = findCond(fq, 'hidden');
    // (mentre hi ha alguna cosa per enganxar al cable, l'avís és aquest: primer s'enganxa, després t'amagues)
    if (am && this.mission && p.alive && !(this.tow && !this.tow.attached)) {
      const seen = this.now - this.lastSeen;
      const hunting = this.ships.some((s) => s.equip === 'draga' && s.brain instanceof HunterBrain && !s.brain.lost);
      // (una guarda que et busca a prop, encara que no et vegi, no deixa comptar: cal allunyar-se'n)
      const near = this.ships.some((s) => s.equip === 'draga' && this.searchingNear(s));
      if (this.now - this.viewAgo < 1) {
        // (si et disparen i portes el raig, també es diu: de molt a prop, amb les roques soles costa que et perdin)
        warning = this.canFire && this.hasRay ? t('ui.game.prompt.seenRay', { key: t(`ui.game.keys.fire.${this.input.device}`) }) : t('ui.game.prompt.seen');
        red = true;
      } else if (near) warning = t('ui.game.prompt.searchedNear');
      else if (hunting || seen < am.hidden)
        warning = t(this.rockCover() > 0.4 ? 'ui.game.prompt.hiddenRocks' : 'ui.game.prompt.hidden', { s: Math.min(am.hidden, Math.floor(seen)), total: am.hidden });
    }
    const bt = !warning && this.missionDef?.weapons && this.cls.cannons && p.alive ? this.targetInRange(0.45) : null;
    if (bt) warning = t('ui.game.prompt.targetInRange', { target: bt.def.name, key: t(`ui.game.keys.fire.${this.input.device}`) });
    if (this.canFire && this.guns && p.alive && !warning) {
      const key = t(`ui.game.keys.fire.${this.input.device}`);
      warning = this.missionDef?.weapons ? t('ui.game.prompt.gunsFree', { key }) : t('ui.game.prompt.gunsShotAt', { key });
    }
    if (this.canFire && this.hasRay && p.alive) {
      const key = t(`ui.game.keys.fire.${this.input.device}`);
      // (mentre escaneja, mana l'escàner; si no, a les missions amb armes, el blanc que tens davant)
      if (this.ray.held) warning = this.ray.phase === 'lock' ? t('ui.game.prompt.rayLocked') : t('ui.game.prompt.rayScanning');
      else if (!warning) warning = this.missionDef?.weapons ? t('ui.game.prompt.rayFree', { key }) : t('ui.game.prompt.shotAt', { key });
    }
    if (this.exit) warning = t('ui.game.prompt.exitBeam');
    if (this.atm.warning) warning = this.atm.warning;
    if (this.cruiseWarning && now < this.cruiseWarning.until) warning = this.cruiseWarning.text;
    else if (p.cruising) warning = t('ui.game.prompt.cruise', { key: t(`ui.game.keys.cruise.${this.input.device}`) });
    warning ??= this.lessonText(dt);
    this.hud.prompt(warning);
    this.touchStep();
    $('prompt').classList.toggle('warn', red);

    // Aterrada en un moll: els motors al ralentí, i els drons de càrrega hi van i vénen.
    const lp = this.landed && this.landed.t > 1.5 && stationOfPad(this.landed.id) ? this.world.pads[this.landed.id] : undefined;
    this.world.dockWork = lp ? { pad: lp.pos, up: lp.up } : null;
    p.idle = !!this.landed && this.landed.t > 1;
    this.world.update(dt, now, this.camera);
    for (const lh of this.lighthouses) lh.update(dt, now);
    this.effects.update(dt);
    this.radio.update(now);
    this.updateSo();
    this.updateCamera(dt);
    this.updateHud();
    if (this.draw) {
      const cabin = this.cabinOn ? this.cabin : null;
      if (this.post.active) this.engineHeat(!!cabin);
      this.post.render(this.world.scene, this.camera, cabin ? (r) => cabin.render(r, this.camera) : undefined);
    }

    if (this.mission && this.completedAt !== null && now > this.completedAt + 2 && !this.radio.busy) this.end();
  }

  /**
   * On s'és, per al to del postprocés (GRADES, a postproces.ts): a la superfície, el del planeta; a l'espai, el dels
   * planetes que hi ha a prop (menys fort), el de la tempesta, el de la boira de les rutes i el del cementiri.
   */
  private mood(): Record<string, number> {
    if (this.atm.inside) return { [this.atm.planet]: 1 };
    const out: Record<string, number> = {}, at = this.player.pos;
    for (const pl of this.world.planets) {
      const w = 0.6 * (1 - THREE.MathUtils.smoothstep(at.distanceTo(pl.pos) - pl.r, pl.r * 0.4, pl.r * 3));
      if (w > 0) out[pl.id] = w;
    }
    const gy = this.world.places['graveyard'];
    if (gy) {
      const w = 1 - THREE.MathUtils.smoothstep(at.distanceTo(gy.pos), 900, 2200);
      if (w > 0) out.graveyard = w;
    }
    if (this.fogNow > 0) out.fog = this.fogNow;
    // (la tempesta mana: tapa la resta)
    if (this.stormK > 0) out.storm = this.stormK * 3;
    return out;
  }

  /** El gas calent dels motors, per al postprocés (la calor, a postproces.ts). Des de la cabina, els propis no es veuen. */
  private engineHeat(cabin: boolean) {
    const back = new THREE.Vector3(), scale = new THREE.Vector3();
    for (const s of this.ships) {
      if (!s.alive || !s.obj.visible || (cabin && s === this.player)) continue;
      back.set(0, 0, 1).applyQuaternion(s.obj.quaternion);
      for (const e of s.engines) {
        if (!e.visible) continue;
        const k = e.getWorldScale(scale).x;
        this.post.heat.push({ pos: e.getWorldPosition(new THREE.Vector3()), dir: back.clone(), width: k * 0.14, len: k * 1.6 });
      }
    }
  }

  /** Un so a un lloc de l'espai: la distància a la càmera i el costat (−1 esquerra, 1 dreta). */
  private soA(pos: THREE.Vector3, doIt: (dist: number, pan: number) => void) {
    const rel = pos.clone().sub(this.camera.position);
    const dist = rel.length();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    doIt(dist, dist > 1 ? rel.dot(right) / dist : 0);
  }

  /** El motor, el creuer, l'aire de la mànega i la tensió (com d'a prop et busquen les guardes). */
  private updateSo() {
    const p = this.player;
    let tension = 0;
    for (const s of this.ships) {
      if (!s.alive || !(s.brain instanceof HunterBrain) || s.brain.lost) continue;
      tension = Math.max(tension, 1 - s.pos.distanceTo(p.pos) / 900);
    }
    this.so.continuous(
      p.alive
        ? { gas: p.controls.throttle, vel: p.speed, turbo: p.boosting, cruise: p.cruising, air: [...this.hoses.values()].some((m) => m.attached !== null), tension, turn: Math.min(1, Math.abs(p.controls.pitch) + Math.abs(p.controls.yaw) + Math.abs(p.controls.roll) * 0.6) }
        : null,
    );
  }

  /** La velocitat màxima de la disfressa de la fase d'ara (undefined si no n'hi ha, o la feina ja és feta). */
  private get disguiseSpeed(): number | undefined {
    return this.mission && !this.mission.done ? this.mission.current?.disguise : undefined;
  }

  /** Si ara fas veure que ets de la Kessel (`Phase.disguise`): amb una nau seva, prou a poc a poc i sense turbo. */
  private get disguised(): boolean {
    const v = this.disguiseSpeed, p = this.player;
    return !!v && RUTES.kessel.includes(activeShip(season).cls) && p.speed <= v && !p.boosting;
  }

  /** L'avís de la disfressa: quan vas massa de pressa (o amb una nau que no és de la Kessel). */
  private get disguiseWarning(): string | null {
    const v = this.disguiseSpeed, p = this.player;
    if (!v || !p.alive) return null;
    if (!RUTES.kessel.includes(activeShip(season).cls)) return t('ui.game.disguise.notKessel');
    if (p.boosting || p.speed > v) return t('ui.game.disguise.slow', { v });
    return p.speed > v * 0.75 ? t('ui.game.disguise.near', { v }) : null;
  }

  /**
   * Puja a la nau de l'objecte `id` (el Tresorer): la que pilotaves se'n torna a la Fira, i la nova, que és teva des
   * d'ara, surt d'on era l'objecte, amb el mateix gir.
   */
  private boardObject(id: string) {
    const o = this.objects.get(id), p = this.player;
    const cls = o?.obj.userData.ship as string | undefined;
    if (!o || !cls || !CLASSES[cls]) return;
    const prev = activeShip(season);
    prev.at = 'fira';
    // (si ja en tens un, és el mateix: refent la missió no en surten dos)
    const own = season.fleet.find((x) => x.cls === cls && x.id !== prev.id);
    const n = own ?? newShip(season, cls, null);
    n.at = null;
    season.active = n.id;
    if (this.sim) this.sim.cls = cls;
    season.boarded = { from: prev.id, ship: n.id, fresh: !own };
    // (la plataforma on havia aterrat la nau d'abans ja no hi té res a veure: si no, estiraria la nova cap allà)
    this.landed = null;
    this.exit = null;
    this.approach = false;
    const q = new THREE.Quaternion();
    o.obj.getWorldQuaternion(q);
    p.obj.position.copy(o.obj.position);
    p.obj.quaternion.copy(q);
    p.obj.updateMatrixWorld();
    p.vel.set(0, 0, 0);
    p.speed = 0;
    this.input.throttle = 0;
    this.world.scene.remove(o.obj);
    this.objects.delete(id);
    delete this.world.places[id];
    this.equipShip();
    this.so.land();
    saveSeasonFlag();
  }

  /**
   * La missió on t'havies enfilat a una altra nau (`boardObject`) es deixa o es torna a començar: tornes a la d'abans, i
   * l'altra encara no és teva.
   */
  private unboard() {
    const b = season.boarded;
    if (!b) return;
    season.boarded = null;
    const prev = season.fleet.find((n) => n.id === b.from), ship = season.fleet.find((n) => n.id === b.ship);
    if (!prev || !ship || season.active !== ship.id) return saveSeasonFlag();
    if (b.fresh) season.fleet = season.fleet.filter((n) => n !== ship);
    else ship.at = 'fira';
    prev.at = null;
    season.active = prev.id;
    this.equipShip();
    saveSeasonFlag();
  }

  /** Una patrulla ha vist la jugadora: es posa a caçar, i la ràdio ho diu. */
  private alarm(g: Ship) {
    if (!this.patrols.has(g) || g.brain instanceof HunterBrain) return;
    if ((this.blind.get(g) ?? 0) > this.now) return;
    // (fent veure que ets de casa: amb una nau seva, a poc a poc i sense turbo, et veuen i no et diuen res)
    if (this.disguised) {
      this.blind.set(g, this.now + 1);
      return;
    }
    const b = this.missionDef?.blindEye;
    if (b && !this.blindUsed && b.phases.includes(this.mission?.current?.id ?? '') && this.mission?.check(b.when)) {
      this.blindUsed = true;
      this.blind.set(g, this.now + b.seconds);
      this.radio.say(b.radio, true);
      return;
    }
    g.brain = this.huntress(this.player.pos);
    if (g.lantern) (g.lantern.material as THREE.MeshBasicMaterial).color.set('#ff6a5a');
    this.lastSeen = this.viewAgo = this.now;
    this.views++;
    if (this.now - this.lastAlarm > 12) {
      this.lastAlarm = this.now;
      // (la Kessel no repeteix la mateixa frase a cada reintent; i a la Draga, la Vet diu on amagar-se: sota el buc)
      // (una missió que ja té el que es diu quan t'enxampen —el peatge, la Comptadoria—: aquella ràdio i prou)
      const cur = this.mission?.current;
      const own = !!cur?.onFail?.radio && !!cur.failWhen && JSON.stringify(cur.failWhen).includes('"alarm"');
      const kessel = ['kessel-alarm', 'kessel-alarm-2', 'kessel-alarm-3'][this.alarms++ % 3]!;
      const draga = this.world.places['draga'];
      const atDraga = !!draga && this.player.pos.distanceTo(draga.pos) < draga.radius;
      // (i on amagar-se, només si hi ha on, i no a cada alarma)
      const p = this.player.pos;
      const cover = atDraga || this.world.rocks.some((r) => r.pos.distanceTo(p) < 450 + r.r);
      const hint = this.now - this.hideLineAt > 90 ? (atDraga ? 'vet-alarm-draga' : cover ? 'vet-alarm' : 'vet-alarm-open') : null;
      if (!own) {
        if (hint) this.hideLineAt = this.now;
        this.radio.say(hint ? [kessel, hint] : [kessel], true);
      }
      this.so.alarm();
      this.hud.banner(t('ui.game.alarm'));
      this.bannerFins = this.now + 1.6;
    }
  }

  // ─── Aterrar: el raig d'aproximació i la plataforma ────────────────────────────

  static readonly APPROACH = 260;
  /** I el de l'amarratge de fora, per a les naus grosses. */
  static readonly BERTH_REACH = 420;
  /** Els últims metres (des de la vora de la plataforma, o de l'amarratge), on el raig ja t'agafa: hi frena i hi estira. */
  static readonly GRIP = 40;
  static readonly BERTH_GRIP = 60;
  /** El que frena el raig (m/s²): poc. S'hi ha d'arribar a uns 30 m/s o menys; més de pressa, te'l passes. */
  static readonly BEAM_BRAKE = 12;
  /** Amb la plataforma darrere la paret del moll (o de l'hangar): on és la boca, per a la marca (vegeu `updateApproach`). */
  private entranceMark: THREE.Vector3 | null = null;

  /**
   * El raig d'aproximació. Quan la fase demana aterrar en una plataforma i hi ets a menys de 260 m, el raig s'obre:
   * sense turbo ni creuer, però encara no frena, has d'anar afluixant tu. Només als últims metres (`GRIP`) t'agafa: et
   * frena a poc a poc i, si no hi ha res entremig, t'hi estira una mica. Si hi entres massa de pressa, no és a temps
   * d'aturar-te.
   * Torna l'avís del HUD.
   */
  private updateApproach(dt: number): string | null {
    const p = this.player;
    // Si la missió no demana aterrar, la plataforma lliure més propera d'una estació (per anar a l'hangar).
    // (o, a mitja missió, la d'una estació que no és on has d'anar: s'hi pot entrar, però la missió s'anul·la)
    const asked = findCond(this.fq, 'land');
    const askedPad = asked && this.world.pads[asked.land];
    const other = asked && (!askedPad || askedPad.pos.distanceTo(p.pos) > Game.APPROACH) ? this.padStation() : null;
    const at: { land: string; speed?: number; berth?: string } | null = asked ? (other ?? asked) : this.padStation();
    const est = at && at !== asked ? (at.berth ?? stationOfPad(at.land)) : null;
    const cancels = !!est && this.cancelsAt(est);
    // (una nau grossa: l'amarratge de fora, que és més gros i agafa de més lluny)
    const berth = at?.berth ?? null, range = berth ? Game.BERTH_REACH : Game.APPROACH;
    const pl = berth ? this.berthOf(berth) : at ? this.world.pads[at.land] : undefined;
    this.showBerths();
    this.beam.visible = !!pl && p.alive;
    const capBefore = this.approachHeading;
    this.approachHeading = Infinity;
    this.entranceMark = null;
    if (!at || !pl || !p.alive) {
      this.approach = false;
      return null;
    }
    this.beam.position.copy(pl.pos).addScaledVector(pl.up, -3);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pl.up);
    let alt = this.beamHigh.get(at.land);
    if (alt === undefined) {
      alt = 90;
      while (alt > 12 && !this.world.sees(pl.pos, pl.pos.clone().addScaledVector(pl.up, alt))) alt -= 6;
      this.beamHigh.set(at.land, alt);
    }
    this.beam.scale.set(berth ? 6.5 : 1, alt + 3, berth ? 6.5 : 1);
    const mat = this.beam.material as THREE.MeshBasicMaterial;
    const rel = pl.pos.clone().sub(p.pos), d = rel.length(), dir = rel.divideScalar(Math.max(d, 1e-3));
    if (this.leavingFrom === at.land) {
      // Enlairant-se: el raig no l'agafa mentre se'n va. Només si hi torna (de cara, passats els primers 60 m) o si
      // surt de l'abast del raig.
      if (d < (berth ? 120 : 60) || (d < range && p.forward().dot(dir) < 0.6)) {
        this.approach = false;
        mat.opacity = 0.1;
        return null;
      }
      this.leavingFrom = null;
    }
    // Sense missió que demani aterrar, el raig de la plataforma de l'estació (per anar a l'hangar) només t'agafa si
    // l'encares: passar a prop d'una estació no t'ha de frenar ni omplir la pantalla d'indicacions.
    const wanted = this.approach || at === asked || d < (berth ? 70 : 40) || p.forward().dot(dir) > 0.5;
    if (d > range || !wanted) {
      this.approach = false;
      mat.opacity = 0.1;
      return null;
    }
    if (!this.approach) {
      this.approach = true;
      this.so.beam();
      if (p.cruising) this.stopCruise(null);
      this.hud.banner(t('ui.game.approach.banner'));
      this.bannerFins = this.now + 1.8;
    }
    const vmax = at.speed ?? 8, radius = berth ? 30 : (this.world.places[at.land]?.radius ?? 6);
    const align = p.forward().dot(dir);
    const free = this.world.sees(p.pos, pl.pos);
    const grip = radius + (berth ? Game.BERTH_GRIP : Game.GRIP), inside = d < grip;
    mat.opacity = inside && free ? 0.3 : 0.16;
    // A dins, el sostre de velocitat baixa a poc a poc des de la que portes (si te n'allunyes, no: per sortir-ne).
    if (inside && align > -0.2) this.approachHeading = Math.max(vmax * 0.8, Math.min(capBefore, p.speed) - Game.BEAM_BRAKE * dt);
    // I, encarada i sense res entremig, l'estira cap a la plataforma; als últims metres, encara que no la miri.
    const near = d < (berth ? 60 : 20);
    if (inside && (align > 0.6 || near) && free && this.flightMode === 'assist') {
      const pull = near ? 3 : 4 * ((align - 0.6) / 0.4);
      p.obj.position.addScaledVector(dir, Math.min(d, pull * dt));
    }
    // (si el que hi ha entremig és el moll mateix, que s'hi entra per la boca: per sota o pel costat no s'hi arriba)
    const solidId = at.land.replace(/-pad\d*$/, '');
    const dock = !free && this.world.solids.some((so) => so.id === solidId && so.blocks(p.pos, pl.pos));
    // Llavors la marca va a la boca: primer a fora, davant (si encara no la veus de cara), i després a la boca mateixa.
    const ent = dock ? this.world.entrances[solidId] : undefined;
    if (ent) {
      const seesMouth = this.world.sees(p.pos, ent.mouth) && p.pos.distanceTo(ent.front) < p.pos.distanceTo(ent.mouth) + 30;
      this.entranceMark = seesMouth || p.pos.distanceTo(ent.front) < 25 ? ent.mouth : ent.front;
    }
    // (massa de pressa: el raig no seria a temps d'aturar-la; es diu un segon i mig abans d'entrar-hi)
    const ok = Math.sqrt(vmax ** 2 + 2 * Game.BEAM_BRAKE * Math.max(0, Math.min(d, grip) - radius));
    const fast = align > 0.6 && p.speed > ok && d - grip < p.speed * 1.5;
    const what = t(ent ? 'ui.game.approach.blockedDock' : align > 0.6 || near ? (!free ? 'ui.game.approach.blocked' : this.flightMode === 'free' ? 'ui.game.approach.manual' : fast ? 'ui.game.approach.tooFast' : inside ? 'ui.game.approach.pulling' : 'ui.game.approach.closer') : berth ? 'ui.game.mooring.face' : 'ui.game.approach.face');
    // Sense missió: en tocar la plataforma a poc a poc, s'aterra (i s'obre l'hangar).
    if ((!this.mission || this.returning || cancels || (est && est === this.berthWanted)) && d < radius && p.speed < vmax) {
      if (berth) {
        this.moorAt(berth, cancels);
        return null;
      }
      this.landed = { id: at.land, t: 0, gas0: null, cancel: cancels };
      this.so.land();
      p.speed = 0;
      this.input.throttle = 0;
      this.effects.spawn(p.pos, '#7ef0d0', 30, 0.8, 2);
    }
    const status = t('ui.game.approach.status', { place: berth ? t('ui.game.mooring.place', { station: stationName(berth) }) : t(`places.${at.land}`), m: Math.max(0, Math.round(d - radius)), v: Math.round(p.speed), vmax, what });
    return cancels ? t('ui.game.cancel.approach', { status }) : status;
  }

  /** L'estació on la fase demana entregar (`berth`), o null. */
  private get berthWanted(): string | null {
    return this.mission && !this.mission.done && !this.returning && this.completedAt === null ? (findCond(this.fq, 'berth')?.berth ?? null) : null;
  }

  /** On s'hi va: la plataforma més propera o, amb una nau grossa, les rodalies. */
  private berthPlace(station: string): THREE.Vector3 | null {
    const e = STATIONS[station], p = this.player.pos;
    if (!e) return null;
    if (this.cls.size === 'large') return this.berthOf(station)?.pos ?? null;
    return e.pads.map((id) => this.world.pads[id]?.pos).filter((x) => !!x).sort((a, b) => a.distanceTo(p) - b.distanceTo(p))[0] ?? null;
  }

  /**
   * L'amarratge d'una estació: les naus grosses (la Tortuga, la Cantimplora) no caben a les plataformes i s'amarren a
   * fora, a les rodalies (`near`), on el raig les agafa com a les petites. Si les rodalies són l'estació mateixa (el
   * far), a un costat, a l'alçada de la plataforma.
   */
  private berthOf(id: string): { pos: THREE.Vector3; up: THREE.Vector3 } | null {
    const done = this.berths.get(id);
    if (done) return done;
    const e = STATIONS[id], l = e && !e.surface ? this.world.places[e.near] : undefined;
    if (!e || !l) return null;
    const pos = l.pos.clone(), pad = this.world.pads[e.pads[0] ?? '']?.pos;
    if (e.near === e.place) {
      if (!pad) return null;
      const out = pad.clone().sub(pos).setY(0);
      pos.addScaledVector(out.lengthSq() > 1 ? out.normalize() : new THREE.Vector3(1, 0, 0), 170).setY(pad.y);
    }
    const b = { pos, up: new THREE.Vector3(0, 1, 0) };
    this.berths.set(id, b);
    return b;
  }
  private readonly berths = new Map<string, { pos: THREE.Vector3; up: THREE.Vector3 }>();
  private readonly berthRings = new Map<string, THREE.Group>();

  /** Els anells de llums dels amarratges: només es veuen quan portes una nau grossa. */
  private showBerths() {
    const large = this.cls.size === 'large' && !this.sim;
    if (large)
      for (const [id] of this.stationsNow()) {
        const b = this.berthRings.has(id) ? null : this.berthOf(id);
        if (!b) continue;
        const g = buildBerth();
        g.position.copy(b.pos).y -= 22;
        this.world.scene.add(g);
        this.berthRings.set(id, g);
      }
    for (const g of this.berthRings.values()) g.visible = large;
  }

  /** Si hi ha una estació (que no sigui a la superfície) a menys de `m` metres. */
  private stationAround(m: number): boolean {
    return this.stationsNow().some(([, e]) => {
      const l = e.surface ? undefined : this.world.places[e.place];
      return !!l && l.pos.distanceTo(this.player.pos) < m;
    });
  }

  /** Amarrada a fora de l'estació: s'entrega, es cobra, s'anul·la la missió o s'obre l'hangar. */
  private moorAt(id: string, cancels: boolean) {
    const p = this.player;
    p.speed = 0;
    p.vel.set(0, 0, 0);
    this.input.throttle = 0;
    this.approach = false;
    this.so.land();
    this.effects.spawn(p.pos, '#7ef0d0', 30, 0.8, 2);
    if (id === this.berthWanted) this.mooredAt = id;
    else if (this.returning) {
      this.mooredAt = id;
      this.finishMission();
    } else if (cancels) this.cancelMission(id);
    else this.openHangar(id);
  }

  /** Amb una nau grossa, dins de l'estació però lluny de l'amarratge: on és. */
  private mooring(): string | null {
    const p = this.player;
    if (TEST && !this.returning && !this.berthWanted) return null;
    if (this.cls.size !== 'large' || !p.alive || this.state !== 'game' || this.completedAt !== null) return null;
    for (const [id, e] of this.stationsNow()) {
      const l = e.surface ? undefined : this.world.places[e.place], b = l && this.berthOf(id);
      if (!l || !b || p.pos.distanceTo(l.pos) > l.radius || this.leavingFrom === e.near) continue;
      if (this.mission && !this.returning && id !== this.berthWanted) continue;
      return t('ui.game.mooring.outside', { station: stationName(id), m: Math.round(p.pos.distanceTo(b.pos)) });
    }
    return null;
  }

  /** Sense missió en marxa: la plataforma d'estació més propera (a l'abast del raig), per aterrar-hi i anar a l'hangar. */
  private padStation(): { land: string; speed: number; berth?: string } | null {
    const wanted = this.berthWanted;
    if ((TEST && !this.returning && !wanted) || !this.player.alive || this.completedAt !== null) return null;
    let best: string | null = null, bd = Game.APPROACH;
    // (i les dels fars apagats: s'hi atraca per encendre'ls)
    const cancels = !!this.mission && !this.returning;
    if (this.cls.size === 'large') {
      if (this.state !== 'game' || this.atm.inside) return null;
      const near = this.stationsNow()
        .filter(([id]) => !cancels || id === wanted || this.cancelsAt(id))
        .map(([id, e]) => ({ id, e, d: this.berthOf(id)?.pos.distanceTo(this.player.pos) ?? Infinity }))
        .sort((x, y) => x.d - y.d)[0];
      return near && near.d < Game.BERTH_REACH ? { land: near.e.near, speed: 12, berth: near.id } : null;
    }
    const lights = this.mission ? [] : this.lighthouses.filter((l) => !l.lit).map((l) => l.padId);
    const stations = this.stationsNow().filter(([id]) => !cancels || id === wanted || this.cancelsAt(id)).map(([, e]) => e);
    for (const e of [...stations, { pads: lights }])
      for (const id of e.pads) {
        const pl = this.world.pads[id];
        const d = pl ? pl.pos.distanceTo(this.player.pos) : Infinity;
        if (d < bd) {
          bd = d;
          best = id;
        }
      }
    return best ? { land: best, speed: 8 } : null;
  }

  /** Aterrada: la nau s'hi posa a poc a poc (la panxa a la coberta, el morro on mirava) i s'hi queda fins que fas gas. */
  private updateLanding(dt: number, gas: number, active: boolean): string | null {
    const a = this.landed!, p = this.player, pl = this.world.pads[a.id];
    this.beam.visible = false;
    this.approach = false;
    if (!pl || !p.alive) {
      this.landed = null;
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
    if (a.t < 1.5) return t('ui.game.landing.landing');
    // De tornada d'una missió: en tocar la plataforma d'una estació, s'acaba (i es cobra).
    if (this.returning && stationOfPad(a.id)) {
      this.finishMission();
      return t('ui.game.landing.onPad');
    }
    // A mitja missió, en una estació que no era on havies d'anar: s'anul·la, i s'obre l'hangar.
    const left = a.cancel && this.mission ? stationOfPad(a.id) : null;
    if (left) {
      a.hangar = true;
      a.gas0 = gas;
      this.cancelMission(left);
      return null;
    }
    // A un far apagat: s'encén si t'hi estàs uns segons.
    const lh = this.lighthouses.find((l) => l.padId === a.id);
    if (lh && !lh.lit) {
      // (un far que només pot encendre una nau concreta: tasca 1112)
      const no = this.locks.blocked('lighthouse', lh.def.id);
      if (no) return no;
      const k = (a.t - 1.5) / 3;
      if (k < 1) return t('ui.notebook.lighting', { pct: Math.round(k * 100) });
      this.lightUp(lh);
    }
    // A una estació, sense cap missió en marxa: l'hangar (s'obre sol un cop; E el torna a obrir).
    const est = !this.mission && !TEST ? stationOfPad(a.id) : null;
    if (est && (!a.hangar || active)) {
      a.hangar = true;
      a.gas0 = gas;
      this.openHangar(est);
      return null;
    }
    // Per enlairar-se: més gas (W) o «Activa». (No mentre s'acaba la missió: s'hi ha aterrat per cobrar, i la nau es
    // queda a la plataforma fins al resum, que porta a l'hangar.)
    if (this.completedAt === null && (gas > a.gas0 + 0.12 || (active && !est && !this.mission?.waitingInteractions.length))) {
      this.takeOff();
      return null;
    }
    const gasK = t(`ui.game.keys.gas.${this.input.device}`);
    if (est) return t('ui.game.landing.station', { station: stationName(est), key: this.offer('hangar', 'keys.act'), gas: gasK });
    if (this.completedAt === null && !this.mission?.waitingInteractions.length) this.offer('takeOff');
    return this.mission?.done ? t('ui.game.landing.onPad') : t('ui.game.landing.takeOff', { gas: gasK });
  }

  /** L'estació on la nau és aterrada (una plataforma de l'espai, o la de la vila a la superfície), o null. */
  /** L'estació on s'ha amarrat per acabar la missió, si encara hi és a les rodalies. */
  private mooredStation(): string | null {
    const b = this.mooredAt && this.berthOf(this.mooredAt);
    return b && this.player.alive && this.player.pos.distanceTo(b.pos) < 150 ? this.mooredAt : null;
  }

  private landedStation(): string | null {
    if (this.landed) return stationOfPad(this.landed.id);
    return this.atm.sup?.onPad ? this.surfaceStation() : null;
  }

  /** L'hangar de la vila ja s'ha obert en aquesta aterrada (E el torna a obrir). */
  private padHangar = false;

  /** El lloc de la superfície on ets (l'id de l'estació, com `village`), o null si no hi ets. */
  private surfaceStation(): string | null {
    if (!this.atm.inside) return null;
    return Object.keys(STATIONS).find((id) => STATIONS[id]!.surface === this.atm.planet) ?? null;
  }

  /**
   * Aterrada a la plataforma de la vila (`seconds` que hi ets; 0, si no): com a les estacions, de tornada d'una missió
   * s'acaba, i sense cap missió en marxa s'obre l'hangar de la vila.
   */
  private surfacePad(seconds: number, active: boolean): string | null {
    if (!seconds) {
      this.padHangar = false;
      return null;
    }
    const est = this.surfaceStation();
    if (!est || seconds < 1.2 || this.state !== 'game') return null;
    if (this.returning) {
      this.finishMission();
      return t('ui.game.landing.onPad');
    }
    if (this.mission || TEST) return null;
    if (!this.padHangar || active) {
      this.openHangar(est);
      return null;
    }
    return t('ui.game.landing.station', { station: stationName(est), key: this.offer('hangar', 'keys.act'), gas: t(`ui.game.keys.gas.${this.input.device}`) });
  }

  // ─── Les naus avariades (tasca 1113) ──────────────────────────────────────────

  /** Una nau avariada al món: el model, on era i com era (hi torna si la deixes anar). */
  private makeWreck(id: string, ship: string, pos: THREE.Vector3, rot: [number, number, number] | undefined, scene: THREE.Scene, sup: Surface | null = null): WreckObj {
    const obj = wreckModel(ship);
    obj.position.copy(pos);
    obj.rotation.set(...(rot ?? [0.15, 0.8, -0.1]));
    scene.add(obj);
    return { id, ship, obj, home: pos.clone(), homeQ: obj.quaternion.clone(), sup };
  }

  /**
   * Les naus avariades amagades pel món (game/world/*.json i les superfícies, `wrecks`): a prop, E les enganxa al cable
   * (cal una nau que remolqui); les remolques fins a una estació (les seves rodalies, o la plataforma de la vila), i
   * allà la Vet les apedaça: són teves, i es poden pilotar i pintar. Al quadern, quantes n'has rescatat. Si et
   * destrueixen o comences una missió, la nau torna on era. Torna l'avís de la part de baix.
   */
  private stepWrecks(dt: number, interact: boolean, wrecks: WreckObj[], scene: THREE.Scene, landed: boolean, sup: Surface | null): string | null {
    const p = this.player;
    const free = !this.mission && !TEST && !this.sim && !this.capsule;
    let tw = this.towedWreck;
    if (tw && wrecks.includes(tw) && (!free || !p.alive)) {
      tw.obj.position.copy(tw.home);
      tw.obj.quaternion.copy(tw.homeQ);
      this.towedWreck = tw = null;
    }
    if (!this.wreckCable) {
      this.wreckCable = this.cable.clone();
      this.wreckCable.geometry = this.cable.geometry.clone();
    }
    const cable = this.wreckCable;
    if (cable.parent !== scene) scene.add(cable);
    cable.visible = false;
    const cls = CLASSES[activeShip(season).cls];
    const canTow = !!cls?.abilities.some((a) => a === 'tow' || a === 'strong-tow');
    let warning: string | null = null;
    for (const w of wrecks) {
      w.obj.visible = free && !season.wrecks?.includes(w.id);
      if (!w.obj.visible || tw || !p.alive || landed || p.pos.distanceTo(w.obj.position) > 55) continue;
      const ship = shipClassName(w.ship);
      warning = canTow ? t('ui.notebook.wreckPrompt', { key: this.offer('tow', 'keys.act'), ship }) : t('ui.notebook.wreckNoTow', { ship });
      if (!canTow || !interact) continue;
      this.towedWreck = tw = w;
      this.so.piece();
    }
    if (!tw || !wrecks.includes(tw)) return warning;
    // El remolc: com el de les missions (`updateTow`), però a fora.
    const want = p.pos.clone().addScaledVector(p.forward(), -24);
    tw.obj.position.lerp(want, 1 - Math.exp(-dt * 2.2));
    if (sup) tw.obj.position.y = Math.max(tw.obj.position.y, sup.groundY(tw.obj.position.x, tw.obj.position.z) + 3);
    tw.obj.lookAt(p.pos);
    tw.obj.rotateY(Math.PI);
    if (!sup) p.limit = 0.62 + 0.38 * this.extras.tow;
    const pos = cable.geometry.attributes.position as THREE.BufferAttribute;
    const tail = p.pos.clone().addScaledVector(p.forward(), -3.5);
    pos.setXYZ(0, tail.x, tail.y, tail.z);
    pos.setXYZ(1, tw.obj.position.x, tw.obj.position.y, tw.obj.position.z);
    pos.needsUpdate = true;
    cable.visible = true;
    // On es lliura: les rodalies d'una estació de l'espai, o la plataforma de la vila (a la superfície).
    let station: string | null = null;
    for (const [id, e] of this.stationsNow()) {
      if (sup) {
        if (e.surface === this.atm.planet && Math.hypot(p.pos.x - sup.pad.x, p.pos.z - sup.pad.z) < 260) station = id;
      } else if (!e.surface) {
        const l = this.world.places[e.near];
        if (l && p.pos.distanceTo(l.pos) < l.radius) station = id;
      }
    }
    if (!station) return t('ui.notebook.wreckTowing', { ship: shipClassName(tw.ship) });
    (season.wrecks ??= []).push(tw.id);
    const n = newShip(season, tw.ship, station);
    // (la Vet l'apedaça: tres pedaços, que es veuen)
    n.patches = [0, 1, 2].map(() => Math.floor(Math.random() * 0xffffffff));
    tw.obj.visible = false;
    cable.visible = false;
    this.effects.spawn(tw.obj.position, '#7ef0d0', 30, 0.8, 1.6);
    this.towedWreck = null;
    if (!sup) p.limit = 1;
    this.so.piece();
    this.hud.banner(t('ui.notebook.wreckGot', { ship: shipName(tw.ship), station: toStation(station), n: season.wrecks.length, total: ALL_WRECKS.length }));
    this.bannerFins = this.now + 4;
    this.radio.say(['vet-wreck-got']);
    saveSeasonFlag();
    return null;
  }

  /** Les troballes de la superfície on ets (es fan en entrar-hi el primer cop). */
  private sfound: { sup: Surface; drops: Map<string, Find>; recs: Map<string, Find>; antenna: Find | null; wrecks: WreckObj[] } | null = null;

  /**
   * Les troballes de la superfície (`finds` de game/surfaces/<planeta>.json), sense missió: les gotes (passant-hi a
   * tocar), les gravacions (E) i l'antena de la Confraria, que s'encén aterrant al seu costat; encesa, el visor marca el que
   * encara no has trobat. Torna l'avís de sota (que mana), la pista (que s'hi afegeix) i les marques.
   */
  private surfaceFinds(sup: Surface, dt: number, active: boolean): { warning: string | null; hint: string | null; marks: { pos: THREE.Vector3; label: string; cls: string }[] } {
    const j = SURFACE_FINDS[this.atm.planet];
    const out = { warning: null as string | null, hint: null as string | null, marks: [] as { pos: THREE.Vector3; label: string; cls: string }[] };
    if (!j) return out;
    if (this.sfound?.sup !== sup) {
      const at = (x: number, z: number, up: number) => new THREE.Vector3(x, sup.groundY(x, z) + up, z);
      const f = (this.sfound = { sup, drops: new Map<string, Find>(), recs: new Map<string, Find>(), antenna: null as Find | null, wrecks: [] as WreckObj[] });
      // (les naus avariades, aterrades: a terra, amb el ventre a tocar)
      for (const w of j.wrecks ?? []) f.wrecks.push(this.makeWreck(w.id, w.ship, at(w.pos[0], w.pos[1], 2.5), w.rot, sup.scene, sup));
      for (const d of j.drops ?? []) f.drops.set(d.id, new Find('drop', at(d.pos[0], d.pos[1], 7), '#9fd8ff'));
      for (const r of j.recordings ?? []) f.recs.set(r.id, new Find(r.model, at(r.pos[0], r.pos[1], 3), '#ff8e6e'));
      if (j.antenna) f.antenna = new Find('mast', at(j.antenna.pos[0], j.antenna.pos[1], 0), '#ffd166');
      for (const x of [...f.drops.values(), ...f.recs.values(), ...(f.antenna ? [f.antenna] : [])]) sup.scene.add(x.group);
    }
    const f = this.sfound!, p = this.player;
    const free = !this.mission && !TEST;
    const lit = !!j.antenna && !!season.lit?.includes(j.antenna.id);
    for (const d of j.drops ?? []) {
      const g = f.drops.get(d.id)!;
      g.group.visible = free && !season.drops?.includes(d.id);
      if (!g.group.visible) continue;
      g.update(dt, this.now);
      if (lit) out.marks.push({ pos: g.group.position, label: t('ui.notebook.surfaceDrop'), cls: 'ally' });
      if (p.alive && p.pos.distanceTo(g.group.position) < 16) {
        (season.drops ??= []).push(d.id);
        this.so.piece();
        // (i aigua per a la reserva: explorar també dona, tasca 1109)
        earn(season, ECONOMY.dropWater);
        this.hud.banner(t('ui.notebook.dropGot', { n: season.drops.length, total: ALL_DROPS.length, water: tones(ECONOMY.dropWater, LANG) }));
        this.bannerFins = this.now + 2.2;
        saveSeasonFlag();
      }
    }
    for (const r of j.recordings ?? []) {
      const g = f.recs.get(r.id)!;
      g.group.visible = free && shown(r) && !season.recordings?.includes(r.id);
      if (!g.group.visible) continue;
      g.update(dt, this.now);
      const title = t(`recordings.${r.id}.title`);
      if (lit) out.marks.push({ pos: g.group.position, label: title, cls: 'ally' });
      if (!p.alive || p.pos.distanceTo(g.group.position) > 40) continue;
      out.warning = t('ui.notebook.recordingPrompt', { key: this.offer('listen', 'keys.act'), title });
      if (!active) continue;
      (season.recordings ??= []).push(r.id);
      this.radio.say(r.radio, true);
      this.so.piece();
      this.hud.banner(t('ui.notebook.recordingGot', { title }));
      this.bannerFins = this.now + 3;
      this.threadNews();
      saveSeasonFlag();
    }
    const ww = this.stepWrecks(dt, active, f.wrecks, sup.scene, !!sup.groundedAt, sup);
    if (ww) out.warning = ww;
    if (lit) for (const w of f.wrecks) if (w.obj.visible && w !== this.towedWreck) out.marks.push({ pos: w.obj.position, label: t('ui.notebook.wreckMark'), cls: 'ally' });
    if (j.antenna && f.antenna) {
      const a = f.antenna, name = t(`lighthouses.${j.antenna.id}.name`);
      a.lit = lit;
      a.group.visible = true;
      a.update(dt, this.now);
      const near = Math.hypot(p.pos.x - a.group.position.x, p.pos.z - a.group.position.z);
      if (!lit && free) {
        const g = sup.groundedAt;
        if (g && Math.hypot(g.x - a.group.position.x, g.z - a.group.position.z) < 70) {
          (season.lit ??= []).push(j.antenna.id);
          this.so.piece();
          this.hud.banner(t('ui.notebook.antennaLit', { name }));
          this.bannerFins = this.now + 3.5;
          this.radio.say(j.antenna.radio);
          saveSeasonFlag();
        } else if (near < 400) out.hint = t('ui.notebook.antennaHint', { name });
      }
    }
    return out;
  }

  // ─── Els controls de la Kessel (quan viatges) ─────────────────────────────────

  /**
   * Els controls de la Kessel (`controls` de les zones, vegeu descobertes.ts): quan t'acostes al lloc on és ara un
   * control, hi surten unes guardes que patrullen amb llanterna. Si et veuen, et cacen; te'n lliures si t'amagues prou
   * estona (tornen a patrullar) o si aterres a una estació. Si et destrueixen mentre et cacen, et prenen la nau (vegeu
   * `capture`). Canvien de lloc a cada missió feta; al mapa hi surten un cop els has vist. La Kessel no vigila fins
   * després de «Bombones», i el sigil (el Mussol, la pintura mat) fa que et vegin de menys lluny.
   */
  private updateControl(_dt: number) {
    const p = this.player;
    if (TEST) return;
    // Les guardes que se'n van, quan ja són lluny, desapareixen (les d'un control, també durant una missió).
    for (const s of this.ships.filter((x) => x.equip === 'draga' && x.brain instanceof RetreatBrain && x.pos.distanceTo(p.pos) > 2500 && (!this.mission || x.tag >= 900))) this.removeShip(s);
    if (this.mission || !p.alive || this.capsule) return;
    const c = this.control;
    if (c) {
      // A prop d'una estació, el seu control les fa fora.
      const est = this.stationNear(CONTROL_STATION_D);
      if (est) {
        this.shooControl(est);
        return;
      }
      const guards = this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === c.run && !(s.brain instanceof RetreatBrain));
      const d = p.pos.distanceTo(c.centre);
      if (c.post !== BOUNTY && d < CONTROL_SEEN && !season.sensed?.includes(`ctl:${c.post}`)) {
        (season.sensed ??= []).push(`ctl:${c.post}`);
        saveSeasonFlag();
      }
      const hunting = guards.filter((s) => s.brain instanceof HunterBrain && !s.brain.lost);
      if (!c.alarmed) {
        if (hunting.length) {
          c.alarmed = true;
          c.t0 = this.now;
          this.stopCruise(t('ui.game.control.stopCruise'));
          if (c.post !== BOUNTY && !season.sensed?.includes(`ctl:${c.post}`)) (season.sensed ??= []).push(`ctl:${c.post}`);
        } else if (d > CONTROL_LEAVE || !guards.length || this.nearerControl(c.post, d)) {
          // Te n'has anat (o ets més a prop d'un altre control: l'escull, tasca 1112): la patrulla es queda (es torna a
          // posar quan hi tornis).
          for (const g of guards) this.removeShip(g);
          this.control = null;
        }
        return;
      }
      // Et cacen. No et segueixen gaire: passat un minut, o a 3 km del lloc, se'n tornen.
      const tired = this.now - c.t0 > CONTROL_MAX_T || p.pos.distanceTo(c.centre) > CONTROL_MAX_D;
      if (this.landed || tired || !guards.length || (!hunting.length && this.now - this.lastSeen > 10)) {
        c.alarmed = false;
        if (this.landed || tired || !guards.length) this.dropControl();
        this.radio.say(['vet-control-outside']);
        this.hud.banner(t('ui.game.control.escaped'));
        this.bannerFins = this.now + 2.2;
      }
      return;
    }
    if (!season.done.includes('canisters') || this.landed || this.state !== 'game') return;
    if (this.updateBounty()) return;
    // (el més proper: si n'hi ha dos a prop, com el de la Gris i el de l'escull, el de l'escull no es tornen a canviar)
    const near = CONTROLS.filter((def) => controlOn(def, season)).map((def) => {
      const post = controlPost(def, season), l = this.world.places[post];
      return { def, post, l, d: l ? p.pos.distanceTo(l.pos) : Infinity };
    }).sort((a, b) => a.d - b.d);
    for (const { def, post, l, d } of near) {
      if (!l) continue;
      if (this.quietPost === post) {
        if (d > CONTROL_LEAVE) this.quietPost = null;
        continue;
      }
      if (d > CONTROL_NEAR) continue;
      const run = 900 + Math.floor(Math.random() * 1000);
      this.control = { run, t0: this.now, centre: l.pos.clone(), post, alarmed: false };
      // (si la Kessel et coneix, una guarda més)
      const more = notorietyOf(season) >= RUTES.notoriety.stop ? 1 : 0;
      for (let k = 0; k < controlGuards(def, season) + more; k++) this.spawn('guard', post, run, 'patrol');
      // (la Vet ho diu el primer cop que en trobes un en aquell lloc)
      // (després de la temporada, la Kessel diu que se'n va, però els controls hi són: tasca 1109)
      // (els de la temporada 2, `from`, sí que són de la Kessel)
      const line = def.from ? 'vet-control-near' : season.objectives?.['kessel-leftovers']?.done ? 'vet-control-hired' : season.done.includes('maw') ? 'vet-control-left' : 'vet-control-near';
      if (!season.sensed?.includes(`ctl:${post}`)) this.radio.say([line]);
      return;
    }
  }

  /**
   * Temporada 2: després de «La barrera», la Kessel paga per la teva nau, i a la Fira hi ha qui ho vol cobrar. Volant
   * lliure, lluny de les estacions, de tant en tant (cada 3–6 minuts) et troben dos caçadors (tres, si la Kessel et
   * coneix): et cacen com un control alarmat (te'n lliures amagant-te, a una estació o allunyant-te'n; si et destrueixen,
   * es queden la nau). S'acaba amb «La ruta franca». Torna si n'han sortit.
   */
  private updateBounty(): boolean {
    const p = this.player;
    if (!season.done.includes('barrier') || season.done.includes('free-route')) return false;
    if (!this.bountyNext) this.bountyNext = this.now + 180 + Math.random() * 120;
    if (this.now < this.bountyNext || this.atm.inside || this.ride || p.cruising || this.stationNear(BOUNTY_FAR)) return false;
    this.bountyNext = this.now + 180 + Math.random() * 180;
    const run = 900 + Math.floor(Math.random() * 1000);
    this.control = { run, t0: this.now, centre: p.pos.clone(), post: BOUNTY, alarmed: true };
    const n = 2 + (notorietyOf(season) >= RUTES.notoriety.stop ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const at = p.pos.clone().add(new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).setLength(1100));
      this.spawn(k % 2 ? 'guard-sentry' : 'guard-chaser', BOUNTY, run, 'attack', at);
    }
    this.radio.say(['hunter-bounty', 'vet-bounty'], true);
    this.so.alarm();
    this.banner(t('ui.game.control.bounty'), 3);
    return true;
  }

  /** Si hi ha un altre control més a prop que el d'ara (`post`, a `d` metres), i prou a prop perquè surti. */
  private nearerControl(post: string, d: number): boolean {
    return CONTROLS.some((def) => {
      if (!controlOn(def, season)) return false;
      const other = controlPost(def, season), l = this.world.places[other];
      return other !== post && other !== this.quietPost && !!l && this.player.pos.distanceTo(l.pos) < Math.min(CONTROL_NEAR, d);
    });
  }

  /**
   * Els molls de la Confraria són llocs segurs: una guarda de la Kessel que s'acosta a la boca d'un moll (o hi entra
   * perseguint-te) dona mitja volta i se'n va.
   */
  private keepGuardsOutOfDocks() {
    for (const e of this.stationsNow().map(([, e]) => e)) {
      const ent = this.world.entrances[e.place];
      if (!ent) continue;
      for (const s of this.ships) {
        if (s.equip !== 'draga' || !s.alive || s.brain instanceof RetreatBrain || s.pos.distanceTo(ent.mouth) > DOCK_SAFE_D) continue;
        this.patrols.delete(s);
        s.brain = new RetreatBrain(ent.front.clone().sub(ent.mouth).normalize(), this.now);
        s.draining = false;
        if (s.beam) s.beam.visible = false;
      }
    }
  }

  /**
   * Amb la feina feta (tornes a cobrar), a prop d'una estació les guardes que encara et persegueixen se'n van, com les
   * d'un control (`shooControl`): a les estacions la Kessel no hi entra, i no et poden matar a la plataforma.
   */
  private shooMissionGuards() {
    if (!this.returning || !this.player.alive) return;
    const est = this.stationNear(CONTROL_STATION_D);
    if (!est) return;
    const p = this.player;
    let any = false;
    for (const s of this.ships) {
      if (s.equip !== 'draga' || !s.alive || s.brain instanceof RetreatBrain || s.pos.distanceTo(p.pos) > CONTROL_STATION_D * 2) continue;
      this.patrols.delete(s);
      s.brain = new RetreatBrain(s.pos.clone().sub(p.pos).setY(0).normalize(), this.now);
      s.draining = false;
      if (s.beam) s.beam.visible = false;
      if (s.lantern) s.lantern.visible = false;
      any = true;
    }
    if (!any) return;
    const voice = STATION_VOICE[est];
    if (voice) this.radio.say([`${voice}-control-out`], true);
    this.hud.banner(t('ui.game.control.station'));
    this.bannerFins = this.now + 2.2;
  }

  /**
   * El nom de les peces d'un grup (`pieces.<grup>.marker|taken|row`: les caixes de la Juana no són peces per a la Vet),
   * o el de per defecte.
   */
  private pieceText(kind: 'marker' | 'taken' | 'row', fallback: string, vars?: Record<string, string | number>, group = this.pieces) {
    const k = `pieces.${group}.${kind}`;
    return t(group && has(k) ? k : fallback, vars);
  }

  /** L'estació que tens a menys de `d` metres (o null). */
  private stationNear(d: number): string | null {
    const p = this.player;
    for (const [id, e] of this.stationsNow()) {
      const l = this.world.places[e.place];
      if (l && l.pos.distanceTo(p.pos) < d) return id;
    }
    return null;
  }

  /** Les guardes del control se'n van (amb la llanterna apagada) i el lloc queda tranquil fins que te n'allunyis. */
  private dropControl() {
    const c = this.control;
    if (!c) return;
    for (const g of this.ships.filter((s) => s.equip === 'draga' && s.alive && s.tag === c.run && !(s.brain instanceof RetreatBrain))) {
      this.patrols.delete(g);
      g.brain = new RetreatBrain(g.pos.clone().sub(this.player.pos).setY(0).normalize(), this.now);
      g.draining = false;
      if (g.beam) g.beam.visible = false;
      if (g.lantern) g.lantern.visible = false;
    }
    this.control = null;
    this.quietPost = c.post;
  }

  /** L'estació `est` fa fora les guardes del control: a les estacions, la Kessel no hi entra. */
  private shooControl(est: string | null) {
    const c = this.control;
    if (!c) return;
    this.dropControl();
    // Si només patrullaven (no et caçaven), se'n van sense dir res.
    if (!c.alarmed) return;
    const voice = est ? STATION_VOICE[est] : undefined;
    this.radio.say(voice ? [`${voice}-control-out`, 'vet-control-station'] : ['vet-control-outside'], true);
    this.hud.banner(t('ui.game.control.station'));
    this.bannerFins = this.now + 2.2;
  }

  /**
   * T'han destruït en un control: la Kessel es queda la nau (torna quan acabis una missió, o pagant a l'hangar). La
   * Confraria et porta a l'estació més propera on tinguis una altra nau; si no en tens cap, al Moll 7, amb una Bessona.
   */
  private capture() {
    const p = this.player, lost = activeShip(season);
    lost.at = 'draga';
    // (la nau que anava a bord de la Cantimplora, la Confraria te la porta al Moll 7)
    const rider = riderOf(season.fleet);
    if (rider) rider.at = 'moll7';
    const prop = (id: string) => this.world.places[STATIONS[id]!.place]?.pos.distanceTo(p.pos) ?? Infinity;
    const others = season.fleet.filter((n) => n.at && n.at !== 'draga' && STATIONS[n.at]?.pads.length).sort((a, b) => prop(a.at!) - prop(b.at!));
    const fresh = others[0] ?? newShip(season, 'gull', 'moll7');
    const est = fresh.at!;
    fresh.at = null;
    season.active = fresh.id;
    season.captured = lost.cls;
    this.equipShip();
    // (les guardes del control, fora)
    const run = this.control?.run;
    if (run !== undefined) for (const s of this.ships.filter((x) => x.equip === 'draga' && x.tag === run)) this.removeShip(s);
    this.control = null;
    const pad = STATIONS[est]!.pads[0]!, pl = this.world.pads[pad]!;
    p.revive();
    p.place(pl.pos.clone().addScaledVector(pl.up, 0.6), pl.pos.clone().add(new THREE.Vector3(1, 0, 0)));
    this.landed = { id: pad, t: 1.5, gas0: null, hangar: true };
    this.camera.position.copy(p.pos).add(new THREE.Vector3(0, 12, 40));
    saveSeasonFlag();
    this.openHangar(est, t('ui.game.control.captured', { ship: shipName(lost.cls), station: toStation(est), gull: others[0] ? '' : t('ui.game.control.capturedGull') }));
  }

  // ─── El creuer ─────────────────────────────────────────────────────────────────

  /** Per què ara no es pot anar en creuer (null si es pot). */
  private noCruise(): string | null {
    const p = this.player;
    if (!p.alive) return t('ui.game.cruise.notNow');
    // (amb una nau gran, el creuer estira la càrrega, però va més a poc a poc: vegeu `updateTow`)
    if (this.tow?.attached && this.cls.size !== 'large') return t('ui.game.cruise.cable');
    if (this.waterOn() && empty(season, activeShip(season))) return t('ui.game.water.noCruise');
    if (this.exit) return t('ui.game.prompt.exitBeam');
    if (this.approach || this.landed) return t('ui.game.cruise.beam');
    // (fent veure que ets de la Kessel: el creuer et delataria, tasca 1188)
    if (this.disguiseSpeed) return t('ui.game.cruise.disguise');
    if ([...this.hoses.values()].some((m) => m.attached !== null)) return t('ui.game.cruise.hose');
    if (this.ships.some((s) => s.equip === 'draga' && !s.passive && s.alive && s.pos.distanceTo(p.pos) < (s.brain instanceof CutterBrain ? 2500 : 900) && !(s.brain instanceof RetreatBrain)))
      return t('ui.game.cruise.guards');
    const ob = this.world.obstacle(p.pos, p.forward(), 900);
    if (ob) return t('ui.game.cruise.obstacle', { obstacle: ob });
    return null;
  }

  private stopCruise(reason: string | null) {
    const p = this.player;
    if (!p.cruising) return;
    p.cruising = false;
    this.so.cruise(false);
    p.speed = Math.min(p.speed, p.spec.boostSpeed);
    this.input.throttle = Math.max(this.input.throttle, 0.7);
    if (reason) this.cruiseWarning = { text: reason, until: this.now + 2.5 };
  }

  private updateCruise(press: boolean, throttle: number) {
    const p = this.player;
    const low = throttle < this.lastThrottle - 0.02;
    this.lastThrottle = throttle;
    if (press) {
      if (p.cruising) this.stopCruise(null);
      else {
        const no = this.noCruise();
        if (no) this.cruiseWarning = { text: no, until: this.now + 2.5 };
        else {
          p.cruising = true;
          this.so.cruise(true);
          this.cruiseWarning = null;
        }
      }
    }
    if (!p.cruising) return;
    if (low) return this.stopCruise(null);
    if (this.disguiseSpeed) return this.stopCruise(t('ui.game.cruise.disguise'));
    const ob = this.world.obstacle(p.pos, p.forward(), Math.max(400, p.speed * 1.5));
    if (ob) return this.stopCruise(t('ui.game.cruise.stopObstacle', { obstacle: ob }));
    const destination = this.currentDestination();
    if (destination && p.pos.distanceTo(destination.pos) < Math.max(500, p.speed * 1.2)) return this.stopCruise(t('ui.game.cruise.arriving', { place: destination.label }));
    // (les que van a tallar el tren del Rorqual, des de més lluny: el creuer no se'n pot escapar)
    if (this.ships.some((s) => s.equip === 'draga' && !s.passive && s.alive && s.pos.distanceTo(p.pos) < (s.brain instanceof CutterBrain ? 2500 : 700) && !(s.brain instanceof RetreatBrain))) {
      this.stopCruise(t('ui.game.cruise.stopGuards'));
      this.resumeHint = true;
    }
  }

  /** Volant pel món sense cap missió començada (potser de viatge cap a una): on actuen els panys (panys.ts). */
  private flyingFree(): boolean {
    return !TEST && !this.mission && !this.sim && !this.capsule && !this.landed && this.state === 'game' && !this.atm.inside;
  }

  /** Si ara volar gasta aigua (vegeu aigua.ts): no a les proves, al simulador, als racons ni a les primeres missions. */
  private waterOn(): boolean {
    return !TEST && burns(season, this.missionDef, !!this.sim, this.trip) && this.state !== 'hangar';
  }

  private waterSaved = 0;
  /**
   * L'aigua, a cada pas: volar la gasta (més amb càrrega), la barra del HUD, els avisos de ràdio quan baixa, i sense
   * aigua el motor de reserva: lent, sense turbo ni creuer, però arriba a tot arreu.
   */
  private waterStep(dt: number) {
    const p = this.player, n = activeShip(season);
    if (!this.waterOn()) return this.hud.waterBar(null);
    // (dins l'atmosfera no gasta: hi ets a tocar d'Alena, i des d'allà no et pot venir a buscar la Cantimplora)
    // (al raig d'un corredor no gastes: t'estira la Kessel)
    if (p.alive && !this.landed && p.speed > 0.5 && !this.atm.inside && !this.ride) {
      // (el turbo i el creuer gasten més per km: anar de pressa costa, tasca 1098)
      const fast = (p.cruising ? ECONOMY.cruise : p.controls.boost ? ECONOMY.boost : 1) * (p.assist || p.cruising ? 1 : FREE_BURN);
      const k = burn(season, n, p.speed * dt, (this.mission?.current?.load ?? 1) * cargoLoad(n) * fast);
      if (k !== null) {
        if (k === ECONOMY.warn.length - 1) {
          const near = this.nearestStation();
          if (near) {
            const km = (p.pos.distanceTo(this.world.places[STATIONS[near]!.place]!.pos) / 1000).toLocaleString(LANG, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
            addTexts({ 'radio.iri-water-5': t('ui.game.water.warnLast', { station: theStation(near), km }) });
            this.radio.say(['iri-water-5']);
          }
        } else this.radio.say([['iri-water-25', 'vet-water-10'][k] ?? 'vet-water-10']);
      }
      if (empty(season, n) && !this.wasEmpty) {
        this.radio.say(['vet-water-0']);
        this.cruiseWarning = { text: t('ui.game.water.empty'), until: this.now + 6 };
      }
      if (this.now - this.waterSaved > 2) {
        this.waterSaved = this.now;
        saveSeasonFlag();
      }
    }
    this.wasEmpty = empty(season, n);
    if (this.wasEmpty && !this.atm.inside) {
      if (p.cruising) this.stopCruise(t('ui.game.water.noCruise'));
      p.controls.boost = false;
      p.limit = Math.min(p.limit, ECONOMY.reserveEngine / p.spec.maxSpeed);
    }
    this.hud.waterBar(tankOf(season, n) / capacity(season, n));
  }
  private wasEmpty = false;

  /** Els contenidors de la Mula: només es veuen mentre porta la càrrega (tasca 1106). */
  private cargoStep() {
    const on = !!this.mission?.cargo;
    if (on === this.cargoShown) return;
    this.cargoShown = on;
    showCargo(this.player.obj, on);
  }
  private cargoShown: boolean | null = null;
  private flightShown: string | null = null;
  /** El mode de vol d'ara: el que força la missió (les lliçons de vol lliure del simulador) o el triat. */
  get flightMode(): FlightMode {
    return this.missionDef?.flight ?? flight.mode;
  }
  private padShown = false;
  /** A prop de la mànega que demana la fase (per a la creu dels propulsors, vegeu `flightStep`). */
  private hoseNear = false;

  /**
   * El que fa volar la nau d'una manera o d'una altra, a cada pas:
   *  - l'assistència (vegeu vol-mode.ts): la del mode triat, però sempre a l'atmosfera i aterrada;
   *  - la massa (vegeu `Ship.mass`): l'aigua del dipòsit, la càrrega de la fase i el que remolca. Amb el dipòsit ple es
   *    nota feixuga, i en buidar-lo torna a ser àgil; les naus de remolc fort ho noten menys.
   */
  private flightStep() {
    const p = this.player, n = activeShip(season);
    p.assist = this.flightMode === 'assist' || this.atm.inside || !!this.landed;
    const shown = p.assist && !p.cruising && this.flightMode === 'free' ? 'forced' : this.flightMode;
    if (shown !== this.flightShown) {
      this.flightShown = shown;
      const el = $('flightmode');
      el.textContent = t(shown === 'free' ? 'ui.game.flight.hudFree' : 'ui.game.flight.hudAssist');
      el.classList.toggle('free', shown === 'free');
      // (a la pausa, els controls del mode d'ara: el de la lliçó, si en força un)
      showControlsFor(this.flightMode);
    }
    // La creu dels propulsors, a la tàctil: en vol lliure, i amb l'assistència només a prop d'una plataforma o de la
    // mànega, que és on cal afinar.
    const pad = p.alive && !this.landed && !p.cruising && ((this.flightMode === 'free' && !this.atm.inside) || this.approach || this.hoseNear);
    if (pad !== this.padShown) {
      this.padShown = pad;
      $('tstrafe').classList.toggle('hidden', !pad);
      document.body.classList.toggle('tpad', pad);
      if (!pad) this.input.releaseStrafe();
    }
    let m = 1;
    if (this.waterOn()) m += MASS.water * (tankOf(season, n) / Math.max(0.1, capacity(season, n)));
    m += Math.max(0, (this.mission?.current?.load ?? 1) - 1) + (cargoLoad(n) - 1);
    if (this.mission?.cargo) m += MASS.cargo;
    if ((this.tow?.attached && !this.mission?.done) || this.towedWreck) m += MASS.tow * (1 - this.extras.tow);
    p.mass = m;
  }

  /** L'estació amb plataformes més propera (a l'espai), o null. */
  private nearestStation(): string | null {
    let best: string | null = null, d = Infinity;
    for (const [id, st] of this.stationsNow()) {
      const pl = this.world.places[st.place];
      if (st.surface || !st.pads.length || !pl) continue;
      const x = pl.pos.distanceTo(this.player.pos);
      if (x < d) (d = x), (best = id);
    }
    return best;
  }

  /** Sense aigua, des de la pausa: la Cantimplora et porta a l'estació més propera, de franc. L'encàrrec es perd. */
  private rescue() {
    const near = this.nearestStation();
    if (this.state !== 'pause' || !near || this.sim || this.atm.inside) return;
    this.so.pause(false);
    $('pause').classList.add('hidden');
    this.radio.clear();
    // (la història no es perd: es queda acceptada, per tornar-hi)
    const job = !!season.accepted && this.acceptedMission?.type !== 'story';
    if (job && this.acceptedMission?.generated) loseJob(season, season.accepted!);
    if (job) season.accepted = null;
    this.startTrip(this.acceptedMission);
    this.landAt(STATIONS[near]!.pads[0]!);
    this.openHangar(near, t(job ? 'ui.game.water.rescued' : 'ui.game.water.rescuedFree', { station: toStation(near) }));
  }

  /**
   * A la primera missió, els controls s'ensenyen volant: primer girar (fins que has girat una estona) i després el gas
   * (fins que l'has canviat). Només quan no hi ha cap altre avís; a la pantalla tàctil, el gas és la palanca de la dreta.
   */
  private lessonText(dt: number): string | null {
    const def = this.missionDef;
    if (this.lesson.of !== def) this.lesson = { of: def, steer: 0, gas0: -1, done: false };
    const l = this.lesson;
    const p = this.player;
    if (l.done || def?.id !== 'four-years' || !p.alive || this.countdownUntil > this.now || this.landed || this.approach) return null;
    const device = this.input.device;
    // (mentre el rètol del mig demana centrar el ratolí, primer això)
    if (this.heldBanner) return null;
    if (l.steer < 1.5) {
      if (Math.abs(p.controls.yaw) + Math.abs(p.controls.pitch) > 0.2) l.steer += dt;
      return t(`ui.game.lesson.steer.${device}`);
    }
    if (l.gas0 < 0) l.gas0 = this.input.throttle;
    if (Math.abs(this.input.throttle - l.gas0) > 0.15) l.done = true;
    return l.done ? null : t(`ui.game.lesson.gas.${device}`);
  }

  /** Aturat per unes guardes: quan ja són lluny (i encara queda camí), avisa que pots tornar a posar el creuer. */
  private resumeHint = false;
  private hintResume() {
    const p = this.player;
    if (!this.resumeHint) return;
    if (p.cruising || !p.alive || this.landed) {
      this.resumeHint = false;
      return;
    }
    if (this.noCruise()) return;
    this.resumeHint = false;
    const destination = this.currentDestination();
    if (destination && p.pos.distanceTo(destination.pos) < 1500) return;
    this.cruiseWarning = { text: t('ui.game.cruise.resume', { key: t(`ui.game.keys.cruise.${this.input.device}`) }), until: this.now + 4 };
  }

  /**
   * El blanc de la missió que tens davant (a menys de `angle` radians del morro, a tret i sense res entremig), el més
   * centrat: per a l'avís «a tret» i l'ajuda a apuntar.
   */
  private targetInRange(angle: number): (typeof this.targets)[number] | null {
    const p = this.player;
    const fwd = p.forward();
    let best: (typeof this.targets)[number] | null = null, ba = angle;
    for (const b of this.targets) {
      if (b.done) continue;
      const v = b.pos.clone().sub(p.pos);
      const d = v.length();
      if (d > 260 || d < 1) continue;
      const a = v.angleTo(fwd);
      if (a < ba && this.world.sees(p.pos, b.pos)) { best = b; ba = a; }
    }
    return best;
  }

  /** La guarda activa que la Vespa gairebé encara (a menys de `angle` radians, a menys de 400 m): el fibló hi va dret. */
  private guardInStingRange(angle: number): Ship | null {
    const p = this.player, fwd = p.forward();
    let best: Ship | null = null, ba = angle;
    for (const s of this.ships) {
      if (!s.alive || s.equip !== 'draga' || s.kind !== 'guard' || s.passive || s.stunned > this.now) continue;
      const v = s.pos.clone().sub(p.pos);
      if (v.length() > 400) continue;
      const a = v.angleTo(fwd);
      if (a < ba && this.world.sees(p.pos, s.pos)) { best = s; ba = a; }
    }
    return best;
  }

  /**
   * On cal anar per un pas d'un objectiu: l'estació (la plataforma), o el lloc. Amb una zona, el centre de la zona, fins
   * que hi ets: a dins, mana l'escàner.
   */
  private stepDestination(step: Step): { pos: THREE.Vector3; label: string } | null {
    if (step.station) {
      if (season.station === step.station) return null;
      const e = STATIONS[step.station];
      const pad = e?.pads[0];
      const pos = (pad && this.world.pads[pad]?.pos) ?? (e && this.world.places[e.place]?.pos);
      return pos ? { pos, label: `${stationName(step.station)} · ${step.label ?? step.text}` } : null;
    }
    const z = step.zone ? this.world.places[step.zone] : undefined;
    if (z) return z.pos.distanceTo(this.player.pos) < z.radius ? null : { pos: z.pos, label: t('ui.notebook.zone', { what: step.label ?? step.text }) };
    const l = step.place ? this.world.places[step.place] : undefined;
    return l ? { pos: l.pos, label: step.label ?? step.text } : null;
  }

  /** La zona de l'objectiu que segueixes, per al mapa (null si no en té). */
  private objectiveZone(): { pos: THREE.Vector3; radius: number; label: string } | null {
    if (this.mission || TEST) return null;
    const o = followed(season);
    const step = o ? objectiveStep(season, o) : null;
    const z = step?.zone ? this.world.places[step.zone] : undefined;
    return z && step ? { pos: z.pos, radius: z.radius, label: step.text } : null;
  }

  /**
   * Els objectius del quadern, volant (sense missió): els objectes per trobar (es veuen de prop; a la zona, l'escàner
   * diu si t'hi acostes; a tocar, es recullen amb E) i les antenes per escoltar (a prop, a poc a poc, i sense cap control
   * de la Kessel al darrere). Torna l'avís de la part de baix, si n'hi ha.
   */
  private updateObjectives(dt: number, interact: boolean): string | null {
    const p = this.player;
    const needs = this.mission || TEST || this.sim || this.capsule ? [] : worldNeeds(season);
    // Els objectes: es posen al món quan cal trobar-los, i se'n treuen quan ja no.
    const want = new Set(needs.filter((x) => x.n.kind === 'find' && x.n.item && x.n.place).map((x) => `${x.o.id}:${x.n.id}`));
    for (const [k, f] of this.finds)
      if (!want.has(k)) {
        this.world.scene.remove(f.group);
        this.finds.delete(k);
      }
    let scan = this.phaseScan(dt), warning: string | null = null;
    for (const { o, n } of needs) {
      const l = n.place ? this.world.places[n.place] : undefined;
      if (!l) continue;
      const id = `${o.id}:${n.id}`;
      const d = p.pos.distanceTo(l.pos);
      if (n.kind === 'find') {
        let f = this.finds.get(id);
        if (!f && n.item) {
          f = new Find(n.item, l.pos);
          this.finds.set(id, f);
          this.world.scene.add(f.group);
        }
        f?.update(dt, this.now);
        const z = this.world.places[n.zone ?? n.place!] ?? l;
        // (amb l'escàner de la Confraria, de més lluny; dins una tempesta, gens)
        const reach = Math.max(z.radius * 1.2, 200) * (1 + this.extras.scan);
        if (this.storm) {
          if (d < reach) scan = { text: t('ui.notebook.scanStorm'), k: 0, hot: false };
          continue;
        }
        if (d > reach + z.pos.distanceTo(l.pos)) continue;
        const k = THREE.MathUtils.clamp(1 - d / reach, 0, 1);
        scan = { text: t('ui.notebook.scan'), k, hot: d < l.radius };
        // (un pip, cada cop més seguit)
        this.scanPing -= dt;
        if (this.scanPing <= 0 && p.alive) {
          this.so.scan(k);
          this.scanPing = THREE.MathUtils.lerp(1.6, 0.18, k * k);
        }
        if (d < l.radius && p.alive && !this.landed) {
          warning = t('ui.notebook.pickUp', { key: this.offer('pickUp', 'keys.act'), what: t(`objectives.${o.id}.needs.${n.id}.title`) });
          if (interact) this.objectiveNews(gotNeed(season, o, n), l.pos);
        }
      } else if (n.kind === 'listen') {
        const r = n.radius ?? l.radius, total = n.seconds ?? 30;
        if (d > r * 2.5) continue;
        let s = this.listenT.get(id) ?? 0;
        if (d < r) {
          if (this.control?.alarmed) {
            s = 0;
            warning = t('ui.notebook.listenControl');
          } else if (p.speed > (n.maxSpeed ?? 30)) warning = t('ui.notebook.listenSlow');
          else {
            // (el que se sent, repartit pels segons: tasca 1123)
            const heard = n.heard ?? [], before = s;
            s += dt;
            heard.forEach((line, i) => {
              const at = ((i + 1) * total) / (heard.length + 1);
              if (before < at && s >= at) this.radio.say([line]);
            });
          }
          this.listenT.set(id, s);
          if (s >= total) {
            this.listenT.delete(id);
            this.objectiveNews(gotNeed(season, o, n), p.pos);
            continue;
          }
        }
        const what = has(`objectives.${o.id}.listening`) ? `objectives.${o.id}.listening` : 'ui.notebook.listen';
        scan = { text: t(what, { s: Math.floor(s), total }), k: s / total, hot: d < r };
      }
    }
    if (!scan) this.scanPing = 0;
    this.hud.scanner(scan?.text ?? null, scan?.k ?? 0, scan?.hot ?? false);
    return warning;
  }

  /**
   * Les troballes del món (les gotes, les gravacions, les coses vistes, els racons i les naus avariades): es fan totes
   * un sol cop, al menú (`warmUp`), perquè el vol no s'encalli. Amagades, fins que `updateDiscoveries` digui quines hi són.
   */
  private makeFound() {
    if (this.found) return this.found;
    const f = (this.found = { drops: new Map<string, Find>(), recs: new Map<string, Find>(), corners: new Map<string, CornerMark>(), sights: new Map<string, Find>(), wrecks: [] as WreckObj[] });
    for (const w of WRECKS) f.wrecks.push(this.makeWreck(w.id, w.ship, new THREE.Vector3(...w.pos), w.rot, this.world.scene));
    for (const x of SIGHTS) f.sights.set(x.id, new Find(x.model, new THREE.Vector3(...x.pos), '#ffb27a'));
    for (const d of DROPS) f.drops.set(d.id, new Find('drop', new THREE.Vector3(...d.pos), '#9fd8ff'));
    for (const r of RECORDINGS) f.recs.set(r.id, new Find(r.model, new THREE.Vector3(...r.pos), '#ff8e6e'));
    for (const c of CORNER_SPOTS) {
      const l = this.world.places[c.place];
      if (l) f.corners.set(c.id, new CornerMark(l.pos, glowSprite('#7ef0d0', 70, 0.8)));
    }
    for (const x of [...f.drops.values(), ...f.recs.values(), ...f.corners.values(), ...f.sights.values()]) {
      x.group.visible = false;
      this.world.scene.add(x.group);
    }
    for (const w of f.wrecks) w.obj.visible = false;
    return f;
  }

  /**
   * El que es troba volant, sense missió: les gotes (passant-hi a tocar), les gravacions (E, i la ràdio les diu) i els
   * racons (una llum que es veu de lluny; a prop, E, i comença el repte). Torna l'avís de la part de baix, si n'hi ha.
   */
  private updateDiscoveries(dt: number, interact: boolean): string | null {
    const p = this.player;
    const found = this.makeFound();
    const free = !this.mission && !TEST && !this.sim && !this.capsule;
    let warning: string | null = null;
    for (const [id, f] of found.drops) {
      f.group.visible = free && !season.drops?.includes(id);
      if (!f.group.visible) continue;
      f.update(dt, this.now);
      if (p.alive && p.pos.distanceTo(f.group.position) < 14) {
        (season.drops ??= []).push(id);
        this.so.piece();
        this.effects.spawn(f.group.position, '#9fd8ff', 24, 0.5, 1);
        earn(season, ECONOMY.dropWater);
        this.hud.banner(t('ui.notebook.dropGot', { n: season.drops.length, total: ALL_DROPS.length, water: tones(ECONOMY.dropWater, LANG) }));
        this.bannerFins = this.now + 2.2;
        saveSeasonFlag();
      }
    }
    for (const r of RECORDINGS) {
      const f = found.recs.get(r.id)!;
      f.group.visible = free && shown(r) && reached(r, season) && !season.recordings?.includes(r.id);
      if (!f.group.visible) continue;
      f.update(dt, this.now);
      if (!p.alive || this.landed || p.pos.distanceTo(f.group.position) > 30) continue;
      const title = t(`recordings.${r.id}.title`);
      warning = t('ui.notebook.recordingPrompt', { key: this.offer('listen', 'keys.act'), title });
      if (!interact) continue;
      (season.recordings ??= []).push(r.id);
      this.radio.say(r.radio, true);
      this.so.piece();
      this.hud.banner(t('ui.notebook.recordingGot', { title }));
      this.bannerFins = this.now + 3;
      this.threadNews();
      saveSeasonFlag();
    }
    // Les coses vistes: n'hi ha prou d'acostar-s'hi (es queden al món: són restes).
    for (const x of SIGHTS) {
      const f = found.sights.get(x.id)!;
      f.group.visible = shown(x) && reached(x, season);
      if (!f.group.visible) continue;
      f.update(dt, this.now);
      if (!free || !p.alive || season.sights?.includes(x.id) || p.pos.distanceTo(f.group.position) > x.radius) continue;
      (season.sights ??= []).push(x.id);
      this.hud.banner(t('ui.notebook.sightGot', { title: t(`sights.${x.id}`) }));
      this.bannerFins = this.now + 3;
      this.threadNews();
      saveSeasonFlag();
    }
    warning = this.stepWrecks(dt, interact, found.wrecks, this.world.scene, !!this.landed, null) ?? warning;
    // L'escàner, de passada: el que és a prop i encara no saps què és queda al mapa com a «?».
    if (free && p.alive && !this.storm) {
      const sense = (id: string, pos: THREE.Vector3 | [number, number, number], range: number) => {
        if (season.sensed?.includes(id)) return false;
        const d = Array.isArray(pos) ? p.pos.distanceTo(this.tmpV.set(...pos)) : p.pos.distanceTo(pos);
        if (d > range * (1 + this.extras.scan)) return false;
        (season.sensed ??= []).push(id);
        saveSeasonFlag();
        return true;
      };
      for (const d of DROPS) if (!season.drops?.includes(d.id)) sense(d.id, d.pos, SENSE);
      for (const r of RECORDINGS) if (shown(r) && reached(r, season) && !season.recordings?.includes(r.id)) sense(r.id, r.pos, SENSE);
      for (const x of SIGHTS) if (shown(x) && reached(x, season) && !season.sights?.includes(x.id)) sense(x.id, x.pos, SENSE);
      for (const w of WRECKS) if (!season.wrecks?.includes(w.id)) sense(w.id, w.pos, SENSE);
      for (const lh of this.lighthouses)
        if (!lh.lit && (!lh.def.from || season.done.includes(lh.def.from)) && sense(lh.def.id, lh.group.position, SENSE_LIGHTHOUSE)) {
          this.hud.banner(t('ui.notebook.lighthouseSensed'));
          this.bannerFins = this.now + 3;
          this.so.scan(1);
        }
    }
    for (const c of CORNER_SPOTS) {
      const mk = found.corners.get(c.id);
      if (!mk) continue;
      mk.group.visible = free && reached(c, season);
      if (!mk.group.visible) continue;
      const best = season.corners?.[c.id];
      mk.update(dt, this.now, !!best);
      const d = p.pos.distanceTo(mk.group.position);
      const title = t(missionKey(c.id, 'title'));
      if (d < 1500 && !season.cornersSeen?.includes(c.id)) {
        (season.cornersSeen ??= []).push(c.id);
        this.hud.banner(t('ui.notebook.cornerSeen', { title }));
        this.bannerFins = this.now + 3;
        saveSeasonFlag();
      }
      if (d > 60 || !p.alive || this.landed) continue;
      // (un racó que només pot fer una nau concreta: tasca 1112)
      const no = this.locks.blocked('corner', c.id);
      if (no) {
        warning = no;
        continue;
      }
      warning = best ? t('ui.notebook.cornerPromptBest', { key: this.offer('corner', 'keys.act'), title, time: mmss(best.time) }) : t('ui.notebook.cornerPrompt', { key: this.offer('corner', 'keys.act'), title });
      if (interact) {
        this.radio.clear();
        this.startMission(c.mission, true);
        return null;
      }
    }
    return warning;
  }

  /** El final d'un racó: el temps, el millor, i el primer cop, el mòdul. Es continua volant on s'era. */
  private readonly tmpV = new THREE.Vector3();

  /** La tempesta de pols on ets (l'id), i com n'és d'espessa (0-1: entra i surt a poc a poc). */
  private storm: string | null = null;
  private stormK = 0;
  private readonly stormFog = new THREE.FogExp2('#5e4c44', 0);
  /** Les tempestes que la Vet ja ha comentat (una vegada per sortida). */
  private readonly stormSaid = new Set<string>();

  /**
   * Les tempestes de pols (`storms` de les zones): bufen a estones. A dins, una boira marró tapa la vista i l'escàner no
   * hi sent (ni els «?» ni les coses dels objectius). Només fora de les missions.
   */
  private updateStorms(dt: number) {
    const p = this.player;
    let inside: string | null = null;
    if (!TEST && !this.mission && !this.sim && !this.atm.inside && this.state === 'game')
      for (const s of STORMS) {
        const l = this.world.places[s.place];
        if (l && stormOn(s, this.now) && p.pos.distanceTo(l.pos) < l.radius) inside = s.id;
      }
    this.storm = inside;
    this.stormK = THREE.MathUtils.clamp(this.stormK + (inside ? dt : -dt) / 2.5, 0, 1);
    if (!this.atm.inside) {
      this.world.scene.fog = this.stormK > 0.001 ? this.stormFog : null;
      this.stormFog.density = 0.0045 * this.stormK;
    }
    $('storm').style.opacity = String(this.stormK * 0.6);
    if (inside && !this.stormSaid.has(inside)) {
      this.stormSaid.add(inside);
      this.radio.say(['vet-storm']);
      this.hud.banner(t('ui.game.storm'));
      this.bannerFins = this.now + 2.5;
    }
  }

  /** Quanta estona fa que l'objectiu que segueixes no avança (i en quin pas era). */
  private remindT = 0;
  private remindKey = '';
  static readonly REMIND = 300;

  /**
   * Si fa estona que no avances (cinc minuts volant sense missió amb el mateix pas de l'objectiu que segueixes), l'Iri
   * te'l recorda una vegada (`remind` de l'objectiu), i prou: cada pas, un cop per partida.
   */
  private updateRemind(dt: number) {
    if (TEST || this.mission || this.sim || this.state !== 'game') return;
    const o = followed(season);
    if (!o?.remind) return;
    const key = `${o.id}:${objectiveStep(season, o).text}`;
    if (key !== this.remindKey) {
      this.remindKey = key;
      this.remindT = 0;
      return;
    }
    this.remindT += dt;
    if (this.remindT < Game.REMIND || season.reminded?.includes(key) || this.radio.busy) return;
    (season.reminded ??= []).push(key);
    this.radio.say([o.remind]);
    saveSeasonFlag();
  }

  /** Encén un far: la llum, la ràdio, i el mapa de la zona (vegeu `mapFinds`). */
  private lightUp(lh: Lighthouse) {
    lh.target = 1;
    (season.lit ??= []).push(lh.def.id);
    this.so.dock();
    this.effects.spawn(lh.pad.pos, '#7ef0d0', 40, 1, 2);
    this.hud.banner(t('ui.notebook.lighthouseLit', { name: t(`lighthouses.${lh.def.id}.name`) }));
    this.bannerFins = this.now + 3.5;
    this.radio.say(lh.def.radio);
    this.threadNews();
    saveSeasonFlag();
  }

  /** Si amb el que s'acaba de trobar es resol algun fil: la conclusió per ràdio (després del que s'estigui dient). */
  private threadNews() {
    for (const th of solveThreads(season)) {
      this.radio.say(threadLines(th));
      this.hud.banner(t(`threads.${th.id}.done`));
      this.bannerFins = this.now + 4;
    }
  }

  private endCorner(m: Mission) {
    this.state = 'end';
    this.map.toggle(false);
    $('hud').classList.add('hidden');
    $('endtitle').textContent = t(missionKey(m.id, 'title'));
    $('end').querySelector('.sub')!.textContent = t('ui.game.corner.sub');
    const time = this.now - this.missionT0;
    const c = m.corner!;
    const before = season.corners?.[m.id];
    const rows: [string, string][] = [[t('ui.game.end.rows.time'), mmss(time)]];
    if (this.deaths) rows.push([t('ui.game.end.rows.capsules'), `${this.deaths}`]);
    const notes: string[] = [t(time <= c.gold ? 'ui.game.corner.clean' : 'ui.game.corner.forClean', { time: mmss(c.gold) })];
    if (!TEST) {
      if (!before && c.module) {
        const mod = newModule(season, c.module);
        season.modules.push(mod);
        rows.push([t('ui.game.corner.module'), t(`modules.${mod}`)]);
        notes.unshift(t('ui.game.corner.first', { module: t(`modules.${mod}`) }));
      } else notes.unshift(t('ui.game.corner.again'));
      if (before) rows.push([t('ui.game.sim.best'), `${mmss(Math.min(time, before.time))}${time < before.time ? t('ui.game.sim.newBest') : ''}`]);
      (season.corners ??= {})[m.id] = { time: before ? Math.min(before.time, time) : time };
      saveSeasonFlag();
    }
    const fs = $('endstats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    $('endnote').textContent = notes.join(' ');
    $('next').classList.toggle('hidden', !!TEST);
    $('next').textContent = t('ui.game.corner.continue');
    $('retry').classList.remove('hidden');
    $('nextsim').classList.add('hidden');
    $('end').classList.remove('hidden');
  }

  /** Una cosa d'un objectiu, feta volant: el cartell, el so, i el HUD al dia. */
  private objectiveNews(text: string, at: THREE.Vector3) {
    this.so.piece();
    this.effects.spawn(at, '#ffd166', 30, 0.5, 1.2);
    this.hud.banner(text);
    this.bannerFins = this.now + 3;
    saveSeasonFlag();
    if (!this.trip) this.hud.objective(this.freeObjective());
  }

  /** On cal anar ara (per al mapa, el radar i el creuer). */
  private currentDestination(): { pos: THREE.Vector3; label: string } | null {
    if (this.returning) return this.nearestBase();
    // La fita que has triat a l'hangar, si no ets en una missió (passa davant del viatge: l'has triada tu).
    const fita = !this.mission && !TEST ? this.markGoing() : null;
    if (fita) return fita;
    if (this.trip) {
      const id = this.meet(this.trip);
      const l = this.world.places[id];
      return l ? { pos: l.pos, label: t('ui.game.dest.withMission', { place: t(`places.${id}`), mission: t(missionKey(this.trip.id, 'title')) }) } : null;
    }
    // Sense missió: l'objectiu que segueixes; si no n'hi ha, si la història continua al tauler d'una estació, l'estació
    // (la seva plataforma, per aterrar-hi).
    if (!this.mission && !TEST) {
      const o = followed(season);
      if (o) return this.stepDestination(objectiveStep(season, o));
      const h = nextStory(season);
      if (!h?.station || season.station === h.station || !boardOf(season, h.station).includes(h)) return null;
      const e = STATIONS[h.station];
      const pad = e?.pads[0];
      const pos = (pad && this.world.pads[pad]?.pos) ?? (e && this.world.places[e.place]?.pos);
      return pos ? { pos, label: t('ui.game.dest.withMission', { place: stationName(h.station), mission: t(missionKey(h.id, 'title')) }) } : null;
    }
    // (amb l'escàner no hi ha marca: el que es busca, només ho diu el senyal)
    if (this.mission?.current?.scan && !this.mission.done) return null;
    const fq = this.fq;
    const ac = findCond(fq, 'dock');
    if (ac) {
      const m = this.hoses.get(ac.dock);
      if (m) return { pos: m.tip, label: t('ui.game.dest.hose') };
    }
    const route = this.route ? this.world.routes[this.route] : undefined;
    const de = findCond(fq, 'destroyed');
    if (route?.next) {
      // (si hi ha un blanc per destruir que es veu i és més a prop que l'anell, primer el blanc: el túnel de la
      // drassana, on els hangars són entre comporta i comporta i un cop passada ja no es veuen)
      const p = this.player.pos;
      const da = p.distanceTo(route.next);
      const before = de && this.targets.find((b) => !b.done && b.def.id.startsWith(de.destroyed) && b.pos.distanceTo(p) < da && this.world.sees(p, b.pos));
      if (before) return { pos: before.pos, label: before.def.name };
      return { pos: route.next, label: t('ui.game.dest.ring', { n: route.passed + 1, total: route.total }) };
    }
    if (de) {
      const p = this.player.pos;
      const remaining = this.targets.filter((b) => !b.done && b.def.id.startsWith(de.destroyed)).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
      if (remaining[0]) return { pos: remaining[0].pos, label: remaining[0].def.name };
    }
    // Baixar a la superfície: el planeta (un cop a dins, el destí el marca la superfície mateixa).
    const sf = findCond(fq, 'surface') ?? findCond(fq, 'landSurface');
    const pl = sf && this.world.planets.find((x) => x.id === ('surface' in sf ? sf.surface : this.atm.planet));
    if (pl && !this.atm.inside) return { pos: pl.pos, label: t('ui.game.dest.surface', { planet: t(`planets.${pl.id}`) }) };
    // Un tap de roques per trencar: la roca més propera que queda.
    const cr = findCond(fq, 'clearRocks');
    if (cr) {
      const p = this.player.pos;
      const rs = this.world.rocksListIn(cr.clearRocks).sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p));
      if (rs[0]) return { pos: rs[0].pos, label: t('ui.game.dest.plugRocks', { n: rs.length }) };
    }
    // (la mesura que falta: amb més d'una, en acabar-ne una la marca passa a la següent)
    const bw = this.berthWanted, bp = bw && this.berthPlace(bw);
    if (bw && bp) return { pos: bp, label: stationName(bw) };
    const id = findCond(fq, 'land')?.land ?? this.mission?.measure?.place ?? (findCond(fq, 'zone')?.who === 'player' ? findCond(fq, 'zone')?.zone : undefined);
    if (id && this.world.places[id] && !this.objects.has(id)) return { pos: this.world.places[id]!.pos, label: t(`places.${id}`) };
    if (id && this.objects.has(id)) return { pos: this.objects.get(id)!.obj.position, label: this.objects.get(id)!.name };
    return null;
  }

  // ─── Les feines: tapar xucladores, la mànega, el remolc ────────────────────────

  private siphonInReach(reach = CAP_REACH): Ship | null {
    const p = this.player;
    if (!p.alive) return null;
    let best: Ship | null = null, bd = reach;
    for (const s of this.ships) {
      if (s.kind !== 'siphon' || !s.alive || s.capped || s.passive) continue;
      const d = s.pos.distanceTo(p.pos);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    return best;
  }

  /** Tapa la boca d'una xucladora (escuma de la Confraria): ja no xucla, i se'n va. */
  private cap(s: Ship) {
    this.so.cap();
    s.capped = true;
    s.draining = false;
    if (s.beam) s.beam.visible = false;
    s.brain = new RetreatBrain(s.pos.clone().sub(this.far.ringPos).normalize(), this.now);
    const mouth = s.mouth ? s.mouth.getWorldPosition(new THREE.Vector3()) : s.pos;
    for (let i = 0; i < 6; i++) this.effects.spawn(mouth, '#ece8f6', 8 + i * 2, 1.2, 1.5, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(10));
    this.radio.say([CAP[this.capped % CAP.length]!]);
    this.capped++;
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
    return this.mission && !this.mission.done ? this.mission.current?.doneWhen : undefined;
  }

  /** La mànega: si la Bessona hi fica el morro (a poc a poc, i mirant-la), s'hi acobla. Torna l'avís del HUD. */
  private updateHose(dt: number): string | null {
    const p = this.player;
    const ac = findCond(this.fq, 'dock');
    let warning: string | null = null;
    this.hoseNear = false;
    for (const [nameText, m] of this.hoses) {
      m.guide = ac?.dock === nameText && p.alive;
      const nose = p.pos.clone().addScaledVector(p.forward(), 3.6);
      if (m.attached !== null) {
        // Enganxada: la nau segueix la mànega, amb el morro dins la cistella i mirant cap a la mànega (`dir`).
        // (Matrix4.lookAt posa el -Z, el morro, cap al target: el target és `dir`, no `-dir`, o la nau es gira.)
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(m.ship.obj.quaternion);
        const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), m.dir, up));
        p.obj.quaternion.slerp(want, 1 - Math.exp(-dt * 4));
        // La posició s'hi ajusta a poc a poc (sense estirada) i després hi queda clavada.
        const goal = m.tip.clone().addScaledVector(p.forward(), -3.2);
        p.obj.position.lerp(goal, m.attached < 0.6 ? 1 - Math.exp(-dt * 6) : 1);
        p.vel.copy(m.ship.vel);
        p.speed = m.ship.speed;
        p.obj.updateMatrixWorld();
        if (ac?.dock === nameText) {
          // (el que es passa: el text de la fase, si en té; si no, l'aire de la temporada 1)
          const pct = Math.min(100, Math.round((m.attached / (ac.seconds ?? 3)) * 100)), act = this.mission?.current?.actionText;
          warning = act ? t('ui.game.hose.dockedAction', { action: t(act), pct }) : t('ui.game.hose.docked', { pct });
        }
        // (la mànega de repostatge de la Cantimplora omple el dipòsit, de franc; al simulador, no: tasca 1096)
        if (nameText === 'cantimplora' && !this.sim && !TEST) {
          const n = activeShip(season);
          if (hoseFill(season, n, dt) && tankOf(season, n) >= capacity(season, n)) saveSeasonFlag();
        }
        continue;
      }
      if (!ac || ac.dock !== nameText || !p.alive) continue;
      const d = nose.distanceTo(m.tip);
      const rel = p.vel.clone().sub(m.ship.vel).length();
      const align = p.forward().dot(m.dir);
      if (d < 3 && rel < 14 && align > 0.8) {
        m.attached = 0;
        this.so.dock();
        this.effects.spawn(m.tip, '#ffd166', 16, 0.6, 2);
        continue;
      }
      // A prop i ben encarada, la cistella l'estira una mica (com un imant).
      if (d < 9 && align > 0.7 && rel < 22) p.obj.position.addScaledVector(m.tip.clone().sub(nose).normalize(), Math.min(d, 4 * dt));
      if (d < 140) {
        this.hoseNear = true;
        const vmax = 14;
        warning = t('ui.game.hose.approach', {
          m: Math.round(d),
          v: Math.round(rel),
          relative: m.ship.speed > 1 ? t('ui.game.hose.relative') : '',
          vmax,
          align: align > 0.8 ? t('ui.game.hose.aligned') : this.hoseTurn(m, nose),
        });
      }
    }
    return warning;
  }

  /**
   * Què ha de fer per encarar la cistella: si és a la banda de davant (o de costat), anar a darrere, als llums del camí
   * d'entrada; si ja hi és, cap on girar el morro.
   */
  private hoseTurn(m: Hose, nose: THREE.Vector3): string {
    const behind = nose.clone().sub(m.tip).dot(m.dir) < -1 || nose.distanceTo(m.tip) < 4;
    if (!behind) return t('ui.game.hose.goBehind');
    const l = m.dir.clone().applyQuaternion(this.player.obj.quaternion.clone().invert());
    const key = Math.abs(l.x) > Math.abs(l.y) ? (l.x > 0 ? 'right' : 'left') : l.y > 0 ? 'up' : 'down';
    return t(`ui.game.hose.turn.${key}`);
  }

  /** El que faria ara el botó d'acció de la pantalla tàctil (null: res, i no hi surt). */
  private offered: string | null = null;

  /**
   * La tecla d'activar per dir-la en un avís («Prem G», «Toca «Hangar»»). Tot el que es pot activar ho demana aquí, i
   * així el botó de la pantalla tàctil surt només quan serveix, amb el nom del que fa (`ui.game.touch.do`).
   */
  private offer(what: string, form: 'how' | 'howCap' | 'keys.act' = 'how'): string {
    this.offered ??= what;
    return t(`ui.game.${form}.${this.input.device}`, { act: t(`ui.game.touch.do.${what}`) });
  }

  private actShown: string | null = null;
  private actUntil = 0;
  private cruiseLook = 0;

  /** Els botons de la pantalla tàctil que serveixen ara (al final de cada pas, quan ja s'han fet els avisos). */
  private touchStep() {
    const now = this.now, p = this.player, what = this.offered;
    this.offered = null;
    if (this.input.device !== 'touch') return;
    if (what) this.actUntil = now + 0.35; // (que no parpellegi a la vora del lloc)
    const act = what ?? (now < this.actUntil || this.input.holdingAct ? this.actShown : null);
    if (act !== this.actShown) {
      this.actShown = act;
      $('tact').classList.toggle('hidden', !act);
      if (act) $('tact').textContent = t(`ui.game.touch.do.${act}`);
    }
    const down = !p.alive || !!this.landed;
    $('tboost').classList.toggle('hidden', down || p.cruising);
    $('troll').classList.toggle('hidden', down);
    if (now < this.cruiseLook && now > this.cruiseLook - 1) return;
    this.cruiseLook = now + 0.25;
    // El creuer: on no n'hi pot haver, no hi surt; si només ara no es pot (una roca, guardes), apagat, i en tocar-lo es diu per què.
    const never = down || this.atm.inside || this.approach || !!this.exit || !!this.ride || !!this.mission?.current?.breakdown;
    $('tcruise').classList.toggle('hidden', never && !p.cruising);
    $('tcruise').classList.toggle('on', p.cruising);
    $('tcruise').classList.toggle('no', !never && !p.cruising && this.noCruise() !== null);
  }

  /** Les missions que parlen de cada plataforma secreta (es mira a cada fotograma: es calcula un sol cop). */
  private readonly padUses = new Map<string, Set<string>>();

  /**
   * Si una plataforma de la superfície es marca (al visor i al mapa): les secretes (la draga de sal d'Aqua), només si la
   * missió d'ara hi porta, si hi ets, o quan ja has fet la missió que hi porta.
   */
  surfacePadShown(q: Pad): boolean {
    if (!q.secret || this.atm.sup?.landedPad === q.id) return true;
    let uses = this.padUses.get(q.id);
    if (!uses) this.padUses.set(q.id, (uses = new Set(MISSIONS.filter((m) => JSON.stringify(m).includes(`"${q.id}"`)).map((m) => m.id))));
    return (!!this.missionDef && uses.has(this.missionDef.id)) || season.done.some((id) => uses.has(id));
  }

  /** El mateix, enmig d'una frase («frena i prem G»). */
  private get howMid() {
    const h = t(`ui.game.how.${this.input.device}`, { act: t('ui.game.touch.do.tow') });
    return h.charAt(0).toLowerCase() + h.slice(1);
  }

  /** El tren de contenidors del Rorqual que pilotes (vegeu tren.ts). */
  private train: Train | null = null;

  /** Un tren nou de `n` contenidors darrere la nau (0: cap); només si la nau que pilotes en pot portar (el Rorqual). */
  private newTrain(n: number) {
    this.train?.dispose();
    this.train = null;
    this.cutting.clear();
    if (n <= 0 || !this.cls.train) return;
    this.train = new Train(Math.min(n, this.cls.train.max));
    this.world.scene.add(this.train.group);
  }

  /** Quanta estona fa que una guarda és a tocar del cable de cada contenidor (en segons). */
  private readonly cutting = new Map<number, number>();

  /**
   * El tren segueix la nau (des de l'enganx del darrere: la marca `enganx` del model; si no n'hi ha, la popa). Una guarda
   * de la Kessel que es queda `CUT_T` segons a tocar d'un contenidor en talla el cable: aquest i els de darrere, a la deriva.
   */
  private updateTrain(dt: number) {
    const tr = this.train, p = this.player;
    if (!tr) return;
    tr.group.visible = p.alive && !this.atm.inside;
    if (!tr.group.visible) return;
    const guards = this.ships.filter((s) => s.equip === 'draga' && s.alive && s.kind === 'guard' && s.stunned <= this.now && !(s.brain instanceof RetreatBrain));
    // (a les missions, les que cacen van a pels cables: al de l'últim contenidor, que és el que pot tallar sense que se
    // n'adonin)
    if (this.mission && tr.length)
      for (const g of guards) {
        if (!(g.brain instanceof HunterBrain) || g.pos.distanceTo(p.pos) > 2500) continue;
        g.brain = new CutterBrain(() => tr.positions.at(-1) ?? null);
      }
    tr.positions.forEach((at, i) => {
      const near = guards.some((g) => g.pos.distanceTo(at) < CUT_D);
      const k = near ? (this.cutting.get(i) ?? 0) + dt : 0;
      this.cutting.set(i, k);
      if (k < CUT_T) return;
      this.cutting.clear();
      // (la que l'ha tallat se'n va amb el botí: el contenidor és per a la Kessel)
      for (const g of guards) if (g.pos.distanceTo(at) < CUT_D) g.brain = new RetreatBrain(g.pos.clone().sub(p.pos).normalize(), this.now);
      tr.cut(i, p.vel);
      this.so.alarm();
      this.banner(t('ui.game.train.cut', { n: tr.length }), 3);
    });
    p.obj.updateMatrixWorld();
    const mark = p.obj.getObjectByName('enganx');
    const hitch = mark ? mark.getWorldPosition(new THREE.Vector3()) : p.pos.clone().addScaledVector(p.forward(), -p.spec.radius);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.obj.quaternion);
    tr.update(dt, hitch, p.forward().negate(), up);
  }

  private towWarning: string | null = null;
  /** Fins quan es veu l'avís d'un anell passat massa de pressa (només es passa un instant: si no, no es llegeix). */
  private ringFastUntil = 0;

  /** El remolc: l'objecte segueix la nau, lligat amb un cable, i la nau va més lenta. Si es deixa anar, E l'enganxa. */
  private updateTow(dt: number, interact: boolean) {
    const p = this.player;
    this.towWarning = null;
    for (const [id, o] of this.objects) {
      const towed = this.tow?.id === id && this.tow.attached;
      if (!towed && !o.obj.userData.still) {
        o.obj.rotation.y += dt * 0.15;
        o.obj.rotation.z = Math.sin(this.now * 0.5) * 0.3;
      }
      const eye = o.obj.getObjectByName('ull');
      if (eye) eye.visible = Math.sin(this.now * 7) * Math.sin(this.now * 2.3) > -0.3;
    }
    const r = this.tow, o = r ? this.objects.get(r.id) : undefined;
    // (l'Escarabat, o un cable millor, gairebé no frena)
    p.limit = r?.attached && o ? 0.62 + 0.38 * this.extras.tow : 1;
    // (el tren del Rorqual, en creuer, va a una cinquena part: les guardes l'atrapen amb el turbo)
    p.cruiseFactor = r?.attached && o ? 0.4 : this.train?.length ? 0.36 : 1;
    // (una càrrega que no es deixa portar de pressa: vegeu `Phase.towCruise`)
    const slow = this.mission?.current?.towCruise;
    if (slow && r?.attached && o) p.cruiseFactor = Math.min(p.cruiseFactor, slow / (p.spec.cruise ?? CRUISE));
    this.towSize = 0;
    this.cable.visible = false;
    if (!r || !o || !p.alive) return;
    // (la mida de la càrrega: el buc del Rorqual, al darrere de la Cantimplora, va lluny i s'enganxa des de més lluny)
    const size = (o.obj.userData.r ??= new THREE.Box3().setFromObject(o.obj).getBoundingSphere(new THREE.Sphere()).radius) as number;
    if (!r.attached) {
      if (p.pos.distanceTo(o.obj.position) < Math.max(45, p.spec.radius + size + 20)) {
        this.towWarning = t('ui.game.tow.attach', { how: this.offer('tow'), thing: o.phrase });
        if (interact) r.attached = true;
      } else this.towWarning = t('ui.game.tow.near', { thing: o.phrase });
      return;
    }
    this.towSize = size;
    if (this.mission?.current?.cutTow) this.cutTow(dt, o.obj.position, size);
    const want = p.pos.clone().addScaledVector(p.forward(), -Math.max(20, p.spec.radius + size + 8));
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

  /** La mida del que remolques (0, res): la càmera s'allunya perquè es vegi (vegeu `updateCamera`). */
  private towSize = 0;
  private towCutK = 0;

  /** Els ferrallers (les guardes que cacen) van al cable del remolc: `CUT_T` segons a tocar de la càrrega, i el tallen. */
  private cutTow(dt: number, at: THREE.Vector3, size: number) {
    const guards = this.ships.filter((s) => s.equip === 'draga' && s.alive && s.kind === 'guard' && s.stunned <= this.now && !(s.brain instanceof RetreatBrain));
    for (const g of guards) if (g.brain instanceof HunterBrain && g.pos.distanceTo(at) < 2500) g.brain = new CutterBrain(() => (this.tow ? (this.objects.get(this.tow.id)?.obj.position ?? null) : null));
    const near = guards.filter((g) => g.pos.distanceTo(at) < size + CUT_D);
    this.towCutK = near.length ? this.towCutK + dt : 0;
    if (near.length) this.towWarning = t('ui.game.tow.cutting', { pct: Math.min(99, Math.round((100 * this.towCutK) / (CUT_T * 2))) });
    if (this.towCutK < CUT_T * 2 || !this.tow) return;
    this.towCutK = 0;
    this.tow.attached = false;
    // (la que l'ha tallat se n'allunya una estona: hi ha temps de tornar-lo a enganxar)
    for (const g of near) {
      g.brain = new RetreatBrain(g.pos.clone().sub(at).normalize(), this.now);
      this.backAt.set(g, this.now + 18);
    }
    this.so.alarm();
    this.banner(t('ui.game.tow.cut'), 3);
  }
  /** Quan tornen els ferrallers que han tallat el cable. */
  private readonly backAt = new Map<Ship, number>();
  private cutBack() {
    for (const [g, at] of this.backAt) {
      if (g.alive && at > this.now) continue;
      this.backAt.delete(g);
      if (g.alive && this.mission?.current?.cutTow && this.ships.includes(g)) g.brain = this.huntress(this.player.pos);
    }
  }

  // ─── Xocs, càpsula, bots ───────────────────────────────────────────────────────

  private die(s: Ship) {
    this.soA(s.pos, (d) => this.so.explosion(d));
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
      // La supervivència del simulador s'acaba aquí: el temps aguantat és el resultat.
      if (this.missionDef?.simulator?.survival && this.mission && this.completedAt === null) {
        this.shake = 1.5;
        s.cruising = false;
        this.mission.done = true;
        this.hud.objective(null);
        this.finishMission();
        return;
      }
      this.shake = 1.5;
      s.cruising = false;
      const g = new THREE.Group();
      const pod = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), new THREE.MeshStandardMaterial({ color: '#f4f1fb', flatShading: true }));
      g.add(pod, glowSprite('#7ef0d0', 8));
      g.position.copy(s.pos);
      this.world.scene.add(g);
      this.capsule = { mesh: g, until: this.now + 6 };
      if (this.tow) this.tow.attached = false;
      for (const m of this.hoses.values()) m.release();
      const rescue = this.missionDef?.slots.some((c) => c.bot === 'tomas');
      this.captured = !this.mission && !!this.control?.alarmed;
      this.hud.banner(t(this.captured ? 'ui.game.capsule.captured' : rescue ? 'ui.game.capsule.tomas' : 'ui.game.capsule.junta'));
      if (rescue) this.radio.say(['tomas-tow'], true);
      return;
    }
    for (const [id, b] of this.bots) {
      if (b.ship !== s) continue;
      b.back = this.now + 15;
      this.radio.say([`${id}-retreat`], true);
    }
  }

  private updateCapsule() {
    const c = this.capsule;
    if (!c) return;
    c.mesh.rotation.y += 0.02;
    if (this.now < c.until) return;
    this.world.scene.remove(c.mesh);
    this.capsule = null;
    if (this.captured) {
      this.captured = false;
      this.hud.banner(null);
      this.capture();
      return;
    }
    const m = this.missionDef;
    // Una fase pot tenir el seu lloc de tornada (la fugida de «Vuit vàlvules»: a la boca de l'hangar, amb les guardes
    // encara a sobre: si no, morir seria la manera més ràpida de fugir).
    const phaseRespawn = this.mission?.current?.respawn;
    const r = this.world.places[phaseRespawn ?? m?.respawn ?? 'ferrum-beacon-respawn']!;
    this.player.revive();
    // (si ja havies fet la feina i anaves a cobrar, la Confraria et porta a cobrar: igual a totes les missions)
    const paid = this.returning && !!this.mission;
    // (si el lloc és davant d'una boca, mirant enfora)
    const ent = phaseRespawn ? Object.values(this.world.entrances).find((e) => e.front.distanceTo(r.pos) < 1) : undefined;
    const look = ent
      ? r.pos.clone().multiplyScalar(2).sub(ent.mouth)
      : m?.respawn ? this.world.places[m.start.facing]!.pos : this.far.ringPos.clone().add(new THREE.Vector3(0, 0, -400));
    // La càpsula no et porta lluny de la feina: si el lloc de tornada és lluny del que feies, et deixa a prop d'on has
    // caigut (una mica enrere, cap a la base, i fora de les roques); les guardes, de tota manera, et perden.
    const at = r.pos.clone();
    let lookAt = look;
    const work = !phaseRespawn && !paid && m && !m.simulator ? (this.currentDestination()?.pos ?? c.mesh.position) : null;
    if (work && r.pos.distanceTo(work) > CAPSULE_NEAR) {
      const fell = c.mesh.position;
      at.copy(fell).addScaledVector(r.pos.clone().sub(fell).normalize(), Math.min(CAPSULE_BACK, fell.distanceTo(r.pos)));
      for (const o of [...this.world.rocks, ...this.world.planets.map((x) => ({ pos: x.pos, r: x.r + 80 }))]) {
        const d = at.distanceTo(o.pos), min = o.r + 30;
        if (d < min) at.copy(o.pos).addScaledVector(at.clone().sub(o.pos).normalize(), min);
      }
      lookAt = work.clone();
    }
    this.player.place(at, lookAt);
    this.player.speed = 30;
    this.rescues++;
    // Si la fase demana amagar-se, el temps amagada compta des d'ara, i les guardes no se'n van.
    const hiding = !!findCond(this.fq, 'hidden');
    this.lastSeen = hiding ? this.now : this.now - 999;
    // (una fugida a mitges torna a començar: les guardes tornaran a sortir; vegeu `MissionRunner.rescued`)
    if (!phaseRespawn) this.mission?.rescued();
    // Les guardes que la caçaven la perden. (si la fase demana guardes sense motors, no se'n van: sense guardes, la
    // fase no s'acabaria mai)
    const needGuards = !!findCond(this.fq, 'stunned') && this.stunned < (findCond(this.fq, 'stunned')?.stunned ?? 0);
    for (const s of this.ships) {
      if (!(s.brain instanceof HunterBrain)) continue;
      if (hiding && phaseRespawn) continue;
      if (needGuards && s.equip === 'draga' && s.kind === 'guard') continue;
      const pt = this.patrols.get(s);
      if (pt) this.placePatrol(s, pt);
      else s.brain = new RetreatBrain(s.pos.clone().sub(at).normalize(), this.now);
    }
    this.hud.banner(null);
    this.camera.position.copy(this.player.pos).add(new THREE.Vector3(0, 6, 30));
    if (paid) this.finishMission();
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

  /**
   * L'Iri o la Bru (quan fan d'ajudant, `HELPERS`) responen les guardes: si una t'acaba de disparar, hi va i la pica (li apaga els motors uns
   * segons, no la destrueix). No disparem mai primer: només pica les que ja t'han disparat.
   */
  private iriSupport() {
    const who = HELPERS.find((id) => this.bots.get(id)?.role === 'helper'), p = this.player, now = this.now;
    const b = who ? this.bots.get(who) : undefined;
    if (!b || !(b.ship.brain instanceof EscortBrain)) return;
    const brain = b.ship.brain;
    const can = (g: Ship | null): g is Ship =>
      !!g && g.alive && g.equip === 'draga' && g.kind === 'guard' && !g.passive && g.stunned <= now && ((g.brain instanceof HunterBrain && !g.brain.lost && g.pos.distanceTo(p.pos) < 500) || (g.brain instanceof CutterBrain && g.pos.distanceTo(p.pos) < 700));
    if (!b.ship.alive || !p.alive) {
      brain.target = null;
      return;
    }
    if (!can(brain.target)) brain.target = null;
    // (les que van a tallar un cable, el del tren o el del remolc, ja han començat: no cal esperar que disparin)
    const cutters = this.ships.some((g) => g.brain instanceof CutterBrain && can(g));
    if (!brain.target && (now - this.attacked < 4 || cutters) && now >= this.iriStingAt) {
      let bd = Infinity;
      for (const g of this.ships) {
        if (!can(g)) continue;
        const d = g.pos.distanceTo(p.pos);
        if (d < bd) {
          bd = d;
          brain.target = g;
        }
      }
    }
    const g = brain.target;
    if (!g || now < this.iriStingAt || b.ship.pos.distanceTo(g.pos) > 90) return;
    g.stunned = now + IRI_STING_S;
    this.iriStingAt = now + IRI_STING_EVERY;
    brain.target = null;
    if (g.brain instanceof CutterBrain && ++g.brain.stings >= 2) g.brain = new RetreatBrain(g.pos.clone().sub(p.pos).normalize());
    this.effects.spawn(g.pos, '#ffd166', 26, 0.6, 1.6);
    this.soA(g.pos, (d, pan) => this.so.shot(d, pan));
    if (now - this.iriLine > 50) {
      this.radio.say([`${who}-sting-${this.iriLine < 0 ? 1 : 2}`]);
      this.iriLine = now;
    }
  }

  /** La Vet fa d'escut: si és a prop, et recarrega l'escut. (I la Cigonya fa el mateix amb qui vola a prop seu.) */
  private vetSupport(dt: number) {
    if (this.cls.abilities.includes('heal') && this.player.alive)
      for (const b of this.bots.values())
        if (b.ship.alive && b.ship.pos.distanceTo(this.player.pos) < 160) b.ship.shield = Math.min(b.ship.spec.shield, b.ship.shield + 14 * dt);
    const vet = this.bots.get('vet')?.ship, p = this.player;
    this.vetCharging = false;
    if (vet) this.vetRay();
    if (!vet || !vet.alive || !p.alive || p.shield >= p.spec.shield) return;
    if (vet.pos.distanceTo(p.pos) > 160) return;
    this.vetCharging = true;
    p.shield = Math.min(p.spec.shield, p.shield + 9 * dt);
    if (this.now - this.vetLine > 70 && p.shield < p.spec.shield * 0.4) {
      this.vetLine = this.now;
      this.radio.say(['vet-shield'], true);
    }
  }

  /**
   * La Vet també respon (tasca 1229): si una guarda t'acaba de disparar, li congela els motors amb el raig, de lluny
   * estant i sense deixar d'escortar-te. Com l'Iri, mai no dispara primer.
   */
  private vetRay() {
    const vet = this.bots.get('vet')!.ship, p = this.player, now = this.now;
    this.vetBeam.updateBeam(vet.pos.clone().addScaledVector(vet.forward(), 4), now, vet.alive);
    if (!vet.alive || !p.alive || now < this.vetRayAt || now - this.attacked > 4 || vet.pos.distanceTo(p.pos) > 300) return;
    let g: Ship | null = null, bd = VET_RAY_RANGE;
    for (const s of this.ships) {
      if (!s.alive || s.equip !== 'draga' || s.kind !== 'guard' || s.passive || s.stunned > now || !(s.brain instanceof HunterBrain) || s.brain.lost) continue;
      const d = s.pos.distanceTo(p.pos);
      if (d < bd && this.world.sees(vet.pos, s.pos)) (bd = d), (g = s);
    }
    if (!g) return;
    this.vetRayAt = now + VET_RAY_EVERY;
    g.stunned = now + VET_RAY_S;
    this.frozen.set(g, g.stunned);
    this.vetBeam.shoot(this.world.scene, g.pos, now);
    this.effects.spawn(g.pos, '#dff3ff', 40, 0.9, 1.8);
    this.soA(g.pos, (d) => this.so.freeze(d));
    if (now - this.vetRayLine > 50) {
      this.radio.say([`vet-ray-${this.vetRayLine < 0 ? 1 : 2}`], true);
      this.vetRayLine = now;
    }
  }

  /**
   * Les guardes que et persegueixen mentre has de fugir i amagar-te (`hidden`) es cansen: van justes de combustible, i al
   * cap d'una estona de tenir-te al davant ho deixen. Amagar-se continua sent més ràpid, però cap fugida no dura per
   * sempre. Cada cop que et destrueixen en aquesta fase, es cansen abans.
   */
  private tireHunters(dt: number) {
    const m = this.mission;
    if (!m || m.done || !this.player.alive || !findCond(this.fq, 'hidden')) return;
    if (this.chaseOf !== m.phase) {
      this.chaseOf = m.phase;
      this.chase = new WeakMap();
      this.chaseDeaths = this.deaths;
    }
    const limit = Math.max(CHASE_MIN, CHASE_S - (this.deaths - this.chaseDeaths) * CHASE_LESS);
    for (const s of this.ships) {
      if (!s.alive || !(s.brain instanceof HunterBrain) || s.brain.lost) continue;
      const k = (this.chase.get(s) ?? 0) + dt;
      this.chase.set(s, k);
      // (no totes alhora: cadascuna una mica després de l'altra)
      if (k < limit + (s.tag % 3) * 5) continue;
      const pt = this.patrols.get(s);
      if (pt) this.placePatrol(s, pt);
      else s.brain = new RetreatBrain(s.pos.clone().sub(this.player.pos).normalize(), this.now);
      if (this.now - this.tiredLine > 60) {
        this.tiredLine = this.now;
        this.radio.say(['kessel-low-fuel'], true);
      }
    }
  }
  private chase = new WeakMap<Ship, number>();
  private chaseOf = -1;
  private chaseDeaths = 0;
  private tiredLine = -999;

  private bump(n: THREE.Vector3, hard: boolean, dmg: number) {
    const p = this.player;
    p.vel.reflect(n).multiplyScalar(0.35);
    p.speed *= 0.35;
    if (p.cruising) this.stopCruise(t('ui.game.cruise.crashed'));
    this.so.crash(hard);
    if (hard && this.now - this.lastBump > 0.6) {
      this.lastBump = this.now;
      p.hit(dmg, this.now);
      this.shake = 1;
      this.hud.hurt();
      if (!p.alive) this.die(p);
    }
  }

  /** La mida de la nau (el radi de l'esfera que tanca el model; el radi de xoc és més petit), feta un cop. */
  private size(s: Ship): number {
    let r = s.obj.userData.size as number | undefined;
    if (r === undefined) {
      const q = s.obj.quaternion.clone(), at = s.obj.position.clone();
      s.obj.quaternion.identity();
      s.obj.position.set(0, 0, 0);
      s.obj.updateMatrixWorld(true);
      // (només el buc: ni la llanterna de les patrulles, ni les flames, ni res transparent)
      const box = new THREE.Box3();
      s.obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !o.visible) return;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (mats.some((x) => x.transparent)) return;
        box.union(new THREE.Box3().setFromObject(m));
      });
      const sph = box.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), 0) : box.getBoundingSphere(new THREE.Sphere());
      s.obj.quaternion.copy(q);
      s.obj.position.copy(at);
      s.obj.updateMatrixWorld(true);
      r = Math.max(s.spec.radius, sph.radius);
      s.obj.userData.size = r;
    }
    return r;
  }

  /** Les guardes no es fiquen dins de les naus de la Confraria: si s'hi acosten massa, s'aparten. */
  private separate() {
    const ours = [this.player, ...[...this.bots.values()].map((b) => b.ship)].filter((s) => s.alive);
    for (const g of this.ships) {
      if (!g.alive || g.equip !== 'draga' || g.kind !== 'guard') continue;
      for (const o of ours) {
        const min = (this.size(g) + this.size(o)) * 0.75 + 4;
        const d = g.pos.distanceTo(o.pos);
        if (d >= min) continue;
        const n = d > 1e-3 ? g.pos.clone().sub(o.pos).divideScalar(d) : new THREE.Vector3(0, 1, 0);
        g.obj.position.addScaledVector(n, min - d);
        const into = -g.vel.clone().sub(o.vel).dot(n);
        if (into > 0) g.vel.addScaledVector(n, into);
        g.obj.updateMatrixWorld();
      }
    }
  }

  /** Fregar una paret: es treu la velocitat que hi entra, i sona (de tant en tant) un frec. */
  private lastScrape = 0;
  private scrape(n: THREE.Vector3, into: number) {
    const p = this.player;
    p.vel.addScaledVector(n, into);
    p.speed *= 0.995;
    if (p.cruising) this.stopCruise(t('ui.game.cruise.crashed'));
    if (this.now - this.lastScrape > 0.5) {
      this.lastScrape = this.now;
      this.so.crash(false);
    }
  }

  private collide() {
    const p = this.player;
    const coupled = [...this.hoses.values()].some((m) => m.attached !== null);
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
    for (const r of this.world.rocks) {
      const min = r.r + p.spec.radius;
      const d = p.pos.distanceTo(r.pos);
      if (d >= min) continue;
      const n = p.pos.clone().sub(r.pos).normalize();
      p.pos.copy(r.pos).addScaledVector(n, min);
      // Com amb l'estació: de cara i de pressa, xoc i mal; a poc a poc o de biaix, llisca (i recolzada, en pots sortir).
      const sp = p.speed, into = -p.vel.dot(n);
      if (into <= 0) continue;
      if (into > 25 || into > p.vel.length() * 0.5) this.bump(n, sp > 30, 12);
      else this.scrape(n, into);
    }
    // L'estació i la Draga: a poc a poc (a dins del moll) no fa mal.
    // De cara, xoc (frena i, de pressa, fa mal); de biaix, la nau llisca per la paret: només perd la part de la
    // velocitat que hi anava a dins (si no, fregant una paret quedava enganxada, frenant a cada fotograma).
    for (const so of this.world.solids) {
      const sp = p.speed;
      const n = so.push(p.pos, p.spec.radius);
      if (!n) continue;
      const into = -p.vel.dot(n);
      if (into <= 0) continue;
      if (into > 25 || into > p.vel.length() * 0.5) this.bump(n, sp > 30, Math.min(30, 6 + sp * 0.12));
      else this.scrape(n, into);
    }
    for (const pl of this.world.planets) {
      if (this.atm.state === 'entering' && pl.id === this.atm.planet) continue;
      const d = p.pos.distanceTo(pl.pos);
      if (d >= pl.r + 20) continue;
      const n = p.pos.clone().sub(pl.pos).normalize();
      p.pos.copy(pl.pos).addScaledVector(n, pl.r + 20);
      this.bump(n, true, 20);
    }
    p.obj.updateMatrixWorld();
  }

  /** La nau amagada perquè la vista és des de la cabina (per tornar-la a ensenyar). */
  private hiddenByCockpit = false;
  private readonly eye = new THREE.Vector3();
  /** L'angle de visió de la vista d'ara, sense el que hi afegeix la velocitat (vegeu `updateCamera`). */
  private baseFov = 68;
  /** La cabina en 3D de la vista de dins (cabina.ts): es fa la primera vegada que es fa servir. */
  private cabin: Cockpit | null = null;
  private cabinOn = false;

  /** Els primers segons d'acoblament a una mànega: la càmera fa el pla de costat (vegeu `updateCamera`). */
  private hoseShot(): boolean {
    for (const m of this.hoses.values()) if (m.attached !== null && m.attached < 2.6) return true;
    return false;
  }

  private updateCamera(dt: number) {
    const cam = this.camera, p = this.player;
    // Les vistes de dins (V): la càmera als ulls de la pilot (`seat`, o el davant de la nau) i la
    // nau amagada. A la de la cabina, la cabina de la seva classe per sobre (cabina.ts); a la del casc, res: l'espai
    // net, i l'escut i el buc en dos arcs al voltant de la mira (hud.ts).
    const view = p.alive ? this.input.view : 'outside';
    const inside = view !== 'outside', cockpit = view === 'cockpit';
    this.cabinOn = cockpit;
    this.hud.helmet(view === 'helmet');
    if (this.input.viewChanged) {
      this.input.viewChanged = false;
      this.hud.banner(t(`ui.game.view.${this.input.view}`));
      this.bannerFins = this.now + 1.4;
    }
    this.so.cabin(inside);
    if (inside !== this.hiddenByCockpit) {
      p.obj.visible = !inside;
      this.hiddenByCockpit = inside;
    }
    if (inside) {
      if (p.seat) p.seat.getWorldPosition(this.eye);
      else this.eye.copy(p.pos).addScaledVector(p.forward(), p.spec.radius * 0.5).add(new THREE.Vector3(0, p.spec.radius * 0.3, 0).applyQuaternion(p.obj.quaternion));
      if (cockpit) {
        // (el cap es queda una mica enrere quan acceleres i gires: la cabina es mou davant dels ulls)
        this.cabin ??= new Cockpit(SUN_DIR, this.world.scene.environment, () => quality.level !== 'low');
        this.cabin.setShip(this.sim?.cls ?? activeShip(season).cls);
        this.cabin.follow(dt, p.vel, p.obj.quaternion, p.boosting);
        cam.position.copy(this.eye).add(this.cabin.headWorld);
        cam.quaternion.slerp(p.obj.quaternion, 1 - Math.exp(-dt * 14));
      } else {
        // (sense marc no es veuria que el cap s'endarrereix: només semblaria que la vista va tova; el gir, poc suavitzat)
        cam.position.copy(this.eye);
        cam.quaternion.slerp(p.obj.quaternion, 1 - Math.exp(-dt * 24));
      }
    } else if (p.alive && this.hoseShot()) {
      // Acoblada a la mànega: un pla de costat (la Bessona, la cistella i la mànega cap a la Cantimplora), i torna enrere.
      const k = Math.max(0.75, p.spec.radius / 3.2) ** 0.85;
      const q = p.obj.quaternion, f = p.forward();
      const target = p.pos.clone().addScaledVector(f, 8 * k);
      const eye = p.pos.clone()
        .add(new THREE.Vector3(1, 0, 0).applyQuaternion(q).multiplyScalar(24 * k))
        .add(new THREE.Vector3(0, 1, 0).applyQuaternion(q).multiplyScalar(5 * k))
        .addScaledVector(f, -3 * k);
      const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0).applyQuaternion(q)));
      cam.position.addScaledVector(p.vel, dt);
      cam.position.lerp(eye, 1 - Math.exp(-dt * 3));
      cam.quaternion.slerp(want, 1 - Math.exp(-dt * 4));
    } else if (p.alive) {
      // (les naus grosses, més de lluny)
      const k = Math.max(0.75, p.spec.radius / 3.2) ** 0.85;
      // (prou amunt perquè la nau quedi per sota de la mira i no tapi el que hi ha al davant)
      // (i si remolques una cosa grossa, encara més, que es vegi què portes)
      const tw = this.towSize > 12 ? this.towSize : 0;
      const off = new THREE.Vector3(0, 4.8 * k + tw * 1.1, 15 * k + tw * 3.2 + (p.boosting ? 3 : 0) + (p.cruising ? 5 : 0)).applyQuaternion(p.obj.quaternion).add(p.pos);
      cam.position.addScaledVector(p.vel, dt);
      cam.position.lerp(off, 1 - Math.exp(-dt * 8));
      cam.quaternion.slerp(p.obj.quaternion, 1 - Math.exp(-dt * 6));
      // (dins d'un moll, la Draga o la drassana: si hi ha una paret entre la nau i la càmera, la càmera s'hi acosta)
      this.keepCameraOut(p.pos, cam.position);
    } else if (this.capsule) {
      const a = this.now * 0.35;
      const c = this.capsule.mesh.position;
      cam.position.lerp(new THREE.Vector3(c.x + Math.sin(a) * 34, c.y + 12, c.z + Math.cos(a) * 34), 1 - Math.exp(-dt * 2));
      cam.lookAt(c);
    }
    for (const m of this.hoses.values()) m.hideNear(inside ? this.eye : null);
    if (this.shake > 0.01) {
      // (des de la cabina, la sacsejada és més petita: si no, el cap sortiria fora de la nau)
      cam.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shake * (inside ? 0.04 : 1)));
      this.shake *= Math.exp(-dt * 6);
    }
    if (cockpit && this.cabin) {
      const act = activeShip(season), c = p.controls;
      this.cabin.place(cam.position, p.obj.quaternion, {
        speed: p.speed, maxSpeed: p.spec.maxSpeed, boostSpeed: p.spec.boostSpeed, throttle: this.input.throttle, boosting: p.boosting, cruising: p.cruising,
        shield: p.shield / p.spec.shield, hull: p.hull / p.spec.hull, water: this.waterOn() ? tankOf(season, act) / capacity(season, act) : null,
        pitch: c.pitch, yaw: c.yaw, roll: c.roll,
      }, dt);
    }
    // (el casc, una mica més obert: com que no es veu res de la nau, les roques que passen pels costats donen la velocitat;
    // en canviar de vista, l'angle salta amb la càmera, que si no semblaria un zoom)
    const base = view === 'helmet' ? 75 : 68;
    cam.fov += base - this.baseFov;
    this.baseFov = base;
    const fov = base + (p.boosting ? 12 : 0) + (p.cruising ? 18 : Math.min(1, p.speed / p.spec.maxSpeed) * 4);
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 4));
    cam.updateProjectionMatrix();
  }

  private readonly camRay = new THREE.Raycaster();
  private readonly camMeshes = new Map<Solid, THREE.Mesh[]>();
  private readonly camSphere = new THREE.Sphere();

  /**
   * Si hi ha geometria (les malles dels sòlids: molls, la Draga, la drassana) entre la nau i la càmera, acosta la
   * càmera a la nau, per davant del primer tall. Es mira en tots dos sentits: les cares només es veuen d'un costat.
   */
  private keepCameraOut(ship: THREE.Vector3, cam: THREE.Vector3) {
    const len = ship.distanceTo(cam);
    if (len < 1) return;
    const dir = cam.clone().sub(ship).divideScalar(len);
    let near = len;
    const close: THREE.Mesh[] = [];
    const boxes: ReturnType<Solid['near']> = [];
    for (const so of this.world.solids) {
      if (!sphereSeg(ship, cam, so.centre, so.radius + 50)) continue;
      if (so.still) {
        const around = so.near(ship, cam, 3);
        const hit = Solid.boxHit(around, ship, dir, len);
        if (hit !== null) near = Math.min(near, hit);
        boxes.push(...around);
        continue;
      }
      let meshes = this.camMeshes.get(so);
      if (!meshes) {
        meshes = [];
        so.obj.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || !m.geometry) return;
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          if (mats.every((x) => x.transparent && x.opacity < 0.6 || x.depthWrite === false)) return;
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          meshes!.push(m);
        });
        this.camMeshes.set(so, meshes);
      }
      for (const m of meshes) {
        if (!m.visible) continue;
        this.camSphere.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
        if (!sphereSeg(ship, cam, this.camSphere.center, this.camSphere.radius + 3)) continue;
        close.push(m);
        if (!sphereSeg(ship, cam, this.camSphere.center, this.camSphere.radius)) continue;
        for (const back of [false, true]) {
          const hit = this.camHit(m, back ? cam : ship, back ? dir.clone().negate() : dir, len);
          if (hit !== null) near = Math.min(near, back ? len - hit : hit);
        }
      }
    }
    if (near < len) cam.copy(ship).addScaledVector(dir, Math.max(0.6, near - 1.2));
    // I que cap paret no quedi enganxada a la càmera (el pla proper la talla: mitja pantalla negra o de color pla):
    // se n'aparta, i si tot i així en té una a tocar, el pla proper s'acosta.
    let min = Infinity;
    if (close.length || boxes.length)
      for (let pass = 0; pass < 2; pass++)
        for (const d of Game.CAM_DIRS) {
          let hit = boxes.length ? Solid.boxHit(boxes, cam, d, Game.CAM_CLEAR) : null;
          for (const m of close) {
            const h = this.camHit(m, cam, d, Game.CAM_CLEAR);
            if (h !== null && (hit === null || h < hit)) hit = h;
          }
          if (hit === null) continue;
          min = Math.min(min, hit);
          if (pass === 0) cam.addScaledVector(d, -(Game.CAM_CLEAR - hit) * 0.5);
        }
    const want = min < 1 ? 0.08 : 0.5;
    if (this.camera.near !== want) {
      this.camera.near = want;
      this.camera.updateProjectionMatrix();
    }
  }

  /** On toca una paret el segment (per a la càmera): amb la graella de camgrid.ts, que és molt més ràpida. */
  private camHit(m: THREE.Mesh, from: THREE.Vector3, dir: THREE.Vector3, far: number): number | null {
    if (gridable(m)) return segmentHit(m, from, dir, far);
    this.camRay.set(from, dir);
    this.camRay.far = far;
    return this.camRay.intersectObject(m, false)[0]?.distance ?? null;
  }

  /** Les direccions on es mira si la càmera té una paret a tocar, i fins on (m). */
  private static readonly CAM_DIRS = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1],
  ].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
  private static readonly CAM_CLEAR = 1.6;

  private updateHud() {
    this.checkMark();
    const p = this.player, w = innerWidth, h = innerHeight;
    if (this.lamp?.visible) {
      this.lamp.position.copy(p.pos).addScaledVector(p.forward(), 3);
      this.lamp.target.position.copy(p.pos).addScaledVector(p.forward(), 60);
      this.lampBeam?.position.copy(this.lamp.position);
      this.lampBeam?.lookAt(this.lamp.target.position);
    }
    this.hud.bars(p.shield / p.spec.shield, p.hull / p.spec.hull, p.boostEnergy, p.speed, p.controls.throttle);
    this.hud.arcs(p.shield / p.spec.shield, p.hull / p.spec.hull, p.speed);
    if (this.missionDef) this.minHull = Math.min(this.minHull, p.alive ? p.hull / p.spec.hull : 0);
    this.hud.far(this.far.glowLight);
    // Els cronòmetres (només a les missions amb un límit de temps): el total i el del tram amb límit.
    const timed = this.missionDef?.phases.some((f) => f.limit) || this.missionDef?.simulator?.survival;
    const total = (this.completedAt ?? this.now) - this.missionT0;
    this.hud.clock(timed && this.mission ? total : null, this.mission?.clock ?? null);
    const list: Marker[] = [];
    const points: MapPoint[] = [];
    const pieces = this.pieces ? this.world.pieces[this.pieces] : undefined;
    if (pieces)
      for (const q of pieces.remaining) {
        list.push({ pos: q, label: this.pieceText('marker', 'ui.game.markers.piece'), cls: 'piece' });
        points.push({ pos: q, color: '#ffd166', shape: 'piece' });
      }
    // (el que busca l'escàner no es marca fins que no és a prop, `scanReveal`: el troba el senyal)
    const scan = this.mission && !this.mission.done ? this.mission.current?.scan : undefined;
    const scanAt = scan ? this.world.places[scan]?.pos : undefined;
    // (si el destí és l'objecte mateix, o el lloc on és, la marca del destí i prou)
    const going = this.completedAt === null ? this.currentDestination() : null;
    // (el far que es defensa, si la marca del destí o la de l'anell per reencendre no hi és ja: sortiria el nom dos cops)
    const beaconLabel = t('places.ferrum-beacon');
    const beaconMarked = [going, ...(this.mission?.waitingInteractions ?? []).map((id) => ({ pos: this.world.places[id]?.pos, label: t(`places.${id}`) }))]
      .some((x) => x?.pos && x.label === beaconLabel && x.pos.distanceTo(this.far.ringPos) < 80);
    if (this.missionDef && this.withSiphons(this.missionDef) && !beaconMarked) list.push({ pos: this.far.ringPos, label: beaconLabel, cls: 'beacon' });
    for (const [id, o] of this.objects)
      if (!(going && going.pos.distanceTo(o.obj.position) < 80) && !(this.tow?.id === id && this.tow.attached) && !(scanAt && o.obj.position.distanceTo(scanAt) < 60 && o.obj.position.distanceTo(p.pos) > this.scanReveal)) {
        list.push({ pos: o.obj.position, label: o.name, cls: 'object' });
        points.push({ pos: o.obj.position, color: '#ffd166' });
      }
    // (els blancs: els de la fase d'ara, i els altres només de prop, que no s'amunteguin)
    const ofPhase = findCond(this.fq, 'destroyed')?.destroyed;
    for (const b of this.targets) {
      if (b.done || (!(ofPhase && b.def.id.startsWith(ofPhase)) && b.pos.distanceTo(p.pos) > 300)) continue;
      list.push({ pos: b.pos, label: t('ui.game.markers.target', { name: b.def.name, pct: Math.ceil((100 * b.hp) / b.def.hp) }), cls: 'target' });
      points.push({ pos: b.pos, color: '#ff9a5a', label: b.def.name });
    }
    // (les roques d'un tap per trencar, com els blancs)
    const plug = findCond(this.fq, 'clearRocks')?.clearRocks;
    if (plug && this.completedAt === null)
      for (const r of this.world.rocksListIn(plug)) {
        list.push({ pos: r.pos, label: t('ui.game.markers.rock'), cls: 'target' });
        points.push({ pos: r.pos, color: '#ff9a5a' });
      }
    // (mentre fuges i t'amagues no hi ha destí: la nau que t'espera es marca també a la pantalla, per saber cap on tirar)
    const fleeing = this.completedAt === null && !going && !!findCond(this.fq, 'hidden');
    for (const { ship } of this.parked) {
      points.push({ pos: ship.pos, color: '#e67a28', shape: 'ship', label: ship.name });
      if (fleeing) list.push({ pos: ship.pos, label: ship.name, cls: 'home' });
    }
    const destination = going;
    // (si el destí és un blanc, ja hi ha la seva marca: no se n'hi posa una altra al damunt)
    if (this.entranceMark && destination) {
      list.push({ pos: this.entranceMark, label: t('ui.game.markers.entrance'), cls: 'destination' });
      points.push({ pos: this.entranceMark, color: '#ffd166', shape: 'destination' });
    } else if (destination && !this.targets.some((b) => b.pos === destination.pos)) {
      list.push({ pos: destination.pos, label: destination.label, cls: 'destination' });
      points.push({ pos: destination.pos, color: '#ffd166', shape: 'destination' });
    }
    // (el dipòsit de l'òrbita d'Aqua: a les naus que hi poden carregar, i si no van plenes)
    const tank = this.world.places[ECONOMY.orbitFill.place], act = activeShip(season);
    if (tank && this.rutes.group.visible && this.waterOn() && ECONOMY.orbitFill.ships.includes(act.cls) && tank.pos.distanceTo(p.pos) < 6000 && tankOf(season, act) < capacity(season, act) * 0.95)
      list.push({ pos: tank.pos, label: t('ui.game.routes.tank'), cls: 'ring' });
    for (const wi of this.mission?.waitingInteractions ?? []) {
      const l = this.world.places[wi];
      if (!l || (destination && l.pos.equals(destination.pos))) continue;
      list.push({ pos: l.pos, label: t(`places.${wi}`), cls: 'ring' });
      points.push({ pos: l.pos, color: '#b8fff0', shape: 'destination' });
    }
    for (const s of this.ships) {
      if (!s.alive || s === p || this.parked.some((x) => x.ship === s)) continue;
      if (s.equip === 'junta') {
        list.push({ pos: s.pos, label: s.name, cls: 'ally' });
        points.push({ pos: s.pos, color: '#b9aeff' });
        continue;
      }
      if (s.brain instanceof RetreatBrain) continue;
      const seeing = s.brain instanceof HunterBrain && s.brain.seeing;
      const patrol = s.brain instanceof PatrolBrain;
      list.push({ pos: s.pos, label: s.capped ? t('ui.game.markers.capped') : this.frozen.has(s) ? t('ui.game.markers.frozen', { s: Math.ceil(s.stunned - this.now) }) : s.stunned > this.now ? t('ui.game.markers.stunned') : s.name, cls: `enemy${s.draining ? ' drain' : ''}${s.passive ? ' passive' : ''}${seeing ? ' veu' : ''}${patrol ? ' patrulla' : ''}` });
      points.push({
        pos: s.pos,
        color: s.passive ? '#e0a29a' : patrol ? '#ffe6a0' : '#ff6a5a',
        shape: s.kind === 'guard' ? 'guard' : 'ship',
        sees: seeing,
        lantern: patrol ? s.pos.clone().addScaledVector(s.forward(), 100) : undefined,
      });
    }
    this.hud.markers(list, this.camera, p.pos, w, h);
    if (p.alive) this.hud.crosshair(p.pos.clone().addScaledVector(p.forward(), 300), this.camera, w, h, this.canFire && this.cls.cannons > 0);
    // (en vol lliure, on vas de debò: amb la deriva, no és on apunta el morro)
    const drift = p.alive && !p.assist && !p.cruising && p.speed > 2;
    this.hud.prograde(drift ? p.pos.clone().addScaledVector(p.vel, 300 / p.speed) : null, this.camera, w, h, drift && p.vel.dot(p.forward()) < 0);
    this.ray.draw(this.hud, this.camera, this.rayCandsNow, w, h, this.hasRay);
    // El botó tàctil: el fibló (sempre), o els canons (quan et disparen).
    const fb = this.cls.abilities.includes('sting'), tb = $('tsting');
    const show = fb || (this.cls.cannons > 0 && this.canFire);
    if (tb.classList.contains('hidden') === show) {
      tb.classList.toggle('hidden', !show);
      tb.textContent = fb ? t('ui.game.touch.sting') : this.hasRay ? t('ui.game.touch.ray') : t('ui.game.touch.fire');
    }
    const m = this.input.mouse;
    const r = Math.min(w, h) * 0.38;
    this.hud.mouseReticle(this.input.mouseSteer && m.active && this.input.device === 'keyboard' && p.alive ? w / 2 + m.x * r : null, h / 2 + m.y * r);
    for (const [id, b] of this.bots) $(`crew-${id}`)?.classList.toggle('off', !b.ship.alive);
    $('crew-tu')?.classList.toggle('off', !p.alive);
    $('crew-vet')?.classList.toggle('charging', this.vetCharging);
    if (!this.draw) return;
    if (!TEST) for (const m of season.marks ?? []) if (m.id !== season.markGo) points.push({ pos: new THREE.Vector3(m.x, p.pos.y, m.z), color: '#9fd8ff' });
    this.radar.draw(this.world, p, points, destination?.pos ?? null, this.fogNow > 0.5);
    const title = this.missionDef ? missionName(this.missionDef) : this.trip ? t('ui.game.map.trip', { mission: missionName(this.trip) }) : t('ui.game.map.free');
    if (this.map.open) this.map.draw({ world: this.world, player: p, destination, zone: this.objectiveZone(), points: [...points.filter((x) => x.label), ...(TEST ? [] : this.mapFleetPoints()), ...this.routePoints()], title, time: this.now, stations: TEST ? [] : this.mapStations(null), marks: TEST ? [] : this.mapMarks(), ...(TEST ? {} : this.mapFinds()) });
  }

  /**
   * El primer cop que t'acostes a un planeta on no es pot baixar (a menys d'1,3 radis, com l'avís per entrar a la
   * Lluna Tèbia), l'Iri o la Vet et diuen per què. Un cop per partida: es desa a l'estat (`noLanding.<planeta>`).
   */
  private noLanding() {
    const p = this.player;
    if (!p.alive || this.atm.inside || !this.calm()) return;
    for (const pl of this.world.planets) {
      const line = NO_LANDING[pl.id];
      const k = `noLanding.${pl.id}`;
      if (!line || state[k] || p.pos.distanceTo(pl.pos) > pl.r * 1.3) continue;
      if (LANDS_LATER.includes(pl.id) && season.done.includes('maw')) continue;
      state[k] = true;
      saveState();
      // (a la Gris, quan la Draga ja se n'ha anat, no es diu que se la beu)
      this.radio.say([pl.id === 'gris' && season.done.includes('draga') ? 'vet-no-land-gris-after' : line]);
    }
  }

  /**
   * Si es pot dir una línia d'ambient (com la dels planetes on no es baixa): la ràdio calla, no t'han vist fa poc i no
   * hi ha cap guarda de la Draga a prop. Si no, la línia espera (es torna a mirar a cada fotograma).
   */
  private calm() {
    if (this.radio.busy || this.now - this.lastSeen < 10) return false;
    const p = this.player;
    return !this.ships.some((s) => s.alive && s.equip === 'draga' && s.kind === 'guard' && s.pos.distanceTo(p.pos) < 1500);
  }

  /** L'objectiu que toca en tornar de la superfície: el de la fase de la missió, el de tornar a una estació o el de sempre. */
  private restoreObjective() {
    const f = this.mission && !this.mission.done ? this.mission.current : null;
    // (de camí a una missió acceptada, el viatge: on començar-la)
    const trip = !f && !this.returning && this.trip ? t('ui.game.trip.objective', { place: t(`places.${this.meet(this.trip)}`) }) : null;
    const mark = !f && !this.returning ? this.markObjective() : null;
    this.hud.objective(f ? (fill(t(f.objective, { how: this.howMid })) ?? t(f.objective, { how: this.howMid })) : this.returning ? this.returnObjective() : (mark ?? trip ?? this.freeObjective()));
  }

  /** A la superfície, la feina de la fase que es fa aterrada a la plataforma (p. ex. descarregar), amb el tant per cent. */
  surfacePrompt(): string | null {
    const f = this.mission && !this.mission.done ? this.mission.current : null;
    const c = f ? findCond(f.doneWhen, 'landSurface') : null;
    if (!f?.actionText || !c?.seconds) return null;
    const s = this.atm.sup?.onPadAt(c.landSurface) ?? 0;
    return s > 0 ? t('ui.game.prompt.measuring', { action: t(f.actionText), pct: Math.min(100, Math.round((s / c.seconds) * 100)) }) : null;
  }

  /** Les estacions que ja hi són (les de la temporada 2, després de «La gola»: vegeu `StationDef.after`). */
  private stationsNow(): [string, StationDef][] {
    const n = TEST ? -1 : season.done.length;
    if (this.openStations?.n !== n) this.openStations = { n, list: Object.entries(STATIONS).filter(([, e]) => stationOpen(e, TEST ? null : season.done)) };
    return this.openStations.list;
  }
  private openStations: { n: number; list: [string, StationDef][] } | null = null;

  /** Les estacions, per al mapa del sistema: amb les missions del tauler i les naus teves que hi són aparcades. */
  private mapStations(here: string | null): MapStation[] {
    return this.stationsNow().flatMap(([id, e]) => {
      const l = this.world.places[e.place];
      if (!l) return [];
      const ships = season.fleet.filter((n) => n.at === id).map((n) => shipClassName(n.cls));
      return [{ pos: l.pos, label: stationName(id), missions: boardOf(season, id).length, ships, here: id === here }];
    });
  }

  /** Les naus de la flota que no són a cap estació (la Kessel se les ha quedat a la Draga), per al mapa. */
  /**
   * La boira i el que s'ha descobert, per al mapa. Dins la zona d'un far encès, les gravacions, les coses per veure i
   * els racons que encara no has trobat són «?»; les gotes no (són per als que miren bé): només surten si l'escàner les
   * ha captat de passada, com tot el que és fora de les zones enceses.
   */
  private mapFinds(): { fog: MapFog[]; finds: MapFind[]; storms: { pos: THREE.Vector3; radius: number }[]; dry: { pos: THREE.Vector3; radius: number } | null } {
    const fog: MapFog[] = this.lighthouses.filter((l) => !l.def.from || season.done.includes(l.def.from)).map((l) => ({ pos: new THREE.Vector3(...l.def.reveals.pos), radius: l.def.reveals.radius, lit: l.lit }));
    const clear = (p: THREE.Vector3) => fog.some((f) => f.lit && Math.hypot(p.x - f.pos.x, p.z - f.pos.z) < f.radius);
    const finds: MapFind[] = [];
    const add = (id: string, pos: THREE.Vector3, found: boolean, lightShows = true) => {
      if (found) finds.push({ pos, kind: 'found' });
      else if ((lightShows && clear(pos)) || season.sensed?.includes(id)) finds.push({ pos, kind: 'signal' });
    };
    for (const d of DROPS) add(d.id, new THREE.Vector3(...d.pos), !!season.drops?.includes(d.id), false);
    for (const r of RECORDINGS) if (shown(r) && reached(r, season)) add(r.id, new THREE.Vector3(...r.pos), !!season.recordings?.includes(r.id));
    for (const x of SIGHTS) if (shown(x) && reached(x, season)) add(x.id, new THREE.Vector3(...x.pos), !!season.sights?.includes(x.id));
    for (const w of WRECKS) add(w.id, new THREE.Vector3(...w.pos), !!season.wrecks?.includes(w.id));
    for (const c of CORNER_SPOTS) {
      const pos = this.world.places[c.place]?.pos;
      if (!pos || !reached(c, season)) continue;
      if (season.cornersSeen?.includes(c.id)) finds.push({ pos, kind: season.corners?.[c.id] ? 'cornerDone' : 'corner', label: t(missionKey(c.id, 'title')) });
      else if (clear(pos)) finds.push({ pos, kind: 'signal' });
    }
    for (const l of this.lighthouses) {
      if (l.lit) finds.push({ pos: l.group.position, kind: 'light', label: t(`lighthouses.${l.def.id}.name`) });
      else if (season.sensed?.includes(l.def.id)) finds.push({ pos: l.group.position, kind: 'signal' });
    }
    // Els controls de la Kessel: on és ara cadascun, si ja l'has vist allà.
    for (const c of CONTROLS) {
      if (!controlOn(c, season)) continue;
      const post = controlPost(c, season), l = this.world.places[post];
      if (l && season.sensed?.includes(`ctl:${post}`)) finds.push({ pos: l.pos, kind: 'control', label: t('ui.world.map.control') });
    }
    const storms = STORMS.filter((s) => stormOn(s, this.now) && this.world.places[s.place]).map((s) => ({ pos: this.world.places[s.place]!.pos, radius: this.world.places[s.place]!.radius }));
    finds.push(...this.locks.mapFinds());
    return { fog, finds, storms, dry: this.dryFront() };
  }

  /**
   * Per on ha passat la Draga (al mapa): creix amb cada missió de la història, fins que la Confraria la para. Amb «Vuit
   * vàlvules» (`draga`) se'n va a la Lluna Tèbia (el lloc `draga` la segueix) i hi torna a començar, petita; amb «La
   * gola» (`maw`) ja no hi és.
   */
  private dryFront(): { pos: THREE.Vector3; radius: number } | null {
    const d = this.world.places['draga'];
    if (!d || season.done.includes('maw')) return null;
    const story = season.done.filter((id) => MISSIONS.some((m) => m.id === id && !isJob(m))).length;
    return { pos: d.pos, radius: season.done.includes('draga') ? 600 + (story - 8) * 200 : 700 + story * 260 };
  }

  /** La fita que segueixes (vegeu `Season.markGo`): al pla, a l'alçada on vas (no en té). */
  private markGoing(): { pos: THREE.Vector3; label: string } | null {
    const m = season.marks?.find((x) => x.id === season.markGo);
    if (!m) return null;
    const y = this.state === 'game' ? this.player.pos.y : 0;
    return { pos: new THREE.Vector3(m.x, y, m.z), label: t('ui.game.dest.mark', { name: m.name }) };
  }

  /** L'objectiu del HUD quan segueixes una fita (passa davant del viatge, com al destí: vegeu `currentDestination`). */
  private markObjective(): string | null {
    const m = TEST ? undefined : season.marks?.find((x) => x.id === season.markGo);
    return m ? t('ui.game.mark.objective', { name: m.name }) : null;
  }

  /** Les fites, per al mapa. */
  private mapMarks(): { pos: THREE.Vector3; label: string; active: boolean }[] {
    return (season.marks ?? []).map((m) => ({ pos: new THREE.Vector3(m.x, 0, m.z), label: m.name, active: m.id === season.markGo }));
  }

  /** Si has arribat a la fita que segueixes (a menys de 250 m, al pla), ja no la segueixes. */
  private checkMark() {
    const m = season.marks?.find((x) => x.id === season.markGo);
    if (!m || this.mission || TEST) return;
    const p = this.player.pos;
    if (Math.hypot(p.x - m.x, p.z - m.z) > 250) return;
    season.markGo = null;
    saveSeasonFlag();
    this.hud.banner(t('ui.game.mark.arrived', { name: m.name }));
    this.bannerFins = this.now + 2.5;
    this.restoreObjective();
  }

  /** Al mapa: les puntes dels corredors, la Boira i la Cua (temporada 2). */
  private routePoints(): MapPoint[] {
    if (!this.rutes.group.visible) return [];
    const out: MapPoint[] = [];
    for (const c of this.rutes.corridors) for (const e of [c.pts[0]!, c.pts[c.pts.length - 1]!]) out.push({ pos: e, color: '#ff6a55', label: t('ui.game.routes.corridor') });
    for (const f of this.rutes.fogs) out.push({ pos: f.centre, color: '#c9d4e4', label: t('ui.game.routes.fog') });
    for (const c of this.rutes.comets) out.push({ pos: c.pos, color: '#bfe4ff', label: t('ui.game.routes.comet') });
    const tank = this.world.places[ECONOMY.orbitFill.place];
    if (tank) out.push({ pos: tank.pos, color: '#9fd8ff', label: t('ui.game.routes.tank') });
    return out;
  }

  private mapFleetPoints(): MapPoint[] {
    const out: MapPoint[] = [];
    for (const n of season.fleet) {
      if (!n.at || STATIONS[n.at] || n.at === ADRIFT) continue;
      const l = this.world.places[n.at];
      if (l) out.push({ pos: l.pos, color: '#ffd9a8', label: t('ui.world.map.seized', { ship: shipClassName(n.cls) }), below: true });
    }
    return out;
  }

  // ─── El final d'una missió ─────────────────────────────────────────────────────

  private end() {
    const m = this.missionDef!;
    if (m.simulator) return this.endSim(m);
    if (m.corner) return this.endCorner(m);
    if (this.sim?.replay) return this.endReplay(m);
    // La nau ha tornat tocada (o l'han destruïda): la Vet l'arregla a l'hangar, i pregunta si hi posa un pedaç.
    if (!TEST && this.minHull < 0.75) season.patch = activeShip(season).id;
    this.state = 'end';
    this.map.toggle(false);
    $('hud').classList.add('hidden');
    $('endtitle').textContent = t(missionKey(m.id, 'title'));
    // (el temps fins que s'ha acabat la missió, el mateix que el cronòmetre del HUD; no els segons de després)
    const time = (this.completedAt ?? this.now) - this.missionT0;
    const late = !!this.mission?.late;
    const rows: [string, string][] = [[t('ui.game.end.rows.time'), mmss(time)]];
    const lc = this.mission?.clock;
    if (lc) rows.push([t(m.generated ? 'ui.game.end.rows.limitJob' : 'ui.game.end.rows.limit'), t(late ? 'ui.game.end.values.limitLate' : 'ui.game.end.values.limitOk', { time: mmss(lc.time), limit: mmss(lc.limit) })]);
    if (late) rows.push([t('ui.game.end.rows.reward'), t('ui.game.end.values.noReward')]);
    if (m.slots.some((c) => c.bot === 'tomas')) rows.push([t('ui.game.end.rows.rescues'), `${this.rescues}`]);
    else if (this.deaths) rows.push([t('ui.game.end.rows.capsules'), `${this.deaths}`]);
    if (this.withSiphons(m)) {
      rows.push([t('ui.game.end.rows.beaconLight'), t('ui.game.end.values.percent', { n: Math.round(this.far.glowLight) })]);
      const fails = this.mission?.fails ?? 0;
      rows.push([t('ui.game.end.rows.capped'), fails ? t('ui.game.end.values.cappedTries', { n: this.capped, tries: fails + 1 }) : `${this.capped}`]);
    }
    if (this.brokenDown) rows.push([t('ui.game.end.rows.brokenDown'), `${this.brokenDown}`]);
    if (this.frozenCount) rows.push([t('ui.game.end.rows.frozen'), `${this.frozenCount}`]);
    if (m.phases.some((f) => f.waves?.some((o) => o.attitude === 'patrol'))) rows.push([t('ui.game.end.rows.seen'), `${this.views}`]);
    const route = m.phases.find((f) => f.rings)?.rings;
    if (route) rows.push([t('ui.game.end.rows.rings'), t('ui.game.end.values.ofTotal', { n: this.world.routes[route]?.passed ?? 0, total: this.world.routes[route]?.total ?? 0 })]);
    const pg = m.phases.find((f) => f.pieces)?.pieces;
    if (pg) rows.push([this.pieceText('row', 'ui.game.end.rows.pieces', {}, pg), t('ui.game.end.values.ofTotal', { n: this.world.pieces[pg]?.taken ?? 0, total: this.world.pieces[pg]?.total ?? 0 })]);
    for (const x of m.show ?? []) {
      const v = fill(`{${x.state}}`);
      if (v) rows.push([x.label ?? x.state, v]);
    }
    if (this.rewards.merit) rows.push([t('ui.game.end.rows.merit'), `${this.rewards.merit}`]);
    // (un mòdul que ja tens: en dona un altre del mateix tipus)
    if (this.rewards.module && !season.done.includes(m.id)) this.rewards.module = newModule(season, this.rewards.module);
    // (la feina l'havies de fer amb una nau de l'estació, i hi has anat amb la teva: te'n donen una d'una altra classe)
    const giftAt = m.station ?? this.landedStation() ?? 'moll7';
    const gift = !TEST && !late && !season.done.includes(m.id) && season.shipGift === m.id ? giftClass(season, giftAt) : null;
    // (si ja te la deixaven, no és nova: ara és teva, tasca 1108)
    const gk = gift && hasLicense(season, gift) ? 'loanShip' : 'newShip';
    if (gift) rows.push([t(`ui.game.end.rows.${gk}`), t(`ui.game.end.values.${gk}`, { ship: shipClassName(gift), to: toStation(giftAt) })]);
    if (this.rewards.module) rows.push([t('ui.game.end.rows.module'), t('ui.game.end.values.module', { module: t(`modules.${this.rewards.module}`) })]);
    // L'aigua que paga (vegeu aigua.ts): els encàrrecs, sobretot; la història, una mica.
    const risky = m.phases.some((f) => f.waves?.some((o) => o.attitude === 'patrol'));
    // (els d'aigua, a més, una part de la que hi arriba: amb el buc tocat, se n'ha vessat)
    const arrived = m.generated === 'aigua' || m.generated === 'alena' ? delivered(m.carry ?? 0, this.minHull) : 0;
    if (arrived) rows.push([t('encarrecs.delivered'), t('encarrecs.deliveredValue', { n: tones(arrived, LANG), total: tones(m.carry ?? 0, LANG) })]);
    const water = !TEST && !late && !season.done.includes(m.id) ? payOf(season, m, { seen: this.views, risky, km: m.km, bonus: arrived * JOBS.share }) : 0;
    if (water) rows.push([t('ui.game.water.paid'), `+${tones(water, LANG)}`]);
    // (el Rorqual: el que paguen per cada contenidor que hi ha arribat)
    const cars = this.train?.length ?? 0, perCar = !TEST && !late && !season.done.includes(m.id) ? (this.rewards.waterPerCar ?? 0) * cars : 0;
    if (perCar) rows.push([t('ui.game.end.rows.cars'), t('ui.game.end.values.cars', { n: cars, water: tones(perCar, LANG) })]);
    rows.push([t('ui.game.end.rows.ship'), shipClassName(activeShip(season).cls)]);
    let returnTrip: string | null = null;
    if (!TEST) {
      // La partida: es guarda ara (si es tanca la pestanya, ja hi és).
      // (si s'ha passat del límit, no cobra ni compta com a feta: l'encàrrec es queda al tauler per tornar-hi)
      if (!late && !season.done.includes(m.id)) {
        season.done.push(m.id);
        statsMissio(statsId(m));
        season.merit += this.rewards.merit ?? 0;
        season.lastFamily = m.family ?? null;
        if (m.daily) (season.dailyDone ??= {})[m.daily] = today();
        if (this.rewards.module) season.modules.push(this.rewards.module);
        if (gift) newShip(season, gift, giftAt);
        season.shipGift = null;
        earn(season, water + perCar);
      }
      if (!late) season.log.push({ id: m.id, station: this.landedStation(), ship: activeShip(season).cls, time, when: Date.now() });
      if (season.accepted === m.id) season.accepted = null;
      // (el que la missió t'ha donat pel camí, ara sí que és teu)
      season.boarded = null;
      for (const n of season.fleet) delete n.own;
      if (!late && season.progress) delete season.progress[m.id];
      if (!isJob(m)) season.next = m.number + 1;
      // (una missió que s'acaba lluny de tot: t'hi omplen el dipòsit, que has de poder tornar)
      if (m.endsHere) fillFree(season, activeShip(season));
      // Les naus que tenia la Kessel tornen (la Confraria les ha recuperat): al Moll 7.
      for (const n of season.fleet.filter((x) => x.at === 'draga')) {
        n.at = 'moll7';
        returnTrip = shipName(n.cls);
      }
      season.pos = [this.player.pos.x, this.player.pos.y, this.player.pos.z];
      // (aterrada a una estació, el resum porta a l'hangar: si es tanca aquí, en tornar s'hi entra, no a volar; p. ex.
      // la primera missió, que acaba al far, on hi ha l'indicatiu i el regal de la Vet)
      const at = this.landedStation();
      if (at) season.station = at;
      saveSeasonFlag();
      rows.push([t('ui.game.end.rows.season'), t('ui.game.end.values.season', { merit: season.merit })]);
      if (water) rows.push([t('ui.game.water.reserve'), tones(waterOf(season).reserve, LANG)]);
      if (returnTrip) rows.push([t('ui.game.end.rows.recovered'), t('ui.game.end.values.recovered', { ship: returnTrip.charAt(0).toUpperCase() + returnTrip.slice(1) })]);
    }
    const fs = $('endstats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    const next = nextStory(season);
    const est = TEST ? null : (this.landedStation() ?? this.mooredStation());
    $('next').classList.toggle('hidden', !!TEST);
    $('retry').classList.add('hidden');
    $('nextsim').classList.add('hidden');
    $('end').querySelector('.sub')!.textContent = t(late ? 'ui.game.end.late' : 'ui.game.end.completed');
    // (la fi de «La gola»: encara falta el vídeo final, i el quadern ja ho dirà l'epíleg; tasca 1117)
    const finale = !TEST && this.finaleNow() !== null;
    $('next').textContent = finale ? t('ui.game.end.toFinal') : est ? t('ui.game.end.toHangar', { station: fromStation(est) }) : t('ui.game.end.continueTrip');
    const fo = TEST ? null : followed(season);
    $('endnote').textContent = TEST
      ? t('ui.game.end.testNote')
      : finale
        ? ''
      : fo
        ? t('ui.game.end.notebookNote', { step: objectiveStep(season, fo).text, title: objectiveTitle(fo) })
      : next
        ? t('ui.game.end.storyNote', {
            mission: t(missionKey(next.id, 'title')),
            station: next.station ? fromStation(next.station) : '',
            more: t(est ? 'ui.game.end.moreAtBoard' : 'ui.game.end.flyToStation'),
          })
        : t('ui.game.end.allDone');
    $('end').classList.remove('hidden');
  }

  /** El final d'un repte del simulador: el temps, la medalla i el millor; es guarda (si no és una prova). */
  private endSim(m: Mission) {
    this.state = 'end';
    this.map.toggle(false);
    $('hud').classList.add('hidden');
    $('endtitle').textContent = t(missionKey(m.id, 'title'));
    $('end').querySelector('.sub')!.textContent = t('ui.game.sim.sub');
    const s = m.simulator!;
    const time = (s.survival ? (this.completedAt ?? this.now) : this.now) - this.missionT0;
    const med = medal(m, time);
    const sc = this.sim?.cls;
    const licensed = this.passSim(m.id, med);
    const before = season.simulator?.[m.id];
    const rows: [string, string][] = [[t('ui.game.end.rows.time'), mmss(time)], [t('ui.game.sim.medal'), med ? MEDAL_NAME[med] : t('ui.game.sim.noMedal')]];
    if (s.survival) rows[0] = [t('ui.game.sim.survived'), mmss(time)];
    else if (this.deaths) rows.push([t('ui.game.end.rows.capsules'), `${this.deaths}`]);
    const k = s.survival ? 'Survive' : '';
    let note =
      med === 'gold'
        ? t('ui.game.sim.gold')
        : med
          ? t(med === 'silver' ? `ui.game.sim.forGold${k}` : `ui.game.sim.forSilver${k}`, { time: mmss(med === 'silver' ? s.gold : s.silver) })
          : t(`ui.game.sim.forBronze${k}`, { time: mmss(s.bronze) });
    if (!TEST) {
      const order = ['bronze', 'silver', 'gold'];
      const best = !before || (s.survival ? time > before.time : time < before.time);
      const bestMedal = order.indexOf(med ?? '') > order.indexOf(before?.medal ?? '') ? med : (before?.medal ?? null);
      (season.simulator ??= {})[m.id] = { time: best ? time : before!.time, medal: bestMedal, cls: best ? sc : before?.cls };
      // (i el de la nau: les targetes del simulador ensenyen el de la nau triada)
      if (sc) {
        const mine = ((season.simByShip ??= {})[sc] ??= {}), prev = mine[m.id];
        const better = !prev || (s.survival ? time > prev.time : time < prev.time);
        mine[m.id] = { time: better ? time : prev!.time, medal: order.indexOf(med ?? '') > order.indexOf(prev?.medal ?? '') ? med : (prev?.medal ?? null) };
      }
      if (med === 'gold' && before?.medal !== 'gold' && s.merit) {
        season.merit += s.merit;
        rows.push([t('ui.game.end.rows.merit'), `+${s.merit}`]);
      }
      if (before) rows.push([t('ui.game.sim.best'), `${mmss(best ? time : before.time)}${best ? t('ui.game.sim.newBest') : ''}`]);
      if (sc) {
        const need = licenseSims(sc);
        if (need.includes(m.id) && (licensed || !hasLicense(season, sc)))
          rows.push([t('ui.game.sim.license', { ship: shipClassName(sc) }), licensed ? t('ui.game.sim.licenseNew') : `${licenseDone(season, sc).length} / ${need.length}`]);
      }
      saveSeasonFlag();
    } else note = t('ui.game.sim.testNote', { note });
    const fs = $('endstats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    $('endnote').textContent = note;
    $('next').classList.toggle('hidden', !this.sim);
    $('next').textContent = t('ui.game.sim.backToHangar');
    $('retry').classList.remove('hidden');
    // La prova següent que falta per a la llicència (amb la mateixa nau), si n'hi ha.
    const nextSim = sc && !TEST && !hasLicense(season, sc)
      ? SIMS.find((x) => x.id !== m.id && licenseSims(sc).includes(x.id) && !licenseDone(season, sc).includes(x.id) && !whyNot(sc, x.ship))
      : undefined;
    $('nextsim').classList.toggle('hidden', !nextSim);
    if (nextSim) {
      $('nextsim').dataset.id = nextSim.id;
      $('nextsim').textContent = t('ui.game.sim.nextForLicense', { sim: t(missionKey(nextSim.id, 'title')) });
    }
    $('end').classList.remove('hidden');
  }

  /** El final d'una missió de la història tornada a jugar: el temps, i el millor amb aquesta classe de nau. */
  private endReplay(m: Mission) {
    this.state = 'end';
    this.map.toggle(false);
    $('hud').classList.add('hidden');
    $('endtitle').textContent = t(missionKey(m.id, 'title'));
    $('end').querySelector('.sub')!.textContent = t('ui.game.replay.sub');
    const time = (this.completedAt ?? this.now) - this.missionT0;
    // (la nau amb què has sortit, encara que a mitja missió t'hagis enfilat a una altra)
    const cls = kept?.fleet.find((n) => n.id === kept!.active)?.cls ?? this.sim!.cls;
    const before = bestTimes(season, m)[cls];
    const best = before === undefined || time < before;
    const rows: [string, string][] = [[t('ui.game.end.rows.time'), mmss(time)], [t('ui.game.end.rows.ship'), shipClassName(cls)]];
    if (this.deaths) rows.push([t('ui.game.end.rows.capsules'), `${this.deaths}`]);
    if (before !== undefined) rows.push([t('ui.game.replay.best', { ship: shipClassName(cls) }), `${mmss(best ? time : before)}${best ? t('ui.game.sim.newBest') : ''}`]);
    if (!TEST && best) {
      ((season.replays ??= {})[m.id] ??= {})[cls] = time;
      saveSeasonFlag();
    }
    const fs = $('endstats');
    fs.replaceChildren();
    for (const [k, v] of rows) {
      const a = document.createElement('span');
      a.textContent = k;
      const b = document.createElement('b');
      b.textContent = v;
      fs.append(a, b);
    }
    $('endnote').textContent = t('ui.game.replay.note');
    $('next').classList.remove('hidden');
    $('next').textContent = t('ui.game.sim.backToHangar');
    $('retry').classList.remove('hidden');
    $('nextsim').classList.add('hidden');
    $('end').classList.remove('hidden');
  }

  /** El final de temporada que encara no s'ha vist, en acabar-ne l'última missió: la 1, la 2 o cap. */
  private finaleNow(): 1 | 2 | null {
    if (season.done.includes('maw') && !season.finalSeen) return 1;
    return season.done.includes('free-route') && !season.final2Seen ? 2 : null;
  }

  private continueTrip() {
    if (this.sim) return this.leaveSimulator();
    $('end').classList.add('hidden');
    this.radio.clear();
    // En acabar «La gola», el final de la temporada (un cop): el vídeo, i després l'hangar del Moll 7, on hi ha l'Iri
    // i la Vet (i la ràdio de l'epíleg, la conversa `draga-empty`).
    // (el de la temporada 2, en acabar «La ruta franca»: després, l'hangar de la Fira; tasca 1201)
    const finale = TEST ? null : this.finaleNow();
    if (finale) {
      const home = finale === 1 ? 'moll7' : 'fira';
      if (finale === 1) season.finalSeen = true;
      else season.final2Seen = true;
      saveSeasonFlag();
      $(finale === 1 ? 'finalvoice' : 'finalvoice2').classList.remove('hidden');
      this.state = 'intro';
      this.so.continuous(null);
      this.intro.play(() => {
        const pad = STATIONS[home]?.pads[0];
        this.startTrip(this.acceptedMission);
        if (pad && this.world.pads[pad]) {
          this.atm.quit();
          this.landAt(pad);
          this.openHangar(home);
        } else $('hud').classList.remove('hidden');
      }, finale === 1 ? FINAL : FINAL2);
      return;
    }
    $('hud').classList.remove('hidden');
    const moored = this.mooredStation();
    this.startTrip(this.acceptedMission);
    if (moored) this.openHangar(moored);
  }
}

// Primer els models de Blender (si no carreguen, el joc fa servir formes simples), després el joc. Mentrestant, la
// barra de #carrega (body.carregant amaga el menú, que encara no respon).
const loading = (part: number) => {
  const pct = Math.min(99, Math.floor(part * 100));
  $('carregabarra').style.width = `${pct}%`;
  $('carregatext').textContent = t('ui.game.loading', { pct });
};
loading(0);
// (en una partida nova, primer el que surt al menú, i la resta amb el menú ja obert)
const fresh = !TEST && !TEST_SURFACE && !season.done.length && !season.pos && !season.station;
void loadModels(loading, fresh).then(() => {
  const game = new Game();
  if (fresh) game.loadingRest(loadModels(loading));
  (window as unknown as { __vesper: Game }).__vesper = game;
  document.body.classList.remove('carregant');
});
