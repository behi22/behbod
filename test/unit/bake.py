"""Runs blender/lib/bake.py on small made-up meshes without Blender and prints what came out of it, for bake.test.mjs.
python bake.py <blender folder>          the light map finished, the faces put in order, the model written
python bake.py <blender folder> names    every name the Blender sources use and nothing gives them"""
import ast, builtins, functools, glob, inspect, json, os, random, struct, symtable, sys, tempfile, types
from unittest.mock import MagicMock
import numpy as np
sys.dont_write_bytecode = True
SRC = sys.argv[1].replace(os.sep, '/').rstrip('/')
S = types.SimpleNamespace


def lost_names():
    @functools.cache
    def read(path):
        code = open(path, encoding='utf-8').read()
        return symtable.symtable(code, path, 'exec'), [n for n in ast.walk(ast.parse(code)) if isinstance(n, ast.ImportFrom)]

    @functools.cache
    def given(path):
        table, imports = read(path)
        names = {s.get_name() for s in table.get_symbols() if s.is_assigned() or s.is_imported() or s.is_namespace()} | set(made(table))
        return names.union(*(given(source(n, path)) for n in imports if n.names[0].name == '*' and source(n, path)))

    def made(t):
        # What a function gives the file with `global x`.
        yield from (s.get_name() for s in t.get_symbols() if s.is_declared_global() and s.is_assigned())
        for c in t.get_children():
            yield from made(c)

    def source(n, path):
        # The file a `from x import y` reads, when it is one of ours.
        base = SRC if not n.level else path.rsplit('/', n.level)[0]
        at = '/'.join([base, *(n.module or '').split('.')]).rstrip('/')
        return next((f for f in (at + '.py', at + '/__init__.py') if os.path.isfile(f)), None)

    def used(t):
        yield from (s.get_name() for s in t.get_symbols() if s.is_referenced() and (s.is_global() or t.get_type() == 'module'))
        for c in t.get_children():
            yield from used(c)
    lost = []
    for path in sorted(p.replace(os.sep, '/') for p in glob.glob(f'{SRC}/**/*.py', recursive=True)):
        if '/build/' in path:
            continue
        table, imports = read(path)
        lost += [f'{path[len(SRC) + 1:]}: {n}' for n in sorted(set(used(table)) - given(path) - set(dir(builtins)) - {'__file__'})]
        for n in imports:
            if n.names[0].name != '*' and (f := source(n, path)):
                has = given(f)
                lost += [f'{path[len(SRC) + 1:]}: {a.name} from {f[len(SRC) + 1:]}' for a in n.names if a.name not in has and not os.path.exists(f'{os.path.dirname(f)}/{a.name}.py')]
    return lost


if 'names' in sys.argv:
    print(json.dumps(lost_names()))
    sys.exit(0)
for name in ('bpy', 'bmesh', 'mathutils', 'mathutils.bvhtree', 'mathutils.geometry', 'mathutils.interpolate', 'mathutils.noise'):
    sys.modules[name] = MagicMock()
sys.path.insert(0, SRC)
from lib import bake, glbtrim
SIZE, GONE = 64, tempfile.TemporaryDirectory()
TMP = GONE.name


class Row(list):
    """A Blender list: read whole into an array, or one by one."""

    def foreach_get(self, what, into):
        into[:] = np.array([getattr(i, what) if hasattr(i, what) else i[what] for i in self]).ravel()


# In the light map: a lit wall, a strip of the same wall 0.4 texels wide by itself, a white thing with light five times too bright.
QUADS = [('wall', (4, 12, 30, 28), 0.4), ('wall', (4, 44.55, 30, 44.95), None), ('rm_white', (36, 36, 60, 60), 5.0)]


