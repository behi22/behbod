# Jessi's own clips and numbers; what both pets share is in clips.py.
import numpy as np
from motion import unit, SIDES
from clips import FPS, LEGS, HIND, Clip, held, sit_base, tail_round, tail_wave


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


def beg(body):
    # Sitting up on her haunches, front paws held up and loose at the wrists, looking up at you.
    sp = body.spec
    pitch = sp['beg_pitch']
    p = sit_base(body, 0.0, pelvis=pitch, front=False)
    p.turn('neck1', pitch=pitch * 0.25)
    M = body.pose(p)
    for s in SIDES:
        g = 1 if s == 'L' else -1
        S = M['arm.' + s][:3, 3]
        p.legs['front.' + s] = {'foot': S + np.array((-g * 0.008, -sp['beg_reach'], -sp['beg_drop'])),
                                'meta': unit((0, -0.35, -1)), 'toe': unit((0, -0.7, -1)), 'pole': np.array((g * 0.2, 0.3, -1))}
    sp['tail_sit'](p, body, pitch)
    return body.lift_clear(p)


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
    elbow_r=0.017, beg_pitch=62, beg_reach=0.045, beg_drop=0.03, paw_reach=0.075, eat_mouth=0.016)


def clips(body):
    return {'beg': Clip(held(beg(body), HIND), True, 'sit')}
