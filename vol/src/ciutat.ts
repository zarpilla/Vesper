/**
 * PROVA (caixes grises): una estació-ciutat de la Kessel, per veure si volar-hi és divertit i si l'ordinador l'aguanta.
 *
 * Un barri sencer (48 illes de cases en una planxa de 950 × 1.280 m) i dos més de lluny, simples, lligats per un eix. El
 * barri té dues cares: a dalt, torres altes amb les finestres enceses i basses al terrat; a sota de la planxa, mòduls
 * penjats, desiguals i mig a les fosques. S'hi passa per l'avinguda del mig, pels carrers i pel Pou, un forat a la planxa.
 *
 * Tot són caixes foses en UNA sola malla (una crida de dibuix). Les finestres no són geometria ni textura: les pinta el
 * shader a partir de les `uv`, que van en metres, i de lluny les fa més grosses i més escampades (si no, pampalluguejarien).
 * Aquí no es fa servir `rnd` de world.ts: canviaria on queden les roques de tot el món.
 */
import * as THREE from 'three';
import { Lamp } from './compacta';
import type { Built } from './fira';
import { glowSprite } from './world';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Les columnes d'illes (el centre en x; l'avinguda és al mig) i les files (el centre en z). */
const COLS = [-418, -264, -110, 110, 264, 418];
const ROWS = [-560, -400, -240, -80, 80, 240, 400, 560];
const BLOCK_W = 110, BLOCK_D = 116;
/** La planxa: mitja amplada, mitja llargada i mig gruix. I el Pou: mig forat, en x i en z. */
const DECK = v(475, 14, 640);
const WELL = v(50, 0, 100);

/** Per l'avinguda, sota els ponts, i pel carrer que porta a la bassa gran. */
const RUN: [number, number, number][] = [
  [0, 210, -900], [0, 130, -640], [0, 90, -430], [0, 100, -270], [-60, 110, -166], [-187, 115, -160],
];
/** Seguint la canonada: avall pel Pou i pels carrers de sota, fins on ja va buida. */
const PIPE_RUN: [number, number, number][] = [
  [-187, 80, 0], [-105, 60, 0], [0, 5, 0], [0, -95, 85], [55, -128, 152], [187, -130, 160], [325, -128, 165], [341, -128, 250], [341, -128, 335],
];
/** La canonada, tram a tram: surt de la bassa, baixa pel Pou i segueix pels carrers de sota. */
const PIPE: [number, number, number][] = [[-240, 54, -16], [-240, 20, -16], [-44, 20, -16], [-44, -80, -16], [-44, -80, 160], [341, -80, 160], [341, -80, 372]];
/** La clau de pas, en una cantonada dels carrers de sota, a l'altra banda de l'avinguda. */
const VALVE = v(-187, -150, 320);
/** La bassa gran, al terrat de l'illa baixa. */
const POOL = v(-264, 56, -80);

/**
 * On arriba l'aigua, que també fa la llum (les turbines van amb la pressió): `depth`, fins a quants metres per sota de la
 * planxa s'encenen les finestres; `pool`, com brillen les basses dels terrats. Ho diu l'estat `cityWater` de la missió:
 * `dry` (com sempre), `half` (la clau a mitja volta) o `all` (oberta del tot).
 */
export type CityWater = 'dry' | 'half' | 'all';
const WATER: Record<CityWater, { depth: number; pool: number }> = { dry: { depth: 0, pool: 1 }, half: { depth: 130, pool: 0.55 }, all: { depth: 460, pool: 0.06 } };
const uDepth = { value: 0 }, uPool = { value: 1 };
let water: CityWater = 'dry';
export function setCityWater(w: unknown) {
  water = w === 'half' || w === 'all' ? w : 'dry';
  if (water === 'dry') uDepth.value = 0, uPool.value = 1;
}
/** L'aigua baixa a poc a poc: les finestres s'encenen de la planxa cap avall. */
export function cityStep(dt: number) {
  const to = WATER[water];
  uDepth.value = Math.min(to.depth, uDepth.value + dt * 55);
  uPool.value += (to.pool - uPool.value) * (1 - Math.exp(-dt * 0.8));
}

