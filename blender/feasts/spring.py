"""Nowruz's own things: the seven that begin with the letter sin (sabzeh, samanu, senjed, sir, sib, somaq, serkeh), and
the mirror, painted eggs, coins, hyacinth and goldfish that go with them. Each stands on z = 0 round its own middle."""
import math, random
from mathutils import Vector, Matrix
from .kit import part, lathe, ball, tube, rounded_box, place, material, drift, smooth_path, PICTURES, TAU
from . import ware
from .ware import BRASS, CLEAR, GOLD, khatam, walnut

RIBBON = (0.008, 0.20, 0.055)


def each(colours):
    """Paint for a part from a list, one colour a corner in the order they were made."""
    rest = iter(colours)
    return lambda p: next(rest)


def skins(v, f):
    """A leaf, petal or fin from one sheet of squares: each side a face of its own, a tenth of a millimetre apart, square to
    the sheet. Wider, and a low eye looks in between them."""
    v, out_way = [Vector(p) for p in v], [Vector() for _ in v]
    for a, b, c, d in f:
        across = (v[c] - v[a]).cross(v[d] - v[b])
        for i in (a, b, c, d):
            out_way[i] += across
    m = len(v)
    return v + [p - w.normalized() * 0.0001 for p, w in zip(v, out_way)], f + [tuple(i + m for i in reversed(q)) for q in f]


def satin(name, path, width, side, thick=0.0006):
    """A green ribbon along points, a gold thread woven along both its edges. `width` one number for each point."""
    v, f, c, n = [], [], [], len(path)
    gold = tuple(k * 0.9 for k in GOLD)
    bands = ((-1, -0.84, gold), (-0.84, 0.84, RIBBON), (0.84, 1, gold))
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(n - 1, i + 1)]) - Vector(path[max(0, i - 1)])).normalized()
        s = side(i) if callable(side) else Vector(side)
        s = (s - t * s.dot(t)).normalized()
        up = t.cross(s) * thick / 2
        for a, b, tone in bands:
            for face in (1, -1):
                v += [p + s * a * width[i] / 2 + up * face, p + s * b * width[i] / 2 + up * face]
                c += [tone] * 2
    row = len(v) // n
    for i in range(n - 1):
        a, b = i * row, (i + 1) * row
        for k in (0, 4, 8):
            f += [(a + k, b + k, b + k + 1, a + k + 1), (a + k + 3, b + k + 3, b + k + 2, a + k + 2)]
        # Its edges and ends are closed, so that no eye looks in between its faces.
        f += [(a + 2, b + 2, b, a), (a + 9, b + 9, b + 11, a + 11)]
    for k in (0, 4, 8):
        f += [(k, k + 1, k + 3, k + 2), tuple((n - 1) * row + k + j for j in (2, 3, 1, 0))]
    return ware.part(name, v, f, each(c), layer='small', gloss=0.6, crease=60, closed=False)


def blade(path, width, side, thick=0.0002):
    """A flat strip along points, both faces drawn. `width` one number for each point, `side` the way across it."""
    v, f, n = [], [], len(path)
    for i, p in enumerate(path):
        p = Vector(p)
        t = (Vector(path[min(n - 1, i + 1)]) - Vector(path[max(0, i - 1)])).normalized()
        s = (side - t * side.dot(t)).normalized()
        up = t.cross(s) * thick / 2
        for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            v.append(p + s * a * width[i] / 2 + up * b)
    for i in range(n - 1):
        a, b = i * 4, i * 4 + 4
        f += [(a, b, b + 1, a + 1), (a + 2, b + 2, b + 3, a + 3)]
    return v, f


