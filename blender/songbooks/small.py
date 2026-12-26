"""The small covers for the row under the open book: the same picture as the bound book's, larger on its board, under one ruled line and a
name that can be read at the width of a thumb. pack.py makes them; `sheet` beside each other for looking at:
  python small.py <build folder> <set> <picture> <song...>"""
import json
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from book import FRONT
from brush import cartouche
from ornament import along, flower, rect, rim, ruled_round, star, swell
from paint import blur, hexc, over
from stuff import leather, letters, SAID, tooled, word

W, H_ = FRONT; CX = W / 2; WIDE, SIDE, HEAD, FOOT = {'cloth': 264}, 0.02, 0.05, 0.02
# The cloth covers whose own names are too fine or too faint to read small: each word's place as bound and as it is here, if it stays, and the
# new colour. Every other one is only made smaller.
CLOTH = {'clair-de-lune': ({'title': ((844, 196, 740, 200), (700, 236, 960, 290)), 'by': ((844, 346, 560, 54), None)}, '#eef3ff'), 'daylight': ({'title': ((920, 330, 640, 300), (730, 330, 860, 430)), 'by': ((920, 526, 340, 38), None)}, '#143048'),
         'idea22': ({'t0': ((800, 196, 560, 104), (800, 196, 620, 120)), 't1': ((800, 430, 900, 290), (800, 450, 900, 320))}, '#fff4e4')}


def rows(t): w = t.replace('\n', ' ').split(' '); return t if len(t) < 14 or len(w) < 2 else '\n'.join(min(((' '.join(w[:i]), ' '.join(w[i:])) for i in range(1, len(w))), key=lambda p: max(map(len, p))))
def lit(c):
    a = np.clip(c.rgb, 0, 1); lo = cv2.GaussianBlur(c.up, (0, 0), 2.4); return np.clip(a * (1 + 2.4 * np.clip((lo - np.roll(lo, (4, 4), (0, 1))) * 60, -0.3, 0.3))[..., None], 0, 1)


def full(flat):
    """The bound cover laid flat, at the size it was drawn, without the room left round it: its colour, and where it is."""
    f = flat.shape[1] / (1 + 2 * SIDE); al = flat[..., 3:]; a = np.dstack([(flat[..., :3] / np.maximum(al, 1e-3))[..., ::-1], al]); a = cv2.warpAffine(a, np.float32([[W / f, 0, -SIDE * W], [0, W / f, -HEAD * W]]), (W, H_), flags=cv2.INTER_CUBIC); return a[..., :3], np.clip(a[..., 3], 0, 1)


def moved(a, P, box):
    """The window P of the picture and its frame, as large as it goes in the box: where it is, and the picture there."""
    lo, hi = P.min(0), P.max(0); k = min((box[2] - box[0]) / (hi[0] - lo[0]), (box[3] - box[1]) / (hi[1] - lo[1])); c = (lo + hi) / 2; t = np.float32([(box[0] + box[2]) / 2, box[1] + (hi[1] - lo[1]) * k / 2]); M = np.float32([[k, 0, t[0] - k * c[0]], [0, k, t[1] - k * c[1]]]); return (P - c) * k + t, cv2.warpAffine(a, M, (W, H_), flags=cv2.INTER_CUBIC)


def named(build, q, n, face): return letters(build / 'letters-s', {'t': {**face, 'text': rows(q['title']), 'size': 260, 'lead': 1.16}} | ({'n': {'face': 'Noto Nastaliq Urdu:wght@600', 'text': SAID[n]['native'], 'size': 300, 'joined': True}} if n == 'golden-dreams' else {}))


def as_bound(build, kind, n, a, rgb):
    """Drawn colours as the camera saw them on the bound book: what its light did to the same cover, silver left out."""
    d = build / f'{kind}-{n}'; pic = lambda f: (lambda p: p.astype(np.float32) / np.iinfo(p.dtype).max)(cv2.imread(str(d / f), -1)); was, foil = pic('front-colour.png')[..., 2::-1], pic('front-foil.png'); foil = foil if foil.ndim == 2 else foil[..., :3].max(-1)
    A, B, F = (cv2.resize(x[60:-60, 60:-60], (200, 290), interpolation=cv2.INTER_AREA) for x in (was, a, foil)); ok = F < 0.12; k = [np.polyfit(A[..., i][ok], B[..., i][ok], 1) for i in range(3)]; return np.clip(rgb * np.float32([max(0.35, q[0]) for q in k]) + np.float32([np.clip(q[1], 0, 0.12) for q in k]), 0, 1)


