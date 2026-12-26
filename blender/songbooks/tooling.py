"""The other twelve leather covers: how each board is tooled round its painting, and how the painting is lit before it is painted."""
import math
import numpy as np
from ornament import along, arch, around, filigree, flower, leaf, petals, rect, rim, scroll, star, vine
from paint import bend, bloom, blur, grade, light, line, oval, smooth, TAU
from stuff import blind, SAID, tooled, word
from leather import corners, CX, fillets, H_, mirror, set_in, W


def names(c, L, n, y, wide, by, by_wide, tall=170):
    tooled(c, word(W, H_, L[n + '-title'], CX, y, wide=wide, tall=tall), 7, 0.04, 0.0028); m = L[n + '-by']; tooled(c, word(W, H_, m, CX, by, wide=by_wide, tall=104 if ', words' in SAID[n]['credit'] else 54), 8, 0.02, 0.0024)


def path(P, step):
    """Even steps along an outline: the points, which way it runs there, how far along."""
    P = np.asarray(P, float); Q = np.concatenate([P, P[:1]]); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); n = max(4, round(s[-1] / step)); t = np.arange(n) * s[-1] / n; X = np.stack([np.interp(t, s, Q[:, i]) for i in (0, 1)], 1); d = np.roll(X, -1, 0) - np.roll(X, 1, 0); d /= np.linalg.norm(d, axis=1, keepdims=True); return X, d, s[-1]


def braid(P, high, wave, w, gap):
    """Two cords plaited round an outline: what lies under, what cuts it, what lies over."""
    X, d, total = path(P, 4.0); n = np.stack([-d[:, 1], d[:, 0]], 1); k = 2 * round(total / wave / 2); th = np.arange(len(X)) / len(X) * k * math.pi; m = len(X); under, over = [], []; half = m / k / 2
    for i in range(k):
        j = np.arange(int(round(i * m / k - half)), int(round(i * m / k + half)) + 1) % m
        for s in (-1, 1): Q = X[j] + n[j] * (s * high * np.sin(th[j]))[:, None]; (over if (i % 2 == 0) == (s > 0) else under).append(Q)
    return [line(Q, w, w) for Q in under], [line(Q, w + 2 * gap, w + 2 * gap) for Q in over], [line(Q, w, w) for Q in over]


def crystal(x, y, r, a=0.0, arms=6, w=5.0, seed=0):
    """A snow crystal: arms with branches on both sides."""
    g = np.random.default_rng(seed); B = [(0.34, 0.20), (0.54, 0.30 + 0.08 * g.random()), (0.74, 0.20)]; out = []
    for i in range(arms):
        t = a + i * TAU / arms; u = np.array([math.cos(t), math.sin(t)]); p = np.array([x, y]); out.append(line([p, p + u * r], w, w * 0.6))
        for q, l in B: out += [line([p + u * r * q, p + u * r * q + np.array([math.cos(t + s * 0.95), math.sin(t + s * 0.95)]) * r * l], w * 0.8, w * 0.5) for s in (-1, 1)]
        out.append(put_star(p + u * r * 1.0, w * 1.6))
    return out + [star(x, y, r * 0.17, 6, 0.55, a)]


def put_star(p, r): return star(p[0], p[1], r, 4, 0.5)


def fir_(x, y, h, seed=0):
    """A fir as one stamp: tiers of hooked boughs, a stem."""
    r = np.random.default_rng(seed); w = h * 0.26; n = 6; L, R = [], []
    for i in range(n): t0, t1 = i / n, (i + 1) / n; L += [(x - w * t1 * (0.95 + 0.1 * r.random()), y - h * (1 - t1) + h * 0.015), (x - w * t1 * 0.44, y - h * (1 - t1) - h * 0.012)]; R += [(x + w * t1 * (0.95 + 0.1 * r.random()), y - h * (1 - t1) + h * 0.015), (x + w * t1 * 0.44, y - h * (1 - t1) - h * 0.012)]
    return [np.array([(x, y - h)] + L[:-1] + [(x - w * 0.10, y), (x + w * 0.10, y)] + R[:-1][::-1]), rect(x - h * 0.016, y, x + h * 0.016, y + h * 0.06)]


