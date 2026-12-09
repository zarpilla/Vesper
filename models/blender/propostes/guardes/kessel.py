"""Peces comunes de les propostes de guarda de Kessel (tasca 1023). Surten a models/propostes/guardes/."""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
os.environ.setdefault('OUT_PROP', os.path.normpath(os.path.join(HERE, '..', '..', '..', 'propostes', 'guardes')))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))

import peces  # noqa: E402,F401
from comu import lathe, paleta  # noqa: E402


def kessel():
    """La paleta, amb el corall dels motors i els greebles canviats pels colors de Kessel."""
    P = paleta()
    return dict(P, coral=P['vermell'], casc=P['draga2'])


def punxa(name, loc, r, h, mat, rot=None, segs=6):
    """Una punxa (con), cap amunt si no es gira."""
    return lathe(name, [(0, 0), (r, 0), (0, h)], mat, loc, segs, up=True, rot=rot)
