/**
 * Valora els esborranys del dissenyador (game/drafts): un altre model, que no ha vist com s'han fet, els llegeix (la
 * missió, els textos i la partida del pilot automàtic, de proves/dissenyador/partides*.txt) i en puntua l'originalitat,
 * la dificultat, la jugabilitat, els textos i l'encaix amb el món, amb un veredicte i els retocs que caldrien.
 *
 *   npm run valora                tots els esborranys
 *   npm run valora -- lens tank   només aquests
 *
 * Escriu proves/dissenyador/valoracions.json i, a sota, un resum per pantalla. El model, com el del dissenyador (vegeu
 * scripts/llm.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { ask } from './llm';
import { GAME, jsons } from './mon.mjs';
import { textTable } from './regles-missio';

const OUT = path.join(GAME, '../proves/dissenyador');
const ca = textTable('ca');

export const Review = z.object({
  originalitat: z.number().int().min(1).max(5),
  dificultat: z.number().int().min(1).max(5),
  dificultatAdequada: z.boolean(),
  jugabilitat: z.number().int().min(1).max(5),
  textos: z.number().int().min(1).max(5),
  encaix: z.number().int().min(1).max(5),
  veredicte: z.enum(['al-joc', 'retocar', 'descartar']),
  resum: z.string(),
  puntsForts: z.array(z.string()),
  problemes: z.array(z.string()),
  retocs: z.array(z.string()),
  semblaA: z.array(z.string()),
});
export type Review = z.infer<typeof Review>;

const SYSTEM = `Ets l'editora de missions de Vesper, un joc d'espai en 3D (Three.js) de Mala Herba Soft, en català i anglès.
Valores encàrrecs (feines curtes del tauler d'una estació) que ha proposat un dissenyador automàtic. No els has fet tu
i no t'has de casar amb ells: digues el que veuries si fossis qui decideix si entren al joc.

El món: el sistema de Vesper. Kessel S.A. ha comprat els drets de l'aire i la seva Draga xucla l'aire de les llunes; la
Confraria dels Fars manté els fars encesos i mou aigua i aire. La jugadora és una pilot nova de la Confraria; l'Iri i
la Vet volen amb ella. Normes del món: no disparem mai primer (les guardes disparen si et veuen; amagar-se darrere de
roques funciona); les missions amb armes només destrueixen màquines de la Kessel; a la Cantimplora només s'hi entra per
la mànega; la Tortuga no cap a les plataformes. Els encàrrecs paguen com a molt un mèrit.

Què pot fer la jugadora: volar (turbo, creuer), passar anells, aterrar a plataformes, quedar-se uns segons en un lloc
(mesurar), prémer E (feines), remolcar amb cable, recollir peces, escanejar (el senyal puja o baixa), acoblar-se a una
mànega, amagar-se de patrulles, escortar naus que fan una ruta, decisions en vol (dues o tres opcions), i amb naus
concretes: fibló (apaga motors), canons, curar, passar escletxes, sigil.

Tens la missió (JSON del motor), els textos en català, i el que ha passat quan l'ha jugat el pilot automàtic: si l'ha
acabada, el temps, les fases amb el segon en què hi ha entrat, el buc mínim (0–1), les morts, i les «ajudes» (cops que
s'ha encallat més de 4 s i s'ha hagut de recol·locar: sovint vol dir un lloc mal triat o un pas massa estret). El pilot
acaba gairebé totes les missions que ja hi ha al joc: si aquesta no l'acaba, mira bé si es pot acabar. Els temps i les morts són
orientatius: vola molt de dret, i una persona triga més.

Puntua de 1 a 5:
- originalitat: respecte de les missions que ja hi ha al joc i de les altres de la tanda (a «semblaA», les que s'hi
  assemblen massa, per id).
- dificultat: 1 trivial, 3 justa, 5 molt difícil. «dificultatAdequada»: si és la que toca per a un encàrrec curt.
- jugabilitat: si s'entén què s'ha de fer, si el que es fa és divertit i variat, si és justa, si el motor la pot
  fer bé (fases que s'encadenen, destins clars, temps raonables), i el que diu la partida del pilot.
- textos: la veu, la claredat dels objectius, el català (natural, sense calcs), la ràdio.
- encaix: si respecta les normes del món i el to (amable, de gent que treballa; la Kessel no són monstres).
Veredicte: «al-joc» (tal com és o amb retocs mínims), «retocar» (la idea val, però cal canviar coses concretes),
«descartar». A «retocs», canvis concrets (de dades o de text). Tot en català.

Respon NOMÉS amb un objecte JSON, sense res més:
{"originalitat":n,"dificultat":n,"dificultatAdequada":bool,"jugabilitat":n,"textos":n,"encaix":n,"veredicte":"…","resum":"dues frases","puntsForts":["…"],"problemes":["…"],"retocs":["…"],"semblaA":["id"]}`;

/** Les partides del pilot automàtic (la sortida de proves/juga.sh: «id "json"» per línia). */
function plays(): Map<string, unknown> {
  const out = new Map<string, unknown>();
  const files = fs.readdirSync(OUT).filter((f) => /^partides(-\d+)?\.txt$/.test(f));
  for (const l of files.flatMap((f) => fs.readFileSync(path.join(OUT, f), 'utf8').split('\n'))) {
    const i = l.indexOf(' ');
    if (i < 0) continue;
    try {
      out.set(l.slice(0, i), JSON.parse(JSON.parse(l.slice(i + 1))));
    } catch {
      out.set(l.slice(0, i), { error: l.slice(i + 1, i + 200) });
    }
  }
  return out;
}

