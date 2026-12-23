# Jessi's own clips and numbers; what both pets share is in clips.py. Each clip is written as keys (takes.py): times in
# seconds, turns in degrees, lengths in metres.
import math
from clips import LEGS, Clip, bow, curl, lie, sit, sit_base, stand, tail_round, tail_wave
from takes import NECK, Take, bump, into, mouth, shake


def plume_tail_rest(p, body):
    pass


def plume_tail_gait(p, body, u, kind):
    tail_wave(p, body, u, amp_yaw={'walk': 5, 'trot': 4, 'run': 3}[kind], amp_pitch=2, lag=0.3)
    if kind == 'run':
        p.turn(body.tail[0], pitch=12)


def plume_tail_sit(p, body, pitch):
    p.turn(body.tail[0], pitch=-pitch * 0.75)


def plume_tail_lie(p, body):
    pass


def plume_tail_curl(p, body):
    tail_round(body, p, 0.054)


def plume_tail_side(p, body):
    p.turn(body.tail[0], pitch=55)


def plume_tail_bow(p, body):
    p.turn(body.tail[0], pitch=-18)


# Each gait: its longest stride (metres a full cycle carries her), the share of it a paw is planted, how high the paws
# lift, the sway of hips and chest, how far the shoulder blades swing, and how the body rises, rocks and flexes.
SPEC = dict(
    tail_rest=plume_tail_rest, tail_gait=plume_tail_gait, tail_sit=plume_tail_sit, tail_lie=plume_tail_lie,
    tail_curl=plume_tail_curl, tail_side=plume_tail_side, tail_bow=plume_tail_bow,
    gaits={'walk': dict(beta=0.62, stride=0.27, lift=0.026, sway=4.0, roll=2.5, bob=0.002, nod=1.5, scap=11.0),
           'trot': dict(beta=0.43, stride=0.4, lift=0.034, sway=2.5, roll=1.0, bob=0.006, nod=1.0, scap=12.0),
           'run': dict(beta=0.28, stride=0.6, lift=0.045, sway=0.0, flex=12.0, bob=0.012, pitch=6.0, scap=14.0)},
    neck={'walk': 0.0, 'trot': -3.0, 'run': -8.0},
    sit_pelvis=45.0, sit_chest=30.0, sit_out=0.012, sit_feet=-0.05, sit_reach=0.012, sit_neck=4.0,
    lie_out=0.02, lie_feet=-0.06, lie_belly=0.0,
    curl=dict(roll=88, bend={'spine1': 38, 'spine2': 38, 'chest': 34, 'neck1': 40, 'neck2': 40, 'head': 28},
              upright={'neck1': 12, 'neck2': 14, 'head': 14},
              front=dict(dy=0.03, dx=-0.016, lift=0.075, meta=80, toe=30), rear=dict(dy=-0.05, dx=-0.016, lift=0.06, meta=-70, toe=-10)),
    side_roll=88,
    elbow_r=0.017, paw_reach=0.075, eat_mouth=0.016)


FRONT, REAR = ('front.L', 'front.R'), ('rear.L', 'rear.R')


def wave(t0, t1, turns, amp, late=0.0):
    # `turns` swings between t0 and t1, coming in and dying away.
    def f(t):
        s = (t - t0) / (t1 - t0)
        return amp * math.sin(math.pi * s) ** 0.6 * math.sin(2 * math.pi * (turns * s - late)) if 0 < s < 1 else 0.0
    return f


def ring(a, b, turns, amp, late=0.0):
    # The same, going round and round in a middle that repeats: whole turns from a to b, nothing at either end.
    def f(t):
        return amp * (math.sin(2 * math.pi * (turns * (t - a) / (b - a) + late)) - math.sin(2 * math.pi * late)) if a <= t <= b else 0.0
    return f


