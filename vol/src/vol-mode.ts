/**
 * El mode de vol, que la jugadora tria i pot anar canviant (al menú, a l'hangar, a la pausa i volant amb L o L3):
 *  - `assist`, assistit (per defecte): la nau va on apuntes, amb el pes de la càrrega, i el raig de la plataforma
 *    t'hi frena i t'hi estira als últims metres;
 *  - `free`, lliure: sense assistència, la nau conserva l'impuls (newtonià). El motor empeny cap al morro, els
 *    propulsors de costat (Z X R F) són els que corregeixen la deriva, i a les plataformes s'hi ha d'arribar a poc a
 *    poc sola. Gasta menys aigua (no hi ha l'assistència corregint).
 * A l'atmosfera, en creuer i aterrada, la nau va sempre assistida (vegeu `Ship.assist`). Es desa a `vesper.flight`.
 */
import { t } from './text';

export type FlightMode = 'assist' | 'free';
export const FLIGHT_MODES: FlightMode[] = ['assist', 'free'];

const KEY = 'vesper.flight';

class Flight {
  mode: FlightMode = FLIGHT_MODES.find((m) => m === localStorage.getItem(KEY)) ?? 'assist';
  private readonly listeners: (() => void)[] = [];

  set(m: FlightMode) {
    if (m === this.mode) return;
    this.mode = m;
    localStorage.setItem(KEY, m);
    for (const f of this.listeners) f();
  }

  toggle() {
    this.set(this.mode === 'assist' ? 'free' : 'assist');
  }

  onChange(f: () => void) {
    this.listeners.push(f);
  }
}

export const flight = new Flight();

/** Els botons del mode a tots els llocs on surten (els `.flightbtns`), i la nota del que fa el triat (`.flightnote`). */
export function paintFlight() {
  for (const box of document.querySelectorAll<HTMLElement>('.flightbtns')) {
    box.replaceChildren();
    for (const m of FLIGHT_MODES) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `qbtn${flight.mode === m ? ' on' : ''}`;
      b.textContent = t(`ui.page.flight.${m}`);
      b.setAttribute('aria-pressed', String(flight.mode === m));
      b.addEventListener('click', () => flight.set(m));
      box.append(b);
    }
  }
  for (const n of document.querySelectorAll<HTMLElement>('.flightnote')) n.textContent = t(`ui.page.flight.note.${flight.mode}`);
  showControlsFor(flight.mode);
}

/** Els controls (al menú i a la pausa) mostren el que serveix en aquest mode (vegeu `.fl-free` i `.fl-assist`). */
export function showControlsFor(m: FlightMode) {
  document.body.classList.toggle('flight-free', m === 'free');
}

flight.onChange(paintFlight);
