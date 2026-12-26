"""The other twelve pictures on cloth, printed the way cloth.py prints: spine at the left, the front from S0 on."""
import math
import numpy as np
from brush import lined, mix, tone
from cloth import ALL, fit, H_, ink, MID, S0
from ornament import leaf, rect, rim, star, swell
from paint import bend, blur, clamp, grid, noise, oval, over, put, smooth, TAU

X = np.linspace(-20, ALL + 20, 420)


def lay(c, m, col): c.metal *= 1 - m; c.foil *= 1 - m; over(c.rgb, col, m)


def rough(seed, amp, *waves):
    """A line with as many sizes of bump as there are waves: [(how wide, how high)]."""
    r = np.random.default_rng(seed); return amp * sum(k * np.interp(X, np.arange(-80, ALL + 2 * w + 90, w), r.uniform(-1, 1, len(np.arange(-80, ALL + 2 * w + 90, w)))) for w, k in waves)


def land(c, Y, col, to, deep, k=0.9):
    """Everything under a line, one ink running into another as it goes down."""
    m = c.mask([np.concatenate([np.stack([X, Y], 1), [(ALL + 20, H_ + 9), (-20, H_ + 9)]])]); lay(c, m, col); y = grid(ALL, H_)[1]; top = np.interp(np.arange(c.w), X, Y)[None, :]; c.grain(m, to, k * (y - top) / deep); return m, y - top


def stars(c, r, n, low, m=None, big=16, pointed=4): c.leafed([star(r.random() * ALL, r.random() ** 1.1 * low, 3 + r.random() ** 4 * big, pointed, 0.28) for _ in range(n)], m)


def fir(c, x, y, h, col, to, r, snow=None, line=None):
    """A fir in tiers, every skirt ragged; `snow` lies on the left of each."""
    c.shape([(x - h * 0.02, y - h * 0.1), (x + h * 0.02, y - h * 0.1), (x + h * 0.024, y), (x - h * 0.024, y)], tone(col, 0.6)); n = max(4, int(5 + h / 160))
    for i in range(n - 1, -1, -1):
        a, b = y - h + h * 0.86 * (i / n) ** 1.08, y - h + h * 0.94 * ((i + 1.35) / (n + 0.35)); w = h * 0.23 * ((i + 1) / n) ** 0.9; t = np.linspace(-1, 1, 15); low = [(x + q * w, b + (h * 0.022 if j % 2 else -h * 0.012) - abs(q) * h * 0.03 + r.normal() * h * 0.006) for j, q in enumerate(t)]; c.shape([(x, a)] + low[::-1], col, to, 0.2, line, 2.5)
        if snow: c.shape([(x, a), (x - w * 0.30, a + (b - a) * 0.42), (x - w * 0.92, b - h * 0.032), (x - w * 0.50, b - h * 0.05), (x - w * 0.34, b - h * 0.028), (x - w * 0.10, b - h * 0.062), (x + w * 0.10, a + (b - a) * 0.40)], snow)


def streaks(c, r, n, hz, x0, wide, cols, foil=0.4, deep=700, short=1.0):
    """Light lying on water in cut strokes, broader and longer toward the eye."""
    for i in range(n):
        u = r.random() ** 0.75; y = hz + 5 + u * deep; x = x0 + r.normal() * wide * (0.35 + u); l = short * (12 + 74 * u) * (0.4 + r.random()); h = 1.8 + 6 * u; P = bend([(x - l, y), (x, y - h * 0.75), (x + l, y), (x, y + h * 0.65)], True, 5); c.leafed([P]) if r.random() < foil else c.shape(P, cols[int(r.integers(len(cols)))], alpha=0.85)


def bloom(c, x, y, col, k, far):
    q = np.hypot(grid(ALL, H_)[0] - x, grid(ALL, H_)[1] - y); c.grain(np.exp(-(q / far) ** 1.3), col, k - q / (far * 2.6))


def experience(c, L):
    """A night's stars, all of them, turning over one small tent."""
    r = np.random.default_rng(21); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#140f33'), (0.26, '#33226a'), (0.46, '#7c3a86'), (0.60, '#e0705f'), (0.68, '#f7b98f')]); cx, cy, hz = MID + 40, 700, 1560
    def turn(cy_, m, faint, flat=1.0):
        for i in range(74):
            R = 26 + i * 23.5 + r.normal() * 4; a = r.random() * TAU
            while a < TAU * 2:
                l = 0.25 + r.random() * 0.9; t = np.linspace(a, a + l, max(8, int(R * l / 14))); w = (2.4 + 4.2 * r.random() ** 2) * (1 if i > 3 else 0.8); P = lined(np.stack([cx + np.cos(t) * R, cy_ + np.sin(t) * R * flat], 1), 0.8, 0.8, w); k = r.random()
                if k < 0.46 and not faint: c.leafed([P], m)
                else: c.shape(P, ('#f7c9d3', '#b9a5e8', '#ffe9dc', '#8fd3e6')[int(r.integers(4))], alpha=(0.35 if faint else 0.9), clip=m)
                a += l + 0.10 + r.random() * 0.5
    sky = smooth(hz - 160, hz - 420, grid(ALL, H_)[1]); turn(cy, sky, False); c.leafed([star(cx, cy, 30, 8, 0.4)])
    for base, amp, col, to, s in ((1420, 200, '#a5548c', '#f3a58d', 3), (1500, 250, '#5b2f78', '#c0628c', 8)): land(c, base - 90 + rough(s, amp, (330, 0.7), (120, 0.3), (40, 0.12), (15, 0.05)), col, to, 260, 0.85)
    # The near peaks, one face of each in the last light.
    Y = 1500 + rough(5, 250, (420, 0.8), (150, 0.34), (52, 0.12), (17, 0.05)); land(c, Y, '#241a52', '#4a2f78', 300, 0.7); pk = [i for i in range(6, len(X) - 6) if Y[i] == Y[i - 6:i + 7].min() and Y[i] < 1500]
    for i in pk:
        e = i + 4
        while e < len(X) - 2 and e < i + 46 and not Y[e] >= Y[e - 3:e + 4].max(): e += 1
        fall = Y[e] - Y[i]; edge = [(X[q], Y[q]) for q in range(i, e + 1)]; back = [(X[i] + (X[e] - X[i]) * (0.10 + 0.62 * t ** 1.5) + (7 if k % 2 else -7) * (1 - t), Y[i] + (fall * 1.25 + 30) * t) for k, t in enumerate(np.linspace(1, 0.12, 9))]; c.shape(edge + back, '#f7a98f', '#8f3f82', math.pi / 2)
    w = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, w, '#3a2468'); y = grid(ALL, H_)[1]; c.grain(w, '#e0705f', 0.75 - (y - hz) / 190); c.grain(w, '#140f33', (y - hz - 90) / 360); turn(2 * hz - cy, w * smooth(H_ + 60, hz + 60, y), True, 0.96); streaks(c, r, 380, hz, cx - 200, 700, ('#f7b98f', '#b9a5e8', '#6a4a9a'), 0.12, 560, 0.8)
    # The shore, firs, and the tent with its lamp lit.
    sh = lambda x: 1905 + 60 * np.sin(np.asarray(x) / 330 + 1.0) + 20 * np.sin(np.asarray(x) / 90); land(c, sh(X), '#0f0b28', '#1a1340', 300); tx, ty = MID + 300, float(sh(MID + 300)) + 8; bloom(c, tx, ty - 60, '#ffb98a', 0.62, 150)
    for x, h in ((-10, 560), (110, 700), (236, 470), (340, 620), (S0 + 20, 760), (S0 + 150, 540), (S0 + 262, 400), (S0 + 360, 300), (ALL - 60, 640), (ALL - 190, 430), (ALL - 290, 300)): fir(c, x, float(sh(x)) + 22, h, '#0f0b28', '#2a1d5a', r)
    c.shape([(tx - 150, ty), (tx - 12, ty - 176), (tx + 60, ty - 4)], '#ffcf9f', '#ef7a55', 1.2, '#0f0b28', 5); c.shape([(tx - 12, ty - 176), (tx + 60, ty - 4), (tx + 176, ty - 20), (tx + 96, ty - 164)], '#c8475a', '#7c2a5c', 0.6, '#0f0b28', 5); c.shape([(tx - 58, ty), (tx - 14, ty - 166), (tx + 6, ty - 2)], '#fff3e2', '#ffc98f', math.pi / 2, '#7c2a5c', 3); c.shape(lined([(tx + 96, ty - 164), (tx + 230, ty + 6)], 3), '#f3a58d')
    c.foiled(fit(c, L['title'], MID, 2060, 1290, 150)); ink(c, fit(c, L['by'], MID, 2178, 560, 44), '#f7d9cf')


