/**
 * Les converses de l'hangar: quan passa alguna cosa (arribes per primer cop, tornes d'una missió, la Kessel t'ha pres
 * la nau, la Vet t'ha reparat la nau), la ràdio de l'estació diu unes línies a la franja de baix de l'hangar, i de
 * vegades et dona a triar. No cal anar a buscar ningú.
 *
 * Les dades són a game/conversations.json, i els textos a game/text/<idioma>/conversations.json:
 *   - `conversations`: quan surt cada una (`when`, `at`) i per quin node comença. Surten un cop (es guarda a la
 *     partida), si no són `repeat`. Si en toquen diverses, van una darrere l'altra, en l'ordre del fitxer.
 *   - `nodes`: el graf. Un node diu unes línies (`lines`: qui parla a cada una; null és la narradora; el text és a
 *     `conversations.<node>.lines.<n>`), pot fixar valors a l'estat (`setState`), i acaba amb unes `options` (el text,
 *     a `conversations.<node>.options.<n>.text`), anant a un altre node (`goTo`) o tancant. Una opció pot demanar una
 *     cosa al joc (`does`), anar a un node (`goTo`), tancar (`end`), o, sense res, tornar a les opcions del mateix node.
 */
import dades from '../../game/conversations.json';
import { character, t } from './text';

export type Valor = string | boolean;
export type State = Record<string, Valor>;
/** Qui parla (null: la narradora) i la clau del text. */
export type Line = [string | null, string];

export interface ConvOption {
  text: string;
  /** Només si aquesta clau de l'estat és certa (o, amb `!` davant, si no ho és). */
  onlyIf?: string;
  lines?: Line[];
  setState?: State;
  /** Una cosa que fa el joc (p. ex. `patch`). */
  does?: string;
  goTo?: string;
  end?: boolean;
}

export interface Node {
  lines?: Line[];
  setState?: State;
  options?: ConvOption[];
  goTo?: string;
}

export interface When {
  new?: boolean;
  done?: string;
  captured?: boolean;
  module?: boolean;
  patch?: boolean;
  /** Una missió d'història d'aquesta estació no es pot fer perquè falta la llicència d'aquesta nau. */
  license?: string;
}

export interface Conversation {
  id: string;
  /** Només en aquesta estació. */
  at?: string;
  when?: When;
  /** No t'enlaires fins que s'acaba. */
  blocking?: boolean;
  repeat?: boolean;
  node: string;
  /**
   * Altres maneres de dir-la (per a les `repeat`): cada vegada, la següent de les que valen (`onlyIf`, com a les
   * opcions); el comptador és a l'estat (`conv.<id>`). Sense cap que valgui, `node`.
   */
  variants?: { node: string; onlyIf?: string }[];
}

type DataOption = Omit<ConvOption, 'text' | 'lines'> & { lines?: (string | null)[] };
type DataNode = Omit<Node, 'lines' | 'options'> & { lines?: (string | null)[]; options?: DataOption[] };
const D = dades as unknown as { conversations: Conversation[]; nodes: Record<string, DataNode> };
export const CONVERSATIONS = D.conversations;
/** Els nodes, amb la clau del text de cada línia i de cada opció. */
export const NODES: Record<string, Node> = Object.fromEntries(
  Object.entries(D.nodes).map(([id, n]) => {
    const k = `conversations.${id}`;
    const node: Node = {
      ...n,
      lines: n.lines?.map((who, i): Line => [who, `${k}.lines.${i}`]),
      options: n.options?.map((o, i) => ({ ...o, text: `${k}.options.${i}.text`, lines: o.lines?.map((who, j): Line => [who, `${k}.options.${i}.lines.${j}`]) })),
    };
    return [id, node];
  }),
);

/** El que passa ara (per triar quines converses toquen). */
export interface Situation {
  station: string;
  new: boolean;
  done: string[];
  captured: boolean;
  module: boolean;
  patch: boolean;
  /** Les naus de les quals falta la llicència per a una missió d'història d'aquí (`licenseBlocks`). */
  license: string[];
  /** Les que ja han sortit. */
  views: string[];
}

