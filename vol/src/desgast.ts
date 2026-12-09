// El desgast de les naus: brutícia, ratlles del vol, sutge dels motors, pintura descolorida pel sol, morro cremat per la
// radiació i pintura saltada. Tot procedural, al shader, en l'espai del model (no cal UV, i el desgast queda enganxat a
// la nau encara que giri o s'escali). El fa `weather` en carregar cada model (models.ts).
import * as THREE from 'three';

/** Materials que no es gasten: llums, flames, vidres, pantalles. */
const SKIP = /flama|llum|guia_seq|vidre|finestra|^ull$|bombetes|kessel_anunci|aire_robat|tira_llum/;
/** Materials de metall nu (no tenen pintura per descolorir ni per saltar). */
const METAL = /^(acer|fosc|junta|ferro|rovell.*|negre_moll|formigo|terra_moll|placa)$/;
/** Models que no volen: no tenen ratlles de vol ni sutge de motor. */
const STATIC = new Set(['station', 'beacon', 'shipyard', 'tower']);

const HEAD = /* glsl */ `
uniform float uWFreq;
uniform float uWPaint;
uniform float uWFlight;
uniform vec2 uWZ;
varying vec3 vWObj;
varying vec3 vWN;
float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float wFbm(vec3 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 4; k++) { s += a * wNoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s / 0.9375; }
`;

// Després de <color_fragment>: canvia diffuseColor i deixa wRough i wChip per a la rugositat i el metall.
const COLOR = /* glsl */ `
  vec3 wP = vWObj * uWFreq;
  vec3 wN = normalize(vWN);
  // 0 al morro (-z), 1 a la cua (+z), on surten els motors.
  float wZ = clamp((vWObj.z - uWZ.x) / max(uWZ.y - uWZ.x, 0.001), 0.0, 1.0);
  vec3 wC = diffuseColor.rgb;
  float wLum = dot(wC, vec3(0.299, 0.587, 0.114));
  float wMott = wFbm(wP * 0.8);

  // El sol: la pintura perd color i es torna calcària, més a les cares de dalt.
  float wUp = clamp(wN.y * 0.5 + 0.5, 0.0, 1.0);
  float wBleach = clamp(uWPaint * (0.2 + 0.4 * wUp) * (0.4 + 0.8 * wMott), 0.0, 0.6);
  vec3 wFaded = mix(vec3(wLum), wC, 0.4) * 1.04 + vec3(0.045, 0.04, 0.03);
  wC = mix(wC, wFaded, wBleach);

  // Brutícia: taques grans i gra fi.
  // Taques de to grans (la pintura no envelleix igual a tot arreu).
  wC *= 0.86 + 0.22 * wMott;
  float wGrime = smoothstep(0.3, 0.8, wFbm(wP * 1.4 + 3.0)) * 0.42 + (wNoise(wP * 13.0) - 0.5) * 0.1;
  wC = mix(wC, wC * vec3(0.78, 0.72, 0.64), clamp(wGrime * 1.6, 0.0, 1.0));

  // Ratlles del vol: soroll estirat al llarg de la nau, més cap a la cua i a les cares que el vent llepa.
  float wSt = wFbm(vec3(wP.x * 6.0, wP.y * 6.0, wP.z * 0.22));
  float wStreak = uWFlight * smoothstep(0.42, 0.72, wSt) * (0.35 + 0.65 * wZ) * (1.0 - 0.75 * abs(wN.z));
  wC = mix(wC, wC * vec3(0.42, 0.38, 0.34), wStreak * 0.85);

  // Sutge dels motors a la cua.
  float wSoot = uWFlight * smoothstep(0.5, 1.0, wZ) * (0.6 + 0.6 * wFbm(vec3(wP.x * 5.0, wP.y * 5.0, wP.z * 0.5)));
  wC = mix(wC, vec3(0.07, 0.06, 0.06), clamp(wSoot * 0.7, 0.0, 1.0));

  // Cremat per la radiació: el morro i les cares que miren endavant (i al sol), amb el color del metall escalfat,
  // de palla a bronze i a violeta.
  float wFront = (uWFlight * smoothstep(0.45, 0.0, wZ) * 0.6 + clamp(-wN.z, 0.0, 1.0) * 0.5 * uWFlight + wUp * 0.25);
  float wBurn = clamp(wFront * smoothstep(0.2, 0.75, wFbm(wP * 2.1 + 11.0) + wFront * 0.25), 0.0, 1.0);
  vec3 wHeat = mix(vec3(1.0, 0.8, 0.52), vec3(0.62, 0.5, 0.72), smoothstep(0.35, 0.95, wBurn));
  wC = mix(wC, wC * wHeat * 0.82, wBurn * 0.8);

  // Pintura saltada: escates on surt el metall de sota, més on el vent i la radiació piquen.
  float wChipN = wNoise(wP * 8.0 + 5.0) * 0.6 + wNoise(wP * 21.0) * 0.4;
  // Les escates fan colles: una zona gastada (on n'hi ha moltes) i la resta gairebé neta.
  float wZone = smoothstep(0.5, 0.75, wFbm(wP * 0.9 + 7.0) + wFront * 0.15);
  float wChip = uWPaint * smoothstep(0.8, 0.83, wChipN + wZone * 0.22 - 0.06);
  wC = mix(wC, vec3(0.36, 0.355, 0.35) * (0.75 + 0.5 * wNoise(wP * 45.0)), wChip);

  diffuseColor.rgb = wC;
  float wRough = wGrime * 0.8 + wSoot * 0.3 + wStreak * 0.2 + wBleach * 0.25 - wChip * 0.35;
`;

