"""The table and its two chairs: a teak top in a ring of glazed tiles on a pierced bronze lantern, and bronze chairs whose
backs are small coloured panes, as in the windows of an old house in Isfahan. Built round the table's middle, the deck at 0."""
import math
from mathutils import Matrix, Vector
from feasts.kit import THINGS, TAU, ball, lathe, material, part, place, smooth_path, tube
from .forms import *
from zones.layout import NARD_CHAIR

TOP = 0.755
DRUM = 0.0720, 0.4900, 0.188                              # the lantern: its foot, its height, its radius
PANEL = (-0.186, 0, 0.4400), math.radians(11)             # the foot of a chair's back, and how far it leans
PANES = {'star': ['#1b48c4', '#b8161c'], 'cross': ['#e8a417', '#12866f']}


def table(t):
    seg = 128
    v = [(0, 0, TOP)] + [(0.4520 * math.cos(TAU * k / seg), 0.4520 * math.sin(TAU * k / seg), TOP) for k in range(seg)]
    tag(part(t, v, [(0, k + 1, (k + 1) % seg + 1) for k in range(seg)], wood('y', 'teak'), gloss=0.40, closed=False), 1.7, 'top')
    tag(part(t, *lathe([(0.4520, TOP), (0.4524, TOP + 0.0010), (0.4538, TOP + 0.0016), (0.4552, TOP + 0.0010), (0.4556, TOP)], seg), bronze(), gloss=0.7, metal=1, closed=False), role='top')
    v, f, uv = annulus(0.4556, 0.5046, TOP, seg, 32)
    tag(part(t, v, f, picture('tile', PICTURES + '/tileRing.png'), uv=uv, gloss=0.80, closed=False), 2.4, 'top')
    rim = [(0.5046, TOP), (0.5060, 0.7572), (0.5100, 0.7590), (0.5160, 0.7588), (0.5215, 0.7560), (0.5245, 0.7510), (0.5250, 0.7450), (0.5235, 0.7390), (0.5195, 0.7350), (0.5195, 0.7320), (0.5215, 0.7295), (0.5215, 0.7265), (0.5190, 0.7240), (0.5140, 0.7230)]
    tag(part(t, *lathe(rim, seg), bronze(), gloss=0.7, metal=1, closed=False, crease=50), role='top')
    part(t, *lathe([(0.5140, 0.7230), (0.0, 0.7230)], seg), wood('y'), gloss=0.2, closed=False)
    # A hanging edge of low round scallops.
    n = 48
    leaf = [q for q in ccw([(-0.0285, 0), (0.0285, 0)] + [(0.0285 * math.cos(math.pi * k / 16), -0.0050 - 0.0150 * math.sin(math.pi * k / 16)) for k in range(17)])]
    hole = [(0.0042 * math.cos(TAU * k / 12), -0.0100 + 0.0042 * math.sin(TAU * k / 12)) for k in range(12)]
    for k in range(n):
        o = tag(part(t, *upright(plate([(x * 0.98, y) for x, y in leaf], [hole], 0.0030, 0.0005), (0.4600, 0, 0.7229)), bronze(), gloss=0.6, metal=1, crease=20), role='top')
        o.data.transform(Matrix.Rotation(TAU * k / n, 4, 'Z'))
    # The drum: a pierced lantern of stars and crosses that stands on the deck.
    (z0, tall, R), thick = DRUM, 0.0042
    p = TAU * R / 12
    rows = 5
    q = tall / rows
    long = TAU * R + 2 * p
    cells = [(k, [(x, y * q / p) for x, y in h]) for k, h, _ in lattice(p, rect(long, rows * p), 0.0105, (0, p / 2))]
    tag(part(t, *bent(plate(rect(long, tall), [h for _, h in cells], thick, 0.0008), TAU * R, 0.030, lambda x, y, z: ((R + z) * math.cos(x / R), (R + z) * math.sin(x / R), z0 + y)), bronze(), gloss=0.62, metal=1, crease=35), role='lantern')
    part(t, *lathe([(0, 0.0730), (0.1825, 0.0730), (0.1840, 0.0745), (0.1840, 0.5595), (0.1825, 0.5610), (0, 0.5610)], 64), glow(), layer='glow', crease=40)
    foot = [(0, 0.0), (0.2300, 0.0), (0.2360, 0.0030), (0.2380, 0.0100), (0.2360, 0.0170), (0.2280, 0.0205), (0.2240, 0.0230), (0.2250, 0.0290), (0.2200, 0.0350), (0.2080, 0.0400), (0.2020, 0.0480), (0.2010, 0.0560), (0.2030, 0.0620), (0.2020, 0.0690), (0.1970, 0.0725), (0.1700, 0.0725), (0.1700, 0.0690), (0, 0.0690)]
    part(t, *lathe(foot, 64), bronze(), gloss=0.66, metal=1, crease=45)
    head = [(0, 0.5650), (0.1700, 0.5650), (0.1700, 0.5615), (0.1970, 0.5615), (0.2020, 0.5650), (0.2030, 0.5710), (0.2000, 0.5760), (0.1900, 0.5790), (0.1780, 0.5830), (0.1500, 0.5930), (0.1200, 0.6080), (0.0980, 0.6260), (0.0900, 0.6400), (0.0900, 0.6460), (0.0960, 0.6490), (0.0980, 0.6530), (0.0960, 0.6570), (0.0900, 0.6600), (0.0920, 0.6720), (0.1050, 0.6900), (0.1300, 0.7040), (0.1700, 0.7130), (0.2100, 0.7170), (0.2130, 0.7190), (0.2130, 0.7229), (0, 0.7229)]
    part(t, *lathe(head, 64), bronze(), gloss=0.66, metal=1, crease=45)
    # Eight stems spring from its shoulder to the top, each ending in a bud.
    for k in range(8):
        path = smooth_path([(0.186, 0, 0.5780), (0.226, 0, 0.6000), (0.262, 0, 0.6500), (0.300, 0, 0.6930), (0.352, 0, 0.7120), (0.402, 0, 0.7175)], 18)
        o = [part(t, *tube(path, [0.0078 - 0.0030 * i / 17 for i in range(18)], 10), bronze(), gloss=0.66, metal=1, crease=60)]
        o.append(part(t, *ball(0.0088, 0.0088, 0.0054, 12, 8), bronze(), gloss=0.66, metal=1))
        place(o[-1:], (0.4040, 0, 0.7174))
        curl = smooth_path([(0.246, 0, 0.6250), (0.276, 0, 0.6240), (0.294, 0, 0.6370), (0.290, 0, 0.6540), (0.275, 0, 0.6560), (0.270, 0, 0.6450)], 18)
        o.append(part(t, *tube(curl, [0.0046 - 0.0018 * i / 17 for i in range(18)], 8), bronze(), gloss=0.66, metal=1, crease=60))
        for u in o:
            u.data.transform(Matrix.Rotation((k + 0.5) * TAU / 8, 4, 'Z'))
    # A row of beads under the drum's shoulder and on the foot.
    for z, r, n in ((0.0295, 0.2262, 60), (0.6530, 0.0975, 26)):
        for k in range(n):
            o = part(t, *ball(0.0042, seg=8, rings=5), brass(), gloss=0.8, metal=1)
            o.data.transform(Matrix.Rotation(TAU * k / n, 4, 'Z') @ Matrix.Translation((r, 0, z)))


