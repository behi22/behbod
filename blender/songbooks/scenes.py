"""The other twelve painted scenes for the leather books, made with the tools of plates.py:
  blender -b --factory-startup -P scenes.py -- <folder with the skies> <width> <scene...>"""
import math
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector
sys.path.insert(0, str(Path(__file__).parent))
import plates
from plates import arch_line, backdrop, boat, box, DIR, flat, fresh, front, lamp, lathe, leafy, lin, mat, mesh, quads, ridge, sheet, TAU, tube, water, WHICH, world


def turned(parts, at=(0, 0, 0), z=0.0, x=0.0, y=0.0, k=1.0):
    M = Matrix.Translation(at) @ Matrix.Rotation(z, 4, 'Z') @ Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X') @ Matrix.Scale(k, 4); bpy.context.view_layer.update()
    for o in parts: o.matrix_world = M @ o.matrix_world
    return parts


def card(at, to, col, power, size):
    """Something bright for metal to look at; nothing else is lit by it."""
    o = lamp('AREA', at, to, col, power, size); o.visible_diffuse = False; return o


def slab(name, pts, z0, z1, m, bevel=0.0, holes=()):
    """A flat outline (x, y) given thickness between two heights."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = (z1 - z0) / 2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = 2
    for P in (pts, *holes):
        s = c.splines.new('POLY'); s.points.add(len(P) - 1); s.use_cyclic_u = True
        for q, p in zip(s.points, P): q.co = (p[0], p[1], 0, 1)
    o = bpy.data.objects.new(name, c); o.location = (0, 0, (z0 + z1) / 2); c.materials.append(m); bpy.context.scene.collection.objects.link(o); return o


def curve(P, n=12, close=False):
    """A soft line through points of any number of coordinates."""
    P = np.asarray(P, float); k = len(P); out = []
    for i in range(k if close else k - 1):
        a, b, c, d = (P[(i + j) % k] for j in (-1, 0, 1, 2)) if close else (P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, k - 1)])
        for t in np.arange(n) / n: out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out if close else out + [P[-1]])


def fractal(x, y, seed, octaves=6, ridged=False, gain=0.5):
    out, amp, tot = np.zeros(np.broadcast(x, y).shape), 1.0, 0.0; r = np.random.default_rng(seed)
    for i in range(octaves):
        g = r.random((64, 64)) * 2 - 1; u, v = x * 2 ** i + r.random() * 64, y * 2 ** i + r.random() * 64; a, b = np.floor(u).astype(int), np.floor(v).astype(int); s, t = u - a, v - b; s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t); f = lambda j, k: g[(b + k) % 64, (a + j) % 64]
        n = (f(0, 0) * (1 - s) + f(1, 0) * s) * (1 - t) + (f(0, 1) * (1 - s) + f(1, 1) * s) * t; out += amp * ((1 - 2 * np.abs(n)) if ridged else n); tot += amp; amp *= gain
    return out / tot


def land(name, x0, x1, y0, y1, fn, m, n=300):
    xs, ys = np.meshgrid(np.linspace(x0, x1, n), np.linspace(y0, y1, n)); return sheet(name, np.stack([xs, ys, fn(xs, ys)], -1), m)


def by_height(name, low, high, z, soft, rough=0.8, steep=None):
    """A ground that changes colour as it climbs, and stays bare where it is steep."""
    m = mat(name, low, rough); n, l = m.node_tree.nodes, m.node_tree.links; g, s, t = n.new('ShaderNodeNewGeometry'), n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeMapRange'); l.new(g.outputs['Position'], s.inputs[0]); l.new(s.outputs['Z'], t.inputs[0]); t.inputs[1].default_value, t.inputs[2].default_value = z - soft, z + soft; x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.inputs[6].default_value, x.inputs[7].default_value = lin(low), lin(high); f = t.outputs[0]
    if steep: q, e, w = n.new('ShaderNodeSeparateXYZ'), n.new('ShaderNodeMapRange'), n.new('ShaderNodeMath'); l.new(g.outputs['Normal'], q.inputs[0]); l.new(q.outputs['Z'], e.inputs[0]); e.inputs[1].default_value, e.inputs[2].default_value = steep - 0.14, steep + 0.10; w.operation = 'MULTIPLY'; l.new(f, w.inputs[0]); l.new(e.outputs[0], w.inputs[1]); f = w.outputs[0]
    l.new(f, x.inputs[0]); l.new(x.outputs[2], n['Principled BSDF'].inputs['Base Color']); return m


def balls(name, P, r, m, n=8):
    """Many small balls in one mesh: lamps far off, snow in the air."""
    P = np.asarray(P, float); r = np.asarray(r, float).reshape(-1, 1, 1) * np.ones((len(P), 1, 1)); a, b = np.linspace(0, TAU, n, endpoint=False), np.linspace(0, math.pi, n // 2 + 1); unit = np.array([[math.sin(q) * math.cos(p), math.sin(q) * math.sin(p), math.cos(q)] for q in b for p in a]); v = (P[:, None] + unit[None] * r).reshape(-1, 3); k = len(unit); f = np.array([[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(n // 2) for j in range(n)]); return mesh(name, v, (f[None] + np.arange(len(P))[:, None, None] * k).reshape(-1, 4), m)


def rose(at, k, m, face=(0, -1, 0.4), petals=34, seed=0, wide=1.0):
    """Petals laid round one another at the golden angle, each one cupped and turned back at its lip."""
    r = np.random.default_rng(seed); parts = []
    for i in range(petals):
        u = (i + 0.5) / petals; a = i * 2.39996 + r.normal() * 0.08; lean = 0.10 + 1.12 * u ** 1.25; R = 0.05 + 0.30 * u ** 1.1 * wide; L = 0.42 + 0.44 * u; W = 0.20 + 0.36 * u; rows = []
        for t in np.linspace(0, 1, 12):
            w = W * math.sin(math.pi * min(1, 0.16 + 0.80 * t ** 0.8)) ** 0.62; curl = lean + 0.95 * u * max(0, t - 0.62) ** 1.4 * 3 - 0.55 * (1 - u) * t; x0 = R * 0.35 + math.sin(curl) * L * t; z0 = math.cos(curl) * L * t - 0.10 * u + 0.012 * math.sin(i)
            rows.append([(x0 - 0.42 * w * s * s * (1 - 0.5 * u) + 0.012 * math.sin(s * 5 + i) * t, w * s, z0 + 0.02 * math.sin(s * 4 + i * 2) * t) for s in np.linspace(-1, 1, 13)])
        P = np.array(rows); c, s = math.cos(a), math.sin(a); parts.append(sheet('petal', np.stack([P[..., 0] * c - P[..., 1] * s, P[..., 0] * s + P[..., 1] * c, P[..., 2]], -1) * k, m))
    Q = Vector(face).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for o in parts: o.matrix_world = Matrix.Translation(at) @ Q
    return parts


def petal_mat(name, col, deep):
    m = leafy(name, col, deep, 0.34); b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = 0.55; b.inputs['Sheen Weight'].default_value = 0.35; return m


def rose_leaves(P, D, size, m, rng):
    """Leaves with a fold down the middle, one at each point."""
    for p, d in zip(P, D):
        d = np.asarray(d, float); d /= np.linalg.norm(d); a = np.cross(d, rng.standard_normal(3)); a /= np.linalg.norm(a); c = np.cross(a, d); L = size * (0.8 + 0.5 * rng.random()); sheet('leaf', [[tuple(np.asarray(p) + d * L * t + a * L * 0.34 * s * math.sin(math.pi * t ** 0.8) + c * L * (0.10 * abs(s) * math.sin(math.pi * t) - 0.22 * t * t)) for s in np.linspace(-1, 1, 7)] for t in np.linspace(0, 1, 9)], m)


def flakes(n, x, y, z, r, seed, m):
    g = np.random.default_rng(seed); P = np.stack([x[0] + g.random(n) * (x[1] - x[0]), y[0] + g.random(n) * (y[1] - y[0]), z[0] + g.random(n) * (z[1] - z[0])], 1); return balls('snow', P, r * (0.5 + g.random(n)), m, 12)


def fir(at, h, seed, green, bark, snow=None, n=7000):
    r = np.random.default_rng(seed); tube('trunk', [at, (at[0], at[1], at[2] + h * 0.97)], [h * 0.018, h * 0.004], bark, 6); t = r.random(n) ** 0.72; tier = (t * 13) % 1; a = r.random(n) * TAU; R = h * 0.225 * (1 - t) ** 0.92 * (0.62 + 0.42 * (1 - tier)) * np.sqrt(r.random(n)) * (0.92 + 0.10 * np.sin(a * 5 + t * 30)); P = np.stack([at[0] + np.cos(a) * R, at[1] + np.sin(a) * R, at[2] + h * (0.07 + 0.93 * t) - R * 0.36], 1); D = np.stack([np.cos(a), np.sin(a), np.full(n, -0.42)], 1) + r.standard_normal((n, 3)) * 0.25
    quads('fir', P, D, h * 0.052 * (1.1 - 0.6 * t), 0.17, green, r)
    if snow: q = (R > h * 0.225 * (1 - t) ** 0.92 * 0.42) & (r.random(n) < 0.62); quads('snow', P[q] + [0, 0, h * 0.007], D[q] * [1, 1, 0.55], h * 0.050 * (1.1 - 0.6 * t[q]), 0.42, snow, r)


def grand(black, inside, keys, dark, steel, lid=0.62):
    """A concert grand, its player's side at y = 0, the long straight side at the left."""
    rim_ = np.concatenate([[(-0.76, 0.0), (0.76, 0.0), (0.76, 0.42)], curve([(0.76, 0.42), (0.75, 0.70), (0.66, 0.98), (0.48, 1.24), (0.33, 1.52), (0.25, 1.85), (0.17, 2.20), (0.02, 2.50), (-0.24, 2.66), (-0.52, 2.60), (-0.70, 2.38), (-0.76, 2.05)], 8)]); mid = np.array([-0.05, 1.2]); inner = mid + (rim_ - mid) * [0.955, 0.970]; inner = inner[inner[:, 1] > 0.34]; inner = np.concatenate([[(-0.72, 0.34)], inner[inner[:, 0] > -0.72], [(-0.72, 2.0)]]); P = []
    P += [slab('case', rim_[(rim_[:, 1] > 0.30) | (rim_[:, 1] < 0)].tolist() + [], 0.70, 1.02, black, 0.006, [inner])]; P += [box('bed', (-0.76, 0.0, 0.70), (0.76, 0.36, 0.755), black, 0.006), box('floor', (-0.70, 0.36, 0.72), (0.40, 1.9, 0.80), inside), slab('plate', [tuple(p) for p in inner], 0.90, 0.915, inside)]
    for s in (-1, 1): P.append(box('cheek', (s * 0.76 - 0.05 if s > 0 else -0.76, 0.0, 0.70), (0.76 if s > 0 else -0.71, 0.36, 0.93), black, 0.012))
    P += [box('fall', (-0.71, 0.18, 0.80), (0.71, 0.205, 1.0), black, 0.004), box('desk', (-0.50, 0.42, 1.03), (0.50, 0.44, 1.30), black, 0.01), box('page', (-0.235, 0.405, 1.05), (-0.005, 0.415, 1.33), keys), box('page', (0.005, 0.405, 1.05), (0.235, 0.415, 1.33), keys)]
    n = 52; w = 1.40 / n; [P.append(box('key', (-0.70 + i * w + 0.0008, 0.018, 0.775), (-0.70 + (i + 1) * w - 0.0008, 0.18, 0.802), keys, 0.0015)) for i in range(n)]; [P.append(box('black', (-0.70 + (i + 1) * w - 0.0065, 0.075, 0.80), (-0.70 + (i + 1) * w + 0.0065, 0.18, 0.816), dark, 0.002)) for i in range(n - 1) if (i + 5) % 7 not in (2, 6)]
    [P.append(tube('string', [(-0.66 + i * 0.020, 0.55, 0.935), (-0.66 + i * 0.020 - 0.0006 * i, min(2.45, 2.46 - max(0, i - 12) * 0.030), 0.935)], 0.0014, steel, 4)) for i in range(62)]
    for x, y in ((-0.60, 0.28), (0.60, 0.28), (-0.30, 2.20)): P.append(lathe('leg', [(0.0, 0.70), (0.070, 0.70), (0.070, 0.60), (0.052, 0.56), (0.040, 0.16), (0.052, 0.12), (0.030, 0.09), (0.034, 0.06), (0.034, 0.0), (0.0, 0.0)], black, (x, y, 0), 28))
    P += [tube('lyre', [(s * 0.11, 0.36, 0.70), (s * 0.13, 0.34, 0.50), (s * 0.05, 0.32, 0.22), (s * 0.07, 0.32, 0.10)], 0.012, black, 10) for s in (-1, 1)] + [box('pedals', (-0.13, 0.28, 0.07), (0.13, 0.36, 0.11), black, 0.006)] + [box('pedal', (x - 0.012, 0.18, 0.075), (x + 0.012, 0.30, 0.085), steel, 0.003) for x in (-0.07, 0, 0.07)]
    if lid: L = slab('lid', [tuple(p) for p in rim_ if p[1] > 0.40] + [(-0.76, 0.42)], 0.0, 0.022, black, 0.005); L.matrix_world = Matrix.Translation((-0.76, 0, 1.03)) @ Matrix.Rotation(-lid, 4, 'Y') @ Matrix.Translation((0.76, 0, 0.011)); q = (0.70 + 0.76) * 0.93; P += [L, tube('prop', [(0.62, 0.86, 1.00), (-0.76 + q * math.cos(lid), 0.80, 1.03 + q * math.sin(lid))], 0.009, black, 8)]
    return P


def wet(m, rough=0.06):
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.02; return m


