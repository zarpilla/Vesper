/**
 * El mapa del sistema (es mira des de dalt; Tab l'obre i el tanca, i no atura el joc) i el radar del HUD (al voltant
 * de la nau, amb el morro amunt).
 */
import * as THREE from 'three';
import type { Ship } from './ships';
import { t } from './text';
import { tactil } from './pantalla';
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
  /** Al mapa: el nom, sense punt, a sota d'un lloc que ja hi surt (les naus que la Kessel té a la Draga). */
  below?: boolean;
}

/** Una estació al mapa: el nom, quantes missions hi té al tauler i les naus de la flota que hi ha. */
export interface MapStation {
  pos: THREE.Vector3;
  label: string;
  missions: number;
  /** Les naus teves aparcades a l'estació (els noms). */
  ships?: string[];
  /** L'estació on ets (a l'hangar). */
  here?: boolean;
}

/** Una zona amb boira (la d'un far): tapada fins que l'encens. */
export interface MapFog {
  pos: THREE.Vector3;
  radius: number;
  lit: boolean;
}

/**
 * El que s'ha descobert volant: «?» (un senyal que l'escàner ha captat, o que el far ha destapat, i encara no saps què
 * és), un racó (fet o per fer), una cosa trobada (una gota, una gravació, unes restes) i els fars (encès o apagat).
 */
export interface MapFind {
  pos: THREE.Vector3;
  kind: 'signal' | 'corner' | 'cornerDone' | 'found' | 'light' | 'lightOff' | 'control' | 'lock' | 'lockOpen';
  label?: string;
}

/** Tot el que surt al mapa del sistema. */
export interface MapView {
  world: World;
  /** La nau, si vols (en vol); a l'hangar no n'hi ha: hi ha l'estació on ets (`here`). */
  player: Ship | null;
  destination: { pos: THREE.Vector3; label: string } | null;
  /** La zona de l'objectiu que segueixes (on buscar): un cercle ratllat. */
  zone?: { pos: THREE.Vector3; radius: number; label: string } | null;
  points: MapPoint[];
  title: string;
  legend: string;
  time: number;
  stations: MapStation[];
  /** La boira de les zones, i el que s'hi ha descobert. */
  fog?: MapFog[];
  finds?: MapFind[];
  /** Les tempestes de pols que bufen ara. */
  storms?: { pos: THREE.Vector3; radius: number }[];
  /** Per on ha passat la Draga: allà ja no plou. */
  dry?: { pos: THREE.Vector3; radius: number } | null;
  /** Les fites que has posat (la que segueixes, `active`). */
  marks?: { pos: THREE.Vector3; label: string; active: boolean }[];
}

const FONT = "600 12px 'IBM Plex Sans', sans-serif";

/** El mapa: de -5500 a 9000 en X i de -11000 a 3500 en Z (Terra-2 i Hèlix en surten per les vores). */
const BASE = { x0: -5500, x1: 9000, z0: -11000, z1: 3500 };
/** Quan la nau (o l'estació on ets) en surt, el mapa s'eixampla fins que hi cap, amb aquest marge al voltant. */
const FIT_MARGIN = 2500;
type Bounds = typeof BASE;
/** El marc de cada canvas, que va cap al que toca a poc a poc (que no salti). */
const shown = new WeakMap<HTMLCanvasElement, { b: Bounds; time: number }>();
/** Com es passa del món al canvas, l'últim cop que s'ha dibuixat (per clicar-hi: vegeu `mapToWorld`). */
const frames = new WeakMap<HTMLCanvasElement, { x0: number; z0: number; k: number; ox: number; oy: number }>();
/** On és el ratolí (o el punt de mira del comandament) damunt de cada mapa: les naus d'una estació surten en passar-hi. */
const hovers = new WeakMap<HTMLCanvasElement, [number, number] | null>();

/** El punt del mapa que s'assenyala, en píxels del canvas (null: cap). El ratolí ja el posa sol. */
export function setMapHover(cv: HTMLCanvasElement, at: [number, number] | null) {
  hovers.set(cv, at);
}

function watchHover(cv: HTMLCanvasElement) {
  if (hovers.has(cv)) return;
  hovers.set(cv, null);
  cv.addEventListener('pointermove', (e) => {
    const r = cv.getBoundingClientRect();
    hovers.set(cv, [e.clientX - r.left, e.clientY - r.top]);
  });
  cv.addEventListener('pointerleave', () => hovers.set(cv, null));
}


