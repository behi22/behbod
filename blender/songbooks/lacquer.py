"""B. Persian lacquer: painted and varnished boards, corner pieces and a medallion, scrolls in silver, flowers and birds; the
song's own picture painted as a miniature in the medallion, its lights in mother of pearl: python lacquer.py <build> [song...]"""
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from book import FRONT, spine_size
from brush import cartouche, lined, lobed, mix, Paint, tone
from ornament import along, arch, around, filigree, flower, leaf, rect, rim, ruled_round, scroll, star, swell
from paint import bend, blur, cells, clamp, grid, hexc, light, line, noise, oval, over, put, ramp, smooth, TAU
from stuff import bound_with, letters, SAID, word

W, H_ = FRONT; CX = W // 2; CY = 985; RX, RY = 492, 640
SONGS = {
    'golden-dreams': dict(ground='#13235a', deep='#0b1438', corner='#7a1f3c', band='#0f4f5c', flowers=[('#d1476b', '#f8bccb'), ('#e9dfe8', '#ffffff'), ('#5f86d8', '#d9e6ff')], leaf='#4f9a86', title='Golden Dreams', back=['Golden', 'Dreams'], hb=['#c9d3e6', '#7a1f3c'], ribbon='#b04a68'),
    'clair-de-lune': dict(ground='#10161f', deep='#070b12', corner='#1d3b63', band='#27323f', flowers=[('#7f9fd6', '#eaf2ff'), ('#e6e6ee', '#ffffff'), ('#8d7fc4', '#e6e0ff')], leaf='#5b8a92', title='Clair de Lune', back=['Clair', 'de Lune'], hb=['#cfd9e4', '#1d3b63'], ribbon='#8fa9cf'),
    'daylight': dict(ground='#c9ddd6', deep='#a9c8c0', corner='#1f6d74', band='#c86a5c', stem='#2f6f74', flowers=[('#e07a72', '#ffe1d8'), ('#ffffff', '#ffffff'), ('#4f86b8', '#dcecff')], leaf='#3f8a6c', title='On the Nature of Daylight', back=['Nature of', 'Daylight'], hb=['#1f6d74', '#f0ece4'], ribbon='#c86a5c'),
    'mind': dict(ground='#8c1f2c', deep='#5a0f1b', corner='#123f4a', band='#123f4a', flowers=[('#f0d9d2', '#ffffff'), ('#3f8f98', '#d2f1ee'), ('#e8674e', '#ffd6c6')], leaf='#2f7a72', title='Where Is My Mind', back=['Where Is', 'My Mind'], hb=['#ecd9d4', '#123f4a'], ribbon='#3f8f98'),
    'hotline': dict(ground='#451243', deep='#280826', corner='#c23a72', band='#15597a', flowers=[('#f06a9a', '#ffd9e6'), ('#58b7d8', '#dcf6ff'), ('#f4e6ee', '#ffffff')], leaf='#3f9a92', title='Hotline Bling', back=['Hotline', 'Bling'], hb=['#f0c9dc', '#c23a72'], ribbon='#f06a9a'),
}
PLAINS = {'plain': dict(ground='#0f4a4c', deep='#08292c', corner='#0a2f38', hb=['#cfe0dc', '#0f4a4c'], ribbon='#cfe0dc')}


def ground(w, h, q, seed=1):
    """Coat on coat of varnish over colour: clouded, a dust of ground pearl in it, the paper board's soft unevenness under it."""
    c = Paint(w, h, q['ground'], 0.42, 1.0); n = noise(w, h, 520, 6, seed); m = noise(w, h, 90, 5, seed + 1); t = clamp(0.5 + 0.42 * n + 0.14 * m)[..., None]; c.rgb = hexc(q['deep']) * (1 - t) + tone(q['ground'], 1.08) * t
    r = np.random.default_rng(seed); d = np.zeros((h, w), np.float32); k = 5200; d[r.integers(h, size=k), r.integers(w, size=k)] = 0.3 + r.random(k) ** 2 * 1.7; light(c.rgb, '#dfe6f2', clamp(blur(d, 0.9) * 2.6) * 0.42); c.up = 0.0011 * noise(w, h, 330, 3, seed + 3) + 0.00022 * noise(w, h, 46, 3, seed + 4); return c


def flowered(c, q, S, F, seed=0):
    """Scrolls with their flowers painted at the hearts."""
    c.lines(S, q['stem']) if 'stem' in q else c.leafed(S)
    for i, (x, y, r) in enumerate(F):
        col, edge = q['flowers'][(i + seed) % len(q['flowers'])]; R = r * 1.55; k = i % 3; dark = tone(col, 0.34) if col != '#ffffff' else hexc('#7a4a50')
        for j in range(4): a = 0.5 + j * TAU / 4 + i; c.green(x + math.cos(a) * R * 0.7, y + math.sin(a) * R * 0.7, R * 0.95, a, q['leaf'])
        if k == 0 and R > 24: c.rose(x, y, R, col, edge, dark, i)
        elif k == 1 or R < 16: c.blossom(x, y, R, col, edge, dark, i, 5, q['flowers'][0][0] if i % 3 else '#c23a5e')
        else: c.lily(x, y, R * 1.12, i * 1.3, col, edge, dark)


def ruled():
    """How far down the medallion each dot lies, 0 to 1."""
    return (grid(W, H_)[1] - (CY - RY)) / (2 * RY)


# ---- the five miniatures; `m` is the medallion's mask, everything stays inside it
def cloud(c, x, y, k, m, flip=1):
    """A ribbon cloud, as they came to Persia out of China."""
    def add(P, col, to, line=None, wide=2.6): c.shape(put(P, x, y, k * 100, 0, flip < 0), col, to, math.pi / 2, line, wide, 0.25, clip=m)
    for i in range(3): t = np.linspace(0, 1, 30); add(lined(np.stack([-1.0 - 1.35 * t, 0.12 + i * 0.12 + 0.16 * np.sin(t * 5 + i) * (0.4 + t)], 1), 0.16, 0.015), ('#8ea6dc', '#dfe6fa', '#f3c3cf')[i], '#ffffff', '#1b2550')
    for px, py, R in ((-1.0, 0.18, 0.36), (0.98, 0.20, 0.34), (-0.55, -0.16, 0.46), (0.58, -0.12, 0.42), (0.02, -0.36, 0.52), (0.0, 0.2, 0.42)):
        add(oval(px, py, R, n=44), '#f6f3fb', '#a9b9e6', '#1b2550'); add(lined(scroll(px, py, R * 0.74, 0.7, 1.15, 1 if px < 0 else -1, 0.14, 40), 0.045, 0.03), '#4f69b4', '#7f97d4')


def crescent(c, x, y, R, m, seed=3): c.pearl([oval(x, y, R, n=90)], seed, 22, c.mask([oval(x, y, R, n=90)]) * (1 - c.mask([oval(x - R * 0.42, y - R * 0.24, R * 0.9, n=90)])) * m)


def lantern(c, x, y, k, m):
    gx, gy = grid(W, H_); light(c.rgb, '#ffb99a', 0.75 * np.exp(-((gx - x) ** 2 + (gy - y) ** 2) / (k * 2.6) ** 2) * m); c.shape(put(bend([(0, -1.6), (0.8, -0.6), (0.62, 0.8), (0, 1.1), (-0.62, 0.8), (-0.8, -0.6)], True), x, y, k), '#fff1e6', '#ff9f86', math.pi / 2, '#5a2430', 2, clip=m)


