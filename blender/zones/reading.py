"""The reading corner of the library and the front door's leaf: a buttoned chair of red leather, an eight-sided table with
the old Shahnameh shut on it, a brass library lamp whose arm carries a green shade over the reader's shoulder.

The chair is made round him: he stays where he sits (entry.py: the seat's place, its height 0.42, the way he faces, his
pose in lib/sitposes.py), and BACK is the line of his back there. A piece is written round its own middle, x to the east,
y to the north, which is behind him. What he walks into (the colliders) is wider than every piece."""
import math
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import delaunay_2d_cdt
from lib import furnish, shapes, soft
from lib.core import zone, at, box, cyl, lamp, link, node_mat, principled, sphere, L, META, P
from lib.furnish import cord, pipe_seam, rod
from zones.library import arch
from zones.library_props import Pile, grain, tube
from zones.layout import DOOR_CASING, DOOR_RECESS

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


def materials(M):
    dark, light = (0.082, 0.036, 0.019), (0.150, 0.068, 0.034)
    for k in 'xyz':
        M['rd_wood_' + k] = node_mat('rd_wood_' + k, grain(light, dark, k, 0.35))
    # Baked in its plain colour: the light map is far too coarse for its grain, which the page lays on (veneer below).
    M['rd_door'] = principled('rd_door', WALNUT, 0.42)
    M['rd_door_core'] = principled('rd_door_core', (0.020, 0.011, 0.007), 0.7)
    M['rd_brass'] = principled('rd_brass', (0.72, 0.47, 0.16), 0.5)
    M['rd_gilt'] = principled('rd_gilt', (0.62, 0.40, 0.12), 0.5)
    M['rd_hide'] = node_mat('rd_hide', stuff((0.128, 0.034, 0.022), (0.082, 0.021, 0.014), 9, 0.5))
    M['rd_hide_deep'] = principled('rd_hide_deep', (0.055, 0.014, 0.010), 0.5)
    M['rd_red'] = principled('rd_red', (0.22, 0.026, 0.022), 0.8)
    M['rd_blue'] = principled('rd_blue', (0.016, 0.068, 0.155), 0.6)
    M['rd_bone'] = principled('rd_bone', (0.60, 0.52, 0.38), 0.5)
    M['rd_edge'] = principled('rd_edge', (0.56, 0.39, 0.155), 0.9)
    M['rd_binding'] = node_mat('rd_binding', stuff((0.150, 0.020, 0.016), (0.085, 0.012, 0.011), 26, 0.42))
    M['rd_enamel'] = principled('rd_enamel', (0.008, 0.052, 0.042), 0.4)
    M['rd_white'] = principled('rd_white', (0.80, 0.78, 0.72), 0.6)


# How the page shines each of them (web/src/pure/shine.js) and how fine its light is, 1 the finest. Metals are paints here, or the
# bake would show them black. The third number: which way along `drawn` (along the grain) the page cannot tell for itself.
FINISH = {'rd_enamel': (1, 0.6), 'rd_door': (2, 0.35, 0), 'rd_brass': (3, 0.9), 'rd_gilt': (4, 1), 'rd_edge': (5, 0.8), 'rd_hide': (7, 0.6), 'rd_hide_deep': (7, 0.5), 'rd_binding': (0, 1), 'rd_red': (0, 1), 'rd_blue': (0, 1),
          'rd_bone': (0, 1), 'rd_white': (0, 0.5), 'rd_door_core': (0, 0.3), 'rd_wood_x': (0, 0.8), 'rd_wood_y': (0, 0.8), 'rd_wood_z': (0, 0.8), 'black': (0, 0.4), 'socket': (0, 0.8), 'steel': (0, 0.7)}
WALNUT = (0.129, 0.0695, 0.040)