def experience(ratio):
    """A grand piano standing in still water while the day breaks round it."""
    S = fresh(ratio, 160, 40, (-0.55, -7.2, 1.55), (-0.05, 0, 1.62)); world(S, '#8f8fc0', 0.45); backdrop('rosy', 420, 460, 430, -150, 1.12, x=6)
    lamp('SUN', (30, 200, 26), (0, 0, 0), '#ffc0a0', 4.2, 0.03); lamp('AREA', (-5, -7, 5), (0, 0, 1), '#8fb0ff', 240, 5); lamp('AREA', (4.5, -3.2, 2.6), (0, 0, 1.0), '#ffd3c0', 150, 2.0); water('#1a2036', 1.4, 0.10, 0.015, 1.8, 420)
    for y, b, h, s, c, k in ((400, -2, 34, 3, '#c98fa8', 0.9), (300, -4, 24, 8, '#9a78a4', 0.72), (210, -6, 15, 15, '#5f5486', 0.52)): ridge(y, -300, 300, b, h, s, flat(c, k))
    turned(grand(mat('black', '#0b0a10', 0.10, Coat_Weight=1.0, Coat_Roughness=0.03), mat('plate', '#aeb4c4', 0.32, 0.9), mat('ivory', '#f6f0e8', 0.35), mat('ebony', '#0c0a0f', 0.25), mat('steel', '#d3d8e2', 0.25, 1.0)), (1.32, 0.40, -0.03), math.pi / 2 + 0.22, k=1.0)
    black = mat('stool', '#0b0a10', 0.2, Coat_Weight=0.8); st = [box('seat', (-0.34, -0.17, 0.42), (0.34, 0.17, 0.52), mat('hide', '#2a1420', 0.5, bump=(30, 0.2)), 0.03), box('frame', (-0.35, -0.18, 0.36), (0.35, 0.18, 0.42), black, 0.01)] + [tube('leg', [(x, y, 0.0), (x, y, 0.38)], [0.016, 0.026], black, 10) for x in (-0.3, 0.3) for y in (-0.14, 0.14)]; turned(st, (2.05, 0.30, -0.03), math.pi / 2 + 0.10)
    # Birds going up out of the lid, larger as they come.
    wing = flat('#2a2140', 0.55); r = np.random.default_rng(3)
    for i in range(15): u = i / 14; p = Vector((-0.45 - 0.55 * math.sin(u * 5) - 0.7 * u, 1.5 + 2.5 * u, 2.55 + 2.7 * u ** 1.1)); a = 0.5 + 0.6 * r.random(); b = 0.30 + 0.10 * r.random(); f = 0.25 + 0.75 * r.random(); parts = [sheet('wing', [[(s * b * t * math.cos(a * f), (0.055 - 0.11 * v) * (1 - t ** 2) + 0.045 * t, b * t * math.sin(a * f) - 0.10 * t * t) for v in (0, 0.5, 1)] for t in np.linspace(0, 1, 8)], wing) for s in (-1, 1)] + [lathe('bird', [(0.0005, -0.11), (0.018, -0.06), (0.022, 0.0), (0.014, 0.06), (0.0005, 0.085)], wing, n=10, rot=(math.pi / 2, 0, 0))]; turned(parts, p, -0.5 + r.normal() * 0.3, r.normal() * 0.2, r.normal() * 0.25, 0.72)
    return S


def coin(m, k=1.0, seed=0):
    r = 0.0145 * k; P = [lathe('coin', [(0.0002, 0.0009), (r * 0.80, 0.0009), (r * 0.84, 0.0013), (r * 0.97, 0.0013), (r, 0.0006), (r, -0.0006), (r * 0.97, -0.0013), (r * 0.84, -0.0013), (r * 0.80, -0.0009), (0.0002, -0.0009)], m, n=40)]; q = [(math.cos(i / 16 * TAU) * r * (0.62 if i % 2 == 0 else 0.30), math.sin(i / 16 * TAU) * r * (0.62 if i % 2 == 0 else 0.30)) for i in range(16)]; return P + [slab('star', q, -0.0012, 0.0014, m, 0.0002)]


def witcher(ratio):
    """What the singer was paid: a purse of silver, a mug, a candle, his lute behind them."""
    S = fresh(ratio, 220, 58, (0.03, -0.86, 0.36), (0.0, 0.02, 0.135)); world(S, '#2a3444', 0.10); r = np.random.default_rng(12); wood, plank = mat('wood', '#4a2f22', 0.42, bump=(26, 0.25), vary=('#2f1c14', 7), Coat_Weight=0.25), mat('plank', '#2f2622', 0.85, bump=(18, 0.5), vary=('#1c1716', 4))
    [box('board', (x, -0.8, -0.03), (x + 0.158, 0.55, 0.0), wood, 0.004) for x in np.arange(-0.96, 0.9, 0.16)]; [box('wall', (x, 0.62, -0.4), (x + 0.176, 0.66, 1.2), plank, 0.006) for x in np.arange(-1.0, 1.0, 0.18)]
    silver, old = mat('silver', '#d9dde4', 0.22, 1.0, bump=(400, 0.10)), mat('old', '#a9b0ba', 0.34, 1.0, bump=(300, 0.14)); pewter = mat('pewter', '#8d949e', 0.34, 1.0, bump=(60, 0.08))
    # The candle in its dish, half burnt, and its flame.
    cx, cy = -0.205, 0.10; lathe('dish', [(0.0, 0.0), (0.070, 0.0), (0.078, 0.006), (0.080, 0.014), (0.076, 0.014), (0.068, 0.008), (0.026, 0.008), (0.024, 0.030), (0.028, 0.034), (0.022, 0.034), (0.020, 0.012), (0.0, 0.012)], pewter, (cx, cy, 0)); wax = mat('wax', '#f0e6da', 0.45, Subsurface_Weight=0.6, Subsurface_Radius=(0.02, 0.012, 0.008), Subsurface_Scale=1.0)
    lathe('candle', [(0.0, 0.010), (0.0185, 0.010), (0.0190, 0.10), (0.0180, 0.172), (0.0150, 0.176), (0.010, 0.168), (0.0, 0.165)], wax, (cx, cy, 0), 40); [tube('run', [(cx + 0.0185 * math.cos(a), cy + 0.0185 * math.sin(a), 0.174), (cx + 0.0205 * math.cos(a), cy + 0.0205 * math.sin(a), 0.174 - l * 0.5), (cx + 0.0205 * math.cos(a), cy + 0.0205 * math.sin(a), 0.174 - l)], [0.003, 0.0034, 0.0048], wax, 8) for a, l in ((-1.2, 0.06), (-0.3, 0.035), (-2.2, 0.09), (2.4, 0.04), (0.8, 0.07))]; tube('wick', [(cx, cy, 0.165), (cx + 0.001, cy, 0.182)], 0.0012, mat('wick', '#120d0c'), 6)
    lathe('flame', [(0.0004, 0.0), (0.0062, 0.008), (0.0078, 0.016), (0.0058, 0.030), (0.0024, 0.044), (0.0003, 0.054)], flat('#ffc08a', 34), (cx, cy, 0.178), 24); lamp('POINT', (cx, cy - 0.01, 0.215), (0, 0, 0), '#ffa468', 7.0, 0.012); lamp('AREA', (0.8, -0.9, 0.9), (0, 0, 0.1), '#7fa6d6', 9, 0.6); lamp('AREA', (-0.7, 0.3, 0.8), (0, 0, 0.1), '#8fb0e0', 4, 0.3); card((0.12, 0.27, 0.50), (0.10, -0.15, 0.0), '#e6ecf6', 3.2, 0.50); card((-0.10, -0.95, 0.80), (0.0, -0.25, 0.0), '#dfe8f6', 5.0, 0.45)
    # The purse on its side, drawn neck and pleats, silver running out of it.
    hide = mat('hide', '#3a5450', 0.72, bump=(70, 0.40), vary=('#26403e', 16), Sheen_Weight=0.4); q = np.linspace(0, TAU, 120, endpoint=False); prof = [(0.0005, -0.150), (0.045, -0.146), (0.078, -0.122), (0.094, -0.080), (0.092, -0.035), (0.070, 0.004), (0.040, 0.030), (0.031, 0.044), (0.040, 0.062), (0.052, 0.080), (0.050, 0.082), (0.036, 0.060), (0.026, 0.044), (0.034, 0.028)]; prof = curve(prof, 5); full = lambda a, R, z: R * (1 + 0.15 * min(1, max(0, (z + 0.030) / 0.055)) * math.sin(a * 15 + 0.6 * math.sin(a * 2)) * (0.6 + 0.4 * math.sin(a * 3)) + (0.045 * math.sin(a * 2 + 1 + z * 9) + 0.030 * math.sin(a * 5 + z * 40)) * min(1, R / 0.05)); rows = [[(full(a, R, z) * math.cos(a), full(a, R, z) * math.sin(a), z) for a in q] for R, z in prof]
    bag = [sheet('purse', rows, hide, close_u=True), tube('cord', [(0.034 * math.cos(a), 0.034 * math.sin(a), 0.044 + 0.002 * math.sin(a * 3)) for a in np.linspace(0, TAU * 2, 60)], 0.0035, mat('cord', '#b9a99a', 0.8), 8)]; turned(bag, (0.135, 0.035, 0.080), 0.30, 1.86, 0.0); [tube('lace', curve([(0.125, -0.012, 0.075), (0.185, -0.07, 0.03), (0.225, -0.10, 0.004), (0.205, -0.17, 0.004), (0.245 + d, -0.205, 0.004)], 10), 0.003, mat('cord%d' % d, '#b9a99a', 0.8), 8) for d in (0.0, 0.03)]
    # Coins: a slope of them from the mouth, stacks, a few rolled away.
    for i in range(86): u = r.random() ** 0.8; a = -math.pi / 2 - 0.25 + r.normal() * 0.42; d = 0.02 + 0.20 * u; p = (0.10 + math.cos(a) * d * 1.15, -0.055 + math.sin(a) * d, 0.0018 + max(0.0, 0.034 * (1 - u) ** 1.3) * r.random()); t = 0.55 * (1 - u) + 0.05; turned(coin((silver, old, silver)[i % 3], 0.94 + 0.12 * r.random()), p, r.random() * TAU, r.normal() * t, r.normal() * t)
    for x, y, n in ((-0.080, -0.115, 9), (-0.118, -0.070, 5), (0.235, -0.255, 4)): [turned(coin((old, silver)[j % 2]), (x + r.normal() * 0.0012, y + r.normal() * 0.0012, 0.0013 + j * 0.0027), r.random() * TAU) for j in range(n)]
    [turned(coin(silver), (x, y, 0.0015), i) for i, (x, y) in enumerate(((-0.16, -0.24), (-0.10, -0.34), (0.03, -0.36), (0.14, -0.33), (-0.21, -0.12), (0.26, -0.19)))]
    # The mug.
    body = [(0.0, 0.004), (0.050, 0.0), (0.056, 0.004), (0.054, 0.012), (0.049, 0.018), (0.046, 0.075), (0.043, 0.125), (0.046, 0.134), (0.045, 0.138), (0.040, 0.134), (0.040, 0.030), (0.0, 0.026)]; lathe('mug', body, pewter, (-0.045, 0.165, 0), 56); [lathe('hoop', [(0.0475, z - 0.004), (0.0505, z), (0.0475, z + 0.004)], pewter, (-0.045, 0.165, 0), 56) for z in (0.040, 0.100)]; tube('ear', curve([(-0.001, 0.150, 0.118), (0.032, 0.140, 0.112), (0.036, 0.138, 0.070), (0.002, 0.150, 0.036)], 10), 0.0052, pewter, 12); lathe('ale', [(0.0, 0.120), (0.0405, 0.120)], mat('foam', '#e9ddcc', 0.8, bump=(120, 0.6)), (-0.045, 0.165, 0), 40)
    # The lute, its face to us, leaning on the wall.
    half = curve([(0.0, -0.20), (0.075, -0.188), (0.128, -0.130), (0.140, -0.050), (0.118, 0.050), (0.070, 0.140), (0.028, 0.196)], 8); out = np.concatenate([half, (half * [-1, 1])[::-1][:-1]]); face, rib, ebony = mat('face', '#c08a60', 0.42, bump=(60, 0.05), vary=('#a8714a', 14), Coat_Weight=0.4), mat('rib', '#5a2a1c', 0.35, Coat_Weight=0.5), mat('neck', '#1d1412', 0.35); hole = [(0.036 * math.cos(a), 0.010 + 0.036 * math.sin(a)) for a in np.linspace(0, TAU, 40, endpoint=False)]
    L = [slab('front', out.tolist(), 0.0, 0.004, face, 0.0008, [hole]), slab('side', (out * 1.012).tolist(), -0.035, 0.0005, rib, 0.002), tube('edge', [(*p, 0.003) for p in np.concatenate([out, out[:1]])], 0.0026, rib, 8), slab('neck', [(-0.026, 0.185), (0.026, 0.185), (0.020, 0.460), (-0.020, 0.460)], 0.002, 0.012, ebony, 0.002), box('bridge', (-0.048, -0.118, 0.004), (0.048, -0.106, 0.012), ebony, 0.002)] + [tube('rose', [(R * math.cos(a) * 0.036, 0.010 + R * math.sin(a) * 0.036, 0.002) for a in np.linspace(0, TAU, 40)], 0.0012, rib, 6) for R in (0.35, 0.68, 1.0)] + [tube('rose', [(0.036 * math.cos(a) * t, 0.010 + 0.036 * math.sin(a) * t, 0.002) for t in (0.1, 1)], 0.0012, rib, 6) for a in np.arange(12) * TAU / 12]
    L += [tube('string', [((i - 4.5) * 0.0082, -0.112, 0.013), ((i - 4.5) * 0.0036, 0.462, 0.016)], 0.0006, silver, 4) for i in range(10)] + [tube('fret', [(-0.026, y, 0.0135), (0.026, y, 0.0135)], 0.0009, mat('gut', '#d9c9b4'), 5) for y in (0.225, 0.262, 0.297, 0.330, 0.361, 0.390)]; head = [slab('box', [(-0.020, 0.0), (0.020, 0.0), (0.015, 0.125), (-0.015, 0.125)], -0.006, 0.010, ebony, 0.002)] + [tube('peg', [(s * 0.014, 0.018 + i * 0.022, 0.002), (s * 0.040, 0.018 + i * 0.022, 0.002), (s * 0.050, 0.018 + i * 0.022, 0.002)], [0.0024, 0.0030, 0.0056], rib, 8) for s in (-1, 1) for i in range(5)]; turned(head, (0, 0.458, 0.006), 0, -0.9); turned(L + head, (0.120, 0.375, 0.215), 0.0, 1.32, 0.0); bpy.context.view_layer.update()
    for o in L + head: o.matrix_world = Matrix.Translation((0.120, 0, 0)) @ Matrix.Rotation(0.22, 4, 'Y') @ Matrix.Translation((-0.120, 0, 0)) @ o.matrix_world
    return S


