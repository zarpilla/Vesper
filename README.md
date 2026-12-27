Joc d'espai en 3D al sistema de **Vesper**, quatre anys després d'[Aigua Verne](../aigua-verne/README.md): Kessel S.A., amb
els diners dels inversors del Magnat, ha comprat els drets de l'aire; la seva Draga xucla l'aire de les llunes i apaga
els fars de la Confraria dels Fars. La jugadora és una pilot nova; l'Iri i la Vet volen
amb ella. Sense combat entre jugadors. La proposta sencera: [docs/idea-aire-kessel.html](docs/idea-aire-kessel.html).

Ara mateix és un **prototip** amb les deu missions de la temporada 1, «Respira», i vuit encàrrecs de les estacions.
**No disparem mai primer.** Les missions són de supervivència, de sabotatge contra la Draga i de fugir entre roques;
les guardes et disparen, però només si et veuen, i les roques i les naus paren els trets. Si una guarda t'ha
disparat, durant deu segons et pots defensar amb els canons (clic o `Espai`): una guarda tocada no explota, s'avaria
i se'n va. La Vespa té un fibló que apaga els motors uns segons, i es pot fer servir sempre. Algunes missions, però,
són **de disparar** (`armes`): els canons van lliures i hi ha coses de la Kessel per destruir (hangars, antenes, les
bombes i la gola de la Draga). A les màquines, mai a les persones.

**La temporada és un viatge, d'estació en estació.** Hi ha tres estacions de la Confraria: el **Moll 7** (a l'òrbita de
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
la Confraria et porta a l'estació més propera on tinguis una altra nau (o al Moll 7, amb una Bessona), i la recuperes
quan acabis una missió.

La partida es guarda al navegador (`vesper.season`: missions, flota, inventari, diari; vegeu
[partida.ts](vol/src/partida.ts)). Amb `?mission=<id>` a l'adreça es prova una missió sola (els ids són en anglès: `sis`, `shipyard`, `maw`...).

**El compte (opcional).** Amb un correu i un codi, la partida també es desa al compte de Mala Herba Soft i es continua des
d'un altre navegador, o passant d'itch.io a la web ([compte.ts](vol/src/compte.ts), [compte-ui.ts](vol/src/compte-ui.ts)). El
servei és el panell (`panell/src/saves.ts`, `/api/save/vesper`). Si han canviat totes dues partides, el joc pregunta quina
es queda. **Quan una versió nova desi coses que les d'abans perdrien, cal apujar `FORMAT` a compte.ts** (la temporada 2: 2).
En desenvolupament va al panell local (`localhost:8790`; `VITE_SAVE_URL` ho canvia), que escriu els codis a la consola.

**Idiomes: català i anglès.** Els textos són a `game/text/<idioma>/` (cap text al codi: vegeu [text.ts](vol/src/text.ts)).
L'idioma es tria al menú (es guarda a `vesper.lang`), o amb `?lang=en` / `?language=en` a l'adreça; si no, el del
navegador, i si no és ni català ni anglès, l'anglès (el català, si el navegador és en castellà). Els noms anglesos
(the Canteen, the Lighthouse Guild, Dock 7, Rust Station...) són al [glossari](docs/glossari-en.md);
`npm run text:check -- en` (a `vol/`) comprova que no falti cap text.

## La flota

