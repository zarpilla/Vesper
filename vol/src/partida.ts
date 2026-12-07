/**
 * La partida (es guarda al navegador, `vesper.temporada`): les missions fetes i la que has acceptat, la flota (on és
 * cada nau i quins mòduls porta), els mòduls de l'inventari, el mèrit, els crèdits i el diari. I els comptes de les
 * missions: quines surten al tauler de cada estació i per què n'hi ha que encara no.
 */
import { CLASSES, ESTACIONS, potFer } from './flota';
import type { NauMeva } from './flota';
import type { Missio } from './mission';
import { t } from './textos';

/** Les missions (game/missions/*.json): primer les de la història, per ordre; després els encàrrecs. */
export const MISSIONS = Object.values(import.meta.glob('../../game/missions/*.json', { eager: true, import: 'default' }) as Record<string, Missio>).sort(
  (a, b) => Number(esEncarrec(a)) - Number(esEncarrec(b)) || a.numero - b.numero || a.id.localeCompare(b.id),
);

/**
 * Els reptes del simulador (game/simulador/*.json): missions curtes per aprendre a volar. No compten a la temporada (ni
 * al diari ni al tauler); es guarda el millor temps i la medalla (`Missio.simulador`).
 */
export const SIMS = Object.values(import.meta.glob('../../game/simulador/*.json', { eager: true, import: 'default' }) as Record<string, Missio>).sort(
  (a, b) => a.numero - b.numero,
);

/** La medalla d'un temps (null si no n'hi ha cap). */
export function medalla(m: Missio, temps: number): Medalla | null {
  const s = m.simulador;
  if (!s) return null;
  return temps <= s.or ? 'or' : temps <= s.plata ? 'plata' : temps <= s.bronze ? 'bronze' : null;
}

export const NOM_MEDALLA: Record<Medalla, string> = { or: 'Or', plata: 'Plata', bronze: 'Bronze' };

export function esEncarrec(m: Missio) {
  return m.tipus === 'encarrec';
}

/** «3 · Bombones», o «Encàrrec · Aire en caixes». */
export function nomMissio(m: Missio) {
  return `${esEncarrec(m) ? 'Encàrrec' : m.numero} · ${t(m.titol)}`;
}

export interface EntradaDiari {
  id: string;
  /** L'estació on s'ha acabat (si s'ha acabat en una plataforma). */
  estacio: string | null;
  /** La classe de la nau. */
  nau: string;
  /** Segons que ha durat. */
  temps: number;
  /** Quan (Date.now()). */
  quan: number;
}

export interface Temporada {
  /** (de les partides d'abans de la flota) */
  seguent: number;
  fetes: string[];
  /** On era la nau, si no era en una estació. */
  pos?: [number, number, number];
  credits: number;
  merit: number;
  /** Els mòduls de l'inventari (els que no porta cap nau). */
  moduls: string[];
  flota: NauMeva[];
  /** La nau que pilotes (l'id). */
  activa: string;
  /** La missió que has acceptat (hi vas), o null. */
  acceptada: string | null;
  /** L'estació on t'has quedat aterrada (en tornar, hi apareixes, a l'hangar). */
  estacio: string | null;
  diari: EntradaDiari[];
  /** Quan t'ha capturat la Kessel l'últim cop (per al missatge de l'hangar). */
  capturada?: string | null;
  /** Les converses de l'hangar que ja han sortit (game/converses.json). */
  converses?: string[];
  /** La nau (l'id) que ha tornat tocada d'una missió: la Vet l'arregla i pregunta si hi posa un pedaç. */
  pedac?: string | null;
  /** El simulador: el millor temps de cada repte, i la millor medalla. */
  simulador?: Record<string, { temps: number; medalla: Medalla | null }>;
}

export type Medalla = 'or' | 'plata' | 'bronze';

export const TEMP_KEY = 'vesper.temporada';

export function carregaTemporada(): Temporada {
  let raw: Partial<Temporada> = {};
  try {
    raw = (JSON.parse(localStorage.getItem(TEMP_KEY) ?? 'null') as Partial<Temporada> | null) ?? {};
  } catch {
    /* comencem de nou */
  }
  const tp: Temporada = { seguent: 1, fetes: [], credits: 0, merit: 0, moduls: [], flota: [], activa: '', acceptada: null, estacio: null, diari: [], ...raw };
  // Les partides d'abans de la flota: la Gavina, amb tu.
  if (!tp.flota.length) tp.flota.push({ id: 'n1', classe: 'gavina', on: null, moduls: [] });
  if (!tp.flota.some((n) => n.id === tp.activa)) {
    const n = tp.flota.find((x) => x.on === null) ?? tp.flota[0]!;
    n.on = null;
    tp.activa = n.id;
  }
  return tp;
}

/**
 * La pluja a futurs de la Kessel (el rètol de l'hangar): la Kessel no ven l'aire, ven la pluja que ja no caurà. Puja
 * a cada missió (la Draga treballa) i baixa quan la Junta la para: «Vuit vàlvules» (`draga`) i «La gola» (`gola`).
 */
