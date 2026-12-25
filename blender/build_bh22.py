# BH-22 for the house (his pick: B, today's Hopper built like a product, its shell taken from the picture's grey toward
# the black of the loading screen's robot and the tab's icon): hard-surface pieces (pets/hs.py), each of one material,
# joined into the parts that move (the body, the dome that turns, each eye, the antenna's tip, each thigh, shin and
# wheel, the glass of tea it brings), each part's origin at its pivot, and written as web/assets/bh22.glb. The page gives each material its look
# (web/src/matcap.js); the colours here only shade one piece against another and darken what the light cannot reach.
# Facing -Y, wheels on z = 0; the page's axes come from the export.
#   blender -b --factory-startup --python blender/build_bh22.py -- <scratch dir>
# Built with Blender 5.2; an older one stops at the export, whose small-file option it does not have.
import sys, os, math
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))).replace(os.sep, '/')
sys.path.insert(0, ROOT + '/blender/pets')
import bpy
import numpy as np
from mathutils import Vector, Matrix
import hs, kit

OUT = sys.argv[sys.argv.index('--') + 1].replace(os.sep, '/')
kit.below_normal()

# Each piece's look: its material on the page, and how light a shade of it (or its tint; two: from its foot to its top).
LOOK = {
    'shell': ('plastic', '#e6e6e6'), 'shell2': ('plastic', '#ffffff'), 'waist': ('plastic', '#d2d2d2'), 'leg': ('plastic', '#f2f2f2'),
    'rim': ('plastic', '#ffffff'), 'dark': ('plastic', '#5a5a5a'), 'joint': ('metal', '#ffffff'), 'chrome': ('chrome', '#ffffff'),
    'brass': ('chrome', '#c99a55'), 'rubber': ('rubber', '#ffffff'), 'glass': ('glass', '#ffffff'),
    'china': ('china', '#f4ecdc'), 'red': ('china', '#a81f2c'), 'gilt': ('chrome', '#e8b95c'), 'tea': ('tea', '#4a0e04', '#c4601a'), 'clear': ('clear', '#ffffff'),
    'eye': ('eye', '#ffffff'), 'line': ('line', '#ffffff'), 'tip': ('tip', '#ffffff'), 'status': ('status', '#ffffff'),
}
# How far round a point looks for what hides it from the light, in metres.
REACH = 0.012
# Its small detail, by piece: how big it is (one of SIZES, metres) and the face it lies on, as that was before anything was cut
# into it (over). From afar, where that gets finer than the picture can show, the page lets it go into that face
# (web/src/bh22fine.js).
FINE, SIZES = {}, (0.003, 0.0036, 0.005, 0.008)


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mats():
    # Stand-in materials, one per look, read back after the pieces are built.
    M = {}
    for k in LOOK:
        M[k] = bpy.data.materials.new('look_' + k)
    return M


def over(ob):
    # A piece's faces as they are now, in the world: a tree to find the nearest in, and the way each corner of them looks.
    from mathutils.bvhtree import BVHTree
    hs.apply(ob)
    bpy.context.view_layer.update()
    me, w = ob.data, ob.matrix_world
    me.calc_loop_triangles()
    turn = w.to_3x3().inverted_safe().transposed()
    at, tris = [w @ v.co for v in me.vertices], [tuple(t.vertices) for t in me.loop_triangles]
    look = [[(turn @ me.corner_normals[i].vector).normalized() for i in t.loops] for t in me.loop_triangles]
    return {'at': at, 'tris': tris, 'look': look, 'tree': BVHTree.FromPolygons(at, tris), 'of': ob.active_material.name[5:]}


def on_face(face, p):
    # The nearest place on that face, which way it looks there, and how far off it is.
    from mathutils.interpolate import poly_3d_calc
    at, _, i, far = face['tree'].find_nearest(p)
    k = poly_3d_calc([face['at'][v] for v in face['tris'][i]], at)
    return at, sum((n * w for n, w in zip(face['look'][i], k)), Vector()).normalized(), far


def fine(size, face, *obs):
    for ob in obs:
        FINE[ob.name] = (size, face)


