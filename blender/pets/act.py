# A move written as a few key poses, and the frames between them: each part of her eases through its keys on one smooth
# curve (no stop at every key), a planted paw holds its place until it steps, and the tail never goes under the floor.
import math
import numpy as np
from clips import FPS, LEGS, bump, ease, lids
from motion import SIDES, Pose, rx, turn, unit

BACK = ('spine1', 'spine2', 'chest')
TAIL_R = 0.011


def rot(v):
    # The turn about v by its length (radians).
    a = np.linalg.norm(v)
    if a < 1e-9:
        return np.eye(3)
    x, y, z = v / a
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def vec(R):
    # The vector whose turn R is.
    c = min(1.0, max(-1.0, (np.trace(R) - 1) / 2))
    a = math.acos(c)
    w = np.array((R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]))
    if a < 1e-6:
        return w / 2
    if a > math.pi - 1e-4:
        ax = np.sqrt(np.maximum((np.diag(R) + 1) / 2, 0))
        k = int(np.argmax(ax))
        ax = np.array([ax[k] if i == k else (R[k, i] + R[i, k]) / (4 * ax[k]) for i in range(3)])
        return unit(ax) * a
    return w * a / (2 * math.sin(a))


def paw_at(body, leg, x=0.0, y=None, dy=0.0, z=0.0, meta=0.0, toe=0.0, flat=False, pole=None):
    # A paw's ball at y (or its rest place moved dy back), x out from its rest place and z over it; the bones above it
    # tipped as in Body.planted, or `flat` along the floor (a hock or a forearm down).
    t = body.planted(leg, dy=dy, dx=x, meta=meta, toe=toe, lift=z, pole=pole)
    if y is not None:
        t['foot'][1] = y
    if flat:
        t['meta'], t['toe'] = unit((0, -1, -0.12)), unit((0, -1, -0.15))
    return t


def figure(body, at=(0, 0, 0), hips=(0, 0, 0), back=((0, 0, 0),) * 3, look=(0, 0, 0), neck=(0, 0), legs=None, tail=None, lid=0.0, blade=(0, 0)):
    # One pose from plain numbers, all in degrees as (pitch, yaw, roll) in her own axes: the hips and how far they are
    # moved, the bend of each part of the back, which way the face points in the room (`look`), how much more the neck
    # is raised under it, the paws (from `paw_at`) and the tail (a function laying it, or none for as it hangs).
    p = Pose()
    p.move['hips'] = np.asarray(at, float)
    p.turns['hips'] = turn(*hips)
    W = p.turns['hips']
    for b, a in zip(BACK, back):
        p.turns[b] = turn(*a)
        W = W @ p.turns[b]
    for s, a in zip(SIDES, blade):
        p.turns['shoulder.' + s] = turn(pitch=a)
    want = turn(*look)
    d = vec(W.T @ want)
    for b, share, more in (('neck1', 0.36, neck[0]), ('neck2', 0.3, neck[1])):
        p.turns[b] = rot(d * share) @ turn(pitch=more)
        W = W @ p.turns[b]
    p.turns['head'] = W.T @ want
    for leg in LEGS:
        p.legs[leg] = (legs or {}).get(leg) or body.planted(leg)
    lids(p, lid)
    if tail:
        tail(body, p)
    return p


def aimed(body, p):
    # The tail as directions in the room, whatever way it was laid.
    M = body.pose(p)
    for b in body.tail:
        p.aim[b] = M[b][:3, 1].copy()
        p.turns.pop(b, None)
    return p


def tail_clear(body, p, r=TAIL_R, floor=None):
    # The tail bent up where it would go under the floor.
    M = body.pose(p)
    at = M[body.tail[0]][:3, 3].copy()
    n = len(body.tail)
    for i, b in enumerate(body.tail):
        L, d = body.sk.length[b], unit(p.aim[b])
        low = r * (1.35 - 0.5 * i / n) if i < 2 else r
        if (at + d * L)[2] < low:
            z = min(0.95, max(-0.95, (low - at[2]) / L))
            flat = d[:2] / max(np.linalg.norm(d[:2]), 1e-6)
            d = np.array((*(flat * math.sqrt(1 - z * z)), z))
        p.aim[b] = d
        at = at + d * L
    return p


def touch(body, p, leg, push, at, gap=0.0005, most=0.02):
    # The raised paw moved along `push` until its skin just meets the skin round `at` (a point of her head in the room):
    # up to it, or back out of it.
    push = unit(push)
    for _ in range(4):
        M, V = body.skinned(p)
        H = V[body.headskin]
        H = H[np.linalg.norm(H - at, axis=1) < 0.03]
        K = V[body.paw[leg]]
        K = K[np.linalg.norm(K - at, axis=1) < 0.045]
        if not len(H) or not len(K):
            break
        # How far each point of the paw is from the head skin straight across from it, along the push.
        rel = K[:, None] - H[None]
        d = rel @ push
        side = np.linalg.norm(rel - d[..., None] * push, axis=2)
        off = np.where(side < 0.0025, -d, np.inf).min()
        if not np.isfinite(off) or abs(off - gap) < 4e-4:
            break
        p.legs[leg] = dict(p.legs[leg], foot=p.legs[leg]['foot'] + push * min(most, max(-most, off - gap)))
    return p


def tail_shape(rise, curve, sway=0.0, hook=0.0):
    # A tail held in the air: `rise` degrees over level at its root, bending up by `curve` in all along it, to her left
    # by `sway`, the last third by `hook` more.
    def lay(body, p):
        n = len(body.tail)
        for i, b in enumerate(body.tail):
            k = i / (n - 1)
            a = math.radians(rise + curve * k + hook * max(0.0, k - 0.6) / 0.4)
            s = math.radians(sway * k)
            p.aim[b] = np.array((math.sin(s) * math.cos(a), math.cos(s) * math.cos(a), math.sin(a)))
    return lay


