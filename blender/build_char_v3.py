import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import numpy as np
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender')

# Character v3: his designer-toy self (option A, soft white). One rig and one base outfit (oversized hoodie,
# relaxed cargos, high-tops); every head and accessory is its own piece so the page can swap them.
DL = ROOT + '/_downloads'
UBC = DL + '/quaternius-ubc/x/Universal Base Characters[Standard]'
UAL1 = DL + '/quaternius-ual1/x/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
OUT = ROOT + '/web/assets/behbod_v3.glb'
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = ARGS[0] if ARGS else ''
KEEP = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop',
        'Roll', 'Interact', 'Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit', 'Idle_Talking_Loop', 'Dance_Loop']
random.seed(22)
SC = None


def setup():
    global SC, arm, body
    bpy.ops.wm.read_factory_settings(use_empty=True)
    SC = bpy.context.scene.collection
    bpy.ops.import_scene.gltf(filepath=UBC + '/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.name = 'Behbod'
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and (o.parent is None or o.name in ('Eyes', 'Eyebrows')):
            bpy.data.objects.remove(o)
    body = bpy.data.objects['SuperHero_Male']


setup()


def bone_seg(name):
    b = arm.data.bones[name]
    return arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local


def closest_on_seg(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return a + ab * t, t


def group_weights(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    return [{names[g.group]: g.weight for g in v.groups if g.weight > 0.001} for v in obj.data.vertices]


def dom(w):
    return max(w.items(), key=lambda kv: kv[1])[0] if w else ''


RADIAL = {'upperarm_l': 0.9, 'upperarm_r': 0.9, 'lowerarm_l': 0.92, 'lowerarm_r': 0.92, 'thigh_l': 0.9, 'thigh_r': 0.9,
          'calf_l': 0.92, 'calf_r': 0.92, 'neck_01': 0.8, 'spine_02': 0.94, 'spine_03': 0.92, 'clavicle_l': 0.96, 'clavicle_r': 0.96}
segs = {n: bone_seg(n) for n in RADIAL}
FINGERS = ('thumb', 'index', 'middle', 'ring', 'pinky')


def reshape(obj):
    # Slimmer limbs and torso, and chunky toy hands about 12% bigger.
    mw, mwi = obj.matrix_world, obj.matrix_world.inverted()
    hands = {s: bone_seg('hand_' + s)[0] for s in 'lr'}
    for v, w in zip(obj.data.vertices, group_weights(obj)):
        p = mw @ v.co
        d = Vector()
        for g, f in RADIAL.items():
            if g in w:
                q, _ = closest_on_seg(p, *segs[g])
                off = p - q
                if g.startswith('spine'):
                    off = Vector((off.x * 0.9, off.y, 0))
                d += w[g] * off * (f - 1)
        for s in 'lr':
            hw = sum(x for k, x in w.items() if k == 'hand_' + s or (k.startswith(FINGERS) and k.endswith('_' + s)))
            if hw:
                d += hw * (p - hands[s]) * 0.12
        v.co = mwi @ (p + d)


reshape(body)


def mat(name, color, rough, sheen=0.0, emit=None, strength=0.0, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def knit_normal(name, fu=24, fv=48, px=512, amp=6):
    y, x = np.mgrid[0:px, 0:px] / px
    h = 0.5 + 0.28 * np.sin(2 * np.pi * (x * fu + 0.25 * np.sin(2 * np.pi * y * fv))) + 0.06 * np.random.RandomState(3).rand(px, px)
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * amp, -gy * amp, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    img = bpy.data.images.new(name, px, px)
    img.pixels = np.dstack([(n + 1) / 2, np.ones((px, px))]).astype(np.float32).ravel()
    img.pack()
    img.colorspace_settings.name = 'Non-Color'
    return img


def fabric(name, color, rough, img, scale, sheen=0.15, strength=0.22):
    m = mat(name, color, rough, sheen)
    nt = m.node_tree
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (scale, scale, 1)
    nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['UV'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = strength
    nt.links.new(t.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], nt.nodes['Principled BSDF'].inputs['Normal'])
    return m


def ripstop_normal(name, cells=8, px=512, amp=5):
    # Nylon ripstop: a fine plain weave crossed by a thicker thread every so often, both ways.
    y, x = np.mgrid[0:px, 0:px] / px
    weave = 0.12 * np.sin(2 * np.pi * x * 96) * np.sin(2 * np.pi * y * 96)
    rib = lambda u: np.exp(-(((u * cells) % 1.0 - 0.5) / 0.06) ** 2)
    h = 0.5 + weave + 0.35 * np.maximum(rib(x), rib(y)) + 0.03 * np.random.RandomState(5).rand(px, px)
    gy, gx = np.gradient(h)
    n = np.dstack([-gx * amp, -gy * amp, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    img = bpy.data.images.new(name, px, px)
    img.pixels = np.dstack([(n + 1) / 2, np.ones((px, px))]).astype(np.float32).ravel()
    img.pack()
    img.colorspace_settings.name = 'Non-Color'
    return img


KNIT = knit_normal('T_Knit')
RIB = knit_normal('T_Rib', 60, 2)
TWILL = knit_normal('T_Twill', 40, 40, amp=4)
M_TOY = mat('M_Toy', (0.83, 0.82, 0.79), 0.55)
M_SOCKET = mat('M_Socket', (0.32, 0.33, 0.36), 0.35, metal=0.3)
M_HOODIE = fabric('M_Hoodie', (0.04, 0.055, 0.11), 0.9, KNIT, 11)
M_RIB = fabric('M_Hoodie_Rib', (0.035, 0.05, 0.1), 0.92, RIB, 4)
M_PANTS = fabric('M_Pants', (0.035, 0.038, 0.045), 0.85, TWILL, 9, 0.1, 0.3)
M_POCKET = fabric('M_Pants_Pocket', (0.03, 0.033, 0.04), 0.85, TWILL, 9, 0.1, 0.3)
M_SHOE = mat('M_Shoe', (0.86, 0.86, 0.84), 0.55)
M_SOLE = mat('M_Sole', (0.93, 0.92, 0.88), 0.7)
M_ACCENT = mat('M_Shoe_Accent', (0.12, 0.13, 0.16), 0.5)
M_LACE = mat('M_Lace', (0.95, 0.95, 0.94), 0.8)
M_SOCK = fabric('M_Sock', (0.05, 0.052, 0.06), 0.95, RIB, 2, 0.2, 0.4)
for slot in body.material_slots:
    slot.material = M_TOY

mw = body.matrix_world
zb = lambda bn, end=0: bone_seg(bn)[end].z
head_pivot = bone_seg('Head')[0]
neck_c = bone_seg('neck_01')[0]
neck_z = zb('neck_01') + 0.015
waist_z = zb('pelvis') + 0.08
hem_z = zb('thigh_l') + 0.05
ankle_z = zb('foot_l') + 0.07
elbow_l, wrist_l = bone_seg('lowerarm_l')
wrist_x = abs(wrist_l.x) - 0.02
WRIST = {s: bone_seg('hand_' + s)[0] for s in 'lr'}
FORE = {s: (bone_seg('hand_' + s)[0] - bone_seg('lowerarm_' + s)[0]).normalized() for s in 'lr'}
HC = head_pivot + Vector((0, 0.0, 0.16))


def ray_grid(tree, pts, d, lift):
    # Project points onto a surface along direction d; returns (point lifted along the normal) or None per point.
    out = []
    for p in pts:
        hit = tree.ray_cast(p - d * 0.5, d, 3.0)
        out.append(hit[0] + hit[1] * lift if hit[0] is not None else None)
    return out


def patch(name, tree, grid_pts, d, lift, material, thickness=0.005):
    # A clean patch (pocket, flap) from a grid of points projected onto the garment.
    nz, nx = len(grid_pts), len(grid_pts[0])
    b = bmesh.new()
    V = [[None] * nx for _ in range(nz)]
    for j in range(nz):
        for i, q in enumerate(ray_grid(tree, grid_pts[j], d, lift)):
            if q is not None:
                V[j][i] = b.verts.new(q)
    for j in range(nz - 1):
        for i in range(nx - 1):
            q = (V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i])
            if all(q):
                b.faces.new(q)
    b.normal_update()
    bmesh.ops.reverse_faces(b, faces=[f for f in b.faces if f.normal.dot(d) > 0])
    o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    SC.objects.link(o)
    o.matrix_world = mw
    finish(o, b, thickness, 1)
    o.data.materials.append(material)
    return o


def cut(bm, co, no):
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(co), plane_no=Vector(no), clear_outer=True)


def loops_of(bm):
    edges = [e for e in bm.edges if e.is_boundary]
    at = {}
    for e in edges:
        for v in e.verts:
            at.setdefault(v, []).append(e)
    seen, out = set(), []
    for e in edges:
        if e in seen:
            continue
        comp, stack = set(), [e]
        while stack:
            x = stack.pop()
            if x in comp:
                continue
            comp.add(x)
            for v in x.verts:
                stack.extend(y for y in at[v] if y not in comp)
        seen |= comp
        out.append(list({v for e2 in comp for v in e2.verts}))
    return sorted(out, key=len, reverse=True)


def drop_islands(bm, min_faces):
    left = set(bm.faces)
    while left:
        f0 = left.pop()
        isl, stack = {f0}, [f0]
        while stack:
            f = stack.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g not in isl:
                        isl.add(g)
                        stack.append(g)
        left -= isl
        if len(isl) < min_faces:
            bmesh.ops.delete(bm, geom=list(isl), context='FACES')


def band(bm, verts, c, d, length, squeeze, steps=2):
    ring = verts
    for _ in range(steps):
        vs = set(ring)
        edges = [e for e in bm.edges if e.is_boundary and e.verts[0] in vs and e.verts[1] in vs]
        res = bmesh.ops.extrude_edge_only(bm, edges=edges)
        ring = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
        f = squeeze ** (1 / steps)
        for v in ring:
            off = v.co - c
            along = d * off.dot(d)
            v.co = c + along + (off - along) * f + d * (length / steps)
        c = c + d * (length / steps)
    return ring


def cen(l):
    return sum((v.co for v in l), Vector()) / len(l)


def face_out(bm, name=''):
    # A garment is an open shell, and Blender's own guess at which side is the outside can come out backwards (it did
    # for the trousers once their hems changed). Pockets and seams are laid on a garment a little way out along its
    # normals, so on an inside-out one they end up inside it. From a sample of faces a ray goes out along each normal:
    # on the outside it meets nothing, on the inside it meets the far wall. If most meet a wall, the shell is turned.
    bm.normal_update()
    tree = BVHTree.FromBMesh(bm)
    faces = bm.faces[:][::7] or bm.faces[:]
    inward = sum(1 for f in faces if tree.ray_cast(f.calc_center_median() + f.normal * 1e-4, f.normal, 1.0)[0] is not None)
    if inward * 2 > len(faces):
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.normal_update()
        print(name, 'was inside out', f'({inward} of {len(faces)} sampled faces looked inward): turned')
    return bm


def lining(bm, loop, normal, inset, grow=1.0):
    # Closes an opening from the inside with a shallow cup: a wall from the opening's edge `inset` back into the
    # garment, facing inward, and a floor across it, facing out of the opening. Garments are single surfaces with
    # nothing inside, so without this a look up a sleeve or a trouser leg shows a hollow tube all the way up.
    c, n = cen(loop), Vector(normal).normalized()
    u = n.cross(Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))).normalized()
    w = n.cross(u)
    ring = sorted(loop, key=lambda v: math.atan2((v.co - c).dot(w), (v.co - c).dot(u)))
    # The wall starts on the opening's own edge, so it moves with the cloth, and narrows going in, so the cup stays
    # inside the garment however the cloth folds.
    vs = [bm.verts.new(c + (v.co - c) * grow - n * inset) for v in ring]
    mid = bm.verts.new(c - n * inset)
    k = len(vs)
    for i in range(k):
        j = (i + 1) % k
        bm.faces.new((mid, vs[i], vs[j]))
        bm.faces.new((ring[i], ring[j], vs[j], vs[i]))
    # Each point of the cup with the point of the edge it hangs from, to be weighted exactly like it later.
    return list(zip(vs, ring)) + [(mid, ring[0])]


LINING_SRC = {}


def keep_linings(name, bm, pairs):
    bm.verts.index_update()
    LINING_SRC[name] = [(a.index, b.index) for a, b in pairs]


def settle_linings(o):
    # A lining moves as one with the edge it closes: every point takes the bone weights of the edge point it hangs from.
    for vi, si in LINING_SRC.get(o.name, []):
        for g in o.vertex_groups:
            g.remove([vi])
        for g in o.data.vertices[si].groups:
            o.vertex_groups[g.group].add([vi], g.weight, 'REPLACE')


def finish(o, bm, thickness=0.0, sub=1, rim_only=False):
    bm.transform(mw.inverted())
    bm.to_mesh(o.data)
    bm.free()
    for p in o.data.polygons:
        p.use_smooth = True
    if not o.data.polygons:
        raise RuntimeError('empty mesh for ' + o.name)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT')
    if sub:
        o.modifiers.new('sub', 'SUBSURF').levels = sub
    if thickness:
        m = o.modifiers.new('thick', 'SOLIDIFY')
        m.thickness, m.offset, m.use_even_offset, m.use_quality_normals = thickness, -1, False, True
        m.use_rim_only = rim_only


# ---------- oversized hoodie, built from simple shapes like a designer toy: a rounded torso, straight sleeves that
# follow the arms to a slim cuff, fused into one surface; no drawstrings ----------
sh_z = bone_seg('upperarm_l')[0].z
BV = [mw @ v.co for v in body.data.vertices]


def extent(z, axis, lim=0.3, band=0.015):
    pts = [p for p in BV if abs(p.z - z) < band and abs(p.x) < lim]
    if axis == 'x':
        return max(abs(p.x) for p in pts)
    return min(p.y for p in pts), max(p.y for p in pts)


chest_w = extent(sh_z - 0.15, 'x', 0.26)
fy, by = extent(waist_z + 0.12, 'y', 0.26)
hip_w = extent(zb('thigh_l'), 'x', 0.3)
TW = max(chest_w, hip_w) + 0.055
TD = (by - fy) / 2 + 0.05
TCY, EXP = (by + fy) / 2, 3.0
print('body chest', round(chest_w, 3), 'hip', round(hip_w, 3), 'depth', round((by - fy) / 2, 3), '-> hoodie box', round(TW, 3), round(TD, 3))
HEM_BOTTOM = zb('thigh_l') - 0.12
RIB_TOP = HEM_BOTTOM + 0.055
NECK_Y = neck_c.y + 0.004
TILT = 0.2
# How far the ribbed cuffs reach up the sleeve from their opening.
CUFF_RIB = 0.045
SHOULDER0 = sh_z - 0.03
DOME_H = max(0.08, (neck_z - SHOULDER0) / 0.82)
print('shoulder z', round(sh_z, 3), 'neck z', round(neck_z, 3), 'dome', round(DOME_H, 3))


def superellipse_ring(b, z, w, d, cy, e, n=64, tilt=0.0):
    ring = []
    for j in range(n):
        a = 2 * math.pi * j / n
        c, s = math.cos(a), math.sin(a)
        y = cy + d * math.copysign(abs(s) ** (2 / e), s)
        ring.append(b.verts.new((w * math.copysign(abs(c) ** (2 / e), c), y, z + tilt * (y - cy))))
    return ring


def skin_rings(b, rings, close_top=None, close_bottom=None):
    n = len(rings[0])
    for k in range(len(rings) - 1):
        for j in range(n):
            b.faces.new((rings[k][j], rings[k][(j + 1) % n], rings[k + 1][(j + 1) % n], rings[k + 1][j]))
    if close_bottom is not None:
        c = b.verts.new(close_bottom)
        for j in range(n):
            b.faces.new((rings[0][(j + 1) % n], rings[0][j], c))
    if close_top is not None:
        c = b.verts.new(close_top)
        for j in range(n):
            b.faces.new((rings[-1][j], rings[-1][(j + 1) % n], c))


def capsule(b, a, c, r1, r2, n=32, m=10):
    # A tapered tube from a to c with round ends.
    ax = (c - a).normalized()
    X, Y, Z = frame(ax, Vector((0, 0, 1)))
    rings = []
    for k in range(m + 1):
        t = k / m
        p, r = a.lerp(c, t), r1 + (r2 - r1) * t
        rings.append([b.verts.new(p + (Y * math.cos(2 * math.pi * j / n) + Z * math.sin(2 * math.pi * j / n)) * r) for j in range(n)])
    skin_rings(b, rings)
    for end, r, sgn in ((a, r1, -1), (c, r2, 1)):
        g = bmesh.ops.create_uvsphere(b, u_segments=n, v_segments=12, radius=r)
        bmesh.ops.translate(b, vec=end, verts=g['verts'])


def frame(ax, hint):
    up = (hint - ax * hint.dot(ax)).normalized()
    return ax, ax.cross(up).normalized(), up


def fused(name, build, material, voxel=0.014, faces=0, smooth=8):
    # Fuse the shapes with a voxel remesh, thin it to a sensible count, then smooth the joins.
    b = bmesh.new()
    build(b)
    o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    SC.objects.link(o)
    b.to_mesh(o.data)
    b.free()
    rm = o.modifiers.new('rm', 'REMESH')
    rm.mode, rm.voxel_size, rm.adaptivity = 'VOXEL', voxel, 0.0
    dg = bpy.context.evaluated_depsgraph_get()
    n = len(o.evaluated_get(dg).data.polygons)
    print(name, 'remesh faces', n)
    if faces:
        dc = o.modifiers.new('dc', 'DECIMATE')
        dc.ratio = min(1.0, faces / max(n, 1))
    sm = o.modifiers.new('sm', 'SMOOTH')
    sm.factor, sm.iterations = 0.5, smooth
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    old = o.data
    o.data = me
    bpy.data.meshes.remove(old)
    o.matrix_world = mw
    me.transform(mw.inverted())
    me.materials.clear()
    me.materials.append(material)
    return o


ARM = {s: (bone_seg('upperarm_' + s)[0], bone_seg('lowerarm_' + s)[0], bone_seg('hand_' + s)[0]) for s in 'lr'}


def oval(verts, z0, rx, ry, r0x, r0y):
    # Each point keeps its own angle around the neck, so no face twists.
    for v in verts:
        a = math.atan2((v.co.y - NECK_Y) / r0y, v.co.x / r0x)
        y = NECK_Y + math.sin(a) * ry
        v.co = Vector((math.cos(a) * rx, y, z0 + TILT * (y - NECK_Y)))


def build_hoodie(name, tw, td, hem_bottom):
    # The hoodie: the body box with its dome, the sleeves, a ribbed collar, cuffs and hem, and the kangaroo pocket.
    rib_top, sr = hem_bottom + 0.055, (0.066, 0.058, 0.05)

    def shape(b):
        rings = []
        zs = [hem_bottom - 0.01 + (SHOULDER0 - hem_bottom + 0.01) * i / 24 for i in range(25)]
        for z in zs:
            k = 0.97 if z < rib_top else 1.0
            rings.append(superellipse_ring(b, z, tw * k, td * k, TCY, EXP))
        for i in range(1, 13):
            u = i / 12 * 0.97
            f = math.sqrt(1 - u * u)
            z = SHOULDER0 + DOME_H * u
            rings.append(superellipse_ring(b, z, tw * f, td * f, TCY + (NECK_Y - TCY) * u, EXP - 0.8 * u))
        skin_rings(b, rings, close_top=Vector((0, NECK_Y, SHOULDER0 + DOME_H + 0.002)), close_bottom=Vector((0, TCY, zs[0])))
        for s in 'lr':
            sho, elb, wri = ARM[s]
            capsule(b, sho.lerp(elb, 0.15), elb, sr[0], sr[1])
            capsule(b, elb, wri + FORE[s] * 0.02, sr[1], sr[2])

    o = fused(name, shape, M_HOODIE)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(mw)
    cut(bm, (0, 0, hem_bottom), (0, 0, -1))
    cut(bm, (0, NECK_Y, neck_z), (0, -TILT, 1))
    for s in 'lr':
        cut(bm, WRIST[s] + FORE[s] * 0.008, FORE[s])
    drop_islands(bm, 300)
    bm.normal_update()
    L = loops_of(bm)
    cuff_l = min(L, key=lambda l: (cen(l) - WRIST['l']).length)
    cuff_r = min(L, key=lambda l: (cen(l) - WRIST['r']).length)
    mid = [l for l in L if l is not cuff_l and l is not cuff_r]
    neck_loop = max(mid, key=lambda l: cen(l).z)
    print(name, 'openings', len(L), 'neck loop', len(neck_loop))
    cuff = {}
    for loop, s in ((cuff_l, 'l'), (cuff_r, 'r')):
        ce = cen(loop)
        cuff[s] = (ce, FORE[s], sum((v.co - ce).length for v in loop) / len(loop))
    r0x = max(abs(v.co.x) for v in neck_loop)
    r0y = (max(v.co.y for v in neck_loop) - min(v.co.y for v in neck_loop)) / 2
    ring = neck_loop
    for dz, rx, ry in ((0.02, 0.092, 0.086), (0.052, 0.075, 0.07)):
        vs = set(ring)
        res = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary and e.verts[0] in vs and e.verts[1] in vs])
        ring = [g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)]
        oval(ring, neck_z + dz, rx, ry, r0x, r0y)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    face_out(bm, name)
    # The rib meets the body on one clean line. Painted face by face the edges were a sawtooth, so the hem and the cuffs
    # are cut along their edge first and no face straddles it; the collar is the neckband above the neck's own cut.
    def split(faces, co, no):
        fs = [f for f in faces if f.is_valid]
        es = list({e for f in fs for e in f.edges})
        vs = list({v for f in fs for v in f.verts})
        bmesh.ops.bisect_plane(bm, geom=vs + es + fs, plane_co=Vector(co), plane_no=Vector(no))
    split([f for f in bm.faces if f.calc_center_median().z < rib_top + 0.06], (0, 0, rib_top), (0, 0, 1))
    for s in 'lr':
        split([f for f in bm.faces if (f.calc_center_median() - cuff[s][0]).length < 0.13], cuff[s][0] - cuff[s][1] * CUFF_RIB, cuff[s][1])
    tree = BVHTree.FromBMesh(bm)
    # Linings inside the hem and the cuffs (after the tree, so nothing is projected onto them).
    pairs = lining(bm, min(mid, key=lambda l: cen(l).z), (0, 0, -1), 0.025, 0.94)
    for loop, s in ((cuff_l, 'l'), (cuff_r, 'r')):
        pairs += lining(bm, loop, FORE[s], 0.015, 0.92)
    keep_linings(name, bm, pairs)
    finish(o, bm, 0.01, 0, True)
    for p in o.data.polygons:
        c = mw @ p.center
        collar = c.z > neck_z + 0.002 + TILT * (c.y - NECK_Y)
        cf = any((c - cuff[s][0]).dot(cuff[s][1]) > -CUFF_RIB and (c - cuff[s][0]).length < 0.1 for s in 'lr')
        if collar or cf or c.z < rib_top:
            p.material_index = 1
    o.data.materials.append(M_RIB)
    # Kangaroo pocket: a clean trapezoid projected onto the front, slanted hand openings at the sides.
    pz0, pz1 = rib_top + 0.012, rib_top + 0.175
    grid = []
    for j in range(9):
        z = pz0 + (pz1 - pz0) * j / 8
        half = min(0.145, tw * 0.62) - 0.05 * j / 8
        grid.append([Vector((-half + 2 * half * i / 14, -1.0, z)) for i in range(15)])
    pk = patch('V3_pocket', tree, grid, Vector((0, 1, 0)), 0.006, M_HOODIE)
    return {'o': o, 'pocket': pk, 'tree': tree, 'cuff': cuff, 'r0x': r0x}


