"""The plant behind the piano, between the wall screen and the album covers: a monstera climbing a coir pole in a woven
seagrass basket. It has a light map of its own, and the page gives its leaves their sheen (web/src/grand.js)."""
import math, random
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from lib import cad
from lib.core import principled, node_mat, noisy, link, collider, bezier, zone
from lib.shapes import charts, lathe, loft, tube_path, bvh_of, clear_of, drop

SPOT = Vector((21.45, 11.45))
UP = Vector((0, 0, 1))
way = lambda deg: Vector((math.cos(math.radians(deg)), math.sin(math.radians(deg)), 0))     # 180 is west, into the room; 0 the wall
smooth01 = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1.0, max(0.0, x)))
# How the page shines each of them (web/src/pure/grand.js: SHINE, by number) and how fine its light is.
FINISH = {'pp_split': (10, 1), 'pp_split_under': (13, 0.6), 'pp_split_stalk': (10, 0.5), 'pp_split_stem': (13, 0.5), 'pp_soil': (13, 0.4), 'pp_coir': (13, 0.5), 'pp_twine': (13, 0.5), 'pp_grass': (13, 0.6),
          'pp_weave': (13, 0.6), 'pp_weave_dark': (13, 0.6), 'pp_grass_dark': (13, 0.5), 'pp_moss': (13, 0.4), 'pp_growpot': (13, 0.2)}


