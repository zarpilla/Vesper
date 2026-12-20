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
| Release status | Released (Seasons 1 and 2 are complete; more seasons will follow) |
| Pricing | $0 or donate |
| Suggested donation | $3 |
| Uploads | `vesper-itch.zip`, ticked "This file will be played in the browser" |
| Embed | Click to launch in fullscreen (si no, Embed in page, 1280 × 720); "Mobile friendly" (landscape); "Fullscreen button" on; "Automatically start on page load" off |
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
| Cover image | cover.png (1260 × 1000, el doble de 630 × 500) |
| Screenshots | screenshots/01 … 08 (1920 × 1080), in this order |
| Theme | theme/banner.png (1920 × 440) as the banner; theme/embed-bg.png (1920 × 1080) as the page background; colours in theme/colours.md |
| Visibility | Draft first, play it inside the page, then Public |

Donation message: It's free. The air should be too.

Launch post title: Vesper is out: the air belongs to Kessel, the rain is next

Launch post: devlog-launch.html, with devlog-cover.png.

Season 2 post title: Season 2 is here: the road belongs to Kessel too

Season 2 post: devlog-season-2.html, with devlog-cover.png.

## Abans de publicar

- [x] Tasca 1093: hi ha jugat una persona que no hi havia jugat mai (2026-12-12).
- [ ] Pujar el ZIP com a esborrany i jugar-hi **dins la pàgina d'itch** (Chrome i Firefox, si es pot Safari): la partida
      es desa en tornar-hi, el ratolí apunta bé dins el marc, el comandament funciona i la pantalla completa va.
- [ ] Enviar un informe de prova des d'itch («Report a bug or an idea») i comprovar que arriba al panell.
- [ ] Dins la pàgina d'itch, entrar al compte amb un correu i obrir la mateixa partida a malaherbasoft.cat/vesper/ (el panell i
      la ruta `/api/save/` de nginx ja hi són).
- [ ] Comprovar al panell que les estadístiques d'aquesta partida surten amb origen `itch`.

La web ja és pública (malaherbasoft.cat/vesper/, 2026-12-12).
