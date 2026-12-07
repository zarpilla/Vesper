/**
 * Les converses de l'hangar: quan passa alguna cosa (arribes per primer cop, tornes d'una missió, la Kessel t'ha pres
 * la nau, la Vet t'ha reparat la nau), la ràdio de l'estació diu unes línies a la franja de baix de l'hangar, i de
 * vegades et dona a triar. No cal anar a buscar ningú.
 *
 * Les dades són a game/converses.json:
 *   - `converses`: quan surt cada una (`quan`, `on`) i per quin node comença. Surten un cop (es guarda a la partida),
 *     si no són `repeteix`. Si en toquen diverses, van una darrere l'altra, en l'ordre del fitxer.
 *   - `nodes`: el graf. Un node diu unes línies ([qui, text]; qui null és la narradora), pot fixar valors a l'estat
 *     (`fixa`), i acaba amb unes `opcions`, anant a un altre node (`va`) o tancant. Una opció pot demanar una cosa al
 *     joc (`fa`), anar a un node (`va`), tancar (`fi`), o, sense res, tornar a les opcions del mateix node.
 */
import dades from '../../game/converses.json';

export type Valor = string | boolean;
export type Estat = Record<string, Valor>;
export type Linia = [string | null, string];

export interface Opcio {
  text: string;
  /** Només si aquesta clau de l'estat és certa (o, amb `!` davant, si no ho és). */
  si?: string;
  linies?: Linia[];
  fixa?: Estat;
  /** Una cosa que fa el joc (p. ex. `pedac`). */
  fa?: string;
  va?: string;
  fi?: boolean;
}

export interface Node {
  linies?: Linia[];
  fixa?: Estat;
  opcions?: Opcio[];
  va?: string;
}

export interface Quan {
  nova?: boolean;
  feta?: string;
  capturada?: boolean;
  modul?: boolean;
  pedac?: boolean;
}

export interface Conversa {
  id: string;
  /** Només en aquesta estació. */
  on?: string;
  quan?: Quan;
  /** No t'enlaires fins que s'acaba. */
  obliga?: boolean;
  repeteix?: boolean;
  node: string;
}

const D = dades as unknown as { converses: Conversa[]; nodes: Record<string, Node> };
export const CONVERSES = D.converses;
export const NODES = D.nodes;

/** El que passa ara (per triar quines converses toquen). */
export interface Situacio {
  estacio: string;
  nova: boolean;
  fetes: string[];
  capturada: boolean;
  modul: boolean;
  pedac: boolean;
  /** Les que ja han sortit. */
  vistes: string[];
}

export function toquen(s: Situacio): Conversa[] {
  return CONVERSES.filter((c) => {
    if (!c.repeteix && s.vistes.includes(c.id)) return false;
    if (c.on && c.on !== s.estacio) return false;
    const q = c.quan ?? {};
    if (q.nova && !s.nova) return false;
    if (q.feta && !s.fetes.includes(q.feta)) return false;
    if (q.capturada && !s.capturada) return false;
    if (q.modul && !s.modul) return false;
    if (q.pedac && !s.pedac) return false;
    return true;
  });
}

export interface Qui {
  nom: string;
  color: string;
}

export interface ConversaHost {
  estat: Estat;
  qui: Record<string, Qui>;
  desa(): void;
  /** Omple els {valors} d'un text (null si en falta algun). */
  fill(s: string): string | null;
  /** Una opció demana una cosa al joc. */
  fa(accio: string): void;
  /** Una conversa s'ha acabat (es marca com a vista). */
  vista(c: Conversa): void;
  /** Ja no en queda cap. */
  fi(): void;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** La franja de ràdio de l'hangar (#hgradio): diu les converses que toquen, una darrere l'altra. */
export class Converses {
  private cua: Conversa[] = [];
  private ara: Conversa | null = null;
  private pending: Linia[] = [];
  private after: (() => void) | null = null;
  private triant: string | null = null;
  /** Valors de més per als textos ({nau}). */
  vars: Record<string, string> = {};

  constructor(private readonly host: ConversaHost) {
    $('hgradio').addEventListener('click', () => this.advance());
    addEventListener('keydown', (e) => {
      if (!this.actiu || $('hangar').classList.contains('hidden')) return;
      if ((e.key === ' ' || e.key === 'Enter') && !this.triant) {
        e.preventDefault();
        this.advance();
      }
      const k = Number(e.key);
      if (this.triant && k >= 1) {
        const bs = $('hgrops').querySelectorAll('button');
        (bs[k - 1] as HTMLButtonElement | undefined)?.click();
      }
    });
  }

