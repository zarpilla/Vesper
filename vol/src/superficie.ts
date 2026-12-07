/**
 * La superfície d'un planeta (prototip: la Lluna Tèbia). No és el planeta sencer: és una regió feta a mà, d'uns
 * 8 × 8 km jugables, amb una escena pròpia. S'hi entra des de l'espai travessant l'atmosfera (la transició, a
 * main.ts) i se'n surt pujant per sobre de `SOSTRE`.
 *
 * Dos estats de la lluna, per provar-los (`?nuvols=0` a l'adreça, o `V` a dins):
 *  - amb núvols: el cel encara és espès, hi ha una capa de núvols que s'ha de travessar, plou una mica i el riu del
 *    canó porta aigua; la torre de la Kessel encara no xucla;
 *  - seca: la Draga ja hi ha passat. Cel prim i fosc (es veuen estrelles), sense núvols, el riu és una crosta de sal,
 *    pols a l'aire i la torre de la Kessel envia l'aire cap amunt.
 *
 * El vol: el mateix d'arcade de l'espai, amb gravetat. Amb velocitat, la nau sustenta; a poc a poc (menys de ~35)
 * entra en **suspensió**: es posa plana sola, i amunt/avall (el ratolí o les fletxes) puja i baixa, amb inèrcia.
 * S'aterra tocant a poc a poc (a la plataforma de la vila, o a terra si és planera); W per tornar-se a enlairar.
 */
import * as THREE from 'three';
import type { Frame } from './input';
import { planetTex } from './models';
import type { Ship } from './ships';

/** La mida del terreny (la part jugable és la del mig, `JUGABLE`). */
const MIDA = 12000;
const SEG = 480;
const JUGABLE = 3900;
/** Per sobre d'aquesta altura es torna a l'espai. */
export const SOSTRE = 2000;
const G = 3.4;
const NUVOL_BAIX = 900;
const NUVOL_ALT = 1250;
const AIGUA = 30;
const UP = new THREE.Vector3(0, 1, 0);

// ─── Soroll ─────────────────────────────────────────────────────────────────

