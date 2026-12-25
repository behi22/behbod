"""The trophy case on the mezzanine: an open walnut case of three bays on a drawer base, a warm light line behind the lip of
every board, and the trophies standing free on its boards."""
import math
import bmesh
from lib.core import box, sphere, tube, link, principled, P
from lib.furnish import rod, turned

X0, X1, DEEP, HIGH = 2.0, 4.4, 0.32, 1.6
SIDE, DIVIDER = 0.03, 0.022
BAYS = ((2.03, 2.789), (2.811, 3.589), (3.611, 4.37))
BOARDS = (0.21, 0.71, 1.21)       # the boards' tops
FRONT = 0.165       # how far from the wall the trophies stand


def _facing(name, profile, x, y, z, mat, seg):
    # A turned piece whose axis points into the room: a medal's disc, a drawer's knob.
    o = turned(name, profile, (0, 0, 0), mat, seg=seg, flat=True)
    for v in o.data.vertices:
        q = v.co - P((0, 0, 0))
        v.co = P((x + q.x, y + q.z, z - q.y))


def _ball(name, loc, r, white, black):
    # A football: a black patch at each of the twelve corners of an icosahedron.
    o = sphere(name, r, loc, white, sub=4)
    o['smooth'] = True
    o.data.materials.append(black)
    g = (1 + math.sqrt(5)) / 2
    k = math.hypot(1, g)
    marks = [tuple(v / k for v in q) for a in (-1, 1) for b in (-g, g) for q in ((0, a, b), (a, b, 0), (b, 0, a))]
    c = P(loc)
    for f in o.data.polygons:
        d = (f.center - c).normalized()
        f.material_index = int(max(d.x * m[0] + d.y * m[1] + d.z * m[2] for m in marks) > 0.932)


def _cup(name, x, z, h, gold, black):
    # A turned cup of height h on a two-step base, with a handle on each side.
    u = h / 0.3
    turned(f'{name}_base', [(0, 0), (0.052 * u, 0), (0.052 * u, 0.022 * u), (0.042 * u, 0.026 * u), (0.042 * u, 0.05 * u), (0, 0.05 * u)], (x, FRONT, z), black, seg=28)
    turned(f'{name}_cup', [(0, 0.049 * u), (0.032 * u, 0.049 * u), (0.030 * u, 0.056 * u), (0.011 * u, 0.072 * u), (0.009 * u, 0.098 * u), (0.017 * u, 0.106 * u), (0.011 * u, 0.115 * u), (0.028 * u, 0.13 * u),
                               (0.050 * u, 0.16 * u), (0.059 * u, 0.20 * u), (0.061 * u, 0.25 * u), (0.068 * u, 0.292 * u), (0.070 * u, 0.3 * u), (0.065 * u, 0.3 * u), (0.057 * u, 0.25 * u), (0.052 * u, 0.2 * u),
                               (0.030 * u, 0.15 * u), (0, 0.142 * u)], (x, FRONT, z), gold, seg=32)
    for s in (-1, 1):
        o = tube(f'{name}_handle{s}', [(x + s * q * u, FRONT, z + v * u) for q, v in ((0.056, 0.262), (0.078, 0.272), (0.093, 0.262), (0.098, 0.236), (0.090, 0.206), (0.072, 0.180), (0.046, 0.166))], 0.0048 * u, gold, seg=8)
        o['smooth'] = True