def northshore(ratio):
    """The mountains over the bay by night, their ski runs lit, the town along the water."""
    S = fresh(ratio, 200, 50, (0, 0, 7), (0, 100, 21.0)); world(S, '#1c3a66', 0.30); backdrop('bluehour', 900, 900, 860, -170, 1.0); lamp('SUN', (-260, -120, 260), (0, 300, 40), '#a9c8ff', 1.5, 0.02); lamp('SUN', (300, 500, 120), (0, 300, 40), '#7f8fe0', 0.6, 0.05)
    peaks = ((-14, 440, 92, 128), (92, 455, 80, 112), (-112, 445, 70, 104), (205, 470, 66, 110), (-215, 460, 68, 110))
    def high(x, y): return np.max([h * np.exp(-np.hypot((x - a) / w, (y - b) / 100) ** 1.5 * 1.5) for a, b, h, w in peaks], 0) + (fractal(x / 58, y / 58, 3, 7, True) - 0.25) * 24 * np.clip((y - 250) / 90, 0, 1) - 6 + 9 * np.clip((y - 262) / 60, 0, 1)
    land('mountains', -330, 330, 250, 520, high, by_height('alp', '#152638', '#eef4ff', 47, 13, 0.75, 0.52), 760); r = np.random.default_rng(6)
    runs = [curve(p, 16) for p in ([(-14, 396), (4, 372), (-22, 350), (6, 330), (-14, 308), (2, 288)], [(20, 398), (36, 374), (22, 352), (44, 332), (34, 306)], [(84, 414), (100, 390), (80, 366), (98, 344), (88, 318), (98, 294)], [(-104, 406), (-122, 384), (-100, 362), (-118, 340), (-106, 312), (-114, 290)], [(-60, 372), (-50, 350), (-68, 330), (-58, 306)])]
    n = 26000; x, y = r.random(n) * 560 - 280, 262 + r.random(n) * 130; z = high(x, y); off = np.min([np.hypot(x[:, None] - Q[:, 0], y[:, None] - Q[:, 1]).min(1) for Q in runs], 0); q = (off > 4.6) & (z > 2) & (z < 44 + 9 * r.random(n)); P = np.stack([x, y, z], 1)[q]; quads('firs', np.repeat(P, 3, 0), np.repeat([[0, 0, 1.0]], len(P) * 3, 0) + r.standard_normal((len(P) * 3, 3)) * 0.10, 5.2 + 3 * r.random(len(P) * 3), 0.16, mat('firs', '#0d1f26', 0.9), r)
    # Runs come down the face in long turns; lamps stand along them.
    glow, spill, L = flat('#ffdcbc', 24), flat('#fff2ec', 0.85), []
    for Q in runs:
        Z = high(Q[:, 0], Q[:, 1]); d = np.gradient(Q, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); s = np.stack([-d[:, 1], d[:, 0]], 1); sheet('run', [[(*(p + v * w * (2.0 + 1.4 * i / len(Q))), high(*(p + v * w * (2.0 + 1.4 * i / len(Q)))) + 1.3) for w in np.linspace(-1, 1, 5)] for i, (p, v) in enumerate(zip(Q, s))], spill); L += [(*(p + v * 3.2 * k), z + 4.6) for i, (p, v, z) in enumerate(zip(Q, s, Z)) if i % 4 == 0 for k in ((-1) ** (i // 4),)]
    balls('lamps', L, 0.55, glow)
    # The town: towers and low houses, their windows in rows, about half of them lit.
    walls = [mat(f'house{i}', c, 0.8) for i, c in enumerate(('#26344c', '#33304a', '#1f3a48'))]; tint = ('#ffc08c', '#ffe0c0', '#ff9a7c', '#9fd0ff'); lit_ = [[] for _ in tint]
    def house(x, y, w, h):
        g = 1.0 + max(0, y - 240) * 0.35; box('house', (x - w, y, 0), (x + w, y + 5, g + h), walls[int(r.integers(3))]); nx, nz = max(2, int(w * 2 / 1.25)), max(1, int(h / 1.7)); own = int(r.choice(4, p=(0.45, 0.30, 0.13, 0.12)))
        [lit_[own if r.random() < 0.8 else int(r.integers(4))].extend([(px - 0.36, y - 0.1, pz), (px + 0.36, y - 0.1, pz), (px + 0.36, y - 0.1, pz + 0.85), (px - 0.36, y - 0.1, pz + 0.85)]) for i in range(nx) for j in range(nz) if r.random() < 0.5 for px, pz in ((x - w + (i + 0.5) * 2 * w / nx, g + 0.5 + j * 1.7),)]
    for x in np.linspace(-88, 88, 58): house(x + r.normal() * 1.2, 250 + r.random() * 12, 1.8 + r.random() * 1.4, 4 + r.random() * 6)
    for x in np.concatenate([np.linspace(-58, 58, 17), [-9, 4, 21]]): house(x + r.normal() * 1.6, 238 + r.random() * 9, 2.1 + r.random() * 1.5, (9 + 19 * r.random()) * (1.1 - 0.5 * abs(x) / 60))
    [mesh('windows', P, np.arange(len(P)).reshape(-1, 4), flat(c, k), True) for P, c, k in zip(lit_, tint, (5.0, 4.5, 5.0, 4.0))]
    balls('quay', [(x, 231, 1.3) for x in np.arange(-170, 171, 5.2)], 0.36, flat('#ffcfa8', 18)); box('shore', (-400, 230, -1), (400, 262, 0.9), mat('shore', '#101a28', 0.9)); water('#050f20', 0.35, 0.55, 0.05, 3.2, 600)
    # A sailing boat coming in, white against the lights.
    hull, spar = mat('hull', '#d9dee6', 0.4), mat('mast', '#8a93a0', 0.4); bx, by = -6.0, 50.0; boat((bx, by, 0.0), 1.15, 1.8, hull, spar); tube('mast', [(bx, by, 0.7), (bx + 0.1, by, 9.6)], [0.07, 0.04], spar, 8); tube('boom', [(bx, by, 1.9), (bx - 3.6, by + 0.6, 1.8)], 0.05, spar, 8)
    canvas = leafy('sail', '#dfe7f2', '#ffffff', 0.45); [sheet('sail', [[(bx + 0.08 + side * (0.1 + (1 - t) * u * wide), by + 0.7 * math.sin(math.pi * u) * (1 - t), low + t * high_ - 0.15 * u) for u in np.linspace(0, 1, 12)] for t in np.linspace(0, 1, 12)], canvas) for side, wide, low, high_ in ((-1, 3.4, 2.0, 7.2), (1, 2.3, 1.7, 6.0))]; lathe('light', [(0.0, 0.0), (0.09, 0.05), (0.09, 0.20), (0.0, 0.25)], flat('#ffd9b8', 30), (bx + 0.1, by, 9.6), 10)
    return S


def careless(ratio):
    """A silver saxophone on wine velvet, and the rose somebody left on it."""
    S = fresh(ratio, 256, 66, (0.05, -2.35, 0.62), (0.0, 0.0, 0.345)); world(S, '#3a1c2c', 0.18); velvet = mat('velvet', '#5a0f26', 0.9, vary=('#7a1734', 9), Sheen_Weight=1.0, Sheen_Roughness=0.35); velvet.node_tree.nodes['Principled BSDF'].inputs['Sheen Tint'].default_value = lin('#ff7a98')
    x = np.linspace(-1.6, 1.6, 420); s = np.linspace(0, 1, 90); X, Q = np.meshgrid(x, s); Y = np.where(Q < 0.55, 0.55 + 0 * Q, 0.55 - 0.46 * (Q - 0.55) / 0.45 * 3.2); foot = np.where(Q < 0.55, 0, np.maximum(np.exp(-((X - 0.02) / 0.24) ** 2 - ((Y - 0.16) / 0.16) ** 2), 0.8 * np.exp(-((X - 0.08) / 0.34) ** 4 - ((Y + 0.27) / 0.16) ** 4))); fold = (0.055 * np.sin(X * 13 + 0.9 * np.sin(X * 3.1)) + 0.022 * np.sin(X * 29 + 1.3)) * (1 - 0.85 * foot); Z = np.where(Q < 0.55, 2.0 * (1 - Q / 0.55), 0.0); k = np.exp(-((Q - 0.55) / 0.05) ** 2); Y = Y - 0.10 * k; Z = Z + 0.05 * k; lay = np.clip((Q - 0.55) / 0.12, 0, 1); V = np.stack([X + 0.02 * np.sin(Q * 9 + X * 4), Y + fold * (1 - lay), Z + (fold * 0.42 + 0.020 * np.sin(Q * 40 + 3 * np.sin(X * 5)) * (1 - 0.6 * foot)) * lay], -1); sheet('velvet', V, velvet); floor = V[lay[:, 0] > 0.7].reshape(-1, 3)
    def on(x, y): d = np.hypot(floor[:, 0] - x, floor[:, 1] - y); j = np.argsort(d)[:6]; w = 1 / (d[j] + 1e-4); return float((floor[j, 2] * w).sum() / w.sum())
    lamp('AREA', (-1.5, -1.6, 1.9), (0, 0, 0.4), '#ffd9cf', 62, 0.8); lamp('AREA', (1.5, -0.5, 1.1), (0, 0, 0.4), '#8fb4ff', 46, 0.4); lamp('AREA', (0.3, -2.0, 0.15), (0, 0, 0.3), '#ff9fae', 9, 0.6); card((-1.3, -1.1, 0.7), (0, 0.2, 0.35), '#f4f1ff', 26, 0.7); card((0.9, -1.5, 0.9), (0.05, 0.2, 0.3), '#eef4ff', 22, 0.5)
    silver, dark, pearl = mat('silver', '#d3d8e0', 0.17, 1.0, bump=(7, 0.03)), mat('tarnish', '#8a92a0', 0.26, 1.0), mat('pearl', '#f3eef2', 0.2, Coat_Weight=1.0); P = []
    # Down the body, round the bow, up into the bell: one bore that opens all the way.
    line = curve([(-0.085, 0, 0.700), (-0.080, 0, 0.55), (-0.073, 0, 0.39), (-0.066, 0, 0.24), (-0.054, 0, 0.140), (-0.012, 0, 0.062), (0.055, 0, 0.046), (0.120, 0, 0.090), (0.150, 0, 0.165), (0.168, -0.004, 0.260), (0.192, -0.014, 0.350), (0.222, -0.030, 0.420)], 16); u = np.linspace(0, 1, len(line)); rad = 0.0180 + 0.043 * u ** 1.05 + 0.060 * np.clip((u - 0.84) / 0.16, 0, 1) ** 2.3; P.append(tube('horn', [tuple(p) for p in line], rad, silver, 48)); e, d = Vector(line[-1]), (Vector(line[-1]) - Vector(line[-3])).normalized(); Rm = Vector(d).to_track_quat('Z', 'Y').to_matrix().to_4x4(); R1 = float(rad[-1])
    lip = lathe('lip', [(R1 - 0.002, -0.002), (R1 + 0.006, 0.004), (R1 + 0.008, 0.008), (R1 + 0.004, 0.011), (R1 - 0.003, 0.008), (R1 * 0.70, -0.045), (R1 * 0.48, -0.105)], silver, n=72); lip.matrix_world = Matrix.Translation(e) @ Rm; P.append(lip)
    # The neck and its mouthpiece.
    P.append(tube('neck', curve([(-0.085, 0, 0.700), (-0.086, 0, 0.738), (-0.105, 0, 0.772), (-0.150, 0, 0.788), (-0.205, 0, 0.778), (-0.250, 0, 0.755)], 12), np.linspace(0.0185, 0.0100, 61), silver, 24)); P.append(tube('mouth', [(-0.238, 0, 0.762), (-0.262, 0, 0.748), (-0.300, 0, 0.722), (-0.330, 0, 0.700)], [0.0145, 0.0172, 0.0150, 0.0050], mat('ebonite', '#0c0a0e', 0.18, Coat_Weight=0.6), 20)); P.append(tube('clip', [(-0.272, 0, 0.7415), (-0.292, 0, 0.7280)], 0.0184, dark, 24)); front_ = lambda t: (np.array([np.interp(t, u, line[:, j]) for j in range(3)]), float(np.interp(t, u, rad)))
    for t in (0.006, 0.026, 0.345, 0.80): c, r_ = front_(t); o = lathe('ring', [(r_ - 0.002, -0.007), (r_ + 0.004, -0.004), (r_ + 0.004, 0.004), (r_ - 0.002, 0.007)], dark, n=48); o.matrix_world = Matrix.Translation(c) @ Vector(front_(t + 0.02)[0] - c).to_track_quat('Z', 'Y').to_matrix().to_4x4(); P.append(o)
    def cup(t, r_, side=0.0, lift=0.012, stud=False):
        """A key on the bore: the cup, its arm to the rod, sometimes a pearl for the finger."""
        c, R_ = front_(t); n_ = Vector((math.sin(side), -math.cos(side), 0)); p = Vector(c) + n_ * (R_ + lift); Mx = Matrix.Translation(p) @ n_.to_track_quat('Z', 'Y').to_matrix().to_4x4(); o = [lathe('cup', [(0.0, 0.0045), (r_ * 0.55, 0.0045), (r_ * 0.62, 0.0065), (r_ * 0.90, 0.0065), (r_, 0.003), (r_, -0.004), (r_ * 0.8, -0.006), (0.0, -0.006)], silver, n=36)] + ([lathe('stud', [(0.0, 0.010), (r_ * 0.36, 0.0085), (r_ * 0.46, 0.0055), (r_ * 0.46, 0.0)], pearl, n=24)] if stud else [])
        for q in o: q.matrix_world = Mx
        return p, o
    for i, (t, r_, stud) in enumerate(((0.070, 0.0125, False), (0.112, 0.0155, True), (0.156, 0.0170, True), (0.202, 0.0180, True), (0.250, 0.0180, False), (0.302, 0.0205, True), (0.354, 0.0220, True), (0.408, 0.0235, True), (0.462, 0.0250, False), (0.520, 0.0280, False))):
        p, o = cup(t, r_, 0.10, 0.012, stud); P += o; P.append(tube('arm', [tuple(p + Vector((r_ * 0.6, -0.004, 0))), tuple(p + Vector((r_ + 0.012, 0.002, 0.002)))], 0.0030, dark, 8))
    for t, r_, sd in ((0.735, 0.036, 0.35), (0.815, 0.039, 0.45), (0.655, 0.033, 0.0)):
        p, o = cup(t, r_, sd, 0.013); P += o; n_ = Vector((math.sin(sd), -math.cos(sd), 0)); a_, b_ = Vector((0, 0, 1)), n_.cross(Vector((0, 0, 1))); far = lambda a, k, q: tuple(p + (a_ * math.sin(a) + b_ * math.cos(a)) * r_ * k + n_ * q)
        if sd: P += [tube('guard', [far(a, 0.80, 0.017) for a in np.linspace(0, TAU, 40)], 0.0028, dark, 8)] + [tube('foot', [far(a, 0.80, 0.017), far(a, 1.16, 0.010), far(a, 1.16, -0.020)], 0.0028, dark, 8) for a in (0.5, 2.6, 4.7)]
    for dx, z0, z1 in ((0.034, 0.30, 0.67), (0.046, 0.19, 0.46), (-0.036, 0.32, 0.61)): P.append(tube('rod', [(-0.078 + dx, -0.038, z1), (-0.068 + dx + (0.010 if dx > 0 else -0.008), -0.046, z0)], 0.0032, dark, 10)); [P.append(lathe('post', [(0.0, 0.006), (0.0048, 0.003), (0.0048, -0.003), (0.0, -0.006)], silver, (-0.078 + dx + (0.010 if dx > 0 else -0.008) * (1 - v), -0.038 - 0.008 * (1 - v), z0 + (z1 - z0) * v), 14)) for v in (0, 0.33, 0.66, 1)]
    P += [tube('side', curve([(-0.038, -0.036, 0.58 - i * 0.050), (-0.014, -0.042, 0.57 - i * 0.050), (0.004, -0.032, 0.545 - i * 0.050)], 6), [0.0035] * 6 + [0.006] * 7, silver, 10) for i in range(3)] + [tube('stay', [(-0.040, 0, 0.275), (0.130, -0.004, 0.290)], 0.006, silver, 12), lathe('stayring', [(0.018, -0.003), (0.022, 0.0), (0.018, 0.003)], silver, (0.045, 0, 0.283), 24, (math.pi / 2, 0, 0))]
    turned(P, (-0.050, 0.170, 0.0), 0.12, -0.40, 0.12); low = min((q := P[0].matrix_world @ v.co).z - on(q.x, q.y) for v in list(P[0].data.vertices)[::5] if (P[0].matrix_world @ v.co).z < 0.08)
    for o in P: o.matrix_world = Matrix.Translation((0, 0, -low - 0.012)) @ o.matrix_world
    # The rose lies across the foot of it.
    red, green = petal_mat('red', '#a30d2c', '#e0405c'), leafy('green', '#2c5c3c', '#6fa86a', 0.3); h = (-0.185, -0.285, 0.085); rose(h, 0.115, red, (-0.45, -0.70, 0.62), 36, 4); r = np.random.default_rng(3); stem = curve([(-0.150, -0.250, 0.055), (-0.06, -0.23, 0.030), (0.08, -0.245, 0.026), (0.215, -0.215, 0.030), (0.330, -0.225, 0.028)], 12); stem[:, 2] = np.maximum(np.convolve(np.pad([on(a, b) for a, b in stem[:, :2]], 4, mode='edge'), np.ones(9) / 9, 'valid') + 0.007, np.linspace(0.055, -0.05, len(stem))); tube('stem', [tuple(p) for p in stem], 0.0046, mat('stem', '#3a5a34', 0.6), 10); rose_leaves([stem[14], stem[18], stem[27], stem[32], stem[33]], [(-0.2, -0.9, 0.25), (0.3, 0.7, 0.6), (0.4, -0.9, 0.2), (0.6, 0.6, 0.5), (0.8, -0.6, 0.35)], 0.095, green, r); [tube('sepal', curve([(h[0] + 0.030, h[1] + 0.034, h[2] - 0.030), (h[0] + 0.02 + 0.05 * math.cos(a), h[1] + 0.02 + 0.03 * math.sin(a), h[2] - 0.045), (h[0] + 0.07 * math.cos(a), h[1] + 0.05 * math.sin(a), h[2] - 0.065)], 5), np.linspace(0.006, 0.001, 11), green, 6) for a in np.arange(5) * TAU / 5]
    for px, py, a in ((0.12, -0.40, 0.4), (-0.02, -0.46, 1.9), (0.245, -0.34, 3.0), (-0.33, -0.40, 4.4)):
        bed = max(on(px + a_, py + b_) for a_ in (-0.02, 0, 0.02) for b_ in (-0.015, 0, 0.015)); sheet('fallen', [[(px + (t - 0.5) * 0.075 * math.cos(a) - s_ * 0.032 * math.sin(math.pi * (0.12 + 0.76 * t)) * math.sin(a), py + (t - 0.5) * 0.075 * math.sin(a) + s_ * 0.032 * math.sin(math.pi * (0.12 + 0.76 * t)) * math.cos(a), bed + 0.003 + 0.012 * s_ * s_ + 0.009 * (2 * t - 1) ** 2) for s_ in np.linspace(-1, 1, 9)] for t in np.linspace(0, 1, 9)], red)
    return S


def lighthouse(ratio):
    """A lamp kept lit on the last rock, for whoever is still out there."""
    S = fresh(ratio, 180, 40, (0, 0, 3.0), (2.0, 100, 16.5)); world(S, '#4a5a86', 0.42); backdrop('dusk', 900, 960, 840, -150, 1.05); lamp('SUN', (-300, 420, 60), (0, 0, 0), '#ff9f8a', 2.2, 0.04); lamp('SUN', (120, -200, 200), (0, 0, 0), '#8fb0ff', 0.9, 0.3); water('#0c2134', 0.45, 1.05, 0.05, 2.6, 700)
    cx, cy = 14.0, 88.0; shape = lambda x, y: 11.0 * np.exp(-(((x - cx - 3) / 17) ** 2 + ((y - cy) / 14) ** 2) ** 1.5) + 7.0 * np.exp(-(((x - cx - 26) / 16) ** 2 + ((y - cy - 6) / 13) ** 2)) + (fractal(x / 9, y / 9, 5, 6, True) - 0.35) * 5.4 * np.exp(-(((x - cx - 10) / 32) ** 2 + ((y - cy) / 19) ** 2)) - 2.6
    def rocky(x, y): z = shape(x, y); return np.where(z > -1.5, np.floor(z / 1.1 + fractal(x / 6, y / 6, 9, 3) * 0.9) * 1.1 * 0.55 + z * 0.45, z)
    top = float(shape(np.array(cx), np.array(cy))) - 0.9; land('rock', cx - 45, cx + 60, cy - 32, cy + 34, lambda x, y: np.where(np.hypot(x - cx, y - cy) < 5, np.minimum(rocky(x, y), top + 0.6), rocky(x, y)), mat('rock', '#4a4a5c', 0.8, bump=(1.4, 0.8), vary=('#7f7684', 0.35)), 420)
    white, red, glass, dark = mat('white', '#ece6e4', 0.6, bump=(3, 0.10), vary=('#cfc6ca', 0.8)), mat('red', '#b03a40', 0.55, bump=(3, 0.1)), flat('#ffe9cf', 60), mat('iron', '#23222c', 0.5); H = 25.0; w = lambda t: 3.3 - 1.25 * t ** 0.8
    for i in range(5): a, b = i / 5, (i + 1) / 5; lathe('tower', [(w(t), top + H * t) for t in np.linspace(a, b, 6)], red if i % 2 else white, (cx, cy, 0), 64)
    z = top + H; lathe('gallery', [(2.0, z - 0.7), (3.1, z - 0.1), (3.2, z + 0.15), (0.1, z + 0.15)], dark, (cx, cy, 0), 48); [tube('rail', [(cx + 3.05 * math.cos(a), cy + 3.05 * math.sin(a), z + q) for a in np.linspace(0, TAU, 60)], 0.05, dark, 6) for q in (0.65, 1.2)]; [tube('bar', [(cx + 3.05 * math.cos(a), cy + 3.05 * math.sin(a), z), (cx + 3.05 * math.cos(a), cy + 3.05 * math.sin(a), z + 1.2)], 0.045, dark, 5) for a in np.arange(20) * TAU / 20]
    lathe('lamp', [(0.0, z + 0.4), (0.85, z + 0.6), (1.0, z + 1.5), (0.85, z + 2.4), (0.0, z + 2.6)], glass, (cx, cy, 0), 24); [tube('frame', [(cx + 1.65 * math.cos(a), cy + 1.65 * math.sin(a), z + 0.1), (cx + 1.65 * math.cos(a), cy + 1.65 * math.sin(a), z + 3.0)], 0.06, dark, 6) for a in np.arange(10) * TAU / 10]; lathe('dome', [(2.05, z + 2.95), (1.95, z + 3.15), (1.5, z + 3.9), (0.7, z + 4.5), (0.22, z + 4.7), (0.24, z + 5.0), (0.05, z + 5.2), (0.03, z + 6.4)], red, (cx, cy, 0), 40); lamp('POINT', (cx, cy - 2.4, z + 1.6), (0, 0, 0), '#ffd2a8', 9000, 0.8)
    for t, a in ((0.24, -1.9), (0.50, -1.45), (0.74, -1.75)): R = w(t); p = (cx + (R + 0.02) * math.cos(a), cy + (R + 0.02) * math.sin(a), top + H * t); turned([box('pane', (-0.30, -0.06, -0.5), (0.30, 0.02, 0.5), flat('#ffc79a', 9)), box('frame', (-0.42, -0.03, -0.62), (0.42, 0.04, 0.62), white)], p, a + math.pi / 2)
    turned([box('door', (-0.7, -0.08, 0.0), (0.7, 0.04, 2.1), mat('door', '#26445c', 0.6)), box('jamb', (-0.95, -0.04, 0.0), (0.95, 0.05, 2.35), white)], (cx + 3.32 * math.cos(-1.8), cy + 3.32 * math.sin(-1.8), top + 0.2), -1.8 + math.pi / 2)
    # The keeper's house, one window lit.
    hx, hy, hz = cx + 13.5, cy - 1, float(rocky(np.array(cx + 13.5), np.array(cy - 1.0))) - 0.3; hx, hz = cx + 11.5, max(hz, top - 2.2); roof = mat('roof', '#4a2f3c', 0.7, bump=(5, 0.5)); box('house', (hx - 4.2, hy - 2.6, hz - 5), (hx + 4.2, hy + 2.6, hz + 3.2), white); sheet('roof', [[(hx - 4.7, hy + a, hz + b), (hx + 4.7, hy + a, hz + b)] for a, b in ((-3.1, 3.0), (0, 5.6), (3.1, 3.0))], roof, flat=True); mesh('gable', [(hx - 4.2, hy - 2.6, hz + 3.2), (hx - 4.2, hy + 2.6, hz + 3.2), (hx - 4.2, hy, hz + 5.4), (hx + 4.2, hy - 2.6, hz + 3.2), (hx + 4.2, hy + 2.6, hz + 3.2), (hx + 4.2, hy, hz + 5.4)], [(0, 1, 2), (3, 5, 4)], white, True); box('chimney', (hx + 2.2, hy - 0.5, hz + 4), (hx + 3.2, hy + 0.5, hz + 7), white); [box('window', (hx + x - 0.55, hy - 2.68, hz + 0.9), (hx + x + 0.55, hy - 2.58, hz + 2.2), flat(c, k)) for x, c, k in ((-2.2, '#ffbe8e', 14), (1.6, '#ffbe8e', 10))]
    # A small boat coming home, and the white of the sea about the rock.
    boat((-6.6, 34, 0.0), 0.75, 1.5, mat('wood', '#6a3a38', 0.5, bump=(9, 0.3)), mat('rim', '#d9cfc8', 0.5)); tube('mast', [(-6.6, 34, 0.7), (-6.5, 34, 6.4)], 0.07, mat('spar', '#3a2c2a'), 8); sheet('sail', [[(-6.45 + (1.0 - t) * u * 2.7, 34 + 0.5 * math.sin(math.pi * u) * (1 - t), 1.5 + t * 4.6 - 0.2 * u) for u in np.linspace(0, 1, 12)] for t in np.linspace(0, 1, 12)], leafy('sail', '#e9d9d3', '#ffd9c4', 0.4)); lathe('lantern', [(0.0, 0.0), (0.10, 0.04), (0.10, 0.22), (0.0, 0.26)], flat('#ffc79a', 60), (-6.62, 33.82, 2.35), 10)
    r = np.random.default_rng(2); n = 60000; a = r.random(n) * TAU; q = 1 + r.normal(size=n) * 0.12; x, y = cx + 8 + np.cos(a) * 29 * q, cy + np.sin(a) * 17.5 * q; z = shape(x, y); k = np.abs(z + 0.1) < 0.55 * r.random(n) ** 0.7; balls('foam', np.stack([x, y, 0.03 + r.random(n) ** 6 * 1.3], 1)[k], 0.05 + 0.10 * r.random(int(k.sum())) ** 2, mat('foam', '#eef2f8', 0.9), 6)
    return S


def elise(ratio):
    """Her letter, not opened yet, and roses, on a table by the window."""
    S = fresh(ratio, 240, 56, (0.06, -1.62, 0.66), (0.0, 0.05, 0.255)); world(S, '#cfdce0', 0.28); r = np.random.default_rng(8); backdrop('morning', 3.4, 4.2, 3.6, -0.9); wood = mat('wood', '#5c3a2c', 0.26, bump=(14, 0.08), vary=('#432619', 5), Coat_Weight=0.5); box('table', (-1.4, -1.0, -0.04), (1.4, 0.62, 0.0), wood, 0.008); frame = mat('frame', '#eef0ec', 0.5); [box('bar', (x - 0.020, 0.94, -0.6), (x + 0.020, 0.98, 2.6), frame, 0.004) for x in (-0.78, -0.26, 0.26, 0.78)]; [box('bar', (-1.6, 0.945, z - 0.012), (1.6, 0.975, z + 0.012), frame, 0.004) for z in (0.10, 0.62, 1.14)]; box('sill', (-1.8, 0.70, -0.09), (1.8, 0.96, -0.04), frame, 0.008)
    lamp('AREA', (-1.7, 0.75, 1.35), (0, 0, 0.2), '#ffe6cc', 84, 0.6); lamp('AREA', (1.4, -1.3, 1.2), (0, 0, 0.2), '#bcd4f0', 12, 1.0)
    # Muslin at both sides of the window.
    for s in (-1, 1): u = np.linspace(0, 1, 90); sheet('muslin', [[(s * (0.98 - 0.40 * v * (0.55 + 0.45 * abs(z - 0.75) / 1.1)), 0.86 + 0.035 * math.sin(v * 34 + 2 * math.sin(z * 2)), z) for v in u] for z in np.linspace(-0.05, 1.9, 40)], leafy('muslin', '#f3f1ee', '#ffffff', 0.55))
    # A white vase with a blue band; roses, small blue flowers, green.
    vx, vy = -0.155, 0.205; china, blue = mat('china', '#f4f3f0', 0.16, Coat_Weight=1.0), mat('blue', '#3a5a9a', 0.2, Coat_Weight=1.0); V = curve([(0.0, 0.0), (0.046, 0.0), (0.048, 0.008), (0.042, 0.016), (0.070, 0.060), (0.078, 0.105), (0.062, 0.155), (0.036, 0.190), (0.034, 0.205), (0.046, 0.226), (0.043, 0.227), (0.030, 0.205), (0.030, 0.19)], 8); lathe('vase', [(max(a, 0.0004), b) for a, b in V], china, (vx, vy, 0), 80); [lathe('band', [(R - 0.001, z - 0.003), (R + 0.0008, z), (R - 0.001, z + 0.003)], blue, (vx, vy, 0), 80) for R, z in ((0.0733, 0.072), (0.0688, 0.140), (0.0372, 0.196))]
    for i in range(14): a = i / 14 * TAU; c = Vector((vx + 0.0785 * math.cos(a), vy + 0.0785 * math.sin(a), 0.106)); n_ = Vector((math.cos(a), math.sin(a), 0)); M = Matrix.Translation(c) @ n_.to_track_quat('Z', 'Y').to_matrix().to_4x4(); o = slab('bloom', [((0.0062 + 0.0050 * abs(math.cos(2.5 * t))) * math.cos(t), (0.0062 + 0.0050 * abs(math.cos(2.5 * t))) * math.sin(t)) for t in np.linspace(0, TAU, 40, endpoint=False)], -0.0010, 0.0008, blue); o.matrix_world = M
    mouth, green, stem = Vector((vx, vy, 0.215)), leafy('green', '#2f5f40', '#86b478', 0.35), mat('stem', '#46683c', 0.6); mats = [petal_mat('blush', '#e59aa0', '#ffd6cf'), petal_mat('cream', '#f3e6dc', '#ffffff'), petal_mat('red', '#b52640', '#ee5f70')]; heads = [(-0.02, -0.085, 0.140, 0.098, 0), (0.105, -0.050, 0.100, 0.088, 2), (-0.140, -0.040, 0.105, 0.090, 1), (0.045, 0.010, 0.245, 0.090, 1), (-0.095, 0.020, 0.235, 0.086, 2), (0.150, 0.045, 0.200, 0.080, 0), (-0.195, 0.060, 0.195, 0.076, 0), (-0.030, 0.050, 0.335, 0.076, 0), (0.205, -0.01, 0.085, 0.060, 1)]
    for i, (x, y, z, k, c) in enumerate(heads): h = mouth + Vector((x, y, z)); d = Vector((x * 1.5, y - 0.13, z * 0.55 + 0.03)).normalized(); tube('stem', curve([tuple(mouth), tuple(mouth + Vector((x * 0.35, y * 0.35, z * 0.5))), tuple(h - d * k * 0.3)], 8), 0.0030, stem, 6); rose(h, k, mats[c], d, 32, i)
    P = np.array([mouth + Vector((x * t, y * t + 0.02, z * t)) for x, y, z, k, c in heads for t in (0.45, 0.62, 0.80)]); rose_leaves(P, [(p - np.array(mouth)) * [1.3, 1, 0.5] + r.standard_normal(3) * 0.07 for p in P], 0.080, green, r)
    small, eye = leafy('small', '#6f8fd8', '#b9ccff', 0.4), flat('#fff6ea', 0.9)
    for i in range(46): a = r.random() * TAU; R = 0.10 + 0.17 * r.random(); p = mouth + Vector((R * math.cos(a), 0.4 * R * math.sin(a) - 0.05, 0.09 + 0.30 * r.random() * (1 - 0.4 * R / 0.27))); tube('thread', [tuple(mouth + Vector((0, 0, 0.03))), tuple(p)], 0.0009, stem, 4); f = Vector((math.cos(a) * 0.6, -1, 0.5)).normalized(); Q = Matrix.Translation(p) @ f.to_track_quat('Z', 'Y').to_matrix().to_4x4(); o = slab('forget', [((0.0062 + 0.0062 * abs(math.cos(2.5 * t))) * math.cos(t), (0.0062 + 0.0062 * abs(math.cos(2.5 * t))) * math.sin(t)) for t in np.linspace(0, TAU, 40, endpoint=False)], -0.0005, 0.0005, small); o.matrix_world = Q; e = lathe('eye', [(0.0, 0.002), (0.0024, 0.001), (0.0026, 0.0)], eye, n=10); e.matrix_world = Q
    # The letter: folded paper, its flap a little lifted, sealed.
    paper, edge = mat('paper', '#f0e6d8', 0.85, bump=(90, 0.12), vary=('#e6d8c6', 14)), mat('shade', '#e4d6c4', 0.85); W, H = 0.150, 0.100; L = [box('letter', (-W, -H, 0.0), (W, H, 0.004), paper, 0.0012)] + [mesh('fold', [(s * W, -H, 0.0046), (s * W, H, 0.0046), (s * 0.02, 0.004, 0.0060)], [(0, 1, 2)], edge, True) for s in (-1, 1)] + [mesh('fold', [(-W, -H, 0.0050), (W, -H, 0.0050), (0.012, 0.018, 0.0074), (-0.012, 0.018, 0.0074)], [(0, 1, 2, 3)], paper, True), mesh('flap', [(-W, H, 0.0052), (W, H, 0.0052), (0.010, -0.016, 0.0105), (-0.010, -0.016, 0.0105)], [(0, 3, 2, 1)], paper, True)]; [setattr(o.modifiers.new('s', 'SOLIDIFY'), 'thickness', 0.0011) for o in L[1:]]
    wax = mat('wax', '#8f1626', 0.28, Coat_Weight=0.6); L += [sheet('seal', [[(R * (1 + 0.07 * math.sin(a * 3 + 1) + 0.05 * math.sin(a * 7)) * math.cos(a), -0.010 + R * (1 + 0.07 * math.sin(a * 3 + 1) + 0.05 * math.sin(a * 7)) * math.sin(a), 0.0108 + h) for a in np.linspace(0, TAU, 60, endpoint=False)] for R, h in ((0.0275, -0.004), (0.0270, 0.002), (0.0235, 0.0046), (0.0195, 0.0042), (0.0180, 0.0022), (0.0004, 0.0022))], wax, close_u=True), slab('heart', [(0.0105 * 0.0625 * 16 * math.sin(t) ** 3, -0.0095 + 0.0105 * 0.0625 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))) for t in np.linspace(0, TAU, 60, endpoint=False)], 0.0125, 0.0152, wax, 0.0008)]; turned(L, (0.165, -0.255, 0.001), 0.26)
    # A page of the piece under it, an inkwell and a white quill.
    ink = mat('ink', '#1d2338', 0.5); page = [box('page', (-0.150, -0.205, 0.0), (0.150, 0.205, 0.0012), paper)] + [box('line', (-0.128, 0.160 - i * 0.056 - j * 0.0072, 0.0012), (0.128, 0.1607 - i * 0.056 - j * 0.0072, 0.0015), ink) for i in range(6) for j in range(5)]
    for i in range(6):
        for q in range(15): x = -0.112 + q * 0.0165; y = 0.160 - i * 0.056 - 0.0036 * float(r.integers(0, 9)); page += [lathe('note', [(0.0, 0.0024), (0.0034, 0.0020), (0.0036, 0.0012)], ink, (x, y, 0), 12), box('stem', (x + 0.0028, y, 0.0012), (x + 0.0036, y + 0.022, 0.0016), ink)] if r.random() < 0.88 else []
    turned(page, (-0.205, -0.330, 0.0006), -0.20); glass, well = mat('glass', '#26384c', 0.05, Transmission_Weight=0.6, Coat_Weight=1.0), (0.245, 0.110); lathe('well', [(0.0, 0.0), (0.036, 0.0), (0.040, 0.006), (0.040, 0.034), (0.030, 0.046), (0.016, 0.050), (0.016, 0.060), (0.021, 0.063), (0.021, 0.067), (0.012, 0.067), (0.012, 0.045), (0.0, 0.044)], glass, (*well, 0), 40)
    shaft = curve([(0.245, 0.108, 0.030), (0.262, 0.112, 0.130), (0.292, 0.122, 0.250), (0.350, 0.140, 0.375)], 20); tube('shaft', [tuple(p) for p in shaft], np.linspace(0.0026, 0.0008, len(shaft)), mat('shaft', '#efe6da', 0.4), 8); rows = []
    for i, p in enumerate(shaft): t = i / (len(shaft) - 1); w = 0.030 * max(0, min(1, (t - 0.24) / 0.14)) * (1 - max(0, (t - 0.80) / 0.20) ** 2) ** 0.5 * (1 + 0.05 * math.sin(t * 60)); rows.append([(p[0] + s * w * 0.92 * (0.62 if s < 0 else 1), p[1] + 0.12 * abs(s) * w, p[2] - s * w * 0.30 + abs(s) * w * 0.42) for s in np.linspace(-1, 1, 13)])
    sheet('quill', rows, leafy('feather', '#f6f4f0', '#ffffff', 0.4)); [sheet('fallen', [[(x + (t - 0.5) * 0.040 * math.cos(a) - s * 0.017 * math.sin(math.pi * (0.12 + 0.76 * t)) * math.sin(a), y + (t - 0.5) * 0.040 * math.sin(a) + s * 0.017 * math.sin(math.pi * (0.12 + 0.76 * t)) * math.cos(a), 0.002 + 0.010 * s * s + 0.007 * (2 * t - 1) ** 2) for s in np.linspace(-1, 1, 9)] for t in np.linspace(0, 1, 9)], mats[c]) for x, y, a, c in ((0.03, -0.02, 0.4, 0), (0.105, 0.02, 2.0, 2), (-0.03, -0.09, 3.6, 0), (0.36, -0.12, 1.2, 1))]
    return S


def knit(cx, cy, z0, R, H, m, band, rows=22, cols=46, lean=0.0):
    """A knitted hat, stitch by stitch: every stitch two small lobes that meet in a V, a rolled rib below."""
    a = np.linspace(0, TAU, cols * 12, endpoint=False)
    def body(u0, u1, mt):
        v = np.linspace(u0, u1, int((u1 - u0) * rows * 9)); A, V = np.meshgrid(a, v); c = (A / TAU * cols) % 1; s = np.abs(c - 0.5) * 2; q = (V * rows + s * 0.85) % 1; h = np.sqrt(np.clip(1 - ((s - 0.5) / 0.52) ** 2, 0, 1)) * (0.45 + 0.55 * np.sin(q * math.pi) ** 0.6); t = V * math.pi / 2; rad = R * (np.cos(t) ** 0.72 * (1 + 0.05 * np.sin(V * 9)) + 0.030 * h * np.cos(t) ** 0.5); z = z0 + H * np.sin(t) ** 0.92 + 0.02 * R * h; X = cx + rad * np.cos(A) + lean * V ** 2 * R; return sheet('knit', np.stack([X, cy + rad * np.sin(A), z], -1), mt, close_u=True)
    for u0, u1, mt in band: body(u0, u1, mt)
    n = 34; b = np.linspace(0, TAU, n * 14, endpoint=False); w = np.linspace(-1, 1, 26); B, Q = np.meshgrid(b, w); rib = np.abs(np.sin(B * n / 2)) ** 0.55; rad = R * (1.035 + 0.10 * np.sqrt(np.clip(1 - Q ** 4, 0, 1)) * (0.55 + 0.45 * rib) + 0.008 * np.sin(Q * 30)); sheet('rib', np.stack([cx + rad * np.cos(B), cy + rad * np.sin(B), z0 + 0.005 * R + Q * R * 0.17], -1), m, close_u=True)


def beanie(ratio):
    """A snowman with a better hat than most."""
    S = fresh(ratio, 220, 50, (0.10, -4.3, 1.42), (0.05, 0, 1.20)); world(S, '#5f7fb4', 0.42); backdrop('bluehour', 120, 120, 116, -34, 1.05); r = np.random.default_rng(5); hill = lambda x, y: 0.10 * fractal(x / 1.7, y / 1.7, 4, 5) + 0.012 * fractal(x * 9, y * 9, 7, 3) + 0.05 * np.clip(y - 2, 0, 60) + 0.16 * np.exp(-((x / 0.8) ** 2 + (y / 0.7) ** 2)); snow = mat('snow', '#eef4ff', 0.62, bump=(75, 0.32), Subsurface_Weight=0.35, Subsurface_Radius=(0.05, 0.07, 0.10), Subsurface_Scale=0.5)
    land('ground', -30, 30, -5, 55, hill, snow, 620); lamp('AREA', (-2.6, -2.6, 3.4), (0, 0, 1.2), '#ffd6bf', 130, 1.4); lamp('AREA', (3.0, 1.8, 2.6), (0, 0, 1.2), '#7fb0ff', 170, 1.2); lamp('AREA', (0, -5, 1.0), (0, 0, 1), '#cfe0ff', 26, 2.0)
    def ball(z, R, seed, sq=0.94): b, a = np.meshgrid(np.linspace(0, math.pi, 120), np.linspace(0, TAU, 200, endpoint=False), indexing='ij'); d = np.stack([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)], -1); k = R * (1 + 0.035 * fractal(d[..., 0] * 2 + 7, d[..., 2] * 2 + d[..., 1] * 1.6, seed, 4) + 0.007 * fractal(d[..., 0] * 16, d[..., 2] * 16 + d[..., 1] * 11, seed + 1, 3)); sheet('ball', d * k[..., None] * [1, 1, sq] + [0, 0, z], snow, close_u=True)
    ball(0.44, 0.56, 1); ball(1.10, 0.405, 5); ball(1.655, 0.300, 9, 0.98); coal = mat('coal', '#14141a', 0.45, bump=(30, 0.9)); on = lambda x, z, c, R: -math.sqrt(max(0, R * R - x * x - ((z - c) / 0.96) ** 2))
    def lump(x, z, c, R, k): p = np.array([x, on(x, z, c, R) - k * 0.25, z]); b, a = np.meshgrid(np.linspace(0, math.pi, 12), np.linspace(0, TAU, 18, endpoint=False), indexing='ij'); d = np.stack([np.sin(b) * np.cos(a), np.sin(b) * np.sin(a), np.cos(b)], -1); sheet('coal', p + d * k * (1 + 0.24 * fractal(d[..., 0] * 1.6 + x * 9, d[..., 2] * 1.6 + d[..., 1], 3, 3))[..., None], coal, close_u=True)
    [lump(x, 1.700, 1.655, 0.300, 0.031) for x in (-0.105, 0.105)]; [lump(0.018 * math.sin(i * 3), z, 1.10, 0.405, 0.029) for i, z in enumerate((1.265, 1.135, 1.005))]; [lump(0.165 * math.sin(a), 1.625 - 0.125 * math.cos(a), 1.655, 0.300, 0.0165) for a in np.linspace(-0.95, 0.95, 7)]
    carrot = mat('carrot', '#e8703a', 0.55, bump=(26, 0.35)); tube('nose', curve([(0.0, -0.285, 1.645), (0.02, -0.40, 1.640), (0.055, -0.53, 1.618)], 14), np.linspace(0.040, 0.007, 29) * (1 + 0.07 * np.sin(np.arange(29) * 1.7)), carrot, 20); stick = mat('stick', '#3b2b25', 0.85, bump=(40, 0.6))
    for s in (-1, 1): A = curve([(s * 0.35, -0.04, 1.18), (s * 0.60, -0.10, 1.30), (s * 0.80, -0.14, 1.46 + 0.05 * s)], 10); tube('arm', A, np.linspace(0.020, 0.011, len(A)), stick, 9); [tube('twig', [tuple(A[k]), tuple(A[k] + np.array([s * dx, -0.02, dz]))], [0.009, 0.005], stick, 6) for k, dx, dz in ((17, 0.05, 0.13), (19, 0.12, 0.04), (13, 0.11, -0.03))]
    wool, cream, teal = (mat(n, c, 0.95, bump=(420, 0.5), Sheen_Weight=0.8) for n, c in (('wool', '#b8322f'), ('cream', '#f3e9dc'), ('teal', '#1f6f78'))); knit(0.015, 0.02, 1.775, 0.272, 0.300, cream, ((0.10, 0.36, wool), (0.36, 0.455, cream), (0.455, 0.59, teal), (0.59, 0.685, cream), (0.685, 0.985, wool)), 20, 44, 0.10)
    n = 5200; d = r.standard_normal((n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); quads('pompom', np.array([0.045, 0.02, 2.155]) + d * 0.045 * r.random((n, 1)), d + r.standard_normal((n, 3)) * 0.28, 0.075 + 0.030 * r.random(n), 0.075, cream, r)
    # A scarf round the neck, its ends hanging, knitted in ribs and fringed.
    def scarf(P, w, t, m, out):
        P = curve(P, 14); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); rows = []
        for i, (p, d) in enumerate(zip(P, T)): c = np.array(out(i / len(P)), float); c -= d * c.dot(d); c /= np.linalg.norm(c); b = np.cross(d, c); rows.append([tuple(p + b * w * math.cos(q) + c * t * math.sin(q) * (0.70 + 0.45 * abs(math.sin(w * math.cos(q) * 150))) * (0.88 + 0.16 * math.sin(i * 1.55))) for q in np.linspace(0, TAU, 60, endpoint=False)])
        return sheet('scarf', rows, m, close_u=True)
    scarf([(0.285 * math.cos(a), 0.255 * math.sin(a), 1.405 + 0.018 * math.sin(a * 2)) for a in np.linspace(-0.4, TAU - 0.38, 14)], 0.066, 0.030, teal, lambda u: (math.cos(-0.4 + u * TAU), math.sin(-0.4 + u * TAU), 0.18))
    for P in ([(0.17, -0.235, 1.43), (0.20, -0.395, 1.33), (0.215, -0.435, 1.16), (0.235, -0.430, 0.96)], [(0.13, -0.250, 1.42), (0.115, -0.410, 1.30), (0.095, -0.430, 1.13)]): scarf(P, 0.060, 0.018, teal, lambda u: (0.1, -1, 0.1)); e = np.array(P[-1]); [tube('fringe', [tuple(e + [x, 0, 0.01]), tuple(e + [x * 1.12 + 0.004 * math.sin(i * 5), -0.006, -0.075])], 0.0055, cream, 6) for i, x in enumerate(np.linspace(-0.052, 0.052, 9))]
    green, bark, white = leafy('green', '#1f4238', '#4f7f68', 0.2), mat('bark', '#2f2622', 0.9), mat('white', '#eef4ff', 0.7)
    for i, (x, y, h) in enumerate(((-2.6, 5.5, 4.6), (2.9, 6.4, 5.2), (-4.6, 9.0, 6.4), (4.9, 10.0, 6.6), (-1.7, 12.0, 5.6), (1.7, 14.0, 5.8), (-7.5, 14.0, 8.0), (7.8, 15.0, 8.0), (3.6, 19.0, 7.2), (-3.8, 20.0, 7.6))): fir((x, y, float(hill(np.array(x), np.array(y)))), h, i + 2, green, bark, white, 7000)
    # A cabin with its lamps on, back among the trees.
    cx, cy, cz = -0.75, 13.0, 0.62; log, roof = mat('log', '#4a2f26', 0.8, bump=(9, 0.5)), white; box('cabin', (cx - 1.25, cy, cz - 0.6), (cx + 1.25, cy + 2, cz + 1.05), log); sheet('roof', [[(cx + a, cy - 0.3, cz + b), (cx + a, cy + 2.3, cz + b)] for a, b in ((-1.6, 0.86), (-0.8, 1.42), (0, 1.96), (0.8, 1.42), (1.6, 0.86))], white); mesh('gable', [(cx - 1.25, cy, cz + 1.05), (cx + 1.25, cy, cz + 1.05), (cx, cy, cz + 1.9)], [(0, 1, 2)], log, True); [box('window', (cx + x - 0.24, cy - 0.03, cz + 0.22), (cx + x + 0.24, cy - 0.01, cz + 0.74), flat('#ffb98a', 14)) for x in (-0.68, 0.62)]; box('door', (cx - 0.20, cy - 0.03, cz - 0.4), (cx + 0.20, cy - 0.01, cz + 0.62), flat('#ff9a74', 5)); lamp('POINT', (cx, cy - 0.9, cz + 0.4), (0, 0, 0), '#ffad82', 60, 0.3); flakes(480, (-3, 3), (0.9, 10), (0, 5.4), 0.015, 4, flat('#eef4ff', 1.3)); [flakes(26, (x, x + 0.75), (-1.6, 0.6), (0.2, 3), 0.008, 5 + i, flat('#eef4ff', 1.3)) for i, x in enumerate((-1.35, 0.62))]; return S


