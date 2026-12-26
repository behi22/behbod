"""What the books' pictures are painted with: noise, shapes with soft edges, light, and oil strokes. Colours are sRGB 0..1."""
import math
import os
import cv2
import numpy as np
from numba import njit
from scipy.spatial import cKDTree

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


def cells(w, h, size, seed=0, jitter=0.95, stretch=1.0):
    """The nearest and second nearest of points strewn `size` apart, in units of it, and which one is nearest."""
    r = np.random.default_rng(seed)
    nx, ny = int(w / size / stretch) + 4, int(h / size) + 4
    gx, gy = np.meshgrid(np.arange(nx), np.arange(ny))
    p = np.stack([(gx + (gy % 2) * 0.5 + jitter * (r.random(gx.shape) - 0.5)).ravel() - 1, (gy + jitter * (r.random(gy.shape) - 0.5)).ravel() - 1], 1)
    x, y = grid(w, h)
    d, i = cKDTree(p).query(np.stack([x.ravel() / size / stretch, y.ravel() / size], 1), k=2, workers=THREADS)
    return d[:, 0].reshape(h, w).astype(np.float32), d[:, 1].reshape(h, w).astype(np.float32), i[:, 0].reshape(h, w)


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


def light(img, col, mask):
    """Light laid on: brightens, never past white."""
    a = mask[..., None] * (hexc(col) if isinstance(col, str) else np.asarray(col, np.float32))
    img[:] = 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(a, 0, 1))
    return img


def ramp(stops, t):
    """Colours along t: stops [(at, '#hex'), ...]."""
    xs = [s[0] for s in stops]; cs = np.stack([hexc(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, k]) for k in range(3)], -1).astype(np.float32)


def bloom(img, thr=0.75, s=(6, 20, 60), k=(0.35, 0.3, 0.25)):
    hot = np.clip(img - thr, 0, None) / (1 - thr) * img
    for a, b in zip(s, k): light(img, (1, 1, 1), np.zeros(img.shape[:2], np.float32)); img[:] = 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(blur(hot, a) * b, 0, 1))
    return img


def grade(img, sat=1.0, con=1.0, mid=0.5, gamma=1.0):
    g = img @ np.float32([0.3, 0.59, 0.11]); out = g[..., None] + (img - g[..., None]) * sat
    return np.clip(np.clip((out - mid) * con + mid, 0, 1) ** gamma, 0, 1).astype(np.float32)


# ---- oil paint: strokes that follow the picture, large ones first, each with the marks of its bristles and a ridge at its edge
@njit(cache=True, fastmath=True)
def _strokes(src, can, hgt, ang, diff, seeds, rad, length, thr, bris, load, curv, seed):
    np.random.seed(seed)
    H, W = src.shape[:2]; nb, bl = bris.shape
    for k in range(len(seeds)):
        x0, y0 = seeds[k]; xi, yi = int(x0), int(y0)
        if diff[yi, xi] < thr: continue
        r = rad * (0.7 + 0.6 * np.random.random())
        c0, c1, c2 = src[yi, xi, 0], src[yi, xi, 1], src[yi, xi, 2]
        # A painter's colour is never quite the one beside it.
        j = (np.random.random() - 0.5) * 0.05; c0 += j + (np.random.random() - 0.5) * 0.03; c1 += j; c2 += j + (np.random.random() - 0.5) * 0.03
        row = int(np.random.random() * nb); L = length * r * (0.6 + 0.8 * np.random.random())
        x, y = x0, y0; a = ang[yi, xi]; flip = 1.0 if np.random.random() > 0.5 else -1.0
        x -= math.cos(a) * L * 0.4 * flip; y -= math.sin(a) * L * 0.4 * flip
        pax = math.cos(a) * flip; pay = math.sin(a) * flip; s = 0.0; step = max(0.7, r * 0.22)
        while s < L:
            ix, iy = int(x), int(y)
            if ix < 0 or iy < 0 or ix >= W or iy >= H: x += pax * step; y += pay * step; s += step; continue
            if s > r and (abs(src[iy, ix, 0] - c0) + abs(src[iy, ix, 1] - c1) + abs(src[iy, ix, 2] - c2)) > 0.34: break
            a = ang[iy, ix]; dx, dy = math.cos(a), math.sin(a)
            if dx * pax + dy * pay < 0: dx, dy = -dx, -dy
            dx = pax * (1 - curv) + dx * curv; dy = pay * (1 - curv) + dy * curv; n = math.sqrt(dx * dx + dy * dy) + 1e-6; dx /= n; dy /= n; pax, pay = dx, dy
            t = s / L; w = r * min(1.0, 0.55 + t * 5) * (1.0 - 0.35 * max(0.0, t - 0.7) / 0.3); dry = max(0.0, t - 0.55) / 0.45
            q = -w
            while q <= w:
                px = int(x - dy * q); py = int(y + dx * q)
                if 0 <= px < W and 0 <= py < H:
                    e = abs(q) / w; b = bris[row, int((q / r + 1) * 0.5 * (bl - 1)) % bl]
                    al = load * min(1.0, (1 - e) * w * 0.8 + 0.12) * (1 if b > dry * 0.75 else 0.12)
                    can[py, px, 0] += (c0 + (b - 0.5) * 0.045 - can[py, px, 0]) * al; can[py, px, 1] += (c1 + (b - 0.5) * 0.045 - can[py, px, 1]) * al; can[py, px, 2] += (c2 + (b - 0.5) * 0.045 - can[py, px, 2]) * al
                    ridge = b * 0.7 + 0.5 * e ** 6
                    hgt[py, px] += (ridge * (0.35 + 0.65 * min(1.0, r / 14)) - hgt[py, px]) * al * 0.8
                q += 0.6
            x += dx * step; y += dy * step; s += step


