"""The library's wall: seven open walnut cases from corner to corner and up to the ceiling, deep blue behind the books, one
Persian arch over each, and a row of small arched niches with glazed ware on top. Five cases are a metre wide, the two in
the corners half as much, so the middle one, the secret door, is a case like all the others.

The door is what stands inside the middle case, behind its upright boards and its arch, so no gap shows. It sinks back
and then slides behind the case west of it, into a pocket cut in the wall (layout.SECRET_POCKET). A board closes the pocket's
mouth while the door is shut; the door pushes it in and it comes back with it (META doors 'flap')."""
import bpy, math
from mathutils import Matrix, Vector
from lib.core import zone, box, collider, area, spot, node_mat, principled, P, META
from zones import library_props as props
from zones.library_props import Pile, Shelver, grain, mottled, turned, vessel
from zones.layout import ENTRY_WALL_X, MEZZ_UNDER, PARTITION_X, SECRET_DOOR, SECRET_POCKET, WALL

SA, SB = SECRET_DOOR
WEST, EAST = ENTRY_WALL_X + 0.075, PARTITION_X - 0.1          # the two walls the cases stand between
CASES = [(WEST, 5.6), (5.6, 6.6), (6.6, SA), (SA, SB), (SB, 9.6), (9.6, 10.6), (10.6, EAST)]
NOOKS, NICHES, DOOR = (0, 6), (1, 5), 3
FACE, SHELF, SPINE = 0.376, 0.346, 0.334      # how far out the upright boards, the shelves and the books come
BACK, T, HALF = 0.016, 0.024, 0.048
TOE, TOP, UPPER, ROOF = 0.09, 2.035, 2.1, 2.7
SPRING = 1.6                                  # where the arches begin
SHELVES = (0.115, 0.499, 0.883, 1.267, 1.651)
WARM = (1.0, 0.76, 0.5)
# The door: how deep it is, its sides, its back; how far it sinks back before it goes aside.
LEAF, X0, X1 = 0.2, SA + 0.04, SA + 0.96717
Y0, SINK = SHELF - LEAF, 0.208
LINING, HEAD = 0.007, 2.0695                  # the doorway's lining, and how high it is clear
# When a face's light is baked: with the door shut, or as it is seen with the door open.
SHUT, OPEN, LOOSE, GILT, LOOSE_GILT, FLAP = range(6)
# The sill's top at the front, which one sees under the shut door: its light is baked with the door open, this much of it is
# there while the door is shut (measured against the foot boards beside it).
SILL_Y, SILL_SHUT = 0.29, (0.290, 0.258, 0.251)


class Case:
    """One case: from x0 to x1 inside, its shelves' front edge at SHELF, everything on them in `pile`."""
    def __init__(self, i, pile, x0, x1, back):
        self.i, self.pile, self.x0, self.x1, self.back = i, pile, x0, x1, back
        self.mid = (x0 + x1) / 2

    def shelf(self, mat, z):
        # `z` is its top.
        self.pile.slab(mat, (self.x0, self.x1), (self.back, SHELF), (z - T, z), hide='x0 x1 y0')

    def glow(self, z, power):
        """A strip of light under a shelf's front edge, shining down and back over the books."""
        w = self.x1 - self.x0
        area(f'L_shelf_{self.i}_{z:.2f}', power * w, (w - 0.06, 0.012), (self.mid, SHELF - 0.014, z - 0.004), (math.radians(-24), 0, 0), WARM)


def beam(name, power, at, to, half, color=WARM):
    """A small lamp aimed at a piece."""
    spot(name, power, at, color, cone=2 * half, blend=0.6, soft=0.02).rotation_euler = (P(to) - P(at)).to_track_quat('-Z', 'Y').to_euler()


def puck(M, name, at, power, to, half):
    """A small round lamp set under a board."""
    x, y, z = at
    turned(f'lib_puck_{name}', [(0, 0), (0.021, 0), (0.023, -0.002), (0.023, -0.006), (0.0, -0.006)], (x, y, z - 0.0004), M['lib_brass'], 24)
    beam(f'L_puck_{name}', power, (x, y, z - 0.014), to, half)


