"""The lounge's furniture, piece by piece, as he picked them on 2026-12-04 (the drafts' options in brackets): the
tailored sofa and armchairs (A), the gored bean bag (A), the rug's bound edge (A), the walnut coffee table (A), the
steel console table and its ribbed lamp (B), the arc floor lamp (C), the fireplace with a real firebox and logs (A),
the slim TV (A), walnut towers (A), the open steel console unit with the headset on its stand (B), the sci-fi holochess
table (B) with piped poufs (A), the slatted window seat (B), the egg chair on its low seat (A), the snake plant (B), the
walnut cat tree (B) and the cat walk on brackets (A). Each registers its colliders; lounge.py places the seats."""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix
from lib.core import sphere, link, collider, disc_rects, principled, node_mat, noisy, lamp, P, bezier
from lib.furnish import (basis, bands, frame, cushion, cord, pipe_seam, rod, turned, rbox, ring_pts, grid_surface, bag,
                         pleated, holed_panel, UP)
from lib import soft
from zones.layout import PIT_Z, D

Z = PIT_Z
ZR = Z + 0.012       # the rug's top
GX, GY = 4.6, 10.5
TVY, CS = 10.6, 12.75
HX, HY = 8.1, 12.65
RUG_C, RUG_R = Vector((GX + 0.15, GY)), 2.3
FACE_X = basis((0, 1, 0), (0, 0, 1), (1, 0, 0))  # a piece's thickness toward +x: the room, for things on the west wall


def materials(M):
    new = {
        'piping': lambda: principled('piping', (0.085, 0.09, 0.105), 0.9),
        'rug_bind': lambda: principled('rug_bind', (0.035, 0.07, 0.16), 0.9),
        'ceramic': lambda: principled('ceramic', (0.8, 0.78, 0.73), 0.5),
        'ceramic_dark': lambda: principled('ceramic_dark', (0.12, 0.2, 0.22), 0.45),
        'sisal': lambda: node_mat('sisal', bands((0.52, 0.42, 0.27), (0.36, 0.28, 0.17), 60)),
        'carpet': lambda: node_mat('carpet', noisy((0.3, 0.29, 0.28), 140, 0.3, 1.0)),
        'firebrick': lambda: node_mat('firebrick', noisy((0.085, 0.045, 0.034), 30, 0.35, 0.9)),
        'stone_slab': lambda: node_mat('stone_slab', noisy((0.13, 0.13, 0.14), 6, 0.35, 0.85)),
        'bark': lambda: node_mat('bark', noisy((0.06, 0.042, 0.03), 35, 0.55, 0.95)),
        'char': lambda: node_mat('char', noisy((0.018, 0.016, 0.015), 50, 0.5, 1.0)),
        'log_end': lambda: principled('log_end', (0.36, 0.25, 0.15), 0.9),
        'coal': lambda: node_mat('coal', noisy((0.03, 0.026, 0.024), 40, 0.5, 0.95)),
        'ash': lambda: node_mat('ash', noisy((0.15, 0.145, 0.14), 25, 0.3, 1.0)),
        'foam': lambda: principled('foam', (0.03, 0.03, 0.032), 0.95),
        # The egg's shell smooth with a faint grain (a fine weave bakes as blotches at its light map's size), its ribs
        # and rim a darker cane.
        'egg_shell': lambda: node_mat('egg_shell', noisy((0.4, 0.28, 0.15), 40, 0.06, 0.8)),
        'egg_cane': lambda: principled('egg_cane', (0.27, 0.18, 0.09), 0.7),
    }
    for k, f in new.items():
        if k not in M:
            M[k] = f()


def on_rug(x, y):
    return (Vector((x, y)) - RUG_C).length < RUG_R - 0.005


# ---------------------------------------------------------------- sofa and armchairs
def seating(pre, front_mid, v_dir, W, n, M, mat, pillows=()):
    """Tailored seating, front middle at front_mid on the pit floor, its back toward v_dir: tapered walnut legs, track
    arms and cushions with piping, the back raked 12 degrees. Sized to the character: seat 0.45 m up, 0.47 m deep to the
    back cushions. n seats across (a sofa), or one (an armchair). Returns the local frame, seat depth and seat top."""
    T, B = frame(Vector((front_mid[0], front_mid[1], Z)), v_dir)
    u_, v_, w_ = B.col[0], B.col[1], B.col[2]
    fl = ZR - Z if on_rug(*front_mid) else 0.0
    sofa = n > 1
    ta, SD, tbc, th, rake = (0.16 if sofa else 0.14), 0.47, 0.16, 0.44, math.radians(12)
    DP, deck0, deck1, seat1, arm_top = 0.9, 0.11 + fl, 0.33, 0.44, 0.62
    inner = W / 2 - ta
    r_up = w_ * math.cos(rake) + v_ * math.sin(rake)
    n_f = -v_ * math.cos(rake) + w_ * math.sin(rake)
    Rk = basis(u_, r_up, n_f)
    for su in (-1, 1):
        for sv in (0.06, DP - 0.06):
            for k, uu in enumerate([su * (W / 2 - 0.06)] + ([0.0] if sofa and su > 0 else [])):
                p = T(uu, sv, fl)
                rod(f'{pre}_leg{su}{round(sv * 100)}{k}', p, p + w_ * (deck0 - fl), 0.016, 0.024, M['walnut'], square=True, smooth=False)
    rbox(f'{pre}_base', (W - 0.02, DP - 0.02, deck1 - deck0), T(0, DP / 2, (deck0 + deck1) / 2), M[mat], B, bevel=0.018)
    # Seat cushions run under the back cushions to the back frame.
    sw = 2 * inner / n
    sv1 = SD + tbc + 0.01
    for i in range(n):
        uc = -inner + sw * (i + 0.5)
        _, lp = cushion(f'{pre}_seat_cushion{i}', (sw - 0.008, sv1 - 0.005, seat1 - deck1), T(uc, (sv1 + 0.005) / 2, (deck1 + seat1) / 2), M['cushion'], B,
                        rc=0.035, re=0.025, crown=0.012, belly=0.004, step=0.22)
        pipe_seam(f'{pre}_seat_cushion{i}_welt', lp['top'], 0.0055, M['cushion'], push=0.002)
        e = T(uc, SD, seat1 - 0.005)
        _, lp = cushion(f'{pre}_back_cushion{i}', (sw - 0.012, th, tbc), e + r_up * th / 2 - n_f * tbc / 2, M['cushion'], Rk, rc=0.04, re=0.03, crown=0.014, step=0.22)
        pipe_seam(f'{pre}_back_cushion{i}_welt', lp['top'], 0.0055, M['cushion'], push=0.002)
    bf_t, bf_h = 0.13, 0.78 - deck1
    e = T(0, sv1, deck1)
    _, lp = cushion(f'{pre}_back_frame', (2 * inner, bf_h / math.cos(rake), bf_t), e + r_up * (bf_h / math.cos(rake)) / 2 - n_f * bf_t / 2, M[mat], Rk,
                    rc=0.02, re=0.03, crown=0, belly=0.0)
    pipe_seam(f'{pre}_back_frame_welt', lp['top'], 0.005, M['piping'])
    # 2 mm over the base's top: sharing its face, the two baked black and flickered over each other.
    rbox(f'{pre}_deck_back', (2 * inner, DP - sv1, 0.02), T(0, (DP + sv1) / 2, deck1 - 0.008), M[mat], B)
    for su in (-1, 1):
        _, lp = cushion(f'{pre}_arm{su}', (ta, DP, arm_top - deck0), T(su * (W / 2 - ta / 2), DP / 2, (deck0 + arm_top) / 2), M[mat], B, rc=0.03, re=0.03, crown=0.004, belly=0.0, step=0.25)
        pipe_seam(f'{pre}_arm{su}_welt', lp['top'], 0.005, M['piping'], push=0.001)
    # Piped throw pillows leaning on the back cushions.
    for k, (uu, m, yaw) in enumerate(pillows):
        pr = math.radians(14)
        Rz = Matrix.Rotation(math.radians(yaw), 3, w_)
        pu, pup, pn = Rz @ u_, Rz @ (w_ * math.cos(pr) + v_ * math.sin(pr)), Rz @ (-v_ * math.cos(pr) + w_ * math.sin(pr))
        s, t = 0.44, 0.13
        e = T(uu, SD - t * math.cos(pr) - 0.005, seat1 + 0.01)
        _, lp = cushion(f'{pre}_pillow{k}', (s, s, t), e + pup * s / 2 - pn * t / 2, M[m], basis(pu, pup, pn), rc=0.05, re=0.045, crown=0.025, belly=0.0,
                        pinch=0.25, step=0.16, dome=1.0)
        pipe_seam(f'{pre}_pillow{k}_welt', lp['top'], 0.005, M['piping'])
    return T, SD, seat1, DP


