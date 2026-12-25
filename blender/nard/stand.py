"""The stand by the railing that holds the set's plaque, looking to where one comes from the door. Placed from the table's
middle, the deck at 0."""
import math
from mathutils import Matrix, Vector
from feasts.kit import TAU, ball, part, smooth_path, tube
from .forms import *
from zones.layout import NARD, NARD_STAND, NARD_TURN

UP = Vector((0, 0, 1))
AT = tuple(b - a for a, b in zip(NARD, NARD_STAND))
YAW, TILT = math.radians(NARD_TURN), 0.85
W, H = 0.50, 0.3125                                       # the plate's written face
BODY = 0.021                                              # how far the plate reaches past it
NECK = 0.3120, 0.2200, 0.0500                             # the small lantern: its foot, its height, its radius


class Slope:
    """The sloping place a plate lies on: `c` its middle, x to the reader's right, y up the slope, z out of it."""
    def __init__(self, z, ahead=0.0, tilt=TILT):
        self.f = Vector((math.cos(YAW), math.sin(YAW), 0))
        self.r = Vector((-self.f.y, self.f.x, 0))
        self.u = UP * math.cos(tilt) - self.f * math.sin(tilt)
        self.n = self.f * math.cos(tilt) + UP * math.sin(tilt)
        self.c = Vector((*AT, z)) + self.f * ahead
        self.m = Matrix((self.r, self.u, self.n)).transposed().to_4x4()
        self.m.translation = self.c

    def put(self, vf):
        return moved(vf, lambda v: self.m @ v)

    def at(self, x, y, z=0.0):
        return self.m @ Vector((x, y, z))


def standing(vf):
    # What is turned about its own middle, stood at the stand's place with a flat to the reader.
    return moved(vf, lambda v: Matrix.Translation((*AT, 0)) @ Matrix.Rotation(YAW, 4, 'Z') @ v)


def rrect(w, h, r, n=6):
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)):
        out += [(cx + r * math.cos((a0 + k / n) * math.pi / 2), cy + r * math.sin((a0 + k / n) * math.pi / 2)) for k in range(n + 1)]
    return out


