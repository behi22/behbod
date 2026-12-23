# The ways between her held poses: standing, sitting, lying, curled up asleep. Each starts exactly in the one and ends
# exactly in the other, whatever those are, so a held pose can be redone without touching these. Between them each part
# of her goes in its own time (her head first, her hips down before her back has settled), a paw that has to be
# somewhere else is lifted and set down there, and the rest of her follows the floor: axes as in motion.py.
import math
import numpy as np
from motion import Pose, quat, rx, rad, unit
from clips import FPS, LEGS, Clip, bones_of, ease, bump

GROUPS = {'hips': 'hips', 'spine1': 'back', 'spine2': 'back', 'chest': 'back', 'neck1': 'neck', 'neck2': 'neck', 'head': 'head'}


def group(bone):
    return GROUPS.get(bone) or ('tail' if bone.startswith('tail') else 'lids' if bone.startswith('lid') else 'ears' if bone.startswith('ear') else 'back')


def slerp(R0, R1, k):
    a, b = quat(R0), quat(R1)
    d = float(np.dot(a, b))
    if d < 0:
        b, d = -b, -d
    if d > 0.9995:
        q = a + (b - a) * k
    else:
        th = math.acos(min(1.0, d))
        q = (math.sin((1 - k) * th) * a + math.sin(k * th) * b) / math.sin(th)
    w, x, y, z = q / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
                     [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
                     [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])


def within(u, window):
    a, b = window
    return ease((u - a) / (b - a))


def smoothed(x, k=3):
    # A smooth curve over the peaks of x, never under it, and nothing at either end.
    n = len(x)
    pad = np.concatenate([np.zeros(k * 2), x, np.zeros(k * 2)])
    top = np.max([np.roll(pad, s) for s in range(-k, k + 1)], axis=0)
    out = np.mean([np.roll(top, s) for s in range(-k, k + 1)], axis=0)[k * 2:k * 2 + n]
    i = np.arange(n)
    return out * np.minimum(1, np.minimum(i, n - 1 - i) / k)


def eased(x, k=4):
    # x without its corners, still nothing at either end.
    w = np.hanning(2 * k + 3)[1:-1]
    y = np.convolve(np.pad(x, k), w / w.sum(), 'valid')
    i = np.arange(len(x))
    return y * np.minimum(1, np.minimum(i, len(x) - 1 - i) / k)


def tail_thick(body):
    # How thick her tail is about each of its bones.
    rig, V = body.rig, body.rig.V[:, :3]
    most = rig.idx[np.arange(len(V)), rig.wt.argmax(1)]
    out = []
    for b in body.tail:
        d = V[most == rig.names.index(b)] - body.sk.head(b)
        y = body.sk.rest[b][:3, 1]
        out.append(float(np.percentile(np.linalg.norm(d - np.outer(d @ y, y), axis=1), 95)) if len(d) else 0.008)
    return out


def tail_clear(body, p, thick):
    # Each bone of her tail that would end in the floor turned up until it lies on it.
    M = body.pose(p)
    up = M[body.sk.parent[body.tail[0]]]
    for b, r in zip(body.tail, thick):
        base = up @ body.sk.rel[b]
        R = up[:3, :3] @ M[body.sk.parent[b]][:3, :3].T @ M[b][:3, :3]
        L = body.sk.length[b]
        z = base[2, 3] + R[2, 1] * L
        if z < r:
            d = R[:, 1].copy()
            d[2] = min(0.95, max(-0.95, (r - base[2, 3]) / L))
            flat = np.linalg.norm(d[:2])
            d[:2] *= math.sqrt(1 - d[2] ** 2) / max(flat, 1e-6)
            axis = np.cross(R[:, 1], d)
            s, c = np.linalg.norm(axis), float(np.dot(R[:, 1], d))
            if s > 1e-6:
                k = axis / s
                K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
                R = (np.eye(3) + s * K + (1 - c) * K @ K) @ R
        p.aim.pop(b, None)
        p.turns.pop(b, None)
        p.local[b] = base[:3, :3].T @ R
        up = np.eye(4)
        up[:3, :3], up[:3, 3] = R, base[:3, 3]
    return p