def witcher(c, L):
    """A lute, somebody's silver, and the flowers off the road."""
    r = np.random.default_rng(22); x, y = grid(ALL, H_); c.sky([(0.0, '#173a33'), (0.5, '#1f4d42'), (1.0, '#122c2b')]); ln = '#0d1c1e'; q = np.hypot(x - MID, (y - 1360) * 0.9); c.grain(np.ones((H_, ALL), np.float32), '#4f9a7c', 0.74 - q / 900); c.grain(np.ones((H_, ALL), np.float32), '#9fd0a4', 0.44 - q / 760)
    [c.lines([leaf(px + (j % 2) * 75, py, 34, a, 0.32, 0.2) for a in (0.8, 2.34, 3.94, 5.5)], '#2c6352', 0.55) for px in range(20, ALL, 150) for j, py in enumerate(range(40, 640, 95))]
    k, a, cx, cy = 1.0, 0.34, MID - 80, 1560; T = lambda P, sm=True, cl=True: put(bend(P, cl, 14) if sm else P, cx, cy, k, a)
    body = T([(0, -330), (70, -270), (170, -150), (262, 20), (300, 190), (268, 350), (160, 462), (0, 500), (-160, 462), (-268, 350), (-300, 190), (-262, 20), (-170, -150), (-70, -270)]); c.rgb *= (1 - 0.45 * blur(c.mask([body + [40, 46]]), 26))[..., None]
    c.shape(body, '#d9824f', '#a94f2c', 0.5, ln, 7, 0.35); bm = c.mask([body]); c.raised(bm, 0.006, 11); grain_ = np.abs(((((x - cx) * math.cos(a) + (y - cy) * math.sin(a)) / 17 + 1.2 * noise(ALL, H_, 220, 3, 4)) % 1) - 0.5) * 2; over(c.rgb, '#8a3a20', bm * smooth(0.82, 1.0, grain_) * 0.45); c.lines([rim(T([(p[0] * 0.90, p[1] * 0.90 + 10) for p in [(0, -330), (70, -270), (170, -150), (262, 20), (300, 190), (268, 350), (160, 462), (0, 500), (-160, 462), (-268, 350), (-300, 190), (-262, 20), (-170, -150), (-70, -270)]]), 7)], '#f3d9bd')
    hx, hy = T([(0, 70), (0, 0)], False)[0]; c.shape(oval(hx, hy, 118 * k, n=90), '#3a1a16', line=ln, wide=5); c.leafed([rim(oval(hx, hy, 118 * k - 9, n=90), 8)] + [rim(oval(hx + math.cos(t) * 58, hy + math.sin(t) * 58, 58, n=50), 6) for t in np.arange(8) * TAU / 8] + [star(hx, hy, 46, 8, 0.5)]); c.leafed([star(hx + math.cos(t) * 148 * k, hy + math.sin(t) * 148 * k, 12, 4, 0.4) for t in np.arange(18) * TAU / 18])
    c.shape(T([(-46, -300), (46, -300), (40, -880), (-40, -880)], False), '#4a2320', '#7a3a2a', 0, ln, 6); [c.leafed([lined(T([(-44, -340 - i * (76 - i * 3.6)), (44, -340 - i * (76 - i * 3.6))], False, False), 6)]) for i in range(8)]; c.shape(T([(-44, -874), (44, -874), (30, -930), (-200, -1010), (-232, -964), (-96, -900)], False), '#7a3a2a', '#4a2320', 0.4, ln, 6)
    for i in range(4): p = T([(-196 + i * 48, -1000 + i * 18), (-210 + i * 48, -1056 + i * 18), (-152 + i * 48, -900 + i * 20)], False); c.shape(lined([p[0], p[1]], 9, 12), '#e9ddcf', line=ln, wide=3); c.shape(oval(*p[1], 17, 12, n=20), '#e9ddcf', line=ln, wide=3)
    br = T([(-118, 330), (118, 330), (126, 352), (112, 372), (-112, 372), (-126, 352)], False); c.shape(br, '#4a2320', line=ln, wide=5); c.leafed([lined(T([((i - 2.5) * 36, 344), ((i - 2.5) * 13, -884)], False, False), 4.2, 3) for i in range(6)])
    # A ribbon tied at its neck.
    n0 = T([(0, -330), (0, 0)], False)[0]
    for s, l in ((-1, 1.0), (1, 0.85)): c.shape(bend([n0, n0 + [s * 90, -70 * l], n0 + [s * 170 * l, -40], n0 + [s * 150 * l, 40], n0 + [s * 60, 34]], True, 12), '#c23a4a', '#8a1f38', math.pi / 2, ln, 5, 0.3); P = bend([n0 + [s * 8, 10], n0 + [s * 70, 130], n0 + [s * 40, 250 * l], n0 + [s * 120, 380 * l]], n=14); c.shape(lined(P, 34, 46), '#c23a4a', '#8a1f38', math.pi / 2, ln, 5)
    c.shape(oval(*n0, 34, 30, n=30), '#d9535c', '#a02a40', math.pi / 2, ln, 5, 0.3)
    # Coins, turning as they fall.
    for i, (px, py, R, f) in enumerate(((MID - 560, 690, 74, 0.9), (MID - 390, 850, 60, 0.45), (MID - 640, 930, 56, 0.7), (MID + 560, 900, 66, 0.95), (MID + 600, 1130, 70, 0.4), (MID + 470, 1290, 54, 0.8), (MID - 560, 1150, 62, 0.95), (MID + 330, 780, 50, 0.6), (120, 760, 60, 0.8), (300, 1010, 66, 0.5), (190, 1300, 56, 0.95), (MID + 640, 1420, 58, 0.9))):
        t = r.random() * 3; O = lambda q: put(oval(0, 0, R * q, R * q * f, n=70), px, py, 1, t); E_ = put(oval(0, 0, R, R * f, n=70), px + 7, py + 11, 1, t); c.shape(E_, '#5f7480', line=ln, wide=5); m = c.mask([O(1)]); c.foiled(m); c.raised(m, 0.003, 4); c.lines([rim(O(0.98), 4), rim(O(0.80), 3)], '#4a5f6e'); c.lines([put(z * [1, f], px, py, 1, t) for z in [star(0, 0, R * 0.52, (8, 5, 6)[i % 3], 0.45)]], '#4a5f6e')
    # Thistles and road flowers below, closing over the spine.
    for i in range(150): px = r.random() * ALL; py = 1990 + r.random() * 230; c.lines([leaf(px, py, 120 + 90 * r.random(), -math.pi / 2 + r.normal() * 0.35, 0.12, 0.3, 1 if r.random() < 0.5 else -1)], ('#2c6a52', '#4f9a6e', '#1c4a40', '#86c08c')[i % 4])
    def thistle(px, py, h, lean): P = bend([(px, py), (px + lean * 0.4, py - h * 0.5), (px + lean, py - h)], n=10); c.shape(lined(P, 11, 7), '#4f8a5f', line=ln, wide=3); X_, Y_ = P[-1]; [c.green(*P[j], 92, (-0.5 if s > 0 else math.pi + 0.5), '#5f9a6e', s, 0.26, ln) for j in (5, 9, 13) for s in (-1, 1)]; [c.shape(leaf(X_, Y_ - 20, 96 + 16 * r.random(), -math.pi / 2 + t, 0.10, 0.1), ('#a86ad0', '#d9a5ee', '#8447b0')[j % 3], line=ln, wide=1.6) for j, t in enumerate(np.linspace(-0.95, 0.95, 21))]; c.shape(bend([(X_ - 44, Y_ - 26), (X_ - 40, Y_ + 26), (X_, Y_ + 46), (X_ + 40, Y_ + 26), (X_ + 44, Y_ - 26), (X_, Y_ - 40)], True, 8), '#6fae7c', '#3a7a58', math.pi / 2, ln, 4, 0.4); c.lines([lined([(X_ - 34 + i * 14 + d * 13, Y_ - 22 + d * 20), (X_ - 24 + i * 14 - d * 4, Y_ + 22 - d * 8)], 2) for i in range(5) for d in (0, 1)], ln, 0.6)
    for a_ in ((MID - 690, 2140, 420, -30), (MID - 520, 2180, 300, 40), (MID + 640, 2150, 470, 30), (MID + 500, 2190, 330, -30), (110, 2160, 430, 30), (330, 2180, 520, -30)): thistle(*a_)
    for i, (px, py, R) in enumerate(((MID - 600, 2040, 60), (MID - 400, 2030, 48), (MID + 420, 2030, 54), (MID + 580, 1990, 44), (MID - 280, 2050, 42), (MID + 300, 2055, 46), (210, 2030, 56), (30, 2050, 48), (420, 2060, 46), (MID + 700, 2060, 52))): c.blossom(px, py, R, *(('#ffffff', '#ffffff'), ('#f3b0a0', '#ffe3d6'), ('#cfe0f7', '#ffffff'))[i % 3], ln, i, 6, '#c23a4a')
    m = c.mask([rect(-9, 2110, ALL + 9, H_ + 9)]); lay(c, m * smooth(2090, 2150, y), '#0f2526'); c.foiled(fit(c, L['t0'], MID + 10, 180, 1110, 180)); c.foiled(fit(c, L['t1'], MID + 10, 372, 1260, 172)); ink(c, fit(c, L['by'], MID, 2186, 1390, 46), '#eaf3ea')


def northshore(c, L):
    """The mountains across the inlet at night, their runs lit, and the bridge going over."""
    r = np.random.default_rng(23); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#071a30'), (0.28, '#0d3550'), (0.46, '#1a6472'), (0.58, '#4fa39a')]); hz = 1440
    # Northern lights over it, in hanging folds.
    for k, (col, y0, h, s) in enumerate((('#2fae94', 560, 520, 0.0), ('#7fe0b8', 430, 430, 2.0), ('#9a7fd6', 300, 330, 4.1))):
        fold = y0 + 110 * np.sin(x / 330 + s) + 48 * np.sin(x / 118 + s * 2.3); t = (fold - y) / h; ray = 0.62 + 0.38 * np.sin(x / 13.0 + 5 * np.sin(x / 97 + s)); c.grain(full * (t > -0.02), col, (0.86 - t * 0.95) * ray * (0.7 + 0.3 * np.sin(x / 210 + s)))
    stars(c, r, 210, 1000, None, 15)
    for base, amp, col, to, s in ((1130, 230, '#1f5f70', '#4fa39a', 4), (1210, 270, '#123f55', '#1f6a76', 11)): land(c, base - 40 + rough(s, amp, (360, 0.75), (130, 0.3), (46, 0.12), (15, 0.05)), col, to, 330, 0.8)
    Y = 1190 - 270 * np.exp(-((X - (MID + 90)) / 330) ** 2) - 200 * np.exp(-((X - (MID + 640)) / 230) ** 2) - 170 * np.exp(-((X - 60) / 240) ** 2) + rough(17, 60, (150, 0.7), (50, 0.35), (16, 0.16)); land(c, Y, '#0a2a40', '#0d3a50', 330)
    top = lambda q: float(np.interp(q, X, Y))
    # Ski runs: beads of light down the slopes, and what they light of the snow.
    for px, run in ((MID + 60, [(0, 20), (-34, 90), (-110, 150), (-120, 220), (-200, 290)]), (MID + 96, [(0, 26), (40, 100), (20, 170), (90, 240), (110, 300)]), (MID + 600, [(0, 40), (-30, 110), (10, 170), (-60, 240)]), (MID + 660, [(0, 26), (50, 90), (30, 160), (90, 220)]), (70, [(0, 24), (50, 90), (40, 160), (120, 230)])):
        P = bend([(px + a, top(px) + b) for a, b in run], n=16); q = c.mask([lined(P, 3, 24)]); c.grain(blur(q, 9), '#5fb0b4', 0.80 * np.ones_like(q)); c.grain(blur(q, 2), '#dff6f2', 0.50 * np.ones_like(q)); s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
        for d in np.arange(0, s_[-1], 24): u = d / s_[-1]; c.leafed([oval(np.interp(d, s_, P[:, 0]) + 8 + 22 * u, np.interp(d, s_, P[:, 1]), 5.5, n=10)])
    # The town along the water, window by window, with all of it again below.
    w = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, w, '#0a2f48'); c.grain(w, '#2f8a8e', 0.72 - (y - hz) / 300); c.grain(w, '#061527', (y - hz - 130) / 430); lamp = ('#fff0dc', '#ff9f8a', '#8fe6e0', '#ffffff', '#f7c3d3'); px = -10.0
    while px < ALL + 10:
        b = 26 + r.random() * 60; h = 26 + r.random() ** 2.2 * 190; c.shape(rect(px, hz - h, px + b, hz + 3), '#08203a', '#123f5a', -math.pi / 2)
        for i in range(int(b / 15)):
            for j in range(int(h / 19)):
                if r.random() < 0.55: c.shape(rect(px + 5 + i * 15, hz - h + 8 + j * 19, px + 12 + i * 15, hz - h + 18 + j * 19), lamp[int(r.integers(5))])
        if r.random() < 0.85: l = 120 + r.random() * 380; col = lamp[int(r.integers(5))]; qx = px + b / 2; [c.shape(bend([(qx - q, yy), (qx, yy - 3), (qx + q, yy), (qx, yy + 3)], True, 4), col, alpha=0.85 * (1 - (yy - hz) / (l + 60))) for yy in np.arange(hz + 10, hz + l, 11) for q in [(5 + 16 * r.random()) * (1 + (yy - hz) / 240)]]
        px += b + r.random() * 14
    streaks(c, r, 420, hz, MID, 760, ('#1f6a7a', '#0d4058', '#3f9a9c'), 0.10, 560, 0.9)
    # The bridge, tower to tower over the spine and out.
    deck = lambda q: 1392 - 46 * math.cos((q - (S0 + 60)) / 900); tw = (S0 - 400, S0 + 300); dk = '#06182c'
    for t in tw: d = deck(t); [c.shape([(t + s * 26 - 9, d - 420), (t + s * 26 + 9, d - 420), (t + s * 38 + 11, hz + 44), (t + s * 38 - 11, hz + 44)], dk, line='#5fc0ba', wide=2.4) for s in (-1, 1)]; [c.shape(rect(t - 34, d - q, t + 34, d - q + 16), dk) for q in (412, 270, 130)]; c.shape(oval(t, d - 432, 9, n=14), '#ff8f7a')
    cab = lambda q: deck(q) - 24 - 388 * min(((q - (tw[0] + tw[1]) / 2) / ((tw[1] - tw[0]) / 2)) ** 2, 1) if tw[0] <= q <= tw[1] else deck(q) - 412 * max(0, 1 - min(abs(q - tw[0]), abs(q - tw[1])) / 520) ** 1.5
    xs = np.arange(-20, ALL + 21, 8.0); xs = xs[xs < tw[1] + 520]; c.shape(np.concatenate([[(q, deck(q) - 8) for q in xs], [(q, deck(q) + 13) for q in xs[::-1]]]), dk, line='#5fc0ba', wide=2); c.lines([lined([(q, cab(q)), (q, deck(q) - 6)], 2.2) for q in xs[::4]], '#3f8a94'); c.leafed([oval(q, cab(q), 6.4, n=10) for q in xs[::4]]); c.lines([oval(q, deck(q) - 14, 4.4, n=9) for q in xs[::7]], '#fff0dc')
    m = np.exp(-((y - 1995) / 235) ** 4) * np.exp(-((x - MID) / 700) ** 6); over(c.rgb, '#061527', m * 0.60); c.metal *= 1 - m * 0.9; c.foil *= 1 - m * 0.9; c.foiled(fit(c, L['t0'], MID, 1890, 1250, 170)); c.foiled(fit(c, L['t1'], MID, 2060, 780, 150)); ink(c, fit(c, L['by'], MID, 2182, 260, 48), '#dff3ee')


