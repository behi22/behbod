"""The walnut cabinet under the fish tank: four doors a side that close over its corners, on a base of smoked walnut set
back, a thick top, and the low steel rim the glass stands on. Its light map holds only the light; the page lays the grain on from
tank_wood.webp (web/src/grand.js), up the doors and along the top and the base."""
from lib.core import node_mat, principled, zone
from lib.furnish import rbox

HX, HY = 1.0, 0.19         # half the tank's length and half its lid's depth: nothing goes past them
SOUTH, NORTH = -1, 1       # the hall, the lounge
WALNUT = (0.135, 0.070, 0.037)
SMOKED = (0.077, 0.039, 0.021)
# How the page shines each of them (web/src/pure/grand.js: SHINE, by number), how fine its light is, and which way along `drawn` runs
# across the grain (on the top's and the base's ends: along it).
FINISH = {'ts_upright': (11, 0.7, 0), 'ts_lying': (12, 0.7, 0), 'ts_end': (8, 0.7, 0), 'ts_smoked': (12, 0.7, 0), 'ts_smoked_end': (8, 0.7, 0), 'ts_dark': (0, 0.4), 'ts_steel': (6, 1)}


def grain(nt, b):
    # Quiet walnut, its grain along y: slow bands a hand long, darker lines between them, and the pores, fine as hairs.
    n, k = nt.nodes, nt.links
    tc = n.new('ShaderNodeTexCoord')

    def noise(across, along, detail, bend=0.0):
        mp, t = n.new('ShaderNodeMapping'), n.new('ShaderNodeTexNoise')
        mp.inputs['Scale'].default_value = (across, along, across)
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value, t.inputs['Distortion'].default_value = 1, detail, bend
        k.new(tc.outputs['Object'], mp.inputs['Vector'])
        k.new(mp.outputs['Vector'], t.inputs['Vector'])
        return t.outputs['Fac']

    def ramp(fac, *stops):
        r = n.new('ShaderNodeValToRGB')
        for e, (at, c) in zip(r.color_ramp.elements, stops):
            e.position, e.color = at, (*c, 1)
        k.new(fac, r.inputs['Fac'])
        return r.outputs['Color']

    col = ramp(noise(16.5, 1.35, 5, 0.9), (0.34, (0.088, 0.044, 0.024)), (0.68, (0.190, 0.100, 0.052)))
    for fac, much in ((ramp(noise(99, 8, 2), (0.30, (0.74,) * 3), (0.62, (1.06,) * 3)), 1.0), (ramp(noise(420, 9, 1), (0.36, (0.62,) * 3), (0.47, (1.0,) * 3)), 0.8)):
        m = n.new('ShaderNodeMix')
        m.data_type, m.blend_type, m.inputs['Factor'].default_value = 'RGBA', 'MULTIPLY', much
        k.new(col, m.inputs['A'])
        k.new(fac, m.inputs['B'])
        col = m.outputs['Result']
    k.new(col, b.inputs['Base Color'])


def veneer(root):
    from lib import veneer as picture
    picture.take(root, 'tank_wood', node_mat('ts_veneer', grain), WALNUT, (2.0, 1.6), (1024, 2048), 0.35)


def build(M, X, Y):
    with zone('tankstand', px=1024, samples=8, gap=3, finish={'kinds': FINISH, 'moves': {}}):
        upright, lying, end = (principled(k, WALNUT, 0.42) for k in ('ts_upright', 'ts_lying', 'ts_end'))
        smoked, smoked_end = (principled(k, SMOKED, 0.45) for k in ('ts_smoked', 'ts_smoked_end'))
        dark, steel = principled('ts_dark', (0.012, 0.012, 0.013), 0.75), principled('ts_steel', (0.022, 0.022, 0.024), 0.42)

        def board(name, x, y, z, mat, bevel=0.0015, cut=0.0):
            """A board between two corners, given from the tank's middle and the floor. `cut`: how far across the veneer it is
            cut from; each lies whole on the picture, which is 1.6 m wide."""
            (x0, x1), (y0, y1), (z0, z1) = x, y, z
            o = rbox(f'aqua_stand_{name}', (x1 - x0, y1 - y0, z1 - z0), (X + (x0 + x1) / 2, Y + (y0 + y1) / 2, (z0 + z1) / 2), mat, bevel=bevel)
            if mat in (upright, lying, smoked, smoked_end):
                across = (lambda p: p.x - X - x0 + p.y - Y - y0) if mat == upright else (lambda p: p.y - Y - y0) if mat == smoked_end else (lambda p: p.y - Y - y0 + p.z - z0)
                o.data.attributes.new('drawn', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', [v for q in o.data.vertices for v in (cut + across(q.co), 0, 0)])
            if mat in (lying, smoked):
                o.data.materials.append(end if mat == lying else smoked_end)
                for f in o.data.polygons:
                    f.material_index = int(abs(f.normal.x) > 0.9)
            return o

        B, T = 0.165, 0.021
        # Six centimetres in all round: the cabinet floats over its own shadow.
        PX, PY = 0.925, 0.105
        for s in (-1, 1):
            board(f'base{s}', (-PX, PX), (-PY, -PY + 0.022) if s < 0 else (PY - 0.022, PY), (0.0006, 0.0918), smoked, cut=0.3 + 0.2 * s)
            board(f'base_end{s}', (-PX + 0.0002, -PX + 0.022) if s < 0 else (PX - 0.022, PX - 0.0002), (-PY + 0.0222, PY - 0.0222), (0.0006, 0.0918), smoked_end, cut=0.8 + 0.4 * s)
        board('floor', (-0.985, 0.985), (-B, B), (0.0920, 0.1140), lying, cut=0.9)
        for s in (-1, 1):
            board(f'end{s}', (-0.985, -0.963) if s < 0 else (0.963, 0.985), (-B + T, B - T), (0.1142, 0.8030), upright, cut=0.7 + 0.25 * s)
        board('inside', (-0.9628, 0.9628), (-B + T + 0.0008, B - T - 0.0008), (0.1142, 0.8030), dark, 0)
        n, gap = 4, 0.003
        w = (2 * 0.985 - gap * (n - 1)) / n
        for side in (SOUTH, NORTH):
            for i in range(n):
                x0 = -0.985 + i * (w + gap)
                board(f'door{side}_{i}', (x0, x0 + w), (-B, -B + T) if side < 0 else (B - T, B), (0.1170, 0.8000), upright, 0.002, cut=(0.02, 0.55, 1.05, 0.30, 0.80, 0.25, 0.62, 1.00)[i + 4 * (side > 0)])
                if side == SOUTH:
                    # A slim bar by the edge where each pair of doors meets, on two short posts.
                    px = x0 + w - 0.034 if i % 2 == 0 else x0 + 0.034
                    board(f'pull{i}', (px - 0.0045, px + 0.0045), (-0.1880, -0.1800), (0.4900, 0.7300), steel, 0.0012)
                    for k, z in enumerate((0.515, 0.705)):
                        board(f'post{i}_{k}', (px - 0.0032, px + 0.0032), (-0.1804, -0.1646), (z - 0.004, z + 0.004), steel, 0)
        board('shadow', (-0.968, 0.968), (-0.150, 0.150), (0.8032, 0.8128), dark, 0)
        board('top', (-HX, HX), (-HY, HY), (0.8130, 0.8500), lying, 0.004)
        board('rim', (-0.978, 0.978), (-0.177, 0.177), (0.8502, 0.8794), steel, 0.002)
