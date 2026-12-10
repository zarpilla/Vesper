---
name: blender
description: Referències de Blender (materials PBR, UV i baking, exportació glTF, llums, càmeres, render Cycles) per als scripts de Vesper a models/blender/ i intro/blender/. Fes-la servir quan s'escriu o es retoca un model, un material, un bake, l'exportació a .glb o un pla de la intro.
---

# Blender a Vesper

A Vesper, Blender sempre es fa servir **sense obrir-lo**, amb scripts del repo (Blender 5.2.5):

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P models/blender/<model>.py -- [--render]
    intro/blender/render_tot.sh        # els plans de la intro (hores de GPU)

- Peces comunes dels models: `models/blender/comu.py` (marques `sortida*`, `cano*`, `col_*`, `pad*`…, materials amb nom que toca el joc, AO cuit a colors de vèrtex, exportació glTF).
- Peces comunes de la intro: `intro/blender/intro_comu.py`.
- Estil: art realista, siluetes; res de pixel art ni de ninots d'argila (persones: Rocketbox).

Mira aquests fitxers abans que les referències: el que ja hi ha fet mana.

## Referències (`referencies/`)

Copiades de [cc-blender-skill](https://github.com/RobLe3/cc-blender-skill) (MIT, `referencies/LICENSE-cc-blender-skill`), commit a2634b5. Són genèriques i en anglès; llegeix només la que toca:

| Fitxer | Quan |
|---|---|
| `materials.md` | Valors PBR del Principled BSDF (metalls, vidre, plàstic, pell) |
| `uv-i-baking.md` | Desplegar UV, densitat de texels, cuinar mapes (AO, normals, ORM) |
| `exportacio.md` | Exportació a glTF/GLB per a Three.js |
| `llums.md` | Il·luminació dels plans de la intro i dels renders dels models |
| `cameres.md` | Objectius, profunditat de camp, composició, càmeres animades |
| `render.md` | Cycles: mostres, denoising, rebots, rendiment, seqüències PNG |

## Errors coneguts de les referències (Blender 5.2)

- **`materials.md`**: les receptes ràpides fan `mat.metallic`, `mat.diffuse_color` i `mat.roughness`, que són els valors de la *vista*, no del shader. Cal posar-los al node: `bsdf.inputs['Base Color' | 'Metallic' | 'Roughness'].default_value`. La recepta de les ulleres (Metallic 0,8) contradiu la regla de la mateixa pàgina (0 o 1).
- **`materials.md`, `exportacio.md`**: el glTF només treu bé el Principled BSDF amb valors o imatges; els nodes procedurals es perden si no es cuinen. Al joc, els models fan servir colors plans i AO a colors de vèrtex (`comu.py`), no textures.
- **`render.md`**: la secció d'EEVEE és d'abans de la 4.2. `BLENDER_EEVEE_NEXT` ja no existeix a la 5.x (és `BLENDER_EEVEE`), i `use_bloom`, `use_ssr`, `use_gtao`, `shadow_cube_size` i `shadow_cascade_size` ja no hi són. La part de Cycles sí que val.
- **`uv-i-baking.md`**: l'ORM empaquetat val per al glTF (el `metallicRoughnessTexture` llegeix G i B; l'oclusió, R), però a Vesper l'AO es cuina a colors de vèrtex i no cal UV.
- Els codis tipus `bpy.data.objects['GEO-character']` i els noms `MAT-…`, `LGT-…` són d'exemple; a Vesper els noms són en català i alguns els llegeix el joc (vegeu `comu.py`).