/** El punt del món (x, z) on cau un clic al mapa (coordenades de la pantalla), o null si encara no s'ha dibuixat. */
export function mapToWorld(cv: HTMLCanvasElement, cx: number, cy: number): { x: number; z: number } | null {
  const f = frames.get(cv);
  if (!f) return null;
  const r = cv.getBoundingClientRect();
  return { x: f.x0 + (cx - r.left - f.ox) / f.k, z: f.z0 + (cy - r.top - f.oy) / f.k };
}

/** On cau al mapa (en píxels del canvas) un punt del món. */
export function worldToMap(cv: HTMLCanvasElement, x: number, z: number): [number, number] | null {
  const f = frames.get(cv);
  return f ? [f.ox + (x - f.x0) * f.k, f.oy + (z - f.z0) * f.k] : null;
}

/** El marc del mapa: el de sempre, eixamplat fins que hi càpiguen els punts de `keep`. */
function fitBounds(keep: THREE.Vector3[]): Bounds {
  const b = { ...BASE };
  for (const p of keep) {
    b.x0 = Math.min(b.x0, p.x - FIT_MARGIN);
    b.x1 = Math.max(b.x1, p.x + FIT_MARGIN);
    b.z0 = Math.min(b.z0, p.z - FIT_MARGIN);
    b.z1 = Math.max(b.z1, p.z + FIT_MARGIN);
  }
  return b;
}

/** El mapa de Tab, en vol. */
export class SystemMap {
  private readonly cv = document.getElementById('mapcv') as HTMLCanvasElement;
  private readonly box = document.getElementById('map') as HTMLElement;
  open = false;

  toggle(at = !this.open) {
    this.open = at;
    this.box.classList.toggle('hidden', !at);
    // (el HUD de sota no s'ha de llegir a través del mapa)
    document.body.classList.toggle('mapopen', at);
  }

  draw(v: Omit<MapView, 'legend'> & { legend?: string }) {
    if (!this.open) return;
    drawSystemMap(this.cv, { ...v, legend: v.legend ?? t('ui.world.map.legend') });
  }

  /** El mapa de la superfície d'un planeta (Tab, a sota dels núvols). */
  drawSurface(v: SurfaceMapView) {
    if (!this.open) return;
    drawSurfaceMap(this.cv, v);
  }
}

/** El que surt al mapa d'una superfície. */
export interface SurfaceMapView {
  /** La imatge del terra (vegeu `Surface.mapImage`), de -half a half en x i en z. */
  image: HTMLCanvasElement;
  half: number;
  title: string;
  legend: string;
  player: Ship;
  /** Les plataformes on s'aterra (`here`: hi ets aterrada). */
  pads: { pos: THREE.Vector3; label: string; here: boolean }[];
  /** Altres marques (`enemy`, `ally`...), com al visor. */
  marks: { pos: THREE.Vector3; label: string; cls: string }[];
}

