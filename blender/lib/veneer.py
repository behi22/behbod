"""The grain of a wood as a picture of its own, for the page to lay over a piece whose baked map holds only the light
(web/src/grand.js): the map stays small and the grain stays sharp."""
import os
import bpy
import numpy as np


def take(root, name, wood, flat, size, px, mean):
    """`wood`: its material, grain along y. The picture's x runs along the grain and its y across, `size` metres; a dot of the
    colour `flat`, which the piece is baked in, is `mean` in it."""
    scn = bpy.context.scene
    scn.render.engine, scn.cycles.device, scn.cycles.samples, scn.cycles.use_denoising = 'CYCLES', 'CPU', 24, False
    (long, wide), (w, h) = size, px
    me = bpy.data.meshes.new('veneer')
    me.from_pydata([(0, 0, 0), (0, long, 0), (wide, long, 0), (wide, 0, 0)], [], [(0, 1, 2, 3)])
    me.uv_layers.new(name='UV').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1])
    o = bpy.data.objects.new('veneer', me)
    scn.collection.objects.link(o)
    me.materials.append(wood)
    nt = wood.node_tree
    out, glow = nt.nodes['Material Output'], nt.nodes.new('ShaderNodeEmission')
    nt.links.new(nt.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_socket, glow.inputs['Color'])
    nt.links.new(glow.outputs['Emission'], out.inputs['Surface'])
    img = bpy.data.images.new('veneer', w, h, float_buffer=True)
    n = nt.nodes.new('ShaderNodeTexImage')
    n.image, nt.nodes.active = img, n
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='EMIT', margin=0)
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[..., :3]
    print('  veneer: its colour on average', [round(float(v), 4) for v in a.mean((0, 1))], 'against', flat, flush=True)
    a = a / np.array(flat, np.float32) * mean
    print(f'  {100 * float((a > 1).any(2).mean()):.2f}% of it lighter than the picture can hold', flush=True)
    a = np.clip(a, 0, 1)
    a = np.where(a <= 0.0031308, 12.92 * a, 1.055 * np.power(a, 1 / 2.4) - 0.055)
    to = bpy.data.images.new(name, w, h, alpha=False)
    to.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    to.file_format = 'WEBP'
    path = os.path.join(root, 'web', 'assets', 'zones', name + '.webp')
    to.save(filepath=path, quality=84)
    print('  ', name, os.path.getsize(path), 'bytes', flush=True)
