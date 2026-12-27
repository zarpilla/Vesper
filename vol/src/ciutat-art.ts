/**
 * L'acabat de l'estació-ciutat (vegeu ciutat.ts, que diu on va cada illa i amb què es xoca): el material, i tot el que
 * vesteix l'avinguda i les basses de dalt. Res d'això no té xoc.
 *
 * Costa poc de dibuixar: la ciutat és una malla, el detall de prop (canal, arbres, baranes, terrats) una altra que només es
 * dibuixa a menys de `NEAR`, i els rètols i el trànsit, una crida cadascun. Les façanes (vidre, plantes, l'habitació que
 * es veu a dins, els aparadors) les pinta el shader a partir de les `uv`, que van en metres.
 */
import * as THREE from 'three';
import { quality } from './quality';

export type Box = { at: THREE.Vector3; size: THREE.Vector3; color: string; lit: number };
/** Una torre (o un sòcol) de dalt: d'aquí surten els nervis, les baranes i el que hi ha al terrat. */
export type Tower = { x: number; y0: number; y1: number; z: number; w: number; d: number; roof: boolean };
/** Un mòdul penjat de sota la planxa. */
export type Pod = { x: number; y0: number; y1: number; z: number; w: number; d: number; col: number };
export type Sign = { x: number; y: number; z: number };

/** Fins on arriba l'aigua (metres sota la planxa), com brillen les basses, i el temps. Els mou `cityStep`. */
export const uDepth = { value: 0 }, uPool = { value: 1 }, uTime = { value: 0 };

const NEAR = 2300;
const unit = new THREE.BoxGeometry(1, 1, 1);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

/**
 * Va posant peces en una sola malla. `lit`: quantes finestres enceses (0 a 1); -1, un neó; -2, aigua; -3, verd o tela, que
 * es veu una mica encara que no hi toqui cap llum; -4, un raig que només hi és on arriba l'aigua; -5, una bombeta dels de
 * sota, que fa figa fins que hi arriba.
 */
export class Mesher {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly col: number[] = [];
  private readonly info: number[] = [];
  private readonly index: number[] = [];
  private readonly c = new THREE.Color();
  private k = 0;

  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, lit = 0, dim = 1) {
    const P = unit.attributes.position!, N = unit.attributes.normal!, U = unit.attributes.uv!, I = unit.index!;
    const o = this.pos.length / 3, k = this.k++, c = this.c.set(color).multiplyScalar(dim);
    for (let i = 0; i < 24; i++) {
      const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      this.pos.push(x + P.getX(i) * sx, y + P.getY(i) * sy, z + P.getZ(i) * sz);
      this.nor.push(nx, ny, nz);
      this.uv.push(U.getX(i) * (nx ? sz : sx), U.getY(i) * (ny ? sz : sy));
      this.col.push(c.r, c.g, c.b);
      // (als terrats i a sota no hi ha finestres; el tercer nombre és l'estil de l'edifici)
      this.info.push(ny && lit > 0 ? 0 : lit, (k * 7.31 + Math.abs(nx) * 3.7 + (nx + nz) * 1.9) % 97, k % 3);
    }
    for (let i = 0; i < I.count; i++) this.index.push(o + I.getX(i));
  }

  /** Una peça que no és una caixa (un arbre, un dipòsit, un para-sol). */
  shape(geo: THREE.BufferGeometry, x: number, y: number, z: number, color: string, lit = 0, scale: THREE.Vector3 = ONE, rx = 0, ry = 0) {
    M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(EU.set(rx, ry, 0)), scale);
    const g = geo.clone().applyMatrix4(M), P = g.attributes.position!, N = g.attributes.normal!;
    const o = this.pos.length / 3, c = this.c.set(color);
    for (let i = 0; i < P.count; i++) {
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i));
      this.nor.push(N.getX(i), N.getY(i), N.getZ(i));
      this.uv.push(P.getX(i) + P.getZ(i), P.getY(i));
      this.col.push(c.r, c.g, c.b);
      this.info.push(lit, 0, 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(o + g.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.index.push(o + i);
    g.dispose();
  }

  build(mat: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 3));
    g.setIndex(this.index);
    const mesh = new THREE.Mesh(g, mat);
    // (ja és una sola malla: `compact` no l'ha de tocar, que hi perdria `aInfo`)
    mesh.userData.live = true;
    return mesh;
  }
}

const HEAD = /* glsl */ `#include <common>
varying vec3 vInfo;
varying vec2 vMetres;
varying vec3 vP;
varying vec3 vCam;
varying vec3 vN0;
uniform float uDepth;
uniform float uPool;
uniform float uTime;
float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1, 0)), f.x), mix(cHash(i + vec2(0, 1)), cHash(i + vec2(1, 1)), f.x), f.y);
}
// El vidre d'una finestra (cada edifici, el seu estil: quadrades, en franja o altes) i si hi ha llum.
float cGlass(vec2 f) {
  vec4 r = vInfo.z < 0.5 ? vec4(0.16, 0.84, 0.3, 0.74) : vInfo.z < 1.5 ? vec4(0.03, 0.97, 0.32, 0.78) : vec4(0.24, 0.76, 0.12, 0.86);
  return step(r.x, f.x) * step(f.x, r.y) * step(r.z, f.y) * step(f.y, r.w);
}
bool cDown() { return vP.y < -14.0; }
float cWet() { return smoothstep(-22.0 - uDepth, -14.0 - uDepth, vP.y) * step(1.0, uDepth); }
float cBlind(float floorId) { return step(0.5, mod(floorId + floor(vInfo.y), 5.0)); }
float cOn(vec2 id, float lit) {
  float run = cHash(vec2(floor(id.x / 4.0), id.y) + vInfo.y);
  return step(1.0 - lit, run * 0.65 + cHash(id + vInfo.y * 1.7) * 0.35) * cBlind(id.y);
}
float cWindow(vec2 cell, float lit) { return cOn(floor(cell), lit) * cGlass(fract(cell)); }
// L'habitació de darrere el vidre: es tira el raig de la mirada dins d'una caixa (no hi ha geometria).
float cRoom(vec2 f, vec2 size, vec3 d, float h) {
  vec2 p = f * size;
  float tx = (d.x > 0.0 ? size.x - p.x : -p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
  float ty = (d.y > 0.0 ? size.y - p.y : -p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  float tz = 5.0 / max(d.z, 0.02);
  float t = min(min(tx, ty), tz);
  vec3 q = vec3(p, 0.0) + d * t;
  float deep = 1.0 - q.z * 0.07;
  if (t == ty) return (d.y > 0.0 ? 0.85 + 1.6 * step(abs(q.z - 2.0), 0.5) : 0.35) * deep;
  // (un moble o algú, en ombra, a la paret del fons)
  if (t == tz) return (q.y < 0.9 + h * 1.3 && abs(q.x / size.x - 0.2 - h * 0.6) < 0.22 ? 0.22 : 0.8) * deep;
  return 0.6 * deep;
}
float cCaustic(vec2 p) {
  vec2 q = p, i = p;
  float c = 0.0;
  for (int n = 1; n < 4; n++) {
    float t = uTime * 0.7 * (1.0 - 0.3 / float(n));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + t) / 0.012 + 0.001), q.y / (cos(i.y + t) / 0.012 + 0.001)) + 1e-4);
  }
  return c;
}`;