def wheel(M, name, x, z):
    s, r, w = 1 if x > 0 else -1, 0.045, 0.026
    tyre = hs.cyl(name + '_tyre', r, w, (x, -0.004, z), M['rubber'], axis='X', verts=40, bevel=0.006, segs=2)
    fine(0.0036, over(tyre), tyre)
    # Tread: shallow grooves across the tyre, 20 round.
    cutters = []
    for i in range(20):
        a = 2 * math.pi * i / 20
        cutters.append(hs.rbox('_tread', (w * 1.4, 0.0032, 0.006), (x, -0.004 + math.sin(a) * r, z + math.cos(a) * r), 0.0, rot=(-a, 0, 0)))
    hs.cut(tyre, cutters)
    # A rim with five holes, a hub, its bolt circle and a cap.
    rim = hs.cyl(name + '_rim', r * 0.66, w * 0.84, (x, -0.004, z), M['rim'], axis='X', verts=40, bevel=0.0015)
    fine(0.008, over(rim), rim)
    holes = []
    for i in range(5):
        a = 2 * math.pi * i / 5 + 0.3
        holes.append(hs.cyl('_h', 0.0065, w, (x + s * w * 0.3, -0.004 + math.sin(a) * r * 0.42, z + math.cos(a) * r * 0.42), axis='X', verts=16))
    hs.cut(rim, holes)
    hub = hs.cyl(name + '_hub', 0.012, 0.006, (x + s * w * 0.43, -0.004, z), M['joint'], axis='X', verts=24, bevel=0.0012)
    fine(0.003, over(hub), hub)
    for i in range(5):
        a = 2 * math.pi * i / 5
        bolt = hs.cyl(name + '_bolt', 0.0016, 0.0016, (x + s * (w * 0.43 + 0.0032), -0.004 + math.sin(a) * 0.0075, z + math.cos(a) * 0.0075), M['chrome'], axis='X', verts=6)
        fine(0.003, FINE[hub.name][1], bolt)
    cap = hs.cyl(name + '_cap', 0.004, 0.002, (x + s * (w * 0.43 + 0.0035), -0.004, z), M['chrome'], axis='X', verts=16, bevel=0.0006)
    fine(0.005, FINE[hub.name][1], cap)


def strut(name, a, b, wid, dep, mat):
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = hs.rbox(name, (wid, dep, d.length), (a + b) / 2, 0.0045, mat, segs=2)
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return ob


def leg(M, s, hip, knee, axle):
    # Hip actuator on the waist, a shaped thigh strut to the knee, the knee, a shin with a damper behind it, down to
    # the fork on the inside face of the wheel.
    hs.cyl('hip', 0.017, 0.022, hip, M['joint'], axis='X', verts=32, bevel=0.002)
    cap = hs.cyl('hipcap', 0.011, 0.024, hip, M['shell2'], axis='X', verts=24, bevel=0.0015)
    fine(0.005, over(cap), cap, hs.cyl('hipbolt', 0.0035, 0.026, hip, M['chrome'], axis='X', verts=6))
    strut('thigh', hip, knee, 0.018, 0.028, M['leg'])
    hs.cyl('knee', 0.0145, 0.024, knee, M['joint'], axis='X', verts=32, bevel=0.002)
    cap = hs.cyl('kneecap', 0.009, 0.026, knee, M['shell2'], axis='X', verts=24, bevel=0.001)
    fine(0.0036, over(cap), cap, hs.cyl('kneebolt', 0.003, 0.028, knee, M['chrome'], axis='X', verts=6))
    strut('shin', knee, axle, 0.015, 0.022, M['leg'])
    top = Vector(knee) + Vector((0, 0.016, -0.006))
    bot = Vector(axle) + Vector((0, 0.014, 0.012))
    d = bot - top
    body = hs.cyl('damper', 0.0045, d.length * 0.55, top + d * 0.28, M['joint'], verts=16, bevel=0.0008)
    body.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    rod = hs.cyl('rod', 0.0022, d.length * 0.5, top + d * 0.72, M['chrome'], verts=12)
    rod.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    hs.cyl('axle', 0.0055, 0.022, (s * 0.074, axle[1], axle[2]), M['chrome'], axis='X', verts=16)
    hs.cyl('fork', 0.0105, 0.008, axle, M['joint'], axis='X', verts=24, bevel=0.0012)


