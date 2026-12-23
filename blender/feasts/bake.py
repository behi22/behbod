"""One holiday table lit where it stands in the finished house, and written out for blender/pack_feasts.js.

The room's light and the candles' light bake apart, so the page can dim the one with the lamps and let the other
flicker. Cloth reads its colours from its drawn picture; the other things get theirs in one picture, or by vertex when
they are small. What no eye can reach (a dish's underside, the bottom of a heap) is left out."""
import glob, hashlib, importlib, json, math, os, random, sys, time
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from lib.bake import edge_aware, shut_lights, spread
from lib.core import GROUPS
from . import kit
from .kit import THINGS, in_sight, join, tree
from .slivers import lend

AT = (4.5, 10.5, -0.03)                       # the coffee table's top in the house
FLAME = (1.0, 0.56, 0.20)


def eyes(n, seed):
    """Places an eye can be: close over the table, or standing and crouching round it. None inside a thing."""
    rnd = random.Random(seed)
    for k in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        if k % 2:
            yield Vector((rnd.uniform(-0.45, 0.45), rnd.uniform(-0.75, 0.75), rnd.uniform(0.02, 0.6)))
        else:
            r = rnd.uniform(0.8, 1.8)
            yield Vector((r * math.cos(a), r * math.sin(a), rnd.uniform(-0.3, 1.5)))


def outside(t, eye):
    # Nor with its nose on one: the page's camera stays further off than this.
    if t.find_nearest(eye, 0.035)[0] is not None:
        return False
    hit = t.ray_cast(eye, Vector((0.31, 0.17, 0.94)))
    return hit[0] is None or hit[1].z < 0


def drop_unseen(low=-0.25):
    """Only faces that no viewpoint can see are taken off, and never one that touches a face that shows. `low`: how far
    down the things reach. Returns the holes that leaves, if any."""
    solid = [o for ps in THINGS.values() for o in ps if o['layer'] not in ('glass', 'drink')]
    t = tree(solid)
    names = [(o, p.index) for o in solid for p in o.data.polygons]
    looks = [e for e in eyes(500, 5) if outside(t, e)]
    meshes, dead = {}, set()
    for o in [o for ps in THINGS.values() for o in ps]:
        if o.get('sheet'):
            continue
        bm = meshes[o] = bmesh.new()
        bm.from_mesh(o.data)
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            c, n = f.calc_center_median(), f.normal
            # Its middle first, then near each corner, then every centimetre round its rim: one open line of sight is enough.
            spots = [c] + [c.lerp(v.co, 0.8) for v in f.verts]
            for e in f.edges:
                a, b = (v.co for v in e.verts)
                m = math.ceil((b - a).length / 0.01)
                spots += [c.lerp(a.lerp(b, k / m), 0.985) for k in range(m)] if m > 1 else []
            if not any(in_sight(t, s, n) for s in spots) and not any(seen_from(t, e, spots[k % len(spots)], n) for k, e in enumerate(looks)):
                dead.add((o, f.index))

    def beside(o, i):
        return {(o, g.index) for v in meshes[o].faces[i].verts for g in v.link_faces}
    dead -= {q for o, bm in meshes.items() for f in bm.faces if (o, f.index) not in dead for q in beside(o, f.index)}
    # A face deep in a narrow gap, like a book's gutter, shows only to a look that happens down it: looked for from fresh
    # places, and put back, until a whole round finds nothing gone. If that will not settle, every face stays.
    for turn in range(8):
        holes = missing(t, tree(solid, dead), 11 + turn, low)
        back = {q for _, _, i in holes for q in beside(*names[i]) | {names[i]}} & dead
        if not back:
            break
        dead -= back
    else:
        dead, holes = set(), []
    kept = sum(len(bm.faces) for bm in meshes.values()) - len(dead)
    for o, bm in meshes.items():
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if (o, f.index) in dead], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    print(f'{len(dead)} unseen faces taken off, {kept} kept, after {turn + 1} looks round', flush=True)
    return [(at, e) for at, e, _ in holes]


