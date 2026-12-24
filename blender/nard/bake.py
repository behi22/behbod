"""The set, its bare board and the plaque's stand, lit where they stand in the finished house, for blender/pack_nard.js.

What the house lights and what the lanterns light bake apart, so that the page can let the lanterns breathe and dim them by
day. What moves in the game (checkers, dice, cup) gets its colours only: the page lights it with the light measured over the
board. The deck round it all stays plain; how much the set and the stand darken it, and how the lanterns light it, are two
pictures of their own."""
import json, math
import bpy
import numpy as np
from mathutils import Matrix, Vector
from lib.bake import spread
from lib.core import GROUPS
from feasts.kit import THINGS
from zones.layout import NARD
from . import far
from .light import cleaned, cooked, grounded, grown, srgb, squeezed

AT = Vector((*NARD, 0.0))
DECK = (12.5, 15.16, 17.5, 17.97)
STRING = (14.5, 17.15, 2.40)                              # the string of lights over the rail
GLOW = (1.5, 0.62, 0.16)
BRIGHTER = 8                                              # the deck's lantern light is stored so many times as bright, or its dark end would show steps
LIGHT = {'DIRECT', 'INDIRECT'}
PIECES = ('checker0', 'checker1', 'die', 'cup')
ROLES = ('rest', 'top', 'lantern', 'panel', 'words')      # what a face of the set or the stand belongs to on the page
SIZE = {'set': (4096, 2048), 'board': (2048, 1024), 'stand': (2048, 1024), 'pieces': (1024, 0)}   # colours, light


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.hide_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def joined(objs):
    if len(objs) > 1:
        with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
            bpy.ops.object.join()
    return objs[0]


def apart(piece):
    return Vector((PIECES.index(piece) * 0.3, 0, 20.0))


def gathered():
    """Everything made, as one object for each picture: the table with its chairs, the bare board, the stand and the pieces;
    the lanterns' cores and the chairs' panes by themselves."""
    parts = {}
    for name, objs in THINGS.items():
        key = {'west': 'set', 'east': 'set', 'table': 'set', 'plaque': 'stand', **{k: 'pieces' for k in PIECES}}.get(name, name)
        for o in objs:
            me, layer = o.data, o['layer']
            me.transform(Matrix.Translation(apart(name) if key == 'pieces' else AT))
            if layer == 'items':
                role = PIECES.index(name) if key == 'pieces' else ROLES.index(o.get('role', 'rest'))
                me.attributes.new('role', 'INT', 'FACE').data.foreach_set('value', [role] * len(me.polygons))
                me.attributes.new('detail', 'FLOAT', 'FACE').data.foreach_set('value', [0.08 if key == 'board' and p.normal.z < -0.7 else o.get('detail', 1.0) for p in me.polygons])
                if not me.uv_layers:
                    me.uv_layers.new(name='design')
            parts.setdefault(key if layer == 'items' else f'{layer}_{key}', []).append(o)
    THINGS.clear()
    return {k: joined(objs) for k, objs in parts.items()}


def fatten(me, by):
    # Every island's rim moves out by a hair, so that an edge thinner than one point of the light's picture still gets one.
    n = len(me.loops)
    lay = me.uv_layers['atlas'].data
    uv, vert = np.empty(n * 2, np.float32), np.empty(n, np.int64)
    lay.foreach_get('uv', uv)
    me.loops.foreach_get('vertex_index', vert)
    uv = uv.reshape(-1, 2).astype(np.float64)
    start, tot = np.empty(len(me.polygons), np.int64), np.empty(len(me.polygons), np.int64)
    me.polygons.foreach_get('loop_start', start)
    me.polygons.foreach_get('loop_total', tot)
    face = np.repeat(np.arange(len(tot)), tot)
    nxt = np.arange(n) + 1
    nxt[start + tot - 1] = start
    q = np.round(uv * 2 ** 20).astype(np.int64)
    _, vid = np.unique(np.stack([vert, q[:, 0], q[:, 1]], 1), axis=0, return_inverse=True)
    vid = vid.ravel()
    i, j = vid, vid[nxt]
    m = vid.max() + 1
    _, back, count = np.unique(np.minimum(i, j) * m + np.maximum(i, j), return_inverse=True, return_counts=True)
    rim = count[back.ravel()] == 1
    d = uv[nxt] - uv
    size = np.hypot(d[:, 0], d[:, 1])
    turned = np.bincount(face, uv[:, 0] * uv[nxt][:, 1] - uv[nxt][:, 0] * uv[:, 1])
    side = np.where(turned < 0, -1.0, 1.0)[face]
    out = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(size, 1e-12)[:, None] * side[:, None]
    e = np.nonzero(rim & (size > 1e-9))[0]
    go = np.zeros((m, 2))
    np.add.at(go, i[e], out[e])
    np.add.at(go, j[e], out[e])
    long = np.hypot(go[:, 0], go[:, 1])
    # Two rims meeting at an angle: the corner lies further out than either, up to twice.
    step = np.where(long > 1e-6, np.minimum(2 / np.maximum(long, 1e-6), 2.0), 0.0) * by
    uv += (go / np.maximum(long, 1e-6)[:, None] * step[:, None])[vid]
    lay.foreach_set('uv', uv.astype(np.float32).ravel())


