/**
 * El postprocés del vol (prova, només amb la qualitat alta: `post` a quality.ts). Tres coses, totes suaus:
 *  - resplendor (bloom): el que brilla de debò (motors, llums, el Sol, raigs) escampa una mica de llum al voltant;
 *  - oclusió ambiental (AO): els racons i les juntes de prop es veuen una mica més foscos;
 *  - color: un pèl més de contrast, les vores una mica fosques, i soroll d'un nivell perquè els degradats no facin ratlles.
 *
 * L'escena es pinta en una textura i no a la pantalla, però **amb els mateixos colors**: el joc barreja els halos i les
 * atmosferes en sRGB (com fa la pantalla), i l'EffectComposer de Three.js ho faria en lineal i canviaria l'aspecte de
 * tot. Per això la textura va marcada com les de realitat virtual (`isXRRenderTarget`), que és com Three.js sap que
 * també hi ha d'escriure en sRGB. És de 16 bits amb coma: el que passa de blanc no es retalla, i la resplendor surt
 * només d'allà on hi ha llum de més.
 *
 * Per comparar: la tecla O (o F9) passa d'amb a meitat i meitat (esquerra sense, dreta amb) i a sense, i un rètol ho diu.
 * A l'adreça, `?post=1` l'encén amb qualsevol qualitat, `?post=meitat` comença partit i `?post=0` l'apaga (`?post=ao` i
 * `?post=bloom` deixen només un dels dos).
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** El que sap pintar una escena: el renderer, o el postprocés que hi ha al davant. */
export interface Painter {
  render(scene: THREE.Scene, camera: THREE.Camera): void;
}

const PARAM = new URLSearchParams(location.search).get('post');

