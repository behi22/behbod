"""How pierced bronze and small panes look from a few steps away, where their straps are finer than a dot on the screen and
would crawl as one walks: one flat picture of the lanterns and the chairs' backs, seen from straight before them, that the
page fades to by the size of a dot. From its foot up, three bands: the straps' colours, how much of the glowing core or of the
panes shows between them, and the panes' tints; each as much of it as there is in a dot."""
import math
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from zones.layout import NARD_CHAIR
from .light import grounded, grown, srgb
from .stand import AT, NECK
from .table import DRUM, PANEL, upright_at

W, BAND, SCALE, PAD = 1024, 256, 430, 8                   # points, and points to the metre
WIDE, LOW, TALL = 0.346, 0.064, 0.392                     # the part of a chair's back that is drawn
shoulder = lambda x: x * (1 + x / 6) / (1 + x)


class Round:
    """A lantern, unrolled: `u` once round it, `v` from its foot up."""
    def __init__(self, x0, middle, foot, tall, r):
        self.x0, self.at, self.foot, self.tall, self.r = x0, middle, foot, tall, r
        self.w, self.h = round(math.tau * r * SCALE), round(tall * SCALE)

    def place(self, p):
        a = np.arctan2(p[:, 1] - self.at[1], p[:, 0] - self.at[0]).reshape(-1, 3)
        # A face over the seam runs on past it: the picture does too.
        a = a[:, :1] + (a - a[:, :1] + math.pi) % math.tau - math.pi
        return np.stack([a.ravel() / math.tau + 0.5, (p[:, 2] - self.foot) / self.tall], 1)

    def rays(self, u, v):
        a = (u - 0.5) * math.tau
        out = Vector((math.cos(a), math.sin(a), 0))
        yield Vector((*self.at, self.foot + v * self.tall)) + out * self.r * 1.6, -out


class Back:
    """A chair's back, seen from both its sides."""
    def __init__(self, x0, side):
        self.x0, self.w, self.h = x0, round(WIDE * SCALE), round(TALL * SCALE)
        turn = Matrix.Rotation(math.pi if side > 0 else 0, 4, 'Z')
        self.m = Matrix.Translation((side * NARD_CHAIR, 0, 0)) @ turn @ upright_at(*PANEL)
        self.side = side

    def place(self, p):
        q = np.array(self.m.inverted()) @ np.concatenate([p.T, np.ones((1, len(p)))])
        return np.stack([q[0] / WIDE + 0.5, (q[1] - LOW) / TALL], 1)

    def rays(self, u, v):
        for e in (-1, 1):
            yield self.m @ Vector(((u - 0.5) * WIDE, LOW + v * TALL, e * 0.05)), self.m.to_3x3() @ Vector((0, 0, -e))


def layout():
    drum = Round(PAD, (0, 0), *DRUM)
    neck = Round(drum.x0 + drum.w + 2 * PAD, AT, *NECK)
    west = Back(neck.x0 + neck.w + 2 * PAD, -1)
    return {'lantern': [drum], 'lantern_stand': [neck], 'panes': [west, Back(west.x0 + west.w + 2 * PAD, 1)]}


def draw(meshes, path, save, paint, light, things):
    """`things`: {mesh: (its straps, its cores or panes, whose pictures the straps read)}. Adds each to `meshes`, every
    corner with its place in the picture (`far`), the chairs' straps as `backs`, and draws the picture."""
    colour, cover, tint = (np.zeros((BAND, W, 3), np.float32) for _ in range(3))
    filled = np.zeros((BAND, W), bool)
    plans = layout()
    for name, (lace, inner, whose) in things.items():
        n = len(lace['position'])
        both = {k: np.concatenate([lace.get(k, np.zeros((n, w), np.float32)), inner.get(k, np.zeros((len(inner['position']), w), np.float32))])
                for k, w in (('position', 3), ('normal', 3), ('uv', 2), ('shine', 1), ('tint', 3))}
        if name != 'panes':
            both['tint'][n:] = 1
        p, tri = both['position'], np.arange(len(both['position'])).reshape(-1, 3)
        tree = BVHTree.FromPolygons(p.tolist(), tri.tolist(), all_triangles=True)
        both['far'] = np.zeros((len(p), 2), np.float32)
        for plan in plans[name]:
            mine = np.repeat(p[tri][:, :, 0].mean(1) * plan.side > 0, 3) if name == 'panes' else np.ones(len(p), bool)
            at = plan.place(p[mine])
            if name == 'panes':
                # A strap of a chair's back carries which way the whole back faces, in the page's axes.
                x, y, z = plan.m.to_3x3() @ Vector((0, 0, 1))
                both['tint'][:n][mine[:n]] = np.array([x, z, -y]) * 0.5 + 0.5
            both['far'][mine] = (at * (plan.w, plan.h) + (plan.x0, PAD)) / (W, 3 * BAND)
            over = PAD if name != 'panes' else 0
            for j in range(plan.h):
                for i in range(-over, plan.w + over):
                    c, t, k, hits = np.zeros(3), np.zeros(3), 0, 0
                    for a in range(9):
                        for eye, way in plan.rays((i + (a % 3 + 0.5) / 3) / plan.w, (j + (a // 3 + 0.5) / 3) / plan.h):
                            spot, _, face, _ = tree.ray_cast(eye, way, 0.12)
                            if face is None:
                                continue
                            hits += 1
                            if 3 * face >= n:
                                t += both['tint'][3 * face] ** 2
                                k += 1
                                continue
                            u, v = inside(np.array(spot), p[tri[face]]) @ both['uv'][tri[face]]
                            read = lambda m: m[min(int(v * m.shape[0]), m.shape[0] - 1), min(int(u * m.shape[1]), m.shape[1] - 1)]
                            metal = both['shine'][3 * face, 0] > 0.5
                            c += shoulder(read(paint[whose]) * read(light[whose]) * (0.55 if metal else 1.0) * 1.3)
                    if hits:
                        y, x = PAD + j, plan.x0 + i
                        colour[y, x], cover[y, x], tint[y, x], filled[y, x] = c / hits, k / hits, t / hits, True
        if name == 'panes':
            meshes['backs'] = {k: a[:n] for k, a in both.items()}
            meshes[name] = {k: a[n:] for k, a in both.items() if k not in ('uv', 'shine')}
        else:
            meshes[name] = both
        print(name, 'seen from afar', flush=True)
    near = grown(filled, 1) & filled
    save(path, srgb(np.concatenate([grounded(a, near) for a in (colour, cover, tint)])))


def inside(q, t):
    """How much of each corner of triangle `t` there is in point `q` on it."""
    a, b, d = t[1] - t[0], t[2] - t[0], q - t[0]
    aa, ab, bb, da, db = a @ a, a @ b, b @ b, d @ a, d @ b
    k = max(aa * bb - ab * ab, 1e-20)
    v, w = (bb * da - ab * db) / k, (aa * db - ab * da) / k
    return np.clip(np.array([1 - v - w, v, w]), 0, 1)
