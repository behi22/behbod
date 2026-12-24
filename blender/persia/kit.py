"""Shapes for the two Persian wall pieces. Runs in plain Python (numpy, numba, OpenCV, SciPy), so a piece can be looked at in
seconds; Blender then lights it in the finished house (blender/build_persia.py).

A piece is built in the wall's own frame, in metres: u along the wall, v up, w off the wall into the room. Every part
carries a colour (linear light), a shine (0 to 1), whether it is metal, and `det`: where on the surface a point is (along,
across) and what the surface is made of, from which the page draws its finest lines."""
import numpy as np

KIND = {'plain': 0, 'wood': 1, 'hammered': 2, 'glaze': 3, 'gilt': 4, 'picture': 5, 'lamp': 6, 'paper': 7, 'lens': 8}
UP = np.array([0.0, 0.0, 1.0])


def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, k):
    k = np.clip(np.asarray(k, float), 0, 1)[..., None]
    return np.asarray(a) * (1 - k) + np.asarray(b) * k


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def path(pts, n=40, at=None):
    """n places evenly along a smooth curve through pts (or at the shares of its length given)."""
    p = np.asarray(pts, float)
    if len(p) == 2:
        t = np.linspace(0, 1, n) if at is None else np.asarray(at)
        return p[0] + (p[1] - p[0]) * t[:, None]
    d = np.maximum(np.linalg.norm(np.diff(p, axis=0), axis=1), 1e-9) ** 0.5
    k = np.concatenate([[0], np.cumsum(d)])
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    kk = np.concatenate([[-d[0]], k, [k[-1] + d[-1]]])
    out = []
    for i in range(len(p) - 1):
        t = np.linspace(k[i], k[i + 1], 24, endpoint=i == len(p) - 2)[:, None]
        t0, t1, t2, t3 = kk[i:i + 4]
        p0, p1, p2, p3 = q[i:i + 4]
        a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
        a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
        a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
        b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
        out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    c = np.vstack(out)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    want = (np.linspace(0, 1, n) if at is None else np.asarray(at)) * s[-1]
    return np.stack([np.interp(want, s, c[:, i]) for i in range(p.shape[1])], 1)


def level(fine):
    """Picks each of a form's counts for the full piece or for the lighter one that phones get."""
    return lambda full, light: full if fine else light


def arc(c, r, a0, a1, n=8):
    a = np.radians(np.linspace(a0, a1, n))
    return [(c[0] + r * np.cos(x), c[1] + r * np.sin(x)) for x in a]


def length(c):
    return np.linalg.norm(np.diff(c, axis=0), axis=1).sum()


def on(pts, w=0.0):
    """(u, v) places as (u, v, w)."""
    p = np.asarray(pts, float)
    return p if p.shape[1] == 3 else np.column_stack([p, np.broadcast_to(w, len(p))])


def spiral(c, r, turns, a0, n=30, tight=0.12, way=1):
    """A curl from its outer end in to its eye."""
    t = np.linspace(0, 1, n)
    rr = r * ((1 - t) ** 0.8 * (1 - tight) + tight)
    a = a0 + way * turns * 2 * np.pi * t
    return np.stack([c[0] + rr * np.cos(a), c[1] + rr * np.sin(a)], 1)


class Piece:
    """Everything one wall piece is made of."""
    def __init__(self):
        self.parts = []

    def add(self, name, V, F, N, colour, shine=0.3, metal=0.0, det=None, kind='plain', seed=0.0):
        V, F, N = np.asarray(V, float), np.asarray(F, int), unit(np.asarray(N, float))
        n = len(V)
        # Faces that came out as a line or a point are dropped.
        a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1)
        F = F[a > 1e-10]
        colour = lin(colour) if isinstance(colour, str) else np.asarray(colour, float)
        C = np.broadcast_to(colour, (n, 3)).copy()
        D = np.zeros((n, 4))
        if det is not None:
            D[:, :2] = det
        D[:, 2], D[:, 3] = KIND[kind], seed
        S = np.stack([np.broadcast_to(shine, n), np.broadcast_to(metal, n)], 1).astype(float)
        self.parts.append(dict(name=name, V=V, F=F, N=N, C=C, S=S, D=D, I=np.zeros((n, 2))))
        return self.parts[-1]

    def move(self, by):
        for p in self.parts:
            p['V'] = p['V'] + np.asarray(by, float)

    def arrays(self):
        out, n = {k: [] for k in 'VNCSDI'}, 0
        F, who = [], []
        for i, p in enumerate(self.parts):
            for k in out:
                out[k].append(p[k])
            F.append(p['F'] + n)
            who.append(np.full(len(p['F']), i))
            n += len(p['V'])
        return {**{k: np.vstack(v) for k, v in out.items()}, 'F': np.vstack(F), 'who': np.concatenate(who)}

    @property
    def triangles(self):
        return sum(len(p['F']) for p in self.parts)