def belly(body):
    # A belly rub. She ducks her head, folds down onto her elbows, tips over her left shoulder with her hips after it
    # and lies on her back, paws limp, wriggling and kicking a hind leg; then round onto her chest again, up, a shake.
    t, flat = Take(body, 8.0, stand(body)), lie(body)
    # Down: the head first, the elbows, then the haunches.
    t.go(0.1, 0.5, nod=-22, look=24, tilt=10, up=-0.03, pitch=-9)
    t.at(0.95, up=-0.105, pitch=-3, left=0.012, roll=10, twist=14, nod=-12, look=30, tilt=30, steady=1, round=14)
    t.step('front.R', 0.3, 0.62, flat).step('front.L', 0.42, 0.8, flat).step('rear.L', 0.6, 0.98, flat, 0.004).step('rear.R', 0.64, 1.02, flat, 0.004)
    # Over: the shoulder leads and the hips follow.
    t.go(0.6, 1.2, tail=20, uncurl=0.5).at(1.75, tail=0, uncurl=0.75).go(1.2, 1.9, sweep=30)
    t.at(1.3, roll=62, twist=38, left=0.05, up=-0.12, steady=0.5, nod=0, look=20, tilt=30, bend=10)
    t.at(1.75, roll=158, twist=12, left=0.115, up=-0.2, steady=0, nod=-6, look=0, tilt=0, round=6, bend=0, pitch=0)
    t.at(2.05, roll=168, twist=-4, left=0.12).at(2.3, roll=164, twist=0, left=0.118, nod=-10, look=12, tilt=6)
    t.swing('front.R', 1.05, 1.5, free=1, ahead=0.012, up=0.062, left=0.01, meta=78, toe=118, py=1, pz=-0.6)
    t.swing('front.L', 1.2, 1.65, free=1, ahead=0.012, up=0.062, left=0.012, meta=78, toe=118, py=1, pz=-0.6)
    for leg, on in (('rear.R', 1.1), ('rear.L', 1.28)):
        t.swing(leg, on, on + 0.55, free=1, ahead=0.03, up=0.05, left=0.03, meta=30, toe=52, px=1.0, py=-0.8, pz=0.4)
    # On her back: she wriggles from end to end, her eyes shut, and one hind leg kicks at the air.
    a, b = 2.3, 4.7
    t.add('bend', ring(a, b, 2, 13)).add('twist', ring(a, b, 2, 9, 0.12)).add('roll', ring(a, b, 2, 7, 0.3))
    t.add('look', ring(a, b, 1, -16)).add('tilt', ring(a, b, 2, 9, 0.2)).go(1.9, 2.3, wag=22, beat=3.75).go(2.1, 2.22, shut=1)
    t.go(1.8, 2.2, jaw=13, tongue=0.01).add('jaw', ring(a, b, 8, 3)).go(b, b + 0.15, tongue=0).go(b + 0.05, b + 0.3, jaw=0)
    kick = wave(a + 0.6, a + 1.8, 10, 1.0)
    t.add('rear.R:ahead', lambda x: 0.024 * kick(x)).add('rear.R:up', lambda x: -0.014 * kick(x)).add('rear.R:meta', lambda x: 18 * kick(x))
    for leg, late in (('front.L', 0.1), ('front.R', 0.35), ('rear.L', 0.6)):
        t.add(leg + ':ahead', ring(a, b, 2, 0.007, late)).add(leg + ':up', ring(a, b, 1, 0.007, late)).add(leg + ':left', ring(a, b, 2, 0.004, late + 0.2))
    # And up: the head and the shoulders come round first, she is on her chest, up in front, up behind, and shakes.
    t.go(b, b + 0.12, shut=0).go(b, 4.95, roll=150, twist=-14, look=10, steady=0.1, up=-0.2, wag=0, round=6, left=0.11, nod=-8, tilt=4, uncurl=0.75, tail=0, sweep=30)
    t.at(5.35, roll=62, twist=-42, left=0.05, steady=0.8, nod=0, look=12, tilt=10, round=16, up=-0.12)
    t.at(5.75, roll=9, twist=-6, left=0.01, steady=1, nod=4, look=4, tilt=0, up=-0.105, pitch=0, uncurl=0.35, sweep=0)
    for leg, on in (('front.L', 5.35), ('front.R', 5.5), ('rear.L', 5.5), ('rear.R', 5.62)):
        t.stay(on - 0.42, leg)
        t.like(flat, on, [leg])
    t.at(6.1, up=-0.06, pitch=16, round=4, nod=6, roll=0, twist=0, left=0).end(6.1, 6.45, stand(body))
    t.step('front.R', 5.75, 6.0, stand(body)).step('front.L', 5.87, 6.12, stand(body))
    t.step('rear.L', 6.05, 6.4, stand(body), 0.004).step('rear.R', 6.1, 6.45, stand(body), 0.004)
    shake(t, 6.65, 7.65).at(8.0, up=0)
    return Clip(t.frames(lies=(1.2, 5.6)), hold=[a, b])


def lean(body):
    # Being stroked, sitting: her head comes up into the hand, she leans her weight in, rubs one cheek and then the other
    # with her eyes shut, and asks for more with a paw.
    t = Take(body, 5.4, sit(body, body.bend))
    a, b = 1.1, 3.5
    t.go(0.1, 0.55, nod=16, tilt=-6, chest=4).at(1.0, nod=10, tilt=-17, look=-9, twist=-9, left=-0.006, chest=3)
    t.go(0.6, 0.72, shut=1).go(0.2, 0.9, wag=15, beat=2.5)
    t.add('tilt', ring(a, b, 1, 17, 0.75)).add('look', ring(a, b, 1, 9, 0.7)).add('nod', ring(a, b, 2, 4)).add('twist', ring(a, b, 1, 6, 0.7)).add('left', ring(a, b, 1, 0.004, 0.7))
    t.go(b, b + 0.12, shut=0).go(b, b + 0.4, nod=14, tilt=6, look=0, twist=3, left=0.004)
    t.swing('front.R', 3.75, 4.05, ahead=0.05, up=0.055, meta=-55, toe=10).at(4.0, twist=5)
    t.add('front.R:up', wave(4.05, 4.6, 1.5, 0.014)).swing('front.R', 4.6, 4.9, ahead=0.0, up=0.0)
    t.like(sit(body, body.bend), 4.9, ['front.R']).end(4.55, 5.2, sit(body, body.bend)).at(5.4, up=t.last('up'))
    return Clip(t.frames(), at='sit', hold=[a, b])