def pier(ratio):
    """Rain over the bay, and an umbrella somebody left at the end of the pier."""
    S = fresh(ratio, 200, 38, (0.35, -4.4, 1.72), (-0.10, 6, 0.86)); world(S, '#a9b8c6', 0.50); backdrop('storm', 320, 330, 300, -96, 1.0); lamp('AREA', (-6, 14, 12), (0, 3, 0), '#e6eef6', 2600, 9).visible_glossy = False; lamp('AREA', (3, -6, 6), (0, 1, 0), '#a9c4e0', 170, 4); r = np.random.default_rng(3); water('#22343e', 3.4, 0.85, 0.08, 1.7, 300); bpy.data.objects['water'].location.z = -0.75
    wood = wet(mat('wood', '#5a4a42', 0.4, bump=(20, 0.35), vary=('#38302c', 3.5)), 0.13); [box('board', (-1.5 + r.normal() * 0.010, y, -0.05 + r.normal() * 0.004), (1.5 + r.normal() * 0.010, y + 0.172, 0.0), wood, 0.007) for y in np.arange(-5, 6.4, 0.186)]; post = wet(mat('post', '#3f3632', 0.6, bump=(9, 0.6), vary=('#22201f', 2.0)), 0.22)
    for s in (-1, 1):
        for y in np.arange(-4.6, 6.6, 2.2): lathe('post', [(0.0, 1.02), (0.075, 1.02), (0.090, 1.00), (0.090, -2.0)], post, (s * 1.52, y, 0), 20)
        for z, d in ((0.86, 0.018), (0.46, 0.014)): [tube('rope', [(s * 1.52, y + 2.2 * t, z - 0.10 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 16)], d, mat('rope', '#a89a8c', 0.9, bump=(60, 0.6)), 8) for y in np.arange(-4.6, 5.0, 2.2)]
        box('beam', (s * 1.5 - 0.07, -5, -0.24), (s * 1.5 + 0.07, 6.4, -0.05), post)
    # A lamp at the end.
    iron = wet(mat('iron', '#1d2024', 0.35, 0.6), 0.2); x, y = -1.12, 5.6; lathe('lamppost', [(0.0, 0.0), (0.13, 0.0), (0.13, 0.08), (0.07, 0.16), (0.045, 0.30), (0.038, 2.35), (0.06, 2.42), (0.03, 2.48), (0.0, 2.48)], iron, (x, y, 0), 24); lathe('glass', [(0.0, 2.50), (0.085, 2.50), (0.14, 2.84), (0.0, 2.84)], flat('#ffd2ad', 20), (x, y, 0), 6); lathe('cap', [(0.17, 2.84), (0.13, 2.92), (0.05, 3.00), (0.02, 3.09), (0.0, 3.10)], iron, (x, y, 0), 6); [tube('bar', [(x + 0.09 * math.cos(a), y + 0.09 * math.sin(a), 2.48), (x + 0.15 * math.cos(a), y + 0.15 * math.sin(a), 2.86)], 0.008, iron, 6) for a in np.arange(6) * TAU / 6]; lamp('POINT', (x + 0.1, y - 0.3, 2.68), (0, 0, 0), '#ffb98a', 150, 0.15)
    # The umbrella, open, resting on its rim and handle: eight panels drawn tight between the ribs.
    red, rib, wd = wet(leafy('red', '#b01f30', '#e8485a', 0.3), 0.32), mat('rib', '#c9ced6', 0.3, 1.0), mat('handle', '#4a2a1e', 0.3, Coat_Weight=0.6); R, D, N = 0.92, 0.50, 8; a = np.linspace(0, TAU, N * 16, endpoint=False); f = np.abs(((a / TAU * N) % 1) - 0.5) * 2; P = []
    P.append(sheet('canopy', [[(R * math.sin(t * 1.10) / math.sin(1.10) * (1 - 0.105 * (1 - q ** 2) * t ** 1.5) * math.cos(b), R * math.sin(t * 1.10) / math.sin(1.10) * (1 - 0.105 * (1 - q ** 2) * t ** 1.5) * math.sin(b), D * (math.cos(t * 1.10) - 1) / (1 - math.cos(1.10)) + 0.052 * (1 - q ** 2) * t ** 1.4) for b, q in zip(a, f)] for t in np.linspace(0.01, 1, 40)], red, close_u=True)); arc = lambda b, t, dz=-0.006: (R * math.sin(t * 1.10) / math.sin(1.10) * math.cos(b), R * math.sin(t * 1.10) / math.sin(1.10) * math.sin(b), D * (math.cos(t * 1.10) - 1) / (1 - math.cos(1.10)) + dz); K = np.arange(N) * TAU / N
    P += [tube('rib', [arc(b, t) for t in np.linspace(0.02, 1.0, 20)], 0.0055, rib, 6) for b in K] + [tube('seam', [arc(b, t, 0.004) for t in np.linspace(0.02, 1.0, 20)], 0.0045, mat('seam', '#7c1422', 0.5), 6) for b in K] + [tube('stretch', [(0, 0, -0.44), arc(b, 0.55, -0.01)], 0.004, rib, 6) for b in K] + [lathe('tip', [(0.0, 0.0006), (0.009, -0.004), (0.009, -0.02), (0.0, -0.024)], rib, arc(b, 1.0), 10) for b in K]; P += [tube('stick', [(0, 0, 0.13), (0, 0, -1.02)], 0.0105, wd, 14), tube('crook', curve([(0, 0, -1.0), (0, 0, -1.10), (0.03, 0, -1.175), (0.09, 0, -1.19), (0.13, 0, -1.14), (0.13, 0, -1.08)], 8), 0.0165, wd, 14), lathe('hub', [(0.0, -0.40), (0.02, -0.41), (0.02, -0.47), (0.0, -0.48)], rib, n=16), lathe('ferrule', [(0.0, 0.15), (0.010, 0.13), (0.014, 0.02), (0.03, 0.004), (0.045, -0.008)], rib, n=16)]
    turned(P, (0.20, 1.55, 0.725), -0.55, 0.0, 0.0); T = Matrix.Translation((0.20, 1.55, 0.0)); M = Matrix.Translation((0.20, 1.55, 0.800)) @ Matrix.Rotation(-0.55, 4, 'Z') @ Matrix.Rotation(1.02, 4, 'X') @ Matrix.Rotation(0.18, 4, 'Z') @ Matrix.Rotation(0.55, 4, 'Z').inverted() @ Matrix.Translation((-0.20, -1.55, -0.725)); bpy.context.view_layer.update(); W = [M @ o.matrix_world for o in P]; low = min((w @ v.co).z for o, w in zip(P, W) if o.type == 'MESH' for v in o.data.vertices)
    for o, w in zip(P, W): o.matrix_world = Matrix.Translation((0, 0, 0.004 - low)) @ w
    # Far shore in the rain, a boat on the water, rings where the drops fall.
    for y, b, h, s, c, k in ((280, -4, 44, 5, '#8fa3b0', 0.72), (210, -4, 26, 12, '#70889a', 0.60), (150, -4, 13, 19, '#4f6878', 0.46)): ridge(y, -220, 220, b, h, s, flat(c, k), trees=1.5)
    boat((5.0, 24, -0.80), 1.2, 1.25, mat('hull', '#3f5a6c', 0.4), mat('rail', '#c9cfd2', 0.5)); ring, drop = mat('ring', '#cfdde4', 0.1, bump=None), flat('#e8f1f7', 0.85)
    for i in range(210): y = -0.5 + r.random() ** 1.6 * 26; x = r.normal() * (3 + y * 0.45); s = abs(x) > 1.75 or y > 6.8; q = 0.05 + 0.16 * r.random(); z = -0.742 if s else 0.0025; [tube('ring', [(x + q * k * math.cos(a), y + q * k * math.sin(a), z) for a in np.linspace(0, TAU, 28)], 0.0035 if s else 0.0018, ring, 5) for k in ((1, 0.55) if s else (0.42,))]
    n = 2600; y = -3.0 + r.random(n) * 22; x = r.normal(size=n) * (1.0 + 0.36 * (y + 4.4)); z = r.random(n) * (2.0 + 0.55 * (y + 4.4)); L = 0.055 + 0.018 * (y + 4.4); v = []; [v.extend([(a, b, c), (a + 0.0010 + 0.00045 * (b + 4), b, c), (a + 0.0010 + 0.00045 * (b + 4) + l * 0.20, b, c + l), (a + l * 0.20, b, c + l)]) for a, b, c, l in zip(x, y, z, L)]; mesh('rain', v, np.arange(n * 4).reshape(-1, 4), drop, True); return S


