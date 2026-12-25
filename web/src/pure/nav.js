// A walk grid over every floor (Blender axes: x east, y north, z up) and A* paths across it, for click-to-walk, the
// phone chips, BH-22 and the pets. Cells are free when a floor covers them and nothing solid stands within `radius`
// at body height; neighbours connect when their heights differ by no more than a step.
import { STEP } from './collide.js';
import { brink } from './brink.js';

// How much air my body needs, and how thick a floor is over my head (both as in physics.js).
const TALL = 1.56, SLAB = 0.5;
// The smallest floor, in square metres, that nobody is stuck on when nothing joins it to the others.
const SMALL = 1;

// Cells must be smaller than the shallowest stair tread (0.24 m), or a tread can fall between cell centres.
export function makeNav(meta, { cell = 0.2, radius = 0.3, height = 1.6, off = () => false } = {}) {
  const xs = meta.floors.flatMap(f => [f.min[0], f.max[0]]), ys = meta.floors.flatMap(f => [f.min[1], f.max[1]]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const nx = Math.ceil((Math.max(...xs) - x0) / cell), ny = Math.ceil((Math.max(...ys) - y0) / cell);
  const boxes = meta.colliders.filter(c => !off(c.name));
  // Each cell holds the heights you can stand at there (more than one under the mezzanine).
  const levels = new Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
    const zs = [];
    for (const f of meta.floors) {
      if (x < f.min[0] || x > f.max[0] || y < f.min[1] || y > f.max[1]) continue;
      // A floor counts only where no higher floor sits within a body height above it at this spot.
      if (zs.some(z => Math.abs(z - f.z) < 0.05)) continue;
      const blocked = boxes.some(b => b.min[2] < f.z + height && b.max[2] > f.z + 0.06
        && x > b.min[0] - radius && x < b.max[0] + radius && y > b.min[1] - radius && y < b.max[1] + radius);
      if (!blocked) zs.push(f.z);
    }
    levels[j * nx + i] = zs;
  }
  // Under a raised floor nobody stands at the lower height if the upper one is within head room.
  for (const zs of levels) {
    zs.sort((a, b) => a - b);
    for (let k = zs.length - 2; k >= 0; k--) if (zs[k + 1] - zs[k] < height) zs.splice(k, 1);
  }
  const id = (i, j, k) => ((j * nx + i) << 2) | k;
  const unpack = n => ({ i: (n >> 2) % nx, j: Math.floor((n >> 2) / nx), k: n & 3 });
  const pointOf = n => { const { i, j, k } = unpack(n); return [x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, levels[j * nx + i][k]]; };

  function nodeAt(x, y, z, ok = null) {
    const ci = Math.floor((x - x0) / cell), cj = Math.floor((y - y0) / cell);
    let best = null, bd = Infinity;
    for (let r = 0; r <= 12 && best === null; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
      levels[j * nx + i].forEach((lz, k) => {
        if (Math.abs(lz - z) > 0.6 || (ok && !ok(id(i, j, k)))) return;
        const d = Math.hypot(di, dj) + Math.abs(lz - z);
        if (d < bd) { bd = d; best = id(i, j, k); }
      });
    }
    return best;
  }
  function* neighbours(n) {
    const { i, j, k } = unpack(n), z = levels[j * nx + i][k];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      // Diagonals need both straight neighbours open, so paths never cut a corner.
      if (di && dj && (!levels[j * nx + a].some(lz => Math.abs(lz - z) <= STEP) || !levels[b * nx + i].some(lz => Math.abs(lz - z) <= STEP))) continue;
      const zs = levels[b * nx + a];
      for (let q = 0; q < zs.length; q++) if (Math.abs(zs[q] - z) <= STEP) yield [id(a, b, q), Math.hypot(di, dj) * cell + Math.abs(zs[q] - z)];
    }
  }
  // The places too small to live in with no way out of them (behind a rack, between a chair and a wall): whoever ended up
  // in one steps out onto the nearest floor that leads somewhere.
  const seen = new Set(), shut = new Set();
  levels.forEach((zs, c) => zs.forEach((z, k) => {
    const part = seen.has((c << 2) | k) ? [] : [(c << 2) | k];
    part.forEach(n => seen.add(n));
    for (const n of part) for (const [m] of neighbours(n)) if (!seen.has(m)) { seen.add(m); part.push(m); }
    if (part.length * cell * cell < SMALL) part.forEach(n => shut.add(n));
  }));
  // Straight-line check across the grid, used to pull the path tight.
  function clear(p, q, ok = null) {
    const steps = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (cell * 0.5));
    let z = p[2];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t;
      const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell);
      if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
      const zs = levels[j * nx + i], k = zs.findIndex(lz => Math.abs(lz - z) <= STEP);
      if (k < 0) return false;
      z = zs[k];
      if (ok && !ok(x, y, z)) return false;
    }
    return Math.abs(z - q[2]) <= STEP;
  }
  // Nothing solid taller than a step between two spots on the same floor (what `b` itself stands in does not count).
  function open(a, b) {
    return !boxes.some(({ min, max }) => {
      if (min[2] > b[2] + 1 || max[2] < b[2] + 0.2 || (b[0] >= min[0] && b[0] <= max[0] && b[1] >= min[1] && b[1] <= max[1])) return false;
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 2; i++) {
        const d = b[i] - a[i];
        if (Math.abs(d) < 1e-9) { if (a[i] < min[i] || a[i] > max[i]) return false; continue; }
        const u = (min[i] - a[i]) / d, v = (max[i] - a[i]) / d;
        t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
      }
      return t0 <= t1;
    });
  }
  // The stairs' treads a resident rolls in under and I do not fit beneath.
  const treads = meta.floors.filter(f => meta.floors.some(g => f.z > g.z + 1 && f.z < g.z + TALL + SLAB && f.min[0] < g.max[0] && f.max[0] > g.min[0] && f.min[1] < g.max[1] && f.max[1] > g.min[1]));
  const under = (x, y, z) => treads.some(f => f.z > z + 1 && f.z < z + TALL + SLAB && x > f.min[0] - radius && x < f.max[0] + radius && y > f.min[1] - radius && y < f.max[1] + radius);
  const floorAt = (x, y, z) => { let h = -Infinity; for (const f of meta.floors) if (f.z > h && f.z <= z + STEP && x >= f.min[0] && x <= f.max[0] && y >= f.min[1] && y <= f.max[1]) h = f.z; return h; };
  // How far (x, y) hangs over an edge, worked out only in the cells that have one near.
  const edges = new Map();
  function overEdge(x, y, z, rim) {
    const i = Math.floor((x - x0) / cell), j = Math.floor((y - y0) / cell), key = ((j * nx + i) * 1000 + Math.round(z * 100)) * 100 + Math.round(rim * 100);
    if (!edges.has(key)) edges.set(key, brink(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell, z, floorAt, rim + cell) > 0);
    return edges.get(key) && brink(x, y, z, floorAt, rim) > 0;
  }
  // `avoid`: places to keep out of, each [x, y, z, r]; from inside one, the way only leads out of it (with a fifth number,
  // the way itself may pass that near and only its end keeps r). `reach`: ends at the first cell this near `to` with
  // nothing between, not at `to` itself. No `to`: the nearest cell clear of `avoid`. `tall`: a way I fit through standing.
  // `rim`: stays that far off every edge where the floor falls away (pure/brink.js).
  function path(from, to, { avoid = null, reach = 0, tall = false, rim = 0 } = {}) {
    const keeps = avoid && avoid.map(([x, y, z, r, near = r]) => [x, y, z, r, Math.min(near, Math.hypot(from[0] - x, from[1] - y))]);
    const clearOf = (x, y, z, r) => !(tall && under(x, y, z)) && !(rim && overEdge(x, y, z, rim)) && (!keeps || keeps.every(a => Math.abs(z - a[2]) > 1 || Math.hypot(x - a[0], y - a[1]) >= a[r] - 1e-6));
    const picky = tall || !!keeps || !!rim, free = picky && (n => { const p = pointOf(n); return clearOf(p[0], p[1], p[2], 3); }), pass = picky && ((x, y, z) => clearOf(x, y, z, 4));
    // Close under the pit's wall the nearest cell is on the floor above: whoever stands on a floor sets out on that one.
    const own = Math.abs(floorAt(...from) - from[2]) < 0.06, start = ok => (own ? nodeAt(...from, n => ok(n) && Math.abs(pointOf(n)[2] - from[2]) <= STEP) : null) ?? nodeAt(...from, ok);
    const s0 = start(() => true), g = to && !reach ? nodeAt(...to, free) : null;
    if (s0 === null || (to && !reach && g === null)) return null;
    const s = !shut.has(s0) || shut.has(g) ? s0 : start(n => !shut.has(n));
    if (s === null) return null;
    const goal = g === null ? null : pointOf(g);
    const h = n => {
      const p = pointOf(n);
      if (goal) return Math.hypot(p[0] - goal[0], p[1] - goal[1], p[2] - goal[2]);
      return to ? Math.max(0, Math.hypot(p[0] - to[0], p[1] - to[1]) - reach) : 0;
    };
    const there = n => {
      if (goal) return n === g;
      if (free && !free(n)) return false;
      const p = pointOf(n);
      return !to || (Math.abs(p[2] - to[2]) <= 0.6 && Math.hypot(p[0] - to[0], p[1] - to[1]) <= reach && open(p, to));
    };
    const heap = [], cost = new Map([[s, 0]]), came = new Map(), closed = new Set();
    const push = (f, n) => {
      heap.push([f, n]);
      for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1, r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top[1];
    };
    push(h(s), s);
    let guard = 0;
    while (heap.length && guard++ < 200000) {
      let n = pop();
      if (closed.has(n)) continue;
      if (there(n)) {
        const out = [pointOf(n)];
        while (came.has(n)) { n = came.get(n); out.push(pointOf(n)); }
        out.reverse();
        if (keeps && s === s0) out.splice(0, out.length > 1 ? 1 : 0, [from[0], from[1], out[0][2]]);
        const tight = [out[0]];
        for (let a = 0; a < out.length - 1;) {
          let b = out.length - 1;
          while (b > a + 1 && !clear(out[a], out[b], pass)) b--;
          tight.push(out[b]);
          a = b;
        }
        return s === s0 ? tight : [[from[0], from[1], tight[0][2]], ...tight];
      }
      closed.add(n);
      for (const [m, c] of neighbours(n)) {
        if (closed.has(m) || (pass && !pass(...pointOf(m)))) continue;
        const nc = cost.get(n) + c;
        if (nc < (cost.get(m) ?? Infinity)) { cost.set(m, nc); came.set(m, n); push(nc + h(m), m); }
      }
    }
    return null;
  }
  return { path, nodeAt, clear, cells: nx * ny, free: levels.reduce((a, zs) => a + zs.length, 0), walkable: (x, y, z) => nodeAt(x, y, z) !== null };
}
