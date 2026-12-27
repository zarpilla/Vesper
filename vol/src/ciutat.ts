/**
 * L'estació-ciutat de la Kessel, en òrbita d'Hèlix (la missió `ciutat`). Aquí hi ha on va cada cosa i amb què es xoca; l'acabat és a
 * ciutat-art.ts.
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
import { cityMaterial, dress, dressBelow, Mesher, nearRange, signs, traffic, uDepth, uPool, uTime, type Box, type Pod, type Sign, type Tower } from './ciutat-art';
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
/** Els ponts de l'avinguda (y, z i gruix). */
const BRIDGES = [[165, -500, 14], [150, -330, 20], [205, -330, 9], [170, -170, 14], [120, 190, 16], [190, 330, 12], [150, 540, 20]].map(([y, z, h]) => ({ y: y!, z: z!, h: h! }));
/** Els molls: el de sota i el de dalt. */
const LOW = v(78, -120, -400), HIGH = v(78, 96, 400);
/** La bassa gran, al terrat de l'illa baixa. */
const POOL = v(-264, 56, -80);

/**
 * On arriba l'aigua, que també fa la llum (les turbines van amb la pressió): `depth`, fins a quants metres per sota de la
 * planxa s'encenen les finestres; `pool`, com brillen les basses dels terrats. Ho diu l'estat `cityWater` de la missió:
 * `dry` (com sempre), `half` (la clau a mitja volta) o `all` (oberta del tot).
 */
export type CityWater = 'dry' | 'half' | 'all';
const WATER: Record<CityWater, { depth: number; pool: number }> = { dry: { depth: 0, pool: 1 }, half: { depth: 130, pool: 0.55 }, all: { depth: 460, pool: 0.06 } };
let water: CityWater = 'dry';
/** El llum de la bassa gran, que s'apaga quan es buida. */
let poolLamp: Lamp | null = null;
/** El detall de prop (vegeu ciutat-art.ts), que de lluny no es dibuixa. */
let near: { group: THREE.Group; at: THREE.Vector3 } | null = null;
export function setCityWater(w: unknown) {
  water = w === 'half' || w === 'all' ? w : 'dry';
  if (water === 'dry') uDepth.value = 0, uPool.value = 1;
}
/** L'aigua baixa a poc a poc: les finestres s'encenen de la planxa cap avall. */
export function cityStep(dt: number, camera: THREE.Vector3) {
  uTime.value += dt;
  if (poolLamp) poolLamp.intensity = 900 * Math.max(0.05, uPool.value);
  if (near) near.group.visible = camera.distanceTo(near.at) < nearRange();
  const to = WATER[water];
  uDepth.value = Math.min(to.depth, uDepth.value + dt * 55);
  uPool.value += (to.pool - uPool.value) * (1 - Math.exp(-dt * 0.8));
}