type Box = { at: THREE.Vector3; size: THREE.Vector3; color: string; lit: number };

/** La ciutat (sempre la mateixa): les caixes, i si s'hi xoca. `lit`: quantes finestres enceses (0 cap; -1, un neó; -2, una bassa). */
function plan(): { boxes: Box[]; solid: Box[] } {
  let seed = 90210;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const boxes: Box[] = [], solid: Box[] = [];
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, lit = 0, hit = true) => {
    const b = { at: v(x, y, z), size: v(sx, sy, sz), color, lit };
    boxes.push(b);
    if (hit) solid.push(b);
  };
  const UP = ['#6a6472', '#5c5966', '#746a72', '#575a68'], DOWN = ['#4c4346', '#453f42', '#544a44', '#3f3d44'];
  const pick = (a: string[]) => a[Math.floor(rnd() * a.length)]!;
  const NEON = ['#2f6bff', '#ff3d6a', '#ff9a3a', '#35d6c0'];

  // La planxa, amb el forat del Pou.
  const T = DECK.y * 2, side = DECK.x - WELL.x, end = DECK.z - WELL.z;
  for (const s of [-1, 1]) {
    box(s * (WELL.x + side / 2), 0, 0, side, T, DECK.z * 2, '#3a3640');
    box(0, 0, s * (WELL.z + end / 2), WELL.x * 2, T, end, '#3a3640');
    // (la vora del Pou, encesa: s'ha de veure de lluny que s'hi pot baixar)
    box(0, DECK.y + 1, s * (WELL.z + 1.5), WELL.x * 2, 1.5, 3, '#35d6c0', -1, false);
    box(0, -DECK.y - 1, s * (WELL.z + 1.5), WELL.x * 2, 1.5, 3, '#ff9a3a', -1, false);
  }

  COLS.forEach((x, i) => ROWS.forEach((z, j) => {
    const near = 1 - (Math.abs(x) - 110) / 400; // (les torres més altes, a tocar de l'avinguda)
    const top = DECK.y;
    // A dalt: un sòcol i una o dues torres. Dues illes es queden baixes: la del moll de dalt, i una plaça.
    const dockUp = i === 3 && j === 6;
    const plaza = i === 1 && j === 3;
    const some = range(18, 46), base = dockUp ? 70 : plaza ? 40 : some;
    box(x, top + base / 2, z, BLOCK_W, base, BLOCK_D, pick(UP), plaza ? 0.2 : 0.75);
    if (!dockUp && !plaza) {
      const h = range(130, 260) + near * range(60, 330);
      if (rnd() < 0.45) {
        const h2 = h * range(0.45, 0.8);
        box(x - 28, top + base + h / 2, z, 48, h, range(80, 106), pick(UP), range(0.5, 0.85));
        box(x + 28, top + base + h2 / 2, z, 48, h2, range(70, 106), pick(UP), range(0.5, 0.85));
        box(x + 28, top + base + h2 + 1, z, 34, 2, 50, '#1f8fa8', -2, false);
      } else {
        const w = range(74, 100), d = range(78, 106);
        box(x, top + base + h * 0.36, z, w, h * 0.72, d, pick(UP), range(0.55, 0.9));
        box(x, top + base + h * 0.86, z, w * 0.66, h * 0.28, d * 0.66, pick(UP), range(0.6, 0.95));
        box(x, top + base + h * 0.72 + 1, z + d * 0.41, w * 0.8, 2, d * 0.12, '#1f8fa8', -2, false);
      }
      // Rètols de neó de cara a l'avinguda.
      if (Math.abs(x) === 110 && rnd() < 0.6) box(x - Math.sign(x) * (BLOCK_W / 2 + 2), top + base + 34, z + range(-30, 30), 2, 60, 12, pick(NEON), -1, false);
    }
    // A sota: tres o quatre mòduls penjats, cadascun a la seva, amb poques llums. El carrer del recorregut, net.
    if (i === 3 && j === 1) return; // (el moll de sota)
    let y = -top;
    const n = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const h = range(38, 100), out = k ? 9 : 0, w = range(62, BLOCK_W), d = range(66, BLOCK_D);
      box(x + range(-out, out), y - h / 2, z + range(-out, out) * 0.4, w, h, d, pick(DOWN), rnd() < 0.3 ? 0.04 : range(0.1, 0.32));
      y -= h;
    }
    if (rnd() < 0.5) box(x, y - 22, z, 5, 44, 5, '#5a5058');
  }));

  // Els ponts de l'avinguda (y, z, gruix) i les canonades de sota.
  for (const [y, z, h] of [[165, -500, 14], [150, -330, 20], [205, -330, 9], [170, -170, 14], [120, 190, 16], [190, 330, 12], [150, 540, 20]] as const) box(0, y, z, 112, h, 18, '#5a5662', 0.8);
  for (const [y, z] of [[-70, -520], [-120, -360], [-60, -200], [-75, 250], [-150, 330], [-95, 520]] as const) box(0, y, z, 116, 8, 8, '#6a4a3a');
  // Passarel·les als carrers del costat, a totes dues cares.
  for (const x of [-341, -187, 187, 341]) for (const z of ROWS) {
    if (rnd() < 0.4) box(x, range(60, 190), z + range(-30, 30), 46, 7, 9, '#5a5662', 0.7);
    const low = rnd() < 0.5, y = low ? range(-120, -40) : 0, dz = low ? range(-30, 30) : 0;
    // (el carrer de la canonada, net)
    if (low && !(x === 341 && z > 160)) box(x, y, z + dz, 50, 5, 5, '#6a4a3a');
  }

  // La bassa gran, la canonada (amb unes anelles enceses, per seguir-la) i la clau de pas.
  box(POOL.x, POOL.y, POOL.z, 86, 3, 92, '#1f8fa8', -2, false);
  PIPE.slice(1).forEach((b, k) => {
    const a = PIPE[k]!, len = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]);
    const size = [0, 1, 2].map((q) => Math.abs(b[q]! - a[q]!) + 9) as [number, number, number];
    box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, ...size, '#8a5a3a');
    const n = Math.floor(len / 45), last = k === PIPE.length - 2;
    for (let q = 1; q <= n; q++) {
      const t = q / (n + 1), ring = [0, 1, 2].map((w) => (a[w] === b[w] ? 11 : 3)) as [number, number, number];
      box(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, ...ring, last ? '#5a3a2a' : '#35d6c0', last ? 0 : -1, false);
    }
  });
  box(VALVE.x + 16, VALVE.y + 20, VALVE.z + 16, 9, 150, 9, '#8a5a3a');

  // L'eix, i els dos barris de lluny: una torre amunt i una avall per illa.
  for (const s of [-1, 1]) {
    box(s * 890, 0, 0, 830, 46, 46, '#3a3640', 0.15);
    box(s * 1700, 0, 0, 800, T, 1000, '#3a3640');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
      const x = s * 1700 + (i - 2) * 156, z = (j - 2.5) * 164;
      const h = range(120, 480), d = range(80, 260);
      box(x, top0 + h / 2, z, range(80, 112), h, range(80, 116), pick(UP), range(0.5, 0.85));
      box(x, -top0 - d / 2, z, range(70, 112), d, range(70, 116), pick(DOWN), range(0.08, 0.28));
    }
  }
  return { boxes, solid };
}
const top0 = DECK.y;

