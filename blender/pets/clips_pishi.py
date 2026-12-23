# Pishi's own clips and numbers; what both pets share is in clips.py, how a move is written in act.py.
import math
import numpy as np
from act import Key, act, figure, paw_at, tail_clear, tail_shape, touch
from clips import FPS, WALK, Clip, bisect, carried, bump, ease, follow, gait, tail_round, tail_wave, wrap_tail
from motion import SIDES, Pose, turn, unit


def cat_tail_rest(p, body):
    pass


def cat_tail_gait(p, body, u, kind):
    lift = {'walk': 0.0, 'trot': -14.0, 'run': -6.0}[kind]
    p.turn(body.tail[0], pitch=lift)
    if kind == 'run':
        for b in body.tail[3:]:
            p.turn(b, pitch=5)
    tail_wave(p, body, u, amp_yaw=6, amp_pitch=1.5, lag=0.7)


def cat_tail_sit(p, body, pitch):
    wrap_tail(body, p, 0.011)


def cat_tail_lie(p, body):
    wrap_tail(body, p, 0.011)


def cat_tail_curl(p, body):
    tail_round(body, p, 0.011)


def cat_tail_side(p, body):
    M = body.pose(p)
    b = M[body.tail[0]][:3, 3]
    follow(body, p, body.tail, [b, b + (0.0, 0.05, -b[2] + 0.012), b + (0.03, 0.2, -b[2] + 0.012), b + (0.07, 0.3, -b[2] + 0.012)])


def cat_tail_bow(p, body):
    p.turn(body.tail[0], pitch=-45)
    for b in body.tail[1:]:
        p.turn(b, pitch=-6)


ALL = {'front.L': True, 'front.R': True, 'rear.L': True, 'rear.R': True}


def seated(body, tall=0.178, reach=0.012, look=(0, 0, 0), neck=(16, 4), lean=0.0, lid=0.0):
    # A cat's sit: her rump on the floor, the hocks flat with the knees up beside her, the back sloping up to shoulders
    # `tall` over the floor and the front paws straight under them, the tail laid round to them. `lean`: her chest over
    # to her left, degrees.
    def build(bend, look=(0, 0, 0), neck=(16, 4), lean=0.0, lid=0.0):
        return figure(body, hips=(56, 0, 0), back=[(-bend * s, 0, lean / 3) for s in (0.42, 0.36, 0.22)], look=look, neck=neck, lid=lid)

    def rested(bend):
        p = build(bend)
        for _ in range(3):
            M = body.pose(p)
            for s in SIDES:
                g = 1 if s == 'L' else -1
                p.legs['rear.' + s] = paw_at(body, 'rear.' + s, x=0.012, y=M['thigh.' + s][1, 3] - 0.072, flat=True, pole=(g * 0.45, -1, 1.2))
                p.legs['front.' + s] = paw_at(body, 'front.' + s, x=-0.004, y=M['arm.' + s][1, 3] - reach)
            body.rest_on(p, body.trunk, its=1)
        return p
    seats = body.__dict__.setdefault('seats', {})
    kind = (tall, reach)
    if kind not in seats:
        bend = bisect(lambda b: tall - body.pose(rested(b))['arm.L'][2, 3], 0, 100, its=8)
        p = rested(bend)
        for _ in range(3):
            body.plant(p, ALL)
            wrap_tail(body, p, 0.0115)
            body.lift_clear(p)
        body.plant(p, ALL)
        seats[kind] = bend, p
    bend, was = seats[kind]
    p = build(bend, look, neck, lean, lid)
    p.move['hips'] = was.move['hips'].copy()
    p.legs = {k: dict(v) for k, v in was.legs.items()}
    p.aim = {k: v.copy() for k, v in was.aim.items()}
    return p


def sit_pose(body):
    return seated(body)


def laid(body, look=(0, 0, 0), neck=(4, 2), lean=0.0, aside=0.0, lid=0.0):
    # Down on her belly, rump and all: the knees up beside her with the hocks flat, the forearms along the floor ahead
    # of her, the tail round her. `lean`: her chest over to her left, `aside`: her shoulders carried to
    # her left, degrees.
    def build(look=(0, 0, 0), neck=(4, 2), lean=0.0, aside=0.0, lid=0.0):
        return figure(body, hips=(20, 0, 0), back=[(-9, aside, lean / 3), (-10, 0, lean / 3), (-4, -aside, lean / 3)], look=look, neck=neck, lid=lid)
    seats = body.__dict__.setdefault('seats', {})
    if 'laid' not in seats:
        p = build()
        for _ in range(4):
            M = body.pose(p)
            for s in SIDES:
                g = 1 if s == 'L' else -1
                p.legs['rear.' + s] = paw_at(body, 'rear.' + s, x=0.022, y=M['thigh.' + s][1, 3] - 0.125, flat=True, pole=(g * 0.9, -0.6, 0.75))
                p.legs['front.' + s] = paw_at(body, 'front.' + s, x=0.004, y=M['arm.' + s][1, 3] - 0.088, flat=True, pole=(g * 0.25, 1, -0.4))
            body.rest_on(p, body.trunk, its=2)
        for _ in range(2):
            body.plant(p, ALL)
            wrap_tail(body, p, 0.0115)
            body.lift_clear(p)
        body.plant(p, ALL)
        seats['laid'] = p
    was = seats['laid']
    p = build(look, neck, lean, aside, lid)
    p.move['hips'] = was.move['hips'].copy()
    p.legs = {k: dict(v) for k, v in was.legs.items()}
    p.aim = {k: v.copy() for k, v in was.aim.items()}
    return p


