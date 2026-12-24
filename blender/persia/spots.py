"""The two small spots on the beam that light the tile sun: a slim track, and on it two heads that turn in their yokes."""
import numpy as np
from . import BEAM, LENS, SPOTS
from . import kit as K
from .kit import lin, unit

BRONZE, BLACK, BRASS = lin('#2e2621'), lin('#14110f'), lin('#c89640')
house = lambda p: np.array([p[1], p[2], p[0]])            # the house's metres in the sun's own frame


def lathe(P, name, o, axis, runs, seg, colour, shine, metal, kind='plain'):
    """Turned about `axis` from `o`. `runs`: smooth lines of (radius, along); two runs meet in a hard edge."""
    axis = unit(np.asarray(axis, float))
    A = unit(np.cross(axis, [0.0, 1.0, 0.0])); B = np.cross(axis, A)
    a = np.linspace(0, 2 * np.pi, seg + 1)
    d = np.cos(a)[:, None] * A + np.sin(a)[:, None] * B
    for i, run in enumerate(runs):
        q = np.asarray(run, float)
        t = unit(np.gradient(q, axis=0)); n = np.stack([t[:, 1], -t[:, 0]], 1)
        V = o + d[:, None] * q[None, :, :1] + axis * q[None, :, 1:]
        N = d[:, None] * n[None, :, :1] + axis * n[None, :, 1:]
        D = np.stack([np.broadcast_to(a[:, None] * 0.03, V.shape[:2]), np.broadcast_to(q[None, :, 1], V.shape[:2])], -1)
        V, N = V.reshape(-1, 3), N.reshape(-1, 3)
        P.add(f'{name}{i}', V, K.face_out(V, K.grid_faces(seg + 1, len(q)), N), N, colour, shine, metal, D.reshape(-1, 2), kind)


def block(P, name, c, half, colour, shine=0.5, metal=1.0, cut=0.0015, axes=np.eye(3)):
    """A box with its edges and corners cut, its sides along `axes`."""
    half = np.asarray(half, float)
    for k in range(3):
        for s in (-1, 1):
            i, j = (k + 1) % 3, (k + 2) % 3
            q = np.zeros((4, 3)); q[:, k] = s * half[k]
            q[:, i], q[:, j] = np.array([-1, 1, 1, -1]) * (half[i] - cut), np.array([-1, -1, 1, 1]) * (half[j] - cut)
            n = np.zeros(3); n[k] = s
            V, N = c + q @ axes, np.tile(n @ axes, (4, 1))
            P.add(f'{name}_{k}{s}', V, K.face_out(V, np.array([[0, 1, 2], [0, 2, 3]]), N), N, colour, shine, metal, V[:, :2])
            for t in (-1, 1):
                e = np.zeros((4, 3)); e[:2, k], e[2:, k] = s * half[k], s * (half[k] - cut)
                e[:2, i], e[2:, i] = t * (half[i] - cut), t * half[i]
                e[:, j] = np.array([-1, 1, 1, -1]) * (half[j] - cut)
                m = np.zeros(3); m[k], m[i] = s, t
                V, N = c + e @ axes, np.tile(unit(m) @ axes, (4, 1))
                P.add(f'{name}_{k}{s}{t}', V, K.face_out(V, np.array([[0, 1, 2], [0, 2, 3]]), N), N, colour, shine, metal, V[:, :2])
    for m in np.stack(np.meshgrid([-1, 1], [-1, 1], [-1, 1]), -1).reshape(-1, 3):
        V, N = c + (m * (half - cut * (1 - np.eye(3)))) @ axes, np.tile(unit(m.astype(float)) @ axes, (3, 1))
        P.add(f'{name}_{m[0]}{m[1]}{m[2]}', V, K.face_out(V, np.array([[0, 1, 2]]), N), N, colour, shine, metal, V[:, :2])


