/**
 * El que hi ha a l'espai entre Terra-2 i Aqua a la temporada 2, a més dels llocs (game/rutes.json):
 *
 * - **Els corredors de la Kessel**: un raig de llum entre el peatge i l'altra punta. Si hi entres de cara, t'estira (el
 *   triple de ràpid que el creuer) fins a l'altra punta. A la barrera et quiten el delme; si t'hi coles més enllà, però
 *   massa a prop de la barrera, et veuen i et treuen del raig (vegeu `Game.updateRide`).
 * - **La Boira**: un núvol de pols de glaç. A dins, el radar no hi veu res, ni el teu ni el de les guardes.
 * - **La Cua**: un estel que fa la volta al sistema en unes setmanes (de veritat): cada setmana és en un altre lloc. A
 *   la cua s'hi recull glaç, que val molt (amb una nau amb bodega).
 *
 * Aquí només hi ha com són i on són; el que fan a la nau és a main.ts.
 */
import * as THREE from 'three';
import rutesJson from '../../game/rutes.json';
import { glowSprite, glowTex, SUN_DIR } from './world';

type V3 = [number, number, number];
export interface CorridorDef {
  id: string;
  toll: string;
  path: V3[];
  speed: number;
  every: number;
  spotted: number;
  /** El delme puja quan la Kessel s'hi torna (tasca 1197): una caixa de cada `every`, un cop feta `done` (val l'última). */
  tithe?: { done: string; every: number }[];
  /** La barrera s'apaga quan s'ha fet alguna d'aquestes missions (temporada 2: «La barrera», «La ruta franca»). */
  free?: string[];
}
export interface FogDef {
  id: string;
  pos: V3;
  radius: number;
}
export interface CometDef {
  id: string;
  centre: V3;
  a: number;
  b: number;
  lift: number;
  period: number;
  radius: number;
  tail: number;
  every: number;
  perWeek: number;
}
export const RUTES = rutesJson as unknown as {
  from: string;
  corridors: CorridorDef[];
  fogs: FogDef[];
  comets: CometDef[];
  notoriety: { found: number; stop: number; guards: number; guardsAfter?: { done: string; guards: number }; decayDays: number };
  kessel: string[];
};

/** Una caixa de cada quantes es queden a la barrera d'un corredor, ara. */
export const titheOf = (c: CorridorDef, done: string[]) => c.tithe?.filter((x) => done.includes(x.done)).at(-1)?.every ?? c.every;
/** Quantes guardes surten quan t'aturen a una barrera, ara (més, d'ençà del Tresorer). */
export const tollGuards = (done: string[]) => {
  const g = RUTES.notoriety.guardsAfter;
  return g && done.includes(g.done) ? g.guards : RUTES.notoriety.guards;
};

/** La notorietat d'ara: la que tenies, menys un punt per cada `decayDays` dies que han passat. */
export function notorietyOf(tp: { notoriety?: { n: number; at: number } }, now = Date.now()): number {
  const x = tp.notoriety;
  if (!x) return 0;
  return Math.max(0, x.n - Math.floor(Math.max(0, now - x.at) / (RUTES.notoriety.decayDays * 24 * 3600 * 1000)));
}

/** Suma (o resta) notorietat: es compta des d'ara. */
export function addNotoriety(tp: { notoriety?: { n: number; at: number } }, k: number) {
  tp.notoriety = { n: Math.max(0, notorietyOf(tp) + k), at: Date.now() };
}

const WEEK_MS = 7 * 24 * 3600 * 1000;
/** Les setmanes (de veritat, amb decimals) des d'un dilluns qualsevol: la Cua hi fa la volta. */
export const weeksNow = () => (Date.now() - Date.UTC(2026, 0, 5)) / WEEK_MS;

/**
 * Anar d'un lloc a un altre pel raig d'un corredor: quants km cal volar pel teu compte (fins al raig i des del raig), si
 * surt a compte (menys de la meitat del camí); null, si no. Per a la fitxa de les missions (tasca 1190).
 */
export function corridorWay(a: THREE.Vector3, b: THREE.Vector3): number | null {
  let best = Infinity;
  const seg = new THREE.Line3(), q = new THREE.Vector3();
  for (const c of RUTES.corridors) {
    const near = (p: THREE.Vector3) => {
      let d = Infinity;
      for (let i = 0; i + 1 < c.path.length; i++) {
        seg.start.set(...c.path[i]!);
        seg.end.set(...c.path[i + 1]!);
        d = Math.min(d, seg.closestPointToPoint(p, true, q).distanceTo(p));
      }
      return d;
    };
    best = Math.min(best, near(a) + near(b));
  }
  return best < a.distanceTo(b) / 2 ? best / 1000 : null;
}

