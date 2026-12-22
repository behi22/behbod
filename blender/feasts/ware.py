"""The tables' dishes, candles, books and sweets, each built standing on z = 0 round its own middle."""
import math, random
from mathutils import Matrix
from . import kit
from .kit import lathe, ball, tube, rounded_box, place, material, drift, lin, smooth_path, PICTURES, TAU

BRASS = (0.62, 0.37, 0.10)
GOLD = (0.72, 0.46, 0.13)
CLEAR = (0.93, 0.96, 0.97)           # glass keeps this much of the light that crosses one of its sides



def part(*args, **kw):
    """A dish's rim shows every side it lacks, so the packer thins these with more care than fruit and nuts."""
    o = kit.part(*args, **kw)
    o['ware'] = True
    return o


# ---------------------------------------------------------------- enamel ware (Isfahan's minakari)
def bowl(name, r=0.12, h=0.075, foot=0.05, stem=0.0, times=8, inner='#e9e3d2'):
    """An enamelled bowl on a foot: painted outside, plain glaze inside with a painted rim. Returns the parts and the
    inside's bottom height."""
    lift = 0.008 + stem
    out = [(0, 0.002), (foot - 0.004, 0.002), (foot, 0.0), (foot, 0.003)]
    if stem:
        out += [(foot * 0.8, 0.007), (foot * 0.42, 0.014), (foot * 0.36, stem * 0.55), (foot * 0.5, stem * 0.72), (foot * 0.4, stem * 0.86)]
    out += [(foot * 0.86, lift - 0.002)]
    curve = smooth_path([(foot * 0.9, lift, 0), (r * 0.62, lift + h * 0.10, 0), (r * 0.87, lift + h * 0.40, 0), (r * 0.97, lift + h * 0.76, 0), (r, lift + h, 0)], 12)
    out += [(x, z) for x, z, _ in curve]
    t = 0.0035
    rim = [(r - t * 0.3, lift + h + 0.0016), (r - t, lift + h)]
    inside = [(x - t, max(z, lift + 0.004) + (0.003 if i < 3 else 0)) for i, (x, z, _) in enumerate(reversed(curve)) if i > 0]
    prof = out + rim + inside + [(0, lift + 0.0065)]
    v, f = lathe(prof, 72)
    glaze = lin(inner) if isinstance(inner, str) else inner
    base, top = lift, lift + h

    def paint(g):
        side = g.math('DIVIDE', g.math('SUBTRACT', g.z, base), top - base)
        u = g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), float(times))
        pic = g.picture(f'{PICTURES}/enamel.png', g.vec(u, g.math('ADD', g.math('MULTIPLY', side, 0.97), 0.02)))
        # Which side of the wall a point is on: the inside lies nearer the axis than the wall's middle at its height.
        mid = [(z, x - t / 2) for x, z, _ in curve]
        ramp = g.nt.nodes.new('ShaderNodeFloatCurve')
        cu = ramp.mapping.curves[0]
        while len(cu.points) > 2:
            cu.points.remove(cu.points[-1])
        pts = [(0.0, mid[0][1] / r)] + [((z - base) / (top - base), x / r) for z, x in mid[1:]]
        for i, (a, b) in enumerate(pts):
            if i < 2:
                cu.points[i].location = (a, b)
            else:
                cu.points.new(a, b)
        ramp.mapping.update()
        g.nt.links.new(side, ramp.inputs[1])
        inner_k = g.step(g.math('SUBTRACT', ramp.outputs[0], g.math('DIVIDE', g.radius(), r)), 0.002, 0.004)
        # Inside: glaze, a blue line and a gold one under the rim.
        ring = g.mix(g.step(side, 0.80, 0.81), glaze, (0.028, 0.10, 0.42))
        ring = g.mix(g.step(side, 0.86, 0.87), ring, glaze)
        ring = g.mix(g.step(side, 0.95, 0.96), ring, GOLD)
        body = g.mix(inner_k, pic, ring)
        return g.mix(g.step(g.z, base + 0.0005, base - 0.0005), body, GOLD)
    return [part(name, v, f, material(f'enamel_{name}', paint), gloss=0.9, crease=50)], lift + 0.0065


