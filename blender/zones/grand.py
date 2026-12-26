"""The grand piano, its bench and what stands on it: a concert grand in black lacquer with figured walnut inside, a brass reading
bar, a bound book of music and a tape of Golden Dreams, take 1. All in one light map of their own; web/src/grand.js draws it, with
its shine, its 88 keys that go down, its strings and the bench he pulls in.

Measures are from the piano's middle on the dais: x to the right of whoever plays, y away from them, z up. The keys, the seat and
the open pages stay where he sits and plays (lib/sitposes.py, web/src/pure/sheet.js: ON_PAGES)."""
import math
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from lib import cad
from lib.core import at, link, node_mat, principled, zone, GROUPS, META, P

KEY_W, KEY_F, KEY_N, KEY_B = 1.36 / 52, -1.04, -0.967, -0.8748     # a white key's room, its front, where it narrows, the back
WHITE, BLACK, DIP = 0.7625, 0.782, 0.010
SHARP = {1: -0.10, 3: 0.10, 6: -0.13, 8: 0.0, 10: 0.13}            # how far each black key stands from between its two whites
HALF, T, TOP, LOW, FRONT = 0.745, 0.049, 0.98, 0.635, -1.055       # the case: half its width, its wall, its top, its foot, its arms' ends
IN = HALF - T
BENDS = [(0.745, -0.75), (0.745, -0.42), (0.728, -0.24), (0.66, -0.07), (0.52, 0.08), (0.385, 0.22), (0.285, 0.38), (0.22, 0.55), (0.172, 0.70),
         (0.10, 0.84), (-0.03, 0.955), (-0.20, 1.015), (-0.38, 1.03), (-0.55, 0.995), (-0.67, 0.90), (-0.73, 0.76), (-0.745, 0.58), (-0.745, 0.30)]
SHELF, IRON, FOLD, AXIS = 0.8115, 0.845, -0.50, (-0.755, 0.9825)   # the pages' shelf, the iron frame's top, where the lid folds, its hinge
PAGE, UP, OUT = Vector((0, -0.7562, 0.9603)), Vector((0, 0.2079, 0.9781)), Vector((0, -0.9781, 0.2079))   # the open pages' middle, up them, toward him
BACK = 0.11          # how far the bench stands back when nobody sits there; he pulls it in


# ---------- shapes ----------
def finish(o, angle=34):
    # A piece small or flat enough keeps flat faces; a curved one shades round, its flat faces flat.
    cad.smooth(o, angle)
    o['smooth'] = True
    return o


def keep(o, kind='baked'):
    GROUPS['grand'][kind].append(o)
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


def slab(name, poly, z0, z1, mats, r=0.002, top=0, side=0, under=0, seg=2, base=True, angle=34):
    """A flat outline with thickness and rounded edges."""
    if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, [*poly[1:], poly[0]])) < 0:
        poly = poly[::-1]
    ring = lambda d, z: [(x, y, z) for x, y in (inset(poly, d) if d else poly)]
    arc = [math.pi / 2 * k / seg for k in range(seg + 1)]
    rings = ([ring(r - r * math.sin(t), z0 + r - r * math.cos(t)) for t in arc] if base else [ring(0, z0)]) + [ring(r - r * math.cos(t), z1 - r + r * math.sin(t)) for t in arc]
    last = len(rings) - 1
    of = lambda i, k: (under if i == 0 else top) if k < 0 else under if base and i < seg else top if i >= last - seg else side
    return skin(name, rings, mats, of, caps=(base, True), angle=angle)


def block(name, x, y, z, mat, r=0.0015):
    """A box from its three spans, its edges broken."""
    return slab(name, [(x[0], y[0]), (x[1], y[0]), (x[1], y[1]), (x[0], y[1])], z[0], z[1], mat, r=r, seg=1)


def along(name, prof, x0, x1, mat):
    """A side view (y, z), going round once, run across from x0 to x1."""
    return skin(name, [[(x, y, z) for y, z in prof] for x in (x0, x1)], mat)


