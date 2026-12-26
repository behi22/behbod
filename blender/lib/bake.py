"""Bake every zone's light into its own lightmap, with the whole loft in the scene so light and shadow cross zones,
then turn each raw bake into a runtime texture and export one model per zone plus the world metadata."""
import bpy, bmesh, hashlib, json, math, os, time
from contextlib import contextmanager
import numpy as np
from mathutils import Matrix
from .core import GROUPS, META, SHADE, KNEE
from . import faraway, finish as shine, grained
from .glbtrim import pack, strip_normals
from .mend import mend


def use_gpu(scn):
    scn.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dt in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
            try:
                prefs.compute_device_type = dt
                prefs.get_devices()
                if any(d.type == dt for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = d.type == dt
                    scn.cycles.device = 'GPU'
                    print('bake device', dt)
                    return
            except TypeError:
                continue
    except Exception as e:
        print('gpu probe failed', e)


def world_uv(me, name='UVMap'):
    # Coordinates in metres, each face laid flat along the axis it faces most. A lit zone carries these beside its
    # lightmap's, and the page tiles its surface detail with them.
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    lv = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', lv)
    pn = np.empty(len(me.polygons) * 3, np.float32)
    me.polygons.foreach_get('normal', pn)
    lt = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_total', lt)
    ls = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get('loop_start', ls)
    axis = np.empty(len(me.loops), np.int8)
    axis[np.repeat(ls, lt) + (np.arange(len(me.loops)) - np.repeat(np.cumsum(lt) - lt, lt))] = np.repeat(np.abs(pn.reshape(-1, 3)).argmax(axis=1), lt)
    p = co[lv]
    uv = np.stack([np.where(axis == 0, p[:, 1], p[:, 0]), np.where(axis == 2, p[:, 1], p[:, 2])], axis=1)
    me.uv_layers.new(name=name).data.foreach_set('uv', uv.astype(np.float32).ravel())


def own_charts(me):
    # Which corners bring their own light map chart (lib/shapes.py), and every corner's place in it.
    if 'Chart' not in me.uv_layers:
        return None
    mark, total = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32)
    me.attributes['charted'].data.foreach_get('value', mark)
    me.polygons.foreach_get('loop_total', total)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['Chart'].data.foreach_get('uv', uv)
    return np.repeat(mark, total) == 1, uv


