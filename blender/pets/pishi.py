# Pishi, a grey Iranian street cat in her tabby and white coat (his pick, look B): a slim mackerel tabby with big ears,
# a white muzzle, blaze, bib, belly and four white socks. Sculpted at real size (about 24 cm at the shoulder, 45 cm long
# without the tail) as one closed skin, facing -Y with her paws on z = 0.
import numpy as np
import sdf
import fur
from sdf import ellipsoid as E, round_cone as RC, sphere as S, chain, rot_x, warp, frame_from

H = 0.0013
EYE_R = 0.0098
# How far her lids stand off the eyeball: just clear of the rims round it.
LID = 0.0028
# The shut lid's rows, in degrees down from the top of the eye; the seventh gap is the dark line. Her lids are as pale
# as the ring round her eyes.
LID_ROWS = (2, 16, 32, 48, 62, 74, 84, 96, 120, 144, 168)
LID_FUR = None
# Her eyes: bright green with a slit pupil.
EYE = {'iris': (0.5, 0.68, 0.12), 'pupil': (0.2, 0.82), 'white': (0.42, 0.5, 0.2), 'fibres': 0.14, 'rim': 0.45}
EYES = [np.array((s * 0.0198, -0.2465, 0.2965)) for s in (-1, 1)]
HEAD = np.array((0, -0.214, 0.29))
MOUTH = np.array((0, -0.268, 0.262))
# Her mouth, along the crease under the whisker pads (see mouth.py).
JAW = dict(
    lip=[(0, -0.2683, 0.2602), (0.004, -0.2680, 0.2602), (0.008, -0.2668, 0.2600), (0.012, -0.2640, 0.2592), (0.016, -0.2612, 0.2625),
         (0.02, -0.2584, 0.2638), (0.024, -0.2550, 0.2635), (0.027, -0.2515, 0.2622)],
    lean=1.0, floor=0.25, fine=0.0034, thick=0.0006, bare=0.0014, round=2.4, cheek=0.012, corners=(0.36, 0.7), throat=(-0.21, -0.238),
    hinge=(0, -0.214, 0.267), deep=(0, -0.222, 0.262), gullet=0.006, vault=(0.007, 0.006),
    tongue=dict(root=(0, -0.234, 0.2605), bend=(0, -0.2585, 0.2626), tip=(0, -0.2665, 0.2626), wide=0.0062, thick=0.0016),
    teeth=[((0.0075, -0.2632, 0.2618), -0.0052, 0.0011, 'head'), ((0.0062, -0.2645, 0.2595), 0.0042, 0.0009, 'jaw')])
NOSE = np.array((0, -0.2745, 0.2815))
# The nose leather, round the nose: its half sizes.
NOSE_R = (0.0068, 0.005, 0.0052)
# The soles, front and rear (see fur.pads).
SOLES = [(0.03, -0.1065, 0.0148, 0.018), (0.034, 0.1465, 0.0135, 0.02)]
TAIL = [(0, 0.185, 0.19), (0, 0.235, 0.165), (0, 0.285, 0.118), (0, 0.335, 0.088), (0, 0.385, 0.08), (0, 0.425, 0.095), (0, 0.45, 0.125)]
TAIL_R = [0.0135, 0.012, 0.0112, 0.0105, 0.0098, 0.009, 0.0078]


def look_of(s):
    v = np.array((s * 0.16, -1, 0.03))
    return v / np.linalg.norm(v)


def diff(a, b, k):
    lo, hi, fa = a
    _, _, fb = b
    return lo, hi, lambda X, Y, Z: -sdf.smin(-fa(X, Y, Z), fb(X, Y, Z), k)


EAR_OUTER = RC((0, 0, -0.004), (0, 0, 0.047), 0.0215, 0.0028)
EAR_INNER = RC((0, 0.0125, 0.004), (0, 0.0095, 0.043), 0.0165, 0.0016)


def ear_at(s, prim):
    # An ear's shape is made upright at the origin, then flattened, turned out and set on the head.
    return warp(prim, (s * 0.0265, -0.207, 0.318), frame_from((s * 0.36, 0.12, 1), (s * 0.4, -1, 0)), (1, 0.3, 1))