def paw(body):
    # High five: her weight goes over to the left, the right paw comes up and presses into the hand, twice, and is set
    # down again.
    s = sit(body, body.bend)
    t = Take(body, 2.8, s)
    t.go(0.05, 0.4, twist=6, left=0.007, nod=2, tilt=6).at(0.75, nod=12, tilt=-8, chest=3)
    t.go(0.2, 0.8, wag=16, beat=3)
    t.swing('front.R', 0.28, 0.72, ahead=0.082, up=0.112, left=-0.004, meta=-150, toe=-84, py=0.6, pz=-1)
    t.add('front.R:up', wave(0.8, 1.7, 2, 0.012)).add('front.R:ahead', wave(0.8, 1.7, 2, 0.008, 0.2)).add('nod', wave(0.8, 1.7, 2, 3))
    t.swing('front.R', 1.75, 2.2, up=0.012, ahead=0.012, meta=-10, toe=0).like(s, 2.35, ['front.R'])
    t.end(1.85, 2.5, s).at(2.8, up=t.last('up'))
    return Clip(t.frames(), at='sit')


def smart(body):
    # Told to sit: up straight, a tap of each front paw, eyes on you, and still.
    s = sit(body, body.bend)
    t = Take(body, 2.6, s)
    t.go(0.0, 0.3, nod=18, chest=5, wag=20, beat=4)
    t.step('front.L', 0.25, 0.45, high=0.018).step('front.R', 0.45, 0.65, high=0.018)
    t.go(1.0, 1.25, tilt=-14).go(1.75, 2.0, tilt=0).end(2.0, 2.5, s).at(2.6, up=t.last('up'))
    return Clip(t.frames(), at='sit')


def dead(body):
    # Bang. She jolts, sways on stiff legs, keels over onto her side and lies there; an eye opens, the tail gives her
    # away, and she is up again.
    t, flat, up = Take(body, 5.6, stand(body)), lie(body), stand(body)
    t.at(0.03, up=0, nod=0).at(0.12, up=0.004, nod=14, pitch=2, round=-5).at(0.24, up=-0.012, nod=8, pitch=0, round=0)
    t.add('roll', wave(0.2, 0.95, 1.5, 5)).add('left', wave(0.2, 0.95, 1.5, -0.008)).add('tilt', wave(0.3, 1.0, 1.0, 9))
    # Over like a plank, the far legs leaving the floor last, a bounce, and everything goes slack.
    t.go(0.78, 1.18, roll=88, left=0.105, up=-0.2, steady=0, nod=-4, look=6, tilt=2).at(1.27, roll=81).at(1.36, roll=87).at(1.6, roll=89)
    t.go(0.95, 1.35, uncurl=0.8, tail=0).go(1.1, 1.24, shut=1).go(1.3, 1.6, nod=-10, look=0)
    for leg, on in (('front.R', 0.72), ('rear.R', 0.74), ('front.L', 0.72), ('rear.L', 0.76)):
        fore = leg in FRONT
        t.swing(leg, on, 1.12, free=1, ahead=0.012 if fore else -0.008, up=0.004, left=0.012 if leg.endswith('R') else 0)
        t.swing(leg, 1.25, 1.75, ahead=0.03 if fore else 0.012, up=0.028, meta=34, toe=52 if fore else 40, left=-0.008 if leg.endswith('R') else 0.0)
    t.go(1.7, 2.0, breath=2.5).go(1.3, 1.6, jaw=8).go(3.65, 3.85, jaw=0)
    # The peek, two thumps of the tail, and up over her chest.
    t.go(2.6, 2.72, peek=1).go(2.65, 2.9, look=8, tilt=-8).go(2.95, 3.05, wag=26, beat=3).go(3.6, 3.75, wag=0)
    t.go(3.7, 3.85, shut=0, peek=0).go(3.6, 3.9, breath=0)
    t.go(3.75, 4.1, roll=40, twist=-30, left=0.05, steady=0.8, nod=6, look=0, tilt=0, round=14, up=-0.12, uncurl=0.4)
    t.at(4.4, roll=4, twist=-3, left=0.005, up=-0.1, steady=1, nod=8, pitch=2)
    for leg, on in (('front.L', 4.02), ('front.R', 4.16), ('rear.L', 4.12), ('rear.R', 4.28)):
        t.stay(on - 0.36, leg)
        t.like(flat, on, [leg])
    t.at(4.7, up=-0.05, pitch=15, round=4, nod=10, roll=0, twist=0, left=0).end(4.7, 5.05, up)
    t.step('front.R', 4.36, 4.6, up).step('front.L', 4.47, 4.7, up).step('rear.L', 4.65, 4.98, up, 0.004).step('rear.R', 4.7, 5.03, up, 0.004)
    t.go(4.9, 5.05, wag=30, beat=4.5).go(5.3, 5.6, wag=0)
    return Clip(t.frames(lies=(1.1, 4.4)))


