/**
 * El primer dibuix de cada shader: encara que `compileAsync` ja l'hagi compilat, alguns controladors (el de les Intel, a
 * Linux) no l'acaben fins que es dibuixa de debò, i allò atura un fotograma (60 ms i més) quan, volant, surt a la vista la
 * primera peça que el fa servir. Aquí, amb el menú obert, es dibuixa una còpia d'una peça per shader, a mida zero i fora de la vista: la GPU
 * fa tota la feina i no es pinta cap píxel.
 */
import * as THREE from 'three';

type Drawn = THREE.Object3D & { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] };

/** Una peça de `scene` (també de les amagades) per a cada shader i manera de pintar-lo. Amb els shaders ja compilats. */
export function onePerShader(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Object3D[] {
  const ids = new Map<unknown, number>(), seen = new Set<string>(), out: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const { geometry, material } = o as Drawn;
    if (!geometry || !material || !geometry.attributes.position?.count) return;
    let fresh = false;
    for (const m of [material].flat()) {
      const program = (renderer.properties.get(m) as { currentProgram?: unknown }).currentProgram;
      if (!program || !m.visible) continue;
      if (!ids.has(program)) ids.set(program, ids.size);
      const key = [ids.get(program), o.type, m.transparent, m.blending, m.side, m.depthWrite, m.depthTest].join();
      if (!seen.has(key)) fresh = !!seen.add(key);
    }
    if (fresh) out.push(o);
  });
  return out;
}

/** Posa a `scene` una còpia de `o` a mida zero, perquè la dibuixi el pròxim `render`. Torna com treure-la. */
export function drawUnseen(scene: THREE.Scene, o: THREE.Object3D): () => void {
  const copy = o.clone(false);
  copy.visible = true;
  copy.frustumCulled = false;
  // (i molt lluny, fora del que veu la càmera: els punts es pinten encara que l'escala sigui zero)
  copy.position.set(0, 1e7, 0);
  copy.scale.setScalar(0);
  scene.add(copy);
  return () => {
    scene.remove(copy);
    // (la geometria i els materials són els de la peça; de la còpia només ho són les matrius de les instàncies)
    if (copy instanceof THREE.InstancedMesh) copy.dispose();
  };
}
