/**
 * El mapa del sistema (es mira des de dalt; Tab l'obre i el tanca, i no atura el joc) i el radar del HUD (al voltant
 * de la nau, amb el morro amunt).
 */
import * as THREE from 'three';
import type { Ship } from './ships';
import type { World } from './world';

export interface Punt {
  pos: THREE.Vector3;
  color: string;
  /** Com es dibuixa: un punt, un quadrat (nau gran), un rombe (on cal anar), un triangle (guarda). */
  forma?: 'punt' | 'nau' | 'desti' | 'guarda' | 'peca';
  label?: string;
  /** Al radar: una guarda que et veu (més grossa i plena), o la llanterna d'una patrulla. */
  veu?: boolean;
  llanterna?: THREE.Vector3;
}

/** Una estació al mapa: el nom i quantes missions hi té al tauler. */
export interface EstacioMapa {
  pos: THREE.Vector3;
  label: string;
  missions: number;
}

const FONT = "600 12px 'IBM Plex Sans', sans-serif";

/** El mapa: de -5500 a 9000 en X i de -11000 a 3500 en Z (Terra-2 i Hèlix en surten per les vores). */
export class Mapa {
  private readonly cv = document.getElementById('mapacv') as HTMLCanvasElement;
  private readonly box = document.getElementById('mapa') as HTMLElement;
  obert = false;
  private readonly X0 = -5500;
  private readonly X1 = 9000;
  private readonly Z0 = -11000;
  private readonly Z1 = 3500;

  toggle(on = !this.obert) {
    this.obert = on;
    this.box.classList.toggle('hidden', !on);
  }

