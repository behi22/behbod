# The clips the house asks for, authored on the skeleton in numpy: the gaits as loops of one stride (the page plays
# them at the pace she really moves), the postures as held poses, the jump over one second. Each frame is a Pose and
# which paws are planted. The skin is posed here too (linear blend, as the page does), so every pose is set down on the
# floor by her real skin: paws, belly, haunches and chin rest on it and nothing goes under it.
import math
import numpy as np
from motion import Pose, Skeleton, rx, turn, unit, rad, SIDES

FPS = 30
CHAIN = {'front': ('arm', 'forearm', 'wrist', 'paw'), 'rear': ('thigh', 'shin', 'hock', 'foot')}
LEGS = [k + '.' + s for k in ('front', 'rear') for s in SIDES]


def ease(s):
    s = min(max(s, 0.0), 1.0)
    return s * s * (3 - 2 * s)


def bump(s):
    return math.sin(math.pi * min(max(s, 0.0), 1.0))


def bones_of(leg):
    kind, side = leg.split('.')
    return [b + '.' + side for b in CHAIN[kind]]


class Rig:
    # The skeleton and the skin from the rig stage's table.
    def __init__(self, path):
        d = np.load(path)
        self.names = [str(n) for n in d['names']]
        parents = [str(n) or None for n in d['parents']]
        self.sk = Skeleton(list(zip(self.names, parents, d['rest'], d['length'])))
        self.V = np.c_[d['V'], np.ones(len(d['V']))]
        self.idx, self.wt = d['idx'], d['wt']
        self.inv = np.linalg.inv(d['rest'])

    def share(self, bones):
        ids = [self.names.index(b) for b in bones]
        return (np.isin(self.idx, ids) * self.wt).sum(1)

    def skin(self, M):
        K = np.stack([M[n] @ self.inv[i] for i, n in enumerate(self.names)])[:, :3]
        out = np.zeros((len(self.V), 3))
        for k in range(4):
            out += self.wt[:, k, None] * np.einsum('nij,nj->ni', K[self.idx[:, k]], self.V)
        return out


