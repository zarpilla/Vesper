/**
 * El mapa del sistema (es mira des de dalt; Tab l'obre i el tanca, i no atura el joc) i el radar del HUD (al voltant
 * de la nau, amb el morro amunt).
 */
import * as THREE from 'three';
import type { Ship } from './ships';
import { t } from './text';
import type { World } from './world';

export interface MapPoint {
  pos: THREE.Vector3;
  color: string;
  /** Com es dibuixa: un punt, un quadrat (nau gran), un rombe (on cal anar), un triangle (guarda). */
  shape?: 'point' | 'ship' | 'destination' | 'guard' | 'piece';
  label?: string;
  /** Al radar: una guarda que et veu (més grossa i plena), o la llanterna d'una patrulla. */
  sees?: boolean;
  lantern?: THREE.Vector3;
}

/** Una estació al mapa: el nom i quantes missions hi té al tauler. */
export interface MapStation {
  pos: THREE.Vector3;
  label: string;
  missions: number;
}

const FONT = "600 12px 'IBM Plex Sans', sans-serif";

/** El mapa: de -5500 a 9000 en X i de -11000 a 3500 en Z (Terra-2 i Hèlix en surten per les vores). */
export class SystemMap {
  private readonly cv = document.getElementById('mapcv') as HTMLCanvasElement;
  private readonly box = document.getElementById('map') as HTMLElement;
  open = false;
  private readonly X0 = -5500;
  private readonly X1 = 9000;
  private readonly Z0 = -11000;
  private readonly Z1 = 3500;

  toggle(at = !this.open) {
    this.open = at;
    this.box.classList.toggle('hidden', !at);
  }