  draw(world: World, player: Ship, desti: { pos: THREE.Vector3; label: string } | null, punts: Punt[], titol: string, t: number, estacions: EstacioMapa[] = []) {
    if (!this.obert) return;
    const cv = this.cv;
    const dpr = Math.min(devicePixelRatio, 2);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const k = Math.min(W / (this.X1 - this.X0), H / (this.Z1 - this.Z0));
    const ox = (W - (this.X1 - this.X0) * k) / 2, oy = (H - (this.Z1 - this.Z0) * k) / 2;
    const px = (x: number) => ox + (x - this.X0) * k;
    const py = (z: number) => oy + (z - this.Z0) * k;
    const clampP = (x: number, y: number, m = 14): [number, number, boolean] => {
      const cx = THREE.MathUtils.clamp(x, m, W - m), cy = THREE.MathUtils.clamp(y, m, H - m);
      return [cx, cy, cx !== x || cy !== y];
    };

    // La quadrícula (cada 2000 m).
    g.strokeStyle = 'rgba(126, 240, 208, 0.07)';
    g.lineWidth = 1;
    for (let x = Math.ceil(this.X0 / 2000) * 2000; x <= this.X1; x += 2000) {
      g.beginPath();
      g.moveTo(px(x), py(this.Z0));
      g.lineTo(px(x), py(this.Z1));
      g.stroke();
    }
    for (let z = Math.ceil(this.Z0 / 2000) * 2000; z <= this.Z1; z += 2000) {
      g.beginPath();
      g.moveTo(px(this.X0), py(z));
      g.lineTo(px(this.X1), py(z));
      g.stroke();
    }

    g.font = FONT;
    g.textBaseline = 'middle';
    // Els planetes.
    for (const pl of world.planetes) {
      const x = px(pl.pos.x), y = py(pl.pos.z), r = Math.max(4, pl.r * k);
      const [cx, cy, fora] = clampP(x, y, 20);
      if (fora) {
        g.fillStyle = pl.color;
        g.beginPath();
        g.arc(cx, cy, 5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(236, 232, 246, 0.8)';
        g.textAlign = cx > W / 2 ? 'right' : 'left';
        g.fillText(`${pl.nom} →`, cx + (cx > W / 2 ? -10 : 10), cy);
        continue;
      }
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      gr.addColorStop(0, pl.color);
      gr.addColorStop(1, 'rgba(20, 14, 40, 0.9)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(236, 232, 246, 0.85)';
      g.textAlign = 'center';
      g.fillText(pl.nom, x, y + r + 10);
    }
    // El cinturó del far i l'escull de la Gris.
    g.strokeStyle = 'rgba(179, 171, 204, 0.25)';
    g.lineWidth = Math.max(2, (1320 - 420) * k);
    g.beginPath();
    g.arc(px(0), py(0), ((420 + 1320) / 2) * k, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1;
    g.fillStyle = 'rgba(179, 171, 204, 0.22)';
    g.beginPath();
    g.arc(px(world.escull.pos.x), py(world.escull.pos.z), world.escull.r * k, 0, Math.PI * 2);
    g.fill();
    // Els llocs fixos: el far, l'estació, la Draga.
    const lloc = (p: THREE.Vector3, color: string, label: string, r = 4) => {
      // (el que queda fora del mapa, com el Moll 7 de Terra-2, es dibuixa a la vora, amb una fletxa)
      const [x, y, fora] = clampP(px(p.x), py(p.z), 40);
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(236, 232, 246, 0.9)';
      const dreta = x > W - 160;
      g.textAlign = dreta ? 'right' : 'left';
      g.fillText(`${label}${fora ? ' ›' : ''}`, x + (dreta ? -(r + 5) : r + 5), y);
    };
    lloc(world.fars['far-ferrum']!.anell, '#7ef0d0', 'Far de Ferrum', 5);
    if (world.llocs['draga']) lloc(world.llocs['draga'].pos, '#ff6a5a', 'La Draga', 5);
    // Les estacions de la Junta (amb les missions que hi ha al tauler).
    for (const e of estacions) lloc(e.pos, '#ece8f6', e.missions ? `${e.label} · ${e.missions} ${e.missions === 1 ? 'missió' : 'missions'}` : e.label, e.missions ? 5 : 4);
    for (const p of punts) {
      if (!p.label) continue;
      lloc(p.pos, p.color, p.label, 3.5);
    }

    // On cal anar: un rombe que batega, i la línia des de la nau.
    if (desti) {
      const [dx, dy] = clampP(px(desti.pos.x), py(desti.pos.z));
      g.strokeStyle = 'rgba(255, 209, 102, 0.6)';
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(px(player.pos.x), py(player.pos.z));
      g.lineTo(dx, dy);
      g.stroke();
      g.setLineDash([]);
      const s = 8 + Math.sin(t * 5) * 2;
      g.strokeStyle = '#ffd166';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(dx, dy - s);
      g.lineTo(dx + s, dy);
      g.lineTo(dx, dy + s);
      g.lineTo(dx - s, dy);
      g.closePath();
      g.stroke();
      g.lineWidth = 1;
      g.fillStyle = '#ffd166';
      g.textAlign = dx > W - 200 ? 'right' : 'left';
      g.fillText(desti.label, dx + (dx > W - 200 ? -14 : 14), dy - 14);
    }
    // La nau: un triangle cap on va.
    const [jx, jy] = clampP(px(player.pos.x), py(player.pos.z));
    const f = player.forward();
    const a = Math.atan2(f.z, f.x);
    g.save();
    g.translate(jx, jy);
    g.rotate(a);
    g.fillStyle = '#ff8e6e';
    g.beginPath();
    g.moveTo(9, 0);
    g.lineTo(-6, 5);
    g.lineTo(-3, 0);
    g.lineTo(-6, -5);
    g.closePath();
    g.fill();
    g.restore();

    g.fillStyle = 'rgba(236, 232, 246, 0.9)';
    g.textAlign = 'left';
    g.font = "700 20px 'Saira Condensed', sans-serif";
    g.fillText(titol, 16, 22);
    g.font = FONT;
    g.fillStyle = 'rgba(179, 171, 204, 0.9)';
    g.fillText('Vist des de dalt · cada quadre, 2 km · Tab tanca el mapa', 16, 44);
  }
}

/** El radar: un cercle al voltant de la nau, amb el morro amunt. La distància va amb arrel quadrada: el que és a prop
 * ocupa més lloc (s'hi veuen bé les guardes i les roques del costat), i el que és lluny queda a la vora. */
export class Radar {
  private readonly cv = document.getElementById('radar') as HTMLCanvasElement;
  static readonly ABAST = 1400;
  private readonly inv = new THREE.Quaternion();
  private readonly l = new THREE.Vector3();

  draw(world: World, player: Ship, punts: Punt[], desti: THREE.Vector3 | null) {
    const cv = this.cv;
    const dpr = Math.min(devicePixelRatio, 2);
    const S = cv.clientWidth;
    if (!S) return;
    if (cv.width !== Math.round(S * dpr)) cv.width = cv.height = Math.round(S * dpr);
    const g = cv.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, S, S);
    const R = S / 2 - 3, c = S / 2;
    g.fillStyle = 'rgba(13, 10, 29, 0.72)';
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(126, 240, 208, 0.35)';
    g.stroke();
    g.strokeStyle = 'rgba(126, 240, 208, 0.12)';
    for (const f of [1 / 3, 2 / 3]) {
      g.beginPath();
      g.arc(c, c, R * f, 0, Math.PI * 2);
      g.stroke();
    }
    this.inv.copy(player.obj.quaternion).invert();
    const proj = (p: THREE.Vector3) => {
      this.l.copy(p).sub(player.pos).applyQuaternion(this.inv);
      const d = Math.hypot(this.l.x, this.l.z);
      const f = d > 0.01 ? (R * Math.sqrt(Math.min(d, Radar.ABAST) / Radar.ABAST)) / d : 0;
      return { x: c + this.l.x * f, y: c + this.l.z * f, h: this.l.y, d, f };
    };
    // Les roques i les coses grosses.
    g.fillStyle = 'rgba(179, 171, 204, 0.45)';
    for (const r of world.roques) {
      if (Math.abs(r.pos.x - player.pos.x) > Radar.ABAST || Math.abs(r.pos.z - player.pos.z) > Radar.ABAST) continue;
      const q = proj(r.pos);
      if (q.d > Radar.ABAST) continue;
      g.globalAlpha = Math.abs(q.h) > 120 ? 0.35 : 1;
      g.beginPath();
      g.arc(q.x, q.y, Math.max(1, Math.min(9, r.r * q.f)), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    for (const so of world.solids) {
      const q = proj(so.centre);
      if (q.d - so.radi > Radar.ABAST) continue;
      g.strokeStyle = so.id === 'draga' ? 'rgba(255, 106, 90, 0.7)' : 'rgba(236, 232, 246, 0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(q.x, q.y, Math.max(4, Math.min(R * 0.5, so.radi * q.f * 0.6)), 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1;
    }
    g.save();
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.clip();
    for (const p of punts) {
      if (p.llanterna) {
        const a = proj(p.pos), b = proj(p.llanterna);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        g.fillStyle = p.veu ? 'rgba(255, 106, 90, 0.35)' : 'rgba(255, 230, 160, 0.18)';
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.arc(a.x, a.y, Math.max(8, Math.min(40, 300 * a.f)), ang - 0.42, ang + 0.42);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
    for (const p of punts) {
      const q = proj(p.pos);
      let x = q.x, y = q.y;
      const fora = q.d > Radar.ABAST;
      if (fora && p.forma !== 'desti' && p.forma !== 'nau') continue;
      g.fillStyle = p.color;
      g.strokeStyle = p.color;
      const s = p.veu ? 5 : 3.2;
      g.beginPath();
      if (p.forma === 'guarda') {
        g.moveTo(x, y - s - 1);
        g.lineTo(x + s, y + s);
        g.lineTo(x - s, y + s);
        g.closePath();
      } else if (p.forma === 'nau') g.rect(x - 4, y - 4, 8, 8);
      else if (p.forma === 'desti') {
        g.moveTo(x, y - 5);
        g.lineTo(x + 5, y);
        g.lineTo(x, y + 5);
        g.lineTo(x - 5, y);
        g.closePath();
      } else g.arc(x, y, p.forma === 'peca' ? 2.5 : s, 0, Math.PI * 2);
      if (q.h < -40 && !fora) g.stroke();
      else g.fill();
    }
    if (desti) {
      const q = proj(desti);
      g.fillStyle = '#ffd166';
      g.font = "700 12px 'Saira Condensed', sans-serif";
      g.textAlign = 'center';
      g.fillText(`${Math.round(desti.distanceTo(player.pos))} m${q.h > 80 ? ' ▲' : q.h < -80 ? ' ▼' : ''}`, c, S - 8);
    }
    // La nau, al centre.
    g.fillStyle = '#ff8e6e';
    g.beginPath();
    g.moveTo(c, c - 6);
    g.lineTo(c + 4, c + 4);
    g.lineTo(c - 4, c + 4);
    g.closePath();
    g.fill();
  }
}
