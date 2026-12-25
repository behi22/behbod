"""Looks the wall pieces over from every side of the room for the two faults that show as dark shapes, faces lying on each
other and faces seen from behind, and measures the sun's room from its neighbours: python blender/persia/check.py [name ...]"""
import os, sys
import numpy as np
from numba import njit


@njit(cache=True)
def two(X, F, W, H):
    # The nearest two faces at every dot, seen straight on.
    z = np.full((H, W, 2), 1e9, np.float32); f = np.full((H, W, 2), -1, np.int32)
    for i in range(len(F)):
        a, c, d = F[i]
        x0, y0, w0 = X[a]; x1, y1, w1 = X[c]; x2, y2, w2 = X[d]
        ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(ar) < 1e-9:
            continue
        xa = max(int(np.floor(min(x0, x1, x2) - .5)), 0); xb = min(int(np.ceil(max(x0, x1, x2) + .5)), W - 1)
        ya = max(int(np.floor(min(y0, y1, y2) - .5)), 0); yb = min(int(np.ceil(max(y0, y1, y2) + .5)), H - 1)
        for y in range(ya, yb + 1):
            for x in range(xa, xb + 1):
                px, py = x + .5, y + .5
                l1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar
                l2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar
                l0 = 1 - l1 - l2
                if l0 < 0 or l1 < 0 or l2 < 0:
                    continue
                q = l0 * w0 + l1 * w1 + l2 * w2
                if q < z[y, x, 0]:
                    z[y, x, 1] = z[y, x, 0]; f[y, x, 1] = f[y, x, 0]; z[y, x, 0] = q; f[y, x, 0] = i
                elif q < z[y, x, 1]:
                    z[y, x, 1] = q; f[y, x, 1] = i
    return z, f


def looks(A, names, ways=40, dot=0.0012, wall=True):
    V, F, who = A['V'], A['F'], A['who']
    # The wall itself (or for the spots the beam over them), so nothing is looked at through it.
    lo, hi = V.min(0) - 1, V.max(0) + 1
    if wall:
        flat = np.array([[lo[0], lo[1], 0], [hi[0], lo[1], 0], [hi[0], hi[1], 0], [lo[0], hi[1], 0]])
    else:
        flat = np.array([[lo[0], 6.18, lo[2]], [lo[0], 6.18, hi[2]], [hi[0], 6.18, hi[2]], [hi[0], 6.18, lo[2]]])
    F2 = np.vstack([F, np.array([[0, 1, 2], [0, 2, 3]]) + len(V)]); V2 = np.vstack([V, flat])
    n = np.cross(V2[F2[:, 1]] - V2[F2[:, 0]], V2[F2[:, 2]] - V2[F2[:, 0]]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-15)
    who = np.concatenate([who, [-1, -1]])
    k = np.arange(ways) + .5; ph = np.arccos(1 - 0.94 * k / ways); th = np.pi * (1 + 5 ** .5) * k
    lie, back, seen = {}, {}, 0
    ways_ = np.stack([np.sin(ph) * np.cos(th), np.sin(ph) * np.sin(th), np.cos(ph)], 1)
    for d in ways_ if wall else np.stack([ways_[:, 0], -ways_[:, 2], ways_[:, 1]], 1):
        r = np.cross([0, 1., 0], d); r /= np.linalg.norm(r); u = np.cross(d, r)
        P = np.stack([V2 @ r, V2 @ u, -(V2 @ d)], 1); a = P[:len(V)].min(0)
        size = P[:len(V)].max(0) - a
        W, H = int(size[0] / dot) + 2, int(size[1] / dot) + 2
        z, f = two(np.column_stack([(P[:, 0] - a[0]) / dot, (P[:, 1] - a[1]) / dot, P[:, 2]]), F2, W, H)
        m = f[..., 0] >= 0
        i, j, gap = f[..., 0][m], f[..., 1][m], (z[..., 1] - z[..., 0])[m]
        face = (n[i] @ d)
        area = dot * dot
        b = (face < -0.05) & (who[i] >= 0)
        for q, c in zip(*np.unique(who[i[b]], return_counts=True)):
            back[q] = back.get(q, 0) + c * area / ways
        # Two parts in one place, both turned to the eye the same way.
        s = (j >= 0) & (gap < 1.5e-4) & (face > 0.2)
        s[s] &= ((n[i[s]] * n[j[s]]).sum(1) > 0.9995) & (who[i[s]] != who[j[s]])
        for q, c in zip(*np.unique(np.stack([who[i[s]], who[j[s]]], 1), axis=0, return_counts=True)) if s.any() else ():
            lie[tuple(sorted(q))] = lie.get(tuple(sorted(q)), 0) + c * area / ways
        seen += m.sum() * area / ways
    label = lambda q: ('the wall' if wall else 'the beam') if q < 0 else names[q]
    return ({(label(a), label(b)): v for (a, b), v in lie.items() if v > 2e-6}, {label(q): v for q, v in back.items() if v > 4e-6}, seen)


def room(V):
    """How near the sun comes to what hangs round it, in metres."""
    V, out = V[V[:, 2] < 0.2], {}                              # the spots on the beam aside
    for i in range(5):
        u, v = 7.956 - .768 * i, 1.8 + .6 * i
        out[f'project frame {i + 1}'] = np.hypot(np.clip(np.abs(V[:, 0] - u) - 0.33, 0, None), np.clip(np.abs(V[:, 1] - v) - 0.255, 0, None)).min()
    out['kilim'] = np.hypot(np.clip(V[:, 0] - 3.33, 0, None), np.clip(np.maximum(4.01 - V[:, 1], V[:, 1] - 5.55), 0, None)).min()
    out['beam'] = (6.18 - V[:, 1]).min()
    out['chimney'] = (9.2 - V[:, 0]).min()
    out['its front, off the wall'] = V[:, 2].max()
    return out


if __name__ == '__main__':
    folder = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build/persia')
    for name in sys.argv[1:] or ['sun', 'sun-phone', 'frame', 'frame-phone']:
        A = dict(np.load(f'{folder}/{name}.npz')); names = [str(n) for n in A['names']]
        sets = [('', np.ones(len(A['F']), bool))]
        if name.startswith('sun'):
            # The spots hang two metres off the wall: they are looked at by themselves.
            far = A['V'][A['F']][:, :, 2].min(1) > 0.5
            sets = [('', ~far), (', the spots', far)]
        for what, keep in sets:
            B = {**A, 'F': A['F'][keep], 'who': A['who'][keep]}
            used = np.unique(B['F']); to = np.zeros(len(A['V']), int); to[used] = np.arange(len(used))
            B['V'], B['F'] = A['V'][used], to[B['F']]
            lie, back, seen = looks(B, names, wall=not what)
            print(f'== {name}{what}: {seen:.2f} m2 looked at, {len(B["F"])} triangles')
            print('  on each other (mm2):', sorted(((round(v * 1e6, 1), *k) for k, v in lie.items()), reverse=True)[:12] or 'none', len(lie))
            print('  from behind (mm2):', sorted(((round(v * 1e6, 1), k) for k, v in back.items()), reverse=True)[:12] or 'none', len(back), flush=True)
        if name == 'sun':
            print('  room:', {k: round(float(v), 3) for k, v in room(A['V']).items()}, flush=True)
