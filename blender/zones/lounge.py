"""The sunken lounge and the ground floor around it: a sofa and two armchairs facing the TV over the fireplace, holochess, the bean
bag, the aquarium wall, the Vader cube, the window seat, the egg chair, the cat tree and Pishi's cat walk, Jessi's
bed, and the X-wing and TIE over the void."""
import math
import bmesh
from mathutils import Vector, Matrix
from zones import aquarium, lounge_props as F
from lib.core import zone, box, cyl, sphere, plane, link, collider, floor, point, screen, interact, seat, rug, wallspot, char_light, area, lamp, spot, principled, P, META
from zones.layout import PIT, PIT_Z, D

# The seating, the bean bag, the window seat, the egg chair and the firebox's inside bake into their own light map:
# in the room's one map a 5 mm piping cord or a log's bark gets less than a texel and bakes dark and patchy.
SOFT = 'lounge_soft'


def ship_xwing(M, c):
    x, y, z = c
    box('ship_xwing_body', (0.9, 0.12, 0.12), (x, y, z), M['white'], bevel=0.02, kind='emit')
    cyl('ship_xwing_nose', 0.06, 0.4, (x + 0.6, y, z), M['white'], axis='X', r2=0.02, kind='emit', seg=12)
    for sy in (-1, 1):
        for sz in (-1, 1):
            box(f'ship_xwing_wing{sy}{sz}', (0.3, 0.55, 0.02), (x - 0.15, y + sy * 0.3, z + sz * 0.1), M['white'], kind='emit', tilt=(sy * sz * 0.25, 0, 0))
            cyl(f'ship_xwing_engine{sy}{sz}', 0.04, 0.22, (x - 0.25, y + sy * 0.12, z + sz * 0.07), M['metal'], axis='X', kind='emit', seg=10)
        box(f'ship_xwing_stripe{sy}', (0.2, 0.3, 0.022), (x - 0.12, y + sy * 0.35, z + 0.105), M['red'], kind='emit')


def ship_tie(M, c):
    x, y, z = c
    sphere('ship_tie_cockpit', 0.16, (x, y, z), M['metal'], sub=2, kind='emit')
    cyl('ship_tie_axle', 0.04, 0.6, (x, y, z), M['metal'], axis='Y', kind='emit', seg=10)
    for sy in (-1, 1):
        bm = bmesh.new()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=6, radius=0.42)
        bmesh.ops.rotate(bm, cent=Vector(), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=bm.verts)
        bmesh.ops.translate(bm, vec=P((x, y + sy * 0.32, z)), verts=bm.verts)
        link(f'ship_tie_wing{sy}', bm, M['black'], 'emit')