def walnut():
    """Straight-grained walnut along y: broad waves of light and dark, the finer lines in them, short dark pores."""
    def build(nt, b):
        n, l = nt.nodes, nt.links
        tc = n.new('ShaderNodeTexCoord')

        def noise(scale, detail, wave=0.0):
            mp, no = n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise')
            mp.inputs['Scale'].default_value = scale
            no.inputs['Scale'].default_value, no.inputs['Detail'].default_value, no.inputs['Distortion'].default_value = 1.0, detail, wave
            l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], no.inputs['Vector'])
            return no.outputs['Fac']

        def ramp(fac, a, z, c0, c1):
            r = n.new('ShaderNodeValToRGB')
            e = r.color_ramp.elements
            e[0].position, e[1].position, e[0].color, e[1].color = a, z, (*c0, 1), (*c1, 1)
            l.new(fac, r.inputs['Fac'])
            return r.outputs['Color']

        def times(a, c):
            m = n.new('ShaderNodeMix')
            m.data_type, m.blend_type, m.inputs['Factor'].default_value = 'RGBA', 'MULTIPLY', 1.0
            l.new(a, m.inputs['A']); l.new(c, m.inputs['B'])
            return m.outputs['Result']
        broad = ramp(noise((16, 0.7, 1), 3, 0.6), 0.3, 0.7, (0.112, 0.057, 0.031), (0.192, 0.107, 0.064))
        lines = ramp(noise((230, 1.6, 1), 4, 0.3), 0.34, 0.62, (0.62, 0.58, 0.55), (1.08, 1.08, 1.08))
        pores = ramp(noise((900, 26, 1), 1), 0.36, 0.43, (0.58, 0.54, 0.52), (1, 1, 1))
        fibres = ramp(noise((1700, 11, 1), 2), 0.32, 0.68, (0.80, 0.79, 0.78), (1.16, 1.16, 1.16))
        l.new(times(times(times(broad, lines), pores), fibres), b.inputs['Base Color'])
    return build


def veneer(root):
    """The picture of the walnut's grain, for the front door and the range's side of the library's doorway."""
    from lib import veneer as picture
    picture.take(root, 'corner_wood', node_mat('rd_veneer', walnut()), WALNUT, (1.2, 0.6), (1024, 1280), 0.35)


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


