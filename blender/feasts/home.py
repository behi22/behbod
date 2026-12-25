"""An ordinary day's own things: closed books, reading glasses, an enamel vase with narcissus and a rolled backgammon
cloth. Each stands on z = 0 round its own middle."""
import math
from mathutils import Matrix, Vector
from .kit import part, lathe, ball, tube, rounded_box, place, material, lin, smooth_path, PICTURES, TAU
from .ware import CLEAR, GOLD, part as ware_part


# ---------------------------------------------------------------- books
def book(name, picture, W=0.135, D=0.200, T=0.026):
    """Closed, its front up: a Persian book opens from the right, so its spine is at +x. The picture is the front and,
    beside it, the spine."""
    board, out = 0.0026, []
    front, page = 675 / 800, D - 0.006
    paint = material(f'leather_{picture}', lambda g: g.picture(f'{PICTURES}/{picture}.png', g.uvs(), 'EXTEND'))
    fine = lambda o: (o.__setitem__('detail', 2.2), o)[1]
    for z, up in ((0.0, False), (T - board, True)):
        v, f = rounded_box(W - 0.004, D, board, 0.0009, 2)
        v = [(x - 0.002, y, h) for x, y, h in v]
        uv = [((x / W + 0.5) * front, y / D + 0.5) for x, y, _ in v]
        o = part(name, v, f, paint, gloss=0.42, crease=50, uv=uv)
        out += place([fine(o) if up else o], (0, 0, z))
    # The spine: rounded over the pages, its joints pressed in beside the boards, five raised bands across it.
    n, ys = 13, sorted({-D / 2, D / 2, *(D * (0.5 - c / 1000) + e for c in (180, 380, 640, 820) for e in (-0.0030, -0.0012, 0.0012, 0.0030))})
    ribs = [D * (0.5 - c / 1000) for c in (180, 380, 640, 820)]
    v, uv = [], []
    for y in ys:
        rib = 0.0011 if any(abs(y - r) < 0.0013 for r in ribs) else 0.0
        for i in range(n):
            a = math.pi * (i / (n - 1) - 0.5)
            v.append((W / 2 - 0.0035 + (0.0065 + rib) * math.cos(a), y, T / 2 + (T / 2 - 0.0004 + rib * 0.4) * math.sin(a)))
            uv.append((front + 0.004 + (1 - front - 0.008) * i / (n - 1), y / D + 0.5))
    f = [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(len(ys) - 1) for i in range(n)]
    f += [tuple(range(n)), tuple((len(ys) - 1) * n + i for i in reversed(range(n)))]
    out.append(fine(part(name, v, f, paint, gloss=0.42, crease=50, uv=uv)))
    # The pages: leaf on leaf, the fore edge hollowed.
    leaves = material('leaves', lambda g: g.mix(g.step(g.math('SINE', g.math('MULTIPLY', g.z, 4200.0)), -0.2, 0.6), (0.46, 0.35, 0.19), (0.74, 0.62, 0.41)))
    x0, x1, lo, hi = -W / 2 + 0.0045, W / 2 - 0.004, board + 0.0001, T - board - 0.0001
    rows = [(x0 + 0.0016 * math.cos(math.pi * (i / 6 - 0.5)), lo + (hi - lo) * i / 6) for i in range(7)]
    v = [(x, s * page / 2, z) for s in (-1, 1) for x, z in [(x1, lo), *rows, (x1, hi)]]
    m = len(rows) + 2
    f = [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)] + [tuple(range(m)), tuple(range(m, 2 * m))[::-1]]
    out.append(part(name, v, f, leaves, gloss=0.08, crease=50))
    return out


