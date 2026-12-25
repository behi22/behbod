"""Three looks for the library's wall, to choose from: `library=a`, `b` or `c` on the build's command line. Without it the
house is built as it stands today.

All three keep to the floor today's bookcases stand on. The wall is five open cases and a narrower one in the corner, 33 cm
deep, behind upright boards. The secret door is what stands inside the middle case, behind its boards like all the others, so
no gap shows; it is hinged on its far side and swings into the range without touching anything."""
import math
import random
import sys
import bmesh
from mathutils import Matrix, Vector
from lib.core import zone, box, collider, link, area, spot, node_mat, principled, P, META
from zones import library_props as props
from zones.library_props import Pile, Shelver, grain, mottled, turned, tube, vessel
from zones.layout import MEZZ_UNDER, SECRET_DOOR, WALL

LOOK = next((a[8:].lower() for a in sys.argv if a.startswith('library=')), None)
if LOOK not in (None, 'a', 'b', 'c'):
    raise SystemExit(f'library={LOOK}: there is a, b and c')

SA, SB = SECRET_DOOR
BAYS = [(5.6, 6.6), (6.6, SA), (SA, SB), (SB, 9.5), (9.5, 10.4)]
DOOR = 2
CORNER = (10.44, 11.06)            # the corner case: 34 cm deep, where the page's small shelf stands
FACE, SHELF, SPINE = 0.376, 0.346, 0.334      # how far out the upright boards, the shelves and the books come
BACK, T = 0.016, 0.024
TOE, LOW, TOP, UPPER, ROOF = 0.09, 0.115, 2.035, 2.1, 2.7
WARM = (1.0, 0.76, 0.5)


class Case:
    """One case: from x0 to x1 inside, its shelves' front edge at `front`, everything on them in `pile`."""
    def __init__(self, i, pile, x0, x1, front, back):
        self.i, self.pile, self.x0, self.x1, self.front, self.back = i, pile, x0, x1, front, back

    def shelf(self, mat, z, x0=None, x1=None, thick=T):
        # `z` is its top.
        self.pile.slab(mat, (self.x0 if x0 is None else x0, self.x1 if x1 is None else x1), (self.back, self.front), (z - thick, z))

    def glow(self, z, power, color=WARM, x0=None, x1=None):
        """A strip of light under a shelf's front edge, shining down and back over the books."""
        a, b = self.x0 if x0 is None else x0, self.x1 if x1 is None else x1
        o = area(f'L_shelf_{self.i}_{z:.2f}', power * (b - a), (b - a - 0.06, 0.012), ((a + b) / 2, self.front - 0.014, z - 0.004), (math.radians(-24), 0, 0), color)
        o['shelf'] = 1
        return o


def beam(name, power, at, to, half, color=WARM, soft=0.02):
    """A small lamp aimed at a piece."""
    o = spot(name, power, at, color, cone=2 * half, blend=0.6, soft=soft)
    o.rotation_euler = (P(to) - P(at)).to_track_quat('-Z', 'Y').to_euler()
    o['shelf'] = 1
    return o


