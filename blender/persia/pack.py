"""Turns the light from blender/build_persia.py into what the page reads: python blender/persia/pack.py, then
blender/pack_persia.js. Each corner's light is calmed and written down with its paint; the wall behind each piece becomes a
picture of its shade and of the light its own lamps throw there, until the house's own bake holds both (persia.held)."""
import json, os, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import cv2
import numpy as np
from PIL import Image
from scipy import sparse
from scipy.spatial import cKDTree
from persia import HALO_POWER, LAMP_POWER, PAINTING, SPOT_POWER, held
from persia.frame import GLASS, PAPER, h0, w0
from persia.inlay import blossom
from persia.kit import KIND, smooth

OUT, WATTS = f'{HERE}/build/persia', {'spots': SPOT_POWER, 'halo': HALO_POWER, 'lamp': LAMP_POWER}
EYE = np.array([.2126, .7152, .0722])
u8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
srgb = lambda x: np.where(x <= .0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)
# Light of any strength into a byte, as the page undoes it.
squeezed = lambda x: srgb(np.clip(x, 0, None) / (1 + np.clip(x, 0, None)))


def edges(A, close):
    F, N = A['F'], A['N']
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    e = np.vstack([e, e[:, ::-1]])
    return e[(N[e[:, 0]] * N[e[:, 1]]).sum(1) > close]


def calm(L, A):
    """Stray specks out, then a little evened along each part's own surface (never across to another part)."""
    n, e, lum = len(L), edges(A, 0.75), L @ EYE
    for _ in range(2):
        w = np.exp(-((np.log(lum[e[:, 0]] + .02) - np.log(lum[e[:, 1]] + .02)) / 0.45) ** 2)
        M = sparse.csr_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n))
        s = np.asarray(M.sum(1)).ravel(); k = np.minimum(s, 1)
        L = (L * 1.2 + M @ L * (k / np.maximum(s, 1e-9))[:, None]) / (1.2 + k)[:, None]
        lum = L @ EYE
    return L


def opened(L, A, keep=0.62):
    """A corner that lies under the next leaf is pitch dark, and between two corners that dark runs out into the part in
    sight as a smear. Such a corner takes the light of the nearest open ones on its own surface, a little dimmed, so what
    is left is a soft shade where one piece meets another."""
    n, N, part, lum, e = len(L), A['N'], A['part'], L @ EYE, edges(A, 0.5)
    front = N[:, 2] > 0.15
    # What an open corner of this part gets: the brightest quarter of those that face the room.
    ref, order = np.zeros(part.max() + 1), np.argsort(part, kind='stable')
    whole = np.percentile(lum[front], 75)
    for idx in np.split(order, np.flatnonzero(np.diff(part[order]) > 0) + 1):
        f = idx[front[idx]]
        ref[part[idx[0]]] = max(np.percentile(lum[f], 80), whole * .45) if len(f) > 3 else whole * .6
    hid = lum < ref[part] * 0.42
    M = sparse.csr_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)); M.data[:] = 1
    X, w = np.where(hid[:, None], 0, L), (~hid).astype(float)
    # Spread outwards ring by ring, then settle.
    for _ in range(24):
        s = M @ w; g = (w == 0) & (s > 0)
        if not g.any():
            break
        X[g] = (M @ X)[g] / s[g, None]; w[g] = 1
    left = w == 0
    X[left] = (ref[part] * .6)[left, None] * np.array([1.03, 1.0, .93])
    s = np.asarray(M.sum(1)).ravel(); j = hid & (s > 0)
    for _ in range(30):
        X[j] = 0.5 * X[j] + 0.5 * (M @ X)[j] / s[j, None]
    return np.where(hid[:, None], np.maximum(L, X * keep), L)


def ease(x, start, room):
    """Straight up to `start`, then bending so it never passes start + room: a lamp close by burns nothing white."""
    return np.where(x < start, x, start + room * (1 - np.exp(-(np.maximum(x, start) - start) / room)))


def lit(name):
    """The light kept for a piece, each lamp's at its present watts."""
    z = dict(np.load(f'{OUT}/{name}.part.npz'))
    now = lambda k: WATTS.get(k.split('_')[0], 1.0) / float(z[f'w_{k}'])
    return {k: v * now(k) if f'w_{k}' in z and k != 'room' else v for k, v in z.items() if k[:2] not in ('n_', 'w_') and k != 'stamp'}


def wall(side, B, bare):
    """Red: how much of the room's light is left behind the piece. Green: the strip's light. Blue: the spots' or the lamp's."""
    blur = lambda a, s: cv2.GaussianBlur((a @ EYE).astype(np.float32), (0, 0), s, borderType=cv2.BORDER_REPLICATE)
    had, h, w = blur(bare, 1.6), *bare.shape[:2]
    shade = np.where(had < 0.02, 1, np.clip(blur(B['wall'], 1.6) / np.maximum(had, 1e-3), 0, 1))
    # Nothing at the picture's own edge, so no line shows where it ends.
    far = lambda n: np.minimum(np.arange(n), np.arange(n)[::-1])
    fade = smooth(0, 26, np.minimum.outer(far(h), far(w)))
    own = [np.sqrt(np.clip(ease(blur(B[k], 1.4) * 0.40 * 1.3, *soft), 0, 1)) * fade if k in B else np.zeros((h, w))
           for k, soft in (('halo_wall', (.45, .35)), ('spots_wall' if side == 'sun' else 'lamp_wall', (.18, .22)))]
    print('  on the wall: shade down to', round(float(shade.min()), 2), 'own light up to', [round(float(a.max()) ** 2, 2) for a in own])
    Image.fromarray(np.dstack([u8(1 - (1 - np.clip(shade + 0.012, 0, 1)) * fade), *map(u8, own)])[::-1]).save(f'{OUT}/{side}-wall.png')


