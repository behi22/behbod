"""The light a bake gives, made ready for the page: the renderer's own cleaner, fed so that thin islands come out smooth
too, and light that runs on over the layout's cuts, the same on both sides of each."""
import os
import bpy
import numpy as np
from mathutils import kdtree
from lib.bake import edge_aware, spread

srgb = lambda x: np.clip(np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.clip(x, 0, None), 1 / 2.4) - 0.055), 0, 1)
squeezed = lambda x: srgb(x / (1 + x))


def bedded(rgb, filled):
    # The same noise goes on round every island: beside a smooth or streaky ground the cleaner takes an island's own noise for
    # a pattern and keeps it.
    h, w = filled.shape
    rnd = np.random.default_rng(3)
    out, left = rgb.copy(), np.stack(np.nonzero(~filled), 1).astype(np.int32)
    for r in (3, 6, 6, 12, 12, 24, 24, 48, 48):
        for _ in range(4):
            if not len(left):
                return out
            at = left + rnd.integers(-r, r + 1, left.shape, np.int32)
            at[:, 0] %= h
            at[:, 1] %= w
            ok = filled[at[:, 0], at[:, 1]]
            out[left[ok][:, 0], left[ok][:, 1]] = rgb[at[ok][:, 0], at[ok][:, 1]]
            left = left[~ok]
    some = np.stack(np.nonzero(filled), 1)[rnd.integers(0, int(filled.sum()), len(left))]
    out[left[:, 0], left[:, 1]] = rgb[some[:, 0], some[:, 1]]
    return out


def quieted(rgb):
    # The renderer's own cleaner on a baked picture, through a small scene that only passes it on.
    h, w = rgb.shape[:2]
    img = bpy.data.images.new('noisy', w, h, float_buffer=True, alpha=False)
    img.pixels.foreach_set(np.concatenate([rgb.astype(np.float32), np.ones((h, w, 1), np.float32)], axis=2).ravel())
    s = bpy.data.scenes.new('quieted')
    r = s.render
    r.threads_mode, r.threads = 'FIXED', 10
    r.engine, r.resolution_x, r.resolution_y, r.resolution_percentage, r.use_compositing = 'BLENDER_WORKBENCH', w, h, 100, True
    cam = bpy.data.objects.new('quieted', bpy.data.cameras.new('quieted'))
    s.collection.objects.link(cam)
    s.camera = cam
    nt = bpy.data.node_groups.new('quieted', 'CompositorNodeTree')
    nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    a, d, o = nt.nodes.new('CompositorNodeImage'), nt.nodes.new('CompositorNodeDenoise'), nt.nodes.new('NodeGroupOutput')
    a.image = img
    nt.links.new(a.outputs[0], d.inputs[0])
    nt.links.new(d.outputs[0], o.inputs[0])
    s.compositing_node_group = nt
    f = f'{bpy.app.tempdir}quiet.exr'
    r.image_settings.file_format, r.image_settings.color_depth, r.filepath = 'OPEN_EXR', '32', f
    bpy.ops.render.render(write_still=True, scene='quieted')
    got = bpy.data.images.load(f)
    out = np.empty(w * h * 4, np.float32)
    got.pixels.foreach_get(out)
    out = out.reshape(h, w, 4)[:, :, :3]
    for q in (img, got):
        bpy.data.images.remove(q)
    bpy.data.scenes.remove(s)
    bpy.data.node_groups.remove(nt)
    os.remove(f)
    if not np.isfinite(out).all() or abs(out.mean() - rgb.mean()) > 0.15 * rgb.mean() + 1e-3:
        raise RuntimeError(f'the cleaner gave {out.mean():.4f} for {rgb.mean():.4f}')
    return np.clip(out, 0, None)


def islands(filled):
    h, w = filled.shape
    num = np.where(filled, np.arange(1, h * w + 1).reshape(h, w), 0)
    for _ in range(200):
        was = num
        for turn in (0, 1):
            m, f = (num.T, filled.T) if turn else (num, filled)
            first = f & ~np.concatenate([np.zeros((f.shape[0], 1), bool), f[:, :-1]], 1)
            on = np.nonzero(first[f])[0]
            line = np.maximum.reduceat(m[f], on)
            m = np.zeros_like(m)
            m[f] = np.repeat(line, np.diff(np.append(on, int(f.sum()))))
            num = m.T if turn else m
        if (num == was).all():
            break
    return num