def carcass(S):
    """What the three looks share: the cases and the boards between them, the top row over the whole wall, the corner case and
    the lined doorway. `S`: the look's materials and widths. Gives back the piles and the cases, low and upper."""
    half, up, fr = S['stile'] / 2, S['upright'], S['frame']
    wall, face = Pile('lib_case'), Pile('lib_face')
    low, upper = [], []
    ends = [b[0] for b in BAYS] + [BAYS[-1][1]]
    for i, (a, b) in enumerate(BAYS):
        x0, x1 = a + (0.022 if i == 0 or i == DOOR + 1 else 0.012), b - (0.022 if i in (DOOR - 1, len(BAYS) - 1) else 0.012)
        if i != DOOR:
            # As shallow as the leaf beside the door, or the light on the backs gives it away.
            back = BACK if i not in (DOOR - 1, DOOR + 1) else SHELF - S['leaf'] + 0.012
            wall.slab(S['back'], (x0, x1), (back - 0.012, back), (TOE, TOP + 0.035))
            low.append(Case(i, wall, x0, x1, SHELF, back))
        else:
            low.append(None)
        wall.slab(S['back'], (a + 0.012, b - 0.012), (0.004, BACK), (UPPER + T, ROOF - T))
        upper.append(Case(i + 10, wall, a + 0.012, b - 0.012, SHELF, BACK))
        if i != DOOR:
            wall.slab(S['toe'], (x0, x1), (0.02, SHELF - 0.03), (0.0, TOE))
            wall.slab(up, (x0, x1), (0.004, SHELF), (TOP + 0.035, UPPER))
    # Between two cases one board; on each side of the doorway one of its own, outside the leaf's way.
    for x0, x1 in ((5.6, 5.622), (6.588, 6.612), (SA - 0.022, SA - 0.002), (SB + 0.002, SB + 0.022), (9.488, 9.512), (10.378, 10.4)):
        wall.slab(up, (x0, x1), (0.004, SHELF + 0.003), (0.0, UPPER))
    for x0, x1 in ((5.6, 5.612), (6.588, 6.612), (SA - 0.012, SA + 0.012), (SB - 0.012, SB + 0.012), (9.488, 9.512), (10.388, 10.4)):
        wall.slab(up, (x0, x1), (0.004, SHELF + 0.003), (UPPER + T, ROOF - T))
    wall.slab(up, (5.6, 10.4), (0.004, SHELF + 0.003), (UPPER, UPPER + T))
    wall.slab(up, (5.6, 10.4), (0.004, SHELF + 0.003), (ROOF - T, ROOF))
    # The corner case.
    ca, cb = CORNER
    cf = 0.31
    wall.slab(S['back'], (ca + 0.02, cb - 0.02), (0.004, BACK), (TOE, ROOF - T))
    wall.slab(S['toe'], (ca + 0.02, cb - 0.02), (0.004, cf - 0.03), (0.0, TOE))
    for x0, x1 in ((ca, ca + 0.02), (cb - 0.02, cb)):
        wall.slab(up, (x0, x1), (0.004, cf + 0.003), (0.0, ROOF - T))
    wall.slab(up, (ca, cb), (0.004, cf + 0.003), (ROOF - T, ROOF))
    for x0, x1 in ((10.4, ca), (cb, 11.098)):
        wall.slab(S['toe'], (x0, x1), (0.004, 0.28), (0.0, ROOF))
    corner = Case(20, wall, ca + 0.02, cb - 0.02, cf, BACK)

    # The upright boards on the face, and the rails between them, 1.5 mm behind the boards' fronts.
    posts = [(5.6, 5.6 + half)] + [(x - half, x + half) for x in ends[1:-1]] + [(10.4 - half, 10.4)]
    for x0, x1 in posts:
        S['post'](face, x0, x1, SHELF + 0.004, FACE, 0.0, ROOF)
    for (_, x0), (x1, _) in zip(posts, posts[1:]):
        for z0, z1 in ((TOP - 0.005, UPPER + T), (ROOF - T - 0.012, ROOF)):
            face.slab(fr, (x0, x1), (SHELF + 0.004, FACE - 0.0015), (z0, z1), S['ease'])
    w = min(half, 0.036)
    for x0, x1 in ((ca, ca + w), (cb - w, cb)):
        S['post'](face, x0, x1, cf + 0.004, 0.338, 0.0, ROOF)
    face.slab(fr, (ca + w, cb - w), (cf + 0.004, 0.3365), (ROOF - T - 0.012, ROOF), S['ease'])

    # The doorway through the wall, lined; the leaf stops in front of it.
    for name, x0, x1 in (('w', SA, SA + 0.007), ('e', SB - 0.007, SB)):
        box(f'hidden_jamb_{name}', (x1 - x0, WALL + 0.348, 2.1), ((x0 + x1) / 2, (0.348 - WALL) / 2 + 0.0005, 1.05), S['toe'])
    box('hidden_head', (SB - SA - 0.014, WALL + 0.342, 0.03), ((SA + SB) / 2, (0.342 - WALL) / 2 + 0.0005, 2.0845), S['toe'])
    return wall, face, low, upper, corner


def door(S, fill):
    """The secret door's leaf: a case of its own, 20 cm deep, so that turning about its back edge on the west side it clears
    the doorway on the east. It moves, so its light is baked into a small map of its own (`secret_door`)."""
    x0, deep = SA + S['stile'] / 2 - 0.008, S['leaf']
    x1 = x0 + math.sqrt((SB - 0.0085 - x0) ** 2 - deep ** 2)
    y0 = SHELF - deep
    with zone('secret_door', px=1024, samples=2, gap=6):
        leaf = Pile('secret_leaf')
        leaf.slab(S['back'], (x0 + 0.012, x1 - 0.012), (y0, y0 + 0.012), (TOE, 2.03))
        for a, b in ((x0, x0 + 0.012), (x1 - 0.012, x1)):
            leaf.slab(S['upright'], (a, b), (y0, SHELF - 0.001), (0.012, 2.06))
        leaf.slab(S['upright'], (x0 + 0.012, x1 - 0.012), (y0, SHELF - 0.002), (2.03, 2.06))
        leaf.slab(S['toe'], (x0 + 0.012, x1 - 0.012), (y0, SHELF - 0.03), (0.012, TOE))
        case = Case(DOOR, leaf, x0 + 0.012, x1 - 0.012, SHELF, y0 + 0.012)
        fill(case)
        leaf.put()
    META['doors'] = META.get('doors', []) + [{'id': 'secret', 'collider': 'secret_door', 'pivot': [round(x0, 4), round(y0, 4), 0], 'swing': -92, 'parts': 'secret_'}]