def when(objects, k):
    """Marks when these pieces' light is baked (SHUT, OPEN, LOOSE, or as the gold on one of them)."""
    for o in objects:
        o.data.attributes.new('when', 'INT', 'FACE').data.foreach_set('value', [k] * len(o.data.polygons))


# ---------- the arches ----------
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


def arched_face(pile, mat, x0, x1, z0, z1, curve_, y0, y1, edge):
    """A board from (x0, z0) to (x1, z1) with an arch cut out of it from its foot up; its cut edge in `edge`."""
    pts = [(curve_[0][0], z0)] + curve_ + [(curve_[-1][0], z0)]
    over = [(x1, z0)] + [(x1 if i == 0 else x0 if i == len(curve_) - 1 else x, z1) for i, (x, z) in enumerate(curve_)] + [(x0, z0)]
    verts = [(x, y1, z) for x, z in pts] + [(x, y1, z) for x, z in over] + [(x, y0, z) for x, z in pts] + [(x, y0, z) for x, z in over]
    n = len(pts)
    faces = []
    for i in range(n - 1):
        faces += [(i, i + 1, n + i + 1, n + i), (3 * n + i, 3 * n + i + 1, 2 * n + i + 1, 2 * n + i)]
    pile.solid(mat, verts, faces)
    pile.solid(edge, verts, [(i, 2 * n + i, 2 * n + i + 1, i + 1) for i in range(n - 1)])


def ribbon(pile, pts, y, w, h, mat):
    """A flat brass line laid along a curve on a face looking north."""
    n, L, Rr = len(pts), [], []
    for i, (x, z) in enumerate(pts):
        (ax, az), (bx, bz) = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
        d = math.hypot(bx - ax, bz - az)
        nx, nz = -(bz - az) / d, (bx - ax) / d
        L.append((x + nx * w / 2, z + nz * w / 2)); Rr.append((x - nx * w / 2, z - nz * w / 2))
    verts = [(x, yy, z) for yy in (y, y + h) for x, z in L] + [(x, yy, z) for yy in (y, y + h) for x, z in Rr]
    f = []
    for i in range(n - 1):
        lo, hi, ro, rh = i, n + i, 2 * n + i, 3 * n + i
        f += [(hi, hi + 1, rh + 1, rh), (lo, lo + 1, hi + 1, hi), (ro, rh, rh + 1, ro + 1), (lo, ro, ro + 1, lo + 1)]
    f += [(0, n, 3 * n, 2 * n), (n - 1, 3 * n - 1, 4 * n - 1, 2 * n - 1)]
    pile.solid(mat, verts, f, drop=range(3, 4 * (n - 1), 4))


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


def rosette(pile, M, x, y, z, r, petals=12):
    """The twelve-petalled flower of Persepolis, a few millimetres proud of the face, on a disc of darker gold: from afar a
    petal is thinner than a dot, and gold against blue would blink."""
    pile.extrude(M['lib_old_gold'], [(z + 0.93 * r * math.sin(2 * math.pi * k / 24), x + 0.93 * r * math.cos(2 * math.pi * k / 24)) for k in range(24)], 'y', y, y + 0.0008, drop=[0])
    for k in range(petals):
        a = 2 * math.pi * k / petals
        c, s = math.cos(a), math.sin(a)
        out = [(0.3 * r, -0.05 * r), (0.62 * r, -0.15 * r), (0.86 * r, -0.16 * r), (1.0 * r, -0.07 * r), (1.0 * r, 0.07 * r), (0.86 * r, 0.16 * r), (0.62 * r, 0.15 * r), (0.3 * r, 0.05 * r)]
        pile.extrude(M['lib_brass'], [(z + u * s + v * c, x + u * c - v * s) for u, v in out], 'y', y, y + 0.0022, drop=[0])
    pile.extrude(M['lib_brass'], [(z + 0.24 * r * math.sin(2 * math.pi * k / 20), x + 0.24 * r * math.cos(2 * math.pi * k / 20)) for k in range(20)], 'y', y, y + 0.003, drop=[0])