const COLOR = /* glsl */ `#include <color_fragment>
float cShine = 0.0;
vec2 cW = fwidth(vMetres);
float cPx = max(cW.x, cW.y);
if (vInfo.x > 0.0) {
  vec2 cell = vMetres / vec2(2.6, 4.0), f = fract(cell);
  float close = 1.0 - smoothstep(0.35, 1.1, cPx);
  // Plafons amb tons una mica diferents, regalims sota les finestres, i el cantell de cada planta.
  float tone = 0.78 + 0.44 * cHash(floor(cell / vec2(4.0, 5.0)) + vInfo.y);
  float drip = cNoise(vec2(vMetres.x * 1.7, vMetres.y * 0.09 + vInfo.y));
  tone *= 0.72 + 0.45 * drip;
  float slab = step(0.93, f.y), pier = step(3.86, mod(cell.x, 4.0));
  float glass = cGlass(f) * cBlind(floor(cell.y));
  float recess = cGlass(f - vec2(0.0, 0.05)) * (1.0 - cGlass(f)); // (l'ampit, que agafa llum)
  vec3 c = diffuseColor.rgb * tone * (1.0 + 0.9 * slab + 0.5 * pier + 0.8 * recess);
  c = mix(c, vec3(0.012, 0.018, 0.03), glass);
  if (cDown()) {
    // A sota: xapa ondulada, apedaçada amb el que hi havia, i rovell que regala.
    vec2 q = floor(vMetres / vec2(7.0, 5.0) + vec2(0.5 * mod(floor(vMetres.y / 5.0), 2.0), 0.0));
    float h = cHash(q + vInfo.y * 2.3), rust = smoothstep(0.42, 0.75, cNoise(vMetres * vec2(0.5, 0.11) + vInfo.y) * 0.7 + cNoise(vMetres * 0.9) * 0.4);
    vec3 sheet = h < 0.4 ? vec3(0.09, 0.075, 0.07) : h < 0.62 ? vec3(0.05, 0.085, 0.09) : h < 0.8 ? vec3(0.13, 0.1, 0.06) : vec3(0.12, 0.115, 0.11);
    sheet = mix(sheet, vec3(0.1, 0.045, 0.024), rust) * (0.6 + 0.6 * drip);
    sheet *= 1.0 - 0.28 * (1.0 - smoothstep(0.08, 0.3, cPx)) * (0.5 + 0.5 * sin((h > 0.5 ? vMetres.x : vMetres.y) * 9.0));
    vec2 e = abs(fract(vMetres / vec2(7.0, 5.0) + vec2(0.5 * mod(floor(vMetres.y / 5.0), 2.0), 0.0)) - 0.5);
    sheet *= 1.0 - 0.5 * step(0.485, max(e.x, e.y));
    // (una finestra de cada tres, tapiada)
    glass *= step(0.34, cHash(floor(cell) + 11.0));
    c = mix(sheet, vec3(0.012, 0.014, 0.018), glass);
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, c, close);
  cShine = glass * close;
} else if (vInfo.x == 0.0) {
  // Metall i paviment: plaques de 6 m amb junta, i brutícia.
  float close = 1.0 - smoothstep(0.12, 0.7, cPx);
  vec2 g = abs(fract(vMetres / 6.0) - 0.5) * 6.0;
  float joint = step(2.93, max(g.x, g.y));
  float tone = (0.8 + 0.4 * cHash(floor(vMetres / 6.0) + vInfo.y)) * (0.7 + 0.55 * cNoise(vMetres * 0.35 + vInfo.y));
  diffuseColor.rgb *= mix(1.0, tone * (1.0 - 0.55 * joint), close);
} else if (vInfo.x < -1.5 && vInfo.x > -2.5) {
  // El fons de la bassa, de rajoles: és el que queda quan se'n va l'aigua.
  vec2 g = abs(fract(vMetres / 1.5) - 0.5);
  diffuseColor.rgb = mix(vec3(0.3, 0.29, 0.26) * (0.45 + 0.7 * cNoise(vMetres * 0.12)), vec3(0.03, 0.09, 0.1), uPool) * mix(1.0, 1.0 - 0.45 * step(0.46, max(g.x, g.y)), 1.0 - smoothstep(0.1, 0.4, cPx));
  cShine = 0.6 * uPool;
}`;