def lie_pose(body):
    return laid(body)


# Each gait: its longest stride (metres a full cycle carries her), the share of it a paw is planted, how high the paws
# lift, the sway of hips and chest, how far the shoulder blades swing, and how the body rises, rocks and flexes.
SPEC = dict(
    tail_rest=cat_tail_rest, tail_gait=cat_tail_gait, tail_sit=cat_tail_sit, tail_lie=cat_tail_lie, tail_curl=cat_tail_curl,
    tail_side=cat_tail_side, tail_bow=cat_tail_bow, sit_pose=sit_pose, lie_pose=lie_pose,
    gaits={'walk': dict(beta=0.63, stride=0.34, lift=0.03, sway=4.0, roll=3.0, bob=0.002, nod=0.5, scap=15.0),
           'trot': dict(beta=0.44, stride=0.5, lift=0.036, sway=2.5, roll=1.0, bob=0.006, nod=0.5, scap=15.0),
           'run': dict(beta=0.27, stride=0.8, lift=0.05, sway=0.0, flex=18.0, bob=0.016, pitch=7.0, scap=16.0)},
    neck={'walk': -6.0, 'trot': -7.0, 'run': -10.0},
    sit_pelvis=58.0, sit_chest=40.0, sit_out=0.01, sit_feet=-0.06, sit_reach=0.01, sit_neck=2.0,
    lie_out=0.012, lie_feet=-0.08, lie_belly=0.0,
    curl=dict(roll=88, bend={'spine1': 42, 'spine2': 42, 'chest': 36, 'neck1': 42, 'neck2': 42, 'head': 28},
              upright={'neck1': 12, 'neck2': 14, 'head': 14},
              front=dict(dy=0.03, lift=0.09, meta=80, toe=30), rear=dict(dy=-0.06, lift=0.07, meta=-70, toe=-10)),
    side_roll=88,
    elbow_r=0.013, beg_pitch=60, beg_reach=0.04, beg_drop=0.03, paw_reach=0.07, eat_mouth=0.014)


def stretch(body):
    # Up from a nap: front paws walked out, chest down between them, rump and tail high, held till she shivers; then
    # forward onto the front paws with a yawn, and one hind leg after the other trailed out straight behind her.
    up, over, down = tail_shape(42, 52, hook=-50), tail_shape(20, 60, hook=30), tail_shape(-24, 34, hook=26)

    def bow(deep, dy, look, tail, dz=0.0, out=-0.085, lid=0.0, neck=(18, 8)):
        legs = {'front.' + s: paw_at(body, 'front.' + s, x=0.003, dy=out, meta=-58, toe=50, pole=(0, 1, -0.9)) for s in SIDES}
        legs.update({'rear.' + s: paw_at(body, 'rear.' + s, meta=5, toe=-5) for s in SIDES})
        return figure(body, at=(0, dy, dz), hips=(-deep, 0, 0), back=((deep * 0.4, 0, 0), (deep * 0.3, 0, 0), (deep * 0.08, 0, 0)), look=look, neck=neck, legs=legs, tail=tail, blade=(12, 12), lid=lid)

    def forward(leg, k, look, lid=0.0, dy=-0.03, jaw=0.0):
        # Her weight over the front paws, the hind leg `leg` straight out behind, k of the way.
        legs = {'front.' + s: paw_at(body, 'front.' + s, x=0.002, dy=-0.022, meta=6, toe=-6) for s in SIDES}
        side = 1 if leg == 'rear.L' else -1
        other = 'rear.R' if leg == 'rear.L' else 'rear.L'
        legs[other] = paw_at(body, other, dy=-0.012, meta=14, toe=-14)
        legs[leg] = paw_at(body, leg, dy=0.13 * k, z=0.045 * k, meta=74 * k, toe=22 * k, pole=(side * 0.2, -1, -0.3))
        return figure(body, at=(-side * 0.008 * k, dy, -0.002), hips=(-3 - 4 * k, -side * 3 * k, side * 5 * k), back=((1, side * 2 * k, 0), (2, 0, 0), (1, 0, 0)), look=look, neck=(12, 6), legs=legs, tail=down, blade=(-8, -8), lid=lid)

    keys = [Key(0, figure(body)),
            Key(0.75, bow(15, 0.008, (-8, 0, 0), tail_shape(0, 40)), step={'front.L': (0.1, 0.55), 'front.R': (0.45, 0.95)}),
            Key(1.5, bow(35, 0.03, (-4, 0, 0), up, 0.008, lid=0.7, neck=(6, 4))),
            Key(2.6, bow(39, 0.042, (10, 0, 0), up, 0.014, lid=1, neck=(10, 6))),
            Key(3.3, bow(14, -0.004, (22, 0, 0), over, lid=1)),
            Key(3.95, forward('rear.R', 0, (30, 0, 6), lid=1), step={'front.L': (0.1, 0.5), 'front.R': (0.5, 0.95), 'rear.L': (0.2, 0.7), 'rear.R': (0.5, 1.0)}),
            Key(4.7, forward('rear.R', 1, (4, 0, 0), lid=0.2), up=('rear.R',)),
            Key(5.05, forward('rear.R', 0.94, (2, 0, 0)), up=('rear.R',)),
            Key(5.5, forward('rear.L', 0, (0, 0, 0), dy=-0.02), step={'rear.R': (0.0, 0.9)}),
            Key(6.05, forward('rear.L', 1, (2, 0, 0)), up=('rear.L',)),
            Key(6.4, forward('rear.L', 0.94, (0, 0, 0)), up=('rear.L',)),
            Key(7.0, figure(body), step={'rear.L': (0.0, 0.7), 'front.L': (0.15, 0.55), 'rear.R': (0.4, 0.8), 'front.R': (0.5, 0.95)})]

    def shiver(p, t):
        k = ease((t - 1.7) / 0.5) * ease((2.75 - t) / 0.3)
        if k > 0:
            w = 0.5 * k * math.sin(2 * math.pi * 9 * t)
            p.turn('hips', roll=w)
            p.turn('chest', roll=-w * 0.7)
        y = ease((t - 2.75) / 0.45) * ease((4.35 - t) / 0.4)
        p.turn('jaw', pitch=-47 * y)
        p.turn('tongue2', pitch=30 * y)
        for s in SIDES:
            p.turn('ear1.' + s, pitch=26 * y)
    return Clip(act(body, keys, shiver), False, 'stand')