def ear_fields(s):
    return ear_at(s, EAR_OUTER), ear_at(s, EAR_INNER)


def lid(c, look):
    return sdf.torus(c + look * EYE_R * 0.4, EYE_R * 0.94, 0.0017, frame_from(look, (0, 0, 1)))


def shape():
    f = sdf.Field((-0.1, -0.30, -0.01), (0.1, 0.475, 0.39), H)
    # Torso: ribcage, a slim waist with the belly tucked up, then the pelvis; shoulder blades and the spine's line.
    f.add(E((0, -0.075, 0.178), (0.056, 0.098, 0.068)))
    f.add(E((0, 0.04, 0.178), (0.048, 0.09, 0.054)), 0.05)
    f.add(E((0, 0.13, 0.183), (0.052, 0.068, 0.058)), 0.045)
    for s in (-1, 1):
        f.add(E((s * 0.027, -0.1, 0.212), (0.024, 0.042, 0.032), rot_x(-0.3)), 0.03)
    # Neck and head: cranium, cheekbones, a short muzzle with whisker pads, the chin, the bridge of the nose.
    f.add(RC((0, -0.115, 0.205), (0, -0.19, 0.268), 0.043, 0.033), 0.035)
    f.add(E(HEAD, (0.041, 0.044, 0.037)), 0.03)
    for s in (-1, 1):
        f.add(E((s * 0.026, -0.236, 0.279), (0.025, 0.026, 0.021)), 0.02)
        f.add(E((s * 0.0098, -0.2655, 0.2705), (0.0122, 0.011, 0.0098)), 0.008)
    f.add(E((0, -0.2555, 0.2565), (0.0108, 0.0102, 0.0064)), 0.009)
    f.add(RC((0, -0.248, 0.304), (0, -0.2705, 0.2865), 0.0105, 0.0078), 0.012)
    # Nose leather, nostrils and the groove down to the lip.
    f.add(E(NOSE, (0.0062, 0.0042, 0.0045)), 0.003)
    for s in (-1, 1):
        f.cut(S((s * 0.0028, -0.2785, 0.2798), 0.0013), 0.001)
    f.cut(RC((0, -0.2775, 0.2775), (0, -0.276, 0.2688), 0.0007, 0.0007), 0.0012)
    # Mouth line between the pads and the chin.
    for s in (-1, 1):
        f.cut(RC((s * 0.003, -0.273, 0.2638), (s * 0.016, -0.257, 0.2625), 0.0006, 0.0006), 0.001)
    # Ears: big, upright and open to the front.
    for s in (-1, 1):
        f.add(ear_at(s, diff(EAR_OUTER, EAR_INNER, 0.004)), 0.008)
    # Eyes: sockets, lids, and a soft brow above each.
    for i, c in enumerate(EYES):
        s = -1 if i == 0 else 1
        f.add(E((s * 0.02, -0.238, 0.309), (0.015, 0.012, 0.007)), 0.012)
        f.cut(S(c, EYE_R + 0.0006), 0.0025)
        f.add(lid(c, look_of(s)), 0.0025)
    # Front legs: upper arm, elbow, a slim forearm, the wrist and a round paw with four toes.
    for s in (-1, 1):
        f.add(chain([(s * 0.034, -0.1, 0.19), (s * 0.033, -0.08, 0.122), (s * 0.03, -0.092, 0.036), (s * 0.03, -0.1, 0.014)], [0.023, 0.016, 0.0112, 0.0118]), 0.03)
        f.add(E((s * 0.03, -0.106, 0.011), (0.0155, 0.019, 0.0115)), 0.008)
        for dx in (-0.0105, -0.0035, 0.0035, 0.0105):
            f.add(E((s * 0.03 + dx, -0.1195 + abs(dx) * 0.35, 0.0085), (0.0052, 0.0062, 0.0075)), 0.0035)
        # Hind legs: haunch, stifle, the long shin back to the hock, then down to the paw.
        f.add(E((s * 0.037, 0.125, 0.155), (0.028, 0.052, 0.058), rot_x(0.25)), 0.03)
        f.add(chain([(s * 0.039, 0.098, 0.102), (s * 0.036, 0.168, 0.052), (s * 0.034, 0.155, 0.014)], [0.02, 0.0105, 0.0105]), 0.02)
        f.add(E((s * 0.034, 0.147, 0.011), (0.0148, 0.021, 0.0112)), 0.008)
        for dx in (-0.0095, -0.003, 0.003, 0.0095):
            f.add(E((s * 0.034 + dx, 0.1305 + abs(dx) * 0.35, 0.0082), (0.005, 0.006, 0.0072)), 0.0035)
    # The tail: down and back in a long curve, the tip turned up.
    f.add(chain(TAIL, TAIL_R, 0.006), 0.016)
    f.floor(0.0)
    return f