def balloons(ratio):
    """Ten balloons over a valley, first light."""
    S = fresh(ratio, 180, 42, (0, 0, 26), (0, 100, 33.5)); world(S, '#d9c3cf', 0.50); backdrop('rosy', 900, 980, 900, -330, 1.08, x=-90); lamp('SUN', (-240, 260, 90), (0, 0, 30), '#ffc3a0', 5.2, 0.03); lamp('SUN', (140, -260, 150), (0, 0, 0), '#a9bcff', 1.2, 0.4); r = np.random.default_rng(9)
    hill = lambda x, y: 9 * fractal(x / 75, y / 75, 2, 5) + 0.09 * np.clip(np.abs(x) - 24, 0, 200) - 6 - 3 * np.exp(-((x - 14 * np.sin(y / 60)) / 14) ** 2); land('valley', -210, 210, 30, 420, hill, mat('field', '#5a6f52', 0.95, bump=(0.7, 0.4), vary=('#a98a72', 0.05)), 420); n = 5200; x, y = r.random(n) * 340 - 170, 44 + r.random(n) ** 1.3 * 300; k = fractal(x / 38, y / 38, 8, 3) > 0.04; x, y = x[k], y[k]; b = 26; at = np.repeat(np.stack([x, y, hill(x, y) + 1.0], 1), b, 0); d = r.standard_normal(at.shape); d[:, 2] = np.abs(d[:, 2]); d /= np.linalg.norm(d, axis=1, keepdims=True); quads('woods', at + d * [1.5, 1.5, 1.2], d, 0.62, 0.42, leafy('woods', '#2c4a3c', '#7f9a5c', 0.3), r)
    for y, b, h, s, c, k in ((470, 2, 66, 4, '#c79aa8', 0.92), (420, 0, 40, 11, '#a5839f', 0.80), (360, -3, 24, 18, '#7f6f94', 0.66)): ridge(y, -400, 400, b, h, s, flat(c, k), trees=1.5)
    fog = bpy.data.materials.new('fog'); fog.use_nodes = True; N, L = fog.node_tree.nodes, fog.node_tree.links; N.clear(); o, mx, t, e, c, g, no, mu = (N.new(q) for q in ('ShaderNodeOutputMaterial', 'ShaderNodeMixShader', 'ShaderNodeBsdfTransparent', 'ShaderNodeEmission', 'ShaderNodeTexCoord', 'ShaderNodeValToRGB', 'ShaderNodeTexNoise', 'ShaderNodeMath')); e.inputs[0].default_value = lin('#f3cfc9'); e.inputs[1].default_value = 0.92; no.inputs['Scale'].default_value = 0.022; no.inputs['Detail'].default_value = 5; s = N.new('ShaderNodeSeparateXYZ'); L.new(c.outputs['Object'], no.inputs[0]); L.new(c.outputs['Generated'], s.inputs[0]); g.color_ramp.elements[0].position = 0.0; g.color_ramp.elements[0].color = (0.9, 0.9, 0.9, 1); g.color_ramp.elements[1].color = (0, 0, 0, 1); L.new(s.outputs['Z'], g.inputs[0]); mu.operation = 'MULTIPLY'; L.new(g.outputs[0], mu.inputs[0]); L.new(no.outputs['Fac'], mu.inputs[1]); L.new(mu.outputs[0], mx.inputs[0]); L.new(t.outputs[0], mx.inputs[1]); L.new(e.outputs[0], mx.inputs[2]); L.new(mx.outputs[0], o.inputs[0])
    for y, h in ((95, 6), (140, 9), (190, 12), (250, 16), (310, 22)): f = mesh('fog', [(-330, y, -9), (330, y, -9), (330, y, h), (-330, y, h)], [(0, 1, 2, 3)], fog, True); f.visible_shadow = False
    sets = (('#c23a3a', '#f3e6dc'), ('#1f6f86', '#f0b8a6'), ('#7a3f7c', '#f3d5dc'), ('#e8846a', '#fbeee6'), ('#2f4f8c', '#dfe8f5'), ('#3f8a78', '#f6e3da')); wick, rope = mat('basket', '#6a4434', 0.8, bump=(30, 0.8)), mat('rope', '#5a4a44', 0.8)
    prof = curve([(0.0005, 1.62), (0.30, 1.585), (0.62, 1.44), (0.88, 1.16), (0.985, 0.82), (0.93, 0.46), (0.74, 0.08), (0.50, -0.26), (0.30, -0.52), (0.225, -0.64)], 6)
    for i, (x, y, z, k) in enumerate(((9.5, 84, 39.0, 9.6), (-17.5, 122, 45, 9.6), (-15, 92, 23.5, 6.6), (27, 165, 57, 9.4), (25, 128, 27.5, 7.0), (-38, 205, 66, 9.6), (2, 205, 54, 8.0), (-34, 235, 38, 8.0), (52, 255, 45, 8.2), (12, 262, 34, 7.4))):
        A, B = sets[i % 6]; a, b = leafy('a', A, A, 0.35), leafy('b', B, B, 0.45); G = 24; parts = []
        for g_ in range(G):
            t = np.linspace(0, 1, 7); th = (g_ + t) / G * TAU; bulge = 1 + 0.030 * np.sin(math.pi * t); P = np.array([[(R * q * math.cos(h), R * q * math.sin(h), Z) for q, h in zip(bulge, th)] for R, Z in prof])
            if i % 3 == 0: parts.append(sheet('gore', P, a if g_ % 4 < 2 else b))
            elif i % 3 == 1: parts.append(sheet('gore', P, a if g_ % 2 else b))
            else: cut = [0, 14, 22, 30, 38, len(P)]; parts += [sheet('gore', P[u:min(v + 1, len(P))], (a, b)[(j + (g_ % 2 if j in (1, 2, 3) else 0)) % 2]) for j, (u, v) in enumerate(zip(cut, cut[1:])) if min(v + 1, len(P)) - u > 1]
        w = 0.115; parts += [box('basket', (-w, -w, -1.10), (w, w, -0.90), wick, 0.012), tube('lip', [(-w, -w, -0.9), (w, -w, -0.9), (w, w, -0.9), (-w, w, -0.9), (-w, -w, -0.9)], 0.014, rope, 6)] + [tube('rope', [(0.22 * math.cos(q), 0.22 * math.sin(q), -0.63), (w * math.copysign(1, math.cos(q)), w * math.copysign(1, math.sin(q)), -0.9)], 0.005, rope, 4) for q in np.arange(8) * TAU / 8 + 0.4] + [lathe('flame', [(0.0, -0.72), (0.028, -0.68), (0.018, -0.58), (0.0, -0.46)], flat('#ffb080', 40), n=10), lathe('head', [(0.0, -0.86), (0.045, -0.84), (0.03, -0.76), (0.0, -0.74)], mat('hat', '#2a2430'), (-0.03, 0, 0), 10)]
        turned(parts, (x, y, z), i * 0.7, k=k)
    return S


