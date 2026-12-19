/**
 * «Història», a la portada: què és el món de Vesper, joc per joc, i de què volen parlar els jocs de Mala Herba Soft. Surt igual a tots els jocs
 * d'aquest món. El text és a game/mon.json, còpia de resclosa/textos/mon.json: si canvia, s'ha de canviar a tots.
 */
import textos from '../../game/mon.json';

type Part = { titol: string; joc?: string; text: string[] };
/** Els jocs que ja es poden jugar des de la web. (L'Orbital Aqua, quan s'hi enllaci: vegeu jocs.ts del web.) */
const OBERTS = ['aigua-verne', 'resclosa-90', 'vesper'];
const JOC = 'vesper';

/** El nom del botó del menú. */
export const nomHistoria = (idioma: string): string => textos[idioma === 'ca' ? 'ca' : 'en'].boto;

/** Obre la pàgina, damunt del menú; `fi`, quan es tanca. */
export function obreHistoria(idioma: string, fi: () => void) {
  const T = textos[idioma === 'ca' ? 'ca' : 'en'];
  const fes = <K extends keyof HTMLElementTagNameMap>(q: K, text = '', ...dins: Node[]) => {
    const e = document.createElement(q);
    e.append(text, ...dins);
    return e;
  };
  const titol = fes('h2', T.titol), tanca = fes('button', T.torna), cos = fes('div'), pag = fes('section', '', fes('header', '', titol, tanca), cos);
  pag.id = 'historia';
  titol.id = 'h-titol';
  tanca.type = 'button';
  pag.setAttribute('role', 'dialog');
  pag.setAttribute('aria-modal', 'true');
  pag.setAttribute('aria-labelledby', titol.id);
  for (const p of T.parts as Part[]) {
    const art = fes('article');
    if (p.titol) {
      const h = fes('h3', p.titol);
      if (p.joc === JOC) h.append(' ', fes('small', T.ara));
      art.append(h);
    }
    art.append(...p.text.map((x) => fes('p', x.replace('Terra-2', 'Terra-\u20602'))));
    if (p.joc && p.joc !== JOC && OBERTS.includes(p.joc)) {
      const a = fes('a', T.juga);
      a.href = `https://malaherbasoft.cat/${p.joc}/?lang=${idioma}`;
      a.target = '_blank';
      a.rel = 'noopener';
      a.setAttribute('aria-label', `${T.juga}: ${p.titol}`);
      art.append(a);
    }
    cos.append(art);
  }
  const surt = () => {
    removeEventListener('keydown', tecles, true);
    pag.remove();
    fi();
  };
  // mentre es llegeix, Esc tanca i les fletxes (i W, S) fan córrer el text; cap tecla no arriba al joc
  const tecles = (ev: KeyboardEvent) => {
    ev.stopImmediatePropagation();
    if (ev.code === 'Escape') {
      ev.preventDefault();
      surt();
      return;
    }
    const d = ({ ArrowDown: 0.15, KeyS: 0.15, ArrowUp: -0.15, KeyW: -0.15, PageDown: 0.85, PageUp: -0.85 } as Record<string, number>)[ev.code];
    if (d && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      pag.scrollBy({ top: d * pag.clientHeight });
    }
  };
  addEventListener('keydown', tecles, true);
  tanca.addEventListener('click', surt);
  document.body.append(pag);
  tanca.focus({ preventScroll: true });
}