const v = (p: V3) => new THREE.Vector3(...p);

export class Corridor {
  readonly group = new THREE.Group();
  readonly pts: THREE.Vector3[];
  /** On comença cada tram (metres des del peatge), i la llargada total. */
  private readonly starts: number[] = [];
  readonly length: number;
  private readonly beads: { s: number; obj: THREE.Sprite }[] = [];
  private readonly line: THREE.LineBasicMaterial;

  constructor(readonly def: CorridorDef) {
    this.pts = def.path.map(v);
    let s = 0;
    for (let i = 0; i + 1 < this.pts.length; i++) {
      this.starts.push(s);
      s += this.pts[i]!.distanceTo(this.pts[i + 1]!);
    }
    this.length = s;
    // El raig: un fil de llum granat, amb grans de llum que hi corren (de lluny, els grans fan el halo).
    // (una línia, no un cilindre: de prop, un cilindre tapa mitja pantalla)
    this.line = new THREE.LineBasicMaterial({ color: '#ff6a55', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(this.pts), this.line);
    line.frustumCulled = false;
    this.group.add(line);
    for (let k = 0; k < this.length; k += 500) {
      const obj = glowSprite('#ff8a6a', 70, 0.8);
      this.group.add(obj);
      this.beads.push({ s: k, obj });
    }
  }

  /** Un corredor franc (ja no s'hi paga) és de color de menta, com els llums de la Confraria; el de la Kessel, granat. */
  setFree(free: boolean) {
    this.line.color.set(free ? '#6fe3c1' : '#ff6a55');
    for (const b of this.beads) (b.obj.material as THREE.SpriteMaterial).color.set(free ? '#8ff0d6' : '#ff8a6a');
  }

  /** El punt del raig a `s` metres del peatge. */
  at(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.segment(s);
    const a = this.pts[i]!, b = this.pts[i + 1]!;
    return out.copy(a).lerp(b, THREE.MathUtils.clamp((s - this.starts[i]!) / a.distanceTo(b), 0, 1));
  }

  /** Cap on va el raig a `s` (del peatge cap a l'altra punta). */
  dirAt(s: number, out = new THREE.Vector3()): THREE.Vector3 {
    const i = this.segment(s);
    return out.copy(this.pts[i + 1]!).sub(this.pts[i]!).normalize();
  }

  private segment(s: number): number {
    let i = 0;
    while (i + 1 < this.starts.length && s >= this.starts[i + 1]!) i++;
    return i;
  }

  /** El punt del raig més a prop de `p`: a quants metres del peatge (`s`) i a quina distància (`d`). */
  nearest(p: THREE.Vector3): { s: number; d: number } {
    let best = { s: 0, d: Infinity };
    const ab = new THREE.Vector3(), ap = new THREE.Vector3();
    for (let i = 0; i + 1 < this.pts.length; i++) {
      const a = this.pts[i]!, b = this.pts[i + 1]!;
      ab.copy(b).sub(a);
      const len = ab.length();
      const k = THREE.MathUtils.clamp(ap.copy(p).sub(a).dot(ab) / (len * len), 0, 1);
      const d = ap.copy(a).addScaledVector(ab, k).distanceTo(p);
      if (d < best.d) best = { s: this.starts[i]! + k * len, d };
    }
    return best;
  }

  update(dt: number) {
    for (const b of this.beads) {
      b.s = (b.s + dt * 900) % this.length;
      this.at(b.s, b.obj.position);
    }
  }
}

/** Una textura de pols: una taca rodona i suau (per a la Boira). */
function dustTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Fog {
  readonly group = new THREE.Group();
  readonly centre: THREE.Vector3;

  constructor(readonly def: FogDef) {
    this.centre = v(def.pos);
    const tex = dustTexture();
    // Dues capes: flocs grossos i esvaïts (el núvol de lluny) i pols més fina (es veu passar quan hi ets a dins).
    for (const [n, size, opacity, color] of [
      [900, 520, 0.16, '#c9d4e4'],
      [2200, 90, 0.35, '#e4ecf6'],
    ] as const) {
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const dir = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.6, Math.random() - 0.5).normalize();
        const r = def.radius * Math.pow(Math.random(), 0.55);
        pos.set([dir.x * r, dir.y * r, dir.z * r], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: tex, color, size, transparent: true, opacity, depthWrite: false, sizeAttenuation: true }));
      pts.frustumCulled = false;
      this.group.add(pts);
    }
    this.group.position.copy(this.centre);
  }

  /** 0 fora; 1 al mig (la vora, a poc a poc). */
  depth(p: THREE.Vector3): number {
    const d = p.distanceTo(this.centre) / this.def.radius;
    return THREE.MathUtils.clamp((1 - d) / 0.15, 0, 1);
  }
}

