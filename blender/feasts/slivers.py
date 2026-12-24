"""Faces too narrow to hold a texel of their picture (a dish's lip, a fold's edge): they take their paint and light from the
face beside them, or they come out black."""
import numpy as np


def held(tri, uv, px):
    """Which triangles have a texel of their own UV island among the four a reader mixes at their middle; and which, being
    narrower than a texel, have one close by along their whole length."""
    n = len(uv)
    root = np.arange(n)
    while True:
        low = root[tri].min(axis=1)
        new = root.copy()
        np.minimum.at(new, tri.ravel(), np.repeat(low, 3))
        new = new[new]
        if (new == root).all():
            break
        root = new
    island = root[tri[:, 0]]
    owner = np.full((px, px), -1, np.int64)
    q = uv[tri] * px - 0.5
    lo, hi = np.ceil(q.min(axis=1)).astype(int), np.floor(q.max(axis=1)).astype(int)
    for t in np.where((hi >= lo).all(axis=1))[0]:
        x, y = np.meshgrid(np.arange(lo[t, 0], hi[t, 0] + 1), np.arange(lo[t, 1], hi[t, 1] + 1))
        a, b, c = q[t]
        side = [(e[0] - s[0]) * (y - s[1]) - (e[1] - s[1]) * (x - s[0]) for s, e in ((a, b), (b, c), (c, a))]
        inside = np.all([s >= 0 for s in side], axis=0) | np.all([s <= 0 for s in side], axis=0)
        owner[np.clip(y[inside], 0, px - 1), np.clip(x[inside], 0, px - 1)] = island[t]

    def own(p, reach):
        near = np.floor(p).astype(int)
        return np.any([owner[np.clip(near[:, 1] + j, 0, px - 1), np.clip(near[:, 0] + i, 0, px - 1)] == island for i in reach for j in reach], axis=0)
    middle = q.mean(axis=1)
    edge = np.linalg.norm(q - np.roll(q, -1, axis=1), axis=2)
    (x1, y1), (x2, y2) = (q[:, 1] - q[:, 0]).T, (q[:, 2] - q[:, 0]).T
    narrow = np.abs(x1 * y2 - x2 * y1) < edge.max(axis=1)
    along = [own(middle + (q[:, k] - middle) * s, range(-1, 3)) for k in range(3) for s in (0.3, 0.6, 0.9)]
    return own(middle, (0, 1)), ~narrow | np.all(along, axis=0)


def _closest(p, a, b, c):
    """The point of each triangle nearest to p, as weights of its corners."""
    def along(s, e):
        d = e - s
        return np.clip(((p - s) * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-18), 0, 1)
    ab, ac, ap = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = (ab * ab).sum(-1), (ab * ac).sum(-1), (ac * ac).sum(-1), (ap * ab).sum(-1), (ap * ac).sum(-1)
    den = np.maximum(d00 * d11 - d01 * d01, 1e-24)
    v, w = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
    zero, tries = np.zeros_like(v), [np.stack([1 - v - w, v, w], -1)]
    for i, (s, e) in enumerate(((a, b), (b, c), (c, a))):
        t = along(s, e)
        tries.append(np.stack([(1 - t, t, zero), (zero, 1 - t, t), (t, zero, 1 - t)][i], -1))
    tries = np.stack(tries)
    at = tries[..., :1] * a + tries[..., 1:2] * b + tries[..., 2:] * c
    far = np.where((tries < -1e-6).any(-1), np.inf, ((at - p) ** 2).sum(-1))
    return np.take_along_axis(tries, far.argmin(axis=0)[None, :, None], axis=0)[0], far.min(axis=0)


def _dims(tri, uv, light):
    """Which triangles go nearly black somewhere along themselves, and are lit elsewhere."""
    n = len(light)
    at = [(1 - s) / 3 + s * np.eye(3)[k] for k in range(3) for s in (0, 0.3, 0.6, 0.85)]
    seen = np.stack([light[tuple(np.clip((p * n).astype(int), 0, n - 1) for p in (1 - v, u))] for u, v in ((w @ uv[tri]).T for w in at)])
    return (seen.min(axis=0) < 0.2 * seen.max(axis=0)) & (seen.max(axis=0) > 0.15)


def lend(cols, tri, uv_at, sizes, light):
    """`cols`: per corner arrays (place first), `tri`: flat corner indices, `uv_at`: which of cols is the UV, `sizes`: how wide the
    pictures are, `light`: the baked one, grey, 0 to 1, its first row on top. Returns both with every starved triangle reading
    its neighbour's edge, and how many there were."""
    t, place, uv = tri.reshape(-1, 3).astype(np.int64), cols[0], cols[uv_at]
    middle, along = (np.all(h, axis=0) for h in zip(*(held(t, uv, px) for px in sizes)))
    # A strip that is only short of texels toward its ends keeps its own paint unless it does come out black there.
    poor = ~middle | (~along & _dims(t, uv, light))
    if not poor.any():
        return cols, tri, 0
    spot = np.unique(np.round(place, 5), axis=0, return_inverse=True)[1].reshape(-1)
    normal = np.cross(place[t[:, 1]] - place[t[:, 0]], place[t[:, 2]] - place[t[:, 0]])
    normal /= np.maximum(np.linalg.norm(normal, axis=1), 1e-12)[:, None]
    beside = {}
    for i, s in enumerate(spot[t]):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            beside.setdefault((min(s[a], s[b]), max(s[a], s[b])), []).append(i)
    around = lambda i: {j for a, b in ((0, 1), (1, 2), (2, 0)) for s in [spot[t[i]]] for j in beside[min(s[a], s[b]), max(s[a], s[b])]}
    seen, fresh = set(), {}
    for start in np.where(poor)[0]:
        if start in seen:
            continue
        group, lenders, todo = [], set(), [start]
        seen.add(start)
        while todo:
            i = todo.pop()
            group.append(i)
            for j in around(i):
                if not poor[j]:
                    lenders.add(j)
                elif j not in seen:
                    seen.add(j)
                    todo.append(j)
        if not lenders:
            continue
        lenders = np.array(sorted(lenders))
        a, b, c = (place[t[lenders, k]].astype(float) for k in range(3))
        for i in group:
            # The one that faces most as it does, then the nearest: both halves of a lip's strip take the same side.
            _, far = _closest(place[t[i]].astype(float).mean(axis=0), a, b, c)
            best = (np.sqrt(far) + 0.004 * (1 - normal[lenders] @ normal[i])).argmin()
            w = [_closest(place[k].astype(float), a[best:best + 1], b[best:best + 1], c[best:best + 1])[0][0] for k in t[i]]
            fresh[i] = np.array(w) @ uv[t[lenders[best]]]
    which = np.array(sorted(fresh), np.int64)
    more = [c[t[which]].reshape(-1, c.shape[1]) for c in cols]
    more[uv_at] = np.concatenate([fresh[i] for i in which]).astype(uv.dtype) if len(which) else more[uv_at]
    t[which] = np.arange(3 * len(which)).reshape(-1, 3) + len(place)
    return [np.concatenate([c, m]) for c, m in zip(cols, more)], t.reshape(-1).astype(tri.dtype), int(poor.sum())