def onto(o, img):
    for slot in o.material_slots:
        nt = slot.material.node_tree
        n = nt.nodes.get('bake_target') or nt.nodes.new('ShaderNodeTexImage')
        n.name, n.image = 'bake_target', img
        nt.nodes.active = n


def lay_out(o, margin, px):
    """One picture's layout for the whole object, each part as large as its `detail` says."""
    only(o)
    me = o.data
    # A long narrow picture on a material would stretch the layout by its shape: a square one stands in for all.
    onto(o, bpy.data.images.get('square') or bpy.data.images.new('square', 8, 8))
    me.uv_layers.active = me.uv_layers.new(name='atlas')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    d, tot = np.empty(len(me.polygons), np.float32), np.empty(len(me.polygons), np.int32)
    me.attributes['detail'].data.foreach_get('value', d)
    me.polygons.foreach_get('loop_total', tot)
    me.uv_layers['atlas'].data.foreach_set('uv', (uv_of(o, 'atlas') * np.repeat(d, tot)[:, None]).ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=margin, rotate=True, scale=True, shape_method='CONCAVE' if len(me.polygons) < 3000 else 'AABB')
    bpy.ops.object.mode_set(mode='OBJECT')
    fatten(me, 0.85 / px)
    me.uv_layers['design'].active_render = True


def bake(o, uv, w, h, kind, samples):
    """`kind`: the parts of its matt light, or 'AO' for how open each point lies."""
    bpy.context.scene.cycles.samples = samples
    img = bpy.data.images.new('target', w, h, float_buffer=True, alpha=True)
    onto(o, img)
    only(o)
    how = {'type': 'AO'} if kind == 'AO' else {'type': 'DIFFUSE', 'pass_filter': kind}
    bpy.ops.object.bake(**how, margin=0, use_clear=True, uv_layer=uv)
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    onto(o, None)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)


def painted(o, px, hollow=False):
    """Its colours; `hollow`: darker the less open they lie."""
    a = bake(o, 'atlas', px, px, {'COLOR'}, 6)
    if hollow:
        # This kind comes back as covered everywhere: what is covered is known from the colours.
        open_ = bake(o, 'atlas', px, px, 'AO', 64)
        open_[:, :, 3] = a[:, :, 3]
        a[:, :, :3] *= 0.15 + 0.85 * cleaned(open_, 2)[:, :, :3]
    filled = a[:, :, 3] > 0.5
    return grounded(spread(a[:, :, :3].copy(), filled, n=10), grown(filled, 10))


