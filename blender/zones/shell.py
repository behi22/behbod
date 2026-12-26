"""The loft's structure: every floor level, the walls and partitions, the glass wall with its sliding door, the
ceiling, beams and skylight, the mezzanine slab and rail, the stairs along the west wall, the sunken lounge, the
piano dais and the raised studio."""
import math
import bmesh
from lib.core import zone, box, cyl, plane, ring, tube, collider, floor, disc_rects, area, link, principled, node_mat, noisy, wood_floor, P, META
from zones.layout import *
from zones import ceiling


def disc_floors(cx, cy, r, z, gap=0.028):
    # A round platform as walkable rectangles.
    for x, y in disc_rects(r, gap):
        floor(cx - x, cy - y, cx + x, cy + y, z)


# Each floor level is a plate this thick laid over the slabs below it.
PLATE = 0.03


def plate(name, xs, ys, holes, z, t, mat, wall=False):
    # A floor as one piece over a grid of cells (the cells in `holes` left open), its top welded so the bake lays it
    # out as one patch with no join to show, and its open edges turned down `t` to cover the slabs it sits on.
    # With wall=True it stands on the plane north = z instead (xs east, ys up), its edges turned back south.
    bm = bmesh.new()
    vs = {}

    def v(i, j):
        if (i, j) not in vs:
            vs[(i, j)] = bm.verts.new(P((xs[i], z, ys[j]) if wall else (xs[i], ys[j], z)))
        return vs[(i, j)]
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            if (i, j) not in holes:
                quad = (v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1))
                bm.faces.new(quad[::-1] if wall else quad)
    rim = [e for e in bm.edges if len(e.link_faces) == 1]
    down = [g for g in bmesh.ops.extrude_edge_only(bm, edges=rim)['geom'] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, -t, 0) if wall else (0, 0, -t), verts=down)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return link(name, bm, mat)


def _run(name, poly, y0, y1, mat, kind='baked', hidden=(), ends=(True, True), hollow=False):
    # A closed (x, z) outline run north from y0 to y1, its ends capped. Its `hidden` sides (against the pit's wall and
    # floor, or another piece) are left out of the light map, and so is the south or north end that `ends` turns off. A
    # `hollow` one is seen from inside.
    bm = bmesh.new()
    a = [bm.verts.new(P((x, y0, z))) for x, z in poly]
    b = [bm.verts.new(P((x, y1, z))) for x, z in poly]
    n = len(poly)
    sides = [bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])) for i in range(n)]
    caps = [bm.faces.new(a[::-1]), bm.faces.new(b)]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if hollow:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bmesh.ops.delete(bm, geom=[sides[i] for i in hidden] + [c for c, on in zip(caps, ends) if not on], context='FACES')
    return link(name, bm, mat, kind)


