"""How he gets to the piano: from the end of its bench he steps in sideways between it and the keys, sits down on its edge, takes
it by both ends of its front and pulls it in under him, and brings his hands up over the edge onto the keys. Getting up is the
same way back (me.js). It is laid out in the page's axes round the place he ends up on (out to his left, up, ahead; room metres,
seconds), each foot on the floor where it was put down until it is lifted again, and played in straight lines."""
import math
from mathutils import Vector
from . import sitposes as S
from .sitposes import m, head, tip, through, two_bone, room, SCALE

LONG, EVERY = 3.46, 15
# The front edge of the bench as it stands and as he has pulled it in (blender/zones/grand.py), and when he pulls.
EDGE, PULL = (-0.311, -0.201), (2.14, 2.6)
# Where the page has him while he does it, his hips, and how far he leans ahead of how he stands or sits.
ROOT = ((0, -0.74, -0.295), (0.46, -0.62, -0.15), (0.79, -0.46, -0.125), (1.08, -0.27, -0.12), (1.6, 0, -0.12), (2.1, 0, -0.10), (2.8, 0, 0), (LONG, 0, 0))
HIPS = ((0.46, -0.62, 0.803, -0.215), (0.79, -0.47, 0.800, -0.20), (1.08, -0.28, 0.800, -0.205), (1.38, -0.09, 0.800, -0.21), (1.6, 0, 0.793, -0.21),
        (2.08, 0, 0.654, -0.41), (2.18, 0, 0.653, -0.41), (2.38, 0, 0.668, -0.355), (2.62, 0, 0.651, -0.30))
LEAN = ((0, 0), (1.35, 3), (1.83, 25), (2.13, 20), (2.43, 17), (2.78, 6), (LONG, 0))
SITS = ((0, 0), (1.38, 0), (2.18, 1), (LONG, 1))
# His steps, one foot down before the other goes: from when to when, and where the ankle goes (out, ahead).
STEPS = {'r': ((0, 0.46, -0.68, -0.13), (0.79, 1.08, -0.38, -0.09), (1.38, 1.70, -0.13, 0.02), (2.62, 2.90, -0.13, 0.12)),
         'l': ((0.46, 0.79, -0.20, -0.09), (1.08, 1.38, 0.13, 0.02), (2.32, 2.60, 0.13, 0.12))}
LIFT, STRAIGHT = 0.024, 0.03        # up before it goes, down after: so long it only rises or falls
# His hands: when they leave his sides, when they have the bench, when they let go, and the way from there to the keys.
FREE, HOLD, LET = 1.35, 2.06, 2.62
GRIP = dict(wrist=(0.335, 0.662, -0.085), palm=(-24, 4, 6), elbow=(1, -0.2, -0.2),
            fingers=((-0.2, 0.15, 0.2, 0), (0.12, 0.45, 0.3, 0), (0.14, 0.48, 0.32, 0), (0.16, 0.48, 0.32, 0), (0.18, 0.45, 0.3, 0)))
OVER = ((2.88, (0.290, 0.775, -0.225)), (3.10, (0.215, 0.888, -0.110)), (3.26, (0.175, 0.893, -0.035)))


def soft(t, a, b):
    k = min(1, max(0, (t - a) / (b - a)))
    return k * k * (3 - 2 * k)


def lerp(a, b, k):
    return tuple(lerp(p, q, k) if isinstance(p, tuple) else p + (q - p) * k for p, q in zip(a, b))


def col(rows, i, t):
    return through([(r[0], r[i]) for r in rows], t)


def pulled(t):
    return soft(t, *PULL)


