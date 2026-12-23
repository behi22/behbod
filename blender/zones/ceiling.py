"""The ceiling over the loft and under the mezzanine: round downlights flush in the roof on an even grid (eight
columns 2.75 m apart, a row down the middle of each bay between the beams, two in the wide south bay), the same
fitting smaller under the mezzanine on the same columns, and the skylight over the piano as a deep well lined in
walnut with frameless glass on top and a warm light line just under it. Each fitting sits in a real hole in its
slab and throws its own soft cone of light in the bake. The fittings have their own light map, so the page's slats on
the shell's ceiling never paint them."""
import math
import bpy, bmesh
from mathutils import Matrix
from lib.core import zone, link, principled, spot, META
from zones.layout import W, D, H, MEZZ, MEZZ_UNDER, MEZZ_Z, SKYLIGHT

ROWS = (1.6, 4.8, 7.75, 11.0, 14.05)
COLUMNS = tuple(1.375 + 2.75 * k for k in range(8))
TRIM_R = 0.115
# Under the mezzanine (2.75 m, not 6.5 m) the fitting is 0.74 the size, on the roof's first four columns, two rows.
UNDER_SCALE = 0.74
UNDER = tuple((x, y) for x in COLUMNS[:4] for y in (1.25, 3.25))
# The fitting that is baked, in the open middle of the roof.
BAKED = (COLUMNS[3], ROWS[2])
WELL_DEPTH = 0.62
# The outer edge of the shadow gap round the skylight's 2 cm lining.
GAP = 0.035
# A spot sends (1 - cos(half its cone)) / 2 of its power into the cone: the roof's put about as much light on the floors
# as the broad light over the couch and 40% of the fill did.
ROOF_POWER, ROOF_CONE = 4200.0, 70
# Under the mezzanine the lamps are wide and soft and hang UNDER_DROP below their fittings: narrow ones drew hard scallops
# and a box's shadow on the walls. With L_under_mezz (shell.py) the hall and the library are about as bright as under the six bulbs.
UNDER_POWER, UNDER_CONE, UNDER_SOFT, UNDER_DROP = 200.0, 165, 0.25, 0.22


def downlights():
    # The roof's grid, leaving out any within 45 cm of the skylight's opening.
    ka, kb, kc, kd = SKYLIGHT
    return [(x, y) for y in ROWS for x in COLUMNS if not (ka - 0.45 < x < kc + 0.45 and kb - 0.45 < y < kd + 0.45)]


def _sweep(name, loop, profile, mats, idx, kind='baked', hidden=()):
    # A solid ring: each (d, z) of a closed profile is the loop offset inward by d at height z, joined in order. Its
    # `hidden` segments, which only ever face the inside of the slab, are left out of the light map.
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z)) for x, y in loop(d)] for d, z in profile]
    n, m = len(rings[0]), len(rings)
    sides = []
    for j in range(m):
        a, b = rings[j], rings[(j + 1) % m]
        sides.append([bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])) for k in range(n)])
        for f in sides[-1]:
            f.material_index = idx[j]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.delete(bm, geom=[f for j in hidden for f in sides[j]], context='FACES')
    o = link(name, bm, mats[0], kind)
    for mt in mats[1:]:
        o.data.materials.append(mt)
    return o


def _plate(name, pts, z, mat, kind):
    # A flat outline at height z, facing down.
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, z)) for x, y in pts][::-1])
    return link(name, bm, mat, kind)


def _circle(cx, cy, R, seg=28):
    return lambda d: [(cx + (R - d) * math.cos(2 * math.pi * k / seg), cy + (R - d) * math.sin(2 * math.pi * k / seg)) for k in range(seg)]


def _rect(x0, y0, x1, y1):
    # d > 0 shrinks it, d < 0 grows it.
    return lambda d: [(x0 + d, y0 + d), (x1 - d, y0 + d), (x1 - d, y1 - d), (x0 + d, y1 - d)]


