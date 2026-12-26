"""A zone whose pieces the page gives a shine (zone(..., finish={material: (kind, fineness)}), web/src/grand.js): its baked mesh
keeps the way its faces look, each corner says what it is made of and which moving part it is on, the pieces that show more get
more of the light map, and what moves by itself comes out as a mesh of its own."""
import math
import bmesh, bpy
import numpy as np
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


def tell(o, finish):
    """After the packing: what each corner is made of and its part, as a second place on a map."""
    me = o.data
    kind = np.array([finish[s.material.name][0] for s in o.material_slots])[_faces(me, 'material_index')]
    part, total = np.empty(len(me.polygons), np.int32), _faces(me, 'loop_total')
    me.attributes['part'].data.foreach_get('value', part)
    me.uv_layers.new(name='Finish').data.foreach_set('uv', np.repeat(np.column_stack([kind, part]), total, axis=0).astype(np.float32).ravel())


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
            data[:, 0], data[:, 1] = np.round(old[:, 0]), np.round(1 - old[:, 1])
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