class Body:
    def __init__(self, rig, spec):
        self.rig, self.sk, self.spec = rig, rig.sk, spec
        sk = self.sk
        self.leg = {}
        for leg in LEGS:
            up, low, meta, toe = bones_of(leg)
            self.leg[leg] = {'top': sk.head(up), 'foot': sk.head(toe), 'meta': unit(sk.tail(meta) - sk.head(meta)),
                             'toe': unit(sk.tail(toe) - sk.head(toe)), 'reach': sk.length[up] + sk.length[low],
                             'm': sk.length[meta]}
        self.tail = [n for n in sk.names if n.startswith('tail')]
        # Which skin is what: each paw (pad and toes), each whole leg, the tail, the head, and the trunk (the rest).
        self.paw = {leg: rig.share(bones_of(leg)[2:]) > 0.5 for leg in LEGS}
        self.limb = {leg: rig.share(bones_of(leg)) > 0.5 for leg in LEGS}
        self.tailskin = rig.share(self.tail) > 0.5
        self.headskin = rig.share(['head', 'ear1.L', 'ear2.L', 'ear1.R', 'ear2.R', 'lid.L', 'lid.R']) > 0.5
        legs = np.any([self.limb[l] for l in LEGS], axis=0)
        self.trunk = ~legs & ~self.tailskin & ~self.headskin
        self.haunch = self.trunk | (rig.share([b + '.' + s for b in ('thigh', 'shin') for s in SIDES]) > 0.5)
        self.span = sk.head('hips')[1] - sk.head('arm.L')[1]

    def planted(self, leg, dy=0.0, dx=0.0, meta=0.0, toe=0.0, lift=0.0, pole=None):
        # A paw at its rest place moved dy back and dx out, lifted by `lift`; its metacarpus (or metatarsus) turned by
        # `meta` degrees (positive swings the paw back) and its toes by `toe` more (positive curls them down).
        L = self.leg[leg]
        side = 1 if leg.endswith('.L') else -1
        foot = L['foot'] + np.array((side * dx, dy, lift))
        return {'foot': foot, 'meta': rx(rad(meta)) @ L['meta'], 'toe': rx(rad(toe + meta)) @ L['toe'],
                'pole': np.asarray(pole if pole is not None else ((0, 1, 0.15) if leg.startswith('front') else (0, -1, 0.1)), float)}

    def pose(self, p):
        return self.sk.pose(p)[0]

    def skinned(self, p):
        M = self.pose(p)
        return M, self.rig.skin(M)

    def need(self, M, p, leg, margin=0.985):
        # How far the body must come down for this planted paw to be in reach with the leg just short of straight.
        up = bones_of(leg)[0]
        S = M[up][:3, 3]
        t = p.legs[leg]
        W = t['foot'] - unit(t['meta']) * self.leg[leg]['m']
        R = margin * self.leg[leg]['reach']
        h = math.hypot(W[0] - S[0], W[1] - S[1])
        if h >= R:
            return (S[2] - W[2]) + 0.02
        return (S[2] - W[2]) - math.sqrt(R * R - h * h)

    def shift(self, p, dz, rigid):
        # Her body up by dz; with `rigid` her paws come too (they are held to her, not planted).
        p.move['hips'] = np.asarray(p.move.get('hips', (0, 0, 0)), float) + (0, 0, dz)
        if rigid:
            for leg, t in list(p.legs.items()):
                p.legs[leg] = dict(t, foot=t['foot'] + (0, 0, dz))

    def rest_on(self, p, mask, z=0.0, its=4, rigid=False):
        # Down (or up) until the lowest of `mask` touches z.
        for _ in range(its):
            _, V = self.skinned(p)
            dz = V[mask, 2].min() - z
            if abs(dz) < 2e-4:
                break
            self.shift(p, -dz, rigid)
        return p

    def plant(self, p, planted, its=3):
        # Each planted paw's pads set right on the floor, by its own skin; a paw in the air (whose leg the pose holds)
        # kept above it.
        for _ in range(its):
            _, V = self.skinned(p)
            off = {l: V[self.paw[l], 2].min() for l in p.legs if planted.get(l)}
            off.update({l: min(0.0, V[self.paw[l], 2].min() - 5e-4) for l in p.legs if not planted.get(l)})
            if all(abs(d) < 2e-4 for d in off.values()):
                break
            for l, d in off.items():
                t = dict(p.legs[l])
                t['foot'] = t['foot'] - (0, 0, d)
                p.legs[l] = t
        return p

    def lift_clear(self, p, z=0.0, rigid=False):
        # If any skin is under the floor, up by that much.
        for _ in range(3):
            _, V = self.skinned(p)
            low = V[:, 2].min()
            if low >= z - 2e-4:
                break
            self.shift(p, z - low, rigid)
        return p


def lids(p, k):
    # k: 0 open, 1 shut.
    for s in SIDES:
        p.local['lid.' + s] = rx(rad(165 * k))
    return p


def follow(body, p, bones, pts):
    # Lay a chain of bones along a curve (world points, starting at the first bone's head): each bone reaches from
    # where the last one ended to the next point of the curve a bone's length away.
    P = np.asarray(pts, float)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    t = np.linspace(0, cum[-1], 400)
    D = np.stack([np.interp(t, cum, P[:, k]) for k in range(3)], 1)
    at, i = D[0], 0
    for b in bones:
        L = body.sk.length[b]
        far = np.nonzero(np.linalg.norm(D[i:] - at, axis=1) >= L)[0]
        if len(far):
            i += far[0]
            d = unit(D[i] - at)
        else:
            d = unit(D[-1] - D[-2])
        p.aim[b] = d
        at = at + d * L
    return p


def tail_wave(p, body, t, amp_yaw, amp_pitch, base_pitch=0.0, freq=1.0, lag=0.6):
    # The tail as a wave running down it: each bone a little behind the one before.
    n = len(body.tail)
    for i, b in enumerate(body.tail):
        ph = 2 * math.pi * (freq * t - lag * i / n)
        k = (i + 1) / n
        p.turn(b, yaw=amp_yaw * k * math.sin(ph), pitch=base_pitch / n + amp_pitch * math.cos(ph))


def periodic_envelope(x, k=2):
    # Fill the gaps, then a smooth curve that never dips under the original.
    n = len(x)
    x = np.asarray(x, float)
    ok = ~np.isnan(x)
    if not ok.any():
        return np.zeros(n)
    i = np.arange(n)
    x = np.interp(i, np.concatenate([i[ok] - n, i[ok], i[ok] + n]), np.tile(x[ok], 3))
    d = np.max([np.roll(x, s) for s in range(-k, k + 1)], axis=0)
    return np.mean([np.roll(d, s) for s in range(-k, k + 1)], axis=0)