const only = process.argv.slice(2);
const drafts = (jsons('drafts') as [string, any][]).filter(([id, d]) => d.valid !== false && (!only.length || only.includes(id)));
const played = plays();
const existing = ([...jsons('missions'), ...jsons('daily')] as [string, any][]).map(([id, m]) => `- ${id} (${m.type ?? 'story'}${m.station ? `, ${m.station}` : ''}): ${ca.get(`missions.${id}.title`)} — ${ca.get(`missions.${id}.tagline`) ?? ''} ${ca.get(`missions.${id}.summary`)?.slice(0, 160) ?? ''}`);
const batch = (jsons('drafts') as [string, any][]).map(([id, d]) => `- ${id} (${d.mission?.station}): ${d.text?.ca?.title} — ${d.text?.ca?.summary?.slice(0, 160) ?? ''}`);
const system = `${SYSTEM}\n\nMissions que ja hi ha al joc:\n${existing.join('\n')}\n\nLes de la tanda:\n${batch.join('\n')}`;

const file = path.join(OUT, 'valoracions.json');
const reviews: Record<string, Review & { partida?: unknown }> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const parallel = Number(process.env.LOT_PARALLEL) || 3;
const queue = [...drafts];
async function worker() {
  for (let d = queue.shift(); d; d = queue.shift()) {
    const [id, draft] = d;
    const play = played.get(id) ?? 'no s’ha jugat';
    const prompt = `Missió «${id}» (estació ${draft.mission.station}). Nota del dissenyador: ${draft.notes ?? '—'}\n\nJSON:\n${JSON.stringify(draft.mission)}\n\nTextos (ca):\n${JSON.stringify(draft.text.ca)}\n\nPartida del pilot automàtic:\n${JSON.stringify(play)}`;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const a = await ask(system, prompt);
        const r = Review.parse(JSON.parse(a.text.slice(a.text.indexOf('{'), a.text.lastIndexOf('}') + 1)));
        reviews[id] = { ...r, partida: play };
        console.log(`${id}: ${r.veredicte} (orig ${r.originalitat}, dif ${r.dificultat}${r.dificultatAdequada ? '' : '!'}, jug ${r.jugabilitat}, text ${r.textos}, encaix ${r.encaix})`);
        fs.writeFileSync(file, JSON.stringify(reviews, null, 2) + '\n');
        break;
      } catch (err) {
        console.log(`${id}: intent ${attempt} fallit: ${String(err).slice(0, 200)}`);
      }
    }
  }
}
await Promise.all(Array.from({ length: parallel }, worker));
const all = Object.entries(reviews);
const count = (v: string) => all.filter(([, r]) => r.veredicte === v).length;
console.log(`\n${all.length} valorades: ${count('al-joc')} al joc, ${count('retocar')} per retocar, ${count('descartar')} per descartar.`);