def tube(P, w):
    """The two sides of a pipe along a line, as wide as w says at each point."""
    d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([-d[:, 1], d[:, 0]], 1) * w[:, None]; return np.concatenate([P + N, (P - N)[::-1]]), N


def careless(c, L):
    """A silver saxophone by a window with its blinds down, a rose left in it."""
    r = np.random.default_rng(24); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#2a0f3a'), (0.45, '#5e1748'), (1.0, '#2b0c30')]); ln = '#1c0826'
    # The street's light through the blinds, slanting over the wall.
    u = (x * 0.30 + y); band = smooth(0.0, 0.10, np.abs(((u / 132) % 1) - 0.5) * 2 - 0.42); box = smooth(0, 60, x - (S0 - 60) - (y - 300) * -0.16) * smooth(0, 60, (ALL - 60) - x - (y - 1500) * 0.16) * smooth(0, 40, u - 860) * smooth(0, 40, 2380 - u); c.grain(band * box, '#f0527c', 0.92 - np.hypot(x - MID - 120, y - 1050) / 1300); c.grain(band * box, '#ffb39a', 0.62 - np.hypot(x - MID - 160, y - 960) / 900)
    ox, oy, k = MID + 20, 1090, 0.95; T = lambda P, n=16, cl=False: put(bend(P, cl, n), ox, oy, k, 0.10); low = T([(-300, -560), (-262, -640), (-170, -668), (-92, -610), (-66, -500), (-40, -200), (-10, 180), (14, 470), (80, 640), (220, 690), (350, 610), (390, 450), (392, 250), (420, 90), (500, -40)], 20); n = len(low); s = np.linspace(0, 1, n); w = np.interp(s, [0, 0.10, 0.24, 0.30, 0.62, 0.74, 0.86, 0.93, 1.0], [15, 20, 26, 34, 74, 86, 96, 124, 215])
    out, N = tube(low, w); c.rgb *= (1 - 0.5 * blur(c.mask([out + [48, 52]]), 28))[..., None]; m = c.mask([out]); c.shape(out, '#8fa0b4', line=ln, wide=9); c.foiled(m * smooth(0, 6, blur(m, 3) * 12 - 6)); c.raised(m, 0.0072, 12)
    # The shade down one side, lines cut along it, and a bright line down the other.
    shade = np.concatenate([low - N * 0.98, (low - N * (0.30 + 0.10 * np.sin(s * 9))[:, None])[::-1]]); sm = c.mask([shade]); over(c.rgb, '#6f7ba6', sm * 0.62); c.metal *= 1 - 0.35 * sm
    for v, wd in ((0.86, 5.5), (0.70, 4.2), (0.54, 3)): c.shape(lined(low[6:-4] - N[6:-4] * v, 1, 1, wd), '#3f3a62', alpha=0.85)
    c.shape(lined(low[8:-12] + N[8:-12] * 0.55, 2, 2, 8), '#ffffff'); mouth = put(oval(0, 0, 214, 74, n=120), *(low[-1]), 1, math.atan2(*(low[-1] - low[-3])[::-1]) + math.pi / 2); c.shape(mouth, '#2a1238', '#6a3a62', 0.4, ln, 8); c.leafed([rim(swell(mouth, 3), 13)])
    # Keys: cups on their posts, the long rods between.
    side = lambda i, v: low[i] + N[i] * v
    rod = np.stack([low[i] - N[i] * 0.0 + (N[i] / np.linalg.norm(N[i])) * (w[i] + 26) for i in range(int(0.27 * n), int(0.70 * n))]); c.shape(lined(rod, 13), '#c9d3e0', line=ln, wide=4); rod2 = np.stack([low[i] - (N[i] / np.linalg.norm(N[i])) * (w[i] + 22) for i in range(int(0.34 * n), int(0.66 * n))]); c.shape(lined(rod2, 11), '#c9d3e0', line=ln, wide=4)
    for j, t in enumerate(np.linspace(0.30, 0.68, 9)): i = int(t * n); R = 25 + 34 * (t - 0.30) / 0.38; p = side(i, 0.12); c.shape(oval(*p, R + 7, n=50), '#6f7c98', line=ln, wide=5); q = c.mask([oval(*p, R, n=50)]); c.foiled(q, (0.95, 0.96, 0.98), 0.13); c.lines([rim(oval(*p, R * 0.70, n=40), 3.4)], '#59608a'); c.shape(oval(*p, R * 0.42, n=30), '#f7e9ee', '#c9b3c8', math.pi / 2, '#59608a', 3); c.shape(lined([side(i, 0.95), side(i, 1.0) + (N[i] / np.linalg.norm(N[i])) * 26], 9), '#c9d3e0', line=ln, wide=3)
    for t, R in ((0.80, 58), (0.885, 66)): i = int(t * n); p = side(i, 0.1); c.shape(oval(*p, R + 8, n=60), '#6f7c98', line=ln, wide=5); c.foiled(c.mask([oval(*p, R, n=60)]), (0.95, 0.96, 0.98), 0.13); c.lines([rim(oval(*p, R * f, n=60), 3.4) for f in (0.78, 0.36)], '#59608a')
    mp = tube(low[:14], np.linspace(17, 25, 14))[0]; c.shape(mp, '#1c1024', '#4a3a5a', 0, ln, 5); c.leafed([lined([low[9] - N[9] * 1.35, low[9] + N[9] * 1.35], 12)])
    # The rose, its stem down the bell; petals and a line of sound going away over the spine.
    rx, ry = low[-1] + [20, -150]; c.shape(lined(bend([low[-1] + [0, 10], low[-1] + [4, -70], (rx, ry + 60)]), 13, 11), '#3f7a5a', line=ln, wide=4); [c.green(low[-1][0] + 4, low[-1][1] - 40 - 30 * i, 130, a, '#4f9a70', s, 0.34, ln) for i, (a, s) in enumerate(((-0.5, 1), (math.pi + 0.55, -1)))]; c.rose(rx, ry, 128, '#d81f4c', '#ff9fae', '#4a0a22', 0.3)
    for px, py, a, z in ((MID + 640, 1500, 0.4, 62), (MID + 560, 1750, 2.0, 54), (MID - 520, 1720, 3.6, 58), (MID - 620, 1470, 5.0, 46), (330, 1690, 1.0, 58), (150, 1420, 2.6, 50)): c.shape(put(bend([(0, 0), (0.7, -0.55), (1.35, -0.42), (1.5, 0), (1.35, 0.42), (0.7, 0.55)], True), px, py, z, a), '#d81f4c', '#ff8fa0', a, '#4a0a22', 4, 0.4)
    for j in range(5): c.leafed([lined(bend([(ox - 330 - j * 5, oy - 540 + j * 26), (S0 + 190, 500 + j * 26), (S0 - 60, 660 + j * 24), (S0 - 300, 470 + j * 26), (-30, 620 + j * 26)], n=30), 3, 2, 4.4)])
    for px, py, h, fl in ((S0 + 250, 470, 120, 1), (S0 - 60, 640, 130, 2), (S0 - 270, 520, 118, 1)): c.shape(put(oval(0, 0, 32, 23, n=30), px, py + 40, 1, -0.4), '#ffd9e0'); c.shape(rect(px + 24, py - h + 40, px + 31, py + 34), '#ffd9e0'); fl == 1 and c.shape(bend([(px + 28, py - h + 40), (px + 74, py - h + 86), (px + 56, py - h + 130), (px + 60, py - h + 92), (px + 28, py - h + 74)], True), '#ffd9e0'); fl == 2 and [c.shape(put(oval(0, 0, 32, 23, n=30), px + 110, py + 22, 1, -0.4), '#ffd9e0'), c.shape(rect(px + 134, py - h + 22, px + 141, py + 16), '#ffd9e0'), c.shape([(px + 24, py - h + 40), (px + 141, py - h + 22), (px + 141, py - h + 48), (px + 24, py - h + 66)], '#ffd9e0')]
    c.foiled(fit(c, L['t0'], MID - 210, 250, 980, 250)); c.foiled(fit(c, L['t1'], MID - 90, 2010, 980, 260)); ink(c, fit(c, L['by'], MID, 2186, 1080, 46), '#ffdfe6')