def spectacles(name):
    """Thin gold-rimmed reading glasses, folded, lying lenses up."""
    out, r, wire = [], 0.0205, 0.0009
    for s in (-1, 1):
        ring = [(s * 0.0325 + r * 1.12 * math.cos(a), r * 0.92 * math.sin(a), 0.0065 + 0.0016 * math.cos(a) * s) for a in (TAU * i / 28 for i in range(29))]
        v, f = tube(ring, wire, seg=6, caps=False)
        out.append(part(name, v, f, GOLD, layer='small', gloss=0.8, metal=1.0, crease=180))
        v = [(0.0, 0.0, 0.0)] + [(r * 1.09 * math.cos(a), r * 0.89 * math.sin(a), 0.0016 * math.cos(a) * s) for a in (TAU * i / 28 for i in range(28))]
        for z, up in ((0.0005, 1), (-0.0005, -1)):
            f = [(0, i + 1, (i + 1) % 28 + 1)[::up] for i in range(28)]
            out += place([part(name, [(x, y, q + (0.0014 if i == 0 else 0)) for i, (x, y, q) in enumerate(v)], f, CLEAR, layer='glass', gloss=0.03, crease=180, closed=False)], (s * 0.0325, 0, 0.0065 + z))
        # Its arm, folded behind, a dark tip hooked at the end.
        y = 0.0205 + (0.0022 if s > 0 else 0)
        arm = smooth_path([(s * 0.0565, 0.004, 0.0068), (s * 0.0572, y, 0.0068), (s * 0.045, y + 0.0006, 0.0060), (-s * 0.030, y + 0.0016, 0.0046), (-s * 0.052, y + 0.0040, 0.0030)], 22)
        v, f = tube(arm, [wire * (1 if i < 14 else 1.5) for i in range(22)], seg=6)
        out.append(part(name, v, f, lambda p, s=s: (0.05, 0.022, 0.012) if -s * p[0] > 0.012 and p[1] > 0.018 else GOLD, layer='small', gloss=0.7, crease=180))
    v, f = tube(smooth_path([(-0.0102, 0.0035, 0.0078), (-0.004, 0.0074, 0.0088), (0.004, 0.0074, 0.0088), (0.0102, 0.0035, 0.0078)], 9), wire, seg=6)
    out.append(part(name, v, f, GOLD, layer='small', gloss=0.8, metal=1.0, crease=180))
    return out