def cypress(c, x, base, h, w, m, r):
    c.shape(lined([(x, base), (x, base - h * 0.2)], 15, 11), '#4a3036', line='#1a1014', clip=m); t = np.linspace(0, 1, 40); s = np.sin(np.clip(t * 1.0 + 0.03, 0, 1) ** 0.62 * math.pi) ** 0.8; R = np.stack([x + w * s, base - h * 0.08 - h * 0.92 * t], 1); c.shape(np.concatenate([R, R[::-1] * [-1, 1] + [2 * x, 0]]), '#1f6a5a', '#0e3a3c', 0.3, '#081f24', 3, 0.8, clip=m)
    for i in range(30):
        yy = base - h * 0.10 - h * 0.86 * i / 30; ww = w * float(np.interp((i + 0.4) / 30, t, s)); n = max(1, int(ww * 2 / 17))
        for j in range(n): px = x - ww + (j + 0.5 + 0.25 * (i % 2)) * 2 * ww / (n + 0.25); c.shape(leaf(px, yy, 21, -math.pi / 2 + (px - x) / w * 0.55, 0.42, 0.1), mix('#2f8a70', '#8fd0a8', clamp((x - px) / w * 0.5 + 0.35 + 0.2 * r.random())), line='#0c302f', wide=1.5, clip=m)


def palace(c, m, base):
    """A pavilion of glazed tile with an arch, a gallery over it, and a lit room."""
    ink = '#1b1a3a'; wall, tile, rose = '#e9dde2', '#2a8aa0', '#d1476b'
    def tiles(x0, y0, x1, y1, s, a, b, d):
        c.shape(rect(x0, y0, x1, y1), a, line=ink, wide=2.6, clip=m); nx, ny = int((x1 - x0) / s), int((y1 - y0) / s)
        for j in range(ny):
            for i in range(nx): px, py = x0 + (i + 0.5) * (x1 - x0) / nx, y0 + (j + 0.5) * (y1 - y0) / ny; c.shape(star(px, py, s * 0.47, 8, 0.72), b, clip=m); c.shape(oval(px, py, s * 0.14, n=10), d, clip=m)
    def opening(cx, by, w, h):
        c.shape(arch(cx, by, w + 9, h + 12), '#f4eef4', line=ink, wide=2.6, clip=m); P = arch(cx, by, w, h); c.shape(P, '#ffb79f', '#d8566e', -math.pi / 2, ink, 2.6, clip=m); q = c.mask([P]) * m
        for k in range(5): c.lines([rim(oval(cx, by - h + w * 0.95, w * (1.5 - k * 0.27), n=40), 1.8)], '#ffe6da', 0.5, q)
        c.shape(rect(cx - w, by - h * 0.20, cx + w, by), '#8a2a48', '#5a1732', math.pi / 2, ink, 1.6, clip=q)
        for i in range(int(w / 6)): c.shape(star(cx - w + (i + 0.5) * 12, by - h * 0.10, 6, 4, 0.4), '#f6bccb', clip=q)
        c.leafed([oval(cx, by - h * 0.60, w * 0.10, h * 0.055, n=20), lined([(cx, by - h), (cx, by - h * 0.62)], 2.4)], q)
    def shelf(x0, x1, y0, y1, n): c.shape(rect(x0, y0, x1, y1), '#24407c', '#14265a', math.pi / 2, ink, 2.4, clip=m); c.leafed([star(x0 + (i + 0.5) * (x1 - x0) / n, (y0 + y1) / 2, 7, 4, 0.4) for i in range(n)], m)
    tiles(CX - 330, base - 236, CX + 330, base, 30, wall, '#7fb7c4', rose); [opening(CX + s * 232, base, 58, 176) for s in (-1, 1)]; shelf(CX - 346, CX + 346, base - 256, base - 234, 23)
    tiles(CX - 146, base - 330, CX + 146, base, 24, tile, '#bfe3e4', '#f3c3cf'); opening(CX, base, 92, 268); shelf(CX - 162, CX + 162, base - 352, base - 328, 11)
    tiles(CX - 116, base - 452, CX + 116, base - 352, 22, wall, '#e8a5b4', '#24407c'); [opening(CX + s * 72, base - 352, 25, 74) for s in (-1, 0, 1)]
    c.shape([(CX - 150, base - 450), (CX + 150, base - 450), (CX + 126, base - 474), (CX - 126, base - 474)], '#24407c', line=ink, clip=m); c.shape(bend([(CX - 128, base - 473), (CX - 92, base - 520), (CX - 30, base - 556), (CX, base - 598), (CX + 30, base - 556), (CX + 92, base - 520), (CX + 128, base - 473)]), tile, '#155a78', math.pi / 2, ink, 2.6, 0.5, clip=m)
    c.lines([lined(bend([(CX + k * 38, base - 476), (CX + k * 25, base - 524), (CX + k * 4, base - 566)]), 2.4, 1.4) for k in (-2, -1, 0, 1, 2)], '#8fd0d6', clip=m); c.leafed([oval(CX, base - 604, 8, n=16), lined([(CX, base - 596), (CX, base - 636)], 6, 1.5)], m)