export const POST = {
  /** Resplendor: quanta, i a partir de quina llum (lineal; 1 és el blanc de la pantalla). */
  bloom: PARAM === 'ao' ? 0 : 0.27,
  threshold: 0.9,
  /** El sostre de la resplendor: com més alt, menys s'acumula a les superfícies grans (arriba com a molt a 1 / bloomCap). */
  bloomCap: 5,
  /** Oclusió: com de foscos són els racons (0 a 1), i fins a quina distància (en unitats del món). */
  ao: PARAM === 'bloom' ? 0 : 1,
  aoFar: 600,
  /** Color. */
  contrast: 0.12,
  vignette: 0.16,
};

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
  /** Encès o apagat a mà (la tecla O o `?post=0`), per comparar. */
  manual = PARAM !== '0';
  /** Mitja pantalla sense i mitja amb. */
  split = PARAM === 'meitat';
  /** Les intensitats (per tocar-les des de la consola: `__vesper.post.settings`). */
  readonly settings = POST;
  private readonly forced = PARAM !== null && PARAM !== '0';
  private sign: HTMLElement | null = null;

  private readonly scene: THREE.WebGLRenderTarget;
  private readonly ao = target(THREE.UnsignedByteType);
  private readonly aoSoft = target(THREE.UnsignedByteType);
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
      return vec3(n.x * projInv[0][0] * -z, n.y * projInv[1][1] * -z, z);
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

  private readonly final = pass(
    `uniform sampler2D tex; uniform sampler2D ao; uniform sampler2D glow; uniform float uAo; uniform float uGlow; uniform float uGlowCap; uniform float uContrast; uniform float uVignette; uniform float uSplit; varying vec2 vUv; ${LIN}
    void main() {
      vec3 s = clamp(texture2D(tex, vUv).rgb, 0.0, 1.0);
      // (el que brilla no s'enfosqueix: la llum no té racons)
      float lit = smoothstep(0.75, 1.0, max(s.r, max(s.g, s.b)));
      vec3 c = toLin(s) * mix(1.0, texture2D(ao, vUv).r, uAo * (1.0 - lit));
      // La resplendor té un sostre (a les superfícies grans, com les finestres d'un moll, s'acumularia fins a esborrar-ne
      // els marcs), i on ja hi ha llum no se n'hi suma: el que és clar es queda com era.
      vec3 g = texture2D(glow, vUv).rgb * uGlow;
      g /= 1.0 + uGlowCap * max(g.r, max(g.g, g.b));
      c += g * (1.0 - min(c, 1.0));
      // (els llums no s'enfosqueixen: si no, els de les vores quedarien grisos)
      vec2 q = vUv - 0.5;
      c *= 1.0 - 2.0 * uVignette * (1.0 - lit) * smoothstep(0.15, 0.6, dot(q, q) * 1.4);
      c = clamp(toSrgb(c), 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      if (vUv.x < uSplit) c = min(s, 1.0);
      if (uSplit > 0.0 && abs(vUv.x - uSplit) < 0.0008) c = vec3(1.0);
      gl_FragColor = vec4(c, 1.0);
    }`,
    {
      uSplit: { value: 0 }, tex: { value: null }, ao: { value: null }, glow: { value: null },
      uAo: { value: 0 }, uGlow: { value: 0 }, uGlowCap: { value: 0 }, uContrast: { value: 0 }, uVignette: { value: 0 },
    },
  );

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, colorSpace: THREE.SRGBColorSpace });
    this.scene.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    // (els mateixos colors que a la pantalla: vegeu a dalt)
    (this.scene as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
    for (let i = 0; i < LEVELS; i++) this.chain.push(target(THREE.HalfFloatType));
    addEventListener('keydown', (e) => {
      if ((e.code !== 'F9' && e.code !== 'KeyO') || e.repeat || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      if (!this.manual) this.manual = true;
      else if (!this.split) this.split = true;
      else this.manual = this.split = false;
      this.paintSign();
    });
    if (PARAM !== null) this.paintSign();
  }

  get active(): boolean {
    return (this.enabled || this.forced) && this.manual;
  }

  /** El rètol de la prova (només si es compara): què s'està veient. */
  private paintSign() {
    if (!this.sign) {
      this.sign = document.createElement('div');
      this.sign.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9999;pointer-events:none;padding:6px 14px;border-radius:6px;background:#000c;color:#fff;font:600 15px sans-serif';
      document.body.append(this.sign);
    }
    this.sign.textContent = !this.manual ? 'Postprocés: SENSE  ·  O: canvia'
      : !this.active ? 'Postprocés: no actiu (cal la qualitat Alta, o ?post=1)'
        : this.split ? '◀ SENSE   |   AMB ▶  ·  O: canvia' : 'Postprocés: AMB  ·  O: canvia';
  }

  render(scene: THREE.Scene, camera: THREE.Camera, over?: (r: THREE.WebGLRenderer) => void) {
    const r = this.renderer;
    if (!this.active) {
      r.render(scene, camera);
      over?.(r);
      return;
    }
    this.resize();
    const cam = camera as THREE.PerspectiveCamera;
    r.setRenderTarget(this.scene);
    r.render(scene, camera);
    // (la cabina es pinta a sobre, amb la profunditat neta: els racons que es veuen després són els seus)
    over?.(r);
    const auto = r.autoClear;
    r.autoClear = false;
    if (POST.ao > 0) this.paintAo(cam, over ? CABIN_NEAR : cam.near);
    if (POST.bloom > 0) this.paintBloom();
    const u = this.final.uniforms;
    u.tex!.value = this.scene.texture;
    u.ao!.value = this.aoSoft.texture;
    u.glow!.value = this.chain[0]!.texture;
    u.uSplit!.value = this.split ? 0.5 : 0;
    u.uAo!.value = POST.ao;
    u.uGlow!.value = POST.bloom;
    u.uGlowCap!.value = POST.bloomCap;
    u.uContrast!.value = POST.contrast;
    u.uVignette!.value = POST.vignette;
    this.draw(this.final, null);
    r.autoClear = auto;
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

  private resize() {
    const s = this.renderer.getDrawingBufferSize(this.size);
    if (s.equals(this.was)) return;
    this.was.copy(s);
    this.scene.setSize(s.x, s.y);
    const half = (n: number, k: number) => Math.max(1, Math.round(n / k));
    this.ao.setSize(half(s.x, 2), half(s.y, 2));
    this.aoSoft.setSize(half(s.x, 2), half(s.y, 2));
    this.chain.forEach((t, i) => t.setSize(half(s.x, 2 << i), half(s.y, 2 << i)));
  }
}

/** La càmera de la cabina és de molt a prop (vegeu Cabin.render). */
const CABIN_NEAR = 0.03;