# ---------------------------------------------------------------- sabzeh
def sabzeh(name, rnd, r=0.070, h=0.105, blades=430):
    """Wheat sprouts, thick as grass, drawn in by a green ribbon tied in a bow, out of the mat of seeds they grew from."""
    out, mat = [], [(0, 0.010), (r * 0.7, 0.009), (r * 0.98, 0.004), (r, 0.0)]

    def ground(q):
        (a, u), (b, w) = next(p for p in zip(mat, mat[1:]) if q <= p[1][0])
        return u + (w - u) * (q - a) / (b - a)
    v, f = lathe(mat, 30, lambda a, q, z: (q, z + 0.0012 * math.sin(a * 23) * math.sin(q * 900)))
    out.append(part(name, v, f, lambda p: tuple(c * (0.75 + 0.5 * abs(math.sin(p[0] * 1900) * math.sin(p[1] * 1700))) for c in (0.40, 0.29, 0.12)), layer='small', closed=False, crease=180))
    waist, z0 = 0.80, h * 0.40
    verts, faces, colour = [], [], []
    for i in range(blades):
        q = r * 0.95 * math.sqrt((i + 0.5) / blades)
        a = i * 2.39996 + rnd.uniform(-0.2, 0.2)
        d = Vector((math.cos(a), math.sin(a), 0))
        tall = h * rnd.uniform(0.80, 1.08) * (1.04 - 0.16 * (q / r) ** 2)
        lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.006
        at = lambda k, z: d * q * k + Vector((0, 0, z))
        # Straight up through the ribbon, or a short blade would lean out through it.
        path = [at(1, ground(q) - 0.0022), at(waist, z0 - 0.0085), at(waist, z0 + 0.0085), at(waist + 0.16, max(tall * 0.74, z0 + 0.014)) + lean * 0.4, at(waist + 0.46, tall) + lean]
        turn = Vector((math.cos(a + rnd.uniform(0, 3)), math.sin(a + rnd.uniform(0, 3)), 0))
        w = rnd.uniform(0.0026, 0.0036)
        v, f = blade(path, [w * 0.7, w * 0.75, w, w * 0.85, w * 0.12], turn)
        n = len(verts)
        verts += v
        faces += [tuple(k + n for k in q4) for q4 in f]
        tone = rnd.uniform(0.8, 1.2)
        for lvl in ((0.58, 0.56, 0.30), (0.30, 0.45, 0.12), (0.10, 0.34, 0.035), (0.085, 0.33, 0.028), (0.16, 0.42, 0.045)):
            colour += [tuple(c * tone for c in lvl)] * 4
    out.append(part(name, verts, faces, each(colour), layer='small', gloss=0.25, crease=180, closed=False))
    # The seeds, thickest where the mat shows, round its rim.
    own = random.Random(5)
    for i in range(150):
        a, q = i * 2.39996, r * (0.70 + 0.27 * math.sqrt((i + 0.5) / 150))
        v, f = ball(0.0032, 0.0016, 0.0013, 6, 4)
        out += place([part(name, v, f, drift(own, (0.52, 0.34, 0.12), 0.18), layer='small', gloss=0.3, crease=180)], (q * math.cos(a), q * math.sin(a), ground(q) + 0.0006), (0, 0.17, own.uniform(0, TAU)))
    # The ribbon round its waist, then the bow at +x: two loops, a knot, and two tails out over the dish's edge.
    rr = r * waist * 0.97 + 0.0018
    ring = [(rr * math.cos(TAU * k / 44), rr * math.sin(TAU * k / 44), z0 + 0.0007 * math.sin(TAU * k / 44 * 5)) for k in range(45)]
    out.append(satin(name, ring, [0.015] * 45, (0, 0, 1)))
    kx = rr + 0.0035
    for s in (-1, 1):
        loop = smooth_path([(kx, 0, z0), (kx + 0.006, s * 0.016, z0 + 0.012), (kx + 0.004, s * 0.034, z0 + 0.013), (kx + 0.002, s * 0.036, z0 + 0.002), (kx + 0.008, s * 0.018, z0 - 0.002), (kx + 0.001, 0, z0)], 27)
        # Its width leans out of the loop's own turn all the way round, so that it opens like a cup and nowhere folds.
        def lean(i, loop=loop):
            t = (Vector(loop[min(26, i + 1)]) - Vector(loop[max(0, i - 1)])).normalized()
            return Vector((0.80, 0, 0)) + Vector((1, 0, 0)).cross(t) * 0.60 * s
        out.append(satin(name, loop, [0.006 + 0.008 * math.sin(math.pi * i / 26) for i in range(27)], lean))
        tail = smooth_path([(kx, 0, z0), (kx + 0.008, s * 0.009, z0 - 0.007), (kx + 0.020, s * 0.016, z0 - 0.013), (kx + 0.0335, s * 0.020, z0 - 0.0185), (kx + 0.0405, s * 0.0225, z0 - 0.0255), (kx + 0.0435, s * 0.025, z0 - 0.0400)], 20)
        out.append(satin(name, tail, [0.007 + 0.0004 * i for i in range(20)], (0, 1, 0.12 * s)))
    v, f = rounded_box(0.007, 0.010, 0.012, 0.0028, 3)
    out += place([part(name, v, f, tuple(c * 0.85 for c in RIBBON), layer='small', gloss=0.6)], (kx + 0.0005, 0, z0 - 0.006))
    return out


# ---------------------------------------------------------------- the others that begin with sin
def samanu(name, r, z):
    """The thick brown wheat pudding, stirred into a spiral, with almonds and pistachios on it."""
    def swirl(a, q, h):
        return q, h + 0.0014 * math.sin(a + q * 420) * min(1, q / 0.010) * min(1, (r - q) / 0.006)
    prof = [(0, z + 0.004)] + [(r * i / 22, z + 0.004 * (1 - (i / 22) ** 2)) for i in range(1, 23)]
    v, f = lathe(prof, 60, swirl)
    out = [ware.part(name, v, f, lambda p: tuple(c * (0.86 + 0.24 * math.sin(math.atan2(p[1], p[0]) + math.hypot(p[0], p[1]) * 420)) for c in (0.155, 0.052, 0.016)), layer='small', gloss=0.42, crease=180, closed=False)]
    for k in range(6):
        a = TAU * k / 6
        v, f = ball(0.0092, 0.0048, 0.0026, 16, 10, lambda p: (p[0], p[1] * (1 - 0.5 * max(0, p[0] / 0.0092) ** 1.5), p[2]))
        almond = lambda p: tuple(c * (1 - 0.10 * abs(math.sin(p[1] * 2600))) for c in (0.80, 0.62, 0.38))
        out += place([ware.part(name, v, f, almond, layer='small', gloss=0.3, crease=180)], (r * 0.54 * math.cos(a), r * 0.54 * math.sin(a), z + 0.0046), (0, 0, a))
        # A pistachio: green, its thin violet skin left on one side.
        v, f = ball(0.0050, 0.0028, 0.0024, 12, 8)
        nut = lambda p: (0.20, 0.33, 0.055) if p[1] > -0.0008 else (0.22, 0.12, 0.10)
        out += place([ware.part(name, v, f, nut, layer='small', gloss=0.25, crease=180)], (r * 0.23 * math.cos(a + 0.52), r * 0.23 * math.sin(a + 0.52), z + 0.0058), (0, 0, a + 0.52))
    return out


def senjed(name, rnd):
    """One oleaster fruit: a small dusty date, orange brown, with the stub of its stalk."""
    c = drift(rnd, rnd.choice(['#b5713a', '#a55f2c', '#bf8148']), 0.12)
    a, b = 0.0118 * rnd.uniform(0.9, 1.08), 0.0072 * rnd.uniform(0.92, 1.06)
    v, f = ball(b, b, a, 12, 8)
    out = [ware.part(name, v, f, lambda p: tuple(k * (0.80 + 0.40 * abs(math.sin(p[0] * 2300 + p[2] * 900) * math.sin(p[1] * 2100 - p[2] * 700))) for k in c), layer='small', gloss=0.18, crease=180)]
    v, f = tube([(0, 0, a * 0.97), (0.0004, 0, a + 0.0022)], [0.0010, 0.0007], seg=5)
    out.append(part(name, v, f, (0.10, 0.05, 0.02), layer='small'))
    return out