def carried(M, body, bone, q):
    # A point given where it would be on the resting skeleton, carried along with `bone`.
    return (M[bone] @ np.linalg.inv(body.sk.rest[bone]) @ np.r_[q, 1.0])[:3]


def carried_dir(M, body, bone, d):
    return M[bone][:3, :3] @ body.sk.rest[bone][:3, :3].T @ np.asarray(d, float)


def gait(body, kind, offsets, beta, stride, lift, sway, flex=0.0, scap=6.0, bob=0.0, frames=FPS):
    # One stride in place. Offsets: when in the stride each paw lands; beta: the share of the stride it is planted.
    sp = body.spec
    out = []
    for f in range(frames):
        u = f / frames
        p = Pose()
        planted = {}
        for leg, off in offsets.items():
            w = (u - off) % 1.0
            front = leg.startswith('front')
            sweep = stride * beta
            if w < beta:
                s = w / beta
                # The heel lifts (and the wrist breaks) just before the paw leaves the floor; the toes stay flat.
                meta = (18 * ease((s - 0.78) / 0.22)) if front else (10 * ease((s - 0.7) / 0.3))
                p.legs[leg] = body.planted(leg, dy=-sweep / 2 + sweep * s, meta=meta, toe=-meta)
                planted[leg] = True
                sc = math.cos(math.pi * s)
            else:
                s = (w - beta) / (1 - beta)
                h = lift * (bump(s) ** 0.8) * (1.0 if front else 0.85)
                meta = (75 if front else 38) * bump(min(1.0, s * 1.25)) ** 0.7
                p.legs[leg] = body.planted(leg, dy=sweep / 2 - sweep * ease(s), meta=meta, toe=22 * bump(s), lift=h)
                planted[leg] = False
                sc = -math.cos(math.pi * s)
            if front:
                p.turn('shoulder.' + leg[-1], pitch=scap * sc)
        ph = 2 * math.pi * u
        # The back flexes as the hind legs come under her and stretches as the front legs reach (in the run).
        fl = flex * math.cos(2 * math.pi * (u - 0.95))
        p.move['hips'] = (0, 0, -bob * math.cos(2 * ph))
        p.turn('hips', roll=sway * 0.6 * math.sin(ph), yaw=sway * math.sin(ph), pitch=fl * 0.5)
        p.turn('spine1', yaw=-sway * 0.5 * math.sin(ph), pitch=-fl * 0.45)
        p.turn('spine2', yaw=-sway * 0.5 * math.sin(ph), pitch=-fl * 0.45)
        p.turn('chest', pitch=-fl * 0.1)
        p.turn('neck1', pitch=sp['neck'][kind] + fl * 0.4, yaw=-sway * 0.6 * math.sin(ph))
        p.turn('head', pitch=-sp['neck'][kind] * 0.6)
        sp['tail_gait'](p, body, u, kind)
        out.append((p, planted))
    settle_gait(body, out)
    return out


def settle_gait(body, frames, its=3):
    # The hips and chest come down where a planted leg would be out of reach (the body vaults over its legs), the
    # chest by a turn of the back so the head stays level.
    n = len(frames)
    for _ in range(its):
        rr, ff = np.full(n, np.nan), np.full(n, np.nan)
        for i, (p, planted) in enumerate(frames):
            M = body.pose(p)
            r = [body.need(M, p, l) for l in planted if planted[l] and l.startswith('rear')]
            f = [body.need(M, p, l) for l in planted if planted[l] and l.startswith('front')]
            rr[i] = max(r) if r else np.nan
            ff[i] = max(f) if f else np.nan
        rr = np.maximum(periodic_envelope(rr), 0)
        ff = np.maximum(periodic_envelope(ff), 0)
        if rr.max() < 2e-4 and ff.max() < 2e-4:
            break
        for i, (p, _) in enumerate(frames):
            p.move['hips'] = np.asarray(p.move.get('hips', (0, 0, 0)), float) - (0, 0, rr[i])
            a = math.degrees(math.asin(min(0.5, max(-0.5, (ff[i] - rr[i]) / body.span))))
            p.turn('spine1', pitch=-a * 0.5)
            p.turn('spine2', pitch=-a * 0.5)
            p.turn('neck1', pitch=a * 0.8)