def tool_rose(x, y, r, a=0.0):
    """A rose the way a binder builds one: rings of petals, each only its edge."""
    out = [rim(p, r * 0.050) for k, n in ((1.0, 6), (0.74, 5)) for p in petals(x, y, r * k, n, 1.02, a + k * 3, 0.42)]; S = scroll(x, y, r * 0.36, a, 1.6, 1, 0.1, 50); return out + [line(S, r * 0.055, r * 0.03)]


def experience(c, L, art):
    """The rings a key makes on still water, and the music going through them."""
    cy = 830; P = oval(CX, cy, 478, n=200); inner = c.mask([rect(104, 104, W - 104, H_ - 104)]); calm = 1 - blur(c.mask([rect(250, 1640, W - 250, 2070, 60)]), 20)
    blind(c, c.mask([rim(oval(CX, cy, 600 + i * 62 + i * i * 1.5, n=220), 8 - i * 0.15) for i in range(20)]) * inner * calm, 0.0028, 0.42); tooled(c, c.mask(fillets(c, (62, 9), (86, 3.5))), 1); tooled(c, c.mask([rim(oval(CX, cy, 562, n=220), 5)]), 2); n = 60; tooled(c, c.mask([oval(CX + math.cos(a) * 582, cy + math.sin(a) * 582, 5.5 if i % 5 else 11, n=16) for i, a in enumerate(np.arange(n) * TAU / n)]), 3)
    x = np.linspace(104, W - 104, 300); f = lambda q: 1540 + 46 * np.sin((q - 100) / 232) + 14 * np.sin(q / 90); S = [line(np.stack([x, f(x) + (i - 2) * 24], 1), 4, 4) for i in range(5)]; r = np.random.default_rng(4)
    for i, q in enumerate(np.linspace(200, W - 200, 15)):
        k = int(r.integers(-3, 4)); y = float(f(q)) + k * 12; up = -1 if k >= 0 else 1; S += [oval(q, y, 15.5, 11, -0.35, n=24), line([(q + 13 * -up, y), (q + 13 * -up, y + up * 84)], 4.4, 4.4)]
        if i % 3 == 1: y2 = y + up * 84; S.append(line(bend([(q + 13 * -up, y2), (q + 13 * -up + 24, y2 - up * 26), (q + 13 * -up + 19, y2 - up * 50)]), 7, 3))
    tooled(c, c.mask(S), 4, 0.06); set_in(c, P, art); names(c, L, 'experience', 1808, 900, 1978, 560)


def witcher(c, L, art):
    """A plait of two cords all round, the way the oldest bindings have it."""
    P = np.float32([(CX + x, y) for x, y in ((-300, 392), (300, 392), (442, 534), (442, 1358), (300, 1500), (-300, 1500), (-442, 1358), (-442, 534))]); U, G, O = braid(rect(150, 150, W - 150, H_ - 150, 90, 20), 34, 76, 15, 7); m = c.mask(U) * (1 - c.mask(G)); tooled(c, np.maximum(m, c.mask(O)), 2, 0.10, 0.0030); blind(c, c.mask(fillets(c, (56, 12), (232, 9))), 0.003); tooled(c, c.mask(fillets(c, (84, 5), (218, 5))), 1)
    # Inside the plait's upper corners, a knot of three.
    K, t = [], np.linspace(0, TAU, 120, endpoint=False)
    for s, x in ((1, 346), (-1, W - 346)): R = 34 + 26 * np.cos(3 * t + 1.5 * s); K += [rim(np.stack([x + np.cos(t) * R, 330 + np.sin(t) * R], 1), 7), rim(oval(x, 330, 40, n=60), 6)]
    tooled(c, c.mask(K), 3, 0.08); free = c.mask([rect(252, 252, W - 252, 1640)]) * (1 - c.mask([around(P, 52), *[oval(x, 330, 74, n=40) for x in (346, W - 346)]])); S, F = filigree(free, 64, 13, CX, 5, 5); blind(c, c.mask(mirror(S)), 0.0026, 0.55); tooled(c, c.mask(mirror([z for x, y, q in F for z in flower(x, y, q * 0.9, 5)])), 5, 0.1)
    set_in(c, P, art); tooled(c, c.mask([star(CX + s * (150 + i * 58), 1622, 15 - i * 2, 4, 0.34) for s in (-1, 1) for i in range(5)] + [star(CX, 1622, 30, 8, 0.5)]), 6); names(c, L, 'witcher', 1770, 850, 1968, 840, 214)


