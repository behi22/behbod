"""The tables' fruit and nuts, each built round its own middle (standing fruit on z = 0)."""
import math, random
from mathutils import Vector, Matrix
from .kit import part, lathe, ball, tube, place, material, drift, lin, smooth_path, TAU


# ---------------------------------------------------------------- pomegranates
def _pom_skin(g):
    red = g.mix(g.step(g.noise(26, 4), 0.35, 0.7), (0.27, 0.004, 0.014), (0.46, 0.012, 0.020))
    blush = g.mix(g.math('MULTIPLY', g.step(g.noise(17, 2, distort=0.6), 0.54, 0.82), 0.7), red, (0.60, 0.13, 0.05))
    # Paler toward the crown, and fine freckles.
    crown = g.mix(g.math('MULTIPLY', g.step(g.z, 0.027, 0.046), 0.6), blush, (0.52, 0.10, 0.045))
    freckle = g.step(g.cells(330), 0.24, 0.10)
    return g.mix(g.math('MULTIPLY', freckle, 0.5), crown, (0.14, 0.012, 0.008))


def pomegranate(name, R=0.042, seed=0):
    """Whole, its six-pointed crown open on top. Its middle is at 0."""
    rnd = random.Random(seed)
    seg = 30
    points = 6
    lean = [rnd.uniform(0.75, 1.25) for _ in range(points)]
    body = [(R * math.sin(a) * (1 - 0.03 * math.cos(2 * a)), -R * 0.93 * math.cos(a)) for a in (math.pi * i / 15 for i in range(1, 14))]
    neck = [(R * 0.30, R * 0.93), (R * 0.245, R * 1.02), (R * 0.27, R * 1.16)]
    cup = [(R * 0.21, R * 1.13), (R * 0.17, R * 1.0), (0, R * 0.96)]
    profile = [(0, -R * 0.935)] + body + neck + [(R * 0.33, R * 1.3)] + cup

    def wave(a, r, z):
        if z > R * 1.25:
            # The crown's points: a saw of six, each leaning its own way.
            t = (a / TAU * points) % 1
            up = 1 - abs(2 * t - 1)
            k = lean[int(a / TAU * points) % points]
            return r * (0.78 + 0.5 * up * k), z - R * 0.13 + R * 0.28 * up * k
        if z > R * 0.95:
            return r, z
        return r * (1 + 0.012 * math.cos(6 * a) + 0.01 * math.cos(2 * a + seed)), z
    v, f = lathe(profile, seg, wave)
    return [part(name, v, f, material('feast_pom', _pom_skin), gloss=0.55, crease=60)]


ARIL = ('#8d0a1c', '#a50f24', '#7a0616', '#b8172c')


def aril(name, rnd, at, out, size=1.0, seg=6):
    """One seed in its ruby flesh: a bead with a narrow end, `out` pointing away from what it grew on."""
    a, b = 0.0047 * size * rnd.uniform(0.92, 1.08), 0.0034 * size * rnd.uniform(0.92, 1.08)

    def shape(p):
        k = 1 - 0.32 * max(0.0, -p[2] / a)
        return p[0] * k, p[1] * k, p[2]
    v, f = ball(b, b * 0.92, a, seg, seg - 1, shape)
    m = Vector((0, 0, 1)).rotation_difference(Vector(out)).to_matrix() @ Matrix.Rotation(rnd.uniform(0, TAU), 3, 'Z')
    return place([part(name, v, f, drift(rnd, rnd.choice(ARIL), 0.14), layer='small', gloss=1.0, crease=180)], at, m)


