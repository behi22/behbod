"""Shapes for the pieces grown along paths and surfaces: lofts through rings, turned profiles with a shaped cross-section,
tapered tubes along a path, leaves, cloth laid onto other pieces, and the ray and overlap tests that place them."""
import math, random
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from .core import link, P, GROUPS
from . import soft

UP = Vector((0, 0, 1))


def charts(bm):
    # The two layers of a mesh that brings its own light map charts (metres, laid flat): bake.join keeps these faces'
    # charts whole, where unwrapping by angle would cut a small round piece into scraps that show as patches.
    return bm.loops.layers.uv.new('Chart'), bm.faces.layers.int.new('charted')


def loft(name, rings, mat, cap0=False, cap1=False, closed_u=True, closed_v=False, smooth=True, kind='baked', chart=False):
    """Quads between consecutive rings (lists of room points). closed_u joins each ring's ends, closed_v joins the last
    ring to the first (a torus). Caps close the first and last ring. `chart`: unrolled in one piece in the light map."""
    bm = bmesh.new()
    if chart:
        uv, mark = charts(bm)
        run = lambda pts: [sum((Vector(b) - Vector(a)).length for a, b in zip(pts[:i], pts[1:i + 1])) for i in range(len(pts))]
        across, along = run(list(rings[0]) + [rings[0][0]]), run([sum((Vector(p) for p in r), Vector()) / len(r) for r in list(rings) + [rings[0]]])
    vs = [[bm.verts.new(P(p)) for p in r] for r in rings]
    n = len(vs[0])
    m = len(vs) if closed_v else len(vs) - 1
    for i in range(m):
        A, B = vs[i], vs[(i + 1) % len(vs)]
        for k in range(n if closed_u else n - 1):
            j = (k + 1) % n
            try:
                f = bm.faces.new((A[k], A[j], B[j], B[k]))
            except ValueError:
                continue
            if chart:
                f[mark] = 1
                for l, (u, v) in zip(f.loops, ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1))):
                    l[uv].uv = across[u], along[v]
    if cap0:
        bm.faces.new(vs[0][::-1])
    if cap1:
        bm.faces.new(vs[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
    for f in [f for f in bm.faces if f.calc_area() < 1e-12]:
        bm.faces.remove(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mat, kind)
    return soft.smooth(o) if smooth else o


def circle(t):
    return math.cos(t), math.sin(t)


def fluted(n, depth):
    # A cross-section with n rounded flutes `depth` deep (a radiator valve's grip).
    def f(t):
        k = 1 - depth * (0.5 - 0.5 * math.cos(n * t)) ** 0.6
        return k * math.cos(t), k * math.sin(t)
    return f


def lathe(name, profile, centre, mat, seg=32, shape=circle, smooth=True, kind='baked'):
    """A profile of (r, z) swept round a vertical axis through `centre`, its cross-section given by shape(t)."""
    cx, cy, cz = centre
    dirs = [shape(2 * math.pi * k / seg) for k in range(seg)]
    return loft(name, [[Vector((cx + r * dx, cy + r * dy, cz + z)) for dx, dy in dirs] for r, z in profile], mat, smooth=smooth, kind=kind)


def frames(pts):
    """Parallel-transport frames along a path: (tangent, x, y) per point, without twist."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    ts = [(pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized() for i in range(n)]
    x = ts[0].cross(UP if abs(ts[0].dot(UP)) < 0.9 else Vector((1, 0, 0))).normalized()
    out = []
    for i in range(n):
        if i:
            x = ts[i - 1].rotation_difference(ts[i]) @ x
            x = (x - ts[i] * x.dot(ts[i])).normalized()
        out.append((ts[i], x, ts[i].cross(x).normalized()))
    return out


def tube_path(name, pts, radii, mat, seg=10, cap0=True, cap1=True, kind='baked', chart=False):
    """A tube along a path with a radius per point, its ends closed."""
    rings = []
    for p, r, (_, x, y) in zip(pts, radii, frames(pts)):
        rings.append([Vector(p) + (x * math.cos(2 * math.pi * k / seg) + y * math.sin(2 * math.pi * k / seg)) * r for k in range(seg)])
    return loft(name, rings, mat, cap0=cap0, cap1=cap1, kind=kind, chart=chart)


def piped(name, loop, outs, r, mat):
    """Piping along a closed loop of room points, `outs` the way out of the seam at each: the part of the cord that
    shows, 145 degrees either side of straight out, the rest sunk in the piece it edges."""
    ang = [math.radians(145 * (k / 4 - 1)) for k in range(9)]
    return loft(name, [[Vector(p) + (Vector(o) * math.cos(a) + UP * math.sin(a)) * r for a in ang] for p, o in zip(loop, outs)], mat, closed_u=False, closed_v=True, chart=True)


def sheet(name, grid, mat, thick=0.0, mat_of=None, extra=(), smooth=True, kind='baked'):
    """A surface from a grid of room points [row][col]; thick solidifies it into a closed slab. mat_of(row, col) gives a
    face's material slot."""
    bm = bmesh.new()
    vs = [[bm.verts.new(P(p)) for p in row] for row in grid]
    for j in range(len(vs) - 1):
        for i in range(len(vs[0]) - 1):
            try:
                f = bm.faces.new((vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i]))
                if mat_of:
                    f.material_index = mat_of(j, i)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
    for f in [f for f in bm.faces if f.calc_area() < 1e-12]:
        bm.faces.remove(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if thick:
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=thick)
    o = link(name, bm, mat, kind)
    for m in extra:
        o.data.materials.append(m)
    return soft.smooth(o) if smooth else o


def leaf(name, base, fwd, up, L, W, mat, vein=None, fold=0.25, droop=0.5, twist=0.0, nv=10, thick=0.0022, wave=0.0, seed=0):
    """A paddle leaf from `base` along `fwd`, its face toward `up`: a midrib fold (the two halves rise by `fold` of their
    width), bending down along its length by `droop` radians, a twist, a wavy margin; the midrib in `vein`."""
    f = Vector(fwd).normalized()
    s = f.cross(Vector(up)).normalized()
    n = s.cross(f).normalized()
    us = [-1.0, -0.62, -0.28, -0.07, 0.07, 0.28, 0.62, 1.0]
    ph = random.Random(seed).uniform(0, 6.28)
    rows = []
    c = Vector(base)
    for j in range(nv + 1):
        v = j / nv
        if j:
            a = droop * (v - 0.5 / nv)
            c = c + (f * math.cos(a) - n * math.sin(a)) * (L / nv)
        # Never quite a point: faces with no room in the light map are black there.
        hw = max(0.003, W / 2 * max(0.0, math.sin(math.pi * v)) ** 0.62 * (1 + wave * math.sin(9 * math.pi * v + ph)))
        a = droop * v
        fv = f * math.cos(a) - n * math.sin(a)
        nv_ = s.cross(fv).normalized()
        sv = s * math.cos(twist * v) + nv_ * math.sin(twist * v)
        nn = sv.cross(fv).normalized()
        rows.append([c + sv * (u * hw) + nn * (fold * abs(u) * hw * (1 - 0.4 * v)) for u in us])
    if vein is None:
        return sheet(name, rows, mat, thick=thick)
    return sheet(name, rows, mat, thick=thick, mat_of=lambda j, i: 1 if i == 3 else 0, extra=[vein])


def bvh_of(objs):
    vs, polys = [], []
    for o in objs:
        mw = o.matrix_world
        base = len(vs)
        vs += [mw @ v.co for v in o.data.vertices]
        polys += [[base + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(vs, polys)


def rest_z(tree, pts_xy, z_from=2.0):
    # The highest surface of `tree` under a set of (x, y) points.
    top = -1.0
    for x, y in pts_xy:
        h = tree.ray_cast(Vector((x, y, z_from)), Vector((0, 0, -1)))
        if h[0] is not None:
            top = max(top, h[0].z)
    return top


def drape(name, uv_fn, nu, nv, onto, mat, lift=0.006, thick=0.004, folds=None, bridge=0.018):
    """Cloth laid on other pieces: uv_fn(u, v) -> (x, y) in the room; each point drops straight down onto `onto` (a BVH)
    and rests on the highest thing within `bridge` of it (cloth spans a crease, it does not sink into it), `lift` off
    it along the surface's normal, plus folds(u, v) -> extra lift (always up)."""
    ring = [(0.0, 0.0)] + [(bridge * math.cos(2 * math.pi * k / 8), bridge * math.sin(2 * math.pi * k / 8)) for k in range(8)] + \
           [(bridge * 0.5 * math.cos(2 * math.pi * k / 6), bridge * 0.5 * math.sin(2 * math.pi * k / 6)) for k in range(6)]
    rows = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            x, y = uv_fn(i / nu, j / nv)
            best = None
            for dx, dy in ring:
                h = onto.ray_cast(Vector((x + dx, y + dy, 2.0)), Vector((0, 0, -1)))
                if h[0] is not None and (best is None or h[0].z > best[0].z):
                    best = h
            if best is None:
                p, nrm = Vector((x, y, 0.0)), UP
            else:
                p, nrm = Vector((x, y, best[0].z)), best[1]
                nrm = ((-nrm if nrm.z < 0 else nrm) + UP).normalized()
            row.append(p + nrm * (lift + thick) + UP * (folds(i / nu, j / nv) if folds else 0.0))
        rows.append(row)
    return sheet(name, rows, mat, thick=thick)


def clear_of(o, others):
    # Whether `o` runs into none of `others` (BVHs).
    t = bvh_of([o])
    return not any(t.overlap(q) for q in others)


def drop(o):
    # Take back a piece that did not fit.
    for g in GROUPS.values():
        for k in ('baked', 'emit', 'glass'):
            if o in g[k]:
                g[k].remove(o)
    bpy.data.objects.remove(o)
