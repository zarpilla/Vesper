/**
 * Proposa la dificultat (`Mission.difficulty`, 1–5) de les missions del joc (game/missions): un model les llegeix totes
 * alhora (perquè l'escala sigui la mateixa per a totes), amb la partida del pilot automàtic de cada una
 * (proves/dificultat/partides*.txt, de proves/dissenyador/juga-lot.sh amb PARTIDES=../dificultat).
 *
 *   npm run dificultat              proposa: proves/dificultat/proposta.json, i la taula per pantalla
 *   npm run dificultat -- --aplica  escriu la proposta a game/missions/*.json (la que hi ha, sense tornar a preguntar)
 *
 * El model, com el del dissenyador (vegeu scripts/llm.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ask } from './llm';
import { GAME, jsons } from './mon.mjs';
import { textTable } from './regles-missio';

const OUT = path.join(GAME, '../proves/dificultat');
const FILE = path.join(OUT, 'proposta.json');

const Proposal = z.object({ missions: z.array(z.object({ id: z.string(), difficulty: z.number().int().min(1).max(5), motiu: z.string() })) });

/** Escriu `difficulty` a cada missió, just després de `minutes` (o de `length`, o abans de `phases`), sense refer el JSON. */
function apply() {
  const p = JSON.parse(fs.readFileSync(FILE, 'utf8')) as z.infer<typeof Proposal>;
  for (const { id, difficulty } of p.missions) {
    const f = path.join(GAME, 'missions', `${id}.json`);
    let s = fs.readFileSync(f, 'utf8');
    if (/"difficulty":\s*\d/.test(s)) s = s.replace(/"difficulty":\s*\d/, `"difficulty": ${difficulty}`);
    else {
      const m = /\n(\s*)"(?:minutes|length)": [^\n]*\n/.exec(s) ?? /\n(\s*)"phases":/.exec(s);
      if (!m) throw new Error(`${id}: no sé on posar-hi la dificultat`);
      const at = m[0].includes('"phases"') ? m.index + 1 : m.index + m[0].length;
      s = `${s.slice(0, at)}${m[1]}"difficulty": ${difficulty},\n${s.slice(at)}`;
    }
    JSON.parse(s);
    fs.writeFileSync(f, s);
  }
  console.log(`Escrita a ${p.missions.length} missions.`);
}

async function propose() {
  const ca = textTable('ca');
  const plays = new Map<string, unknown>();
  for (const f of fs.readdirSync(OUT).filter((x) => /^partides(-\d+)?\.txt$/.test(x)))
    for (const l of fs.readFileSync(path.join(OUT, f), 'utf8').split('\n')) {
      const i = l.indexOf(' ');
      if (i < 0) continue;
      try {
        const d = JSON.parse(JSON.parse(l.slice(i + 1)));
        plays.set(l.slice(0, i), { acabada: d.completed, segons: d.t, bucMinim: d.minHull, morts: d.morts, ajudes: d.ajudes?.length ?? 0, fases: d.log?.map((x: unknown[]) => `${x[0]}@${x[1]}s`), onEsQueda: d.completed ? null : d.obj });
      } catch {
        plays.set(l.slice(0, i), { error: true });
      }
    }
  const missions = (jsons('missions') as [string, any][]).map(([id, m]) => {
    const text = Object.fromEntries([...ca].filter(([k]) => k.startsWith(`missions.${id}.`) && /\.(title|summary|objectives\.[^.]+)$/.test(k)).map(([k, v]) => [k.slice(`missions.${id}.`.length), v]));
    return `### ${id} (${m.type ?? 'story'} ${m.number || ''}, ${m.length ?? '?'}, ${m.minutes ? `${m.minutes[0]}–${m.minutes[1]} min` : '?'})\ntextos: ${JSON.stringify(text)}\npartida del pilot automàtic: ${JSON.stringify(plays.get(id) ?? 'no jugada')}\nJSON: ${JSON.stringify(m)}`;
  });
  const system = `Ets l'editora de Vesper, un joc d'espai en 3D de Mala Herba Soft. Has de posar a cada missió una dificultat d'1 a 5, que
sortirà a la fitxa del tauler perquè la jugadora sàpiga què l'espera. L'escala és la mateixa per a totes les missions,
històries i encàrrecs:
1 un passeig: volar, passar anells, aterrar, sense perill ni rellotge;
2 fàcil: una feina senzilla (remolcar, mesurar, acoblar-se) amb poc perill;
3 cal atenció: guardes que et poden veure, un temps límit just, remolcar amb perill, o diverses feines seguides;
4 difícil: amagar-se de patrulles una bona estona, combats amb armes, perills combinats, o una nau difícil;
5 per a qui en vol més: les més exigents del joc, llargues i amb perills seguits.
Fes-les servir totes, i compara-les entre elles: que dues missions semblants tinguin la mateixa.
Tens el JSON (fases, onades de guardes amb la seva actitud, temps límit, nau), els textos en català i la partida del
pilot automàtic (acabada o no, segons, buc mínim 0–1, morts, «ajudes» = cops que s'ha encallat). El pilot és maldestre
amagant-se de les guardes: que no n'acabi una no vol dir que sigui impossible, però les morts i el buc baix són un bon
senyal de dificultat.
Respon NOMÉS amb un objecte JSON:
{"missions":[{"id":"…","difficulty":n,"motiu":"una frase curta en català: per què"}]} amb totes les missions.`;
  const a = await ask(system, missions.join('\n\n'));
  const p = Proposal.parse(JSON.parse(a.text.slice(a.text.indexOf('{'), a.text.lastIndexOf('}') + 1)));
  const ids = new Set(missions.map((m) => /^### (\S+)/.exec(m)![1]));
  const missing = [...ids].filter((id) => !p.missions.some((x) => x.id === id));
  if (missing.length) throw new Error(`n'hi falten: ${missing.join(', ')}`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(p, null, 2) + '\n');
  for (const x of p.missions.sort((a, b) => a.difficulty - b.difficulty)) {
    const play = plays.get(x.id) as any;
    console.log(`${'●'.repeat(x.difficulty)}${'○'.repeat(5 - x.difficulty)}  ${x.id.padEnd(16)} ${(ca.get(`missions.${x.id}.title`) ?? '').padEnd(28)} ${play?.acabada ? 'bot: feta' : 'bot: no  '}  ${x.motiu}`);
  }
}

if (process.argv.includes('--aplica')) apply();
else await propose();