def washer(M, power, color):
    """A slim lamp under the ceiling along the whole wall, 95 cm in front of it: it lights the books from the front, so the
    shelves no longer shade them."""
    box('lib_washer', (5.2, 0.045, 0.03), (8.33, 1.0, MEZZ_UNDER - 0.0155), M['lib_black'], bevel=0.003)
    o = area('L_washer', power, (5.1, 0.03), (8.33, 0.99, MEZZ_UNDER - 0.033), (math.radians(-38), 0, 0), color)
    o['shelf'] = 1


SHELVES = (0.115, 0.499, 0.883, 1.267, 1.651)
PITCH = 0.384


def fill_books(S, sh, case, tops, end_z, glow=0.0, red=None, stacks=()):
    """Books on every shelf of a case; `stacks`: the shelves (by number) whose row stops for a small pile of lying books."""
    for k, z in enumerate(tops):
        case.shelf(S['shelf'], z)
        roof = (tops[k + 1] - T if k + 1 < len(tops) else end_z)
        room = roof - z
        a, b = case.x0 + 0.006, case.x1 - 0.006
        if k in stacks:
            stop = b - 0.3
            x = sh.row(case.pile, a, stop, z, room, SPINE, red=red if red and k == 2 else None, deep=case.front - case.back - 0.027)
            top = sh.stack(case.pile, x + 0.05, z, SPINE, 3, min(0.23, b - x - 0.07), case.front - case.back - 0.035)
            case.rest = (x + 0.05 + 0.115, top)
        else:
            lean = sh.r.random() < 0.5 and not (red and k == 2)
            x = sh.row(case.pile, a, b - (0.12 if lean else 0), z, room, SPINE, red=red if red and k == 2 else None, deep=case.front - case.back - 0.027)
            if lean:
                sh.leaning(case.pile, x, 0.19, z, SPINE, case.front - case.back - 0.034)
        if glow:
            case.glow(roof, glow)


# ---------- look A: the walnut gallery ----------
def look_a(M, E):
    M['a_wood'] = node_mat('a_wood', grain((0.155, 0.074, 0.036), (0.085, 0.038, 0.019), 'z'))
    M['a_shelf'] = node_mat('a_shelf', grain((0.155, 0.074, 0.036), (0.085, 0.038, 0.019), 'x'))
    M['a_back'] = node_mat('a_back', mottled((0.36, 0.295, 0.21), (0.31, 0.25, 0.18), 30))
    M['a_toe'] = principled('a_toe', (0.03, 0.017, 0.01), 0.6)
    M['a_stone'] = node_mat('a_stone', mottled((0.42, 0.39, 0.34), (0.35, 0.32, 0.27), 9))
    cloth = [principled(f'a_cloth{i}', c, 0.75) for i, c in enumerate(((0.114, 0.021, 0.018), (0.021, 0.051, 0.036), (0.019, 0.033, 0.072), (0.204, 0.114, 0.054), (0.3, 0.252, 0.18), (0.024, 0.024, 0.027), (0.252, 0.15, 0.042), (0.162, 0.054, 0.024), (0.096, 0.084, 0.066)))]
    labels = [M['lib_black'], M['lib_leather'], M['lib_page']]
    S = {'stile': 0.096, 'upright': M['a_wood'], 'frame': M['a_shelf'], 'shelf': M['a_shelf'], 'back': M['a_back'], 'toe': M['a_toe'], 'ease': 0.002, 'leaf': 0.2,
         'post': lambda f, x0, x1, y0, y1, z0, z1: f.slab(M['a_wood'], (x0, x1), (y0, y1), (z0, z1), 0.002)}
    wall, face, low, upper, corner = carcass(S)
    sh = Shelver(M, 11, cloth, labels)
    # Two cases hold a wide lit niche at the height of the eye, books under and over it; the three in the middle are books.
    for i in (0, 4):
        c = low[i]
        fill_books(S, sh, c, (0.115, 0.499), 0.883 - T, 3.6)
        c.shelf(S['shelf'], 0.883)
        wall.slab(M['a_stone'], (c.x0 + 0.05, c.x1 - 0.05), (BACK + 0.03, SHELF - 0.02), (0.8834, 0.915), 0.003)
        fill_books(S, sh, c, (1.755,), TOP, 3.6)
    fill_books(S, sh, low[1], SHELVES, TOP, 3.6, stacks=(3,))
    fill_books(S, sh, low[3], SHELVES, TOP, 3.6, stacks=(2,))
    door(S, lambda c: fill_books(S, sh, c, SHELVES, 2.03, 3.6, red=SA + 0.63))
    for k, c in enumerate(upper):
        top = UPPER + T
        x = sh.row(c.pile, c.x0 + 0.045, c.x1 - (0.04 if k % 2 else 0.3), top, ROOF - T - top - 0.12, SPINE)
        if not k % 2:
            sh.stack(c.pile, x + 0.04, top, SPINE, 2 + k % 3)
        c.glow(ROOF - T, 3.6)
    # The corner: three small niches over a row of books.
    corner_books(S, sh, corner, (0.115, 0.499))
    for z in (0.883, 1.44, 1.95):
        corner.shelf(S['shelf'], z)
        wall.slab(M['a_stone'], (corner.x0 + 0.03, corner.x1 - 0.03), (BACK + 0.03, corner.front - 0.02), (z + 0.0004, z + 0.02), 0.002)
    corner.shelf(S['shelf'], 2.36)
    sh.row(corner.pile, corner.x0 + 0.02, corner.x1 - 0.02, 2.36, 0.3, 0.3)
    for c, zt in ((low[0], 1.755 - T), (low[4], 1.755 - T)):
        m = (c.x0 + c.x1) / 2
        for e in (-1, 1):
            puck(M, f'niche{c.i}{e}', (m + e * 0.2, 0.25, zt), 9, (m + e * 0.02, 0.16, 1.1), 42)
        area(f'L_niche{c.i}', 3.0, (0.8, 0.02), (m, 0.03, zt - 0.006), (math.radians(8), 0, 0), WARM)['shelf'] = 1
    cm = (corner.x0 + corner.x1) / 2
    for z in (1.44, 1.95, 2.36):
        puck(M, f'corner{z:.0f}{z}', (cm, 0.23, z - T), 4.5, (cm, 0.15, z - 0.45), 48)
    # The pieces, each alone in its niche.
    props.bulls(M, (6.1, 0.18, 0.9154), 1.45, 0.17)
    props.shahnameh(M, (9.95, 0.18, 0.9154), M['a_shelf'], 1.5)
    props.cylinder(M, (cm - 0.03, 0.19, 0.9034), 1.2)
    props.astrolabe(M, (cm, 0.205, 1.4604), 1.12)
    props.ewer(M, (cm, 0.2, 1.9704), 1.1)
    x, z = low[1].rest
    props.bowl(M, (x, 0.24, z + 0.0004), 0.78)
    washer(M, 48, (1.0, 0.86, 0.7))
    wall.put()
    face.put()
    return sh.count


