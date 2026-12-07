/**
 * L'hangar d'una estació: s'obre quan aterres a una plataforma de l'estació (o t'hi amarres, amb una nau gran). Hi ha
 * la nau en 3D, i quatre pestanyes:
 *   - Naus: la que pilotes, les teves que són aquí, les que et deixa l'estació (amb prou mèrit) i les que són lluny.
 *   - Mòduls: els que porta la nau i els de l'inventari, per posar i treure.
 *   - Tauler: les missions d'aquesta estació (la que has acceptat, les que pots fer, les que encara no i les fetes).
 *   - Simulador: reptes curts per aprendre a volar (anells, roques, atracar, la mànega, dianes), amb medalles.
 *   - Diari: totes les missions, per estacions (també surt al menú).
 * Aquí no es paga res per tenir una nau: la Junta te la deixa si tens prou mèrit.
 *
 * Al fons hi ha el render de l'estació per dins (game/hangars/), amb la nau en 3D al damunt, i a sota la ràdio de
 * l'estació (converses.ts), que parla quan passa alguna cosa.
 */
import * as THREE from 'three';
import type { Converses } from './converses';
import { CAPACITAT, CAPACITAT_DESC, CLASSES, ESTACIONS, MODULS, barres, laNau, nomNau, potFer } from './flota';
import type { Modul, NauMeva } from './flota';
import type { Efecte, Missio } from './mission';
import { MISSIONS, NOM_MEDALLA, preuPluja, SIMS, aEstacio, deEstacio, esEncarrec, estatMissio, nauActiva, nauNova, nauPer, nausEstacio, nomEstacio, nomMissio } from './partida';
import type { Temporada } from './partida';
import { modelNau } from './ships';
import { TX, t } from './textos';

const $ = (id: string) => document.getElementById(id) as HTMLElement;

/** Els fons dels hangars (game/hangars/*.jpg). */
const FONS = import.meta.glob('../../game/hangars/*.{jpg,png,webp}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Un temps en m:ss. */
export function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export interface HangarHost {
  /** La nau que pilotes ha canviat (una altra, o uns altres mòduls). */
  equipa(): void;
  /** Has acceptat una missió: el viatge hi va. */
  accepta(m: Missio): void;
  /** Has deixat la missió que havies acceptat. */
  deixa(): void;
  desa(): void;
  /** Tanca l'hangar (enlaira't). */
  surt(): void;
  /** Un repte del simulador. */
  simula(m: Missio): void;
}

export type Pestanya = 'naus' | 'moduls' | 'tauler' | 'simulador' | 'diari';
const PESTANYES: [Pestanya, string][] = [['naus', 'Naus'], ['moduls', 'Mòduls'], ['tauler', 'Tauler'], ['simulador', 'Simulador'], ['diari', 'Diari']];

/** El que fa un mòdul, en paraules («+8% velocitat · +12% acceleració»). */
export function efecteModul(m: Modul | undefined): string {
  if (!m) return '';
  const noms: [keyof Modul, string][] = [
    ['velocitat', 'velocitat'], ['turbo', 'turbo'], ['acceleracio', 'acceleració'], ['gir', 'gir'], ['rodolar', 'rodolar'],
    ['escut', 'escut'], ['buc', 'buc'], ['recarrega', 'recàrrega de l\'escut'], ['sigil', 'sigil'], ['remolc', 'força de remolc'], ['canons', 'mal dels canons'],
  ];
  const out = noms.filter(([k]) => m[k]).map(([k, n]) => `${(m[k] as number) > 0 ? '+' : '−'}${Math.round(Math.abs(m[k] as number) * 100)}% ${n}`);
  if (m.bodega) out.push(`+${m.bodega} contenidor`);
  return out.join(' · ');
}

/** El que dona una missió en acabar (sumant les fases). */
export function recompenses(m: Missio): { credits: number; merit: number; moduls: string[] } {
  const r = { credits: 0, merit: 0, moduls: [] as string[] };
  const mira = (efs: Efecte[] | undefined) => {
    for (const e of efs ?? []) {
      if (!('dona' in e)) continue;
      r.credits += e.dona.credits ?? 0;
      r.merit += e.dona.merit ?? 0;
      if (e.dona.modul) r.moduls.push(e.dona.modul);
    }
  };
  mira(m.enAcabar);
  for (const f of m.fases) mira(f.enAcabar);
  return r;
}

/** Què demana la missió a la nau, en paraules. */
export function nauDemanada(m: Missio): string {
  const n = m.nau;
  const parts: string[] = [];
  if (n.classes) parts.push(n.classes.map(nomNau).join(' o '));
  if (!n.classes && n.cal?.length) parts.push('Qualsevol');
  if (n.cal?.length) parts.push(`amb ${n.cal.map((k) => CAPACITAT[k].toLowerCase()).join(' i ')}`);
  if (n.midaMax === 'petita') parts.push('petita');
  if (!parts.length) return n.midaMax === 'mitjana' ? 'Qualsevol, menys la Tortuga (no hi cap)' : 'Qualsevol';
  return parts.join(', ');
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function boto(text: string, fes: () => void, cls = 'hgbtn', disabled = false): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    fes();
  });
  return b;
}

