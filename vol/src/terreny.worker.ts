/**
 * Fa el terreny d'una superfície en un altre fil (vegeu terreny.ts i `TerrainPrep`, a superficie.ts): rep el planeta i
 * si hi ha núvols, i torna les dades de la malla (sense copiar-les: es transfereixen).
 */
import * as THREE from 'three';
import { buildTerrain } from './terreny';

export interface TerrainAsk {
  id: number;
  planet: string;
  clouds: boolean;
}
export interface TerrainDone {
  id: number;
  planet: string;
  wet: boolean;
  heights: Float32Array;
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  uv: Float32Array;
  index: Uint32Array | Uint16Array;
}

self.onmessage = (e: MessageEvent<TerrainAsk>) => {
  const { id, planet, clouds } = e.data;
  const { geo, heights, wet } = buildTerrain(planet, clouds);
  const a = (name: string) => (geo.getAttribute(name) as THREE.BufferAttribute).array as Float32Array;
  const done: TerrainDone = { id, planet, wet, heights, position: a('position'), normal: a('normal'), color: a('color'), uv: a('uv'), index: geo.index!.array as Uint32Array };
  (self as unknown as Worker).postMessage(done, [heights.buffer, done.position.buffer, done.normal.buffer, done.color.buffer, done.uv.buffer, done.index.buffer]);
};