def licks_at(times, long=0.2, jaw=11, out=0.015, root=0, up=6):
    # The tongue out and back in at each of these times, turned up by `root` and at its tip by `up` more.
    def lick(p, t):
        k = max(bump((t - b) / long) for b in times)
        if k > 0:
            p.turn('jaw', pitch=-jaw * k)
            p.slide('tongue1', ahead=out * k).turn('tongue1', pitch=root * k)
            p.turn('tongue2', pitch=up * k)
    return lick


def groom(body):
    # Washing, sitting: the right paw up to her mouth and licked, then drawn from behind the ear down over her cheek,
    # the ear folding under it; twice, and the paw goes down again.
    paw = 'front.R'

    def base(look, neck=(6, 2), tall=0.178, lid=0.0):
        return seated(body, tall=tall, look=look, neck=neck, lean=5, lid=lid)

    def lick(k, lid=1):
        # k: 0 the tongue at the wrist, 1 at the toes: her head goes up along the paw, which waits
        # where the tongue comes out, nearly a tongue's length off her lips.
        p = base((-37 + 15 * k, -14, -9), lid=lid)
        M = body.pose(p)['mouth']
        m, ahead = M[:3, 3], M[:3, 1]
        p.legs[paw] = {'foot': m + ahead * 0.02 + np.array((-0.004, 0, 0.008 - 0.022 * k)), 'meta': (0.25, 0.12, 1), 'toe': (0.3, 0.3, 1), 'pole': np.array((-0.5, 0.7, -1.0)), 'across': (-0.35, 0.9, 0)}
        return touch(body, p, paw, -ahead, m, gap=0.001)

    path = np.array([(-0.034, -0.196, 0.315), (-0.036, -0.222, 0.312), (-0.034, -0.24, 0.292), (-0.021, -0.262, 0.272)])

    def wipe(k, look, lid):
        # k: 0 behind the ear, 1 off the end of her nose.
        p = base(look, neck=(2, 0), lid=lid)
        M = body.pose(p)
        f = k * (len(path) - 1)
        i = min(int(f), len(path) - 2)
        q = carried(M, body, 'head', path[i] + (path[i + 1] - path[i]) * (f - i))
        c = carried(M, body, 'head', (0, -0.225, 0.285))
        out = unit((q - c) * (1, 0.35, 1))
        p.legs[paw] = {'foot': q + out * 0.014, 'meta': (0.5 - 0.2 * k, 0.35 - 0.1 * k, 0.8), 'toe': (0.75, 0.3 - 0.2 * k, 0.45), 'pole': np.array((-0.9, 0.5, -0.8)), 'across': (-0.2, 0.97, 0)}
        p.turn('ear1.R', pitch=-34 * (1 - abs(2 * min(k * 1.4, 1) - 1)), roll=-18 * (1 - k))
        return touch(body, p, paw, -out, q)

    keys, strokes = [Key(0, sit_pose(body)), Key(0.6, lick(0.1), up=(paw,))], []
    t = 0.6
    for bout, (licks, wipes) in enumerate([(5, 2), (3, 2), (2, 0)]):
        for _ in range(licks):
            keys += [Key(t + 0.2, lick(1.0), up=(paw,)), Key(t + 0.34, lick(0.0), up=(paw,))]
            strokes.append(t + 0.02)
            t += 0.34
        for w in range(wipes):
            keys += [Key(t + 0.32, wipe(0, (-30, -10, -20), 1), up=(paw,)), Key(t + 0.5, wipe(0.33, (-34, -4, -24), 1), up=(paw,)), Key(t + 0.66, wipe(0.66, (-30, 2, -20), 1), up=(paw,)), Key(t + 0.82, wipe(1, (-24, 2, -8), 1), up=(paw,))]
            t += 0.82
        if wipes:
            keys.append(Key(t + 0.25, lick(0.0), up=(paw,)))
            t += 0.25
    keys += [Key(t + 0.55, seated(body, look=(-8, 6, 0))), Key(t + 1.0, sit_pose(body))]
    strokes.append(t + 0.62)
    return Clip(act(body, keys, licks_at(strokes)), False, 'sit')