def oil(src, sizes=(34, 18, 9, 5, 2.6), seed=1, detail=None, length=6.0, ground='#3a2f2a', swirl=None, curv=0.35):
    """The picture as oil paint, and the paint's height. `detail` 0..1 says where the finest brushes go."""
    src = np.clip(src, 0, 1).astype(np.float32); H, W = src.shape[:2]; r = np.random.default_rng(seed)
    can = blank(W, H, ground) + (noise(W, H, 60, 5, seed)[..., None] * 0.03); hgt = np.zeros((H, W), np.float32)
    lum = src @ np.float32([0.3, 0.59, 0.11])
    bris = np.clip(blur(r.random((64, 48)).astype(np.float32), 0.8) * 2.4 - 0.7, 0, 1)
    for k, R in enumerate(sizes):
        ref = blur(src, R * 0.42); g = blur(lum, max(1.0, R * 0.5)); gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1); s = R * 1.6
        xx, yy, xy = blur(gx * gx, s), blur(gy * gy, s), blur(gx * gy, s)
        ang = 0.5 * np.arctan2(2 * xy, xx - yy) + math.pi / 2; weak = 1 - smooth(1e-6, 6e-5, np.sqrt((xx - yy) ** 2 + 4 * xy ** 2))
        lazy = (noise(W, H, 240, 2, seed + 9) * 0.9 + 0.15) if swirl is None else swirl
        ang = np.arctan2(np.sin(ang) * (1 - weak) + np.sin(lazy) * weak, np.cos(ang) * (1 - weak) + np.cos(lazy) * weak).astype(np.float32)
        d = np.abs(ref - can).sum(-1); d = blur(d, R * 0.35)
        if detail is not None and k >= 2: d = d * (0.25 + 1.5 * detail)
        if k == 0: d = np.ones_like(d)
        n = int(W * H / (R * R) * (1.5 if k < 2 else 2.0)); seeds = np.stack([r.random(n) * (W - 1), r.random(n) * (H - 1)], 1).astype(np.float32)
        _strokes(ref, can, hgt, ang, d.astype(np.float32), seeds, float(R), float(length if k < 3 else length * 1.3), 0.0 if k == 0 else 0.05 + 0.012 * k, bris, 0.86, curv, seed + k)
    return np.clip(can, 0, 1), hgt


def load(p):
    a = cv2.imread(str(p), cv2.IMREAD_UNCHANGED)
    if a is None: raise FileNotFoundError(p)
    a = a.astype(np.float32) / (65535 if a.dtype == np.uint16 else 255)
    return a[..., [2, 1, 0]] if a.ndim == 3 and a.shape[2] == 3 else a[..., [2, 1, 0, 3]] if a.ndim == 3 else a


def save(p, a):
    a = np.clip(a, 0, 1); a = a[..., [2, 1, 0]] if a.ndim == 3 and a.shape[2] == 3 else a[..., [2, 1, 0, 3]] if a.ndim == 3 else a
    a = (a * 255 + 0.5).astype(np.uint8) if not str(p).endswith('.hi.png') else (a * 65535 + 0.5).astype(np.uint16)
    cv2.imwrite(str(p), a)
