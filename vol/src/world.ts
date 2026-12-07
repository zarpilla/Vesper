/**
 * El món: el sistema de Vesper al voltant del far de Ferrum: Ferrum, la Lluna Tèbia amb l'aire que se n'escapa, Hèlix
 * al fons (amb la Lluna Gris), Terra-2 molt lluny, el far (de Blender) i el cinturó de roques. També l'Estació Rovell
 * (a l'òrbita de Ferrum, amb el moll on s'atraca) i la Draga de la Kessel (bevent-se la Lluna Gris, amb l'escull de
 * roques al davant). Els planetes porten les textures de models/planetes.py (si no carreguen, es fan low-poly de
 * colors plans); les roques es fan aquí, amb soroll. L'estació i la Draga són sòlides: les seves caixes de xoc
 * (col_*, colesf_* als models de Blender) no es deixen travessar, i tapen la vista igual que les roques.
 */
import * as THREE from 'three';
import { instance, markers, materialsNamed, planetTex } from './models';
import { t } from './text';

export interface Place {
  pos: THREE.Vector3;
  radius: number;
}

/** Una plataforma d'aterrar: on queda la nau (`pos`, ja a l'alçada de la nau) i cap on mira la coberta (`up`). */
export interface Pad {
  pos: THREE.Vector3;
  up: THREE.Vector3;
}

/** La plataforma d'una marca d'un model: la posició i l'«amunt» de la marca, al món. */
function pad(o: THREE.Object3D | undefined, fallback: THREE.Vector3): Pad {
  if (!o) return { pos: fallback.clone(), up: new THREE.Vector3(0, 1, 0) };
  return { pos: o.getWorldPosition(new THREE.Vector3()), up: new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion())).normalize() };
}

export interface Rock {
  pos: THREE.Vector3;
  r: number;
}

export interface Planet {
  /** L'identificador (`tebia`, `helix`...): el nom es mostra amb `t('planets.<id>')`. */
  id: string;
  /** El nom que es mostra (de planets.json). */
  name: string;
  pos: THREE.Vector3;
  r: number;
  color: string;
}

/** Si el segment a→b passa per dins de l'esfera (c, r). */
export function sphereSeg(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, r: number): boolean {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z;
  const ll = abx * abx + aby * aby + abz * abz || 1e-9;
  const t = Math.max(0, Math.min(1, (acx * abx + acy * aby + acz * abz) / ll));
  const dx = a.x + abx * t - c.x, dy = a.y + aby * t - c.y, dz = a.z + abz * t - c.z;
  return dx * dx + dy * dy + dz * dz < r * r;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();

/**
 * Una cosa grossa que no es pot travessar (l'estació, la Draga): les caixes i esferes de xoc del model de Blender.
 * Les caixes poden moure's amb el model (l'anell de l'estació gira): `update` en torna a llegir el lloc.
 */
export class Solid {
  private readonly boxes: { o: THREE.Object3D; c: THREE.Vector3; q: THREE.Quaternion; qi: THREE.Quaternion; half: THREE.Vector3 }[] = [];
  private readonly spheres: { o: THREE.Object3D; c: THREE.Vector3; r: number }[] = [];
  /** Un radi que ho tanca tot (per saltar-se els xocs de lluny). */
  radius = 0;

  constructor(readonly id: string, readonly obj: THREE.Object3D) {
    obj.updateMatrixWorld(true);
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) return;
      if (o.name.startsWith('col_')) this.boxes.push({ o, c: new THREE.Vector3(), q: new THREE.Quaternion(), qi: new THREE.Quaternion(), half: new THREE.Vector3() });
      else if (o.name.startsWith('colesf_')) this.spheres.push({ o, c: new THREE.Vector3(), r: 0 });
    });
    this.update();
    for (const b of this.boxes) this.radius = Math.max(this.radius, b.c.distanceTo(this.centre) + b.half.length());
    for (const e of this.spheres) this.radius = Math.max(this.radius, e.c.distanceTo(this.centre) + e.r);
  }

  get centre(): THREE.Vector3 {
    return this.obj.position;
  }

  /** Treu (o torna a posar) les caixes de xoc amb aquest nom (el compressor de la drassana, un cop destruït). */
  private readonly shots = new Map<string, (typeof this.boxes)[number][]>();
  remove(nameText: string, remove = true) {
    if (remove && !this.shots.has(nameText)) {
      const outside = this.boxes.filter((b) => b.o.name.startsWith(nameText));
      this.shots.set(nameText, outside);
      for (const b of outside) this.boxes.splice(this.boxes.indexOf(b), 1);
    } else if (!remove && this.shots.has(nameText)) {
      this.boxes.push(...this.shots.get(nameText)!);
      this.shots.delete(nameText);
    }
  }

  update() {
    for (const b of this.boxes) {
      b.o.matrixWorld.decompose(b.c, b.q, b.half);
      b.half.set(Math.abs(b.half.x), Math.abs(b.half.y), Math.abs(b.half.z));
      b.qi.copy(b.q).invert();
    }
    for (const e of this.spheres) {
      e.o.matrixWorld.decompose(e.c, _q, _s);
      e.r = Math.abs(_s.x);
    }
  }

  /** Treu una esfera (p, r) de dins del sòlid. Torna la normal del xoc (cap a fora), o null si no hi ha xoc. */
  push(p: THREE.Vector3, r: number): THREE.Vector3 | null {
    if (p.distanceTo(this.centre) > this.radius + r) return null;
    let normal: THREE.Vector3 | null = null;
    for (const b of this.boxes) {
      const l = _v1.copy(p).sub(b.c).applyQuaternion(b.qi);
      const cl = _v2.set(
        THREE.MathUtils.clamp(l.x, -b.half.x, b.half.x),
        THREE.MathUtils.clamp(l.y, -b.half.y, b.half.y),
        THREE.MathUtils.clamp(l.z, -b.half.z, b.half.z),
      );
      const d = _v3.copy(l).sub(cl);
      const len = d.length();
      if (len >= r) continue;
      let n: THREE.Vector3;
      if (len > 1e-6) {
        n = d.divideScalar(len).clone();
        l.copy(cl).addScaledVector(n, r);
      } else {
        // El centre és dins de la caixa: surt per la cara més propera.
        const px = b.half.x - Math.abs(l.x), py = b.half.y - Math.abs(l.y), pz = b.half.z - Math.abs(l.z);
        n = new THREE.Vector3();
        if (px <= py && px <= pz) n.x = Math.sign(l.x) || 1;
        else if (py <= pz) n.y = Math.sign(l.y) || 1;
        else n.z = Math.sign(l.z) || 1;
        if (n.x) l.x = n.x * (b.half.x + r);
        else if (n.y) l.y = n.y * (b.half.y + r);
        else l.z = n.z * (b.half.z + r);
      }
      p.copy(l).applyQuaternion(b.q).add(b.c);
      normal = n.applyQuaternion(b.q);
    }
    for (const e of this.spheres) {
      const d = p.distanceTo(e.c);
      if (d >= e.r + r) continue;
      const n = _v1.copy(p).sub(e.c).normalize().clone();
      p.copy(e.c).addScaledVector(n, e.r + r);
      normal = n;
    }
    return normal;
  }

  /** Si el segment a→b passa per dins del sòlid (per a la vista: el sòlid tapa). */
  blocks(a: THREE.Vector3, b: THREE.Vector3): boolean {
    if (!sphereSeg(a, b, this.centre, this.radius)) return false;
    for (const e of this.spheres) if (sphereSeg(a, b, e.c, e.r)) return true;
    for (const c of this.boxes) {
      const la = _v1.copy(a).sub(c.c).applyQuaternion(c.qi);
      const lb = _v2.copy(b).sub(c.c).applyQuaternion(c.qi);
      let t0 = 0, t1 = 1, hit = true;
      for (const k of ['x', 'y', 'z'] as const) {
        const d = lb[k] - la[k], h = c.half[k];
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(la[k]) > h) {
            hit = false;
            break;
          }
          continue;
        }
        let u = (-h - la[k]) / d, v = (h - la[k]) / d;
        if (u > v) [u, v] = [v, u];
        t0 = Math.max(t0, u);
        t1 = Math.min(t1, v);
        if (t0 > t1) {
          hit = false;
          break;
        }
      }
      if (hit) return true;
    }
    return false;
  }
}

let seed = 20261206;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
};

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.22, 'rgba(255,255,255,.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const glowTex = makeGlowTexture();

export function glowSprite(color: THREE.ColorRepresentation, size: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTex,
    color,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

export const flat = (color: THREE.ColorRepresentation, emissive: THREE.ColorRepresentation = '#000000', ei = 0) =>
  new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6, metalness: 0.2, emissive, emissiveIntensity: ei });

