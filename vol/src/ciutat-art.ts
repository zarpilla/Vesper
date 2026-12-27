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
export type Sign = { x: number; y: number; z: number };

/** Fins on arriba l'aigua (metres sota la planxa), com brillen les basses, i el temps. Els mou `cityStep`. */
export const uDepth = { value: 0 }, uPool = { value: 1 }, uTime = { value: 0 };

const NEAR = 2300;
const unit = new THREE.BoxGeometry(1, 1, 1);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

/**
 * Va posant peces en una sola malla. `lit`: quantes finestres enceses (0 a 1); -1, un neó; -2, aigua; -3, verd o tela, que
 * es veu una mica encara que no hi toqui cap llum.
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
if (vInfo.x < -2.5) totalEmissiveRadiance += vColor.rgb * 0.2;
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

/** On és cada dibuix dins de la textura dels rètols (en píxels, de 1024). */
const ATLAS = 1024;
const WORDS: [string, string][] = [['KESSEL', '#5a8aff'], ['HÈLIX', '#ff9a3a'], ['HOTEL', '#ff3d6a'], ['AQUA', '#35d6c0'], ['CLUB', '#c86aff'], ['SPA', '#7ef0d0']];
type Rect = [number, number, number, number];
const wordAt = (i: number): Rect => [i * 128, 0, 128, 640];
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
export function signs(list: Sign[], towers: Tower[], pool: THREE.Vector3): { mesh: THREE.Mesh; backs: Mesher } {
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
