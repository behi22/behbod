// Where the floor falls away by more than a step: the edge of the lounge pit, the studio's, the mezzanine's, the open side of the
// stairs. BH-22 keeps his wheels off all of them, as he keeps off a wall. No three.js in here, and any axes: (a, b) lie on the
// floor, h is up.
import { STEP } from './collide.js';

export const RIM = 0.16;
const FINE = 0.01;
const K = Math.SQRT1_2, ROUND = [[1, 0], [0, 1], [-1, 0], [0, -1], [K, K], [-K, K], [-K, -K], [K, -K]];

// How far a place at height `h` hangs over such an edge: 0 with floor all round it as far as `r`, more the nearer the edge is, 9
// where the place itself is past it. `floor(a, b, h)`: the highest floor there that is no more than a step up from h.
export function brink(a, b, h, floor, r = RIM) {
  const here = floor(a, b, h);
  if (here < h - STEP) return 9;
  let over = 0;
  for (const [x, y] of ROUND) for (let far = r; far > 0 && floor(a + x * far, b + y * far, here) < here - STEP; far -= FINE) over += FINE / r;
  return over;
}

// Whether the floor round a place is one level as far as `r`, but for `most`.
export function level(a, b, h, floor, most, r = 0.25) {
  const here = floor(a, b, h);
  return ROUND.every(([x, y]) => [r / 2, r].every(far => Math.abs(floor(a + x * far, b + y * far, here) - here) < most));
}
