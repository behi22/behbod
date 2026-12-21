// Jessi's rope toy: a three-strand cotton rope, one strand purple and two white, tied in a real overhand knot near each
// end and frayed past it, lying on its knots with its middle sagging a little. Built in metres along x, so it sits across
// her mouth; y is up. Plain arrays, so it can be checked without a page.
import { rng } from './outside.js';

// The middle line of a tight overhand knot, in rope radii: a soft rope relaxed until its turns lie against each other.
const KNOT = [[-3.95, 0, 0], [-3.09, -0.09, 0.02], [-2.25, -0.27, -0.08], [-1.6, -0.41, -0.65], [-1.1, -0.83, -1.19], [-0.51, -1.43, -1.35], [0.11, -1.96, -1.11], [0.67, -2.27, -0.55],
  [1.06, -2.3, 0.21], [1.21, -2.03, 1], [1.14, -1.45, 1.63], [0.86, -0.72, 1.97], [0.41, 0, 1.96], [-0.12, 0.57, 1.6], [-0.64, 0.9, 1], [-1.15, 1.21, 0.39], [-1.68, 1.46, -0.23],
  [-2.23, 1.36, -0.88], [-2.7, 0.89, -1.41], [-3, 0.16, -1.73], [-3.07, -0.69, -1.75], [-2.92, -1.47, -1.44], [-2.52, -2.03, -0.93], [-1.96, -2.24, -0.33], [-1.31, -2.07, 0.21],
  [-0.7, -1.56, 0.52], [-0.17, -0.91, 0.43], [0.53, -0.51, 0.14], [1.37, -0.41, 0.08], [2.23, -0.29, 0.06], [3.09, -0.09, 0.02], [3.95, 0, 0]];
export const PURPLE = [0.27, 0.075, 0.52], WHITE = [0.86, 0.83, 0.77];
const STRANDS = [PURPLE, WHITE, WHITE];
// Rope radius; from the middle to where each knot starts and from its end to the fray, in radii; one turn of the lay.
const R = 0.0112, MIDDLE = 3.2, TAIL = 0.8, LAY = 6.8, YARNS = 7;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], along = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const blend = (a, p, b, q) => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// The rope's middle line, sampled evenly `step` radii apart.
function middle(step) {
  const c = MIDDLE + 3.95, half = c + 3.95 + TAIL;
  // Each knot rolled onto its flatter side; the west one is the east one turned about.
  const east = KNOT.map(([x, y, z]) => [x + c, -y, -z]), west = east.map(([x, y, z]) => [-x, y, -z]).reverse();
  const pts = [[-half, 0, 0], ...west, [-MIDDLE / 2, 0, 0], [0, 0, 0], [MIDDLE / 2, 0, 0], ...east, [half, 0, 0]].map(([x, y, z]) => {
    const u = Math.min(1, Math.abs(x) / (MIDDLE + 0.8));
    return [x, y - 0.95 * (1 - u * u) ** 2, z + 0.7 * Math.sin(x / half * Math.PI)];
  });
  const fine = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = 0; j < 6; j++) {
      const t = j / 6;
      fine.push([0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3)));
    }
  }
  fine.push(pts[pts.length - 1]);
  const at = [0];
  for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(...sub(fine[i], fine[i - 1])));
  const n = Math.round(at[at.length - 1] / step), out = [];
  for (let i = 0, j = 0; i <= n; i++) {
    const s = at[at.length - 1] * i / n;
    while (j < fine.length - 2 && at[j + 1] < s) j++;
    out.push(along(fine[j], sub(fine[j + 1], fine[j]), (s - at[j]) / (at[j + 1] - at[j])));
  }
  return { pts: out, step: at[at.length - 1] / n };
}

// Tangent and two steady side directions at each point of a line (no twist along it).
function frames(pts) {
  const t = pts.map((p, i) => unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])));
  let x = unit(cross(t[0], [0, 1, 0]));
  return t.map(ti => { x = unit(along(x, ti, -dot(x, ti))); return [ti, x, cross(ti, x)]; });
}