def stand(body):
    p = Pose()
    for leg in LEGS:
        p.legs[leg] = body.planted(leg)
    body.spec['tail_rest'](p, body)
    return p


def bisect(f, lo, hi, its=14):
    # The largest x in [lo, hi] with f(x) <= 0, f rising with x.
    for _ in range(its):
        mid = (lo + hi) / 2
        if f(mid) > 0:
            hi = mid
        else:
            lo = mid
    return lo


def sit_base(body, bend, pelvis=None, front=True):
    # Rump and haunches on the floor, the pelvis tipped up steeply and the back bent forward by `bend` (so the chest
    # sits over the hind legs, as a sitting animal's does); the hind legs folded, hocks flat on the floor and the paws
    # forward under the knees; the front paws under the shoulders; the head level.
    sp = body.spec
    pelvis = sp['sit_pelvis'] if pelvis is None else pelvis
    up = sp['sit_chest'] if front else 0.0
    chest = pelvis - bend + up
    p = Pose()
    p.turn('hips', pitch=pelvis)
    p.turn('spine1', pitch=-bend * 0.55)
    p.turn('spine2', pitch=-bend * 0.45)
    p.turn('chest', pitch=up)
    p.turn('neck1', pitch=-chest * 0.55 + sp['sit_neck'])
    p.turn('neck2', pitch=-chest * 0.25)
    p.turn('head', pitch=-chest * 0.2)
    for s in SIDES:
        g = 1 if s == 'L' else -1
        r = body.leg['rear.' + s]
        p.legs['rear.' + s] = {'foot': r['foot'] + np.array((g * sp['sit_out'], sp['sit_feet'], 0.0)),
                               'meta': unit((0, -1, -0.12)), 'toe': unit((0, -1, -0.15)), 'pole': np.array((g * 0.35, -1, 0.7))}
    if front:
        M = body.pose(p)
        for s in SIDES:
            S = M['arm.' + s][:3, 3]
            f = body.leg['front.' + s]
            p.legs['front.' + s] = {'foot': np.array((f['foot'][0], S[1] - sp['sit_reach'], f['foot'][2])),
                                    'meta': f['meta'], 'toe': f['toe'], 'pole': np.array((0, 1, 0.15))}
    return body.rest_on(p, body.haunch)


def sit_bend(body):
    # The least bend of the back that leaves the front legs just short of straight.
    lo, hi = 0.0, body.spec['sit_pelvis'] + body.spec['sit_chest']
    for _ in range(14):
        mid = (lo + hi) / 2
        p = sit_base(body, mid)
        M = body.pose(p)
        if max(body.need(M, p, 'front.' + s, margin=0.975) for s in SIDES) > 0:
            lo = mid
        else:
            hi = mid
    return hi


def sit(body, bend):
    p = sit_base(body, bend)
    body.spec['tail_sit'](p, body, body.spec['sit_pelvis'] - bend + body.spec['sit_chest'])
    body.plant(p, {l: True for l in LEGS})
    return body.lift_clear(p)


def lie(body, head=-8.0, tail=True):
    # Down on the belly: front legs forward with the forearms flat on the floor, hind legs folded beside her with the
    # hocks flat and the paws forward; head up.
    sp = body.spec
    p = Pose()
    p.turn('neck1', pitch=head)
    p.turn('head', pitch=-head * 0.5)
    for s in SIDES:
        g = 1 if s == 'L' else -1
        f = body.leg['front.' + s]
        reach = (body.sk.length['forearm.' + s] + f['m']) * 0.9
        p.legs['front.' + s] = {'foot': np.array((f['foot'][0], f['top'][1] - reach, f['foot'][2])),
                                'meta': unit((0, -1, -0.15)), 'toe': unit((0, -1, -0.12)), 'pole': np.array((0, 1, -0.8))}
        r = body.leg['rear.' + s]
        p.legs['rear.' + s] = {'foot': r['foot'] + np.array((g * sp['lie_out'], sp['lie_feet'], 0.0)),
                               'meta': unit((0, -1, -0.1)), 'toe': unit((0, -1, -0.12)), 'pole': np.array((g * 0.6, -1, 0.5))}
    body.rest_on(p, body.trunk, z=sp['lie_belly'])
    body.plant(p, {l: True for l in LEGS})
    if tail:
        sp['tail_lie'](p, body)
    return body.lift_clear(p)


