"""The corner by the balcony door: a three-column radiator under the glass with a walnut shelf for the treat jar (the
page makes the jar, web/src/treatjar.js), Jessi's round bolster bed with a plush bone on it, and the bird of paradise
by the piano. lounge.py builds the radiator and the bed, piano.py the plant, all into one light map of their own."""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from lib.core import zone, principled, node_mat, noisy, link, collider, disc_rects, point, bezier
from lib.furnish import rbox, rod, bands
from lib import soft
from lib.shapes import charts, loft, piped, lathe, fluted, tube_path, leaf, bvh_of, rest_z, drape, clear_of, drop

# The radiator's line (its sections' middle, 14 cm in front of the glass), the bed's middle and the plant's.
RY = 14.86
BED = Vector((13.6, 14.25))
PLANT = Vector((15.9, 14.4))
# The bed's bolster: its ring's radius, the tube's half width and half height; inside it Jessi has 61 cm across.
RM, BA, BB = 0.39, 0.085, 0.084
BASE_R = RM + BA + 0.01


def light_map():
    # 2.5 mm a texel: the radiator's columns and the bed's piping need it, and the couch's map keeps all of its own.
    return zone('corner', px=2048, samples=4)


def mats(M):
    new = {
        'rad_graphite': lambda: principled('rad_graphite', (0.05, 0.052, 0.056), 0.42),
        'rad_satin': lambda: principled('rad_satin', (0.34, 0.35, 0.37), 0.32),
        'bed_boucle': lambda: node_mat('bed_boucle', noisy((0.34, 0.23, 0.14), 260, 0.3, 1.0)),
        'bed_oat': lambda: node_mat('bed_oat', noisy((0.5, 0.44, 0.36), 260, 0.25, 1.0)),
        'bed_felt': lambda: node_mat('bed_felt', noisy((0.085, 0.095, 0.11), 200, 0.2, 1.0)),
        'bed_knit': lambda: node_mat('bed_knit', bands((0.52, 0.18, 0.08), (0.36, 0.11, 0.05), 90, axis='X')),
        'plush': lambda: node_mat('plush', noisy((0.72, 0.5, 0.14), 200, 0.2, 1.0)),
        'plush_seam': lambda: principled('plush_seam', (0.82, 0.78, 0.68), 0.8),
        'plush_tag': lambda: principled('plush_tag', (0.85, 0.84, 0.8), 0.7),
        'plush_tag_print': lambda: principled('plush_tag_print', (0.45, 0.1, 0.08), 0.7),
        'bop_leaf': lambda: principled('bop_leaf', (0.06, 0.18, 0.1), 0.45),
        'bop_vein': lambda: principled('bop_vein', (0.2, 0.3, 0.12), 0.5),
        'bop_new': lambda: principled('bop_new', (0.22, 0.4, 0.14), 0.5),
        'bop_stem': lambda: principled('bop_stem', (0.12, 0.2, 0.08), 0.6),
        'pot_matt_white': lambda: node_mat('pot_matt_white', noisy((0.76, 0.74, 0.7), 50, 0.06, 0.6)),
        'bop_pebble': lambda: node_mat('bop_pebble', noisy((0.16, 0.15, 0.14), 30, 0.25, 0.7)),
    }
    for k, f in new.items():
        if k not in M:
            M[k] = f()


# ---------------------------------------------------------------- the radiator
def _foot(pre, x, z_top, mat):
    rbox(f'{pre}_plate', (0.05, 0.09, 0.008), (x, RY, 0.0046), mat, bevel=0.002)
    rod(f'{pre}_post', (x, RY, 0.007), (x, RY, z_top - 0.004), 0.0085, 0.0085, mat, seg=12)
    rbox(f'{pre}_cradle', (0.05, 0.096, 0.006), (x, RY, z_top - 0.0005), mat, bevel=0.0015)