def corner_books(S, sh, corner, tops, glow=3.6):
    for z in tops:
        corner.shelf(S['shelf'], z)
        sh.row(corner.pile, corner.x0 + 0.02, corner.x1 - 0.02, z, 0.36, 0.3)
        if glow:
            corner.glow(z + PITCH - T, glow)


def puck(M, name, at, power, to, half, color=WARM):
    """A small round lamp set under a shelf."""
    x, y, z = at
    turned(f'lib_puck_{name}', [(0, 0), (0.021, 0), (0.023, -0.002), (0.023, -0.006), (0.0, -0.006)], (x, y, z - 0.0004), M['lib_brass'], 24)
    beam(f'L_puck_{name}', power, (x, y, z - 0.014), to, half, color)


# ---------- look B: the Persian arches ----------
def arch(cx, a, spring, r1=0.42, turn=58, r2=2.1):
    """Half-width a, the four-centred Persian arch over the spring line: points from the east foot over the top to the west."""
    r, t = a * r1, math.radians(turn)
    p = [(a - r + r * math.cos(t * k / 8), r * math.sin(t * k / 8)) for k in range(9)]
    R = a * r2
    c = (p[-1][0] - R * math.cos(t), p[-1][1] - R * math.sin(t))
    t1 = math.acos(max(-1, min(1, -c[0] / R)))
    p += [(c[0] + R * math.cos(t + (t1 - t) * k / 12), c[1] + R * math.sin(t + (t1 - t) * k / 12)) for k in range(1, 13)]
    p[-1] = (0.0, p[-1][1])
    return [(cx + x, spring + z) for x, z in p] + [(cx - x, spring + z) for x, z in p[-2::-1]]


def arched_face(pile, mat, x0, x1, z0, z1, curve_, y0, y1, edge=None):
    """A board from (x0, z0) to (x1, z1) with an arch cut out of it from its foot up; its cut edge in `edge`."""
    pts = [(curve_[0][0], z0)] + curve_ + [(curve_[-1][0], z0)]
    over = [(x1, z0)] + [(x1 if i == 0 else x0 if i == len(curve_) - 1 else x, z1) for i, (x, z) in enumerate(curve_)] + [(x0, z0)]
    verts = [(x, y1, z) for x, z in pts] + [(x, y1, z) for x, z in over] + [(x, y0, z) for x, z in pts] + [(x, y0, z) for x, z in over]
    n = len(pts)
    faces = []
    for i in range(n - 1):
        faces += [(i, i + 1, n + i + 1, n + i), (3 * n + i, 3 * n + i + 1, 2 * n + i + 1, 2 * n + i)]
    pile.solid(mat, verts, faces)
    cut = [(i, 2 * n + i, 2 * n + i + 1, i + 1) for i in range(n - 1)]
    pile.solid(edge or mat, verts, cut)


