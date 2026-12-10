/**
 * La vista des de la cabina (V): una cabina en 3D per a cada classe de nau, pintada a la seva escena i per sobre del
 * món (es neteja la profunditat entremig: mai no s'hi fica res de fora).
 *
 * La closca és una esfera (o un el·lipsoide) al voltant dels ulls de la pilot, amb una textura pintada en un canvas: els
 * plafons, les juntes, els reblons, la brutícia i els forats dels vidres (alfa). Les finestres es descriuen en graus
 * (azimut a la dreta, elevació amunt) i el canvas és el mateix pla: el que es dibuixa és el que es veu. Sota, la consola
 * (un tros de cilindre), amb el tauler de sobre fins al vidre i les pantalles, que es repinten amb les dades del vol.
 *
 * La cabina va lligada a la nau i el cap (la càmera) s'endarrereix una mica: quan acceleres, frenes o gires, el
 * marc es mou davant dels ulls. El sol hi entra per les finestres i fa ombres (tret de la qualitat baixa).
 */
import * as THREE from 'three';

/** [azimut, elevació] en graus: azimut positiu a la dreta, elevació positiva amunt. */
type Pt = [number, number];
interface Pane { pts: Pt[]; round: number }
type ScreenKind = 'speed' | 'shields' | 'water' | 'stick';
interface Screen { kind: ScreenKind; az: number; el: number; w: number; h: number }
interface Ink { bg: string; fg: string; accent: string; warn: string }

interface Style {
  /** El radi de la closca (m) i com s'estira (x a la dreta, y amunt, z endavant). */
  r: number;
  squash?: [number, number, number];
  /** Els plafons: el color de dalt i el de baix, les juntes, el color de la nau i el de la goma dels vidres. */
  panel: [string, string];
  line: string;
  trim: string;
  gasket: string;
  metal: number;
  rough: number;
  panes: Pane[];
  /** Les juntes dels plafons (segments en graus). */
  seams: [Pt, Pt][];
  /** Reblons al llarg de les juntes, cada tants graus. */
  rivets?: number;
  /** Franges de perill (grogues i fosques) entre dues elevacions. */
  hazard?: [number, number];
  /** Teixit de carboni als plafons. */
  weave?: boolean;
  /** Un sostre ple d'interruptors (les naus grosses). */
  overhead?: boolean;
  /** La brutícia, de 0 a 1. */
  grime: number;
  /** La consola: l'elevació de dalt, la distància (part del radi), mitja amplada (graus) i el color. */
  dashTop: number;
  dashR: number;
  dashAz: number;
  dash: string;
  screens: Screen[];
  ink: Ink;
  /** Rellotges d'agulla en comptes de pantalles. */
  analog?: boolean;
  glass: string;
  /** Llumetes que parpellegen a la consola. */
  lamps: number;
}

const rect = (a0: number, a1: number, e0: number, e1: number, round = 3): Pane => ({ pts: [[a0, e0], [a1, e0], [a1, e1], [a0, e1]], round });
const poly = (pts: Pt[], round = 2): Pane => ({ pts, round });
/** La mateixa finestra a l'altre costat. */
const mirror = (p: Pane): Pane => ({ pts: p.pts.map(([a, e]) => [-a, e] as Pt).reverse(), round: p.round });
const both = (p: Pane): Pane[] => [p, mirror(p)];
const ellipse = (ca: number, ce: number, ra: number, re: number, n = 40): Pane => ({
  pts: Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [ca + Math.cos(a) * ra, ce + Math.sin(a) * re] as Pt; }),
  round: 0,
});
/** Juntes verticals (a cada azimut, entre dues elevacions) i horitzontals. */
const vSeams = (az: number[], e0: number, e1: number): [Pt, Pt][] => az.flatMap((a) => [[[a, e0], [a, e1]] as [Pt, Pt]]);
const hSeams = (el: number[], a0: number, a1: number): [Pt, Pt][] => el.map((e) => [[a0, e], [a1, e]] as [Pt, Pt]);
const sym = (xs: number[]) => xs.flatMap((x) => (x === 0 ? [0] : [x, -x]));

