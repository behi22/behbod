"""Light for faces too narrow for the light map: an island thinner than a texel can lie between all the texels' middles, the bake
then leaves it black, and a cord or a seam shows a black hairline. Such an island takes the light its neighbours have at the
corners they share. Only numpy here, so it can be tried without Blender (test/unit/lounge.test.mjs)."""
import numpy as np


def _roots(n, a, b):
    # Which of n things hang together, given pairs that do: each gets its group's smallest number.
    root = np.arange(n)
    while True:
        low = np.minimum(root[a], root[b])
        was = root.copy()
        np.minimum.at(root, root[a], low)
        np.minimum.at(root, root[b], low)
        root = root[root]
        if np.array_equal(root, was):
            return root


def _middles(q, grow=0.0):
    # The texels whose middle lies in each triangle (corners in texels), or no more than `grow` from its edges: (triangle, x, y).
    lo, hi = np.ceil(q.min(1) - 0.5 - grow).astype(int), np.floor(q.max(1) - 0.5 + grow).astype(int)
    size = np.maximum(hi - lo + 1, 0)
    count = size.prod(1)
    t = np.repeat(np.arange(len(q)), count)
    k = np.arange(count.sum()) - np.repeat(np.cumsum(count) - count, count)
    x, y = lo[t, 0] + k % size[t, 0], lo[t, 1] + k // size[t, 0]
    p = np.stack([x + 0.5, y + 0.5], 1)
    if grow:
        far = np.full(len(t), np.inf)
        for i, j in ((0, 1), (1, 2), (2, 0)):
            a, b = q[t, i], q[t, j] - q[t, i]
            u = np.clip(((p - a) * b).sum(1) / np.maximum((b * b).sum(1), 1e-12), 0, 1)
            far = np.minimum(far, np.linalg.norm(p - a - b * u[:, None], axis=1))
        on = far <= grow
        return t[on], x[on], y[on]
    side = np.stack([(q[t, j, 0] - q[t, i, 0]) * (p[:, 1] - q[t, i, 1]) - (q[t, j, 1] - q[t, i, 1]) * (p[:, 0] - q[t, i, 0]) for i, j in ((0, 1), (1, 2), (2, 0))], 1)
    on = (side >= -1e-6).all(1) | (side <= 1e-6).all(1)
    return t[on], x[on], y[on]


