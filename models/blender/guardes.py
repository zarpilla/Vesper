"""Peces comunes de les guardes de la Kessel (guarda, guarda_escarabat, guarda_martell, guarda_ariet; tasca 1023):
la paleta de la Draga i les punxes. Vegeu comu.py i naus.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import lathe, paleta  # noqa: E402


def kessel():
    """La paleta, amb l'anell dels motors (corall) i els detalls (casc) canviats pels colors de la Kessel."""
    P = paleta()
    return dict(P, coral=P['vermell'], casc=P['draga2'])


def punxa(name, loc, r, h, mat, rot=None, segs=6):
    """Una punxa (un con), cap amunt si no es gira."""
    return lathe(name, [(0, 0), (r, 0), (0, h)], mat, loc, segs, up=True, rot=rot)
