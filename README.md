Joc d'espai en 3D al sistema de **Vesper**, quatre anys després d'[Aigua Verne](../aigua-verne/README.md): Kessel S.A., amb
els diners dels inversors del Magnat, ha comprat els drets de l'aire; la seva Draga xucla l'aire de les llunes i apaga
els fars de la Junta. La jugadora és una pilot nova; l'Iri i la Vet volen
amb ella. Sense combat entre jugadors. La proposta sencera: [docs/idea-aire-kessel.html](docs/idea-aire-kessel.html).

Ara mateix és un **prototip** amb les deu missions de la temporada 1, «Respira», i vuit encàrrecs de les estacions.
**No disparem mai primer.** Les missions són de supervivència, de sabotatge contra la Draga i de fugir entre roques;
les guardes et disparen, però només si et veuen, i les roques i les naus paren els trets. Si una guarda t'ha
disparat, durant deu segons et pots defensar amb els canons (clic o `Espai`): una guarda tocada no explota, s'avaria
i se'n va. La Vespa té un fibló que apaga els motors uns segons, i es pot fer servir sempre. Algunes missions, però,
són **de disparar** (`armes`): els canons van lliures i hi ha coses de la Kessel per destruir (hangars, antenes, les
bombes i la gola de la Draga). A les màquines, mai a les persones.