def stairs(ratio):
    """Down a winding stair, twenty-two steps to the turn, to where the light is."""
    S = fresh(ratio, 260, 25, (0.05, -0.42, 7.6), (0.12, 0.12, -6.0)); world(S, '#4a6a8a', 0.12); plaster, stone, under, iron, rail = mat('plaster', '#b9b3ba', 0.85, bump=(6, 0.2), vary=('#9a96a6', 0.9)), mat('stone', '#d3ccc9', 0.40, bump=(14, 0.10), vary=('#b3abad', 2.6)), mat('under', '#7f7a88', 0.8), mat('iron', '#17181d', 0.4, 0.7), mat('rail', '#3f2119', 0.22, Coat_Weight=0.8)
    N, drop, R0, R1 = 22, 3.9, 0.80, 2.62; z0, turns = 6.0, 3.35; lathe('wall', [(R1 + 0.02, -8.6), (R1 + 0.02, 14)], plaster, n=128); a0 = -0.9
    for i in range(int(N * turns)):
        a, b = a0 + i * TAU / N, a0 + (i + 1.12) * TAU / N; z = z0 - i * drop / N; t = np.linspace(a, b, 7); pts = [(R0 * math.cos(q), R0 * math.sin(q)) for q in t] + [(R1 * math.cos(q), R1 * math.sin(q)) for q in t[::-1]]; slab('tread', pts, z - 0.055, z, stone, 0.010); slab('riser', [(R0 * 1.01 * math.cos(b), R0 * 1.01 * math.sin(b)), (R1 * math.cos(b), R1 * math.sin(b)), (R1 * math.cos(b - 0.03), R1 * math.sin(b - 0.03)), (R0 * 1.01 * math.cos(b - 0.03), R0 * 1.01 * math.sin(b - 0.03))], z - drop / N - 0.03, z - 0.05, under)
        # Two balusters to a step, one plain and one with a scroll in it.
        for k, q in enumerate((0.25, 0.75)): h = a + (b - a) / 1.12 * q; p = (R0 + 0.05) * np.array([math.cos(h), math.sin(h)]); zz = z; top = z0 - (i + q) * drop / N + 0.93; tube('bar', [(p[0], p[1], zz), (p[0], p[1], top)], 0.0095, iron, 6); k and [tube('curl', [(p[0] - math.sin(h) * s * (0.052 - 0.044 * w) * math.sin(w * 7.5), p[1] + math.cos(h) * s * (0.052 - 0.044 * w) * math.sin(w * 7.5), zz + 0.47 + g * (0.20 * (1 - w) - 0.04 * math.cos(w * 7.5) * (1 - w))) for w in np.linspace(0, 1, 22)], 0.0055, iron, 5) for s, g in ((1, 1), (-1, -1))]
    th = np.linspace(a0, a0 + turns * TAU, 700); hel = lambda R, dz: np.stack([R * np.cos(th), R * np.sin(th), z0 - (th - a0) / TAU * drop + dz], 1); tube('rail', hel(R0 + 0.05, 0.955), 0.034, rail, 14); tube('band', hel(R0 + 0.05, 0.86), 0.008, iron, 6); tube('band', hel(R0 + 0.05, 0.10), 0.008, iron, 6); sheet('string', np.stack([hel(R0 - 0.005, 0.04), hel(R0 - 0.005, -0.27)]), under)
    # The hall at the foot: a star of dark and pale stone, a lamp burning over it.
    fz = z0 - turns * drop - 0.12; pale, dark, rose_ = mat('pale', '#e6dcd6', 0.18, Coat_Weight=0.5), mat('dark', '#2f3a4c', 0.18, Coat_Weight=0.5), mat('rose', '#a5545a', 0.2, Coat_Weight=0.5); lathe('floor', [(0.0, fz), (R1 + 0.1, fz)], pale, n=96); slab('ring', [(1.02 * math.cos(q), 1.02 * math.sin(q)) for q in np.linspace(0, TAU, 80, endpoint=False)], fz, fz + 0.004, dark, 0, [[(0.95 * math.cos(q), 0.95 * math.sin(q)) for q in np.linspace(0, TAU, 80, endpoint=False)]])
    for n_, Rr, inn, m, dz in ((16, 0.92, 0.42, dark, 0.004), (8, 0.92, 0.34, rose_, 0.007), (8, 0.40, 0.20, pale, 0.010)): slab('star', [((Rr if j % 2 == 0 else inn * Rr) * math.cos(j * math.pi / n_ + 0.2), (Rr if j % 2 == 0 else inn * Rr) * math.sin(j * math.pi / n_ + 0.2)) for j in range(2 * n_)], fz, fz + dz, m)
    lamp('POINT', (0.25, 0.1, fz + 1.5), (0, 0, 0), '#ffb284', 420, 0.25); lamp('POINT', (1.9 * math.cos(2.4), 1.9 * math.sin(2.4), z0 - 1.6 * drop), (0, 0, 0), '#ffb891', 46, 0.1); lamp('POINT', (2.0 * math.cos(-1.0), 2.0 * math.sin(-1.0), z0 - 0.9 * drop + 0.2), (0, 0, 0), '#ffb891', 40, 0.1); lamp('AREA', (0.6, 0.8, 11.5), (0, 0, 0), '#a9cdf5', 330, 2.4); return S


