"""The game's board (blender/nard_board.mjs, drawn by nard_pictures.mjs) as it lies open on the table, and one of each of the
things that move on it: a checker of either side, a die, the cup, each round its own middle."""
import bpy
import numpy as np
from mathutils import Matrix
from feasts.kit import THINGS
from .forms import PICTURES
from .table import TOP

MATT = {'Metallic': 0.0, 'Roughness': 1.0, 'Specular IOR Level': 0.0, 'Coat Weight': 0.0, 'Sheen Weight': 0.0}


def matt(mat):
    """Bakes as matt paint, the shine is the page's: how glossy it was, and whether it is metal."""
    b = mat.node_tree.nodes['Principled BSDF']
    if 'shine' not in mat:
        mat['shine'] = [max(0.05, min(0.9, 1.0 - b.inputs['Roughness'].default_value)), 1.0 if b.inputs['Metallic'].default_value > 0.5 else 0.0]
        for k, v in MATT.items():
            for l in list(b.inputs[k].links):
                mat.node_tree.links.remove(l)
            b.inputs[k].default_value = v
    return mat['shine']


def build():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=PICTURES + '/board.glb')
    new = [o for o in bpy.data.objects if o not in before]
    # The board lies turned a quarter: you sit on the east chair. It leaves the cup its room (ASIDE in the game's bglayout.js).
    on_table = Matrix.Translation((0, -0.014, TOP)) @ Matrix.Rotation(np.pi / 2, 4, 'Z')
    bpy.context.view_layer.update()
    placed = [(o, o.matrix_world.copy()) for o in new if o.type == 'MESH']
    for o, m in placed:
        top = o
        while top.parent:
            top = top.parent
        thing = top.name.split('.')[0]
        me = o.data = o.data.copy()
        me.transform((on_table if thing == 'board' else Matrix()) @ m)
        if m.determinant() < 0:
            me.flip_normals()
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        me.attributes.new('shine', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.tile(np.array([*matt(me.materials[0]), 0, 1], np.float32), (n, 1)).ravel())
        if me.uv_layers:
            me.uv_layers[0].name = 'design'
        else:
            me.uv_layers.new(name='design')
        # The narrow bands of khatam get the most of the picture for their size, then the two playing fields.
        high, wide, long = np.sort(np.ptp(co.reshape(-1, 3), 0))
        o['layer'], o['detail'] = 'items', 1.3 if high > 0.0005 else 5.0 if wide < 0.012 else 2.5 if wide * long > 0.05 else 1.3
        THINGS.setdefault(thing, []).append(o)
    for o, _ in placed:
        o.parent, o.matrix_world = None, Matrix()
    for o in [o for o in new if o.type != 'MESH']:
        bpy.data.objects.remove(o)