export function due(s: Situation): Conversation[] {
  return CONVERSATIONS.filter((c) => {
    if (!c.repeat && s.views.includes(c.id)) return false;
    if (c.at && c.at !== s.station) return false;
    const q = c.when ?? {};
    if (q.new && !s.new) return false;
    if (q.done && !s.done.includes(q.done)) return false;
    if (q.captured && !s.captured) return false;
    if (q.module && !s.module) return false;
    if (q.patch && !s.patch) return false;
    if (q.license && !s.license.includes(q.license)) return false;
    return true;
  });
}

export interface ConversationHost {
  state: State;
  save(): void;
  /** Omple els {valors} d'un text (null si en falta algun). */
  fill(s: string): string | null;
  /** Una opció demana una cosa al joc. */
  does(action: string): void;
  /** Una conversa s'ha acabat (es marca com a vista). */
  view(c: Conversation): void;
  /** Ja no en queda cap. */
  end(): void;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** La franja de ràdio de l'hangar (#hgradio): diu les converses que toquen, una darrere l'altra. */
export class Conversations {
  private tail: Conversation[] = [];
  private currentConv: Conversation | null = null;
  private pending: Line[] = [];
  private after: (() => void) | null = null;
  private choosing: string | null = null;
  /** La línia que s'està escrivint (lletra a lletra, com si parlés: encara no hi ha veus). */
  private typing: { shown: HTMLElement; rest: HTMLElement; text: string; at: number; timer: number } | null = null;
  private arrivingTimer = 0;
  /** Valors de més per als textos ({nau}). */
  vars: Record<string, string> = {};

  constructor(private readonly host: ConversationHost) {
    $('hgradio').addEventListener('click', () => this.tap());
    addEventListener('keydown', (e) => {
      if (!this.active || $('hangar').classList.contains('hidden')) return;
      if ((e.key === ' ' || e.key === 'Enter') && !this.choosing) {
        e.preventDefault();
        this.tap();
      }
      const k = Number(e.key);
      if (this.choosing && k >= 1) {
        const bs = $('hgrops').querySelectorAll('button');
        (bs[k - 1] as HTMLButtonElement | undefined)?.click();
      }
    });
  }

  /** Hi ha una conversa en marxa. */
  get active() {
    return !!this.currentConv;
  }

  /** Hi ha una conversa en marxa que no et deixa enlairar. */
  get blocking() {
    return !!(this.currentConv?.blocking || this.tail.some((c) => c.blocking));
  }

  begin(cs: Conversation[]) {
    this.tail = [...cs];
    this.next();
  }

  /** Para i amaga (en tancar l'hangar). */
  stop() {
    this.tail = [];
    this.currentConv = null;
    this.pending = [];
    this.after = null;
    this.choosing = null;
    this.endTyping();
    $('hgradio').classList.add('hidden');
  }

  /** Clic o tecla: si encara parla, acaba la línia; si no, la següent. */
  private tap() {
    if (this.typing) this.endTyping();
    else this.advance();
  }

  /** Acaba d'escriure la línia de cop (i ja es pot passar a la següent). */
  private endTyping() {
    const w = this.typing;
    if (!w) return;
    clearInterval(w.timer);
    this.typing = null;
    w.shown.textContent = w.text;
    w.rest.textContent = '';
    const r = $('hgradio');
    r.classList.remove('speaking');
    if (!this.choosing) r.classList.add('more');
  }

  private next() {
    const c = this.tail.shift();
    this.currentConv = c ?? null;
    if (!c) {
      $('hgradio').classList.add('hidden');
      this.host.end();
      return;
    }
    $('hgradio').classList.remove('hidden');
    // (les persones de l'hangar, en persona: no és la ràdio)
    $('hgradio').classList.toggle('person', c.id.startsWith('obj:'));
    this.play(this.startNode(c));
  }

  private holds(onlyIf: string | undefined): boolean {
    if (!onlyIf) return true;
    return onlyIf.startsWith('!') ? !this.host.state[onlyIf.slice(1)] : !!this.host.state[onlyIf];
  }

  /** El node amb què comença una conversa: el de sempre, o la variant que toca (vegeu `Conversation.variants`). */
  private startNode(c: Conversation): string {
    const ok = c.variants?.filter((v) => this.holds(v.onlyIf)) ?? [];
    if (!ok.length) return c.node;
    const key = `conv.${c.id}`;
    const n = Number(this.host.state[key] ?? 0) || 0;
    this.host.state[key] = String(n + 1);
    this.host.save();
    return ok[n % ok.length]!.node;
  }

