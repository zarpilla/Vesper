/**
 * La intro i el final de la temporada: vídeos fets amb Blender (games/vesper/intro/blender/, `munta.py` →
 * game/intro/intro.mp4, i `munta.py --final` → game/final/final.mp4) amb el text de la narradora per sobre, com les
 * intros d'Aigua Verne i Ni un ou. El text és a game/text (`intro.*`, `final.*`) i diu en quin pla surt (el .json de
 * cada vídeo: quan comença i acaba cada pla). La música (el .ogg, la fan intro/musica.py i intro/musica_final.py a
 * mida dels plans) va amb el vídeo, i continua sota el títol del final. Es pot saltar (Esc, Espai, o el botó).
 */
import introUrl from '../../game/intro/intro.mp4?url';
import introJson from '../../game/intro/intro.json';
import musicUrl from '../../game/intro/intro.ogg?url';
import finalUrl from '../../game/final/final.mp4?url';
import finalJson from '../../game/final/final.json';
import finalMusicUrl from '../../game/final/final.ogg?url';
import encallada from '../../game/final2/encallada.jpg?url';
import apaga from '../../game/final2/apaga.jpg?url';
import comboi from '../../game/final2/comboi.jpg?url';
import mercat from '../../game/final2/mercat.jpg?url';
import { character, t } from './text';

interface Shot {
  id: string;
  t0: number;
  t1: number;
}

/** Un vídeo amb text: les línies diuen en quin pla, quan (segons des que comença el pla) i quant duren. */
interface Film {
  /** El vídeo; si no n'hi ha, `images`: una imatge quieta per a cada pla, amb un moviment lent. */
  video?: string;
  images?: Record<string, string>;
  /** Els crèdits de després del títol (claus de text: els noms de sota de cada feina van amb «.1»). */
  credits?: string[];
  /** L'últim missatge: sol, damunt del negre, amb el soroll d'una ràdio (qui parla i què diu). */
  message?: { who: string; lines: string[] };
  music: string;
  shots: { duration: number; shots: Shot[] };
  lines: { shot: string; a: number; lasts: number; text: string }[];
  /** Les claus del títol de després (el títol i la línia de sota) i del botó de saltar. */
  title: string;
  season: string;
  skip: string;
}

export const INTRO: Film = {
  video: introUrl,
  music: musicUrl,
  shots: introJson,
  lines: [
    { shot: 'system', a: 1.4, lasts: 4.0, text: 'intro.1' },
    { shot: 'moon', a: 0.8, lasts: 5.4, text: 'intro.2' },
    { shot: 'draga', a: 0.5, lasts: 4.6, text: 'intro.3' },
    { shot: 'moll', a: 1.0, lasts: 5.8, text: 'intro.4' },
    { shot: 'moll', a: 7.3, lasts: 4.2, text: 'intro.5' },
    { shot: 'moll', a: 12.0, lasts: 4.0, text: 'intro.6' },
  ],
  title: 'intro.title',
  season: 'intro.season',
  skip: 'ui.page.intro.skip',
};

/** El final de la temporada 1, en acabar «La gola» (i des del menú). */
export const FINAL: Film = {
  video: finalUrl,
  music: finalMusicUrl,
  shots: finalJson,
  lines: [
    { shot: 'mother', a: 1.0, lasts: 3.4, text: 'final.1' },
    { shot: 'mother', a: 4.6, lasts: 3.8, text: 'final.2' },
    { shot: 'rain', a: 0.8, lasts: 4.6, text: 'final.3' },
    { shot: 'arrive', a: 3.0, lasts: 4.5, text: 'final.4' },
  ],
  title: 'final.title',
  season: 'final.season',
  skip: 'ui.page.intro.skipFinal',
};

/**
 * El final de la temporada 2, en acabar «La ruta franca» (i des del menú; tasca 1201): quatre imatges, el títol, els
 * crèdits i, sol, el senyal d'Hèlix. Els plans i els textos són els mateixos que els de l'esborrany del vídeo
 * (intro/blender/temporada2.json): si el vídeo arriba, només cal canviar `images` per `video` i els temps dels plans.
 */
