// Comprimeix els models (.glb) en compilar (`vite build`); en desenvolupament es fan servir tal com surten de Blender.
//
// Només el que no canvia res que el joc llegeixi: les posicions queden exactes (float) i els nodes, els noms, les
// transformacions, les caixes de xoc (col_*) i els materials no es toquen. Es reordenen els vèrtexs (perquè es comprimeixin
// millor), les normals, els colors i les UV passen a enters (KHR_mesh_quantization; error ≤0,002: les normals, a 16 bits,
// no a 8, que es notaria als reflexos del metall) i tot es comprimeix amb EXT_meshopt_compression. El joc ho descomprimeix
// amb el MeshoptDecoder de three (models.ts). Els models passen d'uns 12,6 MB a uns 7,2 MB (amb gzip: 3,9 → 3,3 MB).
import type { Plugin } from 'vite';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

export function comprimeixGlb(): Plugin {
  const io = MeshoptEncoder.ready.then(() =>
    new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }),
  );
  let abans = 0;
  let despres = 0;
  return {
    name: 'vesper-comprimeix-glb',
    apply: 'build',
    enforce: 'pre',
    // `import url from '….glb?url'`: el fitxer s'emet ja comprimit, i el hash del nom és el del fitxer comprimit.
    async load(id) {
      const [file, query] = id.split('?');
      if (!file!.endsWith('.glb') || query !== 'url') return null;
      const source = await readFile(file!);
      const doc = await (await io).readBinary(source);
      doc.setLogger(new Logger(Logger.Verbosity.WARN));
      await doc.transform(
        reorder({ encoder: MeshoptEncoder }),
        quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_\d+|COLOR_\d+)$/, quantizeNormal: 10 }),
      );
      doc.createExtension(KHRMeshQuantization).setRequired(true);
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
      const out = await (await io).writeBinary(doc);
      abans += source.length;
      despres += out.length;
      const ref = this.emitFile({ type: 'asset', name: basename(file!), source: out });
      return `export default import.meta.ROLLUP_FILE_URL_${ref};`;
    },
    buildEnd() {
      if (abans) this.info(`models: ${(abans / 1e6).toFixed(1)} MB → ${(despres / 1e6).toFixed(1)} MB`);
    },
  };
}