def size_of(lab):
    count = np.bincount(lab.ravel())
    count[0] = 0
    return count[lab]


def own_light(clean, raw, filled, steps=40):
    """Each island keeps the light that was measured on it. A narrow one takes on its neighbours' in the cleaner: both pictures
    are smoothed along the islands only, and where they differ by more than the noise can, the cleaned one follows."""
    f = filled.astype(np.float32)[:, :, None]
    both = np.concatenate([raw, clean], 2) * f
    for _ in range(steps):
        acc, cnt = both.copy(), f.copy()
        for ax in (0, 1):
            a, b = [slice(None)] * 3, [slice(None)] * 3
            a[ax], b[ax] = slice(1, None), slice(None, -1)
            a, b = tuple(a), tuple(b)
            acc[a] += both[b]
            acc[b] += both[a]
            cnt[a] += f[b]
            cnt[b] += f[a]
        both = acc / np.maximum(cnt, 1) * f
    lum = np.array([0.2126, 0.7152, 0.0722], np.float32)
    off = np.log((both[:, :, :3] @ lum + 1e-3) / (both[:, :, 3:] @ lum + 1e-3))
    sure = 0.45 / np.sqrt(np.clip(size_of(islands(filled)), 1, 160))
    off = np.sign(off) * np.maximum(np.abs(off) - sure, 0)
    print(f'own light: {float((np.abs(off[filled]) > 0.1).mean()) * 100:.1f} % of the points put right', flush=True)
    return clean * np.exp(np.where(filled, off, 0))[:, :, None]


def cleaned(a, r, whole=False):
    """A baked picture without its noise, spread a little past its islands; `whole`: it has no empty ground."""
    filled = a[:, :, 3] > 0.5
    if not whole and filled.mean() > 0.98:
        raise RuntimeError('every point of the picture counts as covered: its empty ground would darken all edges')
    # The cleaner wants the noise as it came: calmed first, it takes what is left of it for a pattern and keeps it.
    rgb = edge_aware(quieted(bedded(a[:, :, :3], filled)), filled, r=r)
    return rgb if whole else spread(own_light(rgb, a[:, :, :3], filled), filled, n=14)


def cuts(P, N, U, I):
    """Edges that lie between two triangles in space, smooth across, but apart in the layout: uv of both ends on either side,
    and how flat the form runs on there: 1 up to a turn of 14 degrees, 0 from 30, where a step reads as the carving it is."""
    _, pid = np.unique(np.round(P * 1e5).astype(np.int64), axis=0, return_inverse=True)
    pid = pid.ravel()
    e, tri = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), np.tile(np.arange(len(I)), 3)
    G = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]).astype(np.float64)
    G /= np.maximum(np.linalg.norm(G, axis=1), 1e-20)[:, None]
    pe = pid[e]
    e = np.where((pe[:, 0] > pe[:, 1])[:, None], e[:, ::-1], e)
    pe = np.sort(pe, 1)
    kk = pe[:, 0].astype(np.int64) * (int(pid.max()) + 1) + pe[:, 1]
    o = np.argsort(kk, kind='stable')
    s = np.nonzero((kk[o][1:] == kk[o][:-1]))[0]
    x, y = e[o[s]], e[o[s + 1]]
    alike = ((N[x] * N[y]).sum(2) > 0.985 * np.linalg.norm(N[x], axis=2) * np.linalg.norm(N[y], axis=2)).all(1)
    apart = np.abs(U[x] - U[y]).max((1, 2)) > 1e-5
    q = alike & apart & (pe[o[s], 0] != pe[o[s], 1])
    turn = np.degrees(np.arccos(np.clip((G[tri[o[s]]] * G[tri[o[s + 1]]]).sum(1), -1, 1)))
    return U[x[q]], U[y[q]], np.clip((30 - turn) / 16, 0, 1)[q].astype(np.float32)


