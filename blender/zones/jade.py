"""The plant beside the fish tank: an old jade tree in a Kashan pot, black fish between water weeds under a turquoise glaze. It has a
light map of its own, and the page gives its leaves and the glaze their shine (web/src/shine.js)."""
import math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from lib import cad
from lib.core import bezier, collider, link, node_mat, noisy, zone
from lib.shapes import bvh_of, charts, frames, tube_path
from zones.monstera import smooth01, soil

UP = Vector((0, 0, 1))
GOLD = math.radians(137.50776)
mix = lambda a, b, t: a + (b - a) * t
CLAY = (0.42, 0.155, 0.070)
PAINTED = 0.385                # metres of the pot's height in its picture, which goes once round it
SOIL, RIM = 0.318, 0.362
# How the page shines each of them (web/src/pure/shine.js: KINDS, by number) and how fine its light is.
FINISH = {'jd_leaf': (15, 1), 'jd_under': (15, 0.6), 'jd_glaze': (16, 1), 'jd_clay': (0, 0.5), 'jd_soil': (17, 0.35), 'jd_bark': (0, 1.3), 'jd_twig': (0, 0.5), 'jd_stone0': (17, 1.3), 'jd_stone1': (17, 1.3), 'jd_stone2': (17, 1.3), 'jd_stone3': (17, 1.3)}


class Net:
    """A few words for a material's nodes."""
    def __init__(self, nt):
        self.n, self.k = nt.nodes, nt.links

    def put(self, sock, v):
        if hasattr(v, 'node'):
            self.k.new(v, sock)
        else:
            sock.default_value = (*v, 1) if sock.type == 'RGBA' else v

    def math(self, op, *vs):
        q = self.n.new('ShaderNodeMath')
        q.operation = op
        for s, v in zip(q.inputs, vs):
            self.put(s, v)
        return q.outputs[0]

    def mix(self, a, b, f):
        q = self.n.new('ShaderNodeMix')
        q.data_type = 'RGBA'
        for key, v in (('A', a), ('B', b), ('Factor', f)):
            self.put(q.inputs[key], v)
        return q.outputs['Result']

    def fall(self, v, near, far, most=1.0, least=0.0):
        q = self.n.new('ShaderNodeMapRange')
        q.interpolation_type = 'SMOOTHSTEP'
        for key, x in (('From Min', near), ('From Max', far), ('To Min', most), ('To Max', least), ('Value', v)):
            self.put(q.inputs[key], x)
        return q.outputs['Result']

    def xyz(self, v):
        q = self.n.new('ShaderNodeSeparateXYZ')
        self.k.new(v, q.inputs['Vector'])
        return q.outputs

    def place(self, centre=(0, 0, 0), scale=(1, 1, 1)):
        tc, mp = self.n.new('ShaderNodeTexCoord'), self.n.new('ShaderNodeMapping')
        mp.inputs['Location'].default_value, mp.inputs['Scale'].default_value = tuple(-c * s for c, s in zip(centre, scale)), scale
        self.k.new(tc.outputs['Object'], mp.inputs['Vector'])
        return mp.outputs['Vector']

    def noise(self, vec, scale, detail=2, bend=0.0):
        q = self.n.new('ShaderNodeTexNoise')
        q.inputs['Scale'].default_value, q.inputs['Detail'].default_value, q.inputs['Distortion'].default_value = scale, detail, bend
        self.k.new(vec, q.inputs['Vector'])
        return q.outputs['Fac']


def skin(name, old, young, bloom, wash, washed):
    """A leaf's skin. Each point knows (attribute `grown`) how far its rim is, how far its tip is, and how much sun its leaf gets: the
    rims of those that get it are red."""
    red = (0.36, 0.030, 0.014)

    def build(nt, b):
        N = Net(nt)
        at = N.n.new('ShaderNodeAttribute')
        at.attribute_name = 'grown'
        rim, tip, sun = N.xyz(at.outputs['Vector'])
        P = N.place()
        col = N.mix(old, young, sun)
        col = N.mix(col, bloom, N.fall(N.noise(P, 38, 5, 0.4), 0.36, 0.66, 0.05, 0.40))
        col = N.mix(col, tuple(c * 0.55 for c in old), N.fall(N.noise(P, 260, 2), 0.60, 0.72, 0.0, 0.35))
        near, lit = N.math('MINIMUM', rim, N.math('MULTIPLY', tip, 0.55)), N.fall(sun, 0.25, 0.95, 0.10, 1.0)
        for a, z, much in ((0.0008, wash, washed), (0.0004, 0.0016, 0.92)):
            col = N.mix(col, red, N.math('MULTIPLY', N.fall(near, a, z, much), lit))
        N.put(b.inputs['Base Color'], N.mix(col, tuple(c * 0.8 for c in red), N.fall(tip, 0.0, 0.003, 0.85)))
    return node_mat(name, build)


