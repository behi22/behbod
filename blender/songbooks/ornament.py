"""Shapes the tools and the brushes share: leaves, scrolls, stars, flowers, arches. All as closed outlines in dots."""
import math
import cv2
import numpy as np
from paint import bend, blur, oval, put, TAU


def leaf(x, y, L, a, fat=0.3, hook=0.25, flip=1):
    """A leaf from its stem at x, y, pointing along `a`, its tip hooked to one side."""
    t = np.linspace(0, 1, 18); w = fat * L * np.sin(t ** 0.72 * math.pi) ** 0.9 * (1 - 0.25 * t); mid = np.stack([t * L, flip * hook * L * t ** 2.2], 1); d = np.gradient(mid, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1) * w[:, None] / 2
    return put(np.concatenate([mid + n, (mid - n)[::-1]]), x, y, 1, a)


def scroll(x, y, r, a0, turns=1.35, way=1, inner=0.16, n=90):
    """A spiral that starts on its outer ring at angle a0 and winds in."""
    t = np.linspace(0, 1, n); R = r * (1 - (1 - inner) * t ** 0.85); a = a0 + way * turns * TAU * t; return np.stack([x + np.cos(a) * R, y + np.sin(a) * R], 1)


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


def rect(x0, y0, x1, y1, r=0, n=8):
    if not r: return np.float32([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    out = []
    for cx, cy, a in ((x1 - r, y0 + r, -math.pi / 2), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, math.pi / 2), (x0 + r, y0 + r, math.pi)): t = a + np.linspace(0, math.pi / 2, n); out.append(np.stack([cx + np.cos(t) * r, cy + np.sin(t) * r], 1))
    return np.concatenate(out).astype(np.float32)


def rim(P, w):
    """The outline itself as a band `w` wide."""
    return [around(P, w / 2), around(P, -w / 2)]
