# Jessi and Pishi for the house, from their sculpts (his picks: Jessi A, the puppy cut; Pishi B, tabby and white):
#   model   the sculpt (high), the game mesh cut from it, its UVs, and its pictures: the coat drawn hair by hair from
#           the sculpt's shape and the way its fur lies, and the normal map
#   rig     the skeleton, its weights, the eyes, lids and trimmings, the mouth that opens (pets/mouth.py), and the skin
#           table the clips are posed with
#   export  the clips (pets/clips.py) keyed on the skeleton, and the glTF the page loads (web/assets/pets)
#   blender -b --factory-startup --python blender/build_pets.py -- <jessi|pishi> <model|rig|export|all> <scratch dir>
# Built with Blender 5.2; an older one stops at the export, whose small-file option it does not have.
import sys, os, math, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender/pets')
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform
import kit, fur, jessi, pishi, mouth, motion, clips

kit.below_normal()

ARGS = sys.argv[sys.argv.index('--') + 1:]
PET, STEP, OUT = ARGS[0], ARGS[1], ARGS[2].replace(os.sep, '/')
MOD = {'jessi': jessi, 'pishi': pishi}[PET]
ASSETS = ROOT + '/web/assets/pets'
# The game mesh's size (triangles) and its pictures' size (drawn at twice that, then halved, so the finest hairs stay
# smooth); a bigger share of the picture goes to the face.
TRIS = {'jessi': 12200, 'pishi': 12800}[PET]
TEX = 1024
FACE = {'jessi': lambda c: (c[:, 1] < -0.105) & (c[:, 2] > 0.235), 'pishi': lambda c: (c[:, 1] < -0.165) & (c[:, 2] > 0.215)}[PET]
FACE_SCALE = 1.6


def log(*a):
    print('[pets]', PET, *a, flush=True)