def roll(body):
    # Rolling right over: down, onto her left side, across her back, down on the other side and up, a body's width along.
    t, flat, up, far = Take(body, 4.4, stand(body)), lie(body), stand(body), 0.27
    t.go(0.05, 0.45, nod=-16, look=14, tilt=8, up=-0.03, pitch=-8).at(0.8, up=-0.105, pitch=-2, roll=8, twist=14, nod=-8, look=24, tilt=24, round=14, left=0.01)
    t.step('front.R', 0.22, 0.5, flat).step('front.L', 0.32, 0.64, flat).step('rear.L', 0.46, 0.8, flat, 0.004).step('rear.R', 0.5, 0.84, flat, 0.004)
    t.at(1.15, roll=70, twist=34, left=0.06, up=-0.14, steady=0.4, nod=0, look=14, tilt=16).go(0.6, 1.4, uncurl=0.85)
    t.at(1.6, roll=180, twist=16, left=0.14, up=-0.2, steady=0, nod=-10, look=0, tilt=0, round=10)
    t.at(2.05, roll=286, twist=14, left=0.22, up=-0.14, steady=0.35, nod=0, look=-10, tilt=0)
    t.at(2.5, roll=353, twist=6, left=0.265, up=-0.105, steady=1, nod=2, look=0, round=14, uncurl=0.35).go(1.4, 2.4, drift=far)
    for leg, on, down in (('front.R', 0.9, 2.2), ('front.L', 1.05, 2.42), ('rear.R', 1.0, 2.3), ('rear.L', 1.12, 2.5)):
        fore = leg in FRONT
        t.swing(leg, on, on + 0.38, free=1, ahead=0.014 if fore else 0.03, up=0.056 if fore else 0.045, left=0.008 if fore else 0.024, meta=70 if fore else 30, toe=105 if fore else 50, px=0 if fore else 1, pz=-0.6 if fore else 0.4)
        t.stay(down - 0.4, leg)
        t.like(flat, down, [leg])
    t.at(2.9, roll=360, twist=0, left=far, up=-0.06, pitch=15, round=4, nod=8).go(2.9, 3.25, up=0, pitch=0, round=0, nod=0, uncurl=0, tail=0)
    t.step('front.L', 2.6, 2.85, up).step('front.R', 2.7, 2.95, up).step('rear.R', 2.85, 3.2, up, 0.004).step('rear.L', 2.9, 3.25, up, 0.004)
    shake(t, 3.3, 4.1, amp=0.8).at(4.4, up=0)
    return Clip(t.frames(lies=(0.9, 2.5)), ends=[far, 0])


def beg(body):
    # Sitting up on her haunches: she rocks forward, pushes off and comes up, finds her balance and paddles with both
    # paws, please, please; then down again, one paw after the other.
    s = sit(body, body.bend)
    t = Take(body, 4.2, s)
    a, b = 1.0, 3.0
    still = {k: t.last(k) for k in ('spine1.p', 'spine2.p', 'chest.p', 'pitch')}
    t.at(0.02, pitch=still['pitch'], nod=t.last('nod')).at(0.2, pitch=still['pitch'] - 7, nod=-4, round=6)
    t.at(0.62, pitch=73, round=10, nod=10, ahead=t.last('ahead') + 0.012).at(0.8, pitch=66).at(1.0, pitch=69)
    t.go(0.2, 0.62, **{'spine1.p': 0, 'spine2.p': -2, 'chest.p': -2})
    t.swing(REAR, 0.2, 0.6, left=0.026)
    t.swing('front.R', 0.24, 0.56, free=1, ahead=0.052, up=0.062, left=-0.012, meta=36, toe=72, pz=-1).swing('front.L', 0.3, 0.64, free=1, ahead=0.052, up=0.062, left=-0.012, meta=36, toe=72, pz=-1)
    t.go(0.3, 0.8, wag=15, beat=3)
    for leg, late in (('front.R', 0.0), ('front.L', 0.06)):
        t.add(leg + ':up', ring(a, b, 4, 0.016, late)).add(leg + ':ahead', ring(a, b, 4, 0.010, late + 0.25)).add(leg + ':meta', ring(a, b, 4, 16, late + 0.1))
    t.add('pitch', ring(a, b, 2, 1.6)).add('roll', ring(a, b, 1, 2.2)).add('twist', ring(a, b, 1, -3.5, 0.1)).add('tilt', ring(a, b, 1, 11, 0.1)).add('nod', ring(a, b, 4, 1.5))
    t.stay(b, 'pitch', 'round', 'nod', 'ahead', 'spine1.p', 'spine2.p', 'chest.p', 'wag', 'beat')
    t.end(b, 3.55, s).at(3.6, pitch=still['pitch'] - 4).at(3.9, pitch=still['pitch'])
    for leg, on in (('front.R', 3.5), ('front.L', 3.6)):
        t.stay(b, leg)
        t.like(s, on, [leg])
    for leg in REAR:
        t.stay(b, leg)
        t.like(s, 3.5, [leg])
    t.at(4.2, up=t.last('up'))
    return Clip(t.frames(), at='sit', hold=[a, b])


