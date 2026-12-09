"""L'Escarabat: la guarda ràpida i fràgil de la Kessel, la que t'encalça. Closca de plaques que es solapen, una ranura
vermella per ull i dues mandíbules endavant amb els canons a dins. Vegeu guarda.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guardes import kessel, punxa  # noqa: E402
from naus import cano, greebles, loft, motor, rng  # noqa: E402
from comu import begin, finish, bevel, box, carve, cutter, make, prism  # noqa: E402

begin('GuardaEscarabat')
P = kessel()
R = rng(11)

# El ventre: una falca baixa.
loft('ventre', [(-3.2, 2.6, 1.4, -0.2), (-1.2, 3.2, 1.6, -0.15), (1.4, 3.0, 1.4, -0.2), (3.0, 2.0, 0.8, -0.3),
                (3.7, 1.1, 0.4, -0.35)], P['fosc'], 0.4)
# La closca: tres plaques per banda, cada una muntada sobre l'anterior, com els èlitres.
for s in (-1, 1):
    for k, (y0, y1) in enumerate(((-3.4, -1.2), (-1.6, 0.8), (0.4, 2.9))):
        h = 1.3 - k * 0.15
        o = loft(f'placa{s}{k}', [(y0, 1.9, h, 0.55 - k * 0.05), (y1, 1.75, h * 0.9, 0.5 - k * 0.08)],
                 P['draga'] if k % 2 == 0 else P['draga2'], 0.55, x=s * 0.98)
        carve(o, [cutter((s * 1.9, (y0 + y1) / 2, 0.3), (0.12, (y1 - y0) * 0.7, 0.1), mat=P['fosc'])])
# La cresta del mig, amb punxes.
loft('cresta', [(-3.3, 0.5, 0.5, 1.25), (2.6, 0.45, 0.4, 1.1), (3.2, 0.2, 0.2, 0.9)], P['acer'], 0.15)
for k, y in enumerate((-2.6, -1.4, -0.2, 1.0)):
    punxa(f'punxa{k}', (0, y, 1.4), 0.16, 0.55 - k * 0.06, P['acer'])
# El cap: una visera fosca amb la ranura vermella que fa d'ull.
loft('cap', [(2.4, 2.2, 1.1, 0.25), (3.4, 1.8, 0.8, 0.2), (3.9, 1.0, 0.45, 0.1)], P['draga'], 0.3)
box('visera', (0, 3.45, 0.5), (1.5, 0.5, 0.26), P['fosc'], 0.03, rot=(0.35, 0, 0))
box('ull', (0, 3.68, 0.48), (1.15, 0.06, 0.08), P['ull'], 0)
# Les mandíbules: dues pinces que surten dels costats i es tanquen davant del morro.
for s in (-1, 1):
    poly = [(s * 1.25, 1.2), (s * 1.75, 2.6), (s * 1.45, 4.2), (s * 0.75, 5.0), (s * 0.95, 4.0), (s * 1.15, 2.6), (s * 0.9, 1.2)]
    m = make(f'mandibula{s}', prism(poly, -0.25, 0.42), [P['draga2']])
    bevel(m, 0.03)
    punxa(f'dent{s}', (s * 0.82, 4.95, -0.25), 0.1, 0.35, P['acer'], rot=(-1.57, 0, 0))
    cano(f'cano{"E" if s < 0 else "D"}', (s * 0.95, 2.4, -0.5), P, 1.6)
    box(f'llum_vermell{s}', (s * 1.6, 2.6, -0.25), (0.1, 0.4, 0.08), P['ull'], 0)
# Motors: dos de grossos, mig amagats sota la closca.
for s in (-1, 1):
    motor(f'motor{s}', (s * 0.85, -3.0, 0.0), 0.55, 0.7, P, side=f'_{s}')
greebles('ventre_g', R, -1.0, 1.0, -2.4, 1.8, -0.98, 8, P, h=-0.12)
finish('guarda_escarabat', ao_distance=0.8, cam_dir=(-1.0, 1.0, 0.6))