/** El mapa d'una superfície: el terra des de dalt, les plataformes amb el nom, les marques i la nau. */
export function drawSurfaceMap(cv: HTMLCanvasElement, v: SurfaceMapView) {
  const dpr = Math.min(devicePixelRatio, 2);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  const g = cv.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const side = Math.min(W, H) - 24, ox = (W - side) / 2, oy = (H - side) / 2, k = side / (2 * v.half);
  const px = (x: number) => ox + (x + v.half) * k, py = (z: number) => oy + (z + v.half) * k;
  frames.set(cv, { x0: -v.half, z0: -v.half, k, ox, oy });
  g.globalAlpha = 0.92;
  g.imageSmoothingEnabled = true;
  g.drawImage(v.image, ox, oy, side, side);
  g.globalAlpha = 1;
  g.strokeStyle = 'rgba(126, 240, 208, 0.35)';
  g.strokeRect(ox, oy, side, side);
  // La quadrícula (cada 2 km).
  g.strokeStyle = 'rgba(21, 17, 42, 0.18)';
  for (let a = Math.ceil(-v.half / 2000) * 2000; a <= v.half; a += 2000) {
    g.beginPath();
    g.moveTo(px(a), py(-v.half));
    g.lineTo(px(a), py(v.half));
    g.moveTo(px(-v.half), py(a));
    g.lineTo(px(v.half), py(a));
    g.stroke();
  }
  g.font = FONT;
  g.textBaseline = 'middle';
  const labels: Label[] = [];
  for (const q of v.pads) {
    const x = px(q.pos.x), y = py(q.pos.z);
    g.fillStyle = q.here ? '#7ef0d0' : '#15112a';
    g.strokeStyle = '#7ef0d0';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 1;
    labels.push({ text: q.label, x: x + 10, y, prio: 8, color: '#ffffff', font: "700 13px 'IBM Plex Sans', sans-serif", align: 'left' });
  }
  for (const m of v.marks) {
    const x = px(m.pos.x), y = py(m.pos.z);
    g.fillStyle = m.cls === 'enemy' ? '#e0564a' : '#ffd166';
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fill();
    labels.push({ text: m.label, x: x + 8, y, prio: 4, color: g.fillStyle as string, font: FONT, align: 'left' });
  }
  // La nau: un triangle cap on va.
  const f = v.player.forward();
  g.save();
  g.translate(THREE.MathUtils.clamp(px(v.player.pos.x), ox, ox + side), THREE.MathUtils.clamp(py(v.player.pos.z), oy, oy + side));
  g.rotate(Math.atan2(f.z, f.x));
  g.fillStyle = '#ff8e6e';
  g.strokeStyle = '#15112a';
  g.beginPath();
  g.moveTo(11, 0);
  g.lineTo(-7, 6);
  g.lineTo(-3, 0);
  g.lineTo(-7, -6);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
  // (els noms, amb una ombra fosca: el terra pot ser molt clar, com la sal d'Aqua)
  g.shadowColor = 'rgba(10, 8, 20, 0.9)';
  g.shadowBlur = 4;
  const lines = legendLines(g, v.legend, W - (tactil ? 110 : 32));
  placeLabels(g, labels, W, H, [], lines);
  g.fillStyle = 'rgba(236, 232, 246, 0.95)';
  g.textAlign = 'left';
  g.font = "700 20px 'Saira Condensed', sans-serif";
  g.fillText(v.title, 16, 22);
  g.font = FONT;
  g.fillStyle = 'rgba(214, 208, 232, 0.95)';
  lines.forEach((l, i) => g.fillText(l, 16, 44 + i * 18));
  g.shadowBlur = 0;
}