def down(body, hips, chest, y=0.0, look=(0, 0, 0), neck=(0, 0), tail=None, front=-0.01, rear=-0.02, wide=0.004, sway=(0, 0), lid=0.0, blade=(0, 0), flat=True):
    # Low on bent legs: her hips and her chest these heights over the floor, elbows up behind the shoulders, knees up
    # beside her, the hocks flat when `flat`. `sway`: her rump to the left (metres) and turned (degrees).
    pitch = math.degrees(math.asin((chest - hips) / body.span))
    legs = {}
    for s in SIDES:
        g = 1 if s == 'L' else -1
        legs['front.' + s] = paw_at(body, 'front.' + s, x=wide, dy=front, pole=(g * 0.12, 1, 0.5))
        legs['rear.' + s] = paw_at(body, 'rear.' + s, x=wide + 0.006, dy=rear, flat=flat, pole=(g * 0.3, -1, 0.7))
    z = body.sk.head('hips')[2]
    return figure(body, at=(sway[0], y, hips - z), hips=(pitch, sway[1], 0), back=((0, -sway[1] * 0.5, 0), (0, -sway[1] * 0.5, 0), (0, 0, 0)), look=look, neck=neck, legs=legs, tail=tail, lid=lid, blade=blade)


def eat(body):
    # A treat on the floor just ahead: sniffed at from above, then down on her haunches to it, chewed with her head
    # tipped to one side and the other, and her lips licked as she sits up.
    at = np.array((0.0, -0.245, 0.012))
    tail = tail_shape(-32, 20, sway=30)
    laid = tail_shape(-50, 44, sway=62)

    def head_to(make, spot):
        # The head brought by its neck until her mouth is at `spot` high.
        a = bisect(lambda a: spot - body.pose(make(a))['mouth'][2, 3], 0, 75, its=9)
        return make(a)

    def sniff(z, yaw=0.0):
        return head_to(lambda a: figure(body, at=(0, 0.004, -0.012), hips=(-6, 0, 0), back=((-3, 0, 0), (-4, 0, 0), (-4, 0, 0)), look=(-20 - 0.35 * a, yaw, 0), neck=(-a, -a * 0.25), legs={'front.' + s: paw_at(body, 'front.' + s, dy=-0.004) for s in SIDES}, tail=tail), z)

    def bite(z, roll=0.0, yaw=0.0, lid=0.0, look=-34):
        return head_to(lambda a: down(body, 0.108, 0.112, y=-0.012, look=(look - 0.1 * a, yaw, roll), neck=(-a * 0.8, -a * 0.3), tail=laid, front=-0.012, rear=-0.03, lid=lid), z)
    keys = [Key(0, figure(body)), Key(0.55, sniff(0.06)), Key(0.75, sniff(0.04, 5)), Key(0.95, sniff(0.055, -4)), Key(1.15, sniff(0.036))]
    keys += [Key(1.75, bite(0.03)), Key(2.0, bite(at[2])), Key(2.25, bite(0.03, 14, 4))]
    t, lips = 2.25, licks_at([3.88, 4.34], 0.36, jaw=10, out=0.013, root=8, up=85)

    def chew(p, t):
        # Open for the bite, then six chews, each a little different, and her lips licked once she is up.
        beats = [(1.84, 13, 0.22)] + [(2.27 + 0.17 * i, a, 0.165) for i, a in enumerate((9, 11, 8, 10, 7, 5))] + [(3.55, 9, 0.12)]
        p.turn('jaw', pitch=-sum(a * bump((t - b) / w) for b, a, w in beats))
        lips(p, t)
    for i in range(6):
        t += 0.17
        side = 14 if i < 3 else -12
        keys.append(Key(t, bite(0.026 + 0.008 * (i % 2 == 0), side, side * 0.3)))
    keys += [Key(t + 0.3, bite(at[2], -4)), Key(t + 0.55, bite(0.05, 0, look=-14)), Key(t + 1.15, sit_pose(body)), Key(t + 1.4, seated(body, look=(8, 0, 0))), Key(t + 1.7, sit_pose(body))]
    return Clip(act(body, keys, chew), False, 'stand', 'sit')


def creep(body):
    # The stalk's walk: belly low, the shoulder blades standing up one after the other, the head held level and low,
    # straight at what she is after, the tail trailing with its tip alive. In step with her walk (the page lays it over).
    g = SPEC['gaits']['walk']
    frames = gait(body, 'walk', WALK, **dict(g, sway=2.0, roll=2.0, nod=0.0, scap=24.0, lift=0.022))
    tail = tail_shape(-34, 40)
    for i, (p, planted) in enumerate(frames):
        u = i / len(frames)
        p.move['hips'] = p.move['hips'] + np.array((0, 0, -0.045))
        for b, a in (('hips', -5), ('spine1', 2), ('spine2', 0), ('neck1', -30), ('neck2', -12)):
            p.turn(b, pitch=a)
        W = np.eye(3)
        for b in ('hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'):
            W = W @ p.turns.get(b, np.eye(3))
        p.turns['head'] = W.T @ turn(pitch=-7)
        for s in SIDES:
            p.turn('ear1.' + s, pitch=-8)
        for b in body.tail:
            p.turns.pop(b, None)
        tail(body, p)
        for k, b in enumerate(body.tail[4:]):
            p.aim[b] = unit(p.aim[b] + np.array((0.22 * (k + 1) / 4 * math.sin(4 * math.pi * u - k * 0.6), 0, 0)))
        tail_clear(body, p)
    return Clip(frames, True, 'stand')


