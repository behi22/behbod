"""Looks to choose from for the reading corner and the front door: `chair=a|b|c`, `table=a|b|c`, `lamp=a|b|c` (`book=open`
for the open book) and `door=a|b` on the build's command line. Without them the house is built as it stands today.

The chairs are made round him: he stays where he sits (entry.py: the seat's place, its height 0.42, the way he faces, his
pose in lib/sitposes.py), and BACK is the line of his back there. A piece is written round its own middle, x to the east,
y to the north, which is behind him. What he walks into (the colliders) stays today's, so every piece keeps inside it."""
import math
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt
from lib import furnish, shapes, soft
from lib.core import zone, at, box, cyl, lamp, link, node_mat, principled, sphere, P
from lib.furnish import cord, pipe_seam, rod
from zones.library import arch
from zones.library_props import ASSETS, Pile, grain, tube
from zones.layout import DOOR_CASING, DOOR_RECESS


def _look(key, of):
    v = next((a[len(key) + 1:].lower() for a in sys.argv if a.startswith(key + '=')), None)
    if v not in (None, *of):
        raise SystemExit(f'{key}={v}: there is {", ".join(of)}')
    return v


CHAIR, TABLE, LAMP, DOOR, BOOK = _look('chair', 'abc'), _look('table', 'abc'), _look('lamp', 'abc'), _look('door', 'ab'), _look('book', ('open', 'closed'))
# His back as he sits: how far behind the chair's middle, by height.
BACK = ((0.40, 0.150), (0.45, 0.162), (0.50, 0.182), (0.55, 0.200), (0.60, 0.215), (0.65, 0.231), (0.70, 0.244), (0.75, 0.251), (0.80, 0.256), (0.85, 0.260), (0.90, 0.267), (0.95, 0.270))
PIPE = 0.0045


def back_y(z):
    return float(np.interp(z, *zip(*BACK)))


# ---------- materials ----------
def stuff(c1, c2, scale, rough):
    """A colour that wanders a little, for leather and cloth."""
    def build(nt, b):
        no, mix = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeMix')
        no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = scale, 5
        mix.data_type = 'RGBA'
        mix.inputs['A'].default_value, mix.inputs['B'].default_value = (*c1, 1), (*c2, 1)
        nt.links.new(no.outputs['Fac'], mix.inputs['Factor'])
        nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
    return build


def linen(nt, b):
    # Cloth the light comes through.
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (0.78, 0.68, 0.5, 1), 0.9
    t, mix = nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeMixShader')
    t.inputs['Color'].default_value, mix.inputs[0].default_value = (0.85, 0.66, 0.42, 1), 0.55
    nt.links.new(b.outputs['BSDF'], mix.inputs[1]); nt.links.new(t.outputs['BSDF'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], nt.nodes['Material Output'].inputs['Surface'])


def laid(img, o, ex, ey, drop=None):
    """A picture laid from the point `o` along `ex` and `ey` (one picture long each), by where a thing stands, not by a UV map:
    the bake throws those away. `drop`: the height from which it runs on down the sides of a cushion."""
    def build(nt, b):
        n, l = nt.nodes, nt.links
        tc, sub, t, uv = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeVectorMath'), n.new('ShaderNodeTexImage'), n.new('ShaderNodeCombineXYZ')
        sub.operation, sub.inputs[1].default_value, t.image = 'SUBTRACT', o, img
        l.new(tc.outputs['Object'], sub.inputs[0])
        down = None
        if drop is not None:
            down, sep = n.new('ShaderNodeMath'), n.new('ShaderNodeSeparateXYZ')
            l.new(tc.outputs['Object'], sep.inputs[0])
            down.operation, down.inputs[0].default_value, down.use_clamp = 'SUBTRACT', drop, True
            l.new(sep.outputs['Z'], down.inputs[1])
        for i, e in enumerate((ex, ey)):
            dot = n.new('ShaderNodeVectorMath')
            dot.operation, dot.inputs[1].default_value = 'DOT_PRODUCT', Vector(e) / Vector(e).length_squared
            l.new(sub.outputs[0], dot.inputs[0])
            last = dot.outputs['Value']
            if down:
                side, out, k = n.new('ShaderNodeMath'), n.new('ShaderNodeMath'), n.new('ShaderNodeMath')
                side.operation, side.inputs[1].default_value = 'SUBTRACT', 0.5
                l.new(last, side.inputs[0])
                k.operation, k.inputs[1].default_value = 'SIGN', 0
                l.new(side.outputs[0], k.inputs[0])
                out.operation, out.inputs[1].default_value = 'MULTIPLY', 1 / Vector(e).length
                l.new(down.outputs[0], out.inputs[0])
                go = n.new('ShaderNodeMath'); go.operation = 'MULTIPLY_ADD'
                l.new(k.outputs[0], go.inputs[0]); l.new(out.outputs[0], go.inputs[1]); l.new(last, go.inputs[2])
                last = go.outputs[0]
            l.new(last, uv.inputs[i])
        l.new(uv.outputs[0], t.inputs['Vector'])
        l.new(t.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.9
    return build


def materials(M):
    dark, light = (0.082, 0.036, 0.019), (0.150, 0.068, 0.034)
    for k in 'xyz':
        M['rd_wood_' + k] = node_mat('rd_wood_' + k, grain(light, dark, k, 0.35))
    M['rd_brass'] = principled('rd_brass', (0.62, 0.42, 0.16), 0.28, 0.6)
    M['rd_gilt'] = principled('rd_gilt', (0.66, 0.45, 0.15), 0.35, 0.3)
    M['rd_hide'] = node_mat('rd_hide', stuff((0.175, 0.050, 0.026), (0.110, 0.028, 0.017), 9, 0.4))
    M['rd_hide_deep'] = principled('rd_hide_deep', (0.075, 0.020, 0.013), 0.5)
    M['rd_wool'] = node_mat('rd_wool', stuff((0.020, 0.068, 0.152), (0.014, 0.049, 0.114), 60, 0.95))
    M['rd_wool_pipe'] = principled('rd_wool_pipe', (0.011, 0.037, 0.085), 0.9)
    M['rd_red'] = principled('rd_red', (0.22, 0.026, 0.022), 0.8)
    M['rd_blue'] = principled('rd_blue', (0.016, 0.068, 0.155), 0.6)
    M['rd_bone'] = principled('rd_bone', (0.60, 0.52, 0.38), 0.5)
    M['rd_page'] = principled('rd_page', (0.62, 0.53, 0.38), 0.9)
    M['rd_edge'] = node_mat('rd_edge', furnish.bands((0.60, 0.42, 0.17), (0.42, 0.28, 0.10), 110))
    M['rd_ink'] = principled('rd_ink', (0.060, 0.034, 0.018), 0.95)
    M['rd_binding'] = node_mat('rd_binding', stuff((0.150, 0.020, 0.016), (0.085, 0.012, 0.011), 26, 0.42))
    M['rd_stone'] = node_mat('rd_stone', stuff((0.58, 0.54, 0.47), (0.47, 0.43, 0.36), 9, 0.5))
    M['rd_enamel'] = principled('rd_enamel', (0.010, 0.062, 0.070), 0.22)
    M['rd_white'] = principled('rd_white', (0.80, 0.78, 0.72), 0.6)
    M['rd_linen'] = node_mat('rd_linen', linen)


def picture(name, px):
    """A picture from an array of linear colours, its first row at the foot."""
    h, w = px.shape[:2]
    img = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    img.pixels.foreach_set(np.concatenate([px, np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    return img


def kilim(name, seed, n=92, up=9):
    """A flat weave in steps of a few threads: a border of teeth, a red field, a hooked medallion in rings of colour."""
    red, deep, blue, ivory, ochre, teal, dark = ((0.26, 0.030, 0.022), (0.150, 0.016, 0.016), (0.018, 0.055, 0.130), (0.56, 0.47, 0.33), (0.40, 0.200, 0.045), (0.022, 0.150, 0.150), (0.035, 0.018, 0.012))
    y, x = np.mgrid[0:n, 0:n]
    u, v = np.abs(x - n / 2 + 0.5), np.abs(y - n / 2 + 0.5)
    edge = np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y)).astype(int)
    along = np.where(np.minimum(x, n - 1 - x) < np.minimum(y, n - 1 - y), y, x)
    c = np.empty((n, n, 3)); c[:] = red
    put = lambda where, col: c.__setitem__(where, col)
    d = (u // 3 + v // 3).astype(int)
    for lo, hi, col in ((9, 10, dark), (8, 9, ivory), (7, 8, blue), (5, 7, blue), (4, 5, ochre), (3, 4, deep), (2, 3, ivory), (1, 2, teal), (0, 1, ochre)):
        put((d >= lo) & (d < hi), col)
    # The hooks stand out from the medallion's four sides, small stars sit in the corners.
    hook = ((np.abs(u - v) <= 1) & (d >= 10) & (d <= 13)) | ((d == 13) & (np.abs(u - v) <= 5) & (np.abs(u - v) > 1))
    put(hook, ivory)
    q = np.abs(u - 25) + np.abs(v - 25)
    put(q <= 5.5, blue); put(q <= 3.5, ochre); put(q <= 1.5, ivory)
    tip = np.maximum(u, v)
    put((np.minimum(u, v) <= 1.5) & (tip > 30) & (tip < 34), teal)
    put(edge < 12, blue); put(edge == 11, ivory); put(edge == 10, dark)
    tooth = np.abs((along + 4) % 8 - 3.5)
    put((edge >= 3) & (edge < 10) & (tooth < (edge - 2) * 0.55), ochre)
    put((edge >= 3) & (edge < 10) & (tooth < (edge - 5) * 0.55), red)
    put(edge == 2, ivory); put(edge < 2, deep)
    rnd = np.random.default_rng(seed)
    c = c * (1 + rnd.uniform(-0.09, 0.09, (n, 1, 1)))
    px = c.repeat(up, 0).repeat(up, 1)
    rib = 1 - 0.16 * (np.arange(n * up) % 3 == 0)[:, None, None]
    return picture(name, np.clip(px * rib * (1 + rnd.uniform(-0.12, 0.12, (n * up, n * up, 1))), 0, 1))


# ---------- shapes ----------
def crisp(o, deg=32):
    """Smooth, but for the edges that turn more than `deg`."""
    soft.smooth(o)
    o.data.set_sharp_from_angle(angle=math.radians(deg))
    return o


def turned(name, profile, centre, mat, seg=24, kind='baked', flat=False):
    """A turned piece (lib/furnish.py) that keeps the corners of its profile."""
    o = furnish.turned(name, profile, centre, mat, seg, kind, flat)
    return o if flat else crisp(o, 40)


def inset(poly, d):
    """A closed outline moved inward by d."""
    n = len(poly)
    if sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)) < 0:
        d = -d
    out = []
    for i in range(n):
        a, b, c = (Vector(poly[k][:2]) for k in ((i - 1) % n, i, (i + 1) % n))
        p, q = (b - a).normalized(), (c - b).normalized()
        m = Vector((-(p.y + q.y), p.x + q.x))
        m = m.normalized() if m.length > 1e-6 else Vector((-p.y, p.x))
        k = max(0.35, m.dot(Vector((-p.y, p.x))))
        out.append(tuple(b + m * d / k))
    return out


def inside(p, poly):
    x, y, hit = p[0], p[1], False
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        if (y0 > y) != (y1 > y) and x < x0 + (y - y0) / (y1 - y0) * (x1 - x0):
            hit = not hit
    return hit


def fretted(name, outline, holes, place, t0, t1, mat, back=True, seen=None):
    """A board with holes: `outline` and `holes` in its own plane, `place(u, v, t)` puts a point of it in the room, t from t0 to
    t1 (its face). `seen`: the part of it that is cut through, whole up to there. `back=False` leaves out the side nobody sees."""
    pts, edges = [], []
    for poly in (outline, *holes, *([seen] if seen else [])):
        k = len(pts)
        pts += [Vector(p) for p in poly]
        edges += [(k + i, k + (i + 1) % len(poly)) for i in range(len(poly))]
    vs, _, tris = delaunay_2d_cdt(pts, edges, [], 0, 1e-6)[:3]
    keep = []
    for t in tris:
        c = sum((vs[i] for i in t), Vector((0, 0))) / 3
        if inside(c, outline) and not ((not seen or inside(c, seen)) and any(inside(c, h) for h in holes)):
            keep.append(t if (vs[t[1]] - vs[t[0]]).cross(vs[t[2]] - vs[t[0]]) > 0 else t[::-1])
    bm, made = bmesh.new(), {}
    def vert(i, t):
        if (i, t) not in made:
            made[i, t] = bm.verts.new(P(place(vs[i].x, vs[i].y, t)))
        return made[i, t]
    rim = {(a, b) for t in keep for a, b in zip(t, (*t[1:], t[0]))}
    for t in keep:
        bm.faces.new([vert(i, t1) for i in t])
        if back:
            bm.faces.new([vert(i, t0) for i in t[::-1]])
    for a, b in rim:
        if (b, a) not in rim:
            bm.faces.new((vert(b, t1), vert(a, t1), vert(a, t0), vert(b, t0)))
    # An open board keeps its face outward: which way that is depends on how `place` turns it.
    c = sum((vs[i] for i in keep[0]), Vector((0, 0))) / 3
    out = Vector(place(c.x, c.y, t1)) - Vector(place(c.x, c.y, t0))
    bm.normal_update()
    bm.faces.ensure_lookup_table()
    if bm.faces[0].normal.dot(out) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def stars(c, w, lo, hi):
    """The holes of a lattice of eight-pointed stars and the crosses between them, `c` from star to star and `w` what is left
    between two holes, over the field from lo to hi, a star in its middle."""
    R, r, out = c / 2, c / 2 * math.cos(math.pi / 4) / math.cos(math.pi / 8), []
    pt = lambda k, x, y: (x + (R if k % 2 == 0 else r) * math.cos(math.pi * k / 8), y + (R if k % 2 == 0 else r) * math.sin(math.pi * k / 8))
    n = [math.ceil((hi[i] - lo[i]) / c / 2) + 1 for i in (0, 1)]
    m = [(hi[i] + lo[i]) / 2 for i in (0, 1)]
    for i in range(-n[0], n[0] + 1):
        for j in range(-n[1], n[1] + 1):
            x, y = m[0] + i * c, m[1] + j * c
            out.append(inset([pt(k, x, y) for k in range(16)], w / 2))
            q = []
            for dx, dy, k0 in ((0, 0, 0), (c, 0, 4), (c, c, 8), (0, c, 12)):
                q += [pt(k, x + dx, y + dy) for k in range(k0 + 4, k0, -1)]
            out.append(inset(q, w / 2))
    return out


def moulding(name, path, section, place, mat, closed=False, deg=32):
    """A strip of one cross-section along a path in a plane, mitred: section points are (across to the left, out of the plane)."""
    n, rings = len(path), []
    for i in range(n):
        b = Vector(path[i])
        a, c = Vector(path[i - 1] if i or closed else path[i]), Vector(path[(i + 1) % n] if i < n - 1 or closed else path[i])
        p, q = (b - a), (c - b)
        p, q = (p if p.length > 1e-9 else q).normalized(), (q if q.length > 1e-9 else p).normalized()
        m = Vector((-(p.y + q.y), p.x + q.x)).normalized()
        k = max(0.4, m.dot(Vector((-p.y, p.x))))
        rings.append([Vector(place(*(b + m * s / k), t)) for s, t in section])
    return crisp(shapes.loft(name, rings, mat, cap0=not closed, cap1=not closed, closed_v=closed, smooth=False), deg)


def eased(w, t0, t1, e):
    """A flat bar's cross-section, w wide, its corners taken off by e."""
    h = w / 2
    return [(-h + e, t0), (h - e, t0), (h, t0 + e), (h, t1 - e), (h - e, t1), (-h + e, t1), (-h, t1 - e), (-h, t0 + e)]


def stuffed(name, sx, sy, h, place, mat, top=None, rc=0.03, re=0.026, belly=0.005, step=0.075, nc=3):
    """A box cushion sx by sy, h thick; `place(x, y, z)` puts a point of it in the room, z from its underside; `top(x, y)`
    raises or sinks its upper side. Gives back the cushion and the lines of its two seams."""
    a, b = sx / 2, sy / 2
    nx, ny = (max(1, round(2 * (s - rc) / step)) for s in (a, b))
    ring = lambda d: furnish._rr(a - d, b - d, max(rc - d, 0.004), nx, ny, nc)
    top = top or (lambda x, y: 0.0)
    rows, seam = [], {}
    for k in range(3):
        t = math.pi / 4 * k
        rows.append((ring(re - re * math.sin(t)), re - re * math.cos(t), 0.0))
    seam['foot'] = 1
    rows.append((ring(-belly), h / 2, 0.0))
    for k in range(3):
        t = math.pi / 4 * k
        rows.append((ring(re - re * math.cos(t)), h - re + re * math.sin(t), 0.35 * k + 0.1 * (k == 2)))
    seam['top'] = len(rows) - 2
    last = rows[-1][0]
    for f in (0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9):
        rows.append(([(x * (1 - f), y * (1 - f)) for x, y in last], h, min(1.0, 0.8 + 2 * f)))
    bm = bmesh.new()
    pts = [[P(place(x, y, z + k * top(x, y))) for x, y in r] for r, z, k in rows]
    vs = [[bm.verts.new(p) for p in r] for r in pts]
    n = len(vs[0])
    for A, B in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]))
    bm.faces.new(vs[0][::-1])
    mid = bm.verts.new(P(place(0, 0, h + top(0, 0))))
    for i in range(n):
        bm.faces.new((vs[-1][i], vs[-1][(i + 1) % n], mid))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return soft.smooth(link(name, bm, mat)), {k: [Vector(p) for p in pts[i]] for k, i in seam.items()}


