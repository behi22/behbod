"""The carved walnut and gilt frame of the painting on the mezzanine's wall, and its brass picture light. Measured from the
painting's middle: u to the viewer's right, v up, w off the wall."""
import json
import os
import numpy as np
from . import LAMP, kit as K
from .kit import lin, mix, smooth, path, unit, UP, arc
from .tile import ears

w0, h0, PAPER = 0.600, 0.6747, 0.093         # the painting, and the sheet of gold-flecked paper round it
GLASS = 0.0130
WIDE = 1244 / 1060                           # the picture file runs on past the painting's own right edge, for the horse
WALNUT = lin('#5a3822')
GOLD, PALE = lin('#d9a441'), lin('#f3d58c')


def run(*pts):
    return [tuple(p) for p in pts]


def moulding(P, name, w, h, prof, colour, shine=0.4, metal=0.0, kind='plain', step=0.028):
    """A moulding mitred round an opening w by h. `prof`: smooth runs of (out from the opening, height off the wall), from
    the inside to the outside; runs meet in a hard edge. Its own length runs from each side's middle, so patterns meet
    in the corners alike."""
    for i, line in enumerate(prof):
        q = np.asarray(line, float)
        t = unit(np.gradient(q, axis=0)); nn = np.stack([-t[:, 1], t[:, 0]], 1)
        if nn[np.abs(nn[:, 1]).argmax(), 1] < 0 or (np.abs(nn[:, 1]).max() < 1e-6 and nn[0, 0] * (1 if i and i >= len(prof) / 2 else -1) < 0):
            nn = -nn
        for side, (half, up) in enumerate(((w / 2, h / 2), (h / 2, w / 2), (w / 2, h / 2), (h / 2, w / 2))):
            n = max(3, int(2 * half / step))
            s = np.linspace(-1, 1, n)
            reach = half + q[:, 0]
            a, b = s[:, None] * reach[None], np.broadcast_to(up + q[None, :, 0], (n, len(q)))
            V = np.stack([a, b, np.broadcast_to(q[None, :, 1], (n, len(q)))], -1).reshape(-1, 3)
            N = np.stack([np.zeros((n, len(q))), np.broadcast_to(nn[None, :, 0], (n, len(q))), np.broadcast_to(nn[None, :, 1], (n, len(q)))], -1).reshape(-1, 3)
            D = np.stack([a, np.broadcast_to(np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])[None], (n, len(q)))], -1).reshape(-1, 2)
            c, sn = [(1, 0), (0, 1), (-1, 0), (0, -1)][side]
            R = np.array([[c, -sn, 0], [sn, c, 0], [0, 0, 1.0]])
            V, N = V @ R.T, N @ R.T
            P.add(f'{name}{i}_{side}', V, K.face_out(V, K.grid_faces(n, len(q)), N), N, colour, shine, metal, D, kind, seed=side * 0.23 + i * 0.07)


def sheet(P, name, w, h, z, colour, kind, shine=0.12, n=(26, 30), hole=None, det=None):
    x, y = (np.linspace(-s / 2, s / 2, m) for s, m in zip((w, h), n))
    # A row just clear of the frame's lip: a corner hidden under it takes no light and must not darken what shows.
    x, y = (np.unique(np.concatenate([a, [0.0055 - s / 2, s / 2 - 0.0055, 0.011 - s / 2, s / 2 - 0.011]])) for a, s in ((x, w), (y, h)))
    if hole:
        # The same round the hole: its edge is dark under the ruled lines, so rows of open paper stand just clear of them.
        x, y = (np.unique(np.concatenate([a, *[(-q / 2 - o, q / 2 + o) for o in (0, 0.0121, 0.0160, 0.0260)]])) for a, q in ((x, hole[0]), (y, hole[1])))
    g = np.stack([*np.meshgrid(x, y, indexing='ij'), np.full((len(x), len(y)), z)], -1).reshape(-1, 3)
    F = K.grid_faces(len(x), len(y))
    if hole:
        c = g[F].mean(1)
        F = F[(np.abs(c[:, 0]) > hole[0] / 2) | (np.abs(c[:, 1]) > hole[1] / 2)]
    N = np.tile(UP, (len(g), 1))
    P.add(name, g, K.face_out(g, F, N), N, colour, shine, 0, g[:, :2] if det is None else det(g), kind)