def northshore(c, L, art):
    """Stars over it, firs under it, a curtain of light across."""
    P = rect(CX - 470, 318, CX + 470, 1452, 26); inner = c.mask([rect(98, 98, W - 98, H_ - 98)]); r = np.random.default_rng(11); B = []
    for k in range(3):
        x = np.linspace(90, W - 90, 200); y = 700 + k * 330 + 90 * np.sin(x / 210 + k * 2.0) + 30 * np.sin(x / 74 + k)
        B += [line([(a, b), (a + 4, b - 170 - 60 * math.sin(a / 60 + k))], 6.5, 1.5) for a, b in zip(x[::2], y[::2])]
    blind(c, c.mask(B) * inner, 0.0026, 0.42); D = []
    while len(D) < 120:
        x, y = 125 + r.random() * (W - 250), 120 + r.random() ** 1.2 * 1350
        if y < 268 or abs(x - CX) > 520: D.append(star(x, y, 5 + r.random() ** 3 * 20, 4, 0.22) if r.random() < 0.6 else oval(x, y, 2.6 + 2.4 * r.random(), n=12))
    tooled(c, c.mask(D), 2, 0.05); T = []
    for i, x in enumerate(np.linspace(128, W - 128, 25)): u = abs(x - CX) / (CX - 128); T += fir_(x + r.normal() * 8, 2150 + 10 * r.random(), 74 + 235 * u ** 2.2 + 34 * r.random(), i)
    tooled(c, c.mask(T) * inner, 4, 0.10); tooled(c, c.mask(fillets(c, (62, 9), (86, 3.5))), 1); set_in(c, P, art); names(c, L, 'north-shore-lights', 1650, 1060, 1850, 330, 190)


def careless(c, L, art):
    """Roses all the way round, tooled petal by petal."""
    cy = 902; P = oval(CX, cy, 448, 572, n=200); blind(c, c.mask(fillets(c, (58, 12), (132, 8))), 0.003); tooled(c, c.mask(fillets(c, (84, 5), (150, 4))), 1); X, A = along(rect(108, 108, W - 108, H_ - 108), 44); tooled(c, c.mask([leaf(p[0], p[1], 27, a + s * 0.6, 0.4, 0.2, s) for i, (p, a) in enumerate(zip(X, A)) for s in ((-1, 1)[i % 2],)]), 5)
    S, R, n = [], [], 14
    for i in range(n):
        a = (i + 0.5) / n * TAU; q = (CX + math.cos(a) * 566, cy + math.sin(a) * 676); b = (i + 1.5) / n * TAU; t = np.linspace(a + 0.10, b - 0.10, 24); G = np.stack([CX + np.cos(t) * (566 + 24 * np.sin((t - a) / (b - a) * TAU)), cy + np.sin(t) * (676 + 24 * np.sin((t - a) / (b - a) * TAU))], 1); S += vine(G, 4.5, 4.5, 34, 40, 1, 0.12, 0.92); R += tool_rose(*q, 53 if i % 2 else 43, a)
    for sx in (-1, 1): x = CX + sx * 560; R += tool_rose(x, 238, 62, sx) + tool_rose(x, 1640, 58, sx); S += [leaf(x + math.cos(t) * 60, y + math.sin(t) * 60, 58, t + w * 0.24, 0.32, 0.25, w) for y, turns in ((238, (math.pi / 2, math.pi if sx > 0 else 0)), (1640, (-math.pi / 2,))) for t in turns for w in (-1, 1)]
    lim = c.mask([rect(166, 166, W - 166, H_ - 166)]); tooled(c, c.mask(S) * lim, 2, 0.10); tooled(c, c.mask(R) * lim, 3, 0.06); set_in(c, P, art, 0.026); names(c, L, 'careless', 1806, 1080, 1976, 830, 190)