const LIGHT = /* glsl */ `#include <emissivemap_fragment>
if (vInfo.x < -4.5) {
  float id = floor(vP.x * 0.5) + floor(vP.z * 0.5) * 7.0;
  float weak = 0.3 * (0.6 + 0.4 * step(0.35, cNoise(vec2(id, uTime * 6.0)))) * step(0.3, cHash(vec2(id, 3.0)));
  totalEmissiveRadiance += vColor.rgb * mix(weak, 1.9, cWet());
}
else if (vInfo.x < -3.5) {
  float run = cNoise(vec2(vMetres.x * 3.0, vP.y * 0.5 + uTime * 9.0));
  if (cWet() < 0.5 || run < 0.36) discard;
  totalEmissiveRadiance += vec3(0.09, 0.34, 0.4) * (0.3 + run);
}
else if (vInfo.x < -2.5) totalEmissiveRadiance += vColor.rgb * (cDown() ? mix(0.09, 0.2, cWet()) : 0.2);
else if (vInfo.x < -1.5) {
  float close = 1.0 - smoothstep(0.25, 1.2, cPx);
  float wave = close > 0.0 ? clamp(cCaustic(mod(vMetres * 0.42, 6.2832) - 250.0) * 0.05, 0.0, 1.0) : 0.0;
  float glow = 0.5 + 0.5 * cNoise(vMetres * 0.09 + uTime * 0.05);
  // (els focus de sota l'aigua)
  float spot = exp(-dot(mod(vMetres, 15.0) - 7.5, mod(vMetres, 15.0) - 7.5) * 0.09);
  vec3 deep = vec3(0.0, 0.05, 0.09) + vec3(0.005, 0.12, 0.15) * glow;
  totalEmissiveRadiance += (mix(vec3(0.015, 0.24, 0.3), deep + vec3(0.16, 0.5, 0.48) * wave, close) + vec3(0.06, 0.34, 0.33) * spot) * uPool;
}
else if (vInfo.x < -0.5) totalEmissiveRadiance += vColor.rgb * 1.8;
else if (vInfo.x > 0.0) {
  // Finestres de 2,6 m en plantes de 4 m; una planta de cada cinc és cega (les franges fosques que donen l'escala).
  // (on arriba l'aigua, sota la planxa, hi ha llum)
  float lit = vInfo.x + (vP.y < -14.0 && vP.y > -14.0 - uDepth ? 0.5 : 0.0);
  vec2 cell = vMetres / vec2(2.6, 4.0), w = fwidth(cell);
  // De lluny, finestres cada cop més grosses i més escampades (el doble a cada pas, fonent un pas amb el següent): sempre
  // fan uns quants píxels, i la ciutat es veu com punts de llum, sense pampallugues ni parets d'un sol color.
  float level = max(0.0, log2(max(w.x, w.y) * 3.2)), s0 = exp2(floor(level));
  float far = min(level, 1.0);
  float panes = mix(cWindow(cell / s0, mix(lit, lit * 0.5, far)), cWindow(cell / (s0 * 2.0), lit * 0.5), fract(level));
  float tint = cHash(floor(cell / s0) * 1.3 + 7.0);
  vec3 warm = mix(vec3(1.0, 0.66, 0.34), vec3(0.95, 0.9, 0.8), tint);
  if (tint > 0.93) warm = vec3(0.5, 0.85, 1.0);
  // (a sota, llums d'oli i bombetes velles: més vermells, i alguns que fan figa)
  if (cDown()) {
    warm = mix(vec3(1.0, 0.45, 0.16), vec3(1.0, 0.68, 0.36), max(tint, cWet()));
    if (tint < 0.2 && cWet() < 0.5) panes *= 0.35 + 0.65 * step(0.4, cNoise(vec2(tint * 90.0, uTime * 5.0)));
  }
  // De prop, l'habitació de dins, i alguna persiana a mig baixar.
  float inside = 1.0 - smoothstep(0.05, 0.16, max(w.x, w.y));
  if (inside > 0.0 && panes > 0.0) {
    vec3 n = normalize(vN0), t = cross(vec3(0.0, 1.0, 0.0), n), d = normalize(vP - vCam);
    vec2 f = fract(cell);
    float h = cHash(floor(cell) + 3.7);
    float room = cRoom(f, vec2(2.6, 4.0), vec3(dot(d, t), d.y, -dot(d, n)), h);
    if (h > 0.55 && f.y > 1.25 - h * 0.8) room = 0.5 + 0.12 * step(0.5, fract(f.y * 24.0));
    panes *= mix(1.0, room, inside);
  }
  totalEmissiveRadiance += warm * panes * 0.8;
  // Els aparadors, a peu de carrer.
  float street = vP.y - 14.0;
  if (street > 0.0 && street < 8.0) {
    vec2 s = vec2(vMetres.x / 9.0, street);
    float id = cHash(vec2(floor(s.x), floor(vInfo.y))), x = fract(s.x);
    float shop = step(0.06, x) * step(x, 0.94) * step(0.7, s.y) * step(s.y, 5.2) * step(0.25, id);
    vec3 c = id > 0.85 ? vec3(0.3, 0.8, 0.85) : id > 0.7 ? vec3(1.0, 0.45, 0.5) : vec3(1.0, 0.72, 0.42);
    float show = 0.45 + 0.75 * cNoise(vec2(vMetres.x * 1.3, s.y * 1.1)) * (1.0 - 0.1 * s.y);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, c * show * shop, step(s.y, 6.0) * (1.0 - smoothstep(0.6, 2.0, cPx)));
  }
}`;

export function cityMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.2 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uDepth, uPool, uTime });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aInfo;\nvarying vec3 vInfo;\nvarying vec2 vMetres;\nvarying vec3 vP;\nvarying vec3 vCam;\nvarying vec3 vN0;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo;\nvMetres = uv;\nvP = position;\nvN0 = normal;\nvCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', HEAD)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, cShine);')
      .replace('#include <emissivemap_fragment>', LIGHT);
  };
  mat.customProgramCacheKey = () => 'ciutat';
  return mat;
}

const STONE = '#8d8790', DARK = '#26242c', LEAF = ['#3f7a4a', '#4f8a44', '#2f6b52'], WARM = '#ffc98a', MINT = '#7ef0d0';