# ---------- the cases ----------
def carcass(M):
    """The seven cases, the boards between them, the top row, the crown under the ceiling. Gives back the piles and the
    cases, low and upper."""
    wood, plank, blue, toe = M['lib_wood'], M['lib_plank'], M['lib_blue'], M['lib_toe']
    wall, face = Pile('lib_case', over=True), Pile('lib_face')
    low, upper = [], []
    # A board on each side of the doorway stands outside the leaf's way; every other one is shared by two cases.
    sides = [(WEST, WEST + 0.022), (5.588, 5.612), (6.588, 6.612), (SA - 0.022, SA - 0.002), (SB + 0.002, SB + 0.022), (9.588, 9.612), (10.588, 10.612), (EAST - 0.022, EAST)]
    for i, (a, b) in enumerate(CASES):
        x0 = {0: WEST + 0.022, DOOR + 1: SB + 0.022}.get(i, a + 0.012)
        x1 = {len(CASES) - 1: EAST - 0.022, DOOR - 1: SA - 0.022}.get(i, b - 0.012)
        if i == DOOR:
            low.append(None)
        else:
            # The two beside the door are as shallow as it is, or the light on their backs gives it away.
            back = Y0 + 0.012 if i in (DOOR - 1, DOOR + 1) else BACK
            # Its rear is seen from the pocket the door slides into.
            wall.slab(blue, (x0, x1), (back - 0.012, back), (TOE, TOP + 0.035), hide='x0 x1 z0 z1' + ('' if i == DOOR - 1 else ' y0'))
            wall.slab(toe, (x0, x1), (back - 0.012, SHELF - 0.03), (0.0, TOE), hide='x0 x1 z0' + ('' if i == DOOR - 1 else ' y0'))
            wall.slab(wood, (x0, x1), (0.004, SHELF), (TOP + 0.035, UPPER), hide='x0 x1 y0 z1')
            # A foot board as the doorway has in its sill, or the sill alone would give the door away.
            wall.slab(wood, (x0, x1), (SHELF - 0.034, SHELF + 0.002), (0.0, 0.008), 0.0015, hide='x0 x1 y0 z0')
            low.append(Case(i, wall, x0, x1, back))
        u0, u1 = a + (0.022 if not i else 0.012), b - (0.022 if i == len(CASES) - 1 else 0.012)
        upper.append(Case(i + 10, wall, u0, u1, BACK))
    for x0, x1 in sides:
        # The board west of the doorway leaves the pocket's mouth open.
        wall.slab(wood, (x0, x1), (Y0 if x1 == SA - 0.002 else 0.004, SHELF + 0.003), (0.0, UPPER), hide='z0 z1' + ('' if x1 == SA - 0.002 else ' y0'))
    for x0, x1 in [sides[0], *((x - 0.012, x + 0.012) for _, x in CASES[:-1]), sides[-1]]:
        wall.slab(wood, (x0, x1), (0.004, SHELF + 0.003), (UPPER + T, ROOF - T), hide='y0 z0 z1')
    for z0, z1 in ((UPPER, UPPER + T), (ROOF - T, ROOF)):
        wall.slab(wood, (WEST, EAST), (0.004, SHELF + 0.003), (z0, z1), hide='x0 x1 y0 z1' if z1 == ROOF else 'x0 x1 y0')

    # The upright boards on the face, let 2 mm into the walls at both ends, and the rails between them, 1.5 mm behind them.
    posts = [(WEST - 0.002, WEST + HALF)] + [(b - HALF, b + HALF) for _, b in CASES[:-1]] + [(EAST - HALF, EAST + 0.002)]
    for x0, x1 in posts:
        face.slab(wood, (x0, x1), (SHELF + 0.004, FACE), (0.0, ROOF + 0.002), 0.0015, hide='z0 z1')
    for (_, x0), (x1, _) in zip(posts, posts[1:]):
        for z0, z1 in ((TOP - 0.005, UPPER + T), (ROOF - T - 0.012, ROOF + 0.002)):
            face.slab(plank, (x0, x1), (SHELF + 0.004, FACE - 0.0015), (z0, z1), 0.0015, hide='x0 x1 z1' if z1 > ROOF else 'x0 x1')
    # The crown: a small moulding from corner to corner that meets the ceiling.
    lip = [(SHELF, ROOF + 0.0004), (FACE + 0.002, ROOF + 0.0004), (FACE + 0.002, ROOF + 0.01), (FACE + 0.007, ROOF + 0.014), (FACE + 0.009, ROOF + 0.022),
           (FACE + 0.016, ROOF + 0.033), (FACE + 0.026, ROOF + 0.038), (FACE + 0.028, ROOF + 0.042), (FACE + 0.028, MEZZ_UNDER + 0.0006), (SHELF, MEZZ_UNDER + 0.0006)]
    face.extrude(plank, lip, 'x', WEST - 0.002, EAST + 0.002, drop=[0, 1, 2 + 8, 2 + 9])
    return wall, face, low, upper