def nails(name, spots, M, r=0.0052):
    """Domed brass nail heads: (where, which way out)."""
    bm = bmesh.new()
    for p, out in spots:
        out = Vector(out).normalized()
        a = out.orthogonal().normalized(); b, p = out.cross(a), P(p)
        rings = [[bm.verts.new(p + (a * math.cos(math.pi * k / 3) + b * math.sin(math.pi * k / 3)) * r * f + out * r * h) for k in range(6)] for f, h in ((1.0, -0.15), (0.72, 0.42))]
        tip = bm.verts.new(p + out * r * 0.62)
        for k in range(6):
            j = (k + 1) % 6
            bm.faces.new((rings[0][k], rings[0][j], rings[1][j], rings[1][k])); bm.faces.new((rings[1][k], rings[1][j], tip))
    return soft.smooth(link(name, bm, M['rd_brass']))


def spaced(pts, gap):
    """Points along a line, evenly, about `gap` apart, its two ends left free."""
    V = [Vector(p) for p in pts]
    run = [0.0]
    for a, b in zip(V, V[1:]):
        run.append(run[-1] + (b - a).length)
    n, out = max(1, round(run[-1] / gap)), []
    for k in range(n):
        s = (k + 0.5) * run[-1] / n
        i = next(i for i in range(len(V) - 1) if run[i + 1] >= s)
        out.append(V[i].lerp(V[i + 1], (s - run[i]) / (run[i + 1] - run[i])))
    return out


class Line:
    """A line in a plane, walked by its length: gives the point there and the way to its left."""
    def __init__(self, pts):
        self.p = [Vector(p) for p in pts]
        self.s = [0.0]
        for a, b in zip(self.p, self.p[1:]):
            self.s.append(self.s[-1] + (b - a).length)
        self.long = self.s[-1]
        T = [(self.p[min(i + 1, len(pts) - 1)] - self.p[max(i - 1, 0)]).normalized() for i in range(len(pts))]
        self.n = [Vector((-t.y, t.x)) for t in T]

    def __call__(self, s):
        s = min(max(s, 0.0), self.long)
        i = max(0, next((i for i, q in enumerate(self.s) if q >= s), len(self.s) - 1) - 1)
        k = (s - self.s[i]) / (self.s[i + 1] - self.s[i])
        return self.p[i].lerp(self.p[i + 1], k), self.n[i].lerp(self.n[i + 1], k).normalized()


# ---------- the chairs ----------
def hollow(x, y):
    """What years of reading leave in a seat: it takes him as he sits."""
    return -0.030 * math.exp(-((x / 0.17) ** 2) - ((y - 0.047) / 0.075) ** 2)


def seat_cushion(name, mat, pipe, wide, front, back, z0, z1, **more):
    m = (front + back) / 2
    _, seams = stuffed(name, wide, back - front, z1 - z0, lambda x, y, z: (x, m + y, z0 + z), mat, lambda x, y: hollow(x, y + m), **more)
    for k, loop in seams.items():
        pipe_seam(f'{name}_pipe_{k}', loop, PIPE, pipe)


