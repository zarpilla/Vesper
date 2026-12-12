/**
 * La qualitat gràfica del vol (la intro es queda com és, i de l'hangar només canvia `post`). Tres nivells, i què canvia
 * cada un:
 *  - `pixelRatio`: la resolució del dibuix (com a molt la de la pantalla);
 *  - `antialias`: les vores llises (només es pot canviar en obrir el joc: el renderer ja és fet);
 *  - `anisotropy`: el detall de les textures vistes de biaix (també en obrir el joc);
 *  - `particles`: quantes espurnes fan les explosions;
 *  - `glow`: la brillantor dels halos (llums, flames, raigs), que es dibuixen a sobre de tot i costen;
 *  - `fog`: fins on es veu a la superfície de les llunes (la boira hi arriba abans).
 *  - `post`: el postprocés (resplendor, racons foscos i color), només a l'alta; vegeu postproces.ts.
 *
 * Auto (per defecte): en començar, un nivell segons la gràfica; volant, si els fotogrames es queden per sota de 50 per
 * segon uns segons, baixa un nivell, i si van sobrats (58 o més) una bona estona, en puja un, amb una espera entre
 * canvis perquè no salti. El nivell es desa (`vesper.quality`) per a la propera vegada. Si se'n tria un de fix, no es
 * toca.
 */
import type * as THREE from 'three';

export type QualityLevel = 'low' | 'mid' | 'high';
export type QualityMode = 'auto' | QualityLevel;

export interface QualitySpec {
  pixelRatio: number;
  antialias: boolean;
  anisotropy: number;
  particles: number;
  glow: number;
  fog: number;
  post: boolean;
}

export const LEVELS: QualityLevel[] = ['low', 'mid', 'high'];

export const QUALITY: Record<QualityLevel, QualitySpec> = {
  low: { pixelRatio: 0.75, antialias: false, anisotropy: 1, particles: 0.4, glow: 0.6, fog: 0.6, post: false },
  mid: { pixelRatio: 1, antialias: true, anisotropy: 2, particles: 0.7, glow: 0.85, fog: 0.85, post: false },
  high: { pixelRatio: 1.5, antialias: true, anisotropy: 8, particles: 1, glow: 1, fog: 1, post: true },
};

const KEY = 'vesper.quality';
/** Cada quant es mira la mitjana (en segons), quantes finestres seguides calen per baixar o pujar, i l'espera. */
const WINDOW = 4, DOWN_AFTER = 2, UP_AFTER = 4, COOLDOWN = 20;
const LOW_FPS = 50, GOOD_FPS = 58;

/** Un primer nivell, sense haver mesurat res: pel nom de la gràfica (programari i integrades, més baix). */
function guess(renderer: THREE.WebGLRenderer): QualityLevel {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  if (/swiftshader|llvmpipe|software|softpipe/.test(name)) return 'low';
  if (/intel|mali|adreno|powervr|apple gpu|videocore/.test(name) || matchMedia('(pointer: coarse)').matches) return 'mid';
  return 'high';
}

class Quality {
  mode: QualityMode = 'auto';
  level: QualityLevel = 'high';
  /** El nivell amb què s'ha obert el joc (l'antialiàsing i l'anisotropia són els d'aquest). */
  readonly startLevel: QualityLevel;
  /** Quan canvia el nivell (per aplicar el que es pot canviar en marxa). */
  onChange: (() => void) | null = null;
  private frames = 0;
  private elapsed = 0;
  private low = 0;
  private good = 0;
  private wait = 0;
  private guessed = false;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { mode?: QualityMode; level?: QualityLevel } | null;
      if (s?.mode && (s.mode === 'auto' || LEVELS.includes(s.mode))) this.mode = s.mode;
      if (s?.level && LEVELS.includes(s.level)) {
        this.level = s.level;
        this.guessed = true;
      }
    } catch {
      /* res: per defecte */
    }
    if (this.mode !== 'auto') this.level = this.mode;
    this.startLevel = this.level;
  }

  get spec(): QualitySpec {
    return QUALITY[this.level];
  }

  /** Els valors que només es poden posar en obrir el joc (el renderer i les textures). */
  get startSpec(): QualitySpec {
    return QUALITY[this.startLevel];
  }

  /** La primera vegada, sense res desat: un nivell segons la gràfica. */
  firstGuess(renderer: THREE.WebGLRenderer) {
    if (this.guessed || this.mode !== 'auto') return;
    this.guessed = true;
    this.set(guess(renderer));
  }

  choose(mode: QualityMode) {
    this.mode = mode;
    this.wait = COOLDOWN;
    this.low = this.good = 0;
    this.set(mode === 'auto' ? this.level : mode);
  }

  private set(level: QualityLevel) {
    const changed = level !== this.level;
    this.level = level;
    try {
      localStorage.setItem(KEY, JSON.stringify({ mode: this.mode, level }));
    } catch {
      /* sense desar */
    }
    if (changed) this.onChange?.();
  }

  /** Cada fotograma de vol (de debò: no en pausa, ni a l'hangar), amb el temps real que ha passat. */
  measure(seconds: number) {
    if (this.mode !== 'auto' || seconds <= 0 || seconds > 0.5) return;
    this.wait = Math.max(0, this.wait - seconds);
    this.frames++;
    this.elapsed += seconds;
    if (this.elapsed < WINDOW) return;
    const fps = this.frames / this.elapsed;
    this.frames = 0;
    this.elapsed = 0;
    this.low = fps < LOW_FPS ? this.low + 1 : 0;
    this.good = fps >= GOOD_FPS ? this.good + 1 : 0;
    if (this.wait > 0) return;
    const i = LEVELS.indexOf(this.level);
    if (this.low >= DOWN_AFTER && i > 0) this.change(LEVELS[i - 1]!);
    else if (this.good >= UP_AFTER && i < LEVELS.length - 1) this.change(LEVELS[i + 1]!);
  }

  private change(level: QualityLevel) {
    this.low = this.good = 0;
    this.wait = COOLDOWN;
    this.set(level);
  }
}

export const quality = new Quality();