def keep_legs(body, p, src, M0, legs):
    # The legs as they are in pose `src` (with skeleton M0), carried along with the chest and the hips into `p`.
    M = body.pose(p)
    for leg in legs:
        bone = 'chest' if leg.startswith('front') else 'hips'
        t = src.legs[leg]
        back = body.sk.rest[bone] @ np.linalg.inv(M0[bone])
        q = (back @ np.r_[t['foot'], 1.0])[:3]
        R = back[:3, :3]
        p.legs[leg] = {'foot': carried(M, body, bone, q), 'meta': carried_dir(M, body, bone, R @ t['meta']),
                       'toe': carried_dir(M, body, bone, R @ t['toe']), 'pole': carried_dir(M, body, bone, R @ t['pole'])}


def head_down(body, p, bone='neck1', how='pitch', z=0.001):
    # The head turned (by the neck, `how`) until it just rests on the floor: down to it, or up out of it.
    base = p.turns.get(bone, np.eye(3))

    def gap(a):
        p.turns[bone] = turn(**{how: a}) @ base
        _, V = body.skinned(p)
        return V[body.headskin, 2].min() - z
    lo, hi = -70.0, 70.0
    glo, ghi = gap(lo), gap(hi)
    if glo * ghi > 0:
        a = lo if abs(glo) < abs(ghi) else hi
    else:
        for _ in range(16):
            mid = (lo + hi) / 2
            g = gap(mid)
            if (g > 0) == (glo > 0):
                lo, glo = mid, g
            else:
                hi = mid
        a = lo if glo >= 0 else hi
    p.turns[bone] = turn(**{how: a}) @ base
    return p


def curl(body):
    # Asleep, curled up: over on her left side, her back rounded into a ring on the floor so her nose comes round to
    # her hind paws, the legs folded inside it and the tail closing it over her nose. Each joint of the spine takes
    # its share of the bend; the head turns back toward upright, so her chin and not her ear is on her paws.
    sp = body.spec
    c = sp['curl']
    src = stand(body)
    for s in SIDES:
        src.legs['front.' + s] = body.planted('front.' + s, pole=(0, 1, -0.2), **c['front'])
        src.legs['rear.' + s] = body.planted('rear.' + s, pole=(0, -1, 0.6), **c['rear'])
    M0 = body.pose(src)
    p = Pose()
    p.turn('hips', roll=c['roll'])
    for b, a in c['bend'].items():
        p.turn(b, pitch=-a)
    for b, a in c['upright'].items():
        p.turn(b, roll=-a)
    keep_legs(body, p, src, M0, LEGS)
    lids(p, 1)
    body.rest_on(p, body.trunk, rigid=True)
    head_down(body, p, how='yaw')
    sp['tail_curl'](p, body)
    # The middle of her over the middle of where she lies down.
    _, V = body.skinned(p)
    mid = (V.min(0) + V.max(0)) / 2
    p.move['hips'] = np.asarray(p.move['hips'], float) - (mid[0], mid[1], 0)
    for leg, t in p.legs.items():
        p.legs[leg] = dict(t, foot=t['foot'] - (mid[0], mid[1], 0))
    return body.lift_clear(p, rigid=True)


def side(body):
    # Over on her left side for a belly rub (and playing dead): legs loose, the upper hind leg up a little, the head
    # down on the floor.
    sp = body.spec
    src = stand(body)
    for s in SIDES:
        g = 1 if s == 'L' else -1
        src.legs['front.' + s] = body.planted('front.' + s, dy=-0.02, lift=0.05 + 0.01 * g, meta=50, toe=15)
        src.legs['rear.' + s] = body.planted('rear.' + s, dy=0.02 + 0.015 * g, lift=0.05 + 0.02 * g, dx=0.015 * g, meta=35, toe=10)
    M0 = body.pose(src)
    p = Pose()
    p.turn('hips', roll=sp['side_roll'])
    for b in ('spine1', 'spine2'):
        p.turn(b, pitch=-3, yaw=-3)
    keep_legs(body, p, src, M0, LEGS)
    body.rest_on(p, body.trunk, rigid=True)
    p.turn('neck1', roll=12)
    head_down(body, p, how='yaw')
    sp['tail_side'](p, body)
    return body.lift_clear(p, rigid=True)


