import { makeShape } from './rugshape.js';

// Every rug in the house: what it is made of and which way it lies (blender/rugs draws the pictures). Where a rug lies, its
// average colour, its lifted corner, its rod and what stands on it come with the house: world.json's `rugs` and `hangings`,
// written by blender/zones.

const E = [1, 0, 0], W = [-1, 0, 0], N = [0, 1, 0], S = [0, -1, 0], DOWN = [0, 0, -1];

// on: its name in the house, whose axes these are (x east, y north, z up); right and down: which way its picture lies.
// quarter: the picture holds one quarter, the middle at its first dot. lie: the way the pile leans; sun: where most of the
// light comes from. bind: its corded or taped edge; warp: the threads at its ends, on its left and right when `turned`.
// cut: tufted along the drawing's own lines and carved, not knotted row by row. rim: a tray round the picture, in metres.
export const RUGS = {
  tabriz: { on: 'rug_lounge', right: E, down: S, quarter: true, tile: 'pile', sides: 'cord', ends: 'end', fringe: 0.075, bind: '#1c2540', warp: '#cfc3a6', lie: S, abrash: 0.05, sun: [0.5, -0.86] },
  contour: { on: 'rug_studio', right: E, down: S, tile: 'pile', sides: 'bound', bind: '#1b1c21', lie: S, cut: true, sun: [-0.8, 0.6] },
  gabbeh: { on: 'rug_mezz', right: W, down: N, tile: 'pile', sides: 'end', ends: 'cord', turned: true, fringe: 0.05, bind: '#232a38', warp: '#cdbf9f', lie: N, deep: 1.2, sun: [0.8, -0.6] },
  wallkilim: { on: 'kilim', right: N, down: DOWN, tile: 'weave', sides: 'flat', fringe: 0.055, warp: '#ddd2b8', lie: DOWN, thick: 0.004, sun: [0, 0.9] },
  coir: { on: 'doormat', right: E, down: S, tile: 'coir', sides: 'tray', rim: 0.019, stiff: true, lie: S, deep: 1.3, sun: [0.6, 0.8] },
};

// Where the house has it: its middle, half its size on its own picture, and the box its light's picture covers (a hanging
// one's runs along the wall and up it).
export function spot(name, house) {
  const g = RUGS[name], hung = house.hangings[g.on];
  if (hung) {
    const { center: at, w, h, light, color, rod } = hung;
    return { hung: true, at, half: [w / 2, h / 2], thick: g.thick, feet: [], light, color, rod };
  }
  const r = house.rugs.find(o => o.name === g.on), [x0, y0] = r.min, [x1, y1] = r.max, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
  return { hung: false, at: [(x0 + x1) / 2, (y0 + y1) / 2, r.z], half: g.right[0] ? [hx, hy] : [hy, hx], r: r.r, thick: r.thick, feet: r.feet, light: r.light, lift: r.lift, color: r.color };
}

// A rug's own plane and the house: metres right and down on its picture and up from it, to x, y, z.
export function frame({ right, down }, o) {
  const up = [down[1] * right[2] - down[2] * right[1], down[2] * right[0] - down[0] * right[2], down[0] * right[1] - down[1] * right[0]];
  const along = (a, x) => a[0] * x[0] + a[1] * x[1] + a[2] * x[2];
  return {
    up,
    toHouse: (u, v, h = 0) => [0, 1, 2].map(i => o[i] + right[i] * u + down[i] * v + up[i] * h),
    toRug: x => { const w = x.map((v, i) => v - o[i]); return [along(right, w), along(down, w), along(up, w)]; },
    turn: x => [along(right, x), along(down, x)],
  };
}

// One of them as it lies in this house: what it is made of, where, its plane, and its shape with the furniture's feet on it.
export function laid(name, house) {
  const g = RUGS[name], p = spot(name, house), f = frame(g, p.at), flat = ([x, y]) => f.toRug([x, y, p.at[2]]).slice(0, 2);
  const shape = makeShape({ half: p.half, r: p.r, thick: p.thick, sides: g.sides, ends: g.ends, stiff: g.stiff, hung: p.hung, seed: name.length, feet: p.feet.map(o => [...flat(o), o[2]]), lift: p.lift && { ...p.lift, at: flat(p.lift.at) } });
  return { g, p, f, shape };
}