A Vesper no hi ha botiga: les naus de la flota de cada estació són **teves quan en tens la llicència**, i la
llicència es guanya fent **les seves proves del simulador** amb aquella nau, amb plata o or (al simulador es pot
pilotar qualsevol nau de l'estació, encara que no en tinguis la llicència). La
Bessona, la Mula, la Falzia, la Llavor i el Corb marí les tens des del principi. Els **mòduls** es guanyen fent
missions (van a l'inventari i es posen a l'hangar, un per ranura). Les dades són a
[game/fleet.json](game/fleet.json) (classes i mòduls) i [game/stations.json](game/stations.json) (on n'hi ha i les
proves del simulador que calen per a la llicència, `license`); els comptes, a [flota.ts](vol/src/flota.ts).

| Nau | On | Què és | Sap fer |
|---|---|---|---|
| Bessona | Moll 7 | Polivalent: la de sempre | Remolc, raig paralitzant |
| Falzia | Far | Ràpida, poc escut | Raig paralitzant |
| Llavor | Far | Càpsula d'una plaça, molt àgil | Escletxes |
| Mussol (5 h) | Far | Mat i fosca | Sigil: et veuen de més a prop; raig paralitzant |
| Mula | Rovell | Càrrega: sis contenidors | Bodega gran |
| Cigonya (2 h) | Rovell | Mèdica | Cura (l'escut de qui vola a prop), remolc |
| Escarabat (3 h) | Rovell | Remolcador i trencaroques | Remolc fort (gairebé no frena), canons de debò: avarien guardes i trenquen màquines i roques (no té raig) |
| Corb marí | Far | L'arrossegador de la Vet: coberta, torn i mànega (la missió 2 es fa amb ell) | Remolc, raig paralitzant |
| Vespa (6 h) | Moll 7 | La que pica | Fibló: apaga motors, no destrueix |
| Tortuga (8 h) | Moll 7 | La nau gran: no cap a les plataformes, s'amarra a fora, a l'anell de llums | Bodega enorme, mànega |
| Trencalòs | Rovell | La nau de la Kessel que puja per sobre dels núvols. Te l'endus avariada de l'Escuma a «On dormen els diners» (l'Iri ve a ajudar-te); a l'hangar, sense plaques ni vidre (`wreck` a stations.json), i no es pot pilotar fins a la temporada 2 | Per sobre dels núvols |
| Martell | — | Un cap de patrulla de la Kessel (el model de la guarda), que només es té rescatant-lo avariat. Es pinta el granat clar (`paintMat`) | Raig paralitzant, remolc |

**Naus avariades** (`wrecks` a les zones de game/world/ i a les superfícies): poques i amagades, sovint aterrades, de
la Confraria i de la Kessel. A prop, `E` les enganxa al cable (cal una nau amb remolc); portades a les rodalies d'una
estació (o a la plataforma d'Alena), la Vet les apedaça i són teves: es piloten i es pinten. El quadern les compta
(`Season.wrecks`). És `stepWrecks` a [main.ts](vol/src/main.ts).

Mòduls: motor afinat, turbo net, aletes fines, escut reflector, escut ràpid, buc doble, pintura mat (sigil), cable
fort (remolc), bodega de més i canons dobles. **Cada mòdul es veu a la nau** (a l'hangar i en vol): anells de menta
als motors, la flama verda del turbo, aletes de corall, la parabòlica de l'escut, dos condensadors, la placa del buc
doble, la pintura mat, el torn del cable, la caixa de la bodega i dos canons més (que també disparen); és
`decoraModuls` a [ships.ts](vol/src/ships.ts).

**Encàrrecs** (una per nau nova): *Aire en caixes* (Mula, Rovell), *Respiradors* (Cigonya, Rovell), *El dipòsit
perdut* (Escarabat, Rovell), *Correu urgent* (Falzia, far, contra rellotge), *Ulls a l'escull* (Mussol, far, sigil),
*Fibló* (Vespa, Moll 7, després de «El pas»), *La Tortuga* (Moll 7), *El pas tapat* (Escarabat, Rovell, després del dipòsit: balises i un tap de roques, a canonades) i *Antenes* (far, amb canons: tres antenes de la Kessel damunt de
l'escull, després de la drassana). I sis de tipus diferents: *La Mula de la Bru* (Rovell, escorta: les patrulles no
l'han de veure, i te les has d'endur tu), *La càpsula sorda* (far, l'escàner: més calent, més fred), *Qui arriba
primer* (far, una carrera pel corredor contra un correu de la Kessel), *Abans que se les begui* (far, caixes que la
xucladora mare estira cap a l'embut), *Tornar coixa* (Rovell, la nau s'avaria a mig camí: sense turbo ni creuer) i *La
ruta de l'aigua* (far, llarga, per actes: trobar una cisterna, remolcar-la i escortar la Mula).

- **1 · Quatre anys després** (`quatre-anys`): la intro acaba amb la Bessona sortint del Moll 7, i es continua
  volant: seguir la Cantimplora pels anells del corredor de la Confraria fins al far de Ferrum, sense cap pregunta (per
  ràdio et diuen «nova»). Al primer hangar, el del far, l'Iri et demana l'indicatiu (s'escriu; ja surt una proposta
  a l'atzar) i la Vet et deixa una cosa «per si de cas». *Girar i accelerar.*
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
- **7 · El pas** (`pas`, amb la Vespa): la Kessel ha posat una patrulla amb llanternes a l'escull de la Grisa. Agafar
  la Vespa al Moll 7, apagar els motors de les tres guardes amb el fibló per l'esquena, travessar fins al mirador i
  tornar a la Cantimplora quan us descobreixen. *Presenta la Vespa i el fibló.*
- **8 · Vuit vàlvules** (`draga`): entrar per l'escull, esquivant les llanternes de les patrulles, obrir les vuit
  vàlvules dels dipòsits de la Draga, aterrar a l'hangar de les guardes, obrir la mestra i fugir entre les roques.
  *Sabotatge, sigil, fugida.* En acabar, la Kessel s'emporta la Draga i la drassana a tocar de la Lluna Tèbia, i se la
  beu directament: la 9 i la 10 es fan allà (l'etapa `stages` de [gris.json](game/world/gris.json), vegeu
  `World.setStage`), amb l'escull de la Tèbia per arribar-hi.
- **9 · La drassana** (`drassana`, amb canons): la primera de disparar. Entrar al túnel de la drassana de la Kessel,
  passar per les obertures estretes de quatre comportes (anells petits), destruir els quatre hangars i el compressor,
  i fugir (el túnel amaga). *Precisió, punteria, fugida.*
- **10 · La gola** (`gola`, amb canons): passar l'escull, destruir les quatre bombes de la boca de la Draga i la gola
  (el raig que xucla la Lluna Tèbia s'apaga), fugir i acoblar-se a la Cantimplora. *El final de la temporada.*

> No és un joc de Benne. És Three.js + TypeScript + Vite, a `vol/`, amb les seves pròpies dependències. No surt als
> tests de l'arrel ni a `publica.yml`.
>
> Es publica a <https://malaherbasoft.cat/vesper/> amb la seva pròpia CI (`.github/workflows/publica.yml`), a cada
> push a `main` que toqui `vol/` o `game/`. Encara és «properament»: la web no hi enllaça i porta `noindex`.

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

`Y` inverteix l'eix vertical. Les fletxes també apunten. `N` apaga i encén el so. `V` (o clicar la palanca dreta) canvia entre la vista de fora i la de la
cabina: la càmera als ulls de la pilot (la marca `cabina` del model; si no en té, el davant de la nau), el marc dels
vidres i la consola per sobre (`#cabina`, a index.html) i el so més apagat; es guarda a `vesper.view`.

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
  la plataforma, i ja no hi ha turbo ni creuer, però encara no frena: has d'anar afluixant tu. Als últims 40 m
  (60 a l'anell) t'agafa: frena a poc a poc i, si no hi ha res entremig, t'hi estira. Si hi entres a més d'uns 30 m/s, te'l
  passes o hi xoques. En tocar-la a poc a poc, la nau s'hi posa i s'hi queda fins que fas gas. Les
  missions que acaben en un far o una estació acaben aterrant-hi. Les naus grosses (Tortuga, Cantimplora) no caben a les
  plataformes: cada estació té a fora un **anell de llums** (`buildBerth`, `berthOf` a main.ts), que només es veu si en
  portes una, amb un raig més ample i de més lluny (420 m); en tocar-lo, la nau s'amarra sola i s'obre l'hangar, com
  a la T1. La Cantimplora no et fica a dins: deixa anar una **mànega de repostatge** ([manega.ts](vol/src/manega.ts))
  amb una cistella, i cal ficar-hi el morro a poc a poc i alineat, aturada o en vol.
- **El so** ([so.ts](vol/src/so.ts)): tot sintetitzat amb Web Audio, sense fitxers. El motor segueix el gas i la
  velocitat; el turbo, el creuer i l'aire de la mànega tenen el seu so; quan una guarda et busca a prop, batega un to
  greu. I efectes: anells, peces, trets de les guardes (amb distància i costat), cops, xocs, alarma, el clic de la
  ràdio, les vàlvules, aterrar i acoblar-se.
- **La ràdio**: l'Iri, la Vet, en Tomàs i la Kessel, amb text (encara sense veus).
- **El món** ([world.ts](vol/src/world.ts)): Ferrum (amb les llums de les mines a la banda de nit), la Lluna Tèbia amb
  l'aire que se n'escapa cap a una xucladora mare, Hèlix amb els anells i la Lluna Grisa, Terra-2 molt lluny, el far i el
  cinturó de roques (sis formes fetes amb soroll, que giren; fan mal si hi xoques). Les textures dels planetes les fa
  [models/planetes.py](models/planetes.py) (`npm run planetes -w vesper`, uns 20 segons): soroll 3D sobre l'esfera,
  cràters, bandes de gas i la tempesta d'Hèlix.
- **Aqua** (temporada 2, en prova a la branca `temporada-2-aqua`; la proposta, a
  [docs/temporada-2.html](docs/temporada-2.html)): el planeta del mar sec d'Aigua Verne, a ~52 km de Terra-2 (el sistema
  passa a fer uns 65 × 70 km). Des de l'espai es baixa a la superfície com a la Tèbia (`E` a prop), però només després de
  «La gola» (el pany `aqua-surface`, a [game/world/aqua.json](game/world/aqua.json)). La superfície
  ([game/surfaces/aqua.json](game/surfaces/aqua.json)) és una regió de 30 × 30 km: la terra ferma al nord, el fons de
  sal del mar vell al sud (`terrain.sea`: les costes en graons), vaixells encallats (`hulls`) i la Canonada (`pipes`).
  S'hi aterra en tres llocs (`village`, la principal, i `pads`): el port d'Aqua, les salines i l'estació de bombament de
  la Canonada. El port és una estació (`aqua-port`, amb hangar: fons de Blender, pla `aqua` a
  [intro/blender/hangars.py](intro/blender/hangars.py)). **Tab** hi obre el **mapa de la superfície** (`Surface.mapImage`,
  `drawSurfaceMap` a [mapa.ts](vol/src/mapa.ts)). Es prova sola amb `?surface=aqua`. El sol de l'espai segueix la
  càmera (des de 60 km es veia desplaçat); sense origen flotant, a aquesta distància no cal (la precisió de la GPU és
  d'uns mil·límetres).
- **Les superfícies de Ferrum i Terra-2** (temporada 2): igual que la d'Aqua, amb els panys `ferrum-surface` i
  `terra2-surface` (oberts després de «La gola», a [ferrum-belt.json](game/world/ferrum-belt.json) i
  [terra2.json](game/world/terra2.json)). [game/surfaces/ferrum.json](game/surfaces/ferrum.json): les mines (l'estació
  `ferrum-mines`), la fossa a cel obert (`terrain.pits`: graons fins al fons) i la foneria, amb la cinta (`pipes`).
  [game/surfaces/terra2.json](game/surfaces/terra2.json): les granges (l'estació `terra2-farms`), els hivernacles i la
  Bassa, amb camps rodons regats (`fields`, amb el braç de reg). Els pobles nous de cada plataforma (`mine`, `pit`,
  `foundry`, `farm`, `greenhouse`) són a `buildIndustry` i `buildFarm` de [superficie.ts](vol/src/superficie.ts); els
  fons d'hangar, plans `ferrum` i `terra2` de [hangars.py](intro/blender/hangars.py). Es proven amb `?surface=ferrum`
  o `?surface=terra2`.
- **La taula de canvi** (temporada 2, després de «La gola»): la pestanya **Canvi** de l'hangar, a les estacions que en
  tenen ([game/comerc.json](game/comerc.json), [comerc.ts](vol/src/comerc.ts)). Set materials (gra, teixit, ferro,
  peces, sal, vidre i gel); cada estació en fa uns (barats) i en vol uns altres. Es canvia el que portes a la bodega
  (`OwnShip.cargo`, una caixa per contenidor de `hold`) pel que hi ha; tot es valora en aigua i la diferència la paga
  la reserva, o hi va (l'aigua es queda com era). El que hi portes fa baixar el preu i el que t'emportes el fa pujar;
  les existències tornen a poc a poc (`regen`, per hora de rellotge). La bodega plena pesa: gasta més aigua i la nau
  és més feixuga (`cargoLoad`).
- **La Cantimplora pilotable**: després de «La gola», al Moll 7, l'Iri te la deixa (la conversa `cantimplora-yours`;
  l'opció fa `does: "ship:cantimplora"`, que l'afegeix a la flota). Setze contenidors, 60 t de dipòsit; amarra fora,
  com la Tortuga.
- **La Fira, el peatge i el Cementiri** (temporada 2, [game/world/fira.json](game/world/fira.json) i
  [cementiri.json](game/world/cementiri.json)): es fan amb peces que ja hi ha ([fira.ts](vol/src/fira.ts), models
  `fira`, `toll` i `graveyard`). La Fira és un port franc de bucs vells lligats, a mig camí de Terra-2 i Aqua, i una
  estació (`fira`: tres plataformes, hangar amb fons de Blender, pla `fira`, i taula de canvi). El peatge d'Aqua és la barrera de la
  Kessel al corredor (un anell granat amb l'escàner). El Cementiri, entre Ferrum i Aqua: bucs morts entre roques, peces
  i un far apagat (`graveyard-light`, tancat fins a «Sal per ferro»); d'allà surt la ruta franca cap a la Fira
  (`convoy-run`).
- **Les missions 1–5 de la temporada 2** (`season: "toll"`, números 11–15; al tauler, la 1–5: `storyNumber`):
  «Avui la pilotes tu» (`house`: la Cantimplora, del Moll 7 a la Fira, i el delme al peatge), «Sal» (`salt`: baixar
  a Aqua, el port i les salines), «Sal per ferro» (`salt-iron`: la sal a Rovell per la ruta llarga), «El far del
  Cementiri» (`graveyard-light`) i «Comboi» (`convoy`: tres Mules de la Bru i el control de la Kessel). Efectes nous:
  `cargo` (caixes a la bodega) i `tithe` (el delme, 1 de cada N; quantes, a l'estat `tithe`). `landSurface` ja accepta
  qualsevol plataforma d'una superfície (`aqua-saltworks`), i el pilot automàtic hi va.
- **La nau de bord, el corredor, la Boira i la Cua** (temporada 2): en sortir d'una estació amb la Cantimplora, s'hi
  puja una nau petita teva d'allà (`at: "aboard"`); quieta i a més de 1.200 m de qualsevol estació, G per sortir-ne (a prop, el canvi de nau es fa a l'hangar) (la Cantimplora es
  queda a l'espai, `at: "adrift"` i `Season.mothership`), i G a tocar per tornar a bord. El corredor de la Kessel, la
  Boira i la Cua són a [game/rutes.json](game/rutes.json) i [rutes.ts](vol/src/rutes.ts) (el que fan, a `updateRide`,
  `fogNow` i `cometWarning` de main.ts): només en vol lliure, després de «La gola». Els fons d'hangar poden tenir
  `backgroundWithout` (el del Moll 7, sense la Cantimplora quan és teva i no hi és).
- **El Rorqual i el Tresorer** (temporada 2): «Un buc molt gros» (`big-hull`): remolcar amb la Cantimplora (cal
  `strong-tow`) el buc del Rorqual del Cementiri a la Fira; amb una nau gran, el cable deixa anar en creuer, més a poc a
  poc (`cruiseFactor`). Després, a l'hangar de la Fira, **A la drassana**: s'hi lliuren els materials de la bodega
  (`builds` de [game/comerc.json](game/comerc.json), `deliverBuild` de comerc.ts) i, quan hi són tots, el Rorqual és teu.
  El Rorqual arrossega un tren de contenidors ([tren.ts](vol/src/tren.ts): cada un, estirat pel cable de l'anterior,
  sense empènyer; `train` a [game/fleet.json](game/fleet.json): cada contenidor és bodega, i la nau gira i corre menys).
  «El ventre» (`belly`): la Comptadoria (`counting`, a `buildCounting` de fira.ts, i
  [comptadoria.json](game/world/comptadoria.json)), on dorm el Tresorer. Amb una nau de la Kessel, a poc a poc i sense
  turbo, les patrulles no et diuen res (`disguise` a la fase; la condició `alarm` diu si n'hi ha cap que et caça);
  l'efecte `board` et fa pujar a la nau de la missió (`userData.ship`), que és teva, i la d'abans va a la Fira.
- **La resta de missions de la temporada 2** (números 16–24; al tauler, 6–14): «L'ombra» (`shadow`: seguir una gavarra
  de glaç, una xucladora amb `watch` a la llanterna que de tant en tant mira enrere, sense perdre-la, condició `near`),
  «Doble fons» (`false-bottom`: el peatge de Terra-2 amb el Martell, `disguise`), «La barrera» (`barrier`: els tres
  generadors del peatge de Ferrum, model `generator`; després, el corredor de Ferrum és franc: `free` a
  [game/rutes.json](game/rutes.json); efecte `notoriety`), «Per sobre dels núvols» (`clouds`: escoltar la Draga des de
  sota, amb el Trencalòs, que la Fira té des de «La barrera»), «El Rorqual» (`rorqual`: dotze contenidors fins a Aqua,
  efecte `train` i condició `cars`; les guardes de la Kessel hi van amb `CutterBrain` i en tallen l'últim cable) i «La
  ruta franca» (`free-route`, amb el vídeo del final: encallar la Draga a la draga de sal d'Aqua, la plataforma `aqua-dredge`, i el
  comboi per la ruta franca; després, cap peatge cobra). I, després del vídeo, «Venia de més avall» (`ciutat`): el
  senyal d'Hèlix ve d'una estació-ciutat (model `city`; on va cada cosa, [ciutat.ts](vol/src/ciutat.ts), i l'acabat,
  [ciutat-art.ts](vol/src/ciutat-art.ts); l'estat `cityWater` diu quanta aigua hi has deixat baixar). S'acaba allà mateix
  (`endsHere`), amb el dipòsit ple. Des de «La gola», la Draga és a Aqua (l'etapa de
  [gris.json](game/world/gris.json)). **Els caçadors de recompenses** (`updateBounty` de main.ts): de «La barrera» a «La
  ruta franca», volant lluny de les estacions, de tant en tant et cacen dos o tres (com un control alarmat).
- **El món de la temporada 2, fora de la història**: les gravacions, les coses vistes, els racons i els controls poden
  esperar una missió (`from`, com els fars; els controls, també `until`), i els panys, deixar de ser-ho (`until`: obert
  per sempre) i obrir-se amb qualsevol nau d'una llista (`opens.ship`). Dos fils: «On va el glaç» (`where-ice`, després
  de «L'ombra»: el trasbord d'Aqua, els contenidors del peatge i la tarifa de la Fira) i «La guerra de preus»
  (`price-war`: el Cementiri i la Comptadoria). Un objectiu, «La línia de la Bru» (`bru-line`, a la Fira després d'«Un
  buc molt gros»). Dos racons: «Les naus mortes» (`corner-graveyard`) i «Les torres» (`corner-toll`, només amb una nau
  de la Kessel fins a «La ruta franca»). Tres panys: la Comptadoria (`capture`, fins a «El ventre»), el trasbord del
  glaç (`patrol`, de «L'ombra» a «La ruta franca») i les torres del peatge (`ship`).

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
| La Bessona | [bessona.py](models/blender/bessona.py) | La teva nau, i la de l'Iri i la Vet (amb el corall del seu color) |
| Xucladora | [xucladora.py](models/blender/xucladora.py) | La nau grossa de la Draga, amb l'embut. En Sis (missió 4) és una de petita i grisa |
| Les guardes | [guarda.py](models/blender/guarda.py), [guarda_escarabat.py](models/blender/guarda_escarabat.py), [guarda_martell.py](models/blender/guarda_martell.py), [guarda_ariet.py](models/blender/guarda_ariet.py) (peces a [guardes.py](models/blender/guardes.py)) | Les guardes de la Kessel (`GuardClass` a ships.ts): la Sentinella (la normal, un dron amb un ull), l'Escarabat (ràpid i fràgil, t'encalça), el Martell (cap de patrulla: veu de més lluny i aguanta més) i l'Ariet (pesant i lent, molta vida i canons forts; a la Draga i a la drassana). Un grup es barreja sol; a una missió, `guard-chaser`, `guard-leader`, `guard-ram` o `guard-sentry` en demana una de concreta. Les propostes, a [propostes/guardes/](models/blender/propostes/guardes/) |
| Far | [far.py](models/blender/far.py) | El far de Ferrum, amb l'anell que gira i la plataforma d'aterrar (`pad`) |
| El Rorqual i els contenidors | [rorqual.py](models/blender/rorqual.py), [contenidor.py](models/blender/contenidor.py) | El tren de càrrega de la temporada 2: la marca `enganx` (a la popa de la nau i a cada contenidor, i `enganx_davant`) és on va el cable. Avariat, és el buc del Cementiri (`rorqual-wreck`) |
| El Tresorer | [tresorer.py](models/blender/tresorer.py) | El supercarguer de la Kessel (temporada 2), amb el supercontenidor al ventre (`supercontenidor`) i el logotip (`tresorer_logo`) |
| La Cantimplora | [cantimplora.py](models/blender/cantimplora.py) | La nau de l'Iri i la Vet (les proporcions del model canònic d'Aigua Verne). A la missió 1, la guia; a les altres, la mànega de repostatge; i al hangar de Terra-2 |
| Estació Rovell | [estacio.py](models/blender/estacio.py) | L'estació de la Confraria a l'òrbita de Ferrum (i el Moll 7 de Terra-2: el mateix model, amb el rètol `nom_moll7`): el pal, l'anell que gira i el moll amb tres plataformes (`pad1..3`, `boca_moll`) |
| La flota | [falzia.py](models/blender/falzia.py), [llavor.py](models/blender/llavor.py), [mussol.py](models/blender/mussol.py), [mula.py](models/blender/mula.py), [cigonya.py](models/blender/cigonya.py), [escarabat.py](models/blender/escarabat.py), [vespa.py](models/blender/vespa.py), [tortuga.py](models/blender/tortuga.py), [corb.py](models/blender/corb.py), [trencalos.py](models/blender/trencalos.py) | Les naus de la Confraria que es poden pilotar (el Trencalòs, de la Kessel: granat, amb l'anell i els ventalls de palmes; avariat, el joc n'amaga `placa*` i `vidre*`) (vegeu «La flota»). Fetes amb les peces de [naus.py](models/blender/naus.py), a partir de les propostes de [propostes/](models/blender/propostes/) |
| La Draga | [draga.py](models/blender/draga.py) | La nau gegant de la Kessel: la boca (i la `gola`, que es destrueix a la missió 10), els vuit dipòsits amb les vàlvules (`valvula1..8`), l'hangar de babord (`hangar`, `pad_hangar`, `valvula_mestra`) |
| La drassana | [drassana.py](models/blender/drassana.py) | On la Kessel fa les guardes (missió 9): un túnel tancat de 640 m amb quatre comportes estretes (`porta1..4`, l'obertura), quatre hangars a les parets i el compressor del fons (`blanc_hangar1..4`, `blanc_compressor`: es poden destruir), `entrada`, `sortida` i `llum*` |
| La torre de la Kessel | [torre.py](models/blender/torre.py) | A la serralada de la Lluna Tèbia (a la superfície): xucla l'aire de la lluna cap a la Draga. El `cap` s'amaga quan cau (encàrrec «La torre de la serralada»), la marca `boca` és d'on surt el raig, i el material `torre_llum` s'apaga |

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

L'hangar es va obrint a poc a poc: el primer (el del far, en acabar la missió 1) només té **Naus** i **Tauler**. Els
**Mòduls** surten amb el primer mòdul; i el **Simulador**, el **Quadern**, el **Diari** i el **Mapa**, després de «Per si
de cas». Cada cosa la presenta una conversa de la ràdio (`module-first`, `simulator`, `tabs`); vegeu `shown` a
[hangar.ts](vol/src/hangar.ts).

- **El fons**: un render de cada estació per dins, 1920×1080, amb la plataforma buida a l'esquerra (`game/hangars/`;
  a [game/stations.json](game/stations.json), `background` i `pad`, on és a la imatge, perquè la nau en 3D s'hi
  posi al damunt). El del Moll 7 és el pla `hangar` de [intro/blender/moll.py](intro/blender/moll.py); els de Rovell
  i el far, i els dos d'Alena (`vila` i `vila-seca`), [intro/blender/hangars.py](intro/blender/hangars.py).
  Tots: `intro/blender/render_hangars.sh` (uns minuts cada un). Les persones hi són petites i fora de la plataforma.
- **Els llocs de la superfície**: una estació amb `surface` (el planeta) és un lloc on s'aterra a la superfície, com la
  Alena (`village`): no té plataformes a l'espai (`pads` buit), `place` és el planeta (per al mapa), i l'hangar
  s'obre en aterrar a la plataforma de la vila. `backgroundDry` és el fons quan el planeta és sec. Les feines del seu
  tauler comencen en enlairar-te de la vila (`meet`, el planeta, per si hi tornes des de l'espai); en una de tornada, la
  plataforma de la vila també compta per cobrar. No hi ha simulador.
- **La ràdio de l'estació** ([vol/src/converses.ts](vol/src/converses.ts), les dades a
  [game/conversations.json](game/conversations.json)): quan surt cada conversa (`when`: `new`, `done`, `captured`,
  `module`, `patch`; `at`, una estació; `blocking`, no t'enlaires fins que s'acaba) i els nodes: `lines` (qui parla a
  cada línia, `null` és la narradora; el text, a game/text), `setState` (valors a l'estat, `vesper.state`), `options`
  (amb `onlyIf`, `goTo`, `end`, i `does` per demanar una cosa al joc) o `goTo`. Cada una surt un cop (es guarda a la
  partida), si no és `repeat`.
- **El simulador**: reptes curts (`game/simulator/*.json`, missions amb `simulator: {gold, silver, bronze, merit}`, en
  segons): anells, entre roques, atracar, la mànega, dianes, el remolc (`sim-tow`, amb cable) i els drons (`sim-sting`, amb el fibló de la Vespa). Hi vas directament des de l'hangar i en acabar hi
  tornes; no compten a la temporada. A dalt es tria la nau (qualsevol de l'estació; si no és la que pilotes, de sèrie), i
  el temps volat compta per a la seva llicència. Es guarda el millor temps i la medalla, i l'or, el primer cop, dona mèrit. Els
  circuits són al món ([world.ts](vol/src/world.ts), `sim-*`). Es prova un repte sol amb `?mission=sim-rings`.
- **Els pedaços de la Vet**: si la nau torna d'una missió amb menys del 75% de buc, a l'hangar la Vet l'arregla de
  franc i pregunta si hi posa un pedaç. Es veu a la nau (`decoraPedacos` a [ships.ts](vol/src/ships.ts)).

## La intro

En començar una partida nova surt una intro de cinema (uns 40 s), i després ja es vola (la missió 1); es pot tornar a veure des
del menú («Mira la intro») i es pot saltar (Esc, Espai, Enter). Estil realista i sobri, a la manera de Dune o Andor,
sense guerra: el sistema de Vesper, la Draga xuclant l'aire d'una lluna, el moll 7 de Terra-2 a dins (pols, llum de
sol per la porta), l'Iri i la Vet esperant, la pilot que arriba, i la Bessona que surt. Després, el títol.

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
- El text de la narradora és a `game/text/ca/intro.json` (`1`…`6`, `title`) i a quin pla va, a
  [vol/src/intro.ts](vol/src/intro.ts). El so (un pad greu i el vent del hangar) el fa el joc, sense fitxers.

### El final de la temporada

En acabar «La gola», en continuar, surt el vídeo del final de la temporada 1 (uns 23 s, i el títol), fet de la mateixa
manera, i després ets a l'hangar del Moll 7, amb l'epíleg de la ràdio (la caixa de la Vet). Un sol cop (`finalSeen` a la
partida); després, des del menú («Mira el final de la temporada»). Tres plans: la xucladora mare quieta, a
tocar de la Tèbia, i les cries que hi tornen, i els núvols de la Lluna Grisa ([final.py](intro/blender/final.py): `mare`,
`pluja`), i al Moll 7 ([moll.py](intro/blender/moll.py)): la Cantimplora i la Bessona que
entren, amb dues pilots del moll que les miren de lluny (`arriba`; `pilot2` i `pilot3` de Rocketbox, a
[persones/prepara.py](intro/blender/persones/prepara.py)).

Per mirar el moviment abans del render bo, `--esborrany` (a final.py i moll.py) fa 1 fotograma de cada 3, a mitja mida i
amb poques mostres, a `sortida/esborrany/<pla>/`; `munta.py --final --esborrany` el munta amb els altres plans.

  `python3 intro/blender/munta.py --final` → `game/final/final.mp4` i `final.json`.
- La música: `python3 intro/musica_final.py` → `game/final/final.ogg` (els instruments i el tema de la intro).
- El text de la narradora: `game/text/<idioma>/final.json`; a quin pla va, `FINAL` a [vol/src/intro.ts](vol/src/intro.ts).

### La intro i el final de la temporada 2

La intro (38 s) surt un cop, en enlairar-te del Moll 7 per a la primera missió (`intro2Seen` a la partida), i el final
(40 s), en acabar «La ruta franca» (`final2Seen`): el vídeo acaba amb la ràdio, que hi diu el senyal d'Hèlix, i després
van el títol i els crèdits. Saltar el final porta a la ràdio; saltar un altre cop, a la Fira. Tots dos es poden tornar a
mirar des del menú.

- Els plans: [temporada2.py](intro/blender/temporada2.py); el guió, [temporada2.json](intro/blender/temporada2.json).
  Esborrany, `temporada2.sh`; el render bo, `temporada2_bo.sh` (unes **dues hores** amb una RTX 3060).
- El vídeo: `python3 intro/blender/temporada2_munta.py --bo` deixa `t2-intro-net.mp4` i `t2-final-net.mp4` (amb el
  `.json` dels plans) a `intro/blender/sortida/bo/`; es copien a `game/intro2/intro2.*` i `game/final2/final2.*`.
- La música: la intro fa servir la de la temporada 1; el final, `python3 intro/musica_final2.py` → `game/final2/final2.ogg`.
- Els textos: `game/text/<idioma>/intro2.json` i `final2.json`; a quin pla van, `INTRO2` i `FINAL2` a
  [vol/src/intro.ts](vol/src/intro.ts).

## La presentació de cada missió

Abans de cada missió (i dels reptes del simulador), uns 5 segons de càmera ([presentacio.ts](vol/src/presentacio.ts)): un
zoom molt ràpid des d'on ets fins al lloc de la missió, i després s'hi va acostant a poc a poc, amb franges de cinema, el
títol i una frase (`tagline`, als textos de la missió). Hi surt la primera onada de la Draga (les xucladores, xuclant el
far). Surt en començar el viatge cap a la missió, vinguis d'on vinguis (en sortir de l'hangar on l'has acceptada, en continuar
des del menú...), o en començar-la directament (la primera, el simulador, `?mission=`); un sol cop per missió (la partida
recorda les que ja s'han presentat, a `presented`), i es pot saltar (clic, una tecla). Acaba amb una fosa a negre, i el vol en surt. Els racons no en tenen. On mira: `presentation.place`
de la missió (per defecte, `start.facing`; `player`, la teva nau) i `presentation.size`, la mida del que s'hi veu en
metres.

## Una missió és un JSON

[game/missions/ferrum-beacon.json](game/missions/ferrum-beacon.json). Tot el que és intern (camps, valors, ids) és en
anglès; la missió no porta cap text: els textos són a [game/text/ca/missions/ferrum-beacon.json](game/text/ca/missions/ferrum-beacon.json)
(vegeu «Textos i idiomes»). El lector és [vol/src/mission.ts](vol/src/mission.ts).

| Camp | Què és |
|---|---|
| `number` | L'ordre dins la temporada (els encàrrecs, 0) |
| `type`, `station`, `requires` | `story` (per ordre) o `job` (un encàrrec); l'estació on surt al tauler; i què cal per veure-hi (`missions`, `merit`) |
| `family` | Què s'hi fa, sobretot (`tow`, `water`, `stealth`... la llista és a [esquema-missio.ts](vol/src/esquema-missio.ts)): els encàrrecs del dia no en repeteixen una tot seguit |
| `meet`, `call` | On comença quan s'hi arriba volant (un lloc) i la ràdio que et crida cap allà. Sense `meet`, comença on acaba l'anterior |
| `simulator` | Només als reptes del simulador (game/simulator/): els temps de les medalles (`gold`, `silver`, `bronze`) i el `merit` |
| `start` | On comença (`place`), cap on mira (`facing`), les primeres línies de `radio` i `effects` |
| `ship` | `level`: les condicions dels bots i les guardes. Per a la teva nau: `classes` (quines hi serveixen), `needs` (capacitats, p. ex. `tow`) i `maxSize` (`medium`: la Tortuga no hi cap) |
| `slots` | Les cadires: `role` i `bot`, qui l'ocupa si no hi ha ningú (`null` és la jugadora): `iri`, `vet`, `juana`, `tomas`. Amb `ship`, una altra nau (l'Iri amb la Cantimplora); amb `follow: "phase"`, el bot va al lloc de cada fase i s'hi espera (la Juana) |
| `parked[]` | Naus aturades (la Cantimplora): `ship`, `place`, `facing`, i el lloc que s'hi crea, `near`. Amb `flight` (`speed`, `radius`), la nau vola en cercle al voltant del lloc. Amb una mànega, s'hi acobla amb la condició `dock` |
| `weapons`, `targets[]` | Una missió de disparar: els canons es poden fer servir sempre. Els blancs són el que es destrueix: `id`, `place`, `hp` (punts de mal), `radius`; amb `model` (`antenna`, `bomb`) el joc el posa al lloc (i `facing`); sense, és una peça `blanc_*` d'un model del món. Un cop feta la missió, les peces del món es queden destruïdes |
| `surface` | Una missió que baixa a la superfície: `planet` (ara, `tebia`) i `weather` (`wet`, amb núvols i pluja; `dry`, seca). Durant la missió es pot entrar a l'atmosfera, i la missió hi continua |
| `objects[]` | Coses de la missió a l'espai, que es poden remolcar: `id`, `model` (`sis`), `place` |
| `respawn` | On tornes si et destrueixen (per defecte, al costat del far) |
| `show[]` | Files de més a la pantalla final: un valor de l'estat (`state`, p. ex. `sis`) |
| `phases[]` | En ordre. Cadascuna té `id` i `doneWhen`, i opcionalment `rings` (la ruta que es veu), `pieces` (les que es poden recollir), `tow` (un objecte, enganxat al cable), `action` (l'avís, de game/text/<idioma>/actions.json), `maxSpeed` (un límit, com al corredor de l'estació), `load` (el pes de la càrrega a la superfície: 1,35 = la Mula amb aigua, cau més de pressa i costa més pujar), `choice` (una decisió en vol), `waves`, `during`, `failWhen`, `onFail`, `limit` (un temps límit que no fa tornar enrere: es veu al HUD, comptat des del primer anell si la fase en té, i si s'hi passa la missió s'acaba sense recompensa), `onEnd`, i `next` o `end` (per a les branques) |
| `choice` | `options[]` (`setState`, `radio`, `goTo`: la fase on es va). El joc s'atura fins que es tria, i s'obre quan la ràdio calla |
| `waves[]` | `at` (segons des que comença la fase), `ships` (`{ "siphon": 3 }`), `from` (un lloc), `attitude` (`watch`: vigilen sense atacar; `patrol`: fan una ronda amb la llanterna i, si et veuen, donen l'alarma i et cacen) |
| `during[]` | Ràdio a un moment (`at`) o quan es compleix una condició (`when`) |
| `onFail` | `radio`, `effects` i `backTo` (la fase on es torna) |
| `onEnd` | Efectes: `radio`, `beaconLight` (`set` o `add`), `give` (`merit`, `module`), `setState` (a l'estat), `hide` (un objecte) |

Condicions, amb la forma de les del narrative-core: `zone` (+ `who`: `player` o `anyone`), `wavesDone`,
`interaction`, `beaconLight` (+ `lessThan` / `atLeast`), `rings` (una ruta passada sencera, o `atLeast` tants anells),
`pieces` (igual), `measure` (un lloc i els `seconds` que cal ser-hi: la feina avança només mentre hi ets, amb una barra),
`time` (segons des que comença la fase: per a `failWhen`, un encàrrec amb pressa), `stunned` (guardes sense motors pel fibló),
`destroyed` (els blancs amb un `id` que comença així: tots, o `atLeast` tants), `surface` (ets a la superfície
d'aquest planeta; amb `not`, has tornat a l'espai), `landSurface` (aterrada a la plataforma d'un lloc de la superfície,
`village`, fa almenys `seconds`; amb `action`, l'avís diu com va la feina),
`land` (aterrar a una plataforma per sota d'una `speed`, per defecte 8; si el lloc és una plataforma d'un model,
amb el raig d'aproximació), `berth` (a una estació, per entregar: aterrada en
qualsevol de les seves plataformes o, amb una nau grossa, amarrada a fora), `dock` (el morro a la cistella d'una mànega, lent i alineat, durant uns `seconds`),
`hidden` (tants segons sense que cap guarda et vegi ni en tingui cap a menys de 300), `towing` (un objecte, enganxat),
`state` (+ `is`: el que s'ha triat), i `all` / `any` / `not`. Les línies de ràdio poden dur valors de l'estat entre
claus (`{callsign}`); si en falta un, la línia no es diu.

Els llocs (`ferrum-beacon`, `cantimplora`, `ferrum-belt`, `lluna-tebia`, `station-near`, `station-pad2`,
`reef-entrance`, `draga-pad`, `draga-valve1`, `shipyard-door1`, `draga-bomb1`, `kessel-antenna1`...), les rutes
d'anells (`ferrum-corridor`, `shipyard`, amb anells petits) i els grups de peces (`ferrum-belt`) els defineix el món,
a [world.ts](vol/src/world.ts). Els noms propis (Cantimplora, Draga, Rovell, Ferrum, Moll 7, la Lluna Tèbia, la Grisa,
les persones) es queden en català als ids; la resta és en anglès. Els noms de dins dels models de Blender (`boca`,
`cano`, `blanc_*`...) i els fitxers dels models (`models/bessona.glb`) són en català.

### Els encàrrecs del dia

A cada estació amb plataformes hi ha sempre tres encàrrecs que es renoven ([encarrecs.ts](vol/src/encarrecs.ts), números a
[encarrecs.json](game/encarrecs.json)): un de gratis (mesurar l'aire), un d'escrit i un de generat. Els **escrits** són
missions senceres de [game/daily/](game/daily/), amb els textos on tots. No donen mèrit: paguen aigua segons la `difficulty`
(`jobs.daily` a [economia.json](game/economia.json)), i poden tornar a sortir al cap de `written.rest` dies. Només surten si tens el que demanen
(`requires`) i una nau per fer-los, i mai de la `family` de l'última missió feta. Es proven sols amb `?mission=<id>`, com els altres.

Els esborranys del dissenyador (game/drafts) passen al joc amb `npm run promou -- --fix <id>:<família>:<missions que calen>`
(encàrrec fix, a game/missions) o `--diari` (a game/daily).

## Textos i idiomes

Cap text que vegi la jugadora no és al codi ni a les dades: tot és a `game/text/<idioma>/` (ara només `ca`), i el
codi el demana per clau amb `t()` ([vol/src/text.ts](vol/src/text.ts)). La clau és el camí del fitxer i el camí dins
el JSON: el `title` de `game/text/ca/missions/sis.json` és `missions.sis.title`.

- **Missions** (`missions/<id>.json`): claus per convenció, sense escriure-les a la missió: `title`, `summary`,
  `objectives.<fase>`, `choices.<fase>.question` i `.options` (en ordre), `objects.<id>.name` i `.phrase`,
  `targets.<id>`, `show.<valor>`, i `radio.<línia>`: les línies de ràdio que només diu aquella missió.
- **Ràdio**: les línies que diuen diverses missions o el codi són a `radio.json`. Qui parla és el principi de l'id
  (`vet-s-signal`: la Vet; el nom i el color, a `characters.json` i [game/characters.json](game/characters.json)).
  Les veus gravades, quan n'hi hagi, aniran a `game/audio/<idioma>/radio/<id>.mp3` (o `.ogg`): el joc les fa sonar si
  hi són.
- **Converses de l'hangar** (`conversations.json`): el text de cada línia i de cada opció, a la mateixa posició que a
  [game/conversations.json](game/conversations.json), que només diu qui parla.
- **La resta**: `places`, `ships`, `modules`, `actions`, `stations`, `intro`, `states` (els textos dels valors
  triats: «la cinta bona»), `planets` i `ui/*` (la interfície: `ui.game`, `ui.hangar`, `ui.world`, `ui.page`...).
  L'index.html es tradueix amb atributs `data-t`.
- **L'idioma**: `?lang=en` a l'adreça, o `localStorage['vesper.lang']`, o el del navegador si n'hi ha textos; si no,
  el català. Si a un idioma li falta una clau, surt la catalana (i un avís a la consola).
- **Comprovar-los**: `npm run text:check -w vol` (o `cd vol && npm run text:check`) diu quins textos falten o
  sobren a cada idioma, si alguna línia de ràdio no existeix, o si una traducció no té els mateixos `{valors}`.

## Provar-lo sense jugar

El joc es deixa a `window.__vesper`. Amb `__vesper.step(1/30)` avança un pas sense esperar el navegador (el navegador
sense pantalla de `/revisa-joc` gairebé no fa córrer `requestAnimationFrame`):

```js
const g = __vesper; g.start();
for (let i = 0; i < 30 * 60; i++) g.step(1 / 30);   // un minut de joc
g.mission.current; g.far.glowLight; g.radio.current;
g.step(1 / 30, false);                                // sense dibuixar: molt més de pressa
g.closeChoice(0);                                       // tria la primera opció d'una decisió
```

## Jugar-hi sol (pilot automàtic)

[proves/](proves/) té un pilot automàtic que juga totes les missions sense ningú. **Passeu `proves/tots.sh` abans de
cada commit gran de Vesper**: les juga totes (uns 25 minuts; si el joc no corre a `localhost:5199`, l'engega) i en
treu, per a cada missió, si s'acaba, el temps, el buc mínim, les morts i les «ajudes» (quan s'encalla contra un sòlid,
el pilot es recol·loca). Surt amb error si alguna missió no s'acaba. També avisa, sense fallar, de les onades
que no surten i de les línies de ràdio que es perden a la cua; les que ja se sap que passen, amb el motiu, són a
`proves/avisos-coneguts.json`. `proves/tots.sh shipyard maw` en fa unes
quantes, i `proves/juga.sh <missio>` una sola. En prova (`?mission=`), si la nau activa no pot fer la missió, el joc
n'agafa una que sí.

En sortir (també amb Ctrl-C o un kill), aquests scripts tanquen el navegador i el vite que han engegat
([neteja.sh](proves/neteja.sh)); per mirar la pàgina després, `NAV_OBERT=1 proves/juga.sh <missio>`. Si res no l'ha
tancat, el navegador es tanca sol quan fa 10 minuts que no rep cap ordre (`REVISA_INACTIU`, en minuts).

Com a molt hi ha 3 navegadors de proves oberts alhora, comptant els de totes les sessions (cadascun gasta uns 2 GB i 5
nuclis): si no queda lloc, [nv.sh](proves/nv.sh) ho diu i s'espera que se'n tanqui un. `NAV_MAX` canvia el límit.

El pilot no busca camins: encara necessita ajudes a la draga (l'hangar), la drassana (el compressor) i la gola
(rodejar la Draga). Una missió que no s'acaba es torna a jugar un cop.

## Què falta (per ordre)

1. Que una persona hi jugui i digui si és divertit: el vol, atracar, la mànega, amagar-se de les guardes.
2. Música, i veus per a la ràdio.
3. Més models: la nau de la Juana, en Sis de debò, la càpsula i el remolc d'en Tomàs, les patrulles amb llanterna.
4. Validar les missions amb un esquema, com fa `tools/validate.ts` amb els altres jocs.
5. Més llocs on aterrar (la Lluna Tèbia, Hèlix); més sales de Blender.
6. Que les decisions (en Sis, l'indicatiu, què t'endús) es notin a les missions següents.

## Llicència

© 2026 Mala Herba Soft. **Tots els drets reservats** ([LICENSE](LICENSE)): el codi es pot llegir, però no copiar,
modificar ni redistribuir sense permís. Els components de tercers conserven la seva llicència
([LLICENCIES.txt](vol/public/LLICENCIES.txt)).
