"""What stands on the library's shelves: single books, each with its boards, its rounded back and its pages, set in calm runs;
and the pieces shown on their own: the two bulls of a Persepolis column, the Cyrus Cylinder, an open Shahnameh on its
folding stand, a brass bowl, a turquoise ewer and an astrolabe."""
import math
import os
import random
import bpy
import bmesh
from mathutils import Matrix, Vector
from lib.core import link, node_mat, point, principled, P
from lib.shapes import charts

ASSETS = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'web', 'assets')


SIDES = ('z0', 'z1', 'y0', 'x1', 'y1', 'x0')      # a board's faces, in the order extrude() makes them


class Pile:
    """Many small solids of a few materials, gathered into one mesh per material. `over`: a second pile for what
    lies flat on this one's faces (a book's gold and its label), baked after it, or its light would bake black under them."""
    def __init__(self, name, over=False):
        self.name, self.bm, self.over = name, {}, Pile(f'{name}_over') if over else None

    def mesh(self, mat):
        return self.bm.setdefault(mat.name, (mat, bmesh.new()))[1]

    def solid(self, mat, verts, faces, turn=None, drop=(), chart=None):
        # A closed body is turned right side out, then loses the faces in `drop`; an open patch keeps the side it was given.
        # `chart`: every corner's place in a light map chart of its own (shapes.charts).
        edges = {}
        for f in faces:
            for a, b in zip(f, (*f[1:], f[0])):
                edges[frozenset((a, b))] = edges.get(frozenset((a, b)), 0) + 1
        V = [Vector(v) for v in verts]
        if all(n == 2 for n in edges.values()) and sum(V[f[0]].dot(V[f[i]].cross(V[f[i + 1]])) for f in faces for i in range(1, len(f) - 1)) < 0:
            faces = [f[::-1] for f in faces]
        bm = self.mesh(mat)
        if chart:
            uv, mark = (bm.loops.layers.uv['Chart'], bm.faces.layers.int['charted']) if 'Chart' in bm.loops.layers.uv else charts(bm)
        vs = [bm.verts.new(P(turn @ v if turn else v)) for v in V]
        for i, f in enumerate(faces):
            if i not in drop:
                made = bm.faces.new([vs[j] for j in f])
                if chart:
                    made[mark] = 1
                    for l, j in zip(made.loops, f):
                        l[uv].uv = chart[j]
        for v in vs:
            if not v.link_faces:
                bm.verts.remove(v)

    def extrude(self, mat, outline, axis, a, b, turn=None, drop=()):
        """An outline of points in the two other axes, from a to b along `axis`. Its faces: the two ends, then its sides in turn."""
        n = len(outline)
        at = {'x': lambda p, t: (t, p[0], p[1]), 'y': lambda p, t: (p[1], t, p[0]), 'z': lambda p, t: (p[0], p[1], t)}[axis]
        verts = [at(p, a) for p in outline] + [at(p, b) for p in outline]
        faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        self.solid(mat, verts, faces, turn, drop)

    def slab(self, mat, x, y, z, bevel=0.0, turn=None, hide='', only=''):
        """A board. `hide`: the sides nobody can see, as 'x0 y0 z1' (west, back, top ...), left out of the model and of its
        light map; `only`: all but these are."""
        (x0, x1), (y0, y1), (z0, z1) = x, y, z
        gone = [s for s in SIDES if (s not in only.split() if only else s in hide.split())]
        if not bevel:
            return self.extrude(mat, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'z', z0, z1, turn, [SIDES.index(s) for s in gone])
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, y1 - y0, z1 - z0, 1)))
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, profile=0.5, affect='EDGES')
        bm.verts.index_update()
        bm.normal_update()
        flat = {(a, s): f'{"xyz"[a]}{int(s > 0)}' for a in range(3) for s in (-1, 1)}
        away = [i for i, f in enumerate(bm.faces) for a in range(3) if abs(f.normal[a]) > 0.999 and flat[a, math.copysign(1, f.normal[a])] in gone]
        self.solid(mat, [v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], turn, away)
        bm.free()

    def put(self, kind='baked'):
        return [link(f'{self.name}_{n}', bm, mat, kind) for n, (mat, bm) in self.bm.items()]


def materials(M):
    M['lib_page'] = principled('lib_page', (0.62, 0.53, 0.38), 0.9)
    M['lib_gilt'] = principled('lib_gilt', (0.62, 0.42, 0.14), 0.35, 0.3)
    # Quieter than the gold and the pages one looks at up close: on hundreds of books they would blink from across the house.
    M['lib_tooling'] = principled('lib_tooling', (0.37, 0.25, 0.09), 0.4, 0.3)
    M['lib_edges'] = principled('lib_edges', (0.33, 0.28, 0.2), 0.9)
    M['lib_stone'] = node_mat('lib_stone', mottled((0.36, 0.33, 0.29), (0.25, 0.23, 0.20), 14))
    M['lib_clay'] = node_mat('lib_clay', mottled((0.46, 0.33, 0.19), (0.33, 0.22, 0.12), 24))
    M['lib_wedge'] = principled('lib_wedge', (0.075, 0.042, 0.02), 0.95)
    M['lib_glaze'] = principled('lib_glaze', (0.02, 0.34, 0.36), 0.12)
    M['lib_cobalt'] = principled('lib_cobalt', (0.015, 0.06, 0.28), 0.12)
    M['lib_milk'] = principled('lib_milk', (0.66, 0.65, 0.58), 0.2)
    M['lib_brass'] = principled('lib_brass', (0.62, 0.42, 0.16), 0.28, 0.6)
    M['lib_groove'] = principled('lib_groove', (0.09, 0.05, 0.015), 0.6)
    M['lib_black'] = principled('lib_black', (0.012, 0.012, 0.014), 0.5)
    M['lib_card'] = principled('lib_card', (0.72, 0.69, 0.6), 0.9)
    M['lib_leather'] = principled('lib_leather', (0.16, 0.022, 0.018), 0.45)
    M['lib_red'] = principled('lib_red', (0.55, 0.022, 0.025), 0.5)


