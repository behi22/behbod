// The two tools BH-22 carries inside, as arithmetic: the floor head that comes out of its belly, and the lanes it works; the
// jointed hose that comes out of its top and reaches over a pot's rim. Metres, in its body's own frame: x to its left, y up, z
// forward.
const clamp01 = v => Math.min(1, Math.max(0, v));
export const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- the floor tool ----------
// The tube hangs from `top`; its five nested sections are `section` long. `in`: where the head's neck sits when it is away,
// `down`: straight below the bay, clear of its flaps; `out`: on the floor in front of the wheels.
export const VAC = { top: [0.252, -0.004], section: 0.058, in: [0.203, 0.016], down: [0.105, 0.05], out: [0.034, 0.118], time: 1.5, arm: 0.026 };
// k 0 (away) to 1 (working): how far the flaps are open, where the neck is ([y, z]), how level it is with the floor, how far the
// side brushes are out, and how fast it all spins.
export function vacAt(k, out = {}) {
  const drop = smooth(0.18, 0.55, k), reach = smooth(0.42, 0.86, k);
  out.flaps = smooth(0, 0.22, k);
  out.y = VAC.in[0] + (VAC.down[0] - VAC.in[0]) * drop; out.z = VAC.in[1] + (VAC.down[1] - VAC.in[1]) * smooth(0.3, 0.62, k);
  out.y += (VAC.out[0] - out.y) * reach; out.z += (VAC.out[1] - out.z) * reach;
  out.floor = reach; out.arms = smooth(0.8, 0.95, k); out.spin = smooth(0.86, 1, k);
  return out;
}
// How far each of the five sections has slid down the tube when the neck is `length` from its top.
export const slides = (length, n = 5) => Array.from({ length: n }, (_, i) => Math.max(0, length - VAC.section) * i / (n - 1));

// Where it can work: `lanes` side by side, `long` metres each, the first ahead of it (at a quarter turn at most from the way it
// faces), so that turning round at each end about one wheel (`step` = twice the track) brings it onto the next. `fits(x, z)`:
// whether it can stand there with its tool out.
export const LANE = { step: 0.166, most: 4, least: 3, long: 1.7, short: 0.7 };
export function planLanes(at, fits) {
  let best = null;
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) for (const side of [1, -1]) {
    const yaw = at.yaw + turn, fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw) * side, lz = -Math.sin(yaw) * side;
    let long = LANE.long, lanes = 0;
    for (let n = 0; n < LANE.most; n++) {
      let s = 0;
      while (s <= long && fits(at.x + fx * s + lx * n * LANE.step, at.z + fz * s + lz * n * LANE.step)) s += 0.1;
      s -= 0.1;
      if (s < LANE.short) break;
      if (n >= LANE.least && s < long * 0.8) break;
      long = Math.min(long, s); lanes = n + 1;
    }
    const area = lanes >= LANE.least ? lanes * long * (turn === Math.PI ? 0.7 : 1) : 0;
    if (area > (best?.area ?? 0) + 1e-6) best = { area, yaw, side, long, lanes };
  }
  return best;
}
// Working them: the wheels' `v` and `w` from where it is, `job` = { ...plan, n: the lane it is on, x, z: where that lane began,
// way: 1 out or -1 back, turning }. Returns false once the last lane is done.
export function workLanes(job, b, speed, act) {
  const yaw = job.yaw + (job.way > 0 ? 0 : Math.PI), off = Math.atan2(Math.sin(yaw - b.yaw), Math.cos(yaw - b.yaw));
  const on = (b.x - job.x) * Math.sin(yaw) + (b.z - job.z) * Math.cos(yaw), aside = (b.x - job.x) * Math.cos(yaw) - (b.z - job.z) * Math.sin(yaw);
  if (job.turning) {
    if (Math.abs(off) < 0.04) { job.turning = false; act.v = 0.05; act.w = 0; return true; }
    act.w = Math.sign(job.spin) * Math.max(0.25, Math.min(2.0, Math.abs(off) * 3.2)); act.v = 0.083 * Math.abs(b.w);
    return true;
  }
  if (on >= job.long - 0.01) {
    if (++job.n >= job.lanes) return false;
    // The next lane starts beside the end of this one, the other way.
    const lx = Math.cos(job.yaw) * job.side, lz = -Math.sin(job.yaw) * job.side, end = job.way > 0 ? job.long : 0;
    job.spin = job.side * job.way; job.way = -job.way; job.turning = true;
    job.x = job.x0 + Math.sin(job.yaw) * end + lx * job.n * LANE.step; job.z = job.z0 + Math.cos(job.yaw) * end + lz * job.n * LANE.step;
    act.v = 0; act.w = 0;
    return true;
  }
  act.v = Math.min(speed, 0.08 + Math.sqrt(1.2 * Math.max(0, job.long - on)) * 0.6);
  act.w = Math.max(-1, Math.min(1, off * 3 - aside * 5));
  return true;
}
export const startLanes = (plan, at) => ({ ...plan, n: 0, x: at.x, z: at.z, x0: at.x, z0: at.z, way: 1, turning: false, spin: 1 });

// ---------- the watering hose ----------
// From the port in its top, up, over the rim and down to a hand above the soil, as a smooth curve. `port`, `end`: [x, y, z];
// `over`: how high it must pass over the rim, `rim`: [the rim's height, its distance along the way as a share]. Points at
// `gap` along it from the spout's end back, so it can come out of the port bead by bead: `n` of them for `share` of its length.
export function hose(port, end, over, share, gap, put) {
  const dx = end[0] - port[0], dz = end[2] - port[2], flat = Math.hypot(dx, dz) || 1e-6, top = Math.max(over, end[1] + 0.05, port[1] + 0.05);
  // Straight up out of the port, an arch, and straight down at the end.
  const p1 = [port[0] - dx * 0.12, port[1] + (top - port[1]) * 1.28, port[2] - dz * 0.12], p2 = [end[0] + dx * 0.02, top + (top - end[1]) * 0.42 + 0.02, end[2] + dz * 0.02];
  const N = 60, at = (t, i) => { const u = 1 - t; return u * u * u * port[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * end[i]; };
  const L = [0];
  let px = port[0], py = port[1], pz = port[2];
  for (let i = 1; i <= N; i++) { const x = at(i / N, 0), y = at(i / N, 1), z = at(i / N, 2); L.push(L[i - 1] + Math.hypot(x - px, y - py, z - pz)); px = x; py = y; pz = z; }
  const whole = L[N], far = whole * share;
  let n = 0, i = N;
  for (let s = far; s > 0; s -= gap) {
    while (i > 1 && L[i - 1] > s) i--;
    const t = (i - 1 + (s - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1])) / N, e = 1e-3, a = Math.max(0, t - e), b = Math.min(1, t + e);
    put(n++, [at(t, 0), at(t, 1), at(t, 2)], [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)]);
  }
  return { n, whole, flat };
}