def proj_d(P2, pts):
    # Distance in a plane from 2D points to a polyline, and how far along it the nearest point is (0 to 1).
    best, along = np.full(len(P2), 1e9), np.zeros(len(P2))
    for i, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
        a, b = np.asarray(a, float), np.asarray(b, float)
        ab = b - a
        t = np.clip(((P2 - a) @ ab) / (ab @ ab), 0, 1)
        d = np.linalg.norm(P2 - (a + t[:, None] * ab), axis=1)
        near = d < best
        best[near], along[near] = d[near], (i + t[near]) / (len(pts) - 1)
    return best, along


# Her coat's hairs in the pictures: width and length of a stroke, how far it darkens between them, how high it stands,
# and how far a marking's edge runs along the hairs into its neighbour (less on the face).
HAIR = {'width': 0.0009, 'length': 0.008, 'shade': 0.07, 'height': 0.00008, 'fray': 0.0009}


def bare(V):
    # Where the skin is bare: the nose leather and the lid margins.
    b = fur.smooth(1.05, 0.9, np.linalg.norm((V - NOSE) / np.array(NOSE_R), axis=1))
    for c in EYES:
        b = np.maximum(b, fur.smooth(EYE_R + 0.0024, EYE_R + 0.0012, np.linalg.norm(V - c, axis=1)))
    return b


