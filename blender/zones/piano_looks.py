"""Three looks for the piano and its bench, to choose from: `piano=a` (gloss black concert grand), `b` (walnut with Persian
work) or `c` (white shell, clear lid) on the build's command line; `pianolamp=`, `pianopages=` and `pianothing=` 1 to 3 choose
what stands on it. Without `piano=` the house is built as it stands today.

Measures are from the piano's middle on the dais: x to the right of whoever plays, y away from them, z up. The keys, the seat and
the open pages stay where he sits and plays today (lib/sitposes.py, web/src/pure/sheet.js: DESK)."""
import math
import sys
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from lib import cad
from lib.core import at, link, node_mat, principled, GROUPS, P

arg = lambda k, ok: next((a.split('=')[1].lower() for a in sys.argv if a.startswith(k + '=')), ok)
LOOK = arg('piano', None)
if LOOK not in (None, 'a', 'b', 'c'):
    raise SystemExit(f'piano={LOOK}: there is a, b and c')

KEY_W, KEY_F, KEY_N, KEY_B = 1.36 / 52, -1.04, -0.967, -0.8748     # a white key's room, its front, where it narrows, the back
WHITE, BLACK, DIP = 0.7625, 0.782, 0.010
SHARP = {1: -0.10, 3: 0.10, 6: -0.13, 8: 0.0, 10: 0.13}            # how far each black key stands from between its two whites
HALF, T, TOP, LOW, FRONT = 0.745, 0.049, 0.98, 0.635, -1.055       # the case: half its width, its wall, its top, its foot, its arms' ends
IN = HALF - T
BENDS = [(0.745, -0.75), (0.745, -0.42), (0.728, -0.24), (0.66, -0.07), (0.52, 0.08), (0.385, 0.22), (0.285, 0.38), (0.22, 0.55), (0.172, 0.70),
         (0.10, 0.84), (-0.03, 0.955), (-0.20, 1.015), (-0.38, 1.03), (-0.55, 0.995), (-0.67, 0.90), (-0.73, 0.76), (-0.745, 0.58), (-0.745, 0.30)]
SHELF, IRON, FOLD, AXIS = 0.8115, 0.845, -0.50, (-0.755, 0.9825)   # the pages' shelf, the iron frame's top, where the lid folds, its hinge
PAGE, UP, OUT = Vector((0, -0.7562, 0.9603)), Vector((0, 0.2079, 0.9781)), Vector((0, -0.9781, 0.2079))   # the open pages' middle, up them, toward him


# ---------- shapes ----------
def finish(o, angle=34):
    # A piece small or flat enough keeps flat faces; a curved one shades round, its flat faces flat.
    cad.smooth(o, angle)
    o['smooth'] = True
    return o


def keep(o, kind='baked'):
    GROUPS['piano'][kind].append(o)
    return o


def skin(name, rings, mats, of=None, caps=(True, True), angle=34, kind='baked', to=None):
    """Quads through a stack of rings; `of(ring, side)` picks a face's material, `to(ring, point)` its place in a drawn picture."""
    bm = bmesh.new()
    mats = mats if isinstance(mats, (list, tuple)) else [mats]
    lay = bm.verts.layers.float_vector.new('drawn') if to else None
    vs = [[bm.verts.new(P(p)) for p in r] for r in rings]
    if to:
        for i, r in enumerate(vs):
            for k, v in enumerate(r):
                v[lay] = (*to(i, k), 0)
    n = len(vs[0])
    for i in range(len(vs) - 1):
        for k in range(n):
            j = (k + 1) % n
            f = bm.faces.new((vs[i][k], vs[i][j], vs[i + 1][j], vs[i + 1][k]))
            f.material_index = of(i, k) if of else 0
    for r, on, i in ((vs[0][::-1], caps[0], 0), (vs[-1], caps[1], len(vs) - 1)):
        if on:
            bm.faces.new(r).material_index = of(i, -1) if of else 0
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-7)
    for f in [f for f in bm.faces if f.calc_area() < 1e-11]:
        bm.faces.remove(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mats[0], kind)
    for m in mats[1:]:
        o.data.materials.append(m)
    return finish(o, angle) if angle else o


def inset(poly, d):
    """An outline (counterclockwise) moved in by `d`, its corners kept."""
    out, n = [], len(poly)
    for i in range(n):
        a, b, c = (Vector(poly[(i + j) % n][:2]) for j in (-1, 0, 1))
        e, f = (b - a).normalized(), (c - b).normalized()
        n0, n1 = Vector((-e.y, e.x)), Vector((-f.y, f.x))
        out.append(tuple(b + (n0 + n1) * d / max(0.25, 1 + n0.dot(n1))))
    return out


def slab(name, poly, z0, z1, mats, r=0.002, top=0, side=0, under=0, seg=2, base=True, angle=34, kind='baked', drawn=False):
    """A flat outline with thickness and rounded edges."""
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, [*poly[1:], poly[0]])) < 0:
        poly = poly[::-1]
    ring = lambda d, z: [(x, y, z) for x, y in (inset(poly, d) if d else poly)]
    arc = [math.pi / 2 * k / seg for k in range(seg + 1)]
    rings = ([ring(r - r * math.sin(t), z0 + r - r * math.cos(t)) for t in arc] if base else [ring(0, z0)]) + [ring(r - r * math.cos(t), z1 - r + r * math.sin(t)) for t in arc]
    last = len(rings) - 1
    of = lambda i, k: (under if i == 0 else top) if k < 0 else under if base and i < seg else top if i >= last - seg else side
    return skin(name, rings, mats, of, caps=(base, True), angle=angle, kind=kind, to=(lambda i, k: rings[i][k][:2]) if drawn else None)


def block(name, x, y, z, mat, r=0.0015, kind='baked', base=True):
    """A box from its three spans, its edges broken."""
    return slab(name, [(x[0], y[0]), (x[1], y[0]), (x[1], y[1]), (x[0], y[1])], z[0], z[1], mat, r=r, seg=1, base=base, kind=kind)


def along(name, prof, x0, x1, mat, angle=34, kind='baked'):
    """A side view (y, z), going round once, run across from x0 to x1."""
    return skin(name, [[(x, y, z) for y, z in prof] for x in (x0, x1)], mat, angle=angle, kind=kind)


def round_(name, prof, c, mats, seg=24, of=None, shape=None, caps=(True, True), kind='baked', axis='Z', angle=34):
    """A profile of (radius, height) turned about an axis through `c`; `shape(t, i)` makes ring i a flower or a star."""
    k = shape or (lambda t, i: 1.0)
    turn = {'Z': lambda x, y, z: (x, y, z), 'X': lambda x, y, z: (z, x, y), 'Y': lambda x, y, z: (y, z, x)}[axis]
    rings = [[Vector(c) + Vector(turn(r * k(t, i) * math.cos(t), r * k(t, i) * math.sin(t), h)) for t in (2 * math.pi * j / seg for j in range(seg))] for i, (r, h) in enumerate(prof)]
    return skin(name, rings, mats, of, caps=caps, kind=kind, angle=angle)


def spline(keys, n):
    """`n` steps between each two of the keys, smoothly."""
    keys, out = [Vector(k) for k in keys], []
    for i in range(len(keys) - 1):
        a, b, c, d = keys[max(0, i - 1)], keys[i], keys[i + 1], keys[min(len(keys) - 1, i + 2)]
        for j in range(n):
            t = j / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [keys[-1]]


def pipe(name, pts, r, mat, seg=10, caps=(True, True), kind='baked', angle=50):
    """A tube along a path, `r` one radius or one for each point."""
    pts = [Vector(p) for p in pts]
    x, rings, was = None, [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
        x = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized() if x is None else was.rotation_difference(t) @ x
        was, y, q = t, t.cross(x), r[i] if isinstance(r, (list, tuple)) else r
        rings.append([p + (x * math.cos(a) + y * math.sin(a)) * q for a in (2 * math.pi * k / seg for k in range(seg))])
    return skin(name, rings, mat, caps=caps, kind=kind, angle=angle)


def moved(o, M):
    """A finished piece turned about the piano's own axes."""
    off = Matrix.Translation(P((0, 0, 0)))
    o.data.transform(off @ M @ off.inverted())
    return o


def words(name, s, size, mat, M, font='BOD_R.TTF', depth=0.0004, fine=2):
    """Raised letters, set by `M` from lying flat with their middle at 0."""
    cu = bpy.data.curves.new(name, 'FONT')
    try:
        cu.font = bpy.data.fonts.load('C:/Windows/Fonts/' + font, check_existing=True)
    except RuntimeError:
        pass
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y, cu.resolution_u = s, size, depth / 2, 'CENTER', 'CENTER', fine
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    me.transform(Matrix.Translation(P((0, 0, 0))) @ M @ Matrix.Translation((0, 0, depth / 2)))
    me.materials.clear()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return keep(o)


on_page = lambda a, b, c: PAGE + Vector((a, 0, 0)) + UP * b + OUT * c      # across, up and toward him from the open pages' middle
PAGES = Matrix((Vector((1, 0, 0)), UP, OUT)).transposed().to_4x4()
PAGES.translation = PAGE
STAND = Matrix.Rotation(math.pi / 2, 4, 'X')                         # what was drawn lying stands up, facing him


def leaning(name, poly, c0, c1, mats, r=0.0015, seg=1, kind='baked', drawn=False, **kw):
    """A flat outline (across, up) standing in the pages' plane, from `c0` to `c1` toward him."""
    return moved(slab(name, poly, c0, c1, mats, r=r, seg=seg, kind=kind, drawn=drawn, **kw), PAGES)


# ---------- the case's outline ----------
def outline():
    """Round the case from the right arm's end to the left one's: points, ways out, and how far along each is."""
    arm = [-1.055, -1.052, -1.045, -1.035, -1.02, -1.0, -0.975, -0.95, -0.925, -0.90, -0.875, -0.85, -0.825, -0.80, -0.62]
    fine = [Vector((HALF, y)) for y in arm] + [p for p in spline([Vector(b) for b in BENDS], 24)[24:]] + [Vector((-HALF, y)) for y in arm[::-1]]
    pts, last = [fine[0]], None
    for i in range(1, len(fine) - 1):
        d0, d1 = fine[i] - pts[-1], fine[i + 1] - fine[i]
        if d1.length < 1e-6 or d0.length < 1e-6:
            continue
        way = d1.normalized()
        if last is None or abs(last.angle_signed(way)) > math.radians(4.2) or d0.length > 0.16 or fine[i].y < -0.79:
            pts.append(fine[i])
            last = way
    pts.append(fine[-1])
    nrm, s = [], [0.0]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
        nrm.append(Vector((t.y, -t.x)))
        if i:
            s.append(s[-1] + (p - pts[i - 1]).length)
    return pts, nrm, s


RIM, WAY, ARC = outline()
inner = lambda d: [p - n * d for p, n in zip(RIM, WAY)]


def bay(d, y0):
    """What lies inside the case `d` in from its outside and behind y0, counterclockwise."""
    q = [p for p in inner(d) if p.y > y0 + 1e-4]
    return [tuple(p) for p in [Vector((q[0].x, y0)), *q, Vector((q[-1].x, y0))]]


def span(y, d):
    """From where to where the inside runs at `y`."""
    q, xs = inner(d), []
    for a, b in zip(q, q[1:]):
        if (a.y - y) * (b.y - y) < 0:
            xs.append(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y))
    return min(xs), max(xs)