def lighthouse(c, L, art):
    """A porthole with rope laid round it, and the sea under."""
    cy = 822; P = oval(CX, cy, 470, n=200); n = 58; R = []
    for i in range(n): a = i / n * TAU; m = np.linspace(-0.5, 0.5, 9); R.append(line(np.stack([CX + np.cos(a + m * 0.17) * (556 + m * 50), cy + np.sin(a + m * 0.17) * (556 + m * 50)], 1), 8, 8, 21))
    tooled(c, c.mask(R), 2, 0.08, 0.003); tooled(c, c.mask([rim(oval(CX, cy, 590, n=200), 5), rim(oval(CX, cy, 522, n=200), 4)]), 3); inner = c.mask([rect(104, 104, W - 104, H_ - 104)]); calm = 1 - blur(c.mask([rect(230, 1648, W - 230, 2062, 70)]), 16); out = 1 - c.mask([oval(CX, cy, 612, n=200)]); V, B = [], []
    for j in range(17):
        s, y = 118, 1420 + j * 46
        for i in range(-1, 15): x = i * s + (j % 2) * s / 2; t = np.linspace(math.pi, TAU, 20); (V if j < 4 else B).extend(line(np.stack([x + np.cos(t) * s / 2 * k, y + np.sin(t) * 44 * k], 1), 4.6, 4.6) for k in (0.98, 0.62, 0.30))
    tooled(c, c.mask(V) * inner * out, 4, 0.10); blind(c, c.mask(B) * inner * calm, 0.0026, 0.5); Z = []
    for sx in (-1, 1): x = CX + sx * 566; Z += [star(x, 236, 82, 4, 0.26), star(x, 236, 54, 4, 0.34, math.pi / 4), rim(oval(x, 236, 34, n=50), 4)]
    tooled(c, c.mask(Z), 5, 0.06); tooled(c, c.mask(fillets(c, (62, 9), (86, 3.5))), 1); set_in(c, P, art); names(c, L, 'wheresmylove', 1806, 960, 1972, 640, 176)


def elise(c, L, art):
    """Shell scrolls and hung flowers, as they liked it in Vienna."""
    P = rect(CX - 440, 386, CX + 440, 1486, 210, 20); blind(c, c.mask(fillets(c, (58, 12), (112, 7))), 0.003); tooled(c, c.mask(fillets(c, (82, 5))), 1); S = []
    def corner(x, y):
        a = [line(scroll(x + 196, y + 52, 58, math.pi * 0.75, 1.2, 1, 0.14, 70), 3, 9), line(scroll(x + 52, y + 196, 58, -math.pi * 0.25, 1.2, -1, 0.14, 70), 3, 9)]; a += [leaf(x + 34 + 18 * math.cos(t), y + 34 + 18 * math.sin(t), 118 - 58 * abs(t - math.pi / 4), t, 0.15, 0.10, 1 if t < math.pi / 4 else -1) for t in math.pi / 4 + np.linspace(-0.92, 0.92, 7)] + [oval(x + 28, y + 28, 13, n=20)] + [oval(x + 34 + math.cos(t) * (164 - 58 * abs(t - math.pi / 4)), y + 34 + math.sin(t) * (164 - 58 * abs(t - math.pi / 4)), 5, n=12) for t in math.pi / 4 + np.linspace(-0.62, 0.62, 5)]
        return a + vine(bend([(x + 248, y + 74), (x + 330, y + 40), (x + 420, y + 66), (x + 500, y + 40)]), 7, 3, 34, 44, 1, 0.05, 0.95, ('leaf', 'bud')) + vine(bend([(x + 74, y + 248), (x + 40, y + 330), (x + 66, y + 440), (x + 40, y + 560)]), 7, 3, 34, 44, -1, 0.05, 0.95, ('leaf', 'bud'))
    S += corners(corner(128, 128)); G, F = [], []
    # Swags of flowers from a bow over the picture down its two sides.
    for s in (-1, 1):
        A = bend([(CX + s * 40, 268), (CX + s * 220, 344), (CX + s * 420, 318), (CX + s * 520, 420), (CX + s * 512, 620), (CX + s * 540, 800)], n=14); G += [leaf(q[0], q[1], 46 - 10 * i / len(A), a + w * 0.8, 0.36, 0.25, w) for i, (q, d) in enumerate(zip(A[:-1], np.diff(A, axis=0))) if i % 3 == 0 for a in (math.atan2(d[1], d[0]),) for w in (-1, 1)]; F += [z for i, q in enumerate(A) if i % 9 == 4 for z in tool_rose(q[0], q[1], 38 - 10 * i / len(A), i)]; S += [line(bend([(CX, 262), (CX + s * 44, 206), (CX + s * 104, 214), (CX + s * 88, 262), (CX, 266)]), 8, 8), line(bend([(CX, 266), (CX + s * 40, 312), (CX + s * 34, 350)]), 8, 14)]
    rose = c.mask(F); clear = c.mask([oval(x, A[i][1], 42 - 10 * i / len(A), n=30) for i in range(4, len(A), 9) for x in (A[i][0], W - A[i][0])]); tooled(c, c.mask(S), 2, 0.08); tooled(c, np.maximum(c.mask(G) * (1 - clear), rose), 3, 0.06); set_in(c, P, art, 0.028); names(c, L, 'fur-elise', 1742, 900, 1966, 780, 260)