def colours(V, N):
    # Linear colours: a mid grey tabby with soft darker stripes, white from the blaze and muzzle to the socks.
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    dark = fur.lin('#54514f')
    cream = fur.lin('#ded8cc')
    W = fur.lin('#f3f1ec')
    rng = sdf.fbm(V, 140, 3, seed=11)
    col = np.tile(fur.lin('#959089'), (len(V), 1)) * (0.9 + 0.2 * rng)[:, None]
    dk = np.zeros(len(V))
    # Mackerel stripes: narrow, wavy and broken in places, running down the sides from a dark line on the spine.
    torso = fur.smooth(-0.17, -0.14, y) * fur.smooth(0.205, 0.18, y) * (z > 0.09)
    u = y + 0.006 * np.sin(z * 60 + x * 30) + 0.008 * (sdf.fbm(V, 50, 2, seed=3) - 0.5)
    stripe = fur.smooth(0.15, 0.85, np.sin(2 * np.pi * u / 0.024))
    brk = fur.smooth(0.3, 0.5, sdf.fbm(V, 70, 2, seed=21))
    side = fur.smooth(0.12, 0.165, z)
    dk = np.maximum(dk, stripe * side * torso * (0.6 + 0.35 * brk))
    dk = np.maximum(dk, fur.smooth(0.014, 0.005, np.abs(x)) * fur.smooth(0.2, 0.225, z) * (y > -0.17) * (y < 0.19))
    # Bars round the legs (outer side), fading toward the paws.
    bars = fur.smooth(0.45, 0.8, np.sin(2 * np.pi * (z + 0.004 * np.sin(y * 80)) / 0.02))
    outer = fur.smooth(0.0, 0.5, np.abs(N[:, 0])) * fur.smooth(0.02, 0.045, z)
    dk = np.maximum(dk, bars * outer * (z < 0.15) * 0.85)
    # Rings round the tail and a dark tip.
    dt, _, along = fur.poly_dist(V, [np.asarray(p, float) for p in TAIL])
    on_tail = (dt < 0.02) & (y > 0.19)
    dk = np.maximum(dk, fur.smooth(0.35, 0.7, np.sin(2 * np.pi * along * 9.5)) * on_tail)
    dk = np.maximum(dk, fur.smooth(0.88, 0.94, along) * on_tail)
    # Head, drawn on the face as seen from the front: the M on the brow and the lines up over the crown.
    face = (y < -0.205) & (N[:, 1] < -0.2)
    XZ = np.stack([x, z], 1)
    m = [(-0.0155, 0.306), (-0.0098, 0.3245), (-0.0035, 0.3115), (0, 0.3155), (0.0035, 0.3115), (0.0098, 0.3245), (0.0155, 0.306)]
    dk = np.maximum(dk, fur.smooth(0.0019, 0.0009, proj_d(XZ, m)[0]) * face)
    crown = (z > 0.3) & (y > -0.26) & (y < -0.15) & (N[:, 2] > 0.2)
    for x0 in (-0.0098, -0.0035, 0.0035, 0.0098):
        w = 0.0017
        dk = np.maximum(dk, fur.smooth(w, w * 0.4, np.abs(x - x0 * (1 + (y + 0.25) * 4) - 0.0015 * np.sin(y * 120))) * crown * fur.smooth(-0.248, -0.238, y))
    # Two lines back along each cheek from the outer corner of the eye, drawn as seen from the side.
    YZ = np.stack([y, z], 1)
    for sg in (-1, 1):
        cheek = (sg * x > 0.018) & (sg * N[:, 0] > 0.15) & (y < -0.19) & (z > 0.26)
        for l in ([(-0.247, 0.2955), (-0.232, 0.2925), (-0.212, 0.2895)], [(-0.246, 0.284), (-0.235, 0.278), (-0.217, 0.27)]):
            d, along = proj_d(YZ, l)
            w = 0.0004 + 0.0015 * np.clip(np.sin(np.pi * (0.12 + 0.88 * along)), 0, 1) ** 0.7
            dk = np.maximum(dk, fur.smooth(w, w * 0.4, d) * cheek * 0.9)
    # Ears: grey-brown on the back; inside, pale furnishings with bare pink skin only deep in the cup.
    inner_ear = np.zeros(len(V)); pink = np.zeros(len(V))
    for sg in (-1, 1):
        (_, _, fo), (_, _, fi) = ear_fields(sg)
        sel = (sg * x > 0.008) & (z > 0.31)
        if not sel.any():
            continue
        vo = np.full(len(V), 1.0); vi = np.full(len(V), 1.0)
        vo[sel] = fo(x[sel], y[sel], z[sel]); vi[sel] = fi(x[sel], y[sel], z[sel])
        cup = sel & (np.abs(vi) < 0.0022) & (N[:, 1] < 0.1)
        # A grey rim of fur round the front edge, so the pale inside reads as a cup and not a cut-out.
        inner_ear = np.maximum(inner_ear, cup * fur.smooth(-0.0008, -0.0024, vo))
        pink = np.maximum(pink, cup * fur.smooth(-0.0015, -0.0045, vo) * fur.smooth(0.322, 0.332, z))
        back = sel * ~cup * fur.smooth(0.004, 0.0015, np.abs(vo)) * fur.smooth(-0.2, 0.2, N[:, 1])
        dk = np.maximum(dk, back * 0.45)
    col = col * (1 - dk[:, None]) + dark * dk[:, None]
    col = col * (1 - inner_ear[:, None] * 0.75) + fur.lin('#c8bfb2') * inner_ear[:, None] * 0.75
    col = col * (1 - pink[:, None] * 0.8) + fur.lin('#c79f98') * pink[:, None] * 0.8
    # Pale belly and the insides of the legs; white chin, throat, chest, muzzle, blaze, belly and socks.
    belly = fur.smooth(0.13, 0.115, z) * (y > -0.12) * (y < 0.17) * (np.abs(x) < 0.04)
    k = np.clip(belly, 0, 1)[:, None] * 0.75
    col = col * (1 - k) + cream * k
    bib = fur.smooth(0.03, 0.022, np.abs(x)) * (y < -0.12) * (z < 0.25) * (z > 0.1) * (N[:, 1] < 0.2)
    bib = np.maximum(bib, (y < -0.245) * (z < 0.262) * fur.smooth(0.02, 0.012, np.abs(x)))
    dm = np.linalg.norm((V - np.array((0, -0.262, 0.266))) / np.array((0.027, 0.02, 0.016)), axis=1)
    bib = np.maximum(bib, fur.smooth(1.1, 0.9, dm) * (y < -0.235))
    wz = 0.0016 + np.clip(0.302 - z, 0, None) * 0.3
    bib = np.maximum(bib, fur.smooth(wz + 0.0012, wz, np.abs(x)) * (y < -0.248) * fur.smooth(0.306, 0.3, z) * (z > 0.26))
    bib = np.maximum(bib, fur.smooth(0.045, 0.035, np.abs(x)) * (y < -0.09) * (z < 0.24) * (z > 0.08) * (N[:, 1] < 0.4))
    bib = np.maximum(bib, fur.smooth(0.125, 0.11, z) * (y > -0.12) * (y < 0.2))
    bib = np.maximum(bib, ((z < 0.06) | ((z < 0.1) & (y < -0.06))) * 1.0)
    edge = sdf.fbm(V, 220, 2, seed=5)
    bib = np.clip(bib * fur.smooth(0.25, 0.55, edge + bib * 0.4), 0, 1)
    col = col * (1 - bib[:, None]) + W * bib[:, None]
    # Light rims round the eyes, dark lid margins; the nose leather and pads.
    for c in EYES:
        d = np.linalg.norm(V - c, axis=1)
        k = (fur.smooth(EYE_R + 0.0052, EYE_R + 0.0036, d) * fur.smooth(EYE_R + 0.0018, EYE_R + 0.0026, d))[:, None]
        col = col * (1 - k * 0.7) + cream * k * 0.7
        k = fur.smooth(EYE_R + 0.0024, EYE_R + 0.0012, d)[:, None]
        col = col * (1 - k) + fur.lin('#1d1a19') * k
    k = fur.smooth(1.05, 0.9, np.linalg.norm((V - NOSE) / np.array(NOSE_R), axis=1))[:, None]
    col = col * (1 - k) + fur.lin('#c98578') * k
    k = fur.pads(V, N, SOLES)[:, None]
    return np.clip(col * (1 - k) + fur.lin('#c58d84') * k, 0, 1)


