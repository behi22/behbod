// The way a pet walks: a route of straight lines made into a path of arcs an animal could walk, read by how far along
// it she is. Flat, in the house's axes: x and z on the floor, a heading of 0 toward +z and rising toward +x.
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const headingTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

const STEP = 0.02;
// How far the path goes on behind its start and past its end, straight: her hind paws are still back there as she sets
// off, and her front ones reach past the end as she stops.
const TAIL = 0.4;

// `points` [{ x, z }...] walked from { x, z, th, k } (where she is, her heading and how tightly she is already
// turning), turning no tighter than `radius` metres. Steers for a point a little ahead on the straight route, so it
// swings wide or cuts in as an animal does. Null when the end cannot be met that way (too tight a turn for the room
// there is before it).
export function smoothPath(points, from, radius, behind = null) {
  const P = [{ x: from.x, z: from.z }, ...points], at = [0];
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const total = at[at.length - 1], end = P[P.length - 1];
  if (total < 1e-4) return null;
  const on = (u, out) => {
    let i = 1;
    while (i < P.length - 1 && at[i] < u) i++;
    const L = at[i] - at[i - 1] || 1, f = Math.min(1, Math.max(0, (u - at[i - 1]) / L));
    out.x = P[i - 1].x + (P[i].x - P[i - 1].x) * f; out.z = P[i - 1].z + (P[i].z - P[i - 1].z) * f;
    return out;
  };
  const xs = [from.x], zs = [from.z], ths = [from.th], ks = [from.k || 0], ahead = Math.max(0.2, radius * 1.1), most = 1 / radius, ease = most / 0.14 * STEP;
  let x = from.x, z = from.z, th = from.th, k = from.k || 0, u = 0;
  const aim = { x: 0, z: 0 }, q = { x: 0, z: 0 }, limit = Math.ceil((total + 4 * Math.PI * radius) / STEP);
  for (let n = 0; ; n++) {
    if (n > limit) return null;
    // How far along the route she is: the nearest point of it just ahead of the last one.
    let bd = Infinity, bu = u;
    for (let v = u; v <= Math.min(total, u + 0.3); v += STEP) { on(v, q); const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; bu = v; } }
    u = bu;
    const left = Math.hypot(end.x - x, end.z - z);
    if (left <= STEP * 1.5 || (left < 0.05 && Math.cos(wrap(headingTo(x, z, end.x, end.z) - th)) < 0)) break;
    on(Math.min(total, u + ahead), aim);
    const far = Math.max(0.06, Math.hypot(aim.x - x, aim.z - z)), off = wrap(headingTo(x, z, aim.x, aim.z) - th);
    const want = Math.abs(off) > Math.PI / 2 ? Math.sign(off) * most : Math.max(-most, Math.min(most, 2 * Math.sin(off) / far));
    k += Math.max(-ease, Math.min(ease, want - k));
    th += k * STEP;
    x += Math.sin(th) * STEP; z += Math.cos(th) * STEP;
    xs.push(x); zs.push(z); ths.push(th); ks.push(k);
  }
  // The last few centimetres it missed by, taken up over its last stretch.
  const ex = end.x - x, ez = end.z - z, m = xs.length, over = Math.min(m, Math.ceil(0.5 / STEP));
  if (Math.hypot(ex, ez) > 0.06) return null;
  for (let i = m - over; i < m; i++) { const f = (i - (m - over) + 1) / over, e = f * f * (3 - 2 * f); xs[i] += ex * e; zs[i] += ez * e; }
  return makePath(xs, zs, ths, ks, behind);
}

// Round and round a point: `turns` times on a circle of `radius`, to her left (side 1) or right (-1), easing in and out.
export function circlePath(from, radius, turns, side, behind = null) {
  const xs = [from.x], zs = [from.z], ths = [from.th], ks = [from.k || 0], most = side / radius, n = Math.ceil((turns * 2 * Math.PI * radius + 0.12) / STEP);
  let x = from.x, z = from.z, th = from.th;
  for (let i = 1; i <= n; i++) {
    const k = most * Math.min(1, i * STEP / 0.12, (n - i) * STEP / 0.12);
    th += k * STEP; x += Math.sin(th) * STEP; z += Math.cos(th) * STEP;
    xs.push(x); zs.push(z); ths.push(th); ks.push(k);
  }
  return makePath(xs, zs, ths, ks, behind);
}

// The path's samples, with the straight run behind (or the way she really came, `behind`: a path and how far along it
// she was) and past the end.
function makePath(xs, zs, ths, ks, behind) {
  const n0 = Math.round(TAIL / STEP), X = [], Z = [], T = [], K = [], s = { x: 0, z: 0, th: 0, k: 0 };
  for (let i = n0; i > 0; i--) {
    if (behind) { behind.path.at(behind.s - i * STEP, s); X.push(s.x); Z.push(s.z); T.push(ths[0] + wrap(s.th - ths[0])); K.push(s.k); } else { X.push(xs[0] - Math.sin(ths[0]) * i * STEP); Z.push(zs[0] - Math.cos(ths[0]) * i * STEP); T.push(ths[0]); K.push(0); }
  }
  X.push(...xs); Z.push(...zs); T.push(...ths); K.push(...ks);
  const m = xs.length - 1, tx = xs[m], tz = zs[m], tt = ths[m];
  for (let i = 1; i <= n0; i++) { X.push(tx + Math.sin(tt) * i * STEP); Z.push(tz + Math.cos(tt) * i * STEP); T.push(tt); K.push(0); }
  const length = m * STEP, last = X.length - 1;
  const at = (d, out) => {
    const f = Math.min(last, Math.max(0, d / STEP + n0)), i = Math.min(last - 1, Math.floor(f)), g = f - i;
    out.x = X[i] + (X[i + 1] - X[i]) * g; out.z = Z[i] + (Z[i + 1] - Z[i]) * g; out.th = T[i] + (T[i + 1] - T[i]) * g; out.k = K[i] + (K[i + 1] - K[i]) * g;
    return out;
  };
  return { length, at, step: STEP };
}

// The speed she may have at each step of a path: no faster than `most`, slower where it turns (so she is never flung
// sideways harder than `side` m/s2) and where `cap(d)` says so, and down to nothing at the end by `brake` m/s2. Read by
// how far along she is.
export function speedOn(path, most, side, brake, cap = () => Infinity) {
  const n = Math.max(1, Math.round(path.length / path.step)), V = new Float32Array(n + 1), s = { x: 0, z: 0, th: 0, k: 0 };
  for (let i = 0; i <= n; i++) {
    path.at(i * path.step, s);
    V[i] = Math.min(most, cap(i * path.step), Math.sqrt(side / Math.max(1e-6, Math.abs(s.k))));
  }
  V[n] = 0;
  for (let i = n - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] * V[i + 1] + 2 * brake * path.step));
  return d => { const f = Math.min(n, Math.max(0, d / path.step)), i = Math.min(n - 1, Math.floor(f)); return V[i] + (V[i + 1] - V[i]) * (f - i); };
}