def game_mesh(V, Q):
    low = kit.make_mesh('low', V, Q)
    m = low.modifiers.new('dec', 'DECIMATE')
    m.decimate_type = 'COLLAPSE'
    m.ratio = TRIS / (2 * len(Q))
    # The rims of the eyes and the nose keep the sculpt's own fineness: they are what is looked at closest.
    P = kit.verts(low)
    fine = np.linalg.norm((P - MOD.NOSE) / np.array(MOD.NOSE_R), axis=1) < 1.3
    for c in MOD.EYES:
        d = P - c
        fine |= (np.linalg.norm(d, axis=1) < MOD.EYE_R + 0.005) & (d @ MOD.look_of(1 if c[0] > 0 else -1) > 0)
    vg = low.vertex_groups.new(name='coarse')
    vg.add(np.nonzero(~fine)[0].tolist(), 1.0, 'REPLACE')
    m.vertex_group = 'coarse'
    m.vertex_group_factor = 1000
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.modifier_apply(modifier='dec')
    low.vertex_groups.clear()
    bm = bmesh.new(); bm.from_mesh(low.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    # A face folded back over the next one opens as a slit when she bends: those are eased flat.
    folded = lambda: {v for e in bm.edges if e.is_manifold and e.calc_face_angle() > math.radians(140) for v in e.verts}
    first = len(folded())
    for _ in range(20):
        if not (bad := folded()):
            break
        bmesh.ops.smooth_vert(bm, verts=list(bad), factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    log('folded corners', first, 'left', len(folded()))
    bm.to_mesh(low.data); bm.free()
    kit.smooth_angle(low)
    log('game mesh', len(low.data.vertices), 'vertices', len(low.data.polygons), 'triangles')
    return low


def unwrap(low):
    # Face and body unwrapped apart, the face given more of the picture, then packed together.
    me = low.data
    cent = np.array([p.center[:] for p in me.polygons])
    face = FACE(cent)
    me.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = low
    for part in (face, ~face):
        me.polygons.foreach_set('select', part)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_mode(type='FACE')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT')
    # Texel density: UV area against surface area, per part, then the face scaled up against the body.
    uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    loop_poly = np.repeat(np.arange(len(me.polygons)), 3)
    tri_uv = uv.reshape(-1, 3, 2)
    uv_area = 0.5 * np.abs(np.cross(tri_uv[:, 1] - tri_uv[:, 0], tri_uv[:, 2] - tri_uv[:, 0]))
    area = np.array([p.area for p in me.polygons])
    dens = {k: math.sqrt(uv_area[part].sum() / area[part].sum()) for k, part in (('face', face), ('body', ~face))}
    k_face = dens['body'] * FACE_SCALE / dens['face']
    sel = face[loop_poly]
    uv[sel] *= k_face
    me.uv_layers.active.data.foreach_set('uv', uv.ravel())
    me.polygons.foreach_set('select', np.ones(len(me.polygons), dtype=bool))
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')


def from_sculpt(high, low, size, **vals):
    # Values the sculpt carries at each point, read at every pixel of the game mesh's picture.
    out = {}
    for name, v in vals.items():
        kit.color_attr(high, name, v)
        high.data.materials.clear()
        high.data.materials.append(kit.emitter('src_' + name, name))
        img = kit.image('read_' + name, size, linear=True, deep=True)
        kit.bake('EMIT', high, low, img, margin=24)
        out[name] = kit.pixels(img)[..., :3].astype(float)
        bpy.data.images.remove(img)
    return out


def half(a):
    n = a.shape[0] // 2
    return a.reshape(n, 2, n, 2, -1).mean((1, 3)).squeeze()


def slope(h, P, axis):
    # How fast the height h climbs along one side of the picture; flat across the seams between its pieces.
    dh = np.roll(h, -1, axis) - np.roll(h, 1, axis)
    d = np.linalg.norm(np.roll(P, -1, axis) - np.roll(P, 1, axis), axis=2)
    return np.where((d > 1e-6) & (d < 0.002), dh / np.maximum(d, 1e-6), 0)


def srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def model():
    sc = kit.reset()
    V0, Q = MOD.sculpt()
    log('sculpt', len(V0), 'vertices')
    Vh, N, flow, hair, deep = MOD.detail(V0, Q)
    high = kit.make_mesh('high', Vh, Q)
    low = game_mesh(V0, Q)
    unwrap(low)
    low.data.materials.append(bpy.data.materials.new('bake'))
    low.data.materials[0].use_nodes = True
    # The coat, at every pixel: where it is on her, which way her skin faces and her hair lies there.
    S = TEX * 2
    lo, span = V0.min(0) - 0.01, float(np.ptp(V0, axis=0).max()) + 0.02
    G = from_sculpt(high, low, S, place=(V0 - lo) / span, facing=N * 0.5 + 0.5, lie=flow * 0.5 + 0.5, coat=np.stack([hair, deep, deep], 1))
    log('read the sculpt')
    on = G['place'].sum(2) > 0
    P, n, f = G['place'][on] * span + lo, G['facing'][on] * 2 - 1, G['lie'][on] * 2 - 1
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    hr, dp = G['coat'][on][:, 0], G['coat'][on][:, 1]
    H = MOD.HAIR
    s = np.clip(fur.strands(P, n, f, H['width'], H['length']), -2.2, 2.2)
    log('drew the hairs')
    # A marking's edge runs along the hairs, less on the face, where the markings are fine.
    fray = H['fray'] * hr * (0.3 + 0.7 * fur.smooth(0.05, 0.1, np.linalg.norm(P - MOD.HEAD, axis=1)))
    c = MOD.colours(P + fur.tangent(f, n) * (s * fray)[:, None], n)
    c *= (1 + hr * (H['shade'] * s - 0.08 * (1 - dp)))[:, None]
    col, high_, at = np.zeros((S, S, 3)), np.zeros((S, S)), np.zeros((S, S, 3))
    col[on], high_[on], at[on] = np.clip(c, 0, 1), s * hr * H['height'], P
    sx, sy = half(slope(high_, at, 1)), half(slope(high_, at, 0))
    # Shade where the sky cannot reach is part of the colour: the page's soft light has no shadows of its own.
    high.data.materials.clear()
    high.data.materials.append(kit.principled('src', (0.8, 0.8, 0.8)))
    sc.world.light_settings.distance = 0.02
    ao, nrm = kit.image('ao', TEX, linear=True), kit.image('nrm', TEX, linear=True, deep=True)
    kit.bake('AO', high, low, ao, samples=128)
    kit.bake('NORMAL', high, low, nrm)
    rgb = srgb(np.clip(half(col) * np.clip(kit.pixels(ao)[..., :1] * 1.08, 0, 1), 0, 1))
    kit.save_png(kit.image(f'{PET}_col', TEX, np.dstack([rgb, np.ones((TEX, TEX))])), f'{OUT}/{PET}_col.png')
    t = kit.pixels(nrm)[..., :3].astype(float) * 2 - 1
    z = np.maximum(t[..., 2], 0.2)
    t = np.dstack([t[..., 0] / z - sx, t[..., 1] / z - sy, np.ones((TEX, TEX))])
    t /= np.linalg.norm(t, axis=2, keepdims=True)
    kit.save_png(kit.image(f'{PET}_nrm', TEX, np.dstack([t * 0.5 + 0.5, np.ones((TEX, TEX))]), linear=True), f'{OUT}/{PET}_nrm.png')
    bpy.data.objects.remove(high)
    low.data.materials.clear()
    low.name = PET
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{PET}_model.blend', compress=True)
    log('model saved')


def armature():
    data = bpy.data.armatures.new(PET + '_skeleton')
    arm = kit.link(bpy.data.objects.new(PET + '_skeleton', data))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    E = data.edit_bones

    def add(name, parent, head, tail, deform=True):
        b = E.new(name)
        b.head, b.tail = head, tail
        # Every bone's x axis points to her left, so a bend is a turn about x wherever it is.
        d = np.subtract(tail, head)
        b.align_roll(np.cross((1, 0, 0), d / np.linalg.norm(d)))
        b.parent = E[parent] if parent else None
        b.use_deform = deform
    for n, par, h, t in MOD.SPINE:
        add(n, par, h, t, deform=n != 'root')
    mine = {b[0] for b in MOD.SIDE}
    for side, sg in (('L', 1), ('R', -1)):
        for n, par, h, t in MOD.SIDE:
            add(f'{n}.{side}', f'{par}.{side}' if par in mine else par, (sg * h[0], h[1], h[2]), (sg * t[0], t[1], t[2]))
    for c in MOD.EYES:
        sg = 1 if c[0] > 0 else -1
        add('lid.' + ('L' if sg > 0 else 'R'), 'head', tuple(c), tuple(c + MOD.look_of(sg) * MOD.EYE_R * 1.5), deform=False)
    add('mouth', 'head', tuple(MOD.MOUTH), tuple(MOD.MOUTH + np.array((0, -0.03, 0))), deform=False)
    # The jaw turns about its hinge at the back of the lips, and the corners of the mouth about the same (see mouth.py); the
    # tongue lies on the jaw, its tip a bone of its own.
    lip, (root, bend, tip) = MOD.JAW['lip'][0], [MOD.JAW['tongue'][k] for k in ('root', 'bend', 'tip')]
    for b in ('jaw', 'corners') if 'corners' in MOD.JAW else ('jaw',):
        add(b, 'head', MOD.JAW['hinge'], (0, lip[1], lip[2] - 0.004), deform=False)
    add('tongue1', 'jaw', root, bend, deform=False)
    add('tongue2', 'tongue1', bend, tip, deform=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def eye_picture():
    # The front of the eyeball seen straight on: the iris with a darker rim and faint fibres, the pupil, the white.
    e, size = MOD.EYE, 256
    v, u = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    rad, a = np.sqrt(u * u + v * v), np.arctan2(v, u)
    iris_r = 0.9
    t = np.clip(rad / iris_r, 0, 1)
    fib = np.sin(a * 23) + 0.7 * np.sin(a * 41 + 1.3) + 0.5 * np.sin(a * 67 + 0.4)
    c = np.array(e['iris'])[None, None, :] * ((1.12 - 0.34 * t) * (1 + e['fibres'] * fib * fur.smooth(0.15, 0.6, t)))[..., None]
    mix = lambda c, to, k: c * (1 - k[..., None]) + np.array(to) * k[..., None]
    c = mix(c, c * e['rim'], fur.smooth(0.8, 0.95, t))
    pw, ph = e['pupil']
    c = mix(c, (0.003, 0.003, 0.0035), fur.smooth(1.1, 0.9, np.sqrt((u / (pw * iris_r)) ** 2 + (v / (ph * iris_r)) ** 2)))
    c = mix(c, e['white'], fur.smooth(iris_r - 0.01, iris_r + 0.01, rad))
    return np.dstack([np.clip(srgb(c), 0, 1), np.ones((size, size))])


def ball(r, rows):
    # The front of a ball whose axis is local -y (it looks forward): `rows` of its 16 rows from the pole back, 24 round,
    # as quads and pole triangles.
    nu, nv, V = 24, 16, [(0, -r, 0)]
    for j in range(1, rows + 1):
        t = math.pi * j / nv
        for i in range(nu):
            p = 2 * math.pi * i / nu
            V.append((r * math.sin(t) * math.cos(p), -r * math.cos(t), r * math.sin(t) * math.sin(p)))
    T = [(0, 1 + i, 1 + (i + 1) % nu) for i in range(nu)]
    Q = [(1 + j * nu + i, 1 + (j + 1) * nu + i, 1 + (j + 1) * nu + (i + 1) % nu, 1 + j * nu + (i + 1) % nu) for j in range(rows - 1) for i in range(nu)]
    return np.array(V, float), [np.array(Q), np.array(T)]


def outward(V, F, centre):
    # The faces F, each turned to look away from `centre`: the page draws a face from its front only.
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    inward = (n * (V[F].mean(1) - centre)).sum(1) < 0
    return np.where(inward[:, None], F[:, ::-1], F)


def aimed(look):
    # Columns x, y, z of the frame whose -y is `look` and whose z is up.
    y = -look / np.linalg.norm(look)
    x = np.cross(y, (0, 0, 1)); x /= np.linalg.norm(x)
    return np.stack([x, y, np.cross(x, y)], 1)


def groups(ob, weights):
    # weights: {group: per-vertex array}
    for g, w in weights.items():
        vg = ob.vertex_groups.get(g) or ob.vertex_groups.new(name=g)
        for i in np.nonzero(w > 0)[0]:
            vg.add([int(i)], float(w[i]), 'REPLACE')


def eyes_and_lids():
    # Two eyeballs in their sockets, and over each a lid that closes down over it (hidden while open).
    img = kit.image(PET + '_eye', 256, eye_picture())
    eye_mat = kit.textured(PET + '_eye', img)
    out = []
    for c in MOD.EYES:
        sg = 1 if c[0] > 0 else -1
        look = MOD.look_of(sg)
        F = aimed(look)
        V, faces = ball(MOD.EYE_R, 11)
        P = V @ F.T + c
        ob = kit.make_mesh('eye', P, faces, mats=[eye_mat])
        uv = ob.data.uv_layers.new(name='UVMap')
        loc = V[[l.vertex_index for l in ob.data.loops]] / MOD.EYE_R
        uv.data.foreach_set('uv', np.stack([loc[:, 0] * 0.5 + 0.5, loc[:, 2] * 0.5 + 0.5], 1).ravel())
        groups(ob, {'head': np.ones(len(P))})
        out.append(ob)
        # The lid: a shell drawn shut over the front of the eye, a little proud of it, then turned back up over the eye to
        # where it lies open, hidden in the head (the blink turns it down again). Its rows run from corner to corner,
        # round the lid bone's own x; one of them is the dark line where the shut lids meet.
        xb = np.array((1.0, 0, 0)) - look[0] * look
        xb /= np.linalg.norm(xb)
        up = np.cross(xb, -look)
        R = MOD.EYE_R + MOD.LID + 0.0004
        rows, nu = np.radians(MOD.LID_ROWS), 16
        lat = np.radians(np.linspace(-88, 88, nu + 1))
        shell = lambda turn, ahead: np.array([c + R * (math.sin(l) * xb + math.cos(l) * (math.sin(r - turn) * look + math.cos(r - turn) * up))
                                              + ahead * (math.cos(turn) * look + math.sin(turn) * up) for r in rows for l in lat])
        LP, shut = shell(math.radians(165), 0.0016), shell(0.0, 0.0016)
        LQ = [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(len(rows) - 1) for i in range(nu)]
        lid = kit.make_mesh('lid', LP, outward(LP, np.array(LQ), c))
        lid.data.uv_layers.new(name='UVMap')
        groups(lid, {'lid.' + ('L' if sg > 0 else 'R'): np.ones(len(LP))})
        # Its fur: a patch of the coat above and outside the eye, or (no LID_FUR) the pale ring round it.
        flat = np.stack([(shut - c) @ xb, (shut - c) @ up], 1) / R
        lid['flat'], lid['up'] = flat.ravel().tolist(), tuple(up)
        if MOD.LID_FUR is not None:
            lid['fur'] = (c + MOD.EYE_R * (MOD.LID_FUR @ np.stack([look, up, sg * xb])) + 0.5 * (shut - c)).ravel().tolist()
        lid['line'] = tuple(c)
        lid['lash'] = [int(j == 6) for j in range(len(rows) - 1) for _ in range(nu)]
        out.append(lid)
    return out


def nose_ball(k, over=0):
    # The nose leather as a true round shape, k times its size: the game mesh has too few faces there to look wet.
    V, faces = ball(1.0, 11)
    return MOD.NOSE + V * (np.array(MOD.NOSE_R) * k + over), faces


def trimmings():
    out = []
    if PET == 'jessi':
        P, faces = nose_ball(0.97)
        ob = kit.make_mesh('nose', P, faces)
        ob.data.uv_layers.new(name='UVMap')
        groups(ob, {'head': np.ones(len(P))})
        ob['paint'] = tuple(MOD.NOSE + np.array((0, -MOD.NOSE_R[1], 0)))
        out.append(ob)
        V, Q = MOD.bow()
        ob = kit.make_mesh('bow', V, Q, mats=[kit.principled('bow', tuple(fur.lin('#f58db3')))])
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = 900 / (2 * len(Q)); m.use_symmetry = True
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier='dec')
        groups(ob, {'head': np.ones(len(ob.data.vertices))})
        out.append(ob)
    else:
        mat = kit.principled('whisker', (0.95, 0.94, 0.92))
        V, F = [], []
        for thick, line in MOD.whiskers():
            # A thin three-sided tube along the whisker, tapering to its tip.
            P = np.array(line, float)
            along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
            pts = np.polynomial.polynomial.polyval(np.linspace(0, along[-1], 11), np.polynomial.polynomial.polyfit(along, P, 3)).T
            n0 = len(V)
            for k, q in enumerate(pts):
                d = pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]
                d /= np.linalg.norm(d)
                a = np.cross(d, (0, 0, 1)); a /= np.linalg.norm(a)
                b = np.cross(d, a)
                r = thick * (1 - 0.8 * k / (len(pts) - 1))
                for j in range(3):
                    ang = 2 * math.pi * j / 3
                    V.append(q + (a * math.cos(ang) + b * math.sin(ang)) * r)
            for k in range(len(pts) - 1):
                for j in range(3):
                    a0, a1 = n0 + k * 3 + j, n0 + k * 3 + (j + 1) % 3
                    F.append((a0, a1, a1 + 3, a0 + 3))
        ob = kit.make_mesh('whiskers', np.array(V), np.array(F), mats=[mat])
        groups(ob, {'head': np.ones(len(V))})
        out.append(ob)
    return out


# How far the shine's layer stands over what it covers: the model file rounds every point to a quarter of a millimetre, so
# a thinner layer sinks in places and leaves dark slivers.
SHINE = 0.0005


def wet(bow):
    # What shines on her, a hair's breadth over the rest, for the page to draw the light's glint on: the fronts of the
    # eyes, the nose leather and the bow.
    parts = [ball(MOD.EYE_R + SHINE, 8) for _ in MOD.EYES] + [nose_ball(0.97 if PET == 'jessi' else 1, SHINE)]
    for k, c in enumerate(MOD.EYES):
        parts[k] = (parts[k][0] @ aimed(MOD.look_of(1 if c[0] > 0 else -1)).T + c, parts[k][1])
    if bow:
        n = np.array([v.normal[:] for v in bow.data.vertices])
        bow.data.calc_loop_triangles()
        parts.append((kit.verts(bow) + n * SHINE, [np.array([t.vertices[:] for t in bow.data.loop_triangles])]))
    V, faces, at = [], [], 0
    for P, F in parts:
        V.append(P)
        faces += [f + at for f in F]
        at += len(P)
    ob = kit.make_mesh('wet', np.concatenate(V), faces, mats=[kit.principled('wet', (1, 1, 1))])
    ob.data.uv_layers.new(name='UVMap')
    groups(ob, {'head': np.ones(at)})
    return ob


def weigh(body, arm):
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True); arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in body.vertex_groups]
    W = np.zeros((len(body.data.vertices), len(names)))
    for v in body.data.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    # Along the middle of her back and belly the left and the right leg pull at the same skin: what they share goes to
    # the bone both hang from.
    for bone, leg in (('chest', ('shoulder', 'arm', 'forearm')), ('hips', ('thigh', 'shin'))):
        for b in leg:
            pair = [names.index(f'{b}.{s}') for s in 'LR']
            k = W[:, pair].min(1)
            W[:, pair] -= k[:, None]
            W[:, names.index(bone)] += 2 * k
    # Evened out over the skin, then four bones a vertex, let go of gently (each share less the fifth largest): a step
    # from one vertex to the next would tear the back open when she curls up.
    E = np.array([e.vertices[:] for e in body.data.edges])
    E = np.concatenate([E, E[:, ::-1]])
    n = np.bincount(E[:, 0], minlength=len(W))[:, None]
    for _ in range(10):
        near = np.zeros_like(W)
        np.add.at(near, E[:, 0], W[E[:, 1]])
        W = (W + near / n) / 2
    # The rims of her eyes stay with her head, or a turned ear would pull them off the lids: the ears' share goes to the
    # head there, more of it kept the nearer the ear.
    V, ears, head = kit.verts(body), [names.index(f'{b}.{s}') for b in ('ear1', 'ear2') for s in 'LR'], names.index('head')
    eye = np.linalg.norm(V[:, None] - np.array(MOD.EYES), axis=2).min(1)
    ear = np.linalg.norm(np.array(MOD.EYES)[:, None] - [arm.data.bones[f'ear1.{s}'].head_local for s in 'LR'], axis=2).min()
    lost = W[:, ears] * fur.smooth(0.85 * ear, 1.5 * MOD.EYE_R, eye)[:, None]
    W[:, ears] -= lost
    W[:, head] += lost.sum(1)
    W = np.maximum(0, W - np.sort(W, 1)[:, -5, None])
    W[W < 0.01] = 0
    W /= W.sum(1, keepdims=True)
    body.vertex_groups.clear()
    groups(body, dict(zip(names, W.T)))