def on_board(build, kind, n, a):
    d = build / f'{kind}-{n}'
    if kind == 'leather':
        import leather as T; from tooling import BOOKS
        q = {**T.SONGS, **{k: b[2] for k, b in BOOKS.items()}}[n]; c = leather(W, H_, q['skin'], 3 + len(n)); P = np.load(d / 'window.npy'); L = named(build, q, n, {'face': q['face'], 'space': 0.02}); box = (150, 150, W - 150, 1610); two = L['t'].shape[0] > L['t'].shape[1] * 0.42
        tooled(c, c.mask([rim(rect(64, 64, W - 64, H_ - 64), 16)]), 1, 0.04)
    else:
        import lacquer as T; from minis import BOOKS
        q = {**T.SONGS, **{k: b[3] for k, b in BOOKS.items()}}[n]; form = {**T.FRAME, **{k: b[1:3] for k, b in BOOKS.items()}}[n][1]; c = T.ground(W, H_, q, 3); P = swell(form(), 60); L = named(build, q, n, {'face': 'Marcellus SC', 'space': 0.03}); box = (190, 176, W - 190, 1670)
        over(c.rgb, q['band'], c.mask([rect(56, 56, W - 56, H_ - 56)]) * (1 - c.mask([rect(140, 140, W - 140, H_ - 140)]))); quarter = [T.lobed(x, y, 400, 480, 12, 0.10, 0.06) for x in (146, W - 146) for y in (146, H_ - 146)]; inn = c.mask([rect(146, 146, W - 146, H_ - 146)]); over(c.rgb, q['corner'], c.mask(quarter) * inn); c.leafed([ruled_round(p, 0, 10) for p in quarter], inn); X, A_ = along(rect(97, 97, W - 97, H_ - 97), 147); c.leafed([z for i, (p, t) in enumerate(zip(X, A_)) for z in (flower(p[0], p[1], 32, 6) if i % 2 else [star(p[0], p[1], 34, 4, 0.36)])]); T.flowered(c, q, [], [(W / 2 + sx * (W / 2 - 292), H_ / 2 + sy * (H_ / 2 - 300), 62) for sx in (-1, 1) for sy in (-1, 1)]); c.leafed([rim(rect(e, e, W - e, H_ - e), w) for e, w in ((48, 14), (140, 12))])
    P, art = moved(a, P, box); foot = P[:, 1].max(); m = c.mask([P]); rgb = lit(c); rgb = as_bound(build, kind, n, a, rgb)
    rgb *= (1 - 0.5 * blur(c.mask([P + [0, 14]]), 16) * (1 - m))[..., None]; rgb = rgb * (1 - m[..., None]) + art * m[..., None]; y = (foot + H_ - 84) / 2; high = H_ - 84 - foot
    ink = c.mask([]) * 0
    if kind == 'lacquer':
        plate = cartouche(CX, H_ - 330, 880, 380); p = c.mask([swell(plate, 24)]); over(rgb, q['deep'], p); over(rgb, q['corner'], c.mask([plate])); ink = c.mask([ruled_round(plate, 22, 9), ruled_round(plate, 0, 5)]); y, high = H_ - 330, 330
    if 'n' in L: ink = np.maximum(ink, np.maximum(word(W, H_, L['n'], CX, y - high * 0.13, wide=1000, tall=high * 0.60), word(W, H_, L['t'], CX, y + high * 0.33, wide=760, tall=high * 0.17)))
    else: ink = np.maximum(ink, word(W, H_, L['t'], CX, y, wide=1180, tall=high * (0.74 if '\n' in rows(q['title']) else 0.52)))
    fat = np.clip(cv2.GaussianBlur(ink, (0, 0), 1.6) * 2.2, 0, 1); rgb *= (1 - 0.55 * blur(np.roll(fat, (7, 5), (0, 1)), 5) * (1 - fat))[..., None]; over(rgb, '#e9eef2', fat); return rgb