def mottled(c1, c2, scale):
    def build(nt, b):
        no, mix = nt.nodes.new('ShaderNodeTexNoise'), nt.nodes.new('ShaderNodeMix')
        no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = scale, 6
        mix.data_type = 'RGBA'
        mix.inputs['A'].default_value, mix.inputs['B'].default_value = (*c1, 1), (*c2, 1)
        nt.links.new(no.outputs['Fac'], mix.inputs['Factor'])
        nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.85
    return build


def grain(c1, c2, along, rough=0.42, shift=0.0):
    """Wood whose grain runs along one axis; `shift` takes it from another part of the tree."""
    def build(nt, b):
        n, l = nt.nodes, nt.links
        tc, mp, no, ramp = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise'), n.new('ShaderNodeValToRGB')
        mp.inputs['Scale'].default_value = {'x': (1.6, 34, 34), 'y': (34, 1.6, 34), 'z': (34, 34, 1.6)}[along]
        mp.inputs['Location'].default_value = (shift, shift, shift)
        no.inputs['Scale'].default_value, no.inputs['Detail'].default_value, no.inputs['Roughness'].default_value = 1.0, 7, 0.62
        e = ramp.color_ramp.elements
        e[0].position, e[1].position, e[0].color, e[1].color = 0.36, 0.66, (*c2, 1), (*c1, 1)
        l.new(tc.outputs['Object'], mp.inputs['Vector']); l.new(mp.outputs['Vector'], no.inputs['Vector'])
        l.new(no.outputs['Fac'], ramp.inputs['Fac']); l.new(ramp.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
    return build


# ---------- books ----------
BOARD, SQUARE = 0.0026, 0.003      # a cover's thickness, and how far it stands past the pages
AIR = 0.0012                       # between two books, so no two of their sides share a plane


def rounding(t):
    """How far the middle of a back `t` thick stands out past its sides."""
    return min(0.0045, t * 0.11)


COVERED = (9.0, 9.0)               # a book's side against something that hides all of it


def book(pile, M, cloth, x, front, z, t, d, h, bands=(), label=None, lean=0.0, west=None, east=None, lying=None):
    """One book standing on z, its back to the room at y = front, from x to x + t. `lean`: how far its top goes over to the
    west. `west`, `east`: how high and how far out what stands against that side reaches (None: nothing does), so that only
    the strip of the side that shows is made. What nobody can see is left out: a house of these is mostly hidden sides."""
    turn = Matrix.Translation((x, 0, z)) @ Matrix.Rotation(-lean, 4, 'Y') @ Matrix.Translation((-x, 0, -z)) if lean else lying
    bulge = rounding(t)
    arc = [(x + t * k / 6, front - bulge * (2 * k / 6 - 1) ** 2) for k in range(7)]
    y0, inner = front - d, front - bulge - 2 * BOARD
    shell = [(x + BOARD, y0), (x + BOARD, inner), (x + t - BOARD, inner), (x + t - BOARD, y0), (x + t, y0), *arc[::-1], (x, y0)]
    # The faces of extrude(): 0 its foot, 1 its top, 2 to 4 inside the covers, 5 and 14 their back edges, 6 and 13 its sides.
    drop = [2, 3, 4, 5, 14] + ([] if lying or lean else [0])
    for side, by, at_x in ((6, east, x + t), (13, west, x)):
        if by is None:
            continue
        drop.append(side)
        edge, high, out = front - bulge, by[0] - 0.004, by[1] - 0.004
        strips = [(max(y0, out), edge, z + 0.0004, z + h)] if edge > by[1] else []
        if h > by[0]:
            strips.append((y0, max(y0, out) if strips else edge, z + max(high, 0.0004), z + h))
        for ya, yb, za, zb in strips:
            quad = [(at_x, ya, za), (at_x, yb, za), (at_x, yb, zb), (at_x, ya, zb)]
            pile.solid(cloth, quad, [(0, 1, 2, 3) if side == 6 else (3, 2, 1, 0)], turn)
    pile.extrude(cloth, shell, 'z', z + 0.0004, z + h, turn, drop)
    pile.slab(M['lib_edges'], (x + BOARD + 0.0003, x + t - BOARD - 0.0003), (y0 + SQUARE, inner - 0.0003), (z + SQUARE, z + h - SQUARE), turn=turn, only='z0 z1' if lying else 'z1')
    # The air to the next book is closed just behind their backs: a black gap a millimetre wide blinks from afar.
    if east not in (None, COVERED):
        deep, high = min(front - bulge, east[1]) - 0.0005, z + min(h, east[0]) - 0.001
        pile.solid(cloth, [(x + t + AIR, deep, z + 0.0004), (x + t, deep, z + 0.0004), (x + t, deep, high), (x + t + AIR, deep, high)], [(0, 1, 2, 3)], turn)
    # What is on its back lies on the curve, less than a millimetre proud.
    def strip(mat, a, b, over=0.0007, side=0.0):
        pts = [(px, py + over) for px, py in arc if x + side - 1e-6 <= px <= x + t - side + 1e-6]
        if len(pts) < 2:
            return
        n = len(pts)
        verts = [(px, py, a) for px, py in pts] + [(px, py, b) for px, py in pts]
        # A line of gold is thinner than a texel, and would miss the light: its chart is as large, but twice as wide as high.
        area = (pts[-1][0] - pts[0][0]) * (b - a)
        wide, high = math.sqrt(2 * area), math.sqrt(area / 2)
        pile.over.solid(mat, verts, [(i + 1, i, n + i, n + i + 1) for i in range(n - 1)], turn, chart=[(wide * i / (n - 1), up) for up in (0, high) for i in range(n)])
    for a, b in bands:
        strip(M['lib_tooling'], z + h * a, z + h * a + b)
    if label and t > 0.02:
        strip(label, z + h * 0.62, z + h * 0.8, 0.0005, t / 6)
        for k in (0.615, 0.795):
            strip(M['lib_tooling'], z + h * k, z + h * k + 0.0014, 0.001, t / 6)


STYLES = {'plain': (), 'lines': ((0.1, 0.0016), (0.9, 0.0016)), 'ribs': ((0.09, 0.0022), (0.26, 0.0022), (0.44, 0.0022), (0.86, 0.0022)), 'foot': ((0.07, 0.006), (0.12, 0.0014), (0.9, 0.0014))}


class Shelver:
    """Fills shelves with books in runs: a few of one height and one cloth (a set), then some singles, so a shelf is quiet
    from the door and every book is its own up close."""
    def __init__(self, M, seed, cloths, labels, sizes=((0.024, 0.05), (0.21, 0.3), (0.15, 0.2)), styles=('plain', 'lines', 'ribs', 'foot'), sets=0.6):
        self.M, self.r, self.cloths, self.labels, self.sizes, self.styles, self.sets = M, random.Random(seed), cloths, labels, sizes, styles, sets
        self.last, self.count, self.red = None, 0, None

    def cloth(self):
        c = self.r.choice([c for c in self.cloths if c is not self.last])
        self.last = c
        return c

    def row(self, pile, x0, x1, z, room, front, red=None, deep=None):
        """Books from x0 (against a board) to at most x1 on z under a clear height `room`. `red`: (about where the one red book
        goes, the pile it goes into). Gives back where the books end."""
        M, r = self.M, self.r
        (ta, tb), (ha, hb), (da, db) = self.sizes
        hb = min(hb, room - 0.03)
        ha = min(ha, hb - 0.04)
        db = min(db, deep or db)
        x, run, full = x0, [], False
        while not full:
            is_set = r.random() < self.sets
            c, style, label = self.cloth(), r.choice(self.styles), r.choice(self.labels) if r.random() < 0.5 else None
            t, h, d = r.uniform(ta, tb), r.uniform(ha, hb), r.uniform(da, db)
            for _ in range(r.randint(4, 8) if is_set else r.randint(2, 4)):
                if not is_set:
                    c = self.cloth() if r.random() < 0.6 else c
                    t, h, d, style, label = r.uniform(ta, tb), r.uniform(ha, hb), r.uniform(da, db), r.choice(self.styles), r.choice(self.labels) if r.random() < 0.4 else None
                pull = red is not None and x >= red[0]
                if pull:
                    into, red, tt, hh, cc = red[1], None, 0.04, min(0.3, hb), M['lib_red']
                else:
                    into, tt, hh, cc = pile, t * r.uniform(0.985, 1.015) if is_set else t, h, c
                full = x + tt > x1
                if full:
                    break
                run.append((into, cc, x, front - (r.uniform(0, 0.0015) if is_set or pull else r.uniform(0, 0.012)), tt, d, hh, STYLES['ribs' if pull else style], None if pull else label))
                x += tt + AIR
        self.count += len(run)
        for i, (into, cc, bx, by, tt, d, hh, bands, label) in enumerate(run):
            # What stands beside it; the red book moves, so it hides nothing and nothing hides it.
            beside = [None if q is None or q[0] is not pile or into is not pile else (q[6], q[3] - rounding(q[4])) for q in (run[i - 1] if i else None, run[i + 1] if i + 1 < len(run) else None)]
            if not i:
                beside[0] = COVERED
            book(into, M, cc, bx, by, z, tt, d, hh, bands, label, west=beside[0], east=beside[1])
            if into is not pile:
                self.red = {'hinge': [round(bx + tt / 2, 4), round(by, 4), round(z, 4)], 'min': [round(bx, 4), round(by - d, 4), round(z, 4)], 'max': [round(bx + tt, 4), round(by, 4), round(z + hh, 4)]}
        return x

    def leaning(self, pile, xp, h, z, front, deep):
        """A book `h` high leaning west on a higher one whose east side is at xp."""
        r, (ta, tb), _, (da, db) = self.r, *self.sizes
        a = math.radians(r.uniform(9, 13))
        book(pile, self.M, self.cloth(), xp + h * math.sin(a) + AIR, front - r.uniform(0, 0.006), z, r.uniform(ta, tb) * 0.8, min(deep, r.uniform(da, db)), h, STYLES[r.choice(self.styles)], None, a)
        self.count += 1

    def stack(self, pile, x, z, front, n=3, w=0.24, deep=0.17):
        """Books lying on each other, their backs to the room; gives back the top's height."""
        r = self.r
        for i in range(n):
            t, long, deep, off = r.uniform(0.026, 0.044), w - i * 0.014, min(deep, r.uniform(0.15, 0.17)), r.uniform(-0.006, 0.006)
            # Lying down: its height along the shelf, its thickness up.
            down = Matrix(((0, 0, 1, x + off + i * 0.007), (0, 1, 0, 0), (-1, 0, 0, z + t), (0, 0, 0, 1)))
            book(pile, self.M, self.cloth(), 0, front - 0.006 - i * 0.002, 0, t, deep, long, STYLES[r.choice(self.styles)], None, lying=down)
            self.count += 1
            z += t + 0.0004
        return z


# ---------- turned pieces ----------
def turned(name, prof, at, mat, seg=48, turn=None):
    """A profile of (radius, height) turned about the upright through `at`."""
    bm, c = bmesh.new(), Vector(at)
    rings = []
    for r, z in prof:
        ring = [Vector((r * math.cos(2 * math.pi * k / seg), r * math.sin(2 * math.pi * k / seg), z)) for k in range(seg)] if r > 1e-5 else [Vector((0, 0, z))]
        rings.append([bm.verts.new(P((turn @ v if turn else v) + c)) for v in ring])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            f = [a[k % len(a)], a[j % len(a)], b[j % len(b)], b[k % len(b)]]
            f = [v for i, v in enumerate(f) if v not in f[:i]]
            if len(f) > 2:
                bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mat)
    for p in o.data.polygons:
        p.use_smooth = True
    o['smooth'] = True
    return o