def glaze(at):
    """Turquoise over clay: it ends a hand above the floor in slow drips, darker in them and in the rings the hands left; painted under it,
    kashan.png, black where it is dark."""
    def build(nt, b):
        N = Net(nt)
        P = N.place(at)
        p = N.xyz(P)
        z = p['Z']
        turn = N.math('ADD', N.math('MULTIPLY', z, 2 * math.pi / 0.024), N.math('MULTIPLY', N.math('SINE', N.math('MULTIPLY', z, 31.0)), 1.3))
        ring = N.math('MULTIPLY', N.math('MULTIPLY', N.math('SINE', turn), N.fall(z, 0.009, 0.039, 0.0, 1.0)), N.fall(z, 0.317, 0.347))
        deep = N.math('ADD', N.math('MULTIPLY', N.noise(N.place(at, (1, 1, 0.12)), 26, 3, 0.3), 0.9), N.math('SUBTRACT', 0.055, N.math('MULTIPLY', ring, 0.0605)))
        ramp = N.n.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position, e[0].color, e[1].position, e[1].color = 0.12, (0.110, 0.520, 0.500, 1), 0.92, (0.004, 0.130, 0.165, 1)
        e.new(0.5).color = (0.022, 0.330, 0.345, 1)
        N.put(ramp.inputs['Fac'], deep)
        round_, uv, im = (N.n.new('ShaderNode' + t) for t in ('TexGradient', 'CombineXYZ', 'TexImage'))
        round_.gradient_type = 'RADIAL'
        im.image = bpy.data.images.load(os.path.join(os.path.dirname(__file__), 'kashan.png'), check_existing=True)
        im.image.colorspace_settings.name = 'Non-Color'
        N.put(round_.inputs['Vector'], P)
        N.put(uv.inputs['X'], round_.outputs['Fac'])
        N.put(uv.inputs['Y'], N.math('DIVIDE', z, PAINTED))
        N.put(im.inputs['Vector'], uv.outputs['Vector'])
        col = N.mix((0.006, 0.020, 0.026), ramp.outputs['Color'], im.outputs['Color'])
        flat, out = N.n.new('ShaderNodeCombineXYZ'), N.n.new('ShaderNodeVectorMath')
        out.operation = 'NORMALIZE'
        N.put(flat.inputs['X'], p['X'])
        N.put(flat.inputs['Y'], p['Y'])
        N.put(out.inputs['Vector'], flat.outputs['Vector'])
        slow, drip = N.math('MULTIPLY', N.math('SUBTRACT', N.noise(out.outputs['Vector'], 1.7, 0), 0.5), 0.020), N.fall(N.noise(out.outputs['Vector'], 4.2, 0), 0.48, 0.74, 0.0, 0.0242)
        over = N.math('SUBTRACT', z, N.math('SUBTRACT', N.math('ADD', slow, 0.050), drip))
        col = N.mix(col, (0.002, 0.065, 0.0825), N.fall(over, 0.0, 0.010, 0.8))
        bare = N.mix(CLAY, tuple(c * 0.62 for c in CLAY), N.fall(N.noise(P, 70, 5), 0.35, 0.7, 0.0, 0.6))
        N.put(b.inputs['Base Color'], N.mix(bare, col, N.fall(over, -0.0006, 0.0006, 0.0, 1.0)))
    return node_mat('jd_glaze', build)


def bark(nt, b):
    # Old jade: grey brown, ringed across.
    N = Net(nt)
    col = N.mix((0.185, 0.130, 0.085), (0.075, 0.050, 0.034), N.fall(N.noise(N.place(scale=(0.35, 0.35, 2.6)), 60, 4, 0.8), 0.38, 0.62, 0.0, 1.0))
    N.put(b.inputs['Base Color'], N.mix(col, (0.30, 0.235, 0.165), N.fall(N.noise(N.place(), 45, 4), 0.55, 0.72, 0.0, 0.5)))


