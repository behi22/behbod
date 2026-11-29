"""The entry's finer pieces, each modelled at the size a visitor sees it: the hoodie and the bomber jacket hanging on
the coat hooks by their neck loops and the scarf on the last hook, the umbrella's hook by the door, the slatted shoe
bench with a pair of sneakers, the console desk under the holiday screen, the wall mailbox, the resume's clipboard, the
guestbook's lectern with its open book and pen, the succulent in its pot, and BH-22's charging dock."""
import math
import bmesh
from mathutils import Vector
from lib.core import zone, link, principled, box, cyl, tube, sphere, ring, plane, screen, tilt_obj, P
from lib.soft import (smooth as _smooth, catmull as _cr, ramp as _ramp, shell as _shell, slab as _slab, sweep as _sweep,
                      solid as _solid, lathe as _lathe, surface as _surface, quads as _quads)

HOOK_TIP = (0.11, 1.78)          # the coat hooks' tips (entry.py): out from the rail, up at the end


def materials(M):
    M['hoodie'] = principled('hoodie', (0.04, 0.055, 0.11), 0.92)
    M['hoodie_rib'] = principled('hoodie_rib', (0.03, 0.043, 0.09), 0.95)
    M['cord'] = principled('cord', (0.62, 0.62, 0.64), 0.8)
    M['bomber'] = principled('bomber', (0.115, 0.12, 0.075), 0.7)
    M['bomber_rib'] = principled('bomber_rib', (0.02, 0.021, 0.022), 0.9)
    M['zip'] = principled('zip', (0.16, 0.16, 0.17), 0.35, 0.8)
    M['wool'] = principled('wool', (0.8, 0.77, 0.7), 0.95)
    M['mailbox'] = principled('mailbox', (0.022, 0.024, 0.028), 0.5, 0.3)
    M['succ'] = principled('succ', (0.29, 0.45, 0.4), 0.5)
    M['succ_young'] = principled('succ_young', (0.4, 0.56, 0.44), 0.5)
    M['succ_tip'] = principled('succ_tip', (0.56, 0.33, 0.35), 0.5)
    M['pebble'] = principled('pebble', (0.64, 0.62, 0.58), 0.7)
    M['pebble_dark'] = principled('pebble_dark', (0.24, 0.23, 0.22), 0.7)
    M['sneaker'] = principled('sneaker', (0.82, 0.82, 0.8), 0.6)
    M['sneaker_grey'] = principled('sneaker_grey', (0.4, 0.41, 0.43), 0.6)
    M['sneaker_in'] = principled('sneaker_in', (0.05, 0.05, 0.055), 0.9)
    M['sole'] = principled('sole', (0.88, 0.86, 0.8), 0.7)
    M['rubber'] = principled('rubber', (0.03, 0.03, 0.03), 0.8)
    M['book_cover'] = principled('book_cover', (0.05, 0.09, 0.15), 0.6)
    M['ribbon'] = principled('ribbon', (0.55, 0.06, 0.07), 0.5)
    M['pen'] = principled('pen', (0.015, 0.015, 0.018), 0.25, 0.4)
    M['socket'] = principled('socket', (0.84, 0.84, 0.82), 0.4)


def _ss(x, e):
    return math.copysign(abs(x) ** e, x)



