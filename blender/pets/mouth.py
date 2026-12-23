# The pets' mouths: the skin parted along the lip line, a jaw that takes the lower part with it, and what is seen inside.
# Shut, nothing of her changes: the cut only adds points on faces that were there, and both lips lie where the skin lay.
# Blender axes throughout: x to her left, -y ahead, z up. Numpy only.
import numpy as np

# The sizes of a mouth are its animal's own (JAW in jessi.py and pishi.py); its colours, in linear light, are the same for both.
#   lip      the line the lips meet on, from the middle out to the corner: (|x|, y, z)
#   lean     how far that line leans with depth, to follow a crease; floor: nothing under this height is cut
#   fine     the longest an edge of the skin stays beside the lips; thick, bare: the lip's furred and bare edge, across
#   round    how round the lower lip opens (2 is an ellipse); cheek: how far under the lips the skin goes all with the jaw
#   corners  from which part of the way to the corner to which the lips go over from the jaw to the bone `corners`, which
#            the page turns with the jaw only when that opens wide: at a small opening the lips part in front alone
#   throat   between these two y it lets go of the skin; hinge: the jaw's; deep, gullet: where the mouth ends, half how wide
#   vault    how high the roof and how low the floor; tongue: root, where its tip bends, tip, half width, half thickness
#   teeth    (place, how high, radius, bone), a pair of each
COLOURS = {'lip': (0.065, 0.036, 0.036), 'front': (0.24, 0.075, 0.07), 'deep': (0.09, 0.027, 0.025), 'tongue': (0.52, 0.175, 0.18),
           'root': (0.22, 0.062, 0.06), 'tooth': (0.85, 0.8, 0.68)}


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def along(M, x, k):
    # Column k of the lip line's table at |x|: (|x|, y, z), from the middle out to the corner.
    T = np.array(M['lip'])
    return np.interp(np.abs(x), T[:, 0], T[:, k])


def over(M, P):
    # Above the lip line (plus) or under it. It leans with M['lean'], so that it follows a crease between two lobes, but not
    # deep into the crease: what is folded away in there stays with the upper lip.
    return (P[:, 2] - along(M, P[:, 0], 2)) + M['lean'] * np.maximum(-0.0014, along(M, P[:, 0], 1) - P[:, 1])


def split(skin, cuts):
    # The skin with these edges, {(i, j), i < j: how far along}, cut in two: a face with a cut edge is made of smaller
    # ones, on the same plane, and every new point has what lies there already.
    V, F, uv, N, W = skin
    n, keys = len(V), list(cuts)
    if not keys:
        return skin, {}
    i, j = np.array(keys).T
    t = np.array([cuts[k] for k in keys])[:, None]
    V, N, W = [np.concatenate([A, A[i] + t * (A[j] - A[i])]) for A in (V, N, W)]
    N[n:] /= np.linalg.norm(N[n:], axis=1, keepdims=True)
    at = {k: n + c for c, k in enumerate(keys)}
    out = [[], []]
    whole = np.ones(len(F), bool)
    for f, tri in enumerate(F):
        e = [(min(tri[k], tri[(k + 1) % 3]), max(tri[k], tri[(k + 1) % 3])) for k in range(3)]
        on = [k for k in range(3) if e[k] in at]
        if not on:
            continue
        whole[f] = False
        c = [(tri[k], uv[f, k]) for k in range(3)]
        m = {}
        for k in on:
            q, s = (k + 1) % 3, cuts[e[k]] if tri[k] == e[k][0] else 1 - cuts[e[k]]
            m[k] = (at[e[k]], c[k][1] + s * (c[q][1] - c[k][1]))
        if len(on) == 3:
            new = [(m[2], c[0], m[0]), (m[0], c[1], m[1]), (m[1], c[2], m[2]), (m[0], m[1], m[2])]
        elif len(on) == 2:
            k = next(k for k in on if (k + 1) % 3 in on)
            q, r = (k + 1) % 3, (k + 2) % 3
            new = [(m[k], c[q], m[q])]
            if np.linalg.norm(V[m[k][0]] - V[c[r][0]]) < np.linalg.norm(V[m[q][0]] - V[c[k][0]]):
                new += [(m[k], m[q], c[r]), (m[k], c[r], c[k])]
            else:
                new += [(m[k], m[q], c[k]), (m[q], c[r], c[k])]
        else:
            k = on[0]
            new = [(c[k], m[k], c[(k + 2) % 3]), (m[k], c[(k + 1) % 3], c[(k + 2) % 3])]
        for tri_ in new:
            for a, l in enumerate(out):
                l.append([p[a] for p in tri_])
    return (V, np.concatenate([F[whole], np.array(out[0], F.dtype)]), np.concatenate([uv[whole], out[1]]), N, W), at