def tip(d, angle):
    # The turn that lifts something lying along `d` by `angle` radians.
    axis = np.array([d[1], -d[0], 0.0])
    k = axis / max(np.linalg.norm(axis), 1e-6)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(angle) * K + (1 - math.cos(angle)) * K @ K


def between(x, y, e):
    return {'foot': x['foot'] + (y['foot'] - x['foot']) * e} | {k: unit(unit(x[k]) + (unit(y[k]) - unit(x[k])) * e) for k in ('meta', 'toe', 'pole')}


def round_behind(R0, R1, k):
    # From one side of her to the other behind her, never through her: the turn about the upright goes the long way if it must.
    a, b = (math.atan2(R[0, 1], R[1, 1]) for R in (R0, R1))
    lay = lambda t: np.array([[math.cos(t), math.sin(t), 0], [-math.sin(t), math.cos(t), 0], [0, 0, 1.0]])
    return lay((b - a) * k) @ slerp(R0, lay(a - b) @ R1, k)


def carried(T, leg):
    return {'foot': T[:3, :3] @ leg['foot'] + T[:3, 3]} | {k: T[:3, :3] @ unit(leg[k]) for k in ('meta', 'toe', 'pole')}


def over(body, a, b, secs, parts, steps, dip=0.0):
    # Onto her side and back. Each part of her turns to its own place in the room in its own time, so she goes down on one
    # hip with her chest and her head still up. Her hips and her chest each lie on the floor all the way, her head and
    # her tail never go into it, and a leg that would folds up closer to her instead.
    (A, pa), (B, pb) = a, b
    sk, rig = body.sk, body.rig
    MA, MB = body.pose(A), body.pose(B)
    ha, hb = np.asarray(A.move.get('hips', (0, 0, 0)), float), np.asarray(B.move.get('hips', (0, 0, 0)), float)
    legbones = {n for leg in LEGS for n in bones_of(leg)}
    turning = [n for n in sk.names if n not in legbones and n != 'root']
    front = [n for n in turning if n not in ('hips', 'spine1') and n not in body.tail]
    top = [n for n in front if n.startswith(('neck', 'head', 'ear', 'lid')) or n == 'mouth']
    most = np.array(rig.names)[rig.idx[np.arange(len(rig.idx)), rig.wt.argmax(1)]]
    skin = {leg: np.isin(most, bones_of(leg)[2:]) for leg in LEGS}
    rump, chest, head = np.isin(most, ('hips', 'spine1', 'thigh.L', 'thigh.R')), np.isin(most, ('spine2', 'chest', 'shoulder.L', 'shoulder.R', 'arm.L', 'arm.R')), np.isin(most, top)
    # Which end is the curl: the one with no paw on the floor whose hips are over on their side.
    curled = [abs(m['hips'][2, 0]) > 0.7 for m in (MA, MB)]
    n = round(secs * FPS) + 1
    us = np.arange(n) / (n - 1)
    at = [parts.get(b) or parts.get(group(b)) or parts['back'] for b in turning]
    lift, tilt, nod = np.zeros(n), np.zeros(n), np.zeros(n)
    tuck = {leg: np.zeros(n) for leg in LEGS}

    def build(i):
        u, p, G = us[i], Pose(), {}
        for bone, w in zip(turning, at):
            swing = round_behind if bone in body.tail else slerp
            G[bone] = swing(MA[bone][:3, :3], MB[bone][:3, :3], within(u, w))
        T, N = tip(G['spine1'][:, 1] + G['spine2'][:, 1], tilt[i]), tip(G['neck1'][:, 1] + G['neck2'][:, 1], nod[i])
        for bone in front:
            G[bone] = T @ G[bone]
        for bone in top:
            G[bone] = N @ G[bone]
        for bone in turning:
            up = G.get(sk.parent[bone], np.eye(3)) if sk.parent[bone] != 'root' else MA['root'][:3, :3]
            p.local[bone] = (up @ sk.rel[bone][:3, :3]).T @ G[bone]
        p.move['hips'] = ha + (hb - ha) * within(u, parts['hips']) + (0, 0, lift[i])
        # A leg keeps to its place on the floor until her chest (or her hips, behind) begins to turn over it, then goes
        # along with that, so it folds straight in to her.
        M = {}
        for bone in ('hips', 'spine1', 'spine2', 'chest'):
            up = M.get(sk.parent[bone], MA['root'])
            M[bone] = np.eye(4)
            M[bone][:3, :3], M[bone][:3, 3] = G[bone], (up @ sk.rel[bone])[:3, 3] + p.move.get(bone, 0.0)
        for leg in LEGS:
            x, y = A.legs[leg], B.legs[leg]
            j = 'chest' if leg.startswith('front') else 'hips'
            t0, t1 = steps[leg]
            e = ease(min(1.0, max(0.0, (u - t0) / (t1 - t0))))
            w0, w1 = parts[j]
            g = within(u, (w0, w0 + (w1 - w0) * 0.5) if curled[1] else (w1 - (w1 - w0) * 0.5, w1))
            x, y = between(x, carried(M[j] @ np.linalg.inv(MA[j]), x), 1 if curled[0] else g), between(y, carried(M[j] @ np.linalg.inv(MB[j]), y), 1 if curled[1] else 1 - g)
            p.legs[leg] = between(x, y, e)
            p.legs[leg]['foot'] = p.legs[leg]['foot'] + (0, 0, tuck[leg][i])
        return p

    def ends(g):
        # Measured against the held poses, which lie as they lie.
        return g - g[0] - (g[-1] - g[0]) * us

    for turn in range(10):
        V = [body.skinned(build(i))[1] for i in range(n)]
        low = lambda part: np.array([v[part, 2].min() for v in V])
        h, c = ends(low(rump)), ends(low(chest))
        lift, tilt = eased(lift - h * 0.8), eased(tilt + np.clip((h - c) / body.span, -0.2, 0.2) * 0.8)
        if turn > 4:
            lift += smoothed(np.maximum(0, -np.minimum(h, c)))
        nod += np.clip(smoothed(np.maximum(0, 0.002 - low(head))) / 0.16, 0, 0.2) * (turn > 1)
        nod[0] = nod[-1] = 0
        for leg in LEGS:
            tuck[leg] += smoothed(np.maximum(0, 0.001 - low(skin[leg]))) * (turn > 1)
    out = [(build(i), dict(pa if i == 0 else pb if i == n - 1 else {})) for i in range(n)]
    thick = tail_thick(body)
    for i, (p, _) in enumerate(out[1:-1], 1):
        tail_clear(body, p, [r * 0.6 + (r * 0.4 + 0.004) * min(1.0, min(i, n - 1 - i) / 3) for r in thick])
    out[0], out[-1] = (A, pa), (B, pb)
    return out