def figure(body):
    # A light copy of her skin on the same skeleton, its mouth shut, for the desk shelf's little figure of her and for a
    # tap to land on (it has no glints).
    fig = body.copy()
    fig.data = body.data.copy()
    shine = [i for i, m in enumerate(fig.data.materials) if m.name.startswith('wet')]
    bm = bmesh.new(); bm.from_mesh(fig.data)
    bmesh.ops.delete(bm, geom=[p for p in bm.faces if p.material_index in shine], context='FACES')
    bm.to_mesh(fig.data); bm.free()
    fig.name = fig.data.name = PET + '_figure'
    body.users_collection[0].objects.link(fig)
    bpy.context.view_layer.objects.active = fig
    dec = fig.modifiers.new('dec', 'DECIMATE')
    dec.ratio = 0.15
    bpy.ops.object.modifier_move_to_index(modifier='dec', index=0)
    bpy.ops.object.modifier_apply(modifier='dec')
    log('figure', len(fig.data.polygons), 'faces')


def open_mouth(body):
    # Her skin parted along the lips, with the jaw's share of it and what is seen inside (pets/mouth.py). Everything else
    # of her stays as it is, point for point.
    me, J = body.data, MOD.JAW
    names, mats = [g.name for g in body.vertex_groups], [m.name for m in me.materials]
    V, W = kit.verts(body), np.zeros((len(me.vertices), len(names)))
    for v in me.vertices:
        for g in v.groups:
            W[v.index, g.group] = g.weight
    N = np.array([n.vector[:] for n in me.vertex_normals])
    me.calc_loop_triangles()
    F, L = [np.array([getattr(t, k)[:] for t in me.loop_triangles]) for k in ('vertices', 'loops')]
    mat = np.array([t.material_index for t in me.loop_triangles])
    uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2).astype(float)[L]
    coat = mat == mats.index(PET + '_coat')
    skin, side, line = mouth.part(J, (V, F[coat], uv[coat], N, W))
    share = mouth.jaw_share(J, skin[0], side)
    share[np.setdiff1d(np.arange(len(V)), F[coat])] = 0
    held = np.array([[share[p[k]] for p in line] for k in (0, 1)])
    W, names = mouth.give_jaw(J, skin[0], skin[4], names, share), names + ['jaw', 'corners', 'tongue1', 'tongue2']
    skin, inner, inward = mouth.band(J, (*skin[:4], W), line)
    iV, iF, iN, col, iW = mouth.inside(J, inner, inward, held)
    V, cF, cuv, N, W = skin
    n = len(V)
    V, N, F = np.concatenate([V, iV]), np.concatenate([N, iN]), np.concatenate([cF, F[~coat], iF + n])
    uv = np.concatenate([cuv, uv[~coat], np.zeros((len(iF), 3, 2))])
    mat = np.concatenate([np.full(len(cF), mats.index(PET + '_coat')), mat[~coat], np.full(len(iF), len(mats))])
    W = np.pad(W, ((0, len(iV)), (0, 2)))
    for b, w in iW.items():
        W[n:, names.index(b)] = w
    new = kit.make_mesh('new', V, F, mats=[*me.materials, mouth_material()])
    out = new.data
    assert len(out.polygons) == len(F), f'{len(F) - len(out.polygons)} faces were lost'
    out.polygons.foreach_set('material_index', mat.astype(np.int32))
    out.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
    kit.color_attr(new, 'mouth', np.concatenate([np.ones((n, 3)), col]))
    # Her own normals kept, or the light would break along the lips.
    out.normals_split_custom_set_from_vertices(N.astype(np.float32))
    body.vertex_groups.clear()
    body.data = out
    bpy.data.objects.remove(new)
    groups(body, {b: w for b, w in zip(names, W.T) if w.any()})
    got = np.array([out.corner_normals[i].vector[:] for i in range(len(out.loops))])
    log('mouth', len(line), 'points a lip,', len(F) - len(coat), 'faces more, normals off by', round(float(np.abs(got - N[F.ravel()]).max()), 5))


