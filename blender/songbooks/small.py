"""The small covers for the row under the open book: the bound cover laid flat, a name too fine for the width of a thumb set anew, and his
favorites' ribbon broader. pack.py makes them."""
import json
import math
from pathlib import Path
import cv2
import numpy as np
from book import FRONT, HEART, heart
from paint import blur, hexc, over
from stuff import letters, SAID, word

W, H_ = FRONT; WIDE, SIDE, HEAD, FOOT = 264, 0.02, 0.05, 0.02
# The covers whose own names are too fine or too faint to read small: each word's place as bound and as it is here, if it stays, and the
# new colour. Every other one is only made smaller.
ANEW = {'clair-de-lune': ({'title': ((844, 196, 740, 200), (700, 236, 960, 290)), 'by': ((844, 346, 560, 54), None)}, '#eef3ff'), 'daylight': ({'title': ((920, 330, 640, 300), (730, 330, 860, 430)), 'by': ((920, 526, 340, 38), None)}, '#143048'),
         'idea22': ({'t0': ((800, 196, 560, 104), (800, 196, 620, 120)), 't1': ((800, 430, 900, 290), (800, 450, 900, 320))}, '#fff4e4')}


def full(flat):
    """The bound cover laid flat, at the size it was drawn, without the room left round it: its colour, and where it is."""
    f = flat.shape[1] / (1 + 2 * SIDE); al = flat[..., 3:]; a = np.dstack([(flat[..., :3] / np.maximum(al, 1e-3))[..., ::-1], al]); a = cv2.warpAffine(a, np.float32([[W / f, 0, -SIDE * W], [0, W / f, -HEAD * W]]), (W, H_), flags=cv2.INTER_CUBIC); return a[..., :3], np.clip(a[..., 3], 0, 1)


def renamed(build, n, a):
    from cloth import WORDS; from prints import BOOKS
    words, col = ANEW[n]; says = {**WORDS, **{s: b[2] for s, b in BOOKS.items()}}[n] | {'by': {'face': 'Jost:wght@500', 'text': SAID[n]['credit'], 'size': 130, 'space': 0.07}}; L = letters(build / 'letters-c', {f'{n}-{k}': says[k] for k in words})
    at = lambda i: np.maximum.reduce([word(W, H_, L[f'{n}-{k}'], *p[i]) for k, p in words.items() if p[i]]); k = 0.3; gone = cv2.dilate(at(0), np.ones((25, 25))); s = cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    s = cv2.inpaint((np.clip(s, 0, 1) * 255).astype(np.uint8), (cv2.resize(gone, s.shape[1::-1]) > 0.05).astype(np.uint8), 7, cv2.INPAINT_TELEA).astype(np.float32) / 255; m = blur(gone, 5)[..., None]; rgb = a * (1 - m) + cv2.resize(s, (W, H_), interpolation=cv2.INTER_CUBIC) * m
    over(rgb, col, np.clip(cv2.GaussianBlur(at(1), (0, 0), 3) * 2.6, 0, 1)); return rgb


def small(build, n, flat):
    """The picture itself, colour times alpha, as wide as the others are with the room round them."""
    build = Path(build); rgb, there = full(flat); look = json.loads((build / n / 'look.json').read_text())
    if n in ANEW: rgb = renamed(build, n, rgb)
    h = round((H_ / W + HEAD + FOOT) * W); w = round((1 + 2 * SIDE) * W); ox, oy = round(SIDE * W), round(HEAD * W); out = np.zeros((h, w, 4), np.float32)
    out[oy:oy + H_, ox:ox + W] = np.dstack([np.clip(rgb, 0, 1) * there[..., None], there])
    if SAID.get(n, {}).get('favorite'):
        # His favorites' ribbon, broader than the bound one so it is still seen.
        x0, x1, y0, y1 = ox + 1268, ox + 1432, 6, oy + 470; P = np.float32([(x0, y0), (x1, y0), (x1, y1), ((x0 + x1) / 2, y1 - 84), (x0, y1)]); m = np.zeros((h, w), np.float32); cv2.fillPoly(m, [np.int32(P)], 1.0, cv2.LINE_AA); s = blur(np.roll(m, (16, 14), (0, 1)), 14) * 0.6 * out[..., 3]; out[..., :3] *= (1 - s)[..., None]
        t = np.clip((np.arange(w) - x0) / (x1 - x0), 0, 1); v = 0.86 + 0.30 * np.sin(t * math.pi) ** 2 - 0.10 * t; r = np.clip(np.broadcast_to(hexc(look['ribbon']), out[..., :3].shape) * v[None, :, None], 0, 1); out[..., :3] = out[..., :3] * (1 - m[..., None]) + r * m[..., None]; out[..., 3] = np.maximum(out[..., 3], m)
        q = np.zeros((h, w), np.float32); cv2.fillPoly(q, [np.int32((heart() - [0, HEART]) * 62 + [(x0 + x1) / 2, y1 - 100])], 1.0, cv2.LINE_AA); out[..., :3] = out[..., :3] * (1 - q[..., None]) + (hexc(look['heart']) * (0.86 * v[None, :, None])) * q[..., None]
    size = (round((1 + 2 * SIDE) * WIDE), round((H_ / W + HEAD + FOOT) * WIDE)); return cv2.resize(out, size, interpolation=cv2.INTER_AREA)[..., [2, 1, 0, 3]]