def join(zid):
    objs, kinds = GROUPS[zid]['baked'], GROUPS[zid]['finish']
    if kinds:
        shine.mark(objs)
    if GROUPS[zid].get('poses'):
        for o in objs:
            if 'when' not in o.data.attributes:
                o.data.attributes.new('when', 'INT', 'FACE')
    for o in objs:
        # Cloth and other soft pieces bake with smooth normals, or their folds bake as facets.
        smooth = bool(o.get('smooth'))
        for f in o.data.polygons:
            f.use_smooth = smooth
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = f'{zid}_baked'
    # Some faces (a cut solid's side walls) come in another order each time Blender runs, and the light map's layout would
    # follow it, so a saved bake could never be finished again.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for i, f in enumerate(sorted(bm.faces, key=lambda f: (sorted(v.index for v in f.verts), f.material_index))):
        f.index = i
    bm.faces.sort()
    bm.to_mesh(o.data)
    bm.free()
    own = own_charts(o.data)
    for uvl in list(o.data.uv_layers):
        o.data.uv_layers.remove(uvl)
    if GROUPS[zid].get('lit'):
        world_uv(o.data)
    lm = o.data.uv_layers.new(name='Lightmap')
    o.data.uv_layers.active = lm
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.003, area_weight=0.0, scale_to_bounds=False)
    if own:
        bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.empty(len(o.data.loops) * 2, np.float32)
        lm = o.data.uv_layers['Lightmap']
        lm.data.foreach_get('uv', uv)
        lm.data.foreach_set('uv', np.where(np.repeat(own[0], 2), own[1], uv))
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.average_islands_scale()
    if kinds:
        bpy.ops.object.mode_set(mode='OBJECT')
        shine.place(o, kinds['kinds'])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
    if GROUPS[zid]['gap']:
        bpy.ops.uv.pack_islands(margin_method='FRACTION', margin=GROUPS[zid]['gap'] / GROUPS[zid]['px'], rotate=True)
    else:
        bpy.ops.uv.pack_islands(margin=0.002, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    if kinds:
        shine.tell(o, kinds['kinds'])
    if GROUPS[zid].get('grained'):
        grained.mark(o, GROUPS[zid]['grained'])
    GROUPS[zid]['object'] = o
    return o


def shut_lights(lights, zid):
    # A light kept for one zone's bake is off while any other zone bakes, and one kept out of a zone while that one does.
    return [o for o in lights if o.get('zone') not in (None, zid) or o.get('not_in') == zid]


def own_pass(lights, zid):
    # A lamp right beside what it lights is one of a hundred a ray picks from, and leaves specks where it is picked too
    # seldom. In the zones named in its `alone` it is baked by itself and added to the rest.
    return [o for o in lights if zid in o.get('alone', '').split()]


@contextmanager
def by_itself(own):
    # No light but these: the other lamps, all that glows and the sky are out until it ends.
    was = []

    def out(holder, key, v):
        was.append((holder, key, getattr(holder, key)))
        setattr(holder, key, v)
    for o in bpy.context.scene.objects:
        if o.type == 'LIGHT':
            out(o, 'hide_render', o not in own)
    for tree in [m.node_tree for m in bpy.data.materials if m.node_tree] + [w.node_tree for w in bpy.data.worlds if w.node_tree]:
        for n in tree.nodes:
            s = n.inputs.get('Emission Strength' if n.type == 'BSDF_PRINCIPLED' else 'Strength') if n.type in ('BSDF_PRINCIPLED', 'EMISSION', 'BACKGROUND') else None
            if s:
                assert not s.is_linked, f'{n.name}: its light is not a plain number'
                out(s, 'default_value', 0.0)
    try:
        yield
    finally:
        for holder, key, v in reversed(was):
            setattr(holder, key, v)


def added(rest, alone):
    # Two bakes of the same faces on top of each other; below 0 is what a bake of a few faces left alone, and the fourth
    # number of a dot says only that it is there.
    both = np.where(rest < 0, rest, rest + alone)
    both[3::4] = rest[3::4]
    return both


def bake(zid, px, samples, raw_dir, only=None, fresh=False):
    # `only`: a piece of the zone's object, cut out of it, to be baked again into the zone's saved bake (`fresh`: into an
    # empty one).
    o = only or GROUPS[zid]['object']
    scn = bpy.context.scene
    scn.cycles.samples = samples
    scn.cycles.use_denoising = False
    img = bpy.data.images.new(f'{zid}_raw', px, px, float_buffer=True)
    for slot in o.material_slots:
        nt = slot.material.node_tree
        n = nt.nodes.get('bake_target') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'bake_target'
        n.image = img
        nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    if only:
        img.pixels.foreach_set(np.full(px * px * 4, -1, np.float32))
    print(f'baking {zid}: {len(o.data.polygons)} faces at {px} px, {samples} samples', flush=True)
    lit, finish_was = GROUPS[zid].get('lit'), []
    clamp = scn.cycles.sample_clamp_indirect
    if lit:
        # The light alone, without the surfaces' colour. Bare metal has no soft light to bake, and a polished floor
        # throws bright specks of mirrored lamp into it, so every surface bakes as matt paint of its own colour and
        # gets its finish back afterwards.
        for slot in o.material_slots:
            b = slot.material.node_tree.nodes['Principled BSDF']
            for key, v in (('Metallic', 0.0), ('Roughness', 1.0), ('Specular IOR Level', 0.0)):
                finish_was.append((b.inputs[key], b.inputs[key].default_value))
                b.inputs[key].default_value = v
        scn.cycles.sample_clamp_indirect = 8.0
    lights = [o for o in scn.objects if o.type == 'LIGHT']
    shut, own = shut_lights(lights, zid), own_pass(lights, zid)

    def shoot():
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'} if lit else {'DIRECT', 'INDIRECT', 'COLOR'}, margin=0 if only else 6, use_clear=not only)

    def dots():
        a = np.empty(px * px * 4, np.float32)
        img.pixels.foreach_get(a)
        return a
    for light in shut + own:
        light.hide_render = True
    shoot()
    for light in shut + own:
        light.hide_render = False
    if own:
        rest = dots()
        if only:
            img.pixels.foreach_set(np.full(px * px * 4, -1, np.float32))
        # A ray that comes off the inside of its shade is so bright that a few of them stand as dots.
        scn.cycles.samples, scn.cycles.sample_clamp_indirect = max(1, samples // 4), 1.0
        with by_itself(own):
            shoot()
        img.pixels.foreach_set(added(rest, dots()))
        del rest
    for socket, v in finish_was:
        socket.default_value = v
    scn.cycles.sample_clamp_indirect = clamp
    if only:
        old, new = np.zeros(px * px * 4, np.float32), np.empty(px * px * 4, np.float32)
        if not fresh:
            was = bpy.data.images.load(os.path.join(raw_dir, f'{zid}_raw.exr'))
            was.pixels.foreach_get(old)
            bpy.data.images.remove(was)
        img.pixels.foreach_get(new)
        img.pixels.foreach_set(np.where(new < 0, old, new))
        print(f'  {np.count_nonzero(new[::4] >= 0)} of {px * px} dots made again', flush=True)
    img.filepath_raw = os.path.join(raw_dir, f'{zid}_raw.exr')
    img.file_format = 'OPEN_EXR'
    img.save()
    # Write it out and free it straight away; the finishing pass reads it back one zone at a time.
    for slot in o.material_slots:
        slot.material.node_tree.nodes['bake_target'].image = None
    bpy.data.images.remove(img)


def edge_aware(rgb, filled, r=3, band=256, least=0.08):
    # Average each pixel with neighbours of similar brightness inside baked islands, a band of rows at a time so a
    # 4096 pixel map never needs more than a few hundred megabytes. least: how far apart two dark ones may lie.
    h, w, _ = rgb.shape
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    padc = np.pad(rgb, ((r, r), (r, r), (0, 0)), mode='edge')
    padl = np.pad(lum, ((r, r), (r, r)), mode='edge')
    padm = np.pad(filled.astype(np.float32), ((r, r), (r, r)), mode='constant')
    out = np.empty_like(rgb)
    for y0 in range(0, h, band):
        y1 = min(h, y0 + band)
        l0 = lum[y0:y1]
        spread = 2 * (least + 0.25 * l0) ** 2
        acc = np.zeros((y1 - y0, w, 3), np.float32)
        wsum = np.zeros((y1 - y0, w), np.float32)
        for dy in range(2 * r + 1):
            for dx in range(2 * r + 1):
                sim = np.exp(-((padl[y0 + dy:y1 + dy, dx:dx + w] - l0) ** 2) / spread) * padm[y0 + dy:y1 + dy, dx:dx + w]
                acc += padc[y0 + dy:y1 + dy, dx:dx + w] * sim[..., None]
                wsum += sim
        out[y0:y1] = np.where(wsum[..., None] > 0, acc / np.maximum(wsum[..., None], 1e-6), rgb[y0:y1])
    return out


def faces_mask(o, name, w, h, grow=5):
    # The lightmap texels of the faces that use material `name`, grown a few texels for the bake's margin (islands are
    # packed about 8 texels apart, so the growth stays off its neighbours).
    slots = {i for i, s in enumerate(o.material_slots) if s.material and s.material.name == name}
    if not slots:
        return None
    uv = o.data.uv_layers['Lightmap'].data
    mask = np.zeros((h, w), bool)
    for p in o.data.polygons:
        if p.material_index not in slots:
            continue
        q = np.array([uv[i].uv[:] for i in p.loop_indices], np.float64) * (w, h)
        for k in range(1, len(q) - 1):
            a, b, c = q[0], q[k], q[k + 1]
            x0, y0 = np.floor(np.minimum.reduce([a, b, c])).astype(int)
            x1, y1 = np.ceil(np.maximum.reduce([a, b, c])).astype(int)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h)
            if x1 <= x0 or y1 <= y0:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-12:
                continue
            l1 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / d
            l2 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / d
            inside = (l1 >= -1e-6) & (l2 >= -1e-6) & (1 - l1 - l2 >= -1e-6)
            mask[y0:y1, x0:x1] |= inside
    for _ in range(grow):
        g = mask.copy()
        g[1:] |= mask[:-1]; g[:-1] |= mask[1:]; g[:, 1:] |= mask[:, :-1]; g[:, :-1] |= mask[:, 1:]
        mask = g
    return mask


def spread(rgb, filled, n=12):
    # Push each island's edge out into the empty texels round it, so neither the map's smaller copies nor its
    # compression pull black into an island's edge.
    filled = filled.copy()
    for _ in range(n):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(filled.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            f = np.roll(filled, (dy, dx), (0, 1))
            acc += np.roll(rgb, (dy, dx), (0, 1)) * f[..., None]
            cnt += f
        new = ~filled & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        filled |= new
    return rgb


def mend_thin(zid, x, filled):
    me = GROUPS[zid]['object'].data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    loops, corner, mat = np.empty(n * 3, np.int32), np.empty(n * 3, np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get('loops', loops)
    me.loop_triangles.foreach_get('vertices', corner)
    me.loop_triangles.foreach_get('material_index', mat)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['Lightmap'].data.foreach_get('uv', uv)
    missed = mend(x, filled, corner.reshape(-1, 3), uv.reshape(-1, 2)[loops].reshape(-1, 3, 2), mat)
    print(f'  {zid}: {missed} pieces thinner than a texel took the light of what they touch', flush=True)


def again(zid, box, samples, raw_dir):
    # Bakes the faces that reach into `box` (x0, y0, z0, x1, y1, z1) once more and leaves the rest of the saved bake as it is:
    # for one lamp put right, minutes instead of the zone's hour. The zone is cut in two for it, its faces all still there.
    o = GROUPS[zid]['object']
    co = [o.matrix_world @ v.co for v in o.data.vertices]
    hit = {p.index for p in o.data.polygons if all(min(co[i][a] for i in p.vertices) <= box[a + 3] and max(co[i][a] for i in p.vertices) >= box[a] for a in range(3))}
    part, rest = cut(zid, 'part', lambda i: i in hit), cut(zid, 'rest', lambda i: i not in hit)
    o.hide_render = True
    bake(zid, saved(zid, raw_dir, 'px'), samples, raw_dir, only=part)
    o.hide_render = False
    for half in (part, rest):
        bpy.data.objects.remove(half)


def cut(zid, name, keep):
    # A copy of the zone's object with only the faces `keep` says yes to.
    o = GROUPS[zid]['object']
    c = o.copy()
    c.data = o.data.copy()
    c.name = f'{zid}_{name}'
    c.hide_render = False
    bpy.context.scene.collection.objects.link(c)
    bm = bmesh.new()
    bm.from_mesh(c.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f.index)], context='FACES_ONLY')
    bm.to_mesh(c.data)
    bm.free()
    return c


def in_poses(zid, px, samples, raw_dir):
    # A door shows its back only once it is open, and a book its sides only once it is pulled: each set of faces (their
    # `when`) is baked as it stands when it is seen. In a pose: `faces` which, `without` the sets left out of the scene,
    # `away` other zones left out of it, `move` how the whole zone stands, `part` how these faces stand on top of that.
    o = GROUPS[zid]['object']
    sets = np.empty(len(o.data.polygons), np.int32)
    o.data.attributes['when'].data.foreach_get('value', sets)
    o.hide_render = True
    for n, pose in enumerate(GROUPS[zid]['poses']):
        part = cut(zid, 'part', lambda i: sets[i] == pose['faces'])
        rest = cut(zid, 'rest', lambda i: sets[i] != pose['faces'] and sets[i] not in pose.get('without', ()))
        away = [GROUPS[z]['object'] for z in pose.get('away', ())]
        for q in away:
            q.hide_render = True
        stand = pose.get('move', Matrix())
        part.matrix_world, rest.matrix_world = stand @ pose.get('part', Matrix()) @ part.matrix_world, stand @ rest.matrix_world
        bpy.context.view_layer.update()
        bake(zid, px, samples, raw_dir, only=part, fresh=not n)
        for q in away:
            q.hide_render = False
        for q in (part, rest):
            bpy.data.objects.remove(q)
    o.hide_render = False
    # The margin round every piece, which a bake cut in parts leaves empty.
    path = os.path.join(raw_dir, f'{zid}_raw.exr')
    img = bpy.data.images.load(path)
    buf = np.empty(px * px * 4, np.float32)
    img.pixels.foreach_get(buf)
    buf = buf.reshape(px, px, 4)
    filled = buf[:, :, 3] > 0.5
    buf[:, :, :3] = spread(buf[:, :, :3].copy(), filled, 6)
    grown = filled.copy()
    for _ in range(6):
        g = grown.copy()
        g[1:] |= grown[:-1]; g[:-1] |= grown[1:]; g[:, 1:] |= grown[:, :-1]; g[:, :-1] |= grown[:, 1:]
        grown = g
    buf[:, :, 3] = grown
    img.pixels.foreach_set(buf.ravel())
    img.save()
    bpy.data.images.remove(img)


def finish_lit(zid, web_dir):
    # A lit zone's map is the light alone, for the page to multiply by each surface's colour: denoised, then squeezed
    # as x / (1 + x) so light several times brighter than white still fits in eight bits (the page undoes it), then
    # sRGB, and saved beside the model rather than inside it.
    raw = GROUPS[zid]['raw']
    w, h = raw.size
    px = np.empty(w * h * 4, dtype=np.float32)
    raw.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    rgb = px[:, :, :3]
    filled = px[:, :, 3] > 0.5 if px[:, :, 3].min() < 0.5 else np.any(rgb > 0, axis=2)
    x = edge_aware(rgb, filled, r=max(3, w // 680))
    mend_thin(zid, x, filled)
    x = spread(x, filled)
    lum = (x @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[filled]
    print(f'{zid} light: mean {float(lum.mean()):.3f}, half under {float(np.percentile(lum, 50)):.3f}, 99% under {float(np.percentile(lum, 99)):.3f}, '
          f'{100 * float(filled.mean()):.0f}% of the map used', flush=True)
    del px, rgb, lum
    x = x / (1 + x)
    srgb = np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.clip(x, 0, None), 1 / 2.4) - 0.055)
    out = np.concatenate([np.clip(srgb, 0, 1), np.ones((h, w, 1), np.float32)], axis=2)
    del x, srgb
    img = bpy.data.images.new(f'{zid}_light', w, h, alpha=False)
    img.pixels.foreach_set(out.ravel())
    img.file_format = 'WEBP'
    img.save(filepath=os.path.join(web_dir, f'{zid}_light.webp'), quality=92)
    bpy.data.images.remove(img)
    bpy.data.images.remove(raw)
    GROUPS[zid]['raw'] = None


def knee(x, k, a):
    # Colours whose brightness is over k rise ever slower from there (a: how soon), their hue kept, so a face lit five times
    # too bright still shows its shape; the rest stay as they are.
    lum = x @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    bent = np.minimum(lum, k) + a * np.log1p(np.maximum(lum - k, 0) / a)
    return x * (bent / np.maximum(lum, 1e-6))[:, None]


def finish(zid, exposure, out_dir):
    # Light denoise that keeps edges, exposure, a soft filmic shoulder, then sRGB. Pixels move through numpy
    # buffers directly: a Python list of a 4096 pixel map's floats alone needs about 2 GB.
    raw = GROUPS[zid]['raw']
    w, h = raw.size
    px = np.empty(w * h * 4, dtype=np.float32)
    raw.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    rgb = px[:, :, :3]
    filled = px[:, :, 3] > 0.5 if px[:, :, 3].min() < 0.5 else np.any(rgb > 0, axis=2)
    x = edge_aware(rgb, filled, least=(GROUPS[zid].get('finish') or {}).get('least', 0.08)) * exposure
    del px, rgb
    for name, k in SHADE.items():
        mask = faces_mask(GROUPS[zid]['object'], name, w, h)
        if mask is not None:
            x[mask] *= np.array(k, np.float32)
            print(f'  {zid}: {name} shown darker over {int(mask.sum())} texels', flush=True)
    for name, (k, a) in KNEE.items():
        mask = faces_mask(GROUPS[zid]['object'], name, w, h)
        if mask is not None:
            x[mask] = knee(x[mask], k, a)
            print(f'  {zid}: {name} kept from burning out, brightest now {float(x[mask].max()):.2f}', flush=True)
    mend_thin(zid, x, filled)
    del filled
    x = x * (1 + x / 6.0) / (1 + x)
    srgb = np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.clip(x, 0, None), 1 / 2.4) - 0.055)
    del x
    out = np.concatenate([np.clip(srgb, 0, 1), np.ones((h, w, 1), np.float32)], axis=2)
    del srgb
    if GROUPS[zid].get('far'):
        faraway.tell(GROUPS[zid]['object'], out, **GROUPS[zid]['far'])
    img = bpy.data.images.new(f'{zid}_lightmap', w, h)
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = os.path.join(out_dir, f'{zid}_lightmap.png')
    img.file_format = 'PNG'
    img.save()
    img.colorspace_settings.name = 'sRGB'
    # The baked look: one material that only shows the lightmap.
    m = bpy.data.materials.new(f'M_{zid}_baked')
    m.use_nodes = True
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = img
    m.node_tree.links.new(t.outputs['Color'], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    o = GROUPS[zid]['object']
    o.data.materials.clear()
    o.data.materials.append(m)
    print(f'{zid} lightmap mean {float(out[..., :3].mean()):.3f}', flush=True)
    # Free the float bake now that its texture is written.
    bpy.data.images.remove(raw)
    GROUPS[zid]['raw'] = None


# The zones with the most corners, all in one corner of the house.
PACKED = ('library', 'library_pieces', 'secret_door', 'reading', 'front_door')


def export(zid, out_dir, raw_dir):
    g = GROUPS[zid]
    bpy.ops.object.select_all(action='DESELECT')
    own = shine.shaped(g['object'], g['finish']['moves']) if g['finish'] else grained.split(g['object'], f'{zid}_grain') if g.get('grained') else [g.get('object')]
    for o in [*own, *g['emit'], *g['glass']]:
        if o:
            o.select_set(True)
    path = os.path.join(out_dir, f'{zid}.glb')
    # At the exporter's own 75 the packing paints pink and green patches on dark floors and wipes out the wood's grain.
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_draco_mesh_compression_enable=False, export_image_format='WEBP', export_image_quality=92, export_yup=True, export_apply=True)
    # The page draws the baked mesh with its light map and works out which way a face looks for itself.
    if g['finish']:
        shine.pack(path)
    else:
        strip_normals(path)
    if zid in PACKED:
        pack(path)


