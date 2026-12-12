/**
 * Pantalla completa a la web (malaherbasoft.cat/vesper/): s'hi entra en prémer «Vola» / «Comença» / «Continua» al menú,
 * i amb el botó «Pantalla completa» de la pausa.
 *
 *  - El navegador només hi deixa entrar just després d'un clic o un toc: per això es crida des dels botons, mai des de
 *    `start()` (les proves, que criden `start()` directament, no hi entren mai).
 *  - Dins d'un marc (itch.io) no es fa res: allà la pàgina ja té el seu botó de pantalla completa.
 *  - Si no hi pot entrar (sense permís, un navegador vell, l'iPhone, que no en té per a pàgines), es juga igual: no es
 *    queda esperant res ni dona cap error. A diferència de Benne, canviar de mida no refà cap escena (només el
 *    renderer i la càmera: `resize()` a main.ts), i el joc no espera que s'hi hagi entrat per començar.
 *  - Al mòbil i a la tauleta, a més, es bloqueja l'orientació apaïsada si el navegador ho permet (Android, Chrome).
 *  - `Esc` és la pausa, però a pantalla completa el navegador el fa servir per sortir-ne. A Chrome i Edge es demana el
 *    teclat (`navigator.keyboard.lock`): `Esc` fa la pausa i cal mantenir-lo premut per sortir. Als altres (Firefox,
 *    Safari), `Esc` en surt; aleshores `enSortir` fa la pausa, i `acabaDeSortir()` evita que la mateixa tecla, si també
 *    arriba al joc, la tregui de seguida.
 */

type DocFS = Document & { webkitFullscreenElement?: Element | null; webkitFullscreenEnabled?: boolean };
type ElFS = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type Teclat = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };

const d = document as DocFS;
const enMarc = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true; // un marc d'un altre domini
  }
})();

let sortida = -Infinity;

export function dins(): boolean {
  return !!(d.fullscreenElement ?? d.webkitFullscreenElement);
}

/** Si aquí es pot demanar (fora de marcs, i si el navegador en té). */
export function disponible(): boolean {
  if (enMarc) return false;
  const el = document.documentElement as ElFS;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen) && d.fullscreenEnabled !== false && d.webkitFullscreenEnabled !== false;
}

/** Entra a pantalla completa, si es pot i no hi és. S'ha de cridar just després d'un clic o un toc. */
export function pantallaCompleta() {
  if (!disponible() || dins()) return;
  const el = document.documentElement as ElFS;
  try {
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen!();
    Promise.resolve(p)
      .then(() => {
        (navigator as Navigator & { keyboard?: Teclat }).keyboard?.lock?.(['Escape'])?.catch(() => {});
        if (matchMedia('(pointer: coarse)').matches) {
          const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          return o?.lock?.('landscape');
        }
      })
      .catch(() => {}); // sense permís o sense bloqueig d'orientació: es juga igual
  } catch {
    // navegadors vells que llancen en lloc de rebutjar
  }
}

/** Si se n'ha sortit fa un moment (la mateixa `Esc` que en surt no ha de fer i desfer la pausa). */
export function acabaDeSortir(): boolean {
  return performance.now() - sortida < 500;
}

/** `fn` es crida cada cop que se surt de la pantalla completa. */
export function enSortir(fn: () => void) {
  const canvi = () => {
    if (dins()) return;
    sortida = performance.now();
    (navigator as Navigator & { keyboard?: Teclat }).keyboard?.unlock?.();
    fn();
  };
  document.addEventListener('fullscreenchange', canvi);
  document.addEventListener('webkitfullscreenchange', canvi);
  // Dins d'un marc (itch.io) qui és a pantalla completa és la pàgina de fora, i aquí no n'arriba cap avís: es nota
  // perquè el marc feia tota la pantalla i ja no la fa.
  if (!enMarc) return;
  const plena = () => innerWidth >= screen.width - 1 && innerHeight >= screen.height - 1;
  let era = plena();
  addEventListener('resize', () => {
    const ara = plena();
    if (era && !ara) canvi();
    era = ara;
  });
}

/**
 * Dins d'un marc (itch.io), el botó de pantalla completa és de la pàgina de fora i es queda el focus: el ratolí mou la
 * nau, però les tecles no arriben al joc fins que s'hi fa clic. Mentre es juga (`jugant`), es recupera el teclat en
 * moure o prémer el ratolí dins del joc i en canviar de mida. Al menú no, per no prendre'l a qui escriu un comentari.
 */
export function recuperaTeclat(jugant: () => boolean) {
  if (!enMarc) return;
  const agafa = () => {
    if (jugant() && !document.hasFocus()) window.focus();
  };
  for (const t of ['pointermove', 'pointerdown']) addEventListener(t, agafa, { capture: true, passive: true });
  addEventListener('resize', () => setTimeout(agafa, 100));
}

/** Un mòbil o una tauleta: es juga amb el dit (cap ratolí ni ratolí tàctil). */
export const tactil = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
const vertical = matchMedia('(orientation: portrait)');

/**
 * Al mòbil es vola apaïsat i a pantalla completa (amb les barres del navegador, apaïsat, gairebé no queda pantalla):
 *  - En ple vol (o a la pausa), un toc torna a demanar la pantalla completa si no s'hi és (p. ex. si se n'ha sortit, o si
 *    s'ha començat a volar per un altre camí que no és «Vola»); `pantallaCompleta` també hi bloqueja l'apaïsat.
 *  - Si el mòbil és dret en ple vol, el joc es posa en pausa i surt l'avís «Gira el mòbil» (#gira, a style.css), amb un
 *    botó de pantalla completa si n'hi ha (Android: en entrar-hi, gira sol). A l'iPhone només es pot girar a mà.
 */
export function preparaMobil(o: { volant: () => boolean; enPausa: () => boolean; pausa: () => void }) {
  if (!tactil) return;
  document.body.classList.add('mobil');
  const toca = () => {
    if (o.volant() || o.enPausa()) pantallaCompleta();
  };
  document.getElementById('game')!.addEventListener('pointerdown', toca, { capture: true });
  const boto = document.getElementById('giracompleta')!;
  boto.addEventListener('click', toca);
  const mira = () => {
    if (vertical.matches && o.volant()) o.pausa();
    boto.classList.toggle('hidden', !disponible() || dins());
  };
  vertical.addEventListener('change', mira);
  setInterval(mira, 400); // (començar a volar amb el mòbil dret no és cap canvi d'orientació)
}