# ---------------------------------------------------------------- enamel vase and narcissus
def vase(name, h=0.150):
    """Isfahan enamel: a round belly, a slim neck and an open lip. Returns the parts and its mouth's height and radius."""
    outer = smooth_path([(0.023, 0.006, 0), (0.030, 0.014, 0), (0.0445, 0.040, 0), (0.0455, 0.062, 0), (0.033, 0.088, 0), (0.0185, 0.108, 0), (0.0165, 0.126, 0), (0.0205, h - 0.006, 0), (0.0275, h, 0)], 30)
    prof = [(0, 0.0015), (0.0245, 0.0015), (0.0262, 0.0), (0.0270, 0.0020), (0.0240, 0.0046)] + [(r, z) for r, z, _ in outer] + [(0.0268, h + 0.0009), (0.0252, h - 0.0004)] + [(r - 0.0026, z) for r, z, _ in reversed(outer[17:-1])] + [(0, outer[17][1] - 0.001)]
    v, f = lathe(prof, 60)
    blue, dark = (0.012, 0.055, 0.30), (0.004, 0.016, 0.09)

    def paint(g):
        up = g.math('DIVIDE', g.z, h)
        u = g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), 5.0)
        belly = g.picture(f'{PICTURES}/enamel.png', g.vec(u, g.math('ADD', g.math('MULTIPLY', up, 1.36), 0.055)))
        # The neck: rows of white lozenges on blue, each with a red heart, every row shifted half a step.
        row = g.math('MULTIPLY', g.z, 1 / 0.0092)
        shift = g.math('MULTIPLY', g.math('FLOORED_MODULO', g.math('FLOOR', row), 2.0), 0.5)
        across = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', g.math('ADD', g.math('MULTIPLY', u, 2.0), shift)), 0.5))
        far = g.math('ADD', g.math('MULTIPLY', across, 1.15), g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', row), 0.5)))
        neck = g.mix(g.step(far, 0.12, 0.08), g.mix(g.step(far, 0.36, 0.32), blue, (0.75, 0.72, 0.62)), (0.42, 0.040, 0.030))
        body = g.mix(g.step(up, 0.660, 0.664), belly, neck)
        for at, wide in ((0.655, 0.010), (0.675, 0.004), (0.925, 0.006), (0.992, 0.016), (0.045, 0.012)):
            body = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', up, at)), wide, wide * 0.7), body, GOLD)
        inside = g.math('MULTIPLY', g.step(g.radius(), 0.0151, 0.0143), g.step(up, 0.70, 0.74))
        return g.mix(inside, body, dark)
    return [ware_part(name, v, f, material(f'enamel_{name}', paint), gloss=0.95, crease=50)], h, 0.0165


def _petal(name, at, m, long, wide, colour, cup):
    """One white petal, hollowed and a little pinched at its tip; its two sides meet all round its rim."""
    v, n = [], 6
    for i in range(n):
        t = i / (n - 1)
        w = wide / 2 * math.sin(math.pi * min(1, 0.10 + 0.86 * t)) ** 0.75
        rise = long * cup * math.sin(t * 2.2)
        v += [(long * t, -w, rise + w * 0.30), (long * t, 0, rise), (long * t, w, rise + w * 0.30)]
    f = [q for i in range(n - 1) for q in ((i * 3, i * 3 + 3, i * 3 + 4, i * 3 + 1), (i * 3 + 1, i * 3 + 4, i * 3 + 5, i * 3 + 2))]
    # Its other side hangs from the same rim, a hair lower along the middle.
    k = len(v)
    v += [(x, y, z - 0.0004) for x, y, z in v[4:-3:3]]
    under = [1, *range(k, k + n - 2), k - 2]
    f += [q for i in range(n - 1) for q in ((i * 3, under[i], under[i + 1], i * 3 + 3), (under[i], i * 3 + 2, i * 3 + 5, under[i + 1]))]
    shade = lambda p: tuple(c * (0.80 + 0.20 * min(1.0, p[0] / (long * 0.45))) for c in colour)
    return place([ware_part(name, v, f, shade, layer='small', gloss=0.15, crease=110, closed=False)], at, m)


def _blade(name, path, widths, side, colour, gloss=0.35, thick=0.0008):
    """A leaf along points, folded a little down its middle; `side` runs across it. Closed all round its rim."""
    v, f, n, side = [], [], len(path), Vector(side)
    for i, p in enumerate(path):
        t = (Vector(path[min(n - 1, i + 1)]) - Vector(path[max(0, i - 1)])).normalized()
        s = (side - t * side.dot(t)).normalized()
        up, w = t.cross(s), widths[i] / 2
        p = Vector(p)
        v += [p - s * w + up * w * 0.30, p + up * thick / 2, p + s * w + up * w * 0.30, p - up * thick / 2]
    f = [tuple(a + b for b in q) for a in range(0, 4 * (n - 1), 4) for q in ((0, 4, 5, 1), (1, 5, 6, 2), (0, 3, 7, 4), (3, 2, 6, 7))]
    f += [(0, 1, 2, 3), tuple(4 * (n - 1) + i for i in (3, 2, 1, 0))]
    return ware_part(name, v, f, colour, layer='small', gloss=gloss, crease=110, closed=False)


def narcissus(name, rnd, mouth, r, blooms=9):
    """Shiraz narcissus standing in a vase's mouth: strap leaves, bent necks, white petals round a yellow cup. Made as ware
    is, so the packer hardly thins it: a petal's two sides must keep one rim."""
    out, spots = [], []
    white, cup, green = (0.86, 0.85, 0.76), (0.80, 0.42, 0.02), (0.085, 0.20, 0.035)
    for i in range(blooms):
        a, lean = TAU * i / blooms * 2 + 0.35 * i, 0.012 + 0.052 * ((i * 5) % blooms) / blooms
        d = Vector((math.cos(a), math.sin(a), 0))
        tall = 0.155 - 0.8 * lean + rnd.uniform(-0.012, 0.012)
        foot = Vector((d.x * r * 0.45, d.y * r * 0.45, mouth - 0.022))
        lip = Vector((d.x * r * 0.62, d.y * r * 0.62, mouth + 0.004))
        top = Vector((d.x * (r + lean), d.y * (r + lean), mouth + tall))
        spots.append(top)
        face = (d + Vector((rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3), 0.10))).normalized()
        path = smooth_path([tuple(foot), tuple(lip), tuple(lip.lerp(top, 0.55) - d * lean * 0.12), tuple(top - Vector((0, 0, 0.006))), tuple(top + face * 0.007 + Vector((0, 0, 0.002))), tuple(top + face * 0.017)], 15)
        v, f = tube(path, [0.0021] * 11 + [0.0017, 0.0018, 0.0026, 0.0030], seg=7)
        out.append(ware_part(name, v, f, lambda p, z=top.z: tuple(c * (1.0 if p[2] < z - 0.004 else 1.25) for c in green), layer='small', gloss=0.3, crease=180))
        # The dry sheath the bud came out of.
        sheath = smooth_path([tuple(top - Vector((0, 0, 0.007))), tuple(top - d * 0.004 + Vector((0, 0, 0.004))), tuple(top - d * 0.011 + Vector((0, 0, 0.008)))], 6)
        out.append(_blade(name, sheath, [0.0035, 0.0060, 0.0068, 0.0058, 0.0036, 0.0008], (-d.y, d.x, 0), lin('#b59a6a'), gloss=0.1, thick=0.0005))
        at = Vector(path[-1])
        turn = Vector((0, 0, 1)).rotation_difference(face).to_matrix()
        size = rnd.uniform(0.94, 1.08)
        for k in range(6):
            b = TAU * k / 6 + 0.3 * i
            _m = turn @ Matrix.Rotation(b, 3, 'Z') @ Matrix.Rotation(-0.05 + (0.10 if k % 2 else 0.0), 3, 'Y')
            out += _petal(name, at + turn @ Vector((0, 0, 0.0004 + 0.0006 * (k % 2))), _m, 0.0205 * size, 0.0150 * size, white, 0.10)
        v, f = lathe([(0, 0.0012), (0.0042, 0.0014), (0.0058, 0.0048), (0.0068, 0.0084), (0.0066, 0.0086), (0.0054, 0.0050), (0.0036, 0.0026), (0, 0.0024)], 20, lambda q, rr, z: (rr * (1 + (0.05 * math.cos(10 * q) if z > 0.008 else 0)), z))
        out += place([ware_part(name, v, f, lambda p: tuple(c * (0.55 + 0.55 * min(1, p[2] / 0.0084)) for c in cup), layer='small', gloss=0.3, crease=180)], at, turn)
        for k in range(3):
            v, f = ball(0.0009, 0.0009, 0.0021, 5, 4)
            q = turn @ Vector((0.0017 * math.cos(k * 2.09), 0.0017 * math.sin(k * 2.09), 0.0050))
            out += place([ware_part(name, v, f, (0.72, 0.52, 0.06), layer='small', crease=180)], at + q, turn)
    # Leaves: long straps, hollowed, their tips turning over.
    for i in range(8):
        a = TAU * i / 8 + 0.35
        d = Vector((math.cos(a), math.sin(a), 0))
        reach, tall = rnd.uniform(0.035, 0.085), rnd.uniform(0.085, 0.135)
        p = [Vector((d.x * r * 0.62, d.y * r * 0.62, mouth - 0.016)), Vector((d.x * r * 0.74, d.y * r * 0.74, mouth + 0.008)), Vector((d.x * (r + reach * 0.35), d.y * (r + reach * 0.35), mouth + tall * 0.72)), Vector((d.x * (r + reach * 0.75), d.y * (r + reach * 0.75), mouth + tall)), Vector((d.x * (r + reach), d.y * (r + reach), mouth + tall * (0.96 if i % 2 else 0.80)))]
        path = smooth_path([tuple(q) for q in p], 14)
        out.append(_blade(name, path, [0.0085 * math.sin(math.pi * min(1.0, 0.30 + 0.68 * k / 13)) ** 0.7 for k in range(14)], (-d.y, d.x, 0),
                          lambda q, m=mouth: tuple(c * (0.75 + 2.2 * max(0.0, q[2] - m)) for c in green)))
    return out