def edges(F):
    return np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)


def part(M, skin):
    # The skin (points V, triangles F, a picture place a corner, a normal N and the bones' weights W a point) cut along the
    # lip line. Gives the skin back, which side of the line each point is on, and the line itself: pairs (point of the
    # upper lip, point of the lower lip) from her right corner round to her left, the two ends one point.
    end, back, _ = M['lip'][-1]
    # Smaller faces round the mouth first, so that open lips are round.
    for _ in range(2):
        V, F = skin[:2]
        E = edges(F)
        mid = (V[E[:, 0]] + V[E[:, 1]]) / 2
        # How far it is from the lips: from the line, or past the corners from those.
        x, y = np.abs(mid[:, 0]), mid[:, 1]
        off = np.sqrt((mid[:, 2] - along(M, x, 2)) ** 2 + np.maximum(0, x - end) ** 2 + np.maximum(0, y - along(M, x, 1)) ** 2)
        E = E[(off < 0.03) & (np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1) > M['fine'] * (1 + off / 0.006))]
        skin, _ = split(skin, {(i, j): 0.5 for i, j in E.tolist()})
    V, F = skin[:2]
    inside = (np.abs(V[:, 0]) <= end + 0.008) & (V[:, 1] < back + 0.014) & (V[:, 2] > M['floor'])
    side = np.sign(over(M, V))
    E = edges(F)
    E = E[inside[E].all(1)]
    X = E[side[E[:, 0]] * side[E[:, 1]] < 0]
    a, b, lo, hi = V[X[:, 0]], V[X[:, 1]], np.zeros(len(X)), np.ones(len(X))
    for _ in range(30):
        t = (lo + hi) / 2
        same = np.sign(over(M, a + t[:, None] * (b - a))) == side[X[:, 0]]
        lo, hi = np.where(same, t, lo), np.where(same, hi, t)
    ok = np.abs((a + t[:, None] * (b - a))[:, 0]) <= end
    # A crossing close to a corner of the skin uses that corner, or the cut would leave slivers.
    for (i, j), s in zip(X[ok], t[ok]):
        if min(s, 1 - s) < 0.1:
            side[i if s < 0.5 else j] = 0
    # Two sides only: a spot of one side with the other all round it (in a fold of her lip) goes with the other.
    for s in (1, -1):
        one, group = E[(side[E] == s).all(1)], np.arange(len(V))
        while True:
            low, was = np.minimum(group[one[:, 0]], group[one[:, 1]]), group.copy()
            np.minimum.at(group, one[:, 0], low)
            np.minimum.at(group, one[:, 1], low)
            if (group == was).all():
                break
        mine = inside & (side == s)
        side[mine & (np.bincount(group[mine], minlength=len(V))[group] < 12)] = -s
    for v in np.nonzero(side == 0)[0]:
        beside = set(side[E[(E == v).any(1)]].ravel()) - {0}
        if len(beside) == 1:
            side[v] = beside.pop()
    skin, new = split(skin, {(i, j): s for (i, j), s, k in zip(X.tolist(), t, ok) if k and side[i] * side[j] < 0})
    V, F, uv, N, W = skin
    side = np.concatenate([side, np.zeros(len(new))])
    total = np.sign(side[F].sum(1))
    face_side = np.where(total != 0, total, np.sign(over(M, V[F].mean(1))))
    # The line: edges with a face above on one side of them and a face below on the other.
    seen = {}
    for f in np.nonzero((side[F] == 0).sum(1) >= 2)[0]:
        for k in range(3):
            i, j = int(F[f, k]), int(F[f, (k + 1) % 3])
            if side[i] == 0 and side[j] == 0:
                seen.setdefault((min(i, j), max(i, j)), []).append(face_side[f])
    nexts = {}
    for (i, j), s in seen.items():
        if sorted(s) == [-1, 1]:
            nexts.setdefault(i, []).append(j)
            nexts.setdefault(j, []).append(i)
    # One run from corner to corner, and a ring round each spot where the sculpt's two lips had grown together in the fold.
    runs, left = [], sorted(nexts, key=lambda v: (len(nexts[v]), V[v, 0]))
    while left:
        run = [left[0]]
        while True:
            left.remove(run[-1])
            step = [v for v in nexts[run[-1]] if v in left]
            if not step:
                break
            run.append(step[0])
        runs.append(run)
    line, rings = runs[0], runs[1:]
    assert len(nexts[line[-1]]) == 1 and all(len(r) < 9 and r[0] in nexts[r[-1]] for r in rings), 'the lips are not one line'
    # The lower lip gets points of its own; the two corners stay one.
    apart = line[1:-1] + [v for r in rings for v in r]
    twin = {v: len(V) + k for k, v in enumerate(apart)}
    V, N, W, F = [np.concatenate([A, A[apart]]) for A in (V, N, W)] + [F.copy()]
    side[line] = 1
    side[apart] = 1
    side = np.concatenate([side, -np.ones(len(twin))])
    caps, wear = [], []
    for r in rings:
        f = next(f for f in range(len(F)) if face_side[f] > 0 and r[0] in F[f] and r[1] in F[f])
        ahead = (F[f].tolist().index(r[1]) - F[f].tolist().index(r[0])) % 3 == 1
        for k in range(1, len(r) - 1):
            up = [r[0], r[k + 1], r[k]] if ahead else [r[0], r[k], r[k + 1]]
            caps += [up, [twin[v] for v in up[::-1]]]
            wear += [np.tile(uv[f, 0], (3, 1))] * 2
    for f in np.nonzero(face_side < 0)[0]:
        F[f] = [twin.get(int(v), v) for v in F[f]]
    if caps:
        F, uv = np.concatenate([F, caps]), np.concatenate([uv, wear])
        # A spot of one face and its cap lie on each other: both go.
        _, k, twice = np.unique(np.sort(F, 1), axis=0, return_inverse=True, return_counts=True)
        F, uv = F[twice[k.ravel()] == 1], uv[twice[k.ravel()] == 1]
    return (V, F, uv, N, W), side, [(v, twin.get(v, v)) for v in line]