def lighthouse(c, L):
    """A light going round over the sea, and one small boat not found yet."""
    r = np.random.default_rng(25); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#1b2148'), (0.30, '#3f3f78'), (0.52, '#9a5f8c'), (0.66, '#ee9a8c')]); ln = '#12152f'; hz = 1500; lx, ly = MID - 420, 800
    stars(c, r, 170, 900, None, 15)
    for i, (cy, h, col, to) in enumerate(((1230, 60, '#c77f94', '#f3b0a0'), (1330, 80, '#8f5a8c', '#d98a94'))): m, d = land(c, cy + 60 * np.sin(X / 260 + i * 2) + 26 * np.abs(np.sin(X / 84 + i)), col, to, 260)
    # The beams, both ways.
    for sgn, far in ((1, 1750), (-1, 1200)): B = [(lx + sgn * 34, ly - 14), (lx + sgn * far, ly - 60 - 250), (lx + sgn * far, ly - 60 + 330), (lx + sgn * 34, ly + 14)]; m = blur(c.mask([B]), 3); q = np.abs(x - lx); c.grain(m, '#fff0dc', 1.02 - q / (far * 0.92)); over(c.rgb, '#fff6ea', m * smooth(520, 0, q) * 0.75)
    w = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, w, '#3a3f7c'); c.grain(w, '#ee9a8c', 0.72 - (y - hz) / 210); c.grain(w, '#171c44', (y - hz - 120) / 420)
    # Seas in rows of scales, each crest with its line of silver.
    for j in range(12):
        yy = hz + 30 + j * (30 + j * 5.2); s = 60 + j * 17; off = (j % 2) * s * 0.5 + r.random() * 20
        for i in range(int(ALL / s) + 3):
            px = i * s - s + off; A = bend([(px, yy + s * 0.30), (px + s * 0.5, yy - s * 0.12 * (0.8 + 0.4 * r.random())), (px + s, yy + s * 0.30)], n=12); c.shape(np.concatenate([A, [(px + s, yy + s * 0.9), (px, yy + s * 0.9)]]), mix('#5a5a9a', '#1b2250', j / 11), mix('#3a3f7c', '#12163a', j / 11), math.pi / 2, clip=w); (r.random() < 0.6 and c.leafed([lined(A[3:-3], 1.2, 1.2, 3 + j * 0.42)])) or c.shape(lined(A[2:-2], 1.2, 1.2, 3 + j * 0.4), '#c9a5c8', alpha=0.7)
    # The rock and the tower.
    rock = bend([(-30, 1500), (120, 1440), (S0 - 60, 1400), (S0 + 120, 1370), (lx - 150, 1352), (lx + 130, 1350), (lx + 260, 1420), (lx + 330, 1530), (lx + 440, 1600), (lx + 470, 1690), (lx + 260, 1730), (S0, 1760), (-30, 1770)], True, 12); c.shape(rock, '#4a3f6c', '#1b1c40', math.pi / 2, ln, 6); rm = c.mask([rock]); c.grain(rm, '#ee9a8c', 0.75 - (y - 1350) / 110)
    for _ in range(70): a, b = r.random() * (lx + 400), 1420 + r.random() * 300; c.shape(bend([(a, b), (a + 30 + 50 * r.random(), b - 12), (a + 70 + 60 * r.random(), b + 26)]).tolist() + [(a + 40, b + 22)], '#1b1c40' if r.random() < 0.6 else '#7a5a86', alpha=0.75, clip=rm)
    for i in range(int(lx + 470)): i % 22 or c.shape(oval(i, 1752 + 14 * math.sin(i / 40) - max(0, i - lx - 250) * 0.32, 15 + 9 * r.random(), n=18), '#fff0ea', alpha=0.95)
    A = lambda v, t: lx + v * (108 - 46 * t); H0, H1 = 1364, ly + 74
    side = [(A(-1, 0), H0), (A(-1, 1), H1), (A(1, 1), H1), (A(1, 0), H0)]; c.shape(side, '#fff3ea', '#e9cfd3', 0, ln, 6); tm = c.mask([side])
    for t0, t1 in ((0.16, 0.36), (0.56, 0.76)): f = lambda v, t: (A(v, t), H0 + (H1 - H0) * t + 9 * (1 - v * v)); c.shape([f(v, t0) for v in np.linspace(-1, 1, 14)] + [f(v, t1) for v in np.linspace(1, -1, 14)], '#d8485a', '#a82a48', 0, ln, 4)
    c.grain(tm, '#5a4a86', (x - lx + 10) / 150); c.raised(tm, 0.0045, 8)
    for t, z in ((0.10, 1.2), (0.46, 0.9), (0.86, 0.8)): q = H0 + (H1 - H0) * t; c.shape(bend([(lx - 20 * z, q + 34 * z), (lx - 20 * z, q - 12 * z), (lx, q - 34 * z), (lx + 20 * z, q - 12 * z), (lx + 20 * z, q + 34 * z)], n=5), '#ffd9a8' if t < 0.8 else '#2a2550', line=ln, wide=4)
    c.shape(rect(lx - 92, H1 - 14, lx + 92, H1 + 8, 5), '#2a2550', line=ln, wide=4); [c.lines([lined([(lx + a, H1 - 14), (lx + a, H1 - 54)], 5)], '#2a2550') for a in range(-84, 90, 24)]; c.lines([lined([(lx - 88, H1 - 54), (lx + 88, H1 - 54)], 6)], '#2a2550'); c.shape(rect(lx - 46, ly - 52, lx + 46, H1 - 12), '#fff6e0', '#ffd9a8', math.pi / 2, ln, 5); [c.lines([lined([(lx + a, ly - 52), (lx + a, H1 - 14)], 4)], ln) for a in (-16, 16)]; bloom(c, lx, ly, '#fffaf0', 0.80, 90); c.shape(bend([(lx - 62, ly - 50), (lx - 44, ly - 92), (lx, ly - 122), (lx + 44, ly - 92), (lx + 62, ly - 50)], n=8), '#d8485a', '#8a1f40', 0, ln, 5); c.shape(oval(lx, ly - 130, 11, n=16), '#d8485a', line=ln, wide=4)
    # Its keeper's house, and the boat with a lamp in it.
    q = lx + 118; c.shape(rect(q - 6, 1268, q + 128, 1366), '#f3dcd6', '#c9a5b4', 0, ln, 5); c.shape([(q - 22, 1272), (q + 20, 1206), (q + 104, 1206), (q + 146, 1272)], '#8a2f50', '#5a1f44', 0, ln, 5); c.shape(rect(q + 20, 1294, q + 48, 1330), '#ffd9a8', line=ln, wide=4); c.shape(rect(q + 76, 1294, q + 104, 1366), '#5a1f44', line=ln, wide=4)
    bx, by = MID + 390, 1716; bloom(c, bx + 18, by - 84, '#ffcf9f', 0.62, 110); c.shape(bend([(bx - 170, by - 40), (bx - 60, by - 22), (bx + 70, by - 24), (bx + 176, by - 52), (bx + 120, by + 34), (bx - 110, by + 36)], True, 10), '#c8475a', '#6a1f48', math.pi / 2, ln, 6, 0.3); c.shape(lined([(bx - 150, by + 60), (bx + 20, by - 40)], 9, 7), '#f3dcd6', line=ln, wide=3)
    c.shape(bend([(bx - 74, by - 28), (bx - 78, by - 108), (bx - 46, by - 142), (bx - 12, by - 112), (bx - 4, by - 26)], True, 8), '#2a2f68', '#5a4a86', 0, ln, 5); c.shape(oval(bx - 42, by - 166, 27, n=30), '#f3cdbf', line=ln, wide=4); c.shape(bend([(bx - 74, by - 168), (bx - 60, by - 200), (bx - 26, by - 202), (bx - 10, by - 172), (bx - 42, by - 182)], True, 6), '#d8485a', line=ln, wide=4); c.shape(lined([(bx - 24, by - 108), (bx + 18, by - 116)], 15, 11), '#2a2f68', line=ln, wide=4); c.lines([lined([(bx + 18, by - 118), (bx + 18, by - 100)], 4)], ln); c.shape(rect(bx + 4, by - 100, bx + 32, by - 62, 6), '#fff3d9', '#ffc98f', math.pi / 2, ln, 4)
    streaks(c, r, 34, by + 40, bx + 10, 60, ('#ffd9b0',), 0.0, 170, 0.5)
    c.foiled(fit(c, L['t0'], MID + 40, 250, 1120, 250)); c.foiled(fit(c, L['t1'], MID + 40, 520, 1000, 235)); m = np.exp(-((y - 2160) / 70) ** 4); over(c.rgb, '#12163a', m * 0.72); c.metal *= 1 - m; c.foil *= 1 - m; ink(c, fit(c, L['by'], MID, 2160, 620, 54), '#ffe9e2')


def elise(c, L):
    """A letter with her name on it, sealed, laid in flowers."""
    r = np.random.default_rng(26); x, y = grid(ALL, H_); c.sky([(0.0, '#9fc3bd'), (0.5, '#b9d6cb'), (1.0, '#8fb6b4')]); ln = '#23404a'
    [c.lines([star(px + (j % 2) * 60, py, 9, 4, 0.35)], '#dff0e6', 0.8) for px in range(30, ALL, 120) for j, py in enumerate(range(40, H_, 105))]
    cx, cy, w, h, a = MID, 1120, 1120, 740, -0.07; T = lambda P: put(np.asarray(P, np.float32), cx, cy, 1, a); W2, H2 = w / 2, h / 2
    # The wreath behind it: green first, then the small flowers, then the roses.
    ring = lambda t, k=1.0: (cx + math.cos(t) * 640 * k, cy + math.sin(t) * 800 * k)
    for i in range(150): t = i / 150 * TAU + r.normal() * 0.03; p = ring(t, 0.90 + 0.20 * r.random()); c.green(*p, 130 + 80 * r.random(), t + (0.9 if i % 2 else -0.7) + r.normal() * 0.3, ('#4f8a6c', '#6faa84', '#2f6a5c', '#8fc09a')[i % 4], 1 if i % 2 else -1, 0.34, ln)
    for i in range(20):
        t = i / 20 * TAU + 0.1; p0 = np.array(ring(t, 1.0)); d = np.array([math.cos(t + 0.5), math.sin(t + 0.5)]); P = bend([p0, p0 + d * 110 + [0, -20], p0 + d * 210 + [0, 26]], n=10); c.shape(lined(P, 5, 3), '#3f7a5c'); [c.shape(bend([(q[0] - 15, q[1] + 30), (q[0] - 13, q[1] + 6), (q[0], q[1] - 3), (q[0] + 13, q[1] + 6), (q[0] + 15, q[1] + 30), (q[0], q[1] + 22)], True, 5), '#ffffff', '#dfeee4', math.pi / 2, ln, 2.4) for q in P[4::3]]
    for i in range(26): t = i / 26 * TAU + 0.05; c.blossom(*ring(t, 0.93 + 0.16 * ((i * 0.618) % 1)), 40 + 16 * r.random(), *(('#ffffff', '#ffffff'), ('#c3b3e6', '#efe6ff'), ('#f7c9b4', '#fff0e6'))[i % 3], ln, i, 5, '#d9607a')
    for t, R in ((0.55, 120), (0.95, 92), (2.25, 128), (2.65, 90), (3.85, 118), (4.25, 86), (5.45, 126), (5.85, 88), (1.57, 104), (4.75, 96)): c.rose(*ring(t, 1.0), R, *(('#d9476b', '#ffc3cf'), ('#f0a08f', '#ffe6da'))[int(t * 10) % 2], '#5a1a34', t)
    # More of the same over the spine.
    for i, py in enumerate(range(60, H_, 128)): px = S0 * 0.30 + 110 * math.sin(i * 1.1); [c.green(px, py, 150, a_, ('#4f8a6c', '#8fc09a')[i % 2], s, 0.34, ln) for a_, s in ((0.4, 1), (math.pi - 0.5, -1), (-0.6, -1))]; c.rose(px, py, 66, '#d9476b', '#ffc3cf', '#5a1a34', i) if i % 3 == 0 else c.blossom(px, py, 42, '#ffffff', '#ffffff', ln, i, 5, '#d9607a')
    E = T(rect(-W2, -H2, W2, H2, 10)); c.rgb *= (1 - 0.40 * blur(c.mask([E + [22, 34]]), 22))[..., None]; m = c.mask([E]); lay(c, m, '#fff7ec'); c.shape(E, '#fff9f0', '#f0e2d2', math.pi / 2, ln, 6); c.raised(m, 0.0050, 8)
    c.lines([lined(T(P), 4) for P in ([(-W2 + 8, H2 - 8), (-60, 10)], [(W2 - 8, H2 - 8), (60, 10)])], '#c9b3a0'); fl = T([(-W2 + 5, -H2 + 5), (W2 - 5, -H2 + 5), (70, -20), (0, 12), (-70, -20)]); c.rgb *= (1 - 0.16 * blur(c.mask([fl + [0, 14]]), 9) * m)[..., None]; c.shape(fl, '#fffaf2', '#f3e6d6', math.pi / 2, '#a98f80', 4)
    # A border of small leaves, and the seal.
    c.lines([leaf(*T([(px, sy * (H2 - 34))])[0], 26, a + d, 0.34, 0.2) for sy in (1,) for px in np.arange(-W2 + 60, W2 - 40, 44) for d in (-0.5, math.pi + 0.5)], '#7fae98')
    sx, sy = T([(0, -6), (0, 0)])[0]; S = bend([(sx + math.cos(t) * (104 + 11 * math.sin(i * 2.4)), sy + math.sin(t) * (100 + 10 * math.cos(i * 1.7))) for i, t in enumerate(np.arange(16) * TAU / 16)], True, 8); c.rgb *= (1 - 0.35 * blur(c.mask([S + [8, 14]]), 9))[..., None]; c.shape(S, '#c22a48', '#8a1230', math.pi / 2, '#5a0a22', 5, 0.8); c.raised(c.mask([S]), 0.007, 7); c.lines([rim(oval(sx, sy, 74, n=80), 6)], '#7a0f2a'); c.rose(sx, sy, 56, '#b01f3e', '#e8536c', '#6a0a24', 0.2)
    # Her name, and the pen it was written with.
    ink(c, fit(c, L['title'], cx - 8, cy + 212, 800, 250, a), '#23305a')
    qx, qy, qa = cx + 300, cy - 560, 2.30
    P = lambda pts: put(np.asarray(pts, np.float32), qx, qy, 1, qa); q0 = bend([(-70, 0), (150, -96), (420, -112), (640, -40), (560, 10), (300, 44), (100, 34)], True, 14); fm = c.mask([P(q0)]); c.rgb *= (1 - 0.35 * blur(c.mask([P(q0) + [16, 26]]), 14))[..., None]; c.shape(P(q0), '#eef4f6', line=ln, wide=5); c.foiled(fm * smooth(0, 1, blur(fm, 2) * 6 - 4)); [c.shape(lined(P(bend([(80 + i * 17, -2), (120 + i * 17, s * 26), (176 + i * 17, s * (84 - abs(i - 12) * 3))])), 2.6, 1.4), '#5a7a90', clip=fm) for i in range(27) for s in (-1, 1)]; c.shape(lined(P(bend([(-330, 34), (0, 6), (300, -22), (620, -38)])), 13, 3), '#ffffff', line=ln, wide=4); c.shape(P([(-330, 24), (-392, 42), (-330, 44)]), '#23305a', line=ln, wide=3)
    m = c.mask([rect(MID - 520, 2036, MID + 520, 2150, 57)]); lay(c, m, '#23404a'); c.leafed([rim(rect(MID - 508, 2048, MID + 508, 2138, 45), 4)]); ink(c, fit(c, L['by'], MID, 2093, 830, 58), '#fff7ec')


