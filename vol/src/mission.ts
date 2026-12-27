/**
 * El lector de missions: una missió és un JSON (games/vesper/game/missions/). Aquest fitxer només sap llegir-la i
 * fer-la avançar; el que passa al món (fer aparèixer naus, la ràdio, la llum dels fars) ho fa el joc (`MissionHost`).
 *
 * Les condicions tenen la mateixa forma que les del narrative-core (una clau principal diu de quin tipus són, i
 * `all`/`any`/`not` les combinen), amb les de l'espai: `zone`, `wavesDone`, `interaction`, `interactions`, `beaconLight`, `rings`,
 * `pieces`, `measure`, `land`, `berth`, `dock`, `hidden`, `towing` i `state`.
 */
import type { Ability, Size } from './flota';
import type { State } from './converses';
import type { FAMILIES } from './esquema-missio';

export type Family = (typeof FAMILIES)[number];

/** Les fases que descarreguen (vegeu `hasCargo`). */
const UNLOAD = ['unload', 'pour'];

/** Si una missió porta càrrega a partir de la fase `from`: en queda una de descarregar (ara o més endavant). */
export const hasCargo = (phases: { action?: string }[], from = 0) => phases.slice(from).some((f) => !!f.action && UNLOAD.includes(f.action));

export type Cond =
  | { zone: string; who?: 'player' | 'anyone' }
  | { wavesDone: true }
  | { interaction: string }
  /** Quantes feines (E) s'han fet en aquesta fase, siguin quines siguin (per a la ràdio: «la primera», «la quarta»). */
  | { interactions: number }
  | { beaconLight: string; lessThan?: number; atLeast?: number }
  /** Els anells passats d'una ruta: tots, o `atLeast` tants. */
  | { rings: string; atLeast?: number }
  /** Les peces recollides d'un grup: totes, o `atLeast` tantes. */
  | { pieces: string; atLeast?: number }
  /** La jugadora ha estat `seconds` (en total, durant la fase) dins un lloc: el temps que algú hi fa una feina. */
  | { measure: string; seconds: number }
  /** La jugadora és al punt d'atracada (una plataforma) i va prou a poc a poc (`speed`, per defecte 8). */
  | { land: string; speed?: number }
  /** A una estació, per entregar: aterrada en qualsevol de les seves plataformes, o amarrada a fora amb una nau grossa. */
  | { berth: string }
  /** La jugadora ha ficat el morro a la mànega de repostatge d'una nau (la Cantimplora) i hi ha estat `seconds`. */
  | { dock: string; seconds?: number }
  /** Fa `seconds` que cap guarda veu la jugadora (i ja han sortit totes les naus de la fase). */
  | { hidden: number }
  /** La jugadora duu aquest objecte enganxat al cable. */
  | { towing: string }
  /** Un valor de l'estat (el que s'ha triat): que hi sigui, o que sigui `is`. */
  | { state: string; is?: string }
  /** Fa almenys tants segons que ha començat la fase (per a `failWhen`: un encàrrec amb pressa). */
  | { time: number }
  /** Les guardes que la jugadora ha deixat sense motors amb el fibló (la Vespa) durant la fase. */
  | { stunned: number }
  /** No queda cap roca dins del lloc (les trenquen els canons de l'Escarabat). */
  | { clearRocks: string }
  /** Els blancs destruïts (els de la missió que comencen per `destroyed`): tots, o `atLeast` tants. */
  | { destroyed: string; atLeast?: number }
  /** La jugadora és a la superfície d'aquest planeta (ha entrat a l'atmosfera: `tebia`). */
  | { surface: string }
  /** Alguna guarda caça la jugadora (l'han descoberta: vegeu `Phase.disguise`). */
  | { alarm: true }
  /** La jugadora és aterrada a la plataforma d'aquest lloc de la superfície (`village`), fa almenys `seconds`. */
  | { landSurface: string; seconds?: number }
  /** El buc de la jugadora és per sota d'aquesta fracció (0–1). */
  | { hull: number }
  /** Una nau de la fase (`Phase.movers`) ha arribat al final de la seva ruta. */
  | { arrived: string }
  /**
   * Una patrulla ha vist una nau de la fase (la Mula que escortes). Si la nau és de la Kessel i vigila (`Mover.watch`:
   * la gavarra que segueixes), és ella que ha vist la jugadora.
   */
  | { spotted: string }
  /** La jugadora és a menys de `distance` metres d'una nau de la fase (per seguir-la sense perdre-la). */
  | { near: string; distance: number }
  /** La jugadora va a més d'aquesta velocitat (m/s): per a qui ha d'anar a poc a poc sense cridar l'atenció. */
  | { faster: number }
  /** La ràdio ha callat: s'ha dit tot el que hi havia a la cua (una conversa que cal sentir sencera). */
  | { radioQuiet: true }
  /** Temporada 2: el tren de la jugadora (el Rorqual) porta almenys tants contenidors lligats. */
  | { cars: number }
  /** Les peces d'un grup que se n'han endut (`Phase.drift`): almenys `atLeast`. */
  | { lost: string; atLeast: number }
  | { all: Cond[] }
  | { any: Cond[] }
  | { not: Cond };