def grid_faces(a, b):
    i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij')
    p = (i * b + j).ravel()
    q = np.stack([p, p + b, p + b + 1, p + 1], 1)
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def frames(c, up):
    """Along, left and up at every place of a curve, `up` as near as it can be to the one asked for."""
    T = unit(np.gradient(c, axis=0))
    up = np.broadcast_to(np.asarray(up, float), c.shape)
    U = unit(up - (up * T).sum(1, keepdims=True) * T)
    return T, np.cross(U, T), U


SHAPES = {
    # Half-width along the length, 0 at the quill to 1 at the tip.
    'round': lambda s: np.where(s < 0.72, 0.42 + 0.58 * np.sin(np.clip(s / 0.72, 0, 1) * np.pi / 2) ** 0.8, np.sqrt(np.clip(1 - ((s - 0.72) / 0.28) ** 2, 0, 1))),
    'long': lambda s: np.where(s < 0.5, 0.45 + 0.55 * np.sin(np.clip(s / 0.5, 0, 1) * np.pi / 2), np.clip(1 - np.clip((s - 0.5) / 0.5, 0, 1) ** 2.4, 0, 1) ** 0.75),
    'blade': lambda s: np.where(s < 0.35, 0.35 + 0.65 * np.sin(np.clip(s / 0.35, 0, 1) * np.pi / 2), np.clip(1 - np.clip((s - 0.35) / 0.65, 0, 1) ** 1.7, 0, 1)),
    'leaf': lambda s: np.sin(np.clip(s, 0, 1) ** 0.75 * np.pi) ** 0.9 * (1 - 0.12 * s) + 0.10 * (1 - s),
    'flame': lambda s: (1 - s) ** 0.85 * (0.55 + 0.45 * np.sin(np.clip(s * 2.2, 0, 1) * np.pi / 2)),
    'tongue': lambda s: np.clip(1 - s, 0, 1) ** 0.62 * (0.72 + 0.28 * np.sin(np.clip(s * 1.9, 0, 1) * np.pi / 2)) * (1 - 0.35 * smooth(0.45, 0.85, s)),
    'scale': lambda s: np.where(s < 0.55, 0.75 + 0.25 * np.sin(np.clip(s / 0.55, 0, 1) * np.pi / 2), np.sqrt(np.clip(1 - ((s - 0.55) / 0.45) ** 2, 0, 1))),
}


def stations(n, tip=2.0):
    # Closer together toward the tip, where the outline turns.
    x = np.linspace(0, 1, n)
    return 1 - (1 - x) ** tip


def leaf(P, name, spine, width, shape='round', up=UP, camber=0.12, thick=0.004, edge=0.0025, ns=14, nt=5, sweep=0.55, colour='#888888',
         shine=0.35, metal=0.0, kind='plain', shaft=0.0, shaft_colour=None, shaft_metal=0.0, shaft_shine=0.6, tip=1.7, shaft_end=0.9):
    """One carved leaf: arched over its middle line, its rows swept toward the tip, a rounded edge with real thickness, and a
    raised tapered rib. `colour`: a hex, or f(s, t) with s along, t across -1 to 1."""
    s = stations(ns, tip)
    c = path(on(spine), at=s)
    T, L, U = frames(c, up)
    ws = width * np.asarray(SHAPES[shape](s), float)
    t = np.linspace(-1, 1, nt)
    X = ws[:, None] * t
    lift = camber * width * (1 - t ** 2) * (ws / width)[:, None] ** 0.7
    G = c[:, None] + L[:, None] * X[..., None] + T[:, None] * (sweep * np.abs(X))[..., None] + U[:, None] * lift[..., None]
    N = np.cross(np.gradient(G, axis=1), np.gradient(G, axis=0))
    flat = np.linalg.norm(N, axis=2) < 1e-10
    N[flat] = np.broadcast_to(U[:, None], N.shape)[flat]
    N = unit(N)
    N[np.einsum('ijk,ik->ij', N, U) < 0] *= -1
    N[-1] = N[-2]
    S, Tt = np.meshgrid(s, t, indexing='ij')
    total = length(c)
    paint = colour(S, Tt) if callable(colour) else np.broadcast_to(lin(colour) if isinstance(colour, str) else colour, (ns, nt, 3))
    V, C = [G.reshape(-1, 3)], [paint.reshape(-1, 3)]
    NN, DD, F = [N.reshape(-1, 3)], [np.stack([S * total, X], -1).reshape(-1, 2)], [grid_faces(ns, nt)]
    # The outline: up the left edge, round the tip, down the right. Two rings turn it over to its underside.
    ring = np.concatenate([np.arange(ns) * nt + nt - 1, (np.arange(ns - 1)[::-1]) * nt])
    E, EN = V[0][ring], NN[0][ring]
    base = np.concatenate([U, U[:-1][::-1]])
    out = unit(np.cross(unit(np.gradient(E, axis=0)), base))
    away = E - np.concatenate([c, c[:-1][::-1]])
    out[((out * away).sum(1) < 0) & (np.linalg.norm(away, axis=1) > 1e-6)] *= -1
    out[ns - 1] = T[-1]
    r = len(ring)
    e = np.minimum(edge, np.maximum(np.linalg.norm(away, axis=1), edge * 0.6))[:, None]
    V += [E, E + out * e * 0.7 - base * e * 0.3, E + out * e - base * np.maximum(thick, edge)]
    NN += [unit(EN * 0.6 + base * 0.4 + out * 0.35), unit(out + base * 0.75), unit(out - base * 0.15)]
    C += [C[0][ring]] * 3
    DD += [DD[0][ring]] * 3
    q = np.arange(r - 1)
    for a in (0, 1):
        o0, o1 = ns * nt + a * r, ns * nt + (a + 1) * r
        F += [np.stack([q + o0, q + o1, q + o1 + 1], 1), np.stack([q + o0, q + o1 + 1, q + o0 + 1], 1)]
    V, NN, F = np.vstack(V), np.vstack(NN), np.vstack(F)
    P.add(name, V, face_out(V, F, NN), NN, np.vstack(C), shine, metal, np.vstack(DD), kind)
    if shaft:
        ss = np.linspace(0, shaft_end, max(5, int(ns * 0.7)))
        cc = path(on(spine), at=ss)
        ww = np.interp(ss, s, ws)
        cc = cc + np.stack([np.interp(ss, s, U[:, i]) for i in range(3)], 1) * (camber * width * (ww / width) ** 0.7 - 0.0004)[:, None]
        rod(P, name + '_rib', cc, shaft * (1 - 0.82 * ss / shaft_end), up, shaft_colour, shine=shaft_shine, metal=shaft_metal)


