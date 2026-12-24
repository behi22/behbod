// Movements over time, as keys: [[seconds, value], ...], a value being a number or a few of them.
// A smooth curve through its keys that never overshoots one (it lies flat at every turning point).
export function curve(keys) {
  const n = keys.length, T = keys.map(k => k[0]), many = Array.isArray(keys[0][1]), V = keys.map(k => (many ? k[1] : [k[1]])), m = V.map(v => v.map(() => 0));
  if (n > 2) for (let c = 0; c < V[0].length; c++) for (let i = 1; i < n - 1; i++) {
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (V[i][c] - V[i - 1][c]) / h0, d1 = (V[i + 1][c] - V[i][c]) / h1;
    if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; m[i][c] = (w1 + w2) / (w1 / d0 + w2 / d1); }
  }
  const out = V[0].map(() => 0);
  return t => {
    if (t <= T[0]) return keys[0][1];
    if (t >= T[n - 1]) return keys[n - 1][1];
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u;
    for (let c = 0; c < out.length; c++) out[c] = (2 * u3 - 3 * u2 + 1) * V[i][c] + (u3 - 2 * u2 + u) * h * m[i][c] + (3 * u2 - 2 * u3) * V[i + 1][c] + (u3 - u2) * h * m[i + 1][c];
    return many ? out : out[0];
  };
}
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
// 0 before `a`, all of it from `b` to `c`, 0 again after `d`.
export const span = (t, a, b, c, d) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));

// Fingers never close together: the little finger leads and the first one comes last, this many seconds after it.
const LATE = { pinky: 0, ring: 0.05, middle: 0.1, index: 0.16 };
export const FINGERS = Object.keys(LATE);
// A movement's tracks (keys, a function of time, or a plain value) as one function: at(t) gives every channel's value.
export function makeMove(move) {
  const tr = Object.entries(move.tracks).flatMap(([k, v]) => {
    const f = typeof v === 'function' ? v : Array.isArray(v) && Array.isArray(v[0]) ? curve(v) : () => v;
    return /\.Curl$/.test(k) ? FINGERS.map(d => [`${k}.${d}`, t => f(t - LATE[d])]) : [[k, f]];
  });
  const c = {}; let had = NaN;
  return { ...move, at(t) { if (t !== had) for (let i = 0; i < tr.length; i++) c[tr[i][0]] = tr[i][1](t); had = t; return c; } };
}