def mats(at):
    stone = lambda k, c, much: node_mat(f'jd_stone{k}', noisy(c, 40, much, 0.75))
    return {'leaf': skin('jd_leaf', (0.018, 0.090, 0.024), (0.085, 0.215, 0.040), (0.050, 0.150, 0.045), 0.006, 0.40),
            'under': skin('jd_under', (0.060, 0.150, 0.050), (0.120, 0.250, 0.065), (0.090, 0.190, 0.070), 0.005, 0.25),
            'glaze': glaze(at), 'clay': node_mat('jd_clay', noisy(CLAY, 50, 0.4, 0.88)), 'soil': node_mat('jd_soil', noisy((0.045, 0.030, 0.021), 60, 0.5, 1.0)),
            'bark': node_mat('jd_bark', bark), 'twig': node_mat('jd_twig', noisy((0.100, 0.160, 0.050), 60, 0.4, 0.75)),
            'stones': [stone(0, (0.50, 0.46, 0.39), 0.35), stone(1, (0.24, 0.225, 0.21), 0.35), stone(2, (0.43, 0.27, 0.17), 0.35), stone(3, (0.66, 0.64, 0.58), 0.25)]}


def spun(name, profile, at, mat, seg):
    """A thrown thing, (radius, height) from `at`, all of it unrolled into one piece of the light map."""
    bm = bmesh.new()
    uv, mark = charts(bm)
    wide, up, prev, was = max(r for r, _ in profile), 0.0, None, None
    for r, z in profile:
        # Its seam looks away from the hall.
        row = [bm.verts.new(at + Vector((r * math.cos(a), r * math.sin(a), z))) for a in (math.radians(60) + 2 * math.pi * k / seg for k in range(seg))]
        if prev:
            tall = math.hypot(r - was[0], z - was[1])
            for k in range(seg):
                j = (k + 1) % seg
                f = bm.faces.new((prev[k], prev[j], row[j], row[k]))
                f[mark] = 1
                for l, (i, v) in zip(f.loops, ((k, up), (k + 1, up), (k + 1, up + tall), (k, up + tall))):
                    l[uv].uv = (wide * 2 * math.pi * i / seg, v)
            up += tall
        prev, was = row, (r, z)
    o = link(name, bm, mat)
    cad.smooth(o, 42)
    o['smooth'] = True
    return o