def picture(P, z, w, h):
    """The painting, cut to its own painted edge, and the part of the horse that runs out over the ruled border onto the mount."""
    uv = lambda g: np.stack([(g[:, 0] / w + 0.5) / WIDE, g[:, 1] / h + 0.5], 1)
    sheet(P, 'picture', w, h, z, '#ffffff', 'picture', det=uv)
    q = np.array(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spill.json'))))
    x, y = (q[:, 0] - 0.5) * w, (q[:, 1] - 0.5) * h
    if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:
        x, y = x[::-1].copy(), y[::-1].copy()
    F = ears(x, y)
    g = np.stack([x, y, np.full(len(x), z + 0.0002)], 1)
    N = np.tile(UP, (len(g), 1))
    P.add('horse', g, K.face_out(g, F, N), N, '#ffffff', 0.12, 0, uv(g), 'picture')


def rulings(P, w, h, z, lines):
    """Ruled lines round the painting: (from, to, colour, metal), outward from its edge."""
    for i, (a, b, c, m) in enumerate(lines):
        moulding(P, f'rule{i}', w, h, [run((a, z), (b, z))], c, 0.6 if m else 0.2, m)


RULES = [(0.0, 0.0022, GOLD, 1), (0.0022, 0.0030, lin('#1a1420'), 0), (0.0030, 0.0052, lin('#1c3f9c'), 0), (0.0052, 0.0060, lin('#1a1420'), 0), (0.0060, 0.0098, GOLD, 1), (0.0098, 0.0106, lin('#1a1420'), 0), (0.0136, 0.0143, lin('#1c3f9c'), 0)]


def lamp(P, top, fine, long=0.46, out=0.19):
    """A brass picture light: a rose on the wall, two swan necks, a half-round shade with turned ends, a warm strip in it."""
    y, n = top + 0.075, K.level(fine)
    K.dome(P, 'rose', (0, y, 0.0), 0.034, colour=GOLD, metal=1, shine=0.7, seg=n(28, 16), rings=n(6, 4), h=0.45, kind='hammered')
    K.dome(P, 'rose_cap', (0, y, 0.014), 0.013, colour=PALE, metal=1, shine=0.85, seg=n(18, 10), rings=n(5, 3), h=0.9)
    for s in (-1, 1):
        c = path([(s * 0.004, y, 0.012), (s * 0.022, y + 0.030, 0.050), (s * 0.050, y + 0.052, 0.105), (s * 0.085, y + 0.046, 0.155), (s * 0.105, y + 0.022, out)], n(26, 14))
        K.rod(P, f'neck{s}', c, 0.0046, colour=GOLD, metal=1, shine=0.8, half=False, sides=n(10, 6))
        K.dome(P, f'joint{s}', c[-1] - [0, 0.004, 0], 0.0095, up=(0, 1, 0), colour=PALE, metal=1, shine=0.85, seg=n(16, 8), rings=n(5, 3), h=1.0)
    # The shade: a trough open below, its lip rolled.
    a = np.radians(np.linspace(-14, 194, 19)); r = 0.021; m = n(12, 4)
    x = np.linspace(-long / 2, long / 2, m)
    for name, rr, sg in (('shade', r, 1), ('shade_in', r - 0.0022, -1)):
        V = np.stack([np.broadcast_to(x[:, None], (m, 19)), y - 0.004 + rr * np.sin(a)[None] * np.ones((m, 1)), out + rr * np.cos(a)[None] * np.ones((m, 1))], -1).reshape(-1, 3)
        N = np.stack([np.zeros((m, 19)), np.broadcast_to(np.sin(a) * sg, (m, 19)), np.broadcast_to(np.cos(a) * sg, (m, 19))], -1).reshape(-1, 3)
        P.add(name, V, K.face_out(V, K.grid_faces(m, 19), N), N, GOLD if sg > 0 else PALE, 0.72 if sg > 0 else 0.3, 1.0, np.stack([V[:, 0], V[:, 1]], 1), 'hammered' if sg > 0 else 'plain')
    for s in (-1, 1):
        for b in (-14, 194):
            q = np.radians(b)
            if s == 1:
                K.rod(P, f'lip{b}', np.stack([x, np.full(m, y - 0.004 + (r - 0.001) * np.sin(q)), np.full(m, out + (r - 0.001) * np.cos(q))], 1), 0.0022, colour=PALE, metal=1, shine=0.85, half=False, sides=n(8, 5))
        K.dome(P, f'cap{s}', (s * long / 2, y - 0.004, out), 0.0225, up=(s, 0, 0), along=(0, 1, 0), colour=GOLD, metal=1, shine=0.8, seg=n(24, 14), rings=n(6, 3), h=0.35, full=True)
        K.dome(P, f'knob{s}', (s * (long / 2 + 0.007), y - 0.004, out), 0.0075, up=(s, 0, 0), along=(0, 1, 0), colour=PALE, metal=1, shine=0.88, seg=n(14, 8), rings=n(5, 3), h=1.3)
        K.rod(P, f'collar{s}', np.array([(s * (long / 2 - 0.02), y - 0.004 + 0.0215 * np.sin(t), out + 0.0215 * np.cos(t)) for t in np.radians(np.linspace(-10, 190, n(20, 10)))]), 0.0022, up=(s, 0, 0), colour=PALE, metal=1, shine=0.85, half=False, sides=n(6, 4))
    x = np.linspace(-long / 2 + 0.018, long / 2 - 0.018, 2)
    V = np.concatenate([np.stack([x, np.full(2, y - 0.005), np.full(2, out + d)], 1) for d in (-0.0085, 0.0085)])
    N = np.tile([0, -1.0, 0], (4, 1))
    P.add('strip', V, K.face_out(V, K.grid_faces(2, 2), N), N, '#ffdcae', 0, 0, V[:, :2], 'lamp')
    assert np.allclose([0, y - 0.007, out, long - 0.036], [*LAMP['at'], LAMP['size'][0]]), 'the house lights the painting from another place'


def far(near):
    """What stands there from across the room: the page lays a picture of the whole frame over it, so it needs only the
    shape of the mouldings, raised by what the carving adds to them, and the picture light."""
    P = K.Piece()
    w, h, long = w0 + 2 * PAPER, h0 + 2 * PAPER, 0.16
    flat = lambda name, half, z: P.add(name, np.array([[-half[0], -half[1], z], [half[0], -half[1], z], [half[0], half[1], z], [-half[0], half[1], z]]), np.array([[0, 1, 2], [0, 2, 3]]), np.tile(UP, (4, 1)), lin('#e9dcbc'), 0.3, 0, None, 'paper')
    flat('paper', (w / 2 + 0.002, h / 2 + 0.002), 0.0102)
    moulding(P, 'slip', w, h, [run((-0.002, 0.0102), (0.012, 0.0190))], GOLD, 0.62, 1, 'gilt', long)
    # How high the carving stands, from the opening outward, seen from the front.
    V, up = near['V'], near['N'][:, 2] > 0.5
    out = np.maximum(np.abs(V[:, 0]) - w / 2, np.abs(V[:, 1]) - h / 2)
    height = lambda o: float(np.median(V[up & (np.abs(out - o) < 0.004) & (V[:, 2] < 0.1), 2]))
    o = np.linspace(0.016, 0.116, 13)
    moulding(P, 'hollow', w, h, [run((0.012, 0.0190), *[(x, height(x)) for x in o], (0.1215, 0.0580))], WALNUT * 0.75, 0.42, 0, 'wood', long)
    moulding(P, 'outer', w, h, [run((0.1215, 0.0580), *arc((0.1215, 0.0400), 0.0180, 78, 8, 5), (0.1400, 0.0360)), run((0.1400, 0.0360), (0.1400, 0.0))], WALNUT * 1.1, 0.5, 0, 'wood', 0.06)
    lamp(P, h / 2 + 0.140, False)
    return P


def build(fine=True):
    P, m = K.Piece(), K.level(fine)
    picture(P, 0.0106, w0, h0)
    sheet(P, 'paper', w0 + 2 * PAPER + 0.004, h0 + 2 * PAPER + 0.004, 0.0098, lin('#e9dcbc'), 'paper', 0.3, (16, 18), (w0, h0))
    rulings(P, w0, h0, 0.0102, RULES)
    w, h = w0 + 2 * PAPER, h0 + 2 * PAPER
    G = dict(metal=1, shine=0.60, kind='gilt')
    moulding(P, 'slip', w, h, [run((-0.002, 0.0102), (0.0, 0.0135), (0.006, 0.0175), (0.012, 0.0190))], GOLD, 0.62, 1, 'gilt')
    moulding(P, 'bed', w, h, [run((0.012, 0.0190), (0.012, 0.0215), (0.026, 0.0215), (0.026, 0.0270))], lin('#8a5a22'), 0.35, 1, 'gilt')
    # An egg-and-leaf row, then the broad carved hollow, then a rope and the outer round.
    for (x0, y0), (x1, y1) in zip([(-1, 1), (1, 1), (1, -1), (-1, -1)], [(1, 1), (1, -1), (-1, -1), (-1, 1)]):
        a, b = np.array([x0 * (w / 2 + 0.019), y0 * (h / 2 + 0.019)]), np.array([x1 * (w / 2 + 0.019), y1 * (h / 2 + 0.019)])
        d = (b - a) / np.linalg.norm(b - a); inn = -np.array([(x0 + x1) / 2, (y0 + y1) / 2])
        n = int(round(np.linalg.norm(b - a) / 0.0185))
        for i in range(n):
            p = a + (b - a) * i / n
            K.dome(P, f'egg{x0}{y0}_{i}', (*p, 0.0212), 0.0052, colour=PALE if i else GOLD, seg=m(10, 6), rings=m(3, 2), h=1.0, along=(*d, 0), stretch=1.18, **G)
            q = p + (b - a) / n * 0.5
            K.leaf(P, f'dart{x0}{y0}_{i}', [np.array([*(q - inn * 0.0062), 0.0222]), np.array([*q, 0.0240]), np.array([*(q + inn * 0.0066), 0.0222])], 0.0022, 'leaf', ns=m(5, 3), nt=3, camber=0.6, sweep=0, colour=GOLD, thick=0.003, edge=0.0006, **G)
    moulding(P, 'fillet', w, h, [run((0.026, 0.0270), (0.0265, 0.0300), (0.0305, 0.0310), (0.0320, 0.0290))], GOLD, 0.62, 1, 'gilt')
    hollow = lambda o: 0.0250 + 0.030 * ((o - 0.066) / 0.034) ** 2 * (1.0 if o > 0.066 else 0.25)
    os_ = np.linspace(0.032, 0.100, m(13, 8))
    moulding(P, 'riser', w, h, [run((0.032, 0.0290), (0.032, hollow(0.032)))], WALNUT * 0.75, 0.42, 0, 'wood')
    moulding(P, 'hollow', w, h, [run(*[(o, hollow(o)) for o in os_])], WALNUT * 0.75, 0.42, 0, 'wood', step=m(0.024, 0.05))
    moulding(P, 'crest', w, h, [run((0.100, 0.0550), (0.1005, 0.0575), (0.1045, 0.0590), (0.1060, 0.0570))], GOLD, 0.62, 1, 'gilt')
    moulding(P, 'outer', w, h, [run((0.106, 0.0570), *arc((0.1215, 0.0400), 0.0180, 140, 8, m(12, 7)), (0.1400, 0.0360)), run((0.1400, 0.0360), (0.1400, 0.0))], WALNUT * 1.1, 0.5, 0, 'wood')

    # The carving: on each side two scrolls run out from a shell in the middle to a palmette in the corner.
    def onto(o, along, side):
        c, s = [(1, 0), (0, 1), (-1, 0), (0, -1)][side]
        up = (h if side % 2 == 0 else w) / 2 + o
        return np.array([along * c - up * s, along * s + up * c])

    def leaf_(tag, pts, wd, side, z=0.004, tone=GOLD, shape='leaf', camber=0.55):
        q = np.array([[*onto(o, a, side), hollow(np.clip(o, 0.034, 0.098)) + z + dz] for a, o, dz in pts])
        K.leaf(P, tag, q, wd, shape, ns=m(8, 5), nt=m(5, 3), camber=camber, sweep=0.25, colour=lambda s, t: mix(np.broadcast_to(tone * 0.62, s.shape + (3,)), tone, smooth(0.0, 0.5, s) * (1 - 0.35 * np.abs(t))), shaft=0.0011, shaft_colour=PALE, shaft_metal=1, thick=0.006, edge=0.0011, **G)
    for side in range(4):
        half = (w if side % 2 == 0 else h) / 2
        for sg in (-1, 1):
            n = 5
            span = half + 0.030
            t = np.linspace(0, 1, m(71, 36))
            wave = lambda x: 0.066 + 0.017 * np.sin(x * np.pi * n)
            q = np.array([[*onto(wave(x), sg * (0.040 + (span - 0.040) * x), side), hollow(wave(x)) + 0.0045] for x in t])
            K.rod(P, f'vine{side}{sg}', q, 0.0032 * (1 - 0.35 * t), colour=GOLD, half=True, sides=m(6, 4), **G)
            for i in range(n):
                x = (i + 0.5) / n; a0 = 0.040 + (span - 0.040) * x; up = 1 if i % 2 == 0 else -1
                L = (span - 0.040) / n
                # A curl of the vine closing on a rosette, with leaves breaking from its back.
                cu = np.array([0.066 - up * 0.010, a0])
                sp = K.spiral((0, 0), 0.0155, 1.25, np.pi / 2 * up, m(22, 12), 0.12, -up)
                q = np.array([[*onto(np.clip(cu[0] + p[1], 0.036, 0.097), sg * (cu[1] + p[0]), side), 0.0] for p in sp])
                q[:, 2] = [hollow(np.clip(cu[0] + p[1], 0.036, 0.097)) + 0.005 for p in sp]
                K.rod(P, f'curl{side}{sg}{i}', q, np.linspace(0.0027, 0.0016, len(q)), colour=GOLD, half=True, sides=m(6, 4), **G)
                cc = q[-1]
                for j in range(6):
                    b = j * np.pi / 3 + 0.3
                    d = np.array([np.cos(b), np.sin(b), 0])
                    K.leaf(P, f'rosette{side}{sg}{i}{j}', [cc + UP * 0.0015, cc + d * 0.0042 + UP * 0.0032, cc + d * 0.0078 + UP * 0.0012], 0.0030, 'round', ns=m(5, 4), nt=3, camber=0.4, sweep=0, colour=PALE, thick=0.003, edge=0.0006, **G)
                K.dome(P, f'seed{side}{sg}{i}', cc + UP * 0.002, 0.0021, colour=GOLD, seg=m(8, 5), rings=2, h=1.0, **G)
                for j, (da, do, l, ww) in enumerate([(-0.020, 0.012, 0.030, 0.0062), (0.0, 0.020, 0.028, 0.0066), (0.020, 0.012, 0.030, 0.0060)]):
                    o0, sgn = wave(x), up
                    leaf_(f'leaf{side}{sg}{i}{j}', [(sg * (a0 + da * 0.35), o0 + sgn * 0.002, 0.0), (sg * (a0 + da * 0.9), o0 + sgn * do * 0.7, 0.003), (sg * (a0 + da * 1.5 + 0.006), np.clip(o0 + sgn * do * 1.15, 0.035, 0.097), 0.0)], ww, side)
                leaf_(f'under{side}{sg}{i}', [(sg * (a0 - L * 0.30), wave(x - 0.3 / n), 0.0), (sg * (a0 - L * 0.12), 0.066 - up * 0.022, 0.002), (sg * (a0 + L * 0.10), 0.066 - up * 0.028, 0.0)], 0.0056, side)
        # The shell in the middle.
        for j, b in enumerate(np.linspace(-66, 66, 9)):
            r = np.radians(b); l = 0.040 - 0.006 * abs(b) / 66
            leaf_(f'shell{side}{j}', [(0.004 * np.sin(r), 0.042, 0.002), (l * 0.55 * np.sin(r), 0.042 + l * 0.6 * np.cos(r), 0.006), (l * np.sin(r), 0.042 + l * 1.25 * np.cos(r), 0.004)], 0.0062, side, shape='round', tone=PALE if j % 2 else GOLD)
        c = onto(0.041, 0, side)
        K.dome(P, f'pearl{side}', (*c, hollow(0.041) + 0.004), 0.0068, colour=PALE, seg=m(16, 9), rings=m(5, 3), h=1.0, metal=1, shine=0.8)
    # A palmette over every mitre.
    for sx in (-1, 1):
        for sy in (-1, 1):
            o = np.array([sx * (w / 2 + 0.040), sy * (h / 2 + 0.040)]); d0 = np.arctan2(sy, sx)
            for j, b in enumerate(np.linspace(-88, 88, 9)):
                a = d0 + np.radians(b); d = np.array([np.cos(a), np.sin(a)]); l = (0.074 - 0.030 * (abs(b) / 88) ** 0.8)
                z0, z1 = 0.034, 0.036 + 0.026 * (l / 0.074) ** 2
                K.leaf(P, f'palm{sx}{sy}{j}', [np.array([*(o + d * 0.004), z0]), np.array([*(o + d * l * 0.55), (z0 + z1) / 2 + 0.006]), np.array([*(o + d * l), z1])], 0.0098, 'round' if j % 2 else 'leaf', ns=m(13, 8), nt=m(7, 5), camber=0.5, sweep=0.2,
                          colour=lambda s, t, j=j: mix(np.broadcast_to(GOLD * 0.6, s.shape + (3,)), PALE if j % 2 else GOLD, smooth(0, 0.6, s)), shaft=0.0013, shaft_colour=PALE, shaft_metal=1, thick=0.010, edge=0.0014, **G)
            K.dome(P, f'palmboss{sx}{sy}', (*(o + np.array([sx, sy]) * 0.004), 0.039), 0.0105, colour=PALE, seg=m(18, 10), rings=m(6, 3), h=0.9, metal=1, shine=0.8)
    # The rope along the outer round.
    for (x0, y0), (x1, y1) in zip([(-1, 1), (1, 1), (1, -1), (-1, -1)], [(1, 1), (1, -1), (-1, -1), (-1, 1)]):
        a, b = np.array([x0 * (w / 2 + 0.1215), y0 * (h / 2 + 0.1215)]), np.array([x1 * (w / 2 + 0.1215), y1 * (h / 2 + 0.1215)])
        d = (b - a) / np.linalg.norm(b - a); o = np.array([-d[1], d[0]])
        n = int(round(np.linalg.norm(b - a) / 0.0105))
        for i in range(n):
            p = a + (b - a) * (i + 0.5) / n
            K.leaf(P, f'rope{x0}{y0}_{i}', [np.array([*(p + (d * 0.55 + o) * k * 0.0068), 0.0575 + 0.0030 * (1 - k * k)]) for k in (-1, -0.4, 0.4, 1)], 0.0036, 'round', ns=m(6, 4), nt=3, camber=0.55, sweep=0, colour=GOLD, thick=0.004, edge=0.0010, tip=1.2, **G)
    lamp(P, h / 2 + 0.140, fine)
    return P