def hermite(T, Y):
    # A smooth curve through the keys that never overshoots them (Fritsch and Carlson), flat at both ends.
    T, Y = np.asarray(T, float), np.asarray(Y, float)
    n = len(T)
    h = np.diff(T)[:, None]
    d = np.diff(Y, axis=0) / h
    m = np.zeros_like(Y)
    for i in range(1, n - 1):
        same = d[i - 1] * d[i] > 0
        w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
        with np.errstate(divide='ignore', invalid='ignore'):
            m[i] = np.where(same, (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]), 0.0)

    def at(t):
        t = min(max(t, T[0]), T[-1])
        i = min(int(np.searchsorted(T, t, 'right')) - 1, n - 2)
        s = (t - T[i]) / h[i, 0]
        return Y[i] * (1 + 2 * s) * (1 - s) ** 2 + m[i] * h[i] * s * (1 - s) ** 2 + Y[i + 1] * s * s * (3 - 2 * s) + m[i + 1] * h[i] * s * s * (s - 1)
    return at


class Key:
    # A pose at t seconds; `up`: the paws off the floor in it (a leg with `hang` may go over an edge, under the floor); `step`: for a paw that changes place on the way here, the
    # part of that way (0 to 1) in which it steps.
    def __init__(self, t, pose, up=(), step=None):
        self.t, self.pose, self.up, self.step = t, pose, set(up), step or {}


LIMB = ('foot', 'meta', 'toe', 'pole', 'across')
LAG = {'neck1': 0.03, 'neck2': 0.05, 'head': 0.07}
ORDER = {'rear.L': (0.0, 0.45), 'front.L': (0.2, 0.62), 'rear.R': (0.38, 0.8), 'front.R': (0.55, 1.0)}


def act(body, keys, extra=None, lag=0.0, tail_lag=0.12, ground=True):
    # Frames from the first key to the last. `extra(p, t)` adds what goes on over the keys (licks, a wiggle, breath);
    # `lag`: how many times the usual her head follows her body late.
    T = [k.t for k in keys]
    P = [aimed(body, k.pose) for k in keys]
    bones = sorted({b for p in P for b in p.turns})
    turns = {b: hermite(T, [vec(p.turns.get(b, np.eye(3))) for p in P]) for b in bones}
    move = hermite(T, [p.move['hips'] for p in P])
    lid = {b: hermite(T, [vec(p.local.get(b, np.eye(3))) for p in P]) for b in ('lid.L', 'lid.R')}
    tail = [hermite(T, [p.aim[b] for p in P]) for b in body.tail]
    feet = {l: {k: hermite(T, [p.legs[l].get(k, (1.0, 0, 0)) for p in P]) for k in LIMB if any(k in p.legs[l] for p in P)} for l in LEGS}
    out = []
    for f in range(int(round(T[-1] * FPS)) + 1):
        t = f / FPS
        p = Pose()
        for b in bones:
            p.turns[b] = rot(turns[b](t - LAG.get(b, 0.0) * lag))
        p.move['hips'] = move(t)
        for b, c in lid.items():
            p.local[b] = rot(c(t))
        n = len(body.tail)
        for i, b in enumerate(body.tail):
            p.aim[b] = unit(tail[i](t - tail_lag * i / n))
        i = min(int(np.searchsorted(T, t, 'right')) - 1, len(T) - 2)
        s = (t - T[i]) / (T[i + 1] - T[i])
        planted = {}
        for l in LEGS:
            a, b = P[i].legs[l]['foot'], P[i + 1].legs[l]['foot']
            ua, ub, far = l in keys[i].up, l in keys[i + 1].up, np.linalg.norm((b - a)[:2])
            q = {k: c(t) for k, c in feet[l].items()}
            if ua and ub:
                planted[l] = False
            elif not ua and not ub and far < 0.004:
                q['foot'] = a + (b - a) * ease(s)
                planted[l] = True
            else:
                w0, w1 = keys[i + 1].step.get(l, ORDER[l] if not ua and not ub else (0.0, 1.0))
                k = min(max((s - w0) / (w1 - w0), 0.0), 1.0)
                q['foot'] = a + (b - a) * ease(k)
                if not ua and not ub:
                    q['foot'] = q['foot'] + np.array((0, 0, min(0.04, 0.014 + 0.16 * far) * bump(k)))
                    q['meta'] = rx(math.radians((40 if l.startswith('front') else 26) * bump(k))) @ unit(q['meta'])
                planted[l] = (k <= 0 and not ua) or (k >= 1 and not ub)
            p.legs[l] = dict(q, meta=unit(q['meta']), toe=unit(q['toe']))
            if 'hang' in P[i].legs[l] or 'hang' in P[i + 1].legs[l]:
                p.legs[l]['hang'] = True
        if extra:
            extra(p, t)
        out.append((p, planted))
    if ground:
        for p, planted in out:
            settle(body, p, planted)
    return out


def settle(body, p, planted):
    # Paws on the floor, nothing of her under it, the tail last.
    body.plant(p, planted)
    _, V = body.skinned(p)
    low = V[~body.tailskin, 2].min()
    if low < -2e-4:
        body.shift(p, -low, False)
        body.plant(p, planted)
    r = TAIL_R
    for _ in range(3):
        tail_clear(body, p, r)
        low = body.skinned(p)[1][body.tailskin, 2].min()
        if low > -2e-4:
            break
        r -= low
    return p
