"""The railing of the mezzanine's edge and the stairs: walnut posts with a band of eight-pointed stars over glass. The
handrail on the stairs runs parallel to the line of the steps' noses and reaches the corner post at the very height of the
level one."""
import math
import bmesh
from mathutils import Vector
from lib.core import zone, link, principled, tube, P, L, META
from zones.layout import MEZZ, MEZZ_Z, STAIRS, STAIR_Y0, STAIR_Y1, STAIR_N

RISE, RUN = MEZZ_Z / STAIR_N, (STAIR_Y0 - STAIR_Y1) / STAIR_N
SLOPE = RISE / RUN
# The three lines the railing stands on: along the stairs' open side, the mezzanine's north edge and its east edge.
XS, YN, XE = STAIRS[1] - 0.032, MEZZ[3] - 0.034, MEZZ[2] - 0.032
TOP = 1.05      # the handrail's middle over the mezzanine's floor
STEP_TOP = MEZZ_Z + TOP - (RISE + SLOPE * (STAIR_Y0 - YN))      # and over the line of the noses, so the two meet at the corner
POST_TREADS = (0, 4, 8, 12)
# The hanging pots' places along the edge, each in the middle of a bay and clear of the handrail.
POTS, POT_Y = [XS + (XE - XS) / 8 * (k + 0.5) for k in (1, 3, 5)], 4.65


class Run:
    """A straight stretch: t metres along it in plan, v up from the floor (on the stairs from the line of the noses), d out
    to the open side."""

    def __init__(self, start, way, out, length, posts, slope=0.0, top=TOP):
        self.o, self.w, self.n = Vector(start), Vector(way), Vector(out)
        self.length, self.posts, self.slope, self.top, self.k = length, posts, slope, top, math.hypot(1, slope)

    def at(self, t, v, d=0.0):
        return self.o + self.w * t + self.n * d + Vector((0, 0, self.slope * t + v))

    def ground(self, t):
        # The height a post stands on: the floor, or the tread under it.
        if not self.slope:
            return self.o.z
        return RISE * (math.floor((STAIR_Y0 - (self.o.y + t)) / RUN) + 1)


def runs():
    n, e = XE - XS, YN
    foot = [STAIR_Y0 - RUN * (i + 0.5) - YN for i in reversed(POST_TREADS)]
    return {
        'north': Run((XS, YN, MEZZ_Z), (1, 0, 0), (0, 1, 0), n, [n / 8 * i for i in range(9)]),
        'east': Run((XE, YN, MEZZ_Z), (0, -1, 0), (1, 0, 0), e, [e / 4 * i for i in range(4)] + [e - 0.024]),
        'stairs': Run((XS, YN, MEZZ_Z + TOP - STEP_TOP), (0, 1, 0), (1, 0, 0), foot[-1], [0.0, *foot], -SLOPE, STEP_TOP),
    }


