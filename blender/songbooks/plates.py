"""The first five scenes the paintings are made from, built and lit in Blender, and the tools all of them use (run by scenes.py)."""
import math
import os
import sys
import bpy
import numpy as np
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:]
DIR, WIDTH, WHICH = ARGS[0], int(ARGS[1]), ARGS[2:]
TAU = math.tau
QUIET = bool(os.environ.get('QUIET'))


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


def fresh(ratio, samples, lens, eye, at, view='AgX'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    gpu = False
    if not QUIET:
        p.compute_device_type = 'HIP'; p.refresh_devices()
        for d in p.devices: d.use = d.type == 'HIP'; gpu |= d.use
    S.cycles.device = 'GPU' if gpu and not QUIET else 'CPU'; S.render.threads_mode = 'FIXED'; S.render.threads = 4 if QUIET else 10
    S.cycles.samples = samples; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.sample_clamp_indirect = 6
    S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = WIDTH, int(WIDTH / ratio), 100
    S.view_settings.view_transform = view; S.world = bpy.data.worlds.new('w'); S.world.use_nodes = True
    cam = bpy.data.cameras.new('c'); cam.lens = lens; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 5000; o = bpy.data.objects.new('c', cam); S.collection.objects.link(o)
    o.location = eye; o.rotation_euler = (Vector(at) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); S.camera = o
    return S


def world(S, col, k):
    b = S.world.node_tree.nodes.get('Background') or S.world.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = lin(col); b.inputs[1].default_value = k
    out = S.world.node_tree.nodes.get('World Output') or S.world.node_tree.nodes.new('ShaderNodeOutputWorld'); S.world.node_tree.links.new(b.outputs[0], out.inputs[0])


def mat(name, col, rough=0.6, metal=0.0, bump=None, vary=None, emit=None, **more):
    """bump: (scale, strength); vary: (second colour, scale); emit: (colour, strength)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in more.items(): b.inputs[k.replace('_', ' ')].default_value = v
    if vary:
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = vary[1]; t.inputs['Detail'].default_value = 6; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.35; r.color_ramp.elements[1].position = 0.65
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = lin(col), lin(vary[0]); l.new(t.outputs['Fac'], r.inputs[0]); l.new(r.outputs[0], b.inputs['Base Color'])
    if bump:
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = bump[0]; t.inputs['Detail'].default_value = 5; u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump[1]; l.new(t.outputs['Fac'], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
    if emit: b.inputs['Emission Color'].default_value = lin(emit[0]); b.inputs['Emission Strength'].default_value = emit[1]
    return m


def mesh(name, v, f, m, flat=False):
    me = bpy.data.meshes.new(name); v = np.asarray(v, np.float32).reshape(-1, 3); f = np.asarray(f, np.int32); k = f.shape[1]
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, k, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(f), k, np.int32))
    me.update(); me.validate(); me.polygons.foreach_set('use_smooth', np.full(len(f), not flat)); me.materials.append(m); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o


def sheet(name, P, m, close_u=False, close_v=False, flat=False):
    """A surface from a grid of points [rows, columns, 3]."""
    P = np.asarray(P, np.float32); H, W = P.shape[:2]; i, j = np.meshgrid(np.arange(H if close_v else H - 1), np.arange(W if close_u else W - 1), indexing='ij'); q = lambda a, b: (a % H) * W + b % W
    return mesh(name, P, np.stack([q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j)], -1).reshape(-1, 4), m, flat)


def lathe(name, prof, m, at=(0, 0, 0), n=64, rot=None):
    t = np.linspace(0, TAU, n, endpoint=False); P = np.array([[(r * math.cos(a), r * math.sin(a), z) for a in t] for r, z in prof]); o = sheet(name, P, m, close_u=True); o.location = at
    if rot: o.rotation_euler = rot
    return o


def tube(name, pts, r, m, n=12):
    P = [Vector(p) for p in pts]; rows = []; up = Vector((0.13, 0.31, 0.94))
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = d.cross(up).normalized() if abs(d.dot(up)) < 0.98 else d.orthogonal().normalized(); b = a.cross(d).normalized(); up = b; R = r[i] if hasattr(r, '__len__') else r
        rows.append([p + (a * math.cos(t) + b * math.sin(t)) * R for t in np.linspace(0, TAU, n, endpoint=False)])
    return sheet(name, np.array([[tuple(q) for q in row] for row in rows]), m, close_u=True)


def box(name, a, b, m, bevel=0.0):
    (x0, y0, z0), (x1, y1, z1) = a, b; v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
    o = mesh(name, v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m, True)
    if bevel: k = o.modifiers.new('b', 'BEVEL'); k.width = bevel; k.segments = 3
    return o


def backdrop(name, y, w, h, z, strength=1.0, x=0):
    im = bpy.data.images.load(f'{DIR}/{name}.png'); m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
    t, e, o = n.new('ShaderNodeTexImage'), n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial'); t.image = im; e.inputs[1].default_value = strength; l.new(t.outputs[0], e.inputs[0]); l.new(e.outputs[0], o.inputs[0])
    b = mesh(name, [(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y, z + h), (x - w / 2, y, z + h)], [(0, 1, 2, 3)], m, True); u = b.data.uv_layers.new(); u.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); b.visible_shadow = False; return b


def lamp(kind, at, to, col, power, size=1.0, **more):
    d = bpy.data.lights.new('l', kind); d.color = lin(col)[:3]; d.energy = power
    if kind == 'AREA': d.size = size
    elif kind == 'SUN': d.angle = size
    else: d.shadow_soft_size = size
    for k, v in more.items(): setattr(d, k, v)
    o = bpy.data.objects.new('l', d); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.collection.objects.link(o); return o


def quads(name, at, d, s, w, m, rng, normal=None):
    """Leaves: a small bent blade at each point, `d` the way it points."""
    n = len(at); d = d / (np.linalg.norm(d, axis=1, keepdims=True) + 1e-6); r = rng.standard_normal((n, 3)); a = np.cross(d, r); a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-6; s = np.asarray(s).reshape(-1, 1) * np.ones((n, 1))
    c = np.cross(d, a); v = np.stack([at, at + d * s * 0.5 + a * s * w + c * s * 0.12, at + d * s, at + d * s * 0.5 - a * s * w + c * s * 0.12], 1).reshape(-1, 3); i = np.arange(n)[:, None] * 4
    return mesh(name, v, np.concatenate([i, i + 1, i + 2, i + 3], 1), m)


def tree(at, height, seed, bark, leaf, leaves=26000, size=0.16, spread=0.62, depth=6, lean=(0, 0), droop=0.0, thick=0.045, narrow=0.36):
    rng = np.random.default_rng(seed); tips, dirs = [], []
    def grow(p, d, L, r, k):
        n = 6; pts, rad = [p.copy()], [r]
        for i in range(n):
            d = d + rng.standard_normal(3) * 0.13 + np.array([0, 0, 0.05 - droop * (depth - k) / depth]); d /= np.linalg.norm(d); p = p + d * L / n; pts.append(p.copy()); rad.append(r * (1 - 0.34 * (i + 1) / n))
            if k <= 2: tips.append(p.copy()); dirs.append(d.copy())
        if r > height * 0.0012: tube('branch', pts, rad, bark, 8 if k > 2 else 5)
        if k == 0: return
        for j in range(3 if rng.random() < 0.62 else 2):
            a = rng.random(3) - 0.5; a -= d * a.dot(d); a /= np.linalg.norm(a) + 1e-6; e = d * (1 - spread * 0.55) + a * spread * (0.8 + 0.5 * rng.random()); grow(p, e / np.linalg.norm(e), L * (0.70 + 0.16 * rng.random()), rad[-1] * 0.72, k - 1)
    grow(np.array(at, float), np.array([lean[0], lean[1], 1.0]), height * 0.27, height * thick, depth)
    T, D = np.array(tips), np.array(dirs); i = rng.integers(len(T), size=leaves); P = T[i] + rng.standard_normal((leaves, 3)) * height * 0.028
    quads('leaves', P, D[i] * 0.5 + rng.standard_normal((leaves, 3)) + np.array([0, 0, -droop * 9]), size * (0.6 + 0.8 * rng.random(leaves)), narrow, leaf, rng); return T


def leafy(name, col, second, light=0.5):
    m = mat(name, col, 0.5, vary=(second, 1.3)); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 0.0; b.inputs['Subsurface Weight'].default_value = 0.0
    n, l = m.node_tree.nodes, m.node_tree.links; t, x = n.new('ShaderNodeBsdfTranslucent'), n.new('ShaderNodeMixShader'); x.inputs[0].default_value = light; t.inputs[0].default_value = lin(second); l.new(b.outputs[0], x.inputs[1]); l.new(t.outputs[0], x.inputs[2]); l.new(x.outputs[0], n['Material Output'].inputs[0]); return m


def water(col, scale, strength, rough=0.03, stretch=3.0, size=900):
    m = bpy.data.materials.new('water'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough; b.inputs['IOR'].default_value = 1.33; b.inputs['Specular IOR Level'].default_value = 0.8
    c, p = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = (1, stretch, 1); l.new(c.outputs['Object'], p.inputs[0]); last = None
    for s, k in ((scale, 1.0), (scale * 3.7, 0.34), (scale * 0.22, 1.7)):
        t, u = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump'); t.inputs['Scale'].default_value = s; t.inputs['Detail'].default_value = 3; u.inputs['Strength'].default_value = strength * k; u.inputs['Distance'].default_value = 0.12 / s ** 0.5; l.new(p.outputs[0], t.inputs[0]); l.new(t.outputs[0], u.inputs['Height'])
        if last: l.new(last.outputs[0], u.inputs['Normal'])
        last = u
    l.new(last.outputs[0], b.inputs['Normal']); return mesh('water', [(-size, -50, 0), (size, -50, 0), (size, size, 0), (-size, size, 0)], [(0, 1, 2, 3)], m, True)


def ridge(y, x0, x1, base, high, seed, m, rough=1.0, trees=0.0):
    r = np.random.default_rng(seed); n = 900; x = np.linspace(x0, x1, n); h = sum(np.sin(x / (x1 - x0) * TAU * f + r.random() * 9) * a for f, a in ((1.1, .5), (2.3, .3), (5.1, .13), (11, .06 * rough))); h = base + high * (h * 0.5 + 0.5).clip(0.05)
    if trees: k = np.convolve(r.random(n), np.ones(3) / 3, 'same'); h += trees * (k + (r.random(n) > 0.8) * 0.8 * r.random(n))
    v = np.concatenate([np.stack([x, np.full(n, y), np.full(n, -1)], 1), np.stack([x, np.full(n, y), h], 1)]); i = np.arange(n - 1)[:, None]; return mesh('ridge', v, np.concatenate([i, i + 1, i + 1 + n, i + n], 1), m, True)


def flat(col, k=1.0):
    m = bpy.data.materials.new('flat'); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); e, o = n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value = lin(col); e.inputs[1].default_value = k; m.node_tree.links.new(e.outputs[0], o.inputs[0]); return m


def boat(at, turn, k, wood, dark):
    P = []
    for t in np.linspace(-1, 1, 41):
        w = 0.52 * (1 - abs(t) ** 2.6) ** 0.75 + 0.012; z = 0.42 + 0.34 * abs(t) ** 2.4; d = 0.40 * (1 - abs(t) ** 4); P.append([(math.sin(a) * w * (abs(math.cos(a)) ** 0.35 if abs(a) > 0.9 else 1) if abs(a) < 1.2 else math.copysign(w, a), t * 2.1, z - d * max(0, math.cos(a)) ** 0.7) for a in np.linspace(-math.pi / 2, math.pi / 2, 21)])
    o = sheet('hull', P, wood); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.05; parts = [o]
    P = np.array(P); parts += [tube('rail', P[:, 0], 0.035, dark, 8), tube('rail', P[:, -1], 0.035, dark, 8)] + [box('seat', (-0.46 * q, y - 0.13, 0.34), (0.46 * q, y + 0.13, 0.38), dark) for y, q in ((-0.9, .9), (0.1, 1), (1.05, .85))] + [tube('oar', [(0.2, -1.3, 0.45), (0.56, 0.3, 0.5), (1.1, 2.3, 0.05)], 0.025, dark, 6)]
    M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(k, 4)
    for q in parts: q.matrix_world = M


def clair(ratio):
    S = fresh(ratio, 160, 34, (0, 0, 2.1), (0.4, 40, 7.2)); world(S, '#16305a', 0.32)
    backdrop('night_moon', 420, 420, 420, -70, 1.15, x=26); mx, mz = 26 + 420 * 0.05, -70 + 420 * 0.64
    lathe('moon', [(0, 0), (20.5, 0)], flat('#fff8e8', 46), (mx, 418, mz), rot=(math.pi / 2, 0, 0)).visible_camera = False
    lamp('SUN', (mx, 418, mz), (0, 0, 0), '#cfe4ff', 2.6, 0.02); lamp('AREA', (-9, -3, 9), (-3, 12, 4), '#5f8fd0', 900, 6); water('#061a2b', 1.5, 0.62, 0.06, 2.4)
    ridge(330, -300, 300, 9, 34, 3, flat('#39617c', 0.55)); ridge(210, -240, 240, 3, 17, 7, flat('#1c3a55', 0.5), trees=3.0); ridge(120, -130, 20, -6, 11, 12, flat('#0b1c30', 0.42), trees=2.6)
    boat((0.2, 12.0, -0.12), 1.05, 1.0, mat('wood', '#4b3a34', 0.5, bump=(9, 0.3)), mat('rim', '#8f8378', 0.5))
    bark, leaf = mat('bark', '#1d2023', 0.8, bump=(16, 0.6)), leafy('leaf', '#2c5148', '#7fb7a4', 0.6)
    tree((-4.9, 12.5, -0.4), 13.5, 31, bark, leaf, 21000, 0.25, 0.74, 6, (0.10, 0), 0.10, 0.030, 0.13)
    rng = np.random.default_rng(6); n = 2600; x = np.where(rng.random(n) < 0.7, -4.6 + rng.standard_normal(n) * 1.3, 4.3 + rng.standard_normal(n) * 0.8); y = 7.6 + rng.random(n) * 2.6; keep = (x < -2.1) | (x > 2.9); x, y = x[keep], y[keep]
    at = np.stack([x, y, np.full(len(x), -0.1)], 1); quads('reeds', at, np.stack([rng.standard_normal(len(x)) * 0.2 + 0.1, rng.standard_normal(len(x)) * 0.1, np.ones(len(x))], 1), 0.8 + rng.random(len(x)) * 1.2, 0.016, leafy('reed', '#16281f', '#3f6a58', 0.4), rng)
    for i in range(26): X = -4.4 + rng.standard_normal() * 0.9; Y = 7.7 + rng.random() * 2; z = 1.2 + rng.random() * 0.8; tube('stem', [(X, Y, 0), (X + 0.06, Y, z)], 0.008, bark, 4); tube('head', [(X + 0.06, Y, z), (X + 0.07, Y, z + 0.18)], 0.026, bark, 6)
    return S


def daylight(ratio):
    S = fresh(ratio, 128, 38, (0, 0, 1.5), (0.0, 40, 6.6)); world(S, '#b9cfe0', 0.55); backdrop('daybreak', 700, 800, 706, -178, 1.35, x=40)
    lamp('SUN', (18, 300, 76), (0, 0, 0), '#ffe0bd', 5.0, 0.03); lamp('SUN', (30, -60, 60), (0, 0, 0), '#bcd6f0', 0.35, 0.5)
    n = 260; xs, ys = np.meshgrid(np.linspace(-60, 60, n), np.linspace(-2, 150, n)); hill = lambda x, y: 3.6 * np.exp(-((x - 3.2) / 15) ** 2 - ((y - 32) / 17) ** 2) + 0.35 * np.sin(x * 0.21 + 1) * np.cos(y * 0.15) - 0.02 * (y - 40).clip(0)
    sheet('land', np.stack([xs, ys, hill(xs, ys)], -1), mat('earth', '#5c6b3a', 0.95, vary=('#93893f', 0.25)))
    for y, b, h, s, c, k in ((560, 0, 74, 3, '#cdb6b4', 0.95), (430, -4, 56, 8, '#a9a5b4', 0.85), (300, -9, 40, 15, '#7f8f9f', 0.72), (190, -10, 24, 21, '#5b7580', 0.6)): ridge(y, -500, 500, b, h, s, flat(c, k), trees=1.6 if y < 300 else 0)
    rng = np.random.default_rng(2); m = 150000; y = 2.2 + rng.random(m) ** 1.9 * 60; x = (rng.random(m) - 0.5) * (4 + y * 0.95); way = np.abs(x - (0.9 * np.sin(y * 0.16) + 0.05 * y)) > 0.18 + 0.012 * y; x, y = x[way], y[way]; k = len(x)
    at = np.stack([x, y, hill(x, y)], 1); g = 0.16 + 0.26 * rng.random(k) + 0.004 * y; half = k // 2
    for name, a, b, s in (('g1', '#3f6b3a', '#a9c46a', slice(0, half)), ('g2', '#5c8445', '#dfe0a0', slice(half, k))): quads(name, at[s], np.stack([rng.standard_normal(half if s.start == 0 else k - half) * 0.35 + 0.22, rng.standard_normal(half if s.start == 0 else k - half) * 0.3, np.ones(half if s.start == 0 else k - half)], 1), g[s], 0.035, leafy(name, a, b, 0.55), rng)
    f = 1500; y = 2.6 + rng.random(f) ** 1.6 * 24; x = (rng.random(f) - 0.5) * (3 + y); at = np.stack([x, y, hill(x, y) + 0.2 + rng.random(f) * 0.16], 1)
    for c, d, i in (('#e9e4ee', '#ffffff', 0), ('#c78aa6', '#f3b6c8', 1), ('#7b86c9', '#aab6f0', 2)): p = np.repeat(at[i::3], 5, 0); quads('bloom', p, rng.standard_normal(p.shape) * [1, 1, .4] + [0, 0, .5], 0.055, 0.42, leafy('bloom', c, d, 0.5), rng)
    tree((3.4, 32, 3.45), 11.5, 23, mat('bark', '#3b302b', 0.9, bump=(8, 0.7)), leafy('leaf', '#35582c', '#c3cf62', 0.6), 46000, 0.34, 0.74, 6, (-0.1, 0), 0.0, 0.042, 0.3)
    return S


def arch_line(w, h, n=24):
    """Half width w, height h: a Persian four-centred arch from the left foot to the right."""
    t = np.linspace(0, 1, n); s = h - w * 1.12; x = w * (1 - t ** 2.15) ** 0.62; z = s + (h - s) * (0.80 * np.sin(t * math.pi / 2) ** 0.9 + 0.20 * t ** 3); half = np.stack([x, z], 1)
    return np.concatenate([[(-w, 0)], half * [-1, 1], half[::-1][1:], [(w, 0)]])


def front(name, y, x0, x1, z0, z1, arches, m, deep=0.5):
    """A wall with arches cut through it: [(centre, half width, height)]."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = deep / 2
    for pts in [[(x0, z0), (x1, z0), (x1, z1), (x0, z1)]] + [[(cx + p[0], z0 + 0.02 + p[1]) for p in arch_line(w, h)] for cx, w, h in arches]:
        s = c.splines.new('POLY'); s.points.add(len(pts) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, pts): q.co = (p[0], p[1], 0, 1)
    o = bpy.data.objects.new(name, c); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y + deep / 2, 0); c.materials.append(m); bpy.context.scene.collection.objects.link(o); return o