def sofa(M):
    """The three-seat sofa facing the TV, its back on x 6.5 where the old one's was. Returns its front edge's x."""
    W, DP = 2.96, 0.9
    xf = 6.5 - DP
    seating('couch_e', (xf, GY), (1, 0, 0), W, 3, M, 'sofa', pillows=[(-1.0, 'cushion_teal', 12), (1.0, 'cushion_rust', -10)])
    y0, y1, ta = GY - W / 2, GY + W / 2, 0.16
    collider('couch_e', (xf, y0 + ta, Z - 1), (6.5, y1 - ta, Z + 0.42))
    for i, (a, b) in enumerate(((y0, y0 + ta), (y1 - ta, y1))):
        collider(f'couch_e_arm{i}', (xf, a, Z - 1), (6.5, b, Z + 0.62))
    return xf


def armchair(i, front_y, sy, M):
    """An armchair matching the sofa, its front at front_y, its back toward +y (sy 1) or -y (sy -1)."""
    W, DP = 0.86, 0.9
    seating(f'armchair{i}', (GX, front_y), (0, sy, 0), W, 1, M, 'sofa')
    a, b = sorted((front_y, front_y + sy * DP))
    collider(f'armchair{i}', (GX - W / 2, a, Z - 1), (GX + W / 2, b, Z + 0.62))


# ---------------------------------------------------------------- bean bag, rug, coffee table
def beanbag(BX, M):
    """The classic round bag: six sewn gores, a seam round the top panel, the seat pressed in toward the front (west),
    a carry handle at the back."""
    c = Vector((BX, GY, ZR))
    R, H = 0.45, 0.44

    def f(th, s):
        ph = -math.pi / 2 + math.pi * s
        r = R * max(0.0, math.cos(ph)) ** 0.55
        z = H / 2 * (1 + math.copysign(abs(math.sin(ph)) ** 0.8, math.sin(ph)))
        x, y = r * math.cos(th), r * math.sin(th) * 1.04
        if s < 0.35:
            k = 1 + 0.08 * (0.35 - s) / 0.35
            x, y = x * k, y * k
        g = 1 - 0.022 * math.exp(-(((th % (math.pi / 3)) - math.pi / 6) / 0.07) ** 2) * math.sin(math.pi * min(1, s / 0.85))
        x, y = x * g, y * g
        dx = x + 0.08
        z -= 0.17 * math.exp(-(dx * dx + y * y) / (2 * 0.15 ** 2)) * (s > 0.5) * min(1, (s - 0.5) / 0.15)
        z += 0.004 * math.sin(7 * th + 9 * s) * (0.2 < s < 0.6)
        return c + Vector((x, y, max(0.0, z)))
    bag('beanbag', f, 48, 20, M['beanbag'])

    def on(p, out=0.0045, up=0.0):
        # A seam's line set on the cloth rather than half inside it: out from the bag's axis, and up for the top seam.
        v = Vector((p.x - c.x, p.y - c.y, 0))
        return p + (v.normalized() * out if v.length > 1e-6 else Vector()) + Vector((0, 0, up))
    for k in range(6):
        th = math.pi / 6 + k * math.pi / 3
        # Each gore seam stops just under the top seam, so its end tucks beneath it instead of showing.
        cord(f'beanbag_seam{k}', [on(f(th, 0.08 + 0.735 * i / 23)) for i in range(24)], 0.005, M['beanbag'], seg=8, closed=False)
    cord('beanbag_seam_top', [on(f(2 * math.pi * i / 48, 0.83), 0.004, 0.003) for i in range(48)], 0.0055, M['beanbag'], seg=8)
    b0 = f(0.0, 0.62)
    cord('beanbag_handle', [b0 + Vector(v) for v in ((0.004, -0.045, 0), (0.03, -0.03, 0.01), (0.04, 0, 0.012), (0.03, 0.03, 0.01), (0.004, 0.045, 0))], 0.008, M['beanbag'], seg=5, closed=False)
    collider('beanbag', (BX - 0.46, GY - 0.48, Z - 1), (BX + 0.47, GY + 0.48, Z + 0.4))


def rug_edge(M):
    # A navy bound edge folded over the round rug's rim (the rug itself is lib/core.py rug()).
    prof = [(RUG_R - 0.05, 0.0), (RUG_R - 0.05, 0.0135), (RUG_R - 0.03, 0.0148), (RUG_R - 0.004, 0.0145), (RUG_R + 0.004, 0.0125),
            (RUG_R + 0.006, 0.006), (RUG_R + 0.004, 0.0), (RUG_R - 0.05, 0.0)]
    turned('rug_lounge_bind', prof, (RUG_C.x, RUG_C.y, Z), M['rug_bind'], seg=72)


def coffee_table(M):
    """Mid-century walnut: a rounded top on an apron, splayed tapered legs with brass ferrules, a lower shelf; two books
    and a small bowl on it."""
    TX, top = GX - 0.1, Z + 0.42
    cushion('coffee_top', (0.6, 1.1, 0.032), (TX, GY, top - 0.016), M['walnut'], rc=0.07, re=0.012, crown=0, belly=0.0, seams=())
    for s in (-1, 1):
        rbox(f'coffee_apron_x{s}', (0.018, 0.86, 0.06), (TX + s * 0.22, GY, top - 0.062), M['walnut'], bevel=0.003)
        rbox(f'coffee_apron_y{s}', (0.42, 0.018, 0.06), (TX, GY + s * 0.42, top - 0.062), M['walnut'], bevel=0.003)
    for sx in (-1, 1):
        for sy in (-1, 1):
            t = Vector((TX + sx * 0.215, GY + sy * 0.415, top - 0.04))
            b = Vector((TX + sx * 0.245, GY + sy * 0.455, ZR + 0.03))
            rod(f'coffee_leg{sx}{sy}', t, b, 0.022, 0.013, M['walnut'], seg=10)
            d = (b - t).normalized()
            rod(f'coffee_ferrule{sx}{sy}', b, b + d * 0.03 / abs(d.z), 0.0135, 0.0125, M['brass'], seg=10)
    sh = ZR + 0.14
    rbox('coffee_shelf', (0.46, 0.86, 0.016), (TX, GY, sh), M['walnut'], bevel=0.003)
    for s in (-1, 1):
        rbox(f'coffee_stretcher{s}', (0.016, 0.9, 0.025), (TX + s * 0.232, GY, sh - 0.018), M['walnut'])
    rbox('coffee_book0', (0.24, 0.3, 0.028), (TX + 0.04, GY - 0.24, top + 0.014), M['book2'], Matrix.Rotation(0.12, 3, 'Z'), bevel=0.003)
    rbox('coffee_book1', (0.21, 0.27, 0.022), (TX + 0.05, GY - 0.25, top + 0.039), M['book3'], Matrix.Rotation(-0.08, 3, 'Z'), bevel=0.003)
    turned('coffee_bowl', [(0.0, 0.0), (0.045, 0.0), (0.075, 0.025), (0.095, 0.055), (0.088, 0.058), (0.068, 0.03), (0.0, 0.012)], (TX - 0.02, GY + 0.26, top), M['ceramic_dark'], seg=20)
    collider('coffee_table', (TX - 0.3, GY - 0.55, Z - 1), (TX + 0.3, GY + 0.55, Z + 0.42))