/** El que vesteix la ciutat de prop. `pool`: el centre de la bassa gran, a ran d'aigua. */
export function dress(towers: Tower[], bridges: { y: number; z: number; h: number }[], pool: THREE.Vector3, deck: THREE.Vector3, well: THREE.Vector3): Mesher {
  const m = new Mesher();
  let seed = 4242;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
  const trunk = new THREE.CylinderGeometry(0.22, 0.4, 1, 5), crown = new THREE.IcosahedronGeometry(1, 0);
  const drum = new THREE.CylinderGeometry(1, 1, 1, 12), shade = new THREE.ConeGeometry(1, 1, 8);
  const tree = (x: number, y: number, z: number, h: number) => {
    m.shape(trunk, x, y + h * 0.3, z, '#5a4636', 0, new THREE.Vector3(1, h * 0.6, 1));
    for (let k = 0; k < 3; k++) {
      const r = h * range(0.2, 0.3);
      m.shape(crown, x + range(-1, 1) * h * 0.14, y + h * (0.6 + k * 0.13), z + range(-1, 1) * h * 0.14, pick(LEAF), -3, new THREE.Vector3(r, r * 0.8, r), 0, rnd() * 3);
    }
  };
  const top = deck.y;

  // L'avinguda: un canal pel mig, amb la vora de pedra, arbres i fanals, i un llum a ran de cada vorera.
  const from = well.z + 6, to = deck.z - 4, mid = (from + to) / 2, len = to - from;
  for (const s of [-1, 1]) {
    m.box(0, top + 0.6, s * mid, 20, 1.2, len, '#1f8fa8', -2);
    for (const e of [-1, 1]) {
      m.box(e * 11, top + 0.9, s * mid, 2, 1.8, len, STONE, 0, 0.8);
      m.box(e * 45, top + 0.4, s * mid, 18, 0.8, len, STONE, 0, 0.45);
      m.box(e * 35.8, top + 0.7, s * mid, 0.5, 0.5, len, WARM, -1);
    }
    for (const q of [from - 1, to]) m.box(0, top + 0.9, s * q, 24, 1.8, 2, STONE, 0, 0.8);
    for (let z = from + 10, k = 0; z < to - 6; z += 14, k++) for (const e of [-1, 1]) {
      if (k % 2) tree(e * 18, top, s * z, range(8, 12));
      else {
        m.box(e * 31, top + 5, s * z, 0.4, 10, 0.4, DARK);
        m.box(e * 29.6, top + 10, s * z, 3.2, 0.35, 0.8, WARM, -1);
      }
    }
    for (const z of [170, 250, 330, 410, 490, 570]) {
      m.box(0, top + 2.4, s * z, 27, 0.8, 7, STONE, 0, 0.7);
      for (const e of [-1, 1]) m.box(0, top + 3.6, s * z + e * 3.3, 27, 0.25, 0.25, MINT, -1);
    }
  }

  // Els ponts: costelles, barana encesa i les bigues de sota.
  for (const { y, z, h } of bridges) {
    for (let x = -50; x <= 50; x += 10) m.box(x, y, z, 1.2, h + 2.4, 20, STONE, 0, 0.45);
    for (const e of [-1, 1]) {
      m.box(0, y + h / 2 + 1.2, z + e * 9.6, 112, 0.5, 0.5, STONE, 0, 0.7);
      m.box(0, y - h / 2 - 0.4, z + e * 9.3, 112, 0.5, 0.5, MINT, -1);
      m.box(0, y - h / 2 - 2.2, z + e * 5, 112, 2.6, 1.4, DARK);
    }
    for (let x = -36; x <= 36; x += 18) tree(x + range(-3, 3), y + h / 2, z + range(-4, 4), range(4, 6));
  }

  // Les torres: nervis a les cantonades, cornisa i el que hi ha al terrat. Les de l'avinguda, balcons i tendals.
  for (const t of towers) {
    const h = t.y1 - t.y0, cy = (t.y0 + t.y1) / 2;
    if (h > 60) for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(t.x + a * t.w / 2, cy, t.z + b * t.d / 2, 2.4, h, 2.4, STONE, 0, 0.4);
    for (const e of [-1, 1]) {
      m.box(t.x, t.y1 + 0.5, t.z + e * t.d / 2, t.w + 2, 2.6, 1.4, STONE, 0, 0.5);
      m.box(t.x + e * t.w / 2, t.y1 + 0.5, t.z, 1.4, 2.6, t.d + 2, STONE, 0, 0.5);
    }
    if (t.roof) {
      const X = t.w * 0.32, Z = t.d * 0.32;
      for (let k = 0; k < 4; k++) m.box(t.x + range(-X, X), t.y1 + 2, t.z + range(-Z, Z), range(4, 11), range(3, 6), range(4, 11), DARK, 0, 1.4);
      const r = range(3, 5), hh = range(6, 10);
      m.shape(drum, t.x + range(-X, X), t.y1 + hh / 2, t.z + range(-Z, Z), '#4a3a34', 0, new THREE.Vector3(r, hh, r));
      if (h > 90) {
        const x = t.x + range(-X, X), z = t.z + range(-Z, Z), a = range(18, 46);
        m.box(x, t.y1 + a / 2, z, 0.7, a, 0.7, DARK, 0, 1.6);
        m.box(x, t.y1 + a, z, 1.6, 1.6, 1.6, '#ff4a3a', -1);
      }
    }
    if (Math.abs(t.x) > 150) continue;
    const s = Math.sign(t.x), face = t.x - s * t.w / 2;
    if (h > 60 && Math.abs(face) < 80) for (let k = 0; k < 14; k++) {
      const y = t.y0 + 4 * Math.floor(range(2, Math.min(h, 150) / 4 - 1)) + 0.3, z = t.z + range(-0.38, 0.38) * t.d, w = range(6, 13);
      m.box(face - s * 1.6, y, z, 3.2, 0.5, w, STONE, 0, 0.6);
      m.box(face - s * 3.1, y + 1.1, z, 0.2, 0.2, w, STONE);
      if (rnd() < 0.6) m.box(face - s * 2.6, y + 0.9, z, 1.1, 1.3, w * 0.8, pick(LEAF), -3);
    }
    if (t.y0 <= top + 1) for (let z = -48; z <= 48; z += 12) if (rnd() < 0.75)
      m.box(face - s * 2, top + 6.6, t.z + z, 4, 0.5, 9.5, pick(['#b8483c', '#d8a24a', '#2f8a86', '#c9bfae']), -3);
  }

  // La bassa gran: un terrat de fusta al voltant, amb gandules, para-sols i arbres, i la barana encesa.
  const { x: px, z: pz } = pool, py = pool.y;
  const W = 55, D = 58, w = 43, d = 46, wood = '#a07a54';
  for (const e of [-1, 1]) {
    m.box(px + e * (w + W) / 2, py - 1.8, pz, W - w, 3.4, D * 2, wood, 0, 0.75);
    m.box(px, py - 1.8, pz + e * (d + D) / 2, w * 2, 3.4, D - d, wood, 0, 0.75);
    m.box(px + e * (w + 0.9), py + 0.2, pz, 1.8, 0.8, d * 2 + 3.6, '#d8d0c4', 0, 0.9);
    m.box(px, py + 0.2, pz + e * (d + 0.9), w * 2, 0.8, 1.8, '#d8d0c4', 0, 0.9);
    m.box(px + e * (W - 0.4), py + 1.3, pz, 0.3, 0.3, D * 2, MINT, -1);
    m.box(px, py + 1.3, pz + e * (D - 0.4), W * 2, 0.3, 0.3, MINT, -1);
    for (let z = -40; z <= 40; z += 9) {
      const x = px + e * 49, zz = pz + z;
      for (const q of [-1.6, 1.6]) {
        m.box(x, py + 0.5, zz + q, 4, 0.4, 1.4, '#e8e0d4', -3);
        m.box(x + e * 1.9, py + 1.1, zz + q, 0.5, 1.4, 1.4, '#e8e0d4', -3);
      }
      m.box(x, py + 1.7, zz, 0.2, 3.6, 0.2, STONE);
      m.shape(shade, x, py + 4, zz, pick(['#d8604a', '#e0b04a', '#4aa8a0', '#e8e0d4']), -3, new THREE.Vector3(2.8, 1.3, 2.8));
    }
    for (let x = -46; x <= 46; x += 11.5) if (!(e > 0 && x > 10 && x < 36)) tree(px + x, py, pz + e * 52.5, range(6, 9));
  }
  // Una illa amb arbres dins de l'aigua, i una passera per anar-hi.
  m.shape(drum, px - 22, py + 0.4, pz + 20, '#d8d0c4', 0, new THREE.Vector3(9, 1.6, 9));
  m.box(px - 38, py + 0.7, pz + 20, 16, 0.5, 3, wood);
  for (const [a, b] of [[-3, 2], [4, 3], [0, -4]] as const) tree(px - 22 + a, py + 1.2, pz + 20 + b, range(8, 11));
  // La presa d'aigua, d'on surt la canonada, amb el comptador que mira la Vet (el quadrant el pinta `signs`).
  m.box(px + 24, py + 3.6, pz + 52, 13, 8, 10, '#5a4a44', 0, 0.8);
  m.box(px + 24, py + 7.9, pz + 52, 14.5, 0.7, 11.5, STONE, 0, 0.6);
  for (const e of [-1, 1]) m.shape(drum, px + 24 + e * 4, py + 1, pz + 45, '#8a5a3a', 0, new THREE.Vector3(1.3, 9, 1.3), Math.PI / 2);
  return m;
}

