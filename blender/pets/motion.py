# The residents' skeleton in numpy: forward kinematics from Blender's rest matrices, a two-bone IK for the legs, and
# the pose a clip asks for at a moment turned into each bone's local rotation. Axes are Blender's: x is the pet's left,
# -y forward, z up; a clip is authored in place (the page moves the pet).
import math
import numpy as np

LEGS = {'front': ('arm', 'forearm', 'wrist', 'paw'), 'rear': ('thigh', 'shin', 'hock', 'foot')}
SIDES = ('L', 'R')


def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def rad(d):
    return d * math.pi / 180


def turn(pitch=0.0, yaw=0.0, roll=0.0):
    # A turn in the body's axes, in degrees: pitch about x (positive lifts the front end, as the body faces -y), yaw
    # about z (positive turns to her left), roll about y (positive lays her on her left side).
    return rz(rad(yaw)) @ rx(-rad(pitch)) @ ry(rad(roll))


def unit(v):
    v = np.asarray(v, float)
    return v / max(np.linalg.norm(v), 1e-12)


def frame(y, lateral):
    # A bone's world rotation: its y along `y`, its x (the hinge) as close to `lateral` as it can be.
    y = unit(y)
    x = unit(lateral - np.dot(lateral, y) * y)
    return np.stack([x, y, np.cross(x, y)], 1)


def quat(R):
    # (w, x, y, z) of a rotation matrix.
    t = np.trace(R)
    if t > 0:
        s = math.sqrt(t + 1) * 2
        q = (0.25 * s, (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s)
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = math.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2
        q = ((R[2, 1] - R[1, 2]) / s, 0.25 * s, (R[0, 1] + R[1, 0]) / s, (R[0, 2] + R[2, 0]) / s)
    elif R[1, 1] > R[2, 2]:
        s = math.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2
        q = ((R[0, 2] - R[2, 0]) / s, (R[0, 1] + R[1, 0]) / s, 0.25 * s, (R[1, 2] + R[2, 1]) / s)
    else:
        s = math.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2
        q = ((R[1, 0] - R[0, 1]) / s, (R[0, 2] + R[2, 0]) / s, (R[1, 2] + R[2, 1]) / s, 0.25 * s)
    q = np.array(q)
    return q / np.linalg.norm(q)


def two_bone(S, W, a, b, pole):
    # The middle joint of a two-bone chain from S reaching W, bent toward `pole`; W is pulled in if out of reach.
    d = W - S
    L = np.linalg.norm(d)
    L = min(max(L, abs(a - b) + 1e-4), (a + b) * 0.9995)
    d = unit(d)
    W = S + d * L
    x = (a * a - b * b + L * L) / (2 * L)
    h = math.sqrt(max(a * a - x * x, 0.0))
    n = unit(pole - np.dot(pole, d) * d)
    return S + d * x + n * h, W


class Skeleton:
    def __init__(self, bones):
        # bones: [(name, parent, rest 4x4 in armature space, length)], parents first.
        self.names = [b[0] for b in bones]
        self.parent = {b[0]: b[1] for b in bones}
        self.rest = {b[0]: np.asarray(b[2], float) for b in bones}
        self.length = {b[0]: b[3] for b in bones}
        self.rel = {n: (np.linalg.inv(self.rest[p]) @ self.rest[n] if p else self.rest[n]) for n, p in self.parent.items()}

    def head(self, n):
        return self.rest[n][:3, 3].copy()

    def tail(self, n):
        return self.rest[n][:3, 3] + self.rest[n][:3, 1] * self.length[n]

    def pose(self, p):
        # p.turns: bone -> extra turn in the body's axes; p.move: bone -> offset (world, for root and hips);
        # p.aim: bone -> the direction it points (world), for the tail laid along a curve; p.legs: 'front.L' ... ->
        # {foot, meta, toe, pole}: where the paw's ball sits, the directions of the metacarpus (or metatarsus) and of
        # the toes, and which way the elbow (or stifle) bends.
        M, basis = {}, {}
        solved = {}
        for n in self.names:
            par = self.parent[n]
            base = (M[par] if par else np.eye(4)) @ self.rel[n]
            Rr = self.rest[n][:3, :3]
            if n in solved:
                R = base[:3, :3].T @ solved[n]
            elif n in p.local:
                R = p.local[n]
            elif n in p.aim:
                R = base[:3, :3].T @ frame(p.aim[n], base[:3, 0])
            else:
                R = Rr.T @ p.turns.get(n, np.eye(3)) @ Rr
            leg = self._leg_of(n)
            if leg and leg in p.legs and n == LEGS[leg.split('.')[0]][0] + '.' + leg[-1]:
                solved.update(self._solve(leg, base[:3, 3], p.legs[leg], M[par][:3, :3] @ self.rest[par][:3, :3].T))
                R = base[:3, :3].T @ solved[n]
            B = np.eye(4)
            B[:3, :3] = R
            if n in p.move:
                B[:3, 3] = base[:3, :3].T @ np.asarray(p.move[n], float)
            if n in p.slides:
                B[:3, 3] = Rr.T @ p.slides[n]
            basis[n] = B
            M[n] = base @ B
        return M, basis

    def _leg_of(self, n):
        for kind, chain in LEGS.items():
            for s in SIDES:
                if n in [c + '.' + s for c in chain]:
                    return kind + '.' + s
        return None

    def _solve(self, leg, S, t, carry):
        # carry: how the body above the leg has turned from rest; the leg's bones keep their x across the body.
        kind, s = leg.split('.')
        up, low, meta, toe = [c + '.' + s for c in LEGS[kind]]
        a, b, m = self.length[up], self.length[low], self.length[meta]
        lateral = carry @ np.array((1.0, 0, 0))
        foot = np.asarray(t['foot'], float)
        W = foot - unit(t['meta']) * m
        J, W2 = two_bone(S, W, a, b, np.asarray(t['pole'], float))
        # `across`: which way the paw's x points when it is turned over (a paw at her own face); the forearm takes half.
        turned = np.asarray(t.get('across', lateral), float)
        out = {up: frame(J - S, lateral), low: frame(W2 - J, unit(lateral) + unit(turned) if 'across' in t else lateral)}
        out[meta] = frame(foot - W2 if np.linalg.norm(W2 - W) > 1e-6 else t['meta'], turned)
        out[toe] = frame(t['toe'], turned)
        return out


class Pose:
    def __init__(self):
        # local: bone -> its own rotation, in its own axes (the lids, which close about their own x).
        # slides: bone -> how far it slid out of its place, in the body's axes at rest, carried along by its parent (the
        # tongue, out over the lip).
        self.turns, self.move, self.legs, self.aim, self.local, self.slides = {}, {}, {}, {}, {}, {}

    def turn(self, bone, **k):
        self.turns[bone] = turn(**k) @ self.turns.get(bone, np.eye(3))
        return self

    def slide(self, bone, ahead=0.0, up=0.0, left=0.0):
        self.slides[bone] = np.array((left, -ahead, up))
        return self
