/**
 * El postprocés del vol i de la nau de l'hangar (només amb la qualitat alta: `post` a quality.ts). Tres coses, suaus:
 *  - resplendor (bloom): el que brilla de debò (motors, llums, el Sol, raigs) escampa una mica de llum al voltant;
 *  - oclusió ambiental (AO): els racons i les juntes de prop es veuen una mica més foscos;
 *  - color: un pèl més de contrast, les vores una mica fosques, i soroll d'un nivell perquè els degradats no facin ratlles;
 *  - raigs de sol: quan el Sol queda mig tapat (una lluna, una estació, el marc de la cabina), en surten raigs;
 *  - destell de la lent: mirant el Sol, una ratlla i uns cercles de colors, i el brut de la lent s'il·lumina (també amb
 *    la resplendor dels motors i les explosions);
 *  - calor: l'aire tremola darrere els motors, i les explosions fan una ona que deforma la imatge un moment;
 *  - correcció de color: cada lloc té el seu to (Aqua més blava, Ferrum rovellada, la tempesta terrosa...), i en
 *    canviar de lloc es passa d'un a l'altre a poc a poc. El joc diu on s'és (`mood`); els tons són a GRADES.
 *
 * L'escena es pinta en una textura i no a la pantalla, però **amb els mateixos colors**: el joc barreja els halos i les
 * atmosferes en sRGB (com fa la pantalla), i l'EffectComposer de Three.js ho faria en lineal i canviaria l'aspecte de
 * tot. Per això la textura va marcada com les de realitat virtual (`isXRRenderTarget`), que és com Three.js sap que
 * també hi ha d'escriure en sRGB. És de 16 bits amb coma: el que passa de blanc no es retalla, i la resplendor surt
 * només d'allà on hi ha llum de més.
 *
 * Per provar, a l'adreça: `?post=1` l'encén amb qualsevol qualitat i `?post=0` l'apaga. Amb noms separats per comes, només
 * aquests: `ao`, `bloom`, `raigs`, `destell`, `calor` i `color` (per exemple, `?post=ao,bloom` és com era abans dels tres últims).
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { farCull } from './retall';

/** El que sap pintar una escena: el renderer, o el postprocés que hi ha al davant. */
export interface Painter {
  render(scene: THREE.Scene, camera: THREE.Camera): void;
}

const PARAM = new URLSearchParams(location.search).get('post');
const ONLY = PARAM && PARAM !== '1' && PARAM !== '0' ? PARAM.split(',') : null;
const on = (k: string) => !ONLY || ONLY.includes(k);

export const POST = {
  /** Resplendor: quanta, i a partir de quina llum (lineal; 1 és el blanc de la pantalla). */
  bloom: on('bloom') ? 0.27 : 0,
  threshold: 0.9,
  /** El sostre de la resplendor: com més alt, menys s'acumula a les superfícies grans (arriba com a molt a 1 / bloomCap). */
  bloomCap: 5,
  /** Oclusió: com de foscos són els racons (0 a 1), i fins a quina distància (en unitats del món). */
  ao: on('ao') ? 1 : 0,
  aoFar: 600,
  /** Color. */
  contrast: 0.12,
  vignette: 0.16,
  /** Raigs de sol: quanta llum hi ha als raigs. */
  rays: on('raigs') ? 0.16 : 0,
  /** Destell de la lent (la ratlla i els cercles del Sol), i el brut de la lent. */
  flare: on('destell') ? 1 : 0,
  dirt: on('destell') ? 0.3 : 0,
  /** Calor: com es deforma la imatge darrere els motors i amb les explosions. */
  heat: on('calor') ? 1 : 0,
  /** Correcció de color: quant se n'aplica (1, tal com és a GRADES). */
  grade: on('color') ? 1 : 0,
};

/**
 * El to d'un lloc (en sRGB, el color de la pantalla): `gain` multiplica (el balanç de blancs), `shadows` i `high` se
 * sumen a les ombres i als llums (els tons partits), i `sat` és la saturació (1, la de sempre).
 */
export interface Grade {
  gain: [number, number, number];
  shadows: [number, number, number];
  high: [number, number, number];
  sat: number;
}

const NEUTRAL: Grade = { gain: [1, 1, 1], shadows: [0, 0, 0], high: [0, 0, 0], sat: 1 };

/** Els tons de cada lloc: els planetes (a prop i a la superfície), la tempesta, la boira de les rutes i el cementiri. */
export const GRADES: Record<string, Grade> = {
  ferrum: { gain: [1.07, 0.97, 0.86], shadows: [0.035, 0.01, -0.01], high: [0.03, 0.01, -0.02], sat: 0.9 },
  aqua: { gain: [0.92, 1.0, 1.07], shadows: [-0.01, 0.018, 0.04], high: [0, 0.02, 0.03], sat: 1.06 },
  helix: { gain: [1.05, 0.95, 0.95], shadows: [0.03, -0.005, 0.02], high: [0.03, 0, -0.01], sat: 1.05 },
  terra2: { gain: [1.06, 1.01, 0.87], shadows: [0.025, 0.014, -0.01], high: [0.04, 0.025, -0.02], sat: 0.94 },
  tebia: { gain: [0.98, 0.96, 1.05], shadows: [0.018, 0, 0.038], high: [0.01, 0, 0.02], sat: 0.95 },
  gris: { gain: [0.98, 0.99, 1.0], shadows: [0, 0.006, 0.012], high: [0, 0, 0], sat: 0.7 },
  storm: { gain: [1.05, 0.95, 0.86], shadows: [0.035, 0.018, 0], high: [0.02, 0.01, -0.02], sat: 0.72 },
  fog: { gain: [0.96, 0.99, 1.03], shadows: [0.012, 0.018, 0.028], high: [0, 0, 0], sat: 0.8 },
  graveyard: { gain: [0.92, 0.98, 0.97], shadows: [-0.005, 0.016, 0.016], high: [0, 0.01, 0.01], sat: 0.62 },
};