export const FINAL2: Film = {
  images: { encallada, apaga, comboi, mercat },
  music: finalMusicUrl,
  shots: {
    duration: 23,
    shots: [
      { id: 'encallada', t0: 0, t1: 5.5 },
      { id: 'apaga', t0: 5.5, t1: 10.5 },
      { id: 'comboi', t0: 10.5, t1: 16 },
      { id: 'mercat', t0: 16, t1: 23 },
    ],
  },
  lines: [
    { shot: 'encallada', a: 0.7, lasts: 4.5, text: 'final2.1' },
    { shot: 'apaga', a: 0.4, lasts: 4.3, text: 'final2.2' },
    { shot: 'comboi', a: 0.4, lasts: 4.8, text: 'final2.3' },
    { shot: 'mercat', a: 0.4, lasts: 2.8, text: 'final2.4' },
    { shot: 'mercat', a: 3.5, lasts: 3.2, text: 'final2.5' },
  ],
  title: 'final2.title',
  season: 'final2.season',
  skip: 'ui.page.intro.skipFinal',
  credits: ['final2.credits.game', 'final2.credits.world', 'final2.credits.tools', 'final2.credits.thanks'],
  message: { who: 'helix', lines: ['final2.helix.1', 'final2.helix.2', 'final2.helix.3'] },
};

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export class Intro {
  private readonly el = $('intro');
  private readonly video = $('introvideo') as HTMLVideoElement;
  private readonly sub = $('introtext');
  private readonly title = $('introtitle');
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: HTMLAudioElement | null = null;
  private raf = 0;
  private retry = 0;
  private finished = false;
  private onEnd: () => void = () => {};
  private film: Film = INTRO;
  private readonly slides = $('introslides');
  private readonly credits = $('introcredits');
  private readonly signal = $('introsignal');
  /** On és el film, si va amb imatges (segons), i l'últim pas (ms). */
  private clock = 0;
  private lastTick = 0;
  /** Per on va: el film (i el títol), els crèdits, o el missatge. */
  private stage: 'film' | 'credits' | 'message' = 'film';
  private timers: number[] = [];

  /** Fa la intro (o un altre vídeo: el final); `end` es crida quan s'acaba o se salta. */
  play(end: () => void, film: Film = INTRO) {
    this.onEnd = end;
    this.film = film;
    this.finished = false;
    this.el.classList.remove('hidden');
    this.sub.textContent = '';
    this.sub.classList.remove('on');
    this.title.classList.remove('on');
    $('introtitleh').textContent = t(film.title);
    $('introtitlep').textContent = t(film.season);
    $('introskip').textContent = t(film.skip);
    this.stage = 'film';
    this.clock = this.lastTick = 0;
    this.credits.classList.remove('on');
    this.signal.classList.remove('on');
    this.video.classList.toggle('hidden', !film.video);
    this.slides.classList.toggle('hidden', !film.images);
    this.slides.replaceChildren(
      ...Object.entries(film.images ?? {}).map(([id, src]) => {
        const i = new Image();
        i.src = src;
        i.alt = '';
        i.dataset.id = id;
        return i;
      }),
    );
    if (film.video) this.startVideo(film.video);
    else this.video.removeAttribute('src');
    document.addEventListener('visibilitychange', this.onVisible);
    this.so();
    addEventListener('keydown', this.onKey);
    $('introskip').onclick = () => this.skip();
    this.raf = requestAnimationFrame(this.tick);
  }

  private startVideo(src: string) {
    this.video.src = src;
    this.video.currentTime = 0;
    this.video.muted = true;
    this.video.onended = () => this.endTitle();
    // (si el navegador no el pot fer anar, el títol i prou; si l'atura per estalviar, p. ex. amb la pestanya amagada,
    // es reprèn quan es torna a veure)
    void this.video.play().catch((e: unknown) => {
      if ((e as { name?: string })?.name === 'NotSupportedError') this.endTitle();
    });
    this.video.onerror = () => this.endTitle();
  }

  /** Saltar: al missatge del final, si n'hi ha (que no es perdi), i si no, al joc. */
  private skip() {
    if (this.film.message && this.stage !== 'message') this.showMessage();
    else this.finish();
  }

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) this.skip();
    }
  };

  private readonly onVisible = () => {
    if (!this.finished && this.film.video && document.visibilityState === 'visible' && this.video.paused && !this.video.ended) void this.video.play().catch(() => {});
  };

  private readonly tick = () => {
    if (this.finished) return;
    const now = performance.now(), film = this.film;
    // (amb imatges, el rellotge del film és el de la pàgina; amb la pestanya amagada, s'atura)
    if (film.images) this.clock += Math.min(0.1, this.lastTick ? (now - this.lastTick) / 1000 : 0);
    this.lastTick = now;
    const tt = film.images ? this.clock : this.video.currentTime;
    if (film.images) {
      const cur = film.shots.shots.find((x) => tt >= x.t0 && tt < x.t1)?.id;
      for (const i of this.slides.children) (i as HTMLElement).classList.toggle('on', (i as HTMLElement).dataset.id === cur);
      if (tt >= film.shots.duration) return this.endTitle();
    }
    if (film.video && this.video.paused && !this.video.ended && performance.now() - this.retry > 1000) {
      this.retry = performance.now();
      void this.video.play().catch(() => {});
    }
    const plans = this.film.shots.shots;
    let text = '';
    for (const l of this.film.lines) {
      const p = plans.find((x) => x.id === l.shot);
      if (!p) continue;
      const t0 = p.t0 + l.a;
      if (tt >= t0 && tt < t0 + l.lasts) text = t(l.text);
    }
    if (text !== this.sub.dataset.text) {
      this.sub.dataset.text = text;
      if (text) this.sub.textContent = text;
      this.sub.classList.toggle('on', !!text);
    }
    // La música va amb el vídeo: si el vídeo s'atura, s'atura; si se'n separa, s'hi torna a posar.
    const m = this.music;
    if (film.images) {
      if (m?.paused && tt < 1) void m.play().catch(() => {});
    } else if (m && !this.video.ended) {
      if (this.video.paused) {
        if (!m.paused) m.pause();
      } else if (m.paused || Math.abs(m.currentTime - tt) > 0.3) {
        m.currentTime = tt;
        if (m.paused) void m.play().catch(() => {});
      }
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  /** La música, per l'AudioContext (per poder-la apagar suau en saltar la intro). */
  private so() {
    try {
      const ctx = (this.ctx = new AudioContext());
      const master = (this.master = ctx.createGain());
      master.gain.value = 0.8;
      master.connect(ctx.destination);
      if (ctx.state === 'suspended') void ctx.resume();
      const m = (this.music = new Audio(this.film.music));
      m.preload = 'auto';
      ctx.createMediaElementSource(m).connect(master);
    } catch {
      /* sense so */
    }
  }

  /** El títol, damunt del negre; després, el joc. */
  private endTitle() {
    if (this.finished || this.stage !== 'film') return;
    cancelAnimationFrame(this.raf);
    for (const i of this.slides.children) i.classList.remove('on');
    this.sub.classList.remove('on');
    this.title.classList.add('on');
    // La música ja hi porta el cop i l'acord del títol; si el vídeo no ha anat, que en soni el final.
    const m = this.music;
    const dur = this.film.shots.duration;
    if (m && (m.paused || m.currentTime < dur - 7)) {
      m.currentTime = dur;
      void m.play().catch(() => {});
    }
    // El títol dura fins que s'acaba la música (que ja hi porta la cua del títol), perquè no la talli.
    const cua = m && Number.isFinite(m.duration) ? m.duration - m.currentTime : 0;
    this.later(() => (this.film.credits ? this.showCredits() : this.finish()), Math.max(4200, cua * 1000 + 200));
  }

  private later(f: () => void, ms: number) {
    this.timers.push(window.setTimeout(f, ms));
  }

  private clearTimers() {
    for (const x of this.timers) clearTimeout(x);
    this.timers = [];
  }

  /** Els crèdits: cada feina i qui l'ha feta, damunt del negre. */
  private showCredits() {
    this.stage = 'credits';
    this.title.classList.remove('on');
    this.credits.replaceChildren(
      ...(this.film.credits ?? []).flatMap((k) => {
        const h = document.createElement('h2'), p = document.createElement('p');
        h.textContent = t(`${k}.0`);
        p.textContent = t(`${k}.1`);
        return [h, p];
      }),
    );
    this.later(() => this.credits.classList.add('on'), 900);
    this.later(() => this.credits.classList.remove('on'), 10500);
    this.later(() => (this.film.message ? this.showMessage() : this.finish()), 12000);
  }

  /** El missatge: sol, damunt del negre. Una línia darrere l'altra, amb el soroll d'una ràdio que no s'agafa bé. */
  private showMessage() {
    this.clearTimers();
    cancelAnimationFrame(this.raf);
    this.stage = 'message';
    for (const i of this.slides.children) i.classList.remove('on');
    this.sub.classList.remove('on');
    this.title.classList.remove('on');
    this.credits.classList.remove('on');
    $('introskip').textContent = t('ui.page.intro.skipMessage');
    const ctx = this.ctx, m = this.music;
    if (ctx && this.master) this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
    this.later(() => m?.pause(), 1500);
    const { who, lines } = this.film.message!;
    const h = document.createElement('b');
    h.textContent = character(who)?.name ?? who;
    const ps = lines.map((k) => {
      const p = document.createElement('p');
      p.textContent = t(k);
      return p;
    });
    this.signal.replaceChildren(h, ...ps);
    this.later(() => {
      this.signal.classList.add('on');
      this.static(3.2 * lines.length + 3);
    }, 2200);
    ps.forEach((p, i) => this.later(() => p.classList.add('on'), 3200 + i * 3200));
    this.later(() => this.signal.classList.remove('on'), 3200 + lines.length * 3200 + 2600);
    this.later(() => this.finish(), 3200 + lines.length * 3200 + 4200);
  }

  /** El soroll d'una ràdio lluny: ve i se'n va, uns segons. */
  private static(seconds: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 0.8;
    src.connect(band).connect(g).connect(ctx.destination);
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0, t0);
    for (let k = 0; k < seconds; k += 0.8) g.gain.linearRampToValueAtTime(0.015 + Math.random() * 0.05, t0 + 0.4 + k);
    g.gain.linearRampToValueAtTime(0, t0 + seconds);
    src.start();
    src.stop(t0 + seconds + 0.1);
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.clearTimers();
    cancelAnimationFrame(this.raf);
    removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.onVisible);
    this.video.onerror = null;
    this.video.pause();
    this.el.classList.add('hidden');
    const m = this.music;
    if (this.ctx && this.master) {
      const ctx = this.ctx;
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      window.setTimeout(() => {
        m?.pause();
        void ctx.close();
      }, 1500);
    } else m?.pause();
    this.ctx = null;
    this.music = null;
    this.onEnd();
  }
}
