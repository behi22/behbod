# Fur on a sculpted skin: a flow field (which way the coat lies), locks pressed into the surface along it, strands
# drawn along it in the coat's pictures, and the helpers the pets share.
import numpy as np
import sdf


def lin(h):
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def seg_dist(P, a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    q = a + t[:, None] * ab
    return np.linalg.norm(P - q, axis=1), t, ab / np.linalg.norm(ab)


def poly_dist(P, pts):
    best = np.full(len(P), 1e9)
    tang = np.zeros((len(P), 3))
    along = np.zeros(len(P))
    L = 0.0
    lens = [np.linalg.norm(np.subtract(pts[i + 1], pts[i])) for i in range(len(pts) - 1)]
    tot = sum(lens)
    for i in range(len(pts) - 1):
        d, t, u = seg_dist(P, pts[i], pts[i + 1])
        m = d < best
        best[m] = d[m]
        tang[m] = u
        along[m] = (L + t[m] * lens[i]) / tot
        L += lens[i]
    return best, tang, along


def tangent(f, N):
    f = f - (f * N).sum(1, keepdims=True) * N
    return f / np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-9)


def blend_flow(N, parts, base):
    # parts: list of (weight array, flow array); the base flow fills in where no part claims the surface.
    acc = base.copy()
    for w, f in parts:
        acc = acc * (1 - w[:, None]) + f * w[:, None]
    return tangent(acc, N)


def locks(V, N, flow, size, stretch, amp, mask, seed=1, h=0.0015, tip=0.0, soft=0.45):
    # Elongated cells along the flow (anisotropic Worley): high in each lock, a groove where two meet.
    rng = np.random.default_rng(seed)
    area = len(V) * h * h * 1.1
    M = int(area / (size * size * 0.8))
    C = V[rng.choice(len(V), size=min(M, len(V)), replace=False)]
    F1 = np.full(len(V), 1e9, dtype=np.float32)
    F2 = np.full(len(V), 1e9, dtype=np.float32)
    A1 = np.zeros(len(V), dtype=np.float32)
    # Bucket centres on a grid so each vertex only looks at its neighbours.
    cell = size * max(stretch, 1) * 1.6
    keys = np.floor(C / cell).astype(np.int64)
    from collections import defaultdict
    buckets = defaultdict(list)
    for i, k in enumerate(map(tuple, keys)):
        buckets[k].append(i)
    vk = np.floor(V / cell).astype(np.int64)
    order = np.lexsort((vk[:, 2], vk[:, 1], vk[:, 0]))
    vk_s = vk[order]
    change = np.nonzero(np.any(np.diff(vk_s, axis=0) != 0, axis=1))[0] + 1
    starts = np.concatenate([[0], change])
    ends = np.concatenate([change, [len(V)]])
    s2 = 1.0 / (stretch * stretch)
    for a, b in zip(starts, ends):
        idx = order[a:b]
        k = vk_s[a]
        cand = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    cand += buckets.get((k[0] + dx, k[1] + dy, k[2] + dz), [])
        if len(cand) < 2:
            continue
        cc = C[cand].astype(np.float32)
        P = V[idx].astype(np.float32)
        f = flow[idx].astype(np.float32)
        D = P[:, None, :] - cc[None, :, :]
        al = (D * f[:, None, :]).sum(2)
        d2 = (D * D).sum(2) - al * al * (1 - s2)
        part = np.partition(d2, 1, axis=1)[:, :2]
        F1[idx] = np.sqrt(np.maximum(part[:, 0], 0))
        F2[idx] = np.sqrt(np.maximum(part[:, 1], 0))
        j = np.argmin(d2, axis=1)
        A1[idx] = al[np.arange(len(idx)), j]
    g = (F2 - F1) / size
    prof = smooth(0.0, soft, g) - 0.55
    # Locks are a little fuller at the root than at the tip, which points down the flow.
    if tip:
        prof = prof - tip * np.clip(A1 / (size * stretch), -1, 1)
    return V + N * (amp * prof * mask)[:, None], g


def pads(V, N, soles):
    # How much each point under the paws is bare pad: a heel pad and four toe pads in front of it. `soles`: each left
    # sole's middle and half sizes (x, y, half across, half along); the right ones mirror them.
    b = np.zeros(len(V))
    for cx, cy, hx, hy in soles:
        u, v = (np.abs(V[:, 0]) - cx) / hx, (V[:, 1] - cy) / hy
        for px, py, rx, ry in ((0, 0.22, 0.46, 0.33), (-0.62, -0.2, 0.19, 0.24), (0.62, -0.2, 0.19, 0.24), (-0.22, -0.56, 0.19, 0.24), (0.22, -0.56, 0.19, 0.24)):
            b = np.maximum(b, smooth(1.12, 0.85, np.hypot((u - px) / rx, (v - py) / ry)))
    return b * smooth(-0.2, -0.5, N[:, 2]) * (V[:, 2] < 0.012)


def strands(P, N, flow, width, length, seed=1, wander=0.5):
    # Hairs lying along the flow: noise finer than a hair's width, smeared along its length, so it reads as strokes.
    # They wander off the flow a little, together, as a real coat does. About 0 on average, spread about 1.
    w = np.stack([sdf.value_noise(P, 1 / (7 * width), seed + i) for i in range(3)], 1) - 0.5
    F = tangent(flow + w * wander * 2, N)
    n = max(5, int(round(length / width)) + 1)
    acc = np.zeros(len(P))
    for t in np.linspace(-0.5, 0.5, n):
        acc += sdf.value_noise(P + F * (t * length), 1 / width, seed + 7)
    acc -= acc.mean()
    return acc / acc.std()