def snowflake(x, y, R, w=2.6, a=0.0):
    S = []
    for i in range(6):
        t = a + i * TAU / 6; d = np.array([math.cos(t), math.sin(t)]); S.append(lined([(x, y), (x + d[0] * R, y + d[1] * R)], w))
        for k, l in ((0.45, 0.34), (0.72, 0.24)): S += [lined([(x + d[0] * R * k, y + d[1] * R * k), (x + d[0] * R * k + math.cos(t + q) * R * l, y + d[1] * R * k + math.sin(t + q) * R * l)], w * 0.9) for q in (-1.0, 1.0)]
    return S


def beanie(c, L):
    """A knitted hat, every stitch of it, and who has found it."""
    r = np.random.default_rng(31); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#1f6f86'), (0.40, '#4f9fae'), (0.72, '#bfe0de')]); ln = '#1c2f45'; cx = MID; yb = 1610
    c.leafed([z for _ in range(46) for R in [20 + 46 * r.random() ** 2] for z in snowflake(r.random() * ALL, r.random() * 1500, R, 2 + R * 0.05, r.random())]); c.lines([oval(r.random() * ALL, r.random() * 1650, 4 + 7 * r.random(), n=10) for _ in range(330)], '#ffffff', 0.9)
    land(c, 1420 + rough(4, 60, (420, 0.8), (140, 0.3)), '#a9d3d8', '#dff0ee', 260)
    for px, h in ((20, 520), (150, 400), (270, 610), (400, 440), (S0 + 10, 540), (S0 + 130, 360), (ALL - 40, 560), (ALL - 170, 400), (ALL - 270, 300)): fir(c, px, 1610 + 30 * r.random(), h, '#2f7a7c', '#1f5a68', r, '#f7fcfb')
    g = 1640 + 40 * np.sin(X / 300 + 0.6); land(c, g, '#f7fcfb', '#cfe6ea', 520, 0.8); sh = np.exp(-((x - cx - 40) / 620) ** 2 - ((y - 1716) / 52) ** 2); c.grain(full, '#6fa9bd', sh * 0.95)
    # The dome: rows of stitches going round it, a pattern counted into them.
    coral, cream, teal, plum = '#e5604f', '#fff3e6', '#1f7f86', '#7a2f56'; rows, cols = 40, 34; Wd = lambda v: 486 * (math.cos(min(v, 1) * math.pi / 2 * 0.985) ** 0.62) + 26; top = 790
    at = lambda th, v: (cx + math.sin(th) * Wd(v), yb - 190 - v * top + 46 * math.cos(th) * (1 - v) ** 0.6); D = [at(-math.pi / 2, v) for v in np.linspace(0, 1, 40)] + [at(math.pi / 2, v) for v in np.linspace(1, 0, 40)] + [at(t, 0) for t in np.linspace(math.pi / 2, -math.pi / 2, 30)]; c.rgb *= (1 - 0.30 * blur(c.mask([np.asarray(D) + [30, 40]]), 28))[..., None]; c.shape(D, '#9a2f38', line=ln, wide=8); dm = c.mask([D]); c.raised(dm, 0.006, 14)
    def colour(i, j):
        if 4 <= j < 6 or 19 <= j < 21: return cream
        if 6 <= j < 19: k, m_ = i % 12 - 6, j - 12; return teal if abs(k) + abs(m_) in (6,) else cream if abs(k) + abs(m_) < 4 and (k + m_) % 2 == 0 else plum if abs(k) + abs(m_) > 6 else coral
        if 25 <= j < 28: return cream if (i + j) % 4 < 2 else teal
        return coral
    for j in range(rows - 1, -1, -1):
        v = j / rows
        for i in range(cols):
            t = (i + 0.5) / cols * math.pi - math.pi / 2; w = math.pi / cols * Wd(v) * max(0.24, math.cos(t)); X_, Y_ = at(t, v); h = top / rows * 1.62; lit = 0.70 + 0.34 * math.cos(t + 0.55) + 0.06 * r.normal() * 0.6; col = tone(colour(i, j), clamp(lit, 0.45, 1.12))
            for s in (-1, 1): c.shape(bend([(X_, Y_ + h * 0.42), (X_ + s * w * 0.12, Y_ + h * 0.05), (X_ + s * w * 0.46, Y_ - h * 0.40), (X_ + s * w * 0.56, Y_ - h * 0.14), (X_ + s * w * 0.30, Y_ + h * 0.26)], True, 4), col, tone(col, 0.72), math.pi / 2, clip=dm)
    # The turned-up edge in ribs, and the pompom, thread by thread.
    for i in range(23):
        t = (i + 0.5) / 23 * math.pi * 0.985 - math.pi / 2 * 0.985; w = 34 * max(0.34, math.cos(t)) + 4; xa = cx + math.sin(t) * 540; up = 40 * math.cos(t); lit = clamp(0.66 + 0.40 * math.cos(t + 0.55), 0.4, 1.1); P = rect(xa - w, yb - 250 + up, xa + w, yb + 26 + up, min(w * 0.9, 30)); c.shape(P, tone(cream, lit), tone('#e9cfc0', lit * 0.86), 0, ln, 4, 0.5); c.lines([lined([(xa - w * 0.62, yb - 226 + up + k * 27), (xa, yb - 212 + up + k * 27), (xa + w * 0.62, yb - 226 + up + k * 27)], 3) for k in range(9)], '#c9a596', 0.7)
    c.raised(c.mask([rect(cx - 560, yb - 250, cx + 560, yb + 66, 40)]), 0.004, 10); px, py, R = cx + 4, yb - 190 - top - 120, 178
    for k in range(1500): a = r.random() * TAU; q = math.sqrt(r.random()); o = np.array([math.cos(a), math.sin(a)]); p = np.array([px, py]) + o * q * R * 0.86; e = p + (o + r.normal(size=2) * 0.42) * (34 + 26 * r.random()); lit = clamp(0.95 - 0.34 * (o @ [0.6, 0.75]) * q - 0.12 * (k < 500), 0.5, 1.1); c.shape(lined([p, e], 7, 3), tone((cream, coral, cream, teal)[int(r.integers(4))], lit))
    c.raised(c.mask([oval(px, py, R, n=60)]), 0.006, 16)
    c.bird(cx + 440, yb + 44, 232, True, '#7a5a50', '#5a4640', '#e5604f', ln); c.bird(cx - 34, py - 268, 200, False, '#5f8fb0', '#2f5f8a', '#fff0e2', ln, sing=True)
    ink(c, fit(c, L['title'], MID, 1930, 1230, 270), '#c23f45'); ink(c, fit(c, L['by'], MID, 2146, 420, 60), '#1c4a5f')


def rain(c, L):
    """One sail out in it, and every drop with its ring."""
    r = np.random.default_rng(32); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#5f8796'), (0.35, '#7fa6ae'), (0.62, '#cfe0dc')]); ln = '#16303f'; hz = 1330
    for base, amp, col, to, s in ((1210, 90, '#9fbfc3', '#cfe0dc', 2), (1270, 80, '#6f98a3', '#a9c6c9', 9)): land(c, base + rough(s, amp, (360, 0.8), (120, 0.3), (40, 0.1)), col, to, 170)
    w = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, w, '#3f7484'); c.grain(w, '#cfe0dc', 0.66 - (y - hz) / 190); c.grain(w, '#173c4e', (y - hz - 160) / 560); streaks(c, r, 420, hz, MID, 860, ('#6fa3ae', '#2a5a6c', '#a9cdd0'), 0.06, 800, 1.1)
    # The boat, leaning, and itself upside down below.
    bx, by, a = MID + 20, 1610, 0.09; T = lambda P, sm=False, m=1: put(bend(P, True, 12) if sm else P, bx, by, 1, a) if m == 1 else np.asarray([(bx + (q[0] - bx) * 1.0, 2 * (by + 40) - q[1]) for q in put(bend(P, True, 12) if sm else P, bx, by, 1, a)], np.float32)
    main_, jib = [(18, -640), (60, -420), (118, -230), (208, -84), (20, -76)], [(-8, -600), (-60, -400), (-130, -210), (-226, -92), (-8, -84)]; hull = [(-290, -44), (-120, -24), (120, -24), (300, -58), (216, 60), (-196, 64)]
    for P, col in ((main_, '#c8553f'), (jib, '#e9ddd0'), (hull, '#16303f')): m = c.mask([T(P, True, -1)]) * w; cut = smooth(-0.35, 0.25, np.sin(y / 7.5 + 2.5 * np.sin(x / 60 + y / 40))); over(c.rgb, col, m * cut * 0.62 * smooth(560, 60, y - by))
    c.shape(T([(-7, -676), (7, -676), (10, -40), (-10, -40)]), '#5a3a34', line=ln, wide=4); c.shape(T(main_, True), '#e8674e', '#b83f3a', 0.2, ln, 6, 0.25); c.shape(T(jib, True), '#fff6ea', '#d9cfc9', math.pi, ln, 6, 0.25); c.raised(c.mask([T(main_, True), T(jib, True)]), 0.0045, 9)
    c.lines([lined(T(P), 3) for P in ([(26, -480), (62, -420)], [(24, -330), (92, -290)], [(24, -190), (150, -170)])], '#8a2a30'); c.lines([lined(T(P), 3) for P in ([(-14, -440), (-54, -410)], [(-14, -280), (-108, -250)])], '#b3a49c'); c.shape(T([(0, -676), (92, -700), (0, -724)]), '#1f7f86', line=ln, wide=4); c.shape(T([(-4, -730), (5, -730), (5, -660), (-4, -660)]), '#5a3a34', line=ln, wide=3)
    c.shape(T(hull, True), '#f3ece2', '#a9b9bd', math.pi / 2, ln, 7, 0.3); c.shape(T([(-262, -12), (-100, 8), (110, 8), (272, -22), (258, 6), (110, 34), (-100, 34), (-246, 14)], True), '#1f7f86', '#125a66', math.pi / 2, ln, 4)
    # Somebody aboard, under an umbrella.
    c.shape(T([(120, -30), (124, -96), (150, -128), (178, -96), (186, -34)], True), '#1f4a5f', '#16303f', 0, ln, 5); c.shape(put(oval(0, 0, 21, n=24), *T([(150, -148), (0, 0)])[0], 1), '#f3cdbf', line=ln, wide=4); c.lines([lined(T([(176, -80), (190, -236)]), 6)], ln); U = [(84, -196), (120, -252), (192, -282), (262, -244), (294, -184)]; dome = np.concatenate([bend(U, n=8), bend([(294, -184), (252, -196), (216, -180), (180, -200), (150, -186), (116, -204), (84, -196)], n=5)]); c.shape(T(dome), '#2f9a9e', '#125a66', 0.4, ln, 5); c.lines([lined(T(bend([(192, -282), (170, -240), (180, -200)])), 3), lined(T(bend([(192, -282), (222, -236), (216, -180)])), 3)], ln)
    # Rings where it falls, and the rain itself, in ink and in silver.
    for _ in range(64):
        u = r.random() ** 0.8; py = hz + 50 + u * 780; px = r.random() * ALL; R = 24 + 96 * u * (0.5 + r.random())
        if abs(px - bx) < 330 and py < by + 110: continue
        S = [rim(oval(px, py, R * q, R * q * 0.27, n=70), 1.6 + 2.6 * u) for q in (1.0, 0.62)]; c.leafed(S) if r.random() < 0.55 else c.lines(S, '#dff0ee', 0.9); c.lines([oval(px, py - 10 - 16 * u, 3 + 3 * u, 6 + 8 * u, n=12)], '#ffffff')
    for i in range(560): px, py = r.random() * (ALL + 300), 520 + r.random() * 1720; l = 46 + 90 * r.random(); P = lined([(px, py), (px - l * 0.26, py + l)], 1.6, 3.6); c.leafed([P]) if i % 3 == 0 else c.shape(P, '#eef7f5', alpha=0.75)
    # The cloud it comes out of, heaped, with the name in it.
    for col, to, base, big in (('#4a7282', '#234a5c', 590, 1.15), ('#8fb0b8', '#4f7888', 480, 1.05), ('#e6f0ee', '#8fb0b8', 372, 1.0)):
        px, m, t = -70.0, c.mask([rect(-9, -9, ALL + 9, base)]), np.zeros((H_, ALL), np.float32)
        while px < ALL + 100: R = big * (90 + 96 * r.random()); cy = base + r.normal() * 20; q = c.mask([oval(px, cy, R, R * 0.92, n=60)]); m = np.maximum(m, q); t = np.where(q > 0.5, np.maximum(t * (y > cy + R * 0.2), clamp((y - cy) / R)), t); px += R * (0.95 + 0.4 * r.random())
        lay(c, m, col); c.grain(m, to, t * 0.86)
    ink(c, fit(c, L['t0'], MID, 150, 820, 175), '#173c4e'); ink(c, fit(c, L['t1'], MID, 366, 1010, 190), '#c8473f'); m = np.exp(-((y - 2166) / 62) ** 4) * np.exp(-((x - MID) / 330) ** 6); lay(c, m * 0.9, '#173c4e'); ink(c, fit(c, L['by'], MID, 2166, 280, 58), '#f3faf8')