def filling(name, r, z, h, colour):
    """What lies deeper in a full bowl than anyone sees: a low mound the pieces on top rest on."""
    v, f = lathe([(0, z + h)] + [(r * math.sin(a), z + h * math.cos(a)) for a in (math.pi / 2 * i / 5 for i in range(1, 6))], 28)
    return part(name, v, f, colour, layer='small', crease=180, closed=False)


def plate(name, r=0.08, h=0.014, flat=0.62, times=8, ground=(0.78, 0.74, 0.64), band=(0.72, 0.99), deep=False):
    """A shallow plate: plain glaze in the middle, the enamel's flowers round its brim. Things stand at the returned height.
    `deep`: its wall is too steep for the flowers, so it is blue with a string of white beads and a gold lip."""
    t = 0.003
    prof = [(0, 0.0015), (r * 0.5, 0.0015), (r * 0.53, 0.0), (r * 0.56, 0.0015), (r * (flat + 0.10), 0.004), (r * 0.9, h * 0.8), (r, h), (r - 0.0008, h + 0.0016), (r * 0.9, h * 0.8 + t), (r * (flat + 0.08), 0.004 + t), (r * flat, 0.0022 + t), (0, 0.0022 + t)]
    v, f = lathe(prof, 80)

    def paint(g):
        k = g.math('DIVIDE', g.radius(), r)
        u = g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), float(times))
        w = g.math('DIVIDE', g.math('SUBTRACT', k, band[0]), 1.0 - band[0])
        pic = g.picture(f'{PICTURES}/enamel.png', g.vec(u, g.math('ADD', g.math('MULTIPLY', w, 0.80), 0.19)))
        if deep:
            cell = TAU * r / (times * 5)
            across = g.math('MULTIPLY', g.math('SUBTRACT', g.math('FRACT', g.math('MULTIPLY', u, 5.0)), 0.5), cell)
            bead = g.math('SQRT', g.math('ADD', g.math('POWER', across, 2.0), g.math('POWER', g.math('SUBTRACT', g.z, h * 0.56), 2.0)))
            pic = g.mix(g.step(bead, h * 0.17, h * 0.14), (0.028, 0.10, 0.42), (0.80, 0.78, 0.70))
            pic = g.mix(g.step(bead, h * 0.075, h * 0.055), pic, (0.62, 0.10, 0.07))
            pic = g.mix(g.step(g.z, h * 0.90, h * 0.93), pic, GOLD)
        body = g.mix(g.step(k, band[0] - 0.002, band[0] + 0.002), ground, pic)
        body = g.mix(g.math('MULTIPLY', g.step(k, band[0] - 0.045, band[0] - 0.040), g.step(k, band[0] - 0.010, band[0] - 0.014)), body, GOLD)
        # A small rose in the middle.
        petals = g.math('ADD', 0.115, g.math('MULTIPLY', g.math('SINE', g.math('MULTIPLY', g.angle(), 8.0)), 0.035))
        body = g.mix(g.step(g.math('SUBTRACT', petals, k), 0.0, 0.006), body, (0.05, 0.16, 0.50))
        body = g.mix(g.step(k, 0.062, 0.056), body, GOLD)
        return body
    return [part(name, v, f, material(f'enamel_{name}', paint), gloss=0.9, crease=50)], 0.0022 + t