export type Effect =
  | { radio: string[] }
  | { beaconLight: string; set?: number; add?: number }
  /** `waterPerCar`: tones d'aigua per cada contenidor del tren que hi arriba (el Rorqual). */
  | { give: { merit?: number; module?: string; waterPerCar?: number } }
  /** Fixa valors a l'estat (com a les converses de l'hangar). */
  | { setState: State }
  /** Treu un objecte de la missió (p. ex. en Sis, un cop desmuntat). */
  | { hide: string }
  /** Repara el buc de la jugadora (una fracció del buc sencer: la cinta de la Vet). */
  | { repair: number }
  /** Encén o apaga el llum de la nau de la jugadora (el llum de mà de la Vet). */
  | { headlamp: boolean }
  /** Temporada 2: carrega la bodega de la nau que pilotes amb almenys aquestes caixes (les que hi càpiguen). */
  | { cargo: Record<string, number> }
  /** Entrega la càrrega: de cada material, a la bodega només se'n queden tantes caixes. */
  | { unload: Record<string, number> }
  /**
   * Temporada 2: el delme d'un peatge de la Kessel, 1 de cada `tithe` caixes de la bodega (almenys una, si en portes).
   * Quantes, a l'estat: `tithe` (per a la ràdio, «{tithe}»).
   */
  | { tithe: number }
  /**
   * Temporada 2: la jugadora deixa la nau que pilota (se'n torna a la Fira) i puja a la de l'objecte `board` (un model
   * de nau, quiet: el Tresorer a la Comptadoria), que des d'ara és seva i la pilota.
   */
  | { board: string }
  /** Temporada 2: la Kessel et coneix més (o menys): suma a la notorietat (vegeu rutes.ts). */
  | { notoriety: number }
  /** Temporada 2: el Rorqual que pilotes porta un tren de tants contenidors, nous (en començar, o en tornar a provar). */
  | { train: number };

/** Una nau que fa una ruta sola durant la fase (vegeu `MoverBrain`). */
export interface Mover {
  id: string;
  /** Una classe de nau de la flota (`mule`), o una guarda (`guard-chaser`). */
  ship: string;
  team: 'junta' | 'draga';
  /** La ruta del món que segueix (els seus anells no cal que es vegin). */
  route: string;
  /** El gas (0–1). */
  throttle: number;
  /** Qui la pilota (el nom de la ràdio i del HUD: un personatge). */
  pilot?: string;
  /**
   * Temporada 2: una nau de la Kessel que vigila (la gavarra de glaç): porta la llanterna (el con de la vista, `watch`
   * vegades el d'una guarda) i de tant en tant mira enrere. Si veu la jugadora, `spotted`.
   */
  watch?: number;
  /** Surt tants metres més enrere de l'inici de la ruta, i vola tants metres al costat (una filera que no es toca). */
  gap?: number;
  side?: number;
  /** Si ja hi era a la fase d'abans, continua des d'on és (amb la ruta nova), en comptes de sortir de l'inici. */
  keep?: boolean;
}

export interface Wave {
  /** Segons des que comença la fase. */
  at: number;
  /** Quantes naus de cada tipus. */
  ships: Record<string, number>;
  /** Un lloc del món. */
  from: string;
  /**
   * `attack` (per defecte): les guardes cacen la jugadora si la veuen (les xucladores van al far). `watch`: vigilen de
   * prop, però no disparen. `patrol`: fan voltes al voltant del lloc amb la llanterna, i si la veuen donen l'alarma.
   */
  attitude?: 'attack' | 'watch' | 'patrol';
  /** No surt fins que, a partir de la seva hora (`at`), es compleix això; si no s'arriba a complir durant la fase, no surt. */
  when?: Cond;
}

/**
 * Una cosa de la Kessel que es pot destruir (missions amb `weapons`): un hangar, una antena, el compressor. `place` és un
 * lloc del món; si hi ha `model`, el joc el posa (`antenna`); si no, és una peça d'un model del món (les portes dels
 * hangars de la drassana: la marca `blanc_*`, que el món apunta al lloc).
 */
export interface Target {
  id: string;
  place: string;
  name: string;
  /** Quants trets aguanta (en punts de mal). */
  hp: number;
  /** Fins on toquen els trets (per defecte, 14). */
  radius?: number;
  model?: string;
  /** Cap on mira l'objecte que posa el joc (un lloc): les bombes de la Draga, de cara a la boca. */
  facing?: string;
  /**
   * Un blanc que es mou al voltant del seu lloc (les dianes del simulador): `amp`, els metres en x, y i z; `period`, els
   * segons d'una volta. x va amb el sinus, z amb el cosinus (x i z alhora: un cercle) i y una mica més de pressa (amb x:
   * un vuit). `phase` (0–1) la desfasa de les altres.
   */
  move?: { amp: [number, number, number]; period: number; phase?: number };
}

/** Una decisió en ple vol: la pregunta i les opcions. La fase s'acaba quan se'n tria una. */
export interface Choice {
  question: string;
  options: { text: string; setState?: State; radio?: string[]; goTo?: string }[];
}

/** Una cosa de la missió que hi ha a l'espai (en Sis): es pot remolcar. */
export interface MissionObject {
  id: string;
  model: string;
  place: string;
  name: string;
  /** Com se'n parla en una frase («en Sis»); si no hi és, el nom. */
  phrase?: string;
  /** Ja no hi és si la missió es reprèn en aquesta fase o més enllà (la caixa, ja lliurada, tasca 953). */
  until?: string;
  /** Cap on mira el morro (un lloc): les naus quietes (el Tresorer, de cara a la boca de l'hangar). */
  facing?: string;
}

/**
 * Una nau de la Confraria que espera (la Cantimplora): s'hi xoca, i porta la mànega de repostatge per acoblar-s'hi. Es
 * diu pel nom de la nau (`acobla: "cantimplora"`).
 */
export interface Parked {
  ship: string;
  place: string;
  facing: string;
  /** El lloc de les rodalies (per tornar-hi), que el joc defineix en posar-la. */
  near?: string;
  /** Si vola: fa voltes (un cercle de `radius`, cap a la dreta) a aquesta velocitat. */
  flight?: { speed: number; radius: number };
}

export interface During {
  at?: number;
  when?: Cond;
  radio?: string[];
  /** El que passa a més de la ràdio (reparar el buc, encendre el llum...). */
  effects?: Effect[];
  /** Només el primer intent: si la fase torna a començar (`onFail.backTo`), aquesta ràdio ja no es repeteix. */
  once?: boolean;
}