class Kit:
    # Collects the pieces by material and makes one mesh of each.
    def __init__(self):
        self.bms = {}

    def solid(self, mat, a, b):
        # Two outlines with the same number of corners, joined into a closed body.
        bm = self.bms.setdefault(mat, bmesh.new())
        va, vb = [bm.verts.new(P(p)) for p in a], [bm.verts.new(P(p)) for p in b]
        n = len(a)
        bm.faces.new(va[::-1])
        bm.faces.new(vb)
        for i in range(n):
            bm.faces.new((va[i], va[(i + 1) % n], vb[(i + 1) % n], vb[i]))

    def bar(self, mat, r, t, v, d):
        # Along the run, its ends plumb: (from, to) in each direction.
        self.solid(mat, *([r.at(tt, vv, dd) for vv, dd in ((v[0], d[0]), (v[1], d[0]), (v[1], d[1]), (v[0], d[1]))] for tt in t))

    def sweep(self, mat, r, t, profile, v):
        self.solid(mat, *([r.at(tt, v + pv * r.k, pd) for pd, pv in profile] for tt in t))

    def block(self, mat, r, t, z, half, cut=0.004):
        # Upright and level whatever the run does: z from and to, half its width, its corners cut by `cut`.
        c, k = r.o + r.w * t, half - cut
        ring = [(-k, -half), (k, -half), (half, -k), (half, k), (k, half), (-k, half), (-half, k), (-half, -k)]
        self.solid(mat, *([Vector((c.x, c.y, zz)) + r.w * a + r.n * b for a, b in ring] for zz in z))

    def pin(self, mat, r, t, v, d, rad, seg=10):
        # A round pin or stud straight across the run, from d[0] to d[1].
        c = r.at(t, v)
        ring = [r.w * math.cos(2 * math.pi * i / seg) * rad + Vector((0, 0, math.sin(2 * math.pi * i / seg) * rad)) for i in range(seg)]
        self.solid(mat, *([c + r.n * dd + q for q in ring] for dd in d))

    def turned(self, mat, c, profile, seg=12):
        # A profile of (radius, height) from the foot up, turned round the upright through c; a closed body.
        bm = self.bms.setdefault(mat, bmesh.new())
        rings = [[bm.verts.new(P((c[0] + q * math.cos(2 * math.pi * i / seg), c[1] + q * math.sin(2 * math.pi * i / seg), c[2] + z))) for i in range(seg)] for q, z in profile]
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
        for lo, hi in zip(rings, rings[1:]):
            for i in range(seg):
                bm.faces.new((lo[i], lo[(i + 1) % seg], hi[(i + 1) % seg], hi[i]))

    def hoop(self, mat, r, outer, inner, d):
        # A flat ring between two outlines (t, v) of as many corners, d[0] to d[1] deep.
        bm = self.bms.setdefault(mat, bmesh.new())
        o, i = ([[bm.verts.new(P(r.at(t, v, dd))) for t, v in line] for dd in d] for line in (outer, inner))
        n = len(outer)
        for k in range(n):
            j = (k + 1) % n
            for f in ((o[1][k], o[1][j], i[1][j], i[1][k]), (o[0][j], o[0][k], i[0][k], i[0][j]), (o[0][k], o[0][j], o[1][j], o[1][k]), (i[0][j], i[0][k], i[1][k], i[1][j])):
                bm.faces.new(f)

    def wall_plate(self, mat, r, v, rad, seg=20):
        # The round plate that takes the handrail's end at the wall.
        ring = [r.n * math.cos(2 * math.pi * i / seg) * rad + Vector((0, 0, math.sin(2 * math.pi * i / seg) * rad)) for i in range(seg)]
        self.solid(mat, *([r.at(t, v) + q for q in ring] for t in (r.length - 0.009, r.length + 0.002)))

    def finish(self, name, smooth=False):
        for mat, bm in self.bms.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            link(f'{name}_{mat.name}', bm, mat)['smooth'] = smooth


def rounded(w, h, top, foot, seg=4):
    # A handrail's section, (d, v) about its middle: round shoulders on top, its lower edges softened.
    out = []
    for cx, cy, rad, a0 in ((w / 2 - top, h / 2 - top, top, 0), (-w / 2 + top, h / 2 - top, top, 90), (-w / 2 + foot, -h / 2 + foot, foot, 180), (w / 2 - foot, -h / 2 + foot, foot, 270)):
        out += [(cx + rad * math.cos(math.radians(a0 + 90 * i / seg)), cy + rad * math.sin(math.radians(a0 + 90 * i / seg))) for i in range(seg + 1)]
    return out


def bays(r, half):
    return [(a + half, b - half) for a, b in zip(r.posts, r.posts[1:])]


SLAT, STAR = 0.0095, 0.150


def stars(kit, C, r, a, b, v0):
    # A row of eight-pointed stars from t = a to b over v0, laid along the rail (on the stairs the row leans, the stars keep
    # their shape), point to point, a brass stud where two of them meet.
    n = round((b - a - STAR) * r.k / STAR) + 1
    step, tip, mid = (b - a - STAR) / (n - 1), STAR / 2 + 0.003, v0 + STAR / 2 * r.k
    R = tip - SLAT / 2 * math.sqrt(2)
    pts = [(q * math.cos(math.pi * i / 8), q * math.sin(math.pi * i / 8)) for i in range(16) for q in (R if i % 2 == 0 else R * math.cos(math.pi / 4) / math.cos(math.pi / 8),)]

    def grown(s):
        out = []
        for i in range(16):
            (x0, y0), (x1, y1), (x2, y2) = pts[i - 1], pts[i], pts[(i + 1) % 16]
            l0, l1 = math.hypot(x1 - x0, y1 - y0), math.hypot(x2 - x1, y2 - y1)
            n0, n1 = ((y1 - y0) / l0, (x0 - x1) / l0), ((y2 - y1) / l1, (x1 - x2) / l1)
            f = s / (1 + n0[0] * n1[0] + n0[1] * n1[1])
            out.append((x1 + (n0[0] + n1[0]) * f, y1 + (n0[1] + n1[1]) * f))
        return out
    long = (step * r.k / 2 - 0.0005) / tip
    for k in range(n):
        c = a + STAR / 2 + step * k
        kit.hoop(C['lattice'], r, *([(c + x * long / r.k - y * r.slope / r.k, mid + y * r.k) for x, y in line] for line in (grown(SLAT / 2), grown(-SLAT / 2))), (-0.007, 0.007))
        if k:
            kit.pin(C['brass'], r, c - step / 2, mid, (-0.010, 0.010), 0.0095)