# ---------------------------------------------------------------- brass, candles
def tray(name, rx=0.13, ry=0.09, h=0.012):
    """An oval brass tray, its rim beaded, its floor chased with rings and petals."""
    prof = [(0, 0.0), (0.93, 0.0), (0.965, 0.004), (1.0, h), (1.006, h + 0.0012), (0.996, h + 0.0022), (0.978, h + 0.0004), (0.952, 0.0042), (0.92, 0.0022), (0, 0.0022)]
    v, f = lathe(prof, 144, lambda a, r, z: (r, z + (0.0009 * abs(math.sin(18 * a)) if r > 0.99 else 0)))
    v = [(x * rx, y * ry, z) for x, y, z in v]

    def paint(g):
        x, y = g.math('DIVIDE', g.x, rx), g.math('DIVIDE', g.y, ry)
        k = g.math('SQRT', g.math('ADD', g.math('MULTIPLY', x, x), g.math('MULTIPLY', y, y)))
        a = g.math('ARCTAN2', y, x)
        body = g.mix(g.step(g.noise(40, 3), 0.35, 0.7), (0.55, 0.32, 0.085), (0.68, 0.42, 0.125))
        cut = (0.20, 0.105, 0.028)
        for q in (0.34, 0.86, 0.90):
            body = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', k, q)), 0.008, 0.004), body, cut)
        wave = g.math('ADD', 0.62, g.math('MULTIPLY', g.math('ABSOLUTE', g.math('SINE', g.math('MULTIPLY', a, 12.0))), 0.20))
        body = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', k, wave)), 0.014, 0.007), body, cut)
        rose = g.math('ADD', 0.10, g.math('MULTIPLY', g.math('ABSOLUTE', g.math('COSINE', g.math('MULTIPLY', a, 5.0))), 0.18))
        body = g.mix(g.step(g.math('ABSOLUTE', g.math('SUBTRACT', k, rose)), 0.014, 0.007), body, cut)
        dots = g.math('MULTIPLY', g.step(g.math('SINE', g.math('MULTIPLY', a, 48.0)), 0.5, 0.8), g.step(g.math('ABSOLUTE', g.math('SUBTRACT', k, 0.88)), 0.011, 0.007))
        return g.mix(dots, body, cut)
    return [part(name, v, f, material(f'brass_{name}', paint), gloss=0.75, metal=1.0, crease=50)], 0.0022


def candlestick(name, h=0.11):
    """Turned brass: a stepped foot, a baluster and a drip pan. Returns the parts and the cup's height."""
    k = h / 0.11
    prof = [(0, 0.0), (0.040, 0.0), (0.0415, 0.0025), (0.0405, 0.005), (0.036, 0.007), (0.034, 0.0105), (0.028, 0.0125), (0.019, 0.0165), (0.0115, 0.022), (0.0088, 0.029),
            (0.0125, 0.0325), (0.0128, 0.0355), (0.009, 0.039), (0.0078, 0.044), (0.0100, 0.052), (0.0132, 0.060), (0.0136, 0.065), (0.0108, 0.072), (0.0074, 0.078),
            (0.0102, 0.0805), (0.0102, 0.083), (0.0072, 0.086), (0.0090, 0.0885), (0.0225, 0.0915), (0.0245, 0.0945), (0.0235, 0.0958), (0.0135, 0.0945), (0.0135, 0.108),
            (0.0148, 0.110), (0.0140, 0.1112), (0.0116, 0.1108), (0.0116, 0.100), (0, 0.100)]
    v, f = lathe([(r, z * k if z < 0.0915 else z + 0.0915 * (k - 1)) for r, z in prof], 44)
    dark = tuple(c * 0.55 for c in BRASS)
    waist = {round(z * k, 4) for r, z in prof if r < 0.0092}
    return [part(name, v, f, lambda p: dark if round(p[2], 4) in waist else BRASS, layer='small', gloss=0.8, metal=1.0, crease=60)], h - 0.010


