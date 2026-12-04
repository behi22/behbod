"""Every seat in the house with the character sat in it, posed in its sitting style exactly as the character build
poses it: how far its skin goes into the furniture. Cushions give a little and bean bags more; nothing else may be
sat through (a shin inside a sofa's base, knees through the egg chair's shell).

  blender -b --factory-startup -P blender/build_world.py -- seats
"""
import bpy, math
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from . import sitposes as S

# How far skin may go into a piece, by a part of its name (the first that matches), in metres.
GIVE = (('bean', 0.12), ('dent', 0.12), ('cushion', 0.03), ('pillow', 0.045), ('seat', 0.03), ('rug', 0.01))
FIRM = 0.02
# Only the look every visitor starts in is checked: the void head under the hood, no accessories or earned pieces.
SKIP = ('V3_acc_', 'V3_kit_')


def _give(name):
    return next((g for part, g in GIVE if part in name), FIRM)


def _crossings(tree, p, d):
    n, o = 0, p.copy()
    for _ in range(64):
        hit = tree.ray_cast(o, d)
        if hit[0] is None:
            break
        n += 1
        o = hit[0] + d * 1e-4
    return n


RAYS = (Vector((0.31, 0.17, 0.94)).normalized(), Vector((-0.27, 0.88, -0.39)).normalized())


def _inside(tree, p):
    # Inside only when it is behind the nearest face and both slanted rays cross the piece an odd number of times, so
    # open pieces (a pane, a lamp's shade, an open tube) and hollow ones (the egg's shell) are judged right.
    near = tree.find_nearest(p)
    if near[0] is None or (p - near[0]).dot(near[1]) >= 0:
        return None
    if any(_crossings(tree, p, d) % 2 == 0 for d in RAYS):
        return None
    return near[3]


def measure(root, interact):
    bpy.ops.import_scene.gltf(filepath=root + '/web/assets/behbod_v3.glb')
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    arm.rotation_mode = 'XYZ'
    body = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('V3_') and not o.name.startswith(SKIP)
            and not (o.name.startswith('V3_head_') and o.name != 'V3_head_void') and not (o.name.startswith('V3_hood_') and o.name != 'V3_hood_up')]
    furniture = [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.startswith('V3_')]
    chair = S.pose_from_action(arm, 'Sitting_Idle_Loop')
    dg = bpy.context.evaluated_depsgraph_get()
    trees = {}

    def tree(o):
        if o.name not in trees:
            me = o.evaluated_get(dg).to_mesh()
            trees[o.name] = BVHTree.FromPolygons([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
            o.evaluated_get(dg).to_mesh_clear()
        return trees[o.name]

    out = {}
    for it in (i for i in interact if i.get('seat')):
        S.build_pose(arm, chair, S.FAMILIES[it['kind']])
        hip, seat, a = S.head(arm, 'pelvis'), Vector(it['seat']), math.radians(it['face'] + 90)
        arm.scale = (S.SCALE,) * 3
        arm.rotation_euler = (0, 0, a)
        arm.location = seat - Matrix.Rotation(a, 3, 'Z') @ (hip * S.SCALE)
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        near = [o for o in furniture if any(((o.matrix_world @ Vector(c)) - seat).length < 1.5 for c in o.bound_box)]
        worst = {}
        for b in body:
            me = b.evaluated_get(dg).to_mesh()
            for v in me.vertices:
                p = b.matrix_world @ v.co
                if (p - seat).length > 1.3:
                    continue
                for o in near:
                    t = tree(o)
                    depth = _inside(t, p)
                    if depth is not None:
                        if depth > worst.get(o.name, 0):
                            worst[o.name] = depth
            b.evaluated_get(dg).to_mesh_clear()
        out[it['id']] = {k: round(v, 3) for k, v in worst.items()}
    return out


def report(res):
    ok = True
    for sid, worst in res.items():
        bad = {k: v for k, v in worst.items() if v > _give(k)}
        ok &= not bad
        shown = ', '.join(f'{k} {v * 100:.1f} cm' for k, v in sorted(worst.items(), key=lambda kv: -kv[1])) or 'clear'
        print(f"{sid:16s} {'FAIL' if bad else 'pass'}  {shown}")
    print('seats: ' + ('every seat sat in, not through' if ok else 'some seats are sat through'))
    return ok
