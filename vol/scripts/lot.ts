/**
 * Una tanda d'encàrrecs del dissenyador (scripts/dissenya.ts), uns quants alhora. Escriu els esborranys a game/drafts
 * i el resum a proves/dissenyador/lot.json (per jugar-los amb proves/dissenyador/juga-lot.sh i valorar-los amb
 * scripts/valora.ts).
 *
 *   npm run lot                 les peticions d'aquí sota
 *   npm run lot -- 3            només les 3 primeres
 *   LOT_PARALLEL=2 npm run lot  dues alhora (per defecte, 3)
 */
import fs from 'node:fs';
import path from 'node:path';
import { design, type DesignResult } from './dissenya';
import { GAME } from './mon.mjs';

/** [estació, nau (o res), petició (o res: «sorprèn-me»)] */
const BRIEFS: [string, string | null, string][] = [
  ['beacon', 'seed', ''],
  ['beacon', 'swift', 'un relleu: has d’agafar una cosa en marxa d’una nau que no pot parar'],
  ['beacon', 'owl', 'fotografiar sense ser vista; com més a prop, millor la foto'],
  ['beacon', 'cormorant', 'pescar: recollir peces que la Draga s’endú abans que hi arribin'],
  ['beacon', null, 'una tempesta, i algú que s’hi ha perdut'],
  ['beacon', 'swift', ''],
  ['beacon', null, 'una decisió a mig camí que canvia com acaba'],
  ['beacon', 'cormorant', 'la mànega de la Cantimplora, però la Cantimplora no para quieta'],
  ['beacon', null, ''],
  ['rovell', 'mule', 'un trasllat on la Kessel vigila el camí de sempre i n’has de trobar un altre'],
  ['rovell', 'stork', 'curar algú que no vol ser curat'],
  ['rovell', 'beetle', 'obrir pas a un comboi de la Confraria'],
  ['rovell', 'beetle', ''],
  ['rovell', 'stork', 'una evacuació: les naus de la mina han de sortir abans que arribi una patrulla'],
  ['rovell', 'mule', ''],
  ['rovell', null, 'una mesura que s’ha de fer en tres llocs, però cada lloc et delata una mica més'],
  ['rovell', null, 'una broma de la Bru que acaba sent una feina de debò'],
  ['rovell', null, ''],
  ['moll7', 'gull', 'el primer vol d’un pilot nou que segueixes per ràdio'],
  ['moll7', 'wasp', 'deixar sense motors un control de la Kessel perquè passi una nau, sense fer mal a ningú'],
  ['moll7', 'tortoise', 'una entrega d’aigua enorme i lenta, amb pressa'],
  ['moll7', 'gull', ''],
  ['moll7', null, 'una nau avariada que s’ha de remolcar a casa mentre les guardes la busquen'],
  ['moll7', null, 'seguir una nau de la Kessel de lluny per saber on va'],
  ['moll7', 'wasp', ''],
  ['moll7', null, ''],
];

const only = Number(process.argv[2]) || BRIEFS.length;
const parallel = Number(process.env.LOT_PARALLEL) || 3;
const out = path.join(GAME, '../proves/dissenyador');
fs.mkdirSync(out, { recursive: true });
const results: (DesignResult & { brief: (typeof BRIEFS)[number]; error?: string; ms: number })[] = [];

const queue = BRIEFS.slice(0, only).map((b, i) => [i, b] as const);
async function worker() {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [i, [station, ship, request]] = next;
    const t0 = Date.now();
    const tag = `[${i + 1}/${only}] ${station}${ship ? `/${ship}` : ''}`;
    console.log(`${tag}: ${request || '(sorprèn-me)'}`);
    try {
      const r = await design(request, { station, ship: ship ?? undefined, log: (s) => console.log(`${tag}${s}`) });
      results.push({ ...r, brief: [station, ship, request], ms: Date.now() - t0 });
      console.log(`${tag} → ${r.ok ? 'fet' : 'NO PASSA'}: ${r.id} (${r.tries} intents)`);
    } catch (err) {
      results.push({ id: '', file: '', ok: false, problems: [], tries: 0, cost: 0, brief: [station, ship, request], error: String(err), ms: Date.now() - t0 });
      console.log(`${tag} → ERROR: ${err}`);
    }
    fs.writeFileSync(path.join(out, 'lot.json'), JSON.stringify(results, null, 2) + '\n');
  }
}
await Promise.all(Array.from({ length: parallel }, worker));
const ok = results.filter((r) => r.ok);
console.log(`\n${ok.length} de ${results.length} passen el validador: ${ok.map((r) => r.id).join(' ')}`);
