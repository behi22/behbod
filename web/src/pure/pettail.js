// A pet's tail keeps out of what stands round her: the ledge she jumps down from, a chair's back, a wall. Each bone of it
// that would end in a solid box bends out, over the top or along the side it is on, and the rest keeps its line.
// No three.js in here; y is up. A box: { x0, x1, y0, y1, z0, z1 }.
// Half her tail's thickness; how deep in a wall its root may be and still find the way out; how much a bone would rather
// stay with its side; how fast it turns, radians a second.
const THICK = 0.015, CLOSE = 0.06, STAY = 0.3, QUICK = 20;
const SIDES = [[1, 1, 'y1'], [0, -1, 'x0'], [0, 1, 'x1'], [2, -1, 'z0'], [2, 1, 'z1'], [1, -1, 'y0']];
const within = (b, p, r = THICK, up = r) => p[0] > b.x0 - r && p[0] < b.x1 + r && p[1] > b.y0 - up && p[1] < b.y1 + up && p[2] > b.z0 - r && p[2] < b.z1 + r;
const beside = (b, p) => p[0] <= b.x0 || p[0] >= b.x1 || p[2] <= b.z0 || p[2] >= b.z1;

// A bone from p, `len` long along v, turned as little as it takes to end past one side of box b: its new line in q.
// Returns how far it turned, Infinity for a side it cannot get past (`left`: how much tail there is from p on).
function past(b, [axis, way, face], p, v, len, left, q) {
  const need = (b[face] + way * THICK - p[axis]) * way;
  if (need > (axis === 1 ? THICK : CLOSE + THICK) && !(face === 'y1' && need < left && beside(b, p))) return Infinity;
  const along = Math.min(1, Math.max(v[axis] * way, need / len)), was = Math.sqrt(Math.max(0, 1 - v[axis] ** 2)), rest = Math.sqrt(1 - along * along);
  // Straight at a wall, it goes up along it.
  const o = 2 - axis, up = axis === 1 ? 0 : v[1] + 1 - was;
  const [i, j, x, y] = axis === 1 ? [0, 2, v[0], v[2]] : [1, o, up, v[o]], l = Math.hypot(x, y);
  q[axis] = along * way;
  q[i] = l > 1e-4 ? x / l * rest : rest; q[j] = l > 1e-4 ? y / l * rest : 0;
  return 1 - q[0] * v[0] - q[1] * v[1] - q[2] * v[2];
}

export const makeTail = n => ({ off: Array.from({ length: n }, () => [0, 0, 0]), box: Array(n).fill(null), side: Array(n).fill(null) });

// `root`: where the tail begins; `lines`: each bone's direction, changed in place; `lens`: how long each is; `T`: what
// this tail did last (makeTail). A bone stays with the side it went out by unless another is much nearer, and comes and
// goes over a few frames. Returns whether any bone is turned.
const p = [0, 0, 0], q = [0, 0, 0], to = [0, 0, 0], end = [0, 0, 0];
export function clearTail(root, lines, lens, boxes, T, dt) {
  let left = lens.reduce((s, l) => s + l, 0), any = false;
  const near = boxes.filter(b => !within(b, root, -CLOSE, 0));
  for (let k = 0; k < 3; k++) p[k] = root[k];
  lines.forEach((v, i) => {
    const len = lens[i], off = T.off[i];
    for (let k = 0; k < 3; k++) { to[k] = v[k]; end[k] = p[k] + v[k] * len; }
    const b = near.find(b => within(b, end));
    let least = Infinity, side = null;
    if (b) for (const s of SIDES) {
      const turn = past(b, s, p, v, len, left, q) - (T.box[i] === b && T.side[i] === s ? STAY : 0);
      if (turn < least) { least = turn; side = s; for (let k = 0; k < 3; k++) to[k] = q[k]; }
    }
    T.box[i] = side && b; T.side[i] = side;
    const dx = to[0] - v[0] - off[0], dy = to[1] - v[1] - off[1], dz = to[2] - v[2] - off[2], far = Math.hypot(dx, dy, dz), step = far > QUICK * dt ? QUICK * dt / far : 1;
    off[0] += dx * step; off[1] += dy * step; off[2] += dz * step;
    if (Math.abs(off[0]) + Math.abs(off[1]) + Math.abs(off[2]) > 1e-4) {
      any = true;
      const x = v[0] + off[0], y = v[1] + off[1], z = v[2] + off[2], l = Math.hypot(x, y, z) || 1;
      v[0] = x / l; v[1] = y / l; v[2] = z / l;
    }
    for (let k = 0; k < 3; k++) p[k] += v[k] * len;
    left -= len;
  });
  return any;
}