def crouched(body):
    # Low and still, as she stops in the middle of a stalk.
    return down(body, 0.145, 0.142, look=(-6, 0, 0), neck=(-30, -12), tail=tail_shape(-42, 46), front=0.0, rear=0.0, flat=False, blade=(10, 10))


def ready(body):
    # Before the pounce: she sinks where she stands, hind feet drawn in under her, dead still; then her rump rocks from
    # side to side as the hind feet tread for a hold, quicker and quicker, and she stops.
    tail = tail_shape(-42, 46)

    def low(hips, chest, sway=0.0, y=0.0, look=(-4, 0, 0), neck=(-30, -10)):
        return down(body, hips, chest, y=y, look=look, neck=neck, tail=tail, front=0.0, rear=-0.045, sway=(sway * 0.017, sway * 9), flat=True, blade=(16, 16))
    keys = [Key(0, crouched(body)), Key(0.7, low(0.106, 0.11)), Key(1.5, low(0.102, 0.106))]
    t, side = 1.5, 1
    for d in (0.24, 0.22, 0.2, 0.18, 0.17, 0.16, 0.16, 0.16):
        t += d
        keys.append(Key(t, low(0.109, 0.104, sway=side, y=0.004)))
        side = -side
    keys += [Key(t + 0.2, low(0.104, 0.104, y=0.006)), Key(t + 0.45, low(0.1, 0.107, y=0.016))]

    def tread(p, t):
        # The hind feet knead the floor in time with the rocking; the tip of the tail flicks.
        for k, b in enumerate(body.tail[4:]):
            p.aim[b] = unit(p.aim[b] + np.array((0.3 * (k + 1) / 4 * math.sin(7.5 * t - k * 0.7), 0, 0)))
    return Clip(act(body, keys, tread, tail_lag=0.0), False, 'stand')


def catch(body):
    # The end of the pounce: both front paws down on the toy and her nose after them; it is patted by one paw and the
    # other, looked at with her head on one side, and batted away. `bat`: when it flies, in seconds.
    tail = tail_shape(-30, 60, sway=24)
    toy = -0.2

    def over(z=0.1, hips=0.135, look=(-34, 0, 0), neck=(-30, -8), l=(0, 0, 0), r=(0, 0, 0), y=-0.012, sway=0):
        # l, r: each front paw off its place on the toy (out to her left, ahead, up).
        p = down(body, hips, z, y=y, look=look, neck=neck, tail=tail, front=0.0, rear=-0.012, flat=False, sway=(sway * 0.01, sway * 4))
        for s, (dx, dy, dz) in zip(SIDES, (l, r)):
            g = 1 if s == 'L' else -1
            p.legs['front.' + s] = paw_at(body, 'front.' + s, y=toy - dy, z=dz, meta=-42 if dz < 0.02 else -58, toe=36 if dz < 0.02 else 20, pole=(g * 0.2, 1, 0.1))
            p.legs['front.' + s]['foot'][0] = g * 0.019 + dx
        return p
    keys = [Key(0, figure(body, tail=tail)), Key(0.22, over(0.128, 0.15, (-26, 0, 0), l=(0, 0, 0.01), r=(0, 0, 0.01))),
            Key(0.6, over(0.105, neck=(-42, -14))), Key(1.0, over(0.105, look=(-40, 6, 12), neck=(-44, -14)))]
    t = 1.0
    for side in (1, -1, 1):
        # A pat: the paw up over the toy and down on its side.
        lift, hit = (side * 0.012, 0.01, 0.05), (side * -0.004, 0.002, 0.012)
        a, b = ({'l': lift}, {'l': hit}) if side > 0 else ({'r': lift}, {'r': hit})
        leg = 'front.L' if side > 0 else 'front.R'
        tilt = (-32, -side * 8, side * 12)
        keys += [Key(t + 0.2, over(0.118, look=tilt, sway=-side, **a), up=(leg,)), Key(t + 0.31, over(0.112, look=tilt, sway=-side, **b), up=(leg,)), Key(t + 0.5, over(0.112, look=tilt))]
        t += 0.5
    t += 0.35
    keys += [Key(t, over(0.115, look=(-34, 0, -10))), Key(t + 0.22, over(0.125, look=(-30, -10, -12), sway=1, r=(-0.05, -0.02, 0.045)), up=('front.R',)),
             Key(t + 0.32, over(0.12, look=(-28, 4, -4), sway=1, r=(0.045, 0.02, 0.02)), up=('front.R',)), Key(t + 0.5, over(0.13, look=(-14, 14, 0), neck=(-20, -6), r=(0.03, 0.03, 0.035)), up=('front.R',)),
             Key(t + 0.95, figure(body, look=(-6, 8, 0), tail=tail)), Key(t + 1.2, figure(body, tail=tail))]
    return Clip(act(body, keys), False, 'stand', 'stand', bat=round(t + 0.28, 2))