/** Prepara el desgast d'un model acabat de carregar: atributs en l'espai del model i el shader als seus materials. */
export function weather(name: string, scene: THREE.Object3D) {
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()).length();
  // Les naus fan uns 12 de llarg: el desgast es fa més gran amb el model, però no tant com el model.
  const freq = 1 / Math.sqrt(Math.max(size, 12) / 12);
  const flight = STATIC.has(name) ? 0 : 1;
  const zRange = new THREE.Vector2(box.min.z, box.max.z);

  const done = new Map<THREE.BufferGeometry, THREE.Matrix4>();
  const nm = new THREE.Matrix3();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[];
    if (!mats.some((m) => m && 'roughness' in m && !SKIP.test(m.name))) return;
    // Una geometria compartida per nodes amb transformacions diferents necessita la seva còpia.
    const seen = done.get(mesh.geometry);
    if (seen && !seen.equals(mesh.matrixWorld)) mesh.geometry = mesh.geometry.clone();
    else if (seen) return;
    done.set(mesh.geometry, mesh.matrixWorld.clone());
    const geo = mesh.geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position, nor = geo.attributes.normal;
    const ap = new Float32Array(pos.count * 3), an = new Float32Array(pos.count * 3);
    nm.getNormalMatrix(mesh.matrixWorld);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      v.toArray(ap, i * 3);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      v.toArray(an, i * 3);
    }
    geo.setAttribute('aWObj', new THREE.BufferAttribute(ap, 3));
    geo.setAttribute('aWN', new THREE.BufferAttribute(an, 3));
  });

  const seenMat = new Set<THREE.Material>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.attributes.aWObj) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
      if (!m || seenMat.has(m) || !('roughness' in m) || SKIP.test(m.name)) continue;
      seenMat.add(m);
      applyWeather(m, { freq, paint: METAL.test(m.name) ? 0 : 1, flight, z: zRange });
    }
  });
}

interface WeatherParams {
  freq: number;
  paint: number;
  flight: number;
  z: THREE.Vector2;
}

function applyWeather(m: THREE.MeshStandardMaterial, p: WeatherParams) {
  m.userData.weather = p;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWFreq = { value: p.freq };
    sh.uniforms.uWPaint = { value: p.paint };
    sh.uniforms.uWFlight = { value: p.flight };
    sh.uniforms.uWZ = { value: p.z };
    sh.vertexShader = `attribute vec3 aWObj;\nattribute vec3 aWN;\nvarying vec3 vWObj;\nvarying vec3 vWN;\n${sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n\tvWObj = aWObj;\n\tvWN = aWN;',
    )}`;
    sh.fragmentShader = `${HEAD}\n${sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = clamp(roughnessFactor + wRough * 0.6, 0.2, 1.0);')}`;
  };
  m.customProgramCacheKey = () => 'desgast';
}

/** Un material clonat (amb `clone()`) perd el desgast: aquest l'hi torna, si l'original en tenia. */
export function keepWeather(src: THREE.Material, copy: THREE.Material) {
  const p = src.userData.weather as WeatherParams | undefined;
  if (p) applyWeather(copy as THREE.MeshStandardMaterial, p);
}