def howl(body):
    # A howl: a breath, the head goes back and stays there while the note lasts, wavering a little, and comes down.
    s = sit(body, body.bend)
    t = Take(body, 3.0, s)
    a, b = 0.95, 1.95
    t.go(0.0, 0.3, nod=-8, chest=-3).at(0.75, nod=57, chest=8, tilt=-5, look=4).at(0.95, nod=54)
    t.go(0.5, 0.62, shut=1).add('nod', ring(a, b, 5, 1.1)).add('look', ring(a, b, 1, 5)).add('chest', ring(a, b, 1, -1.5, 0.25))
    t.go(0.45, 0.8, jaw=24).add('jaw', ring(a, b, 5, 1.5)).go(b, b + 0.35, jaw=0)
    t.go(b, 2.6, nod=6, chest=0, tilt=0, look=0).go(2.3, 2.42, shut=0).end(2.6, 2.95, s).at(3.0, up=t.last('up'))
    return Clip(t.frames(), at='sit', hold=[a, b])


# Her nose to the floor ahead of her front paws, and to a ball lying there.
REACH = dict(nod=-50, dip=45, pitch=-11, up=-0.01, round=6)
# Where between her teeth she holds the ball (creatures.js, HOLD).
HELD = (0, -0.012, 0.012)
BALL = dict(nod=-45, dip=41, pitch=-10, up=-0.008, round=6)


def treat(body):
    # A biscuit: the nose goes down to it, three sniffs, she takes it, chews with her head up, licks her lips.
    t = Take(body, 4.4, stand(body))
    t.at(0.22, nod=-24).at(0.6, **REACH).add('nod', wave(0.62, 1.2, 3, 5)).add('ahead', wave(0.62, 1.2, 1, 0.004))
    t.stay(1.35, *t.body_keys()).end(1.35, 1.8, stand(body)).at(1.8, nod=-14)
    t.add('nod', wave(1.8, 3.2, 5, 5)).add('tilt', wave(1.8, 3.2, 2.5, 9)).add('look', wave(1.8, 3.2, 2.5, 5, 0.2))
    t.go(1.1, 1.24, jaw=16).at(1.36, jaw=3).go(1.7, 1.8, jaw=8).add('jaw', wave(1.8, 3.2, 7, 5)).go(3.4, 3.5, jaw=9, tongue=0.011).at(3.62, tongue=0.0).go(3.6, 3.8, jaw=0)
    t.go(3.15, 3.45, nod=22).add('nod', wave(3.4, 3.8, 1, 5)).go(3.2, 3.5, wag=26, beat=4.5).go(3.95, 4.3, nod=0, wag=0)
    t.step('front.L', 0.12, 0.4, ahead=0.024).step('front.L', 1.45, 1.7, ahead=0.0)
    return Clip(t.frames())


def pickup(body):
    # Nose down to something on the floor, takes it, and the head comes up with a toss to seat it.
    t = Take(body, 1.15, stand(body))
    t.at(0.42, **BALL).at(0.5, nod=BALL['nod'] + 5).end(0.54, 0.86, stand(body)).at(0.86, nod=17).at(1.0, nod=6).at(1.15, nod=0)
    t.go(0.2, 0.42, jaw=32).at(0.54, jaw=24).add('tilt', wave(0.62, 1.1, 1, 7))
    t.step('front.R', 0.08, 0.34, ahead=0.024).step('front.R', 0.62, 0.86, ahead=0.0)
    return Clip(t.frames())


def drop(body):
    # Something set down at your feet: the head lowers, lets go, a nudge, and up to see what you say.
    t = Take(body, 1.4, stand(body))
    t.at(0.46, **BALL).at(0.6, nod=BALL['nod'] + 8).at(0.72, nod=BALL['nod'] - 2).end(0.74, 1.1, stand(body)).at(1.1, nod=20).at(1.4, nod=8)
    t.at(0, jaw=24).go(0.44, 0.52, jaw=34).go(0.56, 0.72, jaw=0)
    t.step('front.L', 0.1, 0.36, ahead=0.02).step('front.L', 0.8, 1.04, ahead=0.0)
    return Clip(t.frames())