def blade_mat(name, deep, fresh, vein, rough, mid=(0.0015, 0.004), side=(0.0008, 0.003), much=0.5):
    """A leaf's skin. Each point knows (attribute `grown`) how far it is from the midrib, how far from a side vein, and how young its leaf is."""
    def build(nt, b):
        n, k = nt.nodes, nt.links
        at = n.new('ShaderNodeAttribute')
        at.attribute_name = 'grown'
        xyz = n.new('ShaderNodeSeparateXYZ')
        k.new(at.outputs['Vector'], xyz.inputs['Vector'])

        def line(sock, w, most):
            r = n.new('ShaderNodeMapRange')
            r.interpolation_type = 'SMOOTHSTEP'
            for key, v in (('From Min', w[0]), ('From Max', w[1]), ('To Min', most), ('To Max', 0.0)):
                r.inputs[key].default_value = v
            k.new(sock, r.inputs['Value'])
            return r.outputs['Result']

        def mix(a, c, fac):
            m = n.new('ShaderNodeMix')
            m.data_type = 'RGBA'
            for key, v in (('A', a), ('B', c)):
                if isinstance(v, tuple):
                    m.inputs[key].default_value = (*v, 1)
                else:
                    k.new(v, m.inputs[key])
            k.new(fac, m.inputs['Factor'])
            return m.outputs['Result']

        spots = n.new('ShaderNodeMath')
        spots.operation, spots.inputs[1].default_value = 'MULTIPLY', 0.5
        tc, no = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeTexNoise')
        no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 14, 3
        k.new(tc.outputs['Object'], no.inputs['Vector'])
        k.new(no.outputs['Fac'], spots.inputs[0])
        col = mix(deep, fresh, xyz.outputs['Z'])
        col = mix(col, tuple(c * 0.55 for c in deep), spots.outputs['Value'])
        col = mix(col, vein, line(xyz.outputs['Y'], side, much))
        col = mix(col, vein, line(xyz.outputs['X'], mid, 0.92))
        k.new(col, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        b.inputs['Specular IOR Level'].default_value = 0.4
    return node_mat(name, build)


def woven(over, under):
    # A strand is light where it comes over a stake and dark where it goes under one (`grown`).
    def build(nt, b):
        n, k = nt.nodes, nt.links
        at, xyz, tc, no = (n.new('ShaderNode' + t) for t in ('Attribute', 'SeparateXYZ', 'TexCoord', 'TexNoise'))
        at.attribute_name = 'grown'
        no.inputs['Scale'].default_value = 60
        k.new(tc.outputs['Object'], no.inputs['Vector'])
        k.new(at.outputs['Vector'], xyz.inputs['Vector'])
        a, c = n.new('ShaderNodeMix'), n.new('ShaderNodeMix')
        a.data_type = c.data_type = 'RGBA'
        c.blend_type = 'MULTIPLY'
        a.inputs['A'].default_value, a.inputs['B'].default_value, c.inputs['Factor'].default_value = (*under, 1), (*over, 1), 0.3
        k.new(xyz.outputs['X'], a.inputs['Factor'])
        k.new(a.outputs['Result'], c.inputs['A'])
        k.new(no.outputs['Color'], c.inputs['B'])
        k.new(c.outputs['Result'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.85
    return build


def mats(M):
    new = {
        'pp_soil': lambda: node_mat('pp_soil', noisy((0.045, 0.030, 0.021), 60, 0.5, 1.0)),
        'pp_split': lambda: blade_mat('pp_split', (0.013, 0.075, 0.026), (0.070, 0.240, 0.045), (0.13, 0.27, 0.075), 0.40, mid=(0.0020, 0.0060), side=(0.0006, 0.0042), much=0.42),
        'pp_split_under': lambda: blade_mat('pp_split_under', (0.050, 0.145, 0.055), (0.10, 0.27, 0.07), (0.17, 0.30, 0.11), 0.6, mid=(0.0030, 0.0070), side=(0.0012, 0.0045), much=0.5),
        'pp_split_stalk': lambda: principled('pp_split_stalk', (0.055, 0.145, 0.038), 0.5),
        'pp_split_stem': lambda: node_mat('pp_split_stem', noisy((0.10, 0.125, 0.045), 60, 0.45, 0.8)),
        'pp_coir': lambda: node_mat('pp_coir', noisy((0.16, 0.085, 0.040), 120, 0.55, 1.0)),
        'pp_twine': lambda: principled('pp_twine', (0.42, 0.32, 0.19), 0.9),
        'pp_grass': lambda: node_mat('pp_grass', noisy((0.52, 0.375, 0.205), 70, 0.35, 0.85)),
        'pp_weave': lambda: node_mat('pp_weave', woven((0.56, 0.405, 0.22), (0.20, 0.125, 0.06))),
        'pp_weave_dark': lambda: node_mat('pp_weave_dark', woven((0.050, 0.038, 0.030), (0.014, 0.010, 0.008))),
        'pp_grass_dark': lambda: node_mat('pp_grass_dark', noisy((0.040, 0.030, 0.024), 70, 0.4, 0.85)),
        'pp_growpot': lambda: principled('pp_growpot', (0.050, 0.040, 0.034), 0.6),
        'pp_moss': lambda: node_mat('pp_moss', noisy((0.085, 0.125, 0.030), 90, 0.6, 1.0)),
    }
    for k, f in new.items():
        if k not in M:
            M[k] = f()


def halves(V, f, rim):
    # A four-cornered face cut across its shorter way, never from one point of the leaf's edge to another.
    if len(f) == 3:
        return [f]
    a, b, c, d = f
    one, two = (({p, q} <= rim, np.linalg.norm(V[p] - V[q])) for p, q in ((a, c), (b, d)))
    return [(a, b, c), (a, c, d)] if one <= two else [(a, b, d), (b, c, d)]


def grow(name, part, mats_, t):
    """A leaf (points, faces, grown, points laid flat): two skins, `t` apart in the middle and one where it ends, its underside in the second
    material. Each skin lies on the light map in one piece."""
    bm = bmesh.new()
    lay = bm.verts.layers.float_vector.new('grown')
    uv, mark = charts(bm)
    V, F, G, W = part
    V, G, W = [np.array(p, float) for p in V], list(G), list(W)
    edges = {(f[i], f[(i + 1) % len(f)]) for f in F for i in range(len(f))}
    rim = {p for a, b in edges if (b, a) not in edges for p in (a, b)}
    # In threes, cut the same way above and below: a bent four-cornered face folds differently on each side and pokes through.
    F = [q for f in F for q in halves(V, f, rim)]
    # A face with all its corners on the edge gets one more in its middle, or the two skins would lie in one another there.
    for f in [f for f in F if rim.issuperset(f)]:
        F.remove(f)
        F += [(f[i], f[(i + 1) % 3], len(V)) for i in range(3)]
        V.append(sum(V[i] for i in f) / 3)
        G.append(tuple(sum(G[i][k] for i in f) / 3 for k in range(3)))
        W.append(tuple(sum(W[i][k] for i in f) / 3 for k in range(2)))
    V = np.array(V)
    n = np.zeros_like(V)
    for f in F:
        c = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]])
        for i in f:
            n[i] += c
    n /= np.linalg.norm(n, axis=1)[:, None]
    top = [bm.verts.new(Vector(p if i in rim else p + n[i] * t / 2)) for i, p in enumerate(V)]
    low = [top[i] if i in rim else bm.verts.new(Vector(p - n[i] * t / 2)) for i, p in enumerate(V)]
    for i, g in enumerate(G):
        top[i][lay] = low[i][lay] = g
    for f in F:
        for skin, turn in ((top, 1), (low, -1)):
            q = bm.faces.new([skin[i] for i in f[::turn]])
            q.material_index, q[mark] = int(turn < 0), 1
            for l, i in zip(q.loops, f[::turn]):
                l[uv].uv = (W[i][0] + 9 * (turn < 0), W[i][1])
    o = link(name, bm, mats_[0], 'baked')
    o.data.materials.append(mats_[1])
    cad.smooth(o, 50)
    o['smooth'] = True
    return o


