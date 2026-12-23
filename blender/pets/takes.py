# A longer move authored as keys: what each part of her does and when. The curves run smoothly through the keys, and every
# frame is then settled as a body would be: she lies on the floor instead of in it, her head and her tail rest on it, a
# planted paw stays put, and her ears hang and swing by their own weight. Used by clips_jessi.py; axes as in motion.py.
# All frames of a move are worked out together: an array's first index is the frame.
import math
import numpy as np
from motion import Pose, rx, unit, rad, SIDES
from clips import FPS, LEGS, bones_of

SPINE = ('spine1', 'spine2', 'chest')
NECK = (('neck1', 0.55), ('neck2', 0.25), ('head', 0.2))
SHARE = {'spine1': 0.4, 'spine2': 0.35, 'chest': 0.25}
LEG = ('left', 'ahead', 'up', 'meta', 'toe', 'free', 'px', 'py', 'pz')
BODY = ('left', 'ahead', 'up', 'yaw', 'pitch', 'roll', 'steady', 'round', 'bend', 'twist', 'chest', 'look', 'nod', 'tilt', 'dip',
        'tail', 'uncurl', 'sweep', 'wag', 'beat', 'shut', 'peek', 'jaw', 'tongue', 'breath', 'drift')
# How far each bone of her curled tail turns for it to lie straight out behind her.
STRAIGHT = (56, 44, 49, 42, 27)