const STYLES: Record<string, Style> = {
  // La Bessona: la nau de feina de la Confraria. Blanca i corall, el vidre gran al davant, dos de costat i dues
  // claraboies.
  gull: {
    r: 1.35, panel: ['#d9d3ee', '#aaa3c2'], line: '#7d7698', trim: '#ff8e6e', gasket: '#2a2540', metal: 0.15, rough: 0.55,
    panes: [rect(-30, 30, -17, 25, 4), ...both(poly([[34, -18], [96, -13], [96, 15], [34, 23]], 3)), rect(-24, -3, 31, 46, 3), rect(3, 24, 31, 46, 3)],
    seams: [...vSeams(sym([0, 52, 75]), 28, 80), ...hSeams([52, 64], -110, 110), ...vSeams(sym([70, 102]), -80, -20)],
    rivets: 3.5, grime: 0.25,
    dashTop: -13, dashR: 0.62, dashAz: 60, dash: '#2b2640',
    screens: [{ kind: 'shields', az: -25, el: -20, w: 0.24, h: 0.15 }, { kind: 'speed', az: 0, el: -19, w: 0.3, h: 0.17 }, { kind: 'water', az: 25, el: -20, w: 0.24, h: 0.15 }],
    ink: { bg: '#0b2a30', fg: '#7ef0d0', accent: '#ff8e6e', warn: '#ff4a4a' }, glass: '#bfe8ff', lamps: 8,
  },
  // La Falzia: de curses. Una bombolla de vidre, sense pals al davant (només l'arc de dalt), baixa i estreta, de carboni.
  swift: {
    r: 1.15, squash: [1, 0.85, 1.1], panel: ['#2a2d33', '#16181c'], line: '#3c4048', trim: '#ff5a3c', gasket: '#0d0e10', metal: 0.35, rough: 0.35,
    panes: [rect(-104, 104, -12, 28, 2), rect(-104, -1.4, 32, 74, 2), rect(1.4, 104, 32, 74, 2)],
    seams: [...vSeams(sym([40, 80]), -80, -16)], weave: true, grime: 0.08,
    dashTop: -10, dashR: 0.56, dashAz: 40, dash: '#17181c',
    screens: [{ kind: 'stick', az: -19, el: -14, w: 0.13, h: 0.1 }, { kind: 'speed', az: 0, el: -13, w: 0.24, h: 0.11 }, { kind: 'shields', az: 19, el: -14, w: 0.13, h: 0.1 }, { kind: 'water', az: 33, el: -15, w: 0.08, h: 0.1 }],
    ink: { bg: '#140a08', fg: '#ffb27a', accent: '#ff5a3c', warn: '#ff2a2a' }, glass: '#ffd9c0', lamps: 4,
  },
  // La Llavor: una càpsula petita. Un ull de bou gran i rodó, dos de petits als costats; crema i verda.
  seed: {
    r: 0.95, panel: ['#e8e0c8', '#c2b99a'], line: '#9a9178', trim: '#5fbf8f', gasket: '#3c4a3a', metal: 0.1, rough: 0.6,
    panes: [ellipse(0, 4, 44, 30), ellipse(60, 2, 9, 11, 24), ellipse(-60, 2, 9, 11, 24)],
    seams: [...vSeams(sym([0, 70, 92]), 50, 85), ...hSeams([56, 70], -110, 110)], rivets: 3, grime: 0.3,
    dashTop: -18, dashR: 0.62, dashAz: 34, dash: '#3a4436',
    screens: [{ kind: 'shields', az: -15, el: -22, w: 0.1, h: 0.08 }, { kind: 'speed', az: 0, el: -22, w: 0.12, h: 0.09 }, { kind: 'water', az: 15, el: -22, w: 0.1, h: 0.08 }],
    ink: { bg: '#0c2016', fg: '#9cf5b8', accent: '#ffd166', warn: '#ff5a5a' }, glass: '#d0ffe0', lamps: 3,
  },
  // El Mussol: d'amagar-se. Fosc i mat, vidres estrets i de cantells, la llum dels instruments baixa i vermellosa.
  owl: {
    r: 1.25, panel: ['#1f1d27', '#121017'], line: '#2e2a3a', trim: '#6b5fa8', gasket: '#09080d', metal: 0.2, rough: 0.8,
    panes: [poly([[-24, -12], [24, -12], [31, 3], [18, 15], [-18, 15], [-31, 3]], 1), ...both(poly([[37, -8], [82, -3], [82, 6], [41, 10]], 1))],
    seams: [[[-18, 15], [-34, 60]], [[18, 15], [34, 60]], [[31, 3], [70, 30]], [[-31, 3], [-70, 30]], [[-34, 60], [34, 60]], [[0, 15], [0, 85]], [[82, 6], [110, 40]], [[-82, 6], [-110, 40]]],
    grime: 0.12,
    dashTop: -11, dashR: 0.6, dashAz: 52, dash: '#121017',
    screens: [{ kind: 'shields', az: -22, el: -14, w: 0.2, h: 0.12 }, { kind: 'speed', az: 0, el: -13, w: 0.24, h: 0.13 }, { kind: 'water', az: 22, el: -14, w: 0.2, h: 0.12 }],
    ink: { bg: '#120606', fg: '#e8704a', accent: '#a04a3a', warn: '#ff3030' }, glass: '#9a90c0', lamps: 3,
  },
  // La Vespa: franges grogues i fosques, finestres d'hexàgon.
  wasp: {
    r: 1.25, panel: ['#2d2c27', '#1b1a17'], line: '#45433a', trim: '#ffc83a', gasket: '#121110', metal: 0.3, rough: 0.5,
    panes: [poly([[-22, -16], [22, -16], [32, 3], [22, 22], [-22, 22], [-32, 3]], 2), ...both(poly([[37, -12], [62, -10], [73, 3], [62, 18], [40, 16]], 2))],
    seams: [...vSeams(sym([0, 48, 85]), 36, 85), ...hSeams([36], -110, 110)], hazard: [26, 33], rivets: 4, grime: 0.2,
    dashTop: -13, dashR: 0.62, dashAz: 50, dash: '#22211d',
    screens: [{ kind: 'shields', az: -22, el: -19, w: 0.2, h: 0.13 }, { kind: 'speed', az: 0, el: -18, w: 0.24, h: 0.14 }, { kind: 'water', az: 22, el: -19, w: 0.2, h: 0.13 }],
    ink: { bg: '#1a1404', fg: '#ffd34a', accent: '#ff8e3a', warn: '#ff3a3a' }, glass: '#fff0b0', lamps: 6,
  },
  // La Cigonya: la d'auxili. Blanca i neta, vidres alts i una claraboia; la consola clara.
  stork: {
    r: 1.45, squash: [1, 1.08, 1], panel: ['#f2f0ee', '#cfcdcb'], line: '#adaba9', trim: '#4ac9a0', gasket: '#7b8a88', metal: 0.05, rough: 0.45,
    panes: [rect(-26, 26, -22, 34, 5), ...both(poly([[30, -22], [80, -17], [80, 26], [30, 34]], 4)), rect(-22, 22, 41, 62, 6)],
    seams: [...hSeams([38, 68], -110, 110), ...vSeams(sym([28, 55]), 38, 85), ...vSeams(sym([85]), -80, 40)], grime: 0.06,
    dashTop: -17, dashR: 0.66, dashAz: 58, dash: '#dedcda',
    screens: [{ kind: 'shields', az: -27, el: -23, w: 0.22, h: 0.14 }, { kind: 'stick', az: -9, el: -23, w: 0.13, h: 0.12 }, { kind: 'speed', az: 9, el: -23, w: 0.13, h: 0.12 }, { kind: 'water', az: 27, el: -23, w: 0.22, h: 0.14 }],
    ink: { bg: '#062a24', fg: '#7ef0d0', accent: '#ffffff', warn: '#ff5a6a' }, glass: '#e0fff6', lamps: 6,
  },
  // La Mula: de càrrega. Pintura taronja gastada, molts vidres petits amb pals gruixuts, reblons i rellotges d'agulla.
  mule: {
    r: 1.5, panel: ['#c8743a', '#94511f'], line: '#5a3216', trim: '#ffd166', gasket: '#24201c', metal: 0.25, rough: 0.7,
    panes: [rect(-15, 15, -17, 14, 1.5), ...both(rect(19, 48, -16, 14, 1.5)), rect(-15, 15, 18, 30, 1.5), ...both(rect(19, 48, 18, 29, 1.5)), ...both(rect(53, 86, -14, 20, 1.5))],
    seams: [...vSeams(sym([0, 34, 67, 98]), 33, 85), ...hSeams([33, 52, 70], -110, 110), ...vSeams(sym([60, 92]), -80, -18)], rivets: 3, grime: 0.6,
    dashTop: -12, dashR: 0.6, dashAz: 62, dash: '#4a4038',
    screens: [{ kind: 'shields', az: -24, el: -17, w: 0.18, h: 0.16 }, { kind: 'speed', az: 0, el: -17, w: 0.2, h: 0.18 }, { kind: 'water', az: 24, el: -17, w: 0.18, h: 0.16 }],
    ink: { bg: '#e8e0cc', fg: '#1d1a16', accent: '#d23a1a', warn: '#d23a1a' }, analog: true, glass: '#fff2dc', lamps: 5,
  },
  // L'Escarabat: blindat. Una espitllera ampla i baixa, plaques gruixudes amb cargols, instruments vermells.
  beetle: {
    r: 1.3, panel: ['#4d5746', '#30372c'], line: '#20251c', trim: '#c0392b', gasket: '#15180f', metal: 0.55, rough: 0.55,
    panes: [poly([[-46, -8], [46, -8], [42, 9], [-42, 9]], 1.5), ...both(poly([[52, -5], [77, -3], [77, 4], [54, 6]], 1))],
    seams: [...hSeams([16, 42, 64], -110, 110), ...vSeams(sym([0, 30, 62, 95]), 16, 85), ...vSeams(sym([50, 88]), -80, -14)], rivets: 6, grime: 0.4,
    dashTop: -11, dashR: 0.58, dashAz: 56, dash: '#2c3228',
    screens: [{ kind: 'shields', az: -24, el: -14, w: 0.2, h: 0.12 }, { kind: 'speed', az: 0, el: -13, w: 0.22, h: 0.13 }, { kind: 'stick', az: 20, el: -14, w: 0.12, h: 0.11 }, { kind: 'water', az: 34, el: -15, w: 0.1, h: 0.11 }],
    ink: { bg: '#1a0606', fg: '#ff6a4a', accent: '#ffb27a', warn: '#ff2a2a' }, glass: '#c8d0b8', lamps: 5,
  },
  // El Corb: blau fosc, equilibrat; vidres de cinc costats i dues celles a dalt.
  cormorant: {
    r: 1.35, panel: ['#2a3346', '#1a2030'], line: '#3c4864', trim: '#5ab4ff', gasket: '#10141e', metal: 0.3, rough: 0.45,
    panes: [rect(-29, 29, -17, 22, 3), ...both(poly([[33, -17], [83, -12], [83, 10], [60, 22], [33, 22]], 3)), rect(-27, -2.5, 27, 40, 3), rect(2.5, 27, 27, 40, 3)],
    seams: [...hSeams([46, 66], -110, 110), ...vSeams(sym([0, 45, 88]), 46, 85), ...vSeams(sym([66, 96]), -80, -18)], rivets: 4.5, grime: 0.15,
    dashTop: -13, dashR: 0.63, dashAz: 58, dash: '#1a2030',
    screens: [{ kind: 'shields', az: -24, el: -19, w: 0.22, h: 0.14 }, { kind: 'speed', az: 0, el: -18, w: 0.26, h: 0.15 }, { kind: 'water', az: 24, el: -19, w: 0.22, h: 0.14 }],
    ink: { bg: '#061624', fg: '#8fd4ff', accent: '#ffd166', warn: '#ff5a5a' }, glass: '#c0dcff', lamps: 6,
  },
  // La Tortuga: un pont. Una franja de vidres amb pals, la consola fonda i el sostre ple d'interruptors.
  tortoise: {
    r: 2.2, squash: [1.25, 0.8, 1], panel: ['#6f7d5c', '#4c5739'], line: '#363f2a', trim: '#ffd166', gasket: '#20241a', metal: 0.2, rough: 0.65,
    panes: [rect(-14, 14, -13, 16, 2), ...both(rect(18, 46, -13, 16, 2)), ...both(rect(50, 78, -12, 15, 2)), ...both(rect(82, 104, -11, 14, 2))],
    seams: [...hSeams([22, 60], -110, 110), ...vSeams(sym([16, 48, 80]), -80, -20)], rivets: 3, overhead: true, grime: 0.35,
    dashTop: -12, dashR: 0.55, dashAz: 78, dash: '#3a4230',
    screens: [{ kind: 'stick', az: -36, el: -18, w: 0.26, h: 0.2 }, { kind: 'shields', az: -12, el: -18, w: 0.32, h: 0.2 }, { kind: 'speed', az: 12, el: -18, w: 0.32, h: 0.2 }, { kind: 'water', az: 36, el: -18, w: 0.26, h: 0.2 }],
    ink: { bg: '#0e1a0a', fg: '#b8f07e', accent: '#ffd166', warn: '#ff5a3a' }, glass: '#e8f0c8', lamps: 12,
  },
  // La Cantimplora: un pont arrodonit, gris i verd aigua; vidres rodons.
  cantimplora: {
    r: 2.4, squash: [1.2, 0.9, 1], panel: ['#cfd8cf', '#9eab9f'], line: '#7f8c80', trim: '#2a9f86', gasket: '#2c3a36', metal: 0.1, rough: 0.55,
    panes: [rect(-20, 20, -15, 20, 8), ...both(rect(24, 56, -14, 18, 8)), ...both(rect(60, 94, -12, 16, 8))],
    seams: [...hSeams([26, 62], -110, 110), ...vSeams(sym([22, 58, 96]), -80, -20)], rivets: 4, overhead: true, grime: 0.2,
    dashTop: -13, dashR: 0.56, dashAz: 76, dash: '#33423e',
    screens: [{ kind: 'stick', az: -36, el: -19, w: 0.26, h: 0.2 }, { kind: 'shields', az: -12, el: -19, w: 0.32, h: 0.2 }, { kind: 'speed', az: 12, el: -19, w: 0.32, h: 0.2 }, { kind: 'water', az: 36, el: -19, w: 0.26, h: 0.2 }],
    ink: { bg: '#062018', fg: '#7ef0d0', accent: '#ffb27a', warn: '#ff5a5a' }, glass: '#d8fff0', lamps: 12,
  },
};

