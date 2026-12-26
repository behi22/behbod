"""The miniature painter's hand: shapes laid in opaque colour, shaded at one side, drawn round with a fine line; and what is painted with them."""
import math
import cv2
import numpy as np
from ornament import leaf
from paint import bend, blur, cells, clamp, filled, grid, hexc, line, noise, oval, put, ramp, smooth, TAU
from stuff import Cover


def tone(c, k):
    """A colour darker (k < 1) or lighter (k > 1)."""
    c = hexc(c) if isinstance(c, str) else np.float32(c); return c * k if k <= 1 else 1 - (1 - c) * (2 - k)


class Paint(Cover):
    def shape(self, P, col, to=None, ang=math.pi / 2, line=None, wide=2.4, round_=0.0, up=0.0, alpha=1.0, clip=None, metal=None):
        """An outline filled with a colour, or running from one to another along `ang`; `round_` shades it like something with a belly, `line` draws round it, `up` raises it."""
        m, (x0, y0, x1, y1) = filled(self.w, self.h, P, 3, 3)
        if m is None: return
        if clip is not None: m = m * clip[y0:y1, x0:x1]
        c = hexc(col) if isinstance(col, str) else np.float32(col); a = m[..., None] * alpha; h, w = m.shape; part = self.rgb[y0:y1, x0:x1]; full = np.broadcast_to(c, (h, w, 3)).copy()
        if to is not None or round_:
            y, x = np.mgrid[0:h, 0:w].astype(np.float32); u, v = x / max(1, w - 1) - 0.5, y / max(1, h - 1) - 0.5
        if to is not None: t = clamp(0.5 + (u * math.cos(ang) + v * math.sin(ang)) / (abs(math.cos(ang)) + abs(math.sin(ang)) + 1e-6))[..., None]; full = full * (1 - t) + (hexc(to) if isinstance(to, str) else np.float32(to)) * t
        if round_:
            s = max(1.2, min(w, h) * 0.13); b = blur(m, s); gx, gy = cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=3) * s, cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=3) * s; q = np.clip((gx + gy) * 0.55, -1, 1)[..., None] * round_; full = np.where(q > 0, full + (1 - full) * q * 0.55, full * (1 + q * 0.75))
        if line is not None: i = (m - blur(m, wide * 0.55)); e = clamp((m > 0.02) * smooth(0.985, 0.55, blur(m, wide * 0.5)) * 1.25)[..., None]; full = full * (1 - e) + (hexc(line) if isinstance(line, str) else np.float32(line)) * e
        part[:] = part * (1 - a) + full * a; self.rough[y0:y1, x0:x1] += (0.42 - self.rough[y0:y1, x0:x1]) * m * alpha
        if self.metal[y0:y1, x0:x1].any(): self.metal[y0:y1, x0:x1] *= 1 - m * alpha; self.foil[y0:y1, x0:x1] *= 1 - m * alpha
        if up: self.up[y0:y1, x0:x1] += up * blur(m, 1.2)

    def lines(self, S, col, alpha=1.0, clip=None):
        for s in S: self.shape(s, col, alpha=alpha, clip=clip)

    def patch(self, S, clip=None):
        """Many outlines as one mask of just the part they cover."""
        S = list(S); P = np.concatenate([np.concatenate([np.asarray(q, np.float32) for q in s]) if isinstance(s, (list, tuple)) and np.ndim(s[0]) == 2 else np.asarray(s, np.float32) for s in S]); a, b = np.floor(P.min(0)).astype(int) - 6, np.ceil(P.max(0)).astype(int) + 7
        x0, y0, x1, y1 = max(0, a[0]), max(0, a[1]), min(self.w, b[0]), min(self.h, b[1])
        if x1 <= x0 or y1 <= y0: return None, None
        out = np.zeros((y1 - y0, x1 - x0), np.float32)
        for s in S:
            m, (p, q, r, t) = filled(self.w, self.h, s, 1, 3)
            if m is not None: o = out[q - y0:t - y0, p - x0:r - x0]; np.maximum(o, m, out=o)
        return (out * clip[y0:y1, x0:x1] if clip is not None else out), (slice(y0, y1), slice(x0, x1))

    def leafed(self, S, clip=None, rough=0.24, tint=(0.88, 0.90, 0.92), up=0.0007):
        """Shapes laid in silver leaf, under the varnish."""
        if not len(S): return
        m, at = self.patch(S, clip)
        if m is None: return
        if not hasattr(self, 'dull'): self.dull = 0.05 * noise(self.w, self.h, 40, 5, 79)
        k = m[..., None]; self.rgb[at] = self.rgb[at] * (1 - k) + np.float32(tint) * k; self.metal[at] = np.maximum(self.metal[at], m); self.rough[at] += (rough + self.dull[at] - self.rough[at]) * m; self.foil[at] = np.maximum(self.foil[at], m); self.up[at] += up * blur(m, 1.0)

    def pearl(self, S, seed=1, size=34, clip=None, glow=1.0, seam=0.5):
        """Mother of pearl let in: small pieces, each with a colour of its own that swims along it."""
        q, at = self.patch(S, clip)
        if q is None: return
        h, w = q.shape; a, b, i = cells(w, h, size, seed, 0.95); r = np.random.default_rng(seed).random((i.max() + 1, 3)); x, y = grid(w, h); t = r[i, 0] * TAU; u = (x * np.cos(t) + y * np.sin(t)) / size; hue = r[i, 1] * 0.9 + 0.22 * np.sin(u * 2.2 + 3 * noise(w, h, size * 1.6, 4, seed + 1)) + 0.12 * noise(w, h, size * 0.5, 4, seed + 2)
        c = ramp([(-0.3, '#f4eef2'), (0.0, '#f6d3df'), (0.2, '#dcd3f6'), (0.4, '#c0ddf5'), (0.6, '#b9ecdc'), (0.8, '#e9f3d2'), (1.0, '#f9e4d6'), (1.3, '#f3cbdc')], hue) * (0.84 + 0.22 * r[i, 2] + 0.05 * np.sin(u * 9))[..., None] * glow; c = c * (1 - seam * smooth(0.045, 0.0, b - a))[..., None]; k = q[..., None]
        self.rgb[at] = self.rgb[at] * (1 - k) + np.clip(c, 0, 1) * k; self.metal[at] = self.metal[at] * (1 - q) + 0.28 * q; self.rough[at] = self.rough[at] * (1 - q) + (0.16 + 0.10 * r[i, 2]) * q; self.up[at] += 0.0006 * blur(q, 1.0)

    def named(self, m, tint=(0.93, 0.95, 0.97)):
        """A word in silver, a hair proud of the varnish."""
        k = m[..., None]; self.rgb = self.rgb * (1 - k) + np.float32(tint) * k; self.metal = np.maximum(self.metal, m); self.rough += (0.24 - self.rough) * m; self.foil = np.maximum(self.foil, m); self.up += 0.0007 * blur(m, 0.9)

    # ---- flowers, leaves, birds
    def green(self, x, y, L, a, col='#4f8a66', way=1, fat=0.34, line='#12302a'):
        P = leaf(x, y, L, a, fat, 0.28, way); self.shape(P, col, tone(col, 1.35), a, line, 2.0, 0.5); n = len(P) // 2; mid = (P[:n] + P[::-1][:n]) / 2; self.shape(np.concatenate([P[n:], mid[::-1]]) if way > 0 else np.concatenate([P[:n], mid[::-1]]), tone(col, 0.62), alpha=0.5)
        if L > 34: self.shape(lined(mid[1:-3], 2.0, 1.0), tone(col, 1.6), alpha=0.8)

    def petal(self, x, y, r, a, w, col, edge, line, notch=0.1):
        p = bend([(0.06 * r, 0), (0.42 * r, -w * 0.62), (0.80 * r, -w * 0.92), (r * 1.0, -w * 0.42), (r * (1 - notch), 0), (r * 1.0, w * 0.42), (0.80 * r, w * 0.92), (0.42 * r, w * 0.62)], True, 6); self.shape(put(p, x, y, 1, a), col, edge, a, line, 2.0, 0.35)

    def blossom(self, x, y, r, col='#f3e3ea', edge='#ffffff', line='#7a3350', a=0.0, n=5, heart='#b8425f'):
        for i in range(n): self.petal(x, y, r, a + i * TAU / n, r * 0.52 * 5 / n, mix(col, heart, 0.28), edge, line, 0.12)
        for i in range(n * 2): q = a + (i + 0.5) * TAU / n / 2; self.shape(lined([(x, y), (x + math.cos(q) * r * 0.42, y + math.sin(q) * r * 0.42)], 1.6, 1.2), heart); self.shape(oval(x + math.cos(q) * r * 0.45, y + math.sin(q) * r * 0.45, max(1.8, r * 0.05), n=10), line)
        self.shape(oval(x, y, r * 0.14, n=20), heart, line=line, wide=1.6, round_=0.5)

    def rose(self, x, y, r, col='#d1476b', edge='#f6b9c6', line='#5a1428', a=0.0):
        """A full rose seen a little from above: three rings of petals and a heart that curls in on itself."""
        for k, (n, R, w) in enumerate(((7, 1.0, 0.46), (6, 0.76, 0.42), (5, 0.55, 0.36))):
            for i in range(n): self.petal(x, y + r * 0.03 * k, r * R, a + i * TAU / n + k * 0.45, r * w, mix(tone(col, 0.72 + 0.10 * k), col, 0.4), mix(edge, col, 0.12 * k), line, 0.04)
        self.shape(oval(x, y + r * 0.08, r * 0.30, r * 0.27, n=30), tone(col, 0.7), col, math.pi / 2, line, 2.0, 0.4)
        for j in range(3): t = np.linspace(0.3, 4.9, 22) + j * 2.1; R = r * (0.25 - 0.065 * j) * (1 - 0.05 * t); self.shape(lined(np.stack([x + np.cos(t) * R, y + r * 0.08 + np.sin(t) * R * 0.88], 1), 1.4, 1.2, max(2.2, r * 0.045)), edge if j % 2 == 0 else line)

    def lily(self, x, y, r, a, col='#6f86d6', edge='#dfe6ff', line='#1a2350'):
        """The palmette of the scrolls: petals opening either side of a tall one."""
        for s, L, w, t in ((0, 1.0, 0.36, 0), (1, 0.95, 0.30, 0.62), (-1, 0.95, 0.30, -0.62), (1, 0.8, 0.28, 1.2), (-1, 0.8, 0.28, -1.2)): self.petal(x, y, r * L, a + t, r * w, col, edge, line, -0.12)
        self.petal(x, y, r * 0.62, a, r * 0.26, tone(edge, 0.92), '#ffffff', line, -0.15); self.shape(oval(x, y, r * 0.17, n=20), '#b8425f', line=line, wide=1.6, round_=0.5)

    def bird(self, x, y, k, flip=False, body='#c9675f', wing='#3f6c9a', belly='#f1dcc9', line='#1a1220', a=0.0, open_=False, sing=False):
        T_ = lambda P: put(P, x, y, k, a, flip); W_ = max(1.8, k * 0.013); L_ = lambda pts, w: self.shape(lined(T_(bend(pts)), w, w * 0.6), line)
        for i, (q, l) in enumerate(((0.10, 1.32), (0.17, 1.24), (0.24, 1.12))): self.shape(T_(bend([(-0.42, 0.02 + i * 0.05), (-0.8, 0.10 + q * 0.8), (-l, 0.22 + q), (-l + 0.06, 0.30 + q), (-0.8, 0.22 + q), (-0.36, 0.16 + i * 0.04)], True)), wing, tone(wing, 0.55), math.pi * (0 if flip else 1), line, W_, 0.3)
        for s in (0.02, 0.14): L_([(s, 0.18), (s + 0.04, 0.33), (s + 0.00, 0.44)], k * 0.022); [L_([(s, 0.43), (s + d, 0.47)], k * 0.016) for d in (0.11, -0.08, 0.05)]
        self.shape(T_(bend([(-0.52, 0.08), (-0.30, -0.16), (0.02, -0.27), (0.24, -0.40), (0.38, -0.545), (0.54, -0.56), (0.655, -0.46), (0.665, -0.36), (0.62, -0.20), (0.50, 0.0), (0.30, 0.16), (0.04, 0.235), (-0.25, 0.20), (-0.44, 0.14)], True)), body, tone(body, 0.7), math.pi / 2, line, W_, 0.6)
        self.shape(T_(bend([(0.60, -0.26), (0.48, -0.18), (0.34, -0.02), (0.05, 0.10), (-0.22, 0.13), (-0.05, 0.215), (0.20, 0.185), (0.42, 0.06), (0.55, -0.09)], True)), belly, tone(belly, 0.85), math.pi / 2, round_=0.3)
        for i in range(26): r = (i * 0.618) % 1; u = -0.1 + 0.62 * (i / 26); v = 0.13 - 0.55 * max(0, u - 0.05) + 0.07 * (r - 0.5); self.shape(lined(T_([(u, v), (u - 0.035, v + 0.02)]), k * 0.010, k * 0.005), tone(body, 0.6), alpha=0.7)
        if open_:
            for i in range(9): t = -1.95 + i * 0.17; l = 0.92 - 0.045 * abs(i - 2.5) ** 1.4; self.shape(put(leaf(0.10 - i * 0.045, -0.12 + i * 0.012, l, t, 0.17, 0.2), x, y, k, a, flip), mix(wing, '#dfe8f4', i / 14), tone(wing, 0.6), t, line, W_, 0.35)
        self.shape(T_(bend([(0.30, -0.18), (0.10, -0.26), (-0.18, -0.18), (-0.48, 0.02), (-0.78, 0.20), (-0.46, 0.17), (-0.16, 0.12), (0.12, 0.05), (0.27, -0.05)], True)), wing, tone(wing, 0.6), math.pi * (0 if flip else 1), line, W_, 0.5)
        for r, n, l in ((0.0, 5, 0.12), (0.17, 5, 0.15), (0.36, 5, 0.26)):
            for i in range(n): u, v = 0.20 - r - i * 0.022, -0.17 + i * 0.045 + r * 0.42; self.shape(T_(bend([(u, v), (u - l * 0.55, v + l * 0.10), (u - l, v + l * 0.46), (u - l * 0.62, v + l * 0.42), (u - 0.02, v + 0.04)], True, 5)), mix(wing, '#e7eef6', 0.25 + r), tone(wing, 0.8), 0, line, W_ * 0.7)
        hx, hy = 0.53, -0.44; self.shape(T_(bend([(0.36, -0.52), (0.50, -0.57), (0.64, -0.49), (0.60, -0.455), (0.46, -0.47)], True)), wing, line=line, wide=W_ * 0.7)
        if sing: self.shape(T_([(0.645, -0.475), (0.86, -0.53), (0.68, -0.425)]), '#54434a', line=line, wide=W_); self.shape(T_([(0.655, -0.415), (0.82, -0.36), (0.65, -0.375)]), '#3f3238', line=line, wide=W_)
        else: self.shape(T_(bend([(0.645, -0.475), (0.76, -0.44), (0.85, -0.39), (0.74, -0.385), (0.655, -0.375)], True)), '#54434a', line=line, wide=W_)
        self.shape(T_(oval(hx + 0.025, hy, 0.042)), '#f6efe6', line=line, wide=W_ * 0.8); self.shape(T_(oval(hx + 0.032, hy, 0.025)), '#120d12'); self.shape(T_(oval(hx + 0.040, hy - 0.010, 0.008, n=10)), '#ffffff')

    def fish(self, pts, r, col='#e8674e', edge='#ffe1d3', line='#2a1020', fins='#f7b2a0', n=46):
        """A fish along a curve from its nose to its tail."""
        P = bend(pts, n=16); s = np.linspace(0, 1, len(P)); w = r * (np.sin(np.clip(s * 1.05, 0, 1) ** 0.62 * math.pi) ** 0.9 + 0.17 * (s > 0.72) * (s - 0.72) / 0.28); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); N = np.stack([-d[:, 1], d[:, 0]], 1); i = lambda t: int(t * (len(P) - 1)); e, de, ne = P[-1], d[-1], N[-1]
        for sg in (-1, 1): self.shape(bend([e - de * r * 0.25, e + ne * sg * r * 0.7 + de * r * 0.55, e + ne * sg * r * 1.25 + de * r * 1.75, e + ne * sg * r * 0.55 + de * r * 1.35, e + de * r * 0.65], True, 8), fins, edge, math.atan2(de[1], de[0]), line, 2.0)
        for sg, t0, t1, hgt in ((1, 0.28, 0.66, 0.85), (-1, 0.42, 0.62, 0.6)): a, b = i(t0), i(t1); m = (a + b) // 2; self.shape(bend([P[a] + N[a] * sg * w[a] * 0.8, P[m] + N[m] * sg * (w[m] + r * hgt * 0.7), P[b] + N[b] * sg * (w[b] + r * hgt * 0.75) + d[b] * r * 0.4, P[b] + N[b] * sg * w[b] * 0.8], True, 8), fins, edge, math.atan2(d[m][1], d[m][0]), line, 2.0)
        body = np.concatenate([P + N * w[:, None], (P - N * w[:, None])[::-1]]); self.shape(body, tone(col, 1.12), tone(col, 0.82), math.pi / 2, line, 2.4, 0.6)
        for k in range(5, 17):
            t = k / 20; j = i(t)
            for v in np.linspace(-0.62, 0.62, 5 if k % 2 else 4): c = P[j] + N[j] * w[j] * v; q = np.linspace(-1.15, 1.15, 9) + math.atan2(-d[j][1], -d[j][0]) + math.pi; z = r * 0.17; self.shape(lined(np.stack([c[0] + np.cos(q) * z, c[1] + np.sin(q) * z], 1), 1.3, 1.3), line, alpha=0.55)
        g = i(0.23); self.shape(lined(bend([P[g] + N[g] * w[g] * 0.85, P[g] + d[g] * r * 0.28, P[g] - N[g] * w[g] * 0.85]), 2.0, 2.0), line); h = i(0.12); self.shape(oval(*(P[h] + N[h] * w[h] * 0.30), r * 0.16, n=18), '#fdf6ee', line=line, wide=1.6); self.shape(oval(*(P[h] + N[h] * w[h] * 0.30), r * 0.075, n=12), '#120d12')