/** Quant tarda a canviar el to en canviar de lloc (s, més o menys). */
const GRADE_TIME = 0.9;

/** Un motor: d'on surt el raig de gas calent, cap on va, i com n'és d'ample i de llarg (en unitats del món). */
export interface Heat {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  width: number;
  len: number;
}

const SHOCKS = 6;
const HEATS = 8;
/** Quant dura l'ona d'una explosió (s). */
const SHOCK_LIFE = 0.75;

/**
 * El que passa de blanc es desa comprimit (d'1 a 1 + OVER), i la resplendor el torna a estirar. Si es desés tal com és,
 * a les vores dels llums l'antialiàsing en faria la mitjana amb valors molt més grans que 1: el píxel de la vora
 * quedaria blanc de cop, i els marcs i les ratlles de llum saltarien en moure's. A la pantalla no canvia res (allà es
 * retalla a 1). Si es comprimís més, una mica de boira al davant (que es barreja després) canviaria el to de la resplendor
 * i la faria parpellejar. Es posa a la funció que passa a sRGB, la de tots els materials de Three.js.
 */
const OVER = 0.3;
{
  const chunk = THREE.ShaderChunk.colorspace_pars_fragment;
  const patched = chunk.replace(/vec4 sRGBTransferOETF\([^)]*\)\s*\{\s*return ([\s\S]*?);\s*\}/, (_, value: string) =>
    `vec4 sRGBTransferOETF( in vec4 value ) {
      vec4 enc = ${value};
      vec3 over = max( enc.rgb - 1.0, 0.0 );
      over /= max( 1.0, max( over.r, max( over.g, over.b ) ) ); // (de tots tres alhora: el to no canvia)
      enc.rgb = min( enc.rgb, 1.0 ) + ${OVER.toFixed(3)} * over;
      return enc;
    }`);
  if (patched === chunk) console.warn('postproces: la funció sRGBTransferOETF de Three.js ha canviat');
  THREE.ShaderChunk.colorspace_pars_fragment = patched;
}