def candle(name, r=0.0108, h=0.13, colour='#efe3cc', seed=0, drips=5):
    """A taper with a melted cup, runs of wax down one side and a burnt wick. Returns the parts and the flame's foot."""
    rnd = random.Random(seed)
    runs = [(rnd.uniform(0, TAU), rnd.uniform(0.012, 0.05), rnd.uniform(0.0016, 0.0026)) for _ in range(drips)]

    def wax(a, rr, z):
        if rr < r * 0.9:
            return rr, z
        k = 0.0
        for b, length, fat in runs:
            d = abs((a - b + math.pi) % TAU - math.pi) * r
            down = h - z
            if d < 0.004 and down < length:
                k = max(k, fat * (1 - (d / 0.004) ** 2) * (0.55 + 0.45 * math.exp(-((down - length * 0.86) / 0.0045) ** 2)))
        edge = 0.0011 * math.sin(2 * a + seed) if z > h - 0.003 else 0
        return rr + k, z + edge
    # Close rings where the cup's lip ends, or the dark inside the cup would run up the wax.
    zs = [0.0, 0.0106, 0.0122, 0.018, h * 0.3, h * 0.6] + [h - 0.05 + 0.05 * i / 11 for i in range(12)]
    zs = sorted({round(z, 5) for z in zs})
    prof = [(0, 0)] + [(r, z) for z in zs] + [(r * 0.86, h + 0.0004), (r * 0.62, h - 0.0024), (r * 0.25, h - 0.0036), (0, h - 0.0036)]
    c = lin(colour)
    v, f = lathe(prof, 36, wax)
    # Lit from inside near the flame, as wax is.
    glow = lambda p: tuple(min(0.95, k * (1 + 0.35 * max(0, 1 - (h - p[2]) / 0.03))) for k in c)
    out = [part(name, v, f, glow, layer='small', gloss=0.35, crease=70)]
    v, f = tube([(0, 0, h - 0.004), (0.0002, 0, h + 0.003), (0.0009, 0.0003, h + 0.0072)], [0.0009, 0.0008, 0.0006], seg=6)
    out.append(part(name, v, f, (0.012, 0.009, 0.007), layer='small'))
    return out, h + 0.0045


def votive(name, r=0.030, h=0.042, tint=(0.42, 0.012, 0.02)):
    """A tealight in a cut red glass. Returns the parts and the flame's foot."""
    def cut(a, rr, z):
        return (rr * (1 + 0.035 * abs(math.sin(9 * a))) if rr > r * 0.7 and 0.006 < z < h * 0.86 else rr), z
    prof = [(0, 0.0), (r * 0.80, 0.0), (r * 0.86, 0.003), (r * 0.93, h * 0.35), (r * 0.98, h * 0.75), (r, h), (r - 0.0012, h + 0.0008), (r - 0.0026, h - 0.0004), (r * 0.98 - 0.003, h * 0.75), (r * 0.93 - 0.003, h * 0.35), (r * 0.82 - 0.002, 0.0055), (0, 0.005)]
    v, f = lathe(prof, 72, cut)
    out = [part(name, v, f, tint, layer='glass', gloss=0.80, crease=60)]
    v, f = lathe([(0, 0.0056), (0.0188, 0.0056), (0.0190, 0.017), (0.0182, 0.0176), (0.0176, 0.0168), (0.0172, 0.0150), (0.004, 0.0138), (0, 0.0138)], 40)
    out.append(part(name, v, f, lambda p: (0.58, 0.60, 0.62) if math.hypot(p[0], p[1]) > 0.0174 else (0.86, 0.78, 0.66), layer='small', gloss=0.4, crease=50))
    v, f = tube([(0, 0, 0.0136), (0.0005, 0, 0.0185), (0.0011, 0, 0.0215)], [0.0008, 0.0007, 0.0005], seg=5)
    out.append(part(name, v, f, (0.012, 0.009, 0.007), layer='small'))
    return out, 0.0195


