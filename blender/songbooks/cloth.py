"""Illustrated cloth: woven boards printed with one picture that runs over the spine and the front, parts of it raised, its
lights in silver or coloured foil, the title in a face that fits the song: python cloth.py <build> [song...]
`idea1-smooth` is the same board without its threads, for the small pictures: threads and dots beat into a grid there."""
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from book import FRONT, spine_size
from brush import lined, mix, Paint
from ornament import arch, flower, leaf, rect, rim, scroll, star, swell
from paint import bend, blur, clamp, grid, line, noise, oval, over, put, smooth, TAU
from stuff import bound_with, letters, SAID, word

S0, H_ = spine_size(); W = FRONT[0]; ALL = S0 + W; MID = S0 + W // 2
SILVER = (0.88, 0.90, 0.92)
SONGS = {
    'golden-dreams': dict(cloth='#1d2459', hb=['#f0dfe6', '#3b3f86'], ribbon='#d98aa8', back='Golden Dreams', face='Cormorant Upright:wght@600'),
    'clair-de-lune': dict(cloth='#12314d', hb=['#d9e6ee', '#1f5270'], ribbon='#bcd3e2', back='Clair de Lune', face='Pinyon Script'),
    'daylight': dict(cloth='#f0d9c8', hb=['#ffffff', '#d98b78'], ribbon='#d9745e', back='On the Nature of Daylight', face='Jost:wght@400'),
    'mind': dict(cloth='#d9462f', hb=['#f6e7d4', '#0f5f70'], ribbon='#0f5f70', back='Where Is My Mind', face='Bowlby One'),
    'hotline': dict(cloth='#e0407c', hb=['#ffd3e2', '#4a1762'], ribbon='#6fd0e6', back='Hotline Bling', face='Righteous'),
}
PLAINS = {'plain': dict(cloth='#2d5a5f', hb=['#e8efee', '#2d5a5f'], ribbon='#e8efee')}


def weave(w, h, seed=1, pitch=7.4):
    """Linen: every thread a little thicker or thinner than the next, over and under by turns. Height 0..1, and each thread's own shade."""
    r = np.random.default_rng(seed); x, y = grid(w, h); x = x + 1.5 * noise(w, h, 130, 3, seed); y = y + 1.5 * noise(w, h, 130, 3, seed + 1); u, v = x / pitch, y / pitch; i, j = np.floor(u).astype(int), np.floor(v).astype(int); a, b = u - i, v - j; tw, tf = r.normal(1, 0.13, 1200), r.normal(1, 0.13, 1200); over_ = (i + j) % 2 == 0
    warp = np.sqrt(np.clip(1 - ((a - 0.5) / (0.5 * tw[i % 1200])) ** 2, 0, 1)) * (0.55 + 0.45 * np.where(over_, np.sin(b * math.pi), 0.25)); weft = np.sqrt(np.clip(1 - ((b - 0.5) / (0.5 * tf[j % 1200])) ** 2, 0, 1)) * (0.55 + 0.45 * np.where(over_, 0.25, np.sin(a * math.pi))); return np.maximum(warp, weft).astype(np.float32), np.where(warp > weft, tw[i % 1200], tf[(j + 300) % 1200]).astype(np.float32)


class Print(Paint):
    def __init__(self, w, h, col):
        super().__init__(w, h, col, 0.85, 0.0); self.speck = blur(np.random.default_rng(3).random((h, w)).astype(np.float32), 1.15); self.speck = (self.speck - self.speck.mean()) / self.speck.std() * 0.23 + 0.5

    def grain(self, m, col, t, k=1.0):
        """An ink dotted over what is there, thicker where t is higher."""
        over(self.rgb, col, m * smooth(0.40, 0.60, clamp(t) * 1.30 - 0.15 + (self.speck - 0.5)) * k)

    def sky(self, stops, m=None):
        """Flat inks, each breaking up into dots where the next begins."""
        y = grid(self.w, self.h)[1] / self.h; m = np.ones((self.h, self.w), np.float32) if m is None else m; over(self.rgb, stops[0][1], m)
        for (a, _), (b, col) in zip(stops, stops[1:]): self.grain(m, col, (y - a) / (b - a))

    def raised(self, m, up=0.0042, soft=5): self.up += up * blur(m, soft)

    def foiled(self, m, tint=SILVER, rough=0.17):
        k = m[..., None]; self.rgb = self.rgb * (1 - k) + np.float32(tint) * k; self.metal = np.maximum(self.metal, m); self.rough += (rough - self.rough) * m; self.foil = np.maximum(self.foil, m)

    def done(self, seed=1, threads=True):
        """The weave under the inks: ink sits on the threads and thins between them, foil lies flat on top."""
        w, h = self.w, self.h; up, own = weave(w, h, seed); f = self.foil; low = 1 - up
        if not threads: low = np.full_like(up, (low ** 1.4).mean() ** (1 / 1.4)); up, own = 1 - low, np.ones_like(own)
        self.rgb = np.clip(self.rgb * (1 + 0.10 * (own - 1) * 2 * (1 - f) - 0.40 * low ** 1.4 * (1 - 0.75 * f) + 0.03 * noise(w, h, 330, 5, seed + 5))[..., None], 0, 1); self.up += up * 0.0017 * (1 - 0.80 * f) + f * (0.00075 * noise(w, h, 95, 3, seed + 9) + 0.00022 * noise(w, h, 26, 2, seed + 10)); self.rough = np.where(f > 0.5, self.rough + 0.10 * low, 0.86); self.metal *= 1 - 0.45 * smooth(0.45, 0.8, low)
        x, y = grid(w, h); e = np.minimum(y, h - y); self.rgb *= (0.80 + 0.20 * smooth(0, 60, e))[..., None]


def cypress(c, x, base, h, w, m, r):
    c.shape(lined([(x, base), (x, base - h * 0.2)], 15, 11), '#4a3036', line='#1a1014', clip=m); t = np.linspace(0, 1, 40); s = np.sin(np.clip(t * 1.0 + 0.03, 0, 1) ** 0.62 * math.pi) ** 0.8; R = np.stack([x + w * s, base - h * 0.08 - h * 0.92 * t], 1); c.shape(np.concatenate([R, R[::-1] * [-1, 1] + [2 * x, 0]]), '#1f6a5a', '#0e3a3c', 0.3, '#081f24', 3, 0.8, clip=m)
    for i in range(30):
        yy = base - h * 0.10 - h * 0.86 * i / 30; ww = w * float(np.interp((i + 0.4) / 30, t, s)); n = max(1, int(ww * 2 / 17))
        for j in range(n): px = x - ww + (j + 0.5 + 0.25 * (i % 2)) * 2 * ww / (n + 0.25); c.shape(leaf(px, yy, 21, -math.pi / 2 + (px - x) / w * 0.55, 0.42, 0.1), mix('#2f8a70', '#8fd0a8', clamp((x - px) / w * 0.5 + 0.35 + 0.2 * r.random())), line='#0c302f', wide=1.5, clip=m)


