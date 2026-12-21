# A small signed-distance sculpting kit: primitives, smooth union and carve, evaluated on a grid only where each
# primitive can matter, then meshed by surface nets (one closed skin, quads) and lightly smoothed.
import numpy as np

F = np.float32


def _rot(R):
    return None if R is None else np.asarray(R, dtype=np.float64)


def rot_x(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_y(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])




def _local(X, Y, Z, c, R):
    x, y, z = X - c[0], Y - c[1], Z - c[2]
    if R is None:
        return x, y, z
    return (R[0, 0] * x + R[1, 0] * y + R[2, 0] * z, R[0, 1] * x + R[1, 1] * y + R[2, 1] * z, R[0, 2] * x + R[1, 2] * y + R[2, 2] * z)


def sphere(c, r):
    c = np.asarray(c, float)
    return c - r, c + r, lambda X, Y, Z: np.sqrt((X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2) - r


def ellipsoid(c, r, R=None):
    c, r, R = np.asarray(c, float), np.asarray(r, float), _rot(R)
    e = r.max()

    def f(X, Y, Z):
        x, y, z = _local(X, Y, Z, c, R)
        k0 = np.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2)
        k1 = np.sqrt((x / r[0] ** 2) ** 2 + (y / r[1] ** 2) ** 2 + (z / r[2] ** 2) ** 2)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return c - e, c + e, f


def round_cone(a, b, r1, r2):
    a, b = np.asarray(a, float), np.asarray(b, float)
    ba = b - a
    l2 = float(ba @ ba)
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    m = max(r1, r2)
    lo, hi = np.minimum(a, b) - m, np.maximum(a, b) + m

    def f(X, Y, Z):
        px, py, pz = X - a[0], Y - a[1], Z - a[2]
        y = px * ba[0] + py * ba[1] + pz * ba[2]
        z = y - l2
        qx, qy, qz = px * l2 - ba[0] * y, py * l2 - ba[1] * y, pz * l2 - ba[2] * y
        x2 = qx * qx + qy * qy + qz * qz
        y2 = y * y * l2
        z2 = z * z * l2
        k = np.sign(rr) * rr * rr * x2
        d1 = np.sqrt(x2 + z2) * il2 - r2
        d2 = np.sqrt(x2 + y2) * il2 - r1
        d3 = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
        return np.where(np.sign(z) * a2 * z2 > k, d1, np.where(np.sign(y) * a2 * y2 < k, d2, d3))
    return lo, hi, f




def chain(pts, rads, k=0.0):
    # A tapering tube through points: round cones end to end (one smooth limb or tail).
    return group([round_cone(pts[i], pts[i + 1], rads[i], rads[i + 1]) for i in range(len(pts) - 1)], k)


def rbox(c, half, r, R=None):
    c, half, R = np.asarray(c, float), np.asarray(half, float), _rot(R)
    e = np.linalg.norm(half)

    def f(X, Y, Z):
        x, y, z = _local(X, Y, Z, c, R)
        qx, qy, qz = np.abs(x) - half[0] + r, np.abs(y) - half[1] + r, np.abs(z) - half[2] + r
        out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
        return out + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r
    return c - e, c + e, f


def torus(c, R_, r, Rm=None):
    # Ring in the local XY plane, axis local Z.
    c, Rm = np.asarray(c, float), _rot(Rm)
    e = R_ + r

    def f(X, Y, Z):
        x, y, z = _local(X, Y, Z, c, Rm)
        q = np.sqrt(x * x + y * y) - R_
        return np.sqrt(q * q + z * z) - r
    return c - e, c + e, f




def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def group(prims, k=0.0):
    lo = np.min([p[0] for p in prims], axis=0)
    hi = np.max([p[1] for p in prims], axis=0)

    def f(X, Y, Z):
        d = None
        for _, _, pf in prims:
            b = pf(X, Y, Z)
            d = b if d is None else (smin(d, b, k) if k > 0 else np.minimum(d, b))
        return d
    return lo, hi, f


class Field:
    def __init__(self, lo, hi, h):
        self.lo = np.asarray(lo, float)
        self.h = h
        self.n = np.ceil((np.asarray(hi, float) - self.lo) / h).astype(int) + 1
        self.d = np.full(tuple(self.n), 0.5, dtype=F)
        self.ax = [(self.lo[i] + h * np.arange(self.n[i])).astype(F) for i in range(3)]

    def _block(self, blo, bhi, m):
        i0 = np.clip(np.floor((np.asarray(blo) - m - self.lo) / self.h).astype(int), 0, self.n - 1)
        i1 = np.clip(np.ceil((np.asarray(bhi) + m - self.lo) / self.h).astype(int) + 1, 0, self.n)
        sl = tuple(slice(i0[i], i1[i]) for i in range(3))
        X = self.ax[0][sl[0]][:, None, None]
        Y = self.ax[1][sl[1]][None, :, None]
        Z = self.ax[2][sl[2]][None, None, :]
        return sl, X, Y, Z

    def add(self, prim, k=0.0, reach=None):
        # Big shapes write their distance further out, so a later soft union beside them never meets a cliff.
        lo, hi, f = prim
        if reach is None:
            reach = min(0.05, 0.25 * float(np.max(np.asarray(hi) - np.asarray(lo))))
        sl, X, Y, Z = self._block(lo, hi, 2 * max(k, reach) + 3 * self.h)
        b = f(X, Y, Z).astype(F)
        s = self.d[sl]
        self.d[sl] = smin(s, b, k) if k > 0 else np.minimum(s, b)
        return self

    def cut(self, prim, k=0.0):
        lo, hi, f = prim
        sl, X, Y, Z = self._block(lo, hi, 2 * k + 3 * self.h)
        b = f(X, Y, Z).astype(F)
        s = self.d[sl]
        self.d[sl] = -smin(-s, b, k) if k > 0 else np.maximum(s, -b)
        return self

    def floor(self, z=0.0):
        # Nothing below the floor plane: flat soles that rest on it.
        iz = int(np.ceil((z - self.lo[2]) / self.h))
        if iz > 0:
            zz = self.ax[2][:iz][None, None, :]
            self.d[:, :, :iz] = np.maximum(self.d[:, :, :iz], (z - zz).astype(F))
        return self

    def mesh(self):
        return surface_nets(self.d, self.lo, self.h)


