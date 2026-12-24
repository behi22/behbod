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
// A smooth line through those points: { long, at(s) -> [x, y] }, s metres along it. `round`: back to the first and on.
export function course(points, round = false) {
  const n = points.length, P = i => points[round ? (i + n) % n : Math.max(0, Math.min(n - 1, i))], out = [[...points[0], 0]];
  for (let i = 0; i < n - (round ? 0 : 1); i++) for (let k = 1; k <= 24; k++) {
    const t = k / 24, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], q = [0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)), last = out[out.length - 1];
    out.push([...q, last[2] + flat(q, last)]);
  }
  const long = out[out.length - 1][2];
  return { long, at(s) {
    if (round) s = (s % long + long) % long;
    const i = Math.max(1, out.findIndex(p => p[2] >= Math.min(long, Math.max(0, s)))), a = out[i - 1], b = out[i], k = (Math.min(long, Math.max(0, s)) - a[2]) / (b[2] - a[2]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  } };
}

// Pishi's ride on BH-22: `way`, the round it drives her, through the open floor by the tea bar and the hall and back, all on one
// height. Blender axes. `by`: how near it she must be; `behind`: how far behind its middle she springs up from; `speed` and `soft`: how fast it
// goes with her, and how gently it gets there (metres a second, and more a second); `near`: how close I may come, and `ahead`, to
// where they are going, before they leave off.
export const RIDE = { by: 1.6, behind: 0.5, speed: 0.5, soft: 0.45, near: 0.6, ahead: 0.95, way: [[11.3, 8], [12.4, 9.4], [13.8, 10.4], [13.9, 11.9], [12.7, 12.7], [11.3, 12.3], [10.6, 11], [10.55, 9.2], [10.4, 7.5], [9.6, 6.3], [8.4, 6.05], [7.5, 5.3], [7.7, 4.4], [8.7, 4], [9.8, 4.4], [10.5, 5.4], [10.95, 6.7]] };
// Where on its top she sits, metres to her left and ahead of its middle: her middle, and her paws; `land`, her middle as she
// comes down on it. `up`: how much higher than her paws stand her body does; `pitch`: her chest up, `flex`: her back round (radians).
export const SEAT = { top: 0.148, at: [-0.031, 0.055], land: [-0.031, 0], paws: [[-0.003, 0.055], [-0.059, 0.055], [0, -0.035], [-0.062, -0.035]], up: 0.005, pitch: 0.2, flex: 1.4, nod: -0.35 };
// How far along a round (course) the place nearest to p is.
export function nearestOn(way, p) {
  let best = 0, far = Infinity;
  for (let s = 0; s < way.long; s += 0.05) { const d = flat(way.at(s), p); if (d < far) { far = d; best = s; } }
  return { s: best, far };
}
// Where she jumps off to: beside it, a little ahead, on whichever side is free. three.js axes; `free(x, z)`. Never nowhere: with no
// place free at all, the first.
const OFF = [0.75, -0.75, 0.5, -0.5, 0.95, -0.95, 0.2, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, 3.1];
export function offTo(from, th, free) {
  const all = [0.64, 0.54, 0.74, 0.44].flatMap(d => OFF.map(o => [from[0] + Math.sin(th + o) * d, from[1] + Math.cos(th + o) * d]));
  return all.find(p => free(...p)) || all[0];
}
