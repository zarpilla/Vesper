/**
 * El retall per distància (pel mòbil, sobretot): el que és tan lluny que a la pantalla faria menys d'un píxel no es
 * dibuixa. El món fa desenes de km i té milers de peces (les estacions, la drassana, els fars, les troballes, cada nau
 * en són desenes...): sense això, tot el que queda davant de la càmera es dibuixa encara que no se'n vegi res, i cada
 * peça és una crida a la GPU (a «barrier», unes 1.700 per fotograma; amb el retall, unes 400).
 *
 * Es fa dins del mateix test de three.js que mira si una peça és dins del camp de visió (`Frustum.intersectsObject`), i
 * només mentre es pinta l'escena amb `farCull`: va peça a peça, també amb les que es mouen, i no toca `visible`. Només
 * les malles: els sprites (els halos dels llums, que s'han de veure de lluny), els punts i les línies, no.
 */
import * as THREE from 'three';

/** El radi mínim a la pantalla, en píxels, perquè una peça es dibuixi (mig píxel de radi: un de diàmetre). */
const MIN_PX = 0.5;

/** Per comparar (proves): `?retall=0` l'apaga. */
export const farCullOn = { on: new URLSearchParams(location.search).get('retall') !== '0' };
if (import.meta.env.DEV) (window as unknown as { __retall: typeof farCullOn }).__retall = farCullOn;

let on = false;
/** Els píxels de radi a la pantalla d'una cosa de radi 1 a distància 1 (vegeu `farCull`). */
let pxPerUnit = 0;
const eye = new THREE.Vector3();
const centre = new THREE.Vector3();

const inFrustum = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (this: THREE.Frustum, object: THREE.Object3D): boolean {
  if (!inFrustum.call(this, object)) return false;
  if (!on || !(object as THREE.Mesh).isMesh) return true;
  // (el test de dalt ja ha calculat l'esfera: la de la malla instanciada, o la de la geometria)
  const o = object as THREE.Mesh & { boundingSphere?: THREE.Sphere | null };
  const s = o.boundingSphere ?? o.geometry.boundingSphere;
  if (!s) return true;
  const r = s.radius * object.matrixWorld.getMaxScaleOnAxis();
  return r * pxPerUnit >= MIN_PX * centre.copy(s.center).applyMatrix4(object.matrixWorld).distanceTo(eye);
};

/** Fa `draw` (el render de l'escena) amb el retall per distància; `height`, l'alçada en píxels del que es pinta. */
export function farCull(camera: THREE.Camera, height: number, draw: () => void) {
  const cam = camera as THREE.PerspectiveCamera;
  if (!farCullOn.on || !cam.isPerspectiveCamera || height <= 0) return draw();
  cam.updateMatrixWorld();
  eye.setFromMatrixPosition(cam.matrixWorld);
  pxPerUnit = (height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) * cam.zoom;
  on = true;
  try {
    draw();
  } finally {
    on = false;
  }
}