/** El mapa del sistema en un canvas: el de Tab, en vol, i el de la pestanya Mapa de l'hangar. */
export function drawSystemMap(cv: HTMLCanvasElement, v: MapView) {
  const { world, player, destination, zone, points, title, legend, time, stations, fog = [], finds = [], storms = [], dry = null } = v;
  const dpr = Math.min(devicePixelRatio, 2);
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  watchHover(cv);
  const hover = hovers.get(cv) ?? null;
  const g = cv.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  // El marc: s'eixampla si la nau (o l'estació on ets) en surt, i hi va a poc a poc; el primer cop, de cop.
  const here = stations.find((e) => e.here)?.pos;
  const want = fitBounds([player?.pos, here].filter((p): p is THREE.Vector3 => !!p));
  const prev = shown.get(cv);
  const dt = prev ? THREE.MathUtils.clamp(time - prev.time, 0, 0.5) : 0;
  const a = prev && dt > 0 ? 1 - Math.exp(-dt * 3) : 1;
  const b: Bounds = prev && dt > 0 ? { x0: prev.b.x0 + (want.x0 - prev.b.x0) * a, x1: prev.b.x1 + (want.x1 - prev.b.x1) * a, z0: prev.b.z0 + (want.z0 - prev.b.z0) * a, z1: prev.b.z1 + (want.z1 - prev.b.z1) * a } : prev && time === prev.time ? prev.b : want;
  shown.set(cv, { b, time });
  const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = b;
  const k = Math.min(W / (X1 - X0), H / (Z1 - Z0));
  const ox = (W - (X1 - X0) * k) / 2, oy = (H - (Z1 - Z0) * k) / 2;
  const px = (x: number) => ox + (x - X0) * k;
  const py = (z: number) => oy + (z - Z0) * k;
  frames.set(cv, { x0: X0, z0: Z0, k, ox, oy });
  const clampP = (x: number, y: number, m = 14): [number, number, boolean] => {
    const cx = THREE.MathUtils.clamp(x, m, W - m), cy = THREE.MathUtils.clamp(y, m, H - m);
    return [cx, cy, cx !== x || cy !== y];
  };
  /** Com `clampP`, però tirant cap a (ax, ay) en línia recta: el punt de la vora per on hi entra la línia. */
  const clampToward = (x: number, y: number, ax: number, ay: number, m = 14): [number, number] => {
    let f = 1;
    const lim = (v: number, a: number, lo: number, hi: number) => {
      if (v < lo) f = Math.min(f, (lo - a) / (v - a));
      else if (v > hi) f = Math.min(f, (hi - a) / (v - a));
    };
    lim(x, ax, m, W - m);
    lim(y, ay, m, H - m);
    return [ax + (x - ax) * Math.max(0, f), ay + (y - ay) * Math.max(0, f)];
  };

  // La quadrícula (cada 2000 m).
  g.strokeStyle = 'rgba(126, 240, 208, 0.07)';
  g.lineWidth = 1;
  for (let x = Math.ceil(X0 / 2000) * 2000; x <= X1; x += 2000) {
    g.beginPath();
    g.moveTo(px(x), py(Z0));
    g.lineTo(px(x), py(Z1));
    g.stroke();
  }
  for (let z = Math.ceil(Z0 / 2000) * 2000; z <= Z1; z += 2000) {
    g.beginPath();
    g.moveTo(px(X0), py(z));
    g.lineTo(px(X1), py(z));
    g.stroke();
  }

  g.font = FONT;
  g.textBaseline = 'middle';
  // Els noms no es pinten on toca sinó al final (vegeu `placeLabels`): els més importants primer, i els altres es
  // desplacen (o, si no hi caben, no hi surten) per no trepitjar-se.
  const labels: Label[] = [];
  /** El que ja hi ha pintat i els noms han d'esquivar (els senyals «?»). */
  const marks: [number, number, number, number][] = [];
  const lab = (text: string, x: number, y: number, prio: number, color = g.fillStyle as string, font = g.font, align = g.textAlign) =>
    labels.push({ text, x, y, prio, color, font, align });
  // Per on ha passat la Draga: una taca rogenca, que creix al llarg de la temporada.
  if (dry) {
    const dx = px(dry.pos.x), dy = py(dry.pos.z), dr = dry.radius * k;
    const gr = g.createRadialGradient(dx, dy, dr * 0.3, dx, dy, dr);
    gr.addColorStop(0, 'rgba(160, 70, 50, 0.32)');
    gr.addColorStop(0.85, 'rgba(160, 70, 50, 0.2)');
    gr.addColorStop(1, 'rgba(160, 70, 50, 0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(dx, dy, dr, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 160, 130, 0.8)';
    g.textAlign = 'center';
    g.font = "italic 500 12px 'IBM Plex Sans', sans-serif";
    lab(t('ui.world.map.dry'), dx, dy + dr * 0.75, 0);
    g.font = FONT;
  }
  // La boira: les zones dels fars apagats, tapades. On el far és encès, s'hi veuen les roques.
  for (const f of fog) {
    const fx = px(f.pos.x), fy = py(f.pos.z), fr = f.radius * k;
    if (f.lit) {
      g.fillStyle = 'rgba(179, 171, 204, 0.55)';
      for (const r of world.rocks) {
        if (Math.hypot(r.pos.x - f.pos.x, r.pos.z - f.pos.z) > f.radius || r.r < 9) continue;
        g.beginPath();
        g.arc(px(r.pos.x), py(r.pos.z), Math.max(0.8, Math.min(3, r.r * k)), 0, Math.PI * 2);
        g.fill();
      }
      continue;
    }
    drawFog(g, fx, fy, fr, time);
    g.fillStyle = 'rgba(236, 232, 246, 0.55)';
    g.textAlign = 'center';
    g.font = "italic 500 12px 'IBM Plex Sans', sans-serif";
    lab(t('ui.world.map.fog'), fx, fy + fr * 0.9, 0);
    g.font = FONT;
  }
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
      lab(`${pl.name} →`, cx + (cx > W / 2 ? -10 : 10), cy, 3);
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
    lab(pl.name, x, y + r + 10, 3);
  }
  // El cinturó del far i l'escull de la Gris.
  // (el que és sota la boira d'un far apagat no es veu)
  const fogged = (x: number, z: number) => fog.some((f) => !f.lit && Math.hypot(x - f.pos.x, z - f.pos.z) < f.radius);
  g.strokeStyle = fogged(0, 0) ? 'rgba(0, 0, 0, 0)' : 'rgba(179, 171, 204, 0.25)';
  g.lineWidth = Math.max(2, (1320 - 420) * k);
  g.beginPath();
  g.arc(px(0), py(0), ((420 + 1320) / 2) * k, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1;
  g.fillStyle = fogged(world.reef.pos.x, world.reef.pos.z) ? 'rgba(0, 0, 0, 0)' : 'rgba(179, 171, 204, 0.22)';
  g.beginPath();
  g.arc(px(world.reef.pos.x), py(world.reef.pos.z), world.reef.r * k, 0, Math.PI * 2);
  g.fill();
  // Les tempestes que bufen: un cercle marró ratllat.
  for (const s of storms) {
    const sx = px(s.pos.x), sy = py(s.pos.z), sr = Math.max(8, s.radius * k);
    g.fillStyle = 'rgba(150, 120, 90, 0.3)';
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(200, 170, 130, 0.8)';
    g.setLineDash([3, 4]);
    g.lineDashOffset = time * 6;
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = 'rgba(230, 200, 160, 0.9)';
    g.textAlign = 'center';
    lab(t('ui.world.map.storm'), sx, sy - sr - 8, 1);
  }
  // El que s'ha descobert (per sobre de la boira: el que l'escàner ha captat de passada també hi surt).
  for (const d of finds) {
    const [x, y] = clampP(px(d.pos.x), py(d.pos.z), 20);
    if (d.kind === 'signal') {
      // (els senyals gairebé al mateix punt, un sol «?»: si no, a prop del far se'n veu un pilot)
      if (marks.some((r) => Math.abs((r[0] + r[2]) / 2 - x) < 12 && Math.abs((r[1] + r[3]) / 2 - y) < 12)) continue;
      marks.push([x - 5, y - 8, x + 5, y + 8]);
      g.fillStyle = 'rgba(255, 209, 102, 0.95)';
      g.textAlign = 'center';
      g.font = "700 13px 'Saira Condensed', sans-serif";
      g.fillText('?', x, y);
      g.font = FONT;
    } else if (d.kind === 'corner' || d.kind === 'cornerDone') {
      g.strokeStyle = '#7ef0d0';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.stroke();
      if (d.kind === 'cornerDone') {
        g.fillStyle = '#7ef0d0';
        g.beginPath();
        g.arc(x, y, 2, 0, Math.PI * 2);
        g.fill();
      }
      g.lineWidth = 1;
    } else if (d.kind === 'control') {
      // Un control de la Kessel: un triangle vermell amb la llanterna.
      g.fillStyle = '#ff6a5a';
      g.beginPath();
      g.moveTo(x, y - 6);
      g.lineTo(x + 5.5, y + 4);
      g.lineTo(x - 5.5, y + 4);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255, 230, 160, 0.25)';
      g.beginPath();
      g.moveTo(x, y);
      g.arc(x, y, 16, -0.4 + time * 0.8, 0.4 + time * 0.8);
      g.closePath();
      g.fill();
    } else if (d.kind === 'lock' || d.kind === 'lockOpen') {
      // Un pany (tasca 1112): un cadenat, vermell si és tancat, verd si ja hi pots passar (obert de dalt).
      const open = d.kind === 'lockOpen';
      g.strokeStyle = g.fillStyle = open ? '#7ef0d0' : '#ff6a5a';
      g.lineWidth = 1.6;
      g.beginPath();
      if (open) g.arc(x + 3, y - 2, 3.2, Math.PI, Math.PI * 1.9);
      else g.arc(x, y - 2, 3.2, Math.PI, 0);
      g.stroke();
      g.fillRect(x - 4.5, y - 2, 9, 7);
      g.lineWidth = 1;
    } else if (d.kind === 'found') {
      g.fillStyle = 'rgba(159, 216, 255, 0.8)';
      g.beginPath();
      g.arc(x, y, 1.8, 0, Math.PI * 2);
      g.fill();
    } else {
      // Un far: una torreta amb raigs, si és encès.
      const on = d.kind === 'light';
      g.fillStyle = on ? '#7ef0d0' : 'rgba(255, 106, 90, 0.85)';
      g.beginPath();
      g.moveTo(x, y - 6);
      g.lineTo(x + 3.5, y + 5);
      g.lineTo(x - 3.5, y + 5);
      g.closePath();
      g.fill();
      if (on) {
        g.strokeStyle = 'rgba(126, 240, 208, 0.6)';
        for (const a of [-0.5, 0.5, Math.PI - 0.5, Math.PI + 0.5]) {
          g.beginPath();
          g.moveTo(x + Math.cos(a) * 6, y - 6 + Math.sin(a) * 6);
          g.lineTo(x + Math.cos(a) * 11, y - 6 + Math.sin(a) * 11);
          g.stroke();
        }
      }
    }
    if (d.label) {
      g.fillStyle = 'rgba(236, 232, 246, 0.85)';
      g.textAlign = 'left';
      lab(d.label, x + 9, y, 2);
    }
  }
  // Els llocs fixos: el far, l'estació, la Draga.
  const place = (p: THREE.Vector3, color: string, label: string, r = 4, prio = 5) => {
    // (el que queda fora del mapa, com el Moll 7 de Terra-2, es dibuixa a la vora, amb una fletxa)
    const [x, y, outside] = clampP(px(p.x), py(p.z), 40);
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(236, 232, 246, 0.9)';
    const right = x > W - 160;
    g.textAlign = right ? 'right' : 'left';
    lab(`${label}${outside ? ' ›' : ''}`, x + (right ? -(r + 5) : r + 5), y, prio);
  };
  place(world.beacons['ferrum-beacon']!.ringPos, '#7ef0d0', t('places.ferrum-beacon'), 5);
  if (world.places['draga']) place(world.places['draga'].pos, '#ff6a5a', t('places.draga'), 5);
  // Les estacions de la Confraria (amb les missions que hi ha al tauler).
  for (const e of stations) {
    const label = e.missions ? t(`ui.world.map.stationMissions.${e.missions === 1 ? 'one' : 'other'}`, { station: e.label, n: e.missions }) : e.label;
    place(e.pos, e.here ? '#ff8e6e' : '#ece8f6', e.here ? t('ui.world.map.here', { place: label }) : label, e.missions || e.here ? 5 : 4, e.here || e.missions ? 7 : 6);
    const [x, y] = clampP(px(e.pos.x), py(e.pos.z), 40);
    // On ets: un anell que batega.
    if (e.here) {
      g.strokeStyle = '#ff8e6e';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 10 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1;
    }
    // Les naus de la flota que hi ha aparcades, a sota del nom: només quan hi passes per sobre (si no, el mapa
    // s'omple de rètols que es trepitgen).
    if (e.ships?.length && hover && Math.hypot(hover[0] - x, hover[1] - y) < 24) {
      const right = x > W - 160;
      g.fillStyle = '#ffd9a8';
      g.textAlign = right ? 'right' : 'left';
      lab(t('ui.world.map.ships', { ships: e.ships.join(', ') }), x + (right ? -10 : 10), y + 15, 8);
    }
  }
  for (const p of points) {
    if (!p.label) continue;
    if (!p.below) {
      place(p.pos, p.color, p.label, 3.5, 4);
      continue;
    }
    const [x, y] = clampP(px(p.pos.x), py(p.pos.z), 40);
    const right = x > W - 160;
    g.fillStyle = p.color;
    g.textAlign = right ? 'right' : 'left';
    lab(p.label, x + (right ? -10 : 10), y + 15, 4);
  }

  // Les fites: una banderola (la que segueixes, groga).
  for (const m of v.marks ?? []) {
    const [x, y] = clampP(px(m.pos.x), py(m.pos.z), 20);
    const c = m.active ? '#ffd166' : '#9fd8ff';
    g.strokeStyle = c;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y - 14);
    g.stroke();
    g.lineWidth = 1;
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x, y - 14);
    g.lineTo(x + 9, y - 10.5);
    g.lineTo(x, y - 7);
    g.closePath();
    g.fill();
    g.textAlign = 'left';
    // (la que segueixes ja porta el nom del destí)
    if (!m.active) lab(m.label, x + 12, y - 9, 6, c);
  }
  // La zona de l'objectiu: un cercle ratllat que gira a poc a poc (el punt exacte, al mapa no hi és).
  if (zone) {
    const zx = px(zone.pos.x), zy = py(zone.pos.z), zr = Math.max(14, zone.radius * k);
    g.fillStyle = 'rgba(255, 209, 102, 0.1)';
    g.beginPath();
    g.arc(zx, zy, zr, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255, 209, 102, 0.85)';
    g.lineWidth = 1.5;
    g.setLineDash([5, 5]);
    g.lineDashOffset = -time * 8;
    g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    g.lineWidth = 1;
    if (!destination) {
      g.fillStyle = '#ffd166';
      g.textAlign = zx > W - 200 ? 'right' : 'left';
      lab(zone.label, zx + (zx > W - 200 ? -(zr + 6) : zr + 6), zy, 8);
    }
  }
  // On cal anar: un rombe que batega, i la línia des de la nau.
  // (si la nau és fora del mapa, com a prop del Moll 7, la línia i el triangle surten del mateix punt de la vora)
  const from = player?.pos ?? stations.find((e) => e.here)?.pos;
  const [dx, dy] = destination ? clampP(px(destination.pos.x), py(destination.pos.z)) : [W / 2, H / 2];
  const [fx, fy] = !from ? [0, 0] : player ? clampToward(px(from.x), py(from.z), dx, dy) : clampP(px(from.x), py(from.z), 40);
  if (destination) {
    if (from) {
      g.strokeStyle = 'rgba(255, 209, 102, 0.6)';
      g.setLineDash([6, 6]);
      g.beginPath();
      g.moveTo(fx, fy);
      g.lineTo(dx, dy);
      g.stroke();
      g.setLineDash([]);
    }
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
    lab(destination.label, dx + (dx > W - 200 ? -14 : 14), dy - 14, 9);
  }
  // La nau: un triangle cap on va.
  if (player) {
    const [jx, jy] = [fx, fy];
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
  }

  g.font = FONT;
  const lines = legendLines(g, legend, W - (tactil ? 110 : 32));
  placeLabels(g, labels, W, H, marks, lines);
  g.fillStyle = 'rgba(236, 232, 246, 0.9)';
  g.textAlign = 'left';
  g.font = "700 20px 'Saira Condensed', sans-serif";
  g.fillText(title, 16, 22);
  g.font = FONT;
  g.fillStyle = 'rgba(179, 171, 204, 0.9)';
  lines.forEach((l, i) => g.fillText(l, 16, 44 + i * 18));
}