def pomegranate_half(name, R=0.042, seed=3):
    """Cut across: the skin's shell, the pith's rim, six chambers with pale walls, packed with seeds. Lies on its round
    side, cut face up at z = 0 with its middle at the origin."""
    rnd = random.Random(seed)
    seg = 36
    rim = [0.0007 * math.sin(3 * TAU * k / seg + seed) + rnd.uniform(-0.0005, 0.0005) for k in range(seg)]
    at = lambda a: rim[round(a / TAU * seg) % seg]
    rows = [(0, -R * 0.93)] + [(R * math.sin(a), -R * 0.93 * math.cos(a)) for a in (math.pi * 0.5 * i / 8 for i in range(1, 8))] + [(R, 0.0)]
    v, f = lathe(rows, seg, lambda a, r, z: (r, z + at(a) * (1 if z == 0 else 0)))
    out = [part(name, v, f, material('feast_pom', _pom_skin), gloss=0.55, crease=60, closed=False, flip=True)]
    # Pith: over the cut edge and down inside.
    pith = [(R, 0.0), (R - 0.0012, 0.0006), (R - 0.0035, 0.0002), (R - 0.0052, -0.004), (R * 0.7, -R * 0.42), (R * 0.35, -R * 0.52), (0, -R * 0.54)]
    v, f = lathe(pith, seg, lambda a, r, z: (r, z + (at(a) if r > R - 0.004 else 0)))
    inside = (0.20, 0.008, 0.012)
    out.append(part(name, v, f, lambda p: (0.80, 0.62, 0.40) if math.hypot(p[0], p[1]) > R - 0.0045 else inside, layer='small', gloss=0.15, crease=180, closed=False, flip=True))
    # Walls between the chambers: thin, curved, a little below the rim.
    walls, turn = 6, rnd.uniform(0, 1)
    ang = [turn + TAU * k / walls + rnd.uniform(-0.12, 0.12) for k in range(walls)]
    bends = []
    for a in ang:
        top, foot, bend = [], [], rnd.choice((0.18, 0.18, -0.12))
        bends.append(bend)
        for i in range(7):
            r = 0.004 + (R - 0.0085) * i / 6
            b = a + bend * math.sin(math.pi * i / 6)
            n = Vector((-math.sin(b), math.cos(b), 0)) * 0.0005
            c = Vector((r * math.cos(b), r * math.sin(b), 0))
            depth = -R * 0.40 * math.sqrt(max(0.05, 1 - (r / R) ** 2))
            z = -0.0012 - 0.0014 * math.sin(math.pi * i / 6)
            top.append((c + n + Vector((0, 0, z)), c - n + Vector((0, 0, z))))
            foot.append((c + n + Vector((0, 0, depth)), c - n + Vector((0, 0, depth))))
        vv = [p for i in range(7) for p in (foot[i][0], top[i][0], top[i][1], foot[i][1])]
        ff = [(i * 4 + k, i * 4 + k + 1, i * 4 + k + 5, i * 4 + k + 4) for i in range(6) for k in range(3)] + [(0, 3, 2, 1), (24, 25, 26, 27)]
        out.append(part(name, vv, ff, (0.78, 0.60, 0.38), layer='small', gloss=0.2, crease=60))
    # The seeds: packed into each chamber, each new one as near the others as it fits, clear of the walls.
    spots = []
    while True:
        best, near_best = None, 1.0
        for _ in range(500):
            r, a = (R - 0.0086) * math.sqrt(rnd.random()), rnd.uniform(0, TAU)
            if r < 0.005:
                continue
            wall = min(abs(((a - b - k * math.sin(math.pi * min(1, r / (R - 0.0085))) + math.pi) % TAU) - math.pi) for b, k in zip(ang, bends))
            x, y = r * math.cos(a), r * math.sin(a)
            close = sorted(math.hypot(x - p, y - q) for p, q in spots)[:2]
            if wall * r < 0.0036 or (close and close[0] < 0.0064):
                continue
            if sum(close) < near_best:
                best, near_best = (x, y), sum(close)
        if best is None:
            break
        spots.append(best)
    for x, y in spots:
        z = -0.0050 + rnd.uniform(-0.0010, 0.0014)
        out += aril(name, rnd, (x, y, z), (x / R * 0.55 + rnd.uniform(-0.2, 0.2), y / R * 0.55 + rnd.uniform(-0.2, 0.2), 1), seg=8)
    return out