/** La ciutat (sempre la mateixa): les caixes, i si s'hi xoca. `lit`: quantes finestres enceses (0 cap; -1, un neó; -2, una bassa). */
function plan(): { boxes: Box[]; solid: Box[]; towers: Tower[]; neons: Sign[]; pods: Pod[] } {
  let seed = 90210;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const boxes: Box[] = [], solid: Box[] = [], towers: Tower[] = [], neons: Sign[] = [], pods: Pod[] = [];
  const tower = (x: number, y0: number, h: number, z: number, w: number, d: number, roof: boolean) => towers.push({ x, y0, y1: y0 + h, z, w, d, roof });
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, lit = 0, hit = true) => {
    const b = { at: v(x, y, z), size: v(sx, sy, sz), color, lit };
    boxes.push(b);
    if (hit) solid.push(b);
  };
  const UP = ['#6a6472', '#5c5966', '#746a72', '#575a68'], DOWN = ['#4c4346', '#453f42', '#544a44', '#3f3d44'];
  const pick = (a: string[]) => a[Math.floor(rnd() * a.length)]!;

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
    if (!plaza) tower(x, top, base, z, BLOCK_W, BLOCK_D, false);
    if (!dockUp && !plaza) {
      const h = range(130, 260) + near * range(60, 330);
      if (rnd() < 0.45) {
        const h2 = h * range(0.45, 0.8);
        const d1 = range(80, 106);
        box(x - 28, top + base + h / 2, z, 48, h, d1, pick(UP), range(0.5, 0.85));
        const d2 = range(70, 106);
        box(x + 28, top + base + h2 / 2, z, 48, h2, d2, pick(UP), range(0.5, 0.85));
        tower(x - 28, top + base, h, z, 48, d1, true);
        tower(x + 28, top + base, h2, z, 48, d2, false);
        box(x + 28, top + base + h2 + 1, z, 34, 2, 50, '#1f8fa8', -2, false);
      } else {
        const w = range(74, 100), d = range(78, 106);
        box(x, top + base + h * 0.36, z, w, h * 0.72, d, pick(UP), range(0.55, 0.9));
        box(x, top + base + h * 0.86, z, w * 0.66, h * 0.28, d * 0.66, pick(UP), range(0.6, 0.95));
        box(x, top + base + h * 0.72 + 1, z + d * 0.41, w * 0.8, 2, d * 0.12, '#1f8fa8', -2, false);
        tower(x, top + base, h * 0.72, z, w, d, false);
        tower(x, top + base + h * 0.72, h * 0.28, z, w * 0.66, d * 0.66, true);
      }
      // Rètols de neó de cara a l'avinguda.
      if (Math.abs(x) === 110 && rnd() < 0.6) neons.push({ x: x - Math.sign(x) * BLOCK_W / 2, y: top + base + 34, z: z + range(-30, 30) }), pick(UP);
    }
    // A sota: tres o quatre mòduls penjats, cadascun a la seva, amb poques llums. El carrer del recorregut, net.
    if (i === 3 && j === 1) return; // (el moll de sota)
    let y = -top;
    const n = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const h = range(38, 100), out = k ? 9 : 0, w = range(62, BLOCK_W), d = range(66, BLOCK_D);
      const px = x + range(-out, out), pz = z + range(-out, out) * 0.4;
      pods.push({ x: px, y0: y - h, y1: y, z: pz, w, d, col: i });
      box(px, y - h / 2, pz, w, h, d, pick(DOWN), rnd() < 0.3 ? 0.04 : range(0.1, 0.32));
      y -= h;
    }
    if (rnd() < 0.5) box(x, y - 22, z, 5, 44, 5, '#5a5058');
  }));

  // Els ponts de l'avinguda (y, z, gruix) i les canonades de sota.
  for (const { y, z, h } of BRIDGES) box(0, y, z, 112, h, 18, '#5a5662', 0.8);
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
  return { boxes, solid, towers, neons, pods };
}
const top0 = DECK.y;