def ribbon(name, pts, y, w, h, mat):
    """A flat brass line laid along a curve on a face looking north."""
    n, L, Rr = len(pts), [], []
    for i, (x, z) in enumerate(pts):
        (ax, az), (bx, bz) = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
        d = math.hypot(bx - ax, bz - az)
        nx, nz = -(bz - az) / d, (bx - ax) / d
        L.append((x + nx * w / 2, z + nz * w / 2)); Rr.append((x - nx * w / 2, z - nz * w / 2))
    p = Pile(name)
    verts = [(x, yy, z) for yy in (y, y + h) for x, z in L] + [(x, yy, z) for yy in (y, y + h) for x, z in Rr]
    f = []
    for i in range(n - 1):
        lo, hi, ro, rh = i, n + i, 2 * n + i, 3 * n + i
        f += [(hi, hi + 1, rh + 1, rh), (lo, lo + 1, hi + 1, hi), (ro, rh, rh + 1, ro + 1), (lo, ro, ro + 1, lo + 1)]
    f += [(0, n, 3 * n, 2 * n), (n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1)]
    p.solid(mat, verts, f)
    p.put()


def rosette(pile, M, x, y, z, r, petals=12):
    """The twelve-petalled flower of Persepolis, a few millimetres proud of the face."""
    for k in range(petals):
        a = 2 * math.pi * k / petals
        c, s = math.cos(a), math.sin(a)
        out = [(0.3 * r, -0.05 * r), (0.62 * r, -0.15 * r), (0.86 * r, -0.16 * r), (1.0 * r, -0.07 * r), (1.0 * r, 0.07 * r), (0.86 * r, 0.16 * r), (0.62 * r, 0.15 * r), (0.3 * r, 0.05 * r)]
        pile.extrude(M['lib_brass'], [(z + u * s + v * c, x + u * c - v * s) for u, v in out], 'y', y, y + 0.0022)
    pile.extrude(M['lib_brass'], [(z + 0.24 * r * math.sin(2 * math.pi * k / 20), x + 0.24 * r * math.cos(2 * math.pi * k / 20)) for k in range(20)], 'y', y, y + 0.003)