def night_garden(c, m, seed=4):
    r = np.random.default_rng(seed); over(c.rgb, ramp([(0, '#0a1238'), (0.4, '#1c2f7a'), (0.62, '#5b5fa8'), (0.72, '#c98fa8')], ruled()), m)
    c.leafed([star(CX + (r.random() - 0.5) * 2 * RX, CY - RY + r.random() ** 1.2 * RY * 1.05, 3 + r.random() ** 4 * 13, 4 if r.random() < 0.7 else 8, 0.30) for _ in range(130)], m); crescent(c, CX + 215, CY - 395, 78, m)
    for cx, cy, k, f in ((CX - 300, CY - 330, 0.95, 1), (CX + 330, CY - 215, 0.75, -1), (CX - 60, CY - 500, 0.6, -1)): cloud(c, cx, cy, k, m, f)
    # The garden behind: round trees in flower, then the cypresses.
    for i in range(15):
        px, py, R = CX - 480 + i * 69 + r.normal() * 8, CY + 92 + r.normal() * 14, 70 + r.random() * 24; c.shape(lined(bend([(px, CY + 215), (px + 5, py + 40), (px, py)]), 11, 7), '#4a3036', clip=m)
        for a in np.arange(7) * TAU / 7: c.shape(oval(px + math.cos(a) * R * 0.52, py - 14 + math.sin(a) * R * 0.5, R * 0.52, n=30), '#2c6a5c' if i % 2 else '#397a5a', '#17443f', math.pi / 2, '#0e2a2c', 2, 0.4, clip=m)
        for k in range(16): a, R2 = r.random() * TAU, R * r.random() ** 0.5 * 0.92; px2, py2 = px + math.cos(a) * R2, py - 14 + math.sin(a) * R2; c.lines([oval(px2 + math.cos(b) * 5.6, py2 + math.sin(b) * 5.6, 4.6, n=10) for b in np.arange(5) * TAU / 5], ('#f6c4d0', '#ffffff')[i % 2], clip=m); c.shape(oval(px2, py2, 3, n=8), '#c23a5e', clip=m)
    base = CY + 208; palace(c, m, base)
    for sx in (-1, 1):
        for dx, h in ((352, 505), (456, 405)): cypress(c, CX + sx * dx, base + 40, h, h * 0.150, m, r)
    # Lawn, walk and pool, laid flat the way they are in the old pictures.
    c.shape(rect(CX - 560, base, CX + 560, CY + 760), '#2f7a5c', '#1c5648', math.pi / 2, clip=m)
    for i in range(230):
        px, py = CX + (r.random() - 0.5) * 1050, base + 14 + r.random() * 440; c.lines([leaf(px, py, 17, -math.pi / 2 + d, 0.22, 0.2) for d in (-0.6, 0, 0.6)], ('#5fae7c', '#8cc79a')[i % 2], clip=m)
        if i % 3 == 0: c.shape(oval(px, py - 15, 4.6, n=10), ('#f6a7b8', '#ffffff', '#ff7d7d')[i // 3 % 3], clip=m)
    P = np.float32([(CX - 128, base + 24), (CX + 128, base + 24), (CX + 236, CY + 700), (CX - 236, CY + 700)]); c.shape(around(P, 34), '#e6d9dc', '#b9a9b8', math.pi / 2, '#4a3a4a', 2.4, clip=m); c.shape(around(P, 6), '#24335f', clip=m); c.shape(P, '#2a5a98', '#122a5c', math.pi / 2, clip=m)
    for i in range(22): t_ = i / 21; ww = 110 + t_ * 100; s = np.linspace(CX - ww, CX + ww, 90); c.leafed([lined(np.stack([s, base + 38 + t_ ** 1.15 * 430 - (2.5 + 3 * t_) * np.abs(np.sin((s - CX) / (15 + 12 * t_) + i * math.pi / 2))], 1), 1.8 + t_)], m)
    for p, q, f in ((CX - 60, base + 330, 1), (CX + 66, base + 250, -1), (CX + 110, base + 390, 1)): c.fish([(p, q), (p - f * 40, q - 12), (p - f * 84, q + 8)], 17, '#e8674e')
    for s in (-1, 1):
        for j in range(5): lantern(c, CX + s * (190 + j * 24), base + 74 + j * 84, 15 + j * 2.2, m)


def moon_water(c, m, seed=6):
    r = np.random.default_rng(seed); x, y = grid(W, H_); over(c.rgb, ramp([(0, '#0d1d40'), (0.35, '#1f4a80'), (0.545, '#7fb0c8'), (0.555, '#17406a'), (1, '#07162c')], ruled()), m); hz = CY - RY + 2 * RY * 0.55; mx, my, R = CX + 70, CY - 270, 168
    q = np.hypot(x - mx, y - my); light(c.rgb, '#cfe6f2', 0.6 * np.exp(-(q - R).clip(0) / 95) * m * (y < hz)); sky = m * (y < hz - 4)
    for i in range(6): c.leafed([rim(oval(mx, my, R + 26 + i * (20 + i * 3), n=140), 3.2 - i * 0.35)], sky)
    c.pearl([oval(mx, my, R, n=140)], 2, 92, m, seam=0.22); c.lines([rim(oval(mx, my, R, n=140), 4)], '#223a5e', clip=m)
    for cx, cy, k, f in ((CX - 300, CY - 250, 0.95, 1), (CX + 330, CY - 120, 0.85, -1), (CX - 170, CY - 470, 0.62, 1)): cloud(c, cx, cy, k, m, f)
    # Hills over the water, then the water's own lines, silver where the moon falls on them.
    for b, a, col, to, s in ((hz, 118, '#4f86a6', '#8fbccb', 1), (hz, 76, '#2c5a80', '#5a90ac', 5)): X = np.linspace(CX - 560, CX + 560, 200); Y = b - a * (0.45 + 0.30 * np.sin(X / 118 + s) + 0.22 * np.sin(X / 51 + s * 2)); c.shape(np.concatenate([np.stack([X, Y], 1), [(CX + 560, b), (CX - 560, b)]]), to, col, math.pi / 2, '#12294a', 2.6, clip=m)
    for i in range(34):
        u = i / 33; yy = hz + 12 + u ** 1.35 * 560; amp, per = 3 + 9 * u, 15 + 32 * u; s = np.arange(CX - 560, CX + 561, 4.0); L = np.stack([s, yy - amp * np.abs(np.sin((s - CX) / per + (i % 2) * math.pi / 2))], 1); c.lines([lined(L, 1.6 + 1.5 * u)], '#5f93b4', 0.75, m); half = 40 + 150 * u; k = np.abs(L[:, 0] - mx) < half * (0.6 + 0.7 * r.random())
        if k.sum() > 4: c.leafed([lined(L[k], 2.6 + 3.2 * u)], m)
        if u > 0.05: c.pearl([oval(mx + r.normal() * half * 0.42, yy + 4, (9 + 22 * u) * (0.5 + r.random()), 2.4 + 4 * u, n=20) for _ in range(3)], i * 7, 20, m)
    # Reeds and irises, and a heron that stands and listens.
    for i in range(54): side = i % 2 * 2 - 1; px = CX + side * (330 + r.random() * 200); h = 210 + r.random() * 250; by = CY + 640 - r.random() * 60; e = side * -(18 + 60 * r.random()); c.shape(lined(bend([(px, by), (px + e * 0.2, by - h * 0.55), (px + e, by - h)]), 13, 2), ('#2f7a72', '#5aa394', '#1f5a60')[i % 3], '#9fd0bc', -math.pi / 2, '#0a2430', 1.8, clip=m)
    for px, py, R_, a in ((CX - 372, CY + 330, 58, -1.7), (CX - 292, CY + 420, 50, -1.3), (CX + 390, CY + 350, 56, -1.45), (CX + 318, CY + 452, 46, -1.8), (CX - 430, CY + 210, 44, -1.6)): c.lines([lined(bend([(px, py), (px + 8, py + 140), (px, CY + 660)]), 7, 9)], '#2f7a72', clip=m); c.lily(px, py, R_, a, '#7d7fd0', '#e9e6ff', '#1f1f52')
    heron(c, CX - 150, CY + 236, 2.05, m)
    def twig(P, w0, w1): c.shape(lined(bend([(CX + a, CY + b) for a, b in P]), w0, w1), '#5b4148', '#3a2830', math.pi / 2, '#140c12', 2.2, 0.4, clip=m)
    twig([(-520, -330), (-380, -400), (-250, -386), (-120, -440), (10, -424)], 26, 6); twig([(-300, -392), (-240, -330), (-150, -316)], 13, 4); twig([(-400, -392), (-330, -470), (-230, -500)], 12, 4)
    for px, py, s in ((-436, -356, 30), (-352, -404, 38), (-262, -392, 31), (-176, -424, 36), (-92, -438, 29), (-6, -424, 33), (-232, -326, 30), (-152, -316, 34), (-316, -470, 30), (-232, -500, 34), (-392, -440, 26), (-58, -396, 24), (-196, -366, 23)): c.blossom(CX + px, CY + py, s, '#f3e6ee', '#ffffff', '#5a3350', px, 5, '#b8547a')


def heron(c, x, y, k, m):
    """Standing on one leg, its neck drawn back, facing right."""
    ink = '#101a2c'; P = lambda pts, close=True: put(bend(pts, close), x, y, k * 100); L_ = lambda pts, a, b, col: c.shape(lined(P(pts, False), a * k, b * k), col, line=ink, wide=1.8, clip=m)
    L_([(0.05, 0.52), (0.07, 0.95), (0.05, 1.32)], 5, 4.4, '#8fa3a6'); L_([(-0.10, 0.50), (0.10, 0.84), (-0.12, 0.98)], 5, 4, '#8fa3a6'); [L_([(0.05, 1.31), (0.05 + d, 1.36)], 4, 2, '#8fa3a6') for d in (0.17, -0.13, 0.09)]
    c.shape(P([(-0.86, 0.60), (-0.50, 0.22), (-0.12, 0.02), (0.26, 0.02), (0.36, 0.20), (0.22, 0.44), (-0.10, 0.55), (-0.45, 0.56)]), '#f4f7fb', '#a9c0da', math.pi / 2, ink, 2.4, 0.5, clip=m)
    c.shape(P([(0.10, 0.10), (0.36, -0.02), (0.42, -0.26), (0.24, -0.44), (0.20, -0.66), (0.34, -0.82), (0.50, -0.80), (0.52, -0.71), (0.40, -0.68), (0.34, -0.58), (0.44, -0.42), (0.56, -0.18), (0.44, 0.14), (0.28, 0.28)]), '#f7f9fd', '#b7cbe2', math.pi / 2, ink, 2.4, 0.4, clip=m); c.shape(P([(0.50, -0.795), (0.80, -0.72), (1.06, -0.65), (0.78, -0.675), (0.51, -0.70)]), '#8a94a6', '#5b6578', 0, ink, 2, clip=m)
    [c.shape(lined(P(p, False), 5 * k, 1.2 * k), '#243a5e', line=ink, wide=1.4, clip=m) for p in ([(0.46, -0.79), (0.24, -0.86), (-0.04, -0.80)], [(0.44, -0.81), (0.22, -0.92), (0.0, -0.90)])]; c.shape(oval(x + 45.5 * k, y - 75 * k, 3.1 * k, n=14), '#f6e3d2', line=ink, wide=1.4); c.shape(oval(x + 46 * k, y - 75 * k, 1.6 * k, n=10), ink)
    for r0, col in ((0.0, '#dbe6f3'), (0.16, '#9db6d4'), (0.34, '#4f719c')):
        for j in range(7): c.shape(put(leaf(0.16 - r0 - j * 0.055, 0.10 + r0 * 0.42 + j * 0.034, 0.34 + r0 * 0.5, 2.58 - j * 0.035, 0.30, 0.12), x, y, k * 100), col, tone(col, 0.72), 2.6, ink, 1.8, 0.3, clip=m)
    for j in range(3): L_([(0.40, 0.02 + j * 0.05), (0.34, 0.26 + j * 0.06), (0.20, 0.46 + j * 0.06)], 3.4, 0.8, '#e6eef8')


def morning(c, m, seed=3):
    r = np.random.default_rng(seed); over(c.rgb, ramp([(0, '#4f9fbe'), (0.35, '#a6d6d8'), (0.56, '#fbe3d2'), (1, '#f6c3b0')], ruled()), m); sx, sy, R = CX, CY - 175, 150; O = np.float32([sx, sy])
    # The sun, its rays in two orders, silver and coral.
    for i in range(48):
        a = i / 48 * TAU + 0.065; u = np.float32([math.cos(a), math.sin(a)]); P = lined(np.stack([O + u * R * 1.12, O + u * (R + (520 if i % 2 == 0 else 330))]), 17 if i % 2 == 0 else 13, 1.4)
        c.leafed([P], m) if i % 2 == 0 else c.shape(P, '#f0907c', '#fbd0bd', clip=m)
    for i in range(24): c.petal(sx, sy, R * 1.24, i / 24 * TAU, 27, '#f7b79f', '#fff3ea', '#a8483f', -0.1)
    c.pearl([oval(sx, sy, R, n=120)], 4, 80, m, seam=0.22); c.lines([rim(oval(sx, sy, R, n=120), 5)], '#a8483f', clip=m)
    for cx, cy, k, f in ((CX - 330, CY - 330, 0.85, 1), (CX + 340, CY - 380, 0.8, -1), (CX + 380, CY - 70, 0.62, -1)): cloud(c, cx, cy, k, m, f)
    # Hills like coral, one behind another, tufts on every one.
    for b, a, col, to, s, f in ((CY + 210, 150, '#b9a5d6', '#e6d7ee', 2.2, 1), (CY + 320, 140, '#e79a94', '#f9d3c4', 4.1, 1.3), (CY + 440, 130, '#6fb0ae', '#c5e6da', 0.6, 1.1), (CY + 700, 230, '#4f9a72', '#a9d79a', 5.3, 0.8)):
        X = np.linspace(CX - 580, CX + 580, 260); Y = b - a * (0.62 + 0.36 * np.sin(X / 150 * f + s) + 0.10 * np.abs(np.sin(X / 31 + s))); P = np.stack([X, Y], 1); c.shape(np.concatenate([P, [(CX + 580, CY + 760), (CX - 580, CY + 760)]]), to, col, math.pi / 2, tone(col, 0.42), 3, clip=m)
        for k in range(1, 5): c.lines([lined(P + [0, 13 * k + 2 * k * k], 2.2)], tone(col, 0.86), 0.5 - k * 0.08, m)
        for i in range(46):
            j = r.integers(260); px, py = X[j], Y[j] + 26 + r.random() * (90 if b < CY + 600 else 330); c.lines([leaf(px, py, 20, -math.pi / 2 + d, 0.24, 0.2) for d in (-0.65, 0, 0.65)], tone(col, 0.55), clip=m)
            if i % 2 == 0: c.shape(oval(px, py - 19, 5, n=10), ('#ffffff', '#e8515f', '#ffd9e2')[i % 3], line=tone(col, 0.3), wide=1.2, clip=m)
    X = np.linspace(0, 1, 80); P = np.stack([CX + 60 + 210 * np.sin(X * 5.2) * (0.35 + X * 0.8), CY + 330 + X * 420], 1); c.shape(lined(P, 12, 130), '#dff2f3', '#58a6bc', math.pi / 2, '#1f5a6a', 3, clip=m); c.leafed([lined(P[4:] + [d, 0], 1.5, 4) for d in (-14, 0, 14)], m)
    # An almond tree in flower, and two birds in it.
    T_ = [([(-300, 560), (-282, 380), (-322, 200), (-262, 40), (-210, -90)], 58, 16), ([(-312, 230), (-400, 110), (-424, -40)], 30, 8), ([(-272, 70), (-130, 10), (10, 40), (120, 4)], 26, 6), ([(-226, -60), (-300, -170), (-290, -270)], 17, 5), ([(-214, -86), (-130, -180), (-116, -260)], 15, 5), ([(-60, 26), (-10, -56), (60, -92)], 13, 4)]
    T_ = [(bend([(CX + p, CY + q) for p, q in pts], n=14), a, b) for pts, a, b in T_]; [c.shape(lined(Q, a, b), '#8a5f58', '#5a3a3c', 0.2, '#2a1618', 2.8, 0.7, clip=m) for Q, a, b in T_]
    for Q, a, b in T_:
        for i in range(17): j = r.integers(int(len(Q) * (0.45 if a > 40 else 0.18)), len(Q)); px, py = Q[j] + r.normal(size=2) * 30; c.green(px, py, 34, r.random() * TAU, '#4f9a72') if i % 4 == 0 else c.blossom(px, py, 17 + r.random() * 13, '#fbe3ea', '#ffffff', '#8a3350', i, 5, '#d8567a')
    c.bird(CX - 20, CY - 22, 150, False, '#3f86a8', '#1f4f80', '#fbe6d6', '#12182c', sing=True); c.bird(CX + 262, CY - 262, 128, True, '#d8675c', '#7a2f48', '#fdeadf', '#2a1018', open_=True)


FACE = [(-0.62, -0.56), (-0.40, -0.92), (0.02, -1.08), (0.40, -0.98), (0.585, -0.76), (0.625, -0.54), (0.605, -0.40), (0.640, -0.27), (0.735, -0.10), (0.790, -0.005), (0.745, 0.040), (0.665, 0.050), (0.655, 0.095), (0.715, 0.140), (0.700, 0.185), (0.650, 0.205), (0.695, 0.240), (0.680, 0.300), (0.625, 0.330), (0.620, 0.390), (0.640, 0.470), (0.560, 0.565), (0.380, 0.570), (0.215, 0.600), (0.170, 0.740), (0.200, 0.940), (0.330, 1.120), (0.62, 1.26), (0.95, 1.40), (0.95, 1.75), (-0.98, 1.75), (-0.98, 1.36), (-0.62, 1.20), (-0.44, 1.00), (-0.42, 0.72), (-0.52, 0.42), (-0.70, 0.10), (-0.745, -0.26)]


def drifting(c, m, seed=5):
    """A face in profile, its thoughts a sea: fish swimming round a moon where the mind should be, and some already out."""
    x, y = grid(W, H_); over(c.rgb, ramp([(0, '#f3dcd0'), (0.5, '#efc9bd'), (1, '#d99a92')], ruled()), m); ink = '#1a1626'
    for i in range(9): c.lines([rim(oval(CX - 40, CY - 210, 70 + i * 74, n=160), 2.0)], '#c9786f', 0.35, m)
    X = lambda pts: [(CX - 20 + a * 440, CY - 40 + b * 440) for a, b in pts]; head = bend(X(FACE), True, 14); c.shape(head, '#1f7f92', '#0b2c4c', math.pi / 2, ink, 5, clip=m); inn = c.mask([around(head, -4)]) * m; over(c.rgb, ramp([(0, '#7fd0cc'), (0.3, '#2f94a6'), (0.62, '#15517a'), (1, '#0a2348')], (y - (CY - 520)) / 900), inn)
    mx, my = CX - 48, CY - 190; light(c.rgb, '#dff6f2', 0.5 * np.exp(-np.hypot(x - mx, y - my) / 110) * inn)
    # The sea in him: rings of small waves round a pearl.
    for i in range(22):
        R = 128 + i * 30; a = np.linspace(0, TAU, 700); w = 5 + i * 0.35; n = int(R / 11); q = R + w * np.abs(np.sin(a * n / 2)); L = lined(np.stack([mx + np.cos(a) * q, my + np.sin(a) * q], 1), 2.2 if i % 3 == 0 else 1.8)
        c.leafed([L], inn) if i % 3 == 0 else c.lines([L], '#8fd6d6', 0.6, inn)
    c.pearl([oval(mx, my, 74, n=90)], 6, 60, inn, seam=0.22); c.lines([rim(oval(mx, my, 74, n=90), 4)], ink); cols = [('#e8674e', '#ffe1d3', '#f7a48f'), ('#f4e3dc', '#ffffff', '#e8a79a'), ('#d8415e', '#ffd3da', '#f28fa0')]
    def swim(px, py, d, s, k): c.fish([(px, py), (px - 46 * math.cos(d), py - 46 * math.sin(d) + 8), (px - 96 * math.cos(d), py - 96 * math.sin(d) - 4)], s, *cols[k][:2], ink, cols[k][2])
    for i in range(5): a = i * TAU / 5 + 0.62 + np.linspace(0, 0.80, 4); c.fish(np.stack([mx + np.cos(-a) * 146, my + np.sin(-a) * 146], 1), 25, *cols[i % 3][:2], ink, cols[i % 3][2])
    swim(CX - 90, CY + 92, 0.25, 24, 1); swim(CX + 96, CY + 330, 2.8, 22, 0); swim(CX - 60, CY + 420, -1.2, 27, 2); swim(CX - 130, CY + 230, 0.4, 20, 0)
    # Hair that runs back like a current; the eye shut, the brow, the lips.
    O, I = (bend(X(p), n=16) for p in ([(0.38, -0.99), (0.0, -1.15), (-0.45, -1.04), (-0.80, -0.64), (-0.90, -0.10), (-0.86, 0.42), (-1.02, 0.86), (-1.12, 1.30)], [(0.38, -0.99), (0.10, -0.96), (-0.24, -0.80), (-0.50, -0.42), (-0.54, 0.04), (-0.46, 0.46), (-0.50, 0.90), (-0.62, 1.32)])); s = np.linspace(0, 1, len(O)); lock = lambda t: O + (I - O) * t + np.stack([14 * np.sin(s * 11 + t * 5) * s, 0 * s], 1)
    c.shape(np.concatenate([lock(0), lock(1)[::-1]]), '#17616e', '#0a2f48', math.pi / 2, ink, 4, 0.5, clip=m)
    for i in range(9): p, w = lock(i / 9 + 0.03), lock(i / 9 + 0.095); c.shape(np.concatenate([p, w[::-1]]), ('#2a8f8c', '#4fb3ae', '#1c7480')[i % 3], '#0f3f58', math.pi / 2, clip=m)
    c.leafed([lined(lock(i / 9 + 0.0)[4:], 1.6, 2.2, 4.4) for i in range(1, 9)], m)
    E = bend(X([(0.36, -0.215), (0.43, -0.17), (0.51, -0.165), (0.575, -0.20)])); c.shape(lined(E, 3, 5, 8), '#f4fbfa'); c.lines([lined([q, (q[0] + 7 + 5 * j, q[1] + 20 - 2 * j)], 3.4, 1.2) for j, q in enumerate(E[8::7])], '#f4fbfa'); c.shape(lined(bend(X([(0.33, -0.36), (0.44, -0.425), (0.585, -0.375)])), 3, 4, 10), '#f4fbfa'); c.lines([lined(bend(X([(0.52, 0.15), (0.60, 0.165), (0.69, 0.165)])), 3, 5, 6), lined(bend(X([(0.655, 0.03), (0.60, 0.035), (0.575, -0.01)])), 5, 4)], '#f4fbfa')
    # Gone out through the crown.
    for q in ((CX + 210, CY - 480, -0.7, 27, 0), (CX + 330, CY - 300, -0.35, 24, 2), (CX - 180, CY - 540, -2.3, 24, 1), (CX + 370, CY + 40, 0.3, 21, 1), (CX + 40, CY - 575, -1.2, 21, 2)): swim(*q)
    for i, (px, py, s) in enumerate(((268, -410, 11), (296, -452, 7), (-110, -512, 10), (120, -522, 8), (420, -180, 9), (344, -130, 6))): c.pearl([oval(CX + px, CY + py, s, n=24)], i, 14, m)


def ringing(c, m, seed=8):
    """The telephone, dressed the way a pen box was, its cord a vine and two birds to answer it."""
    r = np.random.default_rng(seed); over(c.rgb, ramp([(0, '#101a4a'), (0.5, '#3a2a7a'), (0.8, '#a8437f'), (1, '#e07a94')], ruled()), m); ink = '#1c0a20'; cy = CY + 80
    c.leafed([star(CX + (r.random() - 0.5) * 980, CY - RY + r.random() * RY * 1.1, 3 + r.random() ** 4 * 12, 4, 0.3) for _ in range(90)], m); crescent(c, CX, CY - 455, 66, m)
    # Its ringing goes out in lobes, and roses fall where it has been.
    for i in range(8): c.leafed([ruled_round(lobed(CX, cy - 60, 300 + i * 46, 290 + i * 52, 16, 0.05, 0.0, 360), 0, 4.2 - i * 0.4)], m)
    for i, p in enumerate(along(oval(CX, cy - 60, 440, 520, n=200), 118)[0]):
        if m[int(clamp(p[1], 0, H_ - 1)), int(clamp(p[0], 0, W - 1))] < 0.5: continue
        col, e = (('#f06a9a', '#ffd9e6'), ('#f4e6ee', '#ffffff'), ('#58b7d8', '#dcf6ff'))[i % 3]; [c.green(p[0] + math.cos(a) * 24, p[1] + math.sin(a) * 24, 46, a, '#3f9a92') for a in np.arange(4) * TAU / 4 + i]; c.rose(p[0], p[1], 40, col, e, tone(col, 0.3), i) if i % 2 else c.blossom(p[0], p[1], 34, col, e, tone(col, 0.35), i, 5, '#c23a72')
    P = lambda pts, close=True, n=10: bend([(CX + a * 300, cy + b * 300) for a, b in pts], close, n); both = lambda half: half + [(-a, b) for a, b in half[::-1]]
    # The cord: a coil that leaves the receiver and curls away under the birds.
    for s in (-1, 1):
        L = bend([(CX + s * 262, cy - 214), (CX + s * 352, cy - 130), (CX + s * 330, cy + 40), (CX + s * 318, cy + 220), (CX + s * 200, cy + 340), (CX + s * 60, cy + 372), (CX, cy + 330)], n=60); d = np.gradient(L, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([-d[:, 1], d[:, 0]], 1); w = np.linspace(0, TAU * 46, len(L)); Q = L + N * (np.sin(w) * 15)[:, None] + d * (np.cos(w) * 9)[:, None]; bits = [Q[i:i + 9] for i in range(0, len(Q) - 8, 8)]; c.lines([lined(b, 10) for b in bits], ink, clip=m); c.lines([lined(b, 5.4) for b in bits], '#ff8fb5', clip=m)
    body = P(both([(0.30, -0.36), (0.42, -0.26), (0.52, 0.00), (0.66, 0.34), (0.86, 0.64), (0.90, 0.80), (0.78, 0.87), (0.40, 0.885)]), True, 14); c.shape(body, '#e0386e', '#7a1244', math.pi / 2, ink, 5, 0.9, up=0.0006, clip=m); q = c.mask([around(body, -16)]); S, F = filigree(q * (1 - c.mask([oval(CX, cy + 76, 172)])), 44, 12, CX, 3.4, 4); c.leafed(both_(S), q); [c.blossom(px, py, R * 1.7, '#fbe3ea', '#ffffff', '#7a1244', i, 5, '#c23a72') for i, (qx, py, R) in enumerate(F) for px in (qx, W - qx)]
    c.leafed([rim(around(body, -13), 4)], m); [c.shape(P([(s * 0.30, -0.33), (s * 0.44, -0.40), (s * 0.50, -0.62), (s * 0.40, -0.64), (s * 0.34, -0.48), (s * 0.18, -0.42), (s * 0.16, -0.34)]), '#c22a60', '#7a1244', math.pi / 2, ink, 4, 0.6, clip=m) for s in (-1, 1)]
    c.shape(P(both([(0.10, -0.875), (0.42, -0.86), (0.72, -0.77), (0.92, -0.62), (1.075, -0.42), (1.065, -0.27), (0.94, -0.20), (0.70, -0.225), (0.60, -0.33), (0.635, -0.47), (0.56, -0.60), (0.34, -0.685)]), True, 12), '#f0487e', '#8a1650', math.pi / 2, ink, 5, 0.9, up=0.0008, clip=m); c.leafed([lined(P([(-0.86, -0.61), (-0.68, -0.735), (-0.40, -0.818), (0, -0.84), (0.40, -0.818), (0.68, -0.735), (0.86, -0.61)], False), 4)] + [lined(P([(s * 0.99, -0.52), (s * 0.80, -0.44), (s * 0.63, -0.42)], False), 5) for s in (-1, 1)], m); [c.lily(CX + s * 256, cy - 104, 36, math.pi / 2, '#fbe3ea', '#ffffff', '#7a1244') for s in (-1, 1)]
    # The dial, pearl under a silver wheel.
    dx, dy = CX, cy + 76; c.shape(oval(dx, dy, 170, n=120), ink, clip=m); c.leafed([oval(dx, dy, 165, n=120)], m, 0.2); c.shape(oval(dx, dy, 150, n=120), '#2a1236', clip=m); c.pearl([oval(dx, dy, 145, n=120)], 9, 30, m)
    for i in range(12): a = -math.pi / 2 + i * TAU / 12; px, py = dx + math.cos(a) * 104, dy + math.sin(a) * 104; c.shape(oval(px, py, 24, n=40), '#c22a60', '#5a0e36', math.pi / 2, ink, 3, clip=m); c.blossom(px, py, 15, '#fbe3ea', '#ffffff', '#7a1244', i, 5, '#f06a9a')
    c.shape(oval(dx, dy, 62, n=60), '#15597a', '#0c2f4c', math.pi / 2, ink, 3, 0.5, clip=m); c.rose(dx, dy, 48, '#f06a9a', '#ffd9e6', '#5a0e36'); [c.bird(CX - s * 318, cy + 208, 176, s < 0, '#4fb0c8', '#1f4f9a', '#fbe6ee', ink, sing=True) for s in (1, -1)]
    for i in range(34):
        px, py = CX + (r.random() - 0.5) * 900, CY + 470 + r.random() * 200
        if m[int(py), int(px)] > 0.6: c.petal(px, py, 24, r.random() * TAU, 9, '#f06a9a', '#ffd9e6', '#7a1244')


MINI = {'golden-dreams': night_garden, 'clair-de-lune': moon_water, 'daylight': morning, 'mind': drifting, 'hotline': ringing}


def both_(S): return S + [np.asarray(s) * [-1, 1] + [W, 0] for s in S]


def fill_field(c, q, free, R, w, seed, plain=False):
    S, F = filigree(free, R, 11, CX, w, seed); S = both_(S); F = F + [(W - a, b, r) for a, b, r in F]
    if plain: c.leafed(S + [z for x, y, r in F for z in flower(x, y, r * 1.1, 6 if r > 24 else 5)])
    else: flowered(c, q, S, F, seed)


def border(c, q, kind):
    """The band round the field: a vine, stars and pearls, the scales of a fish, or roses."""
    X, A = along(rect(127, 127, W - 127, H_ - 127, 40), 13); s = np.arange(len(X)); N = np.stack([-np.sin(A), np.cos(A)], 1); pick = lambda n: [int((i + 0.5) * len(X) / n) % len(X) for i in range(n)]
    if kind == 'vine':
        wave = X + N * (24 * np.sin(s / len(X) * TAU * 44))[:, None]; c.leafed([lined(np.concatenate([wave, wave[:2]]), 4.2)])
        for i, j in enumerate(pick(88)):
            side = 1 if i % 2 == 0 else -1; p = X[j] - N[j] * side * 6; [c.green(p[0], p[1], 34, A[j] + d, tone(q['leaf'], 1.12), w) for d, w in ((0.75, 1), (math.pi - 0.75, -1))]
            c.lily(p[0], p[1], 24, A[j] - side * math.pi / 2, *q['flowers'][i // 2 % 3], '#1a1226') if i % 4 == 0 else c.blossom(p[0], p[1], 19, *q['flowers'][(i // 2 + 1) % 3], '#1a1226', i, 5, '#b83a58')
    elif kind == 'stars':
        for i, j in enumerate(pick(64)):
            p = X[j]
            if i % 2: c.leafed([star(p[0], p[1], 40, 8, 0.70), star(p[0], p[1], 27, 8, 0.70)][:1]); c.shape(star(p[0], p[1], 31, 8, 0.70), q['corner'], tone(q['corner'], 0.6)); c.pearl([oval(p[0], p[1], 13, n=24)], i, 14)
            else: c.leafed([leaf(p[0] + math.cos(A[j] + b) * 5, p[1] + math.sin(A[j] + b) * 5, 34, A[j] + b, 0.42, 0.0) for b in np.arange(4) * math.pi / 2] + [oval(p[0] + math.cos(A[j] + b) * 24, p[1] + math.sin(A[j] + b) * 24, 4, n=12) for b in np.arange(4) * math.pi / 2 + math.pi / 4])
    elif kind == 'scales':
        m = c.mask([rect(82, 82, W - 82, H_ - 82)]) * (1 - c.mask([rect(172, 172, W - 172, H_ - 172)])); k = 46; tint = (q['flowers'][1][0], mix(q['flowers'][1][0], '#0b2c38', 0.45), q['flowers'][2][0], mix(q['flowers'][1][0], '#d2f1ee', 0.5))
        for r_ in range(int(H_ / (k * 0.5)) + 2, -1, -1):
            for i in range(-1, W // k + 2):
                x_, y_ = (i + 0.5 * (r_ % 2)) * k, r_ * k * 0.5
                if not (60 < x_ < W - 60 and 60 < y_ < H_ - 60) or (205 < x_ < W - 205 and 205 < y_ < H_ - 205): continue
                c.shape(oval(x_, y_, k * 0.5, n=26), tint[(i * 7 + r_ * 3) % 4 if (i + r_) % 5 else 2], tone(tint[(i * 7 + r_ * 3) % 4], 0.55), math.pi / 2, '#eaf4f4', 3, clip=m)
    else:
        for i, j in enumerate(pick(60)):
            p = X[j]; [c.green(p[0], p[1], 46, A[j] + d, tone(q['leaf'], 1.1), w) for d, w in ((0.45, 1), (math.pi - 0.45, -1), (-0.5, -1), (math.pi + 0.5, 1))]; c.rose(p[0], p[1], 33, *q['flowers'][i // 2 % 2], tone(q['flowers'][i // 2 % 2][0], 0.32), i) if i % 2 else c.blossom(p[0], p[1], 23, *q['flowers'][2], '#4a1230', i, 5, '#c23a72')


FRAME = {'golden-dreams': ('vine', lambda: arch(CX, 1650, 500, 1345)), 'clair-de-lune': ('stars', lambda: lobed(CX, 900, 560, 600, 12, 0.055, 0.0)), 'daylight': ('vine', lambda: lobed(CX, CY, RX, RY)), 'mind': ('scales', lambda: lobed(CX, CY, 500, 655, 28, 0.035, 0.0)), 'hotline': ('roses', lambda: lobed(CX, CY, 505, 650, 8, 0.11, 0.0))}


ARCHED = ('golden-dreams', 'fur-elise', 'idea1')


def inside(c, m, draw):
    """The picture ends at its frame, whatever leans out of it."""
    was = {k: getattr(c, k).copy() for k in ('rgb', 'up', 'rough', 'metal', 'coat', 'foil')}; draw(c, m)
    for k, a in was.items(): q = m[..., None] if a.ndim == 3 else m; setattr(c, k, a * (1 - q) + getattr(c, k) * q)


def front_side(c, q, n, L, draw, frame):
    # Silver lines, the band, and the field inside.
    kind, form = frame; band = c.mask([rect(76, 76, W - 76, H_ - 76)]) * (1 - c.mask([rect(178, 178, W - 178, H_ - 178)])); over(c.rgb, mix(q['band'], '#0a0f1a', 0.12), band * 0.94); border(c, q, kind); c.leafed([rim(rect(d, d, W - d, H_ - d), w) for d, w in ((48, 7), (62, 3), (76, 4), (178, 4), (190, 3), (200, 6))])
    med = form(); outer = swell(med, 62); cart = cartouche(CX, 1888, 790, 168); inn = c.mask([rect(200, 200, W - 200, H_ - 200)]); clear = inn * (1 - c.mask([swell(med, 84)])) * (1 - c.mask([swell(cart, 44)]))
    # Corner pieces, cut like quarters of another medallion; over the arch, the two sides of its head.
    big = lobed(0, 0, 420, 520, 16, 0.10, 0.06); C = [rect(220, 220, W - 220, 1010)] if n in ARCHED else [big + np.float32([a, b]) for a in (200, W - 200) for b in (200, H_ - 200)]; cor = c.mask(C) * clear; rest = clear * (1 - c.mask([swell(p, 16) for p in C]))
    if kind == 'stars':
        r = np.random.default_rng(4); c.leafed([star(200 + r.random() * (W - 400), 200 + r.random() * (H_ - 400), 4 + r.random() ** 3 * 22, 4 if r.random() < 0.6 else 8, 0.34) for _ in range(620)], rest)
    else: fill_field(c, q, rest, 72, 4.4, 2)
    over(c.rgb, hexc(q['corner']) * (0.86 + 0.14 * clamp(noise(W, H_, 200, 4, 9) + 0.5))[..., None], cor); c.leafed([ruled_round(p, -7, 6) for p in C] + [ruled_round(p, 9, 2.6) for p in C], clear); fill_field(c, {k: v for k, v in q.items() if k != 'stem'}, (blur(cor, 5) > 0.93).astype(np.float32), 92, 4.6, 7)
    # The medallion: a dark band with pearls between two silver rims, then the picture.
    dark = q['deep'] if 'stem' not in q else '#123f46'; c.shape(outer, dark, up=0.0008); c.leafed([ruled_round(med, 60, 7), ruled_round(med, 10, 8), ruled_round(med, 48, 2.6)]); c.pearl([oval(p[0], p[1], 9.5 if i % 2 else 6, n=20) for i, p in enumerate(along(swell(med, 30), 37)[0])], 11, 13); m = c.mask([swell(med, 5)]); inside(c, m, draw) if n not in SONGS else draw(c, m)
    c.rgb *= (1 - 0.38 * m * (1 - smooth(0, 34, cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 5))))[..., None]; c.leafed([ruled_round(med, 8, 9)])
    c.shape(swell(cart, 20), dark, up=0.0008); c.leafed([ruled_round(cart, 18, 6), ruled_round(cart, 0, 3)]); c.shape(swell(cart, -1), q['corner'], tone(q['corner'], 0.6), math.pi / 2)
    if n == 'golden-dreams': c.named(word(W, H_, L[n + '-native'], CX, 1848, wide=640, tall=92)); c.named(word(W, H_, L[n + '-title'], CX, 1911, wide=420, tall=27)); c.named(word(W, H_, L[n + '-by'], CX, 1948, wide=640, tall=27))
    else: by = L[n + '-by']; two = ', words' in SAID[n]['credit']; c.named(word(W, H_, L[n + '-title'], CX, 1868 - 14 * two, wide=740, tall=66)); c.named(word(W, H_, by, CX, 1932 - 2 * two, wide=660 if two else 620, tall=58 if two else 26))


def plain_side(c, q):
    """A closed book of the set: scrolls and medallion in silver alone."""
    med = lobed(CX, H_ / 2, 400, 560); c.leafed([rim(rect(e, e, W - e, H_ - e), w) for e, w in ((48, 7), (62, 3), (150, 3), (164, 6))]); X, A = along(rect(106, 106, W - 106, H_ - 106), 62); c.leafed([z for p, a in zip(X, A) for z in flower(p[0], p[1], 18, 5) + [leaf(p[0] + math.cos(a) * 14, p[1] + math.sin(a) * 14, 24, a, 0.4, 0.2)]])
    big = lobed(0, 0, 420, 520, 16, 0.10, 0.06); C = [big + np.float32([a, b]) for a in (164, W - 164) for b in (164, H_ - 164)]; inn = c.mask([rect(170, 170, W - 170, H_ - 170)]); cm = np.maximum(c.mask([med]), c.mask(C) * inn); over(c.rgb, q['corner'], cm * 0.8); c.leafed([ruled_round(p, 0, 6) for p in C] + [ruled_round(med, 0, 8), ruled_round(med, 20, 3)], inn)
    fill_field(c, q, (blur(cm, 5) > 0.95).astype(np.float32), 104, 4.6, 4, True); fill_field(c, q, (blur(inn * (1 - c.mask([swell(med, 30)] + [swell(p, 8) for p in C])), 4) > 0.95).astype(np.float32), 60, 4.6, 6, True)


def spine(q, L, n, plain):
    w, h = spine_size('lacquer'); sx = w * 0.60; c = ground(w, h, q, 9); c.leafed([rim(rect(-20, d, w + 20, h - d), 4) for d in (48, 62)] + [rect(60, 60, 64, h - 60), rect(w - 64, 60, w - 60, h - 60)]); free = c.mask([rect(76, 80, w - 76, h - 80)]); ys = [] if plain else [0.24 * h, 0.80 * h]; P = [lobed(sx, y, 146, 215, 12, 0.10, 0.10) for y in ys]
    if P: free *= 1 - c.mask([swell(p, 14) for p in P])
    S, F = filigree(free, 74, 11, None, 4.2, 5)
    if plain: c.leafed(S + [z for x, y, r in F for z in flower(x, y, r * 1.1, 6 if r > 24 else 5)]); return c
    flowered(c, q, S, F); [c.shape(p, q['corner'], tone(q['corner'], 0.6), math.pi / 2) for p in P]; c.leafed([z for p in P for z in (ruled_round(p, 0, 6), ruled_round(p, -14, 2.4))]); k = len(q['back'])
    for i in range(k): c.named(word(w, h, L[f'{n}-back{i}'], sx, ys[0] + (i - (k - 1) / 2) * 66, wide=226, tall=48))
    c.named(word(w, h, L[f'{n}-low'], sx, ys[1], wide=214, tall=34)); return c


def aged(c, seed=1):
    """What a hand, and then two hundred years, leave on it: thick and thin colour, hair cracks in the varnish, rubbed edges."""
    w, h = c.w, c.h; c.rgb = np.clip(c.rgb * (1 + 0.045 * noise(w, h, 26, 4, seed, 2.5) + 0.05 * noise(w, h, 300, 4, seed + 1))[..., None], 0, 1); a, b, _ = cells(w, h, 52, seed + 2, 1.0); crack = smooth(0.030, 0.004, b - a) * smooth(-0.1, 0.9, noise(w, h, 380, 4, seed + 3)); c.rgb *= (1 - 0.34 * crack)[..., None]; c.up -= 0.0005 * crack
    x, y = grid(w, h); e = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)); rub = smooth(16, 2, e + 7 * noise(w, h, 60, 5, seed + 4)) * 0.55; over(c.rgb, '#8d7a6c', rub); c.metal *= 1 - rub; c.coat *= 1 - 0.8 * rub


def make(out, names):
    from minis import BOOKS
    looks, draw, frame = {**SONGS, **{k: b[3] for k, b in BOOKS.items()}}, {**MINI, **{k: b[0] for k, b in BOOKS.items()}}, {**FRAME, **{k: b[1:3] for k, b in BOOKS.items()}}; names = names or [*looks, *PLAINS]
    jobs = {'golden-dreams-native': {'face': 'Noto Nastaliq Urdu:wght@600', 'text': SAID['golden-dreams']['native'], 'size': 300, 'joined': True}}; f = {'face': 'Marcellus SC', 'space': 0.05}
    for n, q in looks.items(): jobs |= {f'{n}-title': {**f, 'text': q['title'], 'size': 200}, f'{n}-by': {**f, 'text': SAID[n]['credit'].replace(', words', '\nwords'), 'size': 120, 'lead': 1.35}, f'{n}-low': {**f, 'text': SAID[n]['first'], 'size': 140}} | {f'{n}-back{i}': {**f, 'text': t, 'size': 150} for i, t in enumerate(q['back'])}
    L = letters(out / 'letters', jobs)
    for n in names:
        d = out / f'lacquer-{n}'; plain = n in PLAINS; q = PLAINS[n] if plain else looks[n]; c = ground(W, H_, q, 3 + len(n) + ord(n[-1])); plain_side(c, q) if plain else front_side(c, q, n, L, draw[n], frame[n])
        aged(c); c.write(d, 'front'); b = spine(q, L, n, plain); aged(b, 7); b.write(d, 'spine'); bound_with(d, n, q['hb'], q['ribbon']); print('drawn', n, flush=True)


if __name__ == '__main__': make(Path(sys.argv[1]), sys.argv[2:])