H = build_hoodie('V3_hoodie', TW, TD, HEM_BOTTOM)
hood_o, pocket, HOOD_TREE, CUFF, rx0 = H['o'], H['pocket'], H['tree'], H['cuff'], H['r0x']
COLLAR_TOP = neck_z + 0.052


# Hood up: one continuous shape that rises out of the collar, wraps the head and leaves a face opening.
HOOD_C = HC + Vector((0, 0.025, 0.01))
HOOD_R = (0.2, 0.215, 0.225)


def build_hood_up(name='V3_hood_up', HOOD_C=HOOD_C, HOOD_R=HOOD_R):
    N, M = 48, 28
    top, z_bot = HOOD_C.z + HOOD_R[2], neck_z + 0.012
    b = bmesh.new()
    rings = []
    for k in range(M + 1):
        z = z_bot + (top - z_bot) * k / M
        if z >= HOOD_C.z:
            f = max(0.05, math.sqrt(max(0.0, 1 - ((z - HOOD_C.z) / HOOD_R[2]) ** 2)))
            rx, ry, cy, tilt = HOOD_R[0] * f, HOOD_R[1] * f, HOOD_C.y, 0.0
        else:
            s = (z - z_bot) / (HOOD_C.z - z_bot)
            e = math.sin(math.pi / 2 * s) ** 0.8
            rx, ry = 0.07 + (HOOD_R[0] - 0.07) * e, 0.066 + (HOOD_R[1] - 0.066) * e
            cy, tilt = NECK_Y + (HOOD_C.y - NECK_Y) * e, TILT * (1 - s)
        ring = []
        for j in range(N):
            a = 2 * math.pi * j / N
            y = cy + math.sin(a) * ry
            ring.append(b.verts.new((math.cos(a) * rx, y, z + tilt * (y - cy))))
        rings.append(ring)
    for k in range(M):
        for j in range(N):
            b.faces.new((rings[k][j], rings[k][(j + 1) % N], rings[k + 1][(j + 1) % N], rings[k + 1][j]))
    cap = b.verts.new((0, HOOD_C.y, top + 0.002))
    for j in range(N):
        b.faces.new((rings[-1][j], rings[-1][(j + 1) % N], cap))
    b.normal_update()
    if cap.link_faces[0].normal.z < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces[:])
    cut(b, (0, HC.y - 0.1, HOOD_C.z), (0, -1, 0.25))
    o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    SC.objects.link(o)
    o.matrix_world = Matrix()
    b.to_mesh(o.data)
    b.free()
    o.data.materials.append(M_HOODIE)
    for p in o.data.polygons:
        p.use_smooth = True
    o.modifiers.new('sub', 'SUBSURF').levels = 1
    m = o.modifiers.new('thick', 'SOLIDIFY')
    m.thickness, m.offset, m.use_even_offset = 0.014, -1, False
    return o


hood_up = build_hood_up()
# The TV keeps its full size and gets its own roomier hood (his Room Lab pick), so no corner of it shows through.
TV_HOOD = (HC + Vector((0, 0.005, 0.04)), (0.258, 0.268, 0.272))
hood_up_tv = build_hood_up('V3_hood_up_tv', *TV_HOOD)

back_y = max((hood_o.matrix_world @ v.co).y for v in hood_o.data.vertices)
# The backpack's body (size, centre, rounding), here so the hood down can be shaped to stay clear of it.
BAG = ((0.32, 0.13, 0.42), Vector((0, back_y + 0.07, neck_z - 0.3)), 0.05)


def bag_gap(p):
    (sx, sy, sz), c, r = BAG
    q = Vector((abs(p.x - c.x) - (sx / 2 - r), abs(p.y - c.y) - (sy / 2 - r), abs(p.z - c.z) - (sz / 2 - r)))
    return Vector((max(q.x, 0), max(q.y, 0), max(q.z, 0))).length + min(max(q.x, q.y, q.z), 0) - r


