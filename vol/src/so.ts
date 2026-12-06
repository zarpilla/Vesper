/**
 * El so, tot sintetitzat amb Web Audio (cap fitxer): el motor de la Gavina, el turbo i el creuer, la tensió quan et
 * cacen, i els efectes (anells, peces, trets de les guardes, cops, xocs, alarma, ràdio, vàlvules, la mànega...).
 *
 * El navegador no deixa sonar res fins que la persona toca alguna cosa: `desperta()` es crida a cada tecla o clic.
 * `N` (o el botó de la pausa) l'apaga i l'encén; es guarda a `vesper.so`.
 */

const KEY = 'vesper.so';

/** El que sona contínuament, a cada pas del joc. */
export interface Continu {
  /** El gas (0..1) i la velocitat (en m/s). */
  gas: number;
  vel: number;
  turbo: boolean;
  creuer: boolean;
  /** Acoblada a la mànega: passa l'aire. */
  aire: boolean;
  /** 0..1: com d'a prop et cacen (les guardes que et busquen). */
  tensio: number;
}

export class So {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private soroll!: AudioBuffer;
  private motor: { o1: OscillatorNode; o2: OscillatorNode; sub: OscillatorNode; filt: BiquadFilterNode; g: GainNode; buf: BiquadFilterNode; bg: GainNode; cre: OscillatorNode; cg: GainNode; aire: BiquadFilterNode; ag: GainNode; ten: OscillatorNode; tg: GainNode; tlfo: GainNode } | null = null;
  private ultim = new Map<string, number>();
  muted = localStorage.getItem(KEY) === '0';