def _taken(q, px, py, w, h):
    # Which of the texels (px, py) lie in one of the triangles or right beside it, so that they are that triangle's own.
    cell = np.zeros((h // 8 + 2, w // 8 + 2), int)
    cell[py // 8 + 1, px // 8 + 1] = 1
    cell = cell.cumsum(0).cumsum(1)
    lo, hi = (np.clip((f(1) + o) // 8, 0, (w // 8, h // 8)).astype(int) for f, o in ((q.min, -1), (q.max, 1)))
    some = cell[hi[:, 1] + 1, hi[:, 0] + 1] - cell[lo[:, 1], hi[:, 0] + 1] - cell[hi[:, 1] + 1, lo[:, 0]] + cell[lo[:, 1], lo[:, 0]]
    q, own = q[some > 0], np.zeros((h, w), bool)
    # A few million texels at a time.
    size = np.cumsum((q.max(1) - q.min(1) + 4).prod(1)) // 4e6
    for part in np.split(q, np.flatnonzero(np.diff(size)) + 1):
        for grow in (0.0, 1.0):
            _, x, y = _middles(part, grow)
            on = (x >= 0) & (x < w) & (y >= 0) & (y < h)
            own[y[on], x[on]] = True
    return own[py, px]


def mend(x, filled, corner, uv, mat):
    """Fills the islands no texel's middle lies in, in place, and returns how many there were. x: the map's colours (h, w, 3),
    filled: which texels hold light, then per triangle its corners' numbers, their places in the map (0 to 1) and its material."""
    h, w = filled.shape
    q, n = uv * (w, h), len(corner)
    # Triangles that share an edge in the map are one island: the same two corners at the same two places.
    ends = np.concatenate([np.concatenate([corner[:, [i]], np.round(q[:, i] * 64)], 1).astype(np.int64) for i in range(3)])
    _, end = np.unique(ends, axis=0, return_inverse=True)
    end = end.reshape(3, n)
    edge = np.concatenate([np.sort(np.stack([end[i], end[(i + 1) % 3]], 1), axis=1) for i in range(3)])
    _, e = np.unique(edge, axis=0, return_inverse=True)
    e, tri = e.ravel(), np.tile(np.arange(n), 3)
    order = np.argsort(e, kind='stable')
    same = np.flatnonzero(e[order][1:] == e[order][:-1])
    island = _roots(n, tri[order[same]], tri[order[same + 1]])
    # Only a small island can miss every texel.
    d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    size = np.bincount(island, np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]) / 2, n)
    small = np.flatnonzero(size[island] < 400)
    hit = np.ones(n, bool)
    hit[small] = False
    got = np.zeros(n, bool)
    got[island[small[_middles(q[small])[0]]]] = True
    hit[small] = got[island[small]]
    missed = len(np.unique(island[~hit]))
    flat = lambda p: (np.clip(p[..., 1].astype(int), 0, h - 1), np.clip(p[..., 0].astype(int), 0, w - 1))
    for _ in range(6):
        if hit.all():
            break
        # What each corner looks like from the lit triangles round it, of one material before any: read a texel in from the corner.
        mid = q.mean(1, keepdims=True)
        way = mid - q
        inward = q + way * np.minimum(1.0, 1.0 / np.maximum(np.linalg.norm(way, axis=2, keepdims=True), 1e-6))
        t = np.flatnonzero(hit)
        c, light = corner[t].ravel(), x[flat(inward[t])].reshape(-1, 3)
        ok = filled[flat(inward[t])].ravel()
        c, light, m = c[ok], light[ok], np.repeat(mat[t], 3)[ok]
        todo = np.flatnonzero(~hit)
        value, known = np.zeros((len(todo), 3, 3), np.float32), np.zeros((len(todo), 3), bool)
        for key, want in ((c * (mat.max() + 1) + m, corner[todo] * (mat.max() + 1) + mat[todo][:, None]), (c, corner[todo])):
            ids, at = np.unique(key, return_inverse=True)
            if not len(ids):
                break
            mean = np.stack([np.bincount(at.ravel(), light[:, k]) for k in range(3)], 1) / np.bincount(at.ravel())[:, None]
            pos = np.minimum(np.searchsorted(ids, want), len(ids) - 1)
            have = (ids[pos] == want) & ~known
            value[have], known = mean[pos[have]], known | have
        some = known.any(1)
        if not some.any():
            break
        todo, value, known = todo[some], value[some], known[some]
        fill = (value * known[..., None]).sum(1) / known.sum(1)[:, None]
        value = np.where(known[..., None], value, fill[:, None])
        # Every texel the page mixes this face's light from, the nearest corner's light in each; then round it, where nothing is.
        for grow in (1.42, 3.0):
            k, px, py = _middles(q[todo], grow)
            on = (px >= 0) & (px < w) & (py >= 0) & (py < h)
            k, px, py = k[on], px[on], py[on]
            free = ~filled[py, px] if grow > 2 else ~_taken(q[hit], px, py, w, h)
            k, px, py = k[free], px[free], py[free]
            d = np.linalg.norm(q[todo][k] - np.stack([px + 0.5, py + 0.5], 1)[:, None], axis=2)
            share = 1 / np.maximum(d, 0.1) ** 2
            x[py, px] = (value[k] * (share / share.sum(1)[:, None])[..., None]).sum(1)
            filled[py, px] = True
        hit[todo] = True
    return missed
