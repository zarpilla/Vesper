# itch.io page fields: Vesper

Material de la pàgina d'itch.io de Vesper, amb el mateix patró que Zero Sum (`jocs-benne/games/suma-zero/itch/`).
El ZIP es fa amb `npm run build:itch` (a `vesper/` o a `vesper/vol/`) i surt a `itch/releases/vesper-itch.zip`
(no és al repo): regenera'l just abans de pujar-lo.
Fes-lo sempre des de `main`, que és el que hi ha publicat a la web: el ZIP es fa amb el que hi ha a la carpeta, sigui quina sigui la branca.

| Field | Value |
|---|---|
| Title | Vesper |
| Project URL | vesper |
| Short description | The air belongs to Kessel. The rain is next. A free 3D space game where you never shoot first. |
| Classification | Games |
| Kind of project | HTML |
| Release status | Released (Season 1 is complete; more seasons will follow) |
| Pricing | $0 or donate |
| Suggested donation | $3 |
| Uploads | `vesper-itch.zip`, ticked "This file will be played in the browser" |
| Embed | Embed in page, 1280 × 720; "Mobile friendly" (landscape); "Fullscreen button" on; "Automatically start on page load" off |
| Frame options | SharedArrayBuffer support: off (not needed) |
| Genre | Simulation (alternative: Action) |
| Tags | space, flight, 3d, spaceship, stealth, story-rich, female-protagonist, political, singleplayer, three-js |
| Languages | English, Catalan |
| Inputs | Keyboard, Mouse, Xbox controller, Touchscreen |
| Accessibility | Configurable controls (invert Y, mouse on/off), Subtitles (all dialogue is text) |
| Average session | About a half-hour |
| Multiplayer | None |
| AI generation disclosure | Yes (code with Claude; see the end of the description) |
| Description | Paste description.html in the editor's HTML view |
| Cover image | cover.png (882 × 700, la proporció de 630 × 500) |
| Screenshots | screenshots/01 … 06, in this order |
| Theme | theme/banner.png as the banner; theme/embed-bg.png as the background behind the game; colours in theme/colours.md |
| Visibility | Draft first, play it inside the page, then Public |

Donation message: It's free. The air should be too.

Launch post title: Vesper is out: the air belongs to Kessel, the rain is next

Launch post: devlog-launch.html, with devlog-cover.png.

## Abans de publicar

- [ ] Tasca 1093: que algú que no hi ha jugat mai faci la primera sessió (fins a la missió 3).
- [ ] Pujar el ZIP com a esborrany i jugar-hi **dins la pàgina d'itch** (Chrome i Firefox, si es pot Safari): la partida
      es desa en tornar-hi, el ratolí apunta bé dins el marc, el comandament funciona i la pantalla completa va.
- [ ] Enviar un informe de prova des d'itch («Report a bug or an idea») i comprovar que arriba al panell.
- [ ] Dins la pàgina d'itch, entrar al compte amb un correu i obrir la mateixa partida a malaherbasoft.cat/vesper/ (el panell i la
      ruta `/api/save/` de nginx han d'estar desplegats abans).
- [ ] Comprovar al panell que les estadístiques d'aquesta partida surten amb origen `itch`.
- [ ] Decidir si la web (malaherbasoft.cat/vesper/, ara «properament» i noindex) enllaça a itch el dia del llançament.
