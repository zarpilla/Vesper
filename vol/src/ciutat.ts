/**
 * PROVA (caixes grises): una estació-ciutat de la Kessel, per veure si volar-hi és divertit i si l'ordinador l'aguanta.
 *
 * Un barri sencer (48 illes de cases en una planxa de 950 × 1.280 m) i dos més de lluny, simples, lligats per un eix. El
 * barri té dues cares: a dalt, torres altes amb les finestres enceses i basses al terrat; a sota de la planxa, mòduls
 * penjats, desiguals i mig a les fosques. S'hi passa per l'avinguda del mig, pels carrers i pel Pou, un forat a la planxa.
 *
 * Tot són caixes foses en UNA sola malla (una crida de dibuix). Les finestres no són geometria ni textura: les pinta el
 * shader a partir de les `uv`, que van en metres, i de lluny es fonen en la seva mitjana (si no, pampalluguejarien).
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

/**
 * El recorregut de la prova: per l'avinguda sota els ponts, avall pel Pou, per un carrer de sota, a fora i amunt per la
 * vora fins als terrats.
 */
const RUN: [number, number, number][] = [
  [0, 210, -900], [0, 130, -640], [0, 90, -430], [0, 95, -230], [0, 5, -30], [0, -100, 85], [55, -128, 152],
  [187, -130, 160], [341, -125, 160], [540, -70, 160], [640, 120, 60], [560, 420, -60], [300, 560, 40], [60, 420, 260],
];

type Box = { at: THREE.Vector3; size: THREE.Vector3; color: string; lit: number };

/** La ciutat (sempre la mateixa): les caixes, i si s'hi xoca. `lit`: quantes finestres enceses (0 cap; -1, un neó). */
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
    const base = dockUp ? 70 : range(18, 46);
    box(x, top + base / 2, z, BLOCK_W, base, BLOCK_D, pick(UP), plaza ? 0.2 : 0.75);
    if (!dockUp && !plaza) {
      const h = range(130, 260) + near * range(60, 330);
      if (rnd() < 0.45) {
        const h2 = h * range(0.45, 0.8);
        box(x - 28, top + base + h / 2, z, 48, h, range(80, 106), pick(UP), range(0.5, 0.85));
        box(x + 28, top + base + h2 / 2, z, 48, h2, range(70, 106), pick(UP), range(0.5, 0.85));
        box(x + 28, top + base + h2 + 1, z, 34, 2, 50, '#1f8fa8', -1, false);
      } else {
        const w = range(74, 100), d = range(78, 106);
        box(x, top + base + h * 0.36, z, w, h * 0.72, d, pick(UP), range(0.55, 0.9));
        box(x, top + base + h * 0.86, z, w * 0.66, h * 0.28, d * 0.66, pick(UP), range(0.6, 0.95));
        box(x, top + base + h * 0.72 + 1, z + d * 0.41, w * 0.8, 2, d * 0.12, '#1f8fa8', -1, false);
      }
      // Rètols de neó de cara a l'avinguda.
      if (Math.abs(x) === 110 && rnd() < 0.6) box(x - Math.sign(x) * (BLOCK_W / 2 + 2), top + base + 34, z + range(-30, 30), 2, 60, 12, pick(NEON), -1, false);
    }
    // A sota: tres o quatre mòduls penjats, cadascun a la seva, amb poques llums. El carrer del recorregut, net.
    if (i === 2 && j === 6) return; // (el moll de sota)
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
    if (rnd() < 0.5) box(x, range(-120, -40), z + range(-30, 30), 50, 5, 5, '#6a4a3a');
  }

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
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aInfo;\nvarying vec2 vInfo;\nvarying vec2 vMetres;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvMetres = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vInfo;
varying vec2 vMetres;
float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vInfo.x < -0.5) totalEmissiveRadiance += vColor.rgb * 1.8;
else if (vInfo.x > 0.0) {
  // Finestres de 2,6 m en plantes de 4 m; una planta de cada cinc és cega (les franges fosques que donen l'escala).
  vec2 cell = vMetres / vec2(2.6, 4.0);
  vec2 id = floor(cell), f = fract(cell), w = fwidth(cell);
  float floorOn = step(0.5, mod(id.y + floor(vInfo.y), 5.0));
  float run = cHash(vec2(floor(id.x / 4.0), id.y) + vInfo.y);
  float on = step(1.0 - vInfo.x, run * 0.65 + cHash(id + vInfo.y * 1.7) * 0.35) * floorOn;
  float pane = step(0.16, f.x) * step(f.x, 0.84) * step(0.3, f.y) * step(f.y, 0.74);
  float near = on * pane;
  // De lluny, la mitjana: primer de les finestres i, més lluny encara, de les plantes.
  float mean = vInfo.x * 0.3 * mix(floorOn, 0.8, smoothstep(0.3, 0.7, w.y));
  float k = smoothstep(0.35, 0.9, max(w.x, w.y));
  vec3 warm = mix(vec3(1.0, 0.72, 0.42), vec3(0.95, 0.93, 0.86), cHash(id * 1.3 + 7.0));
  totalEmissiveRadiance += mix(warm * near * 0.8, vec3(1.0, 0.8, 0.55) * mean * mix(0.8, 2.2, smoothstep(1.0, 3.0, max(w.x, w.y))), k);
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
 * La ciutat, amb el centre del barri a `pos` (sense girar: l'avinguda va de -z a +z). Crea els llocs `<id>`, `<id>-far`
 * (on comença la prova), `<id>-near` (davant de l'avinguda), `<id>-pad1` (el moll de sota) i `<id>-pad2` (el de dalt), i
 * la ruta `<id>-run`.
 */
export function buildCity(id: string, pos: THREE.Vector3): Built & { run: THREE.Vector3[] } {
  const g = new THREE.Group();
  g.position.copy(pos);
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
  const low = v(-78, -120, 400), high = v(78, 96, 400);
  dock(g, low, hit);
  dock(g, high, hit);
  // Llums de color a l'avinguda i a sota (les finestres no il·luminen res).
  for (const [c, x, y, z] of [['#ff9a5a', 0, 60, -300], ['#5a8aff', 0, 60, 60], ['#ff9a5a', 0, -90, 0], ['#ff6a4a', 187, -100, 160], ['#ff9a5a', 0, -100, 300]] as const) {
    const l = new Lamp(c, 3000, 320, 1.4);
    l.position.set(x, y, z);
    g.add(l);
  }
  g.updateMatrixWorld(true);
  const w = (p: THREE.Vector3) => p.clone().add(pos);
  const up = v(0, 1, 0);
  return {
    group: g,
    places: {
      [id]: { pos: pos.clone(), radius: 700 },
      [`${id}-far`]: { pos: w(v(500, 500, -4200)), radius: 100 },
      [`${id}-near`]: { pos: w(v(0, 210, -1050)), radius: 150 },
      [`${id}-pad1`]: { pos: w(low).add(v(0, 3.5, 0)), radius: 8 },
      [`${id}-pad2`]: { pos: w(high).add(v(0, 3.5, 0)), radius: 8 },
    },
    pads: { [`${id}-pad1`]: { pos: w(low).add(v(0, 3.5, 0)), up }, [`${id}-pad2`]: { pos: w(high).add(v(0, 3.5, 0)), up: up.clone() } },
    run: RUN.map((p) => w(v(...p))),
  };
}