def rows(r, name):
    # The panels between the posts, (from, to) along the run: the corner, end and foot posts are thicker than the rest.
    half = lambda t: 0.0265 if t in (0.0, r.length) and (name != 'east' or t == 0.0) else 0.021
    return [(p + half(p), q - half(q)) for p, q in zip(r.posts, r.posts[1:])]


def under(r):
    # The foot of the row of stars, which hangs from the handrail.
    return r.top - (0.020 + STAR) * r.k


def lace(kit, C):
    for name, r in runs().items():
        for a, b in rows(r, name):
            stars(kit, C, r, a, b, under(r))


def frame(kit, tops, C):
    """All but the stars, the posts' brass tops by themselves; gives back the sheets of glass, whose edges lie in the wood."""
    rail = rounded(0.062, 0.042, 0.015, 0.006)
    band = 0.022      # the slim rail under the stars
    onion = ((0.022, 0), (0.022, 0.006), (0.011, 0.012), (0.013, 0.018), (0.023, 0.027), (0.027, 0.038), (0.025, 0.050), (0.017, 0.062), (0.008, 0.073), (0.0035, 0.084), (0.0015, 0.096))
    sheets = []
    for name, r in runs().items():
        kit.sweep(C['walnut'], r, (0.02, r.length - (0.02 if name != 'east' else 0)), rail, r.top)
        v, foot = under(r), 0.060 if not r.slope else 0.035
        for a, b in bays(r, 0.016):
            kit.bar(C['walnut'], r, (a, b), (v - band * r.k, v), (-0.014, 0.014))
            kit.bar(C['walnut'], r, (a, b), (foot, foot + 0.036 * r.k), (-0.014, 0.014))
        lo, hi = foot + 0.030 * r.k, v - (band - 0.006) * r.k
        sheets += [[r.at(t, h) for t, h in ((a - 0.004, lo), (b + 0.004, lo), (b + 0.004, hi), (a - 0.004, hi))] for a, b in rows(r, name)]
        if name == 'east':
            kit.wall_plate(C['brass'], r, r.top, 0.045)
        for t in r.posts[1:-1] if name != 'east' else r.posts[1:]:
            z = r.ground(t)
            kit.block(C['walnut'], r, t, (z - 0.002, r.at(t, r.top - 0.012).z), 0.022)
            kit.block(C['brass'], r, t, (z - 0.001, z + 0.030), 0.0245)
            tile(kit, C, r, t, r.at(t, v + STAR / 2 * r.k).z, 0.022)
    n, s = runs()['north'], runs()['stairs']
    for r, t in ((n, 0.0), (n, n.length), (s, s.length)):
        z, c = r.ground(t), r.o + r.w * t
        top = r.at(t, r.top).z + 0.045
        kit.block(C['walnut'], r, t, (z - 0.002, top), 0.027)
        kit.block(C['brass'], r, t, (z - 0.001, z + 0.040), 0.0295)
        kit.block(C['walnut'], r, t, (top - 0.001, top + 0.010), 0.031)
        tops.turned(C['brass'], (c.x, c.y, top + 0.009), onion, 24)
        tile(kit, C, r, t, top - 0.045 - 0.095, 0.027)
    return sheets


