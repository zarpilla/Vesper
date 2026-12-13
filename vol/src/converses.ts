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
 *   - Un node amb `input` no ensenya les opcions: demana un text (l'indicatiu), ja omplert amb una proposta a l'atzar.
 *     Si el text és el d'una opció (el seu `setState`, dit com a states.json), és com triar-la; si no, es guarda tal
 *     qual i es va a `input.other` (sense, la conversa s'acaba).
 */
import dades from '../../game/conversations.json';
import { character, has, t } from './text';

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
  /** Demana un text per a aquesta clau de l'estat (vegeu a dalt). */
  input?: { state: string; other?: string; max?: number };
}

export interface When {
  new?: boolean;
  done?: string;
  captured?: boolean;
  module?: boolean;
  patch?: boolean;
  /** Una missió d'història d'aquesta estació no es pot fer perquè falta la llicència d'aquesta nau. */
  license?: string;
  /** Aquesta missió encara no s'ha fet. */
  before?: string;
  /** Una decisió de la història: només si l'estat val això (`{ convoy: 'seeds' }`). */
  state?: State;
  /** Ja tens una nau d'aquesta classe (p. ex. el Rorqual, quan s'acaba de construir). */
  owns?: string;
  /** L'última missió s'ha fet amb aquesta classe de nau, i no era una missió que la demanés (te la vas quedar). */
  flew?: string;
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
  /** La classe de nau de l'última missió, si la missió no la demanava (vegeu `When.flew`). */
  flew: string | null;
  /** Les classes de les naus que tens. */
  owns: string[];
  /** L'estat de la història (les decisions). */
  state: State;
  /** Les que ja han sortit. */
  views: string[];
}

export function due(s: Situation): Conversation[] {
  // (la del pedaç, l'última: primer el que ha passat, com l'epíleg o la captura, tasca 1104)
  const last = (c: Conversation) => (c.when?.patch ? 1 : 0);
  return CONVERSATIONS.filter((c) => {
    if (!c.repeat && s.views.includes(c.id)) return false;
    if (c.at && c.at !== s.station) return false;
    const q = c.when ?? {};
    if (q.new && !s.new) return false;
    if (q.done && !s.done.includes(q.done)) return false;
    if (q.before && s.done.includes(q.before)) return false;
    if (q.owns && !s.owns.includes(q.owns)) return false;
    if (q.state && Object.entries(q.state).some(([k, v]) => s.state[k] !== v)) return false;
    if (q.captured && !s.captured) return false;
    if (q.module && !s.module) return false;
    if (q.patch && !s.patch) return false;
    if (q.license && !s.license.includes(q.license)) return false;
    if (q.flew && s.flew !== q.flew) return false;
    return true;
  }).sort((a, b) => last(a) - last(b));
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
  /** Amb el comandament: l'opció marcada, i el dau i el «D'acord» del camp de text (si n'hi ha). */
  private padSel = 0;
  private padInput: { dice: HTMLButtonElement; ok: HTMLButtonElement } | null = null;
  /** Valors de més per als textos ({nau}). */
  vars: Record<string, string> = {};

  constructor(private readonly host: ConversationHost) {
    // (els rètols de la franja, que pinta el CSS: «Ràdio de l'estació», «A l'hangar», «Clic per continuar»)
    const bar = $('hgradio');
    bar.dataset.head = t('ui.hangar.radioBar.head');
    bar.dataset.person = t('ui.hangar.radioBar.person');
    bar.dataset.more = t('ui.hangar.radioBar.more');
    bar.addEventListener('click', () => this.tap());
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

  /**
   * El comandament (l'hangar el crida cada fotograma, amb els botons que s'acaben de prémer): A passa la línia o tria
   * l'opció marcada, amunt/avall o LB/RB en marquen una altra; al camp de text, X canvia la proposta i A la confirma.
   */
  pad(hit: (i: number) => boolean) {
    if (!this.active) return;
    if (!this.choosing) {
      if (hit(0)) this.tap();
      return;
    }
    if (this.padInput) {
      if (hit(2)) this.padInput.dice.click();
      if (hit(0)) this.padInput.ok.click();
      return;
    }
    const bs = [...$('hgrops').querySelectorAll('button')];
    if (!bs.length) return;
    const step = (hit(12) || hit(4) ? -1 : 0) + (hit(13) || hit(5) ? 1 : 0);
    this.padSel = (this.padSel + step + bs.length) % bs.length;
    bs.forEach((b, i) => b.classList.toggle('padsel', i === this.padSel));
    if (hit(0)) bs[this.padSel]!.click();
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
      if (n.input) this.ask(id);
      else if (n.options) this.choice(id);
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
    this.padSel = 0;
    this.padInput = null;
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

  /** Les propostes per a un text: els valors de les opcions i la llista `conversations.<node>.suggest`. */
  private suggestions(nodeId: string): string[] {
    const n = NODES[nodeId]!, k = n.input!.state;
    const own = (n.options ?? []).map((o) => o.setState?.[k]).filter((v): v is string => typeof v === 'string').map((v) => t(`states.${k}.${v}`));
    const more = has(`conversations.${nodeId}.suggest`) ? t(`conversations.${nodeId}.suggest`).split(',').map((x) => x.trim()) : [];
    return [...own, ...more].filter(Boolean);
  }

  /** Demana un text (vegeu `Node.input`): un camp ja omplert, un dau per canviar la proposta i «D'acord». */
  private ask(nodeId: string) {
    const n = NODES[nodeId]!;
    this.choosing = nodeId;
    $('hgradio').classList.remove('more');
    const box = $('hgrops');
    box.replaceChildren();
    // (com a les opcions: el clic que passava la línia no ha de confirmar res)
    box.classList.add('arriving');
    clearTimeout(this.arrivingTimer);
    this.arrivingTimer = window.setTimeout(() => box.classList.remove('arriving'), 600);
    const pool = this.suggestions(nodeId);
    let last = '';
    const random = () => {
      const opts = pool.filter((x) => x !== last);
      last = opts[Math.floor(Math.random() * opts.length)] ?? last;
      return last;
    };
    const field = document.createElement('input');
    field.type = 'text';
    field.className = 'hginput';
    field.maxLength = n.input!.max ?? 14;
    field.value = random();
    field.setAttribute('aria-label', t('ui.hangar.radio.inputLabel'));
    field.autocomplete = 'off';
    field.spellcheck = false;
    const dice = document.createElement('button');
    dice.type = 'button';
    dice.className = 'hgbtn hgdice';
    dice.textContent = '🎲';
    dice.title = t('ui.hangar.radio.another');
    dice.setAttribute('aria-label', t('ui.hangar.radio.another'));
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'hgbtn';
    ok.innerHTML = '<kbd>↵</kbd> ';
    ok.append(document.createTextNode(t('ui.hangar.radio.ok')));
    const send = () => {
      const v = field.value.trim().replace(/\s+/g, ' ');
      if (v) this.answer(nodeId, v);
      else field.focus();
    };
    dice.addEventListener('click', (e) => {
      e.stopPropagation();
      field.value = random();
      field.focus();
      field.select();
    });
    ok.addEventListener('click', (e) => {
      e.stopPropagation();
      send();
    });
    field.addEventListener('click', (e) => e.stopPropagation());
    // (mentre s'escriu, cap tecla no va al joc: ni l'espai passa la línia, ni la M apaga el ratolí)
    field.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        send();
      }
    });
    box.append(field, dice, ok);
    this.padInput = { dice, ok };
    // (en pantalles tàctils, el teclat no s'obre sol: només si hi toques)
    if (!document.body.classList.contains('touch')) {
      field.focus();
      field.select();
    }
  }

  /** La resposta a un `input`: com una opció, si és el text d'una; si no, el valor tal qual i `input.other` (o s'acaba). */
  answer(nodeId: string, value: string) {
    const n = NODES[nodeId];
    if (!n?.input || this.choosing !== nodeId) return;
    const k = n.input.state;
    const norm = (x: string) => x.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const i = (n.options ?? []).findIndex((o) => {
      const v = o.setState?.[k];
      return typeof v === 'string' && norm(t(`states.${k}.${v}`)) === norm(value);
    });
    if (i >= 0) return this.pick(nodeId, i);
    this.choosing = null;
    $('hgrops').replaceChildren();
    this.setState({ [k]: value });
    if (n.input.other) this.play(n.input.other);
    else this.finish();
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