def seen_from(t, eye, at, side):
    way = at - eye
    if way.dot(side) >= 0:
        return False
    far = way.length
    return t.ray_cast(eye, way / far, far - 0.0002)[0] is None


def missing(whole, left, seed, low, n=400, rays=1500):
    """Looks from n places, `rays` ways from each: what is left must show just what the whole table does. Where it does not:
    (the spot, the eye, the whole table's face)."""
    rnd, out = random.Random(seed), []
    for e in eyes(n, seed):
        if not outside(whole, e):
            continue
        for _ in range(rays):
            to = Vector((rnd.uniform(-0.4, 0.4), rnd.uniform(-0.7, 0.7), rnd.uniform(low, 0.25)))
            way = (to - e).normalized()
            a, b = whole.ray_cast(e, way), left.ray_cast(e, way)
            if a[0] is not None and (b[0] is None or abs(a[3] - b[3]) > 0.0002):
                out.append((a[0], e, a[2]))
    return out


def layers():
    """The table as one object a layer, moved into the house."""
    by, out = {}, {}
    for o in (o for ps in THINGS.values() for o in ps if len(o.data.polygons)):
        by.setdefault(o['layer'], []).append(o)
    THINGS.clear()
    for layer, objs in by.items():
        for o in objs:
            for mark in ('fine', 'ware', 'whole', 'near'):
                if o.get(mark):
                    o.data.attributes.new(mark, 'BOOLEAN', 'FACE').data.foreach_set('value', [True] * len(o.data.polygons))
            if layer == 'items':
                o.data.attributes.new('detail', 'FLOAT', 'FACE').data.foreach_set('value', [o.get('detail', 1.0)] * len(o.data.polygons))
        o = join(objs)
        o.name = f'feast_{layer}'
        o.data.transform(Matrix.Translation(AT))
        out[layer] = o
    return out


