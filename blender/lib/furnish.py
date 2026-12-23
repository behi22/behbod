"""Shapes for upholstered and turned furniture: cushions lofted through rounded rectangles (crowned, piped), welt
cords, tapered rods, turned profiles, bevelled boxes in a piece's own axes, closed bags and holed boards. Soft pieces
keep smooth normals in the bake (lib/soft.py smooth)."""
import math
import bmesh
from mathutils import Vector, Matrix
from .core import link, P
from . import soft

UP = Vector((0, 0, 1))


def basis(x, y, z):
    # Columns: where a piece's own x, y and z axes point in the room.
    return Matrix((x, y, z)).transposed()


def bands(c1, c2, scale, axis='Z'):
    # Fine bands (sisal rope wraps, knit rows), drawn along one object axis.
    def build(nt, b):
        n = nt.nodes
        tc = n.new('ShaderNodeTexCoord')
        wv = n.new('ShaderNodeTexWave')
        wv.wave_type = 'BANDS'
        wv.bands_direction = axis
        wv.inputs['Scale'].default_value = scale
        wv.inputs['Distortion'].default_value = 1.5
        ramp = n.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color = (*c2, 1)
        ramp.color_ramp.elements[1].color = (*c1, 1)
        nt.links.new(tc.outputs['Object'], wv.inputs['Vector'])
        nt.links.new(wv.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.95
    return build


def frame(origin, v_dir):
    # A piece's own axes: u across it, v from its front to its back, w up. Returns a function local -> room.
    v = Vector(v_dir).normalized()
    u = v.cross(UP)
    o = Vector(origin)
    B = Matrix((u, v, UP)).transposed()
    return (lambda a, b, c: o + u * a + v * b + UP * c), B


def _rr(a, b, rc, ns_x, ns_y, nc):
    # A rounded rectangle's outline, counterclockwise, the same number of points whatever its size.
    a, b = max(a, 1e-4), max(b, 1e-4)
    rc = max(1e-4, min(rc, a, b))
    cx, cy = a - rc, b - rc
    pts = []
    corners = ((cx, cy, 0), (-cx, cy, 90), (-cx, -cy, 180), (cx, -cy, 270))
    edges = ((ns_x, (cx, b), (-cx, b)), (ns_y, (-a, cy), (-a, -cy)), (ns_x, (-cx, -b), (cx, -b)), (ns_y, (a, -cy), (a, cy)))
    for i, (ox, oy, a0) in enumerate(corners):
        for k in range(nc + 1):
            t = math.radians(a0 + 90 * k / nc)
            pts.append((ox + rc * math.cos(t), oy + rc * math.sin(t)))
        n, p0, p1 = edges[i]
        for k in range(1, n):
            f = k / n
            pts.append((p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f))
    return pts


def cushion(name, size, centre, mat, basis=None, rc=0.04, re=0.03, crown=0.012, belly=0.004, pinch=0.0, step=0.2, nc=6,
            kind='baked', seams=('top',), dome=0.0):
    """A stuffed piece lofted through rounded rectangles: size (x, y, thickness z) in its own axes, rounded corners
    (rc, seen from above) and edges (re), a crowned top (dome rounds its contours, for pillows), pinch draws the corners
    in. Returns the object and its seam loops ('top', 'bottom': the welts' lines) in room space."""
    a, b, h = size[0] / 2, size[1] / 2, size[2] / 2
    re = min(re, h * 0.98)
    ns_x = max(1, round(2 * max(a - rc, 0) / step))
    ns_y = max(1, round(2 * max(b - rc, 0) / step))
    dmax = min(a, b) * 0.92
    cf = lambda d: 1 - (1 - max(0.0, min(1.0, (d - re) / max(dmax - re, 1e-4)))) ** 2
    prof, seam_at = [], {}
    nr = 2
    for k in range(nr + 1):
        th = math.pi / 2 * k / nr
        prof.append((re - re * math.sin(th), -h + re - re * math.cos(th)))
        if k == 1:
            seam_at['bottom'] = len(prof) - 1
    if h - re > 0.02 and belly:
        prof.append((-belly, 0.0))
    for k in range(nr + 1):
        th = math.pi / 2 * k / nr
        prof.append((re - re * math.cos(th), h - re + re * math.sin(th)))
        if k == 1:
            seam_at['top'] = len(prof) - 1
    if crown:
        for t in (0.45, 1.0):
            d = re + (dmax - re) * t
            prof.append((d, h + crown * cf(d)))
    R = basis if basis is not None else Matrix.Identity(3)
    c = Vector(centre)
    bm = bmesh.new()
    rings = []
    for d, z in prof:
        ring = []
        rcd = rc - d if d <= re else rc + (min(a, b) - d - rc) * cf(d) ** 1.5 * dome
        for x, y in _rr(a - d, b - d, rcd, ns_x, ns_y, nc):
            zz = z
            if pinch:
                q = (abs(x) / a) ** 3 * (abs(y) / b) ** 3
                zz = z * (1 - pinch * q)
            ring.append(bm.verts.new(P(c + R @ Vector((x, y, zz)))))
        rings.append(ring)
    n = len(rings[0])
    for i in range(len(rings) - 1):
        for k in range(n):
            j = (k + 1) % n
            bm.faces.new((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    loops = {s: [Vector(v.co) for v in rings[seam_at[s]]] for s in seams if s in seam_at}
    o = link(name, bm, mat, kind)
    return soft.smooth(o), loops


def cord(name, pts, r, mat, seg=4, closed=True, kind='baked', side=None):
    # Piping or a cable along a loop of room points (already offset), smooth.
    bm = bmesh.new()
    n = len(pts)
    rings, x, was = [], None, None
    ends = [(pts[(i - 1) % n], pts[(i + 1) % n]) if closed else (pts[max(0, i - 1)], pts[min(n - 1, i + 1)]) for i in range(n)]
    along = [(Vector(b) - Vector(a)).normalized() for a, b in ends]
    upright = any(abs(t.z) >= 0.9 for t in along)
    for p, t in zip(pts, along):
        if side is not None:
            x = Vector(side)
        elif x is None or not upright:
            x = t.cross(UP if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        else:
            # Turned on from the ring before: chosen anew it flips where a cord turns upright, and pinches it shut.
            x.rotate(was.rotation_difference(t))
        was = t
        y = t.cross(x).normalized()
        rings.append([bm.verts.new(Vector(p) + (x * math.cos(2 * math.pi * k / seg) + y * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    m = n if closed else n - 1
    for i in range(m):
        A, B = rings[i], rings[(i + 1) % n]
        for k in range(seg):
            bm.faces.new((A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]))
    if not closed:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return soft.smooth(link(name, bm, mat, kind))


def pipe_seam(name, loop, r, mat, push=0.0):
    # A welt along a cushion seam, pushed out from the loop's centre by about its own radius so it sits on the cloth;
    # round (eight sides), so it unwraps as one strip and bakes evenly instead of face by face.
    c = sum(loop, Vector()) / len(loop)
    push = max(push, r * 0.9)
    pts = [p + (p - c).normalized() * push for p in loop]
    return cord(name, pts, r, mat, seg=8)


def rod(name, p0, p1, r0, r1, mat, seg=10, smooth=True, square=False, kind='baked'):
    """A tapered rod from p0 (radius r0) to p1 (radius r1): legs, poles, posts."""
    p0, p1 = Vector(p0), Vector(p1)
    L = (p1 - p0).length
    bm = bmesh.new()
    s = 4 if square else seg
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=s, radius1=r0 * (1.414 if square else 1), radius2=r1 * (1.414 if square else 1), depth=L)
    if square:
        bmesh.ops.rotate(bm, cent=Vector(), matrix=Matrix.Rotation(math.pi / 4, 3, 'Z'), verts=bm.verts)
    q = UP.rotation_difference((p1 - p0).normalized())
    bmesh.ops.rotate(bm, cent=Vector(), matrix=q.to_matrix(), verts=bm.verts)
    bmesh.ops.translate(bm, vec=P((p0 + p1) / 2), verts=bm.verts)
    o = link(name, bm, mat, kind)
    if smooth and not square:
        # Smooth sides, flat caps.
        for f in o.data.polygons:
            f.use_smooth = len(f.vertices) == 4
        o['smooth'] = True
    return o


def turned(name, profile, centre, mat, seg=24, kind='baked', flat=False):
    # A profile of (radius, height) turned about a vertical axis (lamp bases, poufs, pots, shades). Give hollow pieces
    # a profile that runs up the outside and back down the inside, so the piece is closed and its normals point out.
    bm = bmesh.new()
    cx, cy, cz = centre
    rings = [[bm.verts.new(P((cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg), cz + z))) for k in range(seg)]
             for r, z in profile]
    for i in range(len(rings) - 1):
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    for f in [f for f in bm.faces if f.calc_area() < 1e-12]:
        bm.faces.remove(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mat, kind)
    return o if flat else soft.smooth(o)


def rbox(name, size, centre, mat, basis=None, bevel=0.0, seg=None, kind='baked', sharp=()):
    # A hard box (wood, metal) in a piece's own axes, edges bevelled; flat shaded as the bake keeps hard pieces. Edges in
    # sharp stay square, each named by the sides it lies on: (1, 0, -1) is the +x face's bottom edge, along y.
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel:
        # Small bevels as one chamfer: two segments there cost faces the bake cannot show.
        seg = seg or (1 if bevel <= 0.006 else 2)
        side = lambda e: tuple(0 if abs(c) < 1e-9 else int(math.copysign(1, c)) for c in (e.verts[0].co + e.verts[1].co) / 2)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if side(e) not in sharp], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    if basis is not None:
        bmesh.ops.rotate(bm, cent=Vector(), matrix=basis, verts=bm.verts)
    bmesh.ops.translate(bm, vec=P(Vector(centre)), verts=bm.verts)
    return link(name, bm, mat, kind)


def ring_pts(c, r, z, n=48, a0=0.0, rx=None, ry=None):
    rx, ry = rx or r, ry or r
    return [Vector((c[0] + rx * math.cos(a0 + 2 * math.pi * k / n), c[1] + ry * math.sin(a0 + 2 * math.pi * k / n), z)) for k in range(n)]


def grid_surface(name, fn, nu, nv, mat, thick=0.0, closed_u=False, kind='baked'):
    """A surface from fn(u, v) -> room point for u, v in 0..1 (nu x nv quads); with thick, a closed slab behind it."""
    bm = bmesh.new()
    cols = nu if closed_u else nu + 1
    top = [[bm.verts.new(P(fn(i / nu, j / nv))) for i in range(cols)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu):
            i2 = (i + 1) % cols
            bm.faces.new((top[j][i], top[j][i2], top[j + 1][i2], top[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if thick:
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    return soft.smooth(link(name, bm, mat, kind))


def bag(name, prof_fn, nu, nv, mat):
    # A closed bag from prof_fn(theta, s) -> room point, s 0 bottom centre .. 1 top centre.
    bm = bmesh.new()
    bot = bm.verts.new(P(prof_fn(0.0, 0.0)))
    rings = [[bm.verts.new(P(prof_fn(2 * math.pi * i / nu, j / nv))) for i in range(nu)] for j in range(1, nv)]
    # The top centre: the middle of the last ring (the shape is not round there, so one angle's value would spike).
    top = bm.verts.new(sum((v.co for v in rings[-1]), Vector()) / nu)
    for i in range(nu):
        i2 = (i + 1) % nu
        bm.faces.new((bot, rings[0][i2], rings[0][i]))
        bm.faces.new((top, rings[-1][i], rings[-1][i2]))
        for j in range(len(rings) - 1):
            bm.faces.new((rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return soft.smooth(link(name, bm, mat))


def pleated(name, base, r0, r1, h, folds, mat):
    # A pleated shade: its radius rises and falls round the rim, closed with an inner skin.
    n = folds * 2
    bm = bmesh.new()
    rings = []
    for (r, z, k) in ((r0, 0.0, 1.0), (r1, h, 1.0), (r1 - 0.004, h, 0.985), (r0 - 0.004, 0.0, 0.985)):
        rings.append([bm.verts.new(P(base + Vector(((r * (1 + 0.035 * (i % 2)) * k) * math.cos(2 * math.pi * i / n), (r * (1 + 0.035 * (i % 2)) * k) * math.sin(2 * math.pi * i / n), z)))) for i in range(n)])
    for a in range(4):
        A, B = rings[a], rings[(a + 1) % 4]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((A[i], A[j], B[j], B[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def holed_panel(name, w, h, r, t, centre, B, mat, seg=24, hole=(0.0, 0.0)):
    # A board w x h, t thick, with a round hole of radius r: an opening for a den.
    bm = bmesh.new()
    hx, hy = hole
    # The outline steps round in angle, so its point nearest each corner goes onto the corner, or the corners are cut off.
    corner = {round(math.atan2(sy * h, sx * w) % (2 * math.pi) / (2 * math.pi) * seg) % seg: (sx * w / 2, sy * h / 2) for sx in (-1, 1) for sy in (-1, 1)}
    faces = []
    for side in (-1, 1):
        ring_in, ring_out = [], []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            ca, sa = math.cos(a), math.sin(a)
            ring_in.append(Vector((hx + r * ca, hy + r * sa, side * t / 2)))
            m = max(abs(ca) / (w / 2), abs(sa) / (h / 2))
            ox, oy = corner.get(k, (ca / m, sa / m))
            ring_out.append(Vector((ox, oy, side * t / 2)))
        faces.append((ring_in, ring_out))
    vs = [[[bm.verts.new(P(Vector(centre) + B @ p)) for p in ring] for ring in pair] for pair in faces]
    for s in range(2):
        rin, rout = vs[s]
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((rin[k], rin[j], rout[j], rout[k]))
    for which in range(2):
        a, b = vs[0][which], vs[1][which]
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((a[k], a[j], b[j], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)