# The pivots: where each moving part turns (Blender axes). The dome's matches the page's 0.17 m.
PIVOT = {'body': (0, 0, 0), 'dome': (0, 0, 0.17), 'cup': (-0.03, 0, 0.3172), 'eye_L': (0.03, -0.0725, 0.245), 'eye_R': (-0.03, -0.0725, 0.245), 'tip': (0.066, 0.01, 0.376)}
# The tools it carries inside: built out of the way at x = TOOLS so nothing shades them, hung in place by the page
# (web/src/bh22tools.js). The bay is the hole in its belly the floor head comes out of, between the hips; the port the one in its top cover.
TOOLS, NECK = 0.6, 0.034
BAY = {'x': 0.099, 'y0': -0.056, 'y1': 0.016}
PORT = (0.008, 0.03, 0.3165)
PIVOT.update({'flap_front': (0, BAY['y0'], 0.1706), 'flap_back': (0, BAY['y1'], 0.1706), 'lid': (PORT[0], PORT[1] + 0.0115, 0.3192),
              'vac_head': (TOOLS, 0, NECK), 'vac_roller': (TOOLS, -0.0215, 0.0108), 'vac_brush': (TOOLS + 0.2, 0, 0.004), 'vac_arm': (TOOLS + 0.1, 0, 0.0125), 'vac_tube': (TOOLS + 0.3, 0, 0.2),
              'hose': (TOOLS + 0.4, 0, 0.2), 'nozzle': (TOOLS + 0.5, 0, 0.2)})
for s, n in ((1, 'L'), (-1, 'R')):
    PIVOT['thigh_' + n] = (s * 0.062, 0.0, 0.158)
    PIVOT['shin_' + n] = (s * 0.064, 0.014, 0.1025)
    PIVOT['wheel_' + n] = (s * 0.083, -0.004, 0.045)