def save(path, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new('out', w, h)
    img.pixels.foreach_set(np.concatenate([rgb.astype(np.float32), np.ones((h, w, 1), np.float32)], axis=2).ravel())
    img.filepath_raw, img.file_format = path, 'PNG'
    img.save()
    bpy.data.images.remove(img)


def uv_of(o, name):
    a = np.empty(len(o.data.loops) * 2, np.float32)
    o.data.uv_layers[name].data.foreach_get('uv', a)
    return a.reshape(-1, 2)


def points(o, name):
    a = np.empty(len(o.data.vertices) * 4, np.float32)
    o.data.attributes[name].data.foreach_get('color', a)
    return a.reshape(-1, 4)


def corners(o, middle=(0, 0, 0), role=None):
    """An object's (or one `role`'s) triangles, three rows each: where, facing, layout, shine; for a pane or a core, its
    tint."""
    me = o.data
    me.calc_loop_triangles()
    n, m = len(me.loops), len(me.loop_triangles)
    vi, nor, co = np.empty(n, np.int32), np.empty(n * 3, np.float32), np.empty(len(me.vertices) * 3, np.float32)
    tri, of = np.empty(m * 3, np.int32), np.empty(m, np.int32)
    me.loops.foreach_get('vertex_index', vi)
    me.corner_normals.foreach_get('vector', nor)
    me.vertices.foreach_get('co', co)
    me.loop_triangles.foreach_get('loops', tri)
    me.loop_triangles.foreach_get('polygon_index', of)
    if role is not None:
        roles = np.empty(len(me.polygons), np.int32)
        me.attributes['role'].data.foreach_get('value', roles)
        tri = tri.reshape(-1, 3)[roles[of] == role].ravel()
    v = vi[tri]
    out = {'position': co.reshape(-1, 3)[v] - np.array(middle, np.float32), 'normal': np.round(nor.reshape(-1, 3)[tri], 2)}
    if 'shine' in me.attributes:
        s = points(o, 'shine')[v]
        out['shine'] = (np.clip(s[:, 0], 0, 1) * 0.49 + (s[:, 1] > 0.5) * 0.51)[:, None]
    if 'atlas' in me.uv_layers:
        out['uv'] = uv_of(o, 'atlas')[tri]
    if role == ROLES.index('words'):
        out['words'] = uv_of(o, 'design')[tri]
    if 'paint' in me.attributes:
        out['tint'] = np.sqrt(np.clip(points(o, 'paint')[v, :3], 0, 1))
    return out


def indexed(cols):
    """Rows of corners as the fewest corners there are and an index to them."""
    names, rows = list(cols), np.round(np.concatenate(list(cols.values()), axis=1), 5)
    uniq, back = np.unique(rows, axis=0, return_inverse=True)
    return {**dict(zip(names, np.split(uniq, np.cumsum([cols[k].shape[1] for k in names])[:-1], axis=1))), 'index': back.reshape(-1)}


def write(path, meshes, about):
    blob, index = bytearray(), {}
    for mesh, arrs in meshes.items():
        index[mesh] = {}
        for key, a in arrs.items():
            a = np.ascontiguousarray(a, np.uint32 if key == 'index' else np.float32)
            index[mesh][key] = {'at': len(blob), 'n': int(a.size), 'width': int(a.shape[1]) if a.ndim > 1 else 1}
            blob += a.tobytes()
    with open(path + '.bin', 'wb') as f:
        f.write(blob)
    with open(path + '.json', 'w') as f:
        json.dump({**about, 'meshes': index}, f)


def lit_by(lanterns):
    """The house's own light with the lanterns out, or the lanterns alone."""
    scn = bpy.context.scene
    for o in scn.objects:
        if o.type == 'LIGHT':
            o.hide_render = lanterns
    trees = [(m.name == 'nard_glow', m.node_tree) for m in bpy.data.materials if m.use_nodes]
    if scn.world and scn.world.use_nodes:
        trees.append((False, scn.world.node_tree))
    for own, nt in trees:
        for n in nt.nodes:
            s = n.inputs.get('Emission Strength') or (n.inputs.get('Strength') if n.type in ('EMISSION', 'BACKGROUND') else None)
            if s:
                n['lit'] = n.get('lit', 1.0 if own else s.default_value)
                s.default_value = n['lit'] if own == lanterns else 0.0


def string_light():
    """The bulbs over the rail, as the soft warm light they give a table under them."""
    l = bpy.data.lights.new('string', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', 3.6, 0.45, 64, (1.0, 0.80, 0.56)
    o = bpy.data.objects.new('string', l)
    o.location = STRING
    o.rotation_euler = (Vector((STRING[0], 16.62, 0.5)) - o.location).to_track_quat('-Z', 'X').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def measured(string, samples):
    """The light that comes from every side to a thing lying on the board: nine numbers a colour, for a normal (x, y, z) in
    the page's axes (y up): 1, x, y, z, xy, yz, 3zz - 1, xz, xx - yy. And how much of what falls straight down on it is the
    string's."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=0.010, location=(*NARD, 0.795))
    o = bpy.context.object
    o.data.shade_smooth()
    m = bpy.data.materials.new('white')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = (0.5, 0.5, 0.5, 1), 1.0, 0.0
    o.data.materials.append(m)
    o.data.color_attributes.active_color = o.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    bpy.context.scene.cycles.samples = samples
    only(o)

    def light():
        bpy.ops.object.bake(type='DIFFUSE', pass_filter=LIGHT, target='VERTEX_COLORS', use_clear=True)
        return points(o, 'light')[:, :3].copy()
    n = np.array([v.co.normalized() for v in o.data.vertices])
    string.hide_render = True
    without = light()
    string.hide_render = False
    light = light()
    x, y, z = n[:, 0], n[:, 2], -n[:, 1]
    of = np.stack([np.ones_like(x), x, y, z, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], 1)
    out = np.linalg.lstsq(of, light, rcond=None)[0]
    print(f'light over the board measured, {np.abs(of @ out - light).mean() / light.mean() * 100:.0f} % off', flush=True)
    bpy.data.objects.remove(o)
    up = n[:, 2] > 0.95
    return [[round(float(v), 4) for v in row] for row in out], round(float(1 - without[up].mean() / light[up].mean()), 3)


def patch(w):
    """The deck round the set, laid out as one picture: the boards, and the picture's size."""
    deck = next(o for o in GROUPS['balcony']['baked'] if o.name == 'deck')
    x0, y0, x1, y1 = DECK
    lay, mw = deck.data.uv_layers.new(name='patch').data, deck.matrix_world
    for p in deck.data.polygons:
        up = (mw.to_3x3() @ p.normal).z > 0.9
        for i in p.loop_indices:
            q = mw @ deck.data.vertices[deck.data.loops[i].vertex_index].co
            lay[i].uv = ((q.x - x0) / (x1 - x0), (q.y - y0) / (y1 - y0)) if up else (-5, -5)
    return deck, w, round(w * (y1 - y0) / (x1 - x0) / 8) * 8


def eased(w, h):
    """1 over the picture, going softly to 0 at its rim."""
    x, y = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
    rim = np.clip(np.minimum(x, 1 - x) / 0.12, 0, 1) * np.clip(np.minimum(y, 1 - y) / 0.05, 0, 1)
    return (rim * rim * (3 - 2 * rim))[:, :, None]


def shade_on_deck(show, deck, w, h, samples):
    """How much the set and the stand darken the deck round them: 1 where nothing changes."""
    def light(*names):
        show(*names)
        return cleaned(bake(deck, 'patch', w, h, LIGHT, samples), 2, whole=True).mean(2)
    bare = light()
    k = np.ones((h, w), np.float32)
    for names in (('set', 'board', 'glow_set', 'glass_set'), ('stand', 'glow_stand')):
        k *= np.clip(light(*names) / np.maximum(bare, 1e-4), 0, 1)
    # Under what stands on the deck of itself (a planter's pot) it is dark either way: nothing of the set's.
    hidden = grown(bare < 0.12 * np.median(bare), 8)
    k = spread(np.where(hidden, 0, k)[:, :, None].astype(np.float32), ~hidden, n=80)
    return np.repeat(1 - (1 - k) * eased(w, h), 3, 2), float(np.median(bare))


def glow_on_deck(show, names, deck, w, h, samples):
    """The boards as the lanterns alone light them."""
    show(*names)
    lit_by(lanterns=True)
    light = cleaned(bake(deck, 'patch', w, h, LIGHT, samples), 2, whole=True)
    lit_by(lanterns=False)
    boards = bake(deck, 'patch', w, h, {'COLOR'}, 16)[:, :, :3]
    print(f'the lanterns on the deck: {light.max():.2f} at most, {np.median(light):.3f} in the middle; its boards {boards.mean(axis=(0, 1)).round(3)}', flush=True)
    return light * boards * eased(w, h), boards.mean(axis=(0, 1))


def room(samples):
    """What polished things there mirror: the balcony and the house from just over the table."""
    scn = bpy.context.scene
    cam = bpy.data.cameras.new('room')
    cam.type, cam.clip_start, cam.panorama_type = 'PANO', 0.02, 'EQUIRECTANGULAR'
    o = bpy.data.objects.new('room', cam)
    o.location, o.rotation_euler = (*NARD, 1.05), (math.pi / 2, 0, 0)
    scn.collection.objects.link(o)
    scn.camera = o
    r = scn.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1024, 512, 100
    r.image_settings.file_format, r.filepath = 'OPEN_EXR', bpy.app.tempdir + 'room.exr'
    scn.cycles.samples, scn.cycles.use_denoising = samples, True
    bpy.ops.render.render(write_still=True)
    scn.cycles.use_denoising = False
    img = bpy.data.images.load(r.filepath)
    a = np.empty(1024 * 512 * 4, np.float32)
    img.pixels.foreach_get(a)
    return np.clip(a.reshape(512, 1024, 4)[:, :, :3], 0, 60)


def run(out, draft=False):
    half, samples = 2 if draft else 1, 16 if draft else 48
    scn, L = bpy.context.scene, gathered()
    scn.cycles.use_denoising, scn.cycles.sample_clamp_indirect = False, 6.0
    bpy.data.materials['nard_glow'].node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (*GLOW, 1)
    string = string_light()
    lit_by(lanterns=False)

    def show(*names):
        for k, o in L.items():
            o.hide_render = k not in names
    whole = [k for k in L if k != 'pieces']
    paint, light = {}, {}
    for k, (px, lit_px) in SIZE.items():
        o, lit_px = L[k], lit_px // half
        lay_out(o, 0.0019 if lit_px > 1024 // half else 0.0032, lit_px or px)
        show(k, *whole)
        paint[k] = painted(o, px, hollow=k == 'pieces')
        save(f'{out}/{k}_paint.png', srgb(paint[k]))
        if not lit_px:
            continue
        m = indexed(corners(o))
        light[k] = cooked(bake(o, 'atlas', lit_px, lit_px, LIGHT, samples), m)
        save(f'{out}/{k}_light.png', squeezed(light[k]))
        if k != 'board':
            lit_by(lanterns=True)
            save(f'{out}/{k}_lantern.png', squeezed(cooked(bake(o, 'atlas', lit_px // 2, lit_px // 2, LIGHT, samples), m)))
            lit_by(lanterns=False)
        print(k, 'lit', flush=True)

    rest, top, lantern, panel, words = range(5)
    meshes = {'set': corners(L['set'], AT, rest), 'top': corners(L['set'], AT, top), 'board': corners(L['board'], AT, rest),
              'stand': corners(L['stand'], AT, rest), 'words': corners(L['stand'], AT, words)}
    meshes |= {k: corners(L['pieces'], apart(k), role=i) for i, k in enumerate(PIECES)}
    far.draw(meshes, f'{out}/far.png', save, paint, light, {
        'lantern': (corners(L['set'], AT, lantern), corners(L['glow_set'], AT), 'set'),
        'lantern_stand': (corners(L['stand'], AT, lantern), corners(L['glow_stand'], AT), 'stand'),
        'panes': (corners(L['set'], AT, panel), corners(L['glass_set'], AT), 'set')})
    show(*[k for k in whole if 'stand' not in k])
    light, share = measured(string, max(samples * 4, 64))
    about = {'at': [*NARD, 0], 'glow': GLOW, 'light': light, 'string': share, 'deck': DECK}
    deck = patch(1024 // half)
    shade, bare = shade_on_deck(show, *deck, samples)
    save(f'{out}/shade.png', srgb(shade))
    glow, boards = glow_on_deck(show, whole, *deck, samples * 4)
    save(f'{out}/deck_glow.png', squeezed(glow * BRIGHTER))
    # How dark the boards lie there without the lanterns.
    about['brighter'], about['boards'] = BRIGHTER, [round(float(v) * bare, 4) for v in boards]
    show()
    save(f'{out}/room.png', squeezed(room(samples)))
    write(f'{out}/nard', {k: indexed(m) for k, m in meshes.items()}, about)
    for k, m in meshes.items():
        print(f'{k}: {len(m["position"]) // 3} triangles', flush=True)