def look_b(M, E):
    M['b_wood'] = node_mat('b_wood', grain((0.15, 0.068, 0.034), (0.085, 0.037, 0.02), 'z', 0.35))
    M['b_shelf'] = node_mat('b_shelf', grain((0.15, 0.068, 0.034), (0.085, 0.037, 0.02), 'x', 0.35))
    M['b_blue'] = node_mat('b_blue', mottled((0.018, 0.075, 0.17), (0.013, 0.055, 0.13), 18))
    M['b_sky'] = node_mat('b_sky', mottled((0.05, 0.3, 0.33), (0.035, 0.24, 0.28), 16))
    M['b_toe'] = principled('b_toe', (0.02, 0.011, 0.008), 0.6)
    M['b_stone'] = node_mat('b_stone', mottled((0.58, 0.54, 0.47), (0.49, 0.45, 0.38), 9))
    cloth = [principled(f'b_cloth{i}', c, 0.5) for i, c in enumerate(((0.151, 0.022, 0.018), (0.094, 0.014, 0.022), (0.022, 0.068, 0.043), (0.022, 0.036, 0.108), (0.223, 0.115, 0.05), (0.025, 0.022, 0.022), (0.288, 0.223, 0.137), (0.025, 0.115, 0.122)))]
    S = {'stile': 0.096, 'upright': M['b_wood'], 'frame': M['b_shelf'], 'shelf': M['b_shelf'], 'back': M['b_blue'], 'toe': M['b_toe'], 'ease': 0.0015, 'leaf': 0.2,
         'post': lambda f, x0, x1, y0, y1, z0, z1: f.slab(M['b_wood'], (x0, x1), (y0, y1), (z0, z1), 0.0015)}
    wall, face, low, upper, corner = carcass(S)
    sh = Shelver(M, 23, cloth, [M['lib_leather'], M['lib_black'], M['b_blue']], styles=('lines', 'ribs', 'foot', 'ribs'), sets=0.65)
    spring = 1.6
    # Every case has the same arch, the secret door's too: its arch is part of the frame, the leaf swings behind it.
    flowers = Pile('lib_flowers')
    y0, y1 = SHELF + 0.004, FACE - 0.008
    for a, b in BAYS:
        x0, x1, m = a + 0.048, b - 0.048, (a + b) / 2
        A = arch(m, (x1 - x0) / 2 - 0.004, spring)
        arched_face(face, M['b_blue'], x0, x1, spring - 0.02, TOP - 0.005, A, y0, y1, M['b_shelf'])
        ribbon(f'lib_line_{a:.1f}', offset(A, 0.014, x0 + 0.003, x1 - 0.003), y1, 0.005, 0.0025, M['lib_brass'])
        for e in (-1, 1):
            rosette(flowers, M, m + e * ((x1 - x0) / 2 - 0.075), y1, TOP - 0.078, 0.046)
    flowers.put()
    for i in (0, 4):
        c = low[i]
        fill_books(S, sh, c, (0.115, 0.499), 0.883 - T, 3.6)
        c.shelf(S['shelf'], 0.883)
        m = (c.x0 + c.x1) / 2
        wall.slab(M['b_stone'], (m - 0.3, m + 0.3), (BACK + 0.03, SHELF - 0.02), (0.8834, 0.925), 0.003)
        for e in (-1, 1):
            puck(M, f'niche{i}{e}', (m + e * 0.24, 0.26, TOP + 0.035), 13, (m, 0.16, 1.15), 40)
        area(f'L_niche{i}', 7.0, (0.78, 0.02), (m, 0.05, 1.98), (math.radians(4), 0, 0), WARM)['shelf'] = 1
    fill_books(S, sh, low[1], SHELVES, TOP, 3.6, stacks=(3,))
    fill_books(S, sh, low[3], SHELVES, TOP, 3.6, stacks=(2,))
    door(S, lambda c: fill_books(S, sh, c, SHELVES, 2.03, 3.6, red=SA + 0.63))
    # The top row: the house of china, three small arched niches to a case with a glazed piece in each.
    kinds, glazes, n = ('flask', 'bowl', 'jar', 'vase', 'dish'), ('lib_glaze', 'lib_milk', 'lib_cobalt', 'lib_glaze', 'lib_milk', 'lib_glaze', 'lib_cobalt'), 0
    zb, zt = UPPER + T, ROOF - T - 0.012
    for c, (a, b) in zip(upper, BAYS):
        x0, x1 = a + 0.048, b - 0.048
        w = (x1 - x0) / 3
        for j in range(3):
            u0, u1, m = x0 + j * w, x0 + (j + 1) * w, x0 + (j + 0.5) * w
            arched_face(face, M['b_wood'], u0, u1, zb, zt, arch(m, w / 2 - 0.02, zb + 0.3, 0.5, 55, 1.9), y0, y1, M['lib_gilt'])
            if j:
                wall.slab(M['b_wood'], (u0 - 0.006, u0 + 0.006), (BACK, SHELF + 0.003), (zb, ROOF - T))
            wall.slab(M['b_sky'], (max(u0 + 0.006, c.x0), min(u1 - 0.006, c.x1)), (BACK + 0.0002, BACK + 0.004), (zb, ROOF - T))
            wall.slab(M['b_wood'], (m - 0.07, m + 0.07), (0.15, 0.29), (zb + 0.0004, zb + 0.03), 0.002)
            vessel(f'lib_china{n}', kinds[(n * 2) % 5], (m, 0.22, zb + 0.031), M[glazes[n % 7]], 1.35 if kinds[(n * 2) % 5] != 'dish' else 1.05)
            area(f'L_china{n}', 1.5, (w - 0.08, 0.02), (m, 0.31, ROOF - T - 0.01), (math.radians(-14), 0, 0), WARM)['shelf'] = 1
            n += 1
    corner_books(S, sh, corner, (0.115, 0.499))
    cm = (corner.x0 + corner.x1) / 2
    for z, zt in ((0.883, 1.44), (1.44, 1.95), (1.95, ROOF)):
        corner.shelf(S['shelf'], z)
        wall.slab(M['b_stone'], (corner.x0 + 0.05, corner.x1 - 0.05), (BACK + 0.03, corner.front - 0.02), (z + 0.0004, z + 0.02), 0.002)
        roof = zt - T if zt < ROOF else ROOF - T - 0.012
        ca, cb = CORNER[0] + 0.036, CORNER[1] - 0.036
        A = arch(cm, (cb - ca) / 2 - 0.004, roof - 0.33)
        arched_face(face, M['b_blue'], ca, cb, roof - 0.35, roof, A, corner.front + 0.004, 0.328, M['lib_gilt'])
        puck(M, f'corner{z}', (cm, 0.22, zt - T), 6, (cm, 0.15, z + 0.05), 50)
    props.bulls(M, (6.1, 0.18, 0.9254), 1.45, 0.24)
    props.shahnameh(M, (9.95, 0.18, 0.9254), M['b_shelf'], 1.5)
    props.cylinder(M, (cm - 0.03, 0.19, 0.9034), 1.2)
    props.astrolabe(M, (cm, 0.205, 1.4604), 1.0)
    props.ewer(M, (cm, 0.2, 1.9704), 1.25)
    x, z = low[1].rest
    props.bowl(M, (x, 0.24, z + 0.0004), 0.78)
    washer(M, 62, (1.0, 0.84, 0.66))
    wall.put()
    face.put()
    return sh.count