def ease(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def crest(y):
    """The case's top: level, and down along the arms to beside the keys."""
    h = TOP - 0.150 * ease(-0.80, -0.985, y) - 0.008 * ease(-0.985, -1.055, y)
    k = max(0.0, FRONT + 0.030 - y) / 0.030
    return h - 0.030 * (1 - math.sqrt(max(0.0, 1 - k * k)))


def rim(S):
    r, rings = 0.006, []
    for p, n in zip(RIM, WAY):
        t, b = crest(p.y), LOW + 0.010 * (1 - math.sqrt(max(0.0, 1 - (max(0.0, FRONT + 0.010 - p.y) / 0.010) ** 2)))
        if S.hull:
            # A shell: its side curls in under itself.
            cut = [(-0.105, b), (-0.075, b + 0.002), (-0.045, b + 0.014), (-0.021, b + 0.040), (-0.006, b + 0.082), (0, b + 0.13), (0, t - 0.011), (-0.0035, t - 0.0035), (-0.011, t), (-T + 0.011, t),
                   (-T + 0.0035, t - 0.0035), (-T, t - 0.011), (-T, b + 0.092), (-0.056, b + 0.066), (-0.082, b + 0.030), (-0.105, b + 0.014)]
        else:
            cut = [(-r, b), (-r * 0.3, b + r * 0.3), (0, b + r), (0, t - r), (-r * 0.3, t - r * 0.3), (-r, t), (-T + r, t), (-T + r * 0.3, t - r * 0.3), (-T, t - r), (-T, b + r), (-T + r * 0.3, b + r * 0.3), (-T + r, b)]
        rings.append([(*(p + n * o), z) for o, z in cut])
    side = 11 if S.hull else 8
    inside = lambda i, k: 1 if k == side and 14 <= i < len(RIM) - 15 else 0
    high = [ARC[i] for i in range(len(RIM))]
    skin('piano_rim', rings, [S.case, S.inner], inside, to=lambda i, k: (high[i], rings[i][k][2]))


def band(name, o0, o1, z0, z1, mat, lo=13, r=0.0):
    """A strip along the case's outside, standing out from o0 to o1, from one arm to the other."""
    rings = [[(*(p + n * o), z) for o, z in ((o0, z0), (o1, z0 + r), (o1, z1 - r), (o0, z1))] for p, n in list(zip(RIM, WAY))[lo:len(RIM) - lo]]
    return skin(name, rings, mat, to=lambda i, k: (ARC[i + lo], (z0, z0 + r, z1 - r, z1)[k]))


# ---------- keys ----------
NOTES = range(21, 109)


def keys(S):
    """88 keys, each its own piece, so that each can go down: turned about AXLE, its front falls by DIP."""
    whites, x, blacks = {}, -0.68, {}
    for m in NOTES:
        if m % 12 in SHARP:
            blacks[m] = x + SHARP[m % 12] * KEY_W
        else:
            whites[m] = x
            x += KEY_W
    g, hw = 0.00045, 0.0062
    for m, x in whites.items():
        a, b = x + g, x + KEY_W - g
        lo, hi = blacks.get(m - 1), blacks.get(m + 1)
        a1, b1 = a if lo is None else lo + hw + 0.001, b if hi is None else hi - hw - 0.001
        poly = [(a, KEY_F), (b, KEY_F)] + ([(b, KEY_N), (b1, KEY_N)] if hi is not None else []) + [(b1, -0.862), (a1, -0.862)] + ([(a1, KEY_N), (a, KEY_N)] if lo is not None else [])
        slab(f'piano_key_{m}', poly, WHITE - 0.024, WHITE, S.white, r=0.0007, seg=1, base=False, angle=0)
    for m, x in blacks.items():
        ring = lambda w, y0, z: [(x - w, y0, z), (x + w, y0, z), (x + w, KEY_B, z), (x - w, KEY_B, z)]
        skin(f'piano_key_{m}', [ring(hw, KEY_N + 0.001, WHITE - 0.012), ring(hw, KEY_N + 0.0015, WHITE + 0.002), ring(0.0052, -0.9585, BLACK - 0.0035), ring(0.0045, -0.9545, BLACK - 0.0008), ring(0.0036, -0.9515, BLACK)],
             S.black, caps=(False, True))


AXLE = (-0.640, WHITE - 0.012)
DROP = math.atan(DIP / (AXLE[0] - KEY_F))


def press(notes):
    for m in notes:
        moved(bpy.data.objects[f'piano_key_{m}'], Matrix.Translation((0, *AXLE)) @ Matrix.Rotation(DROP, 4, 'X') @ Matrix.Translation((0, -AXLE[0], -AXLE[1])))


# Where the name stands: flat on the fall's curve, facing up toward him.
NAME = Matrix.Translation((0, -0.8550, 0.80285)) @ Matrix.Rotation(math.radians(30.8), 4, 'X') @ Matrix.Translation((0, 0, 0.0003))


def front(S):
    """What holds the keys: the bed, the slip before them, the cheeks beside them, the fall behind, and the pages' shelf."""
    a = IN - 0.0008
    block('piano_keybed', (-a, a), (-1.0445, -0.556), (0.668, 0.7235), S.bed, r=0.002)
    slab('piano_slip', [(-a, -1.0575), (a, -1.0575), (a, -1.0452), (-a, -1.0452)], 0.6655, 0.7485, S.case, r=0.004)
    for s in (-1, 1):
        slab(f'piano_cheek{s}', [(x, y) for x, y in sorted_box(s * 0.6813, s * a, -1.0445, -0.8705)], 0.7238, 0.7765, S.case, r=0.004)
    slab('piano_name_felt', [(-0.6805, -0.8742), (0.6805, -0.8742), (0.6805, -0.8705), (-0.6805, -0.8705)], WHITE + 0.0006, WHITE + 0.0052, S.felt, r=0.0008, seg=1)
    fall = [(-0.8700, 0.7690)] + [(-0.8700 + 0.030 * (1 - math.cos(t)), 0.7760 + 0.0310 * math.sin(t)) for t in (math.pi / 2 * k / 8 for k in range(9))] + [(-0.8345, 0.8092), (-0.8310, 0.8110), (-0.8265, 0.8112), (-0.8060, 0.8112), (-0.8060, 0.7690)]
    along('piano_fall', fall, -a, a, S.case)
    block('piano_shelf', (-a, a), (-0.8045, -0.5670), (0.7930, SHELF), S.case, r=0.002)
    block('piano_shelf_back', (-a, a), (-0.5665, -0.5560), (0.7930, 0.8560), S.case, r=0.002)
    if S.name:
        words('piano_name', S.name, 0.018, S.brass, NAME)


def sorted_box(x0, x1, y0, y1):
    x0, x1 = min(x0, x1), max(x0, x1)
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


# ---------- the inside ----------
def string_line(n):
    """Note n (1 to 88): where its strings start, which way they run and how far."""
    parts = ((1, 20, -0.655, -0.385, 0.26, 0.21), (21, 43, -0.335, -0.015, -0.16, -0.05), (44, 64, 0.022, 0.318, -0.048, 0.0), (65, 88, 0.355, 0.664, 0.0, 0.016))
    a, b, x0, x1, k0, k1 = next(p for p in parts if p[0] <= n <= p[1])
    u = (n - a) / (b - a)
    long_ = [(1, 1.24), (20.5, 1.19), (21, 1.14), (28, 1.06), (36, 0.96), (43, 0.85), (52, 0.62), (64, 0.36), (76, 0.19), (88, 0.10)]
    L = math.exp(np.interp(n, [q[0] for q in long_], [math.log(q[1]) for q in long_]))
    return x0 + (x1 - x0) * u, k0 + (k1 - k0) * u, L


STRINGS_AT = -0.36
end = lambda n, back=0.0: (lambda x, k, L: (x + k * (L - back), STRINGS_AT + L - back))(*string_line(n))


def iron(S):
    """The gold frame: one casting with windows over the soundboard, round holes, and the bars between the strings."""
    poly = bay(T + 0.004, -0.5545)
    o = cad.obj_from('piano_iron', slab_mesh(poly, 0.835, IRON), S.gold)
    f = -0.318
    hitch = lambda ns: [end(n, 0.045) for n in ns]
    left = [n for n in range(21, 44) if end(n)[0] < -0.40]
    mid = [n for n in range(43, 20, -1) if end(n)[0] > -0.33]
    y_at = lambda x: next(end(n, 0.045)[1] for n in range(43, 20, -1) if end(n, 0.045)[0] <= x)
    windows = [[(-0.664, f), (-0.372, f), (-0.372, y_at(-0.372))] + hitch(left[::-3]) + [(-0.664, end(21, 0.045)[1])],
               [(-0.348, f), (-0.010, f), (-0.048, 0.40)] + hitch(mid[::3]) + [(-0.348, y_at(-0.348))],
               [(0.018, f), (0.324, f), (0.324, -0.06)] + hitch(range(63, 44, -3)) + [(-0.020, 0.43)],
               [(0.349, f), end(83, 0.045)] + hitch(range(80, 65, -3)) + [(0.349, -0.07)],
               [(-0.385, 0.785), (-0.12, 0.722), (-0.10, 0.775), (-0.37, 0.835)]]
    cutters = [cad.obj_from(f'cut{i}', slab_mesh(rounded(w, 0.016), 0.80, 0.90)) for i, w in enumerate(windows)]
    wall = inner(T)
    for n in (46, 53, 60, 67, 75):
        h = Vector(end(n))
        q = min(wall, key=lambda p: (p - h).length)
        d, c = (q - h).length, h.lerp(q, 0.54)
        r = min(0.036, d / 2 - 0.022)
        if r > 0.008:
            cutters.append(cad.obj_from(f'hole{n}', slab_mesh([(c.x + r * math.cos(t), c.y + r * math.sin(t)) for t in (2 * math.pi * k / 22 for k in range(22))], 0.80, 0.90)))
    for c in cutters:
        c.data.transform(Matrix.Translation(P((0, 0, 0))))
    o.data.transform(Matrix.Translation(P((0, 0, 0))))
    cad.cut(o, cutters)
    cad.bevel(o, 0.0022, 1, 40)
    keep(finish(o, 40))
    bar = [(-0.0075, IRON + 0.0002), (0.0075, IRON + 0.0002), (0.0068, 0.892), (0.0035, 0.8965), (-0.0035, 0.8965), (-0.0068, 0.892)]
    for i, (a, b) in enumerate(((43, 44), (64, 65))):
        (x0, k0, L0), (x1, k1, L1) = string_line(a), string_line(b)
        x, k, L = (x0 + x1) / 2, (k0 + k1) / 2, (L0 + L1) / 2 + 0.02
        skin(f'piano_bar{i}', [[(x + k * (y - STRINGS_AT) + dx, y, IRON + 0.0002 + (z - IRON - 0.0002) * h) for dx, z in bar] for y, h in ((-0.415, 0.12), (-0.385, 0.75), (-0.352, 1), (STRINGS_AT + L - 0.10, 1), (STRINGS_AT + L - 0.03, 0.7), (STRINGS_AT + L + 0.005, 0.12))], S.gold)
    for i, (a, b) in enumerate(((1, 20), (21, 43), (44, 64), (65, 88))):
        block(f'piano_agraffe{i}', (string_line(a)[0] - 0.007, string_line(b)[0] + 0.007), (-0.3655, -0.3555), (IRON + 0.0002, 0.8635), S.brass, r=0.001)


def rounded(poly, r, seg=3):
    """An outline with its corners rounded."""
    out, n = [], len(poly)
    for i in range(n):
        a, b, c = (Vector(poly[(i + j) % n]) for j in (-1, 0, 1))
        u, v = (a - b), (c - b)
        if u.angle(v) > math.radians(150):
            out.append(tuple(b))
            continue
        q = min(r / math.tan(u.angle(v) / 2), u.length * 0.45, v.length * 0.45)
        p0, p1 = b + u.normalized() * q, b + v.normalized() * q
        out += [tuple((1 - t) ** 2 * p0 + 2 * t * (1 - t) * b + t * t * p1) for t in (k / seg for k in range(seg + 1))]
    return out


def slab_mesh(poly, z0, z1):
    bm = bmesh.new()
    lo, hi = ([bm.verts.new((x, y, z)) for x, y in poly] for z in (z0, z1))
    bm.faces.new(lo[::-1])
    bm.faces.new(hi)
    for i in range(len(poly)):
        j = (i + 1) % len(poly)
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def loose(name, prisms, mat, angle=34):
    """Many small open or closed skins as one piece: each (rings, closed at its start, at its end)."""
    bm = bmesh.new()
    for rings, c0, c1 in prisms:
        vs = [[bm.verts.new(P(p)) for p in r] for r in rings]
        n = len(vs[0])
        fs = [bm.faces.new((vs[i][k], vs[i][(k + 1) % n], vs[i + 1][(k + 1) % n], vs[i + 1][k])) for i in range(len(vs) - 1) for k in range(n)]
        fs += [bm.faces.new(vs[0][::-1])] if c0 else []
        fs += [bm.faces.new(vs[-1])] if c1 else []
        bmesh.ops.recalc_face_normals(bm, faces=fs)
    o = link(name, bm, mat)
    return finish(o, angle) if angle else o


def ngon(c, r, n, z, turn=0.0):
    return [(c[0] + r * math.cos(turn + 2 * math.pi * k / n), c[1] + r * math.sin(turn + 2 * math.pi * k / n), z) for k in range(n)]


def strung(S):
    """The soundboard, its bridges, the strings with their pins, and the dampers on them."""
    slab('piano_board', bay(T + 0.0006, -0.5535), 0.775, 0.786, S.board, r=0.001, seg=1)
    for i, y in enumerate((-0.30, 0.12, 0.52)):
        x0, x1 = span(y, T + 0.03 if S.hull else T)
        block(f'piano_brace{i}', (x0 + 0.02, x1 - 0.02), (y - 0.026, y + 0.026), (0.690, 0.7748), S.beam, r=0.003)
    wire, wound, pins, felts = [], [], [], []
    for n in range(1, 89):
        x, k, L = string_line(n)
        low = n <= 20
        count, r = (1, 0.0021) if n <= 8 else (2, 0.0015) if low else (3, 0.0009)
        gap = 0.0046 if not low else 0.0062
        rise, rest, start = (0.8885, 0.8560, 0.8652) if low else (0.8685, 0.8545, 0.8638)
        f = 0.94 if low else 0.80 + 0.08 * (88 - n) / 67
        for j in range(count):
            dx = (j - (count - 1) / 2) * gap
            y = -0.397 - j * 0.034 - (n % 2) * 0.014
            path = [(x + dx, y, 0.8600), (x + dx, STRINGS_AT, start + r), (x + dx + k * L * f, STRINGS_AT + L * f, rise + r), (x + dx + k * L, STRINGS_AT + L, rest)]
            (wound if low else wire).append(([[(px + r * math.cos(t), py, pz + r * math.sin(t)) for t in (0.5236, 2.618, 4.712)] for px, py, pz in path], False, False))
            pins.append(([ngon((x + dx, y), 0.0031, 4, z) for z in (IRON + 0.0002, 0.8685)], False, True))
            pins.append(([ngon((x + dx + k * L, STRINGS_AT + L), 0.0017, 3, z) for z in (IRON + 0.0002, 0.8590)], False, True))
        if n <= 66:
            z = start + 2 * r + (rise - start) * 0.075 / (L * f) + 0.0006
            box = lambda y0, y1, w, z: [(x - w, y0, z), (x + w, y0, z), (x + w, y1, z), (x - w, y1, z)]
            deep = 0.030 if low else 0.024
            felts.append((n, [box(-0.285 - deep, -0.285 + deep, 0.0052, z + h) for h in (0, 0.006)], [box(-0.286 - deep, -0.284 + deep, 0.0052, z + h) for h in (0.0062, 0.0195)]))
    loose('piano_wire', wire, S.steel, 80)
    loose('piano_wound', wound, S.copper, 80)
    loose('piano_pins', pins, S.steel, 50)
    loose('piano_damper_felt', [(r, True, False) for _, r, _ in felts], S.cloth, 0)
    loose('piano_dampers', [(r, True, True) for _, _, r in felts], S.head, 0)
    for name, ns, frac, w, top in (('low', (1, 7, 14, 20), 0.94, 0.012, 0.8875), ('long', (21, 24, 28, 32, 36, 40, 43, 47, 52, 58, 64, 70, 76, 82, 88), None, 0.0125, 0.8675)):
        mid = []
        for n in ns:
            x, k, L = string_line(n)
            f = frac or 0.80 + 0.08 * (88 - n) / 67
            mid.append(Vector((x + k * L * f, STRINGS_AT + L * f)))
        mid = [mid[0] + (mid[0] - mid[1]).normalized() * 0.022, *mid, mid[-1] + (mid[-1] - mid[-2]).normalized() * 0.008]
        rings = []
        for i, p in enumerate(mid):
            t = (mid[min(i + 1, len(mid) - 1)] - mid[max(0, i - 1)]).normalized()
            q = Vector((-t.y, t.x))
            rings.append([(*(p + q * d), z) for d, z in ((-w, 0.7862), (w, 0.7862), (w, top - 0.004), (w - 0.005, top), (-w + 0.005, top), (-w, top - 0.004))])
        skin(f'piano_bridge_{name}', rings, S.beam)


# ---------- lid ----------
def lid(S, tilt=32):
    """The lid on its three hinges, its front part folded back on it, and the stick that holds it."""
    turn = Matrix.Translation((AXIS[0], 0, AXIS[1])) @ Matrix.Rotation(-math.radians(tilt), 4, 'Y') @ Matrix.Translation((-AXIS[0], 0, -AXIS[1]))
    q = [p + n * 0.010 for p, n in zip(RIM, WAY) if p.y > FOLD + 0.004]
    poly = [(0.755, FOLD), *map(tuple, q), (-0.755, FOLD)]
    z, thick = AXIS[1], S.lid_thick
    leaf = slab('piano_lid', poly, z, z + thick, [S.lid_out, S.lid_in], r=0.004, under=1, kind=S.lid_kind, drawn=True)
    corner = [(0.755 - 0.06 + 0.06 * math.cos(t), FOLD + 0.235 + 0.06 * math.sin(t)) for t in (math.pi / 2 * k / 6 for k in range(7))]
    far = [(-x, y) for x, y in corner[::-1]]
    flap = slab('piano_lid_front', [(0.755, FOLD + 0.004), *corner, *far, (-0.755, FOLD + 0.004)], z + thick + 0.0025, z + 2 * thick + 0.0025, [S.lid_out, S.lid_in], r=0.004, top=1, kind=S.lid_kind, drawn=True)
    rod = pipe('piano_lid_joint', [(-0.75, FOLD + 0.001, z + thick + 0.0008), (0.75, FOLD + 0.001, z + thick + 0.0008)], 0.0038, S.brass, seg=8)
    for o in (leaf, flap, rod):
        moved(o, turn)
    for i, y in enumerate((-0.36, 0.10, 0.52)):
        pipe(f'piano_hinge{i}', [(AXIS[0] - 0.0052, y - 0.045, AXIS[1]), (AXIS[0] - 0.0052, y + 0.045, AXIS[1])], 0.0048, S.brass, seg=10)
    a = math.radians(tilt)
    foot = Vector((0.7205, -0.30, TOP))
    far_ = (foot - Vector((AXIS[0], 0, AXIS[1]))).dot(Vector((math.cos(a), 0, math.sin(a))))
    head = Vector((AXIS[0] + far_ * math.cos(a), foot.y, AXIS[1] + far_ * math.sin(a)))
    way = (head - foot).normalized()
    block('piano_stick_foot', (foot.x - 0.013, foot.x + 0.013), (foot.y - 0.022, foot.y + 0.022), (TOP + 0.0002, TOP + 0.007), S.brass, r=0.002)
    L = (head - foot).length
    prof = S.stick(L)
    pipe('piano_stick', [foot + way * d for d, _ in prof], [r for _, r in prof], S.stick_mat, seg=12, kind=S.stick_kind)
    pipe('piano_stick_cup', [head - way * d for d in (0.016, 0.0155, 0.0022, 0.0003)], [0.0088, 0.0125, 0.0165, 0.0165], S.brass, seg=16)


# ---------- what it stands on ----------
def wheel(name, S, x, y, turn, r=0.032, top=0.105):
    """A brass wheel in its fork, under a leg's foot."""
    M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z')
    c = (0, 0.014, r + 0.0006)
    parts = [round_(f'{name}_tyre', [(r * 0.62, -0.0115), (r * 0.92, -0.0115), (r, -0.0075), (r, 0.0075), (r * 0.92, 0.0115), (r * 0.62, 0.0115)], c, S.wheel, seg=22, axis='X'),
             round_(f'{name}_hub', [(0.003, -0.0175), (0.0075, -0.0168), (0.0075, 0.0168), (0.003, 0.0175)], c, S.brass, seg=10, axis='X'),
             round_(f'{name}_stem', [(0.0170, top - 0.030), (0.0205, top - 0.026), (0.0205, top - 0.019), (0.0165, top - 0.015), (0.0165, top)], (0, 0, 0), S.brass, seg=16)]
    for s in (-1, 1):
        parts.append(moved(slab(f'{name}_fork{s}', [(-0.012, top - 0.0302), (-0.012, top - 0.036), (0.006, 0.024), (0.022, 0.024), (0.020, top - 0.046), (0.012, top - 0.0302)], s * 0.0143 - 0.0016, s * 0.0143 + 0.0016, S.brass, r=0.0006, seg=1),
                           Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))))
    for o in parts:
        moved(o, M)