def _valve(pre, xa, xb, z, mat, side):
    # A valve body beside the radiator's end with its tail into it, and its pipe down to a cover plate on the floor.
    rod(f'{pre}_tail', (xa - side * 0.004, RY, z), (xb, RY, z), 0.0105, 0.0105, mat, seg=12)
    lathe(f'{pre}_body', [(0, z - 0.024), (0.0125, z - 0.024), (0.0135, z - 0.02), (0.0135, z + 0.016), (0.0115, z + 0.02), (0, z + 0.02)], (xb, RY, 0), mat, seg=20)
    rod(f'{pre}_pipe', (xb, RY, z - 0.022), (xb, RY, 0.004), 0.0078, 0.0078, mat, seg=12)
    # Its slope runs right down to the floor: a 2 mm wall there is thinner than the light map can hold, and showed black dots.
    lathe(f'{pre}_plate', [(0, 0.0004), (0.0215, 0.0004), (0.013, 0.0062), (0.0085, 0.0072), (0, 0.0072)], (xb, RY, 0), mat, seg=24)


def radiator(M):
    """A three-column steel radiator in graphite: 22 sections, each three round columns between rounded heads, joined by
    short nipples that show between the heads; two floor feet, a thermostatic valve at the east end and a lockshield at
    the west, each with its pipe down to a cover plate, a bleed key, and a walnut shelf on two clips for the treat jar."""
    g, st = M['rad_graphite'], M['rad_satin']
    n, x0, x1 = 22, 13.02, 14.18
    pitch = (x1 - x0) / n
    hw = pitch - 0.0068
    ZT, ZB = 0.628, 0.142
    for k in range(n):
        x = x0 + pitch * (k + 0.5)
        for z, tag in ((ZT, 't'), (ZB, 'b')):
            rbox(f'rad_head{tag}{k}', (hw, 0.092, 0.04), (x, RY, z), g, bevel=0.012, seg=3)
        for c, dy in enumerate((-0.03, 0.0, 0.03)):
            rod(f'rad_col{k}_{c}', (x, RY + dy, ZB), (x, RY + dy, ZT), 0.0105, 0.0105, g, seg=12)
    xa, xb = x0 + pitch / 2, x1 - pitch / 2
    for z, tag in ((ZT, 't'), (ZB, 'b')):
        rod(f'rad_nip{tag}', (xa, RY, z), (xb, RY, z), 0.0125, 0.0125, g, seg=16)
    e0, e1 = x0 + pitch / 2 - hw / 2, x1 - pitch / 2 + hw / 2
    rod('rad_plug_w', (e0 + 0.003, RY, ZT), (e0 - 0.009, RY, ZT), 0.0145, 0.0145, g, seg=16)
    rod('rad_plug_e', (e1 - 0.003, RY, ZT), (e1 + 0.009, RY, ZT), 0.0145, 0.0145, g, seg=16)
    rod('rad_bleed', (e0 - 0.008, RY, ZT + 0.004), (e0 - 0.016, RY, ZT + 0.004), 0.0055, 0.0055, st, seg=12)
    rbox('rad_bleed_key', (0.005, 0.006, 0.006), (e0 - 0.018, RY, ZT + 0.004), st)
    _valve('rad_valve_e', e1, 14.214, ZB, st, 1)
    z = ZB + 0.02
    # The thermostatic head: a fluted grip, a scale ring, a domed cap.
    lathe('rad_trv_grip', [(0, z), (0.0165, z), (0.0175, z + 0.004), (0.0175, z + 0.052), (0.016, z + 0.058), (0, z + 0.058)], (14.214, RY, 0), g, seg=48, shape=fluted(18, 0.07))
    lathe('rad_trv_cap', [(0, z + 0.057), (0.0145, z + 0.057), (0.0145, z + 0.064), (0.01, z + 0.069), (0, z + 0.07)], (14.214, RY, 0), g, seg=32)
    lathe('rad_trv_scale', [(0, z - 0.001), (0.0158, z - 0.001), (0.0158, z + 0.005), (0, z + 0.005)], (14.214, RY, 0), st, seg=32, smooth=False)
    _valve('rad_valve_w', e0, 12.986, ZB, st, -1)
    z = ZB + 0.019
    lathe('rad_lockshield', [(0, z), (0.0115, z), (0.0115, z + 0.018), (0.009, z + 0.022), (0, z + 0.022)], (12.986, RY, 0), g, seg=24)
    for i, k in enumerate((3, 18)):
        _foot(f'rad_foot{i}', x0 + pitch * (k + 0.5), ZB - 0.02, g)
    rbox('rad_shelf', (1.27, 0.175, 0.022), (13.6, 14.865, 0.689), M['walnut'], bevel=0.003)
    for i, k in enumerate((4, 17)):
        rbox(f'rad_clip{i}', (0.03, 0.06, 0.032), (x0 + pitch * (k + 0.5), RY, 0.6635), st, bevel=0.002)
    # Its top is the shelf's, where the jar stands (web/src/pure/jar.js).
    collider('radiator', (12.97, 14.775, -1), (14.235, 14.955, 0.7))