def way(body, a, b, secs, parts, steps, dip=0.0):
    # From pose `a` to pose `b`, each (Pose, planted paws). `parts`: when each part of her goes, as shares of the time;
    # `steps`: when a paw is picked up and set down, for one that has another place to go to; `dip`: degrees her head
    # goes down in the middle, as weight shifts.
    (A, pa), (B, pb) = a, b
    _, ba = body.sk.pose(A)
    _, bb = body.sk.pose(B)
    ha, hb = np.asarray(A.move.get('hips', (0, 0, 0)), float), np.asarray(B.move.get('hips', (0, 0, 0)), float)
    legbones = {n for leg in LEGS for n in bones_of(leg)}
    n = round(secs * FPS) + 1
    out = []
    for f in range(n):
        u = f / (n - 1)
        p, planted = Pose(), {}
        for bone in body.sk.names:
            if bone in legbones or bone == 'root':
                continue
            w = parts.get(group(bone)) or parts['back']
            p.local[bone] = slerp(ba[bone][:3, :3], bb[bone][:3, :3], within(u, w))
        if dip:
            p.local['neck1'] = p.local['neck1'] @ (body.sk.rest['neck1'][:3, :3].T @ rx(rad(dip * bump(u))) @ body.sk.rest['neck1'][:3, :3])
        k, down = within(u, parts['hips']), within(u, parts['down'])
        p.move['hips'] = np.r_[ha[:2] + (hb[:2] - ha[:2]) * k, ha[2] + (hb[2] - ha[2]) * down]
        for leg in LEGS:
            x, y = A.legs[leg], B.legs[leg]
            far = float(np.linalg.norm((y['foot'] - x['foot'])[:2]))
            t0, t1 = steps[leg]
            s = min(1.0, max(0.0, (u - t0) / (t1 - t0)))
            e = ease(s)
            both = pa.get(leg) and pb.get(leg)
            lift = min(0.028, far * 0.35) * bump(s) if both and far > 0.008 else 0.0
            curl = 22 * bump(s) if lift else 0.0
            p.legs[leg] = {'foot': x['foot'] + (y['foot'] - x['foot']) * e + (0, 0, lift),
                           'meta': rx(rad(curl)) @ unit(x['meta'] + (y['meta'] - x['meta']) * e),
                           'toe': rx(rad(curl * 1.4)) @ unit(x['toe'] + (y['toe'] - x['toe']) * e),
                           'pole': unit(x['pole']) + (unit(y['pole']) - unit(x['pole'])) * e}
            planted[leg] = bool(pa.get(leg) if s <= 0 else pb.get(leg) if s >= 1 else both and not lift)
        out.append((p, planted))
    rest = ~body.tailskin
    for _ in range(3):
        # Down where a planted paw would be out of reach, her chest by a turn of her back; up where she would be in the floor.
        rr, ff, low = np.zeros(n), np.zeros(n), np.zeros(n)
        for i, (p, planted) in enumerate(out):
            M, V = body.skinned(p)
            rr[i] = max([0.0] + [body.need(M, p, l) for l in planted if planted[l] and l.startswith('rear')])
            ff[i] = max([0.0] + [body.need(M, p, l) for l in planted if planted[l] and l.startswith('front')])
            low[i] = max(0.0, -V[rest, 2].min())
        if max(rr.max(), ff.max(), low.max()) < 4e-4:
            break
        rr, ff, low = smoothed(rr), smoothed(ff), smoothed(low)
        for i, (p, planted) in enumerate(out):
            p.move['hips'] = p.move['hips'] + (0, 0, low[i] - rr[i])
            t = math.asin(min(0.4, max(-0.4, (ff[i] - rr[i]) / body.span)))
            for bone in ('spine1', 'spine2'):
                R = body.sk.rest[bone][:3, :3]
                p.local[bone] = p.local[bone] @ (R.T @ rx(t * 0.5) @ R)
            for leg in LEGS:
                if not planted[leg] and low[i]:
                    p.legs[leg] = dict(p.legs[leg], foot=p.legs[leg]['foot'] + (0, 0, low[i]))
    # Her held tails may lie a little into their own thickness: near each end no higher than they do.
    thick = tail_thick(body)
    for i, (p, _) in enumerate(out[1:-1], 1):
        k = min(1.0, min(i, n - 1 - i) / 2)
        tail_clear(body, p, [r * 0.6 + (r * 0.4 + 0.003) * k for r in thick])
    out[0], out[-1] = (A, pa), (B, pb)
    return out