export interface Phase {
  id: string;
  /** La clau del text de l'objectiu: la posa el lector (`missions.<missió>.objectives.<fase>`); no va al JSON. */
  objective: string;
  /** La ruta d'anells que es veu durant la fase. */
  rings?: string;
  /** Naus que fan una ruta soles durant la fase (es tornen a posar a l'inici si la fase torna a començar). */
  movers?: Mover[];
  /** L'escàner busca aquest lloc: el HUD diu com n'és de fort el senyal (i si puja o baixa). */
  scan?: string;
  /** Les peces de la fase se'n van cap a un lloc (la Draga les estira); les que hi arriben, es perden. */
  drift?: { toward: string; speed: number };
  /** La nau està avariada: sense turbo ni creuer, i com a molt a `maxSpeed`. */
  breakdown?: { maxSpeed: number };
  /**
   * Temporada 2: fer veure que ets de casa. Amb una nau de la Kessel (`RUTES.kessel`), a menys d'aquesta velocitat i
   * sense turbo, les guardes et veuen i no et diuen res; si no, et descobreixen (vegeu la condició `alarm`).
   */
  disguise?: number;
  /** El pes de la càrrega durant la fase (1, sense): a la superfície, la nau cau més de pressa i costa més pujar. */
  load?: number;
  /** Les peces que es veuen (i es poden recollir) durant la fase. */
  pieces?: string;
  /** L'objecte que la jugadora remolca durant la fase. */
  tow?: string;
  /** Amb l'objecte al cable, el creuer no passa d'aquesta velocitat (m/s). */
  towCruise?: number;
  /** Les guardes que cacen van a tallar el cable del remolc: uns segons a tocar de l'objecte, i es deixa anar. */
  cutTow?: boolean;
  /** El text de l'avís d'interacció («Prem E per ...») o de la feina que s'hi fa («... 40%»): `actions.<action>`. */
  action?: string;
  /**
   * La clau del text de l'acció: la de la missió (`missions.<missió>.actions.<fase>`) si n'hi ha, i si no la genèrica
   * (`actions.<action>`). La posa el lector; no va al JSON.
   */
  actionText?: string;
  /** La velocitat màxima per passar els anells (aproximació a un moll): si es passa més de pressa, no compta. */
  maxSpeed?: number;
  /** Una decisió: la fase s'acaba en triar (i no cal `doneWhen`). */
  choice?: Choice;
  doneWhen?: Cond;
  /** Després d'aquesta fase, la fase `next` en comptes de la de sota; o `end`, la missió s'acaba. */
  next?: string;
  end?: boolean;
  waves?: Wave[];
  /** Onades que no s'acaben (el mode supervivència del simulador): vegeu `Endless`. */
  endless?: Endless;
  during?: During[];
  failWhen?: Cond;
  /** On tornes de la càpsula durant aquesta fase (si no, el `respawn` de la missió). */
  respawn?: string;
  /** En començar la fase, se'n van totes les guardes, també les patrulles i les que vigilen. */
  retreatAll?: boolean;
  /**
   * Un temps límit que no fa tornar enrere: el cronòmetre de la fase (des del primer anell, si la fase en té; si no, des
   * que comença) es veu al HUD, i si passa de `seconds` la ràdio diu `radio` i la missió s'acaba sense recompensa (els
   * `give` no es donen, i a la temporada no compta com a feta: es pot tornar a provar).
   */
  limit?: { seconds: number; radio?: string[] };
  /** `leave`: un lloc; si la jugadora hi és, n'ha de sortir abans que la fase torni a comptar (si no, fallar no costaria res). */
  onFail?: { radio?: string[]; effects?: Effect[]; backTo: string; leave?: string };
  onEnd?: Effect[];
}

/**
 * Onades de guardes que no s'acaben: la primera als `first` segons, i després cada `every` segons, que es van escurçant
 * `faster` segons per onada fins a `min`. Cada onada en porta una més cada `grow` onades (comença amb una). Surten a
 * `distance` metres de la jugadora, en una direcció qualsevol, i ja saben on és. Mai n'hi ha més de `max` alhora; les que
 * la perden se'n van (i deixen lloc a les noves).
 */
export interface Endless {
  first: number;
  every: number;
  min: number;
  faster: number;
  grow: number;
  max: number;
  distance: number;
  /**
   * Els tipus que poden sortir (`guard-sentry`, `guard-chaser`...): cadascun, des dels `at` segons de la fase; cada nau
   * és d'un dels que ja han sortit, a l'atzar. Sense `types`, guardes de les de sempre.
   */
  types?: { at: number; type: string }[];
}

/**
 * Un acte d'una missió llarga: un tros de fases (des de la fase `from` fins a la de l'acte següent). En començar un acte
 * (que no sigui el primer) la partida es desa: si es deixa la missió, o es tanca el joc, es reprèn a l'inici d'aquest
 * acte (la ràdio diu `radio`). El títol és a `missions.<missió>.acts.<acte>`.
 */
export interface Act {
  id: string;
  from: string;
  radio?: string[];
}

export interface Slot {
  role: string;
  /** Qui l'ocupa si no hi ha cap persona; null és la cadira de la jugadora. */
  bot: string | null;
  /** La nau, si no és la de sempre del bot (a la missió 1, l'Iri pilota la Cantimplora). */
  ship?: string;
  /** `phase`: el bot va cap al lloc de la fase d'ara i s'hi espera (la Juana, a la missió 3). */
  follow?: 'phase';
  /** La guia: el que diu per ràdio quan la jugadora s'ha perdut i la torna a anar a buscar. */
  lost?: string;
  /**
   * El bot no hi és des del principi: el crides per ràdio i arriba quan comença aquesta fase (o si la missió es reprèn
   * més enllà). `radio`: el que es diu quan el crides (tasca 953: l'Iri et guarda l'esquena mentre remolques).
   */
  joins?: string;
  radio?: string[];
}