def layout_key(zid):
    # The joined mesh's vertices and lightmap UVs. A saved bake only fits the exact layout it was baked on: the same
    # parts joined in another order paint the light onto the wrong surfaces.
    me = GROUPS[zid]['object'].data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers['Lightmap'].data.foreach_get('uv', uv)
    h = hashlib.md5(np.round(co, 4).tobytes())
    h.update(np.round(uv, 5).tobytes())
    return h.hexdigest()


def saved(zid, raw_dir, key):
    # What was written down with a zone's saved bake: its layout and its size.
    try:
        with open(os.path.join(raw_dir, f'{zid}_raw.json')) as f:
            return json.load(f).get(key)
    except (OSError, ValueError):
        return None


def full_samples(zid):
    # A lit zone's map is the light alone, with no surface pattern to hide the grain: twice the samples. A zone may ask
    # for more (zone(samples=)).
    return 128 * (2 if GROUPS[zid].get('lit') else 1) * GROUPS[zid].get('samples', 1)


def trial(zid, raw_dir):
    # What a saved bake falls short of a full one by, as words, or '' when it is a full bake (or one from before
    # samples were written down, which only its size can speak for).
    try:
        with open(os.path.join(raw_dir, f'{zid}_raw.json')) as f:
            rec = json.load(f)
    except (OSError, ValueError):
        return ''
    short = []
    if (rec.get('px') or 0) < GROUPS[zid]['px']:
        short.append(f"{rec.get('px')} px, not {GROUPS[zid]['px']}")
    if rec.get('samples') and rec['samples'] < full_samples(zid):
        short.append(f"{rec['samples']} samples, not {full_samples(zid)}")
    return ' and '.join(short)