**La temporada és un viatge, d'estació en estació.** Hi ha tres estacions de la Junta: el **Moll 7** (a l'òrbita de
Terra-2, la base, on comença tot), l'**Estació Rovell** (Ferrum) i el **far de Ferrum**. Quan hi aterres (sense
cap missió en marxa, el raig d'aproximació també t'hi porta), s'obre l'**hangar** ([hangar.ts](vol/src/hangar.ts)):
la nau en 3D damunt de la plataforma (al fons, un render de l'estació per dins), les teves naus, les que et deixa
l'estació, els mòduls, el **tauler** de missions d'aquella estació i el **simulador**. A sota, la **ràdio de
l'estació**: quan passa alguna cosa (arribes per primer cop, tornes d'una missió, la Kessel t'ha pres la nau), l'Iri,
la Vet o la gent de l'estació hi diuen dues o tres línies, i de vegades et donen a triar.
Acceptes una missió, t'enlaires i hi vas volant (el mapa, `Tab`, marca les estacions i quantes missions hi ha; el
creuer, `C`, fa els trajectes llargs). Si la missió demana una altra nau i l'estació en té, l'agafes allà; si no,
el tauler et diu on n'hi ha. La nau es queda on l'aterres. El **diari** (a l'hangar i al menú) les té totes: les
fetes (amb quina nau i quan), les que hi ha a cada estació i les que encara no.

Quan viatges lluny de les estacions (després de «Bombones»), la Kessel pot fer-te un **control**: tres guardes que et
cacen. Te'n lliures si t'amagues prou estona o aterres. Si et destrueixen, et **capturen la nau** (amb els mòduls):
la Junta et porta a l'estació més propera on tinguis una altra nau (o al Moll 7, amb una Gavina), i la recuperes
quan acabis una missió o pagant 80 ₡ a l'hangar.

La partida es guarda al navegador (`vesper.temporada`: missions, flota, inventari, diari; vegeu
[partida.ts](vol/src/partida.ts)). Amb `?missio=<id>` a l'adreça es prova una missió sola.

## La flota

A Vesper no hi ha botiga: **la Junta et deixa les naus** quan tens prou mèrit, i els **mòduls** es guanyen fent
missions (van a l'inventari i es posen a l'hangar, un per ranura). Les dades són a
[game/flota.json](game/flota.json) (classes i mòduls) i [game/estacions.json](game/estacions.json) (on n'hi ha i el
mèrit que cal); els comptes, a [flota.ts](vol/src/flota.ts).

| Nau | On | Què és | Sap fer |
|---|---|---|---|
| Gavina | Moll 7 | Polivalent: la de sempre | Remolc, canons |
| Falzia | Far | Ràpida, poc escut | Canons |
| Llavor | Far | Càpsula d'una plaça, molt àgil | Escletxes |
| Mussol (mèrit 5) | Far | Mat i fosca | Sigil: et veuen de més a prop; canons |
| Mula | Rovell | Càrrega: sis contenidors | Bodega gran |
| Cigonya (mèrit 2) | Rovell | Mèdica | Cura (l'escut de qui vola a prop), remolc |
| Escarabat (mèrit 3) | Rovell | Remolcador | Remolc fort (gairebé no frena), canons |
| Vespa (mèrit 6) | Moll 7 | La que pica | Fibló: apaga motors, no destrueix |
| Tortuga (mèrit 8) | Moll 7 | La nau gran: no cap a les plataformes, s'amarra a fora (`E`) | Bodega enorme, mànega |

Mòduls: motor afinat, turbo net, aletes fines, escut reflector, escut ràpid, buc doble, pintura mat (sigil), cable
fort (remolc), bodega de més i canons dobles. **Cada mòdul es veu a la nau** (a l'hangar i en vol): anells de menta
als motors, la flama verda del turbo, aletes de corall, la parabòlica de l'escut, dos condensadors, la placa del buc
doble, la pintura mat, el torn del cable, la caixa de la bodega i dos canons més (que també disparen); és
`decoraModuls` a [ships.ts](vol/src/ships.ts).

**Encàrrecs** (una per nau nova): *Aire en caixes* (Mula, Rovell), *Respiradors* (Cigonya, Rovell), *El dipòsit
perdut* (Escarabat, Rovell), *Correu urgent* (Falzia, far, contra rellotge), *Ulls a l'escull* (Mussol, far, sigil),
*Fibló* (Vespa, Moll 7, després de «El pas»), *La Tortuga* (Moll 7) i *Antenes* (far, amb canons: tres antenes de la Kessel damunt de
l'escull, després de la drassana).

- **1 · Quatre anys després** (`quatre-anys`): després de la intro, comença a l'hangar del Moll 7 de Terra-2, on, per
  la ràdio, tries l'indicatiu i la Vet et deixa una cosa «per si de cas». Després, seguir la Cantimplora pels anells
  del corredor de la Junta. *Girar i accelerar.*
- **2 · Per si de cas** (`per-si-de-cas`): sis peces per a la Vet entre les roques del cinturó, i acoblar-se a la
  mànega de repostatge de la Cantimplora, a poc a poc. *Precisió i frenar.*
- **3 · Bombones** (`bombones`): escortar la Juana mentre mesura l'aire de la Lluna Tèbia, amb l'Iri. Les guardes de la
  Draga us vigilen de prop però no ataquen, i la Kessel parla. *Quedar-se al lloc; mirar la Draga.*
- **4 · Sis** (`sis`): un dron avariat de la Draga demana auxili. Una decisió en ple vol (remolcar-lo o desmuntar-lo,
  i es guarda); les guardes el venen a buscar i cal amagar-se entre les roques. *Remolc, decisió, amagar-se.*
- **5 · Rovell** (`rovell`): passar pel corredor lent de l'Estació Rovell, aterrar a la plataforma 2 del moll,
  descarregar, sortir i acoblar-se a la Cantimplora, que vola en òrbita. *Atracar de debò.*
- **6 · El far de Ferrum** (`far-ferrum`): les xucladores es beuen la llum del far. Sense trets: t'hi acostes i els
  tapes l'embut (`E`), i les guardes et busquen. *Sabotatge i esquivar.*
- **7 · El pas** (`pas`, amb la Vespa): la Kessel ha posat una patrulla amb llanternes a l'escull de la Gris. Agafar
  la Vespa al Moll 7, apagar els motors de les tres guardes amb el fibló per l'esquena, travessar fins al mirador i
  tornar a la Cantimplora quan us descobreixen. *Presenta la Vespa i el fibló.*
- **8 · Vuit vàlvules** (`draga`): entrar per l'escull, esquivant les llanternes de les patrulles, obrir les vuit
  vàlvules dels dipòsits de la Draga, aterrar a l'hangar de les guardes, obrir la mestra i fugir entre les roques.
  *Sabotatge, sigil, fugida.*
- **9 · La drassana** (`drassana`, amb canons): la primera de disparar. Entrar al túnel de la drassana de la Kessel,
  passar per les obertures estretes de quatre comportes (anells petits), destruir els quatre hangars i el compressor,
  i fugir (el túnel amaga). *Precisió, punteria, fugida.*
- **10 · La gola** (`gola`, amb canons): passar l'escull, destruir les quatre bombes de la boca de la Draga i la gola
  (el raig que xucla la Lluna Gris s'apaga), fugir i acoblar-se a la Cantimplora. *El final de la temporada.*

> No és un joc de Benne. És Three.js + TypeScript + Vite, a `vol/`, amb les seves pròpies dependències. No surt als
> tests de l'arrel ni a `publica.yml`.

## Com s'hi juga

```bash
cd games/vesper/vol && npm install   # la primera vegada
npm run dev -w vesper                # des de l'arrel (o `npm run dev` dins vol/)
npm run build -w vesper              # vol/dist/, amb camins relatius (serveix per a itch.io)
```

| | Ratolí i teclat | Comandament | Pantalla tàctil |
|---|---|---|---|
| Apuntar | El ratolí: com més lluny del centre, més gira (`M` l'apaga) | Palanca esquerra | Un dit a la meitat esquerra |
| Rodolar | `A` `D` | Palanca dreta | — |
| Gas | `W` `S`, roda | `LB` `RB` | Fix |
| Turbo | Clic dret, `Maj` | `LT` | Botó «Turbo» |
| Activar | `E` | `A` | Botó «Activa» |
| Creuer | `C` | `Y` | Botó «Creuer» |
| Mapa | `Tab` | `Back` | Botó «Mapa» |
| Pausa | `Esc` | `Start` | Botó `II` |

`Y` inverteix l'eix vertical. Les fletxes també apunten. `N` apaga i encén el so.

## Què hi ha

- **Vol 3D lliure d'arcade** ([ships.ts](vol/src/ships.ts)): la nau gira sobre els tres eixos i la velocitat segueix el
  morro, amb una mica de lliscament. Turbo amb energia. Creuer a 700 per als viatges.
- **Mapa i radar** ([mapa.ts](vol/src/mapa.ts)): el mapa de tot el sistema (planetes, estacions, la Draga, on et
  criden) i un radar a la cantonada amb escala d'arrel quadrada (el que és a prop es veu bé, el que és lluny també hi surt).
- **Les cadires** de la missió: la jugadora, i l'Iri i la Vet com a bots. Un bot i una persona piloten igual (omplen
  uns `Controls`), així que una persona podrà ocupar la cadira d'un bot sense tocar la missió. La Vet et recarrega
  l'escut si vola a prop.
- **En Tomàs** (remolc): si et destrueixen, quedes en una càpsula, et remolca, i tornes amb la nau sencera.
- **La Draga**: xucladores (lentes i grosses, es beuen la llum del far; si les tapes, se'n van), guardes que et cacen
  (només disparen si et veuen; si et perden uns segons, et busquen i ho deixen córrer) i patrulles amb una llanterna:
  si t'enfoca, salta l'alarma. La Draga mateixa és un model sencer, amb l'hangar obert.
- **Aterrar i acoblar-se**: a les plataformes (la del far, el moll de l'Estació Rovell, l'hangar de la Draga) s'hi
  aterra amb el **raig d'aproximació**: quan la fase demana aterrar i ets a menys de 260 m, una columna de llum puja de
  la plataforma, la velocitat màxima baixa a mesura que t'hi acostes (sense turbo ni creuer), i si l'encares (i no hi ha
  res entremig) el raig t'hi estira. En tocar-la a poc a poc, la nau s'hi posa i s'hi queda fins que fas gas. Les
  missions que acaben en un far o una estació acaben aterrant-hi. La Cantimplora no et fica a dins: deixa anar una **mànega de repostatge** ([manega.ts](vol/src/manega.ts))
  amb una cistella, i cal ficar-hi el morro a poc a poc i alineat, aturada o en vol.
- **El so** ([so.ts](vol/src/so.ts)): tot sintetitzat amb Web Audio, sense fitxers. El motor segueix el gas i la
  velocitat; el turbo, el creuer i l'aire de la mànega tenen el seu so; quan una guarda et busca a prop, batega un to
  greu. I efectes: anells, peces, trets de les guardes (amb distància i costat), cops, xocs, alarma, el clic de la
  ràdio, les vàlvules, aterrar i acoblar-se.
- **La ràdio**: l'Iri, la Vet, en Tomàs i la Kessel, amb text (encara sense veus).
- **El món** ([world.ts](vol/src/world.ts)): Ferrum (amb les llums de les mines a la banda de nit), la Lluna Tèbia amb
  l'aire que se n'escapa cap a una xucladora mare, Hèlix amb els anells i la Lluna Gris, Terra-2 molt lluny, el far i el
  cinturó de roques (sis formes fetes amb soroll, que giren; fan mal si hi xoques). Les textures dels planetes les fa
  [models/planetes.py](models/planetes.py) (`npm run planetes -w vesper`, uns 20 segons): soroll 3D sobre l'esfera,
  cràters, bandes de gas i la tempesta d'Hèlix.

## Models 3D (Blender, fet per la IA)

Les naus es fan amb Blender **sense obrir-lo**: un programa en Python construeix el model i n'exporta un `.glb`.
No cal saber Blender, però sí tenir-lo a l'ordinador on es fan els models (per jugar, no cal: els `.glb` són al
repositori). Ara n'hi ha un de portable a `~/.local/opt/blender-5.2.5-linux-x64/` (si és en un altre lloc, `BLENDER=...`).

```bash
npm run models -w vesper              # tots els models
RENDER=1 npm run models -w vesper     # i també un render de cada un (models/<nom>-render.jpg, per a portades)
```

| Model | Programa | Al joc |
|---|---|---|
| La Gavina | [gavina.py](models/blender/gavina.py) | La teva nau, i la de l'Iri i la Vet (amb el corall del seu color) |
| Xucladora | [xucladora.py](models/blender/xucladora.py) | La nau grossa de la Draga, amb l'embut. En Sis (missió 4) és una de petita i grisa |
| Guarda | [guarda.py](models/blender/guarda.py) | El caça de la Draga |
| Far | [far.py](models/blender/far.py) | El far de Ferrum, amb l'anell que gira i la plataforma d'aterrar (`pad`) |
| La Cantimplora | [cantimplora.py](models/blender/cantimplora.py) | La nau de l'Iri i la Vet (les proporcions del model canònic d'Aigua Verne). A la missió 1, la guia; a les altres, la mànega de repostatge; i al hangar de Terra-2 |
| Estació Rovell | [estacio.py](models/blender/estacio.py) | L'estació de la Junta a l'òrbita de Ferrum (i el Moll 7 de Terra-2: el mateix model, amb el rètol `nom_moll7`): el pal, l'anell que gira i el moll amb tres plataformes (`pad1..3`, `boca_moll`) |
| La flota | [falzia.py](models/blender/falzia.py), [llavor.py](models/blender/llavor.py), [mussol.py](models/blender/mussol.py), [mula.py](models/blender/mula.py), [cigonya.py](models/blender/cigonya.py), [escarabat.py](models/blender/escarabat.py), [vespa.py](models/blender/vespa.py), [tortuga.py](models/blender/tortuga.py) | Les naus de la Junta que es poden pilotar (vegeu «La flota») |
| La Draga | [draga.py](models/blender/draga.py) | La nau gegant de la Kessel: la boca (i la `gola`, que es destrueix a la missió 10), els vuit dipòsits amb les vàlvules (`valvula1..8`), l'hangar de babord (`hangar`, `pad_hangar`, `valvula_mestra`) |
| La drassana | [drassana.py](models/blender/drassana.py) | On la Kessel fa les guardes (missió 9): un túnel tancat de 640 m amb quatre comportes estretes (`porta1..4`, l'obertura), quatre hangars a les parets i el compressor del fons (`blanc_hangar1..4`, `blanc_compressor`: es poden destruir), `entrada`, `sortida` i `llum*` |

Les peces comunes (paleta, bisells, booleans, perfils girats, tubs, rètols, l'ombra cuita als racons) són a
[comu.py](models/blender/comu.py). El joc les carrega a [models.ts](vol/src/models.ts) i hi busca unes **marques**
(objectes buits amb nom): `sortida*` (on posa la flama del motor), `cano*` (d'on surten els trets), `boca` (d'on surt el
raig de la xucladora), `anell` (el que gira al far) i `blanc_*` (una peça que es pot destruir: el món la lliga a un
lloc, i el joc l'amaga quan explota). També toca uns materials pel nom: `coral` (el color de cada pilot),
`far_llum` i `far_bombetes` (s'apaguen quan el far perd llum). Si un model no carrega, el joc fa servir les formes
simples d'abans.

**Xocs.** Els models grans (l'estació, la Draga) porten caixes i esferes de xoc buides: `col_*` (una caixa; l'escala
és la meitat de cada mida) i `colesf_*` (una esfera; l'escala és el radi), que es fan amb `xoc()` i `xocesf()` de
comu.py. El joc no hi deixa passar les naus, i també tallen la vista i els trets de les guardes.

## L'hangar: el fons, la ràdio, el simulador i els pedaços

- **El fons**: un render de cada estació per dins, 1920×1080, amb la plataforma buida a l'esquerra (`game/hangars/`;
  a [game/estacions.json](game/estacions.json), `fons` i `plataforma`, on és a la imatge, perquè la nau en 3D s'hi
  posi al damunt). El del Moll 7 és el pla `hangar` de [intro/blender/moll.py](intro/blender/moll.py); els de Rovell
  i el far, [intro/blender/hangars.py](intro/blender/hangars.py). Tots tres: `intro/blender/render_hangars.sh` (uns
  minuts cada un). Les persones hi són petites i fora de la plataforma.
- **La ràdio de l'estació** ([vol/src/converses.ts](vol/src/converses.ts), les dades a
  [game/converses.json](game/converses.json)): quan surt cada conversa (`quan`: `nova`, `feta`, `capturada`,
  `modul`, `pedac`; `on`, una estació; `obliga`, no t'enlaires fins que s'acaba) i els nodes: `linies` (`[qui,
  text]`, `null` és la narradora), `fixa` (valors a l'estat, `vesper.estat`), `opcions` (amb `si`, `va`, `fi`, i `fa`
  per demanar una cosa al joc) o `va`. Cada una surt un cop (es guarda a la partida), si no és `repeteix`.
- **El simulador**: reptes curts (`game/simulador/*.json`, missions amb `simulador: {or, plata, bronze, merit}`, en
  segons): anells, entre roques, atracar, la mànega i dianes. Hi vas directament des de l'hangar i en acabar hi
  tornes; no compten a la temporada. Es guarda el millor temps i la medalla, i l'or, el primer cop, dona mèrit. Els
  circuits són al món ([world.ts](vol/src/world.ts), `sim-*`). Es prova un repte sol amb `?missio=sim-anells`.
- **Els pedaços de la Vet**: si la nau torna d'una missió amb menys del 75% de buc, a l'hangar la Vet l'arregla de
  franc i pregunta si hi posa un pedaç. Es veu a la nau (`decoraPedacos` a [ships.ts](vol/src/ships.ts)).

## La intro

En començar una partida nova surt una intro de cinema (uns 40 s), abans de l'hangar del Moll 7; es pot tornar a veure des
del menú («Mira la intro») i es pot saltar (Esc, Espai, Enter). Estil realista i sobri, a la manera de Dune o Andor,
sense guerra: el sistema de Vesper, la Draga xuclant l'aire d'una lluna, el moll 7 de Terra-2 a dins (pols, llum de
sol per la porta), l'Iri i la Vet esperant, la pilot que arriba, i la Gavina que surt. Després, el títol.

- Els plans són a [intro/blender/](intro/blender/): [espai.py](intro/blender/espai.py) (`sistema`, `lluna`,
  `draga`) i [moll.py](intro/blender/moll.py) (`moll`, `pilot`, `surt`, i `hangar`, el fons de l'hangar del joc), amb les peces
  comunes a [intro_comu.py](intro/blender/intro_comu.py): Cycles amb la GPU (OptiX), 1280×536 (2,39:1), 24 fps, AgX,
  els models `.glb` del joc amb brutícia i panells, planetes amb les textures de `models/planetes/`, i persones fetes
  amb segments (només es veuen de lluny, a contrallum).
- Un pla sol, o un fotograma de prova: `blender -b -P intro/blender/moll.py -- --pla pilot --fotograma 120`
  (`--prova` per a menys mostres).
- Tot: `npm run intro -w vesper` (render_tot.sh + munta.py; unes **dues hores** amb una RTX 3060). Els fotogrames
  queden a `intro/blender/sortida/` (no es desen al git); `munta.py` en fa `game/intro/intro.mp4` (H.264, fosos
  encadenats) i `intro.json` (quan comença cada pla).
- El text de la narradora és a `game/textos` (`intro.1`…`intro.6`, `intro.titol`) i a quin pla va, a
  [vol/src/intro.ts](vol/src/intro.ts). El so (un pad greu i el vent del hangar) el fa el joc, sense fitxers.

## Una missió és un JSON

[game/missions/far-ferrum.json](game/missions/far-ferrum.json), amb els textos a part a
[game/textos/ca.json](game/textos/ca.json). El lector és [vol/src/mission.ts](vol/src/mission.ts).

| Camp | Què és |
|---|---|
| `numero`, `resum` | L'ordre dins la temporada (els encàrrecs, 0) i el text del menú i del tauler |
| `tipus`, `estacio`, `requereix` | `historia` (per ordre) o `encarrec`; l'estació on surt al tauler; i què cal per veure-hi (`missions`, `merit`) |
| `trobada`, `crida` | On comença quan s'hi arriba volant (un lloc) i la ràdio que et crida cap allà. Sense `trobada`, comença on acaba l'anterior |
| `simulador` | Només als reptes del simulador (game/simulador/): els temps de les medalles |
| `inici` | On comença (`lloc`), cap on mira (`mirant`), les primeres línies de `radio` i `efectes` |
| `nau` | `nivell`: les condicions dels bots i les guardes. Per a la teva nau: `classes` (quines hi serveixen), `cal` (capacitats, p. ex. `remolc`) i `midaMax` (`mitjana`: la Tortuga no hi cap) |
| `cadires` | Els rols; `bot` diu qui l'ocupa si no hi ha ningú (`null` és la jugadora): `iri`, `vet`, `juana`, `tomas`. Amb `nau`, una altra nau (l'Iri amb la Cantimplora); amb `segueix: "fase"`, el bot va al lloc de cada fase i s'hi espera (la Juana) |
| `aparcades[]` | Naus aturades (la Cantimplora): `nau`, `lloc`, `mirant`, i els llocs que s'hi creen, `atrac` i `aprop`. Amb `vol` (`velocitat`, `radi`), la nau vola en cercle al voltant del lloc. Amb una mànega, s'hi acobla amb la condició `acobla` |
| `armes`, `blancs[]` | Una missió de disparar: els canons es poden fer servir sempre. Els blancs són el que es destrueix: `id`, `lloc`, `nom`, `vida` (punts de mal), `radi`; amb `model` (`antena`, `bomba`) el joc el posa al lloc (i `mirant`, cap on mira); sense, és una peça `blanc_*` d'un model del món. Un cop feta la missió, les peces del món es queden destruïdes |
| `objectes[]` | Coses de la missió a l'espai, que es poden remolcar: `id`, `model` (`sis`), `lloc`, `nom`, `dit` («en Sis») |
| `reaparicio` | On tornes si et destrueixen (per defecte, al costat del far) |
| `mostra[]` | Files de més a la pantalla final: `etiqueta` i `valor`, amb valors de l'estat («{sisNom}») |
| `fases[]` | En ordre. Cadascuna té `objectiu` i `fetQuan`, i opcionalment `anells` (la ruta que es veu), `peces` (les que es poden recollir), `remolca` (un objecte, enganxat al cable), `accio` (el text de l'avís), `velocitatMax` (un límit, com al corredor de l'estació), `tria` (una decisió en vol), `onades`, `durant`, `fallaQuan`, `siFalla`, `enAcabar`, i `seguent` o `fi` (per a les branques) |
| `tria` | `pregunta` i `opcions[]` (`text`, `fixa`, `radio`, `va`: la fase on es va). El joc s'atura fins que es tria, i s'obre quan la ràdio calla |
| `onades[]` | `als` (segons des que comença la fase), `naus` (`{ "xucladora": 3 }`), `des_de` (un lloc), `actitud` (`mira`: vigilen sense atacar; `patrulla`: fan una ronda amb la llanterna i, si et veuen, donen l'alarma i et cacen) |
| `durant[]` | Ràdio a un moment (`als`) o quan es compleix una condició (`quan`) |
| `siFalla` | `radio`, `efectes` i `tornaA` (la fase on es torna) |
| `enAcabar` | Efectes: `radio`, `llumFar` (`posa` o `suma`), `dona` (`credits`, `merit`, `modul`), `fixa` (a l'estat), `amaga` (un objecte) |

Condicions, amb la forma de les del narrative-core: `zona` (+ `qui`: `jugador` o `qualsevol`), `onadesAcabades`,
`interaccio`, `llumFar` (+ `menysDe` / `almenys`), `anells` (una ruta passada sencera, o `almenys` tants anells),
`peces` (igual), `mesura` (un lloc i els `segons` que cal ser-hi: la feina avança només mentre hi ets, amb una barra),
`temps` (segons des que comença la fase: per a `fallaQuan`, un encàrrec amb pressa), `inhibides` (guardes sense motors pel fibló),
`destruits` (els blancs amb un `id` que comença així: tots, o `almenys` tants),
`atraca` (aterrar a una plataforma per sota d'una `velocitat`, per defecte 8; si el lloc és una plataforma d'un model,
amb el raig d'aproximació), `acobla` (el morro a la cistella d'una
mànega, lent i alineat, durant uns `segons`), `amagada` (tants segons sense que cap guarda et vegi ni en tingui cap a
menys de 300), `remolcant` (un objecte, enganxat), `estat`
(+ `es`: el que s'ha triat), i `all` / `any` / `not`. Les línies de ràdio poden dur valors de l'estat entre claus; si en falta un, la línia no es diu.

Els llocs (`far-ferrum`, `cantimplora`, `cinturo-ferrum`, `lluna-tebia`, `estacio-aprop`, `estacio-pad2`,
`escull-entrada`, `draga-pad`, `draga-valvula1`, `drassana-porta1`, `draga-bomba1`, `kessel-antena1`...), les rutes d'anells (`corredor-ferrum`, `drassana`, amb anells petits) i els grups de peces (`cinturo-ferrum`) els defineix el món, a
[world.ts](vol/src/world.ts).

## Provar-lo sense jugar

El joc es deixa a `window.__vesper`. Amb `__vesper.step(1/30)` avança un pas sense esperar el navegador (el navegador
sense pantalla de `/revisa-joc` gairebé no fa córrer `requestAnimationFrame`):

```js
const g = __vesper; g.start();
for (let i = 0; i < 30 * 60; i++) g.step(1 / 30);   // un minut de joc
g.mission.phase; g.far.llum; g.radio.current;
g.step(1 / 30, false);                                // sense dibuixar: molt més de pressa
g.closeTria(0);                                       // tria la primera opció d'una decisió
```

## Jugar-hi sol (pilot automàtic)

[proves/](proves/) té un pilot automàtic que juga totes les missions sense ningú. **Passeu `proves/tots.sh` abans de
cada commit gran de Vesper**: les juga totes (uns 25 minuts; si el joc no corre a `localhost:5199`, l'engega) i en
treu, per a cada missió, si s'acaba, el temps, el buc mínim, les morts i les «ajudes» (quan s'encalla contra un sòlid,
el pilot es recol·loca). Surt amb error si alguna missió no s'acaba. `proves/tots.sh drassana gola` en fa unes
quantes, i `proves/juga.sh <missio>` una sola. En prova (`?missio=`), si la nau activa no pot fer la missió, el joc
n'agafa una que sí.

El pilot no busca camins: encara necessita ajudes a la draga (l'hangar), la drassana (el compressor) i la gola
(rodejar la Draga), i no sempre s'amaga bé de les guardes (a «sis» i a «draga» de vegades no ho aconsegueix en 7
minuts). Per això una missió que no s'acaba es torna a jugar un cop.

## Què falta (per ordre)

1. Que una persona hi jugui i digui si és divertit: el vol, atracar, la mànega, amagar-se de les guardes.
2. Música, i veus per a la ràdio.
3. Més models: la nau de la Juana, en Sis de debò, la càpsula i el remolc d'en Tomàs, les patrulles amb llanterna.
4. Validar les missions amb un esquema, com fa `tools/validate.ts` amb els altres jocs.
5. Més llocs on aterrar (la Lluna Tèbia, Hèlix); més sales de Blender.
6. Que les decisions (en Sis, l'indicatiu, què t'endús) es notin a les missions següents.