const LEVELS = 5;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LIN = `
  vec3 toLin(vec3 c) { return mix(c / 12.92, pow((max(c, 0.0) + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
  vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

const target = (type: THREE.TextureDataType, format: THREE.PixelFormat = THREE.RGBAFormat) =>
  new THREE.WebGLRenderTarget(1, 1, { type, format, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });

export class PostProces implements Painter {
  /** Encès des de la qualitat gràfica. */
  enabled = false;

  private readonly scene: THREE.WebGLRenderTarget;
  private readonly ao = target(THREE.UnsignedByteType);
  private readonly aoSoft = target(THREE.UnsignedByteType);
  /** Els raigs, a un quart de la resolució: d'on surten, i dues passades cap al Sol. */
  private readonly sunMask = target(THREE.UnsignedByteType);
  private readonly raysA = target(THREE.UnsignedByteType);
  private readonly raysB = target(THREE.UnsignedByteType);

  /** El Sol, per als raigs i el destell: només amb aquesta escena (la de l'espai; a l'hangar i a la superfície no n'hi ha). */
  sun: { scene: THREE.Scene; dir: THREE.Vector3 } | null = null;
  /** Els motors d'aquest quadre (els posa el joc abans de pintar; després es buiden). */
  heat: Heat[] = [];
  /** On s'és, per al to: el pes de cada lloc de GRADES (de 0 a 1). El posa el joc; buit, el to de sempre. */
  mood: Record<string, number> = {};
  private gradeAt = 0;
  private readonly shocks: { pos: THREE.Vector3; size: number; t0: number }[] = [];
  private readonly sunUv = new THREE.Vector2();
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly chain: THREE.WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly size = new THREE.Vector2();
  private readonly was = new THREE.Vector2();

  /**
   * D'on surt la resplendor. Es mira un quadrat de 4 × 4 píxels: el color és el del més brillant, i la força, quina
   * part del quadrat cobreix el llum. (Píxel a píxel, els de la vora, mig llum mig paret, entrarien i sortirien de cop
   * del llindar, i l'halo de les ratlles fines parpellejaria en moure's.)
   */
  private readonly bright = pass(
    `uniform sampler2D tex; uniform vec2 px; uniform float threshold; varying vec2 vUv; ${LIN}
    void main() {
      vec3 best = vec3(0.0);
      float top = 0.0, sum = 0.0;
      for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
        vec3 s = max(texture2D(tex, vUv + (vec2(float(x), float(y)) - 1.5) * px).rgb, 0.0);
        s = min(s, 1.0 + 1.5 * ${OVER.toFixed(3)});
        float l = max(s.r, max(s.g, s.b));
        sum += l;
        if (l > top) { top = l; best = s; }
      }
      vec3 c = toLin(min(best, 1.0) + max(best - 1.0, 0.0) / ${OVER.toFixed(3)});
      float l = max(c.r, max(c.g, c.b));
      c *= smoothstep(threshold, threshold + 0.8, l) / (1.0 + l * 0.25);
      gl_FragColor = vec4(c * sum / (16.0 * max(top, 0.001)), 1.0);
    }`,
    { tex: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: POST.threshold } },
  );

  private readonly down = pass(
    `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tex, vUv).rgb * 4.0;
      c += texture2D(tex, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, -1.0)).rgb;
      c += texture2D(tex, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, 1.0)).rgb;
      gl_FragColor = vec4(c / 8.0, 1.0);
    }`,
    { tex: { value: null }, px: { value: new THREE.Vector2() } },
  );

  /** De petit a gran, sumant-se a sobre del que ja hi ha al nivell més gran. */
  private readonly up = pass(
    `uniform sampler2D tex; uniform vec2 px; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tex, vUv).rgb * 4.0;
      c += 2.0 * (texture2D(tex, vUv + px * vec2(-1.0, 0.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, 0.0)).rgb);
      c += 2.0 * (texture2D(tex, vUv + px * vec2(0.0, -1.0)).rgb + texture2D(tex, vUv + px * vec2(0.0, 1.0)).rgb);
      c += texture2D(tex, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, -1.0)).rgb;
      c += texture2D(tex, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, 1.0)).rgb;
      gl_FragColor = vec4(c / 16.0 * 0.75, 1.0);
    }`,
    { tex: { value: null }, px: { value: new THREE.Vector2() } },
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true },
  );

  /** L'oclusió, a mitja resolució, només amb la profunditat (la normal surt dels veïns més propers). */
  private readonly aoMat = pass(
    `uniform highp sampler2D depth; uniform vec2 px; uniform mat4 proj; uniform mat4 projInv; uniform float near; uniform float far; uniform float maxDist; varying vec2 vUv;
    float viewZ(float d) { return near * far / ((far - near) * d - far); }
    vec3 posAt(vec2 uv) {
      float z = viewZ(texture2D(depth, uv).x);
      vec2 n = uv * 2.0 - 1.0;
      // (amb el terme de les càmeres descentrades: la de l'hangar ho és)
      return vec3((n.x * projInv[0][0] + projInv[3][0]) * -z, (n.y * projInv[1][1] + projInv[3][1]) * -z, z);
    }
    void main() {
      vec3 p = posAt(vUv);
      float dist = -p.z;
      if (dist > maxDist) { gl_FragColor = vec4(1.0); return; }
      vec3 l = p - posAt(vUv - vec2(px.x, 0.0)), r = posAt(vUv + vec2(px.x, 0.0)) - p;
      vec3 b = p - posAt(vUv - vec2(0.0, px.y)), t = posAt(vUv + vec2(0.0, px.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      // El radi creix amb la distància (sempre ocupa més o menys el mateix a la pantalla), fins a un límit.
      float radius = min(dist * 0.06, 6.0);
      vec2 rUv = radius / dist * 0.5 * vec2(proj[0][0], proj[1][1]);
      float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
      float occ = 0.0;
      for (int i = 0; i < 14; i++) {
        float f = (float(i) + 0.5) / 14.0;
        float a = ang + float(i) * 2.3999632;
        vec3 v = posAt(vUv + vec2(cos(a), sin(a)) * sqrt(f) * rUv) - p;
        float d2 = dot(v, v);
        float fall = max(0.0, 1.0 - d2 / (radius * radius));
        occ += max(0.0, dot(v, n) / sqrt(d2 + 1e-6) - 0.12) * fall;
      }
      float ao = clamp(1.0 - occ / 14.0 * 2.6, 0.0, 1.0);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(maxDist * 0.4, maxDist, dist)));
    }`,
    {
      depth: { value: null }, px: { value: new THREE.Vector2() }, proj: { value: new THREE.Matrix4() }, projInv: { value: new THREE.Matrix4() },
      near: { value: 0.5 }, far: { value: 1 }, maxDist: { value: POST.aoFar },
    },
  );

  /** Treu el gra de l'oclusió sense passar d'un objecte a un altre (compara la profunditat). */
  private readonly aoBlur = pass(
    `uniform sampler2D tex; uniform highp sampler2D depth; uniform vec2 px; uniform float near; uniform float far; varying vec2 vUv;
    float viewZ(float d) { return near * far / ((far - near) * d - far); }
    void main() {
      float z = viewZ(texture2D(depth, vUv).x), sum = 0.0, w = 0.0;
      for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * px;
        float k = max(0.001, 1.0 - abs(viewZ(texture2D(depth, uv).x) - z) / (0.02 * -z));
        sum += texture2D(tex, uv).r * k; w += k;
      }
      gl_FragColor = vec4(sum / w);
    }`,
    { tex: { value: null }, depth: { value: null }, px: { value: new THREE.Vector2() }, near: { value: 0.5 }, far: { value: 1 } },
  );

  /**
   * D'on surten els raigs: el cel que es veu (on no hi ha res pintat, la profunditat és la del fons) a prop del Sol. Amb
   * `fall` a 0, només el cel: es fa servir per multiplicar-hi la cabina, que es pinta després amb una altra profunditat.
   */
  private readonly mask = pass(
    `uniform highp sampler2D depth; uniform vec2 sun; uniform float aspect; uniform float fall; varying vec2 vUv;
    void main() {
      float sky = step(0.9999999, texture2D(depth, vUv).x);
      vec2 d = (vUv - sun) * vec2(aspect, 1.0);
      float f = max(0.0, 1.0 - length(d) / 0.32);
      gl_FragColor = vec4(sky * mix(1.0, f * f * f, fall));
    }`,
    { depth: { value: null }, sun: { value: new THREE.Vector2() }, aspect: { value: 1 }, fall: { value: 1 } },
  );

  /** La cabina tapa el cel: es multiplica pel que ja hi ha. */
  private readonly maskMul = (() => {
    const m = this.mask.clone();
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, transparent: true });
    return m;
  })();

  /** Els raigs: cada píxel suma el cel que troba anant cap al Sol (si hi ha alguna cosa pel mig, en surt una ombra). */
  private readonly rayBlur = pass(
    `uniform sampler2D tex; uniform vec2 sun; uniform float len; varying vec2 vUv;
    void main() {
      vec2 dv = (sun - vUv) * len / 20.0;
      vec2 uv = vUv + dv * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float sum = 0.0, w = 1.0, tw = 0.0;
      for (int i = 0; i < 20; i++) {
        sum += texture2D(tex, uv).r * w;
        tw += w;
        w *= 0.92;
        uv += dv;
      }
      gl_FragColor = vec4(sum / tw);
    }`,
    { tex: { value: null }, sun: { value: new THREE.Vector2() }, len: { value: 1 } },
  );

  private readonly dirt = dirtTexture();
  /** Ja s'han fet un cop els passos del Sol (vegeu `render`). */
  private sunReady = false;

  private readonly final = pass(
    `uniform sampler2D tex; uniform sampler2D ao; uniform sampler2D glow; uniform float uAo; uniform float uGlow; uniform float uGlowCap; uniform float uContrast; uniform float uVignette; uniform float uOverlay; varying vec2 vUv; ${LIN}
    uniform highp sampler2D depth; uniform float near; uniform float far; uniform float uAspect; uniform float uTime;
    uniform vec4 uShock[${SHOCKS}]; uniform float uShockZ[${SHOCKS}];
    uniform vec4 uHeatA[${HEATS}]; uniform vec4 uHeatB[${HEATS}];
    uniform sampler2D rays; uniform sampler2D sunMask; uniform sampler2D dirt;
    uniform vec3 uGain; uniform vec3 uShadows; uniform vec3 uHigh; uniform float uSat;
    uniform vec2 uSun; uniform float uRays; uniform float uSunOn; uniform float uFlare; uniform float uDirt;

    float dist(float d) { return near * far / (far - (far - near) * d); }

    /** La calor: l'ona de les explosions i el gas dels motors desplacen el que hi ha al darrere (mai el que és al davant). */
    vec2 distort(vec2 uv) {
      vec2 asp = vec2(uAspect, 1.0);
      float here = dist(texture2D(depth, uv).x);
      vec2 off = vec2(0.0);
      for (int i = 0; i < ${SHOCKS}; i++) {
        vec4 s = uShock[i];
        if (s.w <= 0.0) continue;
        vec2 d = (uv - s.xy) * asp;
        float r = length(d);
        float x = (r - s.z) / (s.z * 0.28 + 0.002);
        off += d / max(r, 1e-4) * x * exp(-x * x) * s.w * s.z * 0.6 * step(uShockZ[i] * 0.9, here);
      }
      for (int i = 0; i < ${HEATS}; i++) {
        vec4 a = uHeatA[i], b = uHeatB[i];
        if (b.y <= 0.0) continue;
        vec2 pa = (uv - a.xy) * asp, ba = (a.zw - a.xy) * asp;
        float l2 = max(dot(ba, ba), 1e-8);
        float t = clamp(dot(pa, ba) / l2, 0.0, 1.0);
        float w = b.x * (1.0 + 1.6 * t);
        float k = smoothstep(w, 0.0, length(pa - ba * t)) * (1.0 - t) * step(b.z * 0.97, here);
        if (k <= 0.0) continue;
        vec2 ax = ba / sqrt(l2);
        float along = dot(pa, ax) / b.x, across = (pa.x * ax.y - pa.y * ax.x) / b.x;
        float n1 = sin(along * 2.6 - uTime * 24.0 + sin(across * 3.0 + uTime * 9.0) * 1.6);
        float n2 = sin(along * 3.7 - uTime * 31.0 + across * 2.2 + sin(along * 1.3 + uTime * 5.0));
        off += vec2(n1, n2) * k * b.y * b.x * 0.12;
      }
      off.x /= uAspect;
      return uv + off;
    }

    float ghost(vec2 uv, vec2 c, float r) { return smoothstep(r, r * 0.7, length((uv - c) * vec2(uAspect, 1.0))); }

    /** El destell del Sol: una ratlla horitzontal i uns cercles de colors en la línia que va del Sol al centre. */
    vec3 flare(vec2 uv, float vis) {
      vec2 d = (uv - uSun) * vec2(uAspect, 1.0);
      vec3 f = vec3(1.0, 0.82, 0.62) * exp(-abs(d.y) * 300.0) * exp(-abs(d.x) * 2.4) * 0.35;
      f += vec3(1.0, 0.85, 0.7) * exp(-abs(d.y) * 60.0) * exp(-abs(d.x) * 4.0) * 0.08;
      vec2 axis = (vec2(0.5) - uSun) * 2.0;
      f += vec3(1.0, 0.62, 0.3) * ghost(uv, uSun + axis * 0.32, 0.028) * 0.12;
      f += vec3(0.35, 0.6, 1.0) * ghost(uv, uSun + axis * 0.55, 0.075) * 0.05;
      f += vec3(0.55, 1.0, 0.55) * ghost(uv, uSun + axis * 0.8, 0.018) * 0.14;
      f += vec3(0.7, 0.45, 1.0) * (ghost(uv, uSun + axis * 1.12, 0.15) - ghost(uv, uSun + axis * 1.12, 0.12)) * 0.05;
      f += vec3(1.0, 0.45, 0.3) * ghost(uv, uSun + axis * 1.35, 0.045) * 0.09;
      f += vec3(0.5, 0.8, 1.0) * ghost(uv, uSun + axis * 1.6, 0.03) * 0.07;
      return f * vis;
    }

    void main() {
      vec2 uv = distort(vUv);
      vec4 t = clamp(texture2D(tex, uv), 0.0, 1.0);
      // (amb transparència, el color ja ve multiplicat per l'alfa: es desfà per treballar-hi i es torna a fer)
      float a = mix(1.0, t.a, uOverlay);
      vec3 s = min(t.rgb / max(a, 0.004), 1.0);
      // (el que brilla no s'enfosqueix: la llum no té racons)
      float lit = smoothstep(0.75, 1.0, max(s.r, max(s.g, s.b)));
      vec3 c = toLin(s) * mix(1.0, texture2D(ao, uv).r, uAo * (1.0 - lit));
      // La resplendor té un sostre (a les superfícies grans, com les finestres d'un moll, s'acumularia fins a esborrar-ne
      // els marcs), i on ja hi ha llum no se n'hi suma: el que és clar es queda com era.
      vec3 g = texture2D(glow, uv).rgb * uGlow;
      g /= 1.0 + uGlowCap * max(g.r, max(g.g, g.b));
      c += g * (1.0 - min(c, 1.0));
      // El Sol: els raigs, el destell (com més tapat, menys) i el brut de la lent, que s'il·lumina amb el Sol i amb la resplendor.
      if (uRays > 0.0) c += vec3(1.0, 0.86, 0.68) * texture2D(rays, vUv).r * uRays;
      float vis = 0.0;
      if (uSunOn > 0.0) {
        for (int i = 0; i < 5; i++) {
          float ang = float(i) * 1.2566;
          vis += texture2D(sunMask, uSun + (i == 0 ? vec2(0.0) : vec2(cos(ang), sin(ang) * uAspect) * 0.006)).r;
        }
        vis *= uSunOn / 5.0;
        c += flare(vUv, vis) * uFlare;
      }
      if (uDirt > 0.0) {
        float close = exp(-length((vUv - uSun) * vec2(uAspect, 1.0)) * 3.5);
        vec3 light = g * 1.6 + vec3(1.0, 0.88, 0.74) * vis * (0.03 + 0.7 * close);
        c += texture2D(dirt, vUv).r * light * uDirt;
      }
      // (els llums no s'enfosqueixen: si no, els de les vores quedarien grisos)
      vec2 q = vUv - 0.5;
      c *= 1.0 - 2.0 * uVignette * (1.0 - lit) * smoothstep(0.15, 0.6, dot(q, q) * 1.4);
      c = clamp(toSrgb(c), 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      // El to del lloc (vegeu GRADES).
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum), c, uSat) * uGain + uShadows * (1.0 - lum) * (1.0 - lum) + uHigh * lum * lum;
      c = clamp(c, 0.0, 1.0);
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      // On no hi ha res pintat, només la resplendor, barrejada amb la imatge de sota com una llum (mai la tapa).
      vec3 gs = toSrgb(g);
      gl_FragColor = vec4(c * a + gs * (1.0 - a), a + (1.0 - a) * max(gs.r, max(gs.g, gs.b)));
    }`,
    {
      uOverlay: { value: 0 }, tex: { value: null }, ao: { value: null }, glow: { value: null },
      uAo: { value: 0 }, uGlow: { value: 0 }, uGlowCap: { value: 0 }, uContrast: { value: 0 }, uVignette: { value: 0 },
      depth: { value: null }, near: { value: 0.5 }, far: { value: 1 }, uAspect: { value: 1 }, uTime: { value: 0 },
      uShock: { value: Array.from({ length: SHOCKS }, () => new THREE.Vector4()) }, uShockZ: { value: new Array<number>(SHOCKS).fill(0) },
      uHeatA: { value: Array.from({ length: HEATS }, () => new THREE.Vector4()) }, uHeatB: { value: Array.from({ length: HEATS }, () => new THREE.Vector4()) },
      rays: { value: null }, sunMask: { value: null }, dirt: { value: null },
      uGain: { value: new THREE.Vector3(1, 1, 1) }, uShadows: { value: new THREE.Vector3() }, uHigh: { value: new THREE.Vector3() }, uSat: { value: 1 },
      uSun: { value: new THREE.Vector2() }, uRays: { value: 0 }, uSunOn: { value: 0 }, uFlare: { value: 0 }, uDirt: { value: 0 },
    },
  );

  /**
   * `overlay`: el llenç és transparent i va a sobre d'una imatge (l'hangar). La resplendor s'hi vessa sense tapar-la, i
   * les vores no s'enfosqueixen (es veuria el requadre del llenç).
   */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly overlay = false) {
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.scene.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    // (els mateixos colors que a la pantalla: vegeu a dalt)
    (this.scene as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    for (let i = 0; i < LEVELS; i++) this.chain.push(target(THREE.HalfFloatType));
  }

  get active(): boolean {
    return PARAM === null ? this.enabled : PARAM !== '0';
  }

  /** Una explosió: fa una ona que deforma el que hi ha al darrere (`size`, com a Effects.explosion). */
  shock(pos: THREE.Vector3, size: number) {
    if (this.shocks.length >= SHOCKS) this.shocks.shift();
    this.shocks.push({ pos: pos.clone(), size, t0: performance.now() / 1000 });
  }

  render(scene: THREE.Scene, camera: THREE.Camera, over?: (r: THREE.WebGLRenderer) => void) {
    const r = this.renderer;
    // (el que queda tan lluny que faria menys d'un píxel no es dibuixa: vegeu retall.ts)
    if (!this.active) {
      this.heat.length = 0;
      farCull(camera, r.domElement.height, () => r.render(scene, camera));
      over?.(r);
      return;
    }
    this.resize();
    const cam = camera as THREE.PerspectiveCamera;
    r.setRenderTarget(this.scene);
    farCull(camera, this.scene.height, () => r.render(scene, camera));
    const auto = r.autoClear;
    r.autoClear = false;
    const sun = this.sunOnScreen(scene, cam);
    // (el primer cop, al menú, els passos del Sol es fan encara que no es vegi: si no, es compilarien en ple vol)
    if (!this.sunReady && !this.overlay) {
      this.sunReady = true;
      this.paintMask(this.mask);
      this.paintMask(this.maskMul);
      this.paintRays();
    }
    // (el cel abans de la cabina, que neteja la profunditat: amb la del món s'hi veuen les llunes i les estacions)
    if (sun) this.paintMask(this.mask);
    // (la cabina es pinta a sobre, amb la profunditat neta: els racons que es veuen després són els seus)
    if (over) {
      r.setRenderTarget(this.scene);
      over(r);
      if (sun) this.paintMask(this.maskMul);
    }
    r.autoClear = false;
    const near = over ? CABIN_NEAR : cam.near;
    if (POST.ao > 0) this.paintAo(cam, near);
    if (POST.bloom > 0) this.paintBloom();
    if (sun && sun.rays > 0) this.paintRays();
    const u = this.final.uniforms;
    u.tex!.value = this.scene.texture;
    u.ao!.value = this.aoSoft.texture;
    u.glow!.value = this.chain[0]!.texture;
    u.uAo!.value = POST.ao;
    u.uGlow!.value = POST.bloom;
    u.uGlowCap!.value = POST.bloomCap;
    u.uContrast!.value = POST.contrast;
    u.uVignette!.value = this.overlay ? 0 : POST.vignette;
    u.uOverlay!.value = this.overlay ? 1 : 0;
    u.depth!.value = this.scene.depthTexture;
    u.near!.value = near;
    u.far!.value = cam.far;
    u.uAspect!.value = cam.aspect;
    u.uTime!.value = performance.now() / 1000;
    u.rays!.value = this.raysB.texture;
    u.sunMask!.value = this.sunMask.texture;
    u.dirt!.value = this.dirt;
    (u.uSun!.value as THREE.Vector2).copy(this.sunUv);
    u.uRays!.value = sun ? sun.rays * POST.rays : 0;
    u.uSunOn!.value = sun ? sun.flare : 0;
    u.uFlare!.value = POST.flare;
    u.uDirt!.value = this.overlay ? 0 : POST.dirt;
    this.distortion(cam);
    this.gradeStep();
    this.draw(this.final, null);
    r.autoClear = auto;
  }

  /**
   * On és el Sol a la pantalla, i quant se'n veu: `rays`, com de cara (els raigs encara hi són amb el Sol una mica fora de
   * la pantalla) i `flare`, com de dins (el destell, només si s'hi veu). Res si no n'hi ha o queda al darrere.
   */
  private sunOnScreen(scene: THREE.Scene, cam: THREE.PerspectiveCamera): { rays: number; flare: number } | null {
    if (!this.sun || this.sun.scene !== scene || this.overlay || (!POST.rays && !POST.flare && !POST.dirt)) return null;
    const facing = -this.v.copy(this.sun.dir).transformDirection(cam.matrixWorldInverse).z;
    if (facing < 0.05) return null;
    const p = this.w.copy(cam.position).addScaledVector(this.sun.dir, 1000).project(cam);
    this.sunUv.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    const out = Math.max(Math.abs(p.x), Math.abs(p.y));
    const rays = THREE.MathUtils.smoothstep(facing, 0.05, 0.5) * (1 - THREE.MathUtils.smoothstep(out, 1.3, 2.6));
    const flare = 1 - THREE.MathUtils.smoothstep(out, 0.92, 1.08);
    return rays > 0 || flare > 0 ? { rays, flare } : null;
  }

  private paintMask(mat: THREE.ShaderMaterial) {
    const u = mat.uniforms;
    u.depth!.value = this.scene.depthTexture;
    (u.sun!.value as THREE.Vector2).copy(this.sunUv);
    u.aspect!.value = this.was.x / this.was.y;
    u.fall!.value = mat === this.mask ? 1 : 0;
    this.draw(mat, this.sunMask);
  }

  private paintRays() {
    const b = this.rayBlur.uniforms;
    (b.sun!.value as THREE.Vector2).copy(this.sunUv);
    b.tex!.value = this.sunMask.texture;
    b.len!.value = 0.85;
    this.draw(this.rayBlur, this.raysA);
    b.tex!.value = this.raysA.texture;
    b.len!.value = 0.2;
    this.draw(this.rayBlur, this.raysB);
  }

  /** El to: va cap al del lloc on s'és (la barreja dels pesos de `mood`) a poc a poc. */
  private gradeStep() {
    const u = this.final.uniforms;
    const t = performance.now() / 1000;
    const dt = Math.min(0.1, Math.max(0, t - this.gradeAt));
    // (el primer quadre, o després d'una estona sense pintar: directament al to)
    const k = this.gradeAt === 0 || t - this.gradeAt > 1 ? 1 : 1 - Math.exp(-dt / GRADE_TIME);
    this.gradeAt = t;
    const want = { gain: [...NEUTRAL.gain], shadows: [...NEUTRAL.shadows], high: [...NEUTRAL.high], sat: NEUTRAL.sat };
    if (!this.overlay && POST.grade > 0) {
      const total = Object.values(this.mood).reduce((a, w) => a + Math.max(0, w), 0);
      for (const [id, w0] of Object.entries(this.mood)) {
        const g = GRADES[id];
        if (!g || w0 <= 0) continue;
        const w = (w0 / Math.max(1, total)) * POST.grade;
        for (let i = 0; i < 3; i++) {
          want.gain[i]! += (g.gain[i]! - NEUTRAL.gain[i]!) * w;
          want.shadows[i]! += (g.shadows[i]! - NEUTRAL.shadows[i]!) * w;
          want.high[i]! += (g.high[i]! - NEUTRAL.high[i]!) * w;
        }
        want.sat += (g.sat - NEUTRAL.sat) * w;
      }
    }
    const go = (v: THREE.Vector3, to: number[]) => v.lerp(this.v.set(to[0]!, to[1]!, to[2]!), k);
    go(u.uGain!.value as THREE.Vector3, want.gain);
    go(u.uShadows!.value as THREE.Vector3, want.shadows);
    go(u.uHigh!.value as THREE.Vector3, want.high);
    u.uSat!.value += (want.sat - (u.uSat!.value as number)) * k;
  }

  /** Les ones de les explosions i el gas dels motors, a la pantalla (en coordenades de la imatge, de 0 a 1). */
  private distortion(cam: THREE.PerspectiveCamera) {
    const u = this.final.uniforms;
    const shocks = u.uShock!.value as THREE.Vector4[], shockZ = u.uShockZ!.value as number[];
    const heatA = u.uHeatA!.value as THREE.Vector4[], heatB = u.uHeatB!.value as THREE.Vector4[];
    for (const s of shocks) s.set(0, 0, 0, 0);
    for (const h of heatB) h.set(0, 0, 0, 0);
    const k = cam.projectionMatrix.elements[5]! * 0.5;
    const now = performance.now() / 1000;
    for (let i = this.shocks.length - 1; i >= 0; i--) if (now - this.shocks[i]!.t0 > SHOCK_LIFE) this.shocks.splice(i, 1);
    if (POST.heat > 0 && !this.overlay) {
      this.shocks.forEach((s, i) => {
        const a = (now - s.t0) / SHOCK_LIFE;
        const v = this.v.copy(s.pos).applyMatrix4(cam.matrixWorldInverse);
        if (v.z > -cam.near * 2) return;
        const d = -v.z;
        const p = v.applyMatrix4(cam.projectionMatrix);
        const radius = s.size * (0.5 + 3.5 * Math.sqrt(a));
        shocks[i]!.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.min(0.8, (radius / d) * k), POST.heat * (1 - a) ** 1.5);
        shockZ[i] = d;
      });
      // Els motors més propers que es veuen.
      const list: { h: Heat; d: number }[] = [];
      for (const h of this.heat) {
        const d = -this.v.copy(h.pos).applyMatrix4(cam.matrixWorldInverse).z;
        if (d > cam.near * 2 && (h.width / d) * k > 0.0012) list.push({ h, d });
      }
      list.sort((a, b) => a.d - b.d).slice(0, HEATS).forEach(({ h, d }, i) => {
        const a = this.v.copy(h.pos).applyMatrix4(cam.matrixWorldInverse);
        const b = this.w.copy(h.dir).transformDirection(cam.matrixWorldInverse).multiplyScalar(h.len).add(a);
        // (si el gas va cap a la càmera, s'escurça abans d'arribar-hi)
        const nz = -cam.near * 3;
        if (b.z > nz) b.lerpVectors(a, b, (a.z - nz) / (a.z - b.z));
        a.applyMatrix4(cam.projectionMatrix);
        b.applyMatrix4(cam.projectionMatrix);
        const ax = a.x * 0.5 + 0.5, ay = a.y * 0.5 + 0.5;
        let bx = b.x * 0.5 + 0.5, by = b.y * 0.5 + 0.5;
        // (a la pantalla, com a molt un quart de llarg)
        const len = Math.hypot((bx - ax) * cam.aspect, by - ay);
        if (len > 0.25) {
          bx = ax + ((bx - ax) * 0.25) / len;
          by = ay + ((by - ay) * 0.25) / len;
        }
        heatA[i]!.set(ax, ay, bx, by);
        heatB[i]!.set(Math.min(0.04, (h.width / d) * k), POST.heat, d, 0);
      });
    }
    this.heat.length = 0;
  }

  private paintAo(cam: THREE.PerspectiveCamera, near: number) {
    const a = this.aoMat.uniforms, b = this.aoBlur.uniforms;
    a.depth!.value = b.depth!.value = this.scene.depthTexture;
    a.near!.value = b.near!.value = near;
    a.far!.value = b.far!.value = cam.far;
    a.maxDist!.value = POST.aoFar;
    a.proj!.value = cam.projectionMatrix;
    a.projInv!.value = cam.projectionMatrixInverse;
    (a.px!.value as THREE.Vector2).set(1 / this.was.x, 1 / this.was.y);
    this.draw(this.aoMat, this.ao);
    b.tex!.value = this.ao.texture;
    (b.px!.value as THREE.Vector2).set(1 / this.ao.width, 1 / this.ao.height);
    this.draw(this.aoBlur, this.aoSoft);
  }

  private paintBloom() {
    const step = (mat: THREE.ShaderMaterial, from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget) => {
      mat.uniforms.tex!.value = from.texture;
      (mat.uniforms.px!.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      this.draw(mat, to);
    };
    this.bright.uniforms.threshold!.value = POST.threshold;
    step(this.bright, this.scene, this.chain[0]!);
    for (let i = 1; i < LEVELS; i++) step(this.down, this.chain[i - 1]!, this.chain[i]!);
    for (let i = LEVELS - 1; i > 0; i--) step(this.up, this.chain[i]!, this.chain[i - 1]!);
  }

  private draw(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  /** Allibera la memòria de la gràfica (uns centenars de MB en pantalles grosses); si torna a caldre, es refà sol. */
  free() {
    for (const t of [this.scene, this.ao, this.aoSoft, this.sunMask, this.raysA, this.raysB, ...this.chain]) t.dispose();
    this.was.set(0, 0);
  }

  private resize() {
    const s = this.renderer.getDrawingBufferSize(this.size);
    if (s.equals(this.was)) return;
    this.was.copy(s);
    this.scene.setSize(s.x, s.y);
    const half = (n: number, k: number) => Math.max(1, Math.round(n / k));
    this.ao.setSize(half(s.x, 2), half(s.y, 2));
    this.aoSoft.setSize(half(s.x, 2), half(s.y, 2));
    for (const t of [this.sunMask, this.raysA, this.raysB]) t.setSize(half(s.x, 4), half(s.y, 4));
    this.chain.forEach((t, i) => t.setSize(half(s.x, 2 << i), half(s.y, 2 << i)));
  }
}

/** La càmera de la cabina és de molt a prop (vegeu Cabin.render). */
const CABIN_NEAR = 0.03;

/**
 * El brut de la lent: taques rodones i esborrades, i puntets. Només es veu on hi arriba llum (el Sol, la resplendor).
 * Sempre el mateix (una llavor fixa).
 */
function dirtTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blob = (x: number, y: number, r: number, a: number) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.6})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 60; i++) blob(rnd() * c.width, rnd() * c.height, 20 + rnd() ** 2 * 140, 0.05 + rnd() * 0.12);
  // (unes quantes esborrades: com un dit que hi ha passat)
  for (let i = 0; i < 6; i++) {
    g.save();
    g.translate(rnd() * c.width, rnd() * c.height);
    g.rotate(rnd() * Math.PI);
    g.scale(4 + rnd() * 4, 1);
    blob(0, 0, 14 + rnd() * 18, 0.1);
    g.restore();
  }
  for (let i = 0; i < 320; i++) blob(rnd() * c.width, rnd() * c.height, 1 + rnd() ** 3 * 6, 0.25 + rnd() * 0.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
