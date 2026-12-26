"""Makes the site's pictures out of the rendered books, each song's together under 90 KB:
  python pack.py <build folder> <the site's songbooks folder> <folder for large pictures, or -> <set> <song...>
For every song its cover laid flat, the book without it, and a small cover of its own for the row of small books; and the two shadows all
of them share."""
import io
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from book import B, H, T
from small import small

SIDE, HEAD, FOOT, BUDGET, DOTS = 0.02, 0.05, 0.02, 90_000, 760


def seen(p):
    """Where a point of the closed book stands in its picture, in board widths from the middle, y down."""
    a, b = math.radians(B['tilt']), math.radians(B['yaw']); x, y, z = p[0] - B['midx'], p[1] - H / 2, p[2] + T / 2
    x, z = x * math.cos(b) + z * math.sin(b), z * math.cos(b) - x * math.sin(b); y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a); k = B['far'] / (B['far'] - z); return x * k, -y * k


def read(f, rich=1.14, deep=1.07):
    """A render, a little richer and deeper than the camera's flat light left it."""
    a = cv2.imread(str(f), -1).astype(np.float32) / 65535; c = a[..., :3]; g = (c @ np.float32([0.11, 0.59, 0.3]))[..., None]; a[..., :3] = np.clip(g + (c - g) * rich, 0, 1) ** deep * a[..., 3:]; return a


def webp(a, q, soft=60):
    """Colour not yet divided by its alpha in, bytes out. A shadow needs its whole transparency (soft=100), or it falls in steps."""
    al = a[..., 3:]; c = np.clip(np.where(al > 1e-3, a[..., :3] / np.maximum(al, 1e-3), 0), 0, 1); al8 = np.clip(al * 255 + 0.5, 0, 255).astype(np.uint8); f = io.BytesIO()
    Image.fromarray(np.dstack([(c[..., ::-1] * 255 + 0.5).astype(np.uint8), al8]), 'RGBA').save(f, 'WEBP', quality=q, alpha_quality=soft, method=6); return f.getvalue()


def under(limit, *made, most=0):
    """The first of these pictures, the finest first, that comes under so many bytes at a quality worth looking at; if none does, under `most`."""
    for low, high in ((52, 88), (40, 52)):
        for a in made:
            best = webp(a, low), low
            if len(best[0]) > limit: continue
            while high - low > 3:
                q = (low + high) // 2; b = webp(a, q)
                if len(b) <= limit: best = b, q; low = q
                else: high = q
            return best
    if most: return under(most, *made)
    raise SystemExit(f'over {limit} bytes at the lowest quality')


def flat(a, px):
    """The cover as it would lie on a table, with room for the ribbon over its head."""
    k = a.shape[0] / B['tall']; P = [(-SIDE, -FOOT), (1 + SIDE, -FOOT), (1 + SIDE, H + HEAD), (-SIDE, H + HEAD)]; w, h = round((1 + 2 * SIDE) * px), round((H + HEAD + FOOT) * px)
    src = np.float32([[(q[0] + B['wide'] / 2) * k, (q[1] + B['tall'] / 2) * k] for q in (seen((x, y, 0)) for x, y in P)]); dst = np.float32([[0, h], [w, h], [w, 0], [0, 0]])
    return np.clip(cv2.warpPerspective(a, cv2.getPerspectiveTransform(src, dst), (w, h), flags=cv2.INTER_CUBIC), 0, 1)


def calm(a):
    """The first leaf without its grain: it lies under the cover and the song's own pages, and grain is dear in bytes."""
    k = a.shape[0] / B['tall']; P = np.int32([[(q[0] + B['wide'] / 2) * k, (q[1] + B['tall'] / 2) * k] for q in (seen(c) for c in ((0.03, 0.03, -B['board']), (0.955, 0.03, -B['board']), (0.955, H - 0.03, -B['board']), (0.03, H - 0.03, -B['board'])))])
    p = cv2.fillConvexPoly(np.zeros(a.shape[:2], np.float32), P, 1.0); flat_ = cv2.GaussianBlur(a[..., :3] * p[..., None], (0, 0), 14) / np.maximum(cv2.GaussianBlur(p, (0, 0), 14), 1e-3)[..., None]
    m = cv2.GaussianBlur(p, (0, 0), 2)[..., None]; return np.dstack([a[..., :3] * (1 - m) + flat_ * m, a[..., 3]])