def _garlic(cloves):
    """Paper white with purple veins, darker where one clove folds against the next."""
    def skin(g):
        a = g.angle()
        vein = g.noise(16, 4, at=g.vec(g.math('MULTIPLY', a, 5.0), g.math('MULTIPLY', g.z, 12.0)))
        base = g.mix(g.step(vein, 0.35, 0.62), (0.50, 0.44, 0.35), (0.64, 0.59, 0.50))
        fold = g.math('ABSOLUTE', g.math('SINE', g.math('MULTIPLY', g.math('ADD', a, g.math('MULTIPLY', g.z, 8.0)), cloves / 2)))
        low = g.step(g.z, 0.030, 0.022)
        c = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', g.step(vein, 0.50, 0.66), g.step(g.z, 0.030, 0.006)), 0.75), base, (0.33, 0.11, 0.22))
        c = g.mix(g.math('MULTIPLY', g.math('MULTIPLY', g.step(fold, 0.30, 0.02), low), 0.65), c, (0.26, 0.17, 0.11))
        return g.mix(g.step(g.z, 0.036, 0.047), c, (0.42, 0.31, 0.17))
    return skin


def garlic(name, seed=0, r=0.0235):
    """A head of garlic: its cloves bulging under papery skin that twists up into a dry neck, short dry roots beneath."""
    rnd = random.Random(seed)
    cloves, seg = rnd.choice((8, 9, 10)), 72
    prof = [(0, 0.0012), (0.006, 0.0004), (0.0125, 0.0010), (0.0165, 0.0030), (0.0195, 0.0055), (0.0222, 0.0095), (r, 0.0135), (0.0232, 0.0165), (0.0222, 0.0195), (0.0197, 0.0227), (0.0165, 0.0255), (0.0130, 0.0280), (0.0100, 0.0305), (0.0078, 0.0332), (0.0062, 0.0360), (0.0052, 0.0394), (0.0046, 0.0430), (0.0043, 0.0465), (0.0042, 0.0500), (0.0048, 0.0535), (0.0020, 0.0525), (0, 0.0515)]
    k = r / 0.0235

    def bulge(a, q, z):
        near = math.exp(-((z - 0.013) / 0.011) ** 2)
        frayed = 0.0011 * math.sin(4 * a + seed) * max(0.0, (z - 0.050) / 0.0035) if q > 0.003 else 0
        return q * (1 + 0.11 * near * (abs(math.sin(cloves / 2 * (a + z * 8))) ** 0.7 - 0.5)) + (0.0005 * math.sin(3 * a + seed) if z > 0.03 else 0), z + frayed
    v, f = lathe([(q * k, z * k) for q, z in prof], seg, bulge)
    head = ware.part(name, v, f, material(f'feast_garlic_{cloves}', _garlic(cloves)), gloss=0.3, crease=70)
    # Laid flat in one piece, its one seam down a fold: the light on it bakes without a patch.
    far = [0.0]
    for a, b in zip(prof, prof[1:]):
        far.append(far[-1] + math.dist(a, b) * k)
    row = [0] + [1 + i // seg for i in range(len(v) - 2)] + [len(prof) - 1]
    turn = [None if i in (0, len(v) - 1) else (i - 1) % seg / seg for i in range(len(v))]
    lay = head.data.uv_layers.new(name='design').data
    for p in head.data.polygons:
        us = [turn[i] for i in p.vertices]
        known = [u for u in us if u is not None]
        if max(known) > 0.5:
            us = [1.0 if u == 0 else u for u in us]
            known = [u for u in us if u is not None]
        for i, u in zip(p.loop_indices, us):
            lay[i].uv = ((sum(known) / len(known) if u is None else u) * 0.100, far[row[head.data.loops[i].vertex_index]])
    head['whole'] = True
    out = [head]
    for i in range(22):
        a, long = TAU * i / 22 + rnd.uniform(-0.1, 0.1), rnd.uniform(0.0052, 0.0068)
        v, f = tube([(0.0014 * math.cos(a), 0.0014 * math.sin(a), 0.0006), (0.0040 * math.cos(a), 0.0040 * math.sin(a), -0.0002), (long * math.cos(a + 0.1), long * math.sin(a + 0.1), -0.0003)], [0.0006, 0.0005, 0.0003], seg=5)
        out.append(ware.part(name, v, f, drift(rnd, (0.50, 0.38, 0.21), 0.15), layer='small', crease=180))
    return out


def sumac(name, r, z, h=0.017):
    """Ground sumac, heaped: a rough crimson powder."""
    def grain(a, q, t):
        k = min(1, q / 0.006)
        return q, t + k * (0.0012 * math.sin(a * 5 + q * 260) * math.sin(q * 330 + 1) + 0.0007 * math.sin(a * 17 + q * 900))
    prof = [(0, z + h)] + [(r * i / 12, z + h * (1 - (i / 12) ** 1.5)) for i in range(1, 13)]
    v, f = lathe(prof, 44, grain)

    def powder(g):
        c = g.mix(g.step(g.noise(900, 3), 0.35, 0.65), (0.150, 0.007, 0.012), (0.300, 0.022, 0.026))
        return g.mix(g.math('MULTIPLY', g.step(g.cells(620), 0.20, 0.10), 0.6), c, (0.46, 0.07, 0.05))
    return [part(name, v, f, material('feast_sumac', powder), gloss=0.05, crease=180, closed=False)]


THIN = 0.03                 # how much a pane of clear glass shows of itself


def thick(name, radius, z, r, shine=0.20):
    """Where clear glass is thick (a lip, a neck's ring, a foot) its edge catches the light, and the thing is read by it."""
    v, f = tube([(radius * math.cos(TAU * k / 48), radius * math.sin(TAU * k / 48), z) for k in range(49)], r, seg=7, caps=False)
    return part(name, v, f, (0.95, 0.98, 1.0), layer='glass', gloss=shine, crease=180, closed=False)


def decanter(name, h=0.150, r=0.040):
    """Vinegar in a cut glass decanter with a ball stopper."""
    wall = smooth_path([(r * 0.78, 0.004, 0), (r * 0.98, 0.018, 0), (r, 0.044, 0), (r * 0.78, 0.070, 0), (r * 0.36, 0.090, 0), (r * 0.27, 0.104, 0), (r * 0.30, h * 0.80, 0), (r * 0.44, h * 0.85, 0)], 24)
    t = 0.0022
    cut = lambda a, q, z: (q * (1 - 0.035 * abs(math.sin(7 * a)) * math.exp(-((z - 0.040) / 0.026) ** 2)), z)
    prof = [(0, 0.0), (r * 0.74, 0.0)] + [(x, z) for x, z, _ in wall] + [(wall[-1][0] - 0.001, wall[-1][1] + 0.0008)] + [(max(x - t, 0.004), max(z, 0.0075)) for x, z, _ in reversed(wall)] + [(0, 0.0065)]
    v, f = lathe(prof, 56, cut)
    out = [part(name, v, f, CLEAR, layer='glass', gloss=THIN, crease=60), thick(name, r * 0.43, h * 0.855, 0.0013), thick(name, r * 0.355, 0.0920, 0.0010), thick(name, r * 0.76, 0.0021, 0.0016)]
    top = 0.074
    fill = [(x - t - 0.0004, z) for x, z, _ in wall if 0.009 < z < top - 0.002]
    edge = next(x for x, z, _ in wall if z >= top) - t - 0.0004
    v, f = lathe([(0, 0.0080), (r * 0.70, 0.0080)] + fill + [(edge, top), (0, top)], 56, cut)
    out.append(part(name, v, f, lambda p: (0.38 + 0.16 * (p[2] / top) ** 2, 0.067 + 0.10 * (p[2] / top) ** 2, 0.011 + 0.018 * (p[2] / top) ** 2), layer='drink', gloss=0.8, crease=50))
    # The stopper: a plug, a collar, and a ball cut in flat facets, no two neighbours alike.
    ball_r, neck = r * 0.37, r * 0.20
    low = math.asin(neck / ball_r)
    mid = h * 0.888 + ball_r * math.cos(low)
    v, f = lathe([(0, h * 0.80), (r * 0.18, h * 0.80), (r * 0.22, h * 0.855), (r * 0.40, h * 0.866), (r * 0.42, h * 0.872), (r * 0.40, h * 0.878), (neck, mid - ball_r * math.cos(low))], 40)
    out += [part(name, v, f, CLEAR, layer='glass', gloss=0.08, crease=50, closed=False), thick(name, r * 0.41, h * 0.872, 0.0009)]
    rows, around = [low + (math.pi - 0.42 - low) * i / 5 for i in range(6)], 10
    v = [(ball_r * math.sin(a) * math.cos(TAU * (k + 0.5 * (i % 2)) / around), ball_r * math.sin(a) * math.sin(TAU * (k + 0.5 * (i % 2)) / around), mid - ball_r * math.cos(a)) for i, a in enumerate(rows) for k in range(around)]
    facets = [tuple(5 * around + k for k in range(around))]
    for i in range(5):
        for k in range(around):
            a, b, c, d = (i * around + k, i * around + (k + 1) % around, (i + 1) * around + k, (i + 1) * around + (k + 1) % around)
            facets += [(a, b, c), (b, d, c)] if i % 2 == 0 else [(a, b, d), (a, d, c)]
    for j, shows in enumerate((0.05, 0.14, 0.26)):
        out.append(part(name, v, facets[j::3], CLEAR, layer='glass', gloss=shows, crease=1, closed=False))
    return out


# ---------------------------------------------------------------- eggs, coins
def _egg_paint(kind):
    def bands(g, ground, line, dot, n):
        zz = g.math('DIVIDE', g.z, 0.029)
        zig = g.math('ADD', zz, g.math('MULTIPLY', g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), float(n))), 0.5)), 0.42))
        c = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', zig, 0.10)), 0.075, 0.060), ground, line)
        for at in (-0.52, 0.62):
            c = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', zz, at)), 0.060, 0.050), c, line)
        u = g.math('SUBTRACT', g.math('FRACT', g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), float(n))), 0.5)
        for at in (-0.22, 0.42):
            d = g.math('SQRT', g.math('ADD', g.math('POWER', g.math('MULTIPLY', u, 0.62), 2.0), g.math('POWER', g.math('SUBTRACT', zz, at), 2.0)))
            c = g.mix(g.step(d, 0.085, 0.070), c, dot)
        return c

    def drawn(g, picture, times, tall):
        return g.picture(f'{PICTURES}/{picture}.png', g.vec(g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), times), g.math('ADD', 0.5, g.math('DIVIDE', g.z, tall))))
    return {
        'red': lambda g: bands(g, (0.50, 0.015, 0.025), (0.86, 0.60, 0.16), (0.90, 0.84, 0.70), 9),
        'blue': lambda g: drawn(g, 'enamel', 3.0, 0.062),
        'green': lambda g: bands(g, (0.02, 0.30, 0.13), (0.88, 0.82, 0.66), (0.80, 0.14, 0.08), 8),
        'rose': lambda g: drawn(g, 'roses', 2.0, 0.062),
        'gold': lambda g: bands(g, (0.85, 0.48, 0.05), (0.40, 0.02, 0.10), (0.05, 0.28, 0.42), 10),
        'violet': lambda g: bands(g, (0.22, 0.05, 0.34), (0.88, 0.72, 0.30), (0.88, 0.80, 0.86), 9),
    }[kind]


