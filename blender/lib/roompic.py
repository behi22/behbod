"""The room as a polished thing in it throws it back: a picture all the way round, taken from the middle of the grand piano with
the piano gone, and where the windows are in it, for the page to put the sky of the hour there (web/src/grand.js)."""
import math, os
import bpy
import numpy as np
from .core import GROUPS, META

SIZE = 1024, 512


def take(root, cpu=0):
    scn = bpy.context.scene
    x, y, z = META['grand']['at']
    for zid in ('grand', 'outside'):
        for kind in ('baked', 'emit', 'glass'):
            for o in GROUPS[zid][kind]:
                o.hide_render = True
    for o in bpy.data.objects:
        if any(s.material and s.material.name.startswith('G_') for s in o.material_slots) or o.name in ('backdrop', 'screen_sheet'):
            o.hide_render = True
    # The screens light the bake as blank white ones; in the lacquer they are what they show, mostly dark.
    bpy.data.materials['E_screen'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.3
    c = bpy.data.cameras.new('room')
    c.type = 'PANO'
    (c if hasattr(c, 'panorama_type') else c.cycles).panorama_type = 'EQUIRECTANGULAR'
    c.clip_start = 0.02
    cam = bpy.data.objects.new('room', c)
    scn.collection.objects.link(cam)
    cam.location, cam.rotation_euler, scn.camera = (x, y, z + 1.1), (math.pi / 2, 0, 0), cam
    r = scn.render
    r.engine, scn.cycles.device = 'CYCLES', 'CPU'
    if cpu:
        r.threads_mode, r.threads = 'FIXED', cpu
    scn.cycles.samples, scn.cycles.use_denoising, scn.cycles.sample_clamp_indirect = 192, True, 4
    r.resolution_x, r.resolution_y, r.resolution_percentage, r.film_transparent = *SIZE, 100, True
    raw = os.path.join(root, 'blender', 'build', 'grand_room.exr')
    os.makedirs(os.path.dirname(raw), exist_ok=True)
    r.image_settings.file_format, r.image_settings.color_mode, r.filepath = 'OPEN_EXR', 'RGBA', raw
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(raw)
    px = np.empty(SIZE[0] * SIZE[1] * 4, np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(SIZE[1], SIZE[0], 4)
    light = np.clip(px[..., :3], 0, None) * 1.3
    light = light / (1 + light)
    light = np.where(light <= 0.0031308, 12.92 * light, 1.055 * np.power(light, 1 / 2.4) - 0.055)
    zones = os.path.join(root, 'web', 'assets', 'zones')
    for name, rgb, q in (('grand_room', light, 88), ('grand_glass', np.repeat(1 - np.clip(px[..., 3:], 0, 1), 3, 2), 80)):
        out = bpy.data.images.new(name, *SIZE, alpha=False)
        out.pixels.foreach_set(np.concatenate([rgb, np.ones((*rgb.shape[:2], 1))], 2).astype(np.float32).ravel())
        out.file_format = 'WEBP'
        path = os.path.join(zones, name + '.webp')
        out.save(filepath=path, quality=q)
        print('  ', name, os.path.getsize(path), 'bytes, mean', round(float(rgb.mean()), 3), flush=True)