def finished(run):
    loops, tris, polys, known = [], [], [], {}
    for name, (x0, y0, x1, y1), _ in QUADS:
        first = len(loops)
        for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):
            # In the house the strip hangs on the wall's lower edge: the same two corners, at another place in the map.
            v = known.setdefault((x, 12 if y == 44.95 else y), len(known))
            loops.append(S(vertex_index=v, uv=(x / SIZE, y / SIZE)))
        m = ['wall', 'rm_white'].index(name)
        polys.append(S(material_index=m, loop_indices=range(first, first + 4)))
        tris += [S(loops=[first + i for i in t], vertices=[loops[first + i].vertex_index for i in t], material_index=m) for t in ((0, 1, 2), (0, 2, 3))]
    px = np.zeros((SIZE, SIZE, 4), np.float32)
    for _, (x0, y0, x1, y1), light in QUADS:
        if light:
            px[y0:y1, x0:x1] = (light, light, light, 1)
    me = S(loop_triangles=Row(tris), loops=loops, uv_layers={'Lightmap': S(data=Row(loops))}, polygons=polys, calc_loop_triangles=lambda: None, materials=MagicMock())
    raw = S(size=(SIZE, SIZE), pixels=S(foreach_get=lambda into: into.__setitem__(slice(None), px.ravel())))
    bake.GROUPS['t'] = dict(object=S(data=me, material_slots=[S(material=S(name=n)) for n in ('wall', 'rm_white')]), raw=raw)
    out = {}
    bake.bpy.data.images.new = lambda *a, **k: MagicMock(pixels=S(foreach_set=lambda v: out.update(px=np.array(v).reshape(SIZE, SIZE, -1))))
    run()
    return dict(wall=float(out['px'][20, 15, 0]), strip=float(out['px'][44, 6:28, 0].min()), white=float(out['px'][48, 48, 0]))


def ordered(seed):
    """The faces as join() hands them back, given in another order each time, as Blender gives a cut solid's."""
    faces = [S(verts=[S(index=i) for i in v], material_index=m, index=0) for v, m in (((3, 1, 2), 0), ((0, 1, 2), 1), ((0, 1, 2), 0), ((7, 4, 5), 0), ((2, 1, 9), 1))]
    random.Random(seed).shuffle(faces)
    out = []

    class Faces(list):
        def sort(self):
            super().sort(key=lambda f: f.index)
    bm = MagicMock(faces=Faces(faces), to_mesh=lambda me: out.extend((sorted(v.index for v in f.verts), f.material_index) for f in bm.faces))
    bake.bmesh.new = lambda: bm
    bake.own_charts = lambda me: None
    bake.GROUPS['t'] = dict(baked=[MagicMock()], gap=0, px=64, finish=None)
    bake.join('t')
    return out


