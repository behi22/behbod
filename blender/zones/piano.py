"""The piano dais under the skylight, the records credenza with the turntable and lava lamp by the glass, the record
crate, the album-art poster wall and the wall screen with weather and the calendar."""
import math
import bpy
from lib.core import zone, box, cyl, plane, tube, collider, point, screen, interact, seat, wallspot, char_light, area, lamp, META
from lib.sitposes import FAMILIES
from zones.layout import DAIS, DAIS_Z, W
from zones import corner, grand, monstera


def build(M, E, G):
    with zone('piano', px=2048):
        cx, cy, r1, r0 = DAIS
        z = DAIS_Z
        # The grand piano, its bench and its lamp have a light map of their own (zones/grand.py).
        px, py = cx + 0.05, cy + 0.38
        lamp_at, watts = grand.build(M, E, px, py, z)
        plane('screen_sheet', 0.42, 0.28, (px, py - 0.755, z + 0.96), M['paper'], '-Y')
        screen('sheet', (px, py - 0.755, z + 0.96), 0.42, 0.28, normal='-Y')
        collider('piano', (px - 0.76, py - 1.07, z - 1), (px + 0.76, py + 1.05, z + 1.0))
        collider('piano_bench', (px - 0.43, py + grand.BMID - 0.18, z - 1), (px + 0.43, py + grand.BMID + 0.18, z + 0.57))
        point('piano_seat', (px, py - 1.35, z))
        # He stands at the bench's right end, and his hips end over the bench as he has pulled it in (lib/benchway.py).
        seat('piano', 'Play the piano', (px + 0.74, py - 1.375, z), (px, py - 1.38, z + FAMILIES['piano']['seat']), 90, 'piano')

        # The records credenza by the glass: cubbies of vinyl, the turntable, the lava lamp, speakers either side.
        RX, RY = 19.5, 14.4
        box('credenza', (1.6, 0.42, 0.62), (RX, RY, 0.31), M['walnut'], bevel=0.008)
        for i in range(4):
            box(f'cubby{i}', (0.36, 0.02, 0.5), (RX - 0.6 + i * 0.4, RY - 0.212, 0.31), M['black'])
            for k in range(9):
                box(f'vinyl{i}_{k}', (0.008, 0.3, 0.3), (RX - 0.74 + i * 0.4 + k * 0.032, RY - 0.05, 0.22), M[f'book{(i + k) % 4 + 1}'])
        collider('credenza', (RX - 0.8, RY - 0.21, -1), (RX + 0.8, RY + 0.21, 0.62))
        box('turntable', (0.44, 0.34, 0.08), (RX - 0.2, RY, 0.66), M['walnut'], bevel=0.01)
        cyl('platter', 0.15, 0.015, (RX - 0.24, RY, 0.71), M['metal'], seg=40, kind='emit')
        cyl('record', 0.148, 0.004, (RX - 0.24, RY, 0.72), M['vinyl'], seg=40, kind='emit')
        plane('screen_nowplaying', 0.1, 0.1, (RX - 0.24, RY, 0.7225), E['screen'], '+Z', kind='emit')
        screen('nowplaying', (RX - 0.24, RY, 0.7225), 0.1, 0.1, normal='+Z')
        tube('tonearm', [(RX - 0.02, RY + 0.12, 0.74), (RX - 0.05, RY + 0.02, 0.74), (RX - 0.17, RY - 0.05, 0.725)], 0.004, M['steel'])
        cyl('lava_base', 0.045, 0.09, (RX + 0.35, RY, 0.665), M['metal'], seg=24, r2=0.03)
        cyl('lava_glass', 0.03, 0.2, (RX + 0.35, RY, 0.81), E['warm_soft'], seg=24, r2=0.018, kind='emit')
        cyl('lava_cap', 0.018, 0.04, (RX + 0.35, RY, 0.93), M['metal'], seg=24, r2=0.012)
        for sx in (-1, 1):
            box(f'rec_speaker{sx}', (0.24, 0.26, 0.9), (RX + sx * 1.02, RY, 0.45), M['speaker'], bevel=0.01)
            for k, zz in enumerate((0.3, 0.62)):
                cyl(f'rec_cone{sx}_{k}', 0.08 if k == 0 else 0.03, 0.008, (RX + sx * 1.02, RY - 0.131, zz), M['cone'], axis='Y', seg=20)
            collider(f'rec_speaker{sx}', (RX + sx * 1.02 - 0.12, RY - 0.13, -1), (RX + sx * 1.02 + 0.12, RY + 0.13, 0.9))
        # Recently played, on a little screen by the speakers.
        box('recent_case', (0.26, 0.03, 0.18), (RX + 0.6, RY - 0.1, 0.74), M['black'], bevel=0.006, tilt=(math.radians(-10), 0, 0))
        plane('screen_recent', 0.24, 0.16, (RX + 0.6, RY - 0.118, 0.74), E['screen'], '-Y')
        screen('recent', (RX + 0.6, RY - 0.118, 0.74), 0.24, 0.16, normal='-Y')
        interact('records', 'Put on a record', (RX - 0.2, RY - 0.9, 0), r=0.9)
        # The record crate on the floor: my playlists to flip through.
        CX_, CY_ = 17.4, 14.35
        box('crate', (0.42, 0.36, 0.3), (CX_, CY_, 0.15), M['oak'], bevel=0.006)
        for k in range(10):
            box(f'crate_rec{k}', (0.34, 0.008, 0.3), (CX_, CY_ - 0.13 + k * 0.026, 0.2), M[f'book{k % 4 + 1}'], tilt=(math.radians(-8), 0, 0))
        collider('crate', (CX_ - 0.21, CY_ - 0.18, -1), (CX_ + 0.21, CY_ + 0.18, 0.32))
        interact('crate', 'Flip through my playlists', (CX_, CY_ - 0.75, 0), r=0.6)

        # The album-art poster wall from my top tracks, and the wall screen with the weather and the calendar.
        for i in range(6):
            gx, gz = i % 3, i // 3
            box(f'album_frame{i}', (0.025, 0.56, 0.56), (W - 0.013, 12.6 + gx * 0.66, 1.55 + gz * 0.66), M['frame'], bevel=0.004)
        plane('screen_albums', 1.9, 1.24, (W - 0.028, 13.26, 1.88), E['screen'], '-X')
        screen('albums', (W - 0.028, 13.26, 1.88), 1.9, 1.24, grid=[3, 2])
        wallspot('albums', 'e', 12.27, 14.25, 1.27, 2.49)
        interact('albums', 'See what I have been playing', (20.9, 13.26, 0), r=0.8)
        box('wallscreen_back', (0.04, 1.44, 0.84), (W - 0.02, 10.15, 1.6), M['black'], bevel=0.008)
        plane('screen_wall', 1.36, 0.76, (W - 0.042, 10.15, 1.6), E['screen'], '-X')
        screen('wall', (W - 0.042, 10.15, 1.6), 1.36, 0.76)
        wallspot('wall_screen', 'e', 9.43, 10.87, 1.18, 2.02)
        interact('wall', 'Check the weather and the calendar', (20.9, 10.15, 0), r=0.8)
        # The bird of paradise east of Jessi's bed, near the glass (zones/corner.py); its leaves keep off the glass wall.
        with corner.light_map():
            corner.mats(M)
            corner.plant(M, [bpy.data.objects[n] for n in ('window_glass_e', 'glass_sill', 'mullion7', 'mullion8', 'mullion9')])
        monstera.build(M, [o for o in bpy.data.objects if o.name.startswith(('wall_e', 'album_frame', 'screen_albums', 'wallscreen_back', 'screen_wall')) and o.name != 'wall_entry'])

        lamp('L_pianolamp', watts, lamp_at, (1.0, 0.75, 0.45), soft=0.05)
        lamp('L_records', 70, (RX, RY - 0.4, 1.4), (1.0, 0.7, 0.45))
        area('L_wallscreen', 25, (1.3, 0.7), (W - 0.08, 10.15, 1.6), (0, math.radians(90), 0), (0.6, 0.7, 1.0))
        char_light('point', '#b8c8ff', 1.8, (cx, cy, 3.2), 4.5)
        char_light('point', '#ffb070', 1.4, (RX, RY - 0.6, 1.2), 3.5)
        point('platter', (RX - 0.24, RY, 0.72))
        META['looks'] += [[px, py - 0.9, z + 0.75], [RX - 0.24, RY, 0.72], [W - 0.04, 10.15, 1.6]]