def egg(name, kind):
    """A hen's egg, painted; it stands up the tall way round its middle."""
    n = 16
    prof = []
    for i in range(n + 1):
        t = math.pi * i / n
        z = -math.cos(t)
        prof.append((0 if i in (0, n) else 0.0213 * math.sin(t) * (1 - 0.13 * z), 0.0285 * z))
    v, f = lathe(prof, 26)
    return [part(name, v, f, material(f'egg_{kind}', _egg_paint(kind)), gloss=0.75, crease=180)]


def coin(name, rnd, r=0.0112):
    """A gold coin: a milled edge, a raised rim and a star of eight points."""
    t = 0.0016
    def star(a, q, z):
        if 0.3 * r < q < 0.75 * r:
            return q * (1 + 0.16 * math.cos(8 * a)), z
        return q, z
    side = [(0, t + 0.0003), (r * 0.30, t + 0.0003), (r * 0.55, t + 0.0002), (r * 0.62, t - 0.0002), (r * 0.86, t - 0.0002), (r * 0.90, t + 0.0002), (r * 0.98, t + 0.0002), (r, t - 0.0001)]
    prof = side + [(q, t - z) for q, z in reversed(side)]
    v, f = lathe(prof, 32, star)
    return [ware.part(name, v, f, drift(rnd, (0.78, 0.50, 0.12), 0.06), layer='small', gloss=0.82, metal=1.0, crease=35)]