export interface Mission {
  id: string;
  season: string;
  /** El número dins la temporada (les de la història); els encàrrecs, 0. */
  number: number;
  /** `story` (per defecte): les de la temporada, en ordre. `job`: feines d'una estació, amb una nau d'allà. */
  type?: 'story' | 'job';
  /** L'estació on surt al tauler (game/estacions.json). */
  station?: string;
  /** La missió que obre un fil del quadern (game/threads/): surt al tauler quan el fil es resol. */
  thread?: string;
  /** Què cal per veure-la al tauler: haver fet unes missions, i un mèrit. A la història, sense `missions` cal l'anterior;
   *  amb `missions`, només aquestes (i es pot fer abans que alguna de número més baix). `before`: ja no hi surt quan
   *  s'ha fet alguna d'aquestes (p. ex. si la Draga ja no és on deia la missió). */
  requires?: { missions?: string[]; merit?: number; before?: string[] };
  /** Què s'hi fa, sobretot (`FAMILIES` a esquema-missio.ts): els encàrrecs del dia no en repeteixen una tot seguit. */
  family?: Family;
  title: string;
  /** Un text curt per al menú. */
  summary: string;
  /**
   * Un repte del simulador (game/simulador/): els temps de les medalles, en segons. No compta a la temporada; l'or, el
   * primer cop, dona `merit`. Amb `survival`, el temps és el que s'aguanta (més és millor), i s'acaba quan et destrueixen.
   */
  simulator?: { gold: number; silver: number; bronze: number; merit?: number; survival?: boolean };
  /** Un racó del món (game/corners/): el mòdul que dona el primer cop, i el temps per fer-ho «net». */
  corner?: { module?: string; gold: number };
  /**
   * A la temporada (viatjant), on comença: quan la jugadora hi arriba (per defecte, `inici.lloc`). Abans, durant el
   * viatge, la ràdio diu `call`.
   */
  meet?: string;
  call?: string[];
  /** La crida si ja hi vas amb una nau que hi serveix (sense «ves a buscar la nau»). */
  callReady?: string[];
  /** La crida si hi vas amb una nau que ja era teva (`call` diu que l'estació te'n deixa una). */
  callOwn?: string[];
  start: { place: string; facing: string; radio?: string[]; effects?: Effect[] };
  /** Les línies de ràdio que diuen què cal fer: passen davant dels comentaris que s'esperen a la cua (tasca 1224). */
  key?: string[];
  /**
   * La presentació abans de començar (uns segons de càmera): on mira (per defecte, `start.facing`; `player`, la nau) i com n'és de gran el
   * que s'hi veu, en metres (per defecte, segons el radi del lloc).
   */
  presentation?: { place?: string; size?: number };
  /**
   * Les condicions de la nau: `level` per als bots i les guardes; `classes` (les naus que hi serveixen), `needs` (el que
   * ha de saber fer) i `maxSize` (fins a quina mida) per a la de la jugadora.
   */
  ship: { level: number; classes?: string[]; needs?: Ability[]; maxSize?: Size };
  slots: Slot[];
  /** Una missió de disparar: els canons es poden fer servir sempre (no cal que t'hagin disparat abans). */
  weapons?: boolean;
  /** El mode de vol que força (vegeu vol-mode.ts): les lliçons de vol lliure del simulador. Si no hi és, el triat. */
  flight?: 'assist' | 'free';
  /**
   * Una missió que baixa a la superfície d'un planeta (`planet`, ara només `tebia`): es pot entrar a l'atmosfera durant
   * la missió, i la lluna és com diu `weather` (`wet`, amb núvols i pluja; `dry`, seca).
   */
  surface?: { planet: string; weather: 'wet' | 'dry'; arrive?: { from: [number, number, number]; look: string } };
  /** Les coses que es poden destruir (vegeu `Blanc`). */
  targets?: Target[];
  parked?: Parked[];
  objects?: MissionObject[];
  phases: Phase[];
  onEnd: Effect[];
  /** S'acaba on s'acaba, sense haver de tornar a cap estació a cobrar (molt lluny de totes: la ciutat d'Hèlix). */
  endsHere?: boolean;
  /** On tornes si et destrueixen (per defecte, al costat del far de Ferrum); hi tornes mirant cap a `inici.mirant`. */
  respawn?: string;
  /**
   * Quant dura: `short` (menys de 3 minuts), `medium` (3–8) o `long` (més, i per actes). `minutes`, el que sol durar,
   * per a la fitxa del tauler.
   */
  /** Un encàrrec generat (encarrecs.ts): de quina mena és («porta», «aigua», «mesura»). */
  generated?: string;
  /**
   * Un encàrrec del dia fet a partir d'una missió de game/daily (encarrecs.ts): l'id d'aquella missió (el d'aquest és un
   * altre, perquè pot tornar a sortir).
   */
  daily?: string;
  /** Un encàrrec generat (encarrecs.ts): la ruta, en km, per al que paga. */
  km?: number;
  /** Un encàrrec generat: el lloc on has d'anar (per a la fitxa del tauler, tasca 1099). */
  dest?: string;
  /** Un encàrrec d'aigua generat: les tones que portes (en cobres una part del que hi arriba). */
  carry?: number;
  /** On es cobra (si no, a `station`): als encàrrecs generats de portar, l'estació on arribes; cada una paga diferent. */
  payAt?: string;
  /** Un encàrrec gratis: el client t'omple el dipòsit en acceptar-lo (n'hi ha sempre un a cada estació). */
  prepaid?: boolean;
  /** Un encàrrec: el que paga, en tones d'aigua (si no hi és, el de game/economia.json; vegeu aigua.ts). */
  water?: number;
  length?: 'short' | 'medium' | 'long';
  minutes?: [number, number];
  /**
   * Com n'és de difícil, d'1 (un passeig) a 5 (per a qui en vol més): surt a la fitxa del tauler. Un encàrrec curt sol
   * ser 1–3.
   */
  difficulty?: 1 | 2 | 3 | 4 | 5;
  /** Les missions llargues, per actes (vegeu `Act`). */
  acts?: Act[];
  /**
   * Una patrulla que et veu i fa veure que no (`radio`), un sol cop per missió, si es compleix `when` (una decisió d'una
   * missió d'abans) i la fase és una de `phases`: durant `seconds` aquella patrulla no dona l'alarma.
   */
  blindEye?: { when: Cond; phases: string[]; radio: string[]; seconds: number };
  /** Files de més a la pantalla final: un valor de l'estat (el nom de la fila, `label`, el posa el lector). */
  show?: { state: string; label?: string }[];
}