# When each part goes, and which paw steps when: how long, `parts`, `steps`, how far her head dips.
WAYS = {
    ('stand', 'sit'): (0.95, dict(hips=(0.08, 0.85), down=(0.1, 0.82), back=(0.15, 0.95), neck=(0.05, 1.0), head=(0.0, 0.9), ears=(0, 1), tail=(0.3, 1.0), lids=(0, 1)),
                       {'rear.L': (0.1, 0.36), 'rear.R': (0.32, 0.58), 'front.R': (0.56, 0.78), 'front.L': (0.74, 0.95)}, 7),
    ('sit', 'stand'): (0.8, dict(hips=(0.1, 0.85), down=(0.12, 0.8), back=(0.05, 0.85), neck=(0.0, 0.8), head=(0.0, 0.8), ears=(0, 1), tail=(0.0, 0.8), lids=(0, 1)),
                       {'front.R': (0.06, 0.3), 'front.L': (0.26, 0.5), 'rear.L': (0.46, 0.7), 'rear.R': (0.68, 0.94)}, 9),
    ('sit', 'lie'): (1.1, dict(hips=(0.12, 0.9), down=(0.12, 0.9), back=(0.08, 0.85), neck=(0.1, 0.95), head=(0.0, 0.95), ears=(0, 1), tail=(0.2, 1.0), lids=(0, 1)),
                     {'front.L': (0.06, 0.34), 'front.R': (0.32, 0.62), 'rear.L': (0.6, 0.78), 'rear.R': (0.76, 0.95)}, 6),
    ('lie', 'sit'): (0.95, dict(hips=(0.15, 0.92), down=(0.15, 0.92), back=(0.05, 0.85), neck=(0.0, 0.7), head=(0.0, 0.7), ears=(0, 1), tail=(0.1, 0.95), lids=(0, 1)),
                     {'rear.L': (0.1, 0.28), 'rear.R': (0.26, 0.44), 'front.R': (0.36, 0.64), 'front.L': (0.62, 0.92)}, 0),
    ('stand', 'lie'): (1.25, dict(hips=(0.1, 0.9), down=(0.08, 0.86), back=(0.1, 0.9), neck=(0.05, 1.0), head=(0.0, 0.95), ears=(0, 1), tail=(0.3, 1.0), lids=(0, 1)),
                       {'rear.L': (0.08, 0.28), 'rear.R': (0.26, 0.46), 'front.L': (0.42, 0.66), 'front.R': (0.64, 0.9)}, 8),
    ('lie', 'stand'): (1.0, dict(hips=(0.05, 0.85), down=(0.1, 0.88), back=(0.05, 0.85), neck=(0.0, 0.75), head=(0.0, 0.7), ears=(0, 1), tail=(0.0, 0.85), lids=(0, 1)),
                       {'front.R': (0.06, 0.3), 'front.L': (0.28, 0.52), 'rear.L': (0.48, 0.72), 'rear.R': (0.7, 0.95)}, 5),
    ('lie', 'curl'): (2.2, dict(hips=(0.04, 0.55), spine1=(0.1, 0.62), spine2=(0.16, 0.7), chest=(0.22, 0.8), back=(0.2, 0.8), neck=(0.3, 0.92), head=(0.4, 1.0), ears=(0.4, 1.0), tail=(0.25, 0.95), lids=(0.8, 1.0)),
                      {'rear.L': (0.02, 0.55), 'rear.R': (0.06, 0.62), 'front.L': (0.4, 0.95), 'front.R': (0.34, 0.9)}, 0),
    ('curl', 'lie'): (1.9, dict(hips=(0.4, 0.95), spine1=(0.34, 0.9), spine2=(0.28, 0.84), chest=(0.2, 0.75), back=(0.2, 0.8), neck=(0.05, 0.6), head=(0.0, 0.5), ears=(0, 0.4), tail=(0.1, 0.85), lids=(0.0, 0.16)),
                      {'rear.L': (0.42, 0.98), 'rear.R': (0.36, 0.92), 'front.L': (0.05, 0.55), 'front.R': (0.11, 0.6)}, 0),
}


def ways(body, held):
    # `held`: name -> (Pose, planted paws). Her own times, if she has any, are in her SPEC under `ways`.
    own = body.spec.get('ways', {})
    return {f'{a}_{b}': Clip((over if 'curl' in (a, b) else way)(body, held[a], held[b], *own.get((a, b), w)), at=a, to=b) for (a, b), w in WAYS.items()}