def _medal(name, x, z, gold, ribbon, wood):
    # A medal on its ribbon, hung from a little walnut gallows.
    box(f'{name}_foot', (0.15, 0.09, 0.016), (x, FRONT, z + 0.008), wood, bevel=0.003)
    box(f'{name}_post', (0.012, 0.012, 0.25), (x, FRONT - 0.026, z + 0.139), wood)
    box(f'{name}_arm', (0.075, 0.010, 0.012), (x, FRONT - 0.026, z + 0.268), wood)
    for s in (-1, 1):
        bm = bmesh.new()
        quad = [(x + s * 0.030, z + 0.275), (x + s * 0.013, z + 0.275), (x - s * 0.004, z + 0.135), (x + s * 0.010, z + 0.135)]
        y = FRONT - 0.0185 + s * 0.0012
        a, b = [bm.verts.new(P((px, y, pz))) for px, pz in quad], [bm.verts.new(P((px, y + 0.0015, pz))) for px, pz in quad]
        bm.faces.new(a), bm.faces.new(b[::-1])
        for i in range(4):
            bm.faces.new((a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        link(f'{name}_ribbon{s}', bm, ribbon)
    for r, y0, y1 in ((0.042, 0.0, 0.007), (0.030, 0.006, 0.0095)):
        _facing(f'{name}_disc{r}', [(0, y0), (r, y0), (r, y1), (0, y1)], x, FRONT - 0.014, z + 0.095, gold, 32)


def _keeper(name, x, z, kit, skin, dark, gold, lean):
    # A little goalkeeper mid-save on a round plinth: legs apart, arms up, the ball just out of reach.
    turned(f'{name}_plinth', [(0, 0), (0.050, 0), (0.050, 0.030), (0.045, 0.034), (0, 0.034)], (x, FRONT, z), dark, seg=28)
    turned(f'{name}_plate', [(0.0505, 0.010), (0.0520, 0.011), (0.0520, 0.022), (0.0505, 0.023)], (x, FRONT, z), gold, seg=28)
    f, y = z + 0.033, FRONT
    hip, chest = (x, y, f + 0.085), (x + lean * 0.012, y, f + 0.150)
    for s in (-1, 1):
        knee, ankle = (x + s * 0.022 + lean * 0.004, y + 0.012, f + 0.047), (x + s * 0.031, y, f + 0.008)
        rod(f'{name}_thigh{s}', (x + s * 0.010, y, f + 0.084), knee, 0.0115, 0.0085, dark, seg=12)
        rod(f'{name}_shin{s}', knee, ankle, 0.0088, 0.0062, kit, seg=12)
        o = sphere(f'{name}_boot{s}', 0.010, (ankle[0], y + 0.006, f + 0.006), dark, sub=2, scale=(0.9, 1.7, 0.8))
        o['smooth'] = True
        elbow, hand = (chest[0] + s * 0.040, y + 0.006, f + 0.168), (chest[0] + s * 0.046 + lean * 0.008, y + 0.012, f + 0.205)
        rod(f'{name}_arm{s}', (chest[0] + s * 0.018, y, f + 0.148), elbow, 0.0085, 0.0068, kit, seg=12)
        rod(f'{name}_forearm{s}', elbow, hand, 0.0068, 0.0055, kit, seg=12)
        o = sphere(f'{name}_glove{s}', 0.0105, (hand[0], hand[1], hand[2] + 0.006), gold, sub=2, scale=(0.9, 0.6, 1.2))
        o['smooth'] = True
    rod(f'{name}_shirt', hip, chest, 0.0165, 0.0225, kit, seg=16)
    for part, r, at, mat, k in (('shoulders', 0.0225, (chest[0], y, chest[2]), kit, (1.0, 0.72, 0.5)), ('shorts', 0.0175, (x, y, f + 0.084), dark, (1.0, 0.8, 0.75)),
                                ('head', 0.0155, (chest[0] + lean * 0.004, y + 0.002, f + 0.184), skin, (0.9, 0.95, 1.1)), ('hair', 0.0160, (chest[0] + lean * 0.004, y - 0.0015, f + 0.189), dark, (0.95, 0.95, 0.9))):
        o = sphere(f'{name}_{part}', r, at, mat, sub=3, scale=k)
        o['smooth'] = True


def build(M, E, z):
    skin = principled('trophy_skin', (0.56, 0.33, 0.21), 0.6)
    brass = principled('case_brass', (0.6, 0.41, 0.15), 0.35, 0.15)
    wood, w = M['walnut'], X1 - X0
    mid = (X0 + X1) / 2
    for s, x in ((-1, X0 + SIDE / 2), (1, X1 - SIDE / 2)):
        box(f'trophy_case_side{s}', (SIDE, DEEP - 0.004, HIGH - 0.034), (x, (DEEP - 0.004) / 2 + 0.002, z + (HIGH - 0.034) / 2 - 0.001), wood, bevel=0.002)
    box('trophy_case_top', (w, DEEP - 0.001, 0.036), (mid, (DEEP + 0.001) / 2, z + HIGH - 0.018), wood, bevel=0.004)
    box('trophy_case_back', (w - 0.04, 0.012, HIGH - 0.05), (mid, 0.010, z + HIGH / 2 - 0.004), wood)
    # The base: a dark plinth set back, and one long drawer under each bay.
    box('trophy_case_plinth', (w - 0.08, 0.26, 0.062), (mid, 0.145, z + 0.029), M['black'])
    box('trophy_case_base', (w - 0.05, 0.28, 0.13), (mid, 0.154, z + 0.124), M['black'])
    for i, (a, b) in enumerate(BAYS):
        box(f'trophy_drawer{i}', (b - a - 0.006, 0.016, 0.118), ((a + b) / 2, 0.303, z + 0.122), wood, bevel=0.002)
        _facing(f'trophy_knob{i}', [(0, 0), (0.007, 0), (0.005, 0.005), (0.009, 0.010), (0.009, 0.013), (0, 0.016)], (a + b) / 2, 0.3105, z + 0.122, brass, 16)
    for i, x in enumerate((2.8, 3.6)):
        box(f'trophy_upright{i}', (DIVIDER, 0.296, HIGH - 0.225), (x, 0.158, z + 0.2 + (HIGH - 0.225) / 2), wood)
    k = 0
    for i, (a, b) in enumerate(BAYS):
        for level, top in enumerate(BOARDS):
            box(f'trophy_board{i}_{level}', (b - a + 0.004, 0.290, 0.020), ((a + b) / 2, 0.157, z + top - 0.010), wood)
        # Under each board, and under the top, the light line sits behind a slim brass lip.
        for under in (BOARDS[1] - 0.020, BOARDS[2] - 0.020, HIGH - 0.036):
            box(f'trophy_lip{i}_{k}', (b - a + 0.002, 0.004, 0.020), ((a + b) / 2, 0.306, z + under - 0.006), brass)
            box(f'trophy_led{k}', (b - a - 0.06, 0.008, 0.006), ((a + b) / 2, 0.292, z + under - 0.0045), E['warm_soft'], kind='emit')
            k += 1
    low, middle, high = (z + b for b in BOARDS)
    gold, black = M['gold'], M['black']
    _cup('trophy0', 2.24, low, 0.30, gold, black)
    for i, (x, zz) in ((1, (2.58, low)), (8, (2.41, high))):
        turned(f'trophy{i}_ring', [(0.034, 0), (0.046, 0), (0.046, 0.012), (0.041, 0.018), (0.034, 0.012), (0.034, 0)], (x, FRONT, zz), black, seg=28)
        _ball(f'trophy{i}', (x, FRONT, zz + 0.090), 0.085, M['kit_white'], black)
    _cup('trophy2', 3.20, low, 0.38, gold, black)
    _medal('trophy3', 3.86, low, gold, M['red'], wood)
    _medal('trophy11', 4.13, low, gold, M['book2'], wood)
    _keeper('trophy4', 2.24, middle, M['red'], skin, black, gold, -1)
    _keeper('trophy5', 2.58, middle, M['book2'], skin, black, gold, 1)
    _cup('trophy6', 3.20, middle, 0.34, gold, black)
    _keeper('trophy7', 3.99, middle, M['book2'], skin, black, gold, -1)
    _keeper('trophy9', 3.20, high, M['red'], skin, black, gold, 1)
    _cup('trophy10', 3.99, high, 0.26, gold, black)