const RUST = ['#5a3826', '#6a4a34', '#4a3430', '#3f4448'], CLOTH = ['#7a4a42', '#8a7a5a', '#4a606a', '#9a948a', '#5c566a', '#8f8a80', '#55604e'], BULB = '#ffb060';

/**
 * El que vesteix la part de sota: el Pou, els mòduls penjats i els carrers. `keep`: el recorregut i els llocs on s'ha de
 * poder volar, que queden nets. Torna també on hi ha llençols pintats (els dibuixa `signs`).
 */
export function dressBelow(pods: Pod[], deck: THREE.Vector3, well: THREE.Vector3, pipe: [number, number, number][], keep: THREE.Vector3[][], dock: THREE.Vector3): { m: Mesher; sheets: Sign[] } {
  const m = new Mesher(), sheets: Sign[] = [];
  let seed = 7171;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const range = (a: number, b: number) => a + rnd() * (b - a);
  const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
  const drum = new THREE.CylinderGeometry(1, 1, 1, 10);
  const segs = keep.flatMap((r) => (r.length === 1 ? [new THREE.Line3(r[0]!, r[0]!)] : r.slice(1).map((b, i) => new THREE.Line3(r[i]!, b))));
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  const free = (x: number, y: number, z: number, far: number) => p.set(x, y, z) && segs.every((s) => s.closestPointToPoint(p, true, q).distanceTo(p) > far);
  const under = -deck.y;

  // La panxa de la planxa: bigues i conductes.
  for (let z = -620; z <= 620; z += 40) for (const s of [-1, 1]) {
    const hole = Math.abs(z) < well.z + 4, x0 = hole ? well.x : 0;
    m.box(s * (x0 + deck.x) / 2, under - 1.6, z, deck.x - x0, 3.2, 2.4, RUST[2]!, 0, 0.7);
  }
  for (const x of [-341, -187, 187, 341]) for (const o of [-9, 0, 8]) m.box(x + o, under - 4.5 - Math.abs(o) * 0.2, 0, 2.6, 2.6, deck.z * 2 - 10, pick(RUST), 0, 0.8);

  // El Pou: a dalt encara és net; per dins, ratlles d'avís, escales i tubs.
  for (const s of [-1, 1]) {
    for (let z = -95; z <= 95; z += 10) m.box(s * (well.x - 0.3), deck.y - 2, z, 0.8, 3, 5, '#c89a2a', 0, 0.8);
    for (let x = -45; x <= 45; x += 10) m.box(x, deck.y - 2, s * (well.z - 0.3), 5, 3, 0.8, '#c89a2a', 0, 0.8);
    for (const z of [-70, -28, 34, 76]) {
      m.box(s * (well.x - 1), 0, z, 1.6, deck.y * 2, 1.6, pick(RUST));
      m.box(s * (well.x - 1), 0, z + 3, 1.2, deck.y * 2, 1.2, pick(RUST));
      for (const e of [-1, 1]) m.box(s * (well.x - 0.8), 0, z + 11 + e, 0.3, deck.y * 2, 0.3, STONE, 0, 0.6);
      for (let y = -13; y < 13; y += 1.6) m.box(s * (well.x - 0.8), y, z + 11, 0.25, 0.25, 2, STONE, 0, 0.6);
    }
    for (let z = -90; z <= 90; z += 15) m.box(s * (well.x - 1.4), under + 3, z, 0.9, 0.9, 0.9, BULB, -5);
  }

  // La canonada: abraçadores, i els tirants que la pengen de la planxa.
  for (let k = 1; k < pipe.length; k++) {
    const a = pipe[k - 1]!, b = pipe[k]!, len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (a[1] !== b[1] || a[1] > -20) continue;
    for (let t = 14; t < len - 8; t += 32) {
      const x = a[0] + (b[0] - a[0]) * t / len, z = a[2] + (b[2] - a[2]) * t / len;
      for (const e of [-1, 1]) m.box(x + (a[0] === b[0] ? e * 5.4 : 0), (a[1] + under) / 2, z + (a[2] === b[2] ? e * 5.4 : 0), 0.6, under - a[1], 0.6, DARK, 0, 1.6);
      // (amb pressió, les juntes velles degoten)
      m.box(x + (a[0] === b[0] ? 4 : 0), a[1] - 21, z + (a[2] === b[2] ? 4 : 0), 0.8, 32, 0.8, '#5ac8d0', -4);
      m.box(x, a[1] - 5.2, z, a[0] === b[0] ? 12 : 2, 1, a[2] === b[2] ? 12 : 2, RUST[2]!);
    }
  }

  // Els mòduls: barraques afegides, dipòsits, tubs, balcons amb roba i tendals, a les quatre cares.
  for (const t of pods) {
    const h = t.y1 - t.y0;
    for (const e of [-1, 1]) for (const y of [t.y0, t.y1]) {
      m.box(t.x, y, t.z + e * t.d / 2, t.w + 1.5, 1.6, 1.5, RUST[2]!, 0, 0.8);
      m.box(t.x + e * t.w / 2, y, t.z, 1.5, 1.6, t.d + 1.5, RUST[2]!, 0, 0.8);
    }
    for (let k = 0; k < 30; k++) {
      const alongX = rnd() < 0.35, s = rnd() < 0.5 ? -1 : 1, half = (alongX ? t.w : t.d) / 2, u = range(-0.82, 0.82) * half, y = range(t.y0 + 6, t.y1 - 6), kind = rnd();
      // (una peça a `out` metres de la paret, de `w` d'ample, `hh` d'alt i `o` de fons)
      const cx = alongX ? t.x + u : t.x + s * t.w / 2, cz = alongX ? t.z + s * t.d / 2 : t.z + u;
      if (!free(cx, y, cz, 15)) continue;
      const put = (out: number, dy: number, w: number, hh: number, o: number, color: string, lit = 0, dim = 1, du = 0) =>
        alongX ? m.box(cx + du, y + dy, cz + s * out, w, hh, o, color, lit, dim) : m.box(cx + s * out, y + dy, cz + du, o, hh, w, color, lit, dim);
      if (kind < 0.24) {
        const w = range(6, 12), hh = range(4, 7);
        put(2.4, 0, w, hh, 4.8, pick(RUST), 0.3, 0.6);
        put(2.8, hh / 2 + 0.3, w + 1.4, 0.4, 6.4, pick(RUST), 0, 1.2);
        put(1, -hh / 2 - 1.6, 0.5, 3.4, 0.5, DARK, 0, 1, w * 0.35);
        put(1, -hh / 2 - 1.6, 0.5, 3.4, 0.5, DARK, 0, 1, -w * 0.35);
        put(5.4, hh / 2 - 0.3, 0.7, 0.7, 0.7, BULB, -5);
      } else if (kind < 0.42) {
        const r = range(1.6, 2.6), o = 0.6 + r;
        m.shape(drum, cx + (alongX ? 0 : s * o), y, cz + (alongX ? s * o : 0), pick(['#3f5a64', '#6a4a34', '#5c5550']), 0, new THREE.Vector3(r, r * 2.4, r));
        put(o, -r * 1.2 - 0.3, r * 2.4, 0.5, r * 2.4, DARK, 0, 1.4);
        put(0.5, -r * 1.2 - 5, 0.5, 10, 0.5, pick(RUST));
      } else if (kind < 0.62) {
        put(0.9, (t.y0 + t.y1) / 2 - y, 1.2, h, 1.2, pick(RUST), 0, 0.9);
        put(0.9, 0, 2, 1.2, 2, STONE, 0, 0.5);
        // (d'on raja quan torna l'aigua)
        if (rnd() < 0.8) {
          put(2, 0, 0.9, 0.9, 3, pick(RUST));
          const fall = range(16, 34);
          put(3.4, -fall / 2, 1, fall, 0.5, '#5ac8d0', -4);
        }
      } else if (kind < 0.86) {
        const w = range(7, 14);
        put(1.6, 0, w, 0.4, 3.2, pick(RUST), 0, 0.9);
        put(3.1, 1.2, w, 0.2, 0.2, STONE, 0, 0.6);
        for (let c = -w / 2 + 0.9; c < w / 2 - 0.6; c += 1.7) if (rnd() < 0.7) { const l = range(1, 1.9); put(3.25, 1.2 - l / 2, 1.2, l, 0.08, pick(CLOTH), -3, 0.9, c); }
        if (rnd() < 0.5) put(1.6, 3.6, w + 0.6, 0.25, 4, pick(CLOTH), -3, 0.6);
      } else {
        put(1.1, 0, 2.8, 2, 2.2, STONE, 0, 0.5);
        put(0.4, -7, 0.25, 14, 0.25, DARK);
      }
    }
  }
  // Antenes i cadenes que pengen dels de més avall de tot.
  for (const t of pods) if (rnd() < 0.55 && !pods.some((o) => o !== t && o.col === t.col && Math.abs(o.z - t.z) < 40 && o.y1 <= t.y0 + 1)) {
    const l = range(14, 34), x = t.x + range(-0.3, 0.3) * t.w, z = t.z + range(-0.3, 0.3) * t.d;
    m.box(x, t.y0 - l / 2, z, 0.6, l, 0.6, DARK, 0, 1.6);
    m.box(x, t.y0 - l, z, 1.2, 1.2, 1.2, '#ff4a3a', -5);
  }

  // Cordes d'una banda a l'altra dels carrers: roba estesa, bombetes i algun llençol amb la gota.
  const across = (y: number, z: number, col: number): [number, number] | null => {
    const at = (c: number, s: number) => {
      const o = pods.filter((t) => t.col === c && y > t.y0 + 2 && y < t.y1 - 2 && Math.abs(z - t.z) < t.d / 2 - 3).map((t) => t.x + s * t.w / 2);
      return o.length ? (s > 0 ? Math.max(...o) : Math.min(...o)) : null;
    };
    const a = at(col, 1), b = at(col + 1, -1);
    return a === null || b === null || b - a < 8 ? null : [a, b];
  };
  for (let k = 0; k < 330; k++) {
    const col = Math.floor(rnd() * 5), z = range(-610, 610), y = range(-165, -26), kind = rnd(), e = across(y, z, col);
    if (!e) continue;
    const [a, b] = e, len = b - a, mid = (a + b) / 2;
    let clear = true;
    for (let x = a; x <= b; x += 4) clear &&= free(x, y, z, 22);
    if (!clear) continue;
    m.box(mid, y, z, len, 0.16, 0.16, DARK, 0, 2);
    // (la roba, a grapats, i mai d'una punta a l'altra)
    if (kind < 0.5) for (let x = a + range(2, len * 0.4); x < b - 2; x += rnd() < 0.18 ? range(5, 12) : range(1.7, 2.3)) {
      const l = range(1.2, 3.2);
      m.box(x, y - l / 2, z, range(1.1, 1.9), l, 0.08, pick(CLOTH), -3, 0.9);
    } else if (kind < 0.86) for (let x = a + 3; x < b - 2; x += 5) {
      m.box(x, y - 0.7, z, 0.75, 0.9, 0.75, BULB, -5);
    } else if (len > 16) {
      sheets.push({ x: mid, y: y - 4.8, z });
    }
  }

  // El moll de sota: caixes, bidons i una filera de bombetes.
  const { x, y, z } = dock;
  for (let k = 0; k < 9; k++) {
    const a = 0.7 + k * 0.42, r = 17.5, c = range(1.6, 3);
    if (k % 3 === 2) m.shape(drum, x + Math.sin(a) * r, y + 4.4, z + Math.cos(a) * r, '#3f5a64', 0, new THREE.Vector3(1.1, 2.8, 1.1));
    else m.box(x + Math.sin(a) * r, y + 3 + c / 2, z + Math.cos(a) * r, c * 1.3, c, c, pick(RUST));
  }
  m.box(x + 12, (y + under) / 2, z, 2, under - y, 2, RUST[2]!);
  for (let yy = y + 12; yy < under - 6; yy += 7) m.box(x + 10.6, yy, z, 0.8, 0.8, 0.8, BULB, -5);
  return { m, sheets };
}