/** La llegenda, partida per « · » en tantes línies com calgui perquè no es talli (tasca 1111). */
function legendLines(g: CanvasRenderingContext2D, legend: string, max: number): string[] {
  const out: string[] = [];
  for (const part of legend.split(' · ')) {
    const last = out.length ? out[out.length - 1]! : null;
    if (last !== null && g.measureText(`${last} · ${part}`).width <= max) out[out.length - 1] = `${last} · ${part}`;
    else out.push(part);
  }
  return out;
}

/** On es prova de posar un nom, del seu lloc cap enfora: amunt i avall, i una mica de costat. */
const TRIES: [number, number][] = [0, 14, -14, 28, -28, 42, -42, 56, -56]
  .flatMap((dy) => [0, 24, -24, 48, -48].map((dx): [number, number] => [dx, dy]))
  .sort((a, b) => Math.hypot(a[0] * 0.6, a[1]) - Math.hypot(b[0] * 0.6, b[1]));

interface Label {
  text: string;
  x: number;
  y: number;
  /** Com més alt, abans es posa (i els altres s'aparten): el destí, les estacions, els llocs, els planetes, la boira. */
  prio: number;
  color: string;
  font: string;
  align: CanvasTextAlign;
}

/**
 * Pinta els noms del mapa sense que es trepitgin: per ordre d'importància, cadascun al seu lloc o, si hi ha un altre
 * nom, una mica més avall o més amunt; si no hi cap, els de poca importància no hi surten (i els altres, al seu lloc).
 */