def invite(body):
    # The play bow: she springs back a step from what lies at your feet and down onto her elbows, rump up, tail going,
    # wriggles, and springs up again.
    t, b, up, away = Take(body, 2.9, stand(body)), bow(body), stand(body), 0.1
    t.at(0.1, up=-0.012, pitch=5, nod=8).end(0.1, 0.5, b).at(0.5, tail=-6, ahead=t.last('ahead') - away)
    for leg, t0, t1, pose in (('front.R', 0.14, 0.42, b), ('front.L', 0.2, 0.5, b), ('rear.R', 0.12, 0.34, up), ('rear.L', 0.16, 0.38, up)):
        t.like(up, t0, [leg]).like(pose, t1, [leg]).leg(leg, t1, ahead=t.last(leg + ':ahead') - away)
        t.stay(t1, leg, until=2.05).add(leg + ':up', bump(t0, t1, 0.03 if leg in FRONT else 0.016))
    t.go(0.4, 0.6, wag=30, beat=5).add('yaw', wave(0.7, 2.0, 4, 7)).add('bend', wave(0.7, 2.0, 4, -10, 0.05)).add('left', wave(0.7, 2.0, 4, -0.012))
    t.go(0.3, 0.55, jaw=16).go(0.42, 0.62, tongue=0.013).add('jaw', wave(0.5, 2.7, 9, 3)).go(2.5, 2.7, tongue=0).go(2.6, 2.85, jaw=0)
    t.add('look', wave(0.7, 2.0, 2, 9)).add('tilt', wave(0.9, 1.9, 1, 14)).add('nod', wave(0.6, 1.0, 1, 5))
    t.end(2.05, 2.45, up).at(2.45, ahead=-away).at(2.3, pitch=5)
    t.step('front.L', 2.05, 2.32, high=0.028, ahead=-away).step('front.R', 2.1, 2.38, high=0.028, ahead=-away).go(2.5, 2.85, wag=0)
    for leg in FRONT:
        t.like(up, 2.4, [leg]).leg(leg, 2.4, ahead=-away)
    t.at(2.9, up=0)
    return Clip(t.frames(), ends=[0, -away])


def ready(body):
    # The ball leaves the hand: she drops her front, eyes up after it, and is gone.
    t = Take(body, 0.7, stand(body))
    t.go(0.03, 0.24, up=-0.03, pitch=-10, nod=26, round=4).go(0.24, 0.45, nod=16, up=-0.034, ahead=-0.012)
    t.step('front.L', 0.05, 0.24, ahead=0.03, high=0.02).step('front.R', 0.1, 0.3, ahead=0.03, high=0.02).go(0.0, 0.2, wag=24, beat=5)
    t.go(0.05, 0.2, jaw=12).end(0.45, 0.7, stand(body)).like(stand(body), 0.7, FRONT)
    return Clip(t.frames())


def worry(body):
    # The rope toy caught: a hard shake of it from side to side, her whole front in it.
    t = Take(body, 1.5, stand(body))
    t.go(0.02, 0.2, nod=-10, up=-0.014, pitch=-4, round=5)
    t.add('look', wave(0.15, 1.15, 5.5, 34)).add('tilt', wave(0.15, 1.15, 5.5, 13, 0.1)).add('bend', wave(0.15, 1.15, 5.5, 12, 0.08)).add('yaw', wave(0.15, 1.15, 5.5, -4, 0.12))
    t.go(1.1, 1.4, nod=0, up=0, pitch=0, round=0).at(1.5, up=0)
    return Clip(t.frames())


def stretch(body):
    # Waking: front paws out and rump up, a long pull through the back; then forward over her front legs, chin up, a
    # yawn, and a shake.
    t, b = Take(body, 4.6, stand(body)), bow(body)
    t.like(b, 0.95).at(0.95, tail=4, nod=4, round=-4)
    t.like(stand(body), 0.95, REAR).like(stand(body), 0.1, FRONT).like(b, 0.5, ['front.R']).like(b, 0.78, ['front.L'])
    t.add('front.R:up', bump(0.1, 0.5, 0.02)).add('front.L:up', bump(0.38, 0.78, 0.02))
    t.at(1.3, ahead=t.last('ahead') - 0.016, nod=-8, round=-12).go(1.0, 1.12, shut=1).go(0.95, 1.3, tail=-14).at(1.75, nod=-4)
    t.stay(1.8, *t.body_keys()).end(1.8, 2.25, stand(body))
    t.step('front.L', 1.85, 2.15, stand(body), 0.02).step('front.R', 1.95, 2.25, stand(body), 0.02)
    t.go(2.25, 2.6, jaw=30).go(2.95, 3.15, jaw=0)
    t.at(2.6, ahead=0.026, nod=30, round=-10, pitch=2, tail=10).at(3.0, ahead=0.03, nod=34, round=-12)
    t.go(3.0, 3.4, ahead=0, nod=0, round=0, pitch=0, tail=0).go(3.2, 3.32, shut=0)
    shake(t, 3.45, 4.25, amp=0.8).at(4.6, up=0)
    return Clip(t.frames())


def wag(body):
    # You are back: her whole body wags, the hips one way and the shoulders the other, on dancing feet.
    t = Take(body, 4.2, stand(body))
    a, b = 0.6, 3.1
    t.go(0.05, 0.5, nod=16, up=-0.012, round=5, wag=34, beat=4.8)
    t.add('yaw', ring(a, b, 5, 11)).add('bend', ring(a, b, 5, -22, 0.03)).add('left', ring(a, b, 5, 0.014)).add('roll', ring(a, b, 5, 3, 0.1))
    t.add('look', ring(a, b, 5, 7, 0.1)).add('nod', ring(a, b, 10, 3)).add('up', ring(a, b, 10, 0.003, 0.25))
    t.go(0.1, 0.4, jaw=16).go(0.25, 0.5, tongue=0.013).add('jaw', ring(a, b, 9, 3)).go(b + 0.3, b + 0.6, tongue=0).go(b + 0.45, b + 0.9, jaw=0)
    t.pace(0.35, b + 0.35, 2.4, beta=0.62, high=0.016)
    t.go(b, b + 0.5, up=0, round=0, nod=8, wag=20).go(b + 0.5, 4.1, nod=0, wag=0).at(4.2, up=0)
    return Clip(t.frames(), hold=[a, b])


