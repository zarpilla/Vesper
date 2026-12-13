/**
 * Els fils del quadern (game/threads/*.json): proves que es troben volant (gravacions escoltades, coses vistes) i que
 * s'enganxen soles. Quan un fil les té totes, l'Iri o la Vet en treuen la conclusió per ràdio, i al tauler surt la
 * missió que obre (`unlocks`; el bloqueig és a partida.ts), o dona un premi (`reward`: un mòdul a l'inventari). No hi ha manera d'equivocar-se: compta haver-les trobat.
 *
 * El text, a game/text/<idioma>/threads/<id>.json: el títol, cada prova (`entry`, el que se n'apunta, i `hint`, la
 * pista de la següent) i les línies de la conclusió.
 *
 * Un fil pot esperar una missió (`after`: fins que no és feta, no compta res), i les proves i les línies de la
 * conclusió poden dependre del que s'hi va triar (`when`, com les troballes: vegeu descobertes.ts).
 */
import type { Season } from './partida';
import type { State } from './converses';
import { shown } from './descobertes';
import { newModule } from './flota';

export interface Proof {
  id: string;
  /** Una gravació escoltada (descobertes.ts), una cosa vista (`sights`) o un far encès (fars.ts). */
  recording?: string;
  sight?: string;
  lighthouse?: string;
  when?: State;
}

export interface Thread {
  id: string;
  after?: string;
  proofs: Proof[];
  conclusion: (string | { line: string; when: State })[];
  unlocks?: string[];
  /** El que dona en resoldre's (un mòdul va a l'inventari). */
  reward?: { module?: string };
}

export const THREADS = Object.values(import.meta.glob('../../game/threads/*.json', { eager: true, import: 'default' }) as Record<string, Thread>);

export const proofFound = (tp: Season, p: Proof) =>
  p.recording ? !!tp.recordings?.includes(p.recording) : p.sight ? !!tp.sights?.includes(p.sight) : p.lighthouse ? !!tp.lit?.includes(p.lighthouse) : false;
/** Si el fil ja compta (la missió que espera és feta). */
export const threadOpen = (tp: Season, th: Thread) => !th.after || tp.done.includes(th.after);
/** Les proves del fil, segons el que s'ha triat. */
export const threadProofs = (th: Thread) => th.proofs.filter(shown);
export const proofsFound = (tp: Season, th: Thread) => (threadOpen(tp, th) ? threadProofs(th).filter((p) => proofFound(tp, p)) : []);
export const threadSolved = (tp: Season, th: Thread) => !!tp.threads?.includes(th.id);
/** Les línies de la conclusió, segons el que s'ha triat. */
export const threadLines = (th: Thread) => th.conclusion.flatMap((c) => (typeof c === 'string' ? [c] : shown(c) ? [c.line] : []));

/** Els fils que ja tenen totes les proves i encara no s'havien resolt: els apunta com a resolts i els torna. */
export function solveThreads(tp: Season): Thread[] {
  const out = THREADS.filter((th) => !threadSolved(tp, th) && threadOpen(tp, th) && threadProofs(th).every((p) => proofFound(tp, p)));
  for (const th of out) {
    (tp.threads ??= []).push(th.id);
    // (si ja el tens, un altre del mateix tipus, com els racons i els objectius)
    if (th.reward?.module) tp.modules.push(newModule(tp, th.reward.module));
  }
  return out;
}

/** La clau del text d'una línia de la conclusió. */
export const threadLineKey = (id: string, line: string) => `threads.${id}.radio.${line}`;