/** Les dades del vol que ensenyen els instruments. */
export interface CockpitData {
  speed: number;
  maxSpeed: number;
  boostSpeed: number;
  throttle: number;
  boosting: boolean;
  cruising: boolean;
  shield: number;
  hull: number;
  /** La part del dipòsit d'aigua (0..1), o null si no se'n gasta. */
  water: number | null;
  pitch: number;
  yaw: number;
  roll: number;
}

// La closca es pinta en aquest tros del cel (graus): prou per a tot el que es veu mirant endavant.
const AZ0 = -112, AZ1 = 112, EL0 = -82, EL1 = 86;
const TW = 2048, TH = 1024;
const px = (az: number) => ((az - AZ0) / (AZ1 - AZ0)) * TW;
const py = (el: number) => ((EL1 - el) / (EL1 - EL0)) * TH;
/** Píxels per grau, en horitzontal (en vertical, una mica més). */
const PPD = TW / (AZ1 - AZ0);
const D = Math.PI / 180;

/** Un generador de nombres pseudoaleatoris, per pintar sempre igual la mateixa nau. */
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function panePath(g: CanvasRenderingContext2D, p: Pane) {
  const pts = p.pts.map(([a, e]) => [px(a), py(e)] as [number, number]);
  g.beginPath();
  if (!p.round) {
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    return;
  }
  const n = pts.length, r = p.round * PPD;
  const mid = (i: number) => { const a = pts[i % n]!, b = pts[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const m0 = mid(n - 1);
  g.moveTo(m0[0]!, m0[1]!);
  for (let i = 0; i < n; i++) {
    const c = pts[i]!, m = mid(i);
    g.arcTo(c[0], c[1], m[0]!, m[1]!, r);
  }
  g.closePath();
}

/** La textura de la closca (color i alfa: els vidres són forats) i la de relleu. */
function paintShell(name: string, s: Style): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const rand = rng(name);
  const c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = b.width = TW;
  c.height = b.height = TH;
  const g = c.getContext('2d')!, k = b.getContext('2d')!;

  // Els plafons: un degradat de dalt a baix, amb una mica de soroll de pintura.
  const grad = g.createLinearGradient(0, 0, 0, TH);
  grad.addColorStop(0, s.panel[0]);
  grad.addColorStop(1, s.panel[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, TW, TH);
  k.fillStyle = '#808080';
  k.fillRect(0, 0, TW, TH);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.035)';
    g.fillRect(rand() * TW, rand() * TH, 2 + rand() * 6, 2 + rand() * 6);
  }
  if (s.weave) {
    for (let y = 0; y < TH; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < TW; x += 16) {
      g.fillStyle = 'rgba(255,255,255,0.035)';
      g.fillRect(x, y, 8, 8);
      k.fillStyle = 'rgba(160,160,160,0.5)';
      k.fillRect(x, y, 8, 8);
    }
  }
  if (s.hazard) {
    const y0 = py(s.hazard[1]), y1 = py(s.hazard[0]);
    g.save();
    g.beginPath();
    g.rect(0, y0, TW, y1 - y0);
    g.clip();
    g.fillStyle = '#16150f';
    g.fillRect(0, y0, TW, y1 - y0);
    g.fillStyle = s.trim;
    for (let x = -200; x < TW + 200; x += 56) {
      g.beginPath();
      g.moveTo(x, y1);
      g.lineTo(x + 28, y1);
      g.lineTo(x + 28 + (y1 - y0), y0);
      g.lineTo(x + (y1 - y0), y0);
      g.fill();
    }
    g.restore();
  }
  if (s.overhead) {
    // Fileres d'interruptors al sostre, amb algun llum encès.
    for (let e = 30; e < 62; e += 4) for (let a = -34; a <= 34; a += 2.6) {
      if (rand() < 0.15) continue;
      const x = px(a), y = py(e), w = 0.3 * PPD / Math.cos(e * D), h = 4 + rand() * 4;
      g.fillStyle = '#1c1f18';
      g.fillRect(x - w, y - h, w * 2, h * 2);
      k.fillStyle = '#c0c0c0';
      k.fillRect(x - w, y - h, w * 2, h * 2);
      if (rand() < 0.35) {
        g.fillStyle = rand() < 0.7 ? s.ink.fg : s.ink.accent;
        g.fillRect(x - 3, y - 3, 6, 6);
      }
    }
  }

  // Les juntes, amb la vora clara a sota, i els reblons.
  g.lineCap = 'round';
  for (const [p, q] of s.seams) {
    for (const [ctx, col, w, dy] of [[g, s.line, 3, 0], [g, 'rgba(255,255,255,0.18)', 1.5, 2.5], [k, '#303030', 4, 0]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(px(p[0]), py(p[1]) + dy);
      ctx.lineTo(px(q[0]), py(q[1]) + dy);
      ctx.stroke();
    }
    if (s.rivets) {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.floor(len / s.rivets);
      for (let i = 0; i <= n; i++) {
        const a = p[0] + ((q[0] - p[0]) * i) / Math.max(1, n), e = p[1] + ((q[1] - p[1]) * i) / Math.max(1, n);
        const off = Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? [0, 9] : [9, 0];
        for (const sgn of [-1, 1]) {
          const x = px(a) + sgn * off[0]! / Math.cos(e * D), y = py(e) + sgn * off[1]!;
          g.fillStyle = s.line;
          g.beginPath();
          g.ellipse(x, y, 3.2 / Math.cos(e * D), 3.2, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.3)';
          g.beginPath();
          g.ellipse(x - 1, y - 1, 1.4 / Math.cos(e * D), 1.4, 0, 0, Math.PI * 2);
          g.fill();
          k.fillStyle = '#ffffff';
          k.beginPath();
          k.ellipse(x, y, 3.6 / Math.cos(e * D), 3.6, 0, 0, Math.PI * 2);
          k.fill();
        }
      }
    }
  }

  // La brutícia: taques fosques, més a baix i a les cantonades dels vidres.
  for (let i = 0; i < 70 * s.grime; i++) {
    const x = rand() * TW, y = TH * (0.25 + rand() * 0.75), r = 20 + rand() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(20,14,8,${0.18 * s.grime + 0.04})`);
    gr.addColorStop(1, 'rgba(20,14,8,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 400 * s.grime; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.04 + rand() * 0.06})`;
    g.lineWidth = 1;
    const x = rand() * TW, y = rand() * TH;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 8);
    g.stroke();
  }

  // Els vidres: l'ombra al voltant, la goma i el cantell clar, i el forat.
  for (const p of s.panes) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)';
    g.shadowBlur = 26;
    panePath(g, p);
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 22;
    g.stroke();
    g.restore();
    panePath(g, p);
    g.strokeStyle = s.gasket;
    g.lineWidth = 16;
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 19;
    g.globalCompositeOperation = 'destination-over';
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    // (el color de la nau, una línia prima al voltant dels vidres de davant)
    if (p.pts.some(([a]) => Math.abs(a) < 35)) {
      g.strokeStyle = s.trim;
      g.lineWidth = 3;
      g.globalAlpha = 0.55;
      g.stroke();
      g.globalAlpha = 1;
    }
    panePath(k, p);
    k.strokeStyle = '#ffffff';
    k.lineWidth = 20;
    k.stroke();
    k.strokeStyle = '#d0d0d0';
    k.lineWidth = 10;
    k.stroke();
  }
  // (el forat: el que compta és l'alfa del color, que ha de ser sencer)
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (const p of s.panes) {
    panePath(g, p);
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bump = new THREE.CanvasTexture(b);
  for (const t of [map, bump]) t.anisotropy = 4;
  return { map, bump };
}