# Hood down, his Room Lab pick, made fuller: a rounded pouch on the upper back under the rolled edge of its opening, a
# seam down its middle, and its lower edge sewn into the neckline, crossing over at the front in a small V.
def tube_mesh(b, pts, r, seg=8, mi=0):
    rings = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        u = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized()
        v = t.cross(u)
        rings.append([b.verts.new(p + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    for a, c in zip(rings, rings[1:]):
        for k in range(seg):
            b.faces.new((a[k], a[(k + 1) % seg], c[(k + 1) % seg], c[k])).material_index = mi
    # The two end caps face opposite ways, each out of its own end.
    for ring, end, flip in ((rings[0], pts[0], True), (rings[-1], pts[-1], False)):
        cap = b.verts.new(end)
        for k in range(seg):
            q = (ring[(k + 1) % seg], ring[k], cap) if flip else (ring[k], ring[(k + 1) % seg], cap)
            b.faces.new(q).material_index = mi


def sweep_strip(b, pts, outs, ys, w, t, mi=0, caps=True):
    # A flat strip with rounded edges along pts: w across along ys (one direction, or one per point), t thick along
    # each point's outward direction.
    n = 12
    sg = lambda x: math.copysign(abs(x) ** (1 / 3), x)
    ys = ys if isinstance(ys, list) else [ys] * len(pts)
    prof = [(w / 2 * sg(math.cos(2 * math.pi * k / n)), t / 2 * sg(math.sin(2 * math.pi * k / n))) for k in range(n)]
    rows = [[b.verts.new(p + y * u + o * v) for u, v in prof] for p, o, y in zip(pts, outs, ys)]
    flip = (pts[1] - pts[0]).dot(outs[0].cross(ys[0])) < 0
    for p0, p1 in zip(rows, rows[1:]):
        for k in range(n):
            q = (p0[k], p1[k], p1[(k + 1) % n], p0[(k + 1) % n])
            b.faces.new(q[::-1] if flip else q).material_index = mi
    if caps:
        b.faces.new(rows[0][::-1] if flip else rows[0]).material_index = mi
        b.faces.new(rows[-1] if flip else rows[-1][::-1]).material_index = mi


def ease01(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def hermite(xs, ys, x, flat0=False):
    k = next((i for i in range(len(xs) - 2) if x <= xs[i + 1]), len(xs) - 2)
    h = xs[k + 1] - xs[k]
    t = max(0.0, min(1.0, (x - xs[k]) / h))

    def m(i):
        if i == 0:
            return 0.0 if flat0 else (ys[1] - ys[0]) / (xs[1] - xs[0])
        if i == len(xs) - 1:
            return (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1])
        return (ys[i + 1] - ys[i - 1]) / (xs[i + 1] - xs[i - 1])
    return ((2 * t ** 3 - 3 * t ** 2 + 1) * ys[k] + (t ** 3 - 2 * t ** 2 + t) * h * m(k)
            + (-2 * t ** 3 + 3 * t ** 2) * ys[k + 1] + (t ** 3 - t ** 2) * h * m(k + 1))


def hood_outline(tree, th):
    # The hoodie's outline at azimuth th round the neck (0 straight back) as (out, up), collar top down, with run length.
    s, c = math.sin(th), math.cos(th)
    o = Vector((0, NECK_Y, neck_z - 0.065))
    pts = []
    for k in range(161):
        ph = math.radians(82 - 167 * k / 160)
        d = Vector((s * math.cos(ph), c * math.cos(ph), math.sin(ph)))
        hit = tree.ray_cast(o + d * 0.7, -d, 0.7)
        if hit[0] is not None:
            pts.append(Vector((hit[0].x * s + (hit[0].y - NECK_Y) * c, hit[0].z)))
    for _ in range(8):
        pts = [pts[0]] + [(a + 2 * b + e) / 4 for a, b, e in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
    L = [0.0]
    for a, b in zip(pts, pts[1:]):
        L.append(L[-1] + (b - a).length)
    return pts, L


def hull_from(pts, L, a, b):
    # The outer hull of that stretch, so the pouch bridges the dip under the collar instead of following it.
    seg = [on_outline(pts, L, a)[0]] + [p for p, l in zip(pts, L) if a < l < b] + [on_outline(pts, L, b)[0]]
    hull = []
    for p in seg:
        while len(hull) > 1 and (hull[-1] - hull[-2]).cross(p - hull[-1]) > 0:
            hull.pop()
        hull.append(p)
    H = [0.0]
    for p, q in zip(hull, hull[1:]):
        H.append(H[-1] + (q - p).length)
    n = max(8, int(H[-1] / 0.002) + 1)
    out = [on_outline(hull, H, H[-1] * k / (n - 1))[0] for k in range(n)]
    for _ in range(6):
        out = [out[0]] + [(p + 2 * q + r) / 4 for p, q, r in zip(out, out[1:], out[2:])] + [out[-1]]
    H = [0.0]
    for p, q in zip(out, out[1:]):
        H.append(H[-1] + (q - p).length)
    return out, H


def on_outline(pts, L, x):
    k = next((i for i in range(1, len(L)) if L[i] >= x), len(L) - 1)
    p = pts[k - 1].lerp(pts[k], max(0.0, min(1.0, (x - L[k - 1]) / max(1e-9, L[k] - L[k - 1]))))
    d = (pts[min(len(pts) - 1, k + 2)] - pts[max(0, k - 3)]).normalized()
    return p, Vector((-d.y, d.x))


# Per azimuth (degrees off straight back): reach down the hoodie, rolled edge radius, standoff at the HOOD_SK steps.
# Low on the back it lies flat, so it clears a backpack's top.
HOOD_KEYS = [
    (0, 0.150, 0.0085, (0.072, 0.084, 0.086, 0.078, 0.056, 0.024, 0.008, 0.005, 0.0045)),
    (30, 0.115, 0.0085, (0.068, 0.079, 0.080, 0.075, 0.064, 0.044, 0.020, 0.006, 0.0045)),
    (50, 0.085, 0.008, (0.058, 0.066, 0.066, 0.060, 0.050, 0.036, 0.020, 0.008, 0.0045)),
    (70, 0.048, 0.0075, (0.040, 0.045, 0.045, 0.041, 0.035, 0.027, 0.017, 0.008, 0.0045)),
    (90, 0.036, 0.007, (0.024, 0.027, 0.027, 0.025, 0.021, 0.016, 0.011, 0.006, 0.0045)),
    (95, 0.035, 0.0062, (0.020, 0.023, 0.023, 0.021, 0.018, 0.014, 0.010, 0.006, 0.0045)),
    (104, 0.024, 0.0038, (0.010, 0.011, 0.011, 0.010, 0.009, 0.008, 0.006, 0.0045, 0.004)),
    (112, 0.008, 0.0008, (0.0026,) * 9),
]
HOOD_SK = (0, 0.06, 0.13, 0.2, 0.27, 0.36, 0.5, 0.75, 1.0)
HOOD_NT, HOOD_NC, HOOD_NS, HOOD_NL, HOOD_END = 81, 11, 30, 3, 112
HOOD_GAP, HOOD_BAG_GAP = 0.0025, 0.009


def gathers(deg, s):
    # Folds gathering in over each shoulder below the rolled edge, which stays smooth, and two creases down the back.
    a = abs(deg)
    w = math.sin(math.pi * (a - 58) / 40) if 58 < a < 98 else 0.0
    fold = 0.2 * w * math.sin(math.radians(a - 58) * 2 * math.pi / math.radians(16) + (0.0 if deg > 0 else 1.3)) * math.sin(math.pi * min(1.0, s / 0.5)) * (1 - s) ** 0.5
    crease = -0.07 * math.exp(-((a - 24) / 6) ** 2) * math.sin(math.pi * min(1.0, s / 0.6))
    return 1 + fold + crease


def hood_base(tree, deg):
    # One slice: footing on the hoodie, normals and standoffs, the rolled edge placed at its height round the neck.
    xs = [k[0] for k in HOOD_KEYS]
    length, rho = (hermite(xs, [k[i] for k in HOOD_KEYS], abs(deg), True) for i in (1, 2))
    fk = [hermite(xs, [k[3][j] for k in HOOD_KEYS], abs(deg), True) for j in range(9)]
    pts, L = hood_outline(tree, math.radians(deg))
    f0 = fk[0] * gathers(deg, 0)
    top = neck_z - 0.0045 + 0.0215 * ease01((abs(deg) - 45) / 40) - 0.014 * ease01((abs(deg) - 92) / 20)
    lo, hi = 0.015, 0.14
    for _ in range(24):
        mid = (lo + hi) / 2
        q, n = on_outline(*hull_from(pts, L, mid, mid + length), 0.0)
        lo, hi = (mid, hi) if q.y + n.y * f0 > top else (lo, mid)
    hp, hl = hull_from(pts, L, lo, lo + length)
    th = math.radians(deg)
    q, _ = on_outline(pts, L, 0.012)
    collar = Vector((math.sin(th) * q.x, NECK_Y + math.cos(th) * q.x, q.y))
    base, norm, fs = [], [], []
    for j in range(HOOD_NS):
        s = j / (HOOD_NS - 1)
        q, n = on_outline(hp, hl, hl[-1] * s)
        base.append(Vector((math.sin(th) * q.x, NECK_Y + math.cos(th) * q.x, q.y)))
        norm.append(Vector((math.sin(th) * n.x, math.cos(th) * n.x, n.y)))
        fs.append(hermite(HOOD_SK, fk, s) * gathers(deg, s))
    return base, norm, fs, rho, collar


def texel(o):
    # The garment's texture scale (UV units per metre), so the hood's knit matches the hoodie's.
    me, a2, a3 = o.data, 0.0, 0.0
    uv = me.uv_layers.active.data
    for p in me.polygons:
        ids = list(p.loop_indices)
        for t in range(1, len(ids) - 1):
            w = [me.vertices[me.loops[i].vertex_index].co for i in (ids[0], ids[t], ids[t + 1])]
            u = [uv[i].uv for i in (ids[0], ids[t], ids[t + 1])]
            a3 += (w[1] - w[0]).cross(w[2] - w[0]).length / 2
            a2 += abs((u[1] - u[0]).cross(u[2] - u[0])) / 2
    return math.sqrt(a2 / a3)


HOOD_PARTS, HOOD_COLLAR = {}, {}


def hood_weights(o, garment):
    # The collar's weights at the rolled edge so it moves with the neck as the head tips back, rigid with the upper back
    # across the pouch as the backpack is, and the hoodie's own over the shoulders, at the point and at the front tuck.
    n_shell, n_seam, _ = HOOD_PARTS[o.name]
    npt = HOOD_NC - 1 + HOOD_NS + HOOD_NL
    names = {g.index: g.name for g in o.vertex_groups}
    raw = [{names[x.group]: x.weight for x in v.groups if x.weight > 1e-4} for v in o.data.vertices]
    gn = {g.index: g.name for g in garment.vertex_groups}
    gt = BVHTree.FromPolygons([garment.matrix_world @ v.co for v in garment.data.vertices], [tuple(p.vertices) for p in garment.data.polygons])

    def at(p):
        poly = garment.data.polygons[gt.find_nearest(p)[2]]
        w = {}
        for vi in poly.vertices:
            for x in garment.data.vertices[vi].groups:
                w[gn[x.group]] = w.get(gn[x.group], 0.0) + x.weight / len(poly.vertices)
        return w

    def moved(w, into, frm):
        w = dict(w)
        w[into] = w.get(into, 0.0) + sum(w.pop(n, 0.0) for n in frm)
        return w

    def mix(a, b, t):
        return {n: a.get(n, 0.0) * (1 - t) + b.get(n, 0.0) * t for n in set(a) | set(b)}
    collars = [at(p) for p in HOOD_COLLAR[o.name]]
    for _ in range(6):
        collars = [collars[0]] + [mix(mix(a, c, 0.5), b, 0.5) for a, b, c in zip(collars, collars[1:], collars[2:])] + [collars[-1]]
    out, pin = [], []
    for i in range(HOOD_NT):
        a = abs(-HOOD_END + 2 * HOOD_END * i / (HOOD_NT - 1))
        front, side = ease01((a - 92) / 20), ease01((a - 55) / 30)
        for j in range(npt):
            s = max(0.0, (j - HOOD_NC + 1) / (HOOD_NS - 1))
            pin.append(max(front, ease01((s - 0.7) / 0.25)))
            back = moved(raw[i * npt + j], 'spine_03', ('neck_01', 'Head', 'spine_02', 'spine_01', 'pelvis'))
            w = mix(mix(back, raw[i * npt + j], max(side, ease01((s - 0.55) / 0.4))), collars[i], 0.75 * (1 - ease01(s / (0.4 + 0.35 * side))))
            out.append(mix(w, raw[i * npt + j], front))
    kd = KDTree(n_shell)
    for vi in range(n_shell):
        kd.insert(o.data.vertices[vi].co, vi)
    kd.balance()
    near = [kd.find(o.data.vertices[vi].co)[1] for vi in range(n_shell, n_seam)]
    out += [out[k] for k in near]
    pin += [pin[k] for k in near]

    def write(ws):
        for vi, w in enumerate(ws):
            tot = sum(w.values())
            for n in [names[x.group] for x in o.data.vertices[vi].groups]:
                if n not in w:
                    o.vertex_groups[n].remove([vi])
            for n, x in w.items():
                if n not in o.vertex_groups:
                    o.vertex_groups.new(name=n)
                o.vertex_groups[n].add([vi], x / tot, 'REPLACE')
    write(out)
    # Eased so steps in the hoodie's weights pull no crease, then pinned back where it lands and on the neckline edge.
    smooth_weights(o, 8)
    names = {g.index: g.name for g in o.vertex_groups}
    eased = [{names[x.group]: x.weight for x in v.groups if x.weight > 1e-4} for v in o.data.vertices[:n_seam]]
    write([mix(e, w, t) for e, w, t in zip(eased, out, pin)] + raw[n_seam:])


def build_hood_down(name, tree, garment):
    # The seam and the neckline are placed from the bones, in the room's axes; the hoodie's surface is in the body's.
    assert all(abs(mw[i][j] - (1 if i == j else 0)) < 1e-6 for i in range(4) for j in range(4)), f'body transform {mw}'
    slices = [hood_base(tree, -HOOD_END + 2 * HOOD_END * i / (HOOD_NT - 1)) for i in range(HOOD_NT)]
    # Eased across slices before the cloth is laid off it, so the folds stay crisp.
    B, N = [sl[0] for sl in slices], [sl[1] for sl in slices]
    for _ in range(3):
        B = [B[0]] + [[(a + 2 * b + c) / 4 for a, b, c in zip(*t)] for t in zip(B, B[1:], B[2:])] + [B[-1]]
        N = [N[0]] + [[((a + 2 * b + c) / 4).normalized() for a, b, c in zip(*t)] for t in zip(N, N[1:], N[2:])] + [N[-1]]
    rows = []
    for base, norm, (_, _, fs, rho, _) in zip(B, N, slices):
        shell = [bb + nn * f for bb, nn, f in zip(base, norm, fs)]
        # Near where it lands, laid off the hoodie itself rather than its hull, so it rests on it.
        for j, (p, f) in enumerate(zip(shell, fs)):
            w = ease01((j / (HOOD_NS - 1) - 0.55) / 0.3)
            if w:
                hit = tree.find_nearest(p)
                p[:] = p.lerp(hit[0] + hit[1] * f, w)
        tau = (shell[1] - shell[0]).normalized()
        nu = -(norm[0] - tau * norm[0].dot(tau)).normalized()
        k0 = shell[0] + nu * rho
        end = math.radians(285)
        curl = [k0 - nu * rho * math.cos(al) - tau * rho * math.sin(al) for al in (end * (HOOD_NC - 1 - k) / (HOOD_NC - 1) for k in range(HOOD_NC - 1))]
        # A small lip where it lands, so the pouch's outline and point show on the back.
        te = (shell[-1] - shell[-2]).normalized()
        ne = (norm[-1] - te * norm[-1].dot(te)).normalized()
        lip = [shell[-1] + te * 0.0011 * math.sin(al) - ne * 0.0011 * (1 - math.cos(al)) for al in (math.radians(d) for d in (70, 130, 175))]
        rows.append(curl + shell + lip)
    # Nowhere closer to the hoodie than a thin gap, and clear of the backpack if one is worn.
    clamped = 0
    for row in rows:
        for p in row:
            for _ in range(3):
                hit = tree.find_nearest(p)
                gap = (p - hit[0]).dot(hit[1])
                if gap < HOOD_GAP:
                    p += hit[1] * (HOOD_GAP - gap)
            if bag_gap(p) < HOOD_BAG_GAP:
                clamped += 1
                for _ in range(8):
                    g = bag_gap(p)
                    if g >= HOOD_BAG_GAP:
                        break
                    grad = Vector([bag_gap(p + e * 1e-4) - bag_gap(p - e * 1e-4) for e in (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))])
                    p += grad.normalized() * (HOOD_BAG_GAP - g) * 1.02
            hit = tree.find_nearest(p)
            assert (p - hit[0]).dot(hit[1]) > HOOD_GAP * 0.8 and bag_gap(p) > HOOD_BAG_GAP * 0.95, f'{name}: no room between the hoodie and the backpack at {p}'
    b = bmesh.new()
    V = [[b.verts.new(p) for p in row] for row in rows]
    uv = b.loops.layers.uv.new('UVMap')
    k = texel(garment)
    U = [[0.0] * len(rows[0]) for _ in rows]
    W = [[0.0] * len(rows[0]) for _ in rows]
    for i in range(len(rows)):
        for j in range(len(rows[0])):
            U[i][j] = U[i - 1][j] + (rows[i][j] - rows[i - 1][j]).length if i else 0.0
            W[i][j] = W[i][j - 1] + (rows[i][j] - rows[i][j - 1]).length if j else 0.0
    for i in range(len(rows) - 1):
        for j in range(len(rows[0]) - 1):
            f = b.faces.new((V[i][j], V[i + 1][j], V[i + 1][j + 1], V[i][j + 1]))
            for lp, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                lp[uv].uv = (U[ii][jj] * k, W[ii][jj] * k)
    b.normal_update()
    mid = V[HOOD_NT // 2][HOOD_NC + HOOD_NS // 3]
    if mid.normal.y < 0:
        bmesh.ops.reverse_faces(b, faces=b.faces[:])
        b.normal_update()
    n_shell = len(b.verts)
    # The seam down the middle.
    col = V[HOOD_NT // 2][7:HOOD_NC + int(HOOD_NS * 0.8)]
    tube_mesh(b, [v.co + v.normal * 0.0012 for v in col], 0.0016, 6, mi=1)
    n_seam = len(b.verts)
    o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    SC.objects.link(o)
    o.matrix_world = mw
    b.to_mesh(o.data)
    b.free()
    o.data.materials.append(M_HOODIE)
    o.data.materials.append(M_RIB)
    for p in o.data.polygons:
        p.use_smooth = True
    print(name, 'cloth points', n_shell, 'held off the backpack', clamped)
    # The edge sewn into the neckline, back round to a V at the front, each point laid onto the fabric from outside.
    s = bmesh.new()
    rx, ry, zc, TR = rx0 + 0.012, 0.082, COLLAR_TOP - 0.008, 0.0085
    for side in (-1, 1):
        pts = []
        for kk in range(25):
            a = math.pi / 2 + side * math.pi * kk / 24 * 1.07
            dip = 0.03 * max(0.0, -math.sin(a)) ** 6
            z = zc - dip + TILT * (math.sin(a) * ry)
            d = Vector((math.cos(a), math.sin(a), 0))
            hit = tree.ray_cast(Vector((0, NECK_Y, z)) + d * 0.5, -d, 0.6)
            pts.append(hit[0] + hit[1].normalized() * TR * 0.7 if hit[0] is not None else Vector((d.x * rx, NECK_Y + d.y * ry, z)))
        tube_mesh(s, pts, TR, 10, mi=0)
    me = bpy.data.meshes.new('hood_seam')
    s.to_mesh(me)
    s.free()
    extra = bpy.data.objects.new('hood_seam', me)
    SC.objects.link(extra)
    extra.data.materials.append(M_HOODIE)
    extra.data.materials.append(M_RIB)
    for p in extra.data.polygons:
        p.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    for x in (o, extra):
        x.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    HOOD_PARTS[name] = (n_shell, n_seam, len(o.data.vertices))
    HOOD_COLLAR[name] = [sl[4] for sl in slices]
    return o


hood_dn = build_hood_down('V3_hood_down', HOOD_TREE, hood_o)

# ---------- the keeper kit's 22 on the hoodie's back ----------
# Block numerals with rounded outer corners and a slight forward lean, a thin edge round each, laid on the back's fabric
# (like the chain on the front) under where the hood rests, so they move with the hoodie. One material for the numbers
# and one for the edge, so their colours can be picked.
M_KIT_NUM = mat('M_Kit_Number', (0.9, 0.9, 0.88), 0.42, sheen=0.3)
M_KIT_EDGE = mat('M_Kit_Edge', (0.198, 0.028, 0.93), 0.45, sheen=0.3)
KIT_H, KIT_GAP, KIT_EDGE = 0.15, 0.035, 0.0045


def two_outline(k=10):
    # A block 2, 6 wide and 10 tall with strokes 1.7 thick, walked anticlockwise; outer corners rounded, inner ones sharp.
    st = 1.7
    corners = [((0, 0), 0.5), ((6, 0), 0.3), ((6, st), 0.3), ((st, st), 0), ((st, 5 - st / 2), 0), ((6, 5 - st / 2), 1.0), ((6, 10), 1.8),
               ((0, 10), 0.6), ((0, 10 - st), 0.3), ((6 - st, 10 - st), 0), ((6 - st, 5 + st / 2), 0), ((0, 5 + st / 2), 0.4)]
    out = []
    for i, ((x, y), r) in enumerate(corners):
        p, a, c = Vector((x, y)), Vector(corners[i - 1][0]), Vector(corners[(i + 1) % len(corners)][0])
        if not r:
            out.append(p)
            continue
        d0, d1 = (a - p).normalized(), (c - p).normalized()
        q0, q1 = p + d0 * r, p + d1 * r
        mid = p + (d0 + d1).normalized() * r * math.sqrt(2)
        for j in range(k + 1):
            t = j / k
            ang0, ang1 = math.atan2(*(q0 - mid)[::-1]), math.atan2(*(q1 - mid)[::-1])
            da = (ang1 - ang0 + math.pi) % (2 * math.pi) - math.pi
            out.append(mid + Vector((math.cos(ang0 + da * t), math.sin(ang0 + da * t))) * r)
    return out


def grown(poly, e):
    # The outline pushed out by e (corners mitred, as the inner corners are sharp).
    out = []
    n = len(poly)
    for i in range(n):
        a, p, c = poly[i - 1], poly[i], poly[(i + 1) % n]
        n0, n1 = (p - a).normalized(), (c - p).normalized()
        m0, m1 = Vector((n0.y, -n0.x)), Vector((n1.y, -n1.x))
        m = (m0 + m1).normalized()
        out.append(p + m * (e / max(0.35, m.dot(m0))))
    return out


def decal(b, polys, lift, mi):
    # Each outline filled, cut fine enough to follow the back, every point laid onto the hoodie from behind; drawn
    # mirrored so it reads the right way round from behind, facing out of the back.
    for poly in polys:
        t = bmesh.new()
        t.faces.new([t.verts.new((-p.x, 1.0, p.y)) for p in poly])
        t.normal_update()
        bmesh.ops.triangulate(t, faces=t.faces[:], quad_method='BEAUTY', ngon_method='EAR_CLIP')
        for _ in range(2):
            bmesh.ops.subdivide_edges(t, edges=t.edges[:], cuts=1, use_grid_fill=True)
        t.normal_update()
        bmesh.ops.reverse_faces(t, faces=[f for f in t.faces if f.normal.y < 0])
        for v in t.verts:
            hit = HOOD_TREE.ray_cast(Vector((v.co.x, back_y + 0.5, v.co.z)), Vector((0, -1, 0)), 1.0)
            assert hit[0] is not None, 'a point of the 22 missed the hoodie'
            v.co = hit[0] + hit[1].normalized() * lift
        vm = {v: b.verts.new(v.co) for v in t.verts}
        for f in t.faces:
            b.faces.new([vm[v] for v in f.verts]).material_index = mi
        t.free()


hood_low = min((hood_dn.matrix_world @ v.co).z for v in hood_dn.data.vertices[:HOOD_PARTS['V3_hood_down'][0]] if abs(v.co.x) < 0.16 and v.co.y > NECK_Y + 0.04)
KIT_TOP = hood_low - KIT_GAP


def build_22(b):
    u = KIT_H / 10
    shape, gap = [Vector((p.x + 0.1 * p.y, p.y)) for p in two_outline()], 1.2
    digits = [[Vector(((p.x + dx) * u, KIT_TOP - KIT_H + p.y * u)) for p in shape] for dx in (-7 - gap / 2, gap / 2)]
    decal(b, digits, 0.0028, 0)
    decal(b, [grown(d, KIT_EDGE) for d in digits], 0.0021, 1)


kit22 = bpy.data.objects.new('V3_kit_22', bpy.data.meshes.new('V3_kit_22'))
SC.objects.link(kit22)
kit22.matrix_world = mw
bm22 = bmesh.new()
build_22(bm22)
finish(kit22, bm22, 0.0006, 0)
kit22.data.materials.append(M_KIT_NUM)
kit22.data.materials.append(M_KIT_EDGE)
print('kit 22 from', round(KIT_TOP - KIT_H, 3), 'to', round(KIT_TOP, 3), '; the hood down reaches down to', round(hood_low, 3))

# ---------- relaxed cargo pants from simple shapes: a hip block inside the hoodie and straight, slightly tapered legs ----------
# The trouser hem ends just above the sneaker's collar, with the sock between them. It must not come down over the
# collar: the hem follows the calf and the shoe the foot, so a bending ankle would push the collar through the cloth.
PANT_END = 0.2
# The sneaker's collar, and the sock that runs from inside the shoe up into the trouser leg.
COLLAR_Z, SOCK_Z0, SOCK_UP = 0.16, 0.07, 0.25
LEG = {s: (bone_seg('thigh_' + s)[0], bone_seg('calf_' + s)[0], bone_seg('calf_' + s)[1]) for s in 'lr'}
PW, PD = TW * 0.86, TD * 0.84


def build_pants(name):
    radii, end, squeeze = (0.092, 0.082, 0.074), PANT_END, 0.88

    def shape(b):
        z_top, z_crotch = waist_z + 0.03, zb('thigh_l') - 0.07
        rings = [superellipse_ring(b, z_top - (z_top - z_crotch) * i / 8, PW * (1 - 0.1 * i / 8), PD, TCY, 2.6) for i in range(9)]
        skin_rings(b, rings, close_top=Vector((0, TCY, z_top)), close_bottom=Vector((0, TCY, z_crotch)))
        for s in 'lr':
            hip, knee, ankle = LEG[s]
            capsule(b, hip + Vector((0, 0, -0.02)), knee, radii[0], radii[1])
            capsule(b, knee, ankle + Vector((0, 0, -0.04)), radii[1], radii[2])

    o = fused(name, shape, M_PANTS)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.transform(mw)
    cut(bm, (0, 0, waist_z), (0, 0, 1))
    cut(bm, (0, 0, end + 0.03), (0, 0, -1))
    drop_islands(bm, 300)
    L = sorted(loops_of(bm), key=lambda l: -cen(l).z)
    # The waistband goes on the waist itself: the biggest of the openings at the top, not a stray small one.
    top = max((l for l in L if cen(l).z > cen(L[0]).z - 0.02), key=len)
    band(bm, top, cen(top), Vector((0, 0, 1)), 0.02, 0.98)
    # The two legs' hems are the two lowest openings (a stray one higher up must not be taken for a hem).
    print(name, 'openings', [(len(l), tuple(round(c, 3) for c in cen(l))) for l in L])
    hems = [band(bm, loop, cen(loop), Vector((0, 0, -1)), 0.03, squeeze, 2) for loop in L[-2:]]
    # Everything the hoodie covers stays well inside it, so the legs never show through the hem.
    for v in bm.verts:
        p = v.co
        if p.z < HEM_BOTTOM - 0.03:
            continue
        lim = 0.86 if p.z > HEM_BOTTOM + 0.03 else 0.86 + (0.03 - (p.z - HEM_BOTTOM)) / 0.06 * 0.1
        r = (abs(p.x) / TW) ** EXP + (abs(p.y - TCY) / TD) ** EXP
        if r > lim ** EXP:
            f = lim / r ** (1 / EXP)
            v.co = Vector((p.x * f, TCY + (p.y - TCY) * f, p.z))
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary and v.co.z > HEM_BOTTOM - 0.06], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    face_out(bm, name)
    tree = BVHTree.FromBMesh(bm)
    keep_linings(name, bm, [q for hem in hems for q in lining(bm, hem, (0, 0, -1), 0.025, 0.9)])
    finish(o, bm, 0.008, 0, True)
    o.data.materials.append(M_PANTS)
    # Cargo pockets with a flap, on the outside of each thigh low down towards the knee (his ask), projected onto the leg.
    pz = zb('calf_l') + 0.12
    parts = []
    for s in (1, -1):
        hip, knee, _ = LEG['l' if s > 0 else 'r']
        ty = (hip.y + knee.y) / 2
        body_pts = [[Vector((s * 1.0, ty - 0.05 + 0.1 * i / 10, pz - 0.075 + 0.11 * j / 8)) for i in range(11)] for j in range(9)]
        flap_pts = [[Vector((s * 1.0, ty - 0.056 + 0.112 * i / 10, pz + 0.03 + 0.032 * j / 3)) for i in range(11)] for j in range(4)]
        sd = 'l' if s > 0 else 'r'
        parts.append(patch(f'V3_cargo_{sd}', tree, body_pts, Vector((-s, 0, 0)), 0.007, M_POCKET))
        parts.append(patch(f'V3_flap_{sd}', tree, flap_pts, Vector((-s, 0, 0)), 0.014, M_POCKET))
    return o, tree, parts


pants, PANTS_TREE, cargo_parts = build_pants('V3_pants')


# ---------- high-top sneakers, lofted from rounded cross-sections: round toe box, padded collar, a parody swoosh ----------
def sneaker(side):
    s = 1 if side == 'l' else -1
    foot, _ = bone_seg('foot_' + side)
    ball, ball_t = bone_seg('ball_' + side)
    fwd = Vector((ball_t.x - foot.x, ball_t.y - foot.y, 0)).normalized()
    right = Vector((fwd.y, -fwd.x, 0))
    heel = Vector((foot.x, foot.y, 0)) - fwd * 0.07
    length = (Vector((ball_t.x, ball_t.y, 0)) - heel).dot(fwd) + 0.045
    N, K = 24, 28

    def ends(t):
        # Round the heel and the toe in plan view.
        f = 1.0
        if t < 0.1:
            f *= math.sqrt(max(0.0, 1 - ((0.1 - t) / 0.1) ** 2 * 0.7))
        if t > 0.78:
            f *= math.sqrt(max(0.0, 1 - ((t - 0.78) / 0.22) ** 2))
        return f

    def ease(a, b, x):
        x = max(0.0, min(1.0, x))
        return a + (b - a) * (0.5 - 0.5 * math.cos(math.pi * x))

    def upper_prof(t):
        w = (0.046 + 0.014 * math.sin(math.pi * min(1.0, t * 1.15))) * ends(t)
        top = ease(0.168, 0.108, (t - 0.4) / 0.24) if t < 0.64 else ease(0.108, 0.078, (t - 0.64) / 0.16)
        if t > 0.78:
            top = 0.03 + (top - 0.03) * (0.45 + 0.55 * math.sqrt(max(0.0, 1 - ((t - 0.78) / 0.22) ** 2)))
        return w, 0.026, top

    def sole_prof(t):
        w = (0.052 + 0.014 * math.sin(math.pi * min(1.0, t * 1.15))) * max(ends(t), 0.25 if 0.05 < t < 0.95 else 0.0)
        spring = max(0.0, t - 0.82) * 0.12
        return w, spring, 0.03 + spring * 0.4

    def stripe_prof(t):
        w = (0.0535 + 0.014 * math.sin(math.pi * min(1.0, t * 1.15))) * max(ends(t), 0.25 if 0.05 < t < 0.95 else 0.0)
        spring = max(0.0, t - 0.82) * 0.12
        return w, 0.029 + spring * 0.4, 0.036 + spring * 0.4

    def loft(name, material, prof, t0=0.0, t1=1.0, ex=0.6, ez=0.75):
        b = bmesh.new()
        rings = []
        for i in range(K + 1):
            t = t0 + (t1 - t0) * i / K
            w, z0, z1 = prof(t)
            w = max(w, 0.004)
            base = heel + fwd * (t * length)
            ring = []
            for j in range(N):
                a = 2 * math.pi * j / N
                cx, cz = math.cos(a), math.sin(a)
                rx = math.copysign(abs(cx) ** ex, cx) * w
                rz = (z0 + z1) / 2 + math.copysign(abs(cz) ** ez, cz) * (z1 - z0) / 2
                ring.append(b.verts.new(base + right * rx + Vector((0, 0, rz))))
            rings.append(ring)
        for i in range(K):
            for j in range(N):
                b.faces.new((rings[i][j], rings[i][(j + 1) % N], rings[i + 1][(j + 1) % N], rings[i + 1][j]))
        for ring, t in ((rings[0], t0), (rings[-1], t1)):
            w, z0, z1 = prof(t)
            c = b.verts.new(heel + fwd * (t * length + (0.004 if t > 0.5 else -0.004)) + Vector((0, 0, (z0 + z1) / 2)))
            for j in range(N):
                b.faces.new((ring[j], ring[(j + 1) % N], c))
        bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
        tree = BVHTree.FromBMesh(b)
        o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
        SC.objects.link(o)
        b.to_mesh(o.data)
        b.free()
        o.data.materials.append(material)
        for p in o.data.polygons:
            p.use_smooth = True
        o.modifiers.new('sub', 'SUBSURF').levels = 1
        return o, tree

    upper, tree = loft('V3_upper_' + side, M_SHOE, upper_prof, 0.0, 0.995)
    sole_o, _ = loft('V3_sole_' + side, M_SOLE, sole_prof, 0.0, 1.0, 0.45, 0.4)
    stripe, _ = loft('V3_midline_' + side, M_ACCENT, stripe_prof, 0.0, 1.0, 0.45, 0.3)

    def onto(p, d, lift):
        hit = tree.ray_cast(p - d * 0.3, d, 0.6)
        return hit[0] + hit[1] * lift if hit[0] is not None else None

    b = bmesh.new()
    # Laces: crossed between six pairs of eyelets, every point laid on the instep so none floats, with a bar across
    # the top and the bottom pair.
    def eyelet(k, sd):
        t = 0.47 + k * 0.042
        return heel + fwd * (t * length) + right * (sd * upper_prof(t)[0] * 0.5)

    def lace(a, c, n=9):
        pts = [onto(a.lerp(c, i / n) + Vector((0, 0, 0.3)), Vector((0, 0, -1)), 0.0032) for i in range(n + 1)]
        if None not in pts:
            tube_mesh(b, pts, 0.0027, 6)

    for k in range(6):
        for sd in (1, -1):
            q = onto(eyelet(k, sd) + Vector((0, 0, 0.3)), Vector((0, 0, -1)), 0.002)
            if q is not None:
                g = bmesh.ops.create_icosphere(b, subdivisions=1, radius=0.0042)
                bmesh.ops.translate(b, vec=q, verts=g['verts'])
            if k < 5:
                lace(eyelet(k, sd), eyelet(k + 1, -sd))
    lace(eyelet(0, 1), eyelet(0, -1))
    lace(eyelet(5, 1), eyelet(5, -1))
    laces = bpy.data.objects.new('V3_laces_' + side, bpy.data.meshes.new('V3_laces_' + side))
    SC.objects.link(laces)
    b.to_mesh(laces.data)
    b.free()
    laces.data.materials.append(M_LACE)
    # The parody swoosh (a wave, not the real mark) on both sides, plus a heel tab and a padded collar.
    b = bmesh.new()
    for sd in (1, -1):
        prev = None
        for i in range(25):
            u = i / 24
            t = 0.16 + 0.5 * u
            zc = 0.088 + 0.02 * math.sin(2 * math.pi * u * 1.25) + 0.012 * u
            half = 0.0065 * math.sin(math.pi * (0.08 + 0.84 * u)) + 0.002
            base = heel + fwd * (t * length)
            pts = [onto(base + right * (sd * 0.2) + Vector((0, 0, zc + dz)), -right * sd, 0.0025) for dz in (-half, half)]
            if None in pts:
                prev = None
                continue
            cur = [b.verts.new(p) for p in pts]
            if prev:
                b.faces.new((prev[0], cur[0], cur[1], prev[1]) if sd > 0 else (prev[1], cur[1], cur[0], prev[0]))
            prev = cur
    tab = onto(heel + Vector((0, 0, 0.145)) - fwd * 0.2, fwd, 0.006)
    if tab is not None:
        g = bmesh.ops.create_cube(b, size=1.0)
        bmesh.ops.scale(b, vec=Vector((0.008, 0.026, 0.04)), verts=g['verts'])
        bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(math.atan2(fwd.y, fwd.x), 3, 'Z'), verts=g['verts'])
        bmesh.ops.translate(b, vec=tab, verts=g['verts'])
    logo = bpy.data.objects.new('V3_swoosh_' + side, bpy.data.meshes.new('V3_swoosh_' + side))
    SC.objects.link(logo)
    b.to_mesh(logo.data)
    b.free()
    logo.data.materials.append(M_ACCENT)
    for p in logo.data.polygons:
        p.use_smooth = True
    for p in laces.data.polygons:
        p.use_smooth = True
    # A padded collar round the leg and a tongue standing in front of it.
    ank = Vector((foot.x, foot.y, 0.0))
    b = bmesh.new()
    cc = ank - fwd * 0.004 + Vector((0, 0, COLLAR_Z))
    R1, R2, rt = 0.043, 0.04, 0.0105
    rings = []
    for i in range(28):
        a = 2 * math.pi * i / 28
        c = cc + fwd * (math.cos(a) * R1) + right * (math.sin(a) * R2) + Vector((0, 0, -0.006 * math.cos(a)))
        out = (fwd * math.cos(a) * R2 + right * math.sin(a) * R1).normalized()
        rings.append([b.verts.new(c + out * (math.cos(q) * rt) + Vector((0, 0, math.sin(q) * rt * 1.25))) for q in (2 * math.pi * j / 10 for j in range(10))])
    for i in range(28):
        for j in range(10):
            b.faces.new((rings[i][j], rings[(i + 1) % 28][j], rings[(i + 1) % 28][(j + 1) % 10], rings[i][(j + 1) % 10]))
    g = bmesh.ops.create_cube(b, size=1.0)
    bmesh.ops.scale(b, vec=Vector((0.013, 0.05, 0.062)), verts=g['verts'])
    bmesh.ops.bevel(b, geom=[e for e in b.edges if all(v in g['verts'] for v in e.verts)], offset=0.005, segments=3, profile=0.5, affect='EDGES')
    tv = [v for v in b.verts if not any(v in r for r in rings)]
    bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(math.radians(-16), 3, 'Y'), verts=tv)
    bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(math.atan2(fwd.y, fwd.x), 3, 'Z'), verts=tv)
    bmesh.ops.translate(b, vec=cc + fwd * (R1 + 0.004) + Vector((0, 0, 0.004)), verts=tv)
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    collar = bpy.data.objects.new('V3_collar_' + side, bpy.data.meshes.new('V3_collar_' + side))
    SC.objects.link(collar)
    b.to_mesh(collar.data)
    b.free()
    collar.data.materials.append(M_SHOE)
    for p in collar.data.polygons:
        p.use_smooth = True
    parts = (upper, sole_o, stripe, laces, logo, collar)
    for o in parts:
        o.vertex_groups.new(name='foot_' + side)
        o.vertex_groups.new(name='ball_' + side)
        for v in o.data.vertices:
            t = (v.co - heel).dot(fwd) / length
            wb = max(0.0, min(1.0, (t - 0.55) / 0.15))
            o.vertex_groups['foot_' + side].add([v.index], 1 - wb, 'REPLACE')
            if wb > 0:
                o.vertex_groups['ball_' + side].add([v.index], wb, 'REPLACE')
    return parts


def sock(side):
    # A ribbed sock from inside the shoe up the leg into the trousers, bending at the ankle: whatever the pose, what
    # shows between the collar and the hem is the sock, never the room behind.
    knee, ankle = bone_seg('calf_' + side)
    up = (knee - ankle).normalized()
    x = Vector((1, 0, 0))
    x = (x - up * x.dot(up)).normalized()
    y = up.cross(x)
    low = Vector((ankle.x, ankle.y, SOCK_Z0))
    stations = [(low, 0.034), (low.lerp(ankle, 0.5), 0.036), (ankle, 0.037)] + [(ankle + up * d, r) for d, r in ((0.035, 0.038), (0.08, 0.041), (0.13, 0.045), (0.18, 0.048), (SOCK_UP, 0.049))]
    b = bmesh.new()
    uv = b.loops.layers.uv.new('UVMap')
    N = 20
    rings, vs = [], []
    run = 0.0
    for i, (c, r) in enumerate(stations):
        if i:
            run += (c - stations[i - 1][0]).length
        rings.append([b.verts.new(c + (x * math.cos(a) + y * math.sin(a)) * r) for a in (2 * math.pi * j / N for j in range(N))])
        vs.append(run)
    for i in range(len(rings) - 1):
        for j in range(N):
            f = b.faces.new((rings[i][j], rings[i][(j + 1) % N], rings[i + 1][(j + 1) % N], rings[i + 1][j]))
            for lp, (u, v) in zip(f.loops, ((j / N, vs[i]), ((j + 1) / N, vs[i]), ((j + 1) / N, vs[i + 1]), (j / N, vs[i + 1]))):
                lp[uv].uv = (u * 4, v * 4)
    for ring, c in ((rings[0], stations[0][0]), (rings[-1], stations[-1][0])):
        m = b.verts.new(c)
        for j in range(N):
            b.faces.new((ring[j], ring[(j + 1) % N], m))
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    o = bpy.data.objects.new('V3_sock_' + side, bpy.data.meshes.new('V3_sock_' + side))
    SC.objects.link(o)
    b.to_mesh(o.data)
    b.free()
    o.data.materials.append(M_SOCK)
    for p in o.data.polygons:
        p.use_smooth = True
    for n in ('foot_', 'calf_'):
        o.vertex_groups.new(name=n + side)
    for v in o.data.vertices:
        k = max(0.0, min(1.0, ((v.co - ankle).dot(up) + 0.012) / 0.06))
        k = k * k * (3 - 2 * k)
        o.vertex_groups['calf_' + side].add([v.index], k, 'REPLACE')
        o.vertex_groups['foot_' + side].add([v.index], 1 - k, 'REPLACE')
    return o


shoe_parts = sneaker('l') + sneaker('r') + (sock('l'), sock('r'))

# ---------- the toy body: only the hands show (a thumb and three chunky fingers); clothes and the neck socket cover the rest ----------
# How far the hand reaches up the sleeve; where its edge starts beside the ring finger's middle, how far round it is
# rounded, how near the ring finger's second joint that may go, and how strongly the edge bulges (0 flat, 1 full);
# how far the wrist may reach from the forearm's middle line inside the cuff, which is 0.048 wide.
HAND_BACK, HAND_EDGE, HAND_ROUND, HAND_WEB, HAND_PULL, HAND_WRIST = 0.05, 0.004, 0.014, 0.015, 0.5, 0.036


def close(bm, loop, dl, rings):
    # Fills an opening with rings of triangles about as big as the ones round it, and gives back the points it added.
    c, k, ring, out = cen(loop), len(loop), set(loop), []
    for i in range(rings):
        res = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary and e.verts[0] in ring and e.verts[1] in ring])
        ring = {g for g in res['geom'] if isinstance(g, bmesh.types.BMVert)}
        for v in ring:
            v.co = c + (v.co - c) * ((rings - i) / (rings + 1 - i))
        out += ring
    mid = bm.verts.new(c)
    for e in [e for e in bm.edges if e.is_boundary and e.verts[0] in ring and e.verts[1] in ring]:
        bm.faces.new((e.verts[0], e.verts[1], mid))
    for v in ring:
        for g, x in v[dl].items():
            mid[dl][g] = mid[dl].get(g, 0) + x / k
    return out + [mid]