# ---------- the doorway and the door ----------
def doorway(M):
    """The way through: a lined opening with a sill and a casing on the range's side, the pocket, and the track in the sill.
    Gives back the box of the sill's top at the front."""
    wood, toe, brass = M['lib_wood'], M['lib_toe'], M['lib_brass']
    out = -WALL - 0.05                      # the range's own face of the wall
    far, near, deep = out - 0.014, SHELF + 0.002, SECRET_POCKET[1]
    p = Pile('lib_way')
    slot = (-deep + 0.006, Y0)              # where the leaf goes through the west side
    w, e = (SA, SA + LINING), (SB - LINING, SB)
    # In front of the slot the lining is as thick as the room beside the leaf: from the range no gap shows round it.
    p.slab(wood, (SA, X0 - 0.002), (slot[1], near), (0.0, HEAD), 0.0015, hide='x0 z0 z1')
    p.slab(wood, (X1 + 0.002, e[0] + 0.001), (slot[1], near - 0.0004), (0.0, HEAD), 0.0015, hide='x1 z0 z1')
    p.slab(wood, w, (out, slot[0]), (0.0, HEAD), hide='x0 z0 z1 y0')
    p.slab(wood, e, (out, near), (0.0, HEAD), hide='x1 z0 z1 y0')
    p.slab(wood, (SA, SB), (out, SHELF - 0.004), (HEAD, UPPER), hide='x0 x1 z1 y0')
    p.slab(wood, (w[1], e[0]), (far, SILL_Y), (0.0, 0.008), 0.0015, hide='x0 x1 z0 y1')
    p.slab(wood, (X0 - 0.002, X1 + 0.002), (SILL_Y, near), (0.0, 0.008), 0.0015, hide='x0 x1 z0 y0')
    # The casing round it in the range, and the wall's cut edge behind it.
    for x0, x1, z0, z1 in ((SA - 0.07, w[1], 0.0, HEAD), (e[0], SB + 0.07, 0.0, HEAD), (SA - 0.07, SB + 0.07, HEAD + 0.0004, HEAD + 0.085)):
        p.slab(wood, (x0, x1), (far, out - 0.0004), (z0, z1), 0.002, hide='y1 z0' if not z0 else 'y1')
    when(p.put(), OPEN)
    # The pocket's inside, dark.
    q, px = Pile('lib_pocket'), SECRET_POCKET[0]
    q.slab(toe, (px, SA), (-deep + 0.0005, -deep + 0.0035), (0.0, UPPER), hide='x0 x1 y0 z0 z1')
    q.slab(toe, (px, SA), (-deep + 0.0035, Y0), (0.0, 0.004), hide='x0 x1 y0 y1 z0')
    q.slab(toe, (px, SA), (-deep + 0.0035, Y0), (HEAD, UPPER), hide='x0 x1 y0 y1 z1')
    q.slab(toe, (px, px + 0.004), (-deep + 0.0035, Y0), (0.004, HEAD), hide='x0 y0 y1 z0 z1')
    when(q.put(), OPEN)
    # The brass track it runs along, let into the sill, back from both its ends and then west.
    b, mid = Pile('lib_way_track'), Y0 + LEAF / 2 - SINK
    for x0, x1, y0, y1 in ((w[1] + 0.001, 8.464, mid - 0.004, mid + 0.004), (7.746, 7.754, mid + 0.0044, Y0 + LEAF / 2), (8.456, 8.464, mid + 0.0044, Y0 + LEAF / 2)):
        b.slab(brass, (x0, x1), (y0, y1), (0.0082, 0.0094), hide='z0')
    when(b.put(), LOOSE)
    return [X0 - 0.002, SILL_Y, 0.006, X1 + 0.002, near, 0.0081]