export function ropeToy() {
  const position = [], normal = [], color = [], index = [], rnd = rng(11);
  // A tube along a line. `out` gives the direction away from the rope's middle at each point: the side facing in is darker.
  const tube = (pts, radii, seg, col, out) => {
    const fr = frames(pts), base = position.length / 3;
    pts.forEach((p, i) => {
      const t = fr[i][0], x = out ? unit(along(out[i], t, -dot(out[i], t))) : fr[i][1], y = cross(t, x);
      for (let k = 0; k < seg; k++) {
        const a = 2 * Math.PI * k / seg, n = blend(x, Math.cos(a), y, Math.sin(a));
        position.push(p[0] + n[0] * radii[i], p[1] + n[1] * radii[i], p[2] + n[2] * radii[i]); normal.push(n[0], n[1], n[2]);
        const shade = (0.52 + 0.4 * (0.5 + 0.5 * n[1])) * (out ? 0.62 + 0.38 * Math.min(1, Math.max(0, 0.75 + Math.cos(a))) : 0.95);
        color.push(col[0] * shade, col[1] * shade * 0.98, col[2] * shade * 0.95);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < seg; k++) { const a = base + i * seg + k, b = base + i * seg + (k + 1) % seg; index.push(a, b, a + seg, b, b + seg, a + seg); }
    for (const [i, flip] of [[0, 1], [pts.length - 1, 0]]) for (let k = 1; k < seg - 1; k++) { const o = base + i * seg; index.push(o, flip ? o + k + 1 : o + k, flip ? o + k : o + k + 1); }
  };
  const { pts, step } = middle(0.42), fr = frames(pts);
  const strands = STRANDS.map((col, k) => {
    const out = [], line = pts.map((p, i) => {
      const a = 2 * Math.PI * (k / 3 + i * step / LAY), d = blend(fr[i][1], Math.cos(a), fr[i][2], Math.sin(a));
      out.push(d);
      return along(p, d, 0.53);
    });
    return { col, line, out };
  });
  for (const { col, line, out } of strands) tube(line.map(p => p.map(v => v * R)), line.map(() => 0.51 * R), 8, col, out);
  let floor = Infinity;
  for (let i = 1; i < position.length; i += 3) floor = Math.min(floor, position[i]);
  // Past each knot the strands come apart into yarns that splay and droop to the floor.
  for (const end of [0, pts.length - 1]) {
    const away = end ? 1 : -1;
    for (const { col, line, out } of strands) for (let m = 0; m < YARNS; m++) {
      const a = 2 * Math.PI * (m + rnd() * 0.5) / YARNS, r = m % 4 ? 0.3 : 0.08, side = unit([0, Math.cos(a) + out[end][1] * 0.8, Math.sin(a) + out[end][2] * 0.8]);
      const root = [line[end][0] - away * 0.25, line[end][1] + Math.cos(a) * r, line[end][2] + Math.sin(a) * r], L = 2.2 + rnd(), curl = (rnd() - 0.5) * 0.9, yarn = [], w = [];
      for (let j = 0; j <= 6; j++) {
        const v = j / 6, q = [root[0] + away * L * v * (1 - 0.1 * v), root[1] + side[1] * 0.85 * v - 1.9 * v * v, root[2] + side[2] * 0.95 * v + curl * v * v];
        w.push(R * (0.155 - 0.05 * v));
        yarn.push([q[0] * R, Math.max(q[1] * R, floor + w[j]), q[2] * R]);
      }
      tube(yarn, w, 5, col);
    }
  }
  for (let i = 1; i < position.length; i += 3) floor = Math.min(floor, position[i]);
  // `rest`: how high its middle line lies over the floor, its lowest point just clear of it.
  return { position, normal, color, index, rest: 0.0008 - floor };
}