def fair(bm, free, pull):
    # The smoothest surface over the points `free`; the more `pull`, the more it leaves its rim along the rim's own slope.
    near = {w for v in free for e in v.link_edges for w in e.verts}
    col = {v: i for i, v in enumerate(free)}
    A, B = np.zeros((len(near), len(free))), np.zeros((len(near), 3))
    for r, v in enumerate(near):
        ring = [e.other_vert(v) for e in v.link_edges]
        m = 1.0 if v in col else pull
        for w, k in [(v, m)] + [(w, -m / len(ring)) for w in ring]:
            if w in col:
                A[r, col[w]] += k
            else:
                B[r] -= k * np.array(w.co)
    for v, x in zip(free, np.linalg.lstsq(A, B, rcond=None)[0]):
        v.co = Vector(x)


def toy_hand(side):
    # The model's skin is cut along its texture's seams, one piece for the back of the hand and one for the palm: it is sewn
    # up first, or the two are cut and smoothed apart and the hand has no palm. The end reaches up the sleeve and is held
    # there by the forearm, so a bent wrist does not bring it out of the cuff.
    of = {g.index: g.name for g in body.vertex_groups}

    def holds(f):
        fw = {}
        for v in f.verts:
            for g, x in v[dl].items():
                fw[of[g]] = fw.get(of[g], 0) + x
        return dom(fw)

    ax, end = FORE[side], WRIST[side] - FORE[side] * HAND_BACK
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.transform(mw)
    dl = bm.verts.layers.deform.active
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median() - end).dot(ax) < -0.04], context='FACES')
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=end, plane_no=-ax, clear_outer=True)
    # The little finger goes with the knuckle it stood on, or a knob stays: beside the ring finger the edge starts
    # HAND_EDGE out from that finger's middle, and is rounded from there.
    ring, tip = bone_seg('ring_01_' + side)
    out = bone_seg('pinky_01_' + side)[0] - ring
    out = (out - ax * out.dot(ax)).normalized()
    beside = lambda p: (p - ring).dot(out) > HAND_EDGE and (p - WRIST[side]).dot(ax) > 0.05
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if beside(f.calc_center_median()) and holds(f).startswith(('pinky', 'hand'))], context='FACES')
    drop_islands(bm, 300)
    wrist, gap = sorted(loops_of(bm), key=lambda l: (cen(l) - end).dot(ax))
    close(bm, wrist, dl, 1)
    inside = set(close(bm, gap, dl, 3))
    rim = [v.co.copy() for v in gap]
    free = [v for v in bm.verts if v in inside or (min((v.co - q).length for q in rim) < HAND_ROUND and (tip - v.co).dot(ax) > HAND_WEB)]
    fair(bm, free, HAND_PULL)
    # No little finger is left to move: its hold on the skin beside it goes to the hand.
    hand = body.vertex_groups['hand_' + side].index
    for v in bm.verts:
        for g, x in list(v[dl].items()):
            if of[g].startswith('pinky'):
                v[dl][hand] = v[dl].get(hand, 0) + x
                del v[dl][g]
    # The bones' hold runs evenly over the new edge, or it creases when the ring finger bends.
    for _ in range(10):
        mixed = [{} for _ in free]
        for v, w in zip(free, mixed):
            for e in v.link_edges:
                for g, x in e.other_vert(v)[dl].items():
                    w[g] = w.get(g, 0) + x / len(v.link_edges)
        for v, w in zip(free, mixed):
            v[dl].clear()
            for g, x in w.items():
                v[dl][g] = x
    # The root of the thumb is wider than the cuff: it narrows to the wrist before it goes in, or it stands through the cloth.
    for v in bm.verts:
        t = (v.co - WRIST[side]).dot(ax)
        on = WRIST[side] + ax * t
        v.co = on + (v.co - on) * min(1.0, (HAND_WRIST + 1.6 * max(0.0, t - 0.015)) / max((v.co - on).length, 1e-6))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * 0.003
    for _ in range(3):
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.transform(mw.inverted())
    me = bpy.data.meshes.new('hand_' + side)
    bm.to_mesh(me)
    bm.free()
    return me


bm = bmesh.new()
for me in [toy_hand(s) for s in 'lr']:
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
bm.to_mesh(body.data)
bm.free()
# The toy paint is one plain colour: the model's texture places, its white vertex colours and its own normals go.
for a in [a.name for a in body.data.attributes if a.name.startswith(('UVMap', 'Color')) or a.name in ('custom_normal', 'sharp_edge', 'sharp_face')]:
    body.data.attributes.remove(body.data.attributes[a])
body.name = 'V3_body'
for p in body.data.polygons:
    p.use_smooth = True
print('hands verts', len(body.data.vertices), 'cuffs', {s: (tuple(round(x, 3) for x in CUFF[s][0]), round(CUFF[s][2], 3)) for s in 'lr'})


def rig_to(o, groups):
    keep = o.matrix_world.copy()
    o.parent = arm
    o.matrix_parent_inverse = Matrix()
    o.matrix_world = keep
    for m in list(o.modifiers):
        if m.type == 'ARMATURE':
            o.modifiers.remove(m)
    if isinstance(groups, str):
        o.vertex_groups.clear()
        o.vertex_groups.new(name=groups).add(range(len(o.data.vertices)), 1.0, 'REPLACE')
    elif groups is not None:
        dt = o.modifiers.new('dt', 'DATA_TRANSFER')
        dt.object = groups
        dt.use_vert_data = True
        dt.data_types_verts = {'VGROUP_WEIGHTS'}
        dt.vert_mapping = 'POLYINTERP_NEAREST'
        dt.layers_vgroup_select_src = 'ALL'
        dt.layers_vgroup_select_dst = 'NAME'
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.datalayout_transfer(modifier='dt')
        bpy.ops.object.modifier_apply(modifier='dt')
    o.modifiers.new('Armature', 'ARMATURE').object = arm


before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=UBC + '/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf')
new = [o for o in bpy.data.objects if o not in before]
full = next(o for o in new if o.type == 'MESH' and o.name.startswith('SuperHero_Male'))
fmw = full.matrix_world.copy()
full.parent = None
full.matrix_world = fmw
for o in new:
    if o is not full:
        bpy.data.objects.remove(o)
for m in list(full.modifiers):
    full.modifiers.remove(m)
reshape(full)
def smooth_weights(o, iters=25):
    # Garments sit away from the body, so the copied weights jump between bones; diffuse them over the surface.
    names = [g.name for g in o.vertex_groups]
    nv = len(o.data.vertices)
    Wt = np.zeros((nv, len(names)), dtype=np.float64)
    for v in o.data.vertices:
        for g in v.groups:
            Wt[v.index, g.group] = g.weight
    # Linings are left out: a lining's floor joins every point round an opening to one middle point, and smoothing
    # across it would bleed the left side's weights into the right (they take their edge's weights afterwards).
    lined = {vi for vi, _ in LINING_SRC.get(o.name, [])}
    e = np.array([ed.vertices[:] for ed in o.data.edges if ed.vertices[0] not in lined and ed.vertices[1] not in lined], dtype=np.int64)
    deg = np.bincount(e.ravel(), minlength=nv).astype(np.float64)[:, None]
    for _ in range(iters):
        S = np.zeros_like(Wt)
        np.add.at(S, e[:, 0], Wt[e[:, 1]])
        np.add.at(S, e[:, 1], Wt[e[:, 0]])
        Wt = 0.5 * Wt + 0.5 * S / np.maximum(deg, 1)
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9)
    for gi, name in enumerate(names):
        g = o.vertex_groups[name]
        col = Wt[:, gi]
        g.remove(range(nv))
        for vi in np.nonzero(col > 0.002)[0]:
            g.add([int(vi)], float(col[vi]), 'REPLACE')


for o in (hood_o, pants):
    rig_to(o, full)
    smooth_weights(o)


def hang_from_hips(o, z_top, span, most=1.0):
    if 'pelvis' not in o.vertex_groups:
        o.vertex_groups.new(name='pelvis')
    idx = {g.index: g.name for g in o.vertex_groups}
    pel = o.vertex_groups['pelvis']
    for v in o.data.vertices:
        k = most * max(0.0, min(1.0, (z_top - (o.matrix_world @ v.co).z) / span))
        if not k:
            continue
        moved = 0.0
        for g in v.groups:
            if idx[g.group].startswith(('thigh', 'calf')):
                moved += g.weight * k
                g.weight *= 1 - k
        if moved:
            pel.add([v.index], moved, 'ADD')


hang_from_hips(hood_o, waist_z + 0.02, 0.12, 0.6)
smooth_weights(hood_o, 6)
rig_to(pocket, hood_o)
# The hood down moves with the hoodie it lies on.
rig_to(hood_dn, hood_o)
hood_weights(hood_dn, hood_o)
for o in cargo_parts:
    rig_to(o, pants)
rig_to(kit22, hood_o)
for o in shoe_parts:
    rig_to(o, None)
# The hood follows the head above the collar. The TV case is a rigid box on the head, so its hood is all the head's from
# the collar's top edge up: with its lower part on the neck, the case's lower corners came through it whenever the head
# turned or nodded, crouched most of all (a light patch at the hood's lower edge).
for hu, lo, hi in ((hood_up, COLLAR_TOP + 0.01, COLLAR_TOP + 0.11), (hood_up_tv, COLLAR_TOP - 0.01, COLLAR_TOP + 0.01)):
    rig_to(hu, None)
    hu.vertex_groups.new(name='neck_01')
    hu.vertex_groups.new(name='Head')
    for v in hu.data.vertices:
        wh = max(0.0, min(1.0, (v.co.z - lo) / (hi - lo)))
        hu.vertex_groups['Head'].add([v.index], wh, 'REPLACE')
        hu.vertex_groups['neck_01'].add([v.index], 1 - wh, 'REPLACE')


for o in (hood_o, pants):
    settle_linings(o)