/** Una targeta de missió (per al tauler i el diari). */
function targetaMissio(tp: Temporada, m: Missio, opts: { estacio?: string; accions?: HTMLElement[]; compacta?: boolean } = {}): HTMLElement {
  const st = estatMissio(tp, m);
  const c = el('article', `hgmissio ${st.estat}`);
  const cap = el('div', 'hgmcap');
  cap.append(el('span', `tag ${esEncarrec(m) ? 'encarrec' : 'historia'}`, esEncarrec(m) ? 'Encàrrec' : `Història · ${m.numero}`));
  const estatTxt: Record<string, string> = { feta: 'Feta', acceptada: 'Acceptada', disponible: 'Disponible', bloquejada: 'Encara no' };
  cap.append(el('span', `estat ${st.estat}`, estatTxt[st.estat]!));
  c.append(cap, el('h3', '', t(m.titol)));
  if (!opts.compacta) c.append(el('p', '', t(m.resum)));
  const dl = el('dl');
  const fila = (k: string, v: string) => {
    dl.append(el('dt', '', k), el('dd', '', v));
  };
  if (m.estacio && !opts.estacio) fila('On', nomEstacio(m.estacio));
  fila('Nau', nauDemanada(m));
  const bots = m.cadires.filter((x) => x.bot).map((x) => TX.qui[x.bot!]?.nom ?? x.bot!);
  if (bots.length && !opts.compacta) fila('Amb', bots.join(', '));
  const r = recompenses(m);
  const rec = [r.credits ? `${r.credits} ₡` : '', r.merit ? `mèrit +${r.merit}` : '', ...r.moduls.map((x) => t(`modul.${x}`))].filter(Boolean);
  if (rec.length) fila('Dona', rec.join(' · '));
  if (st.motiu) fila('Cal', st.motiu);
  const d = [...tp.diari].reverse().find((x) => x.id === m.id);
  if (d) fila('Feta', `${new Date(d.quan).toLocaleDateString('ca')} · amb ${laNau(d.nau)} · ${Math.floor(d.temps / 60)}:${String(Math.floor(d.temps % 60)).padStart(2, '0')}`);
  c.append(dl);
  if (opts.accions?.length) {
    const a = el('div', 'hgaccions');
    a.append(...opts.accions);
    c.append(a);
  }
  return c;
}

/** El diari: totes les missions, la història i els encàrrecs de cada estació. També el fa servir el menú. */
export function renderDiari(box: HTMLElement, tp: Temporada) {
  box.replaceChildren();
  const hist = MISSIONS.filter((m) => !esEncarrec(m));
  const fetes = MISSIONS.filter((m) => tp.fetes.includes(m.id)).length;
  const resum = el('div', 'hgresum');
  resum.append(
    el('span', '', `${fetes} de ${MISSIONS.length} missions fetes`),
    el('span', '', `Mèrit ${tp.merit}`),
    el('span', '', `${tp.credits} ₡`),
    el('span', '', `${tp.flota.length} ${tp.flota.length === 1 ? 'nau' : 'naus'}`),
  );
  box.append(resum);
  const seccio = (titol: string, ms: Missio[]) => {
    if (!ms.length) return;
    box.append(el('h4', '', titol));
    const g = el('div', 'hglist');
    for (const m of ms) g.append(targetaMissio(tp, m, { compacta: true }));
    box.append(g);
  };
  seccio('Temporada 1 · «Respira»', hist);
  for (const id of Object.keys(ESTACIONS)) seccio(`Encàrrecs · ${nomEstacio(id)}`, MISSIONS.filter((m) => esEncarrec(m) && m.estacio === id));
}

