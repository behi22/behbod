"""What a lamp that is not on the light switch gives by itself, as a share of all the light that falls there. With the room's
lamps off it stays on, and the page keeps that share of what is baked. One small picture beside each such zone's model,
lamp_<zone>.webp, on the zone's own light map. Made again whenever the zone is baked: `-- lamp`."""
import os
import bpy
import numpy as np
from . import bake
from .core import GROUPS
from .ruglight import shoot, write

LAMPS = {'grand': ('L_pianolamp', 'pianolamp_glow')}      # each zone's lamp, and its tube, which glows


def shown(x, exposure):
    # The curve bake.finish shows light on.
    x = x * exposure
    return x * (1 + x / 6) / (1 + x)


def share(alone, whole, exposure):
    return np.clip(shown(alone, exposure) / (shown(whole, exposure) + 0.004), 0, 1)


def own_map(zid):
    """A zone's light on its own light map's layout, half its size: soft light holds nothing finer."""
    px = GROUPS[zid]['px'] // 2
    return shoot(GROUPS[zid]['object'], px, px, uv='Lightmap', colour=True)


def halved(zid, raw_dir):
    """The zone's saved bake, calmed as it is for the page, at the size of own_map; and where there is any."""
    raw = bpy.data.images.load(os.path.join(raw_dir, f'{zid}_raw.exr'))
    w, h = raw.size
    a = np.empty(w * h * 4, np.float32)
    raw.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[:, :, :3]
    there = np.any(a > 0, axis=2)
    a = bake.edge_aware(a, there) * there[:, :, None]
    small = lambda x: x.reshape(h // 2, 2, w // 2, 2, -1).mean(axis=(1, 3))
    n = small(there.astype(np.float32))
    return small(a) / np.maximum(n, 1e-6), n[:, :, 0] > 0


def bake_lamp(root, exposure, only=None, cpu=0, samples=512):
    scn = bpy.context.scene
    if cpu:
        scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
        scn.render.threads_mode, scn.render.threads = 'FIXED', cpu
    else:
        bake.use_gpu(scn)
    scn.view_settings.view_transform = 'Standard'
    scn.cycles.samples, scn.cycles.use_denoising, scn.cycles.sample_clamp_indirect = samples, False, 8.0
    raw_dir = os.path.join(root, 'blender', 'build')
    for zid, (light, tube) in LAMPS.items():
        if only and zid not in only:
            continue
        bake.join(zid)
        assert bake.saved(zid, raw_dir, 'layout') == bake.layout_key(zid), f'{zid}: its saved bake no longer fits its layout; bake it first'
        glow = bpy.data.objects[tube].data.materials[0] = bpy.data.objects[tube].data.materials[0].copy()
        bright = glow.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
        k = bright.default_value
        with bake.by_itself([bpy.data.objects[light]]):
            bright.default_value = k
            alone = own_map(zid)
        whole, there = halved(zid, raw_dir)
        s = share(bake.edge_aware(alone, there), whole, exposure)
        print(f'{zid} by its lamp alone: {s[there].mean():.3f} of its light, {(s[there].max(axis=1) > 0.98).mean():.3f} of it nothing but that', flush=True)
        path = os.path.join(root, 'web', 'assets', 'zones', f'lamp_{zid}.webp')
        write(path, bake.spread(s, there), 90)
        print('  ', path, os.path.getsize(path), 'bytes', flush=True)
