/**
 * La intro: un vídeo fet amb Blender (games/vesper/intro/blender/, `munta.py` → game/intro/intro.mp4) amb el text de
 * la narradora per sobre, com les intros d'Aigua Verne i Ni un ou. El text és a game/textos (`intro.*`) i diu en quin
 * pla surt (game/intro/intro.json: quan comença i acaba cada pla). La música (game/intro/intro.ogg, la fa
 * intro/musica.py a mida dels plans) va amb el vídeo, i continua sota el títol del final. Es pot saltar (Esc, Espai,
 * o el botó).
 */
import introUrl from '../../game/intro/intro.mp4?url';
import introJson from '../../game/intro/intro.json';
import musicUrl from '../../game/intro/intro.ogg?url';
import { t } from './text';

interface Shot {
  id: string;
  t0: number;
  t1: number;
}

/** Les línies: en quin pla, quan (segons des que comença el pla) i quant duren. */
const LINES: { shot: string; a: number; lasts: number; text: string }[] = [
  { shot: 'system', a: 1.4, lasts: 4.0, text: 'intro.1' },
  { shot: 'moon', a: 0.8, lasts: 5.4, text: 'intro.2' },
  { shot: 'draga', a: 0.5, lasts: 4.6, text: 'intro.3' },
  { shot: 'moll', a: 1.0, lasts: 5.8, text: 'intro.4' },
  { shot: 'moll', a: 7.3, lasts: 4.2, text: 'intro.5' },
  { shot: 'moll', a: 12.0, lasts: 4.0, text: 'intro.6' },
];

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

  /** Fa la intro; `end` es crida quan s'acaba o se salta. */
  play(end: () => void) {
    this.onEnd = end;
    this.finished = false;
    this.el.classList.remove('hidden');
    this.sub.textContent = '';
    this.sub.classList.remove('on');
    this.title.classList.remove('on');
    $('introtitleh').textContent = t('intro.title');
    $('introtitlep').textContent = t('intro.season');
    this.video.src = introUrl;
    this.video.currentTime = 0;
    this.video.muted = true;
    this.video.onended = () => this.endTitle();
    // (si el navegador no el pot fer anar, el títol i prou; si l'atura per estalviar, p. ex. amb la pestanya amagada,
    // es reprèn quan es torna a veure)
    void this.video.play().catch((e: unknown) => {
      if ((e as { name?: string })?.name === 'NotSupportedError') this.endTitle();
    });
    this.video.onerror = () => this.endTitle();
    document.addEventListener('visibilitychange', this.onVisible);
    this.so();
    addEventListener('keydown', this.onKey);
    $('introskip').onclick = () => this.finish();
    this.raf = requestAnimationFrame(this.tick);
  }

  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      this.finish();
    }
  };

  private readonly onVisible = () => {
    if (!this.finished && document.visibilityState === 'visible' && this.video.paused && !this.video.ended) void this.video.play().catch(() => {});
  };

  private readonly tick = () => {
    if (this.finished) return;
    const tt = this.video.currentTime;
    if (this.video.paused && !this.video.ended && performance.now() - this.retry > 1000) {
      this.retry = performance.now();
      void this.video.play().catch(() => {});
    }
    const plans = (introJson as { shots: Shot[] }).shots;
    let text = '';
    for (const l of LINES) {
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
    if (m && !this.video.ended) {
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
      const m = (this.music = new Audio(musicUrl));
      m.preload = 'auto';
      ctx.createMediaElementSource(m).connect(master);
    } catch {
      /* sense so */
    }
  }

  /** El títol, damunt del negre; després, el joc. */
  private endTitle() {
    if (this.finished) return;
    this.sub.classList.remove('on');
    this.title.classList.add('on');
    // La música ja hi porta el cop i l'acord del títol; si el vídeo no ha anat, que en soni el final.
    const m = this.music;
    if (m && (m.paused || m.currentTime < 30)) {
      m.currentTime = (introJson as { duration: number }).duration;
      void m.play().catch(() => {});
    }
    window.setTimeout(() => this.finish(), 4200);
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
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
