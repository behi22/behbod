"""Wood whose sharp grain the page lays over what is baked (web/src/shine.js): the faces a zone names in its group as `grained`
come out as a mesh of their own, <zone>_grain, each corner with its place on the grain's picture in metres, along and across."""
import bmesh, bpy


def mark(o, ways):
    """While the pieces still have their materials: `ways` = {'of': {material: the axis its grain runs along}, 'north': only what
    lies south of this, 'head': over this a board lies across}. Boards one looks down on are left out."""
    me = o.data
    axis, head = [ways['of'].get(s.material.name, -1) for s in o.material_slots], ways.get('head', 1e9)
    me.attributes.new('grained', 'INT', 'FACE').data.foreach_set('value', [0 if p.center.y > ways['north'] or abs(p.normal.z) > 0.9 or axis[p.material_index] < 0 else 1 if p.center.z > head else axis[p.material_index] + 1 for p in me.polygons])


def split(o, name):
    """For the export: the zone without those faces, and those faces with their places."""
    out = []
    for own, called in ((False, o.name), (True, name)):
        q = o.copy()
        q.data = o.data.copy()
        bm = bmesh.new()
        bm.from_mesh(q.data)
        way = bm.faces.layers.int['grained']
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if bool(f[way]) != own], context='FACES')
        if own:
            if 'Far' in bm.loops.layers.uv:
                bm.loops.layers.uv.remove(bm.loops.layers.uv['Far'])
            uv, way = bm.loops.layers.uv.new('Grain'), bm.faces.layers.int['grained']
            for f in bm.faces:
                for c in f.loops:
                    p = c.vert.co
                    # The exporter turns a map upside down (1 - v).
                    c[uv].uv = (p.z, 1 - p.x - p.y) if f[way] == 3 else (p.x, 1 - p.z)
        bm.to_mesh(q.data)
        bm.free()
        bpy.context.scene.collection.objects.link(q)
        out.append((q, called))
    o.name = o.name + '_whole'
    for q, called in out:
        q.name = q.data.name = called
    print(f'  {name}: {len(out[1][0].data.polygons)} faces of wood with a grain of their own', flush=True)
    return [q for q, _ in out]