# ---------------------------------------------------------------- Jessi's bed
def _ang(a, b):
    return (a - b + math.pi) % (2 * math.pi) - math.pi


def _section(th):
    # The bolster's half width and half height at an angle round the bed: lower at the front where she steps in, and
    # drawn in a little at each of its ten quilted pinches.
    dip = math.exp(-(_ang(th, -math.pi / 2) / 0.62) ** 4)
    pin = max(0.0, math.cos(5 * th)) ** 24
    return BA * (1 - 0.045 * pin), BB * (1 - 0.4 * dip) * (1 - 0.15 * pin)


def _outline(bm, n=120):
    # The closed loop where the plane z = 0 cuts a closed mesh, evenly resampled to n points.
    cut = bm.copy()
    res = bmesh.ops.bisect_plane(cut, geom=cut.verts[:] + cut.edges[:] + cut.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True, clear_outer=True)
    edges = [e for e in res['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
    nxt = {}
    for e in edges:
        a, b = e.verts
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    start = min(nxt, key=lambda v: (v.co.x, v.co.y))
    loop, prev, cur = [start.co.copy()], None, start
    while True:
        step = [v for v in nxt[cur] if v is not prev][0]
        if step is start:
            break
        loop.append(step.co.copy())
        prev, cur = cur, step
    cut.free()
    lens = [0.0]
    for i in range(len(loop)):
        lens.append(lens[-1] + (loop[(i + 1) % len(loop)] - loop[i]).length)
    out, j = [], 0
    for k in range(n):
        s = lens[-1] * k / n
        while lens[j + 1] < s:
            j += 1
        t = (s - lens[j]) / max(lens[j + 1] - lens[j], 1e-9)
        out.append(loop[j].lerp(loop[(j + 1) % len(loop)], t))
    return out


def plush_bone(name, c, yaw, M, L=0.13, r=0.017):
    """A stuffed plush bone sewn from two pieces: a soft shaft swelling into two round knobs at each end, a piped seam
    all round its middle, and a little fabric tag sewn into the seam at one end. Built lying flat with its middle at
    c; returns its pieces and its half height."""
    mb = bpy.data.metaballs.new(name)
    mb.resolution = mb.render_resolution = 0.0035
    mb.threshold = 0.6
    e = mb.elements.new(type='CAPSULE')
    e.co, e.radius, e.size_x = (0, 0, 0), r * 1.7, L / 2 - r * 1.6
    for sx in (-1, 1):
        for sy in (-1, 1):
            k = mb.elements.new(type='BALL')
            k.co, k.radius = (sx * (L / 2 - r * 1.05), sy * r * 0.95, 0), r * 1.9
    tmp = bpy.data.objects.new(name + '_mb', mb)
    bpy.context.scene.collection.objects.link(tmp)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(tmp)
    bpy.data.metaballs.remove(mb)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)])
    hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    # Sized to its length and flattened a little, as a stuffed toy lies.
    s, mid = L / (hi.x - lo.x), (lo + hi) / 2
    for v in bm.verts:
        v.co = Vector(((v.co.x - mid.x) * s, (v.co.y - mid.y) * s, (v.co.z - mid.z) * s * 0.78))
    half_h = (hi.z - lo.z) / 2 * s * 0.78
    ring = _outline(bm)
    # The seam stands just proud of the outline, out from it whichever way the loop runs.
    side = 1 if sum(a.x * b.y - b.x * a.y for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else -1
    tang = [(b - a).normalized() for a, b in zip(ring[-1:] + ring[:-1], ring[1:] + ring[:1])]
    outs = [Vector((t.y, -t.x, 0)) * side for t in tang]
    # Faces turned outward by the sign of the enclosed volume: recalc_face_normals turned this one inside out at times.
    bm.normal_update()
    if sum(f.calc_center_median().dot(f.normal) * f.calc_area() for f in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    # Two charts for the light map, its top and its underside; the seam covers where they meet.
    uv, mark = charts(bm)
    for f in bm.faces:
        f[mark] = 1
        for l in f.loops:
            l[uv].uv = l.vert.co.x + (0 if f.normal.z >= 0 else 1), l.vert.co.y
    T = Matrix.Translation(Vector(c)) @ Matrix.Rotation(yaw, 4, 'Z')
    bm.transform(T)
    out = [soft.smooth(link(name, bm, M['plush'], 'baked'))]
    out.append(piped(name + '_seam', [T @ (p + o * 0.0011) for p, o in zip(ring, outs)], [T.to_3x3() @ o for o in outs], 0.0016, M['plush_seam']))
    # The tag: a folded loop of ribbon sewn into the seam at the east knobs' notch, its printed side up.
    tip = max(ring, key=lambda p: p.x - 3 * abs(p.y))
    B = Matrix.Rotation(yaw, 3, 'Z')
    out.append(rbox(name + '_tag', (0.014, 0.01, 0.0016), T @ (tip + Vector((0.0055, 0, 0))), M['plush_tag'], basis=B, bevel=0.0005))
    out.append(rbox(name + '_tag_print', (0.007, 0.0055, 0.0004), T @ (tip + Vector((0.0065, 0, 0.001))), M['plush_tag_print'], basis=B))
    return out, half_h


def bed(M):
    """A round bolster bed sized for Jessi to sleep curled up or on her side with room to spare: a felt base with a
    rolled edge, a thick oatmeal boucle bolster quilted into ten sections that dips at the front so she can step in,
    piping round its widest line, a crowned round cushion tucked inside, a rust knit throw over the west side, and her
    plush bone resting on the back of the bolster."""
    C = BED
    R = BASE_R
    # The undersides and what the bolster and the cushion cover are left out of the light map, here and below.
    parts = [lathe('bed_base', [(R - 0.012, 0.0006), (R, 0.008), (R, 0.034), (R - 0.008, 0.042), (RM, 0.042)], (C.x, C.y, 0), M['bed_felt'], seg=96)]
    rings = []
    NT, NP = 144, 24
    # From the west, so its light map's one seam lies under the throw.
    for i in range(NT):
        th = math.pi + 2 * math.pi * i / NT
        a, b = _section(th)
        zc = 0.0395 + 0.62 * b
        ring = []
        for k in range(NP):
            ph = 2 * math.pi * k / NP
            s = math.sin(ph)
            r = RM + a * math.cos(ph)
            ring.append(Vector((C.x + r * math.cos(th), C.y + r * math.sin(th), zc + b * (s if s > 0 else 0.62 * s))))
        rings.append(ring)
    # From where the cushion meets it, over the top, to where it sits on the base.
    parts.append(loft('bed_bolster', [r[-5:] + r[:14] for r in rings], M['bed_boucle'], closed_u=False, closed_v=True, chart=True))
    pip, outs = [], []
    for i in range(NT):
        th = 2 * math.pi * i / NT
        a, b = _section(th)
        outs.append(Vector((math.cos(th), math.sin(th), 0)))
        pip.append(Vector((C.x, C.y, 0.0395 + 0.62 * b)) + outs[-1] * (RM + a + 0.0032))
    piped('bed_piping', pip, outs, 0.0042, M['bed_felt'])
    inner = RM - BA
    # The cushion, tucked a centimetre under the bolster's inside: a rolled edge, its top crowned to the middle.
    rc, zb, zt, re, crown = inner + 0.0095, 0.0425, 0.1425, 0.035, 0.016
    prof = [(rc, zb + re)] + [(rc - re + re * math.cos(t), zt - re + re * math.sin(t)) for t in (math.pi / 12 * k for k in range(7))]
    prof += [((rc - re) * (1 - f), zt + crown * (1 - (1 - f) ** 2)) for f in (0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.0)]
    parts.append(lathe('bed_cushion', prof, (C.x, C.y, 0), M['bed_oat'], seg=96))
    bv = bvh_of(parts)
    softs = bvh_of([p for p in parts if p.name in ('bed_bolster', 'bed_cushion')])
    th0, th1 = math.radians(148), math.radians(222)
    uvf = lambda u, v: (C.x + (inner - 0.005 + (BA * 2 - 0.015) * v) * math.cos(th0 + (th1 - th0) * u), C.y + (inner - 0.005 + (BA * 2 - 0.015) * v) * math.sin(th0 + (th1 - th0) * u))
    folds = lambda u, v: 0.018 * max(0.0, math.sin(u * 11.0 + 0.6)) ** 2 * (0.3 + 0.7 * v) * math.sin(math.pi * min(1.0, u * 1.08)) + 0.006 * math.sin(math.pi * u) + 0.012 * max(0.0, 1 - v / 0.12)
    drape('bed_throw', uvf, 44, 14, softs, M['bed_knit'], lift=0.004, thick=0.005, folds=folds)
    # The bone along the bolster's back crest, resting on its high points.
    th = math.radians(62)
    p = Vector((C.x + RM * math.cos(th), C.y + RM * math.sin(th), 0))
    tng, out = Vector((-math.sin(th), math.cos(th), 0)), Vector((math.cos(th), math.sin(th), 0))
    foot = [(p + tng * s + out * q).xy for s in (-0.07, -0.035, 0, 0.035, 0.07) for q in (-0.04, -0.02, 0, 0.02, 0.04)]
    top = rest_z(bv, foot)
    bone, half_h = plush_bone('bed_bone', (p.x, p.y, 0.0), th + math.pi / 2, M)
    for o in bone:
        for v in o.data.vertices:
            v.co.z += top + half_h + 0.0015
    for x, y in disc_rects(R, 0.068):
        collider('dog_bed', (C.x - x, C.y - y, -1), (C.x + x, C.y + y, 0.16))
    point('jessi_bed', (C.x, C.y, 0.16))


# ---------------------------------------------------------------- the bird of paradise
def _pebbles(name, rnd, centre, r_in, zf, mat, n=70, avoid=(), size=(0.007, 0.014)):
    # River pebbles on the soil: each a smooth flattened stone, none touching another or a stem.
    bm = bmesh.new()
    placed, tries = [], 0
    while len(placed) < n and tries < n * 30:
        tries += 1
        s = rnd.uniform(*size)
        rr = math.sqrt(rnd.random()) * (r_in - s * 1.3)
        a = rnd.uniform(0, 2 * math.pi)
        p = Vector((centre[0] + rr * math.cos(a), centre[1] + rr * math.sin(a)))
        if any((p - q).length < (s + qs) * 1.05 for q, qs in placed) or any((p - Vector(q)).length < s + qr + 0.004 for q, qr in avoid):
            continue
        placed.append((p, s))
        sc = (1.0, rnd.uniform(0.7, 0.95), rnd.uniform(0.42, 0.6))
        T = Matrix.Translation((p.x, p.y, zf((p - Vector(centre)).length) + s * sc[2] - 0.0025)) @ Matrix.Rotation(rnd.uniform(0, 6.28), 4, 'Z') @ Matrix.Diagonal((*sc, 1)) @ Matrix.Diagonal((s, s, s, 1))
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0, matrix=T)
    return soft.smooth(link(name, bm, mat, 'baked'))


def plant(M, keep_off):
    """A bird of paradise: nine long stems fanning up from the soil, each with a broad paddle leaf (a fold down the
    midrib, a paler midrib, a gently waved edge), a new leaf still rolled up in the middle; in a tall matt white planter
    floating on a recessed walnut plinth, dark pebbles on the soil. keep_off: what no stem or leaf may touch (the glass
    wall's frame and panes)."""
    X, Y = PLANT
    rnd = random.Random(33)
    lathe('plant_plinth', [(0.175, 0.0006), (0.18, 0.004), (0.18, 0.031), (0.176, 0.0352)], (X, Y, 0), M['walnut'], seg=48, smooth=False)
    pot = lathe('plant_pot', [(0.17, 0.035), (0.2, 0.035), (0.212, 0.04), (0.218, 0.052), (0.218, 0.505), (0.215, 0.512), (0.207, 0.514), (0.203, 0.505), (0.203, 0.47)], (X, Y, 0), M['pot_matt_white'], seg=72)
    lathe('plant_soil', [(0.206, 0.4757), (0.12, 0.481), (0, 0.484)], (X, Y, 0), M['soil'], seg=48)
    pool = [bvh_of([o]) for o in keep_off] + [bvh_of([bpy.data.objects['plant_plinth']])]
    grown, bases = [], []
    for k in range(9):
        az = k * 2.39996 + 0.4
        r0 = 0.035 + 0.02 * (k % 3)
        base = Vector((X + r0 * math.cos(az), Y + r0 * math.sin(az), 0.476))
        bases.append((base.xy, 0.014))
        for t in range(16):
            az2 = az + t * 0.3 * (1 if t % 2 else -1)
            el = math.radians(68 + 12 * rnd.random() - 3 * min(t, 8))
            Ls = 0.45 + 0.42 * rnd.random()
            d = Vector((math.cos(az2) * math.cos(el), math.sin(az2) * math.cos(el), math.sin(el)))
            end = base + d * Ls
            pts = [Vector(q) for q in bezier(base, base + Vector((0, 0, Ls * 0.4)), end - d * Ls * 0.3, end, 20)]
            st = tube_path(f'plant_stem{k}', pts, [0.012 - 0.005 * (i / 20) for i in range(21)], M['bop_stem'], seg=10)
            Lb = 0.5 + 0.18 * rnd.random()
            fwd = ((pts[-1] - pts[-3]).normalized() + Vector((math.cos(az2), math.sin(az2), 0)) * 0.25).normalized()
            up = Vector((math.cos(az2), math.sin(az2), 0)) * -1 + Vector((0, 0, 0.3))
            lf = leaf(f'plant_leaf{k}', end - fwd * 0.01, fwd, up, Lb, Lb * rnd.uniform(0.34, 0.4), M['bop_leaf'], vein=M['bop_vein'], fold=0.2, droop=0.45, twist=rnd.uniform(-0.4, 0.4), nv=14, wave=0.02, seed=k + 40)
            if clear_of(st, pool + grown) and clear_of(lf, pool + grown + [bvh_of([pot])]):
                grown += [bvh_of([st]), bvh_of([lf])]
                break
            drop(st)
            drop(lf)
        else:
            raise RuntimeError(f'plant: no room for stem {k}')
    spike = [Vector(q) for q in bezier((X - 0.005, Y + 0.004, 0.47), (X - 0.004, Y + 0.004, 0.75), (X + 0.01, Y - 0.006, 0.98), (X + 0.03, Y - 0.015, 1.12), 24)]
    sp = tube_path('plant_newleaf', spike, [0.013 * (1 - (i / 24) ** 1.6) + 0.0015 for i in range(25)], M['bop_new'], seg=12)
    if not clear_of(sp, grown):
        raise RuntimeError('plant: no room for the new leaf')
    _pebbles('plant_pebbles', rnd, (X, Y), 0.188, lambda r: 0.484 - 0.003 * min(1, r / 0.12) - 0.005 * max(0.0, (r - 0.12) / 0.082), M['bop_pebble'], n=70, avoid=bases + [((X, Y), 0.016)])
    collider('piano_plant', (X - 0.23, Y - 0.23, -1), (X + 0.23, Y + 0.23, 1.3))