def nokhodchi(name, rnd):
    """A little clover cookie of chickpea flour with a pistachio on it."""
    r, h = 0.0125, 0.0115
    clover = lambda a, q, z: (q * (1 + 0.16 * abs(math.cos(2 * a)) - 0.05), z)
    v, f = lathe([(0, 0.0), (r * 0.94, 0.0), (r, 0.002), (r * 0.98, h * 0.75), (r * 0.82, h), (r * 0.3, h * 0.96), (0, h * 0.93)], 28, clover)
    c = drift(rnd, (0.80, 0.56, 0.24), 0.05)
    out = [part(name, v, f, lambda p: tuple(k * (1.0 if p[2] > h * 0.5 else 0.86) for k in c), layer='small', gloss=0.08, crease=60)]
    for k in range(4):
        a = TAU * k / 4 + 0.4
        v, f = ball(0.0019, 0.0009, 0.0007, 6, 4)
        out += place([part(name, v, f, (0.17, 0.31, 0.05), layer='small', crease=180)], (0.0021 * math.cos(a), 0.0021 * math.sin(a), h * 0.965), (0, 0, a))
    return out


# ---------------------------------------------------------------- the mirror
def _arch(w, h, n=24):
    """A Persian arch, its foot on z = 0: straight sides, then two curves that meet in a point. Points up one side, over,
    and down the other."""
    spring = h * 0.60
    right = [(w / 2, 0.0), (w / 2, spring * 0.5), (w / 2, spring)]
    for i in range(1, n + 1):
        t = i / n
        # A quarter ellipse drawn up into a point.
        x = w / 2 * math.cos(t * math.pi / 2) ** 0.92
        right.append((x, spring + (h - spring) * (0.80 * math.sin(t * math.pi / 2) + 0.20 * t ** 3)))
    right[-1] = (0.0, h)
    return right + [(-x, z) for x, z in reversed(right[:-1])]


def mirror(name, w=0.190, h=0.262, band=0.021, tilt=9):
    """A standing mirror in an arched frame: enamel between two gold beads in front, inlaid walnut behind, on two feet.
    It faces -y."""
    outer, inner = _arch(w, h), [(x, z + band) for x, z in _arch(w - 2 * band, h - 2.1 * band)]
    n, d = len(outer), 0.012
    lerp = lambda k: [(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k) for a, b in zip(outer, inner)]
    out = []
    # Along the frame, in repeats of the enamel.
    walk = [0.0]
    for a, b in zip(outer, outer[1:]):
        walk.append(walk[-1] + math.dist(a, b))
    foot = math.dist(outer[-1], outer[0])
    round_ = walk + [walk[-1] + foot]
    enamel = material('mirror_enamel', lambda g: g.picture(f'{PICTURES}/enamel.png', g.uvs()))

    def sweep(ks, ys, paint, uvs=None, **kw):
        # A strip that runs all the way round the frame: at each fraction in from its outer edge, at each depth.
        rings = [[(x, y, z) for x, z in lerp(k)] for k, y in zip(ks, ys)]
        v = [p for r in rings for p in r + r[:1]]
        m = n + 1
        f = [(j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i) for j in range(len(ks) - 1) for i in range(n)]
        uv = [(round_[i] / 0.040, uvs[j]) for j in range(len(ks)) for i in range(m)] if uvs else None
        out.append(ware.part(name, v, f, paint, uv=uv, closed=False, **kw))
    sweep([0.18, 0.5, 0.82], [-d / 2 - 0.0002, -d / 2 - 0.0009, -d / 2 - 0.0002], enamel, uvs=[0.98, 0.5, 0.16], gloss=0.9, crease=180)
    for lo, hi in ((0.0, 0.18), (0.82, 1.0)):
        ks = [lo, lo + (hi - lo) * 0.2, (lo + hi) / 2, hi - (hi - lo) * 0.2, hi]
        sweep(ks, [-d / 2 + 0.002, -d / 2 - 0.0016, -d / 2 - 0.0026, -d / 2 - 0.0016, -d / 2 + (0.002 if lo else -0.0002)], GOLD, layer='small', gloss=0.8, metal=1.0, crease=180)
    # The edge, front to back.
    sweep([0.0, 0.0], [d / 2, -d / 2 + 0.002], GOLD, layer='small', gloss=0.7, metal=1.0, crease=60)
    # The glass, set in behind the inner bead.
    v = [(x, -d / 2 + 0.002, z) for x, z in inner] + [(0, -d / 2 + 0.002, h * 0.5)]
    out.append(ware.part(name, v, [(i, (i + 1) % n, n) for i in range(n)], (0.80, 0.765, 0.70), layer='small', gloss=1.0, metal=1.0, crease=180, closed=False))
    # The back: walnut, a khatam star of four strips let into it.
    v = [(x, d / 2, z) for x, z in outer] + [(0, d / 2, h * 0.5)]
    out.append(ware.part(name, v, [((i + 1) % n, i, n) for i in range(n)], walnut(), gloss=0.4, crease=180, closed=False))
    c = h * 0.46
    for k in range(4):
        a = TAU * k / 4 + TAU / 8
        q0, q1 = 0.050, 0.041
        p = [Vector((q * math.cos(b), d / 2 + 0.0004, c + q * math.sin(b))) for q, b in ((q0, a), (q0, a + TAU / 4), (q1, a + TAU / 4), (q1, a))]
        out.append(part(name, p, [(3, 2, 1, 0)], khatam(), gloss=0.7, uv=[(0, 0), (0.6, 0), (0.52, 1), (0.08, 1)], closed=False))
    t = math.radians(tilt)
    place(out, rot=(-t, 0, 0))
    # Two brass feet and a leg behind.
    for s in (-1, 1):
        v, f = tube(smooth_path([(s * w * 0.36, -0.030, 0.0032), (s * w * 0.36, -0.012, 0.0036), (s * w * 0.36, 0.004, 0.0052), (s * w * 0.36, 0.030, 0.0036), (s * w * 0.36, 0.052, 0.0032)], 11), [0.0030, 0.0032, 0.0034, 0.0036, 0.0040, 0.0044, 0.0040, 0.0036, 0.0034, 0.0032, 0.0030], seg=9)
        out.append(ware.part(name, v, f, BRASS, layer='small', gloss=0.75, metal=1.0, crease=70))
    lift = 0.0085
    for o in out[:-2]:
        o.data.transform(Matrix.Translation((0, 0, lift)))
    v, f = tube([(0, math.sin(t) * h * 0.62 + d / 2 + 0.0035, lift + math.cos(t) * h * 0.62), (0, 0.080, 0.0032)], [0.0032, 0.0032], seg=8)
    out.append(ware.part(name, v, f, BRASS, layer='small', gloss=0.75, metal=1.0, crease=70))
    # Its two ends are inside the feet, where no light comes: the corners between them carry it.
    v, f = tube([(w * 0.36 * k, 0.049, 0.0032) for k in (-1, -0.93, -0.62, -0.31, 0, 0.31, 0.62, 0.93, 1)], 0.0024, seg=7)
    out.append(ware.part(name, v, f, BRASS, layer='small', gloss=0.75, metal=1.0, crease=70))
    v, f = tube([(0, 0.049, 0.0032), (0, 0.080, 0.0032)], [0.0024, 0.0028], seg=7)
    out.append(ware.part(name, v, f, BRASS, layer='small', gloss=0.75, metal=1.0, crease=70))
    return out