  private finish() {
    if (this.currentConv) this.host.view(this.currentConv);
    this.next();
  }

  private text(key: string): string {
    const v = t(key).replace(/\{(\w+)\}/g, (m, k: string) => this.vars[k] ?? m);
    return this.host.fill(v) ?? v.replace(/\{\w+\}/g, '');
  }

  private setState(f?: State) {
    if (!f) return;
    Object.assign(this.host.state, f);
    this.host.save();
  }

  /** Diu un node (també ho fan les proves). */
  play(id: string) {
    const n = NODES[id];
    if (!n) {
      console.warn(`Converses: no hi ha el node «${id}»`);
      return this.finish();
    }
    this.setState(n.setState);
    this.say(n.lines ?? [], () => {
      if (n.options) this.choice(id);
      else if (n.goTo) this.play(n.goTo);
      else this.finish();
    });
  }

  private say(ls: Line[], then: () => void) {
    this.pending = [...ls];
    this.after = then;
    this.choosing = null;
    $('hgrops').replaceChildren();
    this.advance();
  }

  /** La línia següent (clic a la franja, espai o retorn). */
  advance() {
    this.endTyping();
    if (this.choosing || !this.currentConv) return;
    const l = this.pending.shift();
    if (!l) {
      const a = this.after;
      this.after = null;
      a?.();
      return;
    }
    const [who, text] = l;
    const q = who ? character(who) : undefined;
    const p = $('hgrtext');
    p.replaceChildren();
    if (q) {
      const b = document.createElement('b');
      b.textContent = `${q.name}: `;
      b.style.color = q.color;
      p.append(b);
    }
    const s = document.createElement('span');
    if (!who) s.className = 'narrator';
    const full = this.text(text);
    // La part encara no dita hi és, però transparent: la franja no canvia d'alçada mentre parla.
    const shown = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'unsaid';
    s.append(shown, rest);
    p.append(s);
    const r = $('hgradio');
    r.style.setProperty('--who', q?.color ?? '#b9aeff');
    r.classList.remove('more', 'line');
    void r.offsetWidth;
    r.classList.add('line');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.textContent = full;
      r.classList.add('more');
      return;
    }
    r.classList.add('speaking');
    shown.textContent = '';
    rest.textContent = full;
    const w = { shown, rest, text: full, at: 0, timer: 0 };
    // Pel rellotge, no pels tocs: si el joc va carregat, la línia no s'eternitza.
    const t0 = performance.now();
    w.timer = window.setInterval(() => {
      w.at = Math.min(full.length, Math.floor(((performance.now() - t0) / 1000) * 55));
      shown.textContent = full.slice(0, w.at);
      rest.textContent = full.slice(w.at);
      if (w.at >= full.length) this.endTyping();
    }, 30);
    this.typing = w;
  }

  private choice(nodeId: string) {
    const n = NODES[nodeId]!;
    this.choosing = nodeId;
    $('hgradio').classList.remove('more');
    const box = $('hgrops');
    box.replaceChildren();
    // Les opcions surten on es clicava per continuar: durant un moment no es poden clicar, perquè el clic que anava a
    // passar la línia no en triï una sense haver-la llegit (amb el teclat i el comandament, sí).
    box.classList.add('arriving');
    clearTimeout(this.arrivingTimer);
    this.arrivingTimer = window.setTimeout(() => box.classList.remove('arriving'), 600);
    let k = 0;
    (n.options ?? []).forEach((o, i) => {
      if (!this.holds(o.onlyIf)) return;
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
    const o = NODES[nodeId]?.options?.[i];
    if (!o || this.choosing !== nodeId) return;
    this.choosing = null;
    $('hgrops').replaceChildren();
    this.setState(o.setState);
    if (o.does) this.host.does(o.does);
    this.say(o.lines ?? [], () => {
      if (o.goTo) this.play(o.goTo);
      else if (o.end) this.finish();
      else this.choice(nodeId);
    });
  }

  /** Per a les proves: on és la conversa. */
  get at() {
    return { conversation: this.currentConv?.id ?? null, choosing: this.choosing, pending: this.pending.length, options: [...$('hgrops').querySelectorAll('button')].map((b) => b.textContent) };
  }
}
