"""A zone whose pieces the page gives a shine (zone(..., finish={material: (kind, fineness)}), web/src/grand.js): its baked mesh
keeps the way its faces look, each corner says what it is made of and which moving part it is on, the pieces that show more get
more of the light map, and what moves by itself comes out as a mesh of its own."""
import heapq, math
import bmesh, bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from .glbtrim import _chunks, _write


def mark(objs):
    """Before the pieces become one mesh: each corner's normal as the piece alone has it, and each face's part (`part` on the piece)."""
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        me = o.evaluated_get(dg).data
        n = np.empty(len(me.loops) * 3, np.float32)
        me.corner_normals.foreach_get('vector', n)
        o.modifiers.clear()
        o.data.attributes.new('looks', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', n)
        o.data.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', np.full(len(o.data.polygons), o.get('part', 0), np.int32))


def _faces(me, what):
    out = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get(what, out)
    return out


def seen(me, far=0.6, rays=40):
    """How much each face shows to anyone outside: 1, half from underneath, next to nothing where no way out of it is open."""
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    turn, ways = math.pi * (3 - math.sqrt(5)), []
    for i in range(rays):
        z = 1 - (i + 0.5) / rays
        ways.append((math.sqrt(1 - z * z) * math.cos(i * turn), math.sqrt(1 - z * z) * math.sin(i * turn), z))
    out = np.empty(len(me.polygons))
    for p in me.polygons:
        n = p.normal
        x = n.orthogonal().normalized()
        y = n.cross(x)
        at = p.center + n * 1e-4
        out[p.index] = (0.5 if n.z < -0.5 else 1.0) if any(tree.ray_cast(at, x * a + y * b + n * c, far)[0] is None for a, b, c in ways) else 0.12
    return out


def place(o, finish):
    """After the unwrap, before the packing: islands scaled by how fine their light must be (the finest of their faces')."""
    me = o.data
    fine = np.array([finish[s.material.name][1] for s in o.material_slots])[_faces(me, 'material_index')] * seen(me)
    total = _faces(me, 'loop_total')
    lv, uv = np.empty(len(me.loops), np.int32), np.empty(len(me.loops) * 2, np.float32)
    me.loops.foreach_get('vertex_index', lv)
    layer = me.uv_layers['Lightmap'].data
    layer.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    # Faces are on one island when they share a corner's place on the map.
    face = np.repeat(np.arange(len(total)), total)
    keys = np.column_stack([lv, np.round(uv * 1e5).astype(np.int64)])
    _, same = np.unique(keys, axis=0, return_inverse=True)
    island = np.arange(len(total))
    while True:
        low = np.full(same.max() + 1, len(total))
        np.minimum.at(low, same, island[face])
        new = island.copy()
        np.minimum.at(new, face, low[same])
        new = np.minimum(new, new[new])
        if np.array_equal(new, island):
            break
        island = new
    most = np.zeros(len(total))
    np.maximum.at(most, island, fine)
    layer.foreach_set('uv', (uv * most[island][face][:, None]).astype(np.float32).ravel())


EDGE = 9            # what a grained thing's rounded edges are told as: its plain colour, and what they are from afar in place of the grain; the
                    # things numbered after it carry their grain round their edges


def afar(o, kind, part, grained, broad=0.014, near=0.014):
    """What each corner of a thin thing (a rounded edge, a bead, raised letters) goes over into where it is finer than a dot of the
    picture: the broad face it borders or lies on; the edges of a grained thing go over into black. One number a corner, 0 on broad
    faces: 1 or 2 (narrower than 6 mm, or not), 4 more where that face is black lacquer, and from bit 4 its normal there, folded
    onto a square, six bits each way."""
    me, bm = o.data, bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table(), bm.verts.ensure_lookup_table()
    looks = np.empty(len(me.loops) * 3, np.float32)
    me.attributes['looks'].data.foreach_get('vector', looks)
    looks = looks.reshape(-1, 3)
    # Faces that carry on into one another, round a curve or not, are one; how wide each is, and which piece it belongs to.
    count = len(bm.faces)
    one, whole = list(range(count)), list(range(count))

    def root(up, i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f, g = e.link_faces
            whole[root(whole, f.index)] = root(whole, g.index)
            if f.normal.dot(g.normal) > 0.96 and kind[f.index] == kind[g.index]:
                one[root(one, f.index)] = root(one, g.index)
    area, low, high = np.zeros(count), np.full((count, 3), 1e9), np.full((count, 3), -1e9)
    for f in bm.faces:
        r, at = root(one, f.index), np.array([v.co for v in f.verts])
        area[r] += f.calc_area()
        low[r], high[r] = np.minimum(low[r], at.min(0)), np.maximum(high[r], at.max(0))
    span = area / np.maximum(1e-9, np.linalg.norm(high - low, axis=1))
    wide = np.array([span[root(one, i)] for i in range(count)])
    thin, wide = wide < broad, np.minimum(wide, [f.calc_area() / max(1e-9, max((a.co - b.co).length for a in f.verts for b in f.verts)) for f in bm.faces])
    owner, far, heap = {}, {}, [(0.0, int(i), int(i)) for i in np.flatnonzero(~thin)]
    while heap:
        d, i, of = heapq.heappop(heap)
        if i in far:
            continue
        far[i], owner[i] = d, of
        for e in bm.faces[i].edges:
            for g in e.link_faces:
                if g.index not in far and thin[g.index] and d + wide[g.index] <= near:
                    heapq.heappush(heap, (d + wide[g.index], g.index, of))
    big = [int(i) for i in np.flatnonzero(~thin)]
    tree, alone, lies = BVHTree.FromPolygons([v.co for v in bm.verts], [[v.index for v in bm.faces[i].verts] for i in big]), {}, 0
    for i in range(count):
        alone.setdefault(root(whole, i), []).append(i)
    for piece in alone.values():
        if any(i in far for i in piece):
            continue
        under = [tree.find_nearest(bm.faces[i].calc_center_median()) for i in piece]
        if np.mean([u[3] < 0.010 and part[big[u[2]]] == part[i] for i, u in zip(piece, under)]) < 0.7:
            continue
        for i, u in zip(piece, under):
            owner[i], far[i] = big[u[2]], wide[i]
            lies += 1
    code = np.zeros(len(me.loops), np.int64)
    for i in np.flatnonzero(thin):
        if i not in owner or kind[i] not in (0, 1, 3, 4, 6) and not grained[i] or 0 < part[i] < 89:
            continue
        for c in bm.faces[i].loops:
            if grained[i]:
                n = Vector((*looks[c.index][:2], 0))
                n = n if n.length > 0.1 else Vector((0, 0, 1))
            else:
                n = Vector(looks[min(bm.faces[owner[i]].loops, key=lambda q: (q.vert.co - c.vert.co).length_squared).index])
            n /= sum(map(abs, n))
            x, y = (n.x, n.y) if n.z >= 0 else ((1 - abs(n.y)) * (1 if n.x >= 0 else -1), (1 - abs(n.x)) * (1 if n.y >= 0 else -1))
            code[c.index] = (1 if far[i] < 0.006 else 2) + (4 if grained[i] or kind[owner[i]] == 1 else 0) + (round((x + 1) * 31) << 4) + (round((y + 1) * 31) << 10)
    print(f'  {o.name}: {len(big)} broad faces, {np.count_nonzero(code)} of {len(code)} corners go over into them from afar, {lies} faces of small things that lie on them', flush=True)
    bm.free()
    return code, thin


def tell(o, finish):
    """After the packing: what each corner is made of and its part, as a second place on a map, and over them (256 times) two bytes
    more: on a grained thing how far along its grain the corner lies, in 1/8192 m, on the others what it is from afar."""
    me = o.data
    slot, total = _faces(me, 'material_index'), _faces(me, 'loop_total')
    kind = np.array([finish[s.material.name][0] for s in o.material_slots])[slot]
    way = np.array([[*finish[s.material.name], -1][2] for s in o.material_slots])[slot]
    part, lv = np.empty(len(me.polygons), np.int32), np.empty(len(me.loops), np.int32)
    me.attributes['part'].data.foreach_get('value', part)
    me.loops.foreach_get('vertex_index', lv)
    run, thin = afar(o, kind, part, way >= 0)
    thin &= kind < EDGE
    kind, way = np.where(thin & (way >= 0), EDGE, kind), np.repeat(np.where(thin, -1, way), total)
    if way.max() >= 0:
        at = np.empty(len(me.vertices) * 3, np.float32)
        me.attributes['drawn'].data.foreach_get('vector', at)
        run = np.where(way < 0, run, np.clip(np.round(at.reshape(-1, 3)[lv, np.maximum(way, 0)] * 8192), 0, 65535)).astype(np.int64)
    both = np.repeat(np.column_stack([kind, part]), total, axis=0) + np.column_stack([run % 256, run // 256]) * 256
    me.uv_layers.new(name='Finish').data.foreach_set('uv', both.astype(np.float32).ravel())


def shaped(o, moving):
    """For the export: the normals of the pieces put back, and each part in `moving` ({number: name}) a mesh of its own."""
    me = o.data
    n, part = np.empty(len(me.loops) * 3, np.float32), np.empty(len(me.polygons), np.int32)
    me.attributes['looks'].data.foreach_get('vector', n)
    me.attributes['part'].data.foreach_get('value', part)
    out = []
    for number, name in [(None, o.name), *moving.items()]:
        own = (part == number) if number else ~np.isin(part, list(moving))
        q = o.copy()
        q.data = me.copy()
        bm = bmesh.new()
        bm.from_mesh(q.data)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not own[f.index]], context='FACES')
        bm.to_mesh(q.data)
        bm.free()
        corners = np.repeat(own, _faces(me, 'loop_total'))
        q.data.normals_split_custom_set(n.reshape(-1, 3)[corners].tolist())
        for a in ('looks', 'part', 'drawn'):
            if a in q.data.attributes:
                q.data.attributes.remove(q.data.attributes[a])
        bpy.context.scene.collection.objects.link(q)
        out.append((q, name))
    o.name = o.name + '_whole'
    for q, name in out:
        q.name = q.data.name = name
    return [q for q, _ in out]


def pack(path):
    """The file with its normals and maps in whole numbers: 24 bytes a corner in place of 40."""
    b = open(path, 'rb').read()
    j, binc = _chunks(b)
    out, views = bytearray(), []

    def add(data):
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)})
        out.extend(data)
        return len(views) - 1

    def raw(i):
        v = j['bufferViews'][i]
        return binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]

    def smaller(a, how):
        old = np.frombuffer(raw(a['bufferView']), np.float32, a['count'] * {'VEC2': 2, 'VEC3': 3}[a['type']], a.get('byteOffset', 0)).reshape(a['count'], -1)
        for k in ('min', 'max', 'byteOffset'):
            a.pop(k, None)
        if how == 'NORMAL':
            data = np.zeros((len(old), 4), np.int8)
            data[:, :3] = np.round(old * 127)
            a.update(componentType=5120, type='VEC4', normalized=True)
        elif how == 'TEXCOORD_0':
            data = np.round(np.clip(old, 0, 1) * 65535).astype(np.uint16)
            a.update(componentType=5123, normalized=True)
        else:
            # The exporter turns a map upside down (1 - v).
            data = np.zeros((len(old), 4), np.uint8)
            u, v = np.round(old[:, 0]).astype(int), np.round(1 - old[:, 1]).astype(int)
            data[:, 0], data[:, 1], data[:, 2], data[:, 3] = u % 256, v % 256, u // 256, v // 256
            a.update(componentType=5121, type='VEC4')
        a['bufferView'] = add(data.tobytes())

    done = {}
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            for how, i in p['attributes'].items():
                a = j['accessors'][i]
                if 'TEXCOORD_1' in p['attributes'] and how in ('NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'):
                    smaller(a, how)
                    done[i] = 1
    for i, a in enumerate(j['accessors']):
        if i not in done:
            a['bufferView'] = add(raw(a['bufferView']))
    for im in j.get('images', []):
        im['bufferView'] = add(raw(im['bufferView']))
    j['bufferViews'] = views
    j['buffers'][0]['byteLength'] = len(out)
    print(f'  {path}: {len(b)} bytes, packed {_write(path, j, out)}', flush=True)