# ---------------------------------------------------------------- the low shelf
def rolled_nard(name, rnd, length=0.350):
    """A travelling backgammon cloth, rolled: its points show round the roll, its layers at the ends, two ties round it."""
    turns, r0, pitch, thick = 3.4, 0.0085, 0.0062, 0.0050
    n = 90
    path = [(r0 + pitch * TAU * turns * i / (n - 1) / TAU, TAU * turns * i / (n - 1)) for i in range(n)]
    outer, inner = [], []
    for q, a in path:
        outer.append(((q + thick / 2) * math.cos(a), (q + thick / 2) * math.sin(a)))
        inner.append(((q - thick / 2) * math.cos(a), (q - thick / 2) * math.sin(a)))
    R = path[-1][0] + thick / 2
    ring = outer + inner[::-1]
    m = len(ring)
    v = [(s * length / 2, y, z + R) for s in (-1, 1) for y, z in ring]
    f = [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)]
    f += [q for i in range(n - 1) for q in ((i, m - 1 - i, m - 2 - i, i + 1), (m + i, m + i + 1, m + m - 2 - i, m + m - 1 - i))]

    def cloth_(g):
        # Tall points of ivory and gold along the roll, on brown felt, a gold line at each end.
        cell = g.math('MULTIPLY', g.x, 1 / 0.0265)
        across = g.math('ABSOLUTE', g.math('SUBTRACT', g.math('FRACT', cell), 0.5))
        up = g.math('DIVIDE', g.math('ADD', g.math('ARCTAN2', g.math('SUBTRACT', g.z, R), g.y), 0.6), 2.0)
        point = g.math('MULTIPLY', g.step(g.math('SUBTRACT', g.math('MULTIPLY', g.math('SUBTRACT', 1.0, up), 0.46), across), 0.0, 0.03), g.step(up, 0.0, 0.01))
        turn = g.step(g.math('SINE', g.math('MULTIPLY', cell, math.pi)), -0.05, 0.05)
        felt = g.mix(g.step(g.noise(420, 3), 0.35, 0.7), (0.085, 0.030, 0.018), (0.125, 0.047, 0.028))
        body = g.mix(point, felt, g.mix(turn, (0.46, 0.27, 0.085), (0.62, 0.52, 0.34)))
        far = g.math('ABSOLUTE', g.x)
        body = g.mix(g.math('MULTIPLY', g.step(far, length / 2 - 0.011, length / 2 - 0.0104), g.step(far, length / 2 - 0.0075, length / 2 - 0.0081)), body, (0.50, 0.32, 0.09))
        # Its cut ends show the felt.
        return g.mix(g.step(far, length / 2 - 0.0006, length / 2 - 0.0003), body, felt)
    out = [part(name, v, f, material('nard_cloth', cloth_), gloss=0.05, crease=50)]
    for x in (-0.085, 0.085):
        hoop = [(x + 0.0008 * math.sin(3 * a), (R + 0.0013) * math.cos(a), R + (R + 0.0013) * math.sin(a)) for a in (TAU * i / 40 for i in range(41))]
        v, f = tube(hoop, 0.0021, seg=6, caps=False)
        out.append(part(name, v, f, (0.42, 0.25, 0.07), layer='small', gloss=0.3, crease=180))
        top = Vector((x, R * 0.42, R + R * 0.93))
        for s in (-1, 1):
            loop = smooth_path([tuple(top), tuple(top + Vector((s * 0.010, 0.002, 0.007))), tuple(top + Vector((s * 0.017, 0.006, 0.002))), tuple(top + Vector((s * 0.008, 0.004, 0.0015))), tuple(top)], 13)
            v, f = tube(loop, 0.0015, seg=5)
            out.append(part(name, v, f, (0.42, 0.25, 0.07), layer='small', gloss=0.3, crease=180))
        v, f = ball(0.0036, seg=8, rings=6)
        out += place([part(name, v, f, (0.42, 0.25, 0.07), layer='small', gloss=0.3, crease=180)], top + Vector((0, 0, 0.001)))
    return out