class Garment:
    """A top hanging front out from a hook by the loop inside its back neck: the neckline tilted (back high), the
    shoulders slumped from the neck, the body hanging straight with folds that fan out from the neck, a gathered rib
    at the hem. `stations` are (z, half width, half depth, back y, tilt) from the neckline down."""

    def __init__(self, hx, stations, rib_z, fold, seed, n=48):
        self.hx, self.st, self.rib_z, self.fold, self.seed, self.n = hx, stations, rib_z, fold, seed, n

    def params(self, s):
        return _cr(self.st, s)

    def point(self, s, t, folds=True):
        z, a, b, yb, tilt = self.params(s)
        c, sn = math.cos(t), math.sin(t)
        X, Y = _ss(c, 0.78), _ss(sn, 0.9)
        x, y = a * X, b * Y * (0.82 if Y < 0 else 1.0)
        yc = yb + 0.82 * b
        zz = z - tilt * Y
        if folds:
            d = self.folds(z, X, Y)
            nx, ny = c / a, sn / b
            L = math.hypot(nx, ny)
            x += nx / L * d
            y += ny / L * d
            if z < self.rib_z + 0.07:
                zz += 0.005 * math.sin(2 * t + self.seed) * _ramp(self.rib_z + 0.07 - z, 0, 0.05)
        return Vector((self.hx + x, yc + y, zz))

    def folds(self, z, X, Y):
        top = self.st[0][0]
        A = self.fold * _ramp(top - z, 0.05, 0.16) * (1 - 0.6 * _ramp(self.rib_z + 0.04 - z, 0, 0.03))
        k = top - z
        f = (0.6 * math.sin(3 * math.pi * X + 0.5 + self.seed + 2.4 * k) + 0.32 * math.sin(5 * math.pi * X + 1.3 - 3.1 * k + self.seed)
             + 0.18 * math.sin(8 * math.pi * X + 2.0 + 5.0 * k) + 0.22 * math.sin(2 * math.pi * X * (1 + 0.6 * k) + 3.1 * self.seed) * math.sin(7 * k + self.seed))
        # Held only at the neck, the chest falls into soft U folds under the collar, rising toward the shoulders.
        cowl = 0.35 * math.sin(2 * math.pi * (k + 0.09 * X * X) / 0.075) * _ramp(k, 0.04, 0.09) * (1 - _ramp(k, 0.2, 0.3)) * math.cos(X * math.pi / 2)
        return A * (f * (1 - 0.5 * _ramp(0.3 - k, 0, 0.12)) + cowl) * (max(0.0, Y) ** 0.7 + 0.3 * max(0.0, -Y) + 0.25)

    def rings(self, count):
        last = len(self.st) - 1
        ss = [last * (i / count) ** 1.25 for i in range(count + 1)]
        return [[self.point(s, 2 * math.pi * k / self.n) for k in range(self.n)] for s in ss], ss

    def front_y(self, x, z):
        # The body's front surface at (x, z), folds included, found on the ring at that height; None beside the body.
        lo, hi = 0.0, len(self.st) - 1.0
        for _ in range(30):
            mid = (lo + hi) / 2
            q = self.params(mid)
            if q[0] - q[4] > z:
                lo = mid
            else:
                hi = mid
        s = (lo + hi) / 2
        if abs(x - self.hx) > self.params(s)[1] * 0.97:
            return None
        best = None
        for k in range(1, 240):
            p = self.point(s, math.pi * k / 240)
            if best is None or abs(p.x - x) < abs(best.x - x):
                best = p
        return best.y

    def build(self, name, mats, count=56):
        rings, ss = self.rings(count)
        rib = lambda i: 1 if self.params(ss[i])[0] < self.rib_z else 0
        _surface(name, rings, mats, rib)
        # Inside the neck, a dark lining a little down, so a look into the opening finds cloth.
        neck = rings[0]
        c = sum(neck, Vector()) / len(neck)
        grid = [[c + (q - c) * k + Vector((0, 0, -0.025)) for q in neck + neck[:1]] for k in (0.02, 0.5, 0.86)]
        return _slab(name + '_inside', grid, mats[1], 0.002, lambda q: Vector((0, 0, 1)))

    def sleeve(self, name, side, path, radii, mats, cuff=0.055, n=24, flat=0.4, gap=0.004):
        # An empty sleeve hanging flat in front of the body's side: its spine through `path`, its half width through
        # `radii`, `flat` its depth to width; each ring is pushed forward until it clears the body's front by `gap`,
        # apart from the top, which starts full width inside the shoulder, so the sleeve comes out of it at a seam.
        pts = [_cr(path, (len(path) - 1) * i / 40) for i in range(41)]
        length = sum((Vector(pts[i + 1]) - Vector(pts[i])).length for i in range(40))
        rings, run, cuff_from = [], 0.0, None
        for i, p in enumerate(pts):
            u = i / 40
            if i:
                run += (Vector(pts[i]) - Vector(pts[i - 1])).length
            r = _cr(radii, (len(radii) - 1) * u)[0]
            in_cuff = run > length - cuff
            if in_cuff:
                cuff_from = i if cuff_from is None else cuff_from
                r *= 0.84
            elif u > 0.15:
                r *= (1 + 0.05 * math.sin(9 * u + side) - 0.13 * math.exp(-((u - 0.52) / 0.03) ** 2) - 0.08 * math.exp(-((u - 0.68) / 0.025) ** 2)
                      + 0.045 * math.exp(-((u - 0.85) / 0.04) ** 2))
            a, b = Vector(pts[max(0, i - 1)]), Vector(pts[min(40, i + 1)])
            t = (b - a).normalized()
            xa = Vector((1, 0, 0))
            xa = (xa - t * xa.dot(t)).normalized()
            ya = t.cross(xa).normalized()
            if ya.y < 0:
                ya = -ya
            ring = []
            twist = 0.25 * side * u
            for k in range(n):
                th = 2 * math.pi * k / n + twist
                fold = 0 if in_cuff else 0.07 * math.sin(3 * th + 6 * u + side) + 0.05 * math.sin(2 * th + 9 * u) + 0.03 * math.sin(5 * th - 4 * u)
                rr = r * (1 + fold)
                d = rr * flat * (0.7 + 0.3 * _ramp(u, 0.05, 0.4))
                ring.append(Vector(p) + xa * ((rr - d) * _ss(math.cos(th), 0.15) + d * math.cos(th)) + ya * math.sin(th) * d)
            if u > 0.05:
                fronts = [(self.front_y(q.x, q.z), q) for q in ring if q.y < p[1]]
                need = max([f + gap - q.y for f, q in fronts if f is not None] or [0]) * _ramp(u, 0.05, 0.42)
                if need > 0:
                    ring = [q + Vector((0, need, 0)) for q in ring]
            # The top runs just under the body's front, its inner side deeper, so the sleeve surfaces at a shallow
            # angle along a seam that runs down from the shoulder, its open top kept 5 mm inside the body.
            sink = 0.025 * (1 - _ramp(u, 0.1, 0.45))
            if sink > 0:
                xs = [side * (q.x - self.hx) for q in ring]
                xo, xi = max(xs), min(xs)
                ring = [q - Vector((0, sink * (xo - x) / (xo - xi), 0)) for q, x in zip(ring, xs)]
            tuck = 1 - _ramp(u, 0.04, 0.12)
            if tuck > 0:
                over = max([q.y - f + 0.005 for q in ring for f in [self.front_y(q.x, q.z)] if f is not None] or [0])
                if over > 0:
                    ring = [q - Vector((0, over * tuck, 0)) for q in ring]
            rings.append(ring)
        cf = cuff_from if cuff_from is not None else len(rings) - 2
        return _surface(name, rings, mats, lambda i: 1 if i >= cf else 0)


