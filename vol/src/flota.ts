/**
 * La flota de la Junta: les classes de nau (game/flota.json), els mòduls que s'hi posen i les estacions on n'hi ha
 * (game/estacions.json). Aquí només hi ha les dades i els comptes (què pot fer una nau amb uns mòduls, quines naus et
 * deixa una estació); l'hangar ho ensenya i el joc ho fa servir.
 *
 * A Vesper no hi ha botiga: la Junta et deixa naus quan tens prou mèrit, i els mòduls es guanyen fent missions.
 */
import flotaJson from '../../game/flota.json';
import estacionsJson from '../../game/estacions.json';
import type { ModelName } from './models';
import { t } from './textos';
import type { Spec } from './ships';

export type Mida = 'petita' | 'mitjana' | 'gran';

/** Què sap fer una nau: `remolc` (cable), `remolc-fort` (remolca sense frenar), `carrega` (bodega gran), `cura`, `sigil`, `fiblo`, `escletxes`, `manega`. */
export type Capacitat = 'remolc' | 'remolc-fort' | 'carrega' | 'cura' | 'sigil' | 'fiblo' | 'escletxes' | 'manega' | 'canons';

export interface ClasseNau {
  model: ModelName;
  /** El mal de cada tret dels canons (0: no en té). Només es dispara si abans t'han disparat (vegeu el joc). */
  canons: number;
  escala: number;
  /** Les grosses (la Tortuga) no aterren a les plataformes: s'amarren a fora de l'estació. */
  mida: Mida;
  radi: number;
  /** La mida de la flama dels motors. */
  flama: number;
  velocitat: number;
  turbo: number;
  acceleracio: number;
  gir: number;
  rodolar: number;
  escut: number;
  buc: number;
  recarrega: number;
  /** Quants contenidors porta. */
  bodega: number;
  /** Quants mòduls s'hi poden posar. */
  ranures: number;
  capacitats: Capacitat[];
}

/** Un mòdul: cada número és una proporció que se suma (0.1 = un 10% més), menys `bodega` (contenidors). */
export interface Modul {
  tipus: string;
  velocitat?: number;
  turbo?: number;
  acceleracio?: number;
  gir?: number;
  rodolar?: number;
  escut?: number;
  buc?: number;
  recarrega?: number;
  sigil?: number;
  remolc?: number;
  bodega?: number;
  /** Més mal als canons. */
  canons?: number;
}

export interface EstacioDef {
  /** El lloc del món (el centre de l'estació). */
  lloc: string;
  /** Les rodalies: on s'amarren les naus grosses. */
  aprop: string;
  plataformes: string[];
  /** Les naus que hi deixa la Junta, i el mèrit que cal. */
  naus: { nau: string; merit?: number }[];
  /**
   * El fons de l'hangar (game/hangars/<fons>): un render de l'estació per dins, amb la plataforma buida (la nau en 3D
   * s'hi posa al damunt). `focus`: quina part de la imatge es veu quan la pantalla és més estreta (0–100, per defecte 30).
   */
  fons?: string;
  focus?: number;
  /** On és la plataforma al fons (en fraccions de la imatge, 1920×1080): el centre x, y i l'amplada. */
  plataforma?: [number, number, number];
}

export const CLASSES = (flotaJson as { naus: Record<string, ClasseNau> }).naus;
export const MODULS = (flotaJson as { moduls: Record<string, Modul> }).moduls;
export const ESTACIONS = estacionsJson as unknown as Record<string, EstacioDef>;

/** Una nau teva: on és (una estació, o null si hi vas volant) i els mòduls que porta. */
export interface NauMeva {
  id: string;
  classe: string;
  /** L'estació on és aparcada; null si és la que pilotes; `draga` si te l'han confiscada. */
  on: string | null;
  moduls: string[];
  /** Els pedaços de la Vet (es veuen a la nau): una llavor per pedaç, que diu on va i com és. */
  pedacos?: number[];
}