# ---------------------------------------------------------------- the goldfish and their bowl
def fishbowl(name, rnd, r=0.082):
    """A round bowl with a rolled lip, water to its widest part and over, and a bed of pebbles. Returns the parts, the
    water's middle and how far from it a fish may go."""
    t, c = 0.0022, r * 0.90
    shell = lambda q: [(q * math.sin(a), c - q * math.cos(a)) for a in (math.pi * (0.16 + 0.62 * i / 20) for i in range(21))]
    outside, inside = shell(r), shell(r - t)
    lip = outside[-1]
    prof = [(0, 0.0005), (outside[0][0] * 0.96, 0.0)] + outside + [(lip[0] + 0.0030, lip[1] + 0.0022), (lip[0] + 0.0030, lip[1] + 0.0044), (lip[0] - 0.0006, lip[1] + 0.0048)] + inside[::-1] + [(0, inside[0][1])]
    v, f = lathe([(q, max(z, 0.0)) for q, z in prof], 72)
    out = [part(name, v, f, CLEAR, layer='glass', gloss=THIN, crease=70)]
    level = c + r * 0.34
    q = math.sqrt((r - t) ** 2 - (level - c) ** 2)
    # The water a hair inside the glass, its top climbing a little where they meet.
    wet = [(x - 0.0003, z) for x, z in inside if z < level - 0.002]
    v, f = lathe([(0, wet[0][1] + 0.0003)] + wet + [(q - 0.0005, level + 0.0006), (q - 0.0030, level), (0, level)], 72)
    out.append(part(name, v, f, (0.80, 0.93, 0.95), layer='glass', gloss=0.05, crease=50))
    # The water's face and its bright edge, the bowl's lip and its foot.
    v, f = lathe([(q - 0.0035, level + 0.0004), (0, level + 0.0004)], 72)
    out.append(part(name, v, f, (0.70, 0.90, 0.97), layer='glass', gloss=0.12, crease=180, closed=False, flip=True))
    out += [thick(name, q - 0.0012, level + 0.0010, 0.0005, 0.16), thick(name, lip[0] + 0.0014, lip[1] + 0.0036, 0.0019), thick(name, outside[0][0] * 0.92, 0.0020, 0.0014)]
    floor = c - (r - t) * math.cos(math.pi * 0.16)
    for k in range(60):
        a, q = rnd.uniform(0, TAU), 0.034 * math.sqrt(rnd.random())
        s = rnd.uniform(0.0026, 0.0042)
        v, f = ball(s * 1.3, s, s * 0.75, 7, 5)
        z = max(floor, c - math.sqrt((r - t) ** 2 - q * q)) + s * 0.8 + (0.0035 if k > 38 else 0)
        out += place([part(name, v, f, drift(rnd, rnd.choice([(0.70, 0.66, 0.58), (0.16, 0.38, 0.48), (0.52, 0.42, 0.30), (0.78, 0.76, 0.72)]), 0.1), layer='small', gloss=0.6, crease=180)], (q * math.cos(a), q * math.sin(a), z), (0, 0, a))
    return out, c - 0.002, r