def bow(body):
    # The play bow (and the first half of Pishi's stretch): elbows down on the floor, forearms out flat in front,
    # rump up on straight hind legs, tail up, looking ahead.
    sp = body.spec

    def build(b):
        p = Pose()
        p.turn('hips', pitch=-b)
        p.turn('neck1', pitch=b * 0.9 + 6)
        p.turn('head', pitch=b * 0.3)
        for s in SIDES:
            p.legs['rear.' + s] = body.planted('rear.' + s, dy=0.01)
        M = body.pose(p)
        for s in SIDES:
            S = M['arm.' + s][:3, 3]
            f = body.leg['front.' + s]
            reach = (body.sk.length['forearm.' + s] + f['m']) * 0.95
            p.legs['front.' + s] = {'foot': np.array((f['foot'][0], S[1] - reach, f['foot'][2])), 'meta': unit((0, -1, -0.15)),
                                    'toe': unit((0, -1, -0.12)), 'pole': np.array((0, 1, -1.0))}
        return p

    def elbow_above(b):
        p = build(b)
        M = body.pose(p)
        return min(M['forearm.' + s][2, 3] for s in SIDES) - sp['elbow_r']
    p = build(bisect(lambda b: -elbow_above(b), 5.0, 50.0))
    sp['tail_bow'](p, body)
    return body.lift_clear(p)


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


def raised_paw(body, p, s, at, meta, toe, pole):
    p.legs['front.' + s] = {'foot': np.asarray(at, float), 'meta': unit(meta), 'toe': unit(toe), 'pole': np.asarray(pole, float)}


def paw(body, bend):
    # Sitting, the right paw up for a high five (Pishi: a paw out to tap something).
    p = sit(body, bend)
    p.turn('chest', roll=-4)
    M = body.pose(p)
    S = M['arm.R'][:3, 3]
    raised_paw(body, p, 'R', S + np.array((0.005, -body.spec['paw_reach'], 0.01)), (0, -0.25, 1), (0, -0.15, 1), (-0.3, 0.6, -1))
    return p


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


def eat(body, frames=FPS):
    # Head down to the floor in front of her paws, chewing (and the sniff before it).
    sp = body.spec
    out = []

    def build(a, chew=0.0):
        p = stand(body)
        p.turn('neck1', pitch=-a)
        p.turn('neck2', pitch=-a * 0.4)
        p.turn('head', pitch=-a * 0.25 + chew)
        for s in SIDES:
            p.legs['front.' + s] = body.planted('front.' + s, dy=-0.01)
        return p

    def mouth_z(a):
        M = body.pose(build(a))
        return -(M['mouth'][2, 3] - sp['eat_mouth'])
    a = bisect(mouth_z, 5.0, 80.0)
    for f in range(frames):
        u = f / frames
        p = build(a, chew=3 * math.sin(6 * math.pi * u))
        out.append((p, {l: True for l in LEGS}))
    settle_gait(body, out)
    return out


def jump(body, frames=FPS):
    # Over one hop (the page's hop runs 0 to 1 and carries her along its arc): from standing, the hind legs push off
    # with the front paws tucked up, she flies with the hind legs trailing, and lands front paws first, back to
    # standing. Nothing reaches below the floor she leaves or lands on; the arc alone lifts her.
    out = []
    for f in range(frames + 1):
        k = f / frames
        p = Pose()
        pitch = 14 * ease(k / 0.2) * (1 - ease((k - 0.3) / 0.3)) - 9 * ease((k - 0.6) / 0.22) * (1 - ease((k - 0.86) / 0.14))
        p.turn('hips', pitch=pitch)
        p.turn('neck1', pitch=-pitch * 0.6)
        tuck = ease((k - 0.06) / 0.16) * (1 - ease((k - 0.66) / 0.24))
        reach = ease((k - 0.62) / 0.2) * (1 - ease((k - 0.88) / 0.12))
        trail = ease((k - 0.12) / 0.16) * (1 - ease((k - 0.62) / 0.3))
        planted = {}
        for s in SIDES:
            planted['front.' + s] = k <= 0.06 or k >= 0.9
            planted['rear.' + s] = k <= 0.16 or k >= 0.97
            # Front: tucked up and back under the chest, then reaching ahead and down for the landing.
            p.legs['front.' + s] = body.planted('front.' + s, dy=0.02 * tuck - 0.035 * reach, lift=0.06 * tuck + 0.01 * reach, meta=70 * tuck, toe=20 * tuck)
            # Hind: the paw stays put while the body pitches up off it, then trails behind, then comes back under her.
            p.legs['rear.' + s] = body.planted('rear.' + s, dy=0.05 * trail, lift=0.045 * trail, meta=35 * trail, toe=10 * trail)
        body.spec['tail_jump'](p, body, k)
        body.lift_clear(p)
        out.append((p, planted))
    return out


