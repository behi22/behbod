"""Shapes the tools and the brushes share: leaves, scrolls, stars, flowers, arches. All as closed outlines in dots."""
import math
import cv2
import numpy as np
from paint import bend, blur, line, oval, put, TAU


def leaf(x, y, L, a, fat=0.3, hook=0.25, flip=1):
    """A leaf from its stem at x, y, pointing along `a`, its tip hooked to one side."""
    t = np.linspace(0, 1, 18); w = fat * L * np.sin(t ** 0.72 * math.pi) ** 0.9 * (1 - 0.25 * t); mid = np.stack([t * L, flip * hook * L * t ** 2.2], 1); d = np.gradient(mid, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1) * w[:, None] / 2
    return put(np.concatenate([mid + n, (mid - n)[::-1]]), x, y, 1, a)


def split(x, y, L, a, flip=1):
    """The split leaf of Persian scrolls: one long hooked half, one short curled one."""
    return [leaf(x, y, L, a - 0.12 * flip, 0.26, 0.42, flip), leaf(x + math.cos(a) * L * 0.08, y + math.sin(a) * L * 0.08, L * 0.62, a + 0.75 * flip, 0.32, -0.5, flip), oval(x, y, L * 0.075)]


def scroll(x, y, r, a0, turns=1.35, way=1, inner=0.16, n=90):
    """A spiral that starts on its outer ring at angle a0 and winds in."""
    t = np.linspace(0, 1, n); R = r * (1 - (1 - inner) * t ** 0.85); a = a0 + way * turns * TAU * t; return np.stack([x + np.cos(a) * R, y + np.sin(a) * R], 1)


def vine(pts, w0, w1, every, size, way=1, first=0.08, last=0.93, kinds=('leaf',), seed=0):
    """A stem with leaves by turns on either side: [outlines]."""
    P = np.asarray(pts, np.float32); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); out = [line(P, w0, w1)]; d = np.gradient(P, axis=0); k = 0; at = s[-1] * first
    while at < s[-1] * last:
        i = min(len(P) - 1, int(np.searchsorted(s, at))); a = math.atan2(d[i, 1], d[i, 0]); side = 1 if k % 2 else -1; z = size * (1 - 0.45 * at / s[-1]); kind = kinds[k % len(kinds)]
        if kind == 'leaf': out.append(leaf(P[i, 0], P[i, 1], z, a + side * 0.75, 0.34, 0.3, -side))
        elif kind == 'split': out += split(P[i, 0], P[i, 1], z * 1.25, a + side * 0.55, -side)
        elif kind == 'bud': q = P[i] + z * 0.8 * np.array([math.cos(a + side * 1.1), math.sin(a + side * 1.1)]); out += [line(bend([P[i], (P[i] + q) / 2 + side * z * 0.08, q]), w0 * 0.6, w0 * 0.5), oval(q[0], q[1], z * 0.17)]
        at += every * (1 - 0.35 * at / s[-1]); k += 1
    return out


def star(x, y, r, n=8, inner=0.62, a=0.0):
    t = np.arange(2 * n) * math.pi / n + a; R = np.where(np.arange(2 * n) % 2, inner, 1.0) * r; return np.stack([x + np.sin(t) * R, y - np.cos(t) * R], 1)


def petals(x, y, r, n=6, fat=0.9, a=0.0, inner=0.18, notch=0.0):
    """The petals of a flower, each its own outline."""
    out = []
    for i in range(n):
        q = a + i * TAU / n; w = fat * r * math.sin(math.pi / n) * 1.05; p = [(inner * r, -w * 0.25), (0.55 * r, -w * 0.95), (0.9 * r, -w * 0.72), (r * (1 - notch), 0), (0.9 * r, w * 0.72), (0.55 * r, w * 0.95), (inner * r, w * 0.25)]; out.append(put(bend(p, True, 6), x, y, 1, q))
    return out


def flower(x, y, r, n=6, a=0.0):
    """A flower as a tool stamps it: petals that stand apart round a dot."""
    return petals(x, y, r, n, 0.44 * 6 / n, a, 0.40) + [oval(x, y, r * 0.20, n=16)]


def arch(cx, base, w, h, n=40, belly=0.0):
    """A Persian pointed arch, half width w, height h, standing on `base` (y goes down)."""
    t = np.linspace(0, 1, n); s = h - w * 1.30; x = w * (0.80 * (1 - t ** 2.0) ** 0.62 + 0.20 * (1 - t) ** 1.0) * (1 + belly * np.sin(t * math.pi)); y = s + (h - s) * (0.66 * np.sin(t * math.pi / 2) ** 0.95 + 0.34 * t ** 2.6); R = np.stack([cx + x, base - y], 1)
    return np.concatenate([[(cx - w, base)], R * [-1, 1] + [2 * cx, 0], R[::-1][1:], [(cx + w, base)]]).astype(np.float32)