def surface_nets(d, lo, h):
    s = d < 0
    nx, ny, nz = d.shape
    cnt = np.zeros((nx - 1, ny - 1, nz - 1), dtype=np.int8)
    for di in (0, 1):
        for dj in (0, 1):
            for dk in (0, 1):
                cnt += s[di:nx - 1 + di, dj:ny - 1 + dj, dk:nz - 1 + dk]
    act = (cnt > 0) & (cnt < 8)
    del cnt
    I, J, K = np.nonzero(act)
    N = len(I)
    vid = np.full(act.shape, -1, dtype=np.int32)
    vid[I, J, K] = np.arange(N, dtype=np.int32)
    del act
    corners = np.array([(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)])
    cv = np.stack([d[I + a, J + b, K + c] for a, b, c in corners], axis=1).astype(np.float64)
    edges = [(i, j) for i in range(8) for j in range(i + 1, 8) if np.abs(corners[i] - corners[j]).sum() == 1]
    acc = np.zeros((N, 3))
    num = np.zeros(N)
    for i, j in edges:
        a, b = cv[:, i], cv[:, j]
        m = (a < 0) != (b < 0)
        t = np.where(m, a / np.where(m, a - b, 1), 0)
        p = corners[i][None, :] + (corners[j] - corners[i])[None, :] * t[:, None]
        acc += p * m[:, None]
        num += m
    V = (np.stack([I, J, K], 1) + acc / num[:, None]) * h + lo
    quads = []
    for ax in range(3):
        o1, o2 = (ax + 1) % 3, (ax + 2) % 3
        sl0 = [slice(None)] * 3
        sl1 = [slice(None)] * 3
        sl0[ax] = slice(0, d.shape[ax] - 1)
        sl1[ax] = slice(1, d.shape[ax])
        e = s[tuple(sl0)] != s[tuple(sl1)]
        P = np.stack(np.nonzero(e), 1)
        ok = (P[:, o1] >= 1) & (P[:, o2] >= 1) & (P[:, o1] <= d.shape[o1] - 2) & (P[:, o2] <= d.shape[o2] - 2)
        P = P[ok]
        il = s[tuple(sl0)][tuple(P.T)]

        def cell(d1, d2):
            Qc = P.copy()
            Qc[:, o1] -= d1
            Qc[:, o2] -= d2
            return vid[Qc[:, 0], Qc[:, 1], Qc[:, 2]]
        q = np.stack([cell(1, 1), cell(0, 1), cell(0, 0), cell(1, 0)], 1)
        q[~il] = q[~il][:, ::-1]
        quads.append(q)
    Q = np.concatenate(quads)
    Q = Q[(Q >= 0).all(1)]
    return V, Q


def edges_of(Q):
    E = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]])
    return np.concatenate([E, E[:, ::-1]])


def taubin(V, Q, it=4, lam=0.5, mu=-0.53, weight=None):
    E = edges_of(Q)
    deg = np.bincount(E[:, 0], minlength=len(V)).astype(float)
    deg[deg == 0] = 1
    w = 1.0 if weight is None else weight[:, None]
    for _ in range(it):
        for f in (lam, mu):
            acc = np.zeros_like(V)
            np.add.at(acc, E[:, 0], V[E[:, 1]])
            V = V + w * f * (acc / deg[:, None] - V)
    return V


def vertex_normals(V, Q):
    n = np.zeros_like(V)
    a, b, c, d = V[Q[:, 0]], V[Q[:, 1]], V[Q[:, 2]], V[Q[:, 3]]
    fn = np.cross(c - a, d - b)
    for i in range(4):
        np.add.at(n, Q[:, i], fn)
    l = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.maximum(l, 1e-12)


def _hash3(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = h & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def value_noise(P, scale, seed=0):
    p = np.asarray(P) * scale
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    out = 0.0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2])
                out = out + w * _hash3(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed)
    return out


def fbm(P, scale, octaves=3, seed=0):
    s, a, t, n = scale, 1.0, 0.0, 0.0
    for o in range(octaves):
        t += a * value_noise(P, s, seed + o)
        n += a
        s *= 2.03
        a *= 0.5
    return t / n


def warp(prim, c, R, scale):
    # A primitive built at the origin, then squashed by `scale` along its own axes, turned by R and moved to c. The
    # distance is a bound (scaled by the smallest factor), which is enough for blending and meshing.
    lo0, hi0, fn = prim
    c, R, sc = np.asarray(c, float), np.asarray(R, float), np.asarray(scale, float)
    ext = np.max(np.abs(np.stack([lo0, hi0])) * sc) * 1.05
    k = sc.min()

    def f(X, Y, Z):
        x, y, z = _local(X, Y, Z, c, R)
        return fn(x / sc[0], y / sc[1], z / sc[2]) * k
    return c - ext, c + ext, f


def frame_from(z_axis, y_hint=(0, -1, 0)):
    z = np.asarray(z_axis, float); z = z / np.linalg.norm(z)
    x = np.cross(y_hint, z); x = x / np.linalg.norm(x)
    y = np.cross(z, x)
    return np.stack([x, y, z], 1)