def curve(keys, n=5):
    """(radius, height) through the keys, rounded between them."""
    pts, out = [Vector(k) for k in keys], []
    for i in range(len(pts) - 1):
        a, b, c, d = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, len(pts) - 1)]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [(max(0.0, p.x), p.y) for p in out + [pts[-1]]]


def walled(keys, thick=0.003, n=5, lip=None):
    """An open vessel's profile: up its outside, over the lip and down its inside, or only `lip` far down where nobody can
    look into it."""
    out = curve(keys, n)
    if lip:
        r, z = out[-1]
        return [(0, out[0][1])] + out + [(r - thick, z), (max(r - thick * 1.4, 0.001), z - lip)]
    return [(0, out[0][1])] + out + [(max(r - thick, 0.001), z) for r, z in out[::-1] if z > out[0][1] + thick] + [(0, out[0][1] + thick)]


VESSELS = {
    'bowl': ((0.022, 0), (0.024, 0.008), (0.05, 0.028), (0.068, 0.058), (0.072, 0.072)),
    'flask': ((0.026, 0), (0.05, 0.03), (0.055, 0.06), (0.03, 0.095), (0.013, 0.115), (0.012, 0.16), (0.018, 0.175)),
    'jar': ((0.03, 0), (0.046, 0.03), (0.056, 0.075), (0.045, 0.115), (0.03, 0.128), (0.033, 0.14)),
    'vase': ((0.028, 0), (0.024, 0.012), (0.04, 0.05), (0.05, 0.09), (0.032, 0.125), (0.022, 0.145), (0.034, 0.17)),
    'dish': ((0.03, 0), (0.032, 0.006), (0.07, 0.02), (0.085, 0.032)),
}