def pit_steps(M, E):
    """The two steps down into the lounge on its east side, and the hall floor's edge over them: smoked oak blocks, an
    oak cap on each tread, and a solid brass nosing bar on each nose with a warm light line set into a groove in its
    face, the same bar on the hall floor's edge. Their own light map: the shell's is too coarse for a 7 mm groove."""
    _, sy0, sx1, sy1 = PIT_STEPS
    M['step_oak'] = node_mat('step_oak', noisy((0.29, 0.18, 0.095), 60, 0.22, 0.5))
    # The pit's own smoked oak with wider joints between its boards: the floor's are finer than this light map can show.
    M['step_smoked'] = node_mat('step_smoked', lambda nt, b: wood_floor(nt, b, (0.11, 0.06, 0.035), (0.085, 0.045, 0.03), joint=0.01))
    # Brass as a paint, not a metal, so the bake shows it warm rather than near black.
    M['step_brass'] = principled('step_brass', (0.62, 0.45, 0.2), 0.35)
    with zone('steps', px=2048, samples=2, gap=8):

        def nosing(name, xa, zt, xback):
            # 4 cm tall, 3 mm proud of the riser under it. The light line, 7 mm tall, fills a groove in its face flush, and
            # the groove runs on empty, 3 mm deep, for the last 5 cm at each end. Set back, the line lit the groove's lips
            # glaring yellow.
            xf, top, low, ya, yb = xa - 0.003, zt - 0.016, zt - 0.023, sy0 + 0.05, sy1 - 0.05
            _run(f'{name}_nosing', [(xback, zt), (xf + 0.002, zt), (xf, zt - 0.002), (xf, top), (xf + 0.003, top), (xf + 0.003, low), (xf, low), (xf, zt - 0.038), (xf + 0.002, zt - 0.04),
                                    (xback, zt - 0.04)], sy0, sy1, M['step_brass'], hidden=(3, 4, 5, 9))
            groove = [(xf, top), (xf + 0.003, top), (xf + 0.003, low), (xf, low)]
            for end, u, v in (('s', sy0, ya), ('n', yb, sy1)):
                _run(f'{name}_groove_{end}', groove, u, v, M['step_brass'], hidden=(3,), ends=(end == 'n', end == 's'), hollow=True)
            _run(f'{name}_led', groove, ya, yb, E['warm_soft'], 'emit', hidden=(0, 1, 2), ends=(False, False))
        _run('pit_edge_face', [(9.782, -0.15), (sx1, -0.15), (sx1, -0.04), (9.782, -0.04)], sy0, sy1, M['step_smoked'], hidden=(0, 1, 2))
        nosing('pit_edge', 9.782, 0.0, sx1)
        for i, (zt, xa) in enumerate(((-0.15, sx1 - 0.3), (-0.30, sx1 - 0.6))):
            xb = xa + 0.3
            _run(f'pit_step{i}', [(xa, PIT_Z), (xb, PIT_Z), (xb, zt - 0.03), (xa + 0.018, zt - 0.03), (xa + 0.018, zt - 0.04), (xa, zt - 0.04)], sy0, sy1, M['step_smoked'], hidden=(0, 1, 2, 3, 4))
            nosing(f'pit_step{i}', xa, zt, xa + 0.018)
            _run(f'pit_step{i}_cap', [(xa + 0.018, zt - 0.03), (xb, zt - 0.03), (xb, zt), (xa + 0.018, zt)], sy0, sy1, M['step_oak'], hidden=(0, 1, 3))


def pit_edging(M):
    """Round the lounge's other edges: the steps' brass bar on the hall floor's edge, without its light, and an oak
    skirting where the boards of the walls meet the floor. Mitred in the corners, both end against the steps."""
    x0, y0, x1, y1 = PIT
    _, sy0, _, sy1 = PIT_STEPS

    def along(name, poly, mat, hidden):
        # A (how far into the lounge, z) outline run round the walls from one side of the steps to the other.
        bm = bmesh.new()
        rows = [[bm.verts.new(P(at)) for at in ((x1 - d, sy0, z), (x1 - d, y0 + d, z), (x0 + d, y0 + d, z), (x0 + d, y1 - d, z), (x1 - d, y1 - d, z), (x1 - d, sy1, z))] for d, z in poly]
        n = len(poly)
        for i in (i for i in range(n) if i not in hidden):
            for a in range(5):
                # Wound to look into the lounge; an open run gives Blender nothing to tell its outside by.
                bm.faces.new((rows[i][a], rows[(i + 1) % n][a], rows[(i + 1) % n][a + 1], rows[i][a + 1]))
        return link(name, bm, mat)
    with zone('edging', px=2048, samples=2, gap=8):
        along('pit_bar', [(0, 0), (0.019, 0), (0.021, -0.002), (0.021, -0.038), (0.019, -0.04), (0, -0.04)], M['step_brass'], (5,))
        along('pit_skirt', [(0, PIT_Z + 0.07), (0.009, PIT_Z + 0.07), (0.014, PIT_Z + 0.064), (0.014, PIT_Z), (0, PIT_Z)], M['step_oak'], (3, 4))