def jaw_share(M, V, side):
    # How much of each point goes with the jaw: all of the chin, none of the upper lip, the lower lip less and less toward
    # the corners, so that it opens round; past them and on the throat a slow change, so that the skin there stretches.
    x, y = np.abs(V[:, 0]), V[:, 1]
    (end, back, _), under = M['lip'][-1], along(M, V[:, 0], 2) - V[:, 2]
    w = smooth(-0.004, M['cheek'], under)
    ahead = np.maximum(0, 1 - np.minimum(1, x / end) ** M['round']) ** (1 / M['round'])
    w = np.where(side < 0, w + (1 - w) * ahead, w * (1 - ahead))
    return w * smooth(*M['throat'], y) * smooth(end + 0.024, end + 0.004, x)


def toward_corner(M, x):
    return smooth(*M['corners'], np.abs(x) / M['lip'][-1][0]) if 'corners' in M else np.zeros(len(x))


def give_jaw(M, V, W, names, share):
    # Jaw and corners take their share from the head alone: shut, all three move as one, so every other clip plays as it did.
    head, out = names.index('head'), np.concatenate([W, np.zeros((len(W), 2))], 1)
    side = toward_corner(M, V[:, 0])
    part = np.stack([1 - share, share * (1 - side), share * side], 1)
    # Four bones a point are the most the page knows: the larger parts take over what has no room.
    room = 4 - (np.delete(W, head, 1) > 0).sum(1)
    rank = np.argsort(np.argsort(-part, 1, kind='stable'), 1, kind='stable')
    part = np.where(rank < np.maximum(room, 1)[:, None], part, 0)
    out[:, [head, -2, -1]] = part / part.sum(1, keepdims=True) * W[:, [head]]
    return out