def mouth_material():
    m = kit.principled('mouth', (1, 1, 1))
    N, L = m.node_tree.nodes, m.node_tree.links
    c = N.new('ShaderNodeVertexColor')
    c.layer_name = 'mouth'
    L.new(c.outputs['Color'], next(n for n in N if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
    return m


def rig():
    kit.reset()
    bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{PET}_model.blend')
    body = bpy.data.objects[PET]
    imgs = {k: bpy.data.images.load(f'{OUT}/{PET}_{k}.png') for k in ('col', 'nrm')}
    imgs['nrm'].colorspace_settings.name = 'Non-Color'
    body.data.materials.append(kit.textured(PET + '_coat', imgs['col'], imgs['nrm']))
    arm = armature()
    weigh(body, arm)
    # The lids and the mouth were left out of the skin's weights; what follows them is given to them one by one.
    for b in arm.data.bones:
        if b.name in ('lid.L', 'lid.R', 'jaw', 'corners', 'tongue1', 'tongue2'):
            b.use_deform = True
    trims = trimmings()
    extra = eyes_and_lids() + trims + [wet(next((ob for ob in trims if ob.name.startswith('bow')), None))]
    # The lids take their fur from the coat beside each eye and their line from its dark margin, the nose its own colour.
    uvs = np.empty(len(body.data.loops) * 2, dtype=np.float32); body.data.uv_layers.active.data.foreach_get('uv', uvs); uvs = uvs.reshape(-1, 2)
    lv = np.array([l.vertex_index for l in body.data.loops])
    co = kit.verts(body)
    skin = BVHTree.FromPolygons(co.tolist(), [tuple(p.vertices) for p in body.data.polygons])
    w, h = imgs['col'].size
    col = np.array(imgs['col'].pixels, dtype=np.float32).reshape(h, w, 4)[:, :, :3].sum(2)
    def coat_at(at):
        on, _, f, _ = skin.find_nearest(Vector(at))
        ls = list(body.data.polygons[f].loop_indices)[:3]
        return barycentric_transform(on, *[Vector(co[lv[i]]) for i in ls], *[Vector((*uvs[i], 0)) for i in ls])[:2]
    # Never beside a piece's edge, where the picture is empty.
    full = np.min([np.roll(col, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)], 0) > 0.02
    lit = np.array([col[y, x] if full[y, x] else np.nan for x, y in (uvs * (w, h)).astype(int) % (w, h)])
    def spot(at, pick, above=None):
        off = co[lv] - at
        near = np.nonzero((np.linalg.norm(off, axis=1) < MOD.EYE_R * 1.6) & (True if above is None else off @ above > MOD.EYE_R))[0]
        return uvs[near[pick(lit[near])]]
    for ob in extra:
        nl = len(ob.data.loops)
        if 'lash' in ob:
            c = np.array(ob['line'])
            if 'fur' in ob:
                at = np.array([coat_at(p) for p in np.array(ob['fur']).reshape(-1, 3)])
            else:
                at = spot(c, np.nanargmax, np.array(ob['up'])) + np.array(ob['flat']).reshape(-1, 2) * 2 / w
            uv = at[[l.vertex_index for l in ob.data.loops]].reshape(-1, 4, 2)
            # A face whose corners fall on two pieces of the picture takes one spot of it.
            torn = np.ptp(uv, axis=1).max(1) > 0.03
            uv[torn] = np.median(uv[~torn].reshape(-1, 2), 0)
            uv[np.array(ob['lash'], bool)] = spot(c, np.nanargmin)
            hidden = [skin.find_nearest(v.co) for v in ob.data.vertices]
            log('lid', 'torn', int(torn.sum()), 'open lid out of the head by', round(max((v.co - q[0]).dot(q[1]) for v, q in zip(ob.data.vertices, hidden)) * 1000, 2), 'mm')
        elif 'paint' in ob:
            uv = np.tile(uvs[np.argmin(np.linalg.norm(co[lv] - np.array(ob['paint']), axis=1))], (nl, 1))
        else:
            continue
        ob.data.uv_layers.active.data.foreach_set('uv', uv.astype(np.float32).ravel())
        ob.data.materials.append(body.data.materials[0])
    bpy.ops.object.select_all(action='DESELECT')
    for ob in extra:
        ob.select_set(True)
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    figure(body)
    open_mouth(body)
    log('rigged', len(body.data.vertices), 'vertices', len(body.data.polygons), 'faces', len(arm.data.bones), 'bones')
    return body, arm


def skin_table(body, arm):
    # The skin as the clips see it: rest positions and each vertex's four bones and weights, for posing it in numpy.
    names = [b.name for b in arm.data.bones]
    gi = {g.index: names.index(g.name) for g in body.vertex_groups if g.name in names}
    n = len(body.data.vertices)
    idx, wt = np.zeros((n, 4), np.int32), np.zeros((n, 4), np.float32)
    for v in body.data.vertices:
        gs = sorted(((g.weight, gi[g.group]) for g in v.groups if g.group in gi and g.weight > 0), reverse=True)[:4]
        tot = sum(w for w, _ in gs) or 1.0
        for k, (w, b) in enumerate(gs):
            idx[v.index, k], wt[v.index, k] = b, w / tot
    bones = arm.data.bones
    np.savez_compressed(f'{OUT}/{PET}_skin.npz', V=kit.verts(body), idx=idx, wt=wt, names=np.array(names),
                        parents=np.array([b.parent.name if b.parent else '' for b in bones]),
                        rest=np.array([np.array(b.matrix_local) for b in bones]), length=np.array([b.length for b in bones]))


def keyed(arm, name, frames, loops, sk):
    # One clip as an action on the skeleton: every bone that moves keyed on every frame (a loop gets its first frame
    # again at the end), as rotations, and the places of the hips and of a tongue that comes out.
    poses = [sk.pose(p)[1] for p, _ in frames]
    if loops and len(poses) > 1:
        poses.append(poses[0])
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    moving = [n for n in sk.names if any(not np.allclose(b[n], np.eye(4), atol=1e-6) for b in poses)]
    slid = {n for n in sk.names if n == 'hips' or any(np.abs(b[n][:3, 3]).max() > 1e-7 for b in poses)}
    last = {}
    for f, basis in enumerate(poses):
        for n in moving:
            pb = arm.pose.bones[n]
            q = motion.quat(basis[n][:3, :3])
            # The shorter way round from the frame before, so the page's blending never spins a bone.
            if n in last and np.dot(q, last[n]) < 0:
                q = -q
            last[n] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f + 1, group=n)
            if n in slid:
                pb.location = basis[n][:3, 3]
                pb.keyframe_insert('location', frame=f + 1, group=n)
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 1, act)
    arm.animation_data.action = None
    return set(moving)