def beanie(c, L, art):
    """The board is knitted; snow has fallen on it."""
    P = rect(CX - 446, 330, CX + 446, 1470, 120, 16); s, t = 64, 50; K = []
    for j in range(int(H_ / t) + 2):
        for i in range(-1, W // s + 2): x, y = i * s, j * t; K += [leaf(x, y + 34, 56, -math.pi / 2 + q * 0.50, 0.40, 0.10, q) for q in (-1, 1)]
    zone = c.mask([rect(110, 110, W - 110, H_ - 110)]) * (1 - blur(c.mask([rect(260, 1610, W - 260, 2060, 90)]), 4)) * (1 - c.mask([around(P, 60)])); m = c.mask(K); blind(c, m * zone, 0.0030, 0.30); tooled(c, c.mask([rim(rect(260, 1610, W - 260, 2060, 90), 6), rim(around(P, 62), 5)]), 5); r = np.random.default_rng(3); D = []
    for i, (x, y, q) in enumerate(((210, 260, 86), (1396, 222, 74), (1420, 640, 62), (190, 760, 58), (188, 1290, 76), (1412, 1180, 84), (170, 1660, 60), (1430, 1700, 70), (196, 2060, 74), (1404, 2068, 62), (800, 186, 50), (520, 190, 36), (1090, 190, 38))): D += crystal(x, y, q, r.random(), 6, 6.5, i)
    tooled(c, c.mask(D), 3, 0.06); tooled(c, c.mask(fillets(c, (60, 10), (88, 4))), 1); set_in(c, P, art); names(c, L, 'beanie', 1788, 760, 1970, 340, 200)


def pier(c, L, art):
    """Rain across the whole board, and rings where it lands."""
    P = rect(CX - 455, 318, CX + 455, 1476, 12); inner = c.mask([rect(98, 98, W - 98, H_ - 98)]); r = np.random.default_rng(8); A, B = [], []
    for i in range(520): x, y = r.random() * W, 90 + r.random() * 1600; l = 50 + 90 * r.random(); (B if i % 5 == 0 else A).append(line([(x, y), (x - l * 0.20, y + l)], 1.5, 6.5 if i % 5 else 5.0))
    blind(c, c.mask(A) * inner, 0.0028, 0.5); tooled(c, c.mask(B) * inner * (1 - c.mask([around(P, 60)])), 2, 0.08); G = []
    for x, y, q in ((250, 1700, 130), (1370, 1730, 150), (420, 2080, 150), (1130, 2100, 170), (180, 1960, 90), (1450, 2010, 90), (800, 1610, 120)): G += [rim(oval(x, y, q * k, q * k * 0.30, n=80), 5.5 * (1.2 - k * 0.6)) for k in (1.0, 0.68, 0.36)] + [oval(x, y - 30, 4, 13, n=16)]
    calm = 1 - blur(c.mask([rect(270, 1682, W - 270, 2024, 80)]), 10); tooled(c, c.mask(G) * inner * calm, 3, 0.08); tooled(c, c.mask(fillets(c, (62, 9), (86, 3.5))), 1); set_in(c, P, art); names(c, L, 'rain-on-the-bay', 1812, 1010, 1966, 320, 176)


def balloons(c, L, art):
    """A harlequin border, ten stars, and air."""
    P = np.concatenate([[(CX + 462 * math.cos(t), 800 + 462 * math.sin(t)) for t in np.linspace(-math.pi, 0, 70)], [(CX + 462, 1404), (CX - 462, 1404)]]).astype(np.float32); a, b = 84, 190; nx, ny = 24, 34; sx, sy = (W - 2 * a) / nx, (H_ - 2 * a) / ny; D = []
    lozenge = lambda x, y, u, v, k: np.array([(x, y - v), (x + u, y), (x, y + v), (x - u, y)]) if k % 2 else rim(np.array([(x, y - v), (x + u, y), (x, y + v), (x - u, y)]), 4)
    D += [lozenge(a + (i + 0.5) * sx, y, sx * 0.42, 42, i) for i in range(nx) for y in (a + 53, H_ - a - 53)] + [lozenge(x, a + (j + 0.5) * sy, 42, sy * 0.42, j) for j in range(2, ny - 2) for x in (a + 53, W - a - 53)]
    tooled(c, c.mask(D), 2, 0.10); tooled(c, c.mask(fillets(c, (62, 9), (a, 4), (b, 5), (b + 16, 3))), 1); G = []
    for i in range(46): t = -math.pi + (i + 0.5) / 46 * math.pi; u = np.array([math.cos(t), math.sin(t)]); o = np.array([CX, 800]); G.append(line([o + u * 540, o + u * (900 if i % 2 else 700)], 3, 11))
    blind(c, c.mask(G) * c.mask([rect(b + 26, b + 26, W - b - 26, 1500)]), 0.0026, 0.42); tooled(c, c.mask([star(CX + math.cos(t) * 590, 800 + math.sin(t) * 590, 25, 5, 0.45, t + math.pi / 2) for t in np.linspace(-math.pi + 0.12, -0.12, 10)]), 3, 0.05); set_in(c, P, art); number(c, L, 'idea10', 1700, 1980)


def number(c, L, n, y, by):
    """A piece that is only a number: the number large, its word beside it."""
    a, b = L[n + '-idea'], L[n + '-no']; h = 236; w = b.shape[1] * h / b.shape[0]; k = 118; v = a.shape[1] * k / a.shape[0]; gap = 64; x0 = CX - (w + v + gap) / 2; tooled(c, word(W, H_, a, x0 + v / 2, y + (h - k) / 2, tall=k), 7, 0.04, 0.0028); tooled(c, word(W, H_, b, x0 + v + gap + w / 2, y, tall=h), 7, 0.04, 0.0030); tooled(c, c.mask([line([(CX + s * 40, y + 178), (CX + s * 330, y + 178)], 7, 2) for s in (-1, 1)] + [star(CX, y + 178, 17, 4, 0.34)]), 6); tooled(c, word(W, H_, L[n + '-by'], CX, by - 20, wide=520, tall=50), 8, 0.02, 0.0022)


def stairs(c, L, art):
    """The stair seen from above goes on across the board, a line to every step."""
    cy = 850; P = np.stack([CX + np.cos(np.arange(8) * math.pi / 4 + math.pi / 8) * 500, cy + np.sin(np.arange(8) * math.pi / 4 + math.pi / 8) * 560], 1).astype(np.float32); inner = c.mask([rect(104, 104, W - 104, H_ - 104)]); calm = 1 - blur(c.mask([rect(250, 1560, W - 250, 2050, 80)]), 18); o = np.array([CX, cy]); t = np.linspace(0, 1, 40)
    F = []
    for i in range(44): a0 = i * TAU / 44; q = 560 + 1100 * t; F.append(line(np.stack([o[0] + np.cos(a0 + t ** 0.8 * 1.15) * q, o[1] + np.sin(a0 + t ** 0.8 * 1.15) * q], 1), 4, 15))
    blind(c, c.mask(F) * inner * calm, 0.0030, 0.5); G = []
    for i in range(22): a0 = i * TAU / 22 + 0.07; q = 640 + 250 * t; G.append(line(np.stack([o[0] + np.cos(a0 + 0.08 + t * 0.42) * q, o[1] + np.sin(a0 + 0.08 + t * 0.42) * q * 1.02], 1), 3, 6)); G.append(oval(o[0] + math.cos(a0 + 0.50) * 905, o[1] + math.sin(a0 + 0.50) * 923, 9.5, n=18))
    tooled(c, c.mask(G) * inner * calm, 2, 0.06); tooled(c, c.mask(fillets(c, (62, 9), (86, 3.5)) + [rim(around(P, 74), 5)]), 1); set_in(c, P, art); number(c, L, 'idea22', 1714, 1984)


def chair(c, L, art):
    """Almost nothing: fine lines, a window, the light that falls out of it."""
    P = rect(CX - 380, 330, CX + 380, 1450); inner = c.mask([rect(150, 150, W - 150, H_ - 150)]); B = [np.array([(CX - 380 + i * 126.7 + 14, 1530), (CX - 380 + (i + 1) * 126.7 - 14, 1530), (CX - 700 + (i + 1) * 126.7 + 200 * (i - 2.5) * 0.5 - 20, 2200), (CX - 700 + i * 126.7 + 200 * (i - 2.5) * 0.5 + 20, 2200)]) for i in range(6)]
    blind(c, c.mask(B) * inner * (1 - blur(c.mask([rect(330, 1570, W - 330, 2040, 60)]), 10)), 0.0020, 0.24); tooled(c, c.mask(fillets(c, (92, 4), (106, 4), (120, 4), (134, 4))), 1, 0.06); tooled(c, c.mask([rim(around(P, 76), 5), rim(around(P, 92), 3)]), 3, 0.05)
    tooled(c, c.mask(corners([z for z in flower(113, 113, 30, 8)])), 4); set_in(c, P, art, 0.03); number(c, L, 'idea1', 1714, 1984)


def waltz(c, L, art):
    """Frost: crystals in the corners, a lace edge, small ones let fall between."""
    P = arch(CX, 1500, 446, 1180); L_ = []
    for r_ in (28, 15): X, A = along(rect(140, 140, W - 140, H_ - 140), 58); L_ += [line(np.stack([p[0] + np.cos(t) * r_, p[1] + np.sin(t) * r_], 1), 4.6, 4.6) for p, a in zip(X, A) for t in [np.linspace(a, a - math.pi, 16)]]
    tooled(c, c.mask(L_ + [rim(rect(140, 140, W - 140, H_ - 140), 5)]), 2, 0.06); tooled(c, c.mask(fillets(c, (58, 9), (82, 3.5))), 1); D, r = [], np.random.default_rng(5)
    for x, y, q in ((330, 350, 168), (W - 330, 350, 168), (232, 1640, 66), (W - 232, 1640, 66)): D += crystal(x, y, q, math.pi / 6, 6, 8, 1)
    small = [(218, 640), (246, 900), (212, 1160), (250, 1400), (560, 226), (690, 190), (430, 560), (226, 1980), (300, 2078), (560, 2094)]
    for i, (x, y) in enumerate(small): D += crystal(x, y, 30 + 24 * r.random(), r.random(), 6, 4.6, i) + crystal(W - x, y, 30 + 24 * r.random(), r.random(), 6, 4.6, i + 20)
    clear = 1 - c.mask([around(P, 70)]); tooled(c, c.mask(D) * clear, 3, 0.05); blind(c, c.mask([rim(around(P, 74), 8)]), 0.003); set_in(c, P, art, 0.028); names(c, L, 'winter-waltz', 1748, 860, 1952, 330, 210)


def lit(name, a, u, v):
    """What a camera would add: the glow round lamps, beams, a little more colour."""
    q = lambda x, y, s: np.exp(-((u - x) ** 2 + ((v - y) * 1.299) ** 2) / s ** 2)
    if name == 'lighthouse':
        x, y = LAMP; dx, dy = u - x, (v - y) * 1.299; R = np.sqrt(dx * dx + dy * dy)
        for ang, spread, k in ((math.pi + 0.10, 0.075, 0.75), (-0.16, 0.085, 0.65)): t = np.arctan2(np.sin(np.arctan2(dy, dx) - ang), np.cos(np.arctan2(dy, dx) - ang)); light(a, '#ffe6c9', k * np.exp(-(t / spread) ** 2) * np.exp(-R / 0.62) * smooth(0.0, 0.03, R))
        light(a, '#fff3e2', 0.95 * q(x, y, 0.035) + 0.5 * q(x, y, 0.11))
    if name == 'chair': light(a, '#fff0dd', 0.20 * smooth(-0.10, 0.12, (v - 0.36) - (u - 0.40) * 1.25) * smooth(0.62, 0.30, (v - 0.36) - (u - 0.40) * 1.25) * smooth(0.98, 0.5, v) * smooth(0.14, 0.34, v))
    if name == 'stairs': light(a, '#ffc9a4', 0.40 * q(*FOOT, 0.13))
    glow, sat, con, mid = GRADE.get(name, (0.0, 1.14, 1.12, 0.45)); return grade(bloom(a, 0.66, (5, 18, 58), tuple(glow * k for k in (0.5, 0.42, 0.36))) if glow else a, sat, con, mid)


LAMP, FOOT = (0.691, 0.235), (0.50, 0.503)
GRADE = {'experience': (0.5, 1.15, 1.10, 0.46), 'witcher': (0.8, 1.14, 1.14, 0.36), 'northshore': (1.0, 1.20, 1.12, 0.34), 'careless': (0.5, 1.12, 1.14, 0.40), 'lighthouse': (0.8, 1.14, 1.08, 0.42), 'elise': (0.35, 1.14, 1.06, 0.52), 'beanie': (0.7, 1.14, 1.08, 0.46), 'pier': (0.7, 1.20, 1.14, 0.46), 'balloons': (0.35, 1.18, 1.10, 0.48), 'stairs': (0.7, 1.14, 1.14, 0.42), 'chair': (0.6, 1.10, 1.10, 0.46), 'waltz': (0.9, 1.16, 1.10, 0.40)}
UNDER = {'experience': '#4a3a5c', 'witcher': '#241814', 'northshore': '#101c34', 'careless': '#2a0c18', 'lighthouse': '#2a2a4a', 'elise': '#6a5a4c', 'beanie': '#24365a', 'pier': '#3a4650', 'balloons': '#7a5464', 'stairs': '#2c2c38', 'chair': '#4a4a50', 'waltz': '#1c2a4a'}
# The scene, the tooling, the skin and ribbon, and the words.
BOOKS = {
    'experience': ('experience', experience, dict(skin='#57506e', label='#2a2440', band=['#d9b3cc', '#3a3354'], ribbon='#c97a8e', face='Marcellus', title='Experience', back=['Experience'])),
    'witcher': ('witcher', witcher, dict(skin='#3d2c1f', label='#5a1f22', band=['#a9b0ba', '#5a2f26'], ribbon='#8e2f36', face='Almendra:wght@700', title='Toss a Coin\nto Your Witcher', back=['Toss a', 'Coin'])),
    'north-shore-lights': ('northshore', northshore, dict(skin='#234236', label='#14283f', band=['#a9d3e0', '#1c3a4c'], ribbon='#7fb8c9', face='Josefin Sans:wght@600', title='North Shore Lights', back=['North Shore', 'Lights'])),
    'careless': ('careless', careless, dict(skin='#7c2b40', label='#2a1a26', band=['#f0c9d0', '#4a1626'], ribbon='#e08a9c', face='Playfair Display:ital,wght@1,500', title='Careless Whisper', back=['Careless', 'Whisper'])),
    'wheresmylove': ('lighthouse', lighthouse, dict(skin='#1d4c58', label='#7c2f38', band=['#f0d0c6', '#24404c'], ribbon='#d8705f', face='Cormorant Garamond:wght@600', title='Where\u2019s My Love', back=['Where\u2019s', 'My Love'])),
    'fur-elise': ('elise', elise, dict(skin='#5c7160', label='#5a2838', band=['#f3e9dd', '#8a3f50'], ribbon='#a83f54', face='Great Vibes', title='F\u00fcr Elise', back=['F\u00fcr Elise'])),
    'beanie': ('beanie', beanie, dict(skin='#9c342c', label='#1f4f5c', band=['#f3efe6', '#1f6f78'], ribbon='#eef2f4', face='Fredoka:wght@600', title='Beanie', back=['Beanie'])),
    'rain-on-the-bay': ('pier', pier, dict(skin='#4f5c66', label='#7c1f2c', band=['#d9e0e4', '#8e2433'], ribbon='#b02a3a', face='Cormorant SC:wght@600', title='Rain on the Bay', back=['Rain on', 'the Bay'])),
    'idea10': ('balloons', balloons, dict(skin='#a5625e', label='#2f4f6a', band=['#f3ddd3', '#3f6a80'], ribbon='#3f7a8c', face='Marcellus', title='Idea 10', back=['Idea 10'])),
    'idea22': ('stairs', stairs, dict(skin='#4a5636', label='#2c2a38', band=['#e3ddd6', '#38412a'], ribbon='#b9694f', face='Marcellus', title='Idea 22', back=['Idea 22'])),
    'idea1': ('chair', chair, dict(skin='#7f6a5a', label='#33404c', band=['#f0ebe4', '#4c5a68'], ribbon='#5f7a92', face='Marcellus', title='Idea 1', back=['Idea 1'])),
    'winter-waltz': ('waltz', waltz, dict(skin='#3c6190', label='#7a1730', band=['#eef3f9', '#7a1730'], ribbon='#a8263f', face='Cinzel Decorative:wght@700', title='Winter Waltz', back=['Winter', 'Waltz'])),
}
