"""Shapes and surfaces the set and its stand share: cut plates, a star and cross lattice, pointed arches, seats."""
import math, os
import bpy, bmesh
from mathutils import Vector, Matrix
from feasts.kit import TAU, lathe, material, part

PICTURES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build', 'nard').replace(os.sep, '/')
WOODS = {'dark': ((0.120, 0.055, 0.027), (0.070, 0.030, 0.015), (0.030, 0.013, 0.007)),
         'teak': ((0.330, 0.175, 0.080), (0.205, 0.098, 0.042), (0.095, 0.042, 0.018))}


def grain(g, x, y, z, tone):
    a, b, pore = WOODS[tone]
    m = lambda v, k: g.math('MULTIPLY', v, k)
    slow = g.noise(1, 5, 0.55, at=g.vec(m(x, 2.4), m(y, 30.0), m(z, 30.0)), distort=0.7)
    fine = g.noise(1, 2, 0.5, at=g.vec(m(x, 14.0), m(y, 420.0), m(z, 420.0)))
    base = g.mix(g.step(slow, 0.30, 0.68), a, b)
    return g.mix(m(g.step(fine, 0.56, 0.74), 0.55), base, pore)


def wood(axis='x', tone='dark'):
    order = {'x': (0, 1, 2), 'y': (1, 0, 2), 'z': (2, 0, 1)}[axis]
    return material(f'nard_{tone}_{axis}', lambda g: grain(g, *[(g.x, g.y, g.z)[i] for i in order], tone))


def picture(name, file, extend='REPEAT'):
    return material(f'nard_{name}', lambda g: g.picture(file, g.uvs(), extend))


def brass():
    return material('nard_brass', lambda g: g.mix(g.step(g.noise(38, 4), 0.35, 0.75), (0.640, 0.420, 0.165), (0.520, 0.320, 0.115)))


def bronze():
    # Brown bronze, rubbed bright where hands and cloths go, green in the hollows.
    def c(g):
        base = g.mix(g.step(g.noise(30, 4), 0.35, 0.7), (0.300, 0.175, 0.078), (0.205, 0.112, 0.050))
        return g.mix(g.math('MULTIPLY', g.step(g.noise(58, 5, 0.6), 0.60, 0.74), 0.30), base, (0.085, 0.150, 0.120))
    return material('nard_bronze', c)


def cast():
    # Old statue bronze, the colour of the chess plaque's face.
    def c(g):
        base = g.mix(g.step(g.noise(24, 5, 0.6), 0.32, 0.72), (0.250, 0.135, 0.040), (0.150, 0.078, 0.022))
        return g.mix(g.math('MULTIPLY', g.step(g.noise(46, 4), 0.62, 0.76), 0.30), base, (0.075, 0.085, 0.045))
    return material('nard_cast', c)


def area(p):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2


def ccw(p):
    return p if area(p) > 0 else p[::-1]


def inset(poly, d):
    """The outline moved in by d, its corners mitred."""
    p, out = [Vector(q) for q in ccw(poly)], []
    n = len(p)
    for i in range(n):
        a, b = (p[i] - p[i - 1]).normalized(), (p[(i + 1) % n] - p[i]).normalized()
        na, nb = Vector((-a.y, a.x)), Vector((-b.y, b.x))
        k = 1 + na.dot(nb)
        out.append(tuple(p[i] + (na + nb) * (d / max(k, 0.25))))
    return out


def clip(poly, by):
    """An outline cut to the inside of a convex one."""
    by = ccw(by)
    for a, c in zip(by, by[1:] + by[:1]):
        was, poly = poly, []
        side = [(c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) for p in was]
        for i, p in enumerate(was):
            q, sp, sq = was[(i + 1) % len(was)], side[i], side[(i + 1) % len(was)]
            if sp >= -1e-9:
                poly.append(p)
            if (sp > 1e-9 and sq < -1e-9) or (sp < -1e-9 and sq > 1e-9):
                u = sp / (sp - sq)
                poly.append((p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u))
        if not poly:
            return []
    out = []
    for p in poly:
        if not out or math.dist(p, out[-1]) > 1e-5:
            out.append(p)
    if len(out) > 1 and math.dist(out[0], out[-1]) < 1e-5:
        out.pop()
    return out if len(out) > 2 else []


def rect(w, h, y=0.0):
    return [(-w / 2, y), (w / 2, y), (w / 2, y + h), (-w / 2, y + h)]