def door(M, fill):
    """The secret door's leaf, a case of its own, finished on every side. It moves, so its light is in a small map of its own:
    its front as it stands shut, its back and its sides out in the light of the range, the red book tipped out."""
    wood, blue, brass, toe = M['lib_wood'], M['lib_blue'], M['lib_brass'], M['lib_toe']
    lift = Matrix.Translation((0, -1.2, 0))
    with zone('secret_door', px=2048, samples=2, gap=6) as g:
        leaf, skin, red = Pile('secret_leaf', over=True), Pile('secret_skin'), Pile('secret_red', over=True)
        y1, z0, z1 = SHELF - 0.001, 0.014, 2.06
        leaf.slab(blue, (X0 + 0.012, X1 - 0.012), (Y0, Y0 + 0.012), (TOE, 2.03), only='y1')
        leaf.slab(toe, (X0 + 0.012, X1 - 0.012), (Y0, SHELF - 0.03), (z0, TOE), only='y1 z1')
        leaf.slab(wood, (X0 + 0.012, X1 - 0.012), (Y0, SHELF - 0.002), (2.03, z1), only='y1 z0')
        for a, b, inner in ((X0, X0 + 0.012, 'x1'), (X1 - 0.012, X1, 'x0')):
            leaf.slab(wood, (a, b), (Y0, y1), (z0, z1), only='y1 ' + inner)
            skin.slab(wood, (a, b), (Y0, y1), (z0, z1), only='x1' if inner == 'x0' else 'x0')
        skin.slab(wood, (X0, X1), (Y0, y1), (z0, z1), only='z0 z1')
        # Its back: a frame of boards round two sunk panels, a brass plate to push it by.
        rails = ((z0, 0.14), (1.0, 1.1), (1.96, z1))
        for x in ((X0, X0 + 0.08), (X1 - 0.08, X1)):
            skin.slab(wood, x, (Y0 - 0.008, Y0 - 0.0002), (z0, z1), 0.0015, hide='y1')
        for z in rails:
            skin.slab(M['lib_plank'], (X0 + 0.08, X1 - 0.08), (Y0 - 0.0074, Y0 - 0.0002), z, 0.0012, hide='x0 x1 y1')
        skin.slab(M['lib_plank'], (X0 + 0.08, X1 - 0.08), (Y0 - 0.0002, Y0 + 0.004), (0.14, 1.96), only='y0')
        skin.slab(brass, (X1 - 0.065, X1 - 0.015), (Y0 - 0.0092, Y0 - 0.0082), (0.96, 1.14), 0.0004, hide='y1')
        # The board in the pocket's mouth, flush with the doorway's lining.
        flap = Pile('secret_flap')
        flap.slab(wood, (SA + 0.0005, SA + LINING), (-SECRET_POCKET[1] + 0.0065, Y0 - 0.0005), (0.0095, HEAD - 0.0015), 0.001)
        when(flap.put(), FLAP)
        sh = fill(Case(DOOR, leaf, X0 + 0.012, X1 - 0.012, Y0 + 0.012), red)
        when(leaf.put(), SHUT)
        when(skin.put(), OPEN)
        when(red.put(), LOOSE)
        when(leaf.over.put(), GILT)
        when(red.over.put(), LOOSE_GILT)
        hinge = Vector(sh.red['hinge'])
        tip = Matrix.Translation(hinge) @ Matrix.Rotation(math.radians(-TIP), 4, 'X') @ Matrix.Translation(-hinge)
        g['grained'], g['far'] = {'of': {'lib_wood': 2, 'lib_plank': 0}, 'north': Y0 + 0.005}, FAR
        g['poses'] = [{'faces': SHUT, 'without': [LOOSE, GILT, LOOSE_GILT]}, {'faces': OPEN, 'move': lift, 'without': [FLAP]}, {'faces': LOOSE, 'part': tip, 'without': [LOOSE_GILT]}, {'faces': GILT, 'without': [LOOSE, LOOSE_GILT]}, {'faces': LOOSE_GILT, 'part': tip}, {'faces': FLAP}]
    return sh.red