def vessel(name, kind, at, mat, s=1.0):
    # They stand above everyone's eyes: nobody looks into one.
    return turned(name, walled([(r * s, z * s) for r, z in VESSELS[kind]], 0.0025, 4, 0.012), at, mat, seg=32)


def tube(name, pts, radius, mat, seg=12, flat=1.0):
    """A tube through points, `radius` a number or one per point, closed at both ends."""
    bm, V, rings, n = bmesh.new(), [Vector(p) for p in pts], [], None
    R = radius if isinstance(radius, (list, tuple)) else [radius] * len(V)
    for i, p in enumerate(V):
        t = (V[min(i + 1, len(V) - 1)] - V[max(i - 1, 0)]).normalized()
        n = t.orthogonal().normalized() if n is None else (n - t * n.dot(t)).normalized()
        b = t.cross(n)
        rings.append([bm.verts.new(P(p + (n * math.cos(2 * math.pi * k / seg) + b * math.sin(2 * math.pi * k / seg) * flat) * R[i])) for k in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = link(name, bm, mat)
    o['smooth'] = True
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ---------- the pieces shown on their own ----------
def carve(name, prims, at, s, mat, voxel=0.0022, smooth=6):
    """Overlapping solids melted into one carved piece: (kind, ...) in the piece's own measure, `s` metres to one."""
    bm = bmesh.new()
    for p in prims:
        if p[0] == 'ball':
            _, c, r, turn = (*p, 0.0)[:4]
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0, matrix=Matrix.Translation(c) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Diagonal((*r, 1)))
        elif p[0] == 'limb':
            _, a, b, ra, rb = p
            a, b = Vector(a), Vector(b)
            d = b - a
            bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=ra, radius2=rb, depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
            for q, r in ((a, ra), (b, rb)):
                bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=Matrix.Translation(q))
        elif p[0] == 'block':
            _, c, d = p
            bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(c) @ Matrix.Diagonal((*d, 1)))
    me = bpy.data.meshes.new(name + '_raw')
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name + '_raw', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH'); m.mode, m.voxel_size, m.adaptivity = 'VOXEL', voxel, 0.0
    m = o.modifiers.new('s', 'SMOOTH'); m.iterations, m.factor = smooth, 0.5
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = 0.12
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    out = bmesh.new(); out.from_mesh(ev.to_mesh()); ev.to_mesh_clear()
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    bmesh.ops.transform(out, matrix=Matrix.Translation(P(at)) @ Matrix.Scale(s, 4), verts=out.verts)
    o = link(name, out, mat)
    o['smooth'] = True
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def bulls(M, at, s=1.0, shaft=0.15):
    """The two kneeling bulls of a column at Persepolis, back to back with the saddle for the roof beam between them, on the
    top of its fluted shaft. About 0.46 m across."""
    x, y, z = at
    p = [('block', (0, 0, 0.012), (0.36, 0.1, 0.024)), ('block', (0, 0, 0.118), (0.11, 0.092, 0.05)), ('ball', (0, 0, 0.09), (0.12, 0.05, 0.062))]
    for e in (-1, 1):
        X = lambda a, b, c: (e * a, b, c)
        p += [('ball', X(0.075, 0, 0.088), (0.095, 0.052, 0.064)), ('ball', X(0.13, 0, 0.088), (0.05, 0.055, 0.07)),
              ('limb', X(0.125, 0, 0.115), X(0.158, 0, 0.19), 0.05, 0.036), ('ball', X(0.165, 0, 0.208), (0.036, 0.032, 0.034)),
              ('limb', X(0.17, 0, 0.206), X(0.217, 0, 0.166), 0.029, 0.019), ('ball', X(0.223, 0, 0.162), (0.0175, 0.021, 0.0165)),
              ('ball', X(0.176, 0, 0.226), (0.016, 0.019, 0.011))]
        for w in (-1, 1):
            Y = lambda a, b, c: (e * a, w * b, c)
            p += [('limb', Y(0.12, 0.036, 0.066), Y(0.176, 0.038, 0.046), 0.021, 0.0165), ('limb', Y(0.178, 0.038, 0.043), Y(0.128, 0.041, 0.032), 0.0145, 0.0115),
                  ('ball', Y(0.183, 0.038, 0.043), (0.0165, 0.0155, 0.0165)), ('block', Y(0.112, 0.041, 0.031), (0.024, 0.02, 0.016)),
                  ('limb', Y(0.158, 0.03, 0.216), Y(0.142, 0.062, 0.224), 0.0085, 0.0045), ('ball', Y(0.192, 0.0235, 0.197), (0.0062, 0.005, 0.0055)),
                  ('limb', Y(0.16, 0.019, 0.234), Y(0.156, 0.035, 0.256), 0.0085, 0.0072), ('limb', Y(0.156, 0.035, 0.256), Y(0.171, 0.04, 0.275), 0.0072, 0.0055),
                  ('limb', Y(0.171, 0.04, 0.275), Y(0.19, 0.035, 0.281), 0.0055, 0.003)]
    lift = z + 0.028 + shaft
    carve('lib_bulls', p, (x, y, lift), s, M['lib_stone'])
    # Rows of curls down the chest and the neck's crest, each a bead half sunk in the stone.
    bm = bmesh.new()
    def curl(q, r):
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r * s, matrix=Matrix.Translation(P((x + q[0] * s, y + q[1] * s, lift + q[2] * s))))
    for e in (-1, 1):
        for i in range(6):
            zc = 0.062 + i * 0.0125
            for k in range(-3, 4):
                b = k * 0.0118 + (0.0059 if i % 2 else 0)
                if abs(b) < 0.041:
                    q = 1 - (b / 0.057) ** 2 - ((zc - 0.088) / 0.072) ** 2
                    if q > 0.05:
                        curl((e * (0.13 + 0.0505 * math.sqrt(q)), b, zc), 0.0058)
        for i in range(7):
            t = i / 6
            for b in (-0.0062, 0.0062):
                curl((e * (0.083 + 0.052 * t), b, 0.15 + 0.082 * t), 0.0062)
    o = link('lib_bulls_curls', bm, M['lib_stone']); o['smooth'] = True
    # The shaft: 24 flutes, on a bell of leaves and a square foot.
    r0, n = 0.052 * s, 24
    ring = [(r0 * (1 - 0.055 * abs(math.sin(math.pi * k / 4))) * math.cos(2 * math.pi * k / (n * 4)), r0 * (1 - 0.055 * abs(math.sin(math.pi * k / 4))) * math.sin(2 * math.pi * k / (n * 4))) for k in range(n * 4)]
    col = Pile('lib_bulls_shaft')
    col.extrude(M['lib_stone'], [(x + a, y + b) for a, b in ring], 'z', z + 0.0525, lift - 0.0122)
    col.slab(M['lib_stone'], (x - 0.075 * s, x + 0.075 * s), (y - 0.075 * s, y + 0.075 * s), (z, z + 0.018), 0.002)
    col.put()
    turned('lib_bulls_foot', curve(((0.07 * s, 0.0), (0.072 * s, 0.01), (0.064 * s, 0.02), (0.055 * s, 0.034)), 6) + [(0.045 * s, 0.034)], (x, y, z + 0.018), M['lib_stone'])
    turned('lib_bulls_ring', [(0.05 * s, 0), (0.06 * s, 0.003), (0.06 * s, 0.0118), (0.05 * s, 0.0118)], (x, y, lift - 0.012), M['lib_stone'])


