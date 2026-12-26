"""The entry hall and the library under the mezzanine: the mat, coat hooks and shoe bench, the holiday corner, the
departure-board about panel with the neon over it, the resume clipboard, the guestbook, the mailbox and the umbrella's
hook; the library's wall of books with its secret door (library.py), a reading chair, the keeper's corner, and BH-22's dock under the stairs. The
finer pieces (the coats, the shoe bench, the holiday desk, the mailbox, the clipboard, the lectern, the succulent, the
dock) are in entry_props.py."""
import math
import bmesh
from mathutils import Vector
from lib.core import (zone, L, box, sphere, plane, tube, collider, point, screen, interact, seat, wallspot, rug, char_light,
                      lamp, link, P, META)
from zones import entry_props as props, library, reading
from zones.layout import SECRET_DOOR, FRONT_DOOR, DOOR_CASING, ENTRY_WALL_X, PARTITION_X, STAIRS


# The coats, the succulent and the sneakers bake into a small map of their own, so their folds and leaves get the texels.
SOFT = 'entry_soft'
UMBRELLA_HOOK = (1.72, 1.12)           # on the south wall: x, height (web/src/pure/umbrella.js hangs it there)


def bent_tube(name, pts, r, mat, seg=12):
    # A round tube along a path, each ring carried on from the last (no sudden turn of its frame round a bend), closed at
    # both ends.
    bm = bmesh.new()
    V = [Vector(P(p)) for p in pts]
    tang = [(V[min(i + 1, len(V) - 1)] - V[max(i - 1, 0)]).normalized() for i in range(len(V))]
    n = tang[0].orthogonal().normalized()
    rings = []
    for i, p in enumerate(V):
        if i:
            q = tang[i - 1].rotation_difference(tang[i])
            n = (q @ n).normalized()
        b = tang[i].cross(n)
        rings.append([bm.verts.new(p + (n * math.cos(2 * math.pi * k / seg) + b * math.sin(2 * math.pi * k / seg)) * r) for k in range(seg)])
    for i in range(len(rings) - 1):
        for k in range(seg):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    o = link(name, bm, mat)
    for f in o.data.polygons:
        f.use_smooth = True
    return o