def build():
    M = mats()
    # The waist: a darker collar under the shell. The thin light round it is the page's (web/src/pure/bh22lines.js), like the
    # one round the face and the one on the floor tool's nose.
    waist = hs.rbox('waist', (0.188, 0.148, 0.016), (0, 0, 0.178), 0.03, M['waist'], segs=4)
    hs.apply(waist)
    mid = (BAY['y0'] + BAY['y1']) / 2
    # Cut from below only: its top stays whole, for when the shell tips and shows it.
    hs.cut(waist, hs.rbox('_bay', (BAY['x'], BAY['y1'] - BAY['y0'], 0.036), (0, mid, 0.166), 0.0))
    for n, y0, y1 in (('flap_front', BAY['y0'], mid), ('flap_back', mid, BAY['y1'])):
        hs.rbox(n, (BAY['x'] - 0.0012, y1 - y0 - 0.0008, 0.0024), (0, (y0 + y1) / 2, 0.1718), 0.0008, M['shell2'], segs=2)
    # The shell: the same 20 x 16 x 13 cm rounded block, split into a top cover and a body by a fine seam.
    shell = hs.rbox('shell', (0.2, 0.16, 0.13), (0, 0, 0.2515), 0.034, M['shell'], segs=5)
    face = over(shell)
    fine(0.003, face, shell)
    hs.cut(shell, hs.rbox('_seam', (0.3, 0.3, 0.0012), (0, 0.0, 0.274), 0.0))
    # Room inside for the floor tool, and the port in the top cover, its ring and its lid.
    hs.cut(shell, hs.rbox('_bay2', (BAY['x'] + 0.01, 0.084, 0.09), (0, mid + 0.002, 0.217), 0.0))
    hs.cut(shell, hs.cyl('_port', 0.0098, 0.05, (PORT[0], PORT[1], 0.31), verts=32))
    hs.torus('portring', 0.0112, 0.0012, PORT, M['joint'], axis='Z', n=24, m=6)
    hs.cyl('lid', 0.0105, 0.0022, (PORT[0], PORT[1], 0.3192), M['shell2'], verts=24, bevel=0.0006, segs=1)
    hs.cyl('lid_dot', 0.0024, 0.0006, (PORT[0], PORT[1], 0.3205), M['line'], verts=16)
    # The face: a recess for the glass, the glass, the eyes' backplate.
    hs.cut(shell, hs.prism('_rec', hs.rrect(0.158, 0.098, 0.02, 6), 0.02, loc=(0, -0.08, 0.242)))
    hs.prism('glass', hs.rrect(0.152, 0.092, 0.017, 6), 0.004, M['glass'], loc=(0, -0.0775, 0.242), bevel=0.0012, segs=2)
    hs.prism('backplate', hs.rrect(0.156, 0.096, 0.019, 6), 0.002, M['dark'], loc=(0, -0.071, 0.242))
    # Each eye: today's tall rounded block behind the glass. The page draws its 3 x 5 square lights on it.
    for sx in (-1, 1):
        hs.prism('eye', hs.rrect(0.0168, 0.0284, 0.0012, 3), 0.0008, M['eye'], loc=(sx * 0.03, -0.0725, 0.245))
    # Side vents, screws on the side panels, a rear hatch with its handle and the charging contacts; every cut edge of
    # the shell a fine chamfer that catches the light, so the seam, the vents and the hatch read on a black body.
    for sx in (-1, 1):
        hs.cut(shell, [hs.rbox('_v', (0.01, 0.034, 0.0028), (sx * 0.1, 0.012, 0.226 + k * 0.0075), 0.0012, segs=1) for k in range(4)])
        for dy in (-0.05, 0.05):
            for z in (0.2215, 0.262):
                fine(0.003, face, hs.cyl('screw', 0.0021, 0.001, (sx * 0.1003, dy, z), M['chrome'], axis='X', verts=8))
    hatch = hs.prism('_hatch', hs.rrect(0.11, 0.056, 0.008, 4), 0.0016, loc=(0, 0.0805, 0.232))
    hatch.rotation_euler = (0, 0, math.pi)
    hs.cut(shell, hatch)
    hs.chamfer(shell, 0.00055)
    hs.rbox('handle', (0.07, 0.008, 0.008), (0, 0.093, 0.29), 0.0035, M['joint'], segs=2)
    for sx in (-1, 1):
        hs.rbox('handlepost', (0.008, 0.014, 0.008), (sx * 0.031, 0.087, 0.29), 0.002, M['joint'], segs=1)
        fine(0.0036, face, hs.rbox('contact', (0.012, 0.003, 0.006), (sx * 0.012, 0.0805, 0.2), 0.001, M['brass'], segs=1))
    # The antenna: a two-step knurled turret, a rod with a collar, and the lit bulb in its cage.
    hs.cyl('turret', 0.017, 0.008, (0.05, 0.01, 0.3175), M['shell2'], verts=32, bevel=0.0015)
    turret = hs.cyl('turret2', 0.011, 0.008, (0.05, 0.01, 0.325), M['joint'], verts=24, bevel=0.001)
    fine(0.003, over(turret), turret)
    for k in range(16):
        a = 2 * math.pi * k / 16
        fine(0.003, FINE['turret2'][1], hs.rbox('knurl', (0.0012, 0.0012, 0.0064), (0.05 + math.cos(a) * 0.0112, 0.01 + math.sin(a) * 0.0112, 0.325), 0.0, M['joint']))
    rod_a, rod_b = Vector((0.052, 0.01, 0.328)), Vector((0.064, 0.01, 0.37))
    d = rod_b - rod_a
    rod = hs.cyl('arod', 0.0022, d.length, (rod_a + rod_b) / 2, M['chrome'], verts=12)
    rod.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    col = hs.cyl('collar', 0.0038, 0.004, rod_a + d * 0.35, M['joint'], verts=16, bevel=0.0008)
    col.rotation_euler = rod.rotation_euler
    tip = PIVOT['tip']
    hs.sphere('tip', 0.0078, tip, M['tip'], seg=20, ring=12)
    hs.torus('cage', 0.0079, 0.0007, tip, M['joint'], axis='Z', n=24, m=6)
    # A speaker grille on the top cover, and a status light behind the glass, in the corner of the face.
    for k in range(-3, 4):
        for j in range(-1, 2):
            fine(0.003, face, hs.cyl('grille', 0.0016, 0.0006, (-0.035 + k * 0.006, 0.02 + j * 0.006, 0.3168), M['dark'], verts=8))
    hs.cyl('status', 0.0022, 0.0008, (0.067, -0.0775, 0.2055), M['status'], axis='Y', verts=12)
    tools(M)
    tea(M)
    for s, n in ((1, 'L'), (-1, 'R')):
        leg(M, s, PIVOT['thigh_' + n], PIVOT['shin_' + n], (s * 0.064, -0.004, 0.045))
        wheel(M, 'wheel', s * 0.083, 0.045)