def cylinder(M, at, s, card):
    """The Cyrus Cylinder: a clay barrel written round and round in wedges, broken at one end, on two brass saddles."""
    x, y, z = at
    L, R, rnd = 0.1125 * s, 0.05 * s, random.Random(539)
    rad = lambda t: R * (0.86 + 0.14 * math.sqrt(max(0, 1 - (t * 0.93) ** 2)))
    zc = z + 0.052 + rad(0.5) + 0.004
    gone = lambda t, a: max(0.0, math.sin(a - 0.5)) * max(0.0, (t - 0.38) / 0.62) if t > 0.38 else 0.0
    def on(t, a, over=0.0):
        r = rad(t) + over - gone(t, a) * R * 0.34 * (1 + 0.3 * math.sin(9 * a + 23 * t))
        return (x + t * L, y + r * math.cos(a), zc + r * math.sin(a))
    bm, n, m = bmesh.new(), 96, 56
    grid = [[bm.verts.new(P(on(-1 + 2 * i / m, 2 * math.pi * k / n))) for k in range(n)] for i in range(m + 1)]
    for a, b in zip(grid, grid[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(grid[0][::-1]); bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    link('lib_cylinder', bm, M['lib_clay'])
    marks, rows = Pile('lib_cylinder_text'), 34
    for i in range(rows):
        a, t = 2 * math.pi * i / rows, -0.95
        if math.sin(a) < -0.75:
            continue
        while t < 0.94:
            w, k = rnd.uniform(0.016, 0.03), rnd.random()
            if gone(t + w, a) < 0.05 and rnd.random() < 0.94:
                da = 2 * math.pi / rows
                head = [(t, a + da * 0.3), (t + w * 0.42, a + da * 0.02), (t, a - da * 0.26)] if k < 0.7 else [(t, a + da * 0.36), (t + w * 0.5, a + da * 0.36), (t + w * 0.25, a - da * 0.05)]
                tail = [(t + w * 0.3, a + da * 0.06), (t + w * 0.95, a + da * 0.02), (t + w * 0.3, a - da * 0.05)] if k < 0.7 else [(t + w * 0.2, a + da * 0.1), (t + w * 0.3, a + da * 0.1), (t + w * 0.25, a - da * 0.4)]
                for tri in (head, tail):
                    q = [Vector(on(u, v, 0.0004)) for u, v in tri]
                    out = (q[1] - q[0]).cross(q[2] - q[0]).dot(q[0] - Vector((q[0].x, y, zc))) > 0
                    marks.solid(M['lib_wedge'], q, [(0, 1, 2) if out else (0, 2, 1)])
            t += w
    marks.put()
    base = Pile('lib_cylinder_stand')
    base.slab(M['lib_black'], (x - L * 0.98, x + L * 0.98), (y - 0.055, y + 0.055), (z, z + 0.022), 0.002)
    base.put()
    for i, e in enumerate((-0.5, 0.5)):
        r = rad(0.5) + 0.0012
        for k in (-1, 1):
            tube(f'lib_cylinder_arm{i}{k}', [(x + e * L, y + k * 0.028, z + 0.0222), (x + e * L, y + k * 0.028, zc - math.sqrt(r * r - 0.028 ** 2) - 0.004)], 0.003, M['lib_brass'], 8)
        tube(f'lib_cylinder_saddle{i}', [(x + e * L, y + (r + 0.003) * math.sin(b), zc - (r + 0.003) * math.cos(b)) for b in (math.radians(-62 + 124 * j / 14) for j in range(15))], 0.003, M['lib_brass'], 8)
    name_card(M, 'lib_cylinder', card)
    point('cylinder_card', card)


def name_card(M, name, at):
    """A small card on the shelf, its text drawn by the page."""
    x, y, z = at
    turn = Matrix.Translation((x, y, z + 0.0006)) @ Matrix.Rotation(math.radians(28), 4, 'X')
    c = Pile(f'{name}_card')
    c.slab(M['lib_card'], (-0.045, 0.045), (-0.001, 0.001), (0.0012, 0.06), turn=turn)
    c.slab(M['lib_black'], (-0.047, 0.047), (-0.024, -0.006), (0.0, 0.005), turn=Matrix.Translation((x, y, z)))
    c.put()


def picture(name, file, area, turn, bend):
    """One of the house's own pictures on a bent sheet: `area` its edges (u to the right, v up), `bend` where a (u, v) lies."""
    def paint(nt, b):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(ASSETS, 'shah', 'tales', file + '.webp'))
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.8
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    n, (u0, u1, v0, v1) = 24, area
    vs = [[bm.verts.new(P(turn @ Vector(bend(u0 + (u1 - u0) * i / n, v)))) for v in (v0, v1)] for i in range(n + 1)]
    for i in range(n):
        f = bm.faces.new((vs[i][0], vs[i + 1][0], vs[i + 1][1], vs[i][1]))
        for l, q in zip(f.loops, ((i / n, 0), ((i + 1) / n, 0), ((i + 1) / n, 1), (i / n, 1))):
            l[uv].uv = q
    # The page shows the picture itself, sharper than a light map could hold it.
    return link(name, bm, node_mat('lib_' + file, paint), 'emit')


def shahnameh(M, at, wood, s=1.0, page='rakhsh-cover-m', tilt=50):
    """An open Shahnameh on a small sloping desk: a painted page on the right, written lines on the left, the pages swelling
    from the fold and running out to the covers, a brass ledge to hold it."""
    x, y, z = at
    t, half, high = math.radians(tilt), 0.17 * s, 0.125 * s
    c, k = math.cos(t), math.sin(t)
    # As the reader sees it: u to the right, v up the slope, w out of the page.
    foot = 0.026 * s
    turn = Matrix(((-1, 0, 0, x), (0, -c, k, y + 0.012 * s), (0, k, c, z + foot + (high + 0.012 * s) * k), (0, 0, 0, 1)))
    desk = Pile('lib_folio_desk')
    long, deep = high + 0.012 * s, 0.012 * s
    front, back = turn @ Vector((0, -long, -0.0002)), turn @ Vector((0, long, -0.0002))
    low = front - Vector((0, k, c)) * deep
    desk.extrude(wood, [(front.y, front.z), (low.y, z), (back.y, z), (back.y, back.z)], 'x', x - 0.13 * s, x + 0.13 * s)
    desk.slab(M['lib_brass'], (-0.12 * s, 0.12 * s), (-long + 0.001, -long + 0.0045 * s), (0.0, 0.016 * s), 0.0008, turn)
    desk.put()
    h = lambda u: s * (0.006 + 0.014 * math.sin(math.pi * math.sqrt(min(1.0, abs(u) / half))) + 0.003 * (1 - abs(u) / half))
    leaves = Pile('lib_folio')
    leaves.slab(M['lib_leather'], (-half - 0.006 * s, half + 0.006 * s), (-high - 0.0045 * s, high + 0.0045 * s), (0.0004, 0.0028 * s), 0.0005, turn)
    for e in (-1, 1):
        n = 20
        top = [(e * (0.0004 + (half - 0.0004) * (i / n) ** 1.6)) for i in range(n + 1)]
        leaves.extrude(M['lib_page'], [(h(u), u) for u in top] + [(0.0031 * s, top[-1]), (0.0031 * s, top[0])], 'y', -high, high, turn)
    leaves.put()
    bend = lambda u, v: (u, v, h(u) + 0.0012)
    picture('folio_painting', page, (0.026 * s, 0.156 * s, -0.103 * s, 0.103 * s), turn, bend)
    lines = Pile('lib_folio_lines')
    def flat(mat, u0, u1, v0, v1, over):
        n = 24
        us = [u0 + (u1 - u0) * i / n for i in range(n + 1)]
        lines.solid(mat, [(u, v, h(u) + over) for v in (v0, v1) for u in us], [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], turn)
    for a, b in ((-0.151, -0.0945), (-0.0875, -0.031)):
        for i in range(16):
            v = 0.092 - i * 0.012
            flat(M['lib_wedge'], a * s, b * s, (v - 0.0028) * s, v * s, 0.0016)
    for u in (-0.156, -0.091, -0.026):
        flat(M['lib_gilt'], (u - 0.0009) * s, (u + 0.0009) * s, -0.1 * s, 0.098 * s, 0.0017)
    for v in (-0.1024, 0.098):
        flat(M['lib_gilt'], -0.1569 * s, -0.0251 * s, v * s, (v + 0.0024) * s, 0.0021)
    lines.put()


def bowl(M, at, s=1.0):
    """A turned brass bowl on a foot, two engraved lines round it and a frieze of small petals between them."""
    x, y, z = at
    keys = ((0.042, 0), (0.044, 0.006), (0.034, 0.014), (0.036, 0.02), (0.078, 0.045), (0.098, 0.085), (0.094, 0.115), (0.099, 0.122))
    out = curve([(r * s, h * s) for r, h in keys])
    turned('lib_bowl', walled([(r * s, h * s) for r, h in keys], 0.003), at, M['lib_brass'], 48)
    at_h = lambda h: next(a[0] + (b[0] - a[0]) * (h - a[1]) / (b[1] - a[1]) for a, b in zip(out, out[1:]) if a[1] <= h <= b[1] and b[1] > a[1])
    e, n = Pile('lib_bowl_lines'), 48
    for h in (0.062, 0.094):
        a, b = h * s, (h + 0.0018) * s
        ring = lambda q: [(x + (at_h(q) + 0.0009) * math.cos(2 * math.pi * k / n), y + (at_h(q) + 0.0009) * math.sin(2 * math.pi * k / n), z + q) for k in range(n)]
        e.solid(M['lib_groove'], ring(a) + ring(b), [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)])
    for k in range(28):
        c = 2 * math.pi * k / 28
        petal = [(math.sin(t) * 0.075, 0.078 - math.cos(t) * 0.011) for t in (2 * math.pi * j / 10 for j in range(10))]
        e.solid(M['lib_groove'], [(x + (at_h(h * s) + 0.0009) * math.cos(c + u), y + (at_h(h * s) + 0.0009) * math.sin(c + u), z + h * s) for u, h in petal], [tuple(range(10))])
    e.put()


