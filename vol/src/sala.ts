/**
 * Les sales: els llocs on s'atraca (estacions, la Cantimplora, planetes), en 2D, amb l'art de les aventures d'Aigua
 * Verne. Es mira, es parla i es tria; el que es tria es guarda (`Estat`) i ho fan servir les missions (la ràdio, el
 * final).
 *
 * Cada sala té dues parts:
 *   - l'art, que surt d'un programa (games/vesper/sales/<sala>.py → game/sales/<sala>/): el fons, les animacions, on
 *     són les coses i la gent, i els sprites;
 *   - el contingut, escrit a mà (game/sales/<sala>.json): els noms, què passa en mirar cada cosa i les converses.
 *
 * Una conversa és un graf de nodes. Un node diu unes línies ([qui, text]; qui null és la narradora), pot fixar
 * valors a l'estat (`fixa`), i acaba amb unes `opcions`, anant a un altre node (`va`) o tancant la conversa. Una opció
 * sense `va` ni `fi` torna a les opcions del mateix node (per a les converses amb diversos temes).
 */

export type Valor = string | boolean;
export type Estat = Record<string, Valor>;
export type Linia = [string | null, string];

export interface Opcio {
  text: string;
  /** Només si aquesta clau de l'estat és certa (o, amb `!` davant, si no ho és). */
  si?: string;
  /** Desapareix un cop triada. */
  unCop?: boolean;
  linies?: Linia[];
  fixa?: Estat;
  va?: string;
  fi?: boolean;
}

export interface Node {
  linies?: Linia[];
  fixa?: Estat;
  opcions?: Opcio[];
  va?: string;
}

export interface Cosa {
  nom: string;
  /** El node que es diu en mirar-la. */
  mira?: string;
  /** Si és la sortida (cap a la nau). */
  surt?: boolean;
  /** Per sortir cal aquesta clau de l'estat; si no hi és, es diu aquest node. */
  cal?: string;
  noEncara?: string;
}

export interface Persona {
  /** El node de la conversa. */
  parla: string;
  /** Cap on mira: D (de cara) o DL (de biaix cap a l'esquerra); `gira` la gira cap a la dreta. */
  mira: 'D' | 'DL';
  gira?: boolean;
}

export interface SalaDef {
  id: string;
  nom: string;
  /** El node que es diu en entrar. */
  entrada?: string;
  coses: Record<string, Cosa>;
  gent: Record<string, Persona>;
  dialegs: Record<string, Node>;
}

/** L'art que fa el programa de la sala (sala.json), amb les URL de les imatges ja resoltes. */
export interface SalaArt {
  w: number;
  h: number;
  fons: string;
  /**
   * Animacions del fons: una tira de fotogrames en horitzontal. Sense `rect`, cada fotograma és de la mida de la sala;
   * amb `rect` ([x0, y0, x1, y1]), només és aquest tros, i s'hi dibuixa al damunt.
   */
  anims: Record<string, { frames: number; ms: number; url: string; rect?: [number, number, number, number] }>;
  things: Record<string, { rect: [number, number, number, number] }>;
  gent: Record<string, { x: number; y: number; scale: number }>;
  /** Art de render sense pixelar (la intro i el Moll 7): es dibuixa suau, i la gent és dins del fons. */
  realista?: boolean;
  sprites: Record<string, { url: string; w: number; h: number; feet: { x: number; y: number }; artScale: number; tags: Record<string, { from: number; count: number; ms: number }> }>;
}

export interface Qui {
  nom: string;
  color: string;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = ko;
    im.src = url;
  });
}

export class Sala {
  private readonly cv = $('salacv') as HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private imgs: Record<string, HTMLImageElement> = {};
  private hover: string | null = null;
  private talking: string | null = null;
  /** La conversa en marxa: el node, les línies que queden i què ve després. */
  private node: string | null = null;
  private pending: Linia[] = [];
  private after: (() => void) | null = null;
  private timer = 0;
  private readonly t0 = performance.now();
  private busy = false;
  onExit: (() => void) | null = null;

