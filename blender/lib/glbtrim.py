"""Drops the normals of a zone's baked mesh: the page draws it with its light map, and its sun patches work out for
themselves which way each face looks. Rewrites the .glb in place, dropping those accessors and their bytes.
    python blender/lib/glbtrim.py web/assets/zones/entry.glb [...]"""
import json, struct, sys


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


def note(path, key, value):
    # A word the model carries for the page and for later scripts, where the page's loader finds it (scene.userData).
    j, binc = _chunks(open(path, 'rb').read())
    j['scenes'][0].setdefault('extras', {})[key] = value
    _write(path, j, binc)


def noted(path, key):
    return _chunks(open(path, 'rb').read())[0]['scenes'][0].get('extras', {}).get(key)


def strip_normals(path):
    b = open(path, 'rb').read()
    j, binc = _chunks(b)
    mats = j.get('materials', [])
    dropped = set()
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            name = mats[p['material']]['name'] if 'material' in p else ''
            if name.startswith('M_') and name.endswith('_baked') and 'NORMAL' in p['attributes']:
                dropped.add(p['attributes'].pop('NORMAL'))
    if not dropped:
        return 0
    used = set()
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            used |= set(p['attributes'].values()) | ({p['indices']} if 'indices' in p else set())
    keep = [i for i in range(len(j['accessors'])) if i not in dropped or i in used]
    amap = {old: new for new, old in enumerate(keep)}
    j['accessors'] = [j['accessors'][i] for i in keep]
    for mesh in j['meshes']:
        for p in mesh['primitives']:
            p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
            if 'indices' in p:
                p['indices'] = amap[p['indices']]
    views = {a['bufferView'] for a in j['accessors'] if 'bufferView' in a} | {im['bufferView'] for im in j.get('images', []) if 'bufferView' in im}
    vkeep = [i for i in range(len(j['bufferViews'])) if i in views]
    vmap = {old: new for new, old in enumerate(vkeep)}
    out = bytearray()
    new_views = []
    for i in vkeep:
        v = dict(j['bufferViews'][i])
        data = binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        while len(out) % 4:
            out.append(0)
        v['byteOffset'] = len(out)
        out += data
        new_views.append(v)
    while len(out) % 4:
        out.append(0)
    j['bufferViews'] = new_views
    for a in j['accessors']:
        if 'bufferView' in a:
            a['bufferView'] = vmap[a['bufferView']]
    for im in j.get('images', []):
        if 'bufferView' in im:
            im['bufferView'] = vmap[im['bufferView']]
    j['buffers'][0]['byteLength'] = len(out)
    return len(b) - _write(path, j, out)


if __name__ == '__main__':
    for f in sys.argv[1:]:
        print(f, 'smaller by', strip_normals(f), 'bytes')