def chair(ratio):
    """One chair, one window, one page."""
    S = fresh(ratio, 260, 30, (0.55, -3.55, 1.42), (-0.10, 0.6, 1.36)); world(S, '#c3cdd9', 0.16); r = np.random.default_rng(6); wall, white, wood = mat('wall', '#8f9aa6', 0.9, bump=(5, 0.18), vary=('#7d8896', 0.9)), mat('white', '#eceae6', 0.45), mat('wood', '#7a5644', 0.26, bump=(9, 0.16), vary=('#54382c', 1.6), Coat_Weight=0.35)
    [box('board', (x + 0.001, -4.5, -0.03), (x + 0.139, 2.0, 0.0), wood, 0.003) for x in np.arange(-3.5, 3.5, 0.14)]; x0, x1, z0, z1, Y = -1.02, 0.52, 0.30, 3.05, 2.0; [box('wall', a, b, wall) for a, b in (((-4, Y, 0), (x0, Y + 0.22, 4.2)), ((x1, Y, 0), (4, Y + 0.22, 4.2)), ((x0, Y, 0), (x1, Y + 0.22, z0)), ((x0, Y, z1), (x1, Y + 0.22, 4.2)))]; box('side', (-3.2, -5, 0), (-3.1, 2.1, 4.2), wall); box('side', (2.6, -5, 0), (2.7, 2.1, 4.2), wall); box('ceiling', (-3.5, -5, 3.75), (3.5, 2.3, 3.8), white); [box('skirt', a, b, white, 0.008) for a, b in (((-3.1, Y - 0.03, 0), (x0 - 0.10, Y, 0.22)), ((x1 + 0.10, Y - 0.03, 0), (2.6, Y, 0.22)))]
    [box('case', a, b, white, 0.010) for a, b in (((x0 - 0.12, Y - 0.05, z0 - 0.06), (x0, Y + 0.1, z1 + 0.12)), ((x1, Y - 0.05, z0 - 0.06), (x1 + 0.12, Y + 0.1, z1 + 0.12)), ((x0 - 0.16, Y - 0.07, z1), (x1 + 0.16, Y + 0.1, z1 + 0.15)), ((x0 - 0.16, Y - 0.14, z0 - 0.08), (x1 + 0.16, Y + 0.1, z0)))]; m_ = (x0 + x1) / 2; [box('bar', (x - w, Y + 0.05, z0), (x + w, Y + 0.10, z1), white, 0.004) for x, w in ((m_, 0.032), ((x0 + m_) / 2, 0.012), ((x1 + m_) / 2, 0.012), (x0 + 0.02, 0.022), (x1 - 0.02, 0.022))]; [box('bar', (x0, Y + 0.05, z - w), (x1, Y + 0.10, z + w), white, 0.004) for z, w in ((z0 + 0.03, 0.03), (1.20, 0.012), (2.08, 0.030), (z1 - 0.02, 0.022))]
    backdrop('morning', 15, 18, 15.6, -5.2); lamp('SUN', (-3.4, 9.5, 6.8), (0, 0, 0.2), '#ffdcc0', 13.0, 0.012); lamp('AREA', (m_, Y - 0.2, 1.8), (m_, -3, 0.6), '#cfe0f6', 34, 1.5); lamp('AREA', (2.0, -4, 3), (0, 0, 1), '#a9c0e0', 22, 2.0)
    # Two curtains; the wind has one of them.
    lin_ = leafy('linen', '#eef0f0', '#ffffff', 0.6)
    for s, X, W in ((-1, x0 - 0.20, 0.58), (1, x1 + 0.22, 0.60)):
        rows = []
        for v in np.linspace(0, 1, 90):
            row = []
            for u in np.linspace(0, 1, 130): blow = (0.62 if s > 0 else 0.10) * v ** 1.9; ph = u * 46 + 1.3 * math.sin(v * 3 + s); row.append((X - s * W * u * (1 + (0.40 if s > 0 else 0.0) * v ** 1.6) - s * blow * 0.55 * (0.4 + 0.6 * u), Y - 0.12 - 0.045 * math.sin(ph) * (0.7 + 0.5 * v) - blow * (0.35 + 0.65 * math.sin(math.pi * (0.2 + 0.7 * u))) - 0.05 * math.sin(v * 9 + u * 4) * v * (s > 0), 3.28 - 3.20 * v + (0.16 * v ** 3 * u if s > 0 else 0)))
            rows.append(row)
        sheet('curtain', rows, lin_)
    tube('pole', [(x0 - 0.42, Y - 0.12, 3.30), (x1 + 0.48, Y - 0.12, 3.30)], 0.016, mat('pole', '#2b2a30', 0.4), 12); [lathe('end', [(0.0, -0.04), (0.030, -0.02), (0.034, 0.0), (0.030, 0.02), (0.0, 0.04)], mat('pole2', '#2b2a30', 0.4), (x, Y - 0.12, 3.30), 16) for x in (x0 - 0.43, x1 + 0.49)]
    # A bentwood chair.
    bent = mat('bent', '#2b1a16', 0.22, Coat_Weight=0.7); C = [lathe('seat', [(0.0, 0.462), (0.165, 0.462), (0.170, 0.470), (0.190, 0.474), (0.205, 0.466), (0.208, 0.452), (0.196, 0.442), (0.0, 0.448)], bent, n=64), lathe('hoop', [(0.158, 0.215), (0.168, 0.224), (0.168, 0.236), (0.158, 0.244), (0.150, 0.236), (0.150, 0.224)], bent, n=48)]; t = np.linspace(0, math.pi, 40); back = np.concatenate([curve([(-0.215, 0.215, 0.0), (-0.185, 0.165, 0.24), (-0.170, 0.150, 0.46), (-0.180, 0.185, 0.68)], 10), np.stack([-0.188 * np.cos(t), 0.205 + 0.045 * np.sin(t), 0.74 + 0.205 * np.sin(t)], 1), curve([(0.180, 0.185, 0.68), (0.170, 0.150, 0.46), (0.185, 0.165, 0.24), (0.215, 0.215, 0.0)], 10)])
    C += [tube('back', back, 0.0155, bent, 14), tube('inner', np.concatenate([[(-0.105, 0.155, 0.462)], np.stack([-0.118 * np.cos(t), 0.198 + 0.030 * np.sin(t), 0.66 + 0.180 * np.sin(t)], 1), [(0.105, 0.155, 0.462)]]), 0.0115, bent, 12)] + [tube('leg', curve([(s * 0.150, -0.135, 0.455), (s * 0.165, -0.155, 0.24), (s * 0.200, -0.200, 0.0)], 10), np.linspace(0.0185, 0.0125, 21), bent, 14) for s in (-1, 1)]; turned(C, (0.06, 0.42, 0.0), 0.62, k=1.22)
    paper, ink = mat('paper', '#f5f1ea', 0.85), mat('ink', '#23242c', 0.6); bow = lambda x, y: 0.590 + 0.020 * (x / 0.13) ** 2 * (0.5 + y) + 0.030 * max(0, y - 0.02) ** 1.0; pg = [sheet('page', [[(x, y, bow(x, y)) for x in np.linspace(-0.125, 0.125, 14)] for y in np.linspace(-0.17, 0.17, 18)], paper)] + [tube('staff', [(x, 0.125 - i * 0.052 - j * 0.0062, bow(x, 0.125 - i * 0.052 - j * 0.0062) + 0.0012) for x in np.linspace(-0.105, 0.105, 12)], 0.0006, ink, 4) for i in range(5) for j in range(5)] + [lathe('note', [(0.0, 0.0016), (0.0036, 0.0012), (0.0038, 0.0)], ink, (x, y, bow(x, y) + 0.0012), 10) for i in range(5) for x in np.linspace(-0.09, 0.095, 12) for y in (0.125 - i * 0.052 - 0.0031 * float(r.integers(0, 9)),)]; turned(pg, (0.07, 0.40, 0.0), 0.34)
    [turned([sheet('page', [[(x, y, 0.006 + 0.05 * abs(x * 4) ** 2 * (0.5 + y)) for x in np.linspace(-0.125, 0.125, 12)] for y in np.linspace(-0.17, 0.17, 12)], paper)], p, a) for p, a in (((0.78, -0.22, 0.0), 1.1), ((-0.62, 0.10, 0.0), -0.5))]; return S