LEGS = ((-0.632, -0.715, 0.4), (0.632, -0.715, -0.5), (-0.27, 0.735, 0.9))
under = lambda i: 0.6678 if i < 2 else 0.6898


def lyre(S):
    """The pedals on their stand, short of his shoes, and the two stays that take the push."""
    y0, y1, top = -0.600, -0.500, 0.6677
    block('piano_lyre_top', (-0.105, 0.105), (y0 + 0.012, y1 - 0.012), (top - 0.030, top), S.case, r=0.004)
    S.posts(S, top)
    slab('piano_pedal_box', rounded(sorted_box(-0.135, 0.135, y0 - 0.004, y1 + 0.004), 0.016, 4), 0.066, 0.122, S.case, r=0.006)
    for i in (-1, 0, 1):
        x = i * 0.066
        # Along the pedal: how far out, half its width, the height of its middle, half its thickness.
        rings = []
        for y, w, z, h in ((y0 + 0.006, 0.0085, 0.082, 0.0045), (-0.625, 0.0085, 0.079, 0.0045), (-0.645, 0.0105, 0.070, 0.0045), (-0.662, 0.0150, 0.0625, 0.0045), (-0.680, 0.0175, 0.0590, 0.0045), (-0.694, 0.0165, 0.0580, 0.0042), (-0.702, 0.0110, 0.0575, 0.0034), (-0.7045, 0.0045, 0.0572, 0.0022)):
            rings.append([(x + w * a, y, z + h * b) for a, b in ((-1, -0.3), (-0.8, -1), (0.8, -1), (1, -0.3), (1, 0.3), (0.8, 1), (-0.8, 1), (-1, 0.3))])
        skin(f'piano_pedal{i + 1}', rings, S.brass, angle=50)
        pipe(f'piano_pedal_rod{i + 1}', [(x * 0.62, -0.55, 0.1222), (x * 0.62, -0.55, top - 0.0302)], 0.0036, S.brass, seg=8, caps=(False, False))
    for s in (-1, 1):
        pipe(f'piano_stay{s}', [(s * 0.085, y1 + 0.0042, 0.100), (s * 0.090, -0.318, 0.6895)], 0.0055, S.brass, seg=8, caps=(True, True))