def palace(c, m, mid, base):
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
    tiles(mid - 330, base - 236, mid + 330, base, 30, wall, '#7fb7c4', rose); [opening(mid + s * 232, base, 58, 176) for s in (-1, 1)]; shelf(mid - 346, mid + 346, base - 256, base - 234, 23)
    tiles(mid - 146, base - 330, mid + 146, base, 24, tile, '#bfe3e4', '#f3c3cf'); opening(mid, base, 92, 268); shelf(mid - 162, mid + 162, base - 352, base - 328, 11)
    tiles(mid - 116, base - 452, mid + 116, base - 352, 22, wall, '#e8a5b4', '#24407c'); [opening(mid + s * 72, base - 352, 25, 74) for s in (-1, 0, 1)]
    c.shape([(mid - 150, base - 450), (mid + 150, base - 450), (mid + 126, base - 474), (mid - 126, base - 474)], '#24407c', line=ink, clip=m); c.shape(bend([(mid - 128, base - 473), (mid - 92, base - 520), (mid - 30, base - 556), (mid, base - 598), (mid + 30, base - 556), (mid + 92, base - 520), (mid + 128, base - 473)]), tile, '#155a78', math.pi / 2, ink, 2.6, 0.5, clip=m)
    c.lines([lined(bend([(mid + k * 38, base - 476), (mid + k * 25, base - 524), (mid + k * 4, base - 566)]), 2.4, 1.4) for k in (-2, -1, 0, 1, 2)], '#8fd0d6', clip=m); c.leafed([oval(mid, base - 604, 8, n=16), lined([(mid, base - 596), (mid, base - 636)], 6, 1.5)], m)


# A head from the side, from its brow to its shoulders.
FACE = [(-0.62, -0.56), (-0.40, -0.92), (0.02, -1.08), (0.40, -0.98), (0.585, -0.76), (0.625, -0.54), (0.605, -0.40), (0.640, -0.27), (0.735, -0.10), (0.790, -0.005), (0.745, 0.040), (0.665, 0.050), (0.655, 0.095), (0.715, 0.140), (0.700, 0.185), (0.650, 0.205), (0.695, 0.240), (0.680, 0.300), (0.625, 0.330), (0.620, 0.390), (0.640, 0.470), (0.560, 0.565), (0.380, 0.570), (0.215, 0.600), (0.170, 0.740), (0.200, 0.940), (0.330, 1.120), (0.62, 1.26), (0.95, 1.40), (0.95, 1.75), (-0.98, 1.75), (-0.98, 1.36), (-0.62, 1.20), (-0.44, 1.00), (-0.42, 0.72), (-0.52, 0.42), (-0.70, 0.10), (-0.745, -0.26)]


def sprite(fn, w, h):
    """Something drawn on its own, to be set into a picture at any size."""
    a, b = Print(w, h, '#000000'), Print(w, h, '#ffffff'); fn(a); fn(b); return a.rgb, clamp(1 - np.abs(b.rgb - a.rgb).max(-1)), a.foil


def stick(c, s, x, y, k, ax=0.5, ay=1.0, turn=0.0, flip=False):
    """A sprite with its point (ax, ay) at x, y."""
    rgb, cov, foil = s; h, w = cov.shape; q = -1 if flip else 1; co, si = math.cos(turn) * k, math.sin(turn) * k; M = np.float32([[co * q, -si, 0], [si * q, co, 0]]); p = M[:, :2] @ np.float32([ax * w, ay * h]); M[:, 2] = [x - p[0], y - p[1]]; f = lambda a: cv2.warpAffine(blur(a, 0.4 / k) if k < 0.7 else a, M, (c.w, c.h), flags=cv2.INTER_LINEAR); a = f(cov); g = f(foil); c.rgb = c.rgb * (1 - a[..., None]) + f(rgb * cov[..., None]); c.metal = c.metal * (1 - a) + g; c.foil = c.foil * (1 - a) + g; c.rough = c.rough * (1 - a) + (0.85 * (1 - g) + 0.25 * g) * a


def crown(x, y, h, seed, depth=7, spread=0.52, lean=0.0):
    """A bare tree drawn flat: [(branch, width at its foot, at its end)], and where its twigs are."""
    r = np.random.default_rng(seed); B_, tips = [], []
    def grow(p, a, L, w, k):
        P = [p]; b = a
        for _ in range(5): b += r.normal() * 0.10 - 0.05 * math.sin(b + math.pi / 2) * (k < 4); P.append(P[-1] + L / 5 * np.array([math.cos(b), math.sin(b)]))
        B_.append((bend(P, n=5), w, w * 0.70)); 
        if k <= 2: tips.extend((q, b) for q in P[1:])
        if k == 0: return
        for s in ([-1, 1] if r.random() < 0.55 else [-1, 0.1, 1]): grow(P[-1], b + s * spread * (0.65 + 0.6 * r.random()), L * (0.70 + 0.16 * r.random()), w * (0.70 if s in (-1, 1) else 0.6), k - 1)
    grow(np.array([x, y], float), -math.pi / 2 + lean, h * 0.25, h * 0.050, depth); return B_, tips


def cloud_bank(c, m, y0, cols, seed, big=1.0, line='#1b2550'):
    """Clouds heaped in rows, every one with its curl."""
    r = np.random.default_rng(seed); n = len(cols)
    for k, (col, to, curl) in enumerate(cols):
        x = -60.0
        while x < c.w + 120:
            R = big * (92 + r.random() * 86) * (0.8 + 0.25 * k); y = y0 + k * 92 * big + r.normal() * 26; c.shape(oval(x, y, R, n=60), col, to, math.pi / 2, line, 3, 0.2, clip=m); c.shape(rect(x - R * 0.985, y, x + R * 0.985, y + R * 1.02), mix(col, to, 0.5), to, math.pi / 2, clip=m); c.shape(rect(x - R * 0.985, y + R, x + R * 0.985, c.h + 9), to, clip=m); q = scroll(x + R * 0.05, y - R * 0.08, R * 0.72, 0.9 if r.random() < 0.5 else 2.3, 1.2, 1 if r.random() < 0.5 else -1, 0.12, 60); c.shape(lined(q, 5.5, 3), curl, clip=m); x += R * (1.0 + 0.35 * r.random())


