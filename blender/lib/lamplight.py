"""What the library's reading lamp gives by itself, as a share of all the light that falls there. With the room's lamps off it
stays on, and the page keeps that share of what is baked (web/src/lightswitch.js). Small pictures beside the zones' models:
lamp_<zone>.webp on the light map of each zone in ZONES, lamp_round.webp for the floor and the wall round the lamp, one above
the other as META['reading_lamp'] says. Made again whenever one of those zones is: `-- lamp`, or `-- lamp only=round`."""
import os
import bpy
import numpy as np
from . import bake
from .core import GROUPS, META
from .ruglight import calm, flat, shoot, write

ZONES = ('reading', 'entry_soft')      # the corner itself, and the plant at the end of the fish tank
TEXEL = 0.01
FADE = 0.45         # the last stretch of the picture goes out to nothing, in metres
PAINT = 0.35        # a middling floor and wall, for the curve the house's light is shown on


def shown(x, exposure):
    # The curve bake.finish shows light on.
    x = x * exposure
    return x * (1 + x / 6) / (1 + x)


def share(alone, whole, exposure):
    return np.clip(shown(alone, exposure) / (shown(whole, exposure) + 0.004), 0, 1)


def quiet(a):
    # ruglight.calm lets go of the colour of what is darker than a rug ever is, and past the shade's edge there is a
    # hundredth of the light.
    return calm(a * 30) / 30


def own_map(zid):
    """A zone's light on its own light map's layout, half its size: soft light holds nothing finer."""
    px = GROUPS[zid]['px'] // 2
    return shoot(GROUPS[zid]['object'], px, px, uv='Lightmap', colour=True)


def edges(h, w, sides):
    # 1 inside, down to 0 along the sides named (x0, y0, x1, y1): the light ends in the room, and at a wall it does not.
    y, x = (np.arange(h) + 0.5)[:, None] * TEXEL, (np.arange(w) + 0.5)[None, :] * TEXEL
    k = np.ones((h, w))
    for s, d in zip(sides, (x, y, w * TEXEL - x, h * TEXEL - y)):
        if s:
            t = np.clip(d / FADE, 0, 1)
            k = k * t * t * (3 - 2 * t)
    return k[:, :, None]


def bake_lamp(root, exposure, only=None, cpu=0, samples=512):
    zones = [z for z in ZONES if not only or z in only]
    scn = bpy.context.scene
    if cpu:
        scn.render.engine, scn.cycles.device = 'CYCLES', 'CPU'
        scn.render.threads_mode, scn.render.threads = 'FIXED', cpu
    else:
        bake.use_gpu(scn)
    scn.view_settings.view_transform = 'Standard'
    scn.cycles.samples, scn.cycles.use_denoising, scn.cycles.sample_clamp_indirect = samples, False, 8.0
    out = os.path.join(root, 'web', 'assets', 'zones')
    for zid in zones:
        bake.join(zid)
    at = META['reading_lamp']
    paint = bpy.data.materials.new('lamp_round')
    paint.use_nodes = True
    size = lambda b: (round((b[2] - b[0]) / TEXEL), round((b[3] - b[1]) / TEXEL))
    # Just off the floor and the wall, and seen by no ray, so all else is lit as ever.
    faces = [(flat('lamp_floor', at['floor'], 0.001, paint, False), size(at['floor']), (1, 1, 1, 1)),
             (flat('lamp_wall', at['wall'], at['wall_x'] + 0.001, paint, True), size(at['wall']), (1, 0, 0, 1))] if not only or 'round' in only else []
    for o, _, _ in faces:
        o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_shadow = False
    lights = [o for o in scn.objects if o.type == 'LIGHT']
    own = [o for o in lights if o.name == 'L_read']

    def without(zid, shot):
        shut = bake.shut_lights(lights, zid) + own
        for q in shut:
            q.hide_render = True
        a = shot()
        for q in shut:
            q.hide_render = False
        return a
    rest = [without('shell', lambda: quiet(shoot(o, *wh))) for o, wh, _ in faces]
    lit = {zid: without(zid, lambda: own_map(zid)) for zid in zones}
    with bake.by_itself(own):
        alone = [quiet(shoot(o, *wh)) for o, wh, _ in faces]
        mine = {zid: own_map(zid) for zid in zones}
    parts = [share(a * PAINT, (a + r) * PAINT, exposure) * edges(wh[1], wh[0], sides) for (_, wh, sides), a, r in zip(faces, alone, rest)]
    for zid in zones:
        filled = np.any(lit[zid] + mine[zid] > 0, axis=2)
        a = bake.edge_aware(mine[zid], filled)
        s = share(a, a + bake.edge_aware(lit[zid], filled), exposure)
        print(f'{zid} by the reading lamp alone: {s[filled].mean():.3f} of its light', flush=True)
        write(os.path.join(out, f'lamp_{zid}.webp'), bake.spread(s, filled), 90)
    if not parts:
        return
    wide = max(p.shape[1] for p in parts)
    # The floor below, the wall above it (a picture's rows run upwards here).
    s = np.concatenate([np.pad(p, ((0, 0), (0, wide - p.shape[1]), (0, 0)), 'edge') for p in parts])
    write(os.path.join(out, 'lamp_round.webp'), s, 90)
    print(f'round the reading lamp: {s.shape[1]} by {s.shape[0]}, at its brightest {s.max():.2f} of the light', flush=True)