def flow_field(V, N):
    base = np.stack([np.zeros(len(V)), np.ones(len(V)), -fur.smooth(0.02, 0.06, np.abs(V[:, 0])) * 0.8], 1)
    parts = []
    legw = fur.smooth(0.16, 0.12, V[:, 2]) * (np.abs(V[:, 0]) > 0.015)
    parts.append((legw, np.tile((0, 0.15, -1), (len(V), 1))))
    # Chest and throat: straight down.
    parts.append((fur.smooth(-0.1, -0.5, N[:, 1]) * (V[:, 1] < 0) * (V[:, 2] < 0.26), np.tile((0, 0.05, -1), (len(V), 1))))
    hw = fur.smooth(0.07, 0.045, np.linalg.norm(V - HEAD, axis=1))
    parts.append((hw, V - np.array((0, -0.28, 0.28)) + np.array((0, 0.4, 0))))
    dt, tang, _ = fur.poly_dist(V, [np.asarray(p, float) for p in TAIL])
    tw = fur.smooth(0.02, 0.012, dt) * (V[:, 1] > 0.19)
    parts.append((tw, tang))
    return fur.blend_flow(N, parts, base)


def sculpt():
    # The smooth skin, before the coat's locks: the shape the game mesh is cut from.
    f = shape()
    V, Q = f.mesh()
    del f
    return sdf.taubin(V, Q, it=3), Q


def detail(V, Q):
    # The short coat's locks pressed into the skin (for the normal map), and what the pictures are drawn from: the
    # normals, the way the coat lies, and how deep between two locks each point is (0 deep, 1 on a lock).
    N = sdf.vertex_normals(V, Q)
    flow = flow_field(V, N)
    mask = (1 - bare(V)) * fur.smooth(0.004, 0.015, V[:, 2])
    for c in EYES:
        mask *= fur.smooth(EYE_R + 0.002, EYE_R + 0.006, np.linalg.norm(V - c, axis=1))
    V2, g = fur.locks(V, N, flow, 0.0065, 3.0, 0.0005, mask, seed=9, h=H, tip=0.5, soft=0.7)
    return sdf.taubin(V2, Q, it=1), N, flow, mask, fur.smooth(0.0, 0.6, g)


