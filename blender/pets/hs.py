# Hard-surface helpers for the robot: rounded prisms, cylinders, booleans, bevels and smooth-by-angle shading.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix


def new(name, bm, mat=None, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    if mat:
        ob.data.materials.append(mat)
    return ob


def rrect(w, h, r, n=6):
    # Rounded rectangle outline in the XZ plane (x across, z up), counter-clockwise seen from -Y.
    r = min(r, w / 2, h / 2)
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def prism(name, outline, depth, mat=None, loc=(0, 0, 0), bevel=0.0, segs=3):
    # An outline (x, z) pushed out `depth` along -Y (its front at y = -depth/2), bevelled on its front and back edges.
    bm = bmesh.new()
    vf = [bm.verts.new((x, depth / 2, z)) for x, z in outline]
    f = bm.faces.new(vf[::-1])
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in ext['geom']:
        if isinstance(v, bmesh.types.BMVert):
            v.co.y -= depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new(name, bm, mat, loc)
    if bevel > 0:
        m = ob.modifiers.new('bev', 'BEVEL')
        m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
        m.harden_normals = False
    smooth(ob)
    return ob


def rbox(name, size, loc, r, mat=None, segs=5, rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = new(name, bm, mat, loc)
    ob.rotation_euler = rot
    if r > 0:
        m = ob.modifiers.new('bev', 'BEVEL')
        m.width = r; m.segments = segs; m.limit_method = 'NONE'; m.profile = 0.5
    smooth(ob)
    return ob


def cyl(name, r, depth, loc, mat=None, axis='Z', verts=48, r2=None, bevel=0.0, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    R = {'Z': Matrix(), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    bmesh.ops.transform(bm, matrix=R, verts=bm.verts)
    ob = new(name, bm, mat, loc)
    if bevel > 0:
        m = ob.modifiers.new('bev', 'BEVEL')
        m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(40)
    smooth(ob)
    return ob


def sphere(name, r, loc, mat=None, seg=32, ring=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=r)
    ob = new(name, bm, mat, loc)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def torus(name, R, r, loc, mat=None, axis='Z', n=48, m=16):
    bm = bmesh.new()
    verts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        row = []
        for j in range(m):
            b = 2 * math.pi * j / m
            row.append(bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b))))
        verts.append(row)
    for i in range(n):
        for j in range(m):
            bm.faces.new((verts[i][j], verts[(i + 1) % n][j], verts[(i + 1) % n][(j + 1) % m], verts[i][(j + 1) % m]))
    Rm = {'Z': Matrix(), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    bmesh.ops.transform(bm, matrix=Rm, verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new(name, bm, mat, loc)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def smooth(ob):
    # Smooth but for edges sharper than 35 degrees.
    me = ob.data
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    me.set_sharp_from_angle(angle=math.radians(35))


def apply(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    return ob


def cut(target, cutters):
    # Boolean the cutters out of the target (exact solver), then drop the cutters.
    if not isinstance(cutters, (list, tuple)):
        cutters = [cutters]
    coll = bpy.data.collections.new('_cut')
    bpy.context.scene.collection.children.link(coll)
    for c in cutters:
        for u in list(c.users_collection):
            u.objects.unlink(c)
        coll.objects.link(c)
        apply(c)
    m = target.modifiers.new('bool', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.operand_type = 'COLLECTION'
    m.collection = coll
    m.solver = 'EXACT'
    apply(target)
    for c in cutters:
        bpy.data.objects.remove(c)
    bpy.data.collections.remove(coll)
    smooth(target)
    return target


def chamfer(ob, width):
    # A fine flat edge along every sharp corner.
    m = ob.modifiers.new('chamfer', 'BEVEL')
    m.width = width; m.segments = 1; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(50); m.use_clamp_overlap = False
    apply(ob)
    smooth(ob)
    return ob


def lathe(name, prof, mat=None, loc=(0, 0, 0), n=28):
    # A profile (radius, height), from the bottom out and up, turned round the upright axis; radius 0 closes it.
    bm = bmesh.new()
    rows = [[bm.verts.new((r * math.cos(2 * math.pi * k / n), r * math.sin(2 * math.pi * k / n), z)) for k in range(n)] if r > 0 else [bm.verts.new((0, 0, z))] for r, z in prof]
    for a, b in zip(rows, rows[1:]):
        for k in range(n):
            bm.faces.new([v for v in dict.fromkeys((a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]))])
    ob = new(name, bm, mat, loc)
    smooth(ob)
    return ob


def ring_rr(name, w, h, r, t, depth, loc, mat=None):
    # A thin rounded-rectangle ring (outer size w x h, band t), `depth` deep along Y.
    o = rrect(w, h, r, 8)
    i = rrect(w - 2 * t, h - 2 * t, max(r - t, 0.0005), 8)
    bm = bmesh.new()
    lay = []
    for y in (-depth / 2, depth / 2):
        lay.append(([bm.verts.new((x, y, z)) for x, z in o], [bm.verts.new((x, y, z)) for x, z in i]))
    n = len(o)
    for k in range(n):
        k2 = (k + 1) % n
        (fo, fi), (bo, bi) = lay
        bm.faces.new((fo[k], fo[k2], fi[k2], fi[k]))
        bm.faces.new((bo[k], bi[k], bi[k2], bo[k2]))
        bm.faces.new((fo[k], bo[k], bo[k2], fo[k2]))
        bm.faces.new((fi[k], fi[k2], bi[k2], bi[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new(name, bm, mat, loc)
