"""The light on each rug: one small picture of what falls on its place in the finished house, written to
web/assets/rugs/light_<name>.webp for web/src/rugs.js. It is kept apart from the rooms' own bakes, so a rug's colours stay
as sharp as its knots, and it is baked with everything that stands round it and on it."""
import os
import bpy
import numpy as np
from .bake import shut_lights, use_gpu
from .core import GROUPS, META

TEXEL = 0.0075
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def flat(name, box, at, mat, hung):
    x0, y0, x1, y1 = box
    me = bpy.data.meshes.new(name)
    me.from_pydata([(at, u, v) if hung else (u, v, at) for u, v in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], [], [(0, 1, 2, 3)])
    lay = me.uv_layers.new(name='flat').data
    for i, uv in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        lay[i].uv = uv
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def shoot(o, w, h, uv='flat', colour=False):
    img = bpy.data.images.new('rug_light', w, h, float_buffer=True)
    nodes = []
    for m in o.data.materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = img
        m.node_tree.nodes.active = n
        nodes.append((m.node_tree, n))
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'} if colour else {'DIRECT', 'INDIRECT'}, margin=4, use_clear=True, uv_layer=uv)
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    for nt, n in nodes:
        nt.nodes.remove(n)
    bpy.data.images.remove(img)
    return a.reshape(h, w, 4)[:, :, :3]


def shift(a, y, x):
    p = np.pad(a, ((max(y, 0), max(-y, 0)), (max(x, 0), max(-x, 0)), (0, 0)), 'edge')
    return p[max(-y, 0):a.shape[0] + max(-y, 0), max(-x, 0):a.shape[1] + max(-x, 0)]


def alike(a, guide, r, s, k):
    # Every texel the average of those round it that are lit as it is.
    t, w = np.zeros_like(a), np.zeros(a.shape[:2] + (1,), np.float32)
    for y in range(-r, r + 1):
        for x in range(-r, r + 1):
            if x * x + y * y <= r * r + 1:
                m = np.exp(-(x * x + y * y) / (2 * s * s)) * np.exp(-((shift(guide, y, x) - guide) / k) ** 2)
                t += shift(a, y, x) * m
                w += m
    return t / w


def blur(a, s):
    k = np.exp(-np.arange(-3 * s, 3 * s + 1) ** 2 / (2 * s * s)).astype(np.float32)
    k /= k.sum()
    for ax in (0, 1):
        pad = [(0, 0)] * 3
        pad[ax] = (3 * s, 3 * s)
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, np.pad(a, pad, 'edge'))
    return a.astype(np.float32)


def calm(rgb):
    """The bake's grain out of it, the shade under a leg left in: brightness is averaged among like texels as the eye sees
    it, colour over a stride, for nothing in the house colours a rug in a smaller patch than that."""
    lum = rgb @ LUM
    near = np.sort(np.stack([np.roll(lum, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1)]), axis=0)[6]
    rgb = rgb * np.where(lum > near, near / np.maximum(lum, 1e-6), 1.0)[:, :, None]
    x = np.log(rgb + 0.02)
    b = alike(x, alike(x, np.zeros(x.shape[:2] + (1,), np.float32), 2, 1.2, 1.0).mean(axis=2, keepdims=True), 5, 3.0, 0.14)
    for k in (0.08, 0.05):
        b = alike(b, b.mean(axis=2, keepdims=True), 5, 3.0, k)
    b = np.maximum(np.exp(b) - 0.02, 0)
    lum = (b @ LUM)[:, :, None]
    weight = np.minimum(lum, 1.0)
    return lum * np.where(lum > 0.02, blur(b * weight, 15) / np.maximum(blur(lum * weight, 15), 1e-4), 1)


def on_wall(rgb):
    # A cloth on a wall has nothing standing on it but its rod's line of shade along the top, which is left out; and right
    # under the picture light its colours would burn out.
    v = np.flip(rgb, 0).copy()
    skip = round(0.14 / TEXEL)
    v[:skip] = v[skip]
    v = np.flip(blur(v, 9), 0)
    return v * 1.48 / (1 + (v @ LUM)[:, :, None] / 2.5)


def save(path, x):
    # Light many times brighter than white still fits eight bits.
    write(path, x / (1 + x), 92)


def write(path, y, quality):
    # A whisker of noise, so eight bits never show as steps.
    y = np.where(y <= 0.0031308, 12.92 * y, 1.055 * np.power(np.maximum(y, 0.0031308), 1 / 2.4) - 0.055)
    h, w = y.shape[:2]
    y = np.floor(np.clip(y * 255 + np.random.default_rng(3).random(y.shape), 0, 255)) / 255
    img = bpy.data.images.new('rug_light_out', w, h)
    img.pixels.foreach_set(np.concatenate([y, np.ones((h, w, 1))], axis=2).astype(np.float32).ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.color_mode, s.quality = 'WEBP', 'RGB', quality
    img.save_render(path, quality=quality)
    bpy.data.images.remove(img)


def bake(root, only=None, cpu=0, samples=512):
    scn = bpy.context.scene
    if cpu:
        scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
        scn.render.threads_mode, scn.render.threads = 'FIXED', cpu
    else:
        use_gpu(scn)
    scn.view_settings.view_transform = 'Standard'
    scn.cycles.samples, scn.cycles.use_denoising, scn.cycles.sample_clamp_indirect = samples, False, 8.0
    lights = [o for o in scn.objects if o.type == 'LIGHT']
    out = os.path.join(root, 'web', 'assets', 'rugs')
    places = {r['name']: (r['light'], r['z'] + r['thick'], False) for r in META['rugs']}
    places.update({k: (h['light'], h['center'][0] + 0.005, True) for k, h in META['hangings'].items()})
    for zid, g in GROUPS.items():
        for rug in g['guest']:
            if only and rug.name not in only:
                continue
            box, at, hung = places[rug.name]
            o = flat('light_on_it', box, at, rug.data.materials[0], hung)
            shut = [*shut_lights(lights, zid), rug]
            for q in shut:
                q.hide_render = True
            a = calm(shoot(o, *(round((box[i + 2] - box[i]) / TEXEL) for i in (0, 1))))
            for q in shut:
                q.hide_render = False
            bpy.data.objects.remove(o)
            save(os.path.join(out, f'light_{rug.name}.webp'), on_wall(a) if hung else a)
            print(f'light on {rug.name}: {a.shape[1]} by {a.shape[0]}, mean {a.mean():.3f}', flush=True)
