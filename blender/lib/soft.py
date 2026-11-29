"""Shapes for soft and turned pieces (cloth, leaves, pots, cables): lofts through rings, slabs lying on a surface,
tubes along a path, turned profiles. Each marks its object to keep smooth normals in the bake (lib/bake.py join)."""
import math
import bmesh
from mathutils import Vector
from .core import link, P


def smooth(o):
    for p in o.data.polygons:
        p.use_smooth = True
    o['smooth'] = True
    return o


def catmull(pts, s):
    # Catmull-Rom through `pts` (tuples) at s in 0..len-1.
    i = min(int(s), len(pts) - 2)
    t = s - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
    return tuple(0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3)
                 for a, b, c, d in zip(p0, p1, p2, p3))


def ramp(x, a, b):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _finish(bm, name, mats, kind='baked'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mats[0], kind)
    for m in mats[1:]:
        o.data.materials.append(m)
    return smooth(o)


def shell(name, rings, mats, thick, mat_of=None):
    # Closed rings (top first) as cloth `thick` deep, open at both ends with rims, so a look into a neck, a cuff or up
    # a hem finds the inside of the cloth and never the wall behind it.
    bm = bmesh.new()
    n = len(rings[0])
    outer = [[bm.verts.new(P(p)) for p in r] for r in rings]
    inner = []
    for r in rings:
        c = sum((Vector(p) for p in r), Vector()) / len(r)
        inner.append([bm.verts.new(P(Vector(p) + (c - Vector(p)).normalized() * thick)) for p in r])

    def quad(a, b, c, d, mi):
        bm.faces.new((a, b, c, d)).material_index = mi
    for i in range(len(rings) - 1):
        mi = mat_of(i) if mat_of else 0
        for k in range(n):
            j = (k + 1) % n
            quad(outer[i][k], outer[i + 1][k], outer[i + 1][j], outer[i][j], mi)
            quad(inner[i][j], inner[i + 1][j], inner[i + 1][k], inner[i][k], mi)
    for e in (0, len(rings) - 1):
        mi = mat_of(min(e, len(rings) - 2)) if mat_of else 0
        for k in range(n):
            j = (k + 1) % n
            quad(outer[e][k], outer[e][j], inner[e][j], inner[e][k], mi)
    return _finish(bm, name, mats)


def surface(name, rings, mats, mat_of=None, kind='baked'):
    # Closed rings (top first, each running counterclockwise seen from above) joined into an open skin facing out.
    bm = bmesh.new()
    n = len(rings[0])
    vs = [[bm.verts.new(P(p)) for p in r] for r in rings]
    for i in range(len(vs) - 1):
        mi = mat_of(i) if mat_of else 0
        for k in range(n):
            j = (k + 1) % n
            bm.faces.new((vs[i][k], vs[i + 1][k], vs[i + 1][j], vs[i][j])).material_index = mi
    o = link(name, bm, mats[0], kind)
    for m in mats[1:]:
        o.data.materials.append(m)
    return smooth(o)


def quads(name, quad_list, mat):
    # Loose quads (each four points) welded into one skin.
    bm = bmesh.new()
    for q in quad_list:
        bm.faces.new([bm.verts.new(P(p)) for p in q])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return smooth(link(name, bm, mat))


def solid(name, rings, mats, mat_of=None):
    # Closed rings joined into one closed body, its two end rings capped.
    bm = bmesh.new()
    n = len(rings[0])
    vs = [[bm.verts.new(P(p)) for p in r] for r in rings]
    for i in range(len(vs) - 1):
        mi = mat_of(i) if mat_of else 0
        for k in range(n):
            j = (k + 1) % n
            bm.faces.new((vs[i][k], vs[i + 1][k], vs[i + 1][j], vs[i][j])).material_index = mi
    bm.faces.new(vs[0]).material_index = mat_of(0) if mat_of else 0
    bm.faces.new(vs[-1]).material_index = mat_of(len(vs) - 2) if mat_of else 0
    return _finish(bm, name, mats)


def slab(name, grid, mat, thick, out, kind='baked'):
    # A patch lying on a surface: `grid` rows of points on its face, `out(p)` the outward direction there; the slab is
    # `thick` deep behind the face (a number, or a function of the point) and closed all round.
    bm = bmesh.new()
    depth = thick if callable(thick) else (lambda p: thick)
    top = [[bm.verts.new(P(p)) for p in row] for row in grid]
    bot = [[bm.verts.new(P(Vector(p) - out(p) * depth(p))) for p in row] for row in grid]
    R, C = len(grid), len(grid[0])
    for i in range(R - 1):
        for k in range(C - 1):
            bm.faces.new((top[i][k], top[i + 1][k], top[i + 1][k + 1], top[i][k + 1]))
            bm.faces.new((bot[i][k + 1], bot[i + 1][k + 1], bot[i + 1][k], bot[i][k]))
    ring = [(0, k) for k in range(C)] + [(i, C - 1) for i in range(1, R)] + [(R - 1, k) for k in range(C - 2, -1, -1)] + [(i, 0) for i in range(R - 2, 0, -1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        bm.faces.new((top[a[0]][a[1]], bot[a[0]][a[1]], bot[b[0]][b[1]], top[b[0]][b[1]]))
    return _finish(bm, name, [mat], kind)


def sweep(name, pts, radius, mat, n=12, flat=1.0, cap=True):
    # A soft tube along a path, its radius a function of 0..1, its ends closed.
    bm = bmesh.new()
    rings = []
    for i, p in enumerate(pts):
        a, b = Vector(pts[max(0, i - 1)]), Vector(pts[min(len(pts) - 1, i + 1)])
        t = (b - a).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))
        x = t.cross(up).normalized()
        y = t.cross(x)
        r = radius(i / (len(pts) - 1))
        rings.append([bm.verts.new(P(Vector(p) + (x * math.cos(2 * math.pi * k / n) + y * flat * math.sin(2 * math.pi * k / n)) * r)) for k in range(n)])
    for i in range(len(rings) - 1):
        for k in range(n):
            bm.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][(k + 1) % n], rings[i][(k + 1) % n]))
    if cap:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return _finish(bm, name, [mat])


def lathe(name, profile, centre, mats, seg=48, mat_of=None):
    # A profile of (radius, height) turned round a vertical axis through `centre`. Faces point the way the profile
    # turns: up a wall faces out, across a top toward the axis faces up, down an inside wall faces in.
    bm = bmesh.new()
    cx, cy, cz = centre
    rings = [[bm.verts.new(P((cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg), cz + z))) for k in range(seg)]
             for r, z in profile]
    for i in range(len(rings) - 1):
        mi = mat_of(i) if mat_of else 0
        for k in range(seg):
            j = (k + 1) % seg
            bm.faces.new((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k])).material_index = mi
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    o = link(name, bm, mats[0])
    for m in mats[1:]:
        o.data.materials.append(m)
    return smooth(o)