/** El que la nau sap fer, a més del vol: per a les missions i l'hangar. */
export interface Extres {
  /** 0..1: quant costa que les guardes et vegin (0 = com sempre). */
  sigil: number;
  /** 0..1: quant frena el remolc (1 = gens). */
  remolc: number;
  bodega: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Les xifres d'una nau amb els seus mòduls: el vol (Spec) i els extres. */
export function specNau(classe: string, moduls: string[]): { spec: Spec; extres: Extres } {
  const c = CLASSES[classe] ?? CLASSES.gavina!;
  const sum = (k: keyof Modul) => moduls.reduce((a, m) => a + ((MODULS[m]?.[k] as number | undefined) ?? 0), 0);
  const x = (base: number, k: keyof Modul) => base * (1 + sum(k));
  const fiblo = c.capacitats.includes('fiblo');
  return {
    spec: {
      maxSpeed: x(c.velocitat, 'velocitat'),
      boostSpeed: x(c.turbo, 'turbo') * (1 + sum('velocitat') * 0.5),
      accel: x(c.acceleracio, 'acceleracio'),
      turn: x(c.gir, 'gir'),
      roll: x(c.rodolar, 'rodolar'),
      shield: x(c.escut, 'escut'),
      hull: x(c.buc, 'buc'),
      regen: x(c.recarrega, 'recarrega'),
      // El fibló de la Vespa: no fa mal, apaga els motors (vegeu el joc). Els canons, per defensar-se.
      fireInterval: fiblo ? 0.55 : c.canons ? 0.14 : 99,
      damage: fiblo ? 0 : c.canons * (1 + sum('canons')),
      radius: c.radi,
      spread: 0,
    },
    extres: {
      sigil: clamp01((c.capacitats.includes('sigil') ? 0.45 : 0) + sum('sigil')),
      remolc: clamp01((c.capacitats.includes('remolc-fort') ? 0.85 : 0) + sum('remolc')),
      bodega: c.bodega + sum('bodega'),
    },
  };
}

/** Les barres de l'hangar (0..1), comparades amb la nau més bona de cada cosa. */
export function barres(classe: string, moduls: string[]): [string, number][] {
  const { spec, extres } = specNau(classe, moduls);
  return [
    ['Velocitat', spec.maxSpeed / 140],
    ['Turbo', spec.boostSpeed / 300],
    ['Maniobra', (spec.turn / 2.8 + spec.roll / 4) / 2],
    ['Escut', spec.shield / 480],
    ['Buc', spec.hull / 600],
    ['Bodega', extres.bodega / 12],
  ];
}

/** Si la nau pot fer una missió (el que demana `nau` al JSON): null si sí; si no, per què. */
export function potFer(classe: string, req: { classes?: string[]; cal?: Capacitat[]; midaMax?: Mida } | undefined): string | null {
  if (!req) return null;
  const c = CLASSES[classe];
  if (!c) return 'Nau desconeguda';
  if (req.classes && !req.classes.includes(classe)) return `Cal ${req.classes.map(laNau).join(' o ')}`;
  for (const k of req.cal ?? []) if (!c.capacitats.includes(k)) return `Cal una nau amb ${CAPACITAT[k].toLowerCase()}`;
  const ordre: Mida[] = ['petita', 'mitjana', 'gran'];
  if (req.midaMax && ordre.indexOf(c.mida) > ordre.indexOf(req.midaMax)) return `${Maj(laNau(classe))} és massa gross${laNau(classe).startsWith('la') ? 'a' : ''}`;
  return null;
}

export const CAPACITAT: Record<Capacitat, string> = {
  remolc: 'Cable de remolc',
  'remolc-fort': 'Remolc fort',
  carrega: 'Bodega gran',
  cura: 'Cura',
  sigil: 'Sigil',
  fiblo: 'Fibló',
  escletxes: 'Escletxes',
  manega: 'Mànega',
  canons: 'Canons',
};

export const CAPACITAT_DESC: Record<Capacitat, string> = {
  remolc: 'Arrossega coses amb un cable (vas més lenta)',
  'remolc-fort': 'Remolca gairebé sense perdre velocitat',
  carrega: 'Porta molts contenidors',
  cura: 'Recarrega l\'escut de qui vola a prop i estabilitza càpsules',
  sigil: 'Les guardes et veuen de més a prop',
  fiblo: 'Un pols que apaga els motors d\'una guarda uns segons (no la destrueix)',
  escletxes: 'Tan petita que passa per on no hi cap res',
  manega: 'Porta una mànega: d\'altres s\'hi poden acoblar',
  canons: 'Per defensar-se (si et disparen) i per a les missions amb armes',
};

/** El nom d'una classe (game/textos: `nau.<classe>`). */
export const nomNau = (classe: string) => t(`nau.${classe}`);
/** Amb l'article: «la Gavina», «el Mussol», «l'Escarabat». */
export const laNau = (classe: string) => t(`nau.${classe}.art`);
const Maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** L'estació d'una plataforma (null si no és de cap estació). */
export function estacioDePlataforma(pad: string): string | null {
  for (const [id, e] of Object.entries(ESTACIONS)) if (e.plataformes.includes(pad)) return id;
  return null;
}
