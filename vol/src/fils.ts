/**
 * Els fils del quadern (game/threads/*.json): proves que es troben volant (gravacions escoltades, coses vistes) i que
 * s'enganxen soles. Quan un fil les té totes, l'Iri o la Vet en treuen la conclusió per ràdio, i al tauler surt la
 * missió que obre (`unlocks`; el bloqueig és a partida.ts), o dona un premi (`reward`: un mòdul a l'inventari). No hi ha manera d'equivocar-se: compta haver-les trobat.
 *
 * El text, a game/text/<idioma>/threads/<id>.json: el títol, cada prova (`entry`, el que se n'apunta, i `hint`, la
 * pista de la següent) i les línies de la conclusió.
 */
import type { Season } from './partida';

export interface Proof {
  id: string;
  /** Una gravació escoltada (descobertes.ts), una cosa vista (`sights`) o un far encès (fars.ts). */
  recording?: string;
  sight?: string;
  lighthouse?: string;
}

export interface Thread {
  id: string;
  proofs: Proof[];
  conclusion: string[];
  unlocks?: string[];
  /** El que dona en resoldre's (un mòdul va a l'inventari). */
  reward?: { module?: string };
}

export const THREADS = Object.values(import.meta.glob('../../game/threads/*.json', { eager: true, import: 'default' }) as Record<string, Thread>);

export const proofFound = (tp: Season, p: Proof) =>
  p.recording ? !!tp.recordings?.includes(p.recording) : p.sight ? !!tp.sights?.includes(p.sight) : p.lighthouse ? !!tp.lit?.includes(p.lighthouse) : false;
export const proofsFound = (tp: Season, th: Thread) => th.proofs.filter((p) => proofFound(tp, p));
export const threadSolved = (tp: Season, th: Thread) => !!tp.threads?.includes(th.id);

/** Els fils que ja tenen totes les proves i encara no s'havien resolt: els apunta com a resolts i els torna. */
export function solveThreads(tp: Season): Thread[] {
  const out = THREADS.filter((th) => !threadSolved(tp, th) && th.proofs.every((p) => proofFound(tp, p)));
  for (const th of out) {
    (tp.threads ??= []).push(th.id);
    if (th.reward?.module) tp.modules.push(th.reward.module);
  }
  return out;
}

/** La clau del text d'una línia de la conclusió. */
export const threadLineKey = (id: string, line: string) => `threads.${id}.radio.${line}`;