def eased(pts, n):
    """A smooth line through (r, z) points, evenly walked."""
    P = [Vector((r, z)) for r, z in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        out += [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for t in (k / 10 for k in range(10))]
    out.append(P[-2])
    run = np.concatenate([[0], np.cumsum([(b - a).length for a, b in zip(out, out[1:])])])
    s = np.linspace(0, run[-1], n)
    return list(zip(np.interp(s, run, [p.x for p in out]), np.interp(s, run, [p.y for p in out])))


def pot(at, M):
    r, h, t = 0.176, 0.026, 0.007
    spun('entry_plant_saucer', [(r * 0.84, 0.0010), (r * 0.95, h * 0.55), (r, h - 0.003), (r - t * 0.5, h + 0.001), (r - t - 0.001, h - 0.003), (r * 0.80, 0.0095), (0.118, 0.0092)], at, M['clay'], 40)
    outer = [(0.122, 0.0092), (0.128, 0.022), (0.158, 0.070), (0.190, 0.140), (0.202, 0.205), (0.197, 0.270), (0.182, 0.318), (0.179, 0.336), (0.184, 0.347)]
    lip, wall = 0.0085, 0.014
    rolled = [(outer[-1][0] + lip * math.sin(a) * 0.9 - (1 - math.cos(a)) * wall / 2, outer[-1][1] + lip * (1 - math.cos(a)) * 0.9) for a in (math.pi * i / 5 for i in range(1, 5))]
    spun('entry_plant_pot', eased(outer, 12) + rolled + [(0.170, 0.345), (0.168, 0.305)], at, M['glaze'], 44)


def stones(at, on, M, rnd, n, trunk):
    """Rounded stones lying on the earth, none in another; what of them would lie in the earth is left away."""
    placed, tries, bms = [], 0, [bmesh.new() for _ in M['stones']]
    small, big = 0.0080, 0.0195
    while len(placed) < n and tries < n * 60:
        tries += 1
        s = mix(small, big, rnd.random() ** 1.6 if tries > n * 6 else rnd.uniform(0.4, 1))
        rr, a = math.sqrt(rnd.random()) * (0.166 - s * 1.1), rnd.uniform(0, 6.283)
        p = Vector((at.x + rr * math.cos(a), at.y + rr * math.sin(a)))
        if any((p - q).length < (s + r) * 0.98 for q, r in placed) or (p - at.xy).length < s + trunk:
            continue
        placed.append((p, s))
        k = rnd.choices(range(4), (3, 3, 2, 4))[0]
        flat = rnd.uniform(0.5, 0.72)
        T = Matrix.Translation((*p, on(*p) + s * flat * 0.45)) @ Matrix.Rotation(rnd.uniform(0, 6.283), 4, 'Z') @ Matrix.Rotation(rnd.uniform(-0.3, 0.3), 4, 'X')
        bend = [rnd.uniform(0.90, 1.06) for _ in range(16)]
        bm, seg, last = bms[k], 8 if s > 0.0145 else 6, None
        for r, h in ((0.97, -0.42), (0.86, 0.46)):
            row = [bm.verts.new(T @ Vector((s * r * bend[i] * math.cos(q), s * r * 0.84 * bend[i] * math.sin(q), s * flat * h * bend[8 + i]))) for i, q in enumerate(2 * math.pi * i / seg + 0.4 * h for i in range(seg))]
            for i in range(seg if last else 0):
                j = (i + 1) % seg
                bm.faces.new((last[i], last[j], row[j], row[i]))
            last = row
        top = bm.verts.new(T @ Vector((0, 0, s * flat)))
        for i in range(seg):
            bm.faces.new((last[i], last[(i + 1) % seg], top))
    for k, bm in enumerate(bms):
        o = link(f'entry_plant_stones{k}', bm, M['stones'][k])
        cad.smooth(o, 80)
        o['smooth'] = True


def leaf(base, fwd, up, L, cup, sun, twist, tried=False):
    """A thick round leaf: at each place along it its upper side from rim to rim, then its tip; under it a keel, one point the rims run
    down to. (points, the faces above, the faces below, `grown`, points laid flat.) `tried`: rounder, to see whether it fits."""
    vs, top, low = ((0.0, 0.28, 0.56, 0.80, 0.96), (-1, -0.45, 0.45, 1), (0.5, -0.5)) if tried else ((0.0, 0.30, 0.60, 0.83, 0.96), (-1, 0, 1), ())
    f0 = Vector(fwd).normalized()
    s = f0.cross(Vector(up)).normalized()
    n0 = s.cross(f0).normalized()
    W, T, bend = L * 0.70, 0.0098 * (L / 0.055) ** 0.6, lambda v: 0.30 * v * v
    V, G, flat, c, was = [], [], [], Vector(base), 0.0

    def put(v, *points):
        a = bend(v)
        n = n0 * math.cos(a) - f0 * math.sin(a)
        across, n = s * math.cos(twist * v) + n * math.sin(twist * v), n * math.cos(twist * v) - s * math.sin(twist * v)
        half = W / 2 * (0.30 + 0.70 * smooth01(v / 0.62) if v < 0.62 else max(0.10, (1 - ((v - 0.62) / 0.38) ** 2.4) ** 0.60))
        thick = T * (0.5 + 0.5 * smooth01(v / 0.35)) * (1 - 0.45 * smooth01((v - 0.6) / 0.4))
        for q, under in points:
            V.append(c + across * (q * half) + n * (cup * half * q * q - under * thick * (1 - abs(q) ** 2.2) ** 0.7))
            G.append(((1 - abs(q)) * half, (1 - v) * L, sun))
            flat.append((q * half, v * L))
    for v in vs:
        a = (bend(v) + bend(was)) / 2
        c = c + (f0 * math.cos(a) + n0 * math.sin(a)) * (L * (v - was))
        was = v
        put(v, *((q, 0) for q in top), *((q, 1) for q in low))
    a = bend(1.0)
    V.append(c + (f0 * math.cos(a) + n0 * math.sin(a)) * 0.0016)
    G.append((0.0, 0.0, sun))
    flat.append((0.0, L + 0.0016))
    k, m, tip = len(top) - 1, len(top) + len(low), len(V) - 1
    at = lambda j, i: tip if j == len(vs) else j * m + i % m
    quad = lambda j, i: (at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i))[:3 if j == len(vs) - 1 else 4]
    above = [quad(j, i) for j in range(len(vs)) for i in range(k)]
    if tried:
        return V, above, [quad(j, i) for j in range(len(vs)) for i in range(k, m)] + [tuple(range(m))], G, flat
    c = (V[at(1, 1)] + V[at(2, 1)]) / 2
    put(0.45, (0, 1))
    rim = [at(j, 0) for j in range(len(vs))] + [tip] + [at(j, k) for j in reversed(range(len(vs)))]
    return V, above, [(len(V) - 1, a, b) for a, b in zip(rim, rim[1:])], G, flat


