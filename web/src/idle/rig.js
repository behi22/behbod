// A skeleton in plain numbers: no three, so the same code moves him in the house and in the tests. Vectors are [x, y, z],
// turns [x, y, z, w], in his own frame: x to his left, y up, z ahead, metres at his size. Every function writes into `o`.
export const DEG = Math.PI / 180;
export const vec = () => new Float64Array(3), quat = () => { const q = new Float64Array(4); q[3] = 1; return q; };
export const set = (o, a) => { for (let i = 0; i < a.length; i++) o[i] = a[i]; return o; };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const sub = (o, a, b) => { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; return o; };
export const add = (o, a, b, k = 1) => { o[0] = a[0] + b[0] * k; o[1] = a[1] + b[1] * k; o[2] = a[2] + b[2] * k; return o; };
export const mix = (o, a, b, k) => { for (let i = 0; i < o.length; i++) o[i] = a[i] + (b[i] - a[i]) * k; return o; };
export const unit = (o, a = o) => { const l = len(a) || 1; o[0] = a[0] / l; o[1] = a[1] / l; o[2] = a[2] / l; return o; };
export const cross = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o; };
// `a` with what it has along the unit vector `n` taken out.
export const flat = (o, a, n) => add(o, a, n, -dot(a, n));
export const qmul = (o, a, b) => {
  const x = a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], y = a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0];
  const z = a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], w = a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2];
  o[0] = x; o[1] = y; o[2] = z; o[3] = w; return o;
};
export const qinv = (o, a) => { o[0] = -a[0]; o[1] = -a[1]; o[2] = -a[2]; o[3] = a[3]; return o; };
export const qaxis = (o, n, angle) => { const s = Math.sin(angle / 2); o[0] = n[0] * s; o[1] = n[1] * s; o[2] = n[2] * s; o[3] = Math.cos(angle / 2); return o; };
export const qrot = (o, q, v) => {
  const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]);
  const x = v[0] + q[3] * tx + q[1] * tz - q[2] * ty, y = v[1] + q[3] * ty + q[2] * tx - q[0] * tz, z = v[2] + q[3] * tz + q[0] * ty - q[1] * tx;
  o[0] = x; o[1] = y; o[2] = z; return o;
};
export const qslerp = (o, a, b, k) => {
  let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = c < 0 ? -1 : 1; c *= s;
  let ka = 1 - k, kb = k;
  if (c < 0.9995) { const t = Math.acos(c), q = Math.sin(t); ka = Math.sin(ka * t) / q; kb = Math.sin(kb * t) / q; }
  let l = 0; for (let i = 0; i < 4; i++) { o[i] = a[i] * ka + b[i] * kb * s; l += o[i] * o[i]; }
  l = Math.sqrt(l); for (let i = 0; i < 4; i++) o[i] /= l; return o;
};
// The turn whose x, y and z axes are these three.
export const qbasis = (o, x, y, z) => {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); o[3] = 0.25 / s; o[0] = (y[2] - z[1]) * s; o[1] = (z[0] - x[2]) * s; o[2] = (x[1] - y[0]) * s; }
  else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); o[3] = (y[2] - z[1]) / s; o[0] = 0.25 * s; o[1] = (y[0] + x[1]) / s; o[2] = (z[0] + x[2]) / s; }
  else if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); o[3] = (z[0] - x[2]) / s; o[0] = (y[0] + x[1]) / s; o[1] = 0.25 * s; o[2] = (z[1] + y[2]) / s; }
  else { const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); o[3] = (x[1] - y[0]) / s; o[0] = (z[0] + x[2]) / s; o[1] = (z[1] + y[2]) / s; o[2] = 0.25 * s; }
  return o;
};

const t0 = quat(), t1 = quat();
// bones: [{ name, up (its parent's place in the list, -1 for none), p, q }], parents first. P and Q are each bone's place
// and turn in its parent, WP and WQ in his frame; fk(i) works out the second from the first, for bone i and all below it.
export function makeRig(bones) {
  const n = bones.length, up = bones.map(b => b.up), at = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  const P = bones.map(b => Float64Array.from(b.p)), Q = bones.map(b => Float64Array.from(b.q)), WP = bones.map(vec), WQ = bones.map(quat);
  const below = bones.map((_, i) => { const has = new Set([i]); for (let j = i + 1; j < n; j++) if (has.has(up[j])) has.add(j); return [...has]; });
  // All but the fingers, which nothing but his hands' own last touch needs: most of the bones, left out until then.
  const most = below.map(l => l.filter(j => !/^(thumb|index|middle|ring|pinky)_/.test(bones[j].name)));
  function fk(i = 0, fingers = true) {
    const l = fingers ? below[i] : most[i];
    for (let k = 0; k < l.length; k++) {
      const j = l[k];
      const u = up[j];
      if (u < 0) { set(WP[j], P[j]); set(WQ[j], Q[j]); } else { add(WP[j], WP[u], qrot(WP[j], WQ[u], P[j])); qmul(WQ[j], WQ[u], Q[j]); }
    }
  }
  // Bone i turned so that it faces `q` in his frame.
  function face(i, q) { qmul(Q[i], qinv(t0, WQ[up[i]]), q); fk(i, false); }
  // Bone i turned by `angle` about an axis of his frame.
  function turn(i, axis, angle) { if (angle) face(i, qmul(t1, qaxis(t1, axis, angle), WQ[i])); }
  fk();
  return { n, at, up, P, Q, WP, WQ, fk, face, turn };
}