  draw(world: World, player: Ship, destination: { pos: THREE.Vector3; label: string } | null, points: MapPoint[], title: string, time: number, stations: MapStation[] = []) {
    if (!this.open) return;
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
    for (const pl of world.planets) {
      const x = px(pl.pos.x), y = py(pl.pos.z), r = Math.max(4, pl.r * k);
      const [cx, cy, outside] = clampP(x, y, 20);
      if (outside) {
        g.fillStyle = pl.color;
        g.beginPath();
        g.arc(cx, cy, 5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = 'rgba(236, 232, 246, 0.8)';
        g.textAlign = cx > W / 2 ? 'right' : 'left';
        g.fillText(`${pl.name} →`, cx + (cx > W / 2 ? -10 : 10), cy);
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
      g.fillText(pl.name, x, y + r + 10);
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
    g.arc(px(world.reef.pos.x), py(world.reef.pos.z), world.reef.r * k, 0, Math.PI * 2);
    g.fill();
    // Els llocs fixos: el far, l'estació, la Draga.
    const place = (p: THREE.Vector3, color: string, label: string, r = 4) => {
      // (el que queda fora del mapa, com el Moll 7 de Terra-2, es dibuixa a la vora, amb una fletxa)
      const [x, y, outside] = clampP(px(p.x), py(p.z), 40);
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(236, 232, 246, 0.9)';
      const right = x > W - 160;
      g.textAlign = right ? 'right' : 'left';
      g.fillText(`${label}${outside ? ' ›' : ''}`, x + (right ? -(r + 5) : r + 5), y);
    };
    place(world.beacons['ferrum-beacon']!.ringPos, '#7ef0d0', t('places.ferrum-beacon'), 5);
    if (world.places['draga']) place(world.places['draga'].pos, '#ff6a5a', t('places.draga'), 5);
    // Les estacions de la Junta (amb les missions que hi ha al tauler).
    for (const e of stations) place(e.pos, '#ece8f6', e.missions ? t(`ui.world.map.stationMissions.${e.missions === 1 ? 'one' : 'other'}`, { station: e.label, n: e.missions }) : e.label, e.missions ? 5 : 4);
    for (const p of points) {
      if (!p.label) continue;
      place(p.pos, p.color, p.label, 3.5);
    }

    // On cal anar: un rombe que batega, i la línia des de la nau.
    if (destination) {
      const [dx, dy] = clampP(px(destination.pos.x), py(destination.pos.z));
      g.strokeStyle = 'rgba(255, 209, 102, 0.6)';
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(px(player.pos.x), py(player.pos.z));
      g.lineTo(dx, dy);
      g.stroke();
      g.setLineDash([]);
      const s = 8 + Math.sin(time * 5) * 2;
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
      g.fillText(destination.label, dx + (dx > W - 200 ? -14 : 14), dy - 14);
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
    g.fillText(title, 16, 22);
    g.font = FONT;
    g.fillStyle = 'rgba(179, 171, 204, 0.9)';
    g.fillText(t('ui.world.map.legend'), 16, 44);
  }
}

/** El radar: un cercle al voltant de la nau, amb el morro amunt. La distància va amb arrel quadrada: el que és a prop
 * ocupa més lloc (s'hi veuen bé les guardes i les roques del costat), i el que és lluny queda a la vora. */
export class Radar {
  private readonly cv = document.getElementById('radar') as HTMLCanvasElement;
  static readonly REACH = 1400;
  private readonly inv = new THREE.Quaternion();
  private readonly l = new THREE.Vector3();

  draw(world: World, player: Ship, points: MapPoint[], destination: THREE.Vector3 | null) {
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
      const f = d > 0.01 ? (R * Math.sqrt(Math.min(d, Radar.REACH) / Radar.REACH)) / d : 0;
      return { x: c + this.l.x * f, y: c + this.l.z * f, h: this.l.y, d, f };
    };
    // Les roques i les coses grosses.
    g.fillStyle = 'rgba(179, 171, 204, 0.45)';
    for (const r of world.rocks) {
      if (Math.abs(r.pos.x - player.pos.x) > Radar.REACH || Math.abs(r.pos.z - player.pos.z) > Radar.REACH) continue;
      const q = proj(r.pos);
      if (q.d > Radar.REACH) continue;
      g.globalAlpha = Math.abs(q.h) > 120 ? 0.35 : 1;
      g.beginPath();
      g.arc(q.x, q.y, Math.max(1, Math.min(9, r.r * q.f)), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    for (const so of world.solids) {
      const q = proj(so.centre);
      if (q.d - so.radius > Radar.REACH) continue;
      g.strokeStyle = so.id === 'draga' ? 'rgba(255, 106, 90, 0.7)' : 'rgba(236, 232, 246, 0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(q.x, q.y, Math.max(4, Math.min(R * 0.5, so.radius * q.f * 0.6)), 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1;
    }
    g.save();
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.clip();
    for (const p of points) {
      if (p.lantern) {
        const a = proj(p.pos), b = proj(p.lantern);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        g.fillStyle = p.sees ? 'rgba(255, 106, 90, 0.35)' : 'rgba(255, 230, 160, 0.18)';
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.arc(a.x, a.y, Math.max(8, Math.min(40, 300 * a.f)), ang - 0.42, ang + 0.42);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
    for (const p of points) {
      const q = proj(p.pos);
      let x = q.x, y = q.y;
      const outside = q.d > Radar.REACH;
      if (outside && p.shape !== 'destination' && p.shape !== 'ship') continue;
      g.fillStyle = p.color;
      g.strokeStyle = p.color;
      const s = p.sees ? 5 : 3.2;
      g.beginPath();
      if (p.shape === 'guard') {
        g.moveTo(x, y - s - 1);
        g.lineTo(x + s, y + s);
        g.lineTo(x - s, y + s);
        g.closePath();
      } else if (p.shape === 'ship') g.rect(x - 4, y - 4, 8, 8);
      else if (p.shape === 'destination') {
        g.moveTo(x, y - 5);
        g.lineTo(x + 5, y);
        g.lineTo(x, y + 5);
        g.lineTo(x - 5, y);
        g.closePath();
      } else g.arc(x, y, p.shape === 'piece' ? 2.5 : s, 0, Math.PI * 2);
      if (q.h < -40 && !outside) g.stroke();
      else g.fill();
    }
    if (destination) {
      const q = proj(destination);
      g.fillStyle = '#ffd166';
      g.font = "700 12px 'Saira Condensed', sans-serif";
      g.textAlign = 'center';
      g.fillText(`${t('ui.world.map.distance', { dist: Math.round(destination.distanceTo(player.pos)) })}${q.h > 80 ? ' ▲' : q.h < -80 ? ' ▼' : ''}`, c, S - 8);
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
