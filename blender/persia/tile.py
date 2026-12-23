"""The tile sun: a round panel of moarraq, glazed tile cut piece by piece as on the mosques of Isfahan. The Simorgh turns in
a sky of cobalt and turquoise vines, her tail running once round the sun."""
import cv2
import numpy as np
from numba import njit
from . import SUN, kit as K, spots
from .kit import lin, mix, smooth, path, unit, UP, arc

PX, SIDE = 4600, 2.30                       # the drawing's size, in dots and metres
DEPTH = 0.030                               # its bed, over its own back
GOLD, WALNUT, GROUT = lin('#d9a441'), lin('#5a3822'), lin('#4b4742')
G = dict(cobalt='#17348f', night='#0f2160', turq='#1fa39c', pale='#7fcfc2', white='#f3ead6', amber='#dc9a2c', green='#2f8055', plum='#3a1c30', red='#b0452c', black='#15101a', sky='#4a86cf')


class Drawing:
    """Pieces laid one over another; what stays in sight of each is a tile."""
    def __init__(self):
        self.lab = np.zeros((PX, PX), np.int32)
        self.ink = [None]

    def dots(self, pts):
        p = np.asarray(pts, float)[:, :2]
        return np.round(np.stack([(p[:, 0] / SIDE + 0.5) * PX, (0.5 - p[:, 1] / SIDE) * PX], 1) * 16).astype(np.int32)

    def add(self, pts, colour, lift=0.0, dome=0.0):
        self.ink.append((colour, lift, dome))
        cv2.fillPoly(self.lab, [self.dots(pts)], len(self.ink) - 1, shift=4)

    def disc(self, c, r, colour, lift=0.0, n=40):
        a = np.linspace(0, 2 * np.pi, n, endpoint=False)
        self.add(np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1), colour, lift)

    def mask(self, f):
        x = (np.arange(PX) + 0.5) / PX * SIDE - SIDE / 2
        return f(x[None, :], -x[:, None])


def outline(spine, w, shape='round', n=26):
    """A feather's outline round its line."""
    s = K.stations(n, 1.7)
    c = path(spine, at=s)
    T = unit(np.gradient(c, axis=0)); L = np.stack([-T[:, 1], T[:, 0]], 1)
    f = (K.SHAPES[shape](s) if isinstance(shape, str) else shape(s))[:, None] * w
    return np.vstack([c + L * f, (c - L * f)[::-1]])


def strip(D, spine, w, cut, colours, lift=0.006):
    """A band along a line, cut across into tiles of the colours in turn. w(s): half-width."""
    n = 400
    c = path(spine, n); s = np.linspace(0, 1, n)
    T = unit(np.gradient(c, axis=0)); L = np.stack([-T[:, 1], T[:, 0]], 1)
    ww = w(s)[:, None]
    m = max(1, int(round(K.length(c) / cut)))
    for i in range(m):
        a, b = int(i / m * (n - 1)), int((i + 1) / m * (n - 1))
        k = np.arange(a, b + 1)
        # Slanted cuts, as barbs lie.
        for side, col in ((1, colours[0]), (-1, colours[1])):
            col = col[i % len(col)] if isinstance(col, (list, tuple)) else col
            o = np.clip(k + (ww[k, 0] * 0.9 / K.length(c) * n).astype(int), 0, n - 1)
            D.add(np.vstack([c[k], (c[o] + L[o] * side * ww[o])[::-1]]), col, lift)


def hook(p, d, out, l, turn, n=7):
    """A flame's line: leaves along d, swings out to one side and flicks back."""
    a = turn * smooth(0.0, 1.0, np.linspace(0, 1, n))
    q = [np.array(p, float)]
    for i in range(1, n):
        q.append(q[-1] + (d * np.cos(a[i]) + out * np.sin(a[i])) * l / (n - 1))
    return np.array(q)


def flower(D, c, r, petals, colours, a0=0.0, lift=0.003):
    for i in range(petals):
        a = a0 + 2 * np.pi * i / petals
        d = np.array([np.cos(a), np.sin(a)])
        D.add(outline([np.array(c) + d * r * 0.16, np.array(c) + d * r * 0.6, np.array(c) + d * r], r * 0.36, 'round', 14), colours[0], lift)
    D.disc(c, r * 0.34, colours[1], lift + 0.002, 20)