def chair(t):
    m, g = bronze(), dict(gloss=0.66, metal=1)
    # The seat ring and its round cushion.
    part(t, *lathe([(0.1840, 0.4200), (0.2080, 0.4180), (0.2130, 0.4200), (0.2150, 0.4260), (0.2130, 0.4300), (0.2150, 0.4340), (0.2130, 0.4400), (0.2060, 0.4420), (0.1840, 0.4420), (0.1840, 0.4200)], 56), m, crease=45, **g)
    part(t, *lathe([(0, 0.4340), (0.1845, 0.4340), (0.1845, 0.4400), (0, 0.4400)], 40), wood('y', 'dark'))
    v, f, rim = pad(0.200, 0.200, 0.040, 2.0, belly=0.12)
    uv = [(0.5 + y / 0.200 * 0.485, 0.5 - x / 0.200 * 0.485) for x, y, z in v]
    c = [tag(part(t, v, f, picture('cushion', PICTURES + '/cushion.png', 'EXTEND'), uv=uv, gloss=0.10, crease=180, closed=False), 1.15)]
    c.append(part(t, *loop([(x * 1.004, y * 1.004, z) for x, y, z in rim], 0.0036), material('nard_cord', '#c1933c'), gloss=0.2, crease=180))
    place(c, (0, 0, 0.4470))
    # Legs: four slim stems splaying out, tied by a ring low down, each on a small foot.
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        d = Vector((math.cos(a), math.sin(a), 0))
        path = smooth_path([d * 0.172 + Vector((0, 0, 0.4200)), d * 0.184 + Vector((0, 0, 0.3000)), d * 0.202 + Vector((0, 0, 0.1500)), d * 0.232 + Vector((0, 0, 0.0100))], 12)
        part(t, *tube(path, [0.0112 - 0.0026 * i / 11 for i in range(12)], 12), m, crease=60, **g)
        place([part(t, *lathe([(0, 0), (0.0150, 0.0), (0.0170, 0.004), (0.0160, 0.010), (0.0110, 0.015), (0.0095, 0.022), (0, 0.022)], 14), m, crease=50, **g)], tuple(d * 0.233))
        place([part(t, *lathe([(0.0085, -0.007), (0.0135, -0.005), (0.0150, 0), (0.0135, 0.005), (0.0085, 0.007)], 14), brass(), gloss=0.8, metal=1)], tuple(d * 0.1980 + Vector((0, 0, 0.1750))))
        # A small curl where each leg meets the seat.
        for s in (-1, 1):
            side = Vector((-d.y, d.x, 0)) * s
            curl = smooth_path([d * 0.180 + Vector((0, 0, 0.3450)), d * 0.180 + side * 0.022 + Vector((0, 0, 0.3650)), d * 0.176 + side * 0.056 + Vector((0, 0, 0.4000)), d * 0.170 + side * 0.080 + Vector((0, 0, 0.4185))], 10)
            part(t, *tube(curl, 0.0045, 8), m, crease=60, **g)
    part(t, *loop([(0.1985 * math.cos(TAU * k / 48), 0.1985 * math.sin(TAU * k / 48), 0.1750) for k in range(48)], 0.0056, 8), m, crease=60, **g)
    # The back: a pointed arch filled with small coloured panes, as in an orosi window.
    at, lean = PANEL
    up = lambda vf, out=0.0: upright(vf, (at[0] + math.cos(lean) * out, 0, at[2] + math.sin(lean) * out), lean)
    line = arch(0.352, 0.250, 0.215, -0.012, 12)
    leaned = lambda q: Vector(up(([q], []))[0][0])
    hoop = [leaned((x, y, 0)) for x, y in line[1:] + line[:1] if y > 0.09]
    feet = [[Vector((-0.152, s * 0.148, 0.4300)), Vector((-0.176, s * 0.166, 0.4640)), leaned((s * 0.1755, 0.055, 0))] for s in (1, -1)]
    part(t, *tube(resampled([Vector(q) for q in smooth_path(feet[0] + hoop[:1], 14)] + hoop[1:-1] + [Vector(q) for q in smooth_path(hoop[-1:] + feet[1][::-1], 14)], 64), 0.0108, 12), m, crease=60, **g)
    inside = arch(0.316, 0.238, 0.190, 0.080, 10)
    outer = arch(0.338, 0.246, 0.2040, 0.068, 10)
    p = 0.316 / 4
    cells = [c for c in lattice(p, inside, 0.0062, (p / 2, 0.080 + p / 2), 0.05)]
    tag(part(t, *up(plate(outer, [h for _, h, _ in cells], 0.0070, 0.0010)), m, crease=30, **g), role='panel')
    for i, (kind, h, _) in enumerate(cells):
        x, y = sum(q[0] for q in h) / len(h), sum(q[1] for q in h) / len(h)
        j = (round((x - p / 2) / p) + round((y - 0.080 - p / 2) / p)) % 2 if kind == 'star' else (round(x / p) + round((y - 0.080) / p)) % 2
        pane = inset(h, -0.0012)
        part(t, *up(([(u, w, 0) for u, w in pane], [tuple(range(len(pane)))])), PANES[kind][j], layer='glass', closed=False)
    # The gap between panel and seat: three small pointed arches.
    for k in (-1, 0, 1):
        a = arch(0.082, 0.030, 0.030, -0.006, 7)
        part(t, *up(tube([(x + k * 0.094, y, 0) for x, y in a[1:] + a[:1]], 0.0040, 8)), m, crease=60, **g)
    place([part(t, *lathe([(0, 0), (0.0085, 0.0), (0.0100, 0.004), (0.0070, 0.009), (0.0095, 0.018), (0.0080, 0.027), (0.0030, 0.036), (0, 0.042)], 14), brass(), gloss=0.8, metal=1)], tuple(Vector(at) + Matrix.Rotation(-lean, 3, 'Y') @ Vector((0, 0, 0.4705))), (0, -lean, 0))
    # Arms: one bar each side from the arch round to the front leg, a teak grip on it.
    for s in (-1, 1):
        b = Vector(at) + Matrix.Rotation(-lean, 3, 'Y') @ Vector((0, s * 0.176, 0.215))
        path = smooth_path([b, (-0.130, s * 0.232, 0.664), (-0.010, s * 0.252, 0.668), (0.095, s * 0.236, 0.656), (0.150, s * 0.200, 0.608), (0.158, s * 0.168, 0.520), (0.146, s * 0.150, 0.4320)], 34)
        part(t, *tube(path, 0.0092, 12), m, crease=60, **g)
        grip = path[7:20]
        part(t, *tube(grip, [0.0110, 0.0146, 0.0160] + [0.0166] * 7 + [0.0160, 0.0146, 0.0110], 14), wood('x', 'teak'), gloss=0.4, crease=60)
        for q, e in ((grip[0], grip[1]), (grip[-1], grip[-2])):
            d = (Vector(e) - Vector(q)).normalized()
            part(t, *tube([Vector(q) - d * 0.004, Vector(q) - d * 0.002, Vector(q) + d * 0.004], [0.0100, 0.0128, 0.0128], 14), brass(), gloss=0.8, metal=1, crease=50)


def build():
    table('table')
    for side, x, yaw in (('west', -NARD_CHAIR, 0.0), ('east', NARD_CHAIR, math.pi)):
        chair(side)
        place(THINGS[side], (x, 0, 0), (0, 0, yaw))