# ---------------------------------------------------------------- behind the sofa: console table, floor lamp
def console_table(M, E):
    """Behind the sofa: a black steel frame of square tube, a walnut top and shelf with a basket and books; a lamp with a
    glazed ceramic column and a pleated shade. Returns where its bulb is (for the lamp's bake light)."""
    CX, top = GX + 2.25, Z + 0.74
    cushion('console_table', (0.34, 2.0, 0.035), (CX, GY, top - 0.0175), M['walnut'], rc=0.015, re=0.006, crown=0, belly=0, step=0.25, seams=())
    t = 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            lx, ly = CX + sx * 0.14, GY + sy * 0.96
            z0 = ZR if on_rug(lx, ly) else Z
            rbox(f'console_table_leg{sx}{sy}', (t, t, Z + 0.705 - z0), (lx, ly, (z0 + Z + 0.705) / 2), M['black'])
    for k, zz in enumerate((top - 0.045, Z + 0.14)):
        for sx in (-1, 1):
            rbox(f'console_table_rail{k}{sx}', (t, 1.9, t), (CX + sx * 0.14, GY, zz), M['black'])
        for sy in (-1, 1):
            rbox(f'console_table_rung{k}{sy}', (0.26, t, t), (CX, GY + sy * 0.96, zz), M['black'])
    rbox('console_table_shelf', (0.3, 1.9, 0.022), (CX, GY, Z + 0.161), M['walnut'], bevel=0.003)
    turned('console_table_basket', [(0, 0), (0.13, 0), (0.14, 0.17), (0.13, 0.17), (0.122, 0.01), (0, 0.01)], (CX, GY - 0.5, Z + 0.172), M['rattan'], seg=20, flat=True)
    for k in range(4):
        rbox(f'console_table_book{k}', (0.2, 0.03, 0.24 - 0.02 * (k % 2)), (CX, GY + 0.3 + 0.034 * k, Z + 0.172 + (0.12 - 0.01 * (k % 2))), M[f'book{k % 4 + 1}'], bevel=0.002)
    b = Vector((CX, GY + 0.6, top))
    # A clean glazed column: a foot, a gentle swell and a shoulder up to the neck.
    prof = [(0, 0), (0.06, 0), (0.062, 0.008), (0.058, 0.03), (0.062, 0.1), (0.064, 0.15), (0.058, 0.215), (0.042, 0.25), (0.028, 0.265), (0, 0.27)]
    turned('console_lamp_base', prof, b, M['ceramic'], seg=48)
    rod('console_lamp_neck', b + Vector((0, 0, 0.27)), b + Vector((0, 0, 0.35)), 0.008, 0.008, M['brass'], seg=10)
    pleated('console_lamp_shade', b + Vector((0, 0, 0.31)), 0.16, 0.11, 0.22, 28, M['lampshade'])
    bulb = b + Vector((0, 0, 0.41))
    sphere('console_lamp_bulb', 0.035, bulb, E['warm'], sub=2, kind='emit')
    collider('console_table', (CX - 0.17, GY - 1.0, Z - 1), (CX + 0.17, GY + 1.0, Z + 0.74))
    return bulb


def floor_lamp(M, E, LX, LY):
    """An arc lamp: a heavy stone disc off the rug with a brass collar in its middle; the pole rises straight out of the
    collar's centre, then a brass arc carries a black dome shade over the sofa's end seat, its foot 1.75 m over the pit
    floor, well clear of a head on the sofa. Returns where its bulb is (for the lamp's bake light)."""
    SX, SY, SZ = 5.85, 9.45, Z + 1.75
    turned('lounge_lamp_base', [(0, 0), (0.18, 0), (0.185, 0.008), (0.18, 0.05), (0.03, 0.055), (0, 0.055)], (LX, LY, Z), M['stone_slab'], seg=48)
    turned('lounge_lamp_collar', [(0, 0), (0.024, 0), (0.026, 0.01), (0.02, 0.035), (0.014, 0.04), (0, 0.04)], (LX, LY, Z + 0.055), M['brass'], seg=24)
    # Straight up out of the collar's centre, then the arc leaves the pole's top along its line, so the two read as one.
    p0, p1 = Vector((LX, LY, Z + 0.09)), Vector((LX, LY, Z + 1.2))
    rod('lounge_lamp_pole', p0, p1, 0.012, 0.012, M['brass'], seg=16)
    P1, P2, P3 = Vector((LX, LY, Z + 1.85)), Vector((LX - 0.05, LY + 0.25, Z + 2.25)), Vector((SX, SY, Z + 2.02))
    arc = [p1 * (1 - t) ** 3 + P1 * 3 * (1 - t) ** 2 * t + P2 * 3 * (1 - t) * t * t + P3 * t ** 3 for t in (k / 36 for k in range(37))]
    cord('lounge_lamp_arc', arc, 0.012, M['brass'], seg=16, closed=False)
    rod('lounge_lamp_drop', P3, Vector((SX, SY, SZ + 0.17)), 0.006, 0.006, M['brass'], seg=12)
    prof = [(0, 0.17), (0.03, 0.17), (0.1, 0.152), (0.16, 0.105), (0.193, 0.035), (0.2, 0.0), (0.193, 0.0), (0.154, 0.095), (0.095, 0.142), (0.03, 0.16), (0, 0.16)]
    turned('lounge_lamp_shade', prof, (SX, SY, SZ), M['black'], seg=48)
    bulb = Vector((SX, SY, SZ + 0.08))
    sphere('lounge_lamp_bulb', 0.045, bulb, E['warm'], sub=2, kind='emit')
    collider('lounge_lamp', (LX - 0.19, LY - 0.19, Z - 1), (LX + 0.19, LY + 0.19, Z + 1.2))
    return bulb


# ---------------------------------------------------------------- the TV wall
FIRE_Z0, FIRE_Z1, FIRE_W = 0.35, 0.75, 1.6   # the firebox opening's bottom, top and width; its back wall at x 0.15


def chimney(M):
    # The chimney breast with a real firebox recess cut into it: five stone boxes round the opening.
    y0, y1 = TVY - 1.4, TVY + 1.4
    for nm, (a, b) in (('chimney_low', ((0, y0, 0), (0.45, y1, FIRE_Z0))), ('chimney_high', ((0, y0, FIRE_Z1), (0.45, y1, 6.5))),
                       ('chimney_pier0', ((0, y0, FIRE_Z0), (0.45, TVY - FIRE_W / 2, FIRE_Z1))), ('chimney_pier1', ((0, TVY + FIRE_W / 2, FIRE_Z0), (0.45, y1, FIRE_Z1))),
                       ('chimney_back', ((0, TVY - FIRE_W / 2, FIRE_Z0), (0.15, TVY + FIRE_W / 2, FIRE_Z1)))):
        a, b = Vector(a), Vector(b)
        rbox(nm, b - a, (a + b) / 2, M['stone_fire'])


def _log(name, p0, p1, r, M, seed, stub=None):
    # A log: an uneven, slightly bent trunk in bark, charred black toward both ends, the end grain inside a burnt rim.
    rnd = random.Random(seed)
    p0, p1 = Vector(p0), Vector(p1)
    ax = (p1 - p0).normalized()
    side = ax.cross(UP).normalized()
    up = side.cross(ax)
    n, segs, L = 9, 12, (p1 - p0).length
    ph = [rnd.uniform(0, 6.28) for _ in range(3)]
    bm = bmesh.new()
    rings = []
    for i in range(n + 1):
        t = i / n
        c = p0 + ax * L * t + up * 0.012 * math.sin(math.pi * t)
        rr = r * (1 - 0.08 * t)
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            q = rr * (1 + 0.05 * math.sin(3 * a + ph[0] + 2 * t) + 0.03 * math.sin(7 * a + ph[1]) + 0.025 * math.sin(11 * t + ph[2]))
            ring.append(bm.verts.new(P(c + (side * math.cos(a) + up * math.sin(a)) * q)))
        rings.append(ring)
    for i in range(n):
        charred = i == 0 or i == n - 1
        for k in range(segs):
            j = (k + 1) % segs
            bm.faces.new((rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k])).material_index = 1 if charred else 0
    for e, ring in ((0, rings[0]), (1, rings[-1])):
        c = sum((v.co for v in ring), Vector()) / segs
        inner = [bm.verts.new(c + (v.co - c) * 0.78 + ax * (0.003 if e else -0.003)) for v in ring]
        mid = bm.verts.new(c + ax * (-0.004 if e else 0.004))
        for k in range(segs):
            j = (k + 1) % segs
            bm.faces.new((ring[k], ring[j], inner[j], inner[k])).material_index = 1
            bm.faces.new((inner[k], inner[j], mid)).material_index = 2
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = soft.smooth(link(name, bm, M['bark']))
    o.data.materials.append(M['char'])
    o.data.materials.append(M['log_end'])
    if stub:
        at, d = stub
        a = p0 + ax * L * at
        rod(f'{name}_stub', a, a + (up * 0.8 + side * d).normalized() * (r + 0.035), r * 0.32, r * 0.24, M['bark'], seg=8)