def chair_a(M):
    """A. Leather, deeply buttoned: rolled arms and a rolled top, box cushion, rows of brass nails, turned walnut feet."""
    hide, half = M['rd_hide'], 0.33
    # The back's face, from behind the cushion up and over the rolled top.
    yc, zc, rr = back_y(0.9) + 0.02 + 0.052, 0.912, 0.052
    face = [(back_y(z) + 0.02, z) for z in np.linspace(0.40, 0.90, 21)]
    face += [(yc + rr * math.cos(a), zc + rr * math.sin(a)) for a in np.linspace(math.radians(180), math.radians(-32), 19)][1:]
    line = Line(face)
    buttoned('read_chair_buttoning', line, half, 6, 11, hide, M)
    sect = [(y + 0.002 * n[0], z + 0.002 * n[1]) for (y, z), n in ((p, (-q.x, -q.y)) for p, q in (line(line.long * k / 40) for k in range(41)))]
    neck, foot = (yc + 0.022, 0.845), (0.312, 0.106)
    body = sect + [neck, foot, (0.16, 0.106), (0.16, 0.40)]
    rings = []
    for x, d in ((-half - 0.004, 0.007), (-half + 0.003, 0.0), (half - 0.003, 0.0), (half + 0.004, 0.007)):
        rings.append([(x, y, z) for y, z in (inset(body, d) if d else body)])
    crisp(shapes.loft('read_chair_back', rings, hide, cap0=True, cap1=True, smooth=False), 40)
    # The cord where the buttoned face meets the side.
    for s in (-1, 1):
        cord(f'read_chair_back_pipe{s}', [P((s * (half + 0.001), *line(line.long * (0.02 + 0.96 * k / 36))[0])) for k in range(37)], PIPE, hide, seg=6, closed=False)
    # Rolled arms, their fronts faced and nailed.
    cx, cz, r = 0.303, 0.546, 0.066
    for s in (-1, 1):
        sec = [(0.236, 0.108), (0.236, 0.30), (0.236, 0.45), (0.2368, 0.53)] + [(cx + r * math.cos(a), cz + r * math.sin(a)) for a in np.linspace(math.radians(176), math.radians(-44), 17)] + [(0.343, 0.47), (0.341, 0.40), (0.341, 0.108)]
        rows = [(-0.297, 0.009), (-0.294, 0.004), (-0.287, 0.0)] + [(y, 0.0) for y in np.linspace(-0.26, 0.236, 7)]
        crisp(shapes.loft(f'read_chair_arm{s}', [[(s * x, y, z) for x, z in (inset(sec, d) if d else sec)] for y, d in rows], hide, cap0=True, cap1=True, smooth=False), 50)
        lip = inset(sec, 0.0175)
        nails(f'read_chair_arm_nails{s}', [((s * p[0], -0.2972, p[1]), (0, -1, 0)) for p in spaced(lip[1:], 0.0172)] + [((s * 0.3412, p[0], p[1]), (s, 0, 0)) for p in spaced([(-0.275, 0.121), (0.225, 0.121)], 0.0205)], M)
    box('read_chair_rail', (0.476, 0.42, 0.158), (0, -0.041, 0.186), hide, bevel=0.006)
    nails('read_chair_rail_nails', [((p[0], -0.2512, p[1]), (0, -1, 0)) for p in spaced([(-0.228, 0.121), (0.228, 0.121)], 0.0205)], M)
    seat_cushion('read_chair_seat', hide, hide, 0.458, -0.256, 0.172, 0.2652, 0.4185)
    # What one sees coming in: the outside back, nailed all round.
    B = Vector((0, foot[0] - neck[0], foot[1] - neck[1]))
    out = Vector((0, -B.z, B.y)).normalized()
    on = lambda x, k: (x, neck[0] + B.y * k + out.y * 0.0002, neck[1] + B.z * k + out.z * 0.0002)
    frame = [on(-0.313, 0.02), on(-0.313, 0.975), on(0.313, 0.975), on(0.313, 0.02)]
    nails('read_chair_back_nails', [(p, out) for p in spaced(frame, 0.0205)], M)
    for i, (x, y) in enumerate(((-0.289, -0.243), (0.289, -0.243), (-0.286, 0.262), (0.286, 0.262))):
        turned(f'read_chair_leg{i}', [(0, 0.022), (0.0128, 0.022), (0.0165, 0.034), (0.0245, 0.056), (0.0262, 0.066), (0.0205, 0.076), (0.0205, 0.081), (0.0285, 0.087), (0.0295, 0.095), (0.0285, 0.112), (0, 0.112)], (x, y, 0), M['rd_wood_z'], seg=20)
        turned(f'read_chair_cap{i}', [(0, 0.0004), (0.0118, 0.0004), (0.0135, 0.004), (0.0142, 0.0215), (0.0125, 0.0235), (0, 0.0235)], (x, y, 0), M['rd_brass'], seg=18)


