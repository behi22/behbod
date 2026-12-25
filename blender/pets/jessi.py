# Jessi, his white Shih Tzu, in her puppy cut (his pick, look A): short even coat, rounded face, a small top-knot with a
# pink bow. Sculpted at real size (about 25 cm at the shoulder) as one closed skin, facing -Y with her paws on z = 0.
import numpy as np
import sdf
import fur
from sdf import ellipsoid as E, round_cone as RC, sphere as S, chain, rot_x, rot_y

H = 0.0014
EYE_R = 0.0118
# How far her lids stand off the eyeball: just clear of the rims round it.
LID = 0.0026
# The shut lid's rows, in degrees down from the top of the eye; the seventh gap is the dark line. Its fur is taken from
# this far ahead of, above and outside the eye, in eye sizes.
LID_ROWS = (2, 20, 40, 60, 80, 96, 108, 120, 136, 152, 168)
LID_FUR = np.array((0.4, 1.9, 0.7))
# Her eyes: near black, the iris a shade browner than the pupil, no white showing.
EYE = {'iris': (0.0085, 0.006, 0.005), 'pupil': (0.7, 0.7), 'white': (0.006, 0.005, 0.005), 'fibres': 0.0, 'rim': 0.6}
EYES = [np.array((s * 0.034, -0.2125, 0.334)) for s in (-1, 1)]
TAIL = [(0, 0.17, 0.235), (0, 0.205, 0.288), (0, 0.196, 0.34), (0, 0.157, 0.364), (0, 0.112, 0.355), (0.006, 0.084, 0.333)]
TAIL_R = [0.025, 0.032, 0.039, 0.04, 0.034, 0.021]
MOUTH = np.array((0, -0.255, 0.278))
# Her mouth, under the nose, its corners up in a smile (see mouth.py).
JAW = dict(
    lip=[(0, -0.2405, 0.2835), (0.006, -0.2405, 0.2822), (0.012, -0.2402, 0.2815), (0.018, -0.239, 0.2822), (0.024, -0.237, 0.2845),
         (0.03, -0.234, 0.2878), (0.033, -0.232, 0.29)],
    lean=0.0, floor=0.26, fine=0.003, thick=0.0008, bare=0.002, round=2.4, cheek=0.016, throat=(-0.165, -0.205),
    hinge=(0, -0.165, 0.29), deep=(0, -0.19, 0.28), gullet=0.01, vault=(0.009, 0.008),
    tongue=dict(root=(0, -0.199, 0.281), bend=(0, -0.2285, 0.287), tip=(0, -0.238, 0.287), wide=0.0125, thick=0.0022),
    teeth=[((0.0135, -0.2325, 0.2815), -0.0045, 0.0014, 'head'), ((0.0115, -0.2315, 0.2785), 0.0035, 0.0012, 'jaw')])
NOSE = np.array((0, -0.2455, 0.313))
# The nose leather, round the nose: its half sizes.
NOSE_R = (0.0148, 0.0115, 0.0115)
# The soles, front and rear (see fur.pads).
SOLES = [(0.052, -0.108, 0.0175, 0.023), (0.058, 0.128, 0.0175, 0.023)]
HEAD = np.array((0, -0.152, 0.327))
BOW = np.array((0, -0.19, 0.404))


def look_of(s):
    v = np.array((s * 0.2, -1, 0.05))
    return v / np.linalg.norm(v)


def lid(c, look):
    # A thin lid ring hugging the front of the eyeball, its axis along the look.
    z = look
    x = np.cross((0, 0, 1), z); x /= np.linalg.norm(x)
    y = np.cross(z, x)
    return sdf.torus(c + look * EYE_R * 0.42, EYE_R * 0.93, 0.0021, np.stack([x, y, z], 1))


