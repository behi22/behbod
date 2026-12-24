"""Lights the two Persian wall pieces where they hang, in the finished house. Run blender/persia/export.py first, then this,
then blender/persia/pack.py and blender/pack_persia.js.

blender -b --factory-startup -P blender/build_persia.py -- [cpu=12] [minutes=8] [rounds=1] [only=sun]
Works in short passes that add up, kept in blender/build/persia/<name>.part.npz, and stops when its minutes are up; run it
again until it says "all done". `rounds=1` stops after one pass of each kind, for a first look. Touches nothing of the house.
The wall behind each piece is lit here only while the house's own bake is from before they hung there (persia.held)."""
import bpy, hashlib, math, os, random, sys, time
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = ROOT + '/blender/build/persia'
option = lambda key, other: next((a[len(key) + 1:] for a in ARGS if a.startswith(key + '=')), other)
MINUTES, CPU, ROUNDS = float(option('minutes', 8)), int(option('cpu', 0)), int(option('rounds', 99))
PIECES = option('only', 'sun,frame').split(',')
t0 = time.time()
say = lambda *a: print(f'[{time.time() - t0:.0f} s]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
from lib import wallpieces
from lib.bake import edge_aware, shut_lights, use_gpu
from lib.core import GROUPS, make_materials
from persia import HALO_POWER, LAMP_POWER, PAINTING, SPOT_POWER, held
from zones import shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, range as holo_range, world
M, E, G = make_materials()
for z in (shell, studio, lounge, piano, teabar, entry, mezz, balcony, gallery, holo_range):
    z.build(M, E, G)
world.build(M, E, G)
say('the house stands')
scn = bpy.context.scene
if CPU:
    scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
    scn.render.threads_mode, scn.render.threads = 'FIXED', CPU
else:
    use_gpu(scn)
scn.cycles.use_denoising = False
scn.cycles.sample_clamp_indirect = 8.0
for o in shut_lights([o for o in scn.objects if o.type == 'LIGHT'], 'shell'):
    o.hide_render = True
WATTS = {'spots': SPOT_POWER, 'halo': HALO_POWER, 'lamp': LAMP_POWER}
OWN = {'spots': wallpieces.spots(), 'halo': wallpieces.halo(), 'lamp': wallpieces.picture_lamp()}
# The stretch of wall behind each piece: along it, up it, its picture's width.
WALLS = {'sun': ((2.6, 9.15), (1.95, 6.16), 640), 'frame': ((4.30, 5.79), (3.50, 5.75), 384)}
SEEN_FROM = {'sun': (0.75, 6.2, 4.95), 'frame': (5.1, 0.75, 4.6)}


def own(name=None):
    """Of the pieces' own lights only `name`, or none."""
    for k, lights in OWN.items():
        for o in lights:
            o.hide_render = k != name


def house(V, side):
    u, v, w = V.T
    return np.stack([PAINTING[0] - u, PAINTING[1] + w, PAINTING[2] + v], 1) if side == 'frame' else np.stack([w, u, v], 1)


def matt(name, colour=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value, b.inputs['Specular IOR Level'].default_value = 1.0, 0.0
    if colour is None:
        a = m.node_tree.nodes.new('ShaderNodeAttribute')
        a.attribute_name = 'paint'
        m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*colour, 1)
    return m


def mesh(name, V, F, mat):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3)
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.update(calc_edges=True)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scn.collection.objects.link(o)
    o.hide_render = True
    return o


def pick(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def points(o):
    me = o.data
    a = me.color_attributes.get('light') or me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = a
    pick(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    out = np.empty(len(me.vertices) * 4, np.float32)
    me.color_attributes['light'].data.foreach_get('color', out)
    return out.reshape(-1, 4)[:, :3]


def patch(side):
    (a, b), (c, d), px = WALLS[side]
    e = 0.0006
    V = np.array([(e, a, c), (e, b, c), (e, b, d), (e, a, d)]) if side == 'sun' else np.array([(b, e, c), (a, e, c), (a, e, d), (b, e, d)])
    o = mesh(f'patch_{side}', V, np.array([[0, 1, 2], [0, 2, 3]]), matt(f'patch_{side}', (0.42, 0.40, 0.37)))
    uv = o.data.uv_layers.new(name='uv')
    uv.data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], np.float32))
    o['size'] = (px, int(round(px * (d - c) / (b - a))))
    return o


def wall(o):
    w, h = o['size']
    img = bpy.data.images.new('patch', w, h, float_buffer=True)
    nt = o.material_slots[0].material.node_tree
    n = nt.nodes.get('bake_target') or nt.nodes.new('ShaderNodeTexImage')
    n.name, n.image = 'bake_target', img
    nt.nodes.active = n
    pick(o)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    n.image = None
    bpy.data.images.remove(img)
    return edge_aware(a.reshape(h, w, 4)[:, :, :3], np.ones((h, w), bool), r=3)