def tools(M):
    # The floor tool: a low head on two small wheels, a roller showing at its front with two spirals of bristles, a
    # neck that tips; one of the two arms that slide out of its sides; one side brush; one section of the
    # tube it hangs from (the page nests five).
    X = TOOLS
    house = hs.rbox('vac_house', (0.094, 0.05, 0.0185), (X, 0, 0.0165), 0.0062, M['shell2'], segs=4)
    hs.apply(house)
    hs.cut(house, hs.rbox('_mouth', (0.08, 0.022, 0.0225), (X, -0.0235, 0.0085), 0.0))
    hs.chamfer(house, 0.0005)
    hs.rbox('vac_base', (0.086, 0.026, 0.004), (X, 0.01, 0.0062), 0.0012, M['dark'], segs=1)
    hs.rbox('vac_top', (0.038, 0.03, 0.003), (X, 0.004, 0.0266), 0.0012, M['waist'], segs=2)
    for s in (-1, 1):
        for k in range(4):
            hs.rbox('vac_rib', (0.0016, 0.022, 0.0012), (X + s * (0.0245 + k * 0.0048), 0.003, 0.0261), 0.0004, M['dark'], segs=1)
        hs.rbox('vac_port', (0.0012, 0.0096, 0.0064), (X + s * 0.0468, -0.004, 0.0125), 0.0005, M['joint'], segs=1)
        hs.rbox('vac_cheek', (0.004, 0.018, 0.016), (X + s * 0.0145, 0, NECK - 0.003), 0.0018, M['joint'], segs=2)
        hs.cyl('vac_bolt', 0.0032, 0.0016, (X + s * 0.0172, 0, NECK), M['chrome'], axis='X', verts=6)
        hs.cyl('vac_wheel', 0.0062, 0.007, (X + s * 0.034, 0.0225, 0.0062), M['rubber'], axis='X', verts=20, bevel=0.001)
    hs.cyl('vac_neck', 0.0078, 0.024, (X, 0, NECK), M['joint'], axis='X', verts=28, bevel=0.0012)
    hs.cyl('vac_socket', 0.0082, 0.016, (X, 0, NECK + 0.009), M['rim'], verts=28, bevel=0.0012)
    hs.cyl('roller', 0.0074, 0.076, (X, -0.0215, 0.0108), M['rubber'], axis='X', verts=24, bevel=0.0008)
    for h in (0, math.pi):
        for k in range(16):
            a = h + k * 0.42
            hs.rbox('roller_tuft', (0.0058, 0.0021, 0.0042), (X - 0.0353 + k * 0.0047, -0.0215 + math.sin(a) * 0.0084, 0.0108 + math.cos(a) * 0.0084), 0.0, M['brass'], rot=(-a, 0, 0))
    ax = X + 0.1
    hs.rbox('arm_bar', (0.034, 0.0066, 0.0036), (ax - 0.017, 0, 0.0125), 0.0008, M['chrome'], segs=1)
    hs.cyl('arm_motor', 0.0078, 0.0105, (ax, 0, 0.0118), M['shell2'], verts=28, bevel=0.0012)
    hs.cyl('arm_cap', 0.0036, 0.001, (ax, 0, 0.0174), M['joint'], verts=16, bevel=0.0003)
    bx = X + 0.2
    hs.cyl('brush_hub', 0.0058, 0.0032, (bx, 0, 0.0046), M['joint'], verts=20, bevel=0.0008)
    for k in range(3):
        for j in range(-2, 3):
            a = 2 * math.pi * k / 3 + j * 0.13
            hs.rbox('brush_tuft', (0.0185, 0.0009, 0.0011), (bx + math.cos(a) * 0.0135, math.sin(a) * 0.0135, 0.0026), 0.0, M['rubber'], rot=(0, 0.09, a))
    # The tube's section, its top end at the pivot, a collar at its foot.
    tx = X + 0.3
    hs.cyl('tube', 0.0092, 0.0565, (tx, 0, 0.17175), M['chrome'], verts=28, bevel=0.0006)
    hs.cyl('tube_collar', 0.0104, 0.0055, (tx, 0, 0.1448), M['joint'], verts=28, bevel=0.001)
    # The watering neck: one bead of a jointed hose, a ball in a socket, and the brass spout at its end.
    ox = X + 0.4
    hs.cyl('hose_cup', 0.0046, 0.0085, (ox, 0, 0.2), M['leg'], verts=14, r2=0.0062, bevel=0.0006)
    hs.sphere('hose_ball', 0.0047, (ox, 0, 0.2062), M['joint'], seg=14, ring=8)
    hs.cyl('nozzle_ring', 0.0068, 0.006, (X + 0.5, 0, 0.2), M['joint'], verts=20, bevel=0.0008)
    hs.cyl('nozzle_tip', 0.0058, 0.026, (X + 0.5, 0, 0.215), M['brass'], verts=20, r2=0.0032, bevel=0.0005)


