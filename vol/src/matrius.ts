/**
 * Les matrius de les peces que no es mouen: three.js torna a calcular, a cada fotograma, la matriu de totes les peces de
 * l'escena (al món, unes 7.000), i gairebé totes són quietes. Aquí, cada peça recorda la posició, el gir i l'escala de
 * l'última vegada, i només es calcula si han canviat o si s'ha mogut el que la porta. No cal marcar quines són estàtiques:
 * el que gira o es mou es continua calculant sol, i el resultat és el mateix que el de three.js.
 *
 * I les branques amagades (les rutes, les troballes que encara no toquen: més de la meitat de les peces) no es miren: es
 * calculen quan es tornen a veure. És d'on surt gairebé tot el guany. Qui necessiti la matriu d'una peça amagada, que
 * l'actualitzi (`getWorldPosition` ja ho fa) o la marqui amb `alwaysFresh`, com els sòlids, que hi llegeixen els xocs.
 *
 * El joc també demana matrius pel seu compte (`updateMatrixWorld`, `getWorldPosition`), de vegades amb la peça posada un
 * moment en un altre lloc: per això també es mira que la matriu del món sigui la que es va deixar.
 */
import * as THREE from 'three';

/** El que es recorda d'una peça: el pare, i la posició (0-2), el gir (3-6), l'escala (7-9) i la matriu del món (10-21). */
interface Last {
  parent: THREE.Object3D | null;
  v: Float64Array;
  /** Era amagada, i no s'ha mirat: quan es torni a veure, es calcula tota. */
  stale: boolean;
}
type Piece = THREE.Object3D & { lastMatrix?: Last };

/** Els sòlids (world.ts): les seves caixes de xoc es llegeixen encara que no es vegin, i sempre han d'estar al dia. */
const solids = new WeakSet<THREE.Object3D>();
export function alwaysFresh(o: THREE.Object3D) {
  solids.add(o);
}

const stock = THREE.Object3D.prototype.updateMatrixWorld;

/** Per comparar (proves): `?matrius=0` ho deixa com ho fa three.js. */
const option = { on: new URLSearchParams(location.search).get('matrius') !== '0' };
if (import.meta.env.DEV) (window as unknown as { __matrius: typeof option }).__matrius = option;

function same(o: THREE.Object3D, v: Float64Array): boolean {
  const p = o.position, q = o.quaternion, s = o.scale, e = o.matrixWorld.elements;
  return (
    p.x === v[0] && p.y === v[1] && p.z === v[2] &&
    q.x === v[3] && q.y === v[4] && q.z === v[5] && q.w === v[6] &&
    s.x === v[7] && s.y === v[8] && s.z === v[9] &&
    e[12] === v[10] && e[13] === v[11] && e[14] === v[12] &&
    e[0] === v[13] && e[1] === v[14] && e[2] === v[15] &&
    e[4] === v[16] && e[5] === v[17] && e[6] === v[18] &&
    e[8] === v[19] && e[9] === v[20] && e[10] === v[21]
  );
}

function keep(o: THREE.Object3D, v: Float64Array) {
  const p = o.position, q = o.quaternion, s = o.scale, e = o.matrixWorld.elements;
  v[0] = p.x; v[1] = p.y; v[2] = p.z;
  v[3] = q.x; v[4] = q.y; v[5] = q.z; v[6] = q.w;
  v[7] = s.x; v[8] = s.y; v[9] = s.z;
  v[10] = e[12]!; v[11] = e[13]!; v[12] = e[14]!;
  v[13] = e[0]!; v[14] = e[1]!; v[15] = e[2]!;
  v[16] = e[4]!; v[17] = e[5]!; v[18] = e[6]!;
  v[19] = e[8]!; v[20] = e[9]!; v[21] = e[10]!;
}

/** `moved`: el que la porta s'ha mogut (i ella també, doncs). `skip`: les amagades se salten (dins dels sòlids, no). */
function walk(o: Piece, moved: boolean, skip: boolean) {
  // (la primera vegada, sí que es calculen)
  if (skip && !o.visible && o.lastMatrix && !solids.has(o)) {
    o.lastMatrix.stale = true;
    return;
  }
  // (les que tenen una manera pròpia, com les càmeres, o que porten la matriu a mà: com sempre)
  if (o.updateMatrixWorld !== stock || !o.matrixAutoUpdate || !o.matrixWorldAutoUpdate) {
    o.updateMatrixWorld(true);
    return;
  }
  const last = (o.lastMatrix ??= { parent: null, v: new Float64Array(22), stale: false });
  if (moved || last.stale || last.parent !== o.parent || !same(o, last.v)) {
    o.updateMatrix();
    o.matrixWorld.multiplyMatrices(o.parent!.matrixWorld, o.matrix);
    o.matrixWorldNeedsUpdate = false;
    last.parent = o.parent;
    last.stale = false;
    keep(o, last.v);
    moved = true;
  }
  const c = o.children;
  if (c.length && skip && solids.has(o)) skip = false;
  for (let i = 0; i < c.length; i++) walk(c[i]!, moved, skip);
}

/** Fa que `scene` (que és quieta, a l'origen) només calculi les matrius del que ha canviat. */
export function lazyMatrices(scene: THREE.Scene) {
  scene.updateMatrixWorld = function (force?: boolean) {
    if (!option.on || force) return stock.call(this, force);
    const c = this.children;
    for (let i = 0; i < c.length; i++) walk(c[i]!, false, true);
  };
}