def stand_by(*names):
    """Other sets in their places in the house, in one dull colour, only for the shade they throw below the table's top. The
    top itself is lit bare: on a day when no set arrives it is seen."""
    mine = dict(THINGS)
    kit.DULL = True
    try:
        for n in names:
            THINGS.clear()
            importlib.import_module(f'feasts.{n}').build()
            for o in layers().values():
                bm = bmesh.new()
                bm.from_mesh(o.data)
                bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=AT, plane_no=(0, 0, 1), clear_outer=True)
                bm.to_mesh(o.data)
                bm.free()
    finally:
        kit.DULL = False
        THINGS.clear()
        THINGS.update(mine)


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def lay_out(cloth, items, margin=0.0025):
    """Room for every face in its picture: the cloth from its flat layout, the rest unfolded, but book pages and things
    already laid flat in metres (`whole`) kept as they are."""
    if cloth:
        only(cloth)
        cloth.data.uv_layers.active = cloth.data.uv_layers['light']
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(margin=0.004, rotate=True, scale=True)
        bpy.ops.object.mode_set(mode='OBJECT')
    only(items)
    me = items.data
    me.uv_layers.active = me.uv_layers.new(name='atlas')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # Metres to the unit, a part's own `detail` over that, the pages at three times.
    lay, design = me.uv_layers['atlas'].data, me.uv_layers['design'].data
    fine, whole, detail = me.attributes.get('fine'), me.attributes.get('whole'), me.attributes['detail'].data
    area3 = area2 = 0.0
    for p in me.polygons:
        q = [lay[i].uv for i in p.loop_indices]
        area2 += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(q, q[1:] + q[:1]))) / 2
        area3 += p.area
    k = math.sqrt(area3 / area2)
    for p in me.polygons:
        page, flat = fine and fine.data[p.index].value, whole and whole.data[p.index].value
        for i in p.loop_indices:
            lay[i].uv = Vector((design[i].uv.x * 0.23 * 2.6 + 9, design[i].uv.y * 0.1625 * 2.6)) if page else design[i].uv if flat else lay[i].uv * k * detail[p.index].value
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=margin, rotate=True, scale=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake_picture(o, uv, px, kind, samples):
    scn = bpy.context.scene
    scn.cycles.samples = samples
    img = bpy.data.images.new('feast_target', px, px, float_buffer=True)
    for slot in o.material_slots:
        nt = slot.material.node_tree
        n = nt.nodes.get('bake_target') or nt.nodes.new('ShaderNodeTexImage')
        n.name, n.image = 'bake_target', img
        nt.nodes.active = n
    only(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter=kind, margin=4, use_clear=True, uv_layer=uv)
    a = np.empty(px * px * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(px, px, 4)
    for slot in o.material_slots:
        slot.material.node_tree.nodes['bake_target'].image = None
    bpy.data.images.remove(img)
    return a


def bake_points(o, name, samples):
    bpy.context.scene.cycles.samples = samples
    me = o.data
    a = me.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    only(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    out = np.empty(len(me.vertices) * 4, np.float32)
    me.color_attributes[name].data.foreach_get('color', out)
    return out.reshape(-1, 4)[:, :3]


def risen(L, part, light):
    """A corner sunk in something else (a stalk's foot, a nut's belly) bakes black, and that black runs up to the next
    corner, which shows. It takes the light of the corners beside it that an eye can reach."""
    t, me = tree([o for k, o in L.items() if k not in ('glass', 'drink')]), L[part].data
    known = np.array([in_sight(t, v.co, v.normal) for v in me.vertices])
    ends = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', ends)
    a, b = np.concatenate([ends.reshape(-1, 2), ends.reshape(-1, 2)[:, ::-1]]).T
    light = light.copy()
    for _ in range(20):
        lends = known[b] & ~known[a]
        if not lends.any():
            break
        got, n = np.zeros_like(light), np.zeros(len(light))
        np.add.at(got, a[lends], light[b[lends]])
        np.add.at(n, a[lends], 1)
        light[n > 0] = got[n > 0] / n[n > 0][:, None]
        known |= n > 0
    return light


def srgb(x):
    return np.clip(np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.clip(x, 0, None), 1 / 2.4) - 0.055), 0, 1)


def squeezed(x):
    # Light many times brighter than white still fits eight bits (range/lit.js undoes the same).
    return srgb(x / (1 + x))


def calm(rgb, filled):
    # A lone pixel far brighter than those round it is a stray ray, not light.
    lum = np.where(filled, rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32), 0.0)
    near = np.sort(np.stack([np.roll(lum, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1)]), axis=0)[6]
    return rgb * np.where(lum > near, near / np.maximum(lum, 1e-6), 1.0)[:, :, None]


def cleaned(a, r):
    filled = a[:, :, 3] > 0.5
    rgb = calm(a[:, :, :3], filled) if r else a[:, :, :3].copy()
    # Smoothed as the house's own light is, then pushed out past each island's edge.
    return spread(edge_aware(rgb, filled, r=r), filled, n=10)