def spin(body):
    # Round once to her left: the nose leads, the back bends after it, and she steps round quickly on all four.
    t = Take(body, 2.2, stand(body))
    t.go(0.0, 0.16, nod=8, look=-8, up=-0.006).at(0.45, look=0)
    t.at(0.14, yaw=0).at(0.55, yaw=55).at(1.4, yaw=300).at(1.8, yaw=360)
    # Her head is a little ahead of her chest all the way round.
    t.at(0.14, bend=0, steady=1).at(0.45, bend=46, steady=0, look=26, nod=-4, tilt=10).at(1.35, bend=46, steady=0, look=26, nod=-4, tilt=10).at(1.8, bend=0, steady=0, look=0, nod=10, tilt=0)
    t.at(0.5, up=-0.012, roll=5).at(1.3, up=-0.012, roll=5).at(1.8, up=0, roll=0).at(2.2, nod=0)
    t.at(0.4, sweep=0).at(0.8, sweep=30).at(1.3, sweep=30).at(1.9, sweep=0)
    t.orbit([(0, 0.075), (2.2, 0.075)]).pace(0.12, 1.82, 3.6, beta=0.5, high=0.026)
    return Clip(t.frames())


def tail(body):
    # Her own tail: a look back at it, a stare, and she is after it, round and round to her left; it gets away, she looks
    # for it over the other shoulder, once round that way, and stops, swaying, to sit down and shake her head.
    s = sit(body, body.bend)
    t = Take(body, 7.6, stand(body))
    t.go(0.1, 0.45, look=62, nod=-6, bend=18, tilt=12).add('sweep', wave(0.3, 1.0, 2, 40)).go(0.9, 1.05, up=-0.018, nod=-14, round=5)
    chase = dict(steady=0, look=52, nod=-26, tilt=16, bend=62, up=-0.022, roll=7, sweep=95)
    t.go(1.05, 1.35, **chase).at(1.05, yaw=0).at(1.4, yaw=60).at(2.9, yaw=640).at(3.3, yaw=720)
    t.go(2.95, 3.3, bend=10, look=0, nod=4, tilt=0, roll=0, sweep=0, up=-0.004, steady=1)
    t.go(3.4, 3.7, look=-62, bend=-18, nod=-8, tilt=-12).add('sweep', wave(3.5, 4.0, 1.5, 40))
    t.go(3.95, 4.2, **{k: -v if k in ('look', 'tilt', 'bend', 'roll', 'sweep') else v for k, v in chase.items()})
    t.at(3.95, yaw=720).at(4.25, yaw=665).at(4.95, yaw=415).at(5.3, yaw=360)
    t.go(4.95, 5.3, bend=0, look=0, nod=0, tilt=0, roll=0, sweep=0, up=0, steady=1)
    t.orbit([(0, 0.06), (3.3, 0.06), (3.9, -0.06), (7.6, -0.06)]).pace(1.05, 3.32, 3.7, beta=0.5, high=0.026).pace(3.95, 5.32, 3.6, beta=0.5, high=0.026, lands={'rear.R': 0.0, 'front.L': 0.06, 'rear.L': 0.5, 'front.R': 0.56})
    t.go(1.05, 1.3, jaw=8).add('jaw', wave(1.1, 3.2, 6, 6)).go(3.2, 3.4, jaw=0).go(3.95, 4.15, jaw=8).add('jaw', wave(4.0, 5.2, 4, 6)).go(5.2, 5.4, jaw=0)
    # Dizzy.
    t.add('left', wave(5.3, 6.1, 1.5, 0.014)).add('roll', wave(5.3, 6.1, 1.5, -6, 0.05)).add('tilt', wave(5.3, 6.3, 1.5, 12, 0.15))
    t.stay(5.9, *t.body_keys())
    t.like(s, 6.35).at(6.35, yaw=360)
    for leg in LEGS:
        t.keys.update({k: {q: v for q, v in d.items() if q != 6.35} for k, d in t.keys.items() if k.startswith(leg + ':')})
    t.step('rear.L', 5.95, 6.3, s, 0.006).step('rear.R', 6.0, 6.35, s, 0.006).step('front.L', 6.1, 6.32, s, 0.014).step('front.R', 6.2, 6.42, s, 0.014)
    shake(t, 6.55, 7.35, amp=0.7).at(7.6, up=t.last('up'))
    return Clip(t.frames(), to='sit')