def shape():
    f = sdf.Field((-0.14, -0.30, -0.01), (0.14, 0.27, 0.44), H)
    # Torso: barrel, broad deep chest, rounded rump.
    f.add(E((0, 0.02, 0.18), (0.088, 0.165, 0.074)))
    f.add(E((0, -0.095, 0.172), (0.088, 0.072, 0.088)), 0.05)
    f.add(E((0, 0.125, 0.18), (0.085, 0.072, 0.076)), 0.05)
    # Neck into the head.
    f.add(RC((0, -0.075, 0.215), (0, -0.14, 0.3), 0.066, 0.056), 0.04)
    f.add(E(HEAD, (0.07, 0.066, 0.064)), 0.04)
    # The face: a broad, flat disc of hair round a short muzzle; moustache lobes either side of the nose; a chin.
    f.add(E((0, -0.193, 0.31), (0.068, 0.03, 0.058)), 0.03)
    for s in (-1, 1):
        f.add(E((s * 0.021, -0.222, 0.296), (0.027, 0.022, 0.022)), 0.014)
        f.add(E((s * 0.03, -0.205, 0.353), (0.026, 0.02, 0.015)), 0.02)
    f.add(E((0, -0.212, 0.272), (0.03, 0.022, 0.02)), 0.02)
    # A slight stop between the eyes, then the nose leather and its nostrils.
    f.cut(S((0, -0.238, 0.334), 0.011), 0.012)
    f.add(E(NOSE, (0.0135, 0.009, 0.0102)), 0.005)
    for s in (-1, 1):
        f.cut(S((s * 0.0056, -0.2545, 0.3118), 0.0026), 0.0016)
    f.cut(RC((0, -0.2535, 0.3085), (0, -0.2515, 0.3015), 0.001, 0.001), 0.0012)
    # Ears: from the top sides of the skull, hanging against the cheeks.
    for s in (-1, 1):
        f.add(E((s * 0.075, -0.143, 0.3), (0.018, 0.04, 0.061), rot_y(-s * 0.15) @ rot_x(0.06)), 0.02)
    # The small top-knot where the bow goes.
    f.add(E((0, -0.165, 0.388), (0.024, 0.022, 0.022)), 0.02)
    f.add(RC((0, -0.165, 0.398), (0, -0.168, 0.414), 0.0125, 0.008), 0.012)
    # Legs: straight front columns, and rear legs with a soft haunch, stifle and hock.
    for s in (-1, 1):
        f.add(RC((s * 0.05, -0.095, 0.17), (s * 0.052, -0.102, 0.04), 0.032, 0.026), 0.035)
        f.add(E((s * 0.052, -0.11, 0.017), (0.027, 0.033, 0.021)), 0.016)
        f.add(E((s * 0.055, 0.128, 0.158), (0.037, 0.056, 0.066)), 0.035)
        f.add(chain([(s * 0.056, 0.105, 0.12), (s * 0.057, 0.148, 0.055), (s * 0.057, 0.135, 0.025)], [0.03, 0.023, 0.024]), 0.03)
        f.add(E((s * 0.057, 0.122, 0.017), (0.026, 0.032, 0.02)), 0.016)
    # The plume of a tail, arched over the back without touching it, fanned out at the top of the curl.
    f.add(chain(TAIL, TAIL_R, 0.012), 0.025)
    f.add(E((0, 0.165, 0.352), (0.046, 0.048, 0.028)), 0.03)
    # Eye sockets and lids.
    for i, c in enumerate(EYES):
        f.cut(S(c, EYE_R + 0.0008), 0.003)
        f.add(lid(c, look_of(-1 if i == 0 else 1)), 0.003)
    f.floor(0.0)
    return f