TIP = 16         # degrees the red book tips out


# ---------- what stands in them ----------
def fill_books(M, sh, case, tops, end_z, red=None, stacks=(), short=None):
    """Books on every shelf of a case. `stacks`: the shelves (by number) whose row stops for a small pile of lying books;
    `short`: (a shelf, the room at its east end left for something else)."""
    for k, z in enumerate(tops):
        case.shelf(M['lib_plank'], z)
        roof = tops[k + 1] - T if k + 1 < len(tops) else end_z
        a, b, deep = case.x0 + 0.006, case.x1 - 0.006, SHELF - case.back - 0.027
        pull = red if k == 2 else None
        if k in stacks:
            x = sh.row(case.pile, a, b - 0.3, z, roof - z, SPINE, red=pull, deep=deep)
            case.rest = (x + 0.165, sh.stack(case.pile, x + 0.05, z, SPINE, 3, min(0.23, b - x - 0.07), deep - 0.008))
        elif short and k == short[0]:
            x = sh.row(case.pile, a, b - short[1], z, roof - z, SPINE, deep=deep)
            case.gap = (x + b) / 2
        else:
            lean = sh.r.random() < 0.5 and not pull
            x = sh.row(case.pile, a, b - (0.12 if lean else 0), z, roof - z, SPINE, red=pull, deep=deep)
            if lean:
                sh.leaning(case.pile, x, 0.19, z, SPINE, deep - 0.007)
        case.glow(roof, 3.6)
    return sh


def materials(M):
    props.materials(M)
    M['lib_wood'] = node_mat('lib_wood', grain((0.15, 0.068, 0.034), (0.085, 0.037, 0.02), 'z', 0.35))
    M['lib_plank'] = node_mat('lib_plank', grain((0.15, 0.068, 0.034), (0.085, 0.037, 0.02), 'x', 0.35))
    M['lib_blue'] = node_mat('lib_blue', mottled((0.018, 0.075, 0.17), (0.013, 0.055, 0.13), 18))
    M['lib_sky'] = node_mat('lib_sky', mottled((0.05, 0.3, 0.33), (0.035, 0.24, 0.28), 16))
    M['lib_toe'] = principled('lib_toe', (0.02, 0.011, 0.008), 0.6)
    M['lib_old_gold'] = principled('lib_old_gold', (0.2, 0.125, 0.045), 0.6)
    M['lib_marble'] = node_mat('lib_marble', mottled((0.58, 0.54, 0.47), (0.49, 0.45, 0.38), 9))


CLOTHS = ((0.151, 0.022, 0.018), (0.094, 0.014, 0.022), (0.022, 0.068, 0.043), (0.022, 0.036, 0.108), (0.19, 0.099, 0.045), (0.025, 0.022, 0.022), (0.238, 0.184, 0.115), (0.025, 0.115, 0.122))
BOUND = {*(f'lib_cloth{i}' for i in range(len(CLOTHS))), 'lib_leather', 'lib_black', 'lib_blue', 'lib_red'}      # what books are bound in
FAR = {'books': BOUND, 'pages': {'lib_edges'}, 'band': 0.03}      # what goes over into its neighbours from afar (lib/faraway.py)


