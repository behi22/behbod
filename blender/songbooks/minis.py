"""The other twelve miniatures for the lacquered books. Like the first five, each stays inside its medallion, the mask `m`."""
import math
import numpy as np
from brush import lined, lobed, mix, tone
from lacquer import both_, cloud, crescent, CX, CY, cypress, H_, lantern, RX, RY, ruled, W
from ornament import arch, around, filigree, flower, leaf, rect, rim, star
from paint import bend, blur, clamp, grid, light, oval, over, put, ramp, TAU

INK = '#1a1428'


def at(P): return [(CX + a, CY + b) for a, b in P]
def sky(c, m, *stops): over(c.rgb, ramp(list(stops), ruled()), m)
def stars(c, m, r, n, low=0.6, big=12): c.leafed([star(CX + (r.random() - 0.5) * 2.1 * RX, CY - RY + r.random() * 2 * RY * low, 3 + r.random() ** 4 * big, 4 if r.random() < 0.7 else 8, 0.30) for _ in range(n)], m)


def hill(c, m, r, b, a, col, to, s, f, tufts=40, bloom=('#ffffff', '#e8515f', '#ffd9e2'), deep=90):
    """A hill like coral, its edge knobbed, tufts of flowers on it. Gives back its line."""
    X = np.linspace(CX - 580, CX + 580, 260); Y = b - a * (0.62 + 0.36 * np.sin(X / 150 * f + s) + 0.10 * np.abs(np.sin(X / 31 + s))); P = np.stack([X, Y], 1); c.shape(np.concatenate([P, [(CX + 580, CY + 780), (CX - 580, CY + 780)]]), to, col, math.pi / 2, tone(col, 0.42), 3, clip=m)
    for k in range(1, 5): c.lines([lined(P + [0, 13 * k + 2 * k * k], 2.2)], tone(col, 0.86), 0.5 - k * 0.08, m)
    for i in range(tufts):
        j = r.integers(260); px, py = X[j], Y[j] + 26 + r.random() * deep; c.lines([leaf(px, py, 20, -math.pi / 2 + d, 0.24, 0.2) for d in (-0.65, 0, 0.65)], tone(col, 0.55), clip=m)
        if i % 2 == 0 and bloom: c.shape(oval(px, py - 19, 5, n=10), bloom[i // 2 % len(bloom)], line=tone(col, 0.3), wide=1.2, clip=m)
    return lambda q: float(np.interp(q, X, Y))


def rocks(c, m, r, peaks, col, to, snow=None):
    """Mountains as the miniatures have them: heaped knuckles of rock, each with its own light."""
    for px, py, w, h in peaks:
        n = 7; L = [(px - w * (1 - t) ** 0.9 + 12 * math.sin(t * 19 + px), py + h * (1 - t)) for t in np.linspace(0, 1, n)]; R = [(px + w * t ** 1.1 + 12 * math.sin(t * 17 + py), py + h * t) for t in np.linspace(0.12, 1, n)]; P = bend(L + R, n=10); c.shape(np.concatenate([P, [(px + w, py + h + 260), (px - w, py + h + 260)]]), to, col, 1.1, tone(col, 0.35), 3, clip=m)
        for k in range(1, 6): c.lines([lined(bend([(a * (1 - 0.10 * k) + px * 0.10 * k + 6 * k, b + 22 * k) for a, b in L + R], n=8), 2)], tone(to, 1.35), 0.42 - 0.05 * k, m)
        if snow: c.shape(bend([(px - w * 0.30, py + h * 0.26), (px - w * 0.10, py + h * 0.05), (px, py - 4), (px + w * 0.12, py + h * 0.10), (px + w * 0.32, py + h * 0.30), (px + w * 0.16, py + h * 0.24), (px + w * 0.05, py + h * 0.34), (px - w * 0.10, py + h * 0.22), (px - w * 0.20, py + h * 0.32)], True, 6), snow, '#b9cfe8', math.pi / 2, tone(col, 0.35), 2, clip=m)


def sea(c, m, hz, r, col='#5f93b4', n=30, silver=0.25, deep=560):
    """The water's own lines, row on row of small scales."""
    for i in range(n):
        u = i / (n - 1); yy = hz + 12 + u ** 1.3 * deep; amp, per = 3 + 10 * u, 15 + 32 * u; s = np.arange(CX - 560, CX + 561, 4.0); L = np.stack([s, yy - amp * np.abs(np.sin((s - CX) / per + (i % 2) * math.pi / 2))], 1); c.lines([lined(L, 1.6 + 1.6 * u)], col, 0.8, m)
        for _ in range(4):
            j = int(r.integers(0, len(L) - 40)); r.random() < silver * 3 and c.leafed([lined(L[j:j + 12 + int(r.integers(26))], 2 + 2.4 * u)], m)


def heavens(c, m, seed=41):
    """A traveller's tent under the wheel of the sky."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#0c1140'), (0.4, '#2a2a7c'), (0.62, '#8a4f9a'), (0.74, '#f0a08a')); ox, oy = CX, CY - 165
    # Rings of the heavens: the moon through its month on one, stars on the others, a pearl at the pole.
    for i, R in enumerate((118, 178, 262, 336, 420, 520)): c.leafed([rim(oval(ox, oy, R, n=200), 3.2 if i % 2 else 5)], m)
    for i in range(36): a = i / 36 * TAU; c.leafed([lined([(ox + math.cos(a) * 120, oy + math.sin(a) * 120), (ox + math.cos(a) * 176, oy + math.sin(a) * 176)], 6, 1.6)] if i % 2 else [star(ox + math.cos(a) * 148, oy + math.sin(a) * 148, 9, 4, 0.35)], m)
    for i in range(12):
        a = -math.pi / 2 + i * TAU / 12; px, py = ox + math.cos(a) * 220, oy + math.sin(a) * 220; c.shape(oval(px, py, 34, n=50), '#141a52', line='#cfd6ee', wide=2.4, clip=m); k = abs(6 - i) / 6; s = 1 if i < 6 else -1; q = c.mask([oval(px, py, 29, n=50)])
        if i: c.pearl([oval(px, py, 29, n=50)], i, 16, (q * (1 - c.mask([oval(px - s * 29 * 2.0 * (1 - k), py, 29, n=50)])) if k > 0 else q) * m, seam=0.3)
    for i in range(20): a = i / 20 * TAU + 0.12; c.leafed([star(ox + math.cos(a) * 299, oy + math.sin(a) * 299, 20 if i % 2 else 12, 8 if i % 2 else 4, 0.45)], m)
    stars(c, m, r, 110, 0.55); c.shape(oval(ox, oy, 96, n=90), '#d1567a', '#7a2a6c', math.pi / 2, INK, 4, clip=m); [c.petal(ox, oy, 92, i / 16 * TAU, 15, '#f3a08c', '#fff0e2', '#7a2a4c', -0.1) for i in range(16)]; c.pearl([oval(ox, oy, 46, n=60)], 5, 26, m, seam=0.25); c.lines([rim(oval(ox, oy, 46, n=60), 3.4)], '#7a2a4c', clip=m)
    hill(c, m, r, CY + 330, 120, '#a86a9a', '#f3b3a0', 1.0, 1.0, 0); g = hill(c, m, r, CY + 430, 130, '#3f6f8a', '#8fc0bc', 3.4, 1.2, 30); hill(c, m, r, CY + 640, 170, '#1f5a5c', '#4f9a80', 0.4, 0.8, 60, deep=200)
    for dx, h in ((-400, 330), (-330, 250), (372, 340), (440, 260)): cypress(c, CX + dx, CY + 470, h, h * 0.150, m, r)
    # The tent: striped cloth, a valance, a lamp lit inside.
    tx, ty = CX, CY + 540; roof = [(tx - 210, ty - 158), (tx - 90, ty - 236), (tx, ty - 330), (tx + 90, ty - 236), (tx + 210, ty - 158)]; body = [(tx - 192, ty - 158), (tx + 192, ty - 158), (tx + 214, ty), (tx - 214, ty)]; light(c.rgb, '#ffb99a', 0.5 * np.exp(-((grid(W, H_)[0] - tx) ** 2 + (grid(W, H_)[1] - ty + 60) ** 2) / 260 ** 2) * m)
    c.shape(body, '#f3e3da', '#d9b9ae', math.pi / 2, INK, 4, clip=m); [c.shape([(tx - 192 + i * 38.4, ty - 158), (tx - 192 + (i + 0.5) * 38.4, ty - 158), (tx - 214 + (i + 0.5) * 42.8, ty), (tx - 214 + i * 42.8, ty)], '#c23f5c', '#7a2348', math.pi / 2, clip=m) for i in range(10)]; c.shape(bend([(tx - 66, ty), (tx - 52, ty - 90), (tx, ty - 146), (tx + 52, ty - 90), (tx + 66, ty)], n=8), '#ffe3c9', '#f08f78', -math.pi / 2, INK, 4, clip=m); lantern(c, tx, ty - 84, 20, m)
    c.shape(bend(roof[:3], n=10).tolist() + bend(roof[2:], n=10).tolist(), '#2a7f92', '#14406a', math.pi / 2, INK, 4, 0.4, clip=m); c.leafed([lined(bend([(tx + a, ty - 158), (tx + a * 0.44, ty - 238), (tx, ty - 326)], n=10), 4, 2) for a in (-160, -100, -40, 40, 100, 160)], m); [c.shape(bend([(tx - 210 + i * 35, ty - 160), (tx - 210 + (i + 0.5) * 35, ty - 126), (tx - 210 + (i + 1) * 35, ty - 160)], n=6), ('#f3e3da', '#c23f5c')[i % 2], line=INK, wide=2.4, clip=m) for i in range(12)]; c.leafed([lined([(tx, ty - 326), (tx, ty - 372)], 5, 3), oval(tx, ty - 378, 9, n=16)], m)


def barbat(c, m, seed=42):
    """The lute as Persia first made it, hung with roses, pearl coins thrown to it."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#143f3f'), (0.55, '#2f7a68'), (1, '#12353a')); q = np.hypot(grid(W, H_)[0] - CX, grid(W, H_)[1] - CY - 100); light(c.rgb, '#bfe6c4', 0.42 * np.exp(-q / 330) * m); [c.leafed([rim(oval(CX, CY + 130, 330 + i * 60, 360 + i * 66, n=200), 3 - i * 0.4)], m) for i in range(5)]
    S, F = filigree(m * (1 - c.mask([lobed(CX, CY + 120, 330, 420)])), 66, 11, CX, 3.6, 6); c.lines(both_(S), '#0f3436', 0.7, m)
    for a in np.linspace(0.62, 2.52, 9): p = (CX + math.cos(a) * 372, CY + 150 + math.sin(a) * 400); [c.green(p[0], p[1], 92, a + d, '#4f9a72', s) for d, s in ((0.8, 1), (-0.8, -1), (2.4, 1), (-2.4, -1))]
    for i, a in enumerate(np.linspace(0.62, 2.52, 9)): p = (CX + math.cos(a) * 372, CY + 150 + math.sin(a) * 400); c.rose(*p, 58, *(('#d1476b', '#f8bccb'), ('#f0a08a', '#ffe6d6'))[i % 2], '#4a1230', a) if i % 2 == 0 else c.blossom(*p, 44, '#ffffff', '#ffffff', '#4a2a4a', i, 6, '#d1476b')
    half = [(34, -250), (92, -196), (176, -70), (236, 80), (238, 230), (170, 360), (80, 420), (0, 436)]; P = bend(at(half + [(-a, b) for a, b in half[::-1][1:]]), True, 14); c.rgb *= (1 - 0.45 * blur(c.mask([P + [22, 30]]), 22) * m)[..., None]; c.shape(P, '#b8562f', '#6a2422', 0.7, INK, 6, 0.6, clip=m); inner = c.mask([around(P, -26)]) * m; c.leafed([rim(around(P, -15), 5)], m); S, F = filigree(inner * (1 - c.mask([oval(CX, CY + 60, 104), rect(CX - 100, CY + 280, CX + 100, CY + 340)])), 50, 12, CX, 3.2, 8); c.leafed(both_(S), inner); [c.blossom(px, py, R * 1.5, '#fbe3da', '#ffffff', '#5a1a24', i, 5, '#d1476b') for i, (qx, py, R) in enumerate(F) for px in (qx, W - qx)]
    c.shape(oval(CX, CY + 60, 92, n=90), '#2a0f1c', line=INK, wide=4, clip=m); c.leafed([rim(oval(CX, CY + 60, 86, n=90), 6)] + [rim(oval(CX + math.cos(t) * 44, CY + 60 + math.sin(t) * 44, 44, n=50), 4.4) for t in np.arange(10) * TAU / 10], m); c.pearl([oval(CX, CY + 60, 19, n=30)], 3, 14, m)
    c.shape(at([(-34, -236), (34, -236), (26, -520), (-26, -520)]), '#3a1a22', '#6a3a34', 0, INK, 5, clip=m); c.leafed([lined(at([(-30, y), (30, y)]), 4) for y in (-290, -340, -386, -428, -466)], m); c.shape(at([(-30, -516), (30, -516), (22, -556), (-22, -556)]), '#6a3a34', line=INK, wide=4, clip=m); c.pearl([rect(CX - 27, CY - 512, CX + 27, CY - 494)], 8, 14, m)
    for i in range(4):
        for s in (-1, 1): c.shape(lined(at([(s * 24, -526 + i * 9 - 18), (s * 76, -544 + i * 22 - 18)]), 7, 9), '#f0e3da', line=INK, wide=2.4, clip=m)
    c.shape(rect(CX - 88, CY + 300, CX + 88, CY + 324, 8), '#2a0f1c', line=INK, wide=3, clip=m); c.leafed([lined(at([((i - 3.5) * 21, 310), ((i - 3.5) * 6.6, -520)]), 3, 2.2) for i in range(8)], m)
    for i, (px, py, R, f) in enumerate(((-300, -330, 44, 0.9), (290, -350, 46, 0.7), (-190, -440, 34, 0.5), (196, -470, 32, 0.95), (-370, -190, 36, 0.6), (372, -200, 34, 0.9), (-260, -150, 40, 0.95), (268, -120, 38, 0.5), (-400, -10, 30, 0.8), (400, 0, 32, 0.7), (-130, -340, 26, 0.9), (136, -300, 28, 0.6))): t = r.random() * 3; O = lambda k: put(oval(0, 0, R * k, R * k * f, n=50), CX + px, CY + py, 1, t); c.shape(O(1.16) + [3, 5], '#12282f', clip=m); c.leafed([O(1.1)], m, 0.2); c.pearl([O(0.92)], i, 18, m); c.lines([rim(O(0.72), 2.4)] + [put(z * [1, f], CX + px, CY + py, 1, t) for z in [star(0, 0, R * 0.46, 8, 0.5)]], '#5a5f86', clip=m)
    c.bird(CX - 218, CY - 236, 132, False, '#d8675c', '#7a2f48', '#fdeadf', INK, sing=True); c.bird(CX + 220, CY - 222, 128, True, '#4f9ab0', '#1f4f7a', '#fbe6d6', INK)
    c.lines([lined(at([(-330, -168), (-250, -180), (-160, -176)]), 9, 5), lined(at([(330, -160), (250, -168), (160, -164)]), 9, 5)], '#5b4148', clip=m); [c.green(CX + a, CY + b, 44, d, '#5fa87c', s) for a, b, d, s in ((-320, -166, 2.6, 1), (-280, -176, 0.9, 1), (320, -160, 0.5, -1), (280, -166, 2.2, -1))]


def lamps(c, m, seed=43):
    """Lamps going up the mountains by night, and a boat with one more."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#081a38'), (0.35, '#0f4a68'), (0.55, '#3f9a9c'), (0.62, '#a9dcc9')); hz = CY + 150
    for k, (col, y0, s) in enumerate((('#5fe0b8', -330, 0.0), ('#a98ae0', -430, 2.2))): x, y = grid(W, H_); f = CY + y0 + 60 * np.sin(x / 130 + s) + 24 * np.sin(x / 52 + s); t = (f - y) / 210; light(c.rgb, col, 0.75 * (t > 0) * np.exp(-t * 2.4) * (0.6 + 0.4 * np.sin(x / 9 + 4 * np.sin(x / 60))) * m)
    stars(c, m, r, 120, 0.5); rocks(c, m, r, [(CX - 360, CY - 120, 260, 300), (CX + 390, CY - 100, 250, 280)], '#3f7a92', '#8fc9c6', '#eef8fa'); rocks(c, m, r, [(CX - 90, CY - 250, 330, 420), (CX + 220, CY - 160, 280, 330)], '#1f4f78', '#5fa0b0', '#f7fcfd')
    for P in (at([(-96, -190), (-20, -130), (-120, -70), (-10, -10), (-130, 50), (-60, 120)]), at([(226, -100), (170, -40), (260, 20), (190, 80), (240, 130)]), at([(-370, -50), (-310, 0), (-390, 50), (-330, 110)])):
        P = bend(P, n=20); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); c.lines([lined(P, 7, 13)], '#dff0ea', 0.75, m); [lantern(c, np.interp(d, s, P[:, 0]), np.interp(d, s, P[:, 1]) - 8, 8 + 5 * d / s[-1], m) for d in np.arange(10, s[-1], 52)]
    c.shape(rect(CX - 580, hz, CX + 580, CY + 780), '#1f6a86', '#071c38', math.pi / 2, '#0a2440', 3, clip=m); sea(c, m, hz, r, '#5fa8b4')
    for px in (-400, -330, -230, -80, -20, 60, 180, 240, 330, 420): [c.shape(oval(CX + px + r.normal() * 5, hz + 24 + j * 24, 14 + j * 2.4, 3.6 + j * 0.3, n=16), '#ffb99a', alpha=0.85 - j * 0.09, clip=m) for j in range(8)]
    # Houses at the water's edge, small as boxes of sweets.
    for i, px in enumerate(np.arange(-470, 480, 62)): h = 46 + 34 * ((i * 0.618) % 1); wl = ('#e9dde2', '#f0b3a0', '#bfe3e4', '#d9c3e6')[i % 4]; q = CX + px + 6 * math.sin(i * 3); c.shape(rect(q - 27, hz - h, q + 27, hz + 5), wl, tone(wl, 0.72), math.pi / 2, INK, 2.6, clip=m); c.shape(bend([(q - 30, hz - h + 2), (q - 18, hz - h - 22), (q, hz - h - 36), (q + 18, hz - h - 22), (q + 30, hz - h + 2)], n=5), ('#2a8aa0', '#c23f5c')[i % 2], line=INK, wide=2.6, clip=m); c.shape(arch(q, hz + 3, 9, 28), '#ffcfa9', line=INK, wide=2, clip=m)
    bx, by = CX + 40, CY + 400; c.shape(bend([(bx - 210, by - 74), (bx - 130, by - 14), (bx, by), (bx + 130, by - 14), (bx + 220, by - 86), (bx + 160, by + 46), (bx - 150, by + 46)], True, 10), '#c23f5c', '#5a1732', math.pi / 2, INK, 5, 0.5, clip=m); c.leafed([lined(bend([(bx - 186, by - 40), (bx - 100, by + 8), (bx, by + 18), (bx + 100, by + 8), (bx + 192, by - 46)], n=10), 5)] + [star(bx + a, by + 32, 8, 4, 0.4) for a in range(-120, 130, 30)], m)
    c.shape(rect(bx - 5, by - 260, bx + 5, by + 4), '#5b4148', line=INK, wide=3, clip=m); c.shape(bend([(bx + 6, by - 254), (bx + 120, by - 170), (bx + 150, by - 60), (bx + 6, by - 40)], True, 10), '#f7efe6', '#d9b3b0', 0.4, INK, 4, 0.3, clip=m); c.leafed(flower(bx + 62, by - 130, 34, 8), m); c.lines([lined([(bx - 4, by - 236), (bx - 92, by - 190)], 4)], '#5b4148', clip=m); lantern(c, bx - 94, by - 158, 26, m); [c.leafed([lined([(bx - 94 - q, by + 90 + j * 26), (bx - 94 + q, by + 90 + j * 26)], 4)], m) for j in range(6) for q in [26 + 12 * r.random()]]


def nightingale(c, m, seed=44):
    """What the nightingale says to the rose."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#f6dcd6'), (0.5, '#f0b9bd'), (1, '#b8627f')); [c.lines([rim(oval(CX + 90, CY - 120, 120 + i * 62, n=160), 2)], '#c9697f', 0.32, m) for i in range(9)]; cloud(c, CX - 300, CY - 430, 0.72, m, 1); cloud(c, CX + 330, CY - 420, 0.62, m, -1); hill(c, m, r, CY + 660, 180, '#7a3a68', '#c9708a', 1.4, 0.8, 60, ('#ffffff', '#ffd9e2'), 160)
    stem = [([(60, 600), (30, 420), (110, 240), (60, 60), (120, -90)], 24, 12), ([(70, 330), (-60, 230), (-200, 190), (-330, 210)], 16, 8), ([(100, 150), (240, 60), (330, -60)], 14, 6), ([(62, 60), (-40, -60), (-150, -110)], 12, 5), ([(40, 480), (200, 420), (330, 430)], 14, 6), ([(40, 500), (-120, 470), (-260, 500)], 14, 6)]; T_ = [(bend(at(P), n=16), a, b) for P, a, b in stem]
    for Q, a, b in T_: c.shape(lined(Q, a, b), '#5a7a58', '#2f4a40', 0.2, '#1a2a28', 2.6, 0.6, clip=m); [c.shape(leaf(*Q[j], 18, r.random() * TAU, 0.3, 0.3), '#a8485c', line='#3a1428', wide=1.6, clip=m) for j in range(6, len(Q) - 4, 9)]
    for Q, a, b in T_:
        for j in range(8, len(Q), 5): s = 1 if (j // 5) % 2 else -1; d = np.arctan2(*(Q[min(j + 1, len(Q) - 1)] - Q[j - 1])[::-1]); c.green(*Q[j], 78 + 24 * r.random(), d + s * (0.8 + 0.3 * r.random()), ('#3f8a6c', '#5fa87c', '#2a6a5c')[j % 3], s, 0.40)
    for px, py, R, k, a in ((128, -160, 176, 0, 0.2), (350, -110, 92, 1, 0.9), (-350, 200, 100, 1, 0.3), (350, 430, 96, 0, 1.2), (-286, 500, 104, 0, 0.6), (-176, -120, 66, 1, 0.1), (60, 420, 84, 1, 0.8)): c.rose(CX + px, CY + py, R, *(('#c8234c', '#ff9fae'), ('#f7c9c4', '#ffffff'))[k], '#4a0a24', a)
    for px, py, a in ((236, 180, -0.4), (-130, 330, 2.4), (-60, -40, 3.6), (230, 330, 0.6)): c.shape(put(bend([(0, 0), (30, -24), (66, -14), (84, 0), (66, 14), (30, 24)], True), CX + px, CY + py, 1, a), '#d8456a', '#ffb3c0', a, '#4a0a24', 3, 0.5, clip=m); [c.shape(put(leaf(0, 0, 56, d, 0.2, 0.2), CX + px, CY + py, 1, a), '#3f8a6c', line='#1a2a28', wide=1.8, clip=m) for d in (-0.5, 0.5)]
    c.bird(CX - 178, CY + 98, 218, False, '#7a4a34', '#4a2c2c', '#fbe3cf', INK, sing=True); [c.leafed([lined(bend(at([(-6 + i * 18, -24 - i * 15), (10 + i * 23, -52 - i * 10), (34 + i * 18, -46 - i * 24)])), 4, 2)], m) for i in range(3)]
    for px, py, z, a in ((-330, -250, 1.0, 0.3), (330, 180, 0.8, -0.4)): butterfly(c, CX + px, CY + py, 62 * z, a, m)


def butterfly(c, x, y, k, a, m, col='#4f86c8', to='#dfe8ff'):
    for s in (-1, 1): [c.shape(put(np.asarray(bend(P, True, 8)) * [1, s], x, y, k, a), col if i else mix(col, '#7a3a8a', 0.3), to, 0.4, INK, 2.6, 0.2, clip=m) for i, P in enumerate(([(0, 0.05), (-0.75, 0.30), (-1.0, 0.70), (-0.70, 1.0), (-0.20, 0.72)], [(0.10, 0.05), (0.62, 0.55), (0.80, 1.10), (0.40, 1.22), (-0.10, 0.85), (-0.12, 0.30)]))]; c.pearl([put(oval(0.38, s * 0.88, 0.13, n=16), x, y, k, a)], 4, 10, m)
    c.shape(put(oval(0, 0, 0.42, 0.09, n=20), x, y, k, a), '#2a1a30', clip=m); c.lines([lined(put(bend([(0.40, 0), (0.66, s * 0.16), (0.82, s * 0.34)]), x, y, k, a), 2, 1.4) for s in (-1, 1)], '#2a1a30', clip=m)


def gazelle(c, m, seed=45):
    """She stands by the water and looks for him across it."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#171a4c'), (0.4, '#4a4290'), (0.60, '#c981a4'), (0.68, '#f7c0ae')); hz = CY + 150; stars(c, m, r, 130, 0.5); c.leafed([rim(oval(CX + 190, CY - 300, 128 + i * 24, n=120), 3 - i * 0.5) for i in range(4)], m); c.pearl([oval(CX + 190, CY - 300, 104, n=120)], 7, 62, m, seam=0.22); c.lines([rim(oval(CX + 190, CY - 300, 104, n=120), 3.4)], '#2a2a5e', clip=m); cloud(c, CX - 260, CY - 440, 0.72, m, 1); cloud(c, CX + 400, CY - 170, 0.60, m, -1)
    rocks(c, m, r, [(CX + 380, CY - 20, 210, 180), (CX - 420, CY - 30, 210, 190), (CX + 150, CY + 50, 190, 110)], '#7a5a94', '#e0a3b0'); c.shape(rect(CX - 580, hz, CX + 580, CY + 780), '#7a6ab0', '#232a66', math.pi / 2, '#2a2456', 3, clip=m); sea(c, m, hz, r, '#a99ad6', 22, 0.3, 420); [c.pearl([oval(CX + 190 + r.normal() * (30 + 5 * j), hz + 22 + j * 24, 16 + 9 * r.random(), 3.6, n=20) for _ in range(3)], j, 16, m) for j in range(9)]
    # Far over the water another, no bigger than a leaf.
    c.shape(put(deer_shape(), CX + 392, hz + 6, 0.16, 0, True), '#2a2456', clip=m)
    g = hill(c, m, r, CY + 520, 120, '#2f6a68', '#7fb894', 5.0, 0.8, 90, deep=260); [cypress(c, CX + dx, g(CX + dx) + 40, h, h * 0.150, m, r) for dx, h in ((-430, 520), (-345, 400))]
    # A willow leaning from the left, and the gazelle.
    x0, y0, k = CX - 70, CY + 478, 1.06; P = lambda pts, sm=True: put(bend(pts, sm, 10) if sm else pts, x0, y0, k); body, dk, pale = '#d99a6a', '#8a4f3c', '#fbeadb'
    leg = lambda pts, a, b, col=body: c.shape(lined(put(bend(pts, n=12), x0, y0, k), a, b), col, tone(col, 0.7), 0, INK, 3.6, 0.5, clip=m)
    leg([(-96, -172), (-66, -112), (-104, -74), (-90, -4)], 46, 10, tone(body, 0.78)); leg([(112, -186), (126, -96), (116, -4)], 32, 10, tone(body, 0.78)); hoof = lambda a: c.shape(P([(a - 9, -8), (a + 9, -8), (a + 14, 8), (a - 9, 8)], False), '#2a1a24', line=INK, wide=2, clip=m); hoof(-90); hoof(116)
    c.shape(P(DEER), body, dk, math.pi / 2, INK, 4, 0.5, clip=m); c.shape(P([(-120, -156), (-40, -168), (70, -164), (150, -188), (184, -222), (200, -244), (180, -194), (142, -164), (60, -144), (-60, -152)]), pale, '#e3c0a8', math.pi / 2, clip=m); leg([(-138, -190), (-112, -122), (-152, -82), (-138, -4)], 58, 11); hoof(-138); leg([(156, -200), (218, -146), (196, -72), (184, -58)], 34, 10); c.shape(P([(190, -64), (176, -70), (166, -44), (182, -42)], False), '#2a1a24', line=INK, wide=2, clip=m)
    for i in range(24): u = r.random(); px, py = -130 + 230 * u, -224 + 40 * r.random() + 6 * math.sin(u * 9); c.shape(P(oval(px, py, 7, 5, n=14), False), pale, clip=m)
    c.shape(P([(-158, -196), (-186, -186), (-196, -150), (-180, -156), (-164, -176)]), pale, body, math.pi / 2, INK, 3, clip=m); [c.shape(lined(put(bend([(206 + d, -386), (198 + d, -446), (170 + d, -500), (178 + d, -552)], n=12), x0, y0, k), 14, 3), '#3a2a34', '#7a5a5c', 0, INK, 3, clip=m) for d in (-10, 8)]; c.lines([lined(P([(195 - i * 3.5, -410 - i * 17), (213 - i * 3.5, -414 - i * 17)], False), 2.4) for i in range(6)], '#a98a86', clip=m)
    c.shape(P(leaf(194, -376, 60, math.pi + 0.55, 0.40, 0.2), False), body, pale, 0, INK, 3, clip=m); c.shape(P([(252, -328), (294, -330), (298, -344), (274, -350), (246, -342)]), pale, clip=m); c.shape(P(oval(238, -368, 8.5, n=20), False), '#1a1018', line='#fbeadb', wide=2.4); c.shape(P(oval(240.5, -371, 2.4, n=10), False), '#ffffff'); c.shape(P(oval(296, -343, 6, 5, n=14), False), '#2a1a24'); c.lines([lined(P([(250, -360), (278, -346)], False), 3, 1.4)], '#5a3428', clip=m)
    N = P([(150, -266), (170, -250), (194, -252), (212, -268)], False); c.shape(lined(bend(N), 13), '#c23f5c', line=INK, wide=2.6, clip=m); lantern(c, *(N[2] + [2, 20]), 9, m)
    for i, (dx, dy) in enumerate(((-360, 560), (-250, 600), (210, 540), (320, 560), (120, 600), (-120, 610), (400, 500))): p = (CX + dx, CY + dy); [c.green(p[0], p[1], 66, a, '#5fa87c', s) for a, s in ((-0.4, 1), (-2.7, -1), (-1.6, 1))]; c.lily(p[0], p[1] - 26, 34, -math.pi / 2, *(('#7d7fd0', '#e9e6ff'), ('#f08fa0', '#ffe3ea'))[i % 2]) if i % 2 else c.rose(p[0], p[1] - 24, 30, '#d1476b', '#f8bccb', '#4a1230', i)


DEER = [(-162, -186), (-150, -224), (-60, -240), (40, -230), (108, -244), (148, -278), (172, -332), (190, -374), (222, -394), (264, -370), (300, -348), (296, -330), (254, -324), (228, -318), (216, -284), (208, -246), (188, -204), (152, -164), (60, -142), (-60, -150), (-130, -136)]
def deer_shape(): return np.concatenate([bend(DEER, True, 8)] + [lined(P, 16, 8) for P in ([(-130, -170), (-130, 0)], [(-90, -170), (-84, 0)], [(120, -180), (116, 0)], [(150, -180), (150, 0)])])


def bouquet(c, m, seed=46):
    """Flowers in a painted vase, and the letter that came with them."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#f3ece2'), (0.6, '#dfe6dc'), (1, '#a9c3bd')); q = m * (1 - c.mask([rect(0, CY + 400, W, H_)])); [c.lines([z for px in range(300, 1310, 92) for py in range(360, 1400, 106) for z in flower(px + (py // 106 % 2) * 46, py, 13, 4)], '#a9c0b4', 0.6, q)]
    c.shape(rect(CX - 580, CY + 400, CX + 580, CY + 780), '#7a4a54', '#3a1f34', math.pi / 2, INK, 4, clip=m); c.leafed([rect(CX - 580, CY + 414, CX + 580, CY + 420)] + [star(CX + a, CY + 446, 12, 8, 0.5) for a in range(-520, 540, 52)], m)
    # Stems and leaves first, all from the vase's mouth.
    mouth = (CX, CY + 120); F = [(0, -330, 118, 'r0'), (-196, -260, 104, 'r1'), (202, -250, 106, 'r2'), (-330, -90, 92, 'r0'), (336, -80, 94, 'r1'), (-96, -120, 112, 'r2'), (112, -96, 116, 'r0'), (-232, 60, 86, 'r1'), (238, 66, 88, 'r2'), (0, 30, 98, 'r1'), (-120, -460, 60, 'b'), (118, -470, 62, 'b'), (-292, -330, 54, 'l'), (296, -326, 54, 'l'), (0, -520, 54, 'l'), (-410, 40, 46, 'b'), (412, 46, 46, 'b'), (-206, -424, 44, 'l'), (212, -424, 44, 'l')]
    for a, b, R, k in F: c.shape(lined(bend([mouth, (CX + a * 0.35, CY + 20 + b * 0.4), (CX + a, CY + b)], n=12), 9, 6), '#3f7a5c', line='#17302c', wide=2.4, clip=m)
    for i in range(70): a = r.random() * TAU; R = 170 + 280 * r.random(); p = (CX + math.cos(a) * R * 0.98, CY - 160 + math.sin(a) * R * 1.0); p[1] < CY + 130 and c.green(*p, 110 + 50 * r.random(), a + r.normal() * 0.5, ('#3f8a6c', '#6faa7c', '#2a6a5c', '#8fb878')[i % 4], 1 if i % 2 else -1, 0.38)
    cols = {'r0': ('#c8234c', '#ff9fae', '#4a0a24'), 'r1': ('#f0a08a', '#ffe9da', '#6a2424'), 'r2': ('#f3d9de', '#ffffff', '#7a3a50')}
    for i, (a, b, R, k) in enumerate(F): c.rose(CX + a, CY + b, R, *cols[k], i * 0.7) if k in cols else c.blossom(CX + a, CY + b, R, '#c3b3e6', '#f3ecff', '#3a2a5e', i, 5, '#d1476b') if k == 'b' else c.lily(CX + a, CY + b, R, math.atan2(b + 60, a), '#6f86d6', '#dfe6ff', '#1a2350')
    # The vase, blue on white with silver at its lip.
    half = [(0, 100), (76, 100), (70, 128), (58, 150), (104, 200), (142, 272), (130, 350), (84, 408), (92, 432), (0, 432)]; V = bend(at(half + [(-a, b) for a, b in half[::-1][1:-1]]), True, 10); c.rgb *= (1 - 0.35 * blur(c.mask([V + [26, 18]]), 18) * m)[..., None]; c.shape(V, '#fbf8f4', '#b9c6dc', 0.2, INK, 5, 0.6, clip=m); vm = c.mask([around(V, -9)]) * m; S, G = filigree(vm * (grid(W, H_)[1] > CY + 176), 42, 11, CX, 5, 5); c.lines(both_(S), '#2a4a9a', 1, vm); [c.blossom(px, py, R * 1.7, '#4f74c8', '#dfe8ff', '#14265a', i, 6, '#c8234c') for i, (qx, py, R) in enumerate(G) for px in (qx, W - qx)]; c.leafed([rect(CX - 80, CY + 98, CX + 80, CY + 112, 5), rect(CX - 58, CY + 146, CX + 58, CY + 154), rect(CX - 88, CY + 414, CX + 88, CY + 424)], vm)
    # Her letter, propped against it, and petals fallen.
    e = CX + 214, CY + 440; T = lambda P: put(P, *e, 1, -0.12); E = T(rect(-150, -96, 150, 96, 6)); c.rgb *= (1 - 0.35 * blur(c.mask([E + [10, 16]]), 12) * m)[..., None]; c.shape(E, '#fff9f0', '#ead9c8', math.pi / 2, INK, 4, clip=m); c.lines([lined(T([(-146, 92), (-18, -6)]), 3), lined(T([(146, 92), (18, -6)]), 3)], '#b39a88', clip=m); c.shape(T([(-147, -93), (147, -93), (0, 22)]), '#fffaf2', '#f0e0d0', math.pi / 2, '#a08a7c', 3, clip=m); c.shape(oval(*T([(0, 12), (0, 0)])[0], 27, n=30), '#c22a48', '#7a0f2a', math.pi / 2, '#4a0a1c', 3, 0.8, clip=m); c.rose(*T([(0, 12), (0, 0)])[0], 15, '#b01f3e', '#f07a8a', '#5a0a20')
    for px, py, a in ((-300, 480, 0.3), (-220, 520, 2.0), (-150, 470, 4.0), (30, 540, 1.0), (-60, 510, 5.0)): c.petal(CX + px, CY + py, 36, a, 14, '#d8456a', '#ffb3c0', '#4a0a24')
    butterfly(c, CX - 372, CY + 230, 54, -0.6, m, '#e0705f', '#ffe3cf')


def cat(c, m, seed=47):
    """Somebody's cat, in somebody's hat."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#16305c'), (0.5, '#3f7a9c'), (0.72, '#bfdfe4')); crescent(c, CX + 260, CY - 430, 66, m); cloud(c, CX - 300, CY - 400, 0.75, m, 1); hill(c, m, r, CY + 300, 100, '#8fb8cf', '#eef6fa', 0.8, 1.0, 0); hill(c, m, r, CY + 420, 90, '#a9cbdc', '#ffffff', 3.0, 1.1, 0)
    for dx, h, dy in ((-440, 420, 330), (-360, 320, 350), (430, 440, 330), (352, 320, 350)): cypress(c, CX + dx, CY + dy, h, h * 0.150, m, r); [c.shape(oval(CX + dx + r.normal() * h * 0.05, CY + dy - h * (0.25 + 0.6 * r.random()), 10, 5, n=14), '#f7fbfd', clip=m) for _ in range(16)]
    hill(c, m, r, CY + 720, 210, '#bcd6e4', '#ffffff', 1.6, 0.6, 0); fur, sh, ln = '#f3ece8', '#a99aa8', '#2a2034'
    # A cushion, then the cat: body, tail round the paws, all of its edges fur.
    Q = bend(at([(-330, 470), (-250, 420), (0, 405), (250, 420), (330, 470), (300, 560), (0, 590), (-300, 560)]), True, 12); c.shape(Q, '#c23f5c', '#6a1a3c', math.pi / 2, ln, 5, 0.7, clip=m); S, F = filigree(c.mask([around(Q, -14)]) * (grid(W, H_)[1] > CY + 470), 40, 11, CX, 3, 3); c.leafed(both_(S), m); [c.shape(oval(CX + s * 330, CY + 480, 17, n=20), '#f3d9de', line=ln, wide=3, clip=m) for s in (-1, 1)]
    def furry(P, col, to, n=2, L=26):
        P = np.asarray(P); c.shape(P, col, to, math.pi / 2, None, 3, 0.45, clip=m); d = np.roll(P, -1, 0) - np.roll(P, 1, 0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6); s_ = np.sign(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])); N = np.stack([d[:, 1], -d[:, 0]], 1) * s_
        for i in range(0, len(P), n): p = P[i] - N[i] * 5; e = p + N[i] * L * (0.7 + 0.6 * r.random()) + d[i] * L * 0.7 + [0, L * 0.35]; c.shape([p - d[i] * 7, e, p + d[i] * 7], mix(col, to, clamp((P[i][1] - P[:, 1].min()) / np.ptp(P[:, 1]))), clip=m); c.lines([lined([p + d[i] * 6, e], 1.8, 1.0)], ln, 0.6, m)
    body = bend(at([(-60, 40), (-150, 110), (-200, 250), (-214, 390), (-160, 470), (0, 486), (160, 470), (214, 390), (200, 250), (150, 110), (60, 40)]), True, 12); furry(body, fur, sh, 2, 30); [c.shape(bend(at([(s * 26, 330), (s * 88, 340), (s * 96, 440), (s * 70, 486), (s * 26, 484)]), True, 10), '#fbf6f3', '#cfc0c8', math.pi / 2, ln, 3, 0.4, clip=m) for s in (-1, 1)]; [c.lines([lined(at([(s * (44 + j * 16), 462), (s * (44 + j * 16), 482)]), 3)], ln, clip=m) for s in (-1, 1) for j in (0, 1)]
    c.lines([lined(bend(at([(a, b), (a + 6, b + 24), (a - 4, b + 46)])), 3, 1.4) for a, b in [((r.random() - 0.5) * 250, 170 + 150 * r.random()) for _ in range(34)]], '#a08f9e', 0.7, m); furry(lined(bend(at([(196, 420), (250, 470), (170, 520), (20, 514), (-60, 496)]), n=16), 58, 40), '#e6dad8', '#a08f9e', 3, 22)
    # The head, broad and flat of face; shut eyes, a small sulky mouth.
    hy = -70; [c.shape(at([(s * 88, hy - 60), (s * 184, hy - 176), (s * 176, hy + 6)]), fur, sh, math.pi / 2, ln, 4, 0.3, clip=m) for s in (-1, 1)]; [c.shape(at([(s * 116, hy - 66), (s * 170, hy - 142), (s * 164, hy - 20)]), '#f0a9a8', '#c97a86', math.pi / 2, clip=m) for s in (-1, 1)]
    head = bend(at([(0, hy - 130), (-110, hy - 112), (-176, hy - 20), (-184, hy + 60), (-120, hy + 128), (0, hy + 146), (120, hy + 128), (184, hy + 60), (176, hy - 20), (110, hy - 112)]), True, 12); furry(head, '#fbf6f3', '#cfc0c8', 2, 26)
    for s in (-1, 1): c.shape(lined(bend(at([(s * 38, hy + 14), (s * 70, hy + 34), (s * 106, hy + 10)])), 5, 5, 9), ln); [c.lines([lined(at([(s * (52 + j * 20), hy + 26 - 3 * j), (s * (56 + j * 24), hy + 42 - 5 * j)]), 4, 1.6)], ln) for j in range(3)]; c.shape(oval(CX + s * 104, CY + hy + 66, 26, 18, n=24), '#f3a9a0', alpha=0.55, clip=m); [c.lines([lined(bend(at([(s * 62, hy + 74 + j * 14), (s * 150, hy + 62 + j * 22), (s * 226, hy + 70 + j * 32)])), 2.6, 1)], ln, 0.85, m) for j in range(3)]; c.shape(bend(at([(0, hy + 64), (s * 30, hy + 62), (s * 44, hy + 84), (s * 22, hy + 100), (0, hy + 92)]), True, 8), '#ffffff', '#e6d6d8', math.pi / 2, ln, 2.6, clip=m)
    c.shape(bend(at([(-15, hy + 46), (15, hy + 46), (0, hy + 64)]), True, 5), '#e8707c', '#b8435c', math.pi / 2, ln, 3); c.shape(bend(at([(-9, hy + 94), (0, hy + 90), (9, hy + 94), (0, hy + 104)]), True, 5), '#b8435c', line=ln, wide=2)
    # The hat: knitted in rows, rolled edge, pompom.
    top = hy - 86; D = bend(at([(-128, top), (-122, top - 90), (-84, top - 178), (0, top - 214), (84, top - 178), (122, top - 90), (128, top)]), n=12); c.shape(D, '#e5604f', '#8a2438', 0.5, ln, 5, 0.5, clip=m); hm = c.mask([D]) * m
    for j in range(13):
        v = j / 13; w = 128 * math.cos(v * math.pi / 2 * 0.96) ** 0.6; n = 15
        for i in range(n): t = ((i + 0.5) / n - 0.5) * math.pi; px, py = CX + math.sin(t) * w, CY + top - 8 - v * 200 + 14 * math.cos(t); ww = math.pi / n * w * max(0.25, math.cos(t)); col = '#fff3e6' if j in (4, 7) or (j in (5, 6) and (i + j) % 2) else '#1f7f86' if j in (5, 6) else '#e5604f'; [c.shape(leaf(px + s * ww * 0.02, py + 7, 19, -math.pi / 2 + s * 0.55, 0.46, 0.1, s), tone(col, clamp(0.72 + 0.36 * math.cos(t + 0.5), 0.5, 1.1)), line='#5a1428' if j not in (4, 7) else '#9a7a78', wide=1.2, clip=hm) for s in (-1, 1)]
    for i in range(13): t = ((i + 0.5) / 13 - 0.5) * math.pi * 0.98; px = CX + math.sin(t) * 146; w = 15 * max(0.4, math.cos(t)); py = CY + top + 10 * math.cos(t); c.shape(rect(px - w, py - 34, px + w, py + 26, w * 0.9), tone('#fff3e6', clamp(0.70 + 0.36 * math.cos(t + 0.5), 0.5, 1.1)), '#d9bfb6', 0, ln, 3, 0.5, clip=m)
    for k in range(420): a = r.random() * TAU; q = math.sqrt(r.random()) * 46; p = np.array([CX + math.cos(a) * q, CY + top - 246 + math.sin(a) * q]); c.shape(lined([p, p + np.array([math.cos(a), math.sin(a)]) * (12 + 12 * r.random()) + r.normal(size=2) * 6], 4.5, 2), ('#fff3e6', '#f3c9c0', '#e5604f', '#d9bfb6')[k % 4], clip=m)
    # A scarf, and snow falling on all of it.
    c.shape(bend(at([(-150, 58), (0, 96), (150, 58), (164, 100), (0, 146), (-164, 100)]), True, 10), '#1f7f86', '#0f4a5c', math.pi / 2, ln, 4, 0.5, clip=m); c.shape(bend(at([(70, 110), (128, 98), (150, 220), (134, 262), (78, 262), (84, 200)]), True, 8), '#1f7f86', '#0f4a5c', math.pi / 2, ln, 4, 0.5, clip=m); c.leafed([lined(at([(80 + i * 14, 262), (78 + i * 15, 292)]), 5, 3) for i in range(5)] + [star(CX + a, CY + 118 - abs(a) * 0.20, 13, 4, 0.4) for a in range(-120, 130, 48)], m)
    c.pearl([oval(CX + (r.random() - 0.5) * 1000, CY - 620 + r.random() * 1100, 4 + 6 * r.random(), n=14) for _ in range(80)], 5, 9, m); c.shape(bend(at([(-230, 560), (-110, 540), (40, 566), (180, 545), (300, 566), (300, 700), (-300, 700)]), True, 8), '#ffffff', '#cfe0ea', math.pi / 2, '#7f9fb8', 2.6, clip=m)


def dhow(c, m, seed=48):
    """A sail in the rain, fish coming up to look."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#24465e'), (0.4, '#5a8a9c'), (0.60, '#cfdcd6')); hz = CY + 170; x, y = grid(W, H_)
    rocks(c, m, r, [(CX - 380, CY + 10, 220, 160), (CX - 160, CY + 60, 200, 110), (CX + 380, CY + 20, 230, 150)], '#4f7a8c', '#a9c6c6'); c.shape(rect(CX - 580, hz, CX + 580, CY + 780), '#3f8490', '#123a50', math.pi / 2, '#143448', 3, clip=m)
    # Seas in scales, each row lower and larger.
    for j in range(9):
        s = 62 + j * 13; yy = hz + 24 + j * (24 + j * 4.6)
        for i in range(int(1160 / s) + 2): px = CX - 580 + i * s + (j % 2) * s / 2; O = oval(px, yy + s * 0.42, s * 0.52, n=40); c.shape(O, mix('#4f9aa3', '#1a4a62', j / 9), mix('#2a6a7c', '#0f3046', j / 9), math.pi / 2, '#dff0ec', 2.6, clip=m * (y > hz)); [c.lines([rim(oval(px, yy + s * 0.42, s * k, n=40), 1.8)], '#8fc6c6', 0.7, m * (y > hz) * (y < yy + s * 0.42)) for k in (0.38, 0.24)]
    bx, by = CX + 10, CY + 330; T = lambda P, sm=True, cl=True: put(bend(P, cl, 12) if sm else P, bx, by, 1, 0.05); c.shape(T([(-14, -650), (4, -650), (12, -40), (-14, -40)], False), '#6a4438', '#3a2228', 0, INK, 4, clip=m)
    S1 = [(-10, -640), (110, -520), (230, -330), (270, -150), (120, -120), (-6, -130)]; S2 = [(-26, -560), (-120, -420), (-210, -260), (-250, -120), (-130, -100), (-26, -112)]
    for S_, a, b in ((S1, '#e0604e', '#8a2438'), (S2, '#f7efe6', '#cbb9b6')): P = T(S_); c.shape(P, a, b, 0.5, INK, 5, 0.4, clip=m); q = c.mask([around(P, -13)]) * m; Z, F = filigree(q, 58, 11, None, 3.4, 5); (c.leafed if a == '#e0604e' else lambda s, k: c.lines(s, '#b06a70', 0.8, k))(Z, q); [c.blossom(px, py, R * 1.35, *(('#ffffff', '#ffffff') if a == '#e0604e' else ('#e0604e', '#ffd3c4')), '#5a1428', i, 6, '#1f7f86') for i, (px, py, R) in enumerate(F)]; c.leafed([rim(around(P, -8), 3.4)], m)
    c.shape(T([(-330, -84), (-240, -30), (0, -14), (240, -34), (340, -110), (280, 60), (-250, 66)]), '#8a4a3c', '#3a1a24', math.pi / 2, INK, 5, 0.6, clip=m); c.leafed([lined(T([(-300, -44), (-160, 4), (0, 12), (180, 0), (314, -62)], cl=False), 6)] + [star(*T([(a, 36), (0, 0)], False)[0], 11, 8, 0.5) for a in range(-200, 220, 50)], m); c.shape(T([(-12, -650), (84, -676), (-8, -706)], False), '#1f7f86', line=INK, wide=3, clip=m)
    for i in range(9): px = -290 + i * 74; py = 78 + 8 * math.sin(i * 2); c.shape(oval(*T([(px, py), (0, 0)], False)[0], 34, 17, n=24), '#f3faf8', '#a9cdd0', math.pi / 2, '#143448', 2.4, clip=m)
    for px, py, d, z, k in ((-226, 440, 0.5, 25, 0), (-60, 556, 0.2, 22, 1), (214, 446, 2.7, 26, 2), (176, 540, 3.0, 22, 0), (-300, 330, 0.3, 19, 1)): cs = (('#e8674e', '#ffe1d3', '#f7a48f'), ('#f4e3dc', '#ffffff', '#e8a79a'), ('#d8a0c8', '#ffe6f6', '#c97ab0'))[k]; qx, qy = CX + px, CY + py; c.fish([(qx, qy), (qx - 48 * math.cos(d), qy + 40 * math.sin(d) + 6), (qx - 100 * math.cos(d), qy + 90 * math.sin(d))], z, *cs[:2], INK, cs[2])
    # The rain, slanting, silver and pearl; the clouds that brought it.
    for i in range(210): px, py = CX + (r.random() - 0.5) * 1100, CY - 420 + r.random() * 1000; l = 34 + 40 * r.random(); P = [lined([(px, py), (px - l * 0.28, py + l)], 1.4, 3.6)]; c.leafed(P, m) if i % 2 else c.lines(P, '#eaf5f4', 0.85, m)
    c.pearl([oval(CX + (r.random() - 0.5) * 1000, CY - 330 + r.random() * 880, 4.4, 7.5, n=16) for _ in range(60)], 7, 9, m); [cloud(c, CX + a, CY + b, k, m, f) for a, b, k, f in ((-330, -440, 1.05, 1), (300, -470, 1.10, -1), (-20, -540, 1.0, 1), (430, -300, 0.72, -1), (-440, -290, 0.70, 1))]


def one_lamp(c, m, seed=49):
    """One lamp, and the dark it is enough for."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#0a1430'), (0.5, '#1c2f66'), (1, '#2a1c4c')); x, y = grid(W, H_); fy = CY + 20; q = np.hypot(x - CX, y - fy); light(c.rgb, '#ff9f7a', 0.85 * np.exp(-q / 250) * m); light(c.rgb, '#ffe3c9', 0.55 * np.exp(-q / 110) * m)
    for i in range(32): a = i / 32 * TAU; c.leafed([lined([(CX + math.cos(a) * 300, fy + math.sin(a) * 300), (CX + math.cos(a) * (640 if i % 2 else 460), fy + math.sin(a) * (640 if i % 2 else 460))], 7, 1.4)], m)
    stars(c, m, r, 90, 1.0, 9); S, F = filigree(m * (q > 360), 60, 11, CX, 3.2, 9); c.lines(both_(S), '#6a7fc0', 0.55, m)
    # A glass lamp on three chains: flared neck, round belly, foot; the flame seen through it.
    c.leafed([rim(oval(CX + s * (150 - i * 7.6) * 1.0, CY - 210 - i * 26, 8, 13, n=20), 3.4) for s in (-1, 1) for i in range(17)] + [rim(oval(CX, CY - 232 - i * 26, 8, 13, n=20), 3.4) for i in range(16)] + [star(CX, CY - 660, 30, 8, 0.6)], m)
    half = [(0, -200), (168, -200), (150, -150), (112, -84), (128, -40), (196, 40), (214, 130), (168, 220), (84, 274), (66, 300), (104, 352), (0, 360)]; V = bend(at(half + [(-a, b) for a, b in half[::-1][1:-1]]), True, 12); c.shape(V, '#f7b79c', '#c25a6c', math.pi / 2, INK, 6, 0.4, 0, 0.92, clip=m); vm = c.mask([around(V, -8)]) * m; light(c.rgb, '#fff3de', 0.95 * np.exp(-((x - CX) ** 2 / 78 ** 2 + (y - CY - 70) ** 2 / 130 ** 2)) * vm)
    F_ = [([(0, -90), (46, 0), (62, 80), (36, 140), (0, 156), (-36, 140), (-62, 80), (-40, 10)], '#ff7a4f', '#d83a4a'), ([(4, -36), (32, 40), (40, 92), (20, 136), (0, 144), (-20, 136), (-38, 90), (-20, 30)], '#ffd0a0', '#ff8f60'), ([(0, 34), (17, 84), (14, 120), (0, 134), (-14, 120), (-18, 84)], '#ffffff', '#ffe6c9')]; [c.shape(bend(at(P), True, 10), a, b, math.pi / 2, clip=m) for P, a, b in F_]
    Z, G = filigree(vm * (1 - c.mask([oval(CX, CY + 60, 92, 150)])), 40, 11, CX, 3.6, 7); c.lines(both_(Z), '#4a1a4c', 0.95, vm); [c.blossom(px, py, R * 1.6, '#4f74c8', '#dfe8ff', '#2a1440', i, 6, '#ffffff') for i, (qx, py, R) in enumerate(G) for px in (qx, W - qx)]; c.leafed([lined(bend(at([(-168, -196), (0, -184), (168, -196)])), 9), lined(bend(at([(-112, -84), (0, -70), (112, -84)])), 8), lined(bend(at([(-84, 276), (0, 288), (84, 276)])), 8), lined(bend(at([(-102, 350), (0, 362), (102, 350)])), 10)] + [oval(CX + s * 150, CY - 176, 11, n=20) for s in (-1, 0, 1)], m)
    c.lines([rim(around(V, -5), 3)], '#ffe6d6', 0.6, m)
    for px, py, z, a in ((-330, 40, 1.0, 0.2), (318, -130, 0.86, 2.7), (290, 250, 0.74, 3.6), (-280, 300, 0.7, -0.9), (-250, -240, 0.6, 0.9)): butterfly(c, CX + px, CY + py, 66 * z, a, m, '#c9b3ee', '#ffffff')
    for i, a in enumerate(np.linspace(0.5, 2.64, 9)): p = (CX + math.cos(a) * 400, CY + 110 + math.sin(a) * 440); [c.green(p[0], p[1], 70, a + d, '#3f8a86', s) for d, s in ((0.9, 1), (-0.9, -1), (2.5, 1), (-2.5, -1))]; c.rose(*p, 44, '#d1567a', '#ffd3dc', '#3a1030', a) if i % 2 == 0 else c.blossom(*p, 34, '#dfe6ff', '#ffffff', '#1a2350', i, 5, '#d1567a')


def peacock(c, m, seed=50):
    """A peacock with ten eyes in his tail."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#f7e3d6'), (0.5, '#f3c3b0'), (1, '#c97a80')); [c.lines([rim(oval(CX, CY + 120, 160 + i * 66, n=160), 2)], '#d08a80', 0.4, m) for i in range(8)]; ox, oy = CX, CY + 210; g = hill(c, m, r, CY + 620, 150, '#1f5f64', '#5fa890', 1.2, 0.8, 70, deep=180)
    # Small feathers first, then the ten.
    for ring, (n, L, w) in enumerate(((27, 560, 0.13), (22, 430, 0.15))):
        for i in range(n): a = math.pi + (i + 0.5 * ring) / (n - 1) * math.pi if n > 1 else 0; c.shape(leaf(ox, oy, L * (0.96 + 0.04 * math.sin(i * 2)), a, w, 0.02), ('#2a8a86', '#1f6a7c')[i % 2], '#7fc8a4', a, '#0c2f3a', 3, 0.3, clip=m); c.lines([lined([(ox, oy), (ox + math.cos(a) * L * 0.92, oy + math.sin(a) * L * 0.92)], 3, 1.6)], '#cfeada', 0.7, m)
    for i in range(10):
        a = math.pi + (i + 0.5) / 10 * math.pi; L = 590 - 26 * abs(i - 4.5) ** 0.9; d = np.array([math.cos(a), math.sin(a)]); n_ = np.array([-d[1], d[0]]); e = np.array([ox, oy]) + d * L * 0.86; c.shape(lined([(ox, oy), e], 9, 6), '#eef8f0', line='#0c2f3a', wide=2.4, clip=m)
        for k in range(20): t = 0.34 + 0.44 * k / 20; p = np.array([ox, oy]) + d * L * t; [c.shape(lined(bend([p, p + n_ * s * 26 + d * 22, p + n_ * s * 40 + d * 50]), 3.4, 1.4), ('#3f9a86', '#8fd0a8')[k % 2], clip=m) for s in (-1, 1)]
        for R, f, col, to in ((84, 1.22, '#8fd0a8', '#2a8a86'), (66, 1.18, '#e08a6c', '#a84a4c'), (49, 1.12, '#58b7d8', '#1f6a9c'), (31, 1.05, '#24307c', '#141a4c')): c.shape(put(bend([(R * f, 0), (R * 0.5, R * 0.8), (-R * 0.5, R * 0.78), (-R * f, 0), (-R * 0.5, -R * 0.78), (R * 0.5, -R * 0.8)], True, 10), *e, 1, a), col, to, a, '#0c2f3a', 3, 0.2, clip=m)
        c.pearl([put(oval(8, 0, 17, 14, n=24), *e, 1, a)], i, 14, m); c.leafed([rim(put(oval(0, 0, 57, 50, n=50), *e, 1, a), 3)], m)
    # Himself: breast, long neck, a turned head and its crown.
    for s in (-1, 1): c.shape(lined(at([(s * 34, 440), (s * 40, 560)]), 12, 9), '#8a7a80', line=INK, wide=3, clip=m); [c.shape(lined(at([(s * 40, 556), (s * 40 + d, 580)]), 8, 4), '#8a7a80', line=INK, wide=2, clip=m) for d in (-26, 0, 26)]
    [c.shape(put(bend([(0, 0), (60, 60), (70, 170), (30, 250), (-20, 190), (-26, 80)], True, 10), CX + s * 84, CY + 190, 1, 0, s < 0), '#e6b39a', '#8a4a4c', math.pi / 2, INK, 4, 0.5, clip=m) for s in (-1, 1)]; [c.lines([lined(bend([(CX + s * (72 + i * 12), CY + 236 + i * 14), (CX + s * (104 + i * 8), CY + 300 + i * 20), (CX + s * (96 + i * 6), CY + 370 + i * 8)]), 3)], INK, 0.7, m) for s in (-1, 1) for i in range(4)]
    B = bend(at([(-30, -150), (-44, -60), (-62, 60), (-116, 190), (-128, 320), (-70, 430), (0, 456), (70, 430), (128, 320), (116, 190), (70, 60), (44, -50), (40, -130), (54, -190), (30, -236), (-20, -238), (-52, -206)]), True, 12); c.shape(B, '#2f6fd0', '#143a7c', math.pi / 2, INK, 5, 0.7, clip=m); bm = c.mask([around(B, -6)]) * m
    for j in range(24):
        for i in range(12): px, py = CX - 140 + i * 25 + (j % 2) * 12.5, CY - 60 + j * 21; c.shape(oval(px, py, 12.5, n=20), mix('#4f9ae0', '#1f8a8c', j / 24), mix('#1f4f9c', '#0f4a5c', j / 24), math.pi / 2, '#0f2350', 1.8, clip=bm)
    c.shape(at([(-48, -204), (-104, -184), (-46, -178)]), '#e6d9d3', '#a08f8c', math.pi / 2, INK, 3, clip=m); c.shape(bend(at([(-44, -214), (-20, -226), (10, -214), (-6, -192), (-34, -190)]), True, 6), '#ffffff', line=INK, wide=2.6, clip=m); c.shape(oval(CX - 20, CY - 208, 8.5, n=18), INK); c.shape(oval(CX - 22.5, CY - 211, 2.8, n=10), '#ffffff')
    for i in range(5): a = -math.pi / 2 + (i - 2) * 0.24 + 0.1; e = (CX + 6 + math.cos(a) * 104, CY - 232 + math.sin(a) * 104); c.shape(lined([(CX + 6, CY - 232), e], 4, 3), '#dfe8ff', line=INK, wide=1.8, clip=m); c.shape(oval(*e, 13, n=20), '#58b7d8', '#1f4f9c', math.pi / 2, INK, 2.6, 0.5, clip=m)
    for i, (dx, dy) in enumerate(((-300, 560), (-210, 610), (230, 600), (330, 550), (-400, 500), (420, 500))): [c.green(CX + dx, CY + dy, 62, a, '#6fb08a', s) for a, s in ((-0.4, 1), (-2.7, -1))]; c.rose(CX + dx, CY + dy - 20, 38, *(('#c8234c', '#ff9fae'), ('#f7d3c9', '#ffffff'))[i % 2], '#4a0a24', i)


def parliament(c, m, seed=51):
    """Twenty-two birds come to one tree."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#2a5f86'), (0.45, '#8fbcc0'), (0.72, '#f7d3b9'), (1, '#e8a08a')); c.leafed([rim(oval(CX, CY - 80, 330 + i * 44, n=200), 3.4 - i * 0.5) for i in range(5)], m); c.shape(oval(CX, CY - 80, 300, n=160), '#fbe6d3', '#f0a98f', math.pi / 2, '#b8605a', 3, clip=m); cloud(c, CX - 370, CY - 400, 0.62, m, 1); cloud(c, CX + 370, CY - 420, 0.62, m, -1); hill(c, m, r, CY + 480, 110, '#a87a8a', '#f0c0ae', 2.0, 1.1, 0); g = hill(c, m, r, CY + 660, 190, '#2f6a6c', '#7fb894', 4.6, 0.7, 90, deep=170)
    T_ = [([(0, 600), (-20, 440), (16, 300), (-10, 160), (6, 0), (-6, -180), (4, -330)], 74, 12)]
    for s in (-1, 1): T_ += [([(0, 380), (s * 120, 300), (s * 250, 290), (s * 380, 240)], 32, 8), ([(4, 220), (s * 110, 130), (s * 250, 110), (s * 400, 50)], 28, 7), ([(0, 60), (s * 110, -30), (s * 230, -60), (s * 370, -140)], 24, 6), ([(0, -100), (s * 90, -190), (s * 190, -230), (s * 290, -320)], 20, 5), ([(0, -240), (s * 60, -330), (s * 120, -420)], 14, 4)]
    T_ = [(bend(at(P), n=16), a, b) for P, a, b in T_]
    for Q, a, b in T_: c.shape(lined(Q, a, b), '#8a5f58', '#4a2c34', 0.2, '#2a1420', 3, 0.7, clip=m)
    [c.shape(lined(bend(at([(s * 10, 540), (s * 90, 606), (s * 190, 624)])), 38, 5), '#7a5250', '#4a2c34', 0.2, '#2a1420', 3, 0.6, clip=m) for s in (-1, 1)]
    for Q, a, b in T_[1:]:
        for j in range(5, len(Q), 3):
            for s in (-1, 1): r.random() < 0.72 and c.green(Q[j][0] + r.normal() * 5, Q[j][1] + r.normal() * 5, 46 + 20 * r.random(), r.random() * TAU, ('#2f7a68', '#5fa87c', '#8fc090', '#1f5a5c')[int(r.integers(4))], s, 0.40)
            r.random() < 0.34 and c.blossom(Q[j][0] + r.normal() * 22, Q[j][1] + r.normal() * 22, 15 + 7 * r.random(), '#fbe3ea', '#ffffff', '#8a3350', j, 5, '#d8567a')
    pal = (('#d8675c', '#7a2f48', '#fdeadf'), ('#4f9ab0', '#1f4f7a', '#fbe6d6'), ('#e8a08a', '#8a4a58', '#fff3e6'), ('#5f7fc0', '#2a3a7a', '#f3e6f0'), ('#7fb08a', '#2f6a5c', '#fdf3df')); n = 0
    for i, (Q, a, b) in enumerate(T_[1:]):
        for u in ((0.40, 0.88), (0.44, 0.90), (0.42, 0.90), (0.42, 0.90), (0.55,))[i % 5]: p = Q[int(u * (len(Q) - 1))]; k = 92 if i % 5 < 4 else 84; fl = p[0] < CX; c.bird(p[0], p[1] - 0.45 * k - 4, k, not fl if (i + n) % 3 else fl, *pal[n % 5], INK, sing=n % 4 == 1); n += 1
    for px, py, k, f, a in ((0, -430, 116, False, 0.0), (210, 548, 100, True, 0.0), (330, 452, 92, True, 0.0), (0, 470, 0, False, 0)):
        if k: c.bird(CX + px, CY + py, k, f, *pal[n % 5], INK, a); n += 1
    c.bird(CX - 190, CY + 520, 104, False, *pal[n % 5], INK); n += 1
    if n != 22: raise SystemExit(f'{n} birds in the tree of twenty-two')


def crane(c, x, y, k, flip, m, lift=0.0):
    """Dancing: wings up, neck thrown back, one foot off the ground."""
    P = lambda pts, cl=True: put(bend(pts, cl, 10), x, y, k * 100, lift, flip); L_ = lambda pts, a, b, col: c.shape(lined(P(pts, False), a * k, b * k), col, line=INK, wide=2, clip=m)
    for i in range(9): t = -2.05 + i * 0.155; c.shape(put(leaf(-0.02 - i * 0.05, -0.12, 1.46 - 0.05 * abs(i - 3) ** 1.3, t, 0.12, 0.10), x, y, k * 100, lift, flip), '#dfe8f3' if i < 7 else '#4a5578', '#8fa8cc', t, INK, 2.2, 0.3, clip=m)
    L_([(0.02, 0.36), (0.10, 0.86), (0.02, 1.36)], 5, 4.4, '#4a4458'); L_([(-0.14, 0.36), (0.18, 0.66), (0.02, 0.98)], 5, 4, '#4a4458'); [L_([(0.02, 1.35), (0.02 + d, 1.41)], 4, 2, '#4a4458') for d in (0.17, -0.12)]
    c.shape(P([(-0.74, 0.44), (-0.46, 0.10), (-0.10, -0.12), (0.28, -0.14), (0.40, 0.06), (0.24, 0.32), (-0.10, 0.42), (-0.42, 0.42)]), '#fbfdff', '#b3c6de', math.pi / 2, INK, 2.6, 0.5, clip=m); [c.shape(P([(-0.40 - j * 0.05, 0.14 + j * 0.07), (-0.80, 0.26 + j * 0.10), (-1.02 + j * 0.06, 0.62 + j * 0.05), (-0.74, 0.44 + j * 0.05)]), '#2f3a60', '#171c38', 0, INK, 2, clip=m) for j in range(3)]
    c.shape(P([(0.14, -0.06), (0.30, -0.30), (0.16, -0.62), (0.20, -0.94), (0.34, -1.12), (0.48, -1.12), (0.51, -1.02), (0.40, -0.98), (0.33, -0.86), (0.32, -0.62), (0.48, -0.28), (0.42, 0.06)]), '#fbfdff', '#c3d3e6', 0, INK, 2.6, 0.4, clip=m); c.shape(P([(0.20, -0.90), (0.30, -0.88), (0.28, -0.56), (0.36, -0.36), (0.26, -0.40), (0.18, -0.62)]), '#2f3a60', clip=m); c.shape(P([(0.34, -1.12), (0.42, -1.16), (0.49, -1.10), (0.42, -1.07)]), '#d9364a', line=INK, wide=1.8, clip=m); c.shape(P([(0.49, -1.10), (0.68, -1.24), (0.90, -1.36), (0.70, -1.18), (0.51, -1.05)]), '#6a7088', line=INK, wide=2, clip=m); c.shape(put(oval(0.42, -1.055, 0.021, n=12), x, y, k * 100, lift, flip), INK)
    for i in range(7): t = -1.86 + i * 0.20; c.shape(put(leaf(0.14 - i * 0.07, -0.02, 1.02 - 0.05 * abs(i - 3), t, 0.17, 0.12), x, y, k * 100, lift, flip), '#ffffff', '#a9bedb', t, INK, 2.2, 0.35, clip=m)


def cranes(c, m, seed=52):
    """Two cranes on the ice, in threes."""
    r = np.random.default_rng(seed); sky(c, m, (0, '#0f2050'), (0.42, '#3a63a5'), (0.62, '#a9c6ea')); stars(c, m, r, 90, 0.5); hz = CY + 170; c.leafed([rim(oval(CX, CY - 210, 190 + i * 30, n=160), 3.4 - i * 0.5) for i in range(5)], m); c.pearl([oval(CX, CY - 210, 164, n=140)], 6, 84, m, seam=0.2); c.lines([rim(oval(CX, CY - 210, 164, n=140), 4)], '#24407c', clip=m); cloud(c, CX - 330, CY - 440, 0.80, m, 1); cloud(c, CX + 340, CY - 430, 0.76, m, -1)
    rocks(c, m, r, [(CX - 390, CY - 20, 230, 190), (CX + 400, CY - 10, 230, 180), (CX, CY + 60, 260, 110)], '#5a7fb8', '#cfe0f4', '#ffffff'); c.shape(rect(CX - 580, hz, CX + 580, CY + 780), '#eaf3fb', '#7fa6d6', math.pi / 2, '#3f629c', 3, clip=m)
    t = np.linspace(0, TAU, 800); [(c.leafed if j % 2 == 0 else lambda s, k: c.lines(s, '#5f86c0', 0.9, k))([lined(np.stack([CX + np.cos(t) * o, CY + 420 + np.sin(t) * o * 0.34], 1), 4)], m) for j in range(7) for o in [(230 + 170 * np.cos(3 * t + 0.5 + j * 0.08)) * (1 - 0.06 * j)]]
    for s in (-1, 1):
        for Q, a, b in [(bend(at([(s * p, q) for p, q in P]), n=14), a, b) for P, a, b in (([(520, 420), (430, 260), (400, 60), (330, -120), (250, -250)], 40, 8), ([(410, 130), (310, 60), (230, 60)], 14, 4), ([(370, -30), (420, -160), (400, -270)], 16, 4), ([(290, -190), (200, -240), (130, -300)], 10, 3), ([(424, 240), (470, 100), (480, 0)], 14, 4))]:
            c.shape(lined(Q, a, b), '#5b4a5c', '#2f2440', 0.2, INK, 2.6, 0.5, clip=m); c.lines([lined(Q - [0, a * 0.26], a * 0.34, b * 0.5)], '#ffffff', clip=m); [c.blossom(Q[j][0] + r.normal() * 14, Q[j][1] + r.normal() * 14, 13 + 9 * r.random(), '#f7d3dc', '#ffffff', '#7a2a50', j, 5, '#d1476b') for j in range(8, len(Q), 5) if r.random() < 0.8]
    crane(c, CX - 176, CY + 280, 2.0, False, m, -0.06); crane(c, CX + 176, CY + 280, 2.0, True, m, 0.06)
    hill(c, m, r, CY + 700, 140, '#a9c6ea', '#ffffff', 0.2, 0.5, 0); c.pearl([oval(CX + (r.random() - 0.5) * 1000, CY - 620 + r.random() * 1200, 4 + 6 * r.random(), n=14) for _ in range(90)], 8, 9, m); [c.leafed([lined([(px, py), (px + math.cos(a) * R, py + math.sin(a) * R)], 2.6) for a in np.arange(6) * TAU / 6], m) for px, py, R in [(CX + (r.random() - 0.5) * 940, CY - 560 + r.random() * 900, 12 + 14 * r.random()) for _ in range(26)]]


# The picture, the border, the medallion's outline, then the colours and words of the book.
def oval_(n, deep, rx=RX, ry=RY, tip=0.0): return lambda: lobed(CX, CY, rx, ry, n, deep, tip)


ROSE, PINK, BLUE, IVORY, PLUM = ('#d1476b', '#f8bccb'), ('#f0a08a', '#ffe3d6'), ('#5f86d8', '#d9e6ff'), ('#efe3e8', '#ffffff'), ('#8d7fc4', '#e6e0ff')
BOOKS = {
    'experience': (heavens, 'stars', lambda: lobed(CX, CY, 500, 650, 10, 0.06, 0.0), dict(ground='#2a1f5c', deep='#150f38', corner='#a8456c', band='#1c2f66', flowers=[PINK, IVORY, PLUM], leaf='#4f8a9a', title='Experience', back=['Experience'], hb=['#e6dcf3', '#7a2f5c'], ribbon='#f0a08a')),
    'witcher': (barbat, 'vine', lambda: lobed(CX, CY, 500, 650, 14, 0.05, 0.06), dict(ground='#174a42', deep='#0b2a2a', corner='#6a2230', band='#0f2f38', flowers=[ROSE, IVORY, PINK], leaf='#5fa87c', title='Toss a Coin to Your Witcher', back=['Toss a Coin', 'to Your', 'Witcher'], hb=['#dfeee4', '#6a2230'], ribbon='#d1476b')),
    'north-shore-lights': (lamps, 'stars', lambda: lobed(CX, CY, 500, 645, 20, 0.04, 0.0), dict(ground='#0f3a5c', deep='#071f38', corner='#1f7a78', band='#0a1f3c', flowers=[('#5fc9b8', '#dff7ee'), IVORY, PLUM], leaf='#3f9a8c', title='North Shore Lights', back=['North Shore', 'Lights'], hb=['#d3f0ea', '#0f3a5c'], ribbon='#5fc9b8')),
    'careless': (nightingale, 'roses', oval_(8, 0.08), dict(ground='#7a1f3c', deep='#4a0f26', corner='#2f4a6c', band='#3a1430', flowers=[('#d8365c', '#ffb3c0'), IVORY, ('#f3a9b0', '#fff0f0')], leaf='#4f9a72', title='Careless Whisper', back=['Careless', 'Whisper'], hb=['#f3d3da', '#2f4a6c'], ribbon='#f3a9b0')),
    'wheresmylove': (gazelle, 'vine', oval_(12, 0.06), dict(ground='#3a2f6c', deep='#1f1a44', corner='#8a3a5c', band='#1f4a5c', flowers=[('#e08aa0', '#ffe3ea'), BLUE, IVORY], leaf='#5fa88c', title='Where\u2019s My Love', back=['Where\u2019s', 'My Love'], hb=['#e0d6f3', '#8a3a5c'], ribbon='#e08aa0')),
    'fur-elise': (bouquet, 'roses', lambda: arch(CX, 1650, 500, 1345), dict(ground='#a9c9c0', deep='#7faea6', corner='#2a4a8c', band='#c9566a', stem='#2f6f6c', flowers=[ROSE, ('#ffffff', '#ffffff'), BLUE], leaf='#3f8a6c', title='F\u00fcr Elise', back=['F\u00fcr Elise'], hb=['#2a4a8c', '#f3ece2'], ribbon='#c9566a')),
    'beanie': (cat, 'stars', oval_(16, 0.05), dict(ground='#1f5a78', deep='#0f3448', corner='#b83f4c', band='#16304f', flowers=[('#e5604f', '#ffd9cc'), IVORY, BLUE], leaf='#5fa8a0', title='Beanie', back=['Beanie'], hb=['#fff3e6', '#b83f4c'], ribbon='#e5604f')),
    'rain-on-the-bay': (dhow, 'scales', oval_(28, 0.035, 500, 650), dict(ground='#2a5c6c', deep='#143644', corner='#a8433c', band='#143448', flowers=[('#e0705f', '#ffd9cc'), ('#5f9aa8', '#dff0ee'), IVORY], leaf='#4f9a94', title='Rain on the Bay', back=['Rain on', 'the Bay'], hb=['#e6f0ee', '#a8433c'], ribbon='#e0705f')),
    'idea10': (peacock, 'vine', oval_(10, 0.08), dict(ground='#17566c', deep='#0b303f', corner='#b8505a', band='#24307c', flowers=[('#f0a08a', '#ffe3d6'), ('#58b7d8', '#dcf6ff'), IVORY], leaf='#5fb08a', title='Idea 10', back=['Idea 10'], hb=['#dff0ea', '#b8505a'], ribbon='#f0a08a')),
    'idea22': (parliament, 'vine', oval_(22, 0.045), dict(ground='#b8605a', deep='#8a3a44', corner='#1f5a6c', band='#17404f', flowers=[('#f7d3b9', '#ffffff'), ('#4f9ab0', '#dff3f7'), IVORY], leaf='#2f7a68', title='Idea 22', back=['Idea 22'], hb=['#fdeadf', '#1f5a6c'], ribbon='#4f9ab0')),
    'idea1': (one_lamp, 'stars', lambda: arch(CX, 1650, 500, 1345), dict(ground='#1c2450', deep='#0c1230', corner='#7a2a5c', band='#2a1c4c', flowers=[('#e08a7a', '#ffe3d3'), PLUM, IVORY], leaf='#4f8a9a', title='Idea 1', back=['Idea 1'], hb=['#f3d9cf', '#7a2a5c'], ribbon='#e08a7a')),
    'winter-waltz': (cranes, 'roses', oval_(12, 0.065), dict(ground='#24457c', deep='#122650', corner='#8a2a48', band='#dfe8f3', flowers=[('#d1476b', '#ffd3dc'), ('#7fa6d6', '#eaf2ff'), ('#ffffff', '#ffffff')], leaf='#4f86a0', title='Winter Waltz', back=['Winter', 'Waltz'], hb=['#f3f8fd', '#8a2a48'], ribbon='#d1476b')),
}
