"""The skies and far things behind the painted scenes, as pictures the scenes stand in front of (plates.py)."""
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from paint import blur, clamp, grid, hexc, light, noise, over, ramp, save, smooth


def clouds(w, h, seed, size, stretch=2.2, cover=0.0, to=(0.5, 0.3), steps=16, reach=0.16, thick=3.2):
    """How thick the cloud is, and how much light from `to` comes through to each part of it."""
    wx, wy = noise(w, h, size * 0.7, 4, seed + 1) * size * 0.16, noise(w, h, size * 0.7, 4, seed + 2) * size * 0.16; x, y = grid(w, h)
    d = cv2.remap(noise(w, h, size, 8, seed, stretch, 0.55), x + wx, y + wy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    d = smooth(-0.15 - cover, 0.95 - cover, d)
    dx, dy = to[0] * w - x, to[1] * h - y; n = np.sqrt(dx * dx + dy * dy) + 1; ln = np.minimum(n, reach * h) / steps; acc = np.zeros_like(d)
    for i in range(1, steps + 1): acc += cv2.remap(d, x + dx / n * ln * i, y + dy / n * ln * i, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return d, np.exp(-acc / steps * thick)


def moon_face(w, h, cx, cy, r, seed=5, phase=None):
    x, y = grid(w, h); u, v = (x - cx) / r, (y - cy) / r; q = u * u + v * v
    disc = 1 - smooth(0.97, 1.02, np.sqrt(q)); sea = smooth(0.05, 0.9, noise(w, h, r * 1.1, 6, seed)); pits = noise(w, h, r * 0.18, 4, seed + 1)
    tone = clamp(0.98 - sea * 0.34 + pits * 0.05 - 0.10 * q)
    if phase is not None: disc = disc * smooth(-0.04, 0.06, np.sqrt((u - phase[0]) ** 2 + (v - phase[1]) ** 2) - phase[2])
    return disc, tone


def night_moon(w=1500, h=1500):
    x, y = grid(w, h); cx, cy, r = w * 0.55, h * 0.36, w * 0.052
    img = ramp([(0, '#0a1430'), (0.35, '#13305a'), (0.62, '#2c5d80'), (0.78, '#5f8ea0'), (1, '#7fa6ad')], y / h * 1.22)
    q = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r
    light(img, '#a9d0e0', 0.75 * np.exp(-(q - 1).clip(0) / 3.4) + 0.3 * np.exp(-(q - 1).clip(0) / 9))
    rng = np.random.default_rng(3); st = np.zeros((h, w), np.float32)
    for _ in range(420): st[int(rng.random() ** 1.5 * h * 0.6), int(rng.random() * w)] = 0.4 + rng.random() * 2.4
    light(img, '#e4f0ff', clamp(blur(st, 1.0) * 5) * (1 - np.exp(-q / 8)))
    d, l = clouds(w, h, 21, 520, 3.4, -0.12, (0.55, 0.36), thick=2.6); near = np.exp(-(q - 1).clip(0) / 6)
    over(img, ramp([(0, '#101d3c'), (0.35, '#2a4768'), (0.7, '#8fb3c2'), (1, '#f1f7f4')], clamp(l * (0.25 + 0.95 * near) + 0.02)), d * 0.86 * smooth(0.0, 0.05, y / h))
    disc, tone = moon_face(w, h, cx, cy, r); over(img, np.stack([tone, tone * 0.99, tone * 0.93], -1), disc * (1 - 0.35 * d))
    return img


def daybreak(w=1700, h=1500):
    x, y = grid(w, h); cx, cy = w * 0.5, h * 0.5
    img = ramp([(0, '#3f6f9c'), (0.3, '#7fb0c8'), (0.52, '#d9cfc8'), (0.66, '#f0b89c'), (0.75, '#e8a890'), (1, '#d99a8c')], y / h)
    q = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / w; light(img, '#fff1dc', 0.95 * np.exp(-q / 0.035) + 0.5 * np.exp(-q / 0.16))
    d, l = clouds(w, h, 44, 420, 2.0, 0.42, (0.5, 0.5), thick=3.6, reach=0.2); d = d * smooth(0.70, 0.52, y / h)
    col = ramp([(0, '#46597a'), (0.25, '#6f8099'), (0.5, '#c0a9a8'), (0.75, '#f9dfc8'), (1, '#fffaf0')], clamp(l * (0.45 + 0.75 * np.exp(-q / 0.4))))
    over(img, col, d * 0.93)
    # Beams through the gaps: the bright of the sky drawn out away from the sun.
    src = clamp((1 - d) * np.exp(-q / 0.16) * 1.5); acc = np.zeros_like(src); M = 46
    for i in range(M):
        s = 1 + i * 0.052; acc += cv2.warpAffine(src, np.float32([[1 / s, 0, cx - cx / s], [0, 1 / s, cy - cy / s]]), (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP) * (1 - i / M) ** 1.1
    light(img, '#ffeeda', clamp(acc / M * 2.4 - 0.05) * 0.9)
    return img


def stars(w=1600, h=1500, seed=8, cres=(0.70, 0.27, 0.036)):
    x, y = grid(w, h); r = np.random.default_rng(seed)
    img = ramp([(0, '#070d2c'), (0.35, '#14235c'), (0.6, '#33458a'), (0.8, '#8b6f9e'), (1, '#d79a9c')], y / h * 1.12)
    a = -0.62; u, v = (x - w * 0.42) * math.cos(a) + (y - h * 0.3) * math.sin(a), -(x - w * 0.42) * math.sin(a) + (y - h * 0.3) * math.cos(a)
    way = np.exp(-(v / (h * 0.085)) ** 2) * clamp(0.62 + 0.6 * noise(w, h, 300, 6, seed)); way *= 1 - 0.75 * smooth(0.1, 0.9, noise(w, h, 210, 6, seed + 3, 2.4)) * np.exp(-(v / (h * 0.035)) ** 2)
    light(img, '#9fb0ea', way * 0.55 * smooth(0.75, 0.3, y / h))
    s1, s2 = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    for _ in range(5200):
        i, j = int(r.random() * h * 0.72), int(r.random() * w); 
        if r.random() < 0.35 + way[i, j]: s1[i, j] = 0.3 + r.random() ** 3 * 2.6
    for _ in range(46): s2[int(r.random() * h * 0.6), int(r.random() * w)] = 1
    light(img, '#e8eeff', clamp(blur(s1, 0.8) * 4.2) * smooth(0.8, 0.45, y / h)); light(img, '#ffffff', clamp(blur(s2, 1.7) * 26 + blur(s2, 7) * 60))
    cx, cy, R = w * cres[0], h * cres[1], w * cres[2]; q = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / R; light(img, '#c3cdf5', 0.6 * np.exp(-(q - 0.6).clip(0) / 1.6))
    disc, tone = moon_face(w, h, cx, cy, R, 3, (-0.42, -0.22, 0.86)); over(img, np.stack([tone] * 3, -1) * hexc('#fdfaf2'), disc)
    return img


def city(w=1500, h=1300, seed=9):
    """A town at night behind a wet pane: near and far lights out of focus, a street that glows, runs of rain."""
    r = np.random.default_rng(seed); x, y = grid(w, h); img = ramp([(0, '#0d0b2a'), (0.35, '#231548'), (0.55, '#4f2166'), (0.7, '#8c2f74'), (0.8, '#c04a80'), (1, '#2a1238')], y / h); light(img, '#ff6aa8', 0.35 * smooth(0.2, 0.9, noise(w, h, 420, 4, 3, 2.0)) * smooth(0.2, 0.6, y / h))
    cols = ['#ff4f9a', '#ff86b8', '#7fe0ff', '#ffd9c4', '#b48cff', '#ff7a6a', '#fff3ea', '#58b7ff']
    def dot(wx, wy, R, c, k):
        y0, y1, x0, x1 = int(max(0, wy - R * 1.3)), int(min(h, wy + R * 1.3)), int(max(0, wx - R * 1.3)), int(min(w, wx + R * 1.3))
        if y1 > y0 and x1 > x0: q = np.sqrt((x[y0:y1, x0:x1] - wx) ** 2 + (y[y0:y1, x0:x1] - wy) ** 2) / R; light(img[y0:y1, x0:x1], c, (1 - smooth(0.8, 1.12, q)) * (0.6 + 0.4 * q ** 4) * k)
    for base, tone, soft, lit in ((0.34, '#2a1a52', 16, 0.10), (0.46, '#1e1240', 11, 0.16), (0.60, '#140c2e', 7, 0.13)):
        px = -40
        while px < w:
            bw = int(r.integers(90, 220)); top = int(h * (base + (r.random() - 0.6) * 0.30)); m = np.zeros((h, w), np.float32); m[top:, max(0, px):max(0, px + bw)] = 1; over(img, tone, blur(m, soft) * 0.9); c = cols[int(r.integers(len(cols)))]
            for wy in range(top + 30, int(h * 0.95), 34):
                for wx in range(px + 18, px + bw - 12, 30):
                    if r.random() < lit: dot(wx + r.normal() * 3, wy, 7 + soft * 0.5, c if r.random() < 0.6 else '#ffe6d6', 0.25 + 0.4 * r.random())
            px += bw + int(r.integers(-14, 60))
    for _ in range(46): dot(r.random() * w, h * (0.62 + 0.22 * r.random() ** 1.5), 20 + r.random() ** 2 * 46, cols[int(r.integers(len(cols)))], 0.16 + 0.34 * r.random())
    return img


def heap(img, col, seed, size, stretch, cover, sun, tight=0.4, thick=3.4, fade=None, k=0.95):
    """Clouds over a sky, dark to bright in `col` by how much of the sun gets through to them."""
    h, w = img.shape[:2]; x, y = grid(w, h); d, l = clouds(w, h, seed, size, stretch, cover, sun, thick=thick); q = np.sqrt((x - sun[0] * w) ** 2 + (y - sun[1] * h) ** 2) / w; d = d * (fade(y / h) if fade else 1); over(img, ramp(col, clamp(l * (0.42 + 0.72 * np.exp(-q / tight)))), d * k); return d


def specks(img, seed, n, low, k=1.0):
    h, w = img.shape[:2]; r = np.random.default_rng(seed); a, b = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32); y = grid(w, h)[1] / h
    for _ in range(n): a[int(r.random() * h * low), int(r.random() * w)] = 0.3 + r.random() ** 3 * 2.4
    for _ in range(n // 60): b[int(r.random() * h * low), int(r.random() * w)] = 1
    f = smooth(low, low * 0.5, y) * k; light(img, '#e8eeff', clamp(blur(a, 0.8) * 4.2) * f); light(img, '#ffffff', clamp(blur(b, 1.6) * 24 + blur(b, 6) * 50) * f)


def rosy(w=1600, h=1500):
    """Break of day: rose under blue, long banks of cloud lit from below."""
    x, y = grid(w, h); img = ramp([(0, '#4a6fae'), (0.26, '#8fa3d0'), (0.46, '#d9b3cc'), (0.60, '#f6b9ae'), (0.70, '#ffd3b9'), (1, '#f0a99c')], y / h); q = np.sqrt((x - w * 0.52) ** 2 + (y - h * 0.66) ** 2) / w; light(img, '#fff0e0', 0.8 * np.exp(-q / 0.06) + 0.45 * np.exp(-q / 0.22))
    heap(img, [(0, '#56578c'), (0.3, '#8f7fae'), (0.55, '#d995ac'), (0.8, '#ffc9b4'), (1, '#fff3e6')], 61, 400, 2.6, 0.30, (0.52, 0.68), 0.5, 3.4, lambda v: smooth(0.72, 0.55, v)); heap(img, [(0, '#8a6a9c'), (0.5, '#f0a3a4'), (1, '#ffe6d6')], 77, 210, 5.0, 0.05, (0.52, 0.68), 0.4, 3.0, lambda v: smooth(0.42, 0.56, v) * smooth(0.74, 0.62, v), 0.85); return img


def bluehour(w=1600, h=1500):
    x, y = grid(w, h); img = ramp([(0, '#050b26'), (0.35, '#10235a'), (0.60, '#2b4f94'), (0.78, '#6f86bc'), (0.90, '#c39ab4'), (1, '#e8a59c')], y / h * 1.10); specks(img, 5, 3800, 0.74); heap(img, [(0, '#0c1738'), (0.5, '#2c4a86'), (1, '#a9b3dc')], 23, 460, 4.2, -0.22, (0.6, 0.95), 0.6, 2.4, lambda v: smooth(0.15, 0.5, v), 0.7); return img


def dusk(w=1600, h=1500):
    """After the sun: a red edge, a dark bank coming over."""
    x, y = grid(w, h); img = ramp([(0, '#16224c'), (0.32, '#3f4a86'), (0.52, '#8a6a9e'), (0.66, '#e08a90'), (0.76, '#ffb79c'), (1, '#c97a86')], y / h * 1.06); specks(img, 9, 1500, 0.42, 0.8); q = np.sqrt((x - w * 0.2) ** 2 + ((y - h * 0.73) * 1.8) ** 2) / w; light(img, '#ffd0b0', 0.7 * np.exp(-q / 0.16))
    heap(img, [(0, '#232a56'), (0.35, '#55507f'), (0.62, '#b86f8e'), (0.85, '#ffa994'), (1, '#ffe3cf')], 47, 430, 3.0, 0.24, (0.2, 0.76), 0.46, 3.6, lambda v: smooth(0.76, 0.62, v)); return img


def storm(w=1600, h=1500):
    """Rain cloud on rain cloud, hanging in sheets over the far shore."""
    x, y = grid(w, h); img = ramp([(0, '#5a6c7e'), (0.5, '#93a5b2'), (0.72, '#ced8da'), (1, '#a3b1ba')], y / h); heap(img, [(0, '#33404f'), (0.4, '#647687'), (0.75, '#a9b7c0'), (1, '#edf1f0')], 31, 520, 2.2, 0.75, (0.62, 0.66), 0.7, 3.2, lambda v: smooth(0.70, 0.42, v)); heap(img, [(0, '#435160'), (0.6, '#8797a4'), (1, '#e3e9ea')], 32, 230, 3.2, 0.35, (0.62, 0.66), 0.6, 3.0, lambda v: smooth(0.62, 0.40, v), 0.8)
    s = blur(noise(w, h, 150, 3, 12, 0.10), 9); over(img, '#8496a3', 0.42 * smooth(-0.2, 0.9, s) * smooth(0.40, 0.62, y / h)); light(img, '#f3f5f0', 0.40 * np.exp(-(((x - w * 0.62) / (w * 0.16)) ** 2 + ((y - h * 0.66) / (h * 0.06)) ** 2))); return img


def morning(w=1500, h=1500):
    """A garden through a window, too bright and too far to be more than leaves and light."""
    r = np.random.default_rng(3); x, y = grid(w, h); img = ramp([(0, '#f3f3ee'), (0.4, '#fbeee4'), (0.62, '#e3ddc8'), (0.8, '#a9bfa6'), (1, '#7fa08a')], y / h)
    for base, col, soft in ((0.42, '#c9d3c4', 26), (0.56, '#a3bba3', 19), (0.70, '#7fa389', 13)):
        m = np.zeros((h, w), np.float32); e = h * (base + 0.10 * noise(w, 1, 380, 4, int(base * 100))[0]); m[y > e[None, :]] = 1; over(img, col, blur(m, soft) * 0.85)
    for _ in range(420): cx, cy, R = r.random() * w, h * (0.30 + 0.66 * r.random()), 9 + 26 * r.random(); y0, y1, x0, x1 = int(max(0, cy - R - 2)), int(min(h, cy + R + 2)), int(max(0, cx - R - 2)), int(min(w, cx + R + 2)); light(img[y0:y1, x0:x1], ('#fffbe9', '#eaf6dc', '#ffe6e0')[int(r.integers(3))], 0.30 * (1 - smooth(0.82, 1.08, np.sqrt((x[y0:y1, x0:x1] - cx) ** 2 + (y[y0:y1, x0:x1] - cy) ** 2) / R)) * r.random())
    light(img, '#ffffff', 0.55 * np.exp(-(((x - w * 0.35) / (w * 0.4)) ** 2 + ((y - h * 0.15) / (h * 0.4)) ** 2))); return img


def winter(w=1300, h=1500):
    """A park at night under snow, seen from a warm room."""
    r = np.random.default_rng(6); x, y = grid(w, h); img = ramp([(0, '#0c1c48'), (0.45, '#2a4f94'), (0.66, '#7fa0d4'), (1, '#dfeaf8')], y / h); specks(img, 4, 900, 0.5); cx, cy = w * 0.53, h * 0.38; q = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / (w * 0.036); light(img, '#cfe0ff', 0.7 * np.exp(-(q - 0.8).clip(0) / 2.6)); disc, tone = moon_face(w, h, cx, cy, w * 0.036); over(img, np.stack([tone] * 3, -1), disc)
    for base, col, tall, n in ((0.66, '#5f82ba', 120, 34), (0.71, '#3a5c96', 190, 24), (0.77, '#20396c', 290, 15)):
        m = np.zeros((h, w), np.float32); s = np.zeros((h, w), np.float32); m[y > h * base] = 1
        for i in range(n):
            px, t = (i + r.random()) / n * w, tall * (0.7 + 0.6 * r.random()); top = h * base - t; v = clamp((y - top) / t); wide = t * 0.24 * v * (0.62 + 0.38 * ((v * 9) % 1)); k = (np.abs(x - px) < wide) & (y > top) & (y < h * base + 4); m[k] = 1; s[k & (((v * 9) % 1) < 0.42)] = 1
        over(img, col, blur(m, 1.4)); over(img, '#e6effb', blur(s, 4.5) * 0.45)
    over(img, '#eaf2fc', smooth(0.775, 0.80, y / h)); over(img, '#a9c1e6', 0.6 * smooth(0.1, 0.8, noise(w, h, 260, 4, 8, 3)) * smooth(0.79, 0.84, y / h)); f = np.zeros((h, w), np.float32)
    for _ in range(2600): f[int(r.random() * h), int(r.random() * w)] = 0.4 + r.random() * 1.6
    light(img, '#ffffff', clamp(blur(f, 1.9) * 16)); return img


ALL = {f.__name__: f for f in (night_moon, daybreak, stars, city, rosy, bluehour, dusk, storm, morning, winter)}
if __name__ == '__main__':
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    for n in sys.argv[2:] or ALL: save(out / f'{n}.png', ALL[n]())