function placeLabels(g: CanvasRenderingContext2D, labels: Label[], W: number, H: number, marks: [number, number, number, number][] = [], legend: string[] = []) {
  // (el títol i la llegenda, a dalt a l'esquerra, ja hi són; i els senyals)
  g.font = FONT;
  const wide = Math.max(0, ...legend.map((l) => g.measureText(l).width));
  const taken: [number, number, number, number][] = [[0, 8, 30 + wide, 54 + Math.max(0, legend.length - 1) * 18], ...marks];
  const hits = (r: [number, number, number, number]) => taken.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1]);
  const put: Label[] = [];
  for (const l of [...labels].sort((a, b) => b.prio - a.prio)) {
    // (el far de Ferrum i l'estació del far són al mateix lloc: el nom una sola vegada)
    if (put.some((o) => o.text.startsWith(l.text) && Math.hypot(o.x - l.x, o.y - l.y) < 40)) continue;
    put.push(l);
    g.font = l.font;
    const w = g.measureText(l.text).width;
    // (dins del marc: el que en sortiria per un costat, es fa enrere)
    const x0 = THREE.MathUtils.clamp(l.align === 'right' ? l.x - w : l.align === 'center' ? l.x - w / 2 : l.x, 4, Math.max(4, W - w - 4));
    // (on va: al seu lloc, o una mica més avall o amunt, o una mica de costat; el primer lloc lliure)
    const rect = ([dx, dy]: [number, number]): [number, number, number, number] => [x0 + dx - 2, l.y + dy - 8, x0 + dx + w + 2, l.y + dy + 8];
    const at = TRIES.find((d) => !hits(rect(d)) && l.y + d[1] > 8 && l.y + d[1] < H - 8 && x0 + d[0] > 2 && x0 + d[0] + w < W - 2);
    // (si no hi cap enlloc: els noms de les estacions i el destí, al seu lloc igualment; els altres, no)
    if (at === undefined && l.prio < 5) continue;
    const [dx, dy] = at ?? [0, 0];
    taken.push(rect([dx, dy]));
    g.fillStyle = l.color;
    g.textAlign = 'left';
    g.fillText(l.text, x0 + dx, l.y + dy);
  }
  g.font = FONT;
}

