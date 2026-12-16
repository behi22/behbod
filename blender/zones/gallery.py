"""The two galleries: project frames on the west wall beside the stairs, so you climb past them on the way up, and a
screening wall on the east wall: one big screen with two club chairs facing it."""
import math
from lib.core import zone, box, cyl, ring, sphere, tube, principled, plane, screen, interact, seat, wallspot, collider, char_light, lamp, META
from zones.layout import STAIRS, STAIR_Y0, STAIR_Y1, MEZZ_Z, W

PROJECTS = ['meet-bex', 'profile-art', 'aic-voice-microsite', 'visitor-classifier', 'behbod']


def build(M, E, G):
    with zone('gallery', px=1024):
        # Project frames on the wall above the stairs, each at eye height for someone on the step below it.
        run = (STAIR_Y0 - STAIR_Y1) / len(PROJECTS)
        for i, name in enumerate(PROJECTS):
            y = STAIR_Y0 - run * (i + 0.5)
            z = MEZZ_Z * (STAIR_Y0 - y) / (STAIR_Y0 - STAIR_Y1) + 1.5
            box(f'proj_frame{i}', (0.03, 0.66, 0.51), (0.015, y, z), M['frame'], bevel=0.004)
            plane(f'screen_proj{i}', 0.6, 0.45, (0.032, y, z), M['paper'], '+X')
            screen(f'proj{i}', (0.032, y, z), 0.6, 0.45, project=name, normal='+X')
            wallspot(f'proj{i}', 'w', y - 0.33, y + 0.33, z - 0.255, z + 0.255)
        META['projects'] = PROJECTS
        interact('projects', 'See my projects', (1.9, STAIR_Y0 + 0.4, 0), r=0.55)
        # The screening wall on the east wall: one slim 16:9 screen under a brass picture light. Near it, the screen plays
        # the films' short loops; E picks one to watch.
        y, z = 7.65, 1.75
        box('video_frame0', (0.03, 1.99, 1.15), (W - 0.025, y, z), M['black'], bevel=0.012)
        for s in (1, -1):
            box(f'video_frame0_edge{s}', (0.034, 1.996, 0.006), (W - 0.025, y, z + s * 0.576), M['steel'], bevel=0.002)
        plane('screen_video0', 1.92, 1.08, (W - 0.042, y, z), E['screen'], '-X')
        screen('video0', (W - 0.042, y, z), 1.92, 1.08, slot=0)
        wallspot('video0', 'e', y - 1.0, y + 1.0, z - 0.58, z + 0.58)
        interact('video0', 'Watch a video', (W - 1.3, y, 0), r=0.6)
        for s in (1, -1):
            cyl(f'video_lamp0_plate{s}', 0.022, 0.01, (W - 0.005, y + s * 0.4, 2.45), M['brass'], seg=20, axis='X')
            tube(f'video_lamp0_arm{s}', [(W - 0.01, y + s * 0.4, 2.45), (W - 0.09, y + s * 0.4, 2.47), (W - 0.15, y + s * 0.4, 2.51)], 0.007, M['brass'])
        cyl('video_lamp0', 0.024, 1.24, (W - 0.16, y, 2.51), M['brass'], seg=24, axis='Y', smooth=True)
        box('video_lamp0_glow', (0.03, 1.18, 0.004), (W - 0.155, y, 2.484), E['warm_soft'], kind='emit')
        # Two club chairs facing it: deep leather bodies on walnut feet, loose cushions, and in each arm a cup holder
        # and a little snack tray. Seat top 0.45, the back cushion's face 0.075 behind the chair's middle.
        leather = principled('club_leather', (0.075, 0.034, 0.019), 0.45)
        for i, cy in enumerate((7.15, 8.15)):
            cx = W - 2.3
            n = f'lounge_chair{i}'
            for fx in (-1, 1):
                for fy in (-1, 1):
                    cyl(f'{n}_foot{fx}{fy}', 0.019, 0.075, (cx + fx * 0.37, cy + fy * 0.37, 0.0375), M['walnut'], seg=12, r2=0.027)
            box(f'{n}_body', (0.86, 0.86, 0.30), (cx, cy, 0.225), leather, bevel=0.035, seg=3)
            for s in (1, -1):
                ay = cy + s * 0.355
                box(f'{n}_arm{s}', (0.86, 0.15, 0.22), (cx, ay, 0.48), leather, bevel=0.04, seg=3)
                box(f'{n}_armtop{s}', (0.84, 0.17, 0.04), (cx + 0.005, ay, 0.61), M['walnut'], bevel=0.012)
                ring(f'{n}_cup{s}', 0.036, 0.044, 0.63, 0.637, (cx + 0.29, ay, 0), M['steel'], seg=20)
                cyl(f'{n}_cupwell{s}', 0.036, 0.002, (cx + 0.29, ay, 0.631), M['black'], seg=20)
                box(f'{n}_tray{s}', (0.38, 0.11, 0.002), (cx - 0.005, ay, 0.631), M['leather'])
                for k, (sx, sy, tx, ty) in enumerate(((0.396, 0.008, 0, 0.059), (0.396, 0.008, 0, -0.059), (0.008, 0.11, 0.194, 0), (0.008, 0.11, -0.194, 0))):
                    box(f'{n}_traylip{s}{k}', (sx, sy, 0.012), (cx - 0.005 + tx, ay + ty, 0.636), M['walnut'], bevel=0.002)
            # 2 mm inside the arms' outer faces: sharing their plane, the two baked black and flickered over each other.
            box(f'{n}_back', (0.20, 0.856, 0.50), (cx - 0.33, cy, 0.62), leather, bevel=0.05, seg=3, tilt=(0, -0.10, 0))
            box(f'{n}_seat', (0.55, 0.555, 0.085), (cx + 0.165, cy, 0.4075), leather, bevel=0.03, seg=3)
            cyl(f'{n}_seatpipe', 0.0055, 0.54, (cx + 0.437, cy, 0.443), M['leather'], seg=10, axis='Y')
            t, bx, bz = -0.14, cx - 0.165, 0.64
            box(f'{n}_cushion', (0.13, 0.555, 0.36), (bx, cy, bz), leather, bevel=0.045, seg=3, tilt=(0, t, 0))
            lx, lz = 0.06 * math.cos(t) + 0.182 * math.sin(t), -0.06 * math.sin(t) + 0.182 * math.cos(t)
            cyl(f'{n}_backpipe', 0.0055, 0.54, (bx + lx, cy, bz + lz), M['leather'], seg=10, axis='Y')
            for j, (by, bzz) in enumerate((yy, zz) for zz in (0.07, -0.06) for yy in (-0.16, 0, 0.16)):
                sphere(f'{n}_button{j}', 0.009, (bx + 0.066 * math.cos(t) + bzz * math.sin(t), cy + by, bz - 0.066 * math.sin(t) + bzz * math.cos(t)), M['leather'], sub=1)
            collider(n, (cx - 0.44, cy - 0.445, -1), (cx + 0.45, cy + 0.445, 0.5))
            seat(n, 'Sit', (cx + 0.85, cy + (0.5 if i else -0.5), 0), (cx + 0.10, cy, 0.49), 0, 'club')
        lamp('L_videos', 60, (W - 0.8, 7.65, 2.7), (1.0, 0.78, 0.55))
        char_light('point', '#ffc890', 1.2, (W - 1.0, 7.65, 2.2), 3.5)
        META['looks'] += [[W - 0.04, 7.65, 1.75], [0.03, 6.4, 2.6]]