def pick(body):
    # Her mouth down to something on the floor, and up again with it (or without it). `at`: the moment she has it.
    tail = tail_shape(-26, 26)

    def low(z, a=0.0):
        make = lambda a: figure(body, at=(0, -0.006, -0.03), hips=(-14, 0, 0), back=((-4, 0, 0), (-4, 0, 0), (-3, 0, 0)), look=(-22 - 0.4 * a, 0, 0), neck=(-a, -a * 0.25), tail=tail,
                                legs={**{'front.' + s: paw_at(body, 'front.' + s, x=0.004, dy=0.004, pole=(0, 1, 0.4)) for s in SIDES}, **{'rear.' + s: paw_at(body, 'rear.' + s, dy=-0.008) for s in SIDES}})
        return make(bisect(lambda a: z - body.pose(make(a))['mouth'][2, 3], 0, 75, its=9))
    keys = [Key(0, figure(body)), Key(0.45, low(0.05)), Key(0.65, low(0.027)), Key(0.85, low(0.027)), Key(1.15, low(0.07)), Key(1.55, figure(body, look=(6, 0, 0), neck=(6, 0))), Key(1.8, figure(body))]

    def part(p, t):
        p.turn('jaw', pitch=-19 * ease((t - 0.42) / 0.2) * ease((0.86 - t) / 0.16))
    return Clip(act(body, keys, part), False, 'stand', 'stand', take=0.75)


def tap(body):
    # Seated, something small in front of her: she looks at it, bends down till a paw reaches it and nudges it, she looks up
    # at you; again; and then it is swept over the edge and she leans to watch it land. `push`: the parts of it when her paw
    # moves it, its toes 1 to 4 mm over the desk.
    paw, stays = 'front.R', seated(body).legs['front.L']

    def out(dx, y, z, look, neck=(8, 2), tall=0.17, lean=2):
        p = seated(body, tall=tall, look=look, neck=neck, lean=lean)
        t = paw_at(body, paw, y=y, z=z, meta=-52, toe=30, pole=(-0.35, 1, -0.5))
        t['foot'][0] = dx
        p.legs[paw], p.legs['front.L'] = t, {k: v.copy() for k, v in stays.items()}
        return p
    at = (-34, -4, 0)
    you = (10, 0, 0)
    keys = [Key(0, sit_pose(body)), Key(0.5, seated(body, look=(-30, -2, 0), neck=(2, 0))), Key(0.95, seated(body, look=(-34, 0, 9), neck=(0, 0))),
            Key(1.35, out(-0.02, -0.112, 0.024, at, tall=0.166), up=(paw,)), Key(1.62, out(-0.018, -0.123, 0.001, at, tall=0.156), up=(paw,)), Key(1.95, out(-0.018, -0.139, 0.001, at, tall=0.154), up=(paw,)),
            Key(2.2, out(-0.018, -0.124, 0.02, at, tall=0.16), up=(paw,)), Key(2.6, out(-0.02, -0.115, 0.026, you), up=(paw,)), Key(3.3, out(-0.02, -0.115, 0.024, you), up=(paw,)),
            Key(3.72, out(-0.018, -0.137, 0.001, at, tall=0.154), up=(paw,)), Key(4.05, out(-0.018, -0.15, 0.001, at, tall=0.15), up=(paw,)),
            Key(4.3, out(-0.02, -0.132, 0.02, at, tall=0.158), up=(paw,)), Key(4.7, out(-0.02, -0.115, 0.026, you), up=(paw,)), Key(5.3, out(-0.02, -0.115, 0.026, (12, 0, 6)), up=(paw,)),
            Key(5.66, out(-0.017, -0.148, 0.001, at, tall=0.146), up=(paw,)), Key(5.95, out(-0.012, -0.188, 0.001, (-38, 0, 0), neck=(-4, -2), tall=0.132), up=(paw,)),
            Key(6.3, out(-0.018, -0.15, 0.024, (-46, 0, 0), neck=(-14, -6), tall=0.146), up=(paw,)), Key(6.9, seated(body, tall=0.17, look=(-50, 0, 8), neck=(-16, -6))), Key(7.6, seated(body, tall=0.17, look=(-50, 0, -6), neck=(-16, -6))),
            Key(8.2, seated(body, look=(8, 0, 0))), Key(8.7, seated(body, look=(8, 0, 0), lid=1)), Key(9.2, sit_pose(body))]

    def call(p, t):
        p.turn('jaw', pitch=-16 * ease((t - 8.3) / 0.12) * ease((8.8 - t) / 0.25))
    return Clip(act(body, keys, call), False, 'sit', push=[1.6, 2.0, 3.72, 4.1, 5.62, 6.0], you=[[2.3, 3.4], [4.4, 5.35], [7.9, 9.0]], call=8.3)


def petted(body):
    # Under my hand, on her feet: her tail goes straight up with a hook at its end, her weight goes slowly from side to
    # side and her front paws tread a little, never quite in time. What my hand does to her head, back and tail base is
    # laid over this in the page (petfeel.js). The middle goes round (`hold`).
    def on(k, lift=0.0, side=0.0, hook=70):
        # k: 1 the right front paw up, -1 the left.
        up_ = {} if not lift else {'front.' + ('R' if k > 0 else 'L'): paw_at(body, 'front.' + ('R' if k > 0 else 'L'), dy=-0.004, z=lift, meta=30, toe=24)}
        return figure(body, at=(side, 0.0, -0.009), hips=(-2, side * 150, side * 200), back=((0, -side * 100, 0), (0, -side * 50, -side * 100), (2, 0, -side * 100)), look=(2, 0, 0), neck=(4, 2), legs=up_, tail=tail_shape(74, 14, sway=8 * k, hook=hook))
    keys, t, start = [Key(0, figure(body)), Key(0.7, on(1, hook=40))], 0.7, None
    for k, beat, lift in ((1, 0.62, 0.016), (-1, 0.7, 0.013), (1, 0.82, 0.018), (-1, 0.66, 0.012), (1, 0.74, 0.014)):
        paw = 'front.' + ('R' if k > 0 else 'L')
        keys += [Key(t + beat * 0.5, on(k, lift, 0.006 * k, 62 + 10 * k), up=(paw,)), Key(t + beat, on(k, 0, 0.004 * k, 66))]
        t += beat
        start = start or t
    last = t
    keys += [Key(t + 0.5, on(1, hook=50)), Key(t + 1.3, figure(body))]
    return Clip(act(body, keys, tail_lag=0.25), False, 'stand', hold=[round(start, 2), round(last, 2)])