def written():
    """The model as export() leaves it, with what it asked of Blender's exporter, which here writes a square of two triangles
    whose corners are kept apart by their normals; then the same one packed."""
    asked, square = {}, np.array([[1, 0, 0], [3, 0, 0], [3, 5, 0], [1, 5, 0]], np.float32)
    flat = [square[[0, 1, 2, 0, 2, 3]], np.repeat(np.array([[0, 0, 1], [0, 0.1, 1]], np.float32), 3, 0), square[[0, 1, 2, 0, 2, 3], :2] / 5, np.arange(6, dtype=np.uint32)[:, None]]
    data = b''.join(a.tobytes() for a in flat)
    model = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name='t_baked', translation=[0, 0, 7])], materials=[dict(name='M_t_baked')],
                 meshes=[dict(primitives=[dict(material=0, attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2), indices=3)])], buffers=[dict(byteLength=len(data))],
                 accessors=[dict(bufferView=i, componentType=5126 if i < 3 else 5125, count=6, type=('VEC3', 'VEC3', 'VEC2', 'SCALAR')[i]) for i in range(4)],
                 bufferViews=[dict(buffer=0, byteOffset=sum(q.nbytes for q in flat[:i]), byteLength=a.nbytes) for i, a in enumerate(flat)])

    def gltf(filepath, **how):
        asked.update(how)
        js = json.dumps(model).encode(); js += b' ' * (-len(js) % 4)
        with open(filepath, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(data)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + data)
    bake.bpy.ops.export_scene.gltf = gltf
    bake.GROUPS['t'] = dict(object=MagicMock(), emit=[], glass=[], finish=None)
    with open(f'{TMP}/t_raw.json', 'w') as f:
        json.dump(dict(layout='', px=SIZE, samples=1), f)
    # The merged house gives export() the folder of the raw bakes as well.
    bake.export(*('t', TMP, TMP)[:len(inspect.signature(bake.export).parameters)])

    def corners():
        # Every triangle's corners as the page places them.
        j, b = glbtrim._chunks(open(f'{TMP}/t.glb', 'rb').read())
        p, node = j['meshes'][0]['primitives'][0], j['nodes'][0]

        def read(i):
            a = j['accessors'][i]
            v, kind, n = j['bufferViews'][a['bufferView']], np.dtype(glbtrim.KINDS[a['componentType']]), glbtrim.WIDE[a['type']]
            step = v.get('byteStride', n * kind.itemsize) // kind.itemsize
            rows = np.frombuffer(b, kind, v['byteLength'] // kind.itemsize, v['byteOffset'])[:a['count'] * step].reshape(a['count'], step)[:, :n]
            return rows / 65535 if a.get('normalized') else rows
        i = read(p['indices']).ravel()
        x = read(p['attributes']['POSITION']) * node.get('scale', (1, 1, 1)) + node['translation']
        return dict(has=sorted(p['attributes']), count=len(x), at=np.round(x[i], 4).tolist(), uv=np.round(read(p['attributes']['TEXCOORD_0'])[i].astype(float), 4).tolist(), needs=j.get('extensionsRequired', []))
    welded = corners()
    glbtrim.pack(f'{TMP}/t.glb')
    return dict(quality=asked.get('export_image_quality'), welded=welded, packed=corners(), at=np.round(flat[0] + (0, 0, 7), 4).tolist(), uv=np.round(flat[2].astype(float), 4).tolist())


def alone():
    """The house while one lamp is baked by itself, and after it: which lamps are out, how strong all that glows is."""
    class Lamp(S):
        def get(self, key, other=None):
            return vars(self).get(key, other)
    near, far, off = Lamp(type='LIGHT', hide_render=False, alone='reading shell'), Lamp(type='LIGHT', hide_render=False), Lamp(type='LIGHT', hide_render=True)
    glow = [S(type=t, name=t, inputs={k: S(default_value=v, is_linked=False)}) for t, k, v in (('BSDF_PRINCIPLED', 'Emission Strength', 8), ('BACKGROUND', 'Strength', 0.4), ('MIX', 'Strength', 5))]
    bake.bpy.context.scene.objects = [near, far, off, S(type='MESH', hide_render=False)]
    bake.bpy.data.materials, bake.bpy.data.worlds = [S(node_tree=S(nodes=[glow[0], glow[2]])), S(node_tree=None)], [S(node_tree=S(nodes=[glow[1]]))]
    now = lambda: [[o.hide_render for o in (near, far, off)], [next(iter(n.inputs.values())).default_value for n in glow]]
    own = bake.own_pass([near, far, off], 'shell')
    with bake.by_itself(own):
        during = now()
    none = [-1.0] * 4
    return dict(own=[own == [near], bake.own_pass([near, far, off], 'entry')], during=during, after=now(),
                added=bake.added(np.array([0.5, 0.25, 0, 1, *none]), np.array([0.25, 0.25, 0.5, 1, *none])).tolist())


real, sys.stdout = sys.stdout, sys.stderr
got = dict(finish=finished(lambda: bake.finish('t', 1.0, TMP)), lit=finished(lambda: bake.finish_lit('t', TMP)), order=[ordered(s) for s in range(4)], model=written(), alone=alone(),
           off={z: [l['name'] for l in bake.shut_lights([dict(name='lamp'), dict(name='mine', zone='shell'), dict(name='hard', not_in='shell')], z)] for z in ('shell', 'mezz')})
sys.stdout = real
print(json.dumps(got))