def ewer(M, at, s=1.0, glaze='lib_glaze'):
    """A glazed ewer: a ribbed pear body on a foot, a long neck with a collar, a beak and a strap handle."""
    x, y, z = at
    keys = ((0.042, 0), (0.045, 0.008), (0.032, 0.02), (0.06, 0.055), (0.078, 0.1), (0.066, 0.145), (0.034, 0.18), (0.021, 0.21), (0.0195, 0.25), (0.024, 0.275), (0.029, 0.285))
    prof, seg = walled([(r * s, h * s) for r, h in keys], 0.0028, lip=0.03 * s), 48
    o = turned('lib_ewer', prof, at, M[glaze], seg)
    c = P(at)
    for v in o.data.vertices:
        d = v.co - c
        r, h, a = math.hypot(d.x, d.y), d.z / s, math.atan2(d.y, d.x)
        k = max(0.0, 1 - abs(h - 0.1) / 0.07)
        f = 1 + 0.035 * k * abs(math.cos(a * 8)) if r > 0.03 * s else 1
        # The lip is drawn out into a beak on the east side.
        q = max(0.0, (h - 0.262) / 0.023) * max(0.0, math.cos(a)) ** 6
        v.co = c + Vector((d.x * f * (1 + 0.95 * q), d.y * f * (1 - 0.1 * q), d.z + 0.012 * s * q))
    H = [(-0.027, 0.262), (-0.052, 0.268), (-0.078, 0.245), (-0.086, 0.205), (-0.08, 0.165), (-0.0715, 0.136)]
    pts = [Vector((a, 0, b)) for a, b in curve([(-a, b) for a, b in H], 5)]
    tube('lib_ewer_handle', [(x - p.x * s, y, z + p.z * s) for p in pts], 0.0062 * s, M[glaze], 12, 0.65)
    turned('lib_ewer_collar', [(0.0203 * s, 0), (0.0262 * s, 0.0025 * s), (0.0262 * s, 0.0055 * s), (0.0203 * s, 0.008 * s)], (x, y, z + 0.212 * s), M[glaze], 40)