function hash(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** -1..1 aprox. */
function fbm(x: number, y: number, oct = 5): number {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * (vnoise(x * f + i * 17.3, y * f - i * 9.1) * 2 - 1);
    a *= 0.5;
    f *= 2.03;
  }
  return s;
}
/** 0..1: crestes. */
function ridged(x: number, y: number, oct = 4): number {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    const r = 1 - Math.abs(vnoise(x * f + i * 31.7, y * f + i * 5.3) * 2 - 1);
    s += a * r * r;
    n += a;
    a *= 0.5;
    f *= 2.1;
  }
  return s / n;
}
const smooth = (a: number, b: number, v: number) => {
  const t = THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ─── La regió: la Vila Tèbia, el canó del riu i la serralada de la Kessel ──────

/** El riu (el canó): la x del centre a cada z. */
const riuX = (z: number) => 620 * Math.sin(z / 1300 + 0.4) + 240 * Math.sin(z / 470 + 1.3);
const VILA = new THREE.Vector3(1400, 230, 900);
const TORRE = new THREE.Vector3(-1300, 0, -2600);
const PAD_R = 16;

function alcadaBase(x: number, z: number): number {
  let h = 210 + 110 * fbm(x / 1600 + 3.1, z / 1600 - 1.7, 5) + 16 * fbm(x / 170, z / 170, 3);
  // Les muntanyes de les vores (amaguen el final del món).
  const e = Math.max(Math.abs(x), Math.abs(z));
  const m = smooth(3300, 5300, e);
  h += m * (260 + 700 * ridged(x / 1100, z / 1100, 4));
  // La serralada del nord, on la Kessel ha plantat la torre.
  h += 420 * smooth(-500, -2600, z) * ridged(x / 900 + 7, z / 900, 4) * (1 - m * 0.5);
  return h;
}

/** L'altura del terreny (la funció que fa la malla; per xocar es fa servir la malla mateixa, `Superficie.alcada`). */
function alcadaTerreny(x: number, z: number): number {
  let h = alcadaBase(x, z);
  // El canó del riu.
  const d = Math.abs(x - riuX(z)) + 40 * fbm(x / 300, z / 300, 2);
  const fons = 18 + 5 * fbm(x / 90, z / 90, 2);
  h = fons + (h - fons) * smooth(55, 250, d);
  // L'altiplà de la vila (pla).
  const dv = Math.hypot(x - VILA.x, z - VILA.z);
  h = VILA.y + (h - VILA.y) * smooth(230, 460, dv);
  // El turó de la torre (una mica aplanat).
  const dt = Math.hypot(x - TORRE.x, z - TORRE.z);
  const ht = alcadaBase(TORRE.x, TORRE.z);
  h = ht + (h - ht) * smooth(40, 140, dt);
  return h;
}

// ─── Textures fetes amb codi ──────────────────────────────────────────────────

function texturaDetall(): THREE.Texture {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const img = g.createImageData(n, n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      // (soroll que es repeteix: període de 8 i 32 cel·les)
      const f = (px: number, py: number, p: number) => {
        const xi = Math.floor(px), yi = Math.floor(py), xf = px - xi, yf = py - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const h = (a: number, b: number) => hash(((a % p) + p) % p, ((b % p) + p) % p);
        const A = h(xi, yi), B = h(xi + 1, yi), C = h(xi, yi + 1), D = h(xi + 1, yi + 1);
        return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v;
      };
      const v = 0.55 * f(x / 32, y / 32, 8) + 0.3 * f(x / 8, y / 8, 32) + 0.15 * hash(x, y);
      const b = Math.round(255 * (0.78 + 0.3 * v));
      const i = (y * n + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.min(255, b);
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(MIDA / 24, MIDA / 24);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function texturaNuvol(): THREE.Texture {
  const n = 128, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 3) * Math.PI * 2, r = hash(i, 7) * 30;
    const x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r * 0.6, rr = 22 + hash(i, 11) * 22;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ─── Els dos estats de la lluna ─────────────────────────────────────────────

interface Clima {
  zenit: string;
  horitzo: string;
  boira: [number, number];
  estrelles: number;
  sol: number;
}
const HUMIDA: Clima = { zenit: '#4e4a8a', horitzo: '#c8c0dc', boira: [500, 7500], estrelles: 0, sol: 2.6 };
const SECA: Clima = { zenit: '#120f26', horitzo: '#b39a9c', boira: [1200, 11000], estrelles: 0.7, sol: 3.4 };
const COLOR_NUVOL = new THREE.Color('#ebe6f2');

export interface PasSuperficie {
  avis: string | null;
  /** Un cop (0..1, per sacsejar la càmera). */
  xoc: number;
  aterra: boolean;
  surt: boolean;
}

export class Superficie {
  readonly scene = new THREE.Scene();
  nuvols: boolean;
  /** On cal aterrar (el centre de la plataforma). */
  readonly pad = new THREE.Vector3();
  private readonly alcades = new Float32Array((SEG + 1) * (SEG + 1));
  private readonly terreny: THREE.Mesh;
  private readonly cel: THREE.Mesh;
  private readonly celMat: THREE.ShaderMaterial;
  private readonly fixos = new THREE.Group();
  private readonly capaNuvols = new THREE.Group();
  private readonly aigua: THREE.Mesh;
  private readonly pluja: THREE.LineSegments;
  private readonly plujaPos: Float32Array;
  private readonly pols: THREE.Points;
  private readonly polsPos: Float32Array;
  private readonly estrelles: THREE.Points;
  private readonly raigTorre: THREE.Mesh;
  private readonly llumTorre: THREE.Mesh;
  private readonly raigPad: THREE.Mesh;
  private readonly ferrumMat: THREE.MeshStandardMaterial;
  private readonly sol: THREE.DirectionalLight;
  private readonly hemi: THREE.HemisphereLight;
  private readonly fog: THREE.Fog;
  private clima: Clima = HUMIDA;
  private vy = 0;
  private aterrada: { pos: THREE.Vector3; gas0: number | null; t: number; pad: boolean } | null = null;
  private t = 0;

  constructor(nuvols: boolean) {
    this.nuvols = nuvols;
    const s = this.scene;
    this.fog = new THREE.Fog('#c8c0dc', 500, 7500);
    s.fog = this.fog;
    const solDir = new THREE.Vector3(-0.62, 0.3, 0.72).normalize();
    this.sol = new THREE.DirectionalLight('#ffe2c8', 2.6);
    this.sol.position.copy(solDir).multiplyScalar(100);
    s.add(this.sol);
    this.hemi = new THREE.HemisphereLight('#a99fd0', '#3a3044', 0.9);
    s.add(this.hemi);

    // El cel: un degradat de l'horitzó al zenit, amb el sol (i el blanc de dins dels núvols).
    this.celMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenit: { value: new THREE.Color() },
        uHoritzo: { value: new THREE.Color() },
        uSol: { value: solDir },
        uBlanc: { value: 0 },
        uNuvol: { value: COLOR_NUVOL },
      },
      vertexShader: `varying vec3 vD; void main() { vD = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uZenit; uniform vec3 uHoritzo; uniform vec3 uSol; uniform float uBlanc; uniform vec3 uNuvol; varying vec3 vD;
        void main() { vec3 d = normalize(vD); float h = max(d.y, 0.0);
          vec3 c = mix(uHoritzo, uZenit, pow(h, 0.45));
          float s = max(dot(d, uSol), 0.0);
          c += vec3(1.0, 0.85, 0.7) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25);
          c = mix(c, uNuvol, uBlanc);
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.cel = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 16), this.celMat);
    this.cel.renderOrder = -2;
    s.add(this.cel);

    // Les estrelles (només es veuen amb el cel prim).
    const sp: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3(hash(i, 1) - 0.5, hash(i, 2) * 0.9 + 0.02, hash(i, 3) - 0.5).normalize().multiplyScalar(50000);
      sp.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.estrelles = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ece8f6', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false }));
    this.estrelles.renderOrder = -1;
    s.add(this.estrelles);

    // Ferrum, enorme al cel (la Lluna Tèbia en té la meitat del cel).
    const ferrumTex = planetTex('ferrum');
    this.ferrumMat = new THREE.MeshStandardMaterial({ map: ferrumTex ?? undefined, color: ferrumTex ? '#ffffff' : '#9a4a34', roughness: 1, fog: false, transparent: true });
    const ferrum = new THREE.Mesh(new THREE.SphereGeometry(12000, 96, 48), this.ferrumMat);
    // (alt i a la dreta de l'arribada, que no tapi la vila)
    ferrum.position.set(0.95, 0.62, 0.05).normalize().multiplyScalar(46000);
    ferrum.rotation.set(0.4, 2.1, 0.2);
    ferrum.renderOrder = -1;
    s.add(ferrum);
    this.fixos.add(this.cel, this.estrelles, ferrum);
    s.add(this.fixos);

    // El terreny.
    const geo = new THREE.PlaneGeometry(MIDA, MIDA, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const h = alcadaTerreny(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      this.alcades[i] = h;
    }
    geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
    this.terreny = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: texturaDetall(), roughness: 1, metalness: 0 }));
    s.add(this.terreny);
    // Més enllà del terreny, una plana dins la boira (perquè no s'acabi el món a l'horitzó).
    const vora = new THREE.Mesh(new THREE.RingGeometry(5800, 60000, 64, 1), new THREE.MeshStandardMaterial({ color: '#5d5470', roughness: 1 }));
    vora.rotation.x = -Math.PI / 2;
    vora.position.y = 300;
    s.add(vora);

    // L'aigua del riu (amb núvols).
    this.aigua = new THREE.Mesh(
      new THREE.PlaneGeometry(MIDA, MIDA),
      new THREE.MeshStandardMaterial({ color: '#3a5a72', roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.88 }),
    );
    this.aigua.rotation.x = -Math.PI / 2;
    this.aigua.position.y = AIGUA;
    s.add(this.aigua);

    // La capa de núvols: trossos (no un sostre sencer), perquè des de sota es vegi el cel entre mig.
    const nt = texturaNuvol();
    for (let i = 0; i < 340; i++) {
      const m = new THREE.SpriteMaterial({ map: nt, color: COLOR_NUVOL, transparent: true, opacity: 0.9, depthWrite: false });
      const sp = new THREE.Sprite(m);
      const x = (hash(i, 21) - 0.5) * 14000, z = (hash(i, 22) - 0.5) * 14000;
      // (més espessos al voltant d'on s'entra, perquè la travessa sigui de debò)
      sp.position.set(x, NUVOL_BAIX + hash(i, 23) * (NUVOL_ALT - NUVOL_BAIX), z);
      const sc = 500 + hash(i, 24) * 800;
      sp.scale.set(sc * 1.6, sc, 1);
      this.capaNuvols.add(sp);
    }
    s.add(this.capaNuvols);

    // La pluja: ratlles al voltant de la càmera.
    this.plujaPos = new Float32Array(1400 * 6);
    for (let i = 0; i < 1400; i++) {
      const x = (hash(i, 31) - 0.5) * 300, y = hash(i, 32) * 200, z = (hash(i, 33) - 0.5) * 300;
      this.plujaPos.set([x, y, z, x - 0.4, y - 3.5, z], i * 6);
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.plujaPos, 3));
    this.pluja = new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ color: '#c9d4ec', transparent: true, opacity: 0.35, depthWrite: false }));
    this.pluja.frustumCulled = false;
    s.add(this.pluja);

    // La pols (seca).
    this.polsPos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) this.polsPos.set([(hash(i, 41) - 0.5) * 400, (hash(i, 42) - 0.5) * 160, (hash(i, 43) - 0.5) * 400], i * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.polsPos, 3));
    this.pols = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#d8c2b8', size: 0.3, transparent: true, opacity: 0.55, depthWrite: false }));
    this.pols.frustumCulled = false;
    s.add(this.pols);

    // La vila: la plataforma, cúpules i cisternes.
    this.pad.set(VILA.x, VILA.y + 1.6, VILA.z);
    const metall = new THREE.MeshStandardMaterial({ color: '#4a4652', roughness: 0.6, metalness: 0.5 });
    const blanc = new THREE.MeshStandardMaterial({ color: '#cfc9d6', roughness: 0.8 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(PAD_R, PAD_R + 2, 1.6, 40), metall);
    pad.position.set(VILA.x, VILA.y + 0.8, VILA.z);
    s.add(pad);
    const cercle = new THREE.Mesh(new THREE.RingGeometry(PAD_R - 3, PAD_R - 2, 48), new THREE.MeshBasicMaterial({ color: '#7ef0d0' }));
    cercle.rotation.x = -Math.PI / 2;
    cercle.position.set(VILA.x, VILA.y + 1.65, VILA.z);
    s.add(cercle);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      l.position.set(VILA.x + Math.cos(a) * (PAD_R + 0.5), VILA.y + 1.8, VILA.z + Math.sin(a) * (PAD_R + 0.5));
      s.add(l);
    }
    const raigGeo = new THREE.CylinderGeometry(8.5, 8.5, 1, 20, 1, true);
    raigGeo.translate(0, 0.5, 0);
    this.raigPad = new THREE.Mesh(raigGeo, new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.raigPad.position.set(VILA.x, VILA.y + 1.6, VILA.z);
    this.raigPad.scale.y = 160;
    s.add(this.raigPad);
    for (let i = 0; i < 9; i++) {
      const a = 0.4 + (i / 9) * Math.PI * 1.7, r = 95 + hash(i, 51) * 90;
      const x = VILA.x + Math.cos(a) * r, z = VILA.z + Math.sin(a) * r;
      if (i % 3 === 2) {
        // Una cisterna (amb el nivell de l'aigua pintat: on és seca, buida).
        const c = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 26, 24), blanc);
        c.position.set(x, VILA.y + 13, z);
        s.add(c);
        const tapa = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), metall);
        tapa.position.set(x, VILA.y + 26, z);
        s.add(tapa);
      } else {
        const r2 = 14 + hash(i, 52) * 14;
        const d = new THREE.Mesh(new THREE.SphereGeometry(r2, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), blanc);
        d.position.set(x, VILA.y - 1, z);
        s.add(d);
        const fin = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffcf8a' }));
        fin.position.set(x + r2 * 0.7, VILA.y + r2 * 0.45, z);
        s.add(fin);
      }
    }

    // La torre de la Kessel, a la serralada: amb la lluna seca, envia l'aire cap amunt.
    const th = alcadaBase(TORRE.x, TORRE.z);
    TORRE.y = th;
    const vermell = new THREE.MeshStandardMaterial({ color: '#3a2a30', roughness: 0.7, metalness: 0.4 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pota = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4, 170, 8), vermell);
      pota.position.set(TORRE.x + Math.cos(a) * 14, th + 85, TORRE.z + Math.sin(a) * 14);
      pota.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08);
      s.add(pota);
    }
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(26, 12, 22, 16), vermell);
    cap.position.set(TORRE.x, th + 175, TORRE.z);
    s.add(cap);
    this.llumTorre = new THREE.Mesh(new THREE.TorusGeometry(26, 2.4, 8, 32), new THREE.MeshBasicMaterial({ color: '#e0564a' }));
    this.llumTorre.rotation.x = Math.PI / 2;
    this.llumTorre.position.set(TORRE.x, th + 187, TORRE.z);
    s.add(this.llumTorre);
    const tg = new THREE.CylinderGeometry(60, 20, 1, 16, 1, true);
    tg.translate(0, 0.5, 0);
    this.raigTorre = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: '#ff8a7d', transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.raigTorre.position.set(TORRE.x, th + 190, TORRE.z);
    this.raigTorre.scale.y = 6000;
    s.add(this.raigTorre);

    this.posaClima(nuvols);
  }

  /** Canvia d'estat (amb núvols o seca): cel, boira, colors del terreny, aigua, pluja, pols i la torre. */
  posaClima(nuvols: boolean) {
    this.nuvols = nuvols;
    const c = (this.clima = nuvols ? HUMIDA : SECA);
    (this.celMat.uniforms.uZenit!.value as THREE.Color).set(c.zenit);
    (this.celMat.uniforms.uHoritzo!.value as THREE.Color).set(c.horitzo);
    (this.estrelles.material as THREE.PointsMaterial).opacity = c.estrelles;
    this.estrelles.visible = c.estrelles > 0;
    this.sol.intensity = c.sol;
    this.hemi.color.set(nuvols ? '#b0a8d8' : '#9a8aa0');
    this.hemi.intensity = nuvols ? 1.0 : 0.6;
    this.capaNuvols.visible = nuvols;
    this.aigua.visible = nuvols;
    this.pluja.visible = nuvols;
    this.pols.visible = !nuvols;
    this.raigTorre.visible = !nuvols;
    (this.llumTorre.material as THREE.MeshBasicMaterial).color.set(nuvols ? '#5a2a2a' : '#ff6a5a');
    this.pinta(nuvols);
  }

  private pinta(humida: boolean) {
    const geo = this.terreny.geometry, pos = geo.attributes.position as THREE.BufferAttribute;
    const nor = geo.attributes.normal as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
    const pols = new THREE.Color(humida ? '#8a84a6' : '#a8949c');
    const roca = new THREE.Color('#5a5068'), fosca = new THREE.Color('#3a3346');
    const liquen = new THREE.Color(humida ? '#5c7a70' : '#8c7e74');
    const llit = new THREE.Color(humida ? '#4a4658' : '#ddd5da');
    const vila = new THREE.Color('#77708a');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), pend = 1 - nor.getY(i);
      const n = fbm(x / 420, z / 420, 3);
      c.copy(pols);
      // (les planes baixes: líquens si plou; morts si no)
      c.lerp(liquen, smooth(0.0, 0.35, n) * smooth(330, 230, y) * smooth(0.12, 0.04, pend) * 0.8);
      c.lerp(roca, smooth(0.18, 0.42, pend));
      c.lerp(fosca, smooth(0.45, 0.7, pend) * 0.7);
      // El llit del riu: mullat o una crosta de sal (amb esquerdes).
      const d = Math.abs(x - riuX(z));
      const llitK = smooth(95, 45, d) * smooth(60, 30, y);
      if (llitK > 0) {
        const esquerda = humida ? 1 : 0.82 + 0.18 * smooth(0.04, 0.1, Math.abs(fbm(x / 14, z / 14, 2)));
        c.lerp(llit, llitK).multiplyScalar(1 - llitK * (1 - esquerda));
      }
      c.lerp(vila, smooth(260, 200, Math.hypot(x - VILA.x, z - VILA.z)) * 0.7);
      c.multiplyScalar(0.88 + 0.22 * (n * 0.5 + 0.5));
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /** L'altura del terreny en un punt (la de la malla, interpolada). */
  alcada(x: number, z: number): number {
    const fx = THREE.MathUtils.clamp((x + MIDA / 2) / (MIDA / SEG), 0, SEG - 1e-3);
    const fz = THREE.MathUtils.clamp((z + MIDA / 2) / (MIDA / SEG), 0, SEG - 1e-3);
    const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const a = this.alcades[iz * (SEG + 1) + ix]!, b = this.alcades[iz * (SEG + 1) + ix + 1]!;
    const c = this.alcades[(iz + 1) * (SEG + 1) + ix]!, d = this.alcades[(iz + 1) * (SEG + 1) + ix + 1]!;
    // (els triangles de PlaneGeometry: a-c-b i c-d-b)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  private altura(p: THREE.Vector3): number {
    return p.y - Math.max(this.alcada(p.x, p.z), this.aigua.visible ? AIGUA : -1e9);
  }

  /** Posa la nau on s'arriba de l'espai: per sobre dels núvols, mirant cap a la vila i baixant una mica. */
  entra(p: Ship) {
    const from = new THREE.Vector3(-2200, 1500, 3400);
    p.place(from, VILA.clone().add(new THREE.Vector3(0, 700, 0)));
    p.speed = 80;
    p.vel.copy(p.forward()).multiplyScalar(80);
    this.vy = 0;
    this.aterrada = null;
  }

  /** Un pas: el vol amb gravetat, aterrar i xocar. */
  step(dt: number, now: number, p: Ship, f: Frame): PasSuperficie {
    this.t += dt;
    const r: PasSuperficie = { avis: null, xoc: 0, aterra: false, surt: false };
    const belly = Math.max(1.4, p.spec.radius * 0.5);

    if (this.aterrada) {
      const a = this.aterrada;
      a.t += dt;
      a.gas0 ??= f.throttle;
      const fh = p.forward().setY(0);
      if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fh.normalize(), UP));
      const k = 1 - Math.exp(-dt * 3);
      p.obj.position.lerp(a.pos, k);
      p.obj.quaternion.slerp(q, k);
      p.obj.updateMatrixWorld();
      p.speed = 0;
      p.vel.set(0, 0, 0);
      p.update(0, now);
      this.vy = 0;
      if (f.throttle > a.gas0 + 0.12 && a.t > 0.8) {
        this.aterrada = null;
        this.vy = 7;
        r.avis = 'Enlairant…';
        return r;
      }
      r.avis = a.pad
        ? 'A la plataforma de la Vila Tèbia · W per enlairar-te · per tornar a l\'espai, puja per sobre dels núvols'
        : 'A terra · W per enlairar-te';
      return r;
    }

    // Sustentació: amb velocitat, l'aire aguanta la nau; a poc a poc, la suspensió.
    const lift = smooth(18, 42, p.speed);
    const susp = 1 - lift;
    const pitchIn = p.controls.pitch;
    p.controls.pitch = pitchIn * (0.15 + 0.85 * lift);
    p.controls.roll *= 0.3 + 0.7 * lift;
    p.update(dt, now);
    if (susp > 0.01) {
      const fh = p.forward().setY(0);
      if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), fh.normalize(), UP));
      p.obj.quaternion.slerp(q, 1 - Math.exp(-dt * 2.5 * susp));
    }
    // En suspensió, els propulsors aguanten gairebé tot el pes; amunt/avall hi afegeix o en treu.
    const empenta = susp * (G * 0.86 + pitchIn * 6.5);
    this.vy += (-G * susp + empenta) * dt;
    this.vy *= Math.exp(-dt * (0.5 + 2.5 * lift));
    p.obj.position.y += this.vy * dt;
    // A prop de la plataforma i a poc a poc, el raig t'estira cap al centre (com a les estacions).
    const dx = this.pad.x - p.pos.x, dz = this.pad.z - p.pos.z, dp = Math.hypot(dx, dz);
    if (susp > 0.5 && dp < 70 && dp > 0.3 && p.pos.y - this.pad.y < 120) {
      const k = Math.min(dp, (4 + 6 * (1 - dp / 70)) * dt);
      p.obj.position.x += (dx / dp) * k;
      p.obj.position.z += (dz / dp) * k;
    }

    // Els límits de la regió: una paret tova.
    const lim = JUGABLE;
    let fora = false;
    for (const ax of ['x', 'z'] as const) {
      const v = p.obj.position[ax];
      if (Math.abs(v) > lim) {
        p.obj.position[ax] = Math.sign(v) * (lim + (Math.abs(v) - lim) * 0.9);
        fora = true;
      }
    }

    // A terra.
    const sol = Math.max(this.alcada(p.pos.x, p.pos.z), this.aigua.visible ? AIGUA - 1 : -1e9);
    const sota = sol + belly;
    if (p.pos.y < sota) {
      const caiguda = -(p.vel.y + this.vy);
      const horit = Math.hypot(p.vel.x, p.vel.z);
      const dPad = Math.hypot(p.pos.x - this.pad.x, p.pos.z - this.pad.z);
      const enPad = dPad < PAD_R;
      const e = 6, nx = this.alcada(p.pos.x + e, p.pos.z) - this.alcada(p.pos.x - e, p.pos.z), nz = this.alcada(p.pos.x, p.pos.z + e) - this.alcada(p.pos.x, p.pos.z - e);
      const pla = Math.hypot(nx, nz) / (2 * e) < 0.2;
      const aigua = this.aigua.visible && sol <= AIGUA;
      p.obj.position.y = sota;
      if (caiguda < 5.5 && horit < 10 && (enPad || (pla && !aigua))) {
        this.aterrada = { pos: new THREE.Vector3(p.pos.x, (enPad ? this.pad.y : sol) + belly, p.pos.z), gas0: null, t: 0, pad: enPad };
        r.aterra = true;
        return r;
      }
      const cop = caiguda + horit * 0.25;
      if (cop > 4) {
        p.hit(Math.min(60, cop * 1.6), now);
        r.xoc = Math.min(1.2, cop / 25);
      }
      this.vy = Math.max(this.vy, Math.max(2, caiguda * 0.35));
      p.vel.y = Math.max(p.vel.y, 0);
      p.speed *= 0.85;
      // (el morro cap amunt, perquè no s'hi torni a clavar)
      p.obj.rotateX(0.04);
    }
    p.obj.updateMatrixWorld();

    if (p.pos.y > SOSTRE) r.surt = true;
    const alt = Math.round(this.altura(p.pos));
    const vs = p.vel.y + this.vy;
    const dPad = Math.round(Math.hypot(p.pos.x - this.pad.x, p.pos.z - this.pad.z));
    if (fora) r.avis = 'Més enllà no: gira, o puja per tornar a l\'espai';
    else if (susp > 0.5)
      r.avis = `Suspensió · altura ${alt} m · vertical ${vs.toFixed(1)} m/s · amunt/avall per pujar i baixar${dPad < 120 ? ' · toca la plataforma a poc a poc' : ''}`;
    else if (alt < 60 || dPad < 400) r.avis = `Altura ${alt} m · per aterrar, frena (S) i baixa a poc a poc`;
    return r;
  }

  /** Abans de dibuixar: el cel segueix la càmera; els núvols de dins, la pluja i la pols. */
  update(dt: number, cam: THREE.Camera) {
    const cp = cam.position;
    this.fixos.position.copy(cp);
    // Dins la capa de núvols, tot blanc.
    const dins = this.nuvols ? smooth(NUVOL_BAIX - 120, NUVOL_BAIX + 60, cp.y) * smooth(NUVOL_ALT + 140, NUVOL_ALT - 40, cp.y) : 0;
    const [n0, f0] = this.clima.boira;
    this.fog.near = n0 * (1 - dins);
    this.fog.far = f0 + (380 - f0) * dins;
    this.fog.color.set(this.clima.horitzo).lerp(COLOR_NUVOL, dins);
    this.celMat.uniforms.uBlanc!.value = dins * 0.95;
    this.ferrumMat.opacity = 1 - dins;
    (this.estrelles.material as THREE.PointsMaterial).opacity = this.clima.estrelles * (1 - dins);
    // (per sobre dels núvols, el cel és més fosc: s'hi veu més l'espai)
    const sobre = this.nuvols ? smooth(NUVOL_ALT, SOSTRE, cp.y) : 0;
    (this.celMat.uniforms.uZenit!.value as THREE.Color).set(this.clima.zenit).lerp(new THREE.Color('#1a163a'), sobre * 0.6);

    if (this.pluja.visible) {
      const sota = smooth(NUVOL_BAIX, NUVOL_BAIX - 200, cp.y);
      (this.pluja.material as THREE.LineBasicMaterial).opacity = 0.35 * sota;
      const a = this.plujaPos;
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1]! -= 70 * dt;
        a[i + 4]! -= 70 * dt;
        if (a[i + 1]! < -100) {
          a[i + 1]! += 200;
          a[i + 4]! += 200;
        }
      }
      this.pluja.geometry.attributes.position!.needsUpdate = true;
      this.pluja.position.set(cp.x, cp.y, cp.z);
    }
    if (this.pols.visible) {
      const a = this.polsPos;
      for (let i = 0; i < a.length; i += 3) {
        a[i]! += 9 * dt;
        a[i + 2]! += 3 * dt;
        if (a[i]! > 200) a[i]! -= 400;
        if (a[i + 2]! > 200) a[i + 2]! -= 400;
      }
      this.pols.geometry.attributes.position!.needsUpdate = true;
      this.pols.position.copy(cp);
    }
    // El raig de la plataforma batega una mica; la torre, quan xucla, també.
    (this.raigPad.material as THREE.MeshBasicMaterial).opacity = 0.11 + 0.05 * Math.sin(this.t * 3);
    if (this.raigTorre.visible) (this.raigTorre.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.04 * Math.sin(this.t * 1.7);
  }

  /** La càmera no pot entrar sota terra. */
  limitaCamera(cam: THREE.Camera) {
    const g = this.alcada(cam.position.x, cam.position.z) + 2.5;
    if (cam.position.y < g) cam.position.y = g;
  }
}