def arch(w, spring, rise, y=0.0, n=9):
    """An opening w wide whose sides stand to `spring` and meet in a point `rise` above, the way Persian arches do."""
    p = [Vector((w / 2, spring)), Vector((w / 2, spring + rise * 0.56)), Vector((w * 0.235, spring + rise * 0.80)), Vector((0, spring + rise))]
    right = []
    for i in range(n + 1):
        t = i / n
        right.append(tuple(p[0] * (1 - t) ** 3 + p[1] * 3 * t * (1 - t) ** 2 + p[2] * 3 * t * t * (1 - t) + p[3] * t ** 3))
    left = [(-x, z) for x, z in reversed(right[:-1])]
    return [(-w / 2, y), (w / 2, y)] + right + left


def stars(p, box, at=(0, 0)):
    """The star-and-cross pattern with its stars p apart, one of them at `at`, over box (x0, y0, x1, y1): [(kind, outline)]."""
    R, r = p / 2, p / 2 * 0.7654
    star = [((R if i % 2 == 0 else r) * math.cos(i * math.pi / 8), (R if i % 2 == 0 else r) * math.sin(i * math.pi / 8)) for i in range(16)]
    q = star[:5]
    cross = []
    for k in range(4):
        # Round the gap between four stars, a quarter of each.
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][k]
        turned = [(x * c - y * s, x * s + y * c) for x, y in q]
        centre = [(-R, -R), (R, -R), (R, R), (-R, R)][k]
        cross += [(x + centre[0], y + centre[1]) for x, y in turned][::-1][:-1]
    out = []
    i0, i1 = math.floor((box[0] - at[0]) / p) - 1, math.ceil((box[2] - at[0]) / p) + 1
    j0, j1 = math.floor((box[1] - at[1]) / p) - 1, math.ceil((box[3] - at[1]) / p) + 1
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            cx, cy = at[0] + i * p, at[1] + j * p
            out.append(('star', [(cx + x, cy + y) for x, y in star]))
            out.append(('cross', [(cx + R + x, cy + R + y) for x, y in ccw(cross)]))
    return out


def lattice(p, inside, strap, at=(0, 0), least=0.02):
    """Openings of the pattern within a convex outline, a strap's width apart: [(kind, opening, whole cell)]."""
    xs, ys = [q[0] for q in inside], [q[1] for q in inside]
    out = []
    for kind, cell in stars(p, (min(xs), min(ys), max(xs), max(ys)), at):
        c = clip(ccw(cell), inside)
        if not c or area(c) < p * p * 0.03:
            continue
        hole = inset(c, strap / 2)
        if area(hole) > p * p * least and all(math.dist(a, b) < p * 1.2 for a, b in zip(hole, c)):
            out.append((kind, hole, c))
    return out


def plate(outline, holes=(), thick=0.01, bevel=0.0012):
    """A flat piece with openings, its edges eased, lying about z = 0."""
    cu = bpy.data.curves.new('plate', 'CURVE')
    cu.dimensions, cu.fill_mode, cu.bevel_resolution = '2D', 'BOTH', 1
    cu.extrude, cu.bevel_depth, cu.offset = thick / 2 - bevel, bevel, -bevel
    for poly in (outline, *holes):
        s = cu.splines.new('POLY')
        s.points.add(len(poly) - 1)
        for pt, (x, y) in zip(s.points, poly):
            pt.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    o = bpy.data.objects.new('plate', cu)
    bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    bm.verts.index_update()
    out = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    bpy.data.objects.remove(o)
    bpy.data.meshes.remove(me)
    bpy.data.curves.remove(cu)
    return out


def moved(vf, f):
    return [tuple(f(Vector(v))) for v in vf[0]], vf[1]


def upright_at(at, lean=0.0):
    """Stands a plate up: its x along y, its y up (leaning back by `lean`), its face toward +x."""
    return Matrix.Translation(Vector(at)) @ Matrix.Rotation(-lean, 4, 'Y') @ Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def upright(vf, at, lean=0.0):
    m = upright_at(at, lean)
    return moved(vf, lambda v: m @ v)