/** On és cada dibuix dins de la textura dels rètols (en píxels, de 1024). */
const ATLAS = 1024;
const WORDS: [string, string][] = [['KESSEL', '#5a8aff'], ['HÈLIX', '#ff9a3a'], ['HOTEL', '#ff3d6a'], ['AQUA', '#35d6c0'], ['CLUB', '#c86aff'], ['SPA', '#7ef0d0']];
type Rect = [number, number, number, number];
const wordAt = (i: number): Rect => [i * 128, 0, 128, 640];
/** Una gota ratllada (el segell de la Kessel) i un llençol amb una gota pintada (els de sota). */
const SHUT: Rect = [768, 256, 256, 192], SHEET: Rect = [768, 448, 256, 192];
const AD = (i: number): Rect => [i * 341, 656, 340, 256];
const DIAL: Rect = [768, 0, 256, 256];

function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS;
  const g = c.getContext('2d')!;
  g.fillStyle = '#05060a';
  g.fillRect(0, 0, ATLAS, ATLAS);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const drop = (x: number, y: number, r: number) => {
    g.beginPath();
    g.moveTo(x, y - r * 1.7);
    g.bezierCurveTo(x + r * 0.5, y - r * 0.8, x + r, y - r * 0.3, x + r, y + r * 0.2);
    g.arc(x, y + r * 0.2, r, 0, Math.PI);
    g.bezierCurveTo(x - r, y - r * 0.3, x - r * 0.5, y - r * 0.8, x, y - r * 1.7);
    g.fill();
  };
  WORDS.forEach(([text, color], i) => {
    const [x, y, w, h] = wordAt(i);
    g.strokeStyle = g.fillStyle = g.shadowColor = color;
    g.shadowBlur = 16;
    g.lineWidth = 5;
    g.strokeRect(x + 10, y + 10, w - 20, h - 20);
    const step = Math.min(118, (h - 60) / text.length);
    g.font = `800 ${Math.round(step * 0.92)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    [...text].forEach((l, k) => g.fillText(l, x + w / 2, y + h / 2 + (k - (text.length - 1) / 2) * step, w - 36));
  });
  const ad = (i: number, a: string, b: string, draw: (x: number, y: number) => void) => {
    const [x, y, w, h] = AD(i);
    const f = g.createLinearGradient(x, y, x, y + h);
    f.addColorStop(0, a);
    f.addColorStop(1, b);
    g.shadowBlur = 0;
    g.fillStyle = f;
    g.fillRect(x, y, w, h);
    draw(x, y);
  };
  ad(0, '#0a2c6a', '#0a7aa0', (x, y) => {
    g.fillStyle = '#d8f4ff';
    drop(x + 82, y + 138, 44);
    g.font = '800 74px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('KESSEL', x + 226, y + 132, 200);
  });
  ad(1, '#3a0f2a', '#d8562a', (x, y) => {
    g.fillStyle = '#ffd08a';
    g.beginPath();
    g.arc(x + 170, y + 120, 62, 0, 7);
    g.fill();
    g.strokeStyle = '#ffe8c8';
    g.lineWidth = 9;
    g.beginPath();
    g.ellipse(x + 170, y + 120, 128, 26, -0.3, 0, 7);
    g.stroke();
    g.fillStyle = '#fff2e0';
    g.font = '800 50px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('HÈLIX', x + 170, y + 222);
  });
  ad(2, '#0a5a5a', '#5ae0d0', (x, y) => {
    g.strokeStyle = '#eafffb';
    g.lineWidth = 10;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      for (let q = 0; q <= 300; q += 10) g.lineTo(x + 20 + q, y + 150 + k * 26 + Math.sin(q / 24 + k) * 9);
      g.stroke();
    }
    g.fillStyle = '#eafffb';
    g.font = '800 84px "Barlow Condensed", "Arial Narrow", sans-serif';
    g.fillText('SPA', x + 170, y + 78);
  });
  g.fillStyle = '#5a1410';
  g.fillRect(...SHUT);
  g.fillStyle = '#f0d8d0';
  drop(896, 362, 42);
  g.strokeStyle = '#ff5a4a';
  g.lineWidth = 16;
  g.beginPath();
  g.arc(896, 352, 78, 0, 7);
  g.moveTo(841, 297);
  g.lineTo(951, 407);
  g.stroke();
  g.fillStyle = '#8f8778';
  g.fillRect(...SHEET);
  g.fillStyle = '#1d4a78';
  drop(896, 540, 40);
  g.strokeStyle = '#1d4a78';
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(896, 590);
  g.lineTo(896, 632);
  g.moveTo(874, 612);
  g.lineTo(896, 634);
  g.lineTo(918, 612);
  g.stroke();
  // El comptador: ple fins dalt.
  const cx = DIAL[0] + 128, cy = DIAL[1] + 128;
  g.fillStyle = '#e8f4f0';
  g.beginPath();
  g.arc(cx, cy, 118, 0, 7);
  g.fill();
  g.lineWidth = 16;
  for (const [a, b, s] of [[2.4, 4, '#c8483a'], [4, 5.4, '#d8a24a'], [5.4, 7, '#2f9a8a']] as const) {
    g.strokeStyle = s;
    g.beginPath();
    g.arc(cx, cy, 92, a, b);
    g.stroke();
  }
  g.strokeStyle = '#1a1c22';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(6.7) * 82, cy + Math.sin(6.7) * 82);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Els rètols (de cantó, que es llegeixen venint per l'avinguda), les pantalles de les torres i el comptador. */
export function signs(list: Sign[], towers: Tower[], pool: THREE.Vector3, sheets: Sign[], valve: THREE.Vector3): { mesh: THREE.Mesh; backs: Mesher } {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const backs = new Mesher();
  const quad = (at: THREE.Vector3, w: number, h: number, [x, y, rw, rh]: Rect, ry: number, rx = 0) => {
    const o = pos.length / 3;
    M.compose(at, Q.setFromEuler(EU.set(rx, ry, 0, 'YXZ')), ONE);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
      const p = new THREE.Vector3((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(M);
      pos.push(p.x, p.y, p.z);
      uv.push((x + a * rw) / ATLAS, 1 - (y + (1 - b) * rh) / ATLAS);
    }
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  list.forEach((s, i) => {
    const out = -Math.sign(s.x), r = wordAt(i % WORDS.length);
    backs.box(s.x + out * 6, s.y, s.z, 11, 55, 1.6, DARK);
    for (const e of [-22, 22]) backs.box(s.x - out * 1, s.y + e, s.z, 8, 1, 1, STONE, 0, 0.5);
    for (const e of [-1, 1]) quad(new THREE.Vector3(s.x + out * 6, s.y, s.z + e * 0.95), 10.6, 53, r, e > 0 ? 0 : Math.PI);
  });
  // Les pantalles, a les torres que donen a l'avinguda.
  towers.filter((t) => Math.abs(t.x) < 150 && t.y1 - t.y0 > 100 && t.y0 < 90 && t.d > 74).filter((_, i) => i % 3 === 1).forEach((t, i) => {
    const s = Math.sign(t.x), x = t.x - s * (t.w / 2 + 1.4), y = t.y0 + 68;
    backs.box(x, y, t.z, 2, 32, 42, DARK);
    quad(new THREE.Vector3(x - s * 1.15, y, t.z), 40, 30, AD(i % 3), -s * Math.PI / 2);
  });
  // Els llençols pintats dels carrers de sota, i el segell de la clau de pas.
  for (const s of sheets) for (const e of [-1, 1]) quad(new THREE.Vector3(s.x, s.y, s.z + e * 0.06), 12, 9, SHEET, e > 0 ? 0 : Math.PI);
  backs.box(valve.x + 16, valve.y + 17, valve.z + 10.8, 13, 10, 0.6, DARK);
  quad(new THREE.Vector3(valve.x + 16, valve.y + 17, valve.z + 10.3), 12, 9, SHUT, Math.PI);
  // (el comptador, inclinat cap amunt, de cara a la nau que s'atura sobre la bassa)
  quad(new THREE.Vector3(pool.x + 24, pool.y + 11.4, pool.z + 50), 9, 9, DIAL, Math.PI, -0.7);
  backs.box(pool.x + 24, pool.y + 9.2, pool.z + 53, 3, 3, 3, DARK);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const mat = new THREE.MeshBasicMaterial({ map: atlas(), alphaTest: 0 });
  mat.color.setScalar(1.5);
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.live = true;
  return { mesh, backs };
}

/** El trànsit de l'avinguda: vehicles petits que van i venen per sota dels ponts, moguts pel shader. No s'hi xoca. */
export function traffic(count = 72): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(2.6, 1.5, 6.5);
  const lane = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1, row = (i >> 1) % 3;
    lane.set([side * (29 + (row % 2) * 7), 46 + row * 8, side * (26 + row * 9), ((i * 0.618) % 1) * 1900], i * 4);
  }
  geo.setAttribute('aLane', new THREE.InstancedBufferAttribute(lane, 4));
  const mat = new THREE.MeshBasicMaterial();
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aLane;\nuniform float uTime;\nvarying vec3 vCar;')
      .replace('#include <begin_vertex>', `float cz = mod(aLane.w + uTime * aLane.z, 1900.0) - 950.0;
vec3 transformed = position * smoothstep(0.0, 90.0, 950.0 - abs(cz)) + vec3(aLane.xy, cz);
float ahead = normal.z * sign(aLane.z);
vCar = ahead > 0.5 ? vec3(2.2, 2.0, 1.6) : ahead < -0.5 ? vec3(2.2, 0.12, 0.06) : normal.y > 0.5 ? vec3(0.1, 0.1, 0.13) : normal.y < -0.5 ? vec3(0.15, 0.5, 0.45) : vec3(0.05, 0.05, 0.07);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCar;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCar;');
  };
  mat.customProgramCacheKey = () => 'ciutat-transit';
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, M.identity());
  mesh.frustumCulled = false;
  mesh.userData.live = true;
  return mesh;
}

/** Fins a quina distància es dibuixa el detall de prop. */
export const nearRange = () => (quality.level === 'low' ? NEAR * 0.45 : NEAR);