def offset(pts, d, lo, hi):
    """A curve moved outward by d, kept between lo and hi across."""
    n, out = len(pts), []
    for i, (x, z) in enumerate(pts):
        (ax, az), (bx, bz) = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
        q = math.hypot(bx - ax, bz - az)
        nx, nz = (bz - az) / q, -(bx - ax) / q
        X = x + nx * d
        if lo < X < hi:
            out.append((X, z + nz * d))
    return out


# ---------- look C: steel, oak and glass ----------
def look_c(M, E):
    M['c_oak'] = node_mat('c_oak', grain((0.40, 0.27, 0.15), (0.30, 0.19, 0.10), 'x', 0.5))
    M['c_wall'] = node_mat('c_wall', mottled((0.47, 0.445, 0.40), (0.41, 0.385, 0.345), 7))
    M['c_steel'] = principled('c_steel', (0.022, 0.022, 0.026), 0.4, 0.2)
    M['c_toe'] = principled('c_toe', (0.016, 0.016, 0.018), 0.6)
    M['c_stone'] = node_mat('c_stone', mottled((0.17, 0.17, 0.175), (0.12, 0.12, 0.125), 12))
    lines = Pile('shelf_led')
    cloth = [principled(f'c_cloth{i}', c, 0.8) for i, c in enumerate(((0.462, 0.42, 0.35), (0.315, 0.252, 0.175), (0.105, 0.154, 0.203), (0.032, 0.126, 0.126), (0.294, 0.098, 0.049), (0.035, 0.035, 0.038), (0.504, 0.49, 0.462), (0.168, 0.189, 0.14), (0.231, 0.231, 0.231)))]

    def post(f, x0, x1, y0, y1, z0, z1):
        # A pair of flat bars with a line of light sunk between them; an end post is one bar.
        if x1 - x0 < 0.04:
            return f.slab(M['c_steel'], (x0, x1), (y0, y1), (z0, z1), 0.001)
        m = (x0 + x1) / 2
        for a, b in ((x0, m - 0.004), (m + 0.004, x1)):
            f.slab(M['c_steel'], (a, b), (y0, y1), (z0, z1), 0.001)
        f.slab(M['c_steel'], (m - 0.004, m + 0.004), (y0, y0 + 0.008), (z0, z1))
        lines.slab(E['warm_soft'], (m - 0.003, m + 0.003), (y0 + 0.0082, y0 + 0.0122), (z0 + 0.1, z1 - 0.05))
    S = {'stile': 0.064, 'upright': M['c_steel'], 'frame': M['c_steel'], 'shelf': M['c_oak'], 'back': M['c_wall'], 'toe': M['c_toe'], 'ease': 0.001, 'leaf': 0.17, 'post': post}
    wall, face, low, upper, corner = carcass(S)
    sh = Shelver(M, 37, cloth, [M['lib_black'], M['lib_card'], M['c_steel']], sizes=((0.018, 0.045), (0.2, 0.3), (0.13, 0.15)), styles=('plain', 'plain', 'plain'), sets=0.7)
    fill_books(S, sh, low[1], SHELVES, TOP, 4, stacks=(1, 3))
    fill_books(S, sh, low[3], SHELVES, TOP, 4, stacks=(2, 4))
    door(S, lambda c: fill_books(S, sh, c, SHELVES, 2.03, 4, stacks=(1,), red=SA + 0.63))
    for i in (0, 4):
        c = low[i]
        fill_books(S, sh, c, (0.115, 0.499), 0.883 - T, 4)
        c.shelf(S['shelf'], 0.883)
        vitrine(M, c, 0.8834, 1.74)
        fill_books(S, sh, c, (1.77,), TOP, 4)
    top = UPPER + T
    for k, c in enumerate(upper):
        x = sh.row(c.pile, c.x0 + 0.03, c.x0 + (0.55 if k % 2 else 0.4), top, 0.42, SPINE)
        if k in (1, 3):
            plant(M, k, (c.x1 - 0.25, 0.22, top))
        else:
            sh.stack(c.pile, x + 0.08, top, SPINE, 2)
        c.glow(ROOF - T, 4)
    corner_books(S, sh, corner, (0.115, 0.499), 4)
    cm = (corner.x0 + corner.x1) / 2
    for z, zt in ((0.883, 1.44), (1.44, 1.95), (1.95, ROOF)):
        corner.shelf(S['shelf'], z)
        wall.slab(M['c_stone'], (corner.x0 + 0.06, corner.x1 - 0.06), (BACK + 0.03, corner.front - 0.03), (z + 0.0004, z + 0.03), 0.002)
        puck(M, f'corner{z}', (cm, 0.22, zt - T), 5, (cm, 0.15, z + 0.05), 50, (1.0, 0.9, 0.78))
    props.bulls(M, (6.1, 0.18, 0.9438), 1.35, 0.13)
    props.shahnameh(M, (9.95, 0.163, 0.9438), M['c_oak'], 1.45)
    props.cylinder(M, (cm - 0.03, 0.185, 0.9134), 1.15)
    props.astrolabe(M, (cm, 0.2, 1.4704), 1.05)
    props.ewer(M, (cm, 0.19, 1.9804), 1.2)
    x, z = low[1].rest
    props.bowl(M, (x, 0.268, z + 0.0004), 0.78)
    washer(M, 44, (1.0, 0.92, 0.82))
    lines.put('emit')
    wall.put()
    face.put()
    return sh.count