def soil(R, z, mat, rnd, rings=7, seg=28, lump=0.006, crown=0.010, at=SPOT, name='glass_plant_soil', ph=None):
    # Earth: lumpy, a little hollow round its edge, its skirt sunk in the pot's wall. `ph`: where its lumps lie.
    ph = ph or [rnd.uniform(0, 6.28) for _ in range(6)]
    h = lambda x, y: lump * (0.5 * math.sin(41 * x + ph[0]) * math.cos(37 * y + ph[1]) + 0.35 * math.sin(83 * x + 29 * y + ph[2]) + 0.3 * math.cos(71 * y - 47 * x + ph[3]))
    top = lambda x, y: z + h(x, y) + crown * (1 - (math.hypot(x, y) / R) ** 2)
    bm = bmesh.new()
    mid = bm.verts.new((at.x, at.y, top(0, 0)))
    prev = None
    for i in range(1, rings + 1):
        r = R * i / rings
        row = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            x, y = r * math.cos(a), r * math.sin(a)
            row.append(bm.verts.new((at.x + x, at.y + y, top(x, y))))
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((mid, row[k], row[j]) if prev is None else (prev[k], row[k], row[j], prev[j]))
        prev = row
    o = link(name, bm, mat, 'baked')
    cad.smooth(o, 80)
    o['smooth'] = True
    return lambda x, y: top(x - at.x, y - at.y)


def moss(R, on, mat, rnd, n, size, avoid, flat=0.34):
    """Cushions of moss lying on the earth, none in another or in a stem."""
    bm, placed, tries = bmesh.new(), [], 0
    while len(placed) < n and tries < n * 40:
        tries += 1
        s = rnd.uniform(*size)
        rr, a = math.sqrt(rnd.random()) * (R - s * 1.25), rnd.uniform(0, 6.283)
        p = Vector((SPOT.x + rr * math.cos(a), SPOT.y + rr * math.sin(a)))
        if any((p - q).length < (s + r) * 1.04 for q, r in placed) or any((p - Vector(q[:2])).length < s + r + 0.002 for q, r in avoid):
            continue
        placed.append((p, s))
        T = Matrix.Translation((p.x, p.y, on(p.x, p.y) + s * flat * 0.35)) @ Matrix.Rotation(rnd.uniform(0, 6.283), 4, 'Z') @ Matrix.Rotation(rnd.uniform(-0.25, 0.25), 4, 'X')
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0, matrix=T @ Matrix.Diagonal((s, s * rnd.uniform(0.7, 0.95), s * flat, 1)))
    o = link('glass_plant_moss', bm, mat, 'baked')
    cad.smooth(o, 80)
    o['smooth'] = True


def pot_only():
    # What a stem may not touch: the pot, not the earth it stands in.
    return [o for o in bpy.data.objects if o.name.startswith('glass_plant_') and o.name != 'glass_plant_soil']


def path(p0, p1, p2, p3, n):
    return [Vector(q) for q in bezier(tuple(p0), tuple(p1), tuple(p2), tuple(p3), n)]


def fits(made, room):
    """Whether every new piece keeps clear of what stands already and of the wall and the walkway."""
    for o in made:
        for v in o.data.vertices:
            if v.co.x > 21.965 or v.co.x < 20.82 or v.co.z < 0.47 and (v.co.xy - SPOT).length > 0.24:
                return False
        if not clear_of(o, room):
            return False
    return True