def way(arm, stand, sat, rest):
    """[(pose, seconds, (out, ahead) of the place the page has him, how far the bench is in)], standing and sat included."""
    ends = []
    for pose in (stand, sat):
        S.apply(arm, pose)
        ends.append(({s: head(arm, f'foot_{s}') for s in 'lr'}, {s: S.knee_way(arm, s) for s in 'lr'}, head(arm, 'pelvis'),
                     {b: S._pb(arm, b).matrix.to_quaternion() for s in 'lr' for b in (f'foot_{s}', f'ball_{s}')}))
    (ankle, knee, hip, shoe), (ankle1, knee1, hip1, shoe1) = ends
    low = ankle1['l'].z * SCALE
    page = lambda v: (v.x * SCALE, v.z * SCALE, -v.y * SCALE)
    first, last = page(hip), page(hip1)
    hips = [(0, ROOT[0][1] + first[0], first[1], ROOT[0][2] + first[2]), *HIPS, (LONG, *last)]
    held = {n: v for n, v in stand.items() if S.is_arm(n)}
    out, count = [(stand, 0, ROOT[0][1:], 0)], round(LONG * EVERY)
    for n in range(1, count):
        t = n * LONG / count
        root, k = (col(ROOT, 1, t), col(ROOT, 2, t)), col(SITS, 1, t)
        S.apply(arm, {**S.mixed(stand, sat, k), **held})
        at = lambda x, y, z: room(m(x - root[0]), m(y), m(z - root[1]))
        pel = S._pb(arm, 'pelvis')
        M = pel.matrix.copy()
        M.translation = at(*(col(hips, i, t) for i in (1, 2, 3)))
        pel.matrix = M
        S._update()
        lean = col(LEAN, 1, t)
        for bone, part in (('pelvis', 0.55), ('spine_02', 0.45), ('neck_01', -0.55)):
            tip(arm, bone, lean * part)
        for s in 'lr':
            x, y, z = page(ankle[s])
            place, turn, up = (x + ROOT[0][1], z + ROOT[0][2]), 0, 0
            for i, (a, b, *to) in enumerate(STEPS[s]):
                go = soft(t, a + STRAIGHT, b - STRAIGHT)
                place = lerp(place, tuple(to), go)
                y += (low - y) * go
                turn += go if i == 0 else 0
                up += LIFT * (0.5 if a > PULL[0] else 1) * math.sin(math.pi * soft(t, a, b)) ** 0.5
            two_bone(arm, f'thigh_{s}', f'calf_{s}', at(place[0], y + up, place[1]), knee[s].lerp(knee1[s], max(turn, k)))
            for bone in (f'foot_{s}', f'ball_{s}'):
                R = shoe[bone].slerp(shoe1[bone], turn).to_matrix().to_4x4()
                R.translation = S._pb(arm, bone).matrix.translation
                S._pb(arm, bone).matrix = R
                S._update()
        body = S.capture(arm)
        if t > FREE:
            edge = EDGE[0] + (EDGE[1] - EDGE[0]) * pulled(t)
            for s in 'lr':
                grip = GRIP['wrist'][0], GRIP['wrist'][1], edge + GRIP['wrist'][2]
                wrist = tuple(through([(FREE, grip[i]), (LET, grip[i]), *((q, w[i]) for q, w in OVER), (LONG, rest[s]['wrist'][i])], t) for i in range(3)) if t > LET else grip
                go = soft(t, LET, LONG - 0.15)
                S.lay_arm(arm, s, wrist=(wrist[0] - (root[0] if s == 'l' else -root[0]), wrist[1], wrist[2] - root[1]), palm=lerp(GRIP['palm'], rest[s]['palm'], go),
                          elbow=lerp(GRIP['elbow'], rest[s].get('elbow', (0.9, -0.5, -0.4)), go), fore=rest[s].get('fore', 0) * go, under=rest[s].get('under', 0) * go,
                          fingers=lerp(GRIP['fingers'], tuple(map(tuple, rest[s]['fingers'])), go))
            laid = S.capture(arm)
            body = S.mixed(body, laid, soft(t, FREE, HOLD))
        out.append((body, t, root, pulled(t)))
    return [*out, (sat, LONG, (0, 0), 1)]