/** La direcció d'un punt de la closca (sense estirar). */
function dir(az: number, el: number, out = new THREE.Vector3()) {
  return out.set(Math.cos(el * D) * Math.sin(az * D), Math.sin(el * D), -Math.cos(el * D) * Math.cos(az * D));
}

/** La closca: una graella d'azimut i elevació, amb les coordenades de textura del mateix pla. */
function shellGeometry(r: number, squash: [number, number, number]) {
  const step = 3, nx = Math.round((AZ1 - AZ0) / step), ny = Math.round((EL1 - EL0) / step);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3();
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const az = AZ0 + (i / nx) * (AZ1 - AZ0), el = EL0 + (j / ny) * (EL1 - EL0);
    dir(az, el, v).multiplyScalar(r);
    pos.push(v.x * squash[0], v.y * squash[1], v.z * squash[2]);
    uv.push(i / nx, j / ny);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** On toca la closca, mirant en una direcció. */
function onShell(s: Style, az: number, el: number, k = 1) {
  const sq = s.squash ?? [1, 1, 1];
  const v = dir(az, el).multiply(new THREE.Vector3(1 / sq[0], 1 / sq[1], 1 / sq[2]));
  return dir(az, el).multiplyScalar((s.r * k) / v.length());
}

/** La consola: la cara de davant (un tros de cilindre), el tauler de sobre fins a la closca, i les dues tapes. */
function dashGeometry(s: Style) {
  const rd = s.r * s.dashR, yTop = rd * Math.tan(s.dashTop * D), yBot = -s.r * 1.2, lip = 0.05 * s.r;
  const sill = s.dashTop + 2.5;
  const n = Math.ceil(s.dashAz / 3) * 2;
  const pos: number[] = [], idx: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const o = pos.length / 3;
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
    idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  };
  const at = (az: number, h: number, y: number) => new THREE.Vector3(h * Math.sin(az * D), y, -h * Math.cos(az * D));
  for (let i = 0; i < n; i++) {
    const a0 = -s.dashAz + (i / n) * 2 * s.dashAz, a1 = -s.dashAz + ((i + 1) / n) * 2 * s.dashAz;
    // la cara de davant, i el cantell que sobresurt per sobre de les pantalles
    quad(at(a0, rd, yBot), at(a1, rd, yBot), at(a0, rd, yTop - lip * 0.6), at(a1, rd, yTop - lip * 0.6));
    quad(at(a0, rd, yTop - lip * 0.6), at(a1, rd, yTop - lip * 0.6), at(a0, rd - lip, yTop - lip * 0.6), at(a1, rd - lip, yTop - lip * 0.6));
    quad(at(a0, rd - lip, yTop - lip * 0.6), at(a1, rd - lip, yTop - lip * 0.6), at(a0, rd - lip, yTop), at(a1, rd - lip, yTop));
    // el tauler de sobre, fins a la closca (sota els vidres)
    quad(at(a0, rd - lip, yTop), at(a1, rd - lip, yTop), onShell(s, a0, sill, 0.995), onShell(s, a1, sill, 0.995));
  }
  // les tapes dels costats, fins a la closca
  for (const a of [-s.dashAz, s.dashAz]) {
    const top = onShell(s, a, sill, 0.995), bot = onShell(s, a, -78, 0.995);
    quad(at(a, rd, yBot), at(a, rd - lip, yTop), new THREE.Vector3(bot.x, yBot, bot.z), top);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const g2 = geo.toNonIndexed();
  g2.computeVertexNormals();
  return g2;
}

/** Una pantalla (o un rellotge): un canvas que es repinta. */
class Display {
  readonly mesh: THREE.Mesh;
  private readonly g: CanvasRenderingContext2D;
  private readonly tex: THREE.CanvasTexture;
  private readonly W: number;
  private readonly H: number;

  constructor(readonly def: Screen, private readonly ink: Ink, private readonly analog: boolean, s: Style) {
    const c = document.createElement('canvas');
    this.W = c.width = 256;
    this.H = c.height = Math.round((256 * def.h) / def.w);
    this.g = c.getContext('2d')!;
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false });
    const geo = analog ? new THREE.CircleGeometry(Math.min(def.w, def.h) / 2, 40) : new THREE.PlaneGeometry(def.w, def.h);
    if (analog) {
      // (el rellotge rodó: les coordenades de textura, del quadrat del mig del canvas)
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute, sz = Math.min(def.w, def.h);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * (sz / def.w), 0.5 + (uv.getY(i) - 0.5) * (sz / def.h));
    }
    this.mesh = new THREE.Mesh(geo, mat);
    // El marc (més gran, fosc), al darrere.
    const bezelGeo = analog ? new THREE.CircleGeometry(Math.min(def.w, def.h) / 2 + 0.012, 40) : new THREE.PlaneGeometry(def.w + 0.02, def.h + 0.02);
    const bezel = new THREE.Mesh(bezelGeo, new THREE.MeshStandardMaterial({ color: analog ? '#8a7a5a' : '#0a0a0c', metalness: analog ? 0.8 : 0.3, roughness: 0.4 }));
    bezel.position.z = -0.004;
    bezel.receiveShadow = true;
    this.mesh.add(bezel);
    const rd = s.r * s.dashR - 0.008;
    const yTop = s.r * s.dashR * Math.tan(s.dashTop * D);
    const p = new THREE.Vector3(rd * Math.sin(def.az * D), 0, -rd * Math.cos(def.az * D));
    p.y = Math.min(rd * Math.tan(def.el * D), yTop - def.h / 2 - 0.07 * s.r);
    this.mesh.position.copy(p);
    // (dreta, arran de la cara de la consola: si mirés als ulls, la part de dalt quedaria dins la consola)
    this.mesh.lookAt(0, p.y, 0);
  }

  draw(d: CockpitData, t: number) {
    const { g, W, H, ink } = this;
    g.fillStyle = ink.bg;
    g.fillRect(0, 0, W, H);
    if (this.analog) this.drawAnalog(d);
    else this.drawDigital(d, t);
    if (!this.analog) {
      // les línies de la pantalla
      g.fillStyle = 'rgba(0,0,0,0.18)';
      for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    }
    this.tex.needsUpdate = true;
  }

  private drawDigital(d: CockpitData, t: number) {
    const { g, W, H, ink } = this;
    const lowHull = d.hull < 0.3;
    g.strokeStyle = ink.fg;
    g.fillStyle = ink.fg;
    g.lineWidth = 3;
    g.font = `bold ${Math.round(H * 0.4)}px ui-monospace, Menlo, monospace`;
    g.textBaseline = 'middle';
    switch (this.def.kind) {
      case 'speed': {
        g.textAlign = 'left';
        g.fillText(String(Math.round(d.speed)).padStart(3, ' '), W * 0.06, H * 0.36);
        g.font = `bold ${Math.round(H * 0.17)}px ui-monospace, Menlo, monospace`;
        g.textAlign = 'right';
        g.fillStyle = d.cruising || (d.boosting && Math.floor(t * 6) % 2) ? ink.accent : ink.fg;
        if (d.cruising || d.boosting) g.fillText(d.cruising ? '>>>' : '>>', W * 0.94, H * 0.36);
        // l'accelerador (el contorn) i la velocitat (ple), sobre el màxim amb turbo
        const x = W * 0.06, y = H * 0.68, w = W * 0.88, h = H * 0.18, top = d.boostSpeed;
        g.globalAlpha = 0.35;
        g.fillStyle = ink.fg;
        g.fillRect(x, y, w * Math.min(1, (d.throttle * d.maxSpeed) / top), h);
        g.globalAlpha = 1;
        g.fillStyle = d.speed > d.maxSpeed + 1 ? ink.accent : ink.fg;
        g.fillRect(x, y + h * 0.3, w * Math.min(1, d.speed / top), h * 0.4);
        g.strokeRect(x, y, w, h);
        g.beginPath();
        g.moveTo(x + (w * d.maxSpeed) / top, y - 6);
        g.lineTo(x + (w * d.maxSpeed) / top, y + h + 6);
        g.stroke();
        break;
      }
      case 'shields': {
        const cx = W / 2, cy = H * 0.86, R = Math.min(W * 0.42, H * 0.72);
        g.lineCap = 'butt';
        for (const [v, rr, col] of [[d.shield, R, ink.fg], [d.hull, R * 0.72, lowHull ? ink.warn : ink.accent]] as const) {
          g.globalAlpha = 0.22;
          g.strokeStyle = col;
          g.lineWidth = R * 0.18;
          g.beginPath();
          g.arc(cx, cy, rr, Math.PI, Math.PI * 2);
          g.stroke();
          g.globalAlpha = lowHull && col === ink.warn && Math.floor(t * 4) % 2 ? 0.4 : 1;
          g.beginPath();
          g.arc(cx, cy, rr, Math.PI, Math.PI + Math.PI * Math.max(0, Math.min(1, v)));
          g.stroke();
        }
        g.globalAlpha = 1;
        break;
      }
      case 'water': {
        const x = W * 0.3, y = H * 0.1, w = W * 0.4, h = H * 0.8;
        if (d.water === null) {
          g.globalAlpha = 0.3;
          g.strokeRect(x, y, w, h);
          g.globalAlpha = 1;
          break;
        }
        const lvl = Math.max(0, Math.min(1, d.water));
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        g.fillStyle = lvl < 0.15 ? ink.warn : ink.fg;
        g.globalAlpha = 0.75;
        g.beginPath();
        const top = y + h * (1 - lvl);
        g.moveTo(x, y + h);
        for (let i = 0; i <= 16; i++) g.lineTo(x + (w * i) / 16, top + Math.sin(t * 3 + i * 0.7 + d.roll * 2) * 3);
        g.lineTo(x + w, y + h);
        g.fill();
        g.restore();
        g.globalAlpha = 1;
        g.strokeRect(x, y, w, h);
        for (let i = 1; i < 4; i++) {
          g.beginPath();
          g.moveTo(x - 8, y + (h * i) / 4);
          g.lineTo(x, y + (h * i) / 4);
          g.stroke();
        }
        break;
      }
      case 'stick': {
        const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.4;
        g.globalAlpha = 0.35;
        g.strokeRect(cx - R, cy - R, R * 2, R * 2);
        g.beginPath();
        g.moveTo(cx - R, cy);
        g.lineTo(cx + R, cy);
        g.moveTo(cx, cy - R);
        g.lineTo(cx, cy + R);
        g.stroke();
        g.globalAlpha = 1;
        // el gir (una línia inclinada) i on va el pal (el punt)
        const a = d.roll * 0.6;
        g.beginPath();
        g.moveTo(cx - Math.cos(a) * R * 0.8, cy - Math.sin(a) * R * 0.8);
        g.lineTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8);
        g.stroke();
        g.fillStyle = ink.accent;
        g.beginPath();
        g.arc(cx + d.yaw * R, cy - d.pitch * R, R * 0.14, 0, Math.PI * 2);
        g.fill();
        break;
      }
    }
  }

  /** Un rellotge d'agulla: l'esfera crema, les marques i l'agulla. */
  private drawAnalog(d: CockpitData) {
    const { g, W, H, ink } = this;
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46;
    g.fillStyle = '#2a2520';
    g.fillRect(0, 0, W, H);
    g.fillStyle = ink.bg;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
    g.strokeStyle = ink.fg;
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (span * i) / 10;
      g.lineWidth = i % 5 ? 2 : 4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * R * 0.78, cy + Math.sin(a) * R * 0.78);
      g.lineTo(cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92);
      g.stroke();
    }
    // la zona vermella
    g.strokeStyle = ink.warn;
    g.lineWidth = 6;
    g.beginPath();
    const kind = this.def.kind;
    if (kind === 'speed') g.arc(cx, cy, R * 0.85, a0 + span * (d.maxSpeed / d.boostSpeed), a0 + span);
    else g.arc(cx, cy, R * 0.85, a0, a0 + span * 0.2);
    g.stroke();
    const needle = (v: number, col: string, len: number) => {
      const a = a0 + span * Math.max(0, Math.min(1, v));
      g.strokeStyle = col;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - Math.cos(a) * R * 0.12, cy - Math.sin(a) * R * 0.12);
      g.lineTo(cx + Math.cos(a) * R * len, cy + Math.sin(a) * R * len);
      g.stroke();
    };
    if (kind === 'speed') needle(d.speed / d.boostSpeed, ink.accent, 0.8);
    else if (kind === 'shields') {
      needle(d.hull, '#3a3a3a', 0.6);
      needle(d.shield, ink.accent, 0.8);
    } else if (kind === 'water') needle(d.water ?? 0, ink.accent, 0.8);
    else needle(0.5 + d.yaw * 0.4, ink.accent, 0.8);
    g.fillStyle = '#1d1a16';
    g.beginPath();
    g.arc(cx, cy, R * 0.08, 0, Math.PI * 2);
    g.fill();
    // el reflex del vidre
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, 'rgba(255,255,255,0.25)');
    gr.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
  }
}