def tea(M):
    # A small waisted glass of tea with a gilt lip, on its saucer: white china, a red band, a gilt rim. It stands on the
    # top cover, a hair over the speaker's grille.
    at = PIVOT['cup']
    hs.lathe('cup_foot', [(0, 0.0008), (0.0195, 0.0008), (0.0215, 0), (0.0225, 0.0010), (0.029, 0.0034), (0.0395, 0.0086)], M['china'], at)
    hs.lathe('cup_rim', [(0.0395, 0.0086), (0.0405, 0.0089), (0.0407, 0.0097), (0.0400, 0.0101), (0.0385, 0.0092)], M['gilt'], at)
    hs.lathe('cup_band', [(0.0385, 0.0092), (0.0345, 0.0073)], M['red'], at)
    hs.lathe('cup_well', [(0.0345, 0.0073), (0.028, 0.0052), (0.0190, 0.0030), (0, 0.0030)], M['china'], at)
    wall = [(0.0148, 0.0030), (0.0180, 0.0080), (0.0200, 0.0150), (0.0206, 0.0210), (0.0197, 0.0275), (0.0181, 0.0340), (0.0172, 0.0400), (0.0176, 0.0460), (0.0190, 0.0530), (0.0207, 0.0610), (0.0228, 0.0705)]
    hs.lathe('cup_glass', wall, M['clear'], at)
    hs.lathe('cup_lip', [(0.02215, 0.0668), (0.0222, 0.0668), (0.0232, 0.0704), (0.0230, 0.0712), (0.0222, 0.0711), (0.0217, 0.0700), (0.0209, 0.0668)], M['gilt'], at)
    full = [(r - 0.0010, z) for r, z in wall if 0.005 < z < 0.062]
    hs.lathe('cup_tea', [(0, 0.0048), (0.0140, 0.0048)] + full + [(0.0203, 0.0632), (0.0190, 0.0627), (0, 0.0627)], M['tea'], at)


def part_of(ob):
    # Which moving part a piece belongs to, by its name and side.
    n, c = ob.name.split('.')[0], ob.matrix_world.translation
    if n in ('flap_front', 'flap_back'):
        return n
    for piece, part in (('lid', 'lid'), ('vac_', 'vac_head'), ('roller', 'vac_roller'), ('brush_', 'vac_brush'), ('arm_', 'vac_arm'), ('tube', 'vac_tube'), ('hose_', 'hose'), ('nozzle_', 'nozzle')):
        if n.startswith(piece):
            return part
    side = 'L' if c.x > 0 else 'R'
    if n == 'eye':
        return 'eye_' + side
    if n.startswith('cup_'):
        return 'cup'
    if n in ('tip', 'cage'):
        return 'tip'
    if n.startswith('wheel_'):
        return 'wheel_' + side
    if n in ('thigh', 'knee', 'kneecap', 'kneebolt'):
        return 'thigh_' + side
    if n in ('shin', 'damper', 'rod', 'axle', 'fork'):
        return 'shin_' + side
    if n in ('hip', 'hipcap', 'hipbolt', 'waist'):
        return 'body'
    return 'dome'