def round_(name, prof, c, mats, seg=24, of=None, shape=None, caps=(True, True), axis='Z', angle=34):
    """A profile of (radius, height) turned about an axis through `c`; `shape(t, i)` makes ring i a flower or a star."""
    k = shape or (lambda t, i: 1.0)
    turn = {'Z': lambda x, y, z: (x, y, z), 'X': lambda x, y, z: (z, x, y), 'Y': lambda x, y, z: (y, z, x)}[axis]
    rings = [[Vector(c) + Vector(turn(r * k(t, i) * math.cos(t), r * k(t, i) * math.sin(t), h)) for t in (2 * math.pi * j / seg for j in range(seg))] for i, (r, h) in enumerate(prof)]
    return skin(name, rings, mats, of, caps=caps, angle=angle)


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


def leaning(name, poly, c0, c1, mats, r=0.0015, seg=1):
    """A flat outline (across, up) standing in the pages' plane, from `c0` to `c1` toward him."""
    return moved(slab(name, poly, c0, c1, mats, r=r, seg=seg), PAGES)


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
        cut = [(-r, b), (-r * 0.3, b + r * 0.3), (0, b + r), (0, t - r), (-r * 0.3, t - r * 0.3), (-r, t), (-T + r, t), (-T + r * 0.3, t - r * 0.3), (-T, t - r), (-T, b + r), (-T + r * 0.3, b + r * 0.3), (-T + r, b)]
        rings.append([(*(p + n * o), z) for o, z in cut])
    skin('piano_rim', rings, [S.lacquer, S.burr_round], lambda i, k: 1 if k == 8 and 14 <= i < len(RIM) - 15 else 0, to=lambda i, k: (ARC[i], rings[i][k][2]))


def bead(S):
    """A brass bead round the foot of the case."""
    lo, (o0, o1, z0, z1) = 1, (-0.0010, 0.0016, 0.6460, 0.6500)
    skin('piano_bead', [[(*(p + n * o), z) for o, z in ((o0, z0), (o1, z0), (o1, z1), (o0, z1))] for p, n in list(zip(RIM, WAY))[lo:len(RIM) - lo]], S.brass)


# ---------- keys ----------
def keys(S):
    """88 keys, each its own piece with its number on it, so that the page can turn it about AXLE: its front falls by DIP."""
    whites, x, blacks = {}, -0.68, {}
    for m in range(21, 109):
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
        slab(f'piano_key_{m}', poly, WHITE - 0.024, WHITE, S.white, r=0.0007, seg=1, base=False, angle=0)['part'] = m - 20
    for m, x in blacks.items():
        ring = lambda w, y0, z: [(x - w, y0, z), (x + w, y0, z), (x + w, KEY_B, z), (x - w, KEY_B, z)]
        skin(f'piano_key_{m}', [ring(hw, KEY_N + 0.001, WHITE - 0.012), ring(hw, KEY_N + 0.0015, WHITE + 0.002), ring(0.0052, -0.9585, BLACK - 0.0035), ring(0.0045, -0.9545, BLACK - 0.0008), ring(0.0036, -0.9515, BLACK)],
             S.black, caps=(False, True))['part'] = m - 20


AXLE = (-0.640, WHITE - 0.012)

# Where the name stands: flat on the fall's curve, facing up toward him.
NAME = Matrix.Translation((0, -0.8550, 0.80285)) @ Matrix.Rotation(math.radians(30.8), 4, 'X') @ Matrix.Translation((0, 0, 0.0003))