def goldfish(name, length=0.046):
    """A goldfish swimming toward +x, its middle at 0: a deep scaled body, a gilded eye, a forked veil of a tail and rayed
    fins."""
    out = []
    n, seg, body = 31, 36, 0.60 * length
    rings = []
    for i in range(n):
        t = i / (n - 1)
        k = math.sin(math.pi * min(1, t * 0.94 + 0.03)) ** 0.75 * (1 - 0.35 * t)
        rings.append((body * (0.5 - t) + length * 0.16, max(0.0004, 0.0092 * k), max(0.0003, 0.0060 * k), 0.0006 * math.sin(math.pi * t)))
    v, f, c = [], [], []
    for i, (x, hz, hy, up) in enumerate(rings):
        scaled = max(0.0, min(1.0, (length * 0.27 - x) / (length * 0.03)))
        gill = math.exp(-((x - length * 0.265) / 0.0007) ** 2)
        for j in range(seg):
            a = TAU * j / seg
            v.append((x, hy * math.cos(a), hz * math.sin(a) + up))
            belly = max(0.0, min(1.0, 0.45 - v[-1][2] / 0.011))
            cap = max(0.0, min(1.0, (x - length * 0.26) / (length * 0.08))) * (1 - belly)
            net = (1 + scaled * (0.12 if (i + j) % 2 else -0.42)) * (1 - 0.4 * gill)
            c.append(tuple(net * ((p + (q - p) * belly) * (1 - 0.5 * cap) + r * 0.5 * cap) for p, q, r in zip((0.80, 0.135, 0.006), (0.94, 0.46, 0.12), (0.62, 0.02, 0.006))))
    # Each square is cut from dark corner to dark corner: the dark lines cross and leave bright scales between them.
    for i in range(n - 1):
        for j in range(seg):
            a, b, d, e = i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j
            f += [(a, b, d), (a, d, e)] if (i + j) % 2 == 0 else [(a, b, e), (b, d, e)]
    f += [tuple(range(seg))[::-1], tuple((n - 1) * seg + j for j in range(seg))]
    out.append(part(name, v, f, each(c), layer='fish', gloss=0.7, crease=180))

    def fan(rays, steps, spot, tone=1.0):
        # Rays from the root to the hem, one bright, one dark.
        pts = [spot(i / (rays - 1), k / (steps - 1), i % 2) for i in range(rays) for k in range(steps)]
        hue = [tuple(tone * (1.0 if i % 2 else 0.72) * (p + (q - p) * (k / (steps - 1)) ** 1.3) for p, q in zip((0.80, 0.14, 0.010), (0.98, 0.52, 0.18))) for i in range(rays) for k in range(steps)]
        faces = [(i * steps + k, i * steps + k + 1, (i + 1) * steps + k + 1, (i + 1) * steps + k) for i in range(rays - 1) for k in range(steps - 1)]
        out.append(part(name, *skins(pts, faces), each(hue * 2), layer='fish', gloss=0.5, crease=180, closed=False))
    x_end = rings[-1][0]
    top = lambda x: next(hz + up for (x0, hz, _, up) in rings if x0 <= x)
    for s in (-1, 1):
        # The tail's two long lobes, round at their ends, rippling to the side.
        def lobe(u, d, odd):
            a, long = math.radians(5 + 54 * u), length * (0.21 + 0.21 * math.sin(math.pi * (0.10 + 0.72 * u))) * (1 - 0.045 * odd)
            return x_end + 0.002 - long * d * math.cos(a), 0.0018 * d * math.sin(3.2 * d + 5 * u) * s, s * (0.0006 + long * d * math.sin(a) * (0.86 + 0.14 * d))
        fan(13, 6, lobe)

        # The side fins held out and down, the belly fins under them.
        def side(u, d, odd):
            a, long = math.radians(-8 + 62 * u), 0.0105 * (0.72 + 0.28 * math.sin(math.pi * (0.25 + 0.6 * u))) * (1 - 0.06 * odd)
            return length * 0.19 - 0.0010 * u - long * d * math.cos(a), s * (0.0050 + long * d * (0.50 - 0.25 * d)), -0.0020 - 0.0014 * u - long * d * math.sin(a)
        fan(9, 4, side)

        def under(u, d, odd):
            a, long = math.radians(22 + 50 * u), 0.0085 * (0.75 + 0.25 * math.sin(math.pi * (0.2 + 0.6 * u))) * (1 - 0.06 * odd)
            return length * 0.01 - 0.0030 * (1 - u) - long * d * math.cos(a), s * (0.0016 + long * d * 0.22), -0.0068 - long * d * math.sin(a)
        fan(7, 3, under, 0.95)
        v, f = ball(0.0016, 0.0008, 0.0016, 14, 8)
        out += place([part(name, v, f, (0.86, 0.58, 0.16), layer='fish', gloss=0.8, crease=180)], (length * 0.355, s * 0.0037, 0.0020), (0, 0, -s * 0.35))
        v, f = ball(0.0010, 0.0007, 0.0010, 12, 6)
        out += place([part(name, v, f, (0.005, 0.005, 0.006), layer='fish', gloss=1.0, crease=180)], (length * 0.357, s * 0.0042, 0.0020), (0, 0, -s * 0.35))

    def back(u, d, odd):
        x = length * (0.23 - 0.36 * u)
        return x - 0.0050 * d, 0.0005 * d * math.sin(7 * u), top(x) - 0.0006 + d * (0.0090 * math.sin(math.pi * (0.22 + 0.66 * u)) + 0.0005 * odd)
    fan(15, 4, back)
    v, f = ball(0.0008, 0.0013, 0.0005, 8, 6)
    out += place([part(name, v, f, (0.34, 0.05, 0.02), layer='fish', gloss=0.4, crease=180)], (rings[0][0] + 0.0001, 0, -0.0004))
    return out