# Nothing pokes through a hood: every head's points, down to well below the hood's middle, must sit inside it (inside
# the fabric, which thickens inward), apart from the face opening at the front. Prints how many do not, per head; the
# build stops if any head breaks through.
def through(head_names, C, R):
    n = 0
    for name in head_names:
        o = bpy.data.objects[name]
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            if p.z < C.z - 0.6 * R[2] or p.y < HC.y - 0.1 + 0.25 * (p.z - C.z):
                continue
            e = (p.x / R[0]) ** 2 + ((p.y - C.y) / R[1]) ** 2 + ((p.z - C.z) / R[2]) ** 2
            if e > 0.84:
                n += 1
                if n <= 12:
                    print('  through:', name, 'at', tuple(round(x, 3) for x in (p - C)), 'reach', round(e, 3))
    return n


bpy.data.objects.remove(full)


def piece(name, build, materials, bone='Head', smooth=True):
    b = bmesh.new()
    build(b)
    o = bpy.data.objects.new(name, bpy.data.meshes.new(name))
    SC.objects.link(o)
    b.to_mesh(o.data)
    b.free()
    for m in (materials if isinstance(materials, list) else [materials]):
        o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    rig_to(o, bone)
    return o


def rbox(b, size, center, bevel=0.0, seg=3, mi=0):
    before = set(b.faces)
    g = bmesh.ops.create_cube(b, size=1.0)
    bmesh.ops.scale(b, vec=Vector(size), verts=g['verts'])
    bmesh.ops.translate(b, vec=Vector(center), verts=g['verts'])
    if bevel:
        bmesh.ops.bevel(b, geom=list({e for v in g['verts'] for e in v.link_edges}), offset=bevel, segments=seg, profile=0.5, affect='EDGES')
    faces = [f for f in b.faces if f not in before]
    for f in faces:
        f.material_index = mi
    return faces


def cyl(b, r1, r2, depth, center, axis='Z', seg=24, cap=True, mi=0):
    before = set(b.faces)
    g = bmesh.ops.create_cone(b, cap_ends=cap, segments=seg, radius1=r1, radius2=r2, depth=depth)
    if axis == 'X':
        bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=g['verts'])
    elif axis == 'Y':
        bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=g['verts'])
    bmesh.ops.translate(b, vec=Vector(center), verts=g['verts'])
    for f in b.faces:
        if f not in before:
            f.material_index = mi


def sphere(b, size, center, mi=0, sub=3):
    before = set(b.faces)
    g = bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1.0)
    bmesh.ops.scale(b, vec=Vector(size), verts=g['verts'])
    bmesh.ops.translate(b, vec=Vector(center), verts=g['verts'])
    for f in b.faces:
        if f not in before:
            f.material_index = mi


def screen(b, w, h, center, mi, round_r=0.0, segs=48):
    uv = b.loops.layers.uv.verify()
    c = Vector(center)
    if round_r:
        mid = b.verts.new(c)
        ring = [b.verts.new(c + Vector((math.cos(2 * math.pi * i / segs) * round_r, 0, math.sin(2 * math.pi * i / segs) * round_r))) for i in range(segs)]
        for i in range(segs):
            f = b.faces.new((mid, ring[(i + 1) % segs], ring[i]))
            f.material_index = mi
            for l in f.loops:
                p = l.vert.co - c
                l[uv].uv = (0.5 + p.x / (2 * round_r), 0.5 + p.z / (2 * round_r))
        return
    hw, hh = w / 2, h / 2
    vs = [b.verts.new(c + Vector(p)) for p in ((-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh))]
    f = b.faces.new(vs)
    f.material_index = mi
    for l, t in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        l[uv].uv = t


M_TV = mat('M_TV_Case', (0.8, 0.79, 0.76), 0.45)
M_TV_TRIM = mat('M_TV_Trim', (0.3, 0.31, 0.34), 0.35, metal=0.4)
M_SCREEN_TV = mat('M_TV_Screen', (0, 0, 0), 0.15, emit=(0.15, 0.9, 0.78), strength=1.5)
M_HELMET = mat('M_Helmet', (0.82, 0.81, 0.78), 0.35)
M_VISOR = mat('M_Visor', (0.012, 0.014, 0.02), 0.08, metal=0.2)
M_LED = mat('M_Visor_Face', (0, 0, 0), 0.5, emit=(0.15, 0.9, 0.78), strength=2.2)
M_SCREEN_EMOJI = mat('M_Emoji_Screen', (0, 0, 0), 0.15, emit=(1.0, 0.82, 0.3), strength=1.6)
M_RING = mat('M_Ring', (0.15, 0.9, 0.78), 0.4, emit=(0.15, 0.9, 0.78), strength=2.5)
M_VOID = mat('M_Void', (0.0, 0.0, 0.0), 1.0)
M_EYES = mat('M_Eye_Glow', (0, 0, 0), 0.5, emit=(0.2, 1.0, 0.85), strength=6)
M_CURL = mat('M_Hair', (0.06, 0.05, 0.05), 0.6)
M_BEARD = mat('M_Beard', (0.33, 0.3, 0.28), 0.9)
M_FACE = mat('M_Toy_Face', (0.02, 0.018, 0.018), 0.3)

# The neck socket every head sits in: a short soft-white neck with a ring around it.
socket_z = head_pivot.z - 0.005


def build_socket(b):
    # The neck runs from well inside the hoodie up into the ring, so no gap shows at any neckline.
    n0, n1 = neck_z - 0.075, socket_z + 0.02
    cyl(b, 0.05, 0.046, n1 - n0, (0, neck_c.y + 0.004, (n0 + n1) / 2), seg=32, mi=0)
    before = set(b.faces)
    g = bmesh.ops.create_cone(b, cap_ends=False, segments=32, radius1=0.062, radius2=0.058, depth=0.022)
    bmesh.ops.translate(b, vec=Vector((0, neck_c.y + 0.004, socket_z + 0.02)), verts=g['verts'])
    for f in b.faces:
        if f not in before:
            f.material_index = 1


socket = piece('V3_socket', build_socket, [M_TOY, M_SOCKET], bone='neck_01')
PLUG = (0, neck_c.y + 0.004, socket_z + 0.045)


def build_tv(b):
    c = HC + Vector((0, -0.005, 0.03))
    rbox(b, (0.33, 0.28, 0.27), c, 0.04, mi=0)
    rbox(b, (0.265, 0.02, 0.205), c + Vector((-0.015, -0.138, 0)), 0.03, mi=1)
    screen(b, 0.235, 0.18, c + Vector((-0.015, -0.151, 0)), 2)
    for k in range(2):
        cyl(b, 0.016, 0.016, 0.016, c + Vector((0.138, -0.138, 0.04 - k * 0.065)), axis='Y', mi=1)
    for k in range(5):
        rbox(b, (0.004, 0.15, 0.01), c + Vector((0.166, 0.03, -0.065 + k * 0.028)), mi=1)


tv = piece('V3_head_tv', build_tv, [M_TV, M_TV_TRIM, M_SCREEN_TV, M_RING], smooth=False)
for p in tv.data.polygons:
    p.use_smooth = p.material_index != 2
TV_BOTTOM = HC.z + 0.03 - 0.135


# A head that sits straight on the neck with no ring (his ask): the neck runs from inside the hoodie up into the head and
# bends with it, so no gap opens as it turns.
def neck_piece(name, top):
    def build(b):
        n0, n1, N, R = neck_z - 0.075, top, 32, 12
        rings = []
        for k in range(R + 1):
            z = n0 + (n1 - n0) * k / R
            r = 0.05 + (0.046 - 0.05) * k / R
            rings.append([b.verts.new((math.cos(2 * math.pi * j / N) * r, neck_c.y + 0.004 + math.sin(2 * math.pi * j / N) * r, z)) for j in range(N)])
        for a, c in zip(rings, rings[1:]):
            for j in range(N):
                b.faces.new((a[j], a[(j + 1) % N], c[(j + 1) % N], c[j]))
        for ring, z, flip in ((rings[0], n0, True), (rings[-1], n1, False)):
            m = b.verts.new((0, neck_c.y + 0.004, z))
            for j in range(N):
                b.faces.new((ring[(j + 1) % N], ring[j], m) if flip else (ring[j], ring[(j + 1) % N], m))
        b.normal_update()
    o = piece(name, build, M_TOY, bone='neck_01')
    o.vertex_groups.new(name='Head')
    for v in o.data.vertices:
        k = max(0.0, min(1.0, (v.co.z - (head_pivot.z - 0.01)) / 0.045))
        k = k * k * (3 - 2 * k)
        o.vertex_groups['Head'].add([v.index], k, 'REPLACE')
        o.vertex_groups['neck_01'].add([v.index], 1 - k, 'REPLACE')
    return o


tv_neck = neck_piece('V3_head_tv_neck', TV_BOTTOM + 0.015)


def build_tv_antennas(b):
    c = HC + Vector((0, -0.005, 0.03))
    for s in (-1, 1):
        before = set(b.faces)
        g = bmesh.ops.create_cone(b, cap_ends=True, segments=8, radius1=0.005, radius2=0.0025, depth=0.16)
        bmesh.ops.rotate(b, cent=Vector(), matrix=Matrix.Rotation(s * 0.45, 3, 'Y'), verts=g['verts'])
        bmesh.ops.translate(b, vec=c + Vector((s * 0.07, 0.02, 0.21)), verts=g['verts'])
        for f in b.faces:
            if f not in before:
                f.material_index = 1
        sphere(b, (0.013, 0.013, 0.013), c + Vector((s * 0.105, 0.02, 0.28)), mi=3, sub=2)
tv_antennas = piece('V3_head_tv_antennas', build_tv_antennas, [M_TV, M_TV_TRIM, M_SCREEN_TV, M_RING])


def build_helmet(b):
    sphere(b, (0.155, 0.17, 0.178), HC + Vector((0, 0.005, 0)), mi=0)
    for s in (-1, 1):
        cyl(b, 0.05, 0.046, 0.034, HC + Vector((s * 0.153, 0.012, -0.005)), axis='X', mi=0)
        cyl(b, 0.036, 0.036, 0.006, HC + Vector((s * 0.172, 0.012, -0.005)), axis='X', cap=False, mi=1)
    cyl(b, 0.05, 0.058, 0.04, PLUG, mi=2)


helmet = piece('V3_head_helmet', build_helmet, [M_HELMET, M_RING, M_SOCKET])


def build_visor(b):
    sphere(b, (0.158, 0.174, 0.182), HC + Vector((0, 0.005, 0)))
    cut(b, (0, HC.y - 0.07, 0), (0, 1, 0))
    cut(b, (0, 0, HC.z + 0.075), (0, 0, 1))
    cut(b, (0, 0, HC.z - 0.085), (0, 0, -1))


visor = piece('V3_head_visor', build_visor, M_VISOR)


def build_leds(b):
    for gx in range(-3, 4):
        for gz in range(-1, 2):
            x, z = gx * 0.019, gz * 0.019
            y = HC.y + 0.005 - math.sqrt(max(0.0, 1 - (x / 0.158) ** 2 - (z / 0.182) ** 2)) * 0.174 - 0.004
            sphere(b, (0.0055, 0.0055, 0.0055), (x, y, HC.z + z), sub=1)


leds = piece('V3_head_visor_face', build_leds, M_LED)


EMOJI_C, EMOJI_R, EMOJI_D = HC + Vector((0, 0.025, -0.012)), 0.172, 0.165


def build_emoji(b):
    # A round head behind the screen (his ask), down round the neck like the visor so the socket's ring hides inside.
    c, R, D, U, V, CUT = EMOJI_C, EMOJI_R, EMOJI_D, 48, 20, 7
    rows = []
    for k in range(CUT, V + 1):
        t = math.pi * k / V
        if k == V:
            rows.append([b.verts.new(c + Vector((0, D, 0)))])
            continue
        rows.append([b.verts.new(c + Vector((math.cos(2 * math.pi * j / U) * R * math.sin(t), -D * math.cos(t), math.sin(2 * math.pi * j / U) * R * math.sin(t)))) for j in range(U)])
    for a, d in zip(rows, rows[1:]):
        for j in range(U):
            q = (a[(j + 1) % U], a[j], d[0]) if len(d) == 1 else (a[(j + 1) % U], a[j], d[j], d[(j + 1) % U])
            b.faces.new(q).material_index = 0
    face_y, rim = c.y - D * math.cos(math.pi * CUT / V), R * math.sin(math.pi * CUT / V)
    screen(b, 0, 0, (c.x, face_y - 0.001, c.z), 0, round_r=rim)
    cyl(b, rim + 0.003, rim + 0.003, 0.014, (c.x, face_y + 0.002, c.z), axis='Y', seg=U, cap=False, mi=1)
    screen(b, 0, 0, (c.x, face_y - 0.0025, c.z), 2, round_r=rim - 0.012)


emoji = piece('V3_head_emoji', build_emoji, [M_TV, M_RING, M_SCREEN_EMOJI])
# The ring must stay inside the emoji head at full size and at the page's 90% head (scaled about the head's pivot).
RING = [v.co.copy() for p in socket.data.polygons if p.material_index == 1 for v in (socket.data.vertices[i] for i in p.vertices)]
for size in (1.0, 0.9):
    at = head_pivot + (EMOJI_C - head_pivot) * size
    reach = max((p.x / (EMOJI_R * size)) ** 2 + ((p.y - at.y) / (EMOJI_D * size)) ** 2 + ((p.z - at.z) / (EMOJI_R * size)) ** 2 for p in RING)
    print(f'socket ring inside the emoji head at {size:.0%}: reach {reach:.2f} (under 1 is inside)')
    assert reach < 0.96, 'the socket ring shows under the emoji head'


def build_void(b):
    sphere(b, (0.125, 0.07, 0.15), HC + Vector((0, -0.05, -0.01)), mi=0)
    for s in (-1, 1):
        sphere(b, (0.024, 0.008, 0.014), HC + Vector((s * 0.046, -0.117, 0.018)), mi=1, sub=2)


void = piece('V3_head_void', build_void, [M_VOID, M_EYES])
def build_void_full(b):
    sphere(b, (0.15, 0.163, 0.172), HC + Vector((0, 0.005, 0)), mi=0)
    for s in (-1, 1):
        sphere(b, (0.026, 0.009, 0.015), HC + Vector((s * 0.05, -0.153, 0.02)), mi=1, sub=2)
    # With the hood down the neck is black too, from inside the hoodie up into the head; the white socket is hidden.
    n0, n1 = neck_z - 0.075, socket_z + 0.07
    cyl(b, 0.051, 0.05, n1 - n0, (0, neck_c.y + 0.004, (n0 + n1) / 2), seg=32, mi=0)
void_full = piece('V3_head_void_full', build_void_full, [M_VOID, M_EYES])


# The toy version of his head for the mosaic achievement: an egg head, sculpted curls and a beard shape.
def merge(b, src, mi):
    vm = {v: b.verts.new(v.co) for v in src.verts}
    for f in src.faces:
        b.faces.new([vm[v] for v in f.verts]).material_index = mi
    src.free()


TOY_E, TOY_C = Vector((0.118, 0.13, 0.15)), HC + Vector((0, 0, -0.005))


def toy_at(q, lift=0.0):
    p = Vector((q.x * TOY_E.x, q.y * TOY_E.y, q.z * TOY_E.z))
    return TOY_C + p + Vector((p.x / TOY_E.x ** 2, p.y / TOY_E.y ** 2, p.z / TOY_E.z ** 2)).normalized() * lift


def toy_front(x, z, lift=0.0):
    return toy_at(Vector((x / TOY_E.x, -math.sqrt(max(0.0, 1 - (x / TOY_E.x) ** 2 - (z / TOY_E.z) ** 2)), z / TOY_E.z)), lift)


def hair_reach(q):
    # Radians inside the hairline: it is 50 degrees from the crown at the front, 65 at the sides (his ~15% bare), 105 behind.
    phi = math.atan2(q.x, -q.y)
    return math.radians(71.25 - 27.5 * math.cos(phi) + 6.25 * math.cos(2 * phi)) - math.acos(max(-1.0, min(1.0, q.z)))


def toy_shell(lift):
    s, dirs = bmesh.new(), {}
    bmesh.ops.create_uvsphere(s, u_segments=64, v_segments=40, radius=1.0)
    for v in s.verts:
        q = dirs[v] = v.co.normalized()
        v.co = toy_at(q, lift(q) if callable(lift) else lift)
    return s, dirs


def build_toyhead(b):
    # His head as a designer toy, with his asks: a face to blur, a wide low curly top, a light short beard.
    sphere(b, tuple(TOY_E), TOY_C, mi=0, sub=4)
    for s in (-1, 1):
        sphere(b, (0.018, 0.012, 0.03), HC + Vector((s * 0.118, 0.01, -0.01)), mi=0, sub=2)
    ease = lambda k: k * k * (3 - 2 * k)
    cap, dirs = toy_shell(lambda q: 0.0012 + 0.0055 * ease(max(0.0, min(1.0, hair_reach(q) / 0.14))))
    inside = {v: hair_reach(q) for v, q in dirs.items()}
    bmesh.ops.delete(cap, geom=[f for f in cap.faces if sum(inside[v] for v in f.verts) < 0], context='FACES')
    bmesh.ops.delete(cap, geom=[v for v in cap.verts if not v.link_faces], context='VERTS')
    merge(b, cap, 1)
    rng, N = random.Random(7), 900
    for i in range(N):
        z = 1 - 2 * (i + 0.5) / N
        a = i * math.pi * (3 - math.sqrt(5))
        q = (Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)) + Vector([rng.uniform(-0.025, 0.025) for _ in range(3)])).normalized()
        if hair_reach(q) < 0.02:
            continue
        r = rng.uniform(0.0095, 0.0125) * (0.8 if hair_reach(q) < 0.1 else 1.0)
        sphere(b, (r, r, r), toy_at(q, 0.0025), mi=1, sub=1)
    # Each cheek's beard lies below a line from the sideburn to the corner of the mouth.
    for s in (1, -1):
        half, _ = toy_shell(0.0016)
        n = Vector((s * 0.115, 0.0, 0.015)).cross(Vector((s * 0.04, -0.12, -0.058))) * s
        cut(half, TOY_C, (-s, 0, 0))
        cut(half, TOY_C, (0, 1, 0))
        cut(half, TOY_C, -n)
        merge(b, half, 2)
    lip, _ = toy_shell(0.0022)
    for co, no in (((0, 0, -0.045), (0, 0, 1)), ((0, 0, -0.074), (0, 0, -1)), ((0.046, 0, 0), (1, 0, 0)), ((-0.046, 0, 0), (-1, 0, 0)), ((0, -0.06, 0), (0, 1, 0))):
        cut(lip, TOY_C + Vector(co), no)
    merge(b, lip, 2)
    for s in (-1, 1):
        sphere(b, (0.0125, 0.0045, 0.0165), toy_front(s * 0.042, 0.008, -0.0005), mi=3, sub=2)
        for x, z, size in ((0.024, 0.036, (0.009, 0.005, 0.0055)), (0.042, 0.042, (0.011, 0.005, 0.006)), (0.06, 0.038, (0.009, 0.005, 0.005))):
            sphere(b, size, toy_front(s * x, z), mi=1, sub=2)
    sphere(b, (0.012, 0.011, 0.019), toy_front(0, -0.028, 0.002), mi=0, sub=2)
    sphere(b, (0.021, 0.004, 0.0032), toy_front(0, -0.0755, 0.001), mi=3, sub=2)


toyhead = piece('V3_head_toy', build_toyhead, [M_TOY, M_CURL, M_BEARD, M_FACE])
# Its own clean neck like the TV's, up into the egg well clear of its underside, so no ring shows with the hood down.
toy_neck = neck_piece('V3_head_toy_neck', TOY_C.z - TOY_E.z + 0.05)
top = max(v.co.z for v in toy_neck.data.vertices)
reach = max(sum(((v.co - TOY_C)[i] / TOY_E[i]) ** 2 for i in range(3)) for v in toy_neck.data.vertices if v.co.z > top - 1e-4)
print(f'toy neck top inside the egg: reach {reach:.2f} (under 1 is inside)')
assert reach < 0.8, 'the toy neck ends outside the head'
HOOD_CHECK = {'hood': (['V3_head_void'], HOOD_C, HOOD_R), 'tv': (['V3_head_tv'], *TV_HOOD),
              'visor': (['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face'], HOOD_C, HOOD_R),
              'emoji': (['V3_head_emoji'], HOOD_C, HOOD_R), 'mosaic': (['V3_head_toy'], HOOD_C, HOOD_R)}
bad = {k: through(*v) for k, v in HOOD_CHECK.items()}
print('points through the hood, per head:', bad)
assert not any(bad.values()), f'a head pokes through its hood: {bad}'