def hiss(body):
    # The fright: up on her toes with her back in an arch, tail straight up, ears flat, head low and turned to it, and
    # a step back.
    high = tail_shape(64, 34)

    def arch(k, look, dy=0.0, z=0.0):
        legs = {'front.' + s: paw_at(body, 'front.' + s, x=-0.004, dy=0.03 * k + dy, meta=8 * k, toe=-8 * k) for s in SIDES}
        legs.update({'rear.' + s: paw_at(body, 'rear.' + s, x=-0.002, dy=-0.045 * k + dy, meta=-6 * k, toe=6 * k) for s in SIDES})
        return figure(body, at=(0, -0.022 * k + dy, z * k), hips=(26 * k, 0, 0), back=((-26 * k, 0, 0), (-28 * k, 0, 0), (-10 * k, 0, 0)), look=look, neck=(-14 * k, 6 * k), legs=legs, tail=high if k > 0.5 else tail_shape(20, 40))
    keys = [Key(0, figure(body)), Key(0.16, arch(0.35, (-4, 0, 0), z=-0.03)), Key(0.42, arch(1, (-8, 0, 0))), Key(1.0, arch(1.0, (-10, 0, 4), 0.0), step={'rear.L': (0, 0.3), 'front.R': (0.25, 0.5), 'rear.R': (0.45, 0.75), 'front.L': (0.7, 1.0)}), Key(1.35, arch(0.94, (-6, 0, 0)))]

    def ears(p, t):
        k = ease(t / 0.2)
        p.turn('jaw', pitch=-28 * ease((t - 0.3) / 0.12) * ease((1.2 - t) / 0.15))
        for s, g in zip(SIDES, (1, -1)):
            p.turn('ear1.' + s, pitch=46 * k, roll=g * 24 * k)
    return Clip(act(body, keys, ears), False, 'stand')


def knead(body):
    # Treading the blanket before a nap: haunches down, one front paw pressed in while the other comes up, slowly, eyes
    # half shut, her shoulders going with it. The middle goes round (`hold`).
    beat = 0.72
    n = 4

    def tread(k, lid):
        # k: 1 the left paw pressing, -1 the right.
        p = seated(body, tall=0.156, reach=0.03, look=(-16, -k * 2, 0), neck=(-4, -2), lean=k * 3, lid=lid)
        for s in SIDES:
            g = 1 if s == 'L' else -1
            down_ = g * k > 0
            f = p.legs['front.' + s]
            p.legs['front.' + s] = dict(paw_at(body, 'front.' + s, x=-0.002, y=f['foot'][1] - (0.014 if down_ else 0.0), z=0.0 if down_ else 0.026, meta=0 if down_ else 34, toe=0 if down_ else 26))
            p.turns['shoulder.' + s] = turn(pitch=-10 if down_ else 14)
        return p
    keys = [Key(0, sit_pose(body)), Key(0.6, seated(body, tall=0.156, reach=0.03, look=(-16, 0, 0), neck=(-4, -2), lid=0))]
    t = 0.6
    for i in range(2 * n + 1):
        t += beat
        k = 1 if i % 2 == 0 else -1
        keys.append(Key(t, tread(k, 1), up=('front.R' if k > 0 else 'front.L',)))
    a, b = 0.6 + beat, t
    keys += [Key(t + 0.6, seated(body, tall=0.156, reach=0.03, look=(-10, 0, 0), neck=(-4, -2), lid=1)), Key(t + 1.2, sit_pose(body))]
    return Clip(act(body, keys), False, 'sit', hold=[round(a, 2), round(b, 2)])