# ---------------------------------------------------------------- tea
def estekan(name, saucer=True, tea=0.72):
    """A waisted tea glass, full of dark red tea, on its saucer."""
    out, lift = [], 0.0
    if saucer:
        r, h = 0.046, 0.0105
        v, f = lathe([(0, 0.001), (0.022, 0.001), (0.023, 0.0), (0.0245, 0.001), (0.033, 0.004), (r, h), (r - 0.0007, h + 0.0011), (r - 0.0020, h + 0.0004), (r - 0.0022, h + 0.0003), (0.0385, 0.0080), (0.0383, 0.0079), (0.033, 0.0062), (0.0215, 0.0034), (0.0205, 0.0044), (0.0195, 0.0032), (0, 0.0030)], 64)

        def paint(p):
            q = math.hypot(p[0], p[1])
            return GOLD if q > r - 0.0021 else (0.50, 0.03, 0.045) if q > 0.0384 else (0.80, 0.76, 0.68)
        out.append(part(name, v, f, paint, layer='small', gloss=0.9, crease=50))
        lift = 0.0033
    H = 0.082
    wall = smooth_path([(0.0170, 0, 0), (0.0215, 0.010, 0), (0.0235, 0.022, 0), (0.0205, 0.036, 0), (0.0195, 0.044, 0), (0.0230, 0.060, 0), (0.0275, H, 0)], 16)
    t = 0.0013
    prof = [(0, 0.0005), (0.0165, 0.0)] + [(x, z) for x, z, _ in wall] + [(wall[-1][0] - t * 0.5, H + 0.0006)] + [(x - t, max(z, 0.0055)) for x, z, _ in reversed(wall)] + [(0, 0.005)]
    v, f = lathe(prof, 56)
    out += place([part(name, v, f, CLEAR, layer='glass', gloss=0.04, crease=60)], (0, 0, lift))
    # The tea, a hair inside the glass; darker where it is deep.
    top = H * tea
    fill = [(x - t - 0.0002, z) for x, z, _ in wall if 0.006 < z < top - 0.001]
    edge = next(x for x, z, _ in wall if z >= top) - t - 0.0002
    v, f = lathe([(0, 0.0058), (0.0165, 0.0058)] + fill + [(edge, top), (edge - 0.0012, top - 0.0005), (0, top - 0.0005)], 56)

    def brew(p):
        q = math.hypot(p[0], p[1])
        k = min(1, p[2] / top)
        # What the tea lets through: deep red at the foot, amber toward the top, a bright line where it meets the glass.
        return (0.90, 0.36, 0.08) if q > edge - 0.0004 and p[2] > top - 0.0002 else (0.20 + 0.42 * k * k, 0.008 + 0.077 * k * k, 0.001 + 0.007 * k * k)
    out += place([part(name, v, f, brew, layer='drink', gloss=0.8, crease=50)], (0, 0, lift))
    return out


def teapot(name, r=0.046, h=0.072):
    """A round china pot with red roses, its lid, spout (along +x) and handle."""
    curve = smooth_path([(r * 0.60, 0.004, 0), (r * 0.90, h * 0.20, 0), (r, h * 0.45, 0), (r * 0.90, h * 0.72, 0), (r * 0.62, h * 0.93, 0), (r * 0.56, h, 0)], 15)
    prof = [(0, 0.0015), (r * 0.55, 0.0015), (r * 0.58, 0.0), (r * 0.60, 0.002)] + [(x, z) for x, z, _ in curve] + [(r * 0.53, h + 0.0012), (r * 0.50, h), (r * 0.50, h - 0.006), (0, h - 0.006)]
    v, f = lathe(prof, 56)

    def paint(g):
        u = g.math('MULTIPLY', g.math('DIVIDE', g.angle(), TAU), 3.0)
        return g.picture(f'{PICTURES}/roses.png', g.vec(u, g.math('ADD', 0.02, g.math('DIVIDE', g.z, h * 1.04))))
    out = [part(name, v, f, material(f'china_{name}', paint), gloss=0.95, crease=50)]
    white, red = (0.80, 0.76, 0.69), (0.36, 0.014, 0.024)
    lid = [(r * 0.57, h + 0.0016), (r * 0.585, h + 0.0028), (r * 0.50, h + 0.0075), (r * 0.28, h + 0.0125), (r * 0.12, h + 0.0145), (r * 0.10, h + 0.0165), (r * 0.17, h + 0.0195), (r * 0.165, h + 0.0235), (r * 0.08, h + 0.0262), (0, h + 0.0266)]
    v, f = lathe([(0, h + 0.0016)] + lid, 48)
    out.append(part(name, v, f, lambda p: GOLD if p[2] > h + 0.0155 or p[2] < h + 0.003 else red if math.hypot(p[0], p[1]) > r * 0.45 else white, layer='small', gloss=0.95, crease=60))
    path = smooth_path([(r * 0.86, 0, h * 0.30), (r * 1.22, 0, h * 0.42), (r * 1.42, 0, h * 0.72), (r * 1.68, 0, h * 0.98)], 11)
    v, f = tube(path, [0.0115 - 0.0066 * (i / 10) ** 0.7 for i in range(11)], seg=12)
    out.append(part(name, v, f, lambda p: GOLD if p[0] > r * 1.62 else white, layer='small', gloss=0.95, crease=60))
    path = smooth_path([(-r * 0.84, 0, h * 0.76), (-r * 1.18, 0, h * 0.92), (-r * 1.52, 0, h * 0.70), (-r * 1.40, 0, h * 0.38), (-r * 0.90, 0, h * 0.24)], 15)
    v, f = tube(path, [0.0042, 0.0038] + [0.0034] * 11 + [0.0036, 0.0040], seg=9)
    out.append(part(name, v, f, white, layer='small', gloss=0.95, crease=80))
    return out


