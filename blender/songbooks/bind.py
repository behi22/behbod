"""Binds a book from its maps and takes its pictures:
  blender -b --factory-startup -P bind.py -- <build folder> <dots a unit> <song...>
The board's width is 1. A front and a spine map each have colour, height, and a picture of roughness, metal and varnish."""
import json
import math
import os
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT, PX, SONGS = Path(ARGS[0]), int(ARGS[1]), ARGS[2:]
sys.path.insert(0, str(Path(__file__).parent))
from book import B, H, HEART, TB, TP, T, heart, spine_path
R = math.radians


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S = bpy.context.scene; S.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; quiet = bool(os.environ.get('QUIET'))
    if not quiet:
        p.compute_device_type = 'HIP'; p.refresh_devices()
        for d in p.devices: d.use = d.type == 'HIP'
    S.cycles.device = 'CPU' if quiet or not any(d.use for d in p.devices) else 'GPU'; S.render.threads_mode = 'FIXED'; S.render.threads = 4 if quiet else 10; MANY = int(os.environ.get('SAMPLES', 48)); S.cycles.use_adaptive_sampling = True; S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'; S.cycles.denoising_prefilter = 'ACCURATE'
    S.render.film_transparent = True; S.view_settings.view_transform = 'Standard'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '16'; S.render.resolution_x, S.render.resolution_y = round(B['wide'] * PX), round(B['tall'] * PX); S.render.use_persistent_data = True
    cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.lens = B['far'] * 36 / B['tall']; o = bpy.data.objects.new('c', cam); o.location = (0, 0, B['far']); S.collection.objects.link(o); S.camera = o
    # The whole book turns about its middle; the board opens about its hinge.
    STAND = Matrix.Rotation(R(B['tilt']), 4, 'X'); BOOK = STAND @ Matrix.Rotation(R(B['yaw']), 4, 'Y') @ Matrix.Translation((-B['midx'], -H / 2, T / 2)); HINGE = Matrix.Translation((0, 0, -TB / 2))
    W = S.world = bpy.data.worlds.new('w'); W.use_nodes = True; wn, wl = W.node_tree.nodes, W.node_tree.links; wn.clear(); tc, gr, cr, bg, wo = (wn.new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB', 'ShaderNodeBackground', 'ShaderNodeOutputWorld'))
    mp = wn.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; mp.inputs[2].default_value = 1; wl.new(tc.outputs['Generated'], gr.inputs[0]); wl.new(gr.outputs['Y'], mp.inputs[0]); wl.new(mp.outputs[0], cr.inputs[0]); wl.new(cr.outputs[0], bg.inputs[0]); wl.new(bg.outputs[0], wo.inputs[0])
    cr.color_ramp.elements[0].color, cr.color_ramp.elements[1].color = (0.10, 0.11, 0.14, 1), (0.62, 0.68, 0.78, 1); bg.inputs[1].default_value = 0.48
    def lamp(at, w, h, col, power):
        d = bpy.data.lights.new('l', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = w, h; d.energy = power; d.color = lin(col)[:3]; o = bpy.data.objects.new('l', d); o.location = at; from mathutils import Vector; o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
    lamp((-2.7, 3.1, 3.3), 1.3, 1.3, '#fbfaff', 610); lamp((4.8, 1.4, -0.6), 0.9, 4.4, '#a9cdf5', 170); lamp((0.8, 0.3, 9.4), 4.0, 4.0, '#f4f2ff', 170); lamp((-6.0, -0.4, 1.0), 0.8, 4.0, '#e6eeff', 150)
    # What the silver has to look at: a bright, uneven room on the side it faces, which gives no light of its own.
    from mathutils import Vector
    aim = (Matrix.Rotation(R(B['tilt']), 4, 'X') @ Matrix.Rotation(R(B['yaw']), 4, 'Y')).to_3x3() @ Vector((0, 0, 1)); r_ = 2 * aim.z * aim - Vector((0, 0, 1)); sheen = bpy.data.materials.new('sheen'); sheen.use_nodes = True; n, l = sheen.node_tree.nodes, sheen.node_tree.links; n.clear(); t, q, e, k = (n.new(x) for x in ('ShaderNodeTexNoise', 'ShaderNodeMapRange', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial')); t.inputs['Scale'].default_value = 1.05; t.inputs['Detail'].default_value = 1.0; c_ = n.new('ShaderNodeTexCoord'); l.new(c_.outputs['Object'], t.inputs['Vector']); q.inputs[1].default_value = 0.46; q.inputs[2].default_value = 0.70; q.inputs[3].default_value = 0.03; q.inputs[4].default_value = 1.7; l.new(t.outputs[0], q.inputs[0]); l.new(q.outputs[0], e.inputs[1]); e.inputs[0].default_value = lin('#f4f7ff'); l.new(e.outputs[0], k.inputs[0])
    me = bpy.data.meshes.new('room'); me.from_pydata([(-3.5, -3.5, 0), (3.5, -3.5, 0), (3.5, 3.5, 0), (-3.5, 3.5, 0)], [], [(0, 1, 2, 3)]); me.materials.append(sheen); ROOM = bpy.data.objects.new('room', me); ROOM.location = r_ * 3.4; ROOM.rotation_euler = (-r_).to_track_quat('Z', 'Y').to_euler(); S.collection.objects.link(ROOM); ROOM.visible_diffuse = ROOM.visible_camera = ROOM.visible_shadow = False

    def grid(name, P, uv, m, wrap=False):
        h, w = P.shape[:2]; i, j = np.meshgrid(np.arange(h - 1), np.arange(w - 1), indexing='ij'); f = np.stack([i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j], -1).reshape(-1, 4).astype(np.int32)
        me = bpy.data.meshes.new(name); me.vertices.add(h * w); me.vertices.foreach_set('co', P.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(f), 4, np.int32)); me.update()
        u = me.uv_layers.new(); u.data.foreach_set('uv', uv.reshape(-1, 2)[f.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.materials.append(m); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o

    def plain(name, col, rough=0.8, bump=None, coat=0.0, sheen=0.0):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(col); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Sheen Weight'].default_value = sheen
        if bump: n, l = m.node_tree.nodes, m.node_tree.links; t, u = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeBump'); t.inputs['Scale'].default_value = bump[0]; u.inputs['Strength'].default_value = bump[1]; u.inputs['Distance'].default_value = 0.002; l.new(t.outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
        return m

    def mapped(name, d, part):
        """The cover's own stuff, from its maps."""
        m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']
        def tex(f, data): t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(str(d / f'{part}-{f}.png')); t.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; t.extension = 'EXTEND'; t.interpolation = 'Cubic'; return t
        l.new(tex('colour', False).outputs[0], b.inputs['Base Color']); s = n.new('ShaderNodeSeparateColor'); l.new(tex('stuff', True).outputs[0], s.inputs[0]); l.new(s.outputs[0], b.inputs['Roughness']); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = 0.88; l.new(s.outputs[1], k.inputs[0]); l.new(k.outputs[0], b.inputs['Metallic']); v = n.new('ShaderNodeMath'); v.operation = 'MULTIPLY'; v.inputs[1].default_value = 0.55; l.new(s.outputs[2], v.inputs[0]); l.new(v.outputs[0], b.inputs['Coat Weight'])
        u = n.new('ShaderNodeBump'); u.inputs['Distance'].default_value = 0.008; u.inputs['Strength'].default_value = 1.0; l.new(tex('fine.hi', True).outputs[0], u.inputs['Height']); l.new(u.outputs[0], b.inputs['Normal'])
        b.inputs['Sheen Weight'].default_value = 0.10; b.inputs['Sheen Roughness'].default_value = 0.4; b.inputs['Coat Roughness'].default_value = 0.3
        return m

    def stitched(m, col, long, colour, weave, bump):
        """The heart on a ribbon so long: thread laid from its middle out and up, a little proud of the satin, which it draws in round it."""
        n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; w, h = 384, round(384 * long / 0.086); X, Y = np.meshgrid((np.arange(w) + 0.5) / w - 0.5, (np.arange(h) + 0.5) / h); half = 0.027; X, Y = X * 0.086 / half, (Y - 0.862) * long / half + HEART
        near = (np.abs(X) < 1.5) & (np.abs(Y) < 1.6); P = np.stack([X[near], Y[near]], 1); A = heart(); C = np.roll(A, -1, 0); E = C - A; Q = P[:, None] - A[None]; far = np.linalg.norm(Q - np.clip((Q * E).sum(-1) / (E * E).sum(-1), 0, 1)[..., None] * E, axis=-1).min(1)
        cut = (A[:, 1] > P[:, 1:]) != (C[:, 1] > P[:, 1:]); inside = (cut & (P[:, :1] < E[:, 0] * (P[:, 1:] - A[:, 1]) / np.where(E[:, 1] == 0, 1e-9, E[:, 1]) + A[:, 0])).sum(1) % 2 == 1; d = np.full((h, w), -9.0); d[near] = np.where(inside, far, -far)
        lay = np.clip(d / 0.05 + 0.5, 0, 1); rise = np.sqrt(np.clip(1 - (1 - np.clip(d / 0.42, 0, 1)) ** 2, 0, 1)); one = np.abs(np.cos((Y + 0.55 * np.abs(X)) * math.pi / 0.21)) ** 0.5; pull = np.exp(-np.clip(-d, 0, 9) / 0.10) * (1 - lay)
        def picture(name, rgba): i = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True, is_data=True); i.alpha_mode = 'CHANNEL_PACKED'; i.pixels.foreach_set(np.stack(rgba, -1).astype(np.float32).ravel()); i.update(); i.pack(); t = n.new('ShaderNodeTexImage'); t.image = i; t.extension = 'EXTEND'; return t
        full = np.ones((h, w)); thr = picture('thread', [full * c * (0.78 + 0.27 * one) for c in lin(col)[:3]] + [lay]); up = picture('stitch', [lay * rise * (0.72 + 0.28 * one), pull, full, full]); s = n.new('ShaderNodeSeparateColor'); l.new(up.outputs[0], s.inputs[0])
        def node(kind, **k): q = n.new(kind); [setattr(q, a, v) for a, v in k.items()]; return q
        deep = node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); deep.inputs[7].default_value = (0.45, 0.45, 0.45, 1); l.new(s.outputs[1], deep.inputs[0]); l.new(colour.outputs[2], deep.inputs[6]); mix = node('ShaderNodeMix', data_type='RGBA'); l.new(thr.outputs[1], mix.inputs[0]); l.new(deep.outputs[2], mix.inputs[6]); l.new(thr.outputs[0], mix.inputs[7]); l.new(mix.outputs[2], b.inputs['Base Color'])
        clear = node('ShaderNodeMath', operation='SUBTRACT'); clear.inputs[0].default_value = 1; l.new(thr.outputs[1], clear.inputs[1]); left = node('ShaderNodeMath', operation='MULTIPLY'); l.new(weave.outputs[0], left.inputs[0]); l.new(clear.outputs[0], left.inputs[1]); l.new(left.outputs[0], bump.inputs['Height'])
        over = node('ShaderNodeBump'); over.inputs['Strength'].default_value = 1.0; over.inputs['Distance'].default_value = 0.0013; l.new(s.outputs[0], over.inputs['Height']); l.new(bump.outputs[0], over.inputs['Normal']); l.new(over.outputs[0], b.inputs['Normal'])

    def sample(a, x, y):
        """The height at fractions x, y of a map (y from the top)."""
        h, w = a.shape; u, v = np.clip(x * (w - 1), 0, w - 1.001), np.clip(y * (h - 1), 0, h - 1.001); i, j = v.astype(int), u.astype(int); f, g = v - i, u - j; return (a[i, j] * (1 - g) + a[i, j + 1] * g) * (1 - f) + (a[i + 1, j] * (1 - g) + a[i + 1, j + 1] * g) * f

    def edge(L, r, n, skirt):
        """Along one side of the board: its place, how far the rounded edge has fallen, both ends turned under."""
        a = np.linspace(0, math.pi / 2, 7)[1:]; low = np.linspace(-r, -skirt, 4)[1:]
        x = np.concatenate([np.zeros(3), (r - r * np.sin(a))[::-1], np.linspace(r, L - r, n), L - r + r * np.sin(a), np.full(3, L)]); z = np.concatenate([low[::-1], (r * np.cos(a) - r)[::-1], np.zeros(n), r * np.cos(a) - r, low]); return x, z

    def board(name, hgt, m, back=False):
        x, zx = edge(1.0, 0.007, 640, TB); y, zy = edge(H, 0.007, 900, TB); X, Y = np.meshgrid(x, y); Z = np.minimum(zx[None, :], zy[:, None])
        if hgt is not None: Z = Z + sample(hgt, X, 1 - Y / H) * (Z > -0.004)
        P = np.stack([X, Y, Z], -1); uv = np.stack([X, Y / H], -1)
        if back: P[..., 2] = -T - P[..., 2]
        return grid(name, P, uv, m)

    PATH, NRM, LONG = spine_path()
    for song in SONGS:
        for o in [o for o in bpy.data.objects if o.type == 'MESH' and o != ROOM]: bpy.data.objects.remove(o)
        for k in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
            for x in [x for x in k if not x.users]: k.remove(x)
        d = OUT / song; look = json.loads((d / 'look.json').read_text()); front, spine = mapped('front', d, 'front'), mapped('spine', d, 'spine'); hf, hs = np.load(d / 'front-height.npy'), np.load(d / 'spine-height.npy')
        cover = [board('front', hf, front)]; body = [board('back', None, spine, True)]
        y, zy = edge(H, 0.010, 900, 0.02); inn = np.minimum(zy, 0); n = len(PATH); s = np.linspace(1, 0, n); Y = np.repeat(y[:, None], n, 1); h = sample(hs, np.repeat(s[None], len(y), 0), 1 - Y / H) + inn[:, None] * 0.8; Q = PATH[None] + NRM[None] * h[..., None]
        body.append(grid('spine', np.stack([Q[..., 0], Y, Q[..., 1]], -1), np.stack([np.repeat(s[None], len(y), 0), Y / H], -1), spine))
        # The leaves, each a hair off its neighbours, and the band and lining at their head.
        rng = np.random.default_rng(len(song)); N = 84; paper = [plain(f'paper{i}', c, 0.9, (900, 0.25)) for i, c in enumerate(('#cfc6b3', '#b3a893', '#d9d1c1', '#978b76'))]; V, F, I = [], [], []
        for i in range(N):
            g_ = i // 12; z0, z1 = -TB - TP * i / N, -TB - TP * (i + 0.97) / N; round_ = 0.012 * (1 - ((i / N - 0.5) * 2) ** 2); a, b_, c_, e_ = -0.012 - round_, 0.974 - round_ + rng.normal() * 0.0014, 0.012 + rng.normal() * 0.0009, H - 0.011 + (0.0012, -0.0010, 0.0006, -0.0014, 0.0010, -0.0004, 0.0014)[g_] + rng.normal() * 0.0004 - 0.02 * (i % 12 > 9); k = len(V)
            V += [(a, c_, z0), (b_, c_, z0), (b_, e_, z0), (a, e_, z0), (a, c_, z1), (b_, c_, z1), (b_, e_, z1), (a, e_, z1)]; F += [tuple(k + q for q in f) for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0))]; I += [(0, 1, 2, 1, 0, 2, 1)[g_] if rng.random() < 0.7 else int(rng.integers(4))] * 6
        me = bpy.data.meshes.new('leaves'); me.from_pydata(V, [], F); [me.materials.append(q) for q in paper]; me.polygons.foreach_set('material_index', I); o = bpy.data.objects.new('leaves', me); S.collection.objects.link(o); body.append(o)
        for e in (H - 0.008, 0.008):
            c = [plain('band', '#%02x%02x%02x' % tuple(int(int(look['band'][i][j:j + 2], 16) * 0.72) for j in (1, 3, 5)), 0.75) for i in (0, 1)]; a = np.linspace(-1, 1, 27)
            for i in range(26): q = a[i:i + 2]; mx = -0.026 - 0.018 * math.sqrt(max(0, 1 - q.mean() ** 2)); mz = -T / 2 + q.mean() * TP / 2; bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=0.0075, location=(mx, e - 0.004, mz)); o = bpy.context.object; o.scale = (1.2, 0.8, 0.62); o.data.materials.append(c[i % 2]); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); body.append(o)
        if look['ribbon']:
            # His favorites' ribbon, out of the head and down over the board.
            way = [(H - 0.03, -TB - 0.004), (H - 0.004, -TB - 0.0042), (H + 0.0036, -TB - 0.001), (H + 0.0046, -TB * 0.5), (H + 0.0036, 0.0002), (H - 0.0030, 0.0042)] + [(H - 0.0030 - 0.30 * f, 0.0042 + 0.0060 * math.sin(f * 4.4) ** 2 * f + 0.003 * f) for f in np.linspace(0.05, 1, 24)]
            way = np.array(way); k = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(way, axis=0), axis=1))]); y0 = np.stack([np.interp(np.linspace(0, k[-1], 90), k, way[:, i]) for i in (0, 1)], 1)
            P = np.array([[(0.845 + 0.043 * v + 0.007 * math.sin(i * 0.05), yy + 0.036 * (1 - abs(v)) * max(0, (i - 80) / 9), zz + 0.0012 * math.cos(v * 2 + i * 0.12)) for v in np.linspace(-1, 1, 13)] for i, (yy, zz) in enumerate(y0)])
            satin = plain('satin', look['ribbon'], 0.42, None, 0.0, 0.25); n, l = satin.node_tree.nodes, satin.node_tree.links; b = n['Principled BSDF']; c_, r_, m_, bp = (n.new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeTexWave', 'ShaderNodeMix', 'ShaderNodeBump')); r_.bands_direction = 'Y'; r_.inputs['Scale'].default_value = 44; r_.inputs['Distortion'].default_value = 0.5; m_.data_type = 'RGBA'; m_.inputs[6].default_value = tuple(x * 0.74 for x in lin(look['ribbon'])[:3]) + (1,); m_.inputs[7].default_value = lin(look['ribbon']); l.new(c_.outputs['UV'], r_.inputs['Vector']); l.new(r_.outputs[0], m_.inputs[0]); l.new(m_.outputs[2], b.inputs['Base Color']); bp.inputs['Strength'].default_value = 0.3; bp.inputs['Distance'].default_value = 0.002; l.new(r_.outputs[0], bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
            if not song.endswith('-smooth'): stitched(satin, look['heart'], k[-1], m_, r_, bp)
            o = grid('ribbon', P, np.stack(np.meshgrid(np.linspace(0, 1, 13), np.linspace(0, 1, 90)), -1), satin); k = o.modifiers.new('s', 'SOLIDIFY'); k.thickness = 0.0010; k.offset = 1; cover.append(o)
        for o in cover + body: o.matrix_world = BOOK @ o.matrix_world
        def take(name, seen, cov):
            S.cycles.samples, S.cycles.adaptive_threshold = (MANY, 0.02) if seen is cover else (MANY // 2, 0.05)
            # The spine stands before the cover's inner edge, so the cover's picture leaves that part out.
            for o in body: o.visible_camera = True; o.is_holdout = seen is cover
            for o in cover: o.visible_camera = seen is cover
            for o in cover: o.visible_shadow = o.visible_diffuse = o.visible_glossy = seen is cover
            for o, m in zip(cover, base): o.matrix_world = BOOK @ HINGE @ Matrix.Rotation(R(-cov), 4, 'Y') @ HINGE.inverted() @ BOOK.inverted() @ m
            S.render.filepath = str(d / f'{name}.png'); bpy.ops.render.render(write_still=True)
        base = [o.matrix_world.copy() for o in cover]; take('closed', cover, 0); song.endswith('-smooth') or take('body', body, B['open']); print('bound', song, flush=True)
    if not (OUT / 'shadow-closed.png').exists():
        m = plain('floor', '#808080'); f = grid('floor', np.array([[(-4, -H / 2 - 0.001, 3), (4, -H / 2 - 0.001, 3)], [(-4, -H / 2 - 0.001, -4), (4, -H / 2 - 0.001, -4)]], float), np.zeros((2, 2, 2)), m); f.matrix_world = STAND; f.is_shadow_catcher = True; x, y = S.render.resolution_x, S.render.resolution_y; S.render.resolution_x, S.render.resolution_y = round(2.4 * PX * 0.4), round(B['tall'] * PX * 0.4); 
        for o in cover + body: o.visible_camera = o.is_holdout = False; o.visible_shadow = True
        for name, a in (('closed', 0), ('open', B['open'])): 
            for o, q in zip(cover, base): o.matrix_world = BOOK @ HINGE @ Matrix.Rotation(R(-a), 4, 'Y') @ HINGE.inverted() @ BOOK.inverted() @ q
            S.render.filepath = str(OUT / f'shadow-{name}.png'); bpy.ops.render.render(write_still=True)
