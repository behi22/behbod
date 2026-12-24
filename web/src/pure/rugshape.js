import { risen } from './collide.js';

// The shape of a rug: thick, soft at its edge, never perfectly flat, never higher than the ground on it (collide.js).
// Lengths in metres; a rug lies in its own plane (x right and y down on its picture, 0,0 its middle), height upward.

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const dome = t => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t)) ** 2));

// Height `e` metres in from the edge, as a share of the thickness, and where the shape turns.
export const EDGES = {
  // A tape sewn over the edge.
  bound: { at: [0, 0.0012, 0.003, 0.006, 0.01, 0.016], h: e => dome(e / 0.008) },
  // The long sides of a woven rug: the last warps wrapped into a cord, a small dip, then the pile.
  cord: { at: [0, 0.001, 0.0025, 0.0045, 0.0065, 0.008, 0.0095, 0.012, 0.016], h: e => Math.max(0.8 * Math.sqrt(Math.max(0, 1 - ((e - 0.0045) / 0.0045) ** 2)), 0.55 * ease(0.004, 0.0085, e), ease(0.0082, 0.0125, e)) },
  // The ends of one: a hand's breadth of plain weave, low, then the pile.
  end: { at: [0, 0.001, 0.003, 0.012, 0.0135, 0.016, 0.02], h: e => Math.max(0.3 * dome(e / 0.002), ease(0.012, 0.0165, e)) },
  // A flat weave has no pile to round it.
  flat: { at: [0, 0.0008, 0.002, 0.004], h: e => dome(e / 0.0025) },
  // Coconut fibre in a rubber tray: a low lip, then the bristles stand up.
  tray: { at: [0, 0.0006, 0.002, 0.016, 0.0185, 0.0192, 0.0215, 0.026], h: e => (e < 0.0188 ? 0.42 * dome(e / 0.0025) : 0.42 + 0.58 * ease(0.0186, 0.0225, e)) },
};

// Smooth noise in 0 to 1, the same for a rug every time.
function swell(seed) {
  const r = i => { const v = Math.sin((i + 1) * 91.7 + seed * 47.3) * 43758.5453; return v - Math.floor(v); };
  const waves = [0, 1, 2, 3, 4].map(i => { const a = r(i) * Math.PI * 2, k = 2.1 + i * 1.7; return [Math.cos(a) * k, Math.sin(a) * k, r(i + 9) * 6.28, 1 / (1 + i * 0.55)]; });
  const sum = waves.reduce((s, w) => s + w[3], 0);
  return (x, y) => waves.reduce((s, [kx, ky, p, w]) => s + w * Math.sin(kx * x + ky * y + p), 0) / sum * 0.5 + 0.5;
}

// `spec`: half [x, y] or r; thick; sides and ends (names of EDGES; a round rug has sides only); feet [[x, y, r]] in the
// rug's own plane; lift { at: [x, y], up, reach }, the corner that never lay flat; stiff: no waves; hung: it hangs from its
// top, in soft folds that open toward its foot; seed.
export function makeShape({ half, r, thick, sides = 'cord', ends = sides, feet = [], lift = null, stiff = false, hung = false, seed = 1, step = 0.08 }) {
  const wave = swell(seed), drift = swell(seed + 5), S = EDGES[sides], E = EDGES[ends], deep = Math.min(0.0024, thick * 0.2);
  // How far a point is in from the edge, along x and along y (a round rug: from its rim, twice).
  const inset = (x, y) => (r ? [r - Math.hypot(x, y), Infinity] : [half[0] - Math.abs(x), half[1] - Math.abs(y)]);
  const rise = (x, y) => (lift ? risen(lift, Math.hypot(x - lift.at[0], y - lift.at[1])) : 0);
  function height(x, y) {
    const [ex, ey] = inset(x, y), edge = Math.min(S.h(ex), ey === Infinity ? 1 : E.h(ey));
    let calm = stiff ? 0 : ease(0, 0.12, Math.min(ex, ey));
    for (const [fx, fy, fr] of feet) calm *= ease(fr + 0.03, fr + 0.2, Math.hypot(x - fx, y - fy));
    if (hung) return edge * thick + 0.011 * ease(-half[1], half[1], y) * ((0.5 + 0.5 * Math.sin(x * 9.2 + 0.6 * Math.sin(y * 3))) * 0.8 + wave(x * 2, y * 0.6) * 0.5);
    return edge * thick - deep * calm * wave(x, y) - 0.0003 * edge + rise(x, y);
  }
  // The outline strays a few millimetres, as a hand-made one does; its picture strays with it.
  const stray = stiff ? 0 : 0.0045;
  const place = (x, y) => {
    if (!stray) return [x, y];
    if (r) { const l = Math.hypot(x, y) || 1, k = 1 + (stray * (drift(x * 1.3, y * 1.3) - 0.5) * 2 * ease(0, r, l)) / l; return [x * k, y * k]; }
    return [x + stray * 2 * (drift(0, y * 1.4) - 0.5) * (x / half[0]), y + stray * 2 * (drift(x * 1.4, 9) - 0.5) * (y / half[1])];
  };
  // Where the grid's lines run: the edge's own turns, then even steps over the middle.
  function lines(h, edge, s) {
    const inner = h - edge.at.at(-1), n = Math.max(1, Math.round((2 * inner) / s)), low = edge.at.map(e => e - h);
    return [...low, ...Array.from({ length: n - 1 }, (_, i) => -inner + ((i + 1) * 2 * inner) / n), ...low.map(v => -v).reverse()];
  }
  const at = [], pos = [], idx = [];
  const point = (x, y) => { const [px, py] = place(x, y), e = Math.min(...inset(x, y)), z = height(x, y); at.push(x, y); pos.push(px, py, e > 1e-9 ? z : hung ? z - 0.001 : rise(x, y) > 0.0005 ? rise(x, y) : -0.0005); };
  if (r) {
    const n = Math.max(48, Math.ceil((2 * Math.PI * r) / 0.09 / 8) * 8), rings = [...S.at.map(e => r - e)], inner = rings.at(-1), m = Math.max(2, Math.round(inner / step));
    for (let i = 1; i < m; i++) rings.push(inner * (1 - i / m));
    for (const q of rings) for (let k = 0; k < n; k++) point(Math.cos((k / n) * 2 * Math.PI) * q, Math.sin((k / n) * 2 * Math.PI) * q);
    point(0, 0);
    // The rim's own point sits a hair inside r, so its height is the foot's.
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < n; k++) { const a = j * n + k, b = j * n + ((k + 1) % n), c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
    const last = (rings.length - 1) * n, mid = rings.length * n;
    for (let k = 0; k < n; k++) idx.push(last + k, mid, last + ((k + 1) % n));
  } else {
    const xs = lines(half[0], S, step), ys = lines(half[1], E, step), n = xs.length;
    for (const y of ys) for (const x of xs) point(x, y);
    // Each square is cut so a corner's own diagonal stays an edge.
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if ((i < n / 2) === (j < ys.length / 2)) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d);
    }
  }
  return { at, pos, idx, height, place };
}

