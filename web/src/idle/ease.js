import { qinv, qmul, quat, vec } from './rig.js';

// From one way of moving into another without a jump: what is left of the old pose is carried over with the speed it
// had and dies away. Each value's offset x with its speed v goes to nothing in `secs`, smoothly at both ends.
export function fade(x, v, t, secs) {
  if (t >= secs) return 0; const s = secs, u = t / s, a = x, b = v * s;
  return a + u * (b + u * u * (-(10 * a + 6 * b) + u * (15 * a + 8 * b - u * (6 * a + 3 * b))));
}
// A joint that has far to go takes longer: as much as SLOWER more of the time from FARTHEST (radians) on.
const FASTEST = 5, SLOWER = 1, FARTHEST = 1.3, d = quat();
// The turn from quaternion b to a as an axis times its angle.
export function between(o, a, b) {
  qmul(d, a, qinv(d, b)); const s = d[3] < 0 ? -1 : 1, l = Math.hypot(d[0], d[1], d[2]), k = l < 1e-9 ? 0 : 2 * Math.atan2(l, d[3] * s) / l * s;
  for (let i = 0; i < 3; i++) o[i] = d[i] * k; return o;
}
export function turned(o, by, q) {
  const l = Math.hypot(by[0], by[1], by[2]); if (l < 1e-9) return qmul(o, [0, 0, 0, 1], q); const s = Math.sin(l / 2) / l;
  d[0] = by[0] * s; d[1] = by[1] * s; d[2] = by[2] * s; d[3] = Math.cos(l / 2); return qmul(o, d, q);
}
// For `n` bones: `from(last, before, dt, now, was)` when the pose they follow changes: the last two poses shown and the
// new one's now and a frame before (all lists of quaternions); `add(i, o)` puts what is left onto bone i's new turn.
export function makeCarry(n) {
  const x = Array.from({ length: n }, vec), v = Array.from({ length: n }, vec), o = vec(), o2 = vec(), long = new Float64Array(n); let t = 9, secs = 0;
  return {
    from(list, last, before, dt, now, was, over) {
      t = 0; secs = 0;
      for (const i of list) {
        between(x[i], last[i], now[i]); long[i] = over * (1 + SLOWER * Math.min(1, Math.hypot(x[i][0], x[i][1], x[i][2]) / FARTHEST)); secs = Math.max(secs, long[i]); between(o, last[i], before[i]); between(o2, now[i], was[i]);
        for (let c = 0; c < 3; c++) v[i][c] = dt > 0 ? Math.max(-FASTEST, Math.min(FASTEST, (o[c] - o2[c]) / dt)) : 0;
      }
    },
    tick(dt) { t += dt; return t < secs; },
    get on() { return t < secs; },
    add(i, q) { if (t >= long[i]) return q; for (let c = 0; c < 3; c++) o[c] = fade(x[i][c], v[i][c], t, long[i]); return turned(q, o, q); },
    stop() { t = 9; secs = 0; },
  };
}