def feet(uv, w, h):
    """The four points a sample at uv is mixed from, and their shares."""
    x, y = uv[:, 0] * w - 0.5, uv[:, 1] * h - 0.5
    x0, y0 = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - x0, y - y0
    at, by = [], []
    for dx, dy, k in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        at.append(np.clip(y0 + dy, 0, h - 1) * w + np.clip(x0 + dx, 0, w - 1))
        by.append(k)
    return np.stack(at, 1), np.stack(by, 1).astype(np.float32)


def joint(filled, lit, thin=True, most=0.62):
    """How much light stays at each point near a joint. A piece a few points wide has no room for a joint's line: it would
    turn into a row of dots there, so such a piece keeps its light."""
    k = filled & ~lit
    if thin:
        lab, deep = islands(filled), filled.copy()
        for _ in range(3):
            deep &= np.roll(deep, 1, 0) & np.roll(deep, -1, 0) & np.roll(deep, 1, 1) & np.roll(deep, -1, 1)
        broad = np.bincount(lab[deep], minlength=lab.max() + 1) > 0
        k &= broad[lab]
    k, seen = k.astype(np.float32), lit.astype(np.float32)
    for ax in (0, 1):
        k = (np.roll(k, 1, ax) + 2 * k + np.roll(k, -1, ax)) / 4
        seen = np.maximum(seen, np.maximum(np.roll(seen, 1, ax), np.roll(seen, -1, ax)))
    if thin:
        k *= np.where(filled, broad[lab], 1)
    return 1 - most * np.clip(k * 1.5, 0, 1) * seen


def creased(rgb, filled, lit):
    """Where one part meets another the light falls off into the joint: a soft line, not the black of what is hidden."""
    return rgb * joint(filled, lit)[:, :, None]