// The threads at a woven rug's two ends: a strip from just inside its edge down to the floor, `long` metres past it.
// uv: along the end in metres, and 0 at the edge to 1 at the tips.
export function makeFringe(shape, { half, long = 0.075, sit = 0.0014, seed = 3, ends = [-1, 1], hung = false }) {
  const wind = swell(seed), pos = [], uv = [], idx = [], rows = [0, 0.05, 0.12, 0.22, 0.4, 0.62, 0.82, 1], n = Math.round((2 * half[0]) / 0.05);
  for (const s of ends) {
    const base = pos.length / 3;
    rows.forEach((t, j) => {
      for (let i = 0; i <= n; i++) {
        const x = -half[0] + 0.004 + ((2 * half[0] - 0.008) * i) / n, [px, py] = shape.place(x, s * half[1]), top = shape.height(x, s * (half[1] - 0.004));
        const past = -0.004 + t * (long + 0.004) * (0.9 + 0.16 * wind(x * 5, s)), sway = 0.02 * t * (wind(x * 2.2 + 7, s * 3) - 0.5);
        pos.push(px + sway, py + s * past, hung ? top + 0.0008 - 0.004 * t + 0.003 * t * wind(x * 9, s) : j === 0 ? top + 0.0006 : sit + (top + 0.0006 - sit) * (1 - ease(0, 0.3, t)) + 0.0006 * wind(x * 16, t * 9 + s));
        uv.push(x + half[0] + (s > 0 ? 0.137 : 0), t);
      }
    });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (s > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  }
  return { pos, uv, idx };
}

// The loops a hanging rug hangs by: warps drawn over the rod and sewn down behind. `rod`: its middle and radius, measured
// up and out from the rug's own top edge. uv as the rug's own: metres right and down.
export function makeLoops({ half, count = 11, wide = 0.052, rod: { up, out, r } }) {
  // They hang: snug over the rod's top, loose under it.
  const pos = [], at = [], idx = [], n = 14, wrap = r + 0.0022, mid = up - wrap + r + 0.0005, sit = 0.022;
  for (let c = 0; c < count; c++) {
    const x0 = -half[0] + wide / 2 + 0.012 + ((2 * half[0] - wide - 0.024) * c) / (count - 1);
    // Up the front, round the rod, down its back to where it started.
    const path = [[-half[1] + sit, 0.0048]];
    for (let i = 0; i <= n; i++) { const a = -0.35 + ((Math.PI + 0.7) * i) / n; path.push([-half[1] - mid - Math.sin(a) * wrap, out + Math.cos(a) * wrap]); }
    path.push([-half[1] + sit * 0.6, -0.001]);
    let far = 0;
    const first = pos.length / 3;
    path.forEach(([y, z], i) => { if (i) far += Math.hypot(y - path[i - 1][0], z - path[i - 1][1]); for (const s of [-1, 1]) { pos.push(x0 + s * wide * 0.5, y, z); at.push(x0 + s * wide * 0.5, -half[1] - far); } });
    for (let i = 0; i < path.length - 1; i++) { const a = first + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { pos, at, idx };
}