def golden(ratio):
    S = fresh(ratio, 192, 33, (0, -1.5, 2.7), (0.0, 30, 6.1)); world(S, '#2b3a78', 0.4); backdrop('stars', 300, 300, 282, -34, 1.0)
    lamp('SUN', (80, 200, 160), (0, 0, 0), '#b9c8ff', 0.7, 0.03); lamp('AREA', (-10, -6, 14), (0, 18, 1), '#8fa4ff', 900, 9)
    stone, blue, rim = mat('stone', '#d6ccd0', 0.6, bump=(5, 0.15), vary=('#b7acba', 0.7)), mat('tile', '#2b8fa3', 0.3, vary=('#2f5cb4', 2.2)), mat('rim', '#d9d6dc', 0.35)
    Y, z = 30, 0.9; box('base', (-9.4, Y - 1.6, 0), (9.4, Y + 9, z), stone, 0.06); arches = [(0, 1.85, 5.4), (-4.3, 1.2, 3.7), (4.3, 1.2, 3.7), (-7.35, 0.95, 3.0), (7.35, 0.95, 3.0)]
    front('wall', Y, -8.8, 8.8, z, z + 5.5, [(0, 1.85, 5.0)] + arches[1:], stone); front('tall', Y - 0.35, -2.9, 2.9, z, z + 6.9, [(0, 1.85, 5.4)], blue, 0.5); box('back', (-8.8, Y + 5, z), (8.8, Y + 5.3, z + 6), mat('in', '#c98f86', 0.8))
    for cx, w, h in arches:
        L = arch_line(w + 0.07, h + 0.06); tube('trim', [(cx + p[0], Y - (0.64 if cx == 0 else 0.3), z + p[1]) for p in L], 0.07, rim, 8)
        if cx: L = arch_line(w * 0.0 + 0.55 * w, h * 0.5)
    for k in (-3.05, 3.05): tube('post', [(k, Y - 0.5, z), (k, Y - 0.5, z + 7.0)], 0.13, rim, 14)
    box('roof', (-9.2, Y - 0.6, z + 5.5), (9.2, Y + 6, z + 5.75), rim, 0.03); box('roof2', (-3.4, Y - 0.9, z + 6.9), (3.4, Y + 1, z + 7.12), rim, 0.03)
    up = z + 7.1; front('kiosk', Y + 0.6, -2.5, 2.5, up, up + 2.5, [(q, 0.55, 1.75) for q in (-1.55, 0, 1.55)], blue, 0.3); box('kback', (-2.4, Y + 2.2, up), (2.4, Y + 2.3, up + 2.4), mat('in2', '#c98f86', 0.8)); box('eave', (-3.0, Y - 0.2, up + 2.5), (3.0, Y + 3, up + 2.68), rim, 0.03); lamp('POINT', (0, Y + 1.5, up + 1.1), (0, 0, 0), '#ffb79a', 120, 0.3)
    sheet('hip', [[(q * 3.0 * k, Y + 1.4 + r * 1.6 * k, up + 2.68 + h) for q, r in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))] for k, h in ((1, 0), (0.55, 0.62), (0.16, 1.35), (0.02, 1.5))], blue, flat=True)
    front('inner', Y + 4.6, -8.8, 8.8, z, z + 5.6, [(0, 1.0, 3.3), (-1.9, 0.55, 2.2), (1.9, 0.55, 2.2), (-4.3, 0.7, 2.4), (4.3, 0.7, 2.4), (-7.3, 0.6, 2.2), (7.3, 0.6, 2.2)], mat('inwall', '#d9b2a6', 0.7), 0.3)
    for x in (0, -4.3, 4.3): tube('chain', [(x, Y + 1.5, z + 5.4), (x, Y + 1.5, z + (4.2 if x == 0 else 3.1))], 0.02, rim, 6); lathe('lamp', [(0.02, 0.5), (0.16, 0.42), (0.27, 0.2), (0.2, 0.02), (0.04, -0.06)], flat('#ffd9c4', 9), (x, Y + 1.5, z + (3.7 if x == 0 else 2.6)), 20)
    for x, p in ((0, 520), (-4.3, 210), (4.3, 210), (-7.4, 120), (7.4, 120)): lamp('POINT', (x, Y + 2.6, z + 2.4), (0, 0, 0), '#ffb79a', p, 0.5)
    # The pool, its stone edge, the walks and the lamps along them.
    water('#04142c', 1.1, 0.16, 0.02, 1.6, 200); garden = mat('lawn', '#1c3b2c', 0.95, vary=('#2f5a3a', 0.8)); walk = mat('walk', '#8f8794', 0.7, bump=(3, 0.2), vary=('#6f6a7c', 1.2))
    for s in (-1, 1):
        a, b = sorted((s * 2.35, s * 2.75)); box('edge', (a, 1, -0.3), (b, Y - 1.6, 0.26), rim, 0.03); a, b = sorted((s * 2.75, s * 4.6)); box('walk', (a, -3, -0.3), (b, Y - 1.6, 0.16), walk); a, b = sorted((s * 4.6, s * 40)); box('lawn', (a, -3, -0.3), (b, 60, 0.2), garden)
    rng = np.random.default_rng(5); cyp, cyp2, bark = leafy('cyp', '#16352f', '#2f6a58', 0.25), leafy('shrub', '#24513a', '#5c9a6a', 0.35), mat('bark', '#2b2422', 0.9)
    for s in (-1, 1):
        for i, y in enumerate((9.5, 14.5, 19.5, 24.5)):
            h = 7.6 + rng.random() * 1.2; n = 9000; t = rng.random(n) ** 0.8; a = rng.random(n) * TAU; R = 0.86 * np.sin(np.minimum(t * 1.0 + 0.05, 1) ** 0.62 * math.pi) ** 0.85 * (0.75 + 0.3 * rng.random(n)) * (0.9 + 0.12 * np.sin(a * 3 + t * 14)); x = s * 6.1
            quads('cypress', np.stack([x + np.cos(a) * R, y + np.sin(a) * R, 0.35 + t * h], 1), np.stack([np.cos(a) * 0.35, np.sin(a) * 0.35, np.ones(n)], 1), 0.34, 0.2, cyp, rng); tube('trunk', [(x, y, 0), (x, y, h * 0.9)], [0.2, 0.03], bark)
        for y in np.arange(4.5, 28, 1.15):
            n = 700; c = np.array([s * (5.0 + rng.random() * 0.3), y, 0.5]); d = rng.standard_normal((n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); quads('shrub', c + d * [0.42, 0.5, 0.42] * rng.random((n, 1)) ** 0.3, d, 0.16, 0.34, cyp2, rng)
            f = 26; d = rng.standard_normal((f, 3)); d[:, 2] = np.abs(d[:, 2]); d /= np.linalg.norm(d, axis=1, keepdims=True); p = np.repeat(c + d * [0.45, 0.52, 0.47], 6, 0); quads('rose', p, np.repeat(d, 6, 0) + rng.standard_normal(p.shape) * 0.8, 0.1, 0.5, leafy('rose', ('#b8436a', '#e9d6de', '#d97a8e')[int(rng.integers(3))], '#ffd0d8', 0.4), rng)
        for y in np.arange(3.5, 28, 3.5): lathe('lantern', [(0.0, 0), (0.09, 0.0), (0.12, 0.12), (0.09, 0.28), (0.02, 0.36)], flat('#ffcab0', 16), (s * 2.55, y, 0.27), 12); lamp('POINT', (s * 2.55, y, 0.5), (0, 0, 0), '#ffb497', 9, 0.12)
    return S


def fish(at, turn, k, body, fin, dark, white, roll=0.0):
    """A goldfish that reads from its side: a deep body, a tail in two lobes, one fin on its back, a round eye."""
    high = lambda u: 0.29 * math.sin(math.pi * min(1, u * 0.97 + 0.012) ** 0.72) ** 0.72 + 0.03 * u; P = []
    P.append(sheet('fish', [[(u - 0.5, math.sin(a) * high(u) * 0.55, math.cos(a) * high(u) * (1.0 if math.cos(a) > 0 else 1.1)) for a in np.linspace(0, TAU, 28, endpoint=False)] for u in np.linspace(0, 1, 40)], body, close_u=True))
    q = np.linspace(-1, 1, 41); P.append(sheet('tail', [[(0.44 + r * (0.30 + 0.26 * abs(v) ** 1.4) * math.cos(v * 1.02), 0.03 * math.sin(v * 5) * r, r * (0.30 + 0.30 * abs(v) ** 1.4) * math.sin(v * 1.02) * 1.15) for v in q] for r in np.linspace(0, 1, 10)], fin))
    x = np.linspace(-0.16, 0.26, 24); t = (x + 0.16) / 0.42; P.append(sheet('back', [[(a + 0.10 * r, 0, high(a + 0.5) * 0.93 + r * 0.17 * math.sin(math.pi * min(1, b * 0.9 + 0.12)) ** 0.7) for a, b in zip(x, t)] for r in np.linspace(0, 1, 6)], fin))
    for x0, d, l in ((-0.12, 0.20, 0.15), (0.18, 0.15, 0.12)): P.append(sheet('under', [[(x0 + l * v + (0.14 + 0.05 * v) * r, 0.02 * math.sin(v * 6) * r, -high(x0 + l * v + 0.5) * 1.02 - r * d * math.sin(math.pi * (0.22 + 0.68 * v)) ** 0.8) for v in np.linspace(0, 1, 16)] for r in np.linspace(0, 1, 8)], fin))
    for s in (-1, 1):
        side = lambda u, z: s * high(u) * 0.55 * math.sqrt(max(0.0, 1 - (z / high(u)) ** 2))
        for m, r, lift in ((white, 0.058, 0.0), (dark, 0.037, 0.032)): P.append(lathe('eye', [(r * math.sin(v), r * math.cos(v)) for v in np.linspace(0, math.pi, 14)], m, (-0.355, side(0.145, 0.05) + s * lift, 0.05), 24))
        P.append(tube('gill', [(-0.235 + 0.045 * math.cos(v), side(0.265 + 0.045 * math.cos(v), 0.15 * math.sin(v)) + s * 0.003, 0.15 * math.sin(v)) for v in np.linspace(-1.2, 1.2, 20)], 0.009, fin, 8))
        lobe = lambda v: 0.22 * (0.86 + 0.14 * math.sin(math.pi * (v - 0.05))); P.append(sheet('hand', [[(-0.12 + r * lobe(v) * math.cos(v), side(0.4, -0.06) + s * (0.004 + r * 0.06), -0.05 - r * lobe(v) * math.sin(v)) for v in np.linspace(0.05, 1.05, 14)] for r in np.linspace(0, 1, 8)], fin))
    M = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Scale(k, 4)
    for o in P: o.matrix_world = M @ Matrix.Translation(o.location)


def mind(ratio):
    """A portrait of a gentleman whose head is a bowl with a goldfish in it."""
    S = fresh(ratio, 420, 70, (0, -3.0, 0.20), (0, 0, 0.10)); world(S, '#41525c', 0.10); S.cycles.max_bounces = 24; S.cycles.transmission_bounces = 20; S.cycles.transparent_max_bounces = 20; S.cycles.caustics_refractive = True; S.cycles.sample_clamp_indirect = 4
    wall = mat('wall', '#33483f', 0.95, vary=('#5d6b52', 1.5)); mesh('wall', [(-6, 1.7, -4), (6, 1.7, -4), (6, 1.7, 6), (-6, 1.7, 6)], [(0, 1, 2, 3)], wall)
    lamp('AREA', (-1.9, -1.9, 1.9), (0, 0, 0.2), '#fff0da', 190, 0.8); lamp('AREA', (2.2, 0.6, 1.1), (0, 0, 0.3), '#8fc4e6', 90, 0.5); lamp('SPOT', (0.6, -0.4, 1.9), (0.35, 1.7, 0.35), '#ffe6c4', 210, 0.5, spot_size=1.3, spot_blend=1.0)
    # The body: half its width and depth at each height, squared shoulders to the neck.
    zs = np.linspace(-0.95, 0.02, 60); wid = np.interp(zs, [-0.95, -0.55, -0.3, -0.16, -0.09, -0.045, -0.02, 0.02], [0.60, 0.585, 0.56, 0.50, 0.40, 0.24, 0.135, 0.115]); dep = np.interp(zs, [-0.95, -0.4, -0.15, -0.04, 0.02], [0.32, 0.30, 0.235, 0.14, 0.115]); wid = np.convolve(np.pad(wid, 2, 'edge'), np.ones(5) / 5, 'valid'); E = 2.35
    def skin(x, z, lift=0.0):
        w, d = np.interp(z, zs, wid) + lift, np.interp(z, zs, dep) + lift; return -d * (1 - np.clip(np.abs(x) / w, 0, 0.999) ** E) ** (1 / E)
    suit = mat('suit', '#1c2536', 0.85, bump=(260, 0.35), vary=('#232d42', 40), Sheen_Weight=0.5); shirt = mat('shirt', '#ece7dc', 0.8, bump=(300, 0.1)); tie = mat('tie', '#7c2130', 0.45, vary=('#5c1626', 60), Sheen_Weight=0.4)
    a = np.linspace(0, TAU, 96, endpoint=False); sg = lambda v, e: np.sign(v) * np.abs(v) ** (2 / e); body = np.stack([np.stack([w * sg(np.cos(a), E), d * sg(np.sin(a), E), np.full(96, z)], 1) for z, w, d in zip(zs, wid, dep)]); body[..., 1] += 0.006 * np.sin(body[..., 0] * 22 + body[..., 2] * 9) * (body[..., 2] < -0.1); sheet('body', body, suit, close_u=True)
    def cloth(poly_l, poly_r, m, lift, n=30, thick=0.008):
        """A piece of cloth on the body, between a left edge and a right edge given from the top down as (x, z)."""
        t = np.linspace(0, 1, n); f = lambda p: np.stack([np.interp(t, np.linspace(0, 1, len(p)), [q[k] for q in p]) for k in (0, 1)], 1); L, R = f(poly_l), f(poly_r); u = np.linspace(0, 1, 16)[None, :, None]; Q = L[:, None] * (1 - u) + R[:, None] * u
        o = sheet('cloth', np.stack([Q[..., 0], skin(Q[..., 0], Q[..., 1], lift), Q[..., 1]], -1), m); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = thick; b = o.modifiers.new('b', 'SUBSURF'); b.levels = b.render_levels = 1; return o
    cloth([(-0.115, 0.0), (-0.12, -0.12), (-0.07, -0.42), (-0.01, -0.62)], [(0.115, 0.0), (0.12, -0.12), (0.07, -0.42), (0.01, -0.62)], shirt, 0.006)
    for s in (-1, 1):
        cloth([(s * 0.10, 0.035), (s * 0.165, -0.10), (s * 0.12, -0.36), (s * 0.02, -0.66)], [(s * 0.155, 0.0), (s * 0.30, -0.20), (s * 0.235, -0.36), (s * 0.03, -0.70)], suit, 0.017, thick=0.012); cloth([(s * 0.105, 0.035), (s * 0.15, -0.03), (s * 0.19, -0.115)], [(s * 0.17, 0.012), (s * 0.24, -0.075), (s * 0.285, -0.135)], suit, 0.026, thick=0.012)
        cloth([(s * 0.012, 0.028), (s * 0.02, -0.005), (s * 0.062, -0.088)], [(s * 0.108, 0.045), (s * 0.128, 0.0), (s * 0.132, -0.038)], shirt, 0.024, thick=0.008)
    cloth([(-0.026, 0.006), (-0.034, -0.02), (-0.02, -0.052)], [(0.026, 0.006), (0.034, -0.02), (0.02, -0.052)], tie, 0.034, thick=0.02); cloth([(-0.018, -0.05), (-0.036, -0.25), (-0.05, -0.62)], [(0.018, -0.05), (0.036, -0.25), (0.05, -0.62)], tie, 0.02, thick=0.012)
    cloth([(0.235, -0.30), (0.262, -0.285), (0.29, -0.30), (0.33, -0.292)], [(0.232, -0.345), (0.262, -0.345), (0.30, -0.345), (0.335, -0.345)], shirt, 0.012, thick=0.006)
    # The bowl, the water in it, stones, weed and one goldfish. Water that bends light less keeps the fish's shape.
    glass = mat('glass', '#ffffff', 0.0, Transmission_Weight=1.0, IOR=1.45); wat = mat('wat', '#dff2f4', 0.0, Transmission_Weight=1.0, IOR=1.12); C, R = 0.255, 0.262
    ang = np.linspace(-math.pi / 2, 0.98, 60); out = [(max(0.0005, R * math.cos(q)), R * math.sin(q)) for q in ang]; out += [(out[-1][0] + 0.012, out[-1][1] + 0.012), (out[-1][0] + 0.012, out[-1][1] + 0.022), (out[-1][0] - 0.002, out[-1][1] + 0.022)]; inn = [(max(0.0005, (R - 0.008) * math.cos(q)), (R - 0.008) * math.sin(q)) for q in ang[::-1]]; lathe('bowl', out + inn, glass, (0, 0, C), 128)
    top = 0.62; q = np.linspace(-math.pi / 2, top, 50); lathe('water', [(max(0.0005, (R - 0.0085) * math.cos(v)), (R - 0.0085) * math.sin(v)) for v in q] + [((R - 0.0085) * math.cos(top) * f, (R - 0.0085) * math.sin(top)) for f in (0.6, 0.2, 0.001)], wat, (0, 0, C), 128)
    red, fin, dark, white = mat('red', '#ea5012', 0.35, vary=('#ff7a2a', 3), Coat_Weight=0.4), mat('fin', '#ff8f4a', 0.45), mat('dark', '#0a0a0c', 0.15), mat('white', '#f6f1e6', 0.4)
    fish((-0.030, -0.02, C - 0.008), 0.0, 0.225, red, fin, dark, white, 0.05)
    rng = np.random.default_rng(4)
    for i in range(330): r = 0.155 * math.sqrt(rng.random()); b = rng.random() * TAU; s = 0.009 + rng.random() * 0.008; z = C - math.sqrt(max(0, (R - 0.02) ** 2 - r * r)) + rng.random() * 0.014 + 0.004; lathe('stone', [(0.0002, s), (s * 0.8, s * 0.5), (s, 0), (s * 0.8, -s * 0.5), (0.0002, -s)], mat('st%d' % i, ('#8e9aa0', '#5d7076', '#c8c2b4', '#a0786a')[i % 4], 0.5), (r * math.cos(b), r * math.sin(b), z), 8)
    weed = leafy('weed', '#2c6b46', '#7fbf6a', 0.4)
    for i in range(9): x, y = 0.145 + rng.standard_normal() * 0.022, 0.09 + rng.standard_normal() * 0.03; h = 0.15 + rng.random() * 0.13; L = np.array([(x + 0.014 * math.sin(v * 7 + i), y, C - 0.2 + v * h) for v in np.linspace(0, 1, 26)]); quads('weed', np.repeat(L, 3, 0), rng.standard_normal((78, 3)) + [0, 0, 0.8], 0.032, 0.2, weed, rng)
    return S


def hotline(ratio):
    S = fresh(ratio, 256, 62, (0.34, -1.10, 0.44), (0.012, 0.02, 0.150)); world(S, '#3a1a52', 0.12); backdrop('city', 1.9, 2.5, 2.17, -0.62, 1.0, x=-0.35)
    lamp('AREA', (-0.75, -0.35, 0.85), (0, 0, 0.1), '#ff5f9e', 26, 0.42); lamp('AREA', (0.9, 0.35, 0.6), (0, 0, 0.1), '#5fc6ff', 16, 0.35); lamp('AREA', (0.1, -1.4, 1.1), (0, 0, 0.1), '#ffe0d6', 7, 0.7)
    red, chrome, white, ink = mat('body', '#c41f49', 0.16, Coat_Weight=1.0, Coat_Roughness=0.04), mat('chrome', '#d9dce2', 0.14, 1.0), mat('face', '#f3ece6', 0.35), mat('ink', '#1c1622', 0.4); table = mat('table', '#2a1420', 0.22, bump=(3, 0.04), vary=('#3b1d2a', 5), Coat_Weight=0.4)
    lathe('table', [(0.001, -0.03), (0.50, -0.03), (0.515, -0.018), (0.515, -0.008), (0.50, 0), (0.001, 0)], table, (0, 0.05, 0), 128)
    # The body: rounded outlines from the foot to the cradle, leaning back as they rise.
    def outline(w, d, cy, z, e): t = np.linspace(0, TAU, 72, endpoint=False); s = lambda v: np.sign(v) * np.abs(v) ** (2 / e); return np.stack([w * s(np.cos(t)), cy + d * s(np.sin(t)), np.full(72, z)], 1)
    prof = [(0.002, 0.002, 0, .004), (0.112, 0.116, 0, .004), (0.121, 0.125, 0, .010), (0.122, 0.126, 0, .020), (0.116, 0.119, .003, .030), (0.108, 0.106, .010, .046), (0.098, 0.090, .022, .066), (0.088, 0.073, .035, .088), (0.079, 0.056, .046, .108), (0.073, 0.044, .053, .122), (0.068, 0.036, .056, .130), (0.060, 0.028, .057, .134), (0.002, 0.002, .057, .135)]
    b = sheet('phone', [outline(w, d, c, z, 3.6) for w, d, c, z in prof], red, close_u=True); m = b.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 3
    # The dial lies on the sloping front.
    slope = math.atan2(0.108 - 0.030, (0.046 - 0.056) - (0.003 - 0.119)); D = Matrix.Translation((0, -0.0585, 0.077)) @ Matrix.Rotation(slope, 4, 'X'); parts = [lathe('ring', [(0.062, -0.012), (0.064, 0.004), (0.061, 0.009), (0.057, 0.008), (0.056, 0.0)], chrome, n=96), lathe('plate', [(0.057, 0.003), (0.001, 0.0045)], white, n=96), lathe('hub', [(0.025, 0.004), (0.025, 0.0145), (0.0225, 0.0165), (0.001, 0.017)], chrome, n=64), lathe('label', [(0.017, 0.0172), (0.001, 0.0175)], white, n=48)]
    c = bpy.data.curves.new('dial', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = 0.0016; c.bevel_depth = 0.0007; holes = [math.radians(62 + i * 28) for i in range(10)]
    for r, cx, cy, n in [(0.0545, 0, 0, 96)] + [(0.0078, 0.041 * math.cos(q), 0.041 * math.sin(q), 28) for q in holes]:
        s = c.splines.new('POLY'); s.points.add(n - 1); s.use_cyclic_u = True
        for p, t in zip(s.points, np.linspace(0, TAU, n, endpoint=False)): p.co = (cx + r * math.cos(t), cy + r * math.sin(t), 0, 1)
    d = bpy.data.objects.new('dial', c); c.materials.append(mat('clear', '#f6dfe2', 0.12, Coat_Weight=1.0)); bpy.context.scene.collection.objects.link(d); d.location = (0, 0, 0.0115); parts.append(d)
    for i, q in enumerate(holes):
        t = bpy.data.curves.new('n', 'FONT'); t.body = str((i + 1) % 10); t.size = 0.0125; t.align_x = t.align_y = 'CENTER'; t.extrude = 0.0002; o = bpy.data.objects.new('n', t); t.materials.append(ink); o.location = (0.041 * math.cos(q), 0.041 * math.sin(q), 0.0052); bpy.context.scene.collection.objects.link(o); parts.append(o)
    parts.append(tube('stop', [(0.047 * math.cos(-0.85), 0.047 * math.sin(-0.85), 0.017), (0.059 * math.cos(-0.8), 0.059 * math.sin(-0.8), 0.016), (0.062 * math.cos(-0.78), 0.062 * math.sin(-0.78), 0.006)], 0.0026, chrome, 10))
    for o in parts: o.matrix_world = D @ Matrix.Translation(o.location)
    # The cradle's horns and the receiver across them.
    for x in (-0.056, 0.056):
        for y in (0.030, 0.084): tube('horn', [(x * 0.8, 0.057, 0.128), (x, (y + 0.057) / 2, 0.139), (x * 1.04, y, 0.148), (x * 1.06, y + (y - 0.057) * 0.12, 0.166)], [0.010, 0.0095, 0.008, 0.005], red, 14)
    t = np.linspace(-1, 1, 40); tube('grip', [(0.112 * u, 0.057, 0.183 - 0.030 * abs(u) ** 2.6) for u in t], [0.0128 + 0.004 * abs(u) ** 3 for u in t], red, 24)
    for s in (-1, 1): lathe('cup', [(0.001, 0.034), (0.017, 0.032), (0.024, 0.020), (0.0285, 0.004), (0.0315, -0.006), (0.0315, -0.013), (0.028, -0.017), (0.001, -0.0185)], red, (s * 0.116, 0.057, 0.146), 48, (0, s * 0.30, 0)); lathe('ear', [(0.001, 0.0), (0.024, 0.0), (0.0265, 0.003)], chrome, (s * 0.1105, 0.057, 0.1275), 48, (0, s * 0.30, 0))
    path = np.array([(-0.128, 0.057, 0.13), (-0.155, 0.05, 0.09), (-0.185, 0.02, 0.035), (-0.21, -0.05, 0.012), (-0.17, -0.15, 0.012), (-0.06, -0.21, 0.012), (0.06, -0.20, 0.012), (0.16, -0.13, 0.012), (0.22, -0.02, 0.012), (0.19, 0.10, 0.012), (0.10, 0.15, 0.014)]); u = np.linspace(0, len(path) - 1, 2600); k = np.stack([np.interp(u, np.arange(len(path)), path[:, i]) for i in range(3)], 1)
    ker = np.ones(220) / 220; k = np.stack([np.convolve(np.pad(k[:, i], 110, 'edge'), ker, 'same')[110:-110] for i in range(3)], 1); T = np.gradient(k, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); A = np.cross(T, [0, 0, 1]); A /= np.linalg.norm(A, axis=1, keepdims=True) + 1e-6; B = np.cross(T, A); w = np.linspace(0, TAU * 105, len(k))[:, None]; tube('cord', k + (A * np.cos(w) + B * np.sin(w)) * 0.0085, 0.0021, red, 7)
    # The window it stands before.
    fr = mat('frame', '#d8c9d4', 0.5); [box('bar', (x - 0.022, 0.86, -0.7), (x + 0.022, 0.90, 1.6), fr, 0.004) for x in (-0.62, 0.02, 0.66)]; box('bar', (-1.6, 0.865, 0.62), (1.6, 0.895, 0.655), fr, 0.004); box('sill', (-1.8, 0.74, -0.16), (1.8, 0.92, -0.12), fr, 0.006); mesh('under', [(-3, 0.80, -1.6), (3, 0.80, -1.6), (3, 0.80, -0.14), (-3, 0.80, -0.14)], [(0, 1, 2, 3)], mat('wall', '#3a1c40', 0.9))
    return S