  constructor(
    readonly def: SalaDef,
    readonly art: SalaArt,
    readonly estat: Estat,
    private readonly qui: Record<string, Qui>,
    private readonly save: () => void,
    private readonly fill: (s: string) => string,
  ) {
    this.cv.width = art.w;
    this.cv.height = art.h;
    this.g = this.cv.getContext('2d')!;
    this.g.imageSmoothingEnabled = !!art.realista;
    this.cv.classList.toggle('realista', !!art.realista);
  }

  async open() {
    const urls: Record<string, string> = { fons: this.art.fons };
    for (const [k, a] of Object.entries(this.art.anims)) urls[`anim:${k}`] = a.url;
    for (const [k, s] of Object.entries(this.art.sprites)) urls[`sprite:${k}`] = s.url;
    const entries = await Promise.all(Object.entries(urls).map(async ([k, u]) => [k, await load(u)] as const));
    this.imgs = Object.fromEntries(entries);
    $('salanom').textContent = this.def.nom;
    $('sala').classList.remove('hidden');
    this.cv.addEventListener('pointermove', (e) => this.onMove(e));
    this.cv.addEventListener('pointerleave', () => this.setHover(null));
    this.cv.addEventListener('click', (e) => this.onClick(e));
    $('salatext').addEventListener('click', () => this.advance());
    addEventListener('keydown', this.onKey);
    addEventListener('resize', this.fit);
    this.timer = window.setInterval(() => this.draw(), 60);
    this.draw();
    if (this.def.entrada) this.play(this.def.entrada);
    else this.idle();
  }