def border(w, h, r, profile, n=6):
    """A moulding round a rounded rectangle: `profile` lists (how far out from it, height)."""
    v, f = [], []
    for out, z in profile:
        v += [(x, y, z) for x, y in rrect(w + 2 * out, h + 2 * out, max(0.0005, r + out), n)]
    m = 4 * (n + 1)
    for i in range(len(profile) - 1):
        for k in range(m):
            j = (k + 1) % m
            f.append((i * m + k, i * m + j, (i + 1) * m + j, (i + 1) * m + k))
    # Out of the slope: the first ring lies inside the second.
    a, b, c = (Vector(v[q]) for q in f[(len(profile) // 2 - 1) * m][:3])
    if (b - a).cross(c - a).z < 0:
        f = [q[::-1] for q in f]
    return v, f


def tablet(t, slope):
    # The plate: a thick cast slab with eased edges, a raised border polished by hands and a flower at each corner.
    put = slope.put
    part(t, *put(moved(plate(rrect(W + 2 * BODY, H + 2 * BODY, 0.010), (), 0.016, 0.0032), lambda v: Vector((v.x, v.y, v.z + 0.0081)))), cast(), gloss=0.62, metal=1, crease=28)
    rib = [(0.0030, 0.0158), (0.0036, 0.0186), (0.0056, 0.0204), (0.0082, 0.0212), (0.0108, 0.0204), (0.0128, 0.0186), (0.0134, 0.0158)]
    part(t, *put(border(W, H, 0.002, rib)), brass(), gloss=0.80, metal=1, crease=50, closed=False)
    v = [(-W / 2, -H / 2, 0.0166), (W / 2, -H / 2, 0.0166), (W / 2, H / 2, 0.0166), (-W / 2, H / 2, 0.0166)]
    # The page writes the words here, from a picture of their own size.
    tag(part(t, *put((v, [(0, 1, 2, 3)])), cast(), uv=[(0, 0), (1, 0), (1, 1), (0, 1)], gloss=0.52, closed=False), role='words')
    for sx in (-1, 1):
        for sy in (-1, 1):
            at = Vector((sx * (W / 2 + 0.0082), sy * (H / 2 + 0.0082), 0))
            part(t, *put(moved(lathe([(0, 0.0150), (0.0112, 0.0150), (0.0122, 0.0170), (0.0122, 0.0204), (0.0112, 0.0216), (0, 0.0216)], 24), lambda p: p + at)), brass(), gloss=0.80, metal=1, crease=35)
            part(t, *put(moved(rosette(0.0100, 0.0040, 8), lambda p: p + at + Vector((0, 0, 0.0213)))), brass(), gloss=0.82, metal=1, crease=60)


def stand(t):
    """Slim bronze with the table's lantern small in its neck, the plate in a ring of the table's tiles."""
    g = dict(gloss=0.66, metal=1)
    turned = lambda p, seg=48, mat=None, **k: part(t, *standing(lathe(p, seg)), mat or bronze(), **{**g, 'crease': 45, **k})
    turned([(0, 0), (0.1480, 0.0), (0.1530, 0.0030), (0.1545, 0.0090), (0.1530, 0.0150), (0.1465, 0.0182), (0.1425, 0.0205), (0.1432, 0.0255), (0.1385, 0.0310), (0.1260, 0.0360), (0.0980, 0.0450), (0.0680, 0.0600), (0.0450, 0.0830), (0.0310, 0.1130),
            (0.0240, 0.1500), (0.0205, 0.2000), (0.0190, 0.2700), (0.0190, 0.3000), (0, 0.3000)], 56)
    for k in range(44):
        o = part(t, *ball(0.0034, seg=8, rings=5), brass(), gloss=0.8, metal=1)
        o.data.transform(Matrix.Translation((*AT, 0)) @ Matrix.Rotation(TAU * k / 44, 4, 'Z') @ Matrix.Translation((0.1435, 0, 0.0262)))
    for z in (0.150, 0.284):
        turned([(0.0170, z - 0.0100), (0.0265, z - 0.0085), (0.0300, z - 0.0030), (0.0300, z + 0.0030), (0.0265, z + 0.0085), (0.0170, z + 0.0100)], 32, brass(), gloss=0.8)
    # The neck: a small lantern of stars and crosses, wider in its middle, a low warm light inside.
    z0, tall, R = NECK
    p = TAU * R / 8
    rows = 5
    belly = lambda y: 0.0400 + 0.0150 * math.sin(math.pi * min(1, max(0, y / tall)))
    long = TAU * R + 2 * p
    holes = [[(x, y * tall / (rows * p)) for x, y in h] for _, h, _ in lattice(p, rect(long, rows * p), 0.0074, (0, p / 2))]
    round_ = lambda x, y, z: ((belly(y) + z) * math.cos(x / R), (belly(y) + z) * math.sin(x / R), z0 + y)
    tag(part(t, *standing(bent(plate(rect(long, tall), holes, 0.0030, 0.0006), TAU * R, 0.0130, round_)), bronze(), gloss=0.62, metal=1, crease=35), role='lantern')
    core = [(0, z0 + 0.0010)] + [(belly(y) - 0.0034, z0 + y) for y in [0.002 + 0.0216 * k for k in range(11)]] + [(0, z0 + tall - 0.0010)]
    part(t, *standing(lathe(core, 48)), glow(), layer='glow', crease=40)
    turned([(0, 0.2990), (0.0200, 0.2990), (0.0290, 0.3030), (0.0400, 0.3060), (0.0455, 0.3090), (0.0470, 0.3125), (0.0450, 0.3160), (0.0380, 0.3165), (0, 0.3165)], 40)
    top = z0 + tall
    turned([(0, top - 0.0045), (0.0380, top - 0.0045), (0.0450, top - 0.0040), (0.0470, top - 0.0005), (0.0455, top + 0.0030), (0.0400, top + 0.0060), (0.0300, top + 0.0130), (0.0225, top + 0.0260), (0.0190, top + 0.0450), (0.0180, 0.6500), (0.0205, 0.6700), (0.0300, 0.6900), (0, 0.6950)], 40)
    turned([(0.0165, 0.6120), (0.0245, 0.6135), (0.0275, 0.6190), (0.0245, 0.6245), (0.0165, 0.6260)], 32, brass(), gloss=0.8)
    s = Slope(0.815, 0.020)
    tray_w, tray_h, tile = W + 2 * BODY + 0.008, H + 2 * BODY + 0.008, 0.0330
    # Its tray, a rim round it, the tiles let in between rim and plate.
    part(t, *s.put(moved(plate(rrect(tray_w + 2 * tile + 0.022, tray_h + 2 * tile + 0.022, 0.016), (), 0.014, 0.0030), lambda v: Vector((v.x, v.y, v.z - 0.0076)))), bronze(), crease=28, **g)
    rim = [(0.0008, -0.0020), (0.0008, 0.0040), (0.0024, 0.0066), (0.0048, 0.0076), (0.0072, 0.0066), (0.0088, 0.0040), (0.0090, -0.0034)]
    part(t, *s.put(border(tray_w + 2 * tile, tray_h + 2 * tile, 0.003, rim)), brass(), gloss=0.8, metal=1, crease=50, closed=False)
    tiles, corner = picture('tile', PICTURES + '/tileRing.png'), picture('tile_corner', PICTURES + '/tileCorner.png', 'EXTEND')
    for k, (long, deep, bays) in enumerate(((tray_w, tray_h, 9), (tray_h, tray_w, 6)) * 2):
        a = k * math.pi / 2
        c, q = round(math.cos(a)), round(math.sin(a))
        spin = lambda pts: [(x * c - y * q, x * q + y * c, 0.0014) for x, y in pts]
        v = spin([(-long / 2, -deep / 2), (long / 2, -deep / 2), (long / 2, -deep / 2 - tile), (-long / 2, -deep / 2 - tile)])
        tag(part(t, *s.put((v, [(0, 3, 2, 1)])), tiles, uv=[(0, 0), (bays, 0), (bays, 1), (0, 1)], gloss=0.8, closed=False), 1.9)
        v = spin([(long / 2, -deep / 2), (long / 2 + tile, -deep / 2), (long / 2 + tile, -deep / 2 - tile), (long / 2, -deep / 2 - tile)])
        tag(part(t, *s.put((v, [(0, 3, 2, 1)])), corner, uv=[(0, 0), (1, 0), (1, 1), (0, 1)], gloss=0.8, closed=False), 1.9)
    # Two leaf-shaped arms carry the tray from the stem.
    P = Vector((*AT, 0))
    for e in (-1, 1):
        path = smooth_path([tuple(P + UP * 0.640 + s.r * e * 0.014), tuple(P + UP * 0.654 + s.r * e * 0.070), tuple(P + UP * 0.690 + s.r * e * 0.128), tuple(s.at(e * 0.175, -0.010, -0.0140))], 18)
        part(t, *tube(path, [0.0092 - 0.0030 * i / 17 for i in range(18)], 12), bronze(), crease=60, **g)
        curl = smooth_path([path[8], tuple(Vector(path[8]) + s.r * e * 0.030 - UP * 0.012), tuple(Vector(path[8]) + s.r * e * 0.052 - UP * 0.002), tuple(Vector(path[8]) + s.r * e * 0.048 + UP * 0.016), tuple(Vector(path[8]) + s.r * e * 0.033 + UP * 0.014)], 16)
        part(t, *tube(curl, [0.0052 - 0.0022 * i / 15 for i in range(16)], 8), bronze(), crease=60, **g)
    part(t, *tube([tuple(P + UP * 0.680), tuple(s.at(0, 0, -0.0140))], [0.0190, 0.0300], 20), bronze(), crease=50, **g)
    tablet(t, s)


def build():
    stand('plaque')