def world_bvh(o, dg, lo=0, hi=None):
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]
    hi = len(vs) if hi is None else hi
    ps = [tuple(p.vertices) for p in me.polygons if lo <= p.vertices[0] < hi]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, ps), vs[lo:hi]


# ---------- accessories ----------
M_PHONES = mat('M_Headphones', (0.07, 0.075, 0.09), 0.4)
M_PAD = fabric('M_Headphones_Pad', (0.018, 0.018, 0.02), 0.62, TWILL, 14, 0.25, 0.15)
M_PMETAL = mat('M_Headphones_Metal', (0.6, 0.61, 0.64), 0.3, metal=1.0)
M_GOLD = mat('M_Gold', (0.85, 0.65, 0.3), 0.25, metal=1.0)
M_WATCH = mat('M_Watch', (0.06, 0.06, 0.07), 0.3)
M_STRAP = mat('M_Watch_Strap', (0.06, 0.06, 0.07), 0.55)
M_WMETAL = mat('M_Watch_Metal', (0.62, 0.63, 0.66), 0.28, metal=1.0)
M_WFACE = mat('M_Watch_Face', (0, 0, 0), 0.3, emit=(0.15, 0.9, 0.78), strength=2)
M_WMARK = mat('M_Watch_Mark', (0.01, 0.012, 0.014), 0.4)
M_BEAD = mat('M_Bead', (0.06, 0.04, 0.03), 0.35)
M_BEAD2 = mat('M_Bead2', (0.3, 0.17, 0.09), 0.4)
M_BAG = fabric('M_Backpack', (0.16, 0.17, 0.2), 0.8, ripstop_normal('T_Ripstop'), 22, 0.12, 0.35)
M_BAG_TRIM = mat('M_Backpack_Trim', (0.025, 0.026, 0.03), 0.6)
M_BAG_METAL = mat('M_Backpack_Metal', (0.55, 0.56, 0.6), 0.32, metal=1.0)
M_SCARF = mat('M_Scarf', (0.95, 0.95, 0.93), 0.85)
M_SCARF2 = mat('M_Scarf_Stripe', (0.33, 0.15, 0.5), 0.8)
M_GLASS = mat('M_Estekan', (0.85, 0.6, 0.35), 0.1)
M_CAP = mat('M_Cap', (0.08, 0.085, 0.1), 0.75)
M_BEANIE = fabric('M_Beanie', (0.55, 0.14, 0.09), 0.9, RIB, 5)


def build_chain(b):
    # A chain lying on the hoodie's front, every link projected onto the fabric.
    for i in range(44):
        a = math.pi * (0.06 + 0.88 * i / 43)
        p = ray_grid(HOOD_TREE, [Vector((math.cos(a) * 0.085, -1.0, neck_z - 0.035 - math.sin(a) * 0.13))], Vector((0, 1, 0)), 0.008)[0]
        if p is not None:
            sphere(b, (0.0055, 0.0055, 0.0055), p, sub=1)
    p = ray_grid(HOOD_TREE, [Vector((0, -1.0, neck_z - 0.185))], Vector((0, 1, 0)), 0.01)[0]
    if p is not None:
        cyl(b, 0.017, 0.017, 0.005, p, axis='Y')


chain = piece('V3_acc_chain', build_chain, M_GOLD, bone='spine_03')


def frame(ax, hint):
    # Axes for a ring around `ax`, with `up` turned as close to `hint` as it can be.
    up = (hint - ax * hint.dot(ax)).normalized()
    return ax, ax.cross(up).normalized(), up


def obox(b, size, center, X, Y, Z, mi=0):
    g = bmesh.ops.create_cube(b, size=1.0)
    M = Matrix((X, Y, Z)).transposed()
    for v in g['verts']:
        v.co = Vector(center) + M @ Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    for f in {f for v in g['verts'] for f in v.link_faces}:
        f.material_index = mi


def band_arc(b, c, X, Y, Z, r, w, t, a0=0.0, a1=2 * math.pi, segs=48, mi=0):
    # A strap-like band round the axis X (X, Y, Z right-handed) at radius r through its middle, w wide along X and t thick
    # with rounded edges, from angle a0 up to a1 (0 is along Z, turning towards Y); a whole turn closes on itself.
    n = 16
    sg = lambda x, e: math.copysign(abs(x) ** e, x)
    prof = [(w / 2 * sg(math.cos(2 * math.pi * k / n), 1 / 3), t / 2 * sg(math.sin(2 * math.pi * k / n), 1 / 3)) for k in range(n)]
    whole = abs(a1 - a0 - 2 * math.pi) < 1e-6
    rows = []
    for i in range(segs if whole else segs + 1):
        a = a0 + (a1 - a0) * i / segs
        R = Z * math.cos(a) + Y * math.sin(a)
        rows.append([b.verts.new(c + X * u + R * (r + v)) for u, v in prof])
    for p0, p1 in zip(rows, rows[1:] + ([rows[0]] if whole else [])):
        for k in range(n):
            b.faces.new((p0[k], p1[k], p1[(k + 1) % n], p0[(k + 1) % n])).material_index = mi
    if not whole:
        b.faces.new(rows[0]).material_index = mi
        b.faces.new(rows[-1][::-1]).material_index = mi


def lathe(b, c, ax, X, prof, segs=48, mi=0, wobble=None):
    # A surface turned round the axis ax through c from (radius, height) points, walked with the solid on the left so
    # it faces out; a point on the axis closes it there. `wobble(j, radius)` scales a point's radius (notches, knurls).
    Y = ax.cross(X)
    rows = []
    for rad, h in prof:
        if rad < 1e-9:
            rows.append([b.verts.new(c + ax * h)])
            continue
        rows.append([b.verts.new(c + ax * h + (X * math.cos(2 * math.pi * j / segs) + Y * math.sin(2 * math.pi * j / segs)) * rad * (wobble(j, rad) if wobble else 1.0)) for j in range(segs)])
    for p0, p1 in zip(rows, rows[1:]):
        for j in range(segs):
            jj = (j + 1) % segs
            q = (p0[0], p1[jj], p1[j]) if len(p0) == 1 else (p0[j], p0[jj], p1[0]) if len(p1) == 1 else (p0[j], p0[jj], p1[jj], p1[j])
            b.faces.new(q).material_index = mi


def wrist_room(at, X, Y, Z, w):
    # How far the sleeve's surface reaches from the forearm's middle line across a band w wide at `at`.
    most = 0.0
    for k in range(5):
        o = at + X * (w * (k / 4 - 0.5))
        for j in range(48):
            d = Z * math.cos(2 * math.pi * j / 48) + Y * math.sin(2 * math.pi * j / 48)
            hit = HOOD_TREE.ray_cast(o, d, 0.2)
            if hit[0] is not None:
                most = max(most, (hit[0] - o).length)
    return most


# The watch on the right wrist (his ask), worn over the sleeve's cuff: a round case with lugs, a notched bezel and the
# crown towards the elbow, a lit face with its hour marks and hands, and a strap with a buckle, a keeper and holes, its
# tail laid over the strap underneath. It sits 4 cm up from the cuff's end, where a bending wrist never brings the hand
# or the bracelets' spot onto it.
W_W, W_T, W_BACK, W_ROOM = 0.019, 0.0034, 0.04, 0.003


def watch_axes():
    # The middle of the strap on the forearm's line, x towards the hand, z out of the face, y across the arm.
    c, ax, r = CUFF['r']
    X, Z = ax, frame(ax, Vector((-0.6, 0, 1)))[2]
    return c - ax * W_BACK, X, Z.cross(X), Z


def build_watch(b):
    at, X, Y, Z = watch_axes()
    rs = wrist_room(at, X, Y, Z, W_W + 0.004) + W_ROOM + W_T / 2
    top = rs + W_T / 2
    print('watch strap', round(rs, 4), 'from the forearm line (cuff', round(CUFF['r'][2], 4), ')')
    band_arc(b, at, X, Y, Z, rs, W_W, W_T, segs=64, mi=1)
    R = lambda a: Z * math.cos(a) + Y * math.sin(a)
    T = lambda a: Y * math.cos(a) - Z * math.sin(a)
    # The case on the strap: a drum with a rounded foot, the face sunk in it under a notched bezel; 12 is across the arm
    # and 3 towards the elbow, so it reads from the wearer's side.
    z0, CR, CH = top - 0.0005, 0.0165, 0.0075
    lathe(b, at + Z * z0, Z, X, [(0, 0), (CR - 0.002, 0), (CR - 0.0003, 0.0012), (CR, 0.0028), (CR, CH - 0.0012), (CR - 0.0006, CH), (0.0128, CH), (0.0128, CH - 0.0004), (0, CH - 0.0004)], mi=0)
    lathe(b, at + Z * (z0 + CH), Z, X, [(0.0169, -0.0002), (0.0169, 0.0012), (0.0158, 0.0022), (0.0136, 0.0024), (0.0128, 0.0018), (0.0128, -0.0002)], segs=60, mi=0,
          wobble=lambda j, rad: 0.965 if j % 2 and rad > 0.0165 else 1.0)
    lathe(b, at + Z * (z0 + CH - 0.0004), Z, X, [(0.0128, 0.0), (0.0128, 0.0003), (0, 0.0003)], mi=3)
    face = at + Z * (z0 + CH - 0.0001)
    dial = lambda a: -(Y * math.cos(a) + X * math.sin(a))
    for k in range(12):
        d, big = dial(2 * math.pi * k / 12), k % 3 == 0
        obox(b, (0.0012 if big else 0.0007, 0.0032 if big else 0.0022, 0.0006), face + d * (0.0104 if big else 0.0108), d.cross(Z), d, Z, 4)
    for ang, length, wid in ((-math.radians(55), 0.0062, 0.0013), (math.radians(48), 0.0094, 0.0009)):
        d = dial(ang)
        obox(b, (wid, length, 0.0005), face + Z * 0.0004 + d * (length / 2 - 0.0012), d.cross(Z), d, Z, 4)
    lathe(b, face + Z * 0.0006, Z, X, [(0.0012, 0.0), (0.0012, 0.0005), (0, 0.0005)], segs=16, mi=2)
    # Four lugs lying along the strap from under the case, and the knurled crown towards the elbow.
    for sy in (-1, 1):
        a = sy * math.atan2(0.0178, rs)
        for sx in (-1, 1):
            obox(b, (0.0032, 0.0095, 0.0042), at + R(a) * (top + 0.0016) + X * (sx * 0.0072), X, T(a), R(a), 0)
    lathe(b, at + Z * (z0 + CH * 0.55) - X * (CR - 0.0004), -X, Y, [(0, 0), (0.0016, 0), (0.0016, 0.0012), (0.0029, 0.0014), (0.0029, 0.0042), (0.0024, 0.0047), (0, 0.0047)], segs=20, mi=2,
          wobble=lambda j, rad: 0.92 if j % 2 and rad > 0.0025 else 1.0)
    # Underneath: the buckle's frame and prong, the tail laid over the strap through a keeper, the holes along the tail.
    bot = math.pi
    for u in (-1, 1):
        obox(b, (0.0016, 0.009, 0.0016), at + R(bot) * (top + 0.0007) + X * (u * (W_W / 2 + 0.0012)), X, T(bot), R(bot), 2)
    for v in (-1, 1):
        obox(b, (W_W + 0.004, 0.0016, 0.0016), at + R(bot + v * 0.09) * (top + 0.0007), X, T(bot + v * 0.09), R(bot + v * 0.09), 2)
    obox(b, (0.0012, 0.0085, 0.0012), at + R(bot) * (top + 0.0016), X, T(bot), R(bot), 2)
    band_arc(b, at, X, Y, Z, rs + W_T * 0.95, W_W * 0.94, W_T * 0.8, bot - 1.25, bot - 0.08, segs=20, mi=1)
    band_arc(b, at, X, Y, Z, rs + W_T * 0.5, W_W + 0.0034, W_T * 2.9, bot - 0.53, bot - 0.42, segs=4, mi=1)
    for k in range(5):
        a = bot - 0.72 - 0.11 * k
        lathe(b, at + R(a) * (rs + W_T * 1.35 + 0.00005), R(a), X, [(0.00105, -0.0003), (0.00105, 0.0001), (0, 0.0001)], segs=12, mi=4)


watch = piece('V3_acc_watch', build_watch, [M_WATCH, M_STRAP, M_WMETAL, M_WFACE, M_WMARK], bone='lowerarm_r')
# The watch's own frame, carried by the forearm, so the first-person sleeves can wear the same watch (me.js watchKit).
watch_frame = bpy.data.objects.new('V3_acc_watch_frame', None)
SC.objects.link(watch_frame)
at_, X_, Y_, Z_ = watch_axes()
watch_frame.parent, watch_frame.parent_type, watch_frame.parent_bone = arm, 'BONE', 'lowerarm_r'
watch_frame.matrix_world = Matrix.Translation(at_) @ Matrix((X_, Y_, Z_)).transposed().to_4x4()


# Headphones, one pair fitted to whatever sits under them: each hood up (the TV's is roomier) and each head with the hood
# down. Cushioned pads shaped to rest on the surface under them, cups with a metal rim and the teal ring, yokes on
# pivots, notched sliders and a padded band that keeps a hair's gap over the head or hood all the way across.
PH_R, PH_IN, PH_PAD, PH_MAX, PH_GAP = 0.054, 0.032, 0.008, 0.02, 0.0015
BAND_W, BAND_T, CUSH_W, CUSH_T = 0.032, 0.007, 0.024, 0.008


def headphones(name, under, cy, cz, gap=PH_GAP):
    dg = bpy.context.evaluated_depsgraph_get()
    built = [world_bvh(o, dg) for o in under]
    trees, points = [t for t, _ in built], [p for _, vs in built for p in vs]

    def reach_x(sx, y, z):
        # How far out the surface comes along sx * x at (y, z), seen from well outside.
        best = None
        for t in trees:
            hit = t.ray_cast(Vector((sx * 0.6, y, z)), Vector((-sx, 0, 0)), 1.2)
            if hit[0] is not None and (best is None or sx * hit[0].x > best):
                best = sx * hit[0].x
        return best

    def seen(o, d, half):
        # Where the surface seen from o along d is, across a strip `half` either side of the plane y = o.y: (x, z) from o.
        out = []
        for dy in (-half, -half * 2 / 3, -half / 3, 0, half / 3, half * 2 / 3, half):
            src = o + Vector((0, dy, 0))
            for t in trees:
                hit = t.ray_cast(src + d * 0.6, -d, 0.6)
                if hit[0] is not None:
                    out.append((hit[0].x - o.x, hit[0].z - o.z))
        return out

    NJ, RADII = 48, (0.0, 0.25, 0.5, 0.75, 1.0)
    at = lambda j, rr: (cy + math.cos(2 * math.pi * j / NJ) * rr, cz + math.sin(2 * math.pi * j / NJ) * rr)
    surf, inner = {}, 0.0
    for sx in (-1, 1):
        # Each pad point takes the highest of the surface round it, found by rays four times as close together both ways.
        fine = {(j, k): reach_x(sx, *at(j / 4, PH_IN + (PH_R - PH_IN) * k / 16)) for j in range(4 * NJ) for k in range(-1, 18)}
        surf[sx] = [[max([x for dj in range(-3, 4) for dk in range(-3, 4) if (x := fine.get(((4 * j + dj) % (4 * NJ), 4 * k + dk))) is not None], default=None)
                     for k in range(len(RADII))] for j in range(NJ)]
        inner = max([inner] + [x for j in range(NJ) for rr in (0.0, PH_IN * 0.5, PH_IN * 0.85) if (x := reach_x(sx, *at(j, rr))) is not None])
        # Thin or small things the rays slip past (a ring's edge, a vent, a curl) lift the pad round them too.
        for p in points:
            rr, x = math.hypot(p.y - cy, p.z - cz), sx * p.x
            if x <= 0 or rr > PH_R + 0.004:
                continue
            if rr < PH_IN - 0.001:
                inner = max(inner, x)
            if rr < PH_IN - 0.004:
                continue
            j0, k0 = round(math.atan2(p.z - cz, p.y - cy) / (2 * math.pi / NJ)), (rr - PH_IN) / (PH_R - PH_IN) * (len(RADII) - 1)
            for j in (j0 - 1, j0, j0 + 1):
                for k in range(max(0, math.floor(k0) - 1), min(len(RADII) - 1, math.ceil(k0) + 1) + 1):
                    row = surf[sx][j % NJ]
                    row[k] = x if row[k] is None else max(row[k], x)
    mount = max(x for sx in surf for row in surf[sx] for x in row if x is not None) + gap + PH_PAD
    # Each pad face point rests a hair off the surface under it, the pad at most PH_MAX deep; what sits inside the pad's
    # hole (an ear) goes into the cup's hollow, its cloth grille set back past it.
    face = {sx: [[max(x + gap, mount - PH_MAX) if x is not None else mount - PH_MAX for x in row] for row in surf[sx]] for sx in surf}
    grille = max(-0.003, inner + gap + 0.002 - mount)
    touch = max(min(f - x for f, x in zip(face[sx][j], surf[sx][j]) if x is not None) for sx in surf for j in range(NJ))
    xm, cup_d = mount + 0.014, 0.033
    assert grille < cup_d - 0.01, f'{name}: no room in the cup for what is under it'
    yoke_r, z_e = PH_R + 0.0075, cz + PH_R + 0.0075 + 0.026
    # The band's line over the top, pulled taut like the real thing from one slider's end to the other over the points a
    # hair's gap plus its cushion and half its own thickness off the surface: it rests on the head or hood and bridges
    # any dips (between curls, say).
    O, NB = Vector((0, cy, z_e)), 120
    rays = [Vector((math.cos(math.pi * i / NB), 0, math.sin(math.pi * i / NB))) for i in range(1, NB)]
    lift = gap + CUSH_T + BAND_T / 2
    # The surface under the band's whole width (seen by rays, and every point of it, so nothing the rays slip past is
    # missed), each point grown by the band's clearance all round in its own plane.
    under_band = [q for d in rays for q in seen(O, d, BAND_W / 2)]
    under_band += [(p.x - O.x, p.z - O.z) for p in points if abs(p.y - cy) <= BAND_W / 2 + 0.002 and p.z > z_e - lift]
    need = [(x + lift * math.cos(a), z + lift * math.sin(a)) for x, z in under_band for a in (math.pi * (i - 1) / 10 for i in range(13))]
    hull = []
    for q in sorted([(-xm, 0.0), (xm, 0.0)] + need):
        while len(hull) > 1 and (hull[-1][0] - hull[-2][0]) * (q[1] - hull[-2][1]) - (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-2][0]) >= 0:
            hull.pop()
        hull.append(q)
    assert hull[0] == (-xm, 0.0) and hull[-1] == (xm, 0.0), f'{name}: the head is wider than the band where it leaves the sliders'
    resting = len(hull) - 2
    hull = [Vector((x, cy, z_e + z)) for x, z in reversed(hull)]
    run = [0.0]
    for a_, b_ in zip(hull, hull[1:]):
        run.append(run[-1] + (b_ - a_).length)
    band = []
    for i in range(NB + 1):
        t = run[-1] * i / NB
        k = next(k for k in range(1, len(run)) if run[k] >= t - 1e-12)
        band.append(hull[k - 1].lerp(hull[k], (t - run[k - 1]) / max(1e-12, run[k] - run[k - 1])))
    outs = []
    for i in range(NB + 1):
        tg = (band[min(i + 1, NB)] - band[max(i - 1, 0)]).normalized()
        o = Vector((tg.z, 0, -tg.x))
        outs.append(o if o.dot(band[i] - O) > 0 else -o)
    print(name, 'cups at', round(mount, 4), 'grille', round(grille, 4), 'pad touches all round within', round(touch * 1000, 1), 'mm; band top',
          round(max(p.z for p in band) - cz, 4), 'over the cups, resting on', resting, 'points')
    assert touch < 0.003, f'{name}: a pad floats off what is under it'
    assert resting, f'{name}: the band floats over what is under it'

    def build(b):
        Yv = Vector((0, 1, 0))
        for sx in (-1, 1):
            ax = Vector((sx, 0, 0))
            c = Vector((sx * mount, cy, cz))
            # The pad: a soft ring whose face follows the surface it rests on, round a recessed cloth grille.
            rows = []
            for j in range(NJ):
                a = 2 * math.pi * j / NJ
                d = Vector((0, math.cos(a), math.sin(a)))
                fx = face[sx][j]
                mid = [(mount + f) / 2 for f in fx]
                # The rounded edges sit off the higher of the two face points beside them.
                f0, f1 = max(fx[0], fx[1]), max(fx[-1], fx[-2])
                ring = [(PH_IN + 0.002, mount), (PH_IN, mount - 0.003), (PH_IN - 0.0015, mid[0]), (PH_IN + 0.0008, f0 + 0.003), (PH_IN + 0.004, f0 + 0.0006)]
                ring += [(PH_IN + (PH_R - PH_IN) * k, fx[i]) for i, k in enumerate(RADII) if 0 < i < len(RADII) - 1]
                ring += [(PH_R - 0.004, f1 + 0.0006), (PH_R - 0.0008, f1 + 0.003), (PH_R + 0.0015, mid[-1]), (PH_R, mount - 0.003), (PH_R - 0.002, mount)]
                rows.append([b.verts.new(Vector((sx * x, cy, cz)) + d * rr) for rr, x in ring])
            nr = len(rows[0])
            for j in range(NJ):
                p0, p1 = rows[j], rows[(j + 1) % NJ]
                for k in range(nr - 1):
                    q = (p0[k], p0[k + 1], p1[k + 1], p1[k])
                    b.faces.new(q[::-1] if sx > 0 else q).material_index = 1
            lathe(b, c, ax, Yv, [(0, grille), (PH_IN - 0.0005, grille), (PH_IN - 0.0005, grille + 0.0006)], segs=NJ, mi=1)
            # The cup: a shell from the pad out to a gently domed face with the teal ring, a metal rim at the pad, and a
            # hollow behind the grille when an ear needs the room.
            hollow = [(PH_IN - 0.0005, grille), (PH_IN - 0.0005, -0.001)] if grille > -0.001 else [(PH_IN - 0.0005, -0.001)]
            lathe(b, c, ax, Yv, hollow + [(PH_R - 0.003, -0.001), (PH_R + 0.0008, 0.003), (PH_R + 0.0012, 0.016), (PH_R - 0.001, 0.025), (PH_R - 0.008, cup_d - 0.001), (0.03, cup_d), (0, cup_d + 0.0006)], segs=NJ, mi=0)
            lathe(b, c, ax, Yv, [(PH_R + 0.0002, -0.0012), (PH_R + 0.0022, -0.0005), (PH_R + 0.0022, 0.0028), (PH_R + 0.0004, 0.0036)], segs=NJ, mi=2)
            lathe(b, c, ax, Yv, [(0.0405, cup_d - 0.0022), (0.0405, cup_d - 0.0002), (0.039, cup_d + 0.0004), (0.0352, cup_d + 0.0006), (0.034, cup_d - 0.0002), (0.034, cup_d - 0.0022)], segs=NJ, mi=3)
            # The yoke round the cup's upper half, on a pivot either side, and the notched slider up into the band.
            yx = sx * (mount + 0.014)
            arc = [Vector((yx, cy - math.cos(math.pi * i / 24) * yoke_r, cz + math.sin(math.pi * i / 24) * yoke_r)) for i in range(25)]
            tube_mesh(b, arc, 0.0042, 10, mi=0)
            for sy in (-1, 1):
                lathe(b, Vector((yx, cy + sy * (PH_R + 0.0012), cz)), Vector((0, sy, 0)), Vector((1, 0, 0)), [(0, 0), (0.0062, 0), (0.0062, 0.0042), (0.0052, 0.0056), (0, 0.0056)], segs=20, mi=2)
            top = cz + yoke_r
            obox(b, (0.003, 0.012, z_e - top + 0.012), Vector((yx, cy, (top + z_e) / 2 + 0.003)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), 2)
            for k in range(5):
                obox(b, (0.0034, 0.009, 0.0007), Vector((yx, cy, top + 0.004 + k * 0.0042)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), 1)
            obox(b, (0.011, BAND_W + 0.003, 0.02), Vector((yx, cy, z_e + 0.004)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)), 0)
        # The band and the cushion under it.
        sweep_strip(b, band, outs, Yv, BAND_W, BAND_T, mi=0)
        k0, k1 = int(NB * 0.14), int(NB * 0.86) + 1
        sweep_strip(b, [p - o * (BAND_T / 2 + CUSH_T / 2 - 0.0005) for p, o in zip(band[k0:k1], outs[k0:k1])], outs[k0:k1], Yv, CUSH_W, CUSH_T, mi=1)
    return piece(name, build, [M_PHONES, M_PAD, M_PMETAL, M_RING])