export class Hangar {
  private estacio = '';
  private pest: Pestanya = 'naus';
  /** La nau que es veu en gran: una de teva (id) o una classe de l'estació. */
  private sel: { nau: NauMeva | null; classe: string } | null = null;
  private avis: string | null = null;
  obert = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 500);
  private readonly suport = new THREE.Group();
  private model: THREE.Object3D | null = null;
  private modelKey = '';
  private gir = 0.6;
  private arrossega: number | null = null;
  private last = 0;
  /** La ràdio de l'estació (la posa el joc). */
  converses: Converses | null = null;

  constructor(private readonly tp: Temporada, private readonly host: HangarHost) {
    const tabs = $('hgtabs');
    for (const [k, nom] of PESTANYES) {
      const b = boto(nom, () => {
        this.pest = k;
        this.sel = null;
        this.render();
      }, 'hgtab');
      b.dataset.k = k;
      b.setAttribute('role', 'tab');
      tabs.append(b);
    }
    $('hgsurt').addEventListener('click', () => {
      // Amb una conversa que obliga, encara no: s'assenyala la ràdio (a sota de la nau), que es veu on és.
      if (this.converses?.obliga) {
        const r = $('hgradio');
        r.classList.remove('crida');
        void r.offsetWidth;
        r.classList.add('crida');
        r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
      this.host.surt();
    });
    // La nau en gran, damunt del fons de l'estació: llums càlides de hangar, i una ombra a terra.
    this.scene.add(new THREE.HemisphereLight('#d8c8ff', '#2a1e18', 1.3));
    const key = new THREE.DirectionalLight('#ffe6cc', 2.6);
    key.position.set(-6, 9, 8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#7ef0d0', 1.6);
    rim.position.set(6, 3, -8);
    this.scene.add(rim);
    const ombra = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ map: ombraTex(), transparent: true, depthWrite: false }));
    ombra.rotation.x = -Math.PI / 2;
    ombra.scale.set(1.05, 0.75, 1);
    ombra.position.y = 0.005;
    this.suport.add(ombra);
    this.scene.add(this.suport);
    const cv = $('hgcv') as HTMLCanvasElement;
    cv.addEventListener('pointerdown', (e) => {
      this.arrossega = e.clientX;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (this.arrossega === null) return;
      this.gir += (e.clientX - this.arrossega) * 0.01;
      this.arrossega = e.clientX;
    });
    cv.addEventListener('pointerup', () => (this.arrossega = null));
    addEventListener('keydown', (e) => {
      if (!this.obert || this.converses?.actiu) return;
      if (e.code === 'Escape' && !this.converses?.obliga) this.host.surt();
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
      if (i >= 0) {
        this.pest = PESTANYES[i]![0];
        this.sel = null;
        this.render();
      }
    });
  }

  obre(estacio: string, pestanya: Pestanya = 'tauler', avis: string | null = null) {
    this.estacio = estacio;
    this.pest = pestanya;
    this.sel = null;
    this.avis = avis;
    this.obert = true;
    $('hangar').classList.remove('hidden');
    $('hgnom').textContent = nomEstacio(estacio);
    const est = ESTACIONS[estacio];
    const url = est?.fons ? FONS[`../../game/hangars/${est.fons}`] : undefined;
    const fons = $('hgfons');
    fons.style.backgroundImage = url ? `url(${url})` : '';
    fons.style.setProperty('--fx', `${est?.focus ?? 30}%`);
    this.render();
    this.last = performance.now();
    requestAnimationFrame(() => this.frame());
  }

  tanca() {
    this.converses?.para();
    this.obert = false;
    $('hangar').classList.add('hidden');
  }

  private desa() {
    this.host.desa();
    this.render();
  }

  /** Torna a pintar (p. ex. quan s'acaba una conversa de la ràdio). */
  refresca() {
    if (this.obert) this.render();
  }

  // ─── Les accions ─────────────────────────────────────────────────────────────

  /** Pilota aquesta nau: la que tenies es queda aparcada aquí. */
  private pilota(n: NauMeva) {
    const act = nauActiva(this.tp);
    if (act.id === n.id) return;
    act.on = this.estacio;
    n.on = null;
    this.tp.activa = n.id;
    this.sel = null;
    this.host.equipa();
    this.desa();
  }

  /** L'estació et deixa una nau d'aquesta classe (i la pilotes). */
  private demana(classe: string) {
    this.pilota(nauNova(this.tp, classe, this.estacio));
  }

  private accepta(m: Missio) {
    const r = nauPer(this.tp, m, this.estacio);
    if ('motiu' in r) return;
    if (r.nau) this.pilota(r.nau);
    else this.demana(r.classe);
    this.tp.acceptada = m.id;
    this.host.accepta(m);
    this.avis = `Acceptada: ${nomMissio(m)}. Quan vulguis, enlaira't.`;
    this.desa();
  }

  // ─── Pintar ──────────────────────────────────────────────────────────────────

  private render() {
    const tp = this.tp;
    $('hgcompte').textContent = `${tp.credits} ₡ · mèrit ${tp.merit}`;
    const pluja = preuPluja(tp);
    $('hgpluja').textContent = `Aire Kessel · pluja a 30 dies · ${pluja.preu.toFixed(2).replace('.', ',')} ₡/l ${pluja.puja ? '▲' : '▼'}`;
    $('hgpluja').classList.toggle('baixa', !pluja.puja);
    for (const b of $('hgtabs').children) (b as HTMLElement).setAttribute('aria-selected', String((b as HTMLElement).dataset.k === this.pest));
    const av = $('hgavis');
    av.textContent = this.avis ?? '';
    av.classList.toggle('hidden', !this.avis);
    const surt = $('hgsurt') as HTMLButtonElement;
    const espera = !!this.converses?.obliga;
    surt.classList.toggle('espera', espera);
    surt.setAttribute('aria-disabled', String(espera));
    surt.title = espera ? 'Primer, respon la ràdio' : '';
    const box = $('hgpanel');
    // La fitxa de la nau, a dalt de les pestanyes de la nau; a les altres, no hi és (es veu la nau i prou).
    // (es treu del tauler abans de buidar-lo: si no, se'n va amb la resta i ja no es troba)
    const fitxa = $('hgfitxa');
    box.after(fitxa);
    box.replaceChildren();
    box.scrollTop = 0;
    if (this.pest === 'naus' || this.pest === 'moduls') box.append(fitxa);
    else $('hgpanel').after(fitxa);
    if (this.pest === 'naus') this.pintaNaus(box);
    else if (this.pest === 'moduls') this.pintaModuls(box);
    else if (this.pest === 'tauler') this.pintaTauler(box);
    else if (this.pest === 'simulador') this.pintaSimulador(box);
    else renderDiari(box, tp);
    this.pintaNau();
  }

  /** La fitxa de la nau en gran (a l'esquerra). */
  private pintaNau() {
    const act = nauActiva(this.tp);
    const sel = this.sel ?? { nau: act, classe: act.classe };
    const c = CLASSES[sel.classe]!;
    const moduls = sel.nau?.moduls ?? [];
    $('hgnaunom').textContent = nomNau(sel.classe);
    $('hgnaurol').textContent = `${t(`nau.${sel.classe}.rol`)} · ${c.mida}${sel.nau?.id === act.id ? ' · la que pilotes' : sel.nau ? ` · ${sel.nau.on === 'draga' ? 'la té la Kessel' : nomEstacio(sel.nau.on)}` : ' · de l\'estació'}`;
    $('hgnaudesc').textContent = t(`nau.${sel.classe}.desc`);
    const bars = $('hgbarres');
    bars.replaceChildren();
    for (const [k, v] of barres(sel.classe, moduls)) {
      const row = el('div', 'hgbar');
      const i = el('i');
      i.style.width = `${Math.round(Math.min(1, v) * 100)}%`;
      const b = el('div', 'bar');
      b.append(i);
      row.append(el('span', '', k), b);
      bars.append(row);
    }
    const caps = $('hgcaps');
    caps.replaceChildren();
    for (const k of c.capacitats) {
      const s = el('span', 'cap', CAPACITAT[k]);
      s.title = CAPACITAT_DESC[k];
      caps.append(s);
    }
    if (!c.capacitats.length) caps.append(el('span', 'cap buit', 'Només volar (i de pressa)'));
    const rn = $('hgranures');
    rn.replaceChildren();
    for (let k = 0; k < c.ranures; k++) {
      const m = moduls[k];
      rn.append(el('span', `ranura${m ? ' plena' : ''}`, m ? t(`modul.${m}`) : 'Ranura buida'));
    }
    const pedacos = sel.nau?.pedacos ?? [];
    const key = `${c.model}:${moduls.join(',')}:${pedacos.join(',')}`;
    if (key !== this.modelKey) {
      this.modelKey = key;
      if (this.model) this.suport.remove(this.model);
      const m = modelNau(c.model, c.escala, c.flama, moduls, pedacos).group;
      // Que hi càpiga: el mida de la nau a 1 (i la plataforma una mica més gran).
      const bb = new THREE.Box3().setFromObject(m);
      const sz = bb.getSize(new THREE.Vector3());
      const k = 1.6 / Math.max(sz.x, sz.z);
      m.scale.multiplyScalar(k);
      m.position.y = -bb.min.y * k + 0.02;
      this.model = m;
      this.suport.add(m);
      this.suport.scale.setScalar(1);
    }
  }

  private targetaNau(n: NauMeva | null, classe: string, sub: string, accions: HTMLElement[], cls = ''): HTMLElement {
    const c = el('article', `hgnaucard ${cls}`);
    const actual = this.sel ? this.sel.nau?.id === n?.id && this.sel.classe === classe : n?.id === this.tp.activa;
    if (actual) c.classList.add('sel');
    const txt = el('div');
    txt.append(el('h3', '', nomNau(classe)), el('p', '', `${t(`nau.${classe}.rol`)} · ${sub}`));
    if (n?.moduls.length) txt.append(el('p', 'moduls', n.moduls.map((m) => t(`modul.${m}`)).join(' · ')));
    c.append(txt);
    if (accions.length) {
      const a = el('div', 'hgaccions');
      a.append(...accions);
      c.append(a);
    }
    c.tabIndex = 0;
    const tria = () => {
      this.sel = { nau: n, classe };
      this.render();
    };
    c.addEventListener('click', tria);
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') tria();
    });
    return c;
  }

  private pintaNaus(box: HTMLElement) {
    const tp = this.tp, act = nauActiva(tp);
    const acc = MISSIONS.find((m) => m.id === tp.acceptada);
    const avisAcc = (classe: string) => (acc && potFer(classe, acc.nau) ? ` · no serveix per a «${t(acc.titol)}»` : '');
    box.append(el('h4', '', 'La que pilotes'));
    box.append(this.targetaNau(act, act.classe, `amb tu${avisAcc(act.classe)}`, []));
    const aqui = tp.flota.filter((n) => n.on === this.estacio);
    if (aqui.length) {
      box.append(el('h4', '', 'Les teves, aparcades aquí'));
      for (const n of aqui) box.append(this.targetaNau(n, n.classe, `aparcada${avisAcc(n.classe)}`, [boto('Pilota-la', () => this.pilota(n))]));
    }
    const deixa = nausEstacio(tp, this.estacio);
    if (deixa.length) {
      box.append(el('h4', '', 'La Junta te\'n deixa'));
      for (const x of deixa)
        box.append(this.targetaNau(null, x.classe, x.bloqueig ?? `lliure${avisAcc(x.classe)}`, [boto(x.bloqueig ? 'Encara no' : 'Agafa-la', () => this.demana(x.classe), 'hgbtn', !!x.bloqueig)], x.bloqueig ? 'bloq' : ''));
    }
    const lluny = tp.flota.filter((n) => n.id !== act.id && n.on !== this.estacio);
    if (lluny.length) {
      box.append(el('h4', '', 'Les teves, a altres llocs'));
      for (const n of lluny) {
        const presa = n.on === 'draga';
        const acc2 = presa ? [boto(`Recupera-la (80 ₡)`, () => {
          tp.credits -= 80;
          n.on = this.estacio;
          tp.capturada = null;
          this.desa();
        }, 'hgbtn', tp.credits < 80)] : [];
        box.append(this.targetaNau(n, n.classe, presa ? 'la té la Kessel (torna sola quan acabis una missió)' : nomEstacio(n.on), acc2, presa ? 'presa' : 'lluny'));
      }
    }
  }

  private pintaModuls(box: HTMLElement) {
    const tp = this.tp, act = nauActiva(tp), c = CLASSES[act.classe]!;
    box.append(el('h4', '', `${laNau(act.classe).replace(/^la /, 'A la ').replace(/^el /, 'Al ').replace(/^l'/, 'A l\'')} (${act.moduls.length} de ${c.ranures})`));
    const g = el('div', 'hglist');
    if (!act.moduls.length) g.append(el('p', 'buit', 'Cap mòdul. Se\'n guanyen fent missions.'));
    act.moduls.forEach((m, i) => {
      const card = el('article', 'hgmodul');
      card.append(el('h3', '', t(`modul.${m}`)), el('p', '', efecteModul(MODULS[m])));
      const a = el('div', 'hgaccions');
      a.append(boto('Treu-la', () => {
        act.moduls.splice(i, 1);
        tp.moduls.push(m);
        this.host.equipa();
        this.desa();
      }));
      card.append(a);
      g.append(card);
    });
    box.append(g);
    box.append(el('h4', '', 'Inventari'));
    const inv = el('div', 'hglist');
    if (!tp.moduls.length) inv.append(el('p', 'buit', 'L\'inventari és buit.'));
    tp.moduls.forEach((m, i) => {
      const card = el('article', 'hgmodul');
      card.append(el('h3', '', t(`modul.${m}`)), el('p', '', efecteModul(MODULS[m])));
      const ple = act.moduls.length >= c.ranures, repetit = act.moduls.includes(m);
      const a = el('div', 'hgaccions');
      a.append(boto(ple ? 'No hi cap' : repetit ? 'Ja en porta un' : 'Posa-la', () => {
        tp.moduls.splice(i, 1);
        act.moduls.push(m);
        this.host.equipa();
        this.desa();
      }, 'hgbtn', ple || repetit));
      card.append(a);
      inv.append(card);
    });
    box.append(inv);
  }

  private pintaTauler(box: HTMLElement) {
    const tp = this.tp;
    const acc = MISSIONS.find((m) => m.id === tp.acceptada);
    if (acc) {
      box.append(el('h4', '', 'La que has acceptat'));
      box.append(targetaMissio(tp, acc, { accions: [boto('Deixa-la', () => {
        tp.acceptada = null;
        this.host.deixa();
        this.avis = null;
        this.desa();
      }, 'hgbtn link')] }));
    }
    const aqui = MISSIONS.filter((m) => m.estacio === this.estacio && m.id !== tp.acceptada);
    const disp = aqui.filter((m) => estatMissio(tp, m).estat === 'disponible');
    box.append(el('h4', '', `Al tauler ${deEstacio(this.estacio)}`));
    if (!disp.length) box.append(el('p', 'buit', 'Ara no hi ha res per fer aquí. Mira el diari: potser n\'hi ha en una altra estació.'));
    for (const m of disp) {
      const r = nauPer(tp, m, this.estacio);
      let b: HTMLButtonElement;
      if ('motiu' in r) {
        b = boto('No pots', () => {}, 'hgbtn', true);
        const nota = el('p', 'nota', `${r.motiu}${r.on.length ? `: n'hi ha ${r.on.map(aEstacio).join(' i ')}` : ''}.`);
        const card = targetaMissio(tp, m, { estacio: this.estacio, accions: [b] });
        card.append(nota);
        box.append(card);
        continue;
      }
      const act = nauActiva(tp);
      const canvi = r.nau?.id !== act.id;
      b = boto(canvi ? `Accepta-la amb ${laNau(r.classe)}` : 'Accepta-la', () => this.accepta(m), 'hgbtn go2', !!acc);
      if (acc) b.title = 'Ja n\'has acceptat una';
      box.append(targetaMissio(tp, m, { estacio: this.estacio, accions: [b] }));
    }
    const encaraNo = aqui.filter((m) => estatMissio(tp, m).estat === 'bloquejada');
    if (encaraNo.length) {
      box.append(el('h4', '', 'Encara no'));
      const g = el('div', 'hglist');
      for (const m of encaraNo) g.append(targetaMissio(tp, m, { estacio: this.estacio, compacta: true }));
      box.append(g);
    }
    const fetes = aqui.filter((m) => estatMissio(tp, m).estat === 'feta');
    if (fetes.length) {
      box.append(el('h4', '', 'Fetes'));
      const g = el('div', 'hglist');
      for (const m of fetes) g.append(targetaMissio(tp, m, { estacio: this.estacio, compacta: true }));
      box.append(g);
    }
  }

  private pintaSimulador(box: HTMLElement) {
    const tp = this.tp, act = nauActiva(tp);
    box.append(el('p', 'intro', 'Proves curtes per aprendre a volar. Si t\'hi equivoques, no passa res: no compten a la temporada i no et poden prendre la nau. L\'or, el primer cop, et dona mèrit.'));
    const g = el('div', 'hglist');
    for (const m of SIMS) {
      const s = m.simulador!;
      const fet = tp.simulador?.[m.id];
      const c = el('article', `hgmissio hgsim${fet?.medalla ? ` ${fet.medalla}` : ''}`);
      const cap = el('div', 'hgmcap');
      cap.append(el('span', 'tag sim', `Simulador · ${m.numero}`));
      cap.append(el('span', `medalla ${fet?.medalla ?? 'cap'}`, fet?.medalla ? NOM_MEDALLA[fet.medalla] : fet ? 'Sense medalla' : 'Per provar'));
      c.append(cap, el('h3', '', t(m.titol)), el('p', '', t(m.resum)));
      const dl = el('dl');
      dl.append(el('dt', '', 'Medalles'), el('dd', '', `or ${mmss(s.or)} · plata ${mmss(s.plata)} · bronze ${mmss(s.bronze)}`));
      if (fet) dl.append(el('dt', '', 'El teu millor'), el('dd', '', mmss(fet.temps)));
      if (s.merit) dl.append(el('dt', '', 'L\'or dona'), el('dd', '', fet?.medalla === 'or' ? `mèrit +${s.merit} (ja el tens)` : `mèrit +${s.merit}`));
      c.append(dl);
      const motiu = potFer(act.classe, m.nau);
      const b = boto(motiu ? 'No pots' : fet ? 'Torna-hi' : 'Prova-ho', () => this.host.simula(m), 'hgbtn go2', !!motiu);
      const a = el('div', 'hgaccions');
      a.append(b);
      c.append(a);
      if (motiu) c.append(el('p', 'nota', `${motiu}. Canvia de nau a la pestanya Naus.`));
      g.append(c);
    }
    box.append(g);
  }

  // ─── La nau en 3D ────────────────────────────────────────────────────────────

  /**
   * La nau, damunt de la plataforma del fons: on cau la plataforma a la pantalla (el fons fa `cover`, amb el focus de
   * l'estació), i la càmera s'allunya perquè la nau en faci més o menys la meitat. Sense fons, al mig de baix.
   */
  private encaixa(cv: HTMLCanvasElement, w: number, h: number) {
    const est = ESTACIONS[this.estacio];
    const pl = est?.fons ? est.plataforma : undefined;
    let tx = w / 2, ty = h * 0.62, ample = w * 0.6;
    if (pl) {
      const fons = $('hgfons').getBoundingClientRect(), r = cv.getBoundingClientRect();
      const IW = 1920, IH = 1080, k = Math.max(fons.width / IW, fons.height / IH);
      const fx = (est!.focus ?? 30) / 100;
      const x0 = fons.left + (fons.width - IW * k) * fx, y0 = fons.top + (fons.height - IH * k) / 2;
      tx = x0 + pl[0] * IW * k - r.left;
      ty = y0 + pl[1] * IH * k - r.top;
      ample = pl[2] * IW * k * 0.55;
    }
    // (la nau fa 1,6 unitats d'ample; la distància perquè ocupi `ample` píxels)
    const d = THREE.MathUtils.clamp((1.5 * h) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * ample), 2, 12);
    this.camera.position.set(0, 1.05, 3.4).setLength(d);
    this.camera.lookAt(0, 0.1, 0);
    this.camera.setViewOffset(w, h, w / 2 - tx, h / 2 - ty, w, h);
  }

  private frame() {
    if (!this.obert) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const cv = $('hgcv') as HTMLCanvasElement;
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.renderer.setClearColor(0x000000, 0);
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    }
    const w = cv.clientWidth, h = cv.clientHeight;
    if (w && h) {
      if (cv.width !== Math.round(w * this.renderer.getPixelRatio())) this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.arrossega === null) this.gir += dt * 0.35;
      this.suport.rotation.y = this.gir;
      this.encaixa(cv, w, h);
      this.renderer.render(this.scene, this.camera);
    }
    requestAnimationFrame(() => this.frame());
  }
}

/** Una ombra suau i rodona (un degradat), per posar la nau a terra. */
function ombraTex(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,0.75)');
  r.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