/** Una esfera low-poly amb relleu i un color per cara, entre dos tons. */
function rockyPlanet(r: number, detail: number, amp: number, c1: string, c2: string, s: number): THREE.Mesh {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const h = hash(v.x * 0.004 + s, v.y * 0.005, v.z * 0.0045);
    v.multiplyScalar(1 + (h - 0.5) * amp);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const a = new THREE.Color(c1), b = new THREE.Color(c2), c = new THREE.Color();
  const cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    v.fromBufferAttribute(p, i);
    c.copy(a).lerp(b, hash(v.x * 0.01, v.y * 0.01 + s, v.z * 0.01));
    for (let k = 0; k < 3; k++) cols.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

function bandTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const g = c.getContext('2d')!;
  const tons = ['#e88a6a', '#c4564a', '#f2b48a', '#9c2f3a', '#d9705a', '#6e2233', '#e8a07a'];
  let y = 0;
  while (y < 256) {
    const h = 6 + Math.floor(rnd() * 26);
    g.fillStyle = tons[Math.floor(rnd() * tons.length)]!;
    g.fillRect(0, y, 8, h);
    y += h;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soroll de valors 3D (suau), i la suma de diverses escales: per a la forma de les roques. */
function noise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
  const l = THREE.MathUtils.lerp;
  const h = (a: number, b: number, c: number) => hash(xi + a, yi + b, zi + c);
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), fx), l(h(0, 1, 0), h(1, 1, 0), fx), fy),
    l(l(h(0, 0, 1), h(1, 0, 1), fx), l(h(0, 1, 1), h(1, 1, 1), fx), fy),
    fz,
  );
}
function fbm3(x: number, y: number, z: number, oct = 4): number {
  let t = 0, a = 1, n = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    t += a * noise3(x * f + o * 7.1, y * f, z * f);
    n += a;
    a *= 0.5;
    f *= 2;
  }
  return t / n;
}

/**
 * Una roca: una esfera deformada amb soroll, amb cràters i dues o tres cares de fractura planes (com una pedra
 * trencada), i un color per cara: fosc als clots i a les cares que fan pendent, clar a les crestes, unes capes de
 * sediment, rovell, i alguna pedreta que brilla. Tot es calcula un cop, en carregar: dibuixar-la costa el mateix.
 */
