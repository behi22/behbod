"""Builds the railing of blender/zones/rails.py without Blender and prints where its pieces stand, for rails.test.mjs."""
import json, os, sys
from unittest.mock import MagicMock
import numpy as np
sys.dont_write_bytecode = True


class Vector(np.ndarray):
    def __new__(cls, v=(0, 0, 0)):
        return np.asarray(v, float).view(cls)
    x, y, z = (property(lambda s, i=i: float(s[i])) for i in range(3))


for name in ('bpy', 'bmesh', 'mathutils', 'mathutils.bvhtree', 'mathutils.geometry', 'mathutils.noise'):
    sys.modules[name] = MagicMock()
sys.modules['mathutils'].Vector = Vector
sys.path.insert(0, sys.argv[1].replace(os.sep, '/'))
from zones import rails


class Seen(rails.Kit):
    def __init__(self):
        self.pieces = []

    def solid(self, mat, a, b):
        p = np.array([*a, *b])
        self.pieces.append([mat, *p.min(0), *p.max(0)])

    def turned(self, mat, c, profile, seg=12):
        r = max(q for q, _ in profile)
        self.pieces.append([mat, c[0] - r, c[1] - r, c[2] + profile[0][1], c[0] + r, c[1] + r, c[2] + profile[-1][1]])

    def hoop(self, mat, r, outer, inner, d):
        self.solid(mat, [r.at(t, v, d[0]) for t, v in outer], [r.at(t, v, d[1]) for t, v in outer])


C = {k: k for k in ('walnut', 'steel', 'brass', 'tile', 'lattice')}
kit, stars = Seen(), Seen()
sheets = rails.frame(kit, kit, C)
rails.lace(stars, C)
out = {'pieces': kit.pieces, 'stars': stars.pieces, 'panes': [[p.tolist() for p in q] for q in sheets]}
r = rails.runs()
s, n = r['stairs'], r['north']
out['corner'] = [s.at(0, s.top).tolist(), n.at(0, n.top).tolist()]
out['rail'] = [s.at(0, s.top).tolist(), s.at(s.length, s.top).tolist()]
out['posts'] = [[*(q.o + q.w * t)[:2].tolist(), q.ground(t)] for k, q in r.items() for t in (q.posts if k != 'stairs' else q.posts[1:])]
print(json.dumps(out))