def band(M, skin, line):
    # The lips' own thickness: from the cut a narrow band turns in on either lip, wearing the fur beside it, the two lying
    # on each other while she is shut. Gives the skin with both bands, the points where they end and which way is in.
    V, F, uv, N, W = skin
    P, n = V[[u for u, _ in line]], len(line)
    # In is away from the skin, square to the cut.
    inward, tang = -N[[u for u, _ in line]], np.gradient(P, axis=0)
    inward -= tang * ((inward * tang).sum(1) / (tang * tang).sum(1))[:, None]
    inward /= np.linalg.norm(inward, axis=1, keepdims=True)
    # In a notch of the lip neighbours would cross: each goes a little with those beside it.
    for _ in range(2):
        inward[1:-1] = (inward[:-2] + 2 * inward[1:-1] + inward[2:]) / 4
    inward /= np.linalg.norm(inward, axis=1, keepdims=True)
    inner = P + inward * M['thick'] * np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / 2)[:, None]
    # What each stretch of the edge wears, from the one face it bounds: never across a seam of the picture.
    wears = {}
    for f, tri in enumerate(F.tolist()):
        for k in range(3):
            wears[tri[k], tri[(k + 1) % 3]] = uv[f, k], uv[f, (k + 1) % 3]
    aV, aN, aW, tris, places = [V], [N], [W], [], []
    at = len(V)
    for lower in (0, 1):
        edge = [int(p[lower]) for p in line]
        ring = [edge[0], *range(at, at + n - 2), edge[-1]]
        at += n - 2
        aV.append(inner[1:-1]); aW.append(W[edge[1:-1]]); aN.append(N[edge[1:-1]])
        for i in range(n - 1):
            a, b = (edge[i], edge[i + 1]), (edge[i + 1], edge[i])
            ua, ub = wears[a] if a in wears else wears[b][::-1]
            q = [(edge[i], ua), (edge[i + 1], ub), (ring[i + 1], ub), (ring[i], ua)]
            for t in ((0, 1, 2), (0, 2, 3)):
                t = [q[k] for k in (t if lower else t[::-1])]
                if len({c[0] for c in t}) == 3:
                    tris.append([c[0] for c in t]); places.append([c[1] for c in t])
    return (np.concatenate(aV), np.concatenate([F, tris]), np.concatenate([uv, places]), np.concatenate(aN), np.concatenate(aW)), inner, inward


def tube(rows):
    # Faces between rows of points of equal length, each row a ring.
    n = len(rows[0])
    return [(r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k) for r in range(len(rows) - 1) for k in range(n)]