/** La cabina de la nau que pilota la jugadora. */
export class Cockpit {
  readonly scene = new THREE.Scene();
  private readonly group = new THREE.Group();
  private readonly sun: THREE.DirectionalLight;
  private readonly glow: THREE.PointLight;
  private cls = '';
  private displays: Display[] = [];
  private lamps: { mat: THREE.MeshBasicMaterial; on: THREE.Color; off: THREE.Color; rate: number; phase: number; caution: boolean }[] = [];
  private drawT = 0;
  private t = 0;
  /** On és el cap respecte del seient (es queda enrere quan acceleres), a la nau i al món. */
  private readonly head = new THREE.Vector3();
  readonly headWorld = new THREE.Vector3();
  private readonly lastVel = new THREE.Vector3();
  private hasVel = false;

  constructor(sunDir: THREE.Vector3, env: THREE.Texture | null, private readonly shadows: () => boolean) {
    this.scene.environment = env;
    this.scene.add(this.group);
    this.scene.add(new THREE.HemisphereLight('#6b5fa8', '#1a1030', 0.45));
    this.sun = new THREE.DirectionalLight('#ffe6cc', 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0015;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun, this.sun.target);
    this.sunDir = sunDir.clone().normalize();
    this.glow = new THREE.PointLight('#ffffff', 0.5, 2, 2);
    this.group.add(this.glow);
  }