def aril_heap(name, r, h, rnd, n):
    """Loose seeds heaped in a bowl of inner radius r: a mound covered by one layer of them."""
    v, f = lathe([(0, h * 0.98)] + [(r * math.sin(a), h * math.cos(a)) for a in (math.pi / 2 * i / 6 for i in range(1, 7))], 24)
    out = [part(name, v, f, (0.16, 0.004, 0.012), layer='small', gloss=0.4, crease=180, closed=False)]
    for i in range(n):
        # An even spread, nudged about, so that no bare patch shows.
        q, a = r * 0.97 * math.sqrt((i + 0.5) / n), i * 2.39996
        x, y = q * math.cos(a) + rnd.uniform(-0.0006, 0.0006), q * math.sin(a) + rnd.uniform(-0.0006, 0.0006)
        z = h * math.sqrt(max(0, 1 - (q / r) ** 2)) + rnd.uniform(0.0008, 0.0020)
        tip = Vector((x * h / r, y * h / r, z * r / h)).normalized() + Vector([rnd.uniform(-0.9, 0.9) for _ in range(3)])
        out += aril(name, rnd, (x, y, z), tip if tip.length > 0.1 else (0, 0, 1))
    return out


# ---------------------------------------------------------------- apples, persimmons
def _apple_skin(g):
    a = g.angle()
    streak = g.noise(9, 3, at=g.vec(g.math('MULTIPLY', a, 2.6), g.math('MULTIPLY', g.z, 9.0)))
    red = g.mix(g.step(streak, 0.35, 0.65), (0.27, 0.006, 0.008), (0.48, 0.022, 0.016))
    gold = g.mix(g.math('MULTIPLY', g.step(g.noise(30, 3), 0.5, 0.75), 0.4), red, (0.65, 0.24, 0.05))
    dimple = g.mix(g.math('MULTIPLY', g.step(g.radius(), 0.013, 0.004), 0.85), gold, (0.42, 0.30, 0.06))
    return g.mix(g.math('MULTIPLY', g.step(g.cells(230), 0.16, 0.07), 0.45), dimple, (0.75, 0.42, 0.2))


def apple(name, R=0.037, seed=0, leaf=True):
    rnd = random.Random(seed)
    prof = [(0, -0.62), (0.2, -0.76), (0.42, -0.82), (0.7, -0.66), (0.92, -0.3), (1.0, 0.1), (0.96, 0.45), (0.78, 0.76), (0.52, 0.9), (0.3, 0.86), (0.13, 0.7), (0, 0.58)]
    fine = smooth_path([(r, z, 0) for r, z in prof], 22)
    v, f = lathe([(0 if i in (0, 21) else max(r, 0.02) * R, z * R) for i, (r, z, _) in enumerate(fine)], 28,
                 lambda a, r, z: (r * (1 + (0.035 if z < 0 else 0.015) * math.cos(5 * a + seed)), z))
    out = [part(name, v, f, material('feast_apple', _apple_skin), gloss=0.8, crease=180)]
    v, f = tube(smooth_path([(0, 0, R * 0.55), (0.001, 0, R * 0.8), (0.004, 0.002, R * 1.08)], 5), [0.0012, 0.0011, 0.001, 0.0011, 0.0016], seg=6)
    out.append(part(name, v, f, '#4a3018', layer='small', gloss=0.1))
    if leaf:
        out += green_leaf(name, (0.0025, 0.0012, R * 0.98), rnd.uniform(0, TAU), 0.034, 0.016)
    return out


def green_leaf(name, at, yaw, length, width, colour='#3f6b24', lift=0.5):
    """A small leaf with a fold along its middle, curling over."""
    v, f, n = [], [], 7
    for i in range(n):
        t = i / (n - 1)
        w = width / 2 * math.sin(math.pi * min(1, t * 0.92 + 0.06)) ** 0.8
        x, z = length * t, length * lift * math.sin(t * 2.3) * 0.5
        v += [(x, -w, z + w * 0.35), (x, 0, z), (x, w, z + w * 0.35)]
    f = [q for i in range(n - 1) for q in ((i * 3, i * 3 + 3, i * 3 + 4, i * 3 + 1), (i * 3 + 1, i * 3 + 4, i * 3 + 5, i * 3 + 2))]
    m = len(v)
    # Its underside, a hair below.
    v += [(x, y, z - 0.0004) for x, y, z in v]
    f += [tuple(i + m for i in reversed(q)) for q in f]
    c = lin(colour)
    return place([part(name, v, f, lambda p: tuple(k * (0.75 + 0.5 * min(1, abs(p[1]) / (width / 2))) for k in c), layer='small', gloss=0.35, crease=180, closed=False)],
                 at, Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(-0.35, 3, 'Y'))