def room(side, w=512):
    """What a polished surface of the piece mirrors: the room, seen all round from in front of it."""
    cam = bpy.data.cameras.new('room')
    cam.type, cam.clip_start, cam.panorama_type = 'PANO', 0.02, 'EQUIRECTANGULAR'
    o = bpy.data.objects.new('room', cam)
    o.location, o.rotation_euler = SEEN_FROM[side], (math.pi / 2, 0, 0)
    scn.collection.objects.link(o)
    scn.camera = o
    r = scn.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, w // 2, 100
    r.image_settings.file_format = 'OPEN_EXR'
    r.filepath = f'{OUT}/room.exr'
    scn.cycles.samples, scn.cycles.use_denoising = 128, True
    bpy.ops.render.render(write_still=True)
    scn.cycles.use_denoising = False
    img = bpy.data.images.load(r.filepath)
    a = np.empty(w * w * 2, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    os.remove(r.filepath)
    bpy.data.objects.remove(o)
    return a.reshape(w // 2, w, 4)[:, :, :3]


def dark():
    """Every lamp and glowing thing of the house off, for the pieces' own lights alone."""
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


# What is lit: (samples in a pass, passes).
PASSES = {'light': (64, 4), 'wall': (48, 3), 'bare': (48, 3), 'spots': (64, 2), 'spots_wall': (64, 1), 'halo_wall': (64, 2), 'lamp': (64, 3), 'lamp_wall': (64, 2)}


class Kept:
    """What has been lit so far, on disk between runs. Starts over when the piece itself has changed."""
    def __init__(self, name, stamp):
        self.file, self.stamp, self.a = f'{OUT}/{name}.part.npz', stamp, {}
        if os.path.exists(self.file):
            z = np.load(self.file)
            if str(z['stamp']) == stamp:
                self.a = {k: z[k] for k in z.files if k != 'stamp'}

    def done(self, key):
        return int(self.a.get(f'n_{key}', 0))

    def add(self, key, value, watts=1.0):
        # Light adds up in proportion, so a pass lit before its lamp's watts were changed still counts.
        n = self.done(key)
        if n and float(self.a[f'w_{key}']) != watts:
            self.a[key] = self.a[key] * (watts / float(self.a[f'w_{key}']))
        self.a[f'w_{key}'] = np.array(watts)
        self.a[key] = value if not n else (self.a[key] * n + value) / (n + 1)
        self.a[f'n_{key}'] = np.array(n + 1)
        np.savez(self.file + '.tmp.npz', stamp=self.stamp, **self.a)
        os.replace(self.file + '.tmp.npz', self.file)


paint, things, kept, patches = matt('piece'), {}, {}, {}
for name in PIECES:
    A = np.load(f'{OUT}/{name}.npz')
    V, F, N, C = house(A['V'], name), A['F'], house(A['N'], name) - house(np.zeros((1, 3)), name), A['C'].copy()
    C[A['D'][:, 2] == 5] = (0.20, 0.15, 0.13)
    o = mesh(name, V, F, paint)
    o.data.normals_split_custom_set_from_vertices(N.astype(np.float32))
    a = o.data.color_attributes.new('paint', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.column_stack([np.clip(C, 0, 0.9), np.ones(len(C))]).astype(np.float32).ravel())
    things[name] = o
    kept[name] = Kept(name, hashlib.md5(V.tobytes() + F.tobytes() + C.tobytes() + repr(PASSES).encode()).hexdigest())
    patches[name] = patch(name)
    kept[f'bare_{name}'] = Kept(f'bare_{name}', repr((WALLS[name], PASSES['bare'])))
    say(name, len(V), 'corners')


def lit(target, key, on, light, there=()):
    """One more pass of `key` on `target` with the lights of `light`, the pieces in `there` hanging, each with its own scatter."""
    own(light)
    scn.cycles.samples, scn.cycles.seed = PASSES[key][0], 11 + 97 * kept[on].done(key)
    for o in (target, *there):
        o.hide_render = False
    kept[on].add(key, (wall if target in patches.values() else points)(target), WATTS.get(light, 1.0))
    for o in (target, *there):
        o.hide_render = True


is_dark = False
work = []
own()
for side in patches:
    if 'room' not in kept[f'bare_{side}'].a:
        work.append((f'the room before the {side}', False, lambda side=side: kept[f'bare_{side}'].add('room', room(side))))


def plan(key, target, on, light=None, there=()):
    for _ in range(min(PASSES[key][1], ROUNDS) - kept[on].done(key)):
        work.append((f'{on}: {key}', light is not None, lambda: lit(target, key, on, light, there)))


on_wall = not held(ROOT)
for side, p in patches.items() if on_wall else ():
    plan('bare', p, f'bare_{side}')
for n, o in things.items():
    plan('light', o, n)
    if on_wall:
        plan('wall', patches[n], n, None, (o,))
# The dark house comes last, since the lamps do not go on again.
for n, o in things.items():
    for light in ('spots', 'halo') if n == 'sun' else ('lamp',):
        if light != 'halo':
            plan(light, o, n, light)
        if on_wall:
            plan(f'{light}_wall', patches[n], n, light, (o,))
took, left = {}, len(work)                     # the longest pass so far, for the kinds of pass there are
for what, in_dark, run in work:
    kind = 'wall' if 'wall' in what or 'bare' in what else 'piece'
    if time.time() - t0 + took.get(kind, max(took.values(), default=0)) > MINUTES * 60:
        break
    if in_dark and not is_dark:
        dark()
        is_dark = True
    t1 = time.time()
    run()
    took[kind], left = max(took.get(kind, 0), time.time() - t1), left - 1
    say(what)
say(left, 'passes left') if left else say('all done' if ROUNDS >= max(n for _, n in PASSES.values()) else f'{ROUNDS} of each done')