# ---- the five pictures, spine at the left, front from S0 on
def golden(c, L):
    """A garden asleep in the lap of the moon."""
    r = np.random.default_rng(7); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#10154a'), (0.42, '#272a78'), (0.70, '#5a4a9a'), (0.86, '#a86aa4')]); mx, my, R = MID + 10, 1100, 590; ix, iy, r2 = mx + 86, my - 214, 520
    c.leafed([star(r.random() * ALL, r.random() ** 1.15 * 1750, 3.5 + r.random() ** 4 * 22, 4 if r.random() < 0.72 else 8, 0.26) for _ in range(330)], 1 - c.mask([rect(MID - 640, 90, MID + 440, 460, 90)]))
    # Stars let down on threads.
    for x, L_, s in ((70, 520, 30), (178, 900, 40), (300, 360, 26), (420, 700, 34), (S0 + 96, 930, 30), (S0 + 1510, 640, 38), (S0 + 1420, 330, 26)): c.leafed([lined([(x, -5), (x, L_)], 2.6), star(x, L_ + s, s, 8, 0.48)]); c.shape(oval(x, L_ + s, s * 0.22, n=14), '#d1476b')
    moon = c.mask([oval(mx, my, R, n=240)]) * (1 - c.mask([oval(ix, iy, r2, n=240)])); q = np.hypot(grid(ALL, H_)[0] - mx, grid(ALL, H_)[1] - my); c.grain(np.exp(-((q - R) / 120).clip(0)) * (q > R - 4), '#b9a5e0', 0.80 * np.exp(-((q - R) / 105).clip(0))); c.raised(moon, 0.0060, 7)
    # The moon is laid in silver, engraved with its seas.
    x, y = grid(ALL, H_); tone_ = 0.5 + 0.30 * noise(ALL, H_, 230, 5, 4) + 0.18 * (y - my) / R; cut = smooth(0.0, 0.12, np.abs((((y + 0.5 * x) / 11.0 + 0.7 * noise(ALL, H_, 160, 3, 9)) % 1) - 0.5) * 2 - clamp(tone_ - 0.36) * 0.62); c.foiled(moon * cut); over(c.rgb, '#4a4a90', moon * (1 - cut)); c.metal *= 1 - moon * (1 - cut); c.foil *= 1 - moon * (1 - cut)
    # The garden, in the round of it.
    bowl = c.mask([oval(ix, iy, r2 + 3, n=240)]) * full; gy = 1262; X = np.linspace(ix - 420, ix + 420, 80); top = np.stack([X, gy + 30 * ((X - ix) / 380) ** 2 - 14 * np.cos((X - ix) / 90)], 1); lawn = c.mask([np.concatenate([top, [(ix + 420, 1500), (ix - 420, 1500)]])]) * bowl; over(c.rgb, '#2b7a62', lawn); c.grain(lawn, '#153f4c', (y - gy) / 130)
    def tree(px, py, h, seed, cols):
        B_, tips = crown(px, py, h, seed, 6, 0.55); [c.shape(lined(b, a, e), '#3a2440') for b, a, e in B_]; t = [tips[i] for i in r.integers(len(tips), size=int(h * 2.3))]
        for p, a in t: d = r.normal(size=2) * h * 0.035; c.lines([oval(p[0] + d[0] + math.cos(b) * h * 0.012, p[1] + d[1] + math.sin(b) * h * 0.012, h * 0.0105, n=8) for b in np.arange(5) * TAU / 5 + a], cols[int(r.integers(len(cols)))])
    tree(ix - 292, gy + 20, 330, 5, ('#f6b9cc', '#ffe3ea', '#e8809e')); tree(ix + 300, gy + 24, 300, 9, ('#ffffff', '#f3dff0', '#c9a5dc'))
    def house(p): palace(p, np.ones((p.h, p.w), np.float32), 450, 700)
    stick(c, sprite(house, 900, 720), ix, gy + 8, 0.66, 0.5, 700 / 720)
    def cyp(p): cypress(p, 110, 545, 520, 80, None, np.random.default_rng(2))
    cs = sprite(cyp, 220, 560); [stick(c, cs, ix + a, gy + b, k) for a, b, k in ((-212, 26, 0.72), (-150, 40, 0.50), (214, 26, 0.76), (156, 40, 0.52))]
    for i in range(70): px = ix + (r.random() - 0.5) * 620; py = gy + 34 + r.random() * 70; c.lines([leaf(px, py, 18, -math.pi / 2 + d, 0.24, 0.2) for d in (-0.6, 0, 0.6)], ('#6fc09a', '#a9dcb4')[i % 2], clip=bowl); i % 2 or c.shape(oval(px, py - 16, 5.5, n=10), ('#ff9db4', '#ffffff', '#ff7d6a')[i % 3], clip=bowl)
    # Its water runs over the edge and falls to the clouds.
    F = [np.stack([ix - 42 + d + 26 * np.sin(t * 2.4 + d * 0.05) * t + (d) * 0.9 * t, gy + 18 + t * 700], 1) for d in range(-34, 35, 6) for t in [np.linspace(0, 1, 50)]]; veil = c.mask([np.concatenate([F[0], F[-1][::-1]])]); over(c.rgb, '#8fb8ea', veil * 0.80); c.grain(veil, '#e9f3ff', 0.25 + 0.55 * (y - gy) / 700); c.leafed([lined(f[int(r.random() * 9):], 3.4, 1.6) for f in F])
    cloud_bank(c, full, 1770, [('#c9b0e0', '#8f7fc4', '#5a4a9a'), ('#f3cfe0', '#c99ccf', '#8a5aa8'), ('#ffffff', '#e6cfe8', '#b98ac4')], 3, 1.12, '#2a2560')
    c.foiled(fit(c, L['native'], MID - 108, 268, 960, 310)); en = fit(c, L['title'], MID, 2030, 860, 130); ink(c, en, '#2a2560'); ink(c, fit(c, L['by'], MID, 2150, 800, 46), '#2a2560')


def fit(c, m, x, y, wide, tall, turn=0.0): return word(c.w, c.h, m, x, y, wide, tall, turn)
def ink(c, m, col): over(c.rgb, col, m); c.metal *= 1 - m; c.foil *= 1 - m; c.up -= 0.0012 * blur(m, 1.5)