def numbered(c, L, x, col, foil=False):
    """His three Ideas are one family: the word small, its number large."""
    for k, y, w, h in (('t0', 196, 560, 104), ('t1', 430, 900, 290)): m = fit(c, L[k], x, y, w, h); c.foiled(m) if foil else ink(c, m, col)


def idea10(c, L):
    """Five stones that have found their balance."""
    r = np.random.default_rng(33); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#d98a78'), (0.34, '#eeb59c'), (0.62, '#f9e3d0')]); ln = '#2a2838'; hz = 1500; sx, sy = MID - 40, 1130
    q = np.hypot(x - sx, y - sy); [c.grain(full, col, 0.96 - q / (980 - i * 160)) for i, col in enumerate(('#f3c3aa', '#fbe0cc', '#fff3e6'))]; disc = c.mask([oval(sx, sy, 470, n=240)]); over(c.rgb, '#d9584a', disc); c.grain(disc, '#f0907a', 0.95 - (y - 660) / 760); c.leafed([rim(oval(sx, sy, 500 + i * 34, n=240), 4 - i * 0.7) for i in range(4)], smooth(hz + 2, hz - 2, y))
    for base, amp, col, to, s in ((1440, 60, '#c98f94', '#eebfae', 3), (1476, 44, '#8a6a86', '#c98f94', 7)): m, _ = land(c, base + rough(s, amp, (420, 0.8), (140, 0.3)), col, to, 90)
    w = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, w, '#5f9aa3'); c.grain(w, '#f9dcc9', 0.80 - (y - hz) / 210); c.grain(w, '#1f5568', (y - hz - 150) / 520); road = w * np.exp(-((x - sx) / 330) ** 2) * smooth(0.0, 0.35, np.sin(y / (6 + np.maximum(y - hz, 0) / 60)) + 0.5 * np.sin(x / 47 + y / 21)); c.grain(road, '#e8705c', 0.95 - (y - hz) / 760); streaks(c, r, 300, hz, sx, 800, ('#8fbfc3', '#2f6f80', '#fff0e2'), 0.10, 700, 1.0)
    # Rings round the lowest stone.
    bx, by = MID - 20, 1880; c.leafed([rim(oval(bx, by + 40, 430 + i * 78, (430 + i * 78) * 0.20, n=200), 5 - i * 0.6) for i in range(6)], w); c.grain(w, '#173f50', 0.92 - np.hypot((x - bx) / 420, (y - by - 60) / 78))
    def stone(cx, cy, a, b, turn, col, to, vein, seed):
        t = np.arange(12) * TAU / 12; rr = np.random.default_rng(seed); P = put(bend([(math.cos(q) * a * (1 + 0.05 * rr.normal()), math.sin(q) * b * (1 + 0.06 * rr.normal()) * (0.93 if math.sin(q) > 0 else 1)) for q in t], True, 12), cx, cy, 1, turn); c.shape(P, col, to, 1.2, ln, 6, 0.45); m = c.mask([P]); c.raised(m, 0.0065, 12); c.grain(m, tone(to, 0.62), clamp((y - cy) / b * 0.62 + (x - cx) / a * 0.30)); c.grain(m, tone(col, 1.5), clamp(0.72 - np.hypot((x - cx + a * 0.36) / a, (y - cy + b * 0.52) / b) * 0.95))
        for k in range(vein): v = -0.45 + 0.9 * (k + 0.5) / vein + 0.1 * rr.normal(); L_ = put(bend([(-a * 1.1, b * v), (-a * 0.4, b * (v + 0.16)), (a * 0.3, b * (v - 0.05)), (a * 1.1, b * (v + 0.2))], n=14), cx, cy, 1, turn); (c.leafed if k == 0 else lambda S, k_: c.lines(S, '#fff3e6', 0.75, k_))([lined(L_, 7, 4, 12)], m)
        c.lines([oval(cx + rr.normal() * a * 0.5, cy + rr.normal() * b * 0.5, 2 + 4 * rr.random(), n=9) for _ in range(60)], tone(to, 0.6), 0.6, m)
    for i, z in enumerate(((bx, by - 60, 400, 150, 0.02, '#5a6f86', '#2f3f58', 2), (bx - 34, by - 288, 290, 112, -0.05, '#c9b3a6', '#8a6f70', 1), (bx + 40, by - 464, 210, 92, 0.06, '#3f6f78', '#1f4552', 2), (bx - 26, by - 622, 156, 78, -0.09, '#e9d9cb', '#b3958c', 1), (bx + 18, by - 748, 104, 60, 0.10, '#8a4f5c', '#5a2f44', 1))): stone(*z, 40 + i)
    c.shape(lined(bend([(bx + 14, by - 800), (bx + 30, by - 880), (bx + 84, by - 940)]), 7, 4), '#2f6a5c', line=ln, wide=3); c.green(bx + 34, by - 884, 104, -2.3, '#4f9a78', -1, 0.40, ln); c.green(bx + 80, by - 936, 110, -0.55, '#6fb08a', 1, 0.40, ln)
    # Reeds, over the spine and at the other edge.
    for i in range(54): px = (r.random() * 420 - 20) if i % 4 else ALL - r.random() * 200; py = 2230 + r.random() * 60; h = 420 + 520 * r.random(); lean = r.normal() * 60 + 30; P = bend([(px, py), (px + lean * 0.3, py - h * 0.5), (px + lean, py - h)], n=12); c.shape(lined(P, 9, 2), ('#1f4a58', '#2f6a6c', '#173a4a')[i % 3]); i % 5 == 0 and c.shape(put(oval(0, 0, 15, 66, n=30), P[-4][0], P[-4][1], 1, math.atan2(lean * 0.5, h * 0.5)), '#7a3f44', '#4a2434', 0, ln, 4)
    numbered(c, L, MID - 120, '#4a2434'); m = np.exp(-((y - 2170) / 62) ** 4) * np.exp(-((x - MID) / 420) ** 6); over(c.rgb, '#173f50', m * 0.8); c.metal *= 1 - m; c.foil *= 1 - m; ink(c, fit(c, L['by'], MID, 2170, 620, 56), '#fff3e6')