def fireplace(M):
    """A real firebox in the breast: firebrick lining laid in courses with splayed cheeks and a sooted top, a stone
    surround and header, a grate with upturned bars, three logs (bark, charred ends, branch stubs) on a bed of coals and
    ash, the hearth in three stone slabs (its top still 0.08 m). The chimney breast round it is chimney(), built
    apart so it stays in the room's light map. The flames and the coals' glow are the page's (web/src/hearth.js),
    placed by META['fire']; the fire's light is baked from three small lamps under the grate."""
    fz0, fz1 = FIRE_Z0, FIRE_Z1
    rbox('fire_lining_back', (0.02, 1.4, 0.4), (0.16, TVY, 0.55), M['firebrick'])
    for k in range(1, 4):
        rbox(f'fire_lining_course{k}', (0.004, 1.38, 0.006), (0.172, TVY, fz0 + 0.1 * k), M['ash'])
        for j in range(7):
            yy = TVY - 0.66 + 0.22 * j + (0.11 if k % 2 else 0)
            if abs(yy - TVY) < 0.68:
                rbox(f'fire_lining_joint{k}{j}', (0.004, 0.006, 0.094), (0.172, yy, fz0 + 0.1 * k - 0.05), M['ash'])
    for s in (-1, 1):
        o = rbox(f'fire_lining_cheek{s}', (0.3, 0.02, 0.4), (0, 0, 0), M['firebrick'])
        o.data.transform(Matrix.Translation((0.3, TVY + s * 0.75, 0.55)) @ Matrix.Rotation(-s * 0.3, 4, 'Z'))
    # These reach 5 mm into the breast, so no back of theirs lies in its face.
    rbox('fire_soot', (0.3, FIRE_W - 0.02, 0.02), (0.3, TVY, fz1 - 0.005), M['char'])
    rbox('fire_floor', (0.3, FIRE_W, 0.012), (0.3, TVY, fz0 + 0.006), M['ash'])
    for s in (-1, 1):
        rbox(f'fire_jamb{s}', (0.04, 0.198, fz1 - 0.06), (0.465, TVY + s * 0.899, 0.08 + (fz1 - 0.06) / 2), M['stone_slab'], bevel=0.006)
    rbox('fire_header', (0.05, 2.0, 0.2), (0.47, TVY, fz1 + 0.1), M['stone_slab'], bevel=0.008)
    rbox('fire_sill', (0.045, FIRE_W, 0.05), (0.4675, TVY, fz0 - 0.025), M['stone_slab'], bevel=0.006)
    # The grate: bars upturned at the front on two rails and four feet.
    for k in range(5):
        yy = TVY - 0.34 + 0.17 * k
        cord(f'fire_grate_bar{k}', [Vector((0.21, yy, fz0 + 0.068)), Vector((0.37, yy, fz0 + 0.068)), Vector((0.395, yy, fz0 + 0.09)), Vector((0.4, yy, fz0 + 0.125))],
             0.007, M['black'], seg=6, closed=False)
    for s in (-1, 1):
        rbox(f'fire_grate_rail{s}', (0.014, 0.76, 0.014), (0.3 + s * 0.08, TVY, fz0 + 0.054), M['black'])
        for s2 in (-1, 1):
            rod(f'fire_grate_foot{s}{s2}', (0.3 + s * 0.08, TVY + s2 * 0.36, fz0 + 0.047), (0.3 + s * 0.08, TVY + s2 * 0.36, fz0 + 0.012), 0.008, 0.008, M['black'], seg=6)
    # Coals among the ash under and round the grate (dark: the page lights them).
    rnd = random.Random(3)
    bm = bmesh.new()
    for k in range(44):
        y, x = TVY - 0.5 + rnd.random(), 0.2 + 0.19 * rnd.random()
        ret = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.014 + 0.014 * rnd.random())
        bmesh.ops.scale(bm, vec=(1.3, 1.0, 0.55), verts=ret['verts'])
        bmesh.ops.rotate(bm, cent=Vector(), matrix=Matrix.Rotation(rnd.uniform(0, 6.28), 3, 'Z'), verts=ret['verts'])
        bmesh.ops.translate(bm, vec=P((x, y, fz0 + 0.016)), verts=ret['verts'])
    soft.smooth(link('fire_coals', bm, M['coal']))
    # Laid as a fire is: a front log against the upturned bars, a back log, both clear of the bars under them, and a
    # third resting in the groove between them.
    _log('fire_log0', (0.355, TVY - 0.36, fz0 + 0.126), (0.35, TVY + 0.32, fz0 + 0.125), 0.048, M, 1, stub=(0.62, 0.3))
    _log('fire_log1', (0.24, TVY - 0.3, fz0 + 0.121), (0.245, TVY + 0.38, fz0 + 0.12), 0.042, M, 2)
    _log('fire_log2', (0.30, TVY - 0.22, fz0 + 0.191), (0.295, TVY + 0.24, fz0 + 0.19), 0.036, M, 3, stub=(0.35, -0.5))
    for k in range(3):
        rbox(f'hearth{k}', (0.7, 2.2 / 3 - 0.004, 0.08), (0.8, TVY - 1.1 + (2.2 / 3) * (k + 0.5), 0.04), M['stone_slab'], bevel=0.01, seg=2)
    # The fire lights the logs from the coals under them, so their tops stay dark bark; a lamp among the logs bleached them.
    for k, yy in enumerate((TVY - 0.3, TVY, TVY + 0.3)):
        lamp(f'L_fire_bed{k}', 7, (0.31, yy, fz0 + 0.03), (1.0, 0.42, 0.12), soft=0.05)


def tv(M):
    # A slim panel: a rounded back shell, a thin dark metal bezel just proud of the screen (the page's), a logo bar.
    w, h = 2.0, 1.125
    rbox('tv_back', (0.03, w + 0.04, h + 0.04), (0.47, TVY, 1.8), M['black'], bevel=0.01, seg=3)
    for nm, size, c in (('tv_bezel_t', (0.008, w + 0.03, 0.012), (0.4985, TVY, 1.8 + h / 2 + 0.006)), ('tv_bezel_b', (0.008, w + 0.03, 0.02), (0.4985, TVY, 1.8 - h / 2 - 0.01)),
                        ('tv_bezel_l', (0.008, 0.012, h), (0.4985, TVY - w / 2 - 0.006, 1.8)), ('tv_bezel_r', (0.008, 0.012, h), (0.4985, TVY + w / 2 + 0.006, 1.8))):
        rbox(nm, size, c, M['metal'], bevel=0.002)
    rbox('tv_logo', (0.003, 0.08, 0.006), (0.503, TVY, 1.8 - h / 2 - 0.01), M['steel'])


