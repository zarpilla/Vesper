/**
 * El que diuen les partides del pilot automàtic d'un esborrany (proves/dissenyador/branques.sh, que en juga totes les
 * opcions de les decisions): si s'acaba, quant dura cada fase, i quines línies de ràdio no s'han arribat a sentir o han
 * sonat quan la seva fase ja s'havia acabat. Ho fa servir scripts/retoca.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GAME } from './mon.mjs';

export const PLAYS = path.join(GAME, '../proves/dissenyador/branques');
/** El que ha de durar un encàrrec amb el pilot (una persona hi triga cap al doble: no vola tan de dret). */
export const MIN_TOTAL = 100, MAX_TOTAL = 300, MIN_PHASE = 8;

export interface Play {
  missio: string;
  t: number;
  completed: boolean;
  fase: string | null;
  log: [string | null, number, number][];
  radio: [string, number, string | null][];
  ajudes: [string | null, number][];
  minHull: number;
  morts: number;
  objectiu: string;
  tria: number;
}

/** La partida de cada branca de `id` (la clau, l'opció triada), les que n'hi hagi. */
export function playsOf(id: string): Map<number, Play | null> {
  const out = new Map<number, Play | null>();
  for (const f of fs.existsSync(PLAYS) ? fs.readdirSync(PLAYS) : []) {
    const m = /^(.+)\.(\d+)\.txt$/.exec(f);
    if (!m || m[1] !== id) continue;
    try {
      const l = fs.readFileSync(path.join(PLAYS, f), 'utf8').trim();
      out.set(Number(m[2]), JSON.parse(JSON.parse(l.slice(l.indexOf(' ') + 1))));
    } catch {
      out.set(Number(m[2]), null);
    }
  }
  return out;
}

/** Quantes branques té una missió (l'opció màxima de les decisions). */
export const branches = (m: any): number => Math.max(1, ...m.phases.map((f: any) => f.choice?.options.length ?? 0));

/** Quant ha durat cada fase, per ordre. */
export const times = (p: Play): [string, number][] => p.log.filter(([f]) => f).map(([f, t], i, a) => [f!, Math.round(((a[i + 1]?.[1] ?? p.t) - t) * 10) / 10]);

/** El que no va bé d'una partida (en anglès: ho llegeix el model). */
export function playProblems(m: any, p: Play | null): string[] {
  if (!p) return ['the game did not open or crashed with this mission'];
  const out: string[] = [];
  const phase = (id: string) => m.phases.find((f: any) => f.id === id);
  if (!p.completed) out.push(`the autopilot never finished it: it got stuck in phase «${p.fase}» (it was trying to: ${p.objectiu})`);
  else if (p.t < MIN_TOTAL) out.push(`too short: the autopilot finished in ${Math.round(p.t)} s (it should take ${MIN_TOTAL}–${MAX_TOTAL} s)`);
  else if (p.t > MAX_TOTAL && !((m.difficulty ?? 3) >= 4 && p.morts)) out.push(`too long: ${Math.round(p.t)} s (it should take ${MIN_TOTAL}–${MAX_TOTAL} s)`);
  for (const [id, s] of times(p)) if (!phase(id)?.choice && s < MIN_PHASE && !(id === p.fase && !p.completed)) out.push(`phase «${id}» is over in ${s} s: there is no time to live it (at least ${MIN_PHASE} s, better 15 or more)`);
  // (la pregunta s'obre quan la ràdio calla, i mentrestant la nau s'està quieta)
  for (const [id, s] of times(p)) if (phase(id)?.choice && s > 14) out.push(`the question of «${id}» only opened after ${s} s of waiting still, because it waits until the radio is silent: too many lines right before it (at most 2 short ones in the previous phase's onEnd, 14 s in all)`);
  if (p.ajudes.length) out.push(`the ship got stuck against something solid and had to be moved by hand in: ${[...new Set(p.ajudes.map(([f]) => f))].join(', ')}`);
  // (a les difícils, morir-hi uns quants cops és normal: el que no pot passar és que no s'acabin)
  if (p.morts > ((m.difficulty ?? 3) >= 4 ? 6 : 2)) out.push(`the player died ${p.morts} times`);
  for (const id of new Set(p.log.map(([f]) => f))) {
    if (!id || (id === p.fase && !p.completed)) continue;
    for (const d of phase(id)?.during ?? []) {
      if (d.when) continue;
      for (const line of d.radio ?? []) {
        const said = p.radio.find(([l]) => l === line);
        // (una línia per a més tard del que ha durat la fase no és cap error: una persona vola més a poc a poc, i n'hi ha
        // que són pistes per a qui s'encalla)
        const lasted = Math.max(0, ...times(p).filter(([f]) => f === id).map(([, s]) => s));
        if (!said && (d.at ?? 0) > lasted) continue;
        if (!said) out.push(`the radio line «${line}» (phase «${id}», at ${d.at} s) was never heard: the phase ended before`);
        // (si una patrulla ha donat l'alarma, la ràdio de l'alarma passa davant de tot: no és culpa de la missió)
        else if (said[2] !== id && !p.radio.some(([l]) => /-alarm/.test(l))) out.push(`the radio line «${line}» (phase «${id}», at ${d.at} s) was heard late, in phase «${said[2]}»: too many lines queued, or the phase is too short`);
      }
    }
  }
  return out;
}