  private readonly sunDir: THREE.Vector3;

  /** Fa la cabina d'una classe de nau (si és la mateixa d'abans, no fa res). */
  setShip(cls: string) {
    if (cls === this.cls) return;
    this.cls = cls;
    for (const o of [...this.group.children]) if (o !== this.glow) {
      this.group.remove(o);
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        m.geometry.dispose();
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.map?.dispose();
        mat.bumpMap?.dispose();
        mat.dispose();
      });
    }
    const s = STYLES[cls] ?? STYLES.gull!;
    const sq = s.squash ?? [1, 1, 1];
    const { map, bump } = paintShell(cls, s);
    const shell = new THREE.Mesh(shellGeometry(s.r, sq), new THREE.MeshStandardMaterial({
      map, bumpMap: bump, bumpScale: 1.2, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, metalness: s.metal, roughness: s.rough,
      emissive: new THREE.Color(s.panel[1]), emissiveIntensity: 0.04,
    }));
    shell.castShadow = shell.receiveShadow = true;
    const glass = new THREE.Mesh(shellGeometry(s.r * 1.006, sq), new THREE.MeshStandardMaterial({
      color: s.glass, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false,
    }));
    glass.renderOrder = 2;
    const dash = new THREE.Mesh(dashGeometry(s), new THREE.MeshStandardMaterial({
      color: s.dash, metalness: 0.25, roughness: 0.7, side: THREE.DoubleSide, emissive: new THREE.Color(s.dash), emissiveIntensity: 0.05,
    }));
    dash.castShadow = dash.receiveShadow = true;
    this.group.add(shell, glass, dash);
    this.displays = s.screens.map((d) => new Display(d, s.ink, !!s.analog, s));
    for (const d of this.displays) this.group.add(d.mesh);

    // Les llumetes de la consola, al tauler, entre les pantalles; la primera és l'avís de buc tocat.
    const rand = rng(cls + '/llums');
    const rd = s.r * s.dashR, yTop = rd * Math.tan(s.dashTop * D);
    const lampGeo = new THREE.SphereGeometry(0.006 * Math.max(1, s.r / 1.4), 8, 6);
    this.lamps = [];
    for (let i = 0; i < s.lamps; i++) {
      const caution = i === 0;
      const az = caution ? -s.dashAz * 0.82 : (rand() * 2 - 1) * s.dashAz * 0.85;
      const h = rd - 0.03 * s.r - rand() * 0.02;
      const on = new THREE.Color(caution ? s.ink.warn : rand() < 0.6 ? s.ink.fg : s.ink.accent);
      const mat = new THREE.MeshBasicMaterial({ color: on.clone(), toneMapped: false });
      const m = new THREE.Mesh(lampGeo, mat);
      m.position.set(h * Math.sin(az * D), yTop + 0.006, -h * Math.cos(az * D));
      this.group.add(m);
      this.lamps.push({ mat, on, off: on.clone().multiplyScalar(0.12), rate: 0.4 + rand() * 2.5, phase: rand() * 10, caution });
    }
    this.glow.color.set(s.ink.fg);
    this.glow.position.set(0, yTop + 0.08 * s.r, -rd * 0.8);
    this.glow.distance = s.r * 1.6;
    this.glow.intensity = s.analog ? 0.15 : 0.5 * s.r;
    this.sun.shadow.camera.left = this.sun.shadow.camera.bottom = -s.r * 1.4;
    this.sun.shadow.camera.right = this.sun.shadow.camera.top = s.r * 1.4;
    this.sun.shadow.camera.near = 0.1;
    this.sun.shadow.camera.far = s.r * 8;
    this.sun.shadow.camera.updateProjectionMatrix();
    this.hasVel = false;
  }

  /**
   * El cap, segons com accelera la nau (`vel`, al món; `q`, on mira la nau): es queda enrere quan acceleres, va
   * endavant quan frenes, i cap a fora als girs. Deixa a `headWorld` on va la càmera respecte del seient.
   */
  follow(dt: number, vel: THREE.Vector3, q: THREE.Quaternion, boosting: boolean) {
    this.t += dt;
    const want = new THREE.Vector3();
    if (this.hasVel && dt > 0) {
      const acc = vel.clone().sub(this.lastVel).divideScalar(dt).applyQuaternion(q.clone().invert());
      want.copy(acc).multiplyScalar(-0.0009);
      if (want.length() > 0.07) want.setLength(0.07);
    }
    this.lastVel.copy(vel);
    this.hasVel = true;
    if (boosting) want.add(new THREE.Vector3((Math.random() - 0.5) * 0.004, (Math.random() - 0.5) * 0.004, 0));
    this.head.lerp(want, 1 - Math.exp(-dt * 5));
    this.headWorld.copy(this.head).applyQuaternion(q);
  }

  /** Posa la cabina a lloc (la càmera ja hi és, amb el cap desplaçat) i repinta els instruments. */
  place(camPos: THREE.Vector3, q: THREE.Quaternion, d: CockpitData, dt: number) {
    this.group.position.copy(camPos).sub(this.headWorld);
    this.group.quaternion.copy(q);
    this.group.updateMatrixWorld();
    const on = this.shadows();
    this.sun.castShadow = on;
    this.sun.position.copy(this.group.position).addScaledVector(this.sunDir, 4 * (STYLES[this.cls]?.r ?? 1.4));
    this.sun.target.position.copy(this.group.position);
    this.sun.target.updateMatrixWorld();
    this.drawT -= dt;
    if (this.drawT <= 0) {
      this.drawT = 1 / 15;
      for (const s of this.displays) s.draw(d, this.t);
    }
    for (const l of this.lamps) {
      const lit = l.caution ? d.hull < 0.3 && Math.floor(this.t * 3) % 2 === 0 : Math.sin(this.t * l.rate + l.phase) > -0.3;
      l.mat.color.copy(lit ? l.on : l.off);
    }
  }

  /** Pinta la cabina per sobre del que ja s'ha pintat (amb la profunditat neta i la càmera de prop). */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    const near = camera.near, auto = renderer.autoClear;
    renderer.shadowMap.enabled = true;
    camera.near = 0.03;
    camera.updateProjectionMatrix();
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, camera);
    renderer.autoClear = auto;
    camera.near = near;
    camera.updateProjectionMatrix();
  }
}