def speakers(M):
    # Walnut towers on the hearth's ends: a black front with a tweeter, two woofers (pale cones in black surrounds) and a
    # port, a plinth on four spikes.
    x0, x1 = 0.5, 0.74
    xc = (x0 + x1) / 2
    for i, sy in enumerate((TVY - 0.95, TVY + 0.95)):
        rbox(f'tower_plinth{i}', (0.26, 0.26, 0.022), (xc, sy, 0.111), M['black'], bevel=0.004)
        for sx in (-1, 1):
            for s2 in (-1, 1):
                rod(f'tower_spike{i}{sx}{s2}', (xc + sx * 0.105, sy + s2 * 0.105, 0.1), (xc + sx * 0.105, sy + s2 * 0.105, 0.081), 0.01, 0.002, M['steel'], seg=6)
        rbox(f'tower_speaker{i}', (0.22, 0.22, 0.98), (xc - 0.01, sy, 0.122 + 0.49), M['walnut'], bevel=0.02, seg=2)
        rbox(f'tower_baffle{i}', (0.012, 0.2, 0.96), (x1 - 0.016, sy, 0.122 + 0.49), M['speaker'], bevel=0.004)
        for k, (z, kind) in enumerate(((0.93, 'tw'), (0.77, 'w'), (0.55, 'w'))):
            prof = ([(0, 0.012), (0.012, 0.009), (0.018, 0.003), (0.03, 0.002), (0.032, 0.0), (0, 0.0)] if kind == 'tw' else
                    [(0.0, 0.0045), (0.012, 0.004), (0.02, 0.0015), (0.022, 0.001), (0.056, 0.0065), (0.06, 0.0065), (0.068, 0.01), (0.075, 0.008), (0.078, 0.0), (0.0, 0.0)])
            o = turned(f'tower_cone{i}_{k}', prof, (0, 0, 0), M['cone'], seg=16)
            if kind == 'w':
                o.data.materials.append(M['speaker'])
                for p in o.data.polygons:
                    p.material_index = int(all(math.hypot(*o.data.vertices[v].co.xy) < 0.057 for v in p.vertices) and p.center.z > 0.0005)
            o.data.transform(Matrix.Translation((x1 - 0.01, sy, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
        rbox(f'tower_port{i}', (0.006, 0.12, 0.025), (x1 - 0.008, sy, 0.3), M['foam'], bevel=0.008)
        collider(f'tower_speaker{i}', (x0, sy - 0.13, 0.08), (x1 + 0.01, sy + 0.13, 1.13))


# ---------------------------------------------------------------- the console unit by the TV
def _pad(name, c, yaw, M, mat):
    # A game pad lying flat: a rounded body, two grips, two sticks, a pad of arrows, four buttons.
    Rz = Matrix.Rotation(yaw, 3, 'Z')
    q = lambda x, y, z: Vector(c) + Rz @ Vector((x, y, z))
    cushion(name, (0.075, 0.13, 0.028), q(0, 0, 0.014), M[mat], Rz, rc=0.03, re=0.01, crown=0.004, belly=0, step=0.05, seams=())
    for s in (-1, 1):
        rod(f'{name}_grip{s}', q(-0.01, s * 0.048, 0.016), q(-0.05, s * 0.058, 0.014), 0.016, 0.014, M[mat], seg=10)
        rod(f'{name}_stick{s}', q(-0.012, s * 0.022, 0.026), q(-0.012, s * 0.022, 0.036), 0.009, 0.009, M['black'], seg=10)
    for k, a in enumerate((0, math.pi / 2)):
        rbox(f'{name}_dpad{k}', (0.024, 0.008, 0.004), q(0.015, 0.04, 0.029 - 0.0005 * k), M['black'], Rz @ Matrix.Rotation(a, 3, 'Z'))
    for k, (dx, dy) in enumerate(((0.025, -0.04), (0.005, -0.04), (0.015, -0.03), (0.015, -0.05))):
        sphere(f'{name}_btn{k}', 0.0045, q(dx, dy, 0.029), M['black'], sub=1, scale=(1, 1, 0.6))


def console_unit(M, E):
    """By the TV: an open black steel frame with walnut shelves and a basket below; the console (two tone, vents, its
    light), two game pads, and the VR headset hanging on its stand by the strap, a hand controller beside it. The top
    shelf stays at 1.07 m, where the page's row of game cases stands."""
    xc, t = 0.6, 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            rbox(f'console_side{sx}{sy}', (t, t, 1.04), (xc + sx * 0.16, CS + sy * 0.43, 0.52), M['black'])
    for zz in (1.03, 0.53, 0.07):
        for sy in (-1, 1):
            rbox(f'console_rung{sy}_{round(zz * 100)}', (0.3, t, t), (xc, CS + sy * 0.43, zz), M['black'])
    cushion('console_shelf2', (0.36, 0.9, 0.03), (xc, CS, 1.055), M['walnut'], rc=0.012, re=0.006, crown=0, belly=0, step=0.25, seams=())
    rbox('console_shelf', (0.34, 0.84, 0.025), (xc, CS, 0.5575), M['walnut'], bevel=0.004)
    rbox('console_shelf_low', (0.34, 0.84, 0.022), (xc, CS, 0.091), M['walnut'], bevel=0.003)
    turned('console_basket', [(0, 0), (0.12, 0), (0.13, 0.16), (0.12, 0.16), (0.112, 0.01), (0, 0.01)], (xc, CS + 0.2, 0.102), M['rattan'], seg=20, flat=True)
    x, y, z = 0.6, CS - 0.22, 0.57
    cushion('console', (0.24, 0.31, 0.065), (x, y, z + 0.0325), M['white'], rc=0.02, re=0.012, crown=0.006, belly=0, step=0.08, seams=())
    rbox('console_band', (0.244, 0.02, 0.06), (x, y, z + 0.031), M['black'], bevel=0.003)
    for k in range(5):
        rbox(f'console_vent{k}', (0.12, 0.004, 0.002), (x - 0.03, y + 0.05 + 0.012 * k, z + 0.0705), M['black'])
    rbox('console_led', (0.003, 0.018, 0.004), (x + 0.1215, y - 0.06, z + 0.02), E['led_blue'], kind='emit')
    rbox('console_slot', (0.003, 0.12, 0.004), (x + 0.121, y + 0.05, z + 0.035), M['black'])
    _pad('controller0', (0.62, CS + 0.1, z), 0.3, M, 'black')
    _pad('controller1', (0.6, CS + 0.27, z), -0.2, M, 'white')
    # The headset on its stand: a weighted disc, a post, a padded cradle; the strap over it, the visor toward the room.
    top = 1.07
    sc = Vector((0.58, CS + 0.25, top))
    turned('vr_stand', [(0, 0), (0.07, 0), (0.072, 0.008), (0.06, 0.016), (0.012, 0.02), (0.01, 0.2), (0.0, 0.2)], sc, M['black'], seg=20)
    cushion('vr_stand_cradle', (0.13, 0.05, 0.03), sc + Vector((0, 0, 0.215)), M['foam'], Matrix.Rotation(math.pi / 2, 3, 'Z'), rc=0.02, re=0.012, crown=0.006, step=0.05, seams=())
    h = sc + Vector((0, 0, 0.23))
    q = lambda a, b, c: h + Vector((a, b, c))
    cushion('vr_visor', (0.175, 0.095, 0.075), q(0.12, 0, -0.07), M['white'], FACE_X, rc=0.035, re=0.022, crown=0.008, step=0.06, seams=())
    cushion('vr_lens', (0.16, 0.075, 0.03), q(0.07, 0, -0.07), M['foam'], FACE_X, rc=0.03, re=0.012, crown=0.0, step=0.06, seams=())
    for k, (dy, dz) in enumerate(((-0.065, 0.025), (0.065, 0.025), (-0.065, -0.025), (0.065, -0.025))):
        o = turned(f'vr_cam{k}', [(0, 0), (0.007, 0), (0.007, 0.002), (0, 0.002)], (0, 0, 0), M['black'], seg=10, flat=True)
        o.data.transform(Matrix.Translation(q(0.1615, dy, -0.07 + dz)) @ Matrix.Rotation(math.pi / 2, 4, 'Y'))
    pts = [q(0.06 - 0.11 * math.sin(math.pi * k / 16), 0.09 * math.cos(math.pi * k / 16), -0.07 + 0.085 * math.sin(math.pi * k / 16)) for k in range(17)]
    soft.sweep('vr_strap', [tuple(p) for p in pts], lambda t: 0.011, M['black'], n=8, flat=0.6)
    # A hand controller lying by it: a grip and its tracking ring.
    Rz = Matrix.Rotation(2.4, 3, 'Z')
    tq = lambda a, b, c: Vector((0.69, CS + 0.36, top)) + Rz @ Vector((a, b, c))
    rod('vr_touch_grip', tq(-0.045, 0, 0.018), tq(0.03, 0, 0.02), 0.017, 0.015, M['white'], seg=12)
    cord('vr_touch_ring', [tq(0.07 + 0.04 * math.cos(2 * math.pi * k / 20), 0.04 * math.sin(2 * math.pi * k / 20), 0.02) for k in range(20)], 0.007, M['white'], seg=6)
    collider('console_shelf', (0.42, CS - 0.46, -1), (0.78, CS + 0.46, 1.1))


# ---------------------------------------------------------------- holochess and the plaque's stand
def holochess(M):
    """A ribbed sci-fi drum base in eight panels with steel fins, a stepped top with a segmented steel rim round the
    board (the glowing board is lounge.py's); a piped drum pouf either side with a button on top."""
    c, n = (HX, HY, Z), 8
    turned('holo_table_base', [(0, 0), (0.3, 0), (0.3, 0.03), (0.26, 0.045), (0.22, 0.05), (0.2, 0.36), (0.25, 0.38), (0.26, 0.4), (0, 0.4)], c, M['black'], seg=n, flat=True)
    for k in range(n):
        a = 2 * math.pi * k / n
        rbox(f'holo_table_fin{k}', (0.016, 0.03, 0.29), (HX + 0.206 * math.cos(a), HY + 0.206 * math.sin(a), Z + 0.2), M['metal'], Matrix.Rotation(a, 3, 'Z'))
    turned('holo_table_top', [(0, 0.4), (0.45, 0.4), (0.45, 0.44), (0.44, 0.46), (0, 0.46)], c, M['black'], seg=32, flat=True)
    for k in range(12):
        a0 = 2 * math.pi * k / 12
        cord(f'holo_table_rim{k}', [Vector((HX + 0.415 * math.cos(a0 + 0.42 * j / 4), HY + 0.415 * math.sin(a0 + 0.42 * j / 4), Z + 0.465)) for j in range(5)], 0.006, M['steel'], closed=False)
    collider('holo_table', (HX - 0.45, HY - 0.45, Z - 1), (HX + 0.45, HY + 0.45, Z + 0.46))
    for i, sx in enumerate((-1, 1)):
        pc = (HX + sx * 0.78, HY, Z)
        m = M['cushion_teal' if i else 'cushion_rust']
        turned(f'pouf{i}', [(0, 0.03), (0.24, 0.03), (0.262, 0.05), (0.272, 0.09), (0.275, 0.2), (0.27, 0.31), (0.26, 0.345), (0.235, 0.36), (0.12, 0.372), (0.03, 0.365), (0.0, 0.358)], pc, m, seg=24)
        turned(f'pouf{i}_base', [(0, 0), (0.22, 0), (0.22, 0.032), (0, 0.032)], pc, M['black'], seg=24, flat=True)
        for k, (rr, zz) in enumerate(((0.268, 0.06), (0.262, 0.342))):
            cord(f'pouf{i}_welt{k}', ring_pts(pc, rr, Z + zz, n=28), 0.006, m)
        sphere(f'pouf{i}_button', 0.016, (pc[0], pc[1], Z + 0.362), m, sub=2, scale=(1, 1, 0.6))
        collider(f'pouf{i}', (pc[0] - 0.28, HY - 0.28, Z - 1), (pc[0] + 0.28, HY + 0.28, Z + 0.37))


def plaque_stand(M):
    """The chess plaque's stand where you come down the steps: a black base, a slim brass post with a collar, a brass
    plate leaning back like a lectern toward the steps. Returns the plate's reading face as corners top left, top right,
    bottom left, bottom right as read (web/src/pure/shahnameh.js PLAQUE_AT draws the plaque there) and the way it faces."""
    x, y = 9.42, 12.06
    yaw = math.atan2(-0.45, -0.89)
    f = Vector((math.sin(yaw), math.cos(yaw), 0))           # toward the reader
    r = Vector((-f.y, f.x, 0))                              # the reader's right
    tilt = 0.85
    u = UP * math.cos(tilt) - f * math.sin(tilt)            # up the plate
    n = f * math.cos(tilt) + UP * math.sin(tilt)            # out of its face
    turned('plaque_stand_base', [(0, 0), (0.14, 0), (0.14, 0.012), (0.13, 0.022), (0.03, 0.026), (0, 0.026)], (x, y, Z), M['black'], seg=28)
    rod('plaque_stand_post', (x, y, Z + 0.024), (x, y, Z + 0.66), 0.017, 0.017, M['brass'], seg=12)
    turned('plaque_stand_collar', [(0, 0), (0.03, 0), (0.03, 0.04), (0, 0.04)], (x, y, Z + 0.65), M['brass'], seg=16)
    c = Vector((x, y, Z + 0.76)) + f * 0.04
    w, h, t = 0.56, 0.35, 0.012
    rbox('plaque_stand_plate', (w + 0.03, h + 0.03, t), c - n * t / 2, M['brass'], basis(r, u, n), bevel=0.003)
    rod('plaque_stand_arm', (x, y, Z + 0.68), c - n * t, 0.012, 0.012, M['brass'], seg=10)
    collider('plaque_stand', (x - 0.16, y - 0.16, Z - 1), (x + 0.16, y + 0.16, Z + 0.92))
    face = c + n * 0.002
    corners = [face - r * w / 2 + u * h / 2, face + r * w / 2 + u * h / 2, face - r * w / 2 - u * h / 2, face + r * w / 2 - u * h / 2]
    return [[round(v, 4) for v in p] for p in corners], f


# ---------------------------------------------------------------- by the windows
def window_seat(M):
    """Today's size for the knees-up sit (0.5 m deep, cushion 0.53 m up): a slatted walnut front on a black plinth under a
    walnut top, the cushion in three piped sections, soft pillows against the glass and a bolster at each end."""
    WS0, WS1 = 3.5, 6.5
    xc, back, dep, top = (WS0 + WS1) / 2, D - 0.05, 0.5, 0.45
    front = back - dep
    rbox('window_seat_plinth', (WS1 - WS0 - 0.1, dep - 0.08, 0.07), (xc, back - (dep - 0.08) / 2, 0.035), M['black'])
    rbox('window_seat', (WS1 - WS0, dep - 0.06, top - 0.1), (xc, back - (dep - 0.06) / 2, 0.07 + (top - 0.1) / 2), M['matte'])
    cushion('window_seat_top', (WS1 - WS0 + 0.02, dep + 0.01, 0.03), (xc, back - dep / 2 - 0.005, top - 0.015), M['walnut'], rc=0.01, re=0.012, crown=0, belly=0, step=0.5, seams=())
    for k in range(int((WS1 - WS0 - 0.04) / 0.075)):
        rbox(f'window_seat_slat{k}', (0.05, 0.022, top - 0.1), (WS0 + 0.07 + 0.075 * k, front + 0.025, 0.07 + (top - 0.1) / 2), M['walnut'])
    cz0, cz1 = top, 0.53
    w = (WS1 - WS0 - 0.08) / 3
    for k in range(3):
        _, lp = cushion(f'window_seat_cushion{k}', (w - 0.01, dep - 0.04, cz1 - cz0), (WS0 + 0.04 + w * (k + 0.5), back - (dep - 0.04) / 2 - 0.005, (cz0 + cz1) / 2 - 0.004), M['cushion'],
                        rc=0.04, re=0.03, crown=0.01, belly=0.004, step=0.35)
        pipe_seam(f'window_seat_cushion{k}_welt', lp['top'], 0.0055, M['cushion'], push=0.002)
    for s, x in ((-1, WS0 + 0.14), (1, WS1 - 0.14)):
        pts = [(x, back - 0.06 - (dep - 0.12) * t, cz1 + 0.085) for t in (0, 0.02, 0.06, 0.5, 0.94, 0.98, 1)]
        soft.sweep(f'window_seat_bolster{s}', pts, lambda t: 0.085 * (0.55 if t in (0, 1) else 0.92 if t < 0.2 or t > 0.8 else 1.0), M['cushion_rust' if s < 0 else 'cushion_teal'], n=12)
    for k, (x, m, yaw) in enumerate(((4.0, 'cushion_teal', 8), (4.5, 'cushion_rust', -6), (5.95, 'cushion_teal', -4))):
        pr = math.radians(16)
        Rz = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        u_, up_, n_ = Rz @ Vector((1, 0, 0)), Rz @ Vector((0, math.sin(pr), math.cos(pr))), Rz @ Vector((0, -math.cos(pr), math.sin(pr)))
        s, t = 0.42, 0.13
        e = Vector((x, back - 0.01 - t * math.cos(pr) - s * math.sin(pr), cz1 + 0.005))
        cushion(f'seat_pillow{k}', (s, s, t), e + up_ * s / 2 - n_ * t / 2, M[m], basis(u_, up_, n_), rc=0.03, re=0.06, crown=0.03, belly=0, pinch=0.55, step=0.16, seams=(), dome=1.0)
    collider('window_seat', (WS0, D - 0.55, -1), (WS1, D - 0.05, 0.53))


# ---------------------------------------------------------------- the egg chair
def egg_chair(M, EG):
    """The hanging egg on its C stand round the low seat (cushion top 0.60 m, the legs over the front lip): the woven
    shell (0.96 x 0.84 x 1.24 m, centred at EG) cut clean toward the bay, a rolled rim along the cut, ribs down its back,
    a round piped cushion fitted to the bowl, a padded back, a piped pillow low behind the hips, a crown cap, chain links
    on a hook, a weighted base. The inside of the top stays more than 0.95 m over the seat; the stand and chain are behind
    and above the head."""
    ex, ey, cz = EG
    rx, ry, rz, seat_top = 0.48, 0.42, 0.62, 0.60
    nrm, off = Vector((0.1, 0.9, 0.12)).normalized(), 0.18

    def shell_pt(th, s, inset=0.0):
        # An egg, fuller below its middle: th round the vertical axis, s from 0 at the bottom to 1 at the top.
        ph = -math.pi / 2 + math.pi * s
        k = 1.0 + 0.07 * math.cos(ph) * (1 if ph < 0 else 0.4)
        r = math.cos(ph) * k
        return Vector((ex + (rx - inset) * r * math.cos(th), ey + (ry - inset) * r * math.sin(th), cz + (rz - inset) * math.sin(ph)))

    def keep(p):
        return (p - Vector(EG)).dot(nrm) < off

    nu, nv = 64, 32
    bm = bmesh.new()
    bot = bm.verts.new(P(shell_pt(0, 0)))
    top = bm.verts.new(P(shell_pt(0, 1)))
    rings = [[bm.verts.new(P(shell_pt(2 * math.pi * i / nu, j / nv))) for i in range(nu)] for j in range(1, nv)]
    for i in range(nu):
        i2 = (i + 1) % nu
        bm.faces.new((bot, rings[0][i2], rings[0][i]))
        bm.faces.new((top, rings[-1][i], rings[-1][i2]))
        for j in range(nv - 2):
            bm.faces.new((rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=P(Vector(EG) + nrm * off), plane_no=nrm, clear_outer=True)
    # The cut's edge, in order, for the rolled rim.
    nxt = {}
    for e in (e for e in bm.edges if e.is_boundary):
        a, b = e.verts
        nxt.setdefault(a, []).append(b)
        nxt.setdefault(b, []).append(a)
    start = next(iter(nxt))
    loop, prev, cur = [start], None, start
    while True:
        cand = [v for v in nxt[cur] if v is not prev]
        if not cand or cand[0] is start:
            break
        prev, cur = cur, cand[0]
        loop.append(cur)
    rim = [Vector(v.co) for v in loop]
    rim = [p for p, q in zip(rim, rim[-1:] + rim[:-1]) if (p - q).length > 0.004]
    o = soft.smooth(link('egg_chair', bm, M['egg_shell']))
    mod = o.modifiers.new('sol', 'SOLIDIFY')
    mod.thickness, mod.offset = 0.025, -1
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='sol')
    # The ribs are half sunk in the shell: hung clear of it, the dark between showed as slits.
    cord('egg_rim', rim, 0.02, M['egg_cane'], seg=8)
    for k in range(7):
        th = 1.5 * math.pi + (k - 3) * 0.36
        pts = [p for p in (shell_pt(th, 0.06 + 0.9 * t / 32, -0.003) for t in range(33)) if keep(p)]
        if len(pts) > 3:
            cord(f'egg_rib{k}', pts, 0.008, M['egg_cane'], seg=8, closed=False)

    def inner_r(z):
        ph = math.asin(max(-1.0, min(1.0, (z - cz) / rz)))
        return ry * math.cos(ph) * (1.0 + 0.07 * math.cos(ph)) - 0.035
    ct = 0.12
    rb, rt = inner_r(seat_top - ct) - 0.01, inner_r(seat_top - 0.02) - 0.01
    turned('egg_cushion', [(0, seat_top - ct), (rb - 0.01, seat_top - ct), (rb, seat_top - ct + 0.01), ((rb + rt) / 2, seat_top - ct / 2), (rt, seat_top - 0.025),
                           (rt - 0.012, seat_top - 0.006), (rt * 0.6, seat_top + 0.002), (0, seat_top + 0.006)], (ex, ey, 0), M['cushion'], seg=48)
    cord('egg_cushion_welt', ring_pts((ex, ey), rt - 0.006, seat_top - 0.016, n=48), 0.006, M['cushion'], seg=8)
    # The back pad: following the shell's back inside, from the cushion up.
    s_seat = (math.asin((seat_top - cz) / rz) + math.pi / 2) / math.pi
    rows = [[tuple(shell_pt(math.pi * 1.5 + (i - 4) * 0.22, s_seat + 0.03 + (0.86 - s_seat - 0.03) * j / 6, 0.078)) for i in range(9)] for j in range(7)]
    cen = Vector(EG)
    soft.slab('egg_back_cushion', rows, M['cushion'], 0.05, lambda p: (cen - Vector(p)).normalized())
    tilt = 0.3
    _, lp = cushion('egg_pillow', (0.34, 0.3, 0.12), Vector((ex, ey - 0.2, cz - 0.26)), M['cushion_teal'],
                    basis((1, 0, 0), (0, math.sin(tilt), math.cos(tilt)), (0, -math.cos(tilt), math.sin(tilt))), rc=0.045, re=0.04, crown=0.02, belly=0, pinch=0.25, step=0.16, dome=1.0)
    pipe_seam('egg_pillow_welt', lp['top'], 0.005, M['piping'])
    # The C stand: a weighted base, a column rising behind the seat and curving over to a hook above the egg's crown.
    bx, by = ex, ey - 0.75
    turned('egg_stand_base', [(0, 0), (0.4, 0), (0.405, 0.01), (0.395, 0.03), (0.34, 0.045), (0.08, 0.05), (0.06, 0.07), (0, 0.07)], (bx, by, 0), M['black'], seg=32)
    rod('egg_stand_foot', (bx, by, 0.05), (bx, by, 0.12), 0.045, 0.034, M['black'], seg=16)
    arc = bezier((bx, by, 0.1), (bx, by, 1.45), (bx, by + 0.06, 2.1), (bx, ey + 0.03, 2.06), n=28)
    cord('egg_stand', [Vector(p) for p in arc], 0.032, M['black'], seg=10, closed=False, side=(1, 0, 0))
    cord('egg_stand_hook', [Vector((bx, ey + 0.03, 2.06)), Vector((bx, ey + 0.03, 2.0)), Vector((bx, ey, 1.97)), Vector((bx, ey - 0.03, 1.985))], 0.008, M['steel'], seg=6, closed=False, side=(1, 0, 0))
    top_z = cz + rz
    turned('egg_crown', [(0, 0), (0.05, 0), (0.04, 0.03), (0.015, 0.045), (0, 0.045)], (ex, ey, top_z - 0.02), M['black'], seg=20)
    zt, hook_z = top_z + 0.03, 1.97
    n = max(3, int((hook_z - zt) / 0.07))
    for k in range(n):
        z = zt + (hook_z - zt) * (k + 0.5) / n
        L, W, rot = (hook_z - zt) / n * 0.62, 0.016, (k % 2) * math.pi / 2
        cord(f'egg_chain{k}', [Vector((ex + W * math.cos(2 * math.pi * m / 10) * math.cos(rot), ey + W * math.cos(2 * math.pi * m / 10) * math.sin(rot), z + L * math.sin(2 * math.pi * m / 10)))
                               for m in range(10)], 0.0045, M['steel'], seg=3)
    # The egg, the column, and the base low enough to step on: one box round all three shut the way in to the cat tree.
    collider('egg_chair', (ex - 0.48, ey - 0.46, -1), (ex + 0.48, ey + 0.42, 2.1))
    collider('egg_chair', (ex - 0.12, ey - 1.0, -1), (ex + 0.12, ey - 0.46, 2.1))
    for x, y in disc_rects(0.36, 0.05):
        collider('egg_chair', (bx - x, by - y, -1), (bx + x, by + y, 0.045))


# ---------------------------------------------------------------- the plant by the sliding door
def plant(M, x, y):
    # A snake plant in a woven basket with a lip round its liner: sixteen tall sword leaves, each with a slight twist.
    rnd = random.Random(11)
    turned('door_plant_pot', [(0, 0), (0.2, 0), (0.24, 0.42), (0.25, 0.43), (0.245, 0.45), (0.225, 0.45), (0.2, 0.06), (0, 0.06)], (x, y, 0), M['rattan'], seg=28)
    turned('door_plant_soil', [(0, 0.38), (0.225, 0.38), (0.225, 0.4), (0, 0.4)], (x, y, 0), M['soil'], seg=28, flat=True)
    for j in range(16):
        a = j * 2.39996
        r = 0.04 + 0.12 * math.sqrt(j / 16)
        bx, by = x + r * math.cos(a), y + r * math.sin(a)
        hgt, lean, wdt, tw = 0.55 + 0.45 * rnd.random(), 0.08 + 0.12 * (r / 0.16), 0.03 + 0.015 * rnd.random(), rnd.uniform(-0.6, 0.6)

        def f(u, v, bx=bx, by=by, a=a, hgt=hgt, lean=lean, wdt=wdt, tw=tw):
            w = wdt * math.sin(math.pi * min(1.0, 0.15 + v)) * (1 - v) ** 0.35
            ang = a + math.pi / 2 + tw * v
            xx = (u - 0.5) * 2 * w
            return Vector((bx + lean * v * v * math.cos(a) + xx * math.cos(ang), by + lean * v * v * math.sin(a) + xx * math.sin(ang), 0.39 + hgt * v))
        grid_surface(f'door_plant_leaf{j}', f, 1, 6, M['leaf2'] if j % 2 else M['leaf'], thick=0.002)
    collider('door_plant', (x - 0.264, y - 0.264, -1), (x + 0.264, y + 0.264, 1.45))


# ---------------------------------------------------------------- the cats' corner
def cat_tree(M):
    """Walnut boards and a round walnut post with a sisal-wrapped foot, felt pads on the decks, a walnut box den with a
    round door toward the room, and a rattan basket bed on top. Returns the cat's spot in the bed."""
    cx, cy = 0.62, D - 0.75
    cushion('cat_tree_base', (0.64, 0.64, 0.035), (cx, cy, 0.0175), M['walnut'], rc=0.05, re=0.008, crown=0, belly=0, step=0.3, seams=())
    rod('cat_tree_post', (cx - 0.12, cy + 0.12, 0.035), (cx - 0.12, cy + 0.12, 0.7), 0.06, 0.06, M['sisal'], seg=16)
    rod('cat_tree_post_wood', (cx - 0.12, cy + 0.12, 0.7), (cx - 0.12, cy + 0.12, 1.76), 0.05, 0.05, M['walnut'], seg=16)
    rod('cat_tree_post2', (cx + 0.16, cy - 0.14, 0.4), (cx + 0.16, cy - 0.14, 1.18), 0.04, 0.04, M['walnut'], seg=14)
    dz0, dz1 = 0.035, 0.4
    dx0, dx1, dy0, dy1 = cx - 0.3, cx + 0.3, cy - 0.3, cy + 0.02
    # The boards butt, the top over the rest: overlapping, their outer faces shared planes, baked black and flickered. The
    # edges along each joint's inside corner stay square: bevelled, they leave a pinhole through the joint.
    t, dzt = 0.018, dz1 - 0.018
    ends, inner = ((-1, 0, 1), (-1, 0, -1), (1, 0, 1), (1, 0, -1)), ((1, 0, 1), (1, 0, -1))
    for nm, lo, hi, sq in (('cat_tree_den_l', (dx0 + t, dy0, dz0), (dx1 - t, dy0 + t, dzt), ends), ('cat_tree_den_r', (dx0 + t, dy1 - t, dz0), (dx1 - t, dy1, dzt), ends),
                           ('cat_tree_den_back', (dx0, dy0, dz0), (dx0 + t, dy1, dzt), inner), ('cat_tree_den_top', (dx0, dy0, dzt), (dx1, dy1, dz1), ())):
        lo, hi = Vector(lo), Vector(hi)
        rbox(nm, hi - lo, (lo + hi) / 2, M['walnut'], bevel=0.003, sharp=sq)
    holed_panel('cat_tree_den', 0.32, dzt - dz0, 0.1, t, (dx1 - t / 2, (dy0 + dy1) / 2, (dz0 + dzt) / 2), FACE_X, M['walnut'], hole=(0.0, -0.001))
    cushion('cat_tree_den_pad', (0.5, 0.26, 0.02), (cx, (dy0 + dy1) / 2, dz0 + 0.01), M['felt'], rc=0.03, re=0.008, crown=0.002, step=0.2, seams=())
    for nm, size, c in (('cat_tree_deck0', (0.6, 0.4, 0.025), (cx, cy - 0.02, 0.62)), ('cat_tree_deck1', (0.42, 0.36, 0.025), (cx + 0.06, cy - 0.12, 1.2))):
        cushion(nm, size, c, M['walnut'], rc=0.05, re=0.008, crown=0, belly=0, step=0.2, seams=())
        cushion(nm + '_pad', (size[0] - 0.06, size[1] - 0.06, 0.012), (c[0], c[1], c[2] + 0.0185), M['felt'], rc=0.04, re=0.005, crown=0.002, step=0.2, seams=())
    bc = (cx, cy, 1.76)
    turned('cat_tree_deck2', [(0, 0), (0.27, 0), (0.275, 0.012), (0.27, 0.025), (0, 0.025)], bc, M['walnut'], seg=28)
    turned('cat_tree_bed', [(0.0, 0.025), (0.24, 0.025), (0.27, 0.06), (0.27, 0.11), (0.255, 0.11), (0.235, 0.06), (0.21, 0.045), (0.0, 0.045)], bc, M['rattan'], seg=28)
    turned('cat_tree_bed_pad', [(0, 0.045), (0.2, 0.045), (0.205, 0.055), (0.19, 0.062), (0, 0.066)], bc, M['felt'], seg=28)
    collider('cat_tree', (cx - 0.34, cy - 0.34, -1), (cx + 0.34, cy + 0.34, 1.9))
    return [cx, cy, round(1.76 + 0.066, 3)]


# The last step stops short of the perch: one at 10.75 sat right under it, two steps stacked.
STEPS = [(13.5, 2.1), (12.85, 2.3), (12.15, 2.5), (11.45, 2.7)]


def _bracket(name, x_wall, y, z_top, depth, M):
    # A steel L bracket under a board: a plate on the wall, an arm under the board, a brace between.
    rbox(f'{name}_wall', (0.006, 0.03, 0.16), (x_wall + 0.003, y, z_top - 0.08), M['black'])
    rbox(f'{name}_arm', (depth - 0.006, 0.03, 0.006), (x_wall + 0.003 + depth / 2, y, z_top - 0.003), M['black'])
    rod(f'{name}_brace', (x_wall + 0.006, y, z_top - 0.15), (x_wall + depth * 0.75, y, z_top - 0.006), 0.005, 0.005, M['black'], square=True, smooth=False)


def catwalk(M):
    """Pishi's cat walk up the west wall to the perch over the fire: rounded walnut steps with carpet pads on steel L
    brackets (in front of the chimney breast where it stands out), the perch with brackets and an oval bolster bed.
    The third step ran 0.1 m into the chimney's side; it stops at the chimney now. Returns the cat's points."""
    pts = []
    for i, (sy, sz) in enumerate(STEPS):
        x0 = 0.45 if TVY - 1.4 <= sy <= TVY + 1.4 else 0.0
        ln = 0.5
        if not x0 and sy - 0.25 < TVY + 1.4:
            ln = sy + 0.25 - (TVY + 1.4) - 0.002
            sy = sy + 0.25 - ln / 2
        rbox(f'catwalk{i}', (0.32, ln, 0.035), (x0 + 0.16, sy, sz + 0.0025), M['walnut'], bevel=0.008)
        rbox(f'catwalk{i}_pad', (0.27, ln - 0.06, 0.01), (x0 + 0.17, sy, sz + 0.025), M['carpet'], bevel=0.004)
        for s in (-1, 1):
            _bracket(f'catwalk{i}_bracket{s}', x0, sy + s * (ln / 2 - 0.08), sz - 0.015, 0.24, M)
        pts.append([round(x0 + 0.16, 3), round(sy, 3), round(sz + 0.03, 3)])
    px, py, pz = 0.7, TVY, 3.0
    cushion('cat_perch', (0.5, 0.9, 0.04), (px, py, pz), M['walnut'], rc=0.06, re=0.01, crown=0, belly=0, step=0.25, seams=())
    for s in (-1, 1):
        _bracket(f'cat_perch_bracket{s}', 0.45, py + s * 0.35, pz - 0.02, 0.36, M)
    for nm, prof, mat in (('cat_perch_cushion', [(0.0, 0.0), (0.24, 0.0), (0.26, 0.02), (0.27, 0.055), (0.3, 0.075), (0.33, 0.06), (0.335, 0.03), (0.325, 0.006), (0.3, 0.0)], M['felt']),
                          ('cat_perch_pad', [(0, 0), (0.24, 0), (0.245, 0.012), (0.23, 0.02), (0, 0.024)], M['carpet'])):
        o = turned(nm, prof, (0, 0, 0), mat, seg=32)
        o.data.transform(Matrix.Translation((px + 0.005, py, pz + 0.02)) @ Matrix.Diagonal((0.68, 1.25, 1.0, 1.0)))
    pts.append([px, py, round(pz + 0.044, 3)])
    return pts