RAYS = [Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z)) for z, a in ((math.sqrt((k + 0.5) / 48), k * 2.399963) for k in range(48))]


def hidden(tree, at, n):
    # How much of the half sphere over `at`, which looks along `n`, near things hide.
    turn, hit = Vector((0, 0, 1)).rotation_difference(n), 0.0
    for r in RAYS:
        d = tree.ray_cast(at, turn @ r, REACH)[3]
        hit += 1 - 0.4 * d / REACH if d is not None else 0
    return hit / len(RAYS)


def packed(look, light, size, metal):
    # One mark in the 16 bits of a colour's alpha, which the page takes apart again: 10 for the way (`look` None: the corner's
    # own), a square of 31 by 31 folded round the ball; 4 for the light, 0 to 1 in 14 steps and 15 for chrome on metal, three
    # times the shell's; 2 for the size. All ones, plain alpha 1: no mark.
    way = 961
    if look is not None:
        x, y, z = (c / (abs(look.x) + abs(look.y) + abs(look.z)) for c in (look.x, look.z, -look.y))
        if z < 0:
            x, y = math.copysign(1 - abs(y), x), math.copysign(1 - abs(x), y)
        way = round((x + 1) * 15) * 31 + round((y + 1) * 15)
    return SIZES.index(size) << 14 | (15 if metal else round(light * 14)) << 10 | way


def mark(obs, open_):
    # What each corner of the small detail goes into from afar: the way the face under it looks, as light as that face is there
    # without any detail. The corners that are the same without it get no mark.
    from mathutils.bvhtree import BVHTree
    V, F, faces = [], [], []
    for _, face in FINE.values():
        if not any(face is f for f in faces):
            faces.append(face)
            F += [[len(V) + i for i in t] for t in face['tris']]
            V += face['at']
    for ob in obs:
        if ob.name not in FINE and ob.active_material.name not in ('look_glass', 'look_line', 'look_eye', 'look_clear'):
            F += [[len(V) + i for i in p.vertices] for p in ob.data.polygons]
            V += [ob.matrix_world @ v.co for v in ob.data.vertices]
    tree, seen, out = BVHTree.FromPolygons(V, F), {}, {}
    for ob in obs:
        if ob.name not in FINE:
            continue
        me, (size, face) = ob.data, FINE[ob.name]
        own, under, marks = LOOK[ob.active_material.name[5:]], LOOK[face['of']], np.full(len(me.loops), 65535.0)
        turn = ob.matrix_world.to_3x3().inverted_safe().transposed()
        for po in me.polygons:
            mid = ob.matrix_world @ po.center
            for li in po.loop_indices:
                n = (turn @ me.corner_normals[li].vector).normalized()
                at, look, far = on_face(face, ob.matrix_world @ me.vertices[me.loops[li].vertex_index].co)
                same = own == under and far < 2e-5 and n.angle(look, 9) < 0.35
                # Its light is taken where shade() took it.
                at = at + ((mid - at) * 0.04 if same else Vector()) + look * 0.0002
                key = (id(face), *(round(c, 5) for c in at), *(round(c, 2) for c in look))
                if key not in seen:
                    seen[key] = 1 - hidden(tree, at, look)
                if not same or abs(seen[key] - open_[ob.name][li]) > 0.02:
                    marks[li] = packed(None if same else look, srgb(under[1])[0] * lit(seen[key]), size, own[0] == 'chrome' and under[0] == 'metal')
        out[ob.name] = marks / 65535
    return out


def shade(obs):
    # How open each corner of each piece is to the light, 0 to 1, from rays over the half sphere its face looks at.
    # Only near things count, so the open faces stay even and the cuts, seams and joints go dark.
    from mathutils.bvhtree import BVHTree
    V, F = [], []
    for ob in obs:
        if ob.active_material.name in ('look_glass', 'look_line', 'look_eye', 'look_clear'):
            continue
        n = len(V)
        V += [ob.matrix_world @ v.co for v in ob.data.vertices]
        F += [[n + i for i in p.vertices] for p in ob.data.polygons]
    tree = BVHTree.FromPolygons(V, F)
    out = {}
    for ob in obs:
        me, seen, open_ = ob.data, {}, np.ones(len(ob.data.loops))
        for p in me.polygons:
            n = (ob.matrix_world.to_3x3() @ p.normal).normalized()
            c = ob.matrix_world @ p.center
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if key not in seen:
                    at = ob.matrix_world @ me.vertices[vi].co
                    at = at + (c - at) * 0.04 + n * 0.0002
                    seen[key] = 1 - hidden(tree, at, n)
                open_[li] = seen[key]
        out[ob.name] = open_
    return out