def tile(kit, C, r, t, z, face):
    # A turquoise tile on its corner, set in brass, on both faces of a post.
    c = r.o + r.w * t
    for s in (-1, 1):
        for mat, q, lift in ((C['brass'], 0.0185, 0.002), (C['tile'], 0.0145, 0.0035)):
            ring = [r.w * a * q + Vector((0, 0, b * q)) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))]
            kit.solid(mat, *([Vector((c.x, c.y, z)) + r.n * s * dd + p for p in ring] for dd in (face - lift, face + lift)))


def stringers(C):
    # Two steel plates cut to the steps carry the treads, from the ground to the mezzanine's edge.
    face = MEZZ[3] + 0.031
    line = lambda y: RISE + SLOPE * (STAIR_Y0 - y)
    low, front = 0.36, STAIR_Y0 - 0.012
    top = []
    for i in range(STAIR_N):
        z = RISE * (i + 1) - 0.059
        top += [(STAIR_Y0 - RUN * i - 0.012, z), (max(STAIR_Y0 - RUN * (i + 1) - 0.012, face), z)]
    below = [(face, line(face) - low), (STAIR_Y0 - (low - RISE) / SLOPE, 0.0)]
    for x in (STAIRS[0] + 0.075, STAIRS[1] - 0.085):
        strip = bmesh.new()
        a, b = ([strip.verts.new(P((x + s, y, z))) for y, z in [(front, 0.0), *top, *below]] for s in (-0.006, 0.006))
        n = len(a)
        caps = [strip.faces.new(a), strip.faces.new(b[::-1])]
        for i in range(n):
            strip.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        strip.normal_update()
        bmesh.ops.triangulate(strip, faces=caps, ngon_method='EAR_CLIP')
        bmesh.ops.recalc_face_normals(strip, faces=strip.faces[:])
        link(f'stair_stringer{0 if x < 1 else 1}', strip, C['steel'])


def pot_hooks(C):
    # Each hanging pot sits in a hoop with two hooks over the handrail.
    for i, x in enumerate(POTS):
        hoop = [(x + 0.1405 * math.cos(2 * math.pi * k / 28), POT_Y + 0.1405 * math.sin(2 * math.pi * k / 28), MEZZ_Z + 0.94) for k in range(29)]
        tube(f'rail_hoop{i}', hoop, 0.005, C['steel'], seg=6)
        for s in (-1, 1):
            y0, y1, y2 = POT_Y - 0.117, YN + 0.037, YN - 0.037
            tube(f'rail_hook{i}_{s}', [(x + s * 0.078, y0, MEZZ_Z + 0.94), (x + s * 0.078, y1, MEZZ_Z + 0.965), (x + s * 0.078, y1, MEZZ_Z + TOP + 0.017), (x + s * 0.078, y1 - 0.012, MEZZ_Z + TOP + 0.028),
                                               (x + s * 0.078, y2 + 0.012, MEZZ_Z + TOP + 0.028), (x + s * 0.078, y2, MEZZ_Z + TOP + 0.017), (x + s * 0.078, y2, MEZZ_Z + TOP - 0.012)], 0.0045, C['steel'], seg=6)


def build(M, G):
    brass = principled('rail_brass', (0.6, 0.41, 0.15), 0.35, 0.15)
    with zone('rails', px=2048, samples=2, gap=4):
        C = {'walnut': M['walnut'], 'steel': principled('rail_steel', (0.045, 0.046, 0.05), 0.45), 'brass': brass, 'tile': principled('rail_tile', (0.02, 0.36, 0.4), 0.25)}
        kit, tops = Kit(), Kit()
        sheets = frame(kit, tops, C)
        stringers(C)
        pot_hooks(C)
        kit.finish('rail')
        tops.finish('rail_top', smooth=True)
        bm = bmesh.new()
        for q in sheets:
            bm.faces.new([bm.verts.new(P(p)) for p in q])
        link('rail_glass', bm, G['glass'], 'glass')
    # The stars by themselves: finer than a dot from a few metres off, the page draws them there as one flat picture, made
    # along these lines (web/src/railstars.js).
    with zone('rails_stars', px=2048, samples=2, gap=3):
        kit = Kit()
        lace(kit, {'lattice': principled('rail_lattice', (0.24, 0.13, 0.07), 0.5), 'brass': brass})
        kit.finish('star')
        META['railing'] = [{'from': L(r.at(0, under(r))), 'to': L(r.at(r.length, under(r))), 'out': [round(c, 4) for c in r.n], 'tall': round(STAR * r.k, 4)} for r in runs().values()]