def hull(P):
    # The convex hull of 2D points, anticlockwise.
    P = sorted(set(map(tuple, np.round(P, 4))))
    if len(P) < 3:
        return np.array(P)

    def half(pts):
        h = []
        for q in pts:
            while len(h) >= 2 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(q)
        return h
    lo, up = half(P), half(P[::-1])
    return np.array(lo[:-1] + up[:-1])


def wrap_tail(body, p, r):
    # The tail down to the floor behind her and round the outside of her on the floor, clockwise from above (round
    # her left side first), as far as it reaches.
    M, V = body.skinned(p)
    keep = ~body.tailskin & (V[:, 2] < 0.06)
    H = hull(V[keep, :2])
    c = H.mean(0)
    # Pushed out from the hull by a little more than the tail's radius so it lies against her, not in her.
    d = H - c
    H = (c + d * (1 + 1.15 * r / np.linalg.norm(d, axis=1))[:, None])[::-1]
    base = M[body.tail[0]][:3, 3]
    i0 = int(np.argmin(np.linalg.norm(H - base[:2], axis=1)))
    ring = np.vstack([H[i0:], H[:i0], H[i0:i0 + 1]])
    pts = [base, np.r_[ring[0] + (base[:2] - ring[0]) * 0.3, max(r, base[2] * 0.45)]]
    pts += [np.r_[q, r] for q in ring]
    return follow(body, p, body.tail, pts)


def tail_round(body, p, r):
    # The tail from her rump round the open side of the curl, on the floor and against her paws, to end at her nose.
    M = body.pose(p)
    B, E = M[body.tail[0]][:3, 3], M['mouth'][:3, 3].copy()
    flat = np.array((1.0, 1.0, 0))
    out = unit((B + E - 2 * M['chest'][:3, 3]) * flat)
    d = np.linalg.norm((E - B) * flat)
    E = E + out * r
    A1, A2 = B - unit(M['hips'][:3, 1] * flat) * d * 0.35, E + out * d * 0.4
    t = np.linspace(0, 1, 40)[:, None]
    P = B * (1 - t) ** 3 + 3 * A1 * t * (1 - t) ** 2 + 3 * A2 * t * t * (1 - t) + E * t ** 3
    P[:, 2] = r + (B[2] - r) * (1 - np.clip(t[:, 0] / 0.35, 0, 1)) ** 2
    return follow(body, p, body.tail, P)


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


def cat_tail_jump(p, body, k):
    p.turn(body.tail[0], pitch=-12 + 10 * k)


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


def plume_tail_jump(p, body, k):
    p.turn(body.tail[0], pitch=10 * k)


TAILS = {
    'cat': dict(tail_rest=cat_tail_rest, tail_gait=cat_tail_gait, tail_sit=cat_tail_sit, tail_lie=cat_tail_lie, tail_curl=cat_tail_curl,
                tail_side=cat_tail_side, tail_bow=cat_tail_bow, tail_jump=cat_tail_jump),
    'plume': dict(tail_rest=plume_tail_rest, tail_gait=plume_tail_gait, tail_sit=plume_tail_sit, tail_lie=plume_tail_lie,
                  tail_curl=plume_tail_curl, tail_side=plume_tail_side, tail_bow=plume_tail_bow, tail_jump=plume_tail_jump),
}