def build(M, E):
    materials(M)
    cloth = [principled(f'lib_cloth{i}', c, 0.5) for i, c in enumerate(CLOTHS)]
    pieces = lambda: zone('library_pieces', px=2048, samples=2, gap=4)
    with zone('library', px=4096, samples=2, gap=4) as g:
        # The doorway's lining and its frame in the range.
        g['grained'], g['far'] = {'of': {'lib_wood': 2, 'lib_plank': 0}, 'north': 0.1, 'head': HEAD}, FAR
        g['poses'] = [{'faces': SHUT, 'without': [GILT]}, {'faces': OPEN, 'without': [LOOSE], 'away': ['secret_door']}, {'faces': LOOSE, 'away': ['secret_door']}, {'faces': GILT}]
        wall, face, low, upper = carcass(M)
        sh = Shelver(M, 23, cloth, [M['lib_leather'], M['lib_black'], M['lib_blue']], styles=('lines', 'ribs', 'foot', 'ribs'), sets=0.65)
        # Every case has the same arch, the secret door's too: its arch is part of the frame, the leaf moves behind it.
        front, y0, y1 = Pile('lib_flowers'), SHELF + 0.004, FACE - 0.008
        for i, (a, b) in enumerate(CASES):
            x0, x1 = a + HALF, b - HALF
            m, half = (x0 + x1) / 2, (x1 - x0) / 2
            spring = SPRING if i not in NOOKS else 1.72
            A = arch(m, half - 0.004, spring)
            arched_face(face, M['lib_blue'], x0, x1, spring - 0.02, TOP - 0.005, A, y0, y1, M['lib_plank'])
            ribbon(front, offset(A, 0.014, x0 + 0.003, x1 - 0.003), y1, 0.005, 0.0025, M['lib_brass'])
            for e in (-1, 1):
                rosette(front, M, m + e * (half - (0.075 if i not in NOOKS else 0.052)), y1, TOP - (0.078 if i not in NOOKS else 0.056), 0.046 if i not in NOOKS else 0.032)
        front.put()
        # The two metre-wide niches at the height of the eye, over two rows of books, and the two narrow ones over three.
        for i in (*NICHES, *NOOKS):
            c, wide = low[i], i in NICHES
            tops, floor = (SHELVES[:2], SHELVES[2]) if wide else (SHELVES[:3], SHELVES[3])
            fill_books(M, sh, c, tops, floor - T)
            c.shelf(M['lib_plank'], floor)
            side = 0.3 if wide else 0.15
            wall.slab(M['lib_marble'], (c.mid - side, c.mid + side), (BACK + 0.03, SHELF - 0.02 if wide else 0.293), (floor + 0.0004, floor + 0.042), 0.003, hide='z0')
            for e in (-1, 1):
                puck(M, f'niche{i}{e}', (c.mid + e * (0.24 if wide else 0.11), 0.26, TOP + 0.035), 13 if wide else 6, (c.mid, 0.16, 1.15 if wide else 1.45), 40)
            area(f'L_niche{i}', 7.0 if wide else 3.0, (0.78 if wide else 0.34, 0.02), (c.mid, 0.05, 1.98), (math.radians(4), 0, 0), WARM)
        fill_books(M, sh, low[DOOR - 1], SHELVES, TOP, stacks=(3,))
        fill_books(M, sh, low[DOOR + 1], SHELVES, TOP, stacks=(1,), short=(3, 0.27))
        red = door(M, lambda c, pile: fill_books(M, sh, c, SHELVES, 2.03, red=(SA + 0.63, pile)))
        # The top row: the house of china, three small arched niches to a case, one to a narrow one, a glazed piece in each.
        kinds, glazes, n = ('flask', 'bowl', 'jar', 'vase', 'dish'), ('lib_glaze', 'lib_milk', 'lib_cobalt', 'lib_glaze', 'lib_milk', 'lib_glaze', 'lib_cobalt'), 0
        zb, zt = UPPER + T, ROOF - T - 0.012
        for i, (c, (a, b)) in enumerate(zip(upper, CASES)):
            x0, x1 = a + HALF, b - HALF
            k = 1 if i in NOOKS else 3
            w = (x1 - x0) / k
            for j in range(k):
                u0, u1, m = x0 + j * w, x0 + (j + 1) * w, x0 + (j + 0.5) * w
                arched_face(face, M['lib_wood'], u0, u1, zb, zt, arch(m, w / 2 - 0.02, zb + (0.3 if k > 1 else 0.26), 0.5, 55, 1.9), y0, y1, M['lib_gilt'])
                if j:
                    wall.slab(M['lib_wood'], (u0 - 0.006, u0 + 0.006), (BACK, SHELF + 0.003), (zb, ROOF - T), hide='y0 z0 z1')
                wall.slab(M['lib_sky'], (u0 + 0.006 if j else c.x0, u1 - 0.006 if j < k - 1 else c.x1), (BACK - 0.012, BACK + 0.004), (zb, ROOF - T), only='y1')
                wall.slab(M['lib_wood'], (m - 0.07, m + 0.07), (0.15, 0.29), (zb + 0.0004, zb + 0.03), 0.002, hide='z0')
                kind = kinds[(n * 2) % 5] if k > 1 else 'jar' if i else 'flask'
                vessel(f'lib_china{n}', kind, (m, 0.22, zb + 0.031), M[glazes[n % 7] if k > 1 else 'lib_cobalt'], 1.05 if kind == 'dish' else 1.35 if k > 1 else 1.8)
                area(f'L_china{n}', 1.5, (w - 0.08, 0.02), (m, 0.31, ROOF - T - 0.01), (math.radians(-14), 0, 0), WARM)
                n += 1
        sill = doorway(M)
        wall.put()
        when(wall.over.put(), GILT)
        face.put()
        with pieces():
            west, east = low[0].mid, low[6].mid
            props.bulls(M, (low[1].mid, 0.18, 0.9254), 1.45, 0.24)
            props.shahnameh(M, (low[5].mid, 0.18, 0.9254), M['lib_plank'], 1.5)
            block = Pile('lib_cylinder_block')
            block.slab(M['lib_marble'], (east - 0.17, east + 0.17), (0.1, 0.29), (1.3094, 1.40), 0.003, hide='z0')
            block.put()
            props.cylinder(M, (east, 0.19, 1.4004), 1.2, (east, 0.325, SHELVES[3]))
            props.ewer(M, (west, 0.19, 1.3094), 1.3)
            props.astrolabe(M, (low[DOOR + 1].gap, 0.25, 1.2674), 0.9)
            x, z = low[DOOR - 1].rest
            props.bowl(M, (x, 0.24, z + 0.0004), 0.78)
            bpy.context.view_layer.update()
            META['pieces'] = {}
            for i in ('ewer', 'bulls', 'bowl', 'astrolabe', 'folio', 'cylinder'):
                at = [o.matrix_world @ v.co for o in bpy.data.objects if o.name.startswith(f'lib_{i}') for v in o.data.vertices]
                META['pieces'][i] = {'min': [round(min(v[a] for v in at), 3) for a in range(3)], 'max': [round(max(v[a] for v in at), 3) for a in range(3)]}
        # A slim lamp under the ceiling along the whole wall, a metre in front of it: it lights the books from the front, so the
        # shelves no longer shade them.
        mid, long = (WEST + EAST) / 2, EAST - WEST - 0.4
        box('lib_washer', (long, 0.045, 0.03), (mid, 1.0, MEZZ_UNDER - 0.0155), M['lib_black'], bevel=0.003)
        # A lip on the room's side: from across the house the lamp itself would be a glaring line thinner than a dot. It shows
        # from about 3 m, from below.
        box('lib_washer_lip', (long, 0.005, 0.018), (mid, 1.025, MEZZ_UNDER - 0.0305), M['lib_black'], bevel=0.001)
        box('shelf_led', (long - 0.06, 0.012, 0.001), (mid, 1.006, MEZZ_UNDER - 0.0312), E['warm_soft'], kind='emit')
        area('L_washer', 68, (long - 0.1, 0.03), (mid, 0.99, MEZZ_UNDER - 0.035), (math.radians(-38), 0, 0), (1.0, 0.84, 0.66))['alone'] = 'shell'
    META['doors'] = META.get('doors', []) + [{
        'id': 'secret', 'collider': 'secret_door', 'parts': 'secret_', 'at': [(SA + SB) / 2, round(Y0 + LEAF / 2, 4), 0], 'book': {**red, 'tip': TIP},
        'sink': SINK, 'aside': round(SA + LINING - 0.001 - X1, 4),
        'flap': {'box': [round(v, 4) for v in (SA, -SECRET_POCKET[1], 0.009, SA + LINING, Y0, HEAD)], 'gap': round(X0 - SA - LINING, 4)},
        'sill': {'box': [round(v, 4) for v in sill], 'shut': SILL_SHUT}}]
    for name, (a, b) in {'w': (WEST, SA), 'e': (SB, EAST)}.items():
        collider(f'bookshelf_{name}', (a, 0.0, -1), (b, 0.38, MEZZ_UNDER), structure=True)
    collider('secret_door', (SA, 0.0, -1), (SB, 0.4, 2.1), structure=True)
    print(f'library: {sh.count} books', flush=True)