def ground_table(B, frames):
    # Per frame: which paws are planted (a bit each, in clips.LEGS order), each paw's lowest skin and the lowest of
    # all, in millimetres above the floor; the page reads the first, the unit test all three.
    planted, paws, low = [], [], []
    for p, pl in frames:
        _, V = B.skinned(p)
        planted.append(sum(1 << i for i, l in enumerate(clips.LEGS) if pl.get(l)))
        paws.append([round(float(V[B.paw[l], 2].min()) * 1000, 2) for l in clips.LEGS])
        low.append(round(float(V[:, 2].min()) * 1000, 2))
    return {'planted': planted, 'paws': paws, 'low': low}


def compact(doc, rest):
    # Keeps only the accessors, views and bytes something still uses, numbered again. A view the exporter compressed
    # (meshopt) keeps its compressed bytes; its uncompressed fallback buffer holds no data, only a size.
    refs = []
    for m in doc['meshes']:
        for pr in m['primitives']:
            refs += list(pr['attributes'].values()) + [pr['indices']]
    refs += [s_['inverseBindMatrices'] for s_ in doc.get('skins', [])]
    refs += [i for a in doc['animations'] for s_ in a['samplers'] for i in (s_['input'], s_['output'])]
    acc_new = {o: i for i, o in enumerate(sorted(set(refs)))}
    views = sorted({doc['accessors'][o]['bufferView'] for o in acc_new} | {im['bufferView'] for im in doc.get('images', [])})
    view_new = {o: i for i, o in enumerate(views)}
    main, src = doc['buffers'][0], rest[8:]
    fallback = next((i for i, b_ in enumerate(doc['buffers']) if b_.get('extensions', {}).get('EXT_meshopt_compression', {}).get('fallback')), None)
    data, flat = bytearray(), 0
    out_views = []
    for o in views:
        v = dict(doc['bufferViews'][o])
        ext = v.get('extensions', {}).get('EXT_meshopt_compression')
        data += b'\0' * ((4 - len(data) % 4) % 4)
        if ext:
            ext = dict(ext)
            data_at = len(data)
            data += src[ext.get('byteOffset', 0):ext.get('byteOffset', 0) + ext['byteLength']]
            ext['buffer'], ext['byteOffset'] = 0, data_at
            v['extensions'] = {'EXT_meshopt_compression': ext}
            flat += (4 - flat % 4) % 4
            v['buffer'], v['byteOffset'] = 1, flat
            flat += v['byteLength']
        else:
            data_at = len(data)
            data += src[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
            v['buffer'], v['byteOffset'] = 0, data_at
        out_views.append(v)
    doc['bufferViews'] = out_views
    doc['accessors'] = [dict(doc['accessors'][o], bufferView=view_new[doc['accessors'][o]['bufferView']]) for o in sorted(acc_new)]
    for m in doc['meshes']:
        for pr in m['primitives']:
            pr['attributes'] = {k: acc_new[v] for k, v in pr['attributes'].items()}
            pr['indices'] = acc_new[pr['indices']]
    for sk_ in doc.get('skins', []):
        sk_['inverseBindMatrices'] = acc_new[sk_['inverseBindMatrices']]
    for a in doc['animations']:
        for s_ in a['samplers']:
            s_['input'], s_['output'] = acc_new[s_['input']], acc_new[s_['output']]
    for im in doc.get('images', []):
        im['bufferView'] = view_new[im['bufferView']]
    data += b'\0' * ((4 - len(data) % 4) % 4)
    main['byteLength'] = len(data)
    bufs = [main]
    if fallback is not None:
        bufs.append(dict(doc['buffers'][fallback], byteLength=flat))
    doc['buffers'] = bufs
    doc['_bin'] = bytes(data)


def finish_glb(path, extras, moving):
    # The exporter keys every bone of every clip; only what moves is kept (a missing track means the bone rests),
    # and the clips' tables go in as each animation's extras.
    b = open(path, 'rb').read()
    n = int.from_bytes(b[12:16], 'little')
    doc = json.loads(b[20:20 + n])
    rest = b[20 + n:]
    for a in doc['animations']:
        keep = []
        for c in a['channels']:
            node, path_ = doc['nodes'][c['target']['node']], c['target']['path']
            if path_ == 'scale' or (path_ == 'translation' and node['name'] not in ('hips', 'tongue1')) or node['name'] not in moving[a['name']]:
                continue
            keep.append(c)
        used = sorted({c['sampler'] for c in keep})
        remap = {s_: i for i, s_ in enumerate(used)}
        a['samplers'] = [a['samplers'][i] for i in used]
        a['channels'] = [dict(c, sampler=remap[c['sampler']]) for c in keep]
        if a['name'] in extras:
            a['extras'] = extras[a['name']]
    # The exporter gives every part a colour a point; only the inside of her mouth has any.
    for pr in (pr for m in doc['meshes'] for pr in m['primitives']):
        if doc['materials'][pr['material']]['name'] != 'mouth':
            pr['attributes'].pop('COLOR_0', None)
    compact(doc, rest)
    doc.setdefault('extras', {})['legs'] = clips.LEGS
    data = doc.pop('_bin')
    js = json.dumps(doc, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    chunk = len(data).to_bytes(4, 'little') + b'BIN\0' + data
    head = b[:8] + (12 + 8 + len(js) + len(chunk)).to_bytes(4, 'little')
    open(path, 'wb').write(head + len(js).to_bytes(4, 'little') + b'JSON' + js + chunk)


def export():
    kit.reset()
    bpy.ops.wm.open_mainfile(filepath=f'{OUT}/{PET}_rig.blend')
    arm = bpy.data.objects[PET + '_skeleton']
    body = bpy.data.objects[PET]
    body.data.name = PET
    body.data.validate()
    # The eye's picture lives only in memory (a saved blend keeps its size, not its pixels), so it is drawn again.
    bpy.data.images[PET + '_eye'].pixels.foreach_set(eye_picture().astype(np.float32).ravel())
    bpy.context.scene.render.fps = clips.FPS
    B = clips.Body(clips.Rig(f'{OUT}/{PET}_skin.npz'), clips.SPEC[PET])
    sk = B.sk
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    arm.animation_data_create()
    extras, moving, table = {}, {}, {}
    for name, (frames, loops) in clips.build_all(B).items():
        moving[name] = keyed(arm, name, frames, loops, sk)
        table[name] = ground_table(B, frames)
        extras[name] = dict(planted=table[name]['planted'], loop=loops, **clips.clip_info(B, name))
        log('clip', name, len(frames), 'frames')
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    os.makedirs(ASSETS, exist_ok=True)
    path = f'{ASSETS}/{PET}.glb'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_extras=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=True,
                              export_meshopt_compression_enable=True, export_def_bones=False, export_skins=True,
                              export_image_format='WEBP', export_image_quality=78, export_tangents=False,
                              export_yup=True, export_apply=False, export_cameras=False, export_lights=False)
    finish_glb(path, extras, moving)
    # The paws' and the skin's heights over the floor, frame by frame, for the unit test (test/unit/pets.test.mjs).
    with open(f'{ROOT}/blender/pets/{PET}_ground.json', 'w') as f:
        json.dump(table, f, separators=(',', ':'))
    log('exported', path, os.path.getsize(path) // 1024, 'KB')


if STEP in ('model', 'all'):
    model()
if STEP in ('rig', 'all'):
    body, arm = rig()
    skin_table(body, arm)
    bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{PET}_rig.blend', compress=True)
if STEP in ('export', 'all'):
    export()
