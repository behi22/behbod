"""What the books' pictures are painted with: noise, threads, shapes with soft edges. Colours are sRGB 0..1."""
import math
import os
import cv2
import numpy as np

TAU = math.pi * 2
THREADS = 2 if os.environ.get('QUIET') else 8
cv2.setNumThreads(THREADS)


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def blank(w, h, col='#000000'):
    return np.broadcast_to(hexc(col) if isinstance(col, str) else np.float32(col), (h, w, 3)).copy()


def clamp(a, lo=0.0, hi=1.0):
    return np.clip(a, lo, hi)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    return cv2.GaussianBlur(a, (0, 0), s) if s > 0.05 else a


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x, y


def noise(w, h, size, octaves=5, seed=0, stretch=1.0, gain=0.5):
    """Cloudy noise, mean 0, about -1..1; `size` the largest lump in dots, `stretch` how much wider than tall."""
    r = np.random.default_rng(seed)
    out, amp, tot = np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(octaves):
        sy = max(1.2, size / 2 ** o / math.sqrt(stretch)); sx = max(1.2, size / 2 ** o * math.sqrt(stretch))
        g = r.standard_normal((int(h / sy) + 5, int(w / sx) + 5)).astype(np.float32)
        ox, oy = r.random(2)
        M = np.float32([[1 / sx, 0, 1 + ox], [0, 1 / sy, 1 + oy]])
        out += amp * cv2.warpAffine(g, M, (w, h), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP)
        tot += amp * amp; amp *= gain
    return out / math.sqrt(tot) * 0.8


def bend(pts, close=False, n=10):
    """A smooth line through the points, as many small steps."""
    P = np.asarray(pts, np.float32); N = len(P); at = (lambda i: P[i % N]) if close else (lambda i: P[max(0, min(N - 1, i))]); t = np.linspace(0, 1, n, endpoint=False, dtype=np.float32)[:, None]; out = []
    for i in range(N if close else N - 1):
        a, b, d, e = at(i - 1), at(i), at(i + 1), at(i + 2); p, q, u = b + (d - a) / 6, d - (e - b) / 6, 1 - t
        out.append(u ** 3 * b + 3 * u * u * t * p + 3 * u * t * t * q + t ** 3 * d)
    if not close: out.append(P[-1:])
    return np.concatenate(out)


def put(pts, x=0, y=0, k=1.0, a=0.0, flip=False, ky=None):
    """Points turned by `a`, scaled and moved; `flip` mirrors them left to right first."""
    P = np.array(pts, np.float32).reshape(-1, 2); P[:, 0] *= -1 if flip else 1; P = P * np.float32([k, k if ky is None else ky]); c, s = math.cos(a), math.sin(a)
    return np.stack([P[:, 0] * c - P[:, 1] * s + x, P[:, 0] * s + P[:, 1] * c + y], 1)


def _box(w, h, P, pad):
    a, b = P.min(0) - pad, P.max(0) + pad
    return int(max(0, math.floor(a[0]))), int(max(0, math.floor(a[1]))), int(min(w, math.ceil(b[0]) + 1)), int(min(h, math.ceil(b[1]) + 1))


def filled(w, h, shapes, pad=2, ss=4):
    """Closed shapes (one inside another is a hole) as a soft-edged mask of the part they cover, and where that part is."""
    shapes = [np.asarray(s, np.float32) for s in (shapes if isinstance(shapes, (list, tuple)) and np.ndim(shapes[0]) == 2 else [shapes])]
    x0, y0, x1, y1 = _box(w, h, np.concatenate(shapes), pad)
    if x1 <= x0 or y1 <= y0: return None, (0, 0, 0, 0)
    m = np.zeros(((y1 - y0) * ss, (x1 - x0) * ss), np.uint8)
    cv2.fillPoly(m, [np.round((s - (x0, y0)) * ss * 16).astype(np.int32) for s in shapes], 255, cv2.LINE_8, 4)
    return cv2.resize(m, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA).astype(np.float32) / 255, (x0, y0, x1, y1)


def line(pts, w0, w1=None, mid=None):
    """A brush line along the points as a closed shape: width w0 at the start, w1 at the end, `mid` between them."""
    P = np.asarray(pts, np.float32); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6; nrm = np.stack([-d[:, 1], d[:, 0]], 1); t = np.linspace(0, 1, len(P))
    w1 = w0 if w1 is None else w1; r = (w0 + (w1 - w0) * t if mid is None else np.interp(t, [0, 0.45, 1], [w0, mid, w1]))[:, None] / 2; a = math.atan2(d[-1, 1], d[-1, 0]); b = math.atan2(d[0, 1], d[0, 0]); cap = np.linspace(math.pi / 2, -math.pi / 2, 7)
    end = P[-1] + np.stack([np.cos(a + cap), np.sin(a + cap)], 1) * r[-1]; start = P[0] - np.stack([np.cos(b + cap), np.sin(b + cap)], 1) * r[0]
    return np.concatenate([P + nrm * r, end, (P - nrm * r)[::-1], start]).astype(np.float32)


def oval(x, y, rx, ry=None, a=0.0, n=48, t0=0.0, t1=TAU):
    t = np.linspace(t0, t1, n, endpoint=t1 - t0 < TAU - 1e-6); return put(np.stack([np.cos(t) * rx, np.sin(t) * (rx if ry is None else ry)], 1), x, y, 1, a)


def over(img, col, mask):
    m = mask[..., None]; img *= 1 - m
    img += (hexc(col) if isinstance(col, str) else np.asarray(col, np.float32)) * m
    return img


def load(p):
    a = cv2.imread(str(p), cv2.IMREAD_UNCHANGED)
    if a is None: raise FileNotFoundError(p)
    a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    return a[..., [2, 1, 0]] if a.ndim == 3 and a.shape[2] == 3 else a[..., [2, 1, 0, 3]] if a.ndim == 3 else a


def save(p, a):
    a = np.clip(a, 0, 1); a = a[..., [2, 1, 0]] if a.ndim == 3 and a.shape[2] == 3 else a[..., [2, 1, 0, 3]] if a.ndim == 3 else a
    a = (a * 255 + 0.5).astype(np.uint8) if not str(p).endswith('.hi.png') else (a * 65535 + 0.5).astype(np.uint16)
    cv2.imwrite(str(p), a)