  close() {
    clearInterval(this.timer);
    removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.fit);
    $('sala').classList.add('hidden');
  }

  /** La sala, tan gran com hi càpiga deixant lloc al text i a les opcions de sota. */
  private readonly fit = () => {
    const wrap = $('salawrap'), panel = $('salapanel');
    for (let i = 0; i < 2; i++) {
      const avail = innerHeight - panel.offsetHeight - $('salanom').offsetHeight - 20;
      const w = Math.max(240, Math.min(innerWidth - 16, (avail * this.art.w) / this.art.h));
      wrap.style.width = panel.style.width = `${Math.floor(w)}px`;
    }
  };

  private readonly onKey = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && this.pending.length + (this.after ? 1 : 0) > 0) {
      e.preventDefault();
      this.advance();
    }
  };

  // ─── Dibuix ─────────────────────────────────────────────────────────────

  private draw() {
    const g = this.g, a = this.art, ms = performance.now() - this.t0;
    g.drawImage(this.imgs.fons!, 0, 0);
    for (const [k, an] of Object.entries(a.anims)) {
      const f = Math.floor(ms / an.ms) % an.frames;
      const [x0, y0, x1, y1] = an.rect ?? [0, 0, a.w, a.h];
      const w = x1 - x0, h = y1 - y0;
      g.drawImage(this.imgs[`anim:${k}`]!, f * w, 0, w, h, x0, y0, w, h);
    }
    const order = Object.entries(a.gent).sort((x, y) => x[1].y - y[1].y);
    for (const [id, p] of order) this.drawPerson(id, p, ms);
    if (this.hover) {
      const r = this.rectOf(this.hover);
      if (r) {
        g.strokeStyle = 'rgba(126,240,208,0.55)';
        g.lineWidth = 1;
        g.strokeRect(r[0] + 0.5, r[1] + 0.5, r[2] - r[0], r[3] - r[1]);
      }
    }
  }

  private drawPerson(id: string, p: { x: number; y: number; scale: number }, ms: number) {
    const sp = this.art.sprites[id], img = this.imgs[`sprite:${id}`], who = this.def.gent[id];
    if (!sp || !img || !who) return;
    let tag = `Idle${who.mira}`;
    let f = 0;
    const talkTag = sp.tags[`Talk${who.mira}`], idle = sp.tags[tag]!;
    if (this.talking === id && talkTag) {
      tag = `Talk${who.mira}`;
      f = Math.floor(ms / 140) % talkTag.count;
    } else {
      // Parpelleja de tant en tant (cada persona amb el seu ritme).
      const blink = sp.tags[`Blink${who.mira}`];
      const cycle = (ms + id.length * 1300) % 4200;
      if (blink && cycle < 160) {
        tag = `Blink${who.mira}`;
        f = Math.min(blink.count - 1, Math.floor(cycle / 80));
      } else f = Math.floor(ms / Math.max(120, idle.ms * 2)) % idle.count;
    }
    const cell = sp.tags[tag]!.from + f;
    const k = p.scale * sp.artScale;
    const w = sp.w * k, h = sp.h * k;
    const g = this.g;
    g.save();
    g.translate(Math.round(p.x), Math.round(p.y));
    if (who.gira) g.scale(-1, 1);
    // L'ombra als peus.
    g.fillStyle = 'rgba(10,12,8,0.42)';
    g.beginPath();
    g.ellipse(0, 0, w * 0.32, w * 0.1, 0, 0, Math.PI * 2);
    g.fill();
    g.drawImage(img, cell * sp.w, 0, sp.w, sp.h, Math.round(-sp.feet.x * k), Math.round(-sp.feet.y * k), Math.round(w), Math.round(h));
    g.restore();
  }

  /** Un rectangle de pantalla (x0, y0, x1, y1) per a una cosa o una persona. */
  private rectOf(id: string): [number, number, number, number] | null {
    const t = this.art.things[id];
    if (t) return t.rect;
    const p = this.art.gent[id], sp = this.art.sprites[id];
    if (!p || !sp) return null;
    const k = p.scale * sp.artScale;
    const half = sp.w * k * 0.32;
    return [p.x - half, p.y - sp.feet.y * k * 0.95, p.x + half, p.y];
  }

  // ─── Entrada ───────────────────────────────────────────────────────────

  private at(e: PointerEvent | MouseEvent): string | null {
    const b = this.cv.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * this.art.w, y = ((e.clientY - b.top) / b.height) * this.art.h;
    const inside = (r: [number, number, number, number]) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
    // Primer la gent, després les coses, de la més petita a la més gran.
    for (const id of Object.keys(this.def.gent)) {
      const r = this.rectOf(id);
      if (r && inside(r)) return id;
    }
    const things = Object.keys(this.def.coses)
      .map((id) => [id, this.art.things[id]?.rect] as const)
      .filter((x): x is readonly [string, [number, number, number, number]] => !!x[1])
      .sort((a, b) => (a[1][2] - a[1][0]) * (a[1][3] - a[1][1]) - (b[1][2] - b[1][0]) * (b[1][3] - b[1][1]));
    for (const [id, r] of things) if (inside(r)) return id;
    return null;
  }

  private onMove(e: PointerEvent) {
    if (e.pointerType === 'touch') return;
    this.setHover(this.at(e));
  }

  private setHover(id: string | null) {
    this.hover = id;
    const label = $('salahover');
    label.textContent = id ? this.nameOf(id) : '';
    label.classList.toggle('on', !!id && !this.busy);
    this.cv.style.cursor = id && !this.busy ? 'pointer' : 'default';
  }

  private nameOf(id: string): string {
    return this.def.coses[id]?.nom ?? this.qui[id]?.nom ?? id;
  }

  private onClick(e: MouseEvent) {
    if (this.busy) {
      this.advance();
      return;
    }
    const id = this.at(e);
    if (!id) return;
    this.use(id);
  }

  /** Mirar una cosa o parlar amb algú (també ho fan les proves, amb `__vesper.sala.use(id)`). */
  use(id: string) {
    if (this.busy) return;
    const p = this.def.gent[id];
    if (p) return this.play(p.parla);
    const c = this.def.coses[id];
    if (!c) return;
    if (c.surt) {
      if (c.cal && !this.estat[c.cal]) return c.noEncara ? this.play(c.noEncara) : undefined;
      return this.exit();
    }
    if (c.mira) this.play(c.mira);
  }

  private exit() {
    this.close();
    this.onExit?.();
  }

  // ─── Converses ─────────────────────────────────────────────────────────

  /** Diu un node: fixa l'estat, diu les línies i després les opcions (o el següent node, o res). */
  play(id: string) {
    const n = this.def.dialegs[id];
    if (!n) {
      console.warn(`Sala ${this.def.id}: no hi ha el node «${id}»`);
      return this.idle();
    }
    this.node = id;
    this.busy = true;
    this.setHover(null);
    this.applyFixa(n.fixa);
    this.say(n.linies ?? [], () => {
      if (n.opcions) this.choose(id);
      else if (n.va) this.play(n.va);
      else this.idle();
    });
  }

  private applyFixa(f?: Estat) {
    if (!f) return;
    Object.assign(this.estat, f);
    this.save();
  }

  private say(lines: Linia[], then: () => void) {
    this.pending = [...lines];
    this.after = then;
    this.advance();
  }

  /** La línia següent (clic, toc, espai o retorn). */
  advance() {
    const box = $('salatext');
    if (!$('salaopcions').classList.contains('hidden')) return;
    const l = this.pending.shift();
    if (!l) {
      const a = this.after;
      this.after = null;
      this.talking = null;
      a?.();
      return;
    }
    const [who, text] = l;
    this.talking = who;
    const q = who ? this.qui[who] : undefined;
    box.replaceChildren();
    if (q) {
      const b = document.createElement('b');
      b.textContent = q.nom;
      b.style.color = q.color;
      box.append(b);
    }
    const p = document.createElement('p');
    p.textContent = this.fill(text);
    if (!who) p.className = 'narra';
    box.append(p);
    const more = document.createElement('span');
    more.className = 'mes';
    more.textContent = '▸';
    box.append(more);
    this.fit();
  }

  private choose(nodeId: string) {
    const n = this.def.dialegs[nodeId]!;
    const box = $('salaopcions');
    box.replaceChildren();
    $('salatext').querySelector('.mes')?.remove();       // (la pregunta es queda a la vista, damunt les opcions)
    this.talking = null;
    const ok = (o: Opcio, i: number) => {
      if (o.unCop && this.estat[`fet:${nodeId}:${i}`]) return false;
      if (!o.si) return true;
      return o.si.startsWith('!') ? !this.estat[o.si.slice(1)] : !!this.estat[o.si];
    };
    (n.opcions ?? []).forEach((o, i) => {
      if (!ok(o, i)) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = this.fill(o.text);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pick(nodeId, i);
      });
      box.append(b);
    });
    box.classList.remove('hidden');
    this.fit();
  }

  /** Tria una opció (també ho fan les proves). */
  pick(nodeId: string, i: number) {
    const o = this.def.dialegs[nodeId]?.opcions?.[i];
    if (!o) return;
    $('salaopcions').classList.add('hidden');
    if (o.unCop) this.estat[`fet:${nodeId}:${i}`] = true;
    this.applyFixa(o.fixa);
    this.say(o.linies ?? [], () => {
      if (o.va) this.play(o.va);
      else if (o.fi) this.idle();
      else this.choose(nodeId);
    });
  }

  private idle() {
    this.busy = false;
    this.node = null;
    this.talking = null;
    $('salaopcions').classList.add('hidden');
    const box = $('salatext');
    box.replaceChildren();
    const p = document.createElement('p');
    p.className = 'ajuda';
    p.textContent = matchMedia('(pointer: coarse)').matches
      ? 'Toca una cosa per mirar-la, o algú per parlar-hi.'
      : 'Clica una cosa per mirar-la, o algú per parlar-hi.';
    box.append(p);
    this.fit();
  }

  /** Per a les proves: on és la conversa. */
  get where() {
    return { node: this.node, busy: this.busy, pending: this.pending.length, options: [...$('salaopcions').querySelectorAll('button')].map((b) => b.textContent) };
  }
}