def on_cloth(build, n, a):
    from cloth import WORDS; from prints import BOOKS
    words, col = CLOTH[n]; says = {**WORDS, **{s: b[2] for s, b in BOOKS.items()}}[n] | {'by': {'face': 'Jost:wght@500', 'text': SAID[n]['credit'], 'size': 130, 'space': 0.07}}; L = letters(build / 'letters-c', {f'{n}-{k}': says[k] for k in words})
    at = lambda i: np.maximum.reduce([word(W, H_, L[f'{n}-{k}'], *p[i]) for k, p in words.items() if p[i]]); k = 0.3; gone = cv2.dilate(at(0), np.ones((25, 25))); s = cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    s = cv2.inpaint((np.clip(s, 0, 1) * 255).astype(np.uint8), (cv2.resize(gone, s.shape[1::-1]) > 0.05).astype(np.uint8), 7, cv2.INPAINT_TELEA).astype(np.float32) / 255; m = blur(gone, 5)[..., None]; rgb = a * (1 - m) + cv2.resize(s, (W, H_), interpolation=cv2.INTER_CUBIC) * m
    over(rgb, col, np.clip(cv2.GaussianBlur(at(1), (0, 0), 3) * 2.6, 0, 1)); return rgb


def small(build, kind, n, flat):
    """The picture itself, colour times alpha, as wide as the others are with the room round them."""
    build = Path(build); a, there = full(flat); ribbon = json.loads((build / f'{kind}-{n}/look.json').read_text())['ribbon']
    if n not in SAID: rgb = a
    elif kind == 'cloth': rgb = on_cloth(build, n, a) if n in CLOTH else a
    else: rgb = on_board(build, kind, n, a); there = np.ones_like(there)
    h = round((H_ / W + HEAD + FOOT) * W); w = round((1 + 2 * SIDE) * W); ox, oy = round(SIDE * W), round(HEAD * W); out = np.zeros((h, w, 4), np.float32)
    x = np.arange(W) / W; groove = int(kind != 'cloth' and n in SAID); rgb = np.clip(rgb * (1 - groove * 0.42 * np.exp(-((x - 0.050) / 0.010) ** 2) + groove * 0.10 * np.exp(-((x - 0.072) / 0.012) ** 2))[None, :, None], 0, 1); out[oy:oy + H_, ox:ox + W] = np.dstack([rgb * there[..., None], there])
    if SAID.get(n, {}).get('favorite'):
        # His favorites' ribbon, broader than the bound one so it is still seen.
        x0, x1, y0, y1 = ox + 1268, ox + 1432, 6, oy + 470; P = np.float32([(x0, y0), (x1, y0), (x1, y1), ((x0 + x1) / 2, y1 - 84), (x0, y1)]); m = np.zeros((h, w), np.float32); cv2.fillPoly(m, [np.int32(P)], 1.0, cv2.LINE_AA); s = blur(np.roll(m, (16, 14), (0, 1)), 14) * 0.6 * out[..., 3]; out[..., :3] *= (1 - s)[..., None]
        t = np.clip((np.arange(w) - x0) / (x1 - x0), 0, 1); v = 0.86 + 0.30 * np.sin(t * math.pi) ** 2 - 0.10 * t; r = np.clip(np.broadcast_to(hexc(ribbon), out[..., :3].shape) * v[None, :, None], 0, 1); out[..., :3] = out[..., :3] * (1 - m[..., None]) + r * m[..., None]; out[..., 3] = np.maximum(out[..., 3], m)
    wide = WIDE.get(kind, 208); size = (round((1 + 2 * SIDE) * wide), round((H_ / W + HEAD + FOOT) * wide)); return cv2.resize(out, size, interpolation=cv2.INTER_AREA)[..., [2, 1, 0, 3]]


if __name__ == '__main__':
    import pack
    build, kind = Path(sys.argv[1]), sys.argv[2]; S = []
    for n in sys.argv[4:]:
        f, g = (pack.flat(pack.read(build / f'{kind}-{q}' / 'closed.png'), pack.DOTS) for q in (n, pack.shot(kind, n))); s = small(build, kind, n, g); w = 216; h = round(f.shape[0] * w / f.shape[1]); big = cv2.resize(f, (w, h), interpolation=cv2.INTER_AREA); S.append(np.concatenate([big, cv2.resize(s, (w, h), interpolation=cv2.INTER_AREA)], 0)); print(n, flush=True)
    a = np.concatenate(S, 1); a = a[..., :3] + np.float32([0.15, 0.14, 0.145]) * (1 - a[..., 3:]); b = cv2.resize(a, None, fx=88 / 216, fy=88 / 216, interpolation=cv2.INTER_AREA); s = np.full((a.shape[0] + b.shape[0], a.shape[1], 3), 0.14, np.float32); s[:a.shape[0]] = a; s[a.shape[0]:, :b.shape[1]] = b; cv2.imwrite(sys.argv[3], (np.clip(s, 0, 1) * 255).astype(np.uint8))