def lit_corners(side):
    """The full piece's corners with their finished light: the room's (with the spots' over the sun), and the lamp's."""
    A, B = dict(np.load(f'{OUT}/{side}.npz')), lit(side)
    L, lamp = calm(opened(B['light'], A), A), np.zeros(len(A['V']))
    if side == 'sun':
        top = (A['V'][:, 2] < 0.5) & (A['N'][:, 2] > .97)
        S = calm(B['spots'], A)
        room, more = np.median((L @ EYE)[top]), np.median((S @ EYE)[top])
        print(side, 'room light on it', round(float(room), 3), 'the spots add', round(float(more / room), 3), 'of it (0.35 is right)')
        L = L + S
    else:
        l = calm(B['lamp'], A) @ EYE / (np.array([1.18, .86, .54]) @ EYE)
        print(side, 'lamp on the painting, middle', round(float(np.median(l[A['D'][:, 2] == KIND['picture']])), 3), '(0.62 is right)')
        lamp = ease(l, .70, .55)
    return A['V'], A['N'], L, lamp


def pack(name, light):
    side, A = name.split('-')[0], dict(np.load(f'{OUT}/{name}.npz'))
    V, N, C, D, kind = A['V'], A['N'], A['C'], A['D'], A['D'][:, 2]
    v, n, L, lamp = light
    if name != side:
        # The lighter piece and the far one are the same shape with fewer corners: each takes the light of the nearest that look its way on
        # the same part of the full one. A paper lit from the gilded lip above it shows an edge where nothing stands.
        full = np.load(f'{OUT}/{side}.npz')
        own = {str(k): j for j, k in enumerate(full['names'])}
        apart = np.array([own[str(k)] for k in A['names']])[A['part']]
        near = lambda at, look, part: np.column_stack([at, look * 0.01, part * 10.0])
        far, i = cKDTree(near(v, n, full['part'])).query(near(V, N, apart), k=3)
        w = 1 / (far + 2e-4); w /= w.sum(1, keepdims=True)
        L, lamp = (L[i] * w[..., None]).sum(1), (lamp[i] * w).sum(1)
        print(name, 'is lit from corners', round(float(np.percentile(far[:, 0], 99)) * 1000, 1), 'mm away at most (99 in 100)')
    if side == 'frame':
        page = lambda a: np.stack([-a[:, 0], a[:, 1], -a[:, 2]], 1)
        pos = page(V) + [PAINTING[0], PAINTING[2], -PAINTING[1]]
    else:
        page = lambda a: np.stack([a[:, 2], a[:, 1], -a[:, 0]], 1)
        pos = page(V)
    on = D[:, :2]
    lo = on.min(0); size = np.maximum(on.max(0) - lo, 1e-6)
    arrays = {
        'position': pos.astype(np.float32), 'normal': page(N).astype(np.float32),
        'paint': u8(np.column_stack([np.sqrt(np.clip(C, 0, 1)), A['S'][:, 0]])), 'lit': np.column_stack([u8(squeezed(L)), u8(squeezed(lamp))]),
        'made': np.column_stack([u8(A['S'][:, 1]), (kind * 10).astype(np.uint8), u8(D[:, 3] % 1)]),
        'on': np.round((on - lo) / size * 65535).astype(np.uint16),
    }
    if side == 'sun':
        # The blossom's places run a little outside its picture on a long tile, so they travel as thirds.
        arrays['bloom'] = np.round(np.clip((A['I'] + 1) / 3, 0, 1) * 65535).astype(np.uint16)
        spots = V[A['F'][:, 0], 2] > 0.5
        groups = {'sun': A['F'][~spots], **({'sun_spots': A['F'][spots]} if spots.any() else {})}
    else:
        groups = {'frame': A['F']}
    blob, about = bytearray(), {'arrays': {}, 'index': {}, 'extras': {'on': [round(float(x), 6) for x in (*lo, *size)], **({'glass': [w0 + 2 * PAPER, h0 + 2 * PAPER, GLASS]} if side == 'frame' else {})}}

    def keep(a):
        a = np.ascontiguousarray(a)
        at = len(blob)
        blob.extend(a.tobytes())
        blob.extend(b'\0' * (-len(blob) % 4))
        return {'at': at, 'n': int(a.size), 'type': a.dtype.name, 'width': 1 if a.ndim == 1 else a.shape[1]}
    for k, a in arrays.items():
        about['arrays'][k] = keep(a)
    for k, f in groups.items():
        about['index'][k] = keep(f.astype(np.uint32).ravel())
    open(f'{OUT}/{name}.bin', 'wb').write(blob)
    json.dump(about, open(f'{OUT}/{name}.json', 'w'))


if __name__ == '__main__':
    for side in sys.argv[1:] or ['sun', 'frame']:
        light = lit_corners(side)
        for name in (side, f'{side}-phone', f'{side}-far'):
            pack(name, light)
        bare, picture = lit(f'bare_{side}'), f'{OUT}/{side}-wall.png'
        if not held(os.path.dirname(HERE)):
            wall(side, lit(side), bare['bare'])
        elif os.path.exists(picture):
            os.remove(picture)
        Image.fromarray(u8(squeezed(bare['room'][::-1]))).save(f'{OUT}/{side}-room.png')
    Image.fromarray(blossom()).save(f'{OUT}/blossom.png')
