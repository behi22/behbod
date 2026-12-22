"""One holiday table lit where it stands in the finished house, and written out for blender/pack_feasts.js.

The room's light and the candles' light bake apart, so the page can dim the one with the lamps and let the other
flicker. Cloth reads its colours from its drawn picture; the other things get theirs in one picture, or by vertex when
they are small. What no eye can reach (a dish's underside, the bottom of a heap) is left out."""
import json, math, os, random
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from lib.bake import edge_aware, shut_lights, spread
from lib.core import GROUPS
from .kit import THINGS, in_sight, join, tree

AT = (4.5, 10.5, -0.03)                       # the coffee table's top in the house
MAKES_ROOM = ('coffee_book0', 'coffee_book1', 'coffee_bowl')
FLAME = (1.0, 0.56, 0.20)


def clear_table():
    g = GROUPS['lounge']['baked']
    for o in [o for o in g if o.name.split('.')[0] in MAKES_ROOM]:
        g.remove(o)
        bpy.data.objects.remove(o)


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


def drop_unseen():
    """Only faces that no viewpoint can see are taken off, and never one that touches a face that shows. Returns the holes
    that leaves, if any."""
    solid = [o for ps in THINGS.values() for o in ps if o['layer'] not in ('glass', 'drink')]
    t = tree(solid)
    names = [(o, p.index) for o in solid for p in o.data.polygons]
    looks = [e for e in eyes(500, 5) if outside(t, e)]
    meshes, dead = {}, set()
    for o in [o for ps in THINGS.values() for o in ps]:
        if o.name.split('.')[0] == 'termeh':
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
        holes = missing(t, tree(solid, dead), 11 + turn)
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


def missing(whole, left, seed, n=400, rays=1500):
    """Looks from n places, `rays` ways from each: what is left must show just what the whole table does. Where it does not:
    (the spot, the eye, the whole table's face)."""
    rnd, out = random.Random(seed), []
    for e in eyes(n, seed):
        if not outside(whole, e):
            continue
        for _ in range(rays):
            to = Vector((rnd.uniform(-0.4, 0.4), rnd.uniform(-0.7, 0.7), rnd.uniform(-0.25, 0.25)))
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
            for mark in ('fine', 'ware'):
                if o.get(mark):
                    o.data.attributes.new(mark, 'BOOLEAN', 'FACE').data.foreach_set('value', [True] * len(o.data.polygons))
        o = join(objs)
        o.name = f'feast_{layer}'
        o.data.transform(Matrix.Translation(AT))
        out[layer] = o
    return out


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def lay_out(cloth, items, margin=0.0025):
    """Room for every face in its picture: the cloth from its flat layout, the rest unfolded, book pages kept whole."""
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
    # Metres to the unit, then the pages at three times the detail.
    lay, design = me.uv_layers['atlas'].data, me.uv_layers['design'].data
    fine = me.attributes.get('fine')
    area3 = area2 = 0.0
    for p in me.polygons:
        q = [lay[i].uv for i in p.loop_indices]
        area2 += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(q, q[1:] + q[:1]))) / 2
        area3 += p.area
    k = math.sqrt(area3 / area2)
    for p in me.polygons:
        page = fine and fine.data[p.index].value
        for i in p.loop_indices:
            lay[i].uv = Vector((design[i].uv.x * 0.23 * 2.6 + 9, design[i].uv.y * 0.1625 * 2.6)) if page else lay[i].uv * k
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
    """The room as a polished thing on the table sees it, from `eye` over the cloth."""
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
    bpy.ops.render.render(write_still=True)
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


def run(name, info, out_dir, px=1024, atlas_px=2048, samples=512):
    things = sorted(THINGS)
    L = layers()
    lay_out(L['cloth'], L['items'])
    light = {'DIRECT', 'INDIRECT'}
    scn = bpy.context.scene
    scn.cycles.use_denoising = False
    scn.cycles.sample_clamp_indirect = 8.0
    for o in shut_lights([o for o in scn.objects if o.type == 'LIGHT'], 'lounge'):
        o.hide_render = True
    save(f'{out_dir}/{name}_items.png', srgb(cleaned(bake_picture(L['items'], 'atlas', atlas_px, {'COLOR'}, 12), 0)))
    print('colours baked', flush=True)
    room_picture(f'{out_dir}/{name}_room', info['eye'], max(32, samples // 4), info.get('room', 512))
    drawn, dotted = (('cloth', 'light'), ('items', 'atlas')), [k for k in ('small', 'fish') if k in L]
    points = {}
    # The candles' light is soft and faint: half the size is plenty.
    for source, wide, soft in (('light', px, 5), ('candle', px // 2, 3)):
        if source == 'candle':
            candles_only(info['flames'])
        for part, uv in drawn:
            save(f'{out_dir}/{name}_{part}_{source}.png', squeezed(cleaned(bake_picture(L[part], uv, wide, light, samples), soft)))
            print(part, source, 'baked', flush=True)
        for part in dotted:
            points[part, source] = bake_points(L[part], source, samples * 4)
    grey = lambda c: (c @ np.array([0.2126, 0.7152, 0.0722], np.float32))[:, None]
    paint = lambda me: np.sqrt(np.clip(points_of(me, 'paint')[:, :3], 0, 1))
    me = {k: o.data for k, o in L.items()}
    data = {'cloth': (('uv', 'uv1'), corners(me['cloth'], uv_of(me['cloth'], 'design'), uv_of(me['cloth'], 'light'))),
            'items': (('uv', 'shine', 'ware'), corners(me['items'], uv_of(me['items'], 'atlas'), shine_of(me['items']), ware_of(me['items'])))}
    for k in dotted:
        # What moves is kept round its own middle.
        middle = info['live'][k][:3] if k in info.get('live', {}) else (0, 0, 0)
        data[k] = (('paint', 'light', 'ware'), corners(me[k], np.concatenate([paint(me[k]), shine_of(me[k])], 1),
                                               np.concatenate([squeezed(points[k, 'light']), squeezed(grey(points[k, 'candle']))], 1), ware_of(me[k]), middle=middle))
    for k in [k for k in ('glass', 'drink') if k in me]:
        data[k] = (('paint',), corners(me[k], np.concatenate([paint(me[k]), points_of(me[k], 'shine')[:, :1]], 1)))
    write(name, out_dir, {m: {**dict(zip(('position', 'normal', *keys), cols)), 'index': tri} for m, (keys, (cols, tri)) in data.items()},
          {'things': things, 'cloth': info['cloth'], 'flames': [[round(v, 4) for v in f] for f in info['flames']], **info.get('live', {})})
    for m, (_, (cols, tri)) in data.items():
        print(f'{m}: {len(cols[0])} corners, {len(tri) // 3} triangles', flush=True)