  /** Hi ha una conversa en marxa. */
  get actiu() {
    return !!this.ara;
  }

  /** Hi ha una conversa en marxa que no et deixa enlairar. */
  get obliga() {
    return !!(this.ara?.obliga || this.cua.some((c) => c.obliga));
  }

  comença(cs: Conversa[]) {
    this.cua = [...cs];
    this.seguent();
  }

  /** Para i amaga (en tancar l'hangar). */
  para() {
    this.cua = [];
    this.ara = null;
    this.pending = [];
    this.after = null;
    this.triant = null;
    $('hgradio').classList.add('hidden');
  }

  private seguent() {
    const c = this.cua.shift();
    this.ara = c ?? null;
    if (!c) {
      $('hgradio').classList.add('hidden');
      this.host.fi();
      return;
    }
    $('hgradio').classList.remove('hidden');
    this.play(c.node);
  }

  private acaba() {
    if (this.ara) this.host.vista(this.ara);
    this.seguent();
  }

  private text(s: string): string {
    const v = s.replace(/\{(\w+)\}/g, (m, k: string) => this.vars[k] ?? m);
    return this.host.fill(v) ?? v.replace(/\{\w+\}/g, '');
  }

  private fixa(f?: Estat) {
    if (!f) return;
    Object.assign(this.host.estat, f);
    this.host.desa();
  }

  /** Diu un node (també ho fan les proves). */
  play(id: string) {
    const n = NODES[id];
    if (!n) {
      console.warn(`Converses: no hi ha el node «${id}»`);
      return this.acaba();
    }
    this.fixa(n.fixa);
    this.say(n.linies ?? [], () => {
      if (n.opcions) this.tria(id);
      else if (n.va) this.play(n.va);
      else this.acaba();
    });
  }

  private say(ls: Linia[], then: () => void) {
    this.pending = [...ls];
    this.after = then;
    this.triant = null;
    $('hgrops').replaceChildren();
    this.advance();
  }

  /** La línia següent (clic a la franja, espai o retorn). */
  advance() {
    if (this.triant || !this.ara) return;
    const l = this.pending.shift();
    if (!l) {
      const a = this.after;
      this.after = null;
      a?.();
      return;
    }
    const [who, text] = l;
    const q = who ? this.host.qui[who] : undefined;
    const p = $('hgrtext');
    p.replaceChildren();
    if (q) {
      const b = document.createElement('b');
      b.textContent = `${q.nom}: `;
      b.style.color = q.color;
      p.append(b);
    }
    const s = document.createElement('span');
    s.textContent = this.text(text);
    if (!who) s.className = 'narra';
    p.append(s);
    $('hgradio').classList.add('mes');
  }

  private tria(nodeId: string) {
    const n = NODES[nodeId]!;
    this.triant = nodeId;
    $('hgradio').classList.remove('mes');
    const box = $('hgrops');
    box.replaceChildren();
    let k = 0;
    (n.opcions ?? []).forEach((o, i) => {
      if (o.si && (o.si.startsWith('!') ? this.host.estat[o.si.slice(1)] : !this.host.estat[o.si])) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hgbtn';
      b.innerHTML = `<kbd>${++k}</kbd> `;
      b.append(document.createTextNode(this.text(o.text)));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pick(nodeId, i);
      });
      box.append(b);
    });
  }

  /** Tria una opció (també ho fan les proves). */
  pick(nodeId: string, i: number) {
    const o = NODES[nodeId]?.opcions?.[i];
    if (!o || this.triant !== nodeId) return;
    this.triant = null;
    $('hgrops').replaceChildren();
    this.fixa(o.fixa);
    if (o.fa) this.host.fa(o.fa);
    this.say(o.linies ?? [], () => {
      if (o.va) this.play(o.va);
      else if (o.fi) this.acaba();
      else this.tria(nodeId);
    });
  }

  /** Per a les proves: on és la conversa. */
  get on() {
    return { conversa: this.ara?.id ?? null, triant: this.triant, pending: this.pending.length, opcions: [...$('hgrops').querySelectorAll('button')].map((b) => b.textContent) };
  }
}
