/**
 * Els esborranys del dissenyador de missions (game/drafts/<id>.json, vegeu scripts/dissenya.ts): la missió i els seus
 * textos, en un sol fitxer. Només en desenvolupament (`npm run dev`), i només amb `?mission=<id>`: no surten al tauler
 * ni van al build (la glob és dins d'un `import.meta.env.DEV`, i el build la treu sencera).
 */
import type { Mission } from './mission';
import { withText } from './partida';
import { addTexts, LANG, DEFAULT_LANG } from './text';

interface Draft {
  mission: Mission;
  text: Record<string, unknown>;
}

/**
 * Les proves obertes: esborranys que sí que van al build, per ensenyar-los amb l'adreça (`?mission=<id>`) i prou. Al joc no
 * hi surten enlloc. Ara, la de l'estació-ciutat en caixes grises (ciutat.ts).
 */
const OPEN = import.meta.glob('../../game/drafts/ciutat.json', { eager: true, import: 'default' }) as Record<string, Draft>;

/** Els esborranys, per id (al build, només les proves obertes). */
const FILES: Record<string, Draft> = import.meta.env.DEV
  ? Object.fromEntries(Object.entries(import.meta.glob('../../game/drafts/*.json', { eager: true, import: 'default' })).map(([p, d]) => [p.replace(/^.*\/|\.json$/g, ''), d as Draft]))
  : Object.fromEntries(Object.entries(OPEN).map(([p, d]) => [p.replace(/^.*\/|\.json$/g, ''), d]));

/** Aplana els textos d'una missió sota `missions.<id>.` (com els de game/text). */
function flat(prefix: string, v: unknown, out: Record<string, string>) {
  if (typeof v === 'string') out[prefix] = v;
  else if (Array.isArray(v)) v.forEach((x, i) => flat(`${prefix}.${i}`, x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flat(`${prefix}.${k}`, x, out);
  return out;
}

/** L'esborrany amb aquest id, a punt per jugar (amb els textos ja posats), o null. */
export function draft(id: string | null): Mission | null {
  const d = id ? FILES[id] : undefined;
  if (!d) return null;
  addTexts(flat(`missions.${id}`, d.text[LANG] ?? d.text[DEFAULT_LANG], {}));
  return withText(structuredClone(d.mission));
}