def clair(c, L):
    """A piano on the water, and the moon behind it."""
    r = np.random.default_rng(5); x, y = grid(ALL, H_); hz = 1398; mx, my, R = MID + 70, 872, 440; c.sky([(0.0, '#0b2140'), (0.30, '#17466c'), (0.50, '#3f86a0'), (0.62, '#a3cdd0')]); q = np.hypot(x - mx, y - my)
    for i in range(5): c.grain((q > R - 3) * 1.0 * (y < hz), ('#2f6f90', '#4a93a8', '#6fb0ba', '#a8d3d2', '#dcefe8')[i], 0.80 - (q - R) / (520 - i * 92))
    c.leafed([star(r.random() * ALL, r.random() * 900, 3 + r.random() ** 4 * 13, 4, 0.28) for _ in range(150)], (q > R + 60) * (1 - c.mask([rect(MID - 370, 50, MID + 460, 390, 80)])))
    disc = c.mask([oval(mx, my, R, n=260)]); sea = 0.42 + 0.36 * noise(ALL, H_, 330, 6, 12) + 0.10 * noise(ALL, H_, 60, 4, 13); ring = np.minimum.reduce([np.abs(np.hypot(x - mx - a, y - my - b) - s) / 9 for a, b, s in ((150, 190, 46), (-190, 230, 34), (60, -250, 28), (240, -60, 38), (-60, 300, 52), (-250, -120, 24), (110, 40, 20))]); line_ = np.abs(((np.hypot(x - mx + 900, y - my + 900) / 10.5) % 1) - 0.5) * 2; cut = smooth(0.0, 0.16, line_ - clamp(sea - 0.30) * 0.95) * smooth(0.5, 1.1, ring); c.raised(disc, 0.0060, 8); over(c.rgb, '#7fa9bc', disc); c.foiled(disc * cut)
    cloud_bank_line(c, (q > 0) * 1.0, r)
    # Hills, then the water in cut strokes, the moon's road down the middle of it.
    for b, a, col, to, s in ((hz, 210, '#5f9db0', '#8fc4c8', 1.0), (hz, 128, '#2f6c86', '#5a9aac', 4.0), (hz, 66, '#174a66', '#2f6c86', 2.2)): X = np.linspace(-20, ALL + 20, 300); Y = b - a * (0.44 + 0.30 * np.sin(X / 260 + s) + 0.18 * np.sin(X / 97 + s * 2) + 0.05 * np.sin(X / 23)); m = c.mask([np.concatenate([np.stack([X, Y], 1), [(ALL + 20, b), (-20, b)]])]); over(c.rgb, col, m); c.grain(m, to, (y - (b - a)) / a * 0.9)
    w = c.mask([rect(-5, hz, ALL + 5, H_ + 5)]); over(c.rgb, '#12506e', w); c.grain(w, '#0a2c4a', (y - hz) / 420); c.grain(w, '#061a33', (y - hz - 330) / 560)
    for i in range(1500):
        u = r.random() ** 0.72; yy = hz + 6 + u * 860; road = 70 + 330 * u; on = r.random() < 0.62; xx = mx - 30 + r.normal() * road * 0.62 if on else r.random() * ALL; l = (14 + 74 * u) * (0.4 + r.random()); h = 1.8 + 6.4 * u; P = bend([(xx - l, yy), (xx, yy - h * 0.75), (xx + l, yy), (xx, yy + h * 0.65)], True, 5); c.leafed([P]) if on and abs(xx - mx) < road * 1.5 else c.shape(P, ('#1f7490', '#3a94a8', '#0c3a5a')[i % 3], alpha=0.85)
    # The piano, its lid up, and someone at it.
    px, py, k = MID - 30, 1560, 1.36; dark, edge = '#071326', '#23486a'; P = lambda pts, sm=True, cl=True: put(bend(pts, cl, 10) if sm else pts, px, py, k)
    refl = c.mask([put(bend([(-330, 6), (-200, 26), (340, 20), (330, 150), (120, 250), (-140, 230), (-330, 120)], True), px, py, k)]); c.grain(refl, '#04101f', 0.92 - (y - py) / 360)
    for i in range(46): yy = py + 14 + i * 7.6; l = 30 + r.random() * 160; xx = px + (r.random() - 0.5) * 700; c.shape(bend([(xx - l, yy), (xx, yy - 3), (xx + l, yy), (xx, yy + 3)], True, 5), '#2a7f98' if i % 3 else '#a9d3da', alpha=0.8)
    c.shape(P([(-168, -248), (-150, -390), (-122, -520), (-60, -536), (20, -512), (96, -462), (160, -404), (238, -372), (306, -330), (338, -278), (336, -248)]), dark, edge, 0.3, '#040c18', 3); c.lines([lined(P([(-116, -508), (-58, -522), (18, -498), (92, -449), (156, -392), (234, -359), (300, -318), (326, -276)], cl=False), 7, 3)], '#bfe3ea'); c.shape(P([(150, -250), (158, -250), (128, -388), (121, -386)], False), '#0a1a30')
    c.shape(P([(-238, -250), (340, -250), (356, -236), (352, -196), (330, -176), (-196, -176), (-206, -196), (-240, -200)], False), dark, edge, math.pi * 0.5, '#040c18', 3); c.lines([lined(P([(-196, -243), (340, -243)], False, False), 5, 3)], '#7fb7c6'); c.shape(P([(-262, -222), (-196, -222), (-196, -206), (-262, -206)], False), '#e9f2f2', line='#040c18', wide=2); [c.shape(P([(-256 + j * 9, -222), (-251 + j * 9, -222), (-251 + j * 9, -213), (-256 + j * 9, -213)], False), '#040c18') for j in range(6)]
    c.shape(P([(-176, -250), (-150, -250), (-122, -336), (-146, -340)], False), '#e9f2f2', '#a9c9d2', 1.2, '#040c18', 2); [c.lines([lined(P([(-160 + j * 6.5, -262 - j * 17), (-139 + j * 6.5, -262 - j * 17)], False, False), 1.8)], '#23486a') for j in range(4)]
    for a, b in ((-176, -190), (190, 196), (306, 318)): c.shape(P([(a - 13, -178), (a + 15, -178), (a + 7, -30), (a + 11, -14), (a - 5, -14), (a - 3, -30)], False), dark, edge, 0, '#040c18', 2); c.shape(oval(px + (a + 3) * k, py - 6 * k, 9 * k), '#7fb7c6', line='#040c18', wide=2)
    c.lines([lined(P([(-40, -178), (-46, -40)], False, False), 6), lined(P([(-14, -178), (-20, -40)], False, False), 6), lined(P([(-62, -36), (2, -36)], False, False), 10)], dark)
    c.shape(P([(-420, -128), (-316, -128), (-312, -112), (-424, -112)], False), dark, line='#040c18'); [c.shape(P([(a, -112), (a + 9, -112), (a + 5, -4), (a - 1, -4)], False), dark) for a in (-414, -330)]
    coat = P([(-404, -128), (-416, -200), (-408, -286), (-384, -338), (-352, -352), (-322, -334), (-306, -290), (-304, -224), (-306, -170), (-262, -160), (-224, -150), (-206, -120), (-204, -60), (-196, -14), (-170, -6), (-172, 2), (-226, 2), (-232, -60), (-240, -110), (-300, -112), (-330, -118), (-388, -112), (-420, -40), (-436, -34), (-428, -90)]); c.shape(coat, '#0b1c34', '#1d3f60', math.pi, '#040c18', 3); c.shape(P([(-362, -330), (-330, -322), (-306, -280), (-272, -246), (-238, -232), (-214, -232), (-216, -222), (-244, -214), (-290, -224), (-330, -256), (-356, -290)]), '#12294a', '#2a567a', 0, '#040c18', 2.6); c.shape(P([(-222, -236), (-200, -234), (-196, -226), (-218, -220)]), '#f0d9cc', line='#040c18', wide=2)
    c.shape(P([(-362, -344), (-336, -346), (-332, -372), (-356, -374)]), '#f0d9cc', line='#040c18', wide=2); c.shape(P([(-372, -400), (-362, -428), (-336, -434), (-316, -420), (-312, -404), (-302, -392), (-311, -386), (-312, -370), (-326, -360), (-350, -366), (-366, -380)]), '#f0d9cc', '#c99e92', 2.6, '#040c18', 2.4); c.shape(P([(-316, -418), (-326, -442), (-356, -446), (-384, -426), (-388, -396), (-378, -372), (-360, -362), (-352, -384), (-346, -404), (-334, -414)]), '#1a1420', '#4a3a48', math.pi, '#040c18', 2.4); c.lines([lined(P([(-404, -290), (-386, -332), (-356, -347)], cl=False), 5, 2), lined(P([(-388, -404), (-374, -430), (-350, -442)], cl=False), 4, 2)], '#bfe3ea')
    # A willow over the spine.
    bark = '#0a1c30'; B_ = [([(40, 1500), (70, 1180), (60, 880), (120, 560), (240, 300), (330, 120), (380, -20)], 96, 46), ([(96, 640), (20, 440), (-30, 260)], 44, 22), ([(210, 350), (380, 230), (600, 170), (780, 190), (900, 150)], 40, 9), ([(300, 180), (470, 60), (660, 20), (820, 50)], 30, 8), ([(150, 500), (330, 420), (500, 430)], 24, 7)]; [c.shape(lined(bend(P_, n=16), a, b), bark, '#1d3f5a', 0.2, '#040c18', 3) for P_, a, b in B_]
    for P_, a, b in B_[1:] + [([(60, 60), (200, 30), (400, 0), (620, -10), (800, 0), (930, -8)], 1, 1)]:
        Q = bend(P_, n=16)
        for i in range(int(len(Q) * 0.62)):
            p = Q[int(r.integers(int(len(Q) * 0.12), len(Q)))]; L_ = 190 + r.random() * 420 * (1 - 0.55 * clamp((p[0] - 300) / 800)); sway = 40 + 50 * r.random(); s = bend([p, p + [sway * 0.5, L_ * 0.35], p + [sway * 0.8, L_ * 0.7], p + [sway * 0.7, L_]], n=8); col = ('#0f3a4a', '#1c5a62', '#2f7f7c', '#6fb7a4')[int(r.integers(4))]; S = [lined(s, 2.4, 1.2)]
            for j in range(3, len(s) - 1): S += [leaf(s[j][0], s[j][1], 30 + 10 * r.random(), math.pi / 2 + w_ * 0.42, 0.22, 0.2, w_) for w_ in (-1, 1)]
            c.lines(S, col)
    c.foiled(fit(c, L['title'], MID + 44, 196, 740, 200)); ink(c, fit(c, L['by'], MID + 44, 346, 560, 54), '#f2f6ff')


