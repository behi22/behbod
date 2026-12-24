"""The brushwork under the glaze: one small blossom, painted on the larger tiles of the tail and the border."""
import cv2
import numpy as np
from .kit import SHAPES

GOLD, PALE, INK = (255, 0, 0), (0, 255, 0), (0, 0, 255)


def blossom(px=256, fine=6):
    """Five petals, gold with pale hearts, and a gold dot between each two. The picture is one tile wide."""
    a = np.zeros((px * fine, px * fine, 3), np.uint8)
    dots = lambda p: np.round(np.asarray(p, float) * px * fine * 16).astype(np.int32)

    def fill(p, colour):
        cv2.fillPoly(a, [dots(p)], colour, shift=4)

    def disc(c, r, colour, n=48):
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        fill(np.asarray(c) + r * np.stack([np.cos(t), np.sin(t)], 1), colour)

    def petal(l, w, angle, colour):
        d = np.array([np.cos(angle), np.sin(angle)])
        t = np.linspace(0, 1, 40)
        mid, half = 0.5 + d * (t * l)[:, None], np.array([-d[1], d[0]]) * (SHAPES['round'](t) * w)[:, None]
        fill(np.vstack([mid + half, (mid - half)[::-1]]), colour)

    r, turn, fifth = 0.24, 1.0, 2 * np.pi / 5
    for size, wide, colour in ((1.0, 0.48, GOLD), (0.88, 0.348, PALE)):
        for i in range(5):
            petal(r * size, r * wide, turn + i * fifth, colour)
    disc((0.5, 0.5), r * 0.25, GOLD)
    disc((0.5, 0.5), r * 0.11, INK)
    for i in range(5):
        t = turn + 0.6 + i * fifth
        disc((0.5 + 0.33 * np.cos(t), 0.5 + 0.33 * np.sin(t)), 0.028, GOLD, 24)
    return cv2.resize(a, (px, px), interpolation=cv2.INTER_AREA)