def front(S):
    """What holds the keys: the bed, the slip before them, the cheeks beside them, the fall behind, and the pages' shelf."""
    a = IN - 0.0008
    block('piano_keybed', (-a, a), (-1.0445, -0.556), (0.668, 0.7235), S.lacquer, r=0.002)
    slab('piano_slip', [(-a, -1.0575), (a, -1.0575), (a, -1.0452), (-a, -1.0452)], 0.6655, 0.7485, S.lacquer, r=0.004)
    for s in (-1, 1):
        slab(f'piano_cheek{s}', [(x, y) for x, y in sorted_box(s * 0.6813, s * a, -1.0445, -0.8705)], 0.7238, 0.7765, S.lacquer, r=0.004)
    slab('piano_name_felt', [(-0.6805, -0.8742), (0.6805, -0.8742), (0.6805, -0.8705), (-0.6805, -0.8705)], WHITE + 0.0006, WHITE + 0.0052, S.felt, r=0.0008, seg=1)
    fall = [(-0.8700, 0.7690)] + [(-0.8700 + 0.030 * (1 - math.cos(t)), 0.7760 + 0.0310 * math.sin(t)) for t in (math.pi / 2 * k / 8 for k in range(9))] + [(-0.8345, 0.8092), (-0.8310, 0.8110), (-0.8265, 0.8112), (-0.8060, 0.8112), (-0.8060, 0.7690)]
    along('piano_fall', fall, -a, a, S.lacquer)
    block('piano_shelf', (-a, a), (-0.8045, -0.5670), (0.7930, SHELF), S.lacquer, r=0.002)
    block('piano_shelf_back', (-a, a), (-0.5665, -0.5560), (0.7930, 0.8560), S.lacquer, r=0.002)
    words('piano_name', 'BEHBOD', 0.018, S.brass, NAME)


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
    """The soundboard, its bridges and the dampers; the strings and their pins are drawn by the page (web/src/pure/grand.js)."""
    slab('piano_board', bay(T + 0.0006, -0.5535), 0.775, 0.786, S.board, r=0.001, seg=1)
    for i, y in enumerate((-0.30, 0.12, 0.52)):
        x0, x1 = span(y, T)
        block(f'piano_brace{i}', (x0 + 0.02, x1 - 0.02), (y - 0.026, y + 0.026), (0.690, 0.7748), S.beam, r=0.003)
    felts, heads = [], []
    for n in range(1, 67):
        x, _, L = string_line(n)
        low = n <= 20
        r, rise, start, f = (0.0015, 0.8885, 0.8652, 0.94) if low else (0.0009, 0.8685, 0.8638, 0.80 + 0.08 * (88 - n) / 67)
        if n <= 8:
            r = 0.0021
        z, deep = start + 2 * r + (rise - start) * 0.075 / (L * f) + 0.0006, 0.030 if low else 0.024
        box = lambda y0, y1, w, z: [(x - w, y0, z), (x + w, y0, z), (x + w, y1, z), (x - w, y1, z)]
        felts.append(([box(-0.285 - deep, -0.285 + deep, 0.0052, z + h) for h in (0, 0.006)], True, False))
        heads.append(([box(-0.286 - deep, -0.284 + deep, 0.0052, z + h) for h in (0.0062, 0.0195)], True, True))
    loose('piano_damper_felt', felts, S.cloth, 0)
    loose('piano_dampers', heads, S.head, 0)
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
    z, thick = AXIS[1], 0.018
    leaf = slab('piano_lid', poly, z, z + thick, [S.lacquer, S.burr], r=0.004, under=1)
    corner = [(0.755 - 0.06 + 0.06 * math.cos(t), FOLD + 0.235 + 0.06 * math.sin(t)) for t in (math.pi / 2 * k / 6 for k in range(7))]
    far = [(-x, y) for x, y in corner[::-1]]
    flap = slab('piano_lid_front', [(0.755, FOLD + 0.004), *corner, *far, (-0.755, FOLD + 0.004)], z + thick + 0.0025, z + 2 * thick + 0.0025, [S.lacquer, S.burr], r=0.004, top=1)
    rod = pipe('piano_lid_joint', [(-0.75, FOLD + 0.001, z + thick + 0.0008), (0.75, FOLD + 0.001, z + thick + 0.0008)], 0.0038, S.brass, seg=8)
    mid = P((0, 0, 0))
    for o in (leaf, flap):
        o.data.attributes.new('drawn', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', [v for p in o.data.vertices for v in (p.co.y - mid.y, p.co.x - mid.x - AXIS[0], 0)])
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
    prof = [(0.0072, 0.0075), (0.012, 0.0085), (L * 0.30, 0.0088), (L * 0.52, 0.0100), (L * 0.70, 0.0088), (L - 0.030, 0.0070), (L - 0.0162, 0.0070)]
    pipe('piano_stick', [foot + way * d for d, _ in prof], [r for _, r in prof], S.lacquer, seg=12)
    pipe('piano_stick_cup', [head - way * d for d in (0.016, 0.0155, 0.0022, 0.0003)], [0.0088, 0.0125, 0.0165, 0.0165], S.brass, seg=16)


# ---------- what it stands on ----------
def wheel(name, S, x, y, turn, r=0.032, top=0.105):
    """A brass wheel in its fork, under a leg's foot."""
    M = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(turn, 4, 'Z')
    c = (0, 0.014, r + 0.0006)
    parts = [round_(f'{name}_tyre', [(r * 0.62, -0.0115), (r * 0.92, -0.0115), (r, -0.0075), (r, 0.0075), (r * 0.92, 0.0115), (r * 0.62, 0.0115)], c, S.brass, seg=22, axis='X'),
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
    block('piano_lyre_top', (-0.105, 0.105), (y0 + 0.012, y1 - 0.012), (top - 0.030, top), S.lacquer, r=0.004)
    for s in (-1, 1):
        # Two arms that swing out and in again.
        pts = spline([(s * 0.052, -0.55, 0.1218), (s * 0.090, -0.55, 0.190), (s * 0.108, -0.55, 0.285), (s * 0.082, -0.55, 0.385), (s * 0.046, -0.55, 0.470), (s * 0.050, -0.55, 0.560), (s * 0.078, -0.55, top - 0.0298)], 5)
        pipe(f'piano_lyre_arm{s}', pts, [0.0165 - 0.0045 * math.sin(math.pi * i / (len(pts) - 1)) for i in range(len(pts))], S.lacquer, seg=12, caps=(False, False))
    slab('piano_pedal_box', rounded(sorted_box(-0.135, 0.135, y0 - 0.004, y1 + 0.004), 0.016, 4), 0.066, 0.122, S.lacquer, r=0.006)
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


# ---------- woods ----------
def wood(name, dark, light, rough=0.3, grain='Y', figure=0.6, scale=1.0):
    """Plain wood with its grain along x, y or z; `figure` curls it."""
    def build(nt, b):
        n, k = nt.nodes, nt.links
        mp = n.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = tuple((1.1 if c == grain else 9.0) * scale for c in 'XYZ')
        k.new(n.new('ShaderNodeTexCoord').outputs['Object'], mp.inputs['Vector'])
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
    return node_mat(name, build)


def figured(name, dark, light):
    """Figured walnut lying flat, its grain along y: clouds of dark and light, the year lines that follow them, and the pores, short
    dark strokes less than a millimetre wide."""
    def build(nt, b):
        n, k = nt.nodes, nt.links

        def sums(op, *v):
            m = n.new('ShaderNodeMath')
            m.operation = op
            for i, a in enumerate(v):
                if isinstance(a, (int, float)):
                    m.inputs[i].default_value = a
                else:
                    k.new(a, m.inputs[i])
            return m.outputs[0]

        def noise(at, detail, curl=0.0, rough=0.5):
            t = n.new('ShaderNodeTexNoise')
            t.inputs['Scale'].default_value, t.inputs['Detail'].default_value, t.inputs['Distortion'].default_value, t.inputs['Roughness'].default_value = 1, detail, curl, rough
            k.new(at, t.inputs['Vector'])
            return t.outputs['Fac']

        def place(x, y):
            c = n.new('ShaderNodeCombineXYZ')
            k.new(x, c.inputs[0]), k.new(y, c.inputs[1])
            return c.outputs[0]

        def fade(v, a, c):
            m = n.new('ShaderNodeMapRange')
            m.interpolation_type = 'SMOOTHSTEP'
            k.new(v, m.inputs['Value'])
            m.inputs['From Min'].default_value, m.inputs['From Max'].default_value = a, c
            return m.outputs['Result']
        s = n.new('ShaderNodeSeparateXYZ')
        k.new(n.new('ShaderNodeTexCoord').outputs['Object'], s.inputs[0])
        x, y = s.outputs[0], s.outputs[1]
        figure = place(sums('MULTIPLY', x, 7.9), sums('MULTIPLY', y, 0.97))
        cloud, calm = noise(figure, 7, 3.3, 0.56), noise(figure, 1.5, 3.3)
        ramp = n.new('ShaderNodeValToRGB')
        e = ramp.color_ramp.elements
        e[0].position, e[1].position, e[0].color, e[1].color = 0.375, 0.65, (*dark, 1), (*light, 1)
        ramp.color_ramp.elements.new(0.52).color = (*[(a + c) / 2 * 0.86 for a, c in zip(dark, light)], 1)
        k.new(cloud, ramp.inputs['Fac'])
        year = sums('FRACT', sums('MULTIPLY', calm, 34))
        year = sums('MULTIPLY', fade(year, 0.45, 0.93), sums('SUBTRACT', 1, fade(year, 0.93, 1.0)))
        # The pores run with the figure, not straight through it.
        run = sums('ADD', x, sums('MULTIPLY', calm, 0.05))
        pores = fade(noise(place(sums('MULTIPLY', run, 430), sums('MULTIPLY', y, 16)), 1), 0.60, 0.68)
        streak = noise(place(sums('MULTIPLY', run, 210), sums('MULTIPLY', y, 3.2)), 3)
        shade = sums('MULTIPLY', sums('MULTIPLY', sums('SUBTRACT', 1, sums('MULTIPLY', year, 0.42)), sums('SUBTRACT', 1, sums('MULTIPLY', pores, 0.55))), sums('ADD', 0.55, sums('MULTIPLY', streak, 0.9)))
        out = n.new('ShaderNodeVectorMath')
        out.operation = 'SCALE'
        k.new(ramp.outputs['Color'], out.inputs[0]), k.new(shade, out.inputs['Scale'])
        k.new(out.outputs[0], b.inputs['Base Color'])
    return node_mat(name, build)


# ---------- the bench ----------
SEAT, BMID = 0.57, -1.445 - BACK


def pad(name, hx, hy, z0, z1, dip, nx, ny, mat, rc=0.022, edge=0.030, crease=None):
    """An upholstered top: a cushion with rounded edges, `dip(x, y)` how far it lies under z1; `crease(i, j)`: 1 or -1 where a fold
    runs across that square one way or the other."""
    bm = bmesh.new()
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


def bench(S):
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
    slab('bench_frame', rounded(sorted_box(-hx - 0.004, hx + 0.004, BMID - hy - 0.004, BMID + hy + 0.004), 0.014, 3), 0.4280, 0.4985, S.lacquer, r=0.004)
    for s in (-1, 1):
        round_(f'bench_knob{s}', [(0.007, s * (hx + 0.0042)), (0.007, s * (hx + 0.0085)), (0.0170, s * (hx + 0.0090)), (0.0190, s * (hx + 0.0110)), (0.0190, s * (hx + 0.0185)), (0.0165, s * (hx + 0.0205))], (0, BMID, 0.463), S.brass, seg=20, axis='X')
        for q in (-1, 1):
            x, y = s * (hx - 0.036), BMID + q * (hy - 0.036)
            box = lambda w, z: [(x - w, y - w, z), (x + w, y - w, z), (x + w, y + w, z), (x - w, y + w, z)]
            skin(f'bench_leg{s}{q}', [box(w, z) for w, z in ((0.0130, 0.0005), (0.0140, 0.0015), (0.0150, 0.046))], S.brass, angle=20)
            skin(f'bench_shin{s}{q}', [box(w, z) for w, z in ((0.0165, 0.0462), (0.0290, 0.385), (0.0290, 0.4278))], S.lacquer, angle=20)


# ---------- what stands on it ----------
SPOT, LEFT = (0.525, -0.690), (-0.530, -0.690)       # on the pages' shelf, right and left of the pages


def reading_bar(S, E):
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


SHEET = 0.21, 0.14       # half the open pages


def rect(a0, a1, b0, b1):
    return [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]


def book(S):
    """A bound book of music, open: cloth boards, its pages in two blocks that fall to the fold, a ribbon."""
    w, h = SHEET
    for s in (-1, 1):
        leaning(f'piano_book_board{s}', rounded(sorted_box(s * 0.0045, s * (w + 0.0075), -h - 0.0015, h + 0.0075), 0.004, 2), -0.0094, -0.0066, S.cover, r=0.0008)
        rows = []
        for u in (0.0008, 0.010, 0.030, 0.075, w - 0.0006):
            c = -0.0006 - 0.0050 * math.exp(-u / 0.011)
            rows.append([on_page(s * u, b, c_) for b, c_ in ((-h + 0.0008, -0.0064), (-h + 0.0008, c), (h - 0.0008, c), (h - 0.0008, -0.0064))])
        skin(f'piano_book_leaves{s}', rows, S.paper, angle=30)
    leaning('piano_book_spine', rect(-0.0042, 0.0042, -h - 0.0015, h + 0.0075), -0.0097, -0.0072, S.cover, r=0.0008)
    skin('piano_book_ribbon', [[on_page(0.004 + a + dx, b, c) for dx, c in ((-0.0017, 0.0012), (0.0017, 0.0012), (0.0017, 0.0017), (-0.0017, 0.0017))] for a, b in ((0.0, h + 0.0072), (0.003, 0.09), (0.009, 0.02), (0.011, -0.06), (0.008, -0.118), (0.012, -0.1395))], S.ribbon, angle=30)


def tape(S):
    """A small tape player, and the tape "Golden Dreams, take 1" leaning on it."""
    x, y = LEFT
    M = Matrix.Translation((x - 0.030, y + 0.028, SHELF + 0.0004)) @ Matrix.Rotation(math.radians(12), 4, 'Z')
    body = [slab('piano_tape_player', rounded(rect(-0.059, 0.059, -0.044, 0.044), 0.007, 3), 0.0, 0.029, S.blue, r=0.003),
            slab('piano_tape_door', rounded(rect(-0.050, 0.036, -0.036, 0.030), 0.004, 2), 0.02905, 0.0315, S.steel, r=0.0008, seg=1),
            slab('piano_tape_window', rounded(rect(-0.034, 0.018, -0.012, 0.012), 0.003, 2), 0.0316, 0.0322, S.dark, r=0.0002, seg=1)]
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


def desk(S):
    """What the open book leans on: a crowned board on two struts, its ledge and a brass lip."""
    side = [(-0.350, -0.1465), (0.350, -0.1465), (0.350, 0.062)]
    crown = spline([(0.350, 0.062), (0.338, 0.092), (0.300, 0.102), (0.262, 0.112), (0.215, 0.148), (0.120, 0.170), (0.0, 0.178)], 5)
    leaning('piano_desk', side + [tuple(p) for p in crown] + [(-p.x, p.y) for p in crown[-2::-1]], -0.0230, -0.0102, S.lacquer, r=0.0022, seg=2)
    w = 0.315
    # Built lying in the pages' plane, the ledge is turned to stand out from it, its top where the pages end.
    moved(leaning('piano_desk_ledge', rounded(rect(-w, w, -0.0100, 0.0125), 0.003, 2), 0, 0.005, S.lacquer, r=0.001), PAGES @ Matrix.Translation((0, -0.1425, 0)) @ STAND @ PAGES.inverted())
    leaning('piano_desk_lip', rect(-w + 0.003, w - 0.003, -0.1424, -0.1402), 0.0092, 0.0120, S.brass, r=0.0006)
    for s in (-1, 1):
        pipe(f'piano_desk_strut{s}', [on_page(s * 0.20, 0.050, -0.0236), Vector((s * 0.20, -0.604, SHELF + 0.0045))], 0.0032, S.brass, seg=8)


def legs(S):
    for i, (x, y, a) in enumerate(LEGS):
        if i == 2:
            block('piano_tail_block', (x - 0.085, x + 0.085), (y - 0.085, y + 0.085), (0.690, 0.7748), S.beam, r=0.003)
        round_(f'piano_leg{i}', [(0.0200, 0.1052), (0.0310, 0.1090), (0.0350, 0.1160), (0.0350, 0.1230), (0.0285, 0.1310), (0.0270, 0.1370), (0.0320, 0.1450), (0.0320, 0.1510), (0.0265, 0.1600), (0.0470, 0.4900), (0.0520, 0.5250), (0.0500, 0.5480), (0.0400, 0.5620), (0.0390, 0.5700), (0.0520, 0.5800), (0.0560, 0.5900), (0.0560, under(i))],
               (x, y, 0), S.lacquer, seg=28, shape=lambda t, j: 1 + (0.030 * math.cos(12 * t) if 8 <= j <= 10 else 0))
        wheel(f'piano_wheel{i}', S, x, y, a)


# How the page shines each of them (web/src/pure/grand.js: SHINE, in this order) and how fine its light is: 1 is as fine as the
# keys', the black case has nothing on it to be fine about. Metals are paints here, or the bake would show them black.
# The third number: which way along `drawn` (along the grain, across it) the page cannot tell from where a face is.
FINISH = {'gr_lacquer': (1, 0.28), 'gr_burr': (2, 0.4, 1), 'gr_burr_round': (8, 0.4, 0), 'gr_brass': (3, 0.9), 'gr_gold': (4, 0.7), 'gr_white': (5, 0.9), 'gr_black': (6, 0.8), 'gr_hide': (7, 0.9),
          'gr_board': (0, 0.35), 'gr_beam': (0, 0.2), 'gr_felt': (0, 1), 'gr_cloth': (0, 0.8), 'gr_head': (0, 0.8), 'gr_steel': (3, 1), 'gr_dark': (6, 1), 'gr_blue': (6, 1), 'gr_orange': (0, 1), 'gr_cover': (0, 1), 'gr_ribbon': (0, 1), 'paper': (0, 1)}


# The walnut under the lid and round the inside is baked in its plain colour: the light map is far too coarse for its grain, which
# the page lays on from a picture of its own.
WALNUT = (0.1439, 0.0631, 0.0245)


def veneer(root):
    from lib import veneer as picture
    picture.take(root, 'grand_wood', figured('gr_veneer', (0.050, 0.018, 0.008), (0.360, 0.163, 0.062)), WALNUT, (2.0, 1.6), (1024, 2048), 0.35)


BENCH = 100         # the bench's number among the moving parts; a key's is its place from the left, 1 to 88


class Style:
    """What each part is made of."""
    def __init__(self, M):
        for k, v in dict(lacquer=((0.006, 0.006, 0.007), 0.24), gold=((0.62, 0.36, 0.10), 0.5), white=((0.83, 0.81, 0.75), 0.4), black=((0.010, 0.010, 0.011), 0.4), brass=((0.72, 0.47, 0.16), 0.5), steel=((0.55, 0.56, 0.58), 0.5),
                         felt=((0.30, 0.012, 0.018), 0.95), cloth=((0.62, 0.58, 0.50), 0.95), head=((0.012, 0.012, 0.013), 0.6), dark=((0.022, 0.022, 0.025), 0.6), ribbon=((0.20, 0.012, 0.020), 0.7), cover=((0.055, 0.075, 0.130), 0.85),
                         blue=((0.035, 0.075, 0.17), 0.5), orange=((0.80, 0.20, 0.02), 0.5), hide=((0.030, 0.012, 0.010), 0.6)).items():
            setattr(self, k, principled('gr_' + k, *v))
        self.paper = M['paper']
        self.burr, self.burr_round = principled('gr_burr', WALNUT, 0.4), principled('gr_burr_round', WALNUT, 0.4)
        self.board, self.beam = wood('gr_board', (0.44, 0.25, 0.10), (0.62, 0.39, 0.18), 0.4, 'Y', 0.12, 2.2), wood('gr_beam', (0.30, 0.17, 0.08), (0.42, 0.25, 0.12), 0.5, 'X', 0.2)


def build(M, E, px, py, z):
    with zone('grand', px=3072, gap=3, finish={'kinds': FINISH, 'moves': {BENCH: 'grand_bench_baked'}}), at((px, py, z)):
        S = Style(M)
        rim(S), bead(S), front(S), iron(S), strung(S), lid(S), keys(S), lyre(S), legs(S), desk(S), book(S), tape(S)
        others = set(GROUPS['grand']['baked'])
        bench(S)
        for o in set(GROUPS['grand']['baked']) - others:
            o['part'] = BENCH
        light, watts = reading_bar(S, E)
        META['grand'] = {'at': [px, py, z], 'axle': list(AXLE), 'dip': DIP, 'bench': BACK, 'strings': [[round(v, 5) for v in string_line(n)] for n in range(1, 89)]}
        return P(light), watts
