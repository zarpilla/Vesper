/**
 * La intro: un vídeo fet amb Blender (games/vesper/intro/blender/, `munta.py` → game/intro/intro.mp4) amb el text de
 * la narradora per sobre, com les intros d'Aigua Verne i Ni un ou. El text és a game/textos (`intro.*`) i diu en quin
 * pla surt (game/intro/intro.json: quan comença i acaba cada pla). El so és sintetitzat aquí (un pad greu i el vent
 * de Terra-2), sense fitxers. Al final, el títol. Es pot saltar (Esc, Espai, o el botó).
 */
import introUrl from '../../game/intro/intro.mp4?url';
import introJson from '../../game/intro/intro.json';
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
  { shot: 'pilot', a: 0.6, lasts: 4.2, text: 'intro.5' },
  { shot: 'pilot', a: 5.0, lasts: 3.6, text: 'intro.6' },
];

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export class Intro {
  private readonly el = $('intro');
  private readonly video = $('introvideo') as HTMLVideoElement;
  private readonly sub = $('introtext');
  private readonly title = $('introtitle');
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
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
    // El vent puja al hangar, i baixa a l'espai.
    const leave = plans.find((x) => x.id === 'moll');
    if (this.ctx && this.vent && leave) {
      const v = tt > leave.t0 - 0.5 ? 0.16 : 0.03;
      this.vent.gain.setTargetAtTime(v, this.ctx.currentTime, 0.8);
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private vent: GainNode | null = null;

  /** El so: dos acords greus que respiren, i un soroll filtrat (el vent i la pols). */
  private so() {
    try {
      const ctx = (this.ctx = new AudioContext());
      const master = (this.master = ctx.createGain());
      master.gain.value = 0;
      master.gain.linearRampToValueAtTime(0.5, ctx.currentTime + 3);
      master.connect(ctx.destination);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      lp.Q.value = 0.7;
      lp.connect(master);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 260;
      lfo.connect(lfoG).connect(lp.frequency);
      lfo.start();
      for (const [f, det] of [[55, -6], [55, 7], [82.4, 0], [110, 4], [164.8, -3]] as const) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.value = f > 100 ? 0.035 : 0.06;
        o.connect(g).connect(lp);
        o.start();
      }
      const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = n;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      const vg = (this.vent = ctx.createGain());
      vg.gain.value = 0.03;
      src.connect(bp).connect(vg).connect(master);
      src.start();
    } catch {
      /* sense so */
    }
  }

  /** El títol, damunt del negre; després, el joc. */
  private endTitle() {
    if (this.finished) return;
    this.sub.classList.remove('on');
    this.title.classList.add('on');
    if (this.ctx && this.master) {
      // Un cop greu en sortir el títol.
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(70, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(32, ctx.currentTime + 2.5);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.6, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3);
      o.connect(g).connect(this.master);
      o.start();
      o.stop(ctx.currentTime + 3.2);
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
    if (this.ctx && this.master) {
      const ctx = this.ctx;
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
      window.setTimeout(() => void ctx.close(), 1500);
    }
    this.ctx = null;
    this.onEnd();
  }
}