def _persimmon_skin(g):
    base = g.mix(g.step(g.noise(22, 3), 0.35, 0.7), (0.72, 0.16, 0.012), (0.86, 0.27, 0.02))
    low = g.mix(g.step(g.z, 0.004, -0.028), base, (0.70, 0.11, 0.010))
    return g.mix(g.math('MULTIPLY', g.step(g.noise(70, 2), 0.62, 0.8), 0.25), low, (0.42, 0.10, 0.02))


def persimmon(name, R=0.036, seed=0):
    prof = smooth_path([(0, -0.74, 0), (0.42, -0.72, 0), (0.82, -0.46, 0), (1, 0, 0), (0.9, 0.42, 0), (0.6, 0.62, 0), (0.3, 0.63, 0), (0, 0.58, 0)], 18)
    v, f = lathe([(0 if i in (0, 17) else r * R, z * R) for i, (r, z, _) in enumerate(prof)], 28,
                 lambda a, r, z: (r * (1 + 0.022 * math.cos(4 * a)), z))
    out = [part(name, v, f, material('feast_persimmon', _persimmon_skin), gloss=0.7, crease=180)]
    # Its cap: four broad dry leaves lying on the fruit, their edges and tips curling up.
    crown = sorted((r * R, z * R) for r, z, _ in prof[9:])
    skin = lambda r: next((a[1] + (b[1] - a[1]) * (r - a[0]) / max(b[0] - a[0], 1e-9) for a, b in zip(crown, crown[1:]) if r <= b[0]), crown[-1][1])
    rnd, rows, cols = random.Random(seed + 31), 8, 7
    for k in range(4):
        turn, curl, reach = TAU * (k + 0.5) / 4 + rnd.uniform(-0.05, 0.05), rnd.uniform(0.7, 1.3), rnd.uniform(0.58, 0.66)
        v = []
        for i in range(rows):
            t = i / (rows - 1)
            at = R * (0.10 + reach * t)
            half = min(at * 0.90, R * 0.38 * (1 - (0.97 * t) ** 3) ** 0.5)
            for j in range(cols):
                u = j / (cols - 1) * 2 - 1
                x, y = at - R * 0.12 * t * u * u, half * u
                up = 0.0010 + curl * (0.0014 * t * abs(u) ** 2.2 + 0.0028 * t ** 3) + 0.0003 * math.sin(9 * t + 5 * u + k)
                v.append((x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn), skin(math.hypot(x, y)) + up))
        f = [(i * cols + j, (i + 1) * cols + j, (i + 1) * cols + j + 1, i * cols + j + 1) for i in range(rows - 1) for j in range(cols - 1)]
        rim = list(range(cols)) + [i * cols + cols - 1 for i in range(1, rows)] + [(rows - 1) * cols + j for j in range(cols - 2, -1, -1)] + [i * cols for i in range(rows - 2, 0, -1)]
        m = len(v)
        v += [(x, y, z - 0.0005) for x, y, z in v]
        f += [tuple(q + m for q in reversed(g)) for g in f] + [(a, a + m, b + m, b) for a, b in zip(rim, rim[1:] + rim[:1])]

        def dry(p, turn=turn):
            x, y = p[0] * math.cos(turn) + p[1] * math.sin(turn), p[1] * math.cos(turn) - p[0] * math.sin(turn)
            old, vein = min(1, max(0, x / R - 0.30) * 2.2), 0.82 if abs(y) < R * 0.03 else 1.0
            return tuple(vein * (a + (b - a) * old) for a, b in zip((0.105, 0.120, 0.034), (0.205, 0.130, 0.048)))
        out.append(part(name, v, f, dry, layer='small', gloss=0.1, crease=70))
    v, f = tube([(0, 0, R * 0.64), (0.0008, 0, R * 0.76)], [0.0024, 0.0019], seg=7)
    out.append(part(name, v, f, '#4b361c', layer='small'))
    return out


# ---------------------------------------------------------------- watermelon
def _rind(g):
    """Dark green with paler torn stripes running from stem to blossom."""
    a = g.angle()
    wob = g.math('MULTIPLY', g.math('SUBTRACT', g.noise(28, 4), 0.5), 0.62)
    s = g.math('SINE', g.math('ADD', g.math('MULTIPLY', a, 9.0), g.math('MULTIPLY', wob, 5.2)))
    pale = g.mix(g.step(g.noise(60, 3), 0.35, 0.65), (0.10, 0.20, 0.035), (0.19, 0.31, 0.07))
    dark = g.mix(g.step(g.noise(45, 3), 0.35, 0.7), (0.012, 0.045, 0.012), (0.022, 0.075, 0.018))
    return g.mix(g.step(s, 0.25, 0.62), dark, pale)


