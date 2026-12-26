"""Makes a zone's baked mesh small. `strip_normals` drops its normals (the page draws it with its light map, and its sun patches
work out for themselves which way each face looks) and welds the corners that were only kept apart by them. `pack` writes
positions and light map places in 16 bits instead of 32, a tenth of a millimetre at most in a room of six metres; three
reads both as they are (KHR_mesh_quantization), and lib/faraway.py's codes in the two bytes left over beside a position. Both rewrite the .glb in place and drop the bytes nothing points at.
    python blender/lib/glbtrim.py web/assets/zones/entry.glb [...]"""
import json, struct, sys
import numpy as np

KINDS = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def _chunks(b):
    jl = struct.unpack_from('<I', b, 12)[0]
    j = json.loads(b[20:20 + jl])
    bl = struct.unpack_from('<I', b, 20 + jl)[0]
    return j, b[28 + jl:28 + jl + bl]


def _write(path, j, binc):
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    blob = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(binc)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binc), 0x004E4942) + bytes(binc)
    open(path, 'wb').write(blob)
    return len(blob)


def _baked(j):
    # Each baked mesh's node with its one primitive.
    mats = j.get('materials', [])
    for node in j['nodes']:
        for p in j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else ():
            name = mats[p['material']]['name'] if 'material' in p else ''
            if name.startswith('M_') and name.endswith('_baked'):
                yield node, p


def _read(j, binc, i):
    a = j['accessors'][i]
    v, n = j['bufferViews'][a['bufferView']], WIDE[a['type']]
    return np.frombuffer(binc, KINDS[a['componentType']], a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).copy()


def _add(j, binc, data, kind, target, **more):
    # A new accessor over its own bytes, every corner's on a whole four of them.
    data = np.ascontiguousarray(data)
    step = data.shape[1] * data.itemsize
    if target == 34962 and step % 4:
        data = np.pad(data, ((0, 0), (0, (4 - step % 4) // data.itemsize)))
    view = {'buffer': 0, 'byteOffset': len(binc), 'byteLength': data.nbytes, 'target': target}
    if target == 34962 and step % 4:
        view['byteStride'] = data.shape[1] * data.itemsize
    binc += data.tobytes() + b'\0' * (-data.nbytes % 4)
    j['bufferViews'].append(view)
    code = next(k for k, v in KINDS.items() if np.dtype(v) == data.dtype)
    j['accessors'].append({'bufferView': len(j['bufferViews']) - 1, 'componentType': code, 'count': len(data), 'type': kind, **more})
    return len(j['accessors']) - 1


def _places(j):
    # Every place an accessor is named, as (what holds it, under which key).
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            yield from ((p['attributes'], k) for k in p['attributes'])
            if 'indices' in p:
                yield p, 'indices'


def _tidy(path, j, binc):
    # Only what is still pointed at, close together.
    keep = sorted({d[k] for d, k in _places(j)})
    j['accessors'] = [j['accessors'][i] for i in keep]
    for d, k in _places(j):
        d[k] = keep.index(d[k])
    holders = [x for x in j['accessors'] + j.get('images', []) if 'bufferView' in x]
    views, out = sorted({x['bufferView'] for x in holders}), bytearray()
    new = []
    for i in views:
        v = dict(j['bufferViews'][i])
        data = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        v['byteOffset'] = len(out)
        out += data + b'\0' * (-len(data) % 4)
        new.append(v)
    for x in holders:
        x['bufferView'] = views.index(x['bufferView'])
    j['bufferViews'], j['buffers'][0]['byteLength'] = new, len(out)
    return _write(path, j, out)


def strip_normals(path):
    b = open(path, 'rb').read()
    j, binc = _chunks(b)
    binc = bytearray(binc)
    for _, p in _baked(j):
        at = p['attributes']
        at.pop('NORMAL', None)
        parts = {k: _read(j, binc, i) for k, i in at.items()}
        whole = np.concatenate([v.view(np.uint32) for v in parts.values()], axis=1)
        _, first, back = np.unique(whole, axis=0, return_index=True, return_inverse=True)
        order = np.argsort(first)
        rank = np.empty(len(order), np.int64)
        rank[order] = np.arange(len(order))
        idx = rank[back.ravel()][_read(j, binc, p['indices']).ravel()]
        for k, v in parts.items():
            v = v[first[order]]
            ends = {'min': v.min(0).tolist(), 'max': v.max(0).tolist()} if k == 'POSITION' else {}
            at[k] = _add(j, binc, v, f'VEC{v.shape[1]}', 34962, **ends)
        p['indices'] = _add(j, binc, idx.astype('<u2' if len(order) < 65536 else '<u4')[:, None], 'SCALAR', 34963)
    return len(b) - _tidy(path, j, binc)


def pack(path):
    b = open(path, 'rb').read()
    j, binc = _chunks(b)
    binc = bytearray(binc)
    for node, p in _baked(j):
        at = p['attributes']
        if j['accessors'][at['POSITION']]['componentType'] != 5126:
            continue
        x, uv = _read(j, binc, at['POSITION']).astype(np.float64), _read(j, binc, at['TEXCOORD_0'])
        if not {'POSITION', 'TEXCOORD_0'} <= set(at) <= {'POSITION', 'TEXCOORD_0', 'TEXCOORD_1', 'TEXCOORD_2', 'NORMAL'} or uv.min() < 0 or uv.max() > (1 if uv.dtype.kind == 'f' else 65535) or 'matrix' in node or 'rotation' in node:
            raise ValueError(f'{path}: not a mesh this knows how to pack')
        lo = x.min(0)
        size = np.maximum(x.max(0) - lo, 1e-6)
        q = np.round((x - lo) / size * 65535).astype('<u2')
        key = 'TEXCOORD_2' if 'NORMAL' in at else 'TEXCOORD_1'
        far = np.round(_read(j, binc, at.pop(key))[:, :1]).astype('<u2') if key in at and node.get('name', '').endswith('_baked') else None
        scale = np.array(node.get('scale', (1, 1, 1)))
        node['translation'] = (np.array(node.get('translation', (0, 0, 0))) + scale * lo).tolist()
        node['scale'] = (scale * size).tolist()
        at['POSITION'] = _add(j, binc, q if far is None else np.hstack([q, far]), 'VEC3', 34962, normalized=True, min=q.min(0).tolist(), max=q.max(0).tolist())
        if far is not None:
            view = j['accessors'][at['POSITION']]['bufferView']
            j['bufferViews'][view]['byteStride'] = 8
            j['accessors'].append({'bufferView': view, 'byteOffset': 6, 'componentType': 5123, 'count': len(far), 'type': 'SCALAR'})
            at['_FAR'] = len(j['accessors']) - 1
        if uv.dtype.kind == 'f':
            at['TEXCOORD_0'] = _add(j, binc, np.round(uv.astype(np.float64) * 65535).astype('<u2'), 'VEC2', 34962, normalized=True)
        for key in ('extensionsUsed', 'extensionsRequired'):
            j[key] = sorted({*j.get(key, []), 'KHR_mesh_quantization'})
    return len(b) - _tidy(path, j, binc)


if __name__ == '__main__':
    for f in sys.argv[1:]:
        print(f, 'smaller by', strip_normals(f), 'bytes')