def hoodie(M, hx):
    # The back of the neck stands in front of the hook's tip, the hood over it; the body leans back toward the wall below.
    st = [(1.708, 0.072, 0.04, 0.128, 0.036), (1.664, 0.126, 0.043, 0.125, 0.03), (1.604, 0.184, 0.046, 0.112, 0.017),
          (1.546, 0.214, 0.05, 0.085, 0.006), (1.43, 0.222, 0.05, 0.05, 0.0), (1.22, 0.224, 0.05, 0.025, 0.0),
          (1.05, 0.22, 0.049, 0.02, 0.0), (1.036, 0.205, 0.045, 0.02, 0.0), (0.975, 0.203, 0.044, 0.02, 0.0)]
    g = Garment(hx, st, 1.042, 0.013, 0.4)
    mats = [M['hoodie'], M['hoodie_rib']]
    g.build('coat_hoodie', mats)
    for side in (-1, 1):
        g.sleeve(f'coat_hoodie_sleeve{side}', side,
                 [(hx + side * 0.13, 0.162, 1.59), (hx + side * 0.165, 0.15, 1.53), (hx + side * 0.198, 0.152, 1.42), (hx + side * 0.198, 0.127, 1.2), (hx + side * 0.19, 0.11, 0.99)],
                 [(0.032,), (0.042,), (0.05,), (0.046,), (0.04,)], mats, flat=0.36, gap=0.011)
    # Hung by its hood: the hood rises behind the neckline out of the shoulders, wide at the neck and narrowing up to
    # where the hook's tip, inside it, lifts it into a soft peak, drag folds running down from there.
    zc, zh = 1.712, 0.094

    def hood_at(x, y, zn):
        w = 0.106 - 0.026 * zn
        yc = 0.123 - 0.012 * zn
        zz = zc + zh * zn + 0.014 * max(0.0, zn) ** 3 * math.exp(-(x / 0.35) ** 2)
        xx = x * w
        dy = y * 0.05
        if y > 0:
            ang = math.atan2(x, 1.2 - zn)
            dy += 0.0035 * math.sin(5 * ang + 0.6) * _ramp(zn, -0.3, 0.3) * y
        return Vector((hx + xx, yc + dy, zz))

    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1.0)
    for v in bm.verts:
        v.co = hood_at(v.co.x, v.co.y, v.co.z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    _smooth(link('coat_hoodie_hood', bm, M['hoodie']))
    # The seam up the middle of the hood, over its peak.
    seam = []
    for i in range(25):
        zn = -0.25 + 1.25 * i / 24
        q = hood_at(0.0, max(0.0, 1 - zn * zn) ** 0.5, zn)
        seam.append((q.x, q.y + 0.0006, q.z + (0.0006 if zn > 0.9 else 0)))
    _sweep('coat_hoodie_hood_seam', seam, lambda u: 0.0022, M['hoodie_rib'], n=8)
    # The drawstrings hang from the neckline down the chest, taut over the folds' crests, with metal tips.
    for side, drop in ((-1, 0.27), (1, 0.235)):
        x0 = hx + side * 0.04
        front = []
        for i in range(61):
            z = 1.648 - drop * i / 60
            x = x0 + side * 0.006 * math.sin(i * 0.12)
            front.append((x, g.front_y(x, z), z))
        hull = []
        for q in front:
            while len(hull) >= 2 and hull[-1][1] <= hull[-2][1] + (q[1] - hull[-2][1]) * (hull[-1][2] - hull[-2][2]) / (q[2] - hull[-2][2]):
                hull.pop()
            hull.append(q)
        ys = []
        for x, _, z in front:
            k = next(j for j in range(1, len(hull)) if hull[j][2] <= z)
            a, b = hull[k - 1], hull[k]
            ys.append(a[1] + (b[1] - a[1]) * (z - a[2]) / (b[2] - a[2]))
        for _ in range(2):
            ys = [ys[0]] + [(ys[i - 1] + 2 * ys[i] + ys[i + 1]) / 4 for i in range(1, len(ys) - 1)] + [ys[-1]]
        path = [(x, max(y, f) + 0.009, z) for (x, f, z), y in zip(front, ys)][::2]
        _sweep(f'coat_hoodie_cord{side}', path, lambda u: 0.0034, M['cord'], n=8)
        e = path[-1]
        cyl(f'coat_hoodie_tip{side}', 0.0042, 0.022, (e[0], e[1], e[2] - 0.011), M['zip'], seg=10)
    # The pouch pocket: a raised panel with its slanted side openings rolled.
    grid = []
    for i in range(9):
        v = i / 8
        z = 1.07 + 0.165 * v
        hw = 0.152 - 0.04 * v
        row = []
        for k in range(15):
            x = hx + hw * (k / 7 - 1)
            row.append(Vector((x, g.front_y(x, z) + 0.0045, z)))
        grid.append(row)
    _slab('coat_hoodie_pocket', grid, M['hoodie'], 0.004, lambda p: Vector((0, 1, 0)))
    for side in (-1, 1):
        edge = [grid[i][0 if side < 0 else -1] + Vector((0, 0.0015, 0)) for i in range(1, 8)]
        _sweep(f'coat_hoodie_pocket_edge{side}', [tuple(p) for p in edge], lambda u: 0.0045, M['hoodie_rib'], n=8)
    return g


def bomber(M, hx):
    st = [(1.712, 0.07, 0.04, 0.131, 0.032), (1.668, 0.122, 0.044, 0.127, 0.026), (1.61, 0.172, 0.048, 0.113, 0.013),
          (1.556, 0.194, 0.053, 0.088, 0.004), (1.44, 0.2, 0.054, 0.05, 0.0), (1.26, 0.202, 0.054, 0.028, 0.0),
          (1.13, 0.2, 0.053, 0.022, 0.0), (1.118, 0.186, 0.048, 0.022, 0.0), (1.072, 0.184, 0.047, 0.022, 0.0)]
    g = Garment(hx, st, 1.124, 0.01, 1.7)
    mats = [M['bomber'], M['bomber_rib']]
    g.build('coat_bomber', mats)
    for side in (-1, 1):
        g.sleeve(f'coat_bomber_sleeve{side}', side,
                 [(hx + side * 0.12, 0.174, 1.6), (hx + side * 0.155, 0.162, 1.53), (hx + side * 0.168, 0.15, 1.43), (hx + side * 0.166, 0.128, 1.25), (hx + side * 0.158, 0.108, 1.075)],
                 [(0.028,), (0.034,), (0.043,), (0.039,), (0.036,)], mats, cuff=0.05, flat=0.44, gap=0.006)
    # The rib collar standing round the neckline, open at the zip.
    neck = [g.point(0, 2 * math.pi * k / g.n, folds=False) for k in range(g.n)]
    c = sum(neck, Vector()) / len(neck)
    rings = []
    for h, grow in ((-0.006, 1.0), (0.018, 1.03), (0.036, 1.06), (0.05, 1.08)):
        rings.append([c + (p - c) * grow + Vector((0, 0, h + 0.002 * math.sin(4 * k * 2 * math.pi / g.n))) for k, p in enumerate(neck)])
    _shell('coat_bomber_collar', rings[::-1], [M['bomber_rib']], 0.005)
    # The hang loop inside the collar's back, over the hook's tip, hidden behind the collar.
    tip_y, tip_z = HOOK_TIP
    _sweep('coat_bomber_loop', [_cr([(hx, 0.124, 1.77), (hx, 0.122, 1.79), (hx, tip_y + 0.002, tip_z + 0.0135), (hx, tip_y - 0.01, tip_z + 0.006), (hx, tip_y - 0.013, tip_z - 0.012)], 4 * i / 20) for i in range(21)],
           lambda u: 0.0036, M['bomber_rib'], n=8, flat=0.5)
    # The zip from the collar to the hem, its pull hanging near the top.
    z0 = neck[g.n // 4].z - 0.004
    grid = []
    for i in range(64):
        z = z0 - (z0 - 1.075) * i / 63
        row = []
        for k in range(3):
            x = hx + 0.0055 * (k - 1)
            row.append(Vector((x, g.front_y(x, z) + 0.0034, z)))
        grid.append(row)
    _slab('coat_bomber_zip', grid, M['zip'], 0.003, lambda p: Vector((0, 1, 0)))
    zt = neck[g.n // 4].z - 0.03
    box('coat_bomber_pull', (0.011, 0.003, 0.03), (hx, g.front_y(hx, zt) + 0.0062, zt - 0.012), M['zip'], bevel=0.0012)
    # Slanted welt pockets either side of the zip.
    for side in (-1, 1):
        grid = []
        for i in range(3):
            row = []
            for k in range(9):
                u = k / 8
                x = hx + side * (0.075 + 0.07 * u)
                z = 1.17 + 0.12 * u + 0.016 * (i / 2 - 0.5)
                x += side * 0.016 * (i / 2 - 0.5) * -0.5
                row.append(Vector((x, g.front_y(x, z) + 0.0035, z)))
            grid.append(row)
        _slab(f'coat_bomber_welt{side}', grid, M['bomber_rib'], 0.003, lambda p: Vector((0, 1, 0)))
    return g


def scarf(M, hx, x_clear):
    # A knit scarf folded over the hook's tip, gathered narrow where it hangs and opening down its two tails, ribbed,
    # its edges curling a little, fringed at both ends. Kept east of `x_clear`.
    w, th = 0.122, 0.01
    cx = max(hx, x_clear + w / 2 + 0.012)
    tip_y, tip_z = HOOK_TIP
    path = [(0.056, 1.21), (0.06, 1.42), (0.072, 1.62), (tip_y - 0.022, 1.735), (tip_y - 0.016, 1.79), (tip_y + 0.002, 1.807),
            (tip_y + 0.018, 1.79), (tip_y + 0.024, 1.74), (tip_y + 0.029, 1.6), (tip_y + 0.031, 1.4), (tip_y + 0.03, 1.13)]
    N, cols = 72, 17
    spine = [_cr(path, (len(path) - 1) * i / N) for i in range(N + 1)]
    rows = []
    for i, (y, z) in enumerate(spine):
        a, b = spine[max(0, i - 1)], spine[min(N, i + 1)]
        t = Vector((0, b[0] - a[0], b[1] - a[1])).normalized()
        nrm = Vector((0, -t.z, t.y))
        u = i / N
        gather = 1 - 0.38 * math.exp(-((u - 0.5) / 0.12) ** 2)
        lean = 0.012 * (u - 0.5) * 2
        row = []
        for side in (-1, 1):
            for k in range(cols):
                sk = k / (cols - 1) - 0.5
                rib = 0.0018 * math.cos(2 * math.pi * sk * 8) * gather
                curl = -0.009 * (2 * sk) ** 2 * gather
                x = cx + lean + sk * w * gather * (1 + 0.05 * math.sin(6 * u + 0.4))
                off = side * th / 2 + rib * side + curl
                row.append(Vector((x, y + nrm.y * off, z + nrm.z * off)))
        rows.append(row)
    # Its two faces and its edges as separate skins, so the bake gives each its own room in the lightmap.
    inner, outer, edges = [], [], []
    for i in range(N):
        a, b = rows[i], rows[i + 1]
        for k in range(cols - 1):
            inner.append((a[k], a[k + 1], b[k + 1], b[k]))
            outer.append((a[cols + k + 1], a[cols + k], b[cols + k], b[cols + k + 1]))
        for k0, k1 in ((0, cols), (cols - 1, 2 * cols - 1)):
            edges.append((a[k1], a[k0], b[k0], b[k1]))
    for r in (rows[0], rows[-1]):
        for k in range(cols - 1):
            edges.append((r[k], r[cols + k], r[cols + k + 1], r[k + 1]))
    _quads('coat_scarf', inner, M['wool'])
    _quads('coat_scarf_face', outer, M['wool'])
    _quads('coat_scarf_edge', edges, M['wool'])
    for end, (y, z), lean in (('a', spine[0], -0.012), ('b', spine[-1], 0.012)):
        for k in range(9):
            x = cx + lean + (k / 8 - 0.5) * w * 0.88
            sway = 0.003 * math.sin(k * 1.9)
            sphere(f'coat_scarf_knot_{end}{k}', 0.0036, (x, y, z - 0.004), M['wool'], sub=2)
            _sweep(f'coat_scarf_fringe_{end}{k}', [(x, y, z - 0.002), (x + sway, y + 0.0015, z - 0.022), (x + sway * 1.6, y + 0.002, z - 0.042 - 0.005 * math.sin(k))],
                   lambda u: 0.0024, M['wool'], n=6)
    return cx - w / 2


def umbrella_hook(M, x, z):
    # A brass hook by the door for the umbrella on rainy days (the umbrella itself is the page's, web/src/umbrella.js).
    cyl('umbrella_hook_rose', 0.017, 0.006, (x, 0.003, z), M['brass'], seg=24, axis='Y')
    tube('umbrella_hook', [(x, 0.004, z), (x, 0.03, z - 0.004), (x, 0.058, z - 0.003), (x, 0.07, z + 0.01), (x, 0.073, z + 0.03)], 0.0048, M['brass'])
    sphere('umbrella_hook_tip', 0.0065, (x, 0.073, z + 0.032), M['brass'], sub=2)


def console_desk(M, y0, y1, depth=0.4, top=0.78):
    # A walnut console under the holiday screen: a top with a softened edge, an apron with two drawers and brass
    # knobs, tapered legs on brass shoes, a low shelf with a few books.
    cy, L = (y0 + y1) / 2, y1 - y0
    box('hdesk_top', (depth, L, 0.03), (depth / 2, cy, top - 0.015), M['walnut'], bevel=0.008, seg=3)
    box('hdesk_apron', (depth - 0.05, L - 0.08, 0.085), (depth / 2 - 0.01, cy, top - 0.03 - 0.0425), M['walnut'], bevel=0.003)
    for i, dy in enumerate((-0.345, 0.345)):
        box(f'hdesk_drawer{i}', (0.008, 0.6, 0.066), (depth - 0.031, cy + dy, top - 0.072), M['walnut'], bevel=0.0025)
        cyl(f'hdesk_knob_stem{i}', 0.004, 0.012, (depth - 0.021, cy + dy, top - 0.072), M['brass'], seg=10, axis='X')
        sphere(f'hdesk_knob{i}', 0.011, (depth - 0.01, cy + dy, top - 0.072), M['brass'], sub=2, scale=(0.75, 1, 1))
    legs = [(0.045, y0 + 0.045), (depth - 0.06, y0 + 0.045), (0.045, y1 - 0.045), (depth - 0.06, y1 - 0.045)]
    for i, (lx, ly) in enumerate(legs):
        bm = bmesh.new()
        h0, h1 = 0.03, top - 0.03
        lo, hi = 0.0145, 0.022
        vs = [bm.verts.new(P((lx + sx * r, ly + sy * r, z))) for z, r in ((h0, lo), (h1, hi)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            bm.faces.new([vs[j] for j in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        link(f'hdesk_leg{i}', bm, M['walnut'])
        box(f'hdesk_shoe{i}', (0.031, 0.031, 0.03), (lx, ly, 0.015), M['brass'], bevel=0.002)
    box('hdesk_shelf', (depth - 0.105, L - 0.09, 0.02), (0.045 + (depth - 0.105) / 2, cy, 0.2), M['walnut'], bevel=0.003)
    zz = 0.21
    for i, (h, m, w) in enumerate(((0.035, 'book2', 0.25), (0.03, 'book4', 0.23), (0.028, 'book1', 0.21))):
        box(f'hdesk_book{i}', (0.17 - i * 0.01, w, h), (0.17, y1 - 0.26 + i * 0.008, zz + h / 2), M[m], bevel=0.003)
        zz += h
    return top


def wall_mailbox(M, x, z):
    # A black steel letterbox on the wall: a lid over the top, a brass flap over the slot, a framed door with its lock,
    # and a plate saying what it is for (painted by the page).
    w, d, h = 0.3, 0.12, 0.36
    box('mailbox', (w, d, h), (x, d / 2, z), M['mailbox'], bevel=0.006, seg=3)
    box('mailbox_lid', (w + 0.016, d + 0.008, 0.016), (x, (d + 0.008) / 2, z + h / 2 + 0.008), M['mailbox'], bevel=0.005, seg=3)
    cyl('mailbox_hinge', 0.004, w - 0.02, (x, 0.008, z + h / 2 + 0.002), M['steel'], seg=10, axis='X')
    box('mailbox_slot', (0.22, 0.004, 0.008), (x, d + 0.001, z + 0.125), M['black'])
    box('mailbox_flap', (0.226, 0.004, 0.044), (x, d + 0.003, z + 0.098), M['brass'], bevel=0.0015)
    cyl('mailbox_flap_lip', 0.0035, 0.1, (x, d + 0.007, z + 0.078), M['brass'], seg=10, axis='X')
    for name, size, loc in (('t', (0.25, 0.004, 0.006), (x, d + 0.002, z + 0.05)), ('b', (0.25, 0.004, 0.006), (x, d + 0.002, z - 0.16)),
                            ('l', (0.006, 0.004, 0.204), (x - 0.122, d + 0.002, z - 0.055)), ('r', (0.006, 0.004, 0.204), (x + 0.122, d + 0.002, z - 0.055))):
        box(f'mailbox_frame_{name}', size, loc, M['mailbox'], bevel=0.001)
    cyl('mailbox_lock', 0.0095, 0.006, (x + 0.095, d + 0.003, z - 0.128), M['brass'], seg=20, axis='Y')
    box('mailbox_keyhole', (0.0025, 0.002, 0.009), (x + 0.095, d + 0.0065, z - 0.128), M['black'])
    return d


def _taper_leg(name, x, y, z0, z1, lo, hi, mat):
    # A square leg narrowing to the floor.
    bm = bmesh.new()
    vs = [bm.verts.new(P((x + sx * r, y + sy * r, z))) for z, r in ((z0, lo), (z1, hi)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([vs[j] for j in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def _rslab_x(name, w, h, d, r, c, mat):
    # A board with rounded corners standing in the y-z plane, `d` thick along x, its middle at `c`.
    bm = bmesh.new()
    pts = []
    for qy, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for k in range(7):
            a = math.radians(a0 + 15 * k)
            pts.append((qy * (w / 2 - r) + r * math.cos(a), qz * (h / 2 - r) + r * math.sin(a)))
    back = [bm.verts.new(P((c[0] + d / 2, c[1] + py, c[2] + pz))) for py, pz in pts]
    front = [bm.verts.new(P((c[0] - d / 2, c[1] + py, c[2] + pz))) for py, pz in pts]
    bm.faces.new(back)
    bm.faces.new(front[::-1])
    n = len(pts)
    for k in range(n):
        j = (k + 1) % n
        bm.faces.new((back[k], back[j], front[j], front[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def _sneaker(name, M, x, y, z, yaw, side):
    # A low white sneaker, toe toward +y before `yaw`: a cupsole with a black outsole, a stitched-looking upper with a
    # grey toe cap and heel, its padded collar round the opening, a tongue and five laces.
    L = 0.27
    c, s = math.cos(yaw), math.sin(yaw)
    W = lambda u, v, w: (x + c * v - s * (u * L - L / 2), y + s * v + c * (u * L - L / 2), z + w)
    hw_pts = [(0.0, 0.004), (0.03, 0.027), (0.12, 0.037), (0.3, 0.035), (0.45, 0.032), (0.62, 0.042), (0.75, 0.046), (0.88, 0.041), (0.96, 0.027), (1.0, 0.006)]
    hw = lambda u: _cr([(p[1],) for p in hw_pts], min(8.999, max(0.0, _ui(hw_pts, u))))[0]
    lift = lambda u: 0.014 * max(0.0, (u - 0.8) / 0.2) ** 2
    us = [0.004 + 0.992 * i / 30 for i in range(31)]
    # The outsole and the midsole: rounded slabs following the outline.
    for part, z0, z1, mat, grow in (('out', 0.0, 0.006, M['rubber'], 1.0), ('mid', 0.005, 0.03, M['sole'], 1.0)):
        rings = []
        for u in us:
            h = (z1 - z0) - (0.006 * u if part == 'mid' else 0)
            ring_pts = []
            for k in range(16):
                a = 2 * math.pi * k / 16
                ring_pts.append(W(u, hw(u) * grow * _ss(math.cos(a), 0.4) * side, lift(u) + z0 + h / 2 + h / 2 * _ss(math.sin(a), 0.4)))
            rings.append(ring_pts)
        _solid(f'{name}_{part}', rings, [mat])
    top = lambda u: 0.03 - 0.006 * u + lift(u)
    H = lambda u: _cr([(0.068,), (0.074,), (0.071,), (0.066,), (0.058,), (0.046,), (0.03,), (0.012,)], 7 * u)[0]
    rings = []
    for u in us:
        pts = []
        for k in range(20):
            t = math.pi * k / 19
            pts.append(W(u, hw(u) * 0.95 * math.cos(t) * side, top(u) + H(u) * math.sin(t) ** 0.8))
        for k in range(1, 5):
            pts.append(W(u, hw(u) * 0.95 * (-1 + 2 * k / 5) * side, top(u) - 0.002))
        rings.append(pts)
    _solid(f'{name}_upper', rings, [M['sneaker'], M['sneaker_grey']], lambda i: 1 if us[i] > 0.8 or us[i] < 0.12 else 0)
    surf = lambda u, v: top(u) + H(u) * max(0.0, 1 - (v / (hw(u) * 0.95)) ** 2) ** 0.4
    # The opening at the heel, its padded collar, the tongue and the laces.
    grid = []
    for i in range(7):
        row = []
        for k in range(9):
            u = 0.17 + 0.17 * i / 6
            v = (k / 8 - 0.5) * 2 * hw(u) * 0.55 * math.sin(math.pi * (0.15 + 0.7 * i / 6)) ** 0.5
            row.append(Vector(W(u, v, surf(u, v) + 0.0015)))
        grid.append(row)
    _slab(f'{name}_opening', grid, M['sneaker_in'], 0.003, lambda p: Vector((0, 0, 1)))
    rim = []
    for k in range(25):
        a = 2 * math.pi * k / 24
        u = 0.255 + 0.09 * math.cos(a)
        v = hw(u) * 0.52 * math.sin(a)
        rim.append(W(u, v, surf(u, v) + 0.004))
    _sweep(f'{name}_collar', rim, lambda t: 0.0065, M['sneaker'], n=10, cap=False)
    grid = []
    for i in range(6):
        row = []
        for k in range(5):
            u = 0.36 + 0.3 * i / 5
            v = (k / 4 - 0.5) * 0.034
            row.append(Vector(W(u, v, surf(u, v) + 0.003)))
        grid.append(row)
    _slab(f'{name}_tongue', grid, M['sneaker_grey'], 0.003, lambda p: Vector((0, 0, 1)))
    for i in range(5):
        u = 0.42 + 0.05 * i
        lace = [W(u + 0.004 * math.sin(k), (k / 6 - 0.5) * 0.044, surf(u, (k / 6 - 0.5) * 0.044) + 0.0062) for k in range(7)]
        _sweep(f'{name}_lace{i}', lace, lambda t: 0.0022, M['cord'], n=6)


def _ui(pts, u):
    # The index position of u among the first members of `pts`, for Catmull-Rom by value.
    for i in range(len(pts) - 1):
        if u <= pts[i + 1][0]:
            return i + (u - pts[i][0]) / (pts[i + 1][0] - pts[i][0])
    return len(pts) - 1.0


def shoe_bench(M, x0, x1, soft, depth=0.38, seat=0.45):
    # A slatted oak bench on walnut legs and rails, a slatted shelf below with his sneakers on it.
    cx = (x0 + x1) / 2
    # The back legs stand clear of the skirting board (2 cm deep, 8 cm high).
    legs = [(x0 + 0.035, 0.045), (x1 - 0.035, 0.045), (x0 + 0.035, depth - 0.035), (x1 - 0.035, depth - 0.035)]
    for i, (lx, ly) in enumerate(legs):
        _taper_leg(f'shoebench_leg{i}', lx, ly, 0.0, seat - 0.03, 0.016, 0.02, M['walnut'])
    for name, size, loc in (('front', (x1 - x0 - 0.11, 0.02, 0.035), (cx, depth - 0.035, seat - 0.0475)), ('back', (x1 - x0 - 0.11, 0.02, 0.035), (cx, 0.045, seat - 0.0475)),
                            ('end0', (0.02, depth - 0.11, 0.035), (x0 + 0.035, depth / 2, seat - 0.0475)), ('end1', (0.02, depth - 0.11, 0.035), (x1 - 0.035, depth / 2, seat - 0.0475)),
                            ('low0', (0.02, depth - 0.11, 0.02), (x0 + 0.035, depth / 2, 0.08)), ('low1', (0.02, depth - 0.11, 0.02), (x1 - 0.035, depth / 2, 0.08))):
        box(f'shoebench_rail_{name}', size, loc, M['walnut'], bevel=0.003)
    n, w, gap = 6, 0.048, 0.01
    y0 = (depth - (n * w + (n - 1) * gap)) / 2
    for i in range(n):
        box(f'shoebench_slat{i}', (x1 - x0, w, 0.03), (cx, y0 + w / 2 + i * (w + gap), seat - 0.015), M['oak'], bevel=0.004)
    n2 = 5
    y2 = (depth - (n2 * 0.05 + (n2 - 1) * 0.012)) / 2
    for i in range(n2):
        box(f'shoebench_low_slat{i}', (x1 - x0 - 0.07, 0.05, 0.018), (cx, y2 + 0.025 + i * 0.062, 0.099), M['oak'], bevel=0.003)
    with zone(soft, px=1024, samples=2):
        for side, sx, yaw in ((-1, cx - 0.17, 0.06), (1, cx - 0.055, -0.04)):
            _sneaker(f'sneaker{side}', M, sx, depth / 2 + 0.005, 0.108, yaw, side)


def clipboard(M, wx, y, z):
    # The resume on an oak clipboard hung on the wall facing west: the board, two sheets under the top one, the top
    # sheet (the page's canvas, screen_resume) and a steel lever clip holding them.
    _rslab_x('clipboard', 0.24, 0.33, 0.016, 0.014, (wx - 0.008, y, z), M['oak'])
    for i, (dy, dz, rot) in enumerate(((0.004, -0.004, 0.022), (-0.003, -0.002, -0.014))):
        o = box(f'clipboard_sheet{i}', (0.0012, 0.205, 0.276), (wx - 0.0166 - 0.0012 * i, y + dy, z - 0.008 + dz), M['paper'])
        for v in o.data.vertices:
            py, pz = v.co.y - y, v.co.z - (z - 0.008)
            v.co.y, v.co.z = y + py * math.cos(rot) - pz * math.sin(rot), z - 0.008 + py * math.sin(rot) + pz * math.cos(rot)
    fx = wx - 0.0166 - 0.0012 * 2 - 0.0004
    plane('screen_resume', 0.2, 0.27, (fx, y, z - 0.01), M['paper'], '-X')
    screen('resume', (fx, y, z - 0.01), 0.2, 0.27)
    box('clipboard_clip', (0.004, 0.11, 0.032), (wx - 0.018, y, z + 0.146), M['steel'], bevel=0.0012)
    box('clipboard_jaw', (0.006, 0.092, 0.024), (fx - 0.003, y, z + 0.124), M['steel'], bevel=0.0015)
    bail = [(wx - 0.021, y - 0.044, z + 0.15)] + [(wx - 0.021 - 0.024 * math.sin(math.pi * k / 10), y - 0.044 + 0.088 * k / 10, z + 0.15 + 0.022 * math.sin(math.pi * k / 10)) for k in range(1, 10)] + [(wx - 0.021, y + 0.044, z + 0.15)]
    tube('clipboard_lever', bail, 0.0026, M['steel'])
    for s in (-1, 1):
        cyl(f'clipboard_rivet{s}', 0.0042, 0.006, (wx - 0.02, y + s * 0.044, z + 0.15), M['steel'], seg=12, axis='X')
    return z - 0.165, z + 0.165


def lectern(M, gx, gy, tilt=18):
    # The guestbook's lectern: a round steel foot and post, a walnut board leaning toward the hall with a ledge along
    # its low edge, the open book resting on the ledge (cloth covers, page blocks, the pages, a red ribbon) and a pen
    # standing in a brass holder beside it. Built flat about the pivot, then leant over.
    cyl('guest_foot', 0.17, 0.016, (gx, gy, 0.008), M['black'], seg=40)
    cyl('guest_foot_cap', 0.05, 0.014, (gx, gy, 0.023), M['black'], seg=28)
    cyl('guest_stand', 0.022, 0.92, (gx, gy, 0.49), M['black'], seg=20)
    cyl('guest_collar', 0.034, 0.032, (gx, gy, 0.95), M['black'], seg=24)
    piv = (gx, gy, 0.985)
    top = 0.985 + 0.012
    parts = [box('guest_desk', (0.34, 0.52, 0.024), piv, M['walnut'], bevel=0.006, seg=3),
             box('guest_lip', (0.014, 0.52, 0.022), (gx + 0.163, gy, top + 0.011), M['walnut'], bevel=0.003)]
    bx, by = gx + 0.156 - 0.13, gy - 0.05
    for s in (-1, 1):
        parts.append(box(f'guest_cover{s}', (0.26, 0.186, 0.004), (bx, by + s * 0.093, top + 0.002), M['book_cover'], bevel=0.0012))
    page = lambda d: 0.011 + 0.006 * math.sin(math.pi * min(1.0, d / 0.18)) - 0.007 * math.exp(-(d / 0.014) ** 2)
    for s in (-1, 1):
        grid = []
        for i in range(9):
            row = []
            for k in range(13):
                d = 0.004 + 0.174 * k / 12
                row.append(Vector((bx - 0.125 + 0.25 * i / 8, by + s * d, top + 0.004 + page(d))))
            grid.append(row)
        parts.append(_slab(f'guest_pages{s}', grid, M['paper'], 0.0115, lambda p: Vector((0, 0, 1))))
    # The pages' canvas over both page blocks, read from the hall: left to right runs north, up runs west.
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    rows = []
    for i in range(9):
        row = []
        for k in range(25):
            yy = -0.178 + 0.356 * k / 24
            row.append(bm.verts.new(P((bx + 0.125 - 0.25 * i / 8, by + yy, top + 0.004 + page(abs(yy)) + 0.0008))))
        rows.append(row)
    for i in range(8):
        for k in range(24):
            f = bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]))
            for lp, (ii, kk) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                lp[uv].uv = (kk / 24, ii / 8)
    sp = link('screen_guestbook', bm, M['paper'], 'emit')
    parts.append(sp)
    on = lambda px, d: (px, by + d, top + 0.004 + page(d) + 0.0032)
    ribbon = [on(bx - 0.125, 0.006), on(bx - 0.06, 0.018), on(bx + 0.02, 0.03), on(bx + 0.1, 0.036),
              (gx + 0.164, by + 0.038, top + 0.027), (gx + 0.1748, by + 0.039, top + 0.021), (gx + 0.176, by + 0.04, top - 0.01), (gx + 0.1765, by + 0.04, top - 0.045)]
    rp = [_cr(ribbon, 7 * i / 40) for i in range(41)]
    grid = [[Vector(p) + Vector((0, -0.0035, 0)), Vector(p) + Vector((0, 0.0035, 0))] for p in rp]
    parts.append(_slab('guest_ribbon', grid, M['ribbon'], 0.0012, lambda p: Vector((0, 0, 1))))
    # The pen in its holder at the board's north end, leaning back.
    hx, hy = gx + 0.04, gy + 0.2
    parts.append(cyl('guest_pen_base', 0.024, 0.01, (hx, hy, top + 0.005), M['brass'], seg=28))
    parts.append(cyl('guest_pen_socket', 0.0085, 0.028, (hx, hy, top + 0.022), M['brass'], seg=18))
    a = math.radians(28)
    pen = [(hx - math.sin(a) * t, hy, top + 0.014 + math.cos(a) * t) for t in (0.0, 0.03, 0.09, 0.13)]
    parts.append(_sweep('guest_pen', pen, lambda u: 0.0055 if u < 0.9 else 0.0055 - 0.004 * (u - 0.9) / 0.1, M['pen'], n=14))
    ct = (hx - math.sin(a) * 0.115, hy, top + 0.014 + math.cos(a) * 0.115)
    parts.append(_sweep('guest_pen_band', [(ct[0] + math.sin(a) * 0.004, hy, ct[2] - math.cos(a) * 0.004), (ct[0] - math.sin(a) * 0.004, hy, ct[2] + math.cos(a) * 0.004)],
                        lambda u: 0.0059, M['brass'], n=14))
    for o in parts:
        tilt_obj(o, piv, tilt, axis='Y')
    from mathutils import Matrix
    c = Vector(piv) + Matrix.Rotation(math.radians(tilt), 3, 'Y') @ (Vector((bx, by, top + 0.016)) - Vector(piv))
    screen('guestbook', tuple(c), 0.356, 0.25, normal='+Z')
    return 0.17, 0.26


def succulent(M, x, y):
    # A big echeveria in a terracotta pot: a rolled rim, soil, a few pebbles, and a rosette of plump pointed leaves in
    # layers, blue-green, the young ones paler, every tip blushing red.
    prof = [(0.0, 0.0), (0.158, 0.0), (0.166, 0.012), (0.186, 0.37), (0.192, 0.392), (0.211, 0.398), (0.219, 0.414), (0.212, 0.43),
            (0.198, 0.434), (0.189, 0.424), (0.184, 0.395), (0.18, 0.375)]
    _lathe('entry_succ_pot', prof, (x, y, 0), [M['pot']], seg=56)
    soil = [(0.181, 0.38), (0.14, 0.388), (0.08, 0.393), (0.0, 0.395)]
    _lathe('entry_succ_soil', soil, (x, y, 0), [M['soil']], seg=40)
    rnd = __import__('random').Random(22)
    for i in range(18):
        a = rnd.uniform(0, 2 * math.pi)
        r = rnd.uniform(0.125, 0.168)
        s = rnd.uniform(0.009, 0.016)
        sphere(f'entry_succ_pebble{i}', s, (x + r * math.cos(a), y + r * math.sin(a), 0.39 + s * 0.35), M['pebble' if i % 3 else 'pebble_dark'], sub=2,
               scale=(1.3, 1.0, 0.62), rot=(0, 0, a))
    layers = [(9, 0.2, 12, 0.07, 0.0), (9, 0.172, 27, 0.054, 0.02), (8, 0.14, 43, 0.037, 0.038), (7, 0.105, 59, 0.021, 0.054), (5, 0.066, 74, 0.008, 0.068)]
    k = 0
    for li, (n, L, elev, r0, dz) in enumerate(layers):
        for j in range(n):
            az = math.radians(137.5 * k + 11 * li)
            k += 1
            e = math.radians(elev)
            d = Vector((math.cos(az), math.sin(az), 0))
            side = Vector((-math.sin(az), math.cos(az), 0))
            base = Vector((x, y, 0.397 + dz)) + d * r0
            W, T = 0.38 * L, 0.18 * L
            spine = [base + d * (L * s * math.cos(e)) + Vector((0, 0, L * s * math.sin(e) + 0.2 * L * s * s)) for s in (i / 17 for i in range(18))]
            rings = []
            for i, p in enumerate(spine):
                s = i / 17
                a_, b_ = spine[max(0, i - 1)], spine[min(17, i + 1)]
                t = (b_ - a_).normalized()
                nrm = t.cross(side).normalized()
                if nrm.z < 0:
                    nrm = -nrm
                w = W * 1.9 * max(s, 0.02) ** 0.55 * (1 - s) ** 0.62 + 0.004
                th = T * (1 - 0.7 * s) + 0.002
                pts = []
                for q in range(12):
                    ang = 2 * math.pi * q / 12
                    cx_, sz = math.cos(ang), math.sin(ang)
                    lift = (0.5 if sz > 0 else 1.0) * sz * th - 0.22 * th * cx_ * cx_ * (1 if sz > 0 else 0)
                    pts.append(p + side * (w * cx_) + nrm * lift)
                rings.append(pts)
            mat = M['succ_young'] if li >= 3 else M['succ']
            _solid(f'entry_succ_leaf{li}_{j}', rings, [mat, M['succ_tip']], lambda i: 1 if i >= 15 else 0)
    return 0.22, 0.6


def charging_dock(M, E, dx, dy, wall_x=0.0):
    # BH-22's dock: a soft-edged puck with a darker pad, the teal ring, two brass contacts under where it parks, a
    # tower on its back edge with a green status light, and the cable run tidily to a socket on the west wall.
    _lathe('bh_dock', [(0.0, 0.0), (0.304, 0.0), (0.316, 0.005), (0.321, 0.018), (0.315, 0.031), (0.302, 0.037), (0.27, 0.0385), (0.0, 0.0385)], (dx, dy, 0), [M['black']], seg=64)
    _lathe('bh_dock_pad', [(0.256, 0.0384), (0.256, 0.0396), (0.0, 0.0396)], (dx, dy, 0), [M['matte']], seg=56)
    ring('bh_dock_ring', 0.268, 0.291, 0.0384, 0.0402, (dx, dy, 0), E['rgb_teal'], seg=72, kind='emit')
    for s in (-1, 1):
        box(f'bh_dock_contact{s}', (0.1, 0.016, 0.003), (dx + 0.02, dy + s * 0.045, 0.041), M['brass'], bevel=0.001)
    tx = dx - 0.33
    box('bh_dock_post', (0.08, 0.13, 0.46), (tx, dy, 0.23), M['black'], bevel=0.025, seg=3)
    box('bh_dock_face', (0.004, 0.09, 0.36), (tx + 0.041, dy, 0.25), M['matte'], bevel=0.0015)
    box('bh_dock_led', (0.004, 0.05, 0.12), (tx + 0.044, dy, 0.24), E['rgb_teal'], kind='emit')
    cyl('bh_dock_status', 0.0065, 0.004, (tx + 0.045, dy, 0.42), E['led_green'], seg=16, axis='X', kind='emit')
    plug = (wall_x + 0.003, dy + 0.06, 0.3)
    box('bh_dock_socket', (0.006, 0.076, 0.116), plug, M['socket'], bevel=0.002)
    for s in (-1, 1):
        cyl(f'bh_dock_socket_hole{s}', 0.0035, 0.002, (wall_x + 0.0065, dy + 0.06 + s * 0.012, 0.325), M['black'], seg=10, axis='X')
    box('bh_dock_plug', (0.022, 0.03, 0.04), (wall_x + 0.017, dy + 0.06, 0.28), M['black'], bevel=0.004)
    r = 0.0035
    # Down the wall, over the skirting board (2 cm deep, 8 cm high), down its face and along the floor to the tower.
    cable = [(wall_x + 0.017, dy + 0.06, 0.258), (wall_x + 0.012, dy + 0.06, 0.2), (wall_x + 0.0045, dy + 0.06, 0.14), (wall_x + 0.0045, dy + 0.06, 0.1),
             (wall_x + 0.012, dy + 0.06, 0.09), (wall_x + 0.026, dy + 0.06, 0.086), (wall_x + 0.028, dy + 0.06, 0.07), (wall_x + 0.028, dy + 0.06, 0.02), (wall_x + 0.036, dy + 0.058, r),
             (wall_x + 0.07, dy + 0.045, r), (tx - 0.08, dy + 0.02, r), (tx - 0.05, dy, r), (tx - 0.04, dy, 0.03)]
    _sweep('bh_dock_cable', [_cr(cable, 12 * i / 72) for i in range(73)], lambda u: r, M['black'], n=8)
    for i, z in enumerate((0.13, 0.21)):
        box(f'bh_dock_cable_clip{i}', (0.006, 0.014, 0.008), (wall_x + 0.006, dy + 0.06, z), M['socket'], bevel=0.001)
    return tx
