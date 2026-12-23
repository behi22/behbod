"""The holiday tables' cloths: a korsi's quilt round the coffee table (Yalda), and a termeh laid over it that really fell
there (a short cloth simulation), its middle ironed flat so the things on it stand true. Both read their colours from one
picture (blender/feast_pictures.mjs): the termeh is a quarter of its design, mirrored; the quilt's hem is a strip of it."""
import math
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
from .kit import material, part, tube, ball, kept, lathe, place, PICTURES, TAU

TABLE = (0.30, 0.55, 0.07)            # the coffee table's half width and length, its corners' radius (lounge_props.py)
TERMEH = (0.49, 0.74)                 # half the cloth, east and north
QUARTER, STRIP = 1560 / 1792, (1572 / 1792, 1.0)       # of the picture's height (feast_pictures.mjs)


def design(name):
    """The cloth's picture: u and v count outward from its middle, whose place in the picture is the top left corner."""
    def colour(g):
        n = g.nt.nodes.new('ShaderNodeSeparateXYZ')
        g._in(n, 0, g.uvs())
        u = g.math('PINGPONG', n.outputs[0], 1.0)
        return g.picture(f'{PICTURES}/{name}.png', g.vec(u, g.math('SUBTRACT', 1.0, g.math('ABSOLUTE', n.outputs[1]))))
    return material(name, colour)


def spread_flat(o, at):
    """The cloth laid flat, in metres, for its light: at(face, vertex) gives each corner's place."""
    me = o.data
    lay = me.uv_layers.new(name='light').data
    for p in me.polygons:
        for li in p.loop_indices:
            lay[li].uv = at(p, me.loops[li].vertex_index)
    return o


def outline(hx, hy, r, n):
    """A rounded rectangle walked at an even step: n points, each with its outward direction."""
    straight, arc = [2 * (hy - r), 2 * (hx - r)] * 2, r * math.pi / 2
    total, out = sum(straight) + 4 * arc, []
    corners = [(hx - r, hy - r), (-(hx - r), hy - r), (-(hx - r), -(hy - r)), (hx - r, -(hy - r))]
    for i in range(n):
        s = total * i / n
        for k in range(4):
            if s < straight[k]:
                t = s - straight[k] / 2
                out.append([(hx, t, 1, 0), (-t, hy, 0, 1), (-hx, -t, -1, 0), (t, -hy, 0, -1)][k])
                break
            s -= straight[k]
            if s < arc:
                a = math.pi / 2 * k + s / r
                out.append((corners[k][0] + r * math.cos(a), corners[k][1] + r * math.sin(a), math.cos(a), math.sin(a)))
                break
            s -= arc
    return out, total


