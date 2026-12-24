"""Does anything new go into anything else? Each piece listed in PIECES (its objects by name prefix) is shrunk 2 mm
along its normals, so resting on or against something does not count, and tested triangle against triangle with every
other mesh in the house except what it hangs from. Prints each piece's nearest neighbour and any it runs into."""
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

EPS = 0.002
# piece: (name prefixes, what it may touch because it hangs on it or stands in it)
PIECES = {
    'hoodie': (('coat_hoodie',), ('hook0', 'hook_rail')),
    'bomber jacket': (('coat_bomber',), ('hook2', 'hook_rail')),
    'scarf': (('coat_scarf',), ('hook3', 'hook_rail')),
    'umbrella hook': (('umbrella_hook',), ()),
    'shoe bench and sneakers': (('shoebench_', 'sneaker'), ()),
    'holiday desk': (('hdesk_',), ()),
    'mailbox': (('mailbox', 'screen_mailbox'), ()),
    'about board and neon': (('about_case', 'screen_about', 'neon'), ()),
    'resume clipboard': (('clipboard', 'screen_resume'), ()),
    'guestbook lectern': (('guest_', 'screen_guestbook'), ()),
    'succulent': (('entry_succ_',), ()),
    "BH-22's dock": (('bh_dock',), ()),
    'tank scape': (('aqua_gravel', 'aqua_pebble', 'aqua_rock', 'aqua_wood', 'aqua_airstone', 'aqua_airline'), ()),
    'tank light': (('aqua_light',), ('aqua_lid',)),
    'radiator': (('rad_',), ()),
    "Jessi's bed": (('bed_',), ()),
    'bird of paradise': (('plant_',), ()),
    'pit steps': (('pit_step', 'pit_edge'), ('floor_',)),
    'downlights': (('downlight_',), ('ceiling_slab', 'mezz_slab')),
    'skylight well': (('sky_', 'ceiling_light_sky', 'window_glass_roof'), ('ceiling_slab',)),
}


def _tris(objs, shrink=0.0):
    verts, tris = [], []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        m = o.matrix_world
        base = len(verts)
        nm = m.to_3x3().inverted().transposed()
        for v in me.vertices:
            p = m @ v.co
            if shrink:
                p = p - (nm @ v.normal).normalized() * shrink
            verts.append(p)
        tris += [tuple(base + i for i in t.vertices) for t in me.loop_triangles]
        o.evaluated_get(dg).to_mesh_clear()
    return verts, tris


def check():
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    ok = True
    for piece, (prefixes, supports) in PIECES.items():
        mine = [o for o in meshes if o.name.startswith(prefixes)]
        others = [o for o in meshes if o not in mine and not o.name.startswith(supports or ('\0',))]
        if not mine:
            print(f'{piece}: NOT FOUND'); ok = False; continue
        v, t = _tris(mine, EPS)
        tree = BVHTree.FromPolygons(v, t)
        hits, near, near_name = set(), float('inf'), ''
        lo = Vector((min(p.x for p in v), min(p.y for p in v), min(p.z for p in v))) - Vector((0.3, 0.3, 0.3))
        hi = Vector((max(p.x for p in v), max(p.y for p in v), max(p.z for p in v))) + Vector((0.3, 0.3, 0.3))
        for o in others:
            bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
            if any(max(c[i] for c in bb) < lo[i] or min(c[i] for c in bb) > hi[i] for i in range(3)):
                continue
            ov, ot = _tris([o])
            if not ot:
                continue
            other = BVHTree.FromPolygons(ov, ot)
            if tree.overlap(other):
                hits.add(o.name)
            for p in v[::7]:
                r = other.find_nearest(p)
                if r[0] is not None and r[3] < near:
                    near, near_name = r[3], o.name
        gap = near - EPS if hits == set() else 0.0
        status = 'clear' if not hits else 'RUNS INTO ' + ', '.join(sorted(hits))
        print(f'{piece}: {status}; nearest neighbour {near_name} at {gap * 1000:.1f} mm')
        ok = ok and not hits
    return ok