/** Quants segons es queda apagat el far abans que la fase torni a començar. */
const DARK_S = 4;
/** Si una onada ja s'havia tapat sencera, quants segons falten per a la següent. */
const WAVE_SKIP_S = 3;

export interface MissionHost {
  inZone(place: string, who: 'player' | 'anyone'): boolean;
  beaconLight(far: string): number;
  setBeaconLight(far: string, v: number): void;
  spawn(type: string, from: string, tag: number, attitude: 'attack' | 'watch' | 'patrol'): void;
  enemiesAlive(tag: number): number;
  clearEnemies(): void;
  /** Quantes xucladores s'han tapat des que ha començat la missió. */
  capped(): number;
  /** El far s'ha apagat i la fase tornarà a començar: avisa-ho ben clar, `seconds` segons. */
  beaconOut(seconds: number): void;
  /** Una guarda que caça, a `distance` metres de la jugadora (les onades sense fi). */
  spawnNear(type: string, distance: number, tag: number): void;
  /** Quantes guardes d'aquest intent cacen encara (les que l'han perduda, se'n van). */
  hunters(tag: number): number;
  radio(ids: string[]): void;
  objective(textKey: string | null): void;
  reward(r: { merit?: number; module?: string; waterPerCar?: number }): void;
  /** La velocitat de la jugadora (m/s). */
  speed(): number;
  /** La ràdio no diu res ni té res a la cua. */
  radioQuiet(): boolean;
  /** T'han fet fora d'un lloc (la fase ha fallat) i encara hi ets: cal sortir-ne abans de tornar-hi. */
  leaveFirst(place: string | null): void;
  completed(): void;
  rings(route: string): { passed: number; total: number };
  showRoute(route: string | null): void;
  pieces(group: string): { taken: number; total: number };
  showPieces(group: string | null): void;
  /** Si la jugadora és al punt d'atracada `place` amb una velocitat per sota de `vel`. */
  landedAt(place: string, vel: number): boolean;
  /** Aterrada en una plataforma d'aquesta estació, o amarrada a fora. */
  berthed(station: string): boolean;
  /** Els segons que fa que la jugadora és acoblada a la mànega d'aquesta nau (0 si no ho és). */
  docked(ship: string): number;
  /** Els segons que fa que cap guarda no veu la jugadora. */
  hidden(): number;
  /** Quantes roques queden dins d'un lloc. */
  rocksIn(place: string): number;
  /** Quantes guardes ha deixat sense motors la jugadora durant la fase. */
  stunned(): number;
  /** Quants blancs destruïts tenen un id que comença així, i quants n'hi ha. */
  destroyed(prefix: string): { doneCount: number; total: number };
  /** Si la jugadora és a la superfície d'aquest planeta. */
  onSurface(planet: string): boolean;
  /** Els segons que fa que la jugadora és aterrada a la plataforma d'aquest lloc de la superfície (0 si no ho és). */
  landedSurface(place: string): number;
  /** Comença una fase: les guardes de les fases d'abans se'n van (les que vigilen, no), i la vista torna a zero. */
  newPhase(run: number, all?: boolean): void;
  /** S'ha acabat una fase (p. ex. si era una atracada, la nau es queda quieta a la plataforma). */
  phaseDone(f: Phase): void;
  /** Comença l'acte `act` (des del segon): la partida es desa aquí. */
  actReached(act: number): void;
  state(key: string): string | boolean | undefined;
  setState(e: State): void;
  hide(object: string): void;
  arrived(mover: string): boolean;
  spotted(mover: string): boolean;
  /** A quants metres és la jugadora d'una nau de la fase (Infinity si no hi és). */
  moverDistance(mover: string): number;
  piecesLost(group: string): number;
  /** Comencen les naus de la fase (i se'n van les d'abans). */
  /** `again`: la fase torna a començar (també les que continuaven d'una fase a l'altra surten de l'inici). */
  movers(ms: Mover[], again: boolean): void;
  /** El buc de la jugadora, de 0 a 1. */
  hull(): number;
  repair(fraction: number): void;
  headlamp(on: boolean): void;
  /** Temporada 2: caixes a la bodega, i el delme d'un peatge (vegeu `Effect`). */
  cargo(r: Record<string, number>): void;
  /** Deixa a la bodega, com a molt, tantes caixes de cada material (les altres, entregades). */
  unload(r: Record<string, number>): void;
  tithe(every: number): void;
  tow(object: string | null): void;
  towing(object: string): boolean;
  /** Si alguna guarda caça la jugadora. */
  alarmed(): boolean;
  /** Puja a la nau de l'objecte (vegeu l'efecte `board`). */
  board(object: string): void;
  notoriety(k: number): void;
  /** Quants contenidors porta lligats el tren de la jugadora (0, si no en porta). */
  cars(): number;
  train(n: number): void;
  /** Ensenya la decisió; crida `tria(i)` quan s'ha triat. */
  choice(t: Choice, choice: (i: number) => void): void;
}