def prism(n):
    """The faces of an outline of n points drawn at two depths."""
    return [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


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


# ---------- the chair ----------
def hollow(x, y):
    """What years of reading leave in a seat: it takes him as he sits."""
    return -0.030 * math.exp(-((x / 0.17) ** 2) - ((y - 0.047) / 0.075) ** 2)


def seat_cushion(name, mat, pipe, wide, front, back, z0, z1, **more):
    m = (front + back) / 2
    _, seams = stuffed(name, wide, back - front, z1 - z0, lambda x, y, z: (x, m + y, z0 + z), mat, lambda x, y: hollow(x, y + m), **more)
    for k, loop in seams.items():
        pipe_seam(f'{name}_pipe_{k}', loop, PIPE, pipe)


def chair(M):
    """Red leather, deeply buttoned: rolled arms and a rolled top, box cushion, rows of brass nails, turned walnut feet."""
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


# ---------- the table and the book ----------
def table(M):
    """A small eight-sided table as in a tea house: the shelves' arch on every side, blue over it with a brass line, a star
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


def book(M, z):
    """The old Shahnameh, shut on the table: its front up and its back to the reader's right, as a Persian book lies, turned
    a little as one puts a book down, its head away from him: he sits to the west of it, facing south."""
    turn = Matrix.Translation((0, 0.012, z)) @ Matrix.Rotation(math.radians(196), 4, 'Z')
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


# ---------- the lamp ----------
HEAD, TIP = Vector((0.165, -0.02, 0)), 9          # the shade's middle from the pole, over the reader's shoulder; how far it leans to him
WALL = -0.505                                     # the entry wall's face from the pole, where its socket is
# Which parts of the lamp are joined, and how far one may go into the other (metres): lib/clear.py measures it.
JOINTS = (('base', 'pole', 0.0008), ('base', 'ferrule', 0.0008), ('ferrule', 'pole', 0.0006), ('pole', 'clamp', 0.0006), ('clamp', 'stem', 0.0006), ('pole', 'stem', 0.0072),
          ('clamp', 'screw', 0.0022), ('stem', 'head', 0.0008), ('head', 'boss', 0.0022), ('boss', 'arm', 0.0055), ('arm', 'cup', 0.0008), ('cup', 'ball', 0.0006),
          ('ball', 'cap', 0.0032), ('cap', 'shade', 0.0010), ('shade', 'lining', 0.0006), ('shade', 'rim', 0.0018), ('lining', 'rim', 0.0018), ('lining', 'holder', 0.0008), ('holder', 'bulb', 0.0030),
          ('cap', 'key', 0.0040), ('base', 'gland', 0.0040), ('gland', 'cord', 0.0046), ('cord', 'plug', 0.0034), ('cord', 'clip', 0.0034), ('plug', 'plate', 0.0010))


def aimed(objs, pivot, matrix):
    """Turn finished pieces about a point."""
    p = P(pivot)
    for o in objs:
        o.data.transform(Matrix.Translation(p) @ matrix @ Matrix.Translation(-p))


def reading_lamp(M, E):
    """The library lamp: a weighted foot on the floor, a pole of two tubes with a clamp between them, a head that carries the
    arm, a ball joint at the arm's end and a green enamel shade hanging from it by its cap, with the bulb's holder in it; the
    cord goes along the floor to a socket on the entry wall. Every part ends in or on the next (JOINTS)."""
    brass, u = M['rd_brass'], HEAD.normalized()
    out = lambda name, prof, z=0.0, at_=(0, 0), mat=brass, seg=24, **k: turned('read_lamp_' + name, prof, (*at_, z), mat, seg, **k)
    # The foot, with a bore in its neck that takes the pole, and the ferrule over the two.
    out('base', [(0, 0.0004), (0.128, 0.0004), (0.131, 0.004), (0.131, 0.012), (0.126, 0.018), (0.098, 0.023), (0.050, 0.028), (0.028, 0.035), (0.0185, 0.046), (0.0165, 0.056), (0.0165, 0.066), (0.0150, 0.0685), (0.0086, 0.0685), (0.0086, 0.050), (0, 0.050)], seg=56)
    out('pole', [(0, 0.0496), (0.0085, 0.0496), (0.0085, 0.652), (0, 0.652)])
    out('ferrule', [(0.0084, 0.0682), (0.0122, 0.0682), (0.0130, 0.0700), (0.0130, 0.0745), (0.0118, 0.0765), (0.0084, 0.0765), (0.0084, 0.0682)])
    # The clamp that holds the upper tube in the lower one, with its thumb screw.
    out('clamp', [(0.0084, 0.6340), (0.0122, 0.6340), (0.0136, 0.6365), (0.0136, 0.6600), (0.0122, 0.6640), (0.0067, 0.6660), (0.0067, 0.6540), (0.0084, 0.6525), (0.0084, 0.6340)])
    side = Vector((-u.y, u.x, 0)) * -1
    rod('read_lamp_screw', side * 0.0118 + Vector((0, 0, 0.6485)), side * 0.0215 + Vector((0, 0, 0.6485)), 0.0026, 0.0026, brass, seg=12)
    rod('read_lamp_screw_head', side * 0.0195 + Vector((0, 0, 0.6485)), side * 0.0260 + Vector((0, 0, 0.6485)), 0.0072, 0.0066, brass, seg=18)
    out('stem', [(0, 0.6450), (0.0068, 0.6450), (0.0068, 1.4024), (0, 1.4024)])
    # The head turns on the tube; the arm leaves it through a boss and bends down into the cup of the ball joint.
    za, bend = 1.389, 0.026
    out('head', [(0, 1.4020), (0.0067, 1.4020), (0.0067, 1.3640), (0.0105, 1.3640), (0.0125, 1.3680), (0.0130, 1.3740), (0.0130, 1.4040), (0.0120, 1.4090), (0.0075, 1.4130), (0.0062, 1.4180), (0.0085, 1.4250), (0.0085, 1.4300), (0.0058, 1.4370), (0, 1.4390)])
    up = Vector((0, 0, za))
    rod('read_lamp_boss', u * 0.0115 + up, u * 0.0225 + up, 0.0090, 0.0074, brass, seg=18)
    turn = [HEAD - u * bend + u * bend * math.sin(a) + Vector((0, 0, za - bend + bend * math.cos(a))) for a in np.linspace(0, math.pi / 2, 9)]
    tube('read_lamp_arm', [u * 0.0140 + up, u * 0.06 + up, u * 0.12 + up, *turn, HEAD + Vector((0, 0, 1.3556))], 0.0055, brass, 14)
    hx, hy, zp = HEAD.x, HEAD.y, 1.344
    out('cup', [(0, 1.3523), (0.0030, 1.3517), (0.0055, 1.3503), (0.0075, 1.3478), (0.0082, 1.3462), (0.0098, 1.3462), (0.0105, 1.3485), (0.0105, 1.3585), (0.0095, 1.3620), (0.0066, 1.3640), (0.0054, 1.3640), (0.0054, 1.3560), (0, 1.3560)], at_=(hx, hy))
    sphere('read_lamp_ball', 0.0085, (hx, hy, zp), brass, sub=3)['smooth'] = True
    # What hangs from the ball, square on the shade's own middle line and then leant over with it.
    c = 1.2045
    dome = [(0.1165, 0.0), (0.1160, 0.012), (0.1085, 0.040), (0.0920, 0.066), (0.0680, 0.086), (0.0400, 0.098), (0.0210, 0.104)]
    skin = lambda d: [(r - d, z - d * 0.8 * (z > 0)) for r, z in dome]
    here = dict(z=c, at_=(hx, hy))
    hung = [out('cap', [(0, 0.1037), (0.0208, 0.1037), (0.0240, 0.1027), (0.0246, 0.1058), (0.0240, 0.1085), (0.0190, 0.1115), (0.0128, 0.1150), (0.0116, 0.1195), (0.0088, 0.1228), (0.0046, 0.1245), (0.0042, 0.1262), (0.0042, 0.1330), (0, 0.1330)], **here),
            out('shade', dome + [(0, 0.1040), (0, 0.1040 - 0.0016 * 0.8)] + skin(0.0016)[::-1] + [dome[0]], mat=M['rd_enamel'], seg=56, **here),
            out('lining', skin(0.0014) + [(0, 0.1040 - 0.0014 * 0.8), (0, 0.1040 - 0.0034 * 0.8)] + skin(0.0034)[::-1] + [skin(0.0014)[0]], mat=M['rd_white'], seg=56, **here),
            out('rim', [(0.1128, -0.0022), (0.1172, -0.0026), (0.1190, -0.0010), (0.1190, 0.0016), (0.1176, 0.0032), (0.1160, 0.0032), (0.1160, 0.0004), (0.1128, 0.0004), (0.1128, -0.0022)], seg=56, **here),
            out('holder', [(0, 0.1017), (0.0150, 0.1017), (0.0156, 0.0992), (0.0142, 0.0960), (0.0142, 0.0835), (0.0130, 0.0810), (0, 0.0810)], **here),
            out('bulb', [(0, 0.0825), (0.0112, 0.0825), (0.0118, 0.0775), (0.0160, 0.0695), (0.0220, 0.0610), (0.0240, 0.0530), (0.0225, 0.0440), (0.0170, 0.0360), (0.0090, 0.0312), (0, 0.0300)], mat=E['warm'], kind='emit', **here),
            rod('read_lamp_key', (hx + 0.0066, hy - 0.0066, c + 0.1185), (hx + 0.0150, hy - 0.0150, c + 0.1185), 0.0019, 0.0019, brass, seg=10),
            sphere('read_lamp_key_wing', 0.0062, (hx + 0.0172, hy - 0.0172, c + 0.1185), brass, sub=2, scale=(0.8, 0.8, 1.15))]
    hung[-1]['smooth'] = True
    lean = Matrix.Rotation(-math.radians(TIP), 4, Vector((-u.y, u.x, 0)))
    aimed(hung, (hx, hy, zp), lean)
    glow = Vector((hx, hy, zp)) + lean @ Vector((0, 0, c + 0.053 - zp))
    # What the page needs to let the room shine in it: where its picture is taken, the walls, floor and ceiling round it, the bulb.
    META['shine'] = {'from': L((0.62, -0.25, 1.0)), 'low': [0.0, 0.0, 0.0], 'high': [22.0, 15.0, 2.75], 'bulb': L(glow)}
    lamp('L_read', 64, glow, (1.0, 0.72, 0.45), soft=0.03)['alone'] = 'reading shell'
    # The cord: out of the foot, along the floor to the entry wall and up it into its socket, as BH-22's dock has it.
    sy, r = -0.45, 0.003
    w = Vector((WALL + 0.02, sy + 0.05, 0)).normalized()
    rod('read_lamp_gland', w * 0.1275 + Vector((0, 0, 0.0085)), w * 0.1365 + Vector((0, 0, 0.0085)), 0.0056, 0.0050, brass, seg=14)
    way = [w * 0.1325 + Vector((0, 0, 0.0085)), w * 0.1420 + Vector((0, 0, 0.0080)), w * 0.1700 + Vector((0, 0, 0.0040)), Vector((-0.245, -0.150, r + 0.0004)), Vector((-0.330, -0.285, r + 0.0004)), Vector((-0.415, -0.400, r + 0.0004)), Vector((-0.470, -0.442, r + 0.0006)),
           Vector((WALL + 0.0085, sy, 0.0130)), Vector((WALL + r + 0.0002, sy, 0.045)), Vector((WALL + r + 0.0002, sy, 0.10)), Vector((WALL + r + 0.0002, sy, 0.17)), Vector((WALL + 0.0070, sy, 0.225)), Vector((WALL + 0.0165, sy, 0.255)), Vector((WALL + 0.0175, sy, 0.2615))]
    tube('read_lamp_cord', [soft.catmull(way, k / 6) for k in range(6 * (len(way) - 1) + 1)], r, M['black'], 8)
    box('read_lamp_clip', (0.0068, 0.014, 0.008), (WALL + 0.0034, sy, 0.13), M['socket'], bevel=0.001)
    box('read_lamp_plate', (0.006, 0.076, 0.116), (WALL + 0.003, sy, 0.3), M['socket'], bevel=0.002)
    for s in (-1, 1):
        cyl(f'read_lamp_plate_hole{s}', 0.0035, 0.002, (WALL + 0.0065, sy + s * 0.012, 0.325), M['black'], seg=10, axis='X')
    box('read_lamp_plug', (0.022, 0.03, 0.04), (WALL + 0.0165, sy, 0.28), M['black'], bevel=0.004)


# ---------- the front door ----------
def door_frame(M, fa, fb, top):
    """The black frame lining the opening, its casing on the wall's face, the stops the leaf closes against, the sill and the
    hinges; no two faces in one plane. Gives back the leaf's edges and the planes of its two sides."""
    jamb, reveal, leaf_t, mat, steel = 0.045, 0.003, 0.045, M['black'], M['steel']
    y_face = -0.02                      # the leaf's room side, a little behind the wall's face
    y_back = y_face - leaf_t
    for name, x0, x1 in (('w', fa - DOOR_CASING, fa + jamb), ('e', fb - jamb, fb + DOOR_CASING)):
        box(f'door_casing_{name}', (x1 - x0, 0.02, top + DOOR_CASING), ((x0 + x1) / 2, 0.008, (top + DOOR_CASING) / 2), mat, bevel=0.003)
    box('door_casing_head', (fb - fa - 2 * jamb, 0.02, jamb + DOOR_CASING), ((fa + fb) / 2, 0.008, top + (DOOR_CASING - jamb) / 2), mat, bevel=0.003)
    for name, x in (('w', fa + jamb / 2), ('e', fb - jamb / 2)):
        box(f'door_jamb_{name}', (jamb, DOOR_RECESS, top), (x, -DOOR_RECESS / 2, top / 2), mat)
    box('door_jamb_head', (fb - fa - 2 * jamb, DOOR_RECESS, jamb), ((fa + fb) / 2, -DOOR_RECESS / 2, top - jamb / 2), mat)
    sd = DOOR_RECESS + y_back
    for name, x in (('w', fa + jamb + 0.01), ('e', fb - jamb - 0.01)):
        box(f'door_stop_{name}', (0.02, sd, top - jamb - 0.012), (x, y_back - sd / 2, (top - jamb + 0.012) / 2), mat)
    box('door_stop_head', (fb - fa - 2 * jamb - 0.04, sd, 0.02), ((fa + fb) / 2, y_back - sd / 2, top - jamb - 0.01), mat)
    box('door_sill', (fb - fa - 2 * jamb, DOOR_RECESS, 0.012), ((fa + fb) / 2, -DOOR_RECESS / 2, 0.006), steel, bevel=0.0015)
    x0, x1, z0, z1 = fa + jamb + reveal, fb - jamb - reveal, 0.012 + reveal, top - jamb - reveal
    # Hinges of three knuckles on a pin, a small round cap at each end.
    for i, z in enumerate((0.25, 1.1, 1.95)):
        prof = [(0, -0.0585), (0.0050, -0.0570), (0.0078, -0.0530), (0.0090, -0.0500)]
        for k in (-1, 0, 1):
            prof += [(0.0090, 0.0337 * k - 0.0160), (0.0090, 0.0337 * k + 0.0160)] + ([(0.0078, 0.0337 * k + 0.0162), (0.0078, 0.0337 * k + 0.0175)] if k < 1 else [])
        turned(f'front_door_hinge{i}', prof + [(0.0078, 0.0530), (0.0050, 0.0570), (0, 0.0585)], (x0 - reveal / 2, y_face + 0.006, z), steel, seg=16)
    return x0, x1, z0, z1, y_face, y_back


def turned_y(name, prof, c, mat, seg=32):
    """A turned piece on a face that looks north."""
    x, y, z = c
    return crisp(shapes.loft(name, [[(x + max(r, 1e-5) * math.cos(2 * math.pi * k / seg), y + h, z + max(r, 1e-5) * math.sin(2 * math.pi * k / seg)) for k in range(seg)] for r, h in prof], mat, smooth=False), 40)


def front_door(M, fa, fb, top=2.2):
    """The plain walnut leaf: four boards of solid wood lying one over the other, their edges eased, a thin even groove between
    them; a steel kick plate, a brass lever and lock, the spyhole."""
    if 'rd_brass' not in M:
        materials(M)
    brass = M['rd_brass']
    with zone('front_door', px=1024, samples=2, gap=6, finish={'kinds': FINISH, 'moves': {}}):
        x0, x1, z0, z1, y, yb = door_frame(M, fa, fb, top)
        leaf, gap, n = Pile('front_door'), 0.004, 4
        tall = (z1 - z0 - (n - 1) * gap) / n
        leaf.slab(M['rd_door_core'], (x0 + 0.0006, x1 - 0.0006), (yb, y - 0.007), (z0 + 0.0006, z1 - 0.0006), hide='y0')
        leaf.put()
        # Each board is cut from another part of the tree.
        for k in range(n):
            a = z0 + k * (tall + gap)
            board = Pile(f'front_door_board{k}')
            board.slab(M['rd_door'], (x0, x1), (y - 0.0072, y), (a, a + tall), 0.0022, hide='y0')
            me = board.put()[0].data
            me.attributes.new('drawn', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', [c for v in me.vertices for c in (v.co.x - x0 + 0.62 * k, 0, 0)])
        m = (x0 + x1) / 2
        box('front_door_kick', (x1 - x0 - 0.06, 0.004, 0.2), (m, y + 0.0017, z0 + 0.13), M['steel'], bevel=0.0012)
        for i, (sx, z) in enumerate((sx, z) for sx in (-1, 0, 1) for z in (0.05, 0.21)):
            turned_y(f'front_door_kick_screw{i}', [(0.0, 0.0030), (0.0046, 0.0030), (0.0046, 0.0042), (0.0034, 0.0050), (0.0, 0.0050)], (m + sx * ((x1 - x0) / 2 - 0.05), y, z0 + z), M['steel'], 14)
        # The lever on its rose at the height it always had, the lock's turn over it.
        hx = x1 - 0.085
        turned_y('front_door_rose', [(0.0, -0.0004), (0.0262, -0.0004), (0.0270, 0.0010), (0.0270, 0.0052), (0.0252, 0.0072), (0.0180, 0.0082), (0.0128, 0.0098), (0.0112, 0.0128), (0.0108, 0.0440), (0.0, 0.0440)], (hx, y, 1.02), brass)
        pts = [(hx + 0.0065, y + 0.0480, 1.02), (hx - 0.012, y + 0.0495, 1.0205), (hx - 0.045, y + 0.0510, 1.0212), (hx - 0.080, y + 0.0508, 1.0206), (hx - 0.108, y + 0.0485, 1.0190), (hx - 0.1225, y + 0.0440, 1.0175)]
        tube('front_door_lever', [soft.catmull(pts, k / 3) for k in range(16)], [0.0098 + 0.0008 * math.sin(math.pi * k / 15) for k in range(16)], brass, 16, 0.78)
        turned_y('front_door_lock', [(0.0, -0.0004), (0.0214, -0.0004), (0.0220, 0.0008), (0.0220, 0.0050), (0.0204, 0.0068), (0.0120, 0.0076), (0.0085, 0.0090), (0.0085, 0.0125), (0.0, 0.0125)], (hx, y, 1.2), brass)
        box('front_door_turn', (0.0085, 0.0170, 0.036), (hx, y + 0.0195, 1.2), brass, bevel=0.0036, seg=3)
        turned_y('front_door_spy', [(0.0, -0.0004), (0.0145, -0.0004), (0.0145, 0.0035), (0.0115, 0.0052), (0.0070, 0.0052), (0.0062, 0.0030), (0.0, 0.0030)], (m, y, 1.55), brass)
        turned_y('front_door_spy_glass', [(0.0, 0.0028), (0.0058, 0.0028), (0.0040, 0.0042), (0.0, 0.0046)], (m, y, 1.55), M['black'])


# ---------- what entry.py builds ----------
def build(M, E, chair_at, table_at, lamp_at):
    """The chair, the table with its book, and the lamp, in a light map of their own."""
    if 'rd_brass' not in M:
        materials(M)
    with zone('reading', px=2048, samples=2, gap=3, finish={'kinds': FINISH, 'moves': {}}) as g:
        g['far'] = {'flat': 0.04}      # the table's inlays, the gilding on the cover
        with at(chair_at):
            chair(M)
        with at(table_at):
            book(M, table(M))
        with at(lamp_at):
            reading_lamp(M, E)