def foliage(leaves, M):
    bm = bmesh.new()
    lay = bm.verts.layers.float_vector.new('grown')
    uv, mark = charts(bm)
    for V, above, below, G, flat in leaves:
        vs = [bm.verts.new(p) for p in V]
        for v, g in zip(vs, G):
            v[lay] = g
        for under, faces in enumerate((above, below)):
            for f in faces:
                q = bm.faces.new([vs[i] for i in f])
                q.material_index, q[mark] = under, 1
                for l, i in zip(q.loops, f):
                    l[uv].uv = (flat[i][0] + 9 * under, flat[i][1])
    o = link('entry_plant_leaves', bm, M['leaf'])
    o.data.materials.append(M['under'])
    cad.smooth(o, 55)
    o['smooth'] = True
    return o


def split(tips, k, rnd):
    # The tips in `k` groups, each about its own middle.
    mids = [rnd.choice(tips)]
    while len(mids) < k:
        mids.append(max(tips, key=lambda p: min((p - q).length for q in mids)))
    for _ in range(12):
        bins = [[] for _ in mids]
        for p in tips:
            bins[min(range(len(mids)), key=lambda i: (p - mids[i]).length)].append(p)
        mids = [sum(b, Vector()) / len(b) if b else m for b, m in zip(bins, mids)]
    return [b for b in bins if b]


def lighter(objs, most):
    """Leaves away the faces that do not show, then of leaves and wood those that show least, the undersides deep in the crown, until `most`
    triangles are left. The page's eye is never lower than half a metre: it sees the plant from a little under it to straight above."""
    rnd, ways = random.Random(3), []
    for e, n in ((-0.16, 24), (-0.02, 24), (0.12, 24), (0.28, 24), (0.46, 22), (0.68, 18), (0.95, 14), (1.30, 6)):
        ways += [Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) for a in (2 * math.pi * (i + 3 * e) / n for i in range(n))]
    tree, shows, count = bvh_of(objs), [], 0
    for o in objs:
        for f in o.data.polygons:
            vs, n = [o.data.vertices[i].co for i in f.vertices], f.normal
            seen = 0.0
            for w in ways:
                face = n.dot(w)
                if face > 0.02:
                    a, b = rnd.sample(vs, 2)
                    p = f.center.lerp(a.lerp(b, rnd.random()), rnd.random() ** 0.5)
                    if tree.ray_cast(p + n * 2e-4, w, 1.2)[0] is None:
                        seen += face
            shows.append((seen * f.area, len(vs) - 2, o.name, f.index, 'stone' in o.name))
            count += len(vs) - 2
    away, left = {o.name: set() for o in objs}, count
    for seen, n, name, i, small in sorted(shows):
        if not seen or left > most and not small:
            away[name].add(i)
            left -= n
    for o in objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in away[o.name]], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    print(f'  the jade tree: {left} of {count} triangles, {sum(s == 0 for s, *_ in shows)} faces show from nowhere', flush=True)