# Each gait: its stride (metres a full cycle carries her), the share of it a paw is planted, how high the paws lift,
# the sway, the back's flex (the run) and how far the shoulder blades swing.
SPEC = {
    'jessi': dict(TAILS['plume'], clips=('beg',),
                  gaits={'walk': dict(beta=0.62, stride=0.22, lift=0.03, sway=2.5, bob=0.002),
                         'trot': dict(beta=0.45, stride=0.32, lift=0.04, sway=1.0),
                         'run': dict(beta=0.3, stride=0.5, lift=0.05, sway=0.0, flex=10.0)},
                  neck={'walk': 0.0, 'trot': -3.0, 'run': -8.0},
                  sit_pelvis=45.0, sit_chest=30.0, sit_out=0.012, sit_feet=-0.05, sit_reach=0.012, sit_neck=4.0,
                  lie_out=0.02, lie_feet=-0.06, lie_belly=0.0,
                  curl=dict(roll=88, bend={'spine1': 38, 'spine2': 38, 'chest': 34, 'neck1': 40, 'neck2': 40, 'head': 28},
                            upright={'neck1': 12, 'neck2': 14, 'head': 14},
                            front=dict(dy=0.03, dx=-0.016, lift=0.075, meta=80, toe=30), rear=dict(dy=-0.05, dx=-0.016, lift=0.06, meta=-70, toe=-10)),
                  side_roll=88,
                  elbow_r=0.017, beg_pitch=62, beg_reach=0.045, beg_drop=0.03, paw_reach=0.075, eat_mouth=0.016),
    'pishi': dict(TAILS['cat'], clips=('groom',),
                  gaits={'walk': dict(beta=0.64, stride=0.28, lift=0.035, sway=3.0, bob=0.002),
                         'trot': dict(beta=0.45, stride=0.4, lift=0.045, sway=1.2),
                         'run': dict(beta=0.28, stride=0.7, lift=0.06, sway=0.0, flex=16.0)},
                  neck={'walk': -4.0, 'trot': -6.0, 'run': -10.0},
                  sit_pelvis=58.0, sit_chest=40.0, sit_out=0.01, sit_feet=-0.06, sit_reach=0.01, sit_neck=2.0,
                  lie_out=0.012, lie_feet=-0.08, lie_belly=0.0,
                  curl=dict(roll=88, bend={'spine1': 42, 'spine2': 42, 'chest': 36, 'neck1': 42, 'neck2': 42, 'head': 28},
                            upright={'neck1': 12, 'neck2': 14, 'head': 14},
                            front=dict(dy=0.03, lift=0.09, meta=80, toe=30), rear=dict(dy=-0.06, lift=0.07, meta=-70, toe=-10)),
                  side_roll=88,
                  elbow_r=0.013, beg_pitch=60, beg_reach=0.04, beg_drop=0.03, paw_reach=0.07, eat_mouth=0.014),
}
WALK = {'rear.L': 0.0, 'front.L': 0.25, 'rear.R': 0.5, 'front.R': 0.75}
TROT = {'rear.L': 0.0, 'front.R': 0.0, 'rear.R': 0.5, 'front.L': 0.5}
GALLOP = {'rear.L': 0.0, 'rear.R': 0.1, 'front.R': 0.45, 'front.L': 0.56}


def held(p, planted=None):
    return [(p, planted if planted is not None else {l: True for l in LEGS})]


def clip_info(body, name):
    # What the page needs to play a clip besides its keys: a gait's stride.
    g = body.spec['gaits'].get(name)
    return {'stride': g['stride']} if g else {}


def build_all(body):
    # name -> (frames, loops). A held pose is one frame. Only the clips her behaviours use.
    sp = body.spec
    out = {'stand': (held(stand(body)), True)}
    for name, offs in (('walk', WALK), ('trot', TROT), ('run', GALLOP)):
        out[name] = (gait(body, name, offs, **sp['gaits'][name]), True)
    bend = sit_bend(body)
    out['sit'] = (held(sit(body, bend)), True)
    out['lie'] = (held(lie(body)), True)
    out['curl'] = (held(curl(body), {}), True)
    out['side'] = (held(side(body), {}), True)
    out['bow'] = (held(bow(body)), True)
    if 'beg' in sp['clips']:
        out['beg'] = (held(beg(body), {'rear.L': True, 'rear.R': True}), True)
    out['paw'] = (held(paw(body, bend), {'rear.L': True, 'rear.R': True, 'front.L': True}), True)
    if 'groom' in sp['clips']:
        out['groom'] = (groom(body, bend), True)
    out['eat'] = (eat(body), True)
    out['jump'] = (jump(body), False)
    out['blink'] = (held(lids(Pose(), 1), {}), True)
    for frames, _ in out.values():
        for p, planted in frames:
            body.plant(p, planted)
    return out