def fitting(x, y, M, E):
    """The recessed downlight, flush with the ceiling: a 23 cm black flange 3 mm proud, a champagne bezel and a stepped
    baffle going 9.4 cm up into the ceiling, the warm lens at the top of the baffle."""
    loop, z0 = _circle(x, y, TRIM_R), H
    d = lambda r: TRIM_R - r
    prof = [(d(0.115), z0), (d(0.115), z0 - 0.0018), (d(0.1135), z0 - 0.003), (d(0.0815), z0 - 0.003), (d(0.0795), z0 - 0.0015), (d(0.0795), z0 + 0.004)]
    z, r = z0 + 0.004, 0.0795
    for _ in range(5):
        r -= 0.0027
        prof += [(d(r), z + 0.0025), (d(r), z + 0.016)]
        z += 0.016
    prof += [(d(r), z0 + 0.094), (d(r), z0 + 0.098), (d(0.088), z0 + 0.098), (d(0.088), z0)]
    # Per segment: the flange black, the bezel and the baffle champagne; the back and the top are in the slab.
    n = len(prof)
    trim = _sweep('downlight_trim', loop, prof, [M['trim_black'], M['trim_champagne']], [0, 0, 0, 1, 1] + [1] * (n - 9) + [1, 0, 0, 0], hidden=(n - 4, n - 3, n - 2, n - 1))
    lens = _plate('downlight_lens', loop(d(r)), z0 + 0.094, E['warm_soft'], 'emit')
    return trim, lens


def well(M, E, G):
    """The skylight: its opening lined in walnut WELL_DEPTH deep, a 15 mm black shadow gap where it meets the ceiling,
    frameless glass on top edged in a thin black seal, and a warm light line on a ledge at the top of the lining.
    Profiles are (outward offset from the clear opening, height). Returns the opening it needs in the slab."""
    ka, kb, kc, kd = SKYLIGHT
    loop, z = (lambda e: _rect(ka, kb, kc, kd)(-e)), H + WELL_DEPTH
    ring = lambda name, prof, mat, kind='baked', hidden=(): _sweep(name, loop, prof, [mat], [0] * len(prof), kind, hidden)
    # The gap lies flat beside the lining's edge, one piece with it in the light map: from across the house the two blur
    # together, where a recess broke into a row of black dots.
    _sweep('sky_lining', loop, [(0.0, H), (0.0, z), (0.02, z), (0.02, H + 0.01), (GAP, H + 0.01), (GAP, H), (0.02, H)], [M['walnut'], M['black']], [0, 0, 0, 0, 0, 1, 0], hidden=(1, 2, 3, 4))
    ring('sky_ledge', [(-0.016, z - 0.034), (-0.016, z - 0.03), (0.0, z - 0.03), (0.0, z - 0.034)], M['black'], hidden=(1, 2))
    ring('ceiling_light_sky', [(-0.012, z - 0.03), (-0.012, z - 0.022), (0.0, z - 0.022), (0.0, z - 0.03)], E['warm_soft'], 'emit', hidden=(2, 3))
    ring('sky_seal', [(-0.006, z), (-0.006, z + 0.004), (0.02, z + 0.004), (0.02, z)], M['black'], hidden=(1, 2))
    _plate('window_glass_roof', loop(0.02), z + 0.004, G['window'], 'glass')
    return (*loop(GAP)[0], *loop(GAP)[2])


