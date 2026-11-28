"""The fish tank's scape (built inside the lounge zone, lounge.py): a gravel bed sloping up to the back with loose
pebbles, a rock and a smaller one, a driftwood branch, an air stone with its airline, and a slim light bar on the lid.
The fish, the swaying plants, the bubbles and the light on the gravel are the page's (web/src/aquarium.js); the gravel's
height there must match GRAVEL in web/src/pure/aquarium.js."""
import math, random
import bmesh
from mathutils import Vector, noise
from lib.core import link, node_mat, noisy, principled, cyl, sphere
from lib.soft import slab, sweep, smooth, catmull


def materials(M):
    M['gravel'] = node_mat('gravel', noisy((0.3, 0.27, 0.23), 400, 0.45, 0.95))
    M['pebble_a'] = principled('pebble_a', (0.56, 0.53, 0.48), 0.75)
    M['pebble_b'] = principled('pebble_b', (0.28, 0.27, 0.25), 0.75)
    M['pebble_c'] = principled('pebble_c', (0.6, 0.47, 0.34), 0.75)
    M['rock'] = node_mat('rock', noisy((0.16, 0.155, 0.15), 220, 0.3, 0.85))
    M['driftwood'] = node_mat('driftwood', noisy((0.13, 0.085, 0.05), 320, 0.35, 0.9))
    M['airstone'] = principled('airstone', (0.5, 0.5, 0.49), 0.95)
    M['airline'] = principled('airline', (0.55, 0.68, 0.72), 0.3)


def gravel_z(x, y, y0, y1, base):
    # The bed's top: higher at the back, with a gentle lumpiness (matches GRAVEL in web/src/pure/aquarium.js).
    return base + 0.018 * (y - y0) / (y1 - y0) + 0.0025 * math.sin(x * 23.0 + y * 7.0) * math.sin(y * 31.0 + x * 3.0)


def scape(M, x0, x1, y0, y1, base):
    materials(M)
    gz = lambda x, y: gravel_z(x, y, y0, y1, base)
    grid = [[Vector((x0 + (x1 - x0) * i / 60, y0 + (y1 - y0) * k / 12, gz(x0 + (x1 - x0) * i / 60, y0 + (y1 - y0) * k / 12))) for k in range(13)] for i in range(61)]
    # Its underside flat on the tank's floor, just above the water's bottom face.
    slab('aqua_gravel', grid, M['gravel'], lambda p: p.z - 0.883, lambda p: Vector((0, 0, 1)))
    rnd = random.Random(31)
    for i in range(90):
        x, y = rnd.uniform(x0 + 0.02, x1 - 0.02), rnd.uniform(y0 + 0.015, y1 - 0.015)
        r = rnd.uniform(0.004, 0.009)
        sphere(f'aqua_pebble{i}', r, (x, y, gz(x, y) + r * 0.35), M[('pebble_a', 'pebble_b', 'pebble_c')[i % 3]], sub=1,
               scale=(1.25, 1.0, 0.6), rot=(0, 0, rnd.uniform(0, math.pi)))
    # Two rocks: an icosphere roughened by noise, flattened where it sits in the gravel.
    for name, (cx, cy, sx, sy, sz, seed) in (('aqua_rock', (3.12, 4.56, 0.1, 0.065, 0.085, 3.0)), ('aqua_rock_small', (3.27, 4.6, 0.045, 0.035, 0.04, 7.0))):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        floor = gz(cx, cy) - 0.004
        for v in bm.verts:
            d = v.co.normalized()
            k = 1 + 0.22 * noise.noise(d * 1.6 + Vector((seed, 0, 0))) + 0.08 * noise.noise(d * 4.5 + Vector((0, seed, 0)))
            p = Vector((cx + d.x * sx * k, cy + d.y * sy * k, floor + (d.z + 0.35) * sz * k))
            p.z = max(p.z, floor)
            v.co = p
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        smooth(link(name, bm, M['rock']))
    # A driftwood branch lying across the right of the bed, two limbs reaching up.
    def limb(name, pts, r0, r1):
        path = [catmull(pts, (len(pts) - 1) * i / 30) for i in range(31)]
        return sweep(name, path, lambda u: (r0 + (r1 - r0) * u) * (1 + 0.14 * math.sin(u * 19) + 0.1 * math.sin(u * 47 + 1)), M['driftwood'], n=10)
    a = (3.86, 4.57, gz(3.86, 4.57) + 0.018)
    limb('aqua_wood', [a, (3.98, 4.53, gz(3.98, 4.53) + 0.02), (4.14, 4.47, gz(4.14, 4.47) + 0.018), (4.32, 4.43, gz(4.32, 4.43) + 0.03)], 0.02, 0.008)
    limb('aqua_wood_limb0', [(4.06, 4.5, gz(4.06, 4.5) + 0.028), (4.1, 4.52, 0.98), (4.17, 4.5, 1.05), (4.21, 4.55, 1.13)], 0.011, 0.004)
    limb('aqua_wood_limb1', [(3.95, 4.54, gz(3.95, 4.54) + 0.03), (3.94, 4.58, 0.99), (3.89, 4.6, 1.04), (3.87, 4.64, 1.08)], 0.009, 0.0035)
    limb('aqua_wood_limb2', [(4.24, 4.45, gz(4.24, 4.45) + 0.028), (4.3, 4.4, 0.97), (4.36, 4.42, 1.0)], 0.007, 0.003)
    limb('aqua_wood_limb3', [(4.12, 4.52, 1.03), (4.06, 4.56, 1.07), (4.03, 4.57, 1.1)], 0.005, 0.0025)
    # The air stone at the back right, its airline up the corner to the lid.
    sx, sy = 4.47, 4.62
    cyl('aqua_airstone', 0.017, 0.022, (sx, sy, gz(sx, sy) + 0.009), M['airstone'], seg=20)
    sweep('aqua_airline', [(sx, sy, gz(sx, sy) + 0.02), (sx + 0.02, sy + 0.01, gz(sx, sy) + 0.05), (x1 - 0.03, y1 - 0.02, 1.02), (x1 - 0.028, y1 - 0.018, 1.44)],
          lambda u: 0.0028, M['airline'], n=8)
    return sx, sy