def vitrine(M, c, z0, z1):
    """A glass case standing in the wall: a dark plinth, thin steel edges, glass on the front, its lamps in the lid."""
    x0, x1, y0, y1 = c.x0 + 0.05, c.x1 - 0.05, BACK + 0.02, SHELF - 0.004
    p, r = Pile(f'lib_vitrine{c.i}'), 0.006
    p.slab(M['c_stone'], (x0, x1), (y0, y1), (z0, z0 + 0.06), 0.002)
    p.slab(M['c_steel'], (x0, x1), (y0, y1), (z1 - 0.03, z1), 0.001)
    for x in (x0, x1 - r):
        for y in (y0, y1 - r):
            p.slab(M['c_steel'], (x, x + r), (y, y + r), (z0 + 0.0602, z1 - 0.0302))
    p.put()
    box(f'lib_vitrine{c.i}_front', (x1 - x0 - 2 * r - 0.001, 0.003, z1 - z0 - 0.092), ((x0 + x1) / 2, y1 - 0.003, (z0 + z1 + 0.03) / 2), M['lib_glass'], kind='glass')
    m = (x0 + x1) / 2
    for e in (-1, 1):
        puck(M, f'vitrine{c.i}{e}', (m + e * 0.2, 0.25, z1 - 0.03), 8, (m, 0.16, z0 + 0.25), 42, (1.0, 0.9, 0.78))


def plant(M, i, at):
    """A small leafy plant in a white pot."""
    x, y, z = at
    rnd = random.Random(i)
    turned(f'lib_plant{i}_pot', [(0, 0.0004), (0.05, 0.0004), (0.062, 0.1), (0.064, 0.105), (0.057, 0.105), (0.056, 0.09), (0, 0.09)], at, M['pot_white'], 40)
    bms = {'leaf': bmesh.new(), 'leaf2': bmesh.new()}
    def leaf(p, a, tilt, s):
        shape = [(0, 0), (0.5, 0.12), (0.62, 0.42), (0.36, 0.78), (0, 1.0), (-0.36, 0.78), (-0.62, 0.42), (-0.5, 0.12)]
        T_ = Matrix.Translation(P(p)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
        bm = bms[rnd.choice(('leaf', 'leaf2'))]
        mid = [bm.verts.new(T_ @ Vector((0, v * s, 0.006 * s / 0.05 * math.sin(math.pi * v)))) for v in (0, 0.42, 0.78, 1.0)]
        for side in (shape[1:4], [(-a_, b_) for a_, b_ in shape[1:4]]):
            e = [bm.verts.new(T_ @ Vector((u * s, v * s, 0.12 * s * abs(u)))) for u, v in side]
            for q in ((mid[0], e[0], e[1], mid[1]), (mid[1], e[1], e[2], mid[2]), (mid[2], e[2], mid[3])):
                bm.faces.new(q)
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        reach = rnd.uniform(0.06, 0.1)
        pts = [(x + 0.03 * math.cos(a), y + 0.03 * math.sin(a), z + 0.0885), (x + 0.4 * reach * math.cos(a), y + 0.4 * reach * math.sin(a), z + 0.17), (x + 1.0 * reach * math.cos(a), y + reach * math.sin(a), z + 0.15)]
        for p in pts[1:] + [(pts[2][0], pts[2][1] + 0.02, pts[2][2] - 0.05)]:
            leaf(p, a - math.pi / 2 + rnd.uniform(-0.9, 0.9), rnd.uniform(-0.5, 0.3), rnd.uniform(0.05, 0.07))
        tube(f'lib_plant{i}_stem{k}', pts, 0.0022, M['leaf'], 6)
    for n, bm in bms.items():
        link(f'lib_plant{i}_{n}', bm, M[n])


def build(M, E):
    props.materials(M)
    with zone('library', px=4096, samples=2):
        n = {'a': look_a, 'b': look_b, 'c': look_c}[LOOK](M, E)
    # What stops one is today's, to the centimetre.
    for name, (a, b) in {'w': (5.6, SA), 'e': (SB, 10.4)}.items():
        collider(f'bookshelf_{name}', (a, 0.0, -1), (b, 0.38, MEZZ_UNDER), structure=True)
    collider('secret_door', (SA, 0.0, -1), (SB, 0.4, 2.1), structure=True)
    print(f'library look {LOOK}: {n} books', flush=True)