def flow_field(V, N):
    side = np.clip(np.abs(V[:, 0]) / 0.07, 0, 1)
    base = np.stack([np.zeros(len(V)), np.ones(len(V)) * 0.9, -side * 1.1 - 0.15], 1)
    parts = []
    # Legs: straight down.
    legw = np.zeros(len(V))
    for s in (-1, 1):
        for a, b in (((s * 0.05, -0.1, 0.17), (s * 0.05, -0.1, 0.0)), ((s * 0.055, 0.12, 0.13), (s * 0.055, 0.13, 0.0))):
            d, _, _ = fur.seg_dist(V, a, b)
            legw = np.maximum(legw, np.exp(-(d / 0.03) ** 2) * (V[:, 2] < 0.14))
    parts.append((legw, np.tile((0, 0.05, -1), (len(V), 1))))
    # Chest and throat: straight down.
    parts.append((fur.smooth(-0.1, -0.5, N[:, 1]) * (V[:, 1] < 0) * (V[:, 2] < 0.26), np.tile((0, 0.05, -1), (len(V), 1))))
    # Head: from the nose outward over the face, back over the skull.
    dh = np.linalg.norm(V - HEAD, axis=1)
    hw = np.clip(1.2 - dh / 0.09, 0, 1) * (V[:, 2] > 0.25)
    r = V - np.array((0, -0.25, 0.31))
    face = r / np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-9) + np.array((0, 0.3, -0.25))
    parts.append((hw, face))
    # Ears: down.
    ew = np.zeros(len(V))
    for s in (-1, 1):
        d = np.linalg.norm((V - np.array((s * 0.08, -0.145, 0.29))) / np.array((0.03, 0.05, 0.08)), axis=1)
        ew = np.maximum(ew, np.clip(1.4 - d, 0, 1))
    parts.append((ew, np.tile((0, 0.1, -1), (len(V), 1))))
    # Tail: along it and falling to the sides.
    dt, tang, _ = fur.poly_dist(V, TAIL)
    tw = np.exp(-(dt / 0.05) ** 2) * (V[:, 2] > 0.25) * (V[:, 1] > 0.06)
    parts.append((tw, tang + np.array((0, 0, -0.4))))
    return fur.blend_flow(N, parts, base)


# Her coat's hairs in the pictures: width and length of a stroke, how far it darkens between them, how high it stands.
HAIR = {'width': 0.0011, 'length': 0.011, 'shade': 0.05, 'height': 0.00011, 'fray': 0.0}


def bare(V):
    # Where the skin is bare: the nose leather and the lid rims.
    b = fur.smooth(1.05, 0.9, np.linalg.norm((V - NOSE) / np.array(NOSE_R), axis=1))
    for c in EYES:
        b = np.maximum(b, fur.smooth(EYE_R + 0.0042, EYE_R + 0.0022, np.linalg.norm(V - c, axis=1)))
    return b


def colours(V, N):
    # Linear colours: white all over, a breath of cream in the ears and the top-knot.
    W = fur.lin('#faf8f4')
    cream = fur.lin('#f5efe4')
    col = np.tile(W, (len(V), 1))
    for s in (-1, 1):
        d = np.linalg.norm((V - np.array((s * 0.08, -0.145, 0.27))) / np.array((0.035, 0.06, 0.07)), axis=1)
        k = fur.smooth(1.3, 0.6, d)[:, None] * 0.55
        col = col * (1 - k) + cream * k
    d = np.linalg.norm(V - np.array((0, -0.168, 0.41)), axis=1)
    k = fur.smooth(0.03, 0.012, d)[:, None] * 0.4
    col = col * (1 - k) + cream * k
    # A faint warm stain under the inner corner of each eye.
    for s in (-1, 1):
        d = np.linalg.norm((V - np.array((s * 0.022, -0.223, 0.318))) / np.array((0.008, 0.01, 0.014)), axis=1)
        k = fur.smooth(1.0, 0.2, d)[:, None] * 0.18
        col = col * (1 - k) + fur.lin('#cdb399') * k
    dn = np.linalg.norm((V - NOSE) / np.array(NOSE_R), axis=1)
    k = fur.smooth(1.05, 0.9, dn)[:, None]
    col = col * (1 - k) + fur.lin('#1b1818') * k
    for c in EYES:
        d = np.linalg.norm(V - c, axis=1)
        k = fur.smooth(EYE_R + 0.0042, EYE_R + 0.0022, d)[:, None]
        col = col * (1 - k) + fur.lin('#1a1514') * k
    k = fur.pads(V, N, SOLES)[:, None]
    return col * (1 - k) + fur.lin('#4b4041') * k


def sculpt():
    # The smooth skin, before the coat's locks: the shape the game mesh is cut from.
    f = shape()
    V, Q = f.mesh()
    del f
    return sdf.taubin(V, Q, it=3), Q