def nest(body):
    # To bed: her nose down to the cushion she goes round once to her right, tries it with a paw, and lets herself down in
    # the middle of it, haunches first, rolling onto her left hip as her back curls; her head comes round to her hind
    # paws, the tail over her nose, and her eyes close.
    t, asleep = Take(body, 5.4, stand(body)), curl(body)
    t.go(0.0, 0.4, nod=-30, up=-0.012, pitch=-5, round=6).at(0.15, yaw=0, bend=0, steady=1).at(0.65, yaw=-50, bend=-44, steady=0, look=-20, nod=-26, tilt=-8)
    t.at(1.85, yaw=-318, bend=-44, steady=0, look=-20, nod=-26, tilt=-8).at(2.25, yaw=-360, bend=-14, steady=0, look=-8, nod=-30, tilt=0)
    t.orbit([(0, -0.035), (5.4, -0.035)]).pace(0.15, 2.27, 2.7, beta=0.56, high=0.022)
    t.go(0.3, 0.9, sweep=-25).at(1.8, sweep=-25).at(2.4, sweep=0)
    # Is it soft? Two presses, her weight behind the second.
    t.step('front.R', 2.36, 2.62, ahead=0.04, high=0.05).step('front.R', 2.7, 2.94, ahead=0.035, high=0.04)
    t.go(2.3, 2.5, left=0.012, ahead=-0.025).go(2.62, 2.7, chest=-3).at(2.78, chest=0).at(2.98, chest=-5, up=-0.018)
    # Down.
    down = lambda s: 3.0 + 1.25 * s
    t.at(3.0, yaw=-360, roll=0, twist=0, bend=-14, ahead=-0.025, pitch=-5)
    t.at(down(0.4), up=-0.06, left=0.03, ahead=-0.02, pitch=3, roll=12, bend=-40, chest=0, look=-24, nod=-30, tilt=0)
    t.at(down(0.8), up=-0.115, left=0.07, ahead=0.02, pitch=0, roll=54, bend=-22, look=-40, nod=-72, tilt=20)
    t.at(down(1.25), up=-0.10, left=0.101, ahead=0.067, roll=88, bend=0, round=0, look=-60, nod=-122, tilt=42)
    for s, v in (('spine1', -38), ('spine2', -38), ('chest', -34)):
        t.keys[s + '.p'].update({down(0.35): 0, down(0.8): v * 0.5, down(1.25): v})
    for leg, on in (('front.L', 0.25), ('front.R', 0.38)):
        t.swing(leg, down(on), down(on + 0.6), free=1, ahead=-0.03, left=-0.016, up=0.075, meta=80, toe=30, py=1, pz=-0.2)
    for leg, on in (('rear.R', 0.42), ('rear.L', 0.36)):
        t.swing(leg, down(on), down(on + 0.65), free=1, ahead=0.05, left=-0.016, up=0.06, meta=-70, toe=-10, py=-1, pz=0.6)
    t.go(down(0.2), down(0.9), uncurl=0.15).go(down(1.45), down(1.8), shut=1)
    return Clip(into(body, t.frames(), asleep, down(0.9), down(1.6), (down(0.45), down(1.75))), to='curl')


def over(body, t, keep=None):
    # Only what the head does, to lay over anything (see `over` in web/src/petmoves.js).
    keep = keep or [b for b, _ in NECK] + ['jaw', 'ear1.L', 'ear2.L', 'ear1.R', 'ear2.R']
    out = []
    for p, planted in t.frames():
        p.turns = {b: p.turns[b] for b in keep if b in p.turns}
        out.append((p, planted))
    return Clip(out, over=True)


def tilt(body):
    # What is that? The head goes over to one side, ears after it, and then to the other.
    t = Take(body, 1.9, stand(body))
    t.go(0.0, 0.24, tilt=27, nod=5, look=4).at(0.34, tilt=24).go(0.85, 1.1, tilt=-25, look=-4).at(1.2, tilt=-22).go(1.6, 1.88, tilt=0, nod=0, look=0)
    return over(body, t)


def bark(body):
    # One bark: the head jerks up and forward and drops back.
    t = Take(body, 0.42, stand(body))
    t.at(0.05, jaw=0).at(0.12, jaw=20).at(0.22, jaw=0)
    t.at(0.05, nod=-5).at(0.13, nod=17).at(0.24, nod=4).at(0.4, nod=0)
    return over(body, t)


def pant(body):
    # Out of breath: her mouth open and quick little breaths, the tongue out over her lip.
    t = Take(body, 3.0, stand(body))
    t.go(0.0, 0.25, jaw=16).go(0.12, 0.34, tongue=0.013).add('jaw', wave(0.2, 2.8, 12, 3)).add('tongue', wave(0.4, 2.6, 11, 0.0012, 0.1)).go(2.62, 2.8, tongue=0).go(2.7, 2.95, jaw=0)
    return over(body, t, ['jaw', 'tongue1', 'tongue2'])


def clips(body):
    # `mouth`: where something is as she takes it or lets go of it, [seconds in, ahead, up].
    out = {f.__name__: f(body) for f in (belly, lean, paw, smart, dead, roll, beg, howl, treat, pickup, drop, invite, ready, worry, stretch, wag, spin, tail, nest, tilt, bark, pant)}
    for name, t, held in (('pickup', 0.43, HELD), ('drop', 0.5, HELD), ('treat', 1.3, (0, 0, 0))):
        out[name].info['mouth'] = mouth(body, out[name], t, held)
    return out