def draw():
    D = Drawing()
    rng = np.random.default_rng(6)
    R1, R0 = 1.115, 0.925                      # the border's outer and inner edge
    D.disc((0, 0), R1, 'night', n=200)
    # ---------------- the border: ogee petals round the sun, a trefoil between each two
    n = 28
    for i in range(n):
        a = 2 * np.pi * i / n
        turn = lambda q: np.stack([np.array(q)[:, 0] * np.cos(a) - np.array(q)[:, 1] * np.sin(a), np.array(q)[:, 0] * np.sin(a) + np.array(q)[:, 1] * np.cos(a)], 1)
        half = np.pi * R0 / n
        def petal(k, base, tip):
            q = [(base, 0), (base, half * k), (base + (tip - base) * 0.45, half * k * 1.02), (base + (tip - base) * 0.78, half * k * 0.42), (tip, 0)]
            c = path(q[1:], 16)
            return np.vstack([[q[0]], c, (c * [1, -1])[::-1]])
        D.add(turn(petal(0.98, R0 + 0.004, R1 - 0.018)), 'white')
        D.add(turn(petal(0.80, R0 + 0.004, R1 - 0.040)), 'turq' if i % 2 else 'cobalt')
        D.add(turn(petal(0.46, R0 + 0.018, R1 - 0.080)), 'amber')
        D.add(turn(petal(0.24, R0 + 0.030, R1 - 0.105)), 'plum' if i % 2 else 'red')
        b = a + np.pi / n
        d = np.array([np.cos(b), np.sin(b)]); o = np.array([-d[1], d[0]])
        c = d * (R1 - 0.034)
        for k in (-1, 0, 1):
            D.add(outline([c - d * 0.018, c + d * 0.004 + o * k * 0.012, c + d * 0.022 * (1 if k == 0 else 0.35) + o * k * 0.030], 0.0105, 'leaf', 12), 'pale' if k else 'amber')
    rim = 0.010
    for r, col in ((R0 + rim, 'turq'), (R0 - 0.012, 'white')):
        m = 84
        for i in range(m):
            a = np.linspace(i / m, (i + 1) / m, 6) * 2 * np.pi
            D.add(np.vstack([np.stack([np.cos(a), np.sin(a)], 1) * r, (np.stack([np.cos(a), np.sin(a)], 1) * (r - 0.018))[::-1]]), col)
    F = R0 - 0.030                            # the sky's radius
    D.disc((0, 0), F, 'cobalt', n=200)

    # ---------------- the sky: turquoise vines curling out of one another, leaves and blossoms on them
    vines = [((-0.60, 0.50), 0.20, 1.3, 200, 1), ((-0.70, -0.05), 0.17, 1.25, 80, -1), ((0.62, 0.42), 0.21, 1.3, -30, -1), ((0.42, 0.74), 0.15, 1.2, 20, 1), ((-0.33, 0.76), 0.14, 1.2, 160, -1), ((0.10, -0.30), 0.17, 1.3, 90, 1), ((-0.34, -0.36), 0.17, 1.3, 30, -1),
             ((0.78, 0.05), 0.12, 1.15, 100, 1), ((0.42, -0.26), 0.13, 1.2, 200, -1), ((0.70, 0.62 - 0.02), 0.08, 1.0, 40, 1), ((-0.78, 0.24), 0.10, 1.1, -60, 1), ((0.40, 0.18), 0.12, 1.2, 120, 1)]
    before = D.lab.copy()
    for c, r, t, a0, way in vines:
        sp = K.spiral(c, r, t, np.radians(a0), 60, 0.10, way)
        strip(D, sp, lambda s: 0.0125 * (1 - 0.35 * s), 0.055, (['turq'], ['turq']), 0.003)
        T = unit(np.gradient(sp, axis=0))
        for j in (6, 14, 23, 33):
            o = np.array([-T[j][1], T[j][0]]) * (-way)
            l = 0.075 * (1 - j / 70)
            e = sp[j] + o * l * 0.62 + T[j] * l * 0.75
            D.add(outline([sp[j] + o * 0.010, sp[j] + o * l * 0.5 + T[j] * l * 0.22, e], 0.0175 * (1 - j / 90), 'leaf', 14), ['pale', 'green', 'amber', 'pale'][(j // 7) % 4], 0.003)
        flower(D, sp[-1], 0.044 if r > 0.13 else 0.032, 6, [('white', 'amber'), ('amber', 'red'), ('white', 'red')][int(rng.integers(3))], rng.uniform(0, 1))

    out = D.mask(lambda x, y: x * x + y * y > (F - 0.004) ** 2)
    D.lab[out] = before[out]

    # ---------------- the tail, once round the sun
    ring = lambda a0, a1, r0, r1, m=9, w=0.0: [(np.cos(np.radians(a)) * r + 0, np.sin(np.radians(a)) * r) for a, r in zip(np.linspace(a0, a1, m), r0 + (r1 - r0) * np.linspace(0, 1, m) + w * np.sin(np.linspace(0, np.pi * 3, m)))]
    plumes = [([(0.20, -0.09), (0.50, -0.02), (0.72, -0.20), *ring(-32, -178, .775, .80, 9, .025), (-0.76, 0.12)], 0.060, ('turq', 'white'), 'amber'),
              ([(0.20, -0.13), (0.44, -0.12), (0.56, -0.30), *ring(-46, -150, .600, .600, 7, .03), (-0.62, -0.16)], 0.050, ('amber', 'pale'), 'red'),
              ([(0.18, -0.16), (0.34, -0.22), (0.34, -0.36), (0.16, -0.46), (-0.08, -0.46), (-0.26, -0.38), (-0.30, -0.24)], 0.040, ('sky', 'white'), 'turq')]
    for spine, w, (ca, cb), flame in plumes:
        width = lambda s, w=w: w * (0.5 + 0.5 * smooth(0, 0.12, s)) * (1 - 0.72 * smooth(0.5, 1.0, s))
        c = path(spine, 300); T = unit(np.gradient(c, axis=0)); L = K.length(c)
        m = int(L / 0.072)
        for i in range(m):
            for sd in (1, -1):
                j = int((0.05 + 0.90 * (i + (0.5 if sd > 0 else 0)) / m) * 299)
                o = np.array([-T[j][1], T[j][0]]) * sd; ww = width(j / 299)
                l = (0.092 - 0.030 * j / 299) * (1.0 if i % 3 else 1.35) * (w / 0.055)
                q = hook(np.append(c[j] + o * ww * 0.5, 0), np.append(T[j] + o * 0.15, 0) / 1.01, np.append(o, 0), l, 1.0, 7)[:, :2]
                D.add(outline(q, l * 0.24, 'tongue', 14), flame if (i % 2) else ca, 0.004)
        strip(D, spine, width, 0.055, ([ca, ca, 'white'], [cb, cb, flame]), 0.007)
        # A dark line down the middle and a round eye at the end.
        e, t = c[-1], T[-1]
        for r, col in ((0.052, 'amber'), (0.040, 'night'), (0.028, 'turq'), (0.015, 'white')):
            D.disc(e + t * 0.02, r * w / 0.055, col, 0.009, 26)

    def fan(base, n, angle, long, wide, colours, shape='round', start=0.0, end=1.0, bend=0.06, lift=0.006, tip=None, ribs=True):
        b = path(base, 200)
        I = lambda v, k: np.interp(k, np.linspace(0, 1, len(v)), v)
        for i in range(n):
            k = i / (n - 1); p = b[int((start + (end - start) * k) * 199)]
            a = np.radians(I(angle, k)); l = I(long, k); d = np.array([np.cos(a), np.sin(a)]); s = np.array([-d[1], d[0]])
            q = np.array([p + d * l * t + s * bend * l * np.sin(np.pi * t * 0.9) for t in np.linspace(0, 1, 6)])
            w = I(wide, k) / 2
            col = colours[i % len(colours)]
            D.add(outline(q, w, shape), tip or 'white', lift)
            D.add(outline(np.vstack([q[:-1], q[-2] + (q[-1] - q[-2]) * 0.55]), w * 0.80, shape), col, lift + 0.0015)
            if ribs and w > 0.018:
                D.add(outline([q[1], q[2], q[3], q[4]], w * 0.16, 'blade', 12), 'white' if col != 'white' else 'amber', lift + 0.0025)

    # ---------------- the wings
    far = [(-0.20, 0.02), (-0.31, 0.20), (-0.30, 0.42), (-0.16, 0.62), (0.04, 0.74)]
    fan(far, 8, (8, 14, 22, 32), (.36, .44, .48, .46), (.060, .058, .052), ('red', 'amber'), 'blade', .62, .99, -.05, 0.004, 'white')
    fan(far, 10, (-20, 4, 10, 16), (.24, .30, .32, .30), (.068, .070, .062), ('sky',), 'long', .20, .90, -.05, 0.005, 'pale')
    fan(far, 11, (-36, -4, 6, 14), (.13, .17, .18, .17), (.062, .066, .056), ('green',), 'round', .12, .95, -.05, 0.006, 'white')
    strip(D, far, lambda s: 0.030 * (0.7 + 0.5 * np.sin(np.pi * s)), 0.050, (['white', 'amber'], ['turq']), 0.008)
    near = [(-0.02, 0.00), (0.02, 0.17), (0.13, 0.35), (0.30, 0.50), (0.50, 0.59)]
    fan(near, 9, (-30, -16, -4, 10), (.32, .40, .43, .38), (.066, .064, .056), ('red', 'amber'), 'blade', .66, .995, -.05, 0.007, 'white')
    fan(near, 11, (-50, -30, -20, -12), (.26, .34, .37, .34), (.076, .078, .070), ('sky',), 'long', .16, .88, -.05, 0.008, 'pale')
    fan(near, 12, (-70, -40, -26, -12), (.15, .20, .22, .20), (.070, .074, .064), ('green',), 'round', .08, .95, -.05, 0.009, 'white')
    fan(near, 14, (-84, -48, -30, -14), (.08, .105, .11, .10), (.050, .054, .046), ('amber',), 'round', .05, .97, -.05, 0.010, 'white', False)
    strip(D, near, lambda s: 0.034 * (0.7 + 0.5 * np.sin(np.pi * s)), 0.050, (['white', 'red'], ['turq']), 0.011)

    # ---------------- the body: rows of scales over one another, tail to neck, then the neck up to the head
    axis = path([(0.24, -0.13), (0.08, -0.07), (-0.10, -0.06), (-0.28, -0.08), (-0.42, -0.04), (-0.49, 0.08), (-0.49, 0.22), (-0.48, 0.31), (-0.465, 0.385)], 300)
    rad = lambda s: np.interp(s, [0, .12, .32, .50, .66, .80, .92, 1], [.035, .085, .125, .120, .085, .066, .062, .068])
    T = unit(np.gradient(axis, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1)
    s = 0.0
    r = 0
    while s < 0.985:
        j = int(s * 299); w = rad(s); m = max(3, int(round(2 * w / 0.040)))
        for i in range(m + (r % 2)):
            x = (i + (0.0 if r % 2 else 0.5)) / m * 2 - 1
            if abs(x) > 1.02:
                continue
            p = axis[j] + N[j] * w * 0.93 * x
            d = -T[j] + N[j] * x * 0.25; d /= np.linalg.norm(d)
            l = 0.080 - 0.022 * s
            back = x < -0.15
            col = (('sky', 'turq') if s < 0.62 else ('turq', 'pale')) if back else (('white', 'pale') if s < 0.62 else ('pale', 'white'))
            D.add(outline([p, p + d * l * 0.5, p + d * l], 0.0235, 'scale', 14), 'amber', 0.010)
            D.add(outline([p, p + d * l * 0.45, p + d * l * 0.86], 0.0180, 'scale', 14), col[(i + r) % 2], 0.011)
        s += 0.034 / K.length(axis); r += 1
    for i, (a, l, c) in enumerate([(58, .19, 'white'), (44, .18, 'red'), (28, .16, 'amber'), (10, .14, 'red')]):
        a = np.radians(a); d = np.array([np.cos(a), np.sin(a), 0])
        D.add(outline(hook((-0.10, -0.05, 0), d, np.array([-d[1], d[0], 0]), l, -0.7, 8)[:, :2], 0.024, 'flame', 18), c, 0.013)

    # ---------------- the head
    H = np.array([-0.50, 0.385]); S = 0.36
    at = lambda q: H + np.array(q) @ np.array([[np.cos(-.12), np.sin(-.12)], [-np.sin(-.12), np.cos(-.12)]]) * S
    for i, (rest, c) in enumerate([([(0.10, 0.14), (0.30, 0.34), (0.55, 0.30), (0.78, 0.46), (0.98, 0.40)], 'turq'), ([(0.14, 0.08), (0.36, 0.14), (0.58, 0.04), (0.84, 0.14)], 'amber'), ([(0.04, 0.18), (0.16, 0.40), (0.36, 0.52), (0.50, 0.74)], 'red'), ([(0.15, 0.02), (0.36, -0.03), (0.54, -0.16)], 'pale')]):
        c0 = at(rest)
        strip(D, c0, lambda s: 0.0155 * (0.6 + 0.4 * np.sin(np.pi * np.clip(s * 1.4, 0, 1))) * (1 - s) ** 0.5 + 0.0015, 0.05, ([c, 'white'], [c, c]), 0.012)
    skull = path([(-0.21, 0.10), (-0.10, 0.20), (0.05, 0.215), (0.18, 0.12), (0.20, -0.05), (0.12, -0.19), (-0.03, -0.23), (-0.16, -0.17), (-0.21, -0.05), (-0.21, 0.10)], 60)
    D.add(at(skull), 'white', 0.014)
    D.add(at(path([(-0.06, 0.205), (0.05, 0.215), (0.18, 0.12), (0.20, -0.05), (0.12, -0.19), (0.03, -0.22), (0.09, -0.08), (0.08, 0.08), (-0.06, 0.205)], 50)), 'turq', 0.015)
    for i, (x, y, a) in enumerate([(0.085, 0.10, 20), (0.10, 0.02, 0), (0.095, -0.06, -18), (0.06, -0.13, -38)]):
        d = np.array([np.cos(np.radians(a)), np.sin(np.radians(a))])
        D.add(at([np.array([x, y]) + d * t + np.array([-d[1], d[0]]) * w for t, w in ((-0.02, 0.02), (0.05, 0.032), (0.12, 0.0), (0.05, -0.032), (-0.02, -0.02))]), 'white', 0.017)
    D.add(at(path([(-0.17, 0.125), (-0.23, 0.02), (-0.27, -0.045), (-0.36, -0.02), (-0.43, -0.06), (-0.465, -0.15), (-0.49, -0.055), (-0.45, 0.045), (-0.34, 0.12), (-0.17, 0.125)], 60)), 'amber', 0.017)
    D.add(at(path([(-0.21, -0.075), (-0.30, -0.075), (-0.39, -0.115), (-0.29, -0.145), (-0.18, -0.15), (-0.21, -0.075)], 30)), 'amber', 0.016)
    D.add(at(path([(-0.19, -0.16), (-0.225, -0.26), (-0.17, -0.38), (-0.11, -0.27), (-0.11, -0.18), (-0.19, -0.16)], 30)), 'red', 0.017)
    for q in ([(-0.20, 0.13), (-0.27, 0.25), (-0.18, 0.31), (-0.10, 0.27), (-0.13, 0.17)], [(-0.10, 0.19), (-0.12, 0.33), (-0.01, 0.37), (0.04, 0.31), (-0.03, 0.21)], [(0.0, 0.21), (0.04, 0.33), (0.13, 0.31), (0.13, 0.22), (0.07, 0.19)]):
        D.add(at(path([*q, q[0]], 26)), 'red', 0.016)
    D.add(at(path([(-0.205, 0.045), (-0.10, 0.115), (0.02, 0.055), (0.055, 0.03), (-0.05, -0.035), (-0.14, -0.02), (-0.205, 0.045)], 40)), 'black', 0.018)
    D.add(at(path([(-0.178, 0.045), (-0.10, 0.092), (-0.005, 0.045), (-0.055, -0.010), (-0.13, -0.002), (-0.178, 0.045)], 40)), 'white', 0.0185)
    D.disc(at([(-0.092, 0.042)])[0], 0.046 * S, 'amber', 0.019, 26)
    D.disc(at([(-0.092, 0.042)])[0], 0.026 * S, 'black', 0.0195, 20)
    return D


@njit(cache=True)
def ears(x, y):
    """The triangles of one outline, by cutting ears."""
    n = len(x); idx = np.arange(n); out = np.empty((max(n - 2, 0), 3), np.int64); m = 0
    while n > 3:
        best, bi = -9.0, -1
        for i in range(n):
            a, b, c = idx[(i + n - 1) % n], idx[i], idx[(i + 1) % n]
            cr = (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a])
            if cr <= 1e-14:
                continue
            ok = True
            for j in range(n):
                p = idx[j]
                if p == a or p == b or p == c:
                    continue
                d1 = (x[b] - x[a]) * (y[p] - y[a]) - (x[p] - x[a]) * (y[b] - y[a])
                d2 = (x[c] - x[b]) * (y[p] - y[b]) - (x[p] - x[b]) * (y[c] - y[b])
                d3 = (x[a] - x[c]) * (y[p] - y[c]) - (x[p] - x[c]) * (y[a] - y[c])
                if d1 >= 0 and d2 >= 0 and d3 >= 0:
                    ok = False
                    break
            if ok:
                l = max((x[a] - x[c]) ** 2 + (y[a] - y[c]) ** 2, 1e-18)
                q = cr / l
                if q > best:
                    best, bi = q, i
        if bi < 0:
            bi = 0
        out[m, 0], out[m, 1], out[m, 2] = idx[(bi + n - 1) % n], idx[bi], idx[(bi + 1) % n]
        m += 1
        for j in range(bi, n - 1):
            idx[j] = idx[j + 1]
        n -= 1
    if n == 3:
        out[m, 0], out[m, 1], out[m, 2] = idx[0], idx[1], idx[2]; m += 1
    return out[:m]


def covers(x, y, tri):
    """Whether the triangles fill the outline once: none of them turned over, none across another."""
    a, b, c = tri.T
    each = ((x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a])) / 2
    whole = np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) / 2
    return each.min() > -1e-10 and abs(each.sum() - whole) < 1e-3 * whole


def tiles(P, D, rng, fine):
    """Every patch still in sight becomes a tile: its corners cut, its edge bevelled down to the mortar, each set by hand."""
    from scipy import ndimage, spatial
    lab = D.lab
    # The sky is cut into small pieces, as a cutter would, so no tile is larger than a hand.
    sky = [i for i, k in enumerate(D.ink) if k and k[0] in ('cobalt', 'night') and k[1] == 0.0]
    big = [i for i in sky if (lab == i).sum() > 60000]
    pts = rng.uniform(0, PX, (900, 2))
    gy, gx = np.mgrid[0:PX:23, 0:PX:23]
    cells = np.stack([gy.ravel(), gx.ravel()], 1).astype(float)
    for _ in range(12):
        own = spatial.cKDTree(pts).query(cells)[1]
        cnt = np.maximum(np.bincount(own, minlength=len(pts)), 1)
        pts = np.stack([np.bincount(own, cells[:, j], len(pts)) / cnt for j in (0, 1)], 1)
    yy, xx = np.mgrid[0:PX:4, 0:PX:4]
    near = spatial.cKDTree(pts).query(np.stack([yy.ravel(), xx.ravel()], 1))[1].reshape(yy.shape)
    near = np.repeat(np.repeat(near, 4, 0), 4, 1)[:PX, :PX]
    total = lab.copy()
    for b in big:
        m = lab == b
        total[m] = len(D.ink) + near[m]
    high = np.array([k[1] if k else 0.0 for k in D.ink])[lab]      # how proud each dot of the drawing stands
    grout = int(round(0.0011 / SIDE * PX))
    k3, wide = np.ones((3, 3), np.uint8), np.ones((13, 13), np.uint8)
    V, NN, CC, FF, DD, WW, off = [], [], [], [], [], [], 0
    n = odd = 0
    for i, bx in enumerate(ndimage.find_objects(total), 1):
        if bx is None:
            continue
        src = D.ink[lab[bx][total[bx] == i][0]]
        sub = np.pad((total[bx] == i).astype(np.uint8), 2)
        sub = cv2.erode(sub, k3, iterations=1 if i >= len(D.ink) else grout)
        cnt, parts = cv2.connectedComponents(sub, connectivity=4)
        for c in range(1, cnt):
            m = (parts == c).astype(np.uint8)
            if m.sum() * (SIDE / PX) ** 2 < 1.4e-5:
                continue
            ct, h = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
            if len(ct) > 1:
                # A tile with a hole in it is made in two halves, as it has to be on the bench: petals along the sun's
                # rays, everything else along its own length.
                for q, hh in zip(ct, h[0]):
                    if hh[3] >= 0:
                        mid = q[:, 0].mean(0)
                        at = np.array([(mid[0] - 2 + bx[1].start) / PX - 0.5, (mid[1] - 2 + bx[0].start) / PX - 0.5])
                        if np.linalg.norm(at) * SIDE > 0.90:
                            d = at / np.linalg.norm(at)
                        else:
                            ys, xs = np.nonzero(m)
                            w, e = np.linalg.eigh(np.cov(np.stack([xs, ys])))
                            d = e[:, 1]
                        cv2.line(m, tuple(int(z) for z in np.round(mid - d * 9999)), tuple(int(z) for z in np.round(mid + d * 9999)), 0, 2 * grout + 1)
                cnt2, p2 = cv2.connectedComponents(m, connectivity=4)
                todo = [(p2 == z).astype(np.uint8) for z in range(1, cnt2)]
            else:
                todo = [m]
            for mm in todo:
                area = mm.sum() * (SIDE / PX) ** 2
                if area < 1.4e-5:
                    continue
                ct, _ = cv2.findContours(mm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
                q = max(ct, key=len)[:, 0].astype(float)
                if len(q) < 8:
                    continue
                q = ndimage.gaussian_filter1d(q, 2.2, axis=0, mode='wrap')
                got = shaped(q, bx, area, fine)
                if got is None:
                    odd += 1
                    continue
                x, y, ix, iy, tri, bev = got
                # Its side in full, with a cut edge, where it stands proud of a neighbour; one slope down into the joint
                # where they lie level.
                edge = high[bx][cv2.dilate(mm, wide)[2:-2, 2:-2] > 0]
                proud = src[1] - edge.min() > 0.0035
                m0 = len(x)
                e = np.stack([np.roll(x, -1) - x, np.roll(y, -1) - y], 1); e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
                nr = np.stack([e[:, 1], -e[:, 0]], 1); vn = unit(nr + np.roll(nr, 1, 0))
                lift = DEPTH + 0.006 + src[1] + rng.uniform(-0.0004, 0.0004)
                tl = rng.normal(0, 0.016, 2)
                cx, cy = ix.mean(), iy.mean()
                z = lift - (ix - cx) * tl[0] - (iy - cy) * tl[1]
                side = np.column_stack([vn, np.zeros(m0)])
                top, foot = np.stack([ix, iy, z], 1), np.stack([x, y, np.full(m0, DEPTH - 0.001)], 1)
                col = lin(G[src[0]]) * rng.uniform(0.84, 1.14) * (1 + rng.normal(0, 0.03, 3))
                # The glaze pools darker toward the edge of a tile, and the cut edge shows the clay.
                clay = lin('#c79a78')
                rows = [(top, np.tile(unit(np.array([tl[0], tl[1], 1.0])), (m0, 1)), col), (top, unit(side + UP * 1.3), col), (np.stack([x, y, z - bev], 1), unit(side + UP * 0.6), mix(col, clay, 0.45)), (foot, side, clay * 0.8)]
                if not (proud and fine):
                    rows[2:] = [(foot, unit(side + UP * 0.35), mix(col, clay, 0.75) * 0.9)]
                q = np.arange(m0); r = (q + 1) % m0
                f = [tri]
                for o in range(1, len(rows) - 1):
                    f += [np.stack([o * m0 + q, (o + 1) * m0 + q, (o + 1) * m0 + r], 1), np.stack([o * m0 + q, (o + 1) * m0 + r, o * m0 + r], 1)]
                V.append(np.concatenate([a for a, _, _ in rows])); NN.append(np.concatenate([a for _, a, _ in rows])); CC.append(np.concatenate([np.tile(a, (m0, 1)) for _, _, a in rows]))
                FF.append(np.vstack(f) + off); off += len(rows) * m0
                DD.append(np.full(len(rows) * m0, rng.random()))
                # Brushwork under the glaze: one blossom on each larger tile of the tail and border; the sky stays plain.
                w = [np.stack([ix, iy], 1), np.stack([ix, iy], 1), np.stack([x, y], 1), np.stack([x, y], 1)][:len(rows)]
                if area > 0.0007 and src[0] not in ('cobalt', 'night') and src[1] < 0.0135 and cv2.pointPolygonTest(w[0].astype(np.float32)[:, None], (float(cx), float(cy)), True) > 0.009:
                    WW.append((np.vstack(w) - [cx, cy]) / (1.3 * np.sqrt(min(area, 0.0022))) + 0.5)
                else:
                    WW.append(np.zeros((len(rows) * m0, 2)))
                n += 1
    V, NN, CC, FF = np.vstack(V), np.vstack(NN), np.vstack(CC), np.vstack(FF)
    p = P.add('tiles', V, K.face_out(V, FF, NN), NN, CC, 0.66, 0.0, V[:, :2], 'glaze')
    p['D'][:, 3], p['I'] = np.concatenate(DD), np.vstack(WW)
    print(n, 'tiles,', odd, 'left out', flush=True)


def shaped(q, bx, area, fine):
    """A tile's outline with only the corners an eye can tell, the inner edge of its bevel, and the top's triangles."""
    for close in ((1.2, 0.75, 0.4) if fine else (2.4, 1.2, 0.75, 0.4)):
        a = cv2.approxPolyDP(q.astype(np.float32)[:, None], close, True)[:, 0].astype(float)
        if len(a) < 3:
            continue
        x = (a[:, 0] - 2 + bx[1].start) / PX * SIDE - SIDE / 2
        y = SIDE / 2 - (a[:, 1] - 2 + bx[0].start) / PX * SIDE
        if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:
            x, y = x[::-1].copy(), y[::-1].copy()
        e = np.stack([np.roll(x, -1) - x, np.roll(y, -1) - y], 1); e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
        nr = np.stack([e[:, 1], -e[:, 0]], 1); vn = unit(nr + np.roll(nr, 1, 0))
        bev = min(0.0016, 0.18 * np.sqrt(area))
        for bev in (bev, bev * 0.5, bev * 0.2, 0.0):          # a narrow tile takes a finer bevel, or its top would cross itself
            ix, iy = x - vn[:, 0] * bev, y - vn[:, 1] * bev
            tri = ears(ix, iy)
            if covers(ix, iy, tri):
                return x, y, ix, iy, tri, bev
    return None


def ring(P, name, r, prof, colour, shine, metal, kind, n):
    """A round moulding: `prof` its outline from the outer foot over to the inner foot, as (out from r, height)."""
    a = np.linspace(0, 2 * np.pi, n + 1)
    p = np.asarray(prof, float)
    V = np.stack([(r + p[None, :, 0]) * np.cos(a)[:, None], (r + p[None, :, 0]) * np.sin(a)[:, None], np.broadcast_to(p[None, :, 1], (n + 1, len(p)))], -1)
    t = np.gradient(p, axis=0); nn = np.stack([t[:, 1], -t[:, 0]], 1)
    if nn[len(p) // 2, 1] < 0:
        nn = -nn
    N = np.stack([nn[None, :, 0] * np.cos(a)[:, None], nn[None, :, 0] * np.sin(a)[:, None], np.broadcast_to(nn[None, :, 1], (n + 1, len(p)))], -1)
    # Across is measured over the moulding, or the grain would run out into blocks down its steep sides.
    over = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    D = np.stack([np.broadcast_to((a * r)[:, None], (n + 1, len(p))), np.broadcast_to(over[None], (n + 1, len(p)))], -1)
    V, N = V.reshape(-1, 3), unit(N.reshape(-1, 3))
    P.add(name, V, K.face_out(V, K.grid_faces(n + 1, len(p)), N), N, colour, shine, metal, D.reshape(-1, 2), kind)


def rim(P, k, q):
    """The frame, `k` faces round and every `q`th place of its curves: a brass bead, a walnut hollow and round, a thin brass
    line, a walnut foot that ends short of the wall, so the strip of light behind it shows round the whole sun."""
    ring(P, 'bead', 1.1235, [(-0.0065, 0.030), *arc((0, 0.040), 0.0065, 180, 0, 7)[::q], (0.0065, 0.030)], GOLD, 0.8, 1, 'plain', k)
    ring(P, 'hollow', 1.130, [(0.0, 0.028), (0.0, 0.043), (0.003, 0.0468), (0.008, 0.0475), (0.016, 0.0447), (0.025, 0.0432), (0.034, 0.0445), (0.042, 0.0485), (0.047, 0.0530), (0.052, 0.0560)], WALNUT, 0.45, 0, 'wood', k)
    ring(P, 'line', 1.1855, [(-0.0045, 0.050), *arc((0, 0.0575), 0.0045, 180, 0, 7)[::q], (0.0045, 0.050)], GOLD, 0.8, 1, 'plain', k)
    ring(P, 'round', 1.190, [(0.0, 0.050), (0.0015, 0.0575), *arc((0.026, 0.044), 0.026, 150, 0, 9)[::q], (0.052, 0.030), (0.057, 0.027), (0.057, 0.0), (0.050, -0.0015)], WALNUT * 1.1, 0.5, 0, 'wood', k)


def far(near):
    """What stands there from across the room, a few thousand faces: the page lays a picture of the whole sun over it, so it
    needs only the frame's shape and the height of the tiles, which stand a little proud of each other."""
    P = K.Piece()
    V = near['V'] - [*SUN['at'], SUN['off']]
    top = (near['N'][:, 2] > 0.9) & (np.hypot(V[:, 0], V[:, 1]) < 1.118) & (V[:, 2] < 0.2)
    n, m = 17, 73
    r, a = np.linspace(0, 1.122, n), np.linspace(0, 2 * np.pi, m)
    g = np.stack([r[:, None] * np.cos(a), r[:, None] * np.sin(a)], -1).reshape(-1, 2)
    # The height of the tiles round about, evened over a hand's breadth.
    z = np.array([np.average(V[top, 2], weights=np.exp(-((V[top, :2] - q) ** 2).sum(1) / (2 * 0.035 ** 2)) + 1e-9) for q in g])
    at, up = np.column_stack([g, z]), np.tile(UP, (len(g), 1))
    P.add('mortar', at, K.face_out(at, K.grid_faces(n, m), up), up, GROUT, 0.05, 0, g, 'plain')
    rim(P, 72, 2)
    P.move((*SUN['at'], SUN['off']))
    return P


def build(fine=True):
    P = K.Piece()
    D = draw()
    tiles(P, D, np.random.default_rng(12), fine)
    # The bed of lime mortar, fine enough to take the light under every edge.
    n, m = (24, 91) if fine else (12, 49)
    r = np.linspace(0, 1.122, n); a = np.linspace(0, 2 * np.pi, m)
    V = np.stack([r[:, None] * np.cos(a), r[:, None] * np.sin(a), np.full((n, m), DEPTH + 0.0015)], -1).reshape(-1, 3)
    N = np.tile(UP, (len(V), 1))
    P.add('mortar', V, K.face_out(V, K.grid_faces(n, m), N), N, GROUT, 0.05, 0, V[:, :2], 'plain')
    rim(P, *((140, 1) if fine else (72, 2)))
    for i in range(72):
        t = 2 * np.pi * i / 72
        K.dome(P, f'stud{i}', (1.156 * np.cos(t), 1.156 * np.sin(t), 0.0435), 0.0062, colour=GOLD, metal=1, shine=0.85, seg=10 if fine else 6, rings=3 if fine else 2, h=0.8)
    P.move((*SUN['at'], SUN['off']))
    spots.add(P, fine)
    return P