def buttoned(name, line, half, cols, rows, mat, M, k=4, puff=0.022):
    """Deep buttoning over a face that runs along `line` (y, z), `half` to each side: its mesh runs along the pleats, so each
    goes clean from button to button; over the roll the pleats run straight on."""
    hu, hv, last = half / cols, line.long / rows, rows - 4
    def high(u, v):
        s, t = (u + v) / 2, (u - v) / 2
        dia = (abs(math.sin(math.pi * s)) * abs(math.sin(math.pi * t))) ** 0.42
        run = abs(math.sin(math.pi * (u - last) / 2)) ** 0.55
        f = min(1.0, max(0.0, (v - last) / 0.6))
        h = dia * (1 - f) + (0.55 + 0.4 * run) * f if v > last else dia
        i0, j0 = math.floor(u), math.floor(v)
        near = min(((u - i) * hu) ** 2 + ((v - j) * hv) ** 2 for i in (i0, i0 + 1) for j in (j0, j0 + 1) if (i + j) % 2 == 0)
        h -= 0.22 * math.exp(-near / 0.00013) * (v <= last + 0.5)
        edge = min(1.0, (cols - abs(u)) / 0.45)
        end = min(1.0, (rows - v) / 0.5)
        return puff * h * math.sqrt(max(0.0, 1 - (1 - edge) ** 2)) * math.sqrt(max(0.0, 1 - (1 - end) ** 2))
    bm = bmesh.new()
    nu, nv = 2 * cols * k, rows * k
    grid = []
    for j in range(nv + 1):
        (y, z), n = line(line.long * j / nv)
        row = []
        for i in range(nu + 1):
            h = high(i / k - cols, j / k)
            row.append(bm.verts.new(P((-half + i * hu / k, y + n[0] * h, z + n[1] * h))))
        grid.append(row)
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            if (i // k - cols + j // k) % 2 == 0:
                bm.faces.new((a, b, c)); bm.faces.new((a, c, d))
            else:
                bm.faces.new((a, b, d)); bm.faces.new((b, c, d))
    soft.smooth(link(name, bm, mat))
    knobs = bmesh.new()
    for j in range(1, last + 1):
        for i in range(-cols + 1, cols):
            if (i + j) % 2:
                continue
            (y, z), n = line(j * hv)
            n = Vector((0, *n)); c = P((i * hu, y, z)) - n * 0.0045
            a, b = Vector((1, 0, 0)), n.cross(Vector((1, 0, 0)))
            rings = [[knobs.verts.new(c + (a * math.cos(math.pi * q / 4) + b * math.sin(math.pi * q / 4)) * 0.0092 * f + n * h) for q in range(8)] for f, h in ((1.0, 0.0), (0.95, 0.0035), (0.6, 0.0062))]
            tip = knobs.verts.new(c + n * 0.0072)
            for A, B in zip(rings, rings[1:]):
                for q in range(8):
                    knobs.faces.new((A[q], A[(q + 1) % 8], B[(q + 1) % 8], B[q]))
            for q in range(8):
                knobs.faces.new((rings[-1][q], rings[-1][(q + 1) % 8], tip))
    bmesh.ops.recalc_face_normals(knobs, faces=knobs.faces[:])
    soft.smooth(link(name + '_buttons', knobs, M['rd_hide_deep']))


def rake(z):
    """The carved chair's back frame, how far behind the middle its front face stands: straight and leaning above the seat, its
    legs sweeping back to the floor."""
    return 0.25 + 0.2333 * (z - 0.45) if z > 0.4 else 0.2383 + 0.075 * ((0.4 - z) / 0.4) ** 1.7


def chair_b(M):
    """B. Carved walnut: the back is the shelves' own arch, filled with a lattice of stars; open arms ending in scrolls, turned
    legs, and two cushions of flat-woven kilim."""
    wood, w, deep = M['rd_wood_z'], 0.283, 0.034
    on = lambda x, z, t: (x, rake(z) + t, z)
    crown = arch(0, w, 0.955)[::2]
    path = [(w, z) for z in (0.0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.41)] + crown + [(-w, z) for z in (0.41, 0.35, 0.28, 0.21, 0.14, 0.07, 0.0)]
    moulding('read_chair_back', path, eased(0.044, 0.0, deep, 0.005), on, wood)
    field = [(w - 0.012, 0.42)] + [(x, z) for x, z in arch(0, w - 0.012, 0.955)[::2]] + [(-w + 0.012, 0.42)]
    seen = [(w - 0.024, 0.476)] + [(x, z) for x, z in arch(0, w - 0.024, 0.955)[::2]] + [(-w + 0.024, 0.476)]
    fretted('read_chair_lattice', field, stars(0.0925, 0.0105, (-w, 0.476), (w, 1.12)), on, 0.0245, 0.0095, wood, seen=seen)
    # A brass line let into the wood, on the side one sees coming in and on the front.
    for k, (t0, t1) in enumerate(((-0.0011, 0.002), (deep - 0.002, deep + 0.0011))):
        moulding(f'read_chair_line{k}', [(w, 0.43)] + crown + [(-w, 0.43)], [(-0.0017, t0), (0.0017, t0), (0.0017, t1), (-0.0017, t1)], on, M['rd_brass'])
    p = Pile('read_chair_frame')
    fx, fy = 0.279, -0.238
    p.slab(M['rd_wood_x'], (-fx + 0.02, fx - 0.02), (-0.252, -0.224), (0.296, 0.350), 0.003)
    p.slab(M['rd_wood_x'], (-w + 0.02, w - 0.02), (0.232, 0.268), (0.300, 0.350), 0.003)
    p.slab(M['rd_wood_x'], (-fx + 0.012, fx - 0.012), (-0.226, 0.24), (0.332, 0.3485))
    # The boards under the rails, cut to a low arch.
    apron = lambda a, b: [(-a, 0.232), (-a, 0.2965), (a, 0.2965), (a, 0.232), (b, 0.232)] + [(x, 0.234 + (z - 0.234) * 0.33) for x, z in arch(0, b, 0.234)[::2]] + [(-b, 0.232)]
    for s in (-1, 1):
        p.slab(M['rd_wood_y'], tuple(sorted((s * (fx - 0.013), s * (fx + 0.013)))), (-0.225, 0.250), (0.297, 0.3505), 0.003)
        p.slab(wood, tuple(sorted((s * (fx - 0.0215), s * (fx + 0.0215)))), (fy - 0.0215, fy + 0.0215), (0.286, 0.360), 0.003)
        side = apron(0.224, 0.196)
        p.solid(M['rd_wood_y'], [(s * fx + t, 0.006 + u, v) for t in (-0.007, 0.007) for u, v in side], prism(len(side)))
        # The turned front leg with its brass foot, and the turned post that carries the arm.
        turned(f'read_chair_leg{s}', [(0, 0.030), (0.0130, 0.030), (0.0150, 0.045), (0.0215, 0.105), (0.0235, 0.150), (0.0205, 0.190), (0.0145, 0.215), (0.0145, 0.222), (0.0215, 0.229), (0.0225, 0.237), (0.0165, 0.246), (0.0165, 0.254), (0.0215, 0.264), (0.0215, 0.287), (0, 0.287)], (s * fx, fy, 0), wood, seg=22)
        turned(f'read_chair_foot{s}', [(0, 0.0004), (0.0125, 0.0004), (0.0145, 0.004), (0.0145, 0.028), (0.0128, 0.0312), (0, 0.0312)], (s * fx, fy, 0), M['rd_brass'], seg=20)
        turned(f'read_chair_post{s}', [(0, 0.3590), (0.0175, 0.3590), (0.0190, 0.368), (0.0125, 0.379), (0.0110, 0.392), (0.0175, 0.430), (0.0190, 0.455), (0.0150, 0.495), (0.0100, 0.530), (0.0100, 0.540), (0.0160, 0.549), (0.0160, 0.588), (0, 0.588)], (s * (fx + 0.004), fy - 0.002, 0), wood, seg=20)
        arm(f'read_chair_arm{s}', s, M['rd_wood_y'])
        nails(f'read_chair_boss{s}', [((s * (fx + 0.0214), fy, 0.323), (s, 0, 0)), ((s * fx, fy - 0.0214, 0.323), (0, -1, 0))], M, 0.0095)
    f = apron(0.262, 0.232)
    p.solid(M['rd_wood_x'], [(u, t, v) for t in (-0.244, -0.230) for u, v in f], prism(len(f)))
    p.put()
    # The cushions, tied down by nothing but their weight.
    x0, y0, _ = P((0, 0, 0))
    M['rd_kilim'] = node_mat('rd_kilim', laid(kilim('rd_kilim', 3), (x0 - 0.262, y0 - 0.272, 0), (0.524, 0, 0), (0, 0.524, 0), 0.411))
    M['rd_kilim_back'] = node_mat('rd_kilim_back', laid(kilim('rd_kilim_back', 8), (x0 - 0.262, 0, 0.418), (0.524, 0, 0), (0, 0, 0.524)))
    seat_cushion('read_chair_seat', M['rd_kilim'], M['rd_red'], 0.488, -0.258, 0.228, 0.3488, 0.4185, re=0.022, belly=0.004)
    thick = 0.092
    stand = lambda x, y, t: (x, (rake(0.684 + y) - 0.0015) * (1 - t / thick) + (back_y(0.684 + y) + 0.001) * t / thick, 0.684 + y)
    _, seams = stuffed('read_chair_pad', 0.462, 0.486, thick, stand, M['rd_kilim_back'], lambda x, y: -0.006 * math.exp(-(x / 0.12) ** 2) + 0.004, rc=0.045, re=0.034, belly=0.004)
    pipe_seam('read_chair_pad_pipe', seams['top'], PIPE, M['rd_red'])


def prism(n):
    """The faces of an outline of n points drawn at two depths."""
    return [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


def arm(name, s, mat):
    """An open arm: swelling where the forearm lies, its end rolled under into a scroll."""
    top = [(0.283, 0.297, 0.594), (0.291, 0.20, 0.590), (0.299, 0.10, 0.588), (0.302, 0.0, 0.588), (0.299, -0.10, 0.590), (0.293, -0.18, 0.593), (0.287, -0.245, 0.5955)]
    wide = [0.017, 0.020, 0.025, 0.027, 0.026, 0.025, 0.026]
    pts = [soft.catmull([(*p, w) for p, w in zip(top, wide)], k / 3) for k in range(19)]
    c, r = (-0.268, 0.5735), 0.0215
    for a in np.linspace(math.radians(78), math.radians(300), 14):
        q = r * (1 - 0.22 * (a - math.radians(78)) / math.radians(222))
        pts.append((0.286, c[0] + q * math.cos(a), c[1] + q * math.sin(a), 0.0265))
    P3 = [Vector((s * p[0], p[1], p[2])) for p in pts]
    rings = []
    for i, p in enumerate(P3):
        t = (P3[min(i + 1, len(P3) - 1)] - P3[max(i - 1, 0)]).normalized()
        side = Vector((s, 0, 0)); side = (side - t * side.dot(t)).normalized()
        up, w = t.cross(side), pts[i][3]
        h = 0.0125 if i < 19 else 0.0105
        rings.append([p + side * w * math.copysign(abs(math.cos(a)) ** 0.7, math.cos(a)) + up * h * math.copysign(abs(math.sin(a)) ** 0.7, math.sin(a)) for a in (2 * math.pi * k / 14 for k in range(14))])
    return crisp(shapes.loft(name, rings, mat, cap0=True, cap1=True, smooth=False), 60)


def chair_c(M):
    """C. The quiet one: a bent walnut shell that runs from arm to arm, lined with soft upright channels of deep blue wool, a
    brass line under its rim, four tapered legs in brass shoes."""
    ends = (0.23, 0.47)
    def plan(s, z, out=0.0):
        a, b, f = 0.2355 + 0.064 * soft.ramp(z, 0.53, 0.80), back_y(z) + 0.0015, -0.268
        r = 0.088 + 0.07 * soft.ramp(z, 0.46, 0.84)
        q = abs(s)
        if q <= ends[0]:
            x, y, nx, ny = (a - r) * q / ends[0], b, 0.0, 1.0
        elif q <= ends[1]:
            t = math.pi / 2 * (1 - (q - ends[0]) / (ends[1] - ends[0]))
            nx, ny = math.cos(t), math.sin(t)
            x, y = a - r + r * nx, b - r + r * ny
        else:
            x, y, nx, ny = a, (b - r) + (f - b + r) * (q - ends[1]) / (1 - ends[1]), 1.0, 0.0
        return (math.copysign(1, s) * (x + nx * out), y + ny * out)
    # The rim: high behind his back, running down into the arms and rounded off at their fronts.
    way = lambda s: float(np.interp(abs(s), (0, *ends, 1), (0, 0.185, 0.51, 1)))       # s as true length round the shell
    rim = lambda s: 0.612 + 0.352 * (1 - soft.ramp(way(s), 0.0, 0.70)) - 0.052 * (1 - math.sqrt(max(0.0, 1 - max(0.0, (abs(s) - 0.86) / 0.14) ** 2)))
    channels, k, nv, puff = 26, 5, 14, 0.026
    bm, n = bmesh.new(), channels * k
    grid = []
    for i in range(n + 1):
        s = -1 + 2 * i / n
        ch = abs(math.sin(math.pi * i / k)) ** 0.5
        end = math.sqrt(max(0.0, 1 - (1 - min(1.0, (1 - abs(s)) / 0.045)) ** 2))
        col = []
        for j in range(nv + 1):
            v = 1 - (1 - j / nv) ** 1.5
            z = 0.30 + (rim(s) - 0.0015 - 0.30) * v
            over = math.sqrt(max(0.0, 1 - (1 - min(1.0, (rim(s) - 0.0015 - z) / 0.035)) ** 2))
            h = (0.012 + puff * (0.42 + 0.58 * ch)) * end * over
            col.append(bm.verts.new(P((*plan(s, z, 0.0385 - h), z))))
        grid.append(col)
    for A, B in zip(grid, grid[1:]):
        for j in range(nv):
            bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
    soft.smooth(link('read_chair_lining', bm, M['rd_wool']))
    rings = []
    d0, d1 = 0.038, 0.0535
    for i in range(97):
        s = -1 + 2 * i / 96
        top = rim(s)
        foot = 0.198
        rings.append([(*plan(s, z, d), z) for d, z in ((d0, foot), (d0, top - 0.003), (d0 + 0.003, top), (d1 - 0.005, top), (d1 - 0.0015, top - 0.0018), (d1, top - 0.006), (d1, 0.72 if top > 0.75 else foot + (top - foot) * 0.8), (d1, 0.55), (d1, 0.40), (d1, 0.30), (d1, foot + 0.004), (d1 - 0.004, foot))])
    crisp(shapes.loft('read_chair_shell', rings, M['rd_wood_z'], cap0=True, cap1=True, smooth=False), 35)
    lines = []
    for i in range(1, 96):
        s, z = -1 + 2 * i / 96, rim(-1 + 2 * i / 96) - 0.024
        lines.append([(*plan(s, z + dz, d), z + dz) for d, dz in ((d1 - 0.002, -0.0018), (d1 + 0.0011, -0.0018), (d1 + 0.0011, 0.0018), (d1 - 0.002, 0.0018))])
    crisp(shapes.loft('read_chair_line', lines, M['rd_brass'], cap0=True, cap1=True, smooth=False), 35)
    floor = [plan(s, 0.2, 0.0365) for s in np.linspace(-1, 1, 61)]
    crisp(shapes.loft('read_chair_deck', [[(x * k, (y + 0.05) * k - 0.05, z) for x, y in floor] for k, z in ((0.992, 0.1990), (1.0, 0.2015), (1.0, 0.2540), (0.992, 0.2565))], M['rd_wood_x'], cap0=True, cap1=True, smooth=False), 35)
    seat_cushion('read_chair_seat', M['rd_wool'], M['rd_wool_pipe'], 0.462, -0.257, 0.158, 0.2572, 0.4185, rc=0.055, re=0.034, belly=0.006)
    for i, (x, y, dx, dy) in enumerate(((-0.232, -0.205, -0.045, -0.040), (0.232, -0.205, 0.045, -0.040), (-0.212, 0.15, -0.045, 0.085), (0.212, 0.15, 0.045, 0.085))):
        a, b = Vector((x, y, 0.199)), Vector((x + dx, y + dy, 0.0005))
        rod(f'read_chair_leg{i}', a, a.lerp(b, 0.76), 0.0175, 0.0128, M['rd_wood_z'], seg=18)
        shoe = rod(f'read_chair_shoe{i}', a.lerp(b, 0.755), b, 0.0136, 0.0105, M['rd_brass'], seg=18)
        for v in shoe.data.vertices:
            v.co.z = max(v.co.z, 0.0005)


# ---------- the tables ----------
def table_a(M):
    """A. A turned column on three sweeping feet; its top edged like a tray round a leather writing surface."""
    turned('read_table', [(0, 0.466), (0.185, 0.466), (0.206, 0.470), (0.2185, 0.478), (0.2235, 0.486), (0.2225, 0.493), (0.2165, 0.4985), (0.2095, 0.5), (0.2055, 0.4985), (0.2045, 0.4955), (0, 0.4955)], (0, 0, 0), M['rd_wood_x'], seg=64)
    turned('read_table_leather', [(0, 0.4940), (0.2040, 0.4940), (0.2040, 0.4966), (0, 0.4966)], (0, 0, 0), M['rd_hide_deep'], seg=64, flat=True)
    for i, (r0, r1) in enumerate(((0.1905, 0.1935), (0.1865, 0.1875))):
        turned(f'read_table_gilt{i}', [(r0, 0.4960), (r1, 0.4960), (r1, 0.4976), (r0, 0.4976), (r0, 0.4960)], (0, 0, 0), M['rd_gilt'], seg=64, flat=True)
    turned('read_table_column', [(0, 0.4665), (0.078, 0.4665), (0.080, 0.459), (0.060, 0.452), (0.036, 0.444), (0.030, 0.436), (0.030, 0.428), (0.0225, 0.420), (0.0205, 0.404), (0.026, 0.375), (0.0375, 0.338), (0.0415, 0.312), (0.037, 0.288), (0.0265, 0.270), (0.0245, 0.262), (0.0345, 0.254), (0.0355, 0.246), (0.027, 0.238), (0.027, 0.232), (0.034, 0.222), (0.036, 0.200), (0.036, 0.140), (0.030, 0.128), (0.016, 0.118), (0.017, 0.106), (0.010, 0.094), (0, 0.090)], (0, 0, 0), M['rd_wood_z'], seg=32)
    for i in range(3):
        t = math.radians(90 + 120 * i)
        c, s = math.cos(t), math.sin(t)
        side = [(0.020, 0.176), (0.055, 0.186), (0.095, 0.168), (0.130, 0.122), (0.163, 0.070), (0.190, 0.036), (0.208, 0.020)]
        pts = [soft.catmull(side, k / 3) for k in range(19)]
        rings = []
        for k, (u, z) in enumerate(pts):
            (a0, b0), (a1, b1) = pts[max(k - 1, 0)], pts[min(k + 1, 18)]
            q = Vector((a1 - a0, b1 - b0)).normalized()
            f = k / 18
            h, w = 0.021 * (1 - f) + 0.0095 * f, 0.0125 * (1 - f) + 0.0085 * f
            rings.append([((u - q.y * h * math.sin(a)) * c - w * math.cos(a) * s, (u - q.y * h * math.sin(a)) * s + w * math.cos(a) * c, z + q.x * h * math.sin(a)) for a in (2 * math.pi * j / 12 for j in range(12))])
        shapes.loft(f'read_table_foot{i}', rings, M['rd_wood_z'], cap0=True, cap1=True)
        x, y = 0.2055 * c, 0.2055 * s
        turned(f'read_table_shoe{i}', [(0, 0.0004), (0.0095, 0.0004), (0.0128, 0.004), (0.0135, 0.014), (0.0125, 0.026), (0.0085, 0.032), (0, 0.033)], (x, y, 0), M['rd_brass'], seg=18)
    return 0.4970


def table_b(M):
    """B. A small eight-sided table as in a tea house: the shelves' arch on every side, blue over it with a brass line, a star
    laid into the top in brass, bone and blue."""
    body, top, wood = Pile('read_table'), 0.4988, M['rd_wood_z']
    ap, H, t8 = 0.182, 0.4705, math.tan(math.pi / 8)
    a = ap * t8
    spring = 0.365
    side = [(-a, 0.0004), (-a, H), (a, H), (a, 0.0004), (0.052, 0.0004)] + arch(0, 0.052, spring)[::2] + [(-0.052, 0.0004)]
    sp = [(-a + 0.012, spring), (-a + 0.012, H - 0.014), (a - 0.012, H - 0.014), (a - 0.012, spring)] + [p for p in arch(0, 0.0575, spring)[::2] if abs(p[0]) < 0.0574]
    for k in range(8):
        n, u = Vector((math.cos(math.pi * k / 4), math.sin(math.pi * k / 4), 0)), Vector((-math.sin(math.pi * k / 4), math.cos(math.pi * k / 4), 0))
        # Mitred at the corners: the inside is narrower than the outside.
        put = lambda x, z, d, n=n, u=u: n * (ap - d) + u * (x * (ap - d) / ap) + Vector((0, 0, z))
        body.solid(wood, [put(x, z, d) for d in (0.015, 0.0) for x, z in side], prism(len(side)))
        body.solid(M['rd_blue'], [put(x, z, d) for d in (0.001, -0.0012) for x, z in sp], prism(len(sp)))
        moulding(f'read_table_line{k}', [(0.0545, 0.30)] + arch(0, 0.0545, spring)[::2] + [(-0.0545, 0.30)], [(-0.0014, -0.001), (0.0014, -0.001), (0.0014, 0.0024), (-0.0014, 0.0024)], lambda x, z, d, f=put: f(x, z, -d), M['rd_brass'])
    body.put()
    ring = lambda r, z: [(r / math.cos(math.pi / 8) * math.cos(math.pi * (k + 0.5) / 4), r / math.cos(math.pi / 8) * math.sin(math.pi * (k + 0.5) / 4), z) for k in range(8)]
    crisp(shapes.loft('read_table_top', [ring(r, z) for r, z in ((0.176, 0.4700), (0.190, 0.4730), (0.196, 0.4780), (0.2085, 0.4810), (0.2100, 0.4830), (0.2100, 0.4968), (0.2080, top))], M['rd_wood_x'], cap0=True, cap1=True, smooth=False), 20)
    # The inlay: a band of small lozenges near the edge, a star of sixteen points in the middle.
    lay = Pile('read_table_inlay')
    piece = lambda mat, poly, h=0.0013: lay.extrude(mat, poly, 'z', top - 0.0006, top + h)
    for k in range(8):
        c, s = math.cos(math.pi * k / 4), math.sin(math.pi * k / 4)
        turn = lambda u, v: (u * c - v * s, u * s + v * c)
        for r0, r1 in ((0.1965, 0.1985), (0.1645, 0.1665)):
            piece(M['rd_brass'], [turn(r0, -r0 * t8), turn(r1, -r1 * t8), turn(r1, r1 * t8), turn(r0, r0 * t8)])
        for j in range(-3, 4):
            m = j * 0.0205
            piece(M['rd_bone'] if j % 2 else M['rd_blue'], [turn(0.1690, m), turn(0.1815, m - 0.0088), turn(0.1940, m), turn(0.1815, m + 0.0088)])
    petal = lambda r0, r1, w, a0: [(r * math.cos(a0) - q * math.sin(a0), r * math.sin(a0) + q * math.cos(a0)) for r, q in ((r0, 0), ((r0 + r1) / 2, -w), (r1, 0), ((r0 + r1) / 2, w))]
    for k in range(16):
        piece(M['rd_blue' if k % 2 else 'rd_brass'], petal(0.045, 0.148, 0.0125, math.pi * k / 8))
    turned('read_table_boss', [(0, top - 0.0005), (0.036, top - 0.0005), (0.036, top + 0.0013), (0, top + 0.0013)], (0, 0, 0), M['rd_bone'], seg=32, flat=True)
    lay.put()
    return top + 0.0017


def table_c(M):
    """C. A fluted walnut drum like a slice of a column at Persepolis, on a brass foot, under a pale stone top."""
    shapes.lathe('read_table', [(0.150, 0.046), (0.1645, 0.050), (0.1665, 0.058), (0.1665, 0.26), (0.1665, 0.448), (0.1645, 0.456), (0.150, 0.4605)], (0, 0, 0), M['rd_wood_z'], seg=168, shape=reeded(28, 0.045))
    turned('read_table_plinth', [(0, 0.0004), (0.1535, 0.0004), (0.1555, 0.003), (0.1555, 0.043), (0.1535, 0.0465), (0, 0.0465)], (0, 0, 0), M['rd_brass'], seg=64)
    turned('read_table_top', [(0, 0.4600), (0.214, 0.4600), (0.2205, 0.4625), (0.2235, 0.4690), (0.2235, 0.4905), (0.2205, 0.4970), (0.214, 0.5), (0, 0.5)], (0, 0, 0), M['rd_stone'], seg=72)
    return 0.5003


def reeded(n, depth):
    return lambda t: tuple(f * (1 - depth * (1 - abs(math.sin(n * t / 2)) ** 0.7)) for f in (math.cos(t), math.sin(t)))


# ---------- the book ----------
W, H, T, COVER, SQ = 0.186, 0.262, 0.056, 0.0036, 0.0045


def lobed(a, b, n, deep, pts=96):
    """A pointed oval with n lobes, the medallion of a Persian binding."""
    out = []
    for i in range(pts):
        t = 2 * math.pi * i / pts
        k = 1 + deep * (abs(math.cos(n * t / 2)) - 0.6)
        x, y = a * math.cos(t), b * math.sin(t)
        out.append((x * k, y * k * (1 + 0.10 * max(0.0, abs(math.sin(t)) - 0.86) / 0.14)))
    return out


def tooled(name, turn, z, M, onlay=True):
    """What is stamped on a cover: a border, four corner pieces, the medallion with its two drops."""
    put = lambda x, y, t: turn @ Vector((x, y, t))
    rect = lambda d: [(-W / 2 + d, -H / 2 + d), (W / 2 - d, -H / 2 + d), (W / 2 - d, H / 2 - d), (-W / 2 + d, H / 2 - d)]
    lo, hi, n = z - 0.0004, z + 0.0012, 0
    def plate(outline, holes=(), mat='rd_gilt', top=hi):
        nonlocal n
        fretted(f'{name}{n}', outline, list(holes), put, lo, top, M[mat], back=False); n += 1
    plate(rect(0.0075), [rect(0.0097)])
    plate(rect(0.0125), [rect(0.0135)])
    med = lobed(0.038, 0.058, 12, 0.13)
    if onlay:
        plate(inset(med, 0.0028), mat='rd_blue', top=z + 0.0004)
    plate(med, [inset(med, 0.0026)])
    leafs = []
    for k in range(12):
        a = 2 * math.pi * k / 12
        c, s = math.cos(a), math.sin(a)
        leafs.append([((0.010 + u * 0.0165) * c - v * s, ((0.010 + u * 0.0165) * s + v * c) * 1.5) for u, v in ((0, 0), (0.35, -0.0030), (0.75, -0.0026), (1, 0), (0.75, 0.0026), (0.35, 0.0030))])
    for q in leafs:
        plate(q)
    plate([(0.0065 * math.cos(2 * math.pi * k / 16), 0.0085 * math.sin(2 * math.pi * k / 16)) for k in range(16)])
    for e in (-1, 1):
        drop = [(x, y + e * 0.0785) for x, y in lobed(0.0085, 0.0125, 6, 0.12, 36)]
        plate(drop, [inset(drop, 0.0024)], top=hi + 0.0004)
        for f in (-1, 1):
            cx, cy = f * (W / 2 - 0.0135), e * (H / 2 - 0.0135)
            edge = [(0.0, 0.0), (0.050, 0.0), (0.046, 0.006), (0.038, 0.007), (0.035, 0.014), (0.027, 0.0155), (0.0245, 0.0245), (0.0155, 0.027), (0.014, 0.036), (0.007, 0.0395), (0.006, 0.050), (0.0, 0.054)]
            corner = [(cx - f * u, cy - e * v) for u, v in edge]
            flower = [(cx - f * (0.0115 + 0.0055 * (1 + 0.35 * math.cos(6 * t)) * math.cos(t)), cy - e * (0.0120 + 0.0055 * (1 + 0.35 * math.cos(6 * t)) * math.sin(t))) for t in (2 * math.pi * k / 24 for k in range(24))]
            plate(corner, [flower], top=hi - 0.0004)


def ribbon(name, pts, turn, M, w=0.0085):
    """A silk marker: a flat band along a path."""
    rings = [[turn @ Vector((x + dx, y, z + dz)) for dx, dz in ((-w / 2, 0), (w / 2, 0), (w / 2, 0.0008), (-w / 2, 0.0008))] for x, y, z in (soft.catmull(pts, k * (len(pts) - 1) / 22) for k in range(23))]
    crisp(shapes.loft(name, rings, M['rd_red'], cap0=True, cap1=True, smooth=False), 40)


def book_closed(M, turn):
    """The old Shahnameh, shut: its front up and its back to the reader's right, as a Persian book lies."""
    b, m = Pile('read_book'), W / 2 - 0.007
    arc = lambda r, over: [(m + r * math.cos(t), T / 2 + (T / 2 - over) * math.sin(t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 11)]
    shell = [(-W / 2, 0.0)] + arc(0.0085, 0.0) + [(-W / 2, T), (-W / 2, T - COVER)] + arc(0.0052, COVER)[::-1] + [(-W / 2, COVER)]
    b.extrude(M['rd_binding'], [(z, x) for x, z in shell], 'y', -H / 2, H / 2, turn)
    b.slab(M['rd_edge'], (-W / 2 + SQ, m + 0.0035), (-H / 2 + SQ, H / 2 - SQ), (COVER + 0.0003, T - COVER - 0.0003), turn=turn)
    # Gilt bands over the back.
    for y in (-0.112, -0.106, -0.052, -0.046, 0.046, 0.052, 0.106, 0.112):
        q = [(x + 0.0009 * math.cos(t), z + 0.0009 * math.sin(t)) for (x, z), t in zip(arc(0.0085, 0.0), np.linspace(-math.pi / 2, math.pi / 2, 11))][1:-1]
        b.solid(M['rd_gilt'], [(x, yy, z) for yy in (y, y + 0.0022) for x, z in q], [(i, len(q) + i, len(q) + i + 1, i + 1) for i in range(len(q) - 1)], turn)
    b.put()
    tooled('read_book_tooling', turn, T, M)
    ribbon('read_book_ribbon', [(0.020, -H / 2 + 0.02, 0.024), (0.0205, -H / 2 - 0.001, 0.0235), (0.0215, -H / 2 - 0.011, 0.016), (0.0225, -H / 2 - 0.018, 0.0045), (0.020, -H / 2 - 0.027, 0.0006), (0.014, -H / 2 - 0.040, 0.0006), (0.0105, -H / 2 - 0.052, 0.0006)], turn, M)


def book_open(M, turn, page='jamshid-cover-m'):
    """The same book lying open: a painting on the right, verses in two columns on the left, the ribbon down the fold."""
    half, high = W - 0.012, H / 2 - SQ
    h = lambda u: 0.0115 + 0.0165 * math.sin(math.pi * min(1.0, abs(u) / half) ** 0.5) + 0.004 * (1 - abs(u) / half)
    folds = [0.0005 + (half - 0.0005) * (i / 22) ** 1.6 for i in range(23)]
    lie = lambda u: float(np.interp(abs(u), folds, [h(v) for v in folds]))
    across = lambda u0, u1: [u0] + sorted(e * v for e in (-1, 1) for v in folds if u0 + 0.0002 < e * v < u1 - 0.0002) + [u1]
    b = Pile('read_book')
    b.slab(M['rd_binding'], (-half - 0.0075, half + 0.0075), (-H / 2, H / 2), (0.0, COVER), 0.0008, turn)
    for e in (-1, 1):
        us = [e * u for u in folds]
        b.extrude(M['rd_edge'], [(h(u) - 0.0012, u) for u in us] + [(COVER + 0.0003, us[-1]), (COVER + 0.0003, us[0])], 'y', -high, high, turn)
        n = len(us)
        b.solid(M['rd_page'], [(u, v, h(u)) for v in (-high, high) for u in us], [((i, i + 1, n + i + 1, n + i) if e > 0 else (i + 1, i, n + i, n + i + 1)) for i in range(n - 1)], turn)
    b.put()
    lines = Pile('read_book_lines')
    def strip(mat, u0, u1, v0, v1, over=0.0011):
        us = across(u0, u1)
        n = len(us)
        lines.solid(mat, [(u, v, lie(u) + over) for v in (v0, v1) for u in us], [(i, i + 1, n + 1 + i, n + i) for i in range(n - 1)], turn)
    rnd = np.random.default_rng(12)
    a, z = -0.157, -0.022
    for u in (a, (a + z) / 2 - 0.0005, z - 0.001):
        strip(M['rd_gilt'], u, u + 0.0012, -0.103, 0.103, 0.0015)
    for v in (-0.1045, 0.062, 0.103):
        strip(M['rd_gilt'], a, z + 0.0002, v, v + 0.0018, 0.0018)
    # The headpiece: blue and gold over the first verses.
    strip(M['rd_blue'], a + 0.0024, z - 0.0018, 0.0660, 0.1012, 0.0010)
    for k in range(7):
        c = a + 0.0125 + k * 0.0182
        ring = [(c + 0.0072 * math.cos(t) * (1 + 0.22 * math.cos(4 * t)), 0.0836 + 0.0125 * math.sin(t) * (1 + 0.22 * math.cos(4 * t))) for t in (2 * math.pi * j / 20 for j in range(20))]
        lines.solid(M['rd_gilt'], [(u, v, lie(u) + 0.0022) for u, v in [(c, 0.0836)] + ring], [(0, 1 + j, 1 + (j + 1) % 20) for j in range(20)], turn)
    for i in range(15):
        v = 0.0545 - i * 0.0108
        for left, right in ((a + 0.005, (a + z) / 2 - 0.004), ((a + z) / 2 + 0.004, z - 0.005)):
            u = right
            while u > left + 0.006:
                w = min(u - left, rnd.uniform(0.007, 0.017))
                k = rnd.uniform(0.0016, 0.0026)
                strip(M['rd_ink'], u - w, u, v - k + rnd.uniform(-0.0004, 0.0004), v + rnd.uniform(0.0002, 0.0012))
                u -= w + rnd.uniform(0.0016, 0.0030)
    lines.put()
    # The painting, by where it lies.
    x0, x1, y0, y1 = 0.027, 0.152, -0.103, 0.103
    o, ex, ey = (P(turn @ Vector(p)) for p in ((x0, y0, 0), (x1, y0, 0), (x0, y1, 0)))
    img = bpy.data.images.load(f'{ASSETS}/shah/tales/{page}.webp', check_existing=True)
    pic = Pile('read_book_painting')
    M['rd_painting'] = node_mat('rd_painting', laid(img, o, ex - o, ey - o))
    us = across(x0, x1)
    n = len(us)
    pic.solid(M['rd_painting'], [(u, v, lie(u) + 0.0011) for v in (y0, y1) for u in us], [(i, i + 1, n + 1 + i, n + i) for i in range(n - 1)], turn)
    pic.put()
    ribbon('read_book_ribbon', [(0.0, 0.10, h(0.0) + 0.0002), (0.0012, 0.04, h(0.0012) + 0.0010), (0.0030, -0.05, h(0.003) + 0.0014), (0.0030, -high + 0.004, h(0.003) + 0.0014), (0.0036, -H / 2 - 0.006, 0.0125), (0.0045, -H / 2 - 0.013, 0.0035), (0.0030, -H / 2 - 0.022, 0.0006), (-0.0020, -H / 2 - 0.036, 0.0006)], turn, M, 0.007)


def book(M, z):
    """On the table, turned a little as one puts a book down, its head away from him: he sits to the west of it, facing south."""
    turn = Matrix.Translation((0, 0.004 if BOOK == 'open' else 0.012, z)) @ Matrix.Rotation(math.radians(180 + (9 if BOOK == 'open' else 16)), 4, 'Z')
    (book_open if BOOK == 'open' else book_closed)(M, turn)


# ---------- the lamps ----------
HEAD = (0.205, -0.02)           # the lamp's head from its foot: over the chair's arm, behind his right shoulder, clear of anyone walking past


def aimed(objs, pivot, matrix):
    """Turn finished pieces about a point."""
    p = P(pivot)
    for o in objs:
        o.data.transform(Matrix.Translation(p) @ matrix @ Matrix.Translation(-p))


def bulb(E, at_, r=0.024, power=34):
    sphere('read_lamp_bulb', r, at_, E['warm'], sub=2, kind='emit')
    lamp('L_read', power, at_, (1.0, 0.72, 0.45), soft=0.03)


def lamp_a(M, E):
    """A. The library lamp: a brass stem, an arm that turns, a deep green enamel shade over the page."""
    hx, hy = HEAD
    turned('read_lamp_base', [(0, 0.0004), (0.128, 0.0004), (0.131, 0.004), (0.131, 0.012), (0.126, 0.018), (0.098, 0.023), (0.050, 0.028), (0.026, 0.036), (0.017, 0.050), (0.013, 0.070), (0, 0.070)], (0, 0, 0), M['rd_brass'], seg=48)
    turned('read_lamp_pole', [(0, 0.069), (0.0085, 0.069), (0.0085, 0.64), (0.0120, 0.645), (0.0128, 0.655), (0.0120, 0.665), (0.0072, 0.670), (0.0072, 1.335), (0.0125, 1.341), (0.0140, 1.352), (0.0140, 1.372), (0.0125, 1.383), (0.0060, 1.389), (0.0085, 1.399), (0.0060, 1.410), (0, 1.413)], (0, 0, 0), M['rd_brass'], seg=20)
    d = Vector((hx, hy, 0)); u = d.normalized()
    tube('read_lamp_arm', [u * 0.010 + Vector((0, 0, 1.362)), d * 0.45 + Vector((0, 0, 1.366)), d * 0.80 + Vector((0, 0, 1.366)), d * 0.94 + Vector((0, 0, 1.360)), d + Vector((0, 0, 1.340)), d + Vector((0, 0, 1.318))], 0.0055, M['rd_brass'], 12)
    c = (hx, hy, 1.205)
    dome = [(0.1165, 0.0), (0.1160, 0.012), (0.1085, 0.040), (0.0920, 0.066), (0.0680, 0.086), (0.0400, 0.098), (0.0210, 0.104)]
    skin = lambda d_: [(max(r - d_, 0.0), z - d_ * 0.8 * (z > 0)) for r, z in dome]
    shade = [turned('read_lamp_shade', dome + [(0.0, 0.104)] + [(0.0, 0.1022)] + skin(0.0016)[::-1] + [dome[0]], c, M['rd_enamel'], seg=48),
             turned('read_lamp_shade_inside', skin(0.0018) + [(0.0, 0.1000), (0.0, 0.0980)] + skin(0.0034)[::-1] + [skin(0.0018)[0]], c, M['rd_white'], seg=48),
             turned('read_lamp_shade_rim', [(0.1150, -0.0022), (0.1185, -0.0022), (0.1185, 0.0024), (0.1168, 0.0024), (0.1168, 0.0), (0.1150, 0.0), (0.1150, -0.0022)], c, M['rd_brass'], seg=48),
             turned('read_lamp_cap', [(0, 0.1035), (0.0235, 0.1035), (0.0240, 0.107), (0.0155, 0.113), (0.0105, 0.122), (0.0105, 0.134), (0, 0.138)], c, M['rd_brass'], seg=24)]
    # Tipped toward the page.
    aimed(shade, (hx, hy, 1.325), Matrix.Rotation(math.radians(9), 4, Vector((-hy, hx, 0)).normalized() * -1))
    bulb(E, (hx + 0.010, hy - 0.007, 1.258), power=64)
    chain = [(hx - 0.052, hy + 0.03, 1.215 - 0.0082 * k) for k in range(9)]
    for k, p in enumerate(chain):
        sphere(f'read_lamp_chain{k}', 0.0022 if k < 8 else 0.0055, p, M['rd_brass'], sub=1)


def lamp_b(M, E):
    """B. A lantern of pierced brass hung from a crook, stars cut all round it, milk glass inside."""
    hx, hy = HEAD
    d = Vector((hx, hy, 0))
    ring = lambda r, z: [(r * math.cos(math.pi * (k + 0.5) / 4), r * math.sin(math.pi * (k + 0.5) / 4), z) for k in range(8)]
    crisp(shapes.loft('read_lamp_base', [ring(r, z) for r, z in ((0.126, 0.0004), (0.130, 0.004), (0.130, 0.020), (0.124, 0.026), (0.092, 0.030), (0.088, 0.036), (0.088, 0.046), (0.082, 0.051), (0.030, 0.056))], M['rd_wood_x'], cap0=True, cap1=True, smooth=False), 20)
    turned('read_lamp_pole', [(0, 0.0555), (0.022, 0.0555), (0.024, 0.062), (0.0135, 0.074), (0.0085, 0.092), (0.0085, 0.52), (0.0135, 0.527), (0.0165, 0.540), (0.0135, 0.553), (0.0085, 0.560), (0.0085, 1.00), (0.0125, 1.006), (0.0125, 1.016), (0.0078, 1.022), (0.0078, 1.36), (0, 1.36)], (0, 0, 0), M['rd_brass'], seg=20)
    bend = [(0, 1.355), (0.02, 1.42), (0.22, 1.485), (0.50, 1.500), (0.80, 1.485), (0.96, 1.445), (1.0, 1.408)]
    path = [soft.catmull(bend, k / 4) for k in range(25)]
    tube('read_lamp_crook', [d * u + Vector((0, 0, z)) for u, z in path], [0.0074 - 0.0024 * k / 24 for k in range(25)], M['rd_brass'], 12)
    curl = [d * 1.0 + d.normalized() * (0.011 - 0.011 * math.cos(t)) + Vector((0, 0, 1.408 - 0.011 * math.sin(t))) for t in np.linspace(0, math.radians(230), 12)]
    tube('read_lamp_hook', curl, 0.0045, M['rd_brass'], 10)
    c = (hx, hy, 1.130)
    r, high = 0.072, 0.190
    # The hanging ring, the onion cap, the pierced wall, the foot ring.
    turned('read_lamp_cap', [(0, 0.268), (0.0035, 0.268), (0.0070, 0.262), (0.0040, 0.256), (0.0060, 0.250), (0.020, 0.242), (0.050, 0.228), (0.066, 0.212), (0.070, 0.201), (0.0775, 0.198), (0.0790, 0.194), (0.0775, 0.190), (0.0705, 0.1885), (0, 0.1885)], c, M['rd_brass'], seg=40)
    tube('read_lamp_ring', [(hx + 0.0115 * math.sin(t), hy, 1.130 + 0.2765 + 0.0115 * math.cos(t)) for t in (2 * math.pi * k / 18 for k in range(19))], 0.0022, M['rd_brass'], 8)
    turned('read_lamp_foot', [(0.0675, -0.006), (0.0745, -0.006), (0.0775, -0.002), (0.0775, 0.003), (0.0725, 0.0065), (0.0675, 0.0065), (0.0675, -0.006)], c, M['rd_brass'], seg=40)
    n, L = 10, 2 * math.pi * r
    holes = [h for h in stars(L / n, 0.0068, (0, 0.004), (L, high - 0.004)) if all(0.010 < q[1] < high - 0.006 for q in h)]
    skin = [(L * k / 40, 0.004) for k in range(41)] + [(L * k / 40, high) for k in range(40, -1, -1)]
    fretted('read_lamp_shade', skin, holes, lambda u, v, t: (hx + (r + t) * math.cos(u / r), hy + (r + t) * math.sin(u / r), c[2] + v), -0.0012, 0.0, M['rd_brass'], back=False)
    turned('read_lamp_bulb', [(0, 0.006), (0.0600, 0.006), (0.0640, 0.012), (0.0640, 0.180), (0.0600, 0.186), (0, 0.186)], c, E['warm_soft'], seg=32, kind='emit')
    lamp('L_read', 26, (hx, hy, 1.112), (1.0, 0.72, 0.45), soft=0.05)


def lamp_c(M, E):
    """C. A leaning walnut stem in a stone foot under a pleated linen shade, closed above so nobody sees the bulb, open below."""
    hx, hy = HEAD[0] * 0.72, HEAD[1] * 0.72
    turned('read_lamp_base', [(0, 0.0004), (0.112, 0.0004), (0.1155, 0.004), (0.1155, 0.046), (0.1120, 0.0505), (0, 0.0505)], (0, 0, 0), M['rd_stone'], seg=56)
    turned('read_lamp_collar', [(0, 0.0500), (0.024, 0.0500), (0.024, 0.056), (0.0195, 0.062), (0, 0.062)], (0, 0, 0), M['rd_brass'], seg=28)
    a, b = Vector((0, 0, 0.0610)), Vector((hx, hy, 1.150))
    rod('read_lamp_pole', a - Vector((0, 0, 0.004)), b, 0.0150, 0.0095, M['rd_wood_z'], seg=20)
    rod('read_lamp_socket', a.lerp(b, 0.985), Vector((hx, hy, 1.215)), 0.0112, 0.0112, M['rd_brass'], seg=20)
    furnish.pleated('read_lamp_shade', Vector((hx, hy, 1.148)), 0.158, 0.122, 0.215, 44, M['rd_linen'])
    turned('read_lamp_screen', [(0, 1.352), (0.1165, 1.352), (0.1165, 1.3535), (0, 1.3535)], (hx, hy, 0), M['rd_linen'], seg=44, flat=True)
    turned('read_lamp_finial', [(0, 1.3530), (0.010, 1.3530), (0.010, 1.357), (0.0045, 1.361), (0.0045, 1.366), (0.0085, 1.374), (0.0060, 1.383), (0, 1.386)], (hx, hy, 0), M['rd_brass'], seg=20)
    bulb(E, (hx, hy, 1.255), 0.028, 50)


# ---------- the front door ----------
def door_frame(M, fa, fb, top, mat):
    """Today's frame and sill to the millimetre (entry.py), no two faces in one plane, its casing in another material;
    gives back the leaf's edges."""
    jamb, reveal, leaf_t = 0.045, 0.003, 0.045
    y_face = -0.02
    y_back = y_face - leaf_t
    for name, x0, x1 in (('w', fa - DOOR_CASING, fa + jamb), ('e', fb - jamb, fb + DOOR_CASING)):
        box(f'door_casing_{name}', (x1 - x0, 0.02, top + DOOR_CASING), ((x0 + x1) / 2, 0.008, (top + DOOR_CASING) / 2), mat, bevel=0.003)
    box('door_casing_head', (fb - fa - 2 * jamb, 0.02, jamb + DOOR_CASING), ((fa + fb) / 2, 0.008, top + (DOOR_CASING - jamb) / 2), mat, bevel=0.003)
    for name, x in (('w', fa + jamb / 2), ('e', fb - jamb / 2)):
        box(f'door_jamb_{name}', (jamb, DOOR_RECESS, top), (x, -DOOR_RECESS / 2, top / 2), mat)
    box('door_jamb_head', (fb - fa - 2 * jamb, DOOR_RECESS, jamb), ((fa + fb) / 2, -DOOR_RECESS / 2, top - jamb / 2), mat)
    sd = DOOR_RECESS + y_back
    for name, x in (('w', fa + jamb + 0.01), ('e', fb - jamb - 0.01)):
        box(f'door_stop_{name}', (0.02, sd, top - jamb - 0.012), (x, y_back - sd / 2, (top - jamb + 0.012) / 2), M['black'])
    box('door_stop_head', (fb - fa - 2 * jamb - 0.04, sd, 0.02), ((fa + fb) / 2, y_back - sd / 2, top - jamb - 0.01), M['black'])
    box('door_sill', (fb - fa - 2 * jamb, DOOR_RECESS, 0.012), ((fa + fb) / 2, -DOOR_RECESS / 2, 0.006), M['rd_brass'])
    x0, x1, z0, z1 = fa + jamb + reveal, fb - jamb - reveal, 0.012 + reveal, top - jamb - reveal
    for i, z in enumerate((0.25, 1.1, 1.95)):
        cyl(f'front_door_hinge{i}', 0.009, 0.1, (x0 - reveal / 2, y_face + 0.006, z), M['rd_brass'], seg=14, smooth=True)
        for e in (-1, 1):
            sphere(f'front_door_hinge{i}{e}', 0.0085, (x0 - reveal / 2, y_face + 0.006, z + e * 0.052), M['rd_brass'], sub=2)
    return x0, x1, z0, z1, y_face, y_back


def handle(M, hx, y, low, high):
    """The lever and the turn at the heights of today's, on one long brass plate."""
    c = (low + high) / 2
    box('front_door_plate', (0.050, 0.005, high - low), (hx, y + 0.0025, c), M['rd_brass'], bevel=0.0018)
    turned_y('front_door_rose', [(0.0, 0.0045), (0.021, 0.0045), (0.021, 0.0085), (0.0165, 0.0115), (0.0115, 0.0135), (0.0105, 0.043), (0.0, 0.043)], (hx, y, 1.02), M['rd_brass'])
    pts = [(hx + 0.004, y + 0.047, 1.02), (hx - 0.018, y + 0.050, 1.021), (hx - 0.05, y + 0.052, 1.0225), (hx - 0.085, y + 0.052, 1.021), (hx - 0.112, y + 0.0495, 1.0175), (hx - 0.124, y + 0.044, 1.0145)]
    tube('front_door_lever', [soft.catmull(pts, k / 3) for k in range(16)], [0.0088 + 0.0018 * math.sin(math.pi * k / 15) for k in range(16)], M['rd_brass'], 14, 0.8)
    turned_y('front_door_lock', [(0.0, 0.0045), (0.0165, 0.0045), (0.0165, 0.0075), (0.0130, 0.0095), (0.0, 0.0095)], (hx, y, 1.2), M['rd_brass'])
    box('front_door_turn', (0.009, 0.017, 0.036), (hx, y + 0.0175, 1.2), M['rd_brass'], bevel=0.0035, seg=2)


def turned_y(name, prof, c, mat, seg=28):
    """A turned piece on a face that looks north."""
    x, y, z = c
    return crisp(shapes.loft(name, [[(x + max(r, 1e-5) * math.cos(2 * math.pi * k / seg), y + h, z + max(r, 1e-5) * math.sin(2 * math.pi * k / seg)) for k in range(seg)] for r, h in prof], mat, smooth=False), 40)


def spyhole(M, x, y, z):
    turned_y('front_door_spy', [(0.0, 0.0002), (0.0145, 0.0002), (0.0145, 0.0035), (0.0115, 0.0052), (0.0070, 0.0052), (0.0062, 0.0030), (0.0, 0.0030)], (x, y, z), M['rd_brass'])
    turned_y('front_door_spy_glass', [(0.0, 0.0031), (0.0058, 0.0031), (0.0040, 0.0042), (0.0, 0.0046)], (x, y, z), M['black'])


def door_a(M, fa, fb, top):
    """A. The arch: a framed walnut leaf whose upper panel is the shelves' arch, stars carved in it, blue and brass round it."""
    x0, x1, z0, z1, y, yb = door_frame(M, fa, fb, top, M['rd_wood_z'])
    m, stile, sunk = (x0 + x1) / 2, 0.112, 0.013
    mid0, mid1, foot, head = 0.905, 1.085, z0 + 0.205, z1 - 0.115
    leaf = Pile('front_door')
    leaf.slab(M['rd_wood_z'], (x0 + 0.0004, x1 - 0.0004), (yb, y - sunk), (z0 + 0.0004, z1 - 0.0004))
    for a, b in ((x0, x0 + stile), (x1 - stile, x1)):
        leaf.slab(M['rd_wood_z'], (a, b), (y - sunk - 0.003, y), (z0, z1), 0.002)
    for a, b in ((z0, foot), (mid0, mid1), (head, z1)):
        leaf.slab(M['rd_wood_x'], (x0 + stile - 0.001, x1 - stile + 0.001), (y - sunk - 0.002, y - 0.0006), (a + (0.0004 if a == z0 else 0), b - (0.0004 if b == z1 else 0)), 0.002)
    # Two raised panels below.
    mull = 0.05
    leaf.slab(M['rd_wood_z'], (m - mull, m + mull), (y - sunk - 0.002, y - 0.0012), (foot - 0.001, mid0 + 0.001), 0.002)
    for a, b in ((x0 + stile, m - mull), (m + mull, x1 - stile)):
        rect = lambda d: [(a + d, foot + d), (b - d, foot + d), (b - d, mid0 - d), (a + d, mid0 - d)]
        rings = [[(u, y - sunk + t, v) for u, v in rect(d)] for d, t in ((0.010, -0.001), (0.010, 0.0022), (0.044, 0.0095), (0.047, 0.0095))]
        k = 4
        leaf.solid(M['rd_wood_z'], [p for r in rings for p in r], [tuple(range(4))[::-1], tuple(range(12, 16))] + [(4 * r + i, 4 * r + (i + 1) % k, 4 * r + 4 + (i + 1) % k, 4 * r + 4 + i) for r in range(3) for i in range(k)])
    leaf.put()
    put = lambda u, v, t: (u, y - sunk + t, v)
    pa, pb = x0 + stile, x1 - stile
    a = (pb - pa) / 2 - 0.022
    spring = 1.70
    A = arch(m, a, spring)
    # The blue behind the stars and over the arch, the carved field, the brass line and the two flowers.
    leaf = Pile('front_door_blue')
    leaf.slab(M['rd_blue'], (pa, pb), (y - sunk - 0.001, y - sunk + 0.0012), (mid1, head))
    leaf.put()
    field = [(m + a - 0.006, mid1 + 0.022)] + arch(m, a - 0.006, spring) + [(m - a + 0.006, mid1 + 0.022)]
    seen = [(m + a - 0.026, mid1 + 0.042)] + arch(m, a - 0.026, spring) + [(m - a + 0.026, mid1 + 0.042)]
    spy = 1.55
    c = 0.0955
    # The star at the spyhole stays whole.
    cut = [h for h in stars(c, 0.0125, (m - 3.4 * c, spy - 5 * c), (m + 3.4 * c, spy + 5 * c)) if math.hypot(sum(q[0] for q in h) / len(h) - m, sum(q[1] for q in h) / len(h) - spy) > 0.01]
    fretted('front_door_stars', field, cut, put, 0.0002, 0.0075, M['rd_wood_z'], back=False, seen=seen)
    moulding('front_door_arch', [(m + a, mid1 + 0.016), *A, (m - a, mid1 + 0.016)], eased(0.0125, 0.0002, 0.0112, 0.003), put, M['rd_wood_z'], closed=True)
    B = [(m + a + 0.0105, spring)] + arch(m, a + 0.0105, spring) + [(m - a - 0.0105, spring)]
    moulding('front_door_line', B[1:-1], [(-0.0018, 0.0008), (0.0018, 0.0008), (0.0018, 0.0034), (-0.0018, 0.0034)], put, M['rd_brass'])
    flower(M, 'front_door_flowers', [(m + e * (a - 0.052), head - 0.062) for e in (-1, 1)], put, 0.040)
    spyhole(M, m, y - sunk + 0.0076, spy)
    handle(M, x1 - 0.085 + 0.029, y, 0.93, 1.29)
    box('front_door_kick', (x1 - x0 - 0.08, 0.004, 0.135), (m, y + 0.0016, z0 + 0.0985), M['rd_brass'], bevel=0.001)


def flower(M, name, spots, put, r, petals=12):
    """The twelve-petalled flower of Persepolis on a board's face."""
    p = Pile(name)
    for x, z in spots:
        for k in range(petals):
            c, s = math.cos(2 * math.pi * k / petals), math.sin(2 * math.pi * k / petals)
            leaf = [(0.3, -0.05), (0.62, -0.15), (0.86, -0.16), (1.0, -0.07), (1.0, 0.07), (0.86, 0.16), (0.62, 0.15), (0.3, 0.05)]
            q = [(x + r * (u * c - v * s), z + r * (u * s + v * c)) for u, v in leaf]
            p.solid(M['rd_brass'], [put(u, v, t) for t in (0.0008, 0.0034) for u, v in q], prism(8))
        q = [(x + 0.24 * r * math.cos(2 * math.pi * k / 20), z + 0.24 * r * math.sin(2 * math.pi * k / 20)) for k in range(20)]
        p.solid(M['rd_brass'], [put(u, v, t) for t in (0.0008, 0.0044) for u, v in q], prism(20))
    p.put()


def door_b(M, fa, fb, top):
    """B. Reeded: slim upright rounds of walnut from foot to head, a calm board at the handle, one brass line between."""
    x0, x1, z0, z1, y, yb = door_frame(M, fa, fb, top, M['black'])
    split, sunk = x1 - 0.188, 0.012
    leaf = Pile('front_door')
    leaf.slab(M['rd_wood_z'], (x0 + 0.0004, x1 - 0.0004), (yb, y - sunk - 0.0015), (z0 + 0.0004, z1 - 0.0004))
    leaf.slab(M['rd_wood_z'], (split + 0.007, x1), (y - sunk - 0.003, y), (z0, z1), 0.002)
    leaf.slab(M['rd_wood_z'], (x0, x0 + 0.016), (y - sunk - 0.003, y), (z0, z1), 0.0015)
    leaf.slab(M['rd_brass'], (split, split + 0.006), (y - sunk - 0.003, y - 0.0012), (z0 + 0.0008, z1 - 0.0008))
    n = 27
    w = (split - x0 - 0.017) / n
    sec = []
    for i in range(n):
        c = x0 + 0.0165 + (i + 0.5) * w
        sec += [(c - math.cos(t) * w * 0.47, y - sunk + math.sin(t) * 0.0118) for t in (math.pi * k / 7 for k in range(8))]
    sec += [(split - 0.0005, y - sunk - 0.0035), (x0 + 0.0165, y - sunk - 0.0035)]
    leaf.put()
    crisp(shapes.loft('front_door_reeds', [[(x, yy, z) for x, yy in sec] for z in (z0 + 0.0008, z1 - 0.0008)], M['rd_wood_z'], cap0=True, cap1=True, smooth=False), 50)
    m = (x0 + x1) / 2
    turned_y('front_door_spy_seat', [(0.0, -0.006), (0.0225, -0.006), (0.0225, 0.0025), (0.0205, 0.0040), (0.0, 0.0040)], (m, y, 1.55), M['rd_wood_z'])
    spyhole(M, m, y + 0.004, 1.55)
    handle(M, x1 - 0.085, y, 0.86, 1.36)


# ---------- what entry.py builds ----------
def on():
    return CHAIR or TABLE or LAMP


def build(M, E, chair, table, stand):
    """The looks that were asked for, in a light map of their own: the chair, the table and the lamp where today's stand."""
    if 'rd_brass' not in M:
        materials(M)
    with zone('reading', px=2048, samples=2):
        if CHAIR:
            with at(chair):
                {'a': chair_a, 'b': chair_b, 'c': chair_c}[CHAIR](M)
        if TABLE:
            with at(table):
                book(M, {'a': table_a, 'b': table_b, 'c': table_c}[TABLE](M))
        if LAMP:
            with at(stand):
                {'a': lamp_a, 'b': lamp_b, 'c': lamp_c}[LAMP](M, E)


def front_door(M, fa, fb, top=2.2):
    if 'rd_brass' not in M:
        materials(M)
    with zone('front_door', px=1024, samples=2):
        {'a': door_a, 'b': door_b}[DOOR](M, fa, fb, top)