  /** Crea (o reprèn) l'àudio: cal un gest de la persona. */
  desperta() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.sfx = ctx.createGain();
      this.sfx.connect(this.master);
      this.soroll = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.soroll.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.creaMotor();
    }
    if (this.ctx.state === 'suspended' && !this.pausat) void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(KEY, this.muted ? '0' : '1');
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05);
    return this.muted;
  }

  private pausat = false;
  pausa(on: boolean) {
    this.pausat = on;
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private loopSoroll(): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.soroll;
    s.loop = true;
    s.start();
    return s;
  }

  private creaMotor() {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.value = 0;
    const filt = c.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 300;
    filt.Q.value = 2;
    const o1 = c.createOscillator(), o2 = c.createOscillator(), sub = c.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    sub.type = 'sine';
    const og = c.createGain();
    og.gain.value = 0.25;
    o1.connect(og);
    o2.connect(og);
    og.connect(filt);
    sub.connect(filt);
    filt.connect(g).connect(this.master);
    // L'empenta: soroll filtrat (més fort amb el gas i el turbo).
    const buf = c.createBiquadFilter();
    buf.type = 'bandpass';
    buf.frequency.value = 400;
    buf.Q.value = 0.8;
    const bg = c.createGain();
    bg.gain.value = 0;
    this.loopSoroll().connect(buf).connect(bg).connect(this.master);
    // El creuer: un to alt que tremola.
    const cre = c.createOscillator();
    cre.type = 'triangle';
    cre.frequency.value = 330;
    const cg = c.createGain();
    cg.gain.value = 0;
    const lfo = c.createOscillator();
    lfo.frequency.value = 5.5;
    const lg = c.createGain();
    lg.gain.value = 6;
    lfo.connect(lg).connect(cre.frequency);
    cre.connect(cg).connect(this.master);
    // L'aire per la mànega: un xiulet de soroll agut.
    const aire = c.createBiquadFilter();
    aire.type = 'bandpass';
    aire.frequency.value = 2400;
    aire.Q.value = 3;
    const ag = c.createGain();
    ag.gain.value = 0;
    this.loopSoroll().connect(aire).connect(ag).connect(this.master);
    // La tensió: un to greu que batega com un cor.
    const ten = c.createOscillator();
    ten.type = 'sine';
    ten.frequency.value = 52;
    const tg = c.createGain();
    tg.gain.value = 0;
    const tmod = c.createGain();
    tmod.gain.value = 0;
    const tl = c.createOscillator();
    tl.type = 'square';
    tl.frequency.value = 1.15;
    const tlfo = c.createGain();
    tlfo.gain.value = 0;
    tl.connect(tlfo).connect(tmod.gain);
    ten.connect(tmod).connect(tg).connect(this.master);
    tmod.gain.value = 0.5;
    for (const o of [o1, o2, sub, cre, lfo, ten, tl]) o.start();
    this.motor = { o1, o2, sub, filt, g, buf, bg, cre, cg, aire, ag, ten, tg, tlfo };
  }

  /** A cada pas: el motor, el creuer, l'aire i la tensió (null: silenci, fora del vol). */
  continu(e: Continu | null) {
    const m = this.motor, c = this.ctx;
    if (!m || !c) return;
    const t = c.currentTime, k = 0.12;
    if (!e) {
      for (const g of [m.g, m.bg, m.cg, m.ag, m.tg]) g.gain.setTargetAtTime(0, t, 0.2);
      return;
    }
    const v = Math.min(1, e.vel / 160);
    const f = 38 + e.gas * 26 + v * 22 + (e.turbo ? 18 : 0);
    m.o1.frequency.setTargetAtTime(f, t, k);
    m.o2.frequency.setTargetAtTime(f * 1.012, t, k);
    m.sub.frequency.setTargetAtTime(f / 2, t, k);
    m.filt.frequency.setTargetAtTime(180 + e.gas * 500 + (e.turbo ? 700 : 0), t, k);
    m.g.gain.setTargetAtTime(e.creuer ? 0.08 : 0.1 + e.gas * 0.1, t, k);
    m.buf.frequency.setTargetAtTime(300 + e.gas * 500 + (e.turbo ? 900 : 0), t, k);
    m.bg.gain.setTargetAtTime(e.creuer ? 0.05 : e.gas * 0.06 + (e.turbo ? 0.12 : 0), t, k);
    m.cg.gain.setTargetAtTime(e.creuer ? 0.035 : 0, t, 0.4);
    m.ag.gain.setTargetAtTime(e.aire ? 0.07 : 0, t, 0.15);
    m.tg.gain.setTargetAtTime(e.tensio * 0.35, t, 0.5);
    m.tlfo.gain.setTargetAtTime(e.tensio * 0.5, t, 0.5);
    m.ten.frequency.setTargetAtTime(48 + e.tensio * 10, t, 0.5);
  }

  // ─── Els efectes ──────────────────────────────────────────────────────────────

  /** Si un efecte ha sonat fa menys de `s` segons, no torna a sonar (p. ex. els xocs, un rere l'altre). */
  private prou(id: string, s: number) {
    const now = performance.now() / 1000;
    if (now - (this.ultim.get(id) ?? -99) < s) return true;
    this.ultim.set(id, now);
    return false;
  }

  private sortida(gain: number, pan = 0): AudioNode {
    const c = this.ctx!;
    const g = c.createGain();
    g.gain.value = gain;
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p).connect(this.sfx);
    } else g.connect(this.sfx);
    return g;
  }

  /** Un to amb envolupant: `de` → `a` Hz durant `dur` segons. */
  private to(de: number, a: number, dur: number, type: OscillatorType, gain: number, at = 0, pan = 0) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(de, t);
    if (a !== de) o.frequency.exponentialRampToValueAtTime(Math.max(1, a), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + Math.min(0.012, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sortida(gain, pan));
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Un esclat de soroll filtrat (`de` → `a` Hz). */
  private esclat(de: number, a: number, dur: number, type: BiquadFilterType, gain: number, at = 0, pan = 0, q = 1) {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.soroll;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(de, t);
    if (a !== de) f.frequency.exponentialRampToValueAtTime(Math.max(20, a), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + Math.min(0.01, dur / 5));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sortida(gain, pan));
    s.start(t, Math.random());
    s.stop(t + dur + 0.05);
  }

  /** Has passat un anell: dues notes que pugen. */
  anell() {
    this.to(660, 660, 0.18, 'sine', 0.22);
    this.to(990, 990, 0.35, 'sine', 0.2, 0.07);
    this.to(1980, 1980, 0.3, 'sine', 0.05, 0.07);
  }

  /** Massa de pressa: l'anell no compta. */
  anellRapid() {
    if (this.prou('rapid', 1.2)) return;
    this.to(220, 180, 0.25, 'square', 0.08);
    this.to(220, 180, 0.25, 'square', 0.08, 0.3);
  }

  /** Una peça recollida: un arpegi brillant. */
  peca() {
    [880, 1109, 1319, 1760].forEach((f, i) => this.to(f, f, 0.22, 'triangle', 0.14, i * 0.045));
  }

  /** Un tret d'una guarda: a `dist` metres, `pan` (−1 esquerra, 1 dreta). */
  tret(dist: number, pan: number) {
    const k = 1 - dist / 900;
    if (k <= 0) return;
    this.to(1400, 220, 0.16, 'sawtooth', 0.07 * k * k, 0, pan);
    this.esclat(3000, 800, 0.08, 'highpass', 0.05 * k * k, 0, pan);
  }

  /** T'han tocat. */
  cop() {
    this.esclat(1800, 300, 0.25, 'bandpass', 0.35, 0, 0, 1.5);
    this.to(120, 50, 0.3, 'sine', 0.4);
  }

  /** Has xocat (contra una roca, una paret): `fort` si fa mal. */
  xoc(fort: boolean) {
    if (this.prou('xoc', fort ? 0.3 : 0.5)) return;
    this.to(fort ? 90 : 140, 40, fort ? 0.4 : 0.2, 'sine', fort ? 0.55 : 0.18);
    this.esclat(fort ? 900 : 600, 120, fort ? 0.35 : 0.15, 'lowpass', fort ? 0.4 : 0.12);
  }

  /** Una explosió (una nau que cau), a `dist` metres. */
  explosio(dist: number) {
    const k = Math.max(0.15, 1 - dist / 1500);
    this.esclat(1400, 60, 1.4, 'lowpass', 0.6 * k);
    this.to(70, 30, 1.0, 'sine', 0.5 * k);
  }

  /** Una patrulla t'ha vist. */
  alarma() {
    for (let i = 0; i < 3; i++) {
      this.to(880, 880, 0.16, 'square', 0.06, i * 0.36);
      this.to(660, 660, 0.16, 'square', 0.06, i * 0.36 + 0.18);
    }
  }

  /** Una línia nova a la ràdio: el clic i una mica d'estàtica. */
  radio() {
    if (this.prou('radio', 0.3)) return;
    this.to(1800, 1800, 0.03, 'square', 0.05);
    this.esclat(3500, 2500, 0.14, 'bandpass', 0.06, 0.01, 0, 2);
  }

  /** Una feina feta amb E (una vàlvula: l'aire que surt amb un xiulet; la resta, un clac). */
  feina(valvula: boolean) {
    this.to(300, 300, 0.06, 'square', 0.1);
    if (valvula) {
      this.esclat(500, 4000, 0.5, 'bandpass', 0.18, 0.05, 0, 2);
      this.esclat(4000, 1500, 1.8, 'bandpass', 0.12, 0.5, 0, 2);
    } else this.to(600, 900, 0.15, 'triangle', 0.12, 0.05);
  }

  /** El far torna a fer llum. */
  far() {
    [392, 523, 659, 784].forEach((f, i) => this.to(f, f, 1.2, 'sine', 0.12, i * 0.12));
  }

  /** Tapes l'embut d'una xucladora: un xof d'escuma. */
  tapa() {
    this.esclat(2000, 300, 0.7, 'lowpass', 0.3);
    this.to(180, 90, 0.3, 'sine', 0.25, 0.05);
  }

  /** La mànega s'enganxa (o la nau toca la plataforma): un clonc metàl·lic. */
  acobla() {
    this.to(220, 200, 0.5, 'triangle', 0.25);
    this.to(331, 300, 0.4, 'triangle', 0.12);
    this.esclat(1200, 400, 0.12, 'bandpass', 0.2, 0, 0, 3);
  }

  /** Entres al raig d'aproximació d'una plataforma: un acord que baixa i s'atura, com si t'agafessin. */
  raig() {
    this.to(880, 440, 0.9, 'sine', 0.1);
    this.to(660, 330, 0.9, 'sine', 0.08, 0.05);
    this.esclat(2500, 400, 1.1, 'bandpass', 0.06, 0, 0, 2);
  }

  aterra() {
    this.to(110, 70, 0.4, 'sine', 0.4);
    this.esclat(700, 150, 0.3, 'lowpass', 0.25);
    this.esclat(2400, 300, 1.2, 'bandpass', 0.06, 0.15, 0, 1.5);
  }

  /** El creuer s'engega (puja) o s'atura (baixa). */
  creuer(on: boolean) {
    if (on) {
      this.to(110, 440, 0.9, 'sawtooth', 0.05);
      this.esclat(300, 3000, 0.9, 'bandpass', 0.12);
    } else {
      this.to(440, 110, 0.6, 'sawtooth', 0.04);
      this.esclat(3000, 300, 0.5, 'bandpass', 0.08);
    }
  }

  /** Una fase feta. */
  fase() {
    this.to(523, 523, 0.25, 'sine', 0.12);
    this.to(784, 784, 0.45, 'sine', 0.12, 0.1);
  }

  /** La missió s'ha acabat. */
  fi() {
    [523, 659, 784, 1047].forEach((f, i) => this.to(f, f, 0.9 - i * 0.1, 'triangle', 0.12, i * 0.14));
  }

  /** Un botó, el mapa. */
  clic() {
    this.to(1200, 900, 0.05, 'triangle', 0.06);
  }
}