export class Comet {
  readonly group = new THREE.Group();
  readonly pos = new THREE.Vector3();
  /** Cap on va la cua (lluny del sol). */
  readonly tailDir = SUN_DIR.clone().negate();
  private readonly tail: THREE.Points;
  private readonly tailT: Float32Array;
  private readonly tailOff: Float32Array;

  constructor(readonly def: CometDef) {
    const geo = new THREE.IcosahedronGeometry(def.radius, 2);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.22 * Math.sin(x * 0.05 + 1.3) * Math.cos(z * 0.04) + 0.12 * Math.sin(y * 0.09);
      p.setXYZ(i, x * k, y * k * 0.85, z * k);
    }
    geo.computeVertexNormals();
    const core = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#dce9f5', roughness: 0.55, metalness: 0.05, flatShading: true, emissive: '#1a2a3a' }));
    this.group.add(core);
    this.group.add(glowSprite('#bfe4ff', def.radius * 16, 0.7));
    const n = 1100;
    this.tailT = new Float32Array(n);
    this.tailOff = new Float32Array(n * 2);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.tailT[i] = Math.random();
      this.tailOff.set([Math.random() * 2 - 1, Math.random() * 2 - 1], i * 2);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.tail = new THREE.Points(tg, new THREE.PointsMaterial({ map: glowTex, color: '#bfe4ff', size: 110, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.tail.frustumCulled = false;
    this.group.add(this.tail);
    this.place(weeksNow());
  }

  /** On és, a aquesta setmana (de veritat, amb decimals). */
  place(weeks: number) {
    const d = this.def, th = (weeks / d.period) * Math.PI * 2;
    this.pos.set(d.centre[0] + d.a * Math.cos(th), d.centre[1] + d.lift * Math.sin(th + 0.7), d.centre[2] + d.b * Math.sin(th));
    this.group.position.copy(this.pos);
  }

  /** Quina amplada té la cua a `k` (0 al cap, 1 a la punta). */
  width(k: number): number {
    return this.def.radius * 1.5 + k * this.def.tail * 0.16;
  }

  /** Si `p` és dins de la cua: 0..1 al llarg (null si no). */
  inTail(p: THREE.Vector3): number | null {
    const rel = p.clone().sub(this.pos);
    const along = rel.dot(this.tailDir);
    if (along < this.def.radius || along > this.def.tail) return null;
    const k = along / this.def.tail;
    return rel.addScaledVector(this.tailDir, -along).length() < this.width(k) ? k : null;
  }

  update(dt: number) {
    this.place(weeksNow());
    // La pols de la cua s'allunya del cap i torna a sortir.
    const a = this.tail.geometry.attributes.position as THREE.BufferAttribute;
    const u = new THREE.Vector3(0, 1, 0).cross(this.tailDir).normalize(), w = this.tailDir.clone().cross(u).normalize();
    for (let i = 0; i < this.tailT.length; i++) {
      let k = this.tailT[i]! + dt * 0.04;
      if (k > 1) k -= 1;
      this.tailT[i] = k;
      const r = this.width(k);
      const x = this.tailDir.x * k * this.def.tail + (u.x * this.tailOff[i * 2]! + w.x * this.tailOff[i * 2 + 1]!) * r;
      const y = this.tailDir.y * k * this.def.tail + (u.y * this.tailOff[i * 2]! + w.y * this.tailOff[i * 2 + 1]!) * r;
      const z = this.tailDir.z * k * this.def.tail + (u.z * this.tailOff[i * 2]! + w.z * this.tailOff[i * 2 + 1]!) * r;
      a.setXYZ(i, x, y, z);
    }
    a.needsUpdate = true;
  }
}

export class Rutes {
  readonly group = new THREE.Group();
  readonly corridors = RUTES.corridors.map((d) => new Corridor(d));
  readonly fogs = RUTES.fogs.map((d) => new Fog(d));
  readonly comets = RUTES.comets.map((d) => new Comet(d));

  constructor() {
    for (const x of [...this.corridors, ...this.fogs, ...this.comets]) this.group.add(x.group);
    this.group.visible = false;
  }

  update(dt: number) {
    if (!this.group.visible) return;
    for (const c of this.corridors) c.update(dt);
    for (const c of this.comets) c.update(dt);
  }

  /** Quant ets dins d'una boira (0..1). */
  fogDepth(p: THREE.Vector3): number {
    return this.group.visible ? Math.max(0, ...this.fogs.map((f) => f.depth(p))) : 0;
  }
}
