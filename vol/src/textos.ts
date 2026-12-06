/** Els textos del joc (game/textos/ca.json): els de pantalla, la ràdio i qui parla. */
import textosJson from '../../game/textos/ca.json';

export interface Textos {
  textos: Record<string, string>;
  radio: Record<string, { qui: string; text: string }>;
  qui: Record<string, { nom: string; color: string }>;
}
export const TX = textosJson as Textos;
export const t = (k: string) => TX.textos[k] ?? k;