# ---------- curves ----------
def curve(T, keys):
    # Through every key (time, value), level at each end and at each turning point, never past a key.
    keys = sorted(keys, key=lambda k: k[0])
    t, v = np.array([k[0] for k in keys], float), np.array([k[1] for k in keys], float)
    if len(t) == 1:
        return np.full(len(T), v[0])
    h, d = np.diff(t), np.diff(v) / np.maximum(np.diff(t), 1e-9)
    m = np.zeros(len(t))
    for i in range(1, len(t) - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    i = np.clip(np.searchsorted(t, T, 'right') - 1, 0, len(t) - 2)
    s = np.clip((T - t[i]) / np.maximum(h[i], 1e-9), 0, 1)
    return (v[i] * (1 + 2 * s) * (1 - s) ** 2 + m[i] * h[i] * s * (1 - s) ** 2
            + v[i + 1] * s * s * (3 - 2 * s) + m[i + 1] * h[i] * s * s * (s - 1))


def over(x, k):
    # A smooth curve that never dips under x.
    p = np.concatenate([np.repeat(x[:1], 2 * k), x, np.repeat(x[-1:], 2 * k)])
    most = np.max([p[i:len(p) - 2 * k + i] for i in range(2 * k + 1)], 0)
    w = np.hanning(2 * k + 3)[1:-1]
    return np.convolve(most, w / w.sum(), 'valid')


def bump(t0, t1, high):
    return lambda t: high * math.sin(math.pi * (t - t0) / (t1 - t0)) if t0 < t < t1 else 0.0


# ---------- turns, many at once ----------
def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def dot(a, b):
    return (a * b).sum(-1, keepdims=True)


def back(R):
    return np.swapaxes(R, -1, -2)


def by(R, v):
    return (R @ np.asarray(v, float)[..., None])[..., 0]


def about(w):
    # The turn about w by its length.
    a = np.linalg.norm(w, axis=-1)
    x, y, z = np.moveaxis(w / np.maximum(a, 1e-12)[..., None], -1, 0)
    o = np.zeros_like(x)
    K = np.stack([np.stack([o, -z, y], -1), np.stack([z, o, -x], -1), np.stack([-y, x, o], -1)], -2)
    return np.eye(3) + np.sin(a)[..., None, None] * K + (1 - np.cos(a))[..., None, None] * K @ K


def rotvec(R):
    a = np.minimum(np.arccos(np.clip((np.trace(R, axis1=-2, axis2=-1) - 1) / 2, -1, 1)), math.pi - 1e-3)
    v = np.stack([R[..., 2, 1] - R[..., 1, 2], R[..., 0, 2] - R[..., 2, 0], R[..., 1, 0] - R[..., 0, 1]], -1)
    return norm(v) * np.where(np.linalg.norm(v, axis=-1) < 1e-9, 0, a)[..., None]


def turned(pitch, yaw, roll):
    # motion.turn, for every frame.
    pitch, yaw, roll = np.broadcast_arrays(rad(pitch), rad(yaw), rad(roll))
    o = np.zeros_like(pitch)
    return about(np.stack([o, o, yaw], -1)) @ about(np.stack([-pitch, o, o], -1)) @ about(np.stack([o, roll, o], -1))


def angles(R):
    # The yaw, pitch and roll `turned` makes R of, in degrees.
    yaw, pitch, roll = (math.degrees(a) for a in (math.atan2(-R[0, 1], R[1, 1]), math.asin(max(-1, min(1, -R[2, 1]))), math.atan2(-R[2, 0], R[2, 2])))
    if abs(yaw) > 90 and abs(roll) > 90:
        # Nose down past straight down, not turned about.
        return yaw - math.copysign(180, yaw), math.copysign(180, pitch) - pitch, roll - math.copysign(180, roll)
    return yaw, pitch, roll


def onto(a, b):
    # The least turn that brings direction a onto b.
    c = np.cross(a, b)
    s = np.linalg.norm(c, axis=-1, keepdims=True)
    return about(np.where(s > 1e-8, c / np.maximum(s, 1e-12), 0) * np.arctan2(s, dot(a, b)))


def frames_of(y, lateral):
    # motion.frame, for every frame.
    y = norm(y)
    x = norm(lateral - dot(lateral, y) * y)
    return np.stack([x, y, np.cross(x, y)], -1)


def within(d, mid, most):
    # The direction d, no more than `most` degrees from `mid`.
    c = float(np.dot(d, mid))
    return d if c >= math.cos(rad(most)) else unit(mid * math.cos(rad(most)) + unit(d - mid * c) * math.sin(rad(most)))


class Few:
    # The skin read at the points of each bone that stick out furthest, which is where she can touch the floor.
    def __init__(self, body):
        rig, far = body.rig, []
        d = np.random.default_rng(1).normal(size=(300, 3))
        own = rig.idx[np.arange(len(rig.V)), rig.wt.argmax(1)]
        for b in np.unique(own):
            i = np.nonzero(own == b)[0]
            # Her ears are soft and flat: more of them.
            some = d if rig.names[b].startswith('ear') else d[:90]
            far.append(i[np.unique((rig.V[i, :3] @ some.T).argmax(0))])
        k = np.concatenate(far)
        self.names, self.inv, self.V, self.idx, self.wt = rig.names, rig.inv, rig.V[k, :3], rig.idx[k], rig.wt[k]
        self.trunk, self.tail = body.trunk[k], body.tailskin[k]
        self.paw = {l: body.paw[l][k] for l in LEGS}
        self.ear = rig.share(['ear1.L', 'ear2.L', 'ear1.R', 'ear2.R'])[k] > 0.3
        self.skull = body.headskin[k] & ~self.ear

    def skin(self, R, P):
        # Every point in every frame.
        A = np.stack([R[n] @ self.inv[i][:3, :3] for i, n in enumerate(self.names)], 1)
        t = np.stack([by(R[n], self.inv[i][:3, 3]) + P[n] for i, n in enumerate(self.names)], 1)
        out = np.zeros((len(t), len(self.V), 3))
        for k in range(4):
            b = self.idx[:, k]
            out += self.wt[None, :, k, None] * (np.einsum('fvij,vj->fvi', A[:, b], self.V) + t[:, b])
        return out


class Take:
    def __init__(self, body, secs, start):
        self.body, self.n = body, int(round(secs * FPS)) + 1
        if not hasattr(body, 'few'):
            body.few = Few(body)
        self.T = np.arange(self.n) / FPS
        self.keys, self.plus, self.steps = {}, {}, []
        self.like(start, 0.0)

    # ---------- keys ----------
    def at(self, t, **ch):
        # Channels, in degrees and metres: `left`, `ahead`, `up` where her hips are from where she stands; `yaw`, `pitch`,
        # `roll` of the hips; `round` bends the back down like a cat's, `bend` to her left, `twist` rolls the chest on
        # from the hips; `chest` lifts the chest alone. Her head: `nod` up, `look` to her left, `tilt` onto her left, as
        # the room sees it (`steady` 1) or from her chest (0); `dip` lowers the neck alone, for a nose to the floor.
        # Tail: `tail` down at its root, `uncurl` 0 to 1, `sweep` to her left, `wag` how far and `beat` how many a
        # second. `shut`: her eyes, `peek`: the right one open again. `jaw`: how far her mouth is open, `tongue`: how
        # far out over her lip it is, its tip hanging once it is over. `breath`: how deep. `drift`: how far to her left
        # the floor under her paws is by now (rolling over). A channel keeps its last value until its next key; go()
        # holds it until the move starts.
        for k, v in ch.items():
            self.keys.setdefault(k, {})[round(t, 4)] = v
        return self

    def go(self, t0, t1, **ch):
        # As they are until t0, then there by t1.
        self.stay(t0, *ch)
        return self.at(t1, **ch)

    def end(self, t0, t1, pose, *but):
        # Back into a clip's pose, all but the paws and the channels named.
        self.stay(t0, *self.body_keys())
        was = {k: dict(v) for k, v in self.keys.items() if ':' in k or k in but}
        self.like(pose, t1)
        self.keys.update(was)
        return self

    def swing(self, legs, t0, t1, **ch):
        # Paws in the air, or on their way there: as they are until t0, then there by t1.
        for leg in ([legs] if isinstance(legs, str) else legs):
            self.stay(t0, leg)
            self.leg(leg, t1, **ch)
        return self

    def leg(self, legs, t, **ch):
        # Paws: `left` (outward), `ahead` and `up` from where each stands; `meta` and `toe` turned back from how they
        # stand; `free` 0 set in the room, 1 carried by her body; px, py, pz which way the elbow or knee bends.
        for leg in ([legs] if isinstance(legs, str) else legs):
            for k, v in ch.items():
                self.keys.setdefault(leg + ':' + k, {})[round(t, 4)] = v
        return self

    def step(self, leg, t0, t1, pose=None, high=0.016, **to):
        # A paw picked up at t0 and set down at t1 somewhere else: where `pose` has it, or by the channels named.
        self.stay(t0, leg)
        if pose is not None:
            self.like(pose, t1, [leg])
        self.leg(leg, t1, up=0.0, free=0.0, **to)
        return self.add(leg + ':up', bump(t0, t1, high))

    def stay(self, t, *names, until=None):
        # The channels named keep the value they have at t: here, or all the way `until` then.
        for k, v in self.keys.items():
            if any(k == n or k.startswith(n + ':') for n in names):
                now = float(curve(np.array([t]), list(v.items()))[0])
                v[round(t, 4)] = now
                if until is not None:
                    v[round(until, 4)] = now
        return self

    def last(self, name):
        # The value of a channel's last key.
        return self.keys[name][max(self.keys[name])]

    def body_keys(self):
        # Every channel but the paws'.
        return [k for k in self.keys if ':' not in k]

    def add(self, name, fn):
        # On top of the keys: fn(t) for every frame.
        self.plus.setdefault(name, []).append(np.array([fn(t) for t in self.T], float))
        return self

    def read(self, name):
        k = self.keys.get(name)
        return sum(self.plus.get(name, ()), curve(self.T, list(k.items())) if k else np.zeros(self.n))

    def like(self, pose, t, only=None):
        # Keys at time t that give exactly this pose (a clip's own Pose); `only`: just these paws of it.
        b = self.body
        for leg in only or LEGS:
            L, q, side = b.leg[leg], pose.legs[leg], 1 if leg.endswith('.L') else -1
            d = q['foot'] - L['foot']
            gone = lambda v, rest: (math.degrees(math.atan2(v[2], v[1]) - math.atan2(rest[2], rest[1])) + 180) % 360 - 180
            self.leg(leg, t, left=side * d[0], ahead=-d[1], up=d[2] if d[2] > 0.004 else 0.0, meta=gone(q['meta'], L['meta']), toe=gone(q['toe'], L['toe']), free=0.0,
                     px=side * q['pole'][0], py=q['pole'][1], pz=q['pole'][2])
        if only:
            return self
        yaw, pitch, roll = angles(pose.turns.get('hips', np.eye(3)))
        mv = np.asarray(pose.move.get('hips', (0, 0, 0)), float)
        self.at(t, left=mv[0], ahead=-mv[1], up=mv[2], yaw=yaw, pitch=pitch, roll=roll, steady=1.0, round=0, bend=0, twist=0, chest=0, dip=0,
                tail=0, uncurl=0, sweep=0, wag=0, beat=3.0, shut=0, peek=0, jaw=0, tongue=0, breath=0, drift=0)
        for s in SPINE:
            y, p, r = angles(pose.turns.get(s, np.eye(3)))
            self.at(t, **{s + '.p': p, s + '.y': y, s + '.r': r})
        y, p, r = angles(b.pose(pose)['head'][:3, :3] @ b.sk.rest['head'][:3, :3].T)
        self.at(t, look=y, nod=p, tilt=r)
        for i, n in enumerate(b.tail):
            self.at(t, **{f'tail{i}': angles(pose.turns.get(n, np.eye(3)))[1]})
        return self

    def pace(self, t0, t1, rate, beta=0.52, high=0.022, lands=None):
        # On her feet between t0 and t1, `rate` strides a second: each paw comes down where her body will want it halfway
        # through the time it then stands, and the last step of each sets it square.
        self.steps.append((t0, t1, rate, beta, high, lands or {'rear.L': 0.0, 'front.R': 0.06, 'rear.R': 0.5, 'front.L': 0.56}))
        return self

    def orbit(self, wide):
        # Her middle goes the way her yaw says: ahead along a curve of radius `wide` (a channel's worth of keys, minus for
        # a turn to her right), and home again by the end.
        yaw, wide, arm = np.radians(self.read('yaw')), curve(self.T, wide), -self.body.sk.head('hips')[1]
        d = np.diff(yaw, prepend=yaw[:1]) * wide
        mid = np.cumsum(np.stack([np.sin(yaw) * d, np.cos(yaw) * d], 1), 0)
        gone = np.cumsum(np.abs(d))
        mid -= mid[-1] * (gone / max(gone[-1], 1e-9))[:, None]
        self.plus.setdefault('left', []).append(mid[:, 0] + np.sin(yaw) * arm)
        self.plus.setdefault('ahead', []).append(mid[:, 1] + (np.cos(yaw) - 1) * arm)
        return self

    def trodden(self, R, P, G):
        # Those steps, put into the paws' own channels: the floor's place (x, y) and heading of each, frame by frame.
        sk, T, n = self.body.sk, self.T, self.n
        for leg in LEGS:
            girdle, g = 'chest' if leg.startswith('front') else 'hips', G[leg]
            c = self.carry(R, girdle)
            yaw = np.unwrap(np.arctan2(c[:, 1, 0], c[:, 0, 0]))
            d, rest = self.body.leg[leg]['foot'] - sk.head(girdle), self.body.leg[leg]['foot']
            home = np.stack([P[girdle][:, 0] + np.cos(yaw) * d[0] - np.sin(yaw) * d[1] - rest[0], P[girdle][:, 1] + np.sin(yaw) * d[0] + np.cos(yaw) * d[1] - rest[1], yaw], 1)
            at = np.zeros((n, 3))
            up, fold = np.zeros(n), np.zeros(n)
            now = np.zeros(3)
            for t0, t1, rate, beta, high, lands in self.steps:
                k, off = 0, t0 + lands[leg] / rate
                while off + k / rate < t1:
                    a = off + k / rate
                    b, last = a + (1 - beta) / rate, a + 1 / rate >= t1
                    f = n - 1 if last else min(n - 1, int(round((b + beta / rate / 2) * FPS)))
                    to = home[f].copy()
                    s = np.clip((T - a) / (b - a), 0, 1)
                    at = np.where((T >= a)[:, None], now + (to - now) * (s * s * (3 - 2 * s))[:, None], at)
                    on = (T > a) & (T < b)
                    up += np.where(on, high * np.sin(np.pi * s), 0)
                    fold += np.where(on, np.sin(np.pi * np.minimum(1, s * 1.25)), 0)
                    now, k = to, k + 1
            g['x'], g['y'], g['turn'] = at.T
            g['up'] = g['up'] + up
            g['meta'] = g['meta'] + fold * (48 if girdle == 'chest' else 30)
            g['toe'] = g['toe'] + fold * (60 if girdle == 'chest' else 40)

    # ---------- solving ----------
    def carry(self, R, n):
        # How bone n has turned from rest.
        return R[n] @ self.body.sk.rest[n][:3, :3].T

    def placed(self, turns, move, paws=None):
        # Every bone's turn and place in every frame (motion.Skeleton.pose, for all of them): the body, then with `paws`
        # the legs to their paws.
        sk, R, P, legs = self.body.sk, {}, {}, {}
        for b in sk.names:
            leg, par = sk._leg_of(b), sk.parent[b]
            if leg and paws is None:
                continue
            rel, rest = sk.rel[b], sk.rest[b][:3, :3]
            Rp = R[par] if par else np.broadcast_to(np.eye(3), (self.n, 3, 3))
            P[b] = (P[par] if par else 0) + by(Rp, rel[:3, 3])
            if leg:
                if leg not in legs:
                    legs[leg] = self.reach(leg, P[b], self.carry(R, par), paws[leg])
                R[b] = legs[leg][b]
                continue
            R[b] = Rp @ rel[:3, :3] @ (rest.T @ turns[b] @ rest if b in turns else np.eye(3))
            if b == 'hips':
                P[b] = P[b] + move
        return R, P

    def reach(self, leg, S, carry, t):
        # A leg's four bones from its top at S, the paw where it should be, bent the way it should bend.
        sk = self.body.sk
        up, low, meta, toe = bones_of(leg)
        a, b = sk.length[up], sk.length[low]
        lat, d = by(carry, (1.0, 0, 0)), t['foot'] - t['meta'] * sk.length[meta] - S
        L, d = np.clip(np.linalg.norm(d, axis=-1, keepdims=True), abs(a - b) + 1e-4, (a + b) * 0.9995), norm(d)
        x = (a * a - b * b + L * L) / (2 * L)
        knee = S + d * x + norm(t['pole'] - dot(t['pole'], d) * d) * np.sqrt(np.maximum(a * a - x * x, 0))
        wrist = S + d * L
        return {up: frames_of(knee - S, lat), low: frames_of(wrist - knee, lat), meta: frames_of(t['foot'] - wrist, lat), toe: frames_of(t['toe'], lat)}

    def frames(self, touch=6, lies=None):
        # The frames as a clip wants them. `touch`: over how many frames she meets the floor. `lies`: from when to when she
        # lies on it, which holds her down where the lift for the deepest frame would leave the ones about it hanging.
        b, n, sk, few = self.body, self.n, self.body.sk, self.body.few
        C = {k: self.read(k) for k in BODY}
        S = {s + a: self.read(s + a) for s in SPINE for a in ('.p', '.y', '.r')}
        TL = [self.read(f'tail{i}') for i in range(len(b.tail))]
        G = {leg: {k: self.read(leg + ':' + k) for k in LEG} | {'x': np.zeros(n), 'y': np.zeros(n), 'turn': np.zeros(n)} for leg in LEGS}
        beat = 2 * math.pi * np.cumsum(C['beat']) / FPS
        sway = np.gradient(C['yaw'] + C['bend'], 1 / FPS)
        breath = C['breath'] * np.sin(2 * math.pi * 0.55 * self.T)
        root = b.tail[0]
        rise, lift, drop = np.zeros(n), {'neck1': np.zeros(n), root: np.zeros(n)}, {'rear': np.zeros(n), 'front': np.zeros(n)}
        wanted, o = turned(C['nod'], C['look'], C['tilt']), np.zeros(n)

        def whole():
            # The body's turns and where that puts it, then the legs.
            move = np.stack([C['left'], -C['ahead'], C['up'] + rise - drop['rear']], -1)
            W = {'hips': turned(C['pitch'], C['yaw'], C['roll'])}
            low = np.degrees(np.arcsin(np.clip((drop['front'] - drop['rear']) / b.span, -0.5, 0.5)))
            chest = W['hips']
            for s in SPINE:
                k = SHARE[s]
                pitch = S[s + '.p'] - k * C['round'] + breath * (1 if s == 'spine2' else -0.6) + (C['chest'] if s == 'chest' else -low * 0.5)
                W[s] = turned(pitch, S[s + '.y'] + k * C['bend'], S[s + '.r'] + k * C['twist'])
                chest = chest @ W[s]
            # Between a head held to the room and one that goes with her chest, by way of the turn between the two.
            w = rotvec(wanted @ about(rotvec(back(wanted) @ back(chest) @ wanted) * C['steady'][:, None]))
            for bone, k in NECK:
                W[bone] = about(w * k)
            W['neck1'] = turned(-C['dip'], o, o) @ W['neck1']
            W['head'] = back(W['neck1'] @ W['neck2']) @ about(w)
            W['jaw'] = turned(-C['jaw'], o, o)
            for j, bone in enumerate(b.tail):
                q = np.maximum(0, np.arange(n) - 1 - 2 * j)
                yaw = C['wag'][q] * np.sin(beat - 0.45 * j) - C['sweep'][q] / len(b.tail) - 0.02 * sway[q]
                W[bone] = turned(TL[j] + (C['tail'][q] if j == 0 else 0) + STRAIGHT[j] * C['uncurl'][q], yaw * (1.4 if j == 0 else 1), np.zeros(n))
            for bone, end in (('neck1', 'mouth'), (root, b.tail[-1])):
                if lift[bone].any():
                    # Turned up by that much, about the level line across the way it points from her body.
                    R, P = self.placed(W, move)
                    d, c = P[end] - P[bone], self.carry(R, sk.parent[bone])
                    up = about(norm(np.stack([d[:, 1], -d[:, 0], np.zeros(n)], -1)) * rad(lift[bone])[:, None])
                    W[bone] = back(c) @ up @ c @ W[bone]
            R, P = self.placed(W, move)
            paws = {}
            for leg in LEGS:
                g, L, side = G[leg], b.leg[leg], 1 if leg.endswith('.L') else -1
                girdle = 'chest' if leg.startswith('front') else 'hips'
                off = np.stack([side * g['left'], -g['ahead'], g['up']], -1)
                aims = [by(about(np.stack([rad(g[k]), o, o], -1)), L[k]) for k in ('meta', 'toe')] + [np.stack([side * g['px'], g['py'], g['pz']], -1)]
                w, c, z = np.clip(g['free'], 0, 1)[:, None], self.carry(R, girdle), about(np.stack([o, o, g['turn']], -1))
                foot = (L['foot'] + by(z, off) + np.stack([C['drift'] + g['x'], g['y'], o], -1)) * (1 - w) + (by(c, L['foot'] + off - sk.head(girdle)) + P[girdle]) * w
                aims = [norm(by(z, norm(v)) * (1 - w) + by(c, norm(v)) * w) for v in aims]
                paws[leg] = {'foot': foot, 'meta': aims[0], 'toe': aims[1], 'pole': aims[2]}
            return W, move, paws, self.placed(W, move, paws)

        if self.steps:
            self.trodden(*whole()[3], G)
        down = {leg: (G[leg]['free'] < 0.02) & (G[leg]['up'] < 5e-4) for leg in LEGS}
        # The hips and the chest come down where a planted leg would not reach.
        for _ in range(4):
            _, _, paws, (R, P) = whole()
            most = {k: np.zeros(n) for k in drop}
            for leg in LEGS:
                top, t, far = P[bones_of(leg)[0]], paws[leg], 0.985 * b.leg[leg]['reach']
                w = t['foot'] - t['meta'] * b.leg[leg]['m']
                h = np.minimum(np.hypot(w[:, 0] - top[:, 0], w[:, 1] - top[:, 1]), far * 0.99)
                kind = leg.split('.')[0]
                most[kind] = np.maximum(most[kind], np.where(down[leg], top[:, 2] - w[:, 2] - np.sqrt(far * far - h * h), 0))
            if max(m.max() for m in most.values()) < 3e-4:
                break
            for kind in drop:
                drop[kind] = drop[kind] + over(most[kind], 3)

        # Up out of the floor: her trunk rests on it, then her head and her tail, then what still goes under (an elbow, a
        # hock) lifts her, as the page would.
        def rested(mask, wide):
            nonlocal rise
            for k in range(4):
                low = np.where(mask, few.skin(*whole()[3])[:, :, 2], 1.0).min(1)
                if low.min() > -4e-4:
                    break
                rise = rise + over(np.maximum(0, 1e-4 - low), wide if k == 0 else 1)
        rested(few.trunk[None], touch)
        for bone, mask in (('neck1', few.skull), (root, few.tail)):
            for k in range(5):
                R, P = whole()[3]
                V = few.skin(R, P)[:, mask]
                i = V[:, :, 2].argmin(1)
                far = V[np.arange(n), i] - P[bone]
                short = np.degrees(np.maximum(0, 5e-4 - V[np.arange(n), i, 2]) / np.maximum(0.03, np.hypot(far[:, 0], far[:, 1])))
                if short.max() < 0.2:
                    break
                lift[bone] = lift[bone] + over(short, touch if k == 0 else 1)
        # A paw on its way over the floor is lifted clear of it.
        for _ in range(2):
            V = few.skin(*whole()[3])[:, :, 2]
            for leg, g in G.items():
                g['up'] = g['up'] + np.where(down[leg] | (g['free'] > 0.5), 0, np.maximum(0, 3e-4 - V[:, few.paw[leg]].min(1)))
        rested(~np.any([few.paw[l][None] & down[l][:, None] for l in LEGS], 0) & ~few.ear[None], 3)
        if lies:
            held = np.clip(np.minimum(self.T - lies[0], lies[1] - self.T) / 0.1, 0, 1)
            for _ in range(3):
                rise = rise - held * np.maximum(0, -over(-few.skin(*whole()[3])[:, ~few.ear, 2].min(1), 1))
        # Her ears last, and her head up a little where one of them lies between it and the floor.
        for k in range(6):
            W, move, paws, (R, P) = whole()
            W.update(self.ears(R['head'], P['head']))
            V = few.skin(*self.placed(W, move, paws))[:, few.ear]
            i = V[:, :, 2].argmin(1)
            far = V[np.arange(n), i] - P['neck1']
            short = np.degrees(np.maximum(0, 2e-4 - V[np.arange(n), i, 2]) / np.maximum(0.03, np.hypot(far[:, 0], far[:, 1])))
            if short.max() < 0.4 or k == 5:
                break
            if k < 2:
                lift['neck1'] = lift['neck1'] + over(short, 3)
            else:
                rise = rise + over(np.maximum(0, 2e-4 - V[:, :, 2].min(1)), 1 if lies else 3)
        out = []
        for i in range(n):
            p = Pose()
            p.move['hips'] = move[i]
            p.turns = {k: v[i] for k, v in W.items()}
            p.legs = {leg: {k: v[i] for k, v in t.items()} for leg, t in paws.items()}
            for s, open_ in (('L', 0), ('R', C['peek'][i])):
                p.local['lid.' + s] = rx(rad(165 * C['shut'][i] * (1 - open_)))
            if C['tongue'][i] > 1e-4:
                # Hanging before it is over the lip, it would sink into it.
                p.slide('tongue1', C['tongue'][i]).turn('tongue2', pitch=-28 * min(1, max(0, C['tongue'][i] - 0.008) / 0.004))
            out.append((p, {leg: bool(down[leg][i]) for leg in LEGS}))
        for _ in range(2 if lies else 0):
            # Her whole skin has the last word, not only the points that stick out: a knee bent under her.
            under = np.array([max(0.0, -5e-4 - b.skinned(p)[1][:, 2].min()) for p, _ in out])
            for (p, _), up in zip(out, over(under, 1)):
                p.move['hips'] = p.move['hips'] + np.array((0, 0, up))
        return out

    def ears(self, R, P, sub=6, drag=0.90):
        # Her ears as two links that hang from her head: they fall, swing, are flung out by a shake and lie on the floor
        # when her head does. Standing with her head up they hang just as they were modelled.
        sk, n, out = self.body.sk, self.n, {}
        dt, g = 1 / FPS / sub, 9.8
        fall, rest = np.array((0, 0, -g)), sk.rest['head'][:3, :3].T
        w = rotvec(back(np.concatenate([R[:1], R[:-1]])) @ R)
        between = about(w[:, None] * ((np.arange(sub) + 1) / sub)[None, :, None])
        for s in SIDES:
            e1, e2 = 'ear1.' + s, 'ear2.' + s
            L1, L2, side = sk.length[e1], sk.length[e2], 1 if s == 'L' else -1
            r1, r2 = (sk.rest[e][:3, 1] for e in (e1, e2))
            held = [-(fall + g * r[2] * r) for r in (r1, r2)]
            root, mid = sk.head(e1) - sk.head('head'), None
            A, B = np.zeros((n, 3)), np.zeros((n, 3))
            for i in range(n):
                j = max(0, i - 1)
                for k in range(sub):
                    f = (k + 1) / sub
                    C = R[j] @ between[i, k] @ rest
                    base = P[j] * (1 - f) + P[i] * f + C @ root
                    if mid is None:
                        mid, tip, vm, vt = base + C @ r1 * L1, base + C @ (r1 * L1 + r2 * L2), np.zeros(3), np.zeros(3)
                    m0, t0 = mid, tip
                    mid = mid + vm * dt * drag + (fall + C @ held[0]) * dt * dt
                    tip = tip + vt * dt * drag + (fall + C @ held[1]) * dt * dt
                    for _ in range(3):
                        mid = base + unit(mid - base) * L1
                        tip = mid + unit(tip - mid) * L2
                        # Never into her head, not into the floor, and no further round than their skin gives.
                        for q, least in ((mid, 0.30 * L1), (tip, 0.24 * (L1 + L2))):
                            q += C[:, 0] * side * max(0.0, least - np.dot(q - base, C[:, 0] * side))
                            q[2] = max(q[2], 0.015)
                        d = within(unit(mid - base), C @ r1, 38)
                        mid = base + d * L1
                        tip = mid + within(unit(tip - mid), onto(C @ r1, d) @ C @ r2, 55) * L2
                    vm, vt = (mid - m0) / dt, (tip - t0) / dt
                A[i], B[i] = unit(mid - base), unit(tip - mid)
            along = np.array((0, 1.0, 0))
            R1 = R @ sk.rel[e1][:3, :3]
            one = onto(along, by(back(R1), A))
            two = onto(along, by(back(R1 @ one @ sk.rel[e2][:3, :3]), B))
            for e, q in ((e1, one), (e2, two)):
                out[e] = sk.rest[e][:3, :3] @ q @ sk.rest[e][:3, :3].T
        return out


def mouth(body, clip, t, held=(0, 0, 0)):
    # Where her mouth is, t seconds into a clip: [t, ahead, up], for what lies there to be taken or let go. `held`: where
    # between her teeth she holds it, to her left, ahead and down as her mouth points.
    m = (body.pose(clip.frames[int(round(t * FPS))][0])['mouth'] @ (*held, 1))[:3]
    return [t, round(float(-m[1]), 4), round(float(m[2]), 4)]


def ease(t, t0, t1):
    s = max(0.0, min(1.0, (t - t0) / (t1 - t0)))
    return s * s * (3 - 2 * s)


def into(body, frames, pose, t0, t1, tail=None):
    # The frames of a move brought over into `pose` between t0 and t1, so that what comes next can take over from it
    # unseen. Her tail follows in its own time, each bone a beat after the one before it, over the floor and not into it.
    M = body.pose(pose)
    carry = {b: M[b][:3, :3] @ body.sk.rest[b][:3, :3].T for b in M}
    toward = {b: back(carry[body.sk.parent[b]]) @ carry[b] for b in body.tail}
    toward.update(pose.turns)
    a0, a1 = tail or (t0, t1)
    for i, (p, _) in enumerate(frames):
        w = ease(i / FPS, t0, t1)
        for b in {*p.turns, *toward}:
            late = 0.06 * body.tail.index(b) if b in body.tail else None
            k = w if late is None else ease(i / FPS, a0 + late, a1 - 0.24 + late)
            A = p.turns.get(b, np.eye(3))
            p.turns[b] = A @ about(rotvec(A.T @ toward.get(b, np.eye(3))) * k)
        p.move['hips'] = np.asarray(p.move['hips']) * (1 - w) + np.asarray(pose.move['hips']) * w
        for leg, q in p.legs.items():
            p.legs[leg] = {k: v * (1 - w) + pose.legs[leg][k] * w if k in ('foot', 'pole') else unit(v * (1 - w) + pose.legs[leg][k] * w) for k, v in q.items()}
    root, up = body.tail[0], np.zeros(len(frames))
    for _ in range(5):
        short = np.zeros(len(frames))
        for i in range(int(a0 * FPS), len(frames)):
            N, V = body.skinned(frames[i][0])
            low, far = V[body.tailskin, 2].min(), N[body.tail[-1]][:3, 3] - N[root][:3, 3]
            short[i] = math.degrees(max(0.0, 2e-4 - low) / max(0.05, math.hypot(far[0], far[1])))
        if short.max() < 0.3:
            break
        more = over(short, 5)
        for i, (p, _) in enumerate(frames):
            if more[i] > 1e-3:
                N = body.pose(p)
                d, c = N[body.tail[-1]][:3, 3] - N[root][:3, 3], N['hips'][:3, :3] @ body.sk.rest['hips'][:3, :3].T
                p.turns[root] = c.T @ about(unit((d[1], -d[0], 0)) * rad(more[i])) @ c @ p.turns[root]
    return frames


def shake(take, t0, t1, rate=5.0, amp=1.0):
    # A shake from the head back to the tail: each part rolls a beat after the one before it, the skin and the ears after.
    def wave(late, deg):
        def f(t):
            s = (t - t0 - late) / (t1 - t0)
            return deg * amp * math.sin(math.pi * s) ** 0.7 * math.sin(2 * math.pi * rate * (t - t0 - late)) if 0 < s < 1 else 0.0
        return f
    take.add('tilt', wave(0.0, 24)).add('look', wave(0.03, 7))
    take.add('twist', lambda t: wave(0.1, 17)(t) - wave(0.2, 11)(t)).add('roll', wave(0.2, 11))
    return take.add('sweep', wave(0.28, 60))