def fish(body):
    # Lying along the lid of the fish tank with the edge at her right: she looks over it, follows one with her head, puts
    # a paw down over the edge and pats the glass, and watches again. `hold`: the watching; `taps`: her toes on the glass.
    paw = 'front.R'
    edge = 0.066

    def watch(yaw, pitch, neck=(-16, -8), lean=4, aside=3):
        return laid(body, look=(pitch, -yaw, -8), neck=neck, lean=-lean, aside=-aside)

    def reach(x, z, yaw, pitch, on=False):
        # `on`: her toes in under the lid's rim and on the glass.
        p = watch(yaw, pitch, neck=(-20, -10), lean=18 if z < 0 else 10, aside=24 if z < 0 else 10)
        s = body.pose(p)['arm.R'][:3, 3]
        p.legs[paw] = {'foot': np.array((-x, s[1] - 0.03, z)), 'meta': unit((0.6 if on else 0.1, -0.2, -1)), 'toe': unit((1, -0.2, -0.5) if on else (0.25, -0.3, -1)), 'pole': np.array((-3.0, 0.2, 0.2) if z < 0 else (-1.6, 0.4, 1.0)), 'hang': True}
        # What is over the lid rests on it.
        for _ in range(2):
            V = body.skinned(p)[1]
            body.shift(p, -V[(V[:, 0] > -edge) & ~body.limb[paw], 2].min(), False)
        return p
    out, on = edge + 0.034, edge + 0.0002
    keys = [Key(0, lie_pose(body)), Key(0.7, watch(50, -30)), Key(1.5, watch(64, -44)), Key(2.4, watch(44, -46)), Key(3.4, watch(70, -40)), Key(4.2, watch(56, -44)), Key(5.0, watch(64, -44)),
            Key(5.45, reach(edge + 0.01, 0.04, 62, -44), up=(paw,)), Key(5.75, reach(out + 0.008, -0.03, 62, -48), up=(paw,)), Key(6.08, reach(out, -0.105, 62, -50), up=(paw,)),
            Key(6.22, reach(on, -0.108, 62, -50, True), up=(paw,)), Key(6.45, reach(out, -0.1, 62, -50), up=(paw,)), Key(6.57, reach(on, -0.108, 62, -50, True), up=(paw,)),
            Key(6.85, reach(out, -0.1, 60, -48), up=(paw,)), Key(7.6, reach(out, -0.105, 74, -46), up=(paw,)), Key(7.72, reach(on, -0.108, 74, -46, True), up=(paw,)), Key(7.95, reach(out, -0.09, 70, -44), up=(paw,)),
            Key(8.25, reach(out + 0.008, -0.03, 64, -42), up=(paw,)), Key(8.55, reach(edge + 0.01, 0.04, 60, -40), up=(paw,)), Key(9.0, watch(60, -40)), Key(9.9, watch(46, -44)), Key(10.6, watch(20, -10)), Key(11.2, lie_pose(body))]
    return Clip(act(body, keys, ground=False), False, 'lie', hold=[1.5, 5.0], taps=[6.22, 6.57, 7.72], hang=paw)


def maow(body):
    # At the window, birds outside: she goes still, her head low and forward and her eyes on them, her jaw chatters in two
    # short bursts, the end of her tail twitches, and then she calls once. `call`: the meow.
    def stare(more=0.0, yaw=0.0):
        return seated(body, tall=0.17, reach=0.03, look=(-3 - more, yaw, 0), neck=(-12 - more, -10))
    keys = [Key(0, sit_pose(body)), Key(0.4, seated(body, look=(6, 6, 0), neck=(12, 2))), Key(1.0, stare(0, 4)), Key(1.5, stare(2, 4)), Key(3.9, stare(4, 3)), Key(4.3, stare(1, 2)),
            Key(4.62, seated(body, tall=0.174, reach=0.022, look=(13, 2, 4), neck=(2, -2), lid=0.35)), Key(5.0, seated(body, tall=0.176, reach=0.018, look=(17, 2, 5), neck=(5, 2), lid=0.5)), Key(5.5, stare(0, 0)), Key(6.5, stare(1, -7)), Key(7.2, sit_pose(body))]
    # The beats of her jaw: when each opens it, and how far (degrees). Quick, never even.
    beats = [(1.62, 5), (1.75, 8), (1.87, 6), (2.0, 9), (2.11, 5), (2.24, 7), (2.38, 4), (3.02, 6), (3.13, 9), (3.26, 7), (3.38, 8), (3.52, 5), (3.63, 6)]
    twitch = [(0.7, 1.0), (1.3, 0.6), (1.75, 1.0), (2.2, 0.7), (2.65, 1.0), (3.1, 0.8), (3.5, 1.0), (4.0, 0.5), (5.6, 0.8), (6.2, 1.0)]

    def call(p, t):
        jaw = sum(a * bump((t - b) / 0.085) for b, a in beats) + 20 * ease((t - 4.5) / 0.14) * ease((5.22 - t) / 0.34)
        p.turn('jaw', pitch=-jaw)
        # The whole head shakes a little with it, and her chin comes up with the call.
        if t < 4:
            p.turn('head', pitch=0.12 * jaw)
        k = ease((t - 0.3) / 0.4) * ease((6.9 - t) / 0.5)
        for s in SIDES:
            p.turn('ear1.' + s, pitch=-9 * k)
        w = sum(a * bump((t - b) / 0.3) * (1 if n % 2 else -1) for n, (b, a) in enumerate(twitch))
        for i, bone in enumerate(body.tail[-4:]):
            d = p.aim[bone]
            side = np.array((-d[1], d[0], 0.0))
            p.aim[bone] = unit(d + side * 0.55 * w * (i + 1) / 4 + np.array((0, 0, 0.22 * abs(w) * (i + 1) / 4)))
    return Clip(act(body, keys, call), False, 'sit', call=4.5)


CLIPS = {'sit': lambda body: Clip([(sit_pose(body), ALL)], True, 'sit'), 'stretch': stretch, 'groom': groom, 'treat': eat, 'creep': creep, 'crouch': lambda body: Clip([(crouched(body), ALL)], True, 'stand'), 'ready': ready, 'catch': catch, 'pick': pick,
         'tap': tap, 'petted': petted, 'hiss': hiss, 'knead': knead, 'fish': fish, 'maow': maow}


def clips(body):
    return {n: f(body) for n, f in CLIPS.items()}