export class MissionRunner {
  phase = 0;
  phaseTime = 0;
  done = false;
  /** Cada vegada que comença (o torna a començar) una fase, un número nou: les naus d'aquell intent. */
  private run = 0;
  private wavesSpawned = new Set<number>();
  /** Quan ha sortit l'última onada (segons de la fase): l'amagatall compta a partir d'aquí. */
  private lastWaveAt = 0;
  /** Després d'una càpsula en una fase de remolc: la fase no torna a córrer fins que tornes a portar la càrrega. */
  private waitTow = false;
  /** Les onades sense fi: quantes n'han sortit, i quan surt la següent (segons de la fase). */
  private endless = { k: 0, next: 0 };
  private duringFired = new Set<number>();
  /** Les ràdios `once` ja dites (`fase:índex`): no s'esborra en tornar a començar una fase. */
  private readonly onceFired = new Set<string>();
  /** Quantes vegades s'ha fallat una fase (i s'ha tornat enrere amb `onFail`). */
  fails = 0;
  /** El far s'ha apagat: els segons que es queda a les fosques abans que la fase torni a començar (null si no). */
  private dark: number | null = null;
  /** Les xucladores tapades quan ha començat la fase (el primer intent). */
  private cappedBefore = 0;
  /** Les xucladores ja tapades en intents anteriors d'aquesta fase, que encara s'han de descomptar de les onades. */
  private keepCapped = 0;
  private interactions = new Set<string>();
  /** Els segons que la jugadora ha passat dins de cada lloc de `measure`, aquesta fase. */
  private readonly measures = new Map<string, number>();
  private chosen: number | null = null;
  /** Després d'un error (`onFail.leave`): el lloc d'on ha de sortir abans que els llocs de la fase tornin a comptar. */
  mustLeave: string | null = null;
  /** El cronòmetre del límit (`Fase.limit`): el de la fase d'ara o, si ja s'ha acabat, l'últim. */
  private limitClock: { time: number; limit: number; running: boolean } | null = null;
  /** S'ha passat d'un límit: la missió s'acaba igualment, però sense recompensa. */
  late = false;

  constructor(readonly def: Mission, private readonly host: MissionHost) {}

  /** Comença la missió; amb `act`, a l'inici d'aquell acte (una missió llarga que es reprèn). */
  start(act = 0) {
    const a = act > 0 ? this.def.acts?.[act] : undefined;
    if (a) {
      if (a.radio) this.host.radio(a.radio);
      this.enter(Math.max(0, this.def.phases.findIndex((f) => f.id === a.from)));
      return;
    }
    this.apply(this.def.start.effects);
    if (this.def.start.radio) this.host.radio(this.def.start.radio);
    this.enter(0);
  }

  /** L'acte d'una fase (0 si la missió no en té). */
  actOf(phase = this.phase): number {
    const acts = this.def.acts ?? [];
    let k = 0;
    acts.forEach((a, i) => {
      const from = this.def.phases.findIndex((f) => f.id === a.from);
      if (from >= 0 && from <= phase) k = i;
    });
    return k;
  }

  get current(): Phase | undefined {
    return this.def.phases[this.phase];
  }

  /** Encara porta la càrrega: queda una fase de descarregar, ara o més endavant (tasca 1106). */
  get cargo(): boolean {
    return !this.done && hasCargo(this.def.phases, this.phase);
  }

  /** Les interaccions que la fase d'ara espera i encara no s'han fet (per ensenyar «Prem E»). */
  get waitingInteractions(): string[] {
    const f = this.current;
    return f?.doneWhen && !this.done ? findInteractions(f.doneWhen).filter((x) => !this.interactions.has(x)) : [];
  }

  /**
   * La Confraria t'acaba de recollir. Si la fase era de fugir i amagar-se amb guardes (`hidden` i `waves`), torna a
   * començar: les guardes tornen a sortir (si portaves una càrrega, quan la tornis a enganxar). Si no, morir seria la
   * manera més fàcil de despistar-les.
   */
  rescued() {
    const f = this.current;
    if (this.done || !f?.waves?.length || !f.doneWhen || !findCond(f.doneWhen, 'hidden')) return;
    this.phaseTime = 0;
    this.lastWaveAt = 0;
    this.wavesSpawned.clear();
    this.run++;
    this.host.newPhase(this.run, false);
    this.waitTow = !!f.tow;
  }

  isDone(id: string) {
    return this.interactions.has(id);
  }

  /** La feina en marxa (mesura) de la fase: on, quant s'hi ha fet i quant cal, per a la barra del HUD. */
  get measure(): { place: string; done: number; needs: number } | null {
    const all = this.current?.doneWhen && !this.done ? findMeasures(this.current.doneWhen) : [];
    // (si n'hi ha més d'una: la que es fa ara, o la primera que falta)
    const open = all.filter((x) => (this.measures.get(x.measure) ?? 0) < x.seconds);
    const c = open.find((x) => this.host.inZone(x.measure, 'player')) ?? open[0] ?? all[0];
    return c ? { place: c.measure, done: this.measures.get(c.measure) ?? 0, needs: c.seconds } : null;
  }

  /** El cronòmetre del límit, per al HUD i la pantalla final (null si la missió no en té, o encara no ha començat). */
  get clock(): { time: number; limit: number; running: boolean } | null {
    return this.limitClock;
  }

  interact(id: string) {
    this.interactions.add(id);
  }