def build(M, E, G):
    # Its walls are wide and plain, where bake grain shows most: four times the samples.
    with zone('shell', px=4096, samples=4):
        x0, y0, x1, y1 = PIT
        # Ground floor around the sunken lounge: thick slabs whose sides are the lounge's walls, under one plate.
        for name, (a, b, c, d) in {'n': (0, y1, W, D), 's': (0, 0, W, y0), 'w': (0, y0, x0, y1), 'e': (x1, y0, W, y1)}.items():
            box(f'floor_{name}', (c - a, d - b, 0.6 - PLATE), ((a + c) / 2, (b + d) / 2, -0.3 - PLATE / 2), M['floor'])
            floor(a, b, c, d, 0.0)
        plate('floor_top', (0, x0, x1, W), (0, y0, y1, D), {(1, 1)}, 0.0, PLATE, M['floor'])
        sx0, sy0, sx1, sy1 = PIT_STEPS
        box('floor_pit', (x1 - x0, y1 - y0, 0.2), ((x0 + x1) / 2, (y0 + y1) / 2, PIT_Z - 0.1), M['floor_dark'])
        floor(x0, y0, x1, y1, PIT_Z)
        pit_steps(M, E)
        pit_edging(M)
        for i, z in enumerate((-0.15, -0.30)):
            floor(sx1 - 0.3 * (i + 1), sy0, sx1 - 0.3 * i, sy1, z)
        collider('pit_edge_n', (x0, y1, -1), (x1, y1 + 0.05, 0.0), structure=True)
        collider('pit_edge_s', (x0, y0 - 0.05, -1), (x1, y0, 0.0), structure=True)
        collider('pit_edge_w', (x0 - 0.05, y0, -1), (x0, y1, 0.0), structure=True)
        collider('pit_edge_e1', (x1, y0, -1), (x1 + 0.05, sy0, 0.0), structure=True)
        collider('pit_edge_e2', (x1, sy1, -1), (x1 + 0.05, y1, 0.0), structure=True)

        # The piano dais: a round step and a round top under the skylight.
        cx, cy, r1, r0 = DAIS
        cyl('dais_step', r1, 0.15, (cx, cy, 0.075), M['walnut'], seg=72)
        cyl('dais_top', r0, 0.15, (cx, cy, 0.225), M['walnut'], seg=72)
        ring('dais_led', r1 - 0.005, r1 + 0.006, 0.13, 0.14, (cx, cy, 0), E['warm_soft'], seg=72, kind='emit')
        ring('dais_led2', r0 - 0.005, r0 + 0.006, 0.28, 0.29, (cx, cy, 0), E['warm_soft'], seg=72, kind='emit')
        disc_floors(cx, cy, r1, 0.15)
        disc_floors(cx, cy, r0, DAIS_Z)

        # The raised studio, with steps cut into its north edge.
        a, b, c, d = STUDIO
        qa, qb, qc, qd = STUDIO_STEPS
        hz = STUDIO_Z - PLATE
        box('studio_w', (qa - a, d - b, hz), ((a + qa) / 2, (b + d) / 2, hz / 2), M['floor'])
        box('studio_e', (c - qc, d - b, hz), ((qc + c) / 2, (b + d) / 2, hz / 2), M['floor'])
        box('studio_mid', (qc - qa, qb - b, hz), ((qa + qc) / 2, (b + qb) / 2, hz / 2), M['floor'])
        plate('studio_top', (a, qa, qc, c), (b, qb, d), {(1, 1)}, STUDIO_Z, PLATE, M['floor'])
        floor(a, b, qa, d, STUDIO_Z)
        floor(qc, b, c, d, STUDIO_Z)
        floor(qa, b, qc, qb, STUDIO_Z)
        for i, z in enumerate((0.15, 0.30)):
            ya, yb = qd - 0.25 * (i + 1), qd - 0.25 * i
            box(f'studio_step{i}', (qc - qa, 0.25, z), ((qa + qc) / 2, (ya + yb) / 2, z / 2), M['floor'], bevel=0.006)
            floor(qa, ya, qc, yb, z)
            box(f'studio_step{i}_led', (qc - qa - 0.1, 0.012, 0.01), ((qa + qc) / 2, yb + 0.006, z - 0.02), E['warm_soft'], kind='emit')
        for name, (u0, u1) in {'w': (a, qa), 'e': (qc, c)}.items():
            box(f'studio_edge_led_{name}', (u1 - u0 - 0.1, 0.012, 0.01), ((u0 + u1) / 2, d + 0.006, STUDIO_Z - 0.02), E['rgb_purple'], kind='emit')
        collider('studio_riser_w', (a, d, -1), (qa, d + 0.05, STUDIO_Z), structure=True)
        collider('studio_riser_e', (qc, d, -1), (c, d + 0.05, STUDIO_Z), structure=True)
        collider('studio_riser_west', (a - 0.05, MEZZ[3], -1), (a, d, STUDIO_Z), structure=True)

        # Outer walls: south (front door and the secret door in the bookshelf), west, east (brick). The south wall's
        # blocks stop short of the room, under one welded face with the two doorways cut, so it bakes with no joins;
        # the strip behind the mezzanine's edge is left open.
        fa, fb = FRONT_DOOR
        sa, sb = SECRET_DOOR
        for name, (u0, u1) in {'s1': (-WALL, fa), 's2': (fb, sa), 's3': (sb, W + WALL)}.items():
            box(f'wall_{name}', (u1 - u0, WALL - PLATE, H), ((u0 + u1) / 2, -(WALL + PLATE) / 2, H / 2), M['wall'])
        box('wall_s_door_head', (fb - fa, WALL - PLATE, H - 2.2), ((fa + fb) / 2, -(WALL + PLATE) / 2, 2.2 + (H - 2.2) / 2), M['wall'])
        box('wall_s_secret_head', (sb - sa, WALL - PLATE, H - 2.1), ((sa + sb) / 2, -(WALL + PLATE) / 2, 2.1 + (H - 2.1) / 2), M['wall'])
        plate('wall_s_face', (0, fa, fb, sa, sb, MEZZ[2], W), (0, 2.1, 2.2, MEZZ_UNDER, MEZZ_Z, H),
              {(1, 0), (1, 1), (3, 0)} | {(i, 3) for i in range(5)}, 0.0, PLATE, M['wall'], wall=True)
        box('wall_w', (WALL, D, H), (-WALL / 2, D / 2, H / 2), M['wall'])
        box('wall_e', (WALL, D, H), (W + WALL / 2, D / 2, H / 2), M['brick'])
        # The front door's opening is solid behind the door (the frame and the leaf are in the entry zone), so no
        # view through the wall can ever reach the outside.
        box('wall_s_door_back', (fb - fa, WALL - DOOR_RECESS, 2.2), ((fa + fb) / 2, -(WALL + DOOR_RECESS) / 2, 1.1), M['black'])
        # The door's own collider stands a little into the room, clear of its handle. It is also what stops the camera's
        # arm when you stand with your back to the door: the camera ignores the tall walls' colliders, so without
        # this one the first view on arriving swings up over your head.
        collider('front_door', (fa, -0.3, -1), (fb, 0.06, 2.3), structure=True)
        # The south wall is only as thick as it is: the holo range is right behind it.
        collider('wall_s', (-1, -WALL, -1), (sa, 0.0, H), structure=True)
        collider('wall_s_b', (sb, -WALL, -1), (W + 1, 0.0, H), structure=True)
        collider('wall_s_secret_head', (sa, -WALL, 2.1), (sb, 0.0, H), structure=True)
        collider('wall_w', (-1, -1, -1), (0.0, D + 1, H), structure=True)
        collider('wall_e', (W, -1, -1), (W + 1, D + 1, H), structure=True)
        # The skirting stops at the front door's frame, and butts in the corner.
        for name, (u0, u1) in {'s_w': (0.02, fa - DOOR_CASING), 's_e': (fb + DOOR_CASING, W)}.items():
            box(f'plinth_{name}', (u1 - u0, 0.02, 0.08), ((u0 + u1) / 2, 0.01, 0.04), M['plinth'])
        box('plinth_w', (0.02, D, 0.08), (0.01, D / 2, 0.04), M['plinth'])
        # Partitions under the mezzanine: between the entry and the library (open at its north end), and between the
        # library and the studio.
        box('wall_entry', (0.15, ENTRY_WALL_Y1, MEZZ_UNDER), (ENTRY_WALL_X, ENTRY_WALL_Y1 / 2, MEZZ_UNDER / 2), M['wall'])
        collider('wall_entry', (ENTRY_WALL_X - 0.075, 0.0, -1), (ENTRY_WALL_X + 0.075, ENTRY_WALL_Y1, MEZZ_UNDER), structure=True)
        box('wall_partition', (0.2, MEZZ[3], MEZZ_UNDER), (PARTITION_X, MEZZ[3] / 2, MEZZ_UNDER / 2), M['wall'])
        collider('wall_partition', (PARTITION_X - 0.1, 0.0, -1), (PARTITION_X + 0.1, MEZZ[3], MEZZ_UNDER), structure=True)

        # The glass wall: double-height glass on a black frame, with a sliding door to the balcony.
        da, db = SLIDING_DOOR
        for i in range(12):
            x = i * 2.0
            if da - 0.05 < x < db + 0.05:
                continue
            box(f'mullion{i}', (0.08, 0.14, H), (x, D + 0.05, H / 2), M['black'])
        for x in (da, db):
            box(f'door_jamb{x:.1f}', (0.1, 0.16, H), (x, D + 0.05, H / 2), M['black'])
        # The bars across are 4 mm slimmer than the posts, so no two faces share a plane where they cross.
        box('door_head', (db - da, 0.156, 0.1), ((da + db) / 2, D + 0.05, 2.45), M['black'])
        box('glass_transom', (W, 0.136, 0.08), (W / 2, D + 0.05, 3.2), M['black'])
        box('glass_head', (W, 0.156, 0.1), (W / 2, D + 0.05, H - 0.05), M['black'])
        box('glass_sill', (W, 0.2, 0.04), (W / 2, D + 0.05, 0.02), M['black'])
        for name, (u0, u1) in {'w': (0, da), 'e': (db, W)}.items():
            plane(f'window_glass_{name}', u1 - u0, H, ((u0 + u1) / 2, D + 0.06, H / 2), G['window'], '-Y', kind='glass')
        plane('window_glass_door_top', db - da, H - 2.5, ((da + db) / 2, D + 0.06, 2.5 + (H - 2.5) / 2), G['window'], '-Y', kind='glass')
        # Two glass panels: the west one fixed, the east one slides behind it when you come near (the page moves it).
        for name, x, yy in (('fixed', da + 0.5, D + 0.02), ('slide', db - 0.5, D + 0.1)):
            kind = 'emit' if name == 'slide' else 'baked'
            box(f'slider_{name}_frame', (1.02, 0.05, 2.4), (x, yy, 1.2), M['black'], kind=kind)
            plane(f'slider_{name}_glass', 0.94, 2.32, (x, yy - 0.03, 1.2), G['window'], '-Y', kind='glass')
            box(f'slider_{name}_handle', (0.03, 0.04, 0.3), (x - 0.42 if name == 'slide' else x + 0.42, yy - 0.05, 1.05), M['steel'], kind=kind)
        META.setdefault('doors', []).append({'id': 'balcony', 'collider': 'slider_slide', 'parts': 'slider_slide_', 'slide': [-0.96, 0, 0], 'auto': 1.8, 'at': [db - 0.5, D, 0]})
        collider('glass_w', (-1, D, -1), (da + 1.0, D + 0.3, H), structure=True)
        collider('slider_slide', (da + 1.0, D, -1), (db, D + 0.3, 2.45), structure=True)
        collider('glass_e', (db, D, -1), (W + 1, D + 0.3, H), structure=True)
        collider('glass_above_door', (da, D, 2.45), (db, D + 0.3, H), structure=True)
        floor(da + 1.0, D - 0.1, db, D + 0.3, 0.0)

        # The ceiling at 6.5 m and the mezzanine's underside, with their downlights and the skylight (zones/ceiling.py);
        # three beams flush under it. The skylight's sky glows over the glass for the bake only (it faces up).
        ceiling.build(M, E, G)
        ka, kb, kc, kd = SKYLIGHT
        plane('skylight_sky', kc - ka + 0.4, kd - kb + 0.4, ((ka + kc) / 2, (kb + kd) / 2, H + 1.2), E['sky'], '+Z', kind='emit')
        for i, y in enumerate((6.5, 9.0, 13.0)):
            box(f'beam{i}', (W, 0.2, 0.32), (W / 2, y, H - 0.16), M['walnut'])

        # The mezzanine over the entry and the library, edged in walnut, with a glass rail.
        a, b, c, d = MEZZ
        box('mezz_floor', (c - a, d - b, 0.03), ((a + c) / 2, (b + d) / 2, MEZZ_Z - 0.015), M['oak_mezz'])
        box('mezz_fascia_n', (c - a, 0.03, MEZZ_Z - MEZZ_UNDER + 0.02), ((a + c) / 2, d + 0.015, (MEZZ_Z + MEZZ_UNDER) / 2), M['walnut'])
        box('mezz_fascia_e', (0.03, d - b + 0.03, MEZZ_Z - MEZZ_UNDER + 0.02), (c + 0.015, (b + d + 0.03) / 2, (MEZZ_Z + MEZZ_UNDER) / 2), M['walnut'])
        box('mezz_under_led', (c - a - 0.2, 0.012, 0.012), ((a + c) / 2, d - 0.03, MEZZ_UNDER - 0.006), E['warm_soft'], kind='emit')
        floor(a, b, c, d, MEZZ_Z)
        collider('mezz_slab', (a, b, MEZZ_UNDER), (c, d, MEZZ_Z), structure=True)
        st0, st1 = STAIRS
        for name, (p, q) in {'rail_n': ((st1, d), (c, d)), 'rail_e': ((c, b), (c, d))}.items():
            (px, py), (qx, qy) = p, q
            horiz = abs(qy - py) < 1e-6
            # The east pane stops at the north one, or their tops lie in one plane at the corner.
            size = (abs(qx - px), 0.02, 1.0) if horiz else (0.02, abs(qy - py) - 0.03, 1.0)
            box(f'mezz_{name}', size, ((px + qx) / 2, (py + qy) / 2 - (0.02 if horiz else 0.015), MEZZ_Z + 0.5), G['glass'], kind='glass')
            tube(f'mezz_{name}_cap', [(px, py - (0.02 if horiz else 0), MEZZ_Z + 1.02), (qx, qy - (0.02 if horiz else 0), MEZZ_Z + 1.02)], 0.022, M['steel'])
            collider(f'mezz_{name}', (min(px, qx) - 0.04, min(py, qy) - 0.06, MEZZ_Z), (max(px, qx) + 0.04, max(py, qy) + 0.02, MEZZ_Z + 1.1), structure=True)

        # The stairs along the west wall: walnut treads on a steel stringer, a handrail on the open side, a warm strip
        # under each nose. The wall above them carries the project gallery.
        n = STAIR_N
        rise, run = MEZZ_Z / n, (STAIR_Y0 - STAIR_Y1) / n
        for i in range(n):
            yb, ya = STAIR_Y0 - run * i, STAIR_Y0 - run * (i + 1)
            z = rise * (i + 1)
            # Each runs a centimetre under the next; the top one stops at the mezzanine's floor.
            back = ya - (0.01 if i < n - 1 else 0)
            box(f'tread{i}', (st1 - st0, yb + 0.01 - back, 0.06), ((st0 + st1) / 2, (yb + 0.01 + back) / 2, z - 0.03), M['walnut'], bevel=0.004)
            box(f'tread{i}_led', (st1 - st0 - 0.1, 0.01, 0.01), ((st0 + st1) / 2, yb - 0.004, z - 0.065), E['warm_soft'], kind='emit')
            floor(st0, ya, st1, yb, z)
        tube('stair_stringer', [(st1 - 0.05, STAIR_Y0 + 0.05, 0.0), (st1 - 0.05, STAIR_Y1, MEZZ_Z - 0.12)], 0.06, M['steel'], seg=12)
        tube('stair_rail', [(st1 - 0.02, STAIR_Y0 + 0.1, 0.95), (st1 - 0.02, STAIR_Y1, MEZZ_Z + 0.95)], 0.02, M['steel'])
        for i in range(0, n, 3):
            yb = STAIR_Y0 - run * (i + 0.5)
            z = rise * (i + 1)
            tube(f'stair_post{i}', [(st1 - 0.02, yb, z), (st1 - 0.02, yb, z + 0.95)], 0.012, M['steel'])
        # The rail's collider follows the slope in short runs, so you can still walk under the high end.
        for i in range(0, n, 4):
            yb, ya = STAIR_Y0 - run * i, STAIR_Y0 - run * min(n, i + 4)
            collider(f'stair_rail{i}', (st1 - 0.05, ya, rise * (i + 1)), (st1 + 0.02, yb, rise * min(n, i + 4) + 1.0), structure=True)

        # Bake light: the city and the moon through the glass, the skylight, a soft fill so no corner is black.
        area('L_glass', 1200, (W, H - 0.4), (W / 2, D - 0.1, H / 2), (math.radians(-90), 0, 0), (0.55, 0.66, 1.0))
        area('L_skylight', 260, (kc - ka, kd - kb), ((ka + kc) / 2, (kb + kd) / 2, H - 0.05), (0, 0, 0), (0.7, 0.8, 1.0))
        # The fill is cut back to 60%: the downlights light the floors now.
        area('L_fill', 192, (W - 1, D - 1), (W / 2, D / 2, H - 0.4), (0, 0, 0), (0.72, 0.78, 1.0))
        area('L_under_mezz', 240, (c - 0.6, d - 0.4), (c / 2, d / 2, MEZZ_UNDER - 0.05), (0, 0, 0), (1.0, 0.82, 0.6))