def cloud_bank_line(c, m, r):
    """Long thin clouds that cross the moon."""
    for cx, cy, w, col, to in ((MID - 300, 640, 380, '#2f6f90', '#5a9fb4'), (MID + 420, 960, 420, '#3f86a0', '#8fc4c8'), (MID - 60, 1064, 300, '#5a9fb4', '#a8d3d2'), (330, 1090, 420, '#2f6f90', '#5a9fb4'), (MID + 560, 420, 260, '#1f567c', '#3f86a0')):
        X = np.linspace(-1, 1, 60); up = 34 * (1 - X ** 2) ** 0.6 * (0.7 + 0.3 * np.abs(np.sin(X * 7 + cx))); dn = 12 * (1 - X ** 2) ** 0.8; P = np.concatenate([np.stack([cx + X * w, cy - up], 1), np.stack([cx + X * w, cy + dn], 1)[::-1]]); q = c.mask([P]) * m; over(c.rgb, col, q); c.metal *= 1 - q; c.foil *= 1 - q; c.grain(q, to, 0.9 - (grid(ALL, H_)[1] - cy + 34) / 60); c.leafed([lined(np.stack([cx + X[6:-6] * w, (cy - up - 1)[6:-6]], 1), 1, 1, 4)])


def daylight(c, L):
    """First light behind one tree."""
    r = np.random.default_rng(9); x, y = grid(ALL, H_); sx, sy, R = MID + 150, 1196, 236; q = np.hypot(x - sx, y - sy); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#6fa6bf'), (0.24, '#a5cdd0'), (0.42, '#f3dcc8'), (0.56, '#f7b99c')])
    # The light goes out in rings, then in long blades.
    for i, col in enumerate(('#f9cdb0', '#fbdcc2', '#fdeada', '#fff6ec')): c.grain(full, col, 1.05 - q / (980 - i * 190))
    ang = np.arctan2(y - sy, x - sx); blades = smooth(0.35, 0.75, 0.5 + 0.5 * np.sin(ang * 34 + 1.2 * np.sin(ang * 5))) * smooth(R * 1.05, R * 2.0, q); c.grain(blades, '#fffaf3', 0.98 - q / 1750); c.leafed([lined([(sx + math.cos(a) * R * 1.16, sy + math.sin(a) * R * 1.16), (sx + math.cos(a) * l, sy + math.sin(a) * l)], 7, 1.5) for i in range(60) for a in [i / 60 * TAU + 0.05] for l in [(1500, 700, 980, 620)[i % 4]]], full)
    disc = c.mask([oval(sx, sy, R, n=200)]); c.raised(disc, 0.005, 7); c.foiled(disc, (0.95, 0.93, 0.92), 0.22); [c.lines([rim(oval(sx, sy, R - 14 - i * 17, n=160), 2.6)], '#f0b79c') for i in range(4)]
    for b, a, col, to, s, f in ((1400, 230, '#cfa9b4', '#f3c9bd', 1.4, 1.0), (1470, 200, '#a585a4', '#dba9ae', 3.9, 1.25), (1560, 190, '#6f6a92', '#b48aa4', 0.3, 0.9), (1660, 150, '#3f5a80', '#7f7c9e', 2.8, 1.4)):
        X = np.linspace(-20, ALL + 20, 400); rug = np.interp(X, np.arange(-40, ALL + 80, 26), np.convolve(r.normal(size=len(np.arange(-40, ALL + 80, 26))), [0.3, 0.4, 0.3], 'same')) * 13; Y = b - a * (0.55 + 0.36 * np.sin(X / 270 * f + s) + 0.18 * np.sin(X / 104 * f + s * 2.1)) + rug; m = c.mask([np.concatenate([np.stack([X, Y], 1), [(ALL + 20, H_ + 9), (-20, H_ + 9)]])]); c.metal *= 1 - m; c.foil *= 1 - m; over(c.rgb, col, m); top = np.interp(x[0], X, Y)[None, :]; c.grain(m, to, 0.98 - (y - top) / (a * 1.05)); c.grain(m * np.exp(-((x - sx) / 420) ** 2), '#fbd3bd', 0.82 - (y - top) / 80)
    X = np.linspace(-20, ALL + 20, 300); hill = lambda q_: 1840 - 178 * np.exp(-((q_ - (MID - 150)) / 520) ** 2) + 18 * np.sin(q_ / 160); m = c.mask([np.concatenate([np.stack([X, hill(X)], 1), [(ALL + 20, H_ + 9), (-20, H_ + 9)]])]); over(c.rgb, '#1f5a5a', m); c.grain(m, '#4f9a78', 0.86 - (y - hill(x)) / 190); c.grain(m * np.exp(-((x - sx + 160) / 520) ** 2), '#f3cdb0', 0.62 - (y - hill(x)) / 90); c.grain(m, '#123c46', (y - hill(x) - 190) / 280)
    # The tree: every leaf cut on its own, lit on the side of the sun.
    tx, ty = MID - 190, hill(MID - 190) + 16; B_, tips = crown(tx, ty, 1010, 28, 7, 0.50, 0.03)
    for s in (-1, 1): [c.shape(lined(bend([(tx + s * 10, ty - 50), (tx + s * (46 + 34 * i), ty + 6 + 8 * i), (tx + s * (120 + 62 * i), ty + 34 + 18 * i)]), 26 - 5 * i, 2), '#2a2036') for i in range(3)]
    [c.shape(lined(b, a, e), '#2a2036') for b, a, e in B_]; [c.lines([lined(b + [a * 0.30, 0], max(1.6, a * 0.16), max(1.2, e * 0.12))], '#f3a98c') for b, a, e in B_ if a > 9]; order = sorted((tips[i] for i in r.integers(len(tips), size=4600)), key=lambda t: -np.hypot(t[0][0] - sx, t[0][1] - sy))
    for i, (p, a) in enumerate(order): p = p + r.normal(size=2) * 19; lit = clamp(1.12 - math.hypot(p[0] - sx, p[1] - sy) / 760 + 0.22 * r.normal()); c.shape(leaf(p[0], p[1], 20 + 9 * r.random(), r.random() * TAU, 0.46, 0.2), ('#1c4a50', '#2f6f62', '#5a9a72', '#a9c48a', '#f7d9b8', '#fff1e2')[int(clamp(lit * 5.4, 0, 5))])
    c.leafed([leaf(p[0] + 9, p[1] + 5, 22, r.random() * TAU, 0.46, 0.2) for p, a in order[-900::14]])
    for i in range(520): px = r.random() * ALL; py = hill(px) + 20 + r.random() ** 0.8 * 420; k = 0.6 + (py - 1700) / 420; c.lines([leaf(px, py, 34 * k, -math.pi / 2 + d + 0.15, 0.16, 0.25) for d in (-0.5, -0.1, 0.4)], ('#2f7a68', '#5aa07c', '#143f48', '#7fb88a')[i % 4]); i % 4 or c.blossom(px, py - 28 * k, 9 * k, *(('#ffffff', '#ffffff'), ('#f7a58f', '#ffe3d6'), ('#f3c1cf', '#ffffff'))[i // 4 % 3], '#4a2a3a', i, 5, '#d9605a')
    # Birds up out of it, over the spine and away.
    def gull(px, py, s, a, f, foil): T_ = lambda pts: put(bend(pts, True, 8), px, py, s, a); S = [T_([(0, 0), (0.30, -0.34 * f), (0.70, -0.40 * f), (1.12, -0.12 * f), (0.72, -0.22 * f), (0.34, -0.12 * f), (0.10, 0.10)]), T_([(0, 0), (-0.26, -0.40 * f), (-0.62, -0.52 * f), (-1.04, -0.34 * f), (-0.62, -0.34 * f), (-0.30, -0.18 * f), (-0.10, 0.10)]), T_([(-0.12, 0.02), (0.0, -0.08), (0.14, 0.02), (0.10, 0.22), (0.02, 0.36), (-0.06, 0.22)])]; c.leafed(S) if foil else c.lines(S, '#2a2036')
    for i in range(34): t = i / 33; gull(MID - 330 - t * 960 + r.normal() * 60, 900 - 660 * t ** 0.8 + r.normal() * 74, 58 - 30 * t + r.random() * 12, -0.3 + r.normal() * 0.3, (1, 0.5, -0.5, 0.9)[i % 4], i % 3 == 0)
    ink(c, fit(c, L['title'], MID + 120, 330, 640, 300), '#1f3f58'); ink(c, fit(c, L['by'], MID + 120, 526, 340, 38), '#1f3f58')


def mind(c, L):
    """The top of a head come off, and the sea gone out of it over the spine."""
    r = np.random.default_rng(11); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#e8573a'), (0.6, '#d9402c'), (1.0, '#b32a28')]); line_ = '#0a2230'; K = 640; hx, hy = MID - 6, 1300; X = lambda pts: [(hx + a * K, hy + b * K) for a, b in pts]
    for i in range(26): c.lines([rim(oval(hx - 40, 860, 250 + i * 92, n=200), 3)], '#f28a66', 0.55)
    F = FACE; head = bend(X([(0.60, -0.60)] + F[6:-1] + [(-0.735, -0.30), (-0.70, -0.52)]), True, 14); lid = bend(X([(-0.70, -0.60), (-0.58, -0.82), (-0.36, -0.98), (0.02, -1.08), (0.36, -1.0), (0.56, -0.80), (0.61, -0.66), (0.0, -0.56)]), True, 14)
    # The wave: a ribbon of water from inside the skull, up, over and down the spine.
    path = bend([(hx - 30, hy - 250), (hx - 20, hy - 500), (hx - 120, hy - 760), (hx - 380, hy - 930), (hx - 720, hy - 900), (S0 - 210, hy - 640), (S0 - 330, hy - 200), (S0 - 330, hy + 320), (S0 - 300, hy + 1010)], n=30); n = len(path); d = np.gradient(path, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([d[:, 1], -d[:, 0]], 1); s = np.linspace(0, 1, n); wide = np.interp(s, [0, 0.12, 0.3, 0.5, 0.7, 1], [330, 300, 250, 235, 215, 250]); at = lambda i, v: path[i] + N[i] * wide[i] * v
    outer = np.stack([at(i, 1 + 0.05 * math.sin(i * 0.21)) for i in range(n)]); inner = np.stack([at(i, -1 + 0.05 * math.sin(i * 0.17)) for i in range(n)]); wave = np.concatenate([outer, inner[::-1]])
    c.shape(head, '#f7e8d6', line=line_, wide=5); hm = c.mask([head]); c.raised(hm, 0.0045, 8); c.grain(hm, '#e9b99c', 0.62 - (x - (hx - 0.62 * K)) / 520); c.grain(hm, '#d98f78', (y - hy - 0.62 * K) / 560)
    hole = bend(X([(-0.70, -0.52), (-0.36, -0.42), (0.02, -0.40), (0.40, -0.45), (0.60, -0.60), (0.30, -0.70), (-0.10, -0.72), (-0.48, -0.66)]), True, 12); c.shape(hole, '#7a1f26', '#3a0f1c', math.pi / 2, line_, 5)
    wm = c.mask([wave]) * (1 - hm * (1 - c.mask([hole]))); wm = np.maximum(wm * (y < hy - 0.44 * K), wm * (x < S0 + 120)); over(c.rgb, '#12697c', wm); c.raised(wm, 0.0035, 7);
    for j, col in enumerate(('#0b3f58', '#1f8c98', '#0f5670', '#4fb3b2', '#0b3f58', '#2a9aa0', '#9fdcd2', '#12697c', '#5fc0ba')):
        v = -0.88 + j * 0.21; P = np.stack([at(i, v + 0.05 * math.sin(i * 0.09 + j)) for i in range(n)]); w = np.interp(s, [0, 0.5, 1], [26, 34, 24]) * (0.8 + 0.4 * r.random()); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); M = np.stack([-t[:, 1], t[:, 0]], 1) * w[:, None] * (0.6 + 0.4 * np.sin(s * 9 + j))[:, None]; c.shape(np.concatenate([P + M, (P - M)[::-1]]), col, clip=wm)
    c.leafed([lined(np.stack([at(i, v + 0.04 * math.sin(i * 0.11 + v * 9)) for i in range(int(a * n), int(b * n))]), 3, 3, 8) for v, a, b in ((0.80, 0.08, 0.6), (0.42, 0.14, 0.72), (0.02, 0.2, 0.9), (-0.34, 0.1, 0.66), (-0.70, 0.22, 0.95), (0.62, 0.5, 0.98))], wm)
    # Foam: along the outer edge, thrown off in fingers.
    for i in range(0, n, 3):
        p = outer[i]; q = N[i]; 
        if i < 14: continue
        big = 15 + 24 * abs(math.sin(i * 0.23)) * (1 - 0.35 * s[i])
        for k in range(3): z = p + q * (k * big * 0.75 - 10) + r.normal(size=2) * 9; c.shape(oval(z[0], z[1], big * (1 - 0.25 * k), n=26), '#fffaf0', '#cfeae4', math.pi / 2, line_, 2.6, clip=1 - hm)
        if r.random() < 0.55: z = p + q * (60 + 120 * r.random()) + r.normal(size=2) * 26; c.shape(oval(z[0], z[1], 5 + 9 * r.random(), n=16), '#fffaf0', line=line_, wide=2)
    L_ = put(np.asarray(lid) - [hx, hy - 0.8 * K], hx + 300, hy - 0.80 * K - 300, 1, 0.42); c.shape(L_, '#f7e8d6', line=line_, wide=5); lm = c.mask([L_]); c.raised(lm, 0.0045, 8); c.grain(lm, '#e9b99c', 0.75 - (x - (hx - 60)) / 420); under = put(np.asarray(bend([(-0.70 * K, 0.20 * K), (-0.30 * K, 0.12 * K), (0.10 * K, 0.10 * K), (0.61 * K, 0.14 * K), (0.30 * K, 0.27 * K), (-0.10 * K, 0.30 * K), (-0.44 * K, 0.27 * K)], True, 12)), hx + 300, hy - 0.80 * K - 300, 1, 0.42); c.shape(under, '#7a1f26', '#3a0f1c', math.pi / 2, line_, 5)
    # A calm face.
    E = bend(X([(0.34, -0.215), (0.42, -0.165), (0.51, -0.16), (0.580, -0.20)])); c.lines([lined(E, 7, 11, 16)] + [lined([q_, (q_[0] + 14 + 9 * j, q_[1] + 38 - 5 * j)], 7, 2) for j, q_ in enumerate(E[8::7])] + [lined(bend(X([(0.30, -0.345), (0.43, -0.415), (0.590, -0.365)])), 5, 8, 20), lined(bend(X([(0.50, 0.152), (0.60, 0.168), (0.695, 0.166)])), 4, 7, 9), lined(bend(X([(0.655, 0.03), (0.60, 0.035), (0.570, -0.015)])), 7, 5), lined(bend(X([(-0.16, -0.06), (-0.26, -0.18), (-0.20, -0.32), (-0.06, -0.30), (-0.03, -0.18), (-0.10, -0.06), (-0.12, 0.06), (-0.20, 0.07)])), 8, 6), lined(bend(X([(-0.10, -0.23), (-0.17, -0.22), (-0.16, -0.12)])), 6, 4)], line_); ch = np.exp(-(np.hypot(x - hx - 0.40 * K, y - hy - 0.08 * K) / 90) ** 2) * hm; c.grain(ch, '#ee8a70', ch * 0.9)
    # Fish, in silver and in ink.
    for px, py, a, z, foil in ((hx + 60, hy - 640, -1.1, 46, 1), (hx - 260, hy - 800, -2.7, 50, 0), (hx - 560, hy - 930, 3.0, 44, 1), (S0 - 180, hy - 560, 2.2, 48, 0), (S0 - 340, hy - 20, 1.6, 44, 1), (S0 - 250, hy + 420, 1.4, 46, 0), (hx + 420, hy - 700, -0.5, 40, 0), (hx - 130, hy - 1130, -2.2, 38, 1), (S0 + 250, hy - 420, 2.6, 34, 1), (S0 - 400, hy + 690, 1.8, 38, 1)):
        P = [(px, py), (px - 1.45 * z * math.cos(a) + 8, py - 1.45 * z * math.sin(a) - 8), (px - 3.0 * z * math.cos(a), py - 3.0 * z * math.sin(a) + 8)]; c.fish(P, z, '#f0a08a' if not foil else '#dfe9ee', '#ffe9dc', line_, '#ee6a4a' if not foil else '#f4f8fa')
        if foil: m, at_ = c.patch([oval(px - 1.4 * z * math.cos(a), py - 1.4 * z * math.sin(a), 3.6 * z)]); g = smooth(0.62, 0.86, c.rgb[at_].min(-1)) * (np.ptp(c.rgb[at_], axis=-1) < 0.16) * m; k = g[..., None]; c.rgb[at_] = c.rgb[at_] * (1 - k) + np.float32(SILVER) * k; c.metal[at_] = np.maximum(c.metal[at_], g); c.foil[at_] = np.maximum(c.foil[at_], g); c.rough[at_] += (0.25 - c.rough[at_]) * g
    # A paper boat that rides it.
    bx, by = hx - 420, hy - 1168; P = lambda pts: put(pts, bx, by, 1.15, -0.16); c.shape(P([(-120, 0), (120, 0), (78, 58), (-78, 58)]), '#fffaf0', '#cfd9dc', 0, line_, 4); c.shape(P([(0, -96), (62, 0), (-62, 0)]), '#fffaf0', '#dfe6e6', 0, line_, 4); c.lines([lined(P([(0, -96), (0, 0)]), 3)], line_)
    ink(c, fit(c, L['t0'], hx - 0.10 * K, hy + 0.235 * K, 0.80 * K, 200), '#c8321f'); ink(c, fit(c, L['t1'], hx - 0.13 * K, hy + 0.435 * K, 0.60 * K, 200), '#c8321f'); ink(c, fit(c, L['t2'], hx - 0.10 * K, hy + 0.69 * K, 0.52 * K, 220, math.pi), '#0f5f70'); ink(c, fit(c, L['by'], hx + 10, 2192, 440, 42), '#0a2230')


def hotline(c, L):
    """The receiver off the hook over a town at night, still ringing."""
    r = np.random.default_rng(13); x, y = grid(ALL, H_); full = np.ones((H_, ALL), np.float32); c.sky([(0.0, '#f0528c'), (0.34, '#d93a86'), (0.60, '#8a2a86'), (0.80, '#3c1a68')]); ink_ = '#1a0a30'; ex, ey = MID - 140, 780
    # What it says goes out in rings.
    for i in range(16): R = 170 + i * 92; a = np.linspace(math.pi * 0.62, math.pi * 1.38, 90); P = np.stack([ex + np.cos(a) * R, ey + np.sin(a) * R * 0.98], 1); c.leafed([lined(P, 2, 2, 15 - i * 0.6)]) if i % 2 == 0 else c.shape(lined(P, 3, 3, 26 - i), '#ff9cc0')
    mx, my, R = MID + 520, 400, 150; m = c.mask([oval(mx, my, R, n=120)]) * (1 - c.mask([oval(mx - 66, my - 30, R * 0.9, n=120)])); c.raised(m, 0.004, 5); c.foiled(m); c.leafed([star(r.random() * ALL, r.random() * 1250, 3 + r.random() ** 4 * 15, 4, 0.28) for _ in range(120)])
    # The town, in three depths, someone still up in many of its windows.
    for base, col, to, lit, k in ((1500, '#8a3a9a', '#b0509a', ('#ffb3cf', '#ffd9e6'), 0.7), (1620, '#4f2480', '#7a3494', ('#ff8fb8', '#8fe0f2', '#fff0e6'), 0.9), (1760, '#22104c', '#3c1a68', ('#fff0e6', '#ff8fb8', '#8fe0f2'), 1.15)):
        px = -30.0
        while px < ALL + 20:
            w = (88 + r.random() * 120) * k; h = (120 + r.random() ** 1.6 * 460) * k; top = base - h + 60; m = c.mask([rect(px, top, px + w, H_ + 9)]); over(c.rgb, col, m); c.grain(m, to, 0.80 - (x - px) / w); kind = int(r.integers(5))
            if kind == 0: c.lines([rect(px + w * 0.42, top - 46 * k, px + w * 0.58, top + 2), rect(px + w * 0.485, top - 130 * k, px + w * 0.515, top)], col); c.shape(oval(px + w * 0.5, top - 132 * k, 6 * k, n=14), '#ff5a7a')
            elif kind == 1: c.shape([(px, top + 1), (px + w, top + 1), (px + w, top - 60 * k)], col)
            elif kind == 2: [c.shape(rect(px + w * (0.12 * i), top - 26 * i * k, px + w * (1 - 0.12 * i), top + 2), col) for i in (1, 2, 3)]
            elif kind == 3: c.shape(rect(px + w * 0.2, top - 62 * k, px + w * 0.55, top - 16 * k, 8), col); [c.shape(rect(px + w * q, top - 18 * k, px + w * q + 4, top + 2), col) for q in (0.24, 0.5)]
            nx, ny = int(w / (24 * k)), int((H_ - top) / (34 * k)); S = {}
            for i in range(nx):
                for j in range(min(ny, 26)):
                    if r.random() < 0.42: S.setdefault(int(r.integers(9)), []).append(rect(px + (i + 0.5) * w / nx - 5.4 * k, top + 26 * k + j * 34 * k, px + (i + 0.5) * w / nx + 5.4 * k, top + 26 * k + j * 34 * k + 17 * k))
            for q, z in S.items(): c.leafed(z) if q == 8 else c.lines(z, lit[q % len(lit)])
            px += w + (r.random() - 0.35) * 26
    # The nearest roof carries the name.
    roof = c.mask([rect(MID - 672, 1742, MID + 672, H_ + 9)]); c.metal *= 1 - roof; c.foil *= 1 - roof; over(c.rgb, '#160a38', roof); c.grain(roof, '#2f1560', 0.62 - (y - 1742) / 420); c.lines([rect(MID - 690, 1728, MID + 690, 1746)], '#ff8fb8'); [c.lines([lined([(MID + a, 1730), (MID + a + 60 * (i % 2 * 2 - 1), 1660)], 6), lined([(MID + a, 1730), (MID + a, 1660)], 6)], '#160a38') for i, a in enumerate(range(-640, 660, 160))]; c.lines([rect(MID - 690, 1650, MID + 690, 1662)], '#160a38')
    # The cord comes in over the spine, loops, and lets the receiver down.
    path = bend([(-60, 210), (120, 330), (300, 560), (430, 900), (380, 1190), (210, 1250), (120, 1090), (230, 900), (470, 700), (760, 420), (1010, 300), (1240, 330), (MID + 40, 440), (MID + 92, 560)], n=70); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); q = np.linspace(0, s[-1], 5200); P = np.stack([np.interp(q, s, path[:, i]) for i in (0, 1)], 1); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([-d[:, 1], d[:, 0]], 1); w = q / 27.0 * TAU; Q = P + N * (np.sin(w) * 31)[:, None] + d * (np.cos(w) * 15)[:, None]; bits = [Q[i:i + 11] for i in range(0, len(Q) - 10, 10)]; back = [b for i, b in enumerate(bits) if math.cos(w[i * 10 + 5]) < 0]; front = [b for i, b in enumerate(bits) if math.cos(w[i * 10 + 5]) >= 0]
    for b in back: c.shape(lined(b, 17), ink_); c.shape(lined(b, 11), '#7a0f3c')
    for b in front: c.shape(lined(b, 19), ink_)
    for b in front: c.shape(lined(b, 13), '#d81f58'); 
    for b in front: c.shape(lined(b - [2, 3], 4), '#ffb3c8')
    # The receiver, seen from the side, ear and mouth to the left.
    T_ = lambda pts, sm=True: put(bend(pts, True, 14) if sm else pts, MID + 30, 1110, 1.0, 0.13); body = T_([(60, -560), (150, -540), (222, -440), (262, -260), (274, 0), (262, 260), (222, 440), (150, 540), (60, 560), (-40, 556), (-150, 540), (-214, 500), (-226, 420), (-190, 356), (-96, 330), (10, 318), (72, 250), (98, 120), (104, 0), (98, -120), (72, -250), (10, -318), (-96, -330), (-190, -356), (-226, -420), (-214, -500), (-150, -540), (-40, -556)])
    sh = blur(c.mask([body + [34, 40]]), 22); c.rgb *= (1 - 0.42 * sh)[..., None]; bm = c.mask([body]); c.metal *= 1 - bm; c.foil *= 1 - bm; c.shape(body, '#e8255f', '#a80f42', 0.1, ink_, 7, 0.55); c.raised(bm, 0.0068, 12); u = (x - (MID + 30)); c.grain(bm, '#7a0a34', (u - 96) / 210); c.grain(bm * (y > 1110), '#7a0a34', (y - 1420) / 420)
    for v in (-1, 1): c.shape(T_([(-150, v * 556), (-120, v * 326), (-176, v * 336), (-236, v * 392), (-250, v * 450), (-232, v * 512), (-196, v * 548)]), '#c2184f', '#7a0a34', math.pi / 2, ink_, 6, 0.4); c.shape(T_([(-196, v * 520), (-176, v * 372), (-222, v * 398), (-238, v * 450), (-224, v * 500)]), ink_, '#4a1040', 0); [c.shape(oval(*T_([(-208 - 8 * math.cos(b), v * 448 + 38 * math.sin(b)), (0, 0)], False)[0], 5, n=12), '#ff9cc0') for b in np.arange(6) * TAU / 6]
    c.leafed([lined(put(bend([(74, -524), (140, -500), (196, -408), (230, -250), (240, -20), (232, 190)]), MID + 30, 1110, 1, 0.13), 4, 3, 20), lined(put(bend([(-150, -520), (-60, -534), (30, -530)]), MID + 30, 1110, 1, 0.13), 4, 3, 13), lined(put(bend([(118, -120), (124, 0), (118, 120)]), MID + 30, 1110, 1, 0.13), 2, 2, 8)]); c.shape(T_([(40, -560), (110, -556), (104, -606), (52, -608)], False), '#c2184f', '#7a0a34', 0, ink_, 5)
    c.foiled(fit(c, L['t0'], MID, 1864, 1210, 200)); c.foiled(fit(c, L['t1'], MID, 2042, 900, 170)); ink(c, fit(c, L['by'], MID, 2182, 1160, 46), '#ffeef6')


DRAW = {'golden-dreams': golden, 'clair-de-lune': clair, 'daylight': daylight, 'mind': mind, 'hotline': hotline}
WORDS = {'golden-dreams': {'native': {'face': 'Noto Nastaliq Urdu:wght@600', 'text': SAID['golden-dreams']['native'], 'size': 300, 'joined': True}, 'title': {'face': 'Cormorant Upright:wght@600', 'text': 'Golden Dreams', 'size': 260, 'space': 0.01}},
         'clair-de-lune': {'title': {'face': 'Pinyon Script', 'text': 'Clair de Lune', 'size': 320}}, 'daylight': {'title': {'face': 'Jost:wght@400', 'text': 'ON THE\nNATURE OF\nDAYLIGHT', 'size': 200, 'space': 0.16, 'lead': 1.24}},
         'mind': {'t0': {'face': 'Bowlby One', 'text': 'WHERE', 'size': 260}, 't1': {'face': 'Bowlby One', 'text': 'IS MY', 'size': 260}, 't2': {'face': 'Bowlby One', 'text': 'MIND', 'size': 260}}, 'hotline': {'t0': {'face': 'Monoton', 'text': 'HOTLINE', 'size': 300, 'space': 0.02}, 't1': {'face': 'Monoton', 'text': 'BLING', 'size': 300, 'space': 0.06}}}


def make(out, names):
    from prints import BOOKS
    looks, draw, words = ({**mine, **{k: b[i] for k, b in BOOKS.items()}} for i, mine in ((1, SONGS), (0, DRAW), (2, WORDS)))
    for name in names or [*looks, *PLAINS]:
        d = out / name; n = name.removesuffix('-smooth'); plain = n in PLAINS; q = PLAINS[n] if plain else looks[n]; c = Print(ALL, H_, q['cloth'])
        if plain:
            f = lambda k, w: rim(rect(S0 + k, k, ALL - k, H_ - k), w); c.leafed([f(70, 8), f(92, 3)]); X = [(S0 + 180 + i * 155, 200 + j * 155) for i in range(9) for j in range(13)]; c.leafed([z for i, (a, b) in enumerate(X) for z in (flower(a, b, 30, 6) if i % 2 else [star(a, b, 20, 4, 0.3)])]); c.leafed([rect(0, a, S0, a + 6) for a in (90, 112, H_ - 118, H_ - 96)] + [star(S0 * 0.62, H_ * k, 26, 8, 0.5) for k in (0.2, 0.35, 0.5, 0.65, 0.8)])
        else:
            L = letters(out / 'letters', {f'c-{n}-{k}': v for k, v in words[n].items()} | {f'c-{n}-by': {'face': 'Jost:wght@500', 'text': SAID[n]['credit'], 'size': 130, 'space': 0.07}, f'c-{n}-back': {'face': q['face'], 'text': q['back'], 'size': 200, 'space': 0.02}, f'c-{n}-low': {'face': 'Jost:wght@500', 'text': SAID[n]['first'], 'size': 130, 'space': 0.06}}); L = {k.split('-')[-1]: v for k, v in L.items()}; draw[n](c, L)
            # The spine's own panel: the name down it, who wrote it at the foot.
            sx = S0 * 0.62; x0, x1 = sx - 72, sx + 72; y0, y1 = 0.27 * H_, 0.80 * H_; P = rect(x0, y0, x1, y1, 26); m = c.mask([P]); over(c.rgb, q['cloth'], m); c.metal *= 1 - m; c.foil *= 1 - m; dark = q['cloth'] in ('#f0d9c8',); c.leafed([rim(swell(P, -9), 4)]) if not dark else c.lines([rim(swell(P, -9), 4)], '#1f3f58'); t = fit(c, L['back'], sx, (y0 + y1) / 2 - 130, 780, 84, math.pi / 2); b = fit(c, L['low'], sx, y1 - 165, 250, 36, math.pi / 2); ink(c, np.maximum(t, b), '#1f3f58') if dark else c.foiled(np.maximum(t, b))
        c.done(len(n), name == n); a, b = Print(W, H_, '#000000'), Print(S0, H_, '#000000')
        for o, cut in ((a, slice(S0, ALL)), (b, slice(0, S0))):
            for k in ('rgb', 'up', 'rough', 'metal', 'coat', 'foil'): setattr(o, k, getattr(c, k)[:, cut].copy())
        a.write(d, 'front'); b.write(d, 'spine'); bound_with(d, n, q['hb'], q['ribbon']); print('drawn', name, flush=True)


if __name__ == '__main__': make(Path(sys.argv[1]), sys.argv[2:])