  private enter(i: number, again = false) {
    // Si comença un acte nou (endavant), es desa.
    const before = this.actOf(this.phase), now = this.actOf(i);
    this.phase = i;
    if (now > before) this.host.actReached(now);
    this.phaseTime = 0;
    this.run++;
    this.host.newPhase(this.run, !!this.def.phases[i]?.retreatAll);
    this.wavesSpawned.clear();
    this.lastWaveAt = 0;
    this.waitTow = false;
    this.endless = { k: 0, next: this.def.phases[i]?.endless?.first ?? 0 };
    this.duringFired.clear();
    // (si la fase torna a començar, les xucladores que ja s'havien tapat no tornen)
    if (!again) this.cappedBefore = this.host.capped();
    this.keepCapped = this.host.capped() - this.cappedBefore;
    this.interactions.clear();
    this.measures.clear();
    if (this.mustLeave) this.host.leaveFirst(null);
    this.mustLeave = null;
    this.chosen = null;
    const f = this.def.phases[i];
    if (f?.limit) this.limitClock = { time: 0, limit: f.limit.seconds, running: false };
    this.host.objective(f?.objective ?? null);
    this.host.showRoute(f?.rings ?? null);
    this.host.showPieces(f?.pieces ?? null);
    this.host.tow(f?.tow ?? null);
    this.host.movers(f?.movers ?? [], again);
    if (f?.choice) {
      const run = this.run;
      this.host.choice(f.choice, (k) => {
        if (this.run === run) this.chosen = k;
      });
    }
  }

  private apply(effs: Effect[] | undefined) {
    for (const e of effs ?? []) {
      if ('give' in e && this.late) continue;
      if ('radio' in e) this.host.radio(e.radio);
      else if ('beaconLight' in e) {
        const v = e.set ?? this.host.beaconLight(e.beaconLight) + (e.add ?? 0);
        this.host.setBeaconLight(e.beaconLight, v);
      } else if ('give' in e) this.host.reward(e.give);
      else if ('setState' in e) this.host.setState(e.setState);
      else if ('hide' in e) this.host.hide(e.hide);
      else if ('repair' in e) this.host.repair(e.repair);
      else if ('headlamp' in e) this.host.headlamp(e.headlamp);
      else if ('cargo' in e) this.host.cargo(e.cargo);
      else if ('unload' in e) this.host.unload(e.unload);
      else if ('tithe' in e) this.host.tithe(e.tithe);
      else if ('board' in e) this.host.board(e.board);
      else if ('notoriety' in e) this.host.notoriety(e.notoriety);
      else if ('train' in e) this.host.train(e.train);
    }
  }

  /** Si es compleix una condició ara (per al joc: `blindEye`). */
  check(c: Cond): boolean {
    return this.test(c);
  }

  private test(c: Cond): boolean {
    if ('all' in c) return c.all.every((x) => this.test(x));
    if ('any' in c) return c.any.some((x) => this.test(x));
    if ('not' in c) return !this.test(c.not);
    if ('zone' in c) return !this.mustLeave && this.host.inZone(c.zone, c.who ?? 'anyone');
    if ('faster' in c) return this.host.speed() > c.faster;
    if ('radioQuiet' in c) return this.host.radioQuiet();
    if ('alarm' in c) return this.host.alarmed();
    if ('interaction' in c) return this.interactions.has(c.interaction);
    if ('interactions' in c) return this.interactions.size >= c.interactions;
    if ('beaconLight' in c) {
      const v = this.host.beaconLight(c.beaconLight);
      return (c.lessThan === undefined || v < c.lessThan) && (c.atLeast === undefined || v >= c.atLeast);
    }
    if ('rings' in c) {
      const a = this.host.rings(c.rings);
      return a.passed >= (c.atLeast ?? a.total);
    }
    if ('pieces' in c) {
      const a = this.host.pieces(c.pieces);
      return a.taken >= (c.atLeast ?? a.total);
    }
    if ('measure' in c) return (this.measures.get(c.measure) ?? 0) >= c.seconds;
    if ('land' in c) return !this.mustLeave && this.host.landedAt(c.land, c.speed ?? 8);
    if ('berth' in c) return !this.mustLeave && this.host.berthed(c.berth);
    if ('dock' in c) return this.host.docked(c.dock) >= (c.seconds ?? 3);
    if ('hidden' in c) {
      const all = this.wavesOut();
      // (amagada tanta estona des que han sortit les guardes: si no, sense ningú al darrere ja comptaria)
      return all && this.host.hidden() >= c.hidden && this.phaseTime - this.lastWaveAt >= c.hidden;
    }
    if ('towing' in c) return this.host.towing(c.towing);
    if ('time' in c) return this.phaseTime >= c.time;
    if ('stunned' in c) return this.host.stunned() >= c.stunned;
    if ('clearRocks' in c) return this.host.rocksIn(c.clearRocks) === 0;
    if ('destroyed' in c) {
      const d = this.host.destroyed(c.destroyed);
      return d.doneCount >= (c.atLeast ?? d.total);
    }
    if ('surface' in c) return this.host.onSurface(c.surface);
    if ('landSurface' in c) {
      const s = this.host.landedSurface(c.landSurface);
      return s > 0 && s >= (c.seconds ?? 0);
    }
    if ('hull' in c) return this.host.hull() < c.hull;
    if ('arrived' in c) return this.host.arrived(c.arrived);
    if ('spotted' in c) return this.host.spotted(c.spotted);
    if ('near' in c) return this.host.moverDistance(c.near) < c.distance;
    if ('cars' in c) return this.host.cars() >= c.cars;
    if ('lost' in c) return this.host.piecesLost(c.lost) >= c.atLeast;
    if ('state' in c) {
      const v = this.host.state(c.state);
      return c.is === undefined ? !!v : v === c.is;
    }
    if ('wavesDone' in c) {
      return this.wavesOut() && this.host.enemiesAlive(this.run) === 0;
    }
    return false;
  }

  /** Si ja han sortit totes les onades de la fase (les que esperen una condició que ara no es compleix no compten). */
  private wavesOut(): boolean {
    return (this.current?.waves ?? []).every((o, i) => this.wavesSpawned.has(i) || (!!o.when && this.phaseTime >= o.at && !this.test(o.when)));
  }

  /** Torna enrere després d'un error (`onFail`). */
  private retry(f: Phase) {
    this.dark = null;
    this.apply(f.onFail!.effects);
    const back = this.def.phases.findIndex((x) => x.id === f.onFail!.backTo);
    this.enter(back >= 0 ? back : this.phase, true);
    if (f.onFail!.leave && this.host.inZone(f.onFail!.leave, 'player')) this.host.leaveFirst((this.mustLeave = f.onFail!.leave));
  }