def build(M, E, G):
    props.materials(M)
    # Twice the samples, for a clean light on its broad plain surfaces.
    with zone('entry', px=2048, samples=2):
        fa, fb = FRONT_DOOR
        dc = (fa + fb) / 2
        reading.front_door(M, fa, fb)
        # The welcome mat inside the door: coconut fibre in a rubber tray.
        rug('doormat', (dc, 0.42, 0), (0.17, 0.09, 0.035), size=(1.04, 0.62), thick=0.014)
        # Coat hooks over a shoe bench, on the south wall west of the door: his hoodie hung by its hood, a bomber jacket
        # by its neck loop, a scarf on the last hook, and a hook by the door for the umbrella on rainy days.
        box('hook_rail', (1.2, 0.03, 0.08), (0.95, 0.02, 1.75), M['walnut'])
        for i in range(4):
            tube(f'hook{i}', [(0.5 + i * 0.3, 0.04, 1.74), (0.5 + i * 0.3, 0.1, 1.72), (0.5 + i * 0.3, 0.11, 1.78)], 0.008, M['brass'])
        with zone(SOFT, px=1024, samples=2):
            props.hoodie(M, 0.5)
            props.bomber(M, 1.1)
            props.scarf(M, 1.4, 1.1 + 0.226)
        wallspot('coat_hooks', 's', 0.25, 1.55, 0.9, 1.85)
        props.umbrella_hook(M, *UMBRELLA_HOOK)
        wallspot('umbrella_hook', 's', UMBRELLA_HOOK[0] - 0.02, UMBRELLA_HOOK[0] + 0.02, UMBRELLA_HOOK[1] - 0.02, UMBRELLA_HOOK[1] + 0.04)
        props.shoe_bench(M, 0.35, 1.55, SOFT)
        collider('shoe_bench', (0.35, 0.0, -1), (1.55, 0.38, 0.45))
        seat('shoe_bench', 'Sit on the bench', (0.95, 0.95, 0), (0.83, 0.22, 0.45), 90, 'bench')
        # The mailbox, centred on the wall between the door's casing and the corner.
        mx = (fb + DOOR_CASING + ENTRY_WALL_X - 0.075) / 2
        md = props.wall_mailbox(M, mx, 1.2)
        box('mailbox_plate', (0.18, 0.003, 0.066), (mx, md + 0.0015, 1.145), M['brass'], bevel=0.001)
        plane('screen_mailbox', 0.17, 0.056, (mx, md + 0.0034, 1.145), M['paper'], '+Y')
        screen('mailbox', (mx, md + 0.0034, 1.145), 0.17, 0.056, normal='+Y')
        collider('mailbox', (mx - 0.158, 0.0, 1.0), (mx + 0.158, md + 0.01, 1.4))
        wallspot('mailbox', 's', mx - 0.158, mx + 0.158, 1.02, 1.4)
        point('mailbox', (mx, md + 0.02, 1.2))
        interact('mailbox', 'Leave me a message', (mx, 0.75, 0), r=0.5)
        # The holiday corner on the west wall: a console desk whose things change with the README's calendar.
        top = props.console_desk(M, 1.15, 2.65)
        box('holiday_frame', (0.03, 1.1, 0.7), (0.015, 1.9, 1.45), M['frame'], bevel=0.005)
        plane('screen_holiday', 1.02, 0.62, (0.032, 1.9, 1.45), E['screen'], '+X')
        screen('holiday', (0.032, 1.9, 1.45), 1.02, 0.62, normal='+X')
        wallspot('holiday', 'w', 1.35, 2.45, 1.1, 1.8)
        # The desk's lantern, lit in the day's holiday colour, is made by the page (web/src/lantern.js).
        collider('holiday_table', (0.0, 1.15, -1), (0.4, 2.65, top))
        interact('holiday', 'What day is it?', (1.0, 1.9, 0), r=0.55)
        # The about board on the entry wall, made like a departure board, the resume under it, the neon above.
        # North of the corner by the door, so the mailbox, the board and the resume each have their own room to stand.
        bx, ay, ry = ENTRY_WALL_X - 0.075, 1.9, 2.95
        box('about_case', (0.05, 1.1, 0.66), (bx - 0.025, ay, 1.55), M['black'], bevel=0.01)
        plane('screen_about', 1.02, 0.58, (bx - 0.052, ay, 1.55), E['screen'], '-X')
        screen('about', (bx - 0.052, ay, 1.55), 1.02, 0.58)
        wallspot('about', 'entry', ay - 0.55, ay + 0.55, 1.22, 1.88)
        interact('about', 'Read about me', (bx - 0.75, ay, 0), r=0.55)
        props.clipboard(M, bx, ry, 1.2)
        wallspot('resume', 'entry', ry - 0.12, ry + 0.12, 1.035, 1.365)
        interact('resume', 'Take my resume', (bx - 0.75, ry, 0), r=0.4)
        plane('neon', 1.3, 0.32, (bx - 0.012, ay, 2.25), E['warm_soft'], '-X')
        screen('neon', (bx - 0.012, ay, 2.25), 1.3, 0.32)
        wallspot('neon', 'entry', ay - 0.65, ay + 0.65, 2.09, 2.41)
        # The guestbook, open on a lectern by the west wall, its page turned to the hall and signed from there.
        gx, gy = 0.5, 3.5
        hx_, hy_ = props.lectern(M, gx, gy)
        collider('guestbook', (gx - hx_, gy - hy_, -1), (gx + hx_, gy + hy_, 1.06))
        interact('guestbook', 'Sign the guestbook', (gx + 0.65, gy, 0), r=0.45)
        # The plant stands at the fish tank's east end, clear of the way through to the library.
        with zone(SOFT, px=1024, samples=2):
            pr, ph = props.succulent(M, 5.05, 4.5)
        collider('entry_plant', (5.05 - pr, 4.5 - pr, -1), (5.05 + pr, 4.5 + pr, ph))

        # The library: the bookcases along the south wall with their secret door, a reading chair by a lamp.
        sa, sb = SECRET_DOOR
        library.build(M, E)
        interact('secret', 'Pull the red book', ((sa + sb) / 2, 0.95, 0), r=0.55)
        # A reading chair with a side table and a lamp (reading.py); what he walks into is wider than any of them.
        RCX, RCY = 6.2, 3.2
        reading.build(M, E, (RCX, RCY, 0), (RCX + 0.75, RCY + 0.1, 0), (RCX - 0.62, RCY + 0.25, 0))
        collider('read_chair', (RCX - 0.37, RCY - 0.37, -1), (RCX + 0.37, RCY + 0.4, 0.5))
        seat('read_chair', 'Sit and read', (RCX, RCY - 0.85, 0), (RCX, RCY + 0.06, 0.42), 270, 'lounge')
        collider('read_table', (RCX + 0.53, RCY - 0.12, -1), (RCX + 0.97, RCY + 0.32, 0.5))
        collider('read_lamp', (RCX - 0.77, RCY + 0.1, -1), (RCX - 0.47, RCY + 0.4, 1.5))
        # With the room's lamps off the reading lamp stays on: the floor and the wall it lights (lib/lamplight.py), and
        # where the light on people comes from then.
        wx = ENTRY_WALL_X + 0.075
        META['reading_lamp'] = {'floor': [2.9, 0.72, 8.6, 6.2], 'wall': [0.72, 0.0, 3.2, 2.75], 'wall_x': wx, 'near': L((5.6, 2.75, 1.85))}

        # The keeper's corner against the partition: the BEHI 22 jersey in a frame, a mini goal, a ball.
        PX = PARTITION_X - 0.1
        box('jersey_frame', (0.04, 0.7, 0.85), (PX - 0.02, 2.25, 2.0), M['frame'], bevel=0.005)
        plane('screen_jersey', 0.62, 0.77, (PX - 0.045, 2.25, 2.0), M['kit_white'], '-X')
        screen('jersey', (PX - 0.045, 2.25, 2.0), 0.62, 0.77)
        wallspot('jersey', 'partition', 1.9, 2.6, 1.57, 2.43)
        # The mini goal faces the room, built like a real one: round white posts and a crossbar bent round at the top
        # corners, a curved stay from each corner back down to a floor frame, pegs at its back corners. The fine net
        # hangs on the stays and is the page's (META['goal_net'] says where).
        GF, GB, GY0, GY1, GH = PX - 0.45, PX - 0.05, 1.8, 2.7, 0.6
        RB = 0.06
        # A quarter turn round (y, z) = c, from angle a0 to a1, its inner points only.
        arc = lambda c, a0, a1: [(GF, c[0] + RB * math.cos(a0 + (a1 - a0) * k / 6), c[1] + RB * math.sin(a0 + (a1 - a0) * k / 6)) for k in range(1, 6)]
        frame = ([(GF, GY0, 0.0), (GF, GY0, GH - RB)] + arc((GY0 + RB, GH - RB), math.pi, math.pi / 2) + [(GF, GY0 + RB, GH), (GF, GY1 - RB, GH)]
                 + arc((GY1 - RB, GH - RB), math.pi / 2, 0) + [(GF, GY1, GH - RB), (GF, GY1, 0.0)])
        bent_tube('goal_frame', frame, 0.024, M['white'], seg=14)
        stay = [(GF + 0.005, GH - 0.02), (GF + 0.2, GH - 0.04), (GB, 0.3), (GB, 0.03)]
        bez = lambda t: tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(*stay))
        for sy, y in ((-1, GY0), (1, GY1)):
            bent_tube(f'goal_stay{sy}', [(x, y, z) for x, z in (bez(k / 12) for k in range(13))], 0.016, M['white'], seg=10)
            bent_tube(f'goal_floor_side{sy}', [(GF, y, 0.014), (GB, y, 0.014)], 0.014, M['white'], seg=10)
            sphere(f'goal_peg{sy}', 0.02, (GB, y, 0.02), M['white'], sub=2)
        bent_tube('goal_floor', [(GB, GY0, 0.014), (GB, GY1, 0.014)], 0.014, M['white'], seg=10)
        META['goal_net'] = {'front': round(GF, 4), 'back': round(GB, 4), 'y0': GY0, 'y1': GY1, 'h': GH, 'stay': [[round(v, 4) for v in p] for p in stay]}
        collider('goal', (PX - 0.5, 1.78, -1), (PX - 0.01, 2.72, 0.62))
        point('goal', (PX - 0.3, 2.25, 0.3))
        # Penalties with BH-22 in goal: the spot, the middle of the goal line, the mouth inside the posts and under the bar.
        point('pen_spot', (PX - 2.8, 2.25, 0.0))
        point('pen_line', (GF, 2.25, 0.0))
        META['penalty'] = {'width': round(GY1 - GY0 - 0.05, 3), 'height': round(GH - 0.025, 3)}
        interact('penalties', 'Take a penalty', (PX - 2.2, 2.25, 0), r=0.6)

        # BH-22's dock under the stairs, set back from the way past the fish tank (the robot itself is built by the page so
        # it can roam).
        dx, dy = (STAIRS[0] + STAIRS[1]) / 2, 5.75
        tx = props.charging_dock(M, E, dx, dy)
        collider('bh_dock_post', (tx - 0.04, dy - 0.065, -1), (tx + 0.04, dy + 0.065, 0.46))
        point('bh22_dock', (dx, dy, 0.045))
        char_light('point', '#ffc890', 2.0, (2.5, 2.0, 2.4), 4.5)
        char_light('point', '#ffc890', 1.6, (8.0, 2.2, 2.4), 4.5)
        META['looks'] += [[bx - 0.05, ay, 1.55], [0.03, 1.9, 1.45], [dx, dy, 0.4], [PX - 0.05, 2.25, 2.0]]