PHONES_ON = {
    'up': ([hood_up], HOOD_C.y, HOOD_C.z - 0.02),
    'up_tv': ([hood_up_tv], TV_HOOD[0].y, TV_HOOD[0].z - 0.02),
    'down_hood': ([void_full], HC.y + 0.005, HC.z - 0.01),
    'down_visor': ([helmet, visor, leds], HC.y + 0.012, HC.z - 0.005),
    'down_emoji': ([emoji], EMOJI_C.y, EMOJI_C.z),
    'down_mosaic': ([toyhead], HC.y + 0.01, HC.z - 0.01),
    # In front of the antennas, so the band passes clear of them.
    'down_tv': ([tv, tv_antennas], HC.y - 0.035, HC.z + 0.025),
}
PHONES = {k: headphones('V3_acc_headphones_' + k, *v) for k, v in PHONES_ON.items()}


def build_beads(b):
    # Two bead bracelets on the right wrist, just past the cuff.
    c, ax, r = CUFF['r']
    X, Y, Z = frame(ax, Vector((0, 0, 1)))
    hv = [mw @ v.co for v in body.data.vertices]
    for k, (off, n, br, mi) in enumerate(((0.006, 18, 0.0062, 0), (0.019, 16, 0.0068, 1))):
        at = c + ax * off
        near = [(p - at) - ax * (p - at).dot(ax) for p in hv if abs((p - at).dot(ax)) < 0.006 and (p - at).length < 0.08]
        rad = (max(v.length for v in near) if near else r * 0.8) + br * 0.8
        for i in range(n):
            a = 2 * math.pi * i / n
            sphere(b, (br, br, br), at + (Y * math.cos(a) + Z * math.sin(a)) * rad, mi=mi, sub=1)


beads = piece('V3_acc_bracelets', build_beads, [M_BEAD, M_BEAD2], bone='hand_r')


def outline(hx, hz, ns=10, nc=8):
    # Round a rounded box's outline in x and z (inner half sizes hx, hz), from the bottom of its right side up and
    # round: each point on the inner box's edge with the outward direction there.
    out = []
    for (x0, z0), (x1, z1), a0 in (((hx, -hz), (hx, hz), 0), ((hx, hz), (-hx, hz), 90), ((-hx, hz), (-hx, -hz), 180), ((-hx, -hz), (hx, -hz), 270)):
        n = Vector((math.cos(math.radians(a0)), 0, math.sin(math.radians(a0))))
        out += [(Vector((x0 + (x1 - x0) * i / ns, 0, z0 + (z1 - z0) * i / ns)), n) for i in range(ns)]
        out += [(Vector((x1, 0, z1)), Vector((math.cos(math.radians(a0 + 90 * k / nc)), 0, math.sin(math.radians(a0 + 90 * k / nc))))) for k in range(nc)]
    return out


def on_edge(c, hy, r, phi, track, side=1):
    # Points on a rounded box's edge band, phi off its sides towards its outer (side 1) or back (side -1) face, with
    # the outward direction there.
    Y = Vector((0, side, 0))
    pts = [c + Vector((q.x, side * (hy + r * math.sin(phi)), q.z)) + n * (r * math.cos(phi)) for q, n in track]
    outs = [(n * math.cos(phi) + Y * math.sin(phi)).normalized() for _, n in track]
    return pts, outs


def box_uv(b, k=1.0):
    # Cloth UVs in metres, each face projected along its main axis, so the weave keeps one size all over.
    uv = b.loops.layers.uv.verify()
    for f in b.faces:
        ax = max(range(3), key=lambda i: abs(f.normal[i]))
        u, v = [(1, 2), (0, 2), (0, 1)][ax]
        for lp in f.loops:
            lp[uv].uv = (lp.vert.co[u] * k, lp.vert.co[v] * k)


def zip_pull(b, at, out, along, mi_tab, mi_metal):
    # A slider on the zip (along it) and its rubber pull hanging from a small ring, lying down the surface.
    across = out.cross(along).normalized()
    obox(b, (0.0085, 0.0045, 0.013), at + out * 0.0028, across, out, along, mi_metal)
    down = Vector((0, 0, -1))
    down = (down - out * down.dot(out)).normalized()
    ring_at = at + out * 0.0046 + down * 0.0072
    lathe(b, ring_at, out.cross(down).normalized(), out, [(0.0019, -0.0006), (0.0026, -0.0006), (0.0026, 0.0006), (0.0019, 0.0006)], segs=12, mi=mi_metal)
    side = out.cross(down).normalized()
    obox(b, (0.0068, 0.0024, 0.02), ring_at + down * 0.0125 - out * 0.0016, side, out, down, mi_tab)
    lathe(b, ring_at + down * 0.0225 - out * 0.0016, out, side, [(0.0034, -0.0012), (0.0034, 0.0012), (0, 0.0012)], segs=16, mi=mi_tab)


# The backpack, same shape and place, no straps (his call): the ripstop body with piping round its panels, the main
# zip on the outer edge over the top with two pulls, the front pocket with its own piping, zip and pull, and a small
# rubber patch.
def build_bag(b):
    (sx_, sy_, sz_), c, r = BAG
    rbox(b, (sx_, sy_, sz_), c, r, seg=6)
    pc, (px_, py_, pz_), pr = Vector((0, back_y + 0.15, neck_z - 0.4)), (0.24, 0.05, 0.16), 0.025
    rbox(b, (px_, py_, pz_), pc, pr, seg=5)
    b.normal_update()
    box_uv(b)
    hx, hy, hz = sx_ / 2 - r, sy_ / 2 - r, sz_ / 2 - r
    for side in (1, -1):
        pts, outs = on_edge(c, hy, r, math.radians(52), outline(hx, hz), side)
        tube_mesh(b, [p + o * 0.0012 for p, o in zip(pts, outs)] + [pts[0] + outs[0] * 0.0012], 0.0026, 8, mi=1)
    # The main zip: tape and teeth from low on one side over the top to the other, its two sliders parked high on the
    # right side.
    pts, outs = on_edge(c, hy, r, math.radians(16), [q for q in outline(hx, hz, 14, 10) if q[0].z >= -hz + 0.06])
    pts = [p + o * 0.0006 for p, o in zip(pts, outs)]
    alongs = [(q - p).normalized() for p, q in zip(pts, pts[1:])] + [(pts[-1] - pts[-2]).normalized()]
    sweep_strip(b, pts, outs, [o.cross(a).normalized() for o, a in zip(outs, alongs)], 0.011, 0.0016, mi=1)
    tube_mesh(b, [p + o * 0.0011 for p, o in zip(pts, outs)], 0.0013, 6, mi=1)
    for k in (8, 10):
        zip_pull(b, pts[k], outs[k], alongs[k], 1, 2)
    # The front pocket: piping round its face and a zip across its top with a pull.
    phx, phy, phz = px_ / 2 - pr, py_ / 2 - pr, pz_ / 2 - pr
    pts, outs = on_edge(pc, phy, pr, math.radians(50), outline(phx, phz, 8, 6))
    tube_mesh(b, [p + o * 0.001 for p, o in zip(pts, outs)] + [pts[0] + outs[0] * 0.001], 0.0022, 8, mi=1)
    Y, face_y = Vector((0, 1, 0)), pc.y + py_ / 2 + 0.0006
    zz = [Vector((-0.085 + 0.17 * i / 30, face_y, pc.z + 0.045)) for i in range(31)]
    sweep_strip(b, zz, [Y] * len(zz), Vector((0, 0, 1)), 0.01, 0.0016, mi=1)
    tube_mesh(b, [p + Y * 0.0011 for p in zz], 0.0012, 6, mi=1)
    zip_pull(b, zz[25], Y, Vector((1, 0, 0)), 1, 2)
    # A small rubber patch high on the outer panel, off to one side, with a raised metal plate in it.
    patch_c = Vector((-0.07, c.y + sy_ / 2 + 0.0009, c.z + hz - 0.02))
    rbox(b, (0.044, 0.0024, 0.026), patch_c, 0.0011, seg=2, mi=1)
    rbox(b, (0.032, 0.0016, 0.014), patch_c + Y * 0.0012, 0.0007, seg=2, mi=2)


bag = piece('V3_acc_backpack', build_bag, [M_BAG, M_BAG_TRIM, M_BAG_METAL], bone='spine_03')
front_y = min((hood_o.matrix_world @ v.co).y for v in hood_o.data.vertices if (hood_o.matrix_world @ v.co).z > neck_z - 0.12)


def build_scarf(b):
    for i in range(36):
        a = 2 * math.pi * i / 36
        p = Vector((math.cos(a) * 0.1, neck_c.y + math.sin(a) * 0.1, neck_z - 0.01))
        before = set(b.faces)
        g = bmesh.ops.create_cube(b, size=1.0)
        bmesh.ops.scale(b, vec=Vector((0.03, 0.03, 0.045)), verts=g['verts'])
        bmesh.ops.translate(b, vec=p, verts=g['verts'])
        for f in b.faces:
            if f not in before:
                f.material_index = 1 if i % 6 == 0 else 0
    for k in range(10):
        before = set(b.faces)
        rbox(b, (0.07, 0.02, 0.045), (0.05, front_y - 0.01, neck_z - 0.07 - k * 0.045), 0.006, mi=1 if k % 3 == 1 else 0)


scarf = piece('V3_acc_scarf', build_scarf, [M_SCARF, M_SCARF2], bone='spine_03', smooth=False)
hr_a, hr_b = bone_seg('hand_r')


def build_tea(b):
    c = hr_b + Vector((0, -0.03, -0.02))
    cyl(b, 0.024, 0.03, 0.075, c, seg=16, mi=0)
    cyl(b, 0.045, 0.045, 0.006, c + Vector((0, 0, -0.04)), seg=24, mi=1)


tea = piece('V3_acc_tea', build_tea, [M_GLASS, M_TOY], bone='hand_r')
TOP = HC.z + 0.155


def build_cap(b):
    before = set(b.faces)
    g = bmesh.ops.create_uvsphere(b, u_segments=30, v_segments=16, radius=1.0)
    bmesh.ops.scale(b, vec=Vector((0.132, 0.145, 0.1)), verts=g['verts'])
    bmesh.ops.translate(b, vec=Vector((0, HC.y + 0.005, TOP - 0.06)), verts=g['verts'])
    cut(b, (0, 0, TOP - 0.06), (0, 0, -1))
    cyl(b, 0.115, 0.115, 0.009, (0, HC.y - 0.13, TOP - 0.062), seg=28)


cap = piece('V3_acc_cap', build_cap, M_CAP)


def build_beanie(b):
    g = bmesh.ops.create_uvsphere(b, u_segments=30, v_segments=16, radius=1.0)
    bmesh.ops.scale(b, vec=Vector((0.135, 0.148, 0.14)), verts=g['verts'])
    bmesh.ops.translate(b, vec=Vector((0, HC.y + 0.006, TOP - 0.085)), verts=g['verts'])
    cut(b, (0, 0, TOP - 0.095), (0, 0, -1))
    cyl(b, 0.14, 0.142, 0.045, (0, HC.y + 0.006, TOP - 0.085), seg=30, cap=False)


beanie = piece('V3_acc_beanie', build_beanie, M_BEANIE)

# ---------- animations ----------
before_o, before_a = set(bpy.data.objects), set(bpy.data.actions)
bpy.ops.import_scene.gltf(filepath=UAL1)
for o in [o for o in bpy.data.objects if o not in before_o]:
    bpy.data.objects.remove(o)
arm.animation_data_create()
for act in [a for a in bpy.data.actions if a not in before_a]:
    if act.name not in KEEP:
        bpy.data.actions.remove(act)
        continue
    act.use_fake_user = True
    tr = arm.animation_data.nla_tracks.new()
    tr.name = act.name
    st = tr.strips.new(act.name, int(act.frame_range[0]), act)
    if hasattr(st, 'action_slot') and act.slots:
        st.action_slot = act.slots[0]
    tr.mute = True
# A sitting style for each kind of seat (sit down, idle, stand up), and where each style puts the hips.
from lib import sitposes, clearance
sitposes.add_sitting(arm, ROOT + '/web/assets/sitposes.json')
# The library's own clips, his hands and sleeves out of his clothes.
clearance.correct(arm)


# ---------- no gaps at the joints ----------
# Through the middle of every joint (ankles, wrists, hips, neck), from all round and from below as well as above, a ray
# must meet a surface: in every move, every sitting pose and under every head. One
# that gets clean through is a place where you would see the room through the body, like the space there used to be
# between each trouser hem and its shoe. Any face stops a ray, as the page draws both sides of the character's cloth.
def along(bone, t0, t1, n):
    return [(bone, t0 + (t1 - t0) * i / (n - 1)) for i in range(n)]


JOINTS = {
    'ankle_l': along('calf_l', 0.55, 1.0, 10) + along('foot_l', 0.15, 0.45, 3),
    'ankle_r': along('calf_r', 0.55, 1.0, 10) + along('foot_r', 0.15, 0.45, 3),
    'wrist_l': along('lowerarm_l', 0.7, 1.0, 7) + along('hand_l', 0.2, 0.6, 3),
    'wrist_r': along('lowerarm_r', 0.7, 1.0, 7) + along('hand_r', 0.2, 0.6, 3),
    'hip_l': along('thigh_l', 0.0, 0.4, 6),
    'hip_r': along('thigh_r', 0.0, 0.4, 6),
    'neck': [('spine_03', 0.85)] + along('neck_01', 0.0, 1.0, 7),
}
GAP_DIRS = [Vector((math.cos(e) * math.sin(a), -math.cos(e) * math.cos(a), -math.sin(e)))
            for e in (math.radians(v) for v in (-30, -15, 0, 20, 45, 70)) for a in (2 * math.pi * k / 12 for k in range(12))]
WORN = ['V3_body'] + [o.name for o in shoe_parts]
HOODIE = ['V3_hoodie', 'V3_pocket']
PANTS = ['V3_pants', 'V3_cargo_l', 'V3_cargo_r', 'V3_flap_l', 'V3_flap_r']
HOOD_HEAD = ['V3_socket', 'V3_hood_up', 'V3_head_void']
# What is worn together, and which joints that look is checked at (the page hides the neck socket under the hood
# head with its hood down, and gives the TV its own neck and hood).
LOOKS = {
    'boxy hoodie, straight trousers': (WORN + HOODIE + PANTS + HOOD_HEAD, list(JOINTS)),
    'hood head, hood down': (WORN + HOODIE + ['V3_hood_down', 'V3_head_void_full'], ['neck']),
    'tv, hood up': (WORN + HOODIE + ['V3_head_tv_neck', 'V3_hood_up_tv', 'V3_head_tv'], ['neck']),
    'tv, hood down': (WORN + HOODIE + ['V3_head_tv_neck', 'V3_hood_down', 'V3_head_tv', 'V3_head_tv_antennas'], ['neck']),
    'visor, hood down': (WORN + HOODIE + ['V3_socket', 'V3_hood_down', 'V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face'], ['neck']),
    'emoji, hood down': (WORN + HOODIE + ['V3_socket', 'V3_hood_down', 'V3_head_emoji'], ['neck']),
    'toy head, hood down': (WORN + HOODIE + ['V3_head_toy_neck', 'V3_hood_down', 'V3_head_toy'], ['neck']),
    'visor, hood up': (WORN + HOODIE + ['V3_socket', 'V3_hood_up', 'V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face'], ['neck']),
    'emoji, hood up': (WORN + HOODIE + ['V3_socket', 'V3_hood_up', 'V3_head_emoji'], ['neck']),
    'toy head, hood up': (WORN + HOODIE + ['V3_head_toy_neck', 'V3_hood_up', 'V3_head_toy'], ['neck']),
}