def inside(M, inner, inward, held):
    # What is seen in an open mouth: the bare lips, the roof and the floor, dark toward the throat, a small tongue and four
    # teeth.
    # `held`: the jaw's share of each lip point, upper and lower; roof and floor follow the lips at their edge.
    # Gives points, triangles, a normal and a colour a point, and each point's weights by bone.
    out_v, out_f, out_c, out_w = [], [], [], []

    def add(P, faces, col, w):
        at = sum(len(v) for v in out_v)
        out_v.append(np.asarray(P, float)); out_c.append(np.asarray(col, float)); out_w.append(w)
        out_f.extend([tuple(int(i) + at for i in f) for f in faces])
    n, steps = len(inner), 8
    T = np.array(M['deep'], float)
    turn = np.linspace(-1, 1, n)
    end = np.stack([turn * M['gullet'], np.full(n, T[1]), np.full(n, T[2])], 1)
    # The first three rows are the lip's own edge, bare skin; the rest go from the gum back to the throat.
    s = np.r_[0, 0, 0, np.linspace(0, 1, steps - 2)[1:]]
    wide = np.minimum(1, np.minimum(np.arange(n), np.arange(n)[::-1]) / 3)[:, None] * M['bare'] * inward
    bare, near, far = [np.array(COLOURS[c]) for c in ('lip', 'front', 'deep')]
    for up, bone in ((1, 'head'), (-1, 'jaw')):
        # Behind the lip down (or up) over the gum at once, then a flat vault back to the throat.
        rows = []
        for j, k in enumerate(s):
            lip = inner + wide * min(1, j / 2)
            P = lip + (end - lip) * k
            bulge = np.sqrt(np.maximum(0, 1 - turn ** 2))
            P[:, 2] += up * M['vault'][0 if up > 0 else 1] * np.sin(np.pi * k ** 0.6) * bulge
            rows.append(P)
        faces = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(steps - 1) for i in range(n - 1)]
        if up > 0:
            faces = [f[::-1] for f in faces]
        k = np.repeat(s, n)
        # At the edge it goes with its lip, then with its bone; in the throat and behind the corners roof and floor are one.
        whole = 0.5 - up * 0.5 * (1 - k ** 3) * np.tile(smooth(1, 0.7, np.abs(turn)), steps)
        share = np.tile(held[0 if up > 0 else 1], steps)
        share = share + (whole - share) * smooth(0, 0.6, k)
        col = near + (far - near) * smooth(0.0, 0.75, k)[:, None]
        col[:2 * n] = bare
        side = np.tile(toward_corner(M, inner[:, 0]), steps) * smooth(1, 0.2, k)
        add(np.concatenate(rows), faces, col, {'jaw': share * (1 - side), 'corners': share * side, 'head': 1 - share})
    # The tongue: a leaf up from the floor of the mouth and level over its front half, so that it slides out over the
    # lip; a groove down its middle, its tip round.
    root, bend, tip = [np.array(M['tongue'][c], float) for c in ('root', 'bend', 'tip')]
    wide, thick = M['tongue']['wide'], M['tongue']['thick']
    rows, ring = [], 12
    S = np.r_[0, 0.12, 0.26, 0.4, 0.54, 0.67, 0.79, 0.89, 0.96, 1.0]
    at = (bend[1] - root[1]) / (tip[1] - root[1])
    for k in S:
        c = root + (tip - root) * (k, k, np.sin(np.pi / 2 * min(1, k / at)))
        w = wide * (0.8 + 0.2 * np.sin(np.pi * min(1, k * 1.3))) * np.sqrt(max(0.0, 1 - max(0.0, (k - 0.62) / 0.38) ** 2.4)) + 1e-5
        t = thick * (1 - 0.45 * k) * (np.sqrt(max(0.0, 1 - max(0.0, (k - 0.75) / 0.25) ** 2.4)) + 0.02)
        a = 2 * np.pi * np.arange(ring) / ring
        px, pz = np.cos(a) * w, np.sin(a) * t
        pz = np.where(pz > 0, pz * (1 - 0.25 * np.exp(-(px / (0.28 * wide)) ** 2)), pz * 0.6)
        rows.append(np.stack([c[0] + px, np.full(ring, c[1]), c[2] + pz], 1))
    faces = [f[::-1] for f in tube(rows)]
    last = len(rows) - 1
    faces += [(last * ring + k, last * ring + (k + 1) % ring, last * ring) for k in range(1, ring - 1)]
    k = np.repeat(S, ring)
    second = smooth(at - 0.3, 1, k)
    first = (1 - second) * smooth(-0.1, 0.25, k)
    pink, dark = np.array(COLOURS['tongue']), np.array(COLOURS['root'])
    add(np.concatenate(rows), faces, dark + (pink - dark) * smooth(0, 0.6, k)[:, None], {'tongue2': second, 'tongue1': first, 'jaw': 1 - first - second})
    # Four eye teeth: small curved cones, the upper two on the head, the lower two on the jaw.
    for (x, y, z), high, r, bone in M['teeth']:
        for sg in (-1, 1):
            c, rows = np.array((sg * x, y, z)), []
            for j, q in enumerate((0, 0.4, 0.75, 1.0)):
                rad = r * (1 - q ** 1.5) + 2e-5
                a = 2 * np.pi * np.arange(6) / 6
                rows.append(np.stack([c[0] + np.cos(a) * rad, c[1] + np.sin(a) * rad + 0.22 * abs(high) * q * q, np.full(6, c[2] + high * q)], 1))
            f = tube(rows)
            add(np.concatenate(rows), f if high > 0 else [g[::-1] for g in f], np.tile(COLOURS['tooth'], (24, 1)), {bone: np.ones(24)})
    V = np.concatenate(out_v)
    F = np.array([(f[0], f[k], f[k + 1]) for f in out_f for k in range(1, len(f) - 1)])
    big = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    F, big = F[np.linalg.norm(big, axis=1) > 1e-11], big[np.linalg.norm(big, axis=1) > 1e-11]
    N = np.zeros_like(V)
    for k in range(3):
        np.add.at(N, F[:, k], big)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-15)
    # Where roof and floor meet, in the throat and at the corners, the light goes round from one to the other.
    roof, floor = N[:steps * n], N[steps * n:2 * steps * n]
    near = np.maximum(smooth(0.25, 1, np.repeat(s, n)), smooth(0.55, 1, np.abs(np.tile(turn, steps))))[:, None] / 2
    N[:2 * steps * n] = np.concatenate([roof + (floor - roof) * near, floor + (roof - floor) * near])
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-15)
    bones = ('head', 'jaw', 'corners', 'tongue1', 'tongue2')
    return V, F, N, np.concatenate(out_c), {b: np.concatenate([w.get(b, np.zeros(len(v))) for v, w in zip(out_v, out_w)]) for b in bones}