def crisp(a, k=0.35):
    s = cv2.GaussianBlur(a, (0, 0), 0.9); r = np.clip(a + (a - s) * k, 0, 1); r[..., 3] = a[..., 3]; r[..., :3] = np.minimum(r[..., :3], r[..., 3:]); return r


def grainless(a, k):
    """Less of the leather's or the cloth's grain, every line of the drawing kept."""
    return np.dstack([cv2.bilateralFilter(a[..., :3].astype(np.float32), 7, k, 2.2), a[..., 3]])


def on(top, below): return top + below * (1 - top[..., 3:])
def sized(a, w, h): return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)


def shadow(build, name, w, h):
    """The floor's shadow, as wide as the book's picture is once cut to it."""
    a = read(build / f'shadow-{name}.png'); a[..., :3] = 0; return ended(cv2.GaussianBlur(cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC), (0, 0), 2))


def ended(a, by=0.14):
    """It runs out before the picture's own edge does."""
    h, w = a.shape[:2]; f = lambda n: np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * by), 0, 1); s = lambda t: t * t * (3 - 2 * t); return a * (s(f(w))[None, :] * s(np.clip(f(h) * 2.5, 0, 1))[:, None])[..., None]


def still(build, whole):
    """The book on its shadow, for looking at."""
    h, w = whole.shape[:2]; m = round(0.16 * w); sh = shadow(build, 'closed', round(2.4 / B['wide'] * w), h); x = (sh.shape[1] - w) // 2; sh = ended(sh[:, x - m:x + w + m]); top = np.zeros_like(sh); top[:, m:m + w] = whole; return on(top, sh)


def shot(kind, song): return f'{song}-smooth' if kind == 'cloth' else song


def main(build, site, large, kind, songs):
    build, site = Path(build), Path(site); (site / kind).mkdir(parents=True, exist_ok=True); full = 0
    for n in ('closed', 'open'): a = shadow(build, n, 580, 416); (site / f'shadow-{n}.webp').write_bytes(webp(a, 60, 100))
    for s in songs:
        d = build / f'{kind}-{s}'; closed, body = read(d / 'closed.png'), calm(read(d / 'body.png')); h, w = closed.shape[:2]; W_ = round(B['wide'] * DOTS); H_ = round(B['tall'] * DOTS); whole = on(closed, body)
        f = flat(closed, DOTS); t = small(build, kind, s, flat(read(build / f'{kind}-{shot(kind, s)}' / 'closed.png'), DOTS) if kind == 'cloth' else f); t, qt = under(6_500, t, grainless(t, 0.10), grainless(t, 0.25), sized(t, round(t.shape[1] * 0.84), round(t.shape[0] * 0.84)), most=8_500); b, qb = under(19_500, sized(body, W_, H_), sized(body, round(W_ * 0.84), round(H_ * 0.84))); less = [sized(f, round(f.shape[1] * k), round(f.shape[0] * k)) for k in (0.84, 0.74)]; c, qc = under(BUDGET - len(b) - len(t), crisp(f), f, grainless(f, 0.05), grainless(f, 0.09), grainless(f, 0.14), *less, grainless(less[1], 0.07), grainless(less[1], 0.16))
        for name, data in ((s, c), (f'{s}-body', b), (f'{s}-small', t)): (site / kind / f'{name}.webp').write_bytes(data)
        full += len(c) + len(b) + len(t); print(f'{kind} {s}: {(len(c) + len(b) + len(t)) / 1000:.0f} KB (cover {len(c) // 1000} at {qc}, body {len(b) // 1000} at {qb}, small {len(t) / 1000:.1f} at {qt})', flush=True)
        if large != '-': Path(large).mkdir(parents=True, exist_ok=True); (Path(large) / f'{kind}-{s}.webp').write_bytes(webp(still(build, whole), 88, 100))
    print(f'{kind}: {full / 1e6:.2f} MB for {len(songs)} books')


if __name__ == '__main__': main(*sys.argv[1:5], sys.argv[5:])