def stitched(rgb, filled, P, N, U, I, reach=12, rounds=140):
    """`rgb`: the finished light, linear, already spread past its islands. `reach`: over how many points a correction dies away."""
    h, w = filled.shape
    ua, ub, flat_on = cuts(P, N, U, I)
    if not len(ua):
        return rgb
    n = np.clip(np.ceil(np.maximum(np.hypot(*((ua[:, 1] - ua[:, 0]) * (w, h)).T), np.hypot(*((ub[:, 1] - ub[:, 0]) * (w, h)).T)) * 1.5), 1, 400).astype(int)
    k = np.repeat(np.arange(len(n)), n)
    t = ((np.arange(len(k)) - np.repeat(np.cumsum(n) - n, n) + 0.5) / n[k])[:, None]
    ia, wa = feet(ua[k, 0] * (1 - t) + ua[k, 1] * t, w, h)
    ib, wb = feet(ub[k, 0] * (1 - t) + ub[k, 1] * t, w, h)
    lab = islands(filled)
    for _ in range(2):
        for d, ax in ((1, 0), (-1, 0), (1, 1), (-1, 1)):
            m = np.roll(lab, d, ax)
            lab = np.where(lab == 0, m, lab)
    flat = np.log(np.maximum(rgb.reshape(-1, 3), 0) + 0.01).astype(np.float32)
    mix = lambda c, i, s: (c[i] * s[:, :, None]).sum(1)
    lum = np.array([0.2126, 0.7152, 0.0722], np.float32)
    gap = mix(flat, ib, wb) - mix(flat, ia, wa)
    step = np.abs(gap @ lum)
    # A side that lies buried in another part is black for good reason: a very large step is left alone.
    trust = np.clip((np.log(6.0) - step) / (np.log(6.0) - np.log(3.0)), 0, 1).astype(np.float32)[:, None] * flat_on[k][:, None]
    dom = lab > 0
    right, up = dom[:, :-1] & (lab[:, :-1] == lab[:, 1:]), dom[:-1] & (lab[:-1] == lab[1:])
    right, up = right[:, :, None].astype(np.float32), up[:, :, None].astype(np.float32)
    # A piece of a few points holds one light, not a slope: evened out like the large ones, fine carving would go flat. The
    # smaller it is, the closer it stays to what was measured.
    count = np.bincount(lab.ravel())
    count[0] = 0
    tiny = np.clip(1 - count[lab] / 60, 0, 1).astype(np.float32)
    keep = 1.0 / reach ** 2 + 0.3 * tiny[:, :, None]
    pull = 3 * trust * (1 - 0.9 * np.maximum(tiny.ravel()[ia].max(1), tiny.ravel()[ib].max(1)))[:, None]

    def splat(v):
        out = np.empty((h * w, 3), np.float32)
        for c in range(3):
            out[:, c] = np.bincount(ia.ravel(), (wa * v[:, c:c + 1]).ravel(), h * w) - np.bincount(ib.ravel(), (wb * v[:, c:c + 1]).ravel(), h * w)
        return out

    def apply(c):
        g = c.reshape(h, w, 3)
        out = g * keep
        d = (g[:, 1:] - g[:, :-1]) * right
        out[:, 1:] += d
        out[:, :-1] -= d
        d = (g[1:] - g[:-1]) * up
        out[1:] += d
        out[:-1] -= d
        return out.reshape(-1, 3) + splat((mix(c, ia, wa) - mix(c, ib, wb)) * pull)

    diag = np.zeros((h, w, 1), np.float32) + keep
    diag[:, 1:] += right
    diag[:, :-1] += right
    diag[1:] += up
    diag[:-1] += up
    diag = diag.reshape(-1, 1) + (np.bincount(ia.ravel(), (wa ** 2 * pull).ravel(), h * w) + np.bincount(ib.ravel(), (wb ** 2 * pull).ravel(), h * w)).astype(np.float32)[:, None]
    c = np.zeros((h * w, 3), np.float32)
    r = splat(gap * pull)
    z = r / diag
    p, rz = z.copy(), (r * z).sum(0, dtype=np.float64)
    first = rz.copy()
    for turn in range(rounds):
        q = apply(p)
        a = (rz / np.maximum((p * q).sum(0, dtype=np.float64), 1e-30)).astype(np.float32)
        c += p * a
        r -= q * a
        z = r / diag
        new = (r * z).sum(0, dtype=np.float64)
        if (new < first * 1e-5).all():
            break
        p = z + p * (new / np.maximum(rz, 1e-30)).astype(np.float32)
        rz = new
    left = np.abs((gap + mix(c, ib, wb) - mix(c, ia, wa)) @ lum)
    ok = pull[:, 0] > 2.9
    print(f'stitched {len(n)} cuts, {turn + 1} rounds: steps of more than 10 % were {(step[ok] > 0.1).mean() * 100:.0f} %, now {(left[ok] > 0.1).mean() * 100:.0f} %, left alone {(~ok).mean() * 100:.0f} %', flush=True)
    return np.where(dom[:, :, None], np.maximum(np.exp(flat + c) - 0.01, 0).reshape(h, w, 3), rgb)