def pad(half_x, half_y, thick, power=5.0, n=24, dome=0.35, belly=0.25):
    """A stuffed seat about z = 0 (its seam): (verts, faces, the seam's line)."""
    v, f = [], []
    grid = [math.sin(math.pi / 2 * (2 * i / n - 1)) for i in range(n + 1)]
    for top in (1, -1):
        base = len(v)
        for a in grid:
            for b in grid:
                # A square of points drawn in to a rounded outline.
                k = (abs(a) ** power + abs(b) ** power) ** (1 / power)
                m = max(abs(a), abs(b))
                s = m / k if k > 1e-9 else 1.0
                x, y = a * s, b * s
                e = m
                h = (1 - e ** 3.2) ** 0.5 if e < 1 else 0.0
                h = h * (1 + dome * (1 - e * e)) / (1 + dome)
                v.append((x * half_x, y * half_y, top * h * thick * (1.0 if top > 0 else belly)))
        for i in range(n):
            for j in range(n):
                q = [base + i * (n + 1) + j, base + (i + 1) * (n + 1) + j, base + (i + 1) * (n + 1) + j + 1, base + i * (n + 1) + j + 1]
                f.append(tuple(q if top > 0 else q[::-1]))
    rim = []
    N = 72
    for i in range(N):
        a = TAU * i / N
        c, s = math.cos(a), math.sin(a)
        k = (abs(c) ** power + abs(s) ** power) ** (1 / power)
        rim.append((c / k * half_x, s / k * half_y, 0))
    return v, f, rim


def loop(pts, r, seg=6):
    """A closed cord along points."""
    pts = [Vector(p) for p in pts]
    v, f, n = [], [], len(pts)
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        s = Vector((0, 0, 1)).cross(t).normalized()
        u = t.cross(s)
        for k in range(seg):
            a = TAU * k / seg
            v.append(tuple(p + (s * math.cos(a) + u * math.sin(a)) * r))
    for i in range(n):
        for k in range(seg):
            j, m = (k + 1) % seg, (i + 1) % n
            f.append((i * seg + k, i * seg + j, m * seg + j, m * seg + k))
    return v, f


def rosette(r, high, petals=12):
    """The twelve-petalled flower of Persepolis, lying on z = 0."""
    seg = petals * 6
    ridge = lambda a: abs(math.cos(a * petals / 2)) ** 0.7
    rows = [(1.0, 0.0), (1.0, 0.35), (0.93, 0.8), (0.66, 1.0), (0.38, 0.55), (0.30, 0.42), (0.27, 0.95), (0.16, 1.25), (0.0, 1.35)]

    def wave(a, q, z):
        k = q / r
        if k > 0.32:
            return q * (0.90 + 0.10 * ridge(a) if k > 0.6 else 1), z * (0.45 + 0.55 * ridge(a))
        return q, z
    return lathe([(k * r, h * high) for k, h in rows], seg, wave)


def glow():
    # The lanterns' cores: only a shape here, their light is the page's.
    return material('nard_glow', '#ffcf94')


def annulus(r0, r1, z, seg, bays):
    v, f, t = [], [], []
    for k in range(seg + 1):
        a = TAU * k / seg
        for r, w in ((r0, 0), (r1, 1)):
            v.append((r * math.cos(a), r * math.sin(a), z))
            t.append((k / seg * bays, w))
    for k in range(seg):
        f.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
    return v, f, t


def bent(vf, width, most, bend):
    """A flat plate a little longer than `width`, cut to it, bent round by `bend` and its two ends grown together."""
    v, f = dense(vf, most, width)
    bm = bmesh.new()
    vs = [bm.verts.new(bend(*q)) for q in v]
    for q in f:
        bm.faces.new([vs[i] for i in q])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=5e-6)
    bm.verts.index_update()
    out = [tuple(q.co) for q in bm.verts], [tuple(q.index for q in g.verts) for g in bm.faces]
    bm.free()
    return out


def dense(vf, most, width=None):
    """A flat plate cut across every `most`, so that it can be bent round."""
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in vf[0]]
    for f in vf[1]:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    x0, x1 = min(v[0] for v in vf[0]), max(v[0] for v in vf[0])
    if width:
        x0, x1 = -width / 2, width / 2
        for x, side in ((x0, -1), (x1, 1)):
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(x, 0, 0), plane_no=(side, 0, 0), clear_outer=True)
    n = math.ceil((x1 - x0) / most)
    for k in range(1, n):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=(x0 + (x1 - x0) * k / n, 0, 0), plane_no=(1, 0, 0))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.verts.index_update()
    out = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return out


def resampled(pts, n):
    pts = [Vector(p) for p in pts]
    d = [0.0]
    for a, b in zip(pts, pts[1:]):
        d.append(d[-1] + (b - a).length)
    out, j = [], 0
    for i in range(n):
        s = d[-1] * i / (n - 1)
        while j < len(d) - 2 and d[j + 1] < s:
            j += 1
        out.append(pts[j].lerp(pts[j + 1], (s - d[j]) / max(1e-9, d[j + 1] - d[j])))
    return out


def tag(o, detail=1.0, role='rest'):
    # How finely a part is drawn in the one picture, and what it belongs to on the page (bake.py ROLES).
    o['detail'], o['role'] = detail, role
    return o
