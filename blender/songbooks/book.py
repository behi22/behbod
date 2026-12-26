"""The book's measures, and the way round its spine, for Blender and for the maps alike."""
import json
import math
from pathlib import Path
import numpy as np

B = json.loads((Path(__file__).parent / 'book.json').read_text())
H, TB, TP, DOTS = B['h'], B['board'], B['pages'], B['dots']; T = TB * 2 + TP


def spine_path(kind, n=260):
    """From the front hinge round to the back one: where, which way is out, and how long it is."""
    a = np.linspace(math.pi / 2, -math.pi / 2, 200); c = -0.046; k = 0.5 if kind == 'lacquer' else 0.62; bulge = B['spine'][kind]
    arc = np.stack([c - bulge * np.cos(a) ** k, -T / 2 + (T / 2 - 0.003) * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** 0.9], 1)
    g = np.linspace(0, 1, 60); dip = 0.012 if kind == 'lacquer' else 0.021; fr = np.stack([c * g, -0.004 - dip * np.sin(g * math.pi) ** 1.5 + g * 0.001], 1)
    P = np.concatenate([fr[:-1], arc, (fr[::-1] * [1, -1] + [0, -T])[1:]]); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s = np.linspace(0, d[-1], n); P = np.stack([np.interp(s, d, P[:, i]) for i in (0, 1)], 1)
    for _ in range(3): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); return P, np.stack([t[:, 1], -t[:, 0]], 1), float(d[-1])


FRONT = (DOTS, round(H * DOTS))
def spine_size(kind): return round(spine_path(kind)[2] * DOTS), FRONT[1]