def quilt(mat, thick=0.007, drop=0.25, n=216):
    """The korsi's quilt: over the top's edge and down, padded, its hem swinging in soft folds."""
    hx, hy, r = TABLE
    ring, total = outline(hx, hy, r, n)
    rows = [(-0.03, thick, 0.0), (-0.008, thick, 0.0), (0.003, thick - 0.002, 0.005), (0.0085, thick - 0.009, 0.014)]
    rows += [(0.011 + 0.012 * d, thick - 0.012 - (drop - 0.012) * d, 0.02 + (drop - 0.012) * d) for d in (0.15, 0.32, 0.5, 0.66, 0.76, 0.86, 0.95, 1.0)]
    # The strip runs one way, then mirrored: an even number of lengths of it closes the walk without a seam.
    lengths = 2 * round(total / 0.98)
    verts, uv = [], []
    for off, z, s in rows:
        k = min(1.0, max(0.0, s / drop))
        for i, (x, y, nx, ny) in enumerate(ring):
            u = total * i / n
            fold = math.sin(TAU * round(total / 0.21) * i / n) + 0.35 * math.sin(TAU * round(total / 0.13) * i / n + 1.3)
            # Padding: the quilting's rows and columns of puffs, 5.5 cm apart.
            puff = 0.0022 * abs(math.sin(math.pi * u / 0.0547)) * abs(math.sin(math.pi * s / 0.055)) if s > 0.02 else 0.0
            o = off + (0.006 * fold + 0.004) * k * k + puff
            verts.append((x + nx * o, y + ny * o, z))
            # The last 10 cm read the hem's strip; what lies above is under the termeh, plain ground.
            h = (s - rows[-1][2] + 0.10) / 0.10
            uv.append((lengths * i / n, STRIP[0] + (STRIP[1] - STRIP[0]) * (0.02 + 0.97 * h if h > 0 else 0.02)))
    m, faces = len(rows), []
    # The walk's last step needs its own column, or its picture would run backwards over it.
    out_v, out_uv = [], []
    for j in range(m):
        for i in range(n + 1):
            out_v.append(verts[j * n + i % n])
            u, v = uv[j * n + i % n]
            out_uv.append((lengths if i == n else u, v))
    w = n + 1
    for j in range(m - 1):
        for i in range(n):
            faces.append((j * w + i, (j + 1) * w + i, (j + 1) * w + i + 1, j * w + i + 1))
    base = len(out_v)
    # Its back, seen under the table from low down.
    for j in range(4, m):
        for i in range(w):
            x, y, z = out_v[j * w + i]
            q = ring[i % n]
            out_v.append((x - q[2] * 0.006, y - q[3] * 0.006, z))
            out_uv.append((out_uv[j * w + i][0], STRIP[0] + 0.004))
    for j in range(m - 5):
        for i in range(n):
            a = base + j * w + i
            faces.append((a, a + 1, a + w + 1, a + w))
    # The hem's edge, in the gold of its rim.
    edge = len(out_v)
    for row in ((m - 1) * w, base + (m - 5) * w):
        out_v += out_v[row:row + w]
        out_uv += [(u, STRIP[1] - 0.001) for u, _ in out_uv[row:row + w]]
    faces += [(edge + i, edge + w + i, edge + w + i + 1, edge + i + 1) for i in range(n)]
    o = part('quilt', out_v, faces, mat, layer='cloth', uv=out_uv, crease=180, closed=False)
    # Its light lies in eight strips, a quarter of the way round each, outside and in.
    down = [-0.03, -0.008, *[s for _, _, s in rows[2:]]]
    quarter = n // 4

    def at(p, v):
        side = min(min(i - (base if i >= base else 0) for i in p.vertices) % w // quarter, 3)
        if v >= edge:
            i, s = (v - edge) % w, down[-1] + 0.44 - 0.006 * ((v - edge) // w)
        elif v >= base:
            i, s = (v - base) % w, down[(v - base) // w + 4] + 0.42
        else:
            i, s = v % w, down[v // w]
        return i / n * total - side * total / 4 + side * 0.9, s
    return spread_flat(o, at)


def applied(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    o.data = me
    return me


def termeh(mat, rest, quilted=True, step=0.02, frames=100, half=TERMEH, share=QUARTER):
    """The termeh, dropped flat over the table and let fall: `rest` is how high the top it lies on stands, `half` its half
    width and length, `share` how much of its picture's height is cloth."""
    scn = bpy.context.scene
    hx, hy, r = TABLE
    X, Y = half
    nx, ny = round(2 * X / step), round(2 * Y / step)
    v = [(X * (2 * i / nx - 1), Y * (2 * j / ny - 1), rest + 0.004) for j in range(ny + 1) for i in range(nx + 1)]
    uv = [(x / X, y / Y * share) for x, y, z in v]
    f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
    # Simulated coarse, then smoothed finer. What it falls on: the table's top, with the quilt round its edge if there is one.
    ring, _ = outline(hx, hy, r, 120)
    prof = [(-0.05, rest), (-0.006, rest), (0.006, rest - 0.003), (0.013, rest - 0.012), (0.021, rest - 0.08), (0.034, rest - 0.17), (0.044, rest - 0.27), (0.044, rest - 0.4)]
    if not quilted:
        prof = [(-0.05, rest), (-0.004, rest), (0.001, rest - 0.002), (0.0025, rest - 0.008), (0.0025, rest - 0.4)]
    bv = [(x + a * o, y + b * o, z) for o, z in prof for x, y, a, b in ring]
    n = len(ring)
    bf = [(k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n, k * n + (i + 1) % n) for k in range(len(prof) - 1) for i in range(n)] + [tuple(range(n))]
    me = bpy.data.meshes.new('block')
    me.from_pydata(bv, [], bf)
    block = bpy.data.objects.new('block', me)
    scn.collection.objects.link(block)
    block.modifiers.new('solid', 'COLLISION')
    block.collision.thickness_outer, block.collision.cloth_friction = 0.0015, 40
    o = part('termeh', v, f, mat, layer='cloth', uv=uv, crease=180, closed=False)
    c = o.modifiers.new('fall', 'CLOTH')
    s = c.settings
    s.quality, s.mass, s.air_damping = 7, 0.35, 2.0
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness, s.bending_stiffness = 12, 1.6
    s.tension_damping = s.compression_damping = 12
    s.bending_damping = 2
    c.collision_settings.collision_quality, c.collision_settings.distance_min = 3, 0.0015
    c.collision_settings.use_self_collision, c.collision_settings.self_distance_min = True, 0.002
    c.point_cache.frame_end = frames

    def fall():
        for k in range(1, frames + 1):
            scn.frame_set(k)
        fallen = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        co = np.empty(len(fallen.vertices) * 3, np.float32)
        fallen.vertices.foreach_get('co', co)
        scn.frame_set(1)
        return co
    co = kept('fall', (step, frames, rest, prof, half), fall)
    o.modifiers.remove(c)
    o.data.vertices.foreach_set('co', co)
    m = o.modifiers.new('fine', 'SUBSURF')
    m.levels, m.boundary_smooth = 1, 'PRESERVE_CORNERS'
    applied(o)
    co = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    # Ironed where things stand; the last 2 cm to the edge keep what the fall gave them.
    qx, qy = np.maximum(np.abs(co[:, 0]) - (hx - r), 0), np.maximum(np.abs(co[:, 1]) - (hy - r), 0)
    inset = np.where((qx > 0) & (qy > 0), r - np.hypot(qx, qy), np.minimum(hx - np.abs(co[:, 0]), hy - np.abs(co[:, 1])))
    k = np.clip((inset - 0.004) / 0.016, 0, 1)
    k = k * k * (3 - 2 * k)
    top = rest + 0.002
    co[:, 2] = np.where(inset > 0, co[:, 2] * (1 - k) + top * k, co[:, 2])
    o.data.vertices.foreach_set('co', co.ravel())
    o.data.update()
    bpy.data.objects.remove(block)
    if sum(p.normal.z for p in o.data.polygons) < 0:
        o.data.flip_normals()
    lay = [tuple(q.uv) for q in o.data.uv_layers['design'].data]
    flat = {o.data.loops[i].vertex_index: (u * X, v / share * Y - 2.0) for i, (u, v) in enumerate(lay)}
    spread_flat(o, lambda p, v: flat[v])
    o['half'], o['share'], o['sheet'] = half, share, 1
    # A hair above the weave, so nothing's foot lies in the cloth's own plane.
    return o, top + 0.0003


def backing(o, below, thick=0.0012):
    """A cloth's other side, where it hangs: the page draws one side of a face only."""
    me = o.data
    keep = [p for p in me.polygons if min(me.vertices[i].co.z for i in p.vertices) < below]
    used = sorted({i for p in keep for i in p.vertices})
    at = {i: k for k, i in enumerate(used)}
    lay = me.uv_layers['design'].data
    uv = {}
    for p in keep:
        for li in p.loop_indices:
            uv[me.loops[li].vertex_index] = tuple(lay[li].uv)
    v = [me.vertices[i].co - me.vertices[i].normal * thick for i in used]
    f = [tuple(at[i] for i in reversed(p.vertices)) for p in keep]
    b = part(o.name.split('.')[0], v, f, o.data.materials[0], layer='cloth', uv=[uv[i] for i in used], crease=180, closed=False)
    X, Y = o['half']
    return spread_flat(b, lambda p, i: (uv[used[i]][0] * X + 1.2, uv[used[i]][1] / o['share'] * Y - 2.0))


def thin(o, ratio):
    """Fewer faces where a cloth lies flat. Its folds keep their shape, and every corner left reads the very spot of the
    picture that lay there before: thinning alone lets a straight border wander."""
    me = o.data
    me.calc_loop_triangles()
    tris = [tuple(t.loops) for t in me.loop_triangles]
    at = [me.vertices[l.vertex_index].co.copy() for l in me.loops]
    lays = {l.name: [q.uv.to_3d() for q in l.data] for l in me.uv_layers}
    whole = BVHTree.FromPolygons(at, tris)
    m = o.modifiers.new('thin', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = ratio, True
    me = applied(o)
    me.shade_smooth()
    spots = []
    for v in me.vertices:
        p, _, i, _ = whole.find_nearest(v.co)
        spots.append((p, tris[i]))
    for name, uv in lays.items():
        new = [barycentric_transform(p, *(at[i] for i in t), *(uv[i] for i in t)).to_2d() for p, t in spots]
        lay = me.uv_layers[name].data
        for i, l in enumerate(me.loops):
            lay[i].uv = new[l.vertex_index]


def hem(o, r, colour):
    """A gold cord sewn along the cloth's edge."""
    me = o.data
    edge = {}
    count = {}
    for p in me.polygons:
        for e in p.edge_keys:
            count[e] = count.get(e, 0) + 1
    for (a, b), c in count.items():
        if c == 1:
            edge.setdefault(a, []).append(b)
            edge.setdefault(b, []).append(a)
    start = next(iter(edge))
    walk, prev = [start], None
    while True:
        nxt = next((q for q in edge[walk[-1]] if q != prev), None)
        if nxt is None or nxt == start:
            break
        prev = walk[-1]
        walk.append(nxt)
    pts = [me.vertices[i].co.copy() for i in walk]
    # Even steps of about 1.2 cm.
    even, acc = [pts[0]], 0.0
    for a, b in zip(pts, pts[1:]):
        acc += (b - a).length
        if acc >= 0.012:
            even.append(b)
            acc = 0.0
    even.append(even[0])
    v, f = tube(even, r, seg=5, caps=False)
    return part('hem', v, f, colour, layer='small', gloss=0.5, metal=0.8, crease=180), pts


def tassel(at, rnd, length=0.046, colour=(0.62, 0.38, 0.09)):
    """A gold tassel hanging from a corner: a knot, a collar and a skirt of threads."""
    v, f = ball(0.0058, 0.0058, 0.0062, 10, 7)
    out = place([part('tassels', v, f, colour, layer='small', gloss=0.4, metal=0.6, crease=180)], (0, 0, -0.005))
    v, f = lathe([(0.0044, -0.0095), (0.0056, -0.0105), (0.0056, -0.0128), (0.0042, -0.0138)], 12)
    out.append(part('tassels', v, f, (0.35, 0.02, 0.03), layer='small', gloss=0.3, crease=60, closed=False))
    threads = 18
    v, f = lathe([(0, -0.012), (0.0042, -0.0125), (0.0072, -0.020), (0.0078, -length * 0.72), (0.0088, -length), (0, -length + 0.004)], threads * 2,
                 lambda a, r, z: (r * (1 + 0.13 * math.cos(threads * a)), z + (0.0012 * math.sin(5 * a) if z <= -length + 1e-6 else 0)))
    out.append(part('tassels', v, f, lambda p: tuple(c * (0.72 + 0.4 * (math.cos(threads * math.atan2(p[1], p[0])) * 0.5 + 0.5)) for c in colour), layer='small', gloss=0.35, metal=0.4, crease=180))
    return place(out, at, (rnd.uniform(-0.06, 0.06), rnd.uniform(-0.06, 0.06), rnd.uniform(0, TAU)))


def finish(sheet, rnd, gold=(0.60, 0.36, 0.09)):
    """The termeh made light, given its other side, a gold cord round its edge and a tassel at each corner."""
    thin(sheet, 0.25)
    backing(sheet, 0.0)
    _, pts = hem(sheet, 0.0017, gold)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = max(pts, key=lambda q: q.x * sx + q.y * sy - q.z)
            tassel(p + p.__class__((0.002 * sx, 0.002 * sy, 0)), rnd)