def astrolabe(M, at, s=1.0):
    """A brass astrolabe hung in a stand: the plate with its marked rim, the pierced star map over it, the pointer across."""
    x, y, z = at
    R, zc = 0.1 * s, z + 0.175 * s
    turn = Matrix.Translation((x, y, zc)) @ Matrix.Rotation(-math.pi / 2, 4, 'X')
    ring = lambda r, n, cx=0.0, cy=0.0: [(cx + r * math.cos(2 * math.pi * k / n), cy + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    body, dark = Pile('lib_astrolabe'), M['lib_groove']
    def annulus(mat, r0, r1, a, b, cx=0.0, cy=0.0, n=72):
        o, i = ring(r1, n, cx, cy), ring(r0, n, cx, cy)
        verts = [(*p, a) for p in o] + [(*p, b) for p in o] + [(*p, a) for p in i] + [(*p, b) for p in i]
        faces = []
        for k in range(n):
            j = (k + 1) % n
            faces += [(k, j, n + j, n + k), (n + k, n + j, 3 * n + j, 3 * n + k), (2 * n + j, 2 * n + k, 3 * n + k, 3 * n + j), (j, k, 2 * n + k, 2 * n + j)]
        body.solid(mat, verts, faces, turn)
    body.extrude(M['lib_brass'], ring(R * 0.9, 72), 'z', -0.002 * s, 0.002 * s, turn)
    annulus(M['lib_brass'], R * 0.86, R, -0.004 * s, 0.0045 * s)
    for k in range(72):
        a, long = 2 * math.pi * k / 72, 0.96 if k % 6 == 0 else 0.925
        u, v = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a))) * 0.0007 * s
        body.solid(dark, [(*(u * R * 0.885 + v), 0.0047 * s), (*(u * R * 0.885 - v), 0.0047 * s), (*(u * R * long - v), 0.0047 * s), (*(u * R * long + v), 0.0047 * s)], [(0, 3, 2, 1)], turn)
    for r, cy in ((0.3, 0.0), (0.5, 0.12), (0.66, 0.0)):
        annulus(dark, R * (r - 0.008), R * r, 0.0021 * s, 0.0025 * s, 0, R * cy * 0.5)
    # The star map: a circle off the middle, ribs, and pointers shaped like small flames, each to its star.
    annulus(M['lib_gilt'], R * 0.44, R * 0.5, 0.0031 * s, 0.0052 * s, 0, R * 0.28)
    annulus(M['lib_gilt'], R * 0.79, R * 0.84, 0.0029 * s, 0.005 * s)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        u, v = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
        p = [u * R * 0.08 + v * R * 0.02, u * R * 0.08 - v * R * 0.02, u * R * 0.8 - v * R * 0.02, u * R * 0.8 + v * R * 0.02]
        body.extrude(M['lib_gilt'], [tuple(q) for q in p], 'z', 0.0027 * s, 0.0047 * s, turn)
    rnd = random.Random(964)
    for k in range(16):
        a, r = 2 * math.pi * k / 16 + 0.12, R * (0.8 if k % 2 else 0.5)
        c, d = Vector((math.cos(a), math.sin(a))) * r * (1 if k % 2 else 0.9), Vector((math.cos(a + 2.5 + rnd.uniform(-0.3, 0.3)), math.sin(a + 2.5))).normalized()
        w = Vector((-d.y, d.x))
        long = R * rnd.uniform(0.17, 0.25)
        body.extrude(M['lib_gilt'], [tuple(c + w * R * 0.028), tuple(c + d * long * 0.35 + w * R * 0.045), tuple(c + d * long), tuple(c + d * long * 0.35 - w * R * 0.03), tuple(c - w * R * 0.028)][::-1], 'z', (0.0033 + k % 3 * 0.0003) * s, (0.0054 + k % 3 * 0.0003) * s, turn)
    a = math.radians(62)
    u, v = Vector((math.cos(a), math.sin(a))), Vector((-math.sin(a), math.cos(a)))
    pts = [u * -0.97 * R, u * -0.8 * R + v * 0.045 * R, u * -0.1 * R + v * 0.05 * R, u * 0.1 * R + v * 0.05 * R, u * 0.8 * R + v * 0.045 * R, u * 0.97 * R, u * 0.8 * R - v * 0.03 * R, u * -0.8 * R - v * 0.03 * R]
    body.extrude(M['lib_brass'], [tuple(q) for q in pts][::-1], 'z', 0.0058 * s, 0.0078 * s, turn)
    body.extrude(M['lib_brass'], ring(R * 0.075, 20), 'z', 0.0078 * s, 0.0125 * s, turn)
    # The throne at its top, the ring it hangs from, and the stand.
    crown = [(-0.42, 0.93), (-0.2, 1.0), (0.2, 1.0), (0.42, 0.93), (0.3, 1.1), (0.16, 1.12), (0.1, 1.26), (0, 1.32), (-0.1, 1.26), (-0.16, 1.12), (-0.3, 1.1)]
    body.extrude(M['lib_brass'], [(a * R, -b * R) for a, b in crown][::-1], 'z', -0.0031 * s, 0.0034 * s, turn)
    body.slab(M['lib_black'], (x - 0.075 * s, x + 0.075 * s), (y - 0.05 * s, y + 0.05 * s), (z, z + 0.02 * s), 0.002)
    body.put()
    hook = zc + 1.42 * R
    tube('lib_astrolabe_ring', [(x, y + 0.016 * s * math.sin(t), hook - 0.003 * s + 0.017 * s * math.cos(t)) for t in (2 * math.pi * k / 20 for k in range(21))], 0.002 * s, M['lib_brass'], 8)
    tube('lib_astrolabe_stand', [(x, y - 0.034 * s, z + 0.0202 * s), (x, y - 0.034 * s, hook - 0.02 * s), (x, y - 0.03 * s, hook + 0.012 * s), (x, y - 0.016 * s, hook + 0.024 * s), (x, y + 0.002 * s, hook + 0.0165 * s)], 0.0034 * s, M['lib_black'], 10)