def idea22(c, L):
    """Birds on five wires: read them from the left."""
    r = np.random.default_rng(34); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#2f6f86'), (0.30, '#6fa9b0'), (0.55, '#cfd6c6'), (0.74, '#f7c3a4')]); ln = '#1c2438'; sx, sy = MID + 330, 1500; q = np.hypot(x - sx, y - sy); [c.grain(full, col, 0.95 - q / f) for col, f in (('#fbdcc0', 900), ('#fff0dd', 620))]
    disc = c.mask([oval(sx, sy, 300, n=200)]); over(c.rgb, '#ee6f5a', disc); c.grain(disc, '#f7a98a', 1.0 - (y - 1200) / 480); [c.lines([rect(sx - 330, 1560 + i * 52, sx + 330, 1566 + i * 52 + i * 6)], '#f9d3b6', 0.9, disc) for i in range(5)]
    for i in range(5): cy = 660 + i * 170; px = (300, MID + 520, S0 + 90, 160, MID + 640)[i]; [c.shape(bend([(px - w_, cy + k * 26), (px, cy + k * 26 - 13), (px + w_, cy + k * 26), (px, cy + k * 26 + 9)], True, 9), '#f3e6d6', alpha=0.55) for k, w_ in enumerate((190, 280, 220))]
    for base, amp, col, to, s in ((1690, 60, '#8a7f94', '#d9a99c', 5), (1770, 60, '#4f5f7c', '#8a7f94', 12)): land(c, base + rough(s, amp, (380, 0.8), (130, 0.3)), col, to, 150)
    # Roofs, some of them with someone in.
    px = -40.0
    while px < ALL + 30:
        w = 130 + 150 * r.random(); h = 90 + 150 * r.random(); t = 1960 - h; col = ('#2f3f5c', '#26334e', '#384a68')[int(r.integers(3))]; c.shape(rect(px, t, px + w, H_ + 9), col, '#1c2438', math.pi / 2, ln, 4); rk = 50 + 70 * r.random(); c.shape([(px - 14, t + 4), (px + w * 0.5, t - rk), (px + w + 14, t + 4)], ('#a8434c', '#8a3548', '#c2584f')[int(r.integers(3))], '#5a2440', math.pi / 2, ln, 4); c.shape(rect(px + w * 0.68, t - rk * 0.86, px + w * 0.68 + 24, t - 6), '#5a3f50', line=ln, wide=3)
        for i in range(int(w // 56)):
            for j in range(3): lit = r.random() < 0.45; q_ = rect(px + 24 + i * 56, t + 34 + j * 62, px + 50 + i * 56, t + 68 + j * 62, 3); c.shape(q_, '#ffd9a8' if lit else '#47597a', line=ln, wide=3)
        px += w + 4 + 18 * r.random()
    # The poles and the staff between them.
    ys = [930 + i * 122 for i in range(5)]; wire = lambda i, q_: ys[i] + 46 * math.sin((q_ - 250) / (ALL - 250) * math.pi) if q_ > 250 else ys[i] + 30 * math.sin((250 - q_) / 500 * math.pi)
    c.shape(rect(232, 800, 268, H_ + 9), '#5a3f40', '#33242f', 0, ln, 5); [(c.shape(rect(120, yy - 34, 380, yy - 12, 4), '#6f4f4a', '#3f2c34', math.pi / 2, ln, 4), [c.shape(rect(a_ - 9, yy - 56, a_ + 9, yy - 32, 4), '#dfeee9', line=ln, wide=3) for a_ in (140, 250, 360)]) for yy in ys]
    for i in range(5): xs = np.arange(-20, ALL + 21, 24.0); c.shape(lined([(a_, wire(i, a_)) for a_ in xs], 5.5), ln)
    pal = (('#c9584f', '#5a3f58', '#f9d9c0'), ('#3f7f94', '#1f4a68', '#f3e6d6'), ('#e8a08a', '#8a4a58', '#fff3e6'), ('#2f4668', '#1c2c48', '#e9a58f'))
    for n, (a_, i, k, fl) in enumerate(((S0 + 980, 0, 168, 0), (S0 + 620, 1, 166, 0), (S0 + 1300, 1, 168, 1), (S0 + 230, 2, 166, 0), (S0 + 900, 2, 168, 1), (S0 + 480, 3, 166, 1), (S0 + 1350, 3, 168, 0), (S0 + 150, 4, 164, 0), (S0 + 860, 4, 166, 0), (430, 1, 160, 0), (90, 3, 162, 1))): b = pal[n % 4]; c.bird(a_, wire(i, a_) - 0.455 * k, k, bool(fl), b[0], b[1], b[2], ln, sing=n in (1, 8))
    c.bird(MID - 560, 640, 190, False, '#2f4668', '#3f7f94', '#f3e6d6', ln, -0.25, True)
    numbered(c, L, MID, '#fff7ea', True); m = np.exp(-((y - 2170) / 62) ** 4); lay(c, m * 0.92, '#1c2438'); ink(c, fit(c, L['by'], MID, 2170, 620, 56), '#fff3e6')


def idea1(c, L):
    """A sheet of music folded into a plane and let go."""
    r = np.random.default_rng(35); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#5fb0c3'), (0.42, '#a5d9d9'), (0.74, '#f3ead6')]); ln = '#1f3a50'
    for i in range(9): px, py, s = ((200, 330, 1.0), (MID - 520, 760, 1.1), (MID + 600, 330, 0.8), (90, 980, 1.2), (MID + 480, 1240, 1.2), (S0 + 120, 1330, 1.0), (430, 640, 0.7), (MID + 690, 780, 0.8), (MID - 150, 640, 0.6))[i]; [c.shape(oval(px + a * s, py + b * s, R * s, n=50), '#ffffff', '#d3ecec', math.pi / 2, None, 3, 0.12) for a, b, R in ((-120, 10, 52), (-56, -26, 72), (30, -42, 88), (110, -8, 64), (164, 16, 42))]; c.shape(rect(px - 176 * s, py + 14 * s, px + 208 * s, py + 62 * s, 24 * s), '#e2f3f1')
    # Its way here: a line of stitches with a loop in it, from over the spine.
    P = bend([(-40, 1500), (170, 1240), (430, 1360), (S0 + 170, 1500), (S0 + 480, 1330), (S0 + 640, 1010), (S0 + 470, 790), (S0 + 260, 930), (S0 + 330, 1240), (S0 + 640, 1420), (S0 + 900, 1300)], n=60); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); at = lambda d: [float(np.interp(d, s, P[:, 0])), float(np.interp(d, s, P[:, 1]))]; c.leafed([lined([at(d), at(d + 17), at(d + 34)], 11) for d in np.arange(0, s[-1] - 40, 62)])
    px, py, k, a = MID + 330, 1010, 2.15, -0.42; T = lambda Q: put(np.asarray(Q, np.float32), px, py, k, a); nose, lt, ce, cn, rt, keel = (215, -20), (-190, -150), (-150, -6), (-128, 26), (-120, 168), (-96, 104)
    c.rgb *= (1 - 0.22 * blur(c.mask([T([nose, lt, ce, keel, rt]) + [60, 110]]), 34))[..., None]; c.shape(T([nose, ce, keel, cn]), '#c9bfae', '#9f9486', 0.4, ln, 6); c.shape(T([nose, lt, ce]), '#fffaf0', '#e9dfcd', 1.2, ln, 7); c.shape(T([nose, cn, rt]), '#fff6e8', '#d9ccb8', 0.4, ln, 7); wings = c.mask([T([nose, lt, ce]), T([nose, cn, rt])]); c.raised(wings, 0.0055, 7)
    # The music on it, in the wings' own slant.
    def on(o, u, v, m): return T([[o[i] * (1 - m[0]) + (u[i] * (1 - m[1]) + v[i] * m[1]) * m[0] for i in (0, 1)], [0, 0]])[0]
    for tip, root in ((lt, ce), (rt, cn)):
        wm = c.mask([T([nose, tip, root])])
        for g in (0.12, 0.42, 0.72):
            c.lines([lined([on(nose, tip, root, (0.10, g + j * 0.042)), on(nose, tip, root, (0.985, g + j * 0.042))], 2.6) for j in range(5)], '#6f7f8c', 0.9, wm)
            for j in range(7): t = 0.40 + j * 0.085; v = g + 0.042 * ((j * 5 + int(g * 10)) % 5) - 0.01; p = on(nose, tip, root, (t, v)); up_ = on(nose, tip, root, (t, v - 0.15)); c.lines([put(oval(0, 0, 11, 8, n=16), *p, 1, a - 0.3), lined([p + [9, 0], up_ + [9, 0]], 3)], ln, 1.0, wm)
    # A small town on its hills, far under.
    for base, amp, col, to, s_ in ((1650, 70, '#8fc3a8', '#cfe6cf', 4), (1760, 70, '#5fa58c', '#9fd0ae', 9), (1880, 60, '#2f7f78', '#6fb596', 15)):
        Yh = base + rough(s_, amp, (420, 0.85), (150, 0.2)); land(c, Yh, col, to, 170)
        for _ in range(10): hx = r.random() * ALL; hy = float(np.interp(hx, X, Yh)) + 34 * r.random() + 8; z = 0.6 + (base - 1650) / 420; c.shape(rect(hx - 30 * z, hy - 44 * z, hx + 30 * z, hy), '#fff6e8', '#e6d3c0', 0, ln, 3); c.shape([(hx - 40 * z, hy - 42 * z), (hx, hy - 84 * z), (hx + 40 * z, hy - 42 * z)], ('#e8674e', '#c8473f', '#f0907a')[int(r.integers(3))], line=ln, wide=3); c.shape(rect(hx - 8 * z, hy - 28 * z, hx + 8 * z, hy - 8 * z), '#5f98a8', line=ln, wide=2)
        for _ in range(26): hx = r.random() * ALL; hy = float(np.interp(hx, X, Yh)) + 40 * r.random() + 10; z = 0.7 + (base - 1650) / 400; c.shape(oval(hx, hy - 40 * z, 24 * z, 34 * z, n=24), '#2f7f6c', '#1f5a5c', 0, ln, 3, 0.3); c.lines([lined([(hx, hy - 16 * z), (hx, hy + 6)], 5 * z)], '#5a3f40')
    m, _ = land(c, 2030 + rough(20, 40, (400, 0.8), (150, 0.2)), '#1f5a60', '#3f8f82', 120)
    for i in range(170): fx, fy = r.random() * ALL, 2070 + 180 * r.random(); c.lines([leaf(fx, fy, 40, -math.pi / 2 + d, 0.2, 0.2) for d in (-0.5, 0, 0.5)], ('#3f8f7c', '#6fb596')[i % 2]); i % 5 == 0 and c.blossom(fx, fy - 30, 13, '#ffffff', '#ffffff', ln, i, 5, '#e8674e')
    numbered(c, L, MID - 60, '#1f4a63'); m = np.exp(-((y - 2170) / 58) ** 4) * np.exp(-((x - MID) / 400) ** 6); lay(c, m * 0.92, '#1f5a60'); ink(c, fit(c, L['by'], MID, 2170, 620, 56), '#fff7ea')


def waltz(c, L):
    """Two on the ice, turning in threes."""
    r = np.random.default_rng(36); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#101f48'), (0.30, '#27477f'), (0.56, '#7fa6cf')]); ln = '#0c1734'; hz = 1390; mx, my, R = MID, 960, 420; q = np.hypot(x - mx, y - my)
    for i in range(4): c.grain((y < hz) * 1.0, ('#3f69a5', '#6f98cc', '#a9c6e6', '#dfeaf7')[i], 0.84 - (q - R) / (460 - i * 90))
    stars(c, r, 180, 1100, (q > R + 40) * 1.0, 14); disc = c.mask([oval(mx, my, R, n=240)]); over(c.rgb, '#a9bfd9', disc); c.raised(disc, 0.0055, 8); sea = 0.42 + 0.34 * noise(ALL, H_, 300, 6, 22); ln_ = np.abs(((np.hypot(x - mx + 800, y - my + 900) / 10.5) % 1) - 0.5) * 2; c.foiled(disc * smooth(0.0, 0.16, ln_ - clamp(sea - 0.32) * 0.9))
    land(c, 1310 + rough(3, 70, (380, 0.8), (130, 0.3), (40, 0.1)), '#5f86ba', '#a9c6e6', 170)
    for px, h in [(p + r.normal() * 14, 210 + 190 * r.random()) for p in range(0, ALL + 20, 74)]: fir(c, px, hz + 26, h * (0.55 + 0.75 * min(1, abs(px - MID) / 620)), '#2f5288', '#1c3566', r, '#cfe0f2')
    ice = c.mask([rect(-9, hz, ALL + 9, H_ + 9)]); lay(c, ice, '#cfe0f2'); c.grain(ice, '#ffffff', 0.86 - (y - hz) / 260); c.grain(ice, '#7fa6d3', (y - hz - 190) / 640); c.grain(ice, '#ffffff', 0.62 - np.hypot((x - mx) / 520, (y - 1660) / 210))
    c.lines([lined(bend([(px, py), (px + 60 * r.normal(), py + 10), (px + 160 * r.normal(), py + 26 * r.normal())]), 1.4, 1.0, 3) for _ in range(60) for px, py in [(r.random() * ALL, hz + 40 + r.random() * 800)]], '#8fb3d9', 0.8)
    # Their line on the ice: three rounds, over and over.
    fx, fy = MID, 1800; t = np.linspace(0, TAU, 900); [c.shape(lined(np.stack([fx + np.cos(t) * o, fy + np.sin(t) * o * 0.30], 1), 5 - j * 0.6), '#5f8cc4', alpha=0.9) for j in range(5) for o in [(330 + 250 * np.cos(3 * t + 0.5 + j * 0.10)) * (1 - 0.05 * j)]]; c.leafed([lined(np.stack([fx + np.cos(t) * o, fy + np.sin(t) * o * 0.30], 1), 4.5) for j in range(3) for o in [(350 + 270 * np.cos(3 * t + 0.62 + j * 0.10)) * (1.02 - 0.05 * j)]])
    k = 1.62; T = lambda P, sm=True, n=8: put(bend(P, True, n) if sm else P, fx, fy, k); S = lambda P, col, to=None, a=0.0, sm=True, w=5: c.shape(T(P, sm), col, to, a, ln, w, 0.25); c.grain(full, '#4f7ab3', 0.92 - np.hypot((x - fx) / 300, (y - fy - 10) / 46))
    for s in (-1, 1): c.leafed([lined(T([(s * 32, 5), (s * 88, 5)], False), 7)]); c.leafed([lined(T([(s * 274, -128), (s * 316, -92)], False), 7)])
    # He, on the left, leaning away; she the other way, their hands between them.
    S([(-96, -250), (-150, -226), (-226, -170), (-262, -140), (-246, -120), (-196, -140), (-120, -176), (-78, -206)], '#1f3560', '#142548'); S([(-262, -148), (-240, -124), (-262, -100), (-296, -98), (-318, -112), (-292, -126)], '#3a2a30', '#241820')
    S([(-134, -260), (-120, -160), (-90, -30), (-48, -30), (-62, -150), (-72, -250)], '#27437a', '#1a2f5a'); S([(-94, -40), (-46, -40), (-34, -10), (-34, 0), (-92, 0), (-96, -14)], '#3a2a30', '#241820')
    S([(-196, -432), (-160, -446), (-120, -440), (-98, -400), (-86, -330), (-74, -262), (-96, -226), (-150, -218), (-250, -168), (-300, -190), (-262, -236), (-208, -290), (-200, -350)], '#1f6f7c', '#114552', 0.4); [c.shape(oval(*T([(-104 + i * 7, -386 + i * 38), (0, 0)], False)[0], 6, n=12), '#eef4f7', line=ln, wide=2) for i in range(4)]
    S([(162, -260), (196, -210), (246, -168), (280, -150), (268, -126), (222, -138), (164, -176), (118, -212)], '#f3cdbf', '#d9a596'); S([(262, -156), (292, -142), (326, -100), (314, -84), (282, -96), (250, -126)], '#ffffff', '#cfdcec'); S([(84, -200), (118, -196), (92, -34), (52, -34)], '#f3cdbf', '#d9a596'); S([(48, -44), (94, -44), (96, -12), (92, 0), (34, 0), (34, -12)], '#ffffff', '#cfdcec')
    S([(98, -300), (150, -318), (184, -300), (240, -262), (318, -246), (356, -200), (330, -170), (290, -186), (262, -152), (222, -172), (186, -136), (150, -164), (112, -130), (84, -160), (56, -150), (70, -220)], '#d9364a', '#8f1a3a', 0.6); [c.shape(lined(T(bend(P), False), 4, 2), '#7a1430') for P in ([(122, -296), (112, -220), (114, -150)], [(142, -300), (160, -226), (184, -156)], [(160, -298), (206, -230), (258, -172)], [(172, -298), (250, -246), (322, -206)])]; c.shape(lined(T(bend([(56, -152), (84, -162), (112, -132), (150, -166), (186, -138), (222, -174), (262, -154), (290, -188), (330, -172), (356, -200)]), False), 15, 13), '#ffffff', line=ln, wide=3)
    S([(98, -300), (92, -370), (108, -424), (142, -440), (178, -428), (192, -380), (182, -306), (146, -290)], '#e5475a', '#a8223f', 0.3)
    for s, col, to, hand in ((-1, '#1f6f7c', '#114552', '#3a2a30'), (1, '#e5475a', '#a8223f', '#ffffff')): c.shape(lined(T(bend([(s * 152, -412), (s * 96, -372), (s * 26, -392)]), False), 40, 27), col, to, 0, ln, 5); c.shape(oval(*T([(s * 12, -396), (0, 0)], False)[0], 25, n=24), hand, line=ln, wide=4)
    # Heads, thrown back a little; scarves on the turn.
    S([(-196, -440), (-160, -458), (-124, -448), (-116, -430), (-160, -420), (-200, -422)], '#f0f4f8', '#c3d3e6'); S([(-186, -440), (-250, -470), (-310, -446), (-372, -470), (-380, -440), (-314, -412), (-250, -432), (-190, -414)], '#f0f4f8', '#c3d3e6'); S([(110, -436), (142, -454), (180, -444), (188, -424), (146, -416), (112, -420)], '#f0f4f8', '#c3d3e6'); S([(176, -438), (236, -480), (300, -470), (356, -506), (372, -478), (306, -440), (240, -448), (184, -416)], '#f0f4f8', '#c3d3e6')
    for s, hx, hy, skin, hair in ((1, -166, -492, '#f0cbb8', '#2a1c24'), (-1, 154, -490, '#f7d6c6', '#5a2a24')):
        P = lambda Q: T([(hx + s * a_, hy + b_) for a_, b_ in Q]); c.shape(P([(-18, 30), (-34, 8), (-32, -24), (-6, -40), (22, -34), (32, -14), (31, -4), (42, 6), (32, 11), (31, 22), (20, 34), (0, 38)]), skin, tone(skin, 0.84), 1.2, ln, 4); c.shape(lined(T(bend([(hx + s * 14, hy - 2), (hx + s * 20, hy + 2), (hx + s * 26, hy - 1)]), False), 4), ln); c.shape(lined(T(bend([(hx + s * 20, hy + 20), (hx + s * 27, hy + 20)]), False), 3.5), '#a83f4a'); c.shape(oval(*T([(hx + s * 14, hy + 12), (0, 0)], False)[0], 11, 8, n=18), '#ee8f86', alpha=0.7)
        if s == 1: c.shape(P([(-36, 10), (-40, -20), (-16, -48), (20, -44), (34, -22), (12, -20), (-10, -14), (-20, 8), (-28, 20)]), hair, line=ln, wide=4); c.shape(P([(-40, -16), (-34, -44), (-6, -62), (24, -50), (36, -26), (34, -16), (0, -20)]), '#d9364a', '#8f1a3a', 0, ln, 4)
        else: c.shape(P([(-32, 14), (-42, -14), (-22, -46), (14, -46), (32, -24), (10, -26), (-8, -12), (-16, 10)]), hair, '#8a4a34', 0, ln, 4); c.shape(P([(-34, -10), (-60, -14), (-70, -36), (-52, -52), (-32, -40)]), hair, '#8a4a34', 0, ln, 4); c.shape(P([(-46, -22), (-20, -54), (18, -52), (30, -36), (-10, -34), (-36, -8)]), '#ffffff', '#cfdcec', 0, ln, 3)
    # Near firs, over the spine and at the edge, heavy with snow, and it falling still.
    for px, py, h in ((60, 2070, 1050), (300, 2130, 900), (S0 - 60, 2240, 620), (ALL - 10, 2080, 900), (ALL - 170, 2230, 560)): fir(c, px, py, h, '#1c3f6c', '#10264c', r, '#f3f8fd', ln)
    m, _ = land(c, 2060 + 34 * np.cos(X / 260 + 1.4) + 60 * np.exp(-((X - MID) / 460) ** 2), '#f7fbff', '#a9c6e6', 260); [c.leafed(snowflake(r.random() * ALL, 460 + r.random() * 1500, 16 + 26 * r.random(), 2.4, r.random())) for _ in range(20)]; c.lines([oval(r.random() * ALL, r.random() * 2060, 3 + 7 * r.random() ** 2, n=10) for _ in range(420)], '#ffffff', 0.95, 1 - c.mask([rect(MID - 730, 130, MID + 730, 400, 60)]))
    c.foiled(fit(c, L['title'], MID, 270, 1370, 220)); ink(c, fit(c, L['by'], MID, 2176, 280, 58), '#1c3566')


BOOKS = {
    'experience': (experience, dict(cloth='#1d1547', hb=['#f7c9b0', '#4a2a6c'], ribbon='#e0705f', back='Experience', face='Josefin Sans:wght@600'), {'title': {'face': 'Josefin Sans:wght@600', 'text': 'EXPERIENCE', 'size': 220, 'space': 0.08}}),
    'witcher': (witcher, dict(cloth='#17382f', hb=['#dfeee4', '#7a2338'], ribbon='#c23a4a', back='Toss a Coin to Your Witcher', face='Almendra:wght@700'), {'t0': {'face': 'Almendra:wght@700', 'text': 'Toss a Coin', 'size': 280}, 't1': {'face': 'Almendra:wght@700', 'text': 'to Your Witcher', 'size': 280}}),
    'north-shore-lights': (northshore, dict(cloth='#0a2a40', hb=['#d3f0ea', '#123f55'], ribbon='#7fe0b8', back='North Shore Lights', face='Montserrat:wght@600'), {'t0': {'face': 'Montserrat:wght@700', 'text': 'NORTH SHORE', 'size': 240, 'space': 0.06}, 't1': {'face': 'Montserrat:wght@700', 'text': 'LIGHTS', 'size': 240, 'space': 0.16}}),
    'careless': (careless, dict(cloth='#4a1240', hb=['#ffd9e0', '#5e1748'], ribbon='#f0527c', back='Careless Whisper', face='Yesteryear'), {'t0': {'face': 'Yesteryear', 'text': 'Careless', 'size': 320}, 't1': {'face': 'Yesteryear', 'text': 'Whisper', 'size': 320}}),
    'wheresmylove': (lighthouse, dict(cloth='#2c2f66', hb=['#f7cfc3', '#3a3f7c'], ribbon='#d8485a', back='Where’s My Love', face='Amatic SC:wght@700'), {'t0': {'face': 'Amatic SC:wght@700', 'text': 'WHERE’S', 'size': 360, 'space': 0.05}, 't1': {'face': 'Amatic SC:wght@700', 'text': 'MY LOVE', 'size': 360, 'space': 0.05}}),
    'fur-elise': (elise, dict(cloth='#2f5a60', hb=['#fff7ec', '#c22a48'], ribbon='#d9476b', back='Für Elise', face='Great Vibes'), {'title': {'face': 'Great Vibes', 'text': 'Für Elise', 'size': 320}}),
    'beanie': (beanie, dict(cloth='#1f5f74', hb=['#fff3e6', '#c23f45'], ribbon='#e5604f', back='Beanie', face='Fredoka:wght@600'), {'title': {'face': 'Fredoka:wght@700', 'text': 'BEANIE', 'size': 320, 'space': 0.03}}),
    'rain-on-the-bay': (rain, dict(cloth='#2a5668', hb=['#eef7f5', '#c8473f'], ribbon='#e8674e', back='Rain on the Bay', face='Josefin Sans:wght@600'), {'t0': {'face': 'Josefin Sans:wght@700', 'text': 'RAIN ON', 'size': 260, 'space': 0.05}, 't1': {'face': 'Josefin Sans:wght@700', 'text': 'THE BAY', 'size': 260, 'space': 0.05}}),
    'idea10': (idea10, dict(cloth='#8a3f44', hb=['#fff0e2', '#5a2f44'], ribbon='#1f6f78', back='Idea 10', face='Marcellus'), {'t0': {'face': 'Marcellus', 'text': 'IDEA', 'size': 240, 'space': 0.30}, 't1': {'face': 'Marcellus', 'text': '10', 'size': 420}}),
    'idea22': (idea22, dict(cloth='#26506a', hb=['#fff3e6', '#a8434c'], ribbon='#ee6f5a', back='Idea 22', face='Marcellus'), {'t0': {'face': 'Marcellus', 'text': 'IDEA', 'size': 240, 'space': 0.30}, 't1': {'face': 'Marcellus', 'text': '22', 'size': 420}}),
    'idea1': (idea1, dict(cloth='#2f7484', hb=['#fff7ea', '#c8473f'], ribbon='#e8674e', back='Idea 1', face='Marcellus'), {'t0': {'face': 'Marcellus', 'text': 'IDEA', 'size': 240, 'space': 0.30}, 't1': {'face': 'Marcellus', 'text': '1', 'size': 420}}),
    'winter-waltz': (waltz, dict(cloth='#1c3566', hb=['#f3f8fd', '#8f1a3a'], ribbon='#d9364a', back='Winter Waltz', face='Elsie Swash Caps:wght@900'), {'title': {'face': 'Elsie Swash Caps:wght@900', 'text': 'Winter Waltz', 'size': 280}}),
}