def watermelon(name, R=0.092):
    """Whole, a little longer than round, lying on its side: its stem end points along +x. Its middle is at 0."""
    v, f = ball(R, R, R * 1.06, 48, 26)
    out = [part(name, v, f, material('feast_rind', _rind), gloss=0.5, crease=180)]
    path = smooth_path([(0, 0, R * 1.055), (0.001, 0, R * 1.12), (0.007, 0.004, R * 1.2), (0.017, 0.007, R * 1.22), (0.021, 0.0, R * 1.17)], 10)
    v, f = tube(path, [0.0052, 0.0034, 0.0029, 0.0028, 0.0027, 0.0026, 0.0025, 0.0024, 0.0022, 0.0016], seg=8)
    out.append(part(name, v, f, lambda p: (0.20, 0.17, 0.05) if p[2] > R * 1.1 else (0.10, 0.15, 0.03), layer='small', gloss=0.15))
    v, f = lathe([(0, -R * 1.063), (0.004, -R * 1.064), (0.0065, -R * 1.0605)], 12)
    out.append(part(name, v, f, (0.20, 0.17, 0.06), layer='small', closed=False, flip=True))
    return place(out, rot=(0, math.pi / 2, 0))


def _flesh(R):
    def colour(g):
        # Own x runs from the melon's heart out to its skin.
        r = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', g.x, g.x), g.math('MULTIPLY', g.y, g.y)))
        w = g.math('ADD', r, g.math('MULTIPLY', g.math('SUBTRACT', g.noise(130, 3), 0.5), 0.004))
        grain = g.noise(420, 4, 0.65)
        red = g.mix(g.step(grain, 0.3, 0.72), (0.60, 0.022, 0.026), (0.80, 0.075, 0.055))
        pink = g.mix(g.step(w, R - 0.0155, R - 0.0095), red, (0.86, 0.42, 0.30))
        white = g.mix(g.step(w, R - 0.0105, R - 0.0065), pink, (0.72, 0.76, 0.42))
        return g.mix(g.step(w, R - 0.0048, R - 0.0022), white, (0.10, 0.24, 0.045))
    return colour


def slice_of(name, R=0.092, spread=50, t=0.017, start=0.016, seed=0, under=True):
    """A wedge cut from the melon, `t` thick, flat on z = 0: its heart end at x = start, its rind at x = R.
    `under`: seeds in its lower face too."""
    rnd = random.Random(seed)
    h = math.radians(spread) / 2
    arc = [(R * math.cos(a), R * math.sin(a)) for a in (h * (2 * i / 12 - 1) for i in range(13))]
    tip = [(start * math.cos(h) + 0.002, start * math.sin(h)), (start * 0.9, 0), (start * math.cos(h) + 0.002, -start * math.sin(h))]
    ring = arc + tip
    n, b = len(ring), 0.0012
    c = (sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n)
    inset = [(x + (c[0] - x) * b * 22, y + (c[1] - y) * b * 22) for x, y in ring]
    v = [(x, y, 0) for x, y in inset] + [(x, y, b) for x, y in ring] + [(x, y, t - b) for x, y in ring] + [(x, y, t) for x, y in inset]
    f = [tuple(range(n))[::-1], tuple(range(3 * n, 4 * n))]
    f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]
    flesh = part(name, v, f, material('feast_flesh', _flesh(R)), gloss=0.45, crease=50)
    # The rind's own face, a skin over the arc.
    r2 = R + 0.0004
    v = [(r2 * math.cos(a), r2 * math.sin(a), z) for z in (0.0006, t - 0.0006) for a in (h * (2 * i / 12 - 1) for i in range(13))]
    f = [(i, i + 1, i + 14, i + 13) for i in range(12)]
    rind = part(name, v, f, material('feast_rind_cut', lambda g: g.mix(g.step(g.math('SINE', g.math('ADD', g.math('MULTIPLY', g.angle(), 16.0), g.math('MULTIPLY', g.noise(60, 3), 5.0))), 0.1, 0.6), (0.016, 0.055, 0.014), (0.13, 0.24, 0.05))),
                gloss=0.5, crease=180, closed=False)
    out = [flesh, rind]
    # Seeds let into its faces.
    for face in (0, 1) if under else (1,):
        spots = []
        for _ in range(60):
            a, r = h * rnd.uniform(-0.76, 0.76), R * rnd.uniform(0.46, 0.76)
            if len(spots) < 7 and all(math.dist((r * math.cos(a), r * math.sin(a)), (q * math.cos(b), q * math.sin(b))) > 0.0115 for b, q in spots):
                spots.append((a, r))
        for a, r in spots:
            out += seed_at(name, (r * math.cos(a), r * math.sin(a), t if face else 0), a + rnd.uniform(-0.3, 0.3), up=1 if face else -1)
    return out


