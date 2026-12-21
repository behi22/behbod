# Blender side of the residents' build: meshes from arrays, materials, baking from the sculpt to the game mesh.
import bpy, os
import numpy as np


def below_normal():
    # Bakes run at below-normal priority so the laptop stays usable.
    if os.name != 'nt':
        return
    import ctypes
    from ctypes import wintypes
    k = ctypes.WinDLL('kernel32')
    k.GetCurrentProcess.restype = wintypes.HANDLE
    k.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    k.SetPriorityClass(k.GetCurrentProcess(), 0x4000)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 1
    if sc.world is None:
        sc.world = bpy.data.worlds.new('World')
    return sc


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def make_mesh(name, V, faces, mats=None):
    # `faces`: an (n, k) array of one polygon size, or a list of such arrays.
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', np.asarray(V, dtype=np.float32).ravel())
    polys = [np.asarray(f, dtype=np.int32) for f in (faces if isinstance(faces, list) else [faces]) if len(f)]
    loops = np.concatenate([p.ravel() for p in polys])
    sizes = np.concatenate([np.full(len(p), p.shape[1], dtype=np.int32) for p in polys])
    me.loops.add(len(loops))
    me.loops.foreach_set('vertex_index', loops)
    me.polygons.add(len(sizes))
    me.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    me.update(calc_edges=True)
    me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), dtype=bool))
    ob = link(bpy.data.objects.new(name, me))
    for m in mats or []:
        ob.data.materials.append(m)
    return ob


def color_attr(ob, name, vals):
    # Three numbers at each point, kept as a linear colour.
    c4 = np.ones((len(vals), 4), dtype=np.float32)
    c4[:, :3] = vals
    ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT').data.foreach_set('color', c4.ravel())


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3, dtype=np.float32)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def nodes(m):
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    return nt.nodes, nt.links


def principled(name, color):
    m = bpy.data.materials.new(name)
    N, L = nodes(m)
    out = N.new('ShaderNodeOutputMaterial')
    bs = N.new('ShaderNodeBsdfPrincipled')
    bs.inputs['Base Color'].default_value = (*color, 1)
    L.new(bs.outputs['BSDF'], out.inputs['Surface'])
    return m


def textured(name, color_img, normal_img=None):
    # A game material as glTF reads it: base colour, and a tangent-space normal map. The page gives it its light.
    m = principled(name, (1, 1, 1))
    N, L = m.node_tree.nodes, m.node_tree.links
    bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    tc = N.new('ShaderNodeTexImage'); tc.image = color_img
    L.new(tc.outputs['Color'], bs.inputs['Base Color'])
    if normal_img is not None:
        tn = N.new('ShaderNodeTexImage'); tn.image = normal_img
        nm = N.new('ShaderNodeNormalMap')
        L.new(tn.outputs['Color'], nm.inputs['Color'])
        L.new(nm.outputs['Normal'], bs.inputs['Normal'])
    return m


def image(name, size, data=None, linear=False, deep=False):
    # deep: full floats, for values read back rather than looked at.
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=deep)
    img.colorspace_settings.name = 'Non-Color' if linear else 'sRGB'
    if data is not None:
        img.pixels.foreach_set(np.asarray(data, dtype=np.float32).ravel())
    return img


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def emitter(name, attr):
    # A bake source: emission straight from one of the mesh's colour attributes.
    m = bpy.data.materials.new(name)
    N, L = nodes(m)
    out = N.new('ShaderNodeOutputMaterial')
    e = N.new('ShaderNodeEmission')
    a = N.new('ShaderNodeAttribute'); a.attribute_name = attr
    L.new(a.outputs['Color'], e.inputs['Color'])
    L.new(e.outputs['Emission'], out.inputs['Surface'])
    return m


def bake_target(ob, img):
    # Every material on the game mesh gets the picture as its active node, which is where a bake writes.
    for m in ob.data.materials:
        N = m.node_tree.nodes
        n = next((x for x in N if x.type == 'TEX_IMAGE' and x.name == '_bake'), None) or N.new('ShaderNodeTexImage')
        n.name = '_bake'
        n.image = img
        N.active = n


def bake(kind, high, low, img, extrude=0.004, reach=0.01, samples=1, margin=12):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    bake_target(low, img)
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True); low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=extrude, max_ray_distance=reach,
                        margin=margin, margin_type='EXTEND', normal_space='TANGENT', use_clear=True)


def save_png(img, path):
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()


def smooth_angle(ob):
    for p in ob.data.polygons:
        p.use_smooth = True