def load_raw(zid, raw_dir, quiet=False):
    path = os.path.join(raw_dir, f'{zid}_raw.exr')
    if not os.path.exists(path):
        return False
    if not quiet:
        print(f'  {zid} reusing the saved bake', flush=True)
        return True
    GROUPS[zid]['raw'] = bpy.data.images.load(path)
    return True


def build_all(root, draft, exposure=1.3, reuse=False, only=None, cpu=0, mid=False, box=None):
    scn = bpy.context.scene
    if cpu:
        # A fixed number of processor cores, for when the graphics chip is busy or stuck.
        scn.render.engine = 'CYCLES'
        scn.cycles.device = 'CPU'
        scn.render.threads_mode = 'FIXED'
        scn.render.threads = cpu
        print('bake device CPU,', cpu, 'threads', flush=True)
    else:
        use_gpu(scn)
    raw_dir = os.path.join(root, 'blender', 'build')
    out_dir = os.path.join(root, 'web', 'assets', 'zones')
    os.makedirs(raw_dir, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)
    zones = [z['id'] for z in META['zones']]
    baked = [zid for zid in zones if GROUPS[zid]['baked']]
    for zid in baked:
        join(zid)
    # `only`: bake just these zones. The rest are reused only when their saved bake still fits their layout; one that
    # does not is left exactly as it is on disk, never re-exported with light that lands on the wrong surfaces.
    keep = []
    for zid in baked:
        if reuse or (only and zid not in only):
            if os.path.exists(os.path.join(raw_dir, f'{zid}_raw.exr')) and saved(zid, raw_dir, 'layout') == layout_key(zid):
                if box and only and zid in only:
                    if GROUPS[zid].get('poses'):
                        raise RuntimeError(f'{zid} is baked in poses; bake all of it (only={zid})')
                    again(zid, box, full_samples(zid), raw_dir)
                load_raw(zid, raw_dir)
                # A saved bake from a `draft` or `mid` run is a trial: say so every time it is used again.
                if trial(zid, raw_dir):
                    print(f'  WARNING {zid}: its saved bake is a trial ({trial(zid, raw_dir)}); bake it in full (only={zid}) before it ships', flush=True)
                continue
            why = 'its saved bake no longer fits its layout' if saved(zid, raw_dir, 'layout') else 'it has no bake with a layout record'
            if reuse and (not only or zid in only):
                raise RuntimeError(f'{zid}: {why}; bake it (only={zid})')
            print(f'  {zid} left as it is: {why} (only={zid} bakes it)', flush=True)
            keep.append(zid)
            continue
        px = min(1024 if draft else 2048 if mid else 4096, GROUPS[zid]['px'])
        t0 = time.time()
        samples = full_samples(zid) * (40 if draft else 64 if mid else 128) // 128
        (in_poses if GROUPS[zid].get('poses') else bake)(zid, px, samples, raw_dir)
        with open(os.path.join(raw_dir, f'{zid}_raw.json'), 'w') as f:
            json.dump({'layout': layout_key(zid), 'px': px, 'samples': samples}, f)
        print(f'  {zid} baked in {time.time() - t0:.0f} s', flush=True)
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    for zid in baked:
        if zid in keep:
            continue
        if not load_raw(zid, raw_dir, quiet=True):
            raise RuntimeError(f'no bake saved for {zid}')
        if GROUPS[zid].get('lit'):
            finish_lit(zid, out_dir)
        else:
            finish(zid, exposure, raw_dir)
    for zid in zones:
        if zid not in keep:
            export(zid, out_dir, raw_dir)
    with open(os.path.join(root, 'web', 'assets', 'world.json'), 'w') as f:
        json.dump(META, f, indent=1)
    print('world', len(zones), 'zones,', len(META['colliders']), 'colliders,', len(META['floors']), 'floors,', len(META['interact']), 'things to use', flush=True)