# ---------- woods, and pictures drawn by numbers ----------
def wood(name, dark, light, rough=0.3, grain='Y', figure=0.6, coat=0.0, scale=1.0):
    """Veneer with its grain along x, y, z, or along the case (`drawn`); `figure` curls it from straight to burr."""
    def build(nt, b):
        n, k = nt.nodes, nt.links
        src = n.new('ShaderNodeAttribute') if grain == 'drawn' else n.new('ShaderNodeTexCoord')
        if grain == 'drawn':
            src.attribute_name = 'drawn'
        mp = n.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = tuple((1.1 if c == {'drawn': 'X'}.get(grain, grain) else 9.0) * scale for c in 'XYZ')
        k.new(src.outputs['Vector' if grain == 'drawn' else 'Object'], mp.inputs['Vector'])
        big, fine = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeTexNoise')
        big.inputs['Scale'].default_value, big.inputs['Detail'].default_value, big.inputs['Distortion'].default_value = 1.6, 7, figure * 2.2
        fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 26, 3
        k.new(mp.outputs['Vector'], big.inputs['Vector'])
        k.new(mp.outputs['Vector'], fine.inputs['Vector'])
        ramp = n.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position, e[1].position, e[0].color, e[1].color = 0.36, 0.66, (*dark, 1), (*light, 1)
        mid = ramp.color_ramp.elements.new(0.52)
        mid.color = (*[(a + c) / 2 * 0.86 for a, c in zip(dark, light)], 1)
        k.new(big.outputs['Fac'], ramp.inputs['Fac'])
        mix = n.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 0.35
        k.new(ramp.outputs['Color'], mix.inputs['A'])
        k.new(fine.outputs['Fac'], mix.inputs['B'])
        k.new(mix.outputs['Result'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = rough, 0.22
        b.inputs['Coat Weight'].default_value, b.inputs['Coat Roughness'].default_value = coat, 0.08
    return node_mat(name, build)


class Drawing:
    """A picture `w` by `h` metres whose lower left corner is at (x0, y0); what is not drawn on stays the wood under it."""
    def __init__(self, x0, y0, w, h, dots):
        self.x0, self.y0, self.dots, self.nx, self.ny = x0, y0, dots, round(w * dots), round(h * dots)
        self.w, self.h = w, h
        self.rgb, self.a = np.zeros((self.ny, self.nx, 3), np.float32), np.zeros((self.ny, self.nx), np.float32)

    def window(self, q, more):
        lo, hi = q.min(0) - more, q.max(0) + more
        i0, i1 = max(0, int((lo[0] - self.x0) * self.dots)), min(self.nx, int((hi[0] - self.x0) * self.dots) + 2)
        j0, j1 = max(0, int((lo[1] - self.y0) * self.dots)), min(self.ny, int((hi[1] - self.y0) * self.dots) + 2)
        if i0 >= i1 or j0 >= j1:
            return None
        X, Y = np.meshgrid((np.arange(i0, i1) + 0.5) / self.dots + self.x0, (np.arange(j0, j1) + 0.5) / self.dots + self.y0)
        return (slice(j0, j1), slice(i0, i1)), X, Y

    def lay(self, at_, cover, color):
        c = cover[..., None]
        self.rgb[at_] = self.rgb[at_] * (1 - c) + np.array(color, np.float32) * c
        self.a[at_] = np.maximum(self.a[at_], cover)

    def line(self, pts, width, color, closed=False):
        q = np.array([tuple(p)[:2] for p in pts], float)
        if closed:
            q = np.concatenate([q, q[:1]])
        # Long lines in pieces, or each would be measured over the whole picture.
        for k in range(0, len(q) - 1, 12):
            piece = q[k:k + 13]
            w = self.window(piece, width)
            if w is None:
                continue
            at_, X, Y = w
            d = np.full(X.shape, 9.0)
            for a, b in zip(piece, piece[1:]):
                v = b - a
                t = np.clip(((X - a[0]) * v[0] + (Y - a[1]) * v[1]) / max(1e-12, v @ v), 0, 1)
                d = np.minimum(d, np.hypot(X - a[0] - t * v[0], Y - a[1] - t * v[1]))
            self.lay(at_, np.clip(0.5 + (width / 2 - d) * self.dots, 0, 1).astype(np.float32), color)

    def fill(self, pts, color):
        q = np.array([tuple(p)[:2] for p in pts], float)
        w = self.window(q, 0.002)
        if w is None:
            return
        at_, X, Y = w
        total = np.zeros(X.shape, np.float32)
        for ox, oy in ((-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)):
            x, y, inside = X + ox / self.dots, Y + oy / self.dots, np.zeros(X.shape, bool)
            for a, b in zip(q, np.roll(q, -1, 0)):
                if a[1] != b[1]:
                    inside ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
            total += inside / 4
        self.lay(at_, total, color)

    def material(self, name, under=None, rough=0.35, metal=0.0, again=False, coat=0.0):
        """`under`: the wood it is drawn on (its two colours); `again`: a pattern laid side by side."""
        im = bpy.data.images.new(name, self.nx, self.ny, alpha=True)
        im.alpha_mode = 'CHANNEL_PACKED'
        c = np.where(self.rgb <= 0.0031308, 12.92 * self.rgb, 1.055 * np.clip(self.rgb, 0, None) ** (1 / 2.4) - 0.055)
        im.pixels.foreach_set(np.concatenate([np.clip(c, 0, 1), self.a[..., None]], 2).astype(np.float32).ravel())
        im.pack()
        m = under or principled(name, (0.5, 0.5, 0.5), rough)
        nt = m.node_tree
        n, k, b = nt.nodes, nt.links, nt.nodes['Principled BSDF']
        src, mp, tex = n.new('ShaderNodeAttribute'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexImage')
        src.attribute_name = 'drawn'
        mp.vector_type = 'POINT'
        mp.inputs['Location'].default_value = (-self.x0 / self.w, -self.y0 / self.h, 0)
        mp.inputs['Scale'].default_value = (1 / self.w, 1 / self.h, 1)
        tex.image, tex.extension = im, 'REPEAT' if again else 'EXTEND'
        k.new(src.outputs['Vector'], mp.inputs['Vector'])
        k.new(mp.outputs['Vector'], tex.inputs['Vector'])
        if under:
            was = b.inputs['Base Color'].links[0].from_socket
            mix = n.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            k.new(tex.outputs['Alpha'], mix.inputs['Factor'])
            k.new(was, mix.inputs['A'])
            k.new(tex.outputs['Color'], mix.inputs['B'])
            k.new(mix.outputs['Result'], b.inputs['Base Color'])
            if metal:
                f = n.new('ShaderNodeMath')
                f.operation, f.inputs[1].default_value = 'MULTIPLY', metal
                k.new(tex.outputs['Alpha'], f.inputs[0])
                k.new(f.outputs['Value'], b.inputs['Metallic'])
        else:
            k.new(tex.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Coat Weight'].default_value = coat
        return m


GILT, LAPIS, TURQ, BONE, GARNET, EBON, MOSS = (0.80, 0.50, 0.15), (0.012, 0.030, 0.115), (0.015, 0.26, 0.28), (0.72, 0.62, 0.44), (0.20, 0.018, 0.022), (0.02, 0.013, 0.010), (0.03, 0.12, 0.06)
star = lambda c, r, n, k=0.7654, turn=0.0: [(c[0] + (r if i % 2 == 0 else r * k) * math.cos(turn + math.pi * i / n), c[1] + (r if i % 2 == 0 else r * k) * math.sin(turn + math.pi * i / n)) for i in range(2 * n)]
lobed = lambda c, rx, ry, n, deep, m=160: [(c[0] + rx * q * math.cos(t), c[1] + ry * q * math.sin(t)) for t in (2 * math.pi * i / m for i in range(m)) for q in (1 - deep * (1 - abs(math.cos(n * t / 2)) ** 0.7),)]


def scroll(d, c, r, start, turns, way, color, width=0.0028, leaves=9):
    """An arabesque: a spiral from its outside in, a leaf at each step, a flower at its heart."""
    at_ = lambda u: (c[0] + r * (1 - 0.86 * u) * math.cos(start + way * 2 * math.pi * turns * u), c[1] + r * (1 - 0.86 * u) * math.sin(start + way * 2 * math.pi * turns * u))
    d.line([at_(i / 60) for i in range(61)], width, color)
    for i in range(leaves):
        u = 0.05 + 0.80 * i / leaves
        p, q = Vector(at_(u)), Vector(at_(u + 0.02))
        t = (q - p).normalized()
        for s in ((1,) if i % 2 else (-1,)):
            o = Vector((-t.y, t.x)) * s
            L = r * 0.34 * (1 - 0.55 * u)
            leaf = [p, p + t * L * 0.35 + o * L * 0.42, p + t * L * 0.95 + o * L * 0.72, p + t * L * 0.80 + o * L * 0.30, p + t * L * 0.42 + o * L * 0.10]
            d.fill([Vector(x) for x in spline([leaf[-1], *leaf, leaf[0]], 4)], color)
    x = at_(1.0)
    d.fill(star(x, r * 0.17, 6, 0.55), color)


def lid_picture():
    """The inside of the Persian lid: a medallion with its pendants, scrolls round it and a border along the edge, inlaid."""
    d = Drawing(-0.80, -0.56, 1.60, 1.64, 1000)
    q = [p + n * 0.010 for p, n in zip(RIM, WAY) if p.y > FOLD + 0.004]
    edge = [(0.755, FOLD), *map(tuple, q), (-0.755, FOLD)]
    d.line(inset(edge, 0.030), 0.0030, GILT, True)
    d.line(inset(edge, 0.052), 0.0290, LAPIS, True)
    d.line(inset(edge, 0.036), 0.0016, GILT, True)
    d.line(inset(edge, 0.068), 0.0016, GILT, True)
    d.line(inset(edge, 0.074), 0.0030, GILT, True)
    mid = [Vector(p) for p in inset(edge, 0.052)]
    s, step, k = 0.0, 0.046, 0
    for a, b in zip(mid, mid[1:] + mid[:1]):
        L = (b - a).length
        while s < L:
            p, t = a.lerp(b, s / L), (b - a).normalized()
            if k % 2 == 0:
                d.fill(star(p, 0.0105, 8, 0.62, math.atan2(t.y, t.x)), GILT)
                d.fill(star(p, 0.0040, 8, 0.8), TURQ)
            else:
                o = Vector((-t.y, t.x))
                d.fill([p + t * 0.012, p + o * 0.0050, p - t * 0.012, p - o * 0.0050], BONE)
            s, k = s + step / 2, k + 1
        s -= L
    # One vine all round inside the border, a scroll curling off each of its bends.
    way = [Vector(p) for p in rounded(inset(edge, 0.142), 0.080, 6)]
    run = [0.0]
    for a, b in zip(way, way[1:] + way[:1]):
        run.append(run[-1] + (b - a).length)
    bends = 2 * round(run[-1] / 0.30)
    def vine(s, o=0.0):
        s %= run[-1]
        i = max(k for k in range(len(way)) if run[k] <= s)
        a, b = way[i], way[(i + 1) % len(way)]
        t = (b - a).normalized()
        return a.lerp(b, (s - run[i]) / (run[i + 1] - run[i])) + Vector((-t.y, t.x)) * o, t
    wave = lambda s: 0.030 * math.cos(math.pi * bends * s / run[-1])
    d.line([vine(run[-1] * k / 480, wave(run[-1] * k / 480))[0] for k in range(481)], 0.0032, GILT)
    for k in range(bends):
        s, up = run[-1] * k / bends, 1 if k % 2 == 0 else -1
        p, t = vine(s, -up * 0.010)
        scroll(d, p, 0.040, math.atan2(t.x, -t.y) + (0 if up > 0 else math.pi) + math.pi, 1.3, up, GILT, 0.0026, 8)
        q, _ = vine(s + run[-1] / bends / 2, 0.0)
        d.fill(star(q, 0.0105, 8, 0.62), GILT)
        d.fill(star(q, 0.0050, 8, 0.7), TURQ)
    c = (-0.165, 0.175)
    for s in (-1, 1):
        # Pendants above and below the medallion.
        e = (c[0], c[1] + s * 0.325)
        drop = [(e[0] + 0.046 * w, e[1] + s * h * 0.8) for w, h in ((0, -0.080), (0.45, -0.052), (0.95, -0.018), (0.80, 0.018), (0.35, 0.050), (0, 0.100), (-0.35, 0.050), (-0.80, 0.018), (-0.95, -0.018), (-0.45, -0.052))]
        drop = [tuple(p) for p in spline([Vector(x) for x in drop + drop[:1]], 6)]
        d.fill(drop, LAPIS)
        d.line(drop, 0.0034, GILT)
        d.fill(star(e, 0.021, 8, 0.6), GILT)
        d.fill(star(e, 0.010, 8, 0.7), TURQ)
    d.fill(lobed(c, 0.246, 0.276, 16, 0.10, 320), GILT)
    d.fill(lobed(c, 0.240, 0.270, 16, 0.10, 320), LAPIS)
    d.line(lobed(c, 0.219, 0.247, 16, 0.09, 320), 0.0020, GILT, True)
    for i in range(8):
        a = 2 * math.pi * (i + 0.5) / 8
        scroll(d, (c[0] + 0.163 * math.cos(a), c[1] + 0.182 * math.sin(a)), 0.042, a + (0.6 if i % 2 else 2.5), 1.25, 1 if i % 2 else -1, GILT, 0.0024, 7)
    d.fill(lobed(c, 0.119, 0.132, 16, 0.12, 240), GILT)
    d.fill(lobed(c, 0.114, 0.127, 16, 0.12, 240), TURQ)
    d.fill(star(c, 0.094, 8), GILT)
    d.fill(star(c, 0.088, 8), GARNET)
    d.line(star(c, 0.067, 8, 0.7654, math.pi / 8), 0.0030, GILT, True)
    d.fill(star(c, 0.043, 8), GILT)
    d.fill(star(c, 0.038, 8), LAPIS)
    d.fill(star(c, 0.017, 8, 0.5), BONE)
    return d


def khatam():
    """Persian marquetry: three-sided slips of brass, bone, garnet, ebony and green, laid as six-pointed stars."""
    a, dots = 0.0030, 14000
    d = Drawing(0, 0, 3 * a, 3 * math.sqrt(3) * a, dots)
    X, Y = np.meshgrid((np.arange(d.nx) + 0.5) / d.nx * 3, (np.arange(d.ny) + 0.5) / d.ny * 3 * math.sqrt(3))
    v = Y / (math.sqrt(3) / 2)
    u = X - v / 2
    i, j = np.floor(u).astype(int) % 3, np.floor(v).astype(int) % 3
    p, q = u - np.floor(u), v - np.floor(v)
    up = p + q > 1
    on = lambda pairs: np.logical_or.reduce([(i == a) & (j == b) for a, b in pairs])
    heart = np.where(up, on(((2, 0), (0, 2), (2, 2))), on(((0, 0), (2, 0), (0, 2))))
    ray = np.where(up, on(((0, 0), (1, 0), (0, 1))), on(((2, 1), (1, 2), (2, 2))))
    for where, color in ((~heart & ~ray, EBON), (~heart & ~ray & up, MOSS), (ray, BONE), (heart, GARNET), (heart & up, GILT)):
        d.rgb[where] = color
    d.a[:] = 1
    d.rgb[np.minimum(np.minimum(p, q), np.abs(p + q - 1)) < 0.05] *= 0.45
    return d


def boteh():
    """The bench's cloth: rows of boteh, the leaf of Persian shawls, on garnet."""
    d = Drawing(0, 0, 0.080, 0.112, 5200)
    d.rgb[:], d.a[:] = np.array(GARNET, np.float32) * 0.9, 1
    def leaf(cx, cy, s, turn):
        body = [(0, -0.030), (0.015, -0.024), (0.020, -0.010), (0.015, 0.006), (0.006, 0.018), (0.004, 0.028), (0.012, 0.034), (0.002, 0.036), (-0.007, 0.028), (-0.011, 0.012), (-0.018, -0.004), (-0.018, -0.019), (-0.010, -0.028)]
        put = lambda q, k, dy=-0.006: [(cx + turn * s * k * x, cy + s * (k * (y - dy) + dy)) for x, y in q]
        ring = [tuple(p) for p in spline([Vector(x) for x in body + body[:1]], 5)]
        for k, c in ((1.0, GILT), (0.90, LAPIS), (0.72, BONE), (0.60, GARNET), (0.36, TURQ)):
            d.fill(put(ring, k), c)
        d.fill(star((cx, cy - s * 0.008), 0.0040 * s, 6, 0.5), GILT)
    for i, j in ((0, 0), (0, 1), (1, 0), (1, 1)):
        leaf(0.080 * i, 0.112 * j, 0.95, 1)
    leaf(0.040, 0.056, 0.95, -1)
    for x, y in ((0, 0.056), (0.080, 0.056), (0.040, 0), (0.040, 0.112)):
        d.fill(star((x, y), 0.0070, 8, 0.6), GILT)
    return d


# ---------- the bench ----------
SEAT, BMID = 0.57, -1.35


def pad(name, hx, hy, z0, z1, dip, nx, ny, mat, rc=0.022, edge=0.030, crease=None):
    """An upholstered top: a cushion with rounded edges, `dip(x, y)` how far it lies under z1; `crease(i, j)`: 1 or -1 where a fold
    runs across that square one way or the other."""
    bm = bmesh.new()
    lay = bm.verts.layers.float_vector.new('drawn')
    grid = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            x, y = hx * (2 * i / nx - 1), hy * (2 * j / ny - 1)
            u, v = max(0.0, (abs(x) - hx + rc) / rc), max(0.0, (abs(y) - hy + rc) / rc)
            z = z1 - dip(x, y)
            e = min(edge, hx - abs(x), hy - abs(y)) / edge
            z -= edge * 0.85 * (1 - math.sqrt(max(0.0, 1 - (1 - e) ** 2)))
            if u and v:
                k = max(u, v) / math.hypot(u, v)
                x, y = math.copysign(hx - rc + rc * u * k, x), math.copysign(hy - rc + rc * v * k, y)
            q = bm.verts.new(P((x, BMID + y, z)))
            q[lay] = (x, y, 0)
            row.append(q)
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            a, b, c, d = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            way = crease(i, j) if crease else 0
            for f in (((a, b, c), (a, c, d)) if way > 0 else ((a, b, d), (b, c, d)) if way < 0 else ((a, b, c, d),)):
                bm.faces.new(f)
    rim_ = grid[0][:-1] + [r[-1] for r in grid[:-1]] + grid[-1][:0:-1] + [r[0] for r in grid[:0:-1]]
    off, last = P((0, BMID, 0)), rim_
    zs = [v.co.z - off.z for v in rim_]
    for t, bulge in ((0.5, 0.0035), (1.0, 0.0)):
        ring = []
        for v, z in zip(rim_, zs):
            x, y = v.co.x - off.x, v.co.y - off.y
            n = Vector((max(0, abs(x) - hx + rc + 1e-6) * (1 if x > 0 else -1), max(0, abs(y) - hy + rc + 1e-6) * (1 if y > 0 else -1))).normalized()
            w = bm.verts.new(P((x + n.x * bulge, BMID + y + n.y * bulge, z + (z0 - z) * t)))
            w[lay] = (x + n.x * (z - z0) * t, y + n.y * (z - z0) * t, 0)
            ring.append(w)
        for k in range(len(ring)):
            j = (k + 1) % len(ring)
            bm.faces.new((last[k], ring[k], ring[j], last[j]))
        last = ring
    bm.faces.new(last)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return finish(link(name, bm, mat), 70)


def welt(name, hx, hy, rc, z, r, mat, seg=6):
    loop = [(hx - rc + rc * math.cos(t), hy - rc + rc * math.sin(t)) for t in (math.pi / 2 * k / 5 for k in range(6))]
    loop = loop + [(-x, y) for x, y in loop[::-1]] + [(-x, -y) for x, y in loop] + [(x, -y) for x, y in loop[::-1]]
    rings = []
    for i, p in enumerate(loop):
        t = (Vector(loop[(i + 1) % len(loop)]) - Vector(loop[i - 1])).normalized()
        n = Vector((t.y, -t.x))
        rings.append([(p[0] + n.x * r * math.cos(a), BMID + p[1] + n.y * r * math.cos(a), z + r * math.sin(a)) for a in (2 * math.pi * k / seg for k in range(seg))])
    return skin(name, rings + rings[:1], mat, caps=(False, False), angle=70)


def bench_a(S):
    a, b, k = 0.1350, 0.1058, 4
    hx, hy = 3 * a, 1.5 * b
    puff = lambda x, y: (abs(math.sin(math.pi * (x / a + y / b + 0.5))) * abs(math.sin(math.pi * (x / a - y / b + 0.5)))) ** 0.42
    folds = lambda i, j: 1 if (i - j + k) % (2 * k) == 0 else -1 if (i + j + 1 + k) % (2 * k) == 0 else 0
    pad('bench_pad', hx, hy, 0.5030, SEAT + 0.004, lambda x, y: 0.0175 * (1 - puff(x, y)), 48, 24, S.hide, rc=0.012, edge=0.034, crease=folds)
    dots = []
    for i in range(-6, 7):
        for j in range(-3, 4):
            # Where two folds cross.
            x, y = a * i / 2, b * j / 2
            p, q = x / a + y / b + 0.5, x / a - y / b + 0.5
            if abs(p - round(p)) < 1e-6 and abs(q - round(q)) < 1e-6 and abs(x) < hx - 0.02 and abs(y) < hy - 0.02:
                dots.append(([ngon((x, BMID + y), r, 9, SEAT - 0.0135 + h) for r, h in ((0.0088, -0.004), (0.0088, 0.0012), (0.0060, 0.0036), (0.0022, 0.0046))], False, True))
    loose('bench_buttons', dots, S.hide, 60)
    welt('bench_welt', hx + 0.0015, hy + 0.0015, 0.014, 0.5035, 0.0042, S.hide)
    slab('bench_frame', rounded(sorted_box(-hx - 0.004, hx + 0.004, BMID - hy - 0.004, BMID + hy + 0.004), 0.014, 3), 0.4280, 0.4985, S.case, r=0.004)
    for s in (-1, 1):
        round_(f'bench_knob{s}', [(0.007, s * (hx + 0.0042)), (0.007, s * (hx + 0.0085)), (0.0170, s * (hx + 0.0090)), (0.0190, s * (hx + 0.0110)), (0.0190, s * (hx + 0.0185)), (0.0165, s * (hx + 0.0205))], (0, BMID, 0.463), S.brass, seg=20, axis='X')
        for q in (-1, 1):
            x, y = s * (hx - 0.036), BMID + q * (hy - 0.036)
            box = lambda w, z: [(x - w, y - w, z), (x + w, y - w, z), (x + w, y + w, z), (x - w, y + w, z)]
            skin(f'bench_leg{s}{q}', [box(w, z) for w, z in ((0.0130, 0.0005), (0.0140, 0.0015), (0.0150, 0.046))], S.brass, angle=20)
            skin(f'bench_shin{s}{q}', [box(w, z) for w, z in ((0.0165, 0.0462), (0.0290, 0.385), (0.0290, 0.4278))], S.case, angle=20)


def bench_b(S):
    hx, hy = 0.405, 0.153
    crown = lambda x, y: 0.010 * ((x / hx) ** 2 * 0.5 + (y / hy) ** 2 * 0.5)
    pad('bench_pad', hx - 0.006, hy - 0.006, 0.5085, SEAT + 0.004, crown, 26, 12, S.hide, rc=0.030, edge=0.036)
    nails = []
    for x0, y0, x1, y1 in ((-hx + 0.030, -hy, hx - 0.030, -hy), (hx, -hy + 0.030, hx, hy - 0.030), (hx - 0.030, hy, -hx + 0.030, hy), (-hx, hy - 0.030, -hx, -hy + 0.030)):
        L = math.hypot(x1 - x0, y1 - y0)
        n = round(L / 0.0205)
        o = Vector((y1 - y0, x0 - x1)) / L
        for i in range(n + 1):
            p = Vector((x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) - o * 0.0040
            side = Vector((-o.y, o.x))
            ring = lambda r, d: [(p.x + o.x * d + side.x * r * math.cos(t), BMID + p.y + o.y * d + side.y * r * math.cos(t), 0.5165 + r * math.sin(t)) for t in (2 * math.pi * k / 6 for k in range(6))]
            nails.append(([ring(0.0066, 0), ring(0.0044, 0.0034)], False, True))
    loose('bench_nails', nails, S.brass, 60)
    slab('bench_frame', rounded(sorted_box(-hx - 0.004, hx + 0.004, BMID - hy - 0.004, BMID + hy + 0.004), 0.026, 4), 0.4870, 0.5080, S.wood_x, r=0.005)
    # Aprons cut as a row of Persian arches between the legs.
    def arch(L, n):
        w, out = L / n, []
        for i in range(n):
            x = -L / 2 + i * w
            half = [(0.10, 0.0), (0.10, 0.012), (0.16, 0.022), (0.30, 0.031), (0.42, 0.036), (0.5, 0.044)]
            out += [(x + w * f, h) for f, h in half] + [(x + w * (1 - f), h) for f, h in half[-2::-1]]
        return [(-L / 2, 0.0)] + out + [(L / 2, 0.0), (L / 2, 0.062), (-L / 2, 0.062)]
    for s in (-1, 1):
        M = Matrix.Translation((0, BMID + s * (hy - 0.030), 0.4248)) @ STAND
        moved(slab(f'bench_apron{s}', arch(2 * hx - 0.1264, 5), -0.008, 0.008, S.wood_x, r=0.0015, seg=1, angle=25), M)
        M = Matrix(((0, 0, 1, s * (hx - 0.036)), (1, 0, 0, BMID), (0, 1, 0, 0.4248), (0, 0, 0, 1)))
        moved(slab(f'bench_apron_end{s}', arch(2 * hy - 0.1144, 2), -0.008, 0.008, S.wood_x, r=0.0015, seg=1, angle=25), M)
        for q in (-1, 1):
            x, y = s * (hx - 0.036), BMID + q * (hy - 0.030)
            block(f'bench_block{s}{q}', (x - 0.027, x + 0.027), (y - 0.027, y + 0.027), (0.4180, 0.4868), S.wood_z, r=0.003)
            prof = [(0.0100, 0.0005), (0.0165, 0.004), (0.0200, 0.014), (0.0165, 0.026), (0.0120, 0.034), (0.0135, 0.050), (0.0190, 0.150), (0.0225, 0.180), (0.0150, 0.192), (0.0190, 0.200), (0.0190, 0.212), (0.0130, 0.222), (0.0180, 0.245), (0.0262, 0.290), (0.0270, 0.325), (0.0190, 0.368), (0.0140, 0.384), (0.0235, 0.396), (0.0235, 0.4178)]
            round_(f'bench_leg{s}{q}', prof, (x, y, 0), S.wood_z, seg=20, shape=lambda t, i: 1 + (0.07 * math.cos(10 * t) if 12 <= i <= 15 else 0))
    pipe('bench_rail', [(-hx + 0.0498, BMID, 0.206), (-0.10, BMID, 0.206), (-0.04, BMID, 0.206), (0, BMID, 0.206), (0.04, BMID, 0.206), (0.10, BMID, 0.206), (hx - 0.0498, BMID, 0.206)], [0.0105, 0.0125, 0.0110, 0.0240, 0.0110, 0.0125, 0.0105], S.wood_x, seg=12)
    for s in (-1, 1):
        pipe(f'bench_rail_end{s}', [(s * (hx - 0.036), BMID - hy + 0.0495, 0.206), (s * (hx - 0.036), BMID, 0.206), (s * (hx - 0.036), BMID + hy - 0.0495, 0.206)], [0.0095, 0.0135, 0.0095], S.wood_y, seg=10)


def bench_c(S):
    hx, hy, n = 0.415, 0.158, 16
    ribs = lambda x, y: 0.0125 * (1 - abs(math.sin(math.pi * n * (x + hx) / (2 * hx))) ** 0.5)
    pad('bench_pad', hx, hy, 0.4925, SEAT + 0.004, ribs, n * 6, 10, S.hide, rc=0.020, edge=0.034)
    slab('bench_frame', rounded(sorted_box(-hx + 0.006, hx - 0.006, BMID - hy + 0.009, BMID + hy - 0.009), 0.018, 4), 0.4760, 0.4923, S.case, r=0.004)
    for s in (-1, 1):
        # Each end stands on one bar of brass bent into a loop.
        q = rounded([(-0.144, 0.0065), (0.144, 0.0065), (0.122, 0.4685), (-0.122, 0.4685)], 0.045, 6)
        path = [Vector((s * 0.318, BMID + y, z)) for y, z in q]
        rings = []
        for i, p in enumerate(path):
            t = (path[(i + 1) % len(path)] - path[i - 1]).normalized()
            o = Vector((0, -t.z, t.y))
            rings.append([p + Vector((1, 0, 0)) * a + o * b for a, b in ((-0.017, -0.0045), (-0.0155, -0.006), (0.0155, -0.006), (0.017, -0.0045), (0.017, 0.0045), (0.0155, 0.006), (-0.0155, 0.006), (-0.017, 0.0045))])
        skin(f'bench_loop{s}', rings + rings[:1], S.brass, caps=(False, False), angle=30)
    block('bench_tie', (-0.3005, 0.3005), (BMID - 0.014, BMID + 0.014), (0.4640, 0.4735), S.brass, r=0.002)


# ---------- what stands on it ----------
SPOT, LEFT = (0.525, -0.690), (-0.530, -0.690)       # on the pages' shelf, right and left of the pages


def lamp_bar(S, E):
    """A brass reading lamp: a weighted foot, a bent neck, and a long shade over the pages."""
    x, y = SPOT
    round_('pianolamp_foot', [(0.054, SHELF + 0.0003), (0.056, SHELF + 0.004), (0.052, SHELF + 0.011), (0.030, SHELF + 0.015), (0.013, SHELF + 0.021), (0.0085, SHELF + 0.034), (0.0060, SHELF + 0.040)], (x, y, 0), S.brass, seg=28)
    pipe('pianolamp_neck', spline([(x, y, SHELF + 0.036), (x, y - 0.002, 1.02), (x - 0.010, y - 0.012, 1.145), (x - 0.060, y - 0.055, 1.222), (0.390, -0.792, 1.236), (0.325, -0.802, 1.231)], 5), 0.0048, S.brass, seg=10)
    c, r = Vector((0.13, -0.802, 1.206)), 0.030
    arc = [math.radians(a) for a in range(-24, 205, 19)]
    cut = [(r * math.cos(a), r * math.sin(a)) for a in arc] + [((r - 0.0016) * math.cos(a), (r - 0.0016) * math.sin(a)) for a in arc[::-1]]
    skin('pianolamp_shade', [[c + Vector((dx, u, v)) for u, v in cut] for dx in (-0.195, 0.195)], S.brass, angle=30)
    for s in (-1, 1):
        end_ = [((r - 0.0018) * math.cos(a), (r - 0.0018) * math.sin(a)) for a in arc]
        skin(f'pianolamp_end{s}', [[c + Vector((s * dx, u, v)) for u, v in end_] for dx in (0.1945, 0.1925)], S.brass, angle=30)
        round_(f'pianolamp_tip{s}', [(0.0075, s * 0.1952), (0.0075, s * 0.199), (0.004, s * 0.2035)], c, S.brass, seg=12, axis='X')
    pipe('pianolamp_glow', [c + Vector((dx, 0, 0.006)) for dx in (-0.175, 0.175)], 0.0085, E['warm'], seg=8, kind='emit')
    return (0.13, -0.815, 1.150), 7


def lamp_lantern(S, E):
    """A Persian lantern of pierced brass: six panes of star lattice under a ribbed dome."""
    x, y = SPOT
    z0 = SHELF + 0.0003
    round_('pianolamp_foot', [(0.060, z0), (0.062, z0 + 0.004), (0.058, z0 + 0.010), (0.050, z0 + 0.013), (0.053, z0 + 0.019), (0.053, z0 + 0.024)], (x, y, 0), S.brass, seg=6, angle=20)
    h0, h1, R = z0 + 0.0243, z0 + 0.150, 0.0465
    corner = [Vector((x + R * math.cos(math.pi / 3 * k), y + R * math.sin(math.pi / 3 * k), 0)) for k in range(6)]
    bars = []
    def strut(a, b, n, w, d):
        # Struts that meet lie at two depths, or their faces would share a plane.
        s = (b - a).normalized().cross(n)
        bars.append(([[q + s * w * i + n * d * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for q in (a, b)], False, False))
    for k in range(6):
        a, b = corner[k], corner[(k + 1) % 6]
        n = ((a + b) / 2 - Vector((x, y, 0))).normalized()
        post = lambda z: ngon((a.x, a.y), 0.0036, 6, z, math.pi / 3 * k)
        bars.append(([post(h0), post(h1)], False, False))
        at_ = lambda u, v: a.lerp(b, u) + Vector((0, 0, h0 + (h1 - h0) * v))
        cell = (b - a).length
        rows = round((h1 - h0) / cell)
        for j in range(rows):
            c = (0.5, (j + 0.5) / rows)
            half = lambda f, m: at_(c[0] + f * 0.5, c[1] + m * 0.5 / rows)
            for turn in (0, 1):
                ring = [half(math.cos(t) * (0.97 if turn else 0.70 * 1.4142), math.sin(t) * (0.97 if turn else 0.70 * 1.4142)) for t in (math.pi / 2 * i + (0 if turn else math.pi / 4) for i in range(4))]
                ring = [p + n * (0.0006 if turn else -0.0006) for p in ring]
                for i in range(4):
                    strut(ring[i], ring[(i + 1) % 4], n, 0.0011, 0.0010 + 0.0004 * turn + 0.0005 * (i % 2))
    loose('pianolamp_lattice', bars, S.brass, 30)
    round_('pianolamp_cap', [(0.055, h1 + 0.0002), (0.057, h1 + 0.004), (0.053, h1 + 0.009)], (x, y, 0), S.brass, seg=6, angle=20)
    dome = [(0.0430, h1 + 0.0092), (0.0475, h1 + 0.020), (0.0465, h1 + 0.034), (0.0380, h1 + 0.050), (0.0230, h1 + 0.064), (0.0095, h1 + 0.074), (0.0045, h1 + 0.082), (0.0080, h1 + 0.088), (0.0045, h1 + 0.095), (0.0012, h1 + 0.112)]
    round_('pianolamp_dome', dome, (x, y, 0), S.brass, seg=36, shape=lambda t, i: 1 + (0.045 * math.cos(12 * t) if i < 6 else 0), angle=40)
    round_('pianolamp_glow', [(0.004, h0 + 0.018), (0.014, h0 + 0.030), (0.019, h0 + 0.052), (0.013, h0 + 0.075), (0.003, h0 + 0.090)], (x, y, 0), E['warm'], seg=12, kind='emit')
    return (x, y, h0 + 0.055), 9


def lamp_arc(S, E):
    """One thin arc of brass from the shelf over the pages, its underside a line of light."""
    x, y = SPOT
    round_('pianolamp_foot', [(0.040, SHELF + 0.0003), (0.042, SHELF + 0.003), (0.042, SHELF + 0.012), (0.039, SHELF + 0.0145), (0.0070, SHELF + 0.0145), (0.0070, SHELF + 0.020)], (x, y, 0), S.brass, seg=28)
    top = spline([(x, y, SHELF + 0.018), (x + 0.012, y - 0.004, 0.96), (x - 0.025, y - 0.026, 1.100), (x - 0.145, y - 0.075, 1.185), (0.180, -0.800, 1.212), (-0.050, -0.812, 1.196), (-0.235, -0.812, 1.150)], 6)
    pipe('pianolamp_arc', top, [0.0050] * 16 + [0.0062] * (len(top) - 18) + [0.0060, 0.0040], S.brass, seg=10)
    run = top[17:-3]
    rings = []
    for i, p in enumerate(run):
        t = (run[min(i + 1, len(run) - 1)] - run[max(0, i - 1)]).normalized()
        s = t.cross(Vector((0, 0, 1))).normalized()
        d = t.cross(s).normalized() * (1 if t.cross(s).z < 0 else -1)
        rings.append([p + s * a + d * b for a, b in ((-0.0036, 0.0052), (0.0036, 0.0052), (0.0030, 0.0072), (-0.0030, 0.0072))])
    skin('pianolamp_glow', rings, E['warm'], angle=0, kind='emit')
    return (0.060, -0.822, 1.150), 7


SHEET = 0.21, 0.14       # half the open pages


def rect(a0, a1, b0, b1):
    return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]


def pages_book(S):
    """A bound book of music, open: cloth boards, its pages in two blocks that fall to the fold, a ribbon."""
    w, h = SHEET
    for s in (-1, 1):
        leaning(f'piano_book_board{s}', rounded(sorted_box(s * 0.0045, s * (w + 0.0075), -h - 0.0015, h + 0.0075), 0.004, 2), -0.0094, -0.0066, S.cloth_book, r=0.0008)
        rows = []
        for u in (0.0008, 0.010, 0.030, 0.075, w - 0.0006):
            c = -0.0006 - 0.0050 * math.exp(-u / 0.011)
            rows.append([on_page(s * u, b, c_) for b, c_ in ((-h + 0.0008, -0.0064), (-h + 0.0008, c), (h - 0.0008, c), (h - 0.0008, -0.0064))])
        skin(f'piano_book_leaves{s}', rows, S.paper, angle=30)
    leaning('piano_book_spine', rect(-0.0042, 0.0042, -h - 0.0015, h + 0.0075), -0.0097, -0.0072, S.cloth_book, r=0.0008)
    skin('piano_book_ribbon', [[on_page(0.004 + a + dx, b, c) for dx, c in ((-0.0017, 0.0012), (0.0017, 0.0012), (0.0017, 0.0017), (-0.0017, 0.0017))] for a, b in ((0.0, h + 0.0072), (0.003, 0.09), (0.009, 0.02), (0.011, -0.06), (0.008, -0.118), (0.012, -0.1395))], S.ribbon, angle=30)


def pages_folder(S):
    """A Persian leather cover, wider than the pages, tooled in gold, its pointed flap folded out on the left."""
    w, h = SHEET
    W, top = w + 0.030, h + 0.024
    leaning('piano_folder', rounded(rect(-W, W, -h - 0.0015, top), 0.008, 3), -0.0096, -0.0060, S.leather, r=0.0012, drawn=True, top=0)
    leaning('piano_folder_leaves', rect(-w + 0.0006, w - 0.0006, -h + 0.0008, h - 0.0008), -0.0058, -0.0006, S.paper, r=0.0004)
    flap = [(-W - 0.0010, -0.105), (-W - 0.0010, 0.128), (-W - 0.028, 0.106), (-W - 0.048, 0.045), (-W - 0.056, 0.0115), (-W - 0.048, -0.022), (-W - 0.028, -0.083)]
    leaning('piano_folder_flap', flap, -0.0096, -0.0066, S.leather, r=0.0010, drawn=True)


def folder_picture():
    d = Drawing(-0.36, -0.16, 0.72, 0.36, 2400)
    d.rgb[:], d.a[:] = np.array((0.105, 0.020, 0.016), np.float32), 1
    W, top, h = SHEET[0] + 0.030, SHEET[1] + 0.024, SHEET[1]
    for e, t in ((0.0045, 0.0012), (0.0075, 0.0022), (0.0225, 0.0010)):
        d.line(rect(-W + e, W - e, -h - 0.0015 + e, top - e), t, GILT, True)
    for i in range(38):
        x = -W + 0.015 + (2 * W - 0.030) * i / 37
        d.fill(star((x, top - 0.015), 0.0042, 6, 0.5), GILT)
    for i in range(22):
        y = -h + 0.006 + (top + h - 0.028) * i / 21
        for s in (-1, 1):
            d.fill(star((s * (W - 0.015), y), 0.0042, 6, 0.5), GILT)
    c = (-W - 0.025, 0.0115)
    d.fill(star(c, 0.019, 8), GILT)
    d.fill(star(c, 0.0165, 8), TURQ)
    d.fill(star(c, 0.009, 8, 0.6), GILT)
    for s in (-1, 1):
        scroll(d, (c[0] + 0.008, c[1] + s * 0.048), 0.015, 0.3 * s, 1.2, s, GILT, 0.0011, 6)
    return d


def pages_loose(S):
    """His own loose sheets under a brass clip, a pencil on the ledge."""
    w, h = SHEET
    for i, (s, da, turn) in enumerate(((-1, -0.006, 2.6), (1, 0.008, -2.1), (-1, 0.003, -1.3), (1, -0.002, 1.1))):
        p = rect(-w / 2, w / 2, 0.0, 2 * h)
        c = -0.0086 + i * 0.0018
        o = leaning(f'piano_sheet{i}', p, c, c + 0.0005, S.paper, r=0.0002)
        M = PAGES @ Matrix.Translation((s * w / 2 + da, -h + 0.0062, 0)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ PAGES.inverted()
        moved(o, M)
    for s in (-1, 1):
        leaning(f'piano_clip{s}', rounded(rect(s * 0.105 - 0.019, s * 0.105 + 0.019, h - 0.0045, h + 0.0165), 0.004, 2), -0.0092, 0.0030, S.brass, r=0.0012)
    a = on_page(0.045, -h + 0.0021, 0.0052)
    b = on_page(0.205, -h + 0.0021, 0.0052)
    t = (b - a).normalized()
    pipe('piano_pencil', [a, a + t * 0.014, b - t * 0.012], [0.0008, 0.0033, 0.0033], S.pencil, seg=6, angle=20)
    pipe('piano_pencil_end', [b - t * 0.0118, b - t * 0.004, b], [0.0035, 0.0035, 0.0030], S.ribbon, seg=6, angle=20)


def thing_recorder(S, E):
    """The little recorder on its three legs: this is how his songs get into the house."""
    x, y = LEFT
    z = SHELF + 0.074
    M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(24), 4, 'Z') @ Matrix.Rotation(math.radians(-14), 4, 'X')
    parts = [slab('piano_rec_body', rounded(rect(-0.027, 0.027, 0.0, 0.104), 0.009, 3), -0.011, 0.011, S.dark, r=0.003),
             slab('piano_rec_face', rounded(rect(-0.0225, 0.0225, 0.056, 0.092), 0.003, 2), 0.01105, 0.0119, S.glassy, r=0.0004, seg=1),
             slab('piano_rec_tape', rect(-0.019, 0.019, 0.066, 0.0675), 0.0123, 0.0126, E['led_green'], r=0.0001, seg=1, kind='emit')]
    for i in range(9):
        q = 0.0035 + 0.006 * abs(math.sin(i * 1.9 + 0.7))
        parts.append(slab(f'piano_rec_wave{i}', rect(-0.0175 + i * 0.0042, -0.0155 + i * 0.0042, 0.0795 - q, 0.0795 + q), 0.0123, 0.0126, E['led_green'], r=0.0001, seg=1, kind='emit'))
    parts.append(round_('piano_rec_button', [(0.0078, 0.01105), (0.0078, 0.0135), (0.0066, 0.0143)], (0, 0.034, 0), S.dark, seg=16))
    parts.append(round_('piano_rec_light', [(0.0040, 0.0144), (0.0030, 0.0156)], (0, 0.034, 0), E['onair'], seg=10, kind='emit'))
    for s in (-1, 1):
        # Two crossed microphones on top.
        a = Vector((s * 0.0095, 0.1045, 0))
        d = Vector((-s * 0.55, 0.80, 0.10)).normalized()
        parts.append(pipe(f'piano_rec_mic{s}', [a + Vector((0, 0, s * 0.0065)) + d * t for t in (0, 0.014, 0.0145, 0.030, 0.0345)], [0.0050, 0.0050, 0.0066, 0.0066, 0.0042], S.steel, seg=14, angle=40))
    # The body stands upright: its face, built lying, turned toward him.
    for o in parts:
        moved(o, M @ STAND)
    round_('piano_rec_ball', [(0.0060, z - 0.0165), (0.0100, z - 0.0120), (0.0100, z - 0.0070), (0.0065, z - 0.0032)], (x, y, 0), S.dark, seg=14)
    for k in range(3):
        a = math.radians(90 + 24 + 120 * k)
        pipe(f'piano_rec_leg{k}', [(x + 0.004 * math.cos(a), y + 0.004 * math.sin(a), z - 0.012), (x + 0.046 * math.cos(a), y + 0.046 * math.sin(a), SHELF + 0.0036)], [0.0040, 0.0030], S.dark, seg=8)


def thing_tape(S, _):
    """A small tape player, and the tape "Golden Dreams, take 1" leaning on it."""
    x, y = LEFT
    M = Matrix.Translation((x - 0.030, y + 0.028, SHELF + 0.0004)) @ Matrix.Rotation(math.radians(12), 4, 'Z')
    body = [slab('piano_tape_player', rounded(rect(-0.059, 0.059, -0.044, 0.044), 0.007, 3), 0.0, 0.029, S.blue, r=0.003),
            slab('piano_tape_door', rounded(rect(-0.050, 0.036, -0.036, 0.030), 0.004, 2), 0.02905, 0.0315, S.steel, r=0.0008, seg=1),
            slab('piano_tape_window', rounded(rect(-0.034, 0.018, -0.012, 0.012), 0.003, 2), 0.0316, 0.0322, S.glassy, r=0.0002, seg=1)]
    for i in range(3):
        body.append(slab(f'piano_tape_key{i}', rect(0.0415, 0.0530, -0.034 + i * 0.018, -0.020 + i * 0.018), 0.02905, 0.0330, S.orange if i == 0 else S.steel, r=0.0008, seg=1))
    for o in body:
        moved(o, M)
    # The tape itself, leaning on the player's front.
    lean = Matrix.Translation((x + 0.030, y - 0.0405, SHELF + 0.0010)) @ Matrix.Rotation(math.radians(8), 4, 'Z') @ Matrix.Rotation(math.radians(58), 4, 'X')
    tape = [slab('piano_tape_case', rounded(rect(-0.0502, 0.0502, 0.0, 0.0638), 0.003, 2), 0.0, 0.0095, S.dark, r=0.001),
            slab('piano_tape_label', rounded(rect(-0.0450, 0.0450, 0.0170, 0.0590), 0.002, 2), 0.00955, 0.00985, S.paper, r=0.0001, seg=1),
            slab('piano_tape_stripe', rect(-0.0450, 0.0450, 0.0215, 0.0300), 0.0099, 0.0101, S.orange, r=0.0001, seg=1),
            slab('piano_tape_slot', rounded(rect(-0.0290, 0.0290, 0.0245, 0.0375), 0.006, 3), 0.01015, 0.0104, S.dark, r=0.0001, seg=1)]
    for s in (-1, 1):
        tape.append(round_(f'piano_tape_reel{s}', [(0.0048, 0.01045), (0.0048, 0.0112), (0.0030, 0.0112), (0.0030, 0.0106)], (s * 0.0205, 0.0310, 0), S.white, seg=12))
    for o in tape:
        moved(o, lean)
    words('piano_tape_name', 'Golden Dreams', 0.0098, S.dark, lean @ Matrix.Translation((0, 0.0517, 0.0099)), 'Inkfree.ttf', 0.0002, 1)
    words('piano_tape_take', 'take 1, coughs and all', 0.0066, S.dark, lean @ Matrix.Translation((0, 0.0424, 0.0099)), 'Inkfree.ttf', 0.0002, 1)


def thing_box(S, _):
    """A small music box, open: the drum with its pins and the comb it plays, the crank at its side."""
    x, y = LEFT
    M = Matrix.Translation((x - 0.030, y - 0.018, SHELF + 0.0004)) @ Matrix.Rotation(math.radians(14), 4, 'Z')
    w, d, h, t = 0.066, 0.046, 0.040, 0.005
    parts = [slab('piano_box_floor', rounded(rect(-w - 0.001, w + 0.001, -d - 0.001, d + 0.001), 0.003, 2), 0.0, 0.005, S.wood_x, r=0.001, seg=1)]
    for i, (a, b) in enumerate((((-w, w), (-d, -d + t)), ((-w, w), (d - t, d)), ((-w, -w + t), (-d + t + 0.0002, d - t - 0.0002)), ((w - t, w), (-d + t + 0.0002, d - t - 0.0002)))):
        parts.append(slab(f'piano_box_wall{i}', rect(*a, *b), 0.0052, h, S.wood_x, r=0.0008, seg=1))
    a = Vector((-0.004, -0.013, 0.023))
    parts += [round_('piano_box_drum', [(0.004, -0.036), (0.0115, -0.0355), (0.0115, 0.0355), (0.004, 0.036)], a, S.brass, seg=24, axis='X'),
              slab('piano_box_plate', rect(-0.050, 0.050, -0.034, 0.030), 0.0052, 0.0072, S.brass, r=0.0005, seg=1),
              slab('piano_box_comb_foot', rect(-0.040, 0.032, 0.010, 0.026), 0.0074, 0.0205, S.steel, r=0.0006, seg=1)]
    pins = []
    rnd = np.random.RandomState(4)
    for i in range(18):
        px = -0.037 + i * 0.0040
        parts.append(slab(f'piano_box_tooth{i}', rect(px, px + 0.0030, 0.0004, 0.024), 0.0207, 0.0219, S.steel, r=0.0003, seg=1, angle=0))
        for q in rnd.uniform(0, 2 * math.pi, 3):
            o = Vector((0, math.cos(q), math.sin(q)))
            s, c = Vector((1, 0, 0)), a + Vector((px + 0.0015 + 0.004, 0, 0))
            u = o.cross(s)
            pins.append(([[c + o * r + s * i_ + u * j_ for i_, j_ in ((-0.0005, -0.0005), (0.0005, -0.0005), (0.0005, 0.0005), (-0.0005, 0.0005))] for r in (0.0114, 0.0126)], False, True))
    parts.append(loose('piano_box_pins', pins, S.brass, 0))
    parts.append(pipe('piano_box_crank', [a + Vector(q) for q in ((-0.0365, 0, 0), (-w + 0.004 - 0.006, 0, 0), (-w + 0.004 - 0.0095, 0, -0.003), (-w + 0.004 - 0.0095, -0.004, 0.014), (-w + 0.004 - 0.011, -0.005, 0.0175), (-w + 0.004 - 0.022, -0.005, 0.0175))], 0.0018, S.brass, seg=8))
    parts.append(round_('piano_box_grip', [(0.002, -0.018), (0.0055, -0.015), (0.0045, -0.010), (0.0052, -0.002), (0.003, 0)], a + Vector((-w + 0.004 - 0.0222, -0.005, 0.0175)), S.wood_x, seg=12, axis='X'))
    lid_ = slab('piano_box_lid', rounded(rect(-w - 0.001, w + 0.001, 0.0, 2 * d + 0.001), 0.003, 2), 0.0, 0.006, [S.wood_x, S.inlay], r=0.001, seg=1, under=1, drawn=True)
    parts.append(moved(lid_, Matrix.Translation((0, d + 0.0012, h + 0.0015)) @ Matrix.Rotation(math.radians(-72), 4, 'X') @ Matrix.Rotation(math.radians(180), 4, 'Z')))
    for o in parts:
        moved(o, M)


# ---------- the three looks ----------
class Style:
    hull, lid_kind, stick_kind, lid_thick, name = False, 'baked', 'baked', 0.018, None

    def __init__(self, **k):
        self.__dict__.update(k)


def shared(M):
    """What all three need, in every look the same."""
    lacquer = principled('pl_black', (0.006, 0.006, 0.007), 0.24)
    lacquer.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.35
    lacquer.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.3
    lacquer.node_tree.nodes['Principled BSDF'].inputs['Coat Roughness'].default_value = 0.10
    gold = principled('pl_gold', (0.62, 0.36, 0.10), 0.36, 0.75)
    return dict(lacquer=lacquer, gold=gold, white=principled('pl_key_white', (0.83, 0.81, 0.75), 0.16), black=principled('pl_key_black', (0.010, 0.010, 0.011), 0.28), brass=principled('pl_brass', (0.72, 0.47, 0.16), 0.24, 0.9),
                steel=principled('pl_steel', (0.55, 0.56, 0.58), 0.28, 0.9), copper=principled('pl_copper', (0.62, 0.27, 0.12), 0.32, 0.9), felt=principled('pl_felt', (0.30, 0.012, 0.018), 0.95), cloth=principled('pl_cloth', (0.62, 0.58, 0.50), 0.95),
                head=principled('pl_head', (0.012, 0.012, 0.013), 0.4), board=wood('pl_board', (0.44, 0.25, 0.10), (0.62, 0.39, 0.18), 0.4, 'Y', 0.12, scale=2.2), beam=wood('pl_beam', (0.30, 0.17, 0.08), (0.42, 0.25, 0.12), 0.5, 'X', 0.2),
                wheel=principled('pl_wheel', (0.60, 0.38, 0.13), 0.32, 0.85), paper=M['paper'], dark=principled('pl_dark', (0.022, 0.022, 0.025), 0.42), glassy=principled('pl_glassy', (0.008, 0.012, 0.012), 0.08), ribbon=principled('pl_ribbon', (0.20, 0.012, 0.020), 0.7),
                cloth_book=principled('pl_cloth_book', (0.055, 0.075, 0.130), 0.85), pencil=principled('pl_pencil', (0.62, 0.30, 0.03), 0.4), blue=principled('pl_blue', (0.035, 0.075, 0.17), 0.35, 0.3), orange=principled('pl_orange', (0.80, 0.20, 0.02), 0.5),
                wood_x=wood('pl_walnut_x', (0.085, 0.036, 0.015), (0.235, 0.112, 0.050), 0.36, 'X', 0.5, 0.05), wood_y=wood('pl_walnut_y', (0.085, 0.036, 0.015), (0.235, 0.112, 0.050), 0.36, 'Y', 0.5, 0.05),
                wood_z=wood('pl_walnut_z', (0.085, 0.036, 0.015), (0.235, 0.112, 0.050), 0.36, 'Z', 0.5, 0.05), leather=folder_picture().material('pl_leather', rough=0.5), inlay=khatam().material('pl_khatam', rough=0.3, again=True, coat=0.4))


def desk_strut(S):
    for s in (-1, 1):
        pipe(f'piano_desk_strut{s}', [on_page(s * 0.20, 0.050, -0.0236), Vector((s * 0.20, -0.604, SHELF + 0.0045))], 0.0032, S.brass, seg=8)


def ledge(S, mat, w=0.315):
    leaning('piano_desk_ledge', rounded(rect(-w, w, -0.0100, 0.0125), 0.003, 2), 0, 0.005, mat, r=0.001)
    o = bpy.data.objects['piano_desk_ledge']
    # Built lying in the pages' plane, it is turned to stand out from it, its top where the pages end.
    moved(o, PAGES @ Matrix.Translation((0, -0.1425, 0)) @ STAND @ PAGES.inverted())
    leaning('piano_desk_lip', rect(-w + 0.003, w - 0.003, -0.1424, -0.1402), 0.0092, 0.0120, S.brass, r=0.0006)


def look_a(M, E):
    """A concert grand in deep black lacquer, figured walnut inside, brass and gold."""
    c = shared(M)
    burr = wood('pl_burr', (0.050, 0.018, 0.008), (0.330, 0.150, 0.058), 0.2, 'Y', 1.5, 1.0, 0.55)
    S = Style(**c, case=c['lacquer'], bed=c['lacquer'], inner=wood('pl_burr_round', (0.050, 0.018, 0.008), (0.330, 0.150, 0.058), 0.2, 'drawn', 1.5, 1.0, 0.55), lid_out=c['lacquer'], lid_in=burr, stick_mat=c['lacquer'], name='BEHBOD',
              hide=principled('pl_hide', (0.030, 0.012, 0.010), 0.38), stick=lambda L: [(0.0072, 0.0075), (0.012, 0.0085), (L * 0.30, 0.0088), (L * 0.52, 0.0100), (L * 0.70, 0.0088), (L - 0.030, 0.0070), (L - 0.0162, 0.0070)])

    def posts(S, top):
        for s in (-1, 1):
            # The lyre: two arms that swing out and in again.
            pts = spline([(s * 0.052, -0.55, 0.1218), (s * 0.090, -0.55, 0.190), (s * 0.108, -0.55, 0.285), (s * 0.082, -0.55, 0.385), (s * 0.046, -0.55, 0.470), (s * 0.050, -0.55, 0.560), (s * 0.078, -0.55, top - 0.0298)], 5)
            pipe(f'piano_lyre_arm{s}', pts, [0.0165 - 0.0045 * math.sin(math.pi * i / (len(pts) - 1)) for i in range(len(pts))], S.case, seg=12, caps=(False, False))
    S.posts = posts
    rim(S), front(S), iron(S), strung(S), lid(S), keys(S), lyre(S)
    # A brass bead round the foot of the case.
    band('piano_bead', -0.0010, 0.0016, 0.6460, 0.6500, S.brass, lo=1)
    for i, (x, y, a) in enumerate(LEGS):
        top = under(i)
        if i == 2:
            block('piano_tail_block', (x - 0.085, x + 0.085), (y - 0.085, y + 0.085), (0.690, 0.7748), S.beam, r=0.003)
        round_(f'piano_leg{i}', [(0.0200, 0.1052), (0.0310, 0.1090), (0.0350, 0.1160), (0.0350, 0.1230), (0.0285, 0.1310), (0.0270, 0.1370), (0.0320, 0.1450), (0.0320, 0.1510), (0.0265, 0.1600), (0.0470, 0.4900), (0.0520, 0.5250), (0.0500, 0.5480), (0.0400, 0.5620), (0.0390, 0.5700), (0.0520, 0.5800), (0.0560, 0.5900), (0.0560, top)], (x, y, 0), S.case, seg=28, shape=lambda t, j: 1 + (0.030 * math.cos(12 * t) if 8 <= j <= 10 else 0))
        wheel(f'piano_wheel{i}', S, x, y, a)
    top = [(-0.350, -0.1465), (0.350, -0.1465), (0.350, 0.062)]
    crown = spline([(0.350, 0.062), (0.338, 0.092), (0.300, 0.102), (0.262, 0.112), (0.215, 0.148), (0.120, 0.170), (0.0, 0.178)], 5)
    leaning('piano_desk', top[:2] + [tuple(p) for p in crown] + [(-p.x, p.y) for p in crown[-2::-1]], -0.0230, -0.0102, [S.case], r=0.0022, seg=2)
    ledge(S, S.case)
    desk_strut(S)
    bench_a(S)
    return S


def carving(S):
    """Eight-pointed stars in relief round the case, with a flower in each, between two lines of marquetry."""
    lo, hi = ARC[14] + 0.010, ARC[-15] - 0.010
    n = round((hi - lo) / 0.196)
    step, z, r = (hi - lo) / n, 0.812, 0.083
    def on(s, h, o):
        i = min(len(ARC) - 2, max(0, int(np.searchsorted(ARC, s)) - 1))
        u = (s - ARC[i]) / (ARC[i + 1] - ARC[i])
        p, w = RIM[i].lerp(RIM[i + 1], u), WAY[i].lerp(WAY[i + 1], u).normalized()
        return Vector((*(p + w * o), h))
    strips, flowers = [], []
    def strap(pts, w, high, low):
        rings, m = [], len(pts)
        for i, q in enumerate(pts):
            a, b = Vector(pts[i - 1]), Vector(pts[(i + 1) % m])
            e, f = (Vector(q) - a).normalized(), (b - Vector(q)).normalized()
            k = Vector((-(e.y + f.y), e.x + f.x)) / (1 + e.dot(f))
            rings.append([on(q[0] + k.x * d, q[1] + k.y * d, o) for d, o in ((-w, low), (-w * 0.55, high), (w * 0.55, high), (w, low))])
        strips.append((rings + rings[:1], False, False))
    for i in range(n):
        c = lo + step * (i + 0.5)
        sq = lambda turn, k: [(c + r * k * math.cos(turn + math.pi / 2 * j), z + r * k * math.sin(turn + math.pi / 2 * j)) for j in range(4)]
        side = lambda q: [tuple(Vector(a).lerp(Vector(b), t)) for a, b in zip(q, q[1:] + q[:1]) for t in (0, 0.25, 0.5, 0.75)]
        strap(side(sq(0, 1.0)), 0.0048, 0.0050, -0.0010)
        strap(side(sq(math.pi / 4, 1.0)), 0.0048, 0.0028, -0.0026)
        petal = [(0.030 * k * math.cos(math.pi * j / 8), 0.030 * k * math.sin(math.pi * j / 8)) for j in range(16) for k in (0.62 if j % 2 else 1,)]
        rings = [[on(c + q * x, z + q * y, o) for x, y in petal] for q, o in ((1.0, -0.0010), (0.84, 0.0030), (0.30, 0.0022), (0.16, 0.0058))]
        flowers.append((rings, False, True))
        if i:
            for s in (-1, 1):
                m = lo + step * i
                flowers.append(([[on(m + q * x, z + s * 0.052 + q * y, o) for x, y in ((0.022, 0), (0, 0.030), (-0.022, 0), (0, -0.030))] for q, o in ((1.0, -0.0010), (0.55, 0.0036), (0.10, 0.0044))], False, True))
    loose('piano_carving', strips, S.pale, 30)
    loose('piano_flowers', flowers, S.gilt, 35)


def look_b(M, E):
    """Warm walnut with Persian work: carved stars, marquetry, an inlaid lid, a pierced desk, a bench in shawl cloth."""
    c = shared(M)
    dark, light = (0.085, 0.036, 0.015), (0.235, 0.112, 0.050)
    S = Style(**c, case=wood('pl_walnut', dark, light, 0.36, 'drawn', 0.5, 0.05), bed=c['wood_x'], inner=wood('pl_walnut_in', (0.13, 0.060, 0.026), (0.33, 0.165, 0.075), 0.28, 'drawn', 1.0, 0.5), lid_out=wood('pl_lid', dark, light, 0.42, 'Y', 0.7, 0.05, 0.7),
              lid_in=lid_picture().material('pl_inlay', wood('pl_lid_in', dark, light, 0.36, 'Y', 0.7, 0.2, 0.7), metal=0.35), stick_mat=c['wood_z'], pale=wood('pl_pale', (0.26, 0.135, 0.060), (0.44, 0.25, 0.115), 0.36, 'drawn', 0.4, 0.3), gilt=principled('pl_gilt', (0.66, 0.40, 0.13), 0.34, 0.7),
              hide=boteh().material('pl_boteh', rough=0.9, again=True), stick=lambda L: [(0.0072, 0.0060), (0.018, 0.0110), (0.030, 0.0065), (L * 0.22, 0.0080), (L * 0.40, 0.0095), (L * 0.46, 0.0065), (L * 0.50, 0.0135), (L * 0.54, 0.0065), (L * 0.60, 0.0095), (L * 0.80, 0.0080), (L - 0.042, 0.0062), (L - 0.030, 0.0105), (L - 0.0162, 0.0065)])

    def posts(S, top):
        for s in (-1, 1):
            prof = [(0.014, 0.1218), (0.019, 0.130), (0.012, 0.142), (0.0135, 0.170), (0.021, 0.240), (0.014, 0.290), (0.019, 0.300), (0.014, 0.310), (0.0125, 0.400), (0.019, 0.470), (0.0225, 0.510), (0.0135, 0.560), (0.018, 0.575), (0.018, top - 0.0302)]
            round_(f'piano_lyre_arm{s}', prof, (s * 0.074, -0.55, 0), S.wood_z, seg=16)
    S.posts = posts
    rim(S)
    S.case = c['wood_x']
    front(S), iron(S), strung(S), lid(S), keys(S), lyre(S)
    carving(S)
    band('piano_khatam_low', -0.0010, 0.0010, 0.6900, 0.7080, S.inlay)
    band('piano_khatam_high', -0.0010, 0.0010, 0.9160, 0.9340, S.inlay)
    for z in (0.6865, 0.7083, 0.9125, 0.9343):
        band(f'piano_line{z}', -0.0010, 0.0018, z, z + 0.0032, S.gilt)
    for s in (-1, 1):
        moved(slab(f'piano_fall_inlay{s}', rounded(sorted_box(s * 0.075, s * 0.66, -0.0050, 0.0050), 0.003, 1), 0.0002, 0.0008, S.inlay, r=0.0002, seg=1, drawn=True), NAME)
    words('piano_name', 'Behbod', 0.022, S.gilt, NAME, 'VIVALDII.TTF')
    for i, (x, y, a) in enumerate(LEGS):
        top = under(i)
        if i == 2:
            block('piano_tail_block', (x - 0.085, x + 0.085), (y - 0.085, y + 0.085), (0.690, 0.7748), S.beam, r=0.003)
        prof = [(0.0200, 0.1052), (0.0300, 0.1090), (0.0360, 0.1180), (0.0300, 0.1290), (0.0225, 0.1380), (0.0250, 0.1500), (0.0330, 0.2100), (0.0420, 0.2650), (0.0440, 0.2850), (0.0320, 0.3020), (0.0380, 0.3110), (0.0380, 0.3230), (0.0270, 0.3340), (0.0350, 0.3600), (0.0530, 0.4100), (0.0620, 0.4600), (0.0590, 0.5050), (0.0420, 0.5450), (0.0320, 0.5600), (0.0460, 0.5720), (0.0520, 0.5820), (0.0520, top)]
        round_(f'piano_leg{i}', prof, (x, y, 0), S.wood_z, seg=40, shape=lambda t, j: 1 + (0.085 * (abs(math.cos(5 * t)) - 0.6) if 13 <= j <= 17 else 0.05 * (abs(math.cos(5 * t)) - 0.6) if 6 <= j <= 8 else 0))
        round_(f'piano_leg_ring{i}', [(0.0382, 0.3125), (0.0398, 0.3140), (0.0398, 0.3200), (0.0382, 0.3215)], (x, y, 0), S.gilt, seg=28)
        wheel(f'piano_wheel{i}', S, x, y, a)
    desk_lattice(S)
    ledge(S, S.wood_x, 0.415)
    desk_strut(S)
    bench_b(S)
    return S


def desk_lattice(S):
    """The Persian desk: a frame with a pointed crest, a plain board behind the pages and star lattice on both sides."""
    W, h0, h1 = 0.445, -0.1465, 0.1300
    crest_ = [tuple(p) for p in spline([(W, 0.105), (W - 0.010, 0.1300), (0.330, 0.1370), (0.255, 0.1500), (0.150, 0.1640), (0.060, 0.1780), (0.0, 0.2080)], 5)]
    outer = [(-W, h0), (W, h0)] + crest_ + [(-x, y) for x, y in crest_[-2::-1]]
    o = cad.obj_from('piano_desk', slab_mesh(outer, -0.0230, -0.0102), S.wood_x)
    holes = [cad.obj_from(f'cut{s}', slab_mesh(sorted_box(s * 0.2650, s * (W - 0.020), h0 + 0.024, h1 - 0.026), -0.03, 0.0)) for s in (-1, 1)]
    cad.cut(o, holes)
    cad.bevel(o, 0.0016, 1, 40)
    o.data.transform(Matrix.Translation(P((0, 0, 0))) @ PAGES)
    keep(finish(o, 30))
    bars = []
    def strut(a, b, w, c0, c1):
        a, b = Vector(a), Vector(b)
        t = (b - a).normalized()
        n = Vector((-t.y, t.x)) * w
        bars.append(([[on_page(*(q + n * k), c) for k, c in ((-1, c0), (1, c0), (1, c1), (-1, c1))] for q in (a, b)], False, False))
    for s in (-1, 1):
        x0, x1, y0, y1 = *sorted((s * 0.2650, s * (W - 0.020))), h0 + 0.024, h1 - 0.026
        cols, rows = 4, 4
        cw, ch = (x1 - x0) / cols, (y1 - y0) / rows
        for i in range(cols):
            for j in range(rows):
                cx, cy = x0 + cw * (i + 0.5), y0 + ch * (j + 0.5)
                for turn, f in ((0, 0.5), (1, 0.3535)):
                    q = [(cx + cw * f * a, cy + ch * f * b) for a, b in (((-1, -1), (1, -1), (1, 1), (-1, 1)) if turn else ((1, 0), (0, 1), (-1, 0), (0, -1)))]
                    for k in range(4):
                        strut(q[k], q[(k + 1) % 4], 0.0019, -0.0195 - 0.0008 * turn - 0.0004 * (k % 2), -0.0143 + 0.0008 * turn + 0.0004 * (k % 2))
    loose('piano_desk_lattice', bars, S.pale, 30)
    leaning('piano_desk_star', star((0, 0.1850), 0.0120, 8), -0.0100, -0.0082, S.gilt, r=0.0004)


def look_c(M, E):
    """A white shell on slim brass legs, the lid clear, so the gold frame and the strings are what one sees."""
    c = shared(M)
    shell_ = principled('pl_shell', (0.74, 0.725, 0.69), 0.22)
    shell_.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value = 0.2
    clear = principled('pl_clear', (0.93, 0.975, 0.97), 0.0, transmission=1.0)
    clear.node_tree.nodes['Principled BSDF'].inputs['IOR'].default_value = 1.2
    clear.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.12
    c['gold'] = principled('pl_gold_c', (0.70, 0.42, 0.13), 0.30, 0.8)
    S = Style(**c, hull=True, case=shell_, bed=shell_, inner=shell_, lid_out=clear, lid_in=clear, lid_kind='glass', lid_thick=0.012, stick_mat=c['brass'], name=None, hide=principled('pl_hide_c', (0.018, 0.075, 0.082), 0.75),
              stick=lambda L: [(0.0072, 0.0050), (L * 0.5, 0.0050), (L - 0.0162, 0.0050)])

    def posts(S, top):
        # One flat blade with a slot, instead of a lyre.
        o = cad.obj_from('piano_lyre_arm', slab_mesh(rounded(sorted_box(-0.075, 0.075, 0.1222, top - 0.0302), 0.004, 1), -0.011, 0.011), S.case)
        cad.cut(o, [cad.obj_from('cut', slab_mesh(rounded(sorted_box(-0.052, 0.052, 0.170, 0.590), 0.050, 6), -0.05, 0.05))])
        cad.bevel(o, 0.003, 2, 40)
        o.data.transform(Matrix.Translation(P((0, 0, 0))) @ Matrix.Translation((0, -0.55, 0)) @ STAND)
        keep(finish(o, 30))
    S.posts = posts
    rim(S), front(S), iron(S), strung(S), lid(S), keys(S), lyre(S)
    words('piano_name', 'behbod', 0.018, S.brass, NAME)
    for i, (x, y, a) in enumerate(LEGS):
        top = under(i)
        if i == 2:
            block('piano_tail_block', (x - 0.085, x + 0.085), (y - 0.085, y + 0.085), (0.690, 0.7748), S.beam, r=0.003)
        lean = ((-0.050, 0.035) if i == 0 else (0.050, 0.035) if i == 1 else (0.0, -0.060))
        round_(f'piano_leg_seat{i}', [(0.046, top), (0.046, top - 0.006), (0.040, top - 0.010)][::-1], (x - lean[0] * 0.6, y + lean[1], 0), S.brass, seg=24)
        pipe(f'piano_leg{i}', [(x, y, 0.1052), (x, y, 0.1200), (x - lean[0] * 0.02, y + lean[1] * 0.03, 0.135), (x - lean[0] * 0.3, y + lean[1] * 0.5, 0.40), (x - lean[0] * 0.6, y + lean[1], top - 0.0102)], [0.0165, 0.0165, 0.0135, 0.0190, 0.0270], S.brass, seg=20, caps=(True, True))
        wheel(f'piano_wheel{i}', S, x, y, a)
    leaning('piano_desk', rounded(rect(-0.330, 0.330, -0.1465, 0.1640), 0.030, 5), -0.0205, -0.0102, clear, r=0.0015, kind='glass')
    ledge(S, S.brass, 0.332)
    desk_strut(S)
    # A line of warm light under the case's inner edge, over the strings.
    q = [(p - n * (T + 0.0004), n) for p, n in zip(RIM, WAY) if p.y > -0.50]
    skin('piano_led', [[(*(p - n * d), z) for d, z in ((0, 0.9560), (0, 0.9620), (0.0030, 0.9605), (0.0030, 0.9575))] for p, n in q], E['warm_soft'], angle=0, kind='emit')
    bench_c(S)
    return S


OLD = ('piano_body', 'piano_lid', 'piano_prop', 'piano_key', 'piano_black', 'piano_music_desk', 'piano_leg', 'piano_pedals', 'piano_bench', 'bench_leg', 'pianolamp_')


def swap(M, E, px, py, z):
    """Today's piano, lamp and bench taken away and the chosen look put in their place."""
    gone = [o for kind in ('baked', 'emit') for o in GROUPS['piano'][kind] if o.name.startswith(OLD)]
    for kind in ('baked', 'emit'):
        GROUPS['piano'][kind][:] = [o for o in GROUPS['piano'][kind] if o not in gone]
    for o in gone:
        bpy.data.objects.remove(o)
    with at((px, py, z)):
        S = {'a': look_a, 'b': look_b, 'c': look_c}[LOOK](M, E)
        own = 'abc'.index(LOOK) + 1
        kit = lambda k, d: int(arg(k, d))
        light, watts = (lamp_bar, lamp_lantern, lamp_arc)[kit('pianolamp', own) - 1](S, E)
        (pages_book, pages_folder, pages_loose)[kit('pianopages', own) - 1](S)
        {1: thing_recorder, 2: thing_tape, 3: thing_box}[kit('pianothing', {1: 1, 2: 3, 3: 2}[own])](S, E)
        o = bpy.data.objects['L_pianolamp']
        o.location, o.data.energy = P(light), watts