def lined(P, a, b=None, mid=None): return line(np.asarray(P, np.float32), a, b, mid)


def mix(a, b, t):
    a, b = (hexc(q) if isinstance(q, str) else np.float32(q) for q in (a, b)); return a * (1 - t) + b * t


def lobed(cx, cy, rx, ry, n=16, deep=0.075, tip=0.10, m=720):
    """The medallion of the bindings: lobes all round, drawn out to a point above and below."""
    t = np.linspace(0, TAU, m, endpoint=False); r = 1 - deep * (1 - np.abs(np.sin(n * t / 2)) ** 0.55); q = np.abs(np.abs(((t - math.pi / 2) + math.pi) % TAU - math.pi)); q = np.minimum(q, math.pi - q); r = r + tip * np.exp(-(q / 0.115) ** 1.25); s = np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.93, np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.93
    return np.stack([cx + rx * r * s[0], cy + ry * r * s[1]], 1).astype(np.float32)


def cartouche(cx, cy, w, h, n=5):
    """A lying panel for a name, its ends lobed to a point."""
    t = np.linspace(0, 1, 40); e = np.stack([w / 2 + h * 0.62 * (np.sin(t * math.pi / 2)) ** 1.4 * (1 - 0.16 * np.abs(np.sin(t * math.pi * 2))), -h / 2 * np.cos(t * math.pi / 2) ** 0.75], 1); R = np.concatenate([e, e[::-1][1:] * [1, -1]]); return (np.concatenate([R, R * [-1, -1]]) + [cx, cy]).astype(np.float32)