def face_out(V, F, N):
    """Turns every face to the side its corners' normals say."""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    bad = (n * N[F].sum(1)).sum(1) < 0
    F = F.copy()
    F[bad] = F[bad][:, ::-1]
    return F


def rod(P, name, c, r, up=UP, colour='#caa15a', shine=0.6, metal=0.0, half=True, sides=4, kind='plain'):
    """A rounded line lying on a surface (its upper half), or a whole round one, its ends rounded."""
    c = np.asarray(c, float)
    r = np.broadcast_to(r, len(c)).astype(float)
    T, L, U = frames(c, up)
    a = np.linspace(0, np.pi, sides + 1) if half else np.linspace(0, 2 * np.pi, sides + 1)
    ring = np.cos(a)[None, :, None] * L[:, None] + np.sin(a)[None, :, None] * U[:, None]
    V = c[:, None] + ring * r[:, None, None]
    N = unit(ring)
    n, m = len(c), sides + 1
    F = grid_faces(n, m)
    V, N = V.reshape(-1, 3), N.reshape(-1, 3)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
    D = np.stack([np.repeat(s, m), np.tile(a, n)], 1)
    for i, d in ((0, -1), (n - 1, 1)):
        k = len(V)
        V = np.vstack([V, c[i] + T[i] * d * r[i] * 0.7])
        N = np.vstack([N, T[i] * d])
        D = np.vstack([D, D[i * m]])
        F = np.vstack([F, np.stack([np.arange(m - 1) + i * m, np.arange(m - 1) + i * m + 1, np.full(m - 1, k)], 1)])
    P.add(name, V, face_out(V, F, N), N, colour, shine, metal, D, kind)


def dome(P, name, c, r, up=UP, colour='#ffffff', shine=0.6, metal=0.0, seg=14, rings=5, h=1.0, kind='plain', along=(1, 0, 0), stretch=1.0, full=False):
    """A bead or a boss set on a surface; a whole ball if `full`."""
    c, up = np.asarray(c, float), unit(np.asarray(up, float))
    A = np.asarray(along, float)
    A = unit(A - (A @ up) * up)
    B = np.cross(up, A)
    ph = np.linspace(0, np.pi if full else np.pi / 2 + 0.25, rings * (2 if full else 1) + 1)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V, N = [c + up * r * h], [up]
    for p in ph[1:]:
        d = np.cos(a)[:, None] * A * stretch + np.sin(a)[:, None] * B
        V.append(c + d * r * np.sin(p) + up * r * h * np.cos(p))
        N.append(unit((np.cos(a)[:, None] * A / stretch + np.sin(a)[:, None] * B) * np.sin(p) + up * np.cos(p) / h))
    V, N = np.vstack(V), np.vstack(N)
    F = [np.stack([np.zeros(seg, int), np.arange(seg) + 1, (np.arange(seg) + 1) % seg + 1], 1)]
    for k in range(len(ph) - 2):
        o, q = 1 + k * seg, np.arange(seg)
        j = (q + 1) % seg
        F += [np.stack([o + q, o + seg + q, o + seg + j], 1), np.stack([o + q, o + seg + j, o + j], 1)]
    F = np.vstack(F)
    d = (V - c)
    D = np.stack([d @ A, d @ B], 1) / r
    P.add(name, V, face_out(V, F, N), N, colour, shine, metal, D, kind)
