"""Shapes, colours and settling for the holiday tables. Everything is built round its own middle, in metres, then placed
on the table: x toward the sofa, y north, z up from the bare table top.

Each part belongs to a layer: 'cloth' (its own design picture), 'items' (coloured by nodes, baked into one picture),
'small' (coloured by vertex: nuts, seeds, brass), 'glass' (see-through, its tint by vertex), 'drink' (tea: what is behind
shows in its colour) and 'fish' (coloured as 'small' is, kept apart because it moves). `gloss` and `metal` say how the page
lets it shine."""
import hashlib, math, os
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

THINGS = {}        # thing name -> its parts
TAU = 2 * math.pi
DULL = False       # while a set is built only for the shade it throws: one plain colour, no picture needed
PICTURES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'build', 'feasts').replace(os.sep, '/')


# ---------------------------------------------------------------- colours
def lin(h):
    # '#rrggbb' as linear light.
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


class Nodes:
    """A short way to write a colour out of nodes. Positions are the part's own, kept from before it was placed."""
    def __init__(self, nt):
        self.nt = nt
        a = nt.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'own'
        self.own = a.outputs['Vector']
        s = nt.nodes.new('ShaderNodeSeparateXYZ')
        nt.links.new(self.own, s.inputs[0])
        self.x, self.y, self.z = s.outputs

    def _in(self, node, i, v):
        if isinstance(v, bpy.types.NodeSocket):
            self.nt.links.new(v, node.inputs[i])
        elif v is not None:
            node.inputs[i].default_value = (*v, 1) if isinstance(v, tuple) and len(v) == 3 and node.inputs[i].type == 'RGBA' else v

    def math(self, op, a, b=None, c=None):
        n = self.nt.nodes.new('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b, c)):
            self._in(n, i, v)
        return n.outputs[0]

    def noise(self, scale, detail=3.0, rough=0.5, at=None, distort=0.0):
        n = self.nt.nodes.new('ShaderNodeTexNoise')
        self._in(n, 'Vector', at or self.own)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value = scale, detail
        n.inputs['Roughness'].default_value, n.inputs['Distortion'].default_value = rough, distort
        return n.outputs[0]

    def cells(self, scale, at=None):
        n = self.nt.nodes.new('ShaderNodeTexVoronoi')
        self._in(n, 'Vector', at or self.own)
        n.inputs['Scale'].default_value = scale
        return n.outputs['Distance']

    def step(self, v, a, b):
        # 0 below a, 1 above b, smooth between (b may be under a).
        n = self.nt.nodes.new('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        self._in(n, 0, v)
        if a > b:
            n.inputs[1].default_value, n.inputs[2].default_value, n.inputs[3].default_value, n.inputs[4].default_value = b, a, 1.0, 0.0
        else:
            n.inputs[1].default_value, n.inputs[2].default_value = a, b
        return n.outputs[0]

    def mix(self, k, a, b, blend='MIX'):
        n = self.nt.nodes.new('ShaderNodeMix')
        n.data_type, n.blend_type = 'RGBA', blend
        self._in(n, 0, k)
        for i, v in ((6, a), (7, b)):
            if isinstance(v, bpy.types.NodeSocket):
                self.nt.links.new(v, n.inputs[i])
            else:
                n.inputs[i].default_value = (*v, 1)
        return n.outputs[2]

    def vec(self, x, y, z=0.0):
        n = self.nt.nodes.new('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            self._in(n, i, v)
        return n.outputs[0]

    def angle(self):
        return self.math('ARCTAN2', self.y, self.x)

    def radius(self):
        return self.math('SQRT', self.math('ADD', self.math('MULTIPLY', self.x, self.x), self.math('MULTIPLY', self.y, self.y)))

    def picture(self, path, uv, extend='REPEAT'):
        n = self.nt.nodes.new('ShaderNodeTexImage')
        n.image = bpy.data.images.load(path, check_existing=True)
        n.extension = extend
        self._in(n, 'Vector', uv)
        return n.outputs['Color']

    def uvs(self, layer='design'):
        n = self.nt.nodes.new('ShaderNodeUVMap')
        n.uv_map = layer
        return n.outputs[0]


def material(name, colour):
    """`colour`: a hex, linear light, or a function of Nodes giving the colour. Bakes as matt paint; the shine is the page's."""
    if DULL:
        name, colour = 'feast_dull', (0.10, 0.11, 0.08)
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = 1.0, 0.0
    if callable(colour):
        m.node_tree.links.new(colour(Nodes(m.node_tree)), b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*(lin(colour) if isinstance(colour, str) else colour), 1)
    return m


def painted(layer):
    """The one material of a layer coloured by vertex. Glass lets the light through in its own colour."""
    m = bpy.data.materials.get(f'feast_{layer}')
    if not m:
        m = bpy.data.materials.new(f'feast_{layer}')
        m.use_nodes = True
        nt = m.node_tree
        a = nt.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'paint'
        b = nt.nodes['Principled BSDF']
        b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = 1.0, 0.0
        nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
        if layer == 'glass':
            t = nt.nodes.new('ShaderNodeBsdfTransparent')
            # A tint counts once, on the side the eye meets, as on the page: twice over, vinegar is black.
            side, tint = nt.nodes.new('ShaderNodeNewGeometry'), nt.nodes.new('ShaderNodeMix')
            tint.data_type = 'RGBA'
            tint.inputs[7].default_value = (1, 1, 1, 1)
            nt.links.new(side.outputs['Backfacing'], tint.inputs['Factor'])
            nt.links.new(a.outputs['Color'], tint.inputs[6])
            nt.links.new(tint.outputs[2], t.inputs[0])
            nt.links.new(t.outputs[0], nt.nodes['Material Output'].inputs[0])
    return m


# ---------------------------------------------------------------- parts
def part(thing, verts, faces, paint, layer='items', gloss=0.0, metal=0.0, crease=40, uv=None, flip=False, closed=True):
    """One mesh of a thing. `paint`: for 'small' and 'glass' a colour, or a function of a vertex's own position giving linear light;
    otherwise a material. `uv`: one (u, v) per vertex for a design picture. `crease`: edges sharper than this stay hard."""
    me = bpy.data.meshes.new(thing)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if closed:
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if flip:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.to_mesh(me)
        bm.free()
    elif flip:
        me.flip_normals()
    me.shade_smooth()
    if crease < 180:
        me.set_sharp_from_angle(angle=math.radians(crease))
    co = np.array([tuple(v.co) for v in me.vertices], np.float32)
    me.attributes.new('own', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', co.ravel())
    shine = np.tile(np.array([gloss, metal, 0, 1], np.float32), (len(co), 1))
    me.attributes.new('shine', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', shine.ravel())
    if uv is not None:
        lay = me.uv_layers.new(name='design')
        idx = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', idx)
        lay.data.foreach_set('uv', np.array(uv, np.float32)[idx].ravel())
    o = bpy.data.objects.new(thing, me)
    bpy.context.scene.collection.objects.link(o)
    if layer in ('small', 'glass', 'drink', 'fish'):
        f = paint if callable(paint) else (lambda c: lambda p: c)(lin(paint) if isinstance(paint, str) else paint)
        cols = np.array([(*f(p), 1) for p in co], np.float32)
        me.attributes.new('paint', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', cols.ravel())
        me.materials.append(painted('glass' if layer in ('glass', 'drink') else 'small'))
    else:
        me.materials.append(paint)
    o['layer'] = layer
    THINGS.setdefault(thing, []).append(o)
    return o


def place(objs, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    m = Matrix.Translation(Vector(loc)) @ (rot if isinstance(rot, Matrix) else Euler(rot).to_matrix()).to_4x4() @ Matrix.Scale(scale, 4)
    for o in objs:
        o.data.transform(m)
        o.data.update()
    return objs


def lathe(profile, seg=32, wave=None):
    """A profile of (radius, height) turned about z; a radius of 0 closes to a point. wave(angle, r, z) may move a vertex."""
    verts, rows = [], []
    for r, z in profile:
        if r < 1e-6:
            rows.append([len(verts)])
            verts.append((0, 0, z))
            continue
        row = []
        for k in range(seg):
            a = TAU * k / seg
            rr, zz = wave(a, r, z) if wave else (r, z)
            row.append(len(verts))
            verts.append((rr * math.cos(a), rr * math.sin(a), zz))
        rows.append(row)
    faces = []
    for p, q in zip(rows, rows[1:]):
        for k in range(seg):
            j = (k + 1) % seg
            if len(p) == 1 and len(q) == 1:
                continue
            if len(p) == 1:
                faces.append((p[0], q[k], q[j]))
            elif len(q) == 1:
                faces.append((p[k], q[0], p[j]))
            else:
                faces.append((p[k], q[k], q[j], p[j]))
    return verts, faces


def ball(rx, ry=None, rz=None, seg=12, rings=8, shape=None):
    ry, rz = ry or rx, rz or rx
    v, f = lathe([(math.sin(math.pi * i / rings), -math.cos(math.pi * i / rings)) for i in range(rings + 1)], seg)
    v = [(x * rx, y * ry, z * rz) for x, y, z in v]
    return ([shape(p) for p in v] if shape else v), f


def tube(pts, r, seg=8, caps=True):
    """A round tube along points; `r` a radius or one for each point."""
    pts = [Vector(p) for p in pts]
    rs = r if isinstance(r, (list, tuple)) else [r] * len(pts)
    verts, faces, n = [], [], len(pts)
    ref = None
    for i, p in enumerate(pts):
        t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
        ref = (ref - t * ref.dot(t)).normalized() if ref and (ref - t * ref.dot(t)).length > 1e-4 else t.orthogonal().normalized()
        side = t.cross(ref)
        for k in range(seg):
            a = TAU * k / seg
            verts.append(p + (ref * math.cos(a) + side * math.sin(a)) * rs[i])
    for i in range(n - 1):
        for k in range(seg):
            j = (k + 1) % seg
            faces.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k))
    if caps:
        faces.append(tuple(range(seg))[::-1])
        faces.append(tuple((n - 1) * seg + k for k in range(seg)))
    return verts, faces


def rounded_box(w, d, h, bevel=0.002, seg=2):
    # Standing on z = 0.
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    bm.verts.index_update()
    out = [tuple(v.co) for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return out


def smooth_path(pts, n):
    """n points along a Catmull-Rom curve through pts."""
    out = []
    for i in range(n):
        s = i / (n - 1) * (len(pts) - 1)
        k = min(int(s), len(pts) - 2)
        t = s - k
        p = [pts[max(k - 1, 0)], pts[k], pts[k + 1], pts[min(k + 2, len(pts) - 1)]]
        out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*p)))
    return out


def drift(rnd, c, k):
    # A colour a little lighter or darker, for pieces of one kind.
    c = lin(c) if isinstance(c, str) else c
    j = 1 + rnd.uniform(-k, k)
    return tuple(max(0.0, v * j * (1 + rnd.uniform(-k, k) * 0.4)) for v in c)


# ---------------------------------------------------------------- settling
def join(objs):
    """One object of several, attributes kept."""
    if len(objs) == 1:
        return objs[0]
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    return objs[0]


_k = np.arange(60) + 0.5
WAYS = np.stack([np.sin(np.arccos(1 - _k / 30)) * np.cos(2.39996 * _k), np.sin(np.arccos(1 - _k / 30)) * np.sin(2.39996 * _k), 1 - _k / 30], 1)


def kept(name, about, make):
    """The outcome of a slow simulation, kept beside the pictures for as long as what went into it is the same."""
    path = f'{PICTURES}/{name}_{hashlib.md5(repr(about).encode()).hexdigest()[:12]}.npy'
    if not os.path.exists(path):
        np.save(path, make())
    return np.load(path)


def settle(bodies, fixed, frames=150, scale=40.0, slack=1.035, friction=0.6, fence=None):
    """Lets loose pieces (each a list of parts) fall and come to rest on the fixed ones, so a heap lies as a heap does and
    nothing sits in anything. The pieces fall as slightly larger hulls of themselves, which leaves a hair between them.
    `fence`: a dish's mouth (radius, height): a wall stands on it for the first half, and what rolls off after is taken away."""
    loose = []
    for parts in bodies:
        co = np.array([tuple(v.co) for o in parts for v in o.data.vertices])
        c = co.mean(axis=0)
        # Sixty of its furthest points stand for it: a hull of every point takes minutes to settle.
        far = (co - c) * slack * scale
        loose.append((parts, c, far[sorted(set((far @ WAYS.T).argmax(axis=0)))]))
    ground = [(np.array([tuple(v.co) for v in o.data.vertices]) * scale, [tuple(p.vertices) for p in o.data.polygons]) for o in fixed]
    about = [frames, scale, friction, fence] + [np.round(q, 3).tolist() for _, c, far in loose for q in (c * scale, far)] + [np.round(v, 3).tolist() for v, _ in ground]
    ends = kept('settle', about, lambda: _fall([(c, far) for _, c, far in loose], ground, frames, scale, friction, fence))
    for (parts, c, _), end in zip(loose, ends):
        m = Matrix(end.tolist())
        t = m @ Matrix.Translation(-Vector(c))
        for q in parts:
            q.data.transform(t)
            q.data.update()
        if fence and m.translation.z < fence[1] * 0.4 and m.translation.xy.length > fence[0]:
            for q in parts:
                THINGS[next(n for n, ps in THINGS.items() if q in ps)].remove(q)
                bpy.data.objects.remove(q)


def _fall(loose, ground, frames, scale, friction, fence):
    scn = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    world = scn.rigidbody_world
    world.collection = bpy.data.collections.new('settle')
    world.substeps_per_frame, world.solver_iterations = 6, 14
    world.point_cache.frame_end = frames
    scn.gravity = (0, 0, -9.81)
    temp = []

    def body(verts, faces, kind, shape):
        me = bpy.data.meshes.new('settle')
        me.from_pydata([tuple(v) for v in verts], [], faces)
        o = bpy.data.objects.new('settle', me)
        scn.collection.objects.link(o)
        world.collection.objects.link(o)
        rb = o.rigid_body
        rb.type, rb.collision_shape, rb.friction, rb.restitution = kind, shape, friction, 0.02
        rb.use_margin, rb.collision_margin = True, 0.0
        if kind == 'ACTIVE':
            rb.mass, rb.linear_damping, rb.angular_damping = 1.0, 0.25, 0.6
        temp.append(o)
        return o

    for v, f in ground:
        body(v, f, 'PASSIVE', 'MESH')
    if fence:
        v, f = lathe([(fence[0] * scale, (fence[1] - 0.004) * scale), (fence[0] * scale, (fence[1] + 0.8) * scale)], 40)
        wall = body(v, f, 'PASSIVE', 'MESH')
        wall.rigid_body.kinematic = True
        for at, z in ((1, 0.0), (frames // 2, 0.0), (frames // 2 + 1, -100.0)):
            wall.location.z = z
            wall.keyframe_insert('location', frame=at)
    live = []
    for c, far in loose:
        hull = bmesh.new()
        for p in far:
            hull.verts.new(p)
        r = bmesh.ops.convex_hull(hull, input=hull.verts[:])
        bmesh.ops.delete(hull, geom=list({g for g in r['geom_interior'] + r['geom_unused'] if isinstance(g, bmesh.types.BMVert)}), context='VERTS')
        hull.verts.index_update()
        o = body([v.co for v in hull.verts], [tuple(v.index for v in f.verts) for f in hull.faces], 'ACTIVE', 'CONVEX_HULL')
        hull.free()
        o.location = c * scale
        live.append(o)
    for f in range(1, frames + 1):
        scn.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ends = []
    for o in live:
        m = o.evaluated_get(dg).matrix_world.copy()
        m.translation = m.translation / scale
        ends.append([list(r) for r in m])
    scn.frame_set(1)
    bpy.ops.rigidbody.world_remove()
    for o in temp:
        me = o.data
        bpy.data.objects.remove(o)
        bpy.data.meshes.remove(me)
    return ends


# ---------------------------------------------------------------- checks
def tree(objs, without=()):
    # `without`: faces to leave out, as (object, index).
    v, f = [], []
    for o in objs:
        n = len(v)
        v += [p.co.copy() for p in o.data.vertices]
        f += [tuple(i + n for i in p.vertices) for p in o.data.polygons if (o, p.index) not in without]
    return BVHTree.FromPolygons(v, f)


def clashes(skip=()):
    """Every pair of things whose surfaces cross, with how deep (in metres) the one goes into the other."""
    names = [n for n in THINGS if n not in skip]
    trees = {n: tree(THINGS[n]) for n in names}
    out = []
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            pairs = trees[a].overlap(trees[b])
            if pairs:
                out.append((a, b, max(_depth(trees[a], THINGS[b], {q for _, q in pairs}), _depth(trees[b], THINGS[a], {p for p, _ in pairs}))))
    return out


def _depth(t, objs, faces):
    # How far the corners of the faces that cross lie behind the other's surface.
    worst, n = 0.0, 0
    for o in objs:
        for p in o.data.polygons:
            if n + p.index not in faces:
                continue
            for i in p.vertices:
                co = o.data.vertices[i].co
                at, normal, _, d = t.find_nearest(co, 0.05)
                if at and (co - at).dot(normal) < -0.7 * d:
                    worst = max(worst, d)
        n += len(o.data.polygons)
    return worst


def _cut(poly, by):
    # A convex polygon cut to the inside of another (both counter-clockwise).
    for a, c in zip(by, by[1:] + by[:1]):
        was, poly = poly, []
        side = [(c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) for p in was]
        for i, p in enumerate(was):
            q, sp, sq = was[(i + 1) % len(was)], side[i], side[(i + 1) % len(was)]
            if sp >= 0:
                poly.append(p)
            if (sp >= 0) != (sq >= 0):
                u = sp / (sp - sq)
                poly.append((p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u))
        if not poly:
            break
    return poly


def _area(poly):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1])) / 2


def same_plane(gap=2e-4, least=1e-6):
    """Faces that lie on each other facing the same way, which would flicker and bake black: {(thing, thing): area}."""
    names, tris = [], []
    for n, objs in THINGS.items():
        for o in objs:
            o.data.calc_loop_triangles()
            co = np.array([tuple(v.co) for v in o.data.vertices])
            for t in o.data.loop_triangles:
                tris.append(co[list(t.vertices)])
                names.append(n)
    tris = np.array(tris)
    nor = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    size = np.linalg.norm(nor, axis=1)
    keep = np.where(size > 1e-9)[0]
    nor = nor[keep] / size[keep][:, None]
    d = (nor * tris[keep, 0]).sum(1)
    order = np.argsort(d)
    keep, nor, d = keep[order], nor[order], d[order]
    lo, hi = tris[keep].min(1), tris[keep].max(1)
    out = {}
    for i in range(len(keep)):
        end = np.searchsorted(d, d[i] + gap, 'right')
        j = np.arange(i + 1, end)
        j = j[(nor[j] @ nor[i] > 0.99995) & (lo[j] < hi[i] + gap).all(1) & (hi[j] > lo[i] - gap).all(1)]
        if not len(j):
            continue
        ax = [q for q in range(3) if q != np.abs(nor[i]).argmax()]

        def flat(k):
            p = [tuple(v[ax]) for v in tris[keep[k]]]
            return p[::-1] if _area(p) < 0 else p
        for k in j:
            a = abs(_area(_cut(flat(i), flat(k)) or [(0, 0)]))
            if a > least:
                key = tuple(sorted((names[keep[i]], names[keep[k]])))
                out[key] = out.get(key, 0) + a
    return out


WAYS_OUT = [Vector((math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a))) for a, b in zip(np.arccos(1 - (np.arange(44) + 0.5) / 22), 2.39996 * (np.arange(44) + 0.5))]


def in_sight(t, at, side, off=0.00025, steep=0.04, reach=0.5):
    """Whether a point just off a face, on the given side of it, has one open line out past everything in the tree."""
    return any(d.dot(side) > steep and t.ray_cast(at + side * off, d, reach)[0] is None for d in WAYS_OUT)


def inside_out(least=0.02, reach=0.5):
    """Things a part of which can be seen from behind, where the page would leave it open: {thing: area}. A sliver of a
    part (the open edge of a blade of grass) does not count. `reach`: longer than the widest closed hollow in it."""
    t, out = tree([o for objs in THINGS.values() for o in objs if o['layer'] != 'glass']), {}
    for n, objs in THINGS.items():
        for o in objs:
            if o['layer'] not in ('glass', 'cloth'):
                back = sum(p.area for p in o.data.polygons if in_sight(t, p.center, -p.normal, 0.00004, 0.2, reach))
                if back > least * sum(p.area for p in o.data.polygons):
                    out[n] = out.get(n, 0) + back
    return out


def bottom(objs):
    return min(v.co.z for o in objs for v in o.data.vertices)


R90 = Matrix.Rotation(math.pi / 2, 3, 'Z')


def stand(parts, x, y, top, yaw=0.0, lean=None):
    """On the cloth, turned by `yaw`; `lean` tips it first and it then rests on whatever is lowest."""
    if lean:
        place(parts, rot=lean)
    place(parts, (0, 0, -bottom(parts)), (0, 0, yaw))
    return place(parts, (x, y, top))


def pile(kinds, name, rnd, r, z, make):
    """Loose pieces in a loose stack above a bowl's mouth, ready to fall."""
    out = []
    ring = 0
    k = 0
    while k < len(kinds):
        n = min(len(kinds) - k, 9)
        for i in range(n):
            a = 2 * math.pi * (i / n) + ring * 0.7
            q = r * (0.12 if i % 3 == 0 else 0.62) * rnd.uniform(0.8, 1.1)
            p = make(name, kinds[k], rnd)
            out.append(place(p, (q * math.cos(a), q * math.sin(a), z + ring * 0.024), (rnd.uniform(0, 6), rnd.uniform(0, 6), rnd.uniform(0, 6))))
            k += 1
        ring += 1
    return out