def joint_gaps(looks, skip=None, frames=4, reach=1.2):
    found = {}
    used = sorted({n for names, _ in looks.values() for n in names if not (skip and n.startswith(skip))})
    for tr in [t for t in arm.animation_data.nla_tracks if t.strips]:
        act = tr.strips[0].action
        arm.animation_data.action = act
        if act.slots:
            arm.animation_data.action_slot = act.slots[0]
        f0, f1 = act.frame_range
        # The sitting clip holds one pose per frame, so every frame of it is checked; the moves are sampled.
        at = range(int(f0), int(f1) + 1) if tr.name == 'SitPoses' else [int(round(f0 + (f1 - f0) * (k + 0.5) / frames)) for k in range(frames)]
        for frame in at:
            bpy.context.scene.frame_set(frame)
            dg = bpy.context.evaluated_depsgraph_get()
            trees = {}
            for n in used:
                o = bpy.data.objects[n]
                inv = o.matrix_world.inverted()
                trees[n] = (BVHTree.FromObject(o, dg), inv, inv.to_3x3())
            mids = {j: [(arm.matrix_world @ arm.pose.bones[b].head).lerp(arm.matrix_world @ arm.pose.bones[b].tail, t) for b, t in pts] for j, pts in JOINTS.items()}
            for look, (names, joints) in looks.items():
                mine = [trees[n] for n in names if n in trees]
                for joint in joints:
                    n = 0
                    for mid in mids[joint]:
                        for d in GAP_DIRS:
                            o0 = mid - d * reach
                            for tree, inv, rot in mine:
                                ld = rot @ d
                                if tree.ray_cast(inv @ o0, ld.normalized(), 2 * reach * ld.length)[0] is not None:
                                    break
                            else:
                                n += 1
                    if n:
                        key = f'{joint} ({look})'
                        worst = found.get(key, (0, 0, ''))
                        found[key] = (worst[0] + n, max(worst[1], n), f'{tr.name} frame {frame}' if n > worst[1] else worst[2])
    arm.animation_data.action = None
    return found


# `NOSOCK` in the preview name leaves the socks out of the check, to see it fail.
GAPS = joint_gaps(LOOKS, skip='V3_sock_' if 'NOSOCK' in PREVIEW else None)
for key, (total, most, where) in sorted(GAPS.items()):
    print(f'  GAP {key}: {total} rays through in all, {most} at worst ({where})')
print('joints: no gaps' if not GAPS else f'joints: GAPS at {len(GAPS)}: {sorted(GAPS)}')
assert not GAPS, f'the body shows through at a joint: {sorted(GAPS)}'


# ---------- the hood down clear of everything round it ----------
# In every move and sitting pose, head turned as the page turns it, the pouch keeps clear of every head, the headphones
# and the backpack and stays off its hoodie; the build stops if not. Turned while crouched, jumping or rolling (the clips
# already tip the big heads into the collar there) and the neckline edge on the collar are printed, not held.
HOOD_NEAR = {'tv': ['V3_head_tv', 'V3_head_tv_neck'], 'visor': ['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face', 'V3_socket'],
             'emoji': ['V3_head_emoji', 'V3_socket'], 'mosaic': ['V3_head_toy', 'V3_head_toy_neck'], 'hood': ['V3_head_void_full'],
             'headphones': [f'V3_acc_headphones_down_{h}' for h in ('hood', 'tv', 'visor', 'emoji', 'mosaic')], 'backpack': ['V3_acc_backpack']}
HOOD_ON = {'V3_hood_down': ['V3_hoodie']}
# Each accessory keeps clear of what is round it in the same poses, by at least this much (metres), held in:
#   'all'    every move and sitting pose (for pieces that turn with the head, crouched, jumping or rolling with it turned
#            is printed, as for the hood);
#   'moves'  standing, walking, running, crouched, jumping and rolling; sitting, dancing, talking and reaching printed;
#   'shown'  nowhere, printed only: the arms themselves sink into the hoodie's sides and lap in some clips.
MOVES = ('Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll')
ACC_CLEAR = {('V3_acc_watch', 'V3_hoodie/forearm_r'): (0.001, 'all'), ('V3_acc_watch', 'V3_body'): (0.002, 'all'),
             ('V3_acc_watch', 'V3_acc_bracelets'): (0.001, 'moves'), ('V3_acc_watch', 'V3_hoodie/body'): (0.0, 'shown'),
             ('V3_acc_backpack', 'V3_hoodie'): (0.002, 'moves'),
             ('V3_acc_headphones_up', 'V3_hood_up'): (0.0005, 'all'), ('V3_acc_headphones_up_tv', 'V3_hood_up_tv'): (0.0005, 'all'),
             ('V3_kit_22', 'V3_hood_down'): (0.01, 'all'), ('V3_kit_22', 'V3_hoodie'): (0.0001, 'all'), ('V3_acc_backpack', 'V3_kit_22'): (0.001, 'moves')}
for h, under in PHONES_ON.items():
    if h.startswith('down_'):
        for o in under[0]:
            ACC_CLEAR[('V3_acc_headphones_' + h, o.name)] = (0.0005, 'all')
        ACC_CLEAR[('V3_acc_headphones_' + h, 'V3_hoodie')] = (0.002, 'all')
# Parts of one mesh, by the bones that carry most of each point: the right forearm's sleeve and the rest of the hoodie.
hood_groups = {g.index: g.name for g in hood_o.vertex_groups}
FOREARM_R = {v.index for v in hood_o.data.vertices if sum(g.weight for g in v.groups if hood_groups[g.group] in ('lowerarm_r', 'hand_r')) > 0.5}
PARTS = {'V3_hoodie/forearm_r': ('V3_hoodie', FOREARM_R, True), 'V3_hoodie/body': ('V3_hoodie', FOREARM_R, False)}


def part_bvh(o, dg, keep, inside):
    ev = o.evaluated_get(dg)
    me = ev.to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]
    nv = len(o.data.vertices)
    ps = [tuple(p.vertices) for p in me.polygons if all(i < nv and (i in keep) == inside for i in p.vertices)]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, ps), [vs[i] for i in sorted({i for q in ps for i in q})]
# As the page turns it while walking about: 0.75 either way, up 0.245 and down 0.28 (up is negative about x here).
LOOK_TURNS = [(0.75, 0), (-0.75, 0), (0, -0.245), (0, 0.28), (0.6, -0.245), (-0.6, -0.245), (0.6, 0.28), (-0.6, 0.28)]
LOOK_CLIPS = ('Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start', 'Jump_Land', 'Roll')
TIPPED = ('Crouch_Idle_Loop', 'Crouch_Fwd_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll')
HEAD_SIZE = 0.9


def nearest(a, b, reach=0.03):
    # How close two surfaces come: 0 if any of their triangles cross, else each one's points against the other.
    (ta, va), (tb, vb) = a, b
    if ta.overlap(tb):
        return 0.0
    d = reach
    for t, vs in ((tb, va), (ta, vb)):
        for p in vs:
            h = t.find_nearest(p, d)
            if h[0] is not None:
                d = min(d, h[3])
    return d


def hood_poses():
    pb = arm.pose.bones['Head']
    inv = arm.matrix_world.inverted().to_3x3()
    for tr in [t for t in arm.animation_data.nla_tracks if t.strips]:
        act = tr.strips[0].action
        arm.animation_data.action = act
        if act.slots:
            arm.animation_data.action_slot = act.slots[0]
        f0, f1 = act.frame_range
        at = range(int(f0), int(f1) + 1) if tr.name == 'SitPoses' else [int(round(f0 + (f1 - f0) * k / 7)) for k in range(8)]
        for frame in at:
            turns = [(0, 0)] + (LOOK_TURNS if tr.name in LOOK_CLIPS and frame in at[::2] else [])
            for yaw, pitch in turns:
                bpy.context.scene.frame_set(frame)
                if yaw or pitch:
                    # The page's look round: a turn in the room's axes on top of the animated head.
                    R = Matrix.Rotation(yaw, 4, (inv @ Vector((0, 0, 1))).normalized()) @ Matrix.Rotation(pitch, 4, (inv @ Vector((1, 0, 0))).normalized())
                    M = pb.matrix.copy()
                    pb.matrix = Matrix.Translation(M.translation) @ R @ Matrix.Translation(-M.translation) @ M
                pb.scale = (HEAD_SIZE,) * 3
                bpy.context.view_layer.update()
                yield f'{tr.name} {frame}' + (f' look {yaw} {pitch}' if yaw or pitch else ''), bool(yaw or pitch) and tr.name in TIPPED


saved = {b.name: (b.location.copy(), b.rotation_quaternion.copy(), b.rotation_euler.copy(), b.scale.copy()) for b in arm.pose.bones}
saved_frame = bpy.context.scene.frame_current
rest_len = {}
arm.data.pose_position = 'REST'
dg = bpy.context.evaluated_depsgraph_get()
for hn, (n_shell, _, _) in HOOD_PARTS.items():
    vs = world_bvh(bpy.data.objects[hn], dg)[1]
    rest_len[hn] = [(a, b, (vs[a] - vs[b]).length) for a, b in (e.vertices[:] for e in bpy.data.objects[hn].data.edges) if max(a, b) < n_shell and (vs[a] - vs[b]).length > 0.004]
arm.data.pose_position = 'POSE'
closest_at, stretch, acc_at, n_poses = {}, {}, {}, 0
near_names = sorted({n for v in HOOD_NEAR.values() for n in v} | {n for v in HOOD_ON.values() for n in v} | {n for pair in ACC_CLEAR for n in pair if n not in PARTS})
for label, tipped in hood_poses():
    n_poses += 1
    dg = bpy.context.evaluated_depsgraph_get()
    trees = {n: world_bvh(bpy.data.objects[n], dg) for n in near_names}
    trees.update({k: part_bvh(bpy.data.objects[n], dg, keep, inside) for k, (n, keep, inside) in PARTS.items()})
    for hn, (n_shell, n_seam, _) in HOOD_PARTS.items():
        cloth = world_bvh(bpy.data.objects[hn], dg, 0, n_seam)
        edge = world_bvh(bpy.data.objects[hn], dg, n_seam)
        found = {f'{hn} on {g}': nearest(cloth, trees[g]) for g in HOOD_ON[hn]}
        for key, names in HOOD_NEAR.items():
            found[f'{hn} vs {key}'] = min(nearest(cloth, trees[n]) for n in names)
            if key != 'backpack':
                found[f'{hn} edge vs {key}'] = min(nearest(edge, trees[n]) for n in names)
        for key, d in found.items():
            key += ' (head turned, crouched, jumping or rolling)' if tipped and ' on ' not in key else ''
            if key not in closest_at or d < closest_at[key][0]:
                closest_at[key] = (d, label)
        vs = cloth[1]
        ratios = [(vs[a] - vs[b]).length / l0 for a, b, l0 in rest_len[hn]]
        for key, v in ((hn + ' stretches', max(ratios) - 1), (hn + ' bunches', 1 - min(ratios))):
            if v > stretch.get(key, (0, ''))[0]:
                stretch[key] = (v, label)
    for (a, g), (least, held) in ACC_CLEAR.items():
        key = f'{a} vs {g}'
        if held == 'shown' or (held == 'moves' and label.split()[0] not in MOVES):
            key += ' (printed)'
        elif held == 'all' and tipped and a.startswith('V3_acc_headphones'):
            key += ' (head turned, crouched, jumping or rolling)'
        d = nearest(trees[a], trees[g])
        if key not in acc_at or d < acc_at[key][0]:
            acc_at[key] = (d, label, least)
for b in arm.pose.bones:
    b.location, b.rotation_quaternion, b.rotation_euler, b.scale = saved[b.name]
arm.animation_data.action = None
bpy.context.scene.frame_set(saved_frame)
print('hood down, closest in', n_poses, 'poses:')
for key, (d, label) in sorted(closest_at.items()):
    print(f'  {key}: {d * 1000:.1f} mm ({label})')
for key, (w, label) in sorted(stretch.items()):
    print(f'  {key} at most {w * 100:.0f}% ({label})')
bad = sorted(k for k, (d, _) in closest_at.items() if ' edge ' not in k and '(head turned' not in k and d < (0.001 if ' on ' in k else 0.002))
assert not bad, f'the hood down touches something: {bad}'
assert all(w < 0.9 for k, (w, _) in stretch.items() if k.endswith('stretches')), f'the hood down stretches too far: {stretch}'
print('accessories, closest in', n_poses, 'poses:')
for key, (d, label, least) in sorted(acc_at.items()):
    print(f'  {key}: {d * 1000:.1f} mm, at least {least * 1000:.1f} ({label})')
bad = sorted(k for k, (d, _, least) in acc_at.items() if not k.endswith(')') and d < least)
assert not bad, f'an accessory touches something: {bad}'

for m in bpy.data.materials:
    for n in list(m.node_tree.nodes if m.node_tree else []):
        if n.type == 'TEX_IMAGE' and (not n.image or len(n.image.pixels) == 0):
            m.node_tree.nodes.remove(n)
print('objects', sorted(o.name for o in bpy.data.objects if o.type == 'MESH'))
arm.data.pose_position = 'REST'
dg = bpy.context.evaluated_depsgraph_get()
tris = 0
for o in bpy.data.objects:
    if o.type == 'MESH':
        me = o.evaluated_get(dg).to_mesh()
        tris += sum(len(p.vertices) - 2 for p in me.polygons)
        ps = [o.matrix_world @ v.co for v in me.vertices]
        ext = max(max(p[i] for p in ps) - min(p[i] for p in ps) for i in range(3)) if ps else 0
        if ext > 1.95:
            print('size warning', o.name, round(ext, 2))
        o.evaluated_get(dg).to_mesh_clear()
arm.data.pose_position = 'POSE'
print('total triangles (all options)', tris)
if 'DEBUG' in PREVIEW:
    arm.data.pose_position = 'REST'
    dg = bpy.context.evaluated_depsgraph_get()
    for name in ('V3_hoodie', 'V3_pants'):
        o = bpy.data.objects[name]
        me = o.evaluated_get(dg).to_mesh()
        ps = [o.matrix_world @ v.co for v in me.vertices]
        raw = [o.matrix_world @ v.co for v in o.data.vertices]
        for z in [0.84 + 0.03 * i for i in range(14)]:
            sl = [p for p in ps if abs(p.z - z) < 0.012 and abs(p.x) < 0.3]
            sr = [p for p in raw if abs(p.z - z) < 0.012 and abs(p.x) < 0.3]
            if sl:
                print(name, round(z, 2), 'eval y', round(min(p.y for p in sl), 3), round(max(p.y for p in sl), 3), 'x', round(max(abs(p.x) for p in sl), 3),
                      '| raw y', round(min(p.y for p in sr), 3) if sr else '-', round(max(p.y for p in sr), 3) if sr else '-')
        o.evaluated_get(dg).to_mesh_clear()
    arm.data.pose_position = 'POSE'

# `-- <prefix>HEADS`: every head with its hood up and with it down, from the front three-quarter and from behind.
if PREVIEW and 'HEADS' in PREVIEW:
    from preview_lib import render_views
    SETS = {'hood': (['V3_head_void', 'V3_socket'], ['V3_head_void_full']), 'tv': (['V3_head_tv', 'V3_head_tv_neck'], ['V3_head_tv', 'V3_head_tv_neck', 'V3_head_tv_antennas']),
            'visor': (['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face', 'V3_socket'],) * 2, 'emoji': (['V3_head_emoji', 'V3_socket'],) * 2, 'mosaic': (['V3_head_toy', 'V3_head_toy_neck'],) * 2}
    every = {n for up, down in SETS.values() for n in up + down} | {'V3_hood_up', 'V3_hood_up_tv', 'V3_hood_down'} | {o.name for o in bpy.data.objects if o.name.startswith('V3_acc_')}
    tr = arm.animation_data.nla_tracks['Idle_Loop']
    arm.animation_data.action = tr.strips[0].action
    if tr.strips[0].action.slots:
        arm.animation_data.action_slot = tr.strips[0].action.slots[0]
    bpy.context.scene.frame_set(10)
    for key, (up_set, down_set) in SETS.items():
        for up in (True, False):
            show = set(up_set if up else down_set) | ({'V3_hood_up_tv' if key == 'tv' else 'V3_hood_up'} if up else {'V3_hood_down'})
            for o in bpy.data.objects:
                if o.name in every:
                    o.hide_render = o.name not in show
            render_views(f'{PREVIEW}-{key}-{"up" if up else "down"}', target=(0, 0, 1.5), dist=1.6, views=(('3q', 30), ('back', 160)), res=(420, 480), height=1.62)
    for o in bpy.data.objects:
        o.hide_render = False
    arm.animation_data.action = None
elif PREVIEW and 'FEET' in PREVIEW:
    # `-- <prefix>FEET`: the ankles up close, standing and mid-stride, and one hand.
    from preview_lib import render_views
    keep = set(LOOKS['boxy hoodie, straight trousers'][0])
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.hide_render = o.name not in keep
    for clip, frame in (('Idle_Loop', 10), ('Walk_Loop', 8), ('Sprint_Loop', 6), ('Crouch_Idle_Loop', 10)):
        tr = arm.animation_data.nla_tracks[clip]
        arm.animation_data.action = tr.strips[0].action
        if tr.strips[0].action.slots:
            arm.animation_data.action_slot = tr.strips[0].action.slots[0]
        bpy.context.scene.frame_set(frame)
        render_views(f'{PREVIEW}-{clip}', target=(0, 0, 0.14), dist=1.0, views=(('front', 20), ('side', 90), ('back', 200)), res=(640, 520), height=0.3)
        render_views(f'{PREVIEW}-{clip}-top', target=(0, 0, 0.14), dist=0.75, views=(('3q', 40),), res=(640, 520), height=0.75)
        if clip == 'Idle_Loop':
            hand = arm.matrix_world @ arm.pose.bones['hand_l'].tail
            render_views(f'{PREVIEW}-hand', target=tuple(hand), dist=0.55, views=(('front', 0), ('out', 90), ('back', 180), ('in', 270)), res=(520, 520), height=hand.z + 0.08)
    for o in bpy.data.objects:
        o.hide_render = False
    arm.animation_data.action = None
elif PREVIEW:
    from preview_lib import render_views
    HEADSET = {'hood': ['V3_hood_up', 'V3_head_void', 'V3_socket'], 'tv': ['V3_head_tv', 'V3_head_tv_neck', 'V3_hood_down'],
               'visor': ['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face', 'V3_hood_down', 'V3_socket'],
               'emoji': ['V3_head_emoji', 'V3_hood_down', 'V3_socket'], 'toy': ['V3_head_toy', 'V3_hood_down', 'V3_head_toy_neck'], 'mosaic': ['V3_head_toy', 'V3_hood_up', 'V3_head_toy_neck']}
    swap = {n for v in HEADSET.values() for n in v} | {o.name for o in bpy.data.objects if o.name.startswith('V3_acc_')}
    tr = arm.animation_data.nla_tracks['Idle_Loop']
    arm.animation_data.action = tr.strips[0].action
    if tr.strips[0].action.slots:
        arm.animation_data.action_slot = tr.strips[0].action.slots[0]
    bpy.context.scene.frame_set(10)
    for key, names in HEADSET.items():
        for o in bpy.data.objects:
            if o.name in swap:
                o.hide_render = o.name not in names
        if key == 'hood':
            render_views(PREVIEW + '-body', target=(0, 0, 1.0), dist=3.3, views=(('front', 0), ('side', 90), ('back', 180), ('3q', 35)))
            arm.data.pose_position = 'REST'
            render_views(PREVIEW + '-rest', target=(0, 0, 1.0), dist=3.3, views=(('back', 180), ('side', 90)))
            if 'DEBUG' in PREVIEW:
                keep = {o.name: o.hide_render for o in bpy.data.objects}
                for only in ('V3_hoodie', 'V3_pants', 'V3_pocket'):
                    for o in bpy.data.objects:
                        if o.type == 'MESH':
                            o.hide_render = o.name != only
                    render_views(PREVIEW + '-only-' + only, target=(0, 0, 1.0), dist=2.4, views=(('side', 90), ('back', 180)), res=(400, 500))
                for o in bpy.data.objects:
                    o.hide_render = keep[o.name]
            arm.data.pose_position = 'POSE'
        render_views(PREVIEW + '-' + key, target=(0, 0, 1.65), dist=1.2, views=(('3q', 30),), res=(480, 520), height=1.72)
    for o in bpy.data.objects:
        if o.name in swap:
            o.hide_render = o.name not in HEADSET['hood'] + ['V3_acc_headphones_up', 'V3_acc_chain', 'V3_acc_watch', 'V3_acc_bracelets', 'V3_acc_tea']
    render_views(PREVIEW + '-acc', target=(0, 0, 1.25), dist=2.1, views=(('3q', 25),), res=(560, 680), height=1.5)
    for o in bpy.data.objects:
        o.hide_render = False
    arm.animation_data.action = None

bpy.ops.object.select_all(action='DESELECT')
# Keyframes as they are, not resampled every frame: the sitting clips have a handful of poses each, and sampling them
# every frame added 2 MB.
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='NLA_TRACKS',
                          export_image_format='WEBP', export_yup=True, export_apply=True, export_skins=True,
                          export_force_sampling=False)
print('exported', OUT)