def lit(open_):
    return np.round(np.clip(open_, 0, 1) ** 2.4 * 32) / 32


def colour(ob, open_, marks):
    # Each corner's shade: its piece's own, darker where the light cannot reach. Its alpha: its mark, if it has one.
    kind, *tints = LOOK[ob.active_material.name[5:]]
    me = ob.data
    layer = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    k = np.ones(len(me.loops)) if kind in ('glass', 'clear', 'tea', 'eye', 'line', 'tip', 'status') else lit(open_)
    z = kit.verts(ob)[[lo.vertex_index for lo in me.loops], 2]
    up = (z - z.min()) / max(np.ptp(z), 1e-9)
    rgb = (srgb(tints[0]) + (srgb(tints[-1]) - srgb(tints[0])) * up[:, None]) * k[:, None]
    layer.data.foreach_set('color', np.c_[rgb, np.ones(len(rgb)) if marks is None else marks].astype(np.float32).ravel())
    me.color_attributes.active_color = layer
    me.color_attributes.render_color_index = me.color_attributes.active_color_index
    return kind


def join_parts():
    # One object per moving part, its pieces joined, one material per kind, its origin on its pivot.
    kinds = {}
    groups = {}
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    for ob in obs:
        hs.apply(ob)
    bpy.context.view_layer.update()
    # The tea is not always there, so it takes no light from its head.
    cup = [o for o in obs if part_of(o) == 'cup']
    open_ = shade([o for o in obs if o not in cup]) | shade(cup)
    marks = mark([o for o in obs if o not in cup], open_)
    for ob in obs:
        kind = colour(ob, open_[ob.name], marks.get(ob.name))
        if kind not in kinds:
            kinds[kind] = bpy.data.materials.new('bh_' + kind)
        ob.data.materials.clear()
        ob.data.materials.append(kinds[kind])
        groups.setdefault(part_of(ob), []).append(ob)
    parts = {}
    for name, obs in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
        bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = ob.data.name = name
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        piv = Vector(PIVOT[name])
        ob.data.transform(Matrix.Translation(-piv))
        ob.location = piv
        parts[name] = ob
    return parts


def export(parts):
    root = bpy.data.objects.new('bh22', None)
    bpy.context.scene.collection.objects.link(root)
    # Side by side under one root, each at its pivot: the page puts each into its own group (bh22body.js). The last
    # part's new place reaches its world matrix only on an update.
    bpy.context.view_layer.update()
    for ob in parts.values():
        world = ob.matrix_world.copy()
        ob.parent = root
        ob.matrix_world = world
    tris = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in parts.values())
    print('[bh22]', tris, 'triangles', {k: sum(len(p.vertices) - 2 for p in ob.data.polygons) for k, ob in parts.items()})
    # The robot in one file, the tools it carries inside in another, which the page fetches later (bh22tools.js).
    tools = {k for k in parts if k.startswith('vac_') or k in ('hose', 'nozzle')}
    for file, own in (('bh22', set(parts) - tools), ('bh22tools', tools)):
        bpy.ops.object.select_all(action='DESELECT')
        root.select_set(True)
        for k in own:
            parts[k].select_set(True)
        path = f'{ROOT}/web/assets/{file}.glb'
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_extras=False, export_animations=False,
                                  export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_vertex_color_name='Col', export_attributes=True, export_meshopt_compression_enable=True,
                                  export_yup=True, export_apply=True, export_cameras=False, export_lights=False, export_materials='EXPORT')
        print('[bh22] exported', path, os.path.getsize(path) // 1024, 'KB')
    bpy.ops.wm.save_as_mainfile(filepath=OUT + '/bh22.blend', compress=True)


kit.reset()
build()
export(join_parts())