def save(path, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new('feast_out', w, h)
    img.pixels.foreach_set(np.concatenate([rgb.astype(np.float32), np.ones((h, w, 1), np.float32)], axis=2).ravel())
    img.filepath_raw, img.file_format = path, 'PNG'
    img.save()
    bpy.data.images.remove(img)


def greys(path):
    """A saved picture in grey, 0 to 1, its first row on top."""
    img = bpy.data.images.load(path)
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[::-1, :, :3].mean(axis=2)


def candles_only(flames):
    """Every lamp and glowing thing in the house off, a small warm light at each flame."""
    scn = bpy.context.scene
    for o in scn.objects:
        if o.type == 'LIGHT':
            o.hide_render = True
    for g in GROUPS.values():
        for o in g['emit']:
            o.hide_render = True
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.node_tree else ():
            if n.type == 'BSDF_PRINCIPLED':
                for l in list(n.inputs['Emission Strength'].links):
                    m.node_tree.links.remove(l)
                n.inputs['Emission Strength'].default_value = 0.0
    if scn.world and scn.world.node_tree:
        for n in scn.world.node_tree.nodes:
            if n.type == 'BACKGROUND':
                n.inputs['Strength'].default_value = 0.0
    for x, y, z, k in flames:
        l = bpy.data.lights.new('flame', 'POINT')
        l.energy, l.color, l.shadow_soft_size = 0.55 * k, FLAME, 0.007
        o = bpy.data.objects.new('flame', l)
        o.location = Vector(AT) + Vector((x, y, z + 0.012 * k))
        scn.collection.objects.link(o)


def room_picture(path, eye, samples, w=512):
    """The room as a polished thing on the table sees it, from `eye` over the cloth. What stands right behind the eye (`near`)
    is left out: a wall across half of every bowl."""
    scn = bpy.context.scene
    cam = bpy.data.cameras.new('feast_room')
    cam.type, cam.clip_start = 'PANO', 0.02
    cam.panorama_type = 'EQUIRECTANGULAR'
    o = bpy.data.objects.new('feast_room', cam)
    o.location, o.rotation_euler = Vector(AT) + Vector(eye), (math.pi / 2, 0, 0)
    scn.collection.objects.link(o)
    scn.camera = o
    r = scn.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, w // 2, 100
    r.image_settings.file_format = 'OPEN_EXR'
    r.filepath = path + '.exr'
    scn.cycles.samples, scn.cycles.use_denoising = samples, True
    whole = [(thing, thing.data) for thing in scn.objects if thing.type == 'MESH' and 'near' in thing.data.attributes]
    for thing, me in whole:
        thing.data = me.copy()
        bm = bmesh.new()
        bm.from_mesh(thing.data)
        mark = bm.faces.layers.bool['near']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[mark]], context='FACES')
        bm.to_mesh(thing.data)
        bm.free()
    bpy.ops.render.render(write_still=True)
    for thing, me in whole:
        gone, thing.data = thing.data, me
        bpy.data.meshes.remove(gone)
    scn.cycles.use_denoising = False
    img = bpy.data.images.load(path + '.exr')
    a = np.empty(w * w * 2, np.float32)
    img.pixels.foreach_get(a)
    save(path + '.png', squeezed(np.clip(a.reshape(w // 2, w, 4)[:, :, :3], 0, 60)))
    bpy.data.images.remove(img)
    os.remove(path + '.exr')
    bpy.data.objects.remove(o)


def corners(me, *extra, middle=(0, 0, 0)):
    """Unique corners (place, normal and whatever else) and the triangles that use them."""
    me.calc_loop_triangles()
    n = len(me.loops)
    vi = np.empty(n, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    nor = np.empty(n * 3, np.float32)
    me.corner_normals.foreach_get('vector', nor)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    cols = [co.reshape(-1, 3)[vi] - np.array(AT, np.float32) - np.array(middle, np.float32), np.round(nor.reshape(-1, 3), 2)] + [e if len(e) == n else e[vi] for e in extra]
    rows = np.round(np.concatenate(cols, axis=1), 5)
    uniq, inv = np.unique(rows, axis=0, return_inverse=True)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    widths = np.cumsum([c.shape[1] for c in cols])[:-1]
    return np.split(uniq, widths, axis=1), inv.reshape(-1)[tri]


def uv_of(me, name):
    a = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[name].data.foreach_get('uv', a)
    return a.reshape(-1, 2)


def points_of(me, name):
    a = np.empty(len(me.vertices) * 4, np.float32)
    me.attributes[name].data.foreach_get('color', a)
    return a.reshape(-1, 4)


def shine_of(me):
    # One byte: the lower half for lacquer, glaze and skin, the upper for metal.
    s = points_of(me, 'shine')
    return (np.clip(s[:, 0], 0, 1) * 0.49 + (s[:, 1] > 0.5) * 0.51)[:, None]


def ware_of(me):
    a = np.zeros(len(me.polygons), bool)
    if 'ware' in me.attributes:
        me.attributes['ware'].data.foreach_get('value', a)
    return np.repeat(a, [p.loop_total for p in me.polygons]).astype(np.float32)[:, None]


def write(name, out_dir, meshes, about):
    """Everything the packer needs: one flat file of numbers and a list of what is where in it."""
    blob, index = bytearray(), {}
    for mesh, arrays in meshes.items():
        index[mesh] = {}
        for key, a in arrays.items():
            a = np.ascontiguousarray(a, np.uint32 if key == 'index' else np.float32)
            index[mesh][key] = {'at': len(blob), 'n': int(a.size), 'width': int(a.shape[1]) if a.ndim > 1 else 1}
            blob += a.tobytes()
    with open(f'{out_dir}/{name}.bin', 'wb') as f:
        f.write(blob)
    with open(f'{out_dir}/{name}.json', 'w') as f:
        json.dump({**about, 'meshes': index}, f)


def made_of(L, *rest):
    """A mark of all a bake is made from: the things' shapes, its settings and every script of the house."""
    h = hashlib.sha1(repr(rest).encode())
    for _, o in sorted(L.items()):
        co, vi = np.empty(len(o.data.vertices) * 3, np.float32), np.empty(len(o.data.loops), np.int32)
        o.data.vertices.foreach_get('co', co)
        o.data.loops.foreach_get('vertex_index', vi)
        h.update(co.tobytes() + vi.tobytes())
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    for p in sorted(glob.glob(f'{here}/**/*.py', recursive=True) + [f'{here}/feast_pictures.mjs']):
        with open(p, 'rb') as f:
            h.update(f.read())
    return h.hexdigest()


def seal(path):
    if not os.path.exists(path):
        return None
    with open(path, 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()


class Sittings:
    """A bake in more than one go: every finished step is noted with a seal of the files it made, and a later run on the
    same things goes on after the last one that is whole."""
    def __init__(self, path, mark, until):
        self.path, self.mark, self.until, self.done = path, mark, until, {}
        try:
            with open(path) as f:
                old = json.load(f)
        except (OSError, ValueError):
            old = {}
        for what, files in (old['done'] if old.get('mark') == mark else {}).items():
            if any(seal(p) != s for p, s in files.items()):
                print(f'{what} was cut off, made again from there', flush=True)
                break
            self.done[what] = files
        print(f'going on after {", ".join(self.done)}' if self.done else 'from the start', flush=True)

    def step(self, what, make, *files):
        if what in self.done:
            return
        if self.until and time.time() > self.until:
            print(f'stopped before {what}: run it again to go on', flush=True)
            sys.exit(3)
        make()
        self.done[what] = {p: seal(p) for p in files}
        with open(self.path + '.new', 'w') as f:
            json.dump({'mark': self.mark, 'done': self.done}, f)
        os.replace(self.path + '.new', self.path)
        print(what, 'done', flush=True)


def run(name, info, out_dir, px=1024, atlas_px=2048, samples=512, until=None):
    things = sorted(THINGS)
    L = layers()
    base, drawn, dotted = f'{out_dir}/{name}', [d for d in (('cloth', 'light'), ('items', 'atlas')) if d[0] in L], [k for k in ('small', 'fish') if k in L]
    go = Sittings(f'{base}_steps.json', made_of(L, info, px, atlas_px, samples), until)

    def lay():
        lay_out(L.get('cloth'), L['items'])
        for part, uv in drawn:
            a = np.empty(len(L[part].data.loops) * 2, np.float32)
            L[part].data.uv_layers[uv].data.foreach_get('uv', a)
            np.save(f'{base}_{part}_lay.npy', a)
    if 'the layout' in go.done:
        for part, uv in drawn:
            at = L[part].data.uv_layers
            at.active = at.get(uv) or at.new(name=uv)
            at.active.data.foreach_set('uv', np.load(f'{base}_{part}_lay.npy'))
    go.step('the layout', lay, *(f'{base}_{part}_lay.npy' for part, _ in drawn))
    light = {'DIRECT', 'INDIRECT'}
    scn = bpy.context.scene
    scn.cycles.use_denoising = False
    scn.cycles.sample_clamp_indirect = 8.0
    # Through a full glass bowl light crosses more sides than Blender follows by itself, and would end black.
    scn.cycles.transparent_max_bounces = 64
    for o in shut_lights([o for o in scn.objects if o.type == 'LIGHT'], 'lounge'):
        o.hide_render = True
    go.step('the colours', lambda: save(f'{base}_items.png', srgb(cleaned(bake_picture(L['items'], 'atlas', atlas_px, {'COLOR'}, 12), 0))), f'{base}_items.png')
    # What polished glass mirrors.
    if 'glass' in L:
        go.step('the room', lambda: room_picture(f'{base}_room', info['eye'], max(32, samples // 4), info.get('room', 512)), f'{base}_room.png')
    # The candles' light is soft and faint: half the size is plenty.
    sources = ('light', 'candle') if info['flames'] else ('light',)
    for source, wide, soft in (('light', px, 5), ('candle', px // 2, 3))[:len(sources)]:
        if source == 'candle':
            candles_only(info['flames'])
        for part, uv in drawn:
            go.step(f'{part}, {source}', lambda: save(f'{base}_{part}_{source}.png', squeezed(cleaned(bake_picture(L[part], uv, wide, light, samples), soft))), f'{base}_{part}_{source}.png')
        for part in dotted:
            go.step(f'{part}, {source}', lambda: np.save(f'{base}_{part}_{source}.npy', bake_points(L[part], source, samples * 4)), f'{base}_{part}_{source}.npy')
    points = {(part, source): risen(L, part, np.load(f'{base}_{part}_{source}.npy')) for part in dotted for source in sources}
    grey = lambda c: (c @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, None]
    paint = lambda me: np.sqrt(np.clip(points_of(me, 'paint')[:, :3], 0, 1))
    me = {k: o.data for k, o in L.items()}
    data = {'cloth': (('uv', 'uv1'), corners(me['cloth'], uv_of(me['cloth'], 'design'), uv_of(me['cloth'], 'light')))} if 'cloth' in me else {}
    data |= {'items': (('uv', 'shine', 'ware'), corners(me['items'], uv_of(me['items'], 'atlas'), shine_of(me['items']), ware_of(me['items'])))}
    keys, (cols, tri) = data['items']
    cols, tri, poor = lend(cols, tri, 2, (px, atlas_px), greys(f'{base}_items_light.png'))
    data['items'] = keys, (cols, tri)
    print(poor, 'slivers read their neighbour', flush=True)
    for k in dotted:
        # What moves is kept round its own middle.
        middle = info['live'][k][:3] if k in info.get('live', {}) else (0, 0, 0)
        data[k] = (('paint', 'light', 'ware'), corners(me[k], np.concatenate([paint(me[k]), shine_of(me[k])], 1),
                                               np.concatenate([squeezed(points[k, 'light']), squeezed(grey(points[k, 'candle'])) if info['flames'] else np.zeros((len(me[k].vertices), 1), np.float32)], 1), ware_of(me[k]), middle=middle))
    for k in [k for k in ('glass', 'drink') if k in me]:
        data[k] = (('paint',), corners(me[k], np.concatenate([paint(me[k]), points_of(me[k], 'shine')[:, :1]], 1)))
    write(name, out_dir, {m: {**dict(zip(('position', 'normal', *keys), cols)), 'index': tri} for m, (keys, (cols, tri)) in data.items()},
          {'things': things, 'cloth': info['cloth'], 'flames': [[round(v, 4) for v in f] for f in info['flames']], **info.get('live', {})})
    for m, (_, (cols, tri)) in data.items():
        print(f'{m}: {len(cols[0])} corners, {len(tri) // 3} triangles', flush=True)