def seed_at(name, at, yaw, up=1):
    v, f = ball(0.0042, 0.0026, 0.0011, 8, 5, lambda p: (p[0], p[1] * (1 - 0.45 * max(0, -p[0] / 0.0042)), p[2]))
    return place([part(name, v, f, (0.022, 0.012, 0.008), layer='small', gloss=0.9, crease=180)], (at[0], at[1], at[2] + up * 0.0002), (0, 0, yaw))


# ---------------------------------------------------------------- ajil: nuts and dried fruit
def nut(name, kind, rnd):
    """One piece of ajil, or a dried fruit."""
    j = rnd.uniform(0.93, 1.07)
    small = dict(layer='small')
    if kind == 'pistachio':
        shell = drift(rnd, '#d9bd8c', 0.1)
        out = []
        for s in (-1, 1):
            # Half a shell, its open edge a rim; the two gape along one side.
            v, f = lathe([(0, 0.0052)] + [(0.0052 * math.sin(a), 0.0052 * math.cos(a)) for a in (math.pi / 2 * i / 3 for i in range(1, 4))] + [(0.0045, 0.0), (0.0042, 0.002), (0, 0.004)], 12)
            o = part(name, [(x * 1.75, y, z) for x, y, z in v], f, shell, gloss=0.25, crease=60, **small)
            out += place([o], (0, 0.0045 * math.cos(0.36), s * 0.0045 * math.sin(0.36)), (s * 0.36 + (0 if s > 0 else math.pi), 0, 0))
        v, f = ball(0.0076, 0.0040, 0.0037, 8, 6)
        out += place([part(name, v, f, lambda p: (0.24, 0.38, 0.05) if p[1] > -0.001 else (0.26, 0.11, 0.13), gloss=0.2, crease=180, **small)], (0, 0.0037, 0))
        return place(out, scale=j)
    if kind == 'almond':
        v, f = ball(0.0115, 0.0068, 0.0042, 9, 7, lambda p: (p[0], p[1] * (1 - 0.5 * max(0, p[0] / 0.0115) ** 1.5), p[2] * (1 - 0.25 * max(0, p[0] / 0.0115))))
        c = drift(rnd, '#8c5026', 0.14)
        return place([part(name, v, f, lambda p: tuple(k * (0.82 + 0.36 * (math.sin(p[1] * 2600) * 0.5 + 0.5)) for k in c), gloss=0.2, crease=180, **small)], scale=j)
    if kind == 'hazelnut':
        c, cap = drift(rnd, '#8a4a20', 0.12), lin('#c79f6a')
        v, f = ball(0.0068, 0.0068, 0.0071, 10, 7, lambda p: (p[0] * (1 - 0.18 * max(0, p[2] / 0.0071)), p[1] * (1 - 0.18 * max(0, p[2] / 0.0071)), p[2] * (1.1 if p[2] > 0 else 0.92)))
        return place([part(name, v, f, lambda p: cap if p[2] < -0.0045 else c, gloss=0.45, crease=180, **small)], scale=j)
    if kind == 'cashew':
        pts = [(0.0092 * math.cos(a) * 1.0, 0.0092 * math.sin(a), 0) for a in (math.pi * (-0.12 + 1.24 * i / 7) for i in range(8))]
        v, f = tube(pts, [0.0020, 0.0040, 0.0047, 0.0045, 0.0040, 0.0038, 0.0032, 0.0014], seg=9)
        return place([part(name, v, f, drift(rnd, '#d9b26c', 0.08), gloss=0.2, crease=180, **small)], (0, -0.004, 0), scale=j)
    if kind == 'walnut':
        # Half a kernel: two lobes with deep folds.
        c = drift(rnd, '#a8763f', 0.1)

        def folds(p):
            # Ridges run out from the groove, a mirror pair on either side of it.
            x, y, z = p
            q = 1 + 0.15 * math.sin(x * 830 + 2.2 * math.cos(abs(y) * 430)) + 0.06 * math.sin(abs(y) * 1300 + x * 500)
            return x * (0.94 + 0.06 * q), y * q, z * q * (1 - 0.62 * math.exp(-(y / 0.0015) ** 2))
        v, f = ball(0.0135, 0.0118, 0.0078, 26, 10, folds)
        return place([part(name, v, f, lambda p: tuple(k * (0.45 + 0.75 * min(1, (math.hypot(p[0], p[1], p[2] * 1.6) / 0.0135) ** 3)) for k in c), gloss=0.2, crease=180, **small)], scale=j)
    if kind == 'raisin':
        c = drift(rnd, rnd.choice(['#3a1a14', '#5a2a18', '#7d5a1e']), 0.2)
        v, f = ball(0.0068, 0.0042, 0.0038, 8, 6, lambda p: tuple(k * (1 + 0.16 * math.sin(p[0] * 1500 + p[1] * 1900 + p[2] * 1300)) for k in p))
        return place([part(name, v, f, c, gloss=0.35, crease=180, **small)], scale=j)
    if kind == 'fig':
        c = drift(rnd, '#b98f58', 0.12)
        v, f = lathe([(0, 0.0038), (0.0035, 0.0062), (0.0085, 0.0066), (0.0125, 0.0035), (0.0128, -0.001), (0.0095, -0.0045), (0.004, -0.0052), (0, -0.0048)], 14,
                     lambda a, r, z: (r * (1 + 0.05 * math.sin(7 * a + z * 400)), z))
        return place([part(name, v, f, lambda p: tuple(k * (0.8 + 0.3 * abs(math.sin(math.atan2(p[1], p[0]) * 7))) for k in c), gloss=0.12, crease=180, **small)], scale=j)
    if kind == 'apricot':
        c = drift(rnd, '#d8741c', 0.1)
        v, f = lathe([(0, 0.0012), (0.004, 0.0024), (0.0095, 0.0046), (0.0138, 0.0026), (0.0142, -0.0008), (0.0095, -0.0032), (0, -0.0026)], 13,
                     lambda a, r, z: (r * (1 + 0.06 * math.cos(2 * a) + 0.03 * math.sin(5 * a)), z + 0.0012 * math.sin(2 * a)))
        return place([part(name, v, f, c, gloss=0.3, crease=180, **small)], scale=j)
    if kind == 'seed':
        v, f = ball(0.0092, 0.0050, 0.0017, 9, 5, lambda p: (p[0], p[1] * (1 - 0.4 * max(0, p[0] / 0.0092)), p[2]))
        return place([part(name, v, f, drift(rnd, '#e8dcc0', 0.06), gloss=0.15, crease=180, **small)], scale=j)
    if kind == 'chickpea':
        v, f = ball(0.0048, 0.0046, 0.0044, 8, 6, lambda p: (p[0] + (0.0012 if p[0] > 0.004 else 0), p[1], p[2]))
        return place([part(name, v, f, drift(rnd, '#dcb468', 0.1), gloss=0.12, crease=180, **small)], scale=j)
    raise ValueError(kind)


def whole_walnut(name, seed=0):
    """In its shell, a ridge round its seam."""
    def folds(p):
        x, y, z = p
        q = 1 + 0.035 * math.sin(x * 420 + 3 * math.sin(z * 300 + seed)) * math.cos(z * 380) + 0.05 * math.exp(-(y / 0.0014) ** 2)
        return x * q, y * q, z * q
    v, f = ball(0.0185, 0.0172, 0.0172, 24, 16, folds)
    return [part(name, v, f, lambda p: tuple(k * (0.8 + 0.25 * math.sin(p[0] * 420 + 3 * math.sin(p[2] * 300 + seed)) * math.cos(p[2] * 380)) for k in lin('#b08450')), layer='small', gloss=0.15, crease=180)]
