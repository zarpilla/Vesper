/** La interfície damunt del 3D: tot és HTML, així es llegeix bé a qualsevol mida i es tradueix fàcil. */
import * as THREE from 'three';
import { percent } from './aigua';
import { t } from './text';

/** Un temps en m:ss. */
function mmss(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export interface Marker {
  pos: THREE.Vector3;
  label: string;
  cls: string;
}

export class Hud {
  private readonly objText = $('objtext');
  private readonly obj = $('obj');
  private readonly rname = $('rname');
  private readonly rtext = $('rtext');
  private readonly radioBox = $('radio');
  private readonly beaconbar = $('beaconbar');
  private readonly beaconpct = $('beaconpct');
  private readonly shield = $('b-shield');
  private readonly hull = $('b-hull');
  private readonly boost = $('b-turbo');
  private readonly water = $('b-water');
  private readonly waterPct = $('waterpct');
  private readonly waterRow = $('r-water');
  private readonly speed = $('speed');
  private readonly gas = $('gas');
  private readonly cross = $('crosshair');
  private readonly reticle = $('reticle');
  private readonly promptEl = $('prompt');
  private readonly bannerEl = $('banner');
  private readonly vignette = $('vignette');
  private readonly markersEl = $('markers');
  private readonly pool: HTMLElement[] = [];
  private readonly v = new THREE.Vector3();
  private readonly clockBox = $('clock');
  private readonly clockTotal = $('clocktotal');
  private readonly clockLeg = $('clockleg');
  private readonly clockLegRow = $('clocklegrow');

  /** Els cronòmetres: el total de la missió i el del tram amb límit (en vermell si s'hi passa). null: amagats. */
  clock(total: number | null, leg: { time: number; limit: number; running: boolean } | null) {
    this.clockBox.classList.toggle('hidden', total === null);
    if (total === null) return;
    this.clockTotal.textContent = mmss(total);
    this.clockLegRow.classList.toggle('hidden', !leg);
    if (!leg) return;
    this.clockLeg.textContent = `${mmss(leg.time)} / ${mmss(leg.limit)}`;
    this.clockLegRow.classList.toggle('late', leg.time > leg.limit);
    this.clockLegRow.classList.toggle('idle', !leg.running && leg.time === 0);
  }

  private objTimer = 0;

  /** L'objectiu, sencer uns segons; després, al mòbil, es queda en una línia (`.min`, a style.css). Un toc el torna a obrir. */
  openObjective() {
    this.obj.classList.remove('min');
    clearTimeout(this.objTimer);
    this.objTimer = window.setTimeout(() => {
      this.obj.classList.add('min');
      this.placePrompt();
    }, 6000);
  }

  objective(text: string | null) {
    this.obj.classList.toggle('hidden', !text);
    if (text) {
      if (this.objText.textContent !== text || this.obj.classList.contains('hidden')) this.openObjective();
      this.objText.textContent = text;
      this.obj.classList.remove('flash');
      void this.obj.offsetWidth;
      this.obj.classList.add('flash');
    }
    this.placePrompt();
  }

  radio(name: string | null, color = '', text = '') {
    this.radioBox.classList.toggle('hidden', !name);
    if (!name) return;
    this.rname.textContent = name;
    this.rname.style.color = color;
    this.radioBox.style.borderColor = color;
    this.radioBox.style.setProperty('--who', color);
    this.rtext.textContent = text;
    // (al mòbil, l'avís es posa just a sobre de la ràdio, faci les línies que faci)
    this.radioBox.parentElement!.style.setProperty('--radio-h', `${this.radioBox.offsetHeight}px`);
  }

  /** L'ona de dalt a la dreta es mou mentre la línia «sona» (com a la ràdio de l'hangar). */
  speaking(on: boolean) {
    this.radioBox.classList.toggle('speaking', on);
  }

  bars(shield: number, hull: number, boost: number, speed: number, gas: number) {
    this.shield.style.width = `${shield * 100}%`;
    this.hull.style.width = `${hull * 100}%`;
    this.hull.classList.toggle('low', hull < 0.35);
    this.boost.style.width = `${boost * 100}%`;
    this.speed.textContent = `${Math.round(speed)}`;
    this.gas.style.height = `${gas * 100}%`;
  }

  private readonly hudEl = $('hud');
  private readonly arcShield = $('a-shield');
  private readonly arcHull = $('a-hull');
  private readonly arcSpeed = $('a-speed');

  /** La vista del casc: els arcs de l'escut i el buc al voltant de la mira. */
  helmet(on: boolean) {
    this.hudEl.classList.toggle('helmet', on);
  }

  /** L'escut i el buc (0–1) en els arcs de la mira, i la velocitat a sota (només es veuen a la vista del casc). */
  arcs(shield: number, hull: number, speed: number) {
    const part = (v: number) => `${Math.max(0, Math.min(1, v)).toFixed(3)} 1`;
    this.arcShield.setAttribute('stroke-dasharray', part(shield));
    this.arcHull.setAttribute('stroke-dasharray', part(hull));
    this.arcHull.classList.toggle('low', hull < 0.35);
    this.arcSpeed.textContent = t('ui.game.view.speed', { speed: Math.round(speed) });
  }

  /** L'aigua del dipòsit (0–1), o null si aquí no es gasta (el simulador, les primeres missions): no es veu. */
  waterBar(part: number | null) {
    this.waterRow.classList.toggle('hidden', part === null);
    if (part === null) return;
    this.water.style.width = `${part * 100}%`;
    this.water.classList.toggle('low', part <= 0.1);
    this.waterPct.classList.toggle('low', part <= 0.1);
    const pct = `${percent(part)}%`;
    if (this.waterPct.textContent !== pct) this.waterPct.textContent = pct;
  }

  /** L'escàner: el text i com d'a prop (0–1); null l'amaga. `hot`: ja hi ets (o ja s'escolta). */
  scanner(text: string | null, k = 0, hot = false) {
    const box = $('scanbox');
    box.classList.toggle('hidden', text === null);
    if (text === null) return;
    box.classList.toggle('hot', hot);
    $('scanlabel').textContent = text;
    ($('scanbar').style.width = `${Math.round(Math.max(0, Math.min(1, k)) * 100)}%`);
  }

  far(light: number) {
    this.beaconbar.style.width = `${light}%`;
    this.beaconbar.classList.toggle('low', light < 35);
    this.beaconbar.closest('#beaconbox')?.classList.toggle('out', light < 1);
    this.beaconpct.textContent = `${Math.round(light)}%`;
  }

  /** Posa un element a la posició de pantalla d'un punt 3D. Torna si és visible. */
  private project(p: THREE.Vector3, cam: THREE.Camera, w: number, h: number): { x: number; y: number; at: boolean } {
    this.v.copy(p).project(cam);
    let x = (this.v.x + 1) / 2 * w, y = (1 - this.v.y) / 2 * h;
    const behind = this.v.z > 1;
    if (behind) {
      x = w - x;
      y = h - y;
    }
    const m = 36;
    const at = !behind && x > m && x < w - m && y > m && y < h - m;
    if (!at) {
      let dx = x - w / 2, dy = y - h / 2;
      if (behind && Math.hypot(dx, dy) < 1) dy = 1;
      const s = Math.min((w / 2 - m) / Math.abs(dx || 1e-6), (h / 2 - m) / Math.abs(dy || 1e-6));
      x = w / 2 + dx * s;
      y = h / 2 + dy * s;
    }
    return { x, y, at };
  }

  markers(list: Marker[], cam: THREE.Camera, from: THREE.Vector3, w: number, h: number) {
    while (this.pool.length < list.length) {
      const d = document.createElement('div');
      d.className = 'mk';
      d.innerHTML = '<i></i><span></span>';
      this.markersEl.appendChild(d);
      this.pool.push(d);
    }
    // Les etiquetes no es poden trepitjar: la de la destinació va primer, i les altres que la toquin baixen una línia.
    const placed: { x: number; y: number; w: number }[] = [];
    const order = list.map((_, i) => i).sort((a, b) => Number(list[b]!.cls === 'destination') - Number(list[a]!.cls === 'destination'));
    this.pool.forEach((d, i) => {
      if (!list[i]) d.style.display = 'none';
    });
    for (const i of order) {
      const d = this.pool[i]!, m = list[i]!;
      const r = this.project(m.pos, cam, w, h);
      d.style.display = '';
      d.className = `mk ${m.cls}${r.at ? '' : ' edge'}`;
      d.style.transform = `translate(${r.x}px, ${r.y}px)`;
      const dist = Math.round(from.distanceTo(m.pos));
      // A la vora només hi ha lloc per a la fletxa; el nom, només el del far i el de la nau que t'espera (perquè no s'hi trepitgin).
      const text = r.at ? t('ui.world.hud.markerDistance', { label: m.label, dist }) : m.cls === 'beacon' || m.cls === 'home' ? m.label : '';
      const span = d.lastChild as HTMLElement;
      span.textContent = text;
      // (a la vora dreta, el nom va a l'esquerra de la marca: a l'altra banda quedaria fora de la pantalla)
      d.classList.toggle('flip', !r.at && !!text && r.x > w - 48 - text.length * 8);
      let dy = 0;
      if (text) {
        const lw = text.length * 7 + 12;
        while (placed.some((q) => r.x < q.x + q.w && q.x < r.x + lw && Math.abs(r.y + dy - q.y) < 16) && dy < 160) dy += 16;
        placed.push({ x: r.x, y: r.y + dy, w: lw });
      }
      span.style.top = dy ? `${dy - 9}px` : '';
    }
  }

  crosshair(p: THREE.Vector3, cam: THREE.Camera, w: number, h: number, locked: boolean) {
    const r = this.project(p, cam, w, h);
    this.cross.style.transform = `translate(${r.x}px, ${r.y}px)`;
    this.cross.classList.toggle('lock', locked);
  }

  private readonly pro = $('prograde');

  /**
   * On va la nau de debò (un punt endavant en la direcció de la velocitat), en vol lliure: amb la deriva, no és on
   * apunta el morro. `retro`: la nau va enrere. null, s'amaga.
   */
  prograde(p: THREE.Vector3 | null, cam: THREE.Camera, w: number, h: number, retro = false) {
    this.pro.classList.toggle('hidden', !p);
    if (!p) return;
    const r = this.project(p, cam, w, h);
    this.pro.style.transform = `translate(${r.x}px, ${r.y}px)`;
    this.pro.classList.toggle('edge', !r.at);
    this.pro.classList.toggle('retro', retro);
  }

  private readonly scanEl = $('scan');

  /**
   * L'escàner del raig paralitzant: la línia vertical (`x`, en píxels) i l'horitzontal (`y`), i el requadre de la guarda
   * (`box`); `phase` 'x' (busca), 'y' (ja l'ha trobat per l'eix X) o 'lock' (fixada). Sense res, s'amaga.
   */
  scan(s: { phase: 'x' | 'y' | 'lock'; x: number; y: number; box: { x: number; y: number } | null } | null) {
    this.scanEl.classList.toggle('hidden', !s);
    if (!s) return;
    this.scanEl.classList.toggle('y', s.phase === 'y');
    this.scanEl.classList.toggle('lock', s.phase === 'lock');
    const [sx, sy, b] = this.scanEl.children as unknown as HTMLElement[];
    sx!.style.transform = `translateX(${s.x}px)`;
    sy!.style.transform = `translateY(${s.y}px)`;
    sy!.style.display = s.phase === 'x' ? 'none' : '';
    if (s.box) {
      b!.style.setProperty('--bx', `${s.box.x}px`);
      b!.style.setProperty('--by', `${s.box.y}px`);
      b!.style.transform = `translate(${s.box.x}px, ${s.box.y}px)`;
    }
  }

  mouseReticle(x: number | null, y = 0) {
    this.reticle.style.display = x === null ? 'none' : '';
    if (x !== null) this.reticle.style.transform = `translate(${x}px, ${y}px)`;
  }

  private promptText: string | null = null;

  prompt(text: string | null) {
    if (text === this.promptText) return;
    this.promptText = text;
    this.promptEl.classList.toggle('hidden', !text);
    if (text) this.promptEl.textContent = text;
    this.placePrompt();
  }

  /** Si el rètol del mig de dalt trepitja l'objectiu (un objectiu llarg, un rètol llarg), el rètol baixa per sota. */
  private placePrompt() {
    const p = this.promptEl;
    p.style.top = '';
    if (!this.promptText || this.obj.classList.contains('hidden')) return;
    const a = p.getBoundingClientRect(), o = this.obj.getBoundingClientRect();
    if (a.left < o.right + 8 && a.top < o.bottom + 8 && a.bottom > o.top) p.style.top = `${Math.round(o.bottom + 10)}px`;
  }

  banner(text: string | null) {
    this.bannerEl.classList.toggle('hidden', !text);
    if (text) this.bannerEl.textContent = text;
  }

  hurt() {
    this.vignette.classList.remove('hit');
    void this.vignette.offsetWidth;
    this.vignette.classList.add('hit');
  }

  hitConfirm() {
    this.cross.classList.remove('hit');
    void this.cross.offsetWidth;
    this.cross.classList.add('hit');
  }
}