def around(P, d):
    """An outline moved outwards by d (in, below nothing)."""
    P = np.asarray(P, np.float32); keep = np.linalg.norm(P - np.roll(P, 1, 0), axis=1) > 1e-3; P = P[keep]; e = np.roll(P, -1, 0) - P; e /= np.linalg.norm(e, axis=1, keepdims=True); n = np.stack([e[:, 1], -e[:, 0]], 1); m = n + np.roll(n, 1, 0); m /= np.maximum((m * m).sum(1, keepdims=True), 0.5) / 2
    area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]); return P + m * d * (1 if area > 0 else -1)


def swell(P, d, ss=3):
    """An outline with deep notches moved outwards by d (in, below nothing), measured dot by dot so no notch crosses itself."""
    P = np.asarray(P, np.float32); at = P.min(0) - abs(d) - 8; size = np.ceil((P.max(0) + abs(d) + 8 - at) * ss).astype(int); m = np.zeros((size[1], size[0]), np.uint8); cv2.fillPoly(m, [np.round((P - at) * ss * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
    away = blur(cv2.distanceTransform(1 - m, cv2.DIST_L2, 5) - cv2.distanceTransform(m, cv2.DIST_L2, 5), 1.5); c, _ = cv2.findContours((away <= d * ss).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(c, key=cv2.contourArea)[:, 0].astype(np.float32)
    k = np.ones(5) / 5; c = np.stack([np.convolve(np.pad(c[:, i], 2, 'wrap'), k, 'valid') for i in (0, 1)], 1); return (c[::2] + 0.5) / ss + at


def ruled_round(P, d, w): return [swell(P, d + w / 2), swell(P, d - w / 2)]


def rect(x0, y0, x1, y1, r=0, n=8):
    if not r: return np.float32([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    out = []
    for cx, cy, a in ((x1 - r, y0 + r, -math.pi / 2), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, math.pi / 2), (x0 + r, y0 + r, math.pi)): t = a + np.linspace(0, math.pi / 2, n); out.append(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * r], 1))
    return np.concatenate(out).astype(np.float32)


def rim(P, w):
    """The outline itself as a band `w` wide."""
    return [around(P, w / 2), around(P, -w / 2)]


def along(P, step, close=True):
    """Points every `step` along a line, and which way it goes there."""
    P = np.asarray(P, np.float32); P = np.concatenate([P, P[:1]]) if close else P; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(1, round(s[-1] / step)); q = np.linspace(0, s[-1], n, endpoint=not close); X = np.stack([np.interp(q, s, P[:, i]) for i in (0, 1)], 1); e = np.stack([np.interp(q + 1, s, P[:, i]) - np.interp(q - 1, s, P[:, i]) for i in (0, 1)], 1); return X, np.arctan2(e[:, 1], e[:, 0])


def packed(free, rmax, rmin, half=None, gap=5, seed=0):
    """Circles that fill the open part of a mask, largest first, each touching what is there: [(x, y, r, angle towards its neighbour)]."""
    k = 4; m = cv2.resize(free, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA) > 0.6
    if half: m[:, int(half / k):] = False
    m = np.pad(m, 1); out = []; r = np.random.default_rng(seed)
    while len(out) < 900:
        d = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5); top = d.max()
        if top * k < rmin: break
        q = min(top, rmax / k); ys, xs = np.where(d >= q * 0.985); 
        if out: near = np.min([np.hypot(xs * k - a, ys * k - b) - c for a, b, c, _ in out[-40:]], 0); i = int(np.argmin(near + r.random(len(xs)) * 2))
        else: i = int(r.integers(len(xs)))
        x, y, R = float(xs[i] - 1) * k, float(ys[i] - 1) * k, float(q) * k
        a = 0.0
        if out: j = int(np.argmin([math.hypot(x - o[0], y - o[1]) - o[2] - R for o in out])); a = math.atan2(out[j][1] - y, out[j][0] - x)
        out.append((x, y, R - gap, a)); cv2.circle(m_ := m.astype(np.uint8), (int(xs[i]), int(ys[i])), int(round(q)), 0, -1); m = m_ > 0
    return out


def filigree(free, rmax=105, rmin=17, half=None, w=5.5, seed=0):
    """Scrolls that fill the open part of a mask, a flower or a curl at the heart of each: [stems and leaves], [(x, y, r) of the flowers]."""
    S, F = [], []
    for i, (x, y, r, a) in enumerate(packed(free, rmax, rmin, half, 4, seed)):
        way = 1 if i % 2 else -1
        if r > 40:
            S += vine(scroll(x, y, r * 0.97, a, 1.42 if r > 70 else 1.15, way, 0.20), w, w * 0.6, r * 0.56, r * 0.50, way, 0.04, 0.93, ('split', 'leaf', 'bud', 'leaf'), i); F.append((x, y, r * 0.24))
        elif r > 21: S += [line(scroll(x, y, r * 0.95, a, 0.95, way, 0.12, 40), w * 0.85, w * 0.7), oval(x, y, r * 0.2)] + [leaf(x + math.cos(a + way * t) * r * 0.86, y + math.sin(a + way * t) * r * 0.86, r * 0.62, a + way * (t + 1.0), 0.36, 0.3, way) for t in (1.0, 2.6, 4.0)]
        elif r > 9: S += flower(x, y, r, 5, a)
    return S, F
