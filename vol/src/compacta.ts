/**
 * El que costa dibuixar els llocs grossos (la Fira, el Cementiri, la Comptadoria...): estan fets de centenars de peces
 * soltes, i cada peça és una crida de dibuix encara que sigui a 30 km. Aquí:
 *  - `compact`: les peces quietes d'un grup es fonen en una malla per material (el color de cada una va als vèrtexs);
 *  - `detailOf`: les llumetes petites i la gent, en un grup a part que només es dibuixa de prop;
 *  - `Lamp` i `LampPool`: els llums de punt. A Three.js cada llum de l'escena es calcula a cada píxel de tot, per lluny que
 *    sigui. N'hi ha uns quants de fixos (`POOL`), que es posen als llocs més propers; el nombre no canvia mai (si
 *    canviés, es recompilarien tots els shaders i el joc faria una estrebada).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { keepWeather } from './desgast';
import { tintOf } from './models';

const plain = THREE.Object3D.prototype.onBeforeRender;

/** Un atribut en coma flotant (els dels models comprimits són enters normalitzats, i poden anar barrejats). */
function floats(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const n = a.itemSize, out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = a.getComponent(i, k);
  return new THREE.BufferAttribute(out, n);
}

/** Amb què es fon: el material que fa de base, i el color que ha de portar cada vèrtex (null: el material tal com és). */
function family(m: THREE.Material): { key: string; base: THREE.Material; color: THREE.Color | null } {
  const tint = tintOf.get(m);
  if (tint) return { key: `t${tint.src.uuid}`, base: tint.src, color: tint.color };
  const s = m as THREE.MeshStandardMaterial;
  if (s.userData.live || s.userData.weather || s.map || s.vertexColors || !s.color) return { key: m.uuid, base: m, color: null };
  if (s.isMeshStandardMaterial && !s.normalMap && !s.roughnessMap && !s.emissiveMap)
    return { key: `s${s.roughness}|${s.metalness}|${s.flatShading}|${s.side}|${s.emissive.getHex()}|${s.emissiveIntensity}`, base: s, color: s.color };
  if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) return { key: `b${m.side}|${m.toneMapped}`, base: m, color: s.color };
  return { key: m.uuid, base: m, color: null };
}

/** Fon les peces quietes de `group`. Les que es mouen o canvien (`userData.live`, ella o un pare) es queden com eren. */
export function compact(group: THREE.Object3D) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const lots = new Map<string, { base: THREE.Material; tinted: boolean; geos: THREE.BufferGeometry[]; from: THREE.Mesh[] }>();
  const look = (o: THREE.Object3D) => {
    if (o.userData.live || !o.visible) return;
    for (const c of o.children) look(c);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    const m = mesh.material as THREE.Material;
    if (Array.isArray(m) || m.transparent || o.onBeforeRender !== plain) return;
    const matrix = inv.clone().multiply(o.matrixWorld);
    if (matrix.determinant() < 0) return;
    const src = mesh.geometry;
    const f = family(m);
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'aWObj', 'aWN']) if (src.attributes[name]) geo.setAttribute(name, floats(src.attributes[name]!));
    const count = geo.attributes.position!.count;
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    if (!geo.attributes.normal) geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    // (els models ja porten un color per vèrtex, que hi fa d'ombra: s'hi multiplica el de la peça)
    const shade = (m as THREE.MeshStandardMaterial).vertexColors ? src.attributes.color : undefined;
    if (f.color || shade) {
      const c = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) c[i * 3 + k] = (shade?.getComponent(i, k) ?? 1) * (f.color ? [f.color.r, f.color.g, f.color.b][k]! : 1);
      geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    geo.setIndex(src.index ? Array.from(src.index.array) : [...Array(count).keys()]);
    geo.applyMatrix4(matrix);
    const key = `${f.key}|${Object.keys(geo.attributes).join()}`;
    let lot = lots.get(key);
    if (!lot) lots.set(key, (lot = { base: f.base, tinted: !!f.color, geos: [], from: [] }));
    lot.geos.push(geo);
    lot.from.push(mesh);
  };
  look(group);
  for (const { base, tinted, geos, from } of lots.values()) {
    const geo = mergeGeometries(geos);
    if (!geo) continue;
    let m = base;
    if (tinted) {
      const c = base.clone() as THREE.MeshStandardMaterial;
      c.color.set('#ffffff');
      c.vertexColors = true;
      keepWeather(base, c);
      m = c;
    }
    const mesh = new THREE.Mesh(geo, m);
    group.add(mesh);
    for (const o of from) {
      // (les marques que penja d'una peça, com les caixes de xoc, s'hi queden)
      if (o.children.length) o.layers.disableAll();
      else o.removeFromParent();
    }
  }
}

/** Fins a quina distància es veuen les llumetes i la gent (més enllà fan menys d'un píxel o dos). */
const DETAIL_FAR = 4500;

/** Passa les llumetes petites i la gent de `group` (fills directes) a un grup a part, per amagar-lo de lluny. */
export function detailOf(group: THREE.Object3D, small = 14): THREE.Group {
  const d = new THREE.Group();
  for (const o of [...group.children]) if (((o as THREE.Sprite).isSprite && o.scale.x <= small) || o.userData.person) d.add(o);
  group.add(d);
  return d;
}
export function showDetail(d: { group: THREE.Object3D; centre: THREE.Vector3; radius: number }, camera: THREE.Vector3) {
  d.group.visible = camera.distanceTo(d.centre) < d.radius + DETAIL_FAR;
}

/** Un llum de punt: on és i com és. Qui il·lumina de debò és un dels de `LampPool`. */
export class Lamp extends THREE.Object3D {
  readonly color: THREE.Color;
  constructor(color: THREE.ColorRepresentation, public intensity: number, public distance: number, public decay = 2) {
    super();
    this.color = new THREE.Color(color);
    lamps.add(this);
  }
}
const lamps = new Set<Lamp>();

const POOL = 8;
export class LampPool {
  private readonly lights: THREE.PointLight[] = [];
  private wait = 0;
  private near: Lamp[] = [];

  constructor(public scene: THREE.Scene) {
    for (let i = 0; i < POOL; i++) {
      const l = new THREE.PointLight('#ffffff', 0, 1, 2);
      this.lights.push(l);
      scene.add(l);
    }
  }

  /** Els de l'escena que es veuen, del que toca més de prop al que menys. */
  private choose(camera: THREE.Vector3) {
    const p = new THREE.Vector3(), found: { l: Lamp; d: number }[] = [];
    for (const l of lamps) {
      let o: THREE.Object3D | null = l, shown = true;
      while (o.parent) {
        shown &&= o.visible;
        o = o.parent;
      }
      // (d'un model que ja no hi és: la Draga, quan canvia de lloc)
      if (o !== this.scene) {
        lamps.delete(l);
        continue;
      }
      if (shown && l.intensity > 0) found.push({ l, d: l.getWorldPosition(p).distanceTo(camera) - l.distance });
    }
    this.near = found.sort((a, b) => a.d - b.d).slice(0, POOL).map((x) => x.l);
  }

  update(camera: THREE.Vector3, dt: number) {
    if ((this.wait -= dt) <= 0) {
      this.wait = 0.25;
      this.choose(camera);
    }
    this.lights.forEach((light, i) => {
      const l = this.near[i];
      light.intensity = l?.intensity ?? 0;
      if (!l) return;
      l.getWorldPosition(light.position);
      light.color.copy(l.color);
      light.distance = l.distance;
      light.decay = l.decay;
    });
  }
}