def sugar_bowl(name, rnd, r=0.036, h=0.030):
    """A small brass bowl of sugar lumps. The lumps are returned apart, to fall into it."""
    prof = [(0, 0.0), (r * 0.55, 0.0), (r * 0.58, 0.003), (r * 0.80, 0.007), (r * 0.98, h * 0.6), (r, h), (r - 0.0008, h + 0.001), (r - 0.0020, h - 0.0002), (r * 0.98 - 0.002, h * 0.6), (r * 0.80 - 0.001, 0.0092), (0, 0.0060)]
    v, f = lathe(prof, 48, lambda a, q, z: (q * (1 + 0.02 * math.cos(12 * a)) if q > r * 0.7 else q, z))
    body = [part(name, v, f, BRASS, layer='small', gloss=0.8, metal=1.0, crease=60)]
    lumps = []
    for i in range(15):
        v, f = rounded_box(0.0125, 0.0105, 0.0092, 0.0016, 1)
        lumps.append([part(name, v, f, drift(rnd, (0.86, 0.84, 0.80), 0.04), layer='small', gloss=0.12, crease=30)])
    return body, lumps


# ---------------------------------------------------------------- sweets
def baklava(name, rnd, w=0.030, d=0.020, h=0.0135):
    """One lozenge: thin baked layers, a syrup-brown top, a pinch of ground pistachio."""
    pts = [(w / 2, 0), (0, d / 2), (-w / 2, 0), (0, -d / 2)]
    layers = 9
    v, f = [], []
    for j in range(layers + 1):
        z = h * j / layers
        k = 1.0 - (0.05 if j == layers else 0) + (0.022 if j % 2 else 0) + rnd.uniform(-0.006, 0.006)
        v += [(x * k, y * k, z) for x, y in pts]
    for j in range(layers):
        f += [(j * 4 + i, j * 4 + (i + 1) % 4, (j + 1) * 4 + (i + 1) % 4, (j + 1) * 4 + i) for i in range(4)]
    f += [(3, 2, 1, 0), tuple(layers * 4 + i for i in range(4))]
    top = drift(rnd, (0.50, 0.21, 0.035), 0.10)

    def bake(p):
        if p[2] > h - 1e-4:
            return top
        return tuple(c * (1.0 if round(p[2] / h * layers) % 2 else 0.62) for c in (0.62, 0.36, 0.10))
    out = [part(name, v, f, bake, layer='small', gloss=0.6, crease=25)]
    for i in range(9):
        q, a = 0.0052 * math.sqrt(rnd.random()), rnd.uniform(0, TAU)
        s = rnd.uniform(0.0008, 0.0015)
        v, f = ball(s * 1.4, s, s * 0.8, 5, 3)
        out += place([part(name, v, f, drift(rnd, (0.17, 0.30, 0.045), 0.25), layer='small', gloss=0.1, crease=180)], (q * math.cos(a) * 1.3, q * math.sin(a), h + s * 0.55), (0, 0, rnd.uniform(0, 3)))
    return out