/** Totes les caixes en una malla. Les `uv` de les parets van en metres (perquè les finestres facin sempre el mateix). */
function meshOf(boxes: Box[]): THREE.Mesh {
  const n = boxes.length * 24;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), info = new Float32Array(n * 2);
  const index: number[] = [];
  const unit = new THREE.BoxGeometry(1, 1, 1), P = unit.attributes.position!, N = unit.attributes.normal!, U = unit.attributes.uv!, I = unit.index!;
  const c = new THREE.Color();
  boxes.forEach((b, k) => {
    c.set(b.color);
    // (el sol hi toca de cara: les façanes, fosques, perquè manin les finestres)
    if (b.lit >= 0) c.multiplyScalar(0.34);
    for (let i = 0; i < 24; i++) {
      const o = k * 24 + i, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      pos.set([b.at.x + P.getX(i) * b.size.x, b.at.y + P.getY(i) * b.size.y, b.at.z + P.getZ(i) * b.size.z], o * 3);
      nor.set([nx, ny, nz], o * 3);
      uv.set([U.getX(i) * (nx ? b.size.z : b.size.x), U.getY(i) * (ny ? b.size.z : b.size.y)], o * 2);
      col.set([c.r, c.g, c.b], o * 3);
      // (als terrats i a sota no hi ha finestres)
      info.set([ny && b.lit > 0 ? 0 : b.lit, (k * 7.31 + Math.abs(nx) * 3.7 + (nx + nz) * 1.9) % 97], o * 2);
    }
    for (let i = 0; i < I.count; i++) index.push(k * 24 + I.getX(i));
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  geo.setIndex(index);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.2 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDepth = uDepth;
    sh.uniforms.uPool = uPool;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aInfo;\nvarying vec2 vInfo;\nvarying vec2 vMetres;\nvarying float vY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvMetres = uv;\nvY = position.y;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vInfo;
varying vec2 vMetres;
varying float vY;
uniform float uDepth;
uniform float uPool;
float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cWindow(vec2 cell, float lit) {
  vec2 id = floor(cell), f = fract(cell);
  float run = cHash(vec2(floor(id.x / 4.0), id.y) + vInfo.y);
  float on = step(1.0 - lit, run * 0.65 + cHash(id + vInfo.y * 1.7) * 0.35) * step(0.5, mod(id.y + floor(vInfo.y), 5.0));
  return on * step(0.16, f.x) * step(f.x, 0.84) * step(0.3, f.y) * step(f.y, 0.74);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vInfo.x < -1.5) totalEmissiveRadiance += vColor.rgb * 1.8 * uPool;
else if (vInfo.x < -0.5) totalEmissiveRadiance += vColor.rgb * 1.8;
else if (vInfo.x > 0.0) {
  // Finestres de 2,6 m en plantes de 4 m; una planta de cada cinc és cega (les franges fosques que donen l'escala).
  // (on arriba l'aigua, sota la planxa, hi ha llum)
  float lit = vInfo.x + (vY < -14.0 && vY > -14.0 - uDepth ? 0.5 : 0.0);
  vec2 cell = vMetres / vec2(2.6, 4.0), w = fwidth(cell);
  // De lluny, finestres cada cop més grosses i més escampades (el doble a cada pas, fonent un pas amb el següent): sempre
  // fan uns quants píxels, i la ciutat es veu com punts de llum, sense pampallugues ni parets d'un sol color.
  float level = max(0.0, log2(max(w.x, w.y) * 3.2)), s0 = exp2(floor(level));
  float far = min(level, 1.0);
  float panes = mix(cWindow(cell / s0, mix(lit, lit * 0.5, far)), cWindow(cell / (s0 * 2.0), lit * 0.5), fract(level));
  vec3 warm = mix(vec3(1.0, 0.72, 0.42), vec3(0.95, 0.93, 0.86), cHash(floor(cell / s0) * 1.3 + 7.0));
  totalEmissiveRadiance += warm * panes * 0.8;
}`);
  };
  mat.customProgramCacheKey = () => 'ciutat';
  const mesh = new THREE.Mesh(geo, mat);
  // (ja és una sola malla: `compact` no l'ha de tocar, que hi perdria `aInfo`)
  mesh.userData.live = true;
  return mesh;
}

/** Un moll: un disc que surt cap a l'avinguda, amb la vora de menta i un llum. */
function dock(g: THREE.Group, at: THREE.Vector3, hit: (at: THREE.Vector3, size: THREE.Vector3) => void) {
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(22, 25, 6, 24), new THREE.MeshStandardMaterial({ color: '#6a6472', roughness: 0.8, metalness: 0.3 }));
  disc.position.copy(at);
  const edge = new THREE.Mesh(new THREE.TorusGeometry(20, 0.8, 6, 40), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
  edge.rotation.x = Math.PI / 2;
  edge.position.copy(at).add(v(0, 3.2, 0));
  g.add(disc, edge);
  hit(at, v(44, 6, 44));
  const s = glowSprite('#7ef0d0', 30, 0.8);
  s.position.copy(at).add(v(0, 34, 0));
  const lamp = new Lamp('#ffe2b8', 2200, 260, 1.4);
  lamp.position.copy(at).add(v(0, 45, 0));
  g.add(s, lamp);
}

/**
 * La ciutat, amb el centre del barri a `pos` i l'entrada de l'avinguda de cara a +z (el grup fa mitja volta: a dins, l'avinguda
 * va de -z a +z, i les caixes continuen dretes, com vol `Solid.settle`). Crea els llocs `<id>`, `<id>-far`
 * (on comença la prova), `<id>-near` (davant de l'avinguda), `<id>-pad1` (el moll de sota) i `<id>-pad2` (el de dalt), `<id>-pool`,
 * `<id>-valve`, `<id>-guards` (les patrulles, per sota de tot) i `<id>-gate` (per on entren les que et busquen), i les
 * rutes `<id>-run` i `<id>-pipe`.
 */
export function buildCity(id: string, pos: THREE.Vector3): Built & { routes: Record<string, THREE.Vector3[]> } {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = Math.PI;
  const { boxes, solid } = plan();
  g.add(meshOf(boxes));
  let k = 0;
  const hit = (at: THREE.Vector3, size: THREE.Vector3) => {
    const o = new THREE.Object3D();
    o.name = `col_${k++}`;
    o.position.copy(at);
    o.scale.copy(size).multiplyScalar(0.5);
    g.add(o);
  };
  for (const b of solid) hit(b.at, b.size);
  const low = v(78, -120, -400), high = v(78, 96, 400);
  dock(g, low, hit);
  dock(g, high, hit);
  // La roda de la clau de pas, amb el llum vermell del segell de la Kessel.
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(8, 1.2, 6, 20), new THREE.MeshBasicMaterial({ color: '#ff5a4a' }));
  wheel.position.copy(VALVE).add(v(16, 0, 9));
  const seal = glowSprite('#ff5a4a', 40, 0.9);
  seal.position.copy(wheel.position);
  g.add(wheel, seal);
  // Llums de color a l'avinguda i a sota (les finestres no il·luminen res).
  for (const [c, x, y, z] of [['#ff9a5a', 0, 60, -300], ['#5a8aff', 0, 60, 60], ['#ff9a5a', 0, -90, 0], ['#ff6a4a', 187, -100, 160], ['#ff9a5a', 0, -100, -330]] as const) {
    const l = new Lamp(c, 3000, 320, 1.4);
    l.position.set(x, y, z);
    g.add(l);
  }
  g.updateMatrixWorld(true);
  const w = (p: THREE.Vector3) => p.clone().applyMatrix4(g.matrixWorld);
  const up = v(0, 1, 0);
  return {
    group: g,
    places: {
      [id]: { pos: pos.clone(), radius: 700 },
      [`${id}-far`]: { pos: w(v(400, 350, -2700)), radius: 100 },
      [`${id}-near`]: { pos: w(v(0, 210, -1050)), radius: 150 },
      [`${id}-pool`]: { pos: w(POOL.clone().add(v(0, 30, 0))), radius: 36 },
      [`${id}-valve`]: { pos: w(VALVE), radius: 30 },
      [`${id}-guards`]: { pos: w(v(0, -470, 0)), radius: 420 },
      [`${id}-gate`]: { pos: w(v(0, -170, 900)), radius: 60 },
      [`${id}-pad1`]: { pos: w(low).add(v(0, 3.5, 0)), radius: 8 },
      [`${id}-pad2`]: { pos: w(high).add(v(0, 3.5, 0)), radius: 8 },
    },
    pads: { [`${id}-pad1`]: { pos: w(low).add(v(0, 3.5, 0)), up }, [`${id}-pad2`]: { pos: w(high).add(v(0, 3.5, 0)), up: up.clone() } },
    routes: { [`${id}-run`]: RUN.map((p) => w(v(...p))), [`${id}-pipe`]: PIPE_RUN.map((p) => w(v(...p))) },
  };
}