def build(M, E, G):
    M['stone_fire'] = principled('stone_fire', (0.12, 0.12, 0.13), 0.85)
    with zone('lounge', px=2048):
        z = PIT_Z
        px0, py0, px1, py1 = PIT
        CY = 10.2
        # A sitting group sized to the room and turned to the TV: a three-seat sofa, two armchairs facing each other over
        # a low coffee table, the bean bag up front for games. Holochess gets its own corner by the steps, and the walkway
        # from the steps runs behind the sofa past a console table.
        GX, GY = 4.6, 10.5
        F.materials(M)
        # The Tabriz: the front legs of everything round the table stand on it, the sofa's back legs and the console behind it do not.
        rug('rug_lounge', (GX - 0.2, GY, z), (0.32, 0.25, 0.18), size=(3.3, 4.598), curl=(-1, 1))
        # The seats are sized to the character: cushion tops 0.45 m up, 0.47 m to the back cushions, so he sits back
        # with his feet flat ('couch' in lib/sitposes.py); the hips rest 3 cm over the cushion (seat() adds the contact).
        with zone(SOFT, px=2048, samples=4):
            xf = F.sofa(M)
        seat('couch_east', 'Sit on the couch', (xf - 0.35, GY, z), (xf + 0.34, GY, z + 0.48), 180, 'couch')
        for i, (name, sy, face) in enumerate((('couch_north', 1, 270), ('couch_south', -1, 90))):
            cy = GY + sy * 1.75
            front = cy - sy * 0.425
            with zone(SOFT, px=2048, samples=4):
                F.armchair(i, front, sy, M)
            seat(name, 'Sit in the armchair', (GX, cy - sy * 0.85, z), (GX, front + sy * 0.34, z + 0.48), face, 'couch')
        F.coffee_table(M)
        # The bean bag between the table and the TV.
        BX = 3.05
        with zone(SOFT, px=2048, samples=4):
            F.beanbag(BX, M)
        seat('beanbag', 'Sit on the bean bag', (BX, GY - 0.9, z), (BX + 0.06, GY, z + 0.32), 180, 'low')
        # Holochess in the pit's north-east corner, with a pouf either side; its plaque on a stand by the steps.
        HX, HY = 8.1, 12.65
        F.holochess(M)
        cyl('holo_board', 0.38, 0.004, (HX, HY, z + 0.462), E['holo'], seg=48, kind='emit')
        point('holochess', (HX, HY, z + 0.47))
        interact('holochess', 'Play holochess', (HX, HY - 0.85, z), r=0.55)
        F.plaque_stand(M)
        # Behind the sofa, a console table with a lamp, so the sofa's back reads finished from the steps.
        with zone(SOFT, px=2048, samples=4):
            console_bulb = F.console_table(M, E)
        # An arc lamp by the sofa's south end, its base clear of the rug's edge, its shade over the end seat.
        LX, LY = 6.3, 8.35
        with zone(SOFT, px=2048, samples=4):
            lamp_bulb = F.floor_lamp(M, E, LX, LY)

        # The fireplace sits north of the lounge's middle so the foot of the stairs has room in front of it.
        TVY = 10.6
        # The TV over the fireplace on a stone chimney breast, tall speakers either side, the console shelf.
        F.chimney(M)
        with zone(SOFT, px=2048, samples=4):
            F.fireplace(M)
        collider('chimney', (0.0, TVY - 1.4, -1), (0.45, TVY + 1.4, 6.5), structure=True)
        collider('hearth', (0.45, TVY - 1.1, -1), (1.15, TVY + 1.1, 0.08), structure=True)
        floor(0.45, TVY - 1.1, 1.15, TVY + 1.1, 0.08)
        # Where the page lays its coals' glow and flames (web/src/hearth.js): the firebox's bed, its width and depth.
        META['fire'] = {'at': [0.3, TVY, F.FIRE_Z0 + 0.03], 'w': 1.3, 'd': 0.22, 'top': F.FIRE_Z1}
        F.tv(M)
        plane('screen_tv', 2.0, 1.125, (0.502, TVY, 1.8), E['screen'], '+X')
        screen('tv', (0.502, TVY, 1.8), 2.0, 1.125, normal='+X')
        wallspot('tv', 'chimney', TVY - 1.03, TVY + 1.03, 1.2, 2.4)
        # E anywhere in front of it: on the hearth, the floor before it, or the lounge's near edge.
        interact('tv', 'Watch the match', (1.75, TVY, 0), r=1.25)
        F.speakers(M)
        CS = 12.75
        F.console_unit(M, E)
        for i in range(8):
            box(f'game{i}', (0.17, 0.014, 0.21), (0.6, CS - 0.38 + 0.02 * i, 1.07 + 0.105), M[f'book{i % 4 + 1}'], bevel=0.002)

        # The aquarium wall on the entry hall's north side.
        AX0, AX1, AY = 2.6, 4.6, 4.5
        box('aqua_cabinet', (AX1 - AX0, 0.36, 0.85), ((AX0 + AX1) / 2, AY, 0.425), M['walnut'], bevel=0.008)
        box('aqua_water', (AX1 - AX0 - 0.06, 0.34, 0.6), ((AX0 + AX1) / 2, AY, 1.18), G['glass'], kind='glass')
        box('aqua_glow', (AX1 - AX0 - 0.1, 0.02, 0.02), ((AX0 + AX1) / 2, AY, 1.47), E['aqua'], kind='emit')
        box('aqua_lid', (AX1 - AX0, 0.38, 0.06), ((AX0 + AX1) / 2, AY, 1.51), M['black'])
        # The scape inside (gravel, pebbles, rocks, driftwood, the air stone); the fish, plants and bubbles are the page's.
        aquarium.scape(M, AX0 + 0.035, AX1 - 0.035, AY - 0.165, AY + 0.165, 0.905)
        box('aqua_light', (AX1 - AX0 - 0.24, 0.07, 0.014), ((AX0 + AX1) / 2, AY, 1.547), M['metal'], bevel=0.004)
        for s in (-1, 1):
            box(f'aqua_light_cap{s}', (0.02, 0.074, 0.018), ((AX0 + AX1) / 2 + s * ((AX1 - AX0 - 0.24) / 2 + 0.008), AY, 1.549), M['black'], bevel=0.004)
        collider('aquarium', (AX0, AY - 0.19, -1), (AX1, AY + 0.19, 1.55))
        lamp('L_aqua', 40, ((AX0 + AX1) / 2, AY, 1.4), (0.3, 0.6, 1.0))
        point('aquarium', ((AX0 + AX1) / 2, AY, 1.2))

        # The Vader figure with its saber in a glass cube, alone where you first see the loft.
        VX, VY = 5.6, 5.8
        box('vader_plinth', (0.7, 0.7, 1.0), (VX, VY, 0.5), M['black'], bevel=0.01)
        box('vader_glass', (0.66, 0.66, 0.7), (VX, VY, 1.36), G['glass'], kind='glass')
        cyl('vader_body', 0.08, 0.28, (VX, VY, 1.16), M['matte'], r2=0.06)
        sphere('vader_helmet', 0.06, (VX, VY, 1.36), M['matte'], sub=2, scale=(1, 1, 1.1))
        box('vader_cape', (0.04, 0.18, 0.3), (VX - 0.08, VY, 1.16), M['matte'], tilt=(0, 0.15, 0))
        cyl('vader_saber', 0.008, 0.36, (VX + 0.08, VY - 0.06, 1.3), E['onair'], seg=10, kind='emit')
        collider('vader', (VX - 0.35, VY - 0.35, -1), (VX + 0.35, VY + 0.35, 1.72))
        interact('vader', 'Look at the Vader figure', (VX + 0.85, VY, 0), r=0.6)
        lamp('L_vader', 30, (VX, VY, 1.68), (1.0, 0.25, 0.2), soft=0.05)

        # The window seat along the glass, with cushions and the bay behind it.
        with zone(SOFT, px=2048, samples=4):
            F.window_seat(M)
        seat('window_seat', 'Sit by the window', (5.1, D - 1.3, 0), (5.1, D - 0.18, 0.53), 270, 'nook')
        point('cat_window', (5.4, D - 0.3, 0.53))
        # The egg chair on its C stand in the north-west corner, facing the bay: sat in low, the legs over its lip.
        EG = Vector((1.8, 14.05, 1.05))
        with zone(SOFT, px=2048, samples=4):
            F.egg_chair(M, EG)
        seat('egg_chair', 'Sit in the egg chair', (EG.x + 1.0, EG.y - 0.1, 0), (EG.x, EG.y + 0.15, 0.60), 90, 'egg')
        # Jessi's bed by the radiator, east of the sliding door.
        box('radiator', (1.2, 0.08, 0.6), (13.6, D - 0.14, 0.4), M['white'])
        for i in range(11):
            box(f'radiator_fin{i}', (0.02, 0.1, 0.56), (13.05 + i * 0.11, D - 0.16, 0.4), M['white'])
        collider('radiator', (13.0, D - 0.21, -1), (14.2, D - 0.05, 0.7))
        cyl('dog_bed', 0.38, 0.14, (13.6, D - 0.75, 0.07), M['sofa_warm'], seg=32)
        cyl('dog_bed_cushion', 0.3, 0.08, (13.6, D - 0.75, 0.12), M['cushion'], seg=32)
        sphere('dog_bone', 0.03, (13.85, D - 0.95, 0.17), M['white'], sub=1, scale=(2.5, 1, 1))
        collider('dog_bed', (13.22, D - 1.13, -1), (13.98, D - 0.37, 0.18))
        point('jessi_bed', (13.6, D - 0.75, 0.16))
        F.plant(M, 9.6, D - 0.55)


        # The cat tree in the north-west corner, and Pishi's cat walk along the west wall to a perch over the fire.
        META['catwalk'] = [F.cat_tree(M)] + F.catwalk(M)

        # The X-wing and TIE in the double-height void over the lounge (the page flies them).
        ship_xwing(M, (5.0, CY, 5.3))
        ship_tie(M, (7.0, CY + 1.0, 5.6))
        META['fighters'] = {'center': [6.1, CY, 5.3], 'rx': 3.0, 'ry': 2.4, 'z0': 4.6, 'z1': 6.0, 'xwing': [5.0, CY, 5.3], 'tie': [7.0, CY + 1.0, 5.6]}

        # Bake light: the fire, the TV, the floor lamp, warm downlights over the couch.
        lamp('L_fire', 160, (0.85, TVY, 0.45), (1.0, 0.5, 0.2), soft=0.4)
        area('L_tv', 48, (1.95, 1.1), (0.55, TVY, 1.8), (0, math.radians(-90), 0), (0.55, 0.65, 1.0))
        lamp('L_lounge_lamp', 100, lamp_bulb, (1.0, 0.72, 0.45))
        # The old floor lamp's warm pool on the pit floor round the lamp's base, kept for the floor: the shell's bake alone.
        spot('L_lounge_pool', 100, (LX, LY - 0.05, z + 1.25), (1.0, 0.72, 0.45), cone=124, zone='shell')
        lamp('L_console_lamp', 50, console_bulb, (1.0, 0.72, 0.45))
        area('L_lounge_down', 200, (3.0, 3.6), (GX, GY, 4.2), (0, 0, 0), (1.0, 0.8, 0.6))
        char_light('point', '#ffa25e', 2.6, (1.0, TVY, 0.6), 5)
        char_light('point', '#9db2ff', 1.6, (1.3, TVY, 1.7), 4)
        char_light('point', '#ffc890', 1.6, (6.0, CY, 2.6), 5)
        META['looks'] += [[0.5, TVY, 1.8], [VX, VY, 1.36], [(AX0 + AX1) / 2, AY, 1.16]]
