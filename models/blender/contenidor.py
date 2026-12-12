"""Un contenidor del tren del Rorqual (el joc en posa fins a dotze, un darrere l'altre, lligats amb cables). Vegeu
comu.py i rorqual.py.

Un contenidor de càrrega per a l'espai, fort i senzill: un bastidor amb els pals dels cantons, els panells dels costats
amb nervis, ratlles d'avís als marcs, dues aletes estabilitzadores amb un propulsor petit i un anell d'enganx a cada
punta: `enganx_davant` (on s'enganxa al de davant, o al Rorqual) i `enganx` (on s'hi enganxa el següent). Fa ≈11,6 de
llarg i 5 d'ample i d'alt. Poques peces i pocs triangles: n'hi ha dotze alhora.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import rod  # noqa: E402
from comu import begin, box, disc, finish, join, lathe, make, marker, material, prism, sphere, xoc  # noqa: E402

begin('Contenidor')
PELL = material('contenidor_pell', '#b06a34', 0.75, 0.1)    # la pintura del contenidor (el joc la pot canviar)
PELL2 = material('contenidor_pell_fosc', '#8a4f26', 0.8, 0.1)
FERRO = material('ferro', '#4c423c', 0.7, 0.4)
CREMA = material('crema_tanc', '#cec6a4', 0.55)
RATLLES = material('ratlles', '#f6ce46', 0.6)
NEGRE = material('negre_popa', '#1c1a18', 0.7)
FLAMA = material('flama_cant', '#e07038', 0.5, 0, '#ff7a38', 1.6)
AMBRE = material('llum_ambre', '#ffb040', 0.4, 0, '#ff9a20', 4)

L, W, H = 10.4, 4.6, 4.6        # la caixa (sense el bastidor)
E = L / 2 + 0.35                 # la y dels marcs de les puntes
A = W / 2 + 0.12                 # on van els pals dels cantons

# ─── La caixa i els nervis dels panells ───────────────────────────────────────
box('caixa', (0, 0, 0), (W, L, H), PELL, 0.05)
for k in range(11):
    y = -L / 2 + 0.55 + k * (L - 1.1) / 10
    for s in (-1, 1):
        box(f'nervi_{s}{k}', (s * (W / 2 + 0.05), y, 0), (0.12, 0.22, H - 0.5), PELL2, 0)
    box(f'nervi_dalt{k}', (0, y, H / 2 + 0.05), (W - 0.5, 0.22, 0.12), PELL2, 0)
# Una banda clara al mig de cada costat, amb el número de lot pintat (unes ratlles curtes, de lluny es llegeix).
for s in (-1, 1):
    box(f'banda_{s}', (s * (W / 2 + 0.12), 0, 1.3), (0.04, L - 1.4, 0.5), CREMA, 0)

# ─── El bastidor: els llargueros dels cantons i els marcs de les puntes ───────
for sx in (-1, 1):
    for sz in (-1, 1):
        box(f'llarguer_{sx}{sz}', (sx * A, 0, sz * A), (0.36, 2 * E, 0.36), FERRO, 0.03)
for sy in (-1, 1):
    y = sy * E
    for s in (-1, 1):
        box(f'pal_{sy}{s}', (s * A, y, 0), (0.5, 0.5, 2 * A + 0.5), FERRO, 0.04)
        box(f'trav_{sy}{s}', (0, y, s * A), (2 * A + 0.5, 0.5, 0.5), FERRO, 0.04)
    # Les ratlles d'avís del travesser de baix (grogues i negres, inclinades).
    for sz in (-1, 1):
        for k in range(7):
            box(f'avis_{sy}{sz}{k}', (-1.8 + k * 0.6, y + sy * 0.26, sz * A), (0.3, 0.04, 0.36), RATLLES if k % 2 == 0 else NEGRE,
                0, rot=(0, 0.6, 0))
    # La tapa de la punta, amb les barres del tancament.
    box(f'tapa_{sy}', (0, sy * (L / 2 + 0.06), 0), (W - 0.3, 0.12, H - 0.3), PELL2, 0.02)
    for k, x in enumerate((-1.3, -0.5, 0.5, 1.3)):
        box(f'barra_{sy}{k}', (x, sy * (L / 2 + 0.16), 0), (0.1, 0.1, H - 0.6), FERRO, 0)

# ─── Els anells d'enganx: un con curt i l'anell, a cada punta ────────────────
for sy, nom in ((1, 'enganx_davant'), (-1, 'enganx')):
    y0 = sy * (L / 2 + 0.2)
    lathe(f'con_{nom}', [(0, 0), (1.0, 0), (1.0, 0.15), (0.42, 0.55), (0.42, 0.8), (0, 0.8)], FERRO, (0, y0, 0), 8, scale=(1, sy, 1))
    lathe(f'anell_{nom}', [(0.38, 0.75), (0.62, 0.75), (0.62, 1.1), (0.38, 1.1)], RATLLES, (0, y0, 0), 10, scale=(1, sy, 1))
    marker(nom, (0, sy * (L / 2 + 1.25), 0))

# ─── Les aletes estabilitzadores, amb un propulsor petit cadascuna ────────────
for s in (-1, 1):
    fin = make(f'aleta_{s}', prism([(-4.6, 0), (-2.4, 0), (-3.2, 1.2), (-4.4, 1.2)], 0, 0.22, plane='YZ'), [FERRO])
    fin.location = (s * A, 0, -A + 0.2)
    fin.rotation_euler = (0, s * math.radians(115), 0)
    lathe(f'propulsor_{s}', [(0, 0.3), (0.28, 0.3), (0.28, -0.3), (0.36, -0.5), (0, -0.5)], FERRO,
          (s * (A + 1.15), -4.0, -A - 0.45), 8)
    disc(f'flama_{s}', (s * (A + 1.15), -4.52, -A - 0.45), 0.2, FLAMA, segs=8)
sphere('llum', (0, E - 0.2, A + 0.4), 0.18, AMBRE, 1)
box('llum_base', (0, E - 0.2, A + 0.22), (0.4, 0.4, 0.2), FERRO, 0)

xoc('caixa', (0, 0, 0), (2 * A + 0.5, 2 * E + 0.5, 2 * A + 0.5))

join(('nervi', 'llarguer', 'pal_', 'trav_', 'avis_', 'barra_', 'banda_', 'tapa_', 'con_', 'anell_', 'propulsor_', 'flama_', 'aleta_'))
finish('contenidor', ao_distance=1.2, cam_dir=(-1.0, 0.9, 0.6), lens=35)