export function preuPluja(tp: Temporada): { preu: number; puja: boolean } {
  const fetes = tp.fetes.filter((id) => MISSIONS.some((m) => m.id === id && !esEncarrec(m)));
  let preu = 0.42 + fetes.length * 0.05;
  if (tp.fetes.includes('draga')) preu *= 0.7;
  if (tp.fetes.includes('gola')) preu *= 0.6;
  const darrera = fetes[fetes.length - 1];
  return { preu, puja: darrera !== 'draga' && darrera !== 'gola' };
}

export function desaTemporada(tp: Temporada) {
  try {
    localStorage.setItem(TEMP_KEY, JSON.stringify(tp));
  } catch {
    /* sense desar: no passa res */
  }
}

export function nauActiva(tp: Temporada): NauMeva {
  return tp.flota.find((n) => n.id === tp.activa)!;
}

export function nauNova(tp: Temporada, classe: string, on: string | null): NauMeva {
  let k = tp.flota.length + 1;
  while (tp.flota.some((n) => n.id === `n${k}`)) k++;
  const n: NauMeva = { id: `n${k}`, classe, on, moduls: [] };
  tp.flota.push(n);
  return n;
}

export const nomEstacio = (id: string | null) => (id ? t(`estacio.${id}`) : 'en vol');
/** «de l'Estació Rovell», «del Moll 7». */
export const deEstacio = (id: string) => t(`estacio.${id}.de`);
/** «a l'Estació Rovell», «al Moll 7». */
export const aEstacio = (id: string) => t(`estacio.${id}.a`);

export type EstatMissio = 'feta' | 'acceptada' | 'disponible' | 'bloquejada';

/** Com està una missió: feta, l'has acceptada, la pots fer, o encara no (i per què). */
export function estatMissio(tp: Temporada, m: Missio): { estat: EstatMissio; motiu?: string } {
  if (tp.fetes.includes(m.id)) return { estat: 'feta' };
  if (tp.acceptada === m.id) return { estat: 'acceptada' };
  if (!esEncarrec(m)) {
    // La història va per ordre.
    const abans = MISSIONS.find((x) => !esEncarrec(x) && x.numero < m.numero && !tp.fetes.includes(x.id));
    if (abans) return { estat: 'bloquejada', motiu: `Primer: ${nomMissio(abans)}` };
  }
  for (const id of m.requereix?.missions ?? []) {
    if (tp.fetes.includes(id)) continue;
    const x = MISSIONS.find((y) => y.id === id);
    return { estat: 'bloquejada', motiu: `Primer: ${x ? nomMissio(x) : id}` };
  }
  if ((m.requereix?.merit ?? 0) > tp.merit) return { estat: 'bloquejada', motiu: `Cal mèrit ${m.requereix!.merit} (en tens ${tp.merit})` };
  return { estat: 'disponible' };
}

/** Les missions que surten al tauler d'una estació (les que pots fer ara). */
export function taulerDe(tp: Temporada, estacio: string): Missio[] {
  return MISSIONS.filter((m) => m.estacio === estacio && estatMissio(tp, m).estat === 'disponible');
}

/** La missió de la història que toca (null si ja s'han fet totes). */
export function seguentHistoria(tp: Temporada): Missio | null {
  return MISSIONS.find((m) => !esEncarrec(m) && !tp.fetes.includes(m.id)) ?? null;
}

/** Les naus que et deixa una estació ara: les que encara no tens allà, i si te'n falta mèrit. */
export function nausEstacio(tp: Temporada, estacio: string): { classe: string; bloqueig: string | null }[] {
  const e = ESTACIONS[estacio];
  if (!e) return [];
  return e.naus
    .filter((x) => CLASSES[x.nau] && !tp.flota.some((n) => n.classe === x.nau && (n.on === estacio || n.id === tp.activa)))
    .map((x) => ({ classe: x.nau, bloqueig: (x.merit ?? 0) > tp.merit ? `Cal mèrit ${x.merit}` : null }));
}

/**
 * Per acceptar una missió en aquesta estació: amb quina nau es farà. La que pilotes, si hi serveix; si no, una de teva
 * aparcada aquí o una que et deixi l'estació. Null (amb el motiu) si aquí no n'hi ha cap que hi serveixi.
 */
export function nauPer(tp: Temporada, m: Missio, estacio: string): { nau: NauMeva | null; classe: string } | { motiu: string; on: string[] } {
  const act = nauActiva(tp);
  if (!potFer(act.classe, m.nau)) return { nau: act, classe: act.classe };
  const meva = tp.flota.find((n) => n.on === estacio && !potFer(n.classe, m.nau));
  if (meva) return { nau: meva, classe: meva.classe };
  const deixa = nausEstacio(tp, estacio).find((x) => !x.bloqueig && !potFer(x.classe, m.nau));
  if (deixa) return { nau: null, classe: deixa.classe };
  // On n'hi ha una que hi serveixi.
  const on = Object.keys(ESTACIONS).filter(
    (id) => id !== estacio && (tp.flota.some((n) => n.on === id && !potFer(n.classe, m.nau)) || nausEstacio(tp, id).some((x) => !x.bloqueig && !potFer(x.classe, m.nau))),
  );
  return { motiu: potFer(act.classe, m.nau)!, on };
}