def noghl(name, rnd):
    """A sugared almond, rough and white."""
    v, f = ball(0.0068, 0.0055, 0.0052, 9, 7, lambda p: tuple(k * (1 + 0.09 * math.sin(p[0] * 1700 + p[1] * 1300) * math.cos(p[2] * 1900)) for k in p))
    return [part(name, v, f, drift(rnd, (0.88, 0.86, 0.82), 0.03), layer='small', gloss=0.1, crease=180)]


# ---------------------------------------------------------------- the open book on its rest
def open_book(name, picture, W=0.230, D=0.1625, cover=(0.10, 0.012, 0.02), ribbon='#a31621'):
    """Open in the middle, right page first as a Persian book reads: x runs left to right across it, y up the page.
    Its cover lies on z = 0."""
    t, half = 0.0026, W / 2 + 0.004
    out = []
    # The two boards and the spine between them.
    for s in (-1, 1):
        v, f = rounded_box(half - 0.006, D + 0.008, t, 0.0008, 1)
        out += place([part(name, v, f, cover, layer='small', gloss=0.35)], (s * (half + 0.006) / 2, 0, 0))
    v, f = rounded_box(0.012, D + 0.008, 0.0016, 0.0005, 1)
    out += place([part(name, v, f, cover, layer='small', gloss=0.35)], (0, 0, 0))
    # The pages' top: rising out of the gutter, level, dipping to the fore edge; one picture over both.
    n = 25
    prof = []
    for i in range(n):
        x = W * (i / (n - 1) - 0.5)
        q = abs(x) / (W / 2)
        prof.append((x, t + 0.0030 + 0.0125 * min(1, (q / 0.30)) ** 0.55 * (1 - 0.28 * q ** 2.2)))
    m = 5
    v = [(x, D * (j / m - 0.5), z) for j in range(m + 1) for x, z in prof]
    uv = [(i / (n - 1), j / m) for j in range(m + 1) for i in range(n)]
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(m) for i in range(n - 1)]
    paper = material(f'page_{name}', lambda g: g.picture(f'{PICTURES}/{picture}.png', g.uvs(), 'EXTEND'))
    page = part(name, v, f, paper, gloss=0.06, crease=180, uv=uv, closed=False)
    page['fine'] = 1
    out.append(page)
    # The block's three edges, leaf over leaf, the fore edges gilt.
    leaf = material('page_edge', lambda g: g.mix(g.step(g.math('SINE', g.math('MULTIPLY', g.z, 5200.0)), -0.2, 0.6), (0.44, 0.33, 0.17), (0.72, 0.60, 0.38)))
    for s in (-1, 1):
        y = s * D / 2
        v = [(x, y, z) for x, z in prof] + [(x, y, t) for x, z in prof]
        f = [((i, i + n, i + n + 1, i + 1) if s < 0 else (i, i + 1, i + n + 1, i + n)) for i in range(n - 1)]
        out.append(part(name, v, f, leaf, gloss=0.1, crease=180, closed=False))
        x, z = prof[0] if s < 0 else prof[-1]
        v = [(x, -D / 2, t), (x, D / 2, t), (x, D / 2, z), (x, -D / 2, z)]
        out.append(part(name, v, [(0, 3, 2, 1)] if s < 0 else [(0, 1, 2, 3)], GOLD, layer='small', gloss=0.6, metal=0.7, closed=False))
    # A silk marker lying down the gutter and over the foot of the page.
    pts = [(0.004, D * 0.5 - 0.001, 0.0102), (0.005, D * 0.2, 0.0108), (0.007, -D * 0.2, 0.0122), (0.010, -D * 0.46, 0.0138), (0.012, -D * 0.5 - 0.004, 0.0128), (0.0125, -D * 0.5 - 0.0066, 0.0045), (0.0127, -D * 0.5 - 0.0095, 0.0011), (0.0129, -D * 0.5 - 0.0128, -0.0022), (0.0130, -D * 0.5 - 0.0136, -0.0095)]
    path = smooth_path(pts, 30)
    v = [(x + s * 0.0022, y, z + 0.0004) for x, y, z in path for s in (-1, 1)]
    f = [(i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1) for i in range(len(path) - 1)]
    k = len(v)
    f += [tuple(q + k for q in reversed(p)) for p in f]
    v += [(x, y + 0.0002, z - 0.0003) for x, y, z in v]
    out.append(part(name, v, f, ribbon, layer='small', gloss=0.4, crease=180, closed=False))
    return out


