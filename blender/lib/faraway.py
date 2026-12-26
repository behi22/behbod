"""What is thinner than a dot of the picture from a few steps off, and so comes and goes as one walks: gilt lines, the edges of labels
and covers, the dark gaps between books. Each of its corners carries the colour it goes over into with distance, that of the
broad face it lies on or borders, in sixteen bits: what it is (THIN, BAND, GAP or FLAT) in the lowest two, then five of red, five of green,
four of blue as shown (web/src/shine.js far); 0 for what stays as it is."""
import bmesh
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

THIN, BAND, GAP, FLAT = 1, 2, 3, 0        # FLAT: lies flat, and so is seen nearly along itself from a few steps off
NARROW = 0.0045                           # how wide a thin line is at most
NEAR = 0.010                              # how far off the face it goes over into may lie
DEEP = 0.0004                             # a thin face this far under the one it borders is a gap too
SHADE = 0.62                              # a gap from afar: this much of the back of the book beside it


def _regions(bm):
    """How wide and how long the smooth stretch of one material is that each face belongs to."""
    up = list(range(len(bm.faces)))

    def root(i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i
    for e in bm.edges:
        if len(e.link_faces) == 2:
            f, g = e.link_faces
            if f.material_index == g.material_index and f.normal.dot(g.normal) > 0.96:
                up[root(f.index)] = root(g.index)
    n = len(up)
    area, low, high = np.zeros(n), np.full((n, 3), 1e9), np.full((n, 3), -1e9)
    for f in bm.faces:
        r, at = root(f.index), np.array([v.co for v in f.verts])
        area[r] += f.calc_area()
        low[r], high[r] = np.minimum(low[r], at.min(0)), np.maximum(high[r], at.max(0))
    long, own = np.linalg.norm(high - low, axis=1), [root(i) for i in range(n)]
    return (area / np.maximum(1e-9, long))[own], long[own]


def tell(o, shown, books=(), pages=(), band=0.013, flat=0):
    """`shown`: the zone's finished map, rows upwards, 0 to 1. `books`, `pages`: the names of the materials books are bound in, and of their
    pages. `band`: how wide a band is at most. `flat`: what is up to this wide and lies flat goes over into what it lies on. Leaves the codes as a map of the mesh, `Far`."""
    me, bm = o.data, bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    h, w = shown.shape[:2]
    lay, names = bm.loops.layers.uv['Lightmap'], [s.material.name for s in o.material_slots]
    wide, long = _regions(bm)
    # The back of a slim book is no band, the label on it is.
    for f in bm.faces:
        if wide[f.index] > NARROW and long[f.index] > 0.07 and names[f.material_index] in books:
            wide[f.index] = 1
    # Nothing goes over into a page: a cover's rim would change places with it.
    broad = [f.index for f in bm.faces if wide[f.index] > (max(flat, band) if f.normal.z > 0.9 else band) and names[f.material_index] not in pages]
    tree = BVHTree.FromPolygons([v.co for v in bm.verts], [[v.index for v in bm.faces[i].verts] for i in broad])

    def colour(i, at):
        f = bm.faces[i]
        k = poly_3d_calc([v.co for v in f.verts], at)
        x, y = (int(sum(a * c[lay].uv[j] for a, c in zip(k, f.loops)) * s) for j, s in ((0, w), (1, h)))
        x, y = min(max(x, 2), w - 3), min(max(y, 2), h - 3)
        return shown[y - 2:y + 3, x - 2:x + 3, :3].mean((0, 1))

    def code(kind, c):
        r, g, b = (int(round(min(max(float(v), 0), 1) * m)) for v, m in zip(c, (31, 31, 15)))
        return kind | r << 2 | g << 7 | b << 12 or 4
    out, known, count = np.zeros(len(me.loops)), {}, {THIN: 0, BAND: 0, GAP: 0, FLAT: 0}
    for f in bm.faces:
        i, n = f.index, f.normal
        kind = FLAT if n.z > 0.9 and wide[i] <= flat else THIN if wide[i] <= NARROW else BAND if wide[i] <= band else None
        if n.z > 0.9 and names[f.material_index] in pages:
            # A slim book's too, before it counts as a band: from the side its pages are a bright line of dots.
            backs = [q for q in tree.find_nearest_range(f.calc_center_median(), 0.16) if names[bm.faces[broad[q[2]]].material_index] in books]
            kind = FLAT if backs else None
            if backs:
                q = min(backs, key=lambda q: q[3] + (0 if bm.faces[broad[q[2]]].normal.y > 0.5 else 1))
                for c in f.loops:
                    out[c.index] = code(FLAT, colour(broad[q[2]], q[0]))
        elif kind is not None:
            deep = 0
            for c in f.loops:
                key = (c.vert.index, kind, *(round(v, 1) for v in n))
                if key not in known:
                    # One that looks its way before one that does not: a seam's far side has only the latter.
                    best = max(tree.find_nearest_range(c.vert.co, NEAR), key=lambda q: bm.faces[broad[q[2]]].normal.dot(n) - 40 * q[3], default=None)
                    known[key] = (code(kind, colour(broad[best[2]], best[0])), (c.vert.co - best[0]).dot(bm.faces[broad[best[2]]].normal)) if best and (bm.faces[broad[best[2]]].normal.dot(n) > 0.2 or kind == THIN) else (0, 0)
                out[c.index], down = known[key]
                deep = min(deep, down)
            if kind == FLAT and any(out[c.index] for c in f.loops):
                # Half under something, it goes over into the lit part.
                best = max((int(out[c.index]) for c in f.loops), key=lambda v: (v >> 2 & 31) + 2 * (v >> 7 & 31))
                for c in f.loops:
                    out[c.index] = best
            if kind and deep < -DEEP:
                kind = GAP
                for c in f.loops:
                    out[c.index] = int(out[c.index]) | GAP if out[c.index] else 0
        elif abs(n.x) > 0.9 and names[f.material_index] in books:
            # A book's side: in the narrow gap to the next book it is dark, and there it goes over into its own back's shade.
            front = sorted(f.verts, key=lambda v: -v.co.y)[:2]
            at = (front[0].co + front[1].co) / 2
            backs = [q for q in tree.find_nearest_range(at, 0.012) if bm.faces[broad[q[2]]].normal.y > 0.5 and bm.faces[broad[q[2]]].material_index == f.material_index]
            if backs:
                q = min(backs, key=lambda q: q[3])
                kind = GAP
                for c in f.loops:
                    out[c.index] = code(GAP, colour(broad[q[2]], q[0]) * SHADE)
        if kind is not None and out[f.loops[0].index]:
            count[kind] += 1
    bm.free()
    me.uv_layers.new(name='Far').data.foreach_set('uv', np.column_stack([out, np.zeros(len(out))]).astype(np.float32).ravel())
    print(f'  {o.name}: from afar {count[THIN]} thin faces, {count[BAND]} bands, {count[GAP]} gaps and {count[FLAT]} that lie flat go over into the face by them', flush=True)