function rockGeometry(seed: number, detail: number, dark: string, light: string, rovell: string): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), u = new THREE.Vector3();
  const dir = (k: number) => new THREE.Vector3(hash(seed, k, 1) - 0.5, hash(seed, k, 2) - 0.5, hash(seed, k, 3) - 0.5).normalize();
  const craters = [0, 1, 2].map((k) => ({ c: dir(k), r: 0.3 + hash(seed, k, 4) * 0.35 }));
  const cuts = [5, 6, 7].slice(0, 2 + Math.floor(hash(seed, 9, 9) * 2)).map((k) => ({ n: dir(k), d: 0.78 + hash(seed, k, 8) * 0.2 }));
  const layer = dir(11);
  const heights = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // La forma gran, i un relleu més fi i punxegut (soroll «ridged») a sobre.
    let h = 0.78 + 0.52 * fbm3(v.x * 1.5 + seed * 3.1, v.y * 1.5, v.z * 1.5 + seed);
    h += 0.07 * (1 - Math.abs(noise3(v.x * 6 + seed, v.y * 6, v.z * 6) * 2 - 1));
    for (const { c, r } of craters) {
      const a = v.angleTo(c);
      if (a < r) h -= 0.2 * (1 - (a / r) ** 2);
      else if (a < r * 1.3) h += 0.04 * (1 - (a - r) / (r * 0.3)); // la vora, una mica aixecada
    }
    u.copy(v).multiplyScalar(h);
    // Les cares de fractura: el que sobresurt d'un pla es talla a ran del pla.
    for (const { n, d } of cuts) {
      const k = u.dot(n);
      if (k > d) u.addScaledVector(n, d - k);
    }
    heights[i] = u.length();
    p.setXYZ(i, u.x, u.y, u.z);
  }
  g.computeVertexNormals();
  const a = new THREE.Color(dark), b = new THREE.Color(light), r = new THREE.Color(rovell), c = new THREE.Color();
  const bright = new THREE.Color('#e8e0ff');
  const cols = new Float32Array(p.count * 3);
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    const h = (heights[i]! + heights[i + 1]! + heights[i + 2]!) / 3;
    p0.fromBufferAttribute(p, i);
    p1.fromBufferAttribute(p, i + 1);
    p2.fromBufferAttribute(p, i + 2);
    v.copy(p0).add(p1).add(p2).divideScalar(3);
    n.copy(p1).sub(p0).cross(u.copy(p2).sub(p0)).normalize();
    // Pendent: com menys mira enfora la cara, més fosca (els clots i les parets dels cràters).
    const shot = THREE.MathUtils.clamp(n.dot(u.copy(v).normalize()), 0, 1);
    let k = (h - 0.72) * 1.4 + (shot - 0.75) * 0.9 + (hash(v.x, v.y, v.z) - 0.5) * 0.4;
    // Les capes de sediment, i taques grosses més fosques (perquè de prop les cares planes no siguin llises).
    k += Math.sin(v.dot(layer) * 14 + seed) * 0.14;
    k -= Math.max(0, fbm3(v.x * 4 + seed * 2, v.y * 4, v.z * 4, 2) - 0.5) * 0.9;
    c.copy(a).lerp(b, THREE.MathUtils.clamp(k, 0, 0.88));
    const rust = fbm3(v.x * 2.5 + seed, v.y * 2.5, v.z * 2.5, 3);
    if (rust > 0.58) c.lerp(r, Math.min(0.85, (rust - 0.58) * 4));
    if (hash(v.x * 3.1, v.y * 1.7, seed) > 0.985) c.lerp(bright, 0.7);
    for (let q = 0; q < 3; q++) cols.set([c.r, c.g, c.b], (i + q) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/**
 * El material de les roques: llum plana per cares, i una vora de llum fina a la silueta (el reflex del cel lila), perquè
 * es retallin contra l'espai fosc. Només són unes operacions de més per píxel.
 */
function rockMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.92, metalness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
	float rim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
	totalEmissiveRadiance += vec3(0.42, 0.36, 0.72) * pow(rim, 4.0) * 0.5 * diffuseColor.rgb;`,
    );
  };
  return m;
}

/** La direcció del sol, vista des de la càmera: la fan servir les llums de nit dels planetes. */
const sunView = { value: new THREE.Vector3(0, 0, 1) };

/**
 * Un planeta amb les textures de models/planetes.py: el color, el relleu, i les llums de nit (només es veuen a la
 * banda fosca). Si no hi són, el `fallback` low-poly.
 */
function planet(r: number, nameText: string, relief: number, fallback: () => THREE.Mesh): THREE.Mesh {
  const map = planetTex(nameText);
  if (!map) return fallback();
  const bump = planetTex(`${nameText}-relleu`);
  const lights = planetTex(`${nameText}-llums`);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 });
  if (bump) {
    mat.bumpMap = bump;
    mat.bumpScale = relief;
  }
  if (lights) {
    mat.emissiveMap = lights;
    mat.emissive.set('#ffffff');
    mat.emissiveIntensity = 1.6;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSunView = sunView;
      sh.fragmentShader = `uniform vec3 uSunView;\n${sh.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= smoothstep(0.05, -0.3, dot(normal, uSunView));',
      )}`;
    };
  }
  return new THREE.Mesh(new THREE.SphereGeometry(r, 128, 64), mat);
}

/** L'atmosfera: un halo a la vora del planeta, més fort a la banda del sol. */
function atmosphere(r: number, color: string, thickness = 1.06, force = 1.2, pot = 3.2): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uSun: { value: SUN_DIR }, uForca: { value: force }, uPot: { value: pot } },
    vertexShader: `varying vec3 vN; varying vec3 vW;
      void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; uniform vec3 uSun; uniform float uForca; uniform float uPot; varying vec3 vN; varying vec3 vW;
      void main() { vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - max(dot(vN, V), 0.0), uPot);
        float dia = smoothstep(-0.45, 0.5, dot(vN, uSun)); gl_FragColor = vec4(uColor * f * dia * uForca, 1.0); }`,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(r * thickness, 96, 48), mat);
}

/**
 * Els núvols d'una lluna: una capa una mica més gran que el planeta, amb una textura de soroll (feta sobre l'esfera,
 * perquè no hi hagi costura). Comencen invisibles: on la Draga ha passat no hi ha núvols (vegeu `World.estatPluja`).
 */
function clouds(r: number, seedShip: number, threshold = 0.47): THREE.Mesh {
  const W = 512, H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = Math.PI * (y / H - 0.5);
    for (let x = 0; x < W; x++) {
      const lon = (2 * Math.PI * x) / W;
      const px = Math.cos(lat) * Math.cos(lon), py = Math.sin(lat), pz = Math.cos(lat) * Math.sin(lon);
      const n = fbm3(px * 3 + seedShip, py * 6 + seedShip, pz * 3, 5);
      const a = THREE.MathUtils.smoothstep(n, threshold, threshold + 0.15);
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false, roughness: 1 });
  const m = new THREE.Mesh(new THREE.SphereGeometry(r * 1.025, 64, 32), mat);
  m.visible = false;
  return m;
}

/** Els anells d'Hèlix: bandes amb transparència (una textura radial). */
function helixRings(r0: number, r1: number): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 4;
  const g = c.getContext('2d')!;
  for (let x = 0; x < 1024; x++) {
    const t = x / 1024;
    const a = (0.25 + 0.75 * fbm3(t * 40, 0.5, 0.5, 4)) * Math.min(1, t * 8, (1 - t) * 6) * (t > 0.62 && t < 0.66 ? 0.1 : 1);
    const k = 0.5 + 0.5 * noise3(t * 90, 2, 2);
    g.fillStyle = `rgba(${Math.round(210 + 40 * k)},${Math.round(130 + 60 * k)},${Math.round(110 + 50 * k)},${Math.min(1, a * 1.1)})`;
    g.fillRect(x, 0, 1, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.RingGeometry(r0, r1, 160, 1);
  const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - r0) / (r1 - r0), 0.5);
  // (sense llum: els anells deixen passar la del sol, i es veuen igual per les dues cares)
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: '#c8a8a0' }));
}

const SUN_DIR = new THREE.Vector3(-1, 0.45, 0.7).normalize();

/** El far: un pal amb el llum a dalt i un anell gran per on s'hi entra a reencendre'l. */
export class Far {
  readonly group = new THREE.Group();
  glowLight: number;
  /** Els materials que fan llum (la llum de dalt i les bombetes de l'anell): s'apaguen quan el far perd llum. */
  private readonly lit: (THREE.MeshBasicMaterial | THREE.MeshStandardMaterial)[] = [];
  private readonly glow: THREE.Sprite;
  private readonly light: THREE.PointLight;
  /** L'anell que gira, i l'eix sobre el qual gira (el model de Blender el té dret; el de codi, ajagut). */
  private readonly ring: THREE.Object3D;
  private readonly ringAxis: 'y' | 'z';
  private readonly dead = new THREE.Color('#3a3264');
  private readonly alive = new THREE.Color('#7ef0d0');
  private readonly tmp = new THREE.Color();

  constructor(readonly id: string, pos: THREE.Vector3, light: number) {
    this.glowLight = light;
    const model = instance('beacon');
    if (model) {
      this.group.add(model);
      this.lit.push(...materialsNamed(model, 'far_llum'), ...materialsNamed(model, 'far_bombetes'));
      this.ring = markers(model, 'anell')[0] ?? new THREE.Object3D();
      this.ringAxis = 'y';
    } else {
      this.ring = this.buildSimple();
      this.ringAxis = 'z';
    }
    this.glow = glowSprite('#7ef0d0', 160, 0.9);
    this.glow.position.y = 56;
    this.group.add(this.glow);
    this.light = new THREE.PointLight('#7ef0d0', 6000, 500, 2);
    this.light.position.y = 56;
    this.group.add(this.light);
    this.group.position.copy(pos);
  }

  /** El far fet amb formes simples, per si el model no carrega. Torna l'anell. */
  private buildSimple(): THREE.Object3D {
    const metal = flat('#c8c2e6');
    const dark = flat('#4b4370');
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 100, 8), metal);
    this.group.add(mast);
    const base = new THREE.Mesh(new THREE.ConeGeometry(9, 22, 8), dark);
    base.rotation.x = Math.PI;
    base.position.y = -58;
    this.group.add(base);
    const lampMat = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    this.lit.push(lampMat);
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 1), lampMat);
    lamp.position.y = 56;
    this.group.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(10, 8, 8), dark);
    cap.position.y = 67;
    this.group.add(cap);

    // L'anell envolta el pal, horitzontal: és on atraquen les naus.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(30, 2.8, 8, 40), flat('#a99cff', '#3a2f80', 0.4));
    ring.rotation.x = Math.PI / 2;
    this.group.add(ring);
    const bulbs = new THREE.MeshBasicMaterial({ color: '#7ef0d0' });
    this.lit.push(bulbs);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 4), bulbs);
      b.position.set(Math.cos(a) * 30, Math.sin(a) * 30, 2.6);
      ring.add(b);
    }
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(27, 1.6, 1.6), metal);
      spoke.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
      spoke.position.set(Math.cos(spoke.rotation.z) * 15, Math.sin(spoke.rotation.z) * 15, 0);
      ring.add(spoke);
    }
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(46, 0.6, 16), flat('#2c3f7a', '#1b2a5a', 0.3));
      panel.position.set(sx * 30, -30, 0);
      this.group.add(panel);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 1.4), metal);
      arm.position.set(sx * 6, -30, 0);
      this.group.add(arm);
    }
    return ring;
  }

  /** El centre de l'anell (on s'hi entra). */
  get ringPos(): THREE.Vector3 {
    return this.group.position;
  }

  get lampPos(): THREE.Vector3 {
    return this.group.position.clone().add(new THREE.Vector3(0, 56, 0));
  }

  update(dt: number, t: number) {
    this.glowLight = THREE.MathUtils.clamp(this.glowLight, 0, 100);
    let k = this.glowLight / 100;
    if (k > 0 && k < 0.3) k *= 0.6 + 0.4 * Math.abs(Math.sin(t * 9) * Math.sin(t * 2.3));
    this.tmp.copy(this.dead).lerp(this.alive, k);
    for (const m of this.lit) {
      if ('emissive' in m) m.emissive.copy(this.tmp);
      else m.color.copy(this.tmp);
    }
    this.glow.material.opacity = 0.1 + 0.85 * k;
    this.glow.scale.setScalar(70 + k * 150);
    this.light.intensity = 6000 * k;
    this.ring.rotation[this.ringAxis] += dt * 0.15;
  }
}

/**
 * Una ruta d'anells de llum de la Junta (un corredor): s'han de passar en ordre. L'anell que toca brilla i té un arc
 * obert que hi gira al voltant (no batega: sense referències al costat, un anell que creix i es fa petit fa semblar que
 * acceleres i frenes); els passats s'apaguen.
 */
export class Route {
  readonly group = new THREE.Group();
  readonly points: THREE.Vector3[];
  passed = 0;
  /** La velocitat màxima per passar un anell (a les aproximacions d'atracada); si es passa més de pressa, no compta. */
  vmax = Infinity;
  private readonly rings: THREE.Mesh[] = [];
  private readonly mats: THREE.MeshBasicMaterial[] = [];
  /** Els arcs que giren: un de gran i un de petit, en sentits contraris, a l'anell que toca. */
  private readonly arcs = new THREE.Group();
  private readonly arcA: THREE.Mesh;
  private readonly arcB: THREE.Mesh;
  static readonly RADIUS = 22;

  /** `radius`: la mida dels anells (els de la drassana, petits, per passar per les comportes). */
  constructor(readonly id: string, points: THREE.Vector3[], readonly radius = Route.RADIUS) {
    this.points = points;
    const geo = new THREE.TorusGeometry(radius, radius < 12 ? 0.7 : 1.3, 8, 40);
    points.forEach((p, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: '#7ef0d0', transparent: true, opacity: 0.5 });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.copy(p);
      // Cada anell mira cap al següent (l'últim, cap a l'anterior).
      const next = points[i + 1] ?? p.clone().add(p.clone().sub(points[i - 1] ?? p));
      ring.lookAt(next);
      this.group.add(ring);
      this.rings.push(ring);
      this.mats.push(mat);
    });
    const arcMat = new THREE.MeshBasicMaterial({ color: '#b8fff0', transparent: true, opacity: 0.85 });
    this.arcA = new THREE.Mesh(new THREE.TorusGeometry(radius + (radius < 12 ? 1.8 : 3.2), 0.7, 6, 32, Math.PI * 0.9), arcMat);
    this.arcB = new THREE.Mesh(new THREE.TorusGeometry(radius + (radius < 12 ? 1.8 : 3.2), 0.7, 6, 32, Math.PI * 0.9), arcMat);
    this.arcB.rotation.z = Math.PI;
    const arcs2 = new THREE.Group();
    arcs2.add(this.arcA, this.arcB);
    this.arcs.add(arcs2);
    this.group.add(this.arcs);
    this.group.visible = false;
  }

  get total() {
    return this.points.length;
  }

  /** El centre de l'anell que toca, o null si ja s'han passat tots. */
  get next(): THREE.Vector3 | null {
    return this.points[this.passed] ?? null;
  }

  /** Mira si la nau ha passat per l'anell que toca: 'ok' si l'ha passat, 'fast' si hi ha passat massa de pressa. */
  check(pos: THREE.Vector3, speed = 0): 'ok' | 'fast' | null {
    const n = this.next;
    if (!n || pos.distanceTo(n) > this.radius + 4) return null;
    if (speed > this.vmax) return 'fast';
    this.passed++;
    return 'ok';
  }

  reset() {
    this.passed = 0;
  }

  update(t: number) {
    this.mats.forEach((m, i) => {
      if (i < this.passed) m.opacity = 0.08;
      else if (i === this.passed) {
        m.opacity = 0.85;
        m.color.set('#b8fff0');
      } else m.opacity = i === this.passed + 1 ? 0.45 : 0.22;
    });
    const r = this.rings[this.passed];
    this.arcs.visible = !!r;
    if (r) {
      this.arcs.position.copy(r.position);
      this.arcs.quaternion.copy(r.quaternion);
      this.arcs.children[0]!.rotation.z = t * 1.6;
    }
  }
}

/**
 * Un grup de peces per recollir (a la missió 2, les de la Vet, entre les roques del cinturó): cadascuna brilla i
 * gira, i s'agafa passant-hi a tocar.
 */
export class Pieces {
  readonly group = new THREE.Group();
  private readonly items: { pos: THREE.Vector3; obj: THREE.Object3D; taken: boolean }[] = [];
  static readonly RADIUS = 11;

  constructor(readonly id: string, points: THREE.Vector3[]) {
    const metal = flat('#c9c2dc', '#3a3264', 0.2);
    const yellow = flat('#ffd166', '#a07a20', 0.5);
    const shapes = [
      () => new THREE.CylinderGeometry(1.4, 1.4, 3.4, 8),
      () => new THREE.BoxGeometry(3, 1.6, 2.4),
      () => new THREE.TorusGeometry(1.7, 0.55, 6, 12),
      () => new THREE.OctahedronGeometry(1.9, 0),
    ];
    points.forEach((p, i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(shapes[i % shapes.length]!(), i % 2 ? metal : yellow));
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.12, 4, 24), new THREE.MeshBasicMaterial({ color: '#ffd166' }));
      g.add(band, glowSprite('#ffd166', 14, 0.55));
      g.position.copy(p);
      g.rotation.set(rnd() * 6, rnd() * 6, 0);
      this.group.add(g);
      this.items.push({ pos: p, obj: g, taken: false });
    });
    this.group.visible = false;
  }

  get total() {
    return this.items.length;
  }

  get taken() {
    return this.items.filter((x) => x.taken).length;
  }

  get remaining(): THREE.Vector3[] {
    return this.items.filter((x) => !x.taken).map((x) => x.pos);
  }

  /** Torna on era la peça si se n'ha agafat una. */
  check(pos: THREE.Vector3): THREE.Vector3 | null {
    for (const it of this.items) {
      if (it.taken || pos.distanceTo(it.pos) > Pieces.RADIUS) continue;
      it.taken = true;
      it.obj.visible = false;
      return it.pos;
    }
    return null;
  }

  update(dt: number) {
    for (const it of this.items) {
      it.obj.rotation.y += dt * 1.2;
      it.obj.rotation.x += dt * 0.5;
    }
  }
}

export class World {
  readonly scene = new THREE.Scene();
  readonly places: Record<string, Place> = {};
  readonly beacons: Record<string, Far> = {};
  readonly rocks: Rock[] = [];
  readonly routes: Record<string, Route> = {};
  readonly pieces: Record<string, Pieces> = {};
  readonly solids: Solid[] = [];
  /** Les plataformes d'aterrar, pel nom del lloc (el mode d'aproximació les fa servir). */
  readonly pads: Record<string, Pad> = {};
  readonly planets: Planet[] = [];
  /** L'escull de roques davant de la Draga (per al mapa). */
  readonly reef = { pos: new THREE.Vector3(), r: 0 };
  private readonly stars: THREE.Points;
  private readonly dust: THREE.Points;
  private readonly dustPos: Float32Array;
  private readonly helix: THREE.Group;
  private readonly air: THREE.Mesh;
  private readonly airBeam: THREE.Mesh;
  /** Els planetes que giren a poc a poc (i a quina velocitat). */
  private readonly turning: [THREE.Object3D, number][] = [];
  /** Les roques del cinturó que giren: on són dins les malles instanciades, i com giren. */
  private readonly spin: { mesh: THREE.InstancedMesh; i: number; pos: THREE.Vector3; q: THREE.Quaternion; sc: THREE.Vector3; dq: THREE.Quaternion }[] = [];
  private readonly rockMeshes: THREE.InstancedMesh[] = [];
  private readonly stationRings: THREE.Object3D[] = [];
  /**
   * Les peces de models del món que es poden destruir (les missions amb `targets`): pel nom del lloc, la peça (es
   * destrueix amagant-la) i les caixes de xoc que s'hi treuen (`col_*` del sòlid).
   */
  readonly modelTargets: Record<string, { objs: THREE.Object3D[]; solid: Solid; crash?: string }> = {};
  private dragaMouth: THREE.Mesh | null = null;
  /**
   * La pluja de les llunes (`rainState`): els núvols, i quanta força té l'aire de cada lluna (0-1). On la Draga ha
   * xuclat no hi ha núvols i l'aire és prim; quan la Junta la para, tornen.
   */
  private readonly cloudsTebia: THREE.Mesh;
  private readonly cloudsGris: THREE.Mesh;
  private readonly airGris: THREE.Mesh;
  private airTebiaForce = 0.55;
  /** L'aire sec que la Draga llença a l'espai per darrere (ja n'ha escorregut l'aigua). */
  private dragaExhaust: THREE.Mesh | null = null;

  constructor() {
    const s = this.scene;
    s.background = new THREE.Color('#07051a');
    s.add(new THREE.HemisphereLight('#6b5fa8', '#1a1030', 1.1));
    const sunDir = SUN_DIR;
    const sun = new THREE.DirectionalLight('#ffe6cc', 3.2);
    sun.position.copy(sunDir).multiplyScalar(100);
    s.add(sun);
    const sunGlow = glowSprite('#ffd9b0', 5200);
    sunGlow.position.copy(sunDir).multiplyScalar(26000);
    s.add(sunGlow);
    const sunCore = glowSprite('#ffffff', 1400);
    sunCore.position.copy(sunGlow.position);
    s.add(sunCore);

    // Estrelles: una esfera de punts que segueix la càmera.
    const sp: number[] = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < 3000; i++) {
      v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(30000);
      sp.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ece8f6', size: 2, sizeAttenuation: false, fog: false }));
    s.add(this.stars);

    // Pols de l'espai: punts a prop de la càmera, perquè es noti la velocitat.
    this.dustPos = new Float32Array(500 * 3);
    for (let i = 0; i < this.dustPos.length; i++) this.dustPos[i] = (rnd() - 0.5) * 300;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: '#b3abcc', size: 0.5, transparent: true, opacity: 0.7 }));
    s.add(this.dust);

    // Ferrum: el planeta de les mines, a sota a l'esquerra. De nit s'hi veuen les llums de les mines.
    const ferrum = planet(2400, 'ferrum', 4, () => rockyPlanet(2400, 5, 0.035, '#7a3b2e', '#b5653f', 1));
    ferrum.position.set(-3200, -1900, -4200);
    ferrum.rotation.set(0.3, 1.2, 0.1);
    s.add(ferrum);
    const ferrumAir = atmosphere(2400, '#ffb38a', 1.04, 1.1);
    ferrumAir.position.copy(ferrum.position);
    s.add(ferrumAir);
    this.turning.push([ferrum, 0.003]);
    this.planets.push({ id: 'ferrum', name: t('planets.ferrum'), pos: ferrum.position, r: 2400, color: '#b5653f' });

    // La Lluna Tèbia, amb l'aire que se n'escapa cap a una xucladora mare.
    const moon = planet(520, 'lluna-tebia', 3, () => rockyPlanet(520, 3, 0.08, '#5b5288', '#8a82b4', 7));
    moon.position.set(1900, 650, -3000);
    moon.rotation.set(0.2, 2.2, 0);
    s.add(moon);
    this.planets.push({ id: 'tebia', name: t('planets.tebia'), pos: moon.position, r: 520, color: '#8a82b4' });
    // L'aire que li queda (i que batega, perquè se n'escapa).
    this.air = atmosphere(520, '#9fd8ff', 1.12, 1.1, 2.4);
    this.air.position.copy(moon.position);
    s.add(this.air);
    this.cloudsTebia = clouds(520, 3.7);
    this.cloudsTebia.position.copy(moon.position);
    s.add(this.cloudsTebia);
    this.turning.push([this.cloudsTebia, 0.012]);
    const mare = new THREE.Group();
    const mareBody = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), flat('#5a1a24', '#3a0a10', 0.6));
    mareBody.scale.set(60, 40, 130);
    mare.add(mareBody);
    const mareMouth = new THREE.Mesh(new THREE.TorusGeometry(34, 8, 6, 16), flat('#e0564a', '#e0564a', 0.7));
    mareMouth.position.z = 120;
    mare.add(mareMouth);
    mare.position.set(1300, 900, -2300);
    mare.lookAt(moon.position);
    s.add(mare);
    const beamGeo = new THREE.CylinderGeometry(20, 90, 1, 10, 1, true);
    beamGeo.translate(0, 0.5, 0);
    this.airBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({ color: '#ff8a7d', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    const dir = moon.position.clone().sub(mare.position);
    this.airBeam.position.copy(mare.position);
    this.airBeam.scale.set(1, dir.length() - 560, 1);
    this.airBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    s.add(this.airBeam);

    // Hèlix, el gegant de gas de la Kessel, al fons, amb els anells i la Lluna Gris.
    this.helix = new THREE.Group();
    const gas = planet(3600, 'helix', 0, () => new THREE.Mesh(new THREE.SphereGeometry(3600, 48, 32), new THREE.MeshStandardMaterial({ map: bandTexture(), roughness: 1 })));
    gas.rotation.z = 0.25;
    this.helix.add(gas, atmosphere(3600, '#ff9a7a', 1.035, 0.9));
    const ring = helixRings(4400, 7000);
    ring.rotation.x = Math.PI / 2 - 0.42;
    this.helix.add(ring);
    this.helix.position.set(9000, 1800, -14000);
    s.add(this.helix);
    this.planets.push({ id: 'helix', name: t('planets.helix'), pos: this.helix.position, r: 3600, color: '#d9705a' });
    const grisMoon = planet(380, 'lluna-gris', 2, () => rockyPlanet(380, 2, 0.08, '#4a4850', '#8a8690', 5));
    grisMoon.position.set(5200, 700, -8600);
    s.add(grisMoon);
    this.planets.push({ id: 'gris', name: t('planets.gris'), pos: grisMoon.position, r: 380, color: '#7a7680' });
    // La Lluna Gris no té ni núvols ni gairebé aire: la Draga se la beu. Tornen quan la gola s'apaga.
    this.airGris = atmosphere(380, '#9fd8ff', 1.1, 0.8, 2.6);
    this.airGris.position.copy(grisMoon.position);
    this.airGris.visible = false;
    s.add(this.airGris);
    this.cloudsGris = clouds(380, 11.3, 0.4);
    this.cloudsGris.position.copy(grisMoon.position);
    s.add(this.cloudsGris);
    this.turning.push([this.cloudsGris, 0.015]);

    // Terra-2, molt lluny: d'on surts a la missió 1.
    const terra2 = planet(1500, 'terra2', 1, () => rockyPlanet(1500, 3, 0.03, '#b5854e', '#e0bc80', 3));
    terra2.position.set(5200, 3600, 16500);
    terra2.rotation.y = 2.4;
    s.add(terra2);
    this.planets.push({ id: 'terra2', name: t('planets.terra2'), pos: terra2.position, r: 1500, color: '#d2a466' });
    const t2Air = atmosphere(1500, '#ffd9a0', 1.05, 1.1);
    t2Air.position.copy(terra2.position);
    s.add(t2Air);

    // El far de Ferrum, al centre de tot.
    const far = new Far('ferrum-beacon', new THREE.Vector3(0, 0, 0), 70);
    s.add(far.group);
    this.beacons[far.id] = far;
    far.group.updateMatrixWorld(true);
    // La plataforma del far (al model de Blender; si no hi és, a la mateixa banda que hi seria).
    const beaconPad = markers(far.group, 'pad')[0];
    this.pads['beacon-pad'] = pad(beaconPad, new THREE.Vector3(0, -17, 52));
    this.places['beacon-pad'] = { pos: this.pads['beacon-pad'].pos.clone(), radius: 7 };
    if (beaconPad) this.solids.push(new Solid('beacon', far.group));

    // Llocs que fan servir les missions.
    this.places['ferrum-beacon'] = { pos: new THREE.Vector3(0, 0, 0), radius: 220 };
    this.places['ferrum-beacon-ring'] = { pos: far.ringPos.clone(), radius: 75 };
    this.places['ferrum-approach'] = { pos: new THREE.Vector3(60, 40, 1300), radius: 50 };
    this.places['ferrum-beacon-respawn'] = { pos: new THREE.Vector3(30, 20, 260), radius: 50 };
    this.places['cantimplora'] = { pos: new THREE.Vector3(640, 250, 2700), radius: 60 };

    // El corredor de la Junta: de la Cantimplora al far de Ferrum, pel passadís sense roques.
    const corridor = new Route('ferrum-corridor', [
      [420, 180, 2300], [300, 140, 2050], [150, 70, 1800], [40, 95, 1580], [-80, 45, 1360],
      [60, -10, 1100], [-60, 30, 850], [30, 40, 600], [0, 50, 380],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    s.add(corridor.group);
    this.routes[corridor.id] = corridor;
    this.places['ferrum-corridor'] = { pos: corridor.points[0]!.clone(), radius: 40 };

    // El simulador (els reptes de l'hangar): un camp de proves per damunt del cinturó, on no hi ha res.
    const simA = new THREE.Vector3(0, 1600, 600);
    const rings = new Route('sim-rings', Array.from({ length: 12 }, (_, i) => simA.clone().add(new THREE.Vector3(Math.sin(i * 0.8) * 70, Math.sin(i * 0.55) * 45, -i * 120))));
    s.add(rings.group);
    this.routes[rings.id] = rings;
    this.places['sim-rings'] = { pos: simA.clone().add(new THREE.Vector3(0, 0, 260)), radius: 40 };
    this.places['sim-rings-watch'] = { pos: rings.points[0]!.clone(), radius: 30 };
    // Les dianes: sis, repartides davant d'on comences (a diferents distàncies i alçades).
    const simD = new THREE.Vector3(900, 1500, 0);
    this.places['sim-targets'] = { pos: simD.clone().add(new THREE.Vector3(0, 0, 520)), radius: 50 };
    this.places['sim-targets-watch'] = { pos: simD.clone(), radius: 50 };
    for (const [k, x, y, z] of [[1, 0, 0, 200], [2, -160, 60, 60], [3, 170, -50, 20], [4, -60, 140, -160], [5, 240, 90, -220], [6, -260, -90, -300]] as const)
      this.places[`sim-target${k}`] = { pos: simD.clone().add(new THREE.Vector3(x, y, z)), radius: 30 };
    // La mànega: comences una mica lluny de la Cantimplora, i t'hi has d'acoblar.
    this.places['sim-hose'] = { pos: new THREE.Vector3(640 + 260, 250 + 70, 2700 - 330), radius: 50 };
    // Les roques: un camí d'anells pel mig del cinturó (el cinturó s'aparta del camí, i hi ha roques de més als costats).
    const simR = Array.from({ length: 11 }, (_, i) => {
      const a = THREE.MathUtils.degToRad(-62 + i * 8), r = 850 + Math.sin(i * 1.7) * 60;
      return new THREE.Vector3(Math.cos(a) * r, Math.sin(i * 1.3) * 40, Math.sin(a) * r);
    });
    const simRocks = new Route('sim-rocks', simR);
    s.add(simRocks.group);
    this.routes[simRocks.id] = simRocks;
    const simR0 = simR[0]!, simRdir = simR0.clone().sub(simR[1]!).normalize();
    this.places['sim-rocks'] = { pos: simR0.clone().addScaledVector(simRdir, 200), radius: 40 };
    this.places['sim-rocks-watch'] = { pos: simR0.clone(), radius: 30 };
    // El remolc (per a l'Escarabat): un dipòsit de pràctica, i una boia on deixar-lo, al camp de proves.
    const simT = new THREE.Vector3(-900, 1500, 0);
    this.places['sim-tow'] = { pos: simT.clone().add(new THREE.Vector3(0, 0, 700)), radius: 50 };
    this.places['sim-tow-tank'] = { pos: simT.clone(), radius: 60 };
    this.places['sim-tow-goal'] = { pos: simT.clone().add(new THREE.Vector3(-380, 160, -1300)), radius: 90 };
    // El fibló (per a la Vespa): drons de pràctica que surten de lluny i et busquen.
    const simS = new THREE.Vector3(0, 2400, -900);
    this.places['sim-sting'] = { pos: simS.clone().add(new THREE.Vector3(0, 0, 500)), radius: 50 };
    this.places['sim-sting-watch'] = { pos: simS.clone(), radius: 50 };
    this.places['sim-sting-drones'] = { pos: simS.clone().add(new THREE.Vector3(0, 0, -600)), radius: 120 };

    const toHelix = this.helix.position.clone().normalize();
    this.places['helix'] = { pos: toHelix.multiplyScalar(1500), radius: 180 };

    // La Cantimplora, aparcada (missions 2 i 4): on se surt, davant del morro.
    this.places['cantimplora-exit'] = { pos: new THREE.Vector3(631, 262, 2650), radius: 40 };
    this.places['ferrum-belt'] = { pos: new THREE.Vector3(250, 30, 900), radius: 300 };
    // La Lluna Tèbia (missió 3): el camí, i els tres punts on la Juana mesura l'aire.
    const moonPos = moon.position;
    this.places['lluna-tebia'] = { pos: moonPos.clone(), radius: 700 };
    this.places['moon-path'] = { pos: new THREE.Vector3(800, 300, -800), radius: 50 };
    this.places['moon-measure-1'] = { pos: moonPos.clone().add(new THREE.Vector3(-0.44, -0.14, 0.88).normalize().multiplyScalar(680)), radius: 70 };
    const toMare = mare.position.clone().sub(moonPos).normalize();
    this.places['moon-measure-2'] = { pos: moonPos.clone().addScaledVector(toMare, 640).add(new THREE.Vector3(0, 90, 0)), radius: 70 };
    this.places['moon-measure-3'] = { pos: moonPos.clone().add(new THREE.Vector3(0, 700, 0)), radius: 70 };
    this.places['moon-guards'] = { pos: moonPos.clone().addScaledVector(toMare, 900), radius: 120 };
    // En Sis (missió 4): el senyal, entre les roques; i d'on surten les guardes que el venen a buscar.
    const sis = new THREE.Vector3(-760, 40, -420);
    this.places['sis-signal'] = { pos: sis, radius: 90 };
    this.places['sis-guards'] = { pos: new THREE.Vector3(-1500, 200, -1300), radius: 120 };
    // Els encàrrecs: el camí de Rovell al far (hi patrulla la Kessel), la càpsula dels miners i el dipòsit perdut.
    this.places['rovell-path'] = { pos: new THREE.Vector3(-1050, -90, -760), radius: 320 };
    this.places['drifting-capsule'] = { pos: new THREE.Vector3(560, -40, 1180), radius: 60 };
    this.places['lost-tank'] = { pos: new THREE.Vector3(-380, 70, 1240), radius: 60 };

    // L'Estació Rovell, a l'òrbita de Ferrum, amb la boca del moll mirant cap al far.
    const stationPos = new THREE.Vector3(-2000, -200, -1500);
    const rov = this.station('station', stationPos, new THREE.Vector3(0, stationPos.y, 0));
    if (rov) {
      const { mouth, fwd } = rov;
      const route = new Route('rovell-approach', [300, 220, 150, 90, 35, -22].map((k) => mouth.clone().addScaledVector(fwd, k).add(new THREE.Vector3(0, k < 0 ? -6 : 0, 0))));
      s.add(route.group);
      this.routes[route.id] = route;
      // La Cantimplora hi fa voltes a prop (missió 5): el centre del seu cercle.
      this.places['rovell-cantimplora'] = { pos: mouth.clone().addScaledVector(fwd, 900).add(new THREE.Vector3(0, 120, 0)), radius: 80 };
    }
    // El Moll 7, a l'òrbita de Terra-2: la base, on comença tot (el mateix model, mirant cap a Ferrum).
    const m7Pos = terra2.position.clone().add(new THREE.Vector3(-0.3, -0.2, -1).normalize().multiplyScalar(2300));
    this.station('moll7', m7Pos, new THREE.Vector3(0, m7Pos.y, 0));

    // La Draga, bevent-se la Lluna Gris (la boca cap a la lluna, i el raig de l'aire que xucla).
    const dragaPos = new THREE.Vector3(4400, 650, -7700);
    const draga = instance('draga');
    if (draga) {
      draga.position.copy(dragaPos);
      draga.lookAt(grisMoon.position);
      draga.rotateY(Math.PI);
      s.add(draga);
      this.solids.push(new Solid('draga', draga));
      const at = (n: string) => markers(draga, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? dragaPos.clone();
      for (let k = 1; k <= 8; k++) this.places[`draga-valve${k}`] = { pos: at(`valvula${k}`), radius: 16 };
      this.places['draga-master'] = { pos: at('valvula_mestra'), radius: 34 };
      this.places['draga-pad'] = { pos: at('pad_hangar'), radius: 7 };
      this.pads['draga-pad'] = pad(markers(draga, 'pad_hangar')[0], at('pad_hangar'));
      this.places['draga-hangar'] = { pos: at('hangar'), radius: 40 };
      const lightH = new THREE.PointLight('#ffb09a', 600, 140, 1.6);
      lightH.position.copy(at('pad_hangar')).add(new THREE.Vector3(0, 14, 0));
      s.add(lightH);
      const mouth = at('boca');
      const rayGeo = new THREE.CylinderGeometry(55, 150, 1, 14, 1, true);
      rayGeo.translate(0, 0.5, 0);
      const beam = new THREE.Mesh(rayGeo, new THREE.MeshBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      const d = grisMoon.position.clone().sub(mouth);
      const cap = d.clone().negate().normalize();
      beam.position.copy(grisMoon.position).addScaledVector(cap, 360);
      beam.scale.set(1, d.length() - 360, 1);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cap);
      s.add(beam);
      this.dragaMouth = beam;
      // Per dalt, l'aire sec que en surt: la Draga se'n queda l'aigua i llença la resta a l'espai (cap amunt i una mica
      // enrere, lluny de l'escull per on s'hi arriba).
      const tail = draga.localToWorld(new THREE.Vector3(0, 70, 40));
      const back = draga.localToWorld(new THREE.Vector3(0, 0, 1)).sub(dragaPos).normalize();
      const outside = new THREE.Vector3(0, 1, 0).addScaledVector(back, 0.35).normalize();
      const exhaustGeo = new THREE.CylinderGeometry(25, 220, 1, 14, 1, true);
      exhaustGeo.translate(0, 0.5, 0);
      const exhaust = new THREE.Mesh(exhaustGeo, new THREE.MeshBasicMaterial({ color: '#d8c8b4', transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      exhaust.position.copy(tail);
      exhaust.scale.set(1, 1400, 1);
      exhaust.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outside);
      s.add(exhaust);
      this.dragaExhaust = exhaust;
      // La gola de la Draga (missió 10): el fons de la boca, que xucla. Si es destrueix, el raig s'apaga.
      const maw = draga.getObjectByName('gola');
      const dragaSolid = this.solids.find((x) => x.id === 'draga')!;
      if (maw) {
        // (la malla té l'origen al centre de la Draga: el disc és a y = 202 de Blender)
        this.places['draga-maw'] = { pos: draga.localToWorld(new THREE.Vector3(0, 0, -206)), radius: 40 };
        this.modelTargets['draga-maw'] = { objs: [maw, beam, exhaust], solid: dragaSolid };
      }
      // Les quatre bombes de la gola, a fora de la vora de la boca (les posa el joc: llocs draga-bomba1..4).
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 2) * k + Math.PI / 4;
        // (Blender x, y, z → glTF x, z, -y)
        const p = draga.localToWorld(new THREE.Vector3(Math.cos(a) * 92, Math.sin(a) * 92, -222));
        this.places[`draga-bomb${k + 1}`] = { pos: p, radius: 30 };
      }
      this.places['draga-front'] = { pos: mouth.clone().add(grisMoon.position.clone().sub(mouth).normalize().multiplyScalar(220)), radius: 90 };
    }
    this.places['draga'] = { pos: dragaPos.clone(), radius: 380 };
    // La drassana de la Kessel: al costat de la Draga, amb la boca cap a Ferrum (missió 9).
    this.shipyard(dragaPos);
    // L'escull: roques davant de la Draga, per on s'hi pot arribar d'amagat (i fugir-ne).
    const toDraga = dragaPos.clone().sub(new THREE.Vector3(3700, 590, -7050)).normalize();
    const reef = dragaPos.clone().addScaledVector(toDraga, -960);
    this.reef.pos.copy(reef);
    this.reef.r = 480;
    this.places['gris-reef'] = { pos: reef.clone(), radius: 480 };
    this.places['reef-entrance'] = { pos: reef.clone().addScaledVector(toDraga, -560), radius: 150 };
    this.places['gris-cantimplora'] = { pos: reef.clone().addScaledVector(toDraga, -820).add(new THREE.Vector3(0, 60, 0)), radius: 80 };
    this.places['draga-guards'] = { pos: dragaPos.clone().add(new THREE.Vector3(0, 120, 0)), radius: 360 };
    // Els encàrrecs de les estacions: on espia el Mussol (de cara a la Draga, des de l'escull).
    this.places['draga-lookout'] = { pos: dragaPos.clone().addScaledVector(toDraga, -650).add(new THREE.Vector3(0, 80, 0)), radius: 90 };
    // Les antenes de la Kessel (un encàrrec): per damunt de l'escull, on vigilen el camí de la Draga (la 5, a tocar de la Draga).
    const perp = new THREE.Vector3(-toDraga.z, 0, toDraga.x).normalize();
    for (const [k, along, side, up] of [[1, -1250, 260, 200], [2, -820, -340, 230], [3, -420, 300, 260], [4, -1050, -120, 330], [5, -330, -240, 190]] as const)
      this.places[`kessel-antenna${k}`] = { pos: dragaPos.clone().addScaledVector(toDraga, along).addScaledVector(perp, side).add(new THREE.Vector3(0, up, 0)), radius: 40 };

    // El cinturó de roques al voltant del far, sense tapar el camí d'arribada. Sis formes de roca (lila, gris i de
    // ferro amb rovell), cadascuna en una malla instanciada; les roques giren a poc a poc.
    const type: [string, string, string][] = [
      ['#3e3858', '#8a82b4', '#7a4a3a'],
      ['#3a3644', '#8c8796', '#6a4030'],
      ['#2e2a38', '#6d6487', '#9a5a36'],
      ['#463a40', '#a0909a', '#b5653f'],
      ['#36324a', '#7d76a0', '#7a4a3a'],
      ['#3a3036', '#7a6a6a', '#c07a4a'],
    ];
    // Cada forma en dos detalls: les roques grosses (una de cada deu, més o menys) en tenen més.
    const geos = type.map(([a, b, c], k) => rockGeometry(k + 1, 2, a, b, c));
    const bigGeos = type.map(([a, b, c], k) => rockGeometry(k + 1, 3, a, b, c));
    const rockMat = rockMaterial();
    const n = 260;
    const which: number[] = [];
    const placed: { p: THREE.Vector3; size: number; sc: THREE.Vector3; q: THREE.Quaternion }[] = [];
    const r0 = this.rocks.length;
    while (placed.length < n) {
      const a = rnd() * Math.PI * 2;
      const r = 420 + rnd() * 900;
      const p = new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * 260, Math.sin(a) * r);
      if (Math.abs(p.x) < 180 && p.z > 0) continue;
      if (p.distanceTo(sis) < 70) continue;
      const size = rnd() < 0.1 ? 22 + rnd() * 20 : 4 + rnd() * 12;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
      const sc = new THREE.Vector3(size, size * (0.7 + rnd() * 0.5), size * (0.8 + rnd() * 0.4));
      placed.push({ p, size, sc, q });
      which.push(Math.floor(rnd() * geos.length));
      // (la forma fa ≈0,72..1,34 del radi: la col·lisió és una mica més petita que la roca, perquè no faci mal de lluny)
      this.rocks.push({ pos: p, r: size * 0.9 });
    }
    // El camí del simulador de roques: les del cinturó que hi toquen se n'aparten (fora), i se n'hi posen de més als
    // costats i entre anell i anell, perquè s'hi hagi de fer eslàlom (amb una llavor pròpia: la resta no canvia).
    const near = (p: THREE.Vector3, margin: number) => simR.some((b, i) => i > 0 && sphereSeg(simR[i - 1]!, b, p, margin));
    for (let i = placed.length - 1; i >= 0; i--)
      if (near(placed[i]!.p, placed[i]!.size + 30)) {
        placed.splice(i, 1);
        which.splice(i, 1);
        this.rocks.splice(r0 + i, 1);
      }
    let seedShip = 917;
    const rs = () => ((seedShip = (seedShip * 48271) % 2147483647) / 2147483647);
    for (let i = 1; i < simR.length; i++) {
      const a = simR[i - 1]!, b = simR[i]!, dir = b.clone().sub(a).normalize();
      const lat = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(lat).normalize();
      for (let k = 0; k < 4; k++) {
        const size = 8 + rs() * 14;
        const side = k % 2 ? 1 : -1;
        const t = 0.2 + rs() * 0.6;
        const p = a.clone().lerp(b, t).addScaledVector(lat, side * (size + 26 + rs() * 22)).addScaledVector(up, (rs() - 0.5) * 50);
        if (near(p, size * 0.9 + 24)) continue;
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rs() * 6, rs() * 6, rs() * 6));
        placed.push({ p, size, sc: new THREE.Vector3(size, size * (0.7 + rs() * 0.5), size * (0.8 + rs() * 0.4)), q });
        which.push(Math.floor(rs() * geos.length));
        this.rocks.push({ pos: p, r: size * 0.9 });
      }
    }
    // Les de l'escull de la Gris: més juntes, i grosses, perquè s'hi pugui amagar una Gavina.
    const hideout = this.places['gris-cantimplora']!.pos;
    let ne = 0;
    while (ne < 170) {
      const v = new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.5, rnd() - 0.5);
      if (v.length() > 0.5) continue;
      const p = v.multiplyScalar(2 * this.reef.r).add(reef);
      if (p.distanceTo(hideout) < 120 || p.distanceTo(dragaPos) < 420) continue;
      if (placed.some((x) => x.p.distanceTo(p) < x.size + 10)) continue;
      const size = rnd() < 0.3 ? 24 + rnd() * 26 : 6 + rnd() * 14;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6));
      placed.push({ p, size, sc: new THREE.Vector3(size, size * (0.7 + rnd() * 0.5), size * (0.8 + rnd() * 0.4)), q });
      which.push(Math.floor(rnd() * geos.length));
      this.rocks.push({ pos: p, r: size * 0.9 });
      ne++;
    }
    const tint = new THREE.Color();
    [...geos, ...bigGeos].forEach((geo, kk) => {
      const k = kk % geos.length, big = kk >= geos.length;
      const idx = placed.map((_, i) => i).filter((i) => which[i] === k && (placed[i]!.size > 20) === big);
      if (!idx.length) return;
      const mesh = new THREE.InstancedMesh(geo, rockMat, idx.length);
      idx.forEach((i, j) => {
        const r = placed[i]!;
        const axis = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        const dq = new THREE.Quaternion().setFromAxisAngle(axis, (0.02 + rnd() * 0.12) * (r.size > 20 ? 0.3 : 1));
        this.spin.push({ mesh, i: j, pos: r.p, q: r.q, sc: r.sc, dq });
        mesh.setMatrixAt(j, new THREE.Matrix4().compose(r.p, r.q, r.sc));
        mesh.setColorAt(j, tint.setScalar(0.8 + rnd() * 0.35));
      });
      s.add(mesh);
      this.rockMeshes.push(mesh);
    });

    // I més enllà, una pols de roques petites i llunyanes (sense xocs): fa que el cinturó sembli un cinturó.
    const farAway = new THREE.InstancedMesh(rockGeometry(9, 1, '#2e2a40', '#6d6487', '#7a4a3a'), rockMat, 700);
    const mm = new THREE.Matrix4();
    let k = 0;
    const cant = this.places['cantimplora']!.pos;
    while (k < 700) {
      const a = rnd() * Math.PI * 2;
      const r = 1450 + rnd() * 1900;
      const p = new THREE.Vector3(Math.cos(a) * r, (rnd() - 0.5) * (300 + r * 0.25), Math.sin(a) * r);
      if ((Math.abs(p.x) < 700 && p.z > 0) || p.distanceTo(cant) < 600 || p.distanceTo(stationPos) < 600) continue;
      const size = 3 + rnd() ** 3 * 40;
      mm.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, 0)), new THREE.Vector3(size, size * 0.8, size));
      farAway.setMatrixAt(k, mm);
      farAway.setColorAt(k, tint.setScalar(0.6 + rnd() * 0.4));
      k++;
    }
    s.add(farAway);

    // Les peces de la Vet: sis, al costat de roques mitjanes del cinturó, repartides al voltant del far.
    const points: THREE.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + 0.4;
      const want = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      let best: Rock | null = null, bd = Infinity;
      for (const r of this.rocks) {
        if (r.r < 8 || r.r > 18) continue;
        const d = r.pos.clone().setY(0).normalize().distanceTo(want) * 1000 + Math.abs(r.pos.length() - 800);
        if (d < bd) {
          bd = d;
          best = r;
        }
      }
      if (!best) continue;
      const out = best.pos.clone().negate().normalize();
      const p = best.pos.clone().addScaledVector(out, best.r + 9);
      if (this.rocks.some((r) => r !== best && r.pos.distanceTo(p) < r.r + 6)) p.y += best.r + 8;
      points.push(p);
    }
    const pieces = new Pieces('ferrum-belt', points);
    s.add(pieces.group);
    this.pieces[pieces.id] = pieces;
  }

  /** Si des d'`a` es veu `b`: cap roca ni cap sòlid entremig. */
  sees(a: THREE.Vector3, b: THREE.Vector3): boolean {
    for (const r of this.rocks) if (sphereSeg(a, b, r.pos, r.r)) return false;
    for (const so of this.solids) if (so.blocks(a, b)) return false;
    return true;
  }

  /** El que hi ha a prop d'un punt que pot fer mal a tota velocitat (per al creuer): torna què és, o null. */
  obstacle(p: THREE.Vector3, dir: THREE.Vector3, far: number): string | null {
    const end = p.clone().addScaledVector(dir, far);
    for (const r of this.rocks) if (sphereSeg(p, end, r.pos, r.r + 25)) return t('ui.world.obstacle.rocks');
    for (const so of this.solids) if (sphereSeg(p, end, so.centre, so.radius + 60)) return t(`ui.world.obstacle.${so.id === 'draga' || so.id === 'beacon' || so.id === 'shipyard' ? so.id : 'station'}`);
    for (const pl of this.planets) if (sphereSeg(p, end, pl.pos, pl.r * 1.06)) return pl.name;
    return null;
  }

  /**
   * La drassana de la Kessel (models/drassana.glb): un túnel tancat amb quatre comportes estretes i quatre hangars.
   * Llocs: `shipyard` (el centre), `-aprop` i `-entrada` (davant de la boca), `-sortida` (a fora, per l'altra boca),
   * `-porta1..4` (les obertures), `-hangar1..4` i `-compressor` (els blancs), `-guardes` (on surten les guardes en
   * fugir). La ruta `shipyard` passa per les quatre comportes.
   */
  private shipyard(dragaPos: THREE.Vector3) {
    const perp = new THREE.Vector3(0.68, 0, 0.73).normalize();
    const pos = dragaPos.clone().addScaledVector(perp, 900);
    const d = instance('shipyard');
    const s = this.scene;
    if (!d) {
      this.places['shipyard'] = { pos, radius: 400 };
      return;
    }
    d.position.copy(pos);
    // La boca (el model va cap a -Z) mira cap al far de Ferrum.
    d.lookAt(new THREE.Vector3(0, pos.y, 0));
    s.add(d);
    d.updateMatrixWorld(true);
    const solid = new Solid('shipyard', d);
    this.solids.push(solid);
    const at = (n: string) => markers(d, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? pos.clone();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(d.quaternion);
    const entry = at('entrance'), exit = at('exit');
    this.places['shipyard'] = { pos: pos.clone().addScaledVector(fwd, 320), radius: 420 };
    this.places['shipyard-entrance'] = { pos: entry, radius: 40 };
    this.places['shipyard-near'] = { pos: entry.clone().addScaledVector(fwd, -300).add(new THREE.Vector3(0, 40, 0)), radius: 120 };
    this.places['shipyard-exit'] = { pos: exit, radius: 70 };
    this.places['shipyard-guards'] = { pos: exit.clone().addScaledVector(fwd, 260).add(new THREE.Vector3(0, 80, 0)), radius: 200 };
    const doors: THREE.Vector3[] = [];
    for (const k of [1, 2, 3, 4]) {
      const p = at(`porta${k}`);
      this.places[`shipyard-door${k}`] = { pos: p, radius: 10 };
      // L'anell, just davant de la comporta (es veu abans d'arribar-hi).
      doors.push(p.clone().addScaledVector(fwd, -5));
    }
    const route = new Route('shipyard', doors, 7);
    s.add(route.group);
    this.routes[route.id] = route;
    // Els blancs: el centre de la peça, una mica cap a dins del túnel (perquè els trets hi arribin abans de la paret).
    const centre = pos.clone().addScaledVector(fwd, 320);
    for (const o of markers(d, 'blanc_')) {
      const nameText = o.name.replace(/^blanc_/, '').replace(/\.\d+$/, '');
      const p = o.getWorldPosition(new THREE.Vector3());
      const cap = centre.clone().sub(p).projectOnPlane(fwd).normalize();
      const id = `shipyard-${nameText}`;
      this.places[id] = { pos: nameText.startsWith('hangar') ? p.clone().addScaledVector(cap, 3) : p, radius: 30 };
      this.modelTargets[id] = { objs: [o], solid, crash: nameText === 'compressor' ? 'col_compressor' : undefined };
    }
    for (const k of [1, 3]) {
      const l = new THREE.PointLight('#ffc89a', 900, 320, 1.4);
      l.position.copy(at(`llum${k}`)).addScaledVector(fwd, -60);
      s.add(l);
    }
  }

  /**
   * Una estació de la Junta (el model de l'Estació Rovell): el moll amb tres plataformes i els llocs `<id>-pad1..3`,
   * `<id>-mouth`, `<id>-near`, `<id>-outside` i `<id>` (el centre). La boca del moll mira cap a `watch`.
   */
  private station(id: string, pos: THREE.Vector3, mira: THREE.Vector3): { mouth: THREE.Vector3; fwd: THREE.Vector3 } | null {
    this.places[id] = { pos: pos.clone(), radius: 450 };
    const est = instance('station');
    if (!est) return null;
    const s = this.scene;
    est.position.copy(pos);
    est.lookAt(mira);
    est.rotateY(Math.PI);
    s.add(est);
    est.updateMatrixWorld(true);
    // El rètol: ROVELL o MOLL 7.
    const nameText = est.getObjectByName('nom'), name7 = est.getObjectByName('nom_moll7');
    if (nameText) nameText.visible = id !== 'moll7';
    if (name7) name7.visible = id === 'moll7';
    const ring = est.getObjectByName('anell');
    if (ring) this.stationRings.push(ring);
    this.solids.push(new Solid(id, est));
    const at = (n: string) => markers(est, n)[0]?.getWorldPosition(new THREE.Vector3()) ?? pos.clone();
    const mouth = at('boca_moll');
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(est.quaternion);
    for (const k of [1, 2, 3]) {
      this.places[`${id}-pad${k}`] = { pos: at(`pad${k}`), radius: 6 };
      this.pads[`${id}-pad${k}`] = pad(markers(est, `pad${k}`)[0], at(`pad${k}`));
    }
    this.places[`${id}-mouth`] = { pos: mouth, radius: 30 };
    // Les llums de dins del moll (les del model fan llum però no il·luminen).
    for (const k of [20, 62]) {
      const l = new THREE.PointLight('#e8f2ff', 650, 170, 1.6);
      l.position.copy(mouth).addScaledVector(fwd, -k).add(new THREE.Vector3(0, 12, 0));
      s.add(l);
    }
    this.places[`${id}-near`] = { pos: mouth.clone().addScaledVector(fwd, 420), radius: 160 };
    this.places[`${id}-outside`] = { pos: mouth.clone().addScaledVector(fwd, 240), radius: 70 };
    return { mouth, fwd };
  }

  /**
   * Els núvols i l'aire de les llunes segons les missions fetes. La Lluna Tèbia: sense núvols i amb poc aire fins que
   * s'obren les vàlvules de la Draga (`draga`), i encara més després de la Tortuga (`tortoise-air`). La Lluna Gris:
   * res fins que s'apaga la gola (`maw`).
   */
  rainState(done: string[]) {
    const draga = done.includes('draga'), maw = done.includes('maw');
    const tebia = draga ? (done.includes('tortoise-air') ? 0.9 : 0.7) : 0;
    this.airTebiaForce = draga ? 1 : 0.55;
    this.setClouds(this.cloudsTebia, tebia);
    this.setClouds(this.cloudsGris, maw ? 0.75 : 0);
    this.airGris.visible = maw;
  }

  private setClouds(m: THREE.Mesh, opacity: number) {
    (m.material as THREE.MeshStandardMaterial).opacity = opacity;
    m.visible = opacity > 0;
  }

  update(dt: number, t: number, camera: THREE.Camera) {
    this.stars.position.copy(camera.position);
    for (const f of Object.values(this.beacons)) f.update(dt, t);
    for (const r of Object.values(this.routes)) r.update(t);
    for (const p of Object.values(this.pieces)) if (p.group.visible) p.update(dt);
    this.helix.rotation.y += dt * 0.004;
    for (const a of this.stationRings) a.rotation.y += dt * 0.05;
    for (const so of this.solids) if (so.id !== 'draga' && so.id !== 'beacon' && so.id !== 'shipyard') so.update();
    if (this.dragaMouth) (this.dragaMouth.material as THREE.MeshBasicMaterial).opacity = 0.12 + Math.sin(t * 3) * 0.04;
    for (const [o, w] of this.turning) o.rotation.y += dt * w;
    sunView.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
    const m = new THREE.Matrix4();
    for (const r of this.spin) {
      r.q.multiply(r.dq.clone().slerp(new THREE.Quaternion(), 1 - dt));
      r.mesh.setMatrixAt(r.i, m.compose(r.pos, r.q, r.sc));
    }
    for (const mesh of this.rockMeshes) mesh.instanceMatrix.needsUpdate = true;
    (this.air.material as THREE.ShaderMaterial).uniforms.uForca!.value = (1.05 + Math.sin(t * 0.7) * 0.25) * this.airTebiaForce;
    if (this.dragaExhaust?.visible) (this.dragaExhaust.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.sin(t * 2.2 + 1) * 0.02;
    (this.airBeam.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 5) * 0.05;
    const c = camera.position, d = this.dustPos;
    for (let i = 0; i < d.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const ck = k === 0 ? c.x : k === 1 ? c.y : c.z;
        let val = d[i + k]!;
        if (val - ck > 150) val -= 300;
        else if (val - ck < -150) val += 300;
        d[i + k] = val;
      }
    }
    this.dust.geometry.attributes.position!.needsUpdate = true;
  }
}