def lifted(rgb, filled, P, U, I):
    """An eased edge thinner than a point shows as a row of dots when it is darker than the face it belongs to: such edges
    take the light of the broad face beside them."""
    h, w = filled.shape
    P, U = P.astype(np.float64), U.astype(np.float64)
    n = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    A = np.linalg.norm(n, axis=1) / 2
    n /= np.maximum(2 * A, 1e-15)[:, None]
    side = np.stack([np.linalg.norm(P[I[:, i]] - P[I[:, (i + 1) % 3]], axis=1) for i in range(3)], 1)
    long = side.max(1)
    width = 2 * A / np.maximum(long, 1e-12)
    hair, broad = np.nonzero((width < 0.0009) & (long > 0.012) & (A > 0))[0], np.nonzero(width > 0.003)[0]
    # Points all over the broad faces, 2 mm apart, with the light there.
    many = np.maximum(np.ceil(long[broad] / 0.002), 2).astype(int)
    at, of = [], []
    for d in np.unique(many):
        f = broad[many == d]
        i, j = np.meshgrid(np.arange(d), np.arange(min(d, 400)))
        u, v = ((i + 0.5) / d).ravel(), ((j + 0.5) / d).ravel()
        q = u + v < 1
        at.append(np.repeat(np.stack([1 - u[q] - v[q], u[q], v[q]], 1)[None], len(f), 0).reshape(-1, 3))
        of.append(np.repeat(f, int(q.sum())))
    at, of = np.concatenate(at), np.concatenate(of)
    light = lambda uv: rgb[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
    there, bright = (P[I[of]] * at[:, :, None]).sum(1), light((U[I[of]] * at[:, :, None]).sum(1))
    tree = kdtree.KDTree(len(there))
    for i, p in enumerate(there):
        tree.insert(p, i)
    tree.balance()
    # Along each hair at half a point's step, across it at four places.
    a = np.argmax(side[hair], 1)
    p0, p1, p2 = I[hair, a], I[hair, (a + 1) % 3], I[hair, (a + 2) % 3]
    many = np.ceil(np.linalg.norm((U[p0] - U[p1]) * (w, h), axis=1) * 2).astype(int) + 2
    f = np.repeat(np.arange(len(hair)), many)
    t = (np.arange(len(f)) - np.repeat(np.cumsum(many) - many, many) + 0.5) / many[f]
    v = np.stack([p0[f], p1[f], p2[f]], 1)
    across = lambda r: np.stack([(1 - t) * (1 - r), t * (1 - r), np.full(len(t), r)], 1)
    beside = np.full(len(f), -1)
    for i, (p, m) in enumerate(zip((P[v] * across(0.3)[:, :, None]).sum(1), n[hair[f]])):
        beside[i] = next((k for _, k, d in tree.find_n(p, 16) if d < 0.006 and n[of[k]] @ m > 0.05), -1)
    got, want = beside >= 0, bright[beside]
    lab = islands(filled)
    deep = filled & np.roll(filled, 2, 0) & np.roll(filled, -2, 0) & np.roll(filled, 2, 1) & np.roll(filled, -2, 1)
    free = (~filled | (np.bincount(lab[deep], minlength=lab.max() + 1) == 0)[lab]).ravel()
    tot, val = np.zeros(h * w), np.zeros((h * w, 3))
    for r in (0.05, 0.3, 0.6, 0.9):
        uv = (U[v] * across(r)[:, :, None]).sum(1)
        i, k = feet(uv, w, h)
        k = k * (got[:, None] & free[i])
        np.add.at(tot, i, k)
        np.add.at(val, i, k[:, :, None] * np.maximum(light(uv), want)[:, None])
    q = tot > 1e-3
    out = rgb.reshape(-1, 3).copy()
    out[q] = np.maximum(out[q], val[q] / tot[q][:, None])
    print(len(hair), 'hairs lifted', flush=True)
    return out.reshape(h, w, 3)


def grown(on, by):
    for _ in range(by):
        on = on | np.roll(on, 1, 0) | np.roll(on, -1, 0) | np.roll(on, 1, 1) | np.roll(on, -1, 1)
    return on


def grounded(rgb, filled):
    """No empty ground left between the islands, so that a picture made smaller never mixes it in: every empty point takes
    the mean of what is covered near it."""
    steps = [(rgb * filled[:, :, None], filled.astype(np.float32)[:, :, None])]
    while min(steps[-1][1].shape[:2]) > 1:
        c, k = steps[-1]
        four = lambda q: q[0::2, 0::2] + q[1::2, 0::2] + q[0::2, 1::2] + q[1::2, 1::2]
        steps.append((four(c), four(k)))
    c, k = steps.pop()
    c = c / np.maximum(k, 1e-6)
    while steps:
        q, k = steps.pop()
        k0 = np.clip(k, 0, 1)
        c = (q / np.maximum(k, 1e-6)) * k0 + np.repeat(np.repeat(c, 2, 0), 2, 1) * (1 - k0)
    return c


def cooked(a, m):
    """The finished light of one thing `m`. Points that no light at all reaches lie buried in another part: they take their
    neighbours' light, so that nothing gets a black rim where two parts meet, only a joint."""
    filled = a[:, :, 3] > 0.5
    lit = filled & (a[:, :, :3].max(2) > 1e-4)
    b = a.copy()
    b[:, :, 3] = lit
    P, N, U, I = m['position'], m['normal'], m['uv'], m['index'].reshape(-1, 3)
    rgb = creased(stitched(cleaned(b, 3), filled, P, N, U, I), filled, lit)
    return grounded(lifted(rgb, filled, P, U, I), grown(filled, 14))