/**
 * La boira d'una zona: un disc fosc i esvaït a la vora, amb unes taques més clares que es mouen a poc a poc (sempre
 * les mateixes: no parpelleja).
 */
function drawFog(g: CanvasRenderingContext2D, x: number, y: number, r: number, time: number) {
  const base = g.createRadialGradient(x, y, r * 0.2, x, y, r * 1.08);
  base.addColorStop(0, 'rgba(58, 52, 86, 0.97)');
  base.addColorStop(0.8, 'rgba(50, 45, 76, 0.93)');
  base.addColorStop(1, 'rgba(40, 36, 64, 0)');
  g.fillStyle = base;
  g.beginPath();
  g.arc(x, y, r * 1.08, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996 + time * 0.03 * (i % 2 ? 1 : -1);
    const d = r * (0.15 + 0.7 * ((i * 0.618) % 1));
    const bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d, br = r * (0.18 + 0.14 * ((i * 0.37) % 1));
    const b = g.createRadialGradient(bx, by, 0, bx, by, br);
    b.addColorStop(0, 'rgba(150, 140, 190, 0.2)');
    b.addColorStop(1, 'rgba(150, 140, 190, 0)');
    g.fillStyle = b;
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
  }
}

/** El radar: un cercle al voltant de la nau, amb el morro amunt. La distància va amb arrel quadrada: el que és a prop
 * ocupa més lloc (s'hi veuen bé les guardes i les roques del costat), i el que és lluny queda a la vora. */
export class Radar {
  /** Es redibuixa unes 15 vegades per segon, no a cada fotograma (al mòbil pesa): quan es va dibuixar (ms). */
  private drawn = -Infinity;
  private static readonly EVERY = 60;
  private readonly cv = document.getElementById('radar') as HTMLCanvasElement;
  static readonly REACH = 1400;
  private readonly inv = new THREE.Quaternion();
  private readonly l = new THREE.Vector3();

  /** `blind`: dins de la Boira, el radar no hi veu res (només soroll). */
  draw(world: World, player: Ship, points: MapPoint[], destination: THREE.Vector3 | null, blind = false) {
    const now = performance.now();
    if (now - this.drawn < Radar.EVERY) return;
    this.drawn = now;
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
    if (blind) {
      g.fillStyle = 'rgba(201, 212, 228, 0.35)';
      for (let i = 0; i < 140; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R;
        g.fillRect(c + Math.cos(a) * r, c + Math.sin(a) * r, 1.5, 1.5);
      }
      g.fillStyle = 'rgba(201, 212, 228, 0.8)';
      g.font = '600 11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(t('ui.game.fog.radar'), c, c + 4);
      return;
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