/** Totes les caixes en una malla. El sol hi toca de cara: les façanes, fosques, perquè manin les finestres. */
function meshOf(boxes: Box[], mat: THREE.Material): THREE.Mesh {
  const m = new Mesher();
  for (const b of boxes) m.box(b.at.x, b.at.y, b.at.z, b.size.x, b.size.y, b.size.z, b.color, b.lit, b.lit >= 0 ? 0.34 : 1);
  return m.build(mat);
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
 * rutes `<id>-run` i `<id>-pipe`. La malla i les caixes de xoc es fan a part, amb `fill` (costa prop d'un segon en un mòbil):
 * només quan la ciutat ja surt a la partida.
 */
export function buildCity(id: string, pos: THREE.Vector3): Built & { routes: Record<string, THREE.Vector3[]>; fill: () => void } {
  const g = new THREE.Group();
  g.position.copy(pos);
  g.rotation.y = Math.PI;
  g.updateMatrixWorld(true);
  const w = (p: THREE.Vector3) => p.clone().applyMatrix4(g.matrixWorld);
  const up = v(0, 1, 0);
  return {
    group: g,
    fill: () => fillCity(g),
    places: {
      [id]: { pos: pos.clone(), radius: 700 },
      [`${id}-far`]: { pos: w(v(400, 350, -2700)), radius: 100 },
      [`${id}-near`]: { pos: w(v(0, 210, -1050)), radius: 150 },
      [`${id}-pool`]: { pos: w(POOL.clone().add(v(0, 30, 0))), radius: 36 },
      [`${id}-valve`]: { pos: w(VALVE), radius: 30 },
      [`${id}-guards`]: { pos: w(v(0, -470, 0)), radius: 420 },
      [`${id}-gate`]: { pos: w(v(0, -170, 900)), radius: 60 },
      [`${id}-pad1`]: { pos: w(LOW).add(v(0, 3.5, 0)), radius: 8 },
      [`${id}-pad2`]: { pos: w(HIGH).add(v(0, 3.5, 0)), radius: 8 },
    },
    pads: { [`${id}-pad1`]: { pos: w(LOW).add(v(0, 3.5, 0)), up }, [`${id}-pad2`]: { pos: w(HIGH).add(v(0, 3.5, 0)), up: up.clone() } },
    routes: { [`${id}-run`]: RUN.map((p) => w(v(...p))), [`${id}-pipe`]: PIPE_RUN.map((p) => w(v(...p))) },
  };
}

/** Les peces de la ciutat, dins del seu grup. */
function fillCity(g: THREE.Group) {
  const { boxes, solid, towers, neons, pods } = plan();
  const mat = cityMaterial(), poolTop = POOL.clone().add(v(0, 1.5, 0));
  g.add(meshOf(boxes, mat));
  // (nets: el camí de la canonada, la clau i el moll de sota amb la seva entrada)
  const keep = [PIPE_RUN.map((p) => v(...p)), [VALVE], [LOW, v(0, -100, -400), v(0, -110, 0)], [LOW.clone().add(v(0, 22, 0))]];
  const below = dressBelow(pods, DECK, WELL, PIPE, keep, LOW);
  const ads = signs(neons, towers, poolTop, below.sheets, VALVE);
  near = { group: new THREE.Group(), at: g.position };
  near.group.userData.live = true;
  near.group.add(dress(towers, BRIDGES, poolTop, DECK, WELL).build(mat), below.m.build(mat), ads.backs.build(mat), ads.mesh, traffic());
  g.add(near.group);
  let k = 0;
  const hit = (at: THREE.Vector3, size: THREE.Vector3) => {
    const o = new THREE.Object3D();
    o.name = `col_${k++}`;
    o.position.copy(at);
    o.scale.copy(size).multiplyScalar(0.5);
    g.add(o);
  };
  for (const b of solid) hit(b.at, b.size);
  dock(g, LOW, hit);
  dock(g, HIGH, hit);
  // La roda de la clau de pas, amb el llum vermell del segell de la Kessel.
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(8, 1.2, 6, 20), new THREE.MeshBasicMaterial({ color: '#ff5a4a' }));
  wheel.position.copy(VALVE).add(v(16, 0, 9));
  const seal = glowSprite('#ff5a4a', 40, 0.9);
  seal.position.copy(wheel.position);
  g.add(wheel, seal);
  poolLamp = new Lamp('#6ae0e0', 900, 260, 1.4);
  poolLamp.position.copy(POOL).add(v(0, 30, 0));
  g.add(poolLamp);
  // Llums de color a l'avinguda i a sota (les finestres no il·luminen res).
  for (const [c, x, y, z] of [['#ff9a5a', 0, 60, -520], ['#ff9a5a', 0, 60, -300], ['#5a8aff', 0, 60, 60], ['#ff9a5a', 0, -90, 0], ['#ffb27a', 187, -100, 160], ['#ff9a5a', 0, -100, -330], ['#ffb27a', -187, -110, 270], ['#8ab0c8', 341, -100, 300]] as const) {
    const l = new Lamp(c, y > 0 ? 1700 : 800, y > 0 ? 320 : 240, 1.4);
    l.position.set(x, y, z);
    g.add(l);
  }
}