def tree(at, M):
    rnd = random.Random(5)
    pot(at, M)
    on = soil(0.171, SOIL, M['soil'], rnd, rings=5, lump=0.005, crown=0.016, at=at.xy, name='entry_plant_soil', ph=[rnd.uniform(0, 6.28) for _ in range(4)])
    z = on(at.x, at.y)
    mid = at + UP * (z + 0.330)
    # The tips of its twigs, over a dome and a few within; then the wood is forked down from them to the trunk.
    tips, n = [], 46
    for i in range(n):
        y = 1 - (i + 0.5) / n * 1.22
        r, a, k = math.sqrt(max(0.0, 1 - y * y)), i * GOLD, rnd.uniform(0.84, 1.05)
        tips.append(mid + Vector((r * math.cos(a) * 0.305 * k, r * math.sin(a) * 0.305 * k, (y * 0.265 + 0.02) * k)))
    for i in range(8):
        a, r = i * GOLD * 1.7, rnd.uniform(0.09, 0.17)
        tips.append(mid + Vector((r * math.cos(a), r * math.sin(a), rnd.uniform(-0.03, 0.15))))
    wood, limbs, ends = [], [], []
    thick = lambda c: 0.0046 * c ** 0.50

    # Each limb is told rounder than it is built, for the leaves to keep clear of.
    def fit(V, F):
        c = sum(V, Vector()) / len(V)
        limbs.append((BVHTree.FromPolygons(V, F), c, max((p - c).length for p in V)))

    def limb(line, r0, r1, bump, built, tried):
        size = lambda m: [mix(r0, r1, i / m) * bump(i / m) for i in range(m + 1)]
        m, seg = tried
        V = [p + (x * math.cos(a) + y * math.sin(a)) * q for p, q, (_, x, y) in zip(line(m), size(m), frames(line(m))) for a in (2 * math.pi * k / seg for k in range(seg))]
        fit(V, [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(m) for k in range(seg)])
        m, seg = built
        wood.append(tube_path(f'entry_plant_wood{len(wood)}', line(m), size(m), M['bark' if r0 > 0.0066 else 'twig'], seg=seg, cap0=False, cap1=m == 2, chart=True))

    def knee(p, r, built, tried):
        def ball(fine, r):
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=fine, radius=r, matrix=Matrix.Translation(p))
            bm.verts.index_update()
            return bm
        bm = ball(tried, r)
        fit([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces])
        bm.free()
        if built:
            wood.append(link(f'entry_plant_wood{len(wood)}', ball(built, r * 1.05), M['bark' if r > 0.0066 else 'twig']))
            wood[-1]['smooth'] = True

    def grow(p, was, group, r_in, depth):
        c = sum(group, Vector()) / len(group)
        alone = len(group) == 1
        to = group[0] if alone else p + (c - p) * (0.44 if depth else 0.50) + UP * (0.012 if depth < 2 else 0.004)
        d = to - p
        L = d.length
        r0, r1 = min(r_in, thick(len(group)) * 1.10), thick(len(group)) * (0.72 if alone else 0.90)
        end = (d.normalized() + UP * (0.55 if alone else 0.15)).normalized()
        kink = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.4, 0.4))) * L * 0.07
        line = lambda m: [Vector(q) for q in bezier(tuple(p), tuple(p + (was * 0.45 + d.normalized() * 0.55).normalized() * L * 0.36 + kink), tuple(to - end * L * 0.36 + kink), tuple(to), m)]
        few = len(group) < 3
        limb(line, r0, r1, lambda t: 1 + (0.05 * math.sin(t * (11.5 if few else 18.4) + L * 90) if r0 > 0.006 else 0), (2 if alone else 3 if few else 4, 8 if r0 > 0.014 else 6 if r0 > 0.008 else 4), (5 if few else 8, 14 if r0 > 0.014 else 9 if r0 > 0.008 else 6))
        pts = line(5 if few else 8)
        go = (pts[-1] - pts[-2]).normalized()
        if alone:
            ends.append((pts, go))
            return
        # The knee where it forks.
        knee(to, r1 * 1.05, 0 if few else 2 if r1 > 0.016 else 1, 2 if r1 > 0.012 else 1)
        for g in split(group, min(len(group), 4 if depth == 0 else 3 if len(group) > 7 else 2), rnd):
            grow(to, go, g, r1, depth + 1)
    fork, foot, r = at + Vector((-0.012, -0.006, z + 0.112)), at + Vector((0.010, 0.004, z - 0.012)), thick(len(tips))
    trunk = lambda m: [Vector(p) for p in bezier(tuple(foot), tuple(foot + Vector((0.004, 0, 0.040))), tuple(fork - Vector((-0.012, 0.004, 0.045))), tuple(fork), m)]
    limb(trunk, r, r, lambda t: 0.98 - 0.16 * t + 0.62 * (1 - t) ** 3 + 0.035 * math.sin(t * 25.2), (9, 15), (12, 18))
    knee(fork, r * 0.84, 2, 3)
    for g in split(tips, 4, rnd):
        grow(fork - UP * 0.012, UP, g, r * 0.74, 1)
    # The leaves, in pairs crosswise from each tip down, the outermost first: each where it touches neither another nor a limb.
    leaves, kept, lost = [], [], 0
    for ti, (pts, go) in enumerate(sorted(ends, key=lambda e: -(e[0][-1] - mid).length)):
        x = go.orthogonal().normalized()
        y = go.cross(x)
        a0 = rnd.uniform(0, math.pi)
        for k, (back, size, lean, sun) in enumerate(((0.000, 0.042, 0.50, 0.80), (0.010, 0.064, 0.98, 0.42), (0.028, 0.074, 1.24, 0.16), (0.050, 0.068, 1.38, 0.05))):
            tip = pts[-1] - go * back
            if back > (pts[-1] - pts[0]).length * 0.80:
                break
            for q in range(2):
                for t in range(7):
                    a = a0 + k * math.pi / 2 + q * math.pi + (0, 0.28, -0.28, 0.6, -0.6, 0.15, -0.15)[t]
                    L = size * rnd.uniform(0.90, 1.08) * (1, 1, 1, 0.92, 0.92, 0.72, 0.72)[t]
                    o = x * math.cos(a) + y * math.sin(a)
                    f = (go * math.cos(lean) + o * math.sin(lean) + UP * 0.12).normalized()
                    lit = min(1, sun * rnd.uniform(0.7, 1.05) + 0.35 * smooth01((tip.z - mid.z) / 0.28) * rnd.uniform(0.2, 1.0))
                    how = (tip + o * 0.0022, f, go + UP * 0.35, L, 0.16 if k else 0.3, lit, rnd.uniform(-0.12, 0.12))
                    V, above, below, *_ = leaf(*how, tried=True)
                    c = sum(V, Vector()) / len(V)
                    if min(p.z for p in V) < on(c.x, c.y) + 0.01 and (c - at).xy.length < 0.2:
                        continue
                    T = BVHTree.FromPolygons([tip + (p - tip) * 0.995 if (p - tip).length > 0.012 else p + f * 0.004 for p in V], above + below)
                    if any((c - c2).length < 0.095 and of != (ti, k) and T.overlap(T2) for T2, c2, of in kept) or any((c - c2).length < r2 + 0.04 and (c2 - tip).length > 0.02 and T.overlap(T2) for T2, c2, r2 in limbs):
                        continue
                    leaves.append(leaf(*how))
                    kept.append((T, c, (ti, k)))
                    break
                else:
                    lost += 1
    print(f'  the jade tree: {len(leaves)} leaves, {lost} had no room', flush=True)
    crown = foliage(leaves, M)
    stones(at, on, M, rnd, 90, r * 1.5)
    return crown


def build(at):
    at = Vector((*at, 0))
    with zone('jade', px=2048, samples=4, gap=3, finish={'kinds': FINISH, 'moves': {}, 'least': 0.012}):
        crown = tree(at, mats(at))
        # The pot, which BH-22 waters, and over it the leaves, which reach farther out than it does.
        collider('entry_plant', (at.x - 0.205, at.y - 0.205, -1), (at.x + 0.205, at.y + 0.205, RIM))
        lo, hi = ([f(v.co[i] for v in crown.data.vertices) for i in range(3)] for f in (min, max))
        print('  the jade tree: its leaves from', [round(v, 2) for v in lo], 'to', [round(v, 2) for v in hi], flush=True)
        collider('entry_plant', (lo[0] + 0.08, lo[1] + 0.08, lo[2]), (hi[0] - 0.08, hi[1] - 0.08, hi[2]))
        lighter([o for o in bpy.data.objects if o.name.startswith(('entry_plant_stones', 'entry_plant_wood', 'entry_plant_leaves'))], 14700)