def grown_in(tries, make, room, what):
    for t in range(tries):
        made = make(t)
        if fits(made, room):
            room += [bvh_of([o]) for o in made]
            return made
        for o in made:
            drop(o)
    raise RuntimeError(f'the monstera: no room for {what}')


def basket(M):
    """A seagrass basket: rows woven over and under its stakes, a dark band, a plaited rim, two handles; the grower's pot inside."""
    X, Y, H, ROWS, SEG = SPOT.x, SPOT.y, 0.43, 13, 52
    R = lambda z: 0.196 + 0.052 * math.sin(math.pi * (0.16 + 0.56 * z / H)) - 0.018 * smooth01((z / H - 0.62) / 0.38)
    bm = bmesh.new()
    lay = bm.verts.layers.float_vector.new('grown')
    uv, mark = charts(bm)
    prev, up = None, 0.0
    lift = 0.0008

    def round_(low, high, tall):
        # One row of its wall, all of it unrolled into one piece of the light map.
        nonlocal up
        for k in range(SEG):
            f = bm.faces.new((low[k], low[(k + 1) % SEG], high[(k + 1) % SEG], high[k]))
            f[mark] = 1
            for l, (i, v) in zip(f.loops, ((k, up), (k + 1, up), (k + 1, up + tall), (k, up + tall))):
                l[uv].uv = (0.225 * 2 * math.pi * i / SEG, v)
            yield f
        up += tall
    for i in range(ROWS * 2 + 1):
        z = lift + (H - lift) * i / (ROWS * 2)
        row = []
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            over = 0.0062 * math.cos(math.pi * k / 2 + math.pi * (i // 2)) if i % 2 else 0.0
            r = R(z) + (0.0 if i % 2 else -0.0070) + over
            row.append(bm.verts.new((X + r * math.cos(a), Y + r * math.sin(a), z)))
            row[-1][lay] = ((0.70 + 0.30 * over / 0.0062) if i % 2 else 0.12, 0, 0)
        if prev:
            for f in round_(prev, row, (H - lift) / (ROWS * 2)):
                f.material_index = int(i in (17, 18, 19, 20))
        prev = row
    lip = [bm.verts.new((X + (R(H) - 0.018) * math.cos(2 * math.pi * k / SEG), Y + (R(H) - 0.018) * math.sin(2 * math.pi * k / SEG), H)) for k in range(SEG)]
    low = [bm.verts.new((X + (R(H) - 0.020) * math.cos(2 * math.pi * k / SEG), Y + (R(H) - 0.020) * math.sin(2 * math.pi * k / SEG), 0.33)) for k in range(SEG)]
    for v in lip + low:
        v[lay] = (0.85, 0, 0)
    for a_, b_, tall in ((prev, lip, 0.018), (lip, low, H - 0.33)):
        list(round_(a_, b_, tall))
    o = link('glass_plant_basket', bm, M['pp_weave'], 'baked')
    o.data.materials.append(M['pp_weave_dark'])
    cad.smooth(o, 60)
    o['smooth'] = True
    # The rim: three strands plaited round, down over the wall's edge, or a black slit under them blinks from across the house.
    for s in range(3):
        loop = []
        for k in range(65):
            a = 2 * math.pi * k / 65
            t = 13 * a + 2 * math.pi * s / 3
            loop.append((Vector((X, Y, H + 0.0035)) + Vector((math.cos(a), math.sin(a), 0)) * (R(H) - 0.009 + 0.0078 * math.cos(t)) + UP * 0.0056 * math.sin(t), a))
        loft(f'glass_plant_plait{s}', [[p + (Vector((math.cos(a), math.sin(a), 0)) * math.cos(b) + UP * math.sin(b)) * 0.0062 for b in (2 * math.pi * j / 5 for j in range(4))] for p, a in loop], M['pp_grass'], closed_v=True, chart=True)
    for i, az in enumerate((90, 270)):
        out, side = way(az), way(az + 90)
        c = Vector((X, Y, H - 0.055)) + out * (R(H - 0.055) - 0.003)
        pts = path(c - side * 0.060, c - side * 0.064 + out * 0.012 + UP * 0.125, c + side * 0.064 + out * 0.012 + UP * 0.125, c + side * 0.060, 16)
        tube_path(f'glass_plant_handle{i}', pts, [0.0074] * 17, M['pp_grass_dark'], seg=7, chart=True)
    r_pot = R(H) - 0.026
    lathe('glass_plant_growpot', [(r_pot, 0.34), (r_pot + 0.0018, H - 0.026), (r_pot - 0.0012, H - 0.024), (r_pot - 0.0042, H - 0.026), (r_pot - 0.0052, 0.34)], (X, Y, 0), M['pp_growpot'], seg=44)
    return r_pot - 0.0045, 0.378


SPLIT_S = (0.0, 0.10, 0.25, 0.46, 0.64, 0.85, 1.0)
LOBES = [(0.03, 146, 0.40, 22), (0.08, 114, 0.50, 30), (0.17, 90, 0.54, 34), (0.29, 73, 0.51, 34), (0.43, 57, 0.43, 28), (0.57, 41, 0.33, 20)]


def split_leaf(J, fwd, up, L, rnd, young=0.0, droop=0.75, fold=0.20, first=0.46, holes=True):
    """A monstera leaf: six lobes a side and one at the tip, each round its own vein, joined near the midrib and split from there
    to the edge, with holes beside the midrib. (points, faces, grown, points laid flat)"""
    f = Vector(fwd).normalized()
    s_ = f.cross(Vector(up)).normalized()
    n = s_.cross(f).normalized()
    ph = [rnd.uniform(-1, 1) for _ in range(16)]
    size = [rnd.uniform(0.93, 1.06) for _ in range(16)]
    V, F, G, W, ids = [], [], [], [], {}

    def centre(i, s):
        if i == len(LOBES):
            return np.array((0.0, 0.69 + s * 0.36))
        if i < 0:
            return np.array((math.sin(math.radians(171)), math.cos(math.radians(171)))) * 0.27 * s
        m, th, ln, c = LOBES[i]
        ln *= size[i]
        a, c = math.radians(th), math.radians(c)
        return np.array((ln * (math.cos(a - c * s) - math.cos(a)) / c, m + ln * (math.sin(a) - math.sin(a - c * s)) / c))

    def gap(i, j, side):
        # How much of the space between two lobes is open there.
        s, w = SPLIT_S[j], ph[i + (6 if side > 0 else 0)]
        hole = holes and i in (1, 2, 3) and w > -0.45
        if hole and s == 0.25:
            return 0.27 + 0.09 * w
        start = SPLIT_S[SPLIT_S.index(first) + 1] if hole else first
        return 0.0 if s <= start else 0.07 + 0.70 * ((s - start) / (1 - start)) ** 2.0

    def put(key, x, y, dv, q, lobe, s, side):
        if x < 1e-9:
            key = ('mid', round(y, 6))
        if key in ids:
            return ids[key]
        z = fold * x - 0.52 * x * x + 0.020 * q * q * min(1, s / 0.3) + (0.050 * ph[lobe] - 0.03) * s * s * (1 if side > 0 else 0.9)
        x_, y_, z_ = x * L * side, y * L, z * L
        a = droop * y
        k = droop / L
        along = (f * (math.sin(a) / k) - n * ((1 - math.cos(a)) / k))
        nn = n * math.cos(a) + f * math.sin(a)
        V.append(Vector(J) + along + s_ * x_ + nn * z_)
        G.append((x * L, dv * L / max(0.25, 1 - 0.75 * s), young))
        W.append((x_, y_))
        ids[key] = len(V) - 1
        return ids[key]

    for side in (1, -1):
        K = len(LOBES)
        for i in range(K + 1):
            col = []
            for j, s in enumerate(SPLIT_S):
                c = centre(i, s)
                if s == 1.0:
                    c = c + (c - centre(i, 0.9)) * 0.75
                row = []
                for d in ((-1, 0, 1) if i < K else (-1, 0)):
                    if d == 0:
                        row.append(put((side, 'c', i, j), c[0], c[1], 0.0, 0.0, i, s, side))
                        continue
                    lo = min(i, i + d)
                    if lo < 0:
                        e = centre(0, s) + (centre(-1, s) - centre(0, s)) * 0.60 * (1 - 0.55 * smooth01((s - 0.6) / 0.4))
                        key = (side, 'low', j)
                    else:
                        g = gap(lo, j, side)
                        A, B = centre(lo, s), centre(lo + 1, s)
                        mid = (A + B) / 2
                        e = mid + (B - A) / 2 * g * (1 if d < 0 else -1)
                        key = (side, 'e', lo, j) if g == 0 else (side, 'e', lo, j, d)
                    w = float(np.linalg.norm(e - centre(i, s)))
                    row.append(put(key, float(e[0]), float(e[1]), w, 1.0, i, s, side))
                col.append(row)
            for j in range(len(SPLIT_S) - 1):
                for d in range(len(col[0]) - 1):
                    q = [col[j][d], col[j + 1][d], col[j + 1][d + 1], col[j][d + 1]]
                    q = [v for t, v in enumerate(q) if v not in q[:t]]
                    if len(q) > 2:
                        F.append(tuple(q if side > 0 else q[::-1]))
    return V, F, G, W


def monstera(M, room, again):
    rnd = random.Random(5 + again)
    X, Y = SPOT.x, SPOT.y
    r_in, z = basket(M)
    on = soil(r_in + 0.001, z, M['pp_soil'], rnd)
    base = [bvh_of(pot_only())]
    PX, TOP = X + 0.035, 1.36
    # The pole, wrapped in coir and tied with twine.
    ph = [rnd.uniform(0, 6.28) for _ in range(4)]
    rings = []
    for i in range(19):
        zz = z - 0.03 + (TOP - z + 0.03) * i / 18
        rings.append([Vector((PX + r * math.cos(a), Y + r * math.sin(a), zz)) for a in (2 * math.pi * k / 14 for k in range(14)) for r in (0.0245 + 0.0022 * math.sin(3 * a + ph[0] + zz * 19) + 0.0016 * math.sin(5 * a + zz * 47 + ph[1]),)])
    pole = loft('glass_plant_pole', rings, M['pp_coir'], cap0=True, cap1=True, chart=True)
    for i in range(6):
        zz = 0.50 + 0.155 * i
        lathe(f'glass_plant_twine{i}', [(0.0235, -0.0035), (0.0288, -0.0030), (0.0300, 0.0), (0.0288, 0.0030), (0.0235, 0.0035)], (PX, Y, zz), M['pp_twine'], seg=14)
    # The stem in front of it, and three roots of the air reaching down to the earth.
    sway = lambda t: Vector((X - 0.012 + 0.004 * math.sin(5 * t + 1), Y + 0.013 * math.sin(4.2 * t + 0.5), 0))
    zs = lambda t: z - 0.015 + (1.30 - z) * t
    stem_at = lambda zz: (lambda t: sway(t) + UP * zz)(min(1.0, max(0.0, (zz - z + 0.015) / (1.30 - z))))
    pts = [sway(i / 24) + UP * zs(i / 24) for i in range(25)]
    stem = tube_path('glass_plant_stem', pts, [0.0150 - 0.0058 * i / 24 + (0.0016 if i % 3 == 1 else 0) for i in range(25)], M['pp_split_stem'], seg=9, chart=True)
    room = room + base + [bvh_of([pole])]
    hard = [bvh_of([stem])]
    #        where on the stem, azimuth, out, how high it joins its leaf, size, how far the leaf looks down, young
    plan = [(0.52, 226, 0.27, 0.79, 0.36, 0.50, 0.0), (0.56, 128, 0.29, 0.84, 0.38, 0.50, 0.05), (0.66, 262, 0.28, 0.98, 0.40, 0.50, 0.0), (0.76, 172, 0.22, 1.08, 0.41, 0.62, 0.08), (0.84, 74, 0.24, 1.16, 0.33, 0.20, 0.1),
            (0.92, 226, 0.24, 1.34, 0.41, 0.55, 0.10), (1.00, 132, 0.24, 1.45, 0.40, 0.50, 0.15), (1.07, 288, 0.23, 1.52, 0.33, 0.20, 0.2), (1.15, 192, 0.16, 1.63, 0.37, 0.60, 0.30), (1.20, 74, 0.12, 1.79, 0.28, 0.30, 0.6)]
    for k, (h, az, out, zj, L, dip, young) in enumerate(plan):
        def make(t):
            w = min(1.0, t / 40)
            a = az + rnd.uniform(-24, 24) * w
            J = Vector((X, Y, zj + rnd.uniform(-0.09, 0.09) * w)) + way(a) * (out + rnd.uniform(-0.05, 0.05) * w)
            p = stem_at(h)
            turn = max(95, min(265, a))
            f = way(a) * math.cos(dip) - UP * math.sin(dip) + way(a + 90) * rnd.uniform(-0.12, 0.12)
            up = way(a) * 0.80 + UP * 0.75
            n = (f.cross(up)).cross(f).normalized()
            pet = path(p, p + way(turn) * 0.05 + UP * (zj - h) * 0.35, J - n * 0.085 - f.normalized() * 0.045, J - n * 0.0004, 9)
            st = tube_path(f'glass_plant_stalk{k}', pet, [0.0064 - 0.0024 * i / 9 + (0.0016 if i >= 8 else 0) for i in range(10)], M['pp_split_stalk'], seg=6, cap1=False, chart=True)
            lf = grow(f'glass_plant_leaf{k}', split_leaf(J, f, up, L * (1 - 0.12 * w * rnd.random()), rnd, young=young, droop=rnd.uniform(0.6, 0.95), fold=rnd.uniform(0.10, 0.26), first=0.64 if young > 0.4 else 0.46, holes=young < 0.4), (M['pp_split'], M['pp_split_under']), t=0.0018)
            if not clear_of(lf, hard):
                drop(st)
                lf.data.vertices[0].co.x = 99
                return [lf]
            return [st, lf]
        grown_in(160, make, room, f'leaf {k}')
    p = stem_at(1.29)
    grown_in(40, lambda t: [tube_path('glass_plant_newleaf', path(p, p + UP * 0.08, p + UP * 0.15 + way(280 + 37 * t) * 0.02, p + UP * (0.26 - 0.002 * t) + way(280 + 37 * t) * (0.035 + 0.002 * t), 14), [0.0085 * math.sin(math.pi * min(1, 0.30 + 0.72 * i / 14)) + 0.0008 for i in range(15)], M['pp_split_stalk'], seg=8, chart=True)], room, 'the new leaf')
    feet = [((X - 0.012, Y), 0.020), ((PX, Y), 0.034)]
    for k, (h, az, r) in enumerate(((0.60, 236, 0.085), (0.68, 148, 0.075), (0.52, 178, 0.100))):
        p, at = stem_at(h), []

        def make(t):
            d = way(az + (7 * t if t % 2 else -7 * t))
            q = Vector((X, Y, 0)) + d * r
            q.z = on(q.x, q.y) - 0.006
            at[:] = [tuple(q)]
            return [tube_path(f'glass_plant_airroot{k}', path(p + d * 0.004, p + d * 0.05 - UP * 0.01, q + UP * 0.10 + d * 0.006, q, 9), [0.0030] * 10, M['pp_split_stem'], seg=5, chart=True)]
        try:
            grown_in(14, make, room, 'a root')
            feet.append((at[0], 0.006))
        except RuntimeError:
            print('  the monstera: an air root left out')
    moss(r_in - 0.004, on, M['pp_moss'], rnd, 26, (0.016, 0.034), feet)


def build(M, keep_off):
    """keep_off: what no leaf may touch (the wall, its screen, the album covers' frames)."""
    with zone('monstera', px=2048, samples=4, gap=3, finish={'kinds': FINISH, 'moves': {}, 'least': 0.012}):
        mats(M)
        room = [bvh_of([o]) for o in keep_off]
        for again in range(12):
            # Now and then the last leaf finds no room; then it is grown again another way.
            try:
                monstera(M, room, again)
                break
            except RuntimeError as e:
                print(' ', e, flush=True)
                for o in [o for o in bpy.data.objects if o.name.startswith('glass_plant_')]:
                    drop(o)
        else:
            raise RuntimeError('the monstera does not fit')
        # The basket, and over it the leaves, which reach farther out than it does.
        collider('glass_plant', (SPOT.x - 0.264, SPOT.y - 0.264, -1), (SPOT.x + 0.264, SPOT.y + 0.264, 0.47))
        lo, hi = ([f(v.co[i] for o in bpy.data.objects if o.name.startswith('glass_plant_leaf') for v in o.data.vertices) for i in range(3)] for f in (min, max))
        print('  the monstera: its leaves from', [round(v, 2) for v in lo], 'to', [round(v, 2) for v in hi], flush=True)
        collider('glass_plant', (lo[0] + 0.08, lo[1] + 0.08, 0.5), (SPOT.x + 0.264, hi[1] - 0.08, hi[2]))