def detail(V, Q):
    # The coat's locks pressed into the skin (for the normal map), and what the pictures are drawn from: the normals,
    # the way the coat lies, and how deep between two locks each point is (0 deep, 1 on a lock).
    N = sdf.vertex_normals(V, Q)
    flow = flow_field(V, N)
    mask = (1 - bare(V)) * fur.smooth(0.004, 0.02, V[:, 2])
    for c in EYES:
        mask *= fur.smooth(EYE_R + 0.002, EYE_R + 0.009, np.linalg.norm(V - c, axis=1))
    V2, g = fur.locks(V, N, flow, 0.015, 2.6, 0.0012, mask, seed=4, h=H, tip=0.55, soft=0.8)
    V2 = sdf.taubin(V2, Q, it=1)
    V2, _ = fur.locks(V2, N, flow, 0.0038, 5.0, 0.00035, mask, seed=8, h=H, soft=0.5)
    return V2, N, flow, mask, fur.smooth(0.0, 0.6, g)


def bow():
    # A satin bow tied round the top-knot: two loops, two tails and the knot.
    c = BOW
    f = sdf.Field(c - 0.045, c + 0.045, 0.0007)
    for s in (-1, 1):
        R = rot_y(s * 0.3)
        f.add(E(c + np.array((s * 0.0165, 0, 0.003)), (0.0165, 0.0075, 0.012), R), 0.004)
        f.cut(E(c + np.array((s * 0.0185, 0, 0.003)), (0.0105, 0.012, 0.0017), R), 0.0012)
        # A soft crease where the ribbon is pinched into the knot.
        f.cut(RC(c + np.array((s * 0.008, -0.009, 0.003)), c + np.array((s * 0.016, -0.009, 0.008)), 0.0012, 0.0008), 0.002)
        f.add(RC(c + np.array((s * 0.004, 0.001, -0.002)), c + np.array((s * 0.014, 0.003, -0.019)), 0.0055, 0.0045), 0.003)
    f.add(E(c, (0.0065, 0.0075, 0.0075)), 0.003)
    V, Q = f.mesh()
    return sdf.taubin(V, Q, it=4), Q


# The skeleton, from the same landmarks the sculpt uses: each bone's head and tail (Blender axes, metres). Legs are
# listed once for the left (+x) side and mirrored.
SPINE = [
    ('root', None, (0, 0.0, 0.0), (0, -0.06, 0.0)),
    ('hips', 'root', (0, 0.115, 0.19), (0, 0.045, 0.19)),
    ('spine1', 'hips', (0, 0.045, 0.19), (0, -0.015, 0.192)),
    ('spine2', 'spine1', (0, -0.015, 0.192), (0, -0.07, 0.196)),
    ('chest', 'spine2', (0, -0.07, 0.196), (0, -0.095, 0.205)),
    ('neck1', 'chest', (0, -0.095, 0.205), (0, -0.115, 0.252)),
    ('neck2', 'neck1', (0, -0.115, 0.252), (0, -0.138, 0.296)),
    ('head', 'neck2', (0, -0.138, 0.296), (0, -0.232, 0.316)),
    ('tail1', 'hips', TAIL[0], TAIL[1]),
    ('tail2', 'tail1', TAIL[1], TAIL[2]),
    ('tail3', 'tail2', TAIL[2], TAIL[3]),
    ('tail4', 'tail3', TAIL[3], TAIL[4]),
    ('tail5', 'tail4', TAIL[4], TAIL[5]),
]
SIDE = [
    ('ear1', 'head', (0.064, -0.143, 0.332), (0.079, -0.143, 0.292)),
    ('ear2', 'ear1', (0.079, -0.143, 0.292), (0.086, -0.146, 0.244)),
    ('shoulder', 'chest', (0.032, -0.07, 0.232), (0.05, -0.092, 0.168)),
    ('arm', 'shoulder', (0.05, -0.092, 0.168), (0.051, -0.086, 0.104)),
    ('forearm', 'arm', (0.051, -0.086, 0.104), (0.052, -0.098, 0.04)),
    ('wrist', 'forearm', (0.052, -0.098, 0.04), (0.052, -0.103, 0.016)),
    ('paw', 'wrist', (0.052, -0.103, 0.016), (0.052, -0.14, 0.012)),
    ('thigh', 'hips', (0.055, 0.135, 0.178), (0.056, 0.098, 0.116)),
    ('shin', 'thigh', (0.056, 0.098, 0.116), (0.057, 0.148, 0.056)),
    ('hock', 'shin', (0.057, 0.148, 0.056), (0.057, 0.136, 0.018)),
    ('foot', 'hock', (0.057, 0.136, 0.018), (0.057, 0.093, 0.012)),
]
