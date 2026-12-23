# Jessi's tennis ball: draws its two pictures (colours, and which way the felt's hairs lean the light) into
# web/assets/pets/, for tennisball.js. Plain Python with numpy and Pillow, no Blender:  python blender/build_ball.py
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'pets'))
import sdf
from fur import strands, smooth

WIDE, HIGH, R = 1024, 512, 32.0  # the ball's radius in mm, and so are all lengths below
LOBE, SEAM = 0.25, 1.5  # how far the seam swings (its two halves come within half a ball's width), half its width


def surface():
    # The point under each pixel of the pictures, on three.js's sphere: u once round the upright axis, v from the bottom.
    u, v = np.meshgrid((np.arange(WIDE) + 0.5) / WIDE, 1 - (np.arange(HIGH) + 0.5) / HIGH)
    a, b = u * 2 * np.pi, (1 - v) * np.pi
    return np.stack([-np.cos(a) * np.sin(b), np.cos(b), np.sin(a) * np.sin(b)], -1).reshape(-1, 3)


def from_seam(N):
    # How far each point is from the seam: one closed line that cuts the ball into two equal, interlocking pieces.
    t = np.linspace(0, 2 * np.pi, 3000, endpoint=False)
    line = np.stack([(1 - LOBE) * np.cos(t) + LOBE * np.cos(3 * t), 2 * np.sqrt(LOBE * (1 - LOBE)) * np.sin(2 * t),
                     (1 - LOBE) * np.sin(t) - LOBE * np.sin(3 * t)], 1).astype(np.float32)
    near = np.concatenate([(part @ line.T).max(1) for part in np.array_split(N.astype(np.float32), 64)])
    return R * np.arccos(np.clip(near, -1, 1))


def draw():
    N = surface()
    P, far = N * R, from_seam(N)
    felt = smooth(SEAM - 0.25, SEAM + 0.35, far)
    # Matted hairs: three layers, each lying its own way; worn thin in places, and lying down where the felt meets the seam.
    lay = [np.stack([sdf.value_noise(P, 0.11, 10 * k + i) for i in range(3)], 1) - 0.5 for k in range(3)]
    hairs = [strands(P + 40 * k, N, f, w, l) for k, (f, w, l) in enumerate(zip(lay, (0.34, 0.4, 0.5), (3.4, 2.6, 4.2)))]
    nap = 0.5 * hairs[0] + 0.45 * hairs[1] + 0.35 * hairs[2]
    tufts, worn, dirt = [sdf.fbm(P, s, o, seed) for s, o, seed in ((0.45, 3, 5), (0.055, 3, 21), (0.075, 4, 33))]
    worn, dirt = smooth(0.48, 0.85, worn), smooth(0.5, 0.85, dirt)
    edge = smooth(SEAM + 2.2, SEAM, far)
    # Heights in mm: the seam is smooth rubber lying a little lower, the felt rounds down to it.
    fine = nap * (1 - 0.45 * worn)
    high = felt * (0.55 + 0.05 * fine + 0.35 * (tufts - 0.5)) - 0.35 * felt * edge ** 2 + (1 - felt) * 0.05 * (sdf.fbm(P, 0.8, 2, 8) - 0.5)

    def mix(a, b, k):
        return a + (np.asarray(b, float) - a) * k[:, None]
    col = np.tile((201.0, 211.0, 68.0), (len(P), 1))
    col = mix(col, (221, 226, 128), smooth(0.2, 2.2, fine) * 0.75)  # the hairs' lit tips
    col = mix(col, (158, 172, 50), smooth(-0.2, -2.4, fine) * 0.55)  # and the depth between them
    col = mix(col, (196, 200, 118), worn * 0.45)
    col = mix(col, (166, 154, 104), dirt * (0.4 - 0.15 * smooth(-1, 1, fine)) + 0.14 * edge)
    rubber = mix(np.tile((222.0, 220.0, 206.0), (len(P), 1)), (160, 154, 132), 0.2 + 0.5 * dirt)
    rubber *= (1 - 0.22 * smooth(SEAM * 0.55, SEAM, far))[:, None]
    col = rubber + (col - rubber) * felt[:, None]
    col *= (1 - 0.2 * smooth(0.9, 0.0, np.abs(far - SEAM)))[:, None]  # the shade in the groove's edge

    # Which way the surface leans, across and up the picture, as a normal map.
    h = high.reshape(HIGH, WIDE)
    round_ = np.maximum(np.hypot(N[:, 0], N[:, 2]), 1e-3).reshape(HIGH, WIDE)
    across = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * 2 * np.pi * R / WIDE * round_)
    up = -np.gradient(h, np.pi * R / HIGH, axis=0)
    n = np.stack([-across, -up, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return col.reshape(HIGH, WIDE, 3), n


def save(pixels, name, quality):
    path = os.path.join(HERE, '..', 'web', 'assets', 'pets', name)
    Image.fromarray(np.clip(np.round(pixels), 0, 255).astype(np.uint8)).save(path, quality=quality, method=6)
    print(name, os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    colours, normals = draw()
    save(colours, 'ball.webp', 82)
    save(normals * 127.5 + 127.5, 'ball_nrm.webp', 85)