def whiskers():
    # Whiskers from the pads, sweeping out and back, and a few fine ones over each eye that arch back over the brow:
    # polylines, each with its radius at the root.
    rng = np.random.default_rng(2)
    out = []
    for s in (-1, 1):
        for row in range(3):
            for k in range(4):
                p0 = np.array((s * (0.0125 + 0.002 * k), -0.2725 + 0.003 * k, 0.2735 - 0.0035 * row))
                ang = -0.25 - 0.12 * row + rng.normal(0, 0.05)
                L = 0.055 + 0.01 * (2 - row) - 0.006 * k
                d1 = np.array((s * 0.85, -0.25, ang)); d1 /= np.linalg.norm(d1)
                out.append((0.0003, [p0, p0 + d1 * L * 0.4 + np.array((0, 0.01, 0)), p0 + d1 * L * 0.75 + np.array((0, 0.022, -0.006)), p0 + d1 * L + np.array((0, 0.035, -0.014))]))
        for k in range(3):
            p0 = np.array((s * (0.016 + 0.004 * k), -0.247 + 0.003 * k, 0.311))
            d1 = np.array((s * (0.35 + 0.12 * k), -0.35, 0.8)); d1 /= np.linalg.norm(d1)
            out.append((0.0002, [p0, p0 + d1 * 0.007, p0 + d1 * 0.013 + np.array((s * 0.001, 0.003, 0)), p0 + d1 * 0.017 + np.array((s * 0.003, 0.009, -0.001))]))
    return out


def _tail_bones():
    # The tail's polyline cut into eight equal bones.
    P = np.asarray(TAIL, float)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    cum = np.concatenate([[0], np.cumsum(seg)])
    pts = []
    for t in np.linspace(0, cum[-1], 9):
        i = min(np.searchsorted(cum, t, side='right') - 1, len(seg) - 1)
        u = (t - cum[i]) / seg[i]
        pts.append(tuple(P[i] + (P[i + 1] - P[i]) * u))
    return pts


_T = _tail_bones()
SPINE = [
    ('root', None, (0, 0.0, 0.0), (0, -0.06, 0.0)),
    ('hips', 'root', (0, 0.14, 0.19), (0, 0.07, 0.185)),
    ('spine1', 'hips', (0, 0.07, 0.185), (0, 0.0, 0.182)),
    ('spine2', 'spine1', (0, 0.0, 0.182), (0, -0.065, 0.188)),
    ('chest', 'spine2', (0, -0.065, 0.188), (0, -0.105, 0.2)),
    ('neck1', 'chest', (0, -0.105, 0.2), (0, -0.15, 0.234)),
    ('neck2', 'neck1', (0, -0.15, 0.234), (0, -0.19, 0.268)),
    ('head', 'neck2', (0, -0.19, 0.268), (0, -0.27, 0.285)),
] + [('tail%d' % (i + 1), 'hips' if i == 0 else 'tail%d' % i, _T[i], _T[i + 1]) for i in range(8)]
SIDE = [
    ('ear1', 'head', (0.0225, -0.208, 0.309), (0.0335, -0.205, 0.334)),
    ('ear2', 'ear1', (0.0335, -0.205, 0.334), (0.042, -0.202, 0.36)),
    ('shoulder', 'chest', (0.026, -0.085, 0.235), (0.034, -0.1, 0.19)),
    ('arm', 'shoulder', (0.034, -0.1, 0.19), (0.033, -0.08, 0.122)),
    ('forearm', 'arm', (0.033, -0.08, 0.122), (0.03, -0.092, 0.036)),
    ('wrist', 'forearm', (0.03, -0.092, 0.036), (0.03, -0.1, 0.013)),
    ('paw', 'wrist', (0.03, -0.1, 0.013), (0.03, -0.125, 0.008)),
    ('thigh', 'hips', (0.037, 0.13, 0.17), (0.039, 0.098, 0.102)),
    ('shin', 'thigh', (0.039, 0.098, 0.102), (0.036, 0.168, 0.052)),
    ('hock', 'shin', (0.036, 0.168, 0.052), (0.034, 0.155, 0.013)),
    ('foot', 'hock', (0.034, 0.155, 0.013), (0.034, 0.126, 0.008)),
]
