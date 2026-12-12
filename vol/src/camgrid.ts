/**
 * Raigs curts contra les parets, de pressa (per a la càmera: `Game.keepCameraOut`). El `raycast` de Three.js prova
 * tots els triangles d'una malla quan l'origen és dins de la seva esfera; algunes peces de les estacions (llums,
 * portes, senyals del moll) són una sola malla repartida per tota l'estació (~145 m de radi), i la càmera hi és
 * sempre a dins: 28 raigs per fotograma contra milers de triangles feien anar l'aterratge a batzegades.
 * Aquí, cada geometria té (la primera vegada) una graella de cel·les amb els triangles que toca, i un raig només prova
 * els de les cel·les per on passa.
 */
import * as THREE from 'three';

/** La mida de la cel·la, en unitats de la geometria. */
const CELL = 4;
/** Un triangle que tocaria més cel·les que aquestes va a part, i es prova sempre (terres i plans grossos). */
const MAX_CELLS = 512;

interface Grid {
  cells: Map<string, number[]>;
  big: number[];
  pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  index: THREE.BufferAttribute | null;
  /** Per no provar dues vegades el mateix triangle en un raig. */
  seen: Uint32Array;
  stamp: number;
}

const grids = new WeakMap<THREE.BufferGeometry, Grid>();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const lo = new THREE.Vector3(), hi = new THREE.Vector3(), hit = new THREE.Vector3();
const inv = new THREE.Matrix4(), ray = new THREE.Ray(), end = new THREE.Vector3();

const cellOf = (v: number) => Math.floor(v / CELL);

function corners(g: Grid, t: number) {
  const i0 = g.index ? g.index.getX(t * 3) : t * 3, i1 = g.index ? g.index.getX(t * 3 + 1) : t * 3 + 1, i2 = g.index ? g.index.getX(t * 3 + 2) : t * 3 + 2;
  a.fromBufferAttribute(g.pos, i0);
  b.fromBufferAttribute(g.pos, i1);
  c.fromBufferAttribute(g.pos, i2);
}

function build(geo: THREE.BufferGeometry): Grid {
  const pos = geo.attributes.position!;
  const index = geo.index;
  const n = Math.floor((index ? index.count : pos.count) / 3);
  const g: Grid = { cells: new Map(), big: [], pos, index, seen: new Uint32Array(n), stamp: 0 };
  for (let t = 0; t < n; t++) {
    corners(g, t);
    lo.copy(a).min(b).min(c);
    hi.copy(a).max(b).max(c);
    const x0 = cellOf(lo.x), y0 = cellOf(lo.y), z0 = cellOf(lo.z), x1 = cellOf(hi.x), y1 = cellOf(hi.y), z1 = cellOf(hi.z);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > MAX_CELLS) {
      g.big.push(t);
      continue;
    }
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const k = `${x},${y},${z}`;
          const l = g.cells.get(k);
          if (l) l.push(t);
          else g.cells.set(k, [t]);
        }
  }
  grids.set(geo, g);
  return g;
}

/** Si la malla es pot fer amb la graella (una malla normal: no instanciada, ni amb esquelet, ni amb morfs). */
export function gridable(m: THREE.Mesh): boolean {
  const geo = m.geometry;
  return !(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !!geo.attributes.position && !geo.morphAttributes.position;
}

/**
 * La distància (en metres del món) fins on el segment `from` + `dir` · `far` toca la malla, o null. Com el `raycast` de
 * Three.js: les cares d'una sola banda només compten de cara.
 */
export function segmentHit(m: THREE.Mesh, from: THREE.Vector3, dir: THREE.Vector3, far: number): number | null {
  const g = grids.get(m.geometry) ?? build(m.geometry);
  inv.copy(m.matrixWorld).invert();
  ray.origin.copy(from).applyMatrix4(inv);
  end.copy(from).addScaledVector(dir, far).applyMatrix4(inv);
  ray.direction.copy(end).sub(ray.origin);
  const llen = ray.direction.length();
  if (llen < 1e-9) return null;
  ray.direction.divideScalar(llen);
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  const side = mat?.side ?? THREE.FrontSide;
  if (++g.stamp === 0xffffffff) {
    g.seen.fill(0);
    g.stamp = 1;
  }
  let best: number | null = null;
  const test = (t: number) => {
    if (g.seen[t] === g.stamp) return;
    g.seen[t] = g.stamp;
    corners(g, t);
    const p = side === THREE.BackSide ? ray.intersectTriangle(c, b, a, true, hit) : ray.intersectTriangle(a, b, c, side === THREE.FrontSide, hit);
    if (!p) return;
    const d = p.applyMatrix4(m.matrixWorld).distanceTo(from);
    if (d <= far && (best === null || d < best)) best = d;
  };
  for (const t of g.big) test(t);
  lo.copy(ray.origin).min(end);
  hi.copy(ray.origin).max(end);
  const x0 = cellOf(lo.x), y0 = cellOf(lo.y), z0 = cellOf(lo.z), x1 = cellOf(hi.x), y1 = cellOf(hi.y), z1 = cellOf(hi.z);
  const cell = (x: number, y: number, z: number) => {
    const l = g.cells.get(`${x},${y},${z}`);
    if (l) for (const t of l) test(t);
  };
  // Un segment llarg i de biaix (la càmera lluny de la nau, p. ex. en saltar d'un lloc a un altre): la capsa que
  // l'envolta té massa cel·les (milers de milions, i el joc es penja). Llavors, només les del llarg del segment (i les
  // del costat: un triangle és a totes les cel·les que toca).
  if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4096) {
    const steps = Math.ceil(llen / (CELL * 0.5));
    let px = NaN, py = NaN, pz = NaN;
    for (let i = 0; i <= steps; i++) {
      const k = (i / steps) * llen;
      const cx = cellOf(ray.origin.x + ray.direction.x * k), cy = cellOf(ray.origin.y + ray.direction.y * k), cz = cellOf(ray.origin.z + ray.direction.z * k);
      if (cx === px && cy === py && cz === pz) continue;
      px = cx;
      py = cy;
      pz = cz;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) cell(cx + dx, cy + dy, cz + dz);
    }
    return best;
  }
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) cell(x, y, z);
  return best;
}
