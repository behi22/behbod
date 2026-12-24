"""The two Persian wall pieces as the house's bake sees them: plain bodies that throw their shade, in no zone, so none of
them is baked or exported, and the real lights made for them. The pieces themselves are lit by blender/build_persia.py."""
import bpy, bmesh, math
from mathutils import Matrix, Vector
from .core import GROUPS
from persia import FRAME, GUESTS, HALO, HALO_POWER, LAMP, LAMP_POWER, LAMP_WARM, PAINTING, SPOT_POWER, SPOT_WHITE, SPOTS, SUN


def _body(name, bm, colour):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*colour, 1), 0.8
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def _light(name, kind, energy, colour, matrix, **more):
    l = bpy.data.lights.new(name, kind)
    l.energy, l.color = energy, colour
    for k, v in more.items():
        setattr(l, k, v)
    o = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = matrix
    return o


def _toward(at, axis):
    return Matrix.Translation(at) @ Vector(axis).to_track_quat('-Z', 'Y').to_matrix().to_4x4()


def spots():
    return [_light(f'L_sun_spot{i}', 'SPOT', SPOT_POWER * s['power'], SPOT_WHITE, _toward(s['at'], s['axis']), spot_size=math.radians(2 * s['half']), spot_blend=1.0, shadow_soft_size=0.02)
            for i, s in enumerate(SPOTS)]


def halo(n=48):
    (y, z), out = SUN['at'], []
    for i in range(n):
        a = 2 * math.pi * (i + 0.5) / n
        d = Vector((0, math.cos(a), math.sin(a)))
        at = Vector((HALO['off'], y, z)) + d * HALO['r']
        m = Matrix((Vector((0, d.z, -d.y)), Vector((1, 0, 0)), -d)).transposed().to_4x4()      # looks outward, its length round the rim
        out.append(_light(f'L_sun_halo{i}', 'AREA', HALO_POWER / n, LAMP_WARM, Matrix.Translation(at) @ m, shape='RECTANGLE', size=2 * math.pi * HALO['r'] / n, size_y=HALO['wide']))
        out[-1]['zone'] = 'shell'                          # it reaches nothing but the wall
    return out


def picture_lamp():
    (x, y, z), (u, v, w) = PAINTING, LAMP['at']
    return [_light('L_painting', 'AREA', LAMP_POWER, LAMP_WARM, Matrix.Translation((x - u, y + w, z + v - 0.002)) @ Matrix.Rotation(math.radians(-LAMP['lean']), 4, 'X'), shape='RECTANGLE', size=LAMP['size'][0], size_y=LAMP['size'][1], spread=math.radians(LAMP['spread']))]


def bodies():
    (y, z), r = SUN['at'], SUN['r']
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=96, radius1=r, radius2=r - 0.03, depth=0.045, matrix=Matrix.Translation((SUN['off'] + 0.0225, y, z)) @ Matrix.Rotation(math.radians(90), 4, 'Y'))
    # Hollow at the back, as the sun is: the strip of light sits in it.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if len(f.verts) > 4 and f.calc_center_median().x < SUN['off'] + 0.01], context='FACES_ONLY')
    sun = _body('guest_sun', bm, (0.16, 0.16, 0.24))
    (x, y, z), (a, b), t = PAINTING, FRAME['half'], FRAME['deep'] - 0.01
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((x, y + t / 2, z)) @ Matrix.Diagonal((2 * a, t, 2 * b, 1)))
    frame = _body('guest_frame', bm, (0.30, 0.20, 0.09))
    (u, v, w), long = LAMP['at'], LAMP['size'][0] + 0.036
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=0.021, radius2=0.021, depth=long, matrix=Matrix.Translation((x, y + w, z + v + 0.003)) @ Matrix.Rotation(math.radians(90), 4, 'Y'))
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < z + v], context='FACES')
    return [sun, frame, _body('guest_lamp', bm, (0.45, 0.30, 0.10))]


def hang():
    """Everything of the two pieces that lights or shades the house. The walls they hang on are the shell's, so its light
    holds their shade and their glow from then on, and its model says so."""
    bodies(), spots(), halo(), picture_lamp()
    GROUPS['shell']['holds'] = [GUESTS]