  update(dt: number) {
    const f = this.current;
    if (this.done || !f) return;
    if (this.dark !== null) {
      this.dark -= dt;
      if (this.dark <= 0) this.retry(f);
      return;
    }
    if (this.waitTow) {
      if (!f.tow || !this.host.towing(f.tow)) return;
      this.waitTow = false;
      this.host.newPhase(this.run, false);
    }
    this.phaseTime += dt;
    if (this.mustLeave && !this.host.inZone(this.mustLeave, 'player')) {
      this.mustLeave = null;
      this.host.leaveFirst(null);
    }
    f.waves?.forEach((o, i) => {
      if (this.wavesSpawned.has(i) || this.phaseTime < o.at) return;
      if (o.when && !this.test(o.when)) return;
      this.wavesSpawned.add(i);
      this.lastWaveAt = this.phaseTime;
      let out = 0;
      for (const [type, n] of Object.entries(o.ships)) {
        const kept = type === 'siphon' && o.attitude !== 'watch' ? Math.min(n, this.keepCapped) : 0;
        this.keepCapped -= kept;
        for (let k = kept; k < n; k++, out++) this.host.spawn(type, o.from, this.run, o.attitude ?? 'attack');
      }
      // (una onada que ja s'havia tapat sencera: la següent no es fa esperar)
      const next = f.waves![i + 1];
      if (!out && next) this.phaseTime = Math.max(this.phaseTime, next.at - WAVE_SKIP_S);
    });
    const e = f.endless;
    if (e && this.phaseTime >= this.endless.next) {
      const n = Math.min(1 + Math.floor(this.endless.k / e.grow), e.max - this.host.hunters(this.run));
      const open = (e.types ?? []).filter((x) => x.at <= this.phaseTime);
      for (let k = 0; k < n; k++) this.host.spawnNear(open.length ? open[Math.floor(Math.random() * open.length)]!.type : 'guard', e.distance, this.run);
      this.endless.next += Math.max(e.min, e.every - this.endless.k * e.faster);
      this.endless.k++;
    }
    f.during?.forEach((d, i) => {
      if (this.duringFired.has(i)) return;
      const ok = d.when ? this.test(d.when) : this.phaseTime >= (d.at ?? 0);
      if (!ok) return;
      this.duringFired.add(i);
      const key = `${f.id}:${i}`;
      if (d.once && this.onceFired.has(key)) return;
      this.onceFired.add(key);
      if (d.radio) this.host.radio(d.radio);
      this.apply(d.effects);
    });
    if (f.failWhen && this.test(f.failWhen) && f.onFail) {
      this.fails++;
      this.host.clearEnemies();
      if (f.onFail.radio) this.host.radio(f.onFail.radio);
      // Si s'ha apagat el far, s'ha de veure: es queda una estona a les fosques, i després torna a començar.
      if ('beaconLight' in f.failWhen) {
        this.host.setBeaconLight(f.failWhen.beaconLight, 0);
        this.host.beaconOut(DARK_S);
        this.dark = DARK_S;
      } else this.retry(f);
      return;
    }
    // El límit: el cronòmetre corre des del primer anell (o des que comença la fase, si no n'hi ha).
    const lc = f.limit ? this.limitClock : null;
    if (f.limit && lc) {
      if (!lc.running && (!f.rings || this.host.rings(f.rings).passed > 0)) lc.running = true;
      if (lc.running) lc.time += dt;
      if (lc.running && !this.late && lc.time > lc.limit) {
        this.late = true;
        if (f.limit.radio) this.host.radio(f.limit.radio);
      }
    }
    // La feina (mesura) avança mentre la jugadora és al lloc (cada una de les de la fase, si n'hi ha més d'una).
    for (const m of f.doneWhen ? findMeasures(f.doneWhen) : []) if (!this.mustLeave && this.host.inZone(m.measure, 'player')) this.measures.set(m.measure, (this.measures.get(m.measure) ?? 0) + dt);

    let next: string | undefined = f.next;
    if (f.choice) {
      if (this.chosen === null) return;
      const o = f.choice.options[this.chosen]!;
      if (o.setState) this.host.setState(o.setState);
      if (o.radio) this.host.radio(o.radio);
      next = o.goTo ?? next;
    } else if (!f.doneWhen || !this.test(f.doneWhen)) return;
    if (lc) lc.running = false;
    this.host.phaseDone(f);
    this.apply(f.onEnd);
    const to = next ? this.def.phases.findIndex((x) => x.id === next) : this.phase + 1;
    if (!f.end && to >= 0 && to < this.def.phases.length) this.enter(to);
    else {
      this.done = true;
      this.host.objective(null);
      this.host.showPieces(null);
      this.host.tow(null);
      this.apply(this.def.onEnd);
      this.host.completed();
    }
  }
}

/** La primera condició d'un tipus dins d'una altra (p. ex. el lloc on s'ha d'atracar, per al HUD). */
export function findCond<K extends string>(c: Cond | undefined, k: K): Extract<Cond, Record<K, unknown>> | null {
  if (!c) return null;
  if (k in c) return c as Extract<Cond, Record<K, unknown>>;
  for (const x of 'all' in c ? c.all : 'any' in c ? c.any : []) {
    const r = findCond(x, k);
    if (r) return r;
  }
  return null;
}

function findMeasures(c: Cond): { measure: string; seconds: number }[] {
  if ('measure' in c) return [c];
  return ('all' in c ? c.all : 'any' in c ? c.any : []).flatMap(findMeasures);
}

function findInteractions(c: Cond): string[] {
  if ('interaction' in c) return [c.interaction];
  if ('all' in c) return c.all.flatMap(findInteractions);
  if ('any' in c) return c.any.flatMap(findInteractions);
  return [];
}