def add(P, fine):
    n = K.level(fine)
    seg, few = n(32, 16), n(14, 8)
    top, (x0, x1) = BEAM['under'], BEAM['ends']
    # The track: a bronze channel screwed to the beam, a dark slot down its middle, a brass end on each side.
    along = lambda y, z, dy, dz, name, colour, shine: block(P, name, house(((x0 + x1) / 2, BEAM['y'] + y, top - z)), (dy, dz, (x1 - x0) / 2), colour, shine)
    along(-0.0115, 0.0105, 0.0055, 0.0105, 'rail0', BRONZE, 0.55)
    along(0.0115, 0.0105, 0.0055, 0.0105, 'rail1', BRONZE, 0.55)
    along(0.0, 0.0055, 0.0062, 0.0055, 'slot', BLACK, 0.2)
    for i, x in enumerate((x0 - 0.004, x1 + 0.004)):
        block(P, f'end{i}', house((x, BEAM['y'], top - 0.0112)), (0.0185, 0.0112, 0.0042), BRASS, 0.75)
    for i, s in enumerate(SPOTS):
        p, axis = house(s['pivot']), unit(house(s['axis']))
        x = s['pivot'][0]
        block(P, f'foot{i}', house((x, BEAM['y'], top - 0.0265)), (0.0165, 0.0065, 0.0300), BRONZE, 0.55)
        # The stem, then a yoke whose two arms hold the head at its sides, turned the way the head looks.
        down = np.array([0.0, -1.0, 0.0])
        lathe(P, f'stem{i}', house((x, BEAM['y'], top - 0.033)), down, [[(0.0062, 0.0), (0.0062, 0.0105)], [(0.0100, 0.0105), (0.0100, 0.0140)], [(0.0100, 0.0105), (0.0062, 0.0105)]], few, BRASS, 0.8, 1.0)
        flat = unit(np.array([axis[0], 0.0, axis[2]])); side = np.cross(down, flat)
        yoke = np.stack([side, down, flat])
        arm = 0.0385
        block(P, f'bridge{i}', p - down * 0.0385, (arm + 0.0015, 0.0018, 0.0075), BRONZE, 0.55, axes=yoke)
        for t in (-1, 1):
            block(P, f'arm{i}{t}', p - down * 0.0165 + side * t * arm, (0.0016, 0.0238, 0.0072), BRONZE, 0.55, axes=yoke)
            lathe(P, f'knob{i}{t}', p + side * t * (arm + 0.0016), side * t, [[(0.0088, 0.0), (0.0088, 0.0062)], [(0.0088, 0.0062), (0.0076, 0.0076), (0.0, 0.0080)]], few, BRASS, 0.8, 1.0)
        # The head: fins at its back, a plain barrel, a brass ring, a dark throat and the lens set back in it.
        r, b = 0.0335, -0.052
        fins = [[(0.0, b - 0.006), (0.020, b - 0.006), (0.0245, b - 0.004)], [(0.0245, b - 0.004), (0.0245, b)]]
        for k in range(n(4, 3)):
            z = b + k * 0.0072
            fins += [[(0.0245, z), (r - 0.0012, z), (r, z + 0.0012)], [(r, z + 0.0012), (r, z + 0.0030), (r - 0.0012, z + 0.0042)], [(r - 0.0012, z + 0.0042), (0.0245, z + 0.0042)], [(0.0245, z + 0.0042), (0.0245, z + 0.0072)]]
        z = b + n(4, 3) * 0.0072
        lathe(P, f'head{i}', p, axis, fins + [[(0.0245, z), (r - 0.0012, z), (r, z + 0.0012)], [(r, z + 0.0012), (r, LENS + 0.004)]], seg, BRONZE, 0.60, 1.0)
        lathe(P, f'ring{i}', p, axis, [[(r, LENS + 0.004), (r + 0.0026, LENS + 0.0046), (r + 0.0030, LENS + 0.0080), *[(r - 0.0004 + 0.0034 * np.cos(t), LENS + 0.0080 + 0.0034 * np.sin(t)) for t in np.radians(np.linspace(0, 150, 5))], (r - 0.0044, LENS + 0.0072)]], seg, BRASS, 0.85, 1.0)
        lathe(P, f'throat{i}', p, axis, [[(r - 0.0044, LENS + 0.0072), (0.0225, LENS - 0.004)]], seg, BLACK, 0.15, 0.0)
        lathe(P, f'lens{i}', p, axis, [[(0.0225, LENS - 0.004), (0.012, LENS - 0.0012), (0.0, LENS - 0.0004)]], seg, '#ffffff', 0.0, 0.0, 'lens')