def walnut():
    return material('walnut', lambda g: g.mix(g.step(g.noise(14, 5, at=g.vec(g.math('MULTIPLY', g.x, 1.2), g.math('MULTIPLY', g.y, 14.0), g.z)), 0.3, 0.7), (0.055, 0.024, 0.012), (0.135, 0.065, 0.030)))


def khatam():
    return material('khatam', lambda g: g.picture(f'{PICTURES}/khatam.png', g.uvs()))


def book_rest(name, W=0.246, D=0.178, tilt=22):
    """A low walnut rest edged in khatam. Returns the parts and the matrix that lays a book on it."""
    a = math.radians(tilt)
    wood = walnut()
    t, band = 0.009, 0.011
    out = []
    v, f = rounded_box(W, D, t, 0.0016, 2)
    slab = [part(name, v, f, wood, gloss=0.45)]
    # Khatam let into the slab's front edge and round its face, a hair proud of the wood.
    for x0, y0, x1, y1 in ((-W / 2 + 0.002, D / 2 - 0.002 - band, W / 2 - 0.002, D / 2 - 0.002),):
        v = [(x0, y0, t + 0.0003), (x1, y0, t + 0.0003), (x1, y1, t + 0.0003), (x0, y1, t + 0.0003)]
        slab.append(part(name, v, [(0, 1, 2, 3)], khatam(), gloss=0.7, uv=[(0, 0), (2, 0), (2, 1), (0, 1)], closed=False))
    v = [(-W / 2 + 0.002, -D / 2 - 0.0003, 0.0012), (W / 2 - 0.002, -D / 2 - 0.0003, 0.0012), (W / 2 - 0.002, -D / 2 - 0.0003, t - 0.0012), (-W / 2 + 0.002, -D / 2 - 0.0003, t - 0.0012)]
    slab.append(part(name, v, [(0, 1, 2, 3)], khatam(), gloss=0.7, uv=[(0, 0), (3.2, 0), (3.2, 1), (0, 1)], closed=False))
    # The lip that holds the book.
    for s in (-1, 1):
        v, f = rounded_box(0.052, 0.006, 0.013, 0.0016, 2)
        slab += place([part(name, v, f, wood, gloss=0.45)], (s * 0.066, -D / 2 + 0.0035, t + 0.0001))
    lie = Matrix.Translation((0, 0, 0.004)) @ Matrix.Translation((0, -D / 2 * math.cos(a), 0)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, D / 2, 0))
    for o in slab:
        o.data.transform(lie)
    out += slab
    # Two sides under it, cut to its slope.
    high = lambda y: 0.004 + (y + D / 2 * math.cos(a)) * math.tan(a) - 0.0003
    for s in (-1, 1):
        y0, y1 = -D / 2 * math.cos(a) + 0.012, D / 2 * math.cos(a) - 0.006
        x0, x1 = s * (W / 2 - 0.030) - 0.005, s * (W / 2 - 0.030) + 0.005
        v = [(x, y, z) for x in (x0, x1) for y, z in ((y0, 0), (y1, 0), (y1, high(y1)), (y0, high(y0)))]
        f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        out.append(part(name, v, f, wood, gloss=0.4))
    return out, lie @ Matrix.Translation((0, 0.004, t + 0.0009))