# ---------------------------------------------------------------- the hyacinth
def hyacinth(name, rnd, h=0.205):
    """A hyacinth in bloom: florets of six petals that curl back, lilac with a deep violet rib, buds at the tip and strap
    leaves round it. Stands on its pot's soil at z = 0."""
    out = []
    v, f = lathe([(0, 0.020), (0.006, 0.0195), (0.0135, 0.010), (0.016, 0.002), (0.012, -0.004)], 18, lambda a, q, z: (q * (1 + 0.03 * math.sin(9 * a)), z))
    out.append(part(name, v, f, lambda p: (0.30, 0.10, 0.16) if p[2] < 0.012 else (0.45, 0.50, 0.22), layer='small', gloss=0.3, crease=180, closed=False))
    stalk = smooth_path([(0, 0, 0.015), (0.002, 0.001, h * 0.5), (0.003, 0.0, h * 0.97)], 8)
    v, f = tube(stalk, [0.0046, 0.0044, 0.0042, 0.0040, 0.0036, 0.0030, 0.0024, 0.0016], seg=8)
    out.append(part(name, v, f, (0.16, 0.30, 0.07), layer='small', gloss=0.3, crease=180))
    for k in range(6):
        a = TAU * k / 6 + rnd.uniform(-0.2, 0.2)
        d, tall, far = Vector((math.cos(a), math.sin(a), 0)), h * rnd.uniform(0.58, 0.80), rnd.uniform(0.026, 0.040)
        path = smooth_path([tuple(d * q + Vector((0, 0, z))) for q, z in ((0.0085 + 0.0045 * (k % 2), 0.012), (0.0165 + 0.0035 * (k % 2), 0.036), (0.0290 + 0.002 * (k % 2), 0.066), (0.0340 + far * 0.18, tall * 0.76), (0.0340 + far * 0.50, tall * 0.92), (0.0340 + far * 0.90, tall), (0.0340 + far * 1.20, tall * 0.99), (0.0340 + far * 1.45, tall * 0.94))], 25)
        across = Vector((-d.y, d.x, 0))
        verts, faces, hue = [], [], []
        for i, p in enumerate(path):
            w = 0.0085 * math.sin(math.pi * min(1, 0.15 + 0.83 * i / 24)) ** 0.7
            hollow = across.cross(Vector(path[min(24, i + 1)]) - Vector(path[max(0, i - 1)])).normalized()
            # Hollowed like a gutter, toward the flower; a paler rib and fine lines along it.
            for s, tone in ((-1, 0.84), (-0.5, 1.0), (0, 1.32), (0.5, 1.0), (1, 0.84)):
                verts.append(Vector(p) + across * s * w - hollow * 0.0026 * s * s * min(1, w / 0.005))
                hue.append(tuple(c * tone * (0.75 + 1.9 * p[2]) for c in (0.09, 0.30, 0.055)))
        for i in range(24):
            faces += [(i * 5 + q, i * 5 + q + 1, i * 5 + q + 6, i * 5 + q + 5) for q in range(4)]
        out.append(ware.part(name, *skins(verts, faces), each(hue * 2), layer='small', gloss=0.4, crease=180, closed=False))
    # One petal, from the floret's throat to its curled tip: how far out, how high, half how wide, and how pale.
    PETAL = ((0.02, -0.80, 0.015, 0.10), (0.20, -0.30, 0.13, 0.05), (0.40, 0.05, 0.19, 0.45), (0.66, 0.09, 0.20, 0.80), (0.88, -0.07, 0.14, 1.0), (0.97, -0.32, 0.02, 1.0))
    n = 76
    for i in range(n):
        t = i / (n - 1)
        z, a = h * (0.41 + 0.55 * t), i * 2.39996
        # Every other one deeper in, so that they stand close without growing through each other.
        q = 0.0205 * (1 - 0.55 * t ** 3) * (0.88 + 0.12 * min(1, t * 6)) * (0.74 if i % 2 else 1.0)
        size = 0.0108 * (1 - 0.40 * t ** 2)
        d = Vector((math.cos(a), math.sin(a), 0.45 * t - 0.16)).normalized()
        deep, pale = drift(rnd, (0.115, 0.030, 0.36), 0.12), drift(rnd, (0.54, 0.35, 0.85) if i % 3 else (0.33, 0.13, 0.66), 0.10)
        v, f, hue = [], [], []
        for k in range(6):
            b = TAU * k / 6 + 0.3 * i
            e, side = Vector((math.cos(b), math.sin(b), 0)), Vector((-math.sin(b), math.cos(b), 0))
            m = len(v)
            for far, up, wide, light in PETAL:
                # Three petals stand a little over the other three.
                lift = up + 0.05 * (k % 2)
                for s in (-1, 0, 1):
                    v.append(size * (e * far + side * wide * s + Vector((0, 0, lift - 0.05 * (s == 0)))))
                    hue.append(tuple(x + (y - x) * light * (1.0 if s else 0.30) for x, y in zip(deep, pale)))
            f += [(m + r * 3 + s, m + (r + 1) * 3 + s, m + (r + 1) * 3 + s + 1, m + r * 3 + s + 1) for r in range(5) for s in (0, 1)]
        o = ware.part(name, *skins(v, f), each(hue * 2), layer='small', gloss=0.25, crease=180, closed=False)
        out += place([o], tuple(d * q + Vector((0.0025 * t, 0, z))), Vector((0, 0, 1)).rotation_difference(d).to_matrix())
        # The bell behind it: green where it leaves the stalk, violet and full where it opens.
        root = Vector((0.0025 * t, 0, z))
        v, f = tube([tuple(root + d * k) for k in (0.002, q - size * 0.95, q - size * 0.42)], [0.0008, 0.0016 * size / 0.0108, 0.0024 * size / 0.0108], seg=6)
        bell = lambda p: tuple(x + (y - x) * min(1, max(0, ((Vector(p) - root).dot(d) - 0.003) / (q * 0.5))) for x, y in zip((0.17, 0.22, 0.12), deep))
        out.append(ware.part(name, v, f, bell, layer='small', gloss=0.2, crease=180, closed=False))
    # Buds not open yet, up to the very tip.
    for i in range(6):
        a, up = i * 2.39996, i / 5
        d = Vector((math.cos(a) * (1 - 0.8 * up), math.sin(a) * (1 - 0.8 * up), 0.5 + up)).normalized()
        v, f = ball(0.0021, 0.0021, 0.0046, 8, 6)
        o = part(name, v, f, lambda p: (0.24, 0.10, 0.44) if p[2] > -0.001 else (0.18, 0.24, 0.16), layer='small', gloss=0.3, crease=180)
        out += place([o], tuple(Vector((0.003, 0, h * (0.965 + 0.02 * up))) + d * 0.0050), Vector((0, 0, 1)).rotation_difference(d).to_matrix())
    return out
