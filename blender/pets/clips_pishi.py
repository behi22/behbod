# Pishi's own clips and numbers; what both pets share is in clips.py.
import math
import numpy as np
from clips import FPS, Clip, follow, raised_paw, sit, tail_round, tail_wave, wrap_tail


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


def groom(body, bend, frames=FPS):
    # Sitting, washing: the right paw up at her mouth, licked twice a second, then wiped over the face.
    out = []
    for f in range(frames):
        u = f / frames
        p = sit(body, bend)
        lick = math.sin(4 * math.pi * u)
        p.turn('neck1', pitch=-16 + 4 * lick, yaw=-12)
        p.turn('head', pitch=-12 + 5 * lick, roll=-8)
        M = body.pose(p)
        mouth = M['mouth'][:3, 3]
        raised_paw(body, p, 'R', mouth + np.array((0.004, -0.012, -0.022 + 0.004 * lick)), (0.1, -0.3, 1), (0.1, 0.4, 1), (-0.3, 0.6, -1))
        out.append((p, {'rear.L': True, 'rear.R': True, 'front.L': True, 'front.R': False}))
    return out


# Each gait: its longest stride (metres a full cycle carries her), the share of it a paw is planted, how high the paws
# lift, the sway of hips and chest, how far the shoulder blades swing, and how the body rises, rocks and flexes.
SPEC = dict(
    tail_rest=cat_tail_rest, tail_gait=cat_tail_gait, tail_sit=cat_tail_sit, tail_lie=cat_tail_lie, tail_curl=cat_tail_curl,
    tail_side=cat_tail_side, tail_bow=cat_tail_bow,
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


def clips(body):
    return {'groom': Clip(groom(body, body.bend), True, 'sit')}