def slab(name, rect, z0, z1, mat, holes, opening=None):
    """A ceiling slab from z0 up to z1, its underside open in a circle of `r` at each (x, y, r) of `holes` and in the
    rectangle `opening`, which goes right through. The underside is laid out in cells, each hole ringed inside one of
    its own: cut with a boolean it was one face with slivers metres long, along which the page's wood slats tore."""
    x0, y0, x1, y1 = rect
    cell = lambda v, r: (v - 2 * r, v + 2 * r)
    xs = sorted({x0, x1, *(c for x, _, r in holes for c in cell(x, r)), *((opening[0], opening[2]) if opening else ())})
    ys = sorted({y0, y1, *(c for _, y, r in holes for c in cell(y, r)), *((opening[1], opening[3]) if opening else ())})
    bm = bmesh.new()
    vs = {}

    def v(x, y, z):
        k = (round(x, 5), round(y, 5), z)
        if k not in vs:
            vs[k] = bm.verts.new((x, y, z))
        return vs[k]
    N = 24
    for xa, xb in zip(xs, xs[1:]):
        for ya, yb in zip(ys, ys[1:]):
            mx, my = (xa + xb) / 2, (ya + yb) / 2
            if opening and opening[0] < mx < opening[2] and opening[1] < my < opening[3]:
                continue
            corners = [(xb, yb), (xa, yb), (xa, ya), (xb, ya)]
            bm.faces.new([v(x, y, z1) for x, y in ((xa, ya), (xb, ya), (xb, yb), (xa, yb))])
            hole = next((h for h in holes if abs(h[0] - mx) < 1e-4 and abs(h[1] - my) < 1e-4), None)
            if not hole:
                bm.faces.new([v(x, y, z0) for x, y in corners])
                continue
            hx, hy, r = hole
            rim = [bm.verts.new((hx + r * math.cos(2 * math.pi * k / N), hy + r * math.sin(2 * math.pi * k / N), z0)) for k in range(N)]
            # Each corner fans to the quarter of the rim nearest it, each side closes on the point facing its middle.
            for q, c in enumerate(corners):
                at = [rim[(q * N // 4 + i) % N] for i in range(N // 4 + 1)]
                for a, b in zip(at, at[1:]):
                    bm.faces.new((v(*c, z0), b, a))
                bm.faces.new((v(*c, z0), v(*corners[(q + 1) % 4], z0), at[-1]))
    # The outer sides, and the opening's.
    for loop in [rect] + ([opening] if opening else []):
        a, b, c, d = loop
        for on, line in ((lambda p: abs(p[1] - b) < 1e-6 and a - 1e-6 <= p[0] <= c + 1e-6, 0), (lambda p: abs(p[1] - d) < 1e-6 and a - 1e-6 <= p[0] <= c + 1e-6, 0),
                         (lambda p: abs(p[0] - a) < 1e-6 and b - 1e-6 <= p[1] <= d + 1e-6, 1), (lambda p: abs(p[0] - c) < 1e-6 and b - 1e-6 <= p[1] <= d + 1e-6, 1)):
            row = sorted((k for k in vs if k[2] == z0 and on(k)), key=lambda k: k[line])
            for p, q in zip(row, row[1:]):
                bm.faces.new((vs[p], vs[q], vs[(q[0], q[1], z1)], vs[(p[0], p[1], z1)]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def build(M, E, G):
    """The roof's slab (H to H + 0.2) and the mezzanine's (its underside at MEZZ_UNDER) in the open zone, each with a
    hole for every fitting; the fittings; the skylight's well. One fitting is baked and sent to the page, which draws it
    at every spot (META downlights); its copies here are for the bake's light alone."""
    M['trim_black'] = principled('trim_black', (0.018, 0.018, 0.02), 0.45)
    # Brushed champagne, kept a paint (not a metal) so the bake shows it warm rather than near black.
    M['trim_champagne'] = principled('trim_champagne', (0.5, 0.39, 0.24), 0.35)
    spots = [(x, y, H, 1.0) for x, y in downlights()] + [(x, y, MEZZ_UNDER, UNDER_SCALE) for x, y in UNDER]
    with zone('ceiling', px=1024, samples=2, gap=8):
        opening = well(M, E, G)
    r = 0.09
    slab('ceiling_slab', (0.0, 0.0, W, D), H, H + 0.2, M['ceiling'], [(x, y, r * k) for x, y, z, k in spots if z == H], opening)
    # The slab stops under the floorboards: a face shared with the boards' top baked black on the mezzanine.
    slab('mezz_slab', MEZZ, MEZZ_UNDER, MEZZ_Z - 0.03, M['ceiling'], [(x, y, r * k) for x, y, z, k in spots if z == MEZZ_UNDER])
    fx, fy = BAKED
    with zone('downlight', px=256, samples=8, gap=6):
        parts = fitting(fx, fy, M, E)
    for i, (x, y, z, k) in enumerate(spots):
        if (x, y) != BAKED:
            for o in parts:
                c2 = o.copy()
                c2.name = f'{o.name}_at{i}'
                c2.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Scale(k, 4) @ Matrix.Translation((-fx, -fy, -H))
                bpy.context.scene.collection.objects.link(c2)
        roof = z == H
        if roof:
            spot(f'L_dl{i}', ROOF_POWER / len(downlights()), (x, y, z - 0.006 * k), (1.0, 0.8, 0.58), cone=ROOF_CONE, blend=0.75, soft=0.05)
        else:
            spot(f'L_dl{i}', UNDER_POWER / len(UNDER), (x, y, z - UNDER_DROP), (1.0, 0.8, 0.58), cone=UNDER_CONE, blend=1, soft=UNDER_SOFT)
    META['downlights'] = {'from': [fx, fy, H], 'at': [[x, y, z, k] for x, y, z, k in spots]}
