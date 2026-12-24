// Where Pishi, Jessi and BH-22 are together and the small rules of it. Places are Blender axes (x east, y north, z up), in
// metres; headings are three.js's.

// Asleep by the fire, on the floor between the hearth's stone and the lounge's edge: side by side, each with her right side,
// where her head lies, to the other, so neither reaches over the other as she lies down or gets up. Pishi faces the room (her
// tail has the hearth behind it), Jessi the fire. `at`: Pishi's places, the best first; Jessi's are `apart` south of them.
export const FIRE = { x: 1.62, at: [10.9, 11.3, 10.5, 10.1], apart: 0.45, near: 0.6, pishi: Math.PI / 2, jessi: -Math.PI / 2 };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Where `who` ('pishi' or 'jessi') lies down: beside the other if she is there already (`other`, her place, or null), else the
// first place with one left beside it. `taken`: where others stand. Null: nowhere.
export function byTheFire(who, other, taken) {
  const mine = n => [FIRE.x, who === 'pishi' ? n : n - FIRE.apart, 0], hers = n => [FIRE.x, who === 'pishi' ? n - FIRE.apart : n, 0];
  const free = p => taken.every(q => flat(p, q) >= FIRE.near) && (!other || flat(p, other) >= FIRE.apart - 0.02);
  const all = FIRE.at.filter(n => free(mine(n)));
  if (!all.length) return null;
  const n = other ? all.reduce((a, b) => (flat(mine(b), other) < flat(mine(a), other) - 1e-6 || (Math.abs(flat(mine(b), other) - flat(mine(a), other)) < 1e-6 && flat(hers(b), other) < flat(hers(a), other)) ? b : a)) : all.find(n => taken.every(q => flat(hers(n), q) >= FIRE.near)) ?? all[0];
  return mine(n);
}
// How much quicker or slower the two breathe so that one breathes in as the other breathes out: `a`, `b`, how far each is
// through a breath (0 to 1). By at most `most`: [for a, for b].
export function outOfStep(a, b, most = 0.12) {
  const d = ((a - b) % 1 + 1) % 1 - 0.5, k = Math.max(-1, Math.min(1, d * 6)) * most;
  return [1 - k, 1 + k];
}

// Jessi's ball. It lies by her bed; BH-22 brings it to her on the open floor east of the lounge (`field`: south-west and
// north-east corner), its floor tool against it (`nose`: the ball's middle ahead of BH-22's), stops `stop` short of her and
// rolls it off at `roll` metres a second.
export const BALL = { home: [12.2, 13.2, 0], field: [[10.5, 8.7], [16.3, 13.4]], nose: 0.19, stop: 1.05, roll: 2.4, past: 0.55 };
export const onField = (p, by = 0) => p[0] >= BALL.field[0][0] + by && p[0] <= BALL.field[1][0] - by && p[1] >= BALL.field[0][1] + by && p[1] <= BALL.field[1][1] - by;
// Which way BH-22 rolls it for her to run after, as a heading: past her on either side, never under her, to where it stays
// on the field. three.js axes; `way(p, v)`: every place it will be, let go at p with v. Null: no way.
export function rollWay(from, her, way) {
  const to = Math.atan2(her[0] - from[0], her[2] - from[2]);
  let best = null, most = -1;
  for (const off of [0.5, -0.5, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.3, -2.3]) {
    const th = to + off, s = [Math.sin(th), Math.cos(th)], at = way([from[0] + s[0] * BALL.nose, from[1], from[2] + s[1] * BALL.nose], [s[0] * BALL.roll, 0, s[1] * BALL.roll]), end = at[at.length - 1];
    if (!at.every(p => onField([p[0], -p[2]]) && Math.hypot(p[0] - her[0], p[2] - her[2]) > BALL.past)) continue;
    // The least of a turn, and room round it where it comes to lie.
    const room = Math.min(end[0] - BALL.field[0][0], BALL.field[1][0] - end[0], -end[2] - BALL.field[0][1], BALL.field[1][1] + end[2], 0.6) - Math.abs(off) * 0.3;
    if (best === null || room > most) { best = th; most = room; }
  }
  return best;
}

// Tag through the lounge: the way they run, from the open floor before the steps round by the lamp and the armchair to the
// beanbag, and back again. Blender axes, on the lounge's own floor. `apart`: the one behind stays so far back, `near`: how
// close I may come to them or to the way ahead of them before they leave off.
export const TAG = { z: -0.45, apart: 0.8, near: 0.75, lead: 1.2, dog: 1.3, bot: 1.35, way: [[7.6, 9.2], [7.55, 10.5], [8.0, 11.3], [8.6, 10.6], [8.7, 9.0], [8.0, 7.95], [6.5, 7.7], [5, 7.7], [3.75, 7.75], [3.15, 8.45], [3.15, 9.4]] };
// A smooth line through those points: { long, at(s) -> [x, y] }, s metres along it.
export function course(points) {
  const n = points.length, P = i => points[Math.max(0, Math.min(n - 1, i))], out = [[...points[0], 0]];
  for (let i = 0; i < n - 1; i++) for (let k = 1; k <= 24; k++) {
    const t = k / 24, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], q = [0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)), last = out[out.length - 1];
    out.push([...q, last[2] + flat(q, last)]);
  }
  const long = out[out.length - 1][2];
  return { long, at(s) {
    const i = Math.max(1, out.findIndex(p => p[2] >= Math.min(long, Math.max(0, s)))), a = out[i - 1], b = out[i], k = (Math.min(long, Math.max(0, s)) - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  } };
}