def waltz(ratio):
    """A ballroom after midnight: the candles still lit, snow coming down outside."""
    S = fresh(ratio, 260, 27, (0, -8.6, 1.75), (0, 6, 3.15)); world(S, '#3a5688', 0.18); backdrop('winter', 40, 46, 41, -9.5, 0.95); r = np.random.default_rng(4); plaster, white, blue = mat('plaster', '#cfd6e2', 0.6, bump=(5, 0.1)), mat('white', '#eef0f4', 0.35), mat('panel', '#5f7ba8', 0.6, bump=(8, 0.1)); pale, dark = mat('pale', '#dfe3ea', 0.07, bump=(5, 0.03), vary=('#c3cad8', 1.2), Coat_Weight=1.0), mat('dark', '#26375c', 0.07, bump=(5, 0.03), vary=('#33497a', 1.2), Coat_Weight=1.0); X, Y = 4.3, 8.0
    s = 0.61; q = np.array([(0, -1), (1, 0), (0, 1), (-1, 0)]) * s; V = [(*(np.array([i * s * 2, j * s * 2]) + p), 0.0012) for i in range(-4, 5) for j in range(-7, 8) for p in q]
    mesh('floor', [(-X - 1, -10, 0), (X + 1, -10, 0), (X + 1, Y + 1, 0), (-X - 1, Y + 1, 0)], [(0, 1, 2, 3)], pale, True); mesh('tiles', V, np.arange(len(V)).reshape(-1, 4), dark, True)
    # The far wall: three tall windows; columns and mirrors down both sides; a vault above.
    A = [(0, 1.0, 5.0), (-2.75, 0.85, 4.3), (2.75, 0.85, 4.3)]; front('wall', Y, -X, X, 0.0, 6.3, A, plaster, 0.4)
    for cx, w, h in A:
        L = arch_line(w + 0.06, h + 0.05); tube('trim', [(cx + p[0], Y - 0.06, p[1]) for p in L], 0.075, white, 10); [box('bar', (cx + k * w - 0.022, Y + 0.12, 0), (cx + k * w + 0.022, Y + 0.17, h * (0.985 if k == 0 else 0.86)), white) for k in (-0.5, 0, 0.5)]; [box('bar', (cx - w, Y + 0.12, z - 0.02), (cx + w, Y + 0.17, z + 0.02), white) for z in np.arange(0.9, h * 0.80, 0.85)]
    [box('side', (q_ * X - 0.1, -10, 0), (q_ * X + 0.1, Y + 0.3, 6.3), blue) for q_ in (-1, 1)]; silver, crystal, glow = mat('silver', '#d6dbe4', 0.2, 1.0), mat('crystal', '#f3f8ff', 0.02, Transmission_Weight=0.9, IOR=1.5, Coat_Weight=1.0), flat('#ffd0a4', 60)
    for q_ in (-1, 1):
        for y in (-5.2, -2.0, 1.2, 4.4, 7.5):
            x = q_ * (X - 0.42); lathe('column', [(0.0, 0.0), (0.33, 0.0), (0.33, 0.16), (0.28, 0.20), (0.30, 0.28), (0.25, 0.34), (0.235, 1.2), (0.205, 4.45), (0.24, 4.50), (0.215, 4.56), (0.30, 4.78), (0.36, 4.84), (0.36, 4.95), (0.0, 4.95)], white, (x, y, 0), 36)
            for k in range(14): a = k / 14 * TAU; tube('acanthus', curve([(x + 0.215 * math.cos(a), y + 0.215 * math.sin(a), 4.55), (x + 0.26 * math.cos(a), y + 0.26 * math.sin(a), 4.70), (x + 0.36 * math.cos(a), y + 0.36 * math.sin(a), 4.80), (x + 0.37 * math.cos(a), y + 0.37 * math.sin(a), 4.73)], 5), 0.020, white, 6)
        box('beam', (min(q_ * (X - 0.85), q_ * X), -10, 4.95), (max(q_ * (X - 0.85), q_ * X), Y, 5.45), white, 0.03); box('dentil', (min(q_ * (X - 0.95), q_ * X), -10, 5.45), (max(q_ * (X - 0.95), q_ * X), Y, 5.60), white, 0.02)
        for y in (-0.4, 2.8, 5.95): box('mirror', (q_ * (X - 0.13) - 0.01, y - 0.75, 0.9), (q_ * (X - 0.13) + 0.01, y + 0.75, 3.9), mat('mirror', '#b9c6dc', 0.03, 1.0)); [tube('mframe', [(q_ * (X - 0.15), y - 0.78, 0.86), (q_ * (X - 0.15), y - 0.78, 3.94), (q_ * (X - 0.15), y + 0.78, 3.94), (q_ * (X - 0.15), y + 0.78, 0.86), (q_ * (X - 0.15), y - 0.78, 0.86)], 0.045, silver, 8)]
    th = np.linspace(0, math.pi, 40); sheet('vault', [[(-(X - 0.8) * math.cos(a), y, 5.6 + 2.3 * math.sin(a)) for a in th] for y in (-10, Y + 0.2)], plaster); [tube('rib', [(-(X - 0.84) * math.cos(a), y, 5.6 + 2.26 * math.sin(a)) for a in th], 0.075, white, 8) for y in (-5.2, -2.0, 1.2, 4.4, 7.7)]; front('lunette', Y + 0.02, -X, X, 5.4, 8.6, [], plaster, 0.3)
    def chandelier(at, k):
        P = [lathe('stem', [(0.0, 1.55), (0.02, 1.5), (0.02, 1.0), (0.07, 0.95), (0.03, 0.88), (0.05, 0.72), (0.12, 0.62), (0.05, 0.50), (0.04, 0.35), (0.13, 0.22), (0.16, 0.12), (0.08, 0.02), (0.03, -0.08), (0.05, -0.14), (0.0, -0.20)], silver, n=32), tube('chain', [(0, 0, 1.5), (0, 0, 4.2)], 0.012, silver, 6)]
        for n_, R, z in ((12, 0.92, 0.12), (8, 0.55, 0.62)):
            for i in range(n_):
                a = i / n_ * TAU + z; c, s_ = math.cos(a), math.sin(a); P.append(tube('arm', curve([(0.08 * c, 0.08 * s_, z + 0.05), (0.35 * R * c, 0.35 * R * s_, z - 0.14), (0.8 * R * c, 0.8 * R * s_, z - 0.10), (R * c, R * s_, z + 0.10)], 8), 0.013, silver, 8)); P += [lathe('pan', [(0.0, 0.0), (0.03, 0.0), (0.062, 0.022), (0.058, 0.026), (0.02, 0.014), (0.02, 0.03), (0.0, 0.03)], silver, (R * c, R * s_, z + 0.10), 20), lathe('candle', [(0.0, 0.02), (0.0155, 0.02), (0.0155, 0.17), (0.0, 0.17)], mat('wax', '#f6efe6', 0.5), (R * c, R * s_, z + 0.10), 12), lathe('flame', [(0.0, 0.0), (0.013, 0.02), (0.011, 0.04), (0.0, 0.085)], glow, (R * c, R * s_, z + 0.275), 10)] + [lathe('drop', [(0.0, 0.0), (0.012, -0.020), (0.016, -0.045), (0.0, -0.085)], crystal, (R * c * f, R * s_ * f, z + 0.085 - (0.0 if f == 1 else 0.17)), 8) for f in (1.0, 0.72)]
                b = a + TAU / n_; P += [lathe('bead', [(0.0, 0.012), (0.012, 0.0), (0.0, -0.012)], crystal, (R * ((1 - t) * c + t * math.cos(b)), R * ((1 - t) * s_ + t * math.sin(b)), z + 0.10 - 0.20 * math.sin(math.pi * t)), 6) for t in np.linspace(0.06, 0.94, 11)]
        P += [lathe('bead', [(0.0, 0.012), (0.012, 0.0), (0.0, -0.012)], crystal, (0.55 * math.cos(a) * (1 - t) ** 0.8, 0.55 * math.sin(a) * (1 - t) ** 0.8, 0.70 + 0.75 * t - 0.16 * math.sin(math.pi * t)), 6) for a in np.arange(8) * TAU / 8 for t in np.linspace(0, 0.96, 14)]; turned(P, at, 0.2, k=k); lamp('POINT', (at[0], at[1], at[2] + 0.35 * k), (0, 0, 0), '#ffc39a', 330 * k * k, 0.55 * k)
    chandelier((0, -0.6, 4.55), 1.25); chandelier((0, 5.2, 4.75), 0.95)
    for q_ in (-1, 1):
        for y in (-2.0, 1.2, 4.4): x = q_ * (X - 0.70); P = [tube('sconce', curve([(x + q_ * 0.06, y, 2.35), (x - q_ * 0.10, y + d, 2.25), (x - q_ * 0.18, y + d * 1.5, 2.42)], 8), 0.012, silver, 8) for d in (-0.12, 0.12)] + [lathe('candle', [(0.0, 0.0), (0.03, 0.0), (0.03, 0.01), (0.014, 0.012), (0.014, 0.15), (0.0, 0.15)], mat('wax2', '#f6efe6', 0.5), (x - q_ * 0.18, y + d * 1.5, 2.42), 12) for d in (-0.12, 0.12)] + [lathe('flame', [(0.0, 0.0), (0.012, 0.018), (0.010, 0.036), (0.0, 0.075)], glow, (x - q_ * 0.18, y + d * 1.5, 2.575), 10) for d in (-0.12, 0.12)]; lamp('POINT', (x - q_ * 0.30, y, 2.70), (0, 0, 0), '#ffb98c', 24, 0.12)
    # Red curtains tied back at the tall windows, and the piano that played.
    red = mat('red', '#7a1730', 0.85, vary=('#961f3c', 4), Sheen_Weight=0.8)
    for cx, w, h in A:
        for q_ in (-1, 1): sheet('drape', [[(cx + q_ * (w + 0.16 - (0.10 + 0.52 * w * u) * (1 - 0.72 * math.exp(-((v - 0.62) / 0.20) ** 2) * u - 0.35 * (v > 0.62) * u * min(1, (v - 0.62) * 3))), Y - 0.24 - 0.05 * math.sin(u * 26 + v * 2), h * 0.99 * (1 - v) + 0.02) for u in np.linspace(0, 1, 60)] for v in np.linspace(0, 1, 50)], red)
    turned(grand(mat('black', '#08070b', 0.55, Specular_IOR_Level=0.10), mat('plate', '#aeb4c4', 0.32, 0.9), mat('ivory', '#f6f0e8', 0.35), mat('ebony', '#0c0a0f', 0.25), mat('steel', '#d3d8e2', 0.25, 1.0)), (-1.25, 2.55, 0), math.pi / 2 + 0.55); lamp('AREA', (0, Y + 1.5, 5), (0, 0, 0), '#8fb4ff', 620, 3.2); return S


SCENES = {'experience': experience, 'witcher': witcher, 'northshore': northshore, 'careless': careless, 'lighthouse': lighthouse, 'elise': elise, 'beanie': beanie, 'pier': pier, 'balloons': balloons, 'stairs': stairs, 'chair': chair, 'waltz': waltz}
if __name__ == '__main__':
    for name in WHICH: S = (SCENES.get(name) or getattr(plates, name))(0.77); S.render.filepath = f'{DIR}/{name}.png'; bpy.ops.render.render(write_still=True); print('rendered', name, flush=True)
